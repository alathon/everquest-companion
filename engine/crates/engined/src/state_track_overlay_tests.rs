//! The message overlay's journal ([`super::OverlayTrack`]): read back as the whole write after
//! every record, and the generation's first record against the disk's copy read at attach. The kit
//! is `state_track_tests.rs`.

use super::tests::{
    attach_miner, attached_miner, loaded_overlay, observe, overlay_now, overlay_replayed, Dice, ME,
};
use super::{OnDisk, OverlayTrack, Plan};
use crate::state::fingerprint;
use crate::state_journal::{compact_overlay, frame, header_line};
use fold::overlay_file::read_register;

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
            observe(&mut miner, &mut d, &mut ts);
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

/// `a_second_generation_appends_to_the_journal_and_says_only_what_changed` (the ledger) for the register:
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
        let mut next = attach_miner(&on_disk);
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
