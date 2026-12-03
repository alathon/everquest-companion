// shared/collections/view.ts — THE COLLECTIONS TAB'S VIEW, derived here so the renderer only draws
// (the no-domain-munging ruling): per chapter its held and total counts and done state; per page
// its items with where they are held, whether the filter shows them, and where each hangs on the
// one layout.

import type { BodySpot, CollectionBook, CollectionCatalogue, CollectionChapter, CollectionItem, CollectionPage, CollectionSlot } from './catalogue'
import { drawnSlot, itemsOfPage, placePage } from './catalogue'
import { hasSpare, heldPlace, type HeldCopy, type HeldPlace } from './held'

export type CollectionFilter = 'all' | 'miss' | 'have' | 'spare'

export interface ItemView {
  item: CollectionItem
  copies: readonly HeldCopy[] | undefined
  place: HeldPlace | null
  /** the highest ` +N` held, 0 for none */
  topTier: number
  /** false when the filter dims it (cases) or hides it (list) */
  shows: boolean
}

export interface PageView {
  page: CollectionPage
  items: ItemView[]
  /** the list look: the items the filter shows */
  shown: ItemView[]
  body: { view: ItemView; spot: BodySpot }[]
  rack: ItemView[]
  held: number
  total: number
}

export interface ChapterView {
  chapter: CollectionChapter
  bookTitle: string
  held: number
  total: number
  /** from the achievements dump; undefined when it does not list the chapter */
  done: boolean | undefined
}

export interface BookView {
  book: CollectionBook
  chapters: ChapterView[]
}

export interface CollectionsSummary {
  books: BookView[]
  chapters: ChapterView[]
  held: number
  total: number
  done: number
}

type Held = ReadonlyMap<number, readonly HeldCopy[]>

export function topTier(copies: readonly HeldCopy[] | undefined): number {
  let top = 0
  for (const c of copies ?? []) top = Math.max(top, c.tier ?? 0)
  return top
}

function shows(filter: CollectionFilter, copies: readonly HeldCopy[] | undefined): boolean {
  if (filter === 'miss') return heldPlace(copies) === null
  if (filter === 'have') return heldPlace(copies) !== null
  if (filter === 'spare') return hasSpare(copies)
  return true
}

function itemView(item: CollectionItem, held: Held, filter: CollectionFilter): ItemView {
  const copies = held.get(item.itemId)
  return { item, copies, place: heldPlace(copies), topTier: topTier(copies), shows: shows(filter, copies) }
}

export function collectionsSummary(catalogue: CollectionCatalogue, held: Held, chapterDone: ReadonlyMap<number, boolean>): CollectionsSummary {
  const chapterOfPage = new Map(catalogue.pages.map((p) => [p.id, p.chapterId]))
  const counts = new Map<number, { held: number; total: number }>()
  let heldAll = 0
  for (const i of catalogue.items) {
    const c = chapterOfPage.get(i.pageId)
    if (c === undefined) continue
    const n = counts.get(c) ?? { held: 0, total: 0 }
    n.total++
    if (heldPlace(held.get(i.itemId)) !== null) {
      n.held++
      heldAll++
    }
    counts.set(c, n)
  }
  const bookTitle = new Map(catalogue.books.map((b) => [b.id, b.title]))
  const chapters = catalogue.chapters.map((chapter) => ({
    chapter,
    bookTitle: bookTitle.get(chapter.bookId) ?? '',
    held: counts.get(chapter.id)?.held ?? 0,
    total: counts.get(chapter.id)?.total ?? 0,
    done: chapterDone.get(chapter.id)
  }))
  const books = catalogue.books.map((book) => ({ book, chapters: chapters.filter((c) => c.chapter.bookId === book.id) }))
  return { books, chapters, held: heldAll, total: catalogue.items.length, done: chapters.filter((c) => c.done === true).length }
}

export function chapterPages(catalogue: CollectionCatalogue, chapterId: number, held: Held, filter: CollectionFilter): PageView[] {
  return catalogue.pages
    .filter((p) => p.chapterId === chapterId)
    .map((page) => {
      const raw = itemsOfPage(catalogue, page.id)
      const items = raw.map((i) => itemView(i, held, filter))
      const byId = new Map(items.map((v) => [v.item.slotId, v]))
      const placed = placePage(raw)
      const pick = (i: CollectionItem): ItemView => byId.get(i.slotId) ?? itemView(i, held, filter)
      return {
        page,
        items,
        shown: items.filter((v) => v.shows),
        body: placed.body.map((b) => ({ view: pick(b.item), spot: b.spot })),
        rack: placed.rack.map((r) => pick(r.item)),
        held: items.filter((v) => v.place !== null).length,
        total: items.length
      }
    })
}

/** A real collection item that goes in `slot`, for the layout preview's filled case. */
export function exampleItemFor(catalogue: CollectionCatalogue, slot: CollectionSlot): string | null {
  return catalogue.items.find((i) => drawnSlot(i.slotMask) === slot)?.name ?? null
}
