// voicePackLib.mts — the pure half of `npm run voice:pack` (voice-pack.mts): which files go into
// the voice runtime pack, the Visual C++ runtime taken out of Microsoft's payload, and a zip
// writer whose output depends only on its inputs.
//
// Kept apart from the CLI so tests/speechRuntimePack.test.mts can drive it with kilobyte
// stand-ins: no network, no node_modules walk.
//
// REPRODUCIBLE ON PURPOSE. The pack's sha256 is pinned in the app (pinned.ts VOICE_RUNTIME_PACK),
// so a rebuild from the same node_modules should give the same bytes and anyone can check a
// published pack against this tree: entries sorted by name, one fixed timestamp (1980-01-01, the
// zip epoch), no extra fields, no comments, no OS attributes, deflate level 9 (stored when that is
// not smaller). zlib's deflate is deterministic for a given zlib build; a Node upgrade that
// changes zlib could change the compressed bytes, never the unpacked files.

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { VOICE_RUNTIME_ENTRIES } from '../../src/main/speech/pinned'
import { readZipEntries, readZipEntryBytes } from '../../src/main/speech/zipRead'
import type { VcRuntimeFile } from '../../src/main/speech/pinned'

/** One file going into the pack: its name inside the zip and its bytes. */
export interface PackEntry {
  readonly name: string
  readonly data: Buffer
}

// ---- the Visual C++ runtime ------------------------------------------------------------------

/**
 * Take the pinned DLLs out of Microsoft's `.vsix` (a zip), each checked against its own pinned
 * length and sha256. Returns the files, or the message saying which one failed.
 *
 * The per-file digest is not redundant with the payload's: the payload gate proves the ARCHIVE is
 * Microsoft's; this proves the extractor pulled the entry it meant to and inflated it correctly.
 */
export function extractVcRuntime(
  vsix: Buffer,
  files: readonly VcRuntimeFile[]
): { readonly files: PackEntry[] } | { readonly error: string } {
  const entries = readZipEntries(vsix)
  if (!entries) return { error: 'the VC++ payload is not a readable archive' }
  const out: PackEntry[] = []
  for (const file of files) {
    const entry = entries.find((e) => e.name === file.path)
    if (!entry) return { error: `${file.path} is not in the VC++ payload` }
    const bytes = readZipEntryBytes(vsix, entry)
    if (!bytes) return { error: `${file.path} could not be read out of the VC++ payload` }
    if (bytes.length !== file.bytes) return { error: `${file.name}: got ${bytes.length} bytes, expected ${file.bytes}` }
    const digest = createHash('sha256').update(bytes).digest('hex')
    if (digest !== file.sha256) return { error: `${file.name}: sha256 mismatch (got ${digest})` }
    out.push({ name: file.name, data: bytes })
  }
  return { files: out }
}

// ---- what goes into the pack -----------------------------------------------------------------

/** Files of onnxruntime-node's win32/x64 binary folder that the pack leaves out, and why. */
export const EXCLUDED_BINARIES: Readonly<Record<string, string>> = {
  // The DirectX shader compiler for onnxruntime's WebGPU execution provider. Kokoro runs on the
  // CPU provider; onnxruntime.dll does not import it, statically or delay-loaded (MEASURED
  // 2026-11-27: four real syntheses map no dxcompiler, and the wavs are byte-identical without it).
  'dxcompiler.dll': 'WebGPU provider only'
}
// DirectML.dll (18.5 MB) STAYS, and that was MEASURED on 1.20.1: a packed app built without it
// produced zero wavs (`speech:say` never got an engine). The PE tables, read 2026-11-27, list it
// as a DELAY import of onnxruntime.dll in both 1.20.1 and 1.31.1, a 1.31.1 CPU synthesis under
// Electron's node never maps it, and Windows carries its own System32\DirectML.dll, so it may
// well be droppable now. Do not drop it without repeating the experiment: build a pack without
// it, unpack it on a PC, and synthesize through the packaged app.

/** Every regular file under `dir`, as forward-slashed paths relative to it, sorted. */
function walk(dir: string, prefix = ''): string[] {
  const out: string[] = []
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${item.name}` : item.name
    if (item.isDirectory()) out.push(...walk(join(dir, item.name), rel))
    else if (item.isFile()) out.push(rel)
  }
  return out.sort()
}

/** Read a file into a pack entry named `node_modules/<rel>`. */
function entryFrom(nodeModules: string, rel: string): PackEntry {
  return { name: `node_modules/${rel}`, data: readFileSync(join(nodeModules, ...rel.split('/'))) }
}

/**
 * The runtime files of the two packages (and onnxruntime-common, which onnxruntime-node requires),
 * read out of an installed node_modules. Only what the worker loads at run time: JS (no source
 * maps, no `.d.ts`), the package.json files Node resolves through, the win32/x64 binaries minus
 * `EXCLUDED_BINARIES`, and the license files that exist. The VC++ DLLs are added by the caller.
 */
export function collectRuntimeFiles(nodeModules: string): PackEntry[] {
  const out: PackEntry[] = []
  const add = (rel: string): void => {
    out.push(entryFrom(nodeModules, rel))
  }
  const addIfPresent = (rel: string): void => {
    if (existsSync(join(nodeModules, ...rel.split('/')))) add(rel)
  }
  const isRuntimeJs = (f: string): boolean => f.endsWith('.js')

  // onnxruntime-node: dist/*.js (index requires backend, binding, version) and the binaries.
  add('onnxruntime-node/package.json')
  addIfPresent('onnxruntime-node/LICENSE')
  for (const f of walk(join(nodeModules, 'onnxruntime-node', 'dist'))) {
    if (isRuntimeJs(f)) add(`onnxruntime-node/dist/${f}`)
  }
  const binRel = VOICE_RUNTIME_ENTRIES.bindingDir.replace(/^node_modules\//, '')
  for (const f of walk(join(nodeModules, ...binRel.split('/')))) {
    if (!(f in EXCLUDED_BINARIES)) add(`${binRel}/${f}`)
  }

  // onnxruntime-common: the CJS build only (its `exports` sends `require` there), with the
  // dist/cjs/package.json that marks the folder CommonJS.
  add('onnxruntime-common/package.json')
  addIfPresent('onnxruntime-common/LICENSE')
  for (const f of walk(join(nodeModules, 'onnxruntime-common', 'dist', 'cjs'))) {
    if (isRuntimeJs(f) || f === 'package.json') add(`onnxruntime-common/dist/cjs/${f}`)
  }

  // phonemizer: the CJS bundle the worker requires by path, not the ESM twin beside it.
  add('phonemizer/package.json')
  addIfPresent('phonemizer/LICENSE')
  add(VOICE_RUNTIME_ENTRIES.phonemizer.replace(/^node_modules\//, ''))
  return out
}

/** The packages' own name, version and license, read from their package.json files. */
export function thirdPartyNotices(nodeModules: string): PackEntry {
  const lines = [
    'Voice runtime pack for EQ Legends Companion CE (kaltinril/everquest-companion).',
    'Built by scripts/community/voice-pack.mts from the npm packages below; the files are theirs.',
    ''
  ]
  for (const name of ['onnxruntime-node', 'onnxruntime-common', 'phonemizer']) {
    const pkg = JSON.parse(readFileSync(join(nodeModules, name, 'package.json'), 'utf8')) as {
      version?: string
      license?: string
    }
    lines.push(`${name} ${pkg.version ?? '?'} - license ${pkg.license ?? '?'} - https://www.npmjs.com/package/${name}`)
  }
  lines.push(
    'Microsoft Visual C++ 2015-2022 x64 runtime (vcruntime140, vcruntime140_1, msvcp140, msvcp140_1,',
    'msvcp140_atomic_wait), 14.44, from Microsoft.VC.14.44.17.14.CRT.Redist.X64.base, deployed',
    'app-local beside onnxruntime_binding.node under the Visual Studio redistribution terms.',
    ''
  )
  return { name: 'THIRD_PARTY_NOTICES.txt', data: Buffer.from(lines.join('\n'), 'utf8') }
}

// ---- the zip writer --------------------------------------------------------------------------

/** 1980-01-01 00:00:00, the earliest DOS timestamp: date (year 0, month 1, day 1), time 0. */
const DOS_DATE = (0 << 9) | (1 << 5) | 1
const DOS_TIME = 0

/**
 * A plain single-disk zip of the entries, sorted by name, byte-for-byte reproducible.
 * Throws on duplicate names and on anything zipRead.ts would refuse (ZIP64-sized archives).
 */
export function writeZip(entries: readonly PackEntry[]): Buffer {
  const sorted = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const parts: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [i, entry] of sorted.entries()) {
    if (i > 0 && sorted[i - 1].name === entry.name) throw new Error(`duplicate pack entry ${entry.name}`)
    const name = Buffer.from(entry.name, 'utf8')
    const deflated = deflateRawSync(entry.data, { level: 9 })
    const method = deflated.length < entry.data.length ? 8 : 0
    const payload = method === 8 ? deflated : entry.data
    const crc = crc32(entry.data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x0403_4b50, 0)
    local.writeUInt16LE(20, 4) // version needed: 2.0 (deflate)
    local.writeUInt16LE(0, 6) // flags
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(payload.length, 18)
    local.writeUInt32LE(entry.data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28) // extra length
    parts.push(local, name, payload)

    const dir = Buffer.alloc(46)
    dir.writeUInt32LE(0x0201_4b50, 0)
    dir.writeUInt16LE(20, 4) // version made by: 2.0, MS-DOS attributes
    dir.writeUInt16LE(20, 6)
    dir.writeUInt16LE(0, 8)
    dir.writeUInt16LE(method, 10)
    dir.writeUInt16LE(DOS_TIME, 12)
    dir.writeUInt16LE(DOS_DATE, 14)
    dir.writeUInt32LE(crc, 16)
    dir.writeUInt32LE(payload.length, 20)
    dir.writeUInt32LE(entry.data.length, 24)
    dir.writeUInt16LE(name.length, 28)
    // extra, comment, disk start, internal and external attributes: all zero
    dir.writeUInt32LE(offset, 42)
    central.push(dir, name)
    offset += 30 + name.length + payload.length
  }
  const cd = Buffer.concat(central)
  if (sorted.length >= 0xff_ff || offset + cd.length >= 0xff_ff_ff_ff) {
    throw new Error('the pack would need ZIP64, which zipRead.ts refuses')
  }
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x0605_4b50, 0)
  eocd.writeUInt16LE(sorted.length, 8)
  eocd.writeUInt16LE(sorted.length, 10)
  eocd.writeUInt32LE(cd.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, cd, eocd])
}

/** The pack for these inputs: the runtime files, the VC++ DLLs beside the binding, the notices. */
export function packEntries(runtime: readonly PackEntry[], vcRuntime: readonly PackEntry[], notices: PackEntry): PackEntry[] {
  return [
    ...runtime,
    ...vcRuntime.map((f) => ({ name: `${VOICE_RUNTIME_ENTRIES.bindingDir}/${f.name}`, data: f.data })),
    notices
  ]
}
