// quests/QuestStepsSection.tsx — "What to do" on a quest page. FOR NOW a plain grouped checklist:
// the page's parts as headers, each step's text, its NPC and zone as links, what it hands over,
// yields and needs as item buttons; with no steps, what to hand the giver. The step graph replaces
// this body (plan Q2); the props are the seam it plugs into and stay as they are.

import type { JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestDetail, QuestEvidence, QuestItemNeed, QuestProgressState, QuestStep, QuestStepsFrom } from '@shared/quests/types'
import { itemsReceivedBefore, questGivers, questHandIns, questStepParts } from '@shared/quests/questPageView'
import type { QuestTabData } from './questData'
import { SayChip } from './QuestStartCard'
import { NameLink, QuestItemButton } from './questUi'

export interface QuestStepsSectionProps {
  quest: QuestEntry
  detail: QuestDetail | undefined
  data: QuestTabData
  progress: QuestProgressState
  evidence: QuestEvidence
  onOpenItem: (name: string) => void
  onOpenNpc: (name: string) => void
  onOpenZone: (zone: string) => void
  onOpenQuest: (page: string) => void
}

const dim = { color: 'text.secondary', fontSize: 12 }

/** Where the steps came from, as the screen says it (plan D6). */
function fromText(from: QuestStepsFrom | undefined, rev: number | undefined): string {
  if (from === 'checklist') return "from the page's checklist"
  if (from === 'walkthrough') return 'read from the walkthrough'
  if (from === 'ai') return `AI-read from page revision ${String(rev ?? '?')}`
  return ''
}

function ItemRun({ label, items, earlier, p }: { label: string; items: readonly QuestItemNeed[]; earlier?: ReadonlySet<string>; p: QuestStepsSectionProps }): JSX.Element | null {
  if (items.length === 0) return null
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 0.5 }}>
      <Box component="span" sx={{ ...dim, mr: 0.5 }}>
        {label}
      </Box>
      {items.map((n) => (
        <QuestItemButton key={n.item} name={n.item} count={n.count} info={p.data.items[n.item]} fromThisQuest={earlier?.has(n.item) === true} onOpen={p.onOpenItem} />
      ))}
    </Box>
  )
}

function StepWhere({ step, p }: { step: QuestStep; p: QuestStepsSectionProps }): JSX.Element | null {
  if (step.npc === undefined && step.zone === undefined && step.gate === undefined && step.coin === undefined) return null
  return (
    <Box sx={dim}>
      {step.npc !== undefined && <NameLink text={step.npc} onOpen={() => p.onOpenNpc(step.npc ?? '')} />}
      {step.npc !== undefined && step.zone !== undefined && ' · '}
      {step.zone !== undefined && <NameLink text={step.zone} onOpen={() => p.onOpenZone(step.zone ?? '')} />}
      {step.gate !== undefined && ` · needs ${step.gate.faction ?? 'faction'} ${step.gate.standing}`}
      {step.coin !== undefined && ` · ${step.coin}`}
    </Box>
  )
}

function StepRow({ step, p }: { step: QuestStep; p: QuestStepsSectionProps }): JSX.Element {
  const earlier = itemsReceivedBefore(p.detail?.steps, step.order)
  const received = (step.receives ?? []).map((item) => ({ item }))
  return (
    <Box component="li" data-testid="quests-step" sx={{ display: 'flex', gap: 1, py: 0.5, listStyle: 'none' }}>
      <Box component="span" sx={{ color: 'text.disabled', width: 16, flex: 'none', textAlign: 'center' }}>
        ○
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2">
          {step.text}
          {step.optional === true && <Box component="span" sx={{ ...dim, ml: 0.75 }}>optional</Box>}
        </Typography>
        <StepWhere step={step} p={p} />
        {step.say !== undefined && <SayChip line={{ say: step.say, ...(step.npc === undefined ? {} : { npc: step.npc }) }} />}
        <ItemRun label="Give" items={step.gives ?? []} earlier={earlier} p={p} />
        <ItemRun label="Get" items={step.needs ?? []} earlier={earlier} p={p} />
        <ItemRun label="Receive" items={received} p={p} />
      </Box>
    </Box>
  )
}

function NoSteps({ p }: { p: QuestStepsSectionProps }): JSX.Element {
  const handIns = questHandIns(p.quest, p.detail)
  const mentioned = (p.detail?.mentioned ?? []).map((item) => ({ item }))
  const giver = questGivers(p.quest)[0]
  return (
    <>
      <Typography variant="body2" sx={{ mb: 0.5 }}>
        Hand these to {giver === undefined ? 'the quest giver' : <NameLink text={giver} onOpen={() => p.onOpenNpc(giver)} />}:
      </Typography>
      {handIns.length === 0 ? (
        <Typography variant="body2" sx={dim}>
          The page names no items to hand in.
        </Typography>
      ) : (
        <ItemRun label="" items={handIns} p={p} />
      )}
      {mentioned.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <ItemRun label="Also mentioned" items={mentioned} p={p} />
        </Box>
      )}
      <Typography variant="caption" component="div" sx={{ ...dim, mt: 1 }}>
        The page lists no steps, so these come from its item list in no set order.
      </Typography>
    </>
  )
}

function PrereqLine({ p }: { p: QuestStepsSectionProps }): JSX.Element | null {
  const pre = p.detail?.prereqQuests ?? []
  if (pre.length === 0) return null
  return (
    <Typography variant="body2" sx={{ mb: 1 }}>
      Do first:{' '}
      {pre.map((page, i) => (
        <Box component="span" key={page}>
          {i > 0 && ', '}
          <NameLink text={p.data.byPage.get(page)?.name ?? page} onOpen={p.data.byPage.has(page) ? () => p.onOpenQuest(page) : undefined} />
        </Box>
      ))}
    </Typography>
  )
}

export function QuestStepsSection(p: QuestStepsSectionProps): JSX.Element {
  const parts = questStepParts(p.detail?.steps)
  const from = fromText(p.detail?.stepsFrom, p.detail?.pageRev)
  return (
    <Box component="section" data-testid="quests-steps" sx={{ my: 2 }}>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1 }}>
        What to do
        {from !== '' && <Box component="span" sx={{ ...dim, ml: 1, fontWeight: 400 }}>{from}</Box>}
      </Typography>
      <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.5 }}>
        <PrereqLine p={p} />
        {parts.length === 0 ? (
          <NoSteps p={p} />
        ) : (
          parts.map((part, i) => (
            <Box key={part.part ?? `part-${String(i)}`} sx={{ mb: 1 }}>
              {part.part !== undefined && (
                <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 600, color: 'primary.main' }}>
                  {part.part}
                </Typography>
              )}
              <Box component="ul" sx={{ m: 0, p: 0 }}>
                {part.steps.map((s) => (
                  <StepRow key={s.id} step={s} p={p} />
                ))}
              </Box>
            </Box>
          ))
        )}
      </Box>
    </Box>
  )
}
