// THE SKILL MODS CHIP ON THE BEST IN SLOT BOARD (owner, 2026-12-13: first *"can we add a 'use skill mods'
// button at the top with default on?"*, then *"maybe add it as a item to drag between the tiers? F->S"*).
// The scoring is src/shared/planner/bisSkillMods.ts over the Plan tab's model (skillModWorth.ts, issue #27).
//
// WHAT IS PINNED HERE:
//
//   1. With the chip in a tier, an item with Offense 5% outranks an otherwise equal item; in Unassigned the
//      two tie, and every term is today's (the chip off is the sheet as it was before it).
//   2. ONE MODEL: Best in Slot and the Plan tab both price Offense 5% as 3.75 ATK (`skillModWorth`), at
//      the board's ATK lane and at the focus's ATK weight; the chip's own lane scales it as any chip's does.
//   3. The Plan's gates, read off the board: a stand-in in Unassigned counts the mod 0, Channeling needs a
//      mana class, Archery needs the Ranged ratio in a tier.
//   4. Ammo still counts nothing.
//   5. The chip starts in C on every fresh board and on every board saved before it, the player's lanes
//      kept; no target and no cap take it.
//   6. The card's words: the reason is marked an estimate, and the note is the Plan hover's own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ClassAbbr } from '../src/shared/classCombo'
import type { GearRow } from '../src/shared/planner/gear'
import type { SkillMod } from '../src/shared/planner/skillMod'
import { buildBisSheet, cellScore, type BisSheet } from '../src/shared/planner/bisSheet'
import { aimStats } from '../src/shared/planner/aimStats'
import { roleValue, skillModEstimate } from '../src/shared/planner/roleWeights'
import { skillModWorth } from '../src/shared/planner/skillModWorth'
import { CHIP_KEYS, SKILL_MOD_DEFAULT_TIER, boardFromText, boardToText, uniformBoard, type Tier, type TierChip, type TierSetup } from '../src/shared/planner/tierChips'
import { TIER_PRESETS, defaultBoard } from '../src/shared/planner/tierDefaults'
import { conversionsFor, deriveChips, tierTerms, type TierModel } from '../src/shared/planner/tierWeights'
import type { PlanSlotId } from '../src/shared/planner/types'
import { activeSetup, defaultBisPrefs, sanitizeBisPrefs, sanitizeSaved, withPasted } from '../src/renderer/src/features/gear/bisPrefs'
import { skillModNote, termText } from '../src/renderer/src/features/gear/bisText'

const OFFENSE: SkillMod[] = [{ skill: 'Offense', percent: 5 }]

function row(name: string, over: Partial<GearRow> = {}): GearRow {
  return { key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots: ['HANDS'], classes: [], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: { STR: 10 }, effects: [], ...over }
}

function setup(lanes: Partial<Record<TierChip, Tier>>, over: Partial<TierSetup> = {}): TierSetup {
  return { board: { ...uniformBoard('Off'), ...lanes }, step: 4, split: false, caps: {}, ...over }
}

/** Units of 1, so points read as lane weight x value (S 64, B 4, C 1). */
function flatModel(classes: readonly ClassAbbr[] = []): TierModel {
  const conv = conversionsFor(classes, 60)
  return { conv, melee: { level: 60, classes, ambidexterity: false }, units: Object.fromEntries(CHIP_KEYS.map((c) => [c, 1])) as Record<TierChip, number>, typicalBudget: new Map(), valuesOf: (it) => deriveChips(it, conv, 60) }
}

const score = (r: GearRow, s: TierSetup, cell: PlanSlotId = 'HANDS', classes: ClassAbbr[] = []): number =>
  cellScore(r, cell, { otherHaste: 0 }, { model: flatModel(classes), setup: s, classes }).score

const pickOf = (sheet: BisSheet, cell: PlanSlotId): BisSheet['cells'][number]['pick'] => sheet.cells.find((c) => c.cell === cell)?.pick

// Pawbusting Gloves' mod on one of two otherwise equal gloves.
const PAW = row('Pawbusting', { skillMods: OFFENSE })
const PLAIN = row('Plain Gloves')

test('the chip in a tier: Offense 5% outranks an otherwise equal item, and the card says why', () => {
  const s = setup({ STR: 'B', ATTACK: 'B', SKILL_MOD: 'C' })
  assert.ok(score(PAW, s) > score(PLAIN, s))
  const sheet = buildBisSheet({ rows: [PLAIN, PAW], setup: s, model: flatModel(), classes: [] })
  const pick = pickOf(sheet, 'HANDS')
  assert.equal(pick?.row.name, 'Pawbusting')
  assert.deepEqual(pick?.skillMods, OFFENSE)
  assert.ok(pick?.reasons.some((t) => t.chip === 'SKILL_MOD'))
  const next = sheet.cells.find((c) => c.cell === 'HANDS')?.runnersUp.find((r) => r.row.name === 'Plain Gloves')
  assert.equal(next?.skillMods, undefined, 'a runner-up with no mod carries no estimate')
})

test('the chip in Unassigned: the two tie, and every term is the sheet as it was before the chip', () => {
  const on = setup({ STR: 'B', ATTACK: 'B', SKILL_MOD: 'C' })
  const off = setup({ STR: 'B', ATTACK: 'B', SKILL_MOD: 'Off' })
  assert.equal(score(PAW, off), score(PLAIN, off))
  const ctx = { model: flatModel(), setup: off, slot: 'HANDS' as PlanSlotId }
  assert.deepEqual(tierTerms(PAW, ctx), tierTerms(PLAIN, ctx))
  assert.equal(pickOf(buildBisSheet({ rows: [PAW], setup: off, model: flatModel(), classes: [] }), 'HANDS')?.skillMods, undefined)
  assert.equal(score(PLAIN, on), score(PLAIN, off), 'an item with no mod scores the same either way')
})

test('one model: Best in Slot and the Plan tab both price Offense 5% as 3.75 ATK', () => {
  const worth = skillModWorth(OFFENSE[0])
  assert.deepEqual(worth, { standIn: 'ATTACK', points: 3.75 })
  // Best in Slot, chip in C: exactly what 3.75 ATK earns at the board's ATK lane, here B (x4).
  const s = setup({ ATTACK: 'B', SKILL_MOD: 'C' })
  const mod = score(row('Mod only', { stats: {}, skillMods: OFFENSE }), s)
  assert.equal(mod, score(row('ATK only', { stats: { ATTACK: 3.75 } }), s))
  assert.equal(mod, 4 * 3.75)
  // The Plan tab: exactly what 3.75 ATK earns at the focus's ATK weight.
  for (const role of ['dps', 'tank', 'balanced'] as const) {
    assert.equal(roleValue({}, role, { skillMods: OFFENSE }), roleValue({ ATTACK: 3.75 }, role), role)
  }
})

test("the chip's lane scales the mod as a stat chip's lane scales its stat", () => {
  const atC = score(PAW, setup({ ATTACK: 'B', SKILL_MOD: 'C' })) - score(PLAIN, setup({ ATTACK: 'B' }))
  const atB = score(PAW, setup({ ATTACK: 'B', SKILL_MOD: 'B' })) - score(PLAIN, setup({ ATTACK: 'B' }))
  const atS = score(PAW, setup({ ATTACK: 'B', SKILL_MOD: 'S' }), 'HANDS') - score(PLAIN, setup({ ATTACK: 'B' }))
  assert.deepEqual([atC, atB, atS], [15, 60, 960])
  const atF = score(PAW, setup({ ATTACK: 'B', SKILL_MOD: 'F' })) - score(PLAIN, setup({ ATTACK: 'B' }))
  assert.ok(atF > 0 && atF < atC)
})

test("the Plan's gates read off the board: a stand-in in Unassigned, no mana class, no ranged ratio", () => {
  // Offense stands in for ATK: with Attack in Unassigned it counts nothing, as for a focus weighing ATK at 0.
  assert.equal(score(PAW, setup({ STR: 'B', SKILL_MOD: 'S' })), score(PLAIN, setup({ STR: 'B', SKILL_MOD: 'S' })))
  const channel = row('Channel', { stats: {}, skillMods: [{ skill: 'Channeling', percent: 3 }] })
  const caster = setup({ MANA: 'S', SKILL_MOD: 'C' })
  assert.ok(score(channel, caster, 'HANDS', ['WIZ']) > 0)
  assert.equal(score(channel, caster, 'HANDS', ['WAR']), 0, 'a warrior has no mana to keep')
  const archery = row('Archery', { stats: {}, skillMods: [{ skill: 'Archery', percent: 5 }] })
  assert.equal(score(archery, setup({ DEX: 'S', SKILL_MOD: 'C' })), 0, 'the Plan counts Archery for the Ranged focus only')
  assert.ok(score(archery, setup({ DEX: 'S', RATIO_RANGED: 'S', SKILL_MOD: 'C' })) > 0)
  assert.equal(score(row('Fisher', { stats: {}, skillMods: [{ skill: 'Fishing', percent: 5 }] }), setup({ ATTACK: 'S', AC: 'S', SKILL_MOD: 'S' })), 0)
})

test('Ammo still counts nothing, skill mods included', () => {
  const quiver = row('Quiver Charm', { slots: ['AMMO', 'HANDS'], skillMods: OFFENSE })
  const s = setup({ STR: 'B', ATTACK: 'B', SKILL_MOD: 'S' })
  const ammo = cellScore(quiver, 'AMMO', { otherHaste: 0 }, { model: flatModel(), setup: s, classes: [] })
  assert.deepEqual([ammo.score, ammo.terms.length], [0, 0])
  assert.deepEqual(tierTerms(quiver, { model: flatModel(), setup: s, slot: 'AMMO' }), [])
  assert.ok(score(quiver, s, 'HANDS') > 0)
})

test('the chip starts in C on every fresh board, and a board saved before it keeps its lanes', () => {
  assert.equal(SKILL_MOD_DEFAULT_TIER, 'C')
  for (const preset of TIER_PRESETS) {
    for (const classes of [[], ['WAR'], ['WIZ'], ['RNG', 'ROG']] as ClassAbbr[][]) assert.equal(defaultBoard(preset, classes).SKILL_MOD, 'C', `${preset} ${classes.join('/')}`)
  }
  assert.equal(activeSetup(defaultBisPrefs(), ['WAR']).board.SKILL_MOD, 'C')
  // A board stored before the chip: every other lane as the player left it, the chip in C.
  const old: Record<string, Tier> = { ...uniformBoard('D') }
  delete old.SKILL_MOD
  old.DEX = 'S'
  const p = sanitizeBisPrefs({ board: old })
  assert.notEqual(p.board, null, 'not wiped')
  assert.equal(p.board?.DEX, 'S')
  assert.equal(p.board?.AC, 'D')
  assert.equal(p.board?.SKILL_MOD, 'C')
  assert.equal(sanitizeBisPrefs({ board: { ...uniformBoard('D'), SKILL_MOD: 'Off' } }).board?.SKILL_MOD, 'Off', 'a lane the player chose is kept')
  const [saved] = sanitizeSaved([{ name: 'Mine', board: old, step: 4 }])
  assert.equal(saved.board.SKILL_MOD, 'C')
  assert.equal(saved.board.DEX, 'S')
})

test('board text: the chip is one more letter at the end; an older line leaves it where it was', () => {
  const s = setup({ DEX: 'S', SKILL_MOD: 'A' })
  const line = boardToText(s)
  assert.equal(line.split(':')[2].length, CHIP_KEYS.length)
  assert.equal(boardFromText(line)?.lanes.SKILL_MOD, 'A')
  const older = line.slice(0, -1)
  assert.equal(boardFromText(older)?.lanes.SKILL_MOD, undefined)
  const pasted = withPasted({ ...defaultBisPrefs(), board: { ...uniformBoard('F'), SKILL_MOD: 'B' } }, [], older)
  assert.equal(pasted?.board?.SKILL_MOD, 'B')
  assert.equal(pasted?.board?.DEX, 'S')
})

test('no target and no cap take the chip: it is an estimate, not a stat', () => {
  assert.ok(!(aimStats(false) as string[]).includes('SKILL_MOD'))
  assert.ok(!(aimStats(true) as string[]).includes('SKILL_MOD'))
  assert.deepEqual(sanitizeBisPrefs({ caps: { SKILL_MOD: 5, DEX: 300 } }).caps, { DEX: 300 })
})

test('"Hit my targets": skill mods feed no target, and break a tie the targets leave', () => {
  // Named to lose a tie by name: only the mod can put it on the card.
  const zed = row('Zed Gloves', { skillMods: OFFENSE })
  const pick = (lane: Tier): string | undefined => {
    const s = setup({ STR: 'B', ATTACK: 'B', SKILL_MOD: lane })
    const sheet = buildBisSheet({ rows: [PLAIN, zed], setup: s, model: flatModel(), classes: [], aims: { targets: { STR: 500 } } })
    const cell = sheet.cells.find((c) => c.cell === 'HANDS')
    assert.ok(cell?.pick?.reasons.every((t) => t.chip !== 'SKILL_MOD'), 'the card scores towards the targets only')
    return cell?.pick?.row.name
  }
  assert.equal(pick('C'), 'Zed Gloves', 'the tier board picks what the targets leave open')
  assert.equal(pick('Off'), 'Plain Gloves')
})

test("the card's words: the reason is an estimate, and the note is the Plan hover's own", () => {
  const [term] = tierTerms(PAW, { model: flatModel(), setup: setup({ ATTACK: 'B', SKILL_MOD: 'C' }), slot: 'HANDS' })
  assert.equal(termText(PAW, term), 'Offense +5% (estimate)')
  assert.equal(skillModNote(OFFENSE), 'Score includes Offense +5% as an estimate (skill mods are assumed until tested in game)')
  assert.equal(skillModNote(OFFENSE)?.toLowerCase(), skillModEstimate(OFFENSE, 'dps')?.toLowerCase())
  assert.equal(skillModNote(undefined), undefined)
})
