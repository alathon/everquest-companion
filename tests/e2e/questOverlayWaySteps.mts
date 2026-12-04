// A step of tests/e2e/quest-overlay.e2e.mts for the rows' map-marker button (owner, 2026-12-03: "i need a
// little map icon to click and copy the /way x,y,z for npc/turnin/steps etc in the overlay"), kept apart
// so the spec stays under the file-length rule. Which rows get a spot, from what, and the line's words
// are unit-tested (tests/questWay.test.mts); what only the real app shows: the icon is drawn on a row
// whose spot the data states and on no other, a click puts a `/waypoint` line on the OS clipboard through
// main and says so at the foot, and the click neither ticks the row nor does anything else to it.
//
// THE MACHINE'S REAL CLIPBOARD (as tests/e2e/copy.e2e.mts): the user's text is read first and written
// back; a clipboard that does not hold the spec's own write (a locked workstation) is a note, not a fail.

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, note, settle } from './appHarness.mjs'

const ROW = '[data-testid="quest-overlay-row"]'
const WAY = '[data-testid="quest-overlay-way"]'
const NOTE = '[data-testid="quest-overlay-note"]'

/** Read, and first write when asked, the OS clipboard from main (retried: copy.e2e.mts's reason). */
export async function mainClipboard(app: ElectronApplication, write?: string): Promise<string> {
  let last: unknown
  for (let i = 0; i < 4; i++) {
    try {
      return await app.evaluate(async ({ clipboard }, w: string | undefined): Promise<string> => {
        if (w !== undefined) clipboard.writeText(w)
        return clipboard.readText()
      }, write)
    } catch (err) {
      last = err
      await new Promise((r) => setTimeout(r, 1500))
    }
  }
  throw last
}

const text = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => el.textContent ?? '').catch(() => '')
const attr = (p: Page, sel: string, name: string): Promise<string | null> => p.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null)

/** The overlay takes clicks here (the spec ticks rows), so the icons are drawn. */
export async function stepWayCopy(app: ElectronApplication, overlay: Page): Promise<void> {
  const rows = await countOf(overlay, ROW)
  const ways = await settle(() => countOf(overlay, WAY), (n) => n > 0, { timeoutMs: 15_000 })
  check('a step whose spot the quest data states carries the map-marker button, and only those do', ways > 0 && ways < rows, `${String(ways)} of ${String(rows)} rows`)
  if (ways === 0) return
  const key = (await attr(overlay, WAY, 'data-key')) ?? ''
  const rowSel = `${ROW}[data-key="${key}"]`
  const label = (await attr(overlay, `${WAY} button`, 'aria-label')) ?? ''
  check('…named for whom it is ("Copy a waypoint to <NPC>")', label.startsWith('Copy a waypoint to '), label)
  const stateBefore = await attr(overlay, rowSel, 'data-state')
  const user = await mainClipboard(app)
  const sentinel = `e2e-nothing-was-copied-${String(Date.now())}`
  const usable = (await mainClipboard(app, sentinel)) === sentinel
  await overlay.click(`${WAY} button`)
  const shown = await settle(() => text(overlay, NOTE), (t) => t.startsWith('Copied /waypoint '), { timeoutMs: 10_000 })
  const copied = await mainClipboard(app)
  if (user !== '') await mainClipboard(app, user)
  check('the click says what it copied at the foot, for whom', shown.startsWith('Copied /waypoint ') && shown.includes(label.replace('Copy a waypoint to ', '')), shown)
  if (usable) check("…and the OS clipboard holds that line, the game's /waypoint in /loc order", /^\/waypoint -?\d+, -?\d+(, -?\d+)?$/.test(copied) && shown.startsWith(`Copied ${copied} `), copied)
  else note('the OS clipboard does not hold this spec’s own write (a locked workstation?): the clipboard text is not asserted this run')
  const stateAfter = await attr(overlay, rowSel, 'data-state')
  check('the click neither ticks the row nor changes it', stateAfter === stateBefore, `${String(stateBefore)} -> ${String(stateAfter)}`)
  const gone = await settle(() => countOf(overlay, NOTE), (n) => n === 0, { timeoutMs: 8_000 })
  check('the note leaves by itself', gone === 0)
}
