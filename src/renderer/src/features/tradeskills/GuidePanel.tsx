// tradeskills/GuidePanel.tsx — "From the guides" on a workbench: the leveling guide's route for
// the open tradeskill (which item to make across each stretch of skill, and what goes into it),
// its notes and its alternates, with the player's level placed on the route. The guide's "Where to
// obtain mats:" notes (shared/guideTips.ts) sit under the line they name as a guide tip, and those
// that name no line are listed as written under the ladder, headed Guide tips (owner, 2026-11-28).
// Above it, the Guide version picker reads an older pull of the guides instead of the newest
// (shared/guideVersions.ts; remembered per install, and every screen of the section follows it).
//
// The guide is another player's work. Its text is drawn as plain text, exactly as written; a name
// becomes the standard item link only when it is a wiki item's own name (shared/tradeskillGuide.ts
// `wikiNameOf`). The credit line is drawn under it.

import { type JSX, useMemo } from 'react'
import { Box, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import type { GuideMaterial } from '@shared/guideData'
import { GUIDE_VERSION_LABEL, GUIDE_VERSION_TIP, guideVersionText } from '@shared/guideVersions'
import {
  GUIDE_TIPS_HEADING,
  LEVEL_UNPLACED_TEXT,
  guideItemRecipe,
  guideMaterialTail,
  guideQtyPrefix,
  guideStepRecipe,
  levelMarkerText,
  levelingCreditText,
  noRouteText,
  placedLadder,
  wikiNameOf,
  type GuideTip,
  type LadderTips,
  type PlacedStep,
  type StepState
} from '@shared/tradeskillGuide'
import { lineTips } from '@shared/guideTips'
import { ROUTE_STEP_TIP } from '@shared/tradeskillRoute'
import type { Tradeskill } from '@shared/tradeskills'
import { Tooltip } from '../../lib/Tooltip'
import { EraChip } from '../planner/PlannerChips'
import { FactsProvider, useFacts, type BenchFacts } from './benchFacts'
import { GuideTipChip } from './MaterialWhere'
import { ItemLabel } from './tradeskillLinks'
import { useGuideVersions } from './tradeskillData'

const CHIP_SX = { height: 18, fontSize: 10 } as const

/** The skill range, the item, what goes into it. */
const STEP_SX = {
  display: 'grid',
  gridTemplateColumns: '108px minmax(0, 1fr)',
  columnGap: 1.5,
  py: 0.75,
  borderBottom: 1,
  borderColor: 'divider'
} as const

const RANGE_COLOR: Record<StepState, string> = { done: 'text.disabled', here: 'primary.main', ahead: 'text.primary' }

/** A name the guide wrote: the standard item link when it is a wiki item's name, else the text as written. */
function GuideName({ name, bold }: { name: string; bold?: boolean }): JSX.Element {
  const { guides, index } = useFacts()
  const wiki = wikiNameOf(guides, name)
  if (wiki === null) {
    return (
      <Typography variant="body2" component="span" sx={{ fontWeight: bold === true ? 600 : 400 }} data-testid="tradeskill-guide-name">
        {name}
      </Typography>
    )
  }
  const recipe = guideItemRecipe(index, wiki)
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      {/* The name opens its Loot page; the click stops here so it does not also open the step's recipe. */}
      <Box
        sx={{ minWidth: 0 }}
        onClick={(e) => {
          e.stopPropagation()
        }}
      >
        <ItemLabel name={wiki} bold={bold} />
      </Box>
      {recipe !== null && <EraChip subject={recipe} outOnly />}
    </Stack>
  )
}

/** The guide's tips for one line of the ladder, each where it says to go, under the line. */
function TipLines({ tips }: { tips: readonly GuideTip[] }): JSX.Element | null {
  if (tips.length === 0) return null
  return (
    <>
      {tips.map((tip, i) => (
        <Typography key={`${String(i)}:${tip.text}`} variant="caption" sx={{ color: 'text.secondary', display: 'block' }} data-testid="tradeskill-guide-tip">
          <GuideTipChip />
          {tip.where}
        </Typography>
      ))}
    </>
  )
}

/** The tips that name no line of the ladder, as the guide wrote them. */
function LooseTips({ tips }: { tips: readonly GuideTip[] }): JSX.Element | null {
  if (tips.length === 0) return null
  return (
    <Box sx={{ mt: 1.5 }} data-testid="tradeskill-guide-tips">
      <Typography variant="subtitle2">{GUIDE_TIPS_HEADING}</Typography>
      {tips.map((tip, i) => (
        <Typography key={`${String(i)}:${tip.text}`} variant="body2" sx={{ py: 0.25 }} data-testid="tradeskill-guide-loose-tip">
          <GuideTipChip />
          {tip.text}
        </Typography>
      ))}
    </Box>
  )
}

/** A step's materials, one per line, each sub-combine's own materials indented under it, with the guide's tips for each. */
function MaterialTree({ materials, tips }: { materials: readonly GuideMaterial[]; tips: LadderTips }): JSX.Element | null {
  if (materials.length === 0) return null
  return (
    <Box sx={{ ml: 0.5, pl: 1.5, borderLeft: 1, borderColor: 'divider' }}>
      {materials.map((material, i) => (
        <Box key={`${material.name}:${String(i)}`} data-testid="tradeskill-guide-material-line">
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.125 }}>
            {guideQtyPrefix(material) !== '' && <Typography variant="body2">{guideQtyPrefix(material)}</Typography>}
            <GuideName name={material.name} />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {guideMaterialTail(material)}
            </Typography>
          </Stack>
          <TipLines tips={lineTips(tips, material.name)} />
          <MaterialTree materials={material.materials ?? []} tips={tips} />
        </Box>
      ))}
    </Box>
  )
}

interface StepOpen {
  tradeskill: Tradeskill
  onOpenRecipe: (id: string) => void
  tips: LadderTips
}

function StepRow({ placed, tradeskill, onOpenRecipe, tips }: StepOpen & { placed: PlacedStep }): JSX.Element {
  const { step, state, range } = placed
  const { guides, index } = useFacts()
  const recipe = guideStepRecipe(index, tradeskill, wikiNameOf(guides, step.item))
  const open = recipe === null ? undefined : () => onOpenRecipe(recipe.id)
  return (
    <Box
      sx={{ ...STEP_SX, cursor: open === undefined ? 'default' : 'pointer', '&:hover': open === undefined ? {} : { bgcolor: 'action.hover' } }}
      onClick={open}
      title={open === undefined ? undefined : ROUTE_STEP_TIP}
      data-testid="tradeskill-guide-step"
      data-state={state}
      data-recipe={recipe?.id ?? ''}
    >
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: RANGE_COLOR[state] }}>
          {range}
        </Typography>
        {state === 'here' && <Chip size="small" color="primary" label="you are here" sx={CHIP_SX} data-testid="tradeskill-guide-here" />}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <GuideName name={step.item} bold={state === 'here'} />
          {step.note !== undefined && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {step.note}
            </Typography>
          )}
        </Stack>
        <TipLines tips={lineTips(tips, step.item)} />
        <MaterialTree materials={step.materials} tips={tips} />
      </Box>
    </Box>
  )
}

/** The line that places the player's level between two steps. */
function LevelMarker({ level }: { level: number }): JSX.Element {
  return (
    <Typography variant="overline" color="primary" sx={{ display: 'block', lineHeight: 1.6, borderBottom: 2, borderColor: 'primary.main' }} data-testid="tradeskill-guide-level">
      {levelMarkerText(level)}
    </Typography>
  )
}

interface StepsProps extends StepOpen {
  steps: readonly PlacedStep[]
  markerAt: number | null
  level: number | null
}

function Steps({ steps, markerAt, level, tradeskill, onOpenRecipe, tips }: StepsProps): JSX.Element {
  return (
    <Box>
      {steps.map((placed, i) => (
        <Box key={`${placed.range}:${placed.step.item}`}>
          {level !== null && markerAt === i && <LevelMarker level={level} />}
          <StepRow placed={placed} tradeskill={tradeskill} onOpenRecipe={onOpenRecipe} tips={tips} />
        </Box>
      ))}
      {level !== null && markerAt === steps.length && <LevelMarker level={level} />}
    </Box>
  )
}

const NEWEST = 'newest'

/** Which pull of the guides the section reads; nothing while the app holds only the newest. */
function GuideVersionPicker(): JSX.Element | null {
  const { newest, older, picked, pick } = useGuideVersions()
  if (newest === undefined || older.length === 0) return null
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }} data-testid="tradeskill-guide-version">
      <Tooltip title={GUIDE_VERSION_TIP}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {GUIDE_VERSION_LABEL}
        </Typography>
      </Tooltip>
      <TextField
        select
        size="small"
        value={picked ?? NEWEST}
        onChange={(e) => {
          pick(e.target.value === NEWEST ? null : e.target.value)
        }}
        slotProps={{ htmlInput: { 'aria-label': GUIDE_VERSION_LABEL, 'data-testid': 'tradeskill-guide-version-pick' } }}
        sx={{ minWidth: 180 }}
      >
        <MenuItem value={NEWEST}>{guideVersionText(newest, true)}</MenuItem>
        {older.map((date) => (
          <MenuItem key={date} value={date}>
            {guideVersionText(date, false)}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  )
}

export interface GuidePanelProps {
  tradeskill: Tradeskill
  /** Null: the log has not shown the skill, so nothing is placed. */
  level: number | null
  facts: BenchFacts
  onOpenRecipe: (id: string) => void
}

export function GuidePanel({ tradeskill, level, facts, onOpenRecipe }: GuidePanelProps): JSX.Element {
  const ladder = useMemo(() => placedLadder(facts.guides, tradeskill, level), [facts.guides, tradeskill, level])
  if (ladder === null) {
    return (
      <Box>
        <GuideVersionPicker />
        <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }} data-testid="tradeskill-guide-empty">
          {noRouteText(tradeskill)}
        </Typography>
      </Box>
    )
  }
  return (
    <FactsProvider value={facts}>
      <Box sx={{ flexGrow: 1, minHeight: 0, overflow: 'auto', overscrollBehavior: 'contain' }} data-testid="tradeskill-guide">
        <GuideVersionPicker />
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Stack spacing={0.75}>
            {ladder.notes.map((note, i) => (
              <Typography key={`${String(i)}:${note}`} variant="body2" data-testid="tradeskill-guide-note">
                {note}
              </Typography>
            ))}
            {level === null && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="tradeskill-guide-unplaced">
                {LEVEL_UNPLACED_TEXT}
              </Typography>
            )}
          </Stack>
          <Steps steps={ladder.steps} markerAt={ladder.markerAt} level={level} tradeskill={tradeskill} onOpenRecipe={onOpenRecipe} tips={ladder.tips} />
          {ladder.alternates.length > 0 && (
            <Box sx={{ mt: 1.5 }} data-testid="tradeskill-guide-alternates">
              <Typography variant="subtitle2">Alternates</Typography>
              <Steps steps={ladder.alternates} markerAt={null} level={null} tradeskill={tradeskill} onOpenRecipe={onOpenRecipe} tips={ladder.tips} />
            </Box>
          )}
          <LooseTips tips={ladder.tips.loose} />
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }} data-testid="tradeskill-guide-credit">
            {levelingCreditText(ladder.tips.byLine.size > 0 || ladder.tips.loose.length > 0)}
          </Typography>
        </Paper>
      </Box>
    </FactsProvider>
  )
}
