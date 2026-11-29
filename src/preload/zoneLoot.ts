// preload/zoneLoot.ts — the Zone & loot overlay's slice of `window.eqOverlay` (owner, 2026-11-28),
// spread into overlay.ts, which is at the line ceiling. The zone's pack, Watch into the Timers tab's
// own watch list, the wish list's hearts, and the interact hotkey's press.

import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { ZoneLootPack } from '../shared/zoneLoot'

/** A no-payload push from main, as a subscribe that returns its unsubscribe. */
function signal(channel: string): (cb: () => void) => () => void {
  return (cb) => {
    const listener = (): void => cb()
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

export const zoneLootBridge = {
  /** One zone's mobs, sections and drops, from the committed data (main/zoneLootPack.ts). */
  getZoneLoot: (zone: string): Promise<ZoneLootPack> => ipcRenderer.invoke(IPC.zoneLootPack, zone),
  /** Watch one mob on the Timers tab's list: the main window's `watchRespawn`, the same channel. */
  watchRespawn: (key: string, display: string): Promise<boolean> => ipcRenderer.invoke(IPC.respawnWatch, key, display),
  /** The active character's wish list, as the item keys a drop row matches. */
  getWishKeys: (): Promise<string[]> => ipcRenderer.invoke(IPC.zoneLootWishKeys),
  /** Put an item on that wish list or take it off; resolves to the keys after. */
  toggleWish: (name: string): Promise<string[]> => ipcRenderer.invoke(IPC.zoneLootWishToggle, name),
  /** The wish list changed in another window. */
  onWishlistChanged: signal(IPC.onWishlistChanged),
  /** The interact hotkey was pressed (Preferences > Hotkeys). */
  onZoneLootInteract: signal(IPC.onZoneLootInteract)
}
