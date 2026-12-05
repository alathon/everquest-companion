// IPC: the active character's saved /advl loot filters, for the Quests Plan's Sell warning (PR #21).
// Read only. One stat per ask; the file is read again only when it changed (main/lootFilters.ts).

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { lootFilterResultKey, type LootFilterResult } from '../../shared/lootFilters'
import { logWarn } from '../errorLog'
import { effectiveEqRoot } from '../log/config'
import { readActiveLootFilters, type LootFilterMemo } from '../lootFilters'
import { getActiveCharacter } from '../session'

const memo: LootFilterMemo = { current: null }
/** The last answer's key, so the same problem is not logged again on every ask. */
let logged = ''

/** The Plan page shows nothing for these, so the log is where they can be found. */
function noteProblem(result: LootFilterResult): void {
  const key = lootFilterResultKey(result)
  if (key === logged) return
  logged = key
  if (result.status === 'unavailable' && (result.reason === 'unreadable' || result.reason === 'invalid')) {
    logWarn(`[loot filters] ${result.file ?? 'the file'} for ${result.character ?? '?'}: ${result.reason}`)
  } else if (result.status === 'ready' && result.skippedRows > 0) {
    logWarn(`[loot filters] ${result.file} for ${result.character}: ${String(result.skippedRows)} rows not read`)
  }
}

export function registerLootFiltersIpc(): void {
  ipcMain.handle(IPC.lootFilters, async (): Promise<LootFilterResult> => {
    const result = await readActiveLootFilters(effectiveEqRoot(), getActiveCharacter, memo)
    noteProblem(result)
    return result
  })
}
