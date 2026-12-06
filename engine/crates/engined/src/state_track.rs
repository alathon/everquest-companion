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
//! the disk's copy is the old one: the generation's first record restates it whole, whatever its
//! revision says.
//!
//! Anything a record cannot say is [`Plan::Whole`]: a bucket replaced (the ledger's generation
//! moved), a bucket gone, a bucket shorter than what was followed, a key where none should be. The
//! caller then writes the whole file from memory and settles every bucket again.
//!
//! The digests are of every field, spelled out by destructuring, so a field added to a row or a
//! message is a compile error here rather than a change this file would never notice.

use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};

use fold::message_overlay::{
    MessageOverlayMiner, MessageView, OverlayMessageCounts, BASELINE_SOURCE as OVERLAY_BASELINE,
};
use fold::modules::resist::ledger::{row_key, ResistBucket, ResistLedgerStore, ResistRow, RowSpec};
use fold::modules::resist::ledger_file::{ResistRowFile, BASELINE_SOURCE_KEY};

use crate::state_journal::{record_json, Change, Op, Record, INSERT, REPLACE};

/// What one write beat should do with one file.
#[derive(Debug, PartialEq, Eq)]
pub enum Plan {
    /// Nothing the disk does not already hold.
    Nothing,
    /// One journal record. `start` is the generation's first, which begins a new journal.
    Record { json: String, start: bool },
    /// Something a record cannot say: write the whole file, then [`LedgerTrack::settle`] (or the
    /// overlay's).
    Whole,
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

// ------------------------------------------------------------------------------------- ledger

/// Every field of a row, so a change to any of them is a change to the digest.
fn digest_row(row: &ResistRow) -> u64 {
    let ResistRow {
        spec,
        resist,
        land,
        immune,
        dmg,
        variable,
        first_ts,
        last_ts,
    } = row;
    let RowSpec {
        mob_key,
        zone,
        spell_key,
        family,
        caster_kind,
        caster_level,
        mob_level,
        mob_level_lo,
        mob_level_hi,
        debuffs,
        rank,
        overchannel,
        caster_classes,
        week,
    } = spec;
    let mut h = Digest::default();
    mob_key.hash(&mut h);
    zone.hash(&mut h);
    spell_key.hash(&mut h);
    family.as_str().hash(&mut h);
    caster_kind.as_str().hash(&mut h);
    caster_level.hash(&mut h);
    mob_level.hash(&mut h);
    mob_level_lo.hash(&mut h);
    mob_level_hi.hash(&mut h);
    debuffs.hash(&mut h);
    rank.hash(&mut h);
    overchannel.hash(&mut h);
    caster_classes.hash(&mut h);
    week.hash(&mut h);
    resist.hash(&mut h);
    land.hash(&mut h);
    immune.hash(&mut h);
    variable.hash(&mut h);
    first_ts.hash(&mut h);
    last_ts.hash(&mut h);
    // The histogram is a map, so its entries are summed rather than walked in an order.
    dmg.len().hash(&mut h);
    let entries = dmg.iter().fold(0u64, |sum, (k, v)| {
        let mut e = Digest::default();
        k.hash(&mut e);
        v.hash(&mut e);
        sum.wrapping_add(e.finish())
    });
    entries.hash(&mut h);
    h.finish()
}

enum LedgerKnown {
    Settled { revision: u64 },
    Followed { revision: u64, follow: Followed },
}

/// The ledger's half: see the module header.
#[derive(Default)]
pub struct LedgerTrack {
    /// The store's generation the disk was settled at; `None` until then, which plans a whole write.
    generation: Option<u64>,
    known: HashMap<String, LedgerKnown>,
    /// Buckets the next record restates whole whatever their revision says.
    restate: HashSet<String>,
    seq: u64,
    started: bool,
}

impl LedgerTrack {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// The disk now holds every bucket as `store` holds it, except `restate`, which it holds as it
    /// was before the attach emptied it. Called at attach (after the seed) and after a whole write.
    pub fn settle(&mut self, store: &ResistLedgerStore, restate: Option<&str>) {
        self.generation = Some(store.revision().0);
        self.known = store
            .source_keys()
            .into_iter()
            .filter(|k| *k != BASELINE_SOURCE_KEY)
            .filter_map(|k| {
                store.bucket(k).map(|b| {
                    (
                        k.to_owned(),
                        LedgerKnown::Settled {
                            revision: b.revision(),
                        },
                    )
                })
            })
            .collect();
        self.restate = restate.into_iter().map(str::to_owned).collect();
    }

    /// Whether the next plan has a bucket to restate whatever the revisions say.
    #[must_use]
    pub fn owes_restatement(&self) -> bool {
        !self.restate.is_empty()
    }

    /// What this write beat should do. See [`Plan`].
    pub fn plan(&mut self, store: &ResistLedgerStore) -> Plan {
        if self.generation != Some(store.revision().0) {
            return Plan::Whole;
        }
        if self.known.keys().any(|k| store.bucket(k).is_none()) {
            return Plan::Whole;
        }
        let mut changes: Vec<Change<ResistRowFile>> = Vec::new();
        for key in store.source_keys() {
            if key == BASELINE_SOURCE_KEY {
                continue;
            }
            let Some(bucket) = store.bucket(key) else {
                continue;
            };
            let revision = bucket.revision();
            let restate = self.restate.contains(key);
            match self.known.get_mut(key) {
                Some(LedgerKnown::Followed {
                    revision: at,
                    follow,
                }) if !restate => {
                    if *at == revision {
                        continue;
                    }
                    let Some(ops) = diff_rows(bucket, follow) else {
                        return Plan::Whole;
                    };
                    *at = revision;
                    if !ops.is_empty() {
                        changes.push(Change {
                            key: key.to_owned(),
                            all: None,
                            ops,
                        });
                    }
                }
                Some(LedgerKnown::Settled { revision: at }) if !restate && *at == revision => {}
                // A bucket that arrived empty since the settle says nothing: an empty bucket is
                // never written.
                None if !restate && bucket.is_empty() => {}
                _ => {
                    let (all, follow) = restate_rows(bucket);
                    changes.push(Change {
                        key: key.to_owned(),
                        all: Some(all),
                        ops: Vec::new(),
                    });
                    self.known
                        .insert(key.to_owned(), LedgerKnown::Followed { revision, follow });
                }
            }
        }
        self.restate.clear();
        if changes.is_empty() {
            return Plan::Nothing;
        }
        self.seq += 1;
        let start = !std::mem::replace(&mut self.started, true);
        Plan::Record {
            json: record_json(&Record {
                seq: self.seq,
                updated_at: None,
                sources: changes,
            }),
            start,
        }
    }

    /// After a whole write: the journal that write took away is not this generation's any more.
    pub fn whole_written(&mut self, store: &ResistLedgerStore) {
        self.settle(store, None);
        self.started = false;
    }
}

/// A bucket as the file lists it (by pooling key), and the following that starts from it.
fn restate_rows(bucket: &ResistBucket) -> (Vec<ResistRowFile>, Followed) {
    let rows: Vec<&ResistRow> = bucket.rows().collect();
    let slots = rows
        .iter()
        .map(|r| (row_key(&r.spec), digest_row(r)))
        .collect();
    let (follow, order) = Followed::restated(slots);
    let all = order.iter().map(|i| ResistRowFile::of(rows[*i])).collect();
    (all, follow)
}

/// A followed bucket's ops since the last write, or `None` when it cannot be amended.
fn diff_rows(bucket: &ResistBucket, follow: &mut Followed) -> Option<Vec<Op<ResistRowFile>>> {
    let mut ops = Vec::new();
    let mut seen = 0usize;
    for (slot, row) in bucket.rows().enumerate() {
        seen += 1;
        if let Some((op, at)) = follow
            .step(slot, digest_row(row), || row_key(&row.spec))
            .ok()?
        {
            ops.push((op.to_owned(), at, ResistRowFile::of(row)));
        }
    }
    (seen >= follow.digests.len()).then_some(ops)
}

// ------------------------------------------------------------------------------------ overlay

/// Every field of a message, spells in their order (which `verdict_for` reads).
fn digest_message(m: &MessageView<'_>) -> u64 {
    let mut h = Digest::default();
    m.text().hash(&mut h);
    m.role().hash(&mut h);
    for (key, display, count) in m.spells() {
        key.hash(&mut h);
        display.hash(&mut h);
        count.hash(&mut h);
    }
    h.finish()
}

/// A settled bucket's reading: moves when any of it does, without hashing a string.
///
/// Within a generation a message's text and role, and a spell's key and display name, never change
/// once they are in a bucket (the miner has no way to: `observe_message` and `merge` only add a
/// message, add a spell to one, or add to a count). So what can move is how many messages there
/// are, how many spells each has, and the counts, and this folds exactly those, in order.
fn digest_bucket<'a>(messages: impl Iterator<Item = MessageView<'a>>) -> u64 {
    let mut h = Digest::default();
    let mut n = 0u64;
    for m in messages {
        let mut spells = 0u64;
        for (_, _, count) in m.spells() {
            h.add(count as u64);
            spells += 1;
        }
        h.add(spells);
        n += 1;
    }
    h.add(n);
    h.finish()
}

enum OverlayKnown {
    Settled { digest: u64 },
    Followed(Followed),
}

/// The overlay's half: see the module header. The register has no per-bucket revision, so a settled
/// bucket is read through once per write the miner moved for.
#[derive(Default)]
pub struct OverlayTrack {
    settled: bool,
    known: HashMap<String, OverlayKnown>,
    restate: HashSet<String>,
    /// The `updatedAt` the disk holds, when known.
    updated_at: Option<String>,
    seq: u64,
    started: bool,
}

impl OverlayTrack {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// [`LedgerTrack::settle`] for the register. `updated_at` is the clock the disk holds, when
    /// known (after a whole write); at attach it is not, so the first record states it.
    pub fn settle(
        &mut self,
        miner: &MessageOverlayMiner,
        restate: Option<&str>,
        updated_at: Option<String>,
    ) {
        self.settled = true;
        self.known = miner
            .bucket_keys()
            .filter(|k| *k != OVERLAY_BASELINE)
            .filter_map(|k| {
                miner.bucket_messages(k).map(|messages| {
                    (
                        k.to_owned(),
                        OverlayKnown::Settled {
                            digest: digest_bucket(messages),
                        },
                    )
                })
            })
            .collect();
        self.restate = restate.into_iter().map(str::to_owned).collect();
        self.updated_at = updated_at;
    }

    /// [`LedgerTrack::owes_restatement`].
    #[must_use]
    pub fn owes_restatement(&self) -> bool {
        !self.restate.is_empty()
    }

    /// What this write beat should do. See [`Plan`].
    pub fn plan(&mut self, miner: &MessageOverlayMiner) -> Plan {
        if !self.settled {
            return Plan::Whole;
        }
        if self
            .known
            .keys()
            .any(|k| miner.bucket_messages(k).is_none())
        {
            return Plan::Whole;
        }
        let mut changes: Vec<Change<OverlayMessageCounts>> = Vec::new();
        for key in miner.bucket_keys() {
            if key == OVERLAY_BASELINE {
                continue;
            }
            let Some(messages) = miner.bucket_messages(key) else {
                continue;
            };
            let restate = self.restate.contains(key);
            match self.known.get_mut(key) {
                Some(OverlayKnown::Followed(follow)) if !restate => {
                    let Some(ops) = diff_messages(messages, follow) else {
                        return Plan::Whole;
                    };
                    if !ops.is_empty() {
                        changes.push(Change {
                            key: key.to_owned(),
                            all: None,
                            ops,
                        });
                    }
                }
                Some(OverlayKnown::Settled { digest })
                    if !restate && *digest == digest_bucket(messages) => {}
                _ => {
                    let (all, follow) = restate_messages(miner, key);
                    changes.push(Change {
                        key: key.to_owned(),
                        all: Some(all),
                        ops: Vec::new(),
                    });
                    self.known
                        .insert(key.to_owned(), OverlayKnown::Followed(follow));
                }
            }
        }
        self.restate.clear();
        let clock = miner.updated_at();
        let clock_moved = self.updated_at.as_deref() != Some(clock.as_str());
        if changes.is_empty() && !clock_moved {
            return Plan::Nothing;
        }
        self.updated_at = Some(clock.clone());
        self.seq += 1;
        let start = !std::mem::replace(&mut self.started, true);
        Plan::Record {
            json: record_json(&Record {
                seq: self.seq,
                updated_at: Some(clock),
                sources: changes,
            }),
            start,
        }
    }

    /// [`LedgerTrack::whole_written`].
    pub fn whole_written(&mut self, miner: &MessageOverlayMiner) {
        self.settle(miner, None, Some(miner.updated_at()));
        self.started = false;
    }
}

/// A bucket as the file lists it (by text), and the following that starts from it.
fn restate_messages(
    miner: &MessageOverlayMiner,
    key: &str,
) -> (Vec<OverlayMessageCounts>, Followed) {
    let messages: Vec<MessageView<'_>> = miner
        .bucket_messages(key)
        .map(Iterator::collect)
        .unwrap_or_default();
    let slots = messages
        .iter()
        .map(|m| (m.text().to_owned(), digest_message(m)))
        .collect();
    let (follow, order) = Followed::restated(slots);
    let all = order.iter().map(|i| messages[*i].counts()).collect();
    (all, follow)
}

/// [`diff_rows`] for a followed overlay bucket.
fn diff_messages<'a>(
    messages: impl Iterator<Item = MessageView<'a>>,
    follow: &mut Followed,
) -> Option<Vec<Op<OverlayMessageCounts>>> {
    let mut ops = Vec::new();
    let mut seen = 0usize;
    for (slot, m) in messages.enumerate() {
        seen += 1;
        if let Some((op, at)) = follow
            .step(slot, digest_message(&m), || m.text().to_owned())
            .ok()?
        {
            ops.push((op.to_owned(), at, m.counts()));
        }
    }
    (seen >= follow.digests.len()).then_some(ops)
}

#[cfg(test)]
#[path = "state_track_tests.rs"]
mod tests;
