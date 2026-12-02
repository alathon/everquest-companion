# fix-sky-turnin-undo: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). The
first rows were gathered on 2026-10-11 from the branch's commits, which record what was built but
not always who asked; those say "owner" or the upstream issue where the commit does.

See also: [sky-cleanup-count.md](sky-cleanup-count.md). This file covers taking back and resetting Sky turn-ins and what counts as a completed hand-in; that one covers the Cleanup list's quantities (a manual count) and the Sky item counts.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-09-24 | upstream #72 | A log-detected Plane of Sky turn-in can be taken back, and the tab's turn-ins can be reset. | built |
| 2026-09-25 | owner | The Reset turn-ins button sits on the counts row it acts on, not on the filter bar. | built |
| 2026-10-01 | owner | Undo and Reset wait for the log's turn-ins to load, so a take-back right after launch holds. | built |
| 2026-10-01 | owner | A full list of taken-back turn-ins keeps its newest entries. | built |
| 2026-10-11 | owner | The Ready tab gets a class filter: "my class, or whatever class I chose". | built (stored, separate from the Quests tab's class filter) |
| 2026-10-16 | owner (bug hunt, 2026-10-16) | Two quick '+' turn-in clicks counted once. | built (each click builds on the newest list, not the one captured at render) |
| 2026-10-29 | owner (2026-10-23 ruling, requirements/gaps-tab.md: "if i cancel the trade or the npc says i don't want these it shouldn't [count]") | A Plane of Sky turn-in is never credited from an offer the player cancelled or the NPC refused; a completed hand-in still credits. | built (sky-log-only-count, not yet tested in the app): crediting reads the trade row's `given`; a row from an older archive with no `given` keeps the old reading |
| 2026-11-21 | owner ("if there are real bugs found fix them, why do you need to list them?") | The '+' hover says what it moves under Both. | built 2026-11-21: subtracted from the log count, not the export; counts unchanged |
| 2026-11-21 | owner ("if there are real bugs found fix them, why do you need to list them?") | Under Set from export with no export it can date, the '+' hover said counts stay the same while the log count went down. | built 2026-11-21: the hover speaks for the source the counts use; unit-tested, not seen on screen |
| 2026-11-23 | owner (bug hunt follow-up: real bugs get fixed) | A completed Sky turn-in with one wrong item offered was not credited, because a refusal was read as the last offer. | built: the trade row keeps what refusals took out (`back`, optional) and the Sky tab moves it onto the spare only when exactly one quest of that giver fits. Owner's log: 1 of 926 trades changes (Monk Test of Fists, 2026-09-20) |
