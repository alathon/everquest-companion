// shared/quests/questHere.ts — "Zone I'm in" on the Quests tab's list (owner, relayed 2026-12-02: "you
// can add a 'zone I'm in' to the app's Quests tab"). Pure: does a quest have something to do in the
// player's zone? Its giver starts there, or a step's zone is there. Zone identity is the zone table's
// (`zoneEntryFor`), so an alias and the full name are one zone; a name the table does not know is
// compared as written, past case and spaces.

import { zoneEntryFor } from '../zones'
import type { QuestEntry } from '../types'
import type { QuestDetail } from './types'

/** One zone, however it is spelled: the zone table's name, else the name folded. */
export function zoneIdentity(zone: string | undefined): string {
  const z = (zone ?? '').trim()
  if (z === '') return ''
  return (zoneEntryFor(z)?.name ?? z).toLowerCase().replace(/\s+/g, ' ')
}

export interface QuestHereMatch {
  /** the quest's giver is in the zone (its start zone) */
  starts: boolean
  /** how many of its steps are in the zone */
  steps: number
}

/** What the quest has in `here`, or null when nothing: no start there, no step there, or no zone at all. */
export function questHereMatch(q: Pick<QuestEntry, 'startZone'>, detail: Pick<QuestDetail, 'steps'> | undefined, here: string): QuestHereMatch | null {
  const at = zoneIdentity(here)
  if (at === '') return null
  const starts = zoneIdentity(q.startZone) === at
  const steps = (detail?.steps ?? []).filter((s) => zoneIdentity(s.zone) === at).length
  return starts || steps > 0 ? { starts, steps } : null
}

/** The row's quiet "why": "starts here", "3 steps here", "starts here · 2 steps here". */
export function questHereWhy(m: QuestHereMatch): string {
  const steps = m.steps === 0 ? '' : `${String(m.steps)} ${m.steps === 1 ? 'step' : 'steps'} here`
  return [m.starts ? 'starts here' : '', steps].filter((s) => s !== '').join(' · ')
}
