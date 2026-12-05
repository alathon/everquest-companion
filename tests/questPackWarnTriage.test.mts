// A step's danger mark means something that can hurt the player (scripts/sources/questWarnTriage.ts):
// the closed list of danger shapes, the quiet note, dialogue dropped, on rule-read and override steps
// alike (questStepFacts.ts withPageFacts). The texts are warns of the committed pack (wiki quest pages
// and their AI readings), not game log.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dangerShape, triageWarn, withTriagedWarn } from '../scripts/sources/questWarnTriage'
import { withPageFacts } from '../scripts/sources/questStepFacts'
import { rulesHash } from '../scripts/sources/questReviewCompare'
import type { QuestStep } from '../src/shared/quests/types'

const DANGERS: [string, string][] = [
  ['The pirate will attack you if in wolf form!', 'attacks'],
  ['If you say \'I wish to leave\', he attacks you.', 'attacks'],
  ['if you root Donally and SIT DOWN, the investigator will aggro on you', 'attacks'],
  ['then he punches you in the face', 'attacks'],
  ['The skeleton is kill-on-sight', 'kill on sight'],
  ['Lysbith and the other warriors do NOT like wolf form. They will still be KOS.', 'kill on sight'],
  ['The Halas guards are KOS to wolf form, however, the shaman guild masters are not', 'kill on sight'],
  ['his harmtouch essentially kills anyone', 'kills you'],
  ["Make sure to be in DE illusion or you'll probably get murdered by the mobs in this area", 'kills you'],
  ['Guards will help him if they are nearby', 'assist'],
  ['A failed Pick pocket will trigger all the NPCS in room to assist.', 'assist'],
  ['IF YOU ARE NOT WARMLY FACTION YOU WILL LOSE YOUR ITEMS', 'items lost'],
  ['if you are indifferent or apprehensive, your Honey Jum will be eaten', 'items lost'],
  ['You MUST hand in 100p along with your Werewolf Pelt in the same trade, or your item will be STOLEN', 'items lost'],
  ['This is a Temporary item and will disappear if you log out', 'items lost'],
  ['He will NOT return the staff or star. The trade is PERMANENT.', 'items lost'],
  ['the Testimony will be consumed with no reward', 'items lost'],
  ['If you hand in four belts you will only be rewarded for two of them', 'no reward'],
  ['You must turn them in all at once, you cannot MQ the pieces or turn them in individually', 'all at once'],
  ['do NOT have the Zombie Flesh Bracer on your person when you do the turn in or the turn in will fail', 'turn-in fails'],
  ["This is the LAST quest with Phin Esrinap, don't give him anything else!", 'do not give'],
  ['DO NOT do turn-ins while invisible, though you can use Sneak', 'not while invisible'],
  ['Feign Death WILL NOT WORK', 'not while invisible'],
  ['DONT FEIGN DEATH FOR THIS TURN-IN', 'not while invisible'],
  ['you can now be harmed by those who have also heard the call of Discord', 'attackable'],
  ['this spawns A Tortured Revenant', 'spawns'],
  ['CAUTION, THIS STEP SPAWNS AN ENEMY YOU MUST INTERCEPT', 'spawns'],
  ['giving Frostbite the shirt causes the murderer to spawn, but Frostbite will not track for you', 'spawns'],
  ['Take care to not step to either side of the coffin, where there are pit traps', 'trap']
]

const NOTES = [
  'Duggin Scumber is a fast runner.',
  'large Qeynos faction hits',
  'Beware faction here... for killing K`ryn, you lose faction with Indigo Brotherhood',
  'he is lev41 so make sure you are prepared for a tough fight',
  'She will return the Gleaming Coin of Tash if your faction is not high enough.',
  'The ghost will despawn in roughly one minute, so move quickly!',
  'they run really fast when spawned, almost SOW fast',
  'be careful of your faction here, you may need to raise it if you are kill on sight',
  'He double hits for 400 and has around 150k hit points',
  'this quest appears to be impossible to complete in Legends as Kelynn appears to have been removed'
]

test('a warn stays a danger only in a shape of the closed list', () => {
  for (const [text, shape] of DANGERS) assert.equal(dangerShape(text), shape, text)
  for (const text of NOTES) assert.equal(dangerShape(text), undefined, text)
})

test('a negation right before the shape takes it back; a quoted say line is not read', () => {
  assert.equal(dangerShape('He will not attack you.'), undefined)
  assert.equal(dangerShape('You need to be non-KoS with Bloodmaw to turn in.'), undefined)
  assert.equal(dangerShape("Say 'the guards will attack you' to the gnome."), undefined)
  assert.equal(dangerShape('If KOS, get an invis and sneak through the main tunnel.'), undefined)
  // the negation of these shapes is the danger itself
  assert.equal(dangerShape('Do not use hide or invisibility / IVU while turning in the box'), 'not while invisible')
})

test('what fails: dialogue and an empty text go, anything else is a quiet note', () => {
  assert.deepEqual(triageWarn('You are lucky I do not strike you down where you stand!'), { kind: 'drop', why: 'dialogue' })
  assert.deepEqual(triageWarn('Be warned that once exposed to the crystal, I can not reverse the effects.'), { kind: 'drop', why: 'dialogue' })
  assert.deepEqual(triageWarn('Careful!'), { kind: 'drop', why: 'empty' })
  assert.deepEqual(triageWarn('Duggin Scumber is a fast runner.'), { kind: 'note' })
  // first person with a danger shape is a danger: the shape is read first
  assert.equal(triageWarn('Jracol was apprehensive to me (earth elemental had worn off before spawn) and ate the card').kind, 'danger')
})

const step = (more: Partial<QuestStep>): QuestStep => ({ id: 'x', order: 0, kind: 'give', text: 'Give the gem to Kimble', ...more })

test('a step: a danger stays, a tip moves to note, dialogue goes; a stated note is never written over, a tip joins it', () => {
  assert.equal(withTriagedWarn(step({ warn: 'The skeleton is kill-on-sight' })).warn, 'The skeleton is kill-on-sight')
  const tip = withTriagedWarn(step({ warn: 'Duggin Scumber is a fast runner.' }))
  assert.equal(tip.warn, undefined)
  assert.equal(tip.note, 'Duggin Scumber is a fast runner.')
  assert.deepEqual(withTriagedWarn(step({ warn: 'You are lucky I do not strike you down where you stand!' })), step({}))
  // a reading's own note (READER.md) and a warn that is no danger: both facts stay, said once
  assert.equal(withTriagedWarn(step({ warn: 'large Qeynos faction hits', note: 'At night only' })).note, 'At night only. large Qeynos faction hits')
  assert.equal(withTriagedWarn(step({ warn: 'at night only', note: 'He is in the tavern at night only' })).note, 'He is in the tavern at night only')
  assert.equal(withTriagedWarn(step({ warn: 'I hate you', note: 'kept' })).note, 'kept')
})

test("the pack's step facts triage every step's warn, an override's reading as much as the rules'", () => {
  const steps = withPageFacts(
    [
      step({ kind: 'kill', text: 'Kill Duggin Scumber', npc: 'Duggin Scumber', warn: 'Duggin Scumber is a fast runner.' }),
      step({ text: 'NOTE: The pirate will attack you if in wolf form!' })
    ],
    { catalog: {}, blocks: [] }
  )
  assert.deepEqual([steps[0].warn, steps[0].note], [undefined, 'Duggin Scumber is a fast runner.'])
  assert.equal(steps[1].warn, 'The pirate will attack you if in wolf form!')
})

test('rulesHash: a note is outside it, as a warn is', () => {
  const bare = { steps: [step({})] }
  assert.equal(rulesHash({ steps: [step({ note: 'Duggin Scumber is a fast runner.' })] }), rulesHash(bare))
  assert.equal(rulesHash({ steps: [step({ warn: 'The skeleton is kill-on-sight' })] }), rulesHash(bare))
})

test('a warning an editor wrote for players is a danger: beware, be careful, sees through invisibility (owner, 2026-12-02)', () => {
  assert.equal(triageWarn('BEWARE! Lvl 40 "a killer shark"s see invis and dispel!').kind, 'danger')
  assert.equal(triageWarn('Be VERY careful of the roaming Wizard lady, Nostahla Westfend outside').kind, 'danger')
  assert.equal(triageWarn('The undead in the Plane of Hate will see through sneak/hide and normal invis').kind, 'danger')
  assert.equal(triageWarn('Beware the zombies, they come out at night').kind, 'danger')
  // an NPC saying it is the quest's own text, not a warning to the player
  assert.deepEqual(triageWarn('Beware, for I shall not forgive you a second time'), { kind: 'drop', why: 'dialogue' })
  // a plain tip stays a quiet note
  assert.equal(triageWarn('Duggin Scumber is a fast runner.').kind, 'note')
})
