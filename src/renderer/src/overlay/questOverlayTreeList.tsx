// questOverlayTreeList — the Quests overlay's "Next" sort (owner, 2026-12-02: "I meant a tree view list,
// with indented substeps"; then, on the first tree: "Ready should HIDE quests that are not doable" and
// "This tree view makes me feel like I need to do 3 things before I can do the 500 platinum turn-in").
// It draws the lines shared/quests/questOverlayTree.ts worked out, in doing order: a header per planned
// quest (its done count, how many steps Ready holds back; a click folds it, remembered), its steps with
// what you do first at the top and the final hand-in last, and after each run of steps that feed one
// step a quiet "→ then: <that step>". With Ready off the not-ready steps show in place, dimmed, stepped
// in by how many levels of steps feed them.
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle. No `title` (the overlay
// tooltip rule): rows keep their hover card, headers their aria-labels.

import type { JSX } from 'react'
import type { QuestMarkColors } from '@shared/quests/questLegend'
import type { QuestOverlayRow } from '@shared/quests/questOverlay'
import type { QuestOverlayTreeLine } from '@shared/quests/questOverlayTree'
import { QuestOverlayRowLine, TreeIndent, TWO_LINES } from './questOverlayRow'

const DIM = 'rgba(255,255,255,0.5)'
const ACCENT = '#e2c96b'

/** The header's "N not ready": its own target, apart from the fold (owner, 2026-12-02): a click shows
 *  this quest's held-back steps in place, dimmed; again hides them. Only while the overlay takes clicks. */
function NotReadyButton({ line, onReveal, interactive }: { line: QuestOverlayTreeLine; onReveal: (page: string) => void; interactive: boolean }): JSX.Element {
  const t = line.tree
  const open = line.revealed === true
  const n = String(line.notReady ?? 0)
  return (
    <button
      type="button"
      data-testid="quest-overlay-quest-not-ready"
      data-revealed={open ? 'true' : 'false'}
      aria-pressed={open}
      aria-label={open ? `Hide the ${n} steps of ${t.verb ?? t.quest} that are not ready` : `Show the ${n} steps of ${t.verb ?? t.quest} that are not ready`}
      disabled={!interactive}
      onClick={() => onReveal(t.quest)}
      style={{ flexShrink: 0, font: 'inherit', fontSize: 10, fontStyle: 'italic', color: open ? ACCENT : DIM, background: 'transparent', border: 'none', borderBottom: interactive ? `1px dotted ${open ? ACCENT : DIM}` : 'none', padding: '0 2px', cursor: interactive ? 'pointer' : 'default' }}
    >
      {open ? `${n} not ready: hide` : `${n} not ready`}
    </button>
  )
}

function QuestHeader({ line, onToggle, onReveal, interactive }: { line: QuestOverlayTreeLine; onToggle: (page: string) => void; onReveal: (page: string) => void; interactive: boolean }): JSX.Element {
  const t = line.tree
  const folded = line.collapsed === true
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(226,201,107,0.08)', borderTop: '1px solid rgba(226,201,107,0.25)', padding: '0 4px 0 0' }}>
      <button
        type="button"
        data-testid="quest-overlay-quest"
        data-quest={t.quest}
        data-collapsed={folded ? 'true' : 'false'}
        aria-expanded={!folded}
        aria-label={`${t.verb ?? t.quest}: ${folded ? 'show its steps' : 'fold its steps'}`}
        disabled={!interactive}
        onClick={() => onToggle(t.quest)}
        style={{ display: 'flex', alignItems: 'center', gap: 4, flexGrow: 1, minWidth: 0, font: 'inherit', fontSize: 10, fontWeight: 700, color: ACCENT, background: 'transparent', border: 'none', padding: '3px 4px', textAlign: 'left', cursor: interactive ? 'pointer' : 'default' }}
      >
        <span aria-hidden style={{ width: 9, flexShrink: 0 }}>{folded ? '▸' : '▾'}</span>
        <span style={{ ...TWO_LINES, flexGrow: 1, minWidth: 0 }}>{t.verb ?? t.quest}</span>
      </button>
      {line.notReady !== undefined && <NotReadyButton line={line} onReveal={onReveal} interactive={interactive} />}
      {t.total !== undefined && <span style={{ flexShrink: 0, fontSize: 10, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{`${String(t.done ?? 0)}/${String(t.total)}`}</span>}
    </div>
  )
}

/** A "(shown above)" repeat: a step another quest of the plan already lists. */
function RepeatLine({ line }: { line: QuestOverlayTreeLine }): JSX.Element {
  const t = line.tree
  return (
    <div data-testid="quest-overlay-repeat" data-key={t.key} data-level={line.level} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '2px 4px', minHeight: 16, fontSize: 10.5, color: DIM, opacity: 0.8 }}>
      <TreeIndent level={line.level} />
      <span aria-hidden style={{ width: 13, flexShrink: 0, textAlign: 'center' }}>↑</span>
      <span style={{ ...TWO_LINES, minWidth: 0 }}>{`${t.verb ?? t.key} (shown above)`}</span>
    </div>
  )
}

/** "→ then: Talk to Dason Goldblade": what the rows above lead to. */
function ThenLine({ line }: { line: QuestOverlayTreeLine }): JSX.Element {
  return (
    <div data-testid="quest-overlay-then" data-key={line.tree.key} data-level={line.level} style={{ display: 'flex', alignItems: 'baseline', gap: 5, padding: '1px 4px 4px', fontSize: 9.5, lineHeight: 1.4, color: DIM }}>
      <TreeIndent level={line.level} />
      <span style={{ ...TWO_LINES, minWidth: 0, paddingLeft: 18 }}>{`→ then: ${line.then ?? ''}`}</span>
    </div>
  )
}

export interface QuestTreeListProps {
  lines: readonly QuestOverlayTreeLine[]
  m: QuestMarkColors
  interactive: boolean
  onTick: (row: QuestOverlayRow) => void
  onToggleQuest: (page: string) => void
  /** the header's "N not ready": show or hide that quest's held-back steps */
  onRevealQuest: (page: string) => void
  /** a row's map-marker button: copy a waypoint to its spot */
  onWay?: (row: QuestOverlayRow) => void
}

export function QuestTreeList({ lines, m, interactive, onTick, onToggleQuest, onRevealQuest, onWay }: QuestTreeListProps): JSX.Element {
  let stripe = 0
  // Keys by what a line IS, not where it sits: a line put in or taken out above (a tick, a fold) must not
  // re-mount every row below it (owner, 2026-12-03: rows seemed to flicker one after another). A line that
  // repeats (a "then" after two runs) takes its occurrence.
  const seen = new Map<string, number>()
  return (
    <div data-testid="quest-overlay-tree">
      {lines.map((l) => {
        const base = `${l.kind}:${l.tree.key}`
        const n = seen.get(base) ?? 0
        seen.set(base, n + 1)
        const id = `${base}:${String(n)}`
        if (l.kind === 'quest') return <QuestHeader key={id} line={l} onToggle={onToggleQuest} onReveal={onRevealQuest} interactive={interactive} />
        if (l.kind === 'then') return <ThenLine key={id} line={l} />
        if (l.row === undefined || l.kind === 'repeat') return <RepeatLine key={id} line={l} />
        return <QuestOverlayRowLine key={id} row={l.row} index={stripe++} m={m} sub="zone" interactive={interactive} onTick={onTick} level={l.level} onWay={onWay} />
      })}
    </div>
  )
}
