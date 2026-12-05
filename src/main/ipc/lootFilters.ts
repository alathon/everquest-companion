import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { effectiveEqRoot } from '../log/config'
import { readActiveLootFilters } from '../lootFilters'
import { getActiveCharacter } from '../session'

export function registerLootFiltersIpc(): void {
  ipcMain.handle(IPC.lootFilters, () => readActiveLootFilters(effectiveEqRoot(), getActiveCharacter))
}
