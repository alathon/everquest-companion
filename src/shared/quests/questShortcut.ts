// shared/quests/questShortcut.ts - the quicker way a page offers beside a written run of steps (owner 2026-12-16, the Monk
// Epic). Pure; questStepTree.ts adds the step before it builds the tree.
//
// "Kill Brother Zephyl or Brother Qwinn and loot Robe of the Lost Circle OR perform the following sub-quest." heads the
// steps that make the robe, so the parser keeps it as their part's name and no step said it. It is a step of its own:
// the kill, beside the step making the robe, worded "Or kill ...". It is another way to one copy (`optional`: an edge of
// 0, questSameItem.ts), so nothing waits on it, and the robe held reads both it and the written steps under the robe
// done. Its id is the part's first step's with `~or`, so no step id of the page moves; its node is never keyed by the
// item, which stays the key of the step that makes it.

import { questWordedOtherWay } from './questSameItem'
import type { QuestStep } from './types'

/** "Kill A or B and loot X OR perform the following ...": whom to kill, what to loot. */
const SHORTCUT = /^\s*kill\s+(.+?)\s+(?:and|to|for)\s+(?:loot|get)\s+(.+?)[,;]?\s+OR\s+(?:perform|do|complete|follow)\b/

const SHORTCUT_END = '~or'
export const isShortcutId = (id: string): boolean => id.endsWith(SHORTCUT_END)

const lower = (s: string): string => s.toLowerCase()

/** The steps, each part headed by such a line with its shortcut step after the part's last one. Only when a step of that
 *  part makes the item: anything else the line says stays a part's name. */
export function questWithShortcuts(steps: QuestStep[]): QuestStep[] {
  const out: QuestStep[] = []
  const heads = new Map<string, QuestStep[]>()
  for (const s of steps) if (s.part !== undefined && SHORTCUT.test(sentence(s.part))) heads.set(s.part, [...(heads.get(s.part) ?? []), s])
  for (const s of steps) {
    out.push(s)
    const part = s.part === undefined ? undefined : heads.get(s.part)
    const way = part?.at(-1) === s ? shortcutOf(part) : undefined
    if (way !== undefined) out.push(way)
  }
  return out
}

const GETS = new Set(['get', 'loot', 'buy'])

/**
 * "Get Crushed Diamonds as a ground spawn ... or see other method below", then only steps worded as another way make them
 * ("Alternate: combine the Dread Diamond ..."): the line is the way to get them, a step giving the item, or the graph drew
 * the alternate alone and never the line (Cannibalize II (Evil), 2026-12-16).
 */
export function questGetsItself(steps: QuestStep[]): QuestStep[] {
  return steps.map((s) => {
    const item = GETS.has(s.kind) && s.needs?.length === 1 && !s.receives?.length && !s.gives?.length ? s.needs[0].item : undefined
    const others = item === undefined ? [] : steps.filter((t) => t.receives?.some((r) => lower(r) === lower(item)))
    if (item === undefined || others.length === 0 || !others.every((t) => questWordedOtherWay(t.text))) return s
    return { ...s, needs: undefined, receives: [item] }
  })
}

/** A heading's first letter is a capital; the words are matched as written past it (`OR` in capitals is the page's own). */
const sentence = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)

function shortcutOf(part: readonly QuestStep[]): QuestStep | undefined {
  const head = part[0].part ?? ''
  const m = SHORTCUT.exec(sentence(head))
  const item = part.flatMap((s) => s.receives ?? []).find((r) => lower(r) === lower(m?.[2] ?? ''))
  const npc = m?.[1].split(/\s+or\s+|,\s*/i)[0]?.trim()
  if (item === undefined || npc === undefined || npc === '') return undefined
  const last = part[part.length - 1]
  return { id: part[0].id + SHORTCUT_END, order: last.order + 0.5, part: head, kind: 'kill', optional: true, npc, receives: [item], text: head }
}
