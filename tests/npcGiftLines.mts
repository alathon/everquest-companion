// The owner's lines behind the NPC-gift pairing (shared/gapNpcGifts.ts), word for word, the character
// renamed `Primitive`. Kept here, not as a `tests/fixtures/*.log`: the shared scrub (src/shared/logScrub.ts)
// drops every quoted line whole, NPC speech too, and a dropped line is never rewritten, so a scrubbed
// fixture would hold none of them. Only NPCs speak below and the `You say` lines are the player's own
// keywords: no other player's words or name. Read by tests/gapNpcGifts.test.mts (the npc-gifts e2e appends
// a visit of the same shape with an invented book).

/** Librarian Kesler, Paineel, 2026-12-04: four topics, four books, no give line; a merchant's offers a minute on. */
export const KESLER_LINES = [
  '[Fri Dec 04 22:58:44 2026] You have entered Paineel.',
  '[Fri Dec 04 23:20:25 2026] Librarian Kesler regards you as an ally -- looks like quite a gamble. (Lvl: 50)',
  "[Fri Dec 04 23:20:26 2026] You say, 'Hail, Librarian Kesler'",
  "[Fri Dec 04 23:20:27 2026] Librarian Kesler says, 'Hello, researcher!  There are many things to be found here.  Our selection grows daily.  Would you [care for any books]?'",
  "[Fri Dec 04 23:20:29 2026] You say, 'care for any books'",
  "[Fri Dec 04 23:20:29 2026] Librarian Kesler says, 'Excellent!  I love to see the young so interested in knowledge.  What subject would you like to research? My most interesting topics today would have to be the Hole, old Paineel, the Underfoot, and the history of Paineel.'",
  "[Fri Dec 04 23:20:36 2026] You say, 'the hole'",
  "[Fri Dec 04 23:20:36 2026] Librarian Kesler says, 'Here you are, Primitive.  The book has old bindings and is worthless to most, but the value of knowledge is priceless.'",
  "[Fri Dec 04 23:20:47 2026] You say, 'old paineel'",
  "[Fri Dec 04 23:20:47 2026] Librarian Kesler says, 'Take this book, Primitive.  It contains the history of the ancient city from which we came.'",
  "[Fri Dec 04 23:20:56 2026] You say, 'the underfoot'",
  "[Fri Dec 04 23:20:56 2026] Librarian Kesler says, 'Excellent choice, Primitive.  The Underfoot is a mysterious place.  I hope you get as much from the book as I did.'",
  "[Fri Dec 04 23:21:02 2026] You say, 'history of paineel'",
  "[Fri Dec 04 23:21:03 2026] Librarian Kesler says, 'Tis an excellent topic, Primitive.  Much can be learned of a civilization if one first understands its history.  I hope you enjoy the book.'",
  "[Fri Dec 04 23:21:43 2026] Dannis Faleet says, 'Hello there, Primitive. How about a nice Fire Emerald?'",
  "[Fri Dec 04 23:21:54 2026] Dannis Faleet told you, 'I'll give you 1 copper for the History of the Hole.'",
  "[Fri Dec 04 23:21:56 2026] Dannis Faleet told you, 'I'll give you 1 copper for the Old Paineel.'",
  "[Fri Dec 04 23:21:56 2026] Dannis Faleet told you, 'I'll give you 1 copper for the History of Paineel.'",
  "[Fri Dec 04 23:21:57 2026] Dannis Faleet told you, 'I'll give you 1 copper for the Underfoot Musings.'"
] as const

/** Metallurgist Mirakzin, Steamfont, 2026-11-17: a hand-over naming the item, which the player tried to hand back. */
export const MIRAKZIN_LINES = [
  '[Tue Nov 17 16:58:58 2026] You have entered The Steamfont Mountains.',
  "[Tue Nov 17 18:36:08 2026] You say, 'Hail, Metallurgist Mirakzin'",
  "[Tue Nov 17 18:36:08 2026] Metallurgist Mirakzin says, 'Quickly!  I need your [help]!'",
  "[Tue Nov 17 18:36:11 2026] You say, 'help'",
  "[Tue Nov 17 18:36:11 2026] Metallurgist Mirakzin says, 'I just received a sample of a new ore mined by the pirates of Broken Skull Rock.  Unfortunately, it is not pure enough to conduct the needed experiments.  I need several Pristine Ore Samples from within the mines.  Are you willing to help me in return for a [favor]?'",
  "[Tue Nov 17 18:36:30 2026] You say, 'favor'",
  "[Tue Nov 17 18:36:31 2026] Metallurgist Mirakzin says, 'Bah!  Don't worry.  You'll be rewarded well.  Take this Sealed Sack and get three samples.  Make sure to combine them.  I wouldn't want the samples to oxidize like the last ones.'",
  '[Tue Nov 17 18:36:45 2026] You offered 1 Sealed Sack to Metallurgist Mirakzin.'
] as const

/** Trantor Everhot, 2026-11-23: he asks for Tumpy Tonics and is handed them: a turn-in, no gift. */
export const TRANTOR_LINES = [
  "[Mon Nov 23 00:26:50 2026] You say, 'Hail, Trantor Everhot'",
  "[Mon Nov 23 00:26:51 2026] Trantor Everhot says, 'Yes, yes! I am a very busy man. I've got blueprints to work on, [dwarven wire] to perfect and formulae to calculate. In between those tasks, I have to find time to head down to Irontoe's and down a few Tumpy Tonics.'",
  "[Mon Nov 23 00:26:53 2026] You say, 'dwarven wire'",
  "[Mon Nov 23 00:26:53 2026] Trantor Everhot says, 'Oh! Interested in my dwarven wire, are you? Many are. I have no problem letting you use a spool, but I have to warn you that I have not perfected the strength of it yet. I will make you a trade. A couple of[Tumpy Tonics] for a spool.'",
  "[Mon Nov 23 00:26:55 2026] You say, 'Tumpy Tonics'",
  "[Mon Nov 23 00:26:55 2026] Trantor Everhot says, 'Aaah! I love Tumpy Tonics. They were created by Tumpy Irontoe. He was once a member of the famed Irontoe Brigade. Since they disbanded and left for parts unknown he decided to stay in Kaladim and open Irontoe's, the finest well in Faydwer.'",
  '[Mon Nov 23 00:27:11 2026] You offered 400 Tumpy Tonic to Trantor Everhot.'
] as const

/** The lines without their stamps, for a live append. */
export const unstamped = (lines: readonly string[]): string[] => lines.map((l) => l.replace(/^\[[^\]]+\] /, ''))
