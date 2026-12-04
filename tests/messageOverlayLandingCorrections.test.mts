// ============================================================================
// messageOverlayLandingCorrections.test.mts — the bucketed self test gives the SAME corrections.
// ============================================================================
//
// Efficiency review 2026-12-03 #1: `deriveLandingCorrections` walked every DB spell and re-derived
// its cast-on-other suffix for every landing message (2.9-3.4 s at every boot over the owner's
// learned overlay). It now buckets the tails by last word once per call and tests the verdict
// before the suffix. The reference below is the old loop, kept verbatim in meaning, and every case
// must give the identical map, entry for entry and in the same order.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { castOnOtherSuffix, loadSpellDb } from '../src/main/data/spellDb'
import { BASELINE_SOURCE, MessageOverlayMiner, type OverlaySourceCounts } from '../src/main/data/messageOverlay'
import type { MessageOverlay, SpellEntry } from '../src/shared/types'

const baseline = JSON.parse(
  readFileSync(new URL('../src/main/data/messageOverlay.baseline.json', import.meta.url), 'utf8')
) as MessageOverlay

type Corrections = Map<string, { spell: string; contradicts?: string }>

/** The pre-2026-12-03 derivation: every spell's suffix, for every landing message. */
function referenceCorrections(miner: MessageOverlayMiner, spellsByKey: Map<string, SpellEntry>): Corrections {
  const looksCastOnOther = (text: string): boolean => {
    for (const s of spellsByKey.values()) {
      if (!s.msgCastOnOther) continue
      const suf = castOnOtherSuffix(s.msgCastOnOther)
      if (!suf) continue
      const tail = (suf.startsWith("'s") ? '' : ' ') + suf
      if (text.endsWith(tail) && text.length > tail.length) return true
    }
    return false
  }
  const out: Corrections = new Map()
  for (const m of miner.build().messages) {
    if (m.role !== 'landing') continue
    if (looksCastOnOther(m.text)) continue
    if (m.verdict === 'verified') out.set(m.text, { spell: m.spells[0].spell })
    else if (m.verdict === 'contradicts-wiki' && m.wikiConflict) {
      out.set(m.text, { spell: m.spells[0].spell, contradicts: m.wikiConflict.spell })
    }
  }
  return out
}

function minerOver(spellsByKey: Map<string, SpellEntry>, extra?: OverlaySourceCounts): MessageOverlayMiner {
  const miner = new MessageOverlayMiner(spellsByKey)
  miner.merge(baseline, BASELINE_SOURCE)
  if (extra) miner.merge(extra, extra.key)
  return miner
}

test('landing corrections: the committed baseline gives the same map as the old loop', () => {
  const db = loadSpellDb()
  const miner = minerOver(db.byKey)
  const got = miner.deriveLandingCorrections()
  assert.ok(got.size > 0, 'the baseline earns corrections')
  assert.deepEqual([...got], [...referenceCorrections(miner, db.byKey)])
})

test('landing corrections: lines that end in a cast-on-other tail are still left out', () => {
  const db = loadSpellDb()
  // Every DB cast-on-other form, landed on a mob and seen twice for one spell: each one is
  // VERIFIED, and the self test must drop every one, possessive tails and one-word tails included.
  const messages: OverlaySourceCounts['messages'] = []
  const ownSpell = [...db.byKey.values()].find((s) => !s.msgCastOnOther && s.spellType !== 'Detrimental')
  assert.ok(ownSpell)
  let possessive = 0
  for (const s of db.byKey.values()) {
    const suf = s.msgCastOnOther ? castOnOtherSuffix(s.msgCastOnOther) : null
    if (!suf) continue
    if (suf.startsWith("'s")) possessive++
    const text = suf.startsWith("'s") ? `A gnoll pup${suf}` : `A gnoll pup ${suf}`
    messages.push({ text, role: 'landing', spells: [{ spell: ownSpell.name, count: 3 }] })
  }
  assert.ok(possessive > 0, 'the DB still has possessive tails to exercise')
  // …and lines that are only the tail, or self-shaped, which must still earn a correction.
  messages.push({ text: 'Your skin tingles oddly.', role: 'landing', spells: [{ spell: ownSpell.name, count: 3 }] })
  messages.push({ text: 'looks tranquil.', role: 'landing', spells: [{ spell: ownSpell.name, count: 3 }] })
  const miner = minerOver(db.byKey, { key: 'test_char', messages })
  const got = miner.deriveLandingCorrections()
  const want = referenceCorrections(miner, db.byKey)
  assert.deepEqual([...got], [...want])
  assert.ok(got.has('Your skin tingles oddly.'))
  assert.ok(!messages.slice(0, -2).some((m) => got.has(m.text)), 'no cast-on-other line became a correction')
})

test('landing corrections: a miner built without a DB still emits from verdicts alone', () => {
  const miner = new MessageOverlayMiner()
  miner.merge(baseline, BASELINE_SOURCE)
  assert.deepEqual([...miner.deriveLandingCorrections()], [...referenceCorrections(miner, new Map())])
})
