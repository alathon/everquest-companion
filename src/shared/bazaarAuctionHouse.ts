// bazaarAuctionHouse.ts — the Bazaar tab's one line about the Auction House. Rulers of Kunark
// (`KUNARK_LAUNCH`, 2026-12-08 local midnight) replaces the Bazaar with an Auction House
// (everquestlegends.com/rulers-of-kunark, plans/2026-11-28-kunark/sources.md). The tab reads trade and
// auction chat only (engine bazaar.rs); no Auction House line has been seen yet, so from launch it says
// so instead of looking like a full price picture. The rework waits on the Auction House's log lines
// (owner, Q3 2026-11-28: "we'll need to rework it, it may become obsolete, but we can investigate at
// that time"; Kunark plan item 20). Follows the server's date, never the Expansions boxes: the game's
// Bazaar is gone for everyone on the day. Pure, relative imports.

import { eraNow } from './eraScope'
import { KUNARK_LAUNCH } from './planner/statCaps'

export const AUCTION_HOUSE_NOTE =
  'Since Rulers of Kunark (Dec 8) the Auction House replaces the Bazaar. This tab reads trade chat only: Auction House listings and sales are not read yet.'

/** The line on `now`: none before launch, the note from it. */
export function auctionHouseNoteAt(now: Date): string | null {
  return now.getTime() >= KUNARK_LAUNCH.getTime() ? AUCTION_HOUSE_NOTE : null
}

/** The line today, on the app's clock (`eraNow`; the unit tests stand on `TEST_DAY`), read at render. */
export const auctionHouseNote = (): string | null => auctionHouseNoteAt(eraNow())
