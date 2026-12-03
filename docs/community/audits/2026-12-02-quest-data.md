# Quest data audit (2026-12-02)

What the cached quest pages hold, what the quest pack reads from them, and what is left. Offline:
zero wiki requests. Numbers are from the committed caches (quest pages at the 2026-12-02 delta) and
the pack built by `scripts/build-quest-pack.mts` on this branch. Plan:
[../plans/2026-12-01-quests.md](../plans/2026-12-01-quests.md) (Q0, Q1 F1.1 and F1.4). How to
rebuild: [../agent/DATA_REFRESH.md](../agent/DATA_REFRESH.md), "The quest pack".

## The corpus

- 941 cached quest pages; 913 are quests in `quests.json`; 895 carry the `questTopTable` header.
- Header rows (pages): Classes 895, Quest Giver 893, Related Zones 888, Start Zone 883, Minimum
  Level 874, Related NPCs 856, Required Faction 61, Recommended Level 19, Starts In 12, Minimum
  Faction 5, Related Quests 4, Faction 3, Faction Needed 2, Faction required to start quest 2.
- `{{CheckboxList}}`: 207 uses on 171 pages, `{{End}}` 177 times (30 blocks are never closed). The
  reader finds 2,859 list lines in 203 blocks on 169 pages; 165 of those pages are quests.
  - Depth: 1,416 lines at depth 1, 1,270 at depth 2, 125 at 3, 48 deeper. 76 pages are flat, 78 go
    to depth 2, 15 deeper. 34 pages name parts by a heading or bold line inside the block.
  - `:*` and `::*` are used as often as `**` (the armour pages); one page uses `<li>`.
  - A receive phrase (`to receive`, `, receive`, `Receive:`) on 50 pages; the exact
    `(to receive [[X]])` on 7.
- Say lines: 3,996 lines hold `You say` on 783 pages; 3,582 are exactly `You say, '...'`.
- NPC lines with a `[keyword]`: 554 pages.
- Numbered `#` lists: 19 pages. `;Heading` lines: 16 pages. Bold-only instruction lines: 593 pages.
- No `Walkthrough` section: 82 pages (54 of them quests). `{{Unsolved}}`: 15 pages (14 quests).
- `Your Location is ...` (the game's `/loc` line): 24 pages. A position in the giver cell: 6.
- Epics: era tag `Epics` 16, `EpicQuests` 2; 14 titles end in `Epic Quest`; 18 quests marked `epic`.

### Faction rows, by text

| Text | Pages | Read as |
| --- | --- | --- |
| `Amiable or better` (one with a full stop) | 32 | Amiable |
| `Indifferent or better` | 12 | Indifferent |
| `Indifferent`, `Indifferent at all steps` | 9 | Indifferent |
| `Amiable`, `Amiable or higher, would not give at indifferent` (2) | 4 | Amiable |
| `Apprehensive or better` (one adds `, Sneak works!`) | 3 | Apprehensive |
| `Dubious or better` | 2 | Dubious |
| `Kindly`, `Kindly or better (Heretics)`, `Warmly or better` | 3 | as written; Heretics as the faction |
| `Amiable with [[Steel Warriors]] (...)` | 1 | Amiable, Steel Warriors |
| `Dubious / Apprehensive / Indifferent / Amiable / Kindly / Warmly / Ally at all/some steps` | 3 | no gate: no one standing |
| a faction link with no standing, `(amiable?)`, empty | 5 | no gate |

65 quests get a `factionGates` row; 2 name the faction. 33 steps carry a `gate` (10 with a
faction): Warmly 10, Indifferent 7, Kindly 5, Amiable 5, Ally 4, Dubious 1, Apprehensive 1.

## What the pack holds

### questDetails.json (913 records, 1,377,332 bytes)

| Field | Quests | Notes |
| --- | --- | --- |
| `pageRev` | 913 | from `cache/quests/index.json` |
| `sayLines` | 773 | 3,813 lines, 3,499 with a speaker, 3,459 with a reply (cut to 140 characters) |
| `keywords` | 553 | 1,943 keywords |
| `steps`, from a checklist | 165 | 2,600 steps: 1,205 items to get, 725 hand-ins (302 of them stated by a list's lead-in, see "Second pass"), 196 kills, 77 talks, 47 combines, 28 loots, 26 places to go, 13 standings, 7 purchases, 276 lines no rule reads |
| `steps`, from the walkthrough | 287 | 430 steps: 330 hand-ins, 32 kills, 32 items to get, 20 loots, 11 combines, 5 purchases |
| no steps | 461 | 188 with `handIns`, 273 with neither |
| `handIns` | 577 | 441 entries carry a count; on 121 checklist pages, 268 walkthrough-step pages, 188 others |
| `mentioned` | 24 | only recipe ingredients of a named item (see below) |
| `checklist` | 165 | the page's lines as [depth, text], long lines cut at 260 characters |
| `factionGates` | 162 | 168 gates, 27 with a faction: the header rows (65 pages) and sentences worded as a requirement (101 pages), one per faction, the strictest stated |
| `giverLoc` | 57 | 6 from the header cell, the rest from the `/loc` line above the greeting or the giver's own sentence |
| `prereqQuests` | 27 | 8 from checklist lines, 19 from a sentence (`After completing [[X]]`, `previous quest, [[X]]`, `This quest follows [[X]]`) |
| `epic`, `unsolved` | 18, 14 | |
| `stepsPartial` | 57 | walkthrough pages whose instruction lines state more hand-ins than the steps read (new field, second pass) |

Checklist steps by kind: get 1,221, give 385, other (no rule reads the line) 319, kill 197, talk
79, craft 49, travel 33, loot 22, faction 15, buy 7.

- Of 385 hand-in steps: 372 name the NPC, 311 name at least one item, 222 name what comes back.
- Of 197 kills: 190 name the mob, 150 name the loot.
- 776 steps name an NPC, 583 a zone (558 resolve in `zones.ts`), 59 a position, 1,869 a part, 30 are
  optional.
- Short names resolved from the lines above ("Juice", "both Tokens", "to Merko") are taken only
  when one item or NPC fits; otherwise the step keeps its text and names nothing.

### questItems.json (3,777 items, 814,946 bytes)

Every item a quest names: required items (2,409 distinct, 3,586 references), rewards, what steps
hand over, need or yield, and the ingredients of those items' recipes.

| Source kind | Items with a row | Of the 2,493 items a quest needs |
| --- | --- | --- |
| dropped | 1,633 | 1,351 |
| purchased | 277 | 151 |
| crafted | 310 (with a `recipe`) | 211 |
| questReward | 1,395 | 221 (137 have no other source) |
| foraged | 46 | 35 |
| groundSpawn | 51 | 51 |
| none | 691 | 680 |

- Of the 2,409 required items: 1,742 (72%) have a source row, 1,582 (66%) a drop, vendor or recipe.
- The 680 needed items with no source are mostly quest intermediates an NPC hands over (notes,
  tokens, boxes): the tab's "From this quest" case, not a gap in the item data.
- `purchased` comes from 13,031 `|soldby` rows on 1,276 item pages (12,917 with a position, 199
  with an area note, none with a price) and from merchant pages' `sells` (1,345 item names). 19 of
  the 277 purchased items are known only from `|soldby`.
- Rows are capped at 5 a kind (2 for an item that is only ever a reward); 651 items carry `counts`.
- `noPage` (18): Blessing of Nobility, Blessing of Sacrifice, Bunker Cell #1, Champion's
  Mancatcher, Crystallized Shadow Armor, Fading Shadow Weapon, Kerran Fish Oil, Mark of Karana,
  Razortooth (item), Redblade's Legacy, Rikfeer the Arcane, Satchel of Heretic Heads,
  Scrrrumptious Fish Meat, Scrubber Key, Small Pieces of Ore, Soil of Underfoot, Song: Jonthan's
  Whistling Warsong, Spell: Gather Shadows. Each is a name a page links that is no item page in
  `items.json` or `item-titles.json` (Rikfeer the Arcane is probably an NPC).
- The item-title gap: of 1,385 items the steps name, 9 are not in `item-titles.json`; 1 of them has
  an `items.json` record (Idol of Solusek Ro (Quest Version)). 35 step items are in no quest's
  `requiredItems` or rewards.

### questNpcs.json (2,138 names, 311,828 bytes)

- 2,060 resolve to a mob page: 1,978 by title, 28 through a redirect or `otherNames`, 54 by the
  in-game name and the quest's zone, a header cell with its note taken off, or a list of names.
- 62 `noPage`: group names (`Giants`, `Kunark Goblins`, `Western Wastes Dragons`), items the
  header names as the giver (`A tattered note`, on the Guild Summons pages), and a few real misses
  (`a peasant woman`, `Neuven F'Lok`, `Tascar Tissleplay`, `Ancient Cyclops`, `Cazic-Thule`).
- 2,058 have a zone, 1,711 a position, 2,028 a level.
- Givers: 892 named, 841 resolved, 839 with a zone, 802 with a position.
- Step NPCs: 541 named, 538 resolved.
- Zones: 866 of 894 start zones resolve in `zones.ts` (`Kelethin` 17, lists and prose the rest);
  1,083 of 1,201 related-zone references.

## What the tab can rely on

- `steps` with `stepsFrom: 'checklist'` mirror the page's own checklist; `text` is the page's line.
- `steps` with `stepsFrom: 'walkthrough'` are single acts read from instruction lines; `text` is
  written from the structure, no prose is copied. They are not the whole quest.
- A step's `gives`, `receives`, `needs`, `npc` are stated on that line. A missing field means the
  line did not state it in a readable shape, not that it is absent from the quest.
- `handIns` are items a page says to hand over. `mentioned` is only a recipe ingredient of a named
  item. A required item in neither list has an unknown role: show it as before.
- Item names in the pack are spelled as `quests.json` spells them for that quest, else as the item
  page's title: a step's `[[Soulfire]]` is `SoulFire`, `[[A Sealed Note]]` is `Sealed Note`.
- `giverLoc` and step `loc` are in the wiki's (y, x) order. `questNpcs` `loc` is the mob page's
  first spawn point.

## What it cannot

- 319 checklist lines and all walkthrough prose are not structured.
- A kill line names its first mob only (`Kill [[Fright]], [[Dread]], or [[Terror]]`).
- A talk step keeps the first quoted phrase only.
- No faction name on a gate unless the line or row links one.
- No price on any vendor row; no drop rate.
- `prereqQuests` is what pages say; the reward-of-A-needed-by-B chain is the graph's job.

## Sample check (25 quests a round, read against the cached wikitext)

| Round | Quests with a wrong field | What was wrong, then fixed |
| --- | --- | --- |
| 1 | 8 of 25 | `mentioned` as "everything not handed in" (4), say-line quoting (2), a travel step's zone and NPC taken from later clauses, a received item read as handed in |
| 2 | 6 of 25 | `Kill [[Cazic-Thule]]` read as a zone, a combine's product read as an input, a reward and a warned-against item as hand-ins, "give him" given to the last speaker, `Neriak` for `Neriak 3rd Gate` |
| 3 | 2 of 25 | a part title with unclosed bold, `Turn them in to [[NPC]] and get ...` |
| 4 | 1 of 25 | `Turning in [[X]] will result in a reward of [[Y]]` read as two hand-ins |

Each round's faults were fixed before the next; the last round's one fault is fixed too. Round 5 is in "Second pass" below.

## Second pass (2026-12-02, after three outside checkers read 36 quests and a reviewer ran all 913 through the graph)

The table rows above carry the numbers after this pass. Where a row's note lists detail the pass did
not re-measure (the questNpcs.json bullets, the item source table) the pass-one figure stands; the
record counts and byte sizes in the headings are current. The three files are 2,690,059 bytes
together: over the 2.5 MB the plan budgeted, mostly the 302 hand-in steps the lead-ins state and the
longer zone names. The third pass slimmed the files and packs them in the build: see "Size".

### What changed

| Fault found | Rule now |
| --- | --- |
| A header cell that lists NPCs (`Xlixinar Arcut, Drixiv Arcut`) became a step's NPC (10 steps, 2 quests) | the cell seeds one name per NPC; a step's `npc` is never a list (`validate-data` fails on one) |
| A count carried from an earlier part (`2x Sapphire` on the vambraces) | a count is the count of the part that stated it |
| A list read twice (Trooper Scale Armor's ingredient list, short walkthrough and long) | a later block that only names what one part above named is not read (1 block on 1 page) |
| A reward read as a hand-in (`Give this back to Dal for your reward, a [[Curscale Buckler]]`) | `for your reward` starts what comes back; the clause in which the NPC hands over (`I will hand you the Partisan pack`) asks for nothing; a name inside a longer required name is not matched |
| Set pages gave each item its highest count over the pieces | summed over the parts (53 set pages) |
| A hand-in line read as a faction step (Shadow Knight Epic) | a hand-in verb wins and the standing is the step's `gate`; a standing said in brackets makes no `faction` step |
| A kill step that names nobody (7) | kind `loot` when it yields something, else `other` (`validate-data` fails on a kill with no NPC) |
| `Note:` lines as steps | dropped from `steps`, kept in `checklist` |
| `OR ...` lines as steps of the chain | `optional: true` (32 optional steps in all); not attached to the line before |
| An archive URL in an NPC's `class` (3) | `class` is kept only when it is class names and roles |

### What is read now that was not

- **Set pages.** 53 pages have two parts or more that are each named after a different reward: the
  42 Velious class pages (Thurgadin, Skyshrine, Kael) and Armor of the Priest Quests, Crafted Armor
  Quests, Darkforge Armor Quests, Dreadscale Armor, Incandescent Armor Quests, Ivy Etched Armor
  Quests, Lambent Armor Quests, Scaled Mystic Armor Quests, ShadowBound Armor Quests, The Etched
  Stone, Trooper Scale Armor. Detection is by data, not by title: `setParts` in
  `scripts/sources/questTurnIn.ts` (a part "Boots" counts for the reward "Trooper Scale Boots").
- **Hand-ins a lead-in states.** 54 pages have a list under `Turn-ins to [[NPC]] in [[Zone]]`, `Turn
  the following in to [[NPC]]`, `She wants the following four items:`, or over a closing `Hand in all
  the items` within three lines of the list. 302 `give` steps on 51 quests are written from them: the
  part's items, the NPC and zone the lead-in names (else the quest's one giver), and the piece when
  the part is named for a reward (or the quest's one reward when the list has no parts). No step is
  written when a line of the list named nothing (the list is not known whole) or when the lead-in
  counts its things and the count is not what was read.
- **A title's item.** When a title names one item and nothing under it yields it, the last kill,
  hand-in or combine under it does (`Kill Hayle for the Soul` yields Burning Soul of the Pious). On a
  line that goes on to a second act (`Give ... to spawn X. Kill X ...`) the yield is on the line's
  step, which is the first act.
- **Hand-ins in an item's note** (`[[Icon of the Reverent]] (Give [[Lianna's Flute]] to [[Lianna]] in
  ...)`), in plain names (an item of the page, or an item page's title of two words or more, written
  with no link), `the items` (everything the section named and has not handed over), `Zone: Hail X,
  hand him Y`, and a line whose opening sentence is no act but which goes on to `Give ...`.
- **Walkthrough lines sentence by sentence.** 594 of 913 pages have bold-only lines, 416 with a
  hand-in verb in one; 396 quote the game's own `You give / You receive` lines. A bold or numbered
  line is now read one sentence at a time; "her" is the NPC the line itself named. A hand-in with a
  thing left unread makes no step (the step's text is written here and must not be less than the
  page asks for). `You receive [[X]]` lines are not folded into the step before: they follow a say
  as often as a hand-in.
- **Gates in sentences** (see the table row). A sentence that names two standings, or says `higher
  than`, states none.
- **Zones** are the app's own names where `zoneEntryFor` knows the page's spelling: 763 of 788 step
  zones. Left as written: Permafrost (8), Felwithe (7), Dalnir (4), Neriak (2), Freeport (2),
  Qeynos (2).

### What was not done

- **The giver's position from sentences** (`Canloe Nusback is located at -16, 536, 3.`). The check the
  brief asked for first: where a quest has a `giverLoc` and its giver's mob page has a position, 49
  of 56 agree within 15 units in the same (y, x) order, none in the other order, 7 match neither.
  The order is established; the sentence forms were not read for lack of time.
- **A closing hand-in sentence far from its list** (`Hand the four Runes in and receive a Clay
  Bracelet`, 27 lines under the list; `Upon turning these 4 items in to Miadera:`; `Deliver the
  Emissary's head directly to Shazda Asad`; the Sebilis key's `Turn in to [[Xiblin Fizzlebik]]`
  lines). Only a sentence within three lines of the list is read.
- **Drop sources in a clause** (`Kill Broon, who drops Broon's Eye`, `randomly looted from Orc
  Legionnaires`, `(drops Envy & Woe)`).
- **An `alt` field** for `OR` lines; they are `optional` steps.
- Steps that are a hand-in with only part of its things read remain on checklist pages (62 `give`
  steps name no item, 14 no NPC): the step's text is the page's own line there.

### The 36 quests the checkers read

Gone: the joined giver cell, the carried count and the repeated list (Trooper Scale Armor); the
reward as a hand-in (Curscale Shield, now Full Partisan Pack only); the set-page counts and the
per-piece hand-ins (Armor of the Priest Quests, Druid Thurgadin, Rogue Kael, Shaman Skyshrine,
Trooper Scale Armor); the notes' hand-ins to Lianna, Jovan, Ostorm, Genni, Vilissia; Broom Of
Trilon's four items with Star Ruby; Necromancer Epic's `the items`, Tome of Instruction and the
hand-in to Ssessthrass; Duster Models' two Scrap Metal; the sentence gates on all nine pages;
`This quest follows` on The Gnome Take and Duster Models.

Still there, as omissions: the closing sentences of Clay Bracelet Quest, Helm of the Tracker Quest,
The Summoning of Terror, First Test of Kejaar and the Sebilis key; `Turgan's Note` (never linked);
Necromancer Epic's `the Head`, `the Symbol` and Symbol of the Apprentice (no item page of that
name, never linked); McMannus Revenge's and Paw of Opolla's drop clauses; the plain-name hand-ins of
Lenka's Pouch, The Acolyte (`the 3 Fleshes`), Neonate Cowardice, Eye of Stormhammer. The Acolyte,
Mining Picks and 55 others carry `stepsPartial`.

### Sample check, round 5 (25 quests, seed 9173, drawn after the fixes above)

3 of 25 had a wrong field: Cromil's Remains (the hand-in that earns the quest read as its own
step), Shaman Skull Quests (`;You say, '...'` lines read as part names), Bertoxxulous Symbol Quests
(`handIns` lists what the NPC asks for, which the page then combines in a box; the box is what is
handed in). The first two are fixed and tested; the third stands (the fallback that reads an NPC's
asks cannot tell a thing to combine from a thing to hand over). No sample was drawn after those two
fixes. Omissions seen and left: Earthen Boots Quest had no hand-ins (fixed: a checklist with no
hand-in of its own takes the page's sentence), Kelorek's Scales (a `;{{box}}` list, not a
`{{CheckboxList}}`).

### The catalog (`quests.json`, an engine input: not changed, listed)

| Quest | Field | It holds | The page says |
| --- | --- | --- | --- |
| Duster Models | `factions` | hits from killing Scrubber IV | those are in the page's Notes, not the quest's reward |
| The Fiery Avenger | `requiredItems` | Fiery Defender | a `See also` line; not needed |
| Helm of the Tracker Quest | `requiredItems` | two of the four heads | four heads |

These come from `scripts/sources/questPage.ts`, which reads every item link of the body.

## Size (third pass, 2026-12-02; plan D19)

The committed files stay name-based and readable, without what the loader can derive (a step's
`order`, its `id` where the rule in `src/shared/quests/questStepId.ts` gives it, an item's
`usedBy`); every detail gained `pageId`. The renderer build ships a packed form (name tables and
tuples, `src/shared/quests/questPackCodec.ts`, swapped in by `scripts/vite/questPackPlugin.ts`).
No compression anywhere: the gzip column is what an installer's compression would make of each.

| Form | questDetails | questItems | questNpcs | Total | gzip |
| --- | --- | --- | --- | --- | --- |
| Committed, second pass | 1,443,362 | 934,869 | 311,828 | 2,690,059 | 530,482 |
| Committed, slim | 1,377,332 | 814,946 | 311,828 | 2,504,106 | 478,792 |
| Packed (JSON text) | 818,256 | 305,839 | 113,091 | 1,237,186 | 411,064 |
| Emitted chunk, before | 1,599,684 | 1,075,255 | 359,064 | 3,034,003 | 553,744 |
| Emitted chunk, packed | 855,298 | 320,945 | 119,085 | 1,295,328 | 419,843 |

An emitted chunk is the file as `JSON.parse("...")` in the bundle, so every quote costs two bytes:
that is why a chunk is larger than its file, and why tuples (few quotes) gain more there.

Step ids are the second pass's, all 3,030: the loader hashes with the builder's function. 29 steps
keep their `id` in the file, the ones whose line is cut at 260 characters (the id is the hash of
the whole line). The size test's ceiling is back at 2.7 MB for the committed files.

## Acceptance quests against the mockup's hand-written graphs

- Zimel's Blades (SoulFire): six parts, 19 steps, the whole chain. One difference: the Altunic
  Jartin gate is `Amiable` with no faction (the line says `(requires Amiable)`).
- The Torrid Corruptor: 30 steps. `Kill Hayle for the Soul` yields nothing (the page's short
  form); the two loots from Lord Grimrot are their own lines, so the kill step has no loot; the
  final hand-in names no reward on its line.
- Rain Caller Quest: `a Mermaid Lock` is not read as Lock of Hair; `combine in Crate` names no
  container; `through prerequisite quests` names no quest.
- Warrior Epic Quest: 27 steps. `Give book to [[Tenal Redblade]]` hands over nothing readable.
- The Fiery Avenger: 13 steps (the mockup has no graph for it).
- This Means Warrr: no checklist; one hand-in step from the prose, `prereqQuests` Something is
  Wrrrong.

## Gaps a scrape could close

| Gap | What | Requests |
| --- | --- | --- |
| Item titles | DROPPED 2026-12-02: the pack already resolves item names through the redirect cache and `items.json` records (`questNames.ts`, `findItem`); the one miss was a link with a `#fragment` (`Bunker Cell #1`), now read as its page. Step items marked `noPage`: 17 before, 16 after, all true wiki gaps: Blessing of Nobility, Blessing of Sacrifice, Head, Journal, Kerran Fish Oil, Prepared Regents Box, Razortooth (item), Redblade's Legacy, Refined Mainsi Herb, Rikfeer the Arcane, Scrrrumptious Fish Meat, Scrubber Key, Symbol of Testing, Symbol of the Apprentice, Symbol of the Serpent, Twisted Symbol of the Apprentice. quests.json's `requiredItems` (engine input) is unchanged | 0 |
| NPCs with no page | DROPPED 2026-12-02: an NPC name now also finds its mob by the in-game name without the article or the hyphen (`questNpcPack.ts looseName`: Cazic-Thule, Ancient Cyclops, Orc Legionnaire, sarnak revealer); 64 to 60 `noPage`, the rest are group names, items named as givers and pages the wiki lacks (Neuven F'Lok, Tascar Tissleplay, a peasant woman) | 0 |

Closable with no request: the Eye of Zomm pack has a position for 27 of the 349 quest NPCs whose
mob page states none. The pack is gitignored, so this needs the same kind of committed extract as
`item-where.json`.

## Wiki content problems

| Page | Field | It says | It should say |
| --- | --- | --- | --- |
| Tarton's Wheel | checklist | `'''Faydwer` | `'''Faydwer'''` |
| The Bridge | walkthrough | `[[Sealed Letter]` | `[[Sealed Letter]]` |
| Shadow Knight Epic Quest | checklist | `Kill [[Cazic-Thule]]` (no such mob page) | the god's page title |
| Rain Caller Quest | checklist | `a Mermaid Lock`, `combine in Crate` | `[[Lock of Hair]]`, `[[Crate for Tonics]]` |
| Warrior Epic Quest | checklist | `Give book to [[Tenal Redblade]]` | `Give [[Redblade's Legacy]] to ...` |
| The Torrid Corruptor | checklist | `Kill Hayle for the Soul` | `Kill [[Brother Hayle]] ... [[Burning Soul of the Pious]]` |
| Zimel's Blades (SoulFire) | checklist | `(requires Amiable)` | the faction the standing is with |
| 3 pages | Required Faction | every standing, `at all/some steps` | the lowest standing that works |
| 30 checklist blocks | | no `{{End}}` | `{{End}}` after the list |
| 6 pages | Quest Giver | the giver and a position in one cell (`[[Karam Dragonforge]] (4109, 918)`) | the position on its own row; `quests.json` reads the whole cell as the giver's name |
| 2 pages | Related NPCs | `Heirophant Oxyn`, `Heirophant Zand` | `Hierophant` |
| the quest of `[[Groflah Steadirt]] (-211, -884)` | Quest Giver | (-211, -884) | the mob page says (-16, 529): one of the two is wrong |
| The Fiery Avenger | faction | `Warmly Faction Needed` on the hand-in line and `Amiable with Deepwater Knights is enough` in a later note | one of the two; the pack keeps Warmly |
| Monk Sash Quests, Necromancer Skullcap Quests, Scarab Armor Quests, Yelinak's Head Quest | faction | two standings for one faction in different places | the one that is true; the pack keeps the stricter |
| Aviak Chicks | faction | `You must have Amiable faction to complete this quest Completed with indifferent faction` | one of the two |
| Trooper Scale Armor | checklist | the ingredient list twice (short and long walkthrough) | once |
| Necromancer Epic Quest | checklist | `the Head`, `Symbol of the Apprentice`, `the Journal` with no link | links to the item pages |
| Plane of Sky Keys | `{{Delete}}` | a bare `{{Delete}}` followed by `Not relevant in EQ Legends. The boss of each island just drops the key for the next island.` | the reason inside the tag (`{{Delete|Not relevant in EQ Legends}}`), or no tag: for the owner. Bare, the app keeps it listed with the mark "Marked for deletion on the wiki" (2026-12-02) |
| Qeynos Badge Quests, Evil Research, Vkjor's Major Task | `{{Delete}}` | a bare `{{Delete}}`, no reason | a reason, or no tag if the quest is live: for the owner. The app keeps them listed with the mark (2026-12-02) |
| Rat Teeth | `{{Delete}}` | `{{delete|This quest was replaced with the revamped Fang Tooth quest]]` (never closed) | `}}` in place of `]]` |

## Names our data does not resolve (2026-12-02, after the first full AI review)

The readers write a name as the page spells it (D14). The pack now finds such a name in our data by
fixed steps (`scripts/sources/questResolve.ts`: exact, case, the redirect cache, a link's
`#fragment`, a leading article, a plural, and for zones spacing), keeps the page's
spelling on the step, and takes the item's sources, the NPC's zone and position and the page to
link from the ONE record found. A step that finds two records stops: nothing is guessed. An NPC
found by a looser spelling counts only when the quest's zones settle one page.

Measured on the committed data before and after (build summary, `validate-data`):

| | before | after |
| --- | --- | --- |
| items with no item page | 190 | 183 |
| items with no source | 884 | 877 |
| NPCs with no mob page | 108 | 93 |
| step zones the zone table does not know | 56 | 32 |
| step / gate faction names no mob page or catalog row spells | 30 | names kept as written; lookups read them through `factionSquash` and the alias table (section at the end) |

Kills that gained their mob's faction hits by it: Kobold Shaman Paws (kobold shamans), Monk Sash
Quests (Deathfist Pawns), Necromancer Skullcap Quests (Forest Giant Evergreens), The Worldly Path
(an evil eye).

What is left, split by fixed rules (`npx tsx scripts/quest-unresolved.mts` prints this list again):
**wiki gap** is a proper name no page of our data carries (a page to write, or a scrape to widen);
**generic** is a word that is no name ("Head", "letter", "his head", a group of mobs); **ambiguous**
is a name two records answer (or a city the zone table refuses: `Qeynos`); **spell** is a spell's
name where an item goes; **not an NPC** is an item, note or quest page in an NPC's place; **place**
is a spot inside a zone, a short form or a misspelling (an alias in `src/shared/zones.ts` fixes it).

### Unresolved: Items (183)

- **wiki gap** (126): A Faded Wedding Cloth (Taskmaster Earring) | A piece of Leather Armor (Taskmaster Earring) | A Ragged Cloth Note (Taskmaster Earring) | A Small Gem (Shaman Epic Quest) | A Torn Drawing (Taskmaster Earring) | An Ornate Bottle (Brain Bite (Evil)) | Anehan's Report (Bard Reports) | Axe's Skeleton Skull (Steel Warrior Initiation) | Azdalin's Scales (Dragon Scales Quest) | Bag of Zombie Flesh (Zombie Flesh Quest) | Behroe's Report (Bard Reports) | Bent Playing Card (Rogue Errands) | Blessing of Nobility (The Fiery Avenger) | Blessing of Sacrifice (The Fiery Avenger) | Blood Ink (Blood Ink) | Book Binder (Geozite Tool Quest) | Bottom Portion (Medallion of the Obulus Quest) | Brain Bite (Brain Bite (Evil); Brain Bite (Good)) | Catfish Croak Sandwich (Catfish Croak Sandwich Quest) | Chalice case - empty (Chalice of Conquest Quest) | Champion's Mancatcher | Crate of Carrots (Reebo's Carrots) | Crate of Fine Carrots (Reebo's Carrots) | Crystallized Shadow Armor | Danak Gran (Rare Coins) | Delius Thyme's Diary Pg. 74-76 (The Vengeful Musicians) | Deputy Tagil's Payment (Deputy Tagil's Debt) | Empty Arena Sack (Steel Warrior Initiation) | Empty Chest (Mammoth Tusks Quest) | Empty Enchanted Jars (Qeynos Badge Quests) | Fading Shadow Weapon | Falchion of the Koada`Vie (The Falchion) | Faydark Ringmail Armor (Goblin Battlemasters) | Fertile Crop (Beguile Plants Quest) | Four Crushed Shields (Warrior Pike Quests) | Four Sarnak Heads (Warrior Pike Quests) | Four Warbeads (Warrior Pike Quests) | Frayed Braided Grass Amulet (Ranger Epic Quest) | Full Arena Sack (Steel Warrior Initiation) | Full Bag of Pearls (Odus Pearls) | Full Footman's Pack (Warrior Pike Quests) | Full Honeycomb Jar (The Cigar) | Grahan's Lion Skin (Steel Warrior Initiation) | Guild Summons (Crusader's Tests) | Gylton's Scales (Dragon Scales Quest) | Ik Gran (Rare Coins) | Jester card (Testament of Vanear Quest) | Joker card (Testament of Vanear Quest) | Jusean's Report Request (Bard Reports) | Kandin's Bag (Wizard Epic Quest) | Kerran Fish Oil (Feskr's Supplies) | Kevlin's Debt (Kevlin Diggs' Debt) | King Naythox card (Telescope Lenses) | Lake Garrison Pack (Warrior Pike Quests) | Leanon's Report (Bard Reports) | Leggings of Midnight Sea (Kobold Shaman Artifacts) | Legionnaire Recommendation (Warrior Pike Quests) | Letter of Recommendation From Axe (Steel Warrior Initiation) | Lhranc's Coin (Shadow Knight Epic Quest) | Linaya's Heart (Unkempt Druids (Quest)) | List of Debtors (Taxes) | Lottery Ticket # 14001 (The Lottery Ticket) | Lottery Ticket # 14350 (The Lottery Ticket) | Lottery Ticket # 15600 (The Lottery Ticket) | Lottery Ticket # 15601 (The Lottery Ticket) | Lottery Ticket # 15602 (The Lottery Ticket) | Lottery Ticket # 16568 (The Lottery Ticket) | Magically Sealed Bag (Wizard Epic Quest) | Mark of Karana | Metal Key (Necromancer Skullcap Quests) | Middle Portion (Medallion of the Obulus Quest) | Mining Cap 628 (Miner's Cap) | Newbie Robe (The Penance) | Note to Camin (Wizard Epic Quest) | Note to Iksar Lord (Geozite Tool Quest) | Note to Lord Hikyg (Geozite Tool Quest) | Note to Lord Vyzer (Geozite Tool Quest) | Note to Lord Zyzz (Geozite Tool Quest) | Ochre Liquid (Marda's Secret Mission) | Patchwork Armor (Cleanse the Ocean; Peacekeeper Staff Quest) | Pawn Scalp (Mooto's Proof) | Piece of Medallion (Niblek's Gems) | Potion of Marr (Sentry Xyrin Quest) | Prepared Regents Box (Necromancer Epic Quest) | Promise Ring of Neh`Ashiir (Shaman Epic Quest) | Purified Crystal Weapons (Spirit Aid) | Purified Spirit Armor (Spirit Aid) | Purified Weapons (Spirit Aid) | Quiver of Kithicor - full (Ivy Etched Armor Quests) | Raw Hide armor (Cheslin's Illusion Cards) | Razortooth (item) (Razortooth) | Redblade's Legacy (Warrior Epic Quest) | Refined Mainsi Herb (Necromancer Epic Quest) | Reward Raw Short Sword (Weapons Delivery) | Royal Crown of Dalnir (Rare Coins) | Runes and Research (Evil Research; Research Aid) | Sack of Turnips (Hungry Deputy) | Satchel of Heretic Heads (Heretic Heads) | Scepter of Emperor Vekin (Necromancer Skullcap Quests) | Scout Cape (Scouts Cape Quest) | Scrrrumptious Fish Meat (Razortooth) | Scrubber Key (The Gnome Take) | Sealed Letter [Note To Jaggedpine - fake] (Gharin's Note (evil)) | Sleepers Key (Essence Lens Quest) | Small Patchwork armor (Aviak Chicks) | Small Pieces of Ore (Supplies for the New Sebilisian Expedition) | Small Wood Carving (Taskmaster Earring) | Soil of Underfoot (Armor of Ro Quests; Chalice of Conquest Quest; ...) | Spare Telescope Lens (Telescope Lenses) | Sparkling Gem (Shaman Epic Quest) | Sparring Armor (Sparring Armor) | Swamp Garrison Pack (Warrior Pike Quests) | Symbol of Testing (Necromancer Epic Quest) | Symbol of the Apprentice (Necromancer Epic Quest) | Symbol of the Serpent (Necromancer Epic Quest) | Temple Summons (Blessed Oil Quest) | Terraz Ton (Rare Coins) | Thin Sliced Froglok Meat (Catfish Croak Sandwich Quest) | Torsis Ton (Rare Coins) | Treant Resin (Peacekeeper Staff Quest) | Twisted Symbol of the Apprentice (Necromancer Epic Quest) | Unfinished Scepter (Necromancer Skullcap Quests) | Upper Portion (Medallion of the Obulus Quest) | Veksar Gran (Rare Coins) | Wanted Poster (Tribunal Initiate) | Woods Garrison Pack (Warrior Pike Quests)
- **generic** (35): a low level spell scroll (The Regurgitonic) | a nice set of gloves (The Package) | a random mage spell (Bozinite Pestle Quest) | a spell scroll (Library Book) | badge (Rogue Errands) | booklet (Shaman Epic Quest) | box (Bug Collection) | card (Library Book) | combined canopic (Necromancer Skullcap Quests) | current Skullcap (Necromancer Skullcap Quests) | dragons letter to wenglawks (Mask of War Quest) | fine steel weapon (Fleshy Orbs) | gauntlets (Dreadscale Armor; Gem Inlaid Gauntlets Quest; ...) | glass canopic (Necromancer Skullcap Quests) | Head (Necromancer Epic Quest) | his head (Talym Shoontar's Head) | insignia rings (Ortallius' Cutthroat Rings) | Journal (Necromancer Epic Quest) | large bronze weapon (Noble Hunters) | letter (Innoruuk Recommendation; Rogue Errands) | magically locked poem (Geozite Tool Quest) | pair of boots (Wolf Hide Armor) | personal sword (Morin's Sword) | pouch of the soil of Underfoot (Soil of Underfoot Quest) | random piece of large tattered or large raw-hide armor (Help Hergor Get Fatter) | satchel (Yuio's Illness) | song sheet (Unkempt Druids (Quest)) | starting No Drop shortsword (Yegek's Test, Part 2) | sword hilt (The Betrayer) | the Dice (Miranda's Dice) | the message (Message Intercept) | this blade (Yegek's Test, Part 2) | tome (A Journal) (Necromancer Skullcap Quests) | wolf skin cloak (Wolf Hide Armor) | your original guild tunic (Greenblood Shadowknight Tunic)
- **spell** (22): Burst of Flame (Froglock Tadpole Fleshies) | Call of Flame (Call of Flame Quest) | Divine Might (The Bones of Darak Lightforge) | Elemental Armor (Robe of the Elements Quest) | Endure Disease (Rabid Grizzlies) | Engulfing Darkness (Mammoth Tusks Quest) | Fingers of Fire (Telescope Lenses) | Fire Bolt (Telescope Lenses) | Gather Shadows (ShadowBound Armor Quests) | Illusion: Iksar (Illusion: Iksar Quest) | Intensify Death (Keeper Rott's Pages) | Jonthan's Whistling Warsong (Monks of The Whistling Fist) | Renew Bones (Renew Bones Quest) | Resurrection (Druid Epic Quest; Ranger Epic Quest) | Selo's Accelerando (Winds of Karana) | Song: Jonthan's Whistling Warsong | Spell: Gather Shadows | Spell: Languid Pace (Testament of Vanear Quest) | Spell: Summon Drink (Sentry Xyrin Quest) | Spell: Summon Orb (Magician Epic Quest) | Spell: True North (Sentry Xyrin Quest) | Spook the Dead (Cromil's Remains)

### Unresolved: NPCs (93)

- **wiki gap** (26): Arlena (Lord Grimlot's Love) | Avatar of Terror (The Summoning of Terror) | Bloodboil | Bloodsabers | Dragons (ToV East) | Dragons (ToV West Wing) | Dragons (ToV West) | Dragons (West Wing) | Firebeetles | Hampton (Brain Bite (Evil); Brain Bite (Good)) | Jail Clerk Meryl (The Lottery Ticket) | Jeb Lumsed (Enchanter Epic Quest) | Mardon (Brain Bite (Evil); Brain Bite (Good)) | Neuven F'Lok (What's going on here) | Rikfeer the Arcane (The Worldly Path) | Ryla (Brain Bite (Evil); Brain Bite (Good)) | Ryx (Necromancer Skullcap Quests) | Sanfyrd Montop (Series C Black Boxes) | Seamus Felligan (Goblin Caster Necklace) | Stanos (Stanos' Head) | Tascar Tissleplay | Teir`Dal Coward (Yegek's Test, Part 2) | Tiki (Feskr's Supplies) | ToV East | Ulthork (Cougarskin Sleeves Quest) | Will O Wisp (Scholar Darnath's Help)
- **generic** (44): a greater spirit (Shaman Epic Quest) | a peasant woman (Paladin Epic Quest) | a strange skeleton (Steel Warrior Initiation) | an undead knight, An undead knight (Mistmoore) | barkeep (Telescope Lenses) | bixies (The Cigar) | dark elf spy (The Broodling) | Dark Elves (Rogue Epic Quest) | Deathfist orcs (Monk Sash Quests) | deathfist orcs | FA | female High Elf Slave (Taskmaster Earring) | Giants | giants (Druid Thurgadin Armor Quests) | Kunark 50+ Mobs | Kunark Goblins (Di'Zok Signet of Service Quest) | Leatherfoot halflings (Halfling Raider Helms) | Legionnaires (Monk Sash Quests) | lettered CWG Model clockworks (Darkforge Armor Quests) | level 1 snakes (Monk Sash Quests) | lizardmen | male high elf slave (Taskmaster Earring) | Master Xydoz and others | Militia guards (Corrupt Guards (Cleric version)) | newbie frogloks | newbie lizards | newbie mobs (Unsar's Glory; Unser's Call) | numerous. | others | partisan | river source (Tunic of Ridossan Quest) | storm giants | strathebone spider | the Orc Prophet (The Falchion) | ToV East Mobs | Unkempt Druids (Chalice of Conquest Quest) | Various cyclopes' | various ice giants (Stein Of Ulissa Quest) | various mermaids (Stein Of Ulissa Quest) | Various Troopers | vengeful spirit (The Visiting Priestess) | warders (pre-awakening) or MotG | Western Wastes Dragons | Willowisp type mobs (Monk Sash Quests)
- **ambiguous** (4): gnolls (Moonstones Quest) | Goblins (Scholar Darnath's Help) | kobolds (Kobold Molars (Evil); Kobold Molars (Good)) | Mammoths (Scholar Darnath's Help)
- **not an NPC** (19): A note | A tattered note | a tattered note | An Enrollment Letter | corrupt guards | Dark Truth Guild Note | Duster Models (Series C Black Boxes) | Fell Blade Guild Note | Harbingers of Fear Guild Note | Koalindl fish (Frostbite's Fish) | Lydl Mastat (Lydl Mastat) | Old Folded Letter | Recruitment Summons | Registration Letter | Stained Letter | Stained Note | Stained Parchment | The Fiery Avenger | User:Jaruden

### Unresolved: Zones (32)

- **ambiguous** (5): Felwithe (Coin of Tash (Tashania); Druid Epic Quest; ...) | Freeport (Brell Serilis Symbol Quests; Death of Lyda Nasin; ...) | Kaladim (Armor of Ro Quests; Fresh Baked Muffins (Kaladim); ...) | Neriak (Beta Neutral; Book of Turmoil Quest; ...) | Qeynos (Aegis of Life Quest; Bard Reports; ...)
- **place** (27): Abbey of Deep Musing (Guild Summons - Abbey of Deep Musing Cleric; Guild Summons - Abbey of Deep Musing Rogue) | Antonica (The Mighty Snowfang Hero) | Cabilis (Enchanter Epic Quest; Sparring Armor; ...) | Cauldron of Hate (Guild Summons - Cauldron of Hate) | Commonlands (Weapons Delivery) | Droga Jail (Crusader's Tests) | Droga Jail area (Monk Shackle Quests) | EC tunnel (Scholar Darnath's Help) | Erollisi Isle (Bracers of Erollisi Quest) | EW (Scholar Darnath's Help) | Faydark (Weeping Wand Quest) | Fear (Wizard Epic Quest) | Fironia Vie (Guard of Ik Quest) | Fool's Gold (Reebo's Carrots) | Fortress Talishan (Curscale Shield; Geozite Tool Quest) | Isle of the Seafoam Cyclops (Bracers of Erollisi Quest) | Karnors's Castle (Wizard Epic Quest) | Kelethin (Eye of Stormhammer; Orc Hatchets; ...) | Komarr's Caves (Crude Stein Quest) | Mines of Malfunction (Red V Clockwork) | Mount Rathe (Weeping Wand Quest) | Nektulous Forest (Paladin Epic Quest) | Neriak 3rd Gate (Coin of Tash (Tashania); Tayla Ironforge) | Plains of Karana (Renew Bones Quest) | Temple of Thunder (Holy Armor Scroll) | Tower of Death (Necromancer Skullcap Quests) | Warsilik Woods (Regal Band of Bathezid Quest)

### Unresolved: Factions (8)

- **wiki gap** (6): Coalition of Underground Tradefolk (Rain Caller Quest) | Di`Zok (Regal Band of Bathezid Quest) | Mayong Mistmoore (Faction) (Bard Reports; Fabian's Strings; ...) | Nerius Trade Association (Alchemical Solution; Call for Aid; ...) | Qeynos Citizens (Tesch Val Scrolls) | Zlandicar (Faction) (Key to Jaled Dar's Lair (Zlandicar))
- **not a faction** (2): Camlend Serbold (Aegis of Life Quest) | Leraena Shelyrak (Catman Alliance)

### Faction names against the game's own list (2026-12-03)

The 303 distinct faction names on quest steps, against the committed faction dump fixture
(`tests/fixtures/Drywrought_oggok-WAR-Factions.txt`, 185 names) by `factionSquash`: 104 miss. Aliased
(`src/shared/quests/questFactionNames.ts`), each by a committed source:

- the `(Faction)` suffix: Mayong Mistmoore (Faction), King Ak'Anon (Faction), Najena (Faction);
- a wiki redirect to the dump's name: Coalition of TradeFolk III / Coalition of Tradefolk Ill (and
  Coalition of Trade Folk Ill) -> Coalition of Tradefolk Underground; Hall of the Ebon Mask -> Ebon Mask;
  QRG Protected Animals -> Surefall Protected Animals; Residents of Karanas -> Karana Residents; Qeynos
  Citizen / QeynosCitizen -> Qeynos Citizens;
- the wiki's faction page: Temple Of Sol Ro -> Temple of Solusek Ro (page 37958 raises only Temple of
  Solusek Ro's zone and mobs).

Left as written, no committed source proves them: Cazic Thule (its redirect goes to the zone; the dump
has no such faction), True Spirit / Truespirit / TrueSpirit, Inhabitants of Firiona Vie (redirects to
Firiona Vie (Faction), not in the dump), Pirates of Gunthak, Crusaders of Greenmist, Oracle of Marud,
Brood of Di'Zok (Kunark: the dump has none), Pixie, Goblin (a near name only), and the rest of the 104:
factions of eras the game has not opened.
