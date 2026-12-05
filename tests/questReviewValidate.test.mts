// D14 as amended after the trial (scripts/sources/questReviewValidate.ts, questReviewText.ts):
// on the page is the hard rule, in our data is advisory, an unstated count is dropped; and the
// log-evidence filter (D17). Recorded, hand-written readings; the pages are cut-down cached quest
// pages (wiki text, not game log).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countNear, evidenceFaults, onPage, pageHaystack, resolverFor, validateReading } from '../scripts/sources/questReviewValidate'
import type { Witness } from '../scripts/sources/questReviewSchema'
import { LENKA_QUEST, LENKA_RULES, LENKA_WIKI, NAMES, lenkaReading } from './questReviewFixtures.mts'

const ctx = { wikitext: LENKA_WIKI, resolves: resolverFor(NAMES, LENKA_QUEST, LENKA_RULES) }

test('a reading of names the page states passes, nothing changed', () => {
  const r = validateReading(lenkaReading(), ctx)
  assert.deepEqual(r.validation, { ok: true, unmatched: [], unresolved: [] })
  assert.deepEqual(r.fields.handIns, lenkaReading().handIns)
})

test('a name that is not on the page is an invention: the reading is rejected', () => {
  const r = lenkaReading()
  r.handIns.push({ item: 'Voucher Ticket' })
  const v = validateReading(r, ctx).validation
  assert.equal(v.ok, false)
  assert.deepEqual(v.unmatched, ['item "Voucher Ticket": not on the page'])
})

test('a name on the page that our data does not know is kept and listed as unresolved', () => {
  const r = lenkaReading()
  r.steps[2].npc = 'Oliunea Miltin'
  r.steps[0].zone = "Seafarer's Roost"
  const { validation, fields } = validateReading(r, ctx)
  assert.equal(validation.ok, true)
  assert.deepEqual(validation.unresolved, ['npc "Oliunea Miltin": not in our data', 'zone "Seafarer\'s Roost": not in our data'])
  assert.equal(fields.steps?.[2].npc, 'Oliunea Miltin', 'kept as the page writes it')
})

test('a zone written as a list is checked place by place', () => {
  const page = '== Walkthrough ==\nKill [[a lizardman]] in [[The Feerrott]], [[Rathe Mountains]] or [[Cazic Thule (Zone)|Cazic Thule]].\n'
  const r = { steps: [{ kind: 'kill' as const, text: 'Kill a lizardman', npc: 'a lizardman', zone: 'The Feerrott, Rathe Mountains, Cazic Thule (Zone)' }] }
  const v = validateReading(r, { wikitext: page, resolves: resolverFor(NAMES, LENKA_QUEST, {}) }).validation
  assert.equal(v.ok, true, v.unmatched.join('\n'))
  const bad = { steps: [{ ...r.steps[0], zone: 'The Feerrott, Lake Rathetear' }] }
  assert.deepEqual(validateReading(bad, { wikitext: page, resolves: resolverFor(NAMES, LENKA_QUEST, {}) }).validation.unmatched, ['zone "Lake Rathetear": not on the page'])
})

test('a name present only as a link target or a link label is on the page', () => {
  const hay = pageHaystack("Go to [[Freeport|West Freeport]] and loot [[Bunker_Cell_1|Bunker Cell #1]]. Turn in 4x [[Drom's Champagne]]s.")
  for (const name of ['Freeport', 'West Freeport', 'Bunker Cell 1', 'Bunker Cell #1', "Drom's Champagne", "drom's champagne"]) assert.ok(onPage(hay, name), name)
  assert.ok(!onPage(hay, 'Champagne Flute'))
  assert.ok(!onPage(hay, 'Port'), 'a word inside another word is no match')
})

test("the wiki's leading article is allowed either way", () => {
  const hay = pageHaystack('Obtain [[A Spider Venom Sac]] and give it to [[Merko Quetalis]].')
  assert.ok(onPage(hay, 'Spider Venom Sac'))
  assert.ok(onPage(hay, 'a spider venom sac'))
  assert.ok(onPage(pageHaystack('Loot the Glowing Sword Hilt.'), 'The Glowing Sword Hilt'))
})

test('a count is stated in the sentence or list line that names the item, or in the list lead-in', () => {
  assert.ok(countNear(LENKA_WIKI, 'Fish Scales', 3))
  assert.ok(countNear(LENKA_WIKI, 'Bone Chips', 2), 'a number word counts')
  assert.ok(!countNear(LENKA_WIKI, 'Fish Scales', 4))
  const runes = "Hand the four Runes in and receive a [[Clay Bracelet]]:\n* [[Rune of Clay]]\n* [[Rune of Earth]]\n"
  assert.ok(countNear(runes, 'Rune of Clay', 4), 'the lead-in line of the list')
  assert.ok(countNear('** Turn in [[Note]] and both [[Token of Truth]]s to Merko.', 'Token of Truth', 2), '"both" is two')
  assert.ok(countNear('Bring a pair of [[Bat Wing]]s.', 'Bat Wing', 2), '"a pair" is two')
  assert.ok(countNear('Give all four [[Lucky Coin]]s to him.', 'Lucky Coin', 4))
  assert.ok(!countNear('Collect [[Bat Wing]]s in the forest. Then bring 4 to Tom.', 'Bat Wing', 4), 'another sentence of the line is not the item\'s')
})

test('a count the page does not state is dropped from that entry, not a rejection', () => {
  const r = lenkaReading()
  r.handIns = [{ item: 'L.S. Pouch', count: 5 }, { item: 'Fish Scales', count: 3 }]
  const { validation, fields } = validateReading(r, ctx)
  assert.equal(validation.ok, true)
  assert.deepEqual(validation.unresolved, ['count 5 of "L.S. Pouch": not stated with it on the page, dropped'])
  assert.deepEqual(fields.handIns, [{ item: 'L.S. Pouch' }, { item: 'Fish Scales', count: 3 }])
})

test('a name in the log witness counts as on the page', () => {
  const r = lenkaReading()
  r.handIns.push({ item: 'Fishing Pole' })
  r.steps[1].say = 'Toala sent me'
  const witness: Witness = { lines: ["Lenka Stoutheart says, 'Here, a Fishing Pole for your trouble.'"] }
  assert.equal(validateReading({ ...r, prereqQuests: ['Fishing Trip'] }, { ...ctx, witness }).validation.ok, false, 'a quest not on the page fails')
  assert.equal(validateReading(r, { ...ctx, witness }).validation.ok, true)
})

test('evidence: dialogue, says, trade, loot, task and faction lines may be quoted', () => {
  const lines = [
    "[Tue Dec 02 20:01:02 2026] You say, 'Hail, Lenka Stoutheart'",
    "[Tue Dec 02 20:01:03 2026] Lenka Stoutheart says, 'You found my pouch!'",
    '[Tue Dec 02 20:01:04 2026] You have been given: Snapped Pole',
    '[Tue Dec 02 20:01:04 2026] You complete the trade with Lenka Stoutheart.',
    '--You have looted a L.S. Pouch.--',
    'Your faction standing with Steel Warriors got better.',
    "You have been assigned the task 'Lenka's Pouch'."
  ]
  assert.deepEqual(evidenceFaults(lines, { lines }, ['Lenka Stoutheart']), [])
})

test("evidence: another player's chat is never quoted", () => {
  const chat = [
    "Soandso tells you, 'meet me at the docks'",
    "Soandso tells the group, 'pouch is in the basement'",
    "Soandso tells the guild, 'lol'",
    "Soandso shouts, 'LFG'",
    "Soandso says out of character, 'wts'",
    "Soandso auctions, 'WTS L.S. Pouch'",
    "Soandso tells general:1, 'hi'",
    "Soandso says, 'hand it to Lenka'",
    'Soandso has joined the group.'
  ]
  const faults = evidenceFaults(chat, { lines: chat }, ['Lenka Stoutheart'])
  assert.equal(faults.length, chat.length, faults.join('\n'))
  assert.match(faults[7], /no NPC of this quest/)
  assert.deepEqual(evidenceFaults(["You say, 'Toala sent me'"], { lines: [] }, []), ['evidence "You say, \'Toala sent me\'": not a line of the witness file'])
})

// ---- a step's faction changes and warn (plan D20) -----------------------------------------------

const FAC_WIKI = `${LENKA_WIKI}\n* Your faction standing with [[Steel Warriors]] has been adjusted by 5.\n`
const facCtx = { wikitext: FAC_WIKI, resolves: resolverFor(NAMES, LENKA_QUEST, LENKA_RULES) }

test('a faction a step names must be on the page: the hard rule, like any name', () => {
  const r = lenkaReading()
  r.steps[1].factions = [{ faction: 'Steel Warriors', up: true, amount: 5 }]
  assert.deepEqual(validateReading(r, facCtx).validation, { ok: true, unmatched: [], unresolved: [] })
  r.steps[1].factions.push({ faction: 'Knights of Truth', up: false })
  assert.deepEqual(validateReading(r, facCtx).validation.unmatched, ['faction "Knights of Truth": not on the page'])
})

test("an amount the page does not state with the faction, or signed against the direction, is dropped and listed", () => {
  const r = lenkaReading()
  r.steps[1].factions = [{ faction: 'Steel Warriors', up: true, amount: 7 }]
  const v = validateReading(r, facCtx)
  assert.equal(v.validation.ok, true)
  assert.deepEqual(v.fields.steps?.[1].factions, [{ faction: 'Steel Warriors', up: true }])
  assert.deepEqual(v.validation.unresolved, ['amount 7 of faction "Steel Warriors": not stated with it on the page, dropped'])
  r.steps[1].factions = [{ faction: 'Steel Warriors', up: false, amount: 5 }]
  assert.deepEqual(validateReading(r, facCtx).fields.steps?.[1].factions, [{ faction: 'Steel Warriors', up: false }])
})

test("a warn is the page's own words, at most 120 characters: an invented one is dropped and listed, the reading stands", () => {
  const r = lenkaReading()
  r.steps[1].warn = "Lenka Stoutheart, at the Seafarer's Roost in East Freeport"
  assert.deepEqual(validateReading(r, facCtx).validation, { ok: true, unmatched: [], unresolved: [] })
  r.steps[1].warn = 'The dragon breathes fire on anyone nearby'
  const v = validateReading(r, facCtx)
  assert.equal(v.validation.ok, true)
  assert.equal(v.fields.steps?.[1].warn, undefined)
  assert.match(v.validation.unresolved[0], /^warn "The dragon breathes fire on anyone nearby": not the page's words \(dragon, breathes, fire\), dropped$/)
  r.steps[1].warn = `Lenka ${'Stoutheart '.repeat(12)}`
  assert.match(validateReading(r, facCtx).validation.unresolved[0], /longer than 120 characters, dropped$/)
})

test("a note is held to the warn's bar: the page's own words, at most 120 characters, else dropped and listed", () => {
  const r = lenkaReading()
  r.steps[1].note = "at the Seafarer's Roost in East Freeport"
  const ok = validateReading(r, facCtx)
  assert.deepEqual(ok.validation, { ok: true, unmatched: [], unresolved: [] })
  assert.equal(ok.fields.steps?.[1].note, "at the Seafarer's Roost in East Freeport")
  r.steps[1].note = 'only while the moon is full'
  const v = validateReading(r, facCtx)
  assert.equal(v.validation.ok, true)
  assert.equal(v.fields.steps?.[1].note, undefined)
  assert.match(v.validation.unresolved[0], /^note "only while the moon is full": not the page's words \(only, while, moon\), dropped$/)
})
