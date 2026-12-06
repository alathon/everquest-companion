// shared/quests/questFactionCon.ts — a faction gate as the game judges it, not as the export's points
// guess it (owner, 2026-12-04: "i think we need something somewhere to indicate to people taht DIETY and
// RACE can lower faction and to always CON an NPC"). Pure.
//
// THE POINTS ARE RAW. `/outputfile faction` writes points capped at ±2000 (shared/outputs/factions.ts);
// the tier the game uses adds race, class and deity adjustments, and an illusion changes the race. 760
// Deepwater Knights points read "Warmly" by the app's table and Dubious in the game for an Iksar, Warmly
// only under an Erudite illusion. So a gate met by points is LIKELY, never confirmed.
//
// THE /CON IS THE GAME'S OWN TIER. The engine's consider ring (one row per NPC, the newest con wins, the
// startup replay folded in) already parses every con line; no new parsing. The newest con of a gate's
// NPC decides it: at or above the needed tier it is met (confirmed), below it the gate is not met
// whatever the points say. The illusion worn is not tracked: a con is read as the game printed it.
//
// ONE READING PER GATE (`questGateReading`, owner 2026-12-05: "why are these faction items not auto checked?",
// rule 21): the node's state, its "You:" line, the Factions panel's met / not met split, the marks and the
// overlay all read it. Two limits on the /con, both from The Torrid Corruptor on the owner's log:
//   a /con speaks for its NPC's OWN faction. A gate drawn under several steps (a "do first" gate hangs under the
//     final hand-in too) took Luxio Nulsis's Dismal Rage con for Heretics and Bloodsabers. A step whose data
//     names its NPC's faction (`questNpcFaction`: a hand-in's biggest raise, a kill's biggest loss) and names
//     another is not that gate's NPC; a step that names none still is.
//   a /con is as old as the faction it read. Luxio conned Dubious at 16:33, Dismal Rage was maxed by hand-ins at
//     16:46: a /con taken before the log last showed the faction move in a trade (`questFactionMovedAt`, the
//     hand-ins' faction lines, cap lines too) is set aside (`oldCon`) and the points read the gate, likely.

import { CONSIDER_FACTION_LABEL, CONSIDER_FACTION_RUNGS, type ConsiderFaction } from '../considerFaction'
import { mobKey } from '../mobKey'
import { standingWord } from './questEvidence'
import { factionLookup, questFactionName, sameFaction, squashFactionName } from './questFactionNames'
import type { QuestGraph, QuestGraphNode, QuestNodeEvidence } from './questGraphTypes'
import type { QuestCon, QuestEvidence } from './types'

/** The plain note wherever a step needs faction, and once on the Factions tab. */
export const QUEST_FACTION_NOTE = 'Your race, class, deity and any illusion change how NPCs see you. /con the NPC before a faction hand-in.'

/** The overlay card's short form of the note. */
export const QUEST_FACTION_NOTE_SHORT = 'race, deity, illusion shift it: /con first'

/** The consider ring's rows as `QuestEvidence.cons`, by `mobKey`; the newest con of each NPC wins. */
export function questConsFrom(rows: readonly { mob: string; faction: ConsiderFaction; ts: number }[]): Record<string, QuestCon> {
  const out: Record<string, QuestCon> = {}
  for (const r of rows) {
    const k = mobKey(r.mob)
    const old = out[k]
    if (old === undefined || r.ts > old.ts) out[k] = { npc: r.mob, tier: r.faction, ts: r.ts }
  }
  return out
}

/** The newest con among these NPCs; undefined when none of them was conned. */
export function questConFor(cons: Readonly<Record<string, QuestCon>> | undefined, npcs: readonly (string | undefined)[]): QuestCon | undefined {
  if (cons === undefined) return undefined
  let best: QuestCon | undefined
  for (const npc of npcs) {
    if (npc === undefined || npc === '') continue
    const c = cons[mobKey(npc)]
    if (c !== undefined && (best === undefined || c.ts > best.ts)) best = c
  }
  return best
}

/** The one name of a list of faction hits: one hit is it; several need a stated amount each and one strictly largest. */
function strongest(fs: readonly { faction: string; amount?: number }[]): string | undefined {
  if (fs.length <= 1) return fs[0]?.faction
  const sizes = fs.map((f) => (f.amount === undefined ? Number.NaN : Math.abs(f.amount)))
  if (sizes.some((a) => Number.isNaN(a))) return undefined
  const top = Math.max(...sizes)
  return sizes.filter((a) => a === top).length === 1 ? fs[sizes.indexOf(top)]?.faction : undefined
}

/**
 * The faction a step's data says its NPC belongs to: a hand-in's receipt, the faction it raises most; else a kill's
 * mob hits (`from: 'mob'`), the faction it lowers most (the rule the pack names an unnamed gate by,
 * scripts/sources/questGateFaction.ts `primaryFaction`). Undefined when the step names no faction or no one. The
 * data's hits only: a `from: 'log'` hit is pinned after the states settle (questLogHits.ts), and the node's state and
 * its line must read the same NPCs.
 */
export function questNpcFaction(n: Pick<QuestGraphNode, 'factions'>): string | undefined {
  const fs = (n.factions ?? []).filter((f) => f.from !== 'log')
  return strongest(fs.filter((f) => f.from !== 'mob' && f.up)) ?? strongest(fs.filter((f) => f.from === 'mob' && !f.up))
}

/** The NPCs a gate is judged by: the NPCs of the steps it gates, then the NPC its faction was read from. A step
 *  whose data puts its NPC in another faction is left out: a /con speaks for the NPC's own faction only. */
export function questGateNpcs(n: Pick<QuestGraphNode, 'factionNpc'> & Partial<Pick<QuestGraphNode, 'faction'>>, parents: readonly Pick<QuestGraphNode, 'npc' | 'factions'>[]): string[] {
  const out: string[] = []
  for (const p of parents) {
    if (p.npc === undefined || out.includes(p.npc)) continue
    const own = questNpcFaction(p)
    if (own !== undefined && n.faction !== undefined && !sameFaction(own, n.faction)) continue
    out.push(p.npc)
  }
  if (n.factionNpc !== undefined && !out.includes(n.factionNpc)) out.push(n.factionNpc)
  return out
}

const squash = (faction: string): string => squashFactionName(questFactionName(faction))
const MOVED = new WeakMap<readonly unknown[], Map<string, number>>()

/** The newest trade per faction (by its squash), built once per hand-in list. */
function movedIndex(handIns: QuestEvidence['handIns']): Map<string, number> {
  const kept = MOVED.get(handIns)
  if (kept !== undefined) return kept
  const at = new Map<string, number>()
  for (const h of handIns) {
    for (const f of h.factions ?? []) {
      const k = squash(f.faction)
      if ((at.get(k) ?? 0) < h.ts) at.set(k, h.ts)
    }
  }
  MOVED.set(handIns, at)
  return at
}

/** When the log last showed this faction move in a trade (a hand-in's faction lines, a cap line too); 0 = never. */
export function questFactionMovedAt(handIns: QuestEvidence['handIns'] | undefined, faction: string | undefined): number {
  if (handIns === undefined || faction === undefined) return 0
  return movedIndex(handIns).get(squash(faction)) ?? 0
}

/** The gate word ("Indifferent") for a con. */
export const questConWord = (con: Pick<QuestCon, 'tier'>): string => standingWord(con.tier)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Dec 3 22:22", local time. */
export function questConWhen(ts: number): string {
  const d = new Date(ts)
  return `${MONTHS[d.getMonth()] ?? ''} ${String(d.getDate())} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const PHRASE: Record<ConsiderFaction, string> = Object.fromEntries(CONSIDER_FACTION_RUNGS.map((r) => [r.faction, r.phrase])) as Record<ConsiderFaction, string>

/** A standing word's rung on the game's ladder (0 = ally), by its first four letters ("Amiable" and "amiably"
 *  alike); -1 when it is no standing. */
function rungOf(word: string | undefined): number {
  const w = (word ?? '').trim().toLowerCase().slice(0, 4)
  return w === '' ? -1 : CONSIDER_FACTION_RUNGS.findIndex((r) => r.faction.startsWith(w))
}

/** True when a con's tier reaches the needed standing word (both on the game's ladder). */
export function questConMeets(con: Pick<QuestCon, 'tier'>, need: string | undefined): boolean {
  const i = rungOf(con.tier)
  const j = rungOf(need)
  return i >= 0 && j >= 0 && i <= j
}

/** "Your /con: Inte Akera regards you indifferently (Dec 3 22:22)", and " · below Warmly: not ready" when short. */
export function questConLine(con: QuestCon, need?: string): string {
  const below = need !== undefined && need !== '' && !questConMeets(con, need) ? ` · below ${need}: not ready` : ''
  return `Your /con: ${con.npc} ${PHRASE[con.tier]} (${questConWhen(con.ts)})${below}`
}

/** "760 points (≈ Warmly before race/deity)"; the bare word, or "?", when the points are not known. */
export function questPointsWords(points: number | undefined, word: string | undefined): string {
  if (points === undefined) return word ?? '?'
  return `${String(points)} points (≈ ${word ?? '?'} before race/deity)`
}

/** The player's side of a gate, shortly: "your /con: indifferent", else the points words. */
export function questGateYou(e: Pick<QuestNodeEvidence, 'points' | 'con'> | undefined, mine: string | undefined): string {
  if (e?.con !== undefined) return `your /con: ${CONSIDER_FACTION_LABEL[e.con.tier]}`
  return `you: ${questPointsWords(e?.points, mine)}`
}

/** How sure a met gate is: a /con at or above the tier confirms it, points alone make it likely. */
export function questGateSure(n: Pick<QuestGraphNode, 'kind' | 'state' | 'evidence'>): 'confirmed' | 'likely' | undefined {
  if (n.kind !== 'gate' || n.state !== 'met') return undefined
  return n.evidence?.source === 'con' ? 'confirmed' : 'likely'
}

// ---- the one reading of a gate ---------------------------------------------------------------------

/** A faction gate as the app reads it: the node's state and every word about the player's side come from this. */
export interface QuestGateReading {
  /** met / not met / unknown (no dump row, no faction named, a standing the ladder does not know) */
  state: 'met' | 'unmet' | 'unknown'
  /** what read it: the /con that decided, else the export's points (the Factions rows' word) */
  source: 'con' | 'faction'
  /** the player's standing word: the /con's tier ("Dubious"), else the points' word ("Ally"); absent with no dump row */
  word?: string
  /** the export's raw points (the live standing the Factions tab shows) */
  points?: number
  /** the /con that decided */
  con?: QuestCon
  /** a /con of the gate's NPC set aside: taken before the log last showed the faction move in a trade */
  oldCon?: QuestCon
}

/** What the reading reads off the evidence. */
export type QuestGateEvidence = Pick<QuestEvidence, 'standings'> & Partial<Pick<QuestEvidence, 'standingPoints' | 'cons' | 'handIns'>>

/**
 * THE ONE RULE for a faction gate (rule 21; the header says why): the newest /con of the gate's NPCs
 * (`questGateNpcs`) taken after the faction last moved in a trade decides it, at or above the need met
 * (confirmed), below it not met; else the points' word, met by it = likely. `npcs` empty: the points alone.
 */
export function questGateReading(gate: { faction?: string; standing?: string }, npcs: readonly (string | undefined)[], ev: QuestGateEvidence): QuestGateReading {
  const need = rungOf(gate.standing)
  const points = factionLookup(ev.standingPoints ?? {}, gate.faction)
  const facts = points === undefined ? {} : { points }
  const newest = questConFor(ev.cons, npcs)
  if (newest !== undefined && newest.ts > questFactionMovedAt(ev.handIns, gate.faction)) {
    const state = need < 0 ? 'unknown' : questConMeets(newest, gate.standing) ? 'met' : 'unmet'
    return { state, source: 'con', word: questConWord(newest), con: newest, ...facts }
  }
  const word = factionLookup(ev.standings, gate.faction)
  const have = rungOf(word)
  const state = need < 0 || have < 0 || gate.faction === undefined ? 'unknown' : have <= need ? 'met' : 'unmet'
  return { state, source: 'faction', ...(word === undefined ? {} : { word }), ...facts, ...(newest === undefined ? {} : { oldCon: newest }) }
}

/** The reading as a gate node's evidence (the panel's "From your log" line, the marks and the overlay read it). */
export function questGateEvidence(r: QuestGateReading): QuestNodeEvidence {
  const facts = r.points === undefined ? {} : { points: r.points }
  if (r.con !== undefined) return { standing: questConWord(r.con), source: 'con', npc: r.con.npc, ts: r.con.ts, ...facts, con: r.con }
  return { ...(r.word === undefined ? {} : { standing: r.word }), source: 'faction', ...facts, ...(r.oldCon === undefined ? {} : { oldCon: r.oldCon }) }
}

/** A gate node's third line, from the reading its state came from: "You: Ally" (the points' word, which the gate
 *  takes as likely), "Your /con: Dubious" (the /con that read it), "You: ?" with no dump row. */
export function questGateYouLine(r: Pick<QuestGateReading, 'source' | 'word'>): string {
  return r.source === 'con' ? `Your /con: ${r.word ?? '?'}` : `You: ${r.word ?? '?'}`
}

/** "Your /con: Luxio Nulsis glowers at you dubiously (Dec 5 16:33) · Dismal Rage moved since: /con again". */
export function questOldConLine(con: QuestCon, faction: string | undefined): string {
  return `Your /con: ${con.npc} ${PHRASE[con.tier]} (${questConWhen(con.ts)}) · ${faction ?? 'the faction'} moved since: /con again`
}

/** One need row of the Factions panel, as the gate reads. */
export interface QuestGateRead {
  /** true met, false not met, null unknown */
  met: boolean | null
  /** the player's standing word */
  have?: string
  /** the player's side in words: "your /con: dubious", "you: 2000 points (≈ Ally before race/deity)" */
  you: string
  /** met by a /con, a tick or a finished step, not by the points alone */
  sure?: true
}

const FINISHED = new Set(['done', 'held', 'met'])

const sameGate = (n: Pick<QuestGraphNode, 'faction' | 'standing'>, g: { faction?: string; standing: string }): boolean =>
  rungOf(n.standing) === rungOf(g.standing) && (n.faction === undefined || g.faction === undefined ? n.faction === g.faction : sameFaction(n.faction, g.faction))

/**
 * The reader the Factions panel's need rows go through: the graph's gate node for the row (same faction, same
 * standing) when the graph draws one, so the row says what the node says (a tick, a /con, the points); else the
 * same reading on the evidence alone. Two nodes for one need (a faction spelled two ways): an open one leads.
 */
export function questGateReadingOf(ev: QuestGateEvidence, graph?: Pick<QuestGraph, 'nodes' | 'byKey'>): (gate: { faction?: string; standing: string }) => QuestGateRead {
  return (gate) => {
    const nodes = (graph?.nodes ?? []).filter((n) => n.kind === 'gate' && sameGate(n, gate))
    const node = nodes.find((n) => !FINISHED.has(n.state)) ?? nodes[0]
    if (node === undefined) return readRow(questGateReading(gate, [], ev), undefined)
    const parents = node.parents.flatMap((k) => graph?.byKey.get(k) ?? [])
    return readRow(questGateReading(node, questGateNpcs(node, parents), ev), node.state)
  }
}

/** A reading as a panel row; `state` is the gate node's (a tick or a finished step meets it whatever the reading). */
function readRow(r: QuestGateReading, state: QuestGraphNode['state'] | undefined): QuestGateRead {
  const side = { you: questGateYou(r, r.word), ...(r.word === undefined ? {} : { have: r.word }) }
  const byCon = r.source === 'con' && r.state === 'met'
  const finished = state !== undefined && FINISHED.has(state)
  const met = finished || (state === undefined && r.state === 'met') ? true : r.state === 'unknown' ? null : false
  const sure = byCon || (finished && state !== 'met')
  return { met, ...side, ...(met === true && sure ? { sure: true as const } : {}) }
}
