// FIRST, before any module below can read storage: a restart starts every stored search fresh
// (owner, 2026-12-05; lib/searchReset.ts). Once per launch, so a reload keeps the session's searches.
import './lib/launchSearchReset'
import React from 'react'
import ReactDOM from 'react-dom/client'
// The theme in the player's look (standard, or Colorblind-friendly colours), CssBaseline inside it.
import { AppThemeProvider } from './theme/AppThemeProvider'
import App from './App'
import { ErrorBoundary } from './lib/ErrorBoundary'
// The mouse's Back button (JOS-201). ABOVE App on purpose — the app-level answer is a fallback
// SLOT rather than a stack entry, and effects run children-first; see appBack.tsx's header.
import { AppBackProvider } from './appBack'
// The data server's client (JOS-484, docs/plans/data-server.md). It mounts a context whose value is
// NULL on every launch without `EQC_ENGINE=1` — which is every launch a user makes — and the
// surfaces behind it draw nothing when it is. See lib/engineProvider.tsx.
import { EngineProvider } from './lib/engineProvider'
import { DEV_TOOLS, DEV_TOOLS_DEFINE } from './devFlags'
// THE RENDER METER (JOS-513) — dev-only. The gate below is spelled `import.meta.env.DEV` INLINE
// rather than imported as a named constant, and that is measured rather than stylistic: vite
// substitutes the builtin per-module at transform time, so the ternary is already `false ? … : …`
// when rollup arrives and this import goes with it. A shared constant did NOT strip — see
// lib/renderMeter.tsx's header for the grep that showed it.
import { APP_PROFILER_ID, RenderProfiler } from './lib/renderMeter'

// --- The dev-tools flags, stated out loud (dev only) ---
// "A dev-only surface is missing" has twice been a stale `npm run dev` whose bundle predates the
// `__EQ_DEV_TOOLS__` define, and twice it was invisible: no error, no tab, nothing to grep. One
// line at boot turns that into a glance at the console. `import.meta.env.DEV` is a literal
// `false` in a build, so this whole block — and the string — is deleted from every installer;
// production stays silent, exactly like the rest of the renderer.
if (import.meta.env.DEV) {
  // eslint-disable-next-line no-console
  console.info(
    `[everquest-companion] dev-tools: DEV_TOOLS=${String(DEV_TOOLS)}` +
      ', __EQ_DEV_TOOLS__ define ' +
      (DEV_TOOLS_DEFINE === undefined
        ? 'ABSENT - this dev server booted before the define existed; restart `npm run dev` if a dev-only surface misbehaves'
        : `= ${String(DEV_TOOLS_DEFINE)}`)
  )
}

// --- Renderer error capture (Task #13) ---
// Install global handlers BEFORE React mounts so even a failure during the very
// first render (or a bad theme) is reported to main → errors.log + dev stdout.
// Fire-and-forget over the `error:report` IPC channel via the preload bridge.
// `name` rides along since JOS-100. The NAME is half the error's grouping key
// (`hash(name + top frames)`), and folding it into the message — as this did — collapsed every
// distinct bug in one function into one issue.
function report(source: string, err: { name?: string; message: string; stack?: string }): void {
  try {
    window.eq?.reportError({ ...err, source })
  } catch {
    // Preload bridge missing (itself an error already logged in main) — ignore.
  }
}

window.addEventListener('error', (e) => {
  const err = e.error as Error | undefined
  report('onerror', { name: err?.name, message: err?.message ?? e.message, stack: err?.stack })
})

window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason as unknown
  if (reason instanceof Error) {
    report('unhandledrejection', { name: reason.name, message: reason.message, stack: reason.stack })
  } else {
    // A rejection with a non-Error reason has no name and no stack. It still reports: the
    // fingerprint degrades to `Error` with no frames, which groups every one of them together —
    // coarse, and honest about being coarse, rather than silently dropped.
    report('unhandledrejection', { message: String(reason) })
  }
})

// index.html always carries #root; if it ever does not, fail loudly here rather
// than letting createRoot throw a container error nobody can trace back.
const container = document.getElementById('root')
if (!container) throw new Error('renderer: #root container missing from index.html')

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AppThemeProvider>
        <AppBackProvider>
          {/* INSIDE AppBackProvider, not above it: this one holds no fallback slot and cares
              nothing about effect order — it is a plain value provider, and it belongs as close to
              the views that read it as the tree allows. */}
          <EngineProvider>
            {/* THE APP-WIDE COMMIT COUNTER (JOS-513). It wraps `App` rather than the providers
                above it because "app-wide" is a claim about the app's own tree — and because a
                Profiler above `ErrorBoundary` would be one more thing between a failed render and
                the boundary that reports it. Written as a ternary rather than as a component that
                passes children through when disabled: this way a build has no Profiler in the tree
                at all, not an inert one. */}
            {import.meta.env.DEV ? (
              <RenderProfiler id={APP_PROFILER_ID}>
                <App />
              </RenderProfiler>
            ) : (
              <App />
            )}
          </EngineProvider>
        </AppBackProvider>
      </AppThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>
)
