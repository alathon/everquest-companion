// jsonChunkWorker.ts — read and parse one JSON file off the main thread, hand it back in slices.
//
// A rollup input of its own beside index.js (electron.vite.config.ts), like the other workers.
// It speaks the `jsonChunks.ts` protocol and exits. `workerData` is `{ path, plan }`; a file that
// cannot be read reports its errno `code` so main can tell "never written" (ENOENT) from a failure,
// and a file that is not JSON reports `parse` so main can run its own salvage on the raw bytes.
//
// One of the engine's state files (`plan.journal`) is read as the engine holds it: the journal
// beside it applied (`dataServer/stateJournal.ts readEngineState`, journal first, then the file).
// Since 2026-12-05 the engine keeps a journal across launches and folds it in only once it passes
// half the file, so the file alone can be several sessions behind.

import { readFileSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import { chunkMessages, type JsonChunkMessage, type JsonChunkPlan } from './jsonChunks'
import { readEngineState, type StateShape } from './dataServer/stateJournal'

export interface JsonChunkWorkerInit {
  path: string
  plan: JsonChunkPlan
}

const init = workerData as JsonChunkWorkerInit
const port = parentPort

const post = (m: JsonChunkMessage): void => port?.postMessage(m)
const text = (err: unknown): string => (err instanceof Error ? err.message : String(err))

function readError(err: unknown): void {
  const code = (err as NodeJS.ErrnoException).code
  post({ kind: 'error', stage: 'read', error: text(err), ...(code === undefined ? {} : { code }) })
}

/** The file parsed, or undefined once an error has been posted. */
function readPlain(): unknown {
  let raw: string
  try {
    raw = readFileSync(init.path, 'utf8')
  } catch (err) {
    readError(err)
    return undefined
  }
  try {
    return JSON.parse(raw)
  } catch (err) {
    post({ kind: 'error', stage: 'parse', error: text(err) })
    return undefined
  }
}

/** The state file amended by its journal, or undefined once an error has been posted. */
function readAmended(shape: StateShape): unknown {
  let failed: unknown
  const read = (path: string): string | null => {
    try {
      return readFileSync(path, 'utf8')
    } catch (err) {
      // A missing journal is the ordinary case; only the file's own failure is an error.
      if (path === init.path) failed = err
      return null
    }
  }
  const state = readEngineState(init.path, shape, read)
  if (state !== null) return state.doc
  if (failed !== undefined) readError(failed)
  else post({ kind: 'error', stage: 'parse', error: 'the file does not read as a state file' })
  return undefined
}

function run(): void {
  const parsed = init.plan.journal === undefined ? readPlain() : readAmended(init.plan.journal)
  if (parsed === undefined) return
  for (const m of chunkMessages(parsed, init.plan)) post(m)
}

run()
