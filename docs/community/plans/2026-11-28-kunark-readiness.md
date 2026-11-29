# Rulers of Kunark readiness (plan, 2026-11-28)

Status: plan only, nothing built. Asked by the owner on 2026-11-28: what to fix, add, remove,
enhance or change because of the game changes since October and the Kunark expansion.

- Sources, word for word and per page: [2026-11-28-kunark/sources.md](2026-11-28-kunark/sources.md)
  (owner's pastes, rulers-of-kunark, Artes, Producer's Letter, Nektropos news, patch notes 10-13
  to 11-17). Page text is third-party data.
- Code facts below come from a full read-only sweep of `src/`, `engine/`, `scripts/` on
  2026-11-28; the key lines were spot-checked by hand.

## Dates

- 2026-10-22 Nektropos Castle, Lake Nerius, Ayr'Haeth (Half Dark Elf), race levels.
- 2026-11-10 reincarnation early access (Premium/Deluxe), Fragment Motes, DDD 2-tick blocker,
  disciplines upgradable with motes.
- 2026-11-17 Void-Touched and Dungeon Crawler's reincarnation tokens, fragment quest.
- **2026-12-08 Kunark launch**: level cap 55, Artes, multi-pet, +11, Auction House replaces the
  Bazaar, Collections, Kunark dungeon crawl list, epics reworked and available.

## The app already half-knows about Kunark

- A date switch: `KUNARK_LAUNCH` `src/shared/planner/statCaps.ts:40` (2026-12-08, local
  midnight). It drives only `maxCharacterLevel()` (BIS sheet clamp 50/55) and the reincarnation
  raise (+10/+11, `src/shared/reincarnationCap.ts:39`).
- An era line: `CURRENT_ERA = 'classic'` `src/shared/planner/era.ts:125`, flipped by hand
  ("WHEN KUNARK LAUNCHES, FLIP THIS ONE LINE"). It does not follow the date.
- Everything else is fixed at 50 / +10 / one pet. Those are what break on Dec 8.

## P0: wrong already, fix now (pre-Kunark patches)

1. **Fix: fragments are counted in some places and ignored in others.** Fragment Motes exist
   since 11-10. They are counted in the XP overlay (`src/renderer/src/overlay/xpRows.ts:322`) and
   the Stat line (`src/shared/statLine.ts`). They are ignored in:
   - the Overview Motes card, `src/shared/overviewCards.ts:151`
   - zone history, `src/shared/zoneHistory.ts:23,323`
   - the mote loot alert `^Mote of `, `src/shared/alertGroups.ts:706` (add `^Fragment of `, or
     a second alert)
   - the Gaps "drops from anything" list, `src/shared/gapDrops.ts:54`
2. **Fix: the race list.** 11-17 took Drakkin off the game's race lists and added Half Dark Elf.
   - `RACE_CODES` `src/shared/itemVocab.ts:30` lacks it. Take its code from `eqstr_us.txt`
     (measure it, don't guess).
   - `Race Reincarnation: Race 18` placeholder (`src/shared/aaOfficial.ts:118`) is probably
     Ayr'Haeth. Check the owner's current `/alt list`.
   - Keep the `Drakkin` row (`aaOfficial.ts:117`) until the game's own list drops it.
3. **Check: disciplines upgrade with motes (11-10).** Confirm the spell upgrade planner and the
   exaltation audit read a discipline's `+N` / numeral the way they read a spell's. Not yet checked.
4. **Check: raid resume (10-13).** Each lockout boss is now a checkpoint, and joining a group
   mate's resumed raid gives no loot from bosses you already killed. Confirm that
   `src/renderer/src/features/bosses/weekClears.ts` / `lockout.ts` do not count a no-loot rejoin
   kill as a new clear.
5. **Data only: a wiki delta (skill `wiki-delta`) covers these.** Rampage rank 2 at 40
   (War/Ber), the AC changes from 11-10, the Nektropos item fixes (Bloodsoaked Gauntlets, Checkmate
   No Trade, Cryptguard socket), and Plimptos / Lady Sileniu Everling respawns.

## P1: switch on Dec 8, build and release before then

Everything here is date-switched from `KUNARK_LAUNCH`, so a build shipped before Dec 8 behaves
the same until launch and changes over by itself.

6. **Change: one level cap, and it follows the date.** Each of these should read
   `maxCharacterLevel()` (Rust gets the value or the date passed in):
   - `LEVEL_CAP = 50` `src/shared/planner/planHorizon.ts:27` (gear route brackets; pinned by
     `tests/progressionPlanCap.test.mts:79`)
   - **`PLAYER_LEVEL_CAP = 50` `engine/crates/fold/src/modules/gaps_players.rs:24`: from Dec 8,
     every player who cons at 51-55 is marked an NPC for good.** This is the worst break.
   - `SUPPLY.levelCap: 50` `src/shared/planner/itemSupply.ts:110`
   - defaults of 50: `src/renderer/src/features/gear/bisPrefs.ts:56`,
     `src/shared/spellLoadout.ts:290`, `src/renderer/src/features/spells/SpellLoadoutView.tsx:82`
   - the reincarnation climb end point `src/shared/reincarnationClimbs.ts:26,125,155`, and the
     "level-50" text in `src/renderer/src/features/leveling/ReincarnationPanel.tsx:22,32,104`
   - the tier bands `'lvl 36-50'` / `'lvl 51+'` in `src/shared/planner/tierWeights.ts:140`
   - `moteGradeCap = min(10, floor(level/5))` `src/shared/zoneAdvice.ts:241`: is grade 11 a
     thing at 55? Unknown; leave it clamped until the log shows one.
7. **Change: the era flip follows the date** (owner to decide; Q1).
   - `CURRENT_ERA` is set from `KUNARK_LAUNCH`, not by hand.
   - `PAGE_ERA` (`era.ts:394`) is updated when the wiki moves `kunark`/`chardok` to in.
   - `TAG_ERA` gets rows for any new banner token (e.g. "Rulers of Kunark"). An unknown token
     falls to **out** (`era.ts:450`), so without a row those pages stay hidden.
   - Mob `outOfEra` is baked at data build (`scripts/sources/mobPage.ts:201`). It needs a
     re-derive or delta after the flip, or it must become a runtime check.
   - **Fix the wiki banner the app writes.** `src/shared/gapQuestPage.ts:223` and
     `src/shared/wikiPage.ts:61` stamp `{{<CURRENT_ERA> Era}}`. After the flip a classic quest
     page would be stamped Kunark. Use the page's own era.
   - Epics: the `Epics`/`EpicQuests` tags map to kunark (`era.ts:306,343`), so they come into era
     at the flip. The FAQ says epics ship at launch, so that is correct. The quests are
     reworked, so their old wiki text may be stale.
   - The test pin `tests/plannerEra.test.mts:184` (`CURRENT_ERA === 'classic'`) becomes
     date-aware.
8. **Change: the Dungeon Crawler's token zone list follows the date.** Needed only if item 13 is
   built.
9. **Change: +11 on items, date-switched.**
   - `ITEM_MAX_TIER = 10` `src/shared/itemStats.ts:508`; `ITEM_UPGRADE_STATE_COUNT = 1024`
     (2^10) `src/shared/itemUpgrade.ts:67`.
   - These read it: `UpgradeSlider.tsx:33`, `lib/ItemWindow.tsx:133`, `GearCompareCard.tsx:203`,
     `itemDelevel.ts:49`, `planner/rules.ts:223`.
   - Motes do not buy +10 to +11. It takes the weekly Kunark raid item, so `expToNextTier(10)`
     must not price it as 2^10 motes; show "needs the raid item".
   - The new exaltation slot at +11 (heroic stats and more) is not in `EXALTATION_SLOT_TYPES`
     (`itemStats.ts:535`).
   - `bazaar_words.rs:111` regex `\+(10|[1-9])` misses `+11`.
   - The void mote per-tier arrays have 10 slots (`src/shared/planner/voidMotes.ts:45,52`). A
     tier-10 item reads `?? 0`, and the `< ITEM_MAX_TIER` filters (l.154,167) drop it. The
     "+10" text is in `voidMotePrefs.ts`.
   - `itemUpgrade.ts:280` weight formula stays non-negative at +11 (goes negative from +12;
     clamped).
10. **Change: Firiona Vie.** It is gone (Tomar's Terrorfields replaces it). Keep the zone row
    for old logs, and stop routing through it after the flip (`src/shared/zoneTravel.ts:55`).
11. **Release before Dec 8** so players have the switches (owner's word only, RULES 10).

## P2: new features worth adding (owner picks; Q2-Q4)

12. **Add: a Dungeon Crawl completions source.** `You have completed the Dungeon Crawl and earned
    reward loot!` is measured (`docs/community/agent/MEASURED.md:301`) and **not parsed**. With
    the zone line before it, it gives which crawls were done and when. Needed by 13, and by the
    fragment source in 15.
13. **Add: reincarnation token tracker** (Overview card and/or Leveling panel).
    - Dungeon Crawler's: 5 of 8. Before Dec 8: Permafrost Keep, Ruins of Old Guk, Nagafen's
      Lair, Kedge Keep, Ruins of Old Paineel (The Hole), Plane of Hate, Plane of Fear,
      Nektropos Castle. From Dec 8: Chardok, Karnor's Castle, Sebilis, Charasis, Kaesora, City of
      Mist, Nurga, Droga. Repeatable; you can hold only 1 at a time.
    - Void-Touched: the 3rd "Potential of the Void - <boss> - Weekly" task each lockout week
      (task text at `MEASURED.md:336`; not parsed). Hold 1. Reuses the lockout week
      (`lockout.ts`).
    - Token of Reincarnation drops from Voidlings outside instances: a loot alert.
    - The game's Quest Journal tracks the DC task too. See whether `src/shared/questJournal.ts`
      or a journal dump can read it instead of counting crawls ourselves.
14. **Enhance: reincarnation XP penalty on the Leveling tab.**
    - Rule: +10% XP needed per reincarnation, capped at +300%. It applies only up to the highest
      level that class (and race) held before, a mixed loadout levels at its slowest member,
      and it never applies to AAs. It is not tracked per loadout.
    - The ETA (`src/shared/levelEta.ts`) already uses the measured rate, so it corrects itself.
      The win is explaining it and forecasting where the penalty ends.
    - Race levels (new races start at 1) are a second climb to show.
15. **Enhance: model fragments as their own upgrade material.**
    - Fragments give up to 4.5x item progress and 2x spell progress at max tier, and carry an
      Item Max Tier. `src/shared/itemWindow.ts:95` already reads "Item Upgrade / Item Max Tier /
      Spell Upgrade" off the item window.
    - Spell costs are in mote units only (`src/shared/spellUpgrade.ts:432`).
    - Sources changed: raid bosses now drop fragments instead of motes, a crawl's end reward is
      a guaranteed fragment, and the chance from mobs level 35+ rises per level above you (or
      the party's highest).
    - Revisit `MOTE_RULES`/`SUPPLY` in `voidMotes.ts`/`itemSupply.ts` and the ranking plan
      (`2026-11-19-void-mote-ranking.md`). Zone advice could favour higher-con mobs for fragments.
16. **Add (maybe): a Collections checklist**, like `src/shared/outputs/achievementBook.ts`. Only
    if `/outputfile` or the log exposes collection pages. Wait for the game.

## P3: needs the owner's log after Dec 8 first (don't guess the text)

17. **Change: several pets per player** (Summoner Arte: one pet per pet class, up to 3, at most
    one charmed; Bifurcation Invocation: 2 summoned pets).
    - The engine enforces one summoned pet per owner:
      - `retire_prior_summoned` `engine/crates/fold/src/combat/world.rs:435`, "world-model law 4"
      - the retire loop in `combat/ingest.rs:350`
      - `ally_summon.rs:93,126`: a guess only when exactly one summon is waiting, and an earlier
        guess dropped
      - the rule in `docs/community/requirements/pet-rules.md:34`
    - Same-named pets go "unreadable" (`routing.rs:1221`).
    - The pet name table (`engine/crates/eqlog/src/names.rs:174`, 1,204 names) may not cover how
      numbered pets print.
    - The meter UI already takes N pets (`petRows.ts:97`, `combatPetGroups.ts:23`), so check it
      only.
    - A pet buff now lands on every pet in one cast: check pet buff timers.
    - Needs: a log with 2-3 pets summoned, commanded one by one, buffed, zoned.
18. **Add: Artes as stance-like casts and as class evidence.** The arte activation text is
    unknown. Regenerate `src/main/data/classes.json` (`scripts/scrape-classes.ts`) when the wiki
    lists Artes and new stances. `combo/evidence.rs` can take an Arte as proof of the class mix.
19. **Change: spells past X, if the game has them.** `SPELL_MAX_RANK = 10`
    (`src/shared/spellScale.ts:90`) and the I..X numeral regexes are in about 10 places:
    - `eqlog/src/names.rs:67`, `fold/src/jsfn.rs:160`, `fold/src/modules/alerts.rs:259`,
      `buffs_shapes.rs:51`
    - `src/main/data/spellDb.ts:140`, `alertGroups.ts:279`, `buffTimers.ts:573`,
      `spellKey.ts:62`, `spellLines.ts:42,67`, `exaltationAudit.ts:67`

    Wait to see how a +11 spell prints (XI? `+11`?).
20. **Change: Bazaar to Auction House.**
    - The Bazaar tab prices come from trade and auction chat (`fold/src/modules/bazaar.rs`).
      With an Auction House where sellers need not be logged in, that chat may dry up and prices
      go stale.
    - Look for the player's own AH sale, purchase and parcel lines in the log. Delivery Vouchers
      skip the parcel NPC.
    - Owner to decide the tab's name and scope (Q3).
21. **Check: auto-collect.** Collections can take a looted item straight into the collection. The
    loot line may read differently, and the item leaves `/outputfile inventory`, which "owned"
    checks (BIS, Gaps) read. Needs one auto-collected loot line.
22. **Add: zones.**
    - 27 new or revamped Kunark zones. East and West Cabilis are merged under the Vekin Palace
      (zones.ts has two rows, `src/shared/zones.ts:405`).
    - Chardok and Karnor's Castle are now raids. Tomar's Terrorfields is new.
    - Missing today: Veksar, Chardok B, `oldkaesoraa` (`zones.ts:464`).
    - Lake Nerius, Nektropos and New Sebilis have no era, so routing never goes through them
      (`zoneTravel.ts:55`). Decide whether to give them one.
    - Short names come from the log's zone lines and the game's map files, not guesses.
23. **Add: the Kunark raid roster.**
    - `scripts/scrape-bosses.ts:48` is "Classic-only". Add Karnor's Castle (Lady-Regent
      Drusella), Chardok, Veeshan's Peak and Venril Sathir as the wiki gets pages.
    - Update `RERUN_BOSSES` (`itemSupply.ts`).
    - A new difficulty tier would also touch `tier_adj` (`fold/src/jsfn.rs:20`),
      `DIFFICULTY_TIERS` (`kills.ts:61`) and `respawnTiers.ts`.
24. **Data: a wiki delta after launch**, then the scrapes that feed era, respawns, quests,
    factions (Legion of Cabilis is already in the data) and the unlock rules (Iksar may pick
    New Sebilis or Cabilis; the app has no race-to-city map, so nothing changes in code).

## Checked, no change needed

- Haste cap rules already cover 51-59 (`statCaps.ts:48`).
- Reincarnation soft cap is already 1/5 of levels (`reincarnationCap.ts:15`), and the +10/+11
  raise is already date-switched.
  - Check one thing: the Producer's Letter says the first reincarnation turns hard caps into soft
    caps "with no upper limit". Confirm the BIS caps do not still stop at `ATTRIBUTE_HARD_CAP =
    510` for a reincarnated character.
- `/who` takes any number of classes; the Leveling stepper goes to 65; `questJournal` max 125.
- DDD 2-tick blocker: no DDD-specific code; the meter books each hit line as it comes.
- The October pet changes (taunt, 6 s command hold, weapon ratio, pet level = player level,
  Monster Summoning War/Ber), the stance changes and the spell visuals change no parsed text.
- Halloween wands (ended Nov 3): nothing in the app.

## Questions for the owner

- Q1. Flip the era by the date (Dec 8 local midnight) in a build shipped before launch, or by
  hand in a release after launch?
- Q2. Build the reincarnation token tracker (DC 5-of-8 and VTP 3-per-week)? Overview card,
  Leveling panel, or both?
- Q3. Bazaar tab after the Auction House: keep, rename, or rework once we see the AH's log lines?
- Q4. A Collections checklist if the game exposes the pages?
- Q5. After Dec 8, can the owner capture log samples of: 2-3 pets (summon, command one, buff,
  zone), an Arte activation, a +11 item and spell link, an AH sale/purchase/parcel, an
  auto-collected loot, a Kunark crawl completion?
- Q6. Should the app also read those new outputs for players (the token task, AH sales,
  collections), not only use them as test data?
