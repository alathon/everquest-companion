/**
 * Headless Electron spec for THE POPUP RULE (owner, 2026-12-03, standing: "popup's should not be
 * allowed to go off the screen, they should go up or at least be bound by the screen").
 *
 * The owner's case: on the Quests list, an item name on a row near the bottom of the window ("Jagged
 * Blade of War" on the Warrior Epic Quest row) opened its item card BELOW the row, and the window's
 * bottom edge cut off its lower half. The arithmetic and the modifiers are pinned without a window in
 * tests/popupBounds.test.mts; this spec proves the WIRING a real app adds: the theme's default
 * modifiers reach the click-through item card, the card flips above a row near the bottom, it is
 * placed again after its lookup lands (it opens on a spinner), and at the smallest window it still
 * ends inside the glass.
 *
 * Run: `npm run test:e2e -- popup-bounds`.
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, note, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { hoverAt, settleStable } from './settle.mjs'

const ROW_NAME = '[data-testid="quests-row"] [data-testid="quest-item-name"]'
const ANCHOR = '[data-e2e-popup-anchor]'
const CARD = '.MuiTooltip-popper [data-testid="item-card"]'
/** The owner's example; any row's item name stands in when the data has moved on. */
const OWNER_ITEM = 'Jagged Blade of War'

interface Bridge {
  eq: { setUiScale: (s: number) => Promise<number> }
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
interface Seen {
  card: Box
  anchor: Box
  view: { width: number; height: number }
  /** lib/popupBounds.ts capped the card at the window's height (it scrolls inside) */
  capped: boolean
}

/** Marks one row's item name as the anchor and scrolls it to the bottom (or the middle) of its scroller. */
function markAnchor(page: Page, block: 'end' | 'center'): Promise<{ name: string; top: number; bottom: number; height: number } | null> {
  return page.evaluate(
    ([sel, want, where]) => {
      document.querySelectorAll('[data-e2e-popup-anchor]').forEach((e) => e.removeAttribute('data-e2e-popup-anchor'))
      const all = [...document.querySelectorAll(sel)]
      // A name that wraps onto two lines has a box whose middle is the row's text between them, so the
      // hover misses it (2026-12-05: "Fire Opal" at text size 1.5): take a name on one line.
      const el =
        all.find((e) => e.getAttribute('data-item') === want && e.getClientRects().length === 1) ??
        all.slice(20).find((e) => e.getClientRects().length === 1) ??
        all[Math.min(20, all.length - 1)]
      if (!el) return null
      el.setAttribute('data-e2e-popup-anchor', '')
      el.scrollIntoView({ block: where })
      const r = el.getBoundingClientRect()
      return { name: el.getAttribute('data-item') ?? '', top: r.top, bottom: r.bottom, height: window.innerHeight }
    },
    [ROW_NAME, OWNER_ITEM, block] as const
  )
}

/** The open card's box (the tooltip surface, arrow aside), its anchor's and the window's. */
function seen(page: Page): Promise<Seen | null> {
  return page.evaluate(
    ([card, anchor]) => {
      const c = document.querySelector(card)?.closest('.MuiTooltip-tooltip')
      const a = document.querySelector(anchor)
      if (!c || !a) return null
      // No named helper in here: the test loader wraps one in `__name`, which the page lacks.
      const cr = c.getBoundingClientRect()
      const ar = a.getBoundingClientRect()
      return {
        card: { left: Math.round(cr.left), top: Math.round(cr.top), right: Math.round(cr.right), bottom: Math.round(cr.bottom) },
        anchor: { left: Math.round(ar.left), top: Math.round(ar.top), right: Math.round(ar.right), bottom: Math.round(ar.bottom) },
        view: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
        capped: c.hasAttribute('data-eq-popup-fit')
      }
    },
    [CARD, ANCHOR] as const
  )
}

const cardOpen = (page: Page): Promise<boolean> => page.evaluate((c) => document.querySelector(c) !== null, CARD)

/** Hover the marked anchor and wait for its card to open and stop moving (the Grow, the lookup). */
async function openCard(page: Page): Promise<Seen | null> {
  await page.mouse.move(0, 0)
  await settle(() => cardOpen(page), (o) => !o, { timeoutMs: 3_000 })
  if (!(await hoverAt(page, ANCHOR, 0.3, 0.5))) return null
  if (!(await settle(() => cardOpen(page), (o) => o, { timeoutMs: 8_000 }))) return null
  return settleStable(() => seen(page), { timeoutMs: 6_000, stable: 4, pollMs: 120 })
}

function insideWindow(s: Seen): boolean {
  return s.card.left >= 0 && s.card.top >= 0 && s.card.right <= s.view.width && s.card.bottom <= s.view.height
}

/** The card's side checks: inside the window, and ABOVE its row when there was no room below. */
function checkSides(tag: string, box: Seen): void {
  const detail = JSON.stringify(box)
  check(`${tag}: the item card is inside the window on every side`, insideWindow(box), detail)
  const cardH = box.card.bottom - box.card.top
  const noRoomBelow = cardH + 16 > box.view.height - box.anchor.bottom
  if (noRoomBelow && cardH + 16 <= box.anchor.top) {
    check(`${tag}: with no room below its row, the card opens ABOVE it`, box.card.bottom <= box.anchor.top + 1, detail)
  }
  if (box.capped) note(`${tag}: the card was capped at the window's height and scrolls`)
}

async function stepNearBottom(page: Page, tag: string): Promise<void> {
  const at = await markAnchor(page, 'end')
  if (!check(`${tag}: a Quests row with an item name is on screen`, at !== null) || at === null) return
  note(`${tag}: anchor "${at.name}" bottom ${String(Math.round(at.bottom))} of ${String(at.height)}`)
  check(`${tag}: the item name sits near the bottom of the window`, at.bottom > at.height - 160, JSON.stringify(at))
  const s = await openCard(page)
  if (!check(`${tag}: hovering it opens the item card`, s !== null) || s === null) return
  checkSides(tag, s)
  await page.mouse.move(0, 0)
}

/** The largest text size in the smallest window: a row in the MIDDLE, where the card may fit on
 *  neither side and must be slid (or capped) to stay inside. */
async function stepMiddleLargeText(page: Page): Promise<void> {
  const scale = await page.evaluate(() => (window as unknown as Bridge).eq.setUiScale(1.5))
  await settle(() => page.evaluate(() => document.documentElement.clientHeight), (h) => h < 500, { timeoutMs: 5_000 })
  const at = await markAnchor(page, 'center')
  if (!check('largest text: a Quests row with an item name is on screen', at !== null) || at === null) return
  note(`largest text (${String(scale)}): anchor "${at.name}" at ${String(Math.round(at.top))} of ${String(at.height)}`)
  const s = await openCard(page)
  if (!check('largest text: hovering it opens the item card', s !== null) || s === null) return
  checkSides('largest text', s)
  await page.mouse.move(0, 0)
  await page.evaluate(() => (window as unknown as Bridge).eq.setUiScale(1))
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
      const rows = await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, ROW_NAME), (n) => n > 0, { timeoutMs: 60_000 })
      if (check('the Quests list shows item names on its rows', rows > 0, `names=${String(rows)}`)) {
        await stepNearBottom(page, 'default window')
        // The smallest main window (900 x 600, windows.ts): the card has the least room here.
        await run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.setContentSize(900, 600)))
        await settle(() => page.evaluate(() => window.innerHeight), (h) => h <= 620, { timeoutMs: 5_000 })
        await stepNearBottom(page, 'smallest window')
        await stepMiddleLargeText(page)
      }
      if (failures.length) await dumpArtifacts(page, 'popup-bounds-FAIL')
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
