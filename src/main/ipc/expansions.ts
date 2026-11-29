// ipc/expansions.ts — Preferences > Expansions (shared/expansions.ts): read, write, and push the
// choice to every window so each window's era scope (shared/eraScope.ts) follows it.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { applyStoredExpansionPrefs, getExpansionPrefs, recordAutoTicks, setExpansionPrefs } from '../storeExpansions'
import { nextReleaseAfter } from '../../shared/expansions'
import { eraNow } from '../../shared/eraScope'
import { sendToEveryWindow } from '../windows'

/** setTimeout's ceiling (about 24.8 days): a later release is reached by waking and asking again. */
const MAX_WAIT_MS = 2_147_000_000

/**
 * Wake at the next release date (local midnight) and record its one automatic tick, so a running app
 * ticks Kunark on 2026-12-08 the way a restart would. Unref'd: it never keeps the app alive.
 */
function scheduleNextAutoTick(): void {
  const at = nextReleaseAfter(eraNow())
  if (!Number.isFinite(at)) return
  const wait = Math.min(MAX_WAIT_MS, Math.max(1000, at - eraNow().getTime() + 1000))
  const timer = setTimeout(() => {
    const { prefs, changed } = recordAutoTicks()
    if (changed) sendToEveryWindow(IPC.onExpansions, prefs)
    scheduleNextAutoTick()
  }, wait)
  timer.unref()
}

export function registerExpansionsIpc(): void {
  applyStoredExpansionPrefs()
  scheduleNextAutoTick()
  ipcMain.handle(IPC.expansionsGet, () => getExpansionPrefs())
  ipcMain.handle(IPC.expansionsSet, (_e, next: unknown) => {
    if (typeof next !== 'object' || next === null || Array.isArray(next)) return getExpansionPrefs()
    const stored = setExpansionPrefs(next)
    sendToEveryWindow(IPC.onExpansions, stored)
    return stored
  })
}
