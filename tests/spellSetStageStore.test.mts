// THE STAGED SPELL SET CHANGES FOR THE WINDOW (src/renderer/src/features/spells/spellSetStageStore.ts;
// fork #13). Owner, 2026-12-01: edits stay in the app until Send, and a set saved from the Suggested
// pane is on the workbench. A pane unmounts when another opens and the view unmounts on every app
// tab switch, so the staged sets must outlive the reader that made them, and every reader sees one value.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountHook } from './hookHost.mjs'
import { addSet, setGem } from '../src/shared/spellSetsEdit'
import type { SpellSetFile } from '../src/shared/spellSetsFile'
import { stagedChanges } from '../src/shared/spellSetStage'
import {
  dropStaged,
  editStaged,
  learnSpellNames,
  markSavedAs,
  pickStaged,
  resetStageForTest,
  sayStaged,
  stageNow,
  syncStagedFile,
  undoAllStaged,
  undoStaged,
  useStagedFile,
  useStageState
} from '../src/renderer/src/features/spells/spellSetStageStore'

function fileOf(stamp: string): SpellSetFile {
  return { file: 'Pat_oggok_LO1.ini', character: 'Pat', server: 'oggok', loadout: 1, mtimeMs: 0, stamp, sets: [{ slot: 1, name: 'Buffs', gems: [10, 11] }] }
}

test('staged edits outlive the pane that made them; another pane reading the file sees them', () => {
  resetStageForTest()
  const file = fileOf('a')
  const workbench = mountHook(() => useStagedFile(file))
  assert.equal(workbench.value?.sets.length, 1, 'before any edit: the file\'s own sets')
  workbench.act(() => editStaged(file, (s) => setGem(s, 'slot:1', 2, 12)))
  assert.equal(workbench.value?.sets[0].gems[2], 12)
  workbench.unmount()
  // The Suggested pane mounts (a pane or app tab switch) and saves a set into the same file.
  const suggested = mountHook(() => useStagedFile(file))
  assert.equal(suggested.value?.sets[0].gems[2], 12, 'the workbench edit is still staged')
  suggested.act(() => editStaged(file, (s) => addSet(s, 'SH:Buff', [5, 6])))
  suggested.unmount()
  const back = mountHook(() => useStagedFile(file))
  assert.deepEqual(back.value?.sets.map((s) => s.name), ['Buffs', 'SH:Buff'])
  assert.equal(stagedChanges(stageNow().files[file.file]).length, 2)
  back.act(() => undoStaged(file))
  assert.equal(back.value?.sets.length, 1, 'Undo takes back the last step')
  back.act(() => undoAllStaged(file))
  assert.equal(stagedChanges(stageNow().files[file.file]).length, 0)
  back.unmount()
  assert.equal(mountHook(() => useStagedFile(undefined)).value, null, 'no file, nothing staged')
})

test('a changed file on disk under staged edits keeps them (the send will refuse); a good send drops them', () => {
  resetStageForTest()
  const first = fileOf('a')
  editStaged(first, (s) => setGem(s, 'slot:1', 0, 99))
  const changed = fileOf('b')
  syncStagedFile(changed)
  const held = stageNow().files[first.file]
  assert.equal(held.base.stamp, 'a', 'the stamp a send carries is still the first read')
  assert.equal(held.newer?.stamp, 'b')
  dropStaged(first.file)
  assert.equal(stageNow().files[first.file], undefined)
  syncStagedFile(changed)
  assert.equal(stageNow().files[first.file].base.stamp, 'b', 'the next read starts the file over')
  assert.deepEqual(stagedChanges(stageNow().files[first.file]), [])
})

test('names learned, the workbench pick, the last answer and the last save are one value for the window', () => {
  resetStageForTest()
  const reader = mountHook(() => useStageState())
  reader.act(() => learnSpellNames({ '12': 'Strength' }))
  assert.equal(reader.value.names['12'], 'Strength')
  const before = stageNow()
  learnSpellNames({ '12': 'Strength' })
  assert.equal(stageNow(), before, 'the same names again change nothing')
  reader.act(() => pickStaged('f.ini', { key: 'slot:1', gem: 3 }))
  assert.deepEqual(reader.value.picks['f.ini'], { key: 'slot:1', gem: 3 })
  reader.act(() => sayStaged('f.ini', 'Sent.'))
  assert.equal(reader.value.said['f.ini'], 'Sent.')
  reader.act(() => sayStaged('f.ini', null))
  assert.equal(reader.value.said['f.ini'], undefined)
  reader.act(() => markSavedAs('f.ini', 'new:1'))
  assert.equal(reader.value.savedAs['f.ini'], 'new:1')
  reader.unmount()
})
