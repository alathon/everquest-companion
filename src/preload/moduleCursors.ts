// preload/moduleCursors.ts — the module cursor channels, as one `onModuleChanged` (efficiency
// review 2026-12-03).
//
// Main sends one beat's cursors as ONE message per window (`module:changedBatch`, an array) and
// the world-changed frame alone (`module:changed`). Both preloads hand either to their
// `onModuleChanged` callbacks one frame at a time, so the batching is invisible above the bridge.
//
// The overlay preload also reports what its window reads (`module:watch`), and main then sends it
// only those cursors (worldRebuilt.ts `sendCursorsToModuleOverlays`). A listener that names no
// module asks for every one, and so does a window that never reports: the safe default. The
// world-changed frame is never filtered.

import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { ModuleChanged } from '../shared/types'

/** Call `cb` for every cursor and for the world-changed frame. Returns the remover. */
export function listenModuleChanged(cb: (c: ModuleChanged) => void): () => void {
  const listener = (_e: unknown, c: ModuleChanged): void => cb(c)
  const batch = (_e: unknown, frames: readonly ModuleChanged[]): void => {
    for (const c of frames) cb(c)
  }
  ipcRenderer.on(IPC.onModuleChanged, listener)
  ipcRenderer.on(IPC.onModulesChanged, batch)
  return () => {
    ipcRenderer.removeListener(IPC.onModuleChanged, listener)
    ipcRenderer.removeListener(IPC.onModulesChanged, batch)
  }
}

/**
 * The window's watch list: `watch(moduleId)` counts one reader of that module (`undefined`: of
 * every module) and returns its release. The list goes to main (`send`) whenever it changes,
 * before the reader's first snapshot is asked for, so no cursor after that read is filtered away.
 */
export function createModuleWatch(
  send: (ids: string[] | null) => void = (ids) => {
    ipcRenderer.send(IPC.moduleWatch, ids)
  }
): (moduleId: string | undefined) => () => void {
  const readers = new Map<string, number>()
  let everything = 0
  let sent: string | null = null
  const report = (): void => {
    const ids = everything > 0 ? null : [...readers.keys()].sort()
    const key = JSON.stringify(ids)
    if (key === sent) return
    sent = key
    send(ids)
  }
  const count = (moduleId: string | undefined, by: number): void => {
    if (moduleId === undefined) {
      everything += by
      return
    }
    const n = (readers.get(moduleId) ?? 0) + by
    if (n > 0) readers.set(moduleId, n)
    else readers.delete(moduleId)
  }
  return (moduleId) => {
    count(moduleId, 1)
    report()
    let released = false
    return () => {
      if (released) return
      released = true
      count(moduleId, -1)
      report()
    }
  }
}
