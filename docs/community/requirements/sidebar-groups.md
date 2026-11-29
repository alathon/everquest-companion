# sidebar-groups: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Rows
before 2026-10-10 were gathered that day from agent notes and the branch history.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-09-12 | owner | Group the sidebar: Overview on top; Research (Mobs, Gear, Plane of Sky, Spells, Raid targets, Factions); Stats/Data (Combat, Loot, Buffs, Leveling); Config (Alerts, Timers). | built (Maps placed under Research by the agent; unconfirmed) |
| 2026-10-18 | owner | The overview spec's stale checks (Loot after Mobs; the Preferences row probed while scrolled out of view) follow the grouped nav. | built |
| 2026-11-10 | ziplock9000 (fork #10); owner 2026-11-19 | The left menu is spaced out too much: "It should be a lot more compact." Owner: "some font sizing for the menu, and some spacing sizing for the menu so users can control that separately from other font/spacing. Perhaps with some defaults that just shrink the height". | built (Preferences > Appearance > Left menu: text size 12 to 16px, row height 24 to 48px, default 14px in 28px rows, was 16px in 48px; 28 is the tallest stop at which the open menu fits the default window, held by a check in `tests/e2e/text-size.e2e.mts`; `shared/navMenu.ts`, kept in localStorage like the folds; headings unchanged) |
| 2026-11-21 | owner ("if there are real bugs found fix them, why do you need to list them?") | The left menu note names the right control. | built 2026-11-21, not seen on screen: it says "In-app text size" |
| 2026-11-28 | owner | "I don't see the overlay as a tab/page in the sidebar under config as a 2ndary location?" | built (branch `overlays-sidebar`), not seen on screen: an Overlays row in Config, between Macros and Timers, with the title bar's Overlay icon; the page is in requirements/overlay-reset.md |
| 2026-11-28 | owner | With the Overlays row the open menu no longer fit the default window: "always allow a scrollbar but only if it needs it". | built (branch `overlays-sidebar`), not seen on screen: the sidebar scrolls only when it does not fit (`overflowY: 'auto'` on the drawer paper); row sizes unchanged; `tests/e2e/text-size.e2e.mts` checks that it fits or scrolls, that the first and last rows can be reached, and that no row wraps |
| 2026-11-28 | owner | Remove the "beta" badges from the Gear and Spells rows: "everything's beta lol". | built (branch `overlays-sidebar`), not seen on screen: no row wears a beta chip; the chip is deleted from `NavDrawer.tsx` (`tests/overlaysPage.test.mts`) |
