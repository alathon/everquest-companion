// "Zone I'm in" on the Quests tab's list (owner, relayed 2026-12-02: "you can add a 'zone I'm in' to the
// app's Quests tab"; then: a quest matches if SOMETHING it requires is in the current zone): the giver
// (start zone or home zone), a step's zone, a step's NPC's home zone when the step names none, a related
// NPC, a needed item's in-era source; zone identity is the zone table's (aliases are one zone); the
// per-zone index is built once and the list reads it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questHereWhy, questsHere, questZoneIndex, questZones, zoneIdentity, type QuestZoneData } from '../src/shared/quests/questHere'
import { browseQuests, EMPTY_QUEST_FILTERS, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import type { QuestStep } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

const step = (o: Partial<QuestStep> = {}): QuestStep => ({ id: 's', order: 0, kind: 'get', text: 'x', ...o })
const q = (page: string, o: Partial<QuestEntry> = {}): QuestEntry => ({ name: page, page, eraTag: 'Classic', ...o })

const DATA: QuestZoneData = {
  quests: [
    q('Start Zone', { startZone: 'North Freeport' }),
    q('Giver Home', { giver: 'Guard Hal', startZone: 'Qeynos Hills' }),
    q('Step Zone', { startZone: 'Qeynos Hills' }),
    q('Step Npc', { startZone: 'Qeynos Hills' }),
    q('Related Npc', { startZone: 'Qeynos Hills', relatedNpcs: ['Lord Grim'] }),
    q('Item Drop', { startZone: 'Qeynos Hills', requiredItems: ['Bat Wing'] }),
    q('Old Drop', { startZone: 'Qeynos Hills', requiredItems: ['Old Gem'] }),
    q('Alias', { startZone: 'Greater Faydark' }),
    q('Nothing', {})
  ],
  details: {
    'Step Zone': { steps: [step({ zone: 'North Freeport' }), step({ zone: 'north freeport' }), step({ zone: 'West Freeport' })] },
    'Step Npc': { steps: [step({ npc: 'Merko', kind: 'give', gives: [{ item: 'Token' }] })] },
    Nothing: { steps: [step()] }
  },
  items: {
    'Bat Wing': { sources: [{ kind: 'dropped', from: 'a bat', zone: 'North Freeport' }, { kind: 'purchased', zone: 'West Freeport' }] },
    'Old Gem': { sources: [{ kind: 'dropped', zone: 'North Freeport', outOfEra: true }] }
  },
  npcs: { 'Guard Hal': { zones: ['North Freeport'] }, Merko: { zones: ['North Freeport'] }, 'Lord Grim': { zones: ['North Freeport', 'West Freeport'] } }
}

test('each kind of match: start zone, giver home, step zone, step NPC home, related NPC, needed item source', () => {
  const nf = 'north freeport'
  assert.deepEqual(questZones(DATA.quests[0], DATA).get(nf), { starts: true, steps: 0, npcs: 0, items: 0 }, 'start zone')
  assert.equal(questZones(DATA.quests[1], DATA).get(nf)?.starts, true, "the giver's home zone")
  assert.equal(questZones(DATA.quests[2], DATA).get(nf)?.steps, 2, "two steps' zones, past spelling")
  assert.equal(questZones(DATA.quests[3], DATA).get(nf)?.steps, 1, 'a step naming no zone counts where its NPC lives')
  assert.equal(questZones(DATA.quests[4], DATA).get(nf)?.npcs, 1, 'a related NPC who lives here')
  assert.equal(questZones(DATA.quests[5], DATA).get(nf)?.items, 1, 'a needed item drops here')
  assert.equal(questZones(DATA.quests[5], DATA).get('west freeport')?.items, 1, '…and is sold elsewhere')
  assert.equal(questZones(DATA.quests[6], DATA).get(nf), undefined, 'an out-of-era source row does not count')
  assert.deepEqual([...questZones(DATA.quests[8], DATA).keys()], [], 'no zone anywhere: no match')
})

test('aliases are one zone; the index answers any spelling of the player\'s zone', () => {
  assert.equal(zoneIdentity('Greater Faydark'), zoneIdentity('The Greater Faydark'))
  const index = questZoneIndex(DATA)
  assert.equal(questsHere(index, 'The Greater Faydark').get('Alias')?.starts, true)
  assert.deepEqual([...questsHere(index, 'North Freeport').keys()].sort(), ['Giver Home', 'Item Drop', 'Related Npc', 'Start Zone', 'Step Npc', 'Step Zone'])
  assert.equal(questsHere(index, 'Nowhere Land').size, 0)
})

test('the row says which kind matched', () => {
  assert.equal(questHereWhy({ starts: true, steps: 0, npcs: 0, items: 0 }), 'starts here')
  assert.equal(questHereWhy({ starts: false, steps: 3, npcs: 0, items: 0 }), '3 steps here')
  assert.equal(questHereWhy({ starts: true, steps: 1, npcs: 0, items: 2 }), 'starts here · 1 step here · 2 items drop or sell here')
  assert.equal(questHereWhy({ starts: false, steps: 0, npcs: 1, items: 1 }), '1 item drops or sells here · 1 NPC here')
})

const ctx = { details: DATA.details, pins: [] as string[], myClasses: [] as never[], outOfEra: (): boolean => false }
const pages = (r: ReturnType<typeof browseQuests>): string[] => r.rows.map((x) => x.quest.page).sort()

test('the list: only quests with something in the zone, each saying why; a zone change; no zone known, no filter', () => {
  const index = questZoneIndex(DATA)
  const on = { ...EMPTY_QUEST_FILTERS, hereOnly: true }
  const r = browseQuests(DATA.quests, on, { ...ctx, hereQuests: questsHere(index, 'North Freeport') })
  assert.deepEqual(pages(r), ['Giver Home', 'Item Drop', 'Related Npc', 'Start Zone', 'Step Npc', 'Step Zone'])
  assert.equal(r.scope, DATA.quests.length, 'a narrowing filter: the "of N" stays the whole list')
  assert.equal(r.rows.find((x) => x.quest.page === 'Item Drop')?.here?.items, 1)
  assert.deepEqual(pages(browseQuests(DATA.quests, on, { ...ctx, hereQuests: questsHere(index, 'West Freeport') })), ['Item Drop', 'Related Npc', 'Step Zone'], 'a zone change, a new list')
  assert.equal(browseQuests(DATA.quests, on, ctx).rows.length, DATA.quests.length, 'the zone unknown: the chip is disabled and filters nothing')
  assert.equal(browseQuests(DATA.quests, EMPTY_QUEST_FILTERS, { ...ctx, hereQuests: questsHere(index, 'North Freeport') }).rows[0]?.here, undefined, 'off: no "why"')
  assert.deepEqual(pages(browseQuests(DATA.quests, { ...on, query: 'step' }, { ...ctx, hereQuests: questsHere(index, 'North Freeport') })), ['Step Npc', 'Step Zone'], 'it combines with the search')
})

test('remembered with the list\'s other filters, and it counts as one', () => {
  assert.equal(sanitizeQuestFilters({ hereOnly: true }).hereOnly, true)
  assert.equal(sanitizeQuestFilters({}).hereOnly, false)
  assert.equal(questFiltersActive({ ...EMPTY_QUEST_FILTERS, hereOnly: true }), true)
})

test('"N more arrive with Kunark" counts only quests the Zone I\'m in filter would keep', () => {
  const index = questZoneIndex(DATA)
  const on = { ...EMPTY_QUEST_FILTERS, hereOnly: true, query: 'step' }
  const later = { ...ctx, outOfEra: (x: QuestEntry): boolean => x.page.startsWith('Step'), hereQuests: questsHere(index, 'West Freeport') }
  // both Step quests wait for their era; only Step Zone has anything in West Freeport
  assert.equal(browseQuests(DATA.quests, on, later).later?.count, 1)
  assert.equal(browseQuests(DATA.quests, { ...on, hereOnly: false }, later).later?.count, 2)
})
