// gear/BisCells.tsx — THE SHEET: one card per cell of the character sheet with the item the board
// picks, its icon and why; a hover compares it with what is worn there and says where it drops
// (BisCompare.tsx); a click shows the next five. The cards' pieces are BisParts.tsx, shared with the
// Pet Den's sheet. Below it, the loadout's totals against what is worn.
//
// The owner's R1 pass (2026-11-24): the worn line and the source line left the card (the hover and
// the item window carry them); the card gained the item icon, a "+" that adds to the wish list, and
// an amber border when the slot's best is not what is worn; a worn runner-up is highlighted.

import { useMemo, useState, type JSX } from 'react'
import { Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import type { BisCell, BisSheet } from '@shared/planner/bisSheet'
import type { ObtainNote } from '@shared/planner/bisObtainable'
import { isLoreRow } from '@shared/planner/bisSheet'
import type { GearRow } from '@shared/planner/gear'
import type { TierSetup } from '@shared/planner/tierChips'
import { REVAMP_ERA_TAGS, weaponKindOf, type TierModel } from '@shared/planner/tierWeights'
import type { PlanSlotId } from '@shared/planner/types'
import { ownedNote } from '@shared/owned'
import BisCompare, { type WornCell } from './BisCompare'
import { CardTags, ItemLine, NextBestList, NextBestRow, ownedTag, SheetCard, SheetGrid, SwapMenu, useSheetCardMin, type CardMove, type CardTag, type ItemDoors } from './BisParts'
import { swapTargets } from '@shared/planner/bisArrange'
import { arrowText, cellLabel, hasteNote, skillModLabel, skillModNote, termText, weaponSkillText } from './bisText'
import { skillModParts, withoutSkillMods } from '@shared/planner/bisSkillMods'
import type { SkillMod } from '@shared/planner/skillMod'
import { weaponSkillGap } from '@shared/planner/meleeModel'
import { isAnyCell } from '@shared/planner/types'
import { statsWithWorn, wornLine } from '@shared/planner/wornEffect'

export type { WornCell } from './BisCompare'

export interface BisCellsProps extends ItemDoors {
  sheet: BisSheet
  worn: ReadonlyMap<PlanSlotId, WornCell>
  model: TierModel
  setup: TierSetup
  classes: readonly ClassAbbr[]
  owned: ReadonlyMap<string, number>
  /** keys held only in the collection book (gearOwnership `collectionOnlyKeys`): tagged "in collection" */
  collected?: ReadonlySet<string>
  /** the slider's tier: every item on the sheet, worn ones too, is scaled to it */
  plus: number
  /** the slider's Amplified box is on (+11 only): the hover says so beside the tier */
  amplified?: boolean
  /** item haste that can still count (`itemHasteRoom`), for the hover's worn score */
  hasteRoom?: number
  /** the board's Level box, for the compare's STA note */
  level?: number
  /** with Obtainable on: why a kept item was not judged by level, a recipe makes it or nothing states one (`planner/bisObtainable`) */
  obtainNote?: (row: GearRow) => ObtainNote | null
  /** the player swaps the picks in two cells (`planner/bisArrange.ts`); absent, the cards do not move */
  onSwap?: (a: PlanSlotId, b: PlanSlotId) => void
}

/** Aiming for targets, the rest of the loadout already reaches them: the item is here by the tier board. */
const NO_TARGET_NEEDS_IT = 'Your targets do not need this slot; this is the best by your tiers.'

/** Why the item is here, in stats. The skill mods have a line of their own (`SkillModLine`), so they are not said twice. */
function reasonsText(cell: BisCell, pick: NonNullable<BisCell['pick']>): string {
  if (cell.aim !== undefined && pick.reasons.length === 0 && pick.damageFirst === undefined) return NO_TARGET_NEEDS_IT
  return withoutSkillMods(pick.reasons).map((t) => termText(pick.row, t)).join('  ·  ')
}

/**
 * What a pick's or a runner-up's skill mods count as (owner, 2026-12-14: *"i don't see what the skill mod is doing"*):
 * `Block 3% ≈ +1 AC (est.)`, the Plan hover's full sentence as its hover. Nothing when none counts.
 */
function modLabel(mods: readonly SkillMod[] | undefined, props: Pick<BisCellsProps, 'setup' | 'model'>): string | undefined {
  return skillModLabel(skillModParts(mods, { setup: props.setup, units: props.model.units, conv: props.model.conv }))
}

function SkillModLine({ mods, label }: { mods: readonly SkillMod[] | undefined; label: string | undefined }): JSX.Element | null {
  if (label === undefined) return null
  return <Typography variant="caption" title={skillModNote(mods)} sx={{ color: 'text.disabled' }} data-testid="bis-skill-mod-estimate">{label}</Typography>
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

const OBTAIN_TAGS: Record<ObtainNote, CardTag> = {
  unknown: { label: 'level unknown', color: 'default', title: 'Obtainable: no mob, zone or quest that gives this states a level (sold, unwitnessed, or a quest whose items state none), so it is kept.' },
  crafted: { label: 'crafted', color: 'default', title: 'Obtainable: a tradeskill recipe makes this, so it is kept whatever its drops say (the item or its materials can be bought).' }
}

/** "owned", or "in collection" for a piece only the book holds. */
const heldTag = (collected: ReadonlySet<string> | undefined, key: string): CardTag => ownedTag(collected?.has(key) === true ? ownedNote('collection') : null)

/** With Obtainable on, an item kept without a level verdict says why; one held or worn needs no excuse. */
function levelTags(row: GearRow, kept: { worn: boolean; held: boolean }, obtainNote: ((row: GearRow) => ObtainNote | null) | undefined): CardTag[] {
  const note = kept.worn || kept.held ? null : (obtainNote?.(row) ?? null)
  return note === null ? [] : [OBTAIN_TAGS[note]]
}

function Tags({ cell, owned, collected, worn, obtainNote }: { cell: BisCell; owned: ReadonlyMap<string, number>; collected?: ReadonlySet<string>; worn: boolean; obtainNote?: (row: GearRow) => ObtainNote | null }): JSX.Element | null {
  const row = cell.pick?.row
  if (row === undefined) return null
  const kind = weaponKindOf(row.skill)
  const tags: CardTag[] = []
  if (worn) tags.push({ label: 'worn', color: 'success' })
  if (isLoreRow(row)) tags.push({ label: 'Lore', color: 'warning' })
  const held = (owned.get(row.key) ?? 0) > 0
  if (!worn && held) tags.push(heldTag(collected, row.key))
  if (row.eraTag !== undefined && REVAMP_ERA_TAGS.has(row.eraTag)) tags.push({ label: 'Legends revamp', color: 'info' })
  if (row.classes.length === 0) tags.push({ label: 'classes not stated', color: 'warning' })
  if (kind !== null) tags.push({ label: KIND_LABEL[kind], color: 'default' })
  tags.push(...levelTags(row, { worn, held }, obtainNote))
  return <CardTags tags={tags} />
}

/** The next five, the worn one marked, each with its own hover against what is worn. */
function NextBest({ cell, worn, props, onInner }: { cell: BisCell; worn: WornCell | undefined; props: BisCellsProps; onInner: (on: boolean) => void }): JSX.Element {
  return (
    <NextBestList empty={cell.runnersUp.length === 0} onInner={onInner}>
      {cell.runnersUp.map((r) => {
        const warn = skillWarning(r.row, cell.cell, props.model)
        const estimate = modLabel(r.skillMods, props)
        return (
          <NextBestRow
            key={r.row.key}
            row={r.row}
            mark={isWorn(r.row, worn) ? 'worn' : undefined}
            score={r.score}
            doors={props}
            compare={<BisCompare cell={{ ...cell, pick: { ...r, reasons: [] } }} worn={worn} model={props.model} setup={props.setup} classes={props.classes} plus={props.plus} amplified={props.amplified} hasteRoom={props.hasteRoom} level={props.level} label="Next best:" />}
            notes={
              (warn !== undefined || r.damageFirst !== undefined || estimate !== undefined) && (
              <>
                {warn !== undefined && (
                  <Typography variant="caption" title={warn} sx={{ color: 'warning.main' }} data-testid="bis-skill-warning">untrained</Typography>
                )}
                {r.damageFirst !== undefined && <Typography variant="caption" sx={{ color: 'info.main', fontVariantNumeric: 'tabular-nums' }}>{`ratio ${r.damageFirst.toFixed(2)}`}</Typography>}
                <SkillModLine mods={r.skillMods} label={estimate} />
              </>
              )
            }
          />
        )
      })}
    </NextBestList>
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
  const note = hasteNote(statsWithWorn(pick.row).HASTE, pick.hasteCounted, cell.otherHaste)
  const untrained = skillWarning(pick.row, cell.cell, props.model)
  const worn = wornLine(pick.row.worn)
  return (
    <>
      <ItemLine row={pick.row} doors={props} />
      {untrained !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="bis-skill-warning">
          {untrained}
        </Typography>
      )}
      <Tags cell={cell} owned={props.owned} collected={props.collected} worn={pickWorn} obtainNote={props.obtainNote} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{reasonsText(cell, pick)}</Typography>
      {note !== undefined && <Typography variant="caption" sx={{ color: 'text.disabled' }}>{note}</Typography>}
      <SkillModLine mods={pick.skillMods} label={modLabel(pick.skillMods, props)} />
      {worn !== undefined && (
        <Typography variant="caption" sx={{ color: 'text.disabled' }} data-testid="bis-worn-effect">
          {pick.wornElsewhere === true ? `${worn} (another pick gives it: counted once)` : worn}
        </Typography>
      )}
      {cell.keptForHaste !== undefined && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-kept-for-haste" title="While Haste is in a tier the sheet always keeps one good haste item: at least three quarters of the best haste that can count.">
          {`Kept for its haste: ${String(Math.round(cell.keptForHaste))}%`}
        </Typography>
      )}
      {cell.arrowForBow === true && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-arrow-for-bow">
          {arrowText(pick.row)}
        </Typography>
      )}
      {pick.damageFirst !== undefined && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-damage-first">
          {`Damage first: ratio ${pick.damageFirst.toFixed(2)} (weapon ratio is your top-tier stat, so stats only break a tie)`}
        </Typography>
      )}
    </>
  )
}

function Card({ cell, props, open, onToggle, move }: { cell: BisCell; props: BisCellsProps; open: boolean; onToggle: () => void; move?: CardMove }): JSX.Element {
  const pick = cell.pick
  const worn = props.worn.get(cell.cell)
  const pickWorn = pick !== undefined && isWorn(pick.row, worn)
  return (
    <SheetCard
      cell={cell.cell}
      label={cellLabel(cell.cell)}
      score={pick?.score}
      differs={pick !== undefined && !pickWorn}
      worn={worn !== undefined}
      open={open}
      onToggle={onToggle}
      compare={<BisCompare cell={cell} worn={worn} model={props.model} setup={props.setup} classes={props.classes} plus={props.plus} amplified={props.amplified} hasteRoom={props.hasteRoom} level={props.level} />}
      next={(onInner) => <NextBest cell={cell} worn={worn} props={props} onInner={onInner} />}
      move={move}
    >
      <CardBody cell={cell} props={props} pickWorn={pickWorn} />
    </SheetCard>
  )
}

/**
 * THE CARDS' MOVES (owner, 2026-12-13): which cells each card's pick can trade with (`bisArrange.swapTargets`), the one
 * being dragged, and each card's `CardMove`: dragged onto a card it can trade with, or picked from its swap button.
 */
function useMoves(sheet: BisSheet, onSwap: BisCellsProps['onSwap']): (cell: BisCell) => CardMove | undefined {
  const [dragging, setDragging] = useState<PlanSlotId | null>(null)
  const targets = useMemo(() => new Map(sheet.cells.map((c) => [c.cell, swapTargets(sheet, c.cell)])), [sheet])
  if (onSwap === undefined) return () => undefined
  return (cell) => {
    const mine = targets.get(cell.cell) ?? []
    const menu = mine.map((t) => ({ cell: t, label: cellLabel(t), item: sheet.cells.find((c) => c.cell === t)?.pick?.row.name ?? '' }))
    return {
      draggable: mine.length > 0,
      onDragStart: () => setDragging(cell.cell),
      onDragEnd: () => setDragging(null),
      droppable: dragging !== null && (targets.get(dragging) ?? []).includes(cell.cell),
      onDrop: () => {
        if (dragging !== null) onSwap(dragging, cell.cell)
        setDragging(null)
      },
      menu: <SwapMenu targets={menu} onPick={(t) => onSwap(cell.cell, t as PlanSlotId)} />
    }
  }
}

export default function BisCells(props: BisCellsProps): JSX.Element {
  const { sheet, worn } = props
  const moveOf = useMoves(sheet, props.onSwap)
  // What each card draws on a line of its own, for the cards' least width (BisParts.tsx `useSheetCardMin`).
  const lines = useMemo(
    () =>
      sheet.cells.map((c) => {
        const at = worn.get(c.cell)
        return { head: c.pick === undefined ? [] : [c.pick.row.name], rows: c.runnersUp.map((r) => ({ name: r.row.name, mark: isWorn(r.row, at) ? 'worn' : undefined, score: r.score.toFixed(1) })) }
      }),
    [sheet.cells, worn]
  )
  const min = useSheetCardMin(lines)
  return <SheetGrid min={min} cards={props.sheet.cells} keyOf={(c) => c.cell} card={(cell, open, onToggle) => <Card key={cell.cell} cell={cell} props={props} open={open} onToggle={onToggle} move={moveOf(cell)} />} />
}
