// Hand-made Quests fixtures in the contract types (the data files are empty stubs on this branch).
// Zimel's Blades is the mockup's graphs.js tree written as the flat steps a checklist parse yields.

import type { QuestEntry } from '../src/shared/types'
import type {
  QuestDetail,
  QuestDetailIndex,
  QuestItemIndex,
  QuestNpcIndex,
  QuestStep
} from '../src/shared/quests/types'
import type { QuestGraph, QuestGraphInput } from '../src/shared/quests/questGraphTypes'

export const ZIMEL = "Zimel's Blades (SoulFire)"
export const TORRID = 'The Torrid Corruptor'
export const FIERY = 'The Fiery Avenger'
/** Zimel's Blades' own root (every quest root is keyed by its page). */
export const RZ = 'r:' + ZIMEL

let seq = 0
export function step(s: Omit<QuestStep, 'id' | 'order'> & { id?: string }): QuestStep {
  seq++
  return { id: s.id ?? 'st' + seq, order: seq, ...s }
}

export const zimelSteps: QuestStep[] = [
  step({ id: 'buy', part: 'A Sealed Note', kind: 'buy', text: "Buy 4 Drom's Champagne", npc: 'Bartender Jak', zone: 'Highpass Hold', needs: [{ item: "Drom's Champagne", count: 4 }] }),
  step({ id: 'tykar', part: 'A Sealed Note', kind: 'give', text: 'Give 4 champagne to Tykar', npc: 'Tykar Renlin', gives: [{ item: "Drom's Champagne", count: 4 }], receives: ['Bunker Cell #1'] }),
  step({ id: 'prisoner', part: 'A Sealed Note', kind: 'give', text: 'Give to a prisoner', npc: 'a prisoner', gives: [{ item: 'Bog Juice' }, { item: 'Edible Goo' }, { item: 'Bunker Cell #1' }], receives: ['H. K. 102'] }),
  step({ id: 'kiolna', part: 'A Sealed Note', kind: 'give', text: 'Give H. K. 102 to Kiolna', npc: 'Assistant Kiolna', gives: [{ item: 'H. K. 102' }], receives: ['Sealed Note'] }),
  step({ id: 'note', part: 'Note', kind: 'give', text: 'Give the sealed note to Brother Hayle', npc: 'Brother Hayle', gives: [{ item: 'Sealed Note' }], receives: ['Note'] }),
  step({ id: 'shirt', part: 'The Testimony', kind: 'get', text: 'Obtain a Cloth Shirt', needs: [{ item: 'Cloth Shirt' }] }),
  step({ id: 'altunic', part: 'The Testimony', kind: 'give', text: 'Give the shirt to Altunic', npc: 'Altunic Jartin', gives: [{ item: 'Cloth Shirt' }], receives: ['Token of Generosity'], gate: { faction: 'Knights of Truth', standing: 'Amiable', text: 'requires Amiable' } }),
  step({ id: 'bravery', part: 'The Testimony', kind: 'give', text: 'Give the venom sac to Merko', npc: 'Merko Quetalis', gives: [{ item: 'A Spider Venom Sac' }], receives: ['Token of Bravery'] }),
  step({ id: 'willia', part: 'The Testimony', kind: 'kill', text: 'Hand both tokens, kill Guard Willia', npc: 'Guard Willia', gives: [{ item: 'Token of Generosity' }, { item: 'Token of Bravery' }], receives: ['Token of Truth'] }),
  step({ id: 'testimony', part: 'The Testimony', kind: 'give', text: 'Give the token to Merko', npc: 'Merko Quetalis', gives: [{ item: 'Token of Truth' }], receives: ['Testimony'] }),
  step({ id: 'xicotl', part: 'The Hilt', kind: 'kill', text: 'Kill Xicotl', npc: 'Xicotl', receives: ['Glowing Sword Hilt'] }),
  step({ id: 'lucan', part: 'The Sword of Faith', kind: 'kill', text: "Kill Sir Lucan D'Lere", npc: "Sir Lucan D'Lere", receives: ['Testimony of Truth'] }),
  step({ id: 'valeron', part: 'The Sword of Faith', kind: 'give', text: 'Give the testimony to Valeron', npc: 'Valeron Dushire', gives: [{ item: 'Testimony of Truth' }], receives: ['Brilliant Sword of Faith'], gate: { faction: 'Knights of Truth', standing: 'Warmly', text: 'warmly' } }),
  step({ id: 'final', part: 'Final Turn-ins', kind: 'give', text: 'Final turn-in', npc: 'Brother Hayle', gives: [{ item: 'Note' }, { item: 'Testimony' }, { item: 'Glowing Sword Hilt' }, { item: 'Brilliant Sword of Faith' }], receives: ['SoulFire'], gate: { faction: 'Priests of Life', standing: 'Warmly', text: 'warmly' } })
]

export const torridSteps: QuestStep[] = [
  step({ id: 'pious', part: 'Souls', kind: 'kill', text: 'Kill Brother Hayle', npc: 'Brother Hayle', receives: ['Burning Soul of the Pious'] }),
  step({ id: 'pestilent', part: 'Souls', kind: 'kill', text: 'Kill Lord Grimrot', npc: 'Lord Grimrot', receives: ['Burning Soul of the Pestilent'] }),
  step({ id: 'final', part: 'Final', kind: 'give', text: 'Give the souls to Luxio', npc: 'Luxio Nulsis', gives: [{ item: 'SoulFire' }, { item: 'Burning Soul of the Pious' }, { item: 'Burning Soul of the Pestilent' }], receives: ['Torrid Corruptor'], gate: { faction: 'Dismal Rage', standing: 'Kindly', text: 'kindly' } })
]

export function entry(page: string, o: Partial<QuestEntry> = {}): QuestEntry {
  return { name: page, page, ...o }
}

export const zimel = entry(ZIMEL, { giver: 'Kalatrina Plossen', rewards: [{ name: 'SoulFire' }], factions: [{ name: 'Priests of Life', up: true, amount: 10 }] })
export const torrid = entry(TORRID, {
  giver: 'Luxio Nulsis',
  rewards: [{ name: 'Torrid Corruptor' }],
  factions: [
    { name: 'Priests of Life', up: false, amount: -25 },
    { name: 'Knights of Truth', up: false, amount: -15 }
  ]
})
export const fiery = entry(FIERY, { giver: 'Irontoe Brewmaster', rewards: [{ name: 'Fiery Avenger' }], requiredItems: ['SoulFire', 'Fiery Defender'] })

export const details: QuestDetailIndex = {
  [ZIMEL]: { steps: zimelSteps, stepsFrom: 'checklist' },
  [TORRID]: { steps: torridSteps, stepsFrom: 'checklist' },
  [FIERY]: { handIns: [{ item: 'SoulFire' }, { item: 'Fiery Defender' }] }
}

export const items: QuestItemIndex = {
  SoulFire: { sources: [{ kind: 'questReward', from: ZIMEL }] },
  "Drom's Champagne": { sources: [{ kind: 'purchased', from: 'Bartender Jak', zone: 'Highpass Hold' }] },
  'Bog Juice': { sources: [{ kind: 'crafted' }], recipe: { tradeskill: 'Brewing', ingredients: [{ item: 'Water Flask' }, { item: 'Bog Muck', count: 2 }] } },
  'A Spider Venom Sac': { sources: [{ kind: 'dropped', from: 'a giant spider', zone: 'West Commonlands' }], counts: { dropped: 1 } },
  'Cloth Shirt': { sources: [{ kind: 'purchased', from: 'Tailor A', zone: 'North Freeport' }, { kind: 'purchased', from: 'Tailor B', zone: 'Qeynos' }] },
  'Fiery Defender': { sources: [{ kind: 'questReward', from: 'Paladin Epic Quest' }] }
}

export const npcs: QuestNpcIndex = {
  'Brother Hayle': { zones: ['Splitpaw Lair'] },
  'Tykar Renlin': { zones: ['Highpass Hold'] },
  'a prisoner': { zones: ['West Freeport'] },
  'Assistant Kiolna': { zones: ['Highpass Hold'] },
  'Altunic Jartin': { zones: ['East Commonlands'] },
  'Merko Quetalis': { zones: ['West Freeport'] },
  'Guard Willia': { zones: ['West Freeport'] },
  Xicotl: { zones: ['Lake Rathetear'], level: '45' },
  "Sir Lucan D'Lere": { zones: ['North Freeport'] },
  'Valeron Dushire': { zones: ['North Freeport'] },
  'Luxio Nulsis': { zones: ['East Freeport'] },
  'Lord Grimrot': { zones: ['Plane of Disease'] },
  'Irontoe Brewmaster': { zones: ['Kaladim'] }
}

export const catalog = new Map<string, QuestEntry>([zimel, torrid, fiery].map((q) => [q.page, q]))

export function input(quests: QuestEntry[], o: Partial<QuestGraphInput> = {}): QuestGraphInput {
  return { quests, catalog: (p) => catalog.get(p), details, items, npcs, ...o }
}

export interface TreeShape {
  k: string
  n: string
  npc?: string
  kids?: TreeShape[]
}

/** The graph from one key down, in graphs.js terms: kind, item (or faction: standing / quest), npc. */
export function treeOf(g: QuestGraph, key: string): TreeShape {
  const n = g.byKey.get(key)
  if (!n) throw new Error('no node ' + key)
  const name = n.kind === 'gate' ? `${n.faction ?? ''}: ${n.standing ?? ''}` : n.kind === 'quest' ? (n.quest ?? '') : (n.item ?? n.text ?? '')
  const out: TreeShape = { k: n.kind, n: name }
  if (n.npc) out.npc = n.npc
  if (n.kids.length) out.kids = n.kids.map((k) => treeOf(g, k))
  return out
}

export function detailWith(steps: QuestStep[], o: Partial<QuestDetail> = {}): QuestDetail {
  return { steps, ...o }
}
