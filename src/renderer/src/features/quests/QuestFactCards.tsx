// quests/QuestFactCards.tsx — the quest page's Factions card (the page's receipt with amounts and
// your standing, and the "Needs" gates checked against it) and its Related zones / NPCs cards.
// The receipt is drawn here rather than through `factions/FactionReceipt.tsx`: that line carries
// the don't-care toggle and has no column for the player's standing.
//
// FOLDED BY DEFAULT (owner, relayed 2026-12-02: "the Factions, Related zones and NPCs panels should be
// collapsed by default; the user expands one if they want. Start here stays open"). Each is a real
// disclosure (a button with aria-expanded, opening in place), and each panel's choice holds on every
// quest page and after a restart (questViewPrefs.ts). A folded header still says what matters: the
// Factions one its unmet needs (with the needs mark), else what it lowers, else its count; the other
// two their counts (the summary is the coordinator's idea, questFactionsSummary).

import { type JSX, type ReactNode, useId } from 'react'
import { Box, ButtonBase, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { QuestFactPanel } from '@shared/quests/questViewPrefs'
import { isIgnored } from '@shared/quests/questMarks'
import { useDontCareFactions } from '../factions/useDontCareFactions'
import { QuestMarkIcon } from './QuestMarkIcons'
import { useQuestMarkColors } from './questMarkColors'
import { setQuestPanelOpen, useQuestViewPrefs } from './questViewPrefs'
import type { QuestEntry } from '@shared/types'
import type { QuestDetail } from '@shared/quests/types'
import { factionSearchName, questFactionsSummary, questGateRows, questReceiptRows, questRelatedNpcs, questRelatedZones, type QuestGateRow } from '@shared/quests/questPageView'
import { FactionLink } from '../../lib/factionLink'
import type { QuestTabData } from './questData'
import { zoneBandFor, type QuestLinks } from './questPlaces'
import { NameLink, bandText } from './questUi'

const dim = { color: 'text.secondary' }

/** A fact panel that folds: the header is the disclosure button, the body opens in place under it. */
function FoldCard({ panel, title, aside, summary, unmet = false, testId, children }: { panel: QuestFactPanel; title: string; aside?: string; summary: string; unmet?: boolean; testId: string; children: ReactNode }): JSX.Element {
  const open = useQuestViewPrefs().open[panel]
  const m = useQuestMarkColors()
  const body = useId()
  return (
    <Box data-testid={testId} data-open={open ? 'true' : 'false'} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, minWidth: 0 }}>
      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 600, m: 0 }}>
        <ButtonBase
          onClick={() => setQuestPanelOpen(panel, !open)}
          aria-expanded={open}
          aria-controls={body}
          data-testid={`${testId}-toggle`}
          sx={{ width: '100%', justifyContent: 'flex-start', gap: 0.75, px: 1.75, py: 1.1, borderRadius: 2, font: 'inherit', textAlign: 'left', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
        >
          <ExpandMoreIcon fontSize="small" sx={{ color: 'text.secondary', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 120ms' }} />
          <span>{title}</span>
          {summary !== '' && (
            <Box component="span" data-testid={`${testId}-summary`} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontWeight: 400, color: unmet ? m.needs : 'text.secondary' }}>
              {'· '}
              {unmet && <QuestMarkIcon kind="needs" need="unmet" color={m.needs} size={13} />}
              {summary}
            </Box>
          )}
          {open && aside !== undefined && (
            <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 'auto', fontWeight: 400 }}>
              {aside}
            </Typography>
          )}
        </ButtonBase>
      </Typography>
      {open && (
        <Box id={body} sx={{ px: 1.75, pb: 1.5 }}>
          {children}
        </Box>
      )}
    </Box>
  )
}

function amountText(up: boolean, amount: number | undefined): string {
  if (amount === undefined) return up ? 'up' : 'down'
  return amount > 0 ? `+${String(amount)}` : String(amount)
}

/** A faction a quest names, as the app's usual link to the Factions tab (the dump's own spelling searched). */
export function QuestFactionName({ name, standings }: { name: string; standings: Readonly<Record<string, string>> }): JSX.Element {
  return <FactionLink name={name} openAs={factionSearchName(standings, name)} />
}

function GateLine({ row, standings }: { row: QuestGateRow; standings: Readonly<Record<string, string>> }): JSX.Element {
  const mark = row.met === null ? '?' : row.met ? '✓' : '✗'
  const color = row.met === null ? 'text.secondary' : row.met ? 'success.main' : 'warning.main'
  return (
    <Typography variant="body2" data-testid="quests-gate" title={row.gate.text} sx={{ fontSize: 13 }}>
      <Box component="span" sx={{ color, fontWeight: 700, mr: 0.75 }}>
        {mark}
      </Box>
      {row.gate.faction === undefined ? 'Faction' : <QuestFactionName name={row.gate.faction} standings={standings} />} <b>{row.gate.standing}</b>{' '}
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
  const ignored = useDontCareFactions().keys
  const summary = questFactionsSummary(receipt, gates, (f) => isIgnored(ignored, f))
  return (
    <FoldCard panel="factions" title="Factions" aside="from the page's receipts" summary={summary.text} unmet={summary.unmet} testId="quests-factions">
      {receipt.length === 0 ? (
        <Typography variant="body2" sx={dim}>
          The page lists no faction changes.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto', gap: '3px 12px', fontSize: 13, alignItems: 'center' }}>
          {receipt.map((r) => (
            <Box key={`${r.name}:${String(r.up)}`} sx={{ display: 'contents' }} data-testid="quests-receipt">
              <span>
                <QuestFactionName name={r.name} standings={standings} />
              </span>
              <Box component="span" sx={{ color: r.up ? 'success.main' : 'error.main', fontVariantNumeric: 'tabular-nums' }}>
                {amountText(r.up, r.amount)}
              </Box>
              <Box component="span" sx={{ ...dim, fontSize: 12 }}>
                {r.have ?? '-'}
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
            <GateLine key={`${g.gate.faction ?? ''}|${g.gate.standing}`} row={g} standings={standings} />
          ))}
        </>
      )}
      {noStandings && (receipt.length > 0 || gates.length > 0) && (
        <Typography variant="caption" component="div" sx={{ ...dim, mt: 1 }}>
          Type /outputfile faction in game to see your standing here.
        </Typography>
      )}
    </FoldCard>
  )
}

export function QuestZonesCard({ quest, detail, links }: { quest: QuestEntry; detail: QuestDetail | undefined; links: QuestLinks }): JSX.Element {
  const zones = questRelatedZones(quest, detail)
  return (
    <FoldCard panel="zones" title="Related zones" summary={String(zones.length)} testId="quests-zones">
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
    </FoldCard>
  )
}

export function QuestNpcsCard({ quest, detail, data, links }: { quest: QuestEntry; detail: QuestDetail | undefined; data: QuestTabData; links: QuestLinks }): JSX.Element {
  const npcs = questRelatedNpcs(quest, detail)
  return (
    <FoldCard panel="npcs" title="NPCs" summary={String(npcs.length)} testId="quests-npcs">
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
    </FoldCard>
  )
}
