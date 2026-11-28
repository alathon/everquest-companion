// Build the natural voice's runtime pack, and fetch the Kokoro files for the fork's mirror.
// Builds and prints; NEVER uploads.
//
//   npm run voice:pack              build .voice-pack/out/<VOICE_RUNTIME_PACK.name>
//   npm run voice:pack -- --model   download the two Kokoro files from upstream into .voice-pack/model/
//
// WHAT THE PACK IS (pinned.ts, "the voice runtime pack"): onnxruntime-node, onnxruntime-common and
// phonemizer as `node_modules/...`, taken from THIS tree's installed node_modules (run `npm ci`
// first so they are exactly the lockfile's), plus the five Visual C++ runtime DLLs beside the
// binding, taken byte-exact out of Microsoft's pinned `.vsix` (downloaded once into
// .voice-pack/cache/, sha256-checked, through the app's own downloader).
//
// The output is reproducible (voicePackLib.mts): the same node_modules give the same sha256, so
// the printed sha256 can be compared with VOICE_RUNTIME_PACK in pinned.ts. When they differ (a
// new onnxruntime or phonemizer), the printout says what to pin and which release to create.
//
// PUBLISHING IS THE OWNER'S ACT, by hand, with the commands this prints and
// docs/community/agent/VOICE_PACK.md. Voice releases are pre-releases created with
// `--latest=false`: the updater reads `releases/latest/download/`, and a voice release marked
// latest would stop every install's updates.

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  KOKORO_ASSETS,
  KOKORO_RELEASE_TAG,
  KOKORO_UPSTREAM_BASE,
  VC_REDIST_PAYLOAD,
  VC_RUNTIME_FILES,
  VOICE_RUNTIME_PACK,
  VOICE_RUNTIME_TAG,
  VOICE_RUNTIME_VERSIONS
} from '../../src/main/speech/pinned'
import { provisionAssets } from '../../src/main/speech/provision'
import { collectRuntimeFiles, extractVcRuntime, packEntries, thirdPartyNotices, writeZip } from './voicePackLib.mjs'

const REPO = 'kaltinril/everquest-companion'
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const WORK = join(ROOT, '.voice-pack')

function fail(message: string): never {
  console.error(`voice-pack: ${message}`)
  process.exit(1)
}

const mb = (bytes: number): string => `${(bytes / 1_048_576).toFixed(1)} MB`

/** The installed version of a package, from its own package.json. */
function installedVersion(name: string): string {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'node_modules', name, 'package.json'), 'utf8')) as { version: string }
  return pkg.version
}

/** The installed packages must be the versions the pack's name, tag and pin say. */
function checkVersions(): void {
  const declared = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  const deps = { ...declared.dependencies, ...declared.devDependencies }
  const want: [string, string][] = [
    ['onnxruntime-node', VOICE_RUNTIME_VERSIONS.onnxruntime],
    ['onnxruntime-common', VOICE_RUNTIME_VERSIONS.onnxruntime],
    ['phonemizer', VOICE_RUNTIME_VERSIONS.phonemizer]
  ]
  for (const [name, version] of want) {
    const got = installedVersion(name)
    if (got !== version) fail(`${name} ${got} is installed, VOICE_RUNTIME_VERSIONS says ${version} (pinned.ts); run npm ci, or update the pin`)
    if (name !== 'onnxruntime-common' && deps[name] !== version) {
      fail(`package.json pins ${name} ${deps[name] ?? 'nothing'}, VOICE_RUNTIME_VERSIONS says ${version}`)
    }
  }
}

async function buildPack(): Promise<void> {
  checkVersions()
  const cache = join(WORK, 'cache')
  const fetched = await provisionAssets({ userData: WORK, dir: cache, assets: [VC_REDIST_PAYLOAD] })
  if (!fetched.ok) fail(`could not fetch the VC++ payload: ${fetched.message ?? fetched.reason}`)
  const vc = extractVcRuntime(readFileSync(join(cache, VC_REDIST_PAYLOAD.name)), VC_RUNTIME_FILES)
  if ('error' in vc) fail(vc.error)

  const nodeModules = join(ROOT, 'node_modules')
  const entries = packEntries(collectRuntimeFiles(nodeModules), vc.files, thirdPartyNotices(nodeModules))
  const zip = writeZip(entries)
  const outDir = join(WORK, 'out')
  mkdirSync(outDir, { recursive: true })
  const out = join(outDir, VOICE_RUNTIME_PACK.name)
  writeFileSync(out, zip)
  const sha256 = createHash('sha256').update(zip).digest('hex')

  const unpacked = entries.reduce((n, e) => n + e.data.length, 0)
  console.log(`\n${VOICE_RUNTIME_PACK.name}`)
  for (const e of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    console.log(`  ${String(e.data.length).padStart(10)}  ${e.name}`)
  }
  console.log(`\n  files:    ${entries.length}, unpacked ${mb(unpacked)} (${unpacked} bytes)`)
  console.log(`  archive:  ${out}`)
  console.log(`  bytes:    ${zip.length} (${mb(zip.length)})`)
  console.log(`  sha256:   ${sha256}`)

  const matches = sha256 === VOICE_RUNTIME_PACK.sha256 && zip.length === VOICE_RUNTIME_PACK.bytes
  console.log(
    matches
      ? '\n  MATCHES the pin in src/main/speech/pinned.ts (VOICE_RUNTIME_PACK).'
      : `\n  DIFFERS from the pin. Set VOICE_RUNTIME_PACK in src/main/speech/pinned.ts to:\n` +
          `    sha256: '${sha256}',\n    bytes: ${zip.length.toLocaleString('en-US').replace(/,/g, '_')}`
  )
  console.log(
    `\nTo publish it (the owner's act; never "latest", never a full release; run in this checkout):\n\n` +
      `  gh release create ${VOICE_RUNTIME_TAG} --repo ${REPO} --target main_community \\\n` +
      `    --prerelease --latest=false \\\n` +
      `    --title "Voice runtime pack (onnxruntime-node ${VOICE_RUNTIME_VERSIONS.onnxruntime}, phonemizer ${VOICE_RUNTIME_VERSIONS.phonemizer})" \\\n` +
      `    --notes "Downloaded by the app when a player turns on the natural voice. Not an app release. sha256 ${sha256}" \\\n` +
      `    .voice-pack/out/${VOICE_RUNTIME_PACK.name}\n`
  )
}

async function fetchModel(): Promise<void> {
  const dir = join(WORK, 'model')
  const upstream = KOKORO_ASSETS.map((a) => ({ ...a, url: `${KOKORO_UPSTREAM_BASE}/${a.name}` }))
  const result = await provisionAssets({ userData: WORK, dir, assets: upstream })
  if (!result.ok) fail(`could not fetch the Kokoro files: ${result.message ?? result.reason}`)
  console.log(`\nKokoro files, verified against the pins in src/main/speech/pinned.ts:`)
  for (const a of KOKORO_ASSETS) console.log(`  ${a.name}  ${a.bytes} bytes  sha256 ${a.sha256}`)
  console.log(
    `\nTo publish the mirror (the owner's act; never "latest", never a full release):\n\n` +
      `  gh release create ${KOKORO_RELEASE_TAG} --repo ${REPO} --target main_community \\\n` +
      `    --prerelease --latest=false \\\n` +
      `    --title "Voice model (Kokoro-82M v1.0 int8, mirror)" \\\n` +
      `    --notes "Byte-identical mirror of thewh1teagle/kokoro-onnx model-files-v1.0 (Apache-2.0 model, MIT kokoro-onnx). Downloaded by the app when a player turns on the natural voice. Not an app release." \\\n` +
      KOKORO_ASSETS.map((a) => `    .voice-pack/model/${a.name}`).join(' \\\n') +
      '\n'
  )
}

if (process.argv.includes('--model')) await fetchModel()
else await buildPack()
