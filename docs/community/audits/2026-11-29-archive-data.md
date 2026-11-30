# Archive merge audit 2026-11-29: caps, averages, live-only reads, seams

The owner, 2026-11-29: "fix this,k and anything else that's being dumb about averged data from the
archive..." (and earlier "averages (summaries/totals)").

Read-only audit on `main_community` @ 4bc761a15, measured on the owner's three shown segments
(08-12..10-06, 10-06..10-25, 10-25..11-20) plus the live log (60.2 MB, 11-20..11-29), joined with
the repo's own `mergeModule()` (`src/shared/logArchive/mergeRules.ts`).

Fixed on `guide-archive` (merged 950ba784b): #1 to #7. Fixed on `archive-merge-misc`: #8, #9, #10.
Left with a reason: #11, #12.

## Findings

| # | Feature | Fault (file:line at audit time) | Measured | Status |
|---|---|---|---|---|
| 1 | Leveling > Stats coin, zone table coin | The archive merge cut coin/loot columns to 20k rows (`mergeProgression.ts:53, :98-107`); hours before the cut stayed, coin did not | All-time 298 pp/h shown vs 621 true; 113,555 of 210,847 pp (54%) gone; kept from 10-14 | fixed, `guide-archive`: no trim in the merge |
| 2 | Maps > Your best zones / zone history | Same cut (`zoneHistory.ts:187, :317-318`) | Zones levelled in before 10-14 rank near the bottom by pp/h | fixed with #1 |
| 3 | Leveling chart XP curve | One `windowStart` (the coin floor) clipped every bar before it (`levelCurve.ts:197-198, :257-259`) | 210 of 446 dings drew no curve | fixed, `guide-archive`: per-group floors (`progressionFloors.ts`) |
| 4 | Leveling > Guide "since" and gold | `since = max(expTs[0], windowStart)`; gold from the cut coin columns (`levelingGuideLog.ts:583, :466-476, :546-564`) | "since 10/13" instead of 8/12; pre-10-14 gold cells read 0 | fixed, `guide-archive`; caption "capped history" sentence dropped on `archive-merge-misc` |
| 5 | "Range starts before the analytics window" chip, item zone rates chip | `clipped = t0 < windowStart` for every metric (`progressionStats.ts:552`, `RangeStatsPanel.tsx:401-411`) | False warning on most whole-record views | fixed, `guide-archive`: per-group floors |
| 6 | Active time (every per-hour rate) | Activity = exp, kill and `lootTs`; loot cut at 10-14 (`progressionStats.ts:222-223`) | Pre-10-14 active 200.8 h vs 213.5 h (-6%) | fixed with #1 |
| 7 | Kill and exp columns once their 40k caps bite | Same merge caps | Kills would trim about Dec 10, exp about Dec 14 | fixed with #1 |
| 8 | Respawn learned evidence (Gaps respawn rows, wiki Update rows) | The engine's one-log 1,000-mob store cap applied to the union of all logs (`mergeRespawn.ts:255, :284`) | 1,468 mobs learned, 468 dropped | fixed, `archive-merge-misc`: no mob cap in the join (union; gaps per mob keep 50; kills and samples add; agreed gap re-read over joined gaps, no mean of means). Three archives join to 1,399 mobs, 0.31 MB |
| 9 | Factions evidence "complete" | Only the live log's last 32 MB read; with ledgers the window chained over the unread head and said complete (`factionsEvidence.ts:181-186`, `factionLedger.ts:146-158`) | Not wrong on 11-29; about 8.7 MB more play away | fixed, `archive-merge-misc`: read back to the dump's place (bisection, streamed, `slice.ts readLinesBefore`), ledgers count only behind a whole live read; forced 4 MB tail = same 1,204 hits, 60 MB in about 160 ms |
| 10 | Gaps HP estimate on the wiki line | Median from one side, summed `fights` named (`mergeGaps.ts:244-259`, `gapFight.ts:52`) | Line overstated its sample | fixed, `archive-merge-misc`: `hpFights` carries the median's own count; swings join as the max |
| 11 | Buffs learned durations | Newest stretch's summary only (`mergeBuffStats.ts:137-140`) | 305 spells; honest, `n` not lifetime | left: medians do not add; needs an engine duration histogram (BRANCH_NOTES, Buff durations) |
| 12 | Gaps `seen` per domain | Max of sides, not union (`mergeGaps.ts:356-368`) | No screen reads it | left: the union needs names the fold does not serve; a sum counts a name in three logs three times |

## Checked and fine

- Loot rows (`mergeLoot.ts`), kills/bosses (`mergeKills.ts`), levels and AA (`mergeLeveling.ts`),
  turn-ins, crafting (`olderSpans` summed), bazaar (`prices` kept), gaps rows, `*.buckets.json`
  (totals, placed once per segment), `*.factions.json` ledgers (events).
- Seams: no overlap between segments and the live log; the `backed-up` twin is never shown.
