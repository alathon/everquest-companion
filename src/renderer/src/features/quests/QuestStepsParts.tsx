// quests/QuestStepsParts.tsx — the small pieces around the step graph: the Next / Then tiles, the
// Graph / List / Group by zone / Hide complete / One step per source toggles, and the "Old steps" fold (the legend is QuestGraphLegend.tsx) (ticks a page edit left
// behind: plan F3.1, never silently dropped).

import { type JSX, memo } from 'react'
import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import type { QuestNextTile } from '@shared/quests/questNext'
import { oldStepLabel, planDots, type QuestViewMode } from '@shared/quests/questGraphView'
import type { QuestDetailIndex } from '@shared/quests/types'
import { questLocNumbers } from '@shared/quests/questPageView'
import { CopyLoc } from '../../components/CopyLoc'
import { planColor, type QuestColors } from './questColors'
import { QuestItemText } from './QuestItemText'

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
          <Box sx={{ fontWeight: 600 }}>
            <QuestItemText text={t.text} items={t.items} />
          </Box>
          <Box sx={dim}>
            {t.at === undefined ? (
              t.where
            ) : (
              <>
                {`${t.at.zone} (`}
                <CopyLoc loc={questLocNumbers(t.at.loc)} mob={t.at.who} zone={t.at.zone} testId="quest-next-loc">
                  {`${String(t.at.loc.y)}, ${String(t.at.loc.x)}`}
                </CopyLoc>
                )
              </>
            )}
          </Box>
        </Box>
      ))}
    </Box>
  )
})

function Toggle({ label, on, onClick, title, testId }: { label: string; on: boolean; onClick: () => void; title?: string; testId: string }): JSX.Element {
  return <Chip label={label} size="small" variant={on ? 'filled' : 'outlined'} color={on ? 'secondary' : 'default'} onClick={onClick} title={title} data-testid={testId} aria-pressed={on} />
}

/** On: the items one kill or NPC gives share one step. Off (the default): each item is its own step, with its own count. */
function CombineToggle({ on, onToggle }: { on: boolean; onToggle: (on: boolean) => void }): JSX.Element {
  const title = on ? 'The items one kill or NPC gives share one step. Click to show each item as its own step' : 'Each item a kill or NPC gives is its own step. Click to show them as one step per source'
  return <Toggle label="One step per source" on={on} onClick={() => onToggle(!on)} title={title} testId="quest-combine-yields" />
}

export interface QuestModeTogglesProps {
  mode: QuestViewMode
  graphAllowed: boolean
  zones: boolean
  hideDone: boolean
  onMode: (m: QuestViewMode) => void
  onZones: (on: boolean) => void
  onHideDone: (on: boolean) => void
  /** "One step per source" (owner 2026-12-06), only where a step yields several items (`QuestGraph.combinable`) */
  combine?: { on: boolean; onToggle: (on: boolean) => void }
}

export function QuestModeToggles(p: QuestModeTogglesProps): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      {p.graphAllowed && <Toggle label="Graph" on={p.mode === 'graph'} onClick={() => p.onMode('graph')} title="Show the steps as a chart, first steps on the left" testId="quest-mode-graph" />}
      {p.graphAllowed && <Toggle label="List" on={p.mode === 'list'} onClick={() => p.onMode('list')} title="Show the steps as an indented list from the reward down" testId="quest-mode-list" />}
      <Toggle label="Group by zone" on={p.zones} onClick={() => p.onZones(!p.zones)} title="Draw a bubble around steps in the same zone" testId="quest-zones" />
      <Toggle label="Hide complete" on={p.hideDone} onClick={() => p.onHideDone(!p.hideDone)} title="Finished steps leave the graph and the list, a few seconds after you finish them" testId="quest-hide-done" />
      {p.combine !== undefined && <CombineToggle {...p.combine} />}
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
