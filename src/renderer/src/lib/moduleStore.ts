// moduleStore — ONE held snapshot per module, ONE fetch per push, ONE listener for the whole app.
//
// ── WHAT THIS REPLACES, AND WHAT IT COST (JOS-510 item 1) ─────────────────────────────────────
//
// `useModule` used to be self-contained: every hook INSTANCE opened its own `module:changed`
// listener, ran its own `module:getSnapshot` round trip, and held its own copy of the reply in its
// own `useState`. That is correct and it does not scale with the number of readers, which is the
// only axis this app grows on. Measured at the time this was written: 33 live `useModule` call
// sites, and they are not spread evenly — `character` has 7, `progression` 6, `loot` 4. So ONE
// engine push on the character module meant seven IPC round trips, seven decoded replies, seven
// distinct state objects, and seven `setState`s, to describe one fact.
//
// It also made reference equality useless downstream. Seven readers of one module held seven
// different objects for the same state, so a `React.memo` or a `useMemo` keyed on a snapshot could
// never bail out on identity even when nothing had changed. Fixing the fan-out and fixing the
// identity are the same fix, which is why this file is one thing and not two.
//
// ── THE SHAPE ─────────────────────────────────────────────────────────────────────────────────
//
// A module-level `Map` keyed by module id. Each entry holds:
//
//   * THE SNAPSHOT — one object, handed to every subscriber of that module BY IDENTITY. Two hooks
//     reading `character` receive the same object, so `Object.is` means what a caller assumes.
//   * THE CURSOR (`seq`) the held snapshot is at, and `pendingSeq`, the newest cursor heard while
//     a fetch was in flight. Both are `useModule`'s own arithmetic, moved rather than redesigned.
//   * A `Set` of subscriber callbacks. Its SIZE is also the answer to "is anyone watching this
//     module", which is what lets an unwatched module cost zero IPC.
//
// The bridge listeners belong to the STORE, not to a hook: one `onModuleChanged` and one
// `onCharacter` for the whole window, attached when the first subscriber anywhere arrives.
//
// ── THE THREE CONTRACTS THAT WERE PRESERVED EXACTLY ───────────────────────────────────────────
//
//   1. `null` IS THE HONEST LOADING/UNAVAILABLE STATE. It always meant "no state yet"; since the
//      TypeScript fold was deleted it also means "the engine has nothing to say for this module" —
//      no engine on this launch, still folding, on another log. There is no fallback left to paper
//      over that (ruling 12), so a reply of `null` is STORED as null rather than being smoothed
//      into an empty value. Call sites that coalesce with `??` are choosing to draw the empty
//      shape; call sites that pass `null` through draw a loading state. Unchanged either way.
//   2. SUBSCRIBE BEFORE HYDRATE. `subscribe()` puts the callback in the Set BEFORE it starts any
//      fetch, so a cursor arriving during the very first round trip cannot be missed. The buffer
//      that made that safe is `pendingSeq`, and it terminates for the reason it always did: a
//      re-fetch answers at or past the cursor that provoked it.
//   3. THE `onCharacter` RE-HYDRATE. Main pushes `onCharacter` once state is fully rebuilt, and
//      the world behind every held snapshot is then gone. The store is CLEARED — every subscriber
//      is told, and reads `null`, which is the true answer for that instant — and every watched
//      module is asked again immediately. A `generation` counter discards the replies that were
//      already in flight for the character nobody is looking at any more.
//
// ── WHY NOTHING IS CACHED ACROSS A GAP IN SUBSCRIBERS ─────────────────────────────────────────
//
// Two different situations, two different answers, and the difference is whether the store still
// has a listener on the bridge:
//
//   * ONE MODULE loses its last reader (a tab unmounts). The store is still listening, so it can
//     still hear that module's cursor move — it just declines to spend IPC on a module nobody is
//     reading, and marks the entry `stale` instead. A later reader gets the cached snapshot for
//     its first paint AND a fresh fetch, which is strictly better than the flash of `null` the
//     old per-hook version produced on every remount.
//   * THE WHOLE STORE loses its last reader. The listeners come off, so nothing can record that
//     anything went stale, and therefore nothing cached may be trusted afterwards. The store is
//     emptied. A cache whose invalidation channel is closed is not a cache.
//
// ── THE FLUSH IS FRAME-COALESCED, AND THE TIMER IS NOT A BELT-AND-BRACES (integrator, JOS-510) ─
//
// One engine beat routinely announces several modules at once, and a single module's cursor can
// move more than once inside one animation frame. A push therefore does not fetch: it marks the
// module DIRTY and arms ONE flush, and the flush fetches every dirty module together. Three pushes
// inside a frame are one batch and one notification per subscriber, not three of each.
//
// The flush is armed on `requestAnimationFrame` AND on a timer, whichever fires first, and the
// timer is load-bearing rather than defensive: THIS REPO HAS ALREADY MEASURED THAT rAF CAN BE
// THROTTLED TO NOTHING IN A WINDOW THAT IS NEVER COMPOSITED (AGENTS.md, the `nextFrames` trap in
// the e2e vocabulary), and the same is true of a minimized window and of one closed to the tray
// while alerts keep firing. A store that only woke on rAF would simply stop delivering data to
// those windows. Arming both — rather than checking `document.visibilityState` when scheduling —
// is what also covers the window that becomes hidden AFTER the flush was armed, which no
// check-at-schedule-time can. The floor is two frames so that a window which IS compositing
// always flushes on its own frame boundary and the timer stays the fallback it is named as.
//
// ── A HELD READER (efficiency review 2026-12-03, "Wiki Gaps overlay feed") ────────────────────
//
// A subscriber may say how often it wants a moved module re-read (`holdMs`). The overlay's
// background Gaps copy held its DERIVATION to once per 15 s, but its four reads still went out on
// every cursor (gaps alone is ~1.9 MB merged). A cursor now re-reads at once only when some reader
// of that module takes every push (hold 0, every `useModule`); while only held readers are left
// the re-read waits until the shortest hold has passed since the last read, and one re-read
// answers every cursor heard meanwhile. A hold-0 reader arriving over a held cursor re-reads at
// once, as a new reader over a stale entry always has.
//
// ── ONE MODULE READS ANOTHER'S CLOCK (efficiency review 2026-12-03 #2) ────────────────────────
//
// `progression`'s cursor no longer moves when only its `lastTs` does: the engine announces that on
// `logClock`, a few bytes, so a clock tick is not a 0.6-3.2 MB re-fetch. A reader of `progression`
// still gets a `lastTs` that keeps up: subscribing to it also subscribes to the clock, and the held
// snapshot is handed out with the clock put back (`withLogClock`), one object per (snapshot, clock)
// pair, so identity still means what the contract above says and every reader sees the same one.
// It is a layer over the store (`withClocks`), so nothing above it had to change.
//
// ── ONE MORE ASK AFTER AN EMPTY REPLY (owner 2026-12-05: "sure ask once more") ────────────────
//
// A read main gave up on (10 s) answers null and moves no cursor, so a reader that stays on its tab
// over a quiet log used to wait for that module's next line. Now a read that came back with no
// snapshot, or threw, asks once more by itself `READ_REASK_MS` later (shared/readReask.ts has the
// rule and the number). A cursor, a new reader, a world change or a character switch that asks first
// answers it instead; the last reader leaving drops it; the re-ask's own empty answer asks nothing.

import { MODULE_WORLD_CHANGED } from '../../../shared/types'
import type { CharacterRef, ModuleChanged, ModuleSnapshot } from '../../../shared/types'
import { createLootFrameReader, LOOT_MODULE, type LootFrame, type LootMark } from '../../../shared/lootFrame'
import { clockOf, withLogClock } from '../../../shared/progressionSettle'
import { createReadReask, type ReadReask } from '../../../shared/readReask'

/**
 * The three bridge members this store needs. Declared structurally rather than as `typeof
 * window.eq` so the store can be constructed over a fake in a unit test — which is the whole
 * reason the app's singleton is assembled in `useModule.ts` and not here.
 */
export interface ModuleBridge {
  getModuleSnapshot: (moduleId: string) => Promise<ModuleSnapshot | null>
  /** The loot ledger as what this window lacks (shared/lootFrame.ts). Absent: it is read whole. */
  getLootFrame?: (known: LootMark | null) => Promise<LootFrame | null>
  onModuleChanged: (cb: (c: ModuleChanged) => void) => () => void
  onCharacter: (cb: (c: CharacterRef | null) => void) => () => void
}

/**
 * What a subscriber does with the store: watch one module, and read what it holds.
 *
 * BOTH MEMBERS ARE DELIBERATELY UNTYPED IN THE SNAPSHOT (`unknown`, not a type parameter). A store
 * keyed by a runtime string cannot know what any module's state IS, and saying otherwise with a
 * generic would be this file inventing a claim it cannot check — the parameter would appear once,
 * in a return position, which is the definition of a lie the compiler will happily tell. Naming
 * the shape is `useModule`'s job, at the one call site that knows the module id as a literal.
 */
export interface ModuleStore {
  /** Register `onChange` for one module. Hydrates if nothing trustworthy is held. Returns the
   *  unsubscribe, which is idempotent. `holdMs` (default 0, every push) is how often a moved
   *  module is re-read for this reader at most (the header, "A held reader"). */
  subscribe: (moduleId: string, onChange: () => void, holdMs?: number) => () => void
  /** The held snapshot, or `null` — contract 1. Stable by identity between notifications. */
  getSnapshot: (moduleId: string) => unknown
}

interface Entry {
  /** The one object every subscriber of this module reads. `null` is loading/unavailable. */
  snapshot: unknown
  /** The cursor `snapshot` is at. -1 until the first snapshot lands. */
  seq: number
  /** The newest cursor heard while a fetch was in flight; -1 when there is none. */
  pendingSeq: number
  hydrated: boolean
  fetching: boolean
  /** The cursor moved while nobody was watching, or the reply was no snapshot: the next reader
   *  is served what is held, and asks again. */
  stale: boolean
  /** Each subscriber, and the hold it asked for (0 takes every push: the header, "A held reader"). */
  subs: Map<() => void, number>
  /** When the last read of this module was started; -Infinity before the first. */
  readAt: number
  /** The held re-read's cancel, while one is armed. */
  heldTimer: (() => void) | null
  /** The one more ask after an empty reply (the header, "One more ask"). */
  reask: ReadReask
}

/**
 * ONE frame. The header says why this is a FLOOR and not the schedule.
 *
 * It was two frames on the theory that a compositing window should always reach its rAF first and
 * the timer should stay visibly a fallback. That reasoning had the cost backwards: the windows that
 * take this path are precisely the ones where rAF never fires at all — a minimized window, one
 * closed to the tray with alerts still firing, and EVERY e2e launch — so for them the floor is not
 * a fallback, it is the whole schedule, and doubling it doubled their latency to no end. Bursts
 * still coalesce either way: cursors that arrive in one IPC batch are all marked dirty inside the
 * same task, before any timer scheduled during it can fire.
 */
const FRAME_FLOOR_MS = 16

/**
 * The globals the default scheduler arms, declared structurally on purpose: the guarded
 * `requestAnimationFrame` may genuinely not exist (a unit test, a worker), and spelling it this
 * way keeps this file typechecking in a project with no DOM lib instead of needing one.
 */
interface FrameGlobals {
  requestAnimationFrame?: (cb: () => void) => number
  cancelAnimationFrame?: (handle: number) => void
}

/**
 * Run `run` on the next animation frame, or on the floor timer if that comes first — see the
 * header. Exported so the arm that matters for a hidden window can be tested rather than assumed.
 */
export function scheduleFrame(run: () => void): void {
  const frames = globalThis as FrameGlobals
  let fired = false
  let raf: number | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  const fire = (): void => {
    if (fired) return
    fired = true
    if (raf !== null) frames.cancelAnimationFrame?.(raf)
    if (timer !== null) clearTimeout(timer)
    run()
  }
  timer = setTimeout(fire, FRAME_FLOOR_MS)
  raf = frames.requestAnimationFrame?.(fire) ?? null
}

/** What a held reader's re-read waits on: a clock, and a one-shot timer that returns its cancel. */
export interface HeldClock {
  now: () => number
  after: (ms: number, run: () => void) => () => void
}

const realClock: HeldClock = {
  now: () => Date.now(),
  after: (ms, run) => {
    const t = setTimeout(run, ms)
    return () => {
      clearTimeout(t)
    }
  }
}

/** The entry bookkeeping, at module scope so `createModuleStore` stays inside the measured
 *  `max-lines-per-function` ceiling — these five touch one entry and nothing else. */
function entryFor(
  entries: Map<string, Entry>,
  id: string,
  clock: HeldClock,
  /** The store's read, for the entry's one more ask (the header, "One more ask"). */
  read: (id: string, again: boolean) => void
): Entry {
  const held = entries.get(id)
  if (held) return held
  const fresh: Entry = {
    snapshot: null,
    seq: -1,
    pendingSeq: -1,
    hydrated: false,
    fetching: false,
    stale: false,
    subs: new Map(),
    readAt: Number.NEGATIVE_INFINITY,
    heldTimer: null,
    // Asked only while someone reads it and no read is out (one fetch for N readers).
    reask: createReadReask(() => {
      if (fresh.subs.size > 0 && !fresh.fetching) read(id, true)
    }, clock.after)
  }
  entries.set(id, fresh)
  return fresh
}

/** Copied before iterating: a subscriber may unsubscribe from inside its own notification. */
function notify(entry: Entry): void {
  for (const cb of [...entry.subs.keys()]) cb()
}

/** The shortest hold among this module's readers: 0 when any takes every push. */
function holdOf(entry: Entry): number {
  let hold = Number.POSITIVE_INFINITY
  for (const ms of entry.subs.values()) hold = Math.min(hold, ms)
  return hold === Number.POSITIVE_INFINITY ? 0 : hold
}

/** Drop the held re-read, if one is armed. */
function cancelHeld(entry: Entry): void {
  entry.heldTimer?.()
  entry.heldTimer = null
}

/** Drop both timers: the held re-read and the one more ask after an empty reply. */
function dropTimers(entry: Entry): void {
  cancelHeld(entry)
  entry.reask.cancel()
}

/** A reader leaves; false if it had already. Its module's last reader takes the one more ask. */
function leave(entry: Entry, onChange: () => void): boolean {
  if (!entry.subs.delete(onChange)) return false
  if (entry.subs.size === 0) entry.reask.cancel()
  return true
}

/** Take a reply. NO SNAPSHOT IS AN ANSWER, and it is the engine-absent one (contract 1): nothing
 *  is held and nothing is invented, and the cursor is left where it was — a null reply reports
 *  none. The view draws its loading/unavailable state until a cursor or a rebuild says to re-ask.
 *  AND IT IS LEFT STALE (fork #9), so the next READER asks again: a read that timed out after
 *  go-live answers null and moves no cursor, and a tab reopened over it would otherwise ask
 *  nothing until that module's next line in the log. The store itself asks once more, later
 *  (the header, "One more ask"); after that, nothing without a cursor or a new reader. */
function absorb(entry: Entry, snap: ModuleSnapshot | null): void {
  entry.fetching = false
  entry.hydrated = true
  entry.snapshot = snap ? snap.state : null
  entry.stale = snap === null
  if (snap) entry.seq = snap.seq
  // Armed here, before the readers are told; a cursor heard meanwhile wants its own read and drops it.
  entry.reask.settled(snap === null && entry.subs.size > 0)
}

/** A fetch that threw settles like an empty answer, marked stale, so a later cursor or reader
 *  asks again instead of buffering behind a fetch that will never land. */
function abandon(entry: Entry): void {
  entry.fetching = false
  entry.hydrated = true
  entry.stale = true
  entry.reask.settled(entry.subs.size > 0)
}

/** A read of this entry goes out at `now`: whatever was pending or held is answered by it, the
 *  one more ask included. `again`: this read IS that ask. */
function startRead(entry: Entry, now: number, again: boolean): void {
  cancelHeld(entry)
  entry.reask.sent(again)
  entry.fetching = true
  entry.stale = false
  entry.pendingSeq = -1
  entry.readAt = now
}

/** Buffer the newest cursor heard while a fetch was in flight — contract 2. */
function noteCursor(entry: Entry, seq: number): void {
  if (seq > entry.pendingSeq) entry.pendingSeq = seq
}

/** A moved cursor wants a re-read: `read` now, or once the readers' shortest hold has passed
 *  since the last read (the header, "A held reader"). One armed re-read answers every cursor, and
 *  the one more ask after an empty reply waits on it no longer (the header, "One more ask"). */
function wantRead(entry: Entry, clock: HeldClock, read: () => void): void {
  entry.reask.cancel()
  const hold = holdOf(entry)
  const wait = entry.readAt + hold - clock.now()
  if (hold <= 0 || wait <= 0) {
    cancelHeld(entry)
    read()
    return
  }
  entry.stale = true
  entry.heldTimer ??= clock.after(wait, () => {
    entry.heldTimer = null
    if (entry.stale && !entry.fetching && entry.subs.size > 0) read()
  })
}

/** Does a new reader of this entry read it now? Not while a read is out (one fetch for N readers),
 *  and not a held reader joining a held re-read already armed (the header, "A held reader"). */
function readsOnJoin(entry: Entry, holdMs: number): boolean {
  if (entry.fetching || (entry.heldTimer !== null && holdMs > 0)) return false
  return !entry.hydrated || entry.stale
}

/** The world-changed frame: every watched module is read again, every unwatched one goes stale. */
function rereadWatched(entries: Map<string, Entry>, read: (id: string) => void): void {
  for (const [id, entry] of entries) {
    entry.fetching = false
    dropTimers(entry)
    if (entry.subs.size > 0) read(id)
    else entry.stale = true
  }
}

/**
 * Is ANY module being read right now? DERIVED from the subscriber Sets rather than kept as a
 * counter beside them, and the difference is worth the loop: a counter is a second source of truth
 * for the same fact, and the failure mode when it drifts is not a leak but a store that has
 * DETACHED from the bridge while readers are still mounted — data that silently stops updating,
 * with nothing in the app saying so. Twenty-odd modules make this loop free, and it cannot
 * disagree with the thing it is counting.
 */
function watched(entries: Map<string, Entry>): boolean {
  for (const entry of entries.values()) {
    if (entry.subs.size > 0) return true
  }
  return false
}

/** Everything held stops describing the world (a character switch). */
function resetEntry(entry: Entry): void {
  dropTimers(entry)
  entry.snapshot = null
  entry.seq = -1
  entry.pendingSeq = -1
  entry.hydrated = false
  entry.fetching = false
  entry.stale = false
}

/** Build a store over one bridge and one scheduler: the held store, with the clocks over it. */
export function createModuleStore(deps: {
  bridge: ModuleBridge
  schedule: (run: () => void) => void
  /** Passed to the held store (its header): fakes in the unit. */
  clock?: HeldClock
}): ModuleStore {
  return withClocks(createHeldStore(deps))
}

/** A clocked module's held snapshot with its clock put back, and the two it was made from. */
interface Clocked {
  base: unknown
  clock: unknown
  out: unknown
}

/**
 * The header's clock section: a reader of a clocked module (`clockOf`) also watches its clock, and
 * is handed the held snapshot with the clock put back, the same object until either moves.
 */
function withClocks(store: ModuleStore): ModuleStore {
  const clocked = new Map<string, Clocked>()
  return {
    subscribe(moduleId, onChange, holdMs) {
      const off = store.subscribe(moduleId, onChange, holdMs)
      // The clock after the module, so the module's own fetch is still the first one asked; under
      // the same hold, so a held reader's clock waits with it.
      const clockId = clockOf(moduleId)
      const offClock = clockId === null ? null : store.subscribe(clockId, onChange, holdMs)
      return () => {
        off()
        offClock?.()
        // The store let go of everything held: so does this.
        if (store.getSnapshot(moduleId) === null) clocked.delete(moduleId)
      }
    },
    getSnapshot(moduleId) {
      const base = store.getSnapshot(moduleId)
      const clockId = clockOf(moduleId)
      if (clockId === null) return base
      const clock = store.getSnapshot(clockId)
      const held = clocked.get(moduleId)
      if (held !== undefined && held.base === base && held.clock === clock) return held.out
      const out = withLogClock(base, clock)
      clocked.set(moduleId, { base, clock, out })
      return out
    }
  }
}

/**
 * The store itself: every module held as main last answered it.
 *
 * The inner functions are `function` declarations rather than consts because they are mutually
 * recursive by design — a fetch that lands behind a cursor re-arms the flush that fetches it —
 * and hoisting is what lets them be written in reading order instead of in dependency order.
 */
function createHeldStore(deps: {
  bridge: ModuleBridge
  schedule: (run: () => void) => void
  /** The clock and the one-shot timer a held reader's re-read waits on (the header); real ones
   *  when absent, fakes in the unit. */
  clock?: HeldClock
}): ModuleStore {
  const { bridge, schedule } = deps
  const clock = deps.clock ?? realClock
  const entries = new Map<string, Entry>()
  const dirty = new Set<string>()
  let armed = false
  /** Bumped whenever every held snapshot stops describing the world (a character switch, the
   *  world-changed frame). Replies from an older generation are dropped on arrival. */
  let generation = 0
  let detach: (() => void) | null = null
  // Forgotten wherever `generation` moves: a copy of the old world is no base for an append.
  const lootFrames = bridge.getLootFrame ? createLootFrameReader(bridge.getLootFrame) : null

  function readModule(id: string): Promise<ModuleSnapshot | null> {
    return id === LOOT_MODULE && lootFrames ? lootFrames.read() : bridge.getModuleSnapshot(id)
  }

  function want(id: string, entry: Entry): void {
    wantRead(entry, clock, () => {
      markDirty(id)
    })
  }

  function markDirty(id: string): void {
    dirty.add(id)
    if (armed) return
    armed = true
    schedule(flush)
  }

  function flush(): void {
    armed = false
    const ids = [...dirty]
    dirty.clear()
    for (const id of ids) hydrate(id)
  }

  /** Read one module now. `again`: this read is the one more ask after an empty reply. */
  function hydrate(id: string, again = false): void {
    const entry = entryFor(entries, id, clock, hydrate)
    startRead(entry, clock.now(), again)
    const born = generation
    void readModule(id).then((snap) => {
      // A reply taken from a world that has since been rebuilt describes a character nobody is
      // looking at any more. Dropping it is the whole job of the generation counter.
      if (born !== generation) return
      absorb(entry, snap)
      notify(entry)
      // …AND THE CURSOR THAT LANDED DURING THE FETCH. It cannot simply be dropped: the reply it
      // raced may have been taken from the engine BEFORE that cursor moved, and no later frame
      // restates a cursor already reported. A held reader's re-read waits out its hold (`want`).
      if (entry.pendingSeq > entry.seq) want(id, entry)
    }, () => {
      if (born !== generation) return
      abandon(entry)
      if (entry.pendingSeq > entry.seq) want(id, entry)
    })
  }

  function onCursor(c: ModuleChanged): void {
    // The world that answers reads changed hands (the engine went live, or went away). There is
    // no cursor to compare and nothing held is trustworthy: ask again, for everything watched.
    if (c.moduleId === MODULE_WORLD_CHANGED) {
      // A reply already out was asked of the old world: drop it, or a baseline seeds from it.
      generation += 1
      lootFrames?.forget()
      rereadWatched(entries, markDirty)
      return
    }
    const entry = entries.get(c.moduleId)
    if (!entry) return
    // Not settled yet: remember the newest cursor and let the in-flight fetch settle it.
    if (!entry.hydrated || entry.fetching) {
      noteCursor(entry, c.seq)
      return
    }
    if (c.seq <= entry.seq) return // we already hold this cursor
    // NOBODY IS READING THIS MODULE. Record that the cache went stale and spend no IPC on it;
    // the next subscriber pays for the refresh, and gets the cached snapshot meanwhile.
    if (entry.subs.size === 0) entry.stale = true
    else want(c.moduleId, entry)
  }

  function onCharacterSwitch(): void {
    generation += 1
    lootFrames?.forget()
    dirty.clear()
    for (const [id, entry] of entries) {
      resetEntry(entry)
      if (entry.subs.size === 0) continue
      // Told first — every reader is back to `null`, which is the true answer for this instant —
      // and asked immediately rather than a frame later: a character switch is not a 10 Hz event.
      notify(entry)
      hydrate(id)
    }
  }

  function attach(): void {
    const offChanged = bridge.onModuleChanged(onCursor)
    const offChar = bridge.onCharacter(onCharacterSwitch)
    detach = (): void => {
      offChanged()
      offChar()
    }
  }

  /** The last subscriber left. Header: a cache whose invalidation channel is closed is not one. */
  function release(): void {
    detach?.()
    detach = null
    for (const entry of entries.values()) dropTimers(entry)
    entries.clear()
    dirty.clear()
    generation += 1
    lootFrames?.forget()
  }

  return {
    subscribe(moduleId, onChange, holdMs = 0) {
      const idle = !watched(entries)
      const entry = entryFor(entries, moduleId, clock, hydrate)
      // CONTRACT 2 — the callback is registered before anything is fetched.
      entry.subs.set(onChange, Math.max(0, holdMs))
      if (idle) attach()
      // One fetch for N subscribers: the second through Nth arrive while `fetching` is true.
      if (readsOnJoin(entry, holdMs)) hydrate(moduleId)
      return () => {
        // Idempotent: a second call finds nothing to remove and must not close a live store.
        if (!leave(entry, onChange)) return
        if (!watched(entries)) release()
      }
    },
    getSnapshot(moduleId) {
      return entries.get(moduleId)?.snapshot ?? null
    }
  }
}
