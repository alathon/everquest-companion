# State files: SQLite, a binary format, or the journal? (2026-12-05)

Status (2026-12-05): option (b) is built on branch `state-no-startup-rewrite-1205` on the owner's word,
with two additions the measurement asked for: the fold-in line is capped at 4 MiB (every reader replays
the journal, which now spans launches) and the engine's replay keeps ops as an index of slots (an insert
no longer moves 8,000 rows). On copies of the owner's dev profile and live log, four launches and 26.5 h
of play: a re-launch writes 74 B-4 KB instead of 25.3-26.1 MB, 108.7 MB in all became 32.7 MB, the
attach read and the per-beat ingest time are unchanged within noise, and the next read is byte for byte
the whole write. Play writes 0.53 MB an hour (0.23 before, the fold-ins now come in play). The table and
the traps: BRANCH_NOTES.md, "Engine state files", "No rewrite at launch". Not seen in the running app.
The estimates below are the report as written.

What makes the engine's two state files big, why opening the app writes about 23 MB, and what each storage
option would cost, measured on copies of the owner's data. Measurement only: no app or engine code changed.
Builds on [2026-12-05-resource-diet.md](2026-12-05-resource-diet.md) (the disk table),
[2026-12-05-checkpoint-binary-format.md](2026-12-05-checkpoint-binary-format.md) (codecs) and the journal
merged the same day (BRANCH_NOTES.md, "Engine state files: a journal beside each").

The owner (2026-12-05), word for word: "should we be using sqlite or some other small local database format
instead? Also why does opening the app cause 23MB of data, that doesn't make sense?", then "sure look at our
options".

## For the owner

1. Opening the app writes about 26 MB because the engine rewrites both files whole at every start (and every
   character switch) to fold in the last session's small change log, then a minute later restates your
   character's whole bucket (3 MB), of which 99.9% is already on disk. 87% of both files is archived history
   that never changes.
2. In play, today's change log writes about 0.5 MB an hour (it was about 350 MB an hour before today's merge,
   and still is in the installed 0.1.64 until the next release).
3. SQLite would write more, not less: on your data it writes 4 to 9 MB an hour in play (it writes whole 4 KB
   pages), its file is no smaller (18 to 34 MB), and it adds 1.7 MB of C code to the engine.
4. A compressed format would shrink the files 12 to 14 times (23 MB to 1.6-1.8 MB), but every reader on both
   sides changes and older builds could no longer read your history.
5. Recommended: keep JSON and the change log, and stop the start-up rewrite: fold the log in only when it is
   big, and write only what changed at start. Launch writes go from about 26 MB to about 0.02 MB, play to
   about 1.5 MB an hour, and nothing the app shows is lost.

## Answer

- **Recommendation: option (b)**, two engine changes and one app reader. (b1) at attach, keep appending to
  the journal it found instead of folding it into the file (fold in only past half the file, as during play,
  or when the journal ends torn); (b2) the generation's first record says only what differs from the
  bucket as read from disk, instead of restating the attached character's bucket whole; (b3)
  `resist/store.ts`, the one app reader left that reads the file alone, reads through
  `dataServer/stateJournal.ts readEngineState` like the other three. Per launch 26.1 MB to about 0.02 MB;
  per hour of play 0.48 to about 1.5 MB (the journal plus the rarer fold-ins); main's ledger read +18 ms
  on its worker; the writer thread's 0.5-0.9 s fold-in per launch is gone. Effort M, risk low-medium.
- **Not SQLite** (e): page-granular writes cost 9 to 18 times the journal in play, the file is no smaller,
  and it is a new storage engine on both sides of a two-process file. Its real gains (no file-then-journal
  read order trap, a per-mob query without loading the whole ledger in main) do not answer the disk question.
- **Not a binary format now** (d): the size win is real (1.6 MB as postcard + zstd, 1.8 MB as JSON + zstd),
  but with (b) the whole files are written rarely, so most of what compression would save is gone, while its
  cost (every reader in two languages, a downgrade that cannot read the files) stays.
- **Later, if wanted** (c, split): move the sealed archive buckets (87% of the bytes) into a file of their
  own that is written once per archive. The hot files drop to 3.0 MB, the engine stops reading 16.6 MB of
  ledger it only carries through, and every whole write is 3 MB. M-L, risk medium.

## How measured

- Copies of the owner's files, read only: prod (`everquest-companion-test`, the installed 0.1.64:
  `resist-ledger.json` 19.06 MB, `message-overlay.json` 4.02 MB, `spell-resist-cache.json` 18.27 MB) and
  dev (today's journal build, played 2026-12-05 03:37-04:00 log clock: the two files written whole at the
  launch's fold-in, 19.09 and 4.02 MB, plus `.journal` files of 2.54 and 0.68 MB, 18 and 19 records).
- Node 24.19 scripts for structure, content shrinks, zstd sizes (Node's zlib zstd, libzstd), SQLite
  (`node:sqlite`, SQLite 3.5x) and the app's own journal reader (`readEngineState`, run from the worktree
  with tsx). A scratch Rust crate (serde_json, postcard 1.2, zstd 0.14 at level 3, rusqlite 0.37 bundled;
  release build, its target folder deleted after) for the engine-side parse, codecs, SQLite read and the
  executable size. Medians of 3-5 runs, this PC (16 threads), the owner using it, so +-15%.
- Write volume per hour of play is the owner's real 21.4 minutes of journal records (18 write beats)
  replayed against each option, the same records for each.
- The sources are kept as text beside this file (`2026-12-05-state-file-options/`).

## A. What is in the files

### `resist-ledger.json` (19.06 MB, 61,123 rows)

| Bucket | Rows | MB | Weeks | Changes? |
| --- | ---: | ---: | ---: | --- |
| `archive:drywrought_oggok-20260812…` | 32,445 | 10.09 | 9 | never (sealed segment) |
| `archive:drywrought_oggok-20261006…` | 10,792 | 3.36 | 4 | never |
| `archive:drywrought_oggok-20261025…` | 9,843 | 3.12 | 4 | never |
| `drywrought_oggok` (live log) | 8,043 | 2.48 | 3 | re-derived at every attach |

- One row is one pooled binomial cell: mob, spell, family, caster kind and level, mob level, debuffs,
  rank, overchannel, caster classes and ISO week are the key (`resist/ledger.ts rowKey`); resist, land,
  `dmg` histogram, immune, variable are counts; `zone`, `mobLevelLo/Hi`, `firstTs`, `lastTs` ride along.
- Where the bytes go: key names 51% (rows 19.00 MB with names, 9.38 MB as bare value arrays). By field:
  zone 12.1%, mobKey 9.0%, spellKey 8.3%, firstTs 7.7%, lastTs 7.4%, overchannel 6.3%, casterKind 6.2%,
  dmg 5.9%, week 5.8%, casterLevel 5.7%, family 5.2%, the rest under 5% each.
- Read by nothing the app shows: `zone`, `firstTs`, `lastTs`, `mobLevelLo`, `mobLevelHi` (29% of the
  bytes). The estimator (`resistModel.ts`, `resistTerms.ts`, `resistDamage.ts`, `profile.ts`) reads the key
  fields and the counts only; `ledger.ts` merges `firstTs`/`lastTs` and nothing reads them back.
- Growth is real, not redundancy: about 3,600 rows (1.1 MB) per week of play, because the week is in the
  key and a cell rarely repeats across weeks. Rolling up every week past the decay floor (age 57+ days,
  all weighted 0.15, `resistDecay.ts`) merges only 61,123 to 59,018 rows (-3%). Each archive adds a sealed
  bucket (3-10 MB so far). Extrapolated: about 57 MB after a year of play on one character.

### `message-overlay.json` (4.02 MB, 23,662 messages)

| Bucket | Messages | Spell counts | MB |
| --- | ---: | ---: | ---: |
| `archive:…20260812…` | 11,298 | 29,128 | 1.96 |
| `archive:…20261006…` | 4,723 | 10,357 | 0.75 |
| `archive:…20261025…` | 4,584 | 11,009 | 0.79 |
| `drywrought_oggok` (live) | 3,057 | 7,393 | 0.53 |

- One message is an exact landing or wear-off text with the spells seen behind it and how often
  (`{"text","role","spells":[{"spell","count"}]}`). All of it is read: the engine's buffs module and main's
  spell DB (`appSpellDb.ts`) classify landing lines with it.
- 17,246 distinct texts; 4,279 appear in more than one bucket (buckets are per source on purpose, so a
  re-fold replaces its own counts). Texts carry mob names: cut at the verb, about 5,246 distinct shapes.
  464 distinct spell names. Grows with new mobs and each archive.

### `spell-resist-cache.json` (18.27 MB, prod and dev alike)

- A derived cache of the client's `spells_us.txt` (40.9 MB): 48,299 spells keyed by name; `slots` (effect
  slots, on the 27,922 spells with a duration) are 53% of it. Written by main's worker
  (`resistTableWorker.ts`, from `resist/spellTable.ts`) only when the client file's size or mtime changes
  (a game patch) or `SPELL_RESIST_CACHE_VERSION` moves (v11, 2026-11-30); last written 2026-12-03 19:30 in
  both profiles. So 18 MB once per patch, not per hour or per launch.
- Read once per launch, 10 s after the replay (`resist/warm.ts`), on a worker in slices: 20 ms read + 90 ms
  parse in Node. Feeds the resist card and con card, buff durations, the client heal and damage figures.
- zstd-3 would make it 1.56 MB; not worth a change for disk (one write per patch). `spellTable.ts`'s
  header still says "~1 MB cache": it is 18 MB since the effect slots (v6).

### Who reads what, and when

| Reader | File | When | How |
| --- | --- | --- | --- |
| engine `state.rs read` | both, + journals | every attach (launch, character switch) | whole, typed serde; ledger buckets other than the attached one are only carried through to the next write (the resist module publishes two counts) |
| main `data/overlayPersistence.ts loadUserSources` | overlay + journal | launch, before the attach | `readEngineState`, synchronous on main |
| main `resist/store.ts warmResistLedger` | ledger, file alone | once per run, 10 s after the replay (or the first con) | worker, in slices; seeds the mob page resist card and the con card |
| main `logArchive/engineBuckets.ts` | both + journals | an archive's capture; launch only when a stash is still to place | `readEngineState`; a placement writes the file whole and drops the journal |

## B. Why opening the app writes 23 MB (26 MB in all)

Read off the dev profile (today's build), in order:

1. **The fold-in, 23.1 MB.** At attach the engine finds the last session's journal, replays it, and has its
   writer thread rewrite both files whole with the journal folded in (`state_writer.rs settle`): 19.09 +
   4.02 MB, temp + fsync + rename each, 0.5-0.9 s of the writer thread. Why: `resist/store.ts` reads the
   ledger file alone, so the file must say everything by the time it reads (BRANCH_NOTES, the journal
   section). It happens on every attach that finds a journal, so every launch and every character switch
   made a minute or more after the last.
2. **The first record, 3.05 MB.** At the first write beat (a minute after going live) the journal starts
   with the attached character's bucket restated whole: ledger 2.51 MB (8,153 rows), overlay 0.53 MB
   (3,117 messages). Compared with the same bucket in the file written a minute earlier: 8,146 rows and
   3,099 messages are byte-identical; 4 + 3 rows and 15 + 3 messages changed or are new. As a diff it would
   be 2.3 KB + 16.9 KB.
3. Then play: one small record a minute when something moved, 0.48 MB an hour (ledger 0.08, overlay 0.41;
   an overlay op restates its whole message, every spell under it, when one count moves).

So 23.1 + 3.05 = 26.1 MB per launch, of which about 20 KB is news. 87% of the files (20.1 of 23.1 MB) are
the three sealed archive buckets, rewritten every launch unchanged.

## C. The options, measured

Per hour of play is the owner's 21.4 real minutes replayed; per launch is one attach that finds a journal.

| Option | On disk | Per hour of play | Per launch | Launch reads | Effort | Risk | Kept |
| --- | ---: | ---: | ---: | --- | --- | --- | --- |
| (a) today | 23.1 MB + journal | 0.48 MB (+4 MB once a session passes ~3.6 h) | 26.1 MB | engine parse 83 ms; main overlay 41 ms (sync), ledger 89 ms (worker) | 0 | built | all |
| (b) fold in only when big + diff first record | 23.1 MB + journal ≤ half | ~1.5 MB (0.48 + fold-ins about 1.0) | ~0.02 MB | engine same; main overlay 30-65 ms, ledger 107-237 ms (worker) | M | low-medium | all |
| (b1) alone, first record still restated | same | ~0.5 MB | 3 MB + a fold-in every 2-4 launches (est. ~10 MB average) | as (b) | S-M | low-medium | all |
| (c) split archive buckets out | 3.0 MB hot + 20.1 MB written once per archive | 0.48 MB | 6.1 MB as today, ~0.02 MB with (b) | engine ledger parse 70 to est. ~10 ms; main reads two files | M-L | medium | all |
| (c) tuples + string tables | 8.4 MB | est. 0.3-0.5 MB | est. ~9.5 MB as today | Node parse ledger 75 to 33 ms | L | medium-high (downgrade cannot read) | all |
| (c) drop unread fields | 17.6 MB | est. 0.4 MB | est. ~20 MB as today | Node parse ledger 75 to 45 ms | M | medium | loses zone, first/last seen (shown nowhere today) |
| (d) JSON + zstd-3 | 1.84 MB | 0.48 MB (journal stays JSON) | 1.84 + 3.05 MB as today | +14 ms unzip | M-L | medium-high | all |
| (d) postcard + zstd-3 | 1.61 MB | 0.48 MB | 1.61 + 3.05 MB as today | engine 62 ms; app needs a decoder | L | high | all |
| (e) SQLite, WAL | 17.7-33.5 MB | 4.4 MB to the WAL, up to 8.8 MB with checkpoints | 4.2-8.5 MB (restated) or ~0.2 MB (diff) | engine ledger 74 ms; main all rows 162 ms, one mob 0.13 ms | L | medium-high | all |

A day of 3 launches and 4 hours of play: (a) about 80 MB; (b) about 6 MB; (c) split alone about 20 MB;
(d) JSON + zstd alone about 17 MB; (e) 36-61 MB. The installed 0.1.64 (before the journal): about 1.4 GB.

### (a) As today

- Fold-in 23.1 MB + first record 3.05 MB per attach; play 0.48 MB/h measured live. The engine's own replay
  harness measured 0.04 MB/h after the first record (BRANCH_NOTES); the live sample is the real figure.
- In a session longer than about 3.6 h the overlay journal (0.53 MB first record + 0.41 MB/h) passes half
  its file (2.0 MB) and is folded in: one 4 MB write.

### (b) Fold in only when big, and a diff first record

- b1, engine: at attach, a journal that replays clean is kept (`Job::Bind` with its length, not
  `Job::Settle`); the next records append to it; the half-the-file rule folds it in later. A journal that
  ends torn or damaged is still folded in at attach, so no record is ever appended after a bad line.
- b2, engine: `StateDir::seeded` settles the trackers on the attached bucket as read (before the attach
  empties it), so the first record is ops against the disk's bucket; a row or message that is gone (an
  archive moved lines out of the live log) restates the bucket whole as today, since the journal has no
  delete op (BRANCH_NOTES trap).
- b3, app: `warmResistLedger` and `loadUserLedgerFile` read through `readEngineState` (the worker applies the
  journal before it posts slices). `userDataSeed.ts` copies from the original app's folder, which never had
  journals; the `start-companion` copy already takes journals.
- Write volume: per launch ~19 KB (+ the header). Fold-ins become rare: overlay at 2.0 MB of journal,
  about every 4.9 h of play (4 MB, about 0.82 MB/h averaged); ledger at 9.5 MB, about every 117 h (19 MB,
  0.16 MB/h). Total about 1.5 MB per hour of play, about 0 per launch. Raising the journal floor for the
  overlay to 4 MB would halve its fold-ins (about 1.0 MB/h in all) for a main overlay read of about 100 ms at
  worst.
- Read cost, measured with the app's own reader:

  | File | Alone | Today's journal | Diff-first + 21 min | ~0.2 MB | ~2 MB | At the fold-in line |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | ledger (worker) | 89 ms | 139 ms | 107 ms | 115 ms | 143 ms | 237 ms (9.6 MB) |
  | overlay (main, sync) | 26 ms | 41 ms | 30 ms | 27 ms | 64 ms | 65 ms (2.1 MB) |

  Most of a journal read's extra is the fingerprint of the base file (56-63 ms for the 19 MB ledger). The
  engine already replays at every attach, so its read does not change.
- Safety stays the journal's: fingerprint header, per-line fingerprints, all-or-nothing records, writer
  file-then-journal and reader journal-then-file. What grows: a journal now spans sessions, so a downgrade
  to an older build misses more of the attached characters' recent rows (each re-derived when that
  character is next attached, as today). Tests to extend: `state_track_tests.rs` (equality after every
  record and the torn-journal cuts, across two generations), the shared fixture, `tests/stateJournal.test.mts`.

### (c) Shrink the content

- Split the sealed archive buckets into a file of their own (written at the archive's placement, never by
  the engine): hot files 2.48 + 0.53 = 3.0 MB. Even with today's attach fold-in a launch writes 6.1 MB; with
  (b) about 0.02 MB. The engine would not need to read the ledger's archive buckets at all (it only carries
  them; the overlay's it does use), saving 16.6 MB of parse and 52,000 rows of memory per attach. Costs: two
  files for every reader, a one-time move of the `archive:` keys, and a downgrade whose placement copies the
  stashes back into the hot file (the newer build must then drop the duplicate key).
- Packed tuples, as the shipped baseline already is (`resist/baselineFile.ts`): ledger 10.87 MB with every
  field, 6.89 MB with string tables for mob, zone, spell, debuffs and week; overlay 2.40 and 1.52 MB. A
  format version bump on both sides, the journal's items, the archive stashes and the fixture; an older build
  then reads a version it does not know (the engine leaves such a ledger unwritten for the run, the app
  salvages it aside).
- Drop the fields nothing reads (zone, firstTs, lastTs, mobLevelLo/Hi): 13.61 MB. Loses where and when a
  cell was seen, which no screen shows today but is the only record of it. Not recommended.
- Roll up weeks past the decay floor: -3% (above). Not worth it.

### (d) Compact binary format

| File | Form | MB | Engine read | Engine write |
| --- | --- | ---: | --- | --- |
| ledger | JSON (today) | 19.06 | 70 ms parse | 38 ms |
| ledger | JSON + zstd-3 | 1.49 | 12 + 70 ms | 21 + 38 ms |
| ledger | postcard | 6.94 | 47 ms | 16 ms |
| ledger | postcard + zstd-3 | 1.30 | 6 + 47 ms | 17 + 16 ms |
| overlay | JSON (today) | 4.02 | 13 ms | 9 ms |
| overlay | JSON + zstd-3 | 0.35 | 2 + 13 ms | 5 + 9 ms |
| overlay | postcard | 2.09 | 7 ms | 3 ms |
| overlay | postcard + zstd-3 | 0.31 | 2 + 7 ms | 4 + 3 ms |

- 12-14x smaller on disk; read speed about the same (string allocation dominates both).
- The app's four readers are TypeScript. JSON + zstd they can read with Node's own `zlib.zstdDecompressSync`
  (Electron 45's Node 24.22.3); postcard would need a hand-written decoder kept in step with the Rust structs.
- The engine needs the `zstd` crate (+459-466 KB, C via `cc`) and `postcard` (+288 KB) (checkpoint audit,
  G); if the checkpoint's P2 adds them, the engine side costs nothing more. TRAP: postcard is not
  self-describing, so the `skip_serializing_if` the file structs use for optional fields cannot round-trip;
  separate wire structs.
- The journal stays JSON lines either way (records are small). Older builds cannot read a compressed file:
  they see an unreadable ledger (left unwritten by the engine, salvaged aside by the app) and an empty
  overlay.

### (e) SQLite

- Engine: `rusqlite` with the bundled SQLite: executable +1.66 MB (a probe binary 295 KB to 1.96 MB), a C
  compile of `sqlite3.c` in CI and in every tree that builds the engine (the shared build cache keeps it).
- Main: Electron 45.5.0's Node (24.22.3) exposes `node:sqlite` (SQLite 3.54.1), checked in Electron's node
  mode: no native module, no `better-sqlite3`, no rebuild per Electron version. Not tried inside the running
  main process.
- On disk: a column per field with a key index, ledger alone 17.7 MB (Rust); one JSON text per row keyed by
  the pooling key, both files 33.5 MB (40.6 MB with a key index for per-mob reads). SQLite does not compress.
- Write volume, the same 18 write beats: 1.57 MB to the WAL (each beat dirties about 20 pages of 4 KB for
  a few rows), 4.4 MB/h, and a checkpoint copies up to 382 pages (1.57 MB) into the file again: up to
  8.8 MB/h against the journal's 0.48. Restating the attached bucket at launch: 4.2 MB to the WAL (+ up to
  the same at checkpoint); a diff (7 rows, 18 messages) would be about 0.1-0.2 MB.
- Read: every row back in 162 ms (Node, both files) or the ledger in 74 ms (Rust); one mob's rows in
  0.13 ms with an index, which would let main's resist card stop holding the whole ledger.
- Gains: readers always see a committed state (no file-then-journal order trap, no fold-in for readers),
  per-mob reads. Costs: a new storage engine both sides, two processes on one database (WAL handles it;
  antivirus and file locks on Windows are new failure modes), a one-time import, older builds left reading
  a stale JSON. Other embedded stores (LMDB, redb) write copy-on-write pages too and have no TypeScript
  reader without a native module: same verdict, not measured.

## D. Recommendation

1. Build (b): b1 + b2 in the engine, b3 in main. Measure before and after with the engine's replay harness
   (`state_replay_tests.rs`, two attaches) and a live session on the dev build: MB per launch and per hour,
   main's ledger read time.
2. Then, if the launch reads or the file growth matter, (c) split: the hot files become 3 MB and the
   engine's attach read drops by 16.6 MB.
3. Leave SQLite and binary formats unless a later need is reading one mob at a time (SQLite) or the files
   reach a size where 70-90 ms parses hurt (a format change).

## E. Found on the way (not in scope)

- Main's resist card reads `resist-ledger.json` once per run (`resist/store.ts`, 10 s after the replay) and
  never again, so rows learned in a session reach the mob page and the con card at the next launch. The same
  before the journal.
- The installed 0.1.64 predates the journal: it rewrites both files whole every minute that changed
  something (about 350 MB an hour) until the next release.

## How to re-measure

Node 24 (`export PATH="/c/Users/jerem/AppData/Roaming/nvm/v24.19.0:$PATH"`), on COPIES of a profile:

- `node anatomy.mjs <dir>`, `anatomy2.mjs`, `anatomy3.mjs`: structure, fields, counts.
- `node shrink.mjs <dir> <out>`: content shrinks and zstd sizes.
- `node journal.mjs <dir>`, `firstdiff.mjs <dir>`: a journal's records; the first record against the file.
- `node sqlite-sim.mjs <dir with file + journal> <out>`: journal and SQLite write volume on the same records.
- From a worktree: `node --import tsx replay-cost.mts <dir> <out>` (imports `stateJournal.ts` by a
  `file:///` URL; fix the path).
- The Rust bench: copy the `rbench-*` files into a scratch crate (`src/lib.rs`, `src/main.rs`,
  `src/bin/size_*.rs`), `CARGO_TARGET_DIR=<scratch> cargo build --release`, run `sfo-bench <dir>`; delete
  the target folder after (RULES.md rule 18).
