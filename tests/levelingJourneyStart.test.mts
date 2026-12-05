import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estimatedJourneyStart } from '../src/shared/levelingJourneyStart'

test('current trio estimate uses latest level 2, not reincarnation or a later higher ding', () => {
  assert.equal(estimatedJourneyStart([
    { ts: 3_000_000, level: 2 }, { ts: 1_000_000, level: 2 }, { ts: 4_000_000, level: 10 }
  ]), 2_400_000)
})

test('no level-2 evidence leaves start unknown', () => {
  assert.equal(estimatedJourneyStart([]), null)
  assert.equal(estimatedJourneyStart([{ ts: 1_000_000, level: 3 }, { ts: NaN, level: 2 }]), null)
})
