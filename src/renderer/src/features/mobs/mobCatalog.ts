// mobCatalog.ts — the committed mob catalog (`data/eqlegends/mobs.json`, ~3.9 MB, 7,866 pages)
// behind a dynamic import, for a reader on the main window's BOOT path.
//
// WHY THIS EXISTS (efficiency review 2026-12-03, "mobs is pinned through three paths"). A static
// import of the catalog puts all of it in whichever chunk imports it. `mobSearch.ts` does, and
// that is right for the tabs that read it (they are lazy chunks, loaded when opened). But the
// always-mounted celebration surface reaches `poskyDroppers.ts` through `useProgress`, and a
// static import there parsed the whole catalog before the window drew: about 4 MB of the boot
// JS and half of the main window's JS heap, for a lookup only the Plane of Sky tab draws.
//
// So the boot-path reader asks HERE. The first ask starts the load and answers null; a reader
// that drew without it re-renders through `subscribeMobCatalog` (useProgress does). The module
// is the same one `mobSearch.ts` imports, so a window that loads both parses the file once.
//
// React-free, like the modules that read it: node tests `await loadMobCatalog()` first.

import type { MobEntry } from '@shared/types'

interface MobCatalogFile {
  mobs?: MobEntry[]
}

let CATALOG: readonly MobEntry[] | null = null
let LOADING: Promise<readonly MobEntry[]> | null = null
const listeners = new Set<() => void>()

/** The catalog, once loaded; null before (and the caller should not wait on it). */
export function loadedMobCatalog(): readonly MobEntry[] | null {
  return CATALOG
}

/** True once the catalog is in: the `useSyncExternalStore` snapshot (a stable primitive). */
export function mobCatalogLoaded(): boolean {
  return CATALOG !== null
}

/** Start the load (once) and resolve with every mob, in scrape order. */
export function loadMobCatalog(): Promise<readonly MobEntry[]> {
  LOADING ??= import('../../data/eqlegends/mobs.json').then((mod) => {
    // Read through `unknown`, as mobSearch.ts does: the JSON's inferred type moves with the data.
    const raw: unknown = mod.default
    CATALOG = (raw as MobCatalogFile).mobs ?? []
    for (const listener of listeners) listener()
    return CATALOG
  })
  return LOADING
}

/** Called once when the catalog arrives; returns the unsubscribe. */
export function subscribeMobCatalog(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
