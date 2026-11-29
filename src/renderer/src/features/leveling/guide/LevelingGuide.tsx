// leveling/guide/LevelingGuide.tsx — the Leveling tab's Guide section, also the Maps tab's
// "Leveling guide" (owner, 2026-11-28; requirements/leveling-zones.md). Where to level, farm gold
// and farm Major Potential, by level range.
//
// TODAY IT SHOWS THE DEVELOPER'S ROUTE ONLY (`devRoute.ts`): final rates, nothing about the
// developer. The player's own numbers from their log are the next part; until then the box is on
// by default. Every number and ranking is shared/levelingGuide.ts's; this file owns the settings.

import { useMemo, type JSX } from 'react'
import { Checkbox, FormControlLabel, Paper, Stack, Typography } from '@mui/material'
import { buildGuide, pickColumn, type CrawlRow, type GuidePrefs } from '@shared/levelingGuide'
import GuideTips from './GuideTips'
import GuideControls from './GuideControls'
import GuideRoute from './GuideRoute'
import GuideHeatmap from './GuideHeatmap'
import GuideRangeDetail from './GuideRangeDetail'
import GuideTokenCard from './GuideTokenCard'
import { DEV_ROUTE } from './devRoute'
import { shadePick } from './guideColors'
import { useGuidePrefs } from './useGuidePrefs'

const NO_CRAWLS: readonly CrawlRow[] = []

const SUBTITLE: Record<GuidePrefs['view'], string> = {
  levels: 'Levels per hour of active killing, by zone and level range.',
  gold: 'Platinum per hour of active killing: coin from corpses plus loot that auto-sold on pickup.',
  potential: 'Fragments and Motes of Major Potential looted per hour of active killing, from corpses and Reward Chests.'
}

function DevRouteTables({ prefs, set }: { prefs: GuidePrefs; set: (patch: Partial<GuidePrefs>) => void }): JSX.Element {
  const { view, pick, by, kept } = prefs
  const table = useMemo(() => buildGuide(DEV_ROUTE, { view, pick, by, kept }), [view, pick, by, kept])
  const col = pickColumn(table, prefs.col)
  const subtitle =
    view === 'gold' && kept ? `${SUBTITLE.gold.slice(0, -1)}, and loot kept valued at a best-faction vendor.` : SUBTITLE[view]
  const select = (next: string): void => {
    set({ col: next })
  }
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 2, minWidth: 0 }} data-testid="guide-tables">
      <Stack spacing={0.25}>
        <Typography variant="h6" component="h2" sx={{ fontSize: 18 }}>
          Where to farm
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {subtitle} Ranges are the levels you ding: 10-15 means dinging 11 through 15
          {view === 'levels' ? '' : '; "At 50" is time spent at level 50'}.
        </Typography>
      </Stack>
      <GuideControls prefs={prefs} set={set} />
      {view === 'levels' && <GuideRoute rows={DEV_ROUTE.levels} pick={pick} />}
      <GuideHeatmap table={table} view={view} pick={shadePick(view, pick)} sel={col} onSelect={select} />
      {col !== null && <GuideRangeDetail table={table} view={view} col={col} />}
    </Paper>
  )
}

export default function LevelingGuide(): JSX.Element {
  const [prefs, set] = useGuidePrefs()
  return (
    <Stack spacing={2} data-testid="leveling-guide">
      <GuideTips />
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={prefs.dev}
              onChange={(e) => {
                set({ dev: e.target.checked })
              }}
              data-testid="guide-dev-route"
            />
          }
          label="Show the developer's route"
        />
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          From the developer&apos;s own play (Aug-Nov 2026). Levels are at base rate: the reincarnation XP penalty and
          XP-event boosts are taken out.
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.disabled', mt: 0.5 }}>
          Your own numbers from your log: coming next.
        </Typography>
      </Paper>
      {prefs.dev && <DevRouteTables prefs={prefs} set={set} />}
      <GuideTokenCard dc={prefs.dev ? DEV_ROUTE.dc : NO_CRAWLS} />
    </Stack>
  )
}
