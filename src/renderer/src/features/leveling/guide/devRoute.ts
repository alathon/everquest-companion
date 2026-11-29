// leveling/guide/devRoute.ts — the developer's route, baked in (owner, 2026-11-28: "so someone who
// hasn't played can get an idea").
//
// The JSON's own `about`: "Developer route: final per-level rates from the fork owner's own play,
// Aug-Nov 2026. Levels are base rate (reincarnation penalty and XP events removed).
// levels:[zone, ding level, S|G, levels, active hours]; gold:[zone, level, S|G, active hours, pp
// coin+auto-sold, pp kept loot at best vendor]; motes:[zone, level, Major Potential looted];
// dc:[zone, runs, avg minutes per run]."
//
// Final rates only (owner ruling): nothing about the developer is stored, no character names, no
// log lines, no dates per row. Regenerate the whole file rather than editing rows by hand.

import levelingDevRouteJson from '../../../data/levelingDevRoute.json'
import { parseGuideData, type GuideData } from '@shared/levelingGuide'

export const DEV_ROUTE: GuideData = parseGuideData(levelingDevRouteJson)
