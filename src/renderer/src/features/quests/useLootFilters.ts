import { useCallback, useEffect, useRef, useState } from 'react'
import type { LootFilterResult } from '@shared/lootFilters'

export type LootFilterState = LootFilterResult | { status: 'loading' }

/** Read on arrival, explicit refresh, focus and character changes; older replies never win. */
export function useLootFilters(): { state: LootFilterState; refresh: () => void } {
  const [state, setState] = useState<LootFilterState>({ status: 'loading' })
  const generation = useRef(0)
  const refresh = useCallback(() => {
    const request = ++generation.current
    setState({ status: 'loading' })
    void window.eq.lootFilters().then(
      (result) => { if (request === generation.current) setState(result) },
      () => { if (request === generation.current) setState({ status: 'unavailable', reason: 'unreadable' }) }
    )
  }, [])
  useEffect(() => {
    const currentGeneration = generation
    const off = window.eq.onCharacter(refresh)
    window.addEventListener('focus', refresh)
    refresh()
    return () => {
      currentGeneration.current++
      off()
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  return { state, refresh }
}
