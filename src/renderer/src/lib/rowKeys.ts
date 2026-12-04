// rowKeys — React keys for a list whose rows carry no id of their own (efficiency review,
// 2026-12-03).
//
// A sliding window keyed with the row's INDEX remounts every row whenever the window moves: the
// Combat log's 150-line ring drops its oldest line on every append, so line 37 becomes line 36 and
// every key in the list changes, and the Overview's kill feed did the same on every kill. A key
// spelled from the row's own content survives the slide.
//
// Content is not unique on its own (two identical melee lines in one second, two "a gnoll pup"
// kills stamped to the same second), so each repeat takes an occurrence count. The count runs
// from the OLDEST row, so a newer row never renumbers the rows already drawn; the one shift left
// is a repeat whose older twin falls off the window.

/**
 * One key per row, in the rows' order: `base(row)`, then `base(row)#n` for its n-th repeat counted
 * from the oldest row. `newestFirst` says the list is drawn newest first (the kill feed), so the
 * count runs from its end.
 */
export function occurrenceKeys<T>(rows: readonly T[], base: (row: T) => string, newestFirst = false): string[] {
  const seen = new Map<string, number>()
  const keys = new Array<string>(rows.length)
  for (let k = 0; k < rows.length; k++) {
    const i = newestFirst ? rows.length - 1 - k : k
    const b = base(rows[i])
    const n = seen.get(b) ?? 0
    seen.set(b, n + 1)
    keys[i] = n === 0 ? b : `${b}#${String(n)}`
  }
  return keys
}
