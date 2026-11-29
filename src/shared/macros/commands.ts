// macros/commands.ts — the Macros tab's command reference (fork #12): the commands players put in
// macros, how each is written, and the rules a macro follows. Pure data and search, no network.
//
// Every row says where its form comes from:
// - 'game': the game's own text files name the command and its form (eqstr_us.txt, the Help pages;
//   read on the owner's install, 2026-11-28). Not a promise the command does more than it says.
// - 'guide': public guides for the older EverQuest (plans/2026-11-20-macro-editor.md, "What public
//   guides say"). Not checked in EQL.
// The game lists every command it knows with `/help normal` (eqstr_us.txt 13125), so the reference
// says so rather than claiming to be complete.

import { LINES, LINE_MAX, NAME_MAX, PAGES, BUTTONS_PER_PAGE, FIRST_EDITABLE_PAGE } from './limits'

export type CommandSource = 'game' | 'guide'

export const COMMAND_GROUPS = ['target', 'combat', 'spells', 'abilities', 'pet', 'chat', 'group', 'travel', 'items', 'other'] as const
export type CommandGroup = (typeof COMMAND_GROUPS)[number]

export const GROUP_LABEL: Record<CommandGroup, string> = {
  target: 'Targeting',
  combat: 'Combat',
  spells: 'Spells',
  abilities: 'Skills and AAs',
  pet: 'Pet',
  chat: 'Chat',
  group: 'Group and raid',
  travel: 'Moving and maps',
  items: 'Items and loot',
  other: 'Other'
}

export interface MacroCommand {
  /** The command as typed, lower case, with its leading slash. */
  command: string
  /** How it is written: `<name>` must be filled, `[x]` may be left out, `a|b` is one or the other. */
  syntax: string
  /** What it does, in one sentence. */
  does: string
  group: CommandGroup
  /** A line as it would sit in a macro. */
  example?: string
  /** What goes into a command line when the row is picked: the command and a trailing space. */
  insert: string
  source: CommandSource
}

// prettier-ignore
const RAW_COMMANDS: readonly (Omit<MacroCommand, 'insert'> & { insert?: string })[] = [
  // Targeting
  { group: 'target', source: 'game', command: '/target', syntax: '/target <name>  or  /target group <number>', does: 'Targets someone by name, or a group member by number.', example: '/target group 2' },
  { group: 'target', source: 'game', command: '/assist', syntax: '/assist [name]', does: 'Targets what the named player (or your target) is targeting. The game also has an "attack on assist" setting.', example: '/assist Malkil' },
  { group: 'target', source: 'game', command: '/rtarget', syntax: '/rtarget', does: 'Targets the last one who attacked or healed you (named in the game\'s option list; what it picks is from guides).' },
  { group: 'target', source: 'game', command: '/con', syntax: '/con', does: 'Considers your target: its level against yours and how it feels about you.' },
  // Combat
  { group: 'combat', source: 'guide', command: '/attack', syntax: '/attack [on|off]', does: 'Turns melee auto attack on or off; with nothing after it, toggles.', example: '/attack on' },
  { group: 'combat', source: 'game', command: '/autofire', syntax: '/autofire', does: 'Turns ranged auto fire on or off.' },
  { group: 'combat', source: 'guide', command: '/disc', syntax: '/disc <discipline name>', does: 'Uses a combat discipline by name.' },
  { group: 'combat', source: 'guide', command: '/stopcast', syntax: '/stopcast', does: 'Stops the spell you are casting.' },
  // Spells
  { group: 'spells', source: 'game', command: '/cast', syntax: '/cast <gem number>  or  /cast <spell name>', does: 'Casts the spell in that gem, or a memorized spell by name. A macro does not wait for the cast to end.', example: '/cast 1' },
  { group: 'spells', source: 'game', command: '/memspellslot', syntax: '/memspellslot <gem> <spell id | name>', does: 'Memorizes a spell into a gem. "Find a spell" in the editor puts the id in.', example: '/memspellslot 1, 201' },
  { group: 'spells', source: 'game', command: '/memspellset', syntax: '/memspellset <index | partial name>', does: 'Loads a saved spell set.' },
  { group: 'spells', source: 'guide', command: '/melody', syntax: '/melody <gem> [gem ...]', does: 'Bards: sings the songs in these gems one after another.' },
  { group: 'spells', source: 'guide', command: '/stopsong', syntax: '/stopsong', does: 'Bards: stops the song.' },
  // Skills and AAs
  { group: 'abilities', source: 'game', command: '/alt act', syntax: '/alt act <Ability Activation ID | name>', does: 'Uses an activated AA by its id or its name. The game\'s AA window does not show the id; "Find an AA" in the editor puts it in.', example: '/alt act 47' },
  { group: 'abilities', source: 'game', command: '/doability', syntax: '/doability <skill name>', does: 'Uses a skill; the first one whose name starts with what you type. Guides also show a number for the Actions window\'s ability buttons.', example: '/doability Kick' },
  { group: 'abilities', source: 'game', command: '/autoskill', syntax: '/autoskill <skill name> <on|off>', does: 'Uses a combat skill by itself whenever it is ready.', example: '/autoskill Kick on' },
  // Pet
  { group: 'pet', source: 'game', command: '/pet', syntax: '/pet <command>', does: 'Gives your pet an order: attack, back off, follow me, guard here, sit down, health, taunt, hold, get lost (common orders from guides; the game names /pet inventory).', example: '/pet attack', insert: '/pet ' },
  { group: 'pet', source: 'guide', command: '/pet attack', syntax: '/pet attack', does: 'Sends your pet at your target.', example: '/pet attack' },
  { group: 'pet', source: 'guide', command: '/pet back off', syntax: '/pet back off', does: 'Calls your pet off its target.', example: '/pet back off' },
  // Chat
  { group: 'chat', source: 'guide', command: '/say', syntax: '/say <text>', does: 'Says it to everyone near you.', example: '/say Hail, %t' },
  { group: 'chat', source: 'game', command: '/tell', syntax: '/tell <name> <text>', does: 'Sends a private message.', example: '/tell Malkil inc' },
  { group: 'chat', source: 'game', command: '/gsay', syntax: '/gsay <text>', does: 'Says it to your group. Guides use /g as the short form.', example: '/gsay Incoming %t' },
  { group: 'chat', source: 'guide', command: '/rsay', syntax: '/rsay <text>', does: 'Says it to your raid.' },
  { group: 'chat', source: 'game', command: '/gu', syntax: '/gu <text>', does: 'Says it to your guild.' },
  { group: 'chat', source: 'game', command: '/ooc', syntax: '/ooc <text>', does: 'Out of character chat to the zone.' },
  { group: 'chat', source: 'game', command: '/shout', syntax: '/shout <text>', does: 'Shouts to the whole zone.' },
  { group: 'chat', source: 'game', command: '/auction', syntax: '/auction <text>', does: 'The zone\'s trade channel.' },
  { group: 'chat', source: 'game', command: '/emote', syntax: '/emote <text>', does: 'Shows your name and the text as an action.', example: '/emote bows deeply' },
  { group: 'chat', source: 'game', command: '/chat', syntax: '/chat <text>', does: 'Sends to your chat channels.' },
  { group: 'chat', source: 'game', command: '/channel', syntax: '/channel <channel>', does: 'Sets where your plain text goes (for example /channel tell Fippy, /channel chat mychannel).' },
  { group: 'chat', source: 'game', command: '/language', syntax: '/language <number>', does: 'Speaks a language you know. /language help lists them.' },
  { group: 'chat', source: 'game', command: '/random', syntax: '/random [low] [high]', does: 'Rolls dice that everyone near you sees.' },
  { group: 'chat', source: 'game', command: '/hail', syntax: '/hail', does: 'Hails your target, the usual way to start talking to an NPC.' },
  // Group and raid
  { group: 'group', source: 'game', command: '/invite', syntax: '/invite [name]', does: 'Invites your target, or the named player, to your group.' },
  { group: 'group', source: 'game', command: '/raidinvite', syntax: '/raidinvite <name>', does: 'Invites a player to your raid.' },
  { group: 'group', source: 'guide', command: '/follow', syntax: '/follow', does: 'Follows your target.' },
  { group: 'group', source: 'guide', command: '/makeleader', syntax: '/makeleader <name>', does: 'Hands group leadership to someone.' },
  { group: 'group', source: 'guide', command: '/disband', syntax: '/disband', does: 'Leaves your group.' },
  { group: 'group', source: 'game', command: '/split', syntax: '/split <platinum> <gold> <silver> <copper>', does: 'Shares coin with your group.', example: '/split 0 1 5 24' },
  { group: 'group', source: 'game', command: '/lfg', syntax: '/lfg <on|off>', does: 'Marks you as looking for a group.' },
  // Moving and maps
  { group: 'travel', source: 'game', command: '/waypoint', syntax: '/waypoint x, y[, z]', does: 'Draws a path to a spot in your zone and marks it on the map. The Maps tab copies one.', example: '/waypoint 100, -250, 4' },
  { group: 'travel', source: 'guide', command: '/loc', syntax: '/loc', does: 'Prints where you are, as y, x, z.' },
  { group: 'travel', source: 'guide', command: '/sit', syntax: '/sit [on|off]', does: 'Sits down or stands up.' },
  { group: 'travel', source: 'game', command: '/stand', syntax: '/stand', does: 'Stands up.' },
  { group: 'travel', source: 'game', command: '/map', syntax: '/map <command>', does: 'Opens or changes the map window.' },
  { group: 'travel', source: 'game', command: '/findpc', syntax: '/findpc <name>', does: 'Looks for a player.' },
  { group: 'travel', source: 'guide', command: '/camp', syntax: '/camp', does: 'Sits and logs out after the camp timer.' },
  // Items and loot
  { group: 'items', source: 'game', command: '/bandolier', syntax: '/bandolier <add|delete|activate> <set name>', does: 'Swaps your weapons to a saved bandolier set.', example: '/bandolier activate Shield' },
  { group: 'items', source: 'guide', command: '/useitem', syntax: '/useitem <slot> [slot in bag]', does: 'Clicks an item in an inventory slot.' },
  { group: 'items', source: 'guide', command: '/autoinventory', syntax: '/autoinventory', does: 'Puts the item on your cursor into your bags. Used in forage macros.', example: '/autoinventory' },
  { group: 'items', source: 'game', command: '/advloot', syntax: '/advloot', does: 'Opens the advanced loot window.' },
  { group: 'items', source: 'game', command: '/corpse', syntax: '/corpse', does: 'Pulls your targeted corpse to you.' },
  // Other
  { group: 'other', source: 'guide', command: '/pause', syntax: '/pause <tenths>, /command', does: 'Runs the command, then waits. 10 is about one second; the game stops near 70 seconds.', example: '/pause 30, /cast 1', insert: '/pause 10, ' },
  { group: 'other', source: 'game', command: '/hotbutton', syntax: '/hotbutton [name] <colour> [text]', does: 'Makes a hotbutton on your cursor from the text (up to 255 characters).' },
  { group: 'other', source: 'game', command: '/who', syntax: '/who [name | class | level ...]', does: 'Lists players in the zone.' },
  { group: 'other', source: 'game', command: '/time', syntax: '/time', does: 'Prints the game time.' },
  { group: 'other', source: 'game', command: '/outputfile', syntax: '/outputfile <inventory | spellbook | faction | ...> [file name]', does: 'Writes a list to a text file in the game folder.' },
  { group: 'other', source: 'game', command: '/help', syntax: '/help <normal | emote | guild>', does: 'Lists the game\'s own commands. /help normal is the full list.', example: '/help normal' },
]

export const MACRO_COMMANDS: readonly MacroCommand[] = RAW_COMMANDS.map((c) => ({ ...c, insert: c.insert ?? `${c.command} ` }))

/** The commands whose group, name, form, words or example hold every typed word, in list order. */
export function findCommands(commands: readonly MacroCommand[], query: string, group: CommandGroup | null = null): MacroCommand[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== '')
  return commands.filter((c) => {
    if (group !== null && c.group !== group) return false
    const hay = `${c.command}\n${c.syntax}\n${c.does}\n${c.example ?? ''}\n${GROUP_LABEL[c.group]}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/**
 * A picked command put into a line: an empty line takes the command, any other line takes it at
 * the caret (over a selection). `/pause` goes in front of whatever the line already says, because
 * that is the only place the game reads it.
 */
export function insertCommand(line: string, at: { start: number; end: number }, command: MacroCommand): { line: string; cursor: number } {
  const text = command.insert
  if (line.trim() === '') return { line: text, cursor: text.length }
  if (command.command === '/pause' && !/^\s*\/pause(?![a-z])/i.test(line)) {
    const done = `${text}${line.trimStart()}`
    return { line: done, cursor: text.length }
  }
  const start = Math.min(at.start, line.length)
  const end = Math.max(start, Math.min(at.end, line.length))
  return { line: `${line.slice(0, start)}${text}${line.slice(end)}`, cursor: start + text.length }
}

/** One rule a macro follows, with where it comes from ('measured': seen on the owner's install). */
export interface MacroRule {
  text: string
  example?: string
  source: CommandSource | 'measured'
}

export const MACRO_RULES: readonly MacroRule[] = [
  { text: `A macro has a name of up to ${String(NAME_MAX)} characters and up to ${String(LINES)} lines.`, source: 'measured' },
  { text: `Each line holds one command of up to ${String(LINE_MAX)} characters, starting with a slash.`, source: 'measured' },
  { text: `There are ${String(PAGES)} pages of ${String(BUTTONS_PER_PAGE)} buttons. Page 1 is the game's own; ${String((PAGES - FIRST_EDITABLE_PAGE + 1) * BUTTONS_PER_PAGE)} buttons are yours.`, source: 'measured' },
  { text: 'The lines run top to bottom, one right after another, unless a pause holds them.', source: 'guide' },
  { text: '/pause N, /command runs the command first, then waits N tenths of a second (10 is about a second). The pause stops near 70 seconds.', example: '/pause 30, /cast 1', source: 'guide' },
  { text: 'A macro does not wait for a spell to finish. Pause for the cast time before the next cast.', example: '/pause 35, /cast 1', source: 'guide' },
  { text: '%t in a line becomes your target\'s name when the line runs.', example: '/gsay Pulling %t, get ready', source: 'guide' },
  { text: '/alt act takes an AA\'s Activation ID or its name. The id is shorter; the game\'s AA window does not show it, so the app lists it.', example: '/alt act 47', source: 'measured' },
  { text: '/memspellslot takes a spell id or its name; /cast takes a gem number or a spell name.', example: '/memspellslot 1, 201', source: 'game' },
  { text: 'A hotbar button remembers a macro\'s slot (page and button), not its name: move a macro and the hotbar fires what lands in the old slot.', source: 'measured' },
  { text: 'Type /help normal in game for every command the game knows.', source: 'game' }
]

export const SOURCE_TEXT: Record<MacroRule['source'], string> = {
  game: 'In the game\'s own text',
  measured: 'Checked in game',
  guide: 'From guides for the older EverQuest, not checked in EQL'
}
