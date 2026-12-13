/**
 * Two layout guards a spec runs on an open screen (owner, 2026-12-12, Best in slot):
 *
 *  - `expectPackedCards`: a packed card grid (lib/MasonryGrid.tsx) has no card taller than its own content, and no
 *    hole above a card in its column ("Each recommended item should sort automatically to the next row if needed,
 *    some sort of stretch panel grid or something", after an open card stretched its row's cards tall and empty).
 *  - `expectNoSidewaysScroll`: the page and its scrollers never scroll sideways (a wide window showed the Best in
 *    slot page shifted left, "EST BY TIER"); a failure names the elements that stick out past the scroller.
 *
 * The page does no named helpers (tsx's keepNames adds `__name()`, which the page lacks; WORKFLOW.md, e2e traps).
 */
import type { Page } from 'playwright-core'
import { check } from './appHarness.mjs'

interface CardBox {
  key: string
  left: number
  top: number
  bottom: number
  /** px of the card below its last child's bottom, padding and border taken off */
  spare: number
}

/** Every card under `root` matching `card`, with how much it is taller than its content. */
export function cardBoxes(page: Page, root: string, card: string): Promise<CardBox[]> {
  return page.evaluate(
    ({ root, card }) => {
      const out: { key: string; left: number; top: number; bottom: number; spare: number }[] = []
      for (const r of Array.from(document.querySelectorAll(root))) {
        for (const el of Array.from(r.querySelectorAll<HTMLElement>(card))) {
          const box = el.getBoundingClientRect()
          if (box.width === 0) continue
          const cs = getComputedStyle(el)
          const kids = Array.from(el.children).map((k) => k.getBoundingClientRect().bottom)
          const inner = kids.length === 0 ? box.top : Math.max(...kids)
          const spare = box.bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth) - inner
          out.push({ key: el.getAttribute('data-cell') ?? el.textContent?.slice(0, 20) ?? '', left: Math.round(box.left), top: box.top, bottom: box.bottom, spare })
        }
      }
      return out
    },
    { root, card }
  )
}

/** No card is taller than its content (within `slack` px) and none has a hole above it in its column (gap over `maxGap` px). */
export async function expectPackedCards(page: Page, root: string, label: string, opts: { card?: string; slack?: number; maxGap?: number } = {}): Promise<CardBox[]> {
  const boxes = await cardBoxes(page, root, opts.card ?? '[data-testid="bis-cell"]')
  const slack = opts.slack ?? 3
  const maxGap = opts.maxGap ?? 12
  const tall = boxes.filter((b) => b.spare > slack).map((b) => `${b.key} +${b.spare.toFixed(0)}px`)
  check(`[${label}] no card is taller than its content`, boxes.length > 0 && tall.length === 0, tall.length === 0 ? `${String(boxes.length)} cards` : tall.join('; '))
  const top = Math.min(...boxes.map((b) => b.top))
  const holes = boxes.flatMap((b) => {
    const above = boxes.filter((o) => o.left === b.left && o.bottom <= b.top + 1)
    const gap = above.length === 0 ? b.top - top : b.top - Math.max(...above.map((o) => o.bottom))
    return gap > maxGap ? [`${b.key} ${gap.toFixed(0)}px`] : []
  })
  check(`[${label}] every card sits right under the one above it`, holes.length === 0, holes.join('; '))
  return boxes
}

/** The document, the app's content scroller and each `roots` scroller scroll no further sideways than they are wide. */
export async function expectNoSidewaysScroll(page: Page, roots: readonly string[], label: string): Promise<void> {
  const found = await page.evaluate((roots) => {
    const els: { name: string; el: Element | null }[] = [
      { name: 'document', el: document.scrollingElement },
      { name: 'app-content', el: document.querySelector('[data-testid="app-content"]') },
      ...roots.map((q) => ({ name: q, el: document.querySelector(q) }))
    ]
    return els
      .filter((s) => s.el !== null)
      .map((s) => {
        const el = s.el as Element
        const over = el.scrollWidth - el.clientWidth
        const edge = el.getBoundingClientRect().right
        const out: string[] = []
        if (over > 1) {
          for (const k of Array.from(el.querySelectorAll<HTMLElement>('*'))) {
            const r = k.getBoundingClientRect()
            if (r.width === 0 || r.right <= edge + 1) continue
            const kidsOut = Array.from(k.children).some((c) => c.getBoundingClientRect().right > edge + 1)
            if (kidsOut) continue
            const id = k.closest('[data-testid]')?.getAttribute('data-testid') ?? ''
            out.push(`${k.tagName.toLowerCase()}${id === '' ? '' : ` in ${id}`} "${(k.textContent ?? '').trim().slice(0, 30)}" +${String(Math.round(r.right - edge))}px`)
            if (out.length >= 6) break
          }
        }
        return { name: s.name, over, out }
      })
  }, roots)
  for (const f of found) check(`[${label}] ${f.name} does not scroll sideways`, f.over <= 1, f.over <= 1 ? '' : `${String(f.over)}px over: ${f.out.join('; ')}`)
}
