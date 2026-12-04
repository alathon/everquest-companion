# Review of the 0.1.63 release (2026-12-03)

Read-only review of `community-0.1.62..community-0.1.63` (code only), owner's ask "do a review for
changes issues bugs". Two finders: Quests area, everything else. Fixes merged the same day.

## Fixed

- Collections: picking the same search hit again did not scroll (same memoised object; fresh object per pick).
- Spell sets: the Permanent chip read the page only while the Buffs / Permanent split read the client
  formula first; a buff the spell file makes permanent (Illusion: Dark Elf, formula 50, page 36 min)
  could be shown nowhere. `hasPermanentBuffs` takes the query's `views`.
- Quests: a faction gate's state used an exact join key while marks and Ready used aliases + squash
  (`Temple Of Sol Ro` vs `Temple of Solusek Ro`); `standingOf` now calls `standingFor`. Plan
  conflicts compare by `factionSquash`.
- Quests: `<A>|q:<B>` ticks lost when B is planned (root merged inline) and listed as Old steps;
  merged roots carry `alsoTicks`.
- Quests: ingredient ticks under a folded recipe listed as Old steps; graph carries `recipeTicks`.
- Quest item warning: names holding '#' (Bunker Cell #1) cut by `split('#')`; rows carry `node`.
- Quests overlay Ready: lack label used one edge's count ("Bone Chips 1 / 1"); now the item's own have / need.
- Quests list: "N more arrive with Kunark" ignored Zone I'm in.
- Quests: a cross-tab link pushed the session's last quest onto the trail, so Back went there; `navArrive`.
- The Collections Layout preview's duplicate-key risk went with the preview (removed on the owner's word).

## Left, with the reason

- Spell set overlay and Fill no longer show permanent buffs under Buffs: intentional (fork #15 split).
- Kunark multi-pet switch keys on the log's local date (local midnight Dec 8, not server launch): on
  the launch-day check list (plans/2026-11-28-kunark-readiness.md).
- Quest item watcher may re-warn a loot row under 2 minutes old after a remount (restart, plan 0 to
  1, character re-attach): plausible, not reproduced.
- Quest overlay `collapsed` / `revealed` are per overlay, pruned against the current character's plan:
  a character switch can drop the other character's folds. Low impact.
- Main window builds quest evidence and the plan graph three times (tab, overlay publisher, item
  watcher); hand-ins filtered per hand node. Performance, plausible.

## Not read

Quest layout and graph chart files, the quest codecs and templates, most quest side panels, the
quest-pack scripts; `CollectionCase.tsx`, `navSx.ts`, `NavRailToggle.tsx`, the engine
`pets_several*.rs` tests (cargo not run).
