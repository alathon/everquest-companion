// shared/navRail.ts - the left menu's beta marks and its icon rail (owner, 2026-12-02: "mark quests
// and the new collections tabs with the (beta) next to them on the side panel"; "also make the
// sidebar colapsable to the icons with over text"). Zero-import, like shared/navMenu.ts, so the
// rules are node-tested; NavDrawer.tsx and NavRows.tsx draw them. Which tabs are in beta is
// `BETA_VIEWS` in appViews.ts.

/** The word the beta mark says, in brackets beside the tab's name. */
export const BETA_WORD = 'beta'

/** A row's accessible name, the same expanded or collapsed: "Quests, beta". */
export function navRowName(label: string, beta: boolean): string {
  return beta ? `${label}, ${BETA_WORD}` : label
}

/** A row's name as one line of text, the rail's hover text: "Quests (beta)". */
export function navRowTip(label: string, beta: boolean): string {
  return beta ? `${label} (${BETA_WORD})` : label
}

/** Where the rail choice is kept: renderer localStorage, '1'/'0' through `useBoolPref`, like the folds. */
export const NAV_RAIL_KEY = 'eq.nav.rail'
/** Absent means expanded: nothing changes for a player until they collapse the menu. */
export const NAV_RAIL_DEFAULT = false

/** Space either side of an icon in the rail, px. */
export const RAIL_PAD = 12
/**
 * The rail's own scrollbar, px: thin, with a gutter kept on BOTH edges, so the icons stay centred
 * whether or not the rail scrolls (it does at the default window: every row of every open group
 * is about 90px taller than the window).
 */
export const RAIL_SCROLLBAR = 4

/** The rail's width for an icon of `iconPx` (navMenu's `iconPx`): the icon, a pad and a gutter each side. */
export function navRailWidth(iconPx: number): number {
  return iconPx + (RAIL_PAD + RAIL_SCROLLBAR) * 2
}

/** What a group heading draws in the rail. */
export interface RailHeading {
  /** An open group is a thin divider; a folded one is a single "more" mark that unfolds it. */
  mark: 'divider' | 'more'
  /** Whether the group's rows are drawn: the player's fold, untouched by the rail. */
  showRows: boolean
  /** A folded group reads selected while one of its hidden rows is on screen, as its heading does. */
  selected: boolean
  /** The mark's hover text. */
  tip: string
}

/**
 * The rail's rule for a group, from the same fold the expanded menu keeps. The rail never writes
 * the fold by itself: only a press on the heading does, in either mode, so a group folded before
 * the menu collapsed is still folded when it expands again.
 */
export function railHeading(heading: string, open: boolean, holdsView: boolean): RailHeading {
  if (open) return { mark: 'divider', showRows: true, selected: false, tip: `${heading} (click to fold)` }
  return { mark: 'more', showRows: false, selected: holdsView, tip: `${heading}: folded, click to show` }
}

/** The nav element's id, which the collapse button names as what it controls. */
export const NAV_ID = 'eq-main-nav'

/** The collapse button's accessible name and hover text: what pressing it will do. It sits in the
 *  title bar left of the app's name (owner, 2026-12-02: "is there a way it doesn't have to take up
 *  an entire row itself?"), the same place expanded and collapsed, above the rail's icons. */
export function railToggleLabel(rail: boolean): string {
  return rail ? 'Expand menu' : 'Collapse menu to icons'
}
