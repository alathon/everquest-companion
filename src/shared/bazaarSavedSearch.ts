// bazaarSavedSearch.ts — a Bazaar search with its settings, as a value that can be stored: the
// Bazaar tab's own filter fields plus the list order, a name and how many rows to list. Pure.
//
// Owner ask, 2026-11-27 (plans/2026-11-27-overview-widgets.md, Phase 2): an Overview widget can
// carry "a specific item or search with specific settings" from the Bazaar. The tab's controls
// (BazaarControls.tsx) are this file's `BazaarSearchFields`, so pinning the tab's search is a copy
// of its fields, and opening a saved search on the tab puts the same fields back.
//
// THE NORMALIZER IS THE ONLY DOOR from a stored value: every field is read on its own, and a field
// that is missing or not what it should be takes the tab's own starting value. VALUE imports are
// relative, so the node test runner reads this file as it is.

import { TRADESKILLS } from './tradeskills'
import type { BazaarDir, BazaarSort, BazaarSortKey } from './bazaar'

export type BazaarShow = 'all' | 'wish' | 'watched'

export const BAZAAR_SHOW_LABEL: Record<BazaarShow, string> = {
  all: 'All items',
  wish: 'On my wish list',
  watched: 'My watchlist'
}

/** Price floors, in platinum, labelled the way trade chat says them: anything under 1P is not worth the trip. */
export const MIN_PRICES: { pp: number; label: string }[] = [
  { pp: 0, label: 'All' },
  { pp: 1, label: '1P and up' },
  { pp: 100, label: '100P and up' },
  { pp: 1000, label: '1K and up' },
  { pp: 10_000, label: '10K and up' },
  { pp: 100_000, label: '100K and up' }
]

/** How far back prices count, in days counted back from the log's newest day; 0 is every day. */
export const SINCE_DAYS: { days: number; label: string }[] = [
  { days: 0, label: 'All days' },
  { days: 10, label: 'Last 10 days' },
  { days: 15, label: 'Last 15 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 60, label: 'Last 60 days' }
]

/** Most upgraded offers in the owner's log are +4 (the instances people run), so the slider starts there. */
export const DEFAULT_PRICE_TIER = 4
/** The Price at slider's top. */
export const BAZAAR_MAX_PRICE_TIER = 10

/** The Bazaar tab's filter fields: which items, and how their prices are read. */
export interface BazaarSearchFields {
  text: string
  dir: BazaarDir | 'all'
  show: BazaarShow
  minPrice: number
  /** Leave out items the wiki marks No Drop or No Trade: chat sometimes offers what cannot trade. */
  hideNoTrade: boolean
  /** One row per item, every tier read as one tier (shared/bazaarTiers.ts). */
  combineTiers: boolean
  /** With combineTiers, the tier every price is read at. */
  priceTier: number
  /** Only the last this-many days; 0 is every day. */
  sinceDays: number
  /** Only items an ingredient of, or made by, this tradeskill (shared/tradeskills.ts); '' is any. */
  tradeskill: string
  /** Only items a quest whose name contains this uses; '' is any. */
  quest: string
  /** Leave out a price more than four times above or below the item's usual price (shared/bazaar.ts). */
  ignoreOutliers: boolean
}

/** The tab as it opens. */
export const DEFAULT_BAZAAR_SEARCH: BazaarSearchFields = {
  text: '',
  dir: 'all',
  show: 'all',
  minPrice: 0,
  hideNoTrade: true,
  combineTiers: false,
  priceTier: DEFAULT_PRICE_TIER,
  sinceDays: 0,
  tradeskill: '',
  quest: '',
  ignoreOutliers: true
}

/** The tab's list order as it opens: newest first. */
export const DEFAULT_BAZAAR_SORT: BazaarSort = { key: 'lastDay', desc: true }

/** A saved search: the fields, the order, the name the player gave it ('' = named from the search). */
export interface BazaarSavedSearch extends BazaarSearchFields {
  title: string
  sort: BazaarSort
  /** How many items the widget lists. */
  rows: number
}

export const BAZAAR_SEARCH_ROW_CHOICES = [3, 5, 8, 12] as const
const DEFAULT_ROWS = 5
const MAX_TEXT = 80
const MAX_TITLE = 40

const DIRS: readonly (BazaarDir | 'all')[] = ['all', 'sell', 'buy', 'trade']
const SHOWS: readonly BazaarShow[] = ['all', 'wish', 'watched']
const SORT_KEYS: readonly BazaarSortKey[] = ['item', 'trend', 'asking', 'askingAvg', 'askingPredicted', 'move', 'offered', 'offers', 'volume', 'lastDay']

export function defaultBazaarSavedSearch(): BazaarSavedSearch {
  return { ...DEFAULT_BAZAAR_SEARCH, title: '', sort: { ...DEFAULT_BAZAAR_SORT }, rows: DEFAULT_ROWS }
}

function textOf(v: unknown, max: number, fallback: string): string {
  return typeof v === 'string' ? v.slice(0, max) : fallback
}

function boolOf(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback
}

function oneOf<T>(v: unknown, list: readonly T[], fallback: T): T {
  return list.includes(v as T) ? (v as T) : fallback
}

/** A whole number in [lo, hi], else the fallback. */
function intIn(v: unknown, lo: number, hi: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback
  return Math.min(hi, Math.max(lo, Math.round(v)))
}

function sortOf(v: unknown): BazaarSort {
  const s = typeof v === 'object' && v !== null ? (v as { key?: unknown; desc?: unknown }) : {}
  return { key: oneOf(s.key, SORT_KEYS, DEFAULT_BAZAAR_SORT.key), desc: boolOf(s.desc, DEFAULT_BAZAAR_SORT.desc) }
}

/** Any stored value to a saved search. Never throws. */
export function normalizeBazaarSavedSearch(raw: unknown): BazaarSavedSearch {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_BAZAAR_SEARCH
  const minPrice = typeof r.minPrice === 'number' && Number.isFinite(r.minPrice) && r.minPrice > 0 ? r.minPrice : 0
  return {
    title: textOf(r.title, MAX_TITLE, ''),
    text: textOf(r.text, MAX_TEXT, d.text),
    dir: oneOf(r.dir, DIRS, d.dir),
    show: oneOf(r.show, SHOWS, d.show),
    minPrice,
    hideNoTrade: boolOf(r.hideNoTrade, d.hideNoTrade),
    combineTiers: boolOf(r.combineTiers, d.combineTiers),
    priceTier: intIn(r.priceTier, 0, BAZAAR_MAX_PRICE_TIER, d.priceTier),
    sinceDays: intIn(r.sinceDays, 0, 3650, d.sinceDays),
    tradeskill: oneOf(r.tradeskill, ['', ...TRADESKILLS] as readonly string[], d.tradeskill),
    quest: textOf(r.quest, MAX_TEXT, d.quest),
    ignoreOutliers: boolOf(r.ignoreOutliers, d.ignoreOutliers),
    sort: sortOf(r.sort),
    rows: intIn(r.rows, 1, BAZAAR_SEARCH_ROW_CHOICES[BAZAAR_SEARCH_ROW_CHOICES.length - 1], DEFAULT_ROWS)
  }
}

/** The tab's current search, frozen: what "Pin to Overview" stores. Extra fields on `fields` are not kept. */
export function bazaarSavedSearchOf(fields: BazaarSearchFields, sort: BazaarSort): BazaarSavedSearch {
  return normalizeBazaarSavedSearch({ ...fields, sort, title: '', rows: DEFAULT_ROWS })
}

/** The fields alone, to put a saved search back on the tab. */
export function bazaarSearchFieldsOf(s: BazaarSavedSearch): BazaarSearchFields {
  return {
    text: s.text,
    dir: s.dir,
    show: s.show,
    minPrice: s.minPrice,
    hideNoTrade: s.hideNoTrade,
    combineTiers: s.combineTiers,
    priceTier: s.priceTier,
    sinceDays: s.sinceDays,
    tradeskill: s.tradeskill,
    quest: s.quest,
    ignoreOutliers: s.ignoreOutliers
  }
}

const DIR_WORD: Record<BazaarDir, string> = { sell: 'selling', buy: 'buying', trade: 'trading' }

function priceWord(pp: number): string | null {
  if (pp <= 0) return null
  return MIN_PRICES.find((m) => m.pp === pp)?.label ?? `${pp.toLocaleString('en-US')}P and up`
}

/**
 * The widget's name: the player's own, else a few words from the search ("Bazaar: rapier,
 * selling, 1K and up"). Only what narrows the list is named.
 */
export function bazaarSearchLabel(s: BazaarSavedSearch): string {
  if (s.title.trim() !== '') return s.title.trim()
  const parts: string[] = []
  const text = s.text.trim()
  if (text !== '') parts.push(text)
  if (s.show === 'wish') parts.push('wish list')
  if (s.show === 'watched') parts.push('watchlist')
  if (s.tradeskill !== '') parts.push(s.tradeskill)
  if (s.quest.trim() !== '') parts.push(`quest ${s.quest.trim()}`)
  if (s.dir !== 'all') parts.push(DIR_WORD[s.dir])
  const price = priceWord(s.minPrice)
  if (price !== null) parts.push(price)
  return parts.length === 0 ? 'Bazaar' : `Bazaar: ${parts.join(', ')}`
}
