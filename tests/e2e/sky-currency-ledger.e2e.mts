/**
 * Headless Electron spec for THE CURRENCY LEDGER on the Plane of Sky tab (owner, 2026-12-06: "currency items that
 * don't show up need to be LEDGER counted (INCOMING vs OUTGOING)"), under the default count source, Export only.
 *
 * A Wind Rune is never in an `/outputfile inventory` export, so the tab counts it from the log: the loot line (the
 * game's "stored it in your currency" form) adds one, and a completed hand-in takes it off, to ANY NPC (the count
 * before the ledger took off only the hand-ins of a Sky quest that needs it). The Azarack Skin beside it reads the
 * export alone: looted with no export, it stays 0. The rules are tests/currencyLedger.test.mts.
 *
 * Run: `npm run test:e2e -- sky-currency-ledger`.
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'

const NAV_SKY = '[data-testid="nav-posky"]'
const NAV_OVERVIEW = '[data-testid="nav-overview"]'
const SEARCH = '[data-testid="posky-search"]'
const COUNTS = '[data-testid="posky-counts"]'
const ROW = '[data-testid="posky-quest-row"]'
const SUMMARY = `${ROW} .MuiAccordionSummary-root`
const SOURCE = '[data-testid="posky-count-source"]'

const QUEST = 'Beastlord Test of Azarack'
const RUNE = 'Wind Rune Heda'
/** how the tab names it, the game's Currencies tab way (requirements/sky-rune-names.md) */
const RUNE_SHOWN = 'Heda Wind Rune'
const SKIN = 'Azarack Skin'

function filteredCount(page: Page): Promise<number | null> {
  return page.evaluate((sel) => {
    const m = /(\d+) of (\d+) quests/.exec(document.querySelector(sel)?.textContent ?? '')
    return m ? Number(m[1]) : null
  }, COUNTS)
}

/** "have/need" off an item row of the expanded quest. */
function haveText(page: Page, item: string): Promise<string | null> {
  return page.evaluate((name) => {
    const row = [...document.querySelectorAll('tr')].find((tr) => (tr.cells[1]?.textContent ?? '').trim().startsWith(name))
    if (!row) return null
    return /^\s*(\d+\/\d+)/.exec(row.cells[2]?.textContent ?? '')?.[1] ?? null
  }, item)
}

async function openTheQuest(page: Page): Promise<boolean> {
  await page.click(NAV_SKY, { timeout: 30_000 })
  if (!check('the Sky tab opens on its filter bar', await page.waitForSelector(SEARCH, { timeout: 60_000 }).then(() => true, () => false))) return false
  const source = await page.evaluate((s) => (document.querySelector(s) as HTMLElement | null)?.innerText.trim() ?? '', SOURCE)
  check('it counts by the default, Export only', source.includes('Export only'), source)
  await page.fill(`${SEARCH} input`, QUEST)
  const only = await settle(() => filteredCount(page), (n) => n === 1, { timeoutMs: 30_000 })
  if (!check(`the search narrows to ${QUEST} alone`, only === 1, `filtered=${String(only)}`)) return false
  await page.click(SUMMARY, { timeout: 15_000 })
  const have = await settle(() => haveText(page, RUNE_SHOWN), (v) => v !== null, { timeoutMs: 20_000 })
  return check('…and expanding it draws the item table', have === '0/1', String(have))
}

async function main(): Promise<void> {
  buildIfStale()
  const launched = await launchOnFixture('e2e-copy.log')
  let page: Page | null = null
  try {
    page = await mainWindow(launched.app)
    await page.waitForSelector(NAV_OVERVIEW, { timeout: 60_000 })
    if (!(await openTheQuest(page))) throw new Error('never reached the expanded Sky quest')
    launched.log.appendAt(new Date(), `You looted a ${RUNE} from an azarack's corpse and stored it in your currency`, `--You have looted an ${SKIN} from Protector of Sky's corpse.--`)
    const rune = await settle(() => haveText(page as Page, RUNE_SHOWN), (v) => v === '1/1', { timeoutMs: 45_000 })
    check('INCOMING: the rune "stored in your currency" counts at once, from the log', rune === '1/1', String(rune))
    check('…while the skin, which the export would hold, waits for the export', (await haveText(page, SKIN)) === '0/1', String(await haveText(page, SKIN)))
    launched.log.appendAt(new Date(), `You offered 1 ${RUNE} to Holwin.`, 'You complete the trade with Holwin.')
    const gone = await settle(() => haveText(page as Page, RUNE_SHOWN), (v) => v === '0/1', { timeoutMs: 45_000 })
    check('OUTGOING: handed to an NPC this quest does not name, it comes off', gone === '0/1', String(gone))
    if (failures.length) await dumpArtifacts(page, 'sky-currency-ledger-FAIL')
  } finally {
    await launched.close()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  process.exitCode = 1
})
