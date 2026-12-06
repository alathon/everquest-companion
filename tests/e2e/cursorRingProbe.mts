/**
 * cursorRingProbe.mts — A DIAGNOSTIC PROBE, NOT A SPEC (2026-12-05, the cursor ring diet,
 * docs/community/audits/2026-12-05-resource-diet.md item C1).
 *
 * What the cursor overlay costs while the mouse moves, per process (main, the ring's renderer, the
 * GPU process) and in GPU time, with the app's OWN ring code running end to end:
 *   - the overlay is switched on through Preferences' own bridge (`eq.setCursorRing`);
 *   - presence is written through the EQ_E2E door (`globalThis.__eqPresence`, src/main/presence.ts),
 *     with the "EverQuest window" placed OFF every screen, so nothing ever reaches the display;
 *   - main's cursor read (`screen.getCursorScreenPoint`) is replaced by a synthetic circle, so the
 *     real mouse is never read or moved;
 *   - the ring window is shown inactive by the probe (EQ_E2E never shows a window).
 * Then STILL and MOVING phases alternate. It asserts nothing; it prints a table.
 *
 *   node --import tsx tests/e2e/cursorRingProbe.mts [--seconds 20] [--rounds 3] [--warmup 25]
 *        [--crosshair] [--label <text>] [--out <file>]
 *
 * `--warmup` seconds pass before the first phase: the engine's start-up otherwise lands in it.
 *
 * Launch switches: no `--disable-frame-rate-limit` (a shown window must draw at the display's rate,
 * not past it: the resource probe's GPU trap) and `--disable-features=CalculateNativeWinOcclusion`
 * (Chromium counts a window that is off every screen as occluded and gives it no frames).
 *
 * WHAT IT CANNOT SEE: the desktop compositor's (dwm) share, because the window is off screen; and
 * whether the ring looks smooth, which only a shown window on a real game says.
 *
 * The name has no `.e2e.` in it, so `run-all.mts` never picks it up (levelingScrollProbe's rule).
 * NO NAMED FUNCTIONS INSIDE `evaluate` (resourceProbeSignals.mts says why).
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, sleep } from './appHarness.mjs'
import { launchApp, mainWindow, removeUserData } from './appWindow.mjs'
import { gpuByPid, treeCounters } from './resourceProbeSignals.mjs'
import { IPC } from '../../src/shared/ipc'

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback
}
const SECONDS = Number(arg('seconds', '20'))
const ROUNDS = Number(arg('rounds', '3'))
const WARMUP = Number(arg('warmup', '25'))
const CROSSHAIR = process.argv.includes('--crosshair')
const LABEL = arg('label', '')
const NL = String.fromCharCode(10)

/** The fake EverQuest window: 2560x1440 DIP (the owner's), to the right of every display. */
interface Rect { x: number; y: number; width: number; height: number }

/** Turn the overlay on, fake the cursor and presence, and return the ring window's pids. */
async function startRing(app: ElectronApplication, page: Page): Promise<{ rect: Rect; ringPid: number; gpuPid: number | null }> {
  await page.evaluate(
    (crosshair) =>
      (window as unknown as { eq: { setCursorRing: (p: Record<string, unknown>) => Promise<unknown> } }).eq.setCursorRing({
        enabled: true,
        crosshairEnabled: crosshair
      }),
    CROSSHAIR
  )
  const rect = await app.evaluate(({ screen }) => {
    const right = Math.max(...screen.getAllDisplays().map((d) => d.bounds.x + d.bounds.width))
    const r = { x: right + 400, y: 0, width: 2560, height: 1440 }
    const g = globalThis as unknown as { __probeCursor: { moving: boolean; cx: number; cy: number } }
    g.__probeCursor = { moving: false, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }
    // The synthetic pointer: still at the centre, or a 400 DIP circle once a second-and-a-half.
    ;(screen as unknown as { getCursorScreenPoint: () => { x: number; y: number } }).getCursorScreenPoint = () => {
      const c = g.__probeCursor
      if (!c.moving) return { x: Math.round(c.cx), y: Math.round(c.cy) }
      const t = performance.now() / 1000
      return { x: Math.round(c.cx + 400 * Math.cos(t * 4)), y: Math.round(c.cy + 400 * Math.sin(t * 4)) }
    }
    const p = screen.getCursorScreenPoint()
    if (p.x !== Math.round(g.__probeCursor.cx)) throw new Error('probe: the cursor read could not be replaced')
    const door = (globalThis as unknown as { __eqPresence?: { update: (n: Record<string, unknown>) => void } }).__eqPresence
    if (!door) throw new Error('probe: no __eqPresence door (an EQ_E2E build without it?)')
    door.update({ observed: true, eqRunning: true, eqFocused: true, cursorVisible: true, eqBounds: r })
    return r
  })
  // The ring window: wait for its page, then show it inactive, where presence put it (off screen).
  let ringPid = 0
  for (let i = 0; i < 100 && ringPid === 0; i++) {
    ringPid = await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => /cursor\.html/.test(x.webContents.getURL()))
      if (!w || w.webContents.isLoading()) return 0
      if (!w.isVisible()) w.showInactive()
      // Counts main's own setBounds calls on the ring window (a 'move' event can fire more than
      // once per call), by wrapping the instance's method; the app calls it through the instance.
      const g = globalThis as unknown as { __ringMoves: number; __ringHooked?: boolean }
      if (!g.__ringHooked) {
        g.__ringHooked = true
        g.__ringMoves = 0
        const set = w.setBounds.bind(w)
        w.setBounds = (b, animate) => {
          g.__ringMoves++
          set(b, animate)
        }
      }
      return w.webContents.getOSProcessId()
    })
    if (ringPid === 0) await sleep(200)
  }
  if (ringPid === 0) throw new Error('probe: the ring window never appeared')
  const gpuPid = await app.evaluate(({ app: a }) => a.getAppMetrics().find((m) => m.type === 'GPU')?.pid ?? null)
  return { rect, ringPid, gpuPid }
}

/** The ring's page, with a frame counter and a received-point counter installed. */
async function ringPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 100; i++) {
    const p = app.windows().find((w) => /cursor\.html/.test(w.url()))
    if (p) {
      await p.evaluate(() => {
        const g = globalThis as unknown as { __frames: number; __points: number; __hooked?: boolean }
        if (g.__hooked) return
        g.__hooked = true
        g.__frames = 0
        g.__points = 0
        const raf = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = (cb: FrameRequestCallback): number =>
          raf((t) => {
            g.__frames++
            cb(t)
          })
        ;(window as unknown as { eqCursor: { onPoint: (cb: () => void) => void } }).eqCursor.onPoint(() => {
          g.__points++
        })
      })
      return p
    }
    await sleep(200)
  }
  throw new Error('probe: no page for the ring window')
}

interface PhaseResult {
  label: string
  cpu: Record<string, number>
  gpu: number
  framesPerS: number
  pointsPerS: number
  movesPerS: number
  bounds: Rect
}

async function phase(label: string, moving: boolean, ctx: { app: ElectronApplication; ring: Page; rootPid: number; ringPid: number; gpuPid: number | null }): Promise<PhaseResult> {
  await ctx.app.evaluate((_e, m) => {
    ;(globalThis as unknown as { __probeCursor: { moving: boolean } }).__probeCursor.moving = m
  }, moving)
  await sleep(1500)
  const take = (): Promise<{ frames: number; points: number }> =>
    ctx.ring.evaluate(() => {
      const g = globalThis as unknown as { __frames: number; __points: number }
      const out = { frames: g.__frames, points: g.__points }
      g.__frames = 0
      g.__points = 0
      return out
    })
  const takeMoves = (): Promise<number> =>
    ctx.app.evaluate(() => {
      const g = globalThis as unknown as { __ringMoves: number }
      const n = g.__ringMoves
      g.__ringMoves = 0
      return n
    })
  await take()
  await takeMoves()
  // The counters run from here to the last take, across both CPU snapshots (about a second of
  // PowerShell each), so their rates divide by that span, not by the CPU window.
  const counted = Date.now()
  const c0 = treeCounters(ctx.rootPid)
  const gpu = gpuByPid(Math.max(1, SECONDS - 2))
  const t0 = Date.now()
  await sleep(SECONDS * 1000)
  const secs = (Date.now() - t0) / 1000
  const c1 = treeCounters(ctx.rootPid)
  const page = await take()
  const moves = await takeMoves()
  const countSecs = (Date.now() - counted) / 1000
  const gpuMap = await gpu
  const cpu: Record<string, number> = {}
  for (const [pid, b] of c1) {
    const a = c0.get(pid)
    if (!a) continue
    const name = pid === ctx.ringPid ? 'ring renderer' : pid === ctx.gpuPid ? 'GPU process' : b.type === 'renderer' ? 'other renderers' : b.type
    cpu[name] = (cpu[name] ?? 0) + (100 * (b.cpu - a.cpu)) / secs
  }
  const bounds = await ctx.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => /cursor\.html/.test(x.webContents.getURL()))
    return w ? w.getBounds() : { x: 0, y: 0, width: 0, height: 0 }
  })
  return {
    label,
    cpu,
    gpu: ctx.gpuPid === null ? 0 : (gpuMap.get(ctx.gpuPid) ?? 0),
    framesPerS: page.frames / countSecs,
    pointsPerS: page.points / countSecs,
    movesPerS: moves / countSecs,
    bounds
  }
}

/**
 * Main's own CPU per ring move, both kinds, timed back to back in main with the pointer still: a
 * follow move (`getBounds` + `setBounds`, what windows.ts setCursorRingBounds does) and a covering
 * move (one `webContents.send` of a point). The phase medians cannot resolve main's share (its
 * still phases wander 1-7% of a core); this can. Process CPU, so main's IO thread is in it; Windows
 * books process CPU in 15.6 ms ticks, hence thousands of each.
 */
async function benchMain(app: ElectronApplication): Promise<string> {
  await app.evaluate(() => {
    ;(globalThis as unknown as { __probeCursor: { moving: boolean } }).__probeCursor.moving = false
  })
  await sleep(1500)
  return app.evaluate(
    ({ BrowserWindow }, o) => {
      const w = BrowserWindow.getAllWindows().find((x) => /cursor\.html/.test(x.webContents.getURL()))
      if (!w) return 'main bench: no ring window'
      const b = w.getBounds()
      let c = process.cpuUsage()
      for (let i = 0; i < o.moves; i++) {
        w.getBounds()
        w.setBounds({ x: b.x + (i % 2), y: b.y, width: b.width, height: b.height })
      }
      let d = process.cpuUsage(c)
      w.setBounds(b)
      const move = (d.user + d.system) / o.moves
      c = process.cpuUsage()
      for (let i = 0; i < o.sends; i++) w.webContents.send(o.channel, { x: -9999 - (i % 2), y: -9999 })
      d = process.cpuUsage(c)
      const send = (d.user + d.system) / o.sends
      return `main bench (${String(o.moves)} moves, ${String(o.sends)} sends, ${String(b.width)}x${String(b.height)} window): follow move ${move.toFixed(0)} us CPU, covering send ${send.toFixed(0)} us CPU; at 60 a second ${((move * 60) / 1e4).toFixed(2)}% vs ${((send * 60) / 1e4).toFixed(2)}% of one core`
    },
    { moves: 2000, sends: 20000, channel: IPC.onCursorPoint }
  )
}

const COLS = ['main', 'ring renderer', 'GPU process', 'other renderers', 'utility', 'engine']

function row(r: PhaseResult): string {
  const total = Object.values(r.cpu).reduce((s, v) => s + v, 0)
  const cells = COLS.map((c) => (r.cpu[c] ?? 0).toFixed(2).padStart(9))
  return `${r.label.padEnd(12)} ${cells.join(' ')} ${total.toFixed(2).padStart(8)} ${r.gpu.toFixed(2).padStart(7)} ${r.pointsPerS.toFixed(1).padStart(8)} ${r.framesPerS.toFixed(1).padStart(8)} ${r.movesPerS.toFixed(1).padStart(8)}  ${String(r.bounds.width)}x${String(r.bounds.height)}`
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  return s.length === 0 ? 0 : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

async function main(): Promise<void> {
  buildIfStale()
  const installDir = mkdtempSync(join(tmpdir(), 'eqc-cursor-probe-'))
  mkdirSync(join(installDir, 'Logs'))
  const launched = await launchApp({ installDir, frameArgs: ['--disable-features=CalculateNativeWinOcclusion'] })
  const { app } = launched
  try {
    const page = await mainWindow(app)
    const { rect, ringPid, gpuPid } = await startRing(app, page)
    const ring = await ringPage(app)
    const rootPid = await app.evaluate(() => process.pid)
    await sleep(WARMUP * 1000)
    const ctx = { app, ring, rootPid, ringPid, gpuPid }
    const results: PhaseResult[] = []
    for (let i = 1; i <= ROUNDS; i++) {
      results.push(await phase(`still ${String(i)}`, false, ctx))
      results.push(await phase(`moving ${String(i)}`, true, ctx))
    }
    const bench = await benchMain(app)
    const head = `phase        ${COLS.map((c) => c.slice(0, 9).padStart(9)).join(' ')}    total  GPU%gp  points/s frames/s  moves/s  ring window`
    const still = results.filter((r) => r.label.startsWith('still'))
    const mov = results.filter((r) => r.label.startsWith('moving'))
    const delta = COLS.map((c) => `${c} ${(median(mov.map((r) => r.cpu[c] ?? 0)) - median(still.map((r) => r.cpu[c] ?? 0))).toFixed(2)}`)
    const totals = (rs: PhaseResult[]): number => median(rs.map((r) => Object.values(r.cpu).reduce((s, v) => s + v, 0)))
    const report = [
      `# cursorRingProbe ${new Date().toISOString()} ${LABEL} crosshair=${String(CROSSHAIR)} ${String(SECONDS)} s x ${String(ROUNDS)} rounds`,
      `fake EQ window ${JSON.stringify(rect)} (off screen); CPU in % of one core, GPU% of the GPU process (all engines)`,
      head,
      ...results.map(row),
      `median moving minus median still: ${delta.join('; ')}; total ${(totals(mov) - totals(still)).toFixed(2)}; GPU% ${(median(mov.map((r) => r.gpu)) - median(still.map((r) => r.gpu))).toFixed(2)}`,
      `median moving: points/s ${median(mov.map((r) => r.pointsPerS)).toFixed(1)}, frames/s ${median(mov.map((r) => r.framesPerS)).toFixed(1)}, window moves/s (setBounds calls) ${median(mov.map((r) => r.movesPerS)).toFixed(1)}`,
      bench
    ].join(NL)
    console.log(report)
    const out = arg('out', '')
    if (out) writeFileSync(out, report + NL)
  } finally {
    await launched.close()
    await removeUserData(installDir)
  }
}

await main()
