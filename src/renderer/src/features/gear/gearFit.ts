// gear/gearFit.ts: WHAT EACH GEAR TABLE COLUMN DRAWS, for the shared column fit (`lib/columnFit.ts`; owner,
// 2026-12-12: "just allow things to increase to maximums if they need to (set some max)").
//
// Until 2026-12-12 the automatic layout stated PERCENTAGES of the pane, and at a 1000 px window they cut
// the Wish button to "ADI", Slot to "CH…", the Level header to "Leve" and Zone to "Old …". Now each column
// is as wide as its header and its widest cell over every row the filters leave (one line, measured in the
// app's font), up to its kind's maximum (`gearHeaders.columnMaxPx`), and never under its header floor
// (`gearHeaders.headerMinPx`). The Item column takes what the others leave and never less than its own
// fit; a pane narrower than the sum scrolls the table sideways in its own box. A width the user dragged
// or fitted still wins (`gearHeaders.statedColumnPx`), inside the same max.

import type { GearDerivedOpts } from '@shared/planner/gearScale'
import type { FitColumn, FitMetrics } from '../../lib/columnFit'
import { classesCellText, type GearSortKey } from './gearFilter'
import { gearCellText } from './gearColumns'
import { HEADER_PAD_PX, columnFitKind, columnMaxPx, headerLabel, headerMinPx } from './gearHeaders'
import { ownedCellText, ownershipFor, type GearOwnershipMap } from './gearOwnership'
import type { GearViewRow } from './gearData'

/**
 * The gear table's cells: 14 px text, 8 a side (`gearColumns.TEXT_PAD` and `NUMERIC_PAD`, owner 2026-12-14: MUI's
 * 16 a side put the stat columns behind a sideways scroll at a 1280 px window), the centred header's own padding
 * (GearTableHead, `HEADER_PAD_PX` a side, 500 weight), and `cover`: each column holds 95% of its non-empty cells whole. Over
 * 7,042 items a column's widest 5% are long tails (a Level cell listing three zones, "PRIMARY RANGE SECONDARY
 * AMMO"), and fitting them widened the column for every row; those few ellipsize with their title (the name
 * with its compare card). Measured 2026-12-12 in the app's font: p95 Slot 139, Zone 146, Level 43, Mob 158,
 * Item 208 px, against maxima of 236, 185, 421, 226 and 291.
 */
export const GEAR_FIT_METRICS: FitMetrics = { size: 14, headSize: 14, headWeight: 500, pad: 16, headPad: 2 * HEADER_PAD_PX, cover: 0.95 }

/**
 * THE WORD COLUMNS FIT THEIR TYPICAL TEXT (owner, 2026-12-14, Gear at 1280 px: "size the Gear table's columns to
 * their typical text"): the Item name, Own, Source, Slot, Classes, Zone and Mob hold seven in ten of their
 * non-empty cells whole; the longer rest ellipsizes with its title (the name with its compare card). The
 * numbers and Level keep the table's 0.95: a cut number is worse than a cut zone. Drawn at 0.75 in the e2e
 * fixture at 1280 (2026-12-14): Item 197, Own 96, Slot 74, Zone 122, Mob 146 px, the set 25 px over its 1002 px
 * pane; hence 0.7 and the header's 4 px a side (`HEADER_PAD_PX`).
 */
const TYPICAL_COVER = 0.7
const TYPICAL: ReadonlySet<string> = new Set(['name', 'owned', 'source', 'slot', 'classes', 'zone', 'mob'])

/** The compact wish button's fixed width (WishToggle: 66, "Remove") and the cell's slim padding (4 + 4). */
const WISH_PX = 66
/** The item icon (22) and the Stack's gap after it (4). */
const ICON_PX = 26

/** A list cell's text: its first entry and a "+N" for the rest (GearTable's OverflowCell). */
const firstOf = (values: readonly string[]): string => {
  const first = values[0]
  if (first === undefined) return ''
  return values.length > 1 ? `${first} +${String(values.length - 1)}` : first
}

/** One drawn column's fit description, by its id (`data-col`). */
function columnFor(id: GearSortKey, ownership: GearOwnershipMap | null, derived: GearDerivedOpts): FitColumn<GearViewRow> {
  const base = { id, label: headerLabel(id), kind: columnFitKind(id), sortable: true, min: headerMinPx(id), max: columnMaxPx(id), ...(TYPICAL.has(id) ? { cover: TYPICAL_COVER } : {}) }
  switch (id) {
    case 'name':
      return { ...base, extra: ICON_PX, cell: (r) => r.name }
    case 'wish':
      return { ...base, extra: WISH_PX, pad: 8 }
    case 'owned':
      return { ...base, cell: (r) => (ownership === null ? '' : ownedCellText(ownershipFor(ownership, r))) }
    case 'source':
      return { ...base, cell: (r) => r.source ?? '' }
    case 'slot':
      return { ...base, cell: (r) => r.slots.join(' ') }
    case 'classes':
      return { ...base, cell: (r) => classesCellText(r.classes) }
    case 'zone':
      return { ...base, cell: (r) => firstOf(r.dropZones) }
    case 'zoneLevel':
      return { ...base, cell: (r) => r.dropLevels[0] ?? '' }
    case 'mob':
      return { ...base, cell: (r) => firstOf(r.dropMobs) }
    default:
      return { ...base, cell: (r) => gearCellText(r, id, derived) }
  }
}

/** Every drawn column's fit description, in draw order (`gearColumnIds`). */
export function gearFitColumns(ids: readonly GearSortKey[], ownership: GearOwnershipMap | null, derived: GearDerivedOpts): FitColumn<GearViewRow>[] {
  return ids.map((id) => columnFor(id, ownership, derived))
}
