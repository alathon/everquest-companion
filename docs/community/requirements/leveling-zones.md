# leveling-zones: what was asked for

The "where to farm" panel for the Leveling tab: the fastest zones for levels, gold and Major
Potential by level, from the player's own log. Every request, newest at the bottom. Read it before
changing the feature; nothing listed here is removed or narrowed without the owner's word
(RULES.md, rule 19). Measured facts behind it: `agent/MEASURED.md`, "XP per kill".

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-28 | owner | From the logs, the best active-leveling zone for each level range: zones down the side, ranges across, levels per hour, the winner marked. | mockup only (an HTML page shown to the owner), not in the app |
| 2026-11-28 | owner | Split each number into solo (S) and group (G), to see where solo XP was better. | mockup only |
| 2026-11-28 | owner | A charting tool like this in the app's Leveling guide area; a proof-of-concept page first. | mockup only |
| 2026-11-28 | owner | The winner must stand out much more ("more drastic"). | mockup only: solid fill, glow, star, zone name in gold |
| 2026-11-28 | owner | Minimums the player picks: time in zone (none, 5, 10, 15 min) and levels gained (any, 0.5, 1, 2, 3). No fixed 15-minute floor: some zones take less. | mockup only |
| 2026-11-28 | owner | Filters and views: zones that drop wishlist items; best gold per hour (gold farms); best Major Potential (Fragment and Mote) farms; hide zones the player dislikes; where Dungeon Crawl reincarnation tokens come from; other ideas. | mockup only |
| 2026-11-28 | owner | A hide icon next to each zone, not only a picker. | mockup only |
| 2026-11-28 | owner | Show the game's official zone name; a friendly, wiki or other name typed by the player still finds the zone (one map of friendly, game and wiki names). | mockup only, using `src/shared/zones.ts` aliases |
| 2026-11-28 | owner | Gold counts loot the player kept, at what a best-faction vendor pays (the player saves valuable loot for a max-faction vendor). Kept items with no known price are left out. | mockup only, priced from the log's instant sales |
| 2026-11-28 | owner | Token sources come from the official announcements and patch notes, the player's log, and the wiki. | not built |
| 2026-11-28 | owner | Leveling ranks every kind of content together (D0 to D4, Dungeon Crawl, normal, raid): the point is the fastest option. D0 is the default difficulty, open world or instance. | mockup only |
| 2026-11-28 | owner | An old record must not beat a newer climb only because the newer one paid a reincarnation XP penalty. The penalty depends on each player's reincarnated race and classes (a never-reincarnated race and classes level at 0%). | mockup only: base-rate view, per-climb penalty, a next-climb picker |
| 2026-11-28 | owner | Every level, not fixed 5-level ranges (the owner levels 1-10, 10-26, 26-46); group by 1, 2, 3 or 5, chosen by the player. | mockup only, plus an auto route that merges levels with the same winner |
| 2026-11-28 | owner | XP event weekends count: rates must not be inflated by an event boost. | mockup only: boosts measured and divided out |
| 2026-11-28 | owner (second batch) | Bake in the developer's route for leveling, motes and gold, shown when the player ticks a box, so a player who has not played yet gets an idea. Nothing about the developer is stored in the app: only the final numbers that fill the tables, small, no bloat. | building (branch `leveling-guide`) |
| 2026-11-28 | owner (second batch) | Remind players: D0 is generally the fastest leveling (mobs have less health and hit less); D4 is generally best for motes, but mobs hit harder, have pets and more HP; D4 may give a slight XP benefit. | building (branch `leveling-guide`) |
| 2026-11-28 | owner (second batch) | Remind players: grouping gives an XP penalty per kill, but sustained fast killing can make up for it. | building (branch `leveling-guide`) |
| 2026-11-28 | owner (second batch) | The Leveling side tab gets two sections, "Stats \| Guide": Stats is the current Leveling page unchanged, Guide is the new page. | building (branch `leveling-guide`) |
| 2026-11-28 | owner (second batch) | The Maps page either also shows the Guide in "Your best zones", or links to the leveling guide. | building (branch `leveling-guide`) |
| 2026-11-28 | owner (second batch) | "Your best zones" recommends Befallen at level 44, which makes no sense; "maybe it needs to go away?". Cause: `zoneHistory.ts` files each log stretch under its loadout's opening level, and a loadout whose level went backwards opens at its highest (the "Rathe at 50" ruling of 2026-10-13), so climbs restarted at 11 after 44 are filed at 44. | building (branch `leveling-guide`) |
