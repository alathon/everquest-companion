//! A duration the wiki states as a level formula is read at your level, not at its top (a player's
//! report, 2026-12-05: Kilva's Skin of Flame had about a minute left in the game while the Buffs
//! tab said 4m 15s).
//!
//! `tests/fixtures/kilva-skin-level.log` is composed in the game's own words (the client's string
//! table and the wiki page agree on all three sentences, the game's "beings" typo included): a ding
//! to 44, the potion's cast and landing ten seconds later (its cast time), and the wear-off 98 ticks
//! on, which is what the game's table (two ticks a level plus ten) gives a level-44 drinker. The
//! wiki states `1.2 minutes @L1 to 13 minutes @L60`; the app drew the 13 minutes.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buffs::{shared_core, BuffsModule, SharedCore};
use fold::modules::buffs_shapes::{EstimatorSource, SELF_CASTER, UNKNOWN_CASTER};
use fold::modules::buffs_view::ActiveBuff;
use fold::spell_facts::SpellFacts;
use fold::EqModule;

const LOG: &str = include_str!("../../../../tests/fixtures/kilva-skin-level.log");
const KILVA: &str = "kilvas skin of flame";
/// The formula at 44: 98 ticks.
const AT_44: i64 = 588_000;
/// The catalog's own number, the formula's top at 60, which no EQ Legends player reaches.
const TOP: i64 = 780_000;

fn setup() -> (BuffsModule, SharedCore) {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let core = shared_core(facts.clone());
    (BuffsModule::new(facts, core.clone()), core)
}

fn feed(module: &mut BuffsModule, lines: &[&str]) {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            module.on_event(&Event::from_json(ev.finish()).unwrap(), false);
        }
    }
}

fn fixture() -> Vec<&'static str> {
    LOG.lines().collect()
}

fn kilva(module: &BuffsModule) -> Option<ActiveBuff> {
    module
        .active_buffs()
        .into_iter()
        .find(|r| r.spell == "Kilva's Skin of Flame")
}

#[test]
fn the_potion_at_44_counts_down_from_44s_duration() {
    let (mut module, core) = setup();
    let lines = fixture();
    feed(&mut module, &lines[..3]);
    let buff = kilva(&module).expect("the potion's buff");
    assert!(buff.caster.is_none(), "your own cast");
    assert_eq!(buff.estimated_ms, Some(AT_44));
    assert_eq!(buff.duration_source, Some(EstimatorSource::Db));
    // The fade 98 ticks on: the row clears and the cycle it teaches agrees with the floor.
    feed(&mut module, &lines[3..]);
    assert!(kilva(&module).is_none());
    let stats = &core.borrow().stats;
    assert_eq!(stats.estimate_for(KILVA, SELF_CASTER).ms, Some(AT_44));
    assert_eq!(
        stats.stat_for(KILVA, SELF_CASTER).and_then(|s| s.max_ms),
        Some(AT_44)
    );
    assert_eq!(
        stats.db_duration_for(KILVA),
        Some(TOP),
        "the DB still states its top"
    );
}

#[test]
fn with_no_level_stated_the_floor_is_the_formulas_top() {
    let (mut module, _) = setup();
    feed(&mut module, &fixture()[1..3]);
    assert_eq!(kilva(&module).unwrap().estimated_ms, Some(TOP));
}

/// No cast line, so nobody's level is known (an instant click looks the same as a group member's
/// buff): the floor keeps the top (owner, 2026-12-05: "do not guess").
#[test]
fn an_unknown_source_landing_keeps_the_top() {
    let (mut module, _) = setup();
    let lines = fixture();
    feed(&mut module, &[lines[0], lines[2]]);
    let buff = kilva(&module).expect("drawn without a cast line");
    assert_eq!(buff.caster.as_deref(), Some(UNKNOWN_CASTER));
    assert_eq!(buff.estimated_ms, Some(TOP));
}

/// Your `/who` row states the level as well as a ding does, and the newest statement wins.
#[test]
fn your_who_row_states_the_level() {
    let (mut module, _) = setup();
    let lines = fixture();
    feed(
        &mut module,
        &[
            lines[0],
            "[Sat Dec 05 18:00:30 2026] [50 SHM] Primitive (Troll)  ZONE: Oasis of Marr (oasis)  ",
            lines[1],
            lines[2],
        ],
    );
    assert_eq!(
        kilva(&module).unwrap().estimated_ms,
        Some(660_000),
        "110 ticks at 50"
    );
}

/// A ding restates a live row, as a duration choice does, so the card and the table never state
/// two numbers for one line.
#[test]
fn a_ding_restates_a_live_row() {
    let (mut module, _) = setup();
    let mut lines = fixture()[..3].to_vec();
    lines.push("[Sat Dec 05 18:02:00 2026] You have gained a level! Welcome to level 45!");
    feed(&mut module, &lines);
    let buff = kilva(&module).unwrap();
    assert_eq!(buff.estimated_ms, Some(600_000), "100 ticks at 45");
    assert_eq!(buff.overlay_duration_ms, Some(600_000));
}

/// A rebirth wipes the character, so the level it had says nothing until the log states one again.
#[test]
fn a_rebirth_forgets_the_level() {
    let (mut module, _) = setup();
    feed(&mut module, &fixture()[..1]);
    module.on_event(
        &Event::from_json(r#"{"kind":"epoch","seq":10,"ts":1,"raw":"x"}"#).unwrap(),
        false,
    );
    feed(&mut module, &fixture()[1..3]);
    assert_eq!(kilva(&module).unwrap().estimated_ms, Some(TOP));
}

/// Nobody else's level is in the log, so a named or unknown caster keeps the formula's top; a flat
/// wiki duration has no formula to read and, with no client file, is untouched at any level.
#[test]
fn only_your_level_and_a_formula_move_the_floor() {
    let (mut module, core) = setup();
    feed(&mut module, &fixture()[..1]);
    let stats = &core.borrow().stats;
    assert_eq!(stats.floor_for(KILVA, SELF_CASTER), Some(AT_44));
    assert_eq!(stats.floor_for(KILVA, UNKNOWN_CASTER), Some(TOP));
    assert_eq!(stats.floor_for(KILVA, "kamas"), Some(TOP));
    assert_eq!(
        stats.floor_for("shield of lava", SELF_CASTER),
        Some(900_000),
        "the wiki states 15 Min flat"
    );
}
