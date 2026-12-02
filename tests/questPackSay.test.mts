// The quest pack's say lines, faction gates and giver positions (scripts/sources/questSay.ts,
// questFactionGate.ts, questInfo.ts) on shapes taken from the committed quest cache. Wiki text, not game log.

import { test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { factionGateOfRow } from '../scripts/sources/questFactionGate'
import { giverLoc, headerFactionGates, headerPrereqs, isEpic, isUnsolved } from '../scripts/sources/questInfo'
import { questWikitext, readQuestPackInputs } from '../scripts/sources/questPackInputs'
import { MAX_REPLY, parseSayLines, shortReply } from '../scripts/sources/questSay'
import { proseHandIns } from '../scripts/sources/questWalkthrough'
import { speechHandIns } from '../scripts/sources/questHandIns'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const inputs = readQuestPackInputs(ROOT)

/** The revision of each cached page these tests were written against: a newer one skips the test (the page may have been reworded). */
const WRITTEN_AT: Record<string, number> = { 'A Job for Nanrum': 173480, 'Hero Bracers Quest': 179116, 'Gnoll Bounty': 174912 }

function cachedPage(t: TestContext, title: string): string | undefined {
  const member = inputs.members.find((m) => m.title === title)
  if (member === undefined || inputs.revs[String(member.pageid)] !== WRITTEN_AT[title]) {
    t.skip(`${title} is not cached at the revision this test was written against`)
    return undefined
  }
  return questWikitext(ROOT, member.pageid) ?? ''
}

const isFaction = (name: string): boolean => ['steel warriors', 'heretics'].includes(name.toLowerCase())

test('A Job for Nanrum: the two say lines, their speaker, the reply cut short, the keyword apart', (t) => {
  const page = cachedPage(t, 'A Job for Nanrum')
  if (page === undefined) return
  const { sayLines, keywords } = parseSayLines(page, ['Basher Nanrum'])
  assert.deepEqual(sayLines.map((s) => [s.npc, s.say]), [
    ['Basher Nanrum', 'Hail, Basher Nanrum'],
    ['Basher Nanrum', 'What job?']
  ])
  assert.match(sayLines[0].reply ?? '', /^Peh!/)
  assert.ok(sayLines.every((s) => (s.reply ?? '').length <= MAX_REPLY))
  assert.deepEqual(keywords, ['job'])
})

test('a say line is read through its decoration, and an NPC line that quotes "you say" is not one', () => {
  const wt = [
    "'''You say, 'Hail, Capt Linarius''''",
    ": Capt Linarius says 'Hello there. I need [fish scales].'",
    "<i>You say, 'what helms'",
    "Sirtha Scarscale says, 'The sarnak are a mockery of the Iksar.'",
    ";You say 'I will deliver froglok legs' ",
    ": Josper Kenshed says, 'A servant. you say?  If you be a young apprentice.'",
    'You say, "Please cure disease."',
    ': Abe the Abandoned shakes his head in amusement and says \'No.\''
  ].join('\n')
  const { sayLines, keywords } = parseSayLines(wt, ['Capt Linarius', 'Abe the Abandoned'], (n) => n === 'Sirtha Scarscale')
  assert.deepEqual(sayLines.map((s) => s.say), ['Hail, Capt Linarius', 'what helms', 'I will deliver froglok legs', 'Please cure disease.'])
  // A header name, a mob page, an unknown speaker, and a name followed by what it does.
  assert.deepEqual(sayLines.map((s) => s.npc), ['Capt Linarius', 'Sirtha Scarscale', undefined, 'Abe the Abandoned'])
  assert.equal(sayLines[2].reply, 'A servant. you say?')
  assert.deepEqual(keywords, ['fish scales'])
})

test('a reply is one sentence, two when both are short, and never past the cap', () => {
  assert.equal(shortReply('Huh? Oh hi. Then a third one.'), 'Huh? Oh hi.')
  const long = `${'word '.repeat(60)}end. Second sentence.`
  const cut = shortReply(long)
  assert.equal(cut.length, MAX_REPLY)
  assert.ok(cut.endsWith('…'))
})

test('a Required Faction row: the standing it opens with, the faction it links or names in brackets', () => {
  assert.deepEqual(factionGateOfRow('Amiable or better', isFaction), { standing: 'Amiable', text: 'Amiable or better' })
  assert.deepEqual(factionGateOfRow('Kindly or better (Heretics)', isFaction), {
    faction: 'Heretics',
    standing: 'Kindly',
    text: 'Kindly or better (Heretics)'
  })
  // A row that lists every standing, or none, states no gate.
  assert.equal(factionGateOfRow('Dubious / Apprehensive / Indifferent / Amiable / Kindly / Warmly / Ally at all/some steps', isFaction), undefined)
  assert.equal(factionGateOfRow('Unknown', isFaction), undefined)
  assert.equal(factionGateOfRow('?', isFaction), undefined)
})

test('Hero Bracers Quest: the `Faction Needed` row is a gate with its faction, the long note cut off', (t) => {
  const page = cachedPage(t, 'Hero Bracers Quest')
  if (page === undefined) return
  const gates = headerFactionGates(page, (n) => inputs.names.isFaction(n))
  assert.deepEqual(gates, [{ faction: 'Steel Warriors', standing: 'Amiable', text: 'Amiable with Steel Warriors' }])
})

test("the giver's position: in the header cell, in the game's own /loc line above the greeting, in the giver's sentence", () => {
  const cell = "{| class=\"questTopTable\"\n! ''' Quest Giver: '''\n| [[Karam Dragonforge]] (4109, 918)\n|}\n"
  assert.deepEqual(giverLoc(cell, 'Karam Dragonforge (4109, 918)'), { y: 4109, x: 918 })
  // The game's own line above the greeting, and the giver's sentence, as two pages write them.
  const above = "''Your location is -4.05, -70.53, 3.81.''\n\nYou say, 'Hail, Basher Nanrum'\n"
  assert.deepEqual(giverLoc(above, 'Basher Nanrum'), { y: -4.05, x: -70.53, z: 3.81 })
  const sentence = '[[Lysbith McNaff]] is one of the warrior guildmasters found in the Pit of Doom within Halas (/loc 566, -412).\n'
  assert.deepEqual(giverLoc(sentence, 'Lysbith McNaff'), { y: 566, x: -412 })
  // A /loc line on a page whose first say line greets someone else is not the giver's.
  const other = "''Your Location is 1, 2, 3''\nYou say, 'Hail, Someone Else'\n"
  assert.equal(giverLoc(other, 'Basher Nanrum'), undefined)
})

test('a Related Quests row of bare links states no order; epic and unsolved are read off the page', () => {
  assert.deepEqual(headerPrereqs("{| class=\"questTopTable\"\n! ''' Related Quests: '''\n| [[Errand for Wolten]], [[Bonethunder Staff Quest]]\n|}\n"), [])
  assert.equal(isEpic('Warrior Epic Quest', undefined), true)
  assert.equal(isEpic('The Fiery Avenger', 'Epics'), true)
  assert.equal(isEpic('Gnoll Bounty', 'Classic'), false)
  assert.equal(isUnsolved('{{Classic Era}}\n{{Unsolved}}\n'), true)
  assert.equal(isUnsolved('== Walkthrough ==\nSolved.'), false)
})

test('what comes back, and what a page warns against handing over, are not hand-ins', () => {
  const seeds = { names: inputs.names, npcs: ['Yetarr'] }
  // The reward of a turn-in is named in the same sentence.
  const reward = "'''Turning in the [[Head of the Royal Scribe]] will result in a reward of [[Coldain Skin Gloves]].'''"
  assert.deepEqual(proseHandIns(reward, seeds), [{ item: 'Head of the Royal Scribe' }])
  assert.deepEqual(proseHandIns('Give him 2 gold and you get a [[Bag of Bread Loaves]] (LORE NO DROP.)', seeds), [])
  assert.deepEqual(proseHandIns('Garuc is not pleased if you give him [[Busted Prayer Beads]]:', seeds), [])
  // "Return to X" is a trip; the hand-in is the verb after it.
  assert.deepEqual(proseHandIns('Return to [[Yetarr]] and give him the [[Head of the Huntsman]].', seeds), [{ item: 'Head of the Huntsman' }])
})

test('a say line ends at its first closing quote; an apostrophe inside a word is not one', () => {
  const wt = "You say, 'I willin ta test.'  (Note: The phrase \"I'm willing to test\" also works.)\nYou say, 'Who are the Teir'Dal?'\nYou Say: Brother Trintle Attacked Brother Estle.\n"
  assert.deepEqual(parseSayLines(wt, []).sayLines.map((s) => s.say), ['I willin ta test.', "Who are the Teir'Dal?", 'Brother Trintle Attacked Brother Estle.'])
})

test('hand-ins of a page with no checklist: the instruction sentence, else what the NPC asks for by name', () => {
  const seeds = { names: inputs.names, npcs: ['Basher Nanrum'] }
  assert.deepEqual(proseHandIns("'''Hand in three [[Fire Beetle Eye]]s.'''", seeds), [{ item: 'Fire Beetle Eye', count: 3 }])
  // What an NPC gives the player is not a hand-in.
  assert.deepEqual(proseHandIns('Lenka gives you a [[Fire Beetle Eye]]. He returns the [[Bone Chips]] to you.', seeds), [])
  const speech = ": Lysbith McNaff says, 'Join the fight and return three gnoll fangs as proof of yer victory.'"
  assert.deepEqual(speechHandIns(speech, ['Gnoll Fang', 'Water Flask']), [{ item: 'Gnoll Fang', count: 3 }])
})
