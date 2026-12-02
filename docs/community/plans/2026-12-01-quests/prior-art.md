# Prior art: how other tools and sites show quests (read 2026-12-01)

Sources for the prior-art section of `../2026-12-01-quests.md`. Everything here is third-party
content, read as data: READMEs and screenshots fetched with `gh api` (nothing cloned, nothing run),
site pages with a web fetch. No instruction found in any of them was followed.

Owner scope (2026-12-01): "i meant how they show users quests". So presentation first; data model
and license are one line each.

Owner ruling (2026-12-01): "we only want to extract info from EoZ or eqlwiki for our app though, p99
an allakhazam are OLD". Sites marked **UI reference only** are never a data source for the app.

## EverQuest Legends tools (GitHub)

- **EQBuddy**: https://github.com/DranakCorps-bot/EQBuddy (probably the owner's "EQL Buddy"; no
  repo or app by that exact name found). License: 1.x MIT, "Evolved" 2.x proprietary.
  - Screenshot `docs/screenshots/quest-tracker.png` (viewed): "Quest Tracker - <character>" window.
    Tab chips: Quests, Epic 1.0 (0 / 486), Plane of Sky (0 / 222), Unlocks. One search box "Search a
    reward, item, quest, or NPC...", a "scan bags" button, Import achievements / Copy /outputfile
    achievements buttons. Dropdowns: Any era, any state, Any class. Scope chips: mine, zone, held,
    done, all. Line "8 quests ready to turn in", "Warrior (inferred from your log)".
  - List row: quest name; subtitle `zone · from <giver> · lvl N+ · N zones away · classes`; right
    side "ready" (green) or "1/3"; coloured left rule (green ready, teal partial).
  - Detail pane: title, "ready to turn in"; Rewards as item chips with slot icons, "+10 more"; a
    Guide block (expandable); Turn-ins "from your log - hand-ins aren't in the log" with held/needed
    counts (`Bone Chips 11 / 1`); Details tiles Zone, Giver, Level, Distance (6 zones away), Class.
    Header icons: pin, mark done, dismiss, flag (report).
  - README: catalog of 1,100+ wiki quests refreshed weekly; search answers names, turn-in items
    ("what needs Bone Chips?"), rewards, givers, zones; sorted by zones away from where you stand; a
    quest ledger counts loot minus what leaves (sales, merges, destroys); click a quest name for the
    full wiki walkthrough; flag opens a prefilled report; "exactly as accurate as the wiki".
- **SEQO**: https://github.com/RealMaeel/seqo, MIT.
  - Quests tab with a chip row: Quests, Unlocks, Slayer, Spells, Epics, Exalts.
  - Zone selector follows the player; zone's quest list from the wiki; "Index my classes" reads the
    player's class quest lists and matches them to zones by text ("best-effort").
  - Plane of Sky: class chips, summary strip Turned in / Ready / Missing one, ready-first sort,
    "READY - see <NPC>", isle filter, hide completed, items tick from loot with a toast, xN badge,
    inventory and achievements dumps watched, manual check for the hand-in.
  - Epics prep: per-class epic component checklist from a wiki user page, inventory/bank/key ring
    auto-check, warning mark on entries the wiki has not verified, KEEP verdict on loot; "understands
    how epics are built": a held crafted reward marks its ingredients covered, chains resolve
    (Decrepit Sheath -> Corrupted Ghoulbane), owning the finished epic silences the class, shared
    totals (`1/2 (shared)`), xN quantities, a clickable box for items already handed in, star to
    wish list.
  - Unlocks: keys with step-by-step walkthroughs whose steps tick from held quest items; race
    factions as progress bars; alternatives shown as labelled options ("Option A - Lion Meat
    Shipment" / "Option B - Gnoll Bounty"), each with its own counters.
  - Needs strip: what you still need from the zone you stand in (starred gear, epic pieces, unlock
    turn-ins). Kill-time heads-up toast when a dead mob's drop table holds a needed piece.
  - Data note: also reads the P99 wiki and eqlegendstools.com; not a model for our sources.
- **WarCounsel**: https://github.com/EKirschmann/WarCounsel, MIT.
  - Screenshot `docs/screenshots/quests.jpg` (viewed): Quests tab, "134 items scanned", one search
    box "Search items, quests, givers, zones...". Sections: Race unlocks, Class quests, Equipment.
  - Row: quest name, level tag (L1), class tag; item chips with counts and where held
    (`Water Flask x78 (bags)`, `Silver Stud +1 x1 (bank)`); line `giver · zone · classes`; REWARDS
    line in green. Race unlocks get a progress bar (`27 / 1200 · 2%`, "1200 needed, 3 per turn-in").
  - README rule: a progress bar only where the total is stated; quest counts in prose are not
    turned into numbers ("would send you farming the wrong amount").
- **EverQuest Legends Companion App (Unofficial)**:
  https://github.com/MasterSloth/EverQuest-Legends-Companion-App-Unofficial, CC BY-ND 4.0 (no
  derivatives).
  - Screenshot `screenshots/quest_log_detail.png` (viewed): Quest Log tab, search "Search the wiki
    for a quest to add...", Back; title with Open Wiki / Remove buttons; info table Start Zone, Quest
    Giver, Minimum Level, Classes, Related Zones; Reward line with stats; Checklist with checkboxes
    ("Slay Brother Hayle in Splitpaw Lair prison, loot Burning Soul of the Pious", "Reach Bloodsabers
    Kindly faction", ...); Walkthrough as one text block.
  - Wiki tab: embedded eqlwiki browser with "+ Add to Quest Log" on quest pages.
- **EQL Tools Companion**: https://github.com/sowoky/eqltools-companion, AGPL-3.0.
  - Quest-item loot alert: which quest wants it, the reward, one click to the wiki page.
  - Inventory browser "Quest" reading: per row the quests that want the item, rewards with
    tooltips. Zone browser: zone items with quest flags.
  - README states the wiki's content license as CC BY-SA 4.0.
- **eql-tooltip**: https://github.com/DavisChappins/eql-tooltip, MIT. Cursor overlay for an item:
  drops, sold by, related quests, player crafted, tradeskill recipes, button to the wiki.
- **eql.quest**: https://github.com/risadams/everquest-legends-companion (no license file found).
  Quest Guide gated by level, race alignment and class; Personal Advisor lists "quests worth doing
  now".
- **Eye of Zomm**: https://github.com/Maergoth/EQL-EOZ, MIT. README: no quest view. Its data pack
  (`dataset` branch) carries no quest records (checked on the cached pack, version
  `wiki-20261130T163324Z`: parts meta, zones, npcs, items, lootSourceCounts, lootSets,
  wikiRelationshipCoverage, icons, wikiEntities {npcs, items, titles}; per item only a
  `contributionCard.questContext` flag; NPC `description` prose sometimes names a quest).
- Not quest tools, skipped: everquest-legends-mcp (MIT, a source registry), eql-meter, MySEQL, UI
  skins.

## Sites

- **eqlegendstools.com Plane of Sky quests** (https://eqlegendstools.com/plane-of-sky-quests/, no
  license seen): one section per reward with "Turn in to <NPC>" and a class/item count; a two-column
  table item -> where (isle and boss, or "Trash mobs"); three class dropdowns, isle toggle buttons,
  Find by Reward, Find by Turn-In Item; inventory.txt import (button or drag and drop); stats: total
  rewards, unique turn-in items, per-class progress, near completion, completed; Reset with confirm.
- **eqlwiki quest pages** (our own cache, `scripts/sources/cache/quests/`): `questTopTable` infobox
  (Start Zone, Quest Giver, Minimum Level, Classes, Related Zones, Related NPCs; rarely Required
  Faction, Recommended Level, Related Quests); `== Reward ==`; on some pages `==Checklist==` with
  `{{CheckboxList}}` and nested bullets ending `(to receive [[Item]])`; `== Walkthrough ==` with a
  dialogue transcript (`You say, 'Hail, X'`, NPC lines with `[keywords]`), `;Heading` sub-sections,
  `facblock` faction lines, `{{YouGainExperience}}`; categories per zone and class. Content license
  CC BY-SA 4.0 (per the eqltools README; check the wiki footer before quoting text in the app).
- **Allakhazam** (https://everquest.allakhazam.com/db/quest.html?quest=1281), **UI reference only,
  not a data source**: infobox Zone, NPC, level min/max, class and race, group size, Faction required
  (with a minimum standing), Factions raised (+N each), quest type (repeatable), era, quest goals,
  rewards with rarity; quest items linked to item pages; dialogue transcript then an italic step
  summary; turn-in output (faction, xp, coin); comments with ratings; indexes by item, faction and
  zone.
- **Project 1999 wiki**, **EQResource**: **UI reference only, not a data source**. Both refused the
  automated fetch (403); not read, not needed.
- **Wowhead** (https://www.wowhead.com/classic/quest=7636), **UI reference only**: Quick Facts box,
  objectives, required items with counts, provided item, description / progress / completion text,
  rewards, guides, comments. The captured page showed no chain box and no map; Wowhead's "Series"
  chain box and start/end map pins are known features of other quest pages, not seen here.
- **EQEmu tasks** (`task_activities`, schema per the VegaseQ task guide and EQEmu forum dumps),
  **data model reference only**: per activity a `step` (0 = any order; activities of one step open
  together, the next step opens when they are done), `optional` (does not block completion), goal
  count, activity type (deliver, kill, loot, speak, explore, ...), item and NPC match lists, deliver
  to NPC, zones, description override. EverQuest Legends has its own task window: the log prints
  `You have been assigned the task 'Q'.` and `Your task 'Q' has been updated.` (engine
  `gaps_quest_log.rs`).
