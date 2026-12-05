# reincarnation-leveling: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-22 | owner | "can you add reincarnation leveling somehow to the statistics in the app?": see how long each re-level back to 50 took in actual play. | built on branch `reincarnation-stats`, unit-tested and run read-only over the owner's real record, not yet seen in the running app: a Reincarnations panel on the Leveling tab, one row per reincarnation, newest first, with race, classes, rank, start, date reached 50 or in progress, active time, elapsed online time and kills. Open: the merged loot column keeps its newest 20,000 rows, and once it trims past a climb's start that climb shows "partial" with no time (about 3 to 4 weeks away at the owner's loot pace, measured 2026-11-22). |
| 2026-12-05 | owner | Time the current trio's leveling journey in 10-level milestones, split by zones, counting only active time. | built: Leveling > Stats journey panel with 1→10, 10→20 and later milestone segments, expandable sortable zone times, idle/offline exclusion, missing-history indicators and cap stopping; scoped unit tests, lint, typecheck and production build. Not yet seen in the running app. |
| 2026-12-05 | owner | Current trio began together at level 1 after the latest reincarnation; estimate its start as ten minutes before its level-2 ding, with a Start button acceptable for future journeys. | built: default estimate uses the latest level-2 ding, explicitly labelled; editable start and Start now are saved per character/server. Estimated mode ignores previous-trio dings inside the ten-minute window; active time still uses that estimated start. |
