// reincarnationTable.ts — the cell styles of the Reincarnations panel's two tables (the climbs, and
// the races and classes penalty), one copy for both.

export const REINC_CELL_SX = { py: 0.5, px: 1, fontSize: 12, borderColor: 'divider' } as const
export const REINC_HEAD_SX = { ...REINC_CELL_SX, fontWeight: 700, whiteSpace: 'nowrap', color: 'text.secondary' } as const
export const REINC_NUM_SX = { ...REINC_CELL_SX, whiteSpace: 'nowrap' } as const
