// IPC: voice alerts / text-to-speech (docs/plans/voice-alerts.md §3).
//
// WAVE 3 FILLED THESE IN. The three engine channels were honest stubs through W1/W2 — the
// shapes below are byte-for-byte the ones they returned, so nothing the renderer was written
// against changed; only the bodies did:
//
//   speech:say      → {ok:true, url:'eqspeech://<sha256>'} once the wav exists,
//                     else {ok:false, reason} — and W2's renderer still degrades any
//                     {ok:false} to the system voice. THAT SEAM IS THE POINT: an alert is
//                     never silent because a model is missing, mid-download or broken.
//   speech:voices   → the voices the DOWNLOADED pack actually contains (see below).
//   speech:install  → runs the pinned provisioner, streaming progress on
//                     `speech:installProgress` while the one invoke is outstanding.
//
// THE VOICES-STATE DECISION (W2 flagged that "not installed" was being INFERRED from an empty
// list, and asked for a real state). Answer: the empty list IS the real state, and it is kept
// — `speech:voices` still returns `SpeechVoice[]`, and W2's `useVoices.ts` is untouched.
//
// The reasoning is that for this tier the two facts are the same fact, not an inference from
// one to the other. A Kokoro voice is not a capability the engine advertises; it is a style
// vector inside `voices-v1.0.bin`. No file ⇒ there are literally zero voices, and that is a
// complete and accurate inventory, not a proxy for one. (Contrast the SYSTEM tier, where an
// empty `getVoices()` genuinely IS ambiguous — "still loading" vs "none" — which is exactly
// why `lib/speech.ts` does the `voiceschanged` dance there and does not here.)
//
// The finer states a UI might still want — mid-download, download failed, model present but
// the worker won't start — are reported where they happen and can be distinguished:
// `speech:installProgress` carries phase + message for the first two, and `speech:say`'s
// `reason` for the third. A discriminated `{installed:false}` return would have had to change
// the shared type, the preload, `useVoices.ts` AND the preferences panel that renders from
// it — three of which are owned elsewhere this wave — to express something the existing
// channels already say. Documented here rather than done.
//
// PROVISIONING IS USER-INITIATED, ONCE AT A TIME, AND NEVER IN E2E. `speech:install` is the
// path that downloads (~120 MB plus, in a packaged build, the voice runtime pack; plan decision
// D4). A second call while one is running joins the first rather than opening a second
// connection — the scraper-etiquette LAW's "one connection" applied to the door, not just to the
// fetcher behind it. In the e2e channel it refuses outright: that harness runs beside the user's
// game with a throwaway userData and would re-download the whole model every run.
//
// THE ENGINE IS PART OF THE DOWNLOAD (2026-11-27). onnxruntime-node and phonemizer no longer
// ship in the installer; a packaged build loads them from the voice runtime pack, which the same
// install fetches and unpacks (speech/runtimePack.ts). A player who downloaded the model before
// that has no pack, and already said yes to this download, so when their Kokoro tier asks for a
// voice or a phrase and only the pack is missing, the same install starts once per session with
// no click (`autoFetchRuntime`). Unpackaged runs (dev, e2e, tests) load from node_modules and
// never need a pack.
//
// VALIDATED AT THE HANDLER (AGENTS.md trust boundary), unchanged from wave 1: every argument
// is a renderer value and is checked here, not trusted because today's only caller is the
// app's own UI. `speech:say`'s text becomes part of a cache key and hence a file name.

import { app, ipcMain } from 'electron'
import { join } from 'node:path'
import { E2E } from '../e2e'
import { IPC } from '../../shared/ipc'
import { MAX_SPEECH_CHARS, SPEECH_ENGINES, normalizeVoicePrefs } from '../../shared/speechText'
import { logError, logInfo } from '../errorLog'
import { createSpeechEngine } from '../speech/engine'
import { VOICE_RUNTIME_PACK } from '../speech/pinned'
import { kokoroInstallState, kokoroMissingBytes, listKokoroVoices, provisionKokoro } from '../speech/provision'
import { findModulesRoot, voiceRuntimeRoot } from '../speech/runtimePack'
import {
  ensureVcRuntimePlacement,
  findOnnxBindingDir,
  onnxBindingDirIn,
  provisionVcRuntime
} from '../speech/vcRuntime'
import { getVoicePrefs, setVoicePrefs } from '../store'
import { sendToMain } from '../windows'
import type { SpeechInstallProgress } from '../../shared/alertTypes'
import type { SpeechEngine } from '../speech/engine'
import type { VoiceRuntimeLocation } from '../speech/runtimePack'
import type {
  SpeechInstallResult,
  SpeechSayResult,
  SpeechVoice,
  VoicePrefs
} from '../../shared/types'

/** Longest voice id this app will accept from the renderer. SAPI voice URIs are the long ones
 *  (`urn:moz-tts:sapi:Microsoft David - English (United States)?en-US`) and sit far inside this. */
const MAX_VOICE_ID_CHARS = 256

/** The `speech:say` payload, once it has been proven to be one. */
interface ValidSayRequest {
  text: string
  voiceId?: string
  /** Shorter pauses. Only a literal `true` turns it on. */
  tight: boolean
}

/** Narrow an arbitrary renderer value to a say request, or null when it is not one. */
function validateSayRequest(raw: unknown): ValidSayRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { text, voiceId, tightPauses } = raw as { text?: unknown; voiceId?: unknown; tightPauses?: unknown }
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > MAX_SPEECH_CHARS) return null
  const tight = tightPauses === true
  if (voiceId === undefined) return { text: trimmed, tight }
  if (typeof voiceId !== 'string' || voiceId.length > MAX_VOICE_ID_CHARS) return null
  return { text: trimmed, voiceId, tight }
}

/**
 * The engine, built on first use and kept for the app's lifetime. Constructing it costs
 * nothing (no worker, no model — see speech/engine.ts); it is lazy only so that `app` is
 * ready by the time `getPath('userData')` is asked for.
 */
let engine: SpeechEngine | null = null

/**
 * Where the engine's packages come from on THIS run, resolved once (the inputs cannot change while
 * the app runs). Packaged: the downloaded voice runtime pack. Not packaged (`npm run dev`, the e2e
 * build): the checkout's node_modules, found from the app path or the working directory (the e2e
 * harness launches a bare script with the checkout as `cwd`).
 */
let runtimeLocation: VoiceRuntimeLocation | undefined

function voiceRuntime(): VoiceRuntimeLocation {
  if (runtimeLocation) return runtimeLocation
  if (app.isPackaged) {
    runtimeLocation = { kind: 'pack', pack: VOICE_RUNTIME_PACK }
  } else {
    const appPath = app.getAppPath()
    runtimeLocation = { kind: 'modules', root: findModulesRoot([appPath, process.cwd()]) ?? appPath }
  }
  return runtimeLocation
}

/**
 * Where `onnxruntime_binding.node` is right now: inside the unpacked voice runtime pack when
 * packaged, the checkout's node_modules in dev. Null while the pack is not unpacked. Asked afresh
 * each time (a few `existsSync`), because an install can unpack the pack while the app runs.
 */
function onnxBindingDir(): string | null {
  const root = voiceRuntimeRoot(app.getPath('userData'), voiceRuntime())
  return findOnnxBindingDir([onnxBindingDirIn(root)])
}

function speechEngine(): SpeechEngine {
  const existing = engine
  if (existing) return existing
  // ONCE, BEFORE THE FIRST WORKER CAN SPAWN: re-derive the app-local Visual C++ runtime from
  // the cache if it is missing beside the binding (JOS-274) — since 2026-11-27 that is a new
  // voice runtime pack version unpacked into a fresh folder, where it used to be an app update
  // replacing the install directory. No network, and a no-op on every machine that never needed
  // it. Fire-and-forget on purpose — this is a repair for a fault that has not happened yet, and
  // making the first `speech:say` wait on a filesystem copy to serve a CACHED wav would be the
  // wrong trade. It sits here rather than in the engine so that file stays Electron-free.
  void ensureVcRuntimePlacement(app.getPath('userData'), onnxBindingDir()).catch((err: unknown) => {
    logError('main:speech', { message: 'vc runtime placement failed', err })
  })
  engine = createSpeechEngine({
    userData: app.getPath('userData'),
    // The worker is a SECOND main-process bundle (electron.vite.config.ts emits
    // out/main/speechWorker.js beside out/main/index.js), so it sits next to this code in
    // both dev and a packaged build.
    workerPath: join(__dirname, 'speechWorker.js'),
    runtime: voiceRuntime(),
    onRuntimeMissing: autoFetchRuntime,
    onError: (message, err) => logError('main:speech', { message, err }),
    onInfo: (message) => logInfo(message)
  })
  return engine
}

/** The single in-flight install, if any — a second caller joins it (see the header). */
let installing: Promise<SpeechInstallResult> | null = null

/**
 * THE RUNTIME RIDES THE DOWNLOAD (JOS-274, owner ruling 2026-08-13: a voice that downloads is a
 * voice that plays).
 *
 * It is SILENT and it runs at the END of the install, before 'done' (provision.ts `beforeDone`):
 * the DLLs go beside the binding, and since 2026-11-27 the binding only exists once the voice
 * runtime pack is unpacked. Every outcome is non-fatal: `provisionVcRuntime` never throws, and a
 * failure here is logged and left behind, because the JOS-247 sentence in the Voice panel is
 * still the honest thing to show a machine we could not repair. A freshly unpacked pack (a first
 * install, or a new pack version) gets the files from the cache when this PC has fetched them
 * before, without a request.
 *
 * Placing files is also what unlatches the engine's fault. That is the without-a-restart half of
 * the ruling: a user whose first alert failed with ERR_DLOPEN_FAILED this session gets a live
 * engine on their next alert rather than after a relaunch. `placed === 0` deliberately does NOT
 * unlatch — nothing about the machine changed, and a speculative respawn of a known-dead worker
 * is exactly the retry storm the latch exists to prevent.
 */
async function installVcRuntime(): Promise<void> {
  const bindingDir = onnxBindingDir()
  // No binding, nothing to place beside: the pack did not land (its failure is already the
  // install's message).
  if (bindingDir === null) return
  const result = await provisionVcRuntime({ userData: app.getPath('userData'), bindingDir })
  if (result.message !== undefined) {
    logError('main:speech', { message: `vc runtime provisioning: ${result.message}` })
    return
  }
  if (result.placed > 0) {
    logInfo(
      `[everquest-companion] Speech: installed the Microsoft Visual C++ runtime beside the ` +
        `engine (${result.placed} files)`
    )
    speechEngine().retryAfterRepair()
  }
}

/** The runtime pack this build fetches with the model: the real pin when packaged, none in dev. */
function runtimePackToFetch(): typeof VOICE_RUNTIME_PACK | undefined {
  const location = voiceRuntime()
  return location.kind === 'pack' ? location.pack : undefined
}

function startInstall(): Promise<SpeechInstallResult> {
  const run = provisionKokoro({
    userData: app.getPath('userData'),
    runtimePack: runtimePackToFetch(),
    // THE PACK IS THE ENGINE, AND UNPACKING ONE IS THE ONLY THING THAT UNLATCHES ITS FAULT
    // (JOS-274's rule, kept): a player whose engine failed to load this session gets a live one
    // on the next alert rather than after a relaunch, and nothing speculative respawns a
    // known-dead worker.
    onRuntimeInstalled: () => {
      logInfo('[everquest-companion] Speech: voice runtime pack installed')
      speechEngine().retryAfterRepair()
    },
    beforeDone: () =>
      installVcRuntime().catch((err: unknown) => {
        // Belt: provisionVcRuntime is written not to reject, and the voice install must not be
        // failed by the runtime step under any circumstances.
        logError('main:speech', { message: 'vc runtime provisioning threw', err })
      }),
    onProgress: (progress: SpeechInstallProgress) => sendToMain(IPC.onSpeechInstallProgress, progress)
  })
    .catch((err: unknown): SpeechInstallResult => {
      // provisionKokoro is written not to reject; this is the belt, so one unexpected throw
      // cannot leave the panel's spinner running forever.
      logError('main:speech', { message: 'kokoro provisioning threw', err })
      return { ok: false, reason: 'engine-not-installed', message: String(err) }
    })
    .finally(() => {
      installing = null
    })
  installing = run
  return run
}

/** Set once this session's automatic pack fetch has started, so a failure is not retried per alert. */
let autoFetchTried = false

/**
 * FETCH THE PACK FOR A PLAYER WHO ALREADY HAS THE MODEL (2026-11-27). Called when the Kokoro tier
 * is in use (an utterance, or the voice list) and the model is on disk with no runtime pack.
 *
 * ONCE PER SESSION: a failure is not retried per alert (the panel shows the failure, and its
 * Download button retries on a click). NEVER IN E2E, like every download. A run already in flight
 * is joined, not doubled. Meanwhile `speech:say` answers 'engine-not-installed' and the renderer
 * speaks with a Windows voice; the panel shows "not installed" with this run's progress bar, and
 * the voice list fills in when it lands.
 */
function autoFetchRuntime(): void {
  if (E2E || autoFetchTried || installing) return
  const userData = app.getPath('userData')
  if (kokoroInstallState(userData, voiceRuntime()) !== 'no-runtime') return
  autoFetchTried = true
  logInfo('[everquest-companion] Speech: the natural voice is missing its runtime pack; fetching it')
  void startInstall()
}

export function registerSpeechIpc(): void {
  ipcMain.handle(IPC.speechSay, async (_e, raw: unknown): Promise<SpeechSayResult> => {
    const request = validateSayRequest(raw)
    if (!request) return { ok: false, reason: 'invalid-request' }
    // The voice a request gets when it names none: the user's global default. Resolving it
    // here (rather than in the engine) keeps the store as main's single source for prefs and
    // leaves the engine electron-free.
    const voiceId = request.voiceId ?? getVoicePrefs().voiceId
    return speechEngine().say(request.text, voiceId, request.tight)
  })

  ipcMain.handle(IPC.speechVoices, (): Promise<SpeechVoice[]> => {
    // Read from the installed pack itself — see the voices-state note in the header. Not
    // installed ⇒ [], which is the accurate inventory rather than a stand-in for one. The
    // renderer asks for this tier's voices only while the Kokoro tier is chosen, so it is also
    // where a player with the model and no runtime pack gets the pack fetched.
    if (getVoicePrefs().engine === 'kokoro') autoFetchRuntime()
    return listKokoroVoices(app.getPath('userData'), voiceRuntime())
  })

  ipcMain.handle(IPC.speechInstall, async (_e, engineId: unknown): Promise<SpeechInstallResult> => {
    if (typeof engineId !== 'string' || !(SPEECH_ENGINES as readonly string[]).includes(engineId)) {
      return { ok: false, reason: 'invalid-request' }
    }
    // The system tier is the renderer's own `speechSynthesis`; there is nothing to provision,
    // and it is always there. Answering ok keeps the caller from special-casing it.
    if (engineId === 'system') return { ok: true }
    if (E2E) return { ok: false, reason: 'not-implemented', message: 'downloads are disabled in e2e' }
    return installing ?? startInstall()
  })

  ipcMain.handle(IPC.speechInstallSize, (_e, engineId: unknown): number => {
    // The price of the download, read from the same pinned table the downloader uses — so the
    // "~N MB" the button promises is the sum of what it will actually fetch: the model files not
    // yet on disk plus, in a packaged build, the runtime pack if it is not unpacked. The system
    // tier downloads nothing, and so does an engine id we do not recognize.
    if (typeof engineId !== 'string' || !(SPEECH_ENGINES as readonly string[]).includes(engineId)) return 0
    return engineId === 'kokoro' ? kokoroMissingBytes(app.getPath('userData'), voiceRuntime()) : 0
  })

  ipcMain.handle(IPC.voicePrefsGet, (): VoicePrefs => getVoicePrefs())

  ipcMain.handle(IPC.voicePrefsSet, (_e, prefs: unknown): VoicePrefs => {
    // Normalized HERE (the trust boundary) so `setVoicePrefs` keeps a typed signature for
    // main-side callers, and again inside it — the function is idempotent, and an unparseable
    // payload writes the documented defaults rather than rejecting. The setter's contract is
    // "the store now holds something legal", which is always satisfiable.
    return setVoicePrefs(normalizeVoicePrefs(prefs))
  })
}
