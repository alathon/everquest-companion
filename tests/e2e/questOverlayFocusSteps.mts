// A step of tests/e2e/quest-overlay.e2e.mts for the owner's report of 2026-12-03: "there was a weird
// refresh and auto tab/select/highlight when i changed from Next to the Closest zone", "like each component
// was being alt/tabbed through". It switches the sort with the mouse after a Done box and a row button were
// clicked, and records what moved: every focus change, the focused control and whether it wears a ring
// (:focus-visible), and how many rows were put in the page anew. The ring itself is drawn when the window
// is activated again after keyboard input (alt-tab) and Chromium gives the focus back to the control a
// mouse press left it on; a hidden e2e window does not reproduce that, so what is checked is that a mouse
// press leaves no control focused at all.

import type { ElectronApplication, Page } from 'playwright-core'
import { check, note, settle } from './appHarness.mjs'

const OVERLAY = '[data-testid="quest-overlay"]'

interface Probe {
  focusins: string[]
  active: string
  ring: boolean
  added: number
  removed: number
}

/** Install the recorder in the overlay page. No `const f = () =>` inside: the bundler names such a
 *  function with a helper the page does not have. */
const arm = (p: Page): Promise<void> =>
  p.evaluate(() => {
    const rec = { focusins: [] as string[], added: 0, removed: 0, mo: null as MutationObserver | null }
    rec.mo = new MutationObserver((list) => {
      for (const m of list) {
        for (const n of m.addedNodes) if (n instanceof Element) rec.added += (n.matches('[data-testid="quest-overlay-row"]') ? 1 : 0) + n.querySelectorAll('[data-testid="quest-overlay-row"]').length
        for (const n of m.removedNodes) if (n instanceof Element) rec.removed += (n.matches('[data-testid="quest-overlay-row"]') ? 1 : 0) + n.querySelectorAll('[data-testid="quest-overlay-row"]').length
      }
    })
    document.addEventListener('focusin', (e) => {
      const el = e.target as Element
      rec.focusins.push(`${el.tagName.toLowerCase()}[${el.getAttribute('data-testid') ?? ''}]`)
    })
    rec.mo.observe(document.body, { childList: true, subtree: true })
    ;(window as unknown as { __qp: typeof rec }).__qp = rec
  })

const read = (p: Page): Promise<Probe> =>
  p.evaluate(() => {
    const rec = (window as unknown as { __qp?: { focusins: string[]; added: number; removed: number; mo: MutationObserver | null } }).__qp
    rec?.mo?.disconnect()
    const el = document.activeElement
    const active = el === null ? 'none' : `${el.tagName.toLowerCase()}[${el.getAttribute('data-testid') ?? ''}]`
    return { focusins: rec?.focusins ?? [], active, ring: el !== null && el !== document.body && el.matches(':focus-visible'), added: rec?.added ?? 0, removed: rec?.removed ?? 0 }
  })

/** Next -> Closest zone by mouse: no control in the list takes focus or a ring; back to Next after. */
export async function stepSortFocus(app: ElectronApplication, overlay: Page): Promise<void> {
  await overlay.click('[data-testid="quest-overlay-sort-next"]')
  await settle(() => overlay.$eval(OVERLAY, (e) => e.getAttribute('data-sort')).catch(() => null), (s) => s === 'next', { timeoutMs: 10_000 })
  // a Done box clicked and taken back, as a player ticks a slip: the box the report's ring sat on
  const box = '[data-testid="quest-overlay-done"]:not([disabled])'
  await overlay.click(box)
  await overlay.click(box).catch(() => undefined)
  // the player goes back to the game by keyboard (alt-tab) and returns: the window loses and regains focus
  await overlay.keyboard.press('Shift')
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.webContents.getURL().includes('kind=quests')) continue
      w.blur()
      w.focus()
    }
  })
  await new Promise((r) => setTimeout(r, 300))
  const back = await read(overlay)
  check('a Done box pressed with the mouse keeps no focus, so a keyboard return to the window rings nothing', !back.active.startsWith('input') && !back.ring, `active ${back.active}${back.ring ? ' (ring)' : ''}`)
  await arm(overlay)
  await overlay.click('[data-testid="quest-overlay-sort-zone"]')
  await settle(() => overlay.$eval(OVERLAY, (e) => e.getAttribute('data-sort')).catch(() => null), (s) => s === 'zone', { timeoutMs: 10_000 })
  await new Promise((r) => setTimeout(r, 800))
  const p = await read(overlay)
  note(`sort switch: focus moves ${p.focusins.join(' > ') || 'none'}; active ${p.active}${p.ring ? ' (ring)' : ''}; rows put in ${String(p.added)}, taken out ${String(p.removed)}`)
  check('the switch is one swap of the list (each row put in once), not rows coming in one by one', p.added === p.removed && p.added > 0, `${String(p.added)} in, ${String(p.removed)} out`)
  check('a mouse click on an overlay control leaves no control focused in the list', !p.focusins.some((f) => f.startsWith('input') || f.includes('quest-overlay-way')) && !p.active.startsWith('input'), `${p.focusins.join(' > ')}; active ${p.active}`)
  check('…and no focus ring anywhere after the sort switch', !p.ring, p.active)
  await overlay.click('[data-testid="quest-overlay-sort-next"]')
  await settle(() => overlay.$eval(OVERLAY, (e) => e.getAttribute('data-sort')).catch(() => null), (s) => s === 'next', { timeoutMs: 10_000 })
}
