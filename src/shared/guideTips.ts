// shared/guideTips.ts — the leveling guide's "Where to obtain mats:" notes as player tips (owner,
// 2026-11-28: show them beside the wiki's sources, never in their place, where they add what the
// wiki does not: a zone to go to, "the hogcaller inn", "new sebilis has all of the mats").
//
// The guide's author keeps them in a side table beside a tradeskill's ladder (`GuideLadder.asides`):
// a "Where to obtain mats:" heading, then one line per material, either two cells (name, where) or
// one cell "name - where", or a line of free text. Baking goes on with a "tradeskill recipes:"
// sub-table whose two-cell rows (`bottle of milk x2`, `any baking supplies merchant`) are tips too.
//
// The text is another player's: kept as written (trimmed), drawn as plain text, never followed.
// A tip is matched to a ladder line by name only: the same item key, a slash list the guide writes
// for several ("bear/lion/mammoth/wolf meat"), the wiki name either spelling resolves to, or a
// material "<x> of <name>" ("cup of flour" for "flour"). Nothing looser: a tip that names nothing
// on the ladder is drawn as written under it.
//
// PURE.

import type { GuideAside, GuideMaterial, GuideStep } from './guideData'
import { sourceItemKey } from './itemSources'

export interface GuideTip {
  /** The material (or step item) the note names, as written; absent for a free-text note. */
  name?: string
  /** Where to get it, as written. */
  where: string
  /** The whole line as the guide wrote it, for a tip drawn on its own. */
  text: string
}

const HEADING = /^where to obtain mats\s*:?$/i
const DASH_PAIR = /^(.+?)\s+-\s+(.+)$/
/** The count the guide writes after a sub-recipe's material: `bottle of milk x2`. */
const COUNT_TAIL = /\s+x\s*\d+$/i
/** More spellings than this from one slash list reads as prose, not a list of names. */
const MAX_SPELLINGS = 16

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** The guide's tips for one tradeskill, in its order, each line once; none when it has no "Where to obtain mats:" table. */
export function guideTipsOf(asides: readonly GuideAside[] | undefined): GuideTip[] {
  if (asides === undefined) return []
  const start = asides.findIndex((a) => a.cells.length === 1 && HEADING.test(squash(a.cells[0])))
  if (start < 0) return []
  const tips: GuideTip[] = []
  const seen = new Set<string>()
  const add = (tip: GuideTip): void => {
    const id = `${sourceItemKey(squash(tip.name ?? ''))}|${squash(tip.where).toLowerCase()}`
    if (seen.has(id)) return
    seen.add(id)
    tips.push(tip)
  }
  let inTable = true
  for (const aside of asides.slice(start + 1)) {
    const cells = aside.cells.map((c) => c.trim()).filter((c) => c !== '')
    if (cells.length === 0) continue
    // A one-cell line ending in a colon starts another table ("tradeskill recipes:").
    if (cells.length === 1 && cells[0].endsWith(':')) {
      inTable = false
      continue
    }
    if (cells.length >= 2) {
      const where = cells.slice(1).join(', ')
      add({ name: squash(cells[0].replace(COUNT_TAIL, '')), where, text: `${cells[0]}: ${where}` })
      continue
    }
    // Past the table, a lone cell is a sub-recipe's heading or material with no place stated.
    if (!inTable) continue
    const pair = DASH_PAIR.exec(cells[0])
    add(pair === null ? { where: cells[0], text: cells[0] } : { name: squash(pair[1]), where: pair[2].trim(), text: cells[0] })
  }
  return tips
}

// ---- matching a tip to the ladder ------------------------------------------------------------------

/** The wiki item a guide spelling names exactly (`GuidePayload.names`), by its key. */
export type WikiAlias = Readonly<Record<string, string>>

/** Every item key a spelling stands for: itself, each name of a slash list, and the wiki names they resolve to. */
export function spellingKeys(raw: string, alias: WikiAlias = {}): string[] {
  let spellings = ['']
  for (const word of squash(raw).split(' ')) {
    const alternatives = word.includes('/') ? word.split('/').filter((w) => w !== '') : [word]
    spellings = spellings.flatMap((s) => alternatives.map((w) => (s === '' ? w : `${s} ${w}`)))
    if (spellings.length > MAX_SPELLINGS) {
      spellings = [squash(raw)]
      break
    }
  }
  const keys = new Set<string>()
  for (const spelling of [squash(raw), ...spellings]) {
    const key = sourceItemKey(spelling)
    if (key === '') continue
    keys.add(key)
    const wiki = alias[key]
    if (wiki !== undefined) keys.add(sourceItemKey(wiki))
  }
  return [...keys]
}

/** Whether a tip's name names this ladder line: a shared key, or the line is "<x> of <name>". */
export function tipNames(tipName: string, lineName: string, alias: WikiAlias = {}): boolean {
  const tipKeys = spellingKeys(tipName, alias)
  const lineKeys = spellingKeys(lineName, alias)
  return lineKeys.some((line) => tipKeys.some((tip) => line === tip || line.endsWith(` of ${tip}`)))
}

/** The ladder's names, step items and every material at any depth, each once, in ladder order. */
export function ladderNames(steps: readonly GuideStep[]): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  const note = (name: string): void => {
    const key = sourceItemKey(squash(name))
    if (key === '' || seen.has(key)) return
    seen.add(key)
    names.push(name)
  }
  const walk = (materials: readonly GuideMaterial[]): void => {
    for (const material of materials) {
      note(material.name)
      walk(material.materials ?? [])
    }
  }
  for (const step of steps) {
    note(step.item)
    walk(step.materials)
  }
  return names
}

export interface LadderTips {
  /** By a ladder line's key (`tipLineKey`): the tips that name it. */
  byLine: ReadonlyMap<string, readonly GuideTip[]>
  /** Free text, and tips whose name is on no line of the ladder: drawn as written under it. */
  loose: readonly GuideTip[]
}

export const NO_LADDER_TIPS: LadderTips = { byLine: new Map(), loose: [] }

/** The key a ladder line's tips are found by. */
export const tipLineKey = (name: string): string => sourceItemKey(squash(name))

/** The tips placed on a ladder: each named tip on every line it names, the rest loose. */
export function ladderTips(steps: readonly GuideStep[], tips: readonly GuideTip[], alias: WikiAlias = {}): LadderTips {
  if (tips.length === 0) return NO_LADDER_TIPS
  const names = ladderNames(steps)
  const byLine = new Map<string, GuideTip[]>()
  const loose: GuideTip[] = []
  for (const tip of tips) {
    const lines = tip.name === undefined ? [] : names.filter((name) => tipNames(tip.name ?? '', name, alias))
    if (lines.length === 0) loose.push(tip)
    for (const line of lines) {
      const key = tipLineKey(line)
      byLine.set(key, [...(byLine.get(key) ?? []), tip])
    }
  }
  return { byLine, loose }
}

/** The tips on one ladder line; none when the guide names it in no tip. */
export function lineTips(tips: LadderTips, name: string): readonly GuideTip[] {
  return tips.byLine.get(tipLineKey(name)) ?? NO_TIPS
}

export const NO_TIPS: readonly GuideTip[] = []

/**
 * Every named tip by each item key it stands for, across the tradeskills given (for a material's
 * Where cell, wherever the material is drawn): the keys of its own name, and the keys of every
 * ladder line it names, by the line's whole name ("flour" also files under "cup of flour"). One
 * place said twice is kept once.
 */
export function tipsByItem(ladders: readonly { steps: readonly GuideStep[]; tips: readonly GuideTip[] }[], alias: WikiAlias = {}): Map<string, GuideTip[]> {
  const out = new Map<string, GuideTip[]>()
  const file = (key: string, tip: GuideTip): void => {
    const had = out.get(key) ?? []
    if (had.some((t) => squash(t.where).toLowerCase() === squash(tip.where).toLowerCase())) return
    out.set(key, [...had, tip])
  }
  for (const ladder of ladders) {
    const names = ladderNames(ladder.steps)
    const named = ladder.tips.filter((tip) => tip.name !== undefined)
    for (const tip of named) for (const key of tipKeys(tip.name ?? '', names, alias)) file(key, tip)
  }
  return out
}

/** A named tip's item keys: its own name's, and the whole name of each ladder line it names (a slash list's other names are not what it names). */
function tipKeys(name: string, lines: readonly string[], alias: WikiAlias): Set<string> {
  const keys = new Set(spellingKeys(name, alias))
  for (const line of lines.filter((l) => tipNames(name, l, alias))) {
    const key = tipLineKey(line)
    keys.add(key)
    const wiki = alias[key]
    if (wiki !== undefined) keys.add(sourceItemKey(wiki))
  }
  return keys
}
