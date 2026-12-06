// A spawn tip the page states for an NPC a step meets, as that step's note (scripts/sources/questSpawnNotes.ts): read
// from the page's prose, on the first step that meets the NPC, never twice, never from dialogue or a writer's tale,
// never a step. The page lines are quoted from the cached pages (The Torrid Corruptor rev 172945, Cleric Epic Quest,
// Zimel's Blades (SoulFire), Magician Epic Quest).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NOTE_MAX, spawnFactsOf, spawnLines, withSpawnNotes } from '../scripts/sources/questSpawnNotes'
import type { QuestStep } from '../src/shared/quests/types'

const NPCS = new Set(['Lord Grimrot', 'Lord Gimblox', 'Natasha Whitewater', 'Omat Vastsea', 'Zordak Ragefire', 'Jhassad Oceanson', 'Valeron Dushire', 'Sir Lucan D\'Lere', 'Captain Rottgrime'])
const isNpc = (name: string): boolean => NPCS.has(name)
const step = (id: string, over: Partial<QuestStep>): QuestStep => ({ id, order: 0, kind: 'other', text: id, ...over })

const GRIMROT_LINE =
  "Find [[Lord Grimrot]] (1377, 1172) by the skeletons in [[South Karana]]. There's a living and undead version with the same name. '''The turn-in requires the living version.''' It's rumored to be a 3.2-hour spawn. One of the fastest ways to spawn Lord Grimrot is to make a non-respawning instance during daytime between 6am and 6pm. Use <code><nowiki>/time</nowiki></code> to see the in-game time."

test("Lord Grimrot's spawn tip goes on the step that first meets him, in the page's words; the other steps and every id stay", () => {
  const steps = [
    step('t', { kind: 'travel', npc: 'Lord Grimrot', text: 'Find Lord Grimrot in Southern Karana - MUST BE THE LIVING VERSION!' }),
    step('g', { kind: 'give', npc: 'Lord Grimrot', text: 'Give Lord Grimrot Dark Reaver and the clicked Burning Soul of the Pious', note: 'The turn-in requires the living version.' }),
    step('k', { kind: 'kill', npc: 'Lord Grimrot', text: 'Kill Lord Grimrot' })
  ]
  const out = withSpawnNotes(steps, spawnLines(GRIMROT_LINE, isNpc))
  assert.equal(out[0].note, "It's rumored to be a 3.2-hour spawn. One of the fastest ways to spawn Lord Grimrot is to make a non-respawning instance during daytime between 6am and 6pm. Use /time to see the in-game time.")
  assert.equal(out[1], steps[1], 'a later step that meets him is the same object')
  assert.equal(out[2], steps[2])
  assert.deepEqual(out.map((s) => [s.id, s.kind, s.text]), steps.map((s) => [s.id, s.kind, s.text]), 'never a step: same ids, kinds and words')
})

test('a fact the step already says (its text or note, in other words) is not said twice', () => {
  const line = '* He is a level 55 warrior that spawns every 5 minutes at (+2471, +2138), near the outpost. Kill [[Captain Rottgrime]] for his head.'
  const lines = spawnLines(`[[Captain Rottgrime]] is the target.\n${line.replace('He is', 'Captain Rottgrime is')}`, isNpc)
  const own = step('r', { kind: 'kill', npc: 'Captain Rottgrime', text: 'Kill Captain Rottgrime', note: 'He spawns every 5 minutes at (+2471, +2138), near the outpost.' })
  assert.equal(withSpawnNotes([own], lines)[0], own)
  const told = step('r2', { kind: 'kill', npc: 'Captain Rottgrime', text: 'Kill Captain Rottgrime, a level 55 warrior that spawns every 5 minutes at (+2471, +2138) near the outpost' })
  assert.equal(withSpawnNotes([told], lines)[0], told)
})

test('dialogue, the player\'s say, a receipt and a writer\'s tale give no fact', () => {
  const page = [
    ": Lord Grimrot says, 'I spawn only at night, fool.'",
    "You say, 'When do you spawn?'",
    '<div class="facblock">',
    '* Lord Grimrot respawns your faction standing.',
    '</div>',
    'I waited 3 hours for Lord Grimrot to spawn and he never did.'
  ].join('\n')
  const lines = spawnLines(page, isNpc)
  assert.equal(lines.length, 1, 'only the tale line is prose')
  assert.deepEqual(spawnFactsOf('Lord Grimrot', lines, ['Lord Grimrot']), [], 'and a tale in the first person is no fact')
})

test('a follow-on sentence about another party, a gender switch, a list and a possessive item name are about someone else', () => {
  const lucan = spawnLines("[[Valeron Dushire]] is in the Hall of Truth. He kind of gives you the feeling that killing Lucan will free Freeport from the Militia's tyranny, but nothing so glorious happens, and Lucan just respawns a week later.", isNpc)
  assert.deepEqual(spawnFactsOf('Valeron Dushire', lucan, ['Valeron Dushire', "Sir Lucan D'Lere"]), [])
  const gimblox = spawnLines("Now head to Solusek's Eye and kill [[Lord Gimblox]]. He is a rare spawn on a 18 minute spawn timer with a placeholder. (She despawns after being handed Lord Gimblox's Signet Ring per the December 1st 2014 patch notes.", isNpc)
  assert.deepEqual(spawnFactsOf('Lord Gimblox', gimblox, ['Lord Gimblox', 'Natasha Whitewater']), ['He is a rare spawn on a 18 minute spawn timer with a placeholder.'])
  const zordak = spawnLines("After turning in Zordak Ragefire's Heart, Jhassad Oceanson spawns nearby.", isNpc)
  const npcs = ['Zordak Ragefire', 'Jhassad Oceanson']
  assert.deepEqual(spawnFactsOf('Zordak Ragefire', zordak, npcs), [], 'the NPC only owns the item name')
  assert.deepEqual(spawnFactsOf('Jhassad Oceanson', zordak, npcs), ["After turning in Zordak Ragefire's Heart, Jhassad Oceanson spawns nearby."])
  const list = spawnLines('Wait until you have defeated Lord Grimrot, Lord Gimblox and Zordak Ragefire, because you want to spawn the last one when ready.', isNpc)
  assert.deepEqual(spawnFactsOf('Lord Grimrot', list, ['Lord Grimrot', 'Lord Gimblox', 'Zordak Ragefire']), [], 'three step NPCs: a list')
  const owned = spawnLines("Lord Grimrot's placeholder is the only putrid skeleton that is standing.", isNpc)
  assert.equal(spawnFactsOf('Lord Grimrot', owned, ['Lord Grimrot']).length, 1, "a possessive before a plain word is about him")
})

test('an act line, a lead-in and a sentence with no spawn fact are no tip', () => {
  const page = [
    'Give [[Omat Vastsea]] the robe to spawn [[Natasha Whitewater]].',
    'In the jail kill [[Lord Grimrot]] and his place holders until you loot:',
    '[[Lord Grimrot]] stands by the skeletons in South Karana.'
  ].join('\n')
  const npcs = ['Omat Vastsea', 'Natasha Whitewater', 'Lord Grimrot']
  for (const npc of npcs) assert.deepEqual(spawnFactsOf(npc, spawnLines(page, isNpc), npcs), [], npc)
})

test('the note stays within NOTE_MAX: a long fact is cut at a clause end that keeps the fact, one that cannot be is left out', () => {
  const long = `[[Lord Grimrot]] spawns at night by the skeletons in South Karana, ${'beside a long and winding path, '.repeat(8)}near the river.`
  const own = step('t', { kind: 'travel', npc: 'Lord Grimrot', text: 'Find Lord Grimrot', note: 'x'.repeat(120) })
  const out = withSpawnNotes([own], spawnLines(long, isNpc))[0]
  assert.ok((out.note ?? '').length <= NOTE_MAX, String(out.note?.length))
  assert.match(out.note ?? '', /\. Lord Grimrot spawns at night by the skeletons in South Karana(?:, beside a long and winding path)*\.$/, 'the last clause end that fits, the page\'s words')
  const full = step('t', { kind: 'travel', npc: 'Lord Grimrot', text: 'Find Lord Grimrot', note: 'x'.repeat(NOTE_MAX - 5) })
  assert.equal(withSpawnNotes([full], spawnLines(long, isNpc))[0], full, 'no room: left out')
})
