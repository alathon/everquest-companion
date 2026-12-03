// THE DON'T-CARE (IGNORE) FACTIONS, PER CHARACTER (owner, 2026-12-02: "ignores per character";
// renderer/src/features/factions/dontCareStore.ts). The pure half: the one-time carry-over of the old
// per-machine set, its guard, characters kept apart, the no-character rule. The store half: what it
// writes to storage, and the live switch on a character push. Proven on screen in
// tests/e2e/factions-ignore.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BY_CHARACTER_KEY,
  MACHINE_KEY,
  createDontCareStore,
  dontCareCharacterId,
  dontCareFor,
  parseByCharacter,
  parseMachineSet,
  toggledKeys,
  withCarryOver,
  type DontCareBridge,
  type DontCareStorage
} from '../src/renderer/src/features/factions/dontCareStore'
import type { CharacterRef } from '../src/shared/types'

const PRIM: CharacterRef = { name: 'Primitive', server: 'Freeport', logPath: 'a' }
const ALT: CharacterRef = { name: 'Alterna', server: 'freeport', logPath: 'b' }

test('the character id is main`s characterId: <name>_<server>, lowercased; none is empty', () => {
  assert.equal(dontCareCharacterId(PRIM), 'primitive_freeport')
  assert.equal(dontCareCharacterId(null), '')
  assert.equal(dontCareCharacterId(undefined), '')
})

test('parsing: the machine array and the per-character map, garbage reads as empty', () => {
  assert.deepEqual(parseMachineSet('["Lady Vox","lady vox","Nagafen"]'), ['lady vox', 'nagafen'])
  for (const bad of [null, '', 'nope', '{}', '42', 'null']) assert.deepEqual(parseMachineSet(bad), [])
  assert.deepEqual(parseByCharacter('{"a_x":["One"],"b_x":"bad","c_x":[]}'), { a_x: ['one'], c_x: [] })
  for (const bad of [null, '', 'nope', '[]', '42', 'null']) assert.deepEqual(parseByCharacter(bad), {})
})

test('carry-over: a character not seen yet gets a copy of the machine set, once', () => {
  const machine = ['lady vox']
  const first = withCarryOver({}, machine, 'primitive_freeport')
  assert.deepEqual(first, { primitive_freeport: ['lady vox'] })
  // The entry is the guard: seen again (even after every mark was removed), nothing is carried.
  assert.equal(withCarryOver({ primitive_freeport: [] }, machine, 'primitive_freeport'), null)
  assert.equal(withCarryOver({}, machine, ''), null, 'no character: nothing to carry')
  // The copy is its own array: the machine list is not shared with the entry.
  assert.notEqual(first?.primitive_freeport, machine)
})

test('reading: own entry, else the machine set (no character, or one not seen yet)', () => {
  const all = { primitive_freeport: ['nagafen'], alterna_freeport: [] }
  const machine = ['lady vox']
  assert.deepEqual(dontCareFor(all, machine, 'primitive_freeport'), ['nagafen'])
  assert.deepEqual(dontCareFor(all, machine, 'alterna_freeport'), [], 'an empty entry is an answer')
  assert.deepEqual(dontCareFor(all, machine, 'newone_freeport'), ['lady vox'])
  assert.deepEqual(dontCareFor(all, machine, ''), ['lady vox'])
})

test('toggling flips one key, lowercased', () => {
  assert.deepEqual(toggledKeys(['a'], 'B'), ['a', 'b'])
  assert.deepEqual(toggledKeys(['a', 'b'], 'a'), ['b'])
})

/** A Map-backed storage and a bridge whose character the test pushes. */
function harness(seed: Record<string, string> = {}, startWith: CharacterRef | null = null): {
  mem: Map<string, string>
  push: (c: CharacterRef | null) => void
  settle: () => Promise<void>
  store: ReturnType<typeof createDontCareStore>
} {
  const mem = new Map(Object.entries(seed))
  const storage: DontCareStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) }
  let cb: ((c: CharacterRef | null) => void) | null = null
  const bridge: DontCareBridge = {
    getCharacter: () => Promise.resolve(startWith),
    onCharacter: (f) => {
      cb = f
      return () => undefined
    }
  }
  const store = createDontCareStore(
    () => storage,
    () => bridge
  )
  store.subscribe(() => undefined)
  return { mem, push: (c) => cb?.(c), settle: () => new Promise((r) => setTimeout(r, 0)), store }
}

const stored = (mem: Map<string, string>): Record<string, unknown> => JSON.parse(mem.get(BY_CHARACTER_KEY) ?? '{}') as Record<string, unknown>

test('store: an old machine mark shows for every character on first sight, then each changes alone', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox"]' }, PRIM)
  await h.settle()
  assert.deepEqual([...h.store.snapshot()], ['lady vox'], 'Primitive starts with the machine mark')
  assert.deepEqual(stored(h.mem), { primitive_freeport: ['lady vox'] }, 'the carry-over is saved at first sight')
  h.store.toggle('nagafen')
  assert.deepEqual([...h.store.snapshot()].sort(), ['lady vox', 'nagafen'])

  h.push(ALT)
  assert.deepEqual([...h.store.snapshot()], ['lady vox'], 'Alterna starts with the machine mark, not Primitive`s new one')
  h.store.toggle('lady vox')
  assert.deepEqual([...h.store.snapshot()], [], 'Alterna cares about Lady Vox again')

  h.push(PRIM)
  assert.deepEqual([...h.store.snapshot()].sort(), ['lady vox', 'nagafen'], 'Primitive kept its own marks')
  h.push(ALT)
  assert.deepEqual([...h.store.snapshot()], [], 'a removed mark does not come back (the guard)')

  assert.equal(h.mem.get(MACHINE_KEY), '["lady vox"]', 'the machine key is kept as it was, for an older build')
  assert.deepEqual(stored(h.mem), { primitive_freeport: ['lady vox', 'nagafen'], alterna_freeport: [] })
})

test('store: with no character the machine set is read and written, as before', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox"]' }, null)
  await h.settle()
  assert.deepEqual([...h.store.snapshot()], ['lady vox'])
  h.store.toggle('nagafen')
  assert.equal(h.mem.get(MACHINE_KEY), '["lady vox","nagafen"]')
  assert.equal(h.mem.get(BY_CHARACTER_KEY), undefined, 'no character entry is made')
  // A character seen after that starts with the machine set, the no-character mark included.
  h.push(PRIM)
  assert.deepEqual([...h.store.snapshot()].sort(), ['lady vox', 'nagafen'])
  // Back to no character: the machine set again, untouched by the character's own marks.
  h.store.toggle('lady vox')
  h.push(null)
  assert.deepEqual([...h.store.snapshot()].sort(), ['lady vox', 'nagafen'])
})

test('store: a real push wins over a late bootstrap answer', async () => {
  const h = harness({}, PRIM)
  h.push(ALT)
  h.store.toggle('nagafen')
  await h.settle()
  assert.deepEqual([...h.store.snapshot()], ['nagafen'], 'still Alterna`s set')
  assert.deepEqual(stored(h.mem), { alterna_freeport: ['nagafen'] })
})

test('store: the snapshot keeps its identity until a toggle or a switch', async () => {
  const h = harness({}, PRIM)
  await h.settle()
  const a = h.store.snapshot()
  assert.equal(h.store.snapshot(), a)
  h.store.toggle('x')
  assert.notEqual(h.store.snapshot(), a)
})

test('store: a storage that throws keeps the marks for this run and never throws', async () => {
  const bad: DontCareStorage = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    }
  }
  const store = createDontCareStore(
    () => bad,
    () => ({ getCharacter: () => Promise.resolve(PRIM), onCharacter: () => () => undefined })
  )
  store.subscribe(() => undefined)
  await new Promise((r) => setTimeout(r, 0))
  assert.doesNotThrow(() => store.toggle('nagafen'))
  assert.deepEqual([...store.snapshot()], ['nagafen'])
})
