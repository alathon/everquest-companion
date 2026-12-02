// spells/useWorkbenchFile.ts - WHICH CHARACTER FILE THE SAVED SET WORKBENCH SHOWS (fork #13).
//
// The file picked on the workbench (remembered, spellSetsViewPicks.ts), else the player's own
// character's, else the first with sets. The Suggested pane saves into the same file, so a set saved
// there is on the workbench and on the same unsent bar.

import type { CharacterSnap } from '@shared/characterTypes'
import type { SpellSetFile, SpellSetFiles } from '@shared/spellSetsFile'
import { useModule } from '../../lib/useModule'
import { useSpellSetFileList } from './spellSetFilesStore'
import { useSpellSetsView } from './spellSetsViewPicks'

/** The player's own character first, until another file is picked; a picked file no longer there falls back. */
export function shownFile(files: readonly SpellSetFile[], picked: string | null, me: string | undefined): SpellSetFile | undefined {
  return files.find((f) => f.file === picked) ?? files.find((f) => f.character.toLowerCase() === me) ?? files.at(0)
}

export interface WorkbenchFile {
  reply: SpellSetFiles | null
  files: readonly SpellSetFile[]
  file: SpellSetFile | undefined
}

export function useWorkbenchFile(): WorkbenchFile {
  const reply = useSpellSetFileList()
  const picked = useSpellSetsView().file
  const me = useModule<CharacterSnap>('character')?.character?.name?.toLowerCase()
  const files = reply?.files ?? []
  return { reply, files, file: shownFile(files, picked, me) }
}
