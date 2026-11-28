# The natural voice's downloads: the voice runtime pack and the Kokoro mirror

Since 2026-11-27 the installer carries no speech engine. onnxruntime-node (with onnxruntime-common)
and phonemizer are devDependencies; a packaged build downloads them as the VOICE RUNTIME PACK,
together with the Kokoro model, when a player turns the natural voice on. Dev, e2e and the unit
tests load them from node_modules. Code: `src/main/speech/pinned.ts` (the pins),
`runtimePack.ts` (unpack, where the engine loads from), `provision.ts` (the download),
`worker.ts` (absolute-path loads), `ipc/speech.ts` (packaged or not, the automatic fetch).

## What is published, and where

| Tag (fork releases) | Assets | Pinned in |
| --- | --- | --- |
| `voice-model-v1.0` | `kokoro-v1.0.int8.onnx`, `voices-v1.0.bin`: byte-identical mirror of thewh1teagle/kokoro-onnx `model-files-v1.0`, same sha256 | `KOKORO_MODEL`, `KOKORO_VOICES_PACK` |
| `voice-runtime-ort<ort>-ph<phonemizer>` (now `voice-runtime-ort1.31.1-ph1.2.1`) | `<tag>-win-x64.zip` | `VOICE_RUNTIME_PACK` |

- The pack: `node_modules/onnxruntime-node` (package.json, dist/*.js, bin/napi-v6/win32/x64 minus
  `dxcompiler.dll`), `node_modules/onnxruntime-common` (dist/cjs), `node_modules/phonemizer`
  (dist/phonemizer.cjs, LICENSE), the five VC++ DLLs beside the binding (byte-exact from
  Microsoft's pinned `.vsix`, `VC_RUNTIME_FILES`), `THIRD_PARTY_NOTICES.txt`. 42 files, 50.4 MB
  unpacked, 21.3 MB zipped (1.31.1 / 1.2.1).
- On a player's PC: `<userData>/speech/runtime/<pack name without .zip>/`, complete when
  `voice-runtime.json` is there (written last, then the folder is renamed into place). Other
  folders under `speech/runtime/` are deleted on the next install. The old app-local VC++ cache
  `speech/vcruntime/` is deleted too.
- `DirectML.dll` stays in the pack: measured required in a packed app on 1.20.1; not re-measured on
  1.31 (see the note in `scripts/community/voicePackLib.mts`).

## NEVER "LATEST"

The updater reads `https://github.com/kaltinril/everquest-companion/releases/latest/download/`
(electron-builder.yml `publish`). A voice release marked latest would make every install look for
`test.yml` in it and stop updating. So every voice release is created with BOTH `--prerelease` and
`--latest=false`, and is never promoted. Checked: `publish-release.sh` finds the previous release
with `gh release view` (GitHub's latest), which never returns a pre-release; the community-release
skill and workflow only touch `community-*` tags. `build.yml` runs its publish job on `v*` tags,
which `voice-*` matches, so its trigger excludes `!voice-*` (pinned by
`tests/speechRuntimePack.test.mts`): create voice tags only on a commit that has that line.

## Rebuild and publish (when onnxruntime-node or phonemizer changes)

1. Bump the exact version in package.json (devDependencies), `npm ci`, and set
   `VOICE_RUNTIME_VERSIONS` in pinned.ts to match (the script refuses a mismatch).
2. `npm run voice:pack`. It fetches the VC++ `.vsix` once into `.voice-pack/cache/` (gitignored,
   sha256-checked), writes `.voice-pack/out/<name>`, prints the file list, size and sha256, and
   says whether that matches `VOICE_RUNTIME_PACK`. The zip is reproducible (sorted entries, fixed
   timestamp): the same node_modules give the same sha256. On a new version, paste the printed
   sha256 and bytes into `VOICE_RUNTIME_PACK`.
3. Prove it before publishing: serve the pack and the model locally, run `provisionKokoro` with the
   URLs pointed there, and synthesize through the BUILT worker copied to a folder with no
   node_modules above it, under Electron's node (`ELECTRON_RUN_AS_NODE=1`). The 2026-11-27 run
   mapped `onnxruntime_binding.node`, `onnxruntime.dll` and all five VC++ DLLs from the unpacked
   pack (`process.report` sharedObjects) and wrote a 1.57 s wav. A re-check needs a packaged build
   too: `npm run dist` in the main clone (RULES.md 16), then the natural voice from a clean
   userData.
4. Merge the pin change first, then the owner publishes (never an agent), from the main clone:

```sh
gh release create voice-runtime-ort1.31.1-ph1.2.1 --repo kaltinril/everquest-companion --target main_community \
  --prerelease --latest=false \
  --title "Voice runtime pack (onnxruntime-node 1.31.1, phonemizer 1.2.1)" \
  --notes "Downloaded by the app when a player turns on the natural voice. Not an app release. sha256 d67c31af3081039495bfaaa3f3eb45aa1971f5dc76c702ce96ac7426beedd2d9" \
  .voice-pack/out/voice-runtime-ort1.31.1-ph1.2.1-win-x64.zip
```

   The script prints this command with the current names and sha256. Old pack releases stay
   published: installs of older app versions still download them.

## The Kokoro mirror (once; again only if the model is re-pinned)

`npm run voice:pack -- --model` downloads both files from upstream into `.voice-pack/model/`,
checks them against the pins, and prints:

```sh
gh release create voice-model-v1.0 --repo kaltinril/everquest-companion --target main_community \
  --prerelease --latest=false \
  --title "Voice model (Kokoro-82M v1.0 int8, mirror)" \
  --notes "Byte-identical mirror of thewh1teagle/kokoro-onnx model-files-v1.0 (Apache-2.0 model, MIT kokoro-onnx). Downloaded by the app when a player turns on the natural voice. Not an app release." \
  .voice-pack/model/kokoro-v1.0.int8.onnx \
  .voice-pack/model/voices-v1.0.bin
```

Both releases must exist before a build with these pins reaches players: until then the natural
voice download fails with "HTTP 404" in the Voice panel (the Windows voice keeps speaking).

## How the app behaves

- Fresh player: one Download button, size = model + voices + pack (`kokoroMissingBytes`); the pack
  downloads last, is unpacked, then the run reports done.
- Player who downloaded before 2026-11-27 (model, no pack): the Voice list is empty, so the panel
  says "not installed"; as soon as the Kokoro tier asks for voices or speaks, main starts the
  install once per session without a click (`autoFetchRuntime`, never in e2e) and only the pack is
  fetched. Meanwhile `speech:say` answers `engine-not-installed` and a Windows voice speaks; a
  failure shows in the panel and its button (sized to the pack alone) retries.
- Unpackaged runs never need a pack (`kind: 'modules'`).
- VC++ licence: JOS-274 had kept Microsoft's DLLs off the fork's releases (redistribution is tied to
  a Visual Studio licence); shipping them in the pack is the owner's decision of 2026-11-27.
