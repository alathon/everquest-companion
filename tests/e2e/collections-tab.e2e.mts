/**
 * Headless Electron spec for RESEARCH > COLLECTIONS (plans/2026-12-02-collections.md; owner,
 * 2026-12-02: "ok have it built").
 *
 * The values are pinned without a window in tests/collectionsCatalogue.test.mts: the five-table
 * join, the slot masks, the one layout and the owner's both-ways slot check, the held join, search,
 * and the filter view model. This spec proves only the WIRING a real app adds:
 *   - main reads `<install>/Resources/Collection*.txt` and the tab draws a case per page;
 *   - the `/outputfile inventory` dump reaches the cells (one held, one missing) and the hover card;
 *   - a filter, the search and a hit's jump reach the screen;
 *   - the saved look (Display case / Simple list) and Compact survive a reload;
 *   - an install without the files says so instead of drawing nothing.
 *
 * The collection files are HAND-AUTHORED here (invented book, chapter and page names, the client's
 * caret-table shape, real slot masks), and the item ids are ones the committed Primitive inventory
 * dump really holds, so "held" is the dump talking and not the spec.
 *
 * Run: `npm run test:e2e -- collections-tab`. Set `EQ_E2E_SHOTS=<folder>` for pictures.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'
import { hoverAt } from './settle.mjs'

const NAV = '[data-testid="nav-collections"]'
const VIEW = '[data-testid="collections-view"]'
const CASE = '[data-testid="collections-case"]'
const CELL = '[data-testid="collections-cell"]'
const PAGE = '[data-testid="collections-page"]'
const ROW = '[data-testid="collections-row"]'
const cell = (id: number): string => `${CELL}[data-item-id="${String(id)}"]`
const TIP = '.MuiTooltip-tooltip'

/** Worn in tests/fixtures/Primitive_freeport-Inventory.txt (Head, Hands, Primary). */
const HELMET = 4851
const GLOVES = 11624
const BLADE = 27709
/** In no dump: the two items the character is missing. */
const BOOTS = 990001
const SHIELD = 990002

const HEAD = 1 << 2
const HANDS = 1 << 12
const PRIMARY = 1 << 13
const SECONDARY = 1 << 14
const FEET = 1 << 19

/** The five client tables, as the game writes them (caret rows under a `#` header). */
const FILES: Record<string, string> = {
  'CollectionBooks.txt': '#ID^TITLE^ACHIEVEMENT_ID^FEATURE_ID^\n1^Fixture Book^^9001^\n',
  'CollectionChapters.txt': '#ID^BOOK_ID^TITLE^ART_INDEX^ACHIEVEMENT_ID^\n1^1^Fixture Chapter^1^20001001^\n',
  'CollectionPages.txt': '#ID^CHAPTER_ID^TITLE^ART_INDEX^ACHIEVEMENT_ID^\n1^1^Fixture Armor^0^^\n2^1^Fixture Blades^0^^\n',
  'CollectionItems.txt': [
    '#SLOT_ID^ITEM_ID^SOURCE_GEOMETRY_ID^ITEM_NAME^SLOT_MASK^',
    `0^${String(HELMET)}^0^Valorium Helmet^${String(HEAD)}^`,
    `1^${String(GLOVES)}^0^Gauntlets of Fiery Might^${String(HANDS)}^`,
    `2^${String(BOOTS)}^0^Fixture Missing Boots^${String(FEET)}^`,
    `3^${String(BLADE)}^0^Thelvorn, Blade of Light^${String(PRIMARY)}^`,
    `4^${String(SHIELD)}^0^Fixture Missing Shield^${String(SECONDARY)}^`
  ].join('\n'),
  'CollectionItemPages.txt': [
    '#ID^COLLECTION_ITEM_SLOT_ID^COLLECTION_PAGE_ID^LAYOUT_INDEX^ACHIEVEMENT_ID^',
    '10^0^1^0^^',
    '11^1^1^1^^',
    '12^2^1^2^^',
    '13^3^2^0^^',
    '14^4^2^1^^'
  ].join('\n')
}

function writeCollectionFiles(installDir: string): void {
  const dir = join(installDir, 'Resources')
  mkdirSync(dir, { recursive: true })
  for (const [name, text] of Object.entries(FILES)) writeFileSync(join(dir, name), `${text}\n`)
}

let APP: ElectronApplication | null = null

/** A picture of the hidden window (capturePage, as nav-rail.e2e.mts takes them). */
async function shoot(p: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '' || APP === null) return
  try {
    const win = await APP.browserWindow(p)
    const b64 = await win.evaluate(async (w) => {
      const b = w.getContentBounds()
      const rect = { x: 0, y: 0, width: b.width, height: b.height }
      w.webContents.invalidate()
      await new Promise((r) => setTimeout(r, 300))
      return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
    })
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
  } catch (err) {
    console.log(`shot ${name}: ${String(err)}`)
  }
}

const attr = (p: Page, sel: string, name: string): Promise<string | null> =>
  p.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null)
const appears = (p: Page, sel: string, ms = 30_000): Promise<boolean> =>
  p.waitForSelector(sel, { timeout: ms }).then(
    () => true,
    () => false
  )
const countIs = async (p: Page, sel: string, n: number): Promise<number> =>
  settle(() => countOf(p, sel), (c) => c === n, { timeoutMs: 8_000 })

async function openTab(p: Page): Promise<boolean> {
  if (!check('the app lands on the nav', await appears(p, NAV, 60_000))) return false
  await p.click(NAV, { timeout: 30_000 })
  return check('Research > Collections opens', await appears(p, VIEW))
}

/** Reload the window and come back to the tab: what a restart does to the saved choices. */
async function reloadTab(p: Page): Promise<boolean> {
  await p.reload()
  return openTab(p)
}

async function stepDrawsTheFiles(p: Page): Promise<void> {
  check('the chapter from the files is listed', (await countIs(p, '[data-testid="collections-chapter"]', 1)) === 1)
  check('one case per page', (await countIs(p, CASE, 2)) === 2)
  check('one cell per collection item', (await countIs(p, CELL, 5)) === 5)
  check('the chapter reward box names the achievement', await appears(p, '[data-testid="collections-reward"]', 5_000))
  await shoot(p, '1-case')
}

async function stepDumpReachesCells(p: Page): Promise<void> {
  const held = await settle(() => attr(p, cell(HELMET), 'data-held'), (v) => v === 'worn', { timeoutMs: 20_000 })
  check('the inventory dump marks a worn item as worn', held === 'worn', `data-held ${String(held)}`)
  check('an item in no dump reads missing', (await attr(p, cell(BOOTS), 'data-held')) === 'missing')
  check('the pointer reaches the cell', await hoverAt(p, cell(HELMET), 0.5, 0.5))
  const tip = await settle(
    () => p.$$eval(TIP, (els) => els.map((e) => (e as HTMLElement).innerText).join(' | ')).catch(() => ''),
    (t) => t.includes('Wearing'),
    { timeoutMs: 8_000 }
  )
  check('the hover card says where it is held', tip.includes('Wearing'), tip.slice(0, 120))
  await p.mouse.move(0, 0)
}

async function stepFilterAndSearch(p: Page): Promise<void> {
  // The case keeps every cell in its place and dims what the filter hides (the list drops it).
  const lit = `${CELL}[data-dim="0"]`
  await p.click('[data-testid="collections-filter-miss"]')
  const missing = await countIs(p, lit, 2)
  check('the Missing filter leaves only the missing cells lit', missing === 2, `lit ${String(missing)}`)
  check('…and dims the rest in place', (await countOf(p, CELL)) === 5)
  await p.click('[data-testid="collections-filter-all"]')
  await countIs(p, lit, 5)

  await p.fill('[data-testid="collections-search"]', 'Thelvorn')
  const hits = '[data-testid="collections-hits"] button'
  check('search lists a hit', (await settle(() => countOf(p, hits), (n) => n > 0, { timeoutMs: 8_000 })) > 0)
  await p.click(hits)
  const inView = await settle(
    () =>
      p.$eval(cell(BLADE), (el) => {
        const r = el.getBoundingClientRect()
        return r.top >= 0 && r.bottom <= window.innerHeight
      }).catch(() => false),
    (v) => v,
    { timeoutMs: 8_000 }
  )
  check('picking the hit brings its cell into view', inView)
  await p.fill('[data-testid="collections-search"]', '')
}

async function stepLookIsSaved(p: Page): Promise<void> {
  await p.click('[data-testid="collections-look-list"]')
  check('Simple list draws a page box per page', (await countIs(p, PAGE, 2)) === 2)
  check('…a row per item, and no cases', (await countIs(p, ROW, 5)) === 5 && (await countOf(p, CASE)) === 0)
  await shoot(p, '2-list')
  if (!(await reloadTab(p))) return
  check('the list look survives a reload', (await countIs(p, PAGE, 2)) === 2 && (await countOf(p, CASE)) === 0)
  await p.click('[data-testid="collections-look-case"]')
  check('Display case comes back', (await countIs(p, CASE, 2)) === 2)
}

/** An item's click opens the Loot drill-down, as on every older tab, and its Back returns here (audit 2026-12-03, A15). */
async function stepItemOpensLoot(p: Page): Promise<void> {
  const item = `${CELL}, [data-testid="collections-row"]`
  if (!check('a collection item is on screen to click', (await countOf(p, item)) > 0)) return
  await p.locator(item).first().click()
  const title = await p.waitForSelector('[data-testid="loot-detail-title"]', { timeout: 15_000 }).then((e) => e.textContent(), () => null)
  check("a collection item's click opens its Loot drill-down", title !== null && title !== '', String(title))
  await p.click('[data-testid="loot-back"]').catch(() => undefined)
  check('Back returns to the Collections tab', await p.waitForSelector('[data-testid="collections-view"]', { timeout: 15_000 }).then(() => true, () => false))
}

async function stepCompactIsSaved(p: Page): Promise<void> {
  const compactCount = (): Promise<number> => countOf(p, `${CASE}[data-compact="1"]`)
  await p.click('[data-testid="collections-compact-all"]')
  check('Compact all folds every case', (await settle(compactCount, (n) => n === 2, { timeoutMs: 8_000 })) === 2)
  await shoot(p, '3-compact')
  await p.click(`${CASE} [data-testid="collections-fold"]`)
  check('one case opens on its own', (await settle(compactCount, (n) => n === 1, { timeoutMs: 8_000 })) === 1)
  if (!(await reloadTab(p))) return
  check('compact, and the one open case, survive a reload', (await settle(compactCount, (n) => n === 1, { timeoutMs: 8_000 })) === 1)
}

async function withApp(log: FixtureLog | string, tag: string, run: (p: Page) => Promise<void>): Promise<void> {
  const launched = await launchOnFixture(log, { inventory: 'Primitive_freeport-Inventory.txt' })
  APP = launched.app
  try {
    const page = await mainWindow(launched.app)
    const errors: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    await run(page)
    check(`no renderer console errors (${tag})`, errors.length === 0, errors.slice(0, 3).join(' | '))
    await dumpArtifacts(page, failures.length ? `${tag}-FAIL` : `${tag}-pass`)
  } finally {
    await launched.close()
    APP = null
  }
}

async function main(): Promise<void> {
  buildIfStale()

  console.log('launch 1: an install with the collection files and an inventory dump…')
  const log = stageFixture('e2e-copy.log', { inventory: 'Primitive_freeport-Inventory.txt' })
  writeCollectionFiles(log.installDir)
  try {
    await withApp(log, 'collections-tab', async (p) => {
      if (!(await openTab(p))) return
      await stepDrawsTheFiles(p)
      await stepDumpReachesCells(p)
      await stepFilterAndSearch(p)
      await stepLookIsSaved(p)
      await stepCompactIsSaved(p)
      await stepItemOpensLoot(p)
    })
  } finally {
    await log.dispose()
  }

  console.log('launch 2: an install without the files…')
  await withApp('e2e-copy.log', 'collections-no-files', async (p) => {
    if (!(await openTab(p))) return
    check('the tab says the files are missing', await appears(p, '[data-testid="collections-no-files"]', 15_000))
  })

  reportRun()
}

void main()
