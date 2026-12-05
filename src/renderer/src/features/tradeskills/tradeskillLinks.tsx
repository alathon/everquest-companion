// tradeskills/tradeskillLinks.tsx — every name in the Tradeskills section, drawn the way the other
// tabs draw it (owner, 2026-11-20: "the standard item viewing on hover, hyper link etc").
//
//   item   `DonorName` with its card: the item window on hover, its Loot page on click, as on the
//          Wish list and the Bazaar. Where the line the name sits on has an action of its own
//          about that item (Home's "Your plan", a tile's "Next", a recipe table row), the click
//          does that instead (`act`), and the hover card stays (owner, 2026-11-20: "clicking the
//          item next to Your plan should take me to the plan").
//   recipe A craftable item's name (one the recipe book makes, whatever its era) is followed by a
//          small tradeskill icon that opens that item's recipe in Make an item (owner, 2026-12-04:
//          "Sometimes I want to go to the tradeskill for an item, not to the item page"). The name
//          still opens the item page. Not drawn beside a name that has an action of its own
//          (`act`), nor where the caller says the recipe is already the one open (`recipe={false}`:
//          the plan's head, the picked recipe's head with its "Plan this item", a search result
//          with its Plan button). This section only, until the owner has seen it.
//   mob    `CellLink` to the mob's page, resolved by `gear/dropLinks.dropMobTarget`.
//   zone   `CellLink` to the Maps tab when `dropZoneTarget` resolves the spelling; plain text when
//          it refuses (`Various`), never a nearest guess.
//   merchant  the mob link too, when the mob catalog holds the name on one page; else plain text.
//             Beside it, "Show on map" when the Maps tab would draw that mob's pin
//             (maps/mapFocus.ts `pinTarget`): the Maps tab opens with the pin ringed and centred.
//
// The doors are the app router's own openers, handed down once through a context.

import { createContext, useContext, type JSX, type MouseEvent } from 'react'
import { Box, IconButton } from '@mui/material'
import ConstructionIcon from '@mui/icons-material/Construction'
import type { ZoneShort } from '@shared/maps'
import type { BookRecipe } from '@shared/tradeskillBook'
import { sourceItemKey, type ItemSource } from '@shared/itemSources'
import { merchantEntry, merchantIndex, type MerchantIndex } from '@shared/tradeskillMerchant'
import { CellLink } from '../../lib/CellLink'
import { ItemIcon } from '../../lib/ItemIcon'
import { Tooltip } from '../../lib/Tooltip'
import { dropMobTarget, dropZoneTarget } from '../gear/dropLinks'
import { pinTarget, type MapFocus } from '../maps/mapFocus'
import { useTravelEra } from '../maps/useMapData'
import { MOB_CATALOG } from '../mobs/mobSearch'
import type { MobTarget } from '../mobs/mobTarget'
import { DonorName } from '../planner/PlannerChips'

export interface TradeskillDoors {
  /** An item's page on the Loot tab (App's `openLoot`). */
  onOpenLoot: (item: string) => void
  /** A mob's page (App's `openMob`). */
  onOpenMob: (target: MobTarget) => void
  /** A zone on the Maps tab (App's `openMapZone`). */
  onOpenMapZone: (zone: ZoneShort) => void
  /** The Gear tab with its search box filled (App's `openGearSearch`). */
  onOpenGearSearch: (text: string) => void
  /** The Maps tab at a mob's pin, with a Back to this section (App's `openMapAt`). */
  onOpenMapAt: (focus: MapFocus) => void
  /** The section's own "Make an item" screen on an item (TradeskillsView); on that recipe of it when `id` names one. */
  onPlanRecipe: (recipe: PlanTarget) => void
  /** Whether the recipe book holds a recipe that makes the item (by its key): its name then wears the recipe button. */
  canPlan: (key: string) => boolean
}

/** An item to plan: its key (`BookRecipe.key`), and which of its recipes when the caller knows. */
export interface PlanTarget {
  key: string
  id?: string
}

/**
 * Which recipe the button after an item's name opens: absent, the item's own, found by its name;
 * a target to name the key (a material's, which the book resolved) or the recipe; `false` for none.
 */
export type RecipeAsk = PlanTarget | false

/** The button's target for a line that holds its recipe (a route step, a faction row); by the name when it holds none. */
export function recipeAskOf(recipe: Pick<BookRecipe, 'key' | 'id'> | null): PlanTarget | undefined {
  return recipe === null ? undefined : { key: recipe.key, id: recipe.id }
}

const DoorsContext = createContext<TradeskillDoors | null>(null)

export const DoorsProvider = DoorsContext.Provider

/** The section's doors, or null outside a provider: the caller then draws plain text. */
export function useDoors(): TradeskillDoors | null {
  return useContext(DoorsContext)
}

const RECIPE_TIP = 'Open recipe'

const RECIPE_BUTTON_SX = {
  p: 0.25,
  flexShrink: 0,
  color: 'text.secondary',
  '&:hover': { color: 'primary.main' },
  '& .MuiSvgIcon-root': { fontSize: 14 }
} as const

/**
 * The small tradeskill icon after a craftable item's name: Make an item on that item. Nothing
 * outside the section's provider, or for an item no recipe makes. The click stops here, so a row
 * the name sits in (a recipe table line, a route step) does not also take it.
 */
export function RecipeButton({ name, ask }: { name: string; ask?: PlanTarget }): JSX.Element | null {
  const doors = useContext(DoorsContext)
  const target: PlanTarget = ask ?? { key: sourceItemKey(name) }
  if (doors?.canPlan(target.key) !== true) return null
  return (
    <Tooltip title={RECIPE_TIP}>
      <IconButton
        size="small"
        aria-label={`Open the recipe for ${name}`}
        data-testid="tradeskill-recipe-open"
        onClick={(e: MouseEvent) => {
          e.stopPropagation()
          doors.onPlanRecipe(target)
        }}
        sx={RECIPE_BUTTON_SX}
      >
        <ConstructionIcon />
      </IconButton>
    </Tooltip>
  )
}

/**
 * Words that open a recipe in Make an item: the "Made with: <skill> · trivial N · <container>"
 * line under a made material. Plain words outside the section's provider.
 */
export function RecipeTextLink({ text, target }: { text: string; target: PlanTarget }): JSX.Element {
  const doors = useContext(DoorsContext)
  if (doors === null) return <>{text}</>
  return (
    <Tooltip title={RECIPE_TIP}>
      <span data-testid="tradeskill-recipe-text-link">
        <CellLink
          text={text}
          onOpen={() => {
            doors.onPlanRecipe(target)
          }}
        />
      </span>
    </Tooltip>
  )
}

/**
 * An item name. Outside a provider it is the same name with its card and no click. With `act`
 * the click does that instead of opening the item's Loot page. Without one, a craftable item's
 * name is followed by its recipe button (`recipe`, above).
 */
export function ItemLink({ name, bold, act, recipe }: { name: string; bold?: boolean; act?: () => void; recipe?: RecipeAsk }): JSX.Element {
  const doors = useContext(DoorsContext)
  return (
    <>
      <DonorName name={name} bold={bold} card onOpen={act ?? doors?.onOpenLoot} />
      {act === undefined && recipe !== false && <RecipeButton name={name} ask={recipe} />}
    </>
  )
}

const LABEL_SX = { display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 } as const

/**
 * `wrap`: the name runs onto a second line instead of ending in dots. The name's own style
 * (planner/PlannerChips `DonorName`) keeps it on one line and cuts it; a list whose reader has
 * to act on the name (the shopping list) undoes that here, for that list alone.
 */
const WRAP_SX = {
  ...LABEL_SX,
  alignItems: 'flex-start',
  '& [data-testid="planner-donor-name"]': { whiteSpace: 'normal', overflow: 'visible', textOverflow: 'clip', overflowWrap: 'anywhere' }
} as const

interface ItemLabelProps {
  name: string
  bold?: boolean
  wrap?: boolean
  act?: () => void
  recipe?: RecipeAsk
}

/** An item's icon and name on one line; with `wrap`, on as many lines as the name takes. */
export function ItemLabel({ name, bold, wrap, act, recipe }: ItemLabelProps): JSX.Element {
  return (
    <Box sx={wrap === true ? WRAP_SX : LABEL_SX}>
      <ItemIcon name={name} />
      <ItemLink name={name} bold={bold} act={act} recipe={recipe} />
    </Box>
  )
}

export function ZoneLink({ zone }: { zone: string }): JSX.Element {
  const doors = useContext(DoorsContext)
  const stem = doors === null ? null : dropZoneTarget(zone)
  if (doors === null || stem === null) return <>{zone}</>
  return (
    <span data-testid="tradeskill-zone-link">
      <CellLink
        text={zone}
        onOpen={() => {
          doors.onOpenMapZone(stem)
        }}
      />
    </span>
  )
}

export function MobLink({ source }: { source: ItemSource }): JSX.Element {
  const doors = useContext(DoorsContext)
  if (doors === null) return <>{source.mob}</>
  return (
    <span data-testid="tradeskill-mob-link">
      <CellLink
        text={source.mob}
        onOpen={() => {
          doors.onOpenMob(dropMobTarget(source.mob, source.mobPage ?? ''))
        }}
      />
    </span>
  )
}

// Built once per window, off the catalog the Mobs tab already loaded (gear/dropLinks' arrangement).
let MERCHANTS: MerchantIndex | null = null

/**
 * A merchant's name, from the log's purchase lines or from the recipe guide: the standard mob
 * link when the catalog holds that name on one page (`shared/tradeskillMerchant`), plain text
 * when it does not. `zone` chooses between pages that share the name.
 */
export function MerchantLink({ name, zone }: { name: string; zone?: string }): JSX.Element {
  const doors = useContext(DoorsContext)
  MERCHANTS ??= merchantIndex(MOB_CATALOG)
  const entry = doors === null ? null : merchantEntry(MERCHANTS, name, zone)
  if (doors === null || entry === null) return <>{name}</>
  return (
    <span data-testid="tradeskill-merchant-link">
      <CellLink
        text={name}
        onOpen={() => {
          doors.onOpenMob({ mob: entry.name, entry })
        }}
      />
    </span>
  )
}

const MAP_LINK_TIP = "Opens the Maps tab on this merchant's pin."

/**
 * " · Show on map" after a merchant's line: the Maps tab on that merchant's own pin. Drawn only
 * when the catalog holds the merchant (`MerchantLink`'s rule) AND the Maps tab would pin it there
 * under its own era switch; otherwise nothing, and the line's zone link is the way to the map.
 */
export function MerchantMapLink({ name, zone }: { name: string; zone?: string }): JSX.Element | null {
  const doors = useContext(DoorsContext)
  const eraOnly = useTravelEra()
  MERCHANTS ??= merchantIndex(MOB_CATALOG)
  const entry = doors === null ? null : merchantEntry(MERCHANTS, name, zone)
  const target = entry === null ? null : pinTarget(entry, zone, eraOnly)
  if (doors === null || target === null) return null
  return (
    <>
      {' · '}
      <Tooltip title={MAP_LINK_TIP}>
        <span data-testid="tradeskill-map-link">
          <CellLink
            text="Show on map"
            onOpen={() => {
              doors.onOpenMapAt(target)
            }}
          />
        </span>
      </Tooltip>
    </>
  )
}

/** Zones as a comma list of links. */
export function ZoneList({ zones }: { zones: readonly string[] }): JSX.Element {
  return (
    <>
      {zones.map((zone, i) => (
        <Box key={zone} component="span">
          {i > 0 && ', '}
          <ZoneLink zone={zone} />
        </Box>
      ))}
    </>
  )
}
