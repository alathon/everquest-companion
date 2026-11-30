// spellSetsWrite.ts - A CHARACTER FILE'S TEXT WITH ITS `[SpellLoadouts]` SECTION REPLACED (fork #13, P2).
//
// The format, measured 2026-11-29 (docs/community/plans/2026-11-29-spell-sets.md): every
// `SpellLoadout<N>.inuse=` line for N = 1..60 first, in N order; then for each used slot, in slot
// order, `.name=` and `.slot1=`..`.slot14=` (spell id, `-1` empty). Used slots are in the game's name
// order, case folded (it re-sorts on save). Everything outside the section comes back character for
// character, in the file's own line ending; lines inside it that are not a set key are kept.
//
// Pure: the caller does the disk work (main/spellSetSend.ts). Tests: tests/spellSetsWrite.test.mts.

import { lineEnding } from './macros/socialsWrite'
import { SPELL_SET_GEMS, SPELL_SET_SLOTS, parseSpellSets, type SavedSpellSet } from './spellSetsFile'

/** One set to write. `slot` is the file's slot it came from, kept when the order allows. */
export interface SpellSetToWrite {
  name: string
  gems: readonly (number | null)[]
  slot?: number
}

const HEADER = '[SpellLoadouts]'
const SECTION = /^\[([^\]]*)\]/
const SET_KEY = /^SpellLoadout(\d+)\.(inuse|name|slot\d+)=/i

/**
 * The game's name order: case folded, compared by character code (not the locale's order, which
 * skips punctuation). Lower case is taken as the fold, as the C runtime's `_stricmp` does; whether
 * the game folds `[ \ ] ^ _ \`` the same way is not measured.
 */
export function gameNameOrder(a: string, b: string): number {
  const x = a.toLowerCase()
  const y = b.toLowerCase()
  if (x === y) return 0
  return x < y ? -1 : 1
}

function padGems(gems: readonly (number | null)[]): (number | null)[] {
  const out: (number | null)[] = []
  for (let g = 0; g < SPELL_SET_GEMS; g++) out.push(gems[g] ?? null)
  return out
}

/**
 * The sets as the file will hold them: in the game's name order, each with its slot. A set keeps
 * the slot it came from while every set has one and the slots rise with the name order (so a file
 * with gaps in its slot numbers writes back as it was); otherwise the slots are 1..n.
 * Throws past 60 sets: the caller checks `spellSetProblems` first.
 */
export function planSpellSetSlots(sets: readonly SpellSetToWrite[]): SavedSpellSet[] {
  if (sets.length > SPELL_SET_SLOTS) throw new RangeError(`more than ${String(SPELL_SET_SLOTS)} spell sets`)
  const ordered = [...sets].sort((a, b) => gameNameOrder(a.name, b.name))
  const keep = ordered.every((s, i) => {
    const slot = s.slot
    if (slot === undefined || !Number.isInteger(slot) || slot < 1 || slot > SPELL_SET_SLOTS) return false
    const before = i === 0 ? 0 : (ordered[i - 1].slot ?? SPELL_SET_SLOTS)
    return slot > before
  })
  return ordered.map((s, i) => ({ slot: keep ? (s.slot ?? i + 1) : i + 1, name: s.name, gems: padGems(s.gems) }))
}

/** The section's keys for the sets: every `inuse` line, then each used slot's name and gems. */
export function spellLoadoutLines(sets: readonly SpellSetToWrite[]): string[] {
  const planned = planSpellSetSlots(sets)
  const used = new Set(planned.map((s) => s.slot))
  const out: string[] = []
  for (let n = 1; n <= SPELL_SET_SLOTS; n++) out.push(`SpellLoadout${String(n)}.inuse=${used.has(n) ? '1' : '0'}`)
  for (const s of planned) {
    const at = `SpellLoadout${String(s.slot)}`
    out.push(`${at}.name=${s.name}`)
    s.gems.forEach((g, i) => out.push(`${at}.slot${String(i + 1)}=${String(g ?? -1)}`))
  }
  return out
}

/** One line of the text: where it starts, where its text ends, and where the next line starts. */
interface Line {
  start: number
  end: number
  next: number
}

/** A run of lines `[from, to)`: a `[SpellLoadouts]` header and its lines, trailing blanks left out. */
interface Range {
  from: number
  to: number
}

function linesOf(text: string): Line[] {
  const out: Line[] = []
  const breaks = /\r?\n/g
  let start = 0
  for (let m = breaks.exec(text); m !== null; m = breaks.exec(text)) {
    out.push({ start, end: m.index, next: m.index + m[0].length })
    start = m.index + m[0].length
  }
  if (start < text.length) out.push({ start, end: text.length, next: text.length })
  return out
}

function lineText(text: string, line: Line): string {
  return text.slice(line.start, line.end)
}

/** Every `[SpellLoadouts]` section of the text (the parser reads them all as one). */
function sectionRanges(text: string, lines: readonly Line[]): Range[] {
  const out: Range[] = []
  let open: Range | null = null
  lines.forEach((line, i) => {
    const section = SECTION.exec(lineText(text, line).trim())
    if (!section) return
    if (open !== null) open.to = i
    open = section[1].trim().toLowerCase() === 'spellloadouts' ? { from: i, to: lines.length } : null
    if (open !== null) out.push(open)
  })
  for (const range of out) {
    while (range.to - 1 > range.from && lineText(text, lines[range.to - 1]).trim() === '') range.to--
  }
  return out
}

/** A key this writer owns: a set key for slots 1..60. Anything else in the section is kept. */
function isSetKey(raw: string): boolean {
  const m = SET_KEY.exec(raw.trim())
  return m !== null && Number(m[1]) >= 1 && Number(m[1]) <= SPELL_SET_SLOTS
}

/** The non-blank lines of the sections, raw; `keys` false keeps only the lines that are not set keys. */
function bodyOf(text: string, lines: readonly Line[], ranges: readonly Range[], keys: boolean): string[] {
  const out: string[] = []
  for (const range of ranges) {
    for (let i = range.from + 1; i < range.to; i++) {
      const raw = lineText(text, lines[i])
      if (raw.trim() !== '' && (keys || !isSetKey(raw))) out.push(raw)
    }
  }
  return out
}

/** The text from `from` on, without the given ranges. */
function cutRanges(text: string, lines: readonly Line[], ranges: readonly Range[], from: number): string {
  let out = ''
  let at = from
  for (const range of ranges) {
    out += text.slice(at, lines[range.from].start)
    at = lines[range.to - 1].next
  }
  return out + text.slice(at)
}

/**
 * The text with the first `[SpellLoadouts]` section's body made `body(kept)`, where `kept` are its
 * lines that are not set keys. No section: one is added at the end. Later sections are removed
 * (their kept lines move into the first).
 */
function replaceBody(iniText: string, body: (kept: string[]) => string[]): string {
  const eol = lineEnding(iniText)
  const lines = linesOf(iniText)
  const ranges = sectionRanges(iniText, lines)
  if (ranges.length === 0) {
    const head = iniText === '' || iniText.endsWith('\n') ? iniText : iniText + eol
    return head + [HEADER, ...body([])].join(eol) + eol
  }
  const first = ranges[0]
  const lastLine = lines[first.to - 1]
  // The old section's own final line break, so a file that ends without one still does.
  const tail = iniText.slice(lastLine.end, lastLine.next)
  const section = [lineText(iniText, lines[first.from]), ...body(bodyOf(iniText, lines, ranges, false))].join(eol) + tail
  return iniText.slice(0, lines[first.from].start) + section + cutRanges(iniText, lines, ranges.slice(1), lastLine.next)
}

/** The ini text with `[SpellLoadouts]` holding exactly `sets`; everything outside it as it was. */
export function replaceSpellLoadouts(iniText: string, sets: readonly SpellSetToWrite[]): string {
  const keys = spellLoadoutLines(sets)
  return replaceBody(iniText, (kept) => [...kept, ...keys])
}

/**
 * The ini text with `[SpellLoadouts]` taken line for line from `fromText` (a kept copy of the file):
 * a restore of the sets alone, every other section as it is now.
 */
export function copySpellLoadouts(iniText: string, fromText: string): string {
  const from = linesOf(fromText)
  const lines = bodyOf(fromText, from, sectionRanges(fromText, from), true)
  return replaceBody(iniText, () => lines)
}

/** The first `[SpellLoadouts]` section as it stands in the text, header to last key; '' when none. */
export function spellLoadoutsSection(iniText: string): string {
  const lines = linesOf(iniText)
  const first = sectionRanges(iniText, lines).at(0)
  if (first === undefined) return ''
  return iniText.slice(lines[first.from].start, lines[first.to - 1].next)
}

/** The text with every `[SpellLoadouts]` section cut out: what a write must leave alone. */
export function outsideSpellLoadouts(iniText: string): string {
  const lines = linesOf(iniText)
  return cutRanges(iniText, lines, sectionRanges(iniText, lines), 0)
}

/** True when `after` differs from `before` only inside `[SpellLoadouts]` (or by the section added at the end). */
export function sameOutsideSpellLoadouts(before: string, after: string): boolean {
  const lines = linesOf(before)
  const had = sectionRanges(before, lines).length > 0
  const whole = before === '' || before.endsWith('\n') ? before : before + lineEnding(before)
  return outsideSpellLoadouts(after) === (had ? outsideSpellLoadouts(before) : whole)
}

/** What `parseSpellSets` must read back after `replaceSpellLoadouts(text, sets)`. */
export function spellSetsAfterWrite(sets: readonly SpellSetToWrite[]): SavedSpellSet[] {
  return planSpellSetSlots(sets)
}

/** True when the text's sets are exactly `wanted` (slots, names, gems). */
export function setsReadBack(iniText: string, wanted: readonly SavedSpellSet[]): boolean {
  return JSON.stringify(parseSpellSets(iniText)) === JSON.stringify(wanted)
}
