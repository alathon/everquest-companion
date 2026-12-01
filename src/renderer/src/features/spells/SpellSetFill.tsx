// spells/SpellSetFill.tsx - "FILL FROM SUGGESTED SET" IN THE SPELL SET EDITOR (fork #13, P2, beta).
//
// The Spell sets tab's suggested set (Buffs, Heals or Combat, for the tab's classes and level: the same
// `suggestSpellSet` call as SuggestedSpellSet.tsx and the overlay's feed) put into a new set or over
// an existing one's gems. The suggestion names spells; their ids come from the player's own
// spells_us.txt (`exact` in the macro editor's lookup). Mounted only while open: the ranking runs then.
// A new set is named from the classes and the kind (`SH:Buff`, spellSetsEdit.ts suggestedSetName).

import { type JSX, useMemo, useState } from 'react'
import { Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import { levelCapNow } from '@shared/eraScope'
import { addSet, fillSet, suggestedIds, suggestedSetName } from '@shared/spellSetsEdit'
import { SUGGEST_KINDS, knownSpells, suggestSpellSet, suggestStackNames, type SuggestKind } from '@shared/spellSetSuggest'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useSpellSets } from '../leveling/useSpellSets'
import { useLoadoutViews } from './useLoadoutViews'
import { useSeenConflicts } from './useSeenConflicts'
import { useLinesPicks } from './spellLinesPicks'
import type { SpellSetEditor } from './useSpellSetEditor'

const NEW = '__new__'

/** The suggested set of one kind for the Lines tab's classes and level; null until a kind is picked. */
function useSuggested(kind: SuggestKind | null, abbrs: readonly ClassAbbr[]) {
  const data = useLevelUnlocks()
  const who = useModule<CharacterSnap>('character')
  const cap = levelCapNow()
  const { typed, undead } = useLinesPicks()
  const level = typed ?? Math.min(who?.level?.level ?? cap, cap)
  const logSets = useSpellSets()
  const ranks = useObservedSpellRanks()
  const known = useMemo(() => knownSpells({ log: logSets, ranks, files: null, me: who?.character?.name }), [logSets, ranks, who])
  const names = useMemo(() => (kind === 'buff' ? suggestStackNames(data.spells, abbrs, level) : []), [kind, data.spells, abbrs, level])
  const views = useLoadoutViews(names)
  const seen = useSeenConflicts(data.spells)
  const set = useMemo(
    () => (kind === null || abbrs.length === 0 ? null : suggestSpellSet(data, abbrs, level, { kind, views, cap, known, ranks, undead, seen })),
    [data, abbrs, level, kind, views, cap, known, ranks, undead, seen]
  )
  return { set, level }
}

export default function SpellSetFill({ editor, classes, onClose }: { editor: SpellSetEditor; classes: readonly ClassAbbr[]; onClose: () => void }): JSX.Element {
  const [kind, setKind] = useState<SuggestKind | null>(null)
  const [target, setTarget] = useState(NEW)
  const [said, setSaid] = useState<string | null>(null)
  const { set, level } = useSuggested(kind, classes)
  const fill = (): void => {
    if (set === null || kind === null) return
    const names = set.gems.map((g) => g.name)
    void window.eq.spellIdLookup({ text: '', ids: [], exact: names, classes: [...classes] }).then((reply) => {
      const { ids, missing } = suggestedIds(names, reply.idsByName ?? {})
      const learned: Record<string, string> = {}
      for (const n of names) {
        const id = reply.idsByName?.[n]
        if (id !== undefined) learned[String(id)] = n
      }
      editor.learn(learned)
      editor.edit((s) => (target === NEW ? addSet(s, suggestedSetName(s, classes, kind), ids) : fillSet(s, target, ids)))
      setSaid(
        missing.length === 0
          ? `${String(ids.length)} spells put in.`
          : `${String(ids.length)} spells put in; not in your spell file: ${missing.join(', ')}.`
      )
    })
  }
  return (
    <Stack spacing={1} sx={{ p: 1, mb: 1, border: 1, borderColor: 'divider', borderRadius: 1 }} data-testid="spell-set-edit-fill">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2">{`Suggested set at level ${String(level)}:`}</Typography>
        {SUGGEST_KINDS.map((k) => (
          <Chip
            key={k.kind}
            size="small"
            label={k.label}
            color={kind === k.kind ? 'primary' : 'default'}
            variant={kind === k.kind ? 'filled' : 'outlined'}
            onClick={() => setKind(k.kind)}
          />
        ))}
        <TextField select size="small" label="Into" value={target} onChange={(e) => setTarget(e.target.value)} sx={{ minWidth: 220 }}>
          <MenuItem value={NEW}>A new set</MenuItem>
          {editor.sets.map((s) => (
            <MenuItem key={s.key} value={s.key}>
              {`${s.name} (its gems replaced)`}
            </MenuItem>
          ))}
        </TextField>
        <Button size="small" variant="outlined" disabled={set === null || set.gems.length === 0} onClick={fill} data-testid="spell-set-edit-fill-go">
          Fill
        </Button>
        <Button size="small" onClick={onClose}>
          Close
        </Button>
      </Stack>
      {classes.length === 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Pick your classes on the Suggested set pane first.
        </Typography>
      )}
      {set !== null && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {set.gems.length === 0 ? 'Nothing to suggest for these classes at this level.' : set.gems.map((g) => g.name).join(', ')}
        </Typography>
      )}
      {said !== null && <Typography variant="body2">{said}</Typography>}
    </Stack>
  )
}
