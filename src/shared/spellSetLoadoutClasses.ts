// spellSetLoadoutClasses.ts - WHICH CLASSES A CHARACTER FILE'S LOADOUT HOLDS (fork #13).
//
// Owner, 2026-11-30, on the Spell sets tab's compare list: "instead of loadout # can we put the
// class combo in 3 letters (WAR/SHM/MNK)". The game keeps one file per class loadout
// (`<Character>_<server>_LO<n>.ini`) and writes no class into any of them (measured 2026-11-20 and
// again 2026-11-30: the character file, its `UI_` twin and eqclient.ini name no class). The log
// never states a loadout swap either. What the two do give, joined:
//
//   * the character's own `/who` row names the classes at a moment ("[50 WAR/MNK/SHM] Drywrought
//     (Iksar) ..."), in the game's own order;
//   * the game writes a loadout's files (the character file and its `UI_` twin) while that loadout
//     is in use, so the newer of the two times is a moment that loadout was played (inferred, and
//     held on the owner's install: UI_..._LO1 written 2 minutes after a WAR/MNK/SHM row, the LO4
//     pair 1 and 3 minutes after a WAR/CLR/MNK row).
//
// So a loadout's classes are those of the newest self `/who` row at or before its last write. Three
// guards keep a row from another loadout out, each a swap the log or the folder proves:
//   * the row is at most `CLASS_ROW_MAX_GAP_MS` before the write;
//   * no other loadout of the same character was written between the row and the write;
//   * no level ding between them reached a level at or below the row's (the shown level is the
//     lowest class's, so inside one loadout it only rises: owner's log, 2026-11-29, a 50 WAR/MNK/SHM
//     row at 18:33, then "Welcome to level 2!" at 19:25 on another loadout).
// A loadout with no such row keeps "loadout N".
//
// Pure: no Electron, no file access (main/selfWhoLog.ts reads the log). Tests:
// tests/spellSetLoadoutClasses.test.mts.

import { isClassAbbr, type ClassAbbr } from './classCombo'
import { parseEqTimestamp } from './spellKey'

/** One self `/who` row: when, the shown level, and the classes in the row's order. */
export interface SelfWhoRow {
  ts: number
  level: number
  classes: ClassAbbr[]
}

/** One "Welcome to level N!" line. */
export interface LevelDing {
  ts: number
  level: number
}

/** What one character's log says that names or splits a loadout. Both lists oldest first. */
export interface LoadoutMarks {
  rows: SelfWhoRow[]
  dings: LevelDing[]
}

/** A row further back than this from the file's last write is not trusted to name its loadout. */
export const CLASS_ROW_MAX_GAP_MS = 6 * 60 * 60 * 1000

/** The log stamps whole seconds; a file time inside the row's own second still counts as after it. */
const STAMP_SLACK_MS = 1000

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The matcher for one character's own `/who` row. The `* RIP *` and `AFK` prefixes are the ones the
 * runtime rule accepts (logScrub.ts, `selfWhoRe`); the name is the whole guard against a stranger's
 * row, so it is followed by the race's open paren. `[ANONYMOUS]` names no class and is not matched.
 */
export function selfWhoMatcher(character: string): RegExp {
  const name = escapeRe(character)
  return new RegExp(String.raw`^\[([^\]]+)\] (?:\* RIP \*\s*)?(?:AFK\s+)?\[(\d+) ([A-Z]{3}(?:/[A-Z]{3}){0,2})\] ${name} \(`, 'gim')
}

const DING = /^\[([^\]]+)\] You have gained a level! Welcome to level (\d+)!/gm

/** Every self `/who` row of `character` and every level ding in a stretch of log text, oldest first. */
export function loadoutMarks(text: string, character: string): LoadoutMarks {
  const rows: SelfWhoRow[] = []
  for (const m of text.matchAll(selfWhoMatcher(character))) {
    const ts = parseEqTimestamp(m[1])
    const classes = m[3].toUpperCase().split('/')
    if (ts === 0 || !classes.every(isClassAbbr)) continue
    rows.push({ ts, level: Number(m[2]), classes })
  }
  const dings: LevelDing[] = []
  for (const m of text.matchAll(DING)) {
    const ts = parseEqTimestamp(m[1])
    if (ts !== 0) dings.push({ ts, level: Number(m[2]) })
  }
  return { rows, dings }
}

/** One loadout file of a character, with the newest time either of its files was written. */
export interface LoadoutWrite {
  loadout: number
  writtenMs: number
}

/** A loadout's classes, and the `/who` row they came from. */
export interface LoadoutClasses {
  classes: ClassAbbr[]
  seenAt: number
}

/** True when something between the row and the write proves the loadout changed (see the header). */
function swappedSince(row: SelfWhoRow, w: LoadoutWrite, writes: readonly LoadoutWrite[], dings: readonly LevelDing[]): boolean {
  const otherWrite = writes.some((o) => o.loadout !== w.loadout && o.writtenMs > row.ts + STAMP_SLACK_MS && o.writtenMs < w.writtenMs)
  return otherWrite || dings.some((d) => d.ts > row.ts && d.ts <= w.writtenMs + STAMP_SLACK_MS && d.level <= row.level)
}

/**
 * The classes of each of one character's loadouts that its log can name (see the header). `marks`
 * are that character's own rows and dings, in any order; `writes` are its loadout files.
 */
export function loadoutClasses(writes: readonly LoadoutWrite[], marks: LoadoutMarks): Map<number, LoadoutClasses> {
  const sorted = [...marks.rows].sort((a, b) => a.ts - b.ts)
  const out = new Map<number, LoadoutClasses>()
  for (const w of writes) {
    let row: SelfWhoRow | undefined
    for (const r of sorted) {
      if (r.ts > w.writtenMs + STAMP_SLACK_MS) break
      row = r
    }
    if (row === undefined || w.writtenMs - row.ts > CLASS_ROW_MAX_GAP_MS) continue
    if (!swappedSince(row, w, writes, marks.dings)) out.set(w.loadout, { classes: row.classes, seenAt: row.ts })
  }
  return out
}

/** What a character file is called in a list: its classes ("WAR/MNK/SHM"), else "loadout N". */
export function loadoutTag(f: { loadout: number; classes?: readonly string[] }): string {
  return f.classes !== undefined && f.classes.length > 0 ? f.classes.join('/') : `loadout ${String(f.loadout)}`
}
