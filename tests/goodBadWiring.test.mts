// Colorblind-friendly colours, the wiring (owner, 2026-12-04; shared/goodBad.ts): the switch in
// Preferences > Appearance and the store it writes, the main window's theme reading it, and every
// overlay window applying it now and on the storage event. The overlay half runs the real installer
// over a stand-in window, so this file stubs globals (the unit runner isolates it for that).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COLORBLIND_KEY, GOOD_BAD_COLORBLIND, GOOD_BAD_VAR } from '../src/shared/goodBad.ts'

const src = (rel: string): string => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8')

interface FakeWindow {
  store: Map<string, string>
  props: Map<string, string>
  fire: (key: string | null) => void
}

/** A stand-in for the overlay window's localStorage, root style and storage event. */
function fakeWindow(): FakeWindow {
  const store = new Map<string, string>()
  const props = new Map<string, string>()
  const listeners: ((e: { key: string | null }) => void)[] = []
  const g = globalThis as Record<string, unknown>
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null }
  g.document = {
    documentElement: {
      style: {
        setProperty: (n: string, v: string) => props.set(n, v),
        removeProperty: (n: string) => props.delete(n)
      }
    }
  }
  g.window = {
    addEventListener: (type: string, cb: (e: { key: string | null }) => void) => {
      if (type === 'storage') listeners.push(cb)
    }
  }
  return { store, props, fire: (key) => listeners.forEach((cb) => cb({ key })) }
}

test('an overlay window: the standard look sets nothing; the switch reaches it live, and back', async () => {
  const w = fakeWindow()
  const { installGoodBadColors } = await import('../src/renderer/src/overlay/goodBadColors.ts')
  installGoodBadColors()
  assert.equal(w.props.size, 0, 'a fresh install: no custom property, every overlay colour its own shade')

  w.store.set(COLORBLIND_KEY, '1')
  w.fire('eq.overlayFont')
  assert.equal(w.props.size, 0, 'another key does not re-read')
  w.fire(COLORBLIND_KEY)
  assert.deepEqual(Object.fromEntries(w.props), {
    [GOOD_BAD_VAR.good]: GOOD_BAD_COLORBLIND.good,
    [GOOD_BAD_VAR.bad]: GOOD_BAD_COLORBLIND.bad,
    [GOOD_BAD_VAR.warn]: GOOD_BAD_COLORBLIND.warn
  })

  w.store.set(COLORBLIND_KEY, '0')
  w.fire(COLORBLIND_KEY)
  assert.equal(w.props.size, 0, 'off again: the properties go, the standard shades come back')

  w.store.set(COLORBLIND_KEY, '1')
  w.fire(null)
  assert.equal(w.props.size, 3, 'a storage clear (key null) re-reads too')
})

test('every overlay kind installs it, beside the overlay font', () => {
  const main = src('renderer/src/overlay/main.tsx')
  assert.match(main, /import \{ installGoodBadColors \} from '\.\/goodBadColors'/)
  assert.match(main, /installOverlayFont\(\)\s*\n(\/\/[^\n]*\n)?installGoodBadColors\(\)/)
})

test('the main window themes from the switch: AppThemeProvider over the whole app', () => {
  const main = src('renderer/src/main.tsx')
  assert.match(main, /<AppThemeProvider>\s*<AppBackProvider>/)
  assert.doesNotMatch(main, /<ThemeProvider theme=\{theme\}>/, 'no fixed theme left above the app')
  const provider = src('renderer/src/theme/AppThemeProvider.tsx')
  assert.match(provider, /const colorblind = useColorblind\(\)/)
  assert.match(provider, /<ThemeProvider theme=\{themeFor\(colorblind\)\}>\s*<CssBaseline \/>/)
})

test('the store: one localStorage bit, off by default, the same live subscription as the other view prefs', () => {
  const hook = src('renderer/src/lib/useColorblind.ts')
  assert.match(hook, /return useBoolPref\(COLORBLIND_KEY, false\)/)
  // useBoolPref writes '1' / '0' and reads an absent key as the default; readColorblind agrees.
  const prefs = src('renderer/src/features/combat/useCombatPrefs.ts')
  assert.match(prefs, /localStorage\.setItem\(key, v \? '1' : '0'\)/)
  assert.match(prefs, /return v === null \? dflt : v === '1'/)
})

test('the switch is in Preferences > Appearance, second, with the standard in its helper text', () => {
  const card = src('renderer/src/features/preferences/ColorblindSetting.tsx')
  assert.match(card, /const \[on, setOn\] = useColorblindPref\(\)/)
  assert.match(card, /data-testid="pref-colorblind" checked=\{on\} onChange=\{\(e\) => setOn\(e\.target\.checked\)\}/)
  assert.match(card, /label: 'Colorblind-friendly colours'/)
  assert.match(card, /Blue and orange instead of green and red/)
  // The sample draws in the live tokens, so the switch shows what it changed.
  for (const token of ['success.main', 'error.main', 'warning.main']) assert.ok(card.includes(`color: '${token}'`), token)
  const section = src('renderer/src/features/preferences/TextSizeSetting.tsx')
  assert.match(section, /content: <TextSizeSetting \/>\s*\},\s*colorblindItem,\s*navMenuItem\(SIZE_WORDS\),\s*overlaysAppearanceItem\s*\]/)
})
