# Overview widgets: a personal dashboard built from every tab

Status: Phase 1 BUILT 2026-11-28 (branch `overview-widgets`): every card a widget, the Customize
checklist, and the first batch (quick wins 1, 2, 5, 9). The 4-column grid with card widths and
drag and drop BUILT 2026-11-28 (branch `overview-grid`). Both are merged into `main_community`, and so are `overview-phase2` and `overview-batch2` below (merged 2026-11-28). Phase 2's
first batch BUILT 2026-11-28 (branch `overview-phase2`, built, not seen on screen): widgets added any number of
times, each with its own saved settings (Bazaar search, Respawn timers, Loot search). The second batch BUILT
2026-11-28 (branch `overview-batch2`, built, not seen on screen): Pin to Overview on the Loot and Timers tabs, a
Factions widget type, and kills and fragments per hour on the Stat line. The other quick wins are not built.
Owner ask, 2026-11-27:

> "i think we need the overview section to get some love. we haven't really added anything we've
> built since the original author. Perhaps we need overview to contain "widgets" from each of the
> tabs/sections and they can checkmark/chose which sections go on their personal overlay? and with
> what settings on their filters (like bazaar they could put a specific item or search with
> specific settings?) for now, just document it, and, identify the quick wins to put on the
> overview that don't require the extra filters saving functionality"

## Where Overview stands

The page is still the original author's design (`docs/plans/overview-tab.md`, built
2026-08): a zone strip, then a NOW row (Damage, Leveling, Target), the DPS curve, then two feeds
(Recent drops, Recent kills). `src/renderer/src/features/overview/OverviewView.tsx` is already a
composition: each card owns its own hook and asks for its own data, so "a future card is one file
plus one grid cell" (the file's own header). Nothing the fork built since (buffs timers, respawn
timers, healing meter, motes, AA pace, wiki gaps, Plane of Sky, factions, tradeskills, wish list,
alerts feed) has a card there.

## The idea, in two phases

**Phase 1: cards the player can show or hide.** A fixed set of cards, each one a small read of a
tab, and a "Customize" checklist on Overview that turns each card on or off and orders them.
That is one stored list of card ids. No per-card settings. This is what the quick wins below need.

**Phase 2: widgets with their own settings.** A card can carry the settings of the tab it came
from, frozen at the moment the player pinned it: Bazaar with a saved search ("Fine Steel Rapier,
under 500pp"), Loot filtered to one zone, Factions narrowed to the ones being worked, Timers for a
chosen list of mobs. This needs:
- a saved-filter format per tab: today each tab keeps its filters in its own storage hook, with
  different shapes (the 2026-11-27 sort-store merge found the same for sort state);
- "Pin to Overview" on each tab, which snapshots the tab's current filters into a widget;
- a widget renderer per tab that takes those filters as props instead of reading the tab's live
  state;
- per-character or machine-wide storage (decide once; the class filter went per character).

Phase 2 is a project of its own. Phase 1 stands alone and is useful without it.

## Quick wins (Phase 1, no saved filters)

Effort: **S** = the data hook already feeds a compact surface (mostly an overlay) and the card is
a new view over it; **M** = the data exists but needs a small new selector or join.

| # | Card | What it shows | Data it reuses | Effort |
|---|---|---|---|---|
| 1 | Buffs running out | The 3 to 5 buffs ending soonest, with time left | the Buffs overlay's hooks (`overlay/BuffsOverlay.tsx`: `useBuffAllow`, timer dismissals, `buffTimerBars`) | S |
| 2 | Respawns here | Mobs in this zone that are UP or due soon (the Timers tab's words) | `overlay/RespawnOverlay.tsx` (`useFolds`, `respawnOverlayRows`), the respawn clock labels | S |
| 3 | Healing | Heal meter beside Damage, for a healer | `overlay/HealMeter.tsx` (`useOverlayCombat`, `useGlobalFight`) | S |
| 4 | Recent events | The last few alerts and log events | `overlay/EventLogOverlay.tsx` (`useEventFeed`) | S |
| 5 | Motes | Motes this session and per hour, by tier, and in this zone | the zone history extras the Leveling and Maps tables already read (`ZoneExtra.motes`, mote rows in Loot) | S |
| 6 | AA | Points banked, AA per hour, the next AA on the plan | Leveling's AA pace (`aaRateText`) and the AA tab's plan | S |
| 7 | Wiki gaps here | Gaps in the current zone the player can fill | `overlay/GapsOverlay.tsx` (`useGapsOverlayRows`) | S |
| 8 | Plane of Sky | Active Sky quests and what they still need | `overlay/SkyQuestsOverlay.tsx` (`useSkyOverlayRows`) | S |
| 9 | Coin | Platinum this session and per hour, and in this zone | the coin rates the Leveling zone table shows (`coinPerHour`, `coinPeak`) | S |
| 10 | Wish list here | Wish-list items that drop in this zone, and from which mob | the wish list plus the zone's mob drops (`lookupMob`) | M |
| 11 | Skill-ups | Skills raised this session | the Skills tab's module | M |
| 12 | Faction changes | Factions moved this session, up or down | the faction ledger the Factions tab reads | M |
| 13 | Tradeskills | "Pick up where you left off": the last recipe and the next step | the Tradeskills home tile | M |
| 14 | Next unlocks | What the next level or AA unlocks | the Unlocks tab's rows | M |

Plus the Phase 1 control itself, **S**: a Customize button with one checkbox per card (and
order). It is stored as one list in the app's preferences; new cards default off, so the page
does not change for anyone until they pick.

## Suggested first batch (built 2026-11-28)

Cards 1, 2, 5 and 9, plus the Customize checklist. They answer "what is happening right now"
(the page's own test, see the OverviewView header), they reuse hooks that already run, and they
match what the owner checks while farming (buffs, respawns, motes, coin).

## What Phase 1 built (2026-11-28)

- Every card is a widget: the six existing cards and the four new ones (Buffs running out,
  Respawns here, Motes, Coin) are in one catalog, `src/shared/overviewLayout.ts`.
- "Customize" on the zone strip opens a checklist of every card, with up and down buttons for the
  order and a Reset. Every change is saved at once.
- One layout per install, in the settings store (`overviewLayout`). Default: the six on in their
  old order, the four new ones off. Unknown ids are ignored; a card added later appears unchecked.
- Layout (first cut, replaced the same day by the grid below): the region rules were kept (peers,
  the full-width curve, the twin feeds), so the default page was pixel-identical to the old one.
- Selectors: `src/shared/overviewCards.ts`, unit-tested; e2e checks the wiring only.
- Not built: Phase 2, quick wins 3, 4, 6 to 8 and 10 to 14.
  Details and the laws: agent/BRANCH_NOTES.md, "Overview widgets, Phase 1".

### The grid, widths and drag and drop (2026-11-28, branch `overview-grid`)

Owner, after seeing Phase 1: "i think someone should be able to drag/drop to place them. they
should be able to chose the width of the panels 1, 2, 3, or 4 units wide. for instance motes
doesn't need to be that big, so it could be smaller, imagine splitting the image size here up into
4 with the padding/borders".

- One 4-column grid (`minmax(0, 1fr)` columns, 12 px gap). Each card spans 1 to 4 columns. Cards
  flow left to right in the stored order: plain row flow, never `dense`, so a card too wide for
  the rest of a row starts the next one and the page always shows the order the player set. A row
  is as tall as its tallest card; the 304 px NOW-row floor and the three regions are gone.
- Default widths: Damage 1, Leveling 2, Target 1, DPS over time 4, Recent drops 2, Recent kills 2,
  and Buffs running out, Respawns here, Motes, Coin 1. So the default page is one row of Damage,
  Leveling (double) and Target, the curve, then the two feeds.
- Minimum widths: DPS over time 2, Recent drops 2, Recent kills 2 (at one column of a 1280 px
  window, about 245 px, the curve's labels crowd together and feed rows cut names to a few letters).
  Every other card goes down to 1.
- Stored shape v2: `{ version: 2, widgets: [{ id, on, width }] }`. A Phase 1 layout (no version)
  keeps its on/off and order and takes the default widths; a junk width reads as the default, and a
  width is always clamped to the card's minimum and 4.
- Responsive, display only: 4 columns from 940 px of Overview width (the default 1280 px window
  gives 1016), 2 from 600 (the 900 px minimum window gives about 640), else 1. A card's span is its
  width cut to the columns there are; the stored width never changes with the window.
- "Edit layout" beside Customize on the zone strip (it reads "Done" while on). Each card then
  wears a bar: a drag handle, its name, earlier and later buttons (the keyboard way to move it; they
  step past the next shown card), and a 1 2 3 4 width control (widths under the minimum disabled).
  The cards take no clicks in the mode, so a drag never opens a tab. Dragging shows the card dimmed,
  its name by the pointer and a bar in the gap where it would land; a release saves at once. Esc
  cancels a drag in flight, then ends the mode; leaving the tab or a log re-read ends it too.
- Drag: pointer events with pointer capture on the handle (no drag library in package.json, none
  added). The drop slot (the card under the pointer or the nearest; left half before, right half
  after) and the reorder are pure functions in `overviewLayout.ts`. Held near the grid's top or
  bottom edge, a drag scrolls it.
- Customize keeps add, remove, order and Reset; Reset restores the default widths as well.

## What Phase 2 built (2026-11-28, branch `overview-phase2`; built, not seen on screen)

Owner, 2026-11-28: "build overview phase 2". Status: unit-tested, the overview e2e spec extended for the wiring;
nobody has looked at it in the app yet.

- **Added widgets.** A type a player can add any number of times, each copy with its own id and its own saved
  settings. Added from Customize ("Add": one button per type; the new widget opens its settings at once) or, for
  the Bazaar, with **Pin to Overview** on the tab (freezes the tab's current search and order into a new widget).
  Each added widget has a gear on its header: a settings dialog with Save, Cancel and Remove (Remove asks twice).
  Customize lists added widgets beside the fixed cards, with their gear and a Remove button.
- **The first batch, from the Phase 2 list above** (Bazaar, Loot, Factions, Timers), three of four:
  1. **Bazaar search** (owner's own example): the tab's whole filter set (search, direction, Show, price floor,
     tradeskill, quest, days, All tiers as one and its tier, Ignore outliers, Hide No Drop), the list order, a
     name and 3/5/8/12 rows. Rows: item, price now (asking with its move, else offered marked WTB). Runs the
     tab's own pipeline, so a price matches the tab with the same filters. "Open Bazaar" opens the tab ON the
     saved search. Default width 2.
  2. **Respawn timers**: the watched mobs the player ticks (none ticked = every watched mob), in every zone,
     with the zone under each name; the Timers tab's order and clock words; stale clocks left to the tab. Why:
     "Respawns here" is the current zone only; a camp that spans zones, or a named mob watched from elsewhere,
     had no glance. Default width 1; live (waits out the startup replay).
  3. **Loot search**: part of an item name, a whole zone (picked from the zones the loot history names, or
     typed), part of a mob name, any mix. Shows how many matching items were looted in the log (stacks by size,
     destroys left out) and the newest few, each opening its Loot page. Why: covers the plan's "Loot filtered to
     one zone" and a farmer's "how many Bone Chips". Default width 1.
  - Factions narrowed to chosen ones: built in the second batch (below).
- **Stored shape v3** (one layout per install, as before): a fixed card stays `{ id, on, width }`; an added
  widget is `{ id, type, on, width, settings }`, id `<type>-<6 base-36 chars>`. A v2 layout is a v3 layout with
  no added widgets: read entry for entry, nothing lost (pinned by a test). Settings go through their type's
  normalizer; unknown types, bad ids, repeats and an added entry wearing a fixed card's id are dropped; at most 24
  added widgets.
- **Reset keeps added widgets**, turned off, after the fixed cards: a saved search is the player's own work, so
  Reset never throws one away. Remove is its own button.
- Code: `src/shared/overviewAddable.ts` (the types), `overviewLayout.ts` (v3), `bazaarSavedSearch.ts`,
  `respawnSavedPick.ts`, `lootSavedSearch.ts`; renderer `features/overview/{BazaarSearchCard, RespawnTimersCard,
  LootSearchCard, *Form, OverviewWidgetSettings}.tsx`, `features/bazaar/{BazaarPin, bazaarSeed, bazaarKeep,
  useBazaarSavedSearch}`. Tests: `overviewAddedWidgets`, `bazaarSavedSearch`, `overviewSavedWidgets`,
  `overviewLayout`; e2e `overview.e2e.mts` (`stepAddedWidgets`, and the relaunch reads the three back).

### Open questions (Phase 2), each with the default taken

1. Pin to Overview on other tabs (Loot's search, the Timers tab)? Owner, 2026-11-28: yes, both. Built (below).
2. Factions narrowed to chosen ones as the fourth type? Owner, 2026-11-28: yes, "they don't have to enable
   them". Built (below).
3. A widget's settings are per install like the layout, so a "wish list" or "watchlist" Bazaar search follows the
   character you are on (those lists are per character). Default: kept that way.
4. Reset keeps added widgets turned off rather than deleting them. Default: keep.

## The second batch (2026-11-28, branch `overview-batch2`; built, not seen on screen)

The owner's answers of 2026-11-28 to the open questions above. Unit-tested
(`tests/overviewFactionsAndPins.test.mts`); the overview e2e spec extended for the wiring.

- **Pin to Overview on the Loot tab.** Pins the search box as the item and the zone the tab's slice is cut to
  (none: any zone) as a new Loot search (`lootSearchFromTab`). The slice's time range has no field in a Loot
  search, so the widget counts the whole log, as every Loot search does; the "Only Plane of Sky items" switch is
  not carried either. A slice zone is matched as the log spells it, so a slice of "every tier" pins the one
  zone name. The button's hint is a native title: the Loot toolbar mounts no tooltip popper (JOS-127).
- **Pin to Overview on the Timers tab.** Pins what the scope switch shows (`respawnPickFromTab`): All zones pins
  every watched mob (an empty pick); This zone pins the mobs whose clocks run here, titled "Respawns: <zone>".
  With no clock running here the button is disabled (an empty pick would follow every mob instead).
- One button for all three tabs: `features/overview/PinToOverview.tsx` (type, settings at the press, hint, a
  disabled reason); the Bazaar's `BazaarPin.tsx` is a thin wrapper over it.
- **Factions widget** (`factions`, the fourth addable type; `shared/factionSavedPick.ts`): the factions the player
  ticks, in the order ticked, each with its live standing (the Factions tab's rows: the dump plus the log's
  receipts since), its consider word in its colour, a bar, and the distance to its cap. Settings: a name and the
  picked factions (join keys, at most 40), picked from this character's faction file with a find box; ticked ones
  stay listed whatever the search, even one the file no longer holds. None picked shows a note, never every
  faction. A picked faction the file lacks (another character's) is counted under the rows. History (not live),
  one column. Added from Customize only; nobody has one until they add it.

## Stat line: kills and fragments per hour (2026-11-28, branch `overview-batch2`; built, not seen on screen)

Owner, 2026-11-28: "not sure where or what but sure calculate it".

- **Kills** (`kills`, "Kills per hour"): the slice's credited kills (yours and a bound pet's; kills you only
  witnessed do not count) per hour, the Leveling tab's own kills/hr (`rangeStats` `killsPerHourActive` /
  `killsPerHourWall`, picked by the app-wide basis).
- **Frags** (`frags`, "Fragments of Potential per hour"): "fragments" in this app is the Fragment of <tier>
  Potential items (owner, 2026-11-12: the motes' ranks, a separate item; the XP overlay already lists them under
  the motes, `potentialRates().fragments`). The line shows every tier together, per hour, never added to the
  motes.
- Both over the same slice and basis as XP, Coin and Motes (the XP overlay's default slice, this zone this
  session). One pure function computes kills, motes and fragments from one `rangeStats` read
  (`statLineCells.ts` `paceValues`, tests in `tests/statLine.test.mts`).

## Backlog

- **Stat line picker outside the game** (owner, 2026-11-28: configuring it outside the game "potentially"
  later). The picker stays on the overlay for now (unpinned, under the line). When picked up: the same
  `lineStats` list from a Preferences or Overlay-menu page, since it is per install in the overlay's config.

## Rules carried over

- One card per tab at most in Phase 1; a card links to its tab (the existing "Open in Combat"
  pattern) and never navigates on its own (OverviewView: "it routes, it never navigates").
- The NOW row's hydration rule holds for every new live card: during the startup replay a live
  card shows its quiet placeholder.
- No card may resize the grid (the `minmax(0, 1fr)` rule in the OverviewView header).
- e2e checks the wiring only (a card mounts and shows engine data); the values stay unit-tested
  (WORKFLOW.md, Gate, 2026-11-27 ruling).

## The owner's answers (2026-11-27)

1. **Every card is a widget, the existing ones included.** "they should be able to add widgets at
   will and remove at will": Damage, Leveling, Target, the DPS curve, Recent drops and Recent kills
   become widgets like the new ones. Default: today's six on, the new ones off, so the page looks
   as it does now until the player changes it.
2. **Per install, not per character** ("always the same for every character on that computer"):
   one stored layout in the app's preferences.
3. **First batch confirmed:** Buffs running out, Respawns here, Motes, Coin, plus the Customize
   checklist.

## A one-line custom overlay (owner, 2026-11-27; built 2026-11-28, not seen on screen)

Owner, 2026-11-28: "build the 1-line overlay". Built on branch `one-line-overlay`; what was built
is under "What was built" below. The ask, as recorded while it was backlog:


> "a very very small 1 line overlay where they can just pick/chose the things they want to
> include ... they can add like "show DPS" and a single line would appear, sort of like the XP
> overlay is, but they chose what shows up there, maybe they don't care about motes or fragments
> or AA leveling, so this would be a custom widget they can pull stats into."

- One thin overlay window, one line high, like the XP overlay (`overlay/XpOverlay.tsx`).
- The player picks which stats it shows and in what order. Candidates: DPS, XP per hour or time
  to level, AA per hour, motes, fragments, coin per hour, kills per hour, the next respawn.
- The same picker idea as the Overview widgets, but each stat is one short value. The two could
  share one list of available stats (id, label, a hook that returns a short value), so a stat
  added for one is available to both.
- Per install, matching the Overview answer, unless the owner says otherwise when it is built.
- Open when it is picked up: one overlay or several, per-stat formatting (terse like the overlay
  meter rows), and whether it hides with the other overlays when EQ loses focus.

### What was built (2026-11-28, branch `one-line-overlay`)

- Overlay kind `statLine`, "Stat line" in the Overlay menu, off by default, one instance.
- Stats (`src/shared/statLine.ts`, the one list; an Overview widget can take an id from it): DPS
  (yours and your pets', this fight), XP (levels per hour), AA per hour, Next (time to next level,
  the next AA at the cap), Coin (platinum per hour), Motes (all tiers per hour), Zone, Buff (the
  next to run out, with its name), Spawn (the next respawn here, with the mob). Default: DPS, XP,
  Next. Kills and fragments per hour were added 2026-11-28 (section "Stat line: kills and fragments per hour").
- Values (`overlay/statLineCells.ts`): DPS is the meters' You scope; XP, AA, Next and Coin are the
  XP overlay's own rows over its default slice (this zone this session) and the app-wide basis and
  tier choice; Motes is `potentialRates` over that slice; Buff and Spawn are the Overview cards'
  selectors, first row. A source is read only while a picked stat needs it.
- Picker: unpinned, a checklist under the line; a tick adds a stat at the end, the arrows move it.
  Saved at once in the overlay's own config (`lineStats`), so per install, like its position.
- Window: height follows the content (`FIT_HEIGHT_KINDS`), one line pinned (a 24 px panel in a
  40 px window; Windows keeps a resizable window at least 39 px), the line plus the picker and the
  footer unpinned. Width is the player's. Opens 224 px wide top-left, clear of the meter grid; holds
  no meter slot. Pinned, only the pin's corner at the right end takes the mouse (a `tail` hot
  zone). Text size and background from the footer and Preferences, like every overlay; the
  Bring overlays back key covers it.
- Defaults taken on the open questions: one overlay; terse values (the XP rows' numbers without
  their dim detail); it hides with the other overlays (it is an ordinary kind).
- Tests: `tests/statLine.test.mts`; `tests/e2e/stat-line-overlay.e2e.mts` (wiring).
