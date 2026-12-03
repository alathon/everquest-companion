// navHidden.test.mts - hiding tabs from the left menu (owner, relayed 2026-12-02: "in the expanded
// view, they can add a tab to IGNORE (eye icon), and to get it back maybe a button or preference
// somewhere that lets them show them"; src/shared/navHidden.ts). The stored list and the
// visible-rows rule, then source pins for the wiring. The rendered menu is tests/e2e/nav-rail.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  NAV_HIDDEN_KEY,
  NEVER_HIDDEN,
  canHide,
  groupShown,
  hiddenRows,
  readHiddenTabs,
  rowShow,
  setTabHidden,
  writeHiddenTabs
} from '../src/shared/navHidden'

const src = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('the list lives in renderer localStorage, app-wide, under one key', () => {
  assert.equal(NAV_HIDDEN_KEY, 'eq.nav.hidden')
  const hook = src('../src/renderer/src/components/useNavHidden.ts')
  assert.match(hook, /useRawPref\(NAV_HIDDEN_KEY\)/)
  // Not per character: no character in the key, no IPC.
  assert.doesNotMatch(hook, /character|window\.eq\./i)
})

test('a stored list is read forgivingly: absent or junk is nothing hidden', () => {
  assert.deepEqual(readHiddenTabs(null), [])
  assert.deepEqual(readHiddenTabs(''), [])
  assert.deepEqual(readHiddenTabs('not json'), [])
  assert.deepEqual(readHiddenTabs('{"maps":true}'), [])
  assert.deepEqual(readHiddenTabs('["maps", 3, null, "maps", "quests", "bad id!", ""]'), ['maps', 'quests'])
})

test('Preferences can never be hidden, even by a hand-edited list', () => {
  assert.deepEqual([...NEVER_HIDDEN], ['preferences'])
  assert.equal(canHide('preferences'), false)
  assert.equal(canHide('overview'), true)
  assert.deepEqual(readHiddenTabs('["preferences","maps"]'), ['maps'])
  assert.deepEqual(setTabHidden([], 'preferences', true), [])
})

test('hide and show one tab; an empty list removes the key', () => {
  let list = setTabHidden([], 'maps', true)
  list = setTabHidden(list, 'maps', true)
  list = setTabHidden(list, 'quests', true)
  assert.deepEqual(list, ['maps', 'quests'], 'no duplicates, in the order hidden')
  assert.equal(writeHiddenTabs(list), '["maps","quests"]')
  assert.deepEqual(readHiddenTabs(writeHiddenTabs(list)), list, 'a round trip')
  assert.deepEqual(setTabHidden(list, 'maps', false), ['quests'])
  assert.equal(writeHiddenTabs([]), null)
  assert.equal(writeHiddenTabs(setTabHidden(['maps'], 'maps', false)), null)
})

test('a hidden row draws nothing, unless its tab is on screen: then it stays, marked', () => {
  const maps = { view: 'maps' }
  assert.equal(rowShow(maps, [], 'overview'), 'shown')
  assert.equal(rowShow(maps, ['maps'], 'overview'), 'hidden')
  assert.equal(rowShow(maps, ['maps'], 'maps'), 'current')
  // An area row stays while ANY of its tabs is up (Gear opens Exaltations, the Wish list...).
  const gear = { view: 'gear', area: ['gear', 'planner', 'wishlist'] }
  assert.equal(rowShow(gear, ['gear'], 'planner'), 'current')
  assert.equal(rowShow(gear, ['gear'], 'maps'), 'hidden')
})

test('a group with every row hidden has no heading; the foot counts what is hidden', () => {
  const config = [{ view: 'alerts' }, { view: 'timers' }]
  assert.equal(groupShown(config, ['alerts'], 'overview'), true)
  assert.equal(groupShown(config, ['alerts', 'timers'], 'overview'), false)
  assert.equal(groupShown(config, ['alerts', 'timers'], 'timers'), true, 'its tab on screen keeps it')
  const rows = [{ view: 'overview' }, ...config, { view: 'maps' }]
  assert.deepEqual(hiddenRows(rows, ['maps', 'alerts', 'gone']).map((r) => r.view), ['alerts', 'maps'], 'menu order, unknown ids ignored')
})

test('the eye is the expanded menu only, beside the row button, and every surface shares the hook', () => {
  const rows = src('../src/renderer/src/components/NavRows.tsx')
  assert.match(rows, /\{!rail && \(\s*<NavHideEye/)
  assert.match(rows, /if \(show === 'hidden'\) return null/)
  assert.match(rows, /if \(!groupShown\(group\.rows, hide\.hidden, view\)\) return null/)
  const eye = src('../src/renderer/src/components/NavHideEye.tsx')
  assert.match(eye, /position: 'absolute'/)
  assert.match(eye, /width: 16/, 'the row button’s own right gutter, clear of "(beta)" and the AA "!"')
  const drawer = src('../src/renderer/src/components/NavDrawer.tsx')
  assert.match(drawer, /const hide = useNavHidden\(\)/)
  assert.match(drawer, /<NavRowButton row=\{PREFERENCES\} view=\{view\} rail=\{rail\} onSelect=\{onSelect\} \/>/, 'Preferences takes no hide')
  const prefs = src('../src/renderer/src/features/preferences/NavMenuSetting.tsx')
  assert.match(prefs, /useNavHidden\(\)/)
  assert.match(prefs, /NAV_TABS\.map/)
  assert.match(src('../src/renderer/src/components/NavHiddenFoot.tsx'), /if \(list\.length === 0\) return null/)
})
