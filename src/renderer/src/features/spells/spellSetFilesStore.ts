// spells/spellSetFilesStore.ts - THE GAME FOLDER'S SAVED SPELL SETS, ONE READ FOR THE WINDOW (fork #13).
//
// The Saved Set Workbench, the Suggested pane's save and compare, Fill and the overlay feed all read
// the character files (`spells:setFiles`, read only). Each pane read them itself until 2026-12-01; a
// send from one pane then left the other drawing the file as it was before. Now one reply is held for
// the window: a reader that mounts asks for a fresh read (the file is read each time a pane opens, as
// before), and a write asks again so every reader sees the file as sent.

import { useEffect, useSyncExternalStore } from 'react'
import type { SpellSetFiles } from '../../../../shared/spellSetsFile'

let reply: SpellSetFiles | null = null
let reading = false
let again = false
const listeners = new Set<() => void>()

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function read(): void {
  reading = true
  window.eq
    .spellSetFiles()
    .then((r) => {
      reply = r
      for (const l of listeners) l()
    })
    .catch(() => undefined)
    .finally(() => {
      reading = false
      if (again) {
        again = false
        read()
      }
    })
}

/** Read the files again (after a write): a read under way is followed by one more. */
export function reloadSpellSetFiles(): void {
  if (reading) again = true
  else read()
}

/** A fresh read unless one is under way (several readers mount at once). */
function refreshSpellSetFiles(): void {
  if (!reading) read()
}

/** The character files' saved sets: the last reply (null before the first), read again on mount. */
export function useSpellSetFileList(): SpellSetFiles | null {
  useEffect(() => {
    refreshSpellSetFiles()
  }, [])
  return useSyncExternalStore(subscribe, () => reply)
}
