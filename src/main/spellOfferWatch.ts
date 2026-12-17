// spellOfferWatch.ts - spell scrolls other players offer in chat, told to the main window (owner, 2026-12-16, on PR #35:
// "other people using the app ... would read it and automatically process any alerts for them"; "any channel can be read").
// An app-owned raw alert asks the engine for the live lines that open with one of the offer's two markers
// (dataServer/ownFires.ts: never listed, never sounded), so no other chat is looked at. Ids are named from the player's own
// spells_us.txt and names are kept only when the app's spell list has them: nothing a player typed goes any further. Which
// of them matter is the window's call (features/spells/SpellOfferWatcher.tsx).

import { IPC } from '../shared/ipc'
import type { AlertDef } from '../shared/types'
import type { FireMessage } from '../shared/dataServer/protocol.generated'
import { parseSpellClasses } from '../shared/spellLevels'
import { foldName } from '../shared/spellKey'
import { parseSpellOffer, SPELL_OFFER_LINE_REGEX, type OfferedSpell, type RawSpellOffer, type SpellOffer } from '../shared/spellOffers'
import { spellsByAnyName } from '../shared/spellRenames'
import { appSpellDb } from './appSpellDb'
import { DEFAULT_ALERT_PACK_ID, DEFAULT_ALERT_SOUNDS } from './data/defaultPacks'
import { setOwnFires } from './dataServer/ownFires'
import { spellsByIds } from './spellIds'
import { getMainWindow } from './windows'

const OFFER_DEF: AlertDef = {
  id: 'eqc-spell-offer-lines',
  name: 'EQ Companion spell offers',
  enabled: true,
  trigger: { type: 'raw', regex: SPELL_OFFER_LINE_REGEX },
  // Required by the def's shape; a taken fire plays nothing.
  sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffWearsOff },
  cooldownMs: 0
}

/** The spells the message names, as the app spells them, each with its classes. */
async function offeredSpells(raw: RawSpellOffer): Promise<OfferedSpell[]> {
  const names = raw.ids.length > 0 ? (await spellsByIds(raw.ids)).map((r) => r.name) : raw.names
  const known = spellsByAnyName(appSpellDb().spells)
  const found = new Map(names.flatMap((n) => {
    const spell = known.get(foldName(n))
    return spell === undefined ? [] : [[spell.name, { name: spell.name, classes: parseSpellClasses(spell.classes) }] as const]
  }))
  return [...found.values()]
}

async function tell(raw: RawSpellOffer, ts: number): Promise<void> {
  const spells = await offeredSpells(raw)
  const w = getMainWindow()
  if (spells.length === 0 || !w || w.isDestroyed()) return
  const offer: SpellOffer = { who: raw.who, channel: raw.channel, ts, spells }
  w.webContents.send(IPC.onSpellOffer, offer)
}

function takeOfferFire(fire: FireMessage): boolean {
  if (fire.rule !== OFFER_DEF.name) return false
  const raw = parseSpellOffer(fire.message)
  if (raw !== null) void tell(raw, fire.at)
  return true
}

export function registerSpellOfferWatch(): void {
  setOwnFires('spellOffers', [OFFER_DEF], takeOfferFire)
}
