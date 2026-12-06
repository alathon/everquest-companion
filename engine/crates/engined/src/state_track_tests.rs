//! The proof the journal loses nothing: a store and a register are driven through hundreds of
//! writes of random changes, and after every write the file amended by the journal so far must read
//! back exactly as the whole file written from memory at that moment does — same buckets, same rows,
//! same order, same bytes. Then the journal is cut at every byte and damaged at random, and each
//! prefix must read back as the state at the last whole record before the cut.
//!
//! This file is the kit both halves share (the dice, a store and a register as an attach leaves
//! them, what an attach loads back) and the tests that drive both files at once: a fold-in
//! mid-session and the shared fixture. The ledger's own tests are `state_track_ledger_tests.rs`,
//! the register's `state_track_overlay_tests.rs`.

use super::{LedgerTrack, OnDisk, OverlayTrack, Plan};
use crate::state::fingerprint;
use crate::state_journal::{
    compact_ledger, compact_overlay, frame, header_line, replay, NewBucket,
};
use fold::message_overlay::MessageOverlayMiner;
use fold::modules::resist::ledger::{add_damage, CasterKind, Family, ResistLedgerStore, RowSpec};
use fold::modules::resist::ledger_file::{ledger_file_of, read_ledger, seed_store, ResistRowFile};
use fold::overlay_file::{read_register, register_file_of};
use fold::spell_facts::SpellFacts;

/// xorshift64*: the tests' own dice, so a failure replays.
pub(super) struct Dice(pub(super) u64);

impl Dice {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
    pub(super) fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
}

pub(super) const ME: &str = "me_server";

pub(super) fn spec(d: &mut Dice) -> RowSpec {
    let mobs = [
        "a rat",
        "a bat",
        "a gnoll pup",
        "Lord Nagafen",
        "an orc pawn",
        "a fire beetle",
    ];
    let spells = ["malosi", "shock of frost", "tashania", "root", "snare"];
    RowSpec {
        mob_key: mobs[d.below(mobs.len() as u64) as usize].to_owned(),
        zone: (d.below(3) == 0).then(|| "soldungb".to_owned()),
        spell_key: spells[d.below(spells.len() as u64) as usize].to_owned(),
        family: if d.below(4) == 0 {
            Family::Song
        } else {
            Family::Cast
        },
        caster_kind: [CasterKind::SelfCast, CasterKind::Pc, CasterKind::Npc][d.below(3) as usize],
        caster_level: Some(40 + d.below(20) as i64),
        mob_level: (d.below(5) != 0).then(|| 10 + d.below(50) as i64),
        mob_level_lo: None,
        mob_level_hi: None,
        debuffs: if d.below(5) == 0 {
            "tashed".to_owned()
        } else {
            String::new()
        },
        rank: d.below(3) as i64,
        overchannel: [None, Some(true), Some(false)][d.below(3) as usize],
        caster_classes: Some(d.below(8) as i64),
        week: Some(format!("2026-W{}", 40 + d.below(9))),
    }
}

/// A seeded store: three settled buckets the attach seeds, and this character's, which it empties.
pub(super) fn attached_store(d: &mut Dice) -> (ResistLedgerStore, String) {
    let mut store = ResistLedgerStore::new();
    for key in ["archive:one", "other_server", ME] {
        for _ in 0..40 {
            let row = store.bucket_mut(key).row(spec(d), 1_000);
            row.resist += d.below(5) as i64;
            row.land += d.below(5) as i64;
        }
    }
    let base = serde_json::to_string(&ledger_file_of(&store)).expect("serializes");
    (attach_store(&base), base)
}

/// The attach on a ledger file: read, seed, then name this fold's own bucket, which empties it.
pub(super) fn attach_store(text: &str) -> ResistLedgerStore {
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, read_ledger(text).sources);
    store.begin_source(ME);
    store
}

/// One minute of play on this character's bucket: new rows, counted rows, damage, or nothing.
pub(super) fn play(store: &mut ResistLedgerStore, d: &mut Dice, ts: i64) {
    for _ in 0..d.below(6) {
        let bucket = store.bucket_mut(ME);
        let row = bucket.row(spec(d), ts);
        match d.below(4) {
            0 => row.resist += 1,
            1 => row.land += 1,
            2 => add_damage(row, 100 + d.below(30) as i64),
            _ => row.immune += 1,
        }
    }
}

/// Today's whole write of the store.
pub(super) fn ledger_now(store: &ResistLedgerStore) -> String {
    serde_json::to_string(&ledger_file_of(store)).expect("serializes")
}

/// What an attach loads from a ledger file: every bucket seeded, then each bucket's rows in the
/// order they sit in memory (which is the order the fold walks) — the state, not the bytes.
pub(super) fn loaded_ledger(text: &str) -> String {
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, read_ledger(text).sources);
    let mut out = String::new();
    for key in store.source_keys() {
        let bucket = store.bucket(key).expect("listed");
        out.push_str(key);
        out.push('\n');
        for row in bucket.rows() {
            out.push_str(&serde_json::to_string(&ResistRowFile::of(row)).expect("serializes"));
            out.push('\n');
        }
    }
    out
}

/// The base amended by the journal, as a file, and how the replay ended.
pub(super) fn ledger_replayed(base: &str, journal: &str) -> (String, crate::state_journal::Replay) {
    let mut sources = read_ledger(base).sources;
    let how = replay(
        &mut sources,
        None,
        &fingerprint(base),
        journal,
        NewBucket::Sorted,
    );
    sources.retain(|s| !s.rows.is_empty());
    let file = fold::modules::resist::ledger_file::UserLedgerFile {
        version: fold::modules::resist::ledger_file::RESIST_LEDGER_VERSION,
        sources,
    };
    (serde_json::to_string(&file).expect("serializes"), how)
}

/// What an attach loads from the base amended by the journal.
pub(super) fn loaded_replay(base: &str, journal: &str) -> String {
    loaded_ledger(&ledger_replayed(base, journal).0)
}

/// What a journal cut or damaged at byte `at` reads back as: the state its last whole record before
/// `at` says. `expected[i]` is the state the first i records say (`expected[0]` the file alone, also
/// the read-back when not even the header is whole); `ends[i]` is where the header (0) or record i
/// ends.
pub(super) fn state_before(expected: &[String], ends: &[usize], at: usize) -> String {
    let whole = ends.iter().filter(|e| **e <= at).count();
    expected[whole.saturating_sub(1)].clone()
}

/// The attach's read of a ledger file: every bucket, and the disk's copy of this character's.
pub(super) fn disk_of(text: &str) -> Option<OnDisk> {
    read_ledger(text)
        .sources
        .into_iter()
        .find(|s| s.key == ME)
        .and_then(|s| OnDisk::of_rows(&s.rows))
}

/// The next attach on `text` (a file amended by its journal, as the engine reads it): seeded, this
/// character's bucket emptied, then re-derived from the log the way a fold re-derives it: the rows
/// the last generation held, in another order (a log's order is not the file's).
pub(super) fn reattached_store(
    text: &str,
    held: &ResistLedgerStore,
    d: &mut Dice,
) -> ResistLedgerStore {
    let mut store = attach_store(text);
    let mut rows: Vec<ResistRowFile> = held
        .bucket(ME)
        .map(|b| b.rows().map(ResistRowFile::of).collect())
        .unwrap_or_default();
    for i in (1..rows.len()).rev() {
        rows.swap(i, d.below(i as u64 + 1) as usize);
    }
    for row in rows {
        store.bucket_mut(ME).seed_row(row.into_row());
    }
    store
}

pub(super) const TEXTS: [&str; 7] = [
    "You feel much faster.",
    "Your skin turns to stone.",
    "You feel different.",
    "A cool breeze slips through your mind.",
    "Your eyes tingle.",
    "Your Alacrity spell has worn off.",
    "You feel the spirit of wolf leave you.",
];
pub(super) const SPELLS: [&str; 5] = [
    "Alacrity",
    "Stoneskin",
    "Clarity",
    "Spirit of Wolf",
    "Illusion: Gnome",
];

pub(super) fn attached_miner(d: &mut Dice) -> (MessageOverlayMiner, String) {
    let mut miner = MessageOverlayMiner::new(SpellFacts::default());
    for key in ["archive:one", "other_server", ME] {
        miner.begin_source(key);
        let mut ts = 1_000;
        for _ in 0..30 {
            ts += 1_000;
            miner.observe_cast(SPELLS[d.below(5) as usize], ts);
            miner.observe_message(TEXTS[d.below(7) as usize], ts + 10, "landing");
        }
    }
    let base = serde_json::to_string(&register_file_of(miner.register())).expect("serializes");
    (attach_miner(&base), base)
}

/// The attach on a register: every bucket merged into a fresh miner, then this fold's own bucket
/// named, which empties it.
pub(super) fn attach_miner(text: &str) -> MessageOverlayMiner {
    let mut miner = MessageOverlayMiner::new(SpellFacts::default());
    for (key, counts) in fold::overlay_file::seeds_of(read_register(text)) {
        miner.merge(&counts, &key);
    }
    miner.begin_source(ME);
    miner
}

pub(super) fn overlay_now(miner: &MessageOverlayMiner) -> String {
    serde_json::to_string(&register_file_of(miner.register())).expect("serializes")
}

/// What an attach loads from a register: every bucket merged into a fresh miner, then each bucket's
/// messages and their spells in memory order, plus the clock.
pub(super) fn loaded_overlay(text: &str) -> String {
    let mut miner = MessageOverlayMiner::new(SpellFacts::default());
    for (key, counts) in fold::overlay_file::seeds_of(read_register(text)) {
        miner.merge(&counts, &key);
    }
    let clock = serde_json::from_str::<serde_json::Value>(text)
        .ok()
        .and_then(|v| v["updatedAt"].as_str().map(str::to_owned))
        .unwrap_or_default();
    let mut out = format!("{clock}\n");
    let keys: Vec<String> = miner.bucket_keys().map(str::to_owned).collect();
    for key in keys {
        out.push_str(&key);
        out.push('\n');
        for m in miner.bucket_messages(&key).expect("listed") {
            out.push_str(&format!("  {} {}", m.text(), m.role()));
            for (k, display, count) in m.spells() {
                out.push_str(&format!(" [{k}|{display}|{count}]"));
            }
            out.push('\n');
        }
    }
    out
}

pub(super) fn overlay_replayed(base: &str, journal: &str) -> String {
    let mut sources = read_register(base);
    let mut updated_at: String = serde_json::from_str::<serde_json::Value>(base)
        .ok()
        .and_then(|v| v["updatedAt"].as_str().map(str::to_owned))
        .unwrap_or_default();
    replay(
        &mut sources,
        Some(&mut updated_at),
        &fingerprint(base),
        journal,
        NewBucket::Appended,
    );
    serde_json::to_string(&fold::overlay_file::OverlayRegisterFile {
        version: fold::overlay_file::OVERLAY_REGISTER_VERSION,
        updated_at,
        sources,
    })
    .expect("serializes")
}

/// One random minute of the miner: casts, and messages behind some of them.
pub(super) fn observe(miner: &mut MessageOverlayMiner, d: &mut Dice, ts: &mut i64) {
    for _ in 0..d.below(4) {
        *ts += 1_000;
        miner.observe_cast(SPELLS[d.below(5) as usize], *ts);
        if d.below(3) != 0 {
            let role = if d.below(4) == 0 {
                "wearsOff"
            } else {
                "landing"
            };
            miner.observe_message(TEXTS[d.below(7) as usize], *ts + 10, role);
        }
    }
}

// ----------------------------------------------------------------- a fold-in mid-session

/// The writer folds a journal into its file on its own once the journal passes half the file
/// (`state_writer.rs compact_from_disk`), and the ingest thread is not told: its next records are
/// ops against positions it last wrote. So the fold-in must leave every followed bucket where the
/// replay put it. After it, every record is ops only, and the new file amended by the new journal
/// must be, byte for byte, the whole write from memory: both files, a few seeds.
#[test]
fn records_after_a_fold_in_mid_session_still_land_byte_for_byte() {
    for seed in 1..=3u64 {
        let mut d = Dice(0x00c5_00c5 ^ seed);
        let (mut store, base) = attached_store(&mut d);
        let mut ledger = LedgerTrack::new();
        ledger.settle(&store, Some(ME));
        let (mut miner, overlay_base) = attached_miner(&mut d);
        let mut overlay = OverlayTrack::new();
        overlay.settle(&miner, Some(ME), None);
        let mut files = [
            (base.clone(), header_line(&fingerprint(&base))),
            (
                overlay_base.clone(),
                header_line(&fingerprint(&overlay_base)),
            ),
        ];
        let mut ts = 2_000;
        for minute in 0..60 {
            if minute == 30 {
                // The fold-in: each file rewritten from itself and its journal, a fresh journal
                // started against the new bytes. The trackers carry on as they were.
                let (text, _) = compact_ledger(&files[0].0, &files[0].1);
                let text = text.expect("the ledger compacts");
                files[0] = (text.clone(), header_line(&fingerprint(&text)));
                let (text, _) = compact_overlay(&files[1].0, &files[1].1);
                let text = text.expect("the overlay compacts");
                files[1] = (text.clone(), header_line(&fingerprint(&text)));
            }
            ts += 60_000;
            play(&mut store, &mut d, ts);
            for _ in 0..d.below(4) {
                ts += 7_000;
                miner.observe_cast(SPELLS[d.below(5) as usize], ts);
                miner.observe_message(TEXTS[d.below(7) as usize], ts + 10, "landing");
            }
            for (i, plan) in [ledger.plan(&store), overlay.plan(&miner)]
                .into_iter()
                .enumerate()
            {
                match plan {
                    Plan::Record { json, .. } => {
                        if minute >= 30 {
                            assert!(!json.contains(r#""all":"#), "seed {seed}: {json}");
                        }
                        files[i].1.push_str(&frame(&json));
                    }
                    Plan::Nothing => {}
                    Plan::Whole => panic!("nothing here needs a whole write"),
                }
            }
            assert_eq!(
                ledger_replayed(&files[0].0, &files[0].1).0,
                ledger_now(&store),
                "seed {seed}, minute {minute}: the ledger"
            );
            assert_eq!(
                overlay_replayed(&files[1].0, &files[1].1),
                overlay_now(&miner),
                "seed {seed}, minute {minute}: the overlay"
            );
        }
    }
}

// ------------------------------------------------------------------------- the shared fixture

/// `tests/fixtures/engine-state-journal/`, which the app's reader is tested against
/// (`tests/stateJournal.test.mts`): a file, the journal this writer appends to it over a few
/// minutes of play, and the file the writer compacts the two into. Rewritten with
/// `EQC_WRITE_JOURNAL_FIXTURE=1`; otherwise the committed bytes must be the ones this writer makes.
#[test]
fn the_shared_journal_fixture_is_what_this_writer_writes() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(3)
        .expect("the crate is three levels below the repo root")
        .join("tests")
        .join("fixtures")
        .join("engine-state-journal");
    let mut files = ledger_fixture();
    files.extend(overlay_fixture());
    if std::env::var_os("EQC_WRITE_JOURNAL_FIXTURE").is_some() {
        std::fs::create_dir_all(&dir).expect("the fixture dir");
        for (name, text) in &files {
            std::fs::write(dir.join(name), text).expect("written");
        }
    }
    for (name, text) in &files {
        let committed = std::fs::read_to_string(dir.join(name))
            .unwrap_or_else(|e| panic!("{name}: {e}; rewrite with EQC_WRITE_JOURNAL_FIXTURE=1"))
            .replace("\r\n", "\n");
        assert_eq!(&committed, text, "{name} is not what this writer writes");
    }
}

/// The fixture's ledger: the file, its journal, and the two compacted.
fn ledger_fixture() -> Vec<(&'static str, String)> {
    let mut d = Dice(20_261_205);
    let mut store = ResistLedgerStore::new();
    for key in ["archive:one", "other_server", ME] {
        for _ in 0..3 {
            store.bucket_mut(key).row(spec(&mut d), 1_000).land += 1;
        }
    }
    let base = ledger_now(&store);
    let mut store = attach_store(&base);
    let mut track = LedgerTrack::new();
    track.settle(&store, Some(ME));
    let mut journal = header_line(&fingerprint(&base));
    let regular = spec(&mut d);
    for minute in 0..4 {
        for _ in 0..2 {
            let row = store.bucket_mut(ME).row(spec(&mut d), 2_000 + minute);
            row.resist += 1;
            add_damage(row, 9 + minute);
        }
        // One row counted every minute: a replacement from the second record on.
        store
            .bucket_mut(ME)
            .row(regular.clone(), 2_000 + minute)
            .land += 1;
        if let Plan::Record { json, .. } = track.plan(&store) {
            journal.push_str(&frame(&json));
        }
    }
    let (expected, _) = compact_ledger(&base, &journal);
    vec![
        ("resist-ledger.json", base),
        ("resist-ledger.json.journal", journal),
        ("resist-ledger.expected.json", expected.expect("compacts")),
    ]
}

/// The fixture's register: the file, its journal, and the two compacted.
fn overlay_fixture() -> Vec<(&'static str, String)> {
    let mut miner = MessageOverlayMiner::new(SpellFacts::default());
    for (i, key) in ["z_server", ME, "archive:one"].into_iter().enumerate() {
        miner.begin_source(key);
        for j in 0..3i64 {
            let ts = 1_000 + j * 1_000 + i as i64;
            miner.observe_cast(SPELLS[(i + j as usize) % 5], ts);
            miner.observe_message(TEXTS[(i * 2 + j as usize) % 7], ts + 10, "landing");
        }
    }
    let base = overlay_now(&miner);
    let mut miner = attach_miner(&base);
    let mut track = OverlayTrack::new();
    track.settle(&miner, Some(ME), None);
    let mut journal = header_line(&fingerprint(&base));
    for minute in 0..4i64 {
        let ts = 100_000 + minute * 60_000;
        miner.observe_cast(SPELLS[minute as usize % 5], ts);
        miner.observe_message(TEXTS[(minute as usize * 3) % 7], ts + 10, "landing");
        // One message seen again every minute: a replacement from the second record on.
        miner.observe_cast("Alacrity", ts + 30_000);
        miner.observe_message("You feel much faster.", ts + 30_010, "landing");
        if let Plan::Record { json, .. } = track.plan(&miner) {
            journal.push_str(&frame(&json));
        }
    }
    let (expected, _) = compact_overlay(&base, &journal);
    vec![
        ("message-overlay.json", base),
        ("message-overlay.json.journal", journal),
        ("message-overlay.expected.json", expected.expect("compacts")),
    ]
}
