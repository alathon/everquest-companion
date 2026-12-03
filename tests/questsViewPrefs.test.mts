// The Quests tab's app-wide view choices (owner, relayed 2026-12-02, of Hide complete: once switched
// on it stays on for every quest page): one stored value, read back safely, never page state.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_QUEST_VIEW_PREFS, readQuestViewPrefs, writeQuestViewPrefs } from '../src/shared/quests/questViewPrefs'
import { readQuestGraphState } from '../src/shared/quests/questGraphView'

test('Hide complete: off by default, kept as one value, junk reads as the default', () => {
  assert.equal(readQuestViewPrefs(null).hideComplete, false)
  assert.equal(readQuestViewPrefs(writeQuestViewPrefs({ ...DEFAULT_QUEST_VIEW_PREFS, hideComplete: true })).hideComplete, true)
  assert.equal(readQuestViewPrefs('{"hideComplete":"yes"}').hideComplete, false)
  assert.equal(readQuestViewPrefs('not json').hideComplete, false)
  assert.equal(readQuestViewPrefs('[true]').hideComplete, false)
})

test('a page\'s own state no longer carries it, so Back / Forward cannot switch it per page', () => {
  assert.equal('hideDone' in readQuestGraphState({ hideDone: true }), false)
})
