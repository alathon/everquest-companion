// useRowFlash — the Guide heatmap's 5-second row highlight, run for real through `hookHost`
// (no DOM in the unit suite; read that file's header). Timers are node:test's mock timers.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mountHook } from './hookHost.mjs'
import { ROW_FLASH_MS, useRowFlash } from '../src/renderer/src/features/leveling/guide/useRowFlash'

test('a click lights the row for exactly 5 seconds, then it clears', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = mountHook(() => useRowFlash())
  assert.equal(host.value.flashed, null)
  host.act(() => {
    host.value.flash('Kithicor Forest')
  })
  assert.equal(host.value.flashed, 'Kithicor Forest')
  host.act(() => {
    t.mock.timers.tick(ROW_FLASH_MS - 1)
  })
  assert.equal(host.value.flashed, 'Kithicor Forest')
  host.act(() => {
    t.mock.timers.tick(1)
  })
  assert.equal(host.value.flashed, null)
  host.unmount()
})

test('a new click moves the light and restarts the 5 seconds', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = mountHook(() => useRowFlash())
  host.act(() => {
    host.value.flash('Kithicor Forest')
  })
  host.act(() => {
    t.mock.timers.tick(3000)
  })
  host.act(() => {
    host.value.flash('Plane of Hate 4')
  })
  assert.equal(host.value.flashed, 'Plane of Hate 4')
  // the first click's timer would have fired here: it was cleared
  host.act(() => {
    t.mock.timers.tick(2000)
  })
  assert.equal(host.value.flashed, 'Plane of Hate 4')
  host.act(() => {
    t.mock.timers.tick(ROW_FLASH_MS - 2000)
  })
  assert.equal(host.value.flashed, null)
  host.unmount()
})

test('a second click on the lit row restarts it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = mountHook(() => useRowFlash())
  host.act(() => {
    host.value.flash('Kithicor Forest')
  })
  host.act(() => {
    t.mock.timers.tick(4000)
  })
  host.act(() => {
    host.value.flash('Kithicor Forest')
  })
  host.act(() => {
    t.mock.timers.tick(4000)
  })
  assert.equal(host.value.flashed, 'Kithicor Forest')
  host.act(() => {
    t.mock.timers.tick(1000)
  })
  assert.equal(host.value.flashed, null)
  host.unmount()
})

test('unmounting clears the timer', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = mountHook(() => useRowFlash())
  host.act(() => {
    host.value.flash('Kithicor Forest')
  })
  host.unmount()
  t.mock.timers.tick(ROW_FLASH_MS * 2)
  // a timer that still fired would have written null into the state; this render would show it
  assert.equal(host.render().flashed, 'Kithicor Forest')
})
