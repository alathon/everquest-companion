//! WHETHER A LINE MAY BE A GIVEN CAST'S (2026-12-06, owner: "if the damage meters correctly
//! calculate it why does the buffs tab not? ... we need to keep things DRY").
//!
//! A landing sentence names no caster (`a gnoll is rent by a savage maw.`), so the one thing that
//! ties it to a cast is the catalog: the spells whose message it is. The landing gate
//! (`modules::buff_landing`) has always joined a landing to a cast that way: the parser's catalog
//! candidates for the line (`candidates_of`), matched to a cast anchor under `anchor_key`. The
//! observed-messages miner (`message_overlay`) did not: it filed every line within six seconds of
//! YOUR cast under that cast, so a group-mate's Puma Maw proc beside a Ranger's nuke read as the
//! nuke's landing and was served "contradicts wiki" (requirements/buff-tracking.md has the counts).
//! The damage meters never needed it: a damage line names its caster and spell itself.
//!
//! [`landing_may_be`] is that join, and both sides of the miner read it: its intake over the event's
//! candidates (the gate's own input, read the gate's way), and its served view over the saved
//! buckets and the committed baseline, which kept no event, over [`SpellFacts::message_owners`]: the
//! parser's own landing tables (`eqlog::spelldb::LandingIndex`, matched with the parser's tail test).

use crate::modules::buff_anchors::anchor_key;
#[cfg(doc)]
use crate::spell_facts::SpellFacts;

/// Whether a line whose catalog spells are `catalog` may be a cast of `spell`: the catalog names no
/// spell for it (a message only the log knows, which is what the miner exists to learn), or one of
/// them is `spell` under the landing gate's join key ([`anchor_key`]).
pub fn landing_may_be<S: AsRef<str>>(catalog: &[S], spell: &str) -> bool {
    if catalog.is_empty() {
        return true;
    }
    let want = anchor_key(spell);
    catalog.iter().any(|c| anchor_key(c.as_ref()) == want)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::spell_facts::SpellFacts;

    #[test]
    fn a_line_the_catalog_names_for_another_spell_is_not_your_casts() {
        let facts = SpellFacts::project(&eqlog::spelldb::shared());
        // A group-mate's Puma Maw proc, and a mob's lifetap landing on you.
        let maw = facts.message_owners("a gnoll is rent by a savage maw.", "landing");
        assert_eq!(maw, vec!["puma maw".to_owned()]);
        assert!(!landing_may_be(&maw, "Garrison's Mighty Mana Shock X"));
        assert!(
            landing_may_be(&maw, "Puma Maw III"),
            "any upgrade of the catalog's spell"
        );
        let tap = facts.message_owners("You feel your life force drain away.", "landing");
        assert!(tap.iter().any(|k| k == "lifetap"), "{tap:?}");
        assert!(!landing_may_be(&tap, "Heroic Leap I"));
        // A line the catalog names for no spell may still be yours: the miner learns those.
        let none = facts.message_owners("You feel a tingle.", "landing");
        assert!(none.is_empty());
        assert!(landing_may_be(&none, "Heroic Leap I"));
        // The wears-off role reads the wear-off sentences.
        let off = facts.message_owners("You can no longer levitate.", "wearsOff");
        assert!(off.iter().any(|k| k == "levitate"), "{off:?}");
        assert!(facts
            .message_owners("You can no longer levitate.", "landing")
            .is_empty());
    }
}
