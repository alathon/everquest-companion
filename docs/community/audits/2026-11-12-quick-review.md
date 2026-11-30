# Quick review, 2026-11-12

One hour, three read-only reviewers (overlays and rate math; `src/main`; commits since 2026-11-07),
each finding read against the code before it was fixed. Not reviewed: `store.ts`, `storeCache.ts`,
`storeFile.ts`, `windows.ts`, the overlay window management, `engineHost.ts`, the engine crates.

## Fixed (test.48)

- `MobCopyDialog.tsx`: `draft` (a new closure every parent render) was a memo dependency, so the
  page was merged again on each render and the whole page put back on the clipboard, over a field
  the player had just copied by hand. Read through a ref now. No unit test (a component).
- `progressionStats.ts`: five loops re-ran `lowerBound(col, t1)` on every pass. Hoisted.
  `rangeStats` over 50,000 exp and 50,000 kill samples: 8.34 ms to 5.82 ms per call.
- `shotIpc.ts` `catalogNames`: `Object.values` over the item catalog ran on every `known()` call
  before the cached list was returned (0.105 ms per call over 11,850 items). Now inside the `??=`;
  the list is `itemShotKeep.ts catalogNameList`, unit tested.
- `userSounds.ts`: `manifest.json` was written in place; a kill mid-write left a torn file that
  reads as empty, and the next import then dropped every earlier sound. Written beside and renamed.
- `tests/symbolicate.test.mts`: threw `ENOENT` when a dev launch left `out/renderer` with no
  `assets`; it skips now, so `known-reds.sh` passes in the main clone again.

## Fixed (2026-11-29, branch quick-fixes-1129)

Numbers in brackets are the ranks they had in the list below.

- (2) `rotate.ts writeJournal`: the journal is written to `rotation-journal.json.tmp` and renamed
  over, so a kill mid-write leaves the last journal whole; recovery removes a leftover temp.
- (6) `pictureInbox.ts`: `readCapped.ts readFileCapped` checks the size before the read (and the
  length after it); unit tested.
- (9) `HealMeter.tsx`: the memo is gone; the selector rows are built each render, as
  `OverlayMeter.tsx` builds its own.

## Fixed (2026-11-29, branch quick-review-rest)

Numbers in brackets are the ranks they had in the list below. Timings are synthetic, on the
owner's PC while in use, so ranges.

- (3) `lootRates.ts windowItemRows` / `windowLootTotals`: the walk starts at `firstLootAt(events,
  t0)` (moved here from `zoneHistory.ts`, which imports it). Last hour of a 50,000-row history:
  `windowItemRows` 0.07-0.10 ms to 0.014 ms, `windowLootTotals` 0.05 ms to 0.001 ms.
- (4) `XpOverlay.tsx`: `attributeSales` runs only while the coin row is on, in its own memo; the
  other rows never read the coin columns.
- (5) `progressionStats.ts`: `intersectSpans`, `subtractSpans` and `buildRows`' per-visit sums are
  two-pointer merges in `spanOps.ts`. `rangeStats` over 4,000 visits and 100,000 samples: `All`
  130-230 ms to 14-25 ms, one zone 30-140 ms to 14-17 ms. `tests/spanOps.test.mts` checks each
  against the old loops on random ascending disjoint inputs.
- (7) `gapImages.ts pagesMet`: a name's one page, when its title is qualified and it lists zones, is
  held to them; met only elsewhere it is no row (19 such names in `mobs.json`, `Avalanche (NPC)`
  among them). Placed nowhere, or a plain or zoneless page, the row stands as before.
- (8) `gaps_locs.rs record`: a `/loc` joins the nearest spot within 20 units; a tie keeps the
  first. Cargo test added.
- (10) `useOverlayModule.ts`: already fixed before this pass by `b5fc1306d` (2026-11-19): every
  hydrate bumps `asked` and only the newest answer lands, and a character change drops the held
  rows (`drop`, `dropOnNull`).

## Open, not fixed (ranked)

1. `respawnWatchList.ts respawnWithSharedName`: switching "shared name" on for a mob whose watch
   went away re-watches it without taking its kept typed number back and without the
   `RESPAWN_MAX_WATCHES` check (`respawnWithWatch` does both). The comment says the kept list is
   untouched on purpose; owner's call.
