// The Gaps save asks the engine only for what moved (gapSourceMoves.ts; perf audit, 2026-10-20).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moveCount, noteModuleMoved, restoreMoved, takeMoved } from '../src/main/gapSourceMoves'

test('a save that did not land puts its sources back, and only those', () => {
  const ids = ['gaps', 'loot', 'kills']
  takeMoved([...ids, 'combo'])
  noteModuleMoved('loot')
  assert.equal(takeMoved(ids), true)
  restoreMoved(ids)
  assert.equal(takeMoved(['combo']), false)
  assert.equal(takeMoved(ids), true, 'owed again with no cursor move in between')
  assert.equal(takeMoved(ids), false)
})

test('a moved source is taken once; other modules moving do not count', () => {
  const ids = ['gaps', 'loot', 'kills']
  assert.equal(takeMoved(ids), false)
  noteModuleMoved('combo')
  assert.equal(takeMoved(ids), false, 'a module the save does not read is not a reason to save')
  noteModuleMoved('loot')
  noteModuleMoved('kills')
  assert.equal(takeMoved(ids), true)
  assert.equal(takeMoved(ids), false, 'taking clears')
})

test('the move count is a second reader: it counts only its own ids and takes nothing from the save', () => {
  const ids = ['loot', 'kills', 'roster']
  takeMoved(['loot'])
  const before = moveCount(ids)
  noteModuleMoved('progression')
  assert.equal(moveCount(ids), before, 'a module the reader does not name is not a move')
  noteModuleMoved('loot')
  noteModuleMoved('loot')
  assert.equal(moveCount(ids), before + 2)
  assert.equal(takeMoved(['loot']), true, 'the save still sees the move the count saw')
})
