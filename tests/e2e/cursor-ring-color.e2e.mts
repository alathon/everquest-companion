/**
 * Headless Electron integration test for the CURSOR RING's COLOUR (JOS-125).
 *
 * WHY IT IS AN E2E SPEC AND NOT A UNIT TEST. `tests/cursorRingColor.test.mts` pins the normalizer,
 * the one place a hex becomes a CSS colour, and the parity between that function and the CSS in
 * cursor.html. What is left is a claim about a RUNNING APP, and it has three halves:
 *
 *   1. the picker is really in Preferences, and a fresh install shows WHITE — the colour every
 *      ring drawn before this ticket was, so the upgrade recolours nobody.
 *   2. picking a colour repaints the live sample immediately, through the real IPC round trip
 *      (Preferences writes a patch, main re-normalizes, the card renders main's reply).
 *   3. the choice OUTLIVES THE PROCESS. That is a second launch reading a file the first one
 *      wrote, so this spec runs two launches over one userData dir — the text-size pattern.
 *
 * IT ALSO CARRIES "MOVES PER SECOND" (owner, 2026-12-05: "let users set it to 15, 30, 45, 60, or
 * screen repeat rate?"): the picker is in the card on 60, offers the five rates, a pick is stored
 * through main, and the second launch still has it. How the rate paces the ring is unit-tested
 * (`tests/cursorRingFollow.test.mts`); the ring window itself is out of reach here, as below.
 *
 * WHAT IT CANNOT SEE, stated rather than implied: the ring window itself. That window is created
 * only while EverQuest is the foreground window (presenceEffects.ts), and there is no EverQuest
 * in a headless test — so the drawing this spec reads is the Preferences SAMPLE, which is the
 * same `ringStrokeColor()` seam the ring window paints with and is asserted to be that seam in
 * the unit test next door. Nothing here fakes a ring window; the gap is real and named.
 *
 * Run: `npm run test:e2e -- cursor-ring-color`
 */
import type { Page } from 'playwright-core'
import {
  buildIfStale,
  check,
  countOf,
  dumpArtifacts,
  failures,
  note,
  reportRun,
  settle
} from './appHarness.mjs'
import { mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { DEFAULT_RING_COLOR, ringStrokeColor } from '../../src/shared/presencePrefs'

const RAIL = '[data-testid="prefs-rail-cursor"]'
const PANE = '[data-testid="pref-cursor-ring"]'
const COLOR = '[data-testid="pref-cursor-ring-color"]'
const PREVIEW = '[data-testid="pref-cursor-ring-preview"]'
const RATE = '[data-testid="pref-cursor-rate-select"] [role="combobox"]'
const RATE_ROW = '[data-testid="pref-cursor-rate"]'

/** The colour this spec picks. Not a primary and not a shade of white: it has to be unmistakable
 *  in a computed style, and it has to be a colour somebody might actually want over a dark
 *  dungeon floor. */
const CHOSEN = '#ff8800'

/** What the browser says the sample is drawn in. `getComputedStyle` answers colours in `rgb()` /
 *  `rgba()` form, which is exactly the form `ringStrokeColor` produces, so the two compare
 *  directly and no test-side colour arithmetic exists to be wrong. */
function previewColor(page: Page): Promise<string> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel)
    return el ? getComputedStyle(el).borderTopColor : ''
  }, PREVIEW)
}

/**
 * Choose a colour, the way the platform dialog's OK button does.
 *
 * NOT `page.fill()`, and the reason is React rather than Playwright. Filling a non-text input
 * assigns `element.value` and then dispatches the events — but React installs its own setter on
 * the node to track the last value it saw, so a plain assignment updates that tracker too and
 * React concludes nothing changed. The onChange handler never runs, the IPC write never happens,
 * and the spec would pass or fail on the wrong thing entirely. Calling the PROTOTYPE's setter
 * leaves React's tracker stale, which is exactly the state a real user's colour dialog leaves it
 * in, so the app's own handler runs from here down.
 */
function pickColor(page: Page, hex: string): Promise<void> {
  return page.evaluate(
    ({ sel, value }) => {
      const el = document.querySelector(sel) as HTMLInputElement | null
      if (!el) throw new Error(`pickColor: ${sel} is not on the page`)
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      if (!setter) throw new Error('pickColor: HTMLInputElement has no value setter')
      setter.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    },
    { sel: COLOR, value: hex }
  )
}

function inputValue(page: Page): Promise<string> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel)
    return (el as HTMLInputElement | null)?.value ?? ''
  }, COLOR)
}

function storedColor(page: Page): Promise<string> {
  return page.evaluate(() =>
    (window as unknown as { eq: { getCursorRing: () => Promise<{ colorHex: string }> } }).eq
      .getCursorRing()
      .then((r) => r.colorHex)
  )
}

function storedRate(page: Page): Promise<unknown> {
  return page.evaluate(() =>
    (window as unknown as { eq: { getCursorRing: () => Promise<{ movesPerSecond: unknown }> } }).eq
      .getCursorRing()
      .then((r) => r.movesPerSecond)
  )
}

function textOf(page: Page, sel: string): Promise<string> {
  return page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')
}

/** Choose a rate through the real select: open it, click the option. */
async function pickRate(page: Page, value: string): Promise<void> {
  await page.click(RATE, { timeout: 15_000 })
  await page.click(`li[role="option"][data-value="${value}"]`, { timeout: 15_000 })
}

async function openCursorRing(page: Page): Promise<void> {
  await page.waitForSelector('[data-testid="nav-preferences"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-preferences"]', { timeout: 30_000 })
  await page.click(RAIL, { timeout: 15_000 })
  await page.waitForSelector(PANE, { timeout: 15_000 })
}

/** The card as a fresh install shows it: a picker, on white, drawing a white ring. */
async function stepDefaultIsUnchanged(page: Page): Promise<void> {
  check('Preferences has a Cursor overlay section', (await countOf(page, PANE)) === 1)
  check('…with a colour picker in it', (await countOf(page, COLOR)) === 1)
  const type = await page.evaluate((sel) => {
    const el = document.querySelector(sel)
    return (el as HTMLInputElement | null)?.type ?? ''
  }, COLOR)
  check('…which is the platform colour input, not a text field', type === 'color', type)

  const value = await settle(() => inputValue(page), (v) => v === DEFAULT_RING_COLOR, {
    timeoutMs: 15_000
  })
  check(
    'a fresh install is on white — the colour every ring had before this control existed',
    value === DEFAULT_RING_COLOR,
    value
  )
  const drawn = await previewColor(page)
  check(
    '…and the sample is drawn in exactly the old ring colour',
    drawn === ringStrokeColor(DEFAULT_RING_COLOR),
    `${drawn} vs ${ringStrokeColor(DEFAULT_RING_COLOR)}`
  )
}

/** THE ASSERTION THE TICKET IS ABOUT: picking a colour changes the ring's colour, now. */
async function stepPickAColor(page: Page): Promise<void> {
  await pickColor(page, CHOSEN)
  const drawn = await settle(() => previewColor(page), (c) => c === ringStrokeColor(CHOSEN), {
    timeoutMs: 15_000
  })
  check(
    `picking ${CHOSEN} redraws the ring in it, without a relaunch`,
    drawn === ringStrokeColor(CHOSEN),
    `${drawn} vs ${ringStrokeColor(CHOSEN)}`
  )
  const stored = await settle(() => storedColor(page), (c) => c === CHOSEN, { timeoutMs: 15_000 })
  check('…and main stored what was picked', stored === CHOSEN, stored)
}

/** Moves per second on a fresh install: 60, the five rates offered, a pick stored through main. */
async function stepPickARate(page: Page): Promise<void> {
  check('the card has a Moves per second picker', (await countOf(page, RATE)) === 1)
  const shown = await settle(() => textOf(page, RATE), (t) => t === '60 (default)', { timeoutMs: 15_000 })
  check('…on 60 for a fresh install, the cap the overlay already had', shown === '60 (default)', shown)
  await page.click(RATE, { timeout: 15_000 })
  const offered = await page.$$eval('li[role="option"]', (els) => els.map((e) => e.textContent ?? ''))
  const want = ['15', '30', '45', '60 (default)', 'Match my screen']
  check('…offering 15, 30, 45, 60 and Match my screen', offered.join('|') === want.join('|'), offered.join(', '))
  await page.click('li[role="option"][data-value="30"]', { timeout: 15_000 })
  const stored = await settle(() => storedRate(page), (v) => v === 30, { timeoutMs: 15_000 })
  check('picking 30 stores 30 in main', stored === 30, String(stored))
  const help = await textOf(page, RATE_ROW)
  check('…under a plain helper line', help.includes('Lower uses less CPU; higher looks smoother.'), help)
}

/** The second launch: the rate is still 30; Match my screen can be picked and says what it follows. */
async function stepRateKept(page: Page): Promise<void> {
  const shown = await settle(() => textOf(page, RATE), (t) => t === '30', { timeoutMs: 15_000 })
  check('a relaunch still has 30 moves a second', shown === '30' && (await storedRate(page)) === 30, shown)
  await pickRate(page, 'screen')
  const stored = await settle(() => storedRate(page), (v) => v === 'screen', { timeoutMs: 15_000 })
  check('Match my screen is stored as the screen rate', stored === 'screen', String(stored))
  const help = await textOf(page, RATE_ROW)
  check('…and says it follows the screen EverQuest is on', help.includes('the screen EverQuest is on'), help)
}

/**
 * WIRING ONLY (owner, 2026-11-27): the tab states the on/off key and its button lands on Hotkeys,
 * which holds both rows; the recover key is still in Overlays too. No key is set here, because a
 * set takes a real system-wide key on the machine running the spec.
 */
async function stepHotkeyWiring(page: Page): Promise<void> {
  const line = await page.textContent('[data-testid="pref-cursor-toggle-key-text"]')
  check('the Cursor overlay tab states its on/off key', line === 'No on/off key set', line ?? '')
  await page.click('[data-testid="pref-cursor-toggle-key-link"]', { timeout: 15_000 })
  await page.waitForSelector('[data-testid="pref-hotkey-cursorToggle"]', { timeout: 15_000 })
  check('…and its button opens Hotkeys with both rows', (await countOf(page, '[data-testid="pref-hotkey-recover"]')) === 1)
  await page.click('[data-testid="prefs-rail-overlays"]', { timeout: 15_000 })
  await page.waitForSelector('[data-testid="pref-overlay-recover"]', { timeout: 15_000 })
  check('the recover key is still in Overlays', (await countOf(page, '[data-testid="pref-overlay-recover-key"]')) === 1)
}

/** The second launch: the colour is already the chosen one before this spec touches anything. */
async function stepPersisted(page: Page): Promise<void> {
  const stored = await storedColor(page)
  check(
    'a relaunch still has the chosen colour — it outlived the process that picked it',
    stored === CHOSEN,
    stored
  )
  await openCursorRing(page)
  // WAIT FOR THE CONDITION. The card hydrates from main like every other prefs card, so the
  // input opens on the default it was constructed with and lands on the stored answer an IPC
  // round trip later. That is the app's hydration pattern, not a defect.
  const value = await settle(() => inputValue(page), (v) => v === CHOSEN, { timeoutMs: 15_000 })
  check('…and the picker agrees with the store it hydrated from', value === CHOSEN, value)
  const drawn = await previewColor(page)
  check('…as does the ring it draws', drawn === ringStrokeColor(CHOSEN), drawn)
}

/** Every way in is a way out: white must be reachable again, or the control is a one-way door. */
async function stepBackToWhite(page: Page): Promise<void> {
  await pickColor(page, DEFAULT_RING_COLOR)
  const drawn = await settle(
    () => previewColor(page),
    (c) => c === ringStrokeColor(DEFAULT_RING_COLOR),
    { timeoutMs: 15_000 }
  )
  check(
    'choosing white again puts the ring back exactly where it started',
    drawn === ringStrokeColor(DEFAULT_RING_COLOR),
    drawn
  )
  const stored = await storedColor(page)
  check('…and stores it, so the next launch is ordinary again', stored === DEFAULT_RING_COLOR, stored)
}

async function main(): Promise<void> {
  buildIfStale()
  const consoleErrors: string[] = []
  const watch = (page: Page): void => {
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text())
    })
    page.on('pageerror', (e) => consoleErrors.push(String(e)))
  }

  // ONE dir for both launches, because the assertion between them is that the choice OUTLIVES
  // the process. One staged log, so the two boots differ only in the setting under test.
  const userData = makeUserData()
  const log = stageFixture('e2e-telemetry.log')

  console.log('launch 1: hidden Electron (EQ_E2E=1), fresh userData — the default and the pick…')
  const first = await launchOnFixture(log, { userData })
  try {
    const page = await mainWindow(first.app)
    watch(page)
    await openCursorRing(page)
    await stepDefaultIsUnchanged(page)
    await stepPickAColor(page)
    await stepPickARate(page)
    await stepHotkeyWiring(page)
    if (failures.length) await dumpArtifacts(page, 'cursor-ring-color-FAIL-first')
  } finally {
    await first.close()
  }

  console.log('launch 2: same userData — did the colour survive a restart…')
  const second = await launchOnFixture(log, { userData })
  try {
    const page = await mainWindow(second.app)
    watch(page)
    await stepPersisted(page)
    await stepRateKept(page)
    await stepBackToWhite(page)
    if (failures.length) await dumpArtifacts(page, 'cursor-ring-color-FAIL-restart')
  } finally {
    await second.close()
    await removeUserData(userData)
    await log.dispose()
  }

  // A missing IPC handler shows up here first (`invoke` rejects into an unhandled rejection).
  check('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  if (consoleErrors.length === 0) {
    note('two real launches over one userData dir — the persistence claim is a restart, not a reload')
  }

  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  process.exitCode = 1
})
