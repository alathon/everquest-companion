// THE DON'T-CARE (IGNORE) FACTIONS, ONE LIST PER CHARACTER (owner, 2026-12-02: "ignores per
// character"; then "how do they have no character picked?", one character per server, no shared list;
// renderer/src/features/factions/dontCareStore.ts). The pure half: the one-time migration of the
// frozen per-machine set, characters kept apart, the no-character rule and its hover. The store
// half: what it writes to storage (never the old key), loading before the first answer, and the live
// switch on a character push. Proven on screen in tests/e2e/factions-ignore.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BY_CHARACTER_KEY,
  MACHINE_KEY,
  MIGRATED_KEY,
  createDontCareStore,
  dontCareBlockedText,
  dontCareCharacterId,
  dontCareFor,
  migrateMachineSet,
  parseByCharacter,
  parseMachineSet,
  toggledKeys,
  type DontCareBridge,
  type DontCareStorage
} from '../src/renderer/src/features/factions/dontCareStore'
import type { CharacterRef } from '../src/shared/types'

const PRIM: CharacterRef = { name: 'Primitive', server: 'Freeport', logPath: 'a' }
const ALT: CharacterRef = { name: 'Alterna', server: 'freeport', logPath: 'b' }
const LATER: CharacterRef = { name: 'Newcomer', server: 'Oasis', logPath: 'c' }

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

test('migration: the old set goes to every known character without an entry, once, as its own copy', () => {
  const machine = ['lady vox']
  const m = migrateMachineSet({ primitive_freeport: [] }, machine, ['primitive_freeport', 'alterna_freeport', '', 'alterna_freeport'])
  assert.deepEqual(m.map, { primitive_freeport: [], alterna_freeport: ['lady vox'] }, 'an entry, even empty, is never overwritten')
  assert.deepEqual(m.to, ['alterna_freeport'])
  assert.equal(m.stamp, true)
  assert.notEqual(m.map.alterna_freeport, machine, 'the copy is its own array')
  // Old marks and nobody to give them to: wait (no stamp), so a character seen later still gets them.
  assert.deepEqual(migrateMachineSet({}, machine, ['']), { map: {}, to: [], stamp: false })
  // No old marks: nothing to carry, stamp at once.
  assert.deepEqual(migrateMachineSet({}, [], []), { map: {}, to: [], stamp: true })
})

test('reading: own entry, else nothing (no character, or one without an entry); no machine fallback', () => {
  const all = { primitive_freeport: ['nagafen'], alterna_freeport: [] }
  assert.deepEqual(dontCareFor(all, 'primitive_freeport'), ['nagafen'])
  assert.deepEqual(dontCareFor(all, 'alterna_freeport'), [])
  assert.deepEqual(dontCareFor(all, 'newone_freeport'), [])
  assert.deepEqual(dontCareFor(all, ''), [])
})

test('the hover on a greyed toggle: loading and no character say why; a character has none', () => {
  assert.equal(dontCareBlockedText('ready'), null)
  assert.match(dontCareBlockedText('none') ?? '', /^No character yet\./)
  assert.match(dontCareBlockedText('loading') ?? '', /character/)
})

test('toggling flips one key, lowercased', () => {
  assert.deepEqual(toggledKeys(['a'], 'B'), ['a', 'b'])
  assert.deepEqual(toggledKeys(['a', 'b'], 'a'), ['b'])
})

/** A Map-backed storage and a bridge whose character the test pushes; answers held until released. */
function harness(
  seed: Record<string, string> = {},
  startWith: CharacterRef | null = null,
  listed: readonly CharacterRef[] = [PRIM, ALT]
): {
  mem: Map<string, string>
  writes: string[]
  push: (c: CharacterRef | null) => void
  settle: () => Promise<void>
  store: ReturnType<typeof createDontCareStore>
} {
  const mem = new Map(Object.entries(seed))
  const writes: string[] = []
  const storage: DontCareStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      writes.push(k)
      mem.set(k, v)
    }
  }
  let cb: ((c: CharacterRef | null) => void) | null = null
  const bridge: DontCareBridge = {
    getCharacter: () => Promise.resolve(startWith),
    listCharacters: () => Promise.resolve([...listed]),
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
  return { mem, writes, push: (c) => cb?.(c), settle: () => new Promise((r) => setTimeout(r, 0)), store }
}

const stored = (mem: Map<string, string>): Record<string, unknown> => JSON.parse(mem.get(BY_CHARACTER_KEY) ?? '{}') as Record<string, unknown>

test('store: loading until the first answer; a toggle then does nothing and writes nothing', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox"]' }, PRIM)
  assert.equal(h.store.snapshot().status, 'loading')
  assert.equal(h.store.snapshot().keys.size, 0)
  h.store.toggle('nagafen')
  assert.deepEqual(h.writes, [], 'nothing written while loading')
  await h.settle()
  assert.equal(h.store.snapshot().status, 'ready')
  assert.deepEqual([...h.store.snapshot().keys], ['lady vox'], 'the click made while loading was not applied')
})

test('store: no character: empty, read-only, nothing written to either key', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox"]', [BY_CHARACTER_KEY]: '{"primitive_freeport":["nagafen"]}', [MIGRATED_KEY]: '{}' }, null)
  await h.settle()
  assert.equal(h.store.snapshot().status, 'none')
  assert.equal(h.store.snapshot().keys.size, 0, 'no shared list: the machine set is not shown')
  h.store.toggle('nagafen')
  h.store.toggle('lady vox')
  assert.equal(h.store.snapshot().keys.size, 0)
  assert.deepEqual(h.writes, [], 'no write at all')
  assert.equal(h.mem.get(MACHINE_KEY), '["lady vox"]')
  assert.equal(h.mem.get(BY_CHARACTER_KEY), '{"primitive_freeport":["nagafen"]}')
})

test('store: the migration copies the old set to every listed character once, then stamps; the old key is never written', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox"]' }, PRIM)
  await h.settle()
  assert.deepEqual(stored(h.mem), { primitive_freeport: ['lady vox'], alterna_freeport: ['lady vox'] }, 'Alterna too, though not attached')
  assert.notEqual(h.mem.get(MIGRATED_KEY), undefined, 'stamped')
  h.store.toggle('nagafen')
  assert.deepEqual([...h.store.snapshot().keys].sort(), ['lady vox', 'nagafen'])

  h.push(ALT)
  assert.deepEqual([...h.store.snapshot().keys], ['lady vox'], 'Alterna has the old mark, not Primitive`s new one')
  h.store.toggle('lady vox')
  assert.deepEqual([...h.store.snapshot().keys], [])

  h.push(PRIM)
  assert.deepEqual([...h.store.snapshot().keys].sort(), ['lady vox', 'nagafen'], 'Primitive kept its own marks')
  h.push(ALT)
  assert.deepEqual([...h.store.snapshot().keys], [], 'a removed mark does not come back')

  // A character first seen after the stamp starts with nothing: the old set is not a shared list.
  h.push(LATER)
  assert.deepEqual([...h.store.snapshot().keys], [])
  assert.equal(h.store.snapshot().status, 'ready')

  assert.equal(h.mem.get(MACHINE_KEY), '["lady vox"]', 'the old key is kept as it was, for an older build')
  assert.equal(h.writes.includes(MACHINE_KEY), false, 'and never written')
  assert.deepEqual(stored(h.mem), { primitive_freeport: ['lady vox', 'nagafen'], alterna_freeport: [] })
})

test('store: a later launch (stamped) never carries again, and never reads the old key', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox","nagafen"]', [BY_CHARACTER_KEY]: '{"primitive_freeport":[]}', [MIGRATED_KEY]: '{"at":"x","to":[]}' }, ALT)
  await h.settle()
  assert.deepEqual([...h.store.snapshot().keys], [], 'Alterna, listed but after the stamp: nothing')
  assert.deepEqual(h.writes, [])
})

test('store: old marks with no character known wait for one, then go to it (and the listed ones)', async () => {
  const h = harness({ [MACHINE_KEY]: '["lady vox"]' }, null, [])
  await h.settle()
  assert.equal(h.mem.get(MIGRATED_KEY), undefined, 'not stamped while nobody is known')
  h.push(PRIM)
  assert.deepEqual([...h.store.snapshot().keys], ['lady vox'])
  assert.notEqual(h.mem.get(MIGRATED_KEY), undefined)
})

test('store: a failed character list still migrates to the attached character', async () => {
  const mem = new Map([[MACHINE_KEY, '["lady vox"]']])
  const store = createDontCareStore(
    () => ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) }),
    () => ({
      getCharacter: () => Promise.resolve(PRIM),
      listCharacters: () => Promise.reject(new Error('folder away')),
      onCharacter: () => () => undefined
    })
  )
  store.subscribe(() => undefined)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual([...store.snapshot().keys], ['lady vox'])
})

test('store: characters are kept apart, and a switch to no character empties the set', async () => {
  const h = harness({}, PRIM)
  await h.settle()
  h.store.toggle('nagafen')
  h.push(ALT)
  assert.deepEqual([...h.store.snapshot().keys], [])
  h.store.toggle('lady vox')
  h.push(null)
  assert.equal(h.store.snapshot().status, 'none')
  assert.equal(h.store.snapshot().keys.size, 0)
  h.push(PRIM)
  assert.deepEqual([...h.store.snapshot().keys], ['nagafen'])
  assert.deepEqual(stored(h.mem), { primitive_freeport: ['nagafen'], alterna_freeport: ['lady vox'] })
})

test('store: a real push wins over a late bootstrap answer', async () => {
  const h = harness({}, PRIM)
  h.push(ALT)
  await h.settle()
  h.store.toggle('nagafen')
  assert.deepEqual([...h.store.snapshot().keys], ['nagafen'], 'still Alterna`s set')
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
    () => ({ getCharacter: () => Promise.resolve(PRIM), listCharacters: () => Promise.resolve([]), onCharacter: () => () => undefined })
  )
  store.subscribe(() => undefined)
  await new Promise((r) => setTimeout(r, 0))
  assert.doesNotThrow(() => store.toggle('nagafen'))
  assert.deepEqual([...store.snapshot().keys], ['nagafen'])
})
