// What a step costs or risks, by rule (scripts/sources/questStepFacts.ts, plan D20): receipt lines
// tied to the one turn-in they sit under, the catalog's hits on a quest's only hand-in, a kill's
// hits from the mob page, a danger in the step's own words. Hand-written pages in the wiki's quest
// format (shapes from the committed quest cache; wiki text, not game log). Then the item and NPC
// names the owner checked (2026-12-02), against the committed caches.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildQuestNames, pageKey } from '../scripts/sources/questNames'
import { findItem } from '../scripts/sources/questItemPack'
import { looseName } from '../scripts/sources/questNpcPack'
import { readQuestPackInputs } from '../scripts/sources/questPackInputs'
import { mobHits, receiptBlocks, ruleWarn, withMobFactions, withPageFacts, WARN_MAX } from '../scripts/sources/questStepFacts'
import type { PageFacts } from '../scripts/sources/questStepFacts'
import type { QuestEntry } from '../src/shared/types'
import type { QuestStep } from '../src/shared/quests/types'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'

const NAMES = buildQuestNames({
  itemTitles: ['runnyeye warbeads', 'stein of ulissa', 'gnoll fang', 'bat wing'],
  items: {},
  mobs: [
    { page: 'Byzar Bloodforge', name: 'Byzar Bloodforge' },
    { page: 'Vira', name: 'Vira' },
    { page: 'Guard Tyme', name: 'Guard Tyme' }
  ],
  redirects: [],
  questPages: []
})

const PAGE = `== Walkthrough ==
'''Hand [[Byzar Bloodforge]] 4 [[RunnyEye Warbeads]].'''

: Byzar Bloodforge says, 'You finally have proven yourself a warrior!'

<div class="facblock">
* Your faction standing with [[Storm Guard]] got better.
* Your faction standing with [[Craknek Warriors]] got worse.
</div>
{{YouGainExperience}}

'''Give [[Gnoll Fang]] to [[Guard Tyme]]:'''
* Your faction standing with [[Guards of Qeynos]] has been adjusted by 5.
`

const step = (s: Partial<QuestStep> & Pick<QuestStep, 'kind' | 'text'>, order = 0): QuestStep => ({ id: `s${String(order)}`, order, ...s })
const STEPS: QuestStep[] = [
  step({ kind: 'give', text: 'Give 4 RunnyEye Warbeads to Byzar Bloodforge', npc: 'Byzar Bloodforge', gives: [{ item: 'RunnyEye Warbeads', count: 4 }] }, 0),
  step({ kind: 'give', text: 'Give Gnoll Fang to Guard Tyme', npc: 'Guard Tyme', gives: [{ item: 'Gnoll Fang' }] }, 1)
]
const CATALOG: QuestEntry = {
  name: 'Q',
  page: 'Q',
  factions: [
    { name: 'Storm Guard', up: true },
    { name: 'Craknek Warriors', up: false },
    { name: 'Guards of Qeynos', up: true, amount: 5 }
  ]
}
const facts = (wikitext: string, catalog: QuestEntry = CATALOG): PageFacts => ({ catalog, blocks: receiptBlocks(wikitext, NAMES) })
const hits = (s: QuestStep): string[] => (s.factions ?? []).map((f) => `${f.faction} ${f.up ? '+' : '-'}${f.amount === undefined ? '' : String(Math.abs(f.amount))}${f.from ? ` (${f.from})` : ''}`)

test('receipt lines go on the one turn-in they sit under: a facblock or a run of plain receipt lines', () => {
  const blocks = receiptBlocks(PAGE, NAMES)
  assert.equal(blocks.length, 2)
  assert.deepEqual(blocks[0].npcs, ['Byzar Bloodforge', 'Byzar Bloodforge'])
  assert.deepEqual(blocks[0].items, ['RunnyEye Warbeads'])
  const out = withPageFacts(STEPS, facts(PAGE))
  assert.deepEqual(hits(out[0]), ['Storm Guard +', 'Craknek Warriors -'])
  assert.deepEqual(hits(out[1]), ['Guards of Qeynos +5'])
})

test('a receipt that fits two give steps, or that sits under no turn-in, ties to none', () => {
  const twins = [STEPS[0], step({ ...STEPS[0], text: 'Give 4 more RunnyEye Warbeads to Byzar Bloodforge' }, 1)]
  assert.deepEqual(withPageFacts(twins, facts(PAGE)).map(hits), [[], []])
  const loose = `== Notes ==\nKilling the guards is a bad idea.\n<div class="facblock">\n* Your faction standing with [[Storm Guard]] got worse.\n</div>\n`
  assert.deepEqual(receiptBlocks(loose, NAMES), [])
})

test('two receipts on one step that disagree on a direction tie nothing: no guess', () => {
  const page = `'''Hand [[Byzar Bloodforge]] 4 [[RunnyEye Warbeads]].'''\n* Your faction standing with [[Storm Guard]] got better.\n\n'''Hand [[Byzar Bloodforge]] the [[RunnyEye Warbeads]] (evil version).'''\n* Your faction standing with [[Storm Guard]] got worse.\n`
  assert.deepEqual(hits(withPageFacts([STEPS[0]], facts(page, { name: 'Q', page: 'Q' }))[0]), [])
})

test("a quest's only hand-in takes the catalog's hits when no receipt was tied; not when the receipts are mixed", () => {
  const one = [STEPS[1]]
  assert.deepEqual(hits(withPageFacts(one, { catalog: CATALOG, blocks: [] })[0]), ['Storm Guard +', 'Craknek Warriors -', 'Guards of Qeynos +5'])
  assert.deepEqual(hits(withPageFacts(one, { catalog: { ...CATALOG, repeatMixed: true }, blocks: [] })[0]), [])
  // two hand-ins and no receipt tied: the hits stay on the quest ("at some step")
  assert.deepEqual(withPageFacts(STEPS, { catalog: CATALOG, blocks: [] }).map(hits), [[], []])
})

test("a step's own factions and warn stand; the rules only fill what is absent, so a second run changes nothing", () => {
  const own = [{ ...STEPS[0], factions: [{ faction: 'Storm Guard', up: false }], warn: 'the guards attack' }, STEPS[1]]
  const once = withPageFacts(own, facts(PAGE))
  assert.deepEqual(hits(once[0]), ['Storm Guard -'])
  assert.equal(once[0].warn, 'the guards attack')
  assert.deepEqual(withPageFacts(once, facts(PAGE)), once)
})

test("the catalog's repeat step is a turn-in already read", () => {
  const catalog: QuestEntry = { name: 'Q', page: 'Q', repeatStep: { giver: 'Guard Tyme', items: ['Gnoll Fang'], factions: [{ name: 'Guards of Qeynos', up: true, amount: 2 }] } }
  assert.deepEqual(withPageFacts(STEPS, { catalog, blocks: [] }).map(hits), [[], ['Guards of Qeynos +2']])
})

test('a danger in the step\'s own words, from a closed list: not negated, not "if KOS", not inside a quote', () => {
  assert.equal(ruleWarn("Target bloody gnome captive and say, 'map'. NOTE: The pirate will attack you if in wolf form!"), 'The pirate will attack you if in wolf form!')
  assert.equal(ruleWarn('Give Shimmering Pearl to Zordak -- causes him to repop and attack you - kill and loot the heart'), 'causes him to repop and attack you')
  assert.equal(ruleWarn('He is KoS and you will need an enchanter to charm him.'), 'He is KoS')
  assert.equal(ruleWarn('You need to be non-KoS with Bloodmaw to turn in.'), undefined)
  assert.equal(ruleWarn('If KOS, get an invis and sneak through the main tunnel.'), undefined)
  assert.equal(ruleWarn("'swear' to her that you will kill Plimptos."), undefined)
  assert.equal(ruleWarn("Say 'the guards will attack you' to the gnome."), undefined)
  assert.equal(ruleWarn('Hand the gem to the gnome.'), undefined)
  const long = ruleWarn(`The ${'very '.repeat(40)}angry guard will attack you on sight`)
  assert.ok(long !== undefined && long.length <= WARN_MAX && long.endsWith('…'), long)
})

test("a kill takes its mob's hits, marked from the mob; an amount only for one stated figure", () => {
  const mob = { factions: ['Storm Guard', 'Craknek Warriors', 'Miners Guild 249', 'Deepmuses'], factionAmounts: ['-30', '10', '-30..-10', '-5?'] }
  assert.deepEqual(mobHits(mob), [
    { faction: 'Storm Guard', up: false, amount: -30, from: 'mob' },
    { faction: 'Craknek Warriors', up: true, amount: 10, from: 'mob' },
    { faction: 'Miners Guild 249', up: false, from: 'mob' },
    { faction: 'Deepmuses', up: false, from: 'mob' }
  ])
  // a bullet with no amount string is a lowering of unstated size (the field lists what a kill lowers)
  assert.deepEqual(mobHits({ factions: ['Guards of Qeynos'] }), [{ faction: 'Guards of Qeynos', up: false, from: 'mob' }])
})

test('the mob rule fills kill steps only, and never names a faction the step already states (an override kill keeps the rule)', () => {
  const steps = [
    step({ kind: 'kill', text: 'Kill Guard Tyme', npc: 'Guard Tyme', factions: [{ faction: 'Storm Guard', up: true }] }, 0),
    step({ kind: 'give', text: 'Give Gnoll Fang to Guard Tyme', npc: 'Guard Tyme' }, 1),
    step({ kind: 'kill', text: 'Kill nobody we know', npc: 'Nobody' }, 2)
  ]
  const mobs = new Map([['Guard Tyme', { factions: ['Storm Guard', 'Guards of Qeynos'], factionAmounts: ['-5', '-20'] }]])
  const out = withMobFactions(steps, (npc) => mobs.get(npc))
  assert.deepEqual(out.map(hits), [['Storm Guard +', 'Guards of Qeynos -20 (mob)'], [], []])
  assert.deepEqual(withMobFactions(out, (npc) => mobs.get(npc)), out, 'a second run adds nothing')
})

// ---- the names the owner checked (coordinator's measure of 2026-12-02), on the committed caches ----

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const inputs = readQuestPackInputs(ROOT)
const dir = join(ROOT, 'src/renderer/src/data/eqlegends')
const read = (f: string): unknown => JSON.parse(readFileSync(join(dir, f), 'utf8'))
const pack = loadQuestPack({ details: read('questDetails.json'), items: read('questItems.json'), npcs: read('questNpcs.json'), quests: inputs.quests })
const redirectTo = new Map(inputs.redirects.map((r) => [r.from.toLowerCase(), r.to]))

test('a #fragment is no page: "Bunker Cell #1" is page Bunker Cell, through its redirect', () => {
  assert.equal(pageKey('Bunker Cell #1'), 'bunker cell')
  assert.equal(pageKey('Copper Ring'), 'copper ring')
  if (redirectTo.get('bunker cell') === undefined) return
  assert.equal(inputs.names.redirect('Bunker Cell #1'), redirectTo.get('bunker cell'))
  assert.ok(inputs.names.isItem('Bunker Cell #1'))
  const info = pack.items['Bunker Cell #1'] as (typeof pack.items)[string] | undefined
  if (info) {
    assert.equal(info.noPage, undefined)
    assert.equal(info.page, redirectTo.get('bunker cell'))
  }
})

test('item names through the redirect cache and items.json records are item pages, never noPage', () => {
  const names = ['Giant Blood Sac', "Smashed Protector of Zek's Head", "Bloody Protector of Zek's Head", 'Slime Blood of Cazic Thule', 'Copper Ring', 'A Wooden Heart', 'Eye of Stormhammer', 'Boat Beacon', 'Beacon Mount']
  for (const name of names) {
    const known = redirectTo.has(name.toLowerCase()) || findItem(inputs.items, inputs.names, name) !== undefined
    if (!known) continue
    assert.ok(inputs.names.isItem(name), `${name} is an item page`)
    if (name in pack.items) assert.equal(pack.items[name].noPage, undefined, `${name} has its page`)
  }
})

test('an NPC by its in-game name without the article or the hyphen: Cazic-Thule, Ancient Cyclops; true gaps stay noPage', () => {
  assert.equal(looseName('Cazic-Thule'), 'cazic thule')
  assert.equal(looseName('an ancient cyclops'), looseName('Ancient Cyclops'))
  for (const name of ['Cazic-Thule', 'Ancient Cyclops']) if (name in pack.npcs) assert.equal(pack.npcs[name].noPage, undefined, name)
  for (const name of ["Neuven F'Lok", 'Tascar Tissleplay', 'a peasant woman']) if (name in pack.npcs) assert.equal(pack.npcs[name].noPage, true, name)
})
