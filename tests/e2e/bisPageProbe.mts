/**
 * bisPageProbe.mts — A DIAGNOSTIC PROBE, NOT A SPEC (owner, 2026-12-12/13: the Best in slot page "scrolls sideways" in
 * his window). It asserts nothing: it opens Gear > Best in slot in the hidden e2e app on a COPY of a real player's
 * exports and prints, per window width, every box that scrolls sideways and what sticks out of it, the toolbar's
 * pieces with their left and right edges, and per card whether anything (the + and Exclude buttons, a Next best row)
 * reaches past the card. No `.e2e.` in the name, so `run-all.mts` never sweeps it.
 *
 *   EQ_PROBE_SRC=<folder> [EQ_PROBE_WIDTHS=1280,1600,1770,1920,2110] [EQ_E2E_SHOTS=<folder>] \
 *     node --import tsx tests/e2e/bisPageProbe.mts
 *
 * <folder> holds copies of one character's files: `eqlog_<Name>_<server>.txt` (a recent slice is enough) and its
 * `<Name>_<server>-*.txt` exports (Inventory, Achievements, spellbook, factions). They are copied again into a temp
 * install (the log under Logs\, the exports beside it, stamped now), never written back. The pictures show the
 * player's own items: keep them out of the repo.
 *
 * The loadout is the bis-sheet spec's: WAR/MNK/SHM at +11, level 55, Obtainable +5 levels, Count my buffs, a saved board
 * in force and edited. Per width: closed, each card open in turn (its Next best rows), the totals table at the
 * bottom, the Target column on, Hit my targets with every target; then the window shrinks from 2560 px to each width
 * (a wide layout must not hold the page wide). A line that reads `clean` scrolled nothing.
 *
 * Measured 2026-12-13 on the owner's exports: clean at 1280 to 2559 px on 0.1.72, 0.1.73 and the trunk; his 1774 px
 * picture is a crop of a ~2110 px window (six 222 px card columns, the toolbar's first row ending at Spell haste),
 * which the probe draws the same with nothing scrolled.
 */
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale } from './build.mjs'
import { launchApp, mainWindow, makeUserData, removeUserData } from './appWindow.mjs'

const SRC = process.env.EQ_PROBE_SRC ?? ''
const SHOTS = process.env.EQ_E2E_SHOTS ?? ''
const WIDTHS = (process.env.EQ_PROBE_WIDTHS ?? '1280,1600,1770,1920,2110').split(',').map(Number).filter((n) => n > 0)
const CELL = '[data-testid="bis-cell"]'
let APP: ElectronApplication | null = null
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** A temp install: the log under Logs\, every export beside it, all stamped now (the app reads mtime as "just dumped"). */
function stage(): string {
  const dir = mkdtempSync(join(tmpdir(), 'eq-bisprobe-'))
  mkdirSync(join(dir, 'Logs'))
  const now = new Date()
  for (const f of readdirSync(SRC)) {
    const at = f.startsWith('eqlog_') ? join(dir, 'Logs', f) : join(dir, f)
    copyFileSync(join(SRC, f), at)
    utimesSync(at, now, now)
  }
  return dir
}

/** capturePage twice with an invalidate between (WORKFLOW.md, "Screenshots of the hidden app"). */
async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS === '' || APP === null) return
  const win = await APP.browserWindow(page)
  const b64 = await win.evaluate(async (w) => {
    const b = w.getContentBounds()
    const rect = { x: 0, y: 0, width: b.width, height: b.height }
    w.webContents.invalidate()
    await new Promise((r) => setTimeout(r, 300))
    await w.webContents.capturePage(rect, { stayHidden: true })
    w.webContents.invalidate()
    await new Promise((r) => setTimeout(r, 300))
    return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
  })
  mkdirSync(SHOTS, { recursive: true })
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(b64, 'base64'))
}

async function resize(page: Page, width: number, height = 1000): Promise<void> {
  if (APP === null) return
  const win = await APP.browserWindow(page)
  await win.evaluate((w, [wd, ht]) => w.setContentSize(wd, ht), [width, height] as const)
  await wait(900)
}

interface Scroller {
  box: string
  overflowX: string
  over: number
  scrollLeft: number
  past: string[]
}

/**
 * Every box 600 px or wider whose content is wider than it, whatever its overflow (a hidden one can still be scrolled
 * by focus or scrollIntoView), with the innermost elements past its right edge and their parents' widths and styles.
 * The totals table's own scroll box is left out: scrolling inside it is the tables ruling.
 */
async function scrollers(page: Page): Promise<Scroller[]> {
  // Two passes, so neither page body grows past the complexity ceiling (no named helpers can live inside one).
  const found = await page.evaluate(() => {
    const root = document.scrollingElement as HTMLElement | null
    const all = Array.from(document.querySelectorAll<HTMLElement>('*')).concat(root === null ? [] : [root])
    return all
      .filter((el) => el.scrollWidth - el.clientWidth > 1 && el.clientWidth >= 600 && el.getAttribute('data-testid') !== 'bis-totals-scroll')
      .filter((el) => el === root || getComputedStyle(el).overflowX !== 'visible')
      .map((el, i) => {
        el.setAttribute('data-bisprobe', String(i))
        const id = el.getAttribute('data-testid')
        return { box: `${el.tagName.toLowerCase()}${id === null ? '' : `#${id}`}`, overflowX: getComputedStyle(el).overflowX, over: el.scrollWidth - el.clientWidth, scrollLeft: el.scrollLeft, edge: el === root ? window.innerWidth : el.getBoundingClientRect().left + el.clientWidth }
      })
  })
  const out: Scroller[] = []
  for (const [i, f] of found.entries()) {
    const past = await page.evaluate(
      ({ i, edge }) => {
        const el = document.querySelector(`[data-bisprobe="${String(i)}"]`) ?? document.scrollingElement
        el?.removeAttribute('data-bisprobe')
        const leaves = Array.from(el?.querySelectorAll<HTMLElement>('*') ?? []).filter((k) => {
          const r = k.getBoundingClientRect()
          return r.width > 0 && r.right > edge + 1 && !Array.from(k.children).some((c) => c.getBoundingClientRect().right > edge + 1)
        })
        return leaves.slice(0, 6).map((k) => {
          const chain: string[] = []
          for (let p: HTMLElement | null = k, n = 0; p !== null && p !== el && n < 5; p = p.parentElement, n++) {
            const pc = getComputedStyle(p)
            chain.push(`${p.tagName.toLowerCase()}#${p.getAttribute('data-testid') ?? ''}[w${String(Math.round(p.getBoundingClientRect().width))} min-width ${pc.minWidth} ${pc.display} ${pc.whiteSpace}]`)
          }
          return `"${(k.textContent ?? '').trim().slice(0, 40)}" +${String(Math.round(k.getBoundingClientRect().right - edge))} px: ${chain.join(' < ')}`
        })
      },
      { i, edge: f.edge }
    )
    out.push({ box: f.box, overflowX: f.overflowX, over: f.over, scrollLeft: f.scrollLeft, past })
  }
  return out
}

/** The toolbar's pieces, left to right, with their edges; and each card's width and how far anything in it reaches past it. */
function pieces(page: Page): Promise<{ toolbar: string[]; cards: string[] }> {
  return page.evaluate(() => {
    const bar = document.querySelector('[data-testid="bis-controls"]')
    const toolbar = bar === null ? [] : Array.from(bar.children).map((c) => {
      const r = c.getBoundingClientRect()
      return `${(c.textContent ?? '').trim().slice(0, 20) || c.tagName.toLowerCase()} ${String(Math.round(r.left))}-${String(Math.round(r.right))}`
    })
    const cards: string[] = []
    for (const c of Array.from(document.querySelectorAll<HTMLElement>('[data-testid="bis-cell"]'))) {
      const right = c.getBoundingClientRect().right
      let reach = -Infinity
      for (const d of Array.from(c.querySelectorAll('*'))) reach = Math.max(reach, d.getBoundingClientRect().right - right)
      if (reach > 1 || c.scrollWidth > c.clientWidth + 1) cards.push(`${c.getAttribute('data-cell') ?? ''} ${String(Math.round(c.getBoundingClientRect().width))} px wide, something ${String(Math.round(reach))} px past it`)
    }
    return { toolbar, cards }
  })
}

async function report(page: Page, label: string): Promise<void> {
  const found = await scrollers(page)
  const { cards } = await pieces(page)
  const said = found.length === 0 && cards.length === 0 ? 'clean' : JSON.stringify({ scrollers: found, cards }, null, 1)
  console.log(`[${label}] ${said}`)
}

/** The loadout, then a saved board in force and edited (the Start from menu shows its name and "edited"). */
async function setUp(page: Page): Promise<void> {
  const openTab = async (): Promise<void> => {
    await page.waitForSelector('[data-testid="nav-gear"]', { timeout: 90_000 })
    await page.click('[data-testid="nav-gear"]')
    await page.waitForSelector('[data-testid="tab-bis"]', { timeout: 30_000 })
    await page.click('[data-testid="tab-bis"]')
    await page.waitForSelector(CELL, { timeout: 120_000 })
  }
  await page.waitForSelector('[data-testid="nav-gear"]', { timeout: 90_000 })
  await page.evaluate(() => {
    localStorage.setItem('eq.gear.classes', JSON.stringify({ '*': ['WAR', 'MNK', 'SHM'] }))
    localStorage.setItem('eq.gear.upgrade', JSON.stringify({ full: 11, fraction: 0 }))
    localStorage.setItem('eq.gear.tiers', JSON.stringify({ level: 55, obtainable: true, obtainableMargin: 5, countBuffs: true }))
  })
  await page.reload()
  await openTab()
  await page.click('[data-testid="bis-chip-AGI"]')
  await page.click('[data-testid="bis-menu-Off"]')
  await wait(500)
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('eq.gear.tiers') ?? '{}') as { board: Record<string, string>; step: string }
    localStorage.setItem('eq.gear.tierLists', JSON.stringify([{ name: 'Probe board 2', board: p.board, step: p.step, split: false, caps: {} }]))
    localStorage.setItem('eq.gear.tiers', JSON.stringify({ ...p, list: 'Probe board 2', board: { ...p.board, CHA: 'S' } }))
  })
  await page.reload()
  await openTab()
  await wait(5000)
}

async function atWidth(page: Page, w: number): Promise<void> {
  await resize(page, w)
  await page.mouse.move(5, 5)
  const { toolbar } = await pieces(page)
  console.log(`\n=== ${String(w)} px. Toolbar: ${toolbar.join(' | ')}`)
  await report(page, `${String(w)} px, closed`)
  await shoot(page, `bisprobe-${String(w)}`)
  const keys = await page.evaluate((q) => Array.from(document.querySelectorAll(q)).map((c) => c.getAttribute('data-cell') ?? ''), CELL)
  for (const k of keys) {
    const card = page.locator(`${CELL}[data-cell="${k}"]`)
    await card.scrollIntoViewIfNeeded()
    await card.click({ position: { x: 12, y: 8 } })
    await wait(500)
    await page.mouse.move(5, 5)
    await report(page, `${String(w)} px, ${k} open`)
    if (k === 'HEAD') await shoot(page, `bisprobe-${String(w)}-head-open`)
    await card.click({ position: { x: 12, y: 8 } })
    await wait(300)
  }
  await page.evaluate(() => document.querySelector('[data-testid="bis-view"]')?.scrollTo({ top: 99_999 }))
  await wait(400)
  await report(page, `${String(w)} px, scrolled to the totals`)
  await page.click('[data-testid="bis-targets-toggle"]', { timeout: 5_000 }).catch(() => null)
  await wait(800)
  await report(page, `${String(w)} px, Target column on`)
  await page.click('[data-testid="bis-targets-toggle"]', { timeout: 5_000 }).catch(() => null)
  if (await page.click('[data-testid="bis-mode-aims"]', { timeout: 5_000 }).then(() => true, () => false)) {
    await page.click('[data-testid="bis-aims-everything"]', { timeout: 5_000 }).catch(() => null)
    await wait(3000)
    await report(page, `${String(w)} px, Hit my targets, every target`)
    await page.click('[data-testid="bis-mode-tier"]', { timeout: 5_000 }).catch(() => null)
    await wait(1500)
  }
  await page.evaluate(() => document.querySelector('[data-testid="bis-view"]')?.scrollTo({ top: 0 }))
}

async function main(): Promise<void> {
  if (SRC === '') throw new Error('set EQ_PROBE_SRC to a folder of copied exports (see the header)')
  buildIfStale()
  const userData = makeUserData()
  const installDir = stage()
  const launched = await launchApp({ installDir, userData })
  APP = launched.app
  try {
    const page = await mainWindow(launched.app)
    await setUp(page)
    for (const w of WIDTHS) await atWidth(page, w)
    for (const w of WIDTHS) {
      await resize(page, 2560)
      await page.locator(`${CELL}[data-cell="HEAD"]`).click({ position: { x: 12, y: 8 } })
      await wait(500)
      await resize(page, w)
      await page.mouse.move(5, 5)
      await report(page, `shrunk from 2560 to ${String(w)} px, HEAD open`)
      await page.locator(`${CELL}[data-cell="HEAD"]`).click({ position: { x: 12, y: 8 } })
      await wait(300)
    }
  } finally {
    await launched.close()
    await removeUserData(userData)
    await removeUserData(installDir)
  }
}

main().catch((err: unknown) => {
  console.error('bisPageProbe:', err)
  process.exitCode = 1
})
