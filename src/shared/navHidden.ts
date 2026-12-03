// shared/navHidden.ts - tabs a player hid from the left menu (owner, relayed 2026-12-02: "in the
// expanded view, they can add a tab to IGNORE (eye icon), and to get it back maybe a button or
// preference somewhere that lets them show them"). Zero-import, node-tested; NavRows.tsx,
// NavHiddenFoot.tsx and Preferences > Appearance > Left menu read it through useNavHidden.ts.
//
// HIDING ONLY TAKES THE ROW AWAY. The tab still opens from links, Back buttons and the Overlays
// menu; and while it is the tab on screen its row stays, marked hidden, so the player is never on a
// page with no selected row in the menu.

/** Renderer localStorage, app-wide like the folds and the rail: a JSON array of row view ids. */
export const NAV_HIDDEN_KEY = 'eq.nav.hidden'

/** Rows that can never be hidden: Preferences is the way into settings, and where tabs come back. */
export const NEVER_HIDDEN: readonly string[] = ['preferences']

/** A row as this module sees it: its view id, and the views drawn under it when it is an area. */
export interface HideableRow {
  view: string
  area?: readonly string[]
}

/** The stored list. Absent, blank, not JSON or not an array is nothing hidden; junk entries drop. */
export function readHiddenTabs(raw: string | null): string[] {
  if (raw === null || raw.trim() === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const out: string[] = []
  for (const v of parsed) {
    if (typeof v === 'string' && /^\w+$/.test(v) && !NEVER_HIDDEN.includes(v) && !out.includes(v)) out.push(v)
  }
  return out
}

/** What to store for `list`: null (remove the key) when nothing is hidden. */
export function writeHiddenTabs(list: readonly string[]): string | null {
  const clean = readHiddenTabs(JSON.stringify(list))
  return clean.length === 0 ? null : JSON.stringify(clean)
}

/** `list` with `view` hidden or shown. A row that can never be hidden is left alone. */
export function setTabHidden(list: readonly string[], view: string, hide: boolean): string[] {
  if (hide) return NEVER_HIDDEN.includes(view) || list.includes(view) ? [...list] : [...list, view]
  return list.filter((v) => v !== view)
}

/** Can the player hide this row? */
export function canHide(view: string): boolean {
  return !NEVER_HIDDEN.includes(view)
}

/** Is `current` on screen under this row? */
function holds(row: HideableRow, current: string): boolean {
  return row.area ? row.area.includes(current) : row.view === current
}

/**
 * How a row draws: `shown`; `hidden` (no row at all, expanded or in the rail); or `current`, a
 * hidden row kept because its tab is on screen, drawn with a mark that says it is hidden.
 */
export type RowShow = 'shown' | 'hidden' | 'current'

export function rowShow(row: HideableRow, hidden: readonly string[], current: string): RowShow {
  if (!hidden.includes(row.view)) return 'shown'
  return holds(row, current) ? 'current' : 'hidden'
}

/** A group draws its heading only while some row of it draws. */
export function groupShown(rows: readonly HideableRow[], hidden: readonly string[], current: string): boolean {
  return rows.some((r) => rowShow(r, hidden, current) !== 'hidden')
}

/** The rows `hidden` takes away, in menu order: the foot control's list and its count. */
export function hiddenRows<T extends HideableRow>(rows: readonly T[], hidden: readonly string[]): T[] {
  return rows.filter((r) => hidden.includes(r.view))
}

/** Is `view` drawn under a row the player hid? (A view under no row, like Preferences, is not.) */
export function viewHidden(view: string, rows: readonly HideableRow[], hidden: readonly string[]): boolean {
  return rows.some((r) => hidden.includes(r.view) && holds(r, view))
}

/**
 * THE FRONT DOOR: where the app goes when it has no page of the player's to go to. Overview, unless
 * the player hid it; then the first tab the menu still shows; Overview again if every tab is hidden
 * (its row then stays, marked, by `rowShow`). Startup with no remembered page, and a spell page
 * closed with nothing to go Back to, both land here.
 */
export function frontDoor<V extends string>(rows: readonly (HideableRow & { view: V })[], hidden: readonly string[], dflt: V): V {
  if (!viewHidden(dflt, rows, hidden)) return dflt
  return rows.find((r) => !hidden.includes(r.view))?.view ?? dflt
}

/**
 * Which tab the app opens on (owner, relayed 2026-12-02: with Overview hidden, the last page the
 * player had open, else the first visible tab). The app already reopened the last page on every
 * launch (`eq.view`); that stays. A remembered page the player has since hidden is not reopened:
 * the front door is. `stored` is null when nothing is remembered or the build no longer draws it.
 */
export function landingView<V extends string>(
  stored: V | null,
  rows: readonly (HideableRow & { view: V })[],
  hidden: readonly string[],
  dflt: V
): V {
  if (stored !== null && !viewHidden(stored, rows, hidden)) return stored
  return frontDoor(rows, hidden, dflt)
}
