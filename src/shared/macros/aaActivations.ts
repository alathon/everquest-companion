// macros/aaActivations.ts — the AAs a macro can fire with `/alt act <id>` (fork #12), read from the
// wiki's AA table the app already ships (aaTable.generated.ts) as the game corrects it (aaOfficial.ts
// `AA_ROWS`: a reuse timer number the game's window shows otherwise). No new data and no network.
//
// The game's own usage text (eqstr_us.txt, read 2026-11-28): "Usage: /alt act <Ability Activation ID
// | Name>. Activates an AA by ID (found in its description in the AA window) or by name." So the id
// is not the only way, but it is short and does not break when a name has an odd character. The
// owner, in game (2026-11-28): EQL's AA window does not show the id, whatever that text says, so
// the wiki's table is where a player finds it.

import type { AaSection, AaTableRow } from '../aaTable.generated'
import { AA_ROWS } from '../aaOfficial'
import { type LineHint } from './validate'

/** An activated AA: its id, and what the wiki's description says around it. */
export interface AaActivation {
  id: number
  name: string
  section: AaSection
  /** A Class row's class, as the wiki's heading writes it. */
  className?: string
  /** "0:03:00" as the wiki writes it. */
  refresh: string
  /** The shared reuse timer number; AAs with the same number share one cooldown. */
  timer: number | null
  /** The description with the id header taken off. */
  text: string
}

/** The wiki writes "Ability Activation ID: 47" and once "Ability Activation ID:558". */
const HEADER = /^\s*Ability Activation ID:\s*(\d+)\s*(?:-\s*Refresh Time:\s*([\d:]+))?\s*(?:-\s*Ability Timer\(s\):\s*(\d+))?\.?\s*/i

/** One table row as an activation, or null when its description names no id (a passive). */
export function activationOf(row: AaTableRow): AaActivation | null {
  const m = HEADER.exec(row.text)
  if (!m) return null
  const out: AaActivation = {
    id: Number(m[1]),
    name: row.name,
    section: row.section,
    refresh: m[2] ?? '',
    timer: m[3] === undefined ? null : Number(m[3]),
    text: row.text.slice(m[0].length).trim()
  }
  if (row.class !== undefined) out.className = row.class
  return out
}

const SECTION_ORDER: Record<AaSection, number> = { general: 0, archetype: 1, class: 2, special: 3 }

/** Every activated AA of the given rows: General, then Archetype, then each class, by name. */
export function activationsOf(rows: readonly AaTableRow[]): AaActivation[] {
  const out: AaActivation[] = []
  for (const row of rows) {
    const a = activationOf(row)
    if (a !== null) out.push(a)
  }
  return out.sort(
    (a, b) =>
      SECTION_ORDER[a.section] - SECTION_ORDER[b.section] ||
      (a.className ?? '').localeCompare(b.className ?? '') ||
      a.name.localeCompare(b.name)
  )
}

let cached: AaActivation[] | null = null

/** The shipped table's activated AAs, corrected by the game, worked out once. */
export function aaActivations(): AaActivation[] {
  cached ??= activationsOf(AA_ROWS)
  return cached
}

/** Who can use it, in a few words: "Everyone", "Archetype", or the class. */
export function activationWho(a: AaActivation): string {
  if (a.section === 'general') return 'Everyone'
  if (a.section === 'archetype') return 'Archetype'
  return a.className ?? 'Class'
}

/** The AAs whose name, class, id or description holds every typed word; `who` keeps one `activationWho`. */
export function findActivations(all: readonly AaActivation[], query: string, who: string | null = null): AaActivation[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== '')
  return all.filter((a) => {
    if (who !== null && activationWho(a) !== who) return false
    const hay = `${a.name}\n${activationWho(a)}\n${String(a.id)}\n${a.text}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** `/alt act 47`, `/alt activate 47`, `/alternateadv act 47`: the id a line fires, or null. */
const ALT_ID = /^\s*\/alt(?:ernateadv)?\s+act(?:ivate)?\s+(\d+)\s*$/i
/** `/alt act ` with no id yet. */
const ALT_OPEN = /^\s*\/alt(?:ernateadv)?\s+act(?:ivate)?\s*$/i

export function altActIdOf(line: string): number | null {
  const m = ALT_ID.exec(line)
  return m ? Number(m[1]) : null
}

/** The hint under an `/alt act <id>` line; null for any other line. */
export function altActHint(line: string, all: readonly AaActivation[]): LineHint | null {
  const id = altActIdOf(line)
  if (id === null) return null
  const found = all.filter((a) => a.id === id)
  // Not a warning: the wiki's table can be behind the game.
  if (found.length === 0) return { warning: false, text: `Id ${String(id)} is not in the app's AA list (from the wiki).` }
  const names = found.map((a) => `${a.name} (${activationWho(a)})`).join(' or ')
  return { warning: false, text: `Activates ${names}.` }
}

/**
 * A picked AA put into a line: an empty line becomes `/alt act <id>`, an unfinished `/alt act` is
 * completed, any other line takes the id at the caret (over a selection).
 */
export function insertAltAct(line: string, at: { start: number; end: number }, id: number): { line: string; cursor: number } {
  const text = String(id)
  if (line.trim() === '') {
    const done = `/alt act ${text}`
    return { line: done, cursor: done.length }
  }
  if (ALT_OPEN.test(line)) {
    const done = `${line.trimEnd()} ${text}`
    return { line: done, cursor: done.length }
  }
  const start = Math.min(at.start, line.length)
  const end = Math.max(start, Math.min(at.end, line.length))
  return { line: `${line.slice(0, start)}${text}${line.slice(end)}`, cursor: start + text.length }
}
