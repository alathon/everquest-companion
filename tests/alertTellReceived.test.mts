// The Tell received preset fires on a player's tell and never on the player's own AFK auto-reply
// echo (2026-12-06, owner: Malkil's log), read as the engine reads a raw trigger (alerts_rules.rs:
// the whole raw line, case-insensitive); and step 4 of the trigger migration, which moves a stored
// copy of the old pattern and leaves an edited one alone. Lines are synthetic, in the log's shapes.
//
// Run: `node --import tsx --test tests/alertTellReceived.test.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AlertDef } from '../src/shared/types'
import { TELL_ALERT_ID, TELL_RECEIVED_REGEX, VERIFIED_ALERT_GROUPS, alertGroupDefs } from '../src/shared/alertGroups'
import { ALERT_TRIGGER_MIGRATION_VERSION, migrateAlertTriggers } from '../src/main/data/alertDefMigrations'

const TS = '[Sat Dec 05 23:12:01 2026] '

function tellDef(): AlertDef {
  const group = VERIFIED_ALERT_GROUPS.find((g) => g.id === 'tells')
  assert.ok(group, 'the tells group is offered')
  const [def] = alertGroupDefs(group)
  return def
}

function fires(line: string): boolean {
  const def = tellDef()
  assert.equal(def.trigger.type, 'raw')
  if (def.trigger.type !== 'raw') return false
  return new RegExp(def.trigger.regex, 'i').test(line)
}

test('a player tell fires the preset', () => {
  assert.equal(tellDef().id, TELL_ALERT_ID)
  assert.deepEqual(tellDef().trigger, { type: 'raw', regex: TELL_RECEIVED_REGEX })
  assert.equal(fires(`${TS}Soandso tells you, 'want a port?'`), true)
  assert.equal(fires(`${TS}Drywrought tells you, 'Malkil tells you, 'x''`), true, 'a tell quoting a tell is still a tell')
})

test("the player's own AFK auto-reply echo never fires it", () => {
  assert.equal(fires(`${TS}You told Drywrought, 'Malkil tells you, 'I am busy right now.''`), false)
  assert.equal(fires(`${TS}You told Soandso, 'Malkil tells you, 'afk''`), false)
})

test('a tell received while AFK still fires: AFK is not a mute (owner, 2026-12-06)', () => {
  // The order the game writes it: AFK on, the incoming tell, then the auto-reply it sends back.
  const lines = [
    `${TS}You are now A.F.K. (Away From Keyboard).`,
    `${TS}Drywrought tells you, 'you there?'`,
    `${TS}You told Drywrought, 'Malkil tells you, 'I am AFK right now.''`
  ]
  assert.deepEqual(lines.map(fires), [false, true, false], 'the incoming tell fires; only the outgoing echo is silent')
})

test('outgoing tells, channels, group chat and NPC speech stay silent', () => {
  for (const line of [
    `${TS}You told Soandso, 'on my way'`,
    `${TS}Soandso tells General:1, 'Soandso tells you, 'lol''`,
    `${TS}Soandso tells the group, 'inc'`,
    `${TS}You tell your party, 'inc'`,
    `${TS}Rykkerr told you, 'Attacking a rat Master.'`,
    `${TS}Merko Quetalis tells you, 'Greetings, traveler.'`,
    `${TS}*Inte Akera tells you, 'Hail.'`
  ]) {
    assert.equal(fires(line), false, line)
  }
})

const OLD_TRIGGER = { type: 'raw', regex: "\\] .+ tells you, '" } as const

function storedTell(over: Partial<AlertDef> = {}): AlertDef {
  return {
    id: TELL_ALERT_ID,
    name: 'Tell received',
    enabled: true,
    trigger: OLD_TRIGGER,
    sound: { packId: 'my-pack', soundId: 'my-sound' },
    cooldownMs: 2000,
    note: 'mine',
    ...over
  } as AlertDef
}

test("step 4 narrows a stored copy of the old pattern, keeping the player's sound and cooldown", () => {
  assert.equal(ALERT_TRIGGER_MIGRATION_VERSION, 4)
  assert.equal(new RegExp(OLD_TRIGGER.regex, 'i').test(`${TS}You told Drywrought, 'Malkil tells you, 'afk''`), true, 'the old pattern fired on the echo')
  for (const from of [0, 3]) {
    const { alerts, changed } = migrateAlertTriggers([storedTell()], from)
    assert.equal(changed, 1, `from ${String(from)}`)
    assert.deepEqual(alerts[0], { ...storedTell(), trigger: tellDef().trigger })
  }
})

test('step 4 leaves an edited tell def, a current store and other ids alone', () => {
  const edited = [storedTell({ trigger: { type: 'raw', regex: "tells you, '" } })]
  assert.equal(migrateAlertTriggers(edited, 3).alerts, edited, "an edited def is the player's")
  const current = [storedTell()]
  assert.equal(migrateAlertTriggers(current, 4).alerts, current, 'a store already at 4 runs nothing')
  assert.equal(migrateAlertTriggers([storedTell({ id: 'alert:my-tells' })], 3).changed, 0, 'only the group def id')
})
