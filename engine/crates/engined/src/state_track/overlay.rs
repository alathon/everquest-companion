//! The message overlay's half of [`super`]: a message's digests, the register's track, and its
//! diffs.

use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};

use fold::message_overlay::{
    MessageOverlayMiner, MessageView, OverlayMessageCounts, OverlaySpellCount,
    BASELINE_SOURCE as OVERLAY_BASELINE,
};

use super::{push_ops, restatement, take_disk, Claim, Digest, Followed, OnDisk, Plan};
use crate::state_journal::{record_json, Change, Op, Record};

impl OnDisk {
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
}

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
/// name): `ledger.rs digest_row_file` for the register.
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
    /// [`super::LedgerTrack`]'s field of the same name.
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

    /// [`super::LedgerTrack::on_disk`].
    pub fn on_disk(&mut self, key: &str, disk: OnDisk) {
        self.on_disk = Some((key.to_owned(), disk));
    }

    /// [`super::LedgerTrack::settle`] for the register. `updated_at` is the clock the disk holds, when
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

    /// [`super::LedgerTrack::owes_restatement`].
    #[must_use]
    pub fn owes_restatement(&self) -> bool {
        !self.restate.is_empty()
    }

    /// What this write beat should do. See [`Plan`].
    pub fn plan(&mut self, miner: &MessageOverlayMiner) -> Plan {
        if !self.settled
            || self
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
            if self.plan_bucket(miner, key, &mut changes).is_none() {
                return Plan::Whole;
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

    /// [`super::LedgerTrack::plan_bucket`] for the register.
    fn plan_bucket(
        &mut self,
        miner: &MessageOverlayMiner,
        key: &str,
        changes: &mut Vec<Change<OverlayMessageCounts>>,
    ) -> Option<()> {
        let Some(messages) = miner.bucket_messages(key) else {
            return Some(());
        };
        let restate = self.restate.contains(key);
        match self.known.get_mut(key) {
            Some(OverlayKnown::Followed(follow)) if !restate => {
                push_ops(changes, key, diff_messages(messages, follow)?);
            }
            Some(OverlayKnown::Settled { digest })
                if !restate && *digest == digest_bucket(messages) => {}
            _ => {
                let disk = take_disk(&mut self.on_disk, restate, key);
                // Looked up again: the guard above may have walked `messages`.
                let amended =
                    disk.and_then(|disk| amend_messages(miner.bucket_messages(key)?, disk));
                let follow = restatement(changes, key, amended, || restate_messages(miner, key));
                self.known
                    .insert(key.to_owned(), OverlayKnown::Followed(follow));
            }
        }
        Some(())
    }

    /// [`super::LedgerTrack::whole_written`].
    pub fn whole_written(&mut self, miner: &MessageOverlayMiner) {
        self.settle(miner, None, Some(miner.updated_at()));
        self.on_disk = None;
    }
}

/// `ledger.rs amend_rows` for an overlay bucket.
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

/// `ledger.rs diff_rows` for a followed overlay bucket.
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
