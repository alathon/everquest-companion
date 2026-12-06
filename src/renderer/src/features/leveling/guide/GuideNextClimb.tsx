// leveling/guide/GuideNextClimb.tsx — "my next climb": a race and three classes, each marked with
// how often the log shows it reincarnated, and the penalty that climb would pay (owner, 2026-11-28;
// per race and class since 2026-12-05). The rule is shared/reincarnationPenalty.ts, through
// levelingGuideClimbs.ts `nextClimbRank`.

import type { JSX } from 'react'
import { MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { GuidePrefs, NextClimb } from '@shared/levelingGuide'
import { GUIDE_CLASSES, GUIDE_RACES, nextClimbRank, penaltyText, type Reincarnated } from '@shared/levelingGuideClimbs'

const reincarnatedLabel = (name: string, n: number | undefined): string =>
  n === undefined || n === 0 ? name : `${name} (reincarnated ${n === 1 ? 'once' : `${String(n)} times`})`

function NamePick(props: {
  label: string
  value: string
  names: readonly string[]
  /** how often each name was reincarnated */
  done: ReadonlyMap<string, number>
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
          {reincarnatedLabel(n, props.done.get(n))}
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
          ? `The most reincarnated race or class in this loadout sets the penalty (another loadout's reincarnations do not count): ${penaltyText(rank)} XP needed up to the level it was reincarnated from, levels/hr shown at base rate / ${(1 + rank / 10).toFixed(1)}.`
          : 'Nothing in this loadout was reincarnated: +0%, you level at base rate.'}
      </Typography>
    </Stack>
  )
}
