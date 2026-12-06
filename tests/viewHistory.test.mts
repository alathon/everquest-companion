// BACK PUTS THE TAB BACK AS IT WAS (src/renderer/src/lib/viewHistory.ts, owner 2026-12-05:
// "i went from a quest to a faction to an item reward and when i pressed back to the factions, my
// query filter was gone and i couldn't remember which faction i was looking at"). Pinned without
// React: the mechanism is a registry of part readers, a snapshot the router stores on the history
// entry (navOrigin.ts), and a hand-over Back and Forward make. Every arrival that must NOT restore is
// a hand-over left out.
//
//   1. a snapshot reads every mounted part of the view, and nothing of other views;
//   2. Back hands the entry's state over and each part reads its own; spent parts open fresh;
//   3. any other navigation (arriveWith null) restores nothing;
//   4. a hand-over for a different view restores nothing here;
//   5. an unregister removes only its own reader (StrictMode's mount, unmount, mount);
//   6. the owner's walk, Quests -> Factions -> Loot -> Back -> Back, with Forward, through the
//      router's own history steps.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { View } from '../src/renderer/src/appViews'
import {
  arriveWith,
  isDirty,
  lastFilter,
  markDirty,
  registerReset,
  registerViewPart,
  rememberFilter,
  resetFilters,
  resetViewHistory,
  restoredPart,
  sameValue,
  snapshotView,
  spendPart,
  subscribeDirty
} from '../src/renderer/src/lib/viewHistory'
import { NO_HISTORY, historyAfterLink, historyBack, historyForward, originTop, type NavHistory, type NavOrigin } from '../src/renderer/src/navOrigin'

test('a snapshot reads every mounted part of the view, now, and none of another view', () => {
  resetViewHistory()
  let query = 'Guards of Qeynos'
  registerViewPart('factions', 'query', () => query)
  registerViewPart('factions', 'expanded', () => new Set([262]))
  registerViewPart('loot', 'item', () => 'Bone Chips')
  query = 'Qeynos'
  const snap = snapshotView('factions')
  assert.equal(snap?.query, 'Qeynos', 'read as the view is left, not as it was registered')
  assert.deepEqual([...(snap?.expanded as Set<number>)], [262])
  assert.equal('item' in (snap ?? {}), false)
  assert.equal(snapshotView('mobs'), null, 'a view with no parts leaves no state')
})

test('a part that reads undefined is left out, and a view of only such parts leaves null', () => {
  resetViewHistory()
  registerViewPart('gear', 'scroll', () => undefined)
  assert.equal(snapshotView('gear'), null)
})

test('Back hands the state over; each part reads its own, and a spent part opens fresh', () => {
  resetViewHistory()
  arriveWith('factions', { query: 'Qeynos', expanded: [262] })
  assert.equal(restoredPart('factions', 'query'), 'Qeynos')
  assert.equal(restoredPart('factions', 'query'), 'Qeynos', 'reading does not spend: a thrown-away render reads it again')
  spendPart('factions', 'query')
  assert.equal(restoredPart('factions', 'query'), undefined, 'a remount after the first commit opens fresh')
  assert.deepEqual(restoredPart('factions', 'expanded'), [262], 'the other parts are untouched')
  assert.equal(restoredPart('factions', 'never'), undefined)
})

test('any other navigation restores nothing', () => {
  resetViewHistory()
  arriveWith('factions', { query: 'Qeynos' })
  arriveWith(null, null)
  assert.equal(restoredPart('factions', 'query'), undefined)
  arriveWith('factions', null)
  assert.equal(restoredPart('factions', 'query'), undefined, 'an entry that carried no state restores nothing')
})

test('a hand-over for a different view restores nothing here', () => {
  resetViewHistory()
  arriveWith('loot', { item: 'Bone Chips' })
  assert.equal(restoredPart('mobs', 'item'), undefined)
  spendPart('mobs', 'item')
  assert.equal(restoredPart('loot', 'item'), 'Bone Chips', 'spending for another view spends nothing')
})

test('an unregister removes only its own reader (StrictMode mounts, unmounts and mounts again)', () => {
  resetViewHistory()
  const first = registerViewPart('mobs', 'query', () => 'first')
  const second = registerViewPart('mobs', 'query', () => 'second')
  first()
  assert.equal(snapshotView('mobs')?.query, 'second', "the old mount's cleanup leaves the new reader")
  second()
  assert.equal(snapshotView('mobs'), null)
})

/** The router's `here()`: the view being left, labelled, with its parts read now (appRouting.ts). */
function here(view: View): NavOrigin {
  return { view, label: view, state: snapshotView(view) }
}

/** The router's Back or Forward: step, hand the entry's state over, report where it went. */
function step(h: NavHistory, at: View, dir: 'back' | 'forward'): { h: NavHistory; to: View } {
  const r = (dir === 'back' ? historyBack : historyForward)(h, here(at))
  assert.ok(r !== null, `${dir} from ${at} has somewhere to go`)
  arriveWith(r.to.view, r.to.state ?? null)
  return { h: r.history, to: r.to.view }
}

test("the owner's walk: Quests -> a faction -> an item reward -> Back finds the search and the faction", () => {
  resetViewHistory()
  // On a quest page.
  const offQuest = registerViewPart('quests', 'tab', () => ({ route: { kind: 'quest', page: 'Zimel’s Blades' } }))
  let h = historyAfterLink(NO_HISTORY, here('quests'), 'factions', true)
  offQuest()
  arriveWith(null, null)
  // On Factions: the link filled the search; the owner narrowed it and opened a faction.
  let query = 'Qeynos'
  let expanded: ReadonlySet<number> = new Set([262])
  const offQuery = registerViewPart('factions', 'query', () => query)
  const offOpen = registerViewPart('factions', 'expanded', () => expanded)
  // An item reward in that faction's quests opens Loot.
  h = historyAfterLink(h, here('factions'), 'loot', true)
  offQuery()
  offOpen()
  arriveWith(null, null)
  query = ''
  expanded = new Set()
  const offItem = registerViewPart('loot', 'item', () => 'Bone Chips')
  // Back.
  let r = step(h, 'loot', 'back')
  offItem()
  assert.equal(r.to, 'factions')
  assert.equal(restoredPart('factions', 'query'), 'Qeynos', 'the search is back')
  assert.deepEqual([...(restoredPart('factions', 'expanded') as Set<number>)], [262], 'the faction is open again')
  assert.equal(originTop(r.h.back)?.view, 'quests', 'Factions still shows Back to Quests')
  // Factions mounts again with what it was handed; Forward returns to the item page.
  query = 'Qeynos'
  expanded = new Set([262])
  const reQuery = registerViewPart('factions', 'query', () => query)
  const reOpen = registerViewPart('factions', 'expanded', () => expanded)
  r = step(r.h, 'factions', 'forward')
  reQuery()
  reOpen()
  assert.equal(r.to, 'loot')
  assert.equal(restoredPart('loot', 'item'), 'Bone Chips', 'Forward reopens the item the Back left')
  // And Back again finds Factions as it was a moment ago, then the quest page.
  r = step(r.h, 'loot', 'back')
  assert.equal(restoredPart('factions', 'query'), 'Qeynos')
  r = step(r.h, 'factions', 'back')
  assert.equal(r.to, 'quests')
  assert.deepEqual(restoredPart('quests', 'tab'), { route: { kind: 'quest', page: 'Zimel’s Blades' } })
  assert.equal(originTop(r.h.back), null, 'the trail behind is used up')
})

test('a chain that re-enters a tab unwinds each visit with its own state', () => {
  resetViewHistory()
  let q = 'first'
  const off = registerViewPart('mobs', 'query', () => q)
  let h = historyAfterLink(NO_HISTORY, here('mobs'), 'loot', true)
  h = historyAfterLink(h, here('loot'), 'mobs', true)
  q = 'second'
  h = historyAfterLink(h, here('mobs'), 'loot', true)
  off()
  let r = step(h, 'loot', 'back')
  assert.equal(restoredPart('mobs', 'query'), 'second')
  r = step(r.h, 'mobs', 'back')
  assert.equal(r.to, 'loot')
  r = step(r.h, 'loot', 'back')
  assert.equal(restoredPart('mobs', 'query'), 'first', 'the one slot this replaced kept only the newest')
})

// ---- filters: kept by every door, cleared by one button (owner, 2026-12-05: "sure, as long as they
// have a clear or reset button so they don't have to manually do that") ----------------------------

test('a filter is remembered as its tab unmounts, for the next arrival by any door', () => {
  resetViewHistory()
  assert.equal(lastFilter('factions', 'query'), undefined, 'nothing kept before the tab was ever left')
  rememberFilter('factions', 'query', 'karana')
  assert.equal(lastFilter('factions', 'query'), 'karana')
  assert.equal(lastFilter('mobs', 'query'), undefined, 'per tab')
})

test('the Clear filters button shows while any filter differs and resets every one of them', () => {
  resetViewHistory()
  let heard = 0
  const off = subscribeDirty(() => heard++)
  let query = 'karana'
  let hide = false
  registerReset('factions', 'query', () => {
    query = ''
    markDirty('factions', 'query', false)
  })
  registerReset('factions', 'hideMaxed', () => {
    hide = true
    markDirty('factions', 'hideMaxed', false)
  })
  markDirty('factions', 'query', true)
  markDirty('factions', 'hideMaxed', true)
  markDirty('factions', 'hideMaxed', true)
  assert.equal(heard, 2, 'listeners hear only real changes')
  assert.equal(isDirty('factions'), true)
  assert.equal(isDirty('loot'), false)
  resetFilters('factions')
  assert.deepEqual([query, hide], ['', true])
  assert.equal(isDirty('factions'), false, 'the button hides once every filter is back to its default')
  off()
})

test('filter values compare by value: strings, arrays, Sets, Maps, plain objects', () => {
  assert.equal(sameValue('', ''), true)
  assert.equal(sameValue(['WAR'], ['WAR']), true)
  assert.equal(sameValue(['WAR'], ['CLR']), false)
  assert.equal(sameValue(new Set([1, 2]), new Set([2, 1])), true)
  assert.equal(sameValue(new Set([1]), [1]), false, 'a Set is not an array')
  assert.equal(sameValue(new Map([['a', 1]]), new Map([['a', 1]])), true)
  assert.equal(sameValue({ query: '', slot: 'ALL' }, { query: '', slot: 'ALL' }), true)
  assert.equal(sameValue({ query: 'x', slot: 'ALL' }, { query: '', slot: 'ALL' }), false)
  assert.equal(sameValue({ a: 1 }, { a: 1, b: 2 }), false)
  assert.equal(sameValue(null, {}), false)
})
