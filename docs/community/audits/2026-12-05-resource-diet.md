# Resource diet: CPU, GPU and disk beside the game (2026-12-05)

The owner (2026-12-05), word for word: "lets reduce CPU, GPU, and SSD/HDD usage as much as possible
without losing performance or functionality please".

What the app costs the PC while EverQuest runs, measured per process, ranked, the two fixes that were
clearly safe, and what is left with a size. Other helpers owned, and this page does not cover: the drop
upload's reads and its state file (`perf-check-1205`), the engine's resist-ledger and message-overlay state
writes (`engine-state-writes-1205`), the fold checkpoint (`engine-checkpoint-1205`) and engine slow-stretch
logging (`small-fixes-1205`). Earlier audits this builds on: [2026-12-03-efficiency-review.md](2026-12-03-efficiency-review.md),
[2026-11-06-whole-app-review.md](2026-11-06-whole-app-review.md), [2026-10-20-performance-review.md](2026-10-20-performance-review.md).

## Answer

- The companion as a whole uses about 17-25% of one core (1-1.6% of this 16-thread PC) while the owner
  plays (the coordinator's 20-minute sample: 21.6%), and 0.24% of the GPU. EverQuest uses 86% of a core and 5% of the GPU. Nothing in the app is a
  large share of the machine; the levers below are each a few percent of one core.
- The biggest single cost in play is the **cursor ring** (Cursor overlay): about 13% of one core while the
  mouse moves (GPU process +6%, the ring's renderer +4%, main +3%), to move a 26 px circle across a
  2560x1440 transparent window. Left as an M (C1): a ring-sized window moved by main would draw no frames.
  Built the same day (C1 below): renderer + GPU process about 17% of a core to under 1%, main +4%.
- **Disk**: the engine's two state files are about 380 MB an hour (another helper's). The app's own disk
  writes are about 20 MB an hour, most of it the Gaps save of the attached character (2.1 MB every ten
  minutes, C4). The "122 MB/h" main writes and "33 MB/h" the GPU process writes in Task Manager-style
  counters are almost all **pipe traffic between processes**, not disk (section D).
- **Fixed** (B): every spinner now only turns (no main-thread repaint per frame), and the meters, stat line,
  Overview and Pets tab no longer receive the 150 classified log lines in every combat answer (half of an
  overlay meter's answer, two thirds of the Overview's).

## How it was measured

Two instruments, neither of which touches the owner's running app:

1. **The owner's live dev app, read only** (2026-12-05, 15:02-15:35, the owner playing; dev build, perf HUD
   on, cursor ring on, nine overlays: toast, fight, respawn, xp, events, alertBanner, conCard, gaps, quests).
   Per-process CPU time and I/O counters (`Win32_Process`), GPU engine utilisation per process
   (`\GPU Engine(*)\Utilization Percentage`), a one-second log of mouse movement (`GetCursorPos`) beside each
   process's CPU for 4 minutes, and a 30-minute `fs.watch` over the userData folder and the EQ `Logs` folder.
   The coordinator ran a 20-minute sampler at the same time (`sample-resources.ps1`, read only).
2. **`tests/e2e/resourceProbe.mts`** (new, a probe and not a spec): the production build, hidden (`EQ_E2E`),
   on a copy of the last 30 MB of the owner's log, with the same nine overlays and the Overview tab. Phase
   IDLE (log quiet, 60 s), then phase BUSY (the busiest 60 s of the log, 2,973 real lines, replayed at their
   own pace with fresh timestamps). Per process: CPU, and per window its renderer's script time, style
   recalculations and layouts (CDP `Performance.getMetrics`), the pushes main sent it, what crossed IPC from
   main by channel (JSON size), localStorage writes, animation-frame callers, files written. `--trace` adds a
   4 s browser-wide trace naming what each window painted; `--main-profile` samples main's JS. Both add
   their own cost to the phase they run in (a trace put main at 28% of a core for that BUSY minute), so
   read them apart from the CPU columns.
   - TRAP, the GPU in this harness: the e2e launch adds `--disable-frame-rate-limit` (WORKFLOW.md, the
     hidden-window frame trap), so anything that animates draws as many frames as the GPU process can make.
     The probe's GPU-process CPU (96-101% of a core in BUSY) is that artifact, not a real-app number. Style
     recalculations and paints per second are the fair signal: in the shown app each one is a frame.
   - TRAP, `fs.watch` on Windows also fires when a file is only read (an archive segment whose time stamp
     did not move showed two "writes"). Check the file's mtime before calling it a write.

Run: `node --import tsx tests/e2e/resourceProbe.mts --log "<EQ>/Logs/eqlog_<Name>_<server>.txt" --out <file>`
(Node 24, `ELECTRON_RUN_AS_NODE` unset; the source log is only read, a copy is staged in a temp folder).

## A. What the PC pays, ranked

Live app (dev build, so the renderers run React's development build and read high), % of one core:

| Process | Calm minute (15:04) | 4 min of play (15:07-15:11) | Notes |
| --- | --- | --- | --- |
| main window renderer | 5.2 | 8.9 (10.4 while the mouse moved) | behind the game; computes the Gaps and Quests overlay feeds |
| main | 5.3 | 6.6 (8.0 moving) | includes the cursor poll, the perf HUD, IPC to 11 windows |
| GPU process | 3.5 | 3.3 (4.7 moving, 0.5 still) | 0.12-0.24% GPU 3D; dwm 0.5% |
| cursor ring renderer | 1.3 | 1.8 (2.7 moving, 0.0 still) | the one renderer whose CPU follows the mouse alone |
| engine | 0.5 | 1.4 | 3.2 over the coordinator's 20 minutes |
| each other overlay | 0-1.0 | 0-2.2 | the Gaps/Quests overlay windows the largest |

What moves with the mouse (least squares over the 240 one-second rows, per 40 cursor moves a second):
GPU process +60 ms/s, cursor ring renderer +38 ms/s, main +32 ms/s, about 13% of one core in all. The
mouse moved in 152 of the 240 seconds (EverQuest's mouse-look moves the cursor constantly).

Probe (production build, hidden), % of one core:

| Process | IDLE | BUSY | What it was doing |
| --- | --- | --- | --- |
| main window renderer | 0.3-0.5 | 11.9-15.7 | 43-57 style recalcs/s: the "Looking up this mob…" spinner repainting every frame (trace: 658 paints in 4 s) |
| main | 1.5-1.9 | 2.1-3.1 | IPC replies: 15.4-19.5 MB/min of JSON to the windows in BUSY |
| engine | 0.1-0.3 | 2.1-2.2 | |
| fight / xp overlays | 0.3 / 0.0 | 0.5 / 0.3 | one combat answer and one module batch a second each |
| other overlays | 0-0.8 | < 0.1 | the toast's 0.6-0.8 idle is the fresh-install introduction card |

What crossed IPC from main in BUSY, per minute: `combat:snapshot` replies 12.3-14.7 MB, `module:getSnapshot`
3.0-4.8 MB, everything else under 20 KB. A combat answer to an overlay meter was 28.2 KB, of which the 150
classified lines (`recent`) were 14.0 KB; the Overview's (with its DPS-curve timeline) 22.7 KB at the end
of a short fight and, derived from the BUSY totals, about 200 KB in a long one (the timeline ring holds up
to 8,000 events).

Disk, live app, 30 minutes (one app restart inside it), per hour:

| File | Writer | Per hour | Owner |
| --- | --- | --- | --- |
| `resist-ledger.json` (19 MB) | engine | ~16 rewrites, ~300 MB | engine-state-writes-1205 |
| `message-overlay.json` (4 MB) | engine | ~20 rewrites, ~80 MB | engine-state-writes-1205 |
| `gaps-characters/<char>.json` (2.1 MB) | main | 6-8 rewrites, 13-16 MB | this page, C4 |
| `everquest-companion-progress.json` (108 KB) | main | 18 rewrites, 2 MB | fine (write-behind since 12-03) |
| `Local Storage/leveldb` | main (storage) | under 1 MB | fine |
| `slow-reads.log` | main | 52 appends, 20 KB | capped at 256 KB |
| GPU shader caches | GPU process | about 1 MB per launch, near nothing after | fine |

## B. Fixed

| What | Before | After | How proved |
| --- | --- | --- | --- |
| Every spinner only turns: the theme gives `MuiCircularProgress` `disableShrink` (`theme/theme.ts`). The spinner's growing arc (`stroke-dasharray`) repainted the page on the main thread every frame; the turn is a compositor transform. The overlay windows have no theme provider, so the one overlay spinner (an item card loading on hover, a moment) keeps MUI's default. | Probe BUSY, main window: 43-57 style recalcs/s; trace: the page painted 179 times/s, the mob-lookup spinner 164 of them | 2.3 style recalcs/s; the page paints 2.3 times/s, the spinner 0.3 | probe runs, 4 before and 2 after; same spinner, same speed, constant arc |
| Combat answers without the log lines for callers that never draw them: `SnapshotOpts.recent: false` (app-side, `shared/combatAsk.ts`, applied after the shared engine read in `serveShim.ts`). The meters, heal meters, swing and stat line overlays (`useOverlayCombat`), the Overview and the Pets tab ask for it; the Combat tab keeps its processing log. | overlay meter answer 28.2 KB, Overview 22.7 KB | 14.2 KB (-50%), 8.7 KB (-62%) | `tests/combatAsk.test.mts`; sizes measured on the owner's log through the real IPC |

What the first fix is worth in the shown app: the trunk trace puts a main-thread frame of that page at
about 1.2-1.5 ms (begin frame, style, paint, commit), so a spinner on screen at 60 Hz cost the window's
renderer about 7-9% of one core plus a raster of its tile in the GPU process every frame; now each frame is
a compositor transform only. Derived, not measured in a shown window. Do not read the probe's after-row GPU
numbers as a regression: with the main thread no longer holding it back, the harness's unlimited frame rate
lets the turning spinner draw about 5,000 frames a second (and the renderer's pipe counter climbs with it);
at the display's rate it is 60.

What the second fix is worth in the owner's play: the fight overlay asks once to four times a second in a
fight, so main clones and the overlay decodes 14 KB less each time, and main's "write" counter (D) drops by
the same. Equal answers also compare equal more often now (`recent` changed with every line), so the
Overview's hold-same feed skips more redraws.

Gate on the branch: `npm run typecheck`, eslint on the changed files, `tests/combatAsk.test.mts` (3), the 11
unit files that name a changed file (116 pass) and the 50 that scan the source tree (638 pass); e2e
`combat-dashboard`, `overview`, `overlay-sync`, `stat-line-overlay`, `pets-tab`: 5/5 green first time.

## C. Left, with size

1. **Cursor ring as a small moving window** (M). **Built 2026-12-05** (branch `cursor-ring-diet-1205`;
   BRANCH_NOTES, cursor ring section, "Follow window and the move cap"; requirements `cursor-ring.md`): the
   shape alone follows in a ring-sized window moved by main, and every overlay moves at most 60 times a
   second (it drew about 112 frames a second on the owner's PC). Measured with a new probe,
   `tests/e2e/cursorRingProbe.mts` (the app's own ring code, the EQ window faked off screen, a synthetic
   pointer): added CPU while the pointer moves, ring renderer 6.8 to 0.4-0.7% of a core, GPU process 10.9
   to about 0, main about 0 to 4.2-4.6 (a `setBounds` is 359 us of main's CPU); with the crosshair, which
   keeps the covering window, 6.5 to 5.8 and 10.7 to 7.4 (30 a second: 2.7 and 2.5). The text below is the
   proposal as it was written. Today one transparent window covers the whole EverQuest
   window and the ring moves inside it by CSS transform: every mouse move is a renderer frame and a GPU
   compositor frame of a 2560x1440 surface, about 13% of one core while the mouse moves. A window the size
   of the ring, moved by main with `setBounds` on each sample, draws nothing at all per move (the window
   manager moves pixels it already has) and should lag no more (one composition, not a renderer frame then a
   composition). The crosshair and the trail need the big window and would keep it. Risks: the owner's
   "can't feel like it's lagging" rule, topmost order, the ring's edge clipping. Needs a mockup and the
   owner's eye before building.
2. **The Overview's DPS curve reads the whole fight timeline every second** (M). Up to 8,000 events, about
   200 KB per answer in a long fight, only to be binned into a curve. An engine option that serves the
   binned series (or the last N seconds) would make it a few KB. Only while the main window is shown on the
   Overview (a hidden window does not poll).
3. **The Buffs tab's "unknown duration" bars** (S). An indeterminate `LinearProgress` animates `left` and
   `right`, which is a layout and a paint every frame for each such buff while the tab is shown. A static
   bar (the caption already says "unknown duration") would cost nothing. A look change: owner's word first.
4. **Gaps save of the attached character** (S). **Built 2026-12-05** (branch `gaps-save-diet-1205`;
   BRANCH_NOTES "Gaps save: only what changed"; requirements `gaps-tab.md`), without the 30-minute
   cadence: the attach's first save writes the file whole as before; every later save appends what changed
   to `<id>.json.journal` (the engine's journal format), folded in at half the file or the next attach.
   Replayed on the owner's log (114 ten-minute saves, about 19 h of play): 201 MB to 7.3 MB written
   (about 10.6 to 0.4 MB an hour of play), the same 2.1 MB per launch, every read-back byte-equal, about
   +1 ms of main-thread CPU per save; reading a saved character 6.5 ms to at most 18 ms. Harness sources:
   `2026-12-05-resource-diet/gaps-save-*.txt`. The text below is the item as it was written.
   2.1 MB every ten minutes during play (13-16 MB an hour);
   every save is skipped when nothing moved, but in play something always has. Every 30 minutes (the switch
   and quit saves stay) would cut it to about 5 MB an hour; the cost is a rare con older than the consider
   ring's last 50 mobs waiting up to 30 minutes for the Zone & loot overlay on another character.
5. **The overlay meter asks for 30 recent fights every second** (S-M). `segments` is 6.9 KB of the 14.2 KB
   left; the fight list is read only when the picker opens. Asking for 1 until the picker opens would halve
   the answer again, but the picker would open on a list one poll old.
6. **Not worth it, measured**: GPU shader-cache flags (`--disable-gpu-shader-disk-cache`) would save about
   1 MB per launch and recompile every shader at every start; the main window's tab view while hidden (the
   window already stops its combat poll when hidden, and the Gaps and Quests overlay feeds it computes are
   what the shown overlays draw); the perf HUD (opt-in, off by default); the presence watcher and hover
   sampler (measured 0.1-0.3% of a core in 2026-11; unchanged).

## D. What main's "122 MB/h" and the GPU process's "33 MB/h" are

`Win32_Process.WriteTransferCount` (what the coordinator's sampler and Task Manager's I/O columns read)
counts every write a process makes: files, pipes and sockets. Electron's processes talk over named pipes.

- **Main**: in the probe's IDLE minute main's counter rose 1,008 KB; that minute it wrote one 772 KB file
  (the Gaps save) and answered 233 KB of combat polls over IPC: the two add up to the counter. In BUSY its
  counter rose 4.4 MB a minute with no file written by main at all, while 15-19 MB of JSON went to the
  windows (the wire form is not JSON, so the counter and the JSON size differ). In
  the live app, the files main wrote (table above) come to about 20 MB an hour against 122 MB counted: about
  100 MB an hour is combat answers and module snapshots on their way to the overlays. Fix B2 halves the
  largest part of it (the fight meter's answers).
- **GPU process**: in the probe's IDLE minute it counted 2.8-3.0 MB with no GPU cache file changing; in the
  live app the shader caches changed about 1 MB around the restart and almost not at all after. Its counter
  is the command buffers and frame messages to the renderers and main. No flag or cache setting changes that
  without changing what is drawn; the cursor ring (C1) is the one that would.

## How to re-measure

- The probe, before and after a change, same log and options (above). Compare style recalcs/s and the IPC
  line, not the GPU-process CPU (the harness trap).
- The cursor overlay alone: `node --import tsx tests/e2e/cursorRingProbe.mts [--crosshair] [--out <file>]`
  (Node 24): the ring's added CPU per process and GPU time with the pointer still and moving, the page's
  frames, the window moves, and main's CPU per move. Its header says what it fakes and cannot see.
- The Gaps save, before and after: dump the engine's states at every ten-minute mark of a log with
  `2026-12-05-resource-diet/gaps-save-replay.rs.txt` (a knowledge-crate ignored test, `--release`), then run
  `gaps-save-replay.mts.txt` (MB written, read-backs), `gaps-save-cpu.mts.txt` (main-thread CPU per save) and
  `gaps-save-readtime.mts.txt` (read time against journal size) over the dumps. Each file's header says how.
- Live, read only: per-process CPU and GPU counters on the owner's app pids (the coordinator's
  `sample-resources.ps1` shape); a file's real writes by its mtime, not by `fs.watch` alone.
