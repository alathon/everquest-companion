// macros/Finders.tsx — the look-ups under a macro's command lines: Find a spell (its id), Find a
// command (the command and how it is written) and Find an AA (its Activation ID). One is open at
// a time; what is picked goes into the command line last used (fork #11, fork #12).

import { type JSX, type ReactNode, useMemo, useState } from 'react'
import { Button, Stack } from '@mui/material'
import { type AaActivation, aaActivations, findActivations } from '@shared/macros/aaActivations'
import { type CommandGroup, MACRO_COMMANDS, type MacroCommand, findCommands } from '@shared/macros/commands'
import { SearchField } from '../../lib/SearchField'
import { Tooltip } from '../../lib/Tooltip'
import { Quiet } from './macroParts'
import { AaRows, CommandRows, GroupChips } from './referenceParts'
import { type FinderProps, SpellFinderBody } from './SpellFinder'

type Open = 'spell' | 'command' | 'aa'

interface FindersProps {
  canInsert: boolean
  onSpell: (id: number) => void
  onCommand: (command: MacroCommand) => void
  onAa: (aa: AaActivation) => void
}

const LIST_HEIGHT = 240
const PICK_TITLE = 'Put it in the command line'

interface ShellProps {
  search: ReactNode
  onClose: () => void
  /** `<name>` gives `<name>-finder` on the shell and `<name>-close` on its button. */
  testid: string
  children: ReactNode
}

function FinderShell({ search, onClose, testid, children }: ShellProps): JSX.Element {
  return (
    <Stack spacing={0.75} data-testid={`${testid}-finder`}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        {search}
        <Button size="small" onClick={onClose} data-testid={`${testid}-close`}>
          Close
        </Button>
      </Stack>
      {children}
    </Stack>
  )
}

function CommandFinderBody({ canInsert, onPick, onClose }: { canInsert: boolean; onPick: (c: MacroCommand) => void; onClose: () => void }): JSX.Element {
  const [text, setText] = useState('')
  const [group, setGroup] = useState<CommandGroup | null>(null)
  const rows = findCommands(MACRO_COMMANDS, text, group)
  return (
    <FinderShell
      onClose={onClose}
      testid="macro-command"
      search={
        <SearchField
          query={text}
          onChange={setText}
          placeholder="Command or what it does"
          testid="macro-command-search"
          clearTestid="macro-command-search-clear"
          ariaLabel="Find a command"
          clearLabel="Clear the command search"
          sx={{ flexGrow: 1 }}
        />
      }
    >
      <GroupChips group={group} onGroup={setGroup} />
      {!canInsert && <Quiet testid="macro-command-status">Click a command line first.</Quiet>}
      {rows.length === 0 && <Quiet testid="macro-command-none">No command matches. In game, /help normal lists every command.</Quiet>}
      <CommandRows rows={rows} onPick={canInsert ? onPick : null} maxHeight={LIST_HEIGHT} pickTitle={PICK_TITLE} />
    </FinderShell>
  )
}

function AaFinderBody({ canInsert, onPick, onClose }: { canInsert: boolean; onPick: (a: AaActivation) => void; onClose: () => void }): JSX.Element {
  const [text, setText] = useState('')
  const all = useMemo(() => aaActivations(), [])
  const rows = findActivations(all, text)
  return (
    <FinderShell
      onClose={onClose}
      testid="macro-aa"
      search={
        <SearchField
          query={text}
          onChange={setText}
          placeholder="AA name or class"
          testid="macro-aa-search"
          clearTestid="macro-aa-search-clear"
          ariaLabel="Find an AA"
          clearLabel="Clear the AA search"
          sx={{ flexGrow: 1 }}
        />
      }
    >
      {!canInsert && <Quiet testid="macro-aa-status">Click a command line first.</Quiet>}
      {rows.length === 0 && <Quiet testid="macro-aa-none">No activated AA matches.</Quiet>}
      <AaRows rows={rows} onPick={canInsert ? onPick : null} maxHeight={LIST_HEIGHT} pickTitle={PICK_TITLE} />
    </FinderShell>
  )
}

function OpenButton({ label, title, testid, onOpen }: { label: string; title: string; testid: string; onOpen: () => void }): JSX.Element {
  return (
    <Tooltip title={title}>
      <Button
        size="small"
        variant="outlined"
        // Keeps the caret where it is in the command line while the button is clicked.
        onMouseDown={(e) => {
          e.preventDefault()
        }}
        onClick={onOpen}
        data-testid={testid}
      >
        {label}
      </Button>
    </Tooltip>
  )
}

export function Finders({ canInsert, onSpell, onCommand, onAa }: FindersProps): JSX.Element {
  const [open, setOpen] = useState<Open | null>(null)
  const close = (): void => {
    setOpen(null)
  }
  const spell: FinderProps = { canInsert, onPick: onSpell }
  if (open === 'spell') return <SpellFinderBody {...spell} onClose={close} />
  if (open === 'command') return <CommandFinderBody canInsert={canInsert} onPick={onCommand} onClose={close} />
  if (open === 'aa') return <AaFinderBody canInsert={canInsert} onPick={onAa} onClose={close} />
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <OpenButton
        label="Find a command"
        title="Look up a command and how it is written, and put it in."
        testid="macro-command-open"
        onOpen={() => {
          setOpen('command')
        }}
      />
      <OpenButton
        label="Find a spell"
        title="Look up a spell by name and put its id in."
        testid="macro-spell-open"
        onOpen={() => {
          setOpen('spell')
        }}
      />
      <OpenButton
        label="Find an AA"
        title="Look up an activated AA and put in /alt act with its id."
        testid="macro-aa-open"
        onOpen={() => {
          setOpen('aa')
        }}
      />
    </Stack>
  )
}
