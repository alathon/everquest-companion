// The quest review's closed output shapes (scripts/sources/questReviewSchema.ts) on recorded,
// hand-written reader / judge / owner outputs. No model call.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkJudgeOutput, checkOwnerInput, checkReaderOutput, checkWitness } from '../scripts/sources/questReviewSchema'
import { lenkaReading } from './questReviewFixtures.mts'

const faults = (r: { ok: boolean; faults?: string[] }): string[] => (r.ok ? [] : (r.faults ?? []))

test('a good reader output passes', () => {
  const r = checkReaderOutput(lenkaReading())
  assert.equal(r.ok, true, faults(r).join('\n'))
})

test('an unknown key is rejected, with its path', () => {
  const bad = { ...lenkaReading(), confidence: 0.9 }
  assert.deepEqual(faults(checkReaderOutput(bad)), ['confidence: unknown key'])
  const deep = lenkaReading()
  ;(deep.steps[0] as unknown as Record<string, unknown>).where = 'basement'
  assert.deepEqual(faults(checkReaderOutput(deep)), ['steps[0].where: unknown key'])
})

test('a value outside a closed list is rejected', () => {
  const bad = lenkaReading()
  ;(bad.steps[0] as unknown as Record<string, unknown>).kind = 'fetch'
  assert.match(faults(checkReaderOutput(bad))[0], /^steps\[0\]\.kind: "fetch" is not one of talk\|give/)
  const gate = { ...lenkaReading(), factionGates: [{ standing: 'Friendly', text: 'be friendly' }] }
  assert.match(faults(checkReaderOutput(gate))[0], /factionGates\[0\]\.standing: "Friendly" is not one of Ally/)
})

test('wrong types and missing keys are named one by one', () => {
  const bad = { ...lenkaReading(), handIns: [{ item: 'L.S. Pouch', count: '2' }], problems: undefined }
  assert.deepEqual(faults(checkReaderOutput(bad)), ['handIns[0].count: expected a whole number of 1 or more, got "2"', 'problems: missing'])
  assert.deepEqual(faults(checkReaderOutput([])), ['top: expected an object, got a list'])
})

test('a judge override states fields, a reason and a wiki fix', () => {
  const good = { page: "Lenka's Pouch", pageRev: 174357, verdict: 'override', final: { handIns: [{ item: 'L.S. Pouch' }] }, reason: 'prose', note: 'The page states the hand-in in prose.', wikiFix: 'Add a Checklist section.' }
  assert.equal(checkJudgeOutput(good).ok, true)
  assert.deepEqual(faults(checkJudgeOutput({ ...good, wikiFix: undefined })), ['wikiFix: an override says what to change on the page'])
  assert.deepEqual(faults(checkJudgeOutput({ ...good, final: {} })), ['final: an override states at least one field'])
  assert.deepEqual(faults(checkJudgeOutput({ ...good, reason: 'guess' })), ['reason: "guess" is not one of prose|ambiguous|contradiction|missing|format'])
  assert.deepEqual(faults(checkJudgeOutput({ ...good, restsOnWitness: true })), ['evidence: a reading that rests on the witness quotes its lines'])
  assert.equal(checkJudgeOutput({ page: 'X', pageRev: 1, verdict: 'rules', note: 'The rules read it right.' }).ok, true)
})

test('an owner override and a witness file have closed shapes too', () => {
  const owner = { override: { factionGates: [{ faction: 'Knights of Truth', standing: 'Amiable', text: 'Amiable is enough' }] }, reason: 'contradiction', note: 'Played: Amiable works.' }
  assert.equal(checkOwnerInput(owner).ok, true)
  assert.deepEqual(faults(checkOwnerInput({ ...owner, by: 'log' })), ['evidence: a log override quotes its lines'])
  assert.equal(checkWitness({ page: 'X', steps: [{ npc: 'A', offered: [{ item: 'B', count: 2 }], factions: [{ faction: 'F', line: 'l' }] }], lines: ['x'] }).ok, true)
  assert.deepEqual(faults(checkWitness({ steps: [{ said: 'hail' }] })), ['steps[0].said: expected a list, got "hail"'])
})

test("a reader step may state faction changes and a warn; an amount is a whole number other than 0, nothing else rides", () => {
  const r = lenkaReading()
  r.steps[1].factions = [{ faction: 'Steel Warriors', up: true, amount: 5 }, { faction: 'Freeport Militia', up: false }]
  r.steps[1].warn = 'Lenka attacks anyone in wolf form'
  assert.equal(checkReaderOutput(r).ok, true)
  const bad = lenkaReading() as unknown as { steps: Record<string, unknown>[] }
  bad.steps[1].factions = [{ faction: 'Steel Warriors', up: true, amount: 0 }, { faction: 'Freeport Militia', from: 'mob', up: false }]
  assert.deepEqual(faults(checkReaderOutput(bad)), ['steps[1].factions[0].amount: expected a whole number other than 0, got number', 'steps[1].factions[1].from: unknown key'])
})

test('a reader step may label a line with nothing to link action, advice or story; nothing else', () => {
  const r = lenkaReading()
  r.steps[0].role = 'advice'
  assert.equal(checkReaderOutput(r).ok, true)
  r.steps[0].role = 'story'
  assert.equal(checkReaderOutput(r).ok, true)
  const bad = lenkaReading() as unknown as { steps: Record<string, unknown>[] }
  bad.steps[0].role = 'tip'
  assert.deepEqual(faults(checkReaderOutput(bad)), ['steps[0].role: "tip" is not one of action|advice|story'])
})

test('a reader step may carry a note (a fact out of the story), a string', () => {
  const r = lenkaReading()
  r.steps[1].note = 'at night only'
  assert.equal(checkReaderOutput(r).ok, true)
  const bad = lenkaReading() as unknown as { steps: Record<string, unknown>[] }
  bad.steps[1].note = ['at night only']
  assert.equal(checkReaderOutput(bad).ok, false)
})
