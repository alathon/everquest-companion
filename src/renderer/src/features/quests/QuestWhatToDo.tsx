// quests/QuestWhatToDo.tsx — the "What to do" section a quest page and the plan share (the mockup's
// `graphSection`): Graph | List and Group by zone on the LEFT (plan D21: on the right players missed
// them), "N of M steps done" with a caution when the reading may miss steps and the wiki link, the
// Next / Then tiles, the graph or the list, the legend, and the old-steps fold.
//
// ORDER (owner, relayed 2026-12-02, on the Plan page: "These buttons need to be DIRECTLY ABOVE the
// graph/list, not above all that noise."): the notes, the faction line (folded on the plan), the Next /
// Then tiles, then the Graph / List row with the heading and the hidden-steps line, then the graph or
// the list with nothing between. The same on a quest page.
//
// WIKI GUIDE (owner, 2026-12-05; a quest page only, `onOpenGuide`): SECONDARY ("Guide needs to be
// optional they can read, I like my graph and tree list and map options"). Graph / List are the only
// views; a quiet "Wiki guide" link after "Wiki page ↗" in the header opens the page's own text, credited,
// in the tab's side panel (QuestWikiGuide.tsx), so the graph or the list stays on screen beside it.
//
// PAGE STATE (Back / Forward restores it): `open` (expanded sub-quests and recipes), `mode` (absent
// = the width decides: the graph at normal width, the list when narrow, the only view on a phone) and
// `zones`. Hide complete is NOT page state: one app-wide choice, remembered across restarts (owner,
// relayed 2026-12-02; questViewPrefs.ts).

import { type JSX, useCallback, useMemo, useRef, useState } from 'react'
import { Box, Link, Typography } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questNextSteps } from '@shared/quests/questNext'
import { questRewardItem } from '@shared/quests/questItemCard'
import { questNextInChain, questNextUndrawn, type QuestNextLink } from '@shared/quests/questNextChain'
import { questOutOfEra } from '@shared/questEra'
import { QuestNextList } from './QuestNextList'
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
  /** a quest page: open its Wiki guide in the side panel (owner, 2026-12-05: secondary); undefined on the plan */
  onOpenGuide?: () => void
}

const dim = { color: 'text.secondary', fontSize: 12 }
const NO_PAGES: readonly string[] = []
const NO_QUESTS: readonly QuestEntry[] = []

/** The next quests in the chain after each final step (questNextChain.ts): on the plan page, those not
 *  already planned; out-of-era quests are never offered; "+N more" opens in place (this page only). */
function useNextInChain(p: QuestWhatToDoProps): { links: QuestNextLink[]; expand: (via: string) => void } {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const { graph, data, plan } = p
  const sources = p.quests ?? NO_QUESTS
  const links = useMemo(
    () => questNextInChain({ sources, roots: graph.questRoots, items: data.items, quests: data.quests, details: data.details, byPage: data.byPage, skip: new Set(plan ?? NO_PAGES), outOfEra: (q) => questOutOfEra(q), expanded }),
    [sources, graph, data, plan, expanded]
  )
  const expand = useCallback((via: string) => setExpanded((s) => new Set([...s, via])), [])
  return { links, expand }
}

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
  /** the graph less what Hide complete took off (useHideComplete, read once in QuestWhatToDo) */
  shown: QuestGraph
  grouped: boolean
  mode: QuestViewMode
  width: number
  colors: QuestColors
  onNode: (key: string) => void
  usedByName: (page: string) => string
  usedByReward: (page: string) => string | undefined
  /** the next quests in the chain (questNextChain.ts) */
  next: readonly QuestNextLink[]
  onExpandNext: (via: string) => void
}

/** The graph or the list, less the finished steps under "Hide complete" (useHideComplete: a step
 *  finished while it is on waits a few seconds, drawn finished, before it leaves), and "All done"
 *  when nothing is left to draw. Nothing sits between the Graph / List row and this (owner, relayed
 *  2026-12-02: "These buttons need to be DIRECTLY ABOVE the graph/list"). */
function StepsPane({ p, shown, grouped, mode, width, colors, onNode, usedByName, usedByReward, next, onExpandNext }: StepsPaneProps): JSX.Element {
  const allDone = shown.nodes.length === 0
  // what the graph cannot draw beside a final step: all of it in the List view, the hidden ones here
  const undrawn = useMemo(() => questNextUndrawn(next, mode === 'graph' && !allDone ? shown.byKey : null), [next, mode, allDone, shown])
  const list = (title?: string): JSX.Element => <QuestNextList links={undrawn} byPage={p.data.byPage} onOpenQuest={p.onOpenQuest} onExpand={onExpandNext} {...(title === undefined ? {} : { title })} />
  return (
    <>
      {allDone ? (
        // never a dead end: what the reward leads to, with the plan button (owner, relayed 2026-12-02)
        <Box data-testid="quest-all-hidden" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.5 }}>
          <Box sx={{ fontWeight: 600 }}>All done</Box>
          {list()}
        </Box>
      ) : mode === 'graph' ? (
        <QuestGraphChart graph={shown} width={width} grouped={grouped} next={next} usedByName={usedByName} usedByReward={usedByReward} onExpandNext={onExpandNext} plan={p.plan} colors={colors} onNode={onNode} onOpenQuest={p.onOpenQuest} />
      ) : (
        <QuestStepList graph={shown} grouped={grouped} plan={p.plan} colors={colors} onNode={p.onOpenNode} />
      )}
      {!allDone && undrawn.length > 0 && list('Next in chain')}
    </>
  )
}

/** "N finished steps hidden · show", at the end of the Graph / List row. */
function HiddenLine({ hidden }: { hidden: number }): JSX.Element | null {
  if (hidden === 0) return null
  return (
    <Box data-testid="quest-hidden-line" data-hidden={hidden} sx={dim}>
      {hidden} finished {hidden === 1 ? 'step' : 'steps'} hidden ·{' '}
      <Link component="button" type="button" color="secondary" onClick={() => setQuestViewPrefs({ hideComplete: false })} data-testid="quest-hidden-show" sx={{ fontSize: 12, verticalAlign: 'baseline' }}>
        show
      </Link>
    </Box>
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
  const next = useNextInChain(p)
  const { onPageState, data } = p
  const usedByName = useCallback((page: string) => data.byPage.get(page)?.name ?? page, [data])
  const usedByReward = useCallback((page: string) => questRewardItem(data.byPage.get(page)), [data])
  const { shown, hidden } = useHideComplete(p.graph, hideDone)
  return (
    <Box component="section" ref={ref} data-testid="quest-steps" sx={{ my: 2 }}>
      <Notes p={p} />
      {p.quests !== undefined && <QuestFactionLine graph={p.graph} quests={p.quests} details={data.details} who={p.plan === undefined ? 'This quest' : 'This plan'} {...(p.plan === undefined ? {} : { fold: true })} />}
      <QuestNextTiles tiles={tiles} plan={p.plan} colors={colors} onNode={p.onOpenNode} />
      <Box data-testid="quest-steps-bar" sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', alignItems: 'center', justifyContent: 'flex-start', mb: 1 }}>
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
            {p.onOpenGuide !== undefined && (
              <>
                {' · '}
                <Link
                  component="button"
                  type="button"
                  color="secondary"
                  onClick={p.onOpenGuide}
                  title="Read the quest's wiki page beside the steps, credited to eqlwiki"
                  data-testid="quest-steps-guide"
                  sx={{ fontSize: 'inherit', verticalAlign: 'baseline' }}
                >
                  Wiki guide
                </Link>
              </>
            )}
          </Box>
        </Typography>
        <HiddenLine hidden={hidden} />
      </Box>
      <StepsPane p={p} shown={shown} grouped={st.zones} mode={mode} width={width} colors={colors} onNode={onNode} usedByName={usedByName} usedByReward={usedByReward} next={next.links} onExpandNext={next.expand} />
      <QuestGraphLegend zones={st.zones && mode === 'graph'} colors={colors} />
      <QuestPlanFactions graph={p.graph} quests={p.quests} />
      {p.onClearOld !== undefined && <QuestOldSteps keys={p.oldSteps ?? NO_PAGES} details={p.data.details} onClear={p.onClearOld} />}
    </Box>
  )
}

/** The warning-tone note (steps miss hand-ins) and the sparse note, above the faction line. */
function Notes({ p }: { p: QuestWhatToDoProps }): JSX.Element {
  return (
    <>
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
    </>
  )
}
