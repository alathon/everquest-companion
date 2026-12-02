// The Macros tab's reference (fork #12): AA Activation IDs read from the shipped wiki table, the
// command list and its search, putting a picked command or AA into a line, and groups' members.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  aaActivations,
  activationOf,
  activationWho,
  activationsOf,
  altActHint,
  altActIdOf,
  findActivations,
  insertAltAct
} from '../src/shared/macros/aaActivations'
import { COMMAND_GROUPS, MACRO_COMMANDS, MACRO_RULES, findCommands, insertCommand } from '../src/shared/macros/commands'
import { putTagOn, tagGroupMacros, tagMacros } from '../src/shared/macros/groups'
import { addMacro, emptyLibrary, newMacro } from '../src/shared/macros/library'
import { addSet, findSet, newSet } from '../src/shared/macros/sets'
import type { AaTableRow } from '../src/shared/aaTable.generated'
import type { Mint } from '../src/shared/macros/types'

test('the reporter\'s example: Cannibalization is /alt act 47, a Shaman AA', () => {
  const canni = aaActivations().find((a) => a.name === 'Cannibalization')
  assert.ok(canni)
  assert.equal(canni.id, 47)
  assert.equal(activationWho(canni), 'Shaman')
  assert.equal(canni.refresh, '0:03:00')
  assert.equal(canni.timer, 101, "the game's window (2026-11-25), not the wiki's 2")
  assert.ok(!canni.text.startsWith('Ability Activation ID'))
})

test('every activated AA of the shipped table is read, passives are not', () => {
  const all = aaActivations()
  assert.ok(all.length >= 40, `only ${String(all.length)} read`)
  assert.ok(all.every((a) => Number.isInteger(a.id) && a.id > 0))
  assert.equal(all.find((a) => a.name === 'Combat Fury'), undefined)
  // The wiki writes this one without the space: "Ability Activation ID:558".
  assert.equal(all.find((a) => a.name === 'Turn Undead')?.id, 558)
})

test('activations sort General, Archetype, then by class and name', () => {
  const rows: AaTableRow[] = [
    { section: 'class', class: 'Wizard', name: 'B', ranks: 1, cost: '1', text: 'Ability Activation ID: 3 - Refresh Time: 0:01:00 - Ability Timer(s): 8. x' },
    { section: 'class', class: 'Bard', name: 'Z', ranks: 1, cost: '1', text: 'Ability Activation ID: 4. y' },
    { section: 'general', name: 'Passive', ranks: 1, cost: '1', text: 'This passive ability does it.' },
    { section: 'general', name: 'A', ranks: 1, cost: '1', text: 'Ability Activation ID: 1 - Refresh Time: 6:00:00 - Ability Timer(s): 99. z' },
    { section: 'archetype', name: 'C', ranks: 1, cost: '1', text: 'Ability Activation ID: 2 - Refresh Time: 0:00:07 - Ability Timer(s): 2. w' }
  ]
  assert.deepEqual(
    activationsOf(rows).map((a) => a.name),
    ['A', 'C', 'Z', 'B']
  )
  const z = activationOf(rows[1])
  assert.equal(z?.refresh, '')
  assert.equal(z?.timer, null)
  assert.equal(z?.text, 'y')
  assert.equal(activationOf(rows[2]), null)
})

test('finding an AA by name, class or id', () => {
  const all = aaActivations()
  assert.ok(findActivations(all, 'canni').some((a) => a.id === 47))
  assert.ok(findActivations(all, 'shaman').every((a) => a.className === 'Shaman' || /shaman/i.test(a.text) || /shaman/i.test(a.name)))
  assert.ok(findActivations(all, '47').some((a) => a.name === 'Cannibalization'))
  assert.equal(findActivations(all, '').length, all.length)
  assert.deepEqual(findActivations(all, 'nothing-is-called-this'), [])
})

test('an /alt act line names the AA it fires', () => {
  const all = aaActivations()
  assert.equal(altActIdOf('/alt act 47'), 47)
  assert.equal(altActIdOf('  /ALT ACTIVATE 47 '), 47)
  assert.equal(altActIdOf('/alternateadv act 47'), 47)
  assert.equal(altActIdOf('/alt act Cannibalization'), null)
  assert.equal(altActIdOf('/alt list'), null)
  assert.deepEqual(altActHint('/alt act 47', all), { warning: false, text: 'Activates Cannibalization (Shaman).' })
  const unknown = altActHint('/alt act 99999', all)
  assert.equal(unknown?.warning, false)
  assert.match(unknown?.text ?? '', /not in the app's AA list/)
  assert.equal(altActHint('/say hi', all), null)
})

test('a picked AA goes into the line', () => {
  assert.deepEqual(insertAltAct('', { start: 0, end: 0 }, 47), { line: '/alt act 47', cursor: 11 })
  assert.deepEqual(insertAltAct('/alt act', { start: 8, end: 8 }, 47), { line: '/alt act 47', cursor: 11 })
  assert.deepEqual(insertAltAct('/alt act ', { start: 9, end: 9 }, 47), { line: '/alt act 47', cursor: 11 })
  assert.deepEqual(insertAltAct('/pause 5, /alt act ', { start: 19, end: 19 }, 47), { line: '/pause 5, /alt act 47', cursor: 21 })
  assert.deepEqual(insertAltAct('/alt act 12', { start: 9, end: 11 }, 47), { line: '/alt act 47', cursor: 11 })
})

test('the command list: every row is well formed and in a known group', () => {
  const seen = new Set<string>()
  for (const c of MACRO_COMMANDS) {
    assert.ok(c.command.startsWith('/'), c.command)
    assert.equal(c.command, c.command.toLowerCase(), c.command)
    assert.ok(c.syntax.toLowerCase().startsWith(c.command), `${c.command}: ${c.syntax}`)
    assert.ok(c.insert.startsWith(c.command), c.command)
    assert.ok((COMMAND_GROUPS as readonly string[]).includes(c.group))
    assert.ok(c.example === undefined || c.example.startsWith('/'), c.command)
    assert.ok(!seen.has(c.command), `twice: ${c.command}`)
    seen.add(c.command)
  }
  // /echo does not exist in the game (BRANCH_NOTES, capture trigger): never offer it.
  assert.ok(!seen.has('/echo'))
  for (const must of ['/pause', '/alt act', '/memspellslot', '/cast', '/assist', '/target', '/pet attack', '/waypoint', '/doability']) assert.ok(seen.has(must), must)
})

test('finding a command by name, by what it does, and by group', () => {
  assert.ok(findCommands(MACRO_COMMANDS, 'pause').some((c) => c.command === '/pause'))
  assert.ok(findCommands(MACRO_COMMANDS, 'memorizes').some((c) => c.command === '/memspellslot'))
  const pet = findCommands(MACRO_COMMANDS, '', 'pet')
  assert.ok(pet.length > 0 && pet.every((c) => c.group === 'pet'))
  assert.equal(findCommands(MACRO_COMMANDS, '').length, MACRO_COMMANDS.length)
  assert.deepEqual(findCommands(MACRO_COMMANDS, 'pause', 'chat'), [])
})

test('a picked command goes into the line; /pause goes in front', () => {
  const cmd = (name: string) => {
    const c = MACRO_COMMANDS.find((x) => x.command === name)
    assert.ok(c, name)
    return c
  }
  assert.deepEqual(insertCommand('', { start: 0, end: 0 }, cmd('/assist')), { line: '/assist ', cursor: 8 })
  assert.deepEqual(insertCommand('/gsay hi ', { start: 9, end: 9 }, cmd('/assist')), { line: '/gsay hi /assist ', cursor: 17 })
  assert.deepEqual(insertCommand('/cast 1', { start: 7, end: 7 }, cmd('/pause')), { line: '/pause 10, /cast 1', cursor: 11 })
  // A line that already pauses takes the text at the caret like any other.
  assert.deepEqual(insertCommand('/pause 5, ', { start: 10, end: 10 }, cmd('/pause')), { line: '/pause 5, /pause 10, ', cursor: 21 })
})

test('every rule says where it comes from', () => {
  assert.ok(MACRO_RULES.length > 5)
  for (const r of MACRO_RULES) assert.ok(['game', 'guide', 'measured'].includes(r.source), r.text)
  assert.ok(MACRO_RULES.some((r) => r.text.includes('/help normal')))
})

function testMint(): Mint {
  let n = 0
  return { id: () => `m${String(++n)}`, now: () => 1000 }
}

test('a group\'s members, in the order they go onto buttons', () => {
  const mint = testMint()
  let library = emptyLibrary()
  const names = ['Way 10', 'Way 2', 'Way 1', 'Other']
  const ids: string[] = []
  for (const name of names) {
    const m = newMacro(mint, { name, lines: ['/waypoint 1, 2'] })
    ids.push(m.id)
    library = addMacro(library, m)
  }
  library = tagMacros(library, { macroIds: ids.slice(0, 3), tag: 'Crypt Ways', on: true }, 1)
  assert.deepEqual(
    tagGroupMacros(library, 'crypt ways').map((m) => m.name),
    ['Way 1', 'Way 2', 'Way 10']
  )
  const set = newSet(mint, 'Drywrought')
  library = addSet(library, set)
  library = putTagOn(library, set.id, 'crypt ways')
  const slots = findSet(library, set.id)?.slots ?? {}
  assert.deepEqual(Object.values(slots).sort(), ids.slice(0, 3).sort())
  assert.deepEqual(tagGroupMacros(library, ''), [])
})
