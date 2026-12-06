/**
 * Headless Electron spec for THE QUEST OVERLAY'S NEXT STEP (owner, 2026-12-05, on his overlay for The
 * Torrid Corruptor 8/17: "am i not thinking, is it obvious what i need to do next from this?").
 *
 * The state he was in, rebuilt on a throwaway profile: The Torrid Corruptor in the plan, Dark Reaver,
 * Burning Soul of the Pious, Burning Soul of the Virtuous and SoulFire held (looted in the fixture log and in the
 * inventory export: held counts come from the export only since 2026-12-06),
 * Ready off (every open step shown). What it checks, only what the real app can show (the pick, the
 * counts and the read fold are unit-tested in tests/questsOverlayNext.test.mts):
 *   - one highlighted Next step at the top, the first step doable now, its zone and what is in hand;
 *   - the rest numbered in doing order, flat, with no "→ then:" line naming a step drawn below it;
 *   - the final hand-in counts all four things it takes ("2 of 4 in hand");
 *   - the kill says what it waits on ("first: ..."), not a bare "lacks 1";
 *   - the item's text in the log (a right-click, owner 2026-12-05: "sure tick it") ticks the read with no
 *     hand tick: the real engine's `questReads` module files the line, and Next moves to the hand-in to
 *     Lord Grimrot (hand ticks from the overlay: quest-overlay.e2e.mts).
 *
 * Run: `npm run test:e2e -- quest-overlay-next`. `EQ_E2E_SHOTS=<folder>` for pictures of the overlay.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture, writeInventoryItems, type FixtureLog } from './logFixture.mjs'

const QUEST = 'The Torrid Corruptor'
const OVERLAY = '[data-testid="quest-overlay"]'
const ROW = '[data-testid="quest-overlay-row"]'
const NEXT = '[data-testid="quest-overlay-next"]'

interface Bridge {
  toggleOverlay: (k: string) => Promise<boolean>
}

let APP: ElectronApplication | null = null

/** A picture of the hidden overlay window (capturePage: a hidden window never answers page.screenshot). */
async function shoot(p: Page, name: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '' || APP === null) return
  try {
    const win = await APP.browserWindow(p)
    await win.evaluate((w) => {
      const b = w.getBounds()
      w.setBounds({ ...b, height: 640 })
    })
    await new Promise((r) => setTimeout(r, 400))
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

async function addToPlan(page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
  await page.waitForSelector('[data-testid="quests-browse"]', { timeout: 60_000 })
  await page.fill('input[data-testid="quests-search"]', QUEST)
  const sel = `[data-testid="quests-row"][data-page="${QUEST}"]`
  await page.waitForSelector(sel, { timeout: 30_000 })
  await page.evaluate((s) => (document.querySelector(s)?.querySelector('button.MuiButtonBase-root:not([data-testid])') as HTMLElement | null)?.click(), sel)
  await page.waitForSelector('[data-testid="quests-page"]', { timeout: 15_000 })
  await page.click('[data-testid="quests-plan-toggle"]')
  return check('the quest page adds The Torrid Corruptor to the plan', await page.waitForSelector('[data-testid="quests-nav-plan"]', { timeout: 10_000 }).then(() => true, () => false))
}

/** The Next box's step words, '' without one. */
const nextVerb = (overlay: Page): Promise<string> => overlay.$eval(`${NEXT} [data-testid="quest-overlay-verb"]`, (el) => el.textContent ?? '').catch(() => '')

/** What the list under the Next box says, in order: each step line's number and words, each "then" line. */
const listed = (overlay: Page): Promise<string[]> =>
  overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="quest-overlay-tree"] [data-testid="quest-overlay-row"], [data-testid="quest-overlay-tree"] [data-testid="quest-overlay-then"]')]
      .filter((e) => e.closest('[data-testid="quest-overlay-next"]') === null)
      .map((e) =>
      e.getAttribute('data-testid') === 'quest-overlay-then' ? `then ${e.textContent ?? ''}` : `${e.querySelector('[data-testid="quest-overlay-num"]')?.textContent ?? '-'} ${e.querySelector('[data-testid="quest-overlay-verb"]')?.textContent ?? ''}`
    )
  )

async function stepNext(overlay: Page): Promise<void> {
  await settle(() => countOf(overlay, ROW), (n) => n > 0, { timeoutMs: 60_000 })
  await overlay.click('[data-testid="quest-overlay-ready"]')
  await settle(() => countOf(overlay, ROW), (n) => n >= 6, { timeoutMs: 15_000 })
  await new Promise((r) => setTimeout(r, 800))
  await shoot(overlay, 'next-ready-off')
  const verb = await nextVerb(overlay)
  check('one highlighted Next step at the top: the read the page makes required', (await countOf(overlay, NEXT)) === 1 && verb.startsWith('Right-click the Burning Soul of the Pious'), verb)
  const lines = await listed(overlay)
  check('the rest are numbered in doing order, the hand-in to Lord Grimrot first', lines[0]?.startsWith('1 Give Dark Reaver + Burning Soul of the Pious to Lord Grimrot') === true, lines.join(' | '))
  check('no "then" line names a step drawn below it, and no row is indented', !lines.some((l) => l.startsWith('then')) && (await countOf(overlay, `${ROW}[data-level]:not([data-level="0"])`)) === 0, lines.join(' | '))
  check('no "Right-click ... to get the text" row the page does not make required', !lines.some((l) => /Right-click/.test(l)), lines.join(' | '))
  const hand = await overlay.$$eval('[data-testid="quest-overlay-in-hand"]', (es) => es.map((e) => e.textContent ?? ''))
  check('the final hand-in counts all four things it takes', hand.includes('2 of 4 in hand'), hand.join(' | '))
  const lack = await overlay.$$eval('[data-testid="quest-overlay-missing"]', (es) => es.map((e) => e.textContent ?? ''))
  check('a step that waits says on what ("first: ..."), never a bare "lacks N"', lack.some((t) => t.startsWith('first: Give Dark Reaver')) && !lack.some((t) => /^lacks \d/.test(t)), lack.join(' | '))
  await overlay.click('[data-testid="quest-overlay-ready"]')
  await new Promise((r) => setTimeout(r, 800))
  await shoot(overlay, 'next-ready-on')
  await overlay.click('[data-testid="quest-overlay-ready"]')
  await new Promise((r) => setTimeout(r, 500))
}

/** The text the Burning Soul of the Pious prints when right-clicked, as the quest pack ships it (questReads.json). */
function piousText(): string {
  const file = join(import.meta.dirname, '..', '..', 'src', 'renderer', 'src', 'data', 'eqlegends', 'questReads.json')
  return (JSON.parse(readFileSync(file, 'utf8')) as { reads: Record<string, string> }).reads['Burning Soul of the Pious'] ?? ''
}

async function stepReadNext(overlay: Page, log: FixtureLog): Promise<void> {
  const text = piousText()
  check('the quest pack ships the Pious text', text.startsWith('As you stare into the fading embers'), text.slice(0, 60))
  log.append(text)
  const verb = await settle(() => nextVerb(overlay), (v) => v.startsWith('Give Dark Reaver'), { timeoutMs: 30_000 })
  check("the item's text in the log ticks the read: the hand-in to Lord Grimrot is the Next", verb.startsWith('Give Dark Reaver + Burning Soul of the Pious to Lord Grimrot'), verb)
  const lines = await listed(overlay)
  check('the read is gone from the list, not struck there as a hand tick', !lines.some((l) => l.includes('Right-click the Burning Soul of the Pious')), lines.join(' | '))
  const box = await overlay.$eval(NEXT, (el) => el.textContent ?? '').catch(() => '')
  check('the Next says where and what is in hand', box.includes('The Southern Plains of Karana') && box.includes('2 of 2 in hand'), box)
  await new Promise((r) => setTimeout(r, 800))
  await shoot(overlay, 'next-after-read')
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
    log.append(
      "--You have looted a Dark Reaver from a ghoul cavalier's corpse.--",
      "--You have looted a Burning Soul of the Pious from Brother Hayle's corpse.--",
      "--You have looted a Burning Soul of the Virtuous from Inte Akera's corpse.--",
      "--You have looted a SoulFire from a ghoul cavalier's corpse.--"
    )
    // held items come from the export only (owner, 2026-12-06): the player exports what he looted
    writeInventoryItems(log.installDir, ['Dark Reaver', 'Burning Soul of the Pious', 'Burning Soul of the Virtuous', 'SoulFire'])
    await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('quests'))
    const overlay = await overlayWindow(app, 'quests')
    if (check('the Overlay menu opens a ?kind=quests window', overlay !== null) && overlay !== null) {
      overlay.on('console', (m) => {
        if (m.type() === 'error') errors.push(`quest overlay: ${m.text()}`)
      })
      await settle(() => countOf(overlay, OVERLAY), (n) => n === 1, { timeoutMs: 20_000 })
      if (await addToPlan(page)) {
        await stepNext(overlay)
        await stepReadNext(overlay, log)
      }
    }
    check('no renderer console errors in either window', errors.length === 0, errors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'quest-overlay-next')
    await close()
  }
  reportRun()
}

void main()
