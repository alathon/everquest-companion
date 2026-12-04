// Factual item/source reference transcribed from the guide's detailed sections, 2026-12-04.
// This is progression-server guidance, not a verified EQL quest definition.
export const MAGICIAN_EPIC_GUIDE = 'https://www.eqprogression.com/magician-1-0-epic-quest/'

export interface EpicItem {
  name: string
  quantity: number
  kind: 'Drop' | 'Purchase' | 'Quest reward'
  zone: string
  source: string
  inputs?: readonly string[]
}

export interface EpicStage {
  title: string
  items: readonly EpicItem[]
}

function drop(name: string, zone: string, source: string): EpicItem {
  return { name, quantity: 1, kind: 'Drop', zone, source }
}

function reward(name: string, zone: string, source: string, inputs: readonly string[]): EpicItem {
  return { name, quantity: 1, kind: 'Quest reward', zone, source, inputs }
}

const masterySource = 'a magician, a goblin magician; basement/jail named including Ekeros, Linara Parlone and an injured halfling'

export const MAGICIAN_EPIC_STAGES: readonly EpicStage[] = [
  {
    title: 'Power of the Elements',
    items: [
      drop('Power of Wind', 'Castle Mistmoore', 'a gypsy dancer (castle ballroom)'),
      drop('Power of Fire', 'Solusek’s Eye (SolA)', 'blazing elemental or lava elemental'),
      drop('Power of Earth', 'Lesser Faydark', 'a fairy guard or faerie guard'),
      drop('Power of Water', 'Kaesora', 'ravener mobs (east side)'),
      reward('Power of the Elements', 'Butcherblock', 'Walnan', [
        'Power of Wind', 'Power of Fire', 'Power of Earth', 'Power of Water'
      ])
    ]
  },
  {
    title: 'Words of Mastery',
    items: [
      drop('Torn Page of Mastery Earth', 'Najena', masterySource),
      drop('Torn Page of Mastery Water', 'Najena', masterySource),
      drop('Torn Page of Mastery Wind', 'Najena', masterySource),
      drop('Torn Page of Mastery Fire', 'Najena', masterySource),
      reward('Words of Mastery', 'Najena', 'Akkstaff', [
        'Torn Page of Mastery Earth', 'Torn Page of Mastery Water',
        'Torn Page of Mastery Wind', 'Torn Page of Mastery Fire'
      ])
    ]
  },
  {
    title: 'Words of Magi’Kot',
    items: [
      drop('Torn Page of Magi’kot pg. 1', 'Kithicor Forest', 'dread wolf, dreaded wolf or enraged dread wolf (at night)'),
      drop('Torn Page of Magi’kot pg. 2', 'Estate of Unrest', 'a tentacle terror or a dark terror (basement)'),
      drop('Torn Page of Magi’kot pg. 3', 'Lower Guk', 'a bloodthirsty ghoul (undead frenzied ghoul camp)'),
      reward('Words of Magi’Kot', 'Commonlands', 'Jahsohn Aksot', [
        'Torn Page of Magi’kot pg. 1', 'Torn Page of Magi’kot pg. 2', 'Torn Page of Magi’kot pg. 3'
      ])
    ]
  },
  {
    title: 'Power of the Orb',
    items: [
      reward('Power of the Orb', 'Lake Rathetear', 'Rykas', [
        'Power of the Elements', 'Words of Mastery', 'Words of Magi’Kot'
      ])
    ]
  },
  {
    title: 'Element of Fire',
    items: [
      drop('Burning Embers', 'Burning Woods', 'Nezekezena, Phurzikon or Gylton'),
      drop('Blazing Wand', 'Kedge Keep', 'Undertow'),
      drop('Torch of the Elements', 'City of Mist', 'Neh’Ashiir (upper platforms)'),
      reward('Element of Fire', 'Skyfire Mountains', 'Jennus Lyklobar', [
        'Burning Embers', 'Blazing Wand', 'Torch of the Elements', 'Power of the Orb'
      ])
    ]
  },
  {
    title: 'Element of Wind',
    items: [
      drop('Crown of Elemental Mastery', 'Plane of Sky', 'Island 7 mobs'),
      drop('Pegasus Feather Cloak', 'South Karana', 'Quillmane'),
      drop('Elemental Binder', 'Ruins of Old Paineel (The Hole)', 'elemental mobs'),
      reward('Element of Wind', 'Plane of Sky', 'Kihun Solstin (quest island)', [
        'Crown of Elemental Mastery', 'Pegasus Feather Cloak', 'Elemental Binder'
      ])
    ]
  },
  {
    title: 'Shovel of Ponz (for Element of Earth)',
    items: [
      drop('Gargoyle Eye', 'Castle Mistmoore', 'gargoyles'),
      drop('Hill Giant Toes', 'Rathe Mountains', 'hill giants'),
      { name: 'Ruby', quantity: 1, kind: 'Purchase', zone: 'Various zones', source: 'Jewelcrafting vendors; EQL vendor locations not verified' },
      drop('Shovel', 'Najena', 'magicians'),
      reward('Shovel of Ponz', 'Temple of Solusek Ro', 'Vira', [
        'Gargoyle Eye', 'Hill Giant Toes', 'Ruby', 'Shovel'
      ])
    ]
  },
  {
    title: 'Broom of Trilon (for Element of Earth)',
    items: [
      drop('Cyclops Toes', 'Ocean of Tears', 'cyclops'),
      drop('Griffon Feathers', 'North Karana', 'griffons'),
      { name: 'Star Ruby', quantity: 1, kind: 'Purchase', zone: 'Various zones', source: 'Jewelcrafting vendors; EQL vendor locations not verified' },
      drop('Broom', 'Najena', 'magicians'),
      reward('Broom of Trilon', 'Temple of Solusek Ro', 'Vira', [
        'Cyclops Toes', 'Griffon Feathers', 'Star Ruby', 'Broom'
      ])
    ]
  },
  {
    title: 'Element of Earth',
    items: [
      drop('Staff of Elemental Mastery: Earth', 'Plane of Hate', 'Magi P’Tasa or a forsaken revenant (male)'),
      drop('Dirt of Underfoot', 'Burning Woods', 'Slixin Klex'),
      reward('Element of Earth', 'Firiona Vie', 'Tiblner Milnik', [
        'Staff of Elemental Mastery: Earth', 'Dirt of Underfoot', 'Shovel of Ponz', 'Broom of Trilon'
      ])
    ]
  },
  {
    title: 'Element of Water',
    items: [
      drop('Rain of Karana', 'East Karana', 'Tarbul Earthstrider (spider hill)'),
      drop('Staff of Elemental Mastery: Water', 'Kedge Keep', 'Phinigel Autropos'),
      drop('Tears of Erollisi', 'The Overthere', 'Captain Rottgrime'),
      reward('Element of Water', 'Dagnor’s Cauldron', 'Jinalis Andir', [
        'Rain of Karana', 'Staff of Elemental Mastery: Water', 'Tears of Erollisi'
      ])
    ]
  },
  {
    title: 'Final turn-in',
    items: [
      reward('Spell: Summon Orb', 'Plane of Sky', 'Master of Elements (quest island)', [
        'Element of Fire', 'Element of Wind', 'Element of Earth', 'Element of Water'
      ])
    ]
  }
]
