//! The state writer on a real log, measured: how many times each file is written, how many bytes
//! reach the disk, and how long the ingest thread is held on a write beat. Ignored by default — it
//! needs a log and a profile that are not in the repo — and run by hand against COPIES:
//!
//! ```text
//! EQC_STATE_LOG=<copy of eqlog_<Name>_<server>.txt> \
//! EQC_STATE_SEED=<dir holding copies of resist-ledger.json and message-overlay.json> \
//! EQC_STATE_OUT=<scratch dir, emptied first> \
//! EQC_STATE_LIVE_FROM="[Fri Dec 04" \
//! cargo test --release -p engined --lib state_replay -- --ignored --nocapture
//! ```
//!
//! Every line before the first one starting with `EQC_STATE_LIVE_FROM` is the launch read (no
//! beats); from there on the log is replayed as if it were being played: one heartbeat per second
//! of log time, the event stream interleaved at its own timestamps. A gap of more than ten minutes
//! between two lines is jumped (the app was closed or idle; an idle minute writes nothing anyway).

use super::FoldSink;
use crate::ingest::{Event, EventSink, SinkInputs};
use std::collections::BTreeMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime};

/// A gap longer than this between two lines is not ticked through.
const IDLE_JUMP_MS: i64 = 10 * 60 * 1000;

fn env_path(name: &str) -> Option<PathBuf> {
    std::env::var_os(name).map(PathBuf::from)
}

/// Every file in the profile, by name: size and modified time.
fn census(dir: &Path) -> BTreeMap<String, (u64, SystemTime)> {
    let mut out = BTreeMap::new();
    for entry in std::fs::read_dir(dir)
        .expect("the scratch profile")
        .flatten()
    {
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                out.insert(
                    entry.file_name().to_string_lossy().into_owned(),
                    (meta.len(), meta.modified().expect("an mtime")),
                );
            }
        }
    }
    out
}

/// What one write beat cost, per file touched.
#[derive(Default)]
struct Tally {
    writes: u64,
    bytes: u64,
    /// The generation's first write: the attached character's bucket restated, or a whole file.
    first: Option<u64>,
}

#[test]
#[ignore = "needs a log copy and a profile copy: see the module header"]
fn state_replay() {
    let (Some(log), Some(seed), Some(out)) = (
        env_path("EQC_STATE_LOG"),
        env_path("EQC_STATE_SEED"),
        env_path("EQC_STATE_OUT"),
    ) else {
        eprintln!("state_replay: EQC_STATE_LOG, EQC_STATE_SEED and EQC_STATE_OUT are required");
        return;
    };
    let live_from = std::env::var("EQC_STATE_LIVE_FROM").unwrap_or_default();
    let _ = std::fs::remove_dir_all(&out);
    std::fs::create_dir_all(&out).expect("the scratch profile");
    for name in ["resist-ledger.json", "message-overlay.json"] {
        std::fs::copy(seed.join(name), out.join(name)).expect("a seed copy");
    }

    let db = eqlog::spelldb::shared();
    let character = crate::ingest::character_of(&log);
    let parser = eqlog::parse::Parser::new(
        eqlog::Clock::new(eqlog::host_timezone()),
        Some(std::sync::Arc::clone(&db)),
        character.clone(),
    );
    let attach = Instant::now();
    let mut sink = FoldSink::new(&SinkInputs {
        log: &log,
        character: character.as_deref(),
        db: Some(&db),
        clock: parser.clock(),
        attached_at_ms: 1_800_000_000_000,
        state_dir: Some(&out),
    });
    let read_ms = attach.elapsed().as_secs_f64() * 1000.0;

    let mut text = Vec::new();
    std::fs::File::open(&log)
        .expect("the log copy")
        .read_to_end(&mut text)
        .expect("readable");
    let mut core = eqlog::tail::TailCore::at(0);
    let mut lines: Vec<String> = Vec::new();
    core.consume(&text, |line| lines.push(line.to_owned()));
    drop(text);

    let mut ev = eqlog::event::Ev::new();
    let mut seq: i64 = 0;
    let mut live = false;
    let mut next_tick: i64 = 0;
    let mut beats: u64 = 0;
    let mut ticked_ms: i64 = 0;
    let mut write_beat_ms: Vec<f64> = Vec::new();
    // The beat just before each write beat: what a beat costs with no write in it.
    let mut plain_beat_ms: Vec<f64> = Vec::new();
    let mut tallies: BTreeMap<String, Tally> = BTreeMap::new();
    let mut scan_ms = 0.0;
    let scanning = Instant::now();

    for line in &lines {
        if !live && !live_from.is_empty() && line.starts_with(&live_from) {
            live = true;
            scan_ms = scanning.elapsed().as_secs_f64() * 1000.0;
        }
        if !parser.parse_event(line, seq, &mut ev) {
            continue;
        }
        let (json, payload) = ev.done();
        let ts = payload.ts();
        if live {
            if next_tick == 0 || ts - next_tick > IDLE_JUMP_MS {
                next_tick = ts;
            }
            while next_tick <= ts {
                beats += 1;
                ticked_ms += 1000;
                let before = census(&out);
                let started = Instant::now();
                sink.tick(next_tick);
                let held = started.elapsed().as_secs_f64() * 1000.0;
                if (beats + 1).is_multiple_of(crate::state::WRITE_EVERY_BEATS) {
                    plain_beat_ms.push(held);
                }
                if beats.is_multiple_of(crate::state::WRITE_EVERY_BEATS) {
                    write_beat_ms.push(held);
                    settle_writes();
                    tally(&before, &census(&out), &mut tallies);
                }
                next_tick += 1000;
            }
        }
        sink.event(&Event {
            json,
            payload,
            seq,
            live,
        });
        seq += 1;
    }
    if !live {
        scan_ms = scanning.elapsed().as_secs_f64() * 1000.0;
    }

    let hours = ticked_ms as f64 / 3_600_000.0;
    let mut sorted = write_beat_ms.clone();
    sorted.sort_by(f64::total_cmp);
    let pick = |q: f64| -> f64 {
        if sorted.is_empty() {
            return 0.0;
        }
        let at = ((sorted.len() - 1) as f64 * q).round() as usize;
        sorted[at]
    };
    let held_total: f64 = write_beat_ms.iter().sum();
    let mut plain = plain_beat_ms.clone();
    plain.sort_by(f64::total_cmp);
    let plain_p50 = plain.get(plain.len() / 2).copied().unwrap_or(0.0);
    let plain_total: f64 = plain_beat_ms.iter().sum();
    eprintln!("state_replay: attach read {read_ms:.0} ms; scan {scan_ms:.0} ms; {seq} events");
    eprintln!(
        "state_replay: live {hours:.2} h of log time, {beats} beats, {} write beats",
        write_beat_ms.len()
    );
    eprintln!(
        "state_replay: ingest held per write beat: p50 {:.1} ms, p90 {:.1} ms, max {:.1} ms, total {:.0} ms ({:.0} ms/h)",
        pick(0.5),
        pick(0.9),
        pick(1.0),
        held_total,
        held_total / hours.max(1e-9)
    );
    eprintln!(
        "state_replay: the beat before each write beat (no write in it): p50 {plain_p50:.1} ms, total {plain_total:.0} ms; so the writes held the ingest {:.0} ms in all ({:.0} ms/h, {:.1} ms a write beat)",
        held_total - plain_total,
        (held_total - plain_total) / hours.max(1e-9),
        (held_total - plain_total) / write_beat_ms.len().max(1) as f64
    );
    let mut all = 0u64;
    for (name, t) in &tallies {
        all += t.bytes;
        let first = t.first.unwrap_or(0);
        eprintln!(
            "state_replay: {name}: {} writes, {:.2} MB, {:.2} MB/h, {:.1} writes/h; first write {:.2} MB, the rest {:.3} MB/h",
            t.writes,
            t.bytes as f64 / 1e6,
            t.bytes as f64 / 1e6 / hours.max(1e-9),
            t.writes as f64 / hours.max(1e-9),
            first as f64 / 1e6,
            (t.bytes - first) as f64 / 1e6 / hours.max(1e-9)
        );
    }
    eprintln!(
        "state_replay: all files: {:.2} MB, {:.2} MB/h",
        all as f64 / 1e6,
        all as f64 / 1e6 / hours.max(1e-9)
    );
    for (name, (len, _)) in census(&out) {
        eprintln!("state_replay: at the end {name} is {len} bytes");
    }

    // The proof: what the next attach loads from the disk is what it would load from the whole
    // files written from memory now (the format before the journal).
    let resist = sink.fold.registry.resist().expect("resist");
    let whole_ledger = serde_json::to_string(&resist.user_ledger_file()).expect("serializes");
    let buffs = sink.fold.registry.buffs().expect("buffs");
    let whole_overlay = serde_json::to_string(&fold::overlay_file::register_file_of(
        buffs.overlay_register(),
    ))
    .expect("serializes");
    // What the journal costs the next attach on the ingest thread: the same read, of the files
    // alone and of the files with their journals.
    settle_writes();
    for with_journal in [false, true] {
        let copy = out.with_extension(if with_journal {
            "with-journal"
        } else {
            "files-only"
        });
        let _ = std::fs::remove_dir_all(&copy);
        std::fs::create_dir_all(&copy).expect("a copy");
        for entry in std::fs::read_dir(&out).expect("the profile").flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if with_journal || !name.ends_with(".journal") {
                std::fs::copy(entry.path(), copy.join(&name)).expect("copied");
            }
        }
        let at = Instant::now();
        let _ = crate::state::StateDir::new(&copy).read();
        eprintln!(
            "state_replay: an attach's read, {}: {:.0} ms on the ingest thread",
            if with_journal {
                "files and journals"
            } else {
                "files alone"
            },
            at.elapsed().as_secs_f64() * 1000.0
        );
        settle_writes();
        let _ = std::fs::remove_dir_all(&copy);
    }
    let read_at = Instant::now();
    let back = crate::state::StateDir::new(&out).read();
    let read_ms = read_at.elapsed().as_secs_f64() * 1000.0;
    let today = fold::modules::resist::ledger_file::read_ledger(&whole_ledger).sources;
    assert_eq!(
        loaded_rows(back.resist),
        loaded_rows(today),
        "the ledger read back is not the whole write's"
    );
    let today = fold::overlay_file::seeds_of(fold::overlay_file::read_register(&whole_overlay));
    assert_eq!(
        format!("{:?}", back.overlay),
        format!("{today:?}"),
        "the overlay read back is not the whole write's"
    );
    let settle_at = Instant::now();
    settle_writes();
    eprintln!(
        "state_replay: the next attach reads the same state as the whole files (read {read_ms:.0} ms; compaction behind it {:.0} ms)",
        settle_at.elapsed().as_secs_f64() * 1000.0
    );
}

/// Every bucket seeded into a fresh ledger, then its rows in memory order: the state an attach
/// loads, not the bytes it loaded it from.
fn loaded_rows(sources: Vec<fold::modules::resist::ledger_file::LedgerSource>) -> Vec<String> {
    use fold::modules::resist::ledger::ResistLedgerStore;
    use fold::modules::resist::ledger_file::{seed_store, ResistRowFile};
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, sources);
    let mut out = Vec::new();
    for key in store.source_keys() {
        out.push(key.to_owned());
        for row in store.bucket(key).expect("listed").rows() {
            out.push(serde_json::to_string(&ResistRowFile::of(row)).expect("serializes"));
        }
    }
    out
}

/// Wait for the writes a beat queued, so the census after it sees them.
fn settle_writes() {
    crate::state::settle_writes();
}

/// Bytes a beat put on the disk, by file: a whole file's length when it was replaced, or what was
/// appended when it only grew in place (a journal).
fn tally(
    before: &BTreeMap<String, (u64, SystemTime)>,
    after: &BTreeMap<String, (u64, SystemTime)>,
    tallies: &mut BTreeMap<String, Tally>,
) {
    for (name, (len, mtime)) in after {
        let wrote = match before.get(name) {
            None => Some(*len),
            Some((was, then)) if then != mtime => {
                if name.ends_with(".journal") && len >= was {
                    Some(len - was)
                } else {
                    Some(*len)
                }
            }
            Some(_) => None,
        };
        if let Some(bytes) = wrote {
            let t = tallies.entry(name.clone()).or_default();
            t.writes += 1;
            t.bytes += bytes;
            t.first.get_or_insert(bytes);
        }
    }
}

/// Today's write, phase by phase, on a profile's own files: every bucket seeded and kept (the log
/// named is nobody's, so no bucket is discarded), then one build, serialize, fingerprint and
/// durable write of each file. Ignored for [`state_replay`]'s reason.
#[test]
#[ignore = "needs a profile copy: see the module header"]
fn state_write_cost() {
    let (Some(seed), Some(out)) = (env_path("EQC_STATE_SEED"), env_path("EQC_STATE_OUT")) else {
        eprintln!("state_write_cost: EQC_STATE_SEED and EQC_STATE_OUT are required");
        return;
    };
    let _ = std::fs::remove_dir_all(&out);
    std::fs::create_dir_all(&out).expect("the scratch profile");
    for name in ["resist-ledger.json", "message-overlay.json"] {
        std::fs::copy(seed.join(name), out.join(name)).expect("a seed copy");
    }
    let log = out.join("eqlog_Nobody_nowhere.txt");
    let clock = eqlog::Clock::new(eqlog::host_timezone());
    let started = Instant::now();
    let sink = FoldSink::new(&SinkInputs {
        log: &log,
        character: Some("Nobody"),
        db: None,
        clock: &clock,
        attached_at_ms: 1_800_000_000_000,
        state_dir: Some(&out),
    });
    eprintln!(
        "state_write_cost: attach read + seed {:.0} ms",
        started.elapsed().as_secs_f64() * 1000.0
    );
    for round in 0..3 {
        let resist = sink.fold.registry.resist().expect("resist");
        let t = Instant::now();
        let file = resist.user_ledger_file();
        let build = t.elapsed().as_secs_f64() * 1000.0;
        let t = Instant::now();
        let text = serde_json::to_string(&file).expect("serializes");
        let ser = t.elapsed().as_secs_f64() * 1000.0;
        let t = Instant::now();
        let stamp = crate::state::fingerprint(&text);
        let fp = t.elapsed().as_secs_f64() * 1000.0;
        let t = Instant::now();
        crate::state::write_durable(&out.join("resist-ledger.json"), &text).expect("written");
        let disk = t.elapsed().as_secs_f64() * 1000.0;
        eprintln!(
            "state_write_cost[{round}] ledger {} bytes: build {build:.1} ms, serialize {ser:.1} ms, fingerprint {fp:.1} ms ({stamp}), write+fsync+rename {disk:.1} ms",
            text.len()
        );
        let buffs = sink.fold.registry.buffs().expect("buffs");
        let t = Instant::now();
        let file = fold::overlay_file::register_file_of(buffs.overlay_register());
        let build = t.elapsed().as_secs_f64() * 1000.0;
        let t = Instant::now();
        let text = serde_json::to_string(&file).expect("serializes");
        let ser = t.elapsed().as_secs_f64() * 1000.0;
        let t = Instant::now();
        let stamp = crate::state::fingerprint(&text);
        let fp = t.elapsed().as_secs_f64() * 1000.0;
        let t = Instant::now();
        crate::state::write_durable(&out.join("message-overlay.json"), &text).expect("written");
        let disk = t.elapsed().as_secs_f64() * 1000.0;
        eprintln!(
            "state_write_cost[{round}] overlay {} bytes: build {build:.1} ms, serialize {ser:.1} ms, fingerprint {fp:.1} ms ({stamp}), write+fsync+rename {disk:.1} ms",
            text.len()
        );
    }
}
