# expansions-era: what was asked for

Which expansions count as the current era, and when the era moves. Newest at the bottom. Nothing
listed here is removed or narrowed without the owner's word (RULES.md, rule 19). The era rules
themselves are in `plans/2026-10-18-scrape-rebaseline.md`; the Kunark work in
`plans/2026-11-28-kunark-readiness.md` (items 7 and 10, Q1).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-28 | owner | "Lets flip it automatically on Dec 8, but put a section somewhere in prefernces where they can have checkbox to include expansions like base, nektroplos castle, kunark, etc with the dates they were released. So they can turn them off themselves to not include them in the current era" | built (branch `expansions-era`), not seen on screen: the era follows the release dates (`shared/expansions.ts`, `shared/eraScope.ts currentEra()`; Kunark from `KUNARK_LAUNCH`, 2026-12-08 local midnight); Preferences > Expansions lists Base game (Classic, July 28, 2026, always on), Nektropos Castle (October 22, 2026) and Rulers of Kunark (December 8, 2026), each "Include in current era", on by default. Defaults taken: base game cannot be unticked; Velious (no date) not listed; the log still outranks an untick (a zone, mob or item the player met stays in era). |
