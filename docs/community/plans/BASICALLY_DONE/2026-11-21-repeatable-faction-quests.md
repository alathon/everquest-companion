# Repeatable faction quests on the Factions tab (built 2026-11-21)

Owner, 2026-11-21, after maxing factions by handing Palatos Kynarn ale: "is there anything that
really notates that you can easily get the faction up", "check if the app shows this as an easy
route to max faction", "why can't we somehow show that?". The owner said to build it the same day.
Wiki notes do not fix this: the Factions tab reads neither a mob's description nor an item's notes.

## What was built

- `scripts/sources/questRepeat.ts` reads the signals and the step. 22 of the 913 catalog quests are
  marked: 2 with a read step (The Painting, Guard Shilster's Stout), 15 with their own receipt, 3
  mixed, 2 that state no factions (Research Aid, The Bread Shipment). Bone Chips Quests (a list of quests) and The Icestar Remembers are not marked.
- **Mixed** (`repeatMixed`: Deathfist Slashed Belts, Karana Clovers, Moonstones Quest): the page has
  turn-ins that pay different factions and no one step was read, so the catalog's merged receipt is
  not what one repeat pays. They keep the chip and their payout rank; only a sure repeat sorts first.
- Not marked, looser wording, left for a later pass: Coldain Ring Quests, Shaman Epic Quest, Langseax
  Quest, The Velium Focus, Note for Janam, Pickled Frogloks. Seller and price are not on the row:
  the owner does not want more text on this screen.
- Checked by typecheck, lint and focused tests. The chip has not been seen in the running app.

## What the app does today

- `QuestEntry` (`shared/types.ts`) has no repeatable field. Of 913 catalog quests, 645 state faction
  changes and none is marked repeatable. `scripts/sources/questPage.ts parseQuestPage` drops the signal.
- `factions/factionQuests.ts` sorts a faction's raises by amount per turn-in only (`byPayout`).
- One row per quest page: one giver, one item list, one receipt for the whole page.
- The Painting on the tab today: #4 for Craftkeepers, #13 for High Council of Erudin, #3 for High
  Guard of Erudin. It names Danaria Hollin in South Qeynos, not Palatos Kynarn in East Freeport; shows
  the ale with no count, price or seller; and its receipt mixes in Lenka Stoutheart's later step
  (Wolves of the North, Shamen of Justice, Merchants of Halas, Steel Warriors).

## What the wiki already states (saved pages, `scripts/sources/cache/quests`, no request needed)

23 pages with faction lines say a quest repeats:

- 19: `[[Category: Repeatable Turn-in Quests]]` (with or without the space after the colon).
- 2: a `!Repeatable:` table field (`page-15594`, `page-15598`).
- 2: a walkthrough sentence: The Painting (`page-15276`, "This step can be repeated to easily raise
  Craftkeepers and Erudin city factions") and `page-15889` ("rapidly repeatable" wording).
- Not one: `page-16007` says repeat attempts had their reward removed, and has no faction lines.

## Step 1: the marker

- Read the three signals in `questPage.ts`, add an optional `repeatable` to `QuestEntry`, and
  re-derive `quests.json` from the cached pages (no wiki request). Parser and data are separate commits.
- On the Factions tab, repeatable raises come first in a faction's list, with one small chip. Screens
  are already busy: no sentence, no new column.
- Read each of the 23 by hand first; a page that merely mentions repeating is not marked.

## Step 2: the step you repeat

- Where the page's repeat sentence sits inside a longer quest, take that step's facts: the nearest
  `facblock` above the sentence, the NPC speaking above it, and the item and count in the hand-in line
  above that (The Painting: "Upon handing Palatos four drinks").
- The row then reads Palatos Kynarn, 4 Capt. Orlin's Spiced Ale, +5 Craftkeepers, +5 High Council of
  Erudin, +5 High Guard of Erudin, -1 Heretics, with the seller and the player's last price.
- No hand-written override for one page. If a page's step cannot be read, it keeps the plain marker.

## Measured on the owner's log (2026-11-21)

In `agent/MEASURED.md`, "The Painting's repeatable hand-in".

## 2026-12-05: the hand-in's own words, the NPC's bounty, and "you can do N now"

Owner, 2026-12-05, on the Factions tab's Dismal Rage row: "why do we not show this as the recommended and REPEATABLE
option for getting dismal faction up?" Assist the Great Xelha states the repeat on the hand-in line ("Give her 4 x
[[Bone Chips]]. (Can be stacked and can be multiple turn-ins as long as its in multiples of 4)"), names no faction
there and has no category, so the three signals above missed it; the row was the whole quest's (three hand-ins
merged) and ranked by payout under The Torrid Corruptor (+100, the quest that needs Dismal Rage) and Message
Intercept (+20).

- Two more signals (`questRepeat.ts readStatedHandIn`), each marking a page only with its one hand-in read DOWN (the
  item and count, the NPC who answers, the receipt right below): the page's words ("multiple turn-ins", "(a stack of)
  any multiple of 4", "stacks in multiples of 3", "hand in more than one", "keep giving", "four at a time" with a
  hand-in verb; "one at a time" and "cannot hand in multiples" are not) and the NPC's bounty ("I shall reward you for
  every four giant rat pelts returned to me"), tied to the hand-in by a shared item word, so Styria Fearnon's "for each
  earring" never reads her Bracers of Erollisi hand-in.
- Measured on the cache: 22 to 42 quests marked, 2 to 23 with the step read (Xelha, Bandit Spectacles, Clurg's New
  Creation, Corrupt Guards (Paladin Version), Gnoll Bounty, Halfling Raider Helms, Kobold Molars (Evil), four Oggok
  lizard quests, Orc Hatchets, Orc Picks, Pirate Earrings, Protect the Shipyard, Rain Caller Quest (Jyle Windshot's
  lanterns only), Rat Pelts, Sarnak Hatchling Brains, Scorpion Pincers, Scrap Metal Quest, The Lottery Ticket). Each
  read by hand: every one is a standing bounty or a stated multi-turn-in. Factions with a sure repeatable raise: 39 to 58.
- The Factions tab ranks a repeat the player can do NOW with held items first (`factionRepeatRank.ts`), and its line
  says "+5 each · you can do 421 now = +2105 · −421 Knights of Truth". The Quests tab's Factions panel puts "Raise it:"
  under a need not met, from the same ranking (`FactionRepeatPointer.tsx`).
- Still not marked: the four Bone Chips pages the hub lists (Field of Bone, Felwithe, Grobb, Qeynos) state the repeat
  only on the hub ("will reward you for every four (unstacked) bone chips"), a cross-page signal the delta (one page at
  a time) cannot carry yet; and the plan's looser six above (an epic's step, no clean hand-in read).
