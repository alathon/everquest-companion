// achievements.ts — the slice of the main app's bridge that reads the `/outputfile achievements`
// dump: the Achievements tab's tree.
//
// A separate file for FILE MASS, not for scope: the planner.ts/roster.ts/windows.ts pattern, and
// the rule those files state. `src/preload/index.ts` sits at the measured 400-code-line ceiling
// and the tab needed one method more than it had room for. This object is spread into the bridge,
// so the method is an ordinary member of the one `window.eq` surface.
//
// IT TAKES NO ARGUMENT, on purpose: which file is read is main's answer through the outputs
// registry, never a path the renderer supplies.

import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { AchievementBook } from '../shared/outputs/achievementBook'
import type { CollectionsPayload } from '../shared/collections/catalogue'

export const achievementsApi = {
  /** The active character's dump as the tree the game draws, or `null` when there is no dump.
   *  Read on demand; the tab asks again when main re-reads the file. */
  achievementsBook: (): Promise<AchievementBook | null> => ipcRenderer.invoke(IPC.achievementsBook),
  /** The Collections book from the install's `Resources/Collection*.txt` (collections are
   *  achievements in the game: each chapter grants one). Never rejects; `missing` names absent files. */
  collectionsCatalogue: (): Promise<CollectionsPayload> => ipcRenderer.invoke(IPC.collectionsCatalogue)
}
