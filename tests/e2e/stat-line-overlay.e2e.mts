/**
 * Headless Electron spec for the ONE-LINE STAT OVERLAY (owner, 2026-11-27).
 *
 * WIRING ONLY. What each stat prints is pinned in tests/statLine.test.mts. This proves what only
 * the real app can: the Overlay menu's bridge opens a `?kind=statLine` window, the picker's ticks
 * and arrows reach the line and round-trip through main's store, log data reaches a stat, and the
 * window's height follows the content (the picker unpinned, one line pinned).
 *
 * Run: `npm run test:e2e -- stat-line-overlay` (or node --import tsx this file).
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'

const OVERLAY = '[data-testid="stat-line-overlay"]'
const CELL = '[data-testid="stat-line-cell"]'
const PICKER = '[data-testid="stat-line-picker"]'

interface Bridge {
  toggleOverlay: (k: string) => Promise<boolean>
}
interface OverlayBridge {
  getConfig: () => Promise<{ lineStats?: string[] }>
}

const stats = (p: Page): Promise<string[]> =>
  p.$$eval(CELL, (els) => els.map((e) => e.getAttribute('data-stat') ?? '')).catch(() => [])

const cellValue = (p: Page, id: string): Promise<string> =>
  p
    .$eval(`${CELL}[data-stat="${id}"] [data-testid="stat-line-value"]`, (el) => el.textContent ?? '')
    .catch(() => '')

function windowHeight(app: ElectronApplication): Promise<number> {
  return app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=statLine'))
    return w ? w.getBounds().height : -1
  })
}

async function stepOpen(page: Page, app: ElectronApplication): Promise<Page | null> {
  await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('statLine'))
  const overlay = await overlayWindow(app, 'statLine')
  check('the Overlay menu opens a ?kind=statLine window', overlay !== null)
  if (!overlay) return null
  const mounted = await settle(() => countOf(overlay, OVERLAY), (n) => n === 1, { timeoutMs: 20_000 })
  check('the window draws the stat line', mounted === 1)
  const first = await settle(() => stats(overlay), (s) => s.length === 3, { timeoutMs: 10_000 })
  check('a fresh install shows the default stats, in order', first.join(',') === 'dps,xp,eta', first.join(','))
  return overlay
}

async function stepPick(overlay: Page): Promise<void> {
  check('unpinned, the picker is open under the line', (await countOf(overlay, PICKER)) === 1)
  await overlay.click('[data-testid="stat-line-pick-zone"]')
  const added = await settle(() => stats(overlay), (s) => s.length === 4, { timeoutMs: 10_000 })
  check('a tick adds the stat to the end of the line', added.join(',') === 'dps,xp,eta,zone', added.join(','))
  const zone = await settle(() => cellValue(overlay, 'zone'), (v) => v.length > 1, { timeoutMs: 30_000 })
  check('log data reaches the line: the zone stat names a zone', zone.length > 1, zone)
  await overlay.click('[data-testid="stat-line-earlier-zone"]')
  const moved = await settle(() => stats(overlay), (s) => s[2] === 'zone', { timeoutMs: 10_000 })
  check('the earlier arrow moves it one place', moved.join(',') === 'dps,xp,zone,eta', moved.join(','))
  const stored = await overlay.evaluate(() => (window as unknown as { eqOverlay: OverlayBridge }).eqOverlay.getConfig())
  check('the order is saved in main', (stored.lineStats ?? []).join(',') === 'dps,xp,zone,eta', JSON.stringify(stored))
  await overlay.click('[data-testid="stat-line-pick-dps"]')
  const dropped = await settle(() => stats(overlay), (s) => s.length === 3, { timeoutMs: 10_000 })
  check('untick takes it off the line', dropped.join(',') === 'xp,zone,eta', dropped.join(','))
}

async function stepFit(app: ElectronApplication, overlay: Page): Promise<void> {
  const open = await settle(() => windowHeight(app), (h) => h > 150, { timeoutMs: 10_000 })
  check('unpinned, the window grows to hold the picker', open > 150, `${String(open)} px`)
  const cut = await overlay.$eval(PICKER, (el) => el.scrollHeight - el.clientHeight).catch(() => -1)
  check('…all of it, at the top-left spot it opens at', cut >= 0 && cut <= 1, `${String(cut)} px scrolled off`)
  await overlay.click('button[aria-label^="Lock"]')
  const closed = await settle(() => countOf(overlay, PICKER), (n) => n === 0, { timeoutMs: 10_000 })
  check('pinned, the picker goes', closed === 0)
  const line = await settle(() => windowHeight(app), (h) => h > 0 && h <= 40, { timeoutMs: 10_000 })
  check('pinned, the window is one line tall', line > 0 && line <= 40, `${String(line)} px`)
  // Windows keeps a resizable window at least ~39 px tall; the panel drawn inside it is the line.
  const drawn = await overlay.$eval(OVERLAY, (el) => el.getBoundingClientRect().height).catch(() => -1)
  check('…and the panel it draws is one line', drawn > 0 && drawn <= 32, `${String(drawn)} px`)
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  const consoleErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  try {
    const overlay = await stepOpen(page, app)
    if (overlay) {
      overlay.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(`stat line: ${m.text()}`)
      })
      await stepPick(overlay)
      await stepFit(app, overlay)
    }
    check('no renderer console errors in either window', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'stat-line-overlay')
    await close()
  }
  reportRun()
}

void main()
