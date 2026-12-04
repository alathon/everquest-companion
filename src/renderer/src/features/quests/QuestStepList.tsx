// quests/QuestStepList.tsx — the list view (the mockup's `renderTree`): the graph as an indented tree
// from the reward down, a node met again said once as "(shown above)"; with Group by zone on, the
// travel plan instead: zone headers ("N to do of M", the zone's level band), each step's verb line.
// Every row but a "(shown above)" repeat leads with its Done box (plan D22) and ends with the step's
// faction and danger marks in words (plan D20); a step that lowers a faction or carries a danger also
// wears a stripe down its left (solid: lowers, dashed: danger).

import { type JSX, type ReactNode, memo } from 'react'
import { Box } from '@mui/material'
import type { QuestGraph, QuestGraphNode } from '@shared/quests/questGraphTypes'
import { questTree, type QuestTreeItem } from '@shared/quests/questGraphView'
import { questNodeItems } from '@shared/quests/questItemCard'
import { questZoneGroups, type QuestZoneGroup } from '@shared/quests/questPlan'
import { questInHand } from '@shared/quests/questTakes'
import { QUEST_DIM_TEXT, questNodeFinished, type QuestMarkColors } from '@shared/quests/questLegend'
import { caredHurts, NO_MARKS, noteWords, type QuestNodeMarks } from '@shared/quests/questMarks'
import type { QuestColors } from './questColors'
import { QUEST_DONE_BOX, QuestDoneCheck } from './QuestDoneCheck'
import { QuestItemText } from './QuestItemText'
import { zoneTint } from './QuestGraphBubbles'
import { useQuestMarkColors } from './questMarkColors'
import { useGraphMarks } from './questMarksUi'
import { QuestRowMarks } from './QuestNodeMarks'
import { zoneBandFor } from './questPlaces'
import { PlanDotRow } from './QuestStepsParts'
import { bandText } from './questUi'

export interface QuestStepListProps {
  graph: QuestGraph
  grouped: boolean
  plan: readonly string[] | undefined
  colors: QuestColors
  onNode: (key: string) => void
}

/** The list's props plus the marks every row reads. */
interface ListCtx extends QuestStepListProps {
  marks: ReadonlyMap<string, QuestNodeMarks>
  m: QuestMarkColors
}

const ROW = { display: 'flex', gap: 0.75, alignItems: 'baseline', bgcolor: 'transparent', border: 0, py: '2px', px: 0, m: 0, cursor: 'pointer', color: 'text.primary', textAlign: 'left', font: 'inherit', '&:hover .ql-t': { textDecoration: 'underline' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } } as const

/** The state mark after the Done box: ready a gold dot, held / met a green tick (the box says done). */
function StateIcon({ n, m }: { n: QuestGraphNode; m: QuestMarkColors }): JSX.Element {
  const [mark, color] = n.state === 'ready' ? ['●', m.ready] : n.state === 'held' || n.state === 'met' ? ['✓', m.held] : ['', 'text.secondary']
  return (
    <Box component="span" aria-hidden title={mark === '' ? undefined : n.state} sx={{ width: 14, flex: 'none', textAlign: 'center', color }}>
      {mark}
    </Box>
  )
}

/** A finished row's text steps back, as a finished node's does (its state mark, box and marks do not). */
const DIM_ROW = { '& .ql-t': { color: QUEST_DIM_TEXT.title }, '& .ql-s': { color: QUEST_DIM_TEXT.sub } } as const

/** A row: the Done box beside the row's button (never inside it), so a tick does not open the panel. */
function Row({ n, p, pl, children }: { n: QuestGraphNode; p: ListCtx; pl: number | string; children: ReactNode }): JSX.Element {
  const marks = p.marks.get(n.key) ?? NO_MARKS
  const stripe = marks.danger !== undefined ? `3px dashed ${p.m.danger}` : caredHurts(marks).length > 0 ? `3px solid ${p.m.hurts}` : undefined
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, pl }}>
      <Box sx={{ width: QUEST_DONE_BOX, flex: 'none', display: 'flex' }}>
        <QuestDoneCheck node={n} color={p.m.done} />
      </Box>
      <Box component="button" type="button" onClick={() => p.onNode(n.key)} title={marks.note === undefined ? undefined : noteWords(marks.note)} data-testid="quest-list-row" data-key={n.key} data-state={n.state} sx={{ ...ROW, ...(stripe === undefined ? {} : { borderLeft: stripe, pl: 0.75 }), ...(questNodeFinished(n.state) ? DIM_ROW : {}) }}>
        {children}
        <QuestRowMarks marks={marks} colors={p.m} />
      </Box>
    </Box>
  )
}

function TreeItem({ item, p }: { item: QuestTreeItem; p: ListCtx }): JSX.Element | null {
  const n = p.graph.byKey.get(item.key)
  if (n === undefined) return null
  const sub = [n.lines[0], n.lines[2], questInHand(n)].filter((s) => s !== '').join(' · ')
  return (
    <Box component="li" sx={{ my: 0.5 }}>
      {item.repeat ? (
        <Box component="button" type="button" onClick={() => p.onNode(n.key)} data-testid="quest-list-row" data-key={n.key} data-state={n.state} sx={{ ...ROW, pl: `${String(item.level * 14 + QUEST_DONE_BOX + 6)}px` }}>
          <Box component="span" aria-hidden sx={{ width: 16, flex: 'none', textAlign: 'center', color: 'text.secondary' }}>↑</Box>
          <Box component="span" sx={{ color: 'text.secondary' }}>{n.lines[1]} (shown above)</Box>
        </Box>
      ) : (
        <Row n={n} p={p} pl={`${String(item.level * 14)}px`}>
          <StateIcon n={n} m={p.m} />
          <span>
            <b className="ql-t">
              <QuestItemText text={n.lines[1]} items={questNodeItems(n)} />
            </b>{' '}
            <Box component="span" className="ql-s" sx={{ color: 'text.secondary', fontSize: 12 }}>{sub}</Box>
            <PlanDotRow qs={n.qs} plan={p.plan} colors={p.colors} />
          </span>
        </Row>
      )}
      {item.kids.length > 0 && <TreeList items={item.kids} p={p} />}
    </Box>
  )
}

/** Rows indent by their own level (an only child stays level with its parent, at most six steps in). */
function TreeList({ items, p }: { items: readonly QuestTreeItem[]; p: ListCtx }): JSX.Element {
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {items.map((it, i) => (
        <TreeItem key={`${it.key}:${String(i)}`} item={it} p={p} />
      ))}
    </Box>
  )
}

/** "· 1 of 3 in hand" after a travel-plan row's verb, on a step that takes several things. */
function InHand({ n }: { n: QuestGraphNode }): JSX.Element | null {
  const words = questInHand(n)
  if (words === '') return null
  return (
    <Box component="span" className="ql-s" data-testid="quest-list-in-hand" sx={{ color: 'text.secondary', fontSize: 12 }}>
      {` · ${words}`}
    </Box>
  )
}

function ZoneGroup({ group, p }: { group: QuestZoneGroup; p: ListCtx }): JSX.Element {
  const c = p.colors
  const band = bandText(zoneBandFor(group.zone))
  return (
    <Box sx={{ mb: 1.5 }} data-testid="quest-zone-group" data-zone={group.zone ?? ''}>
      <Box sx={{ borderLeft: 3, borderColor: group.zone === undefined ? c.noZone : zoneTint(c, group.zone), px: 1, py: '2px', mb: 0.5 }}>
        <b>{group.zone ?? 'No fixed zone'}</b>{' '}
        <Box component="span" sx={{ color: 'text.secondary', fontSize: 12 }}>
          {group.open} to do of {group.total}
          {band !== '' && ` · ${band}`}
        </Box>
      </Box>
      {group.keys.map((key) => {
        const n = p.graph.byKey.get(key)
        if (n === undefined) return null
        return (
          <Row key={key} n={n} p={p} pl={1.5}>
            <StateIcon n={n} m={p.m} />
            <span>
              <span className="ql-t">
                <QuestItemText text={n.verb} items={questNodeItems(n)} />
              </span>
              <InHand n={n} />
              <PlanDotRow qs={n.qs} plan={p.plan} colors={c} />
            </span>
          </Row>
        )
      })}
    </Box>
  )
}

export const QuestStepList = memo(function QuestStepList(props: QuestStepListProps): JSX.Element {
  const marks = useGraphMarks(props.graph)
  const m = useQuestMarkColors()
  const p: ListCtx = { ...props, marks, m }
  return (
    <Box data-testid="quest-list" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.5, fontSize: 14 }}>
      {p.grouped
        ? questZoneGroups(p.graph).map((g) => <ZoneGroup key={g.zone ?? ''} group={g} p={p} />)
        : <TreeList items={questTree(p.graph)} p={p} />}
    </Box>
  )
})
