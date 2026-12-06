// The steps a page ties a task, a spawn or the only working source to (scripts/sources/questReviewNeeded.ts): read
// from the page's own words, no model. The page lines are quoted from the cached pages that had their override back on
// 2026-12-05 (Something is Wrrrong, Grim's Tiger Revenge, Duster Models, Nillipuss the Brownie, Bandit Sisters) and
// from one whose hail the page needs for nothing (Guild Summons - Cathedral of Fortitude).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { namesNpc, neededWhy, pageNeeds } from '../scripts/sources/questReviewNeeded'

const TASK_PAGE = [
  "You say, 'Hail, The Kerran Sha`rr'",
  '',
  ": The Kerran Sha`rr says, 'Something is wrrrong. ... I must ask you to [explorrre the island]. Deterrrmine what is happening there.'",
  '',
  "You say, 'explorrre the island'",
  '',
  "'''You have been assigned the task 'Something is Wrrrong'.'''",
  '',
  "[[a kerran `amir|A kerran `amir]] has multiple spawns on the island in the south part of the zone, but the only ones that drop the correct item are the 2 spawns on the north side of the island. Kill one for the [[Desecrated Kejaar Totem]]."
].join('\n')

const SPAWN_PAGE = [
  "You say, 'I am a fellow monk'",
  ": Eenot shouts 'A loud roar his heard within the woods!'",
  '* Grim shares a spawn cycle with [[Brollus Hoost]] and [[Tallyn Starwatch]]. If he is not present, check back later, or kill the placeholder (and suffer the faction hits).',
  '* The three tigers spawn after you talk to Grim, so the easiest way to find these tigers is with a tracker.'
].join('\n')

const DUSTER_PAGE = [
  "''[[Duster X]] spawns 1 min after handing [[Drekon Vebnebber]] a [[Daily Log]] on the wall above the Mines of Malfunction.''",
  "[[Cleaner VII]] has several rat placeholders and has about a 10% chance of spawning. It is on a six minute spawn cycle so keep killing placeholders until Cleaner VII spawns, then kill, kill, kill.",
  "'''Hand [[Sanfyrd Featherhead]] the two pieces of [[Scrap Metal]] you looted from [[Duster V]] and [[Duster X]].'''"
].join('\n')

const ONLY_PAGE = [
  `'''You will need to kill Nillipuss mutliple times to get four [[Jumjum Stalk]]s. Many times he won't drop any jum jum. Make sure they identify as "Nillipus' Jumjum" as a merchant also sells Jum jum that won't work for the quest. Bring the four [[Jumjum Stalk]] to Reebo:'''`,
  "'''Upon the deaths of [[Jayla Nybright]], [[Kayla Nybright]], [[Shayla Nybright]], and [[Tayla Nybright]], there is a chance to loot a [[Dull Pearl Necklace]] - unique to each sister and discoverable through the use of an [[Identify]] spell.'''"
].join('\n')

const HAIL_PAGE = [
  "You say, 'Hail, Tynkale'",
  ": Tynkale says, 'Hail noble, Teddee!  Can you be of [service to the Clerics of Tunare] or are you not from our order?'",
  "'''Hand [[Tynkale]] [[a tattered note]].'''",
  ':: <code>Join our crusade to rid evil and disease from our beautiful lands.  Visit Master Tynkale, Priest of Tunare.  Give him this note, and he will accept you in and help begin your training.</code>'
].join('\n')

test('a say the page follows with a task assignment: the talk assigns a task, the hail before it does not', () => {
  const needs = pageNeeds(TASK_PAGE)
  assert.deepEqual(needs.taskSays, [' explorrre the island '])
  assert.equal(neededWhy({ kind: 'talk', npc: 'The Kerran Sha`rr', say: 'explorrre the island' }, needs), 'a talk that assigns a task')
  assert.equal(neededWhy({ kind: 'talk', npc: 'The Kerran Sha`rr', say: 'Hail, The Kerran Sha`rr' }, needs), undefined, 'the next "You say" ends the hail\'s reply')
})

test('a spawn the page ties to an act names the talk that triggers it (a proper name\'s first word) and the source it spawns', () => {
  const grim = pageNeeds(SPAWN_PAGE)
  assert.equal(grim.spawns.length, 1, 'a spawn cycle is no quest act')
  assert.equal(neededWhy({ kind: 'talk', npc: 'Grim Oakfist', say: 'I am a fellow monk' }, grim), 'a step the page ties a spawn to')
  assert.equal(neededWhy({ kind: 'give', npc: 'Grim Oakfist' }, grim), undefined, 'a hand-in counts on its own: not this shape')
  const duster = pageNeeds(DUSTER_PAGE)
  assert.equal(duster.spawns.length, 1, '"until Cleaner VII spawns" is a spawn cycle, no act of the player')
  const npcs = ['Duster V', 'Duster X', 'Drekon Vebnebber', 'Sanfyrd Featherhead']
  assert.equal(neededWhy({ kind: 'kill', npc: 'Duster X' }, duster, npcs), 'a step the page ties a spawn to')
  assert.equal(neededWhy({ kind: 'kill', npc: 'Duster V' }, duster, npcs), undefined, 'a first word two NPCs share names neither')
})

test('the only source that works: an item source the page says nothing else replaces, never a hand-in', () => {
  const needs = pageNeeds(ONLY_PAGE)
  assert.equal(needs.onlySources.length, 2)
  assert.equal(neededWhy({ kind: 'kill', npc: 'Nillipus' }, needs), 'the only source that works')
  for (const sister of ['Jayla Nybright', 'Kayla Nybright', 'Shayla Nybright', 'Tayla Nybright']) assert.equal(neededWhy({ kind: 'kill', npc: sister }, needs), 'the only source that works', sister)
  assert.equal(neededWhy({ kind: 'loot', npc: 'a kerran `amir' }, pageNeeds(TASK_PAGE)), 'the only source that works')
  assert.equal(neededWhy({ kind: 'give', npc: 'Nillipus' }, needs), undefined)
})

test('a hail in the dialogue that opens a quest is needed for nothing the page says; no wikitext reads nothing', () => {
  const needs = pageNeeds(HAIL_PAGE)
  assert.deepEqual(needs, { taskSays: [], spawns: [], onlySources: [] })
  assert.equal(neededWhy({ kind: 'talk', npc: 'Tynkale', say: 'Hail, Tynkale' }, needs), undefined)
  assert.equal(neededWhy({ kind: 'talk', npc: 'Grim Oakfist' }, undefined), undefined)
})

test('a short name: a proper name\'s first word of four letters or more, never an article, a title or a shared word', () => {
  assert.ok(namesNpc(' talk to grim first ', 'Grim Oakfist'))
  assert.ok(!namesNpc(' talk to the guard first ', 'Guard Frandan'), 'a title')
  assert.ok(!namesNpc(' a goblin spawns after you hail ', 'a goblin watcher'), 'an article opens no proper name')
  assert.ok(!namesNpc(' grim spawns after you hail ', 'Grim Oakfist', ['Grim Oakfist', 'Grim Stonefist']), 'two NPCs share it')
})
