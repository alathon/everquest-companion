// pets/usePetSockets.ts: what sits in the pet's item sockets, kept per character
// (`eq.pets.sockets.<server>.<name>`): a bag readout replaces the record, a note by hand replaces
// one socket. The derivations are shared/pets/petSockets.ts.

import { useCallback, useEffect, useMemo } from 'react'
import type { CharacterSnap } from '@shared/types'
import type { PetGearRead } from '@shared/characterTypes'
import type { CarryRow } from '@shared/carryAll'
import { autoReadoutDue, bagReadout, forgetSocket, noteSocket, recordOfReadout, sanitizePetSockets, type BagReadout, type PetSocketRecord, type SocketRef } from '@shared/pets/petSockets'
import { useRawPref } from '../combat/useCombatPrefs'

export interface PetSocketsApi {
  record: PetSocketRecord | null
  /** keep a bag readout (`at`: the export's time), in place of the whole record; `auto`: read without a click */
  keepReadout: (r: BagReadout, at: number, auto?: boolean) => void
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
  const keepReadout = useCallback((r: BagReadout, at: number, auto = false) => save(recordOfReadout(r, at, auto)), [save])
  const note = useCallback((ref: SocketRef, gem: string | null) => save(noteSocket(record, ref, gem, Date.now())), [save, record])
  const forget = useCallback((ref: SocketRef) => save(forgetSocket(record, ref)), [save, record])
  return useMemo(() => ({ record, keepReadout, note, forget }), [record, keepReadout, note, forget])
}

/**
 * The bag readout done by itself (owner, 2026-12-06): when the newest export is the guided trick
 * beyond doubt (petSockets `autoReadoutDue`), it is kept without a click on "Read the bag". `rows`
 * are the export's own rows, the pet's copies still in them.
 */
export function useAutoReadout(api: PetSocketsApi, check: PetGearRead | null, rows: readonly CarryRow[] | undefined, exportAt: number | null): void {
  const r = useMemo(() => (check !== null && rows !== undefined && exportAt !== null ? bagReadout(check, rows, exportAt) : null), [check, rows, exportAt])
  const { record, keepReadout } = api
  useEffect(() => {
    if (r !== null && exportAt !== null && autoReadoutDue(record, r, exportAt)) keepReadout(r, exportAt, true)
  }, [r, exportAt, record, keepReadout])
}
