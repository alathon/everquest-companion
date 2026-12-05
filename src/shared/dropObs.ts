// shared/dropObs.ts — what the Settings card "Send loot to the wiki's drop database" is told
// (main/dropObs/service.ts answers; docs/community/requirements/drop-db-submit.md).

/** How loot goes to the wiki: never, by itself as the player plays, or only when they press Send. */
export type DropObsMode = 'off' | 'background' | 'manual'

export const DROP_OBS_MODES: readonly DropObsMode[] = ['off', 'background', 'manual']

export interface DropObsStatus {
  /** The player's choice. Nothing is sent while it is off. */
  mode: DropObsMode
  /** A Send press is still working through what was waiting (manual mode only). */
  sendingNow: boolean
  /** The Bot password's user name (`Name@Label`), '' when none is saved. */
  username: string
  hasPassword: boolean
  /** False when this machine cannot encrypt a saved password; saving is refused then. */
  encryptionAvailable: boolean
  /** Reports (loot and kills) the wiki has not been sent yet; null when the log cannot be read right now. */
  ready: number | null
  /** How many of `ready` are kills (the rest is loot); null with `ready`. */
  readyKills: number | null
  /** Events in the batch waiting for a definite answer. */
  inFlight: number
  delivered: number
  /** How many of `delivered` are kills. */
  deliveredKills: number
  /** Events the wiki refused or found in conflict, kept here for review. */
  kept: number
  lastError: string | null
  /** Why sending is stopped until the player fixes it; null when it is not. */
  stopped: string | null
  /** Epoch ms of the next try after a failure; 0 when none is waiting. */
  nextAttemptAt: number
  lastSuccessAt: number
  /** How long what is left takes at the drain's pace, in ms from now: a wait for a retry, then a
   *  batch every 30 s (wider when the wiki announces fewer than 120 an hour), within the wiki's
   *  hourly allowance (main/dropObs/drain.ts `sendMsLeft`). 0 when nothing is left; null with `ready`. */
  msLeft: number | null
  /** The wiki account the saved sign-in last worked for; '' until one has. */
  signedInAs: string
  /** The newest reports the wiki did not take (at most KEPT_SHOWN), newest first, with its code. */
  keptItems: DropObsKeptItem[]
}

export interface DropObsKeptItem {
  /** '' for a kill. */
  item: string
  npc: string
  /** A kill report; absent for loot. */
  kill?: true
  /** UTC ISO time the loot was taken or the kill made. */
  observedAt: string
  /** `conflict`, or the wiki's rejection code. */
  code: string
}

/** How many refused reports the card lists. */
export const KEPT_SHOWN = 50

export interface DropObsReply {
  ok: boolean
  message: string
  status: DropObsStatus
}

export const BOT_PASSWORDS_URL = 'https://eqlwiki.com/Special:BotPasswords'
export const DROP_DATABASE_URL = 'https://eqlwiki.com/Special:DropDatabase'
