// pets/PetSocketsRead.tsx: "Read my pet's sockets", the guided bag readout (owner, 2026-12-05: "ask
// them to put them in the same bag, and do the output before/after they are in the bag"). The steps,
// what the newest inventory export would give, and the one action that records it. The match is
// shared/pets/petSockets.ts `bagReadout`; the record is kept per character (usePetSockets.ts).

import { useMemo, useState, type JSX } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import type { CarryRow } from '@shared/carryAll'
import { bagReadout, bagWords, type BagReadout } from '@shared/pets/petSockets'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { stamp } from './petsBits'
import type { PetsData } from './usePets'

const NO_ROWS: readonly CarryRow[] = []

const Cmd = ({ text }: { text: string }): JSX.Element => <Box component="span" sx={{ fontFamily: 'monospace', color: 'text.primary' }}>{text}</Box>

function Steps(): JSX.Element {
  return (
    <Box component="ol" sx={{ m: 0, pl: 2.5, fontSize: 13, color: 'text.secondary', '& li': { mb: 0.25 } }} data-testid="pets-sockets-steps">
      <li>Take your pet&apos;s items back into one empty bag: take them off the pet in the Pet window.</li>
      <li>Type <Cmd text="/outputfile inventory" />.</li>
      <li>Give the items back to the pet: Primary first, then Secondary, then the rest.</li>
      <li>Type <Cmd text="/pet inventory check" />.</li>
    </Box>
  )
}

/** What the newest export would give, in words; null when it can be read. */
function blocker(d: PetsData, exportAt: number | null, r: BagReadout): string | null {
  if (d.gear === null) return 'No /pet inventory check yet: summon your pet and type it first.'
  if (exportAt === null) return 'No inventory export yet: do step 2.'
  if (r.bag === null) return `The newest export (${stamp(exportAt)}) has no bag holding your pet's items: do steps 1 and 2.`
  return null
}

function ReadNow({ d, onDone }: { d: PetsData; onDone: () => void }): JSX.Element {
  const { sheet } = useCharacterSheet()
  const parsed = sheet ? Date.parse(sheet.loadedAt) : NaN
  const exportAt = Number.isFinite(parsed) ? parsed : null
  const carry = sheet?.carry.rows ?? NO_ROWS
  const r = useMemo(() => bagReadout(d.gear, carry, exportAt ?? 0), [d.gear, carry, exportAt])
  const why = blocker(d, exportAt, r)
  const already = exportAt !== null && d.sockets.record?.readAt === exportAt
  return (
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap', mt: 1 }}>
      <Typography variant="body2" color="text.secondary" data-testid="pets-sockets-preview">
        {why ?? `The newest export (${stamp(exportAt ?? 0)}): ${bagWords(r.bag ?? '')} holds ${String(r.found.length)} of your pet's ${String(r.found.length + r.missing.length)} items.`}
      </Typography>
      <Button
        size="small"
        variant="contained"
        disabled={why !== null}
        data-testid="pets-sockets-read-bag"
        onClick={() => {
          if (exportAt === null) return
          d.sockets.keepReadout(r, exportAt)
          onDone()
        }}
      >
        {already ? 'Read the bag again' : 'Read the bag'}
      </Button>
    </Stack>
  )
}

/** The record's line: when the sockets were read and from which bag, or that they are unknown. */
function Status({ d }: { d: PetsData }): JSX.Element {
  const rec = d.sockets.record
  const readAt = rec?.readAt ?? null
  if (readAt === null) {
    const notes = rec?.entries.length ?? 0
    return <Typography variant="caption" color="text.secondary" data-testid="pets-sockets-status">{notes > 0 ? 'Your pet\'s sockets: only what you noted by hand.' : 'Your pet\'s sockets are unknown until you read them.'}</Typography>
  }
  const left = rec?.missing ?? []
  const missing = left.length > 0 ? ` Not in the bag, left unknown: ${left.join(', ')}.` : ''
  return (
    <Typography variant="caption" color="text.secondary" data-testid="pets-sockets-status">
      {`Sockets read ${stamp(readAt)} from ${bagWords(rec?.bag ?? '')}.${missing}`}
    </Typography>
  )
}

export function PetSocketsRead({ d }: { d: PetsData }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState(false)
  return (
    <Box sx={{ mb: 1 }} data-testid="pets-sockets-read">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Status d={d} />
        <Button size="small" variant="outlined" onClick={() => setOpen((o) => !o)} data-testid="pets-sockets-read-open">
          {open ? 'Hide the steps' : (d.sockets.record?.readAt ?? null) === null ? "Read my pet's sockets" : 'Read them again'}
        </Button>
      </Stack>
      {open && (
        <Box sx={{ mt: 1, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Steps />
          <ReadNow d={d} onDone={() => setRead(true)} />
          {read && (
            <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 0.5 }} data-testid="pets-sockets-read-done">
              Read. Give the items back to the pet and type /pet inventory check if you have not yet.
            </Typography>
          )}
        </Box>
      )}
    </Box>
  )
}
