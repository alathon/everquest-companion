//! What each state file on the disk holds, bucket by bucket, and what changed since: the ingest
//! thread's half of the journal (`state_journal` is the format, `state_writer` the disk).
//!
//! A bucket is in one of two states. SETTLED: the disk holds it as memory held it at the attach or at
//! the last whole write, and all that is kept is a reading that moves when it changes (the ledger
//! bucket's own revision; a digest of the overlay bucket's messages). FOLLOWED: it was restated
//! whole this generation (`all`), and since then each row or message is followed by its position in
//! memory (stable: rows and messages are only ever added to a bucket) with a digest of its content,
//! plus the sorted keys of the bucket as the disk now holds it. A followed bucket's change is the
//! rows whose digest moved, each replaced at its key's position, and the rows that arrived, each
//! inserted at its key's position.
//!
//! The attached character's bucket was emptied at attach and is being re-derived from its log, so
//! memory's copy says nothing yet about the disk's: the generation's first record states that
//! bucket whatever its revision says. When the attach read handed over the disk's copy
//! ([`OnDisk`], keys and digests only), the record is only what memory holds differently, each row
//! or message replaced or inserted at its key's place; a re-derived bucket is almost always the
//! disk's plus a few rows, which a restatement wrote out whole (3 MB on the owner's profile to say
//! about 20 KB). A disk row memory no longer holds (an archive moved lines out of the live log), or
//! a disk copy not in key order, cannot be said that way, and the bucket is restated whole.
//!
//! Anything a record cannot say is [`Plan::Whole`]: a bucket replaced (the ledger's generation
//! moved), a bucket gone, a bucket shorter than what was followed, a key where none should be. The
//! caller then writes the whole file from memory and settles every bucket again.
//!
//! The digests are of every field, spelled out by destructuring, so a field added to a row or a
//! message is a compile error here rather than a change this file would never notice.

use std::hash::{Hash, Hasher};

use crate::state_journal::{Change, Op, INSERT, REPLACE};

/// The resist ledger's half.
mod ledger;
/// The message overlay's half.
mod overlay;

pub use ledger::LedgerTrack;
pub use overlay::OverlayTrack;

/// What one write beat should do with one file.
#[derive(Debug, PartialEq, Eq)]
pub enum Plan {
    /// Nothing the disk does not already hold.
    Nothing,
    /// One journal record, appended to the journal going or the first of a new one: the writer
    /// knows which (`state_writer.rs record`).
    Record { json: String },
    /// Something a record cannot say: write the whole file, then [`LedgerTrack::settle`] (or the
    /// overlay's).
    Whole,
}

/// One bucket as the disk holds it, taken at the attach's read: each item's key in the file's
/// order (ascending), and a digest of the item in the file's own shape (`digest_row_file`,
/// `digest_message_file`). What the generation's first record is diffed against.
#[derive(Debug)]
pub struct OnDisk {
    keys: Vec<String>,
    digests: Vec<u64>,
}

impl OnDisk {
    fn checked(items: Vec<(String, u64)>) -> Option<Self> {
        if items.is_empty() || !items.windows(2).all(|w| w[0].0 < w[1].0) {
            return None;
        }
        let (keys, digests) = items.into_iter().unzip();
        Some(OnDisk { keys, digests })
    }
}

/// A followed bucket: the disk's sorted keys, and per in-memory slot the content digest and the
/// key digest last written.
#[derive(Debug)]
struct Followed {
    keys: Vec<String>,
    digests: Vec<u64>,
    key_digests: Vec<u64>,
}

impl Followed {
    /// Follow a bucket restated whole: `slots` is each slot's key and content digest, in slot
    /// order. Returns the slot order the restatement lists them in (by key).
    fn restated(slots: Vec<(String, u64)>) -> (Self, Vec<usize>) {
        let mut order: Vec<usize> = (0..slots.len()).collect();
        order.sort_unstable_by(|a, b| slots[*a].0.cmp(&slots[*b].0));
        let key_digests = slots.iter().map(|(k, _)| digest_str(k)).collect();
        let digests = slots.iter().map(|(_, d)| *d).collect();
        let keys = order.iter().map(|i| slots[*i].0.clone()).collect();
        (
            Followed {
                keys,
                digests,
                key_digests,
            },
            order,
        )
    }

    /// One slot's turn in a diff: `None` when it did not change, the op when it did, `Err` when
    /// the disk's copy cannot be amended to match (a slot whose key moved, a new slot whose key the
    /// disk already holds).
    fn step(
        &mut self,
        slot: usize,
        digest: u64,
        key: impl FnOnce() -> String,
    ) -> Result<Option<(&'static str, usize)>, ()> {
        if slot < self.digests.len() {
            if self.digests[slot] == digest {
                return Ok(None);
            }
            let key = key();
            if digest_str(&key) != self.key_digests[slot] {
                return Err(());
            }
            let at = self.keys.binary_search(&key).map_err(|_| ())?;
            self.digests[slot] = digest;
            Ok(Some((REPLACE, at)))
        } else if slot == self.digests.len() {
            let key = key();
            let at = match self.keys.binary_search(&key) {
                Ok(_) => return Err(()),
                Err(at) => at,
            };
            self.key_digests.push(digest_str(&key));
            self.keys.insert(at, key);
            self.digests.push(digest);
            Ok(Some((INSERT, at)))
        } else {
            Err(())
        }
    }
}

/// The generation's first record of a bucket the disk already holds ([`OnDisk`]): each in-memory
/// slot, in slot order, claims the disk item of its key. A slot whose item reads the same in the
/// file's shape is no op; one that differs replaces the disk item; one the disk has no key for is
/// inserted at its key's place. What is left is a [`Followed`] exactly as a restatement would leave
/// it, so the next records diff the same way.
struct Claim {
    follow: Followed,
    /// Beside `follow.keys`: the disk item's file digest while it is unclaimed, `None` once a slot
    /// claimed it and for a key a slot inserted.
    disk: Vec<Option<u64>>,
    unclaimed: usize,
}

impl Claim {
    fn new(on_disk: OnDisk) -> Self {
        let unclaimed = on_disk.keys.len();
        Claim {
            disk: on_disk.digests.into_iter().map(Some).collect(),
            follow: Followed {
                keys: on_disk.keys,
                digests: Vec::new(),
                key_digests: Vec::new(),
            },
            unclaimed,
        }
    }

    /// The next slot: its key, its item's digest in the file's shape, and its in-memory digest.
    /// `Err` when two slots claim one key.
    fn slot(
        &mut self,
        key: String,
        file_digest: u64,
        digest: u64,
    ) -> Result<Option<(&'static str, usize)>, ()> {
        let key_digest = digest_str(&key);
        let op = match self.follow.keys.binary_search(&key) {
            Ok(at) => {
                let was = self.disk[at].take().ok_or(())?;
                self.unclaimed -= 1;
                (was != file_digest).then_some((REPLACE, at))
            }
            Err(at) => {
                self.follow.keys.insert(at, key);
                self.disk.insert(at, None);
                Some((INSERT, at))
            }
        };
        self.follow.digests.push(digest);
        self.follow.key_digests.push(key_digest);
        Ok(op)
    }

    /// The following that goes on from here, or `None` when the disk holds an item memory does
    /// not: the journal has no delete, so the bucket must be restated.
    fn finish(self) -> Option<Followed> {
        (self.unclaimed == 0).then_some(self.follow)
    }
}

/// The digests' hasher: rustc's FxHash, a word at a time. Not for maps an adversary fills; a
/// digest here only has to move when a row does, and it is compared, never trusted, across
/// processes (it lives as long as one generation). SipHash, std's default, cost most of a write
/// beat on the owner's profile.
#[derive(Default)]
struct Digest(u64);

impl Digest {
    const SEED: u64 = 0x51_7c_c1_b7_27_22_0a_95;

    fn add(&mut self, word: u64) {
        self.0 = (self.0.rotate_left(5) ^ word).wrapping_mul(Self::SEED);
    }
}

impl Hasher for Digest {
    fn write(&mut self, bytes: &[u8]) {
        let (words, rest) = bytes.as_chunks::<8>();
        for word in words {
            self.add(u64::from_le_bytes(*word));
        }
        let mut last = [0u8; 8];
        last[..rest.len()].copy_from_slice(rest);
        // The length keeps "ab" + "c" apart from "a" + "bc".
        self.add(u64::from_le_bytes(last) ^ ((rest.len() as u64) << 56));
    }

    fn write_u64(&mut self, n: u64) {
        self.add(n);
    }

    fn finish(&self) -> u64 {
        self.0
    }
}

fn digest_str(s: &str) -> u64 {
    let mut h = Digest::default();
    s.hash(&mut h);
    h.finish()
}

// ------------------------------------------------------------------------------ either file

/// The disk's copy read at attach, when it is `key`'s and the bucket is being restated: taken, so
/// no later plan diffs against it.
fn take_disk(on_disk: &mut Option<(String, OnDisk)>, restate: bool, key: &str) -> Option<OnDisk> {
    on_disk
        .take_if(|(k, _)| restate && k.as_str() == key)
        .map(|(_, disk)| disk)
}

/// A followed bucket's ops, as a change of `key` when there are any.
fn push_ops<T>(changes: &mut Vec<Change<T>>, key: &str, ops: Vec<Op<T>>) {
    if !ops.is_empty() {
        changes.push(Change {
            key: key.to_owned(),
            all: None,
            ops,
        });
    }
}

/// A bucket restated: the ops against the disk's copy when `amended` holds them, or else the whole
/// bucket (`restated`). The change, if any, goes onto `changes`; answers the following that goes on
/// from it.
fn restatement<T>(
    changes: &mut Vec<Change<T>>,
    key: &str,
    amended: Option<(Vec<Op<T>>, Followed)>,
    restated: impl FnOnce() -> (Vec<T>, Followed),
) -> Followed {
    let (change, follow) = match amended {
        Some((ops, follow)) => ((!ops.is_empty()).then_some((None, ops)), follow),
        None => {
            let (all, follow) = restated();
            (Some((Some(all), Vec::new())), follow)
        }
    };
    if let Some((all, ops)) = change {
        changes.push(Change {
            key: key.to_owned(),
            all,
            ops,
        });
    }
    follow
}

#[cfg(test)]
#[path = "state_track_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "state_track_ledger_tests.rs"]
mod ledger_tests;

#[cfg(test)]
#[path = "state_track_overlay_tests.rs"]
mod overlay_tests;
