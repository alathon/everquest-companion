//! The two log rows a quest's kill step is ticked from (owner, 2026-12-05: "why does my kill not
//! register in the quest for lord?"; then "it should show i looted stuff from the corpse.. only way i
//! can do that is if i was in the group that killed the guy"): the `progression` module's credited
//! kill (your blow, or your bound pet's) and the `loot` module's row naming the corpse.
//!
//! `tests/fixtures/quest-kill-credit.log` is the owner's own lines of that day, through
//! `shared/logScrub.ts` (the corpse's quoted speech dropped; no other player in it): a login, the
//! shaman pet's Master tell that binds it, two zone lines (a summoned pet follows you through them),
//! the pet's killing blows on Lord Grimrot's pet and on Lord Grimrot, and the loot from the corpse.
//! The Quests tab reads both rows (shared/quests/questEvidence.ts `creditedKillsFrom`, `corpsesFrom`).

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::{registered, ClusterDeps, Fold};
use serde_json::Value;

const LOG: &str = include_str!("../../../../tests/fixtures/quest-kill-credit.log");
const TELL: &str = "Garer told you, 'Attacking a druid Master.'";

/// The lines folded through the whole registry, as on the bus.
fn folded<'a>(lines: impl Iterator<Item = &'a str>) -> Fold {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Drywrought".to_string()),
    );
    let mut fold = Fold::new(registered(ClusterDeps::default()), i64::MAX);
    for (seq, raw) in lines.enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            fold.on_primary(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    fold
}

fn state(fold: &Fold, id: &str) -> Value {
    fold.registry.snapshot_of(id).expect("the module")["state"].clone()
}

/// `(name, credit)` of every credited kill, in fold order.
fn credited(progression: &Value) -> Vec<(String, i64)> {
    let names = progression["killNames"].as_array().expect("killNames");
    let at = progression["killName"].as_array().expect("killName");
    let credit = progression["killCredit"].as_array().expect("killCredit");
    at.iter()
        .zip(credit)
        .map(|(i, c)| {
            let name = usize::try_from(i.as_i64().unwrap_or(-1))
                .ok()
                .and_then(|i| names.get(i))
                .and_then(Value::as_str)
                .unwrap_or_default();
            (name.to_string(), c.as_i64().unwrap_or(-1))
        })
        .collect()
}

/// `(item, source)` of every loot row.
fn looted(loot: &Value) -> Vec<(String, String)> {
    loot.as_array()
        .expect("the loot rows")
        .iter()
        .map(|r| {
            let s = |k: &str| r[k].as_str().unwrap_or_default().to_string();
            (s("item"), s("source"))
        })
        .collect()
}

#[test]
fn the_pets_kill_is_credited_to_you_after_its_master_tell_and_the_loot_names_the_corpse() {
    assert!(
        LOG.lines().any(|l| l.ends_with(TELL)),
        "the fixture binds the pet"
    );
    let fold = folded(LOG.lines());
    let progression = state(&fold, "progression");
    assert_eq!(
        credited(&progression),
        vec![
            ("Lord Grimrot pet".to_string(), 1),
            ("Lord Grimrot".to_string(), 1)
        ],
        "both killing blows are the bound pet's, two zone lines after the tell"
    );
    assert_eq!(
        progression["witnessTs"].as_array().map(Vec::len),
        Some(0),
        "nothing else died"
    );
    let rows = looted(&state(&fold, "loot"));
    let grimrot: Vec<_> = rows.iter().filter(|(_, s)| s == "Lord Grimrot").collect();
    assert_eq!(grimrot.len(), 3, "{rows:?}");
    assert!(grimrot
        .iter()
        .any(|(item, _)| item == "Burning Soul of the Pestilent"));
}

#[test]
fn without_the_tell_the_pet_is_not_bound_but_the_corpse_loot_still_names_lord_grimrot() {
    let fold = folded(LOG.lines().filter(|l| !l.ends_with(TELL)));
    let progression = state(&fold, "progression");
    assert!(
        credited(&progression).is_empty(),
        "no guess binds an unclaimed pet (owner ruling 2026-10-09)"
    );
    assert_eq!(progression["witnessTs"].as_array().map(Vec::len), Some(2));
    let rows = looted(&state(&fold, "loot"));
    assert_eq!(
        rows.iter().filter(|(_, s)| s == "Lord Grimrot").count(),
        3,
        "{rows:?}"
    );
}
