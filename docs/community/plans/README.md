# Plans

One file per piece of work, named `YYYY-MM-DD-<topic>.md`, with an optional folder of the same
name for its evidence (screenshots, sources, mockups). Every plan has a row in
[../agent/INDEX.md](../agent/INDEX.md) saying when to read it.

## Folders

| Where | What |
| --- | --- |
| `plans/` (top level) | Open: phases still to build, or the work is still in progress. |
| [BASICALLY_DONE/](BASICALLY_DONE/) | 90% or more built. Only small leftovers remain, and they are listed below. |
| [DONE/](DONE/) | Built and finished. Kept as the record of the decisions behind it. |

A folder with no plan of its own (`2026-11-25-aa-window/`, `2026-11-29-aa-reincarnation/`) is
measured evidence for [../requirements/alt-advancement.md](../requirements/alt-advancement.md)
and [../agent/MEASURED.md](../agent/MEASURED.md). Code links to it, so it stays where it is.
`2026-11-28-kunark/` is the evidence folder of [2026-11-28-kunark-readiness](2026-11-28-kunark-readiness.md)
(`sources.md`, the patch and expansion text word for word).

## Upkeep

When a plan's work lands, update the plan's status line and its INDEX row in the same branch.
When a plan is finished or close to finished, `git mv` it (and its folder) into `DONE/` or
`BASICALLY_DONE/`. Then grep the whole repo for the old path, including code comments, and fix
every link. Relative links inside the moved file gain one `../`. Keep the list below up to date.

## What BASICALLY_DONE still has left

As sorted on 2026-12-02. When an item is finished, cross it off here. When a plan has nothing
left, move it to `DONE/`.

| Plan | Left |
| --- | --- |
| [2026-10-20-screenshot-to-wiki](BASICALLY_DONE/2026-10-20-screenshot-to-wiki.md) | Local icons across the app; the hotkey for spell windows. |
| [2026-10-26-trunk-release-run](BASICALLY_DONE/2026-10-26-trunk-release-run.md) | The later performance passes, listed under its "Next". |
| [2026-11-19-issue-sweep](BASICALLY_DONE/2026-11-19-issue-sweep.md) | The owner tries the fixes in the app; the owner's two wiki page edits; the owner-waiting list. |
| [2026-11-19-own-project](BASICALLY_DONE/2026-11-19-own-project.md) | Part 4's owner decisions (items 4 and 8 are decided; re-check 2, 3 and 5 to 7 against the tree first, as `SECURITY.md` and the workflows have changed since) and any unbuilt rest of Part 3 (app text still worded as a stand-in). |
| [2026-10-18-scrape-rebaseline](BASICALLY_DONE/2026-10-18-scrape-rebaseline.md) | The next delta (before about 2027-03-01, counted from the latest delta of 2026-12-01); the owner's two wiki edits; Archetype and Special AAs in New at this level, which wait on the wiki. |
| [2026-11-21-repeatable-faction-quests](BASICALLY_DONE/2026-11-21-repeatable-faction-quests.md) | About 6 quest pages with looser wording are still unmarked; the chip has not been seen in the running app. |
| [2026-11-29-spell-sets](BASICALLY_DONE/2026-11-29-spell-sets.md) | The in-game tests (a) to (e) the owner owes; one open question; nothing seen on screen yet. |
