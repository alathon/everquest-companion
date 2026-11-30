// spanOps.ts — set arithmetic over ascending, disjoint half-open time spans, for `progressionStats`.
//
// Every list handed in here is ascending and disjoint by construction: the zone segments (one visit
// ends where the next begins), the idle spans (cut from one sorted walk) and the offline spans (one
// logout per row). So each operation is a single two-pointer merge, linear in the two lengths,
// where the first spelling crossed every span with every segment (quick review 2026-11-12: it bit
// on the `All` and `Zone` slices of a long history). tests/spanOps.test.mts keeps that first
// spelling as the oracle and checks these against it on random inputs.

export interface Span {
  start: number
  end: number
}

/** `spans` ∩ `segs`, in order. Only the segments' `start`/`end` are read. */
export function intersectSpans(spans: readonly Span[], segs: readonly Span[]): Span[] {
  const out: Span[] = []
  let i = 0
  let j = 0
  while (i < spans.length && j < segs.length) {
    const s = spans[i]
    const g = segs[j]
    const start = Math.max(s.start, g.start)
    const end = Math.min(s.end, g.end)
    if (end > start) out.push({ start, end })
    // The one that ends first can meet nothing further on.
    if (s.end < g.end) i++
    else j++
  }
  return out
}

/** `spans` minus `cuts`, in order; a cut through the middle of a span splits it. */
export function subtractSpans(spans: readonly Span[], cuts: readonly Span[]): Span[] {
  if (cuts.length === 0) return [...spans]
  const out: Span[] = []
  let j = 0
  for (const s of spans) {
    // A cut that ends at or before this span starts ends before every later span starts too.
    while (j < cuts.length && cuts[j].end <= s.start) j++
    let start = s.start
    for (let k = j; k < cuts.length && cuts[k].start < s.end; k++) {
      const c = cuts[k]
      if (c.end <= start) continue
      if (c.start > start) out.push({ start, end: c.start })
      start = c.end
    }
    if (start < s.end) out.push({ start, end: s.end })
  }
  return out
}

/**
 * How much of `spans` falls inside each window asked, for windows asked in ascending, disjoint
 * order (the zone segments): the cursor only moves forward, so a whole pass over the segments is
 * one walk of `spans`. A span that runs past a window stays under the cursor for the next one.
 */
export function overlapCursor(spans: readonly Span[]): (start: number, end: number) => number {
  let p = 0
  return (start, end) => {
    while (p < spans.length && spans[p].end <= start) p++
    let total = 0
    for (let k = p; k < spans.length && spans[k].start < end; k++) {
      const overlap = Math.min(spans[k].end, end) - Math.max(spans[k].start, start)
      if (overlap > 0) total += overlap
    }
    return total
  }
}
