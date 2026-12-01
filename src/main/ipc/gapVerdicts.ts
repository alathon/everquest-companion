// IPC: the Gaps tab asks what the runtime knowledge caches already say about a set of names
// (owner ask, 2026-10-12). READ-ONLY: the caches are read as files, through gapVerdictsRead.ts,
// and nothing here can start a lookup or a fetch. The domain and the names are validated at the
// handler; a request past the cap answers the cap's worth.

import { ipcMain, app } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../../shared/ipc'
import type { GapVerdicts } from '../../shared/gaps'
import { itemTierKey } from '../../shared/itemStats'
import { mobKey } from '../../shared/mobKey'
import { verdictsFrom, type KnowledgeCacheFile } from '../gapVerdictsRead'
import { itemPageMobs } from '../gapItemMobs'
import { itemPageForage } from '../gapItemForage'
import { iconlessItems } from '../gapItemIcons'
import { recipeHelp, recipeItemSearch, recipelessItems } from '../gapRecipes'
import { unknownItems, unknownSpells } from '../gapUnknownItems'
import { itemTrades } from '../gapItemTrades'
import { killFactionSamples } from '../gapKillFactionSamples'
import { spellFactsInFolder } from '../gapSpellFacts'
import { spellFigureFixesFor } from '../gapSpellFigures'
import { spellTable, spellTableStatus } from '../resist/spellTable'
import { spellTableReport } from '../resist/spellFiles'
import type { SpellFigureGaps } from '../../shared/gapSpellFigures'
import type { ClientSpellFacts } from '../../shared/gaps'
import { effectiveEqRoot } from '../log/config'

/** The cache files' versions, as `itemLookup.ts` / `mobLookup.ts` write them — a mismatched file
 *  answers `unchecked` for everything, as their own readers drop it. Audited against those two
 *  sources by tests/gapVerdicts.test.mts. */
export const ITEM_CACHE_VERSION = 4
export const MOB_CACHE_VERSION = 1

const MAX_NAMES = 1000
const MAX_QUERY = 120
/** Every faction row a Copy can hold: one per kill-faction pair, a few thousand on a long log. */
const MAX_PAIRS = 20000

const SOURCES = {
  item: { file: 'item-knowledge-cache.json', version: ITEM_CACHE_VERSION, keyOf: itemTierKey },
  mob: { file: 'mob-knowledge-cache.json', version: MOB_CACHE_VERSION, keyOf: mobKey }
} as const

function readCache(file: string): KnowledgeCacheFile | null {
  const path = join(app.getPath('userData'), file)
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as KnowledgeCacheFile | null
  } catch {
    return null
  }
}

export function gapVerdicts(domain: unknown, names: unknown): GapVerdicts {
  const source = domain === 'item' || domain === 'mob' ? SOURCES[domain] : null
  if (source === null || !Array.isArray(names)) return {}
  const asked = names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)
  return verdictsFrom(readCache(source.file), source.version, asked, source.keyOf)
}

/** The install's spell files, read at rest when a spell page is asked for; none when they are missing. */
function clientSpellFacts(names: readonly string[]): Record<string, ClientSpellFacts> {
  return spellFactsInFolder(effectiveEqRoot(), names)
}

/**
 * The Spell figures rows: the install's spell table awaited (it loads once per folder), then the
 * pages it contradicts, worked out once per table (gapSpellFigures.ts). No table, no rows, and the
 * state says why. Only the numbers leave main; the file is never sent anywhere.
 */
async function spellFigureGaps(): Promise<SpellFigureGaps> {
  const table = await spellTable()
  const { state, path } = spellTableStatus()
  return { report: spellTableReport(state, path), fixes: table === null ? [] : spellFigureFixesFor(table) }
}

export function registerGapVerdictsIpc(): void {
  ipcMain.handle(IPC.gapSpellFigures, () => spellFigureGaps())
  ipcMain.handle(IPC.gapVerdicts, (_e, domain: unknown, names: unknown) => gapVerdicts(domain, names))
  ipcMain.handle(IPC.gapSpellFacts, (_e, names: unknown) =>
    Array.isArray(names) ? clientSpellFacts(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : {}
  )
  ipcMain.handle(IPC.gapUnknownItems, (_e, names: unknown) =>
    Array.isArray(names) ? unknownItems(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : []
  )
  ipcMain.handle(IPC.gapUnknownSpells, (_e, names: unknown) =>
    Array.isArray(names) ? unknownSpells(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : []
  )
  ipcMain.handle(IPC.gapItemMobs, (_e, names: unknown) =>
    Array.isArray(names) ? itemPageMobs(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : {}
  )
  ipcMain.handle(IPC.gapItemForage, (_e, names: unknown) =>
    Array.isArray(names) ? itemPageForage(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : {}
  )
  ipcMain.handle(IPC.gapIconlessItems, () => iconlessItems())
  ipcMain.handle(IPC.gapRecipelessItems, (_e, names: unknown) =>
    Array.isArray(names) ? recipelessItems(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : []
  )
  ipcMain.handle(IPC.gapRecipeSearch, (_e, query: unknown) => (typeof query === 'string' ? recipeItemSearch(query.slice(0, MAX_QUERY)) : []))
  ipcMain.handle(IPC.gapRecipeHelp, (_e, item: unknown) => recipeHelp(typeof item === 'string' ? item.slice(0, MAX_QUERY) : ''))
  ipcMain.handle(IPC.gapItemTrades, (_e, names: unknown) =>
    Array.isArray(names) ? itemTrades(names.filter((n): n is string => typeof n === 'string').slice(0, MAX_NAMES)) : {}
  )
  ipcMain.handle(IPC.gapKillFactionSamples, (_e, keys: unknown) =>
    Array.isArray(keys) ? killFactionSamples(keys.filter((k): k is string => typeof k === 'string').slice(0, MAX_PAIRS)) : {}
  )
}
