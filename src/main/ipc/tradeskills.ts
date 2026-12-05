// IPC: the Tradeskills section's reads, the recipe book and an older pull of the guides.
//
// Built on the first ask from the committed item database and kept for the process: the input is
// compiled into the bundle and cannot change while the app runs. No network, nothing rejects.
// `itemDb()` and `eraDerivations()` are the memos the item lookups and the Gear index already
// hold, so this adds no second copy of items.json and no second era walk. The spells that summon a
// material come from the app's own spell catalog (`appSpellDb()`, the one `ipc/knowledge.ts` reads).
//
// The two community tradeskill guides ride on the same payload (`guides`): the committed
// `tradeskillGuides.json`, with each item name the guides write looked up once against the item
// database. The file is other players' text: it is served as data and drawn as plain text.
//
// The older pulls the app keeps (`data/guideHistory/<date>.json`, shared/guideVersions.ts) are
// listed on the book by their dates and NOT read with it: `import.meta.glob` gives each file its
// own chunk behind a loader, so one is parsed only when a player picks it, then kept.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import type { TradeskillGuidesFile } from '../../shared/guideData'
import { historyDateOf, olderKept, pulledDate } from '../../shared/guideVersions'
import { guidePayload, type GuidePayload } from '../../shared/tradeskillGuide'
import type { TradeskillBookPayload } from '../../shared/tradeskillBook'
import { appSpellDb } from '../appSpellDb'
import { itemDb, itemDbScrapedAt } from '../itemLookup'
import { eraDerivations } from '../planner/indexCurrent'
import { eraVersion } from '../../shared/metInLog'
import { versionedMemo } from '../../shared/versionedMemo'
import { buildTradeskillBook, wikiItemName } from '../tradeskillBook'
import guidesJson from '../data/tradeskillGuides.json'

// Read through `unknown`: the JSON's inferred type follows the data, the declared one is the pull script's.
const NEWEST = guidesJson as unknown as TradeskillGuidesFile

/** Each older pull's loader, by its date. Vite resolves the folder at build time (importGlob.d.ts). */
const HISTORY: ReadonlyMap<string, () => Promise<unknown>> = new Map(
  Object.entries(import.meta.glob('../data/guideHistory/*.json', { import: 'default' })).flatMap(([path, load]) => {
    const date = historyDateOf(path)
    return date === null ? [] : [[date, load] as const]
  })
)

/** The older pulls a player can pick, newest first: never the newest's own date, at most the limit. */
function olderDates(): string[] {
  const newest = pulledDate(NEWEST.leveling.pulledAt)
  return olderKept([...HISTORY.keys()].filter((date) => date < newest))
}

/** Keyed on `eraVersion()`: the book spreads layer 3 (`indexCurrent.ts`), which follows the era scope. */
const book = versionedMemo<TradeskillBookPayload>(eraVersion)

function build(): TradeskillBookPayload {
  const index = itemDb()
  const guides = guidePayload(NEWEST, wikiItemName(index))
  // The data's own date rides along for the Home screen's sources line.
  return { ...buildTradeskillBook(index, eraDerivations(), appSpellDb().spells), guides, guideVersions: olderDates(), scrapedAt: itemDbScrapedAt() }
}

const older = new Map<string, Promise<GuidePayload | null>>()

function olderGuides(date: string): Promise<GuidePayload | null> {
  const load = olderDates().includes(date) ? HISTORY.get(date) : undefined
  if (load === undefined) return Promise.resolve(null)
  let got = older.get(date)
  if (got === undefined) {
    got = load().then(
      (file) => guidePayload(file as TradeskillGuidesFile, wikiItemName(itemDb())),
      () => null
    )
    older.set(date, got)
  }
  return got
}

export function registerTradeskillsIpc(): void {
  ipcMain.handle(IPC.tradeskillBook, (): TradeskillBookPayload => book.get(build))
  ipcMain.handle(IPC.tradeskillGuideVersion, (_e, date: unknown): Promise<GuidePayload | null> => (typeof date === 'string' ? olderGuides(date) : Promise.resolve(null)))
}
