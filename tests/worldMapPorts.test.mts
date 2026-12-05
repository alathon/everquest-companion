// The World map's Ports layer (shared/worldMap/ports.ts; owner 2026-12-04: "the world map needs DRU and WIZ
// ports (chip/button at the top for Show Ports)"): the Closest port card's table folded per drawn zone,
// druid and wizard apart, cheapest first, items left out, and the hover naming the spells.

import test from 'node:test'
import assert from 'node:assert/strict'
import type { ZonePort } from '../src/shared/zoneTravel'
import { hasPort, portCastText, portLine, worldPorts } from '../src/shared/worldMap/ports'

const port = (zone: string, via: ZonePort['via'], spell: string, o: { level?: number; group?: boolean } = {}): ZonePort => ({ zone, zoneName: zone, via, spell, group: o.group === true, ...(o.level === undefined ? {} : { level: o.level }) })

const TABLE: ZonePort[] = [
  port('commons', 'druid', 'Circle of Commons', { level: 29, group: true }),
  port('commons', 'druid', 'Ring of Commons', { level: 19 }),
  port('commons', 'wizard', 'Common Portal', { level: 39, group: true }),
  port('commons', 'wizard', 'Common Gate', { level: 24 }),
  port('commons', 'wizard', 'Common Gate', { level: 24 }),
  port('cazicthule', 'item', 'Cazic Thule Port'),
  port('cazicthule', 'wizard', 'Cazic Temple Gate', { level: 23 }),
  port('dreadlands', 'druid', 'Ring of the Combines', { level: 24 })
]

const drawn = (z: string): boolean => z !== 'dreadlands'

test('per drawn zone, druid and wizard apart, cheapest first, each spell once', () => {
  const by = worldPorts(TABLE, drawn)
  const c = by.get('commons')
  assert.deepEqual(
    c?.druid.map((x) => x.spell),
    ['Ring of Commons', 'Circle of Commons']
  )
  assert.deepEqual(
    c?.wizard.map((x) => x.spell),
    ['Common Gate', 'Common Portal']
  )
  assert.equal(by.has('dreadlands'), false, 'a zone the map does not draw (out of era) wears no mark')
  assert.deepEqual(by.get('cazicthule')?.druid, [], 'an item port is not a druid or wizard port')
  assert.equal(by.get('cazicthule')?.wizard.length, 1)
})

test('the hover names every spell with its level and whether the group goes', () => {
  const c = worldPorts(TABLE, drawn).get('commons')
  assert.equal(c?.title, 'Druid: Ring of Commons (L19), Circle of Commons (L29, group) · Wizard: Common Gate (L24), Common Portal (L39, group)')
  assert.equal(worldPorts(TABLE, drawn).get('cazicthule')?.title, 'Wizard: Cazic Temple Gate (L23)')
  assert.equal(portCastText({ spell: 'X', group: false }), 'X')
  assert.equal(portLine([]), '')
})

test('has a port: of the classes picked, or of either', () => {
  const by = worldPorts(TABLE, drawn)
  assert.equal(hasPort(by.get('commons'), ['druid']), true)
  assert.equal(hasPort(by.get('cazicthule'), ['druid']), false)
  assert.equal(hasPort(by.get('cazicthule'), []), true)
  assert.equal(hasPort(undefined, []), false)
})
