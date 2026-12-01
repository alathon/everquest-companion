# The 2026-12-01 patch: wiki edits to make

For the owner to work through after the patch. Each item quotes the patch notes, says what to change
on eqlwiki.com, and what to check in game first when the notes give no number. Tick the box when the
page is done. When the list is done, run the delta scrape so the app picks up the edits (see
[2026-12-01-patch-check.md](2026-12-01-patch-check.md), Phase 2).

Links go to the page; add `?action=edit` (or use the page's Edit tab) to edit it.

## Loot and quests

- [ ] **Keeper of Souls (Plane of Sky): new drop, Pegasus Feather Cloak.**
  Notes: "Keeper of Souls in the Plane of Sky now has a chance to drop the Pegasus Feather Cloak."
  - Add the cloak to Keeper of Souls' drops: https://eqlwiki.com/Keeper_of_Souls
  - On the cloak's item page, put Keeper of Souls in `dropsfrom`:
    https://eqlwiki.com/Pegasus_Feather_Cloak
- [ ] **Anlut Heavenfall's quest: no Wizard requirement, no out-of-era zone.**
  Notes: "Anlut Heavenfall's quest no longer tries to send players to an out-of-era zone, and its
  dialogue has been updated to match. The quest also no longer requires Wizard as your primary
  class."
  - Update the requirement, the steps and the dialogue (copy the new dialogue in game):
    https://eqlwiki.com/Anlut_Heavenfall

## Spells and abilities

- [ ] **Spellblade: proc bonus scales with spell cost.**
  Notes: "The bonus now scales with a spell's cost compared to your total mana: A spell that costs
  1/7 of your mana or more gets no bonus. A spell that costs 1/18 of your mana or less gets a +110%
  bonus."
  - The notes do not say how it scales between 1/18 and 1/7. Leave that part as "scales between"
    unless it is measured. https://eqlwiki.com/Spellblade
- [ ] **Drain Touch (Shadow Knight reincarnation ability): now a lifetap.**
  Notes: "Drain Touch, the Shadow Knight reincarnation ability, now correctly works as a lifetap."
  https://eqlwiki.com/Drain_Touch
- [ ] **Iksar Reincarnation AA: AC bonus corrected.**
  Notes: "Corrected the AC bonus granted by the Iksar Reincarnation AA." No number given: read the
  new AC value in game (AA window) before editing.
- [ ] **Healing Touch: target type fixed.**
  Notes: "Fixed the target type for the spell Healing Touch." No type given: read it in the spell
  window in game. https://eqlwiki.com/Healing_Touch
- [ ] **Whirl Till You Hurl: upgraded max level and effects now visible.**
  Notes: "Whirl Till You Hurl now shows its upgraded maximum level and effect details." Copy the
  shown values onto the page. https://eqlwiki.com/Whirl_Till_You_Hurl
- [ ] **Mana Detonation (and other caster knockbacks): pushes the caster away from the target.**
  Notes: "Fixed knockback effects that push the caster, such as Mana Detonation. They now push the
  caster away from the target instead of always in the same direction."
  https://eqlwiki.com/Mana_Detonation
- [ ] **Symphonic Aura invisibility songs: no longer remove cast invisibility.**
  Notes: "Symphonic Aura invisibility songs no longer remove cast invisibility spells." Add to the
  songs' notes if the pages mention the old behaviour. https://eqlwiki.com/Symphonic_Aura
- [ ] **Endurance costs: record BASE costs.**
  Notes: "The spell display and Actions windows now show the actual endurance cost after
  modifiers." When filling discipline pages from screenshots after the patch, the number shown
  includes your modifiers. Write the base cost (from a character with no modifiers, or the spell
  file), not your modified one.

## Zones and mechanics

- [ ] **Plane of Hate Dungeon Crawl: day/night NPCs no longer count.**
  Notes: "NPCs that leave at the change between day and night no longer count, so Dungeon Crawl
  progress no longer suddenly jumps." Update the Dungeon Crawl note on the zone page:
  https://eqlwiki.com/The_Plane_of_Hate
- [ ] **Caster NPC behaviour (general mechanics page, if there is one).**
  Notes: "Caster NPCs no longer cast detrimental spells on players through walls." Rooted casters
  that can't see their target switch to another nearby enemy; casters keep roots and snares for
  targets already in melee range.
- [ ] **Pets (UI and mechanics pages, if they describe the old behaviour).**
  Notes: pet toggles (Hold, Taunt, Spell Hold...) are now saved per summoning spell; Block Spell on a
  pet buff now blocks it for the pet; each pet has its own inventory tab.
- [ ] **Consider colors are now editable** (Options > Interface > Colors), if a UI page lists the
  con colors.

Page titles above are guesses from the names in the notes. If a link lands on an empty page, search
the wiki for the name.
