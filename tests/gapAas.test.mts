// Wiki Gaps' AAs tab (src/shared/gapAas.ts): each AA the game (the log, Daybreak's notes, the AA
// window) states otherwise than the wiki's Alternate Advancement page, with what the page says, what
// it should say, the evidence, and the row as the page's table writes it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AA_PAGE, aaGapRows } from '../src/shared/gapAas'
import { AA_CORRECTIONS } from '../src/shared/aaOfficial'
import { GAP_DOMAINS, GAP_DOMAIN_LABELS, gapActions, type GapRow } from '../src/shared/gaps'
import { gapJob } from '../src/shared/gapJob'
import { gapDomainOf } from '../src/shared/gapsViewPrefs'
import { wikiPageText } from '../src/shared/wikiPage'
import type { AaTableRow } from '../src/shared/aaTable.generated'
import type { AASpendEvent } from '../src/shared/types'

const T = Date.parse('2026-11-12T18:00:00')
const spend = (ability: string, rank?: number, cost = 1): AASpendEvent =>
  rank === undefined ? { ts: T, ability, cost } : { ts: T + rank * 1000, ability: `${ability} ${String(rank)}`, cost, rank }
const byName = (rows: GapRow[]): Map<string, GapRow> => new Map(rows.map((r) => [r.name, r]))
const fieldsOf = (r: GapRow | undefined): string[] => (r?.aaFix?.issues ?? []).map((i) => i.field)

const NO_LOG = aaGapRows([])
const ROWS = byName(NO_LOG)

test('the domain is offered as the others are', () => {
  assert.ok(GAP_DOMAINS.includes('aa'))
  assert.equal(GAP_DOMAIN_LABELS.aa, 'AAs')
  assert.equal(gapDomainOf('aa'), 'aa')
})

test('with no log, each correction the page lacks is a row; one row per AA, named as the game names it', () => {
  assert.equal(new Set(NO_LOG.map((r) => r.name)).size, NO_LOG.length, 'one row per name (Done marks and rows key on it)')
  assert.ok(NO_LOG.every((r) => r.domain === 'aa' && r.page === AA_PAGE))
  assert.deepEqual(fieldsOf(ROWS.get('Strike As One')), ['row'])
  assert.equal(ROWS.get('Strike As One')?.aaFix?.issues[0].evidence.length, 2, "the game's list, then Daybreak's 08-25 notes")
  // The page states Rampage's 4 ranks and the notes' rank 2 at 40 since rev 207093: rank 2's price and the window's rank sentences are left.
  assert.deepEqual(fieldsOf(ROWS.get('Rampage')), ['cost', 'text'], "rank 2's price and the window's rank sentences")
  assert.equal(ROWS.get('Unbound Strikethrough'), undefined, 'the page names it as the notes do since rev 205653')
  assert.deepEqual(fieldsOf(ROWS.get('Quick Buff')), ['text', 'text', 'text', 'text'])
  assert.equal(ROWS.get('Pottery Mastery'), undefined, 'the game window shows 3/3, as the page says')
  // The page names its race rows as the game does since 2026-12-03: no rename row is left.
  assert.equal(ROWS.get('Race Reincarnation: Half Elf'), undefined)
  assert.ok(!NO_LOG.some((r) => r.aaFix?.issues.some((i) => i.field === 'name' && /Race Reincarnation/.test(i.should)) === true), 'no race rename')
  assert.deepEqual(fieldsOf(ROWS.get('Race Reincarnation: Drakkin')), ['row'])
  assert.equal(ROWS.get('Race Reincarnation: Race 18')?.aaFix?.placeholder, true)
  assert.deepEqual(fieldsOf(ROWS.get('Turn Summoned')), ['ranks', 'cost', 'timer'], 'one rank at cost 3, timer 112 (Malkil, 2026-12-01)')
  const timer = ROWS.get('Turn Summoned')?.aaFix?.issues.find((i) => i.field === 'timer')
  assert.deepEqual([timer?.says, timer?.should], ['ability timer 5', 'ability timer 112'])
  assert.match(ROWS.get('Turn Summoned')?.aaFix?.wikitext ?? '', /Ability Timer\(s\): 112\. /)
  assert.equal(ROWS.get('War Cry'), undefined, "the owner's window: 108, as the page says since rev 207093")
  assert.equal(ROWS.get('Gather Party'), undefined, 'timer 99 in both windows, as the page says')
  assert.equal(ROWS.get('Fear Resistance'), undefined, 'the game window shows 4/4, as the page says')
})

test('a page that still spells a race row Class Reincarnation (as until 2026-12-03) gets its rename row', () => {
  const old: AaTableRow[] = [
    { section: 'special', name: 'Class Reincarnation: Half Dark Elf', ranks: 3, cost: '', values: ['10%', '20', '30'], text: 'This passive ability will increase the range of your tracking and map awareness by 10%.' },
    { section: 'special', name: 'Class Reincarnation: Monk', ranks: 3, cost: '', values: ['1', '2', '3'], text: 'x', hk: 'Y: z. Refresh 2:00' }
  ]
  const rows = byName(aaGapRows([], old))
  const r = rows.get('Race Reincarnation: Half Dark Elf')
  assert.equal(r?.aaFix?.wikiName, 'Class Reincarnation: Half Dark Elf')
  assert.deepEqual(r?.aaFix?.issues.map((i) => [i.field, i.says, i.should]), [['name', 'Class Reincarnation: Half Dark Elf', 'Race Reincarnation: Half Dark Elf']])
  assert.equal(r?.aaFix?.issues[0].evidence.length, 2, "the game's window, then the /alt list (#26148)")
  assert.equal(rows.get('Class Reincarnation: Monk'), undefined, 'a class row keeps its name')
})

test('a removal the page already shows is no row; one it does not show is', () => {
  assert.equal(ROWS.get('Valiant Steed'), undefined, 'the wiki already says "This AA has been removed."')
  assert.equal(ROWS.get('Abyssal Steed'), undefined)
  const table: AaTableRow[] = [{ section: 'class', class: 'Paladin', name: 'Valiant Steed', ranks: 1, cost: '9', text: 'Summons a unicorn.' }]
  const rows = aaGapRows([], table, AA_CORRECTIONS.filter((c) => c.removed === true))
  assert.equal(rows.length, 1)
  const r = rows[0]
  assert.equal(r.name, 'Valiant Steed')
  assert.deepEqual(r.aaFix?.issues.map((i) => [i.says, i.should]), [['the AA as current', 'the AA marked removed']])
  assert.equal(r.aaFix?.wikitext, '| <s>Valiant Steed</s> || 1 || 9 || <s>Summons a unicorn.</s> This AA has been removed.')
})

test('each row says what the page says, what it should say, and the evidence with its URL', () => {
  const destruction = ROWS.get('Unbound Destruction') as GapRow
  const [ranks] = destruction.aaFix?.issues ?? []
  assert.deepEqual([ranks.field, ranks.says, ranks.should], ['ranks', '3 ranks', '4 ranks'])
  assert.deepEqual(ranks.evidence, ["Daybreak's 2026-12-15 notes: https://www.everquestlegends.com/patch-notes/eql-update-notes-12-15-2026"])
  assert.equal(destruction.details.samples[0], "Page: 3 ranks. Should be: 4 ranks. Evidence: Daybreak's 2026-12-15 notes: https://www.everquestlegends.com/patch-notes/eql-update-notes-12-15-2026.")
  const [cost] = (ROWS.get('Rampage') as GapRow).aaFix?.issues ?? []
  assert.deepEqual([cost.says, cost.should], ['cost 5/?/5/?', 'cost 5/4/5/?'], "the page's ranks 1 and 3, the window's rank 2")
  assert.ok(cost.evidence.includes("the game's AA window and /alternateadv list, 2026-11-25"))
})

test("a row's dates and kinds are its sources'; a second source joins the same issue", () => {
  const rampage = ROWS.get('Rampage') as GapRow
  assert.deepEqual([rampage.first, rampage.last, rampage.kinds], ['2026-11-25', '2026-12-08', ['listed']])
  const strike = ROWS.get('Strike As One') as GapRow
  assert.deepEqual([strike.first, strike.last, [...strike.kinds].sort()], ['2026-08-25', '2026-11-25', ['announced', 'listed']])
  const pbf = ROWS.get('Point Blank Fire') as GapRow
  assert.equal(pbf.aaFix?.issues[0].evidence.length, 2, "the notes, and the game window's Monk combo")
})

test("KUNARK (2026-12-08): each new row and each raised top is a row, with the game's evidence", () => {
  for (const name of ['Energetic Attunement', 'Innate Enlightenment', 'Strikethrough', 'Rabid Bear', 'Virulent Paralysis', 'Living Shield', 'Technique of Master Wu', 'Distant Strike']) {
    assert.deepEqual(fieldsOf(ROWS.get(name)), ['row'], name)
  }
  // On the page since rev 205653 with no description of their own: the game's words are the row.
  for (const name of ['Planar Power', 'Radiant Cure']) assert.deepEqual(fieldsOf(ROWS.get(name)), ['text'], name)
  const pb = ROWS.get('Purify Body')?.aaFix?.issues[0]
  assert.deepEqual([pb?.field, pb?.says, pb?.should], ['ranks', '1 rank', '4 ranks'])
  assert.deepEqual(pb?.evidence, ["the owner's AA window (screenshots), 2026-12-08"])
  // The page states the window's top and price since rev 207093: no row.
  for (const name of ['Burst of Power', 'Area Taunt']) assert.equal(ROWS.get(name), undefined, name)
  const bear = ROWS.get('Rabid Bear') as GapRow
  assert.match(wikiPageText(bear, [], {}), /^\|-\n\| Rabid Bear \|\| 4 \|\| 5\/\?\/\?\/\? \|\| Rabid Bear I, when activated, .* Feral Bite I deals 285 damage\. Ability Timer\(s\): 3\. Requirements: Level 51\/\?\/\?\/\?\.\n$/)
})

test("an Unbound rank's value the page leaves at `?` and the owner's lists print is a row (2026-12-16)", () => {
  const wrath = ROWS.get('Unbound Wrath')
  assert.deepEqual(wrath?.aaFix?.issues.map((i) => i.should), ["the Description gives rank 4's value, 40"])
  assert.match(wrath?.aaFix?.wikitext ?? '', /by 10\/20\/30\/40%\./)
  // Alacrity's rank 4 is missing on the page altogether: the raise and the value make one line.
  const alacrity = ROWS.get('Unbound Alacrity')
  assert.deepEqual(fieldsOf(alacrity), ['ranks', 'cost', 'text'])
  assert.match(alacrity?.aaFix?.wikitext ?? '', /\|\| 4 \|\| 0\/0\/0\/0 \|\| Gives a passive 3\/6\/10\/12% /)
})

test("Copy gives the row in the page's own layout; the chip opens the AA page's editor", () => {
  const strike = ROWS.get('Strike As One') as GapRow
  assert.match(wikiPageText(strike, [], {}), /^\|-\n\| Strike As One \|\| 1 \|\| 6 \|\| This passive ability grants the Beastlord .* Requirements: Level 35\.\n$/)
  const rampage = ROWS.get('Rampage') as GapRow
  assert.match(wikiPageText(rampage, [], {}), /^\| Rampage \|\| 4 \|\| 5\/4\/5\/\? \|\| Ability Activation ID: 109 .*Rank 2: two primary slot combat rounds, refresh 0:09:00\. Rank 3: Level 50, refresh 0:08:30\. Rank 4: Level 55, refresh 0:08:00\. Requirements: Level 30\. Rank 2 Available at level 40 to Warriors and Berserkers\. .*\n$/)
  const drakkin = ROWS.get('Race Reincarnation: Drakkin') as GapRow
  assert.equal(wikiPageText(drakkin, [], {}), '|-\n| Race Reincarnation: Drakkin || ? || ? || ? || \n')
  const [chip] = gapActions(rampage, 'unchecked')
  assert.deepEqual([chip.label, chip.href], ['Fix AA page', 'https://eqlwiki.com/index.php?title=Alternate_Advancement&action=edit'])
  assert.match(chip.why, /^Archetype AAs, row Rampage: cost 5\/4\/5\/\? \(page: cost 5\/\?\/5\/\?\);/)
  assert.equal(gapActions(ROWS.get('Race Reincarnation: Race 18') as GapRow, 'unchecked')[0].label, 'Check AA page')
  assert.equal(gapJob(rampage), 'update')
})

test('the log: an AA the page lacks, with its ranks and costs, dated by its lines', () => {
  const rows = aaGapRows([spend('Mystic Ward', undefined, 3), spend('Mystic Ward', 2, 6)], [], [])
  assert.equal(rows.length, 1)
  const r = rows[0]
  assert.deepEqual([r.name, r.kinds, r.count, r.aaFix?.section, r.aaFix?.wikiName], ['Mystic Ward', ['trained'], 2, null, null])
  assert.equal(r.aaFix?.wikitext, '|-\n| Mystic Ward || 2 || 3/6 || ')
  assert.deepEqual(r.aaFix?.issues[0].evidence, ['Your log: Mystic Ward rank 2, 2026-11-12'])
  assert.deepEqual([r.first, r.last], ['2026-11-12 18:00:00', '2026-11-12 18:00:02'])
})

test('the log: a name the page spells otherwise (a near match), and a rank above the page count', () => {
  const table: AaTableRow[] = [
    { section: 'general', name: 'Fear Resistence', ranks: 4, cost: '2/4/6/9', text: 'x' },
    { section: 'general', name: 'Combat Fury', ranks: 4, cost: '1/2/3/4', text: 'y. Requirements: Level 1.' }
  ]
  const rows = byName(aaGapRows([spend('Fear Resistance'), spend('Combat Fury', 5, 6)], table, []))
  const fear = rows.get('Fear Resistance')
  assert.deepEqual(fear?.aaFix?.issues.map((i) => [i.field, i.says, i.should]), [['name', 'Fear Resistence', 'Fear Resistance']])
  assert.equal(fear?.aaFix?.wikitext, '| Fear Resistance || 4 || 2/4/6/9 || x')
  const fury = rows.get('Combat Fury')
  assert.deepEqual(fury?.aaFix?.issues.map((i) => [i.says, i.should]), [['4 ranks', '5 ranks, cost 1/2/3/4/6']])
  assert.equal(fury?.aaFix?.wikitext, '| Combat Fury || 5 || 1/2/3/4/6 || y. Requirements: Level 1.')
})

test('the log joins a correction of the same AA as more evidence, never a second row', () => {
  // Purify Body: the page's 1 rank, the window's 4 (Rampage was this example until the page stated its 4 ranks, rev 207093).
  const rows = aaGapRows([spend('Purify Body'), spend('Purify Body', 2, 9), spend('Turn Summoned', undefined, 3), spend('Strike As One', undefined, 6)])
  const by = byName(rows)
  assert.equal(new Set(rows.map((r) => r.name)).size, rows.length)
  assert.ok(by.get('Purify Body')?.aaFix?.issues[0].evidence.some((e) => e.startsWith('Your log: Purify Body rank 2')))
  assert.ok(by.get('Purify Body')?.kinds.includes('trained'))
  assert.ok(by.get('Turn Summoned')?.aaFix?.issues.some((i) => i.evidence.some((e) => e.startsWith('Your log: Turn Summoned'))))
  assert.ok(by.get('Strike As One')?.aaFix?.issues[0].evidence.some((e) => e.startsWith('Your log: Strike As One rank 1')))
})

test("the Special AAs header is one row (timer 90, refresh 2 minutes); the class rows' notes add none", () => {
  const head = ROWS.get('Special AAs header') as GapRow
  assert.deepEqual(head.aaFix?.issues.map((i) => [i.field, i.says]), [['header', 'HK Share CoolDown on 90sec timer']])
  assert.match(head.aaFix?.issues[0].should ?? '', /share ability timer 90; each refreshes in 2 minutes \(seen on Warrior, Monk, Shaman\)/)
  assert.equal(wikiPageText(head, [], {}), '! Name !! Ranks I !! Rank II !! Rank III !! Description !! HK (shared ability timer 90, refresh 2:00)\n')
  assert.match(gapActions(head, 'unchecked')[0].why, /^The Special AAs table header: /)
  assert.equal(ROWS.get('Class Reincarnation: Warrior'), undefined)
})

test("Completionist: the wiki's row lacks rank 3's hotkey, so Wiki Gaps lists it; the client-file tags add no row", () => {
  const comp = NO_LOG.find((r) => r.name === 'Reincarnation: Class Completionist')
  assert.deepEqual(comp?.aaFix?.issues.map((i) => i.field), ['hk', 'name'], 'and its Kunark name (#26200)')
  assert.equal(comp?.aaFix?.wikiName, 'Reincarnation: Completionist')
  assert.match(comp?.aaFix?.issues[0].should ?? '', /Improved Ranger Gate/)
  assert.ok(!NO_LOG.some((r) => r.name === 'Class Reincarnation: Warrior'), 'tab-only sources stay off Wiki Gaps')
})
