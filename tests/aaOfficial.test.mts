// The game's corrections over the wiki's AA table (src/shared/aaOfficial.ts): Daybreak's notes and
// the game's AA window win; the generated table stays the wiki cache's mirror.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AA_CORRECTIONS, AA_ROWS, aaFactSources, aaMarks, applyAaCorrections, type AaRow } from '../src/shared/aaOfficial'
import { aaKey, aaPointsSpent, aaRankOf, rankAas } from '../src/shared/aaRanks'
import { aaRequirements } from '../src/shared/aaGranted'
import { aaActivation } from '../src/shared/aaLinks'
import { AA_TABLE, type AaTableRow } from '../src/shared/aaTable.generated'
import type { AASpendEvent } from '../src/shared/types'

const T = Date.parse('2026-11-12T18:00:00')
const spend = (ability: string, rank?: number, cost = 1): AASpendEvent =>
  rank === undefined ? { ts: T, ability, cost } : { ts: T + rank, ability: `${ability} ${String(rank)}`, cost, rank }
const row = (name: string, cls?: string): AaRow => {
  const hit = AA_ROWS.find((r) => r.name === name && (cls === undefined || r.class === cls))
  assert.ok(hit, name)
  return hit
}
const fields = (r: AaRow): string[] => (r.marks ?? []).map((m) => m.field)

test('the generated table is untouched: the wiki cache still says what it said', () => {
  assert.equal(AA_TABLE.find((r) => r.name === 'Rampage')?.ranks, 1)
  assert.ok(AA_TABLE.some((r) => r.name === 'Unbounded Strikethrough'))
  assert.ok(!AA_TABLE.some((r) => r.name === 'Strike As One'))
})

test('Strike As One: a new Beastlord row, cost 6, in the class table in name order', () => {
  const r = row('Strike As One', 'Beastlord')
  assert.deepEqual([r.section, r.ranks, r.cost, fields(r)], ['class', 1, '6', ['row']])
  assert.equal(r.text, "This passive ability grants the Beastlord a chance on hit to increase their Warder's chance to flurry by 30% for 12 seconds. Requirements: Level 35.")
  const beast = AA_ROWS.filter((x) => x.class === 'Beastlord').map((x) => x.name)
  assert.deepEqual(beast.slice(-3), ['Playing Possum', 'Strike As One', 'Unbound Ferocity'])
})

test('Rampage: 2 ranks (notes), rank 2 costs 4 (the game window), rank 2 at level 40', () => {
  const r = row('Rampage')
  assert.deepEqual([r.ranks, r.cost], [2, '5/4'])
  assert.match(r.text, /Rank 2: Level 40, Warriors and Berserkers\. Requirements: Level 30\.$/)
  assert.deepEqual(fields(r), ['ranks', 'text', 'cost'])
  assert.equal(aaMarks(r, 'ranks')[0].tip, "Daybreak's 2026-10-22 notes: rank 2 at level 40 for Warriors and Berserkers.")
  assert.equal(aaPointsSpent(rankAas([spend('Rampage'), spend('Rampage', 2, 4)], {})).unknown, 0, 'rank 2 is priced')
})

test('Valiant and Abyssal Steed: removed, out of the points and the pickers; a log rank still shows', () => {
  for (const [name, cls] of [['Valiant Steed', 'Paladin'], ['Abyssal Steed', 'Shadow Knight']]) {
    assert.equal(row(name, cls).removed, '2026-09-01')
  }
  const picked = rankAas([], { 'Valiant Steed': 1 })
  assert.equal(aaRankOf(picked, 'Valiant Steed'), 0, 'a pick is not taken')
  const logged = rankAas([spend('Valiant Steed', undefined, 9), spend('Holy Steed', undefined, 5)], {})
  const steed = logged.find((r) => r.key === 'Valiant Steed')
  assert.deepEqual([steed?.rank, steed?.source], [1, 'log'], 'the log wins')
  const paladin = logged.filter((r) => r.row.class === 'Paladin')
  assert.equal(aaPointsSpent(paladin).points, 5, 'Holy Steed only: the 9 were refunded')
})

test('Unbound Strikethrough: renamed by the notes, so the log matches it exactly, not as a near name', () => {
  const r = row('Unbound Strikethrough', 'Ranger')
  assert.deepEqual(fields(r), ['name'])
  assert.ok(!AA_ROWS.some((x) => x.name === 'Unbounded Strikethrough'))
  const ranked = rankAas([spend('Unbound Strikethrough'), spend('Unbound Strikethrough', 2)], {})
  const hit = ranked.find((x) => x.key === 'Unbound Strikethrough')
  assert.deepEqual([hit?.rank, hit?.wikiName, hit?.unlisted], [2, null, false])
  assert.equal(ranked.filter((x) => x.unlisted).length, 0)
})

test('Quick Buff: the four rules, before Requirements, one mark each', () => {
  const r = row('Quick Buff')
  assert.match(r.text, /left\. It cannot be used in combat\. It turns off any invocation and restores it after\. It does not cast lull or pacify spells\. Its timer resets on death\. Requirements: Level 1\.$/)
  const marks = aaMarks(r, 'text')
  assert.equal(marks.length, 4)
  assert.deepEqual(marks.map((m) => m.date), ['2026-05-28', '2026-07-14', '2026-07-28', '2026-09-15'])
})

test("Point Blank Fire names its classes; Pottery Mastery keeps the wiki's three ranks", () => {
  assert.match(row('Point Blank Fire').text, /Rangers, Rogues, Monks and Berserkers get it automatically\. Requirements: Level 1$/)
  const pot = row('Pottery Mastery')
  assert.deepEqual([pot.ranks, pot.cost], [3, '2/4/6'], 'the game window shows 3/3')
})

test('race rows take the game name; Drakkin is added; Race 18 (a placeholder) stays off the tab', () => {
  assert.ok(AA_ROWS.some((r) => r.name === 'Race Reincarnation: Half Elf'))
  assert.ok(!AA_ROWS.some((r) => r.name === 'Class Reincarnation: Half Elf'))
  assert.ok(AA_ROWS.some((r) => r.name === 'Class Reincarnation: Monk'), 'a class row keeps its name')
  const drakkin = row('Race Reincarnation: Drakkin')
  assert.deepEqual([drakkin.section, drakkin.ranks, drakkin.values], ['special', 3, ['?', '?', '?']])
  assert.equal(aaKey(drakkin), 'Race Reincarnation: Drakkin')
  assert.ok(!AA_ROWS.some((r) => r.name.endsWith('Race 18')))
  assert.equal(aaRankOf(rankAas([], {}, ['Human', 'Human']), 'Race Reincarnation: Human'), 2, 'the cap still reads it')
})

test("Half Dark Elf: the game's /alt list (2026-11-29, #26148) confirms the wiki's row, already named as the game names it", () => {
  assert.ok(AA_TABLE.some((x) => x.name === 'Race Reincarnation: Half Dark Elf'), 'the wiki took the game name on 2026-12-03')
  const r = row('Race Reincarnation: Half Dark Elf')
  assert.equal(r.text, 'This passive ability will increase the range of your tracking and map awareness by 10%.')
  assert.deepEqual([r.section, r.ranks, r.marks], ['special', 3, undefined], 'the rename changes nothing now; no second row is added')
  assert.equal(AA_ROWS.filter((x) => x.name.endsWith('Half Dark Elf')).length, 1)
  const c = AA_CORRECTIONS.find((x) => x.name === 'Race Reincarnation: Half Dark Elf' && x.confirms === true)
  assert.deepEqual([c?.confirms, c?.source.date], [true, '2026-11-29'])
  assert.ok(aaFactSources(r).some((f) => f.field === 'text' && f.by === 'game' && f.tip.includes('#26148')), "the /alt list backs the row's words")
})

test('a race row the page still spells Class Reincarnation (as until 2026-12-03) takes the game name', () => {
  const old: AaTableRow[] = [
    { section: 'special', name: 'Class Reincarnation: Half Elf', ranks: 3, cost: '', values: ['3', '6', '9'], text: 'This passive ability increases your base stat caps and all resists by 3.' },
    { section: 'special', name: 'Class Reincarnation: Monk', ranks: 3, cost: '', values: ['1', '2', '3'], text: 'x', hk: 'Y: z' }
  ]
  const rows = applyAaCorrections(old)
  const half = rows.find((r) => r.name === 'Race Reincarnation: Half Elf')
  assert.ok(half, 'renamed')
  assert.deepEqual([fields(half), half.values, half.hk], [['name'], ['3', '6', '9'], undefined], 'only the name changes; no hotkey')
  assert.equal(aaKey(old[0]), 'Race Reincarnation: Half Elf')
  assert.ok(rows.some((r) => r.name === 'Class Reincarnation: Monk'), 'a class row keeps its name')
  assert.ok(!rows.some((r) => r.name === 'Class Reincarnation: Half Elf'))
  assert.ok(aaFactSources(half).some((f) => f.field === 'text' && f.by === 'client'), "the client files still back the race line's words")
})

test("Turn Summoned (Malkil, 2026-12-01): one rank at cost 3; the wiki's rank 2 needs level 59, past the cap", () => {
  assert.deepEqual([AA_TABLE.find((r) => r.name === 'Turn Summoned')?.ranks, AA_TABLE.find((r) => r.name === 'Turn Summoned')?.cost], [3, '3/6/?'], 'the wiki cache is untouched')
  const r = row('Turn Summoned', 'Magician')
  assert.deepEqual([r.ranks, r.cost, fields(r)], [1, '3', ['ranks', 'cost', 'timer']], 'and its timer, 112 (the test below)')
  assert.equal(aaMarks(r, 'ranks')[0].date, '2026-12-01')
  assert.match(aaMarks(r, 'ranks')[0].tip, /level 59/)
  // A rank-1 holder is maxed: 3 points, nothing left to buy.
  assert.deepEqual(aaPointsSpent(rankAas([spend('Turn Summoned', undefined, 3)], {})).unknown, 0)
  assert.equal(rankAas([spend('Turn Summoned', undefined, 3)], {}).find((x) => x.key === 'Turn Summoned')?.max, 1)
  // Its level reads again: the rank-2 sentence is about a rank the row no longer has.
  assert.deepEqual(aaRequirements(r)?.levels, [45])
  assert.equal(aaRequirements({ ...r, ranks: 3 }), null, 'with three ranks the sentence still cannot be placed')
})

test('a rank cut applies only while the page counts more; a raise never cuts', () => {
  const c = { name: 'X', source: { by: 'game' as const, date: '2026-12-01', where: 'w' }, tip: 't', maxRanks: 1 }
  const three: AaTableRow = { section: 'general', name: 'X', ranks: 3, cost: '3/6/?', text: 'x' }
  assert.equal(applyAaCorrections([three], [c])[0].ranks, 1)
  assert.deepEqual(applyAaCorrections([{ ...three, ranks: 1 }], [c])[0], { ...three, ranks: 1 }, 'the wiki caught up')
  const special: AaTableRow = { section: 'special', name: 'X', ranks: 3, cost: '', values: ['1', '2', '3'], text: 'x' }
  assert.deepEqual(applyAaCorrections([special], [c])[0].values, ['1'])
  assert.equal(applyAaCorrections([three], [{ ...c, maxRanks: undefined, ranks: 2 }])[0].ranks, 3, 'ranks only raises')
})

test("Fear Resistance keeps 4 ranks in the table; both windows back its ranks (4/4 WAR/MNK, 3/3 RNG/WIZ/MAG)", () => {
  const r = row('Fear Resistance')
  assert.deepEqual([r.ranks, r.cost, r.marks], [4, '2/4/6/9', undefined])
  const ranks = aaFactSources(r).filter((f) => f.field === 'ranks' && f.by === 'game')
  assert.equal(ranks.length, 2)
  assert.ok(ranks.some((f) => f.tip.includes('3/3')) && ranks.some((f) => f.tip.includes('4/4')))
})

test('a correction the page already holds changes nothing (the wiki caught up)', () => {
  const table: AaTableRow[] = [{ section: 'archetype', name: 'Rampage', ranks: 2, cost: '5/4', text: 'x. Rank 2: Level 40. Requirements: Level 30.' }]
  assert.deepEqual(applyAaCorrections(table)[0], table[0])
})

test('each correction names its source and date; each tooltip is one sentence of 7-15 words', () => {
  for (const c of AA_CORRECTIONS) {
    assert.match(c.source.date, /^2026-\d\d-\d\d$/, c.name)
    assert.ok(c.source.by !== 'notes' || c.source.where.startsWith('https://'), c.name)
    const words = c.tip.split(/\s+/).length
    assert.ok(words >= 7 && words <= 15, `${c.name}: ${String(words)} words`)
  }
})

test("class reincarnation rows: the game's hotkey note (refresh 2:00, shared timer 90); race rows none", () => {
  const war = row('Class Reincarnation: Warrior')
  assert.equal(war.hk, 'Thrash: 4 primary-hand combat rounds on everything within 40 ft. Refresh 2:00, shared timer 90; rank 3 keeps its passive.')
  assert.deepEqual(fields(war), ['hk'])
  assert.equal(row('Race Reincarnation: Half Elf').hk?.includes('2:00') ?? false, false)
})

const tags = (r: AaRow): string[] => aaFactSources(r).map((f) => `${f.field}:${f.by}`)

test('class reincarnation lines (2026-11-29): 3 ranks each; the wiki, the client files and the game each tagged', () => {
  const lines = AA_ROWS.filter((r) => r.section === 'special' && r.name.startsWith('Class Reincarnation: '))
  assert.equal(lines.length, 16)
  for (const r of lines) {
    assert.equal(r.ranks, 3, r.name)
    assert.ok(r.hk !== undefined && /^[^:]+: /.test(r.hk), r.name)
    assert.deepEqual(tags(r), ['text:wiki', 'hk:wiki', 'hk:client', 'text:client', 'ranks:game'], r.name)
  }
})

test('race reincarnation lines (2026-11-29): words tagged client files, no hotkey; three seen at 3/3', () => {
  const lines = AA_ROWS.filter((r) => r.section === 'special' && r.name.startsWith('Race Reincarnation: '))
  assert.equal(lines.length, 17, 'the 16 wiki races and Drakkin; Race 18 stays off the tab')
  for (const r of lines) {
    assert.equal(r.hk, undefined, r.name)
    assert.ok(tags(r).includes('text:client'), r.name)
  }
  assert.deepEqual(tags(row('Race Reincarnation: Kerran')), ['text:wiki', 'text:client', 'ranks:game'])
  assert.deepEqual(tags(row('Race Reincarnation: Drakkin')), ['text:client'], 'no wiki text: the row is added')
})

test("Completionist: rank 3's Improved Ranger Gate as the game prints it; rank 1 and 3 values from the game", () => {
  const r = row('Reincarnation: Completionist')
  assert.equal(r.ranks, 3)
  assert.deepEqual(r.values, ['1', '2', '3'])
  assert.match(r.hk ?? '', /^Improved Ranger Gate: "will instantly return you to your bind point\.\.\.\. with a twist": you hit yourself for 100,000,000 points of unresistable damage and are slain\. Refresh 0:02:00, ability timer 90\.$/)
  assert.deepEqual(fields(r), ['hk'])
  assert.deepEqual(tags(r), ['text:wiki', 'hk:client', 'text:game', 'ranks:game'])
})

test('Banestrike: four ranks, as both AA windows show (1/4 and 2/4)', () => {
  const r = row('Banestrike')
  assert.equal(r.ranks, 4)
  assert.deepEqual(tags(r), ['text:wiki', 'ranks:game', 'ranks:game'])
})

test('a plain wiki row gets only its wiki tag', () => {
  assert.deepEqual(tags(row('Adamant Will')), ['text:wiki'])
})

test("Malkil's Class tab on RNG/WIZ/MAG (2026-12-01): every Cur/Max matches the table, each tagged with his window", () => {
  const seen: [string, string, number][] = [
    ["Companion's Fury", 'Magician', 1], ["Conjurer's Efficiency", 'Magician', 5], ['Elemental Form', 'Magician', 1], ["Hunter's Attack Power", 'Ranger', 26],
    ['Improved Familiar', 'Wizard', 1], ['Innate Called Shot', 'Ranger', 1], ['Mana Burn', 'Wizard', 1], ['Quick Evacuation', 'Wizard', 3], ['Strong Root', 'Wizard', 1],
    ['Turn Summoned', 'Magician', 1], ['Unbound Companion', 'Magician', 3], ['Unbound Destruction', 'Wizard', 3], ['Unbound Strikethrough', 'Ranger', 3], ['Weapon Mastery of the Scout', 'Ranger', 3]
  ]
  for (const [name, cls, n] of seen) {
    const r = row(name, cls)
    assert.equal(r.ranks, n, name)
    assert.ok(aaFactSources(r).some((f) => f.field === 'ranks' && f.by === 'game' && f.tip.includes(`${String(n)}/${String(n)}`)), name)
  }
})

test("reuse timer groups (2026-12-01): the game's window over the wiki's Ability Timer(s); the refresh stays", () => {
  const fixed: [string, string | undefined, number, number][] = [
    ['Exodus', undefined, 3, 106], ['Innate Camouflage', undefined, 2, 103], ['Mend Companion', undefined, 2, 104],
    ['Mana Burn', 'Wizard', 7, 115], ['Strong Root', 'Wizard', 2, 105], ['Turn Summoned', 'Magician', 5, 112],
    ['Cannibalization', 'Shaman', 2, 101], ['Area Taunt', 'Warrior', 2, 100], ['War Cry', 'Warrior', 3, 108]
  ]
  for (const [name, cls, wiki, game] of fixed) {
    const page = AA_TABLE.find((r) => r.name === name && (cls === undefined || r.class === cls))
    assert.equal(aaActivation(page?.text ?? '')?.timer, wiki, `${name}: the wiki cache is untouched`)
    const r = row(name, cls)
    assert.equal(aaActivation(r.text)?.timer, game, name)
    assert.equal(aaActivation(r.text)?.refresh, aaActivation(page?.text ?? '')?.refresh, `${name}: the refresh is the wiki's`)
    assert.equal(r.text.replace(/Ability Timer\(s\): \d+/, ''), (page?.text ?? '').replace(/Ability Timer\(s\): \d+/, ''), `${name}: nothing else changes`)
    assert.ok(aaMarks(r, 'timer').length === 1, name)
  }
  assert.match(row('Turn Summoned', 'Magician').text, /^Ability Activation ID: 559 - Refresh Time: 0:05:00 - Ability Timer\(s\): 112\. /, 'his Current Rank panel')
  // The timers both windows show as the wiki has them: no mark.
  for (const name of ['Gather Party', 'Origin', 'Quick Buff', 'Mass Group Buff', 'Rampage', 'Spell Casting Subtlety', "Companion's Fury", 'Elemental Form', 'Improved Familiar', 'Purify Body', 'Dragon Force', 'Heroic Leap']) {
    assert.equal(aaMarks(row(name), 'timer').length, 0, name)
  }
  const plain: AaTableRow[] = [{ section: 'general', name: 'Exodus', ranks: 1, cost: '1', text: 'Ability Activation ID: 43 - Refresh Time: 1:12:00 - Ability Timer(s): 106. x' }]
  assert.deepEqual(applyAaCorrections(plain)[0], plain[0], 'the wiki caught up: no change')
})
