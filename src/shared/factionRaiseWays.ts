// shared/factionRaiseWays.ts — the WAYS TO RAISE a faction an opened Factions row offers, and the switch over
// them (owner, 2026-12-04: "B with a BOTH or ALL option (if we end up with a 3rd way to raise factions in the
// future? perhaps purchasable things in the shop?)").
//
// A LIST, NOT A PAIR: each way is one entry of `RAISE_WAYS`, in the order the switch and the All view draw
// them. A third way (shop items) is one more entry here and one more section in FactionRaisePanel.tsx's table
// of sections; the switch, the All view and the remembered choice need no change. "All" is always first and
// is the default: every way, each as its own section.
//
// THE CHOICE IS ONE FOR THE TAB, not one per row: pick Kills once and every row opened after shows kills
// (the approved mockup's option B), remembered across visits under `RAISE_VIEW_KEY`.

/** Every way to raise a faction the tab knows, in the order it draws them. */
export const RAISE_WAYS = ['quests', 'kills'] as const
export type RaiseWay = (typeof RAISE_WAYS)[number]

/** What the switch shows: every way at once, or one. */
export type RaiseView = 'all' | RaiseWay

export const RAISE_WAY_LABEL: Readonly<Record<RaiseWay, string>> = { quests: 'Quests', kills: 'Kills' }

/** The localStorage key the choice is remembered under (a promise to every install: never rename). */
export const RAISE_VIEW_KEY = 'eq.factions.raiseView'

export const DEFAULT_RAISE_VIEW: RaiseView = 'all'

/** One button of the switch. `count` null: that way's list is still loading (the button shows no number). */
export interface RaiseSegment {
  view: RaiseView
  label: string
  count: number | null
}

/** The switch's buttons: All first, then each way with its count. */
export function raiseSegments(counts: Readonly<Record<RaiseWay, number | null>>): RaiseSegment[] {
  return [
    { view: 'all', label: 'All', count: null },
    ...RAISE_WAYS.map((way): RaiseSegment => ({ view: way, label: RAISE_WAY_LABEL[way], count: counts[way] }))
  ]
}

/** The sections a view draws, in order: every way for All, else the one. */
export function waysIn(view: RaiseView): readonly RaiseWay[] {
  return view === 'all' ? RAISE_WAYS : [view]
}

/** A stored choice read back: anything that is not a view the tab still has reads as the default. */
export function sanitizeRaiseView(raw: unknown): RaiseView {
  if (raw === 'all') return 'all'
  return RAISE_WAYS.find((w) => w === raw) ?? DEFAULT_RAISE_VIEW
}
