// factions/FactionReceipt.tsx — one quest's WHOLE faction receipt, under its line in the work
// panel: every faction the page says the turn-in moves, signed and coloured (owner ask,
// 2026-10-12: "see the total faction hit, +2 -1 etc"). Split out of FactionWorkPanel.tsx at the
// measured file ceiling.
//
// EACH FACTION NAME IS THE DON'T-CARE TOGGLE (factionCare.ts): the receipt is where a player
// meets "-? Butcherblock Bandits" and decides they do not mind, so the mark is made right there.
// A don't-care loss is struck through and dimmed; a loss on a faction no quest on record raises
// says so on its hover, the catalog's best hint that the faction is safe to let fall. The badge
// in front is the verdict: ✓ when no stated loss lands on a faction the player cares about.
// "Cares about" is the tab's one rule (shared/factionKills.ts `careReader`, 2026-12-04): a loss on a faction
// not in the dump, or already at -2000, costs nothing either, so it is dimmed (not struck: no mark was made)
// and its hover says why.

import { type JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { CareOf } from '@shared/factionKills'
import { factionNameKey } from '@shared/outputs/factions'
import { caredLosses } from './factionCare'
import type { FactionQuestRef, ReceiptHit } from './factionQuests'

/** What the receipt reads beside the quest: the marks, the toggle, and the raisable set. */
export interface ReceiptLinks {
  dontCare?: ReadonlySet<string>
  onToggleDontCare?: (key: string) => void
  /** why the marks cannot change now (no character yet): the hover, and no click; null/absent = they can */
  dontCareBlocked?: string | null
  /** factions some quest raises (factionQuests.raisedFactionKeys) */
  raisable?: ReadonlySet<string>
  /** which losses cost the player (`careReader`); absent: every loss not marked don't care */
  care?: CareOf
}

/** The fallback reading when no care is handed in: the marks alone. */
function marksOnly(marks: ReadonlySet<string> | undefined): CareOf {
  return (f) => (marks?.has(factionNameKey(f)) === true ? { tone: 'mute', why: 'marked Ignore' } : { tone: 'loss', why: '' })
}

function signed(h: ReceiptHit): string {
  if (h.amount === undefined) return h.up ? '+?' : '−?'
  return h.amount > 0 ? `+${String(h.amount)}` : `−${String(Math.abs(h.amount))}`
}

/** The hover: what clicking does, and — on a loss — whether any quest can win it back. */
function hitTitle(h: ReceiptHit, marked: boolean, links: ReceiptLinks, free: string | null): string {
  const click = marked ? 'click: I care about this faction again' : "click: mark don't care"
  const raisable = links.raisable
  if (free !== null) return `costs you nothing: ${free} - ${click}`
  if (h.up || raisable === undefined || raisable.has(h.key)) return click
  return `no quest on record raises ${h.name} - ${click}`
}

/** A hit's mark, and why a loss costs nothing when it is free for another reason (null: it costs, or a gain). */
function hitVerdict(hit: ReceiptHit, links: ReceiptLinks): { marked: boolean; free: string | null } {
  const marked = links.dontCare?.has(hit.key) === true
  if (hit.up || marked) return { marked, free: null }
  const care = (links.care ?? marksOnly(links.dontCare))(hit.name)
  return { marked, free: care.tone === 'mute' ? care.why : null }
}

function HitChip({
  hit,
  self,
  links
}: {
  hit: ReceiptHit
  /** the expanded faction's own hit — bold, since the panel is about it */
  self: boolean
  links: ReceiptLinks
}): JSX.Element {
  const { marked, free } = hitVerdict(hit, links)
  const blocked = links.dontCareBlocked ?? null
  const toggle = blocked === null ? links.onToggleDontCare : undefined
  const lossColor = marked || free !== null ? 'text.disabled' : 'error.main'
  return (
    <Box
      component="span"
      data-testid="factions-receipt-hit"
      title={blocked ?? hitTitle(hit, marked, links, free)}
      onClick={
        toggle === undefined
          ? undefined
          : (e) => {
              e.stopPropagation()
              toggle(hit.key)
            }
      }
      sx={{
        color: hit.up ? 'success.main' : lossColor,
        fontWeight: self ? 700 : 400,
        textDecoration: marked ? 'line-through' : 'none',
        cursor: toggle === undefined ? 'default' : 'pointer',
        whiteSpace: 'nowrap'
      }}
    >
      {signed(hit)} {hit.name}
    </Box>
  )
}

/** The receipt line, or nothing for a quest whose page stated no faction effect. */
export default function FactionReceipt({
  quest,
  selfKey,
  links
}: {
  quest: FactionQuestRef
  selfKey?: string
  links: ReceiptLinks
}): JSX.Element | null {
  if (quest.hits.length === 0) return null
  const hurts = caredLosses(quest, links.care ?? marksOnly(links.dontCare))
  return (
    <Typography variant="caption" component="div" data-testid="factions-receipt" sx={{ display: 'block' }}>
      {hurts.length === 0 ? (
        <Box
          component="span"
          data-testid="factions-receipt-clean"
          title="no stated loss on a faction you care about"
          sx={{ color: 'success.main', fontWeight: 700, mr: 0.75 }}
        >
          ✓
        </Box>
      ) : (
        <Box component="span" sx={{ color: 'text.secondary', mr: 0.75 }}>
          factions:
        </Box>
      )}
      {quest.hits.map((h, i) => (
        <Box component="span" key={`${h.key}:${String(i)}`}>
          {i > 0 && ', '}
          <HitChip hit={h} self={h.key === selfKey} links={links} />
        </Box>
      ))}
    </Typography>
  )
}
