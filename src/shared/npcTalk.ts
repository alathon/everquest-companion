// shared/npcTalk.ts — THE `npcTalk` MODULE'S SHAPE (owner, 2026-12-06, asked whether quest talk steps
// should tick from the NPC's reply line, Malkil's `Vira says, 'I will construct a replica of the broom of
// Trilon for you'`: "Yes"). The engine folds it (`npc_talk.rs`): each NPC line that answered the player's
// own say within 3 s, one row per NPC, say and reply, newest last, the newest NPC_TALK_CAP; never a known
// player and never a faction's stock reply. The Quests tab ticks talks from it (`quests/questTalk.ts`).
// Pure, relative imports.

export const NPC_TALK_MODULE = 'npcTalk'

/** `npc_talk.rs NPC_TALK_CAP`: how many exchanges are kept. The oldest falls off. */
export const NPC_TALK_CAP = 2_000

/** One NPC line that answered the player. `key` is the engine's `mob_key` of the NPC. */
export interface NpcTalkRow {
  key: string
  /** the NPC as the log spells it */
  npc: string
  /** the player's say it answered */
  said: string
  /** what the NPC said */
  text: string
  ts: number
  /** the zone the log last stated, when it had stated one */
  zone?: string
}

/** The `npcTalk` module's published state, oldest exchange first. */
export type NpcTalkSnap = NpcTalkRow[]
