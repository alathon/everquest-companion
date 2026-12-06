// lib/launchSearchReset.ts — main.tsx's first import: a restart starts every stored search fresh
// (lib/searchReset.ts), before any module after it reads storage. The main window's page only; the
// overlays' page never imports this.

import { resetSearchesOncePerLaunch, type KeyStore } from './searchReset'

function storage(kind: 'localStorage' | 'sessionStorage'): KeyStore | null {
  try {
    return window[kind]
  } catch {
    // a window with storage denied throws on the lookup itself
    return null
  }
}

resetSearchesOncePerLaunch(storage('sessionStorage'), storage('localStorage'))
