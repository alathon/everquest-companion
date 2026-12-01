// gapSpellFacts.ts — what the game's own spell files state about a spell the wiki lacks, so the Gaps
// tab's Copy wiki page can fill the Spell Page Blueprint (owner, 2026-10-19: "as long as this doesn't
// cause issues with any sort of EQL scanner"). The files are read at rest from the install, as the
// resist table already reads spells_us.txt; nothing touches the game process, nothing is shipped.
//
// Only what the files state outright, with the field map measured in resist/spellsUsParse.ts:
// 1 name, 4 range, 8 cast ms, 10 recast ms, 14 mana, 29 resist type, 78 resist adjust, 36..51 class
// levels WAR..BER (255 = cannot use). spells_us_str.txt: id, caster-me, caster-other, cast on you,
// cast on other, wears off. Duration (level-dependent formulas), target type and spell type have no
// measured mapping here, so they stay blank for the screenshot.
// Phase 4 of screenshot to wiki (2026-10-21): the icon (`|spellicon`, 741 of 749 cached pages that
// write a number agree) and the description's id in dbstr_us.txt (`<id>^6^<text>`; the text matched
// the wiki word for word on 621 pages, the rest add editors' notes). 19,720 of 35,888 texts hold
// placeholders the client fills; those wait for the spell window's screenshot (shared/spellWindow.ts).
//
// EVERY ROW IS READ IN THE LAYOUT THE OTHER READERS INDEX (resist/spellsUsLayout.ts `unshiftRow`):
// the 2026-10-13 patch put a column before the icon, so a raw read of a patched file took the icon
// and the description's id one column late (raw 76 and 86, measured that way) and the resist adjust
// one column early (raw 78 is the old 77: Ice Comet read `Cold (0)`, its row says -10; 2026-12-01
// patch check). Unshifted, the icon is 75, the resist adjust 78 and the description's id 85, on an
// unpatched file and a patched one alike.
//
// ELECTRON-FREE: tests drive `spellFactsFrom` on strings, and `spellFactsInFolder` (the file read)
// over a temp folder.

import { existsSync, readFileSync } from 'node:fs'
import type { ClientSpellFacts } from '../shared/gaps'
import { resolveSpellFiles } from './resist/spellFiles'
import { spellsUsShift, unshiftRow } from './resist/spellsUsLayout'
import COLUMNS from '../shared/spellsUsColumns.json'
import { classDisplayName } from '../shared/spellLevels'
import type { ClassAbbr } from '../shared/classCombo'

// The fields read, in the unshifted layout (the header; spellsUsParse.ts has the measurements).
// The column numbers and the class order are `shared/spellsUsColumns.json`'s, the one definition.
const F_ID = COLUMNS.fields.id
const F_RANGE = COLUMNS.fields.range
const F_CAST_MS = COLUMNS.fields.castMs
const F_RECAST_MS = COLUMNS.fields.recastMs
const F_MANA = COLUMNS.fields.mana
const F_RESIST_TYPE = COLUMNS.fields.resistType
const F_CLASS_FIRST = COLUMNS.fields.classFirst
const F_ICON = COLUMNS.fields.icon
const F_RESIST_ADJ = COLUMNS.fields.resistAdj
const F_DESCRIPTION_ID = COLUMNS.fields.descriptionId

/** The sixteen class-level fields' classes, in the file's order, as the wiki words them. */
const CLASSES = COLUMNS.classOrder.map((c) => classDisplayName(c as ClassAbbr))
const RESISTS: Record<number, string> = { 1: 'Magic', 2: 'Fire', 3: 'Cold', 4: 'Poison', 5: 'Disease' }

const seconds = (ms: number): string => (ms / 1000).toFixed(2)
const positive = (v: string | undefined): number | undefined => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

/** spells_us_str.txt rows by id: `[onYou, onOther, wearsOff]`. */
function messagesById(strText: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const line of strText.split(/\r?\n/)) {
    const f = line.split('^')
    if (f.length >= 6) out.set(f[0], [f[3], f[4], f[5]])
  }
  return out
}

/**
 * dbstr_us.txt's spell descriptions (type 6) for these ids, as the wiki writes text: the client's
 * colour tags dropped, `<BR>` as `<br>`.
 */
export function descriptionsById(dbText: string, ids: ReadonlySet<string>): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of dbText.split(/\r?\n/)) {
    const f = line.split('^')
    if (f[1] !== '6' || !ids.has(f[0]) || f[2] === undefined) continue
    out.set(f[0], f[2].replace(/<c\s+"[^"]*">|<\/c>/gi, '').replace(/<br\s*\/?>/gi, '<br>').trim())
  }
  return out
}

function factsOf(f: readonly string[], msgs: string[] | undefined): ClientSpellFacts {
  const classes = CLASSES.flatMap((cls, i) => {
    const level = Number(f[F_CLASS_FIRST + i])
    // 255 is "cannot use"; AA rows (Heroic Leap) carry 254, which is no scroll either.
    return Number.isFinite(level) && level > 0 && level < 254 ? [{ cls, level }] : []
  })
  const cast = positive(f[F_CAST_MS])
  const recast = positive(f[F_RECAST_MS])
  const resist = RESISTS[Number(f[F_RESIST_TYPE])]
  const [onYou, onOther, gone] = msgs ?? []
  return {
    classes,
    ...(positive(f[F_MANA]) === undefined ? {} : { mana: positive(f[F_MANA]) }),
    ...(positive(f[F_RANGE]) === undefined ? {} : { range: positive(f[F_RANGE]) }),
    ...(cast === undefined ? {} : { castTime: seconds(cast) }),
    ...(recast === undefined ? {} : { recastTime: seconds(recast) }),
    ...(resist === undefined ? {} : { resist: `${resist} (${String(Number(f[F_RESIST_ADJ]) || 0)})` }),
    ...(onYou ? { msgOnYou: onYou.trim() } : {}),
    // The wiki writes the other-person message from "Someone". The file's text starts with its own
    // space (` staggers.`) or an apostrophe (`'s skin ignites.`), so it is joined as it stands.
    ...(onOther ? { msgOnOther: `Someone${onOther.trimEnd()}` } : {}),
    ...(gone ? { msgWearsOff: gone.trim() } : {})
  }
}

/**
 * The asked names' facts, by the name as asked: the first row (lowest id) named exactly so, case
 * folded, else the first named `<name> I` (a ranked spell). A name the files lack is left out.
 */
export function spellFactsFrom(usText: string, strText: string, names: readonly string[], dbText = ''): Record<string, ClientSpellFacts> {
  const keys = new Set(names.flatMap((n) => [n.trim().toLowerCase(), `${n.trim().toLowerCase()} i`]))
  const shift = spellsUsShift(usText)
  // The first row (lowest id) per lower-cased name; the file is in id order.
  const firstRow = new Map<string, string[]>()
  for (const line of usText.split(/\r?\n/)) {
    const start = line.indexOf('^') + 1
    const name = line.slice(start, line.indexOf('^', start)).toLowerCase()
    if (keys.has(name) && !firstRow.has(name)) firstRow.set(name, unshiftRow(line.split('^'), shift))
  }
  const msgs = messagesById(strText)
  const descs = descriptionsById(dbText, new Set([...firstRow.values()].map((f) => f[F_DESCRIPTION_ID] ?? '')))
  const out: Record<string, ClientSpellFacts> = {}
  for (const n of names) {
    const key = n.trim().toLowerCase()
    const f = firstRow.get(key) ?? firstRow.get(`${key} i`)
    if (f === undefined) continue
    const description = descs.get(f[F_DESCRIPTION_ID] ?? '')
    // 0 is the file's blank, as in the other fields read here.
    const icon = positive(f[F_ICON]) === undefined ? {} : { icon: Number(f[F_ICON]) }
    out[n] = { ...factsOf(f, msgs.get(f[F_ID])), ...icon, ...(description ? { description } : {}) }
  }
  return out
}

/**
 * The asked names' facts out of one EverQuest folder's files, read at rest; none when the folder has
 * no spell table. Which files is `resolveSpellFiles`'s answer: `spells_us.txt`, or another
 * language's `spells_<suffix>.txt` when that one is missing (owner, 2026-11-23), with the message
 * and description files that go with it when they are there.
 */
export function spellFactsInFolder(folder: string, names: readonly string[]): Record<string, ClientSpellFacts> {
  const files = resolveSpellFiles(folder)
  if (!files.found) return {}
  try {
    const optional = (path: string): string => (existsSync(path) ? readFileSync(path, 'latin1') : '')
    // dbstr: the descriptions (phase 4 of screenshot to wiki), read at rest like the others.
    return spellFactsFrom(readFileSync(files.table, 'latin1'), optional(files.str), names, optional(files.dbstr))
  } catch {
    return {}
  }
}
