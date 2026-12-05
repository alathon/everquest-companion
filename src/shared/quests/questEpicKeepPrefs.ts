// shared/quests/questEpicKeepPrefs.ts - the player's choice for the epic keep list (owner, 2026-12-04:
// "any epic, configurable ... show all and they can remove what they don't want"): the shape, the
// default and how it is read back. Kept apart from questEpicKeep.ts so the view choices
// (questViewPrefs.ts), which the app's always-mounted gate reads, load nothing heavier. Pure.
//
// Stored as what was taken off, so an epic a later data refresh adds (Kunark's) is on until the
// player says otherwise.

export interface EpicKeepPrefs {
  /** the whole list on (the default) or off */
  on: boolean
  /** epic pages taken off */
  offEpics: readonly string[]
  /** single items taken off one epic: `epicItemId(page, key)` */
  offItems: readonly string[]
}

export const DEFAULT_EPIC_KEEP_PREFS: EpicKeepPrefs = { on: true, offEpics: [], offItems: [] }

/** One item of one epic, as `offItems` stores it (a wiki title holds no `|`). */
export const epicItemId = (page: string, key: string): string => `${page}|${key}`

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s !== '') : [])

/** What is stored, over the defaults: anything unreadable is the default. */
export function readEpicKeepPrefs(raw: unknown): EpicKeepPrefs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return DEFAULT_EPIC_KEEP_PREFS
  const r = raw as Record<string, unknown>
  return { on: typeof r.on === 'boolean' ? r.on : true, offEpics: [...new Set(strings(r.offEpics))], offItems: [...new Set(strings(r.offItems))] }
}

const toggled = (list: readonly string[], id: string, keep: boolean): string[] => (keep ? list.filter((x) => x !== id) : [...new Set([...list, id])])

/** The choice with one epic kept (on the list) or taken off. */
export const withEpicKept = (p: EpicKeepPrefs, page: string, keep: boolean): EpicKeepPrefs => ({ ...p, offEpics: toggled(p.offEpics, page, keep) })

/** The choice with one item of one epic kept or taken off. */
export const withEpicItemKept = (p: EpicKeepPrefs, page: string, key: string, keep: boolean): EpicKeepPrefs => ({ ...p, offItems: toggled(p.offItems, epicItemId(page, key), keep) })
