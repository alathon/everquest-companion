// maps/MapsTabs — the map, or the advice, never both at once.
//
// Owner, minutes after the advice panel landed (2026-09-12): *"do you see how the map is now so
// small in the map tab?"* and *"the worth your time should be maybe a new tab inside maps because
// i don't need that taking up all my space"*. He was right on both counts - two stacked cards had
// pushed the map itself into a strip at the bottom of its own tab.
//
// ── ITS OWN COMPONENT FOR THE COMPLEXITY BAR, NOT FOR REUSE ──────────────────────────────────
//
// `MapsView` sits at the measured complexity ceiling (12) and a tab state plus a branch would put
// it over. Owning the state here keeps the view exactly as it was and gives the tab one place to
// live. It is not a general tabs widget and should not grow into one.
//
// PICKING A ZONE FROM THE ADVICE LIST OPENS THE MAP TAB, because that is what the click means -
// "show me this zone" - and leaving the reader on the list with the map hidden behind it would
// make the click look like it did nothing.
//
// THE THIRD TAB ONLY POINTS AT THE LEVELING GUIDE (owner, 2026-11-28: "just have a link that says
// Moved to Leveling > Guide ... with a note (tab will be removed in a later version)"). It replaced
// "Your best zones" (MapZoneHistory), which files a restarted climb under its loadout's highest level
// and so recommended Befallen at 44. MapZoneHistory.tsx is kept, unmounted, until the tab is removed;
// shared/zoneHistory.ts still feeds the Leveling Stats range table (zoneExtras).

import { useState, type JSX, type ReactNode } from 'react'
import { Button, Paper, Tab, Tabs, Typography } from '@mui/material'
import MapZoneAdvice from './MapZoneAdvice'
import { openGuideNext } from '../leveling/LevelingTabs'

type MapsTab = 'map' | 'advice' | 'guide'

export default function MapsTabs({
  onPick,
  onOpenLeveling,
  children
}: {
  /** open a zone's map by stem — the view's own `pick` */
  onPick: (zone: string) => void
  /** the Leveling tab; the guide link sets its section to Guide first */
  onOpenLeveling: () => void
  /** the map tab's contents: the toolbar, the travel card and the map body */
  children: ReactNode
}): JSX.Element {
  const [tab, setTab] = useState<MapsTab>('map')
  return (
    <>
      <Tabs
        value={tab}
        onChange={(_e, v: MapsTab) => {
          setTab(v)
        }}
        sx={{ minHeight: 32, '& .MuiTab-root': { minHeight: 32, py: 0.5 } }}
      >
        <Tab value="map" label="Map" data-testid="maps-tab-map" />
        <Tab value="advice" label="Where to level" data-testid="maps-tab-advice" />
        <Tab value="guide" label="Leveling guide" data-testid="maps-tab-guide" />
      </Tabs>
      {tab === 'guide' ? (
        <Paper variant="outlined" sx={{ p: 2, display: 'grid', gap: 1, justifyItems: 'start' }} data-testid="maps-guide">
          <Typography variant="body1">The leveling guide has moved.</Typography>
          <Button
            variant="contained"
            size="small"
            data-testid="maps-guide-link"
            onClick={() => {
              openGuideNext()
              onOpenLeveling()
            }}
          >
            Moved to Leveling &gt; Guide
          </Button>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            (tab will be removed in a later version)
          </Typography>
        </Paper>
      ) : tab === 'advice' ? (
        <MapZoneAdvice
          onPick={(zone) => {
            onPick(zone)
            setTab('map')
          }}
        />
      ) : (
        children
      )}
    </>
  )
}
