import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { WikiDropsReply } from '../shared/wikiDrops'

/** The wiki's drop numbers on a mob page (requirements/drop-db-submit.md, 2026-11-29). Off until the player turns them on. */
export const wikiDropsBridge = {
  /** The mob's name and its wiki page title, and the page's zone (it picks the rows that count);
   *  main asks nothing while the switch is off. */
  wikiDropsRead: (names: string[], zone?: string): Promise<WikiDropsReply> => ipcRenderer.invoke(IPC.wikiDropsRead, names, zone),
  wikiDropsOn: (): Promise<boolean> => ipcRenderer.invoke(IPC.wikiDropsGetOn),
  /** Resolves to the switch as stored. */
  setWikiDropsOn: (on: boolean): Promise<boolean> => ipcRenderer.invoke(IPC.wikiDropsSetOn, on)
}
