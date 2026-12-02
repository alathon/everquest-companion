/**
 * One quest page -> its `QuestDetail` (src/shared/quests/types.ts): everything the Quests tab
 * shows beyond the catalog's `QuestEntry`. PURE; the parts are read by the files beside this one:
 *
 *   steps, checklist   questChecklist.ts + questSteps.ts (a `{{CheckboxList}}`), else
 *                      questWalkthrough.ts (bold and numbered instruction lines)
 *   sayLines, keywords questSay.ts
 *   factionGates, giverLoc, epic, unsolved, prereqQuests   questInfo.ts
 *   handIns, mentioned questHandIns.ts
 *
 * Item names are written one way per quest: the spelling the catalog entry already uses for that
 * item (its `rewards` and `requiredItems`), else the item page's title, else the page's own link.
 * So a step that yields `[[Soulfire]]` and the reward box `{{:SoulFire}}` name one item.
 */
import type { QuestEntry } from '../../src/shared/types'
import type { QuestDetail, QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { checklistLines } from './questChecklist'
import { splitHandIns, speechHandIns } from './questHandIns'
import { giverLoc, headerFactionGates, headerPrereqs, isEpic, isUnsolved, prosePrereqs } from './questInfo'
import type { QuestNames } from './questNames'
import { titleKey } from './questPage'
import { parseSayLines } from './questSay'
import { stepsFromChecklist } from './questSteps'
import type { StepSeeds } from './questSteps'
import { proseHandIns, stepsFromWalkthrough } from './questWalkthrough'

export interface DetailContext {
  names: QuestNames
  /** the cached page's revision */
  rev?: number
  /** an item page's title for a name in any spelling, or undefined when it is no item page */
  itemTitle: (name: string) => string | undefined
  /** the ingredients of an item's recipes (items.json), [] when it has none */
  ingredientsOf: (name: string) => readonly string[]
}

type Canon = (name: string) => string

/** The one spelling of each item name for this quest. */
function canonFor(q: QuestEntry, ctx: DetailContext): Canon {
  const own = new Map<string, string>()
  for (const name of [...(q.rewards ?? []).map((r) => r.name), ...(q.requiredItems ?? [])]) {
    if (!own.has(titleKey(name))) own.set(titleKey(name), name)
  }
  return (name) => own.get(titleKey(name)) ?? ctx.itemTitle(name) ?? name
}

function canonNeeds(list: QuestItemNeed[] | undefined, canon: Canon): QuestItemNeed[] | undefined {
  return list?.map((n) => ({ ...n, item: canon(n.item) }))
}

function canonStep(s: QuestStep, canon: Canon): QuestStep {
  const out: QuestStep = { ...s }
  if (s.gives) out.gives = canonNeeds(s.gives, canon)
  if (s.needs) out.needs = canonNeeds(s.needs, canon)
  if (s.receives) out.receives = [...new Set(s.receives.map(canon))]
  if (s.container !== undefined) out.container = canon(s.container)
  return out
}

interface StepsRead {
  steps: QuestStep[]
  stepsFrom?: 'checklist' | 'walkthrough'
  checklist?: [number, string][]
  /** the checklist's lines in full, for telling whether it names an item in plain words */
  checklistText: string[]
  prereq: string[]
  turnIns: QuestItemNeed[]
}

function readSteps(wikitext: string, seeds: StepSeeds): StepsRead {
  const lines = checklistLines(wikitext)
  if (lines.length > 0) {
    const r = stepsFromChecklist(lines, seeds)
    const stepsFrom = r.steps.length > 0 ? 'checklist' : undefined
    return { steps: r.steps, stepsFrom, checklist: r.checklist, checklistText: r.checklistText, prereq: r.prereq, turnIns: r.turnIns }
  }
  const steps = stepsFromWalkthrough(wikitext, seeds)
  return { steps, stepsFrom: steps.length > 0 ? 'walkthrough' : undefined, checklistText: [], prereq: [], turnIns: [] }
}

/**
 * A checklist line can name an item in plain words, or as a title no step carries ("Hand in the
 * THREE RESONANCE CRYSTALS"): an item the checklist's text names is part of the quest, not "only
 * mentioned".
 */
function notInChecklist(mentioned: string[] | undefined, checklist: readonly string[]): string[] | undefined {
  if (!mentioned || checklist.length === 0) return mentioned
  const text = checklist.join('\n').toLowerCase()
  const bare = (item: string): string => item.toLowerCase().replace(/^(?:a|an|the)\s+/, '').replace(/\s*\([^)]*\)\s*$/, '')
  return mentioned.filter((item) => !text.includes(bare(item)))
}

/** Set `key` only when the value says something: no empty list, no `false`, no undefined. */
function put<K extends keyof QuestDetail>(d: QuestDetail, key: K, value: QuestDetail[K] | undefined): void {
  if (value === undefined || value === false) return
  if (Array.isArray(value) && value.length === 0) return
  d[key] = value
}

export function buildQuestDetail(q: QuestEntry, wikitext: string, ctx: DetailContext): QuestDetail {
  const npcs = [q.giver, ...(q.relatedNpcs ?? [])].filter((n): n is string => n !== undefined && !/^various$/i.test(n))
  const seeds: StepSeeds = { names: ctx.names, npcs, rewards: (q.rewards ?? []).map((r) => r.name) }
  const canon = canonFor(q, ctx)
  const read = readSteps(wikitext, seeds)
  const steps = read.steps.map((s) => canonStep(s, canon))
  const say = parseSayLines(wikitext, npcs, (name) => ctx.names.isNpc(name))
  const split = splitHandIns({
    required: q.requiredItems ?? [],
    steps,
    fromChecklist: read.checklist !== undefined,
    turnIns: canonNeeds(read.turnIns, canon) ?? [],
    ingredientsOf: ctx.ingredientsOf,
    prose: () => canonNeeds(proseHandIns(wikitext, seeds), canon) ?? [],
    speech: () => speechHandIns(wikitext, q.requiredItems ?? [])
  })
  const prereq = [...new Set([...headerPrereqs(wikitext), ...prosePrereqs(wikitext), ...read.prereq])].filter((p) => titleKey(p) !== titleKey(q.page))
  const d: QuestDetail = {}
  put(d, 'pageRev', ctx.rev)
  put(d, 'epic', isEpic(q.page, q.eraTag))
  put(d, 'giverLoc', giverLoc(wikitext, q.giver))
  put(d, 'sayLines', say.sayLines)
  put(d, 'keywords', say.keywords)
  put(d, 'factionGates', headerFactionGates(wikitext, (name) => ctx.names.isFaction(name)))
  put(d, 'steps', steps)
  put(d, 'stepsFrom', read.stepsFrom)
  put(d, 'handIns', split.handIns)
  put(d, 'mentioned', notInChecklist(split.mentioned, read.checklistText))
  put(d, 'checklist', read.checklist)
  put(d, 'prereqQuests', prereq)
  put(d, 'unsolved', isUnsolved(wikitext))
  return d
}
