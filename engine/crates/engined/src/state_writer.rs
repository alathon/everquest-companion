//! The thread that puts the state files on the disk, so the ingest thread never waits for one.
//!
//! The ingest thread decides WHAT to write (`state_track` builds a journal record, or the whole file
//! when the journal cannot say it) and hands it here; this thread frames it, appends or replaces,
//! flushes to the device, and compacts. One thread for the whole process, so every write to a file
//! happens in the order it was asked for, and an attach waits for the previous generation's writes
//! before it reads ([`barrier`]).
//!
//! A write that fails sets [`StateFile::take_needs_whole`]: the ingest thread then writes the whole
//! file from memory on its next write beat, which also takes the journal away. Until then this
//! thread appends nothing more to that file, so a record never follows a line that may be torn.
//!
//! The file this engine read at attach is the only one its journal may amend. Before every append
//! the file's length and modified time are compared with the ones this thread last wrote or read;
//! a file written by anyone else since is answered with a whole write rather than a journal it would
//! no longer match.
//!
//! A journal spans launches (2026-12-05). At attach, one that replayed clean onto the file read and
//! is still short of the fold-in line is kept, and the generation's records are appended to it: a
//! fold-in at every attach rewrote both files whole (23 MB on the owner's profile) to say what the
//! journal already said. A journal past the line, one that ends in a damaged line (no record is ever
//! appended after a bad one), and one beside a file that is gone are folded in at attach as before;
//! a stale one is taken away. So a journal is never longer than the fold-in line plus one record,
//! and the line has a ceiling ([`COMPACT_CEILING`]) because every attach replays it.
//!
//! When the thread cannot be started, or has stopped, every job runs on the caller's thread: slower,
//! never lost.

use std::fs::{self, File, OpenOptions};
use std::io::{ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime};

use crate::spawn::DIAGNOSTIC_PREFIX;
use crate::state::{fingerprint, write_durable};
use crate::state_journal::{self, Ending, Replay};

/// A journal is folded into its file once it is larger than this share of the file...
const COMPACT_SHARE: u64 = 2;
/// ...and never while it is smaller than this...
const COMPACT_FLOOR: u64 = 1 << 20;
/// ...and always once it is larger than this. A journal spans launches, and every reader replays
/// it: each attach on the ingest thread before the first byte is folded (about 6 ms a MB of ledger
/// records), and the resist card's read on main's worker (about 15 ms a MB). The design before
/// kept one session's journal, its first record the attached bucket restated (2.5-3.7 MB on the
/// owner's 19 MB ledger), so at this ceiling a reader replays about what it did then; half of that
/// ledger (9.6 MB) would cost the card's read about 150 ms more late in a journal's life. The
/// overlay's half (2 MB on the owner's) is under it.
const COMPACT_CEILING: u64 = 4 << 20;

/// Which of the two files: they compact through different shapes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Ledger,
    Overlay,
}

/// A file's length and modified time: how this thread tells its own last write from anyone else's.
pub type Stamp = Option<(u64, SystemTime)>;

/// The stamp of the file at `path`, `None` when there is none.
#[must_use]
pub fn stamp_of(path: &Path) -> Stamp {
    fs::metadata(path)
        .ok()
        .and_then(|m| m.modified().ok().map(|t| (m.len(), t)))
}

/// One state file and its journal, shared by the generation that writes it and this thread.
pub struct StateFile {
    pub base: PathBuf,
    pub journal: PathBuf,
    kind: Kind,
    needs_whole: AtomicBool,
    disk: Mutex<Disk>,
}

/// What this thread knows about the file on the disk.
#[derive(Default)]
struct Disk {
    /// The fingerprint of the file's whole text: what a journal amending it names in its header.
    fingerprint: Option<String>,
    /// The file as this thread last wrote it or the attach read it.
    stamp: Stamp,
    /// The journal's length, when this thread has one going.
    journal_len: Option<u64>,
    /// A write failed: nothing more is appended until a whole write lands.
    failed: bool,
    /// The journal is folded in once it passes this.
    compact_at: u64,
}

impl StateFile {
    #[must_use]
    pub fn new(base: PathBuf, kind: Kind) -> Arc<Self> {
        let journal = base.with_file_name(state_journal::journal_name(
            &base
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default(),
        ));
        Arc::new(StateFile {
            base,
            journal,
            kind,
            needs_whole: AtomicBool::new(false),
            disk: Mutex::new(Disk::default()),
        })
    }

    /// Whether a write failed or was refused since this was last asked, so the next write must be
    /// the whole file. Asking clears it.
    pub fn take_needs_whole(&self) -> bool {
        self.needs_whole.swap(false, Ordering::SeqCst)
    }

    fn disk(&self) -> std::sync::MutexGuard<'_, Disk> {
        // A poisoned lock is a job that panicked mid-way: what it knew is suspect, so the next write
        // is whole and nothing is appended until it lands.
        self.disk.lock().unwrap_or_else(|poisoned| {
            let mut disk = poisoned.into_inner();
            disk.failed = true;
            self.needs_whole.store(true, Ordering::SeqCst);
            disk
        })
    }

    fn fail(&self, disk: &mut Disk, what: &str, e: &dyn std::fmt::Display) {
        eprintln!(
            "{DIAGNOSTIC_PREFIX} state: {} {what} ({e}); the next write is the whole file",
            self.base.display()
        );
        disk.failed = true;
        self.needs_whole.store(true, Ordering::SeqCst);
    }
}

/// What the ingest thread asks of this one.
pub enum Job {
    /// At attach: the file as read, which a journal amends, and the journal found beside it with how
    /// the attach's replay of it ended. Kept or folded in: see the module header.
    Attach {
        file: Arc<StateFile>,
        text: String,
        /// The fingerprint of `text`, when the read already took it (it does to replay a journal).
        base: Option<String>,
        stamp: Stamp,
        journal: Option<(String, Ending)>,
    },
    /// The whole file, from memory. Takes the journal away.
    Whole { file: Arc<StateFile>, text: String },
    /// One journal record: appended to the journal going, or the first of a new one when there is
    /// none (after a whole write, or at an attach that found none or folded it in).
    Record { file: Arc<StateFile>, json: String },
    /// Answered once every job before it has run.
    Barrier(Sender<()>),
}

/// The process's one writer, started on first use. `None` inside when it could not be started.
fn queue() -> &'static Mutex<Option<Sender<Job>>> {
    static QUEUE: OnceLock<Mutex<Option<Sender<Job>>>> = OnceLock::new();
    QUEUE.get_or_init(|| {
        let (tx, rx) = channel::<Job>();
        let started = std::thread::Builder::new()
            .name("engined-state".to_owned())
            .spawn(move || {
                for job in rx {
                    // A job that panics must not take the thread, and with it every later write.
                    // `StateFile::disk` turns the poisoned lock into a whole write.
                    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(job)));
                }
            });
        match started {
            Ok(_) => Mutex::new(Some(tx)),
            Err(e) => {
                eprintln!("{DIAGNOSTIC_PREFIX} state: no writer thread ({e}); writes run inline");
                Mutex::new(None)
            }
        }
    })
}

/// Hand a job to the writer, or run it here when there is none.
pub fn submit(job: Job) {
    let job = match queue().lock() {
        Ok(tx) => match tx.as_ref() {
            Some(tx) => match tx.send(job) {
                Ok(()) => return,
                Err(back) => back.0,
            },
            None => job,
        },
        Err(_) => job,
    };
    run(job);
}

/// Wait until every job submitted so far has run, at most `limit`. True when they all have.
pub fn barrier(limit: Duration) -> bool {
    let (tx, rx) = channel();
    submit(Job::Barrier(tx));
    rx.recv_timeout(limit).is_ok()
}

fn run(job: Job) {
    match job {
        Job::Attach {
            file,
            text,
            base,
            stamp,
            journal,
        } => attach(&file, &text, base, stamp, journal),
        Job::Whole { file, text } => whole(&file, &text),
        Job::Record { file, json } => record(&file, &json),
        Job::Barrier(done) => {
            let _ = done.send(());
        }
    }
}

fn compact_at(base_len: u64) -> u64 {
    (base_len / COMPACT_SHARE).clamp(COMPACT_FLOOR, COMPACT_CEILING)
}

/// What the attach read: remembered, and its journal kept or folded in (module header).
fn attach(
    file: &StateFile,
    text: &str,
    base: Option<String>,
    stamp: Stamp,
    journal: Option<(String, Ending)>,
) {
    let mut disk = file.disk();
    *disk = Disk {
        fingerprint: Some(base.unwrap_or_else(|| fingerprint(text))),
        stamp,
        compact_at: compact_at(text.len() as u64),
        ..Disk::default()
    };
    let Some((journal, ending)) = journal else {
        return;
    };
    let len = journal.len() as u64;
    if ending == Ending::Clean && !text.is_empty() && len <= disk.compact_at {
        disk.journal_len = Some(len);
        return;
    }
    settle(file, &mut disk, text, &journal);
}

/// The journal read at attach, folded into the file read at attach.
fn settle(file: &StateFile, disk: &mut Disk, text: &str, journal: &str) {
    let started = std::time::Instant::now();
    let (merged, replay) = compact(file.kind, text, journal);
    note_replay(file, replay);
    match merged {
        Some(merged) => {
            replace(file, disk, &merged);
            if !disk.failed {
                eprintln!(
                    "{DIAGNOSTIC_PREFIX} state: {} record(s) of {} folded into the file ({} bytes) in {} ms",
                    replay.applied,
                    file.journal.display(),
                    merged.len(),
                    started.elapsed().as_millis()
                );
            }
        }
        // Nothing in it for this file (stale, empty, or damaged before its first record): the file
        // already says everything there is, and the journal goes.
        None => {
            if let Err(e) = remove(&file.journal) {
                file.fail(disk, "journal could not be removed", &e);
            }
        }
    }
}

fn compact(kind: Kind, text: &str, journal: &str) -> (Option<String>, Replay) {
    match kind {
        Kind::Ledger => state_journal::compact_ledger(text, journal),
        Kind::Overlay => state_journal::compact_overlay(text, journal),
    }
}

fn note_replay(file: &StateFile, replay: Replay) {
    let why = match replay.ending {
        Ending::Clean => return,
        Ending::Stale => "does not belong to the file beside it and was set aside",
        Ending::Damaged => "ended in a damaged or cut-short line; the records before it were kept",
    };
    eprintln!(
        "{DIAGNOSTIC_PREFIX} state: {} {why} ({} record(s) applied)",
        file.journal.display(),
        replay.applied
    );
}

/// Write the whole file, then take the journal away: in that order, so a crash between the two
/// leaves a journal whose header no longer matches the file, which every reader then ignores.
fn replace(file: &StateFile, disk: &mut Disk, text: &str) {
    match write_durable(&file.base, text) {
        Ok(()) => {
            disk.fingerprint = Some(fingerprint(text));
            disk.stamp = stamp_of(&file.base);
            disk.compact_at = compact_at(text.len() as u64);
            disk.journal_len = None;
            disk.failed = false;
            if let Err(e) = remove(&file.journal) {
                // Harmless to readers (its header names the old file), but a journal this thread
                // then started would have to replace it, which is what the next record does.
                eprintln!(
                    "{DIAGNOSTIC_PREFIX} state: {} could not be removed ({e})",
                    file.journal.display()
                );
            }
        }
        Err(e) => file.fail(disk, "could not be written", &e),
    }
}

fn whole(file: &StateFile, text: &str) {
    let mut disk = file.disk();
    replace(file, &mut disk, text);
}

fn record(file: &StateFile, json: &str) {
    let mut disk = file.disk();
    if disk.failed {
        return;
    }
    let Some(base) = disk.fingerprint.clone() else {
        // No attach read was remembered (cannot happen through `StateDir`): nothing to amend.
        file.needs_whole.store(true, Ordering::SeqCst);
        disk.failed = true;
        return;
    };
    if stamp_of(&file.base) != disk.stamp {
        file.fail(
            &mut disk,
            "was written by something else since this engine last did",
            &"not amended",
        );
        return;
    }
    let line = state_journal::frame(json);
    match disk.journal_len {
        Some(len) => {
            if stamp_of(&file.journal).map(|(l, _)| l) != Some(len) {
                file.fail(
                    &mut disk,
                    "journal changed under the writer",
                    &"not amended",
                );
                return;
            }
            match append(&file.journal, &line) {
                Ok(()) => disk.journal_len = Some(len + line.len() as u64),
                Err(e) => {
                    file.fail(&mut disk, "journal could not be appended to", &e);
                    return;
                }
            }
        }
        None => {
            let mut text = state_journal::header_line(&base);
            text.push_str(&line);
            match write_durable(&file.journal, &text) {
                Ok(()) => disk.journal_len = Some(text.len() as u64),
                Err(e) => {
                    file.fail(&mut disk, "journal could not be started", &e);
                    return;
                }
            }
        }
    }
    if disk.journal_len.unwrap_or(0) > disk.compact_at {
        compact_from_disk(file, &mut disk);
    }
}

/// Fold the journal into the file, both read back from the disk. On any failure the journal is left
/// as it is, still valid against the file, and the next try waits until it has doubled.
fn compact_from_disk(file: &StateFile, disk: &mut Disk) {
    let read = read_text(&file.base).and_then(|text| read_text(&file.journal).map(|j| (text, j)));
    let merged = match read {
        Ok((text, journal)) => compact(file.kind, &text, &journal),
        Err(e) => {
            eprintln!(
                "{DIAGNOSTIC_PREFIX} state: {} could not be read back to compact ({e})",
                file.base.display()
            );
            (
                None,
                Replay {
                    applied: 0,
                    ending: Ending::Stale,
                },
            )
        }
    };
    match merged {
        (Some(text), replay) if replay.ending == Ending::Clean => {
            match write_durable(&file.base, &text) {
                Ok(()) => {
                    disk.fingerprint = Some(fingerprint(&text));
                    disk.stamp = stamp_of(&file.base);
                    disk.compact_at = compact_at(text.len() as u64);
                    disk.journal_len = None;
                    // The file now says everything the journal did. A journal that will not go is
                    // stale against the new file; the next record replaces it.
                    let _ = remove(&file.journal);
                }
                Err(e) => {
                    eprintln!(
                        "{DIAGNOSTIC_PREFIX} state: {} could not be compacted ({e}); the journal carries on",
                        file.base.display()
                    );
                    disk.compact_at = disk.compact_at.saturating_mul(2);
                }
            }
        }
        (_, replay) => {
            // A journal this thread wrote that does not replay cleanly onto the file it wrote is
            // not one to keep appending to.
            note_replay(file, replay);
            file.fail(
                disk,
                "journal did not replay cleanly",
                &"compaction refused",
            );
        }
    }
}

fn read_text(path: &Path) -> std::io::Result<String> {
    let mut text = String::new();
    File::open(path)?.read_to_string(&mut text)?;
    Ok(text)
}

/// Append one line and flush it to the device before the next.
fn append(path: &Path, line: &str) -> std::io::Result<()> {
    let mut f = OpenOptions::new().append(true).open(path)?;
    f.write_all(line.as_bytes())?;
    f.sync_data()
}

fn remove(path: &Path) -> std::io::Result<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}
