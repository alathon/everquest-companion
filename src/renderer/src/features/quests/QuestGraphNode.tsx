// quests/QuestGraphNode.tsx — one step box on the graph (the mockup's `.nd`): three fixed lines (kind,
// name, place), the Done box top right with the state word left of it, plan dots bottom right. The
// node is a positioned holder: the button (opens the panel) and the Done box are siblings in it, so a
// tick never opens the panel and the box is its own control. Look by kind (a blue left accent
// for hand-in / kill / combine, dashed teal for a faction gate, a double gold border for a quest) and
// by state (done tinted green, held / met green border, ready a gold ring); the reward is tinted gold.

import { type JSX, memo } from 'react'
import { Box } from '@mui/material'
import type { QuestGraphNode, QuestNodeState } from '@shared/quests/questGraphTypes'
import type { QuestLayoutNode } from '@shared/quests/questLayout'
import { nodeMoreText, questNodeName, questNodeTitle, splitCount } from '@shared/quests/questGraphView'
import { questNodeHave } from '@shared/quests/questHeld'
import { planColor, type QuestColors } from './questColors'
import { QUEST_DONE_BOX, QuestDoneCheck } from './QuestDoneCheck'
import { questHeldWords } from './questHeldUi'
import { useQuestStepView } from './questStepContext'

const LINE = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const

/** The state word top right, left of the Done box (which says done itself). */
const BADGE: Record<QuestNodeState, string> = { done: '', held: 'held', met: 'met', ready: 'ready', todo: '' }

/** Room the Done box takes at the top right (its 14 px, the 6 px inset, a 4 px gap), and the badge word's. */
const CHECK_ROOM = 6 + QUEST_DONE_BOX + 4
const BADGE_ROOM = 34

const ACCENTED = new Set(['hand', 'kill', 'combine'])

/** Border, accent and fill by kind (the reward tinted gold). */
function kindLook(n: QuestGraphNode, c: QuestColors): Record<string, unknown> {
  const s: Record<string, unknown> = { borderColor: c.line, bgcolor: c.paper }
  if (ACCENTED.has(n.kind)) s.borderLeft = `3px solid ${c.blue}`
  if (n.kind === 'gate') Object.assign(s, { borderStyle: 'dashed', borderColor: c.teal })
  if (n.kind === 'coin') s.borderColor = c.amber
  if (n.kind === 'quest') Object.assign(s, { borderColor: c.gold, boxShadow: `inset 0 0 0 2px ${c.ground}, inset 0 0 0 3px ${c.gold}73` })
  if (n.depth === 0) Object.assign(s, { borderColor: c.gold, bgcolor: c.rootFill })
  return s
}

/** The state over the kind's look. */
function lookOf(n: QuestGraphNode, c: QuestColors): Record<string, unknown> {
  const s = kindLook(n, c)
  if (n.state === 'done') Object.assign(s, { bgcolor: c.doneFill, borderColor: `${c.green}b3`, '& .qn-b': { color: c.doneText } })
  if (n.state === 'held' || n.state === 'met') s.borderColor = c.green
  if (n.state === 'ready') s.boxShadow = `0 0 0 2px ${c.gold}b3`
  return s
}

export interface QuestGraphNodeProps {
  node: QuestGraphNode
  box: QuestLayoutNode
  colors: QuestColors
  /** plan colour slots of the plan quests this step serves */
  dots: readonly number[]
  plan: readonly string[] | undefined
  onClick: (key: string) => void
}

function Dots({ dots, plan, colors }: { dots: readonly number[]; plan: readonly string[] | undefined; colors: QuestColors }): JSX.Element | null {
  if (dots.length === 0) return null
  return (
    <Box component="span" aria-hidden sx={{ position: 'absolute', right: 7, bottom: 9, display: 'flex', gap: '3px' }}>
      {dots.map((i) => (
        <Box component="i" key={i} title={plan?.[i]} sx={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', bgcolor: planColor(colors, i) }} />
      ))}
    </Box>
  )
}

export const QuestGraphNodeBox = memo(function QuestGraphNodeBox({ node: n, box, colors: c, dots, plan, onClick }: QuestGraphNodeProps): JSX.Element {
  const [name, need] = splitCount(n.lines[1])
  const ev = useQuestStepView().evidence
  const have = questNodeHave(n)
  const count = have !== '' ? have : need
  const held = have !== '' && n.item !== undefined ? questHeldWords(n.item, n.have, ev).caption : ''
  const more = nodeMoreText(n.more)
  const place = [n.lines[2], more].filter((s) => s !== '').join(' · ')
  const badgeColor = n.state === 'ready' ? c.gold : c.green
  const badge = BADGE[n.state]
  return (
    <Box data-testid="quest-node-box" data-key={n.key} sx={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h }}>
      <Box
        component="button"
        type="button"
        onClick={() => onClick(n.key)}
        aria-label={questNodeName(n)}
        title={held === '' ? questNodeTitle(n) : `${questNodeTitle(n)}
Have ${have}: ${held}`}
        data-testid="quest-node"
        data-key={n.key}
        data-kind={n.kind}
        data-state={n.state}
        data-zone={n.zone}
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          border: '1px solid',
          borderRadius: '7px',
          px: 1,
          py: '5px',
          m: 0,
          cursor: 'pointer',
          textAlign: 'left',
          overflow: 'hidden',
          font: 'inherit',
          color: 'text.primary',
          '&:hover': { filter: 'brightness(1.12)' },
          '&:focus-visible': { outline: `2px solid ${c.gold}`, outlineOffset: '1px' },
          ...lookOf(n, c)
        }}
      >
        <Box sx={{ ...LINE, fontSize: 11, lineHeight: '16px', height: 16, pr: badge === '' ? `${String(CHECK_ROOM)}px` : `${String(CHECK_ROOM + BADGE_ROOM)}px`, color: 'text.secondary' }}>{n.lines[0]}</Box>
        <Box className="qn-b" sx={{ display: 'flex', alignItems: 'baseline', fontSize: 13, lineHeight: '19px', height: 19, fontWeight: 600 }}>
          <Box component="span" sx={{ ...LINE, minWidth: 0 }}>{name}</Box>
          {count !== '' && <Box component="span" data-testid={have === '' ? undefined : 'quest-node-have'} sx={{ flex: 'none', color: c.gold, fontSize: 11, ml: 0.5 }}>{count}</Box>}
        </Box>
        <Box sx={{ ...LINE, fontSize: 11, lineHeight: '16px', height: 16, color: 'text.secondary', pr: dots.length > 0 ? '38px' : 0 }}>{place}</Box>
        {badge !== '' && (
          <Box component="span" aria-hidden sx={{ position: 'absolute', right: CHECK_ROOM, top: 4, fontSize: 11, lineHeight: '16px', color: badgeColor }}>
            {badge}
          </Box>
        )}
        <Dots dots={dots} plan={plan} colors={c} />
      </Box>
      <QuestDoneCheck node={n} color={c.green} sx={{ position: 'absolute', right: 6, top: 6 }} />
    </Box>
  )
})
