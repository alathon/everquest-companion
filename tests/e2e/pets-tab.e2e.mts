/**
 * Headless Electron spec for RESEARCH > PETS, the Pet Den (fork #18, owner 2026-12-04).
 *
 * The values are pinned without a window in tests/petPlan.test.mts (pet scoring, the class rule,
 * the plan, procs, the search) and engine `pet_gear.rs` (the `/pet inventory check` block). This
 * spec proves only the WIRING a real app adds:
 *   - the nav row opens the tab (a lazy chunk);
 *   - a `/pet inventory check` block appended to the log reaches "Wearing now" with its stamp;
 *   - the `/outputfile inventory` dump reaches the storage table, and the search narrows it;
 *   - the plan card draws, and the pet picker reaches it;
 *   - the check survives a reload;
 *   - the gear index reaches the pet wishlist;
 *   - an out-link opens its tab (Pet buffs to Buffs) and the nav brings the Pet Den back;
 *   - the Pet facts section draws, and its level slider changes the pet spell;
 *   - the Exaltations section draws the pet items' sockets (the dump's socket rows reach it), the
 *     proc, to-go-get and worn cards and the tests to run, its view switch reaches the pet's own
 *     items, and its link opens Best gear (and Best gear's proc swap link opens it, when shown);
 *   - a claimed pet (`/pet leader`) is named under Your pets, and the nav row carries "(beta)".
 *
 * Run: `npm run test:e2e -- pets-tab`.
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

const NAV = '[data-testid="nav-pets"]'
const VIEW = '[data-testid="pets-view"]'
const WORN_ROW = '[data-testid="pets-worn-row"]'
const STORAGE_ROW = '[data-testid="pets-storage-row"]'
const PLAN_ROW = '[data-testid="pets-plan-row"]'
const SEARCH = '[data-testid="pets-search"]'

const appears = (p: Page, sel: string, ms = 30_000): Promise<boolean> =>
  p.waitForSelector(sel, { timeout: ms }).then(
    () => true,
    () => false
  )

async function openTab(p: Page): Promise<boolean> {
  if (!check('the app lands on the nav', await appears(p, NAV, 60_000))) return false
  await p.click(NAV, { timeout: 30_000 })
  return check('Research > Pets opens the Pet Den', await appears(p, VIEW))
}

async function stepCheckReachesWearing(p: Page, log: FixtureLog): Promise<void> {
  check('before a check the tab says how to get one', await appears(p, '[data-testid="pets-no-check"]', 15_000))
  const at = new Date()
  log.appendAt(new Date(at.getTime() - 2_000), "Zenektik says, 'My leader is Primitive.'")
  log.appendAt(at, 'Your pet has the following items equipped:', 'Primary: Fangol +10', 'Chest: Red Dragonscale Armor +6', 'Shoulders: Sode of Empowerment +6')
  log.appendAt(new Date(at.getTime() + 2_000), 'You say, \'done\'')
  const rows = await settle(() => countOf(p, WORN_ROW), (n) => n === 3, { timeoutMs: 30_000 })
  check('the /pet inventory check block reaches Wearing now', rows === 3, `rows ${String(rows)}`)
  const stampText = await p.$eval('[data-testid="pets-checked"]', (el) => (el as HTMLElement).innerText).catch(() => '')
  check('Wearing now says when it was checked', stampText.startsWith('checked '), stampText)
  const named = await settle(() => p.$eval('[data-testid="pets-names"]', (el) => (el as HTMLElement).innerText).catch(() => ''), (t) => t.includes('Zenektik'), { timeoutMs: 15_000 })
  check('the claimed pet is named under Your pets', named.includes('Zenektik'), named)
  check('the nav row carries the beta mark', (await countOf(p, '[data-testid="nav-pets-beta"]')) === 1)
}

async function stepDumpReachesStorage(p: Page): Promise<void> {
  const n = await settle(() => countOf(p, STORAGE_ROW), (c) => c > 0, { timeoutMs: 30_000 })
  check('the inventory dump reaches the storage table', n > 0, `rows ${String(n)}`)
  await p.fill(SEARCH, 'zzzz-no-such-item')
  check('the search narrows the table', (await settle(() => countOf(p, STORAGE_ROW), (c) => c === 0, { timeoutMs: 8_000 })) === 0)
  await p.fill(SEARCH, '')
  check('clearing the search brings the rows back', (await settle(() => countOf(p, STORAGE_ROW), (c) => c === n, { timeoutMs: 8_000 })) === n)
}

async function stepPlanAndPicker(p: Page): Promise<void> {
  await p.click('[data-testid="pets-type-magWater"]')
  const listed = await settle(() => p.$eval('[data-testid="pets-list"]', (el) => (el as HTMLElement).innerText).catch(() => ''), (t) => t.includes('Magician water'), { timeoutMs: 8_000 })
  check('a picked pet type is listed under Your pets', listed.includes('Magician water'), listed)
  // Picks, or the plain word that the pet's gear is already the best (never a worse set).
  const planOrBest = async (): Promise<number> => (await countOf(p, PLAN_ROW)) + (await countOf(p, '[data-testid="pets-plan-best"]'))
  const plan = await settle(planOrBest, (c) => c > 0, { timeoutMs: 15_000 })
  check('the plan card lists picks or says the gear is the best', plan > 0, `rows ${String(plan)}`)
  const change = await p.$eval('[data-testid="pets-score-change"]', (el) => (el as HTMLElement).innerText).catch(() => '')
  check('the change is never negative', !change.startsWith('-'), change)
  await p.click('[data-testid="pets-mode-tank"]')
  check('Tank mode still draws the plan', (await settle(planOrBest, (c) => c > 0, { timeoutMs: 8_000 })) > 0)
}

async function stepSurvivesReload(p: Page): Promise<void> {
  await p.reload()
  if (!(await openTab(p))) return
  const rows = await settle(() => countOf(p, WORN_ROW), (n) => n === 3, { timeoutMs: 30_000 })
  check('the check survives a reload', rows === 3, `rows ${String(rows)}`)
}

async function stepWishAndLinks(p: Page): Promise<void> {
  const wish = await settle(() => countOf(p, '[data-testid="pets-wish-row"]'), (c) => c > 0, { timeoutMs: 30_000 })
  check('the gear index reaches the pet wishlist', wish > 0, `rows ${String(wish)}`)
  await p.click('[data-testid="pets-out-links"] >> text=Pet buffs')
  check('Pet buffs opens the Buffs tab', await appears(p, '[data-testid="buffs-allow-mode"]', 15_000))
  await p.click(NAV)
  check('the nav brings the Pet Den back', await appears(p, VIEW, 15_000))
  await p.click('[data-testid="pets-section-facts"]')
  check('the Pet facts section draws the pet table', await appears(p, '[data-testid="pets-facts"]', 10_000))
  const shamanSpell = (): Promise<string> =>
    p.$$eval('[data-testid="pets-facts-row"]', (rows) => rows.map((r) => (r as HTMLElement).innerText).find((t) => t.startsWith('Shaman spirit')) ?? '').catch(() => '')
  await p.focus('[data-testid="pets-facts-level"] input')
  await p.keyboard.press('End')
  const high = await settle(shamanSpell, (t) => t.includes('Frenzied Spirit'), { timeoutMs: 8_000 })
  await p.keyboard.press('Home')
  const low = await settle(shamanSpell, (t) => t.includes('Companion Spirit'), { timeoutMs: 8_000 })
  check('the level slider moves the table to another pet spell', high.includes('Frenzied Spirit') && low.includes('Companion Spirit'), `${high} / ${low}`)
  await p.click('[data-testid="pets-section-gear"]')
  check('Gear comes back', await appears(p, '[data-testid="pets-your"]', 10_000))
}

async function stepExaltations(p: Page): Promise<void> {
  await p.click('[data-testid="pets-section-exalt"]')
  const rows = await settle(() => countOf(p, '[data-testid="pets-exalt-row"]'), (c) => c > 0, { timeoutMs: 15_000 })
  check("the Exaltations section lists Best gear's items with their sockets", rows > 0, `rows ${String(rows)}`)
  check('the proc card draws', await appears(p, '[data-testid="pets-exalt-procs"]', 5_000))
  check('the worn card draws (the worn effects looked up)', await appears(p, '[data-testid="pets-exalt-worn"]', 5_000))
  check('the Proc Exaltations to go get card draws (the gear index reaches it)', await appears(p, '[data-testid="pets-exalt-wish"]', 5_000))
  check('the tests to run draw', await appears(p, '[data-testid="pets-exalt-tests"]', 5_000))
  await p.click('[data-testid="pets-exalt-view-now"]')
  // The check of stepCheckReachesWearing is on the pet: its items' sockets are unknown.
  const unknown = await settle(() => p.$$eval('[data-testid="pets-exalt-row"]', (els) => els.map((e) => (e as HTMLElement).innerText).join(' ')).catch(() => ''), (t) => t.includes('unknown'), { timeoutMs: 8_000 })
  check("What the pet wears lists the pet's items, their sockets unknown", unknown.includes('On your pet') && unknown.includes('unknown'), unknown.slice(0, 120))
  // The pet's Fangol +10 is a weapon, so the proc card carries its link to Best gear.
  await p.click('[data-testid="pets-exalt-procs"] >> text=Best gear lists the swap too')
  check("the proc card's link opens Best gear", await appears(p, '[data-testid="pets-best"]', 5_000))
  // Best gear's proc swap list shows only when a picked weapon's proc is above the pet; its link goes back.
  if ((await countOf(p, '[data-testid="pets-open-exalt"]')) > 0) {
    await p.click('[data-testid="pets-open-exalt"] >> text=Exaltations')
    check("Best gear's proc swap link opens Exaltations", await appears(p, '[data-testid="pets-exaltations"]', 5_000))
    await p.click('[data-testid="pets-section-gear"]')
  }
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log', { inventory: 'Primitive_freeport-Inventory.txt' })
  try {
    const launched = await launchOnFixture(log, { inventory: 'Primitive_freeport-Inventory.txt' })
    try {
      const page = await mainWindow(launched.app)
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('pageerror', (e) => errors.push(String(e)))
      if (await openTab(page)) {
        await stepCheckReachesWearing(page, log)
        await stepDumpReachesStorage(page)
        await stepPlanAndPicker(page)
        await stepSurvivesReload(page)
        await stepWishAndLinks(page)
        await stepExaltations(page)
      }
      check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
      await dumpArtifacts(page, failures.length ? 'pets-tab-FAIL' : 'pets-tab-pass')
    } finally {
      await launched.close()
    }
  } finally {
    await log.dispose()
  }
  reportRun()
}

void main()
