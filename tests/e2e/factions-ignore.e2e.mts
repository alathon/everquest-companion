/**
 * Headless Electron integration test for THE IGNORED (DON'T CARE) FACTIONS, ONE LIST PER CHARACTER
 * (owner, 2026-12-02: "ignores per character"; then "how do they have no character picked?", one
 * character per server, no shared list).
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): with two characters staged in one install, a mark
 * made before the change (the old per-machine key, seeded and then a relaunch, as an upgrade sees it)
 * is migrated once to both characters in the folder; a mark made on one is not on the other after a
 * switch; a mark removed on the other does not come back; switching back finds the first character's
 * marks as it left them; the old key's bytes are unchanged. Then NO CHARACTER: main's `getCharacter`
 * is made to answer null and the window reloaded (the moment at startup before main attaches, held
 * open), and the Ignore box is greyed with its "No character yet." hover, a click on it changes
 * nothing, and neither key's bytes move. The switch is the app's own `setCharacter` (what the
 * title-bar picker calls; character-switch.e2e.mts does the same). The migration and no-character
 * rules are unit-tested in tests/factionDontCareStore.test.mts.
 *
 * THE WAYS TO RAISE (owner, 2026-12-04: "B with a BOTH or ALL option", kills grouped by family), wiring only:
 * a closed row says "N kills" once the mob catalog is in; an opened row has the All | Quests | Kills switch
 * with All pressed and both sections drawn; Kills draws only the kill families, a family opens to its mobs
 * (a spot there copies `/waypoint`); and the choice carries to the next row opened. Which kills, their order,
 * families and costs are unit-tested in tests/factionKills.test.mts, the switch in tests/factionRaiseWays.test.mts.
 *
 * Both characters get the committed faction dump (`<char>_<server>-<CLASS>-Factions.txt`); the two
 * factions used are ones that dump has touched and not maxed, so the default view lists them.
 *
 * Run: `npm run test:e2e -- factions-ignore`.
 */
import { copyFileSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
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
const MIGRATED_KEY = 'eq.factionsDontCare.migrated'
const CELL = '[data-testid="factions-dont-care-cell"]'
const SEARCH = 'input[data-testid="factions-search"]'
const TOGGLE = '[data-testid="factions-dont-care-toggle"]'
const RAISE_VIEW_KEY = 'eq.factions.raiseView'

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

/** The test id of the row whose name is `name` (searched), or null. */
async function rowId(page: Page, name: string): Promise<string | null> {
  await page.fill(SEARCH, name)
  return settle(
    () =>
      page.evaluate((n) => {
        for (const r of document.querySelectorAll('[data-testid^="factions-row-"]')) {
          if ((r.querySelector('td span')?.textContent?.trim().toLowerCase() ?? '') === n) return r.getAttribute('data-testid')
        }
        return null
      }, name.toLowerCase()),
    (id) => id !== null,
    { timeoutMs: 30_000 }
  )
}

/** What the one opened panel on screen shows: which switch button is pressed and which sections are drawn. */
const panelState = (page: Page, row = ''): Promise<{ pressed: string[]; sections: string[]; groups: number; kills: string | null }> =>
  page.evaluate((id) => ({
    pressed: [...document.querySelectorAll('[data-testid^="factions-raise-"][aria-pressed="true"]')].map((b) => b.getAttribute('data-testid') ?? ''),
    sections: [...document.querySelectorAll('[data-testid^="factions-raise-section-"]')].map((b) => b.getAttribute('data-testid') ?? ''),
    groups: document.querySelectorAll('[data-testid="factions-kill-group"]').length,
    kills: document.querySelector(`[data-testid="${id}"] [data-testid="factions-kill-count"]`)?.textContent ?? null
  }), row)

/** Heretics (touched, 90 kills on record), then Deepwater Knights: the switch, the families, the carry-over. */
async function stepWaysToRaise(page: Page): Promise<void> {
  await page.evaluate((k) => localStorage.removeItem(k), RAISE_VIEW_KEY)
  const id = await rowId(page, 'Heretics')
  if (!check('Heretics is on the table', id !== null)) return
  const closed = await settle(() => panelState(page, id ?? ''), (p) => p.kills !== null, { timeoutMs: 60_000 })
  check('the closed row says how many kills raise it', /^\d+ kills?$/.test(closed.kills ?? ''), String(closed.kills))
  await page.click(`[data-testid="${id ?? ''}"]`)
  const opened = await settle(() => panelState(page), (p) => p.sections.length > 0, { timeoutMs: 30_000 })
  check('an opened row starts on All', opened.pressed.includes('factions-raise-all'), JSON.stringify(opened))
  check('All draws both ways, quests first', opened.sections.join() === 'factions-raise-section-quests,factions-raise-section-kills', JSON.stringify(opened.sections))
  await page.click('[data-testid="factions-raise-kills"]')
  const kills = await settle(() => panelState(page), (p) => p.sections.join() === 'factions-raise-section-kills' && p.groups > 0, { timeoutMs: 30_000 })
  check('Kills draws only the kill families', kills.sections.join() === 'factions-raise-section-kills' && kills.groups > 0, JSON.stringify(kills))
  await page.click('[data-testid="factions-kill-group"][data-group="race:kobold"]')
  const mobs = await settle(
    () => page.evaluate(() => ({ rows: document.querySelectorAll('[data-testid="factions-kill-mob"]').length, spot: document.querySelector('[data-testid="factions-kill-loc"]')?.getAttribute('title') ?? null })),
    (m) => m.rows > 0,
    { timeoutMs: 30_000 }
  )
  check('a family opens to its mobs', mobs.rows > 0, JSON.stringify(mobs))
  check("a mob's spot copies a /waypoint", mobs.spot === 'Copy /waypoint', String(mobs.spot))
  // shut Heretics, so the next panel on screen is the only one
  await page.click(`[data-testid="${id ?? ''}"]`)
  const next = await rowId(page, 'Deepwater Knights')
  if (!check('Deepwater Knights is on the table', next !== null)) return
  await page.click(`[data-testid="${next ?? ''}"]`)
  const carried = await settle(() => panelState(page), (p) => p.sections.length > 0, { timeoutMs: 30_000 })
  check('the choice carries to the next row opened', carried.pressed.includes('factions-raise-kills') && carried.sections.join() === 'factions-raise-section-kills', JSON.stringify(carried))
  await page.evaluate((k) => localStorage.removeItem(k), RAISE_VIEW_KEY)
  await page.fill(SEARCH, '')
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
    ([m, b, s, v]) => {
      localStorage.removeItem(b)
      localStorage.removeItem(s)
      localStorage.setItem(m, v)
    },
    [MACHINE_KEY, BY_CHARACTER_KEY, MIGRATED_KEY, JSON.stringify([SEEDED.toLowerCase()])] as const
  )
}

async function stepPerCharacter(page: Page, log: FixtureLog): Promise<void> {
  const other = log.others[OTHER] ?? ''
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  if (!check('Primitive is attached', await switchTo(page, log.logPath, 'Primitive'))) return
  await openFactions(page)
  check('a mark made before the change is migrated to Primitive', (await boxReads(page, SEEDED, true)) === true)
  await flip(page, MARKED)
  check('ignoring a faction on Primitive ticks it', (await boxReads(page, MARKED, true)) === true)

  if (!check(`switching to ${OTHER} works`, await switchTo(page, other, OTHER))) return
  check(`the old mark is migrated to ${OTHER} too (in the folder at the migration)`, (await boxReads(page, SEEDED, true)) === true)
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

const keyBytes = (page: Page): Promise<[string | null, string | null]> =>
  page.evaluate(([m, b]) => [localStorage.getItem(m), localStorage.getItem(b)] as [string | null, string | null], [MACHINE_KEY, BY_CHARACTER_KEY] as const)

/** The row's Ignore box with no character: greyed (Mui-disabled) and its cell's hover, or null. */
async function blockedBox(page: Page, name: string): Promise<{ id: string; disabled: boolean; title: string } | null> {
  await page.fill(SEARCH, name)
  return settle(
    () =>
      page.evaluate(
        ([n, t, c]) => {
          for (const r of document.querySelectorAll('[data-testid^="factions-row-"]')) {
            if ((r.querySelector('td span')?.textContent?.trim().toLowerCase() ?? '') !== n) continue
            const box = r.querySelector(t)
            if (box === null) return null
            return { id: r.getAttribute('data-testid') ?? '', disabled: box.classList.contains('Mui-disabled'), title: r.querySelector(c)?.getAttribute('title') ?? '' }
          }
          return null
        },
        [name.toLowerCase(), TOGGLE, CELL] as const
      ),
    (b) => b?.disabled === true,
    { timeoutMs: 30_000 }
  )
}

/** No character: main's `getCharacter` answers null (as in the moment at startup before main
 *  attaches) and the window reloads. The Ignore box is greyed with its hover; a click moves nothing. */
async function stepNoCharacter(app: ElectronApplication, page: Page): Promise<void> {
  const before = await keyBytes(page)
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('character:get')
    ipcMain.handle('character:get', () => null)
  })
  await page.reload()
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  await openFactions(page)
  const box = await blockedBox(page, SEEDED)
  check('with no character the Ignore box is greyed', box?.disabled === true, JSON.stringify(box))
  check('and its hover says why ("No character yet.")', box?.title.startsWith('No character yet.') === true, box?.title ?? '')
  check('with no character the box shows no mark (no shared list)', (await boxReads(page, SEEDED, false)) === false)
  if (box !== null) await page.click(`[data-testid="${box.id}"] ${CELL}`, { force: true })
  if (box !== null) await page.click(`[data-testid="${box.id}"] ${TOGGLE} input`, { force: true })
  check('a click with no character changes nothing on screen', (await boxReads(page, SEEDED, false)) === false)
  const after = await keyBytes(page)
  check('with no character neither key is written', after[0] === before[0] && after[1] === before[1], JSON.stringify({ before, after }))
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
      await stepWaysToRaise(page)
      await stepNoCharacter(second.app, page)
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
