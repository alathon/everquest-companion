// shared/quests/questFavorites.ts - FAVORITE QUESTS (owner, 2026-12-04, on the Factions tab's quest list:
// "make it so i can make a quest favorite").
//
// A FAVORITE IS THE QUESTS TAB'S PIN, not a second list: Malkil's "mark quests in some way to keep them at
// the top of the list" (2026-12-01) built the star and the stored `pins` list (per character + server, keyed
// by page id, questProgressKeys.ts); the owner's word for that mark is "favorite". So the store keeps the
// name `pins` and every screen says "favorite". Pure; relative imports only (a node test drives it).

import type { QuestProgressState } from './types'

/** The star's hover, both states (owner's ask, 2026-12-04). */
export const FAVORITE_HOVER_OFF = 'Favorite'
export const FAVORITE_HOVER_ON = 'Remove from favorites'

/** The favorite quest pages, from decoded progress (titles, as the screens read them). */
export function questFavoritePages(progress: Pick<QuestProgressState, 'pins'>): ReadonlySet<string> {
  return new Set(progress.pins)
}

/**
 * Favorites first, each half in the order it was given: a stable partition, so the list's own sort stands
 * under it (the Quests tab's "pinned quests stay on top under any sort"). The list itself when it holds no
 * favorite, so a caller's memo keeps its identity.
 */
export function favoritesFirst<T extends { page: string }>(list: readonly T[], favorites: ReadonlySet<string>): readonly T[] {
  if (favorites.size === 0 || !list.some((q) => favorites.has(q.page))) return list
  return [...list.filter((q) => favorites.has(q.page)), ...list.filter((q) => !favorites.has(q.page))]
}

/** The star's accessible name: what a click does, naming the quest. */
export function favoriteActionLabel(name: string, on: boolean): string {
  return on ? `Remove ${name} from favorites` : `Favorite ${name}`
}
