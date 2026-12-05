//! The turn-ins module on the game's own lines: stacks, cancels, refusals, the trade window, and the
//! faction lines a hand-in prints. A file of its own for the factoring bar.

use super::*;

fn fold(m: &mut TurnInsModule, line: &str) {
    m.on_event(&Event::from_json(line).expect("object"), false);
}

fn given_of(m: &TurnInsModule) -> Value {
    m.snapshot()["state"][0]["given"].clone()
}

#[test]
fn a_stack_goes_over_with_its_count() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1,"raw":"o","item":"Wind Rune Kala","npc":"Kizdean Gix","count":5}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":1,"ts":2,"raw":"t","npc":"Kizdean Gix"}"#,
    );
    assert_eq!(
        given_of(&m),
        json!([{ "item": "Wind Rune Kala", "count": 5 }])
    );
}

#[test]
fn a_cancelled_trade_gives_nothing_and_items_keep_their_old_reading() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1,"raw":"o","item":"Mushroom","npc":"a froglok"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":1,"ts":2,"raw":"[Thu Oct 22 23:28:58 2026] You have cancelled the trade."}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":2,"ts":3,"raw":"o","item":"Bone Chips","npc":"a froglok"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":3,"ts":4,"raw":"t","npc":"a froglok"}"#,
    );
    let row = &m.snapshot()["state"][0];
    assert_eq!(row["items"], json!(["Mushroom", "Bone Chips"]));
    assert_eq!(row["given"], json!([{ "item": "Bone Chips", "count": 1 }]));
}

#[test]
fn a_refusal_hands_back_the_last_offer_and_only_ours() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1000,"raw":"o","item":"Wind Rune","npc":"Lord Ollix Everling"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":1,"ts":2000,"raw":"o","item":"Jenni's Robe","npc":"Lord Ollix Everling"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":2,"ts":3000,"raw":"[x] Lord Ollix Everling says, 'I have no need for this, Bacon. You can have it back.'"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":3,"ts":3000,"raw":"[x] Lord Ollix Everling says, 'I have no need for this, Drywrought. You can have it back.'"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":4,"ts":3000,"raw":"t","npc":"Lord Ollix Everling"}"#,
    );
    assert_eq!(given_of(&m), json!([{ "item": "Wind Rune", "count": 1 }]));
}

/// The owner's log, 2026-09-20: refusal lines print with the trade, however long ago the offers
/// were made, so a refused offer leaves `given` at any age.
#[test]
fn a_slow_trade_refused_whole_gives_nothing() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":0,"raw":"o","item":"A","npc":"Sir Mollin"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":1,"ts":5000,"raw":"o","item":"B","npc":"Sir Mollin"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":2,"ts":15000,"raw":"o","item":"C","npc":"Sir Mollin"}"#,
    );
    for seq in 3..6 {
        let line = format!(
            r#"{{"kind":"unknown","seq":{seq},"ts":20000,"raw":"[x] Sir Mollin says, 'I have no need for this, Drywrought. You can have it back.'"}}"#
        );
        fold(&mut m, &line);
    }
    fold(
        &mut m,
        r#"{"kind":"trade","seq":6,"ts":20000,"raw":"t","npc":"Sir Mollin"}"#,
    );
    assert_eq!(given_of(&m), json!([]));
}

/// The log does not say WHICH offer a refusal handed back, so the row keeps what it took out:
/// Holwin, 2026-09-20, kept the three Fists items and returned the wrong rune offered before them.
#[test]
fn a_refusal_keeps_what_it_took_out_on_the_row() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    for (seq, item) in [
        "Nebulous Sapphire",
        "Brass Knuckles",
        "Wind Rune Izah",
        "Wind Rune Neza",
    ]
    .iter()
    .enumerate()
    {
        let line = format!(
            r#"{{"kind":"offer","seq":{seq},"ts":{},"raw":"o","item":"{item}","npc":"Holwin"}}"#,
            1000 * seq
        );
        fold(&mut m, &line);
    }
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":4,"ts":4000,"raw":"[x] Holwin says, 'I have no need for this, Drywrought. You can have it back.'"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":5,"ts":4000,"raw":"t","npc":"Holwin"}"#,
    );
    let row = &m.snapshot()["state"][0];
    assert_eq!(
        row["back"],
        json!([{ "item": "Wind Rune Neza", "count": 1 }])
    );
    assert_eq!(row["given"].as_array().map(Vec::len), Some(3));
}

/// An archive reads this row back: with no refusal it has exactly the fields it always had.
#[test]
fn a_trade_with_no_refusal_has_no_back_field() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1,"raw":"o","item":"A","npc":"Holwin"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":1,"ts":2,"raw":"t","npc":"Holwin"}"#,
    );
    assert!(m.snapshot()["state"][0].get("back").is_none());
}

#[test]
fn a_cancel_clears_what_a_refusal_took_out() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1000,"raw":"o","item":"A","npc":"Holwin"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":1,"ts":2000,"raw":"[x] Holwin says, 'I have no need for this, Drywrought. You can have it back.'"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":2,"ts":3000,"raw":"[x] You have cancelled the trade."}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":3,"ts":4000,"raw":"o","item":"B","npc":"Holwin"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":4,"ts":5000,"raw":"t","npc":"Holwin"}"#,
    );
    assert!(m.snapshot()["state"][0].get("back").is_none());
}

/// The owner's log: `You must turn in all quest items at once` leaves the offers in the window.
/// Tumpy Irontoe took a Kiola Nut, bounced it, then completed when only the Water Flask was added.
#[test]
fn a_bounce_leaves_the_offers_in_the_trade() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":0,"raw":"o","item":"Kiola Nut","npc":"Tumpy Irontoe"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"unknown","seq":1,"ts":1000,"raw":"[x] You must turn in all quest items at once in order to complete this quest."}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":2,"ts":3000,"raw":"o","item":"Water Flask","npc":"Tumpy Irontoe"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":3,"ts":5000,"raw":"t","npc":"Tumpy Irontoe"}"#,
    );
    assert_eq!(
        given_of(&m),
        json!([{ "item": "Kiola Nut", "count": 1 }, { "item": "Water Flask", "count": 1 }])
    );
}

#[test]
fn an_offer_whose_trade_never_completed_is_not_given_later() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    // The giver bounced the lone rune (`You must turn in all quest items at once ...`): no trade line.
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1000,"raw":"o","item":"Wind Rune","npc":"Kizdean Gix"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":1,"ts":401000,"raw":"o","item":"Wind Rune","npc":"Kizdean Gix"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":2,"ts":402000,"raw":"o","item":"Sphinx Claw","npc":"Kizdean Gix"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":3,"ts":403000,"raw":"t","npc":"Kizdean Gix"}"#,
    );
    let row = &m.snapshot()["state"][0];
    assert_eq!(
        row["given"],
        json!([{ "item": "Wind Rune", "count": 1 }, { "item": "Sphinx Claw", "count": 1 }])
    );
    assert_eq!(
        row["items"],
        json!(["Wind Rune", "Wind Rune", "Sphinx Claw"])
    );
}

#[test]
fn offers_inside_the_trade_window_all_go_over() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1000,"raw":"o","item":"Wind Rune","npc":"Kizdean Gix"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"offer","seq":1,"ts":301000,"raw":"o","item":"Sphinx Claw","npc":"Kizdean Gix"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":2,"ts":302000,"raw":"t","npc":"Kizdean Gix"}"#,
    );
    assert_eq!(
        given_of(&m),
        json!([{ "item": "Wind Rune", "count": 1 }, { "item": "Sphinx Claw", "count": 1 }])
    );
}

fn unknown(m: &mut TurnInsModule, seq: i64, ts: i64, text: &str) {
    let line = json!({ "kind": "unknown", "seq": seq, "ts": ts, "raw": format!("[x] {text}") });
    m.on_event(&Event::from_json(&line.to_string()).expect("object"), false);
}

fn oracle_offer(m: &mut TurnInsModule) {
    fold(
        m,
        r#"{"kind":"offer","seq":0,"ts":49000,"raw":"o","item":"Book of Scale","npc":"Oracle of K`Arnon"}"#,
    );
}

/// The owner's log, 2026-12-03 21:51:49-51: the hand-in's two faction lines are the trade's.
#[test]
fn a_hand_ins_faction_lines_ride_on_its_row() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    oracle_offer(&mut m);
    unknown(
        &mut m,
        1,
        51000,
        "Oracle of K`Arnon says, 'Unbelievable!  The legendary Book of Scale is mine!'",
    );
    unknown(
        &mut m,
        2,
        51000,
        "Your faction standing with Oracle of K`Arnon has been adjusted by 10.",
    );
    unknown(
        &mut m,
        3,
        51000,
        "Your faction standing with Oracle of Marud has been adjusted by -10.",
    );
    unknown(&mut m, 4, 51000, "You gain experience! (1.312%)");
    fold(
        &mut m,
        r#"{"kind":"trade","seq":5,"ts":51000,"raw":"t","npc":"Oracle of K`Arnon"}"#,
    );
    assert_eq!(
        m.snapshot()["state"][0]["factions"],
        json!([
            { "faction": "Oracle of K`Arnon", "up": true, "amount": 10 },
            { "faction": "Oracle of Marud", "up": false, "amount": -10 }
        ])
    );
}

/// Window edges: a line 3 s before the trade line is the trade's, 4 s is not; a line after the
/// trade (a kill 5 s later) finds no open trade; a kill's lines (before its death line) are not.
#[test]
fn faction_lines_outside_the_window_or_a_kills_are_not_the_trades() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    oracle_offer(&mut m);
    unknown(
        &mut m,
        1,
        50000,
        "Your faction standing with Too Early has been adjusted by 5.",
    );
    unknown(
        &mut m,
        2,
        51000,
        "Your faction standing with Just In has been adjusted by 5.",
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":3,"ts":54000,"raw":"t","npc":"Oracle of K`Arnon"}"#,
    );
    unknown(
        &mut m,
        4,
        59000,
        "Your faction standing with Kobolds has been adjusted by -5.",
    );
    fold(
        &mut m,
        r#"{"kind":"death","seq":5,"ts":59000,"raw":"d","name":"a kobold","bySelf":true}"#,
    );
    assert_eq!(
        m.snapshot()["state"][0]["factions"],
        json!([{ "faction": "Just In", "up": true, "amount": 5 }])
    );

    let mut k = TurnInsModule::new(Some("Drywrought"));
    oracle_offer(&mut k);
    unknown(
        &mut k,
        1,
        50000,
        "Your faction standing with Kobolds has been adjusted by -5.",
    );
    fold(
        &mut k,
        r#"{"kind":"death","seq":2,"ts":50000,"raw":"d","name":"a kobold","bySelf":true}"#,
    );
    fold(
        &mut k,
        r#"{"kind":"trade","seq":3,"ts":51000,"raw":"t","npc":"Oracle of K`Arnon"}"#,
    );
    assert!(
        k.snapshot()["state"][0].get("factions").is_none(),
        "a kill inside the open trade is no hand-in hit"
    );
}

/// Palatos Kynarn, 2026-11-21 17:12:25: two rewards in one trade print every line twice.
#[test]
fn a_trade_of_two_sums_its_amounts_and_keeps_a_cap_once() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    fold(
        &mut m,
        r#"{"kind":"offer","seq":0,"ts":1000,"raw":"o","item":"Bottle","npc":"Palatos Kynarn","count":2}"#,
    );
    let mut seq = 1;
    for _ in 0..2 {
        for text in [
            "Your faction standing with Craftkeepers has been adjusted by 5.",
            "Your faction standing with Heretics has been adjusted by -1.",
            "Your faction standing with High Guard of Erudin could not possibly get any better.",
        ] {
            unknown(&mut m, seq, 2000, text);
            seq += 1;
        }
    }
    fold(
        &mut m,
        r#"{"kind":"trade","seq":9,"ts":2000,"raw":"t","npc":"Palatos Kynarn"}"#,
    );
    assert_eq!(
        m.snapshot()["state"][0]["factions"],
        json!([
            { "faction": "Craftkeepers", "up": true, "amount": 10 },
            { "faction": "Heretics", "up": false, "amount": -2 },
            { "faction": "High Guard of Erudin", "up": true }
        ])
    );
}

#[test]
fn a_cancel_drops_the_faction_lines_before_it() {
    let mut m = TurnInsModule::new(Some("Drywrought"));
    oracle_offer(&mut m);
    unknown(
        &mut m,
        1,
        50000,
        "Your faction standing with Oracle of Marud has been adjusted by -10.",
    );
    unknown(&mut m, 2, 50000, "You have cancelled the trade.");
    fold(
        &mut m,
        r#"{"kind":"offer","seq":3,"ts":50500,"raw":"o","item":"Book of Scale","npc":"Oracle of K`Arnon"}"#,
    );
    fold(
        &mut m,
        r#"{"kind":"trade","seq":4,"ts":51000,"raw":"t","npc":"Oracle of K`Arnon"}"#,
    );
    assert!(m.snapshot()["state"][0].get("factions").is_none());
}
