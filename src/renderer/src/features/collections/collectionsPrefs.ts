// collections/collectionsPrefs.ts — THE TAB'S REMEMBERED CHOICES (owner, 2026-12-02): the look
// (Display case or Simple list) is a hard choice that stays until the player switches back, and
// Compact is one switch for every case plus a fold per case, both kept. Per window, in
// localStorage; a read or write that throws (storage off) leaves the defaults.

export type CollectionsLook = 'case' | 'list'

const LOOK_KEY = 'eq.collections.look'
const COMPACT_KEY = 'eq.collections.compact'
const FLIP_KEY = 'eq.collections.flip'

export function loadLook(): CollectionsLook {
  try {
    return localStorage.getItem(LOOK_KEY) === 'list' ? 'list' : 'case'
  } catch {
    return 'case'
  }
}

export function saveLook(look: CollectionsLook): void {
  try {
    localStorage.setItem(LOOK_KEY, look)
  } catch {
    /* storage off: the choice lasts this session */
  }
}

/** Compact for all, and the cases folded the other way from it (page ids, or `pv-e`/`pv-f`). */
export interface CompactPrefs {
  all: boolean
  flipped: ReadonlySet<string>
}

export function loadCompact(): CompactPrefs {
  try {
    const flipped = JSON.parse(localStorage.getItem(FLIP_KEY) ?? '[]') as unknown
    return {
      all: localStorage.getItem(COMPACT_KEY) === '1',
      flipped: new Set(Array.isArray(flipped) ? flipped.filter((x): x is string => typeof x === 'string') : [])
    }
  } catch {
    return { all: false, flipped: new Set() }
  }
}

export function saveCompact(prefs: CompactPrefs): void {
  try {
    localStorage.setItem(COMPACT_KEY, prefs.all ? '1' : '0')
    localStorage.setItem(FLIP_KEY, JSON.stringify([...prefs.flipped]))
  } catch {
    /* storage off */
  }
}

/** Is this case compact: the global switch, unless this case was folded the other way. */
export function isCompact(prefs: CompactPrefs, key: string): boolean {
  return prefs.all !== prefs.flipped.has(key)
}
