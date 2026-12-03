// quests/questItemLogStore.ts — where the quest item warning's lines are kept for the Event log and the
// Quests overlay's Status section to read (shared/quests/questItemLog.ts has the shape and the rules):
// one localStorage key, which every window of the app's origin shares and hears through `storage`.

import { appendQuestItemLog, freshQuestItemLog, parseQuestItemLog, QUEST_ITEM_LOG_KEY, type QuestItemLog, type QuestItemLogEntry } from '@shared/quests/questItemLog'

function read(): QuestItemLog {
  try {
    return parseQuestItemLog(localStorage.getItem(QUEST_ITEM_LOG_KEY))
  } catch {
    return parseQuestItemLog(null)
  }
}

function write(log: QuestItemLog): void {
  try {
    localStorage.setItem(QUEST_ITEM_LOG_KEY, JSON.stringify(log))
  } catch {
    // Storage refused: the alert still fired; the line is not listed.
  }
}

/** Add one line for `character` (`name|server`). */
export function writeQuestItemLine(entry: QuestItemLogEntry, character: string | undefined): void {
  write(appendQuestItemLog(read(), entry, character))
}

/** A character switch: the other character's lines leave, as the engine's feed rows do. */
export function resetQuestItemLogFor(character: string): void {
  if (read().character !== character) write(freshQuestItemLog(character))
}

let started = false

/** The main window started: last launch's lines are not this launch's news. Once per window load. */
export function startQuestItemLog(): void {
  if (started) return
  started = true
  try {
    localStorage.removeItem(QUEST_ITEM_LOG_KEY)
  } catch {
    // nothing stored, nothing to clear
  }
}
