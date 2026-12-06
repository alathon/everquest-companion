/**
 * A combine the page states, and the item it makes that is handed in. PURE, no model.
 *
 * Five pages the first full review corrected (The Cigar, Yuio's Illness, Wooly Fungus Quest, Fresh
 * Baked Muffins (Qeynos), Supplies for the New Sebilisian Expedition) say the player puts items in
 * a container, combines, and hands the RESULT in; the rules had listed the ingredients as hand-ins.
 *
 *   combine    a body line (no NPC's speech) with `combine` and a result: `Combine six in the jar to
 *              craft a Full Honeycomb Jar, which you should return to Dok.`, `Combine into a [[Full
 *              Gathering Satchel]].`, `... and combine. It becomes [[Full Muffin Crate]].`
 *   handed in  a hand-in verb after the result on that line, or before any quote on one of the next
 *              three lines that are no heading (`When you return the bag to Khonza`, `Give the box
 *              back to Karn`); not a warning (`Giving the coif to Shestar ... causes you to lose the
 *              coif`) and not where the line says the combine `completes the quest`
 *   consumed   the items linked on the combine line before the result, the container (`in the
 *              Empty Jar`), and, when the page's hand-ins came only from what the NPC's speech asks
 *              for and the page states ONE such combine, every one of those (the NPC lists what goes
 *              in the container; a page of several quests keeps its other hand-ins)
 *
 * `madeVia` is the other shape: a hand-in sentence whose bracket says how the item is made (`(made
 * via [[Blacksmithing]] 2 [[Small Pieces of Ore]] & 1 [[Water Flask]] ...`, a bracket the page
 * never closes): the bracket's items are no hand-in.
 *
 * A combine's ingredients are its needs (audit 2026-12-05 B9; owner F6; READER.md, JUDGE.md): `withRecipeNeeds`
 * gives a combine step whose one result has ONE items.json recipe that recipe (ingredients summed by name, the
 * container when it is an item one holds), when the line's own linked ingredients are all in it; a line that names
 * others keeps its own. Run on the rule-read steps and on an applied override's final steps.
 */
import type { QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { splitSections, stripMarkup, titleKey } from './questPage'

export interface Combine {
  /** the item the combine makes, as the page writes it */
  result: string
  /** title keys of what it consumes on the page's own line (links before the result, the container) */
  consumed: Set<string>
}

const COMBINE_RE = /\bcombin(?:e|es|ed|ing)\b/i
const LINK = String.raw`\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]`
/** The result: a link, or a capitalised name of two to five words, after the words that say what is made. */
const RESULT_RE = new RegExp(
  String.raw`\b(?:into|to (?:craft|make|produce|create|form)|it becomes|becomes|creating|making|producing)\s+(?:an?\s+|the\s+|your\s+)?(?:${LINK}|([A-Z][\w\x60']*(?:\s+(?:of\s+)?[A-Z][\w\x60']*){1,4}))`
)
const HANDED_RE = /\b(?:hand|hands|handing|give|giving|return|returning|bring|bringing|turn(?:ing)? (?:it )?in|deliver)\b/i
/** A hand-in that is a warning, or a combine that is the quest's end: no hand-in of the result. */
const NOT_HANDED_RE = /\b(?:lose|lost|not|never|don't|causes?)\b|\bcompletes? the quest\b/i
const HEADING_RE = /^\s*=/
const SPEAKER_RE = /^[\s:*]*.{2,60}?\s+(?:says?|shouts?|replies|responds|exclaims)\b,?\s*['"]/i
const CONTAINER_RE = /\bin (?:the|a|an|your) ((?:\[\[[^\]]+\]\])|(?:[A-Z][\w\x60']*(?:\s+[A-Z][\w\x60']*){0,3}))/g
const LINK_G = new RegExp(LINK, 'g')
const REWARD_HEADING_RE = /^(?!.*\bwalkthrough\b).*\brewards?\b/i

function bodyLines(wikitext: string): string[] {
  const { lead, sections } = splitSections(wikitext.replace(/\r\n/g, '\n'))
  return [lead, ...sections.filter((s) => !REWARD_HEADING_RE.test(s.heading)).map((s) => s.text)].join('\n').split('\n')
}

/** A line's words before any quote: the narration, not what an NPC says. */
const narration = (line: string): string => stripMarkup(line).split(/['"]/)[0]

/** What a combine line consumes before its result: the items it links, and the container it names. */
function consumedOn(before: string, isItem: (name: string) => boolean): Set<string> {
  const out = new Set<string>()
  for (const m of before.matchAll(LINK_G)) if (isItem(m[1].trim())) out.add(titleKey(m[1]))
  for (const m of before.matchAll(CONTAINER_RE)) {
    const name = m[1].startsWith("[[") ? (new RegExp(LINK).exec(m[1])?.[1] ?? '') : m[1]
    if (name !== '') out.add(titleKey(name))
  }
  return out
}

/** The combines the page states whose result it then says to hand in. */
export function handedCombines(wikitext: string, isItem: (name: string) => boolean): Combine[] {
  const lines = bodyLines(wikitext)
  const out: Combine[] = []
  lines.forEach((line, i) => {
    if (!COMBINE_RE.test(line) || SPEAKER_RE.test(stripMarkup(line))) return
    const m = RESULT_RE.exec(line)
    if (!m) return
    const result = (m[1] ?? m[2]).trim()
    const after = stripMarkup(line.slice(m.index + m[0].length))
    const next = lines.slice(i + 1).filter((l) => l.trim() !== '' && !HEADING_RE.test(l)).slice(0, 3)
    const handed = (text: string): boolean => HANDED_RE.test(text) && !NOT_HANDED_RE.test(text)
    if (NOT_HANDED_RE.test(after) || (!handed(after) && !next.some((l) => handed(narration(l))))) return
    out.push({ result, consumed: consumedOn(line.slice(0, m.index), isItem) })
  })
  return out
}

/** A hand-in sentence's bracket that says how the item is made, to the bracket's end or the line's. */
const MADE_VIA_RE = /\((?:made|crafted|combined|created)\s+(?:via|from|with|by|using)\b[^)]*(?:\)|$)/gi

/** A line with its how-it-is-made brackets taken out (`... [[Metal Bits]] (made via ...`). */
export function withoutMadeVia(line: string): string {
  return line.replace(MADE_VIA_RE, ' ')
}

/** One items.json recipe, the fields this reads (`ItemCraftRecipe`). */
export interface Recipe {
  container?: string
  ingredients: readonly { name: string; qty?: number }[]
}

export interface RecipeSource {
  /** the item's recipes (items.json `craftedBy`), [] when it has none */
  recipesOf: (name: string) => readonly Recipe[]
  /** an item page of ours: a recipe's container that is one (a pack, a box) is held and goes into the combine; a station (Forge) is not */
  isItem: (name: string) => boolean
}

/** The needs of an item's ONE recipe: its ingredients summed by name, then its container when that is an item. */
export function recipeNeeds(result: string, src: RecipeSource): QuestItemNeed[] | undefined {
  const recipes = src.recipesOf(result).filter((r) => r.ingredients.length > 0)
  if (recipes.length !== 1) return undefined
  const sum = new Map<string, { item: string; count: number }>()
  for (const i of recipes[0].ingredients) {
    const prev = sum.get(titleKey(i.name))
    sum.set(titleKey(i.name), { item: prev?.item ?? i.name, count: (prev?.count ?? 0) + (i.qty ?? 1) })
  }
  const box = recipes[0].container
  if (box !== undefined && src.isItem(box) && !sum.has(titleKey(box))) sum.set(titleKey(box), { item: box, count: 1 })
  return [...sum.values()].map((n) => (n.count === 1 ? { item: n.item } : n))
}

const COMBINE_WORD_RE = /\bcombin(?:e|es|ed|ing)\b/i

/** A combine step: read as one, or a plain line that says combine and yields one thing (`In the Dalnir Grand Forge combine ... to receive [[X]]`). */
const isCombine = (s: QuestStep): boolean => s.kind === 'craft' || (s.kind === 'other' && COMBINE_WORD_RE.test(s.text))

function withRecipe(s: QuestStep, src: RecipeSource): QuestStep {
  if (!isCombine(s) || s.receives?.length !== 1) return s
  const needs = recipeNeeds(s.receives[0], src)
  if (!needs) return s
  // an item as the recipe and the line both may write it: `A Nickel Key` is the recipe's `Nickel Key`
  const key = (name: string): string => titleKey(name).replace(/^(?:a|an|the) /, '')
  const keys = new Set(needs.map((n) => key(n.item)))
  // the line names an ingredient the recipe lacks: the page's own reading stands
  if (!(s.needs ?? []).every((n) => keys.has(key(n.item)))) return s
  return { ...s, kind: 'craft', needs }
}

/** Each combine step with its result's one recipe as its needs (the header); every other step as it is. */
export function withRecipeNeeds(steps: readonly QuestStep[], src: RecipeSource): QuestStep[] {
  return steps.map((s) => withRecipe(s, src))
}
