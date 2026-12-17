/**
 * Headless Electron spec for STATS/DATA > INVENTORY (fork #34, manlaan; the owner, 2026-12-16: "I think
 * inventory as a tab, and then on the gear > character tab you can add a comment/llink somehwere on the page
 * also"; requirements/inventory.md).
 *
 * The rules are pinned without a window in tests/inventoryTab.test.mts. This proves the WIRING:
 *   - the newest export reaches the tab through main, with its age, place buttons for the lanes it has (the
 *     Dragon's Hoard and sockets too) and a tag saying what an item is for;
 *   - a place, a use, the search and Clear filters narrow the list and put it back;
 *   - Keep and Junk stay over a reload, press off again, and never open the item;
 *   - a picked column is drawn and stays; a row opens the item's page and Back returns;
 *   - Gear > Character's line opens the tab.
 *
 * Run: `npm run test:e2e -- inventory-tab`. `EQ_E2E_SHOTS=<folder>` takes pictures; `EQ_E2E_INVENTORY=<file>`
 * lists another export instead (pictures only, no counts checked).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'

const VIEW = '[data-testid="inventory-view"]'
const ROW = '[data-testid="inventory-row"]'
const COUNT = '[data-testid="inventory-count"]'
const at = (id: string): string => `[data-testid="${id}"]`

/** Hand-written in the client's shape: `Hoard <n>` and `-Slot<n>` rows as the owner's exports spell them. */
const DUMP = [
  'Location\tName\tID\tCount\tSlots',
  'Head\tCrown of Rile +4\t1\t1\t10',
  'Head-Slot7\tBatfang Headband (Exaltation)\t2\t1\t0',
  'General 1\tSpacious Rucksack\t3\t1\t24',
  'General 1-Slot1\tBone Chips\t13073\t20\t0',
  'General 1-Slot2\tBone Chips\t13073\t7\t0',
  'General 1-Slot3\tMinotaur Blood\t4\t1\t0',
  'General 1-Slot4\tAn Item Nobody Wrote Down\t5\t1\t0',
  'Bank1\tMinotaur Blood\t4\t3\t0',
  'Personal-Depot1\tSpider Silk\t13099\t40\t0',
  'Hoard 1\tSilken Strands\t6\t1\t0',
  '',
  'KeyRing\tName\tID',
  'Equipment\tCloak of Flames\t7'
].join('\r\n')

/** One row per name and place: the eleven rows above, less one (two stacks of Bone Chips are one). */
const LISTED = 10

let APP: ElectronApplication | null = null

/** A picture of the hidden window (docs/community/agent/WORKFLOW.md, "Screenshots of the hidden app"). */
async function shoot(p: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '' || APP === null) return
  try {
    const win = await APP.browserWindow(p)
    const b64 = await win.evaluate(async (w) => {
      const b = w.getContentBounds()
      const rect = { x: 0, y: 0, width: b.width, height: b.height }
      for (const ms of [300, 300]) {
        w.webContents.invalidate()
        await w.webContents.capturePage(rect, { stayHidden: true })
        await new Promise((r) => setTimeout(r, ms))
      }
      w.webContents.invalidate()
      return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
    })
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
  } catch (err) {
    console.log(`shot ${name}: ${String(err)}`)
  }
}

const text = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText).catch(() => '')
const appears = (p: Page, sel: string, ms = 30_000): Promise<boolean> =>
  p.waitForSelector(sel, { timeout: ms }).then(
    () => true,
    () => false
  )
const counted = (p: Page, want: string): Promise<string> => settle(() => text(p, COUNT), (t) => t === want, { timeoutMs: 15_000 })
const rowOf = (p: Page, name: string) => p.locator(ROW, { hasText: name }).first()

async function openTab(p: Page): Promise<boolean> {
  if (!check('the app lands on the nav', await appears(p, at('nav-inventory'), 60_000))) return false
  await p.click(at('nav-inventory'), { timeout: 30_000 })
  return check('Stats/Data > Inventory opens', await appears(p, VIEW))
}

async function stepLists(p: Page): Promise<void> {
  const all = `${String(LISTED)} of ${String(LISTED)}`
  check('one row per item and place', (await counted(p, all)) === all, await text(p, COUNT))
  check("the export's age is shown", await appears(p, at('inventory-outputfile'), 10_000))
  for (const place of ['worn', 'bags', 'bank', 'depot', 'hoard', 'keyring', 'socket']) check(`a ${place} button`, (await countOf(p, at(`inventory-place-${place}`))) === 1)
  const none = await settle(() => text(p, at('inventory-use-chip-none')), (t) => !t.includes('…'), { timeoutMs: 30_000 })
  check('No known use counts the two Minotaur Blood rows', none === 'No known use (2)', none)
  check('a made-up item reads Not on the wiki', (await rowOf(p, 'An Item Nobody Wrote Down').innerText()).includes('Not on the wiki'))
  check('a stack in two slots is one row', (await rowOf(p, 'Bone Chips').innerText()).includes('27'))
  check('an exaltation says what it is in', /Exaltation[\s\S]*In Crown of Rile \+4/.test(await rowOf(p, 'Batfang Headband').innerText()))
  await shoot(p, '1-list')
}

async function stepFilters(p: Page): Promise<void> {
  await p.click(at('inventory-use-chip-none'))
  check('No known use lists its two rows', (await counted(p, `2 of ${String(LISTED)}`)).startsWith('2 of'))
  await p.click(at('inventory-place-bank'))
  check('…and the bank one of them', (await counted(p, `1 of ${String(LISTED)}`)).startsWith('1 of'))
  check('the pressed buttons say so', (await p.$$eval(`${VIEW} [aria-pressed="true"]`, (els) => els.length)) === 2)
  await p.click(at('inventory-clear-filters'))
  check('Clear filters lists everything again', (await counted(p, `${String(LISTED)} of ${String(LISTED)}`)).startsWith(String(LISTED)))
  await p.fill(at('inventory-search'), 'phara dar')
  check('a mob in the search finds what it drops', (await counted(p, `1 of ${String(LISTED)}`)).startsWith('1 of') && (await rowOf(p, 'Crown of Rile').count()) === 1)
  await p.click(at('inventory-search-clear'))
}

async function stepMarks(p: Page): Promise<void> {
  const junk = rowOf(p, 'Minotaur Blood').locator(at('inventory-mark-junk'))
  await junk.click()
  const marked = await settle(() => text(p, at('inventory-use-chip-junk')), (t) => t === 'Marked junk (2)', { timeoutMs: 8_000 })
  check('Junk marks the item in both places, and the row stays put', marked === 'Marked junk (2)' && (await countOf(p, VIEW)) === 1, marked)
  check('a socket row has no marks', (await rowOf(p, 'Batfang Headband').locator(at('inventory-mark-junk')).count()) === 0)
  await p.click(at('inventory-columns-toggle'))
  await p.click(at('inventory-columns-option-ac'))
  await p.keyboard.press('Escape')
  check('the AC column is drawn', await appears(p, at('inventory-sort-ac'), 8_000))
  await shoot(p, '2-marked')
  await p.reload()
  if (!(await openTab(p))) return
  const kept = await settle(() => text(p, at('inventory-use-chip-junk')), (t) => t === 'Marked junk (2)', { timeoutMs: 15_000 })
  check('the mark and the column survive a reload', kept === 'Marked junk (2)' && (await countOf(p, at('inventory-sort-ac'))) === 1, kept)
  await rowOf(p, 'Minotaur Blood').locator(at('inventory-mark-junk')).click()
  const off = await settle(() => text(p, at('inventory-use-chip-junk')), (t) => t === 'Marked junk (0)', { timeoutMs: 8_000 })
  check('pressed again the mark goes', off === 'Marked junk (0)', off)
}

async function stepDoors(p: Page): Promise<void> {
  await rowOf(p, 'Crown of Rile').click()
  const title = await p.waitForSelector(at('loot-detail-title'), { timeout: 15_000 }).then((e) => e.textContent(), () => null)
  check("a row opens the item's page", title !== null && title.includes('Crown of Rile'), String(title))
  await p.click(at('loot-back')).catch(() => undefined)
  check('Back returns to the list', await appears(p, VIEW, 15_000))
  await p.click(at('nav-gear'))
  await p.click(at('tab-character')).catch(() => undefined)
  if (!check('Gear > Character has the line', await appears(p, at('character-carry-open-inventory'), 20_000))) return
  await shoot(p, '3-character')
  await p.click(at('character-carry-open-inventory'))
  check('…and it opens the Inventory tab', await appears(p, VIEW, 15_000))
  check('with a way back to Character', (await text(p, at('inventory-back'))).toLowerCase().includes('back to character'))
}

/** Pictures of another export: the widest table at two window widths. */
async function tour(p: Page): Promise<void> {
  await settle(() => text(p, at('inventory-use-chip-none')), (t) => !t.includes('…'), { timeoutMs: 60_000 })
  console.log(`tour: ${await text(p, COUNT)} | ${(await text(p, VIEW)).split('\n').slice(0, 60).join(' | ')}`)
  await shoot(p, 'real-1-all')
  await p.click(at('inventory-place-bags'))
  await shoot(p, 'real-2-bags')
  await p.click(at('inventory-columns-toggle'))
  for (const c of ['spot', 'slot', 'ac', 'dmg', 'stats', 'era', 'drops', 'flags']) await p.click(at(`inventory-columns-option-${c}`))
  await shoot(p, 'real-3-picker')
  await p.keyboard.press('Escape')
  await p.click(at('inventory-place-all'))
  await shoot(p, 'real-4-columns')
  await p.click(at('inventory-use-chip-epic'))
  await shoot(p, 'real-5-epic')
}

async function walk(p: Page, steps: readonly ((p: Page) => Promise<void>)[]): Promise<void> {
  for (const step of steps) await step(p)
}

async function main(): Promise<void> {
  buildIfStale()
  const other = process.env.EQ_E2E_INVENTORY
  const log = stageFixture('e2e-copy.log', { inventory: 'Primitive_freeport-Inventory.txt' })
  writeFileSync(join(log.installDir, 'Primitive_freeport-Inventory.txt'), other === undefined ? DUMP : readFileSync(other))
  try {
    const launched = await launchOnFixture(log)
    APP = launched.app
    try {
      const page = await mainWindow(launched.app)
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('pageerror', (e) => errors.push(String(e)))
      if (await openTab(page)) await walk(page, other === undefined ? [stepLists, stepFilters, stepMarks, stepDoors] : [tour])
      check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
      await dumpArtifacts(page, failures.length ? 'inventory-tab-FAIL' : 'inventory-tab-pass')
    } finally {
      await launched.close()
      APP = null
    }
  } finally {
    await log.dispose()
  }
  reportRun()
}

void main()
