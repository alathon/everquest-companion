// shared/quests/questEpicsBanner.ts — the words of the banner at the top of the Quests tab's list (owner,
// 2026-12-05: "on the quests page, can we somehow "advertise" the epics with a message up top larger saying
// "get ready for kunark epics, reminder that no new items or quests have been validated!""). PURE.
//
// It follows the app's one era rule for Kunark (eraScope.ts `expansionInPlay('kunark')`: the release date,
// `KUNARK_LAUNCH`, or the player's own Preferences > Expansions tick), the rule that also lists the epics
// (questEra.ts: the `Epics` banner token maps to Kunark). Before Kunark is in play it says get ready; once it
// is, the reminder stays: the Kunark quests and items come from wiki pages nobody has checked in game yet.
// Each phase has its own remembered dismiss, so closing the "get ready" banner does not hide the reminder
// that follows it at launch.

export type QuestEpicsBannerPhase = 'before' | 'after'

export interface QuestEpicsBanner {
  phase: QuestEpicsBannerPhase
  title: string
  text: string
  /** the remembered dismiss (localStorage, `useBoolPref`): true while shown */
  key: string
}

/** The button that lists the epics (the list's own "Epic quests" chip). */
export const QUEST_EPICS_BANNER_SHOW = 'Show epic quests'

/** The banner for the era: before Kunark is in play, and from then on. */
export function questEpicsBanner(kunarkInPlay: boolean): QuestEpicsBanner {
  return kunarkInPlay
    ? { phase: 'after', title: 'Kunark epics are here!', text: 'Reminder: Kunark items and quests have not been validated yet.', key: 'eq.quests.epicsBanner.after' }
    : { phase: 'before', title: 'Get ready for Kunark epics!', text: 'Reminder: no new items or quests have been validated yet.', key: 'eq.quests.epicsBanner.before' }
}
