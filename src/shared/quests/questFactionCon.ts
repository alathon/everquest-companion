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

import { CONSIDER_FACTION_LABEL, CONSIDER_FACTION_RUNGS, type ConsiderFaction } from '../considerFaction'
import { mobKey } from '../mobKey'
import { standingWord } from './questEvidence'
import type { QuestGraphNode, QuestNodeEvidence } from './questGraphTypes'
import type { QuestCon } from './types'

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

/** The NPCs a gate is judged by: the NPCs of the steps it gates, then the NPC its faction was read from. */
export function questGateNpcs(n: Pick<QuestGraphNode, 'factionNpc'>, parents: readonly Pick<QuestGraphNode, 'npc'>[]): string[] {
  const out: string[] = []
  for (const p of parents) if (p.npc !== undefined && !out.includes(p.npc)) out.push(p.npc)
  if (n.factionNpc !== undefined && !out.includes(n.factionNpc)) out.push(n.factionNpc)
  return out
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

/** True when a con's tier reaches the needed standing word (both on the game's ladder). */
export function questConMeets(con: Pick<QuestCon, 'tier'>, need: string | undefined): boolean {
  const i = CONSIDER_FACTION_RUNGS.findIndex((r) => r.faction === con.tier)
  const w = (need ?? '').trim().toLowerCase().slice(0, 4)
  const j = w === '' ? -1 : CONSIDER_FACTION_RUNGS.findIndex((r) => r.faction.startsWith(w))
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
