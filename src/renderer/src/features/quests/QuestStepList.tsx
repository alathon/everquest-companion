// quests/QuestStepList.tsx — the list view (the mockup's `renderTree`): the graph as an indented tree
// from the reward down, a node met again said once as "(shown above)"; with Group by zone on, the
// travel plan instead: zone headers ("N to do of M", the zone's level band), each step's verb line.
// Every row but a "(shown above)" repeat leads with its Done box (plan D22).

import { type JSX, type ReactNode, memo } from 'react'
import { Box } from '@mui/material'
import type { QuestGraph, QuestGraphNode } from '@shared/quests/questGraphTypes'
import { questTree, type QuestTreeItem } from '@shared/quests/questGraphView'
import { questZoneGroups, type QuestZoneGroup } from '@shared/quests/questPlan'
import type { QuestColors } from './questColors'
import { QUEST_DONE_BOX, QuestDoneCheck } from './QuestDoneCheck'
import { zoneTint } from './QuestGraphBubbles'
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

const ROW = { display: 'flex', gap: 0.75, alignItems: 'baseline', bgcolor: 'transparent', border: 0, py: '2px', px: 0, m: 0, cursor: 'pointer', color: 'text.primary', textAlign: 'left', font: 'inherit', '&:hover .ql-t': { textDecoration: 'underline' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } } as const

/** The state mark after the Done box: ready a gold dot, held / met a green tick (the box says done). */
function StateIcon({ n, c }: { n: QuestGraphNode; c: QuestColors }): JSX.Element {
  const [mark, color] = n.state === 'ready' ? ['●', c.gold] : n.state === 'held' || n.state === 'met' ? ['✓', c.green] : ['', 'text.secondary']
  return (
    <Box component="span" aria-hidden title={mark === '' ? undefined : n.state} sx={{ width: 14, flex: 'none', textAlign: 'center', color }}>
      {mark}
    </Box>
  )
}

/** A row: the Done box beside the row's button (never inside it), so a tick does not open the panel. */
function Row({ n, c, pl, children, onNode }: { n: QuestGraphNode; c: QuestColors; pl: number | string; children: ReactNode; onNode: (key: string) => void }): JSX.Element {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, pl }}>
      <Box sx={{ width: QUEST_DONE_BOX, flex: 'none', display: 'flex' }}>
        <QuestDoneCheck node={n} color={c.green} />
      </Box>
      <Box component="button" type="button" onClick={() => onNode(n.key)} data-testid="quest-list-row" data-key={n.key} data-state={n.state} sx={ROW}>
        {children}
      </Box>
    </Box>
  )
}

function TreeItem({ item, p }: { item: QuestTreeItem; p: QuestStepListProps }): JSX.Element | null {
  const n = p.graph.byKey.get(item.key)
  if (n === undefined) return null
  const sub = [n.lines[0], n.lines[2]].filter((s) => s !== '').join(' · ')
  return (
    <Box component="li" sx={{ my: 0.5 }}>
      {item.repeat ? (
        <Box component="button" type="button" onClick={() => p.onNode(n.key)} data-testid="quest-list-row" data-key={n.key} data-state={n.state} sx={{ ...ROW, pl: `${String(item.level * 14 + QUEST_DONE_BOX + 6)}px` }}>
          <Box component="span" aria-hidden sx={{ width: 16, flex: 'none', textAlign: 'center', color: 'text.secondary' }}>↑</Box>
          <Box component="span" sx={{ color: 'text.secondary' }}>{n.lines[1]} (shown above)</Box>
        </Box>
      ) : (
        <Row n={n} c={p.colors} pl={`${String(item.level * 14)}px`} onNode={p.onNode}>
          <StateIcon n={n} c={p.colors} />
          <span>
            <b className="ql-t">{n.lines[1]}</b> <Box component="span" sx={{ color: 'text.secondary', fontSize: 12 }}>{sub}</Box>
            <PlanDotRow qs={n.qs} plan={p.plan} colors={p.colors} />
          </span>
        </Row>
      )}
      {item.kids.length > 0 && <TreeList items={item.kids} p={p} />}
    </Box>
  )
}

/** Rows indent by their own level (an only child stays level with its parent, at most six steps in). */
function TreeList({ items, p }: { items: readonly QuestTreeItem[]; p: QuestStepListProps }): JSX.Element {
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {items.map((it, i) => (
        <TreeItem key={`${it.key}:${String(i)}`} item={it} p={p} />
      ))}
    </Box>
  )
}

function ZoneGroup({ group, p }: { group: QuestZoneGroup; p: QuestStepListProps }): JSX.Element {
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
          <Row key={key} n={n} c={c} pl={1.5} onNode={p.onNode}>
            <StateIcon n={n} c={c} />
            <span>
              <span className="ql-t">{n.verb}</span>
              <PlanDotRow qs={n.qs} plan={p.plan} colors={c} />
            </span>
          </Row>
        )
      })}
    </Box>
  )
}

export const QuestStepList = memo(function QuestStepList(p: QuestStepListProps): JSX.Element {
  return (
    <Box data-testid="quest-list" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.5, fontSize: 14 }}>
      {p.grouped
        ? questZoneGroups(p.graph).map((g) => <ZoneGroup key={g.zone ?? ''} group={g} p={p} />)
        : <TreeList items={questTree(p.graph)} p={p} />}
    </Box>
  )
})
