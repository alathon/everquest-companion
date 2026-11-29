// The `hails` module across an archived log and the live one (src/shared/logArchive/mergeHails.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HAILS_CAP, type HailRow } from '../src/shared/hails'
import { mergeHails } from '../src/shared/logArchive/mergeHails'
import { hasMergeRule, mergeModule } from '../src/shared/logArchive/mergeRules'
import { CAPTURED_MODULES } from '../src/shared/logArchive/modules'

const hail = (name: string, ts: number, zone?: string): HailRow => ({ key: name.toLowerCase(), name, ts, ...(zone === undefined ? {} : { zone }) })

test('a mob hailed in both logs takes the newer row, at the end; older-only rows keep their place first', () => {
  const older = [hail('Grapok', 1, 'Rathe Mountains'), hail('a gnoll guard', 2)]
  const newer = [hail('A gnoll guard', 10), hail('Lord Ollix Everling', 11)]
  assert.deepEqual(mergeHails(older, newer), [hail('Grapok', 1, 'Rathe Mountains'), hail('A gnoll guard', 10), hail('Lord Ollix Everling', 11)])
})

test('the cap drops the least recently hailed', () => {
  const older = Array.from({ length: HAILS_CAP }, (_, i) => hail(`a mob ${String(i)}`, i))
  const merged = mergeHails(older, [hail('Grapok', HAILS_CAP)])
  assert.ok(merged !== null)
  assert.equal(merged.length, HAILS_CAP)
  assert.equal(merged[0].name, 'a mob 1')
  assert.equal(merged[HAILS_CAP - 1].name, 'Grapok')
})

test('a state of another shape is not joined', () => {
  assert.equal(mergeHails({}, []), null)
  assert.equal(mergeHails([{ name: 'x' }], []), null)
  assert.equal(mergeHails([], null), null)
})

test('the rule is registered and the module is captured', () => {
  assert.ok(hasMergeRule('hails'))
  assert.ok(CAPTURED_MODULES.includes('hails'))
  const out = mergeModule('hails', [[hail('Grapok', 1)]], [hail('Cinder', 5)])
  assert.equal(out.used, 1)
  assert.deepEqual((out.state as HailRow[]).map((r) => r.name), ['Grapok', 'Cinder'])
})
