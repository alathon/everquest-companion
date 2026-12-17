// motes/MotesView.tsx — the Loot tab's Motes section: the mote and fragment calculator (Malkil, relayed by the owner,
// 2026-12-16: "converting motes and fragments to higher level versions as well as for calculating how many of each one
// would need to upgrade a spell, discipline, or item to a desired level"; requirements/mote-calculator.md). Two views:
// Upgrade, one row per step, and Convert, two of a grade into one of the next. The sums are shared/moteCalc.ts; the
// choices are shared with the overlay (moteStore.ts), and what the player holds is the Currencies section's own count.

import { useState, type JSX } from 'react'
import { Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import type { MoteTable } from '@shared/moteCalc'
import { moteScreenLine, moteScreenSays } from '@shared/moteScreen'
import type { View } from '../../../appViews'
import { ViewToggle, type ViewChoiceOption } from '../../../components/ViewToggle'
import { MoteConvert } from './MoteConvert'
import { MoteStepTable } from './MoteStepTable'
import { MoteTargetPanel } from './MoteTargetPanel'
import { useMoteFeed } from './moteStore'
import { useMoteScreen, type MoteScreen } from './useMoteScreen'
import { usePublishMoteFeed } from './usePublishMoteFeed'

type MotesPane = 'upgrade' | 'convert'
let lastPane: MotesPane = 'upgrade'
const PANES: readonly ViewChoiceOption<MotesPane>[] = [
  { value: 'upgrade', label: 'Upgrade', title: 'What each step takes in motes or fragments', testId: 'mote-pane-upgrade' },
  { value: 'convert', label: 'Convert', title: 'Two of a grade into one of the next', testId: 'mote-pane-convert' }
]

/** What the last press of Read screen found: pick a row to fill the calculator. */
function ScreenFound({ screen }: { screen: MoteScreen }): JSX.Element | null {
  const { found } = screen
  if (found === null) return null
  return (
    <Paper variant="outlined" sx={{ p: 1.25 }} data-testid="mote-screen-found">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" role="status" sx={{ color: found.error === undefined ? 'text.primary' : 'warning.main', flex: '1 1 260px' }}>
          {moteScreenSays(found)}
        </Typography>
        <Button size="small" onClick={screen.close} data-testid="mote-screen-close">
          Close
        </Button>
      </Stack>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {found.items.map((i) => (
          <Button
            key={`${i.name}|${String(i.tier)}|${String(i.fraction)}`}
            variant="outlined"
            disabled={i.fixed === true}
            onClick={() => screen.pick(i)}
            data-testid="mote-screen-item"
            sx={{ textTransform: 'none', textAlign: 'left', display: 'block', mt: 1 }}
          >
            <Box component="span" sx={{ display: 'block' }}>
              {i.name}
            </Box>
            <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
              {moteScreenLine(i)}
            </Typography>
          </Button>
        ))}
      </Stack>
    </Paper>
  )
}

/** Side by side only where the PAGE has room for both, the side menu counted: the window's own width let a 900 px window
 *  squeeze the table until its counts were cut off (2026-12-16). */
function UpgradePane({ table }: { table: MoteTable }): JSX.Element {
  return (
    <Box sx={{ containerType: 'inline-size' }}>
      <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)', '@container (min-width: 780px)': { gridTemplateColumns: '340px minmax(0, 1fr)' } }}>
        <MoteTargetPanel />
        <MoteStepTable table={table} />
      </Box>
    </Box>
  )
}

export default function MotesView(): JSX.Element {
  usePublishMoteFeed()
  const { table } = useMoteFeed()
  const screen = useMoteScreen(window.eq.moteReadScreen)
  const [pane, setPane] = useState<MotesPane>(lastPane)
  const show = (p: MotesPane): void => {
    lastPane = p
    setPane(p)
  }
  return (
    <Stack spacing={1.5} sx={{ height: '100%', minHeight: 0, overflow: 'auto', pr: 0.5 }} data-testid="motes-view">
      <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <ViewToggle label="Calculator" value={pane} options={PANES} onChange={show} />
        <Button
          size="small"
          variant="outlined"
          startIcon={screen.busy ? <CircularProgress size={14} /> : <PhotoCameraIcon />}
          disabled={screen.busy}
          onClick={screen.read}
          title="Read the item windows and the Currencies window open in the game, on this PC"
          data-testid="mote-read-screen"
        >
          {screen.busy ? 'Reading…' : 'Read screen'}
        </Button>
      </Stack>
      <ScreenFound screen={screen} />
      {table === null && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Loading what each mote gives…
        </Typography>
      )}
      {table !== null && (pane === 'upgrade' ? <UpgradePane table={table} /> : <MoteConvert table={table} />)}
    </Stack>
  )
}

/** The same page from its own row in the side menu (Config / Tools). */
export function MotesTab({ view }: { view: View }): JSX.Element | null {
  return view === 'motes' ? <MotesView /> : null
}
