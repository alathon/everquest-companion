/**
 * spellSetsFixture.mts — THE GAME FILES THE SPELL SETS SPEC READS AND WRITES (fork #13).
 *
 * Everything here lands in the staged, throwaway EQ install `stageFixture` made under the temp
 * folder, never in a real game folder and never in the repo:
 *   • `Primitive_freeport_LO1.ini`, a character file with a `[SpellLoadouts]` section in the format
 *     measured on 2026-11-29 (docs/community/plans/BASICALLY_DONE/2026-11-29-spell-sets.md): every `inuse` line for
 *     slots 1 to 60 first, then each used slot's name and fourteen gems, CRLF, other sections around
 *     it. One name is longer than the editor's 15-character limit, as if the game had written it.
 *   • `spells_us.txt`, INVENTED rows in the client file's shape (173 caret fields, the class levels in
 *     36..51), so the saved sets show names and Fill from Suggested set finds ids. The repo may carry
 *     neither Daybreak's file nor a derivative (logFixture.mts, `stageClientTables`): the ids are
 *     made up; only the shape and some spell names are borrowed.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** The character file. The name is load-bearing: the staged log is Primitive on freeport. */
export const CHAR_FILE = 'Primitive_freeport_LO1.ini'
/** A name past the editor's 15-character limit that "the game wrote": a send must keep it. */
export const LONG_NAME = 'Zeta: game wrote this long name'
const EOL = '\r\n'
const SLOTS = 60
const GEMS = 14

/** The sets in the file, in the game's name order (slot 1 first). */
export const FIXTURE_SETS: readonly { name: string; gems: readonly number[] }[] = [
  { name: 'Alpha Buffs', gems: [101, 102, 103] },
  { name: 'Beta Damage', gems: [201, 202, 203] },
  { name: 'Gamma Heals', gems: [301, 302, 303] },
  { name: LONG_NAME, gems: [401, 402] }
]

/** Invented ids for the fixture's gems. */
const FIXTURE_SPELLS: readonly [number, string][] = [
  [101, 'Courage'],
  [102, 'Center'],
  [103, 'Daring'],
  [201, 'Strike'],
  [202, 'Furor'],
  [203, 'Smite'],
  [301, 'Minor Healing'],
  [302, 'Light Healing'],
  [303, 'Healing'],
  [401, 'Yaulp'],
  [402, 'Holy Armor']
]

/** What sits before and after `[SpellLoadouts]`; a send must leave both byte for byte. */
export const BEFORE_SECTION = ['[HotButtons]', 'Page1Button1=B0,@-1,0000000000000000,0,,', '', ''].join(EOL)
export const AFTER_SECTION = ['[Socials]', 'Page2Button1Name=Assist', 'Page2Button1Line1=/assist', 'Page2Button1Color=0', ''].join(EOL)

/** The `[SpellLoadouts]` section the way the game writes it. */
function sectionText(): string {
  const lines = ['[SpellLoadouts]']
  for (let n = 1; n <= SLOTS; n++) lines.push(`SpellLoadout${String(n)}.inuse=${n <= FIXTURE_SETS.length ? '1' : '0'}`)
  FIXTURE_SETS.forEach((set, i) => {
    const slot = String(i + 1)
    lines.push(`SpellLoadout${slot}.name=${set.name}`)
    for (let g = 0; g < GEMS; g++) lines.push(`SpellLoadout${slot}.slot${String(g + 1)}=${String(set.gems[g] ?? -1)}`)
  })
  return lines.join(EOL) + EOL
}

/** Write the character file into the staged install; returns its path and its exact bytes. */
export function writeCharacterFile(installDir: string): { path: string; bytes: Buffer } {
  const path = join(installDir, CHAR_FILE)
  const bytes = Buffer.from(BEFORE_SECTION + sectionText() + AFTER_SECTION, 'latin1')
  writeFileSync(path, bytes)
  return { path, bytes }
}

/** One invented client row: every field 0, the name, Cleric able to scribe it at level 1. */
function clientRow(id: number, name: string): string {
  const f = new Array<string>(173).fill('0')
  f[0] = String(id)
  f[1] = name
  // 36..51 are the sixteen class levels (WAR first); 255 is "cannot use". 37 is CLR.
  for (let i = 0; i < 16; i += 1) f[36 + i] = '255'
  f[37] = '1'
  return f.join('^')
}

/**
 * Write `spells_us.txt`: the fixture's spells, plus any names the spec read off the suggested set
 * (given invented ids from 9001), so Fill can turn names into ids. Rewriting it later is safe: main
 * keys its index on the file's size and time, so the next lookup reads it again.
 */
export function writeSpellTable(installDir: string, extraNames: readonly string[] = []): void {
  const known = new Set(FIXTURE_SPELLS.map(([, n]) => n.toLowerCase()))
  const rows = FIXTURE_SPELLS.map(([id, name]) => clientRow(id, name))
  let next = 9001
  for (const name of extraNames) {
    if (known.has(name.toLowerCase())) continue
    known.add(name.toLowerCase())
    rows.push(clientRow(next, name))
    next += 1
  }
  writeFileSync(join(installDir, 'spells_us.txt'), `${rows.join('\n')}\n`, 'latin1')
}

/** The id the table gives a name, or null (the spec's check on what Fill put in). */
export function idOfName(installDir: string, name: string): number | null {
  const text = readFileSync(join(installDir, 'spells_us.txt'), 'latin1')
  for (const line of text.split('\n')) {
    const [id, n] = line.split('^')
    if (n !== undefined && n.toLowerCase() === name.toLowerCase()) return Number(id)
  }
  return null
}

/** The file's `[SpellLoadouts]` section, header to the line before the next section. */
export function sectionOf(text: string): string {
  const at = text.indexOf('[SpellLoadouts]')
  if (at < 0) return ''
  const next = text.indexOf(`${EOL}[`, at + 1)
  return next < 0 ? text.slice(at) : text.slice(at, next + EOL.length)
}

/** One slot's lines as the file holds them. */
export interface FileSlots {
  inuse: Map<number, string>
  names: Map<number, string>
  gems: Map<number, number[]>
}

/** The section read line by line, with no help from the app's own parser. */
export function readSlots(text: string): FileSlots {
  const out: FileSlots = { inuse: new Map(), names: new Map(), gems: new Map() }
  for (const line of sectionOf(text).split(EOL)) {
    const m = /^SpellLoadout(\d+)\.(inuse|name|slot(\d+))=(.*)$/.exec(line)
    if (!m) continue
    const slot = Number(m[1])
    if (m[2] === 'inuse') out.inuse.set(slot, m[4])
    else if (m[2] === 'name') out.names.set(slot, m[4])
    else {
      const gems = out.gems.get(slot) ?? []
      gems[Number(m[3]) - 1] = Number(m[4])
      out.gems.set(slot, gems)
    }
  }
  return out
}

/** True when every line break in the text is CRLF. */
export function allCrlf(text: string): boolean {
  return !/(^|[^\r])\n/.test(text)
}
