/**
 * Headless Electron spec for THE QUEST OVERLAY (plan D30, owner 2026-12-02: "a quest overlay so they
 * don't have to exit and come back to the app ... LIST VIEW only and very very simple, but have all
 * the icons"; "sort by what's next, or, what's closest zone, and have a ready").
 *
 * WIRING ONLY. What the rows hold, the sort, the Ready filter and the tick guard are unit-tested in
 * tests/questsOverlay.test.mts. What only the real app can show: the window opens as its own
 * `?kind=quests` window and says how to fill it, a quest added to the plan on the Quests tab of the
 * MAIN window reaches the OVERLAY window through the storage the two share, a Done box ticked in the
 * overlay is the tab's own stored tick (the tab shows it done) and a tick taken back on the tab
 * reaches the overlay, the sort and Ready switches redraw the list, and a row's hover card opens.
 * And the quest item warning (plan D31): a looted needed item, a merchant's offer for it and its sale
 * each fire their alert, and the overlay's count follows the loot and the sale.
 *
 * Run: `npm run test:e2e -- quest-overlay`. Set `EQ_E2E_SHOTS=<folder>` for screenshots of the
 * overlay (both sorts, Ready on and off, a hover card); nothing asserts on them.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture, type FixtureLog } from './logFixture.mjs'

const QUEST = "Zimel's Blades (SoulFire)"
const OVERLAY = '[data-testid="quest-overlay"]'
const ROW = '[data-testid="quest-overlay-row"]'
const EMPTY = '[data-testid="quest-overlay-empty"]'
const DONE = '[data-testid="quest-overlay-done"]'

interface Bridge {
  toggleOverlay: (k: string) => Promise<boolean>
}

const text = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => el.textContent ?? '').catch(() => '')
const attr = (p: Page, sel: string, name: string): Promise<string | null> => p.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null)

let APP: ElectronApplication | null = null

/** A picture of the hidden overlay window (capturePage, as spellSetsSteps.mts takes them). */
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
      await w.webContents.capturePage(rect, { stayHidden: true }).catch(() => undefined)
      await new Promise((r) => setTimeout(r, 300))
      return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
    })
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
  } catch (err) {
    console.log(`shot ${name}: ${String(err)}`)
  }
}

async function stepOpen(page: Page, app: ElectronApplication): Promise<Page | null> {
  await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('quests'))
  const overlay = await overlayWindow(app, 'quests')
  check('the Overlay menu opens a ?kind=quests window', overlay !== null)
  if (!overlay) return null
  const mounted = await settle(() => countOf(overlay, OVERLAY), (n) => n === 1, { timeoutMs: 20_000 })
  check('the window draws the quest overlay', mounted === 1)
  const empty = await settle(() => text(overlay, EMPTY), (t) => t.includes('Add quests to your plan'), { timeoutMs: 60_000 })
  check('with an empty plan it says how to fill it', empty.includes('Add quests to your plan'), empty)
  return overlay
}

/** Open the Quests tab, find the quest and add it to the plan. */
async function stepAddToPlan(page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
  await page.waitForSelector('[data-testid="quests-browse"]', { timeout: 60_000 })
  await page.fill('input[data-testid="quests-search"]', QUEST)
  const sel = `[data-testid="quests-row"][data-page="${QUEST.replace(/"/g, '\\"')}"]`
  await page.waitForSelector(sel, { timeout: 30_000 })
  await page.evaluate((s) => (document.querySelector(s)?.querySelector('button.MuiButtonBase-root:not([data-testid])') as HTMLElement | null)?.click(), sel)
  await page.waitForSelector('[data-testid="quests-page"]', { timeout: 15_000 })
  await page.click('[data-testid="quests-plan-toggle"]')
  return check('the quest page adds the quest to the plan', await page.waitForSelector('[data-testid="quests-nav-plan"]', { timeout: 10_000 }).then(() => true, () => false))
}

/** The key of a todo row with a Done box. */
const todoKey = (overlay: Page): Promise<string | null> =>
  overlay.evaluate(
    ([row, done]) => {
      for (const r of document.querySelectorAll(row)) if (r.getAttribute('data-state') === 'todo' && r.querySelector(done)) return r.getAttribute('data-key')
      return null
    },
    [ROW, DONE] as const
  )

/** The tab's own Done box for the step (graph node or list row alike): 'done', 'open', or null when absent. */
const tabBox = (page: Page, key: string): Promise<string | null> =>
  page.evaluate((k) => {
    const box = document.querySelector<HTMLInputElement>(`input[data-testid="quest-done-box"][data-key="${CSS.escape(k)}"]`)
    return box === null ? null : box.checked ? 'done' : 'open'
  }, key)

async function stepTick(page: Page, overlay: Page): Promise<void> {
  const rows = await settle(() => countOf(overlay, ROW), (n) => n > 0, { timeoutMs: 60_000 })
  if (!check('the plan reaches the overlay as rows', rows > 0, `${String(rows)} rows`)) return
  const marks = await countOf(overlay, '[data-testid="quest-overlay-mark"] svg')
  check('rows carry their marks as icons', marks > 0, `${String(marks)} icons`)
  await shoot(overlay, 'quest-overlay-next')
  const key = await todoKey(overlay)
  if (!check('a todo row carries a Done box', key !== null)) return
  const k = key ?? ''
  await overlay.click(`${DONE}[data-key="${k}"]`)
  const struck = await settle(() => attr(overlay, `${ROW}[data-key="${k}"]`, 'data-state'), (s) => s === 'done', { timeoutMs: 15_000 })
  check('ticking the overlay row marks it done there, kept on screen struck', struck === 'done', String(struck))
  await page.click('[data-testid="quests-nav-plan"]')
  const inTab = await settle(() => tabBox(page, k), (s) => s === 'done', { timeoutMs: 15_000 })
  check('the Quests tab shows the step done: the overlay wrote the tab\'s own tick', inTab === 'done', String(inTab))
  await page.click(`[data-testid="quest-done-box"][data-key="${k}"]`)
  const back = await settle(() => attr(overlay, `${ROW}[data-key="${k}"]`, 'data-state'), (s) => s === 'todo' || s === 'ready', { timeoutMs: 15_000 })
  check('unticking it on the tab reaches the overlay', back === 'todo' || back === 'ready', String(back))
}

async function stepSwitches(overlay: Page): Promise<void> {
  const before = await countOf(overlay, ROW)
  await overlay.click('[data-testid="quest-overlay-sort-zone"]')
  const sort = await settle(() => attr(overlay, OVERLAY, 'data-sort'), (s) => s === 'zone', { timeoutMs: 10_000 })
  const headers = await countOf(overlay, '[data-testid="quest-overlay-zone"]')
  check('Closest zone groups the rows under zone headers', sort === 'zone' && headers > 0, `${String(sort)} headers=${String(headers)}`)
  await shoot(overlay, 'quest-overlay-zone')
  await overlay.click('[data-testid="quest-overlay-ready"]')
  const ready = await settle(() => attr(overlay, OVERLAY, 'data-ready'), (s) => s === 'true', { timeoutMs: 10_000 })
  const after = await countOf(overlay, ROW)
  const hidden = await text(overlay, '[data-testid="quest-overlay-hidden"]')
  check('Ready hides steps that lack something and says how many', ready === 'true' && after < before && /\d+ more not ready/.test(hidden), `${String(before)} -> ${String(after)}; "${hidden}"`)
  await shoot(overlay, 'quest-overlay-zone-ready')
  await overlay.click('[data-testid="quest-overlay-sort-next"]')
  await settle(() => attr(overlay, OVERLAY, 'data-sort'), (s) => s === 'next', { timeoutMs: 10_000 })
  await shoot(overlay, 'quest-overlay-next-ready')
  await overlay.click('[data-testid="quest-overlay-ready"]')
  const off = await settle(() => countOf(overlay, ROW), (n) => n === before, { timeoutMs: 10_000 })
  check('Ready off shows every open step again', off === before, `${String(off)} of ${String(before)}`)
  await overlay.hover(`${ROW} >> nth=0`)
  const card = await settle(() => countOf(overlay, '[data-testid="quest-overlay-card"]'), (n) => n === 1, { timeoutMs: 5_000 })
  check('hovering a row opens its card', card === 1)
  await shoot(overlay, 'quest-overlay-hover')
}

/** The overlay row for the champagne purchase and its count text. */
const champagneCount = (overlay: Page): Promise<string> =>
  overlay.evaluate((row) => {
    for (const r of document.querySelectorAll(row)) if ((r.textContent ?? '').includes("Drom's Champagne") && r.querySelector('[data-testid="quest-overlay-count"]')) return r.querySelector('[data-testid="quest-overlay-count"]')?.textContent ?? ''
    return ''
  }, ROW)

interface FiresBridge {
  getAppFires: () => Promise<Record<string, { matchedText: string }[]>>
}
const fires = (page: Page, id: string): Promise<string[]> =>
  page.evaluate(async (k) => ((await (window as unknown as { eq: FiresBridge }).eq.getAppFires())[k] ?? []).map((f) => f.matchedText), id)

/** Plan D31 wiring: a looted needed item raises the quiet note and the overlay's count at once; a
 *  merchant's offer raises the loud warning; the sale raises the loss and the count goes back down. */
async function stepItemWarning(page: Page, overlay: Page, log: FixtureLog): Promise<void> {
  const before = await settle(() => champagneCount(overlay), (t) => t !== '', { timeoutMs: 10_000 })
  if (!check('the champagne step shows its count', before !== '', before)) return
  log.append("--You have looted a Drom's Champagne from a bartender's corpse.--")
  const after = await settle(() => champagneCount(overlay), (t) => t !== before, { timeoutMs: 30_000 })
  check("a looted needed item moves the overlay's count at once", after !== before, `${before} -> ${after}`)
  const keep = await settle(() => fires(page, 'quest-item-keep'), (f) => f.length > 0, { timeoutMs: 15_000 })
  check('…and raises the quiet "Keep" note', keep.some((t) => t.startsWith("Keep: Drom's Champagne")), keep.join(' | '))
  log.append("Gnarl Fenwick told you, 'I'll give you 5 copper per Drom's Champagne'")
  const offer = await settle(() => fires(page, 'quest-item-offer'), (f) => f.length > 0, { timeoutMs: 15_000 })
  check("a merchant's offer for it raises the loud warning before any sale", offer.some((t) => t.includes('is needed for')), offer.join(' | '))
  log.append("You receive 5 copper from Gnarl Fenwick for the Drom's Champagne(s).")
  const lost = await settle(() => fires(page, 'quest-item-lost'), (f) => f.length > 0, { timeoutMs: 15_000 })
  check('the sale raises the loss', lost.some((t) => t.startsWith("You sold a Drom's Champagne")), lost.join(' | '))
  const back = await settle(() => champagneCount(overlay), (t) => t === before, { timeoutMs: 15_000 })
  check('…and the sold one no longer reads held', back === before, `${after} -> ${back}`)
  await shoot(overlay, 'quest-overlay-after-sale')
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close, log } = await launchOnFixture('e2e-copy.log')
  APP = app
  const page = await mainWindow(app)
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  try {
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    const overlay = await stepOpen(page, app)
    if (overlay) {
      overlay.on('console', (m) => {
        if (m.type() === 'error') errors.push(`quest overlay: ${m.text()}`)
      })
      await shoot(overlay, 'quest-overlay-empty')
      if (await stepAddToPlan(page)) {
        await stepTick(page, overlay)
        await stepSwitches(overlay)
        await stepItemWarning(page, overlay, log)
      }
    }
    check('no renderer console errors in either window', errors.length === 0, errors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'quest-overlay')
    await close()
  }
  reportRun()
}

void main()
