/**
 * Headless Electron spec for COLORBLIND-FRIENDLY COLOURS (owner, 2026-12-04; shared/goodBad.ts).
 *
 * WIRING ONLY. Which colours each look uses, their contrast and the theme's palette swap are pinned in
 * tests/goodBad.test.mts; the overlay installer's on / off in tests/goodBadWiring.test.mts. This proves
 * what only the running app can:
 *
 *   1. the switch is in Preferences > Appearance and a fresh install is OFF, drawing a gain green and
 *      a loss red (the theme's success / error tokens, through the card's sample line);
 *   2. flipping it re-themes the main window at once: the same gain and loss draw blue and orange,
 *      and the window's root carries the custom properties colours outside the tokens read;
 *   3. an OPEN overlay window follows it live (the storage event), and a colour drawn the way the
 *      overlays draw a good one (`var(--eqc-good, <own shade>)`) changes with it;
 *   4. the choice outlives the process: a second launch over the same userData starts blue, and
 *      turning it off puts the standard green back.
 *
 * Run: `npm run test:e2e -- colorblind`
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, note, reportRun, settle } from './appHarness.mjs'
import { mainWindow, makeUserData, overlayWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'

const RAIL = '[data-testid="prefs-rail-textsize"]'
const CARD = '[data-testid="pref-colorblind-card"]'
const SWITCH = '[data-testid="pref-colorblind"]'
const GAIN = '[data-testid="pref-colorblind-gain"]'
const LOSS = '[data-testid="pref-colorblind-loss"]'

/** getComputedStyle's spelling of the two looks' gain and loss. */
const STD_GAIN = 'rgb(95, 191, 114)' // #5fbf72
const STD_LOSS = 'rgb(244, 67, 54)' // #f44336
const CB_GAIN = 'rgb(86, 180, 233)' // #56b4e9
const CB_LOSS = 'rgb(230, 159, 0)' // #e69f00
/** The probe's own shade, which it must keep while the look is off. */
const PROBE_OWN = 'rgb(1, 2, 3)'

interface Bridge {
  toggleOverlay: (k: string) => Promise<boolean>
}

const colorOf = (page: Page, sel: string): Promise<string> =>
  page.evaluate((s) => {
    const el = document.querySelector(s)
    return el ? getComputedStyle(el).color : ''
  }, sel)

const switchOn = (page: Page): Promise<boolean | null> =>
  page.evaluate((s) => {
    const input = document.querySelector(`${s} input`)
    return input instanceof HTMLInputElement ? input.checked : null
  }, SWITCH)

const rootGood = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--eqc-good').trim())

/** A colour drawn the way an overlay draws a good one, read back in that window. */
const probeColor = (page: Page): Promise<string> =>
  page.evaluate((own) => {
    const el = document.createElement('span')
    el.style.color = `var(--eqc-good, ${own})`
    document.body.appendChild(el)
    const c = getComputedStyle(el).color
    el.remove()
    return c
  }, PROBE_OWN)

async function openAppearance(page: Page): Promise<void> {
  await page.waitForSelector('[data-testid="nav-preferences"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-preferences"]', { timeout: 30_000 })
  await page.click(RAIL, { timeout: 15_000 })
  await page.waitForSelector(CARD, { timeout: 15_000 })
}

async function openOverlay(page: Page, app: ElectronApplication): Promise<Page | null> {
  await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('statLine'))
  const overlay = await overlayWindow(app, 'statLine')
  check('an overlay window opens to watch (the stat line)', overlay !== null)
  return overlay
}

async function stepDefaultOff(page: Page, overlay: Page | null): Promise<void> {
  check('Preferences > Appearance has the Colorblind-friendly colours switch', (await switchOn(page)) !== null)
  check('…and a fresh install has it off', (await switchOn(page)) === false)
  const gain = await settle(() => colorOf(page, GAIN), (c) => c === STD_GAIN, { timeoutMs: 10_000 })
  check('off, a gain draws the standard green', gain === STD_GAIN, gain)
  const loss = await colorOf(page, LOSS)
  check('off, a loss draws the standard red', loss === STD_LOSS, loss)
  check('off, the main window root carries no colorblind property', (await rootGood(page)) === '')
  if (overlay) {
    const own = await probeColor(overlay)
    check('off, an overlay colour keeps its own shade', own === PROBE_OWN, own)
  }
}

async function stepTurnOn(page: Page, overlay: Page | null): Promise<void> {
  await page.click(SWITCH)
  const on = await settle(() => switchOn(page), (v) => v === true, { timeoutMs: 10_000 })
  check('a click turns it on', on === true)
  const gain = await settle(() => colorOf(page, GAIN), (c) => c === CB_GAIN, { timeoutMs: 10_000 })
  check('on, the same gain draws blue at once (the theme swapped)', gain === CB_GAIN, gain)
  const loss = await colorOf(page, LOSS)
  check('on, the same loss draws orange', loss === CB_LOSS, loss)
  const root = await rootGood(page)
  check('on, the main window root carries the good colour for colours outside the tokens', root.toLowerCase() === '#56b4e9', root)
  const stored = await page.evaluate(() => localStorage.getItem('eq.colorblind'))
  check('the switch is stored where every window reads it', stored === '1', String(stored))
  if (overlay) {
    const live = await settle(() => probeColor(overlay), (c) => c === CB_GAIN, { timeoutMs: 10_000 })
    check('an open overlay follows it live: its good colour is now blue', live === CB_GAIN, live)
  }
}

async function stepPersisted(page: Page): Promise<void> {
  await openAppearance(page)
  const on = await settle(() => switchOn(page), (v) => v === true, { timeoutMs: 10_000 })
  check('after a restart the switch is still on', on === true)
  const gain = await settle(() => colorOf(page, GAIN), (c) => c === CB_GAIN, { timeoutMs: 10_000 })
  check('…and the app starts in blue and orange', gain === CB_GAIN, gain)
}

async function stepBackOff(page: Page): Promise<void> {
  await page.click(SWITCH)
  const gain = await settle(() => colorOf(page, GAIN), (c) => c === STD_GAIN, { timeoutMs: 10_000 })
  check('turning it off puts the standard green back', gain === STD_GAIN, gain)
  const loss = await colorOf(page, LOSS)
  check('…and the standard red', loss === STD_LOSS, loss)
  check('…and takes the property off the root', (await rootGood(page)) === '')
}

async function main(): Promise<void> {
  buildIfStale()
  const consoleErrors: string[] = []
  const watch = (page: Page, who: string): void => {
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(`${who}: ${m.text()}`)
    })
    page.on('pageerror', (e) => consoleErrors.push(`${who}: ${String(e)}`))
  }
  const userData = makeUserData()
  const log = stageFixture('e2e-telemetry.log')

  console.log('launch 1: hidden Electron (EQ_E2E=1), fresh userData: the default and the switch...')
  const first = await launchOnFixture(log, { userData })
  try {
    const page = await mainWindow(first.app)
    watch(page, 'main')
    await openAppearance(page)
    const overlay = await openOverlay(page, first.app)
    if (overlay) watch(overlay, 'overlay')
    await stepDefaultOff(page, overlay)
    await stepTurnOn(page, overlay)
    if (failures.length) await dumpArtifacts(page, 'colorblind-FAIL-first')
  } finally {
    await first.close()
  }

  console.log('launch 2: same userData: does the choice survive a restart...')
  const second = await launchOnFixture(log, { userData })
  try {
    const page = await mainWindow(second.app)
    watch(page, 'main')
    await stepPersisted(page)
    await stepBackOff(page)
    if (failures.length) await dumpArtifacts(page, 'colorblind-FAIL-restart')
  } finally {
    await second.close()
    await removeUserData(userData)
    await log.dispose()
  }

  check('no renderer console errors in any window', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  if (consoleErrors.length === 0) note('two real launches over one userData dir: the persistence claim is a restart, not a reload')
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error:', err)
  process.exitCode = 1
})
