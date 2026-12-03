// shared/quests/questLootLines.ts — the two merchant lines the quest item warning reads off the live
// log (plan D31: "some sort of loot warning (drops, pickup, vendor offered to buy) so the user doesn't
// accidently sell somethihng they need"), and the launch's sales ledger they feed. Pure.
//
// THE LINES, both proven on the owner's log before this was written (the engine already reads them
// for the Gaps tab and the Event log; the shapes and counts are engine/crates/fold/src/modules/
// gaps_offers.rs and eqlog/src/lib.rs):
//   the OFFER, written when an item is put in a merchant's sell slot, BEFORE any sale (332 lines):
//     `Klok Koglin told you, 'I'll give you 1 platinum 1 gold 4 silver 3 copper for the Fungus Spores.'`
//     `Klok Koglin told you, 'I'll give you 5 silver 7 copper per Pristine Lizard Scale'`
//     (`per X` is a stack and the price of ONE; `absolutely nothing` is a zero offer)
//   the SALE, written when it is sold:
//     `You receive 2 gold from Zok Zribb for the Bone Chips(s).`
// The sale states no quantity. When the same merchant's last offer for the item was a per-one price
// that divides the sale's coin evenly, the quotient is the count; otherwise one (never guessed up).
//
// Coin is converted at EverQuest's 10 copper / silver / gold ladder, declared here (the log prints
// no rate; acquireEvents.ts asks a consumer that needs one to state it in the open).
//
// Main reads these lines through an app-owned raw alert (main/questLootWatch.ts, live lines only);
// loot, auto-sold and destroyed items come from the loot module the Sky reconcile already reads.

/** The raw alert's pattern: an offer or a sale line, after the timestamp. */
export const QUEST_MERCHANT_LINE_REGEX = "^\\[[^\\]]+\\]\\s+(?:\\S.* told you, 'I'll give you |You receive .+ from .+ for the .+\\(s\\)\\.$)"

const STAMP = /^\[[^\]]+\]\s+/
const COIN = /([0-9][0-9,]*) (platinum|gold|silver|copper)/g
const RATE: Record<string, number> = { platinum: 1000, gold: 100, silver: 10, copper: 1 }

/** A coin clause in copper, only when the whole clause is coin ("1 gold, 7 silver and 9 copper" too). */
export function coinCopper(clause: string): number | null {
  let copper = 0
  let found = false
  const rest = clause.replace(COIN, (_m, n: string, unit: string) => {
    found = true
    copper += Number(n.replace(/,/g, '')) * (RATE[unit] ?? 0)
    return ''
  })
  if (!found || rest.replace(/,|\band\b/g, '').trim() !== '') return null
  return copper
}

export interface MerchantOffer {
  kind: 'offer'
  merchant: string
  /** as the line spells it, tier and all */
  item: string
  copper: number
  /** `per X`: the price of one of a stack */
  per: boolean
}

export interface MerchantSale {
  kind: 'sale'
  merchant: string
  item: string
  copper: number
}

export type MerchantLine = MerchantOffer | MerchantSale

function offerOf(text: string): MerchantOffer | null {
  const at = text.indexOf(" told you, 'I'll give you ")
  if (at <= 0) return null
  const merchant = text.slice(0, at)
  const rest = text.slice(at + " told you, 'I'll give you ".length)
  let coin: string
  let item: string
  let per: boolean
  const whole = rest.endsWith(".'") ? rest.slice(0, -2).split(' for the ') : null
  if (whole !== null && whole.length >= 2) {
    coin = whole[0] ?? ''
    item = whole.slice(1).join(' for the ')
    per = false
  } else {
    if (!rest.endsWith("'")) return null
    const parts = rest.slice(0, -1).split(' per ')
    if (parts.length < 2) return null
    coin = parts[0] ?? ''
    item = parts.slice(1).join(' per ')
    per = true
  }
  const copper = coin === 'absolutely nothing' ? 0 : coinCopper(coin)
  if (copper === null || item === '') return null
  return { kind: 'offer', merchant, item, copper, per }
}

function saleOf(text: string): MerchantSale | null {
  const m = /^You receive (.+?) from (.+?) for the (.+)\(s\)\.$/.exec(text)
  if (m === null) return null
  const copper = coinCopper(m[1] ?? '')
  const merchant = m[2] ?? ''
  const item = m[3] ?? ''
  if (copper === null || merchant === '' || item === '') return null
  return { kind: 'sale', merchant, item, copper }
}

/** An offer or a sale out of one raw log line (timestamp and all), else null. A player's tell
 *  (`tells you`) is never an offer: merchants write `told you`. */
export function parseMerchantLine(raw: string): MerchantLine | null {
  const text = raw.replace(STAMP, '').trim()
  return offerOf(text) ?? saleOf(text)
}

/** An offer as main tells the main window: the item, who, and the log time. */
export interface QuestMerchantOffer {
  item: string
  merchant: string
  ts: number
}

// ---- the launch's sales ledger ----------------------------------------------------------------

export interface QuestSale {
  item: string
  count: number
  /** the sale line's own log time */
  ts: number
  merchant: string
}

/** How long an offer stays the price a sale is divided by. */
export const OFFER_FRESH_MS = 5 * 60_000
/** Sales kept per character for the launch. */
export const QUEST_SALES_CAP = 300

export interface MerchantState {
  /** each merchant's last offer per item, by `merchant|item` lower-cased */
  offers: Record<string, { copper: number; per: boolean; ts: number }>
  sales: QuestSale[]
}

export const EMPTY_MERCHANT_STATE: MerchantState = { offers: {}, sales: [] }

const offerKey = (merchant: string, item: string): string => `${merchant.toLowerCase()}|${item.toLowerCase()}`

/** How many a sale sold: its coin over the same merchant's fresh per-one offer, when that divides evenly. */
export function saleCount(sale: Pick<MerchantSale, 'copper'>, offer: { copper: number; per: boolean; ts: number } | undefined, ts: number): number {
  if (offer === undefined || !offer.per || offer.copper <= 0 || ts - offer.ts > OFFER_FRESH_MS) return 1
  const n = sale.copper / offer.copper
  return Number.isInteger(n) && n >= 1 ? n : 1
}

/** One merchant line into the state: an offer is remembered, a sale is booked with its count. */
export function foldMerchantLine(s: MerchantState, line: MerchantLine, ts: number): { state: MerchantState; sale?: QuestSale } {
  const key = offerKey(line.merchant, line.item)
  if (line.kind === 'offer') return { state: { ...s, offers: { ...s.offers, [key]: { copper: line.copper, per: line.per, ts } } } }
  const sale: QuestSale = { item: line.item, count: saleCount(line, s.offers[key], ts), ts, merchant: line.merchant }
  return { state: { ...s, sales: [...s.sales, sale].slice(-QUEST_SALES_CAP) }, sale }
}
