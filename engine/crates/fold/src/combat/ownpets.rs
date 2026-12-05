//! Your live pets by name, for the combat snapshot's `ownPets` (the Pets tab's "Your pets",
//! 2026-12-04). Only a claimed pet is here (a Master tell, `/pet leader`, a pet buff landing, a
//! charm), never a guess (owner, 2026-10-09). From Kunark there can be several.

use crate::combat::world::WorldModel;
use serde_json::{json, Value};

/// The live pets in the order the world model lists them: the label the meter shows, and its kind.
pub fn own_pets(world: &WorldModel) -> Vec<Value> {
    let charmed: Vec<String> = world
        .charmed_instances()
        .into_iter()
        .map(|r| r.instance_id)
        .collect();
    world
        .pet_instances()
        .into_iter()
        .map(|r| {
            let kind = if charmed.contains(&r.instance_id) {
                "charmed"
            } else {
                "summoned"
            };
            json!({ "name": r.label, "kind": kind })
        })
        .collect()
}

/// Put `ownPets` on a snapshot, or nothing when there is no live pet (absent, never empty).
pub fn put_own_pets(out: &mut Value, world: &WorldModel) {
    let pets = own_pets(world);
    if !pets.is_empty() {
        out["ownPets"] = json!(pets);
    }
}

#[cfg(test)]
mod tests {
    use super::{own_pets, put_own_pets};
    use crate::combat::world::WorldModel;
    use serde_json::json;

    #[test]
    fn a_claimed_pet_is_summoned_a_charmed_one_charmed_and_none_is_empty() {
        let mut w = WorldModel::new();
        assert!(own_pets(&w).is_empty());
        let mut out = json!({});
        put_own_pets(&mut out, &w);
        assert!(out.get("ownPets").is_none(), "absent, never empty");
        w.claim("Zenektik", 1_000);
        w.charm("a rock golem", 2_000);
        let mut pets = own_pets(&w);
        pets.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
        assert_eq!(
            pets,
            vec![
                json!({ "name": "Zenektik", "kind": "summoned" }),
                json!({ "name": "a rock golem", "kind": "charmed" })
            ]
        );
    }
}
