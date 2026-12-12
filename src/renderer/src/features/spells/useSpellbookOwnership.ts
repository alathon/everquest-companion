import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SpellbookSnapshot } from '@shared/outputs/spellbook'
import { OWNED_LOG_MODULE, type OwnedLogSnap } from '@shared/ownedLog'
import { spellbookOwnedKeys } from '@shared/spellbookOwnership'
import { characterEpoch, heldNow, holdFor, type Held } from '../../lib/characterEpoch'
import { useModule } from '../../lib/useModule'

interface BookResult { book: SpellbookSnapshot | null; error: boolean }

/** Requests are scoped to this mount, refresh and character; late replies cannot restore an old book. */
export function useSpellbookOwnership(): {
  owned: ReadonlySet<string> | null
  book: SpellbookSnapshot | null | undefined
  loading: boolean
  error: boolean
  refresh: () => void
} {
  const [held, setHeld] = useState<Held<BookResult> | null>(null)
  const request = useRef(0)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => {
    request.current += 1
    setHeld(null)
    setRevision((n) => n + 1)
  }, [])
  useEffect(() => {
    const epoch = characterEpoch()
    const asked = request.current
    let live = true
    void window.eq.getSpellbook().then(
      (book) => { if (live && asked === request.current) setHeld(holdFor(epoch, { book, error: false })) },
      () => { if (live && asked === request.current) setHeld(holdFor(epoch, { book: null, error: true })) }
    )
    const off = window.eq.onCharacter(refresh)
    return () => { live = false; off() }
  }, [revision, refresh])
  const result = heldNow(held)
  const book = result?.book
  const log = useModule<OwnedLogSnap>(OWNED_LOG_MODULE)
  const owned = useMemo(() => spellbookOwnedKeys(book, log), [book, log])
  return { owned, book, loading: result === undefined, error: result?.error === true, refresh }
}
