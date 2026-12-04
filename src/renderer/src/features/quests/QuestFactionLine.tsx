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
//
// CALMER (owner, 2026-12-03, on the open fold: "lots of noise here. Needs should be on a new bullet point
// or line, and don't show things we need that we already meet"): the Plan page's fold lists the needs
// first, one per line, only the unmet ones (an unknown standing says so), with the quest and step that
// need each; a met need is counted in the header, never listed. The lowered factions are a short wrapped
// list with "Show all N"; the "At some step" lines are their own list under one label. Every count and
// word is questPlanFold.ts.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questFactionSummary, unpinnedWords, type QuestFactionSummary } from '@shared/quests/questMarks'
import { QUEST_UNPINNED_LABEL, questFactionFold, questLowersShown, questNeedText, type QuestFactionFold, type QuestPlanNeed } from '@shared/quests/questPlanFold'
import type { QuestDetailIndex } from '@shared/quests/types'
import { QUEST_FACTION_NOTE } from '@shared/quests/questFactionCon'
import { FactionCareButton, useIgnoredFactions, type IgnoredFactions } from './QuestFactionCare'
import { QuestFactionName } from './QuestFactCards'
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

function FullLine({ s, quests, who, care, m }: { s: QuestFactionSummary; quests: readonly QuestEntry[]; who: string; care: IgnoredFactions; m: QuestMarkColors }): JSX.Element {
  const needs = s.needs.map(questNeedText).join(', ')
  const one = quests.length === 1
  return (
    <Box data-testid="quest-faction-line" sx={{ fontSize: 13, my: 1, display: 'grid', gap: 0.25 }}>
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

/** One need the plan does not meet, on its own line: the faction (the Factions tab's link), the standing, the player's, who needs it. */
function NeedRow({ n, m, standings }: { n: QuestPlanNeed; m: QuestMarkColors; standings: Readonly<Record<string, string>> }): JSX.Element {
  return (
    <Box component="li" data-testid="quest-faction-unmet" data-state={n.state} sx={{ display: 'flex', alignItems: 'baseline', gap: 0.75 }}>
      <Box component="span" sx={{ flexShrink: 0, alignSelf: 'center', display: 'inline-flex' }}>
        <QuestMarkIcon kind="needs" need={n.state} color={m.needs} size={13} />
      </Box>
      <span>
        <QuestFactionName name={n.faction} standings={standings} /> <b>{n.standing}</b>{' '}
        <Box component="span" sx={{ color: n.state === 'unmet' ? m.needs : 'text.secondary' }}>
          ({n.you})
        </Box>
        {n.where !== '' && (
          <Box component="span" sx={{ color: 'text.secondary' }}>
            {' '}
            {n.where}
          </Box>
        )}
      </span>
    </Box>
  )
}

/** The needs the player does not meet, one per line; shown folded and open (owner: needs "VERY obvious"). */
function NeedsList({ f, m, standings }: { f: QuestFactionFold; m: QuestMarkColors; standings: Readonly<Record<string, string>> }): JSX.Element | null {
  if (f.unmet.length === 0) return null
  return (
    <Box component="ul" data-testid="quest-faction-needs" sx={{ listStyle: 'none', p: 0, m: 0, fontSize: 13, display: 'grid', gap: 0.25 }}>
      {f.unmet.map((n) => (
        <NeedRow key={`${n.faction}|${n.standing}`} n={n} m={m} standings={standings} />
      ))}
    </Box>
  )
}

const LABEL = { fontWeight: 600, color: 'text.secondary', fontSize: 12 } as const

/** The lowered factions, a short wrapped list (each its ignore toggle), the rest behind "Show all N". */
function LowersList({ s, care, m }: { s: QuestFactionSummary; care: IgnoredFactions; m: QuestMarkColors }): JSX.Element | null {
  const [all, setAll] = useState(false)
  if (s.lowers.length === 0 && s.ignoredLowers.length === 0) return null
  const shown = questLowersShown(s.lowers, all)
  return (
    <Box data-testid="quest-faction-lowers" data-count={String(s.lowers.length)} sx={{ fontSize: 13 }}>
      {s.lowers.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 12px' }}>
          <Box component="span" sx={{ ...LABEL, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <QuestMarkIcon kind="hurts" color={m.hurts} size={12} />
            {shown.label}:
          </Box>
          {shown.names.map((f) => (
            <Box component="span" key={f} sx={{ whiteSpace: 'nowrap' }}>
              <FactionCareButton faction={f} care={care} />
            </Box>
          ))}
          {shown.toggle !== '' && (
            <Button size="small" data-testid="quest-faction-lowers-all" onClick={() => setAll(!all)} sx={{ minWidth: 0, py: 0, px: 0.5, fontSize: 12, textTransform: 'none' }}>
              {shown.toggle}
            </Button>
          )}
        </Box>
      )}
      {s.ignoredLowers.length > 0 && (
        <Box sx={{ color: 'text.secondary', mt: 0.25 }}>
          Ignored: <Names names={s.ignoredLowers} care={care} />
        </Box>
      )}
    </Box>
  )
}

/** The hits a quest's page states but ties to no step, one quest per line under one label. */
function UnpinnedList({ s, quests, care }: { s: QuestFactionSummary; quests: readonly QuestEntry[]; care: IgnoredFactions }): JSX.Element | null {
  if (s.unpinned.length === 0) return null
  return (
    <Box data-testid="quest-faction-unpinned" sx={{ fontSize: 13 }}>
      <Box sx={LABEL}>{QUEST_UNPINNED_LABEL}</Box>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, color: 'text.secondary' }}>
        {s.unpinned.map((u) => (
          <Box component="li" key={u.page} data-testid="quest-unpinned">
            {quests.find((q) => q.page === u.page)?.name ?? u.page}: {unpinnedWords(u.hits, care.ignored)}.
          </Box>
        ))}
      </Box>
    </Box>
  )
}

/** The Plan page's opened fold: needs first (or that every one is met), then what it lowers, then the unpinned hits. */
function PlanBody({ s, f, quests, care, m, standings }: { s: QuestFactionSummary; f: QuestFactionFold; quests: readonly QuestEntry[]; care: IgnoredFactions; m: QuestMarkColors; standings: Readonly<Record<string, string>> }): JSX.Element {
  return (
    <Box data-testid="quest-faction-line" sx={{ display: 'grid', gap: 0.75 }}>
      <NeedsList f={f} m={m} standings={standings} />
      {f.allMet !== '' && (
        <Box data-testid="quest-faction-allmet" sx={{ fontSize: 13, color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <QuestMarkIcon kind="needs" need="met" color={m.needs} size={13} />
          {f.allMet}
        </Box>
      )}
      {f.needs > 0 && (
        <Box data-testid="quest-faction-note" sx={{ fontSize: 12, color: 'text.secondary' }}>
          ⓘ {QUEST_FACTION_NOTE}
        </Box>
      )}
      <LowersList s={s} care={care} m={m} />
      <UnpinnedList s={s} quests={quests} care={care} />
    </Box>
  )
}

export function QuestFactionLine({ graph, quests, details, who, fold = false }: QuestFactionLineProps): JSX.Element | null {
  const standings = useQuestStepView().evidence.standings
  const m = useQuestMarkColors()
  const care = useIgnoredFactions()
  const s = useMemo(() => questFactionSummary({ g: graph, quests, details, standings, who, ignored: care.ignored }), [graph, quests, details, standings, who, care.ignored])
  const f = useMemo(() => questFactionFold(s, graph, (p) => quests.find((q) => q.page === p)?.name ?? p), [s, graph, quests])
  if (s.lowers.length + s.ignoredLowers.length + s.needs.length + s.unpinned.length === 0) return null
  if (!fold) return <FullLine s={s} quests={quests} who={who} care={care} m={m} />
  const summary = (
    <>
      {f.unmet.length > 0 && <QuestMarkIcon kind="needs" need="unmet" color={m.needs} size={12} />}
      {f.text}
    </>
  )
  return (
    <Box sx={{ my: 0.75 }}>
      <QuestFoldCard panel="planFactions" title="Factions" summary={summary} dense folded={<NeedsList f={f} m={m} standings={standings} />} testId="quest-faction-fold" data={{ unmet: String(f.unmet.length), lowers: String(f.lowers), needs: String(f.needs) }}>
        <PlanBody s={s} f={f} quests={quests} care={care} m={m} standings={standings} />
      </QuestFoldCard>
    </Box>
  )
}
