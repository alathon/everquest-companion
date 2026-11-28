// runtimePack.ts — where the natural voice's ENGINE comes from: the downloaded voice runtime pack
// in a packaged build, node_modules in a checkout.
//
// WHY THIS EXISTS (2026-11-27). onnxruntime-node and phonemizer left the installer: they are one
// zip on the fork's releases (pinned.ts, VOICE_RUNTIME_PACK), fetched with the model by
// provision.ts and unpacked here into `<userData>/speech/runtime/<pack name>/`. The worker then
// requires both by ABSOLUTE path from that folder (worker.ts), so a packaged build never looks in
// its own node_modules for them, and a missing pack can only ever mean "not installed yet", never
// a crash at startup: nothing loads them until the first uncached phrase.
//
// A CHECKOUT KEEPS USING node_modules. `npm run dev`, the e2e build and the tests run unpackaged;
// there the same absolute-path load points at `<checkout>/node_modules`, and no pack is needed.
// ipc/speech.ts picks which with `app.isPackaged`; this module stays Electron-free (engine.ts's
// rule) and takes the answer as a value.
//
// THE UNPACK IS ATOMIC, the same way every other file in this tier lands. The archive has passed
// the sha256 gate before it gets here; its entries are written into a fresh temp folder, a marker
// file is written LAST, and only then is the folder renamed to its real name. So
// `<pack name>/voice-runtime.json` exists exactly when every file beside it is complete, and that
// one `existsSync` is the per-utterance "is the runtime here" check.
//
// ENTRY NAMES ARE CHECKED BEFORE ANY IS JOINED TO A PATH. zipRead.ts never joins names (its
// caller looked entries up by exact pinned name); this caller writes EVERY entry, so it is the
// one place a name becomes a path. The archive is sha-pinned, but a pin is a promise about the
// bytes we built, and refusing `..`, absolute and backslashed names costs one regex.

import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { VOICE_RUNTIME_ENTRIES } from './pinned'
import { readZipEntries, readZipEntryBytes } from './zipRead'
import type { PinnedAsset } from './pinned'

/**
 * Where the worker loads onnxruntime-node and phonemizer from.
 *
 *  - `pack`: a packaged build. The runtime is the downloaded pack, and the tier is not installed
 *    until it is unpacked.
 *  - `modules`: a checkout (dev, e2e, tests). `root` holds `node_modules/onnxruntime-node` and
 *    `node_modules/phonemizer`; nothing is downloaded for it.
 */
export type VoiceRuntimeLocation =
  | { readonly kind: 'pack'; readonly pack: PinnedAsset }
  | { readonly kind: 'modules'; readonly root: string }

/** The marker the unpack writes last. Its presence means the folder is complete. */
export const VOICE_RUNTIME_MARKER = 'voice-runtime.json'

/** `<userData>/speech/runtime` — every unpacked pack version lives under it. */
export function voiceRuntimeBase(userData: string): string {
  return join(userData, 'speech', 'runtime')
}

/** The folder one pack unpacks into: named after the archive, so its versions are in the path. */
export function voiceRuntimeDir(userData: string, pack: PinnedAsset): string {
  return join(voiceRuntimeBase(userData), pack.name.replace(/\.zip$/i, ''))
}

/** Is this pack unpacked and complete? One `existsSync`, cheap enough for every `speech:say`. */
export function isVoiceRuntimeInstalled(userData: string, pack: PinnedAsset): boolean {
  return existsSync(join(voiceRuntimeDir(userData, pack), VOICE_RUNTIME_MARKER))
}

/** The folder the worker's absolute requires are rooted at. */
export function voiceRuntimeRoot(userData: string, location: VoiceRuntimeLocation): string {
  return location.kind === 'pack' ? voiceRuntimeDir(userData, location.pack) : location.root
}

/** Can the worker load its packages right now? A checkout always can (node_modules). */
export function isVoiceRuntimeReady(userData: string, location: VoiceRuntimeLocation): boolean {
  return location.kind === 'modules' || isVoiceRuntimeInstalled(userData, location.pack)
}

/**
 * The checkout root for a dev or e2e run: the first candidate that really holds
 * onnxruntime-node. `npm run dev` gives the project root as the app path; the e2e harness
 * launches Electron with a bare script argument and the checkout as `cwd`, so both are asked.
 */
export function findModulesRoot(
  candidates: readonly string[],
  exists: (p: string) => boolean = existsSync
): string | null {
  return candidates.find((root) => exists(join(root, VOICE_RUNTIME_ENTRIES.onnxruntime, 'package.json'))) ?? null
}

/** A relative, forward-slashed path of plain segments: no `..`, no `.`, no drive, no backslash. */
const SAFE_ENTRY = /^(?:[A-Za-z0-9_@+-][A-Za-z0-9._@+-]*\/)*[A-Za-z0-9_@+-][A-Za-z0-9._@+-]*$/

/** Would writing this entry name stay inside the destination folder? */
export function isSafeEntryName(name: string): boolean {
  return SAFE_ENTRY.test(name) && !name.split('/').some((seg) => seg === '..' || seg === '.')
}

/**
 * Unpack a verified pack into its folder, atomically, then delete every other pack version and
 * leftover. Returns null on success, else the message the Voice panel shows.
 *
 * Checks the archive carries what the worker will require (both entries, and the binding)
 * before anything is renamed into place, so a pack that unpacks is a pack that can load.
 */
export async function unpackVoiceRuntime(
  zipPath: string,
  userData: string,
  pack: PinnedAsset
): Promise<string | null> {
  let archive: Buffer
  try {
    archive = await readFile(zipPath)
  } catch (err) {
    return `could not read ${zipPath}: ${String(err)}`
  }
  const entries = readZipEntries(archive)
  if (!entries) return `${pack.name} is not a readable archive`
  const files = entries.filter((e) => !e.name.endsWith('/'))
  const unsafe = files.find((e) => !isSafeEntryName(e.name))
  if (unsafe) return `${pack.name} holds an entry outside its folder (${unsafe.name})`
  const names = new Set(files.map((e) => e.name))
  for (const need of [
    `${VOICE_RUNTIME_ENTRIES.onnxruntime}/package.json`,
    VOICE_RUNTIME_ENTRIES.phonemizer,
    `${VOICE_RUNTIME_ENTRIES.bindingDir}/onnxruntime_binding.node`
  ]) {
    if (!names.has(need)) return `${pack.name} is missing ${need}`
  }

  const base = voiceRuntimeBase(userData)
  const finalDir = voiceRuntimeDir(userData, pack)
  const tmpDir = `${finalDir}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  try {
    await mkdir(tmpDir, { recursive: true })
    for (const entry of files) {
      const bytes = readZipEntryBytes(archive, entry)
      if (bytes?.length !== entry.uncompressedSize) {
        throw new Error(`${entry.name} could not be read out of ${pack.name}`)
      }
      const target = join(tmpDir, ...entry.name.split('/'))
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, bytes)
    }
    await writeFile(
      join(tmpDir, VOICE_RUNTIME_MARKER),
      JSON.stringify({ name: pack.name, sha256: pack.sha256, files: files.length }, null, 2)
    )
    // A complete folder of the same name from an earlier run is replaced, not merged into.
    await rm(finalDir, { recursive: true, force: true })
    await rename(tmpDir, finalDir)
  } catch (err) {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined)
    return err instanceof Error ? err.message : String(err)
  }
  await removeOtherVersions(base, finalDir)
  return null
}

/**
 * Delete every entry under the runtime folder except the current pack: older pack versions and
 * temp folders a killed unpack left behind. Best effort: a folder whose DLLs are still loaded
 * (an engine started from an older pack this session) cannot be deleted on Windows, and the next
 * install tries again.
 */
async function removeOtherVersions(base: string, keep: string): Promise<void> {
  let names: string[]
  try {
    names = await readdir(base)
  } catch {
    return
  }
  for (const name of names) {
    const path = join(base, name)
    if (path === keep) continue
    await rm(path, { recursive: true, force: true }).catch(() => undefined)
  }
}
