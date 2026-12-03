// navSx — the left menu's row, icon, text and heading styles, shared by the main nav
// (NavDrawer.tsx) and the Preferences rail (features/preferences/PrefsRail.tsx), so the two
// draw alike and both follow the menu's text and row size settings (fork #10; owner, 2026-11-26:
// the Preferences rail "should match the sizing preferences we setup for the side bar").
//
// The sizes are CSS variables set once on each rail's root by `navVars`; a row reads them.

import { navPx, type NavMenuMetrics } from '@shared/navMenu'
import { RAIL_SCROLLBAR } from '@shared/navRail'

/** The menu's width, px. */
export const NAV_WIDTH = 220

/** Compact and quiet: a heading is orientation for the rows under it, never a destination. */
export const GROUP_HEADING_SX = { minHeight: 28, mt: 0.5, py: 0, pr: 1 } as const
export const GROUP_HEADING_TEXT_SX = { fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' } as const

/** A destination row's metrics (fork #10): the `--nav-*` variables `navVars` sets. */
export const NAV_ROW_SX = { minHeight: 'var(--nav-row)', py: 0 } as const
/** A hideable row: its right gutter is the eye's column (`--nav-eye-col`), kept clear of the label,
 *  "(beta)" and the AA "!" whether or not the eye shows (owner, 2026-12-02). */
export const NAV_ROW_HIDEABLE_SX = { ...NAV_ROW_SX, pr: 'var(--nav-eye-col)' } as const
export const NAV_ICON_SX = {
  minWidth: 'var(--nav-icon-col)',
  '& .MuiSvgIcon-root': { fontSize: 'var(--nav-icon)' }
} as const
export const NAV_TEXT_SX = {
  my: 0,
  '& .MuiListItemText-primary': { fontSize: 'var(--nav-text)', lineHeight: 1.3 }
} as const

/** A beta row's name: whole, on one line, never the part that gives way. */
export const BETA_NAME_SX = { whiteSpace: 'nowrap', flexShrink: 0 } as const
/** Its "(beta)": smaller and dimmer than the name, and the part that clips when the row is short. */
export const BETA_MARK_SX = {
  ml: 0.5,
  fontSize: '0.75em',
  color: 'text.disabled',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'clip',
  minWidth: 0,
  flexShrink: 1
} as const

/** The icon rail (owner, 2026-12-02): a row is its icon, centred, at the menu's own row height. */
export const RAIL_ROW_SX = { minHeight: 'var(--nav-row)', py: 0, px: 0, justifyContent: 'center', position: 'relative' } as const
export const RAIL_ICON_SX = { minWidth: 0, '& .MuiSvgIcon-root': { fontSize: 'var(--nav-icon)' } } as const
/** A row's badge in the rail: on the icon's top right corner, a little smaller. */
export const RAIL_BADGE_SX = {
  position: 'absolute',
  top: 0,
  right: 1,
  transform: 'scale(0.8)',
  transformOrigin: 'top right'
} as const
/** An open group's heading in the rail: a thin line between runs of icons. */
export const RAIL_DIVIDER_SX = { minHeight: 13, mt: 0.5, py: 0, px: 1.25 } as const
/** The rail's paper: no sideways scroll, and a thin scrollbar with a gutter on both edges so the
 *  icons stay centred whether or not it scrolls (`RAIL_SCROLLBAR`, counted in `navRailWidth`). */
export const RAIL_PAPER_SX = {
  overflowX: 'hidden',
  scrollbarGutter: 'stable both-edges',
  '&::-webkit-scrollbar': { width: RAIL_SCROLLBAR },
  '&::-webkit-scrollbar-thumb': { borderWidth: 1 }
} as const

/** A hideable row's wrapper (owner, 2026-12-02): the eye (`NavHideEye`, class `eq-nav-eye`) shows on
 *  hover or keyboard focus of the row or of the eye itself, and always on a kept hidden row. */
export const NAV_ROW_WRAP_SX = {
  position: 'relative',
  '& .eq-nav-eye': { opacity: 0 },
  '&:hover .eq-nav-eye, &:has(.Mui-focusVisible) .eq-nav-eye, & .eq-nav-eye:focus-visible, & .eq-nav-eye[data-pinned="true"]': {
    opacity: 1
  }
} as const

/** Rows under a group heading sit this far in (owner, 2026-11-26). */
export const NAV_GROUP_INDENT = '4px'

/** The `--nav-*` variables for a rail's root element. */
export function navVars(menu: NavMenuMetrics): Record<string, string> {
  return {
    '--nav-row': navPx(menu.rowPx),
    '--nav-text': navPx(menu.textPx),
    '--nav-icon': navPx(menu.iconPx),
    '--nav-icon-col': navPx(menu.iconCol),
    '--nav-eye': navPx(menu.eyePx),
    '--nav-eye-col': navPx(menu.eyeCol)
  }
}
