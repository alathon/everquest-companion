# New tabs cross-links audit (2026-12-03)

Owner, 2026-12-03: "kick off an agent to make sure we integrated and cross linked things between these
new pages correctly". The new pages are the two (beta) tabs, Quests (`features/quests/`) and Collections
(`features/collections/`). Branch `crosslinks-audit`. Requirement rows: `requirements/quests.md`,
`requirements/collections.md`.

How it was checked: every click handler followed to its end in the code; the doors and their Back driven
in the e2e app by `tests/e2e/quests-crosslinks.e2e.mts` (21 checks, green). "e2e" below means that spec
drove it; "code" means read only.

Verdicts: **works**, **fixed** (commit on this branch), **missing**, **wrong**, **n/a** (nothing to link).
Size of a fix: S (an hour or less), M (half a day), L (more).

## How the app links (what "the usual way" means)

- Item name: `KnownItemTooltip` on hover; a click opens the Loot drill-down (`routing.openLoot`).
- Mob: `routing.openMob` (Mobs tab, anchored: the page shows Back). Zone: `openMapZone` (other tabs,
  no Back) or `openMapZoneBack` (Quests, with Back). A spot: `openMapAt` (rings a mob's pin).
- Faction: `FactionLink` (`lib/factionLink.tsx`). Spell: `lib/spellLink.tsx`. Recipe: `lib/tradeskillLink.tsx`.
  Quest page: `useQuestPageLink` (`lib/questPageLink.tsx`). All four are contexts from `lib/appLinks.tsx`.
- Back: `appRouting.ts` parks the view a link left; the receiver draws "Back to <tab>"; `lib/navReturn.ts`
  lets a view reopen its drill. The Quests tab keeps its own trail, page state and scroll for the session
  (`useQuestTabState.ts`).

## A. Out of the new pages

| # | From | To | The player clicks | Verdict | Fix, size |
| --- | --- | --- | --- | --- | --- |
| A1 | Quests: item names (graph node, list row, Items needed, rewards, panels) | item card | hover | works (click-through card, as the Sky tab and the Loot ledger) | |
| A2 | Quests: item name | side panel, then Loot | click, then "Full item card", then Open in Loot | works (the side panel first is the tab's design) | |
| A3 | Quests: NPC name | Mobs | click, then the panel's "Open in Mobs" | works (e2e, with Back) | |
| A4 | Quests: zone name; Start card "Map" | Maps | panel's "Open in Maps"; "Map" | works (e2e, with Back) | |
| A5 | Quests: "loc x, y" (Start card, NPC panel, step panel, item sources) | Maps at that spot | nothing: text | missing | Give `QuestLinks` an `onOpenMapAt` (routing.openMapAt) and make the NPC panel's "Show on map" ring the NPC's pin where `mapFocus.pinTarget` finds it. S to M; `QuestSidePanel.tsx` is held by another lane |
| A6 | Quests page: Factions card, receipt names and Needs lines | Factions | the faction name | fixed (99e8dbd78; e2e, with Back) | |
| A7 | Quests step panel: "Faction gate", and gate rows under Hand over / First | Factions | the faction name | fixed (99e8dbd78) | |
| A8 | Quests NPC panel: "Factions" row | Factions | nothing: plain text | missing | One `QuestFactionName` per name (the component this branch added). S; `QuestSidePanel.tsx` is held |
| A9 | Quests: "Factions in this quest / plan" under the legend | ignore toggle; "All ignored factions" opens Factions | the name; the link | works (the name is the ignore toggle by design, plan D32) | |
| A10 | Quests: spells | Spells | n/a: the quest data names no spell outside item names (a scroll is an item, with the item card) | n/a | |
| A11 | Quests item panel: "Crafted" line (tradeskill, container, trivial) | Tradeskills | nothing: text | missing | Another lane is adding it now; not touched here |
| A12 | Quests page: "Wiki page ↗", foot "View on wiki" | eqlwiki in the browser | the link | works (main's open handler allows eqlwiki) | |
| A13 | Quests and Plane of Sky | each other | nothing either way | missing | The class Sky tests are not in the quest catalog (only "Plane of Sky Keys" is), so the tabs track different quests; held counts agree (Quests reads the Sky tab's count). A line on a Sky-item quest page opening the Sky tab (`routing.openQuest`). S; see the owner question |
| A14 | Collections: an item (case cell, compact cell, simple list) | item card | hover | works | |
| A15 | Collections: an item | Loot drill-down | click: nothing | missing | Pass `routing.openLoot` to `CollectionsTab` and make a cell's click open it. S; needs `App.tsx`, held by another lane |
| A16 | Collections: chapter reward "Collections: <chapter>" | Achievements | nothing: text | missing | No door into the Achievements tab exists yet: a focus slot like `openFactions`. M |
| A17 | Collections: a piece that is an epic reward | Quests | nothing (the item card names the quest, but a click-through card takes no click) | missing | A quiet "Epic reward: <quest>" line on the piece, through `useQuestPageLink`. S to M |

## B. Into the new pages

| # | From | To | The player clicks | Verdict | Fix, size |
| --- | --- | --- | --- | --- | --- |
| B1 | Loot drill-down: "Used in quests" chip, catalog quest | Quests | the chip | works | |
| B2 | Loot drill-down: a chip from the item's own wiki page whose page the catalog holds | Quests | the chip opens the wiki instead | missing | Mark such uses in main the way `markCatalogQuests` marks mob quests (this branch), then link them. S |
| B3 | Item card "Used in quests" (interactive cards: Mobs drops, Overview cards, Character, Factions items, Sky item card, Unlocks) | Quests | the quest name; ↗ keeps the wiki | fixed (1e4acf031; e2e from a Mobs drop) | A click-through card (22 places) takes no click by design (JOS-181) |
| B4 | Mobs page: "Quests that name it" | Quests | the chip | fixed (1e4acf031; e2e, with Back to Mobs) | A quest only the mob's wiki page links, and the catalog lacks, keeps the wiki |
| B5 | Mob hover card: "Named by quests" | Quests | the name opens the wiki; most hosts make the card take no click | missing | Same as B4 where the card is interactive (the respawn edit dialog). S, low value |
| B6 | Factions: a faction's quest rows | Quests | the quest name; ↗ keeps the wiki | works | |
| B7 | Tradeskills > Faction route: "Quest: <name>" | Quests | the name; ↗ keeps the wiki | fixed (1e4acf031; code, not driven in e2e) | |
| B8 | Unlocks: a task's quest chips | Quests | the chip opens the giver's Mobs page | missing | The name opens the quest, the giver stays in the hover. S; it changes a click the tab chose, so ask first |
| B9 | Wiki Gaps: a quest row whose quest has a catalog page | Quests | nothing | missing | An "Open in Quests" button beside Edit page. S |
| B10 | Recommended (gear area): "quest: <name>" witness | Quests | nothing: text | missing | Carry the page on `QuestSource`, then link it. S to M |
| B11 | Maps, Overview, Gear, Wish list, Best in slot, Achievements, Leveling, Timers, Character | Quests | n/a: they draw no quest name (Bazaar's Quest box is a filter) | n/a | |
| B12 | Quest overlay rows | Quests | a click only folds the row | missing | Add `quests` with a page to the overlay focus allowlist and App's deep link. M; overlay files and `App.tsx` are held |
| B13 | Search or command palette | tabs | n/a: the app has none; Preferences > Left menu lists both tabs (built from `NAV_TABS`) | works | |
| B14 | Any tab | Collections | nothing links in | missing | An `openCollections(item)` slot and a cached catalogue so the item card can mark a piece. L (the catalogue is read from the client's files at run time) |
| B15 | Mobs item dialog: a Plane of Sky chip | Plane of Sky | nothing (no `onOpenQuest` passed) | missing | Pre-existing, Sky only: pass the opener down. S |

## C. Back

| # | Trip | Verdict | Note |
| --- | --- | --- | --- |
| C1 | Quests -> Factions (a faction) -> Back | works (e2e) | same quest page |
| C2 | Quests -> Maps (Start card Map) -> Back | works (e2e) | same quest page |
| C3 | Quests -> Mobs (NPC panel) -> Back | works (e2e) | same quest page; scroll and page state from the session (code) |
| C4 | Quests side panel across that round trip | missing | The panel comes back closed; Loot reopens its drill (`parkReturn`). Keep the panel target in the session and reopen it on a Back arrival. S (QuestsView / useQuestTabState) |
| C5 | Mobs page -> Quests (quest chip) -> Back to Mobs | works (e2e) | same mob page |
| C6 | Factions -> Quests (quest row) -> Back to Factions | works (code) | same machinery as C5 |
| C7 | Loot drill-down -> Quests -> Back to Loot | works (code) | Loot reopens its drill |
| C8 | Quests in-tab Back / Forward (Alt+Left / Right, mouse back) | works | quests e2e |

## D. Between the two new pages

| # | Check | Verdict | Note |
| --- | --- | --- | --- |
| D1 | An item both a quest item and a collection piece | missing | Measured on the client's files (2026-11-30) against the quest catalog: 18 of 340 pieces, all epic items (17 epic rewards; Cloak of Spiroc Feathers is needed by the Necromancer epic; Fiery Defender is also needed by The Fiery Avenger). Neither tab says so. A17 is one way; the reverse is a "Collections piece" tag in the Quests item panel. M (the catalogue is read at run time) |
| D2 | Anything one says that the other contradicts | works | None found. Quests hides epics until Kunark (2026-12-08); Collections shows the Kunark book now: both by design. Held: Collections joins by item id (a `+N` copy counts), Quests by name: a `+N` epic could read differently. Not measured (no `+N` epic in the fixtures) |

## E. Plumbing every tab has

| # | Check | Verdict | Note |
| --- | --- | --- | --- |
| E1 | Sidebar row, group, icon, (beta) mark | works | `NavDrawer.tsx`, `appViews.ts BETA_VIEWS` |
| E2 | Hide eye, Show hidden, collapsed rail | works | built from `NAV_TABS`; `tests/navRail.test.mts` |
| E3 | Preferences > Appearance > Left menu row | works | `NavMenuSetting.tsx` from `NAV_TABS` |
| E4 | A Preferences section | works | Neither has one; Factions, Tradeskills and Plane of Sky have none either |
| E5 | Overlays menu, Overlays page, Preferences > Overlays | works | the Quests overlay is in all three; Collections has no overlay |
| E6 | Per-character switching | works | both keyed by `viewKey`; Quests progress per character + server; Collections reads the played character's dump |
| E7 | What's new | missing | No entry for either tab: notes are written from the release commit (`RELEASING.md`). Tonight's release commit should name both. S |
| E8 | Text size | works | the setting is a whole-window zoom, so fixed px sizes scale too |
| E9 | e2e with a console-error check | fixed (a34089fc3) for the Quests tab's trips; collections-tab and quest-overlay already check | No spec opens every tab and checks for console errors. M |
| E10 | Docs | fixed (requirements/README rows were stale) | INDEX rows and BRANCH_NOTES sections exist for both |
| E11 | Unit test that the view lists agree | missing | Types and the rail test cover today's tabs. S, low value |

## Counts

53 rows checked: 25 work (A1-A4, A9, A12, A14, B1, B6, B13, C1-C3, C5-C8, D2, E1-E6, E8), 7 fixed
here (A6, A7, B3, B4, B7, E9, E10), 19 missing (A5, A8, A11, A13, A15-A17, B2, B5, B8-B10, B12, B14,
B15, C4, D1, E7, E11; A11 is being built by another lane), 2 n/a (A10, B11). None wrong.

## Left, ranked by how much a player feels it

1. E7 What's new names neither tab (tonight's release commit).
2. A15 a Collections item click opens nothing (`App.tsx`, held).
3. C4 the Quests side panel closes across a trip to Mobs or Maps.
4. A8 NPC panel factions are plain text (`QuestSidePanel.tsx`, held).
5. A5 a /loc is text; the NPC panel's "Show on map" opens the zone, not the spot.
6. D1 / A17 epic pieces: neither tab says the other has them.
7. B8 Unlocks task chips open the giver, not the quest (ask first).
8. B9, B10, B2 Wiki Gaps, Recommended, wiki-sourced Loot chips: no door into Quests.
9. A13 Quests and Plane of Sky never point at each other (owner question).
10. B12 quest overlay rows cannot open the Quests tab (held files).
11. A16, B14 no doors into Achievements or Collections.
12. B5, B15, E11 small or pre-existing.
