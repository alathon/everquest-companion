// lazyTab — a self-gating tab (`SkillsTab`, `AaTab`, …: the component that answers `null` for every
// view but its own) loaded on first use rather than in the main window's boot chunk.
//
// WHY THE VIEW CHECK IS REPEATED HERE. Those tabs are rendered UNCONDITIONALLY by App's `PlainView`
// (it sits at its complexity ceiling, so each one owns its own `view === …` test). A bare
// `lazy(…)` of such a component would be rendered on every view and so fetch its chunk at boot,
// which is exactly what the split is for. The gate answers first, and the chunk is fetched the
// first time its own view opens. The tab's own check then passes, as it always did.
//
// The Suspense boundary is App's, around the whole content column (efficiency review 2026-12-03,
// "About 25 of 35 tabs imported eagerly").

import { type ComponentType, type JSX, lazy } from 'react'
import type { View } from './appViews'

/** `Tab` for `own`, behind a lazy import; nothing at all on any other view. */
export function lazyTab<P extends { view: View }>(
  own: View,
  load: () => Promise<ComponentType<P>>
): (props: P) => JSX.Element | null {
  const Lazy = lazy(async () => ({ default: await load() }))
  return function LazyTab(props: P): JSX.Element | null {
    // A plain cast: React's lazy() widens the props to its own intrinsic-attribute shape.
    const Tab = Lazy as unknown as ComponentType<P>
    return props.view === own ? <Tab {...props} /> : null
  }
}
