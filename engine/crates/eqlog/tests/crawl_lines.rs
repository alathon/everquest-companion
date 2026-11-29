//! The Leveling guide's exact inputs (owner, 2026-11-28): a Dungeon Crawl completion, the
//! reincarnation token's task lines, and the XP event bonus on an experience line. Lines as the
//! owner's log prints them.

use eqlog::event::Ev;
use eqlog::{Clock, Parser};
use serde_json::Value;

fn parsed(text: &str) -> Value {
    let p = Parser::new(
        Clock::new(eqlog::Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Drywrought".to_string()),
    );
    let mut ev = Ev::new();
    assert!(
        p.parse_event(&format!("[Mon Nov 23 22:11:32 2026] {text}"), 0, &mut ev),
        "{text}"
    );
    serde_json::from_str(ev.finish()).unwrap()
}

#[test]
fn a_crawl_completion_is_its_own_event() {
    let v = parsed("You have completed the Dungeon Crawl and earned reward loot!");
    assert_eq!(v["kind"], "crawlDone");
    // The reward experience line of the same second stays unclaimed: one event per completion.
    let v = parsed("You gained reward experience from the Dungeon Crawl!");
    assert_eq!(v["kind"], "unknown");
}

#[test]
fn the_token_task_lines_carry_their_step() {
    let v = parsed("Your task 'Dungeon Crawler's Reincarnation Token' has been updated.");
    assert_eq!(v["kind"], "crawlToken");
    assert_eq!(v["step"], "updated");
    let v = parsed("You have been assigned the task 'Dungeon Crawler's Reincarnation Token'.");
    assert_eq!(v["step"], "assigned");
    let v = parsed(
        "You were unable to receive the task for a new Dungeon Crawlers Reincarnation Token because you already have a token.",
    );
    assert_eq!(v["step"], "held");
    // The fifth crawl's token is an item received, as before.
    let v = parsed("You have been given: Dungeon Crawlers Reincarnation Token");
    assert_eq!(v["kind"], "itemReceived");
}

#[test]
fn an_xp_event_line_says_bonus_and_a_plain_line_does_not() {
    let v = parsed("You gain experience (with a bonus)! (2.345%)");
    assert_eq!(v["kind"], "expGain");
    assert_eq!(v["bonus"], true);
    assert_eq!(v["pct"], 2.345);
    assert_eq!(v["party"], false);
    let v = parsed("You gain party experience (with a bonus)!");
    assert_eq!(v["bonus"], true);
    assert_eq!(v["party"], true);
    let v = parsed("You gain experience! (2.345%)");
    assert!(v.get("bonus").is_none(), "{v}");
}
