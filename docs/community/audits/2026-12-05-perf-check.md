# Performance check: the trunk against 0.1.64 (2026-12-05)

The owner asked: "do we have any performance hits from this or any other changes today?" This
compares `main_community` at `384c6eebc` with the `community-0.1.64` tag, and records the drop
upload stall found that day and fixed on branch `perf-check-1205`.

**Conditions.** EverQuest and the owner's dev app were running the whole time, so every timing is
noisy. Each measure ran at least three times, the two trees back to back (alternating, and for the
launches also in reverse order), at below-normal priority. The data is a scratch copy of the owner's
live log (99.1 MB, 1,145,999 lines), the archive segments, and `wiki-observations.json` (69,012
delivered IDs) with the password removed. The scratch copies were deleted afterwards. Medians are
given with the range in brackets.

**Today's merges looked at:** the faction evidence from the engine (`factionLog` module), the buff
conflict refresh on change only, the archive readers, the quest pack (serious bar, combines,
spellings, real names), the Wiki guide (lazy chunks), the multi-term Loot search (PR #24), the drop
upload pacing (trickle), and the spell hover and spell name cards.

## A. The trunk against 0.1.64

| Measure | 0.1.64 | Trunk | Verdict |
|---|---|---|---|
| Engine fold, whole log (`parity --stages`, fold row) | 12.7 s [8.4-13.2] | 11.7 s [9.3-27.5] | same (noise; the 27.5 s run overlapped game load) |
| Engine peak memory, same run | 465 MB [464-467] | 465 MB [464-466] | same |
| `factionLog` module's share of the fold | (none) | 43-54 ms, 0.5-0.6% (289 ms in the slow run) | new, small |
| Main window first load (JS, static closure) | 941.2 KB, 26 files | 941.9 KB, 26 files | same |
| Overlay window first load (JS) | 251.6 KB, 4 files | 251.6 KB, 4 files | same |
| All renderer JS (lazy included) | 10.35 MB, 334 files | 14.10 MB, 352 files | +3.76 MB, all lazy: the 16 Wiki guide chunks (3.85 MB), loaded only when a quest's guide opens |
| Quests tab chunk | 143.0 KB | 163.2 KB | +20 KB (guide, serious bar) |
| `out/main` | 30.61 MB | 30.67 MB | same |
| `app.asar` (installed 0.1.64 vs that day's 12:41 dist) | 48.76 MB | 52.64 MB | +3.88 MB (the guide chunks) |
| Installer | 138,336,561 B (release asset) | 139,241,173 B (that day's dist) | +0.9 MB (+0.65%) |
| Launch to the main window (hidden e2e app, 5 runs each) | 1.33 s [0.93-38.3] | 2.13 s [1.15-20.0] | same (noise: one run each waited 20-38 s on the machine) |
| Startup profile: window created / renderer hydrated | 275 ms / 1.32 s | 337 ms / 1.42 s | same within noise |
| Launch to engine serving, 99 MB log (9 runs each) | 26.1 s [15.9-50.5] | 28.0 s [16.6-44.3] | same: paired differences ran from -16 s to +28 s with the game loading; no startup file of main changed, and the engine's fold is the same (above) |
| Idle CPU, every app process (30 s) | 0.52% [0.17-0.72] | 0.23% [0.20-0.37] | same |
| Idle CPU, main / engine (CPU s in 30 s) | 0.19% / 0.13 s | 0.19% / 0.02 s | same |
| Memory (working set): app processes / main / engine | 958 / 221 / 424 MB | 954 / 228 / 426 MB | same |
| Play, 40 s of real lines: CPU of every app process / main / engine (CPU s) | 10.9% / 0.63% / 8.3 s | 10.5% / 0.68% / 7.0 s | same |
| Play: main's worst lag | 93 ms [54-1275] | 134 ms [58-2371] | same within noise: the 1.3 s and 2.4 s spikes were both trees' last run, the same minutes |
| Idle: main's worst lag | 104 ms [22-233] | 91 ms [20-780] | same |

How the launch rows were taken: `appProbe.mts` (below) launches the tree's hidden e2e app
(`launchOnFixture`, release engine, out-e2e build) on a copy of the owner's log, waits for the
engine's "serving" sentence, settles 10 s, samples 30 s idle, then appends the log's last 4,000
lines (re-stamped) over 40 s, 25 lines every 250 ms. A 20 ms ticker in main records its worst lag.
Keep log history is off in a fresh userData, so the archive merge is not in these rows.

## B. The drop upload stall: confirmed, and not the loot read

**What the owner's logs show** (installed 0.1.64, 12:04 to 12:28 that day, the coordinator's read of
`slow-reads.log` and `wiki-requests.jsonl`): 47 submits about 30.7 s apart, 28 main stalls of
500 ms or more (20.6 s frozen in 24 minutes); 16 of them 0 to 2 s after a submit (median 666 ms)
and 10 more 13 to 28 s into the cycle (median 726 ms).

**Where the time went**, measured on the same data with `dropStep.mts` (seven runs): one drain step
(read, build, filter, batch, two saves) took 1.18 to 1.33 s, and 1.22 s of it was `obsEvents`, the
build of every event from the whole ledger (45,540 loot rows with archives, 37,078 credited kills,
79,457 events): a sha256 (150 ms), the wiki titles (120 ms), the size check (170 ms) and the rest
per row. The loot read itself was small: parse 8.6 ms, history merge 0.4 ms once warm (168 ms the
first time in a launch), progression and kills 23 ms, `readyEvents` 32 ms, two saves 18 ms. So the
stall was not `serveModuleSnapshot('loot')` but rebuilding every event on every read.

**Two reads per cycle.** The drain built the events for each batch (the stalls just after a submit).
The card's status rebuilt them again whenever its 10 s memo was stale, and the title-bar item asks
every 30 s (the open card every 5 s): the stalls mid-cycle. That read went on with nothing waiting.

**Issue #20.** A player with "Send in the background" on, caught up, gets a read and a full rebuild
after every new loot or kill (the idle skip ends when a cursor moves) and then the next step after
the batch booked: a stall about every 30 s while killing steadily, sized by their whole loot and kill
history. The status read adds one every 30 s while the title-bar item shows. So it can be part of
the reporter's stalls (Badgley13 sends in the background). Their 0.1.64 log's 60.0 to 60.2 s cadence
matches the 60 s faction evidence ask (removed the same day, `log-read-once-1205`) more closely; both
causes are now gone.

**Fixed** on `perf-check-1205`, each proved equal to the old answer by tests:

| Fix | Before | After |
|---|---|---|
| `dropObs/eventCache.ts`: the events kept and extended only by the rows a read adds (exact prefix by value, same context, the clock deciding nothing differently; otherwise a full build), built in slices of 4,000 rows | a step 1.1-1.5 s (spikes to 4.7 s), three runs of seven steps | a step 38-119 ms, median about 55 ms; cold build 1.3 s total, sliced (`dropBeforeAfter.mts`) |
| The events memo keyed on the event cursors (loot, kills, roster) and the character, shared by the drain and the status, read again every 5 minutes | the status rebuilt every 30 s (title bar) or 10 s (card) | no read while no event cursor moved |
| `bookedIds` kept per state and topped up | `readyEvents` 21-24 ms | 11-15 ms |
| The state in three files: the whole file on a player's action and every 5,000 IDs, appended IDs, a small step file | 6.86 MB written a batch (two whole rewrites), 13-14 ms a save | 0.104 MB a batch, compaction included; 2.1-2.7 ms a save (`dropSaves.mts`) |

At the trickle's 120 batches an hour the writes go from about 820 MB an hour to about 12.5 MB.

Tests: `tests/dropObsEventCache.test.mts` (every answer equals `obsEvents`: only new rows built,
identical rows split across reads, the clock both ways, each context change, slicing, reads in
flight together, a throw, a seeded 400-read walk) and `tests/dropObsStateFiles.test.mts` (the three
files read back as the state after every save, a crash between the append and the step file, a torn
line, an older build's whole file, compaction, a 300-save walk; the booked set equals a fresh count).
Each was checked to fail on a broken cache, a missing prefix check, a missing append or a missing
stamp check. The `drop-obs-card` e2e (the card's status and the seeded state file in the real app)
is green.

The cold build's slices still follow the history context's first merge of the loot archive (168 ms)
and of progression and kills (54 ms), which any window's first loot read pays too. The harness runs
the reads back to back; in the app they are separate turns of the event loop, so its "longest hold"
figures (359-737 ms cold, 38-100 ms warm) are upper bounds.

## C. Other costs found, not fixed

- **Spell sets palette**: every palette row now wears a MUI Tooltip (the spell card,
  `SpellSetPalette.tsx`), and the "All spells" list is not windowed, so opening it mounts one Tooltip
  per spell. Not measured; the 12-03 review kept `lib/Tooltip` eager on purpose (mounting on hover
  remounts the anchor).
- **The Wiki guide** adds 3.85 MB of lazy JS and 0.9 MB to the installer. Nothing of it loads until a
  guide opens.
- **The drop upload's first build at launch** still reads the whole history once (1.3 s of work,
  now in slices), and again after anything that breaks the prefix (an archive, a character switch, a
  new group member).

Nothing else today costs more: the Loot search builds its test once per search (`searchTerms.ts`
`matchWords`, kept per search key); the faction evidence and buff conflict changes read less than
before; the archive readers run only when archiving.

## Bench scripts

Kept as text, as in [2026-10-26-perf-bench.md](2026-10-26-perf-bench.md): copy into a scratch folder,
run with `node --import tsx <file> <repo> <perf dir>` (Node 24) on copies of the owner's data
(`snap.json` from `parity <log>.copy.txt --snapshots`; parity wants a file named
`eqlog_<Character>_<server>.<anything>.txt`).

- `dropStep.mts`: one drain step's parts on real data (`createHistoryMerge` over the archive copy,
  `obsEvents`, `readyEvents`, `nextBatch`, `saveState`), each timed.
- `dropBeforeAfter.mts <repo> <perf> full|cache`: a backlog drain, step 1 cold, then steps that add
  two loot rows and a kill, and steps that add nothing; `cache` times `createEventCache` with a pause
  that records the longest slice.
- `dropSaves.mts`: 60 batches of saves on the real state, `saveState` twice a batch against
  `saveStep` twice a batch, bytes written and time; `readyEvents` with a fresh set against the held one.
- `appProbe.mts <repo> <log copy> <label>`: the launch row above (time to the window and to serving,
  the startup profile, idle and play CPU from `app.getAppMetrics()`, the engine's working set by its
  `engine-run` path, main's worst lag from a 20 ms ticker installed through `app.evaluate`).
- Engine: `parity.exe <log copy> --stages`, three runs per binary, peak working set polled from
  PowerShell (`Start-Process ... -PassThru`, `PriorityClass = 'BelowNormal'`, `PeakWorkingSet64`).
- Bundles: the 10-26 `chunks.mjs`, extended to read `index.html` and `overlay.html` (entry plus
  modulepreload links, static closure).

The three that are worth keeping, as run (copy into a scratch folder; the paths are arguments):

`appProbe.mts`:

```ts
// One launch of a tree's hidden e2e app on a copy of the owner's log: time to the engine serving,
// the startup profile, idle CPU and memory, and main-loop lag while real lines are appended.
// Usage: node --import tsx appProbe.mts <repo> <logCopy> <label>
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, existsSync, openSync, writeSync, fsyncSync, closeSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
const [repo, logCopy, label] = process.argv.slice(2)
const imp = (p: string) => import(pathToFileURL(join(repo, p)).href)
const { launchOnFixture, stamp } = await imp('tests/e2e/logFixture.mts')
const { settleRealLogFold } = await imp('tests/e2e/engineSteps.mts')
const { mainWindow } = await imp('tests/e2e/appWindow.mts')

const installDir = mkdtempSync(join(tmpdir(), 'eqc-perf-'))
mkdirSync(join(installDir, 'Logs'))
const logPath = join(installDir, 'Logs', 'eqlog_Drywrought_oggok.txt')
copyFileSync(logCopy, logPath)
// The lines a play burst appends: the log's last 4,000 lines, message part only (re-stamped now).
const tail = readFileSync(logCopy, 'latin1').slice(-600_000).split(/\r?\n/).slice(1).filter((l) => /^\[[^\]]+\] /.test(l)).slice(-4000).map((l) => l.replace(/^\[[^\]]+\] /, ''))
const appendNow = (msgs: string[]) => {
  const prefix = stamp(new Date())
  const fd = openSync(logPath, 'a')
  try { writeSync(fd, msgs.map((m) => `${prefix} ${m}`).join('\n') + '\n', null, 'latin1'); fsyncSync(fd) } finally { closeSync(fd) }
}
const log = { installDir, logPath, others: {}, append: () => 0, appendAt: () => 0, dispose: async () => {} }

const t0 = Date.now()
const launched = await launchOnFixture(log, { waitForEngine: false })
const app = launched.app
await mainWindow(app, 120_000)
const windowMs = Date.now() - t0
const served = await settleRealLogFold(app, label, 300_000)
const liveMs = Date.now() - t0

/** Main's loop lag: a 20 ms ticker in main, its worst drift and how many ticks ran 100 ms+ late. */
await app.evaluate(() => {
  const g = globalThis as any
  g.__lag = { max: 0, over100: 0, over250: 0, ticks: 0, last: performance.now() }
  g.__lagTimer = setInterval(() => {
    const now = performance.now()
    const drift = now - g.__lag.last - 20
    g.__lag.last = now
    g.__lag.ticks++
    if (drift > g.__lag.max) g.__lag.max = drift
    if (drift >= 100) g.__lag.over100++
    if (drift >= 250) g.__lag.over250++
  }, 20)
})
const resetLag = () => app.evaluate(() => { const g = globalThis as any; g.__lag = { max: 0, over100: 0, over250: 0, ticks: 0, last: performance.now() } })
const readLag = () => app.evaluate(() => ({ ...(globalThis as any).__lag }))
const metrics = () => app.evaluate(({ app: a }: any) => a.getAppMetrics().map((m: any) => ({ type: m.type, cpu: m.cpu.percentCPUUsage, ws: m.memory.workingSetSize })))
const enginePid = (): { ws: number; cpu: number } | null => {
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process engined -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*${launched.userData.split(/[\/]/).pop()}*' } | ForEach-Object { "$($_.WorkingSet64) $($_.CPU)" }`], { encoding: 'utf8' }).trim()
    if (out === '') return null
    const [ws, cpu] = out.split(/\s+/).map(Number)
    return { ws, cpu }
  } catch { return null }
}

// Settle 10 s after live, then idle 30 s.
await new Promise((r) => setTimeout(r, 10_000))
await metrics()
const e0 = enginePid()
await resetLag()
await new Promise((r) => setTimeout(r, 30_000))
const idle = await metrics()
const e1 = enginePid()
const idleLag = await readLag()
const sum = (xs: any[], k: string) => xs.reduce((a, m) => a + m[k], 0)
const mainIdle = idle.find((m: any) => m.type === 'Browser')
// Play: 4,000 real lines over 40 s, in 4 bursts a second.
await resetLag()
const startPlay = Date.now()
for (let i = 0; i < 160; i++) {
  appendNow(tail.slice(i * 25, i * 25 + 25))
  await new Promise((r) => setTimeout(r, Math.max(0, startPlay + (i + 1) * 250 - Date.now())))
}
await new Promise((r) => setTimeout(r, 3000))
const play = await metrics()
const playLag = await readLag()
const e2 = enginePid()
const ud = launched.userData
const prof = existsSync(join(ud, 'perf-startup.json')) ? JSON.parse(readFileSync(join(ud, 'perf-startup.json'), 'utf8')) : null
const phase = (p: string) => prof?.phases?.find((x: any) => x.phase === p)?.atMs ?? null
const mainPlay = play.find((m: any) => m.type === 'Browser')
const row = {
  label, served, windowMs, liveMs,
  windowCreated: phase('windowCreated'), rendererHydrated: phase('rendererHydrated'),
  idleCpuAll: +sum(idle, 'cpu').toFixed(2), idleCpuMain: +mainIdle.cpu.toFixed(2),
  idleEngineCpuS: e0 && e1 ? +(e1.cpu - e0.cpu).toFixed(2) : null,
  wsAppMb: Math.round(sum(idle, 'ws') / 1024), wsMainMb: Math.round(mainIdle.ws / 1024), wsEngineMb: e1 ? Math.round(e1.ws / 1048576) : null,
  idleLagMax: Math.round(idleLag.max), idleOver100: idleLag.over100,
  playCpuAll: +sum(play, 'cpu').toFixed(2), playCpuMain: +mainPlay.cpu.toFixed(2), playEngineCpuS: e1 && e2 ? +(e2.cpu - e1.cpu).toFixed(2) : null,
  playLagMax: Math.round(playLag.max), playOver100: playLag.over100, playOver250: playLag.over250,
  procs: idle.length
}
console.log('ROW ' + JSON.stringify(row))
await launched.close()
rmSync(installDir, { recursive: true, force: true })
```

`dropBeforeAfter.mts`:

```ts
// A backlog drain on real data: step 1 cold, then steps that each add 2 loot rows and 1 kill (a moved
// cursor), and steps that add nothing. Main time per step = the synchronous work of a step; with the
// held build, the longest slice is what holds main. Usage: <repo> <perfDir> <mode: full|cache> [steps]
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
const [repo, perf, mode, stepsArg] = process.argv.slice(2)
const steps = Number(stepsArg ?? 8)
const imp = (p: string) => import(pathToFileURL(join(repo, p)).href)
const { createHistoryMerge, readHeadBytes } = await imp('src/main/logArchive/history.ts')
const ev = await imp('src/main/dropObs/events.ts')
const { killRows, killedMobKeys } = await imp('src/main/dropObs/killRows.ts')
const { createTitleResolver } = await imp('src/main/dropObs/titles.ts')
const { readyEvents } = await imp('src/main/dropObs/drain.ts')
const { saveState, loadState } = await imp('src/main/dropObs/state.ts')
const snap = JSON.parse(readFileSync(join(perf, 'snap.json'), 'utf8'))
const mod = (id: string) => snap.modules.find((m: any) => m.id === id).snapshot
const items = JSON.parse(readFileSync(join(repo, 'src/main/data/items.json'), 'utf8')).items
const mobs = JSON.parse(readFileSync(join(repo, 'src/renderer/src/data/eqlegends/mobs.json'), 'utf8')).mobs
const pages = JSON.parse(readFileSync(join(repo, 'src/main/data/wikiPages.json'), 'utf8')).pages
const titles = createTitleResolver({ items, mobs, zonePages: pages.filter((p: any) => Array.isArray(p.categories) && p.categories.includes('Zones')).map((p: any) => p.title) })
const state = loadState(join(perf, 'ud', 'wiki-observations.json'))
const history = createHistoryMerge({ on: () => true, dir: () => join(perf, 'logs', 'companion-archive'), attached: () => ({ character: 'drywrought_oggok', logPath: join(perf, 'logs', 'eqlog_Drywrought_oggok.txt') }), readHead: readHeadBytes, note: () => {} })
const liveLoot = mod('loot').state as any[]
const HOLD = steps * 2 + 2
let sliceStart = 0
let longest = 0
const pause = () => { longest = Math.max(longest, performance.now() - sliceStart); return new Promise<void>((r) => setImmediate(() => { sliceStart = performance.now(); r() })) }
const cache = mode === 'cache' ? (await imp('src/main/dropObs/eventCache.ts')).createEventCache(pause) : null
const ctx = { server: 'oggok', character: 'Drywrought', players: new Set(['drywrought']), titles, catalogVersion: 'everquest-companion-wiki/x' }
let killsAll: any[] | null = null
const out: string[] = []
for (let s = 0; s < steps; s++) {
  const add = s === 0 ? 0 : s % 2 === 1 ? 1 : 0 // odd steps: new loot and a kill; even steps: nothing new
  const shown = Math.min(liveLoot.length, liveLoot.length - HOLD + 2 * Math.ceil(s / 2))
  const seq = 1000 + Math.ceil(s / 2) // the cursor moves only when rows were added
  const text = JSON.stringify({ module: 'loot', seq, state: liveLoot.slice(0, shown) })
  sliceStart = performance.now(); longest = 0
  const T0 = performance.now()
  const parsed = JSON.parse(text)
  const rows = (history.mergeHistory('loot', seq, parsed.state) as any[]).filter((r) => r && typeof r.ts === 'number')
  const prog = JSON.parse(JSON.stringify(mod('progression'))); const kl = JSON.parse(JSON.stringify(mod('kills')))
  history.noteLiveProgression(prog.state)
  killsAll ??= killRows(history.mergeHistory('progression', 1, prog.state), killedMobKeys(history.mergeHistory('kills', 1, kl.state)))
  const kills = killsAll.slice(0, killsAll.length - HOLD / 2 + Math.ceil(s / 2))
  const c = { ...ctx, now: Date.now() }
  let events: any[]
  if (cache) events = await cache.events(rows, c, kills)
  else events = ev.obsEvents(rows, c, kills)
  const ready = readyEvents(state, events)
  ev.nextBatch(ready, 'everquest-companion/0.1.64', { events: 100, bytes: 262144, eventBytes: 4096 })
  saveState(join(perf, 'ud', 'bench-save.json'), state); saveState(join(perf, 'ud', 'bench-save.json'), state)
  const total = performance.now() - T0
  longest = Math.max(longest, performance.now() - sliceStart)
  out.push(`step ${s} ${s === 0 ? 'cold ' : add ? 'moved' : 'still'} events ${events.length} wall ${total.toFixed(0)} ms, longest hold ${longest.toFixed(0)} ms`)
}
console.log(mode, '\n' + out.join('\n'))
```

`dropSaves.mts`:

```ts
// The drain's saves and ready filter on the owner's real state (69,012 delivered IDs), old way vs new.
// Usage: <repo> <perfDir>
import { mkdtempSync, readFileSync, rmSync, statSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, perf] = process.argv.slice(2)
const imp = (p: string) => import(pathToFileURL(join(repo, p)).href)
const st = await imp('src/main/dropObs/state.ts')
const dr = await imp('src/main/dropObs/drain.ts')
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const real = st.loadState(join(perf, 'ud', 'wiki-observations.json'))
const ev = (n: number, i: number) => ({ id: `eqc-${(n * 1000 + i).toString(16).padStart(40, '0')}`, kind: 'loot', observedAt: '2026-12-05T11:00:00.000Z', server: 'oggok', zone: 'Befallen', zoneTitle: 'Befallen', npc: 'a decaying skeleton', npcTitle: 'A decaying skeleton', item: 'Bone Chips', itemTitle: 'Bone Chips', quantity: 1, instance: 'normal', sourceKind: 'explicit-corpse', catalogVersion: 'everquest-companion-wiki/2026-12-05T00:00:00Z' })
function run(way: 'old' | 'new', batches: number) {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-saves-'))
  const file = join(dir, 'wiki-observations.json')
  const s = { ...real, delivered: [...real.delivered], kept: { ...real.kept } }
  let mark = st.saveState(file, s)
  let bytes = 0
  const times: number[] = []
  const size = (p: string) => (existsSync(p) ? statSync(p).size : 0)
  const step = join(dir, 'wiki-observations.step.json'), side = join(dir, 'wiki-observations.delivered.txt')
  for (let b = 0; b < batches; b++) {
    const events = Array.from({ length: 100 }, (_, i) => ev(b, i))
    s.inFlight = { schemaVersion: 1, batchId: `eqcb-${b}`, clientVersion: 'v', events }
    s.lastSubmitAt = Date.now()
    for (const phase of [0, 1]) {
      if (phase === 1) { s.delivered.push(...events.map((e) => e.id)); s.inFlight = null; s.lastSuccessAt = Date.now() }
      const sideBefore = size(side)
      const t = performance.now()
      if (way === 'old') { st.saveState(file, s); bytes += size(file) }
      else {
        const before = mark.base
        mark = st.saveStep(file, s, mark)
        bytes += mark.base !== before ? size(file) : size(step) + Math.max(0, size(side) - sideBefore)
      }
      times.push(performance.now() - t)
    }
  }
  rmSync(dir, { recursive: true, force: true })
  return { median: med(times), max: Math.max(...times), mbPerBatch: bytes / batches / 1e6 }
}
for (let r = 0; r < 3; r++) {
  const o = run('old', 60), n = run('new', 60)
  console.log(`run ${r}: save old median ${o.median.toFixed(1)} ms max ${o.max.toFixed(0)}, ${o.mbPerBatch.toFixed(2)} MB/batch | new median ${n.median.toFixed(2)} ms max ${n.max.toFixed(0)}, ${n.mbPerBatch.toFixed(3)} MB/batch`)
}
// readyEvents: a fresh set every call (old) vs the held one (new), over 79k events.
const events = Array.from({ length: 79_457 }, (_, i) => ({ id: i < real.delivered.length ? real.delivered[i] : `eqc-new${i}` }))
const oldReady = (s: any, evs: any[]) => { const booked = new Set([...s.delivered, ...Object.keys(s.kept)]); const inFlight = new Set(s.inFlight?.events.map((e: any) => e.id) ?? []); return evs.filter((e) => !booked.has(e.id) && !inFlight.has(e.id)) }
const s2 = { ...real, delivered: [...real.delivered] }
for (let r = 0; r < 3; r++) {
  const a: number[] = [], b: number[] = []
  for (let i = 0; i < 7; i++) { let t = performance.now(); oldReady(s2, events); a.push(performance.now() - t); s2.delivered.push(`eqc-x${r}-${i}`); t = performance.now(); dr.readyEvents(s2, events); b.push(performance.now() - t) }
  console.log(`run ${r}: readyEvents old median ${med(a).toFixed(1)} ms | new median ${med(b).toFixed(1)} ms (first ${b[0].toFixed(1)})`)
}
```
