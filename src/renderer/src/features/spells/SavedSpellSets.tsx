// spells/SavedSpellSets.tsx - THE SAVED SET WORKBENCH (fork #13; the pane id stays `sets`).
//
// "I have way too many spell sets saved, and often I save over important spell sets by accident"
// (fork #13). The owner, 2026-12-01: "there are just way to many steps to go through"; "you havve
// to click edit sets, then click gems, then change, just feels combersome"; of the clickable
// mockup: "lets go to B". So there is no "Edit sets" step: the pane IS the editor.
//
//   top     the character file, "K of 60", Copies (backups, restore, Copy as text: SpellSetCopies.tsx)
//   left    find a set, + New, Copy in, the sets with look-alike tags and ticks to delete several (SpellSetList.tsx)
//   middle  the unsent bar (SpellSetSendBar.tsx), then the picked set: name, Duplicate, Delete, its
//           14 gems (SpellSetSlots.tsx)
//   right   the palette: a suggested kind or all spells (SpellSetPalette.tsx)
//
// Every edit is staged (spellSetStageStore.ts, shared with the Suggested pane) with Undo until Send,
// which goes through main's write path unchanged (main/spellSetSend.ts). The file is read fresh each
// time the pane opens (spellSetFilesStore.ts). The rules are src/shared/spellSetStage.ts and
// spellSetsEdit.ts (node-tested); this lays them out.

import { type JSX, useCallback, useMemo } from 'react'
import { Alert, Box, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { SPELL_SET_SLOTS, spellSetRows } from '@shared/spellSetsFile'
import { spellCanonKey } from '@shared/spellKey'
import { iconsByName, likenessTags, placeSpell, type StagedSets } from '@shared/spellSetStage'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useLoadoutClasses } from './LoadoutClasses'
import SpellSetCopies from './SpellSetCopies'
import SpellSetList from './SpellSetList'
import SpellSetPalette from './SpellSetPalette'
import SpellSetSendBar from './SpellSetSendBar'
import SpellSetSlots from './SpellSetSlots'
import { reloadSpellSetFiles } from './spellSetFilesStore'
import { setSpellSetsView } from './spellSetsViewPicks'
import { pickStaged, sayStaged, useStageState, useStagedFile } from './spellSetStageStore'
import { useSpellSetEditor, type SpellSetEditor } from './useSpellSetEditor'
import { useWorkbenchFile } from './useWorkbenchFile'

/** The character file, how many sets of 60, and Copies. */
function TopRow({ file, files, editor, text }: { file: SpellSetFile; files: readonly SpellSetFile[]; editor: SpellSetEditor; text: string }): JSX.Element {
  const full = editor.sets.length >= SPELL_SET_SLOTS
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
      <TextField
        select
        size="small"
        label="Character file"
        value={file.file}
        onChange={(e) => setSpellSetsView({ file: e.target.value })}
        sx={{ minWidth: 300 }}
        slotProps={{ htmlInput: { 'data-testid': 'spell-sets-file' } }}
      >
        {files.map((f) => (
          <MenuItem key={f.file} value={f.file}>
            {`${f.character} (${f.server}), loadout ${String(f.loadout)} · ${String(f.sets.length)} sets`}
          </MenuItem>
        ))}
      </TextField>
      <Typography variant="body2" sx={{ color: full ? 'warning.main' : 'text.secondary' }} data-testid="spell-sets-count">
        {`${String(editor.sets.length)} of ${String(SPELL_SET_SLOTS)}`}
      </Typography>
      <Chip size="small" color="warning" variant="outlined" label="beta" title="Writing to the game file is not yet tried in game." />
      <Box sx={{ flexGrow: 1 }} />
      <SpellSetCopies
        key={file.file}
        file={file}
        text={text}
        onRestored={(said) => {
          sayStaged(file.file, said)
          reloadSpellSetFiles()
        }}
      />
    </Stack>
  )
}

/** A spell name to its icon, from the catalog (gems hold only an id and the spell file's name). */
function useIconOf(): (name: string) => number | undefined {
  const data = useLevelUnlocks()
  const icons = useMemo(() => iconsByName(data.spells), [data.spells])
  return useCallback((name: string) => icons.get(spellCanonKey(name)), [icons])
}

/** The three columns over one file's staged sets. */
interface WorkbenchProps {
  file: SpellSetFile
  files: readonly SpellSetFile[]
  staged: StagedSets
  names: Readonly<Record<string, string>>
}

function Workbench({ file, files, staged, names }: WorkbenchProps): JSX.Element {
  const editor = useSpellSetEditor(file, names)
  const classes = useLoadoutClasses().combo.resolved
  const iconOf = useIconOf()
  const pick = useStageState().picks[file.file]
  const set = editor.sets.find((s) => s.key === pick?.key) ?? editor.sets.at(0)
  const gem = pick !== undefined && set?.key === pick.key ? pick.gem : 0
  const tags = useMemo(() => likenessTags(editor.sets), [editor.sets])
  const text = useMemo(() => spellSetRows(file, names).map((r) => `${r.name}: ${r.spells.join(', ')}`).join('\n'), [file, names])
  const pickSet = (key: string): void => pickStaged(file.file, { key, gem: 0 })
  const place = (at: number, id: number, name: string): void => {
    if (set === undefined) return
    editor.learn({ [String(id)]: name })
    const { sets, next } = placeSpell(editor.sets, set.key, at, id)
    editor.edit(() => sets)
    pickStaged(file.file, { key: set.key, gem: next })
  }
  return (
    <Box data-testid="spell-sets-view">
      <TopRow file={file} files={files} editor={editor} text={text} />
      <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '220px minmax(0, 1fr) minmax(0, 1fr)' } }}>
        <SpellSetList editor={editor} staged={staged} files={files} picked={set?.key ?? null} onPick={pickSet} />
        <Box sx={{ minWidth: 0 }}>
          <SpellSetSendBar editor={editor} />
          {set === undefined ? (
            <Alert severity="info">No set yet. + New makes one, or New set from it in the palette.</Alert>
          ) : (
            <SpellSetSlots
              editor={editor}
              set={set}
              gem={gem}
              onGem={(g) => pickStaged(file.file, { key: set.key, gem: g })}
              onPlace={place}
              onDeleted={() => pickStaged(file.file, { key: null, gem: 0 })}
              onDuplicated={pickSet}
              iconOf={iconOf}
              like={tags[set.key]}
            />
          )}
        </Box>
        <SpellSetPalette editor={editor} set={set} classes={classes} onPlace={(id, name) => place(gem, id, name)} onNewSet={pickSet} iconOf={iconOf} />
      </Box>
    </Box>
  )
}

export default function SavedSpellSets(): JSX.Element {
  const { reply, files, file } = useWorkbenchFile()
  const staged = useStagedFile(file)
  if (reply === null) return <Typography variant="body2">Reading the game folder...</Typography>
  if (file === undefined || staged === null) {
    return (
      <Alert severity="info" data-testid="spell-sets-none">
        {reply.reason === 'no-log'
          ? 'The game folder is found through your log. Once a log is attached, your saved spell sets show here.'
          : 'No character file in the game folder holds a saved spell set.'}
      </Alert>
    )
  }
  return (
    <>
      {!reply.namesAvailable && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          Your EverQuest spell file could not be read, so spells show as numbers and none can be added.
        </Alert>
      )}
      <Workbench file={file} files={files} staged={staged} names={reply.names} />
    </>
  )
}
