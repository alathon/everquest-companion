// leveling/LevelingTabs.tsx — the Leveling tab's two sections, "Stats | Guide" (owner, 2026-11-28).
// Stats is LevelingView, unchanged; Guide is guide/LevelingGuide.
//
// ITS OWN COMPONENT FOR THE CEILINGS, like maps/MapsTabs: LevelingView sits at the complexity and
// line ceilings, so the tab state lives here and App mounts this in its place with the same props.
//
// A LEVEL DEEP LINK OPENS STATS. A toast's "what's new at this level" arrives as a new nonce; the
// level panel it targets is on Stats, so a nonce seen while Guide is open switches back first.
// The section picked last is remembered for the session (the view unmounts on every tab switch).

import { useState, type JSX } from 'react'
import { Stack, Tab, Tabs } from '@mui/material'
import LevelingView, { type LevelingViewProps } from './LevelingView'
import LevelingGuide from './guide/LevelingGuide'
import { useHistoryState } from '../../lib/useViewHistory'

type Section = 'stats' | 'guide'

let lastSection: Section = 'stats'

/** The next Leveling open lands on Guide (Maps' "Moved to Leveling > Guide" link, owner 2026-11-28). */
export function openGuideNext(): void {
  lastSection = 'guide'
}

export default function LevelingTabs(props: LevelingViewProps): JSX.Element {
  const nonce = props.focusNonce ?? 0
  // the section rides the history entry a link leaves (lib/viewHistory.ts); else the session's last
  const [section, setSection] = useHistoryState<Section>('leveling', 'section', () => ((props.focusLevel ?? null) !== null ? 'stats' : lastSection))
  const [seenNonce, setSeenNonce] = useState(nonce)
  if (nonce !== seenNonce) {
    setSeenNonce(nonce)
    lastSection = 'stats'
    if (section !== 'stats') setSection('stats')
  }
  return (
    <Stack spacing={1.5} sx={{ minWidth: 0 }}>
      <Tabs
        value={section}
        onChange={(_e, v: Section) => {
          lastSection = v
          setSection(v)
        }}
        sx={{ minHeight: 32, '& .MuiTab-root': { minHeight: 32, py: 0.5 } }}
      >
        <Tab value="stats" label="Stats" data-testid="leveling-tab-stats" />
        <Tab value="guide" label="Guide" data-testid="leveling-tab-guide" />
      </Tabs>
      {section === 'guide' ? <LevelingGuide /> : <LevelingView {...props} />}
    </Stack>
  )
}
