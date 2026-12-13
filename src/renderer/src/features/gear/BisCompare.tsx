// gear/BisCompare.tsx — THE HOVER ON A SLOT (owner, 2026-11-24: *"On hover of a slot, show the comparison
// between the recommended BiS item and the worn item. Along with the source (location/mob/crafted) to
// obtain it."*). Both items are scored the same way the card is (`cellScore`: this cell, haste counted
// only above what the other slots give), BOTH at the slider's +N: BisView's `useWorn` scales the worn
// row to the slider state the candidates use (owner, 2026-11-24: "apples to apples"), and the last line
// says so, naming the worn copy's real tier when it differs. This is NOT the Gear compare pair's
// base-vs-base frame (GearCompareCard.tsx); the two hovers stay separate (audit 2026-11-27, dup-ui-a-2).
// The stat budget estimate lives here too, worded as our own estimate that ranks nothing.

import { type JSX } from 'react'
import { Stack, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { ITEM_STATS_KNOWN_MAX_TIER } from '@shared/itemStats'
import { cellScore, type BisCell, type CellScore } from '@shared/planner/bisSheet'
import type { GearRow } from '@shared/planner/gear'
import type { TierSetup } from '@shared/planner/tierChips'
import { cellValues, itemBudget, modelOffHand, type TierModel } from '@shared/planner/tierWeights'
import { sourceText } from '@shared/planner/sourceText'
import { equipSlotOf, isAnyCell } from '@shared/planner/types'
import { weaponSkillGap } from '@shared/planner/meleeModel'
import { budgetText, compareHints, compareRows, hasteNote, mainHandText, offHandText, pastCapText, weaponSkillText, type CompareRow, type Tone } from './bisText'
import { pastTargetText } from './bisAimText'
import { CompareLine, CompareTable, SourceLine } from './BisParts'

/** What the dump says is worn in a cell: the name and tier as worn, and the item data's row when it knows it. */
export interface WornCell {
  name: string
  tier?: number
  /** its +11 Amplification slot holds an exaltation (the dump): its row is read amplified */
  amplified?: boolean
  row?: GearRow
}

export interface BisCompareProps {
  cell: BisCell
  worn: WornCell | undefined
  model: TierModel
  setup: TierSetup
  classes: readonly ClassAbbr[]
  /** the slider's tier both items are scored at */
  plus: number
  /** the slider's Amplified box is on (+11 only): the candidate is scored amplified */
  amplified?: boolean
  /** item haste that can still count (`itemHasteRoom`) */
  hasteRoom?: number
  /** the board's Level box: the STA/WIS/INT conversion note under the table is worded for it */
  level?: number
  /** the item's label: "Best:" for the slot's pick, "Next best:" when a runner-up is hovered */
  label?: string
}

const TONE_COLOUR: Readonly<Record<Tone, string>> = { good: 'success.main', warn: 'warning.main', plain: 'text.secondary' }

/** Everything the hover says, worked out before anything is drawn. */
interface CompareModel {
  wornScore?: CellScore
  /** the best item is the one worn */
  same: boolean
  rows: CompareRow[]
  hints: string[]
  notes: string[]
  budget?: { text: string; tone: Tone }
}

function compareModel({ cell, worn, model, setup, classes, hasteRoom, level }: BisCompareProps): CompareModel {
  const pick = cell.pick
  const wornRow = worn?.row
  const wornScore = wornRow === undefined ? undefined : cellScore(wornRow, cell.cell, cell, { model, setup, classes, hasteRoom })
  const same = pick !== undefined && wornRow?.key === pick.row.key
  // Ratios as they count in THIS cell (`cellValues`: the main hand's with its damage bonus, the off hand's weighted); left out where they do not swing.
  const ctx = { model, slot: cell.cell, classes }
  const rows = compareRows(pick === undefined ? {} : cellValues(pick.row, ctx), wornRow === undefined ? {} : cellValues(wornRow, ctx), setup, {
    ratioShown: () => true,
    best: pick?.row,
    worn: wornRow
  })
  const notes = compareNotes({ cell, wornRow: same ? undefined : wornRow, model, setup, classes, hasteRoom }, same ? undefined : wornScore)
  const hints = [...compareHints(rows, model.conv, level), ...ratioHint(rows, cell.cell, model)]
  return { wornScore, same, rows, hints, notes, budget: pick === undefined ? undefined : budgetText(itemBudget(pick.row, model)) }
}

/** The lines under the table: an untrained weapon, stats past a cap, haste that does not count (either item's). */
function compareNotes({ cell, wornRow, model, ...board }: Pick<BisCompareProps, 'cell' | 'model' | 'setup' | 'classes' | 'hasteRoom'> & { wornRow: GearRow | undefined }, wornScore: CellScore | undefined): string[] {
  const pick = cell.pick
  const past = (name: string, terms: CellScore['terms']): string | undefined => (cell.aim === undefined ? pastCapText(name, terms, cell.rest?.rules) : pastTargetText(name, terms))
  const picked = pick === undefined ? undefined : cellScore(pick.row, cell.cell, cell, { model, ...board })
  return [
    untrainedNote(cell, model),
    pick === undefined ? undefined : past(pick.row.name, picked?.terms ?? []),
    wornRow === undefined ? undefined : past(wornRow.name, wornScore?.terms ?? []),
    pick === undefined ? undefined : hasteNote(pick.row.stats.HASTE, pick.hasteCounted, cell.otherHaste),
    wornRow === undefined || wornScore === undefined ? undefined : hasteNote(wornRow.stats.HASTE, wornScore.hasteCounted, cell.otherHaste)
  ].filter((n): n is string => n !== undefined)
}

/** The untrained-weapon warning for the hovered item where it swings (never an Any cell; `meleeModel.weaponSkillGap`). */
function untrainedNote(cell: BisCell, model: TierModel): string | undefined {
  if (cell.pick === undefined || isAnyCell(cell.cell)) return undefined
  const gap = weaponSkillGap(cell.pick.row.skill, model.melee.skills)
  return gap === undefined ? undefined : weaponSkillText(gap)
}

/** Under the table when a hand's ratio is compared: why it is worth what it is in this hand (eqlwiki's Dual Wield model). */
function ratioHint(rows: readonly CompareRow[], cell: BisCell['cell'], model: TierModel): string[] {
  if (!rows.some((r) => r.chip === 'RATIO_1H' || r.chip === 'RATIO_2H')) return []
  const hand = equipSlotOf(cell)
  if (hand === 'SECONDARY') return [offHandText(modelOffHand(model))]
  return hand === 'PRIMARY' ? [mainHandText(model.melee.level)] : []
}

/** Which tier the numbers are at, and the tier the worn copy really is when that differs; at +11, which is amplified. */
function plusNote(plus: number, worn: WornCell | undefined, amplified = false): string {
  const head = `Both at +${String(plus)}${amplified ? ', amplified' : ''} (the slider)`
  const tier = worn?.row !== undefined && (worn.tier ?? 0) !== plus ? `; you wear yours at +${String(worn.tier ?? 0)}` : ''
  return `${head}${tier}${ampNote(plus, worn, amplified)}.`
}

/** At +11, whose Amplification Exaltation counts: the slider's box for the candidate, the dump for the worn copy. */
function ampNote(plus: number, worn: WornCell | undefined, amplified: boolean): string {
  if (plus <= ITEM_STATS_KNOWN_MAX_TIER || worn?.row === undefined) return ''
  if (worn.amplified === true) return '; yours is amplified, by the exaltation in its own Amplification slot'
  if (!amplified) return ''
  return (worn.tier ?? 0) > ITEM_STATS_KNOWN_MAX_TIER ? '; yours has its Amplification slot empty, so it is not amplified' : '; yours is read un-amplified (no Amplification slot below +11)'
}

function wornName(worn: WornCell): string {
  return `${worn.name}${worn.tier === undefined || worn.tier === 0 ? '' : ` +${String(worn.tier)}`}${worn.amplified === true ? ' (amplified)' : ''}`
}

function WornPart({ worn, score, same }: { worn: WornCell | undefined; score: number | undefined; same: boolean }): JSX.Element {
  if (worn === undefined) return <Typography variant="caption" sx={{ color: 'text.secondary' }}>Nothing worn here (from your last /outputfile inventory).</Typography>
  return (
    <>
      <CompareLine label="Worn:" name={wornName(worn)} score={score} />
      {worn.row === undefined && <Typography variant="caption" sx={{ color: 'text.secondary' }}>The item data does not know the worn item, so it cannot be scored.</Typography>}
      {same && <Typography variant="caption" sx={{ color: 'success.main' }}>You already wear this item here.</Typography>}
    </>
  )
}

export default function BisCompare(props: BisCompareProps): JSX.Element {
  const { cell, worn } = props
  const pick = cell.pick
  const m = compareModel(props)
  return (
    <Stack spacing={0.5} sx={{ p: 0.5, minWidth: 260, maxWidth: 380 }} data-testid="bis-compare">
      <WornPart worn={worn} score={m.wornScore?.score} same={m.same} />
      {pick !== undefined && <CompareLine label={props.label ?? 'Best:'} name={pick.row.name} score={pick.score} />}
      {m.rows.length > 0 && !m.same && <CompareTable rows={m.rows} head={(props.label ?? 'Best:').replace(/:$/, '')} />}
      {!m.same && m.hints.map((h) => (
        <Typography key={h} variant="caption" sx={{ color: 'text.secondary' }}>{h}</Typography>
      ))}
      {m.notes.map((n) => (
        <Typography key={n} variant="caption" sx={{ color: 'text.secondary' }}>{n}</Typography>
      ))}
      {pick !== undefined && <SourceLine text={sourceText(pick.row)} item={pick.row.name} />}
      {m.budget !== undefined && <Typography variant="caption" sx={{ color: TONE_COLOUR[m.budget.tone] }}>{m.budget.text}</Typography>}
      <Typography variant="caption" sx={{ color: 'text.disabled' }}>{plusNote(props.plus, worn, props.amplified)}</Typography>
    </Stack>
  )
}
