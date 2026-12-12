/**
 * THE SPELLBOOK'S "I HAVE" / "I DON'T HAVE" CHIPS (PR #31, alathon, 2026-12-12), in a hidden window.
 * The filter itself is unit-tested (tests/spellbookOwnership.test.mts); what only a window proves:
 *
 *   1. with no `/outputfile spellbook` both chips are greyed and every spell is listed;
 *   2. a dump written while the app runs is picked up by Refresh, and the chips wake;
 *   3. the two chips split the list with nothing lost, one at a time, and off is every spell again.
 *
 * Run: `npm run test:e2e -- spellbook-ownership`. EQ_E2E_SHOTS=<dir> keeps pictures.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
const COUNT = id('spellbook-count')
const HAVE = id('spellbook-owned')
const LACK = id('spellbook-missing')

/** The first number of "N of M spells" (or of "M spells"). */
async function shown(page: Page): Promise<number> {
  const text = await page.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', COUNT)
  return Number(/\d+/.exec(text)?.[0] ?? NaN)
}
const greyed = (page: Page, sel: string): Promise<boolean> => page.evaluate((s) => document.querySelector(s)?.getAttribute('aria-disabled') === 'true', sel)
const until = (fn: () => Promise<boolean>): Promise<boolean> => settle(fn, (ok) => ok, { timeoutMs: 20_000 })

async function shoot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '') return
  const win = await app.browserWindow(page)
  const b64 = await win.evaluate(async (w) => {
    w.webContents.invalidate()
    await new Promise((r) => setTimeout(r, 400))
    const b = w.getContentBounds()
    return (await w.webContents.capturePage({ x: 0, y: 0, width: b.width, height: b.height }, { stayHidden: true })).toPNG().toString('base64')
  })
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
}

async function steps(app: ElectronApplication, page: Page, installDir: string): Promise<void> {
  await page.waitForSelector(id('nav-spells'), { timeout: 60_000 })
  await page.click(id('nav-spells'))
  check('the Spellbook lists the catalogue', await until(async () => (await shown(page)) > 0))
  const all = await shown(page)
  check('with no export both chips are greyed', (await greyed(page, HAVE)) && (await greyed(page, LACK)))

  copyFileSync(join(import.meta.dirname, '..', 'fixtures', 'Drywrought_oggok-WAR-Spellbook.txt'), join(installDir, 'Primitive_freeport-WAR-Spellbook.txt'))
  // Main keeps the install root's file names for 2 s (outputs/rootListing.ts), so a press right on the write may miss the new one.
  const woke = await until(async () => {
    await page.click(id('spellbook-dump-line-refresh'), { timeout: 15_000 })
    return !(await greyed(page, HAVE)) && !(await greyed(page, LACK))
  })
  check('Refresh reads the new export and the chips wake', woke)

  await page.click(HAVE)
  check('I have narrows the list', await until(async () => (await shown(page)) < all))
  const have = await shown(page)
  await shoot(app, page, 'spellbook-i-have')
  await page.click(LACK)
  check("I don't have is the rest of it, nothing lost", await until(async () => (await shown(page)) === all - have), `${String(have)} + ${String(await shown(page))} of ${String(all)}`)
  check('the book has spells and lacks some', have > 100 && have < all, String(have))
  await page.click(LACK)
  check('off is every spell again', await until(async () => (await shown(page)) === all))
  check('the export line is drawn once', (await countOf(page, id('spellbook-dump-line'))) === 1)
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, log, close } = await launchOnFixture('e2e-planner.log')
  try {
    const page = await mainWindow(app)
    await steps(app, page, log.installDir)
    if (failures.length) await dumpArtifacts(page, 'spellbook-ownership-FAIL')
  } finally {
    await close()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
