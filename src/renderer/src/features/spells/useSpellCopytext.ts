import { useCallback, useEffect, useRef, useState } from 'react'
import type { SpellCopytextFilters, SpellCopytextResult } from '@shared/spellCopytext'

/** A filter or character change invalidates both the visible list and its clipboard payload. */
export function useSpellCopytext(filters: SpellCopytextFilters | null): {
  result: SpellCopytextResult | null
  refresh: () => void
} {
  const [answer, setAnswer] = useState<{ filters: SpellCopytextFilters; result: SpellCopytextResult } | null>(null)
  const sequence = useRef(0)
  const invalidate = useCallback(() => { ++sequence.current }, [])
  const refresh = useCallback(() => {
    const request = ++sequence.current
    setAnswer(null)
    if (filters === null) return
    void window.eq.spellCopytext(filters).then(
      (result) => {
        if (sequence.current === request) setAnswer({ filters, result })
      },
      () => {
        if (sequence.current === request) {
          setAnswer({ filters, result: { status: 'error', message: 'Could not read the inventory.', rows: [], copyText: '', loadedAt: null } })
        }
      }
    )
  }, [filters])
  useEffect(() => {
    refresh()
    const offInventory = window.eq.onInventoryReload(refresh)
    const offCharacter = window.eq.onCharacter(refresh)
    return () => {
      invalidate()
      offInventory()
      offCharacter()
    }
  }, [refresh, invalidate])
  return { result: answer?.filters === filters ? answer.result : null, refresh }
}
