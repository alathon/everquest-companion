/**
 * Headless Electron integration test for THE FACTIONS EVIDENCE FROM THE ENGINE (fork #20; owner
 * 2026-12-05: "we should only have 1 thing read the log file, and then the parts of the app all
 * consume that").
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): the real engine's `factionLog` module reaches the
 * Factions tab through main (`factions:evidence`, main/factionsEvidence.ts) with no log read in main.
 * A faction dump staged two hours back and lines on either side of it: the answer arrives, counts the
 * line after the dump and not the one before, pins the cap line, and calls the window complete; a
 * line the engine tails live is in the next answer (the module's cursor moves, main asks again); the
 * Factions tab draws the dump corrected by the log; a new dump mid-session (its receipt line and the
 * file's new time) restarts the window at the receipt. Which lines a dump counts, where each dump is
 * answered from, and the equality with the old file read are unit-tested in
 * tests/factionLogEngine.test.mts and tests/factionsEvidenceLedgers.test.mts; the engine module in
 * engine/crates/fold/src/modules/faction_log_tests.rs. First written as the review probe of the branch.
 */
import { copyFileSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle, sleep } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

interface Row {
  name: string
  cap: 'high' | 'low' | null
  sum: number
  hits: number
}
interface Report {
  complete: boolean
  sinceMs: number
  rows: Row[]
  recent?: { name: string; hits: number; net: number; lastTs: number }[]
}

const sel = (id: string): string => `[data-testid="${id}"]`
const adj = (who: string, n: number): string => `Your faction standing with ${who} has been adjusted by ${String(n)}.`
const DUMP_DONE = 'Outputfile Complete: Primitive_freeport-WAR-Factions.txt'

function stageFactionDump(log: FixtureLog, at: Date): string {
  const path = join(log.installDir, 'Primitive_freeport-WAR-Factions.txt')
  copyFileSync(join(import.meta.dirname, '..', 'fixtures', 'Drywrought_oggok-WAR-Factions.txt'), path)
  utimesSync(path, at, at)
  return path
}

const evidence = (page: Page): Promise<Report | null> =>
  page.evaluate(() => (window as unknown as { eq: { factionsEvidence: (m: number) => Promise<Report | null> } }).eq.factionsEvidence(180))

const rowOf = (r: Report | null, name: string): Row | undefined => r?.rows.find((x) => x.name === name)

const heretics = (r: Report | null): string => JSON.stringify(rowOf(r, 'Heretics'))

/** The first answer: the line after the dump counts, the one before does not, the cap pins. */
async function firstAnswer(page: Page): Promise<void> {
  const first = await settle(() => evidence(page), (r) => rowOf(r, 'Heretics') !== undefined, { timeoutMs: 60_000 })
  console.log('[factions-log-evidence] first', JSON.stringify(first))
  check('the engine-fed evidence arrives', first !== null)
  const h = rowOf(first, 'Heretics')
  check('a line after the dump counts, one before it does not', h?.sum === -5 && h.hits === 1, heretics(first))
  check('a cap line pins', rowOf(first, 'Ring of Scale')?.cap === 'high', JSON.stringify(rowOf(first, 'Ring of Scale')))
  check('the window is complete', first?.complete === true)
  check('the recent tally (3 h) holds both', (first?.recent ?? []).length === 2, JSON.stringify(first?.recent))
}

/** A line the engine tails live moves the module's cursor, and main asks again. */
async function liveLine(page: Page, log: FixtureLog): Promise<void> {
  log.append(adj('Heretics', -7))
  const live = await settle(() => evidence(page), (r) => rowOf(r, 'Heretics')?.hits === 2, { timeoutMs: 30_000 })
  console.log('[factions-log-evidence] live', heretics(live))
  check('a live line is in the next answer', rowOf(live, 'Heretics')?.sum === -12 && rowOf(live, 'Heretics')?.hits === 2, heretics(live))
}

/** The Factions tab draws the dump corrected by the log. */
async function tabRow(page: Page): Promise<void> {
  await page.click(sel('nav-factions'), { timeout: 30_000 })
  await page.fill('input[data-testid="factions-search"]', 'Heretics')
  const rowText = await settle(
    () => page.evaluate(() => [...document.querySelectorAll('[data-testid^="factions-row-"]')].map((r) => r.textContent ?? '').join(' || ')),
    (t) => t.includes('-283'),
    { timeoutMs: 30_000 }
  )
  console.log('[factions-log-evidence] row', rowText)
  check('the tab shows the dump corrected by the log (-271 - 12 = -283)', rowText.includes('-283'), rowText.slice(0, 200))
}

/** A new dump mid-session (its receipt line and the file's new time): the window restarts at it. */
async function newDump(page: Page, log: FixtureLog, dumpPath: string): Promise<void> {
  await sleep(1500)
  const dumpAt = new Date()
  log.appendAt(dumpAt, DUMP_DONE)
  utimesSync(dumpPath, dumpAt, dumpAt)
  await sleep(1500)
  log.append(adj('Heretics', 3))
  const after = await settle(
    () => evidence(page),
    (r) => r !== null && r.sinceMs >= dumpAt.getTime() - 1000 && rowOf(r, 'Heretics')?.hits === 1,
    { timeoutMs: 60_000 }
  )
  console.log('[factions-log-evidence] after new dump', JSON.stringify({ since: after?.sinceMs, dumpAt: dumpAt.getTime(), complete: after?.complete, rows: after?.rows }))
  check('after a new dump only the lines after it count', rowOf(after, 'Heretics')?.sum === 3 && after?.rows.length === 1, JSON.stringify(after?.rows))
  check('and the window is complete', after?.complete === true)
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  const now = Date.now()
  const dumpPath = stageFactionDump(log, new Date(now - 2 * 3600_000))
  // Before the dump: must not count. After it: must.
  log.appendAt(new Date(now - 3 * 3600_000), adj('Heretics', -100))
  log.appendAt(new Date(now - 90 * 60_000), adj('Heretics', -5))
  log.appendAt(new Date(now - 80 * 60_000), 'Your faction standing with Ring of Scale could not possibly get any better.')
  const userData = makeUserData()
  try {
    const { app, close } = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(app)
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.waitForSelector(sel('nav-overview'), { timeout: 60_000 })
      await firstAnswer(page)
      await liveLine(page, log)
      await tabRow(page)
      await newDump(page, log, dumpPath)
      check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
      if (failures.length) await dumpArtifacts(page, 'factions-log-evidence-FAIL')
    } finally {
      await close()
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
