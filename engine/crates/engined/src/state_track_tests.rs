//! The proof the journal loses nothing: a store and a register are driven through hundreds of
//! writes of random changes, and after every write the file amended by the journal so far must read
//! back exactly as the whole file written from memory at that moment does — same buckets, same rows,
//! same order, same bytes. Then the journal is cut at every byte and damaged at random, and each
//! prefix must read back as the state at the last whole record before the cut.

use super::*;
use crate::state::fingerprint;
use crate::state_journal::{
    compact_ledger, compact_overlay, frame, header_line, replay, NewBucket,
};
use fold::message_overlay::MessageOverlayMiner;
use fold::modules::resist::ledger::{add_damage, CasterKind, Family};
use fold::modules::resist::ledger_file::{ledger_file_of, read_ledger, seed_store};
use fold::overlay_file::{read_register, register_file_of};
use fold::spell_facts::SpellFacts;

/// xorshift64*: the tests' own dice, so a failure replays.
struct Dice(u64);

impl Dice {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
}

const ME: &str = "me_server";

fn spec(d: &mut Dice) -> RowSpec {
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
fn attached_store(d: &mut Dice) -> (ResistLedgerStore, String) {
    let mut store = ResistLedgerStore::new();
    for key in ["archive:one", "other_server", ME] {
        for _ in 0..40 {
            let row = store.bucket_mut(key).row(spec(d), 1_000);
            row.resist += d.below(5) as i64;
            row.land += d.below(5) as i64;
        }
    }
    let base = serde_json::to_string(&ledger_file_of(&store)).expect("serializes");
    // The attach: read, seed, then name this fold's own bucket.
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, read_ledger(&base).sources);
    store.begin_source(ME);
    (store, base)
}

/// One minute of play on this character's bucket: new rows, counted rows, damage, or nothing.
fn play(store: &mut ResistLedgerStore, d: &mut Dice, ts: i64) {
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
fn ledger_now(store: &ResistLedgerStore) -> String {
    serde_json::to_string(&ledger_file_of(store)).expect("serializes")
}

/// What an attach loads from a ledger file: every bucket seeded, then each bucket's rows in the
/// order they sit in memory (which is the order the fold walks) — the state, not the bytes.
fn loaded_ledger(text: &str) -> String {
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
fn ledger_replayed(base: &str, journal: &str) -> (String, crate::state_journal::Replay) {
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
fn loaded_replay(base: &str, journal: &str) -> String {
    loaded_ledger(&ledger_replayed(base, journal).0)
}

#[test]
fn the_ledger_read_back_is_the_whole_write_after_every_record_and_every_cut() {
    for seed in 1..=2u64 {
        let mut d = Dice(0x9e37_79b9_7f4a_7c15 ^ seed);
        let (mut store, base) = attached_store(&mut d);
        let mut track = LedgerTrack::new();
        track.settle(&store, Some(ME));
        let mut journal = header_line(&fingerprint(base.as_str()));
        // `expected[i]` is the state the journal's first i records say.
        let mut expected = vec![loaded_replay(&base, "")];
        let mut ends = vec![journal.len()];
        let mut ts = 2_000;
        for _ in 0..120 {
            ts += 60_000;
            play(&mut store, &mut d, ts);
            match track.plan(&store) {
                Plan::Record { json } => {
                    journal.push_str(&frame(&json));
                    ends.push(journal.len());
                    expected.push(loaded_ledger(&ledger_now(&store)));
                }
                Plan::Nothing => {}
                Plan::Whole => panic!("nothing here needs a whole write"),
            }
            let (got, how) = ledger_replayed(&base, &journal);
            assert_eq!(how.ending, crate::state_journal::Ending::Clean);
            assert_eq!(
                loaded_ledger(&got),
                loaded_ledger(&ledger_now(&store)),
                "seed {seed}: the read-back drifted"
            );
            // The attached character's bucket is restated in the file's own order, so its bytes
            // are the whole write's too.
            let mine = |text: &str| {
                read_ledger(text)
                    .sources
                    .into_iter()
                    .find(|s| s.key == ME)
                    .map(|s| serde_json::to_string(&s.rows).expect("serializes"))
            };
            assert_eq!(mine(&got), mine(&ledger_now(&store)), "seed {seed}");
        }
        assert!(expected.len() > 60, "the dice played: {}", expected.len());
        // The writer's compaction says the same.
        let (compacted, _) = compact_ledger(&base, &journal);
        assert_eq!(
            loaded_ledger(&compacted.expect("compacts")),
            loaded_ledger(&ledger_now(&store))
        );
        // A crash at any byte: the read-back is the last whole record's state. Every byte of the
        // header and the first two records (the restatement among them), then 300 cuts spread
        // over the rest, to keep the test quick.
        let early = ends.get(2).copied().unwrap_or(journal.len());
        let step = (journal.len() / 300).max(1);
        let cuts = (0..journal.len()).filter(|c| *c <= early || c % step == 0);
        for cut in cuts {
            let whole_records = ends.iter().filter(|e| **e <= cut).count();
            let got = loaded_replay(&base, &journal[..cut]);
            let want = if whole_records == 0 {
                // Not even the header: the file alone.
                loaded_replay(&base, "")
            } else {
                expected[whole_records - 1].clone()
            };
            assert_eq!(got, want, "seed {seed}, cut at {cut}");
        }
        // A changed byte anywhere: the read-back is the state before the damaged record.
        for _ in 0..100 {
            let at = d.below(journal.len() as u64) as usize;
            if !journal.is_char_boundary(at) || !journal.is_char_boundary(at + 1) {
                continue;
            }
            let was = &journal[at..=at];
            let swap = if was == "7" { "8" } else { "7" };
            let damaged = format!("{}{swap}{}", &journal[..at], &journal[at + 1..]);
            let record = ends.iter().filter(|e| **e <= at).count();
            let got = loaded_replay(&base, &damaged);
            let want = if record == 0 {
                loaded_replay(&base, "")
            } else {
                expected[record - 1].clone()
            };
            // A newline swapped for a digit ends the line it ends and the next one: still the
            // state before the damaged record.
            assert_eq!(got, want, "seed {seed}, byte {at} changed");
        }
    }
}

#[test]
fn a_replaced_or_vanished_bucket_is_a_whole_write() {
    let mut d = Dice(7);
    let (mut store, _) = attached_store(&mut d);
    let mut track = LedgerTrack::new();
    track.settle(&store, Some(ME));
    play(&mut store, &mut d, 5_000);
    assert!(matches!(track.plan(&store), Plan::Record { .. }));
    // `begin_source` replaces a bucket: rows can vanish, which no record says.
    store.begin_source("other_server");
    assert_eq!(track.plan(&store), Plan::Whole);
    track.whole_written(&store);
    assert_eq!(track.plan(&store), Plan::Nothing);
    play(&mut store, &mut d, 6_000);
    // A record again: the writer starts a new journal, the whole write took the old one away.
    assert!(matches!(track.plan(&store), Plan::Record { .. }));
}

#[test]
fn the_first_record_restates_this_characters_bucket_even_when_nothing_moved() {
    let mut d = Dice(11);
    let (store, _) = attached_store(&mut d);
    let mut track = LedgerTrack::new();
    track.settle(&store, Some(ME));
    assert!(track.owes_restatement());
    match track.plan(&store) {
        Plan::Record { json } => {
            assert!(json.contains(r#"{"key":"me_server","all":[]}"#), "{json}");
        }
        other => panic!("{other:?}"),
    }
    assert!(!track.owes_restatement());
    assert_eq!(track.plan(&store), Plan::Nothing);
}

// ------------------------------------------------- the first record against the disk's copy

/// The attach's read of a ledger file: every bucket, and the disk's copy of this character's.
fn disk_of(text: &str) -> Option<OnDisk> {
    read_ledger(text)
        .sources
        .into_iter()
        .find(|s| s.key == ME)
        .and_then(|s| OnDisk::of_rows(&s.rows))
}

/// The next attach on `text` (a file amended by its journal, as the engine reads it): seeded, this
/// character's bucket emptied, then re-derived from the log the way a fold re-derives it: the rows
/// the last generation held, in another order (a log's order is not the file's).
fn reattached_store(text: &str, held: &ResistLedgerStore, d: &mut Dice) -> ResistLedgerStore {
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, read_ledger(text).sources);
    store.begin_source(ME);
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

/// Two generations on one journal: the first restates this character's bucket (no disk copy of
/// it is handed over), the second attaches to the file amended by that journal, keeps the journal,
/// and its first record is only what it holds differently. After every record of both, the file
/// amended by the journal reads back as the whole write; then the journal is cut at every byte of
/// the second generation's first record and at 150 places over the rest.
#[test]
fn a_second_generation_appends_to_the_journal_and_says_only_what_changed() {
    for seed in 1..=2u64 {
        let mut d = Dice(0x0b2b_0b2b ^ seed);
        let (mut store, base) = attached_store(&mut d);
        let mut track = LedgerTrack::new();
        track.settle(&store, Some(ME));
        let mut journal = header_line(&fingerprint(base.as_str()));
        let mut expected = vec![loaded_replay(&base, "")];
        let mut ends = vec![journal.len()];
        let mut ts = 2_000;
        let mut minute = |store: &mut ResistLedgerStore,
                          track: &mut LedgerTrack,
                          journal: &mut String,
                          d: &mut Dice,
                          expected: &mut Vec<String>,
                          ends: &mut Vec<usize>| {
            ts += 60_000;
            play(store, d, ts);
            if let Plan::Record { json } = track.plan(store) {
                journal.push_str(&frame(&json));
                ends.push(journal.len());
                expected.push(loaded_ledger(&ledger_now(store)));
                Some(json)
            } else {
                None
            }
        };
        for _ in 0..40 {
            minute(
                &mut store,
                &mut track,
                &mut journal,
                &mut d,
                &mut expected,
                &mut ends,
            );
        }
        // The next launch: the journal is kept, the disk is the file amended by it.
        let (on_disk, how) = ledger_replayed(&base, &journal);
        assert_eq!(how.ending, crate::state_journal::Ending::Clean);
        let second_from = ends.len();
        let mut store = reattached_store(&on_disk, &store, &mut d);
        let mut track = LedgerTrack::new();
        track.on_disk(
            ME,
            disk_of(&on_disk).expect("the disk's copy, in key order"),
        );
        track.settle(&store, Some(ME));
        let mut first = true;
        for _ in 0..40 {
            let json = minute(
                &mut store,
                &mut track,
                &mut journal,
                &mut d,
                &mut expected,
                &mut ends,
            );
            if let Some(json) = json.filter(|_| std::mem::take(&mut first)) {
                assert!(!json.contains(r#""all":"#), "seed {seed}: {json}");
            }
            let (got, how) = ledger_replayed(&base, &journal);
            assert_eq!(how.ending, crate::state_journal::Ending::Clean);
            assert_eq!(
                got,
                ledger_now(&store),
                "seed {seed}: the read-back drifted"
            );
        }
        assert!(!first, "seed {seed}: the second generation wrote");
        let (compacted, _) = compact_ledger(&base, &journal);
        assert_eq!(compacted.expect("compacts"), ledger_now(&store));
        // A crash in the second generation's first record (every fifth byte, and the byte before
        // its newline), then 150 cuts over the whole journal.
        let from = ends[second_from - 1];
        let early = ends.get(second_from).copied().unwrap_or(journal.len());
        let step = (journal.len() / 150).max(1);
        let torn_first = |c: usize| {
            (from..=early).contains(&c) && ((c - from).is_multiple_of(5) || c + 1 == early)
        };
        for cut in (0..journal.len()).filter(|c| torn_first(*c) || c % step == 0) {
            let whole_records = ends.iter().filter(|e| **e <= cut).count();
            let want = if whole_records == 0 {
                loaded_replay(&base, "")
            } else {
                expected[whole_records - 1].clone()
            };
            assert_eq!(
                loaded_replay(&base, &journal[..cut]),
                want,
                "seed {seed}, cut at {cut}"
            );
        }
    }
}

#[test]
fn a_disk_row_memory_no_longer_holds_restates_the_bucket() {
    let mut d = Dice(23);
    let (mut store, base) = attached_store(&mut d);
    let mut track = LedgerTrack::new();
    track.settle(&store, Some(ME));
    for minute in 0..5 {
        play(&mut store, &mut d, 10_000 + minute * 60_000);
    }
    let Plan::Record { json } = track.plan(&store) else {
        panic!("the first record")
    };
    let journal = header_line(&fingerprint(&base)) + &frame(&json);
    let (on_disk, _) = ledger_replayed(&base, &journal);
    // An archive moved lines out of the live log: the re-derived bucket lacks one of the disk's
    // rows, which no op can take away.
    let mut held = ResistLedgerStore::new();
    for row in store.bucket(ME).expect("mine").rows().skip(1) {
        held.bucket_mut(ME).seed_row(row.clone());
    }
    let store = reattached_store(&on_disk, &held, &mut d);
    let mut track = LedgerTrack::new();
    track.on_disk(ME, disk_of(&on_disk).expect("in key order"));
    track.settle(&store, Some(ME));
    let Plan::Record { json } = track.plan(&store) else {
        panic!("the restatement")
    };
    assert!(json.contains(r#""all":"#), "{json}");
    let journal = journal + &frame(&json);
    assert_eq!(ledger_replayed(&base, &journal).0, ledger_now(&store));
}

#[test]
fn a_bucket_memory_holds_exactly_as_the_disk_does_writes_nothing() {
    let mut d = Dice(29);
    let (mut store, base) = attached_store(&mut d);
    let mut track = LedgerTrack::new();
    track.settle(&store, Some(ME));
    play(&mut store, &mut d, 10_000);
    let Plan::Record { json } = track.plan(&store) else {
        panic!("the first record")
    };
    let (on_disk, _) = ledger_replayed(&base, &(header_line(&fingerprint(&base)) + &frame(&json)));
    let store = reattached_store(&on_disk, &store, &mut d);
    let mut track = LedgerTrack::new();
    track.on_disk(ME, disk_of(&on_disk).expect("in key order"));
    track.settle(&store, Some(ME));
    assert!(track.owes_restatement());
    assert_eq!(track.plan(&store), Plan::Nothing);
    assert!(!track.owes_restatement());
}

#[test]
fn a_disk_copy_out_of_key_order_is_not_one_to_amend() {
    let mut d = Dice(31);
    let (store, base) = attached_store(&mut d);
    let mut rows = read_ledger(&base)
        .sources
        .into_iter()
        .find(|s| s.key == ME)
        .expect("mine")
        .rows;
    assert!(OnDisk::of_rows(&rows).is_some());
    rows.swap(0, 1);
    assert!(OnDisk::of_rows(&rows).is_none());
    assert!(OnDisk::of_rows(&[]).is_none());
    drop(store);
}

// ------------------------------------------------------------------------------------ overlay

const TEXTS: [&str; 7] = [
    "You feel much faster.",
    "Your skin turns to stone.",
    "You feel different.",
    "A cool breeze slips through your mind.",
    "Your eyes tingle.",
    "Your Alacrity spell has worn off.",
    "You feel the spirit of wolf leave you.",
];
const SPELLS: [&str; 5] = [
    "Alacrity",
    "Stoneskin",
    "Clarity",
    "Spirit of Wolf",
    "Illusion: Gnome",
];

fn attached_miner(d: &mut Dice) -> (MessageOverlayMiner, String) {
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
    let mut miner = MessageOverlayMiner::new(SpellFacts::default());
    for (key, counts) in fold::overlay_file::seeds_of(read_register(&base)) {
        miner.merge(&counts, &key);
    }
    miner.begin_source(ME);
    (miner, base)
}

fn overlay_now(miner: &MessageOverlayMiner) -> String {
    serde_json::to_string(&register_file_of(miner.register())).expect("serializes")
}

/// What an attach loads from a register: every bucket merged into a fresh miner, then each bucket's
/// messages and their spells in memory order, plus the clock.
fn loaded_overlay(text: &str) -> String {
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

fn overlay_replayed(base: &str, journal: &str) -> String {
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

#[test]
fn the_overlay_read_back_is_the_whole_write_after_every_record() {
    for seed in 1..=2u64 {
        let mut d = Dice(0x1234_5678 ^ seed);
        let (mut miner, base) = attached_miner(&mut d);
        let mut track = OverlayTrack::new();
        track.settle(&miner, Some(ME), None);
        let mut journal = header_line(&fingerprint(&base));
        let mut ts = 100_000;
        let mut records = 0;
        for _ in 0..120 {
            for _ in 0..d.below(4) {
                ts += 1_000;
                miner.observe_cast(SPELLS[d.below(5) as usize], ts);
                if d.below(3) != 0 {
                    let role = if d.below(4) == 0 {
                        "wearsOff"
                    } else {
                        "landing"
                    };
                    miner.observe_message(TEXTS[d.below(7) as usize], ts + 10, role);
                }
            }
            match track.plan(&miner) {
                Plan::Record { json, .. } => {
                    journal.push_str(&frame(&json));
                    records += 1;
                }
                Plan::Nothing => {}
                Plan::Whole => panic!("nothing here needs a whole write"),
            }
            assert_eq!(
                loaded_overlay(&overlay_replayed(&base, &journal)),
                loaded_overlay(&overlay_now(&miner)),
                "seed {seed}: the read-back drifted"
            );
        }
        assert!(records > 60, "the dice played: {records}");
        let (compacted, _) = compact_overlay(&base, &journal);
        assert_eq!(
            loaded_overlay(&compacted.expect("compacts")),
            loaded_overlay(&overlay_now(&miner))
        );
    }
}

/// One random minute of the miner: casts, and messages behind some of them.
fn observe(miner: &mut MessageOverlayMiner, d: &mut Dice, ts: &mut i64) {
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

/// [`a_second_generation_appends_to_the_journal_and_says_only_what_changed`] for the register:
/// the next attach merges the file amended by the journal, empties this character's bucket and
/// re-derives the messages it held in another order, and its first record is ops only.
#[test]
fn a_second_generation_of_the_overlay_says_only_what_changed() {
    for seed in 1..=3u64 {
        let mut d = Dice(0x0b2b_5eed ^ seed);
        let (mut miner, base) = attached_miner(&mut d);
        let mut track = OverlayTrack::new();
        track.settle(&miner, Some(ME), None);
        let mut journal = header_line(&fingerprint(&base));
        let mut ts = 100_000;
        for _ in 0..40 {
            observe(&mut miner, &mut d, &mut ts);
            if let Plan::Record { json } = track.plan(&miner) {
                journal.push_str(&frame(&json));
            }
        }
        let on_disk = overlay_replayed(&base, &journal);
        let mut next = MessageOverlayMiner::new(SpellFacts::default());
        for (key, counts) in fold::overlay_file::seeds_of(read_register(&on_disk)) {
            next.merge(&counts, &key);
        }
        next.begin_source(ME);
        let mut mine = fold::overlay_file::seeds_of(read_register(&overlay_now(&miner)))
            .into_iter()
            .find(|(key, _)| key == ME)
            .map(|(_, counts)| counts)
            .unwrap_or_default();
        for i in (1..mine.len()).rev() {
            mine.swap(i, d.below(i as u64 + 1) as usize);
        }
        for message in &mine {
            next.merge(std::slice::from_ref(message), ME);
        }
        let disk = read_register(&on_disk)
            .into_iter()
            .find(|s| s.key == ME)
            .and_then(|s| OnDisk::of_messages(&s.messages))
            .expect("the disk's copy, in text order");
        let mut track = OverlayTrack::new();
        track.on_disk(ME, disk);
        track.settle(&next, Some(ME), None);
        let mut first = true;
        for minute in 0..80 {
            observe(&mut next, &mut d, &mut ts);
            if let Plan::Record { json } = track.plan(&next) {
                if std::mem::take(&mut first) {
                    assert!(!json.contains(r#""all":"#), "seed {seed}: {json}");
                }
                journal.push_str(&frame(&json));
            }
            assert_eq!(
                overlay_replayed(&base, &journal),
                overlay_now(&next),
                "seed {seed}, minute {minute}: the read-back drifted"
            );
        }
        assert!(!first, "seed {seed}: the second generation wrote");
        let (compacted, _) = compact_overlay(&base, &journal);
        assert_eq!(compacted.expect("compacts"), overlay_now(&next));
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
    let mut files: Vec<(&str, String)> = Vec::new();

    let mut d = Dice(20_261_205);
    let mut store = ResistLedgerStore::new();
    for key in ["archive:one", "other_server", ME] {
        for _ in 0..3 {
            store.bucket_mut(key).row(spec(&mut d), 1_000).land += 1;
        }
    }
    let base = ledger_now(&store);
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, read_ledger(&base).sources);
    store.begin_source(ME);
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
    files.push(("resist-ledger.json", base));
    files.push(("resist-ledger.json.journal", journal));
    files.push(("resist-ledger.expected.json", expected.expect("compacts")));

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
    let mut miner = MessageOverlayMiner::new(SpellFacts::default());
    for (key, counts) in fold::overlay_file::seeds_of(read_register(&base)) {
        miner.merge(&counts, &key);
    }
    miner.begin_source(ME);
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
    files.push(("message-overlay.json", base));
    files.push(("message-overlay.json.journal", journal));
    files.push(("message-overlay.expected.json", expected.expect("compacts")));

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
