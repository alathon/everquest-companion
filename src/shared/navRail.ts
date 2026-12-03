// shared/navRail.ts - how a left menu row is named when its tab is in beta (owner, 2026-12-02: "mark
// quests and the new collections tabs with the (beta) next to them on the side panel"). Zero-import,
// like shared/navMenu.ts, so the rules are node-tested; NavDrawer.tsx draws them. Which tabs are in
// beta is `BETA_VIEWS` in appViews.ts.

/** The word the beta mark says, in brackets beside the tab's name. */
export const BETA_WORD = 'beta'

/** A row's accessible name: "Quests, beta". */
export function navRowName(label: string, beta: boolean): string {
  return beta ? `${label}, ${BETA_WORD}` : label
}

/** A row's name as one line of text: "Quests (beta)". */
export function navRowTip(label: string, beta: boolean): string {
  return beta ? `${label} (${BETA_WORD})` : label
}
