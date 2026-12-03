// alertQuestItemSeed.ts - the quest item warning (plan D31, owner 2026-12-02: "some sort of loot
// warning (drops, pickup, vendor offered to buy) so the user doesn't accidently sell somethihng they
// need"; "(fro tracked quests only)"): three ordinary seeded alerts on the 'questItemKeep',
// 'questItemOffer' and 'questItemLost' app signals, so each has its own on/off, sound, banner and
// history in the Alerts tab. All three on: the loot note quiet (soft, low volume, green), the
// merchant's offer loud (always plays, red), the loss after the fact (orange). Seeded once, in its
// own file, for alertBazaarSeed.ts's reasons. The decision and the words: shared/quests/questLootWarn.ts.

import { DEFAULT_ALERT_PACK_ID, DEFAULT_ALERT_SOUNDS } from './data/defaultPacks'
import { seedAlertsWith } from './alertSeeds'
import type { CachedStore } from './storeCache'
import type { StoreShape } from './storeShape'
import { QUEST_ITEM_KEEP_BANNER, QUEST_ITEM_LOST_BANNER, QUEST_ITEM_OFFER_BANNER } from '../shared/quests/questLootWarn'
import type { AlertDef } from '../shared/types'

export const QUEST_ITEM_ALERT_IDS = ['quest-item-keep', 'quest-item-offer', 'quest-item-lost'] as const

const NOTE = 'Seeded default - items the Quests tab plan still needs (tracked quests only).'

const QUEST_ITEM_ALERTS: AlertDef[] = [
  {
    id: 'quest-item-keep',
    name: 'Quest item looted (keep it)',
    enabled: true,
    trigger: { type: 'app', signal: 'questItemKeep' },
    sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffFade },
    volume: 0.35,
    bannerText: QUEST_ITEM_KEEP_BANNER,
    bannerColor: 'green',
    // Two needed items in one corpse are two notes.
    cooldownMs: 0,
    note: `${NOTE} A quiet note when you loot one.`
  },
  {
    id: 'quest-item-offer',
    name: 'Quest item offered to a merchant',
    enabled: true,
    trigger: { type: 'app', signal: 'questItemOffer' },
    sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.charmBreak },
    alwaysPlay: true,
    bannerText: QUEST_ITEM_OFFER_BANNER,
    bannerColor: 'red',
    cooldownMs: 0,
    note: `${NOTE} Fires when a merchant names a price for one, before you sell it.`
  },
  {
    id: 'quest-item-lost',
    name: 'Quest item sold or destroyed',
    enabled: true,
    trigger: { type: 'app', signal: 'questItemLost' },
    sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffWearsOff },
    bannerText: QUEST_ITEM_LOST_BANNER,
    bannerColor: 'orange',
    cooldownMs: 0,
    note: `${NOTE} Fires after you sell or destroy one you still need.`
  }
]

/** The list with the quest item alerts added, each one the list lacks. `seed` as in alertRespawnSeed.ts. */
export function withQuestItemAlerts(alerts: AlertDef[], storedPrefs: unknown, seed: typeof seedAlertsWith = seedAlertsWith): AlertDef[] {
  const missing = QUEST_ITEM_ALERTS.filter((d) => !alerts.some((a) => a.id === d.id))
  return missing.length === 0 ? alerts : [...alerts, ...seed(missing, storedPrefs)]
}

/** The stored list with the quest item alerts added the first time only. */
export function seedQuestItemAlertsOnce(
  alerts: AlertDef[],
  store: Pick<CachedStore<StoreShape>, 'get' | 'set'>,
  seed: typeof seedAlertsWith = seedAlertsWith
): AlertDef[] {
  if (store.get('alertQuestItemSeed') === true) return alerts
  const next = withQuestItemAlerts(alerts, store.get('soundPacks'), seed)
  if (next !== alerts) store.set('alerts', next)
  store.set('alertQuestItemSeed', true)
  return next
}
