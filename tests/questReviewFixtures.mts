// Shared hand-written fixtures for tests/questReview*.test.mts: a cut-down "Lenka's Pouch" page
// (shapes from the committed quest cache, wiki text, not game log), its catalog entry, the rules'
// one-step reading, and a recorded reader output. No model is called by any test.

import { buildQuestNames } from '../scripts/sources/questNames'
import type { PageContext } from '../scripts/sources/questReviewDecide'
import type { ReaderOutput } from '../scripts/sources/questReviewSchema'
import { rulesHash } from '../scripts/sources/questReviewCompare'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetail } from '../src/shared/quests/types'

export const LENKA_WIKI = `{{Classic Era}}
{| class="questTopTable"
! ''' Quest Giver: '''
| [[Toala Nehron]]
|-
! ''' Related NPCs: '''
| [[Lenka Stoutheart]], [[Olunea Miltin]], [[Bronto Thudfoot]]
|}
== Reward(s) ==
* [[Snapped Pole]]
== Walkthrough ==
'''Find [[Lenka Stoutheart]] at the [[Seafarer's Roost]] in [[East Freeport]].'''
You say, 'Toala sent me'
===L.S. Pouch===
'''The [[L.S. Pouch|pouch]] is a groundspawn in the basement of the [[Seafarer's Roost]].'''
'''Return to [[Lenka Stoutheart]] and hand her the [[L.S. Pouch]]
You receive [[Snapped Pole]].
'''Find [[Olunea Miltin]] and hand her the [[Snapped Pole]]:
: Oliunea Miltin says, 'Great !! Thank you stranger.'
You receive [[Fishing Pole]]. She also wants 3 [[Fish Scales]] and two [[Bone Chips]].
[[Category:Quests]]
`

export const NAMES = buildQuestNames({
  itemTitles: ['l.s. pouch', 'snapped pole', 'fishing pole', 'fish scales', 'bone chips'],
  items: {},
  mobs: [
    { page: 'Toala Nehron', name: 'Toala Nehron', factions: ['Steel Warriors'] },
    { page: 'Lenka Stoutheart', name: 'Lenka Stoutheart' },
    { page: 'Olunea Miltin', name: 'Olunea Miltin', factions: ['Freeport Militia'] },
    { page: 'Bronto Thudfoot', name: 'Bronto Thudfoot' }
  ],
  redirects: [],
  questPages: ["Lenka's Pouch", 'Fishing Trip']
})

export const LENKA_QUEST: QuestEntry = {
  name: "Lenka's Pouch",
  page: "Lenka's Pouch",
  giver: 'Toala Nehron',
  relatedNpcs: ['Lenka Stoutheart', 'Olunea Miltin', 'Bronto Thudfoot'],
  relatedZones: ['East Freeport'],
  rewards: [{ name: 'Snapped Pole' }],
  requiredItems: ['L.S. Pouch']
}

export const LENKA_RULES: QuestDetail = {
  pageRev: 174357,
  steps: [{ kind: 'give', npc: 'Olunea Miltin', gives: [{ item: 'Snapped Pole' }], id: '8260939e', order: 0, text: 'Give Snapped Pole to Olunea Miltin' }],
  stepsFrom: 'walkthrough',
  handIns: [{ item: 'Snapped Pole' }]
}

/** What a reader should write for the page: the pouch, the hand-in to Lenka, then the pole. */
export function lenkaReading(): ReaderOutput {
  return {
    page: "Lenka's Pouch",
    pageRev: 174357,
    steps: [
      { kind: 'loot', text: 'Pick up the L.S. Pouch in the basement of the Seafarer\'s Roost', zone: 'East Freeport', receives: ['L.S. Pouch'] },
      { kind: 'give', text: 'Hand the L.S. Pouch to Lenka Stoutheart', npc: 'Lenka Stoutheart', gives: [{ item: 'L.S. Pouch' }], receives: ['Snapped Pole'] },
      { kind: 'give', text: 'Give the Snapped Pole to Olunea Miltin', npc: 'Olunea Miltin', gives: [{ item: 'Snapped Pole' }] }
    ],
    handIns: [{ item: 'L.S. Pouch' }, { item: 'Snapped Pole' }],
    factionGates: [],
    prereqQuests: [],
    problems: [],
    wikiFix: 'Add a Checklist section: pick up the L.S. Pouch; give it to Lenka Stoutheart; give the Snapped Pole to Olunea Miltin.'
  }
}

export function lenkaContext(over: Partial<PageContext> = {}): PageContext {
  return {
    page: "Lenka's Pouch",
    pageid: 15544,
    pageRev: 174357,
    rulesHash: rulesHash(LENKA_RULES),
    rules: LENKA_RULES,
    catalog: LENKA_QUEST,
    wikitext: LENKA_WIKI,
    names: NAMES,
    signals: ['uncoveredHandIn'],
    audit: false,
    today: '2026-12-02',
    ...over
  }
}
