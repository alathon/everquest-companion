# class-detection: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing how the app
works out the character's classes (the loadout, engine `combo` module: `/who` rows, casts,
stances, skill-ups); nothing listed here is removed or narrowed without the owner's word
(RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner ("see if you can use this [Malkil's logs] along with my stats to help us ... in all aspects of the app") | The classes the app shows for a character match the game's: a cast that any loadout can make says nothing about the loadout in force. Measured on Malkil's log (Ranger/Wizard/Magician): seven Ring of Lavastorm casts, each right after "You must be in a resting state to use the Port Ring.", opened a Wizard/Magician/Druid loadout an hour after his /who said Ranger/Wizard/Magician; on the owner's log, port casts made 4 loadout stretches over-determined and split them at each /who. | built 2026-12-05 (branch `malkil-audit-messages-1205`): a zone port (one effect, `Teleport group to ... in <zone>`: the Druid rings and circles, the Wizard gates and portals, Alter Plane) is no class evidence, since EQ Legends casts ports from the Rituals tab on every loadout (owner 2026-12-04, K1). Test: `combo/evidence.rs` `a_zone_port_the_port_ring_casts_is_no_class_evidence`. Re-run on both logs: Malkil's last stretch reads Ranger/Wizard/Magician from his /who; the owner's 24 stretches become 20, none with a guessed slot added. |
| 2026-12-05 | same audit, left open | Utility spells from the Rituals tab (illusions, invisibility, levitation) are cast on every loadout too: on Malkil's log one stretch between /who rows (level 5-26) read Magician/Enchanter from Illusion: Dark Elf and Invisibility Versus Undead once the gates stopped counting, where the /who rows either side say Wizard/Magician. | open: waits on the owner (which spells the Rituals tab carries) |
