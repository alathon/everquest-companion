/**
 * The standing a quest or one of its steps requires, read where a page states it. PURE.
 *
 * Two places, measured on the cached quest pages (2026-12-02):
 *  - the header table's `Required Faction` (64 pages), `Minimum Faction` (3) and `Faction Needed`
 *    (1) rows: `Amiable or better` 32, `Indifferent or better` 12, `Indifferent` 6, a bare
 *    standing 11, `Kindly or better (Heretics)` 1. Five say nothing usable (`?`, `Unknown`, empty)
 *    and three list every standing (`Dubious / Apprehensive / ... at all/some steps`): no gate.
 *  - a checklist line: `(requires Amiable)`, `Obtain '''warmly''' faction with [[Knights of
 *    Truth]]`, `Warmly Faction Needed`, `Get [[Bloodsabers]] faction <b>Kindly</b> or higher`.
 *
 * A standing word alone is not a gate ("kindly" and "indifferent" are also English): it needs
 * `faction`, `requires`, `or better` and the like beside it.
 */
import type { QuestFactionGate } from '../../src/shared/quests/types'
import { display, linksIn } from './questLine'
import type { LineTokens } from './questLine'
import type { QuestNames } from './questNames'
import { stripMarkup, linkTargets } from './questPage'

const STANDINGS = ['Ally', 'Warmly', 'Kindly', 'Amiable', 'Indifferent', 'Apprehensive', 'Dubious', 'Threatening', 'Scowls']
const WORD = String.raw`(ally|warmly|kindly|amiabl[ey]|indifferent(?:ly)?|apprehensive(?:ly)?|dubious(?:ly)?|threatening(?:ly)?|scowls?)`
const WORD_RE = new RegExp(String.raw`\b${WORD}\b`, 'gi')

/** `amiably` -> `Amiable`, `scowl` -> `Scowls`. */
function standingOf(word: string): string {
  const w = word.toLowerCase()
  return STANDINGS.find((s) => w.startsWith(s.toLowerCase().slice(0, 6))) ?? word
}

const NEAR = String.raw`[^.;()]{0,40}`
const GATE_RES = [
  new RegExp(String.raw`\b(?:requires?|required|needs?|needed|must be|must have|make sure you (?:have|are)|at least|minimum|have|get|obtain|reach)\b${NEAR}?\b${WORD}\b`, 'i'),
  new RegExp(String.raw`\b${WORD}\b${NEAR}?\b(?:faction|standing|or (?:better|higher|above))\b`, 'i'),
  new RegExp(String.raw`\bfaction\b${NEAR}?\b${WORD}\b`, 'i')
]

/** The clause of `text` around position `at`: up to the nearest bracket, sentence end or dash. */
function clauseAt(text: string, at: number): string {
  const before = text.slice(0, at)
  const start = Math.max(before.lastIndexOf('('), before.lastIndexOf(')'), before.lastIndexOf('. '), before.lastIndexOf(' - ')) + 1
  const rest = text.slice(at)
  const end = rest.search(/[()]|\.\s|\.$|;| - /)
  return text
    .slice(start, end < 0 ? text.length : at + end)
    .replace(/^[\s.-]+|[\s.-]+$/g, '')
    .trim()
}

/** The gate a checklist line states, or undefined. The faction is the line's first faction link. */
export function factionGateIn(tok: LineTokens, names: QuestNames): QuestFactionGate | undefined {
  const text = display(tok.t, tok.links)
  for (const pattern of GATE_RES) {
    const m = pattern.exec(text)
    if (!m) continue
    const word = m[1]
    const at = m.index + m[0].toLowerCase().indexOf(word.toLowerCase())
    const faction = linksIn(tok.t, tok.links).find((l) => names.isFaction(l.target))
    const gate: QuestFactionGate = { standing: standingOf(word), text: clauseAt(text, at) }
    return faction ? { faction: faction.target, ...gate } : gate
  }
  return undefined
}

/** A header-table row's gate: one standing, the linked faction or the one named in brackets. */
export function factionGateOfRow(cell: string, isFaction: (name: string) => boolean): QuestFactionGate | undefined {
  const text = stripMarkup(cell).replace(/\s+/g, ' ').trim()
  const words = [...new Set([...text.matchAll(WORD_RE)].map((m) => standingOf(m[1])))]
  // The standing a row requires is the one it opens with; a row listing several states no single one.
  const lead = new RegExp(String.raw`^${WORD}\b`, 'i').exec(text)
  if (!lead || words.length > 2 || (words.length === 2 && !/^\S+\s+(?:with|or)\b/i.test(text))) return undefined
  const linked = linkTargets(cell).find(isFaction)
  const bracket = /\(([^()]{3,40})\)\s*$/.exec(text)?.[1]
  const faction = linked ?? (bracket !== undefined && isFaction(bracket) ? bracket : undefined)
  const short = text.length > 80 ? text.slice(0, text.indexOf('(') > 10 ? text.indexOf('(') : 80).trim() : text
  const gate: QuestFactionGate = { standing: standingOf(lead[1]), text: short }
  return faction === undefined ? gate : { faction, ...gate }
}
