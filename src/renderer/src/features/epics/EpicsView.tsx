import type { JSX } from 'react'
import { Box, Link, Paper, Stack, Typography } from '@mui/material'
import { MAGICIAN_EPIC_GUIDE, MAGICIAN_EPIC_STAGES, type EpicItem } from '../../../../shared/epics'
import type { View } from '../../appViews'

function ItemEntry({ item }: { item: EpicItem }): JSX.Element {
  return (
    <Box component="li" sx={{ py: 1, '& + li': { borderTop: 1, borderColor: 'divider' } }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {item.quantity} × {item.name}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {item.kind} · {item.zone} · {item.source}
      </Typography>
      {item.inputs && (
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          Turn in together: {item.inputs.map((name) => `1 × ${name}`).join('; ')}.
        </Typography>
      )}
    </Box>
  )
}

export function EpicsView(): JSX.Element {
  return (
    <Stack spacing={2} data-testid="epics-view" sx={{ maxWidth: 1000 }}>
      <Box>
        <Typography variant="h5" component="h1">Epics</Typography>
        <Typography variant="h6" component="h2">Magician 1.0 / Orb of Mastery</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Items and turn-ins from the{' '}
          <Link href={MAGICIAN_EPIC_GUIDE} target="_blank" rel="noreferrer">
            EQProgression Magician 1.0 epic guide
          </Link>
          . EQL differences have not yet been verified. This is an item reference, not a progress tracker.
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Gather one of each item below. Quest rewards feed later turn-ins; turn in each listed set together.
          The final reward, Spell: Summon Orb, summons Orb of Mastery.
        </Typography>
      </Box>
      {MAGICIAN_EPIC_STAGES.map((stage, index) => (
        <Paper component="section" variant="outlined" key={stage.title} sx={{ px: { xs: 1.5, sm: 2 }, py: 1.5 }}>
          <Typography variant="subtitle1" component="h3">{index + 1}. {stage.title}</Typography>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {stage.items.map((item) => <ItemEntry key={item.name} item={item} />)}
          </Box>
        </Paper>
      ))}
    </Stack>
  )
}

/** Self-gating tab, loaded through App's lazyTab boundary. */
export function EpicsTab({ view }: { view: View }): JSX.Element | null {
  return view === 'epics' ? <EpicsView /> : null
}
