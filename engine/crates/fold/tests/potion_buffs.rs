//! A landing on you that no cast line anchors draws as `Unknown source` (fork PR #23 by alathon):
//! a potion, an instant click, a stranger's buff. The landing proves the buff, not who cast it, so
//! the row states no rank, reads no learned duration and teaches none, and your own cast keeps its
//! duration to itself. On by default; the `unknownSource` switch in `buffTrust.define` turns it
//! off. Real windows: `tests/fixtures/shield-lava-potion.log` (Ro's Breath style, no cast line) and
//! `tests/fixtures/shield-lava-cast.log` (your own Shield of Lava V).
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buff_anchors::CastAnchors;
use fold::modules::buff_landing::{admit_landing, Candidate};
use fold::modules::buffs::{shared_core, BuffsModule, SharedCore};
use fold::modules::buffs_overrides::DurationOverride;
use fold::modules::buffs_shapes::{SELF_CASTER, UNKNOWN_CASTER};
use fold::modules::buffs_view::ActiveBuff;
use fold::spell_facts::SpellFacts;
use fold::{Defines, EqModule};
use serde_json::json;
use std::collections::HashMap;

const CAST: &str = include_str!("../../../../tests/fixtures/shield-lava-cast.log");
const POTION: &str = include_str!("../../../../tests/fixtures/shield-lava-potion.log");
/// Shield of Lava's catalog wear-off sentence, at a time of the test's choosing.
const FADE: &str = "[Sat Dec 05 00:37:01 2026] The flames die down.";
const LAVA: &str = "shield of lava";

fn setup() -> (BuffsModule, SharedCore) {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let core = shared_core(facts.clone());
    (BuffsModule::new(facts, core.clone()), core)
}

/// Parse and fold every line of `log`; with `first_ts`, every stamp shifts by one offset so the
/// first parsed line lands there.
fn feed(module: &mut BuffsModule, log: &str, first_ts: Option<i64>) {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    let mut shift = None;
    for (seq, raw) in log.lines().enumerate() {
        let mut ev = Ev::new();
        if !parser.parse_event(raw, seq as i64, &mut ev) {
            continue;
        }
        let mut parsed: serde_json::Value = serde_json::from_str(ev.finish()).unwrap();
        if let Some(first) = first_ts {
            let ts = parsed["ts"].as_i64().unwrap();
            parsed["ts"] = (ts + *shift.get_or_insert(first - ts)).into();
        }
        module.on_event(&Event::from_json(&parsed.to_string()).unwrap(), false);
    }
}

/// The `buffTrust` payload the app sends, with the switch as given.
fn trust(unknown_source: bool) -> serde_json::Value {
    json!({ "externals": [], "procDebuffs": false, "procSpells": [], "unknownSource": unknown_source })
}

fn lava(module: &BuffsModule) -> Option<ActiveBuff> {
    module
        .active_buffs()
        .into_iter()
        .find(|r| r.spell == "Shield of Lava")
}

#[test]
fn a_potion_landing_draws_as_unknown_source_and_its_fade_teaches_nothing() {
    let (mut module, core) = setup();
    feed(&mut module, POTION, None);
    let buff = lava(&module).expect("the potion's buff");
    assert_eq!(buff.caster.as_deref(), Some(UNKNOWN_CASTER));
    assert!(buff.cast_name.is_none());
    assert_eq!(buff.estimated_ms, Some(900_000), "the catalog's own number");
    assert_eq!(buff.n, 0);
    // Fifteen minutes on, the catalog's wear-off sentence: the row clears and nobody learns.
    feed(&mut module, FADE, None);
    assert!(lava(&module).is_none());
    let stats = &core.borrow().stats;
    assert!(stats.stat_for(LAVA, UNKNOWN_CASTER).is_none());
    assert!(stats.stat_for(LAVA, SELF_CASTER).is_none());
}

#[test]
fn switched_off_the_same_landing_opens_nothing() {
    let (mut module, _) = setup();
    module.define(&trust(false));
    feed(&mut module, POTION, None);
    assert!(lava(&module).is_none(), "{:?}", module.active_buffs());
    // The incoming debuff in the same window stays refused under either setting.
    assert!(module.active_buffs().is_empty());
}

/// The switch decides the NEXT landing, like the rest of `buffTrust`: off, the potion cannot touch
/// your own row (the old rule exactly); on, it refreshes it; off again, the row already drawn runs
/// out as it would have, and only the next landing is refused.
#[test]
fn the_switch_decides_the_next_landing_and_never_rewrites_a_row() {
    let (mut module, _) = setup();
    feed(&mut module, CAST, None);
    let own = lava(&module).expect("your own cast");
    let row = |m: &BuffsModule| lava(m).map(|b| (b.started_ts, b.caster));
    module.define(&trust(false));
    feed(&mut module, POTION, Some(own.started_ts + 30_000));
    assert_eq!(
        row(&module),
        Some((own.started_ts, None)),
        "off: yours, untouched"
    );
    module.define(&trust(true));
    let refreshed = own.started_ts + 60_000;
    feed(&mut module, POTION, Some(refreshed));
    let unknown = Some((refreshed, Some(UNKNOWN_CASTER.to_string())));
    assert_eq!(row(&module), unknown, "on: the potion's");
    module.define(&trust(false));
    assert_eq!(row(&module), unknown, "a row already drawn stays");
    feed(&mut module, POTION, Some(refreshed + 30_000));
    assert_eq!(row(&module), unknown, "the next landing is refused");
}

#[test]
fn an_unknown_refresh_drops_your_rank_and_takes_a_typed_duration() {
    let (mut module, core) = setup();
    feed(&mut module, CAST, None);
    let buff = lava(&module).unwrap();
    assert!(buff.caster.is_none());
    assert_eq!(buff.cast_name.as_deref(), Some("Shield of Lava V"));
    assert_eq!(core.borrow().stats.cast_tier(LAVA, SELF_CASTER), 5);
    let refreshed_ts = buff.started_ts + 30_000;
    feed(&mut module, POTION, Some(refreshed_ts));
    let buff = lava(&module).unwrap();
    assert_eq!(buff.started_ts, refreshed_ts);
    assert!(buff.count.is_none(), "a single instance has no count badge");
    assert_eq!(buff.caster.as_deref(), Some(UNKNOWN_CASTER));
    assert!(buff.cast_name.is_none());
    assert_eq!(
        buff.estimated_ms,
        Some(900_000),
        "not rank V's scaled floor"
    );
    assert_eq!(core.borrow().stats.cast_tier(LAVA, UNKNOWN_CASTER), 0);
    // A typed duration is keyed by spell line for every caster, this one included.
    core.borrow_mut().stats.set_overrides(HashMap::from([(
        LAVA.into(),
        DurationOverride::Fixed(123_000),
    )]));
    feed(&mut module, POTION, Some(refreshed_ts + 30_000));
    assert_eq!(lava(&module).unwrap().estimated_ms, Some(123_000));
    feed(&mut module, CAST, Some(refreshed_ts + 60_000));
    let buff = lava(&module).unwrap();
    assert!(buff.caster.is_none());
    assert_eq!(buff.cast_name.as_deref(), Some("Shield of Lava V"));
    assert!(buff.count.is_none(), "a single instance has no count badge");
}

/// The duration stays its caster's both ways round: an unknown landing over your cast cuts your
/// cycle (its fade is not your duration), and your cast over an unknown row starts a clean one.
#[test]
fn your_learned_duration_is_yours_alone() {
    let (mut module, core) = setup();
    feed(&mut module, CAST, None);
    let cast_ts = lava(&module).unwrap().started_ts;
    feed(&mut module, POTION, Some(cast_ts + 30_000));
    feed(&mut module, FADE, Some(cast_ts + 930_000));
    assert!(lava(&module).is_none());
    assert!(core.borrow().stats.stat_for(LAVA, SELF_CASTER).is_none());

    feed(&mut module, POTION, Some(cast_ts + 2_000_000));
    feed(&mut module, CAST, Some(cast_ts + 2_030_000));
    let own_ts = lava(&module).unwrap().started_ts;
    feed(&mut module, FADE, Some(own_ts + 1_200_000));
    let stats = &core.borrow().stats;
    let own = stats.stat_for(LAVA, SELF_CASTER).expect("your clean cycle");
    assert_eq!((own.n, own.median_ms), (1, Some(1_200_000.0)));
    assert!(stats.stat_for(LAVA, UNKNOWN_CASTER).is_none());
}

/// An allowlisted caster's cast line says whose buff landed (the externals path, JOS-140), so the
/// row is theirs and not `Unknown source`, even for a spell you never cast yourself (that once
/// refused it outright: the recency tiebreak read your own ever-cast map and found nothing).
#[test]
fn an_allowlisted_casters_buff_on_you_is_theirs() {
    let (mut module, _) = setup();
    module.define(&json!({ "externals": ["Dranix"], "procDebuffs": false, "procSpells": [], "unknownSource": true }));
    for line in [
        r#"{"kind":"otherCastBegin","seq":0,"ts":1000,"raw":"c","caster":"Dranix","spell":"Shield of Lava"}"#,
        r#"{"kind":"buffApply","seq":1,"ts":3000,"raw":"a","target":"self","spell":"Shield of Lava","illusion":false,"durationMs":900000,"candidates":[{"name":"Shield of Lava","durationMs":900000,"illusion":false}]}"#,
    ] {
        module.on_event(&Event::from_json(line).unwrap(), false);
    }
    let caster = lava(&module).and_then(|b| b.caster);
    assert_eq!(caster.as_deref(), Some("dranix"));
}

#[test]
fn only_a_lone_beneficial_landing_on_you_is_admitted_and_only_while_switched_on() {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let mut anchors = CastAnchors::new();
    let candidate = |name: &str| Candidate {
        name: name.into(),
        duration_ms: Some(900_000),
        illusion: false,
    };
    let admitted = |anchors: &CastAnchors, target: &str, names: &[&str]| {
        let cands: Vec<_> = names.iter().map(|n| candidate(n)).collect();
        admit_landing(&cands, target, 1000, anchors, &facts, &|_| false).map(|l| l.caster)
    };
    assert_eq!(
        admitted(&anchors, "self", &["Shield of Lava"]),
        Some(UNKNOWN_CASTER.to_string())
    );
    for (target, names) in [
        ("Someone", &["Shield of Lava"][..]),
        ("self", &["Shield of Lava", "Shield of Fire"]),
        ("self", &["Snare"]),
        ("self", &["Uncatalogued spell"]),
    ] {
        assert!(
            admitted(&anchors, target, names).is_none(),
            "{target} {names:?}"
        );
    }
    anchors.set_unknown_source(false);
    assert!(admitted(&anchors, "self", &["Shield of Lava"]).is_none());
}
