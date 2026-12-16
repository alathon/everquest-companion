import { isClassAbbr, type ClassAbbr } from './classCombo'
import type { CarryRow } from './carryAll'
import { scrollSpellName } from './scrollSpell'
import { foldName } from './spellKey'
import { parseSpellClasses, type SpellClassLevel } from './spellLevels'

export interface SpellCopytextFilters {
  class?: ClassAbbr
  minLevel?: number
  maxLevel?: number
}

export interface SpellCopytextRow {
  name: string
  count: number
  classLevels: string
}

interface SpellCopytextData {
  rows: SpellCopytextRow[]
  copyText: string
  /** Inventory dump modification time, not the time we read it. */
  loadedAt: number | null
}

export type SpellCopytextResult = SpellCopytextData & (
  | { status: 'ready' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
)

/** Validate renderer input before reading the active character's inventory. */
export function isSpellCopytextFilters(value: unknown): value is SpellCopytextFilters {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const filters = value as Record<string, unknown>
  if (filters.class !== undefined && !isClassAbbr(filters.class)) return false
  for (const key of ['minLevel', 'maxLevel']) {
    const level = filters[key]
    if (level !== undefined && (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 1)) return false
  }
  return filters.minLevel === undefined || filters.maxLevel === undefined ||
    (filters.minLevel as number) <= (filters.maxLevel as number)
}

function matches(classes: SpellClassLevel[], filters: SpellCopytextFilters): boolean {
  if (filters.class === undefined && filters.minLevel === undefined && filters.maxLevel === undefined) return true
  return classes.some(({ cls, level }) =>
    (filters.class === undefined || cls === filters.class) &&
    (filters.minLevel === undefined || level >= filters.minLevel) &&
    (filters.maxLevel === undefined || level <= filters.maxLevel)
  )
}

/** Carried scrolls only: the positional Location table, equipment and general bags. */
export function spellCopytextRows(
  carried: readonly CarryRow[],
  spells: readonly { name: string; classes?: string }[],
  filters: SpellCopytextFilters
): SpellCopytextRow[] {
  const catalog = new Map(spells.map((spell) => [foldName(spell.name), spell]))
  const rows = new Map<string, SpellCopytextRow>()
  for (const entry of carried) {
    if (entry.lane !== 'bags' && entry.lane !== 'worn') continue
    if (!/^\s*Spell:/i.test(entry.name)) continue
    const name = scrollSpellName(entry.name)
    if (name === undefined) continue
    const key = foldName(name)
    const classes = parseSpellClasses(catalog.get(key)?.classes)
    if (!matches(classes, filters)) continue
    const existing = rows.get(key)
    const count = entry.count > 0 ? entry.count : 1
    if (existing) existing.count += count
    else rows.set(key, { name, count, classLevels: classes.map(({ cls, level }) => `${cls} ${String(level)}`).join(', ') })
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function spellCopytextResult(rows: SpellCopytextRow[], loadedAt: number): SpellCopytextResult {
  return { status: 'ready', rows, copyText: rows.map((row) => row.name).join(', '), loadedAt }
}
