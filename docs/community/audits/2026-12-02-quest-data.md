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

### questDetails.json (913 records, 1,314,474 bytes)

| Field | Quests | Notes |
| --- | --- | --- |
| `pageRev` | 913 | from `cache/quests/index.json` |
| `sayLines` | 773 | 3,813 lines, 3,499 with a speaker, 3,459 with a reply (cut to 140 characters) |
| `keywords` | 553 | 1,943 keywords |
| `steps`, from a checklist | 165 | 2,327 steps |
| `steps`, from the walkthrough | 258 | 350 steps: 274 hand-ins, 27 kills, 24 items to get, 13 loots, 8 combines, 4 purchases |
| no steps | 490 | 208 with `handIns`, 282 with neither (133 of those have no required item at all) |
| `handIns` | 550 | 435 entries carry a count; on 100 checklist pages, 242 walkthrough-step pages, 208 others |
| `mentioned` | 23 | only recipe ingredients of a named item (see below) |
| `checklist` | 165 | the page's lines as [depth, text], long lines cut at 260 characters |
| `factionGates` | 65 | |
| `giverLoc` | 57 | 6 from the header cell, the rest from the `/loc` line above the greeting or the giver's own sentence |
| `prereqQuests` | 19 | 8 from checklist lines, 11 from a sentence (`After completing [[X]]`, `previous quest, [[X]]`) |
| `epic`, `unsolved` | 18, 14 | |

Checklist steps by kind: get 1,221, give 385, other (no rule reads the line) 319, kill 197, talk
79, craft 49, travel 33, loot 22, faction 15, buy 7.

- Of 385 hand-in steps: 372 name the NPC, 311 name at least one item, 222 name what comes back.
- Of 197 kills: 190 name the mob, 150 name the loot.
- 776 steps name an NPC, 583 a zone (558 resolve in `zones.ts`), 59 a position, 1,869 a part, 30 are
  optional.
- Short names resolved from the lines above ("Juice", "both Tokens", "to Merko") are taken only
  when one item or NPC fits; otherwise the step keeps its text and names nothing.

### questItems.json (3,774 items, 933,625 bytes)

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

### questNpcs.json (2,122 names, 310,391 bytes)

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

Each round's faults were fixed before the next; the last round's one fault is fixed too.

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
| Item titles | re-list the four item categories into `item-titles.json` (DATA_REFRESH "Known gap"); `requiredItems` gains items whose pages moved or are new | about 25 |
| NPCs with no page | title lookup of the 62 names (some are spelled differently on the wiki) | 2 |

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
