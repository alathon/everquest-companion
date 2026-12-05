// useLootFilters.ts - the saved /advl Sell names for the Plan page (PR #21).
//
// No flicker, no polling (owner, 2026-12-04): one ask when the Plan page is shown and one when
// the character changes; no focus listener, no timer, no "checking" state. The last answer is kept
// for the session, so the box is back at once when the page is shown again, and an answer whose
// key is unchanged (the same file stamp) sets nothing. A failed ask keeps what was shown.

import { useCallback, useEffect, useRef, useState } from 'react'
import { lootFilterResultKey, type LootFilterResult } from '../../../../shared/lootFilters'

let last: LootFilterResult | null = null

/** For tests: forget the session's last answer. */
export function resetLootFiltersMemo(): void {
  last = null
}

export function useLootFilters(): { result: LootFilterResult | null; refresh: () => void } {
  const [result, setResult] = useState<LootFilterResult | null>(last)
  const generation = useRef(0)
  const refresh = useCallback(() => {
    const request = ++generation.current
    window.eq.lootFilters().then(
      (next) => {
        if (request !== generation.current) return
        if (last !== null && lootFilterResultKey(last) === lootFilterResultKey(next)) return
        last = next
        setResult(next)
      },
      () => undefined
    )
  }, [])
  useEffect(() => {
    const current = generation
    const off = window.eq.onCharacter((c) => {
      // Another character: drop the old answer (the box hides) before asking again. The same
      // character rebuilt (the push also comes then) keeps the box as it is.
      const who = c === null ? undefined : `${c.name}@${c.server}`
      if (last !== null && last.character !== who) {
        last = null
        setResult(null)
      }
      refresh()
    })
    refresh()
    return () => {
      current.current++
      off()
    }
  }, [refresh])
  return { result, refresh }
}
