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
 * The words an item is SHOWN by (owner, 2026-12-05: "I prefer the REAL item names, and not shortcuts"): the
 * record's name where the pack found the one record the quest's words stand for (`QuestItemInfo.realName`:
 * `Sleepers Key` shows `Sleeper's Key`, `Head` shows `Head of Sir Edwin Motte`, `Empty Jars` shows `Empty
 * Jar`), else the name as the page writes it (a `#fragment`, a name with no record or two). Display only:
 * the item's KEY stays the page's words, so no step id, graph node key or saved tick moves.
 */
export function questItemShownName(name: string, info: Pick<QuestItemInfo, 'page' | 'realName'> | undefined): string {
  return questItemGameName(info?.realName === true ? questItemCardName(name, info) : name)
}

/**
 * Item pages whose title carries an article the game does not print, page -> the game's name (owner, 2026-12-06: "we need
 * to work around it and make sure the quest says Shovel in our tool"). Malkil's log: "You offered 1 Broom +4 to Vira",
 * "You offered 1 Shovel to Vira", loot "Broom +4" / "Shovel +4", for the wiki's `A Broom` and `A Shovel` (itemname the
 * same). The wiki cannot change: `Shovel` is another item's page. A map, not a rule: 111 quest items start with an
 * article and many keep it in game; only a log line shows which do not. Display only, as `questItemShownName`: the key,
 * the card, the wiki link and held counts keep the page's name (`A Ruby` and `Ruby` are two items).
 */
const GAME_NAMES: Readonly<Record<string, string>> = { 'A Broom': 'Broom', 'A Shovel': 'Shovel' }

/** The name the game prints for an item, where it differs from the wiki page's (`GAME_NAMES`), else the name. */
export function questItemGameName(name: string): string {
  return GAME_NAMES[name] ?? name
}

/** Every item a list of names shows otherwise, as name -> shown words (empty when none does). */
export function questShownNames(names: readonly string[], items: Readonly<Record<string, Pick<QuestItemInfo, 'page' | 'realName'>>>): ReadonlyMap<string, string> {
  const out = new Map<string, string>()
  for (const n of names) {
    const shown = questItemShownName(n, items[n])
    if (shown !== n) out.set(n, shown)
  }
  return out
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
 * with an ellipsis whose start is an item's name start is that item, whole. `shown`: the real names
 * items are shown by (questShownNames); the text may hold either, the part names the item's key.
 */
export function questTextParts(text: string, items: readonly string[], shown?: ReadonlyMap<string, string>): QuestTextPart[] {
  const words = [...new Set(items.filter((i) => i.trim() !== ''))].flatMap((item) => {
    const alt = shown?.get(item)
    return alt === undefined || alt === item ? [{ item, word: item }] : [{ item, word: alt }, { item, word: item }]
  })
  const named = words.sort((a, b) => b.word.length - a.word.length)
  const hits: { at: number; end: number; item: string }[] = []
  for (const { item, word } of named) {
    let at = findAt(text, word, 0)
    while (at >= 0) {
      const end = at + word.length
      if (!hits.some((h) => at < h.end && end > h.at)) hits.push({ at, end, item })
      at = findAt(text, word, end)
    }
  }
  if (hits.length === 0 && text.endsWith('…')) {
    const stem = text.slice(0, -1).trim().toLowerCase()
    const hit = named.find((w) => stem.length >= 8 && w.word.toLowerCase().startsWith(stem))
    if (hit !== undefined) return [{ text, item: hit.item }]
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
