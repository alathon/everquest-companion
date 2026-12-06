// quest-review-loss.mts — the quest pack in this tree against the one committed at a git ref (default
// main_community): on every page whose final details changed, what the player loses (scripts/sources/questReviewLoss.ts;
// docs/community/agent/QUEST_REVIEW.md "THE BAR"). Run it after `redecide`, a parser rule or a review run, once the pack
// is rebuilt. Read-only, no model, no network. Exits 1 when something the player needs is lost.
//
//   npx tsx scripts/quest-review-loss.mts [--base=<git ref>] [--all]   # --all: every page's noted lines too
//   bash scripts/community/quest-review.sh loss [--base=<git ref>]

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isMain } from './sources/isMain'
import { questLoss } from './sources/questReviewLoss'
import { pageNeeds } from './sources/questReviewNeeded'
import { questWikitext } from './sources/questPackInputs'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DATA = 'src/renderer/src/data/eqlegends'
const FILES = ['questDetails', 'questItems', 'questNpcs'] as const

function packAt(read: (file: string) => string, quests: readonly QuestEntry[]): ReturnType<typeof loadQuestPack> {
  const [details, items, npcs] = FILES.map((f) => JSON.parse(read(`${DATA}/${f}.json`)) as unknown)
  return loadQuestPack({ details, items, npcs, quests })
}

function main(): void {
  const args = process.argv.slice(2)
  const given = args.find((a) => a.startsWith('--base='))?.slice('--base='.length)
  const base = given === undefined || given === '' ? 'main_community' : given
  const all = args.includes('--all')
  const quests = (JSON.parse(readFileSync(join(ROOT, DATA, 'quests.json'), 'utf8')) as { quests: QuestEntry[] }).quests
  const before = packAt((file) => execFileSync('git', ['show', `${base}:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }), quests)
  const after = packAt((file) => readFileSync(join(ROOT, file), 'utf8'), quests)
  // the steps the page ties a task, a spawn or the only working source to, read from the committed quest cache
  const needsOf = (_page: string, d: { pageId?: number }): ReturnType<typeof pageNeeds> | undefined => {
    const text = d.pageId === undefined ? null : questWikitext(ROOT, d.pageId)
    return text === null ? undefined : pageNeeds(text)
  }
  const r = questLoss(before.details, after.details, new Map(quests.map((q) => [q.page, q])), needsOf)
  console.log(`against ${base}: ${String(r.changed)} pages changed; lost ${String(r.lost)}; step ids gone ${String(r.idsGone)} (a tick on one becomes an Old step)`)
  console.log(`steps that went, the page still carrying what they said: ${Object.entries(r.kept).sort((a, b) => b[1] - a[1]).map(([why, n]) => `${why} ${String(n)}`).join('; ') || 'none'}`)
  const noted = r.pages.flatMap((p) => p.noted.map((line) => line.split(':')[0]))
  const tally = new Map<string, number>()
  for (const n of noted) tally.set(n, (tally.get(n) ?? 0) + 1)
  console.log(`noted (the bar's MINOR): ${[...tally].map(([n, c]) => `${n} ${String(c)}`).join('; ') || 'none'}`)
  for (const p of r.pages) {
    for (const line of p.lost) console.log(`LOST ${p.page}: ${line}`)
    if (all) for (const line of p.noted) console.log(`   noted ${p.page}: ${line}`)
  }
  if (r.lost > 0) process.exitCode = 1
}

if (isMain(import.meta.url)) main()
