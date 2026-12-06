// Pure unit tests for THE MOUSE'S BACK BUTTON (JOS-201) — both halves of it, neither needing a
// DOM, a log or an Electron.
//
// The feature is three pieces: a main-process predicate deciding which `app-command` means "back"
// (src/main/appBack.ts), a renderer rule deciding what "back" means where the reader is standing
// (src/renderer/src/backTargets.ts), and a React seam bolting them together (appBack.tsx, covered
// by tests/e2e/deep-link-back.e2e.mts because a subscription and a mount order are not things a
// pure test can see). What is pinned here is exactly what could quietly rot:
//   1. the command list stays CLOSED — `app-command` carries dozens of shell/media verbs and this
//      app answers one of them, so a substring test or a widened set is a regression, not a
//      convenience;
//   2. `browser-forward` is the FORWARD button and nothing else (since 2026-12-05 the app has a
//      trail ahead: a Back leaves its entry there, navOrigin.ts), and it is never read as Back;
//   3. the innermost registered affordance wins, because that is what a reader means by "back";
//   4. a target that reports it did nothing FALLS THROUGH instead of swallowing the press — the
//      same boolean contract JOS-43's `NavBack.back()` owes its callers;
//   5. unregistering is BY ID, so two live affordances retiring out of order cannot leave a dead
//      closure holding the button;
//   6. with nothing registered and nothing parked, a press is a no-op that says so.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isBackCommand, isForwardCommand } from '../src/main/appBack'
import { addTarget, altArrow, removeTarget, runBack, type BackTarget } from '../src/renderer/src/backTargets'

test('only browser-backward is the Back button', () => {
  assert.equal(isBackCommand('browser-backward'), true)
  // The rest of what Windows can raise on this event. None of them navigate this app.
  for (const cmd of [
    'browser-forward',
    'browser-refresh',
    'browser-stop',
    'browser-search',
    'browser-favorites',
    'browser-home',
    'media-play-pause',
    'media-nexttrack',
    'volume-mute',
    'volume-up',
    'app-left',
    ''
  ]) {
    assert.equal(isBackCommand(cmd), false, cmd)
  }
})

test('only browser-forward is the Forward button, and it is never Back', () => {
  assert.equal(isForwardCommand('browser-forward'), true)
  assert.equal(isBackCommand('browser-forward'), false)
  for (const cmd of ['browser-backward', 'browser-refresh', 'browser-home', 'media-nexttrack', 'Browser-Forward', 'browser-forwards', '']) {
    assert.equal(isForwardCommand(cmd), false, cmd)
  }
})

test('the command match is exact — no substring, no case folding', () => {
  assert.equal(isBackCommand('Browser-Backward'), false)
  assert.equal(isBackCommand('xbrowser-backward'), false)
  assert.equal(isBackCommand('browser-backwards'), false)
})

/** A target that records it ran and reports whether it handled the press. */
function spy(id: number, handled: boolean, log: number[]): BackTarget {
  return {
    id,
    run: () => {
      log.push(id)
      return handled
    }
  }
}

test('the innermost registered affordance wins', () => {
  const log: number[] = []
  const stack = addTarget(addTarget([], spy(1, true, log)), spy(2, true, log))
  assert.equal(
    runBack(stack, () => {
      log.push(-1)
      return true
    }),
    true
  )
  // Only the top ran: the outer affordance and the app-level fallback were never asked.
  assert.deepEqual(log, [2])
})

test('a target that handled nothing falls through to the next, then to the fallback', () => {
  const log: number[] = []
  const stack = addTarget(addTarget([], spy(1, false, log)), spy(2, false, log))
  assert.equal(
    runBack(stack, () => {
      log.push(-1)
      return true
    }),
    true
  )
  assert.deepEqual(log, [2, 1, -1])
})

test('with nothing on screen, the app-level fallback is the whole answer', () => {
  const log: number[] = []
  assert.equal(
    runBack([], () => {
      log.push(-1)
      return true
    }),
    true
  )
  assert.deepEqual(log, [-1])
})

test('a press with nowhere to go is a no-op that reports itself as one', () => {
  assert.equal(
    runBack([], () => false),
    false
  )
})

test('unregistering is by id, so affordances retiring out of order retire the right one', () => {
  const log: number[] = []
  let stack = addTarget(addTarget([], spy(1, true, log)), spy(2, true, log))
  // The OUTER one leaves first (a tab switch under an open dialog): the inner must survive.
  stack = removeTarget(stack, 1)
  assert.deepEqual(
    stack.map((t) => t.id),
    [2]
  )
  runBack(stack, () => false)
  assert.deepEqual(log, [2])
  // And retiring an id that is already gone changes nothing.
  assert.deepEqual(removeTarget(removeTarget(stack, 2), 2), [])
})

test('the stack functions never mutate the array they were handed', () => {
  const log: number[] = []
  const before: BackTarget[] = [spy(1, true, log)]
  addTarget(before, spy(2, true, log))
  removeTarget(before, 1)
  assert.deepEqual(
    before.map((t) => t.id),
    [1]
  )
})

test('Alt+Left is Back and Alt+Right is Forward, with Alt alone (owner, 2026-12-05: "ALT+LEFT and ALT+RIGHT sure")', () => {
  const key = (k: string, mods: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}): Parameters<typeof altArrow>[0] => ({
    key: k,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods
  })
  assert.equal(altArrow(key('ArrowLeft', { altKey: true })), 'back')
  assert.equal(altArrow(key('ArrowRight', { altKey: true })), 'forward')
  assert.equal(altArrow(key('ArrowLeft')), null, 'a plain arrow moves the caret')
  assert.equal(altArrow(key('ArrowLeft', { altKey: true, shiftKey: true })), null, 'Shift selects')
  assert.equal(altArrow(key('ArrowRight', { altKey: true, ctrlKey: true })), null)
  assert.equal(altArrow(key('ArrowUp', { altKey: true })), null)
})
