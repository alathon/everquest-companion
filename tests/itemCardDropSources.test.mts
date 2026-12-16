import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { registerHooks } from 'node:module'
import { withReactGlobal } from './reactGlobal.mts'

// Resolve the renderer's Vite alias for this isolated component render (guideJourneyHeatmap precedent).
const aliases = registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith('@shared/') ? new URL(`../src/shared/${specifier.slice(8)}`, import.meta.url).href : specifier, context)
} })
const { ItemCardDropSources } = await import('../src/renderer/src/lib/ItemCardDropSources')
aliases.deregister()

const render = (props: ComponentProps<typeof ItemCardDropSources>): string =>
  renderToStaticMarkup(createElement(ItemCardDropSources, props)).replace(/<style[^>]*>.*?<\/style>/gs, '')

test('item-page sources show without quest/recipe uses, with provenance and zones when known', (t) => {
  withReactGlobal(t)
  const html = render({ item: 'test item not in catalog', dropsFrom: [{ mob: 'a test keeper', zone: 'Test Zone' }, { mob: 'a wandering test keeper' }], maxListed: 4 })
  assert.match(html, /Dropped by \(wiki\/database\):/)
  assert.match(html, /a test keeper/)
  assert.match(html, /Test Zone/)
  assert.match(html, /a wandering test keeper/)
  assert.doesNotMatch(html, /You looted|<a\b|<button\b/)
})

test('catalog-only sources work without item knowledge, including an upgraded name', (t) => {
  withReactGlobal(t)
  const html = render({ item: 'Ghoulbane +3', maxListed: 4 })
  assert.match(html, /item-card-drop-sources/)
  assert.match(html, /froglok shin lord/i)
})

test('unknown sources have no block; lists cap visible entries and count only the hidden ones', (t) => {
  withReactGlobal(t)
  assert.equal(render({ item: 'test item not in catalog', maxListed: 4 }), '')
  assert.equal(render({ item: 'test item not in catalog', dropsFrom: [], maxListed: 4 }), '')
  const dropsFrom = Array.from({ length: 7 }, (_, i) => ({ mob: `test dropper ${String(i)}` }))
  const html = render({ item: 'test item not in catalog', dropsFrom, maxListed: 4 })
  assert.match(html, /test dropper 3/)
  assert.doesNotMatch(html, /test dropper 4/)
  assert.match(html, /\+3 more/)
  assert.doesNotMatch(render({ item: 'test item not in catalog', dropsFrom: dropsFrom.slice(0, 4), maxListed: 4 }), /more/)
})
