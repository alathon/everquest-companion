/**
 * Headless Electron spec for "Sold by" on the shared item card (owner, 2026-12-16: "if we know who an item is sold by yes
 * give say 2-3 options"). The order and the words are pinned in tests/itemCardDropSources.test.mts; this one proves the
 * card draws them from the item lookup: a Ruby names three merchants of three zones and counts the rest, a Jacinth, which
 * no page names a merchant for, has no such block.
 *
 * Run: `npm run test:e2e -- item-card-sellers`. `EQ_E2E_SHOTS=<folder>` keeps a picture of each card.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { openQuest } from './questsSteps.mjs'
import { hoverAt, settleStable } from './settle.mjs'

const CARD = '.MuiTooltip-popper [data-testid="item-card"]'
const SELLERS = `${CARD} [data-testid="item-card-sellers"]`
const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector<HTMLElement>(s)?.innerText ?? '', sel)

/** The open card's pixels, only when `EQ_E2E_SHOTS` names a folder (WORKFLOW.md, "Screenshots of the hidden app"). */
async function shootCard(app: ElectronApplication, page: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '') return
  const r = await page.evaluate((s) => {
    const b = document.querySelector(s)?.closest('.MuiTooltip-tooltip')?.getBoundingClientRect()
    return b === undefined ? null : { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }
  }, CARD)
  if (r === null) return
  const png = await app.evaluate(async ({ BrowserWindow }, rect) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('index.html')) ?? BrowserWindow.getAllWindows()[0]
    if (w === undefined) return ''
    await w.webContents.capturePage(rect, { stayHidden: true })
    w.webContents.invalidate()
    return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
  }, r)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${name}.png`), Buffer.from(png, 'base64'))
  console.log(`shot ${name}: ${String(r.width)} x ${String(r.height)}`)
}

/** Opens a quest that uses the item, hovers the item's name and waits for the card's lookup to land. */
async function cardOf(page: Page, quest: string, item: string): Promise<string> {
  await page.mouse.move(0, 0)
  if (!(await openQuest(page, quest))) return ''
  if ((await page.$('[data-testid="quest-mode-list"]')) !== null) await page.click('[data-testid="quest-mode-list"]')
  const name = `[data-testid="quests-page"] [data-testid="quest-item-name"][data-item="${item}"]`
  await page.waitForSelector(name, { timeout: 15_000 })
  await page.$eval(name, (e) => e.scrollIntoView({ block: 'start' }))
  if (!(await hoverAt(page, name, 0.3, 0.5))) return ''
  await settle(() => textOf(page, CARD), (t) => t.includes('Used in'), { timeoutMs: 10_000 })
  return settleStable(() => textOf(page, CARD), { timeoutMs: 6_000, stable: 4, pollMs: 120 })
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  const userData = makeUserData()
  try {
    const run = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(run.app)
      await page.waitForSelector('[data-testid="nav-quests"]', { timeout: 60_000 })
      await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
      await page.waitForSelector('[data-testid="quests-row"]', { timeout: 60_000 })
      const ruby = await cardOf(page, "Niblek's Gems", 'Ruby')
      const lines = (await textOf(page, SELLERS)).split('\n').filter((l) => l !== '')
      check('a Ruby\'s card names three merchants and counts the rest', lines.length === 5 && lines[0] === 'Sold by:' && /^\+\d+ more$/.test(lines[4] ?? ''), lines.join(' / '))
      const zones = new Set(lines.slice(1, 4).map((l) => /\(([^)]+)\)$/.exec(l)?.[1] ?? ''))
      check('…each in a zone of its own', zones.size === 3 && !zones.has(''), [...zones].join(', '))
      check('…after who drops it', ruby.indexOf('Dropped by') >= 0 && ruby.indexOf('Dropped by') < ruby.indexOf('Sold by'), ruby.replace(/\n/g, ' / '))
      await shootCard(run.app, page, 'ruby')
      const jacinth = await cardOf(page, 'Warrior Epic Quest', 'Jacinth')
      check('a Jacinth, sold by nobody the wiki names, has no Sold by', jacinth.includes('Dropped by') && !jacinth.includes('Sold by'), jacinth.replace(/\n/g, ' / '))
      await shootCard(run.app, page, 'jacinth')
      const sword = await cardOf(page, 'Bladed Weapons', 'Rusty Short Sword')
      check('a weapon says who sells it under its own window', sword.includes('Sold by:'), sword.replace(/\n/g, ' / '))
      await shootCard(run.app, page, 'weapon')
      if (failures.length) await dumpArtifacts(page, 'item-card-sellers-FAIL')
    } finally {
      await run.close()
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
