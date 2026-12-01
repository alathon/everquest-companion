// Wiki Gaps' Spell figures rows (src/main/gapSpellFigures.ts, src/shared/gapSpellFigures.ts; fork #13,
// owner 2026-11-30: "we need incorrect spell information to be in the wiki gaps tab also").
//
// THE CLAIM UNDER TEST: one row per spell page, each differing field as `wiki X → game Y` (`not on the
// page` for a line the page lacks), the level they were read at, the page's link; a title shared by
// two pages is one row (the nearer page, none when one agrees); a removed spell is no row; the answer
// is worked out once per table; with no table the tab says why. Rows are invented in the shapes of
// the spells they are named after: nothing from the game's file.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SpellResistInfo, SpellResistTable } from '../src/shared/resistTypes'
import type { SpellEntry } from '../src/shared/types'
import { figurePages, spellFigureFixes, spellFigureFixesFor } from '../src/main/gapSpellFigures'
import { figureDiffText, figureRowText, spellFigureGapRows, spellFigureNotice, spellFigureText, type SpellFigureFix } from '../src/shared/gapSpellFigures'
import { gapActions, GAP_DOMAINS } from '../src/shared/gaps'
import { gapJob } from '../src/shared/gapJob'
import { wikiPageText } from '../src/shared/wikiPage'

const row = (id: number, extra: Partial<SpellResistInfo>): SpellResistInfo => ({ id, axis: null, resistAdj: 0, castMs: 3000, targetType: 5, ...extra })

const TABLE: SpellResistTable = {
  // Plague's shape: 97 + level a tick (cap 156) for 13 ticks, 144 once.
  'test pox': row(32, {
    hp: [
      { base: -97, max: 156, calc: 102, perTick: true },
      { base: -144, max: 144, calc: 100, perTick: false }
    ],
    hpDuration: { formula: 10, value: 13 }
  }),
  // Odium's shape: a per-tick slot the page has no line for.
  'test odium': row(4093, { hp: [{ base: -217, max: 325, calc: 103, perTick: true }], hpDuration: { formula: 7, value: 5 } }),
  // One title, two spells (Greater Healing's case): the game's row is the heal of 300.
  'test mend': row(9, { targetType: 5, hp: [{ base: 300, max: 300, calc: 100, perTick: false }] })
}

const entry = (name: string, classes: string, effects: string[], durationMs: number | null = null): SpellEntry =>
  ({ name, classes, effects, durationMs, illusion: false }) as SpellEntry

const SPELLS: SpellEntry[] = [
  entry('Test Pox', '* Shaman - Level 49 * Necromancer - Level 52', ['Increase Disease Counter by 9', 'Decrease Hitpoints by 55 per tick', 'Decrease HP when cast by 60'], 78_000),
  entry('Test Odium', '* Shaman - Level 43', ['Increase Curse Counter by 8'], 30_000),
  entry('Test Mend', '* Cleric - Level 20', ['Increase Hitpoints by 300']),
  entry('Test Mend', '* Druid - Level 34', ['Increase Hitpoints by 280']),
  entry('Test NPC Only', 'This spell is cast by NPCs only.', ['Decrease Hitpoints by 10'])
]

test('ONE ROW PER PAGE: each differing field at the gain level, the client id; a page line the game lacks is `not on the page`', () => {
  const fixes = spellFigureFixes(figurePages(SPELLS), TABLE)
  assert.deepEqual(fixes, [
    { page: 'Test Odium', level: 43, clientId: 4093, diffs: [{ field: 'damagePerTick', wiki: null, game: 303 }] },
    {
      page: 'Test Pox',
      level: 49,
      clientId: 32,
      diffs: [
        { field: 'damagePerTick', wiki: 55, game: 146 },
        { field: 'damageOnce', wiki: 60, game: 144 }
      ]
    }
  ])
})

test('A TITLE TWO PAGES SHARE IS ONE ROW, AND NONE WHEN ONE OF THEM AGREES WITH THE GAME', () => {
  const fixes = spellFigureFixes(figurePages(SPELLS), TABLE)
  assert.equal(fixes.some((f) => f.page === 'Test Mend'), false)
  // Both pages wrong: the nearer one stands for the title.
  const both = [entry('Test Mend', '* Cleric - Level 20', ['Increase Hitpoints by 290']), entry('Test Mend', '* Druid - Level 34', ['Increase Hitpoints by 100 per tick', 'Increase Hitpoints by 280'], 24_000)]
  const one = spellFigureFixes(figurePages(both), TABLE)
  assert.equal(one.length, 1)
  assert.deepEqual(one[0].diffs, [{ field: 'healOnce', wiki: 290, game: 300 }])
})

test('A SPELL NO CLASS GAINS IS NOT COMPARED; THE ANSWER IS KEPT PER TABLE OBJECT', () => {
  assert.equal(figurePages(SPELLS).some((p) => p.page === 'Test NPC Only'), false)
  // The committed catalog against an empty table: nothing, and the same array on a second ask.
  const empty: SpellResistTable = {}
  const a = spellFigureFixesFor(empty)
  assert.deepEqual(a, [])
  assert.equal(spellFigureFixesFor(empty), a)
  assert.notEqual(spellFigureFixesFor({}), a)
})

const FIX: SpellFigureFix = {
  page: 'Plague',
  level: 49,
  clientId: 32,
  diffs: [
    { field: 'damagePerTick', wiki: 55, game: 146 },
    { field: 'damageOnce', wiki: 60, game: 144 },
    { field: 'durationSec', wiki: 78, game: 1200 }
  ]
}

test('THE ROW: `wiki X → game Y`, the level, the page link; most differences first', () => {
  assert.equal(figureDiffText({ field: 'damagePerTick', wiki: null, game: 303 }), 'Damage per tick: not on the page → game 303')
  assert.equal(figureDiffText({ field: 'durationSec', wiki: 78, game: 1200 }), 'Duration: wiki 78 s → game 1,200 s')
  const odium: SpellFigureFix = { page: 'Odium', level: 43, clientId: 4093, diffs: [{ field: 'damagePerTick', wiki: null, game: 303 }] }
  const rows = spellFigureGapRows([odium, FIX])
  assert.deepEqual(
    rows.map((r) => [r.domain, r.name, r.count, r.page]),
    [
      ['figure', 'Plague', 3, 'Plague'],
      ['figure', 'Odium', 1, 'Odium']
    ]
  )
  assert.deepEqual(rows[0].details.samples, ['Read at level 49.', 'Damage per tick: wiki 55 → game 146', 'Damage when cast: wiki 60 → game 144', 'Duration: wiki 78 s → game 1,200 s'])
  assert.equal(figureRowText(odium), 'at L43: Damage per tick: not on the page → game 303')
  assert.ok(GAP_DOMAINS.includes('figure'))
  // An update to a page that exists; its chip opens the page, its tooltip names every difference.
  assert.equal(gapJob(rows[0]), 'update')
  const [chip] = gapActions(rows[0], 'unchecked')
  assert.equal(chip.href, 'https://eqlwiki.com/Plague')
  assert.match(chip.why, /At level 49 .*Damage per tick: wiki 55 → game 146; Damage when cast: wiki 60 → game 144/)
  // Copy fixes: the page and its link, the level and the spell id, a line per field.
  const text = wikiPageText(rows[0], [], {})
  assert.equal(text, spellFigureText(rows[0]))
  assert.equal(
    text,
    "Plague: https://eqlwiki.com/Plague\nCompared at level 49 with the game's spell file (spell id 32):\n- Damage per tick: wiki 55 → game 146\n- Damage when cast: wiki 60 → game 144\n- Duration: wiki 78 s → game 1,200 s\n"
  )
  assert.match(spellFigureText(spellFigureGapRows([{ ...FIX, page: 'Shock of Frost', game: 'Blast of Cold' }])[0]), /^Shock of Frost \(the game calls it Blast of Cold\): https:\/\/eqlwiki.com\/Shock_of_Frost/)
})

test('NO GAME FILE: THE TAB SAYS SO, AND WHERE IT LOOKED', () => {
  const report = { folder: 'C:/EQ', file: 'spells_us.txt', fallback: false }
  assert.match(spellFigureNotice({ ...report, state: 'missing' }) ?? '', /^No game spell file: no spells_us.txt in C:\/EQ\./)
  assert.match(spellFigureNotice({ ...report, state: 'unloadable' }) ?? '', /could not be read/)
  assert.equal(spellFigureNotice({ ...report, state: 'ok' }), null)
  assert.match(spellFigureNotice(null) ?? '', /Reading/)
})
