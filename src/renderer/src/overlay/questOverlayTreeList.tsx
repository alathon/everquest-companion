// questOverlayTreeList — the Quests overlay's "Next" sort as an indented tree (owner, 2026-12-02: "I meant
// a tree view list, with indented substeps"). It draws the lines shared/quests/questOverlayTree.ts
// worked out: a header per planned quest (its done count; a click folds it, remembered), its steps
// indented one guide line per level, a finished or left-out step above shown steps as a dimmed context
// row, "(shown above)" for a step another quest already lists, and a quiet "2 not ready" under the
// parent of steps Ready hides.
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

function QuestHeader({ line, onToggle, interactive }: { line: QuestOverlayTreeLine; onToggle: (page: string) => void; interactive: boolean }): JSX.Element {
  const t = line.tree
  const folded = line.collapsed === true
  return (
    <button
      type="button"
      data-testid="quest-overlay-quest"
      data-quest={t.quest}
      data-collapsed={folded ? 'true' : 'false'}
      aria-expanded={!folded}
      aria-label={`${t.verb ?? t.quest}: ${folded ? 'show its steps' : 'fold its steps'}`}
      disabled={!interactive}
      onClick={() => onToggle(t.quest)}
      style={{ display: 'flex', alignItems: 'center', gap: 4, width: '100%', font: 'inherit', fontSize: 10, fontWeight: 700, color: ACCENT, background: 'rgba(226,201,107,0.08)', border: 'none', borderTop: '1px solid rgba(226,201,107,0.25)', padding: '3px 4px', textAlign: 'left', cursor: interactive ? 'pointer' : 'default' }}
    >
      <span aria-hidden style={{ width: 9, flexShrink: 0 }}>{folded ? '▸' : '▾'}</span>
      <span style={{ ...TWO_LINES, flexGrow: 1, minWidth: 0 }}>{t.verb ?? t.quest}</span>
      {t.total !== undefined && <span style={{ flexShrink: 0, fontWeight: 400, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{`${String(t.done ?? 0)}/${String(t.total)}`}</span>}
    </button>
  )
}

/** A dimmed line with no row of its own: a finished step above open ones, or a "(shown above)" repeat. */
function PlainLine({ line }: { line: QuestOverlayTreeLine }): JSX.Element {
  const t = line.tree
  const repeat = line.kind === 'repeat'
  const finished = t.state === 'done' || t.state === 'held' || t.state === 'met'
  return (
    <div data-testid={repeat ? 'quest-overlay-repeat' : 'quest-overlay-context'} data-key={t.key} data-level={line.level} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '2px 4px', minHeight: 16, fontSize: 10.5, color: DIM, opacity: 0.8 }}>
      <TreeIndent level={line.level} />
      <span aria-hidden style={{ width: 13, flexShrink: 0, textAlign: 'center' }}>{repeat ? '↑' : finished ? '✓' : ''}</span>
      <span style={{ ...TWO_LINES, minWidth: 0 }}>{repeat ? `${t.verb ?? t.key} (shown above)` : (t.verb ?? t.key)}</span>
    </div>
  )
}

function NotReadyLine({ line }: { line: QuestOverlayTreeLine }): JSX.Element {
  return (
    <div data-testid="quest-overlay-not-ready" data-level={line.level} data-count={line.count} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '1px 4px', fontSize: 9.5, fontStyle: 'italic', color: DIM }}>
      <TreeIndent level={line.level} />
      <span>{`${String(line.count ?? 0)} not ready (Ready off shows them)`}</span>
    </div>
  )
}

export interface QuestTreeListProps {
  lines: readonly QuestOverlayTreeLine[]
  m: QuestMarkColors
  interactive: boolean
  onTick: (row: QuestOverlayRow) => void
  onToggleQuest: (page: string) => void
}

export function QuestTreeList({ lines, m, interactive, onTick, onToggleQuest }: QuestTreeListProps): JSX.Element {
  let stripe = 0
  return (
    <div data-testid="quest-overlay-tree">
      {lines.map((l, i) => {
        const id = `${l.kind}:${l.tree.key}:${String(i)}`
        if (l.kind === 'quest') return <QuestHeader key={id} line={l} onToggle={onToggleQuest} interactive={interactive} />
        if (l.kind === 'notReady') return <NotReadyLine key={id} line={l} />
        if (l.row === undefined || l.kind === 'repeat') return <PlainLine key={id} line={l} />
        return <QuestOverlayRowLine key={id} row={l.row} index={stripe++} m={m} sub="zone" interactive={interactive} onTick={onTick} level={l.level} context={l.kind === 'context'} />
      })}
    </div>
  )
}
