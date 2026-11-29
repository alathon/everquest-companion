// ipc/expansions.ts — Preferences > Expansions (shared/expansions.ts): read, write, and push the
// choice to every window so each window's era scope (shared/eraScope.ts) follows it.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { applyStoredExpansionPrefs, getExpansionPrefs, setExpansionPrefs } from '../storeExpansions'
import { sendToEveryWindow } from '../windows'

export function registerExpansionsIpc(): void {
  applyStoredExpansionPrefs()
  ipcMain.handle(IPC.expansionsGet, () => getExpansionPrefs())
  ipcMain.handle(IPC.expansionsSet, (_e, next: unknown) => {
    if (typeof next !== 'object' || next === null || Array.isArray(next)) return getExpansionPrefs()
    const stored = setExpansionPrefs(next)
    sendToEveryWindow(IPC.onExpansions, stored)
    return stored
  })
}
