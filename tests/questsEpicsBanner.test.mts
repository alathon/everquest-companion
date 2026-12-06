// The banner at the top of the Quests list (owner, 2026-12-05: "on the quests page, can we somehow "advertise" the
// epics with a message up top larger saying "get ready for kunark epics, reminder that no new items or quests have
// been validated!""): before Kunark is in play it says get ready, from then on the reminder stays; each phase
// has its own remembered dismiss. The era answer is eraScope.ts `expansionInPlay('kunark')`, tested with the era.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questEpicsBanner } from '../src/shared/quests/questEpicsBanner'

test('before Kunark: get ready, and nothing new has been validated yet', () => {
  const b = questEpicsBanner(false)
  assert.equal(b.phase, 'before')
  assert.equal(b.title, 'Get ready for Kunark epics!')
  assert.equal(b.text, 'Reminder: no new items or quests have been validated yet.')
})

test('from launch: the reminder stays, under its own dismiss', () => {
  const before = questEpicsBanner(false)
  const after = questEpicsBanner(true)
  assert.equal(after.phase, 'after')
  assert.match(after.text, /not been validated yet/)
  assert.notEqual(after.key, before.key, 'closing the "get ready" banner does not hide the launch reminder')
})
