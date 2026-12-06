//! Which log lines are offered to the message-overlay miner.
//!
//! It mines the same way in replay and live, which is what makes the overlay a FOLD rather than a
//! session artifact, and therefore reproducible.
//!
//! `build()` is memoised on the overlay's announce cursor. The cursor moves on every line that fed
//! the miner, which is every line that can move a count or the miner's clock (`updatedAt`), so a
//! kept answer at an unmoved cursor is never stale (`engined`'s kept-key test pins that). A serve
//! beat that asks for the overlay between two fed lines, which is most of them, hands back the
//! built value again.
//!
//! `buffs` feeds it and `messageOverlay` serves it (`buffs_overlay.rs`), so it is shared between the
//! two and carries the overlay's own announce cursor.

use crate::event::{Event, Key, Kind};
use crate::message_overlay::{message_text_of, MessageOverlayMiner, SeedMessage};
use crate::spell_facts::{looks_landing_message, SpellFacts};
use serde_json::Value;
use std::cell::RefCell;
use std::rc::Rc;

/// The one miner, held by `buffs` (which feeds and persists it) and `messageOverlay` (which serves
/// it). Neither borrows it while the other holds the borrow: each takes it once per call.
pub type SharedMining = Rc<RefCell<OverlayMining>>;

#[derive(serde::Serialize, serde::Deserialize)]
pub struct OverlayMining {
    miner: MessageOverlayMiner,
    /// Moves whenever the served overlay may have; `messageOverlay`'s `published_seq`.
    announce: crate::announce::Announce,
    /// The overlay built at a cursor, see the header. A cache: not in a checkpoint.
    #[serde(skip)]
    built: RefCell<Option<(i64, Value)>>,
    /// Moves on every change to the miner (a fed line, a seed, a discarded bucket) and, unlike the
    /// announce cursor, is never reset: the state writer compares it against the reading it last
    /// wrote at, and a reset world must not repeat a reading.
    revision: u64,
}

/// An empty miner over no catalog: `BuffsCore`'s `Default`, for the same placeholder.
impl Default for OverlayMining {
    fn default() -> Self {
        OverlayMining::new(SpellFacts::default(), &[])
    }
}

impl OverlayMining {
    /// Seeded warm with the committed baseline, so a fresh install benefits from the shipped counts.
    /// Each seed carries its SOURCE KEY: the bucket a log is filed under is what lets `begin_source`
    /// replace it when that log is folded again, rather than accumulating on its own output.
    pub fn new(facts: SpellFacts, seeds: &[(&str, Vec<SeedMessage>)]) -> Self {
        let mut miner = MessageOverlayMiner::new(facts);
        for (key, counts) in seeds {
            miner.merge(counts, key);
        }
        OverlayMining {
            miner,
            announce: crate::announce::Announce::default(),
            built: RefCell::new(None),
            revision: 0,
        }
    }

    /// The overlay's announce cursor. See [`crate::announce`].
    pub fn cursor(&self) -> i64 {
        self.announce.cursor()
    }

    /// A new world: zeroed alongside the serving module's `seq`.
    pub fn reset_announce(&mut self) {
        self.announce.reset();
    }

    /// The persistence change signal: equal readings mean [`OverlayMining::register`] would give
    /// the same register. See the field.
    pub fn revision(&self) -> u64 {
        self.revision
    }

    /// A change with no event behind it (a seed, a discarded bucket).
    fn moved(&mut self) {
        self.revision += 1;
        let at = self.announce.cursor();
        self.announce.changed(at);
    }

    /// A log is about to be folded from its first byte — file what it teaches under `key` and drop
    /// whatever that key held.
    pub fn begin_source(&mut self, key: &str) {
        self.miner.begin_source(key);
        self.moved();
    }

    /// Offer one event to the miner. A cast is the association ANCHOR; the message-bearing events
    /// are candidate messages associated to the nearest anchor within the window.
    ///
    /// A line that reaches the miner moves the overlay's cursor: the CALL, not the miner's own
    /// verdict, because the miner's clock (`updatedAt`) moves on every line it is fed, count or no
    /// count, and the announce law says to bump whenever the served state may have moved.
    pub fn observe(&mut self, ev: &Event) {
        if self.feed(ev) {
            self.revision += 1;
            self.announce.changed(ev.seq());
        }
    }

    /// Whether `ev` fed the miner.
    fn feed(&mut self, ev: &Event) -> bool {
        match ev.kind_of() {
            Kind::CastBegin => {
                let spell = ev.str(Key::Spell).unwrap_or_default();
                self.miner.observe_cast(spell, ev.ts());
                true
            }
            Kind::BuffApply | Kind::SpellEmote => {
                self.note(ev, "landing");
                true
            }
            Kind::BuffWearOff | Kind::IllusionFade | Kind::BuffFade => {
                self.note(ev, "wearsOff");
                true
            }
            // The AA potion quaff is a landing message the leveling analytics claim as their own
            // kind, but it is absent from spells.json so the overlay learned it here. It keeps the
            // same miner path so the learned overlay stays what it was.
            Kind::AaPotion | Kind::Unknown => {
                // A line the parser classified as nothing but that could be an un-catalogued landing
                // message, where the wiki's own cast-on-you text is wrong and the DB never matched
                // it. Only flavor-SHAPED lines are fed; the miner's unambiguous-anchor and count
                // rules discard coincidental pairings, so a wrong candidate never verifies.
                // Borrowed: this arm runs on every unclaimed line and the miner copies the text
                // only when it files it.
                let t = message_text_of(ev.raw());
                if !looks_landing_message(t) {
                    return false;
                }
                self.miner.observe_message(t, ev.ts(), "landing");
                true
            }
            _ => false,
        }
    }

    fn note(&mut self, ev: &Event, role: &'static str) {
        self.miner
            .observe_message(message_text_of(ev.raw()), ev.ts(), role);
    }

    /// Seed one persisted bucket, through the same `merge` the committed baseline arrives by.
    ///
    /// Separate from `new` on purpose: the baseline is a fact about committed data and is compiled
    /// in, while the user register is a file, and a constructor that could reach a file would not be
    /// reproducible by the goldens. This is the extra act, made by the one caller that has been
    /// handed a state directory.
    pub fn seed(&mut self, key: &str, counts: &[SeedMessage]) {
        self.miner.merge(counts, key);
        self.moved();
    }

    /// The persistence view — every bucket's raw counts, filed under the source that produced them.
    pub fn register(&self) -> crate::message_overlay::OverlayRegister {
        self.miner.register()
    }

    /// The miner, read-only: the state writer looks at each bucket's messages to write only the
    /// ones that changed, where [`OverlayMining::register`] copies them all.
    pub fn miner(&self) -> &MessageOverlayMiner {
        &self.miner
    }

    /// The served overlay: built once per cursor, with the clock patched in (see the header).
    pub fn build(&self) -> Value {
        let cursor = self.announce.cursor();
        let mut built = self.built.borrow_mut();
        if let Some((at, value)) = built.as_mut() {
            if *at == cursor {
                value["updatedAt"] = Value::String(self.miner.updated_at());
                return value.clone();
            }
        }
        let value = self.miner.build();
        *built = Some((cursor, value.clone()));
        value
    }
}
