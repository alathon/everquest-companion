// shared/quests/questStepTree.ts — flat `QuestStep`s -> one quest's step tree (rules: questTemplate.ts).

import type { QuestEntry } from '../types'
import {
  addEdge,
  addQuestExtras,
  coinNode,
  consumes,
  gateMerged,
  gateKey,
  gateNode,
  giverName,
  itemKey,
  leafMetaFrom,
  leafNode,
  markRoot,
  rewardQuestOf,
  rootKey,
  sparseTemplate,
  stepNodeKind,
  type TemplateCtx,
  type TNode
} from './questTemplate'
import { foldProse } from './questProse'
import { questSpawnPairs } from './questSpawn'
import { foldAdvice } from './questStepRole'
import { questForName, startedSubQuests, subQuestOf, subQuestTakes, takenSpelling } from './questSubQuest'
import { noteYieldEdge, splitYields } from './questYieldSplit'
import type { QuestDetail, QuestFactionGate, QuestItemNeed, QuestStep } from './types'

const lower = (s: string): string => s.toLowerCase()

/** Node kinds no quest root is: a shared faction gate, another quest's node. */
const NO_ROOT = new Set(['gate', 'quest'])

const itemsOf = (s: QuestStep): string[] =>
  [...(s.receives ?? []), ...(s.gives ?? []).map((g) => g.item), ...(s.needs ?? []).map((g) => g.item)].map(lower)

/** Two steps belong in one chain: the same NPC, or an item one names that the other names too. */
function linked(a: QuestStep, b: QuestStep): boolean {
  if (a.npc && b.npc && lower(a.npc) === lower(b.npc)) return true
  const mine = new Set(itemsOf(a))
  return itemsOf(b).some((i) => mine.has(i))
}

/** The step's faction changes, danger (plan D20) and quiet note, only when stated. */
function stepMarks(s: QuestStep): Pick<TNode, 'factions' | 'warn' | 'note'> {
  return {
    ...(s.factions !== undefined && s.factions.length > 0 ? { factions: s.factions } : {}),
    ...(s.warn !== undefined && s.warn !== '' ? { warn: s.warn } : {}),
    ...(s.note !== undefined && s.note !== '' ? { note: s.note } : {})
  }
}

class StepTree {
  readonly nodes = new Map<string, TNode>()
  readonly parented = new Set<string>()
  readonly leaves = new Map<string, TNode>()
  readonly gates = new Map<string, TNode>()
  readonly leafMeta = new Map<string, QuestStep>()
  /** where `chainLoose` hung each loose step (a spawn step's place, dropped once its NPC's steps wait on it) */
  readonly placedAt = new Map<TNode, TNode[]>()

  constructor(
    readonly page: string,
    readonly steps: QuestStep[],
    readonly ctx: TemplateCtx,
    readonly notes: ReadonlyMap<string, string[]> = new Map()
  ) {}

  makeNodes(): void {
    const used = new Set<string>()
    for (const s of this.steps) {
      const n = this.subQuestStep(s) ?? this.makeNode(s, used)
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
      ...this.optionalOf(s, kind),
      container: s.container,
      gives: s.gives,
      ...(this.notes.has(s.id) ? { notes: this.notes.get(s.id) } : {}),
      ...((s.receives?.length ?? 0) > 1 ? { yields: s.receives } : {}),
      ...stepMarks(s),
      ...(s.group === undefined ? {} : { group: s.group }),
      ...meta,
      kids: []
    }
  }

  gate(g: QuestFactionGate): TNode {
    const key = gateKey(g, this.page)
    let n = this.gates.get(key)
    if (!n) this.gates.set(key, (n = gateNode(g, this.page)))
    // a gate named by the pack merges with the page's own: the node says where the name came from
    else Object.assign(n, gateMerged(n, g))
    return n
  }

  #taken: string[] | undefined
  #subs: NonNullable<ReturnType<typeof subQuestOf>>[] | undefined

  /** Every item a step of the quest hands over or tells the player to get, as the page spells it. */
  taken(): string[] {
    this.#taken ??= [...new Set(this.steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((g) => g.item)))]
    return this.#taken
  }

  /**
   * "Quest for [[Shovel of Ponz]].": the line IS the sub-quest's node (questSubQuest.ts), the one the hand-in that takes
   * the item already draws, so the line links the sub-quest and reads done when its reward is held or it is done. Only
   * when a step of the quest takes the item and another quest's reward is its only way in. The node's key stays
   * `q:<sub-quest>`; a tick stored on the line's old `s:` node is an Old step. Its page place stays an order
   * (`orderSubQuests`, a count of 0: "Quest for the Soulfire first" still comes before Kill Hayle).
   */
  subQuestStep(s: QuestStep): TNode | undefined {
    const name = stepNodeKind(s) === 'other' ? questForName(s.text) : undefined
    const item = name === undefined ? undefined : takenSpelling(name, this.taken())
    if (item === undefined || rewardQuestOf(item, this.page, this.ctx) === undefined) return undefined
    const n = this.leaf(item)
    Object.assign(n, { text: s.text, stepId: s.id, ...(this.notes.has(s.id) ? { notes: this.notes.get(s.id) } : {}), ...stepMarks(s) })
    // placed by `orderSubQuests`, never as a loose step (`chainLoose`)
    this.parented.add(s.id)
    return n
  }

  /** "Quest for the Soulfire first": the line's page place stays an order (a count of 0, never a second input of X). */
  orderSubQuests(root: TNode): void {
    for (const s of this.steps) {
      const node = this.nodes.get(s.id)
      if (node?.kind !== 'quest' || node.stepId !== s.id) continue
      for (const t of this.actionTargets(s, root)) if (t !== node && !reaches(node, t)) addEdge(t, node, 0, false)
    }
  }

  /** The step's `optional`: the page's own, or a talk that starts a sub-quest (`startsSubQuest`), which also names the
   *  sub-quests it starts (`starts`: the talk rule hears each one's start talk, questTalk.ts). */
  optionalOf(s: QuestStep, kind: TNode['kind']): Pick<TNode, 'optional' | 'starts'> {
    const starts = kind === 'talk' ? this.startsSubQuest(s) : []
    if (starts.length > 0) return { optional: true, starts }
    return s.optional === true ? { optional: true } : {}
  }

  /** A talk getting and giving nothing that says to get a sub-quest of this quest from its giver: optional here. The
   *  sub-quests' pages; [] for any other step. */
  startsSubQuest(s: QuestStep): string[] {
    if (s.npc === undefined || (s.receives?.length ?? 0) > 0 || (s.gives?.length ?? 0) > 0 || (s.needs?.length ?? 0) > 0) return []
    this.#subs ??= this.taken().flatMap((item) => subQuestOf(item, this.page, this.ctx) ?? [])
    return startedSubQuests(s.text, s.npc, this.#subs)
  }

  /** A loose need a sub-quest in this tree takes ("Keep the broom and shovel that drop in Najena"): no input of the next
   *  hand-in; the line joins that sub-quest node's notes. True when one took it. */
  toSubQuest(item: string, s: QuestStep): boolean {
    const q = [...this.leaves.values()].find((t) => t.kind === 'quest' && subQuestTakes(t.quest === undefined ? undefined : this.ctx.catalog(t.quest), item))
    if (q === undefined) return false
    if (!(q.notes ?? []).includes(s.text)) q.notes = [...(q.notes ?? []), s.text]
    return true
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
    const made = before.length ? before[before.length - 1] : undefined
    const back = this.handedBack(item, consumer)
    // handed over after it was last made: it came back from that hand-in
    const producer = back && (!made || back.order > made.order) ? back : (made ?? this.steps.find(makes))
    const node = producer && this.nodes.get(producer.id)
    if (!producer || !node) return this.leaf(item)
    this.parented.add(producer.id)
    return node
  }

  /**
   * An earlier step hands X over after X was last made (or no step makes it): the NPC handed it back (Burning Soul of the Pious
   * goes to Lord Grimrot, comes back, goes to Luxio). That earlier hand-in is X's producer, so X is
   * needed once, not once per hand-in.
   */
  handedBack(item: string, consumer: QuestStep): QuestStep | undefined {
    const gave = this.steps.filter(
      (s) => s.order < consumer.order && this.nodes.get(s.id)?.kind !== 'gate' && this.nodes.has(s.id) && !!s.gives?.some((g) => lower(g.item) === lower(item))
    )
    return gave[gave.length - 1]
  }

  wireKids(s: QuestStep): void {
    const node = this.nodes.get(s.id)
    if (!node || node.kind === 'gate') return
    const given = new Set((s.gives ?? []).map((g) => lower(g.item)))
    const link = (item: string, n: number): void => {
      const src = this.source(item, s)
      // a step yielding two items (a kill dropping both) is one kid, not one per item
      addEdge(node, src, n, !(src.yields && src.yields.length > 1))
      noteYieldEdge(node, src, item, n)
    }
    for (const g of s.gives ?? []) link(g.item, g.count ?? 1)
    for (const g of s.needs ?? []) if (!given.has(lower(g.item))) link(g.item, g.count ?? 1)
    if (s.coin) addEdge(node, coinNode(s.coin, this.page))
    if (s.gate) addEdge(node, this.gate(s.gate))
  }

  /** The last step yielding a reward, else the last step drawn as something other than a gate. */
  rootStep(rewards: Set<string>): QuestStep | undefined {
    // a sub-quest's node is another quest's: never this one's root
    const drawn = this.steps.filter((s) => this.nodes.has(s.id) && !NO_ROOT.has(this.nodes.get(s.id)?.kind ?? 'gate'))
    const rewarding = drawn.filter((s) => s.receives?.some((r) => rewards.has(lower(r))))
    return rewarding.length ? rewarding[rewarding.length - 1] : drawn[drawn.length - 1]
  }

  /** The root step (the last piece when there are several) and the pieces; all marked parented. */
  pickRoots(rewards: Set<string>): { pieces: QuestStep[]; rootStep: QuestStep | undefined } {
    const found = this.pieceSteps(rewards)
    const pieces = found.length > 1 ? found : []
    const rootStep = pieces.length ? pieces[pieces.length - 1] : this.rootStep(rewards)
    for (const p of [...pieces, ...(rootStep ? [rootStep] : [])]) this.parented.add(p.id)
    return { pieces, rootStep }
  }

  /** Final steps that each yield a different reward and feed no other step (an armour set's pieces). */
  pieceSteps(rewards: Set<string>): QuestStep[] {
    const byReward = new Map<string, QuestStep>()
    for (const s of this.steps) {
      const n = this.nodes.get(s.id)
      const r = s.receives?.find((x) => rewards.has(lower(x)))
      if (!n || n.kind === 'gate' || !r || this.parented.has(s.id)) continue
      byReward.set(lower(r), s)
    }
    return [...byReward.values()].sort((a, b) => a.order - b.order)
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
      const loose = (s.needs ?? []).filter((g) => !given.has(lower(g.item)) && !this.toSubQuest(g.item, s))
      if (!loose.length) continue
      const target = this.nextInPart(s, consumes) ?? root
      for (const g of loose) {
        const src = this.source(g.item, s)
        addEdge(target, src, g.count ?? 1)
        noteYieldEdge(target, src, g.item, g.count ?? 1)
      }
    }
  }

  /**
   * A step nobody consumes: chained to the next step of its part only when the two share an NPC or an
   * item; otherwise it is a sibling under its part's next hand-in, else the root. ("Any order" lists
   * were drawn as strict chains: The Worldly Path's kill list 7 deep.) An action line (a step with
   * nothing to link, questStepRole.ts) takes its place in page order instead (`actionTargets`), and a
   * loose step right before one feeds it (owner 2026-12-03: The Torrid Corruptor's "Step" boxes all
   * hung on the final hand-in).
   */
  chainLoose(root: TNode): void {
    for (const s of this.steps) {
      const node = this.nodes.get(s.id)
      if (!node || node === root || this.parented.has(s.id)) continue
      this.parented.add(s.id)
      const { placed, loots } = this.pagePlace(s, node, root)
      const at = placed.length ? placed : [this.nextInPart(s, (t) => linked(s, t)) ?? this.nextInPart(s, consumes) ?? root]
      // one kill for the whole run of loots: the loots after the first wait on it with a count of 0 (no "Kill ×2")
      for (const t of at) addEdge(t, node, loots.indexOf(t) > 0 ? 0 : 1)
      this.placedAt.set(node, at)
    }
  }

  /** A loose step's page-order place (an action line's, the action line after it, the loots after a kill); a place
   *  that would close a loop is not taken (the old place stands: the data's own loops are drawn as before). */
  pagePlace(s: QuestStep, node: TNode, root: TNode): { placed: TNode[]; loots: TNode[] } {
    const after = node.kind === 'other' ? undefined : this.actionAfter(s)
    const loots = node.kind === 'other' || after ? [] : this.lootAfterKill(s)
    const places = node.kind === 'other' ? this.actionTargets(s, root) : after ? [after] : loots
    return { placed: places.filter((t) => !reaches(node, t)), loots }
  }

  /**
   * A step that says it spawns an NPC comes before every step of the quest acting on that NPC (owner
   * 2026-12-03, The Fiery Avenger: "it's not obvious that you need to turn something in to get him to fight
   * you"; questSpawn.ts). A step already waiting on it keeps its path; an edge closing a loop is refused (the
   * old place stands). Once its NPC's steps wait on it, the place `chainLoose` gave it is dropped where a
   * path through them already leads there (no longer a loose box on the final hand-in).
   */
  linkSpawns(): void {
    const drawn = this.steps.filter((s) => this.nodes.has(s.id) && this.nodes.get(s.id)?.kind !== 'gate')
    const fed = new Set<TNode>()
    for (const { spawner, target, npc } of questSpawnPairs(drawn)) {
      const from = this.nodes.get(spawner.id)
      const to = this.nodes.get(target.id)
      if (from && to && linkSpawn(from, to, npc)) fed.add(from)
    }
    for (const from of fed) for (const p of this.placedAt.get(from) ?? []) dropIfLed(p, from)
  }

  /**
   * "Give Lord Grimrot Dark Reaver and the clicked Burning Soul of the Pious", then "Kill Lord Grimrot" in the same
   * part: the kill waits on that hand-in (owner, 2026-12-05, on the Quests overlay: the kill read as doable before the
   * turn-in that needs him alive). The latest earlier hand-in to the kill's NPC in its part; an edge unless a path
   * already leads there or it would close a loop. A line offered as one choice ("OPTIONAL: Give ...", "OR Kill ...")
   * orders nothing. Measured 2026-12-05: 12 such pairs in the pack; only 2 kills gained the wait (Lord Grimrot in
   * The Torrid Corruptor, Doldigun Steinwielder in Coldain Ring Quests), the others already waited through page order.
   */
  linkGiveThenKill(): void {
    const choice = (s: QuestStep): boolean => /^\s*(?:optional\b|or\b)/i.test(s.text)
    const drawn = this.steps.filter((s) => this.real(s) && !choice(s))
    for (const k of drawn) {
      if (k.kind !== 'kill' || !k.npc) continue
      const gave = drawn.filter((g) => g.order < k.order && g.part === k.part && g.kind === 'give' && lower(g.npc ?? '') === lower(k.npc ?? ''))
      const from = gave.length ? this.nodes.get(gave[gave.length - 1].id) : undefined
      const to = this.nodes.get(k.id)
      // an order, not an input: a count of 0, so the hand-in's need (and its items') is not doubled
      if (from && to && from !== to && !reaches(to, from) && !reaches(from, to)) addEdge(to, from, 0, false)
    }
  }

  /** The next step in page order that draws a node, when it is of the same part (nothing of another part between). */
  adjacent(s: QuestStep): QuestStep | undefined {
    const t = this.steps.slice(this.steps.indexOf(s) + 1).find((x) => this.nodes.has(x.id))
    return t && t.part === s.part ? t : undefined
  }

  isAction(t: QuestStep): boolean {
    return this.nodes.get(t.id)?.kind === 'other'
  }

  /** "Give Dason 500pp", then "Invis and run up to the Windmill": the action line right after a loose step comes after it. */
  actionAfter(s: QuestStep): TNode | undefined {
    const t = this.adjacent(s)
    return t && this.isAction(t) ? this.nodes.get(t.id) : undefined
  }

  /** "Kill Lord Grimrot", then "Loot Pestilence Scythe" naming no NPC: the loot is that kill's. */
  /** A run of such lines each saying "Loot" ("Loot Pestilence Scythe", "Loot Burning Soul of the Pestilent") is all that
   *  kill's (owner, 2026-12-05: the second loot read as doable before the kill). Measured 2026-12-05: one such run in
   *  the pack, The Torrid Corruptor's. */
  lootAfterKill(s: QuestStep): TNode[] {
    if (s.kind !== 'kill' || (s.receives?.length ?? 0) > 0) return []
    const loot = (t: QuestStep | undefined): t is QuestStep => t?.kind === 'loot' && !t.npc && (t.receives?.length ?? 0) > 0
    const saysLoot = (t: QuestStep): boolean => /^\s*loot\b/i.test(t.text)
    const first = this.adjacent(s)
    if (!loot(first)) return []
    const run = [first]
    if (saysLoot(first)) for (let t = this.adjacent(first); loot(t) && saysLoot(t); t = this.adjacent(t)) run.push(t)
    return run.flatMap((t) => this.nodes.get(t.id) ?? [])
  }

  /** A real step of the part: drawn, not a faction gate (gates are shared across quests), not another action line, not a
   *  sub-quest's node (the walk draws a collapsed sub-quest without kids: a step placed under it would vanish). */
  real(t: QuestStep): boolean {
    const n = this.nodes.get(t.id)
    return !!n && n.kind !== 'gate' && n.kind !== 'other' && n.kind !== 'quest'
  }

  /**
   * An action line's place in page order: before the next real step of its part (one it shares an NPC
   * or item with first); a run of them are siblings there, never a chain (a list of names is any
   * order). After the part's last real step: beside that step, under what it feeds.
   */
  actionTargets(s: QuestStep, root: TNode): TNode[] {
    const next = this.nextInPart(s, (t) => linked(s, t)) ?? this.nextInPart(s, (t) => this.real(t))
    if (next) return [next]
    const before = this.steps.filter((t) => t.order < s.order && t.part === s.part && this.real(t))
    const prev = before.length ? this.nodes.get(before[before.length - 1].id) : undefined
    const own = this.nodes.get(s.id)
    const feeds = prev ? this.parentsOf(prev, root).filter((p) => p !== own) : []
    return feeds.length ? feeds : [root]
  }

  /** The tree's nodes (and the root) that have `t` as a kid. */
  parentsOf(t: TNode, root: TNode): TNode[] {
    return [...new Set([root, ...this.nodes.values()])].filter((p) => p.kids.some((e) => e.t === t))
  }
}

/** `to` waits on `from`, which spawns its NPC: an edge unless a path already leads there; false when that would close a loop. */
function linkSpawn(from: TNode, to: TNode, npc: string): boolean {
  if (from === to || reaches(from, to)) return false
  if (!reaches(to, from)) addEdge(to, from)
  to.spawnedBy = [...new Set([...(to.spawnedBy ?? []), from])]
  if (!(from.spawns ?? []).includes(npc)) from.spawns = [...(from.spawns ?? []), npc]
  return true
}

/** `p`'s direct edge to `t` goes when `p` reaches `t` without it (a spawn step's old loose place). */
function dropIfLed(p: TNode, t: TNode): void {
  const at = p.kids.findIndex((e) => e.t === t)
  if (at < 0) return
  const [edge] = p.kids.splice(at, 1)
  if (!reaches(p, t)) p.kids.splice(at, 0, edge)
}

/** `to` is `from` or under it: an edge from `to` down to `from` would close a loop. */
function reaches(from: TNode, to: TNode): boolean {
  const seen = new Set<TNode>()
  const walk = (t: TNode): boolean => {
    if (t === to) return true
    if (seen.has(t)) return false
    seen.add(t)
    return t.kids.some((e) => walk(e.t))
  }
  return walk(from)
}

/** Every item a tree names (its nodes' items, every item a step yields, and the rewards its quest nodes stand for). */
function itemsIn(root: TNode): Set<string> {
  const out = new Set<string>()
  const seen = new Set<TNode>()
  const walk = (t: TNode): void => {
    if (seen.has(t)) return
    seen.add(t)
    if (t.item) out.add(lower(t.item))
    // a kill dropping Miragul's Robe AND Head is the source of both: the Head is no hand-in the tree lacks
    for (const y of t.yields ?? []) out.add(lower(y))
    for (const e of t.kids) walk(e.t)
  }
  walk(root)
  return out
}

/** One quest's own inputs, as the root builders take them. */
interface QuestIn {
  q: QuestEntry
  detail: QuestDetail | undefined
  ctx: TemplateCtx
}

/** Hand-ins the page states that no node of the tree names. */
function missingHandIns(root: TNode, detail: QuestDetail | undefined): QuestItemNeed[] {
  const have = itemsIn(root)
  return (detail?.handIns ?? []).filter((g) => !have.has(lower(g.item)))
}

/** `missing` joins `to` as kids and as what it gives. */
function addHandIns(to: TNode, missing: readonly QuestItemNeed[], x: QuestIn): void {
  if (missing.length) to.gives = [...(to.gives ?? []), ...missing]
  for (const g of missing) addEdge(to, leafNode(g.item, x.q.page, x.ctx), g.count ?? 1)
}

/**
 * The quest's final hand-in. A root that is not a hand-in yielding a reward is wrapped in the hand-in to
 * the giver; hand-ins the page states (`detail.handIns`) that no step carries join that final hand-in.
 * Found by the review: 53 step quests dropped hand-ins their own page names.
 */
function finalRoot(root: TNode, x: QuestIn): TNode {
  const rewards = new Set((x.q.rewards ?? []).map((r) => lower(r.name)))
  const missing = missingHandIns(root, x.detail)
  // the last hand-in that yields nothing named IS the final turn-in: it yields the reward
  if (root.kind === 'hand' && !root.item && rewards.size) root.item = x.q.rewards?.[0]?.name
  const isFinal = root.kind === 'hand' && rewards.has(lower(root.item ?? ''))
  if (isFinal || (!rewards.size && !missing.length)) {
    addHandIns(root, missing, x)
    return root
  }
  const wrap = syntheticRoot(x.q)
  addEdge(wrap, root)
  addHandIns(wrap, missing, x)
  wrap.gives ??= []
  return wrap
}

/** One quest's step tree: from its steps when it has any, else the sparse hand-in to the giver. */
export function questTemplate(q: QuestEntry, detail: QuestDetail | undefined, ctx: TemplateCtx): TNode {
  const prose = foldProse([...(detail?.steps ?? [])].sort((a, b) => a.order - b.order))
  const folded = foldAdvice(prose.steps, prose.notes)
  if (!folded.steps.length) return sparseTemplate(q, detail, ctx)
  const tree = new StepTree(q.page, folded.steps, ctx, folded.notes)
  tree.makeNodes()
  for (const s of folded.steps) tree.wireKids(s)
  const { pieces, rootStep } = tree.pickRoots(new Set((q.rewards ?? []).map((r) => lower(r.name))))
  const multi = pieces.length > 1
  const first = (rootStep && tree.nodes.get(rootStep.id)) ?? syntheticRoot(q)
  tree.forwardNeeds(first)
  tree.chainLoose(first)
  tree.orderSubQuests(first)
  tree.linkSpawns()
  tree.linkGiveThenKill()
  const x: QuestIn = { q, detail, ctx }
  const root = multi ? first : finalRoot(first, x)
  addQuestExtras(root, q, detail, ctx)
  // Keyed by page only now the tree is wired (edges hold the node itself, not its key).
  markRoot(root, q)
  if (multi) markPieces(root, pieces.slice(0, -1).flatMap((p) => tree.nodes.get(p.id) ?? []), x)
  // a step yielding several items: one node per item, or one for all with the switch on (owner 2026-12-06)
  splitYields(root, ctx.combine === true)
  return root
}

/**
 * A page with several pieces (an armour set): each final step that yields a DIFFERENT reward and feeds no
 * other step is a root of its own, named by its own piece; the quest is done when every root is.
 */
function markPieces(root: TNode, others: TNode[], x: QuestIn): void {
  root.rewards = root.item ? [root.item] : root.rewards
  root.alsoRoots = others.map((t) => {
    addQuestExtras(t, x.q, x.detail, x.ctx)
    t.key = rootKey(x.q.page) + '#' + lower(t.item ?? t.stepId ?? '')
    t.rewards = t.item ? [t.item] : undefined
    return t
  })
}

/** Steps that draw no node at all (needs only): the final hand-in to the giver stands in as the root. */
function syntheticRoot(q: QuestEntry): TNode {
  const reward = q.rewards?.[0]?.name
  return {
    kind: 'hand',
    key: rootKey(q.page),
    page: q.page,
    item: reward,
    npc: giverName(q.giver),
    kids: []
  }
}
