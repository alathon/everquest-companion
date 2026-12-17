// quests/QuestWayLines.tsx - a step whose item the page offers another way to (shared/quests/questOtherWays.ts, owner
// 2026-12-16: "we just wasted time questing for the robe of the lost circle, only to find out, it's optional and we could
// have just killed some dude for it"): how many steps this one replaces, what the other way is, and the press that shows
// it. The same words on the graph's box, beside the List's row and in the step's panel; a pick is a tick of its own, so it
// is kept per character and the overlay follows it.

import type { JSX, MouseEvent } from 'react'
import { Box, Button, Link } from '@mui/material'
import type { QuestGraph, QuestGraphNode } from '@shared/quests/questGraphTypes'
import { questOptionalWords, questTakeWay, questWayLines, questWayNotes, type QuestWayLine } from '@shared/quests/questOtherWays'
import { WAY_LINE } from '@shared/quests/questLayout'
import { useQuestStepView } from './questStepContext'

type WayNode = Pick<QuestGraphNode, 'key' | 'ways' | 'optionalFor' | 'state'>

const LINE = { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const

/** The hover's words: a cut line in full, and what a press does. */
function titleOf(n: WayNode, l: QuestWayLine): string {
  if (l.kind === 'optional' && n.optionalFor !== undefined) return questOptionalWords(n.optionalFor)
  if (l.other === undefined) return l.text
  return `${l.text}${l.other.loss === undefined ? '' : `: ${l.other.loss}`}. Click to show that way; this one then waits on its box`
}

/** One way's press. */
function Take({ n, l }: { n: WayNode; l: QuestWayLine }): JSX.Element {
  const { setTick, loading } = useQuestStepView()
  const take = (e: MouseEvent): void => {
    e.stopPropagation()
    if (l.other !== undefined) questTakeWay(l.other, setTick)
  }
  return (
    <Link component="button" type="button" color="secondary" disabled={loading} onClick={take} title={titleOf(n, l)} data-testid="quest-way-other" data-way={l.other?.key} sx={{ ...LINE, maxWidth: '100%', font: 'inherit', textAlign: 'left', verticalAlign: 'baseline' }}>
      {l.text}
    </Link>
  )
}

const COLOR = { optional: 'warning.main', replaces: 'text.primary', loss: 'warning.main', other: undefined, more: 'secondary.main' } as const

function Line({ n, l }: { n: WayNode; l: QuestWayLine }): JSX.Element {
  if (l.kind === 'other') return <Take n={n} l={l} />
  return (
    <Box component="span" data-testid={`quest-way-${l.kind}`} title={titleOf(n, l)} sx={{ ...LINE, color: COLOR[l.kind] }}>
      {l.text}
    </Box>
  )
}

/** Under a graph box's three lines, a line each (questLayout.ts makes the box taller by as much). A press anywhere but on a
 *  way is the box's own: it opens the panel, where "or 3 others" has each of them. */
export function QuestWayBoxLines({ n }: { n: WayNode }): JSX.Element | null {
  const lines = questWayLines(n, true)
  if (lines.length === 0) return null
  return (
    <Box data-testid="quest-way-lines" sx={{ position: 'absolute', left: 8, right: 8, bottom: 5, fontSize: 11, lineHeight: `${String(WAY_LINE)}px`, pointerEvents: 'none', '& button': { pointerEvents: 'auto' } }}>
      {lines.map((l, i) => (
        <Line key={String(i)} n={n} l={l} />
      ))}
    </Box>
  )
}

/** In the steps bar: the steps a shortcut hides, or the shortcut not taken, each with its button. A link on one box was not
 *  enough when twelve steps went with it (owner 2026-12-16: "that is NOT obvious"). */
export function QuestWayNotes({ graph }: { graph: QuestGraph }): JSX.Element | null {
  const { setTick, loading } = useQuestStepView()
  const notes = questWayNotes(graph)
  if (notes.length === 0) return null
  return (
    <>
      {notes.map(({ key, text, button, take }) => (
        <Box key={key} data-testid="quest-way-note" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, rowGap: 0.5, flexBasis: '100%', fontSize: 13, px: 1.25, py: 0.5, border: 1, borderColor: 'primary.main', borderRadius: 1.5 }}>
          <span>{text}</span>
          <Button size="small" variant="outlined" disabled={loading} onClick={() => questTakeWay(take, setTick)} data-testid="quest-way-note-take">
            {button}
          </Button>
        </Box>
      ))}
    </>
  )
}

/** After a List row, on the same line. */
export function QuestWayInline({ n }: { n: WayNode }): JSX.Element | null {
  const lines = questWayLines(n)
  if (lines.length === 0) return null
  return (
    <Box component="span" data-testid="quest-way-lines" sx={{ display: 'inline-flex', flexWrap: 'wrap', columnGap: 1, fontSize: 12, '& > *': { overflow: 'visible' } }}>
      {lines.map((l, i) => (
        <Line key={String(i)} n={n} l={l} />
      ))}
    </Box>
  )
}

/** In the step's panel, whole sentences. */
export function QuestWayPanel({ n }: { n: WayNode }): JSX.Element | null {
  const all = questWayLines(n)
  if (all.length === 0) return null
  // the optional line is said in full above
  const lines = n.optionalFor === undefined ? all : all.slice(1)
  return (
    <Box data-testid="quest-way-panel" sx={{ mt: 1.5, fontSize: 13, '& > *': { whiteSpace: 'normal' } }}>
      {n.optionalFor !== undefined && <Box sx={{ color: 'warning.main' }}>{questOptionalWords(n.optionalFor)}.</Box>}
      {lines.map((l, i) => (
        <Line key={String(i)} n={n} l={l} />
      ))}
    </Box>
  )
}
