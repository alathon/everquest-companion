// shared/quests/questLogHits.ts — the faction lines a logged hand-in moved, said on the step and
// pinned to it (owner, 2026-12-03: "it says no faction hit but i just got one when i turned this thing
// in"). Pure.
//
// The engine puts a trade's own faction lines on its turn-in row (turnins.rs `factions`: lines in the
// trade's window, at most FACTION_MS before `You complete the trade with X.`, a kill's lines out), and
// `handInsFrom` carries them onto each hand-in. `handInVerdict` (questState.ts) hands the newest
// trade's lines to the node's evidence; the panel's "From your log" says them (`logFactionWords`).
//
// PINNING. A quest's catalog hits that no step carries are "At some step of this quest"
// (`questUnpinnedHits`). When a step's logged hand-in moved one of them, the same way, this player
// has SEEN which step it is: the hit goes onto that node's `factions` with `from: 'log'` (a mark like
// a page-stated hit, said "seen in your log") and leaves the unpinned list (`questLoggedSteps`). The
// quest data is not changed: the pin lives in the graph built for this player's evidence.

import type { QuestEntry } from '../types'
import type { QuestGraphNode, QuestNodeFaction } from './questGraphTypes'
import { factionSquash, questUnpinnedHits } from './questMarks'
import type { QuestDetailIndex, QuestLogFaction } from './types'

/** "Oracle of K`Arnon +10", "Oracle of Marud -10"; a cap line "High Guard of Erudin (already maxed)". */
export function logFactionWords(f: QuestLogFaction): string {
  if (f.amount === undefined) return `${f.faction} (${f.up ? 'already maxed' : 'already at the bottom'})`
  return `${f.faction} ${f.amount > 0 ? '+' : ''}${String(f.amount)}`
}

/** "Faction: Oracle of K`Arnon +10, Oracle of Marud -10", or '' when the trade moved none. */
export function logFactionLine(fs: readonly QuestLogFaction[] | undefined): string {
  return fs === undefined || fs.length === 0 ? '' : `Faction: ${fs.map(logFactionWords).join(', ')}`
}

/**
 * The quest's unpinned catalog hits the logged hand-in moved the same way, as node factions marked
 * `from: 'log'` under the catalog's name (so `questUnpinnedHits` matches it). The page's amount stands
 * when it states one, else the log's.
 */
export function questLogPins(q: Pick<QuestEntry, 'factions'>, steps: Parameters<typeof questUnpinnedHits>[1], log: readonly QuestLogFaction[]): QuestNodeFaction[] {
  if (log.length === 0) return []
  const seen = new Map(log.map((f) => [`${factionSquash(f.faction)}|${String(f.up)}`, f]))
  const left = questUnpinnedHits(q, steps)
  const out: QuestNodeFaction[] = []
  for (const h of [...left.lowers, ...left.raises]) {
    const f = seen.get(`${factionSquash(h.name)}|${String(h.up)}`)
    if (f === undefined) continue
    const amount = h.amount ?? f.amount
    out.push({ faction: h.name, up: h.up, ...(amount === undefined ? {} : { amount }), from: 'log' })
  }
  return out
}

/**
 * Pins each logged hand-in's matching unpinned hits to its node, for every quest whose own steps carry
 * the node. Runs after the states are settled (the evidence is the verdict's). A node's `factions` array
 * is the quest data's own: it is replaced, never pushed to.
 */
export function pinLogHits(nodes: readonly QuestGraphNode[], quest: (page: string) => Pick<QuestEntry, 'factions'> | undefined, details: QuestDetailIndex): void {
  for (const n of nodes) {
    const log = n.why === 'handIn' ? n.evidence?.factions : undefined
    if (log === undefined || log.length === 0) continue
    const pins = n.own.flatMap((page) => {
      const q = quest(page)
      return q === undefined ? [] : questLogPins(q, details[page]?.steps, log)
    })
    if (pins.length === 0) continue
    const have = new Set((n.factions ?? []).map((f) => `${factionSquash(f.faction)}|${String(f.up)}`))
    const fresh = pins.filter((f) => !have.has(`${factionSquash(f.faction)}|${String(f.up)}`) && have.add(`${factionSquash(f.faction)}|${String(f.up)}`))
    if (fresh.length > 0) n.factions = [...(n.factions ?? []), ...fresh]
  }
}
