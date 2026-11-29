// leveling/guide/GuideNextClimb.tsx — "my next climb": a race and three classes, each marked when
// the log shows it reincarnated, and the penalty that climb would pay (owner, 2026-11-28). The rule
// is shared/levelingGuideClimbs.ts `nextClimbRank`.

import type { JSX } from 'react'
import { MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { GuidePrefs, NextClimb } from '@shared/levelingGuide'
import { GUIDE_CLASSES, GUIDE_RACES, nextClimbRank, penaltyText, type Reincarnated } from '@shared/levelingGuideClimbs'

function NamePick(props: {
  label: string
  value: string
  names: readonly string[]
  done: ReadonlySet<string>
  onPick: (v: string) => void
  testId: string
}): JSX.Element {
  return (
    <TextField
      select
      size="small"
      label={props.label}
      value={props.value}
      onChange={(e) => {
        props.onPick(e.target.value)
      }}
      sx={{ width: 200 }}
      slotProps={{ htmlInput: { 'data-testid': props.testId } }}
    >
      <MenuItem value="">
        <em>none</em>
      </MenuItem>
      {props.names.map((n) => (
        <MenuItem key={n} value={n}>
          {props.done.has(n) ? `${n} (reincarnated)` : n}
        </MenuItem>
      ))}
    </TextField>
  )
}

export default function GuideNextClimb({
  next,
  reincarnated,
  set
}: {
  next: NextClimb
  reincarnated: Reincarnated
  set: (patch: Partial<GuidePrefs>) => void
}): JSX.Element {
  const rank = nextClimbRank(next, reincarnated)
  const pickClass = (i: number, v: string): void => {
    const classes: NextClimb['classes'] = [...next.classes]
    classes[i] = v
    set({ next: { ...next, classes } })
  }
  return (
    <Stack spacing={0.75} data-testid="guide-next-climb">
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <NamePick
          label="Race"
          value={next.race}
          names={GUIDE_RACES}
          done={reincarnated.races}
          onPick={(v) => {
            set({ next: { ...next, race: v } })
          }}
          testId="guide-next-race"
        />
        {next.classes.map((c, i) => (
          <NamePick
            key={i}
            label={`Class ${String(i + 1)}`}
            value={c}
            names={GUIDE_CLASSES}
            done={reincarnated.classes}
            onPick={(v) => {
              pickClass(i, v)
            }}
            testId={`guide-next-class-${String(i)}`}
          />
        ))}
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="guide-next-penalty">
        {rank > 0
          ? `A reincarnated race or class is in this loadout, so all ${String(reincarnated.total)} of your reincarnations count: ${penaltyText(rank)} XP needed, levels/hr shown at base rate / ${(1 + rank / 10).toFixed(1)}.`
          : 'Nothing in this loadout was reincarnated: +0%, you level at base rate.'}
      </Typography>
    </Stack>
  )
}
