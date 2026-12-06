/**
 * The Alt. Adv. nav row's "!" at the AA point cap, and the Points card's switch that turns it off for
 * one character (a player, relayed by the owner, 2026-12-05: "ignore on that exclamation for AA's max
 * 50 unspent; he can't spend more and he doesn't care"; the owner: "it should be a toggle he can turn
 * off"), driven in a hidden window.
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): a cap line appended to the log lights the nav row's
 * red "!"; the Points card's line reads the warning beside its switch, on; switching it off takes the
 * nav row's "!" away (both read the character's key, `eq.aa.unspentWarn.<character>`) and the line
 * says so; after a reload it is still off; switching it on brings the "!" back. The states are
 * unit-tested in tests/aaPointsWarn.test.mts.
 *
 * `EQ_E2E_SHOTS=<dir>` saves the Points card and the nav row with it, on and off.
 *
 * Run: `npm run test:e2e -- aa-cap-warn`
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'

const NAV = '[data-testid="nav-aa"]'
const BADGE = '[data-testid="nav-aa-warn"]'
const VIEW = '[data-testid="aa-view"]'
const CARD = '[data-testid="aa-points-card"]'
const LINE = '[data-testid="aa-unspent"]'
const SWITCH = '[data-testid="aa-unspent-warn-switch"] input'
const KEY = 'eq.aa.unspentWarn.Primitive'

const until = (fn: () => Promise<boolean>, ms: number): Promise<boolean> => settle(fn, (ok) => ok, { timeoutMs: ms })
const stateOf = (page: Page): Promise<string | null> => page.evaluate((s) => document.querySelector(s)?.getAttribute('data-state') ?? null, LINE)
const stored = (page: Page): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), KEY)

/**
 * Pictures of the hidden window by capturePage (as nav-rail.e2e.mts and collections-tab.e2e.mts take
 * them; Playwright's own screenshot of it times out or comes back stale): the Points card alone, and
 * the window from its corner to the card, so the nav row and the card show together. The mouse is
 * moved off first so no hover card covers the line.
 */
async function shoot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '') return
  try {
    await page.mouse.move(1, 1)
    const [nav, card] = await Promise.all([NAV, CARD].map(async (s) => (await page.$(s))?.boundingBox() ?? null))
    if (nav === null || card === null) return
    const rects = {
      card: { x: Math.floor(card.x), y: Math.floor(card.y), width: Math.ceil(card.width), height: Math.ceil(card.height) },
      'nav-and-card': { x: 0, y: 0, width: Math.ceil(card.x + card.width + 8), height: Math.ceil(Math.max(nav.y + nav.height, card.y + card.height) + 8) }
    }
    const win = await app.browserWindow(page)
    mkdirSync(dir, { recursive: true })
    for (const [part, rect] of Object.entries(rects)) {
      const b64 = await win.evaluate(async (w, r) => {
        w.webContents.invalidate()
        await new Promise((ok) => setTimeout(ok, 300))
        return (await w.webContents.capturePage(r, { stayHidden: true })).toPNG().toString('base64')
      }, rect)
      writeFileSync(join(dir, `${name}-${part}.png`), Buffer.from(b64, 'base64'))
    }
  } catch (err) {
    console.log(`shot ${name}: ${String(err)}`)
  }
}

async function steps(app: ElectronApplication, page: Page): Promise<void> {
  if (!check('the cap line lights the nav row\'s "!"', await until(async () => (await countOf(page, BADGE)) === 1, 60_000))) return
  await page.click(NAV, { timeout: 15_000 })
  check('the Alt. Adv. tab opens', await until(async () => (await countOf(page, VIEW)) === 1, 30_000))
  if (!check('the Points card shows the warning\'s switch, on', await until(() => page.isChecked(SWITCH).catch(() => false), 30_000))) return
  check('…beside the warning line', (await stateOf(page)) === 'warn')
  await shoot(app, page, 'aa-cap-warn-on')

  await page.click(SWITCH, { timeout: 15_000 })
  check('switching it off takes the nav row\'s "!" away', await until(async () => (await countOf(page, BADGE)) === 0, 10_000))
  check('…the line says the warning is off', (await stateOf(page)) === 'off')
  check('…kept for this character', (await stored(page)) === '0', String(await stored(page)))
  await shoot(app, page, 'aa-cap-warn-off')

  await page.reload()
  await page.waitForSelector(NAV, { timeout: 60_000 })
  await page.click(NAV, { timeout: 15_000 })
  check('after a reload it is still off', await until(async () => (await stateOf(page)) === 'off', 60_000))
  check('…the switch reads off and no "!" came back', !(await page.isChecked(SWITCH)) && (await countOf(page, BADGE)) === 0)

  await page.click(SWITCH, { timeout: 15_000 })
  check('switching it on brings the "!" back', await until(async () => (await countOf(page, BADGE)) === 1, 10_000))
  check('…and stores on', (await stored(page)) === '1')
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close, log } = await launchOnFixture('e2e-leveling.log')
  try {
    const page = await mainWindow(app)
    log.append('You have gained an ability point!  You now have 50 ability points.')
    await steps(app, page)
    if (failures.length) await dumpArtifacts(page, 'aa-cap-warn-FAIL')
  } finally {
    await close()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
