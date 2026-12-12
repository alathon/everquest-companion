// gear/BisCells.tsx — THE SHEET: one card per cell of the character sheet with the item the board
// picks, its icon and why; a hover compares it with what is worn there and says where it drops
// (BisCompare.tsx); a click shows the next five. Below it, the loadout's totals against what is worn.
//
// The owner's R1 pass (2026-11-24): the worn line and the source line left the card (the hover and
// the item window carry them); the card gained the item icon, a "+" that adds to the wish list, and
// an amber border when the slot's best is not what is worn; a worn runner-up is highlighted.

import { useEffect, useState, type JSX, type MouseEvent } from 'react'
import { Box, Chip, IconButton, Link, Stack, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CheckIcon from '@mui/icons-material/Check'
import type { ClassAbbr } from '@shared/classCombo'
import { goodBadTint } from '@shared/goodBad'
import type { BisCell, BisSheet } from '@shared/planner/bisSheet'
import type { ObtainNote } from '@shared/planner/bisObtainable'
import { isLoreRow } from '@shared/planner/bisSheet'
import type { GearRow } from '@shared/planner/gear'
import type { TierSetup } from '@shared/planner/tierChips'
import { REVAMP_ERA_TAGS, weaponKindOf, type TierModel } from '@shared/planner/tierWeights'
import type { PlanSlotId } from '@shared/planner/types'
import { actionSentence, ownedNote } from '@shared/owned'
import { ItemIcon } from '../../lib/ItemIcon'
import { CARD_TIP_SX } from '../../lib/Tooltip'
import BisCompare, { type WornCell } from './BisCompare'
import { arrowText, cellLabel, hasteNote, termText, weaponSkillText } from './bisText'
import { ExcludeButton } from './BisExcluded'
import type { ExcludedItems } from './excludedItems'
import { weaponSkillGap } from '@shared/planner/meleeModel'
import { isAnyCell } from '@shared/planner/types'

export type { WornCell } from './BisCompare'

/** The wish list's door, as the Gear table uses it: undefined until the list has loaded. */
export interface BisWishes {
  wished: ReadonlySet<string>
  onToggle?: (row: GearRow, wasWished: boolean) => void
}

export interface BisCellsProps {
  sheet: BisSheet
  worn: ReadonlyMap<PlanSlotId, WornCell>
  model: TierModel
  setup: TierSetup
  classes: readonly ClassAbbr[]
  owned: ReadonlyMap<string, number>
  /** keys held only in the collection book (gearOwnership `collectionOnlyKeys`): tagged "in collection" */
  collected?: ReadonlySet<string>
  wishes: BisWishes
  /** the items taken off the sheet, and the button that takes one off */
  excluded: ExcludedItems
  /** the slider's tier: every item on the sheet, worn ones too, is scaled to it */
  plus: number
  /** item haste that can still count (`itemHasteRoom`), for the hover's worn score */
  hasteRoom?: number
  /** the board's Level box, for the compare's STA note */
  level?: number
  /** with Obtainable on: why a kept item was not judged by level, a recipe makes it or nothing states one (`planner/bisObtainable`) */
  obtainNote?: (row: GearRow) => ObtainNote | null
  onOpenLoot?: (item: string) => void
}

const KIND_LABEL = { '1h': 'one-hander', '2h': 'two-hander', ranged: 'ranged' } as const

/** The untrained-weapon warning for a row in a cell where it swings (never an Any cell); undefined when none. */
function skillWarning(row: GearRow, cell: PlanSlotId, model: TierModel): string | undefined {
  if (isAnyCell(cell)) return undefined
  const gap = weaponSkillGap(row.skill, model.melee.skills)
  return gap === undefined ? undefined : weaponSkillText(gap)
}

/** Is this row what the dump says is worn in the cell? By key when the data knows the worn item, else by name. */
function isWorn(row: GearRow, worn: WornCell | undefined): boolean {
  if (worn === undefined) return false
  return worn.row !== undefined ? worn.row.key === row.key : worn.name.toLowerCase() === row.name.toLowerCase()
}

interface CardTag {
  label: string
  color: 'warning' | 'success' | 'info' | 'default'
  title?: string
}

const OBTAIN_TAGS: Record<ObtainNote, CardTag> = {
  unknown: { label: 'level unknown', color: 'default', title: 'Obtainable: no mob, zone or quest that gives this states a level (sold, unwitnessed, or a quest whose items state none), so it is kept.' },
  crafted: { label: 'crafted', color: 'default', title: 'Obtainable: a tradeskill recipe makes this, so it is kept whatever its drops say (the item or its materials can be bought).' }
}

/** With Obtainable on, an item kept without a level verdict says why; one held or worn needs no excuse. */
function levelTags(row: GearRow, kept: { worn: boolean; held: boolean }, obtainNote: ((row: GearRow) => ObtainNote | null) | undefined): CardTag[] {
  const note = kept.worn || kept.held ? null : (obtainNote?.(row) ?? null)
  return note === null ? [] : [OBTAIN_TAGS[note]]
}

/** The owned tag: "owned", or "in collection" with the take-out sentence (shared/owned.ts) for a piece only the book holds. */
function ownedTag(collected: ReadonlySet<string> | undefined, key: string): CardTag {
  const note = collected?.has(key) === true ? ownedNote('collection') : null
  return note === null ? { label: 'owned', color: 'success' } : { label: note.source.toLowerCase(), color: 'success', title: `${actionSentence(note)}. ${note.why}` }
}

function Tags({ cell, owned, collected, worn, obtainNote }: { cell: BisCell; owned: ReadonlyMap<string, number>; collected?: ReadonlySet<string>; worn: boolean; obtainNote?: (row: GearRow) => ObtainNote | null }): JSX.Element | null {
  const row = cell.pick?.row
  if (row === undefined) return null
  const kind = weaponKindOf(row.skill)
  const tags: CardTag[] = []
  if (worn) tags.push({ label: 'worn', color: 'success' })
  if (isLoreRow(row)) tags.push({ label: 'Lore', color: 'warning' })
  const held = (owned.get(row.key) ?? 0) > 0
  if (!worn && held) tags.push(ownedTag(collected, row.key))
  if (row.eraTag !== undefined && REVAMP_ERA_TAGS.has(row.eraTag)) tags.push({ label: 'Legends revamp', color: 'info' })
  if (row.classes.length === 0) tags.push({ label: 'classes not stated', color: 'warning' })
  if (kind !== null) tags.push({ label: KIND_LABEL[kind], color: 'default' })
  tags.push(...levelTags(row, { worn, held }, obtainNote))
  if (tags.length === 0) return null
  return (
    <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
      {tags.map((t) => (
        <Chip key={t.label} size="small" variant="outlined" color={t.color} label={t.label} title={t.title} sx={{ height: 18, fontSize: 11 }} />
      ))}
    </Stack>
  )
}

/** The "+" (owner: *"Button with a + that on hover says "add to wishlist""*); a tick once it is on the list, which takes it off again. */
function WishButton({ row, wishes }: { row: GearRow; wishes: BisWishes }): JSX.Element | null {
  const { onToggle } = wishes
  if (onToggle === undefined) return null
  const wished = wishes.wished.has(row.key)
  return (
    <Tooltip title={wished ? 'On your wish list (click to take it off)' : 'Add to wishlist'}>
      <IconButton
        size="small"
        data-testid="bis-wish"
        aria-label={wished ? 'Remove from wish list' : 'Add to wishlist'}
        onClick={(e: MouseEvent) => {
          e.stopPropagation()
          onToggle(row, wished)
        }}
        sx={{ p: 0.25, color: wished ? 'success.main' : 'text.secondary' }}
      >
        {wished ? <CheckIcon sx={{ fontSize: 16 }} /> : <AddIcon sx={{ fontSize: 16 }} />}
      </IconButton>
    </Tooltip>
  )
}

function ItemLine({ row, props }: { row: GearRow; props: BisCellsProps }): JSX.Element {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <ItemIcon name={row.name} />
      {/* ONLY THE NAME IS THE LINK (owner: *"if i'm clikcing to the RIGHT of the text for the item name, don't make
          that a hyperlink"*): the box takes the row's width, the link only its text, so a click beside the
          name falls through to the card and opens the next five. */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Link component="button" variant="body2" underline="hover" data-testid="bis-cell-item" onClick={(e: MouseEvent) => { e.stopPropagation(); props.onOpenLoot?.(row.name) }} sx={{ fontWeight: 600, textAlign: 'left', overflowWrap: 'anywhere', maxWidth: '100%' }}>
          {row.name}
        </Link>
      </Box>
      <WishButton row={row} wishes={props.wishes} />
      <ExcludeButton row={row} excluded={props.excluded} />
    </Stack>
  )
}

/** The hover's own surface: SOLID, not the theme's paper (the owner's screenshot showed the cards behind bleeding through). */
const TIP_SLOT = { tooltip: { sx: { ...CARD_TIP_SX, maxWidth: 400 } } }

/**
 * The next five; the one worn in this cell is highlighted (owner: *"it needs to indicate that row is
 * worn"*). Each row has its own hover comparing IT with what is worn (owner: *"when i hover over a next
 * best, can we compare that hovred next best item to what i'm wearing?"*); `onInner` tells the card to
 * hold its own hover back meanwhile.
 */
function NextBest({ cell, worn, props, onInner }: { cell: BisCell; worn: WornCell | undefined; props: BisCellsProps; onInner: (on: boolean) => void }): JSX.Element {
  return (
    <Stack sx={{ borderTop: 1, borderColor: 'divider', pt: 0.5 }} spacing={0.25} data-testid="bis-cell-next" onMouseEnter={() => onInner(true)} onMouseLeave={() => onInner(false)}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>Next best</Typography>
      {cell.runnersUp.length === 0 && <Typography variant="caption" sx={{ color: 'text.secondary' }}>None.</Typography>}
      {cell.runnersUp.map((r) => {
        const on = isWorn(r.row, worn)
        const warn = skillWarning(r.row, cell.cell, props.model)
        return (
          <Tooltip
            key={r.row.key}
            placement="right-start"
            enterDelay={250}
            enterNextDelay={100}
            title={<BisCompare cell={{ ...cell, pick: { ...r, reasons: [] } }} worn={worn} model={props.model} setup={props.setup} classes={props.classes} plus={props.plus} hasteRoom={props.hasteRoom} level={props.level} label="Next best:" />}
            slotProps={TIP_SLOT}
          >
          <Stack
            key={r.row.key}
            direction="row"
            spacing={0.75}
            data-testid="bis-next-row"
            data-worn={on ? 'true' : undefined}
            sx={{ alignItems: 'center', px: 0.5, mx: -0.5, borderRadius: 0.5, bgcolor: on ? goodBadTint('good', 'rgb(102, 187, 106)', 18) : undefined, outline: on ? '1px solid' : 'none', outlineColor: 'success.main' }}
          >
            <ItemIcon name={r.row.name} />
            <Typography variant="caption" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
              {r.row.name}
              {on && <Box component="span" sx={{ ml: 0.5, color: 'success.main', fontWeight: 700 }}>worn</Box>}
            </Typography>
            {warn !== undefined && (
              <Typography variant="caption" title={warn} sx={{ color: 'warning.main' }} data-testid="bis-skill-warning">untrained</Typography>
            )}
            {r.damageFirst !== undefined && <Typography variant="caption" sx={{ color: 'info.main', fontVariantNumeric: 'tabular-nums' }}>{`ratio ${r.damageFirst.toFixed(2)}`}</Typography>}
            <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{r.score.toFixed(1)}</Typography>
            <WishButton row={r.row} wishes={props.wishes} />
            <ExcludeButton row={r.row} excluded={props.excluded} />
          </Stack>
          </Tooltip>
        )
      })}
    </Stack>
  )
}

/** The card's item half: the pick with its icon, tags and why, or why the cell is empty. */
function CardBody({ cell, props, pickWorn }: { cell: BisCell; props: BisCellsProps; pickWorn: boolean }): JSX.Element {
  const pick = cell.pick
  if (pick === undefined) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {cell.closedByTwoHander === true ? 'Closed: the two-hander in Primary scores more than a one-hander and an offhand.' : 'Nothing you could wear here adds to your board.'}
      </Typography>
    )
  }
  const note = hasteNote(pick.row.stats.HASTE, pick.hasteCounted, cell.otherHaste)
  const untrained = skillWarning(pick.row, cell.cell, props.model)
  return (
    <>
      <ItemLine row={pick.row} props={props} />
      {untrained !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="bis-skill-warning">
          {untrained}
        </Typography>
      )}
      <Tags cell={cell} owned={props.owned} collected={props.collected} worn={pickWorn} obtainNote={props.obtainNote} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{pick.reasons.map((t) => termText(pick.row, t)).join('  ·  ')}</Typography>
      {note !== undefined && <Typography variant="caption" sx={{ color: 'text.disabled' }}>{note}</Typography>}
      {cell.arrowForBow === true && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-arrow-for-bow">
          {arrowText(pick.row)}
        </Typography>
      )}
      {pick.damageFirst !== undefined && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-damage-first">
          {`Damage first: ratio ${pick.damageFirst.toFixed(2)} (your weapon ratio is in S; stats only break a tie)`}
        </Typography>
      )}
    </>
  )
}

/** A slot with a suggested change is tinted as well as bordered, so the suggestions stand out in a row of cards (owner: *"can we change the background slightly too not just the border? this way the recomendations POP"*). */
function cardBorder(open: boolean, differs: boolean): { border: number; borderColor: string; p: string | number; bgcolor: string } {
  return { border: differs ? 2 : 1, borderColor: open ? 'primary.main' : differs ? 'warning.main' : 'divider', p: differs ? '7px' : 1, bgcolor: differs ? 'rgba(255, 167, 38, 0.13)' : 'background.paper' }
}

function Card({ cell, props, open, onToggle }: { cell: BisCell; props: BisCellsProps; open: boolean; onToggle: () => void }): JSX.Element {
  const pick = cell.pick
  const worn = props.worn.get(cell.cell)
  const pickWorn = pick !== undefined && isWorn(pick.row, worn)
  // THE DIFFERENCE BORDER (owner: *"do some sort of border if there is a suggested difference for the slot"*).
  const differs = pick !== undefined && !pickWorn
  const [tip, setTip] = useState(false)
  const [inner, setInner] = useState(false)
  // A list closed under the pointer never sends its mouse-leave; the card's hover must come back.
  useEffect(() => {
    if (!open) setInner(false)
  }, [open])
  return (
    <Tooltip
      placement="right-start"
      enterDelay={350}
      enterNextDelay={200}
      open={tip && !inner}
      onOpen={() => setTip(true)}
      onClose={() => setTip(false)}
      title={<BisCompare cell={cell} worn={worn} model={props.model} setup={props.setup} classes={props.classes} plus={props.plus} hasteRoom={props.hasteRoom} level={props.level} />}
      slotProps={TIP_SLOT}
    >
      <Box
        data-testid="bis-cell"
        data-cell={cell.cell}
        data-differs={differs ? 'true' : undefined}
        data-worn={worn === undefined ? undefined : 'true'}
        onClick={onToggle}
        sx={{
          ...cardBorder(open, differs),
          borderRadius: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 0.25,
          minWidth: 0,
          cursor: 'pointer'
        }}
      >
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.4 }}>{cellLabel(cell.cell)}</Typography>
          {pick !== undefined && <Typography variant="caption" sx={{ color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>{pick.score.toFixed(1)}</Typography>}
        </Stack>
        <CardBody cell={cell} props={props} pickWorn={pickWorn} />
        {open && <NextBest cell={cell} worn={worn} props={props} onInner={setInner} />}
      </Box>
    </Tooltip>
  )
}

export default function BisCells(props: BisCellsProps): JSX.Element {
  const [open, setOpen] = useState<PlanSlotId | null>(null)
  return (
    <Box data-testid="bis-cells" sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
      {props.sheet.cells.map((cell) => (
        <Card key={cell.cell} cell={cell} props={props} open={open === cell.cell} onToggle={() => setOpen(open === cell.cell ? null : cell.cell)} />
      ))}
    </Box>
  )
}
