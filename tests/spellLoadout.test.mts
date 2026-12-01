// THE RECOMMENDED BUFF SET (docs/plans/spell-upgrades-and-loadout.md §3.5) — the selection, the
// exactness argument, and the thing a recommender has to say out loud when it drops a buff.
//
// THE CLAIM UNDER TEST, stated so the cases read as one: the answer is the best subset of buffs that
// can all stand at once, it is EXACT while a conflict component is small, and where it is not exact
// it says so rather than presenting a maybe-best set as a best one.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { spellStatGrants } from '../src/shared/spellStats'
import { stackView, type StackSpellView } from '../src/shared/spellStack'
import {
  DEFAULT_STAT_WEIGHTS,
  buffTotals,
  buildLoadout,
  combatSet,
  loadoutCandidates,
  loadoutSides,
  scoreGrants,
  type CombatSource,
  type LoadoutCandidate
} from '../src/shared/spellLoadout'

const L = { worn: 50, cast: 50 }

/** A catalog buff with real, parsed grants - the same reader main uses. */
function buff(name: string, effects: string[], classes: string[] = ['SHM']): UnlockSpell {
  return {
    name,
    at: classes.map((cls) => ({ cls, level: 20 })),
    upgradeCategory: 'buff',
    grants: spellStatGrants(effects, 50),
    grantsLevel: 50
  } as UnlockSpell
}

/** A candidate built by hand, for the selection cases that do not need a corpus. */
function cand(name: string, score: number, effects: string[], view?: StackSpellView): LoadoutCandidate {
  const grants = spellStatGrants(effects, 50)
  return view === undefined ? { name, at: [], grants, score } : { name, at: [], grants, score, view }
}

// =================================================================================================
// THE CANDIDATES
// =================================================================================================

test('only BUFFS are candidates, and only ones the trio can cast', () => {
  const corpus = [
    buff('Mine', ['Increase STR by 20'], ['SHM']),
    buff('Theirs', ['Increase STR by 30'], ['ENC']),
    { ...buff('AHeal', ['Increase STR by 99']), upgradeCategory: 'heal' } as UnlockSpell
  ]
  const out = loadoutCandidates(corpus, ['SHM'], DEFAULT_STAT_WEIGHTS)
  // `Theirs` is a real spell and the Spellbook still lists it; it is not a buff THIS trio can keep
  // up. `AHeal` is beneficial and occupies no slot afterwards, so it is a healing tool rather than
  // a standing buff.
  assert.deepEqual(out.map((c) => c.name), ['Mine'])
})

test('a buff worth nothing under the weights in force is not a recommendation', () => {
  // Still a real spell, still in the Spellbook. This tab is about a SET worth keeping up.
  const corpus = [buff('Cosmetic', ['Increase Player Size by 20'])]
  assert.deepEqual(loadoutCandidates(corpus, ['SHM'], DEFAULT_STAT_WEIGHTS), [])
})

test('candidates arrive score-descending, which the greedy path relies on', () => {
  const corpus = [
    buff('Small', ['Increase STR by 5']),
    buff('Big', ['Increase STR by 50']),
    buff('Mid', ['Increase STR by 20'])
  ]
  const out = loadoutCandidates(corpus, ['SHM'], DEFAULT_STAT_WEIGHTS)
  assert.deepEqual(out.map((c) => c.name), ['Big', 'Mid', 'Small'])
})

test('scoring multiplies each grant by its own weight and sums the products', () => {
  // A percent and a point are never ADDED (spellStats refuses), but each may be weighted and the
  // products summed - a different operation and a legitimate one.
  const grants = spellStatGrants(['Increase STR by 10', 'Increase Attack Speed by 40%'], 50)
  assert.equal(scoreGrants(grants, { STR: 1, HASTE: 3 }), 10 * 1 + 40 * 3)
  // A stat nobody has weighted scores zero.
  assert.equal(scoreGrants(grants, { STR: 1 }), 10)
})

// =================================================================================================
// THE SELECTION
// =================================================================================================

test('buffs that share no stat all survive', () => {
  const set = buildLoadout(
    [
      cand('Str', 20, ['Increase STR by 20']),
      cand('Ac', 40, ['Increase AC by 20']),
      cand('Hp', 30, ['Increase HP by 30'])
    ],
    L
  )
  assert.equal(set.keep.length, 3)
  assert.equal(set.rejected.length, 0)
  assert.equal(set.gems, 3)
  assert.equal(set.score, 90)
  assert.equal(set.provenOptimal, true)
})

test('a family of conflicting buffs keeps exactly its best member', () => {
  const set = buildLoadout(
    [
      cand('Celerity', 141, ['Increase Attack Speed by 47%']),
      cand('Alacrity', 120, ['Increase Attack Speed by 40%']),
      cand('Quickness', 90, ['Increase Attack Speed by 30%'])
    ],
    L
  )
  assert.deepEqual(set.keep.map((c) => c.name), ['Celerity'])
  assert.deepEqual(set.rejected.map((r) => r.name), ['Alacrity', 'Quickness'])
  for (const r of set.rejected) assert.equal(r.beatenBy, 'Celerity')
})

test('THE FORK USER`S CASE: a rejection names what the loser carried and the winner does not', () => {
  // Spirit of Bih`Li grants movement AND ATK; Spirit of Wolf grants movement only. If SoW wins the
  // slot, taking it silently costs the ATK - and saying that is the whole point of the panel.
  const bihli = cand('Spirit of Bih`Li', 40, ['Increase Movement Speed by 55%', 'Increase Attack by 15'])
  const sow = cand('Spirit of Wolf', 50, ['Increase Movement Speed by 55%'])
  const set = buildLoadout([sow, bihli], L)
  assert.deepEqual(set.keep.map((c) => c.name), ['Spirit of Wolf'])
  const loss = set.rejected[0]
  assert.equal(loss.name, 'Spirit of Bih`Li')
  assert.equal(loss.beatenBy, 'Spirit of Wolf')
  assert.deepEqual(loss.loses.map((g) => g.key), ['ATTACK'])
})

test('a CHAIN is solved exactly, and greedy would have got it wrong', () => {
  // A(STR) conflicts with B(STR+AC); B conflicts with C(AC); A and C never meet. Greedy takes B
  // first because it scores highest and ends with 30. The exact answer takes A and C, for 40.
  const a = cand('A', 20, ['Increase STR by 20'])
  const b = cand('B', 30, ['Increase STR by 25', 'Increase AC by 25'])
  const c = cand('C', 20, ['Increase AC by 20'])
  const set = buildLoadout([b, a, c], L)
  assert.deepEqual(set.keep.map((x) => x.name).sort(), ['A', 'C'])
  assert.equal(set.score, 40)
  assert.equal(set.provenOptimal, true)
})

test('the set never silently trims to eight gems - it reports what it wants', () => {
  // A player has eight. Dropping a good buff to fit would be the recommender deciding something
  // nobody asked it to decide, so it states the count and lets him choose.
  const many = Array.from({ length: 11 }, (_, i) => cand(`S${String(i)}`, 10, [`Increase STR by ${String(i + 1)}`]))
  // Each states STR, so they all conflict under the flagged test - one survives.
  const set = buildLoadout(many, L)
  assert.equal(set.gems, set.keep.length)
  assert.equal(set.keep.length, 1)
})

// =================================================================================================
// CERTAINTY - THE THREE TIERS
// =================================================================================================

test('with no client views the verdicts are FLAGGED, never presented as exact', () => {
  const set = buildLoadout([cand('A', 10, ['Increase STR by 10']), cand('B', 20, ['Increase STR by 20'])], L)
  assert.equal(set.certainty, 'flagged')
  for (const r of set.rejected) assert.equal(r.certainty, 'flagged')
})

test('with client views on every candidate the verdicts are EXACT', () => {
  const HASTE = 11
  const view = (base: number): StackSpellView =>
    stackView({
      id: base,
      // Slot 1, not 0: the file numbers its slots from one and `stackView` reads them that
      // way (measured 2026-09-10). A 0 here is out of range and silently carries no effect.
      slots: [{ slot: 1, effect: HASTE, base, limit: 0, calc: 100, max: 0 }],
      durationFormula: 3,
      goodEffect: true,
      targetType: 5
    })
  const set = buildLoadout(
    [cand('Fast', 47, ['Increase Attack Speed by 47%'], view(147)),
     cand('Slow', 30, ['Increase Attack Speed by 30%'], view(130))],
    L
  )
  assert.equal(set.certainty, 'exact')
  assert.deepEqual(set.keep.map((c) => c.name), ['Fast'])
})

test('OVERHASTE survives beside haste under the exact engine - the flagged tier cannot know that', () => {
  const HASTE = 11
  const OVERHASTE = 98
  const mk = (id: number, effect: number, base: number): StackSpellView =>
    stackView({
      id,
      slots: [{ slot: 1, effect, base, limit: 0, calc: 100, max: 0 }],
      durationFormula: 3,
      goodEffect: true,
      targetType: 5
    })
  const set = buildLoadout(
    [cand('Haste', 47, ['Increase Attack Speed by 47%'], mk(1, HASTE, 147)),
     cand('Over', 20, ['Increase Haste v2 by 20%'], mk(2, OVERHASTE, 120))],
    L
  )
  // SPA 98 and SPA 11 are different slots and both stand. `spellStats.ts` keeps them as different
  // keys precisely so the FLAGGED tier does not wrongly report a conflict here either.
  assert.equal(set.keep.length, 2)
  assert.equal(set.rejected.length, 0)
})

// =================================================================================================
// EDGES
// =================================================================================================

test('an empty candidate list is an empty set, not a crash', () => {
  const set = buildLoadout([], L)
  assert.deepEqual(set.keep, [])
  assert.deepEqual(set.rejected, [])
  assert.equal(set.score, 0)
  assert.equal(set.gems, 0)
  assert.equal(set.provenOptimal, true)
})

test('the default weights are provisional but complete enough to rank a real buff', () => {
  // A tripwire on the table rather than an endorsement of its numbers: every stat it names must be
  // a real `SpellStatKey`, and a buff granting AC must outrank one granting the same points of CHA.
  const ac = scoreGrants(spellStatGrants(['Increase AC by 20'], 50), DEFAULT_STAT_WEIGHTS)
  const cha = scoreGrants(spellStatGrants(['Increase CHA by 20'], 50), DEFAULT_STAT_WEIGHTS)
  assert.ok(ac > cha)
})

// =================================================================================================
// THE REGENS (owner reports 2026-09-10 "you're also missing HP Regen" and 2026-09-12 "why does
// this spell branch/code not recommend breeze?")
// =================================================================================================

test('a per-tick line is a grant: HP regen from the hitpoint lines, mana regen from the mana lines', () => {
  // Breeze, as the unlock row carries it: no stat grants at all, one mana line. It used to score
  // zero and vanish before either list - not kept, not left out.
  const breeze = {
    name: 'Breeze',
    at: [{ cls: 'ENC', level: 14 }],
    upgradeCategory: 'buff',
    durationMs: 1_626_000,
    manaLines: ['Increase Mana by 2 per tick']
  } as UnlockSpell
  // Regeneration-shaped: a `hot` that lasts, carrying its hitpoint line.
  const regen = {
    name: 'Regen',
    at: [{ cls: 'ENC', level: 22 }],
    upgradeCategory: 'hot',
    durationMs: 960_000,
    hpLines: ['Increase Hitpoints by 1 per tick']
  } as UnlockSpell
  const out = loadoutCandidates([breeze, regen], ['ENC'], DEFAULT_STAT_WEIGHTS, { level: 50 })
  const b = out.find((c) => c.name === 'Breeze')
  assert.ok(b, 'Breeze is a candidate')
  assert.deepEqual(b.grants.map((g) => [g.key, g.amount]), [['MANA_REGEN', 2]])
  assert.equal(b.score, 2 * (DEFAULT_STAT_WEIGHTS.MANA_REGEN ?? 0))
  const r = out.find((c) => c.name === 'Regen')
  assert.deepEqual(r?.grants.map((g) => [g.key, g.amount]), [['HP_REGEN', 1]])
  // A ramp is read at the caller's level: Clarity's 4 (L29) to 7 (L60) is 7 at the cap, not 4.
  const clarity = { ...breeze, name: 'Clarity', manaLines: ['Increase Mana by 4 per tick (L29) to 7 per tick (L60)'] } as UnlockSpell
  const atCap = loadoutCandidates([clarity], ['ENC'], DEFAULT_STAT_WEIGHTS, { level: 60 })
  assert.equal(atCap[0]?.grants[0]?.amount, 7)
  // Between breakpoints the ramp is rounded to the whole point a tick the game pays.
  const midway = loadoutCandidates([clarity], ['ENC'], DEFAULT_STAT_WEIGHTS, { level: 50 })
  assert.equal(midway[0]?.grants[0]?.amount, 6)
  // …and without the client file the two are FLAGGED as sharing a slot, which is the truth: both
  // state mana regen, and the set keeps the better one.
  const set = buildLoadout(loadoutCandidates([breeze, clarity], ['ENC'], DEFAULT_STAT_WEIGHTS, { level: 60 }), L)
  assert.deepEqual(set.keep.map((c) => c.name), ['Clarity'])
  assert.equal(set.rejected[0]?.name, 'Breeze')
})

// =================================================================================================
// THE COMBAT SET (goal 5). One gem per line is the caller's (spellSetSuggest.ts hands only rows the
// Lines list shows, src/shared/spellRungs.ts): tests/spellSetSuggest.test.mts pins it.
// =================================================================================================

/** A ranked row as `bestSpellsAt` hands it over. */
function ranked(name: string, dps: number, classes: string[] = ['ENC']): CombatSource {
  return {
    name,
    rank: 1,
    metrics: { damage: dps * 10, dps } as CombatSource['metrics'],
    mana: 50,
    gainedAt: 20,
    classes: classes as CombatSource['classes']
  }
}

const NO_TABLE = { shown: [] as CombatSource[] }

test('the combat set spends breadth first, and a spell in two tables is spent once', () => {
  const tables = {
    dd: { shown: [ranked('Chaos Flux', 30), ranked('Shock of Blades', 8), ranked('Rain of Blades', 7)] },
    dot: { shown: [ranked('Suffocate', 12), ranked('Choke', 6)] },
    aoe: { shown: [ranked('Rain of Blades', 7)] },
    heal: NO_TABLE,
    hot: NO_TABLE
  }
  const set = combatSet(tables, 8, ['dd', 'dot', 'aoe'])
  // Round 1: the best of each table; round 2: the seconds; the rain the AOE table spent is skipped.
  assert.deepEqual(set.picks.map((p) => p.name), ['Chaos Flux', 'Suffocate', 'Rain of Blades', 'Shock of Blades', 'Choke'])
  assert.deepEqual(set.tabsUsed, ['dd', 'dot', 'aoe'])
  assert.equal(combatSet(tables, 2, ['dd', 'dot']).picks.length, 2, 'the gem budget holds')
})

test('a loser that contests several kept spells is said to lose to the one it shares the most with', () => {
  // THE OWNER'S SCREEN, 2026-09-26: Augmentation read "loses its slot to Skin Like Diamond, you
  // lose Haste +22%" with Alacrity's haste in the same set. Both contest it under the flagged rule
  // here (one shares AC, one shares haste and AGI); the higher score must not decide the sentence.
  const set = buildLoadout(
    [
      cand('Skin', 300, ['Increase AC by 40', 'Increase HP by 178']),
      cand('Alacrity', 120, ['Increase Attack Speed by 34%', 'Increase AGI by 5']),
      cand('Augmentation', 90, ['Increase Attack Speed by 22%', 'Increase AGI by 19', 'Increase AC by 10'])
    ],
    L
  )
  assert.deepEqual(set.keep.map((c) => c.name), ['Skin', 'Alacrity'])
  assert.equal(set.rejected.length, 1)
  assert.equal(set.rejected[0].beatenBy, 'Alacrity')
  // …and a stat ANY of the spells that beat it grants is not a stat the set gave up.
  assert.deepEqual(set.rejected[0].loses, [])
})

// =================================================================================================
// PET BUFFS, PROCS AND RECOURSES - owner, 2026-11-15, the Shadow Knight buff set
// =================================================================================================

/** A catalog buff whose target is the caster's pet. */
function petBuff(name: string, effects: string[]): UnlockSpell {
  return { ...buff(name, effects, ['SHD']), targetType: 'Pet' } as UnlockSpell
}

test('a PET buff is solved on its own side: beside a player buff of the same stat, out of the totals', () => {
  const spells = [
    petBuff('Strengthen Death', ['Increase Attack Speed by 20%', 'Increase STR by 5']),
    buff('Quickness', ['Increase Attack Speed by 30%'], ['SHD'])
  ]
  const { self, pet } = loadoutSides(loadoutCandidates(spells, ['SHD'], DEFAULT_STAT_WEIGHTS), L)
  assert.deepEqual(self.keep.map((c) => c.name), ['Quickness'])
  assert.deepEqual(pet.keep.map((c) => c.name), ['Strengthen Death'])
  assert.deepEqual([...self.rejected, ...pet.rejected], [])
  assert.deepEqual(buffTotals(self.keep).rows.map((r) => [r.key, r.amount]), [['HASTE', 30]])
})

test('two PET buffs of the same stat still contest each other', () => {
  const spells = [
    petBuff('Strengthen Death', ['Increase Attack Speed by 20%']),
    petBuff('Augment Death', ['Increase Attack Speed by 45%'])
  ]
  const { self, pet } = loadoutSides(loadoutCandidates(spells, ['SHD'], DEFAULT_STAT_WEIGHTS), L)
  assert.deepEqual(self.keep, [])
  assert.deepEqual(pet.keep.map((c) => c.name), ['Augment Death'])
  assert.deepEqual(pet.rejected.map((r) => [r.name, r.beatenBy]), [['Strengthen Death', 'Augment Death']])
})

test('a PROC buff is a candidate, the newer of two wins the tie, and a proc is not totalled', () => {
  const proc = (name: string, level: number): UnlockSpell =>
    ({ name, at: [{ cls: 'SHD', level }], upgradeCategory: 'buff', proc: true, line: 'SK procs' }) as UnlockSpell
  const spells = [proc('Vampiric Embrace', 15), proc('Scream of Death', 37)]
  const cands = loadoutCandidates(spells, ['SHD'], DEFAULT_STAT_WEIGHTS)
  assert.deepEqual(cands.map((c) => c.name), ['Scream of Death', 'Vampiric Embrace'])
  assert.deepEqual(cands[0].grants.map((g) => g.key), ['MELEE_PROC'])
  const set = buildLoadout(cands, L)
  assert.deepEqual(set.keep.map((c) => c.name), ['Scream of Death'])
  assert.deepEqual(set.rejected.map((r) => [r.name, r.beatenBy]), [['Vampiric Embrace', 'Scream of Death']])
  assert.deepEqual(buffTotals(set.keep).rows, [])
})

test('PROC buffs of DIFFERENT lines stack, even where the client rows share the proc effect', () => {
  // Patch notes 2026-06-09 / 06-11: the Paladin, Shadow Knight and Ranger combat innates all stack.
  const procView = (id: number): StackSpellView =>
    stackView({ id, name: String(id), goodEffect: true, slots: [{ slot: 1, effect: 85, base: id, limit: 0, calc: 100, max: 0 }] })
  const proc = (name: string, line: string, id?: number): LoadoutCandidate => ({
    name,
    at: [{ cls: 'SHD', level: 30 }],
    grants: [{ key: 'MELEE_PROC', amount: 1, percent: false, line: 'Add Melee Proc' }],
    score: 30,
    line,
    ...(id === undefined ? {} : { view: procView(id) })
  })
  const exact = buildLoadout([proc('Scream of Death', 'SK procs', 2574), proc('Call of Sky', 'RNG procs', 1461)], L)
  assert.deepEqual(exact.keep.map((c) => c.name).sort(), ['Call of Sky', 'Scream of Death'])
  assert.deepEqual(exact.rejected, [])
  const flagged = buildLoadout([proc('Scream of Death', 'SK procs'), proc('Call of Sky', 'RNG procs')], L)
  assert.deepEqual(flagged.keep.map((c) => c.name).sort(), ['Call of Sky', 'Scream of Death'])
})

test('a debuff with a RECOURSE is a buff on its caster: the recourse grants, at the level asked', () => {
  const siphon = {
    name: 'Siphon Strength',
    at: [{ cls: 'SHD', level: 6 }],
    upgradeCategory: 'debuff',
    durationMs: 360_000,
    grants: spellStatGrants(['Decrease STR by 5 (L1) to 10 (L10)'], 1),
    recourse: {
      name: 'Siphon Strength Recourse',
      grants: spellStatGrants(['Increase STR by 5 (L1) to 10 (L10)'], 1)
    }
  } as UnlockSpell
  const [c] = loadoutCandidates([siphon], ['SHD'], DEFAULT_STAT_WEIGHTS, { level: 44 })
  assert.equal(c.name, 'Siphon Strength')
  assert.deepEqual(c.grants.map((g) => [g.key, g.amount]), [['STR', 10]])
  assert.equal(c.enemy, true)
  assert.equal(c.stackAs, 'Siphon Strength Recourse')
})

test('THE REAL CATALOG: a Shadow Knight`s buff set names the spells he casts, not their recourses', () => {
  const data = buildLevelUnlocks(null)
  assert.equal(data.spells.some((s) => s.name === 'Shroud of Hate Recourse'), false)
  const cands = loadoutCandidates(data.spells, ['SHD'], DEFAULT_STAT_WEIGHTS, { level: 44 })
  const grantsOf = (name: string): unknown =>
    cands.find((c) => c.name === name)?.grants.map((g) => [g.key, g.amount])
  assert.deepEqual(grantsOf('Siphon Strength'), [['STR', 10]])
  assert.deepEqual(grantsOf('Shroud of Hate'), [['ATTACK', 20]])
  assert.deepEqual(grantsOf('Scream of Death'), [['MELEE_PROC', 1]])
  assert.deepEqual(grantsOf('Grim Aura'), [['ATTACK', 10]])
  assert.deepEqual(grantsOf('Shieldskin'), [['ABSORB_DAMAGE', 55]])
  assert.equal(cands.find((c) => c.name === 'Strengthen Death')?.pet, true)
})

test('a buff`s POINT stats are read at its rank; a percent is not', () => {
  const spells = [buff('Dark Temptation', ['Increase ATK by 25', 'Increase Attack Speed by 20%'], ['SHD'])]
  const at = (tier: number): unknown =>
    loadoutCandidates(spells, ['SHD'], DEFAULT_STAT_WEIGHTS, { tierOf: () => tier })[0].grants.map((g) => g.amount)
  assert.deepEqual(at(0), [25, 20])
  assert.deepEqual(at(4), [28, 20])
})
