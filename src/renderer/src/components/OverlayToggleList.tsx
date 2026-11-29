// OverlayToggleList.tsx — the overlay on/off rows under their group headers (owner, 2026-11-28:
// "group them into categories with headers", and the same list as a Preferences entry, "but also
// leave it from the drop down title bar area"). ONE list for both surfaces, so they cannot drift:
// the title bar's Overlay menu takes `overlayToggleItems` as its children, and Preferences →
// Overlays → Show overlays draws `OverlayToggleList`. The groups come from
// shared/overlayCategories.ts.

import type { JSX } from 'react'
import { Checkbox, IconButton, ListItemText, ListSubheader, MenuItem, MenuList } from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import type { OverlayKind } from '@shared/types'
// The ONE kind-label map (JOS-405). This menu's wording is what it says, because this menu is
// where a user meets the window in the first place.
import { OVERLAY_KIND_LABEL } from '@shared/overlayLabels'
import { groupByCategory } from '@shared/overlayCategories'
import type { OverlayReset } from './OverlayResetDialog'
import { GROUP_HEADING_TEXT_SX } from './navSx'

/**
 * THE MENU, as a table: `[kind, description]`. Shown under the groups of
 * shared/overlayCategories.ts, each group in this order. The rows carry the history each one used
 * to carry inline:
 *
 *   fight / overall            Task #52, two kinds in Task #54 — the damage meters.
 *   heal-fight / heal-overall  Task #59 — siblings of the damage pair, same per-kind machinery
 *                              (persisted config, position, lock, drill) and the same fight vs
 *                              zone-session selection semantics.
 *   events                     Task #59 — a NON-meter kind on the same per-kind machinery.
 *   buffs / debuffs            JOS-89, split in two by JOS-119. TWO rows because they are two
 *                              windows, separately enabled and separately placed, so "what is on
 *                              me" and "what is on them" can live in different corners.
 *   xp                         JOS-195 — the progress read.
 *   respawn                    JOS-194 — the respawn clocks, and the window this feature is
 *                              actually read in: the Timers tab is where you choose what to clock.
 *   conCard                    JOS-383 — the card that appears when you `/con` a creature.
 *   gaps                       owner, 2026-10-20 — the Wiki Gaps tab's top ten.
 *
 * Every kind from `buffs` through `respawn` ships DEFAULT OFF and this menu is the ONLY way to meet
 * it; `conCard` is the exception in both directions — it ships ON, so this row is how you turn it
 * OFF without going through Preferences. The 'toast' kind is deliberately absent: it is a notifier,
 * not a window a user places.
 *
 * THE NAMES COME FROM shared/overlayLabels.ts (JOS-405); only the DESCRIPTIONS live here: a row
 * has to say what the window is FOR, and nowhere else needs that sentence.
 */
export const OVERLAY_MENU_ROWS: readonly (readonly [OverlayKind, string])[] = [
  ['fight', 'Current fight + fight selector'],
  ['overall', 'Zone total + zone selector'],
  ['heal-fight', 'Healing + absorption, current fight'],
  ['heal-overall', 'Healing + absorption, zone total'],
  ['swing', 'Time to your next weapon swing, from your swings'],
  ['buffs', 'Buffs you have running, with timers'],
  ['debuffs', 'Debuffs and mez you are holding, per target'],
  ['respawn', 'Countdowns started by your own kills'],
  // The Zone & loot overlay (owner, 2026-11-28).
  ['zoneLoot', "This zone's mobs and what they drop"],
  // JOS-383, and the first row here for a kind that ships ON. It is in this menu on the owner's
  // instruction (2026-08-16, the JOS-139 mirroring precedent): a window that appears by itself
  // needs its off switch within reach of the place you are already looking when you want it gone.
  ['conCard', 'Resists, drops and level when you con'],
  ['mapPins', 'Tracked map points over the game map'],
  ['skyQuests', 'Starred Plane of Sky quests and the items they need'],
  ['xp', 'XP per hour, next level, motes per hour'],
  // The one-line overlay (owner, 2026-11-27).
  ['statLine', 'One line of the stats you pick'],
  ['events', 'Alerts, notable loot, quest completions'],
  // The Wiki Gaps overlay (owner, 2026-10-20).
  ['gaps', 'The top 10 of the Wiki Gaps tab you have showing']
]

const GROUPS = groupByCategory(OVERLAY_MENU_ROWS, ([kind]) => kind)

/** What both surfaces hand the list. `testid` prefixes every row's test id, so the two copies
 *  never share one (the menu keeps its `overlay-menu`). */
export interface OverlayToggleProps {
  overlayState: Record<OverlayKind, boolean>
  onToggle: (kind: OverlayKind) => void
  reset: OverlayReset
  testid: string
}

/** One overlay's row: its checkbox toggles the window, its reset button (right) resets just it. */
function OverlayRow({
  kind,
  secondary,
  open,
  props
}: {
  kind: OverlayKind
  secondary: string
  open: boolean
  props: OverlayToggleProps
}): JSX.Element {
  const name = OVERLAY_KIND_LABEL[kind]
  return (
    <MenuItem dense data-testid={`${props.testid}-${kind}`} onClick={() => { props.onToggle(kind) }}>
      <Checkbox size="small" edge="start" checked={open} tabIndex={-1} disableRipple />
      <ListItemText primary={name} secondary={secondary} />
      <IconButton
        size="small"
        edge="end"
        aria-label={`Reset ${name}`}
        title={`Reset ${name} to its default place and look`}
        data-testid={`${props.testid}-reset-${kind}`}
        sx={{ ml: 1, opacity: 0.6, '&:hover': { opacity: 1 } }}
        onClick={(e) => {
          e.stopPropagation()
          props.reset.ask(kind)
        }}
      >
        <RestartAltIcon fontSize="small" />
      </IconButton>
    </MenuItem>
  )
}

/** The headers and rows as a FLAT list: a MUI Menu takes no Fragment as a child. */
export function overlayToggleItems(props: OverlayToggleProps): JSX.Element[] {
  const out: JSX.Element[] = []
  for (const g of GROUPS) {
    out.push(
      <ListSubheader
        key={`group-${g.category}`}
        disableSticky
        data-testid={`${props.testid}-group-${g.category}`}
        sx={{ color: 'text.secondary', bgcolor: 'transparent', lineHeight: '28px', mt: 0.5, ...GROUP_HEADING_TEXT_SX }}
      >
        {g.label}
      </ListSubheader>
    )
    for (const [kind, secondary] of g.items) {
      out.push(<OverlayRow key={kind} kind={kind} secondary={secondary} open={props.overlayState[kind]} props={props} />)
    }
  }
  return out
}

/** The same list outside a menu (Preferences). */
export function OverlayToggleList(props: OverlayToggleProps): JSX.Element {
  return (
    <MenuList dense disablePadding data-testid={props.testid}>
      {overlayToggleItems(props)}
    </MenuList>
  )
}
