// importGlob.d.ts — the one Vite build-time feature the MAIN bundle uses besides `?asset`
// (assets.d.ts): `import.meta.glob`, for the older guide pulls (ipc/tradeskills.ts). Vite replaces
// the call at build time with one lazy loader per matching file, each file its own chunk.
//
// NARROW ON PURPOSE, for assets.d.ts's reason: `vite/client` would declare `import.meta.env` and a
// block of asset modules for the whole node tree. The lazy form with `import: 'default'` only.
// Only the bundle knows it: a node test that imports a file using it throws at load.

interface ImportMeta {
  glob(pattern: string, options: { import: 'default' }): Record<string, () => Promise<unknown>>
}
