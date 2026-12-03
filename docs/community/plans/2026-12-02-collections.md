# Collections tab (plan, 2026-12-02)

Status (2026-12-02): BUILT on branch `collections-tab` after the owner's go ("ok have it built"): C1
(the catalogue reader, the data-derived layout with its check, the dump join, the tab as mockup v5).
Not seen on screen by the owner yet. Earlier: plan and mockup only (owner: "plan plus a PoC
clickable mockup only. No app code yet"). Mockup: https://claude.ai/artifact/RK1cKZsPNTR4fyobxWiXFf (private to the owner).
Nothing built in the app. Asks word for word: [../requirements/collections.md](../requirements/collections.md).
Kunark context: [2026-11-28-kunark-readiness.md](2026-11-28-kunark-readiness.md) item 16; client
facts: [2026-11-28-kunark/client-files.md](2026-11-28-kunark/client-files.md).

## What the game gives before launch

- The catalogue: `Resources/Collection*.txt` in the install (patch of 2026-11-30). 2 books
  (EverQuest, Rulers of Kunark), 5 chapters, 64 pages, 341 item slots, each with the game item id,
  name and slot mask. Layout order per page (`LAYOUT_INDEX`), art per chapter and page
  (`uifiles/default/collections/art/collection_art_NNNN.tga`).
- Chapter done or not: `/outputfile achievements` lists `EverQuest: Collections` and `Rulers of
  Kunark: Collections`, one line per chapter, `I` or `C`.
- Where an item is held: `/outputfile inventory`, joined by item id (the dump's `ID` column is the
  same id; a +N item keeps its base id, measured: Apothic Robe +1, id 1240, matches its slot).
- Item cards: the app's wiki item data, by name. 325 of 341 found; the 16 missing are Wild Lord's and
  Wrath armor and Claw of the Savage Spirit (no wiki pages yet).
- Measured on Drywrought's dump of 2026-12-02: 99 of 341 items held; 10 with a spare copy; The
  Planes of Hate and Fear 41/125, The Plane of Sky 58/96, the three Kunark chapters 0.

## What waits on launch (2026-12-08)

- "In collection" per item. Candidates: a new location in `/outputfile inventory`, a log line when
  an item is added, a new output file. The collection window stores the item, so a collected item
  may simply leave the dump. The page, chapter and book completion lines (eqstr 15870-15872) give
  a partial witness if they are logged.
- "On pet": the inventory dump has no pet location today.
- Owner's view (2026-12-02): screenshots or similar may be needed, "hopefully the game adds an
  output file".

## Design (from the owner's ask and the mockup)

- A Research tab, "Collections". Left: books and chapters, each with held / total and a bar
  (collected, held). Right: the chapter's pages, each a list of its item slots in the game's order.
- Each slot marked: In collection, Wearing, In bag, In bank, Hoard / depot, On pet, Missing, with
  the tier from the dump (+N). Hover or focus opens the item card.
- Filters: All, Missing, Have it but not collected, Spare copy to collect.
- Spare copy: two held, so one can be collected while the other stays worn. Wearing only: the app
  warns that collecting takes it off.
- Header figures: items held, spare copies, chapters done (from the achievements dump).
- Rewards (owner, 2026-12-02): a chapter reward box (achievement name and description from
  `Resources/Achievements/AchievementsClient.txt`, ids 20001001-20001005; the reward itself is not in
  the client, shown after launch). Pages have no achievement, so each case says it counts toward
  the chapter reward.
- Search (owner, 2026-12-02): items, pages and rewards in one box; a hit jumps and highlights.
- The look (Display case or Simple list) is a saved setting (owner, 2026-12-02). Doors carry the slot
  name, no number (owner: "We don't need the door number").
- On pet: `/pet inventory check` (eqstr 10034) lists the pet's equipped items in chat; a sample is
  needed before it can be read.
- Two looks (owner, 2026-12-02), switched at the top: Display case (default in the mockup) and
  Simple list. Display case: each page a case of one fixed size; one 5 x 7 body layout for every
  case (owner, 2026-12-02): Ear, Face, Head, Ear / Shoulders, Neck, Back / Arms, Chest / Wrist,
  Waist, Wrist / Hands, Legs / Ring, Ring / Feet; Main hand, Off hand, Range, Charm, Ammo on a fixed
  rack row; a page shows only its own slots, always in the same place; (the mockup's Layout preview
  of every slot empty and filled was built, then taken out of the tab 2026-12-03 as a demo); a Compact cases switch for all and a fold button per case (both remembered)
  turn a case into a grid of at most 5 columns, icons or slot names, no mannequin or rack (owner,
  2026-12-02); the mannequin is a person drawn to human proportions; held items hang with icon, tier and state stripe; missing slots are
  closed doors numbered across the chapter. Icons: `resources/wiki-images/item-<iconId>.png` via the
  item data's `iconId`; the 16 items with no wiki page show a placeholder.
- Era: the Rulers of Kunark book follows the Expansions boxes like everything else (owner,
  2026-11-28: "everything uses Current Era").

## Phases

- C0 (done 2026-12-02): this plan and the mockup.
- C1 (after the owner reviews the mockup): the catalogue reader, the inventory and achievements
  joins, the tab. Built 2026-12-02, reading the install at run time (Q3 below); e2e spec
  `tests/e2e/collections-tab.e2e.mts`.
- C2 (after launch): "In collection" and "On pet" from whatever source launch shows; the completion
  lines if logged.
- C3 (after the post-launch delta): item cards for the 16 missing items.

## Open questions

- Q3 (owner, 2026-12-02: decide later): read `Resources/Collection*.txt` from the player's install
  at run time (as the app reads `spells_us.txt`), or ship a copy in the build. Kept as built, read at
  run time (owner, 2026-12-02: "we'll find out when it goes live; it already built collections out
  temporarily"). Open until launch: revisit after Dec 8.
- Characters (decided 2026-12-02): the played character's dump only. One character per server
  and no item moves between servers (owner), so another character's copies can never be collected.
</content>
</invoke>
