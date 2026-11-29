// EXPANSIONS AND THE CURRENT ERA (2026-11-28): the era follows the release dates, and the player
// can untick a release in Preferences > Expansions. Owner: "Lets flip it automatically on Dec 8,
// but put a section somewhere in prefernces where they can have checkbox to include expansions
// like base, nektroplos castle, kunark, etc with the dates they were released."
//
// Every test stands on an injected day (`setEraClock`) and puts the clock, the prefs and the log
// evidence back before it ends, so nothing leaks to the next test in a pooled process.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  EXPANSIONS,
  EQL_LAUNCH,
  currentEraAt,
  expansionInPlayAt,
  listedExpansions,
  normalizeExpansionPrefs,
  toggleExpansion,
  unannouncedExpansions,
  type ExpansionId
} from '../src/shared/expansions'
import { eraDisagreements } from '../src/shared/eraWarnings'
import { inEraQuests, questOutOfEra as sharedQuestOutOfEra } from '../src/shared/questEra'
import type { QuestEntry } from '../src/shared/types'
import { currentEra, setEraClock, setExpansionPrefs, TEST_DAY } from '../src/shared/eraScope'
import { KUNARK_LAUNCH } from '../src/shared/planner/statCaps'
import { eraVerdict, layeredVerdict, pageEra, questOutOfEra, zoneLeftOut } from '../src/shared/planner/era'
import { mobOutOfEra } from '../src/shared/mobEra'
import { metVersion, setMet } from '../src/shared/metInLog'
import { zoneInEra } from '../src/shared/zoneTravel'
import { zoneEntryFor } from '../src/shared/zones'
import { eraBannerFor } from '../src/shared/wikiPage'

const DEC_7_LATE = new Date(2026, 11, 7, 23, 59, 59)
const DEC_8 = new Date(2026, 11, 8, 0, 0, 0)
const DEC_9 = new Date(2026, 11, 9, 12, 0, 0)

/** Run `fn` on `day` with these unticked releases, then put everything back. */
function on(day: Date, excluded: ExpansionId[], fn: () => void): void {
  setEraClock(() => new Date(day.getTime()))
  setExpansionPrefs({ excluded })
  try {
    fn()
  } finally {
    setMet('zones', [])
    setExpansionPrefs({ excluded: [] })
    setEraClock(null)
  }
}

test('one registry: Kunark reuses KUNARK_LAUNCH, the base game is EQL launch, Velious is undated', () => {
  const kunark = EXPANSIONS.find((x) => x.id === 'kunark')
  assert.equal(kunark?.released?.getTime(), KUNARK_LAUNCH.getTime(), 'one date, not two')
  assert.equal(EXPANSIONS.find((x) => x.id === 'classic')?.released?.getTime(), EQL_LAUNCH.getTime())
  assert.deepEqual(
    listedExpansions().map((x) => x.id),
    ['classic', 'nektropos', 'kunark'],
    'Preferences lists every dated release; Velious has no date'
  )
})

test('the flip is by the date: classic up to Dec 7, Kunark from Dec 8 local midnight', () => {
  const none = { excluded: [] }
  assert.equal(currentEraAt(DEC_7_LATE, none), 'classic')
  assert.equal(currentEraAt(DEC_8, none), 'kunark')
  assert.equal(currentEraAt(DEC_9, none), 'kunark')
  assert.equal(currentEraAt(new Date(2030, 0, 1), none), 'kunark', 'Velious never comes in without a date')
})

test('an unticked Kunark stays out after its date; the base game cannot be unticked', () => {
  assert.equal(currentEraAt(DEC_9, { excluded: ['kunark'] }), 'classic')
  assert.deepEqual(normalizeExpansionPrefs({ excluded: ['classic', 'kunark', 'bogus', 'kunark'] }), { excluded: ['kunark'] })
  assert.deepEqual(normalizeExpansionPrefs(null), { excluded: [] })
  assert.equal(expansionInPlayAt('classic', DEC_9, { excluded: ['classic' as ExpansionId] }), true)
})

test('the unit tests stand on 2026-11-28 by default: classic', () => {
  assert.equal(TEST_DAY.getTime(), new Date(2026, 10, 28).getTime())
  assert.equal(currentEra(), 'classic')
})

test('after the flip, Kunark zones, banners, mobs and quests are in era; before it they are out', () => {
  const kunarkMob = { name: 'a test sarnak', eraTag: 'Kunark', outOfEra: true as const }
  on(DEC_7_LATE, [], () => {
    assert.equal(currentEra(), 'classic')
    assert.equal(eraVerdict(['Chardok']), 'out-of-era')
    assert.equal(layeredVerdict([], 'Kunark'), 'out-of-era')
    assert.equal(mobOutOfEra(kunarkMob), true)
    assert.equal(questOutOfEra({ eraTag: 'Kunark' }), true)
  })
  on(DEC_9, [], () => {
    assert.equal(currentEra(), 'kunark')
    assert.equal(eraVerdict(['Chardok']), 'in-era')
    assert.equal(eraVerdict(["Sleeper's Tomb"]), 'out-of-era', 'Velious stays out')
    assert.equal(layeredVerdict([], 'Kunark'), 'in-era')
    assert.equal(mobOutOfEra(kunarkMob), false, 'the banner is re-read at runtime, not the baked flag')
    assert.equal(mobOutOfEra({ name: 'a revamp mob', eraTag: 'FearHateRevamp', outOfEra: true }), true, 'a token naming no expansion stays out')
    assert.equal(mobOutOfEra({ name: 'an old row', outOfEra: true }), true, 'no eraTag: the baked flag stands')
    assert.equal(mobOutOfEra({ name: 'a cave bat', eraTag: 'Velious' }), false, 'the banner never flags a row the build left in')
    assert.equal(questOutOfEra({ eraTag: 'Kunark' }), false)
  })
})

test('an unticked Kunark drops out of every verdict after Dec 8', () => {
  on(DEC_9, ['kunark'], () => {
    assert.equal(currentEra(), 'classic')
    assert.equal(eraVerdict(['Chardok']), 'out-of-era')
    assert.equal(mobOutOfEra({ name: 'a test sarnak', eraTag: 'Kunark', outOfEra: true }), true)
    assert.equal(questOutOfEra({ eraTag: 'Kunark' }), true)
    const chardok = zoneEntryFor('Chardok')
    assert.ok(chardok)
    assert.equal(zoneInEra(chardok), false, 'routing stays out of Kunark')
  })
})

test('ticking or unticking moves metVersion, so every era memo recomputes', () => {
  on(DEC_9, [], () => {
    const before = metVersion()
    setExpansionPrefs({ excluded: ['kunark'] })
    assert.notEqual(metVersion(), before)
    assert.equal(currentEra(), 'classic')
  })
})

test('the clock crossing Dec 8 moves metVersion too (a running app flips at midnight)', () => {
  let now = DEC_7_LATE
  setEraClock(() => now)
  try {
    const before = metVersion()
    assert.equal(currentEra(), 'classic')
    now = DEC_8
    assert.notEqual(metVersion(), before)
    assert.equal(currentEra(), 'kunark')
  } finally {
    setEraClock(null)
  }
})

test('Nektropos Castle is side content: unticked, its zones are out; the log and other zones still win', () => {
  on(DEC_9, [], () => {
    assert.equal(eraVerdict(['Nektropos Castle']), 'unknown', 'no era claim while it is ticked (as before)')
    assert.equal(zoneLeftOut('Lake Nerius'), false)
  })
  on(DEC_9, ['nektropos'], () => {
    assert.equal(currentEra(), 'kunark', 'unticking side content does not move the ladder')
    assert.equal(eraVerdict(['Nektropos Castle']), 'out-of-era')
    assert.equal(eraVerdict(['Castle Nektropos']), 'out-of-era', 'aliases too')
    assert.equal(eraVerdict(['Nektropos Undercrofts', 'Lower Guk']), 'in-era', 'any reachable source keeps it')
    setMet('zones', ['Nektropos Castle'])
    assert.equal(zoneLeftOut('Nektropos Castle'), false, 'a zone the log entered stays in (owner ruling 2026-10-17)')
  })
  on(new Date(2026, 8, 1), [], () => {
    assert.equal(zoneLeftOut('Lake Nerius'), true, 'before its release date it was not in the game')
  })
})

test('Firiona Vie is not routed through from Kunark launch (gone in EQL)', () => {
  const fv = zoneEntryFor('Firiona Vie')
  assert.ok(fv)
  on(DEC_9, [], () => {
    assert.equal(zoneInEra(fv), false)
    const chardok = zoneEntryFor('Chardok')
    assert.ok(chardok)
    assert.equal(zoneInEra(chardok), true)
  })
})

test('a page the app writes is bannered with its own era, not the player current era', () => {
  on(DEC_9, [], () => {
    assert.equal(pageEra(['Lower Guk']), 'classic')
    assert.equal(eraBannerFor(['Lower Guk']), '{{Classic Era}}', 'a classic page after the flip stays Classic')
    assert.equal(eraBannerFor(['Chardok', 'Lower Guk']), '{{Classic Era}}', 'the earliest era its zones state')
    assert.equal(eraBannerFor(['Chardok']), '{{Kunark Era}}')
    assert.equal(eraBannerFor(['Lake Nerius']), '{{Classic Era}}', 'Nektropos content is bannered Classic')
    assert.equal(eraBannerFor([]), '{{Kunark Era}}', 'no zone: the current era (the old behaviour)')
    setMet('zones', ['Chardok'])
    assert.equal(eraBannerFor(['Chardok']), '{{Kunark Era}}', 'the log does not move a page era')
  })
})

// ---- Unannounced releases and the red "!" (owner, 2026-11-28, Q7) -------------------------------

test('an unannounced release can be ticked for research; the ladder rule still holds', () => {
  assert.deepEqual(
    unannouncedExpansions().map((x) => x.id),
    ['velious']
  )
  assert.deepEqual(normalizeExpansionPrefs({ excluded: ['velious'], included: ['velious', 'kunark'] }), {
    excluded: [],
    included: ['velious']
  })
  const on = toggleExpansion({ excluded: [] }, 'velious', true)
  assert.deepEqual(on, { excluded: [], included: ['velious'] })
  assert.deepEqual(toggleExpansion(on, 'velious', false), { excluded: [] })
  assert.deepEqual(toggleExpansion({ excluded: [] }, 'kunark', false), { excluded: ['kunark'] })
  assert.deepEqual(toggleExpansion({ excluded: [] }, 'classic', false), { excluded: [] }, 'the base game does not move')
  assert.equal(currentEraAt(DEC_7_LATE, on), 'classic', 'Velious waits for Kunark')
  assert.equal(currentEraAt(DEC_9, on), 'velious')
  assert.equal(currentEraAt(DEC_9, { excluded: ['kunark'], included: ['velious'] }), 'classic')
})

test('eraDisagreements: an unannounced release ticked says research only, and what it waits for', () => {
  on(DEC_7_LATE, [], () => {
    assert.deepEqual(eraDisagreements(), [], 'agrees: nothing to say')
    setExpansionPrefs({ excluded: [], included: ['velious'] })
    const [d] = eraDisagreements()
    assert.equal(d?.kind, 'unannounced')
    assert.match(d?.text ?? '', /Scars of Velious has no release date yet/)
    assert.match(d?.text ?? '', /does not count until Rulers of Kunark is in/)
  })
  on(DEC_9, [], () => {
    setExpansionPrefs({ excluded: [], included: ['velious'] })
    assert.doesNotMatch(eraDisagreements()[0]?.text ?? '', /does not count/)
  })
})

test('eraDisagreements: an unticked release the log has been in is flagged; one it has not is not', () => {
  on(DEC_9, ['kunark'], () => {
    assert.deepEqual(eraDisagreements(), [], 'unticked and never visited: agrees')
    setMet('zones', ['Chardok'])
    const list = eraDisagreements()
    assert.equal(list.length, 1)
    assert.equal(list[0]?.kind, 'log')
    assert.match(list[0]?.text ?? '', /Rulers of Kunark is unticked, but your log has been in Chardok/)
    assert.deepEqual(eraDisagreements(undefined, undefined, 'nektropos'), [], 'only one release asked')
  })
  on(DEC_9, ['nektropos'], () => {
    setMet('zones', ['Lake Nerius', 'Nektropos Castle'])
    assert.match(eraDisagreements()[0]?.text ?? '', /Nektropos Castle is unticked, but your log has been in Lake Nerius and 1 more/)
  })
  on(DEC_7_LATE, ['kunark'], () => {
    setMet('zones', ['Chardok'])
    assert.deepEqual(eraDisagreements(), [], 'not released yet: the untick agrees with the date')
  })
})

test('main rebuilds a zone loot pack when the eras in play move (the overlay asks again)', async () => {
  const { zoneLootPack } = await import('../src/main/zoneLootPack')
  on(DEC_9, [], () => {
    const open = zoneLootPack('Chardok')
    assert.equal(zoneLootPack('Chardok'), open, 'kept while nothing moved')
    setExpansionPrefs({ excluded: ['kunark'] })
    assert.notEqual(zoneLootPack('Chardok'), open, 'a box moved: built again')
  })
})

test('unticking Nektropos Castle hides the quests that start in its zones (they are bannered Classic)', () => {
  const betrayer = { eraTag: 'Classic', startZone: 'Nektropos Castle' }
  const fishy = { eraTag: 'Classic', startZone: 'Lake Nerius' }
  const guk = { eraTag: 'Classic', startZone: 'Lower Guk' }
  on(DEC_9, [], () => {
    assert.equal(questOutOfEra(betrayer), false)
    assert.equal(sharedQuestOutOfEra(betrayer), false)
  })
  on(DEC_9, ['nektropos'], () => {
    assert.equal(questOutOfEra(betrayer), true)
    assert.equal(sharedQuestOutOfEra(fishy), true, 'questEra.ts says the same')
    assert.equal(questOutOfEra(guk), false)
    assert.deepEqual(
      inEraQuests([betrayer, guk].map((q, i) => ({ name: `q${String(i)}`, ...q }) as QuestEntry)).map((q) => q.name),
      ['q1']
    )
    setMet('zones', ['Lake Nerius'])
    assert.equal(questOutOfEra(fishy), false, 'a start zone the log entered stays in')
  })
})
