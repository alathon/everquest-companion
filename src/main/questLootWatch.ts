// questLootWatch.ts — the merchant lines the quest item warning needs (plan D31: "some sort of loot
// warning (drops, pickup, vendor offered to buy) so the user doesn't accidently sell somethihng they
// need"). An app-owned raw alert asks the engine for every offer and sale line (dataServer/ownFires.ts:
// never listed, never sounded, live lines only), parsed by shared/quests/questLootLines.ts. An offer is
// told to the main window at once; a sale is booked in this launch's ledger, per character, and the
// whole list is pushed, so the Quests evidence takes it off the held count. No engine change: the
// engine already reads both lines for the Gaps tab, this only listens.

import { ipcMain } from 'electron'
import { IPC } from '../shared/ipc'
import type { AlertDef } from '../shared/types'
import type { FireMessage } from '../shared/dataServer/protocol.generated'
import { EMPTY_MERCHANT_STATE, foldMerchantLine, parseMerchantLine, QUEST_MERCHANT_LINE_REGEX, type MerchantState } from '../shared/quests/questLootLines'
import { DEFAULT_ALERT_PACK_ID, DEFAULT_ALERT_SOUNDS } from './data/defaultPacks'
import { setOwnFires } from './dataServer/ownFires'
import { activeCharId } from './session'
import { getMainWindow } from './windows'

const MERCHANT_DEF: AlertDef = {
  id: 'eqc-quest-merchant-lines',
  name: 'EQ Companion merchant lines (quest item warning)',
  enabled: true,
  trigger: { type: 'raw', regex: QUEST_MERCHANT_LINE_REGEX },
  // Required by the def's shape; a taken fire plays nothing.
  sound: { packId: DEFAULT_ALERT_PACK_ID, soundId: DEFAULT_ALERT_SOUNDS.buffWearsOff },
  cooldownMs: 0
}

/** Each character's offers and sales this launch. */
const states = new Map<string, MerchantState>()

function send(channel: string, payload: unknown): void {
  const w = getMainWindow()
  if (w && !w.isDestroyed()) w.webContents.send(channel, payload)
}

function takeMerchantFire(fire: FireMessage): boolean {
  if (fire.rule !== MERCHANT_DEF.name) return false
  const line = parseMerchantLine(fire.message)
  if (line === null) return true
  const who = activeCharId()
  const next = foldMerchantLine(states.get(who) ?? EMPTY_MERCHANT_STATE, line, fire.at)
  states.set(who, next.state)
  if (line.kind === 'offer') send(IPC.onQuestOffer, { item: line.item, merchant: line.merchant, ts: fire.at })
  if (next.sale !== undefined) send(IPC.onQuestSales, next.state.sales)
  return true
}

export function registerQuestLootWatchIpc(): void {
  setOwnFires('questLoot', [MERCHANT_DEF], takeMerchantFire)
  ipcMain.handle(IPC.questSalesGet, () => (states.get(activeCharId()) ?? EMPTY_MERCHANT_STATE).sales)
}
