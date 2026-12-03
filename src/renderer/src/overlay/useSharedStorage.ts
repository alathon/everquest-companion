// overlay/useSharedStorage.ts — a value the main window keeps in the storage every window of the app's
// origin shares, read in an overlay window and kept current by the browser's `storage` event (the
// quest overlay's rows, the quest item lines in the Event log). `parse` and `fallback` must be stable
// (module-level), or the effect re-subscribes on every render.

import { useEffect, useState } from 'react'

function readStored<T>(key: string, parse: (raw: string | null) => T, fallback: T): T {
  try {
    return parse(localStorage.getItem(key))
  } catch {
    return fallback
  }
}

export function useSharedStorage<T>(key: string, parse: (raw: string | null) => T, fallback: T): T {
  const [value, setValue] = useState(() => readStored(key, parse, fallback))
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === key || e.key === null) setValue(readStored(key, parse, fallback))
    }
    window.addEventListener('storage', onStorage)
    // Read again now the listener is on: a write that landed between the first render and this
    // effect fired its event at nobody, and a payload that then never changes would stay unseen.
    setValue(readStored(key, parse, fallback))
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [key, parse, fallback])
  return value
}
