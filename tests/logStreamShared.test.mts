// The character channel's one IPC listener (preload/logStream.ts sharedListener): a dozen app-long
// stores follow the character, and past ten ipcRenderer warned of a leak on every dev launch
// (MaxListenersExceededWarning, 11 log:character listeners; the owner's app logs, 2026-12-05).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { sharedListener } from '../src/preload/logStream'

test('many subscribers hold one IPC listener, called in the order made, and the last remover takes it off', () => {
  const ipc = new EventEmitter()
  const follow = sharedListener<string>('log:character', ipc as never)
  const heard: string[] = []
  const offs = Array.from({ length: 12 }, (_, i) => follow((c) => heard.push(`${String(i)}:${c}`)))
  assert.equal(ipc.listenerCount('log:character'), 1, 'one listener, under the warning line of ten')
  ipc.emit('log:character', {}, 'Somechar')
  assert.deepEqual(heard, Array.from({ length: 12 }, (_, i) => `${String(i)}:Somechar`))
  for (const off of offs) off()
  assert.equal(ipc.listenerCount('log:character'), 0)
})

test('one callback subscribed twice is called twice; a remover is idempotent; leaving mid-dispatch is safe', () => {
  const ipc = new EventEmitter()
  const follow = sharedListener<number>('log:character', ipc as never)
  let n = 0
  const cb = (): void => {
    n++
  }
  const offA = follow(cb)
  const offB = follow(cb)
  ipc.emit('log:character', {}, 1)
  assert.equal(n, 2)
  offA()
  offA()
  ipc.emit('log:character', {}, 2)
  assert.equal(n, 3, 'the second subscription stands')
  const late: number[] = []
  const offSelf = follow((v) => {
    offSelf()
    late.push(v)
  })
  follow((v) => late.push(v * 10))
  ipc.emit('log:character', {}, 3)
  assert.deepEqual(late, [3, 30], 'a subscriber leaving during the call still lets the next one hear it')
  offB()
  ipc.emit('log:character', {}, 4)
  assert.deepEqual(late, [3, 30, 40])
})
