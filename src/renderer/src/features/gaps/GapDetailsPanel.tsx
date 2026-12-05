// One gap row's details, under its row when it is open: each list as chips with counts, and the
// last lines the game printed, in monospace, exactly as the log has them.

import { type JSX, useMemo } from 'react'
import { Box, Chip, Stack, Typography } from '@mui/material'
import { GAP_LISTS, derivedPrices, foldZoneTally, formatCoin, type GapDetails, type GapRow, type GapTally } from '@shared/gaps'
import { offerCheckText, offerText } from '@shared/gapOffers'
import { questFactLines, questFactsOf } from '@shared/itemQuestFacts'
import { rowFactLines } from '@shared/gapQuestPage'
import { fightLines } from '@shared/gapFight'
import { descriptionLines } from '@shared/gapMerchantDescription'
import { useMerchantExtras } from './useMerchantExtras'
import { RowMapLinks } from './ZoneMapLinks'
import { updateWhy } from '@shared/gapUpdateWhy'
import { PAGE_EXTRAS } from './useGapsData'
import { useRowSamples } from './useRowSamples'
import NpcGiftNote from './NpcGiftNote'
import { rowGift } from '@shared/gapNpcGifts'

/** Under the sale-on-loot chips: what the sale implies (shared/gaps.ts `derivedPrices`). */
function SalesCaveat({ details }: { details: GapDetails }): JSX.Element | null {
  const prices = derivedPrices(details)
  if (prices === null) return null
  return (
    <Typography variant="caption" sx={{ color: 'warning.main', pl: 8 }} data-testid="gaps-sales-caveat">
      Instant sale pays less than a vendor. Vendor value (the game&apos;s Value line) ≈ {formatCoin(prices.vendorValue)}.
    </Typography>
  )
}

/**
 * What merchants offered for the item in the sell slot, newest first, each with the standing it was
 * made at and how it stands against the Value estimate (shared/gapOffers.ts; owner ask, 2026-10-20).
 */
function MerchantOffers({ details }: { details: GapDetails }): JSX.Element | null {
  const offers = details.offers ?? []
  if (offers.length === 0) return null
  const estimate = derivedPrices(details)?.vendorValue
  return (
    <Stack spacing={0.25} data-testid="gaps-offers">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        merchant offers{estimate === undefined ? '' : ` (Value estimate ≈ ${formatCoin(estimate)})`}
      </Typography>
      {[...offers].reverse().map((o) => (
        <Typography key={`${o.merchant}|${o.copper}|${o.per === true ? 'per' : ''}|${o.standing ?? ''}`} variant="caption" sx={{ pl: 8 }}>
          {offerText(o)} ({offerCheckText(o, estimate)})
        </Typography>
      ))}
    </Stack>
  )
}

function TallyChips({ label, tally }: { label: string; tally: GapTally }): JSX.Element {
  const more = tally.distinct - tally.entries.length
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
      <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 64 }}>
        {label}
      </Typography>
      {tally.entries.map((e) => (
        <Chip key={e.name} label={`${e.name} · ${e.n}`} size="small" />
      ))}
      {more > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          +{more} more
        </Typography>
      )}
    </Stack>
  )
}

/**
 * The row's facts in words first: an item's quest facts, then a quest's steps, an NPC's role, where it
 * was fished (gapQuestPage.ts `rowFactLines`), a mob's fights per tier (gapFight.ts), a new merchant
 * page's description and its source (gapMerchantDescription.ts); then its tallies, offers and sample lines.
 */
export default function GapDetailsPanel({ row }: { row: GapRow }): JSX.Element {
  const details = row.details
  const merchant = useMerchantExtras(useMemo(() => [row], [row]))
  const why = updateWhy(row, 'unchecked', PAGE_EXTRAS)
  // A faction row's proof lines are asked for here, not served with the list (useRowSamples).
  const samples = useRowSamples(row)
  // The giver has its own line with Remove (NpcGiftNote), so the quest facts do not say it twice.
  const lines = [...questFactLines(questFactsOf(row), rowGift(row) !== undefined), ...rowFactLines(row, PAGE_EXTRAS), ...fightLines(row), ...descriptionLines(row, { ...PAGE_EXTRAS, ...merchant })]
  return (
    <Stack spacing={1} sx={{ py: 1 }} data-testid="gaps-details">
      {/* What the existing page lacks (owner, 2026-10-25: "it would be nice to know WHY we have an update"). */}
      {why.length > 0 && (
        <Typography variant="body2" data-testid="gaps-update-why">
          Why an update: {why.join(' ')}
        </Typography>
      )}
      {/* Where to go: the zones it was seen in, on the Maps tab (review C7). */}
      <RowMapLinks row={row} />
      {/* An NPC that handed it over, for a keyword or by a give line, from the log (owner, 2026-12-04, 2026-12-05). */}
      <NpcGiftNote row={row} />
      {/* Who gave it, who took it, its quest (owner, 2026-10-22: who it is turned in to). */}
      {lines.map((l) => (
        <Typography key={l} variant="body2" sx={{ color: 'info.main' }} data-testid="gaps-quest-line">
          {l}
        </Typography>
      ))}
      {GAP_LISTS.map(({ key, label }) => {
        const raw = details[key]
        if (raw === undefined) return null
        // The zones as the player names them, tiers folded (owner, 2026-11-10).
        const tally = key === 'zones' || key === 'forageZones' ? foldZoneTally(raw) : raw
        return (
          <Stack key={key} spacing={0.25}>
            <TallyChips label={label} tally={tally} />
            {key === 'sales' && <SalesCaveat details={details} />}
          </Stack>
        )
      })}
      <MerchantOffers details={details} />
      {samples.length > 0 && (
        <Box component="pre" sx={{ m: 0, px: 1, py: 0.5, fontSize: 12, bgcolor: 'action.hover', borderRadius: 1, whiteSpace: 'pre-wrap' }}>
          {samples.join('\n')}
        </Box>
      )}
    </Stack>
  )
}
