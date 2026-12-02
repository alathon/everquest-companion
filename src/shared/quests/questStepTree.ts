// shared/quests/questStepTree.ts — flat `QuestStep`s -> one quest's step tree (rules: questTemplate.ts).

import type { QuestEntry } from '../types'
import {
  addEdge,
  addQuestExtras,
  coinNode,
  consumes,
  gateKey,
  gateNode,
  itemKey,
  leafMetaFrom,
  leafNode,
  rootKey,
  sparseTemplate,
  stepNodeKind,
  type TemplateCtx,
  type TNode
} from './questTemplate'
import type { QuestDetail, QuestFactionGate, QuestStep } from './types'

const lower = (s: string): string => s.toLowerCase()

class StepTree {
  readonly nodes = new Map<string, TNode>()
  readonly parented = new Set<string>()
  readonly leaves = new Map<string, TNode>()
  readonly gates = new Map<string, TNode>()
  readonly leafMeta = new Map<string, QuestStep>()

  constructor(
    readonly page: string,
    readonly steps: QuestStep[],
    readonly ctx: TemplateCtx
  ) {}

  makeNodes(): void {
    const used = new Set<string>()
    for (const s of this.steps) {
      const n = this.makeNode(s, used)
      if (n) this.nodes.set(s.id, n)
      else this.lendMeta(s)
    }
  }

  /** A needs-only step: the first one naming an item lends that leaf its zone, how and NPC. */
  lendMeta(s: QuestStep): void {
    for (const need of s.needs ?? []) if (!this.leafMeta.has(lower(need.item))) this.leafMeta.set(lower(need.item), s)
  }

  makeNode(s: QuestStep, used: Set<string>): TNode | undefined {
    const kind = stepNodeKind(s)
    if (kind === null) return undefined
    if (kind === 'gate' && s.gate) return this.gate(s.gate)
    const got = s.receives?.[0]
    let key = got ? itemKey(got) : 's:' + this.page + ':' + s.id
    if (used.has(key)) key = 's:' + this.page + ':' + s.id
    used.add(key)
    const meta = kind === 'item' ? leafMetaFrom(s) : { zone: s.zone }
    return {
      kind,
      key,
      page: this.page,
      item: got,
      npc: s.npc,
      say: s.say,
      text: s.text,
      stepId: s.id,
      optional: s.optional,
      container: s.container,
      gives: s.gives,
      ...meta,
      kids: []
    }
  }

  gate(g: QuestFactionGate): TNode {
    const key = gateKey(g, this.page)
    let n = this.gates.get(key)
    if (!n) this.gates.set(key, (n = gateNode(g, this.page)))
    return n
  }

  leaf(item: string): TNode {
    let n = this.leaves.get(lower(item))
    if (n) return n
    n = leafNode(item, this.page, this.ctx)
    const meta = this.leafMeta.get(lower(item))
    if (meta && n.kind === 'item') Object.assign(n, leafMetaFrom(meta))
    this.leaves.set(lower(item), n)
    return n
  }

  /** X's producer for a consumer: the latest earlier step receiving X, else any other one, else a leaf. */
  source(item: string, consumer: QuestStep): TNode {
    const makes = (s: QuestStep): boolean => s !== consumer && !!s.receives?.some((r) => lower(r) === lower(item))
    const before = this.steps.filter((s) => makes(s) && s.order < consumer.order)
    const producer = before.length ? before[before.length - 1] : this.steps.find(makes)
    const node = producer && this.nodes.get(producer.id)
    if (!producer || !node) return this.leaf(item)
    this.parented.add(producer.id)
    return node
  }

  wireKids(s: QuestStep): void {
    const node = this.nodes.get(s.id)
    if (!node || node.kind === 'gate') return
    for (const g of s.gives ?? []) addEdge(node, this.source(g.item, s), g.count ?? 1)
    for (const g of s.needs ?? []) addEdge(node, this.source(g.item, s), g.count ?? 1)
    if (s.coin) addEdge(node, coinNode(s.coin, this.page))
    if (s.gate) addEdge(node, this.gate(s.gate))
  }

  /** The last step yielding a reward, else the last step drawn as something other than a gate. */
  rootStep(rewards: Set<string>): QuestStep | undefined {
    const drawn = this.steps.filter((s) => this.nodes.get(s.id)?.kind !== 'gate' && this.nodes.has(s.id))
    const rewarding = drawn.filter((s) => s.receives?.some((r) => rewards.has(lower(r))))
    return rewarding.length ? rewarding[rewarding.length - 1] : drawn[drawn.length - 1]
  }

  /** The next step of the same part with a node (a step of the same any-order group is skipped). */
  nextInPart(s: QuestStep, test: (t: QuestStep) => boolean): TNode | undefined {
    const own = this.nodes.get(s.id)
    const t = this.steps.find(
      (t) =>
        t.order > s.order &&
        t.part === s.part &&
        (s.group === undefined || t.group !== s.group) &&
        this.nodes.has(t.id) &&
        this.nodes.get(t.id) !== own &&
        test(t)
    )
    return t && this.nodes.get(t.id)
  }

  /** An "Obtain X" line whose X a later step hands over is already wired there: only the rest is forwarded. */
  forwardNeeds(root: TNode): void {
    const given = new Set(this.steps.flatMap((s) => (s.gives ?? []).map((g) => lower(g.item))))
    for (const s of this.steps) {
      if (this.nodes.has(s.id)) continue
      const loose = (s.needs ?? []).filter((g) => !given.has(lower(g.item)))
      if (!loose.length) continue
      const target = this.nextInPart(s, consumes) ?? root
      for (const g of loose) addEdge(target, this.source(g.item, s), g.count ?? 1)
    }
  }

  chainLoose(root: TNode): void {
    for (const s of this.steps) {
      const node = this.nodes.get(s.id)
      if (!node || node === root || this.parented.has(s.id)) continue
      this.parented.add(s.id)
      addEdge(this.nextInPart(s, () => true) ?? root, node)
    }
  }
}

/** One quest's step tree: from its steps when it has any, else the sparse hand-in to the giver. */
export function questTemplate(q: QuestEntry, detail: QuestDetail | undefined, ctx: TemplateCtx): TNode {
  const steps = [...(detail?.steps ?? [])].sort((a, b) => a.order - b.order)
  if (!steps.length) return sparseTemplate(q, detail, ctx)
  const tree = new StepTree(q.page, steps, ctx)
  tree.makeNodes()
  for (const s of steps) tree.wireKids(s)
  const rewards = new Set((q.rewards ?? []).map((r) => lower(r.name)))
  const rootStep = tree.rootStep(rewards)
  const root = (rootStep && tree.nodes.get(rootStep.id)) ?? syntheticRoot(q)
  if (rootStep) tree.parented.add(rootStep.id)
  tree.forwardNeeds(root)
  tree.chainLoose(root)
  addQuestExtras(root, q, detail, ctx)
  // Keyed by page only now the tree is wired (edges hold the node itself, not its key).
  root.key = rootKey(q.page)
  return root
}

/** Steps that draw no node at all (needs only): the final hand-in to the giver stands in as the root. */
function syntheticRoot(q: QuestEntry): TNode {
  const reward = q.rewards?.[0]?.name
  return {
    kind: 'hand',
    key: rootKey(q.page),
    page: q.page,
    item: reward,
    npc: q.giver?.split(/,\s*/)[0],
    kids: []
  }
}
