// quests/QuestStepsSection.tsx — "What to do" on a quest page: the quest's step graph (built once in
// QuestsView and handed down, so the node panel reads the same nodes), where its steps came from, the
// quests that need its reward, and the ticks a page edit left behind. The section itself is
// QuestWhatToDo, which the plan page shares.

import { type JSX, useMemo } from 'react'
import type { QuestEntry } from '@shared/types'
import type { QuestDetail, QuestEvidence, QuestProgressState, QuestStepsFrom } from '@shared/quests/types'
import { buildQuestGraph } from '@shared/quests/questGraph'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questOldSteps, questUsedBy, readQuestGraphState } from '@shared/quests/questGraphView'
import { questAlsoMentioned, questItemsNeeded } from '@shared/quests/questPlan'
import { itemCountKey } from '../../lib/itemName'
import type { QuestTabData } from './questData'
import { useQuestColors } from './questColors'
import { QuestAlsoMentioned, QuestStillToGet } from './QuestPlanParts'
import { QuestWhatToDo } from './QuestWhatToDo'

export interface QuestStepsSectionProps {
  quest: QuestEntry
  detail: QuestDetail | undefined
  data: QuestTabData
  progress: QuestProgressState
  evidence: QuestEvidence
  onOpenItem: (name: string) => void
  onOpenNpc: (name: string) => void
  onOpenZone: (zone: string) => void
  onOpenQuest: (page: string) => void
  /** the page's own state (open nodes, view mode, group by zone), restored by Back / Forward */
  pageState: Readonly<Record<string, unknown>>
  onPageState: (patch: Record<string, unknown>) => void
  /** the side panel on a graph node */
  onOpenNode: (key: string) => void
  /** clear an old tick (null) */
  setTick: (keys: readonly string[], value: boolean | null) => void
  /** the quest's graph as QuestsView built it; built here when absent */
  graph?: QuestGraph
}

/** Where the steps came from, as the screen says it (plan D6). */
function fromText(from: QuestStepsFrom | undefined, rev: number | undefined): string {
  if (from === 'checklist') return "from the page's checklist"
  if (from === 'walkthrough') return 'read from the walkthrough'
  if (from === 'ai') return `AI-read from page revision ${String(rev ?? '?')}`
  return ''
}

const SPARSE_NOTE = "Built from the page's item list only, in no order. A Checklist on the wiki page turns this into steps."

/** The handed-down graph, or one built from the section's own props. */
function useOwnGraph(p: QuestStepsSectionProps): QuestGraph {
  const { graph, quest, data, progress, evidence, pageState } = p
  const rawOpen = pageState.open
  return useMemo(
    () =>
      graph ??
      buildQuestGraph({
        quests: [quest],
        catalog: (page) => data.byPage.get(page),
        details: data.details,
        items: data.items,
        npcs: data.npcs,
        open: readQuestGraphState({ open: rawOpen }).open,
        progress,
        evidence,
        options: { countKey: itemCountKey }
      }),
    [graph, quest, data, progress, evidence, rawOpen]
  )
}

export function QuestStepsSection(p: QuestStepsSectionProps): JSX.Element {
  const graph = useOwnGraph(p)
  const colors = useQuestColors()
  const { quest, data, progress, setTick } = p
  const usedBy = useMemo(() => questUsedBy(quest, data.items, data.quests), [quest, data])
  const oldSteps = useMemo(() => questOldSteps(progress, graph, [quest.page]), [progress, graph, quest])
  const needed = useMemo(() => questItemsNeeded(graph, [], data.items), [graph, data])
  const mentioned = useMemo(() => questAlsoMentioned(p.detail?.mentioned, needed), [p.detail, needed])
  return (
    <>
      <QuestWhatToDo
        title="What to do"
        graph={graph}
        data={data}
        usedBy={usedBy}
        provenance={graph.sparse ? '' : fromText(p.detail?.stepsFrom, p.detail?.pageRev)}
        {...(graph.sparse ? { sparseNote: SPARSE_NOTE } : {})}
        pageState={p.pageState}
        onPageState={p.onPageState}
        onOpenNode={p.onOpenNode}
        onOpenQuest={p.onOpenQuest}
        oldSteps={oldSteps}
        onClearOld={(key) => setTick([key], null)}
      />
      <QuestStillToGet rows={needed} data={data} colors={colors} onOpenItem={p.onOpenItem} title="Items needed" empty="The page names no items for this quest." testId="quest-items-needed" />
      <QuestAlsoMentioned names={mentioned} data={data} onOpenItem={p.onOpenItem} />
    </>
  )
}
