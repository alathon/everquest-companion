/**
 * Headless Electron spec for the left menu's BETA MARKS and its ICON RAIL (owner, 2026-12-02: "mark
 * quests and the new collections tabs with the (beta) next to them on the side panel"; "also make
 * the sidebar colapsable to the icons with over text").
 *
 * The naming rules and the fold rule are pinned in tests/navRail.test.mts. This proves what only a
 * real window can: the two marks draw on one line beside their names, the collapse button leaves a
 * narrow rail of icons and hands the width to the content, a hover or a keyboard focus shows the
 * tab's name, a click still navigates, a folded group is one "more" mark that reads selected while
 * its hidden row is on screen, the choice survives a reload, and expanding restores the folds.
 *
 * Run: `npm run test:e2e -- nav-rail`. Set `EQ_E2E_SHOTS=<folder>` for pictures of each state.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { hoverAt } from './settle.mjs'

const PAPER = '.MuiDrawer-paper'
const TOGGLE = '[data-testid="nav-rail-toggle"]'
const TIP = '.MuiTooltip-tooltip'
const nav = (id: string): string => `[data-testid="nav-${id}"]`

let APP: ElectronApplication | null = null

/** A picture of the hidden window (capturePage, as quest-overlay.e2e.mts takes them). */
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

const attr = (p: Page, sel: string, name: string): Promise<string | null> =>
  p.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null)
const width = (p: Page, sel: string): Promise<number> =>
  p.$eval(sel, (el) => el.getBoundingClientRect().width).catch(() => -1)
const height = (p: Page, sel: string): Promise<number> =>
  p.$eval(sel, (el) => el.getBoundingClientRect().height).catch(() => -1)
const selected = (p: Page, sel: string): Promise<boolean> =>
  p.$eval(sel, (el) => el.classList.contains('Mui-selected')).catch(() => false)
const tipText = (p: Page): Promise<string> =>
  p.$$eval(TIP, (els) => els.map((e) => (e as HTMLElement).innerText).join(' | ')).catch(() => '')
const railOn = (p: Page): Promise<string | null> => attr(p, '.MuiDrawer-root', 'data-rail')

async function pointerAway(p: Page): Promise<void> {
  await p.mouse.move(600, 400)
  await settle(() => countOf(p, TIP), (n) => n === 0, { timeoutMs: 5_000 })
}

async function stepBeta(page: Page): Promise<void> {
  await page.waitForSelector(nav('quests'), { timeout: 60_000 })
  for (const [id, name] of [['quests', 'Quests'], ['collections', 'Collections']] as const) {
    const mark = await page.$eval(nav(`${id}-beta`), (el) => (el as HTMLElement).innerText).catch(() => '')
    check(`the ${name} row carries "(beta)"`, mark === '(beta)', mark)
    check(`…and is named "${name}, beta"`, (await attr(page, nav(id), 'aria-label')) === `${name}, beta`)
    const sizes = await page.$eval(nav(`${id}-beta`), (el) => ({
      mark: parseFloat(getComputedStyle(el).fontSize),
      name: parseFloat(getComputedStyle(el.previousElementSibling as Element).fontSize)
    })).catch(() => ({ mark: 0, name: 0 }))
    check(`…smaller than the name`, sizes.mark > 0 && sizes.mark < sizes.name, JSON.stringify(sizes))
    const one = Math.abs((await height(page, nav(id))) - (await height(page, nav('maps'))))
    check(`…on one line: the row is as tall as the Maps row`, one < 0.5, String(one))
  }
  check('Gear and Spells stay unmarked', (await countOf(page, '[data-testid$="-beta"]')) === 2)
  check('the menu is a nav landmark', (await countOf(page, 'nav[aria-label="Main menu"]')) === 1)
  check('the collapse button says what it does', (await attr(page, TOGGLE, 'aria-label')) === 'Collapse menu to icons' && (await attr(page, TOGGLE, 'aria-expanded')) === 'true')
  await shoot(page, '1-expanded-beta')
}

/** Where the collapse button is, and whether it is inside the title bar. */
function toggleBox(p: Page): Promise<{ x: number; w: number; inBar: boolean } | null> {
  return p.$eval(TOGGLE, (el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left, w: r.width, inBar: el.closest('[data-testid="title-bar"]') !== null }
  }).catch(() => null)
}

let expandedToggle: { x: number; w: number; inBar: boolean } | null = null

async function stepCollapse(page: Page): Promise<void> {
  expandedToggle = await toggleBox(page)
  check('the collapse button is in the title bar, not a sidebar row', expandedToggle?.inBar === true && (await countOf(page, `${PAPER} ${TOGGLE}`)) === 0)
  const before = await width(page, '[data-testid="app-content"]')
  await page.click(TOGGLE)
  await pointerAway(page)
  const on = await settle(() => railOn(page), (v) => v === 'true', { timeoutMs: 10_000 })
  check('the collapse button turns the menu into the rail', on === 'true')
  const rail = await width(page, PAPER)
  check('the rail is narrow: an icon and its gutters', rail > 40 && rail < 70, String(rail))
  const centred = await page.$eval(`${nav('quests')} svg`, (svg) => {
    const paper = svg.closest('.MuiDrawer-paper')?.getBoundingClientRect()
    const r = svg.getBoundingClientRect()
    return paper === undefined ? 99 : Math.abs(r.left - paper.left - (paper.right - r.right))
  }).catch(() => 99)
  check('…with the icons centred in it, scrollbar or not', centred <= 1.5, String(centred))
  const toggleAt = await toggleBox(page)
  check('the collapse button stays where it was, in the title bar, over the rail', toggleAt !== null && expandedToggle !== null &&
    Math.abs(toggleAt.x - expandedToggle.x) < 0.5 && toggleAt.inBar && toggleAt.x + toggleAt.w / 2 < rail, JSON.stringify({ toggleAt, expandedToggle }))
  const after = await width(page, '[data-testid="app-content"]')
  check('the content takes the freed width at once', after - before > 140, `${String(before)} -> ${String(after)}`)
  check('no row shows its text in the rail', (await countOf(page, `${PAPER} .MuiListItemText-root`)) === 0)
  const icons = await page.$$eval(`${PAPER} [data-testid^="nav-"]:not([data-testid^="nav-group-"])`, (rows) =>
    rows.filter((r) => r.querySelector('svg') === null).map((r) => r.getAttribute('data-testid')))
  check('every row keeps an icon', icons.length === 0, icons.join(', '))
  check('a row keeps its accessible name', (await attr(page, nav('quests'), 'aria-label')) === 'Quests, beta')
  check('the button now says it expands', (await attr(page, TOGGLE, 'aria-label')) === 'Expand menu' && (await attr(page, TOGGLE, 'aria-expanded')) === 'false')
  check('the current tab stays selected', await selected(page, nav('overview')))
  await shoot(page, '2-rail')
}

async function stepHover(page: Page): Promise<void> {
  const hovered = await hoverAt(page, nav('quests'), 0.5, 0.5)
  const tip = await settle(() => tipText(page), (t) => t.includes('Quests (beta)'), { timeoutMs: 5_000 })
  check('hovering an icon shows its name, with "(beta)"', hovered && tip === 'Quests (beta)', tip)
  await shoot(page, '3-rail-tooltip')
  await pointerAway(page)
  await page.focus(nav('mobs'))
  await page.keyboard.press('Tab')
  const focused = await settle(() => tipText(page), (t) => t === 'Gear', { timeoutMs: 5_000 })
  check('a keyboard focus shows the name too', focused === 'Gear', focused)
  await page.keyboard.press('Escape')
  await pointerAway(page)
}

async function stepNavigate(page: Page): Promise<void> {
  await page.click(nav('maps'))
  const on = await settle(() => selected(page, nav('maps')), (v) => v, { timeoutMs: 10_000 })
  check('clicking an icon navigates, and the icon reads selected', on)
  await page.click(nav('timers'))
  check('…to another tab too', await settle(() => selected(page, nav('timers')), (v) => v, { timeoutMs: 10_000 }))
}

async function stepFold(page: Page): Promise<void> {
  await page.click(nav('group-config'))
  const folded = await settle(() => attr(page, nav('group-config'), 'aria-expanded'), (v) => v === 'false', { timeoutMs: 5_000 })
  check('a press on the group divider folds the group in the rail', folded === 'false')
  const shut = (): Promise<number> =>
    page.$eval(nav('timers'), (el) => el.closest('.MuiCollapse-root')?.getBoundingClientRect().height ?? -1).catch(() => -1)
  const left = await settle(shut, (h) => h >= 0 && h <= 0.5, { timeoutMs: 5_000 })
  check('…its rows hide', left >= 0 && left <= 0.5, String(left))
  check('…and the folded group is one "more" mark that reads selected for the hidden tab', (await countOf(page, `${nav('group-config')} svg`)) === 1 && (await selected(page, nav('group-config'))))
  await pointerAway(page)
  await shoot(page, '4-rail-folded')
}

async function stepReload(page: Page): Promise<void> {
  await page.reload()
  await page.waitForSelector(nav('overview'), { timeout: 60_000 })
  check('the rail survives a reload', (await settle(() => railOn(page), (v) => v === 'true', { timeoutMs: 10_000 })) === 'true')
  check('…and so does the fold', (await attr(page, nav('group-config'), 'aria-expanded')) === 'false')
}

async function stepExpand(page: Page): Promise<void> {
  await page.click(TOGGLE)
  await pointerAway(page)
  check('the button expands the menu again', (await settle(() => railOn(page), (v) => v === 'false', { timeoutMs: 10_000 })) === 'false')
  check('…to its full width', Math.abs((await width(page, PAPER)) - 220) < 0.5)
  check('…with the folded group still folded', (await attr(page, nav('group-config'), 'aria-expanded')) === 'false')
  check('…and the open groups open', (await attr(page, nav('group-stats'), 'aria-expanded')) === 'true')
  check('…and the text back', (await countOf(page, `${PAPER} .MuiListItemText-root`)) > 20)
  await page.click(nav('group-config'))
  await settle(() => attr(page, nav('group-config'), 'aria-expanded'), (v) => v === 'true', { timeoutMs: 5_000 })
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  APP = app
  const page = await mainWindow(app)
  const consoleErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  page.on('pageerror', (e) => consoleErrors.push(String(e)))
  try {
    await stepBeta(page)
    await stepCollapse(page)
    await stepHover(page)
    await stepNavigate(page)
    await stepFold(page)
    await stepReload(page)
    await stepExpand(page)
    check('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'nav-rail')
    await close()
  }
  reportRun()
}

void main()
