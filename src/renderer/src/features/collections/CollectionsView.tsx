// collections/CollectionsView.tsx — THE COLLECTIONS TAB (plans/2026-12-02-collections.md, mockup
// v5): the game's Collections book from the client's own files, every item marked with where the
// character in play holds it, as display cases or a simple list (a remembered choice), compact or
// not (remembered, for all and per case), with one search over items, pages and chapter rewards.
// Every count and filter comes from shared/collections/view.ts; this file draws.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Box, Button, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import type { CollectionCatalogue, CollectionLayout } from '@shared/collections/catalogue'
import { slotLabel } from '@shared/collections/catalogue'
import { searchCollections, type CollectionHit } from '@shared/collections/search'
import { chapterPages, collectionsSummary, exampleItemFor, type CollectionFilter, type PageView } from '@shared/collections/view'
import OutputKindLine from '../../components/OutputKindLine'
import { CollectionCase, ItemCell, PreviewCell } from './CollectionCase'
import { ChapterList, Legend, PageList, RewardBox, SearchBox } from './CollectionsParts'
import { isCompact, loadCompact, loadLook, saveCompact, saveLook, type CollectionsLook, type CompactPrefs } from './collectionsPrefs'
import { useCollections } from './useCollections'
import { CollectionItemOpenContext } from './collectionsOpen'

const FILTERS: readonly [CollectionFilter, string][] = [['all', 'All'], ['miss', 'Missing'], ['have', 'Have it'], ['spare', 'Spare copy']]
const gridSx = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(318px, 1fr))', gap: 1.75, alignItems: 'start' } as const

function Preview({ catalogue, layout, prefs, onFold }: { catalogue: CollectionCatalogue; layout: CollectionLayout; prefs: CompactPrefs; onFold: (k: string) => void }): JSX.Element {
  const one = (filled: boolean): JSX.Element => {
    const key = filled ? 'pv-f' : 'pv-e'
    const body = layout.body.map((s) => <PreviewCell key={s.key} label={slotLabel(s.slot)} example={filled ? exampleItemFor(catalogue, s.slot) : null} at={s} />)
    const rack = layout.rack.map((s) => <PreviewCell key={s} label={slotLabel(s)} example={filled ? exampleItemFor(catalogue, s) : null} />)
    return (
      <CollectionCase key={key} testId="collections-preview-case" title={filled ? 'Every slot, filled' : 'Every slot, empty'} foot={filled ? 'Example items from the book' : 'All doors closed'}
        compact={isCompact(prefs, key)} onFold={() => onFold(key)} body={body} rack={rack} flat={[...body, ...rack]} />
    )
  }
  return (
    <Box data-testid="collections-preview" sx={{ border: '1px dashed rgba(111,179,210,.5)', borderRadius: '10px', p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      <Typography variant="body2">
        <b>Layout preview</b>
        <Box component="span" sx={{ color: 'text.secondary' }}>{' Only the slots some collection item uses. Every case uses this one layout and shows only its own slots.'}</Box>
      </Typography>
      <Box sx={gridSx}>{[one(false), one(true)]}</Box>
    </Box>
  )
}

function PageCase({ pv, prefs, onFold }: { pv: PageView; prefs: CompactPrefs; onFold: (k: string) => void }): JSX.Element {
  const key = `p${pv.page.id}`
  const body = pv.body.map((b) => <ItemCell key={b.view.item.slotId} view={b.view} at={b.spot} />)
  const rack = pv.rack.map((v) => <ItemCell key={v.item.slotId} view={v} />)
  const flat = [...pv.body.map((b) => <ItemCell key={b.view.item.slotId} view={b.view} />), ...rack]
  const left = pv.total - pv.held
  return (
    <CollectionCase pageId={pv.page.id} title={pv.page.title} tally={`${pv.held}/${pv.total}`} compact={isCompact(prefs, key)} onFold={() => onFold(key)}
      body={body} rack={rack} flat={flat} foot={`${left ? `${left} more to fill this page` : 'Page full'} · counts toward the chapter reward`} />
  )
}

function useTabState() {
  const [chapterId, setChapterId] = useState<number | null>(null)
  const [look, setLookState] = useState<CollectionsLook>(loadLook)
  const [prefs, setPrefs] = useState<CompactPrefs>(loadCompact)
  const [filter, setFilter] = useState<CollectionFilter>('all')
  const [query, setQuery] = useState('')
  const [target, setTarget] = useState<CollectionHit | null>(null)
  const setLook = (l: CollectionsLook): void => {
    setLookState(l)
    saveLook(l)
  }
  const store = (next: CompactPrefs): void => {
    setPrefs(next)
    saveCompact(next)
  }
  const fold = (key: string): void => {
    const flipped = new Set(prefs.flipped)
    if (flipped.has(key)) flipped.delete(key)
    else flipped.add(key)
    store({ all: prefs.all, flipped })
  }
  const compactAll = (): void => store({ all: !prefs.all, flipped: new Set<string>() })
  return { chapterId, setChapterId, look, setLook, prefs, fold, compactAll, filter, setFilter, query, setQuery, target, setTarget }
}

function NoFiles({ missing }: { missing: readonly string[] }): JSX.Element {
  return (
    <Typography variant="body2" data-testid="collections-no-files" sx={{ color: 'text.secondary' }}>
      {`The game's collection files were not found in the install's Resources folder (${missing.join(', ')}). They arrived with the game's patch of Nov 30, 2026; check the EverQuest folder in Preferences.`}
    </Typography>
  )
}

function useJump(target: CollectionHit | null): void {
  useEffect(() => {
    if (!target) return
    const sel = target.itemId !== undefined ? `[data-item-id="${target.itemId}"]` : target.pageId !== undefined ? `[data-page-id="${target.pageId}"]` : '[data-testid="collections-reward"]'
    document.querySelector(sel)?.scrollIntoView({ block: 'center' })
  }, [target])
}

function LookControls({ s }: { s: ReturnType<typeof useTabState> }): JSX.Element {
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      <ToggleButtonGroup size="small" exclusive value={s.look} onChange={(_, v: CollectionsLook | null) => v && s.setLook(v)} aria-label="Look">
        <ToggleButton value="case" data-testid="collections-look-case">Display case</ToggleButton>
        <ToggleButton value="list" data-testid="collections-look-list">Simple list</ToggleButton>
      </ToggleButtonGroup>
      {s.look === 'case' && (
        <Button size="small" variant={s.prefs.all ? 'contained' : 'outlined'} onClick={s.compactAll} aria-pressed={s.prefs.all} data-testid="collections-compact-all">Compact cases</Button>
      )}
    </Box>
  )
}

/** `onOpenLoot`: an item's click opens the Loot drill-down, as on every older tab (audit 2026-12-03, A15). */
export default function CollectionsView({ onOpenLoot }: { onOpenLoot?: (item: string) => void }): JSX.Element {
  const d = useCollections()
  const { catalogue } = d.payload
  const s = useTabState()
  const summary = useMemo(() => collectionsSummary(catalogue, d.held, d.chapterDone), [catalogue, d.held, d.chapterDone])
  const chapter = summary.chapters.find((c) => c.chapter.id === s.chapterId) ?? summary.chapters[0]
  const pages = useMemo(() => (chapter ? chapterPages(catalogue, chapter.chapter.id, d.held, s.filter) : []), [catalogue, chapter, d.held, s.filter])
  const hits = useMemo(() => searchCollections(catalogue, s.query), [catalogue, s.query])
  useJump(s.target)
  return (
    <CollectionItemOpenContext.Provider value={onOpenLoot ?? null}>
    <Box data-testid="collections-view" sx={{ height: '100%', overflow: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'baseline', justifyContent: 'space-between' }}>
        <OutputKindLine kind="inventory" why="Type it in game to mark where you hold each collection item." loadedAt={d.dumpedAt} testId="collections-freshness" />
        <Typography variant="body2" data-testid="collections-figures" sx={{ color: 'text.secondary' }}>
          {`${summary.held} of ${summary.total} items held · ${summary.done} of ${summary.chapters.length} chapters done`}
        </Typography>
      </Box>
      {d.ready && d.payload.missing.length > 0 && <NoFiles missing={d.payload.missing} />}
      {chapter && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '240px minmax(0,1fr)' }, gap: 1.75, alignItems: 'start' }}>
          <ChapterList books={summary.books} selected={chapter.chapter.id} onSelect={(id) => s.setChapterId(id)} />
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, minWidth: 0 }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h6">{chapter.chapter.title}</Typography>
              <LookControls s={s} />
            </Box>
            <SearchBox query={s.query} onQuery={s.setQuery} hits={hits} onPick={(h) => { s.setChapterId(h.chapterId); s.setFilter('all'); s.setTarget(h) }} />
            <RewardBox c={chapter} />
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }} role="group" aria-label="Show">
              {FILTERS.map(([f, label]) => (
                <Button key={f} size="small" variant={s.filter === f ? 'contained' : 'outlined'} aria-pressed={s.filter === f} onClick={() => s.setFilter(f)} data-testid={`collections-filter-${f}`}>{label}</Button>
              ))}
            </Box>
            <Legend />
            {s.look === 'case' ? (
              <>
                <Preview catalogue={catalogue} layout={d.layout} prefs={s.prefs} onFold={s.fold} />
                <Box sx={gridSx}>{pages.map((pv) => <PageCase key={pv.page.id} pv={pv} prefs={s.prefs} onFold={s.fold} />)}</Box>
              </>
            ) : (
              <Box sx={gridSx}>{pages.map((pv) => <PageList key={pv.page.id} pv={pv} />)}</Box>
            )}
          </Box>
        </Box>
      )}
    </Box>
    </CollectionItemOpenContext.Provider>
  )
}
