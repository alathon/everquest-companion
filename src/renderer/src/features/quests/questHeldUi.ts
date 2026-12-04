// quests/questHeldUi.ts — a held count's source in the renderer's words (plan D25): the item key the
// app counts by and the local short date, handed to the pure rules in shared/quests/questHeld.ts.

import type { QuestEvidence } from '@shared/quests/types'
import { questHeldCaption, questHeldSource, questHeldTag } from '@shared/quests/questHeld'
import { questCountKey } from '@shared/quests/questEvidence'
import { formatDate } from '../../lib/formatDate'

/** "Dec 1": the export's day, local. */
export const questDay = (ms: number): string => formatDate(ms, { month: 'short', day: 'numeric' })

export interface QuestHeldWords {
  /** the hover sentence: "inventory export, Dec 1", "from your log; the export of Dec 1 counted 2" */
  caption: string
  /** the short tag under a table count: "export, Dec 1", "log", or '' */
  tag: string
}

/** Where `have` of `item` comes from, in words. */
export function questHeldWords(item: string, have: number, ev: Pick<QuestEvidence, 'heldFrom' | 'inventory'>): QuestHeldWords {
  const s = questHeldSource(questCountKey(item), have, ev)
  return { caption: questHeldCaption(s, questDay), tag: questHeldTag(s, questDay) }
}
