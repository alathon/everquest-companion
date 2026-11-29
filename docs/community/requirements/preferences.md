# preferences: what was asked for

Every request about the Preferences screen as a whole (its rail, sections and grouping), newest at
the bottom. A request about one setting goes in that feature's own file. Nothing listed here is
removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-26 | owner | "Summarize and archive log" and "Send my loot to the wiki" are their own two sections, not inside Game. | built (rail: Log archive, Loot to the wiki; `GameSections.tsx`; the Game section keeps id `game`, now labelled EverQuest folder) |
| 2026-11-26 | owner | "can we maybe GROUP any of these preferences into categories" | built (rail headings like the main nav: GAME, DISPLAY, OVERLAYS & ALERTS, APP; `prefsRailGroups.ts`; rows indented 4px) |
| 2026-11-26 | owner | "make the preferences collapsable section categories, simliar to the main side bar" | built (`PrefsRail.tsx`: each heading folds with a chevron, kept per group across restarts like the main nav; a folded group holding the open section shows its heading selected) |
| 2026-11-26 | owner | The Preferences rail uses "the same sizing and spacing rules and preferences that the side bar has". | built (`components/navSx.ts` shared by NavDrawer and PrefsRail: the menu width, row height, text and icon size settings, heading style and 4px indent) |
| 2026-11-28 | owner | The title bar's overlay on/off list also "a tab under config", kept in the title bar too. | built (branch `overlay-groups`), not seen on screen: "Show overlays", first card of Preferences > Overlays; the full row is in requirements/overlay-reset.md |
| 2026-11-28 | owner | The overlays as a page in the sidebar under Config, "as a 2ndary location". | built (branch `overlays-sidebar`), not seen on screen: the sidebar's Overlays page draws the Preferences > Overlays cards and the Appearance > Overlays card themselves, so a change to one is the change to both; the full row is in requirements/overlay-reset.md |
| 2026-11-28 | owner | A Preferences section with a checkbox per expansion (base, Nektropos Castle, Kunark) and its release date, to leave one out of the current era. | built (branch `expansions-era`), not seen on screen: Preferences > Expansions, GAME group, after Loot to the wiki (`ExpansionsSetting.tsx`); the full row is in requirements/expansions-era.md |
