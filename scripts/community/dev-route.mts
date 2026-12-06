// scripts/community/dev-route.mts — regenerate the Leveling guide's developer route
// (src/renderer/src/data/levelingDevRoute.json) from the developer's own logs, with the app's own
// code, so "Developer's route" and "My log" share one method (owner, 2026-11-29: "lower level
// stuff should match exactly").
//
//   node --max-old-space-size=8192 --import tsx scripts/community/dev-route.mts \
//     --parity engine/target/release/parity.exe --scratch <empty scratch dir> \
//     [--out src/renderer/src/data/levelingDevRoute.json] [--who "Dev 2"] <log> [<log> ...]
//
// `--who` names the route in the file's `about` ("Dev 2's route ... from Dev 2's own play"), never a
// character: Dev 1's Route is the developer's own log (the default words), Dev 2's Route a second
// player's (owner, 2026-12-06), written to `levelingDevRoute2.json`.
//
// <log>: the character's archived `eqlog_<Char>_<server>_<from>_to_<to>.log.gz` files and its live
// `eqlog_<Char>_<server>.txt`, oldest first, read-only (one character only: no alts). Lines are
// streamed into pieces of at most PIECE_XP experience lines (every progression column stays under
// its fold cap, so nothing ages out), each piece starting with the zone line it opens in. Each
// piece is folded by the engine (`parity --snapshots`), and `guideFromLog` (base rate: reincarnation
// penalty and XP events divided out, as the app does) runs over it with the WHOLE ding and AA
// history, measuring only the dings that lie inside the piece. Rows are summed across pieces;
// crawls come from the completion column (`playerCrawls`). The JSON holds final rates only: no
// character name, no timestamps per row, no wishlist. The scratch pieces are deleted at the end.

import { spawnSync } from 'node:child_process'
import { createReadStream, createWriteStream, mkdirSync, readFileSync, rmSync, writeFileSync, type WriteStream } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { guideFromLog } from '../../src/shared/levelingGuideLog'
import { keptPrices, type KeptPrices } from '../../src/shared/levelingGuideCoin'
import { playerCrawls } from '../../src/shared/levelingGuideClimbs'
import type { GuideMode } from '../../src/shared/levelingGuide'
import type { ProgressionSnap } from '../../src/shared/progressionTypes'
import type { AASpendEvent, LevelEvent, LootEvent } from '../../src/shared/types'

/** Experience lines per piece: every progression column stays under its cap (15,000 left the
 *  witness column over its 20,000 on the owner's September group play; the script warns if any piece drops). */
const PIECE_XP = 6_000
const STAMP = /^\[\w{3} (\w{3} \d\d \d\d:\d\d:\d\d \d{4})\] (.*)$/

interface Args {
  parity: string
  scratch: string
  out: string
  /** the route's name in `about`; '' for the developer's own */
  who: string
  logs: string[]
}

function args(argv: string[]): Args {
  const a: Args = { parity: '', scratch: '', out: 'src/renderer/src/data/levelingDevRoute.json', who: '', logs: [] }
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i] ?? ''
    if (v === '--parity') a.parity = argv[++i] ?? ''
    else if (v === '--scratch') a.scratch = argv[++i] ?? ''
    else if (v === '--out') a.out = argv[++i] ?? a.out
    else if (v === '--who') a.who = argv[++i] ?? ''
    else a.logs.push(v)
  }
  if (a.parity === '' || a.scratch === '' || a.logs.length === 0) throw new Error('usage: dev-route.mts --parity <exe> --scratch <dir> [--out <json>] [--who <route name>] <log...>')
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

/** The pieces being written: a new one starts past PIECE_XP experience lines, on a new second, with
 *  the zone line the player is in. */
class PieceWriter {
  readonly paths: string[] = []
  private out: WriteStream | null = null
  private xp = 0
  last = -Infinity
  private zoneLine = ''
  constructor(
    private readonly dir: string,
    private readonly who: string
  ) {}

  async write(line: string, ts: number): Promise<void> {
    if (this.out === null || (this.xp >= PIECE_XP && ts > this.last)) await this.next()
    this.out?.write(line + '\n')
    this.last = Math.max(this.last, ts)
    if (line.includes('] You gain ')) this.xp++
    if (line.includes('] You have entered ') && !line.includes('You have entered an area')) this.zoneLine = line
  }

  private async next(): Promise<void> {
    await this.close()
    // parity reads the character from `eqlog_<Char>_<server>.<x>.txt`
    const path = join(this.dir, `eqlog_${this.who}.p${String(this.paths.length)}.txt`)
    this.paths.push(path)
    this.out = createWriteStream(path)
    if (this.zoneLine !== '') this.out.write(this.zoneLine + '\n')
    this.xp = 0
  }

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
  }
  await w.close()
  return w.paths
}

interface Folded {
  snap: ProgressionSnap
  levels: LevelEvent[]
  spends: AASpendEvent[]
  loot: LootEvent[]
}

function fold(parity: string, piece: string): Folded {
  const json = `${piece}.json`
  const r = spawnSync(resolve(parity), [basename(piece), '--snapshots'], { cwd: join(piece, '..'), stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 2 ** 31 - 1 })
  if (r.status !== 0) throw new Error(`parity failed on ${piece}: ${String(r.error ?? r.status)}`)
  writeFileSync(json, r.stdout)
  const all = JSON.parse(readFileSync(json, 'utf8')) as { modules: Record<string, { id: string; snapshot: { state: unknown } }> }
  const m = new Map(Object.values(all.modules).map((x) => [x.id, x.snapshot.state]))
  const leveling = m.get('leveling') as { levels: LevelEvent[]; aaSpends: AASpendEvent[] }
  return { snap: m.get('progression') as ProgressionSnap, levels: leveling.levels, spends: leveling.aaSpends, loot: m.get('loot') as LootEvent[] }
}

type Sum = Map<string, (string | number)[]>
interface Sums {
  levels: Sum
  gold: Sum
  motes: Sum
  dc: Map<string, [number, number]>
}
const add = (sum: Sum, key: string, row: (string | number)[], from: number): void => {
  const cur = sum.get(key)
  if (cur === undefined) sum.set(key, [...row])
  else for (let i = from; i < row.length; i++) cur[i] = Number(cur[i]) + Number(row[i])
}
const round = (n: unknown, d: number): number => Math.round(Number(n) * 10 ** d) / 10 ** d
const day = (ts: number): string => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** One piece's rows added to the sums; the piece's span returned. */
function sumPiece(p: Folded & { path: string }, all: { dings: LevelEvent[]; spends: AASpendEvent[]; prices: KeptPrices }, sums: Sums): { from: number; to: number } {
  const from = Math.min(p.snap.expTs[0] ?? Infinity, p.snap.zoneStart[0] ?? Infinity)
  // A piece whose columns hit a fold cap lost its oldest rows: lower PIECE_XP and rerun.
  if (p.snap.dropped > 0) console.warn(`${basename(p.path)}: ${String(p.snap.dropped)} rows aged out; lower PIECE_XP`)
  const log = guideFromLog({ ...all, snap: p.snap, loot: p.loot, rate: 'base', window: { from, to: p.snap.lastTs } })
  for (const r of log.data.levels) add(sums.levels, `${r[0]}|${String(r[1])}|${r[2]}`, [...r], 3)
  for (const r of log.data.gold) add(sums.gold, `${r[0]}|${String(r[1])}|${r[2]}`, [...r], 3)
  // motes split by S|G (the mode at the loot), summed as [zone, level, S|G, count]
  for (const r of log.data.motes) add(sums.motes, `${r[0]}|${String(r[1])}|${String(r[3])}`, [r[0], r[1], r[3] ?? '', r[2]], 3)
  for (const [zone, runs, avg] of playerCrawls(p.snap, p.loot).rows) {
    const c = sums.dc.get(zone) ?? [0, 0]
    sums.dc.set(zone, [c[0] + runs, c[1] + runs * avg])
  }
  return { from, to: p.snap.lastTs }
}

async function main(): Promise<void> {
  const a = args(process.argv.slice(2))
  const who = /^eqlog_([^_]+_[^_.]+)/i.exec(basename(a.logs[0] ?? ''))?.[1] ?? 'Dev_server'
  const pieces = (await split(a, who)).map((p) => ({ path: p, ...fold(a.parity, p) }))
  const dings = pieces.flatMap((p) => p.levels).sort((x, y) => x.ts - y.ts)
  const spends = pieces.flatMap((p) => p.spends).sort((x, y) => x.ts - y.ts)
  // kept loot priced over the whole history: a loot sold to a merchant in a later piece keeps its sale
  const coin = (k: 'coinTs' | 'coinCopper' | 'coinSold'): (number | string)[] => pieces.flatMap((p) => p.snap[k] ?? [])
  const prices = keptPrices(
    { coinTs: coin('coinTs') as number[], coinCopper: coin('coinCopper') as number[], coinSold: coin('coinSold') as string[] },
    pieces.flatMap((p) => p.loot)
  )
  const sums: Sums = { levels: new Map(), gold: new Map(), motes: new Map(), dc: new Map() }
  let from = Infinity
  let to = -Infinity
  for (const p of pieces) {
    const span = sumPiece(p, { dings, spends, prices }, sums)
    from = Math.min(from, span.from)
    to = Math.max(to, span.to)
  }
  const { levels, gold, motes, dc } = sums
  const [route, whose] = a.who === '' ? ['Developer route', "the developer's"] : [`${a.who}'s route`, `${a.who}'s`]
  const about = `${route}: final per-level rates from ${whose} own play, ${day(from)} to ${day(to)}, computed by the app's own Leveling guide code (scripts/community/dev-route.mts). Levels are base rate (reincarnation penalty and XP events divided out). levels:[zone, ding level, S|G, levels, active hours]; gold:[zone, level, S|G, active hours, pp coin+auto-sold, pp kept loot at its merchant sale, else best vendor]; motes:[zone, level, Major Potential looted, S|G (absent: no split, All only)]; dc:[zone, runs, avg minutes per run].`
  const rows = {
    levels: [...levels.values()].filter((r) => Number(r[4]) > 0).map((r) => [r[0], r[1], r[2] as GuideMode, round(r[3], 3), round(r[4], 3)]),
    gold: [...gold.values()].filter((r) => Number(r[3]) > 0).map((r) => [r[0], r[1], r[2] as GuideMode, round(r[3], 3), round(r[4], 1), round(r[5], 1)]),
    // a row with no mode (none expected: the log always states one) is written unsplit, All only
    motes: [...motes.values()].map((r) => (r[2] === '' ? [r[0], r[1], r[3]] : [r[0], r[1], r[3], r[2] as GuideMode])),
    dc: [...dc].map(([zone, [n, minutes]]) => [zone, n, round(minutes / n, 1)])
  }
  let text = `{\n  "about": ${JSON.stringify(about)}`
  for (const k of ['levels', 'gold', 'motes', 'dc'] as const) text += `,\n  "${k}": [\n${rows[k].map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]`
  writeFileSync(a.out, `${text}\n}\n`)
  for (const p of pieces) {
    rmSync(p.path, { force: true })
    rmSync(`${p.path}.json`, { force: true })
  }
  console.log(`wrote ${a.out}: ${String(pieces.length)} pieces, ${day(from)} to ${day(to)}, ${String(rows.levels.length)} level rows, ${String(rows.gold.length)} gold rows, ${String(rows.dc.length)} crawl zones`)
}

await main()
