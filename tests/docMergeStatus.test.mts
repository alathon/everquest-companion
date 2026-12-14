// scripts/community/docMergeStatusLib.mts: which "not merged" mentions are rewritten, and which are left.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findMentions, parseMerges, rewriteLine } from '../scripts/community/docMergeStatusLib.mjs'

const merges = parseMerges(
  [
    "abc1234\t2026-12-05\tMerge branch 'aa-combo-ranks' into main_community: ranks",
    "def5678\t2026-12-06\tMerge branch 'twice' into main_community",
    "0001111\t2026-12-04\tMerge branch 'twice' into main_community",
    "fff9999\t2026-12-03\tMerge branch 'x' into main",
    "eee8888\t2026-12-02\tMerge branch 'tradeskill-faction' into main_community"
  ].join('\n')
)
const fix = (line: string): string => rewriteLine(line, findMentions(line, merges))

test('merge log: only "into main_community" subjects count; a repeat keeps both', () => {
  assert.equal(merges.size, 3)
  assert.equal(merges.get('twice')!.length, 2)
  assert.equal(merges.has('x'), false)
})

test('branch before the status, backticked or bare', () => {
  assert.equal(fix('built (branch aa-combo-ranks), not merged, not seen on screen: x'), 'built (branch aa-combo-ranks), merged 2026-12-05 in abc1234, not seen on screen: x')
  assert.equal(fix('built on branch `aa-combo-ranks` (not merged): y'), 'built on branch `aa-combo-ranks` (merged 2026-12-05 in abc1234): y')
})

test('branch named right after the status; the capital is kept', () => {
  assert.equal(fix('Not merged (branch `aa-combo-ranks`): y'), 'Merged 2026-12-05 in abc1234 (branch `aa-combo-ranks`): y')
})

test('"off `base`" is never the branch', () => {
  assert.equal(fix('on `tradeskill-faction` (off `tradeskills-batch3`, not merged'), 'on `tradeskill-faction` (off `tradeskills-batch3`, merged 2026-12-02 in eee8888')
})

test('left alone: no merge commit, no branch, two branches, two merge commits', () => {
  const never = findMentions('built on `never-merged` (not merged)', merges)
  assert.deepEqual(never[0].outcome, { kind: 'not-merged', branch: 'never-merged' })
  assert.equal(findMentions('Built in a worktree; not merged until the owner says', merges)[0].outcome.kind, 'person')
  assert.equal(findMentions('on `aa-combo-ranks` and on `twice`, not merged', merges)[0].outcome.kind, 'person')
  assert.equal(findMentions('on `twice`, not merged', merges)[0].outcome.kind, 'person')
  const line = 'on `never-merged` (not merged)'
  assert.equal(fix(line), line)
})

test('a branch in an earlier table cell is not read', () => {
  assert.equal(findMentions('| on `aa-combo-ranks` | text, not merged |', merges)[0].outcome.kind, 'person')
})

test('two mentions in one line are handled apart', () => {
  assert.equal(
    fix('on `aa-combo-ranks` (not merged); later on `never-merged` (not merged)'),
    'on `aa-combo-ranks` (merged 2026-12-05 in abc1234); later on `never-merged` (not merged)'
  )
})
