// scripts/community/dev-route.mts — regenerate the Leveling guide's developer route
// (src/renderer/src/data/levelingDevRoute.json) from the developer's own logs, with the app's own
// code, so "Developer's route" and "My log" share one method (owner, 2026-11-29: "lower level
// stuff should match exactly").
//
//   node --max-old-space-size=8192 --import tsx scripts/community/dev-route.mts \
//     --parity engine/target/release/parity.exe --scratch <empty scratch dir> \
//     [--out src/renderer/src/data/levelingDevRoute.json] <log> [<log> ...]
//
// <log>: the character's archived `eqlog_<Char>_<server>_<from>_to_<to>.log.gz` files and its live
// `eqlog_<Char>_<server>.txt`, oldest first, read-only (one character only: no alts). Lines are
// streamed into pieces of about PIECE_XP experience lines (every progression column stays under
// its fold cap, so nothing ages out); a piece ends after a login line (a play session is never cut,
// and the login's absence stays in the piece that saw the logout) and at the end of each file (the
// app's own archive cuts). Each piece is folded by the engine (`parity --snapshots`); the pieces are
// joined by the app's archive merge rules and read once by `guideFromLog` at base rate (reincarnation
// penalty and XP events divided out), as My log is (devRouteLib.mts says why not one read per
// piece); crawls come from the completion column (`playerCrawls`). The JSON holds final rates only:
// no character name, no timestamps per row, no wishlist. The scratch pieces are deleted at the end.

import { spawnSync } from 'node:child_process'
import { createReadStream, createWriteStream, mkdirSync, readFileSync, rmSync, writeFileSync, type WriteStream } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { routeFromPieces, type FoldedPiece } from './devRouteLib.mjs'

/** Experience lines per piece before it ends at the next login: every progression column stays
 *  under its cap (15,000 left the witness column over its 20,000 on the owner's September group
 *  play; the script warns if any piece drops). */
const PIECE_XP = 6_000
const STAMP = /^\[\w{3} (\w{3} \d\d \d\d:\d\d:\d\d \d{4})\] (.*)$/
const LOGIN = 'Welcome to EverQuest'

interface Args {
  parity: string
  scratch: string
  out: string
  logs: string[]
}

function args(argv: string[]): Args {
  const a: Args = { parity: '', scratch: '', out: 'src/renderer/src/data/levelingDevRoute.json', logs: [] }
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i] ?? ''
    if (v === '--parity') a.parity = argv[++i] ?? ''
    else if (v === '--scratch') a.scratch = argv[++i] ?? ''
    else if (v === '--out') a.out = argv[++i] ?? a.out
    else a.logs.push(v)
  }
  if (a.parity === '' || a.scratch === '' || a.logs.length === 0) throw new Error('usage: dev-route.mts --parity <exe> --scratch <dir> [--out <json>] <log...>')
  return a
}

function lines(path: string): AsyncIterable<string> {
  const raw = createReadStream(path)
  return createInterface({ input: path.endsWith('.gz') ? raw.pipe(createGunzip()) : raw, crlfDelay: Infinity })
}

const stampOf = (line: string): number | null => {
  const m = STAMP.exec(line)
  return m ? Date.parse(m[1] ?? '') : null
}

/** The pieces being written: once a piece holds PIECE_XP experience lines, the first line of a new
 *  second after a login starts the next one. */
class PieceWriter {
  readonly paths: string[] = []
  private out: WriteStream | null = null
  private xp = 0
  private due = false
  last = -Infinity
  constructor(
    private readonly dir: string,
    private readonly who: string
  ) {}

  async write(line: string, ts: number): Promise<void> {
    if (this.out === null || (this.due && ts > this.last)) await this.next()
    this.out?.write(line + '\n')
    this.last = Math.max(this.last, ts)
    if (line.includes('] You gain ')) this.xp++
    if (this.xp >= PIECE_XP && line.includes(LOGIN)) this.due = true
  }

  private async next(): Promise<void> {
    await this.close()
    // parity reads the character from `eqlog_<Char>_<server>.<x>.txt`
    const path = join(this.dir, `eqlog_${this.who}.p${String(this.paths.length)}.txt`)
    this.paths.push(path)
    this.out = createWriteStream(path)
    this.xp = 0
    this.due = false
  }

  /** Ends the piece: the next line starts a new one. */
  async close(): Promise<void> {
    const out = this.out
    if (out !== null) await new Promise((r) => out.end(r))
    this.out = null
  }
}

/** Stream the logs into pieces; a later file's lines before the last stamp already written are skipped. */
async function split(a: Args, who: string): Promise<string[]> {
  mkdirSync(a.scratch, { recursive: true })
  const w = new PieceWriter(a.scratch, who)
  for (const log of a.logs) {
    const fileStart = w.last
    for await (const line of lines(log)) {
      const ts = stampOf(line)
      if (ts !== null && ts >= fileStart) await w.write(line, ts)
    }
    await w.close()
  }
  return w.paths
}

function fold(parity: string, piece: string): FoldedPiece {
  const json = `${piece}.json`
  const r = spawnSync(resolve(parity), [basename(piece), '--snapshots'], { cwd: join(piece, '..'), stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 2 ** 31 - 1 })
  if (r.status !== 0) throw new Error(`parity failed on ${piece}: ${String(r.error ?? r.status)}`)
  writeFileSync(json, r.stdout)
  const all = JSON.parse(readFileSync(json, 'utf8')) as { modules: Record<string, { id: string; snapshot: { state: unknown } }> }
  const m = new Map(Object.values(all.modules).map((x) => [x.id, x.snapshot.state]))
  const progression = m.get('progression') as { dropped?: number }
  // A piece whose columns hit a fold cap lost its oldest rows: lower PIECE_XP and rerun.
  if ((progression.dropped ?? 0) > 0) console.warn(`${basename(piece)}: ${String(progression.dropped)} rows aged out; lower PIECE_XP`)
  return { progression, leveling: m.get('leveling'), loot: m.get('loot') }
}

const day = (ts: number): string => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

async function main(): Promise<void> {
  const a = args(process.argv.slice(2))
  const who = /^eqlog_([^_]+_[^_.]+)/i.exec(basename(a.logs[0] ?? ''))?.[1] ?? 'Dev_server'
  const paths = await split(a, who)
  const { from, to, ...rows } = routeFromPieces(paths.map((p) => fold(a.parity, p)))
  const about = `Developer route: final per-level rates from the developer's own play, ${day(from)} to ${day(to)}, computed by the app's own Leveling guide code (scripts/community/dev-route.mts). Levels are base rate (reincarnation penalty and XP events divided out). levels:[zone, ding level, S|G, levels, active hours]; gold:[zone, level, S|G, active hours, pp coin+auto-sold, pp kept loot at its merchant sale, else best vendor]; motes:[zone, level, Major Potential looted, S|G (absent: no split, All only)]; dc:[zone, runs, avg minutes per run].`
  let text = `{\n  "about": ${JSON.stringify(about)}`
  for (const k of ['levels', 'gold', 'motes', 'dc'] as const) text += `,\n  "${k}": [\n${rows[k].map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]`
  writeFileSync(a.out, `${text}\n}\n`)
  for (const p of paths) {
    rmSync(p, { force: true })
    rmSync(`${p}.json`, { force: true })
  }
  console.log(`wrote ${a.out}: ${String(paths.length)} pieces, ${day(from)} to ${day(to)}, ${String(rows.levels.length)} level rows, ${String(rows.gold.length)} gold rows, ${String(rows.dc.length)} crawl zones`)
}

await main()
