// NavRows.tsx - the left menu's rows and group headings, drawn expanded or as the icon rail (owner,
// 2026-12-02: "also make the sidebar colapsable to the icons with over text"). Split out of
// NavDrawer.tsx, which keeps the GROUPS table, the folds' keys and the drawer itself.
//
// IN THE RAIL a row is its icon, with its name (and "(beta)") in a tooltip to the right: the app's
// own Tooltip, quick to open, and opened by keyboard focus too. The row keeps its testid, its
// selected state, its badge (pinned to the icon's corner) and its accessible name, so the nav reads
// the same to a screen reader either way.

import type { JSX } from 'react'
import { Box, Collapse, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import { Tooltip } from '../lib/Tooltip'
import { useBoolPref } from '../features/combat/useCombatPrefs'
import { BETA_WORD, navRowName, navRowTip, railHeading } from '@shared/navRail'
import { canHide, groupShown, rowShow } from '@shared/navHidden'
import { NavHideEye } from './NavHideEye'
import type { NavHidden } from './useNavHidden'
import {
  BETA_MARK_SX,
  BETA_NAME_SX,
  GROUP_HEADING_SX,
  GROUP_HEADING_TEXT_SX,
  NAV_GROUP_INDENT,
  NAV_ICON_SX,
  NAV_ROW_HIDEABLE_SX,
  NAV_ROW_SX,
  NAV_ROW_WRAP_SX,
  NAV_TEXT_SX,
  RAIL_BADGE_SX,
  RAIL_DIVIDER_SX,
  RAIL_ICON_SX,
  RAIL_ROW_SX
} from './navSx'
import { VIEW_LABELS, isBetaView, type View } from '../appViews'

/** A row is a view + an icon. The LABEL is not a field: it comes from `VIEW_LABELS`, the one
 *  place a tab is named, because a drill's Back button now says those names too (navOrigin.ts). */
export interface NavRow {
  view: View
  icon: JSX.Element
  /** trailing state chip, when a row has one to state; in the rail it sits on the icon's corner */
  badge?: JSX.Element
  /**
   * ONE ROW, SEVERAL VIEWS (JOS-324). A row whose destination is an AREA rather than a single
   * view lists every view drawn inside it here, and reads `selected` while ANY of them is up —
   * so the drawer keeps agreeing with the screen when the in-area tab bar moves you sideways.
   * Absent ⇒ the ordinary rule, and the ordinary rule is still the one nearly every row follows.
   */
  area?: readonly View[]
  /**
   * Which view the row OPENS, when that is not simply `view`. The gear row opens the area at the
   * tab you last stood on (appViews.ts `loadGearTab`) — a function rather than a value because
   * that answer is read from localStorage at CLICK time, not at module load.
   */
  opens?: () => View
  /**
   * What the ROW is called, when that is not what its landing view is called.
   *
   * Absent for every row but one, and the exception earns it: the Spells area's first tab is the
   * Spellbook, so `VIEW_LABELS.spells` reads "Spellbook" — the right word for a tab and the wrong
   * one for a row that also leads to Upgrades and Loadout. The gear row does not need this because
   * its area and its first tab happen to share a word.
   *
   * It is NOT a licence to rename tabs from here: `VIEW_LABELS` is still the one place a VIEW is
   * named, and this names an AREA, which is a different thing that had no home until now.
   */
  label?: string
}

/** A heading over a run of rows. `id` is the testid suffix (`nav-group-<id>`) and the tail of the
 *  fold's storage key, stable while the heading copy is free to change. */
export interface NavGroup {
  id: string
  heading: string
  rows: NavRow[]
}

/** The rail's hover text opens this quickly: a rail you must wait on is no use. */
const RAIL_TIP_DELAY_MS = 80

/**
 * In the rail, `children` wears `title` as a tooltip to its right; expanded, the title is empty and
 * MUI draws no tooltip. Always the same wrapper, so collapsing or expanding never remounts a row:
 * the collapse button keeps keyboard focus through its own press.
 */
export function RailTip({ rail, title, children }: { rail: boolean; title: string; children: JSX.Element }): JSX.Element {
  return (
    <Tooltip title={rail ? title : ''} placement="right" enterDelay={RAIL_TIP_DELAY_MS} enterNextDelay={0}>
      {children}
    </Tooltip>
  )
}

/* NO "beta" CHIP ANY MORE (owner, 2026-11-28: "everything's beta lol"). Gear and Spells wore the
 * last two; the `badge` slot stays for a row with live state to state (the AA row's count).
 * Since 2026-12-02 a tab in `BETA_VIEWS` (appViews.ts) carries a quiet "(beta)" in its label
 * instead: text, not a chip, and data, not a row field. */

/** The name, then a smaller, dimmer "(beta)". The name never wraps or shrinks; the mark clips. */
function BetaLabel({ label, view }: { label: string; view: View }): JSX.Element {
  return (
    <Box component="span" sx={{ display: 'flex', alignItems: 'baseline', minWidth: 0 }}>
      <Box component="span" sx={BETA_NAME_SX}>
        {label}
      </Box>
      <Box component="span" data-testid={`nav-${view}-beta`} aria-hidden sx={BETA_MARK_SX}>
        ({BETA_WORD})
      </Box>
    </Box>
  )
}

/** Whether `view` is on screen under `row`. */
function rowHolds(row: NavRow, view: View): boolean {
  return row.area ? row.area.includes(view) : view === row.view
}

/** What a row is called: its own `label`, else its view's name. */
export function navRowLabel(row: NavRow): string {
  return row.label ?? VIEW_LABELS[row.view]
}

/** The row button's metrics: the rail's centred icon, or the menu row, with the eye's gutter. */
function rowSx(rail: boolean, hideable: boolean): typeof RAIL_ROW_SX | typeof NAV_ROW_SX | typeof NAV_ROW_HIDEABLE_SX {
  if (rail) return RAIL_ROW_SX
  return hideable ? NAV_ROW_HIDEABLE_SX : NAV_ROW_SX
}

/** One nav row. `data-testid="nav-<view>"` is the stable handle the e2e clicks. A tab in
 *  `BETA_VIEWS` reads "Quests (beta)" and is named "Quests, beta" (owner, 2026-12-02).
 *
 *  HIDEABLE when `hide` is given (owner, 2026-12-02): a row the player hid draws nothing, expanded or
 *  in the rail, unless its tab is on screen; then it stays, with its crossed eye pinned. The eye is
 *  expanded-only and sits beside the button, never in it (`NavHideEye`). */
export function NavRowButton({
  row,
  view,
  rail,
  onSelect,
  hide
}: {
  row: NavRow
  view: View
  rail: boolean
  onSelect: (v: View) => void
  hide?: NavHidden
}): JSX.Element | null {
  const show = hide === undefined ? 'shown' : rowShow(row, hide.hidden, view)
  if (show === 'hidden') return null
  const label = navRowLabel(row)
  const beta = isBetaView(row.view)
  const hideable = hide !== undefined && canHide(row.view)
  const button = (
    <RailTip rail={rail} title={navRowTip(label, beta)}>
      <ListItemButton
        data-testid={`nav-${row.view}`}
        data-hidden={show === 'current' ? 'true' : undefined}
        aria-label={navRowName(label, beta)}
        selected={rowHolds(row, view)}
        onClick={() => onSelect(row.opens ? row.opens() : row.view)}
        sx={rowSx(rail, hideable)}
      >
        <ListItemIcon sx={rail ? RAIL_ICON_SX : NAV_ICON_SX}>{row.icon}</ListItemIcon>
        {!rail && <ListItemText primary={beta ? <BetaLabel label={label} view={row.view} /> : label} sx={NAV_TEXT_SX} />}
        {row.badge && (rail ? <Box sx={RAIL_BADGE_SX}>{row.badge}</Box> : row.badge)}
      </ListItemButton>
    </RailTip>
  )
  if (!hideable) return button
  return (
    <Box sx={NAV_ROW_WRAP_SX}>
      {button}
      {!rail && (
        <NavHideEye
          label={label}
          hiddenNow={show === 'current'}
          testid={`nav-hide-${row.view}`}
          onPress={() => hide.setHidden(row.view, show !== 'current')}
        />
      )}
    </Box>
  )
}

/** The heading's two looks: the uppercase title with its chevron, or the rail's divider / "more". */
function GroupHeading({
  group,
  open,
  holdsView,
  rail,
  onToggle
}: {
  group: NavGroup
  open: boolean
  holdsView: boolean
  rail: boolean
  onToggle: () => void
}): JSX.Element {
  const r = railHeading(group.heading, open, holdsView)
  const shared = {
    dense: true,
    'data-testid': `nav-group-${group.id}`,
    'aria-label': group.heading,
    'aria-expanded': open,
    onClick: onToggle
  }
  if (rail) {
    return (
      <RailTip rail title={r.tip}>
        <ListItemButton {...shared} selected={r.selected} sx={r.mark === 'divider' ? RAIL_DIVIDER_SX : RAIL_ROW_SX}>
          {r.mark === 'divider' ? (
            <Box sx={{ height: '1px', width: '100%', bgcolor: 'divider' }} />
          ) : (
            <MoreHorizIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          )}
        </ListItemButton>
      </RailTip>
    )
  }
  return (
    <RailTip rail={false} title={r.tip}>
      <ListItemButton {...shared} selected={!open && holdsView} sx={GROUP_HEADING_SX}>
        <Typography sx={{ color: 'text.secondary', ...GROUP_HEADING_TEXT_SX }}>{group.heading}</Typography>
        <Box sx={{ ml: 'auto', display: 'flex', color: 'text.secondary' }}>
          {open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
        </Box>
      </ListItemButton>
    </RailTip>
  )
}

/**
 * One heading and the rows it folds. THE FOLD IS THE USER'S (owner ask, 2026-09-12: "maybe I
 * don't care about stats or config so I don't want to see it"): it persists per group across
 * restarts and, through `useBoolPref`, across windows. A collapsed group is never forced open by
 * navigation - a deep link into a hidden row would otherwise undo a choice the user made on
 * purpose - so instead the heading itself reads `selected` while one of its hidden rows is the
 * view on screen, and the drawer still agrees with the screen.
 *
 * THE RAIL KEEPS THE SAME FOLD (2026-12-02): an open group is a thin divider over its icons, a
 * folded one a single "more" mark that unfolds it; the rail never folds or unfolds by itself, so
 * expanding the menu again shows the groups exactly as the player left them (`railHeading`).
 *
 * `Collapse` keeps the rows mounted, so every `nav-<view>` testid exists whether or not it is
 * visible; the e2e clicks land on a fresh userData where every group is open. A row the player
 * HID is the exception: it is not rendered at all (`rowShow`).
 */
export function NavGroupSection({
  group,
  foldKey,
  view,
  rail,
  onSelect,
  hide
}: {
  group: NavGroup
  foldKey: string
  view: View
  rail: boolean
  onSelect: (v: View) => void
  hide: NavHidden
}): JSX.Element | null {
  const [open, setOpen] = useBoolPref(foldKey, true)
  const holdsView = group.rows.some((r) => rowHolds(r, view))
  // A group whose every row the player hid has no heading either (owner, 2026-12-02).
  if (!groupShown(group.rows, hide.hidden, view)) return null
  return (
    <>
      <GroupHeading group={group} open={open} holdsView={holdsView} rail={rail} onToggle={() => setOpen(!open)} />
      <Collapse in={open}>
        {/* Indented 4px under the heading (owner, 2026-11-26); Overview and Preferences, which
            sit under no heading, are not. The rail centres every icon and has no indent. */}
        <List component="div" disablePadding sx={{ pl: rail ? 0 : NAV_GROUP_INDENT }}>
          {group.rows.map((row) => (
            <NavRowButton key={row.view} row={row} view={view} rail={rail} onSelect={onSelect} hide={hide} />
          ))}
        </List>
      </Collapse>
    </>
  )
}
