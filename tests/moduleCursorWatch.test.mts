// An overlay window's watch list (efficiency review 2026-12-03, preload/moduleCursors.ts): main
// sends a window only the cursors of the modules it reads, and this is what tells it which.
// A listener that names no module asks for every one; the list goes out only when it changes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createModuleWatch } from '../src/preload/moduleCursors'

test('the list is reported when it changes, and only then', () => {
  const sent: (string[] | null)[] = []
  const watch = createModuleWatch((ids) => sent.push(ids))
  const offA = watch('progression')
  const offB = watch('progression')
  const offC = watch('loot')
  assert.deepEqual(sent, [['progression'], ['loot', 'progression']], 'a second reader of a module reported again')
  offB()
  assert.equal(sent.length, 2, 'one of two readers leaving changed nothing')
  offC()
  offC()
  assert.deepEqual(sent.at(-1), ['progression'], 'a release is not idempotent')
  assert.equal(sent.length, 3)
  offA()
  assert.deepEqual(sent.at(-1), [], 'the last reader leaving leaves an empty list')
})

test('a listener that names no module asks for every cursor', () => {
  const sent: (string[] | null)[] = []
  const watch = createModuleWatch((ids) => sent.push(ids))
  watch('eventFeed')
  const offAll = watch(undefined)
  assert.equal(sent.at(-1), null)
  offAll()
  assert.deepEqual(sent.at(-1), ['eventFeed'])
})

test('main sends each overlay only what it reads, and the whole beat to one that never said', () => {
  const src = readFileSync(new URL('../src/main/worldRebuilt.ts', import.meta.url), 'utf8')
  const fanout = /export function sendCursorsToModuleOverlays\([\s\S]*?\n\}/.exec(src)
  assert.ok(fanout)
  assert.match(fanout[0], /watching\.get\(w\.webContents\.id\) \?\? null/, 'an unreported window is not sent everything')
  assert.match(fanout[0], /reads === null \? frames : frames\.filter/)
  assert.match(fanout[0], /if \(mine\.length > 0\) w\.webContents\.send\(IPC\.onModulesChanged, mine\)/)
  assert.match(src, /sender\.once\('destroyed'/, 'a closed window\'s list is never forgotten')
})

test('the meters are pinged on the engine\'s combat cursor alone, which reaches no window', () => {
  const src = readFileSync(new URL('../src/main/dataServer/serveDeltas.ts', import.meta.url), 'utf8')
  const body = /export function pushModuleChanged\([\s\S]*?\n\}/.exec(src)
  assert.ok(body)
  const branch = /if \(moduleId === COMBAT_CURSOR\) \{([\s\S]*?)\n {2}\}/.exec(body[0])
  assert.ok(branch, 'the combat cursor is not told apart')
  assert.match(branch[1], /notifyCombatActivity\(\)/)
  assert.match(branch[1], /return/, 'the combat cursor falls through to the windows')
  assert.equal((body[0].match(/notifyCombatActivity\(\)/g) ?? []).length, 1, 'another cursor pings the meters too')
  assert.match(src, /export const COMBAT_CURSOR = 'combat'/)
  // The engine announces it under the same id (engined ingest.rs).
  const engine = readFileSync(new URL('../engine/crates/engined/src/ingest.rs', import.meta.url), 'utf8')
  assert.match(engine, /pub const COMBAT_CURSOR: &str = "combat";/)
})
