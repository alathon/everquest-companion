// The mote loot alert also speaks for Fragments of Potential (Kunark readiness P0 #1, 2026-11-29):
// the group def's item matcher, read as the engine reads a `/…/` where spec (alerts_rules.rs:
// case-insensitive), and step 3 of the trigger migration, which carries a stored def the app wrote
// before fragments onto the widened matcher and leaves a def the player edited alone.
//
// Run: `npm test`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AlertDef } from '../src/shared/types'
import {
  MOTE_ALERT_ID,
  MOTE_OR_FRAGMENT_ITEM,
  POISON_SLOW_ALERT_ID,
  VERIFIED_ALERT_GROUPS,
  alertGroupDefs
} from '../src/shared/alertGroups'
import { ALERT_TRIGGER_MIGRATION_VERSION, migrateAlertTriggers } from '../src/main/data/alertDefMigrations'

function moteDef(): AlertDef {
  const group = VERIFIED_ALERT_GROUPS.find((g) => g.id === 'motes')
  assert.ok(group, 'the mote group is offered')
  const [def] = alertGroupDefs(group)
  return def
}

/** Whether the mote def fires on a loot event of `item`, the way the engine tests a where spec. */
function fires(item: string): boolean {
  const def = moteDef()
  assert.equal(def.trigger.type, 'event')
  if (def.trigger.type !== 'event') return false
  assert.equal(def.trigger.kind, 'loot')
  const spec = def.trigger.where?.item ?? ''
  assert.ok(spec.startsWith('/') && spec.endsWith('/'), spec)
  return new RegExp(spec.slice(1, -1), 'i').test(item)
}

test('the mote alert fires on every mote and every Fragment of Potential, under the same id', () => {
  assert.equal(moteDef().id, MOTE_ALERT_ID)
  assert.deepEqual(moteDef().trigger, { type: 'event', kind: 'loot', where: { item: MOTE_OR_FRAGMENT_ITEM } })
  for (const item of ['Mote of Infinitesimal Potential', 'Mote of Potential', 'Mote of Ascendant Potential']) {
    assert.equal(fires(item), true, item)
  }
  for (const item of ['Fragment of Major Potential', 'Fragment of Potential', 'Fragment of Infinitesimal Potential']) {
    assert.equal(fires(item), true, item)
  }
})

test('the mote alert stays silent on other loot, a non-Potential fragment included', () => {
  for (const item of ['Bone Chips', 'Fragment of a Broken Sword', 'Fragment of Major Potential Shard', 'Remote of Potential']) {
    assert.equal(fires(item), false, item)
  }
})

const OLD_TRIGGER = { type: 'event', kind: 'loot', where: { item: '/^Mote of /' } } as const

function storedMote(over: Partial<AlertDef> = {}): AlertDef {
  return {
    id: MOTE_ALERT_ID,
    name: 'Mote dropped',
    enabled: true,
    trigger: OLD_TRIGGER,
    sound: { packId: 'my-pack', soundId: 'my-sound' },
    cooldownMs: 9000,
    note: 'mine',
    ...over
  } as AlertDef
}

test('step 3 widens the stored mote def the app wrote, keeping the player\'s sound and cooldown', () => {
  assert.equal(ALERT_TRIGGER_MIGRATION_VERSION, 3)
  for (const from of [0, 2]) {
    const { alerts, changed } = migrateAlertTriggers([storedMote()], from)
    assert.equal(changed, 1, `from ${String(from)}`)
    assert.deepEqual(alerts[0], { ...storedMote(), trigger: moteDef().trigger })
  }
})

test('step 3 leaves an edited mote def, a current store and every other def alone', () => {
  const edited = storedMote({ trigger: { type: 'event', kind: 'loot', where: { item: '/^Mote of Major/' } } })
  const same = [edited]
  assert.equal(migrateAlertTriggers(same, 2).alerts, same, 'an edited def is the player\'s')
  const old = [storedMote()]
  assert.equal(migrateAlertTriggers(old, 3).alerts, old, 'a store already at 3 runs nothing')
  const other = [storedMote({ id: 'alert:my-own-motes' })]
  assert.equal(migrateAlertTriggers(other, 2).changed, 0, 'only the group def id')
  // The rogue-slow def's own steps do not touch the mote def, and the mote step does not touch it.
  const slow = { ...storedMote(), id: POISON_SLOW_ALERT_ID, trigger: { type: 'event', kind: 'poisonProc', where: { effect: 'slow' } } } as AlertDef
  assert.equal(migrateAlertTriggers([slow], 2).changed, 0)
})
