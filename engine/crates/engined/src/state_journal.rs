//! The journal beside each state file: what changed since the file was last written whole. The pure
//! half — line framing, the header, the records and their replay — so a torn line, a stale journal
//! and every replay rule are testable without a disk. `state` owns the files and `state_writer` the
//! thread that writes them.
//!
//! WHY IT EXISTS. `resist-ledger.json` and `message-overlay.json` were rewritten whole on every
//! minute that changed anything: 19 MB and 4 MB on the owner's profile, to say that a kilobyte of
//! rows had moved, and most of both files are archived logs' buckets that never change again. The
//! journal carries the changed rows and messages instead, and the file is written whole only at an
//! attach that found a journal (so the app's own readers, which read the file alone, see a whole
//! file) and when the journal has grown past half the file.
//!
//! THE FILES STAY THE APP'S FORMAT. Nothing about `resist-ledger.json` or `message-overlay.json`
//! changes: an older build reads them as it always has and only misses what is in the journal,
//! which the attached character's next fold re-derives anyway. The journal is an extra file older
//! code never opens.
//!
//! ```text
//! <file>.journal, UTF-8, one record per line, each line `<fingerprint of json> <json>\n`:
//!   {"journal":1,"base":"<fingerprint of the file's whole text, or of "" when there is none>"}
//!   {"seq":1,"updatedAt":"…","sources":[{"key":"k","all":[item, …]}]}
//!   {"seq":2,"sources":[{"key":"k","ops":[["r",12,item],["i",40,item]]}]}
//! ```
//!
//! An item is a row (`rows` of the ledger) or a message (`messages` of the overlay), in the file's
//! own shape. `all` restates a bucket whole; `ops` apply in order, each to the array as the ops
//! before it left it: `"r"` replaces the item at a position, `"i"` inserts one there. The writer
//! keeps each restated bucket in the order the file keeps it (rows by pooling key, messages by
//! text), so a replayed bucket is in exactly the order a whole write would have put it in, and the
//! state read back is the state a whole write would have given.
//!
//! WHAT KEEPS IT SAFE.
//!   * The header names the file it applies to by fingerprint (`state::fingerprint`, the app's own
//!     function, so the app can check the same thing). A file written whole by anyone since — this
//!     engine's own compaction, an older build, the app's archive step — no longer matches, and the
//!     journal is ignored: replayed onto other bytes, positions would land on the wrong rows.
//!   * Every line carries its own fingerprint and ends in a newline. A line cut short by a crash or
//!     a full disk, or bytes that are not what was written, end the replay there: every record
//!     before it stands, and each record holds whole values (counts, not increments), so a prefix of
//!     the journal is exactly the state at an earlier write.
//!   * A record is one write, appended in one call and flushed to the device before the next.
//!   * A position past the end of its bucket ends the replay the same way.

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::state::fingerprint;
use fold::message_overlay::{OverlayMessageCounts, OverlaySourceCounts};
use fold::modules::resist::ledger_file::{LedgerSource, ResistRowFile};

/// The one journal version.
pub const JOURNAL_VERSION: i64 = 1;

/// The journal's file name beside the state file it amends.
#[must_use]
pub fn journal_name(file: &str) -> String {
    format!("{file}.journal")
}

/// The first line: which file this journal amends.
#[derive(Debug, Serialize, Deserialize)]
pub struct Header {
    pub journal: i64,
    pub base: String,
}

/// One write: the buckets it changed, and for the overlay the register's clock.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", bound(deserialize = "T: DeserializeOwned"))]
pub struct Record<T> {
    pub seq: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
    pub sources: Vec<Change<T>>,
}

/// One bucket's change: restated whole (`all`), amended in place (`ops`), or both, in that order.
#[derive(Debug, Serialize, Deserialize)]
#[serde(bound(deserialize = "T: DeserializeOwned"))]
pub struct Change<T> {
    pub key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub all: Option<Vec<T>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ops: Vec<Op<T>>,
}

/// `["r", position, item]` or `["i", position, item]`.
pub type Op<T> = (String, usize, T);

/// Replace the item at a position.
pub const REPLACE: &str = "r";
/// Insert an item at a position.
pub const INSERT: &str = "i";

/// One bucket of a state file, as the replay sees it.
pub trait Bucket {
    type Item: DeserializeOwned;
    fn key(&self) -> &str;
    fn items(&self) -> &[Self::Item];
    fn items_mut(&mut self) -> &mut Vec<Self::Item>;
    fn fresh(key: String) -> Self;
}

impl Bucket for LedgerSource {
    type Item = ResistRowFile;
    fn key(&self) -> &str {
        &self.key
    }
    fn items(&self) -> &[ResistRowFile] {
        &self.rows
    }
    fn items_mut(&mut self) -> &mut Vec<ResistRowFile> {
        &mut self.rows
    }
    fn fresh(key: String) -> Self {
        LedgerSource {
            key,
            rows: Vec::new(),
        }
    }
}

impl Bucket for OverlaySourceCounts {
    type Item = OverlayMessageCounts;
    fn key(&self) -> &str {
        &self.key
    }
    fn items(&self) -> &[OverlayMessageCounts] {
        &self.messages
    }
    fn items_mut(&mut self) -> &mut Vec<OverlayMessageCounts> {
        &mut self.messages
    }
    fn fresh(key: String) -> Self {
        OverlaySourceCounts {
            key,
            messages: Vec::new(),
        }
    }
}

/// Where a bucket the file does not hold yet goes: the ledger keeps its buckets by key, the overlay
/// in the order they arrived (`overlay_file.rs`, the three ordering claims).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NewBucket {
    Sorted,
    Appended,
}

/// How a replay ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Ending {
    /// Every line was read and applied.
    Clean,
    /// The header names other bytes, or there is no readable header: nothing was applied.
    Stale,
    /// A line that is cut short, damaged or impossible to apply ended the replay; every record
    /// before it was applied.
    Damaged,
}

/// What a replay did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Replay {
    pub applied: usize,
    pub ending: Ending,
}

/// One framed line, newline included: `<fingerprint> <json>\n`.
#[must_use]
pub fn frame(json: &str) -> String {
    let stamp = fingerprint(json);
    let mut line = String::with_capacity(stamp.len() + json.len() + 2);
    line.push_str(&stamp);
    line.push(' ');
    line.push_str(json);
    line.push('\n');
    line
}

/// The header line for a journal amending a file whose whole text has this fingerprint.
#[must_use]
pub fn header_line(base_fingerprint: &str) -> String {
    let header = Header {
        journal: JOURNAL_VERSION,
        base: base_fingerprint.to_owned(),
    };
    frame(&serde_json::to_string(&header).expect("a header serializes"))
}

/// The JSON of one framed line, when the line is whole and its fingerprint matches.
fn unframe(line: &str) -> Option<&str> {
    let (stamp, json) = line.split_once(' ')?;
    (fingerprint(json) == stamp).then_some(json)
}

/// The journal's lines, each `Some(json)` when it is whole and checks, `None` from the first one
/// that does not. A last line with no newline is cut short and reads as damaged.
fn lines(journal: &str) -> impl Iterator<Item = Option<&str>> {
    let mut rest = journal;
    std::iter::from_fn(move || {
        if rest.is_empty() {
            return None;
        }
        match rest.find('\n') {
            Some(end) => {
                let line = &rest[..end];
                rest = &rest[end + 1..];
                Some(unframe(line))
            }
            None => {
                rest = "";
                Some(None)
            }
        }
    })
}

/// Replay `journal` onto `sources`, the buckets of a file whose whole text fingerprints to
/// `base_fingerprint`. `updated_at` takes each record's clock when the file carries one.
///
/// Never fails: see [`Ending`]. A stale journal changes nothing; a damaged one stops at the damage.
pub fn replay<B: Bucket>(
    sources: &mut Vec<B>,
    mut updated_at: Option<&mut String>,
    base_fingerprint: &str,
    journal: &str,
    new_bucket: NewBucket,
) -> Replay {
    let mut it = lines(journal);
    let header = it
        .next()
        .flatten()
        .and_then(|json| serde_json::from_str::<Header>(json).ok());
    match header {
        Some(h) if h.journal == JOURNAL_VERSION && h.base == base_fingerprint => {}
        _ => {
            return Replay {
                applied: 0,
                ending: Ending::Stale,
            }
        }
    }
    let mut applied = 0;
    for line in it {
        let Some(record) = line.and_then(|json| serde_json::from_str::<Record<B::Item>>(json).ok())
        else {
            return Replay {
                applied,
                ending: Ending::Damaged,
            };
        };
        // A record is all or nothing: every op is checked against the buckets before any item is
        // moved in, so a record that cannot land leaves them as they were.
        if !fits(sources, &record.sources) {
            return Replay {
                applied,
                ending: Ending::Damaged,
            };
        }
        if let (Some(at), Some(clock)) = (updated_at.as_deref_mut(), record.updated_at) {
            *at = clock;
        }
        commit(sources, record.sources, new_bucket);
        applied += 1;
    }
    Replay {
        applied,
        ending: Ending::Clean,
    }
}

/// Would every op of these changes land? Positions only, and one change per bucket: the items are
/// moved in by [`commit`] once the answer is yes.
fn fits<B: Bucket>(sources: &[B], changes: &[Change<B::Item>]) -> bool {
    for (i, change) in changes.iter().enumerate() {
        if changes[..i].iter().any(|c| c.key == change.key) {
            return false;
        }
        let mut len = match &change.all {
            Some(all) => all.len(),
            None => sources
                .iter()
                .find(|s| s.key() == change.key)
                .map_or(0, |s| s.items().len()),
        };
        for (op, at, _) in &change.ops {
            match op.as_str() {
                REPLACE if *at < len => {}
                INSERT if *at <= len => len += 1,
                _ => return false,
            }
        }
    }
    true
}

/// Move a checked record's items in.
fn commit<B: Bucket>(sources: &mut Vec<B>, changes: Vec<Change<B::Item>>, new_bucket: NewBucket) {
    for change in changes {
        let at = match sources.iter().position(|s| s.key() == change.key) {
            Some(at) => at,
            None => {
                let at = match new_bucket {
                    NewBucket::Sorted => sources.partition_point(|s| s.key() < change.key.as_str()),
                    NewBucket::Appended => sources.len(),
                };
                sources.insert(at, B::fresh(change.key.clone()));
                at
            }
        };
        let items = sources[at].items_mut();
        if let Some(all) = change.all {
            *items = all;
        }
        for (op, pos, item) in change.ops {
            if op == REPLACE {
                items[pos] = item;
            } else {
                items.insert(pos, item);
            }
        }
    }
}

/// One record's JSON. The caller frames it.
#[must_use]
pub fn record_json<T: Serialize>(record: &Record<T>) -> String {
    serde_json::to_string(record).expect("a record serializes")
}

/// The ledger file a whole write of `base` amended by `journal` gives, or `None` when there is
/// nothing to write: a base this build must not write over, or a journal with nothing in it for
/// this base. The second value says how the replay ended, for the caller's line.
///
/// Empty buckets are dropped and the baseline's is never written: `ledger_file_of`'s rules, so the
/// file is the one a whole write from memory would have produced, up to row normalisation the next
/// read performs anyway.
#[must_use]
pub fn compact_ledger(base: &str, journal: &str) -> (Option<String>, Replay) {
    use fold::modules::resist::ledger_file::{read_ledger, UserLedgerFile, RESIST_LEDGER_VERSION};
    let load = read_ledger(base);
    let mut sources = load.sources;
    let replay = replay(
        &mut sources,
        None,
        &fingerprint(base),
        journal,
        NewBucket::Sorted,
    );
    // No file at all is one this build may write: `read_ledger` calls "" unparseable.
    if !(load.overwritable || base.is_empty()) || replay.applied == 0 {
        return (None, replay);
    }
    sources.retain(|s| !s.rows.is_empty());
    let file = UserLedgerFile {
        version: RESIST_LEDGER_VERSION,
        sources,
    };
    (serde_json::to_string(&file).ok(), replay)
}

/// [`compact_ledger`] for the overlay register. A base that does not read as this build's register
/// is an empty one, which is what both readers make of it.
#[must_use]
pub fn compact_overlay(base: &str, journal: &str) -> (Option<String>, Replay) {
    use fold::overlay_file::{read_register, OverlayRegisterFile, OVERLAY_REGISTER_VERSION};
    let mut sources = read_register(base);
    let mut updated_at = overlay_updated_at(base).unwrap_or_default();
    let replay = replay(
        &mut sources,
        Some(&mut updated_at),
        &fingerprint(base),
        journal,
        NewBucket::Appended,
    );
    if replay.applied == 0 {
        return (None, replay);
    }
    let file = OverlayRegisterFile {
        version: OVERLAY_REGISTER_VERSION,
        updated_at,
        sources,
    };
    (serde_json::to_string(&file).ok(), replay)
}

/// The register's `updatedAt`, when the text is a register of this build's version.
fn overlay_updated_at(text: &str) -> Option<String> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Head {
        version: i64,
        updated_at: String,
    }
    serde_json::from_str::<Head>(text)
        .ok()
        .filter(|h| h.version == fold::overlay_file::OVERLAY_REGISTER_VERSION)
        .map(|h| h.updated_at)
}

#[cfg(test)]
#[path = "state_journal_tests.rs"]
mod tests;
