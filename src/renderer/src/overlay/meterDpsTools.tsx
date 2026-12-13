// meterDpsTools — the damage meter overlay's Fight | Active | Both switch (owner, 2026-12-13: "WHERE
// do i change it, i don't see, i expected buttons like on our other overlays like the quest
// overlay"; requirements/meter-dps-clock.md). The Quests overlay's switch row (OverlaySegments.tsx),
// in the damage meter's gold, under the title bar.
//
// ONE SETTING EVERYWHERE. A press writes `eq.combat.dpsMode` through `useDpsMode`, the hook every
// damage meter reads: the bars in this window re-rate at once, and every other window (the Combat
// tab and its own switch, the Overview card, Preferences > Combat, the other damage overlay) hears
// the DOM's own `storage` event and follows without a restart (useCombatPrefs.ts says why that
// reaches across windows).
//
// UNLOCKED ONLY, as the Quests overlay's row: a locked meter is click-through below its title bar,
// so the row is not drawn there and the crumb names the mode instead (`Rows: Fight DPS`, meterBars).

import type { CSSProperties, JSX } from 'react'
import { DPS_MODES, DPS_MODE_LABEL, type DpsMode } from '../../../shared/meterDpsMode'
import { useDpsMode } from '../features/combat/useCombatPrefs'
import { Segment, SegmentGroup, ToolsRow, type SegmentAccent } from './OverlaySegments'

/** The damage meter's gold (OverlayMeter's GOLD) and its wash. */
const ACCENT: SegmentAccent = { color: '#d9b25f', bg: 'rgba(217,178,95,0.2)' }

/** What a press on each button does, for a screen reader (no hover text on an overlay, JOS-358). */
const ARIA: Record<DpsMode, string> = {
  fight: 'DPS over the whole fight',
  active: 'DPS over each row’s own time attacking',
  both: 'Show fight DPS and active DPS'
}

export function MeterDpsTools({ noDrag }: { noDrag: CSSProperties }): JSX.Element {
  const [mode, setMode] = useDpsMode()
  return (
    <ToolsRow noDrag={noDrag} testId="overlay-dps-tools">
      {/* The word IS the label (the footer's `bg` precedent): Fight alone could read as the FIGHT tag. */}
      <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.6)', flexShrink: 0 }}>DPS</span>
      <SegmentGroup testId="overlay-dps-mode-switch" label="How DPS is timed">
        {DPS_MODES.map((m, i) => (
          <Segment key={m} on={mode === m} testid={`overlay-dps-mode-${m}`} aria={ARIA[m]} accent={ACCENT} divided={i > 0} onClick={() => setMode(m)}>
            {DPS_MODE_LABEL[m]}
          </Segment>
        ))}
      </SegmentGroup>
    </ToolsRow>
  )
}
