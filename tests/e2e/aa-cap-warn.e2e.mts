/**
 * The Alt. Adv. nav row's "!" at the AA point cap, and the Points card's Ignore (a player, relayed by
 * the owner, 2026-12-05: "ignore on that exclamation for AA's max 50 unspent; he can't spend more and
 * he doesn't care"), driven in a hidden window.
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): a cap line appended to the log lights the nav row's
 * red "!"; the Points card's line reads the warning with an Ignore button; Ignore takes the nav row's
 * "!" away (the two read one per-character store, `eq.aa.unspentWarnIgnored`, keyed by the character);
 * Warn me again brings it back. When the warning shows, stays hidden or says "nothing left to buy" is
 * unit-tested in tests/aaPointsWarn.test.mts and tests/aaList.test.mts (aaOpenKeys).
 *
 * `EQ_E2E_SHOTS=<dir>` saves the Points card and the nav row before and after Ignore.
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
const IGNORE = '[data-testid="aa-unspent-ignore"]'
const UNIGNORE = '[data-testid="aa-unspent-unignore"]'
const IGNORED_KEY = 'eq.aa.unspentWarnIgnored'

const until = (fn: () => Promise<boolean>, ms: number): Promise<boolean> => settle(fn, (ok) => ok, { timeoutMs: ms })
const stateOf = (page: Page): Promise<string | null> => page.evaluate((s) => document.querySelector(s)?.getAttribute('data-state') ?? null, LINE)
const stored = (page: Page): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), IGNORED_KEY)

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
  if (!check('the Points card offers Ignore', await until(async () => (await countOf(page, IGNORE)) === 1, 30_000))) return
  check('…on the warning line', (await stateOf(page)) === 'warn')
  await shoot(app, page, 'aa-cap-warn')

  await page.click(IGNORE, { timeout: 15_000 })
  check('Ignore takes the nav row\'s "!" away', await until(async () => (await countOf(page, BADGE)) === 0, 10_000))
  check('…the line says the warning is ignored, with Warn me again', (await stateOf(page)) === 'ignored' && (await countOf(page, UNIGNORE)) === 1)
  const kept = await stored(page)
  check('…kept for this character', kept !== null && Object.keys(JSON.parse(kept) as object).length === 1, String(kept))
  await shoot(app, page, 'aa-cap-ignored')

  await page.click(UNIGNORE, { timeout: 15_000 })
  check('Warn me again brings the "!" back', await until(async () => (await countOf(page, BADGE)) === 1, 10_000))
  check('…and clears the character\'s ignore', (await stored(page)) === '{}')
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
