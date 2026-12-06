// shared/dockPanel.ts — where a docked panel sits and its size (owner, 2026-12-05, of the Quests tab's Wiki guide
// panel: "panel can be wider, maybe they can change the size somehow, expandable, or full app or dockable below
// ... it should remember how they left it"): the limits a drag keeps, a stored layout read back, the room a page
// leaves for a panel on its right, and the keyboard on the panel's edge. lib/DockPanel.tsx draws it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DOCK_DEFAULT, DOCK_KEEP, DOCK_KEY_STEP, DOCK_MARGIN, DOCK_MIN_HEIGHT, DOCK_MIN_WIDTH, clampDockHeight, clampDockWidth, dockKeyResize, dockRoom, readDockLayout } from '../src/shared/dockPanel'

test('a drag keeps the panel between its minimum and what leaves the window some room', () => {
  assert.equal(clampDockWidth(100, 1600), DOCK_MIN_WIDTH)
  assert.equal(clampDockWidth(700.4, 1600), 700)
  assert.equal(clampDockWidth(5000, 1600), 1600 - DOCK_KEEP)
  assert.equal(clampDockHeight(50, 900), DOCK_MIN_HEIGHT)
  assert.equal(clampDockHeight(5000, 900), 900 - DOCK_KEEP)
  // a window too small for both: the minimum wins, never a negative size
  assert.equal(clampDockWidth(500, 300), DOCK_MIN_WIDTH)
})

test('a stored layout reads back; anything broken is the default, field by field', () => {
  assert.deepEqual(readDockLayout(undefined), DOCK_DEFAULT)
  assert.deepEqual(readDockLayout('side'), DOCK_DEFAULT)
  assert.deepEqual(readDockLayout({ mode: 'below', width: 640, height: 420 }), { mode: 'below', width: 640, height: 420 })
  assert.deepEqual(readDockLayout({ mode: 'left', width: 10, height: Number.NaN }), DOCK_DEFAULT)
})

test('the room a page leaves on its right: docked on the right on a wide window only', () => {
  assert.equal(dockRoom({ ...DOCK_DEFAULT, width: 600 }, true, 1600), 600 + DOCK_MARGIN)
  // the default is the 380 px panel as it was built: the 392 px the graph always left for it
  assert.equal(dockRoom(DOCK_DEFAULT, true, 1600), 392)
  assert.equal(dockRoom({ ...DOCK_DEFAULT, mode: 'below' }, true, 1600), 0)
  assert.equal(dockRoom({ ...DOCK_DEFAULT, mode: 'full' }, true, 1600), 0)
  assert.equal(dockRoom(DOCK_DEFAULT, false, 500), 0, 'a narrow window: the bottom sheet covers no column')
  assert.equal(dockRoom(undefined, true, 1600), 0)
})

test("the panel's edge by keyboard: arrows move it, Home puts the default size back, other keys pass", () => {
  const win = { width: 1600, height: 900 }
  assert.equal(dockKeyResize(DOCK_DEFAULT, 'ArrowLeft', win)?.width, DOCK_DEFAULT.width + DOCK_KEY_STEP)
  assert.equal(dockKeyResize(DOCK_DEFAULT, 'ArrowRight', win)?.width, DOCK_DEFAULT.width - DOCK_KEY_STEP)
  const below = { ...DOCK_DEFAULT, mode: 'below' as const }
  assert.equal(dockKeyResize(below, 'ArrowUp', win)?.height, DOCK_DEFAULT.height + DOCK_KEY_STEP)
  assert.equal(dockKeyResize(below, 'ArrowLeft', win), null)
  assert.deepEqual(dockKeyResize({ mode: 'side', width: 900, height: 500 }, 'Home', win), { mode: 'side', width: DOCK_DEFAULT.width, height: DOCK_DEFAULT.height })
  assert.equal(dockKeyResize({ ...DOCK_DEFAULT, mode: 'full' }, 'ArrowLeft', win), null)
  assert.equal(dockKeyResize(DOCK_DEFAULT, 'a', win), null)
})
