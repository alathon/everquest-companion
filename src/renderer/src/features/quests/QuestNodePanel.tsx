// quests/QuestNodePanel.tsx — the side panel on one graph step (the mockup's node card): the quests it
// serves in a plan, its zone, a faction gate with your standing, the NPC, what to bring, the item (a
// crafted one with "Open in Tradeskills", QuestRecipeDoor.tsx), the
// sub-quest or recipe expand, the page's line and what to say, "From your log" with its source (a
// hand-in also says the faction lines its trade printed, questLogHits.ts), and the Done switch (a tick
// by hand; switching off a mark the log made takes it back). The quests served, the NPC and each item
// carry a quiet ↗ to their wiki page (`QuestWikiLink`); an item with no source data has its chip as
// that link instead.

import { type JSX, type ReactNode } from 'react'
import { Box, Button, FormControlLabel, Switch, Typography } from '@mui/material'
import type { QuestGraph, QuestGraphNode } from '@shared/quests/questGraphTypes'
import { nodeMoreText, planDots, questBringSplit, questGateNameWords, questNodeYields, questYieldHave, type QuestBringRow } from '@shared/quests/questGraphView'
import { questNodeHave } from '@shared/quests/questHeld'
import { questInHand, questInputDone } from '@shared/quests/questTakes'
import { questDoneSwitch, questNodeLog } from '@shared/quests/questNodeLog'
import { logFactionLine, logFactionWords } from '@shared/quests/questLogHits'
import { nodeTickKeys, nodeTickOf, ticksFull } from '@shared/quests/questProgressStore'
import { formatQuestLoc, questLocNumbers, standingFor } from '@shared/quests/questPageView'
import type { QuestEvidence, QuestLogFaction, QuestProgressState } from '@shared/quests/types'
import { questNodeWay } from '@shared/quests/questWay'
import { CopyLoc } from '../../components/CopyLoc'
import type { QuestTabData } from './questData'
import { planColor, useQuestColors } from './questColors'
import { questHeldWords } from './questHeldUi'
import type { QuestLinks } from './questPlaces'
import { SayChip } from './QuestStartCard'
import { QuestPanelMarks } from './QuestPanelMarks'
import { QuestFactionName } from './QuestFactCards'
import { QuestMarkIcon } from './QuestMarkIcons'
import { QuestPlanToggle } from './QuestPlanButton'
import { QuestRecipeDoor } from './QuestRecipeDoor'
import { useQuestMarkColors } from './questMarkColors'
import { NameLink, QuestItemButton, QuestWikiLink } from './questUi'

export interface QuestNodePanelCtx {
  graph: QuestGraph
  /** the plan's pages on the plan page */
  plan?: readonly string[]
  progress: QuestProgressState
  evidence: QuestEvidence
  setTick: (keys: readonly string[], value: boolean | null) => void
  /** true until main answers: the Done switch waits */
  loading?: boolean
  onToggleOpen: (key: string) => void
}

interface BodyProps {
  n: QuestGraphNode
  ctx: QuestNodePanelCtx
  data: QuestTabData
  links: QuestLinks
}

const dim = { color: 'text.secondary' }

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <Box sx={{ mt: 1.5 }}>
      <Typography variant="caption" component="h4" sx={{ ...dim, fontWeight: 600 }}>
        {title}
      </Typography>
      <Box sx={{ fontSize: 13 }}>{children}</Box>
    </Box>
  )
}

/** The step's quiet note (`QuestStep.note`): a "Note" line with the small neutral "i", never marked. */
function PanelNote({ note }: { note: string | undefined }): JSX.Element | null {
  const m = useQuestMarkColors()
  if (note === undefined) return null
  return (
    <Section title="Note">
      <Box component="span" data-testid="quest-node-note-line" sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.75 }}>
        <QuestMarkIcon kind="note" color={m.note} size={13} />
        <span>{note}</span>
      </Box>
    </Section>
  )
}

function Serves({ n, ctx, data, links }: BodyProps): JSX.Element | null {
  const c = useQuestColors()
  const dots = planDots(n.qs, ctx.plan)
  if (ctx.plan === undefined || dots.length === 0) return null
  const head = `Serves ${String(dots.length)} ${dots.length === 1 ? 'quest' : 'quests'}${n.need > 1 ? ` · needed ×${String(n.need)}` : ''}`
  return (
    <Section title={head}>
      {dots.map((i) => {
        const page = ctx.plan?.[i] ?? ''
        return (
          <Box key={page}>
            <Box component="i" sx={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', mr: 0.75, bgcolor: planColor(c, i) }} />
            <NameLink text={data.byPage.get(page)?.name ?? page} onOpen={() => links.onOpenQuest(page)} />
            <QuestWikiLink page={page} what={data.byPage.get(page)?.name ?? page} />
          </Box>
        )
      })}
    </Section>
  )
}

function Gate({ n, ctx }: BodyProps): JSX.Element | null {
  if (n.kind !== 'gate') return null
  const mine = standingFor(ctx.evidence.standings, n.faction)
  const from = questGateNameWords(n)
  return (
    <Section title="Faction gate">
      Needs <b>{n.standing}</b> with {n.faction === undefined ? 'this faction' : <QuestFactionName name={n.faction} standings={ctx.evidence.standings} />}.{' '}
      {n.faction === undefined ? (
        <Box component="span" sx={dim}>The page names no faction: tick it when you have the standing.</Box>
      ) : mine === undefined ? (
        <Box component="span" sx={dim}>Load a faction dump to see your standing: type /outputfile faction in game.</Box>
      ) : (
        <>
          You: <b>{mine}</b>
          {n.state === 'met' && <Box component="span" sx={{ color: 'success.main', ml: 0.5 }}>✓</Box>}
        </>
      )}
      {from !== undefined && (
        <Box data-testid="quest-gate-from" sx={{ ...dim, mt: 0.5 }}>
          {from}.
        </Box>
      )}
    </Section>
  )
}

/** The NPC's wiki page: the record the pack found (`QuestNpcInfo.page`), else the name as written. */
const npcPage = (npc: string, info: QuestTabData['npcs'][string] | undefined): string => info?.page ?? npc

function Npc({ n, data, links }: BodyProps): JSX.Element | null {
  if (n.npc === undefined) return null
  const npc = n.npc
  const info = data.npcs[npc]
  const zone = info?.zones?.[0]
  const loc = formatQuestLoc(info?.loc)
  return (
    <Section title={n.kind === 'kill' ? 'Kill' : 'NPC'}>
      <NameLink text={npc} onOpen={() => links.onOpenNpc(npc)} />
      <QuestWikiLink page={npcPage(npc, info)} what={npc} />
      {zone !== undefined && (
        <>
          {' · '}
          <NameLink text={zone} onOpen={() => links.onOpenZone(zone)} />
        </>
      )}
      {info?.level !== undefined && <Box component="span" sx={dim}>{` · L${info.level}`}</Box>}
      {loc !== undefined && info?.loc !== undefined && (
        <Box component="span" sx={dim}>
          {' · loc '}
          <CopyLoc loc={questLocNumbers(info.loc)} mob={npc} {...(zone === undefined ? {} : { zone })} testId="quest-node-npc-loc">
            {loc}
          </CopyLoc>
        </Box>
      )}
    </Section>
  )
}

/**
 * The step's spot, where it is not the NPC line's own loc (that one is a click on the NPC line): a page's
 * position for the step, the giver's stated one, the NPC a step says spawns the mob, an item's mob or
 * vendor or stated source (questWay.ts). A click copies its /waypoint (components/CopyLoc.tsx).
 */
function StepSpot({ n, data }: { n: QuestGraphNode; data: QuestTabData }): JSX.Element | null {
  const way = questNodeWay(n, data)
  if (way === undefined || (way.from === 'npc' && way.who === n.npc)) return null
  const whose = way.via === undefined ? way.who : `${way.who}: where ${way.via} stands, which spawns it`
  return (
    <Box component="span" sx={dim}>
      {' · loc '}
      <CopyLoc loc={{ ns: way.y, ew: way.x, ...(way.z === undefined ? {} : { z: way.z }) }} mob={way.who} {...(n.zone === undefined ? {} : { zone: n.zone })} what={whose} testId="quest-node-way">
        {formatQuestLoc(way)}
      </CopyLoc>
      {way.who === n.npc ? '' : ` (${whose})`}
    </Box>
  )
}

function Kid({ k, count, item = k.item, data, links, standings }: { k: QuestGraphNode; count: number; item?: string; data: QuestTabData; links: QuestLinks; standings: Readonly<Record<string, string>> }): JSX.Element {
  if (k.kind === 'gate') return <Box>{k.faction === undefined ? 'Faction' : <QuestFactionName name={k.faction} standings={standings} />}{`: ${k.standing ?? ''}`}</Box>
  if (k.kind === 'coin') return <Box>{k.coin}</Box>
  if (k.kind === 'quest') {
    const page = k.quest ?? ''
    return (
      <Box>
        Quest: <NameLink text={data.byPage.get(page)?.name ?? page} onOpen={data.byPage.has(page) ? () => links.onOpenQuest(page) : undefined} />
      </Box>
    )
  }
  if (item === undefined) return <Box>{k.lines[1]}</Box>
  return (
    <Box>
      <QuestItemButton name={item} count={count} info={data.items[item]} onOpen={links.onOpenItem} wiki />
    </Box>
  )
}

/** One input of a step that takes several: a tick once its step is finished, a ring until then. */
function InHandRow({ done, children }: { done: boolean; children: ReactNode }): JSX.Element {
  return (
    <Box data-testid="quest-panel-input" data-done={done ? 'true' : undefined} sx={{ display: 'flex', gap: 0.75, alignItems: 'baseline' }}>
      <Box component="span" aria-label={done ? 'in hand' : 'not yet'} sx={{ width: 12, flex: 'none', color: done ? 'success.main' : 'text.disabled' }}>
        {done ? '✓' : '○'}
      </Box>
      {children}
    </Box>
  )
}

function Bring({ n, ctx, data, links }: BodyProps): JSX.Element | null {
  if (n.kids.length === 0 || n.kind === 'quest') return null
  const { bring, first } = questBringSplit(n, ctx.graph.byKey)
  // a kill dropping two items handed over here is a row per item (one kid, `questBringSplit`)
  const rowKey = (k: QuestGraphNode, item: string | undefined): string => (item === undefined || item === k.item ? k.key : `${k.key}#${item}`)
  const list = (rows: QuestBringRow[]): JSX.Element[] => rows.map(([k, count, item]) => <Kid key={rowKey(k, item)} k={k} count={count} item={item} data={data} links={links} standings={ctx.evidence.standings} />)
  // a step taking several things: how many are in hand, each one ticked once its step is finished (or that item held)
  const inHand = questInHand(n)
  const ticked = (rows: QuestBringRow[]): JSX.Element[] =>
    rows.map(([k, count, item]) => (
      <InHandRow key={rowKey(k, item)} done={questInputDone(k, item)}>
        <Kid k={k} count={count} item={item} data={data} links={links} standings={ctx.evidence.standings} />
      </InHandRow>
    ))
  return (
    <>
      {bring.length > 0 && <Section title={inHand === '' ? 'Hand over' : `Hand over · ${inHand}`}>{inHand === '' ? list(bring) : ticked(bring)}</Section>}
      {first.length > 0 && <Section title={bring.length > 0 ? 'Before that' : 'First'}>{list(first)}</Section>}
    </>
  )
}

function Expand({ n, ctx, data, links }: BodyProps): JSX.Element | null {
  if (n.kind === 'quest' && n.quest !== undefined) {
    const page = n.quest
    const known = data.byPage.has(page)
    return (
      <Section title="Sub-quest">
        {known ? <NameLink text={`Open ${data.byPage.get(page)?.name ?? page}`} onOpen={() => links.onOpenQuest(page)} /> : <Box component="span" sx={dim}>{page} is not in the quest data.</Box>}
        <Box sx={{ mt: 0.75, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {known && <QuestPlanToggle page={page} name={data.byPage.get(page)?.name ?? page} testId="quest-node-panel-plan" />}
          <Button size="small" variant="outlined" onClick={() => ctx.onToggleOpen(n.key)} data-testid="quest-node-expand">
            {n.open ? 'Collapse' : 'Expand in graph'}
          </Button>
        </Box>
      </Section>
    )
  }
  if (!n.expandable) return null
  return (
    <Box sx={{ mt: 1 }}>
      <Button size="small" variant="outlined" onClick={() => ctx.onToggleOpen(n.key)} data-testid="quest-node-expand">
        {n.open ? 'Hide recipe' : 'Show recipe in graph'}
      </Button>
    </Box>
  )
}

/** "Have 2 of 4 · inventory export, Dec 1" (plan D25), where a count is needed or some is held; `item` is one
 *  of several a step yields (each with its own count). */
function HaveLine({ n, ctx, item = n.item }: BodyProps & { item?: string }): JSX.Element | null {
  const have = questYieldHave(n, item)
  if (item === undefined || questNodeHave({ ...n, have, yields: undefined }) === '') return null
  const w = questHeldWords(item, have, ctx.evidence)
  return (
    <Box data-testid="quest-node-have-line" sx={{ mt: 0.25 }}>
      Have <b>{have}</b> of {n.need}
      {w.caption !== '' && <Box component="span" sx={dim}>{` · ${w.caption}`}</Box>}
    </Box>
  )
}

/** The step's item, with "Open in Tradeskills" for a combine or a crafted item the Tradeskills tab makes. */
function ItemSection(b: BodyProps): JSX.Element | null {
  const { n, data, links } = b
  if (n.item === undefined || n.kind === 'quest') return null
  const info = data.items[n.item]
  // a step yielding several items (Kill Miragul: Robe and Head) names each, with its own count and card
  const more = questNodeYields(n).slice(1)
  return (
    <Section title={more.length > 0 ? 'Items' : 'Item'}>
      <QuestItemButton name={n.item} info={info} onOpen={links.onOpenItem} wiki />
      <HaveLine {...b} />
      {more.map((y) => (
        <Box key={y} sx={{ mt: 0.75 }}>
          <QuestItemButton name={y} info={data.items[y]} onOpen={links.onOpenItem} wiki />
          <HaveLine {...b} item={y} />
        </Box>
      ))}
      {(n.kind === 'combine' || info?.recipe !== undefined) && (
        <Box sx={{ mt: 0.75 }}>
          <QuestRecipeDoor item={n.item} skill={info?.recipe?.tradeskill} links={links} />
        </Box>
      )}
    </Section>
  )
}

/** "Faction: ▲ Oracle of K`Arnon +10, ▼ Oracle of Marud -10": what a logged hand-in's trade moved,
 *  with the raises / lowers icons the marks wear. */
function LogFactions({ fs }: { fs: readonly QuestLogFaction[] | undefined }): JSX.Element | null {
  const m = useQuestMarkColors()
  if (fs === undefined || fs.length === 0) return null
  return (
    <Box data-testid="quest-node-log-factions" aria-label={logFactionLine(fs)} sx={{ color: 'text.primary' }}>
      {'Faction: '}
      {fs.map((f, i) => (
        <Box component="span" key={f.faction} sx={{ whiteSpace: 'nowrap' }}>
          {i > 0 && ', '}
          <QuestMarkIcon kind={f.up ? 'helps' : 'hurts'} color={f.up ? m.helps : m.hurts} size={11} />
          {' ' + logFactionWords(f)}
        </Box>
      ))}
    </Box>
  )
}

function FromLog({ n, ctx }: BodyProps): JSX.Element {
  const line = questNodeLog(n, nodeTickOf(n, ctx.progress.ticks))
  const when = line.ts === undefined ? '' : ` on ${new Date(line.ts).toLocaleString()}`
  return (
    <Section title="From your log">
      {line.tone === 'ok' ? (
        <Box data-testid="quest-node-log" sx={{ font: '12px/1.5 Consolas, "Cascadia Mono", monospace', bgcolor: 'background.default', border: 1, borderColor: 'divider', borderRadius: 1.5, px: 1, py: 0.75, color: 'success.light', overflowWrap: 'anywhere' }}>
          {line.text + when}
          <LogFactions fs={line.factions} />
        </Box>
      ) : (
        <Box data-testid="quest-node-log" sx={dim}>{line.text}</Box>
      )}
    </Section>
  )
}

function Done({ n, ctx }: BodyProps): JSX.Element {
  const sw = questDoneSwitch(n, nodeTickOf(n, ctx.progress.ticks))
  const full = sw.next === true && ticksFull(ctx.progress)
  return (
    <Box sx={{ mt: 1.25 }}>
      <FormControlLabel
        control={<Switch checked={sw.checked} disabled={full || ctx.loading === true} onChange={() => ctx.setTick(nodeTickKeys(n), sw.next)} slotProps={{ input: { 'data-testid': 'quest-node-done' } as object }} />}
        label="Done"
        sx={{ '& .MuiFormControlLabel-label': { fontWeight: 600 } }}
      />
      {full && <Box sx={{ ...dim, fontSize: 12 }} data-testid="quest-ticks-full">Too many ticks are stored. Clear some old steps to tick more.</Box>}
    </Box>
  )
}

export function QuestNodeBody({ nodeKey, ctx, data, links }: { nodeKey: string; ctx: QuestNodePanelCtx; data: QuestTabData; links: QuestLinks }): JSX.Element {
  const n = ctx.graph.byKey.get(nodeKey)
  if (n === undefined) return <Typography variant="body2" sx={dim}>This step is folded away. Expand its quest to see it.</Typography>
  const b: BodyProps = { n, ctx, data, links }
  const sub = [n.lines[0], n.lines[2], nodeMoreText(n.more)].filter((s) => s !== '').join(' · ')
  const zone = n.zone
  return (
    <Box data-testid="quest-node-panel" data-key={n.key} data-state={n.state}>
      <Typography variant="body2" sx={{ ...dim, fontSize: 12 }}>{sub}</Typography>
      <Serves {...b} />
      {zone !== undefined && (
        <Section title="Zone">
          <NameLink text={zone} onOpen={() => links.onOpenZone(zone)} />
          {n.how !== undefined && ` · ${n.how}${n.from === undefined ? '' : ` from ${n.from}`}`}
          <StepSpot n={n} data={data} />
        </Section>
      )}
      <Gate {...b} />
      <QuestPanelMarks n={n} graph={ctx.graph} evidence={ctx.evidence} data={data} />
      <PanelNote note={n.note} />
      <Npc {...b} />
      <Bring {...b} />
      <ItemSection {...b} />
      <Expand {...b} />
      {n.notes !== undefined && n.notes.length > 0 && (
        <Section title="Before this, the page says">
          {n.notes.map((t, i) => (
            <Box key={`${String(i)}:${t}`} data-testid="quest-node-note">{t}</Box>
          ))}
        </Section>
      )}
      {n.step !== undefined && n.text !== undefined && <Section title="The page says">{n.text}</Section>}
      {n.say !== undefined && (
        <Section title="Say">
          <SayChip line={{ say: n.say, ...(n.npc === undefined ? {} : { npc: n.npc }) }} />
        </Section>
      )}
      <FromLog {...b} />
      <Done {...b} />
    </Box>
  )
}
