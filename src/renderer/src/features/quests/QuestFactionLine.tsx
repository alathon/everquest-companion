// quests/QuestFactionLine.tsx — one line summing what a quest or a plan does to faction (plan D20:
// "This plan lowers these factions: X, Y. Needs: Z Warmly (you: Amiable)"), and, per quest, the hits its page states
// but ties to no step ("At some step of this quest"). Said only when the data has any. Each lowered
// faction is its ignore toggle (plan D32); ignored ones leave the sum and are listed apart, dimmed,
// so a click can care again.
//
// FOLDED ON THE PLAN PAGE (owner, relayed 2026-12-02, on the Plan page with three quests: "there is a
// BARRAGE of information here, can we clean this up somehow?"): the same text behind a remembered fold
// ("Factions · Lowers 22 · Needs 6, 3 not met", questFactionFold), with every need the player does not
// meet drawn by name under the line while it is folded (owner: needs and hits "VERY obvious"). The
// quest page keeps the open line.

import { type JSX, useMemo } from 'react'
import { Box } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questFactionSummary, unpinnedWords, type QuestFactionSummary, type QuestNeedMark } from '@shared/quests/questMarks'
import { questFactionFold, questNeedText } from '@shared/quests/questPlanFold'
import type { QuestDetailIndex } from '@shared/quests/types'
import { FactionCareButton, useIgnoredFactions, type IgnoredFactions } from './QuestFactionCare'
import { QuestFoldCard } from './QuestFoldCard'
import type { QuestMarkColors } from '@shared/quests/questLegend'
import { useQuestMarkColors } from './questMarkColors'
import { QuestMarkIcon } from './QuestMarkIcons'
import { useQuestStepView } from './questStepContext'

export interface QuestFactionLineProps {
  graph: QuestGraph
  quests: readonly QuestEntry[]
  details: QuestDetailIndex
  /** "This plan" or "This quest" */
  who: string
  /** behind a remembered fold (the Plan page) */
  fold?: boolean
}

function Names({ names, care }: { names: readonly string[]; care: IgnoredFactions }): JSX.Element {
  return (
    <>
      {names.map((f, i) => (
        <span key={f}>
          {i > 0 && ', '}
          <FactionCareButton faction={f} care={care} />
        </span>
      ))}
    </>
  )
}

function FullLine({ s, quests, who, care, m, inFold }: { s: QuestFactionSummary; quests: readonly QuestEntry[]; who: string; care: IgnoredFactions; m: QuestMarkColors; inFold: boolean }): JSX.Element {
  const needs = s.needs.map(questNeedText).join(', ')
  const one = quests.length === 1
  return (
    <Box data-testid="quest-faction-line" sx={{ fontSize: 13, my: inFold ? 0 : 1, display: 'grid', gap: 0.25 }}>
      {/* the mark sits inline at the start of the text: as a flex item beside a long line it was left alone on a line of its own */}
      <Box>
        {s.lowers.length > 0 && (
          <Box component="span" sx={{ display: 'inline-block', mr: 0.75 }}>
            <QuestMarkIcon kind="hurts" color={m.hurts} size={12} />
          </Box>
        )}
        <span data-testid="quest-faction-sum">
          {s.lowers.length > 0 && (
            <>
              {who} lowers these factions: <Names names={s.lowers} care={care} />.{' '}
            </>
          )}
          {needs !== '' && `Needs: ${needs}.`}
          {s.ignoredLowers.length > 0 && (
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {' '}
              Ignored: <Names names={s.ignoredLowers} care={care} />.
            </Box>
          )}
        </span>
      </Box>
      {s.unpinned.map((u) => (
        <Box key={u.page} data-testid="quest-unpinned" sx={{ color: 'text.secondary' }}>
          At some step of {one ? 'this quest' : (quests.find((q) => q.page === u.page)?.name ?? u.page)} (the page does not say which): {unpinnedWords(u.hits, care.ignored)}.
        </Box>
      ))}
    </Box>
  )
}

/** The needs the player does not meet, by name, under the folded line. */
function UnmetLine({ unmet, m }: { unmet: readonly QuestNeedMark[]; m: QuestMarkColors }): JSX.Element | null {
  if (unmet.length === 0) return null
  return (
    <Box sx={{ fontSize: 13, color: m.needs, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 6px' }}>
      <QuestMarkIcon kind="needs" need="unmet" color={m.needs} size={13} />
      <span>Not met:</span>
      {unmet.map((n, i) => (
        <Box component="span" key={`${n.faction ?? ''}|${n.standing}`} data-testid="quest-faction-unmet" sx={{ whiteSpace: 'nowrap' }}>
          {questNeedText(n)}
          {i < unmet.length - 1 && ','}
        </Box>
      ))}
    </Box>
  )
}

export function QuestFactionLine({ graph, quests, details, who, fold = false }: QuestFactionLineProps): JSX.Element | null {
  const standings = useQuestStepView().evidence.standings
  const m = useQuestMarkColors()
  const care = useIgnoredFactions()
  const s = useMemo(() => questFactionSummary({ g: graph, quests, details, standings, who, ignored: care.ignored }), [graph, quests, details, standings, who, care.ignored])
  if (s.lowers.length + s.ignoredLowers.length + s.needs.length + s.unpinned.length === 0) return null
  const full = <FullLine s={s} quests={quests} who={who} care={care} m={m} inFold={fold} />
  if (!fold) return full
  const f = questFactionFold(s)
  const summary = (
    <>
      {f.lowers > 0 && <QuestMarkIcon kind="hurts" color={m.hurts} size={12} />}
      {f.text}
    </>
  )
  return (
    <Box sx={{ my: 0.75 }}>
      <QuestFoldCard panel="planFactions" title="Factions" summary={summary} dense folded={<UnmetLine unmet={f.unmet} m={m} />} testId="quest-faction-fold" data={{ unmet: String(f.unmet.length), lowers: String(f.lowers) }}>
        {full}
      </QuestFoldCard>
    </Box>
  )
}
