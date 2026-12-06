//! The resist ledger's journal ([`super::LedgerTrack`]): read back as the whole write after every
//! record, every cut and every damaged byte; a bucket a record cannot amend is a whole write; and
//! the generation's first record against the disk's copy read at attach. The kit is
//! `state_track_tests.rs`.

use super::tests::{
    attached_store, disk_of, ledger_now, ledger_replayed, loaded_ledger, loaded_replay, play,
    reattached_store, state_before, Dice, ME,
};
use super::{LedgerTrack, OnDisk, Plan};
use crate::state::fingerprint;
use crate::state_journal::{compact_ledger, frame, header_line};
use fold::modules::resist::ledger::ResistLedgerStore;
use fold::modules::resist::ledger_file::read_ledger;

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
            let got = loaded_replay(&base, &journal[..cut]);
            let want = state_before(&expected, &ends, cut);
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
            let got = loaded_replay(&base, &damaged);
            let want = state_before(&expected, &ends, at);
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
            assert_eq!(
                loaded_replay(&base, &journal[..cut]),
                state_before(&expected, &ends, cut),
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
