# Efficiency review, part by part (2026-12-03)

The owner asked for "an efficiency review of the application part by part by many agents: data
format, speed and performance, etc". Eight reviewers worked read-only, one per part: the Rust
engine, the path from engine to screen, the main process, the bundled data, the live tabs, the
reference tabs, the overlays, and startup with the bundle.

**Before starting**, each reviewer read the earlier audits and left out what is already fixed:
2026-10-20-performance-review, 2026-10-26-perf-bench, 2026-11-06-fold-hot-paths,
2026-11-06-whole-app-review and 2026-11-27-deployment-size.

**Measurements** were taken on scratch copies of the owner's data: the 96.7 MB live log, the
learned `message-overlay.json`, the resist ledger, and 4 archive segments. Other reviewers ran
at the same time, so absolute times run high. Where a reviewer did not measure, the finding says
"plausible".

The lead spot-checked these against the code, and all of them hold:
- the spell DB boot loop
- renderer `minify` unset
- the import that pulls the mob list into MapPins
- the 400 ms tail read
- `VecDeque::clear` on old fights
- progression announcing on `lastTs`
- every cursor counting as combat activity
- `electronLanguages` and `compression` missing from electron-builder.yml

**Fixed the same day** by nine fix branches; see [Outcome](#outcome-2026-12-03) at the end for what landed, what was skipped and why. Effort: S under an hour, M a few hours, L a
day or more.

## Fix first (ranked by what the owner feels)

| # | What | Where | Felt | Effort |
|---|---|---|---|---|
| 1 | Boot spell-DB summary loops 2,020 spells × ~17k landing messages (~34M suffix tests): 1.5–3.6 s on main just after the window is created, grows with play (172 ms on a fresh install). Owner's 0.1.59 profile: window 678 ms, interface drawn 4,326 ms | `main/index.ts:268` → `appSpellDb.ts:128` → `data/messageOverlay.ts:487-511` `looksCastOnOther` | every boot | S: suffixes computed once, bucketed by last word; or run after `rendererHydrated` / dev only (it only writes log lines) |
| 2 | `progression` cursor moves every active second for `lastTs` alone. Every reader refetches: Overview (3 hooks), XP overlay, Stat line, MapPinsCrawl. With log history on, main re-merges it, giving 3.2 MB merged, ~10 ms merge plus ~4 ms clone out per window plus ~7 ms clone in per renderer. Recorded 10-20 and 11-06 #11, never built | `fold/src/modules/progression.rs:589-595`; `main/logArchive/history.ts:222-231` | every second of play | S–M: no cursor move on a clock-only advance (clients take `last_ts` from progress frames); memo the archived side |
| 3 | Log history merge rebuilds the archived side on every cursor move (cache keyed on live seq only): progression 14–52 ms vs 4.5 ms memoized, kills 9.6 vs 2.4, gaps 11.9 vs 5.3, met 11–21. About 20 modules are affected. Parsed segments stay in memory: 53 MB for 4 segments | `main/logArchive/history.ts:120-137, 222-231`; `shared/logArchive/mergeRules.ts:80-96`; `segmentStore.ts:47-82` | every second of play, raids, character switch | S–M: memo the archived accumulation per (context, module); respawn and combo read live, so they are the exceptions |
| 4 | Quest item watcher puts loot back on an always-mounted surface. Per loot push: ledger fold plus reconcile 11–14 ms, evidence 3–5, plan graph 13–28, `freshRows` sorting 11k rows | `features/quests/QuestItemWatcher.tsx:63-86`; `components/AppCelebrations.tsx:191-200`; `shared/quests/questLootWarn.ts:118` | every loot line, any tab, while the plan holds a quest | M: compute needs lazily when a fresh row arrives; track fresh rows by tail |
| 5 | Quests evidence and graph built three times (tab, overlay publisher, watcher), with a fourth reconcile in Loot. On the plan page with the overlay on: ~80–120 ms per loot line, plus 431–800 unwindowed graph nodes re-rendered. This is the "triple evidence build" left open in the release review | `features/quests/questProgressSeam.ts:71`, `useQuestEvidence.ts:37-66`, `questGraphHooks.ts:36-55`, `QuestOverlayPublisher.tsx:72-95` | per loot line | M: one per-window `kept()` store; one shared plan graph; skip the rebuild when plan items' counts did not move |
| 6 | Each `useFactionData` instance runs its own `factionsEvidence` ask, and main reads up to 32 MB of the log for each: 77–92 ms with a fresh faction dump, 236–272 ms with a 20-day-old one, blocking main 6–34 ms. Asked on mount, every 15 s on combat pings, and every 60 s. Quests made it always-on | `features/factions/useFactionRows.ts:203-245`; `main/factionsEvidence.ts:214` | stall about every 15 s during play | S–M: one window-level store with a single ask in flight |
| 7 | Every launch re-places archive buckets that are already placed: `readFileSync` of every stash (20 MB), then 19 MB `resist-ledger.json` and 4 MB `message-overlay.json` re-parsed once per stash. 431 ms, run before the engine attaches | `main/logArchive/engineBuckets.ts:187-224, 266-284`; `actions.ts:470` | every boot | S: mark the stash placed; or parse each engine file once |
| 8 | Engine state save every 60 s rebuilds, serializes and hashes the whole 19 MB ledger and 4 MB overlay before comparing: ~200–250 ms on the ingest thread, even when unchanged. Grows with the ledger | `engined/src/foldsink.rs:290`; `engined/src/state.rs:148-176` | meters, alerts and reads pause once a minute | S: dirty-revision counter, skip when unchanged; M: build only the folded character's bucket, or write on a worker |
| 9 | Engine tail reads the file only every 400 ms, even mid-fight; line-to-fold p50 230–305 ms (the 10-26 audit measured 108 ms) | `engined/src/ingest/nap.rs:98`; `ingest.rs:1130` | every live line: alert sounds, con cards, swing timer 0–400 ms late | S: 25–50 ms while lines flowed in the last 3 s |
| 10 | Renderer, main and preload are not minified. electron-vite 6 defaults to `minify: false` (since 259e0bfec, 10-29) and the config does not override it. Main window JS 11.3 → 6.8 MB; the react-dom chunk every overlay loads 552 → 217 KB | `electron.vite.config.ts:125` | per-window memory, install size; small time gain | S (watch for code that relies on function names) |

## By part

### Engine (Rust)

- **Full re-fold at every launch** (`engined/src/ingest.rs:942-974`). The 96.7 MB log goes live
  in 8.8–9.5 s. Combat is ~50% of the fold, buffs 13%, resist 12.5%. The owner's `slow-reads.log`
  shows 33–36 reads refused with "engine is still folding" at each start.
  - No checkpoint, by design: the creator removed it, and the log archive is the planned answer.
  - Fix S: suggest archiving past a size threshold.
  - Fix L: fold combat on a second thread.
- **Engine memory grows per fight and is never compacted** (`fold/src/combat/lifecycle.rs:244-252`).
  It idles at 491 MB after the big log, against 169 MB on a tiny log. History is uncapped (2,396
  fights).
  - Old fights' `events.clear()` keeps the `VecDeque` buffer allocated. Plausibly tens to about
    150 MB.
  - Fix S: assign `VecDeque::new()`, and cap markers at the same point.
  - Fix M: shrink old fights to their summary plus what the drill-down needs.
- **The `messageOverlay` snapshot** (~1 MB, 17.5 ms engine build) re-announces on almost every buff
  landing. Only matters with the Buffs diagnostics panel open. S.
- **An NDJSON line is still written for every event** although no live sink reads it. About
  80–250 ms per 68 MB log. Open since 11-06 #16b. M.
- **Session attach** parses 19 MB plus 4 MB of state and clones every row into the store
  (`state.rs` `read()`, `resist/ledger_file.rs:337`). Plausibly 100–250 ms. S/M.
- **Embedded JSON in the binary:** `spells.json` is embedded 3 times (`eqlog/src/spelldb/mod.rs:227`,
  `fold/src/combat/spellfacts.rs:50`, `fold/src/modules/gaps_keys.rs:147`) and `messageOverlay.baseline`
  twice. `mobs.json` and `quests.json` are pretty-printed. About 6 MB of the 29 MB `engined.exe`
  could go. Disk only; the installer's compression removes repeats. S–M: one owner crate per file,
  minified in `build.rs`.
- **Fine:** parse runs at about 1 µs per line. Module snapshots are memoized. The second connection
  is unaffected by big reads. Idle back-off is 0.03% of a core. Not slower than the Nov-7 trunk.

### Engine to screen

- **Any module cursor counts as combat activity** (`main/dataServer/serveDeltas.ts:117`,
  `combatPoll.ts:126-128`). A chat line keeps the meters polling at 1–4 times a second for 30 s,
  instead of once every 10 s. Each poll is a fresh engine build. Fix S–M: ping on a real `combat`
  cursor only.
- **Wiki Gaps overlay feed** (`features/gaps/useGapsData.ts:195-203`). Its 15 s hold throttles the
  derivation, but `useModule` still fetches gaps (1.9 MB merged), loot, kills and consider on every
  move. Fix S: hold at the subscription (`useModule(id, { holdMs })`).
- **Every module cursor goes to every module-reading window** as its own IPC message
  (`serveDeltas.ts:94-97`, `worldRebuilt.ts:30, 80-85`). That is an estimated 360–720 sends a
  second in a raid with 9 overlays. Fix S–M: one batch per beat per window, holding only the modules
  that window watches.
- **Combat answers re-sent whole** 1–4 times a second (`useOverlayCombat.ts:50`,
  `useOverviewCombat.ts:50`, `useCombat`). The `combat.live` diff view exists but has no product
  reader. These are 10-20 #4 and 11-06 combat row 10, never built. M.
- **The main window's own engine connection** gets every broadcast but only uses `spells.search`.
  Never noticeable. S.
- **Main parses every engine reply, then clones it** into each window. Forwarding raw text for the
  modules main leaves untouched would save ~8 ms per 1 MB read. M.
- **`wantsLiveZone`** (`serveShim.ts:291`) may never settle when live progression is capped or has
  no zone line. Every kills read would then wait on an extra full progression read. Plausible, not
  confirmed.
- **`slowReads.ts:41`** records only op and time. The owner's log has 454 slow reads: live module
  reads took 1.4–8.4 s on 12-01 and 12-03, which is why panels show "Reading log…". Fix S: record
  the module, the reply size, and the engine-wait vs merge vs clone split. On the engine side, add
  an ingest turn-time histogram to `perf.snapshot`. Do this before guessing at those stalls.
- **Fine:** `moduleStore` coalescing, `inFlight` joins, shared engine answers, loot append frames,
  and preload listener removers.

### Main process

- **Sliders write the whole settings file on every input event** (`main/storeCache.ts:73-78`).
  The senders are `BgAlphaSlider`, `CursorRingSetting`, `VoiceSetting` and the trail and crosshair
  sliders. One write costs 8.2 ms with fsync, so a 1 s drag blocks main for 250–500 ms. Fix S:
  write-behind with a flush on quit, or commit on release.
- **All-characters Gaps** (`main/gapsCharacters.ts:110-205`) re-parses ~32 MB of segments every
  time the attached character's 10-minute save changes the cache key. That is a 150–250 ms stall
  roughly every 10 minutes, opt-in. Fix S: read through `segmentStore`, and leave the attached
  character out of the key.
- **Drop-observations drain** (`main/dropObs/service.ts:131-201`) re-reads loot, progression and
  kills every 30 s with nothing new. Opt-in; the owner has it off. Plausible 20–60 ms. Fix S:
  skip when the seqs are unchanged.
- **Dump discovery** lists the whole EQ root (3,257 entries) for every lookup, three times per
  `outputStatuses` (`main/outputs/discovery.ts:33-49`). 2–6 ms per tab switch, warm. Fix S: memo,
  invalidated by `subscribeOutputDir`.
- **Put back and launch recovery** read and copy whole joined logs (hundreds of MB) synchronously
  (`main/logArchive/joinLive.ts:108-133`). Rare, but freezes every window for seconds. S–M: streams.
- **Fine:** store read cache, window bounds debounce, pointer and hover timers only while needed,
  presence worker, chokidar root watch, bounded caches.

### Bundled data

- **Main inlines 17.6–18.4 MB of JSON** and parses it all before `ready`: items 10.2 MB, mobs
  3.9 MB, resistBaseline 1.1 MB, spells, quests, messageOverlay.baseline, pageEra.
  - Cost: ~170 ms of time to window, and ~105 MB of heap. V8 also keeps the source text: 61 MB
    embedded against 40 MB read from a file, for items alone. Still open since 10-20 #8.
  - Blocker: `itemLookup.ts:149-163` `heldProcSpells` walks the whole items corpus at engine attach
    (`dataServer/appKnowledge.ts:55`).
  - Fix M–L: ship the corpora as files read on first use, and build a small table of the ~1.7k items
    with effects at build time.
- **Non-Latin-1 characters** in the bundles (~3,250 each in main and renderer, mostly `—`) make V8
  hold whole scripts at 2 bytes per character. About 21 MB of main heap and 6 MB of main-window
  heap. Fix S: ASCII output, or a post-build escape. Measured under Node only.
- **items.json:** `exaltationSlots` is empty on all 11,877 items, and empty `stats` arrays add up
  to 738 KB. `races:["ALL"]` appears 11,074 times. Dropping these takes 9.04 → 8.13 MB and parse
  65 → 53 ms. S, with the defaults restored in `itemsDb.ts`.
- **mobs.json as tuples:** key names are 825 KB of 3.53 MB. `name === page` on 5,426 mobs, and
  `image` can be derived on 6,315. That gives 2.54 MB (−28%). S–M, using the `questPackPlugin`
  approach.
- **resistBaseline.json:** `firstTs` and `lastTs` are 0 on every row, `family` is "cast" on 94%,
  and `debuffs` is "" on 80%. As tuples it goes 969 → 377 KB (−61%). S.
- **Release notes** (~250 KB) ride in the main window's boot chunk because
  `features/whatsnew/session.ts:28` imports `latestReleaseVersion`. Fix S: a tiny module that holds
  only the version.
- **Fine:** the quest pack's three files are lazy. JSON ships as minified `JSON.parse` strings. No
  source maps ship. No items corpus in the renderer. slayerData and guideHistory are lazy.

### Startup and bundle

- **`electron-updater` and `tesseract.js` load at module top level** (`main/updater.ts:143,177`,
  `main/shot/ocr.ts:10`). That is 180–190 ms warm (159 files) and up to ~1.9 s cold, before the
  window. Fix S: `await import()`, a few seconds after `ready-to-show`.
- **About 25 of 35 tabs imported eagerly** (`App.tsx:29-65`). The main window loads 11.3 MB of JS
  in 41 files, including mobs.json at 3.9 MB, quests.json at 570 KB (which undoes `questData.ts`'s
  dynamic import), and the release notes.
  - mobs is pinned through three paths:
    - `lib/itemSources.ts:33`
    - `mobs/mobSearch.ts:34`
    - `AppCelebrations > useProgress > poskyDroppers > mobSearch`
  - Without mobs, the main window's JS heap goes 24 → 11 MB. Recorded 10-20 #8, still open.
  - Fix M: `React.lazy` per view, and mobs behind `import()`.
- **Overlays are created in the same tick as the main window** (`main/index.ts:356-358`; the comment
  says "Deferred"). With 9 overlays, 10 renderers boot together. Fix S: create them on
  `ready-to-show` or `rendererHydrated`. Plausible, not measured.
- **Empty `#root` until React renders.** A static CSS skeleton in `index.html` would make the
  window feel faster. S.
- **`chokidar` and `electron-store`** are bundled into main and also listed in `dependencies`, so
  they ship twice (~0.6 MB). Fix S: move them to devDependencies.
- **Not open:** `electronLanguages: [en-US]` and `compression: maximum` from 11-27 were declined
  by the owner on 2026-11-28 (plans/2026-10-28-open-items.md: keep language packs; maximum
  compression slows extraction). This review listed them as open by mistake.
- **Fine:** MUI icons are path imports. No duplicate heavy libraries. The userData seed is
  stamp-gated. `provisionPacks` and the engine spawn come after the window. Overlay kinds are lazy.

### Overlays

- **Zone & loot overlay** (`overlay/ZoneLootOverlay.tsx:139, 331, 334`) re-renders its whole tree
  every second for the rest of the zone visit after the first kill. Each tick re-runs
  `lootCounts(loot)` over the ledger (2.5–3 ms at 12k rows) and `zoneLootView`. It also re-reads
  `kills`, `respawn` and `consider` on every kill. Fix S: memo both, move the clock into a small tag
  component, and drop past `killedAt` entries.
- **Map pins overlay parses the whole mob catalog** (~4.1 MB chunk, 71–81 ms, ~25 MB heap) because
  `features/maps/mobPins.ts:41` imports `sourceItemKey` from `lib/itemSources` (which imports
  mobs.json). The overlay already gets a slim catalog from main. `AreaCircle.tsx:7` pulls MUI and
  emotion (~85 KB) for `alpha()`. Fix S: import from `shared/itemSources`, and use a local rgba
  helper.
- **XP and Stat line overlays:** see Fix first #2. They fetch 0.55–0.75 MB of live progression every
  active second and then discard it via `sameButLastTs`. A stopgap until #2 lands: limit overlay
  re-reads to one every ≥10 s.
- **Con card, toast and banner** re-render 10 times a second for a card's whole hold
  (`cardQueue.ts:104,218`). The con card forces a layout read on each render (`ConCardOverlay.tsx:136`).
  `backdropFilter: blur(6px)` in a transparent window blurs nothing (`ConCard.tsx:422`,
  `ToastCard.tsx:328`, `BannerLine.tsx:102`). Fix S: one timeout to the next deadline, and drop the
  blur.
- **Swing overlay animates `width`** (`SwingOverlay.tsx:76`), which costs layout and paint every
  frame. Fix S: `transform: scaleX()`.
- **Parked overlays** (opacity 0 while the game is not in front, `windows.ts:1014-1027`) are never
  told. Reads, activity pings and 1 Hz clocks go on. Fix M: send a park/unpark message.
- **One window per overlay:** merging them would break click-through, focus and bounds. Not
  recommended; cutting each window's work is the lever.
- **Fine:** no timer re-asserts topmost or bounds. The pointer watch runs only while captured. The
  hover hit test runs on the worker. The cursor ring is opt-in. Closed overlays are destroyed.

### Live tabs (render)

None of these were measured; the costs are estimated from component counts.
- **Overview re-renders every widget on every combat poll** (`features/overview/overviewWidgets.tsx:130`
  is not memoized, `OverviewView.tsx:183, 265`). That is ~400–600 MUI components per tick.
  `useRecentKills` (`useRecentKills.ts:36`) rebuilds each second because progression moves. Kill
  rows are keyed with the index (`RecentKillsCard.tsx:155`), so all 25 rows remount on each kill.
  Fix S: `React.memo` on the widget, `snap` passed only to dps, target and dpsCurve, and a stable
  key.
- **Combat log remounts all 150 lines per poll**, because the key includes the index of a sliding
  window (`features/combat/ProcessingLog.tsx:81`). Fix S: a stable key, and a plain div instead of
  `Box sx`.
- **The Leveling tab re-renders whole every active second** (`LevelingView.tsx:490-665`). This
  includes `windowItemRows` over 11k loot rows. `NewAtLevelPanel`, `BestSpellsPanel` and
  `AaLedgerPanel` are not memoized. Fix S: `React.memo` on them, and throttle progression to ~5 s on
  this tab.
- **`lib/Tooltip.tsx:40`** mounts a full MUI Tooltip on every anchor (~130 sites; Character has
  ~700). Fix M: mount on first hover. Plausible.
- **`useWindowedRows`** (`lib/useWindowedRows.ts:195`) sets state on every scroll pixel. Fix S:
  keep the value in a ref, and set state only when the start row changes.
- **Combat Timeline** redraws up to 5,000 SVG ticks a second in a live fight
  (`TimelineChart.tsx:157`). Fix M: canvas, or one path per lane. Plausible.
- **Timers rows re-render in full each second** (`RespawnRowBar.tsx:380`). Fix S: memo the static
  part.
- **A settled fight still re-renders Combat and Overview on every identical poll** (no revision on
  `CombatSnapshot`). S–M.
- **Fine:** `moduleStore` bail-out, `useSecondsClock` gating, Buffs clock scope, windowed
  Achievements and Buffs durations, `ViewContentMemo`.

### Reference tabs (compute)

- Fix first #4, #5 and #6 (Quests watcher, triple build, faction evidence) are this area's main
  findings.
- **Wishlist and Planner** run the full `useProgress` to get two inputs
  (`features/planner/plannerProgress.ts:97-102`), costing 11–14 ms per loot push. Fix S:
  `useHeldProgress` plus `useLootHistory`.
- **Quests list rebuilds its indexes on every visit** (`QuestBrowse.tsx:101-114`): `questFacets`
  7–27 ms and `questZoneIndex` 8–19 ms. Fix S: `kept()` on stable inputs.
- **Watcher loads all quest data at startup** when the plan holds a quest
  (`AppCelebrations.tsx:191-200`, `questData.ts:28-46`): 4.3 MB of JSON, `loadQuestPack` 70 ms and
  the first graph ~35 ms. Fix S: mount on idle, or on the first live loot.
- **Ownership readers rebuild** because `lootedNames` is a new array on every loot push
  (`gear/gearData.ts:295-302`). Plausible, a few ms.
- **Fine:** per-keystroke searches (spellbook, gear, mobs at 1–5 ms, quests at 0.5–1.4 ms, wishlist),
  mobs zone roster cache, loot `kept` folds, the tradeskill book fetched once, windowed maps.

## Suggested order

1. **Quick wins, S each:**
   - Fix first #1, #7, #9 and #10.
   - The MapPins import.
   - Updater and tesseract loaded lazily.
   - Slider write-behind.
   - The two electron-builder settings.
   - The combat-log and kills keys.
   - The `slowReads` module tag.
   - The engine dirty-flag on the state save (#8).
2. **The `progression` clock pair, S–M:** #2 and #3. Together they remove most of the per-second
   load across main, the engine and the overlays.
3. **Quests, M:** #4, #5 and #6, as one piece of work with its own branch.
4. **Bundle shape, M–L:** lazy tabs, mobs behind `import()`, main corpora as files, data format
   trims.

## Outcome (2026-12-03)

Nine fix branches, each validating its findings against the code first, then fixing only the ones
that still held. All merged into `main_community` the same day after review. The two engine-facing
branches (pipe and progression) were merged and gated together first, because they interact.
Measured numbers below come from the branches' own runs on copies of the owner's data.

**Fixed**

| Part | What landed | Measured |
|---|---|---|
| Startup | Spell-DB summary: tails bucketed once, verdict first, printed 3 s after the window | 2.9–3.4 s → 67–138 ms; identical output (test vs the old loop) |
| Startup | Archive bucket check at launch: placed stashes not read, each engine file parsed once | 0.6–1.2 s → 0.13–0.17 s |
| Startup | Renderer minified (main and preload left unminified for readable error-log stacks) | main-window index 5.87 → 2.89 MB; react-dom 566 → 219 KB |
| Startup | electron-updater and tesseract.js required on first need; overlays created at the main window's first paint; static title-bar skeleton | |
| Progression | `logClock` module: a clock tick no longer moves progression's cursor | progression moves in 11% of active seconds instead of every one |
| Progression | History: archived side folded once per context, only the live join per seq | progression 12.6 → 3.8 ms, gaps 18.1 → 7.8, met 11.1 → 1.6; output identical |
| Engine | State save skipped on unchanged revisions | ~200 ms/min → 0.03 ms |
| Engine | Tail polls every 40 ms while lines flow, 400 ms once quiet | line-to-fold p50 182 → 22 ms; idle CPU unchanged |
| Engine | Old fights free their timeline ring and markers | 491 → 354 MB private after the 97 MB log |
| Engine | Attach moves parsed state instead of copying; each embedded JSON once | attach ~0.5 s faster; engined.exe 29.2 → 26.5 MB |
| Pipe | `combat` cursor: meters poll fast only on combat lines; cursors batched per window and filtered by each overlay's watch list; held Gaps feed reads; slow-reads.log names module, size and split; engine busy-stretch histogram; capped progression no longer re-asked by kills | |
| Quests | One progress fold, evidence and plan graph per window (graph reused while what it read is unchanged); item warning reads only new loot rows; one faction evidence ask per window; Planner/Wishlist narrow hooks; Quests list indexes kept; gear looted-names identity | a loot the plan cannot use ~20 ms → ~0 ms |
| Overlays | Zone & loot slain countdown in its own tag and memos; Map pins without the mob catalog or MUI; card queue one timeout per deadline, no blur; Swing scaleX | MapPins JS 4.7 → 0.9 MB |
| Live tabs | Combat log content keys; Overview widgets memoized and snap to 3 cards; Leveling charts on a 5 s throttle with panels memoized; Timers rows memoized; windowed rows per row; equal combat answers not redrawn | |
| Main | Settings write-behind (400 ms, 2 s cap, flushed on every exit path); all-characters Gaps via the segment cache; idle drop-obs steps skipped; dump discovery listing kept 2 s; Put back join streamed | a drag: 1 write instead of 20–60; Gaps miss 206 → 2–3 ms; Put back longest stall 0.3–0.6 s → ~30 ms |
| Bundle | Every tab lazy; mob catalog off the boot path; release notes with main's answer; items, mobs, resistBaseline, messageOverlay.baseline and pageEra as files read on first use; resist baseline as tuples | main-window boot JS 6.8 → 0.9 MB; out/main/index.js 21.7 → 5.3 MB; window created ~840 → ~420 ms, interface drawn ~2.2 → ~1.3 s |

**Follow-up, 2026-12-05.** The skip above still rewrote both engine files whole on every minute
that changed anything: 354 MB an hour of play on the owner's profile, 45-683 ms of the ingest thread
per write. Branch `engine-state-writes-1205` appends only what changed to a journal beside each file
(0.5 MB/h; 1-24 ms per write beat, on a writer thread for the disk part). BRANCH_NOTES, "Engine state
files: a journal beside each".

**Skipped, with the reason**

- Parked overlays told to pause: little gain (polls already idle at 10 s); every alt-tab back
  would show stale numbers and fire a burst of re-reads.
- Lazy `lib/Tooltip`: MUI's Tooltip changes the anchor's tree position, so mounting it on hover
  remounts the anchor (focus and field state lost, first hover needs a second move).
- Combat Timeline as canvas or one path: changes how overlapping ticks look.
- Main and preload minify: errors.log stacks and the error budget's `file:line:func` fingerprint
  read those lines.
- chokidar / electron-store to devDependencies: `publish-release.sh` checks for `node_modules/conf`
  in the asar; needs that check changed first (BRANCH_NOTES).
- electronLanguages / compression: declined by the owner 2026-11-28.
- Engine: minify embedded JSON via `build.rs` (breaks the binary-reuse stamp and engineStamp test);
  messageOverlay re-announce (served `updatedAt` moves per line; the 11-06 fix was reverted for it);
  lazy NDJSON (parity's byte-identity stream); shrinking old fights to summaries; no checkpoint.
- Pipe: `combat.live` diff reader (no product reader yet, M); renderer engine connection opt-out
  (needs per-frame-kind Hello change); raw passthrough; selector hook.
- Progression: dropping raw parsed segments (several readers use them at any time).
- Data: items.json and mobs.json trims (the engine embeds both and passes records on; a trim needs
  a matching engine-side restore). Build-time table of items with effects (the walk now runs after
  the window).
- Proposed, not applied: rolldown `output.charset: 'ascii'` plus dropping jsdoc comments in main
  and renderer (two-byte scripts to 0, main index.js 5.3 → 4.1 MB). It is a vite config change, so it
  needs a real `npm run dist` first (RULES 11).
