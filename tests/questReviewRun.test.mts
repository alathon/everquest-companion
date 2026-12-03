// One read per page revision (plan D18): when only the rules move, `prepare` hands the stored
// reading back to `compare` with no todo file and no model (scripts/sources/questReviewRun.ts).
// Runs on the committed quest cache and data; the review store and scratch go to a temp folder.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compare, prepare, sortPages } from '../scripts/sources/questReviewRun'
import { auditSize } from '../scripts/sources/questReviewSelect'
import { writeReview } from '../scripts/sources/questReviewStore'
import { loadCorpus, revOf, workFileText, workPaths } from '../scripts/sources/questReviewWork'
import { lenkaReading } from './questReviewFixtures.mts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PAGE = "Lenka's Pouch"

test('a moved rulesHash at the same revision re-compares the stored reading: no todo file, no model', () => {
  const corpus = loadCorpus(ROOT)
  const work = mkdtempSync(join(tmpdir(), 'quest-review-run-'))
  const log = console.log
  try {
    const c = { ...corpus, work }
    const pageid = c.idOf.get(PAGE) ?? 0
    const rev = revOf(c, pageid) ?? 0
    const reading = { ...lenkaReading(), pageRev: rev }
    writeReview(work, { page: PAGE, pageid, pageRev: rev, rulesHash: '000000000000', reviewedAt: '2026-12-02', by: 'ai', models: ['haiku'], verdict: 'agrees', reading })
    console.log = (): void => undefined
    const run = prepare(ROOT, { eras: ['classic'], limit: 0, audit: 0, seed: 't' }, c)
    const w = workPaths(work)
    const entry = run.pages.find((p) => p.pageid === pageid)
    assert.equal(entry?.reused, true)
    assert.equal(existsSync(join(w.todo, `${String(pageid)}.json`)), false, 'no todo file')
    assert.deepEqual((JSON.parse(readFileSync(join(w.todo, 'BATCHES.json'), 'utf8')) as { batches: unknown[] }).batches, [], 'nothing for a reader')
    assert.deepEqual(JSON.parse(readFileSync(join(w.out, `${String(pageid)}.json`), 'utf8')), reading, 'the stored reading stands in for the reader')
    const after = compare(ROOT, c)
    const decided = after.decided.find((r) => r.pageid === pageid)
    assert.ok(decided, after.flagged.map((f) => f.why).join('\n'))
    assert.deepEqual(decided.models, ['haiku'], 'no new model named: the reading is the old one')
    assert.equal(after.judge.some((j) => j.pageid === pageid), false)
  } finally {
    console.log = log
    rmSync(work, { recursive: true, force: true })
  }
})

test('a page the wiki tags {{Delete}} goes to no reader unless --pages names it', () => {
  const c = loadCorpus(ROOT)
  const tagged = Object.keys(c.rules).filter((p) => c.rules[p].wikiDeleted !== undefined)
  assert.ok(tagged.length > 0)
  // no stored review: each would be read (a need signal) or stamped; none is read
  const s = sortPages(c, tagged, new Set(), new Map())
  assert.deepEqual(s.read.map((p) => p.page), [])
  assert.equal(s.wikiDeleted.length + s.stamp.length + s.skipped.length, tagged.length)
  const named = sortPages(c, [tagged[0]], new Set([tagged[0]]), new Map())
  assert.deepEqual(named.read.map((p) => p.page), [tagged[0]])
})

test('the audit adds at most 10% of the pages selected, at least 5', () => {
  assert.deepEqual([auditSize(20, 484), auditSize(20, 5), auditSize(20, 0), auditSize(20, 120), auditSize(3, 100)], [20, 5, 5, 12, 3])
})

test('a work file is valid JSON that can be read in parts: the page text one line per entry, no value on one long line', () => {
  const page = Array.from({ length: 400 }, (_, i) => `* Turn in [[Item ${String(i)}]] to [[Npc ${String(i)}]] (to receive [[Reward ${String(i)}]])`).join('\n')
  const text = workFileText({ task: 'read', page: 'A Long Page', rules: { steps: Array.from({ length: 60 }, (_, i) => ({ kind: 'give', text: `step ${String(i)}` })) }, wikitext: page })
  const back = JSON.parse(text) as { wikitext: string[]; page: string }
  assert.equal(back.wikitext.join('\n'), page)
  assert.equal(back.page, 'A Long Page')
  const lines = text.split('\n')
  assert.ok(lines.length > 400, 'one line per page line')
  assert.ok(Math.max(...lines.map((l) => l.length)) < 200, 'no long line')
  assert.equal(lines.at(-2), '}', 'the last line closes the file')
})
