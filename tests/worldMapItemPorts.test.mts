// The World map's Clickables and Consumables layers (shared/worldMap/itemPorts.ts; owner 2026-12-04, K2:
// "sure their own mark/chip maybe? (Ports) (clickables) (consumables)?"): the Closest port card's item rows
// folded per drawn zone, used-up items apart from clickables, the ones the player holds marked and first,
// and each chip showing only its own kind.

import test from 'node:test'
import assert from 'node:assert/strict'
import type { ZonePort } from '../src/shared/zoneTravel'
import { itemPortText, shownItemPorts, worldItemPorts } from '../src/shared/worldMap/itemPorts'

const item = (zone: string, name: string, spell: string, o: { consumable?: boolean; group?: boolean } = {}): ZonePort => ({
  zone,
  zoneName: zone,
  via: 'item',
  spell,
  item: name,
  group: o.group === true,
  ...(o.consumable === true ? { consumable: true } : {})
})

const TABLE: ZonePort[] = [
  item('cazicthule', 'Thulian Wand', 'Cazic Portal', { group: true }),
  item('cazicthule', 'Lizard Blood Potion', 'Cazic Gate', { consumable: true }),
  item('commons', 'Leatherfoot Raider Skullcap', 'Ring of Commons'),
  item('fieldofbone', 'Potion of the Bone Field', 'Field of Bone Port', { consumable: true }),
  item('fieldofbone', '10 Dose Potion of the Bone Field', 'Field of Bone Port', { consumable: true }),
  item('fieldofbone', 'Potion of the Bone Field', 'Field of Bone Port', { consumable: true }),
  item('thurgadina', 'Vial of Velium Vapors', 'Thurgadin Gate', { consumable: true }),
  { zone: 'commons', zoneName: 'commons', via: 'druid', spell: 'Ring of Commons', level: 19, group: false }
]

const drawn = (z: string): boolean => z !== 'thurgadina'
const owned = (name: string): boolean => name === 'Potion of the Bone Field' || name === 'Thulian Wand'

test('per drawn zone, clickables apart from used-up items, each item once, casts left to the Ports layer', () => {
  const by = worldItemPorts(TABLE, drawn, owned)
  assert.deepEqual(
    by.get('cazicthule')?.click.map((x) => x.item),
    ['Thulian Wand']
  )
  assert.deepEqual(
    by.get('cazicthule')?.consumable.map((x) => x.item),
    ['Lizard Blood Potion']
  )
  assert.equal(by.get('commons')?.click.length, 1, 'the druid ring is not an item')
  assert.equal(by.has('thurgadina'), false, 'a zone the map does not draw wears no mark')
  assert.deepEqual(
    by.get('fieldofbone')?.consumable.map((x) => x.item),
    ['Potion of the Bone Field', '10 Dose Potion of the Bone Field'],
    'the one you hold first, then by name; the duplicate row once'
  )
})

test('owned is marked per item and per kind, and the hover names the items', () => {
  const bone = worldItemPorts(TABLE, drawn, owned).get('fieldofbone')
  assert.equal(bone?.consumable[0].owned, true)
  assert.equal(bone?.consumable[1].owned, false)
  assert.deepEqual(bone?.owned, { click: false, consumable: true })
  assert.equal(bone?.title.consumable, 'Potion of the Bone Field (Field of Bone Port, you have it), 10 Dose Potion of the Bone Field (Field of Bone Port)')
  assert.equal(worldItemPorts(TABLE, drawn, owned).get('cazicthule')?.title.click, 'Thulian Wand (Cazic Portal, group, you have it)')
  assert.equal(itemPortText({ item: 'X', spell: 'Y', group: false, owned: false }), 'X (Y)')
})

test('real data: the Consumables layer draws Cazic Thule`s P, Lizard Blood Potion, and the port potions (owner 2026-12-04)', async () => {
  // The owner saw nothing under Consumables (2026-12-04): the dev app's MAIN was from before the merge (it ran
  // without --watch), so the renderer's new chips read the old table, which had no potions and no consumable
  // flag. This pins the table and the fold together, from the committed corpora.
  const { portsInEra, zonePorts } = await import('../src/main/zonePorts')
  const rows = portsInEra(zonePorts(), 'classic')
  const shown = shownItemPorts(
    worldItemPorts(rows, () => true, () => false),
    { click: false, consumable: true }
  )
  const cazic = shown?.get('cazicthule')
  assert.deepEqual(
    cazic?.consumable.map((x) => x.item),
    ['Lizard Blood Potion']
  )
  assert.deepEqual(cazic?.click, [], 'the Thulian Wand is a clickable, not drawn by this chip')
  assert.deepEqual([...(shown?.keys() ?? [])].sort(), ['cazicthule', 'everfrost', 'fieldofbone', 'innothule', 'thurgadina'])
})

test('each chip shows only its own kind; zones left with none drop out; both off draws nothing', () => {
  const all = worldItemPorts(TABLE, drawn, owned)
  const clicks = shownItemPorts(all, { click: true, consumable: false })
  assert.deepEqual([...(clicks?.keys() ?? [])].sort(), ['cazicthule', 'commons'])
  assert.deepEqual(clicks?.get('cazicthule')?.consumable, [])
  const potions = shownItemPorts(all, { click: false, consumable: true })
  assert.deepEqual([...(potions?.keys() ?? [])].sort(), ['cazicthule', 'fieldofbone'])
  assert.equal(shownItemPorts(all, { click: false, consumable: false }), undefined)
  assert.equal(shownItemPorts(undefined, { click: true, consumable: true }), undefined)
})
