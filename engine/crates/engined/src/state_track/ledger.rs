//! The resist ledger's half of [`super`]: a row's digests, the ledger's track, and its diffs.

use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};

use fold::modules::resist::ledger::{row_key, ResistBucket, ResistLedgerStore, ResistRow, RowSpec};
use fold::modules::resist::ledger_file::{Histogram, ResistRowFile, BASELINE_SOURCE_KEY};

use super::{push_ops, restatement, take_disk, Claim, Digest, Followed, OnDisk, Plan};
use crate::state_journal::{record_json, Change, Op, Record};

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
}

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
        if self.generation != Some(store.revision().0)
            || self.known.keys().any(|k| store.bucket(k).is_none())
        {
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
            if self.plan_bucket(key, bucket, &mut changes).is_none() {
                return Plan::Whole;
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

    /// One bucket's turn in [`LedgerTrack::plan`]: its change, if any, onto `changes`. `None` when a
    /// record cannot say it.
    fn plan_bucket(
        &mut self,
        key: &str,
        bucket: &ResistBucket,
        changes: &mut Vec<Change<ResistRowFile>>,
    ) -> Option<()> {
        let revision = bucket.revision();
        let restate = self.restate.contains(key);
        match self.known.get_mut(key) {
            Some(LedgerKnown::Followed {
                revision: at,
                follow,
            }) if !restate => {
                if *at != revision {
                    let ops = diff_rows(bucket, follow)?;
                    *at = revision;
                    push_ops(changes, key, ops);
                }
            }
            Some(LedgerKnown::Settled { revision: at }) if !restate && *at == revision => {}
            // A bucket that arrived empty since the settle says nothing: an empty bucket is never
            // written.
            None if !restate && bucket.is_empty() => {}
            _ => {
                let disk = take_disk(&mut self.on_disk, restate, key);
                let amended = disk.and_then(|disk| amend_rows(bucket, disk));
                let follow = restatement(changes, key, amended, || restate_rows(bucket));
                self.known
                    .insert(key.to_owned(), LedgerKnown::Followed { revision, follow });
            }
        }
        Some(())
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
