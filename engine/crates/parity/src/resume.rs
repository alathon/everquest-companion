//! `parity <log> --resume-check <pcts> [--checkpoint-dir <dir>]` — the fold checkpoint law on a real
//! log, and what a checkpoint costs (`docs/community/plans/2026-12-05-engine-checkpoint.md`, P1).
//!
//! Each percentage names a cut: the end of the last complete line at or before that share of the
//! file (`100` is the whole file, the checkpoint a launch would write at its landing). One prefix
//! fold walks every cut and saves a checkpoint at each; carried on to the end it is the full read.
//! Then, per cut: a fresh fold restored from that checkpoint, handed the rest of the log, and
//! compared deep-equal with the full read on everything a reader is served (every module snapshot
//! and announce cursor, the combat snapshot, every fight's view), before and after the go-live
//! tick. One JSON line per cut on stdout: sizes and timings, `equal`, and the first difference.
//!
//! With `--checkpoint-dir`, the whole-file checkpoint is also written there (temp, fsync, rename,
//! the engine's writer order), read back and restored from the file, timed, and deleted. The
//! checkpoint holds data derived from the log, so it never stays.
//!
//! PRINTS, NEVER ASSERTS ON TIME: a wall clock is a claim about a machine.

use std::io::Write;
use std::path::Path;
use std::process::ExitCode;
use std::time::Instant;

use serde_json::{json, Value};

/// What the run was handed.
pub struct Ask<'a> {
    pub parser: &'a eqlog::Parser,
    pub bytes: &'a [u8],
    pub tz: eqlog::Tz,
    pub character: &'a str,
    pub file_name: &'a str,
    pub log_path: &'a str,
    pub pcts: &'a [f64],
    pub dir: Option<&'a str>,
}

fn ms(t: Instant) -> f64 {
    t.elapsed().as_secs_f64() * 1000.0
}

/// The end of the last complete line at or before `pct` of the file.
fn cut_at(bytes: &[u8], pct: f64) -> usize {
    let want = ((bytes.len() as f64) * pct / 100.0).round() as usize;
    let want = want.min(bytes.len());
    bytes[..want]
        .iter()
        .rposition(|&b| b == b'\n')
        .map_or(0, |i| i + 1)
}

/// Fold `bytes` from `offset`, seq continuing, as the engine's scan splits them.
fn feed(fold: &mut fold::Fold, parser: &eqlog::Parser, offset: u64, bytes: &[u8], seq: i64) -> i64 {
    let mut seq = seq;
    let mut core = eqlog::tail::TailCore::at(offset);
    let mut ev = eqlog::event::Ev::new();
    core.consume(bytes, |line| {
        if parser.parse_event(line, seq, &mut ev) {
            let (_json, payload) = ev.done();
            fold.on_primary(&fold::event::Event::typed(payload), false);
            seq += 1;
        }
    });
    seq
}

/// Everything a reader can be served, at the log's own instant.
fn everything(fold: &fold::Fold) -> Value {
    let now = fold.last_ts();
    let mut out = fold.registry.snapshots();
    let roster = fold.registry.roster();
    if let Some(combat) = fold.combat.as_ref() {
        out["combat"] = combat.snapshot(now, &fold::combat::SnapshotOpts::full(), roster);
        out["scopes"] = Value::Array(combat.walk_scopes(now, roster));
    }
    out["cursors"] = json!(fold.registry.published_seqs());
    out["events"] = json!(fold.events());
    out
}

/// The landing's go-live: the meter set live, one tick.
fn go_live(fold: &mut fold::Fold) {
    let at = fold.last_ts() + 90_000;
    if let Some(c) = fold.combat.as_mut() {
        c.set_live();
    }
    fold.tick(at);
}

/// Bytes per part, largest first.
fn part_sizes(body: &[u8]) -> Vec<(String, usize)> {
    let mut out: Vec<(String, usize)> = body
        .split(|&b| b == b'\n')
        .filter(|l| !l.is_empty())
        .map(|l| {
            let id = l.iter().position(|&b| b == b' ').unwrap_or(0);
            (String::from_utf8_lossy(&l[..id]).into_owned(), l.len())
        })
        .collect();
    out.sort_by_key(|part| std::cmp::Reverse(part.1));
    out
}

fn build(ask: &Ask<'_>) -> Option<fold::Fold> {
    crate::world(
        ask.parser,
        ask.bytes,
        ask.tz,
        ask.character,
        ask.file_name,
        ask.log_path,
    )
    .map(|(f, _, _)| f)
}

/// The file round trip: write (temp, fsync, rename), read, restore. Timings, and the restore's
/// own verdict; the file is deleted whatever happened.
fn through_disk(ask: &Ask<'_>, dir: &str, body: &[u8]) -> Value {
    let path = Path::new(dir).join("fold-checkpoint.parity.json");
    let tmp = path.with_extension("tmp");
    let t = Instant::now();
    let wrote = std::fs::File::create(&tmp)
        .and_then(|mut f| f.write_all(body).and_then(|()| f.sync_all()))
        .and_then(|()| std::fs::rename(&tmp, &path));
    let write_ms = ms(t);
    let t = Instant::now();
    let read = std::fs::read(&path);
    let read_ms = ms(t);
    let _ = std::fs::remove_file(&path);
    let _ = std::fs::remove_file(&tmp);
    let (Ok(()), Ok(read)) = (wrote, read) else {
        return json!({ "error": "could not write or read the checkpoint file" });
    };
    let Some(mut fresh) = build(ask) else {
        return json!({ "error": "no world" });
    };
    let t = Instant::now();
    let restored = fresh.restore_checkpoint(&read);
    json!({
        "writeMs": write_ms,
        "readMs": read_ms,
        "restoreMs": ms(t),
        "restored": restored.is_ok(),
    })
}

/// The run. Exit 1 when any cut's resumed fold differs from the full read.
pub fn run(ask: &Ask<'_>) -> ExitCode {
    let mut cuts: Vec<usize> = ask.pcts.iter().map(|&p| cut_at(ask.bytes, p)).collect();
    cuts.sort_unstable();
    cuts.dedup();
    let Some(mut full) = build(ask) else {
        return ExitCode::from(2);
    };
    let started = Instant::now();
    let mut saved: Vec<(usize, i64, Vec<u8>, f64)> = Vec::new();
    let (mut at, mut seq) = (0usize, 0i64);
    for &cut in &cuts {
        seq = feed(&mut full, ask.parser, at as u64, &ask.bytes[at..cut], seq);
        at = cut;
        let mut body = Vec::new();
        let t = Instant::now();
        if let Err(e) = full.save_checkpoint(&mut body) {
            eprintln!("parity: the checkpoint at byte {cut} could not be written: {e}");
            return ExitCode::FAILURE;
        }
        saved.push((cut, seq, body, ms(t)));
    }
    seq = feed(&mut full, ask.parser, at as u64, &ask.bytes[at..], seq);
    let full_ms = ms(started);
    let want = everything(&full);
    go_live(&mut full);
    let want_live = everything(&full);
    println!(
        "{}",
        json!({ "fullRead": { "bytes": ask.bytes.len(), "events": seq, "foldMs": full_ms } })
    );

    let mut all_equal = true;
    for (cut, cut_seq, body, save_ms) in &saved {
        let Some(mut resumed) = build(ask) else {
            return ExitCode::from(2);
        };
        let t = Instant::now();
        let restored = resumed.restore_checkpoint(body);
        let restore_ms = ms(t);
        let mut line = json!({
            "cut": cut,
            "pct": (*cut as f64) * 100.0 / (ask.bytes.len().max(1) as f64),
            "events": cut_seq,
            "bytes": body.len(),
            "saveMs": save_ms,
            "restoreMs": restore_ms,
            "parts": part_sizes(body).into_iter().take(10).collect::<Vec<_>>(),
        });
        if let Err(e) = restored {
            line["equal"] = json!(false);
            line["restoreError"] = json!(e);
            all_equal = false;
            println!("{line}");
            continue;
        }
        let t = Instant::now();
        feed(
            &mut resumed,
            ask.parser,
            *cut as u64,
            &ask.bytes[*cut..],
            *cut_seq,
        );
        line["restFoldMs"] = json!(ms(t));
        let diff = fold::first_difference(&want, &everything(&resumed));
        go_live(&mut resumed);
        let diff_live = fold::first_difference(&want_live, &everything(&resumed));
        line["equal"] = json!(diff.is_none() && diff_live.is_none());
        line["difference"] = json!(diff);
        line["differenceLive"] = json!(diff_live);
        all_equal &= diff.is_none() && diff_live.is_none();
        if *cut == ask.bytes.len() {
            if let Some(dir) = ask.dir {
                line["disk"] = through_disk(ask, dir, body);
            }
        }
        println!("{line}");
    }
    if all_equal {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}
