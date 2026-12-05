// pets/usePetSockets.ts: what sits in the pet's item sockets, kept per character
// (`eq.pets.sockets.<server>.<name>`): a bag readout replaces the record, a note by hand replaces
// one socket. The derivations are shared/pets/petSockets.ts.

import { useCallback, useMemo } from 'react'
import type { CharacterSnap } from '@shared/types'
import { forgetSocket, noteSocket, recordOfReadout, sanitizePetSockets, type BagReadout, type PetSocketRecord, type SocketRef } from '@shared/pets/petSockets'
import { useRawPref } from '../combat/useCombatPrefs'

export interface PetSocketsApi {
  record: PetSocketRecord | null
  /** keep a bag readout (`at`: the export's time), in place of the whole record */
  keepReadout: (r: BagReadout, at: number) => void
  /** note one socket by hand (`gem` null: empty) */
  note: (ref: SocketRef, gem: string | null) => void
  /** forget one socket: it reads unknown again */
  forget: (ref: SocketRef) => void
}

const socketsKey = (c: CharacterSnap['character'] | undefined): string => (c ? `eq.pets.sockets.${c.server}.${c.name}` : 'eq.pets.sockets.none')

function parse(raw: string | null): PetSocketRecord | null {
  if (raw === null) return null
  try {
    return sanitizePetSockets(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function usePetSockets(who: CharacterSnap | null): PetSocketsApi {
  const [raw, setRaw] = useRawPref(socketsKey(who?.character))
  const record = useMemo(() => parse(raw), [raw])
  const save = useCallback((r: PetSocketRecord | null) => setRaw(r === null ? null : JSON.stringify(r)), [setRaw])
  const keepReadout = useCallback((r: BagReadout, at: number) => save(recordOfReadout(r, at)), [save])
  const note = useCallback((ref: SocketRef, gem: string | null) => save(noteSocket(record, ref, gem, Date.now())), [save, record])
  const forget = useCallback((ref: SocketRef) => save(forgetSocket(record, ref)), [save, record])
  return useMemo(() => ({ record, keepReadout, note, forget }), [record, keepReadout, note, forget])
}
