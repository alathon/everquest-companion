// quests/QuestStepsSection.tsx — "What to do" on a quest page: the quest's step graph (built once in
// QuestsView and handed down, so the node panel reads the same nodes), where its steps came from, the
// quests that need its reward, and the ticks a page edit left behind. The section itself is
// QuestWhatToDo, which the plan page shares.

import { type JSX, useMemo } from 'react'
import type { QuestEntry } from '@shared/types'
import type { QuestDetail, QuestEvidence, QuestProgressState } from '@shared/quests/types'
import { questStepsProvenance } from '@shared/quests/questPageView'
import { wikiPageUrl } from '@shared/wiki'
import { buildQuestGraph } from '@shared/quests/questGraph'
import { questCountKey } from '@shared/quests/questEvidence'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questOldSteps, readQuestGraphState } from '@shared/quests/questGraphView'
import { questAlsoMentioned, questItemsNeeded } from '@shared/quests/questPlan'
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
  /** the quest's Wiki guide in the side panel (secondary: a quiet link in the header, owner 2026-12-05) */
  onOpenGuide?: (page: string) => void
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

const SPARSE_NOTE = "Built from the page's item list only, in no order. A Checklist on the wiki page turns this into steps."

/** The sparse note; when the page states no hand-ins the item list may hold items it only mentions. */
function sparseNoteFor(detail: QuestDetail | undefined): string {
  if (detail?.handIns !== undefined && detail.handIns.length > 0) return SPARSE_NOTE
  return "Built from the items the page names (it does not say which are handed in), in no order. A Checklist on the wiki page turns this into steps."
}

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
        options: { countKey: questCountKey }
      }),
    [graph, quest, data, progress, evidence, rawOpen]
  )
}

export function QuestStepsSection(p: QuestStepsSectionProps): JSX.Element {
  const graph = useOwnGraph(p)
  const colors = useQuestColors()
  const { quest, data, progress, setTick } = p
  const quests = useMemo(() => [quest], [quest])
  const oldSteps = useMemo(() => questOldSteps(progress, graph, [quest.page]), [progress, graph, quest])
  const needed = useMemo(() => questItemsNeeded(graph, [], data.items), [graph, data])
  const mentioned = useMemo(() => questAlsoMentioned(p.detail?.mentioned, needed), [p.detail, needed])
  const prov = questStepsProvenance(p.detail)
  const wiki = wikiPageUrl(quest.page)
  return (
    <>
      <QuestWhatToDo
        title="What to do"
        graph={graph}
        data={data}
        quests={quests}
        caution={graph.sparse ? '' : prov.caution}
        {...(wiki === undefined ? {} : { wikiLink: wiki })}
        {...(prov.partialNote === undefined ? {} : { warnNote: prov.partialNote })}
        {...(graph.sparse ? { sparseNote: sparseNoteFor(p.detail) } : {})}
        pageState={p.pageState}
        onPageState={p.onPageState}
        onOpenNode={p.onOpenNode}
        onOpenQuest={p.onOpenQuest}
        oldSteps={oldSteps}
        onClearOld={(key) => setTick([key], null)}
        {...(p.onOpenGuide === undefined ? {} : { onOpenGuide: () => p.onOpenGuide?.(quest.page) })}
      />
      <QuestStillToGet rows={needed} data={data} colors={colors} onOpenItem={p.onOpenItem} title="Items needed" empty="The page names no items for this quest." testId="quest-items-needed" />
      <QuestAlsoMentioned names={mentioned} data={data} onOpenItem={p.onOpenItem} />
    </>
  )
}
