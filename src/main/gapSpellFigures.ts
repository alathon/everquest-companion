// gapSpellFigures.ts — the spell pages whose damage, healing or duration the player's own game spell
// file states otherwise, for Wiki Gaps' Spell figures rows (fork #13, owner 2026-11-30: "we need
// incorrect spell information to be in the wiki gaps tab also"; shared/gapSpellFigures.ts).
//
// THE PAGE'S SIDE IS THE RAW SCRAPE: every page's own effect lines (spells.json `effects`, never the
// unlock rows' trimmed hpLines, which drop the `HP when cast` lines) and its duration, since the row
// says what to fix ON THE PAGE. Our overlays only steer the join: a removed spell is skipped, a page
// the Legends twin outranks is skipped (spellPagePreference.ts), and a corrected name or level
// (spellCorrections.ts) is what the game's file is looked up and read at. An effect-line correction
// is NOT applied: the page still says the old line, which is the point of the row.
//
// TWO PAGES UNDER ONE NAME (spellPagePreference.ts: three pairs are two spells sharing a title) are
// one row: the page whose figures differ least from the game's row of that name, none when one of
// them agrees, since the game's file has one row per name and the other page is another spell.
//
// ONCE PER SPELL TABLE: the result is kept against the table object it was read from, so a second
// ask (the tab and the overlay's publisher both ask) costs nothing until the table is reloaded.
// ELECTRON-FREE: the IPC handler threads the table in (gapVerdicts.ts); tests drive it with a table.

import spellsJson from './data/spells.json'
import { applySpellCorrections } from './data/spellCorrections'
import { applySpellRemovals } from './data/spellRemovals'
import { applyLegendsPagePreference } from './data/spellPagePreference'
import { parseSpellClasses } from '../shared/spellLevels'
import { spellFigureDisagreements, type FigureCheckSpell, type SpellFigureDisagreement } from '../shared/spellFigureCheck'
import type { SpellFigureFix } from '../shared/gapSpellFigures'
import type { SpellResistTable } from '../shared/resistTypes'
import type { SpellDbFile, SpellEntry } from '../shared/types'

/** One page to compare: its title, and what the game's file is read under. */
interface PageSpell {
  page: string
  input: FigureCheckSpell
}

/** The catalog's pages, each with the name and gain level the game's file is read at. */
export function figurePages(spells: readonly SpellEntry[]): PageSpell[] {
  const pages = applySpellRemovals(spells).spells
  // One to one with `pages`: the corrections overlay copies only the entries it changes.
  const fixed = applySpellCorrections(pages).spells
  const kept = new Set(applyLegendsPagePreference(fixed).spells)
  const out: PageSpell[] = []
  pages.forEach((page, i) => {
    const game = fixed[i]
    if (!kept.has(game)) return
    const at = parseSpellClasses(game.classes)
    if (at.length === 0) return
    const level = Math.min(...at.map((p) => p.level))
    out.push({
      page: page.name,
      input: { name: game.name, level, ...(page.effects ? { effects: page.effects } : {}), durationMs: page.durationMs, ...(page.targetType ? { targetType: page.targetType } : {}) }
    })
  })
  return out
}

/** The pages and the fields of each that the game's file contradicts; one fix per page title. */
export function spellFigureFixes(pages: readonly PageSpell[], table: SpellResistTable): SpellFigureFix[] {
  const best = new Map<string, SpellFigureFix | null>()
  for (const { page, input } of pages) {
    const rows = spellFigureDisagreements([input], table)
    const fix = rows.length === 0 ? null : fixOf(page, input.name, rows)
    if (!best.has(page)) {
      best.set(page, fix)
      continue
    }
    // A second page under the title: the one nearer the game's row stands for it.
    const had = best.get(page) ?? null
    if (had !== null && (fix === null || fix.diffs.length < had.diffs.length)) best.set(page, fix)
  }
  return [...best.values()].filter((f): f is SpellFigureFix => f !== null).sort((a, b) => a.page.localeCompare(b.page))
}

function fixOf(page: string, game: string, rows: readonly SpellFigureDisagreement[]): SpellFigureFix {
  const first = rows[0]
  return {
    page,
    ...(game === page ? {} : { game }),
    level: first.level,
    clientId: first.clientId,
    diffs: rows.map((r) => ({ field: r.field, wiki: r.wiki, game: r.client }))
  }
}

let pagesMemo: PageSpell[] | null = null
let memo: { table: SpellResistTable; fixes: SpellFigureFix[] } | null = null

/** The fixes against this spell table, computed once per table object. */
export function spellFigureFixesFor(table: SpellResistTable): SpellFigureFix[] {
  if (memo?.table === table) return memo.fixes
  pagesMemo ??= figurePages((spellsJson as SpellDbFile).spells)
  memo = { table, fixes: spellFigureFixes(pagesMemo, table) }
  return memo.fixes
}
