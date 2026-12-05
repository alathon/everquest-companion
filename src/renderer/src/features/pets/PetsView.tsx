// pets/PetsView.tsx: the Pets tab, headed "Pet Den" (owner, 2026-12-04): your pets and what they
// wear, the best gear for them from your own storage, and everything in storage they can wear.
// Plan: docs/community/plans/2026-12-04-pets-tab.md. Fork issue #18.

import { type JSX } from 'react'
import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import { PetItemOpenContext } from './petsBits'
import { PetsYour } from './PetsYour'
import { PetsPlan } from './PetsPlan'
import { PetsStorage } from './PetsStorage'
import { usePets } from './usePets'

export default function PetsView({ onOpenLoot }: { onOpenLoot?: (item: string) => void }): JSX.Element {
  const d = usePets()
  return (
    <PetItemOpenContext.Provider value={onOpenLoot ?? null}>
      <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pets-view">
        <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography variant="h6">Pet Den</Typography>
          <Typography variant="caption" color="text.secondary">
            {`Gear your pet from ${d.character ?? 'your'}${d.character ? "'s" : ''} own storage: worn, bags, bank, shared bank, key rings.`}
          </Typography>
          {!d.ready && <CircularProgress size={14} />}
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: 2, alignItems: 'start' }}>
          <PetsYour d={d} />
          <PetsPlan d={d} />
        </Box>
        <PetsStorage d={d} />
      </Box>
    </PetItemOpenContext.Provider>
  )
}
