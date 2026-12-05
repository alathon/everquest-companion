// A KNOWN item an NPC handed over whose wiki page lacks the giver: a Drops "Add giver to page" row on the
// loot row's path, and its Copy as the page with the line added, shown as a diff (owner, 2026-12-05:
// "sure"). The engine's `given` proof rows (gaps_quests.rs `handed_over`) and main's answer of what each
// item page names under |dropsfrom (gapItemMobs.ts) are handed in as they arrive.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { givenProofNames, withGiftUpdates } from '../src/shared/gapGiftUpdates'
import { draftDropsLines, mergeDropsFrom } from '../src/shared/gapDropsFromMerge'
import { fieldAction } from '../src/shared/gapFieldActions'
import { npcGiftOf } from '../src/shared/gapNpcGifts'
import { lineDiff } from '../src/shared/wikiPublish'
import { wikiPageText } from '../src/shared/wikiPage'
import type { GapRow } from '../src/shared/gaps'
import type { ItemMobs } from '../src/shared/gapDrops'

const proof = (name: string, extra: object = {}): GapRow =>
  ({ domain: 'given', name, kinds: ['received'], count: 1, first: '2026-12-05 10:00:00', last: '2026-12-05 10:00:00', details: { samples: ['a line'] }, ...extra }) as unknown as GapRow

const totem = proof('Desecrated Kejaar Totem', { questFacts: { givenBy: { npc: 'Scribe Tolpin', zone: 'Neriak - Foreign Quarter', keywords: ['ready'] }, quests: ['Totem Hunt'] } })
const sack = proof('Sealed Sack', { kinds: ['appraised'], npcGift: { npc: 'Metallurgist Mirakzin', zone: 'The Steamfont Mountains', said: 'favor', after: ['help'], at: '2026-11-17 18:36:30', by: 'words' } })
const item = { domain: 'item', name: 'Unknown Thing', kinds: ['looted'], count: 1, first: '', last: '', details: { samples: [] } } as unknown as GapRow

const mobs = (m: Record<string, string[] | null>): ItemMobs => new Map(Object.entries(m).map(([k, v]) => [k.toLowerCase(), v]))

test('A PAGE THAT LACKS ITS GIVER IS A DROPS ROW; ONE THAT NAMES IT, OR NO ANSWER YET, IS NONE; THE PROOF ROWS GO', () => {
  assert.deepEqual(givenProofNames([item, totem, sack]), ['Desecrated Kejaar Totem', 'Sealed Sack'])
  const itemMobs = mobs({ 'Desecrated Kejaar Totem': ['a ghoul'], 'Sealed Sack': ['Metallurgist Mirakzin'] })
  const { rows, added } = withGiftUpdates([item, totem, sack], { itemMobs, drops: true })
  assert.equal(added, 1)
  assert.deepEqual(
    rows.map((r) => `${r.domain} ${r.name}`),
    ['item Unknown Thing', 'drop Desecrated Kejaar Totem']
  )
  const row = rows[1]
  assert.deepEqual(row.dropsFromUpdate, { page: 'Desecrated Kejaar Totem', giftOnly: true })
  assert.equal(npcGiftOf(row)?.npc, 'Scribe Tolpin')
  assert.deepEqual(row.details.zones?.all, ['Neriak - Foreign Quarter'], 'filed under the giver zone')
  assert.deepEqual(row.details.sources?.entries, [{ name: 'Scribe Tolpin', n: 1 }])
  // Main has not answered, or has no page: nothing yet; Drops not derived: the proof rows still go.
  assert.equal(withGiftUpdates([item, totem], { itemMobs: undefined, drops: true }).added, 0)
  assert.equal(withGiftUpdates([item, totem], { itemMobs: mobs({ 'Desecrated Kejaar Totem': null }), drops: true }).added, 0)
  assert.deepEqual(withGiftUpdates([item, totem], { itemMobs, drops: false }).rows, [item])
  // The giver's catalog page title counts as named.
  const titled = withGiftUpdates([totem], { itemMobs: mobs({ 'Desecrated Kejaar Totem': ['Scribe Tolpin (Neriak)'] }), mobPage: (n) => (n === 'Scribe Tolpin' ? 'Scribe Tolpin (Neriak)' : undefined), drops: true })
  assert.equal(titled.added, 0)
  // No proof row: the same array.
  const none = [item]
  assert.equal(withGiftUpdates(none, { itemMobs, drops: true }).rows, none)
})

test("AN ITEM THAT IS ALSO A LOOT ROW (its page names no mob) IS ONE ROW: the loot row takes the giver", () => {
  const loot = { domain: 'drop', name: 'Desecrated Kejaar Totem', kinds: ['looted'], count: 2, first: '', last: '', details: { samples: [] }, dropsFromUpdate: { page: 'Desecrated Kejaar Totem' } } as unknown as GapRow
  const { rows, added } = withGiftUpdates([loot, totem], { itemMobs: mobs({ 'Desecrated Kejaar Totem': [] }), drops: true })
  assert.equal(added, 0)
  assert.equal(rows.length, 1)
  assert.equal(npcGiftOf(rows[0])?.npc, 'Scribe Tolpin')
  assert.deepEqual(rows[0].dropsFromUpdate, { page: 'Desecrated Kejaar Totem' })
  // Its Copy: the loot lines, then the giver.
  const page = wikiPageText(rows[0], [{ ts: 1, item: 'Desecrated Kejaar Totem', source: 'a ghoul', zone: 'Neriak - Foreign Quarter' }], {})
  assert.equal(page, '|dropsfrom = \n\n[[Neriak - Foreign Quarter]]\n\n* [[a ghoul]]\n* [[Scribe Tolpin]] - Gives it to you when you say "ready"\n')
})

test('THE ROW: its Copy is the giver alone under its zone, its chip says what the page lacks; left out, nothing to add', () => {
  const [row] = withGiftUpdates([totem], { itemMobs: mobs({ 'Desecrated Kejaar Totem': ['a ghoul'] }), drops: true }).rows
  // The page names its mobs already: the loot lines are not repeated.
  const loot = [{ ts: 1, item: 'Desecrated Kejaar Totem', source: 'a ghoul', zone: 'Neriak - Foreign Quarter' }]
  assert.equal(wikiPageText(row, loot, {}), '|dropsfrom = \n\n[[Neriak - Foreign Quarter]]\n\n* [[Scribe Tolpin]] - Gives it to you when you say "ready"\n')
  const chip = fieldAction(row)
  assert.equal(chip?.label, 'Add giver to page')
  assert.match(chip?.why ?? '', /does not name Scribe Tolpin under dropsfrom/)
  const left = { ...row, edit: { noGiver: true } } as GapRow
  assert.equal(fieldAction(left)?.label, 'Giver left out')
  assert.deepEqual(draftDropsLines(wikiPageText(left, loot, {})), [])
})

const PAGE = [
  '{{Classic Era}}',
  '<onlyinclude>{{Itempage',
  '|itemname = Desecrated Kejaar Totem',
  '|statsblock = ',
  'MAGIC ITEM<br>',
  '|dropsfrom = ',
  '',
  '[[Neriak - Foreign Quarter]]',
  '',
  '* [[a ghoul]]',
  '',
  '[[Lake Rathetear|Lake Rathe]]',
  '',
  '* [[a lake goblin]]',
  '',
  '|notes = Someone wrote this.',
  '}}</onlyinclude>',
  '',
  '[[Category:Quest Items]]'
].join('\n')

const GIVER = '|dropsfrom = \n\n[[Neriak - Foreign Quarter]]\n\n* [[Scribe Tolpin]] - Gives it to you when you say "ready"\n'

test('THE MERGE ONLY ADDS: under the zone the page heads, the rest of the page as it was; the diff is the one line', () => {
  const lines = draftDropsLines(GIVER)
  assert.deepEqual(lines, [{ zone: 'Neriak - Foreign Quarter', heading: '[[Neriak - Foreign Quarter]]', subject: 'Scribe Tolpin', line: '* [[Scribe Tolpin]] - Gives it to you when you say "ready"' }])
  const m = mergeDropsFrom(PAGE, lines)
  assert.equal(m.kind, 'merged')
  if (m.kind !== 'merged') return
  assert.equal(m.text, PAGE.replace('* [[a ghoul]]\n', '* [[a ghoul]]\n* [[Scribe Tolpin]] - Gives it to you when you say "ready"\n'))
  assert.deepEqual(m.added, [lines[0].line])
  const changed = lineDiff(PAGE, m.text).filter((l) => l.op !== 'same')
  assert.deepEqual(changed, [{ op: 'add', text: lines[0].line }])
  // Already named: nothing added, the page untouched.
  const again = mergeDropsFrom(m.text, lines)
  assert.deepEqual(again.kind === 'merged' ? [again.added, again.already, again.text === m.text] : [], [[], [lines[0].line], true])
})

test('A ZONE THE FIELD LACKS IS A NEW BLOCK AT ITS END; A PIPED HEADING IS ITS ZONE; NO FIELD GETS ONE; FREE TEXT IS REFUSED', () => {
  const steam = draftDropsLines('|dropsfrom = \n\n[[The Steamfont Mountains]]\n\n* [[Metallurgist Mirakzin]] - Gives it to you when you say "help", then "favor"\n')
  const m = mergeDropsFrom(PAGE, steam)
  assert.ok(m.kind === 'merged' && m.text.includes('* [[a lake goblin]]\n\n[[The Steamfont Mountains]]\n\n* [[Metallurgist Mirakzin]] - Gives it to you when you say "help", then "favor"\n\n|notes = Someone wrote this.'), m.kind === 'merged' ? m.text : m.kind)
  const lake = mergeDropsFrom(PAGE, [{ zone: 'Lake Rathe', subject: 'Fisher Ogg', line: '* [[Fisher Ogg]] - Gives it to you' }])
  assert.ok(lake.kind === 'merged' && lake.text.includes('* [[a lake goblin]]\n* [[Fisher Ogg]] - Gives it to you\n'), lake.kind === 'merged' ? lake.text : lake.kind)
  const bare = '<onlyinclude>{{Itempage\n|itemname = X\n|statsblock = S<br>\n}}</onlyinclude>\n'
  const added = mergeDropsFrom(bare, draftDropsLines(GIVER))
  assert.ok(added.kind === 'merged')
  assert.equal(added.kind === 'merged' ? added.text : '', '<onlyinclude>{{Itempage\n|itemname = X\n|statsblock = S<br>\n|dropsfrom = \n\n[[Neriak - Foreign Quarter]]\n\n* [[Scribe Tolpin]] - Gives it to you when you say "ready"\n}}</onlyinclude>\n')
  const empty = mergeDropsFrom('<onlyinclude>{{Itempage\n|itemname = X\n|dropsfrom = \n|notes = N\n}}</onlyinclude>', draftDropsLines(GIVER))
  assert.equal(empty.kind === 'merged' ? empty.text : '', '<onlyinclude>{{Itempage\n|itemname = X\n|dropsfrom = \n\n[[Neriak - Foreign Quarter]]\n\n* [[Scribe Tolpin]] - Gives it to you when you say "ready"\n|notes = N\n}}</onlyinclude>')
  assert.deepEqual(mergeDropsFrom('A totem. Ask Scribe Tolpin.', draftDropsLines(GIVER)), { kind: 'noTemplate' })
})
