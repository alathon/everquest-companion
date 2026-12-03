// quests/QuestFactionCare.tsx — the player's ignored factions, set where a faction is seen (plan D32:
// "some factions don't matter, like vox/naggy so the user should be able to decide what they don't
// care about similar to the other faction area"). ONE LIST: the Factions tab's don't-care marks
// (factions/useDontCareFactions.ts, kept per character + server, keyed by `factionNameKey`), so a faction ignored
// here is ignored there and the other way round, live. A click on a faction's name toggles it, with
// the Factions tab's own hover words; "All ignored factions" opens that tab.

import { type JSX, type ReactNode, useMemo } from 'react'
import { Box } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { ignoreToggleKey, isIgnored, knownFactionKeys, questGraphFactions } from '@shared/quests/questMarks'
import { useFactionLink } from '../../lib/factionLink'
import { useDontCareFactions } from '../factions/useDontCareFactions'
import { useQuestData } from './questData'
import { useQuestStepView } from './questStepContext'

export interface IgnoredFactions {
  /** the don't-care set, by `factionNameKey` */
  ignored: ReadonlySet<string>
  /** flip one faction (by any spelling the name key folds); does nothing while `blocked` */
  toggle: (faction: string) => void
  /** why the marks cannot change now (no character yet, useDontCareFactions); null when they can */
  blocked: string | null
}

function useKnownFactionKeys(): string[] {
  const standings = useQuestStepView().evidence.standings
  const quests = useQuestData().quests
  return useMemo(() => knownFactionKeys(standings, quests), [standings, quests])
}

export function useIgnoredFactions(): IgnoredFactions {
  const { keys, toggle, blocked } = useDontCareFactions()
  const known = useKnownFactionKeys()
  return { ignored: keys, blocked, toggle: (faction: string) => toggle(ignoreToggleKey(faction, keys, known)) }
}

/** The Factions tab's hover words for the same click (FactionReceipt.tsx `hitTitle`). */
export const careTitle = (ignored: boolean): string => (ignored ? 'click: I care about this faction again' : "click: mark don't care")

const LINKISH = { display: 'inline', p: 0, m: 0, border: 0, bgcolor: 'transparent', font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'left', textDecorationLine: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: '2px', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } } as const

/** A faction's name (or a whole line about it) as the ignore toggle. With no character yet it does
 *  nothing and its hover says why (aria-disabled, not `disabled`, so the hover still shows). */
export function FactionCareButton({ faction, care, children }: { faction: string; care: IgnoredFactions; children?: ReactNode }): JSX.Element {
  const off = isIgnored(care.ignored, faction)
  const title = care.blocked ?? careTitle(off)
  return (
    <Box
      component="button"
      type="button"
      onClick={() => {
        if (care.blocked === null) care.toggle(faction)
      }}
      title={title}
      aria-label={`${faction}: ${title}`}
      aria-pressed={off}
      aria-disabled={care.blocked !== null}
      data-testid="quest-faction-care"
      data-faction={faction}
      data-ignored={off ? 'true' : 'false'}
      sx={{ ...LINKISH, ...(off ? { color: 'text.disabled' } : {}), ...(care.blocked !== null ? { cursor: 'default', textDecorationLine: 'none' } : {}) }}
    >
      {children ?? faction}
    </Box>
  )
}

/** Under the legend: every faction this quest / plan touches, each a toggle, and the door to the Factions tab. */
export function QuestPlanFactions({ graph, quests }: { graph: QuestGraph; quests: readonly QuestEntry[] | undefined }): JSX.Element | null {
  const care = useIgnoredFactions()
  const open = useFactionLink()
  const names = quests === undefined ? [] : questGraphFactions(graph, quests)
  if (quests === undefined || names.length === 0) return null
  return (
    <Box data-testid="quest-plan-factions" sx={{ color: 'text.secondary', fontSize: 12, mt: 0.75 }}>
      <Box component="span" sx={{ fontWeight: 600 }}>
        Factions in this {quests.length > 1 ? 'plan' : 'quest'}:{' '}
      </Box>
      {names.map((f, i) => (
        <span key={f}>
          {i > 0 && ', '}
          <FactionCareButton faction={f} care={care}>
            {f}
            {isIgnored(care.ignored, f) && ' (ignored)'}
          </FactionCareButton>
        </span>
      ))}
      {' · click a faction to ignore its losses or care again'}
      {open !== null && (
        <>
          {' · '}
          <Box component="button" type="button" onClick={() => open('')} data-testid="quest-open-ignored" sx={{ ...LINKISH, color: 'secondary.main' }}>
            All ignored factions
          </Box>
        </>
      )}
    </Box>
  )
}
