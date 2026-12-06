# Checkpoint body: binary format and compression (2026-12-05)

Which open-source binary format and compressor the engine checkpoint should use instead of plain JSON,
measured. Research and a scratch benchmark only: no engine code, no `Cargo.toml` changed. Plan:
[../plans/2026-12-05-engine-checkpoint.md](../plans/2026-12-05-engine-checkpoint.md) (Q5: "JSON in P1, decide
on the measured size"). How dependency choices are made here:
[2026-11-27-deployment-size.md](2026-11-27-deployment-size.md). New dependencies are RULES.md rule 7
stop-and-look items.

The owner (2026-12-05), word for word: "start with plain JSON but kick off an agent to create a open source
binary format for speed and size".

Answer:

- Use **postcard 1.x** (serde, MIT OR Apache-2.0, a published wire spec) **compressed with zstd level 3**.
  On a state shaped like the engine's at the 99 MB log: file 38.0 MB as JSON, 4.3 MB as postcard + zstd (8.8x
  smaller); load 254-284 ms against 128-158 ms (about 2x faster); save about the same (127-155 ms against
  146-160 ms), and only the postcard encode (53-61 ms; JSON's is 90-97 ms) has to run on the ingest thread.
- At a 480 MB log: 162 MB against 18.5 MB; load 1.43 s against 0.46 s; save 0.84 s against 0.42 s.
- Do not create our own format (I). The binary formats differ from each other by less than they all differ
  from JSON, and postcard is already the "open source binary format": open licence, open written spec.
- Whatever the codec, the JSON P1 has two traps today (K): serde_json does not give back the same f64 without
  its `float_roundtrip` feature (9% of test values came back one bit off), and 61 `&'static str` fields in
  `fold` cannot be deserialized as they are.

## How measured

- Scratch crate `binfmt-bench`, outside the repo; its source is kept as text in
  [2026-12-05-checkpoint-binary-format/](2026-12-05-checkpoint-binary-format/) (`bench-*.txt`, `sizeprobe-*.txt`)
  with every raw table in its [results.md](2026-12-05-checkpoint-binary-format/results.md). Rebuild: copy the
  `.txt` files back to their names (`bench-state.rs.txt` to `bench/src/state.rs` and so on),
  `cargo build --release`, then `binfmt-bench bench 1.0 3`, `stream`, `corrupt`, `evolve`, `real <file>`.
- The state: 48 types shaped after `fold/src/combat` (`Encounter`, `Agg`, `SourceStat` with its per-second
  rounds buckets, `HealAccum`, `ProcAccum`, `WindowAccum`, `OwnClock`, `SegmentSummary`, timeline rings on the
  last 60 fights), 24 zone stays, and module state (loot, kills, overlay, progression, faction samples, buff
  instances, a resist ledger, respawn tracks, gaps evidence). `JsMap` kept as insertion-ordered pairs; string
  maps, `HashSet<String>`, `HashMap<i64, i64>`, f64, enums. A seeded generator with EverQuest-like names, skewed
  so a few names repeat a lot, as in a log.
- Scale 1 = the 99 MB log: 2,723 fights, 78 MB on the heap, 38.0 MB as JSON (the plan's estimate: 25-50 MB).
  Scale 5 = about a 480 MB log: 13,615 fights, 337 MB heap, 162 MB JSON.
- Each row: serialize to memory, compress, write and `fsync`; read (file cache warm), decompress, deserialize,
  and the decoded state compared equal to the original once per format. Peak memory by a counting allocator:
  "save peak" is everything the save allocates at once; "load transient" is what the load allocates beyond the
  state it returns.
- Release build, toolchain 1.100.1 (the engine's pin), the engine's release profile (none set: opt-level 3, no
  LTO). Medians of 3. The PC was busy (the game running, other sessions compiling): times move about +-30 ms
  between runs at scale 1. The tables ran with zstd 0.13.6; a recheck on 0.14.5 (same libzstd 1.6.0) gave the
  same sizes and times within noise.
- Real-data check (D): the owner's 99 MB log folded by the trunk's `parity --snapshots`, to see how real engine
  output compresses. The log copy and the snapshot file were deleted after.

## A. Results at the 99 MB log (scale 1)

| Format + compressor | File MB | Save ms | Load ms | Save peak MB | Load transient MB |
| --- | ---: | ---: | ---: | ---: | ---: |
| JSON (serde_json, exact floats) | 37.98 | 127-155 | 254-284 | 64.0 | 38.0 |
| JSON + zstd-3 | 6.06 | 209-237 | 317-378 | 102.1 | 64.0 |
| **postcard 1.2 + zstd-3** | **4.33** | **146-160** | **128-158** | **30.1** | **16.0** |
| postcard 1.2 + zstd-1 | 5.07 | 116 | 147 | 30.1 | 16.0 |
| postcard 1.2 + gzip-1 (miniz_oxide, pure Rust) | 5.24 | 135 | 146 | 24.1 | 16.0 |
| postcard 1.2 + lz4_flex (pure Rust) | 6.26 | 96 | 131 | 31.3 | 12.5 |
| postcard 1.2, uncompressed | 12.54 | 88-99 | 121-123 | 17.5 | 12.5 |
| bitcode 0.6 (serde) + zstd-3 | 3.57 | 89 | 89 | 48.9 | 34.6 |
| bitcode 0.6 (own derive) + zstd-3 | 3.58 | 69 | 77 | 48.6 | 34.5 |
| bincode 2.0.1 + zstd-3 (unmaintained) | 4.41 | 114 | 104 | 30.8 | 16.0 |
| MessagePack (rmp-serde) + zstd-3 | 4.60 | 172 | 169 | 31.8 | 16.0 |
| CBOR (ciborium) + zstd-3 | 5.51 | 190 | 325 | 57.6 | 32.0 |
| rkyv 0.8 (checked) + zstd-3 | 7.31 | 179 | 147 | 97.5 | 97.5 |

- Two runs where a range is shown. Every format x compressor (64 rows) is in results.md.
- Raw sizes before compression: JSON 38.0, CBOR 25.5, rkyv 33.5, MessagePack 13.5, bincode 13.2, postcard 12.5,
  bitcode 10.4 MB. The binary formats drop the field names and write numbers as bytes, not text.
- Load time is mostly building the owned state (millions of `String`s and map entries), which every format
  pays; JSON adds the text parsing on top. Decompression is 10-40 ms of it.
- Against the ~9 s full read the checkpoint replaces, every row is small: the format moves ~0.15 s at this log.
  The size moves 38 MB to 4-6 MB of disk per character log.

## B. Results at a 480 MB log (scale 5)

| Format + compressor | File MB | Save ms | Load ms | Save peak MB | Load transient MB |
| --- | ---: | ---: | ---: | ---: | ---: |
| JSON | 161.67 | 836 | 1,428 | 256.0 | 161.7 |
| JSON + zstd-3 | 26.07 | 951 | 1,381 | 418.3 | 256.0 |
| **postcard + zstd-3** | **18.48** | **421** | **455** | **124.1** | **64.0** |
| postcard + gzip-1 (miniz_oxide) | 22.40 | 551 | 675 | 97.3 | 64.0 |
| postcard + lz4_flex | 26.81 | 510 | 376 | 129.3 | 53.9 |
| bitcode (serde) + zstd-3 | 15.14 | 417 | 421 | 233.0 | 142.0 |
| bitcode (own derive) + zstd-3 | 15.20 | 441 | 514 | 231.9 | 141.9 |

- Here the format is worth about 1 s per launch, and postcard is level with bitcode on time.
- The real snapshot compresses better than the synthetic state (D), so these compressed sizes are an upper bound.

## C. Streaming and memory

| Pipeline (one run) | Scale 1: MB / save ms / load ms / save peak MB | Scale 5: MB / save ms / load ms / save peak MB |
| --- | --- | --- |
| JSON to a buffered file | 37.98 / 185 / 436 / 1.0 | 161.67 / 1,007 / 1,929 / 1.0 |
| postcard to a zstd-3 stream | 4.37 / 171 / 163 / 1.1 | 18.61 / 887 / 711 / 1.1 |
| postcard to a gzip-1 stream | 5.24 / 152 / 191 / 1.4 | 22.40 / 707 / 903 / 1.4 |
| JSON to a zstd-3 stream | 6.12 / 312 / 538 / 1.1 | 26.34 / 1,407 / 2,318 / 1.1 |

- A serde format can write straight into the compressor and the file (`postcard::to_io`): about 1 MB extra
  memory instead of 30 MB (scale 1) or 124 MB (scale 5). bitcode and rkyv cannot stream: they build the whole
  output in memory.
- The stream needs a `BufWriter` IN FRONT of the compressor: a serializer's many small writes straight into
  `GzEncoder` took 6.4 s (scale 1) and 26 s (scale 5) instead of 0.15 s and 0.7 s.
- postcard 1.x has no reader-based decoder for owned data, so a load decompresses the body into one buffer
  first (16 MB at scale 1, 64 MB at scale 5).
- For P2 (write at the landing, off the ingest thread): serialize to a buffer on the ingest thread (postcard
  53-61 ms at scale 1, 192-240 ms at scale 5; JSON 90-97 and 531-552 ms), then compress, hash and write on the
  writer thread. A write during play (P3) can stream instead, from a thread that holds the state.

## D. Real snapshot check

The owner's 99 MB log folded by `parity --snapshots` (36.9 MB: module snapshots and every fight's full view).
That is the engine's published output, not its inner state, so only the compression is compared:

| Body | lz4_flex | zstd-1 | zstd-3 | zstd-9 | ruzstd fastest | gzip-1 | gzip-6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Real JSON, 36.89 MB | 7.97 (4.6x) | 4.20 (8.8x) | 4.07 (9.1x) | 3.03 (12.2x) | 7.32 (5.0x) | 8.13 (4.5x) | 4.08 (9.0x) |
| Synthetic JSON, 37.98 MB | 10.08 (3.8x) | 5.98 (6.4x) | 6.06 (6.3x) | 4.93 (7.7x) | 9.40 (4.0x) | 9.98 (3.8x) | 5.65 (6.7x) |

- The real output compresses 9.1x with zstd-3 against the synthetic 6.3x: the generator's numbers are more random
  than a real log's. The plan's "3-6 MB compressed" for the real checkpoint holds; postcard + zstd should land
  below the 4.3 MB measured here.

## E. Damaged files

300 damaged copies per format of a scale-0.1 state (flipped bits, cut short, a run of 0xFF bytes), decoded
with a panic catcher:

| Format | Error | Decoded to a DIFFERENT state, no error | Panic | Worst memory |
| --- | ---: | ---: | ---: | ---: |
| JSON | 296 | 4 | 0 | 14.5 MB |
| postcard | 264 | 36 | 0 | 9.9 MB |
| bincode 2.0.1 | 269 | 31 | 0 | **3,432 MB** |
| MessagePack | 268 | 32 | 0 | 9.9 MB |
| CBOR | 288 | 12 | 0 | 10.2 MB |
| bitcode (serde / derive) | 200 / 204 | 100 / 96 | 0 | 12.9 MB |
| rkyv (checked) | 196 | 93 (+11 equal) | 0 | 15.6 MB |

| Compressor (damaged compressed body) | Error | Wrong bytes out, no error | Panic | Worst memory |
| --- | ---: | ---: | ---: | ---: |
| zstd-3 | 272 | 28 | 0 | 4.1 MB |
| gzip-6 (CRC-32 in the trailer) | 300 | 0 | 0 | 4.1 MB |
| ruzstd | 181 | 119 | 0 | 4.7 MB |
| lz4_flex (`decompress_size_prepended`) | 114 | 186 | 0 | **4,096 MB** |

- No format panicked. Every format turned some damaged files into a wrong state without an error: the body
  SHA-256 the plan already has is required, and it is checked BEFORE anything is decoded.
- Two would have run the engine out of memory on one damaged byte: bincode 2 allocated 3.4 GB from a damaged
  length, and lz4_flex's size-prepended block API allocated 4 GiB from a damaged size prefix. The decompressed
  size is taken from the header and capped, never from the body.

## F. A struct that changed

Written with `V1`, read as `V2` (an inner struct gained a field, `#[serde(default)]`), and the reverse:

| Format | Old file, new struct | New file, old struct |
| --- | --- | --- |
| JSON, CBOR | read, field defaulted | read, field dropped |
| MessagePack (structs as arrays) | read, field defaulted | error |
| postcard, bincode, bitcode | error | error |
| rkyv | error | **read as garbage, no error** |

- Irrelevant by design: any fold source change changes the fold stamp and the checkpoint is not read. But a
  binary codec must never be trusted to notice a change by failing: the stamp and the codec id are checked from
  the header before the body is touched (J).

## G. Size added to the executable

One small binary per codec, each decoding and re-encoding the bench's 48-type state, against a binary with only
serde_json in it (the engine has serde_json already):

| Codec | Added | Compressor | Added |
| --- | ---: | --- | ---: |
| JSON (serde_json) for the state | 718 KB | zstd (C, bulk or stream) | 459-466 KB |
| postcard | 288 KB | ruzstd (pure Rust) | 191 KB |
| bincode 2 | 305 KB | flate2 + miniz_oxide (pure Rust) | 99 KB |
| bitcode (serde / own derive) | 335 / 593 KB | lz4_flex (pure Rust) | 10 KB |
| rkyv | 239 KB | | |
| CBOR (ciborium) | 771 KB | | |
| MessagePack (rmp-serde) | 1,619 KB | | |

- The codec's share grows with the number of types: 48 here, about 400-550 in `fold` (499 structs, 54 enums,
  some output-only). Linear, that is ~6 MB for JSON against ~2.4 MB for postcard (rough; P1 measures it). So
  postcard + zstd should ADD less to engined.exe (26.7 MB today) than the JSON P1 does.

## H. The candidates

Health from crates.io and GitHub on 2026-12-05; advisories from RustSec and OSV. The engine's MSRV is 1.98
(toolchain 1.100.1), so every MSRV below is met.

| Crate | Licence | Latest; downloads all / 90 days | MSRV | Pure Rust | Struct change | Damaged input (E) | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **postcard** 1.2.0 | MIT OR Apache-2.0 | 2026-11-21 (2.0.0-rc.2 2026-11-29); 111M / 51M; 1.6k stars | 1.88 | yes (+cobs; thiserror is in the lock) | error | errors, 9.9 MB | **take**: serde, documented stable wire spec (postcard.rs, spec work sponsored by Mozilla), streams, small code |
| bitcode 0.6.9 | MIT OR Apache-2.0 | 2025-12-18; 13M / 3.8M; 681 stars | 1.70 | yes (bytemuck) | error | 1/3 decoded wrong, 12.9 MB | runner-up: smallest and fastest at scale 1, level at scale 5; format not stable across versions (README non-goal), no stream, 2x postcard's save memory, smaller team, last release a year ago |
| rmp-serde 1.3.1 (MessagePack) | MIT | 2025-12-23; 163M / 36M | 1.85 | yes | tolerant | errors, 9.9 MB | slower than postcard, 1.6 MB of code |
| ciborium 0.2.2 (CBOR) | Apache-2.0 | 2024-01-24 (stale); 327M | 1.58 | yes | tolerant | errors | no: field names kept, decode as slow as JSON |
| bincode 2.0.1 | MIT | **unmaintained** (RUSTSEC-2025-0141, 2025-12-16); 3.0.0 is a `compile_error!` tombstone | - | yes | error | **3.4 GB allocation** | no |
| rkyv 0.8.18 | MIT | 2026-08-05; 196M | 1.81 | yes | **garbage, no error** | 15.6 MB | no: its own derives on every type (not serde), aligned buffers, 33.5 MB raw, five advisories in 2026 (validation bypasses and unsoundness, fixed by 0.8.17); zero-copy buys nothing, the fold needs owned mutable state |
| wincode 0.6.3 (not measured) | Apache-2.0 | 2026-10-13; 9.5M | 1.89 | yes | error | - | no: bincode's wire under its own derive traits, young |
| serde_cbor 0.11.2 | MIT/Apache-2.0 | unmaintained (RUSTSEC-2021-0127) | - | yes | - | - | no |
| **zstd** 0.14.5 / zstd-safe 8.4.0 / zstd-sys 2.2.0+zstd.1.6.0 | BSD-3-Clause (sys: + BSD-2-Clause) | 2026-11-24; 526M / 149M | 1.64 | **no: builds libzstd 1.6.0 (Meta) from C** | - | 28/300 wrong bytes, 4.1 MB | **take**: best size and decode speed. 16 advisories in Oct 2026, all in parts not used here (context reuse, `experimental`, `zstdmt`, dictionaries, `legacy` frames, wasm) and all fixed in these versions |
| flate2 1.1.11 + miniz_oxide 0.9.1 | MIT OR Apache-2.0 (+Zlib) | 2026-11-06; 936M (flate2), 1.2B (miniz_oxide) | 1.67 | yes | - | all caught by CRC | the no-C fallback: +21% file, same speed at scale 1, slower at scale 5 |
| lz4_flex 0.14.2 | MIT | 2026-11-15; 191M | 1.81 | yes | - | **4 GiB allocation** (block API) | no: largest files; frame API only if ever used |
| ruzstd 0.9.1 | MIT | 2026-10-11; 88M | 1.87 | yes | - | 119/300 wrong bytes | no: only its "Fastest" level is implemented, 5.65 MB, 323 ms to compress |

- Windows build impact of zstd: the first C code compiled into the engine (today `cc` is only in the lock for a
  Haiku-only crate). `cc` finds MSVC's `cl.exe` through the registry and `vswhere.exe`; no PowerShell anywhere
  in `cc`, `find-msvc-tools`, `jobserver` or zstd-sys's build script (grepped). The Rust MSVC target already needs
  the same Visual C++ build tools for `link.exe`; it built on this PC, and `windows-latest` has them. Build-time
  env reads: `ZSTD_SYS_USE_PKG_CONFIG`, `ZSTD_SYS_NO_HIDE_SYMBOLS` (rule 7: build only, never at run time).
  sccache caches the C compile like any crate.
- A pure-Rust backend is on its way inside the zstd crate (`rust-backend` feature, `libzstd-rs-sys`
  0.0.1-prerelease.2): not ready; re-check later.

## I. Why not our own format

- "Our own" is one of two things, both worse:
  - a hand-written writer and reader per type: ~550 types in `fold`, and every fold change edits it. That tax is
    what removed the 2026-08 checkpoint (~5,000 lines, a schema grammar: plan D);
  - our own serde serializer: that IS postcard (a few thousand lines, fuzzed, a written spec). We would rewrite it
    and own its corrupt-input bugs: a mature crate, bincode 2, still allocated 3.4 GB on one damaged length (E).
- What it could gain is small. After compression the size floor is set by the data: postcard 12.5 to 4.3 MB,
  bitcode (a columnar layout, the most size-tuned one available) 10.4 to 3.6 MB. A custom layout lands between
  those: at best -0.7 MB at the 99 MB log. Load time is dominated by building the owned state, which only
  zero-copy avoids, and the fold cannot use zero-copy.
- The domain tricks (a string table for repeated names, delta-coded timestamps) are what zstd already does in
  general: 38 MB of JSON to 6 MB.
- A custom format has no tools. A postcard checkpoint can always be turned back into JSON with the same serde
  derives (J, `parity --checkpoint-json`).
- When our own would be right: append-only checkpoints that write only what changed, a file the TypeScript side
  must read, or random access into the file. None is in the plan; even then the first step is a layout on top
  of postcard, not a new encoding.
- The owner's words read as "build it with an open-source binary format": postcard is open source (MIT OR
  Apache-2.0) AND an open format (a published wire specification). Q-E1 asks whether "create" meant our own.

## J. Recommendation and integration sketch

- Body: `zstd(level 3, postcard(state))`. The header stays small JSON, so a stamp or key mismatch never reaches
  the body decoder and the file is readable by eye.
- File (from day one in the JSON P1, so the switch is a codec change, not a format change):
  1. magic `EQCKPT` + file version byte;
  2. header length (u32 LE) + header JSON: fold stamp, key, fingerprint, offset B, `codec` (`"json"` or
     `"postcard1+zstd"`), raw body length, stored body length, body SHA-256;
  3. body.
- Load order, each failure a "full read: <reason>": magic, header parse, stamp / key / fingerprint, `codec` is
  this build's, file length = header + stored body length, SHA-256 of the body, then decompress with the
  capacity from the header (`zstd::bulk::decompress(body, raw_len)`; refuse a raw length over 2 GiB or over 64x
  the stored length), then `postcard::from_bytes`.
- Save: on the ingest thread `postcard::to_allocvec(&state)` (53-61 ms at the 99 MB log); on the writer thread
  `zstd::bulk::compress(&raw, 3)`, SHA-256, temp + fsync + rename (the `state.rs` writer). Streaming
  (`postcard::to_io` through `BufWriter` into `zstd::stream::Encoder`) when a later write holds the state on
  its own thread (P3).
- The seam: two functions beside the P1 file writer (`engined`), `encode_body(&FoldState) -> Vec<u8>` and
  `decode_body(&Header, &[u8]) -> Result<FoldState, Refusal>`. `fold` only derives serde; it never names a codec.
- Feature flag: a Cargo feature on `engined`, `checkpoint-binary` (in `default` once its differential test is
  green), that pulls `postcard` and `zstd` and makes `codec = "postcard1+zstd"`; off, the codec is JSON. A file
  of the other codec is "full read: codec". No environment variable and no setting.
- The stamp: add `engine/Cargo.lock` to the fold stamp's inputs, so a postcard, zstd, serde or serde_json bump
  also invalidates checkpoints (bitcode would need this most: its format changes between versions). No hand-kept
  codec version.
- Debugging: `parity --checkpoint-json <file>` decodes a checkpoint with the engine's own code and prints JSON
  (Serialize only, in `parity`, not in engined.exe).
- Tests: the P1 differential test runs once per compiled codec (save, restore, fold on, deep-equal); one test that
  a damaged byte in the body is refused by the hash before decoding; one that a header claiming a huge raw length
  is refused; one per `codec` mismatch.
- Default options: `zstd` with `default-features = false` (drops legacy frames and the dictionary trainer, where
  two of the 2026 advisories were); `postcard` with `default-features = false, features = ["use-std"]`.
- Fallback if C code is ruled out (Q-E2): `flate2` (miniz_oxide backend) gzip level 1: +21% file size at scale 1,
  same speed there, ~0.2 s slower at scale 5, 99 KB of code, CRC-32 catches damage as well.

## K. For the JSON P1 now (whatever the codec)

- **serde_json loses f64 bits.** Without its `float_roundtrip` feature, 89,968 of 1,000,000 test values came back
  one bit off (for example 1996.1063829787233 read as 1996.106382978723), and the bench's state was not equal
  after a round trip. `fold` has 127 f64 struct fields, 76 outside the view files; the checkpoint carries some on
  every finished fight (`Encounter::summary`, a `SegmentSummary`: `duration_sec`, `dps`, `active_sec`,
  `active_dps`), and more in combo evidence, buff stats, progression and bazaar. Fix: `serde_json = { version = "1", features = ["float_roundtrip"] }` in `[workspace.dependencies]` (float
  parsing about 2x slower, only floats), or a binary codec: every binary format here stores the bits as they are.
  The JSON rows in A to C were measured WITH the feature.
- **61 struct fields typed `&'static str`** in `fold` (some in output-only views; in the state: `TimelineRaw::kind`
  and `outcome`, `MarkerRaw::kind`, `StanceRaw::group`, `SegmentSummary::kind`, and fields in respawn, gaps,
  combo, bazaar, the message overlay): serde cannot deserialize into `&'static str` from any format. Map each to
  an enum, a `Cow<'static, str>`, or an interning match on its known words.
- `HashMap<i64, _>` keys (the rounds buckets): serde_json writes them as strings and reads them back; works,
  measured.
- `JsMap` order: serialize as a map or a sequence in insertion order and rebuild by inserting in file order; any
  path through `serde_json::Value` sorts the keys (the `jsmap.rs` header says so).

## L. Dependency rows (rule 7)

Measured on a scratch copy of `engine/` with `postcard` and `zstd` added to `engined` (`cargo tree`, lockfile
diff). All from crates.io; OSV: 0 advisories for every version below (2026-12-05).

| Crate | Version | Licence | Compiled for Windows | Why |
| --- | --- | --- | --- | --- |
| postcard | 1.2.0 | MIT OR Apache-2.0 | yes | the codec |
| cobs | 0.3.0 | MIT OR Apache-2.0 | yes | postcard dependency (COBS framing, unused here); pulls thiserror 2.0.21, already in the lock |
| zstd | 0.14.5 | BSD-3-Clause | yes | compression API |
| zstd-safe | 8.4.0 | BSD-3-Clause | yes | safe wrapper over the C API |
| zstd-sys | 2.2.0+zstd.1.6.0 | BSD-3-Clause AND BSD-2-Clause | yes, C | build script compiles the bundled libzstd 1.6.0 |
| cc | 1.6.0 -> 1.13.0 | MIT OR Apache-2.0 | build only | zstd-sys build-dependency (today in the lock for a Haiku-only crate) |
| find-msvc-tools | 0.1.14 -> 0.1.17 | MIT OR Apache-2.0 | build only | cc's MSVC lookup |
| jobserver | 0.1.35 | MIT OR Apache-2.0 | build only | cc dependency |
| pkg-config | 0.3.34 | MIT OR Apache-2.0 | build only | zstd-sys build-dependency; used only with its `pkg-config` feature or env var |
| embedded-io | 0.4.0, 0.6.1 | MIT OR Apache-2.0 | no (lockfile only) | postcard optional features, off |

- The trial resolution also bumped libc, js-sys, wasm-bindgen (x4), bumpalo and pin-project-lite one patch each,
  none needed by these crates on Windows: hold them with `cargo update --precise` in the real change so the lock
  diff is only the rows above.
- The fallback instead of zstd: flate2 1.1.11, miniz_oxide 0.9.1, crc32fast 1.5.6, adler2 2.0.1, simd-adler32
  0.3.10 (MIT / Apache-2.0 / Zlib / 0BSD, all pure Rust).
- Licence notices: BSD-3-Clause asks for the copyright notice in binary distributions, as MIT does for the Rust
  crates already in the engine; the app ships no per-crate notice for those today (`licenses/` holds the app's
  own), so this adds no new kind of obligation, and none is met yet.

## Open questions for the owner

- E1. "create a open source binary format": adopt an existing open format (postcard, recommended), or did you
  mean we design and publish our own? (I says why not.)
- E2. zstd compiles a C library into the engine (first C in it; no new tool needed on this PC or CI). Accept it,
  or stay pure Rust with flate2 (+21% file size, ~0.2 s slower at a 480 MB log)? Default: zstd.
- E3. Binary from the start of P2, or ship P2 on JSON and switch after measuring the real state? Default: build P1
  with the codec field and the f64 fix, wire postcard + zstd behind the `checkpoint-binary` feature in P1's
  differential test, on by default in P2.
- E4. bitcode instead of postcard: 0.7 MB smaller and ~40 ms faster at the 99 MB log, level at 480 MB; no stable
  or written format, no streaming, twice the save memory. Default: postcard.
