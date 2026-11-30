// shared/spanOps.ts — the two-pointer span merges `progressionStats` folds idle and offline time
// with (quick review 2026-11-12). The spelling they replaced crossed every span with every segment;
// it is kept below, word for word, as the oracle, and each merge must give its exact answer on
// random ascending, disjoint inputs (touching spans, holes, empty lists and all).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intersectSpans, overlapCursor, subtractSpans, type Span } from '../src/shared/spanOps'

function oldIntersect(spans: readonly Span[], segs: readonly Span[]): Span[] {
  const out: Span[] = []
  for (const s of spans) {
    for (const g of segs) {
      const start = Math.max(s.start, g.start)
      const end = Math.min(s.end, g.end)
      if (end > start) out.push({ start, end })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

function oldSubtract(spans: readonly Span[], cuts: readonly Span[]): Span[] {
  if (cuts.length === 0) return [...spans]
  const out: Span[] = []
  for (const s of spans) {
    let start = s.start
    for (const c of cuts) {
      if (c.end <= start || c.start >= s.end) continue
      if (c.start > start) out.push({ start, end: c.start })
      start = c.end
    }
    if (start < s.end) out.push({ start, end: s.end })
  }
  return out
}

function oldOverlapMs(spans: readonly Span[], start: number, end: number): number {
  let total = 0
  for (const s of spans) {
    const overlap = Math.min(s.end, end) - Math.max(s.start, start)
    if (overlap > 0) total += overlap
  }
  return total
}

/** A seeded generator, so a failure names a case that can be run again. */
function rng(seed: number): () => number {
  let x = seed >>> 0 || 1
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}

/** Ascending, disjoint, non-empty spans over [0, ~n*20); a gap of 0 makes two spans touch. */
function spans(r: () => number, n: number, maxGap: number): Span[] {
  const out: Span[] = []
  let t = Math.floor(r() * maxGap)
  for (let i = 0; i < n; i++) {
    const len = 1 + Math.floor(r() * 15)
    out.push({ start: t, end: t + len })
    t += len + (r() < 0.25 ? 0 : Math.floor(r() * maxGap))
  }
  return out
}

const CASES = 2000

test('intersectSpans equals the crossed-loop spelling on random ascending disjoint inputs', () => {
  const r = rng(11)
  for (let c = 0; c < CASES; c++) {
    const a = spans(r, Math.floor(r() * 30), 1 + Math.floor(r() * 25))
    // Segments as the zone walk makes them: contiguous unfiltered (gap 0 only), holed under a filter.
    const b = spans(r, Math.floor(r() * 30), c % 2 === 0 ? 1 : 1 + Math.floor(r() * 25))
    assert.deepEqual(intersectSpans(a, b), oldIntersect(a, b), `case ${c}`)
    assert.deepEqual(intersectSpans(b, a), oldIntersect(b, a), `case ${c}, swapped`)
  }
})

test('subtractSpans equals the crossed-loop spelling on random ascending disjoint inputs', () => {
  const r = rng(23)
  for (let c = 0; c < CASES; c++) {
    const a = spans(r, Math.floor(r() * 30), 1 + Math.floor(r() * 25))
    const b = spans(r, Math.floor(r() * 30), 1 + Math.floor(r() * 25))
    assert.deepEqual(subtractSpans(a, b), oldSubtract(a, b), `case ${c}`)
    assert.deepEqual(subtractSpans(b, a), oldSubtract(b, a), `case ${c}, swapped`)
  }
})

test('overlapCursor over ascending windows equals the plain Σ per window', () => {
  const r = rng(37)
  for (let c = 0; c < CASES; c++) {
    const a = spans(r, Math.floor(r() * 30), 1 + Math.floor(r() * 25))
    const windows = spans(r, Math.floor(r() * 30), c % 2 === 0 ? 1 : 1 + Math.floor(r() * 25))
    const at = overlapCursor(a)
    assert.deepEqual(
      windows.map((w) => at(w.start, w.end)),
      windows.map((w) => oldOverlapMs(a, w.start, w.end)),
      `case ${c}`
    )
  }
})

test('the edges: empty lists, a cut covering everything, a span through several segments', () => {
  assert.deepEqual(intersectSpans([], [{ start: 0, end: 5 }]), [])
  assert.deepEqual(subtractSpans([{ start: 0, end: 5 }], []), [{ start: 0, end: 5 }])
  assert.deepEqual(subtractSpans([{ start: 2, end: 5 }], [{ start: 0, end: 9 }]), [])
  assert.deepEqual(subtractSpans([{ start: 0, end: 10 }], [{ start: 2, end: 3 }, { start: 5, end: 6 }]), [
    { start: 0, end: 2 },
    { start: 3, end: 5 },
    { start: 6, end: 10 }
  ])
  const segs = [{ start: 0, end: 4 }, { start: 4, end: 6 }, { start: 8, end: 12 }]
  assert.deepEqual(intersectSpans([{ start: 3, end: 10 }], segs), [
    { start: 3, end: 4 },
    { start: 4, end: 6 },
    { start: 8, end: 10 }
  ])
  const at = overlapCursor([{ start: 3, end: 10 }])
  assert.deepEqual(segs.map((s) => at(s.start, s.end)), [1, 2, 2])
})
