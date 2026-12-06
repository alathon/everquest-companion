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

use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};

use fold::message_overlay::{
    MessageOverlayMiner, MessageView, OverlayMessageCounts, OverlaySpellCount,
    BASELINE_SOURCE as OVERLAY_BASELINE,
};
use fold::modules::resist::ledger::{row_key, ResistBucket, ResistLedgerStore, ResistRow, RowSpec};
use fold::modules::resist::ledger_file::{Histogram, ResistRowFile, BASELINE_SOURCE_KEY};

use crate::state_journal::{record_json, Change, Op, Record, INSERT, REPLACE};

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
    /// The disk's copy of a ledger bucket, or `None` when its rows are not in strictly ascending
    /// key order (not a file this build or the app wrote), which a diff cannot amend.
    #[must_use]
    pub fn of_rows(rows: &[ResistRowFile]) -> Option<Self> {
        Self::checked(
            rows.iter()
                .map(|r| (row_key(&r.clone().into_row().spec), digest_row_file(r)))
                .collect(),
        )
    }

    /// [`OnDisk::of_rows`] for an overlay bucket, keyed by text.
    #[must_use]
    pub fn of_messages(messages: &[OverlayMessageCounts]) -> Option<Self> {
        Self::checked(
            messages
                .iter()
                .map(|m| (m.text.clone(), digest_message_file(m)))
                .collect(),
        )
    }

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

/// Every field of a row in the file's own shape: what [`OnDisk`] holds of the disk's copy and what
/// the first record compares memory's rows against (`ResistRowFile::of`), so a row that reads the
/// same is a row whose bytes on the disk are the whole write's.
fn digest_row_file(row: &ResistRowFile) -> u64 {
    let ResistRowFile {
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
        resist,
        land,
        immune,
        dmg: Histogram(dmg),
        variable,
        first_ts,
        last_ts,
    } = row;
    let mut h = Digest::default();
    mob_key.hash(&mut h);
    zone.hash(&mut h);
    spell_key.hash(&mut h);
    (*family as u8).hash(&mut h);
    (*caster_kind as u8).hash(&mut h);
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
    /// Buckets the next record restates whatever their revision says.
    restate: HashSet<String>,
    /// The disk's copy of a bucket in `restate`, from the attach's read: its restatement is then
    /// only what memory holds differently. Kept across [`LedgerTrack::settle`] (a restore that
    /// settles again still has the disk it read), dropped by a whole write and by the first plan.
    on_disk: Option<(String, OnDisk)>,
    seq: u64,
}

impl LedgerTrack {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// The attach read `key`'s bucket on the disk as `disk`: see the field.
    pub fn on_disk(&mut self, key: &str, disk: OnDisk) {
        self.on_disk = Some((key.to_owned(), disk));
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
                    let disk = self
                        .on_disk
                        .take_if(|(k, _)| restate && k.as_str() == key)
                        .map(|(_, disk)| disk);
                    let (change, follow) = match disk.and_then(|disk| amend_rows(bucket, disk)) {
                        Some((ops, follow)) => ((!ops.is_empty()).then_some((None, ops)), follow),
                        None => {
                            let (all, follow) = restate_rows(bucket);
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
                    self.known
                        .insert(key.to_owned(), LedgerKnown::Followed { revision, follow });
                }
            }
        }
        self.restate.clear();
        self.on_disk = None;
        if changes.is_empty() {
            return Plan::Nothing;
        }
        self.seq += 1;
        Plan::Record {
            json: record_json(&Record {
                seq: self.seq,
                updated_at: None,
                sources: changes,
            }),
        }
    }

    /// After a whole write: the disk is memory now, and a copy read at attach says nothing of it.
    pub fn whole_written(&mut self, store: &ResistLedgerStore) {
        self.settle(store, None);
        self.on_disk = None;
    }
}

/// The first record of a bucket against the disk's copy of it ([`Claim`]): the ops, and the
/// following from there. `None` when the disk holds a row memory does not.
fn amend_rows(bucket: &ResistBucket, disk: OnDisk) -> Option<(Vec<Op<ResistRowFile>>, Followed)> {
    let mut claim = Claim::new(disk);
    let mut ops = Vec::new();
    for row in bucket.rows() {
        let item = ResistRowFile::of(row);
        let step = claim
            .slot(row_key(&row.spec), digest_row_file(&item), digest_row(row))
            .ok()?;
        if let Some((op, at)) = step {
            ops.push((op.to_owned(), at, item));
        }
    }
    Some((ops, claim.finish()?))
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

/// Every field of a message in the file's own shape (`MessageView::counts`: spells by display
/// name): [`digest_row_file`] for the register.
fn digest_message_file(m: &OverlayMessageCounts) -> u64 {
    let OverlayMessageCounts { text, role, spells } = m;
    let mut h = Digest::default();
    text.hash(&mut h);
    role.hash(&mut h);
    spells.len().hash(&mut h);
    for OverlaySpellCount { spell, count } in spells {
        spell.hash(&mut h);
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
    /// [`LedgerTrack`]'s field of the same name.
    on_disk: Option<(String, OnDisk)>,
    /// The `updatedAt` the disk holds, when known.
    updated_at: Option<String>,
    seq: u64,
}

impl OverlayTrack {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// [`LedgerTrack::on_disk`].
    pub fn on_disk(&mut self, key: &str, disk: OnDisk) {
        self.on_disk = Some((key.to_owned(), disk));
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
                    let disk = self
                        .on_disk
                        .take_if(|(k, _)| restate && k.as_str() == key)
                        .map(|(_, disk)| disk);
                    // Looked up again: the guard above may have walked `messages`.
                    let amended =
                        disk.and_then(|disk| amend_messages(miner.bucket_messages(key)?, disk));
                    let (change, follow) = match amended {
                        Some((ops, follow)) => ((!ops.is_empty()).then_some((None, ops)), follow),
                        None => {
                            let (all, follow) = restate_messages(miner, key);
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
                    self.known
                        .insert(key.to_owned(), OverlayKnown::Followed(follow));
                }
            }
        }
        self.restate.clear();
        self.on_disk = None;
        let clock = miner.updated_at();
        let clock_moved = self.updated_at.as_deref() != Some(clock.as_str());
        if changes.is_empty() && !clock_moved {
            return Plan::Nothing;
        }
        self.updated_at = Some(clock.clone());
        self.seq += 1;
        Plan::Record {
            json: record_json(&Record {
                seq: self.seq,
                updated_at: Some(clock),
                sources: changes,
            }),
        }
    }

    /// [`LedgerTrack::whole_written`].
    pub fn whole_written(&mut self, miner: &MessageOverlayMiner) {
        self.settle(miner, None, Some(miner.updated_at()));
        self.on_disk = None;
    }
}

/// [`amend_rows`] for an overlay bucket.
fn amend_messages<'a>(
    messages: impl Iterator<Item = MessageView<'a>>,
    disk: OnDisk,
) -> Option<(Vec<Op<OverlayMessageCounts>>, Followed)> {
    let mut claim = Claim::new(disk);
    let mut ops = Vec::new();
    for m in messages {
        let item = m.counts();
        let step = claim
            .slot(
                m.text().to_owned(),
                digest_message_file(&item),
                digest_message(&m),
            )
            .ok()?;
        if let Some((op, at)) = step {
            ops.push((op.to_owned(), at, item));
        }
    }
    Some((ops, claim.finish()?))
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
