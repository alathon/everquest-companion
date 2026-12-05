//! Real scrubbed Shield of Lava cast and potion windows: a landing proves the buff, not its source.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buff_anchors::CastAnchors;
use fold::modules::buff_landing::{admit_landing, Candidate};
use fold::modules::buffs::{shared_core, BuffsModule, SharedCore};
use fold::modules::buffs_overrides::DurationOverride;
use fold::modules::buffs_shapes::{SELF_CASTER, UNKNOWN_CASTER};
use fold::spell_facts::SpellFacts;
use fold::EqModule;
use std::collections::HashMap;

const CAST: &str = include_str!("../../../../tests/fixtures/shield-lava-cast.log");
const POTION: &str = include_str!("../../../../tests/fixtures/shield-lava-potion.log");

fn setup() -> (BuffsModule, SharedCore) {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let core = shared_core(facts.clone());
    (BuffsModule::new(facts, core.clone()), core)
}

fn feed(module: &mut BuffsModule, log: &str) {
    feed_at(module, log, None);
}

fn feed_at(module: &mut BuffsModule, log: &str, first_ts: Option<i64>) {
    let parser = Parser::new(
        Clock::new(Tz::get("Europe/Copenhagen").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Nullywully".to_string()),
    );
    let mut shift = None;
    for (seq, raw) in log.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            let mut parsed: serde_json::Value = serde_json::from_str(ev.finish()).unwrap();
            if let Some(first) = first_ts {
                let ts = parsed["ts"].as_i64().unwrap();
                let offset = *shift.get_or_insert(first - ts);
                parsed["ts"] = (ts + offset).into();
            }
            module.on_event(&Event::from_json(&parsed.to_string()).unwrap(), false);
        }
    }
}

#[test]
fn real_potion_landing_opens_without_a_loadout_and_does_not_learn_on_fade() {
    let (mut module, core) = setup();
    feed(&mut module, POTION);
    let rows = module.active_buffs();
    let buff = rows
        .iter()
        .find(|r| r.spell == "Shield of Lava")
        .expect("potion buff");
    assert_eq!(buff.caster.as_deref(), Some(UNKNOWN_CASTER));
    assert!(buff.cast_name.is_none());
    assert_eq!(buff.estimated_ms, Some(900_000));
    assert_eq!(buff.n, 0);
    // Synthetic timestamp, real catalog wear-off sentence, to exercise normal cleanup and learning.
    feed(
        &mut module,
        "[Sat Dec 05 00:37:01 2026] The flames die down.",
    );
    assert!(!module
        .active_buffs()
        .iter()
        .any(|r| r.spell == "Shield of Lava"));
    let stats = &core.borrow().stats;
    assert!(stats.stat_for("shield of lava", UNKNOWN_CASTER).is_none());
    assert!(stats.stat_for("shield of lava", SELF_CASTER).is_none());
}

#[test]
fn unknown_refresh_drops_cast_rank_and_uses_manual_duration_when_chosen() {
    let (mut module, core) = setup();
    feed(&mut module, CAST);
    let rows = module.active_buffs();
    let buff = rows.iter().find(|r| r.spell == "Shield of Lava").unwrap();
    assert!(buff.caster.is_none());
    assert_eq!(buff.cast_name.as_deref(), Some("Shield of Lava V"));
    assert_eq!(
        core.borrow().stats.cast_tier("shield of lava", SELF_CASTER),
        5
    );
    let refreshed_ts = buff.started_ts + 30_000;
    feed_at(&mut module, POTION, Some(refreshed_ts));
    let rows = module.active_buffs();
    let buff = rows.iter().find(|r| r.spell == "Shield of Lava").unwrap();
    assert_eq!(buff.started_ts, refreshed_ts);
    assert!(buff.count.is_none(), "a single instance has no count badge");
    assert_eq!(buff.caster.as_deref(), Some(UNKNOWN_CASTER));
    assert!(buff.cast_name.is_none());
    assert_eq!(buff.estimated_ms, Some(900_000));
    assert_eq!(
        core.borrow()
            .stats
            .cast_tier("shield of lava", UNKNOWN_CASTER),
        0
    );
    core.borrow_mut().stats.set_overrides(HashMap::from([(
        "shield of lava".into(),
        DurationOverride::Fixed(123_000),
    )]));
    feed_at(&mut module, POTION, Some(refreshed_ts + 30_000));
    assert_eq!(
        module
            .active_buffs()
            .iter()
            .find(|r| r.spell == "Shield of Lava")
            .unwrap()
            .estimated_ms,
        Some(123_000)
    );
    feed_at(&mut module, CAST, Some(refreshed_ts + 60_000));
    let rows = module.active_buffs();
    let buff = rows.iter().find(|r| r.spell == "Shield of Lava").unwrap();
    assert!(buff.caster.is_none());
    assert_eq!(buff.cast_name.as_deref(), Some("Shield of Lava V"));
    assert!(buff.count.is_none(), "a single instance has no count badge");
}

#[test]
fn unanchored_ambiguous_detrimental_unknown_and_third_party_landings_are_refused() {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let anchors = CastAnchors::new();
    let candidate = |name: &str| Candidate {
        name: name.into(),
        duration_ms: Some(900_000),
        illusion: false,
    };
    for (target, names) in [
        ("Someone", vec!["Shield of Lava"]),
        ("self", vec!["Shield of Lava", "Shield of Fire"]),
        ("self", vec!["Snare"]),
        ("self", vec!["Uncatalogued spell"]),
    ] {
        let cands: Vec<_> = names.into_iter().map(candidate).collect();
        assert!(admit_landing(&cands, target, 1000, &anchors, &facts, &|_| false).is_none());
    }
}
