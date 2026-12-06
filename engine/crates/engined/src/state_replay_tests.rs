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
        let _ = crate::state::StateDir::new(&copy).read(None);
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
    let back = crate::state::StateDir::new(&out).read(None);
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

/// What one launch and the play after it cost, as [`state_two_launches`] reports it.
#[derive(Default)]
struct Session {
    /// `FoldSink::new`: the files and journals read, replayed and seeded, on the ingest thread.
    attach_ms: f64,
    /// What the writer did for the attach before the first beat (a fold-in, or nothing).
    attach_bytes: u64,
    attach_writer_ms: f64,
    hours: f64,
    write_beats: usize,
    /// The ingest thread held per write beat, in order.
    held: Vec<f64>,
    /// Bytes the first write beat put on the disk, and every later one.
    first_beat_bytes: u64,
    /// The first write beat's bytes by file.
    first_beat_files: Vec<(String, u64)>,
    later_bytes: u64,
    /// Whole writes of either file after the attach (fold-ins and whole writes from memory).
    whole_writes: u64,
}

/// One launch: attach (read, seed), fold every line before `live_from` as the launch read, then
/// play from there to `stop_before` (or the end) with a beat per second of log time.
fn launch(
    log: &Path,
    out: &Path,
    lines: &[String],
    live_from: &str,
    stop_before: Option<&str>,
) -> (FoldSink, Session) {
    let mut s = Session::default();
    let db = eqlog::spelldb::shared();
    let character = crate::ingest::character_of(log);
    let parser = eqlog::parse::Parser::new(
        eqlog::Clock::new(eqlog::host_timezone()),
        Some(std::sync::Arc::clone(&db)),
        character.clone(),
    );
    let before = census(out);
    let attach = Instant::now();
    let mut sink = FoldSink::new(&SinkInputs {
        log,
        character: character.as_deref(),
        db: Some(&db),
        clock: parser.clock(),
        attached_at_ms: 1_800_000_000_000,
        state_dir: Some(out),
    });
    s.attach_ms = attach.elapsed().as_secs_f64() * 1000.0;
    let writer = Instant::now();
    settle_writes();
    s.attach_writer_ms = writer.elapsed().as_secs_f64() * 1000.0;
    let mut attach_tally = BTreeMap::new();
    tally(&before, &census(out), &mut attach_tally);
    s.attach_bytes = attach_tally.values().map(|t| t.bytes).sum();

    let mut ev = eqlog::event::Ev::new();
    let mut seq: i64 = 0;
    let mut live = false;
    let mut next_tick: i64 = 0;
    let mut beats: u64 = 0;
    let mut ticked_ms: i64 = 0;
    for line in lines {
        if stop_before.is_some_and(|stop| line.starts_with(stop)) {
            break;
        }
        if !live && line.starts_with(live_from) {
            live = true;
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
                let write_beat = beats.is_multiple_of(crate::state::WRITE_EVERY_BEATS);
                let before = if write_beat {
                    census(out)
                } else {
                    BTreeMap::new()
                };
                let started = Instant::now();
                sink.tick(next_tick);
                let held = started.elapsed().as_secs_f64() * 1000.0;
                if write_beat {
                    s.held.push(held);
                    settle_writes();
                    let after = census(out);
                    let mut t = BTreeMap::new();
                    tally(&before, &after, &mut t);
                    let bytes: u64 = t.values().map(|t| t.bytes).sum();
                    s.whole_writes += t
                        .keys()
                        .filter(|name| name.ends_with(".json") && before.contains_key(*name))
                        .count() as u64;
                    if s.write_beats == 0 {
                        s.first_beat_bytes = bytes;
                        s.first_beat_files =
                            t.iter().map(|(name, t)| (name.clone(), t.bytes)).collect();
                    } else {
                        s.later_bytes += bytes;
                    }
                    s.write_beats += 1;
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
    s.hours = ticked_ms as f64 / 3_600_000.0;
    (sink, s)
}

fn report(name: &str, s: &Session) {
    let mut sorted = s.held.clone();
    sorted.sort_by(f64::total_cmp);
    let pick = |q: f64| -> f64 {
        if sorted.is_empty() {
            return 0.0;
        }
        sorted[((sorted.len() - 1) as f64 * q).round() as usize]
    };
    eprintln!(
        "two_launches[{name}]: attach {:.0} ms on the ingest thread; the writer then wrote {:.2} MB in {:.0} ms",
        s.attach_ms,
        s.attach_bytes as f64 / 1e6,
        s.attach_writer_ms
    );
    eprintln!(
        "two_launches[{name}]: first write beat {:.3} MB (held {:.1} ms); play {:.2} h, {} write beats, later beats {:.3} MB ({:.3} MB/h), {} whole write(s)",
        s.first_beat_bytes as f64 / 1e6,
        s.held.first().copied().unwrap_or(0.0),
        s.hours,
        s.write_beats,
        s.later_bytes as f64 / 1e6,
        s.later_bytes as f64 / 1e6 / s.hours.max(1e-9),
        s.whole_writes
    );
    eprintln!(
        "two_launches[{name}]: the first write beat by file: {:?}",
        s.first_beat_files
    );
    eprintln!(
        "two_launches[{name}]: per launch {:.3} MB (attach + first beat); ingest held per write beat p50 {:.1} ms, p90 {:.1} ms, max {:.1} ms",
        (s.attach_bytes + s.first_beat_bytes) as f64 / 1e6,
        pick(0.5),
        pick(0.9),
        pick(1.0)
    );
}

/// Several launches on the same profile copy, the way a player has them: the first on the profile
/// as it was copied (files and their journals), each next one after the play before it. What each
/// launch writes, what play writes, and whether the next read is the whole write's state. Ignored
/// for [`state_replay`]'s reason; run by hand against COPIES:
///
/// ```text
/// EQC_STATE_LOG=<copy of eqlog_<Name>_<server>.txt> /// EQC_STATE_SEED=<dir: copies of both files, and their .journal files if any> /// EQC_STATE_OUT=<scratch dir, emptied first> /// EQC_STATE_LAUNCHES="[Tue Dec 01|[Wed Dec 02|[Thu Dec 03|[Sat Dec 05" /// cargo test --release -p engined --bin engined state_two_launches -- --ignored --nocapture
/// ```
///
/// Each launch folds every line before its own start as the launch read and plays until the next
/// launch's start (the last to the end of the log). A launch on a profile whose attached bucket
/// holds rows the log has not reached yet (a copy taken later than the first start) restates that
/// bucket, which is right but not a launch a player has: the re-launches are the real ones.
///
/// With `EQC_STATE_WHOLE=<dir>`, the whole files a write from memory would give at the end are
/// written there, and each launch's starting profile is kept beside `EQC_STATE_OUT` as
/// `<out>.before-<n>`, for the app's reader to be timed and compared on (`readEngineState`).
#[test]
#[ignore = "needs a log copy and a profile copy: see the doc comment"]
fn state_two_launches() {
    let (Some(log), Some(seed), Some(out)) = (
        env_path("EQC_STATE_LOG"),
        env_path("EQC_STATE_SEED"),
        env_path("EQC_STATE_OUT"),
    ) else {
        eprintln!(
            "state_two_launches: EQC_STATE_LOG, EQC_STATE_SEED and EQC_STATE_OUT are required"
        );
        return;
    };
    let starts: Vec<String> = std::env::var("EQC_STATE_LAUNCHES")
        .expect("EQC_STATE_LAUNCHES")
        .split('|')
        .map(str::to_owned)
        .collect();
    let keep = env_path("EQC_STATE_WHOLE").is_some();
    let _ = std::fs::remove_dir_all(&out);
    std::fs::create_dir_all(&out).expect("the scratch profile");
    for name in [
        "resist-ledger.json",
        "message-overlay.json",
        "resist-ledger.json.journal",
        "message-overlay.json.journal",
    ] {
        if seed.join(name).exists() {
            std::fs::copy(seed.join(name), out.join(name)).expect("a seed copy");
        }
    }
    let mut text = Vec::new();
    std::fs::File::open(&log)
        .expect("the log copy")
        .read_to_end(&mut text)
        .expect("readable");
    let mut core = eqlog::tail::TailCore::at(0);
    let mut lines: Vec<String> = Vec::new();
    core.consume(&text, |line| lines.push(line.to_owned()));
    drop(text);

    // The attached character's bucket key, which the attach's read takes the disk's copy of.
    let character = crate::ingest::character_of(&log);
    let clock = eqlog::Clock::new(eqlog::host_timezone());
    let own = super::source_key(&SinkInputs {
        log: &log,
        character: character.as_deref(),
        db: None,
        clock: &clock,
        attached_at_ms: 0,
        state_dir: None,
    });
    let mut sessions = Vec::new();
    let mut sink = None;
    for (n, start) in starts.iter().enumerate() {
        drop(sink.take());
        let label = format!("launch {} at {start}", n + 1);
        for (name, (len, _)) in census(&out) {
            eprintln!("two_launches: before {label} {name} is {len} bytes");
        }
        if keep {
            copy_dir(&out, &out.with_extension(format!("before-{}", n + 1)));
        }
        probe_read(&out, &own, &label);
        let (s, session) = launch(
            &log,
            &out,
            &lines,
            start,
            starts.get(n + 1).map(String::as_str),
        );
        report(&label, &session);
        sink = Some(s);
        sessions.push(session);
    }
    let sink = sink.expect("one launch at least");
    let hours: f64 = sessions.iter().map(|s| s.hours).sum();
    let play: u64 = sessions.iter().map(|s| s.later_bytes).sum();
    let relaunch: Vec<u64> = sessions
        .iter()
        .skip(1)
        .map(|s| s.attach_bytes + s.first_beat_bytes)
        .collect();
    eprintln!(
        "two_launches: all sessions {hours:.2} h of play, later beats {:.3} MB/h; the re-launches wrote {:?} bytes each (attach + first beat)",
        play as f64 / 1e6 / hours.max(1e-9),
        relaunch
    );
    settle_writes();
    for (name, (len, _)) in census(&out) {
        eprintln!("two_launches: at the end {name} is {len} bytes");
    }

    // The proof, as `state_replay`'s: the next attach loads what the whole files would give.
    let resist = sink.fold.registry.resist().expect("resist");
    let whole_ledger = serde_json::to_string(&resist.user_ledger_file()).expect("serializes");
    let buffs = sink.fold.registry.buffs().expect("buffs");
    let whole_overlay = serde_json::to_string(&fold::overlay_file::register_file_of(
        buffs.overlay_register(),
    ))
    .expect("serializes");
    if let Some(dir) = env_path("EQC_STATE_WHOLE") {
        let _ = std::fs::create_dir_all(&dir);
        std::fs::write(dir.join("resist-ledger.json"), &whole_ledger).expect("written");
        std::fs::write(dir.join("message-overlay.json"), &whole_overlay).expect("written");
    }
    // The file amended by its journal, byte for byte, as the writer would fold it in now.
    let read = |name: &str| std::fs::read_to_string(out.join(name)).unwrap_or_default();
    let ledger_on_disk = match crate::state_journal::compact_ledger(
        &read("resist-ledger.json"),
        &read("resist-ledger.json.journal"),
    ) {
        (Some(text), _) => text,
        (None, _) => read("resist-ledger.json"),
    };
    let overlay_on_disk = match crate::state_journal::compact_overlay(
        &read("message-overlay.json"),
        &read("message-overlay.json.journal"),
    ) {
        (Some(text), _) => text,
        (None, _) => read("message-overlay.json"),
    };
    eprintln!(
        "two_launches: ledger on disk (file + journal) {} the whole write ({} and {} bytes)",
        if ledger_on_disk == whole_ledger {
            "is byte for byte"
        } else {
            "is NOT byte for byte"
        },
        ledger_on_disk.len(),
        whole_ledger.len()
    );
    eprintln!(
        "two_launches: overlay on disk (file + journal) {} the whole write ({} and {} bytes)",
        if overlay_on_disk == whole_overlay {
            "is byte for byte"
        } else {
            "is NOT byte for byte"
        },
        overlay_on_disk.len(),
        whole_overlay.len()
    );
    let read_at = Instant::now();
    let back = crate::state::StateDir::new(&out).read(None);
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
    settle_writes();
    eprintln!("two_launches: the next attach reads the whole write's state (read {read_ms:.0} ms)");
}

/// Where an attach's read of a profile's state files goes, step by step: run by hand on a copy,
/// `EQC_STATE_SEED=<dir> EQC_STATE_OWN=<bucket key>`.
#[test]
#[ignore = "needs a profile copy"]
fn state_read_breakdown() {
    use crate::state::fingerprint;
    use crate::state_journal::{replay, NewBucket};
    let Some(dir) = env_path("EQC_STATE_SEED") else {
        return;
    };
    let own = std::env::var("EQC_STATE_OWN").unwrap_or_default();
    let read = |name: &str| std::fs::read_to_string(dir.join(name)).unwrap_or_default();
    for _ in 0..3 {
        let mut line = String::new();
        let mut lap = Instant::now();
        let mut step = |what: &str, line: &mut String| {
            line.push_str(&format!(
                " {what} {:.0}",
                lap.elapsed().as_secs_f64() * 1000.0
            ));
            lap = Instant::now();
        };
        let text = read("resist-ledger.json");
        let journal = read("resist-ledger.json.journal");
        step("slurp", &mut line);
        let mut ledger = fold::modules::resist::ledger_file::read_ledger(&text);
        step("parse", &mut line);
        let at = fingerprint(&text);
        step("fingerprint", &mut line);
        let how = replay(&mut ledger.sources, None, &at, &journal, NewBucket::Sorted);
        step(&format!("replay({} rec)", how.applied), &mut line);
        let mine = ledger.sources.iter().find(|s| s.key == own);
        let disk = mine.and_then(|s| crate::state_track::OnDisk::of_rows(&s.rows));
        step("on_disk", &mut line);
        let text = read("message-overlay.json");
        let journal = read("message-overlay.json.journal");
        let mut overlay = fold::overlay_file::read_register(&text);
        let at = fingerprint(&text);
        replay(&mut overlay, None, &at, &journal, NewBucket::Appended);
        step("overlay all", &mut line);
        let mine = overlay.iter().find(|s| s.key == own);
        let odisk = mine.and_then(|s| crate::state_track::OnDisk::of_messages(&s.messages));
        step("overlay on_disk", &mut line);
        eprintln!(
            "read_breakdown (ms):{line}; disk copies {} {}",
            disk.is_some(),
            odisk.is_some()
        );
    }
}

/// A directory's files copied into another, emptied first.
fn copy_dir(from: &Path, to: &Path) {
    let _ = std::fs::remove_dir_all(to);
    std::fs::create_dir_all(to).expect("a copy");
    for entry in std::fs::read_dir(from).expect("the profile").flatten() {
        std::fs::copy(entry.path(), to.join(entry.file_name())).expect("copied");
    }
}

/// An attach's read of the state files alone (`StateDir::read`, what the ingest thread waits for
/// before the first byte is folded), and what the writer then does for it, on fresh copies of
/// `dir`: the median of five.
fn probe_read(dir: &Path, own: &str, label: &str) {
    let probe = dir.with_extension("probe");
    let (mut read, mut writer, mut bytes) = (Vec::new(), Vec::new(), 0u64);
    for _ in 0..5 {
        copy_dir(dir, &probe);
        let before = census(&probe);
        let at = Instant::now();
        let state = crate::state::StateDir::new(&probe).read(Some(own));
        read.push(at.elapsed().as_secs_f64() * 1000.0);
        drop(state);
        let at = Instant::now();
        settle_writes();
        writer.push(at.elapsed().as_secs_f64() * 1000.0);
        let mut t = BTreeMap::new();
        tally(&before, &census(&probe), &mut t);
        bytes = t.values().map(|t| t.bytes).sum();
    }
    let median = |mut v: Vec<f64>| {
        v.sort_by(f64::total_cmp);
        v[v.len() / 2]
    };
    eprintln!(
        "two_launches: read probe, {label}: the attach's read {:.0} ms (median of 5); the writer then {:.0} ms, {:.2} MB",
        median(read),
        median(writer),
        bytes as f64 / 1e6
    );
    let _ = std::fs::remove_dir_all(&probe);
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
