// D14: a reading names only what the page states and our data knows
// (scripts/sources/questReviewValidate.ts), and the log-evidence filter (D17). Recorded,
// hand-written readings; the page is a cut-down cached quest page (wiki text, not game log).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countNear, evidenceFaults, onPage, pageHaystack, resolverFor, validateReading } from '../scripts/sources/questReviewValidate'
import type { Witness } from '../scripts/sources/questReviewSchema'
import { LENKA_QUEST, LENKA_RULES, LENKA_WIKI, NAMES, lenkaReading } from './questReviewFixtures.mts'

const ctx = { wikitext: LENKA_WIKI, resolves: resolverFor(NAMES, LENKA_QUEST, LENKA_RULES) }

test('a reading of names the page states passes', () => {
  assert.deepEqual(validateReading(lenkaReading(), ctx), { ok: true, unmatched: [] })
})

test('an invented item rejects the whole reading', () => {
  const r = lenkaReading()
  r.handIns.push({ item: 'Voucher Ticket' })
  const v = validateReading(r, ctx)
  assert.equal(v.ok, false)
  assert.deepEqual(v.unmatched, ['item "Voucher Ticket": not on the page'])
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

test('a count must be a number the page states near the item', () => {
  const hay = pageHaystack(LENKA_WIKI)
  assert.ok(countNear(hay, 'Fish Scales', 3))
  assert.ok(countNear(hay, 'Bone Chips', 2), 'a number word counts')
  assert.ok(!countNear(hay, 'Fish Scales', 4))
  const r = lenkaReading()
  r.handIns = [{ item: 'L.S. Pouch', count: 5 }]
  assert.deepEqual(validateReading(r, ctx).unmatched, ['count 5 of "L.S. Pouch": not on the page near it'])
})

test('a name on the page that our data does not know is rejected', () => {
  const r = lenkaReading()
  r.steps[2].npc = 'Oliunea Miltin'
  assert.deepEqual(validateReading(r, ctx).unmatched, ['npc "Oliunea Miltin": not in our data'])
})

test('a name in the log witness counts as on the page', () => {
  const r = lenkaReading()
  r.handIns.push({ item: 'Fishing Pole' })
  r.steps[1].say = 'Toala sent me'
  const witness: Witness = { lines: ['Lenka Stoutheart says, \'Here, a Fishing Pole for your trouble.\''] }
  assert.equal(validateReading({ ...r, prereqQuests: ['Fishing Trip'] }, { ...ctx, witness }).ok, false, 'a quest not on the page fails')
  assert.equal(validateReading(r, { ...ctx, witness }).ok, true)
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
