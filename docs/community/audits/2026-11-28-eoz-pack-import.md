# The Eye of Zomm data pack against our data, before importing it (2026-11-28)

The owner's ruling of 2026-11-28, which replaces "never import the pack's fields" (DATA_REFRESH.md):

> "pull in all data, it's the official wiki tool and cache, but the thing to be careful on. It has a
> date it was created and stored. We need to make sure we don't REVERT changes to that EOZ cache, if
> we do a delta scrape, the delta scrape should be applied AFTER the eye of zom stuff in case he
> doesn't have those changes yet right? And yes, if we can parse the data better our rules win. Just
> be careful we don't get WORSE data. So do some analysis on page update date vs his cached data in
> the tool before we go 100% with it."

Offline, zero wiki requests. Inputs: the cached pack
(`scripts/sources/cache/eoz/eqlwiki-eye-of-zomm-data.json.gz`, schemaVersion 3, built
2026-11-28T14:32:45Z, version `wiki-20261128T143245Z`), the trunk's data after that day's delta
(items.json and mobs.json stamped 2026-11-29T03:32:09Z, after the pack), the item and mob caches
with their revision indexes, and the cached wikitext for the spot checks. The one-off measuring
script was not committed (339 lint findings on `any` reads of the raw pack); the import's own
report (`scripts/eoz-import.mts`) repeats the revision counts on every run.

## What the pack holds

| Part | Rows | Notes |
| --- | --- | --- |
| `npcs` | 9,773 rows on 8,158 pages | one row per zone the page is listed in (1,345 pages have several); per row: name, zone, levelMin/Max, race, class, era, revisionId, raidInstance, instanceType, description (9,496), aliases (1,872), loc (7,727), categoryZones (9,690), instanceSources (117) |
| `items` | 11,445 pages | classes, slots, stats, displayLines, details, dropSources (with lootSources per field and section), lootSourceNpcs/Count, notes (4,533), iconId, revisionId |
| `lootSets` | 279 | 274 complete; 2,436 items, every one in items.json |
| `zones` | 137 | name, wikiTitle, aliases (126 have some) |
| also | | `lootSourceCounts` (11,579), `wikiRelationshipCoverage` (19,746), `icons` (786), `wikiEntities` (26,755 titles) |

Coverage against ours: 6 mobs.json pages are not in the pack; 32 pack item pages are not in
items.json (listed by our scrape, dropped by its filters), 328 items.json pages are not in the pack.

## 1. Revisions, page by page

Our side is the revision our caches' indexes record (`cache/items/index.json`,
`cache/mobs/index.json`): every delta records each page it reads or proves current.

| Family | pack newer | same | pack OLDER | ours unrecorded |
| --- | --- | --- | --- | --- |
| NPC pages (8,158) | 0 | 303 | **1** | 7,854 |
| Item pages (11,445) | 0 | 88 | **13** | 11,344 (194 of them pages a delta added) |

- **Pack older: the pages where taking the pack would revert a newer edit.** All 14 were read by the
  2026-11-28 delta at 03:31Z, after the pack was built at 14:32Z the day before:
  - NPC: Mojo the Tainted (pack rev 200899, ours 201707).
  - Items: Kilva's Blistering Flesh (195698 / 201695), Kilva's Skin of Flame (195699 / 201694),
    Ro's Breath (196657 / 201696), and the ten Mote of ... Potential pages (Infinitesimal, Minor,
    Lesser, Potential, Major, Greater, Grand, Superior, Ascendant, Infinite: pack revs 181036 to
    181100, ours 201697 to 201706).
- **Unrecorded means unedited since the baseline.** An unrecorded page that a delta never read was
  not edited after the index began. Check: of the 19,198 unrecorded pages listed in
  `item-pages.json` or `mob-pages.json`, **0** have a pack revision at or above the lowest revision
  the indexes hold (items 199096, NPCs 199065). So they hold the pack's revision, and the pack may
  fill them.
- **A gap the analysis found:** the item index recorded only pages in `item-pages.json`. A page the
  delta added sits in `batch-delta.json` and was never recorded, however often it was read again
  (194 pages, e.g. Ak`Anon's Portrait, pack rev 201421). Fixed on this branch:
  `deltaSkip.listedPages` counts them, so the next delta records them, and eoz-compare lists them.
  Until each is read again its revision is unknown: the import takes the pack for such a page only
  when our data is stamped before the pack was built. Today none of the imported fields are item
  fields, so nothing was skipped for it.

## 2. Same revision, field by field

Every page at the same revision (recorded same, or unrecorded as above). Categories: ours better,
pack better, formatting only, genuinely ambiguous. Spot checks are against the cached wikitext.

| Field | same | ours better | pack better | formatting | ambiguous |
| --- | --- | --- | --- | --- | --- |
| NPC level | 8,022 | 1 | 0 | 127 | 7 |
| NPC zone (per-row zones) | 5,799 | 16 | 1,216 | 777 | 349 |
| NPC race (ours: mobRaces.json) | 8,139 | 2 | 0 | 16 | 0 |
| NPC loc | 7,086 | 1,009 | 39 | 0 | 23 |
| NPC era | 5,446 | 0 | (2,310) | 0 | 401 |
| NPC name | 5,422 | (2,398) | 0 | 0 | 337 |
| Item classes | 11,398 | 0 | 0 | 0 | 2 |
| Item slots | 11,272 | 0 | 0 | 112 | 16 |
| Item stats (AC, DMG, delay, attributes, saves, WT, range) | 11,189 | 3 | (168) | 0 | 40 |
| Item drops (the item page's `dropsfrom`) | 10,733 | 228 | (341) | 0 | 98 |
| Item icon | 11,399 | 0 | 1 | 0 | 0 |
| Item era | 7,613 | 0 | (3,204) | 0 | 583 |

What the spot checks decided (bracketed counts are the raw script's, overturned below):

- **Level: ours.** Ours is the page's text (`38~42`, `13 (Human) / 14 (Gnome)`); the pack's numbers
  are the same in 8,149 of 8,157. The 7 ambiguous are pack misreads: Guard Gehnus
  `45[https://web.archive.org/web/20010423...]` reads as 45-80 (digits from the URL); Renux
  Herkanor `43, Triggered lvl 51` as 43-80. Sugal the Fist: pack 0-0, page 70.
- **Zone: ours, plus one pack-only extra.** The 1,216 "pack better" are pages whose pack rows add
  zones from the page's categories (the pack's own `categoryZones`): our `|zone` is the page's
  claim, verbatim. Formatting is spelling (`Burning Woods` / `Burning Wood`, `Estate of Unrest` /
  `The Estate of Unrest`); ambiguous is ours being more exact (`South Felwithe` / `Felwithe`) or
  prose (`West Freeport OR East Freeport`). The categories are taken separately (section 3).
- **Race: ours** (`mobRaces.json`, the same field): the 16 are the pack leaving `''Undead''`
  italics on; ours better on 2 where the pack has none.
- **Loc: ours.** 1,009 pages state several spawn points; the pack keeps one. The 39 "pack better"
  are pack misreads: Kelorek`Dar `7 day respawn(+/- 8 hours)` read as (7, 8); A plague shark
  `100% @ (-2400, +800 <-> ...)` as (100, -2400, 800); Granin O'Gill `460, -5415 (100%)` as a third
  coordinate 100; A wooly mammoth's range `from 2470, -3041 to 1515-6023` as (2470, -3041, 1515).
  The 23 ambiguous are the same `60% @` misread (A coerced crusader (20, 259, -905)).
- **Era: ours.** Ours is the page's banner verbatim; the pack writes `Classic` where the page has
  no banner (2,310 NPCs, 3,204 items): the pack's `currentEra` default, not a claim. The ambiguous
  are vocabularies (`EpicQuests`, `Chardok Revamp`, `Temple` against Kunark / Classic); the era
  rules live in one place (`shared/planner/era.ts`) and read the banner.
- **Name: ours.** Ours is the page's `|name`, the in-game spelling with the lowercase article the
  log prints (`a cracked skeleton`); the pack capitalises it (`A Cracked Skeleton`). The 337 are the
  pack using the title (`A clockwork merchant (GS-1)`) where the page names `a clockwork merchant`.
- **Classes, slots: ours.** 2 class rows are a wiki typo (`RND`) and a level note
  (`CLR (35) PAL (48)`); slots are case and plural (`Fingers` / `FINGER`, `Range Ammo` /
  `RANGE / AMMO`) and wiki typos ours keeps for the census (`SECONDAY`, `Type: Shield`).
- **Stats: ours.** The 168 "pack better" are WT on containers: ours keeps
  `1.5 Weight Reduction: 0%` in the weight text (181 records), the pack keeps 1.5; formatting.
  Range: ours `50 / 75 / 100`, the pack the first number. `SV VOID` (the page) the pack calls
  `SV_CORRUPTION`. Ours better on 3 (Keg Mallet DMG 9, two saves the pack dropped).
- **Drops: ours.** The 341 "pack better" are the pack taking unlinked bullet text as a dropper:
  `gorillas` (A Library Card), `Dropped twice 2015/07/04: Called "A Scarlet Stone" ...`, `this item
  is harvested from the ground at Greybloom Farms`, `ground spawn inside one of the huts`. Ours
  reads linked droppers; 228 pages where ours has more. Ambiguous: link target against the text
  shown (`Tunare (God)` / `Tunare`).
- **Icon: pack, one page, a wiki typo.** Wurm Egg's page says `lucy_img_ID = 969a`; ours reads
  none, the pack 969. Not imported: fixed on the wiki instead (owner: https://eqlwiki.com/Wurm_Egg,
  `|lucy_img_ID = 969a` to `|lucy_img_ID = 969`); the next delta reads it.

## 3. Fields only the pack has

| Field | Coverage | Quality | Taken? |
| --- | --- | --- | --- |
| NPC `class` | 7,897 rows state one; 262 no claim (`""` 118, `?` 65, `''Need Info''` 28, `Unknown` 25, `??` 12, `Various` 8, `???` 2, others 4) | identical to our cached page's `|class` (markup off) on 7,894 of 7,896; 2 differ only in `<br>` handling. Raw values carry wiki italics (`''Merchant''` 81) | **yes**, markup off, no-claim values dropped: 7,896 mobs; 94 distinct values, the wiki's own (`GM Warrior` 57, `Banker` 38, `Shadowknight` 27 beside `Shadow Knight` 172) |
| NPC `raidInstance` / `instanceType` / `instanceSources` | 117 rows on 117 pages | two sources: the NPC's page in Raid Encounters (75 rows) and a zone page's "Raid Instance" section (52 rows, e.g. Nagafen's Lair rev 179111 for the Sol B giants, which also have a normal row) | **yes**, as `raidZones` (the zones of the raid rows); a zone-page row is checked against that zone page's revision |
| NPC `categoryZones` | 9,690 rows | the wiki's category list, template-added categories included (our cache has only the categories the text writes); 565 pages name a zone our `zones` lacks, 477 of them spelling only (`Greater Faydark / Kelethin`, `Kael Drakkal`) | **yes**, `categoryZones`, only on the 88 pages where it adds a real zone (22 of the 26 `Various` pages: A Brown Bear gets its five zones) |
| NPC `description` | 9,496 rows, 881 KB | 584 cut at 500 characters (`...`); our cache holds the full text of every one | no: +0.9 MB to a file bundled into main; our cache can give the full text when a screen wants it |
| NPC `aliases` | 1,872 rows | after folding backticks and case, 3 pages gain a name ours lacks (Megan O`Reilly: `Megan`; The ghoul arch magi: `Arch magi`, `Ghoul magi`; Cazic-Thule (God): `CT`) | no: our `name` and `otherNames` (redirects) cover the rest |
| `lootSets` | 279 sets, 2,436 items | 274 complete; the 5 incomplete (Rusty, Fine Steel, Bronze Weapons, Research, Decayed Armor) carry `possibleItems` read off the page's pattern; every item is in items.json; 383 mob `drops` entries are set names (`Bronze Weapons`, `Rusty Weapons`, `Classic Raid Tier Treasures`) that resolve to no item today | **yes**, new file `lootSets.json` |
| Item `notes` | 4,533 | raw wikitext (`{{Item Lore|Droga Pens Primary}}`); ours parses the same field into `summary` (3,205 both, 924 the pack raw where ours cleaned); the 388 pack-only are `{{Item Lore Missing}}` templates, 0 prose | no: ours better |
| Item `dropSources` instance sections | 61k source rows | the item pages' `dropsfrom` sections are all `Normal Instance` (21,612); no `Raid Instance` section exists; `instanceType: raid` on a source is the NPC's own flag | no: derivable from the mob's `raidZones` |
| Item `lootSourceNpcs` / `lootSourceCount` | 11,445 | against our own union (the item's `dropsFrom` and every mob listing it): same 10,359, pack more 561 (link targets like `A Shark (Qeynos Aqueducts)`), ours more 480 | no: derivable, and neither side is plainly better |
| Item `details` | 11,445 | the effect line, which ours parses into `effects` | no |
| `zones` aliases | 137 zones | mostly map short names our `zones.ts` already has; 12 not in it (`sky`, `kerra`, `northro`, `marr`, `Sol A`, `Sol B`, `newsebilis` ...) | no: `zones.ts` is hand-authored with map-file provenance; the 12 are a list for a hand review |

## 4. The rules this supports (built on branch `eoz-import`)

- Revisions: a pack value is taken for a page only when the pack's revision is at least ours;
  unrecorded listed pages count as the pack's revision (section 1); a delta-added page with no
  recorded revision only when our data is stamped before the pack.
- Precedence: every field both sides state stays ours (section 2). Only `class`, `raidZones`,
  `categoryZones` (on mob records, last) and the loot sets are added.
- Order: wiki-delta.sh imports before the delta, the delta lands newer edits on top (a re-read page's
  record is replaced, pack fields and all), and the import runs again after it (idempotent), so a
  page the delta read at the pack's own revision keeps them.

The run on 2026-11-28 (pack `wiki-20261128T143245Z`, our data stamped after it):

- `class` +7,896, `raidZones` +117, `categoryZones` +88, 279 loot sets. Skipped as newer in our
  cache: Mojo the Tainted. data-diff: mobs.json 8,164 records, 7,898 changed, 0 added or removed.
- Bytes: mobs.json 5,701,226 to 5,926,321 normalized (+225,095, +3.9%; minified +155,297, gzip
  +18,532; parse 17.6 ms on the ledger box). lootSets.json 77,542 bytes, under the 100 KB ledger
  floor, and imported by nothing yet, so no bundle cost today (minified 75,847, gzip 14,383).

## Where the new data would help (no UI wired)

- Con card: the NPC's class (`class`), beside level and race; GM trainers and bankers by name.
- Zone & loot overlay: a raid section from `raidZones`, and every mob of a `Various` page in the zones
  its categories name (`categoryZones`).
- Zone & loot overlay and the con card's drops: a drop entry that names a loot set
  (`Bronze Weapons`, 383 such entries) expands to the set's pieces (`lootSets.json`).
- Item cards: "part of the Armor of Stability set" from `lootSets.json`. Item notes stay our `summary`.
