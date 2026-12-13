# raid-targets: what was asked for

The Raid Targets tab (`src/renderer/src/features/bosses/`). Newest at the bottom. Nothing listed
here is removed or narrowed without the owner's word (RULES.md, rule 19). Earlier boss rows live in
slayer-tab.md and leveling-zones.md.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-03 | Malkil (relayed by the owner) | "Raid Targets should be tabbed in preparation for Rulers of Kunark. The first tab should be "Classic" and should contain all current raid targets. The second tab should be "Rulers of Kunark" and should contain the raid targets for the new expansion. For now, just grey this tab out and make it unselectable until it can be updated." | built (branch `owner-asks-1203`): a Classic / Rulers of Kunark tab strip above the toolbar; Classic holds the whole roster, Rulers of Kunark is disabled. Open: Kunark's targets (none published as of 2026-12-03), then the tab turns on as a remembered choice and the roster is filtered by era. |
| 2026-12-11 | the owner | The era tabs hid Kunark ("if i didn't see it, others won't"): replace them, for now, with one collapsible panel per era on the same page, Rulers of Kunark on top (newest first), then Classic. Each panel header names the era with its tally ("Rulers of Kunark (x/8)") and a chevron; both open by default; each fold remembered per era. Sections and cards inside unchanged; the one toolbar above both applies to both; each panel's tally counts that era's targets. | built (branch `raid-era-panels-1211`): `EraPanel.tsx`, order and fold keys `eq.bosses.eraOpen.<era>` in `raidEras.ts`; the retired tab key `eq.bosses.era` is removed on mount. The toolbar tally still counts every era. |
| 2026-12-12 | the owner | "all tabs that show gear or mobs need an expandable chip for era, so i can limit it" | built (branch `era-chip-1212`): the shared Era chip in the toolbar; unticking Kunark drops its panel, its part of the tally and Kunark drops, on this tab only. The collapsible panels and their remembered folds are unchanged. See `expansions-era.md`. |
