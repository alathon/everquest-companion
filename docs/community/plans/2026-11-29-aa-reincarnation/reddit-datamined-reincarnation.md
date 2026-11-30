# "Datamined Details For Reincarnation" (r/EQLegends, u/echostorm, about 2026-11-10; pasted by the owner 2026-11-29)

Source: https://www.reddit.com/r/EQLegends/comments/1xt1l1z/datamined_details_for_reincarnation/
A player's datamining of the client files (dbstr_us.txt ids 26000-26202, spells_us.txt 74128-74147,
eqstr_us.txt), 2026-11-10 patch. Untested in game by the poster. Data, not ruling: the game wins.

What the app takes from this file (owner, 2026-11-29: "only the facts"): the client-file facts only,
the class hotkey names and effects with their durations and ranges, and the class and race passive
wording, each tagged "client files" on the AA tab (`shared/aaOfficial.ts`). UNVERIFIED and kept off
the screen: the poster's "How Reincarnation works" lines (the app shows only what Daybreak's 11-10
notes and the owner's log state), the "Hints" (Race 18 / DTM, rank caps from id spacing: the game
shows 3/3) and every comment claim below.

## Poster's caveats
- Every passive reads "by #1%": per-rank values, AA costs and recast timers are server side, not in the client.
- Durations and effects come from the spell file.

## How Reincarnation works (poster)
- Resets one race and three classes to level 1. Irreversible; hold Confirm 5 s.
- The first reincarnation removes the hard caps on the 7 primary stats; they become a soft cap
  (diminishing returns) that rises with each further reincarnation.
- Each reincarnation gives +1 rank in the race's line and each picked class's line.
- Loadouts sharing that race or those classes drop to the lowest level of the four.
- Needs a Token of Reincarnation: 3 Void-Touched Potentials to any voidling, or the Marketplace.

## Class Reincarnation (rank 1 passive only; a later rank adds the activated ability, passive stays)
| Class | Passive (per rank) | Activated ability |
|---|---|---|
| Warrior | -#% incoming melee damage | Thrash: 4 primary-hand combat rounds on everything within 40 ft |
| Cleric | -#% mana cost of heals | Divine Wrath: +50% damage and -50% cast time on any Cleric/Paladin-usable DD |
| Paladin | +#% incoming instant heals | Healing Touch: heals a friendly target, or an enemy's target, for 50% of max HP (range 100); also a recourse that appears to give 10% of your mana, capped at 1M |
| Ranger | +#% chance to hit | Perfect Technique: double hit chance and 100% strikethrough for 24 s |
| Shadow Knight | +#% instant lifetap damage | Drain Touch: spends 50% of current HP, deals 100% of it as damage (range 200) |
| Druid | -#% cast time on all spells | Nature's Revenge: +100% damage on your thorn damage shields for 30 s |
| Monk | +#% dodge | Perfect Self: cures all detrimental effects and heals 50% of max HP |
| Bard | +#% movement speed | Fading Memories: escape NPCs up to 5 levels above you, last on rampage lists, permanent invisibility (Evader's Invisibility) |
| Rogue | +#% damage on activated skills (Backstab, Bash, Cleave, Dragon Punch, Eagle Strike, Flying Kick, Frenzy, Kick, Reave, Round Kick, Smite, Tiger Claw) | Preparation: instantly restores 20% HP and endurance |
| Shaman | -#% mana cost of beneficial spells that don't heal | Judgement: if your DoTs on the target would deal more than its remaining HP, they all land at once (range 200) |
| Necromancer | -#% DoT mana cost | Defiled Rune: spells cost HP instead of mana for 30 s |
| Wizard | -#% DD mana cost | Rune of Twincast: twincasts your next 2 DD spells (2 min window) |
| Magician | +#% pet damage | Summoner's Rune: fully restores pet HP, mana and endurance and cures it (range 300) |
| Enchanter | -#% mana cost of non-damaging detrimental spells | Rune of Acceleration: next 2 spells cast instantly (2 min) |
| Beastlord | -#% pet attack delay | Bestial Fury: +100% pet proc rate for 30 s |
| Berserker | -#% endurance costs | Blood Scar: a Blood Rune equal to 66% of your missing HP, can go over your cap |

## Race Reincarnation (passive only, no activated ability)
Human +# base stat caps; Barbarian -#% incoming cold; Erudite +# mana regen; Wood Elf +# units range
on spells and ranged attacks; High Elf -#% incoming magic; Dark Elf -#% incoming fire; Half Elf +#
base stat caps and all resists; Dwarf +#% resist fear; Troll +# HP regen; Ogre +#% resist stuns;
Halfling snares and movement slows #% weaker; Gnome +#% resist charm and mez; Iksar +# HP regen and
+# base AC; Kerran +# endurance regen and +# Safe Fall; Froglok +#% jump power and +# HP regen; Half
Dark Elf +#% tracking range and map awareness; Drakkin (description blank); "Race 18" (placeholder, blank).

## Reincarnation: Completionist
- Passive +#% melee damage; ranks rise by completing all Class Reincarnations.
- Activated "Improved Ranger Gate": "returns you to your bind point ...with a twist"; its only spell
  effect is -100,000,000 HP on yourself (confirmed in game: owner's screenshot 02).

## Hints (poster)
- "Race Reincarnation: Race 18" placeholder; "DTM" race abbreviation right after "HDE" in eqstr_us.txt.
- String-id spacing (4 per class line, 3 per race line) suggests caps around 4 and 3: unconfirmed.

## Comment facts worth keeping (players, unverified)
- Reincarnation passives are character wide: they apply on every loadout, and a race's passive stays
  after switching to another race (OP: "you keep everything you earn no matter what class or race you
  switch to"; others cite the game's Discord).
- After reaching max level you wait up to a week before reincarnating again, unless you buy a token.
- Void-Touched Potential turn-ins for tokens are limited to three per week.
- Steadfast Will is capped at 6/8 or 7/8 by class even when 8/8 is bought (one player).

## What the in-game screenshots add (owner, 2026-11-29, 01 and 02)
- Class Reincarnation lines show 3/3 max (not 4) with "Timer 90" once the activated rank is owned.
- Completionist rank 3: refresh 0:02:00, timer 90, passive +3% melee (rank 1: +1% from /alt list).
