// preload/buffConflictsSeen.ts - the local buff conflict map half of the app bridge (fork #13;
// shared/buffConflictsSeen.ts). Spread into `api` in index.ts like the other bridges.

import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { SeenBlockPair } from '../shared/buffConflictsSeen'

export const buffConflictsSeenBridge = {
  /** The (spell, blocker) pairs the player's own logs show blocking, every log read summed. */
  getSeenBuffBlocks: (): Promise<SeenBlockPair[]> => ipcRenderer.invoke(IPC.buffConflictsSeen)
}
