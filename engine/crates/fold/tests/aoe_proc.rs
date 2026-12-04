//! Real Nullywully log, Dec 5: cast AoEs followed by a three-target proc and two procs in one second.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::ingest::ingest_event;
use fold::combat::procdetect::{
    add_spell_proc, lane_count, sides_count, ProcSide, SpellProcFold, SpellProcLane,
};
use fold::combat::state::EngineState;
use fold::event::Event;
use fold::jsmap::JsMap;
use std::collections::HashSet;

#[test]
fn lightning_fixture_counts_firings_in_both_scopes_and_keeps_all_damage() {
    let mut st = EngineState::new();
    st.set_player_name("Nullywully");
    let parser = Parser::new(
        Clock::new(Tz::get("Europe/Copenhagen").unwrap()),
        None,
        None,
    );
    for (seq, raw) in include_str!("../../../../tests/fixtures/aoe-proc-lightning.log")
        .lines()
        .enumerate()
    {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            ingest_event(&mut st, &Event::from_json(ev.finish()).unwrap());
        }
    }
    for agg in [&st.zone_agg, &st.current.as_ref().expect("fight").agg] {
        let lane = agg
            .procs
            .spell_procs
            .get("lightning strike")
            .expect("proc lane");
        assert_eq!(
            lane_count(lane),
            3,
            "eight victims across three firings; six cast hits excluded"
        );
        assert_eq!(lane.damage, 2309);
        let skills: Vec<_> = agg
            .out
            .values()
            .flat_map(|source| source.by_skill.values())
            .filter(|skill| skill.canon == "lightning strike")
            .collect();
        assert_eq!(skills.iter().map(|s| s.total).sum::<i64>(), 3719);
        assert_eq!(skills.iter().map(|s| s.hits).sum::<i64>(), 14);
    }
}

fn effects(spell: &str, sides: &[ProcSide]) -> SpellProcLane {
    let mut lanes = JsMap::new();
    let active: HashSet<_> = ["invocation:spellblade".to_string()].into_iter().collect();
    for side in sides {
        for (ts, target) in [
            (1000, "a"),
            (1000, "b"),
            (1000, "c"),
            (1000, "A"),
            (1000, "c"),
            (2000, "b"),
        ] {
            add_spell_proc(
                &mut lanes,
                &SpellProcFold {
                    spell,
                    ts,
                    target,
                    side: *side,
                    amount: Some(10),
                    active: &active,
                    click: false,
                },
            );
        }
    }
    let lane = lanes.values().next().unwrap().clone();
    lane
}

#[test]
fn area_targets_repeat_targets_new_seconds_and_ranks_count_firings() {
    for spell in ["Lightning Strike", "Lightning Strike VII"] {
        let lane = effects(spell, &[ProcSide::Damage]);
        assert_eq!(lane_count(&lane), 3);
        assert_eq!(lane.damage, 60);
        assert_eq!(sides_count(lane.by_state.get("invocation:spellblade")), 3);
    }
}

#[test]
fn single_target_and_unknown_spells_keep_each_effect() {
    for spell in ["Lifetap Strike", "Unknown spell"] {
        let lane = effects(spell, &[ProcSide::Damage, ProcSide::Heal]);
        assert_eq!(lane_count(&lane), 6);
        assert_eq!((lane.damage, lane.heal), (60, 60));
        assert_eq!(sides_count(lane.by_state.get("invocation:spellblade")), 6);
    }
}

#[test]
fn area_sides_remain_independent_and_use_max_not_sum() {
    let lane = effects(
        "Lightning Strike VII",
        &[ProcSide::Damage, ProcSide::Heal, ProcSide::Landing],
    );
    assert_eq!(lane_count(&lane), 3);
    assert_eq!((lane.damage, lane.heal), (60, 60));
    assert_eq!(sides_count(lane.by_state.get("invocation:spellblade")), 3);
}
