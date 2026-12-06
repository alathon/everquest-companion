# reincarnation-leveling: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-22 | owner | "can you add reincarnation leveling somehow to the statistics in the app?": see how long each re-level back to 50 took in actual play. | built on branch `reincarnation-stats`, unit-tested and run read-only over the owner's real record, not yet seen in the running app: a Reincarnations panel on the Leveling tab, one row per reincarnation, newest first, with race, classes, rank, start, date reached 50 or in progress, active time, elapsed online time and kills. Open: the merged loot column keeps its newest 20,000 rows, and once it trims past a climb's start that climb shows "partial" with no time (about 3 to 4 weeks away at the owner's loot pace, measured 2026-11-22). |
| 2026-12-05 | owner ("See if you can use this along with my stats to help us ... in all aspects of the app", a second player's logs) | A reincarnation's drop to level 1 is not a class swap: Malkil's level card read 21 class swaps, truly 16 swaps and 5 reincarnations. | fixed (branch `malkil-audit-progress-1205`), not merged, not seen on screen: level card "349 level-ups · peak 50 · 16 swaps · 5 reincarnations" (the short form keeps the card at its old height, measured at 1073 and 900 px in the headless app; unchanged wording without a reincarnation), feed "Level 2 (reincarnation)", gap hover "Reincarnated", chart caption names both. Open: the panel's "<race> rank N" shows the highest class rank (BRANCH_NOTES, Leveling guide) |
