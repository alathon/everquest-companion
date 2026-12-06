# back-navigation: what was asked for

Back and Forward across the app's tabs: where a link from one tab to another leaves the reader, and
what Back puts on screen. Every request this area has taken, newest at the bottom. Read it before
changing `appRouting.ts`, `navOrigin.ts`, `lib/viewHistory.ts` or a tab's remembered view; nothing
listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner | "i went from a quest to a faction to an item reward and when i pressed back to the factions, my query filter was gone and i couldn't remember which faction i was looking at. It should remember when i go back where i came from always right?" Back puts every tab back the way it was left: its search, filters, the open row, the sub-tab and the scroll, on every tab a link can leave, through one shared mechanism (RULES.md rule 21), and Forward undoes a Back the same way. | partly built (branch `back-restores-state-1205`), not yet seen by the owner: one mechanism, `lib/viewHistory.ts` + `lib/useViewHistory.ts`; each history entry carries the tab as it was left and Back or Forward hands it back. Covered: Factions (search, every switch, open factions, scroll), Quests (route, trail, page state, scroll, side panel), Gear (scroll; form already remembered), Mobs (search, mob page), Loot (item page, ledger scroll, search, toggles), Spellbook (form, tier, scroll) and the spell page, Tradeskills (table or planner scroll), Maps (view, zone), Pets (search, slot), Collections (chapter, filter, search, scroll), Achievements (search, Checked only, open rows, scroll), Unlocks (focused row, scroll). Forward is the mouse's forward button (new). Left: the other tabs (BRANCH_NOTES "Back and Forward" lists them), one line per piece each. e2e: the owner's walk in `quests-crosslinks.e2e.mts` |
