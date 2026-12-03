// quests/QuestStepsParts.tsx — the small pieces around the step graph: the Next / Then tiles, the
// Group by zone / Graph / List toggles, the legend, and the "Old steps" fold (ticks a page edit left
// behind: plan F3.1, never silently dropped).

import { type JSX, memo } from 'react'
import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import type { QuestNextTile } from '@shared/quests/questNext'
import { oldStepLabel, planDots, type QuestViewMode } from '@shared/quests/questGraphView'
import type { QuestDetailIndex } from '@shared/quests/types'
import { planColor, type QuestColors } from './questColors'

const dim = { color: 'text.secondary', fontSize: 12 }

export function PlanDotRow({ qs, plan, colors }: { qs: readonly string[]; plan: readonly string[] | undefined; colors: QuestColors }): JSX.Element | null {
  const dots = planDots(qs, plan)
  if (dots.length === 0) return null
  return (
    <Box component="span" sx={{ ml: 0.5 }}>
      {dots.map((i) => (
        <Box component="i" key={i} title={plan?.[i]} sx={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', ml: '3px', bgcolor: planColor(colors, i) }} />
      ))}
    </Box>
  )
}

export const QuestNextTiles = memo(function QuestNextTiles({ tiles, plan, colors: c, onNode }: { tiles: readonly QuestNextTile[]; plan: readonly string[] | undefined; colors: QuestColors; onNode: (key: string) => void }): JSX.Element {
  const tile = { bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderLeft: `3px solid ${c.gold}`, borderRadius: 2, px: 1.5, py: 1, textAlign: 'left', color: 'text.primary', font: 'inherit' } as const
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 1, mb: 1.25 }}>
      {tiles.length === 0 && (
        <Box sx={tile} data-testid="quest-next-done">
          <Box sx={{ fontWeight: 600 }}>All done</Box>
        </Box>
      )}
      {tiles.map((t, i) => (
        <Box
          key={t.key}
          component="button"
          type="button"
          onClick={() => onNode(t.key)}
          data-testid="quest-next"
          data-key={t.key}
          sx={{ ...tile, cursor: 'pointer', '&:hover': { borderColor: 'text.secondary', borderLeftColor: c.gold }, '&:focus-visible': { outline: `2px solid ${c.gold}` } }}
        >
          <Box sx={{ fontSize: 12, color: c.gold, fontWeight: 600 }}>
            {i === 0 ? 'Next' : 'Then'} · {t.label}
            <PlanDotRow qs={t.qs} plan={plan} colors={c} />
          </Box>
          <Box sx={{ fontWeight: 600 }}>{t.text}</Box>
          <Box sx={dim}>{t.where}</Box>
        </Box>
      ))}
    </Box>
  )
})

function Toggle({ label, on, onClick, title, testId }: { label: string; on: boolean; onClick: () => void; title?: string; testId: string }): JSX.Element {
  return <Chip label={label} size="small" variant={on ? 'filled' : 'outlined'} color={on ? 'secondary' : 'default'} onClick={onClick} title={title} data-testid={testId} aria-pressed={on} />
}

export interface QuestModeTogglesProps {
  mode: QuestViewMode
  graphAllowed: boolean
  zones: boolean
  onMode: (m: QuestViewMode) => void
  onZones: (on: boolean) => void
}

export function QuestModeToggles(p: QuestModeTogglesProps): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      {p.graphAllowed && <Toggle label="Graph" on={p.mode === 'graph'} onClick={() => p.onMode('graph')} title="Show the steps as a chart, first steps on the left" testId="quest-mode-graph" />}
      {p.graphAllowed && <Toggle label="List" on={p.mode === 'list'} onClick={() => p.onMode('list')} title="Show the steps as an indented list from the reward down" testId="quest-mode-list" />}
      <Toggle label="Group by zone" on={p.zones} onClick={() => p.onZones(!p.zones)} title="Draw a bubble around steps in the same zone" testId="quest-zones" />
    </Stack>
  )
}

function Swatch({ sx }: { sx: Record<string, unknown> }): JSX.Element {
  return <Box component="i" sx={{ display: 'inline-block', width: 12, height: 12, borderRadius: '3px', verticalAlign: '-2px', mr: 0.5, border: '1px solid', borderColor: 'divider', ...sx }} />
}

export function QuestGraphLegend({ zones, colors: c }: { zones: boolean; colors: QuestColors }): JSX.Element {
  const item = (sx: Record<string, unknown>, label: string): JSX.Element => (
    <span key={label}>
      <Swatch sx={sx} />
      {label}
    </span>
  )
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.75, ...dim, mt: 0.75 }} data-testid="quest-legend">
      <span>Left: do first → right: the reward</span>
      {item({ borderLeft: `3px solid ${c.blue}` }, 'hand-in / kill')}
      {item({ borderStyle: 'dashed', borderColor: c.teal }, 'faction')}
      {item({ borderColor: c.gold }, 'quest')}
      {item({ bgcolor: c.doneFill, borderColor: c.green }, 'done')}
      {item({ borderColor: c.green }, 'held')}
      {item({ boxShadow: `0 0 0 2px ${c.gold}` }, 'ready')}
      {zones && item({ bgcolor: `${c.blue}1f`, borderColor: `${c.blue}80`, borderRadius: '6px' }, 'same zone')}
    </Stack>
  )
}

/** Ticks on steps the wiki page no longer lists, each with a clear button. */
export function QuestOldSteps({ keys, details, onClear }: { keys: readonly string[]; details: QuestDetailIndex; onClear: (key: string) => void }): JSX.Element | null {
  if (keys.length === 0) return null
  return (
    <Box component="details" data-testid="quest-old-steps" sx={{ mt: 1, fontSize: 13, '& summary': { cursor: 'pointer', ...dim } }}>
      <summary>Old steps ({keys.length}): ticks on steps the wiki page no longer lists</summary>
      {keys.map((k) => (
        <Stack key={k} direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.5 }}>
          <Typography variant="body2" sx={{ fontSize: 13 }}>{oldStepLabel(k, details)}</Typography>
          <Button size="small" onClick={() => onClear(k)} data-testid="quest-old-step-clear">
            Clear
          </Button>
        </Stack>
      ))}
    </Box>
  )
}
