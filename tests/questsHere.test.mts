// "Zone I'm in" on the Quests tab's list (owner, relayed 2026-12-02: "you can add a 'zone I'm in' to the
// app's Quests tab"): a quest has something to do in the player's zone when its giver starts there or a
// step's zone is there; zone identity is the zone table's, so an alias and the full name are one zone.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questHereMatch, questHereWhy, zoneIdentity } from '../src/shared/quests/questHere'
import { browseQuests, EMPTY_QUEST_FILTERS, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import type { QuestDetailIndex, QuestStep } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

const step = (zone?: string): QuestStep => ({ id: 's', order: 0, kind: 'get', text: 'x', ...(zone === undefined ? {} : { zone }) })

test('the match rule: the giver\'s zone, a step\'s zone, an alias, no zone', () => {
  assert.deepEqual(questHereMatch({ startZone: 'North Freeport' }, undefined, 'North Freeport'), { starts: true, steps: 0 })
  assert.deepEqual(questHereMatch({ startZone: 'Qeynos Hills' }, { steps: [step('North Freeport'), step('West Freeport'), step('north freeport')] }, 'North Freeport'), { starts: false, steps: 2 })
  assert.deepEqual(questHereMatch({ startZone: 'Greater Faydark' }, undefined, 'The Greater Faydark'), { starts: true, steps: 0 }, 'an alias is the same zone')
  assert.equal(zoneIdentity('Greater Faydark'), zoneIdentity('The Greater Faydark'))
  assert.equal(questHereMatch({}, { steps: [step()] }, 'North Freeport'), null, 'no zone anywhere: nothing here')
  assert.equal(questHereMatch({ startZone: 'Qeynos Hills' }, { steps: [step('West Freeport')] }, 'North Freeport'), null)
  assert.equal(questHereMatch({ startZone: 'North Freeport' }, undefined, ''), null, 'no zone known: no match')
  assert.equal(questHereWhy({ starts: true, steps: 0 }), 'starts here')
  assert.equal(questHereWhy({ starts: false, steps: 3 }), '3 steps here')
  assert.equal(questHereWhy({ starts: true, steps: 1 }), 'starts here · 1 step here')
})

const q = (page: string, startZone?: string): QuestEntry => ({ name: page, page, eraTag: 'Classic', ...(startZone === undefined ? {} : { startZone }) })
const QUESTS = [q('Here Start', 'North Freeport'), q('Step Here', 'Qeynos Hills'), q('Elsewhere', 'Qeynos Hills'), q('No Zone')]
const DETAILS: QuestDetailIndex = { 'Step Here': { steps: [step('North Freeport')] } }
const ctx = { details: DETAILS, pins: [] as string[], myClasses: [] as never[], outOfEra: (): boolean => false }
const pages = (r: ReturnType<typeof browseQuests>): string[] => r.rows.map((x) => x.quest.page)

test('the list: only quests with something in the zone, each saying why; it follows the zone; no zone known, no filter', () => {
  const on = { ...EMPTY_QUEST_FILTERS, hereOnly: true }
  const r = browseQuests(QUESTS, on, { ...ctx, here: 'North Freeport' })
  assert.deepEqual(pages(r), ['Here Start', 'Step Here'])
  assert.equal(r.scope, 4, 'a narrowing filter: the "of N" stays the whole list')
  assert.deepEqual(r.rows.map((x) => x.here), [{ starts: true, steps: 0 }, { starts: false, steps: 1 }])
  assert.deepEqual(pages(browseQuests(QUESTS, on, { ...ctx, here: 'Qeynos Hills' })), ['Elsewhere', 'Step Here'], 'a zone change, a new list')
  assert.equal(browseQuests(QUESTS, on, ctx).rows.length, 4, 'the zone unknown: the chip is disabled and filters nothing')
  assert.equal(browseQuests(QUESTS, EMPTY_QUEST_FILTERS, { ...ctx, here: 'North Freeport' }).rows[0]?.here, undefined, 'off: no "why" on the rows')
  assert.deepEqual(pages(browseQuests(QUESTS, { ...on, query: 'step' }, { ...ctx, here: 'North Freeport' })), ['Step Here'], 'it combines with the search')
})

test('remembered with the list\'s other filters, and it counts as one', () => {
  assert.equal(sanitizeQuestFilters({ hereOnly: true }).hereOnly, true)
  assert.equal(sanitizeQuestFilters({}).hereOnly, false)
  assert.equal(questFiltersActive({ ...EMPTY_QUEST_FILTERS, hereOnly: true }), true)
})
