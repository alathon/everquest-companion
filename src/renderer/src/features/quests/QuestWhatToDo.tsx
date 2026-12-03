// quests/QuestWhatToDo.tsx — the "What to do" section a quest page and the plan share (the mockup's
// `graphSection`): Graph | List and Group by zone on the LEFT (plan D21: on the right players missed
// them), "N of M steps done" with a caution when the reading may miss steps and the wiki link, the
// Next / Then tiles, the graph or the list, the legend, and the old-steps fold.
//
// PAGE STATE (Back / Forward restores it): `open` (expanded sub-quests and recipes), `mode` (absent
// = the width decides: the graph at normal width, the list when narrow, the only view on a phone) and
// `zones`. Hide complete is NOT page state: one app-wide choice, remembered across restarts (owner,
// relayed 2026-12-02; questViewPrefs.ts).

import { type JSX, useCallback, useMemo, useRef } from 'react'
import { Box, Link, Typography } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questNextSteps } from '@shared/quests/questNext'
import { expandsOnClick, questStepCount, questViewMode, readQuestGraphState, toggledOpen, type QuestViewMode } from '@shared/quests/questGraphView'
import type { QuestTabData } from './questData'
import { useQuestColors, type QuestColors } from './questColors'
import { useHideComplete } from './useHideComplete'
import { setQuestViewPrefs, useQuestViewPrefs } from './questViewPrefs'
import { useElementWidth } from './questGraphHooks'
import { QuestPlanFactions } from './QuestFactionCare'
import { QuestFactionLine } from './QuestFactionLine'
import { QuestGraphChart } from './QuestGraphChart'
import { QuestStepList } from './QuestStepList'
import { QuestGraphLegend } from './QuestGraphLegend'
import { QuestModeToggles, QuestNextTiles, QuestOldSteps } from './QuestStepsParts'

export interface QuestWhatToDoProps {
  title: string
  graph: QuestGraph
  data: QuestTabData
  /** the plan's pages on the plan page (dots, colours, 4 tiles); undefined on a quest page */
  plan?: readonly string[]
  usedBy?: readonly string[]
  /** the quests the graph is built for (the faction line: what they lower and need) */
  quests?: readonly QuestEntry[]
  /** a short caution beside the step count ("May miss steps"), or '' (where the steps came from is
   *  said quietly at the foot of the quest page, plan D23) */
  caution?: string
  /** the quest's wiki page, linked beside the step count */
  wikiLink?: string
  /** a warning-tone note (the steps miss hand-ins the walkthrough names) */
  warnNote?: string
  /** said when steps were built from an item list only */
  sparseNote?: string
  pageState: Readonly<Record<string, unknown>>
  onPageState: (patch: Record<string, unknown>) => void
  onOpenNode: (key: string) => void
  onOpenQuest: (page: string) => void
  oldSteps?: readonly string[]
  onClearOld?: (key: string) => void
}

const dim = { color: 'text.secondary', fontSize: 12 }
const NO_PAGES: readonly string[] = []

/** Click on a node: the panel opens on it; a sub-quest also folds open or shut in place (a recipe opens from the panel). */
function useNodeClick(p: QuestWhatToDoProps, open: Record<string, boolean>): (key: string) => void {
  const { graph, onOpenNode, onPageState } = p
  return useCallback(
    (key: string) => {
      onOpenNode(key)
      if (expandsOnClick(graph.byKey.get(key))) onPageState({ open: toggledOpen(open, key) })
    },
    [graph, open, onOpenNode, onPageState]
  )
}

interface StepsPaneProps {
  p: QuestWhatToDoProps
  hideDone: boolean
  grouped: boolean
  mode: QuestViewMode
  width: number
  colors: QuestColors
  onNode: (key: string) => void
  usedByName: (page: string) => string
}

/** The graph or the list, less the finished steps under "Hide complete" (useHideComplete: a step
 *  finished while it is on waits a few seconds, drawn finished, before it leaves), the quiet line
 *  that says how many are hidden with the way back, and "All done" when nothing is left to draw. */
function StepsPane({ p, hideDone, grouped, mode, width, colors, onNode, usedByName }: StepsPaneProps): JSX.Element {
  const { shown, hidden } = useHideComplete(p.graph, hideDone)
  return (
    <>
      {hidden > 0 && (
        <Box data-testid="quest-hidden-line" data-hidden={hidden} sx={{ ...dim, mb: 0.75 }}>
          {hidden} finished {hidden === 1 ? 'step' : 'steps'} hidden ·{' '}
          <Link component="button" type="button" color="secondary" onClick={() => setQuestViewPrefs({ hideComplete: false })} data-testid="quest-hidden-show" sx={{ fontSize: 12, verticalAlign: 'baseline' }}>
            show
          </Link>
        </Box>
      )}
      {shown.nodes.length === 0 ? (
        <Box data-testid="quest-all-hidden" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.5, fontWeight: 600 }}>
          All done
        </Box>
      ) : mode === 'graph' ? (
        <QuestGraphChart graph={shown} width={width} grouped={grouped} usedBy={p.usedBy ?? NO_PAGES} usedByName={usedByName} plan={p.plan} colors={colors} onNode={onNode} onOpenQuest={p.onOpenQuest} />
      ) : (
        <QuestStepList graph={shown} grouped={grouped} plan={p.plan} colors={colors} onNode={p.onOpenNode} />
      )}
    </>
  )
}

export function QuestWhatToDo(p: QuestWhatToDoProps): JSX.Element {
  const ref = useRef<HTMLElement>(null)
  const width = useElementWidth(ref)
  const colors = useQuestColors()
  const st = useMemo(() => readQuestGraphState(p.pageState), [p.pageState])
  const hideDone = useQuestViewPrefs().hideComplete
  const { mode, graphAllowed } = questViewMode(st.mode, width)
  const count = questStepCount(p.graph)
  const tiles = useMemo(() => questNextSteps(p.graph, { items: p.data.items, npcs: p.data.npcs }, p.plan === undefined ? 3 : 4), [p.graph, p.data, p.plan])
  const onNode = useNodeClick(p, st.open)
  const { onPageState, data } = p
  const usedByName = useCallback((page: string) => data.byPage.get(page)?.name ?? page, [data])
  return (
    <Box component="section" ref={ref} data-testid="quest-steps" sx={{ my: 2 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', alignItems: 'center', justifyContent: 'flex-start', mb: 1 }}>
        <QuestModeToggles
          mode={mode}
          graphAllowed={graphAllowed}
          zones={st.zones}
          hideDone={hideDone}
          onMode={(m: QuestViewMode) => onPageState({ mode: m })}
          onZones={(on) => onPageState({ zones: on })}
          onHideDone={(on) => setQuestViewPrefs({ hideComplete: on })}
        />
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
          {p.title}{' '}
          <Box component="span" sx={{ ...dim, fontWeight: 400 }} data-testid="quest-steps-count">
            {count.done} of {count.total} steps done
            {p.caution !== undefined && p.caution !== '' && (
              <Box component="span" data-testid="quest-steps-caution" sx={{ color: 'warning.main' }}>
                {' · '}
                {p.caution}
              </Box>
            )}
            {p.wikiLink !== undefined && (
              <>
                {' · '}
                <Link href={p.wikiLink} target="_blank" rel="noreferrer" color="secondary" data-testid="quest-steps-wiki">
                  Wiki page ↗
                </Link>
              </>
            )}
          </Box>
        </Typography>
      </Box>
      {p.warnNote !== undefined && (
        <Box data-testid="quest-steps-partial" sx={{ bgcolor: '#3a2a17', border: 1, borderColor: '#6b4a1f', color: '#f3d9ae', borderLeft: 3, borderLeftColor: 'warning.main', borderRadius: 1.5, px: 1.5, py: 1, my: 1, fontSize: 13 }}>
          {p.warnNote}
        </Box>
      )}
      {p.sparseNote !== undefined && (
        <Box data-testid="quest-sparse" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderLeft: 3, borderLeftColor: 'primary.main', borderRadius: 1.5, px: 1.5, py: 1, my: 1, fontSize: 13 }}>
          {p.sparseNote}
        </Box>
      )}
      {p.quests !== undefined && <QuestFactionLine graph={p.graph} quests={p.quests} details={data.details} who={p.plan === undefined ? 'This quest' : 'This plan'} />}
      <QuestNextTiles tiles={tiles} plan={p.plan} colors={colors} onNode={p.onOpenNode} />
      <StepsPane p={p} hideDone={hideDone} grouped={st.zones} mode={mode} width={width} colors={colors} onNode={onNode} usedByName={usedByName} />
      <QuestGraphLegend zones={st.zones && mode === 'graph'} colors={colors} />
      <QuestPlanFactions graph={p.graph} quests={p.quests} />
      {p.onClearOld !== undefined && <QuestOldSteps keys={p.oldSteps ?? NO_PAGES} details={p.data.details} onClear={p.onClearOld} />}
    </Box>
  )
}
