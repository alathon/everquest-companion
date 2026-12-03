// aaOfficial.ts — what the game says of the AAs over the wiki's AA tables (owner, 2026-11-25: trust
// the game, the log and Daybreak's own patch notes, over the community wiki). A hand-written layer on
// top of shared/aaTable.generated.ts, which stays the wiki cache's mirror (tests/aaTable.test.mts).
// Every reader of the table (the Alt. Advancement tab, its ranks and points, Best in slot's cap)
// reads `AA_ROWS`; Wiki Gaps' AAs tab (shared/gapAas.ts) lists each correction the page still lacks.
//
// Each entry names its source and date. A changed field carries a mark with a one-sentence tooltip.
// The facts were read from everquestlegends.com patch notes, the wiki's copy of them and the game's
// AA window and `/alternateadv list` on 2026-11-25 (docs/community/agent/MEASURED.md); no fetch.
// 2026-11-29: another player's AA window and chat (screenshots) and a player's datamining of the
// client files (`client`; docs/community/plans/2026-11-29-aa-reincarnation/). Owner, 2026-11-29:
// "only the facts": the client files' names, effects and wording, never the post's guesses or comments.

import { AA_TABLE, type AaTableRow } from './aaTable.generated'
import { aaFold } from './aaLogMatch'
import { classAbbrForDisplayName } from './spellLevels'

/** Where a correction comes from. `where` is the patch notes' URL, or the game's window in words. */
export interface AaSource {
  /** `client`: the game's client files (dbstr_us.txt, spells_us.txt) as a player datamined them. */
  by: 'notes' | 'game' | 'client'
  date: string
  where: string
}

export type AaField = 'row' | 'name' | 'ranks' | 'cost' | 'text' | 'hk' | 'timer' | 'removed' | 'header'

export interface AaCorrection {
  /** The wiki row's name; the new row's name for `add`. */
  name: string
  class?: string
  source: AaSource
  /** The mark's tooltip: one sentence naming the source. */
  tip: string
  add?: AaTableRow
  /** A placeholder the game lists: a Wiki Gaps row only, never a row of the tab. */
  gapsOnly?: true
  /** A note for the tab only: a Wiki Gaps row of its own would repeat another (the Special header's). */
  tabOnly?: true
  rename?: string
  /** Raises the rank count; a wiki count above it stays (the wiki caught up). */
  ranks?: number
  /** Cuts the rank count: the game sells no rank past it (Turn Summoned, 2026-12-01). */
  maxRanks?: number
  cost?: string
  /** Words added to the Description, before its `Requirements:` when it has one. */
  append?: string
  /** The Description already says it when it matches (the wiki caught up). */
  onPage?: RegExp
  removed?: true
  /** A second source for a row another entry corrects: evidence only, nothing changed. */
  confirms?: true
  /** Words added to a Special row's hotkey cell (its activated ability). */
  hkNote?: string
  /** The game's reuse timer group, the Description's `Ability Timer(s): <n>`: an id AAs share, not a time. */
  timer?: number
  /** What a `confirms` entry backs: the tab tags that field with this source (aaFactSources). */
  field?: AaField
  /** Not a row: a table header line of the page, what it says and the line it should be. */
  header?: { says: string; should: string; line: string }
}

export interface AaMark {
  field: AaField
  tip: string
  date: string
}

/** A table row with the corrections applied: what changed, and since when it is gone. */
export interface AaRow extends AaTableRow {
  marks?: AaMark[]
  /** The date of the notes that removed it; out of the points and the rank pickers. */
  removed?: string
}

const notes = (date: string, page: string): AaSource => ({ by: 'notes', date, where: `https://www.everquestlegends.com/patch-notes/${page}` })
/** Daybreak's notes as the wiki's Patch Notes page copies them (no everquestlegends.com page seen). */
const wikiCopy = (date: string): AaSource => ({ by: 'notes', date, where: 'https://eqlwiki.com/Patch_Notes' })
const GAME: AaSource = { by: 'game', date: '2026-11-25', where: "the game's AA window and /alternateadv list" }
/** The owner's `/alt list` of 2026-11-29 15:29:39 (docs/community/agent/MEASURED.md). */
const ALT_LIST_1129: AaSource = { by: 'game', date: '2026-11-29', where: "the game's /alternateadv list" }
/** Another player's AA window, Special tab, and chat window (screenshots the owner handed over, 2026-11-29). */
const SHOTS_1129: AaSource = { by: 'game', date: '2026-11-29', where: "another player's AA window and chat (screenshots)" }
/** The client files as datamined for the 2026-11-10 patch (r/EQLegends, "Datamined Details For Reincarnation"). */
const CLIENT_1110: AaSource = { by: 'client', date: '2026-11-10', where: 'the client files (dbstr_us.txt, spells_us.txt), datamined on r/EQLegends' }
/** Malkil, a Magician, reading his own AA window (relayed by the owner, 2026-12-01; requirements/alt-advancement.md). */
const MALKIL_1201: AaSource = { by: 'game', date: '2026-12-01', where: "a Magician's AA window (Malkil, relayed by the owner)" }
/** Malkil's window on his RNG/WIZ/MAG combo (owner, 2026-12-01: "he is showing 3/4 when he's on RNG/WIZ/MAG"). */
const MALKIL_RWM_1201: AaSource = { by: 'game', date: '2026-12-01', where: "a Ranger/Wizard/Magician's AA window (Malkil, relayed by the owner)" }
/** Malkil's window, Class tab, on RNG/WIZ/MAG: Cur/Max of each class AA (plans/2026-11-25-aa-window/malkil-rng-wiz-mag-2026-12-01-class.png). */
const MALKIL_CLASS_TAB: readonly (readonly [string, string, number])[] = [
  ["Companion's Fury", 'Magician', 1],
  ["Conjurer's Efficiency", 'Magician', 5],
  ['Elemental Form', 'Magician', 1],
  ["Hunter's Attack Power", 'Ranger', 26],
  ['Improved Familiar', 'Wizard', 1],
  ['Innate Called Shot', 'Ranger', 1],
  ['Mana Burn', 'Wizard', 1],
  ['Quick Evacuation', 'Wizard', 3],
  ['Strong Root', 'Wizard', 1],
  ['Turn Summoned', 'Magician', 1],
  ['Unbound Companion', 'Magician', 3],
  ['Unbound Destruction', 'Wizard', 3],
  ['Unbound Strikethrough', 'Ranger', 3],
  ['Weapon Mastery of the Scout', 'Ranger', 3]
]

/** Each of those rank counts as a second source: the table already holds every one (checked 2026-12-01). */
const malkilClassTab = (): AaCorrection[] =>
  MALKIL_CLASS_TAB.map(([name, cls, n]) => ({ name, class: cls, source: MALKIL_RWM_1201, field: 'ranks' as const, tip: `A Ranger/Wizard/Magician's AA window shows ${name} at ${String(n)}/${String(n)}.`, confirms: true as const, tabOnly: true as const }))

/**
 * The Timer column of the game's AA window where the wiki's `Ability Timer(s)` differs (2026-12-01).
 * Every other timer either window shows matches the wiki: Gather Party 99, Origin 20, Quick Buff 98,
 * Mass Group Buff 1, Rampage 81, Spell Casting Subtlety 0, Companion's Fury 14, Elemental Form 0,
 * Improved Familiar 8, Purify Body 87, Dragon Force 7, Heroic Leap 9, the reincarnation lines 90.
 */
const WINDOW_TIMERS: readonly (readonly [string, string | undefined, number, AaSource, string])[] = [
  // Malkil's window (plans/2026-11-25-aa-window/malkil-rng-wiz-mag-2026-12-01-{archetype-1,class}.png).
  ['Exodus', undefined, 106, MALKIL_RWM_1201, "A Ranger/Wizard/Magician's"],
  ['Innate Camouflage', undefined, 103, MALKIL_RWM_1201, "A Ranger/Wizard/Magician's"],
  ['Mend Companion', undefined, 104, MALKIL_RWM_1201, "A Ranger/Wizard/Magician's"],
  ['Mana Burn', 'Wizard', 115, MALKIL_RWM_1201, "A Ranger/Wizard/Magician's"],
  ['Strong Root', 'Wizard', 105, MALKIL_RWM_1201, "A Ranger/Wizard/Magician's"],
  // Its Current Rank panel too: "Ability Activation ID: 559 - Refresh Time: 0:05:00 - Ability Timer(s): 112".
  ['Turn Summoned', 'Magician', 112, MALKIL_RWM_1201, "A Ranger/Wizard/Magician's"],
  // The owner's window (plans/2026-11-25-aa-window/aa-window-class.png).
  ['Cannibalization', 'Shaman', 101, GAME, "A Warrior/Monk/Shaman's"],
  ['Area Taunt', 'Warrior', 100, GAME, "A Warrior/Monk/Shaman's"],
  ['War Cry', 'Warrior', 108, GAME, "A Warrior/Monk/Shaman's"]
]

const windowTimers = (): AaCorrection[] =>
  WINDOW_TIMERS.map(([name, cls, timer, source, who]) => ({ name, ...(cls === undefined ? {} : { class: cls }), source, timer, tip: `${who} AA window shows ${name} on ability timer ${String(timer)}, not the wiki's number.` }))

const STRIKE_AS_ONE =
  // The game's own text (#2261); the level is Daybreak's notes'.
  "This passive ability grants the Beastlord a chance on hit to increase their Warder's chance to flurry by 30% for 12 seconds. Requirements: Level 35."

const HK_NOTE = 'Refresh 2:00, shared timer 90; rank 3 keeps its passive.'

/** A Special reincarnation row's name: `Class` or `Race`, then the class or race it names. */
const REINCARNATION = /^(Class|Race) Reincarnation:\s*(.+)$/

/**
 * The race of a Special race row, else null. Either spelling: the game's `Race Reincarnation: <race>`
 * (the wiki's too since 2026-12-03), or `Class Reincarnation: <race>`, as the wiki wrote it until then
 * (a cached or fixture page may still). A `Class Reincarnation:` row naming a class is a class row.
 */
export function aaRaceOf(row: Pick<AaTableRow, 'section' | 'name'>): string | null {
  const m = row.section === 'special' ? REINCARNATION.exec(row.name) : null
  return m !== null && (m[1] === 'Race' || classAbbrForDisplayName(m[2]) === undefined) ? m[2] : null
}

/** The class of a Special class row (`Class Reincarnation: <class>`), else null. */
export function aaClassLineOf(row: Pick<AaTableRow, 'section' | 'name'>): string | null {
  const m = row.section === 'special' ? REINCARNATION.exec(row.name) : null
  return m !== null && m[1] === 'Class' && classAbbrForDisplayName(m[2]) !== undefined ? m[2] : null
}

/** The name the game gives a row: `Race Reincarnation: <race>` for a race row under either spelling, else its own. */
export function aaGameName(row: Pick<AaTableRow, 'section' | 'name'>): string {
  const race = aaRaceOf(row)
  return race === null ? row.name : `Race Reincarnation: ${race}`
}

/** The class reincarnation rows' activated rank 3, as the game's window shows it (Warrior, Monk, Shaman). */
function classHotkeys(table: readonly AaTableRow[]): AaCorrection[] {
  return table.flatMap((row) => {
    if (aaClassLineOf(row) === null) return []
    const tip = "The game's AA window: refresh 2:00, shared timer 90; rank 3 keeps its passive."
    return [{ name: row.name, source: GAME, tip, hkNote: HK_NOTE, onPage: /2:00|shared timer 90/i, tabOnly: true as const }]
  })
}

/**
 * The Special race rows: the game names them `Race Reincarnation: <race>`. The wiki wrote
 * `Class Reincarnation: <race>` until 2026-12-03, when it took the game's name; a row already so
 * named agrees with its rename (the wiki caught up), so it changes nothing and is no Wiki Gaps row.
 */
function raceRenames(table: readonly AaTableRow[]): AaCorrection[] {
  return table.flatMap((row) => {
    if (aaRaceOf(row) === null) return []
    const tip = "The game names this AA Race Reincarnation, not the wiki's Class Reincarnation."
    return [{ name: row.name, source: GAME, tip, rename: aaGameName(row) }]
  })
}

/** The classes' lines: the client files back the hotkey and the passive's words; the window, 3 ranks. */
function classSources(table: readonly AaTableRow[]): AaCorrection[] {
  return table.flatMap((row) => {
    if (aaClassLineOf(row) === null) return []
    const base = { name: row.name, confirms: true as const, tabOnly: true as const }
    return [
      { ...base, source: CLIENT_1110, field: 'hk' as const, tip: 'The client files (datamined) name this hotkey and give its effect.' },
      { ...base, source: CLIENT_1110, field: 'text' as const, tip: "The client files (datamined) give this passive's words; rank values are server side." },
      { ...base, source: SHOTS_1129, field: 'ranks' as const, tip: "Another player's AA window shows all 16 class lines at 3/3, timer 90." }
    ]
  })
}

/** Race lines seen at 3/3 in another player's window (2026-11-29). */
const RACES_AT_3 = new Set(['High Elf', 'Kerran', 'Froglok'])

/** The races' lines: the client files back the passive's words (no hotkey); three seen at 3/3. */
function raceSources(table: readonly AaTableRow[]): AaCorrection[] {
  const races = table.flatMap((row) => {
    const race = aaRaceOf(row)
    return race === null ? [] : [race]
  })
  return races.flatMap((race) => {
    const base = { name: `Race Reincarnation: ${race}`, confirms: true as const, tabOnly: true as const }
    const words: AaCorrection = { ...base, source: CLIENT_1110, field: 'text', tip: "The client files (datamined) give this passive's words; rank values are server side." }
    const seen: AaCorrection = { ...base, source: SHOTS_1129, field: 'ranks', tip: "Another player's AA window shows this race line at 3/3, no timer." }
    return RACES_AT_3.has(race) ? [words, seen] : [words]
  })
}

/** Completionist's activated rank 3 as the game prints it: the window's text, then the chat's "twist". */
const COMPLETIONIST_HK =
  'Improved Ranger Gate: "will instantly return you to your bind point.... with a twist": you hit yourself for 100,000,000 points of unresistable damage and are slain. Refresh 0:02:00, ability timer 90.'

const specialRace = (race: string): AaTableRow => ({ section: 'special', name: `Race Reincarnation: ${race}`, ranks: 3, cost: '', values: ['?', '?', '?'], text: '' })

// prettier-ignore
const ENTRIES: readonly AaCorrection[] = [
  { name: 'Strike As One', class: 'Beastlord', source: GAME, tip: "The game's AA list shows Strike As One at cost 6; the wiki lacks it.", add: { section: 'class', class: 'Beastlord', name: 'Strike As One', ranks: 1, cost: '6', text: STRIKE_AS_ONE } },
  { name: 'Strike As One', class: 'Beastlord', source: notes('2026-08-25', 'eql-update-notes-8-25-2026'), tip: "Daybreak's 2026-08-25 notes added Strike As One at level 35.", confirms: true },
  { name: 'Rampage', source: notes('2026-10-22', 'eql-update-notes-10-22-2026'), tip: "Daybreak's 2026-10-22 notes: rank 2 at level 40 for Warriors and Berserkers.", ranks: 2, append: 'Rank 2: Level 40, Warriors and Berserkers.', onPage: /rank 2/i },
  { name: 'Rampage', source: GAME, tip: "The game's AA window shows Rampage rank 2 costing 4 points.", cost: '5/4' },
  { name: 'Valiant Steed', class: 'Paladin', source: notes('2026-09-01', 'eql-update-notes-9-01-2026'), tip: "Daybreak's 2026-09-01 notes removed this AA and refunded its points.", removed: true },
  { name: 'Abyssal Steed', class: 'Shadow Knight', source: notes('2026-09-01', 'eql-update-notes-9-01-2026'), tip: "Daybreak's 2026-09-01 notes removed this AA and refunded its points.", removed: true },
  { name: 'Unbounded Strikethrough', class: 'Ranger', source: wikiCopy('2026-06-16'), tip: "Daybreak's 2026-06-16 notes name it Unbound Strikethrough; the wiki says Unbounded.", rename: 'Unbound Strikethrough' },
  { name: 'Quick Buff', source: wikiCopy('2026-05-28'), tip: "Daybreak's 2026-05-28 notes: Quick Buff cannot be used in combat.", append: 'It cannot be used in combat.', onPage: /combat/i },
  { name: 'Quick Buff', source: notes('2026-07-14', 'eql-update-notes-7-14-2026'), tip: "Daybreak's 2026-07-14 notes: it turns off any invocation, then restores it.", append: 'It turns off any invocation and restores it after.', onPage: /invocation/i },
  { name: 'Quick Buff', source: notes('2026-07-28', 'eql-update-notes-7-28-2026'), tip: "Daybreak's 2026-07-28 notes: Quick Buff skips lull and pacify spells.", append: 'It does not cast lull or pacify spells.', onPage: /lull|pacify/i },
  { name: 'Quick Buff', source: notes('2026-09-15', 'eql-update-notes-9-15-2026'), tip: "Daybreak's 2026-09-15 notes: the Quick Buff timer resets on death.", append: 'Its timer resets on death.', onPage: /death/i },
  { name: 'Point Blank Fire', source: notes('2026-09-22', 'eql-update-notes-9-22-2026'), tip: "Daybreak's 2026-09-22 notes: Rangers, Rogues, Monks and Berserkers get it automatically.", append: 'Rangers, Rogues, Monks and Berserkers get it automatically.', onPage: /berserker/i },
  { name: 'Point Blank Fire', source: GAME, tip: "The game's AA window lists it in a Monk combo's Archetype tab.", confirms: true },
  // No Pottery Mastery entry: the "rank 4, cost 20" text was a stale list right after buying rank 3; the window shows 3/3.
  ...raceRenames(AA_TABLE),
  ...classHotkeys(AA_TABLE),
  { name: 'Special AAs header', source: GAME, tip: "The game's AA window: the hotkeys share ability timer 90, refresh 2 minutes.", gapsOnly: true, header: { says: 'HK Share CoolDown on 90sec timer', should: 'the hotkeys share ability timer 90; each refreshes in 2 minutes (seen on Warrior, Monk, Shaman)', line: '! Name !! Ranks I !! Rank II !! Rank III !! Description !! HK (shared ability timer 90, refresh 2:00)' } },
  { name: 'Race Reincarnation: Drakkin', source: GAME, tip: 'The game lists Race Reincarnation: Drakkin with three ranks; the wiki lacks it.', add: specialRace('Drakkin') },
  // The wiki has this row (as Class Reincarnation until 2026-12-03); the game's text matches it word for word.
  { name: 'Race Reincarnation: Half Dark Elf', source: ALT_LIST_1129, field: 'text', tip: "The game's /alt list (#26148) gives the wiki's description word for word.", confirms: true },
  { name: 'Race Reincarnation: Race 18', source: GAME, tip: 'The game lists Race 18, a placeholder name, with no description yet.', add: specialRace('Race 18'), gapsOnly: true },
  ...classSources(AA_TABLE),
  ...raceSources(AA_TABLE),
  { name: 'Race Reincarnation: Drakkin', source: CLIENT_1110, field: 'text', tip: 'The client files (datamined) hold no description for Drakkin either.', confirms: true, tabOnly: true },
  // Completionist: the window's rank 3 (another player's) and the chat lines its activation prints.
  { name: 'Reincarnation: Completionist', source: SHOTS_1129, tip: "Another player's window and chat: rank 3's Improved Ranger Gate slays you.", hkNote: COMPLETIONIST_HK, onPage: /Ranger Gate/i },
  { name: 'Reincarnation: Completionist', source: CLIENT_1110, field: 'hk', tip: "The client files (datamined): Improved Ranger Gate's one effect is -100,000,000 HP.", confirms: true, tabOnly: true },
  { name: 'Reincarnation: Completionist', source: GAME, field: 'text', tip: 'Your AA window and /alt list give rank 1 word for word: melee 1%.', confirms: true, tabOnly: true },
  { name: 'Reincarnation: Completionist', source: SHOTS_1129, field: 'ranks', tip: "Another player's AA window shows 3/3, rank 3 at 3% melee damage.", confirms: true, tabOnly: true },
  { name: 'Banestrike', source: GAME, field: 'ranks', tip: 'Your AA window shows Banestrike at 1/4: four ranks, cost 0.', confirms: true, tabOnly: true },
  { name: 'Banestrike', source: SHOTS_1129, field: 'ranks', tip: "Another player's AA window shows Banestrike at 2/4, cost 0.", confirms: true, tabOnly: true },
  // Turn Summoned: one rank. Malkil's window says so, and the wiki's own text puts rank 2 at level 59,
  // past the 50 cap and Kunark's 55; every hit of his in the owner's log (Aug 17 to Oct 15) is rank 1's 400.
  { name: 'Turn Summoned', class: 'Magician', source: MALKIL_1201, tip: "A Magician's AA window shows one rank; the wiki's rank 2 needs level 59.", maxRanks: 1, cost: '3' },
  // Fear Resistance: the row keeps 4; the top depends on the classes (aaBoard.ts CLASS_TOPS). The owner's
  // WAR/MNK window shows 4/4 and the log bought rank 4 at 9; Malkil's RNG/WIZ/MAG window shows 3/3.
  { name: 'Fear Resistance', source: GAME, field: 'ranks', tip: "A Warrior/Monk combo's AA window shows Fear Resistance at 4/4, rank 4 costing 9.", confirms: true, tabOnly: true },
  { name: 'Fear Resistance', source: MALKIL_RWM_1201, field: 'ranks', tip: "A Ranger/Wizard/Magician's AA window shows Fear Resistance at 3/3: the top depends on the classes.", confirms: true, tabOnly: true },
  ...malkilClassTab(),
  ...windowTimers()
]

export const AA_CORRECTIONS: readonly AaCorrection[] = ENTRIES

/** The row a correction is about, matched by name (and class when it names one); a race row under either spelling. */
export function correctionTarget<R extends AaTableRow>(rows: readonly R[], c: AaCorrection): R | undefined {
  return rows.find((r) => aaFold(aaGameName(r)) === aaFold(aaGameName({ section: r.section, name: c.name })) && (c.class === undefined || r.class === c.class))
}

/** The Description with words added before its `Requirements:`, or at its end. */
function withText(text: string, add: string): string {
  const at = text.search(/\s*Requirements:/)
  if (at < 0) return text === '' ? add : `${text} ${add}`
  return `${text.slice(0, at)} ${add}${text.slice(at)}`
}

/** The Description's `Ability Timer(s): <n>`. */
const TIMER = /(Ability Timer\(s\):\s*)(\d+)/i

type FieldChange = (row: AaRow, c: AaCorrection) => Partial<AaRow> | null

/** A rank count raised or cut, a Special row's rank cells padded with `?` or cut to match. */
const ranksTo = (row: AaRow, ranks: number): Partial<AaRow> =>
  row.values === undefined ? { ranks } : { ranks, values: Array.from({ length: ranks }, (_, i) => row.values?.[i] ?? '?') }

/** Each field a correction can change: its new values, or null when the row already holds them. */
const FIELD_CHANGES: readonly (readonly [AaField, FieldChange])[] = [
  ['name', (row, c) => (c.rename !== undefined && row.name !== c.rename ? { name: c.rename } : null)],
  ['ranks', (row, c) => (c.ranks !== undefined && row.ranks < c.ranks ? ranksTo(row, c.ranks) : c.maxRanks !== undefined && row.ranks > c.maxRanks ? ranksTo(row, c.maxRanks) : null)],
  ['cost', (row, c) => (c.cost !== undefined && row.cost !== c.cost ? { cost: c.cost } : null)],
  ['text', (row, c) => (c.append !== undefined && c.onPage?.test(row.text) !== true ? { text: withText(row.text, c.append) } : null)],
  ['timer', (row, c) => {
    const m = c.timer === undefined ? null : TIMER.exec(row.text)
    return m === null || Number(m[2]) === c.timer ? null : { text: row.text.replace(TIMER, `$1${String(c.timer)}`) }
  }],
  ['hk', (row, c) => (c.hkNote !== undefined && c.onPage?.test(row.hk ?? '') !== true ? { hk: row.hk === undefined ? c.hkNote : `${row.hk}. ${c.hkNote}` } : null)]
]

/** Whether the row already says what the correction says (the wiki caught up), so it changes nothing. */
export function correctionAgrees(row: AaTableRow, c: AaCorrection): boolean {
  return FIELD_CHANGES.every(([, change]) => change(row, c) === null) && (c.removed !== true || /\bremoved\b/i.test(row.text))
}

/** The fields a correction changes on this row, with their new values. */
function changes(row: AaRow, c: AaCorrection, removedDate: string): [AaField, Partial<AaRow>][] {
  const out = FIELD_CHANGES.flatMap(([field, change]): [AaField, Partial<AaRow>][] => {
    const v = change(row, c)
    return v === null ? [] : [[field, v]]
  })
  return c.removed === true ? [...out, ['removed', { removed: removedDate }]] : out
}

/** One row with one correction applied, each changed field marked. A row the change already holds stays. */
export function withCorrection(row: AaRow, c: AaCorrection, removedDate = c.source.date): AaRow {
  const done = changes(row, c, removedDate)
  if (done.length === 0) return row
  const marks = [...(row.marks ?? []), ...done.map(([field]) => ({ field, tip: c.tip, date: c.source.date }))]
  return Object.assign({}, row, ...done.map(([, v]) => v), { marks }) as AaRow
}

/** Where a new row goes: before the first row of its table whose name sorts after it, else after its table's last. */
function insertAt(rows: readonly AaRow[], add: AaTableRow): number {
  const same = (r: AaRow): boolean => r.section === add.section && r.class === add.class
  const after = rows.findIndex((r) => same(r) && r.name.localeCompare(add.name) > 0)
  if (after >= 0) return after
  let last = -1
  rows.forEach((r, i) => {
    if (same(r)) last = i
  })
  return last < 0 ? rows.length : last + 1
}

/** The table with every correction applied, for the tab. A removed row stays, marked, out of the points. */
export function applyAaCorrections(table: readonly AaTableRow[] = AA_TABLE, corrections: readonly AaCorrection[] = AA_CORRECTIONS): AaRow[] {
  const rows: AaRow[] = table.map((r) => ({ ...r }))
  for (const c of corrections) {
    if (c.confirms === true || c.gapsOnly === true) continue
    const hit = correctionTarget(rows, c)
    if (c.add !== undefined) {
      if (hit === undefined) rows.splice(insertAt(rows, c.add), 0, { ...c.add, marks: [{ field: 'row', tip: c.tip, date: c.source.date }] })
      continue
    }
    if (hit !== undefined) rows[rows.indexOf(hit)] = withCorrection(hit, c)
  }
  return rows
}

/** The AA table every reader uses: the wiki's, corrected by the game. */
export const AA_ROWS: readonly AaRow[] = applyAaCorrections()

/** The marks on one field of a row. */
export function aaMarks(row: AaRow, field: AaField): AaMark[] {
  return (row.marks ?? []).filter((m) => m.field === field)
}

/** One fact of a row and what states it: the wiki's page, the game, Daybreak's notes or the client files. */
export interface AaFactSource {
  field: AaField
  by: 'wiki' | AaSource['by']
  tip: string
}

const WIKI_TEXT = "The wiki's Alternate Advancement page gives this description and the rank values."
const WIKI_HK = "The wiki's Alternate Advancement page gives this hotkey's name and effect."

/** What backs a row's description, hotkey and ranks: the wiki's cells (a row it has), then each source that confirms one. */
export function aaFactSources(row: AaRow, corrections: readonly AaCorrection[] = AA_CORRECTIONS, table: readonly AaTableRow[] = AA_TABLE): AaFactSource[] {
  const out: AaFactSource[] = []
  const added = (row.marks ?? []).some((m) => m.field === 'row')
  const wiki = table.find((r) => r.section === row.section && r.class === row.class && aaFold(aaGameName(r)) === aaFold(aaGameName(row)))
  if (!added && row.text !== '') out.push({ field: 'text', by: 'wiki', tip: WIKI_TEXT })
  if (wiki?.hk !== undefined) out.push({ field: 'hk', by: 'wiki', tip: WIKI_HK })
  for (const c of corrections) {
    if (c.field === undefined || aaFold(c.name) !== aaFold(row.name) || (c.class !== undefined && c.class !== row.class)) continue
    out.push({ field: c.field, by: c.source.by, tip: c.tip })
  }
  return out
}
