/**
 * Headless Electron integration test for THE IGNORED (DON'T CARE) FACTIONS, PER CHARACTER (owner,
 * 2026-12-02, asked whether ignores stay per machine: "ignores per character").
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): with two characters staged in one install, a mark
 * made before the change (the old per-machine key, seeded and then a relaunch, as an upgrade sees it)
 * shows on the Factions tab for both characters on first sight; a mark made on one is not on the
 * other after a switch; a mark removed on the other does not come back; switching back finds the
 * first character's marks as it left them; the old key is kept. The switch is the app's own
 * `setCharacter` (what the title-bar picker calls; character-switch.e2e.mts does the same). The
 * carry-over and guard rules are unit-tested in tests/factionDontCareStore.test.mts.
 *
 * Both characters get the committed faction dump (`<char>_<server>-<CLASS>-Factions.txt`); the two
 * factions used are ones that dump has touched and not maxed, so the default view lists them.
 *
 * Run: `npm run test:e2e -- factions-ignore`.
 */
import { copyFileSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

const OTHER = 'Alterna'
/** Marked on the machine before the change: every character starts with it. */
const SEEDED = 'Antonius Bayle'
/** Marked on Primitive after the change: Alterna never sees it. */
const MARKED = 'Arcane Scientists'
const MACHINE_KEY = 'eq.factionsDontCare'
const BY_CHARACTER_KEY = 'eq.factionsDontCare.byCharacter'
const SEARCH = 'input[data-testid="factions-search"]'
const TOGGLE = '[data-testid="factions-dont-care-toggle"]'

/** The committed faction dump, staged as `name`'s. */
function stageFactionDump(log: FixtureLog, name: string): void {
  const at = join(log.installDir, `${name}_freeport-WAR-Factions.txt`)
  copyFileSync(join(import.meta.dirname, '..', 'fixtures', 'Drywrought_oggok-WAR-Factions.txt'), at)
  const now = new Date()
  utimesSync(at, now, now)
}

/** Switch through the app's own bridge and wait until the window names the new character. */
async function switchTo(page: Page, logPath: string, name: string): Promise<boolean> {
  await page.evaluate((p) => (window as unknown as { eq: { setCharacter: (x: string) => Promise<unknown> } }).eq.setCharacter(p), logPath)
  const now = await settle(
    () => page.evaluate(async () => (await (window as unknown as { eq: { getCharacter: () => Promise<{ name?: string } | null> } }).eq.getCharacter())?.name ?? ''),
    (n) => n === name,
    { timeoutMs: 60_000 }
  )
  return now === name
}

/** The row's Ignore box for a faction (searched by name): ticked, unticked, or null when not drawn. */
async function ignoreBox(page: Page, name: string): Promise<{ id: string; on: boolean } | null> {
  await page.fill(SEARCH, name)
  return settle(
    () =>
      page.evaluate(
        ([n, t]) => {
          for (const r of document.querySelectorAll('[data-testid^="factions-row-"]')) {
            if ((r.querySelector('td span')?.textContent?.trim().toLowerCase() ?? '') !== n) continue
            const box = r.querySelector(t)
            if (box === null) return null
            return { id: r.getAttribute('data-testid') ?? '', on: box.classList.contains('Mui-checked') }
          }
          return null
        },
        [name.toLowerCase(), TOGGLE] as const
      ),
    (b) => b !== null,
    { timeoutMs: 30_000 }
  )
}

/** Wait for the box to read `on`; returns what it last read. */
async function boxReads(page: Page, name: string, on: boolean): Promise<boolean | null> {
  await ignoreBox(page, name)
  const b = await settle(() => ignoreBox(page, name), (x) => x?.on === on, { timeoutMs: 10_000 })
  return b?.on ?? null
}

async function flip(page: Page, name: string): Promise<void> {
  const b = await ignoreBox(page, name)
  if (b !== null) await page.click(`[data-testid="${b.id}"] ${TOGGLE} input`)
}

async function openFactions(page: Page): Promise<void> {
  await page.click('[data-testid="nav-factions"]', { timeout: 30_000 })
  await page.waitForSelector(SEARCH, { timeout: 60_000 })
}

/** Launch 1: make sure Primitive is attached, then leave the install as the app before the change did:
 *  one machine set, no per-character marks. */
async function seedOldInstall(page: Page, log: FixtureLog): Promise<void> {
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  await switchTo(page, log.logPath, 'Primitive')
  await page.evaluate(
    ([m, b, v]) => {
      localStorage.removeItem(b)
      localStorage.setItem(m, v)
    },
    [MACHINE_KEY, BY_CHARACTER_KEY, JSON.stringify([SEEDED.toLowerCase()])] as const
  )
}

async function stepPerCharacter(page: Page, log: FixtureLog): Promise<void> {
  const other = log.others[OTHER] ?? ''
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  if (!check('Primitive is attached', await switchTo(page, log.logPath, 'Primitive'))) return
  await openFactions(page)
  check('a mark made before the change shows for Primitive on first sight', (await boxReads(page, SEEDED, true)) === true)
  await flip(page, MARKED)
  check('ignoring a faction on Primitive ticks it', (await boxReads(page, MARKED, true)) === true)

  if (!check(`switching to ${OTHER} works`, await switchTo(page, other, OTHER))) return
  check(`the old mark shows for ${OTHER} on first sight too`, (await boxReads(page, SEEDED, true)) === true)
  check(`Primitive's new mark is not on ${OTHER}`, (await boxReads(page, MARKED, false)) === false)
  await flip(page, SEEDED)
  check(`unticking the old mark on ${OTHER} unticks it`, (await boxReads(page, SEEDED, false)) === false)

  if (!check('switching back to Primitive works', await switchTo(page, log.logPath, 'Primitive'))) return
  check("Primitive's marks are as it left them (old mark)", (await boxReads(page, SEEDED, true)) === true)
  check("Primitive's marks are as it left them (new mark)", (await boxReads(page, MARKED, true)) === true)

  if (!check(`switching to ${OTHER} again works`, await switchTo(page, other, OTHER))) return
  check(`the mark removed on ${OTHER} does not come back`, (await boxReads(page, SEEDED, false)) === false)
  const machine = await page.evaluate((k) => localStorage.getItem(k), MACHINE_KEY)
  check('the old per-machine key is kept as it was', machine === JSON.stringify([SEEDED.toLowerCase()]), String(machine))
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log', { others: { [OTHER]: 'e2e-copy.log' } })
  stageFactionDump(log, 'Primitive')
  stageFactionDump(log, OTHER)
  const userData = makeUserData()
  try {
    const first = await launchOnFixture(log, { userData })
    try {
      await seedOldInstall(await mainWindow(first.app), log)
    } finally {
      await first.close()
    }
    const second = await launchOnFixture(log, { userData })
    let page: Page | null = null
    try {
      page = await mainWindow(second.app)
      await stepPerCharacter(page, log)
      if (failures.length) await dumpArtifacts(page, 'factions-ignore-FAIL')
    } finally {
      await second.close()
    }
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
