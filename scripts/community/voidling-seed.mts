// scripts/community/voidling-seed.mts — rebuild src/shared/voidlingSeed.json from the maintainer's own log history.
//
// The seed is the voidling spots one player's log found, shipped as app data so every player sees them before
// finding the voidlings themselves (owner 2026-12-11; the wiki's own words win once it has the spot).
//
//   node --import tsx scripts/community/voidling-seed.mts [--logs <Logs dir>] [--char <Name>_<server>] [--parity <path to parity binary>] [--out <file>]
//     [--cache <dir>] [--full]
//
// HOW: the REAL engine fold, not a regex. Every history file (companion-archive/*.log.gz, the live log, every
// `*.bak` beside it) is folded on its own by `engine/target/release/parity --snapshots`; the `voidlings` module's
// visits (`voidlings.rs`) are read out, deduped by zone + first timestamp (two archives can overlap), and grouped
// per zone, inside flag and raid. Nothing is copied: a `.gz` is unpacked into a temp folder for the length of its
// fold and deleted; the live log and the `.bak` are hard-linked (parity wants the `eqlog_<Name>_<server>.<tag>.txt`
// file name). The output holds NO character name, no chat, no other player's name, no log line: zone, raid boss,
// instance, `/loc`, two dates, a count. Build the parity binary first when it is stale: `cargo build --release -p parity`
// in engine/.
//
// INCREMENTAL (2026-12-15): each file's visits are kept in `--cache` (default
// `%LOCALAPPDATA%/everquest-companion-voidling-seed/<Name>_<server>`, outside the repo: it is the owner's play), keyed
// by the file's sha256 and the formula (FORMULA below, this script, voidlingSeedLib.mts, the time zone), so a run folds
// only the files that changed (the live log, a new archive), plus one kept file again as the probe
// (voidlingSeedLib.mts). The seed is the full run's, byte for byte. `--full` drops the cache and folds every file.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, linkSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createGunzip } from 'node:zlib'
import { buildSeed, type VoidlingVisit } from '../../src/shared/voidlingSeed'
import { engineFormula, type FormulaPattern } from './parityFormula.mjs'
import { readLines, readSources, type FoldedFile, type SeedSource } from './voidlingSeedLib.mjs'

/** The engine sources that decide a file's voidling visits: the parser and its data, the fold's own files (the event
 *  plumbing, the message table reader, announce, persist; not the other modules), the `voidlings` module and the
 *  `/loc` reader it calls, parity, the message table. The wiki data the binary embeds is left to the probe. */
const FORMULA: FormulaPattern[] = [
  'engine/crates/eqlog/',
  /^engine\/crates\/fold\/src\/[^/]+\.rs$/,
  'engine/crates/fold/src/modules/voidlings.rs',
  'engine/crates/fold/src/modules/gaps_locs.rs',
  'engine/crates/parity/',
  'src/main/data/messageOverlay.baseline.json'
]

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name)
  return i < 0 ? undefined : process.argv[i + 1]
}

const logs = arg('--logs') ?? 'C:/Users/Public/Daybreak Game Company/Installed Games/EverQuest Legends/Logs'
// the repo root is two folders above this file; a worktree with no engine build falls back to the main clone's
// (the worktree's own .git file points at it: <main>/.git/worktrees/<name>)
const root = resolve(import.meta.dirname, '../..')
const exe = 'engine/target/release/parity' + (process.platform === 'win32' ? '.exe' : '')
const mainClone = (): string | undefined => {
  const g = join(root, '.git')
  if (!existsSync(g) || statSync(g).isDirectory()) return undefined
  const m = /gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees/i.exec(readFileSync(g, 'utf8'))
  return m === null ? undefined : m[1]
}
const main = mainClone()
const parity = arg('--parity') ?? [join(root, exe), ...(main === undefined ? [] : [join(main, exe)])].find((p) => existsSync(p)) ?? join(root, exe)
const out = arg('--out') ?? resolve('src/shared/voidlingSeed.json')
if (!existsSync(parity)) throw new Error(`no parity binary at ${parity}: build it with \`cargo build --release -p parity\` in engine/`)
// a binary older than the engine's sources would fold with stale rules: stop rather than write a stale seed
const newestSource = (dir: string): number =>
  readdirSync(dir, { withFileTypes: true }).reduce((m, d) => (d.name === 'target' ? m : Math.max(m, d.isDirectory() ? newestSource(join(dir, d.name)) : d.name.endsWith('.rs') ? statSync(join(dir, d.name)).mtimeMs : 0)), 0)
const engineDir = join(parity.includes('target') ? resolve(parity, '../../..') : join(root, 'engine'), 'crates')
if (!arg('--parity') && existsSync(engineDir) && newestSource(engineDir) > statSync(parity).mtimeMs) {
  throw new Error(`${parity} is older than the engine sources in ${engineDir}: run \`cargo build --release -p parity\` in engine/ first (there is no build script)`)
}

const who = arg('--char') ?? 'Drywrought_oggok' // <Name>_<server>: the log files are eqlog_<Name>_<server>*
const live = `eqlog_${who}.txt`
if (!existsSync(join(logs, live))) throw new Error(`no ${live} in ${logs}`)
const archive = join(logs, 'companion-archive')
const sources: SeedSource[] = [
  ...(existsSync(archive) ? readdirSync(archive).filter((f) => f.startsWith(`eqlog_${who}_`) && f.endsWith('.log.gz')).sort().map((f) => ({ path: join(archive, f), gz: true })) : []),
  ...readdirSync(logs).filter((f) => f.endsWith('.bak') && f.startsWith(`eqlog_${who}`)).sort().map((f) => ({ path: join(logs, f), gz: false })),
  { path: join(logs, live), gz: false }
]

const t0 = performance.now()
const tmp = mkdtempSync(join(tmpdir(), 'voidling-seed-'))
let part = 0
/** One history file through the engine on its own: its time zone and the `voidlings` module's visits. */
async function fold(s: SeedSource): Promise<FoldedFile> {
  const named = join(tmp, `eqlog_${who}.part${String(part++)}.txt`)
  if (s.gz) await pipeline(createReadStream(s.path), createGunzip(), createWriteStream(named))
  else linkSync(s.path, named)
  const r = spawnSync(parity, [named, '--snapshots'], { encoding: 'utf8', maxBuffer: 1 << 30 })
  rmSync(named, { force: true })
  if (r.status !== 0) throw new Error(`parity failed on ${s.path}: ${r.stderr.slice(0, 300)}`)
  const snap = JSON.parse(r.stdout) as { meta: { tz: string }; modules: Record<string, { id: string; snapshot: { state: unknown } }> }
  const mod = Object.values(snap.modules).find((m) => m.id === 'voidlings')
  return { tz: snap.meta.tz, rows: (mod?.snapshot.state ?? []) as VoidlingVisit[] }
}

/** What the kept folds depend on; another value folds every file again. */
const own = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
const version = createHash('sha256')
  .update(JSON.stringify({ script: own('./voidling-seed.mts'), lib: own('./voidlingSeedLib.mts'), who, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, engine: engineFormula(parity, FORMULA) }))
  .digest('hex')
const cache = arg('--cache') ?? join(process.env.LOCALAPPDATA ?? join(homedir(), '.cache'), 'everquest-companion-voidling-seed', who)
let result: Awaited<ReturnType<typeof readSources>>
try {
  result = await readSources({ sources, cache, version, fold, full: process.argv.includes('--full') })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

const visits = result.files.flatMap((f) => f.rows)
const seed = buildSeed(visits, result.files.at(-1)?.tz ?? '')
writeFileSync(out, JSON.stringify(seed, null, 2) + '\n')
console.log(readLines(sources, result.files).join('\n'))
console.log(`${String(visits.length)} visits read, ${String(seed.visits)} after dedupe, ${String(seed.entries.length)} spots -> ${out}`)
const { folded, probe } = result.stats
console.log(`folded ${String(folded)} of ${String(sources.length)} files (cache ${cache}), probe ${probe}: ${((performance.now() - t0) / 1000).toFixed(1)} s`)
