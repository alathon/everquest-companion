// questPageLink - the one door INTO the Quests tab, for a tab that names a quest page (plan
// 2026-12-01-quests F1.5: the Factions tab's quest rows, the item card's quest lines).
//
// A context, by `lib/factionLink.tsx`'s argument: the opener lives in `appRouting.ts`
// (`openQuestPage`) and the names that want it sit several components deep. Published once by App
// (`lib/appLinks.tsx`); where no app published one the hook answers null and the name stays as it was.

import { createContext, useContext, type JSX, type ReactNode } from 'react'

/** Opens the Quests tab on one quest, by its wiki page title (`QuestEntry.page`). */
export type OpenQuestPage = (page: string) => void

const QuestPageLinkContext = createContext<OpenQuestPage | null>(null)

/** Publish the app's opener to every quest link below it. The value is the router's memoized one. */
export function QuestPageLinkProvider({ open, children }: { open: OpenQuestPage; children: ReactNode }): JSX.Element {
  return <QuestPageLinkContext.Provider value={open}>{children}</QuestPageLinkContext.Provider>
}

/** The app's opener, or null where no app published one: the caller then keeps its own link. */
export function useQuestPageLink(): OpenQuestPage | null {
  return useContext(QuestPageLinkContext)
}
