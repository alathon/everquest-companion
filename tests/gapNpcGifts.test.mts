// An item an NPC handed over for a keyword: its giver in the new page's dropsfrom (owner, 2026-12-04: "i
// just talked to an NPC and said specific names and got books but the app doesn't know that"; "you can
// get the rest from my log and my SAY messages"). The game prints no give line, so the lines below are
// the owner's (tests/npcGiftLines.mts), read into the visits and rows the engine serves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GIFT_MS, giftLine, giftWords, lineGift, npcGiftOf, rowGift, withNpcGifts } from '../src/shared/gapNpcGifts'
import { readEdit, resetEdit, tidyEdit } from '../src/shared/gapEdits'
import { zoneBlocks } from '../src/shared/gapDropsFromUpdates'
import { wikiPageText } from '../src/shared/wikiPage'
import type { TalkVisit } from '../src/shared/gapForcedQuests'
import type { GapRow } from '../src/shared/gaps'
import { stampOf } from '../src/shared/gapTimes'
import { KESLER_LINES, MIRAKZIN_LINES, TRANTOR_LINES } from './npcGiftLines.mts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A log stamp as the engine's ms: local wall clock. */
function msOf(line: string): number {
  const m = /^\[\w+ (\w+) (\d+) (\d+):(\d+):(\d+) (\d+)\]/.exec(line)
  if (m === null) throw new Error(`no stamp: ${line}`)
  return new Date(Number(m[6]), MONTHS.indexOf(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])).getTime()
}

const itemRow = (name: string, kind: string, ms: number): GapRow =>
  ({ domain: 'item', name, kinds: [kind], count: 1, first: stampOf(ms), last: stampOf(ms), details: { samples: [] } }) as GapRow

interface Read {
  visits: TalkVisit[]
  rows: GapRow[]
  zone?: string
}

/** One line's part, as gaps_exchanges.rs keeps it: a hail opens a visit, a say or the NPC's line joins the last. */
const READERS: [RegExp, (r: Read, m: RegExpExecArray, ms: number) => void][] = [
  [/^You have entered (.+)\.$/, (r, m) => void (r.zone = m[1])],
  [/^You say, 'Hail, (.+)'$/, (r, m, ms) => void r.visits.push({ id: `${m[1]}@${String(ms)}`, npc: m[1], ...(r.zone === undefined ? {} : { zone: r.zone }), at: stampOf(ms), startMs: ms, endMs: ms, talk: [{ who: 'You', text: `Hail, ${m[1]}`, ms }] })],
  [/^You say, '(.+)'$/, (r, m, ms) => void r.visits.at(-1)?.talk.push({ who: 'You', text: m[1], ms })],
  [/^(.+?) says, '(.+)'$/, (r, m, ms) => void (r.visits.at(-1)?.npc === m[1] && r.visits.at(-1)?.talk.push({ who: m[1], text: m[2], ms }))],
  [
    /^You offered \d+ (.+) to (.+)\.$/,
    (r, m, ms) => {
      const last = r.visits.at(-1)
      if (last?.npc === m[2]) last.offered = [...(last.offered ?? []), m[1]]
      r.rows.push(itemRow(m[1], 'offered', ms))
    }
  ],
  [/^.+ told you, 'I'll give you .+ for the (.+)\.'$/, (r, m, ms) => void r.rows.push(itemRow(m[1], 'appraised', ms))]
]

/** The lines as the engine serves them: its NPC visits and the item rows. */
function read(lines: readonly string[]): Read {
  const r: Read = { visits: [], rows: [] }
  for (const line of lines) {
    const text = line.replace(/^\[[^\]]+\] /, '')
    for (const [re, take] of READERS) {
      const m = re.exec(text)
      if (m === null) continue
      take(r, m, msOf(line))
      break
    }
  }
  return r
}

const giftsOf = (rows: readonly GapRow[]): Record<string, ReturnType<typeof npcGiftOf>> => Object.fromEntries(rows.map((r) => [r.name, npcGiftOf(r)]))

test('THE KESLER BOOKS: each book takes the topic said for it, the say that listed the topics, the zone and the time', () => {
  const { visits, rows } = read(KESLER_LINES)
  const gifts = giftsOf(withNpcGifts(rows, visits))
  const kesler = (said: string, at: string): object => ({ npc: 'Librarian Kesler', zone: 'Paineel', said, after: ['care for any books'], at, by: 'words' })
  assert.deepEqual(gifts, {
    'History of the Hole': kesler('the hole', '2026-12-04 23:20:36'),
    'Old Paineel': kesler('old paineel', '2026-12-04 23:20:47'),
    'History of Paineel': kesler('history of paineel', '2026-12-04 23:21:02'),
    'Underfoot Musings': kesler('the underfoot', '2026-12-04 23:20:56')
  })
  assert.equal(giftLine(gifts['Underfoot Musings']!), 'Given by Librarian Kesler in Paineel when you said "care for any books", then "the underfoot" (2026-12-04 23:20)')
})

test("THE PAGE: Underfoot Musings' new page names its giver under dropsfrom, in the wiki's layout", () => {
  const { visits, rows } = read(KESLER_LINES)
  const book = withNpcGifts(rows, visits).find((r) => r.name === 'Underfoot Musings')!
  const shot = { iconId: 778, valueCopper: 1, statsblock: '\nSize: TINY WT: 0.1<br>\nClass: NONE<br>\nRace: NONE<br>' }
  const page = wikiPageText(book, [], {}, { itemShots: { 'Underfoot Musings': shot }, zoneName: (z) => z })
  assert.equal(
    page,
    [
      '{{Classic Era}}',
      '<onlyinclude>{{Itempage',
      '|itemname = Underfoot Musings',
      '|lucy_img_ID = 778',
      '|merchant_value = 1c',
      '|statsblock = ',
      'Size: TINY WT: 0.1<br>',
      'Class: NONE<br>',
      'Race: NONE<br>',
      '|dropsfrom = ',
      '',
      '[[Paineel]]',
      '',
      '* [[Librarian Kesler]] - Gives it to you when you say "care for any books", then "the underfoot"',
      '',
      '}}</onlyinclude>',
      ''
    ].join('\n')
  )
  // Removed with one click: the page goes back to what the log proves alone.
  const left = wikiPageText({ ...book, edit: { noGiver: true } }, [], {}, { itemShots: { 'Underfoot Musings': shot } })
  assert.ok(!left.includes('dropsfrom'), left)
})

test("THE GIVER'S LINK takes its page title, and follows the zone's droppers", () => {
  const { visits, rows } = read(KESLER_LINES)
  const book = withNpcGifts(rows, visits).find((r) => r.name === 'Old Paineel')!
  const page = wikiPageText(book, [], {}, { mobPage: (n) => (n === 'Librarian Kesler' ? 'Librarian Kesler (Paineel)' : undefined) })
  assert.ok(page.includes('* [[Librarian Kesler (Paineel)]] - Gives it to you when you say "care for any books", then "old paineel"'), page)
  assert.equal(
    zoneBlocks(new Map([['Paineel', ['a library assistant']]]), [{ zone: 'Paineel', npc: 'Librarian Kesler', words: 'Gives it to you when you say "the hole"' }]),
    '\n\n[[Paineel]]\n\n* [[a library assistant]]\n* [[Librarian Kesler]] - Gives it to you when you say "the hole"\n'
  )
})

test('A HAND-OVER THAT NAMES THE ITEM: the Sealed Sack, though the player then handed it back to its giver', () => {
  const { visits, rows } = read(MIRAKZIN_LINES)
  assert.deepEqual(giftsOf(withNpcGifts(rows, visits)), {
    'Sealed Sack': { npc: 'Metallurgist Mirakzin', zone: 'The Steamfont Mountains', said: 'favor', after: ['help'], at: '2026-11-17 18:36:30', by: 'words' }
  })
})

test('A TURN-IN IS NO GIFT: Trantor asked for the tonics the player then handed him', () => {
  const { visits, rows } = read(TRANTOR_LINES)
  assert.deepEqual(giftsOf(withNpcGifts(rows, visits)), { 'Tumpy Tonic': undefined })
})

test('BY TIME: an item that shares no word with any say takes the hand-over before it, and says so', () => {
  const lines = [
    "[Fri Dec 04 20:00:00 2026] You say, 'Hail, Guard Tomin'",
    "[Fri Dec 04 20:00:01 2026] Guard Tomin says, 'Do you need [help]?'",
    "[Fri Dec 04 20:00:03 2026] You say, 'help'",
    "[Fri Dec 04 20:00:03 2026] Guard Tomin says, 'Here you are. Show this to the captain.'",
    "[Fri Dec 04 20:02:00 2026] Klok Koglin told you, 'I'll give you 2 copper for the Tattered Note.'"
  ]
  const { visits, rows } = read(lines)
  const gift = npcGiftOf(withNpcGifts(rows, visits)[0])
  assert.deepEqual(gift, { npc: 'Guard Tomin', said: 'help', after: [], at: '2026-12-04 20:00:03', by: 'order' })
  // A say whose answer hands nothing over pairs nothing by time.
  const asked = read(lines.map((l) => l.replace('Here you are. Show this to the captain.', 'The captain is in the tower.')))
  assert.equal(npcGiftOf(withNpcGifts(asked.rows, asked.visits)[0]), undefined)
})

test('TOO LATE OR TOO EARLY: a first mention past GIFT_MS after the say, or before it, pairs nothing', () => {
  const { visits, rows } = read(KESLER_LINES)
  const book = rows.find((r) => r.name === 'Underfoot Musings')!
  // Past the last say (`history of paineel`), whose hand-over would take it by time.
  const late = { ...book, first: stampOf(msOf(KESLER_LINES[12]) + GIFT_MS + 1000) }
  const early = { ...book, first: '2026-12-04 23:20:00' }
  assert.equal(npcGiftOf(withNpcGifts([late], visits)[0]), undefined)
  assert.equal(npcGiftOf(withNpcGifts([early], visits)[0]), undefined)
})

test('NOT A GIFT: a looted first mention, or an item a give line already names; no visits, the same rows', () => {
  const { visits, rows } = read(KESLER_LINES)
  const looted = rows.map((r) => ({ ...r, kinds: ['looted' as const] }))
  assert.equal(withNpcGifts(looted, visits).filter((r) => npcGiftOf(r) !== undefined).length, 0)
  const given = rows.map((r) => ({ ...r, questFacts: { givenBy: { npc: 'Someone Else' } } }) as GapRow)
  assert.equal(withNpcGifts(given, visits).filter((r) => npcGiftOf(r) !== undefined).length, 0)
  assert.equal(withNpcGifts(rows, []), rows)
  assert.equal(withNpcGifts(rows, undefined), rows)
})

test('THE ONE-CLICK REMOVE is kept by the store and survives Reset; putting it back clears it', () => {
  assert.deepEqual(tidyEdit({ noGiver: true }), { noGiver: true })
  assert.deepEqual(readEdit({ noGiver: true, name: 'X' }), { name: 'X', noGiver: true })
  assert.equal(readEdit({ noGiver: 'yes' }), undefined)
  assert.equal(tidyEdit({ noGiver: undefined }), null)
  assert.deepEqual(resetEdit({ name: 'X', noGiver: true }), { noGiver: true })
  assert.equal(resetEdit({ name: 'X' }), null)
})

// Owner, 2026-12-05 ("sure"): a KNOWN item the engine serves as `given` proof (gaps_quests.rs
// `handed_over`) pairs as an Items row does; its page's Update row is gapGiftUpdates.ts.
test("A KNOWN ITEM'S GIVEN PROOF PAIRS AS AN ITEMS ROW DOES", () => {
  const { visits, rows } = read(KESLER_LINES)
  const proof = rows.map((r) => ({ ...r, domain: 'given' }) as unknown as GapRow)
  const gifts = giftsOf(withNpcGifts(proof, visits))
  assert.equal(gifts['Underfoot Musings']?.said, 'the underfoot')
  assert.equal(Object.values(gifts).filter((g) => g !== undefined).length, 4)
})

// Owner, 2026-12-05 ("sure? your thoughts?"): the give line's giver goes in dropsfrom too, not |notes.
test('A GIVE LINE IS A GIFT OF ITS OWN: its words, or the quest when nothing was said; a guess is none', () => {
  const said = lineGift({ givenBy: { npc: 'Ty`Klerr', zone: 'Neriak - Foreign Quarter', keywords: ['Dorian', 'ready', 'report'] }, quests: ['Alchemical Solution'] })
  assert.deepEqual(said, { npc: 'Ty`Klerr', zone: 'Neriak - Foreign Quarter', said: 'report', after: ['Dorian', 'ready'], at: '', by: 'line', quest: 'Alchemical Solution' })
  assert.equal(giftWords(said!), 'Gives it to you when you say "Dorian", then "ready", then "report"')
  assert.equal(giftLine(said!), 'Given by Ty`Klerr in Neriak - Foreign Quarter when you said "Dorian", then "ready", then "report"')
  const quiet = lineGift({ givenBy: { npc: 'Nikko Canti', zone: 'Lake Nerius' }, quests: ['Something Fishy'] })!
  assert.equal(giftWords(quiet), 'Gives it to you during the [[Something Fishy]] quest')
  assert.equal(giftLine(quiet), 'Given by Nikko Canti in Lake Nerius during Something Fishy')
  assert.equal(giftWords(lineGift({ givenBy: { npc: 'Nikko Canti' } })!), 'Gives it to you')
  assert.equal(lineGift({ givenBy: { npc: 'Dorian G`Wyn', guess: true } }), undefined)
  // A row's giver: the visits' pairing first, else its give line.
  const row = { domain: 'item', name: 'Encoded Missive', kinds: ['received'], questFacts: { givenBy: { npc: 'Ty`Klerr' } } } as unknown as GapRow
  assert.equal(rowGift(row)?.by, 'line')
  assert.equal(rowGift({ ...row, npcGift: { npc: 'X', said: 'y', after: [], at: '', by: 'words' } } as GapRow)?.npc, 'X')
})
