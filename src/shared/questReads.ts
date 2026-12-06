// shared/questReads.ts — THE `questReads` MODULE'S SHAPE (owner, 2026-12-05, asked whether the app
// should read an item's text from the log and tick required "right-click to read" steps for every
// player: "sure tick it"). The engine folds it (`quest_reads.rs`): each time the log shows the whole
// text of an item a quest step says to read (`questReads.json`, written by the quest pack builder), one
// row, oldest first, the newest QUEST_READS_CAP. The Quests tab ticks the read step from it
// (`quests/questState.ts readVerdict`). Pure, relative imports.

export const QUEST_READS_MODULE = 'questReads'

/** `quest_reads.rs QUEST_READS_CAP`: how many reads are kept. The oldest falls off. */
export const QUEST_READS_CAP = 500

/** One read: when the log showed the item's text, and the item (as its read step names it). */
export interface QuestReadRow {
  ts: number
  item: string
}

/** The `questReads` module's published state, oldest read first. */
export type QuestReadsSnap = QuestReadRow[]
