/**
 * reactGlobal.mts — `React` on globalThis for one test, put back after it.
 *
 * The bundler compiles the renderer's `.tsx` with the automatic JSX runtime (tsconfig.web.json),
 * but tsx compiles it for node with the classic one, `React.createElement`, so a unit test that
 * renders a component (`renderToStaticMarkup`) needs a global `React`. Three tests wrote these
 * lines by hand; this is the one copy. The test's `after` restores whatever was there, so a file
 * that uses it is safe in a shared process (scripts/unitTests.mts pools).
 */

import type { TestContext } from 'node:test'
import React from 'react'

export function withReactGlobal(t: TestContext): void {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'React', before)
    else Reflect.deleteProperty(globalThis, 'React')
  })
}
