// spellSetsFile.ts - THE GAME'S SAVED SPELL SETS, READ FROM A CHARACTER FILE (fork #13, P0).
//
// Measured on the owner's install, 2026-11-29 (docs/community/plans/2026-11-29-spell-sets.md):
// `<Character>_<server>_LO<n>.ini`, section `[SpellLoadouts]`:
//
//   SpellLoadout<N>.inuse=1|0        N = 1..60, all written first
//   SpellLoadout<N>.name=<text>      only for a used slot
//   SpellLoadout<N>.slot<G>=<id>     G = 1..14; the spell's id in spells_us.txt, -1 for empty
//
// READ ONLY. The write-back (P2, the spell set editor) is spellSetsWrite.ts and
// main/spellSetSend.ts. The log's view of sets (`spellSets.ts`, names and observed spells) is a
// different source and stays as it is.
//
// Pure: no Electron, no file access. Tests: tests/spellSetsFile.test.mts.

import type { ClassAbbr } from './classCombo'

/** One saved set as the file holds it. */
export interface SavedSpellSet {
  /** The file's slot number, 1..60. The game keeps used slots in name order (measured). */
  slot: number
  name: string
  /** Gem 1 first. A spell id, or null for an empty gem (`-1`). Missing gems are not invented. */
  gems: (number | null)[]
}

/** One character file's sets, as main read them. */
export interface SpellSetFile {
  file: string
  character: string
  server: string
  loadout: number
  mtimeMs: number
  /** sha256 of the bytes read: the spell set editor sends it back, and a changed file refuses the write. */
  stamp?: string
  sets: SavedSpellSet[]
  /**
   * The loadout's classes in the game's `/who` order, from the character's own `/who` row nearest
   * before the file was last written (spellSetLoadoutClasses.ts). Absent when no row names them.
   */
  classes?: ClassAbbr[]
  /** When that `/who` row was printed (epoch ms). */
  classesSeenAt?: number
}

/** The reply to the renderer: every character file with sets, and names for the ids seen. */
export interface SpellSetFiles {
  /** Why nothing could be listed: no character log to find the game folder by, or a failed read. */
  reason?: 'no-log' | 'unreadable'
  files: SpellSetFile[]
  /** Id to name from the player's spells_us.txt; an id missing here is shown as its number. */
  names: Record<string, string>
  /** False when spells_us.txt could not be read, so no id has a name. */
  namesAvailable: boolean
}

/** The game's slot count (measured: SpellLoadout1..60 in every file). */
export const SPELL_SET_SLOTS = 60
/** Gems a set stores (measured: slot1..slot14 in every set). */
export const SPELL_SET_GEMS = 14

const SECTION = /^\[([^\]]*)\]/
const KEY = /^SpellLoadout(\d+)\.(inuse|name|slot(\d+))=(.*)$/i

interface Draft {
  inuse: boolean
  name?: string
  gems: Map<number, number | null>
}

function draftOf(drafts: Map<number, Draft>, n: number): Draft {
  const seen = drafts.get(n)
  if (seen !== undefined) return seen
  const d: Draft = { inuse: false, gems: new Map() }
  drafts.set(n, d)
  return d
}

/** A gem's value: a whole number, `-1` (or any negative) for empty. Anything else is ignored. */
function gemOf(value: string): number | null | undefined {
  const v = value.trim()
  if (!/^-?\d+$/.test(v)) return undefined
  const n = Number(v)
  return n < 0 ? null : n
}

function readLine(drafts: Map<number, Draft>, line: string): void {
  const m = KEY.exec(line)
  if (m === null) return
  const n = Number(m[1])
  if (n < 1 || n > SPELL_SET_SLOTS) return
  const d = draftOf(drafts, n)
  const what = m[2].toLowerCase()
  if (what === 'inuse') d.inuse = m[4].trim() === '1'
  else if (what === 'name') d.name = m[4]
  else {
    const g = Number(m[3])
    const gem = gemOf(m[4])
    if (g >= 1 && g <= SPELL_SET_GEMS && gem !== undefined) d.gems.set(g, gem)
  }
}

/** The used, named sets in the file's `[SpellLoadouts]` section, in slot order. */
export function parseSpellSets(iniText: string): SavedSpellSet[] {
  const drafts = new Map<number, Draft>()
  let inSection = false
  for (const raw of iniText.split(/\r?\n/)) {
    const line = raw.trim()
    const section = SECTION.exec(line)
    if (section) {
      inSection = section[1].trim().toLowerCase() === 'spellloadouts'
      continue
    }
    if (inSection) readLine(drafts, line)
  }
  const out: SavedSpellSet[] = []
  for (const [slot, d] of [...drafts.entries()].sort((a, b) => a[0] - b[0])) {
    if (!d.inuse || d.name === undefined) continue
    const last = Math.max(0, ...d.gems.keys())
    const gems: (number | null)[] = []
    for (let g = 1; g <= last; g++) gems.push(d.gems.get(g) ?? null)
    out.push({ slot, name: d.name, gems })
  }
  return out
}

/** The spells a set holds, empty gems and order aside: what "the same set" compares. */
function spellsOf(set: SavedSpellSet): Set<number> {
  return new Set(set.gems.filter((g): g is number => g !== null))
}

/** A pair of sets that hold the same spells (`apart` 0) or nearly (1 or 2 spells differ). */
export interface SetLikeness {
  a: string
  b: string
  /** Spells in one and not the other, counted from the bigger side. */
  apart: number
}

/**
 * Pairs of sets in one file that hold the same spells or nearly: the "too many sets" half of the
 * ask. Gem order is ignored (the same spells in other gems are the same set to a player). Sets of
 * fewer than three spells are left out: two near-empty sets are not a finding.
 */
export function similarSets(sets: readonly SavedSpellSet[], maxApart = 2): SetLikeness[] {
  const spells = sets.map(spellsOf)
  const out: SetLikeness[] = []
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      if (spells[i].size < 3 || spells[j].size < 3) continue
      const onlyA = [...spells[i]].filter((id) => !spells[j].has(id)).length
      const onlyB = [...spells[j]].filter((id) => !spells[i].has(id)).length
      const apart = Math.max(onlyA, onlyB)
      if (apart <= maxApart) out.push({ a: sets[i].name, b: sets[j].name, apart })
    }
  }
  return out.sort((x, y) => x.apart - y.apart || x.a.localeCompare(y.a) || x.b.localeCompare(y.b))
}

/** One set as the tab draws it: the spells by name in gem order, and how many gems are empty. */
export interface SpellSetRow {
  slot: number
  name: string
  spells: string[]
  emptyGems: number
}

/** The file's sets, ids turned into names; an id the spell file does not name reads `spell #<id>`. */
export function spellSetRows(file: SpellSetFile, names: Readonly<Record<string, string>>): SpellSetRow[] {
  return file.sets.map((s) => {
    const spells: string[] = []
    for (const g of s.gems) {
      if (g !== null) spells.push(names[String(g)] ?? `spell #${String(g)}`)
    }
    return { slot: s.slot, name: s.name, spells, emptyGems: SPELL_SET_GEMS - spells.length }
  })
}
