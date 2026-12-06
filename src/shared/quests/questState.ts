// shared/quests/questState.ts — a graph node's live state from ticks and log evidence (pure).
//
// Order: a tick (true = done, false = forced todo, a detected mark taken back; scoped per quest page,
// questProgressStore.ts `nodeTickOf`); every parent done (or a
// held producer) = done; a gate whose standing is reached = met; a give step whose hand-ins the log
// shows = done; a read step whose item's text the log shows = done (a right-click, owner 2026-12-05);
// an item held at its need = held; a kill the log credits to you or your bound pet, or one
// whose NPC's corpse it shows looted = done; a kill for its loot whose loot is had = done (owner
// 2026-12-05), unless the kill triggers something.
// Then, kids first: a hand / kill / combine / talk whose every kid is done, held or met = ready.

import { CONSIDER_FACTION_RUNGS } from '../considerFaction'
import { mobKey } from '../mobKey'
import type { QuestGraphNode, QuestNodeEvidence, QuestNodeState, QuestNodeWhy } from './questGraphTypes'
import { questItemShownName } from './questItemCard'
import { rewardProvesQuest } from './questItemTags'
import { questConFor, questConMeets, questConWord, questGateNpcs } from './questFactionCon'
import { standingFor, standingPointsFor } from './questPageView'
import { questSameNpc } from './questSpawn'
import { questNodeReads } from './questStepRole'
import { nodeTickOf, questTickKey } from './questProgressStore'
import type { QuestEvidence, QuestHandInEvidence, QuestItemIndex, QuestItemNeed } from './types'

/** Rank of a standing word, 0 = Scowls .. 8 = Ally; -1 unknown. Takes the game's words ("Amiable", "Kindly"). */
export function standingRank(word: string | undefined): number {
  if (!word) return -1
  const w = word.trim().toLowerCase().slice(0, 4)
  const i = CONSIDER_FACTION_RUNGS.findIndex((r) => r.faction.startsWith(w))
  return i < 0 ? -1 : CONSIDER_FACTION_RUNGS.length - 1 - i
}

export interface StateCtx {
  ticks: Partial<Record<string, boolean>>
  evidence: QuestEvidence
  countKey: (name: string) => string
  /** item data, for the reward-proof rule */
  items: QuestItemIndex
  /** a quest's root node key -> its page */
  rootOf: Map<string, string>
  /** quest page -> its last "Start over": hand-ins before it do not count for its steps */
  since: Readonly<Record<string, number>>
}

export interface StateInput {
  ticks: Record<string, boolean>
  evidence: QuestEvidence
  countKey: (name: string) => string
  items?: QuestItemIndex
  rootOf?: Map<string, string>
  since?: Readonly<Record<string, number>>
}

export function makeStateCtx(x: StateInput): StateCtx {
  return { ticks: x.ticks, evidence: x.evidence, countKey: x.countKey, items: x.items ?? {}, rootOf: x.rootOf ?? new Map<string, string>(), since: x.since ?? {} }
}

interface Verdict {
  state: QuestNodeState
  why?: QuestNodeWhy
  evidence?: QuestNodeEvidence
}

/**
 * The faction a gate needs, as the player stands with it now (undefined when the dump says nothing).
 * The same lookup as the marks, the panel and the overlay (`standingFor`: join key, then the alias
 * table and spelling squash), so a node's state never disagrees with its mark.
 */
export function standingOf(faction: string | undefined, ctx: StateCtx): string | undefined {
  return standingFor(ctx.evidence.standings, faction)
}

/**
 * A gate: the newest /con of its NPC decides it when there is one (the game's own tier, after race, class,
 * deity and illusion: at or above the need it is met, below it is not, whatever the points say); else the
 * export's points, read as an estimate (met by points = likely, questFactionCon.ts). Owner, 2026-12-04.
 */
function gateVerdict(n: QuestGraphNode, parents: readonly QuestGraphNode[], ctx: StateCtx): Verdict | undefined {
  const mine = standingOf(n.faction, ctx)
  const need = standingRank(n.standing)
  const points = standingPointsFor(ctx.evidence.standingPoints, n.faction)
  const con = questConFor(ctx.evidence.cons, questGateNpcs(n, parents))
  const facts = { ...(points === undefined ? {} : { points }), ...(con === undefined ? {} : { con }) }
  if (need < 0) return undefined
  if (con !== undefined) {
    const evidence = { standing: questConWord(con), source: 'con', npc: con.npc, ts: con.ts, ...facts }
    return questConMeets(con, n.standing) ? { state: 'met', why: 'standing', evidence } : { state: 'todo', evidence }
  }
  const evidence = { ...(mine === undefined ? {} : { standing: mine }), source: 'faction', ...facts }
  if (standingRank(mine) < need) return { state: 'todo', evidence }
  return { state: 'met', why: 'standing', evidence }
}

/** The newest "Start over" of the quests whose own steps carry the node (0 = never). */
export function sinceOf(own: readonly string[], ctx: StateCtx): number {
  return Math.max(0, ...own.map((p) => ctx.since[p] ?? 0))
}

/**
 * Every item the step gives was handed to its NPC, in the count it needs (times the node's own need: a
 * plan needing SoulFire twice needs each of its hand-ins twice), after the quest's last Start over.
 */
export function handInVerdict(n: Pick<QuestGraphNode, 'npc' | 'own' | 'need'>, gives: readonly QuestItemNeed[] | undefined, ctx: StateCtx): Verdict | undefined {
  const npc = n.npc
  if (!npc || !gives?.length) return undefined
  const who = npc.toLowerCase()
  const after = sinceOf(n.own, ctx)
  let ts = 0
  let factions: QuestHandInEvidence['factions']
  for (const g of gives) {
    const key = ctx.countKey(g.item)
    const hits = ctx.evidence.handIns.filter((h) => h.ts > after && h.npc.toLowerCase() === who && ctx.countKey(h.item) === key)
    if (hits.reduce((s, h) => s + h.count, 0) < (g.count ?? 1) * Math.max(1, n.need)) return undefined
    // the newest trade's faction lines (questLogHits.ts): what this hand-in moved
    for (const h of hits) if (h.ts > ts || (h.ts === ts && factions === undefined)) [ts, factions] = [h.ts, h.factions]
  }
  return { state: 'done', why: 'handIn', evidence: { ts, npc, ...(factions === undefined ? {} : { factions }) } }
}

/**
 * A read step (`questNodeReads`: "Right-click the Burning Soul of the Pious to get the text.") whose item's whole
 * text the log showed after the quest's last Start over: the engine's `questReads` rows (owner, 2026-12-05, asked
 * whether the app should tick it: "sure tick it"). The newest read is the evidence. A tick of false, the player's
 * own untick, is checked before this and stays.
 */
export function readVerdict(n: Pick<QuestGraphNode, 'kind' | 'text' | 'own'>, ctx: StateCtx): Verdict | undefined {
  const item = questNodeReads(n)
  if (item === undefined) return undefined
  const key = ctx.countKey(item)
  const after = sinceOf(n.own, ctx)
  let ts = 0
  for (const r of ctx.evidence.reads ?? []) if (r.ts > after && r.ts > ts && ctx.countKey(r.item) === key) ts = r.ts
  return ts === 0 ? undefined : { state: 'done', why: 'read', evidence: { ts, item } }
}

/**
 * A kill step the log shows done, after the quest's last Start over: the newest kill of its NPC credited
 * to the player (their blow or their bound pet's: the progression module's credit, the Leveling tab's),
 * else the newest loot from its corpse (owner 2026-12-05: "it should show i looted stuff from the corpse..
 * only way i can do that is if i was in the group that killed the guy"), which proves the NPC died and the
 * player could loot it, whoever landed the blow. One kill does the step, as one talk does a talk step.
 */
export function killVerdict(n: Pick<QuestGraphNode, 'kind' | 'npc' | 'own'>, ctx: StateCtx): Verdict | undefined {
  if (n.kind !== 'kill' || !n.npc) return undefined
  const key = mobKey(n.npc)
  const after = sinceOf(n.own, ctx)
  const kill = ctx.evidence.kills?.[key]
  if (kill !== undefined && kill.ts > after) return { state: 'done', why: 'kill', evidence: { ts: kill.ts, npc: kill.npc, source: kill.pet ? 'pet' : 'you' } }
  const c = ctx.evidence.corpses?.[key]
  if (c === undefined || c.ts <= after) return undefined
  return { state: 'done', why: 'corpse', evidence: { ts: c.ts, npc: c.npc, item: c.item, ...(c.zone ? { zone: c.zone } : {}) } }
}

/** The held count of a node's item (0 when the node yields no item). */
export function heldCount(item: string | undefined, ctx: StateCtx): number {
  return item ? (ctx.evidence.held[ctx.countKey(item)] ?? 0) : 0
}

/** A quest's own top root held: only a reward that proves the quest (rewardProvesQuest) counts. */
function rootHeldProves(n: QuestGraphNode, parents: readonly QuestGraphNode[], ctx: StateCtx): boolean {
  const page = ctx.rootOf.get(n.key)
  if (page === undefined || parents.length > 0 || !n.item) return true
  // One root standing for several rewards (an armour set drawn as one quest): one piece proves nothing.
  if ((n.rewards?.length ?? 1) > 1) return false
  return rewardProvesQuest(ctx.items[n.item], page)
}

/** Enough of the node's item held; a step yielding several items (Miragul's Robe and Head) needs every one of them. */
function allYieldsHeld(n: QuestGraphNode): boolean {
  if (n.have < n.need) return false
  return (n.yields ?? []).every((_, i) => i === 0 || (n.yieldsHave?.[i] ?? 0) >= n.need)
}

function heldVerdict(n: QuestGraphNode, parents: readonly QuestGraphNode[], ctx: StateCtx): Verdict | undefined {
  if (!n.item || n.kind === 'gate' || n.kind === 'coin' || !allYieldsHeld(n)) return undefined
  if (!rootHeldProves(n, parents, ctx)) return undefined
  const key = ctx.countKey(n.item)
  const loot = ctx.evidence.looted[key]
  const from = ctx.evidence.heldFrom?.[key]
  return {
    state: 'held',
    why: 'held',
    evidence: { count: n.have, ts: loot?.ts, source: from === 'inventory' ? 'inventory' : (loot?.source ?? from), zone: loot?.zone }
  }
}

/**
 * A kill that triggers something (owner 2026-12-05: "Exception would be if it required a kill to trigger something"):
 * its words say it spawns an NPC a step of its quest acts on (`spawns`, questSpawn.ts: "Kill Shmendrik Lavawalker to
 * spawn A Spirit of Flame", "Kill The Sister of the Spire; Sirran the Lunatic spawns on island seven"). The pack has no
 * other trigger mark, and no kill step in it says it triggers or updates anything else (measured 2026-12-05).
 */
export const questKillTriggers = (n: Pick<QuestGraphNode, 'kind' | 'spawns'>): boolean => n.kind === 'kill' && (n.spawns?.length ?? 0) > 0

/**
 * A KILL FOR ITS LOOT is done once the loot is had, whatever the log shows of the kill (owner 2026-12-05: "if the point
 * of a kill is for a loot, and they already have the loot, mark it complete, no?"; the loot could be from long ago).
 * The kill yields nothing itself and every parent is a plain item the graph puts after it, its drops (Kill Lord
 * Grimrot -> Pestilence Scythe + Burning Soul of the Pestilent), each held at its need or already used (done), one at
 * least held (all used is `parentVerdict`'s). This overrules `settles` for these kills only (a held plain item does not
 * cover the step under it elsewhere: it could have come from a trade). A kill with no drop after it (the kill is the
 * point) still needs the log's kill or corpse (`killVerdict`) or a tick. A kill yielding its own item is that item's
 * node: `heldVerdict` reads it held.
 *
 * A TRIGGER KILL (`questKillTriggers`) is done this way only when every drop after it is one the graph ties to an NPC it
 * spawns (the drop's `from`): the spawned NPC died, so the kill that spawns it happened (coordinator's call 2026-12-05,
 * Cleric Epic Quest: Damaged Goblin Crown from A Spirit of Flame, spawned by killing Shmendrik Lavawalker). The panel
 * then names that NPC. Otherwise it still needs the log.
 */
export function lootKillVerdict(
  n: Pick<QuestGraphNode, 'kind' | 'item' | 'spawns'>,
  parents: readonly Pick<QuestGraphNode, 'kind' | 'item' | 'state' | 'from'>[],
  items: QuestItemIndex = {}
): Verdict | undefined {
  if (n.kind !== 'kill' || n.item !== undefined || parents.length === 0) return undefined
  if (!parents.every((p) => p.kind === 'item' && p.item !== undefined && (p.state === 'held' || p.state === 'done'))) return undefined
  const spawned = questKillTriggers(n) ? (n.spawns ?? []) : undefined
  const droppers = spawned === undefined ? [] : parents.map((p) => spawned.find((s) => questSameNpc(p.from, s)))
  if (droppers.some((d) => d === undefined)) return undefined
  const held = parents.flatMap((p, i) => (p.state === 'held' && p.item !== undefined ? [{ item: p.item, npc: droppers[i] }] : []))
  if (held.length === 0) return undefined
  // each drop by its real name, as the panel names items (questItemShownName)
  const item = held.map((h) => questItemShownName(h.item, items[h.item])).join(' and ')
  const npc = [...new Set(held.flatMap((h) => (h.npc === undefined ? [] : [h.npc])))].join(' and ')
  return { state: 'done', why: 'loot', evidence: { item, ...(npc === '' ? {} : { npc, count: held.length }) } }
}

const settles = (p: QuestGraphNode): boolean => p.state === 'done' || (p.state === 'held' && p.kind !== 'item')

/** Every parent done or held: covered. A held parent is named, so the panel can say what covers it. */
function parentVerdict(parents: readonly QuestGraphNode[]): Verdict {
  const held = parents.find((p) => p.state === 'held')
  return held?.item ? { state: 'done', why: 'parent', evidence: { source: 'held', item: held.item } } : { state: 'done', why: 'parent' }
}

/** A sub-quest node whose quest the player ticked done on its own page (its root's tick), owner 2026-12-03:
 *  "a sub-quest input is satisfied when the item it gives is held or when the sub-quest is done". Holding
 *  the item is `heldVerdict`'s; a tick of false on the node itself still wins (checked before). */
function subQuestTicked(n: Pick<QuestGraphNode, 'kind' | 'quest'>, ctx: StateCtx): boolean {
  return n.kind === 'quest' && n.quest !== undefined && ctx.ticks[questTickKey(n.quest, `r:${n.quest}`)] === true
}

/** A kill step's own verdict: the log's kill or corpse before the held loot (both mark a loot kill done; the log's is
 *  the line with a time). */
const killStepVerdict = (n: QuestGraphNode, parents: readonly QuestGraphNode[], ctx: StateCtx): Verdict | undefined =>
  killVerdict(n, ctx) ?? lootKillVerdict(n, parents, ctx.items)

/** A node's state before the ready pass; its parents are already decided. */
export function nodeVerdict(
  n: QuestGraphNode,
  parents: readonly QuestGraphNode[],
  gives: readonly QuestItemNeed[] | undefined,
  ctx: StateCtx
): Verdict {
  const tick = nodeTickOf(n, ctx.ticks)
  if (tick === true) return { state: 'done', why: 'tick' }
  if (tick === false) return { state: 'todo' }
  if (subQuestTicked(n, ctx)) return { state: 'done', why: 'tick' }
  if (parents.length && parents.every(settles)) return parentVerdict(parents)
  if (n.kind === 'gate') return gateVerdict(n, parents, ctx) ?? { state: 'todo' }
  const handIn = n.kind === 'hand' ? handInVerdict(n, gives, ctx) : undefined
  return handIn ?? readVerdict(n, ctx) ?? heldVerdict(n, parents, ctx) ?? killStepVerdict(n, parents, ctx) ?? { state: 'todo' }
}

const READY_KINDS = new Set(['hand', 'kill', 'combine', 'talk'])
const SATISFIED = new Set<QuestNodeState>(['done', 'held', 'met'])

/** Kids first: a todo step whose every kid is satisfied is ready; `missing` counts todo kids. `spawners`
 *  (the steps that spawn its NPC, questSpawn.ts) must be satisfied too, kids or not. */
export function readyPass(n: QuestGraphNode, kids: readonly QuestGraphNode[], spawners: readonly QuestGraphNode[] = []): void {
  n.missing = kids.filter((k) => k.state === 'todo').length
  if (n.state !== 'todo' || !READY_KINDS.has(n.kind) || !kids.length) return
  if (kids.every((k) => SATISFIED.has(k.state)) && spawners.every((k) => SATISFIED.has(k.state))) {
    n.state = 'ready'
    n.why = 'kids'
  }
}
