/**
 * The committed files the quest pack is built from, read once (scripts/build-quest-pack.mts and
 * its tests). No network: quests.json, items.json, mobs.json, the quest cache, the redirect list,
 * and for telling a page's kind the spell names and the kept-page list (spells.json, wikiPages.json).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ItemKnowledge, QuestData, QuestEntry } from '../../src/shared/types'
import type { MobData, MobEntry } from '../../src/shared/mobTypes'
import { buildQuestNames } from './questNames'
import type { QuestNames } from './questNames'

export interface QuestPageMember {
  pageid: number
  title: string
}

/** items.json's records: an `ItemKnowledge` without the lookup's own fields. */
export type ItemRecord = Partial<ItemKnowledge> & { page?: string; name?: string; otherNames?: string[] }

export interface QuestPackInputs {
  root: string
  quests: QuestEntry[]
  items: Record<string, ItemRecord>
  mobs: MobEntry[]
  redirects: { from: string; to: string }[]
  members: QuestPageMember[]
  /** pageid -> revision of the cached wikitext */
  revs: Record<string, number>
  names: QuestNames
}

const QUEST_CACHE = 'scripts/sources/cache/quests'

function readJson(root: string, file: string): unknown {
  return JSON.parse(readFileSync(join(root, file), 'utf8'))
}

export function readQuestPackInputs(root: string): QuestPackInputs {
  const quests = (readJson(root, 'src/renderer/src/data/eqlegends/quests.json') as QuestData).quests
  const items = (readJson(root, 'src/main/data/items.json') as { items: Record<string, ItemRecord> }).items
  const mobs = (readJson(root, 'src/renderer/src/data/eqlegends/mobs.json') as MobData).mobs
  const redirects = (readJson(root, 'scripts/sources/cache/redirects/redirects.json') as { redirects: { from: string; to: string }[] }).redirects
  const members = readJson(root, `${QUEST_CACHE}/quest-pages.json`) as QuestPageMember[]
  const revs = (readJson(root, `${QUEST_CACHE}/index.json`) as { revs: Record<string, number> }).revs
  const itemTitles = readJson(root, `${QUEST_CACHE}/item-titles.json`) as string[]
  const spells = (readJson(root, 'src/main/data/spells.json') as { spells: { name: string }[] }).spells.map((s) => s.name)
  const otherPages = (readJson(root, 'src/main/data/wikiPages.json') as { pages: { title: string; categories: string[] }[] }).pages
  const names = buildQuestNames({ itemTitles, items, mobs, redirects, questPages: quests.map((q) => q.page), spells, otherPages })
  return { root, quests, items, mobs, redirects, members, revs, names }
}

/** A quest page's cached wikitext, or null when the cache does not hold it. */
export function questWikitext(root: string, pageid: number): string | null {
  const file = join(root, QUEST_CACHE, `page-${String(pageid)}.wikitext`)
  return existsSync(file) ? readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null
}
