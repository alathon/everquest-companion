// shared/quests/questNextChain.ts — the quests that use a quest's reward, offered as the next step of a
// chain (owner, relayed 2026-12-02: "I have the SoulFire quest in my plan ... it doesn't show the Torrid
// Corrupter etc."; "I shouldn't have to exit the plan to go look at the next quest in the chain of
// related quests"). Pure.
//
// One list for the plan page and a quest page: for each source quest (the plan's quests, or the one
// quest), every catalog quest that needs its reward (`questUsedBy`: uncapped, and never a page the wiki
// tags {{Delete}} with a reason), minus the source itself,
// minus the quests already in the plan (on the plan page they are already drawn), minus what the era
// rule hides (an out-of-era quest is not listed in the tab, so it is not offered either). A quest two
// sources lead to is ONE box, linked to both. Each source shows at most QUEST_NEXT_SHOWN boxes, then
// "+N more", which opens in place.

import type { QuestEntry } from '../types'
import { questUsedBy } from './questGraphView'
import type { QuestDetailIndex, QuestItemIndex } from './types'

/** Boxes shown per source quest before "+N more". */
export const QUEST_NEXT_SHOWN = 5

export interface QuestNextLink {
  /** the next quest's page; '' on a "+N more" box */
  page: string
  /** the graph root keys of the source quests it uses the reward of (edges come from each) */
  from: string[]
  /** the source quests' pages, in the same order */
  via: string[]
  /** a "+N more" box: how many more this source has */
  more?: number
}

export interface QuestNextInput {
  /** the source quests: the plan's, or the one quest of a quest page */
  sources: readonly QuestEntry[]
  /** the root key of each source quest's final step (`QuestGraph.questRoots`) */
  roots: Readonly<Record<string, string>>
  items: QuestItemIndex
  quests: readonly QuestEntry[]
  /** the quest details: `questUsedBy` never offers a page the wiki tags {{Delete}} with a reason */
  details?: QuestDetailIndex
  byPage: ReadonlyMap<string, QuestEntry>
  /** quest pages left out (the plan's, on the plan page) */
  skip: ReadonlySet<string>
  /** the era rule: true hides the quest */
  outOfEra: (q: QuestEntry) => boolean
  /** sources whose "+N more" is open */
  expanded?: ReadonlySet<string>
}

/** Every quest the sources' rewards lead to, each once, with the sources it comes from. */
export function questNextAll(x: Omit<QuestNextInput, 'expanded'>): QuestNextLink[] {
  const out = new Map<string, QuestNextLink>()
  for (const src of x.sources) {
    const root = x.roots[src.page]
    if (root === undefined) continue
    for (const page of questUsedBy(src, x.items, x.quests, x.details, Number.POSITIVE_INFINITY)) {
      const q = x.byPage.get(page)
      if (q === undefined || x.skip.has(page) || x.outOfEra(q)) continue
      const link = out.get(page)
      if (link === undefined) out.set(page, { page, from: [root], via: [src.page] })
      else if (!link.via.includes(src.page)) out.set(page, { ...link, from: [...link.from, root], via: [...link.via, src.page] })
    }
  }
  return [...out.values()]
}

/** What to draw: per source, its first QUEST_NEXT_SHOWN boxes (a shared box counts for the first source
 *  that leads to it), then a "+N more" box unless that source is expanded. */
export function questNextInChain(x: QuestNextInput): QuestNextLink[] {
  const all = questNextAll(x)
  const shown: QuestNextLink[] = []
  for (const src of x.sources) {
    const mine = all.filter((l) => l.via[0] === src.page)
    const open = x.expanded?.has(src.page) === true
    const cut = open ? mine : mine.slice(0, QUEST_NEXT_SHOWN)
    shown.push(...cut)
    const root = x.roots[src.page]
    if (cut.length < mine.length && root !== undefined) shown.push({ page: '', from: [root], via: [src.page], more: mine.length - cut.length })
  }
  return shown
}

/** "SoulFire is used by: The Fiery Avenger, The Torrid Corruptor" for one source, or ''. */
export function questNextSentence(rewardName: string, names: readonly string[]): string {
  return names.length === 0 ? '' : `${rewardName} is used by: ${names.join(', ')}`
}

/** The links none of whose final steps the drawn graph holds (Hide complete took them, or the List
 *  view draws no graph): these are said in the "Next in chain" list instead. */
export function questNextUndrawn(links: readonly QuestNextLink[], drawn: { has: (key: string) => boolean } | null): QuestNextLink[] {
  return drawn === null ? [...links] : links.filter((l) => !l.from.some((k) => drawn.has(k)))
}

export interface QuestNextGroup {
  /** the source quest */
  page: string
  /** its reward's name, for "SoulFire is used by:" (the quest's name when it states none) */
  reward: string
  links: QuestNextLink[]
}

/** The links per source quest, in source order (a shared link under its first source), for the list. */
export function questNextGroups(links: readonly QuestNextLink[], byPage: ReadonlyMap<string, QuestEntry>): QuestNextGroup[] {
  const out = new Map<string, QuestNextGroup>()
  for (const l of links) {
    const src = l.via[0]
    if (src === undefined) continue
    const g = out.get(src)
    if (g) g.links.push(l)
    else {
      const q = byPage.get(src)
      out.set(src, { page: src, reward: q?.rewards?.[0]?.name ?? q?.name ?? src, links: [l] })
    }
  }
  return [...out.values()]
}
