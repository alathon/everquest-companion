// Hand-authored step graphs, each transcribed from the quest page's own wiki Checklist (real order and NPCs).
// The real build would parse these; see the report. Kinds: hand (give to NPC), kill, item, gate (faction),
// quest (sub-quest that gives an item), coin, combine.
const H = (item, npc, kids, o) => Object.assign({k: 'hand', item, npc, kids: kids || []}, o);
const KL = (item, npc, kids, o) => Object.assign({k: 'kill', item, npc, kids: kids || []}, o);
const I = (item, o) => Object.assign({k: 'item', item}, o);
const G = (fac, need, o) => Object.assign({k: 'gate', fac, need}, o);
const QS = (quest, item, o) => Object.assign({k: 'quest', quest, item}, o);
const CO = (text, o) => Object.assign({k: 'coin', item: text}, o);
const CB = (item, container, kids, o) => Object.assign({k: 'combine', item, container, kids: kids || []}, o);
const GUIDE = 'Community guide (Necrotalk), unverified';

const GRAPHS = {
  "Zimel's Blades (SoulFire)": H('SoulFire', 'Brother Hayle', [
    H('Note', 'Brother Hayle', [
      H('Sealed Note', 'Assistant Kiolna', [
        H('H. K. 102', 'a prisoner', [
          I('Bog Juice'), I('Edible Goo', {tip: "Don't eat it: keep it behind your food."}),
          H('Bunker Cell #1', 'Tykar Renlin', [I("Drom's Champagne", {n: 4})], {tip: 'Tykar is a cycling spawn in the Seafarer\'s Roost; hand all 4 at once.'})
        ], {tip: 'West Freeport arena prison.'})
      ], {tip: 'Highpass Keep bank. Works at Indifferent.'})
    ], {tip: 'Give the sealed note ALONE; he hands it back opened.'}),
    H('Testimony', 'Merko Quetalis', [
      KL('Token of Truth', 'Guard Willia', [
        H('Token of Generosity', 'Altunic Jartin', [I('Cloth Shirt', {tip: 'Medium size.'}), G('Knights of Truth', 'Amiable', {how: 'Kill low-level Freeport Militia guards (+5 each), or Fabian\'s Strings.'})], {tip: 'He wanders East Commonlands.'}),
        H('Token of Bravery', 'Merko Quetalis', [I('A Spider Venom Sac', {src: 'Dropped · any giant spider'})])
      ], {tip: 'Hand both tokens to Merko; Guard Willia spawns in the sewer and runs on a timer.'})
    ]),
    KL('Glowing Sword Hilt', 'Xicotl', [], {tip: 'Rare spawn in the pool room, 100% drop.', guide: 'Placeholder: the dark elf at the pool steps.'}),
    H('Brilliant Sword of Faith', 'Valeron Dushire', [
      KL('Testimony of Truth', 'Sir Lucan D\'Lere', [], {tip: 'Kill him, then his undead form; loot the undead.', warn: 'Makes you KOS in Freeport.', warnSrc: GUIDE}),
      G('Knights of Truth', 'Warmly', {how: 'Fabian\'s Strings (2 gold hand-ins) or Paladin Message (Bottles of Milk).'})
    ], {tip: 'Hall of Truth balcony.'}),
    G('Priests of Life', 'Warmly', {how: 'Bone Chips Qeynos or Werewolf Hunters.', guide: '2 gold or Bone Chips to Lashun Novashine; Koalindl Fish to Enic Ruklin.'})
  ], {tip: 'Splitpaw Lair jail cell. Bring invis; the cell locks from outside.'}),

  'The Torrid Corruptor': H('Torrid Corruptor', 'Luxio Nulsis', [
    QS("Zimel's Blades (SoulFire)", 'SoulFire'),
    KL('Burning Soul of the Pious', 'Brother Hayle', [], {tip: 'After SoulFire. Right-click the soul to read it.', warn: 'Kills the NPC SoulFire is turned in to.'}),
    KL('Burning Soul of the Pestilent', 'Lord Grimrot', [
      H('Burning Soul of the Pious (spent)', 'Lord Grimrot', [I('Dark Reaver'), G('Bloodsabers', 'Kindly', {how: "Guard Shilster's Stout (5 gold hand-ins) or Gharin's Note (evil)."})], {tip: 'Must be the LIVING Lord Grimrot.'})
    ], {tip: 'Loot the Pestilence Scythe with charges too.'}),
    KL('Burning Soul of the Virtuous', 'Inte Akera', [
      H('(Jotayi hand-in)', 'Jotayi Ibupran', [I('Pestilence Scythe', {src: 'Dropped · Lord Grimrot (the one with charges)'}), G('Heretics', 'Warmly')]),
      H('(Inte Akera spawns)', 'Dason Goldblade', [CO('500 platinum'), I('Plane of Sky Island 4 access', {src: 'Plane of Sky keys · see the Plane of Sky tab', nodata: true})])
    ], {tip: 'Island 4 windmill; be quick, he despawns.'}),
    G('Dismal Rage', 'Kindly')
  ], {tip: 'East Freeport, Shadow Knight spell vendor basement.'}),

  'Rain Caller Quest': H('Rain Caller', 'Kinool Goldsinger', [
    QS('Trueshot Longbow Quest', 'Trueshot Longbow'),
    I('A Wooden Heart', {src: 'Dropped · a treant (Karanas), or Jyle Windshot for Small Lanterns'}),
    H('Pouch of Gold Dust', 'Princess Joleena', [
      H('A Glimmering Fairie Wing', 'Sanfyrd Featherhead', [
        H('Mane Attraction', 'Ping Fuzzlecutter', [
          H('Tattered Toupee', 'Sanfyrd Featherhead', [
            CB('Crate of Tonic', 'Crate for Tonics', [I('Crate for Tonics', {src: "Given · Sanfyrd Featherhead, Ak'Anon"}),I('Fuzzlecutter Formula 5000', {n: 10})])
          ]),
          I('Clump of Gorilla Hair', {n: 2}), I('Lock of Hair')
        ])
      ])
    ]),
    CO('3000 gold')
  ]),

  'This Means Warrr': H('Talisman of Kejaar Kerrath', 'The Kerran Sha`rr', [
    I('Heretic Insurrection Orders'),
    QS('Something is Wrrrong', 'the task', {tip: 'Task system: do Something is Wrrrong first.'})
  ], {tip: 'Basement of the northwest building. Farm orders and totems, then turn in again and again.'}),

  'Something is Wrrrong': H("Hamed's Ring of Tears", 'The Kerran Sha`rr', [I('Desecrated Kejaar Totem')]),

  'Warrior Epic Quest': CB('Jagged Blade of War', 'Red Scabbard', [
    H('Jeweled Dragon Head Hilt', 'Wenden Blackhammer', [I('Unjeweled Dragon Head Hilt', {src: 'Ground spawn · Lake Rathetear floor (+2513, +920)'}), I('Diamond'), I('Jacinth'), I('Black Sapphire')]),
    H('Finely Crafted Dragon Head Hilt', 'Wenden Blackhammer', [I('Severely Damaged Dragon Head Hilt', {src: 'Ground spawn · Timorous Deep chessboard'}), H('Rejesiam Ore', 'Mentrax Mountainbone', [I('Giant Sized Monocle')]), I('Ball of Everliving Golem')]),
    H('Ancient Sword Blade', 'Denken Strongpick', [I('Keg of Vox Tail Ale'), I('Rebreather', {n: 2}), I('Block of Permafrost')]),
    I('Ancient Blade'),
    H('Red Scabbard', 'Kargek Redblade', [
      H('Tenal`s note to Kargek', 'Tenal Redblade', [
        H('Mark of the Sword', 'Tenal Redblade', [
          H('Totem of Fiery War', 'Tenal Redblade', [
            H('Totem of the Freezing War', 'Tenal Redblade', [H("Redblade's Legacy", 'Kargek Redblade', [H('Tiny Lute', 'Oknoggin Stonesmacker', [H('Wax Sealed Note', 'Kargek Redblade', [], {say: 'What favor?'})])])]),
            I('Heart of Frost')]),
          I('Red Dragon Scales'), I('Green Dragon Scales')]),
        I('Hand of the Maestro')]),
      I('Spiroc Wingblade')])
  ])
};

// Per-quest extras that do not come from the catalog row.
const EXTRA = {
  "Zimel's Blades (SoulFire)": {
    say: [['Kalatrina Plossen', 'I serve the will of the Truthbringer'], ['Guard Alayle', 'Truth Is Good']],
    sayNote: 'From the long walkthrough prose (optional story). This page has no "You say" lines, so the parser finds none.',
    guideTips: ['Do SoulFire twice before Torrid Corruptor: that chain lowers factions SoulFire needs, and a Fiery Avenger needs one too.', 'Feign Death before kills to dodge faction hits; FD, illusion or sneak for KOS turn-ins.'],
    gatesNote: 'Faction gates are in the wiki checklist.'
  },
  'The Torrid Corruptor': {
    warn: 'Lowers Priests of Life (-25) and Knights of Truth (-15), which SoulFire needs, and kills Brother Hayle. Finish SoulFire first.'
  },
  'This Means Warrr': {sparse: true}
};

// EXAMPLE progress for the example character (not real): what the log and the inventory dump would say.
const PROGRESS = {
  "Zimel's Blades (SoulFire)": {
    done: {'Bunker Cell #1': '[Sun Nov 29 21:14:02 2026] You complete the trade with Tykar Renlin.', 'Token of Generosity': '[Mon Nov 30 19:02:41 2026] You complete the trade with Altunic Jartin.'},
    held: {'Bog Juice': 1, 'Edible Goo': 1, 'Cloth Shirt': 0, 'Fire Beetle Eye': 2},
    ev: {'Bog Juice': '[Sun Nov 29 20:40:13 2026] You have fashioned the items together to create something new: Bog Juice.', 'Edible Goo': 'Inventory dump, Nov 30 21:40: Edible Goo x1'}
  },
  'The Torrid Corruptor': {done: {}, held: {'Dark Reaver': 1}, ev: {'Dark Reaver': "[Fri Nov 27 22:31:55 2026] --You have looted a Dark Reaver from a ghoul cavalier's corpse.--"}},
  'Rain Caller Quest': {done: {}, held: {'Clump of Gorilla Hair': 1}, ev: {}},
  'This Means Warrr': {done: {}, held: {}, ev: {}},
  'Warrior Epic Quest': {done: {'Jeweled Dragon Head Hilt': '[Wed Nov 25 18:12:09 2026] You complete the trade with Wenden Blackhammer.', 'Rejesiam Ore': '[Thu Nov 26 23:48:51 2026] You complete the trade with Mentrax Mountainbone.', 'Wax Sealed Note': "[Sat Nov 28 17:20:03 2026] Kargek Redblade says 'An ass...'"}, held: {'Keg of Vox Tail Ale': 1}, ev: {}}
};
const STANDING = {'Knights of Truth': 'Amiable', 'Priests of Life': 'Indifferent', 'Bloodsabers': 'Scowls', 'Heretics': 'Dubious', 'Dismal Rage': 'Apprehensive', 'Kerra Isle': 'Kindly', 'The Freeport Militia': 'Threatening', 'Steel Warriors': 'Amiable', 'Priests of Marr': 'Amiable', 'Guards of Qeynos': 'Kindly', 'Karana Residents': 'Indifferent', 'Knights of Thunder': 'Indifferent', 'Deepwater Knights': 'Indifferent', 'Gem Choppers': 'Indifferent', 'King Ak\'Anon': 'Indifferent'};
const RANKS = ['Scowls', 'Threatening', 'Dubious', 'Apprehensive', 'Indifferent', 'Amiable', 'Kindly', 'Warmly', 'Ally'];
