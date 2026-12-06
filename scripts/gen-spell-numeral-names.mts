/**
 * gen-spell-numeral-names.mts — write `src/shared/spellNumeralNames.json`, the spell names whose own
 * name ends in a numeral (owner, 2026-12-06: "Burnout II is its own spell, and not an upgrade of the
 * Burnout spell with motes").
 *
 * A cast prints an upgraded spell as its name plus the upgrade numeral, so `Burnout III X` is the
 * spell Burnout III at upgrade X and `Yaulp II I` the spell Yaulp II at upgrade I. Reading that needs
 * to know which names carry a numeral of their own; `src/shared/spellKey.ts spellUpgrade` and the
 * engine's `eqlog::names::spell_upgrade` read this one file.
 *
 * Two sources, folded the way the spell key folds (apostrophes dropped, lowercase):
 *   * every `spells.json` name ending in I to X (`Burnout II`, `Rune I`, `Elixir of Speed VI`);
 *   * every spell an activated AA names in its own text (`Cannibalization I, when activated, ...`,
 *     `aaTable.generated.ts`), which the client files as its own spell (`spells_us.txt` id 2749).
 *
 * Run after any change to either source (the wiki delta does): `npx tsx scripts/gen-spell-numeral-names.mts`.
 * `tests/spellNumeralNames.test.mts` fails while the committed file is stale. Output is LF, one name
 * per line, sorted, with a trailing newline.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { spellNumeralNamesFrom } from './spellNumeralNamesSource.mts'

const root = fileURLToPath(new URL('..', import.meta.url))
const spells = JSON.parse(readFileSync(`${root}src/main/data/spells.json`, 'utf8')) as { spells: { name: string }[] }
const { AA_TABLE } = await import('../src/shared/aaTable.generated.ts')
const names = spellNumeralNamesFrom(
  spells.spells.map((s) => s.name),
  AA_TABLE.map((r: { text: string }) => r.text)
)
const body = `{\n  "about": "Spell names whose own name ends in a numeral (folded: apostrophes dropped, lowercase). Written by scripts/gen-spell-numeral-names.mts from spells.json and the AA table; read by src/shared/spellKey.ts and engine/crates/eqlog/src/names.rs.",\n  "names": [\n${names.map((n) => `    ${JSON.stringify(n)}`).join(',\n')}\n  ]\n}\n`
writeFileSync(`${root}src/shared/spellNumeralNames.json`, body)
console.log(`spellNumeralNames.json: ${String(names.length)} names`)
