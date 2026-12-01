// shared/gapSpellFigures.ts — Wiki Gaps' "Spell figures" rows (fork #13, owner 2026-11-30: "we need
// incorrect spell information to be in the wiki gaps tab also"): each spell page whose damage,
// healing or duration the player's own game spell file states otherwise.
//
// Main computes the disagreements (src/main/gapSpellFigures.ts, shared/spellFigureCheck.ts) once per
// spell table load, from the committed wiki catalog and the install's spells_us.txt; the file stays
// on the player's machine and only these numbers cross. This file turns them into rows: one per
// spell page, every differing field on it as `wiki X → game Y`, the level both were read at, and the
// page's link. Pure; the app asks the wiki nothing.

import type { GapRow } from './gaps'
import type { SpellFigureField } from './spellFigureCheck'
import type { SpellTableReport } from './spellTableNotice'
import { wikiPageUrl } from './gapUrls'

/** One field of one page that the game's file states otherwise. */
export interface SpellFigureDiff {
  field: SpellFigureField
  /** The page's figure at the row's level; null when the page states no such line. */
  wiki: number | null
  /** The game file's figure at the row's level. */
  game: number
}

/** One spell page and every field of it the game's file contradicts. */
export interface SpellFigureFix {
  /** The wiki page's title (the catalog's name as scraped). */
  page: string
  /** The game's own name when the app knows the page by another (spellCorrections.ts renames). */
  game?: string
  /** The level both sides were read at: the lowest level any class gains the spell. */
  level: number
  /** The game file's spell id. */
  clientId: number
  diffs: SpellFigureDiff[]
}

/** What main answers: the spell table's state, and the pages (none unless the state is `ok`). */
export interface SpellFigureGaps {
  report: SpellTableReport
  fixes: SpellFigureFix[]
}

const FIELD_WORDS: Record<SpellFigureField, string> = {
  damagePerTick: 'Damage per tick',
  damageOnce: 'Damage when cast',
  healPerTick: 'Healing per tick',
  healOnce: 'Healing when cast',
  durationSec: 'Duration'
}

const amount = (field: SpellFigureField, n: number): string => (field === 'durationSec' ? `${n.toLocaleString('en-US')} s` : n.toLocaleString('en-US'))

/** `Damage per tick: wiki 55 → game 146`; a field the page lacks reads `not on the page`. */
export function figureDiffText(d: SpellFigureDiff): string {
  const wiki = d.wiki === null ? 'not on the page' : `wiki ${amount(d.field, d.wiki)}`
  return `${FIELD_WORDS[d.field]}: ${wiki} → game ${amount(d.field, d.game)}`
}

/** Beside the row's name: `at L49: Damage per tick: wiki 55 → game 146; Damage when cast: wiki 60 → game 144`. */
export function figureRowText(fix: SpellFigureFix): string {
  return `at L${String(fix.level)}: ${fix.diffs.map(figureDiffText).join('; ')}`
}

const FIELD_SHORT: Record<SpellFigureField, string> = {
  damagePerTick: 'tick dmg',
  damageOnce: 'cast dmg',
  healPerTick: 'tick heal',
  healOnce: 'cast heal',
  durationSec: 'duration'
}

/** The table's Wiki → game cell, short: `L49: tick dmg 55 → 146, cast dmg 60 → 144`; `none` for a line the page lacks. */
export function figureCellText(fix: SpellFigureFix): string {
  const one = (d: SpellFigureDiff): string => `${FIELD_SHORT[d.field]} ${d.wiki === null ? 'none' : amount(d.field, d.wiki)} → ${amount(d.field, d.game)}`
  return `L${String(fix.level)}: ${fix.diffs.map(one).join(', ')}`
}

/** The row's chip tooltip: every difference, and the level they were read at. */
export function spellFigureWhy(fix: SpellFigureFix): string {
  return `At level ${String(fix.level)} your game's spell file says otherwise than the page: ${fix.diffs.map(figureDiffText).join('; ')}.`
}

/** Copy fixes: the page, its link, the level and each difference, to work from in the page's editor. */
export function spellFigureText(row: GapRow): string {
  const fix = row.figureFix
  if (fix === undefined) return ''
  const named = fix.game === undefined ? '' : ` (the game calls it ${fix.game})`
  const head = `${fix.page}${named}: ${wikiPageUrl(fix.page)}\nCompared at level ${String(fix.level)} with the game's spell file (spell id ${String(fix.clientId)}):`
  return `${[head, ...fix.diffs.map((d) => `- ${figureDiffText(d)}`)].join('\n')}\n`
}

/** The rows, one per page, most differences first then by name. */
export function spellFigureGapRows(fixes: readonly SpellFigureFix[]): GapRow[] {
  return [...fixes]
    .sort((a, b) => b.diffs.length - a.diffs.length || a.page.localeCompare(b.page))
    .map((fix) => ({
      domain: 'figure',
      name: fix.page,
      kinds: ['game-file'],
      count: fix.diffs.length,
      first: '',
      last: '',
      details: { samples: [`Read at level ${String(fix.level)}.`, ...fix.diffs.map(figureDiffText)] },
      page: fix.page,
      figureFix: fix
    }))
}

/** The Spell figures tab's line when there is no game file to compare with; null when there is one. */
export function spellFigureNotice(report: SpellTableReport | null): string | null {
  if (report === null || report.state === 'loading') return 'Reading your game spell file...'
  if (report.state === 'missing') return `No game spell file: no ${report.file} in ${report.folder}. Pick your EverQuest folder in Preferences to compare the wiki's spell figures with your game's.`
  if (report.state === 'unloadable') return `Your game spell file (${report.file} in ${report.folder}) could not be read, so the wiki's spell figures cannot be compared with it.`
  return null
}
