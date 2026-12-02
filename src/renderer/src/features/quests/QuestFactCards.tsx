// quests/QuestFactCards.tsx — the quest page's Factions card (the page's receipt with amounts and
// your standing, and the "Needs" gates checked against it) and its Related zones / NPCs cards.
// The receipt is drawn here rather than through `factions/FactionReceipt.tsx`: that line carries
// the don't-care toggle and has no column for the player's standing.

import type { JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestDetail } from '@shared/quests/types'
import { questGateRows, questReceiptRows, questRelatedNpcs, questRelatedZones, type QuestGateRow } from '@shared/quests/questPageView'
import type { QuestTabData } from './questData'
import { zoneBandFor, type QuestLinks } from './questPlaces'
import { NameLink, QuestCard, bandText } from './questUi'

const dim = { color: 'text.secondary' }

function amountText(up: boolean, amount: number | undefined): string {
  if (amount === undefined) return up ? 'up' : 'down'
  return amount > 0 ? `+${String(amount)}` : String(amount)
}

function GateLine({ row }: { row: QuestGateRow }): JSX.Element {
  const mark = row.met === null ? '?' : row.met ? '✓' : '✗'
  const color = row.met === null ? 'text.secondary' : row.met ? 'success.main' : 'warning.main'
  return (
    <Typography variant="body2" data-testid="quests-gate" title={row.gate.text} sx={{ fontSize: 13 }}>
      <Box component="span" sx={{ color, fontWeight: 700, mr: 0.75 }}>
        {mark}
      </Box>
      {row.gate.faction ?? 'Faction'} <b>{row.gate.standing}</b>{' '}
      <Box component="span" sx={dim}>
        (you: {row.have ?? '?'})
      </Box>
    </Typography>
  )
}

export function QuestFactionsCard({ quest, detail, standings }: { quest: QuestEntry; detail: QuestDetail | undefined; standings: Readonly<Record<string, string>> }): JSX.Element {
  const receipt = questReceiptRows(quest, standings)
  const gates = questGateRows(detail, standings)
  const noStandings = Object.keys(standings).length === 0
  return (
    <QuestCard title="Factions" aside="from the page's receipts" testId="quests-factions">
      {receipt.length === 0 ? (
        <Typography variant="body2" sx={dim}>
          The page lists no faction changes.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto', gap: '3px 12px', fontSize: 13, alignItems: 'center' }}>
          {receipt.map((r) => (
            <Box key={`${r.name}:${String(r.up)}`} sx={{ display: 'contents' }} data-testid="quests-receipt">
              <span>{r.name}</span>
              <Box component="span" sx={{ color: r.up ? 'success.main' : 'error.main', fontVariantNumeric: 'tabular-nums' }}>
                {amountText(r.up, r.amount)}
              </Box>
              <Box component="span" sx={{ ...dim, fontSize: 12 }}>
                {r.have ?? '—'}
              </Box>
            </Box>
          ))}
        </Box>
      )}
      {gates.length > 0 && (
        <>
          <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 600, mt: 1.5, mb: 0.5 }}>
            Needs
          </Typography>
          {gates.map((g) => (
            <GateLine key={`${g.gate.faction ?? ''}|${g.gate.standing}`} row={g} />
          ))}
        </>
      )}
      {noStandings && (receipt.length > 0 || gates.length > 0) && (
        <Typography variant="caption" component="div" sx={{ ...dim, mt: 1 }}>
          Type /outputfile faction in game to see your standing here.
        </Typography>
      )}
    </QuestCard>
  )
}

export function QuestZonesCard({ quest, detail, links }: { quest: QuestEntry; detail: QuestDetail | undefined; links: QuestLinks }): JSX.Element {
  const zones = questRelatedZones(quest, detail)
  return (
    <QuestCard title="Related zones" testId="quests-zones">
      {zones.length === 0 ? (
        <Typography variant="body2" sx={dim}>
          None listed.
        </Typography>
      ) : (
        zones.map((z) => (
          <Typography key={z} variant="body2" sx={{ fontSize: 13 }}>
            <NameLink text={z} onOpen={() => links.onOpenZone(z)} />{' '}
            <Box component="span" sx={dim}>
              {bandText(zoneBandFor(z))}
            </Box>
          </Typography>
        ))
      )}
    </QuestCard>
  )
}

export function QuestNpcsCard({ quest, detail, data, links }: { quest: QuestEntry; detail: QuestDetail | undefined; data: QuestTabData; links: QuestLinks }): JSX.Element {
  const npcs = questRelatedNpcs(quest, detail)
  return (
    <QuestCard title="NPCs" testId="quests-npcs">
      {npcs.length === 0 ? (
        <Typography variant="body2" sx={dim}>
          None listed.
        </Typography>
      ) : (
        npcs.map((n) => {
          const info = data.npcs[n]
          const where = [info?.zones?.[0], info?.level === undefined ? undefined : `L${info.level}`].filter((s) => s !== undefined).join(' · ')
          return (
            <Typography key={n} variant="body2" sx={{ fontSize: 13 }}>
              <NameLink text={n} onOpen={() => links.onOpenNpc(n)} />{' '}
              <Box component="span" sx={dim}>
                {where}
              </Box>
            </Typography>
          )
        })
      )}
    </QuestCard>
  )
}
