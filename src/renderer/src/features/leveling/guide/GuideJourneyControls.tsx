import type { JSX } from 'react'
import { Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, Stack, Typography } from '@mui/material'
import type { GuideJourneyState } from './useGuideJourney'
import { useJourneyRestart } from './useJourneyRestart'
import { formatDateTime } from '../../../lib/formatDate'

export default function GuideJourneyControls({ journey, onEnable, onStart }: {
  journey: GuideJourneyState
  onEnable: (enabled: boolean) => void
  onStart: () => void
}): JSX.Element {
  const { run } = journey
  const restart = useJourneyRestart(journey.identity, run?.startTs ?? null, onStart)
  return (
    <Stack spacing={0.5} data-testid="guide-journey">
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <FormControlLabel label="Current trio & journey" control={<Checkbox
          checked={journey.enabled}
          onChange={(_event, checked) => { onEnable(checked) }}
          slotProps={{ input: { 'aria-label': 'Current trio & journey' } }}
        />} />
        <Button size="small" variant="outlined" disabled={run === null} onClick={restart.request} data-testid="guide-start-run">Start run</Button>
      </Stack>
      {run === null ? (
        <Typography variant="body2" color="text.secondary">The current trio is not fully known. Confirm your three classes in Profiles to find or start a run.</Typography>
      ) : (
        <Typography variant="body2" color="text.secondary" data-testid="guide-run-start">
          {run.classes.join(' / ')}: {run.startTs === null ? 'No recorded level-up found for this run. Start run to track from now.' :
            `${run.source === 'manual' ? 'Started' : 'Recorded'} from ${formatDateTime(run.startTs)}${run.startLevel === null ? '' : ` at level ${String(run.startLevel)}`}.`}
        </Typography>
      )}
      {journey.enabled && <Typography variant="caption" color="text.secondary">
        Guide results are limited to this run. Other filters still apply. Select a level range to see active time by zone, split into solo and group.
      </Typography>}
      <Dialog open={restart.confirming} onClose={restart.cancel} aria-labelledby="guide-restart-title">
        <DialogTitle id="guide-restart-title">Start this run over from now?</DialogTitle>
        <DialogContent><DialogContentText>
          This replaces the current run&apos;s start time for {run?.classes.join(' / ')}. Your log history stays intact.
        </DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={restart.cancel}>Cancel</Button>
          <Button onClick={restart.confirm} variant="contained" data-testid="guide-confirm-restart">Start over from now</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
