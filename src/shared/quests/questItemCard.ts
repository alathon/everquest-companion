// shared/quests/questItemCard.ts — where the Quests tab shows the app's item card (owner, 2026-12-02:
// "Hovering should show the item like with all other area's of the app"; then: "don't lose the hover
// on card information though, just add hover over item name to show that item detail"). The card
// opens over an ITEM NAME only (lib/KnownItemTooltip); the rest of a node keeps its words hover. Pure:
// which items a node names, how its text splits into item names and plain text, and the lookup name.

import type { QuestGraphNode } from './questGraphTypes'
import type { QuestItemInfo } from './types'

/**
 * The name the item card looks an item up by: the quest pack's resolved wiki title when the quest's
 * spelling is no page title (`QuestItemInfo.page`: "Bunker Cell #1" is page "Bunker Cell"), else the
 * name as written. THE ONE PLACE this is read, so a wider resolution lands everywhere at once.
 */
export function questItemCardName(name: string, info: Pick<QuestItemInfo, 'page'> | undefined): string {
  const page = info?.page?.trim()
  return page !== undefined && page !== '' ? page : name
}

/**
 * The item a quest name's card shows (owner, relayed 2026-12-02, of the "used by" names: "Hovering over
 * these should maybe show the item?"): the quest's first reward in the catalog, the one its final step
 * hands over first. A quest with no reward item gets none, so no empty card opens.
 */
export function questRewardItem(q: { rewards?: readonly { name: string }[] } | undefined): string | undefined {
  const name = q?.rewards?.find((r) => r.name.trim() !== '')?.name.trim()
  return name === undefined || name === '' ? undefined : name
}

type ItemNode = Pick<QuestGraphNode, 'kind' | 'item' | 'gives' | 'rewards' | 'yields'>

/**
 * The items a node names, in the order its hover shows them: a quest's final step its rewards; a
 * kill every item it drops; a hand-in what it yields, then what it hands over; an item, a combine, a
 * talk the item it is about. A faction standing, coin, a sub-quest or a free-text step with no item
 * names none, and keeps the words-only hover. Each name once.
 */
export function questNodeItems(n: ItemNode): string[] {
  if (n.kind === 'gate' || n.kind === 'coin' || n.kind === 'quest') return []
  const names = n.rewards !== undefined && n.rewards.length > 0 ? [...n.rewards, ...(n.gives ?? []).map((g) => g.item)] : [...(n.yields !== undefined && n.yields.length > 1 ? n.yields : n.item === undefined ? [] : [n.item]), ...(n.gives ?? []).map((g) => g.item)]
  const seen = new Set<string>()
  return names.filter((x) => {
    const k = x.trim().toLowerCase()
    if (k === '' || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export interface QuestTextPart {
  text: string
  /** the item this part names (its hover is that item's card); absent: plain text */
  item?: string
}

/** Where `item` first appears in `text` at or after `from`, case-insensitive; -1 when it does not. */
const findAt = (text: string, item: string, from: number): number => text.toLowerCase().indexOf(item.toLowerCase(), from)

/**
 * A line split into the item names it shows and the plain text between them, so each visible item
 * name is its own hover target ("Give Note + Testimony to Brother Hayle", "Jagged Blade of War +2
 * more"). Longer names are tried first, so "Token of Truth" is not taken for "Token". A line cut short
 * with an ellipsis whose start is an item's name start is that item, whole.
 */
export function questTextParts(text: string, items: readonly string[]): QuestTextPart[] {
  const named = [...new Set(items.filter((i) => i.trim() !== ''))].sort((a, b) => b.length - a.length)
  const hits: { at: number; end: number; item: string }[] = []
  for (const item of named) {
    let at = findAt(text, item, 0)
    while (at >= 0) {
      const end = at + item.length
      if (!hits.some((h) => at < h.end && end > h.at)) hits.push({ at, end, item })
      at = findAt(text, item, end)
    }
  }
  if (hits.length === 0 && text.endsWith('…')) {
    const stem = text.slice(0, -1).trim().toLowerCase()
    const item = named.find((i) => stem.length >= 8 && i.toLowerCase().startsWith(stem))
    if (item !== undefined) return [{ text, item }]
  }
  hits.sort((a, b) => a.at - b.at)
  const out: QuestTextPart[] = []
  let pos = 0
  for (const h of hits) {
    if (h.at > pos) out.push({ text: text.slice(pos, h.at) })
    out.push({ text: text.slice(h.at, h.end), item: h.item })
    pos = h.end
  }
  if (pos < text.length) out.push({ text: text.slice(pos) })
  return out
}
