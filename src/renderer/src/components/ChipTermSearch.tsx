// ChipTermSearch — THE "search for several words" box (fork PR #24, owner 2026-12-05;
// requirements/loot-search.md). Type a word, press Enter (or type a comma) and it becomes a chip
// with an x; with two or more words a small Any / All switch says how they combine. It is the token
// filter of GitHub's and Jira's filter bars, built from this app's own pieces: the chips-in-the-field
// look of ChipMultiSelect (its closed-list sibling; here the words are typed, not picked) and the
// small exclusive ToggleButtonGroup the Loot toolbar already draws (LootChrome's LootSourceToggle).
//
// ONE WORD IS A PLAIN SEARCH BOX. The text still in the box is a word too (`searchWords`), so typing
// filters at once with no Enter, the box looks as it always did, and the switch stays hidden until
// a second word exists (owner: "space is limited so if we can keep it smaller do it"). Words are
// plain parts of a name in any case, never patterns (shared/searchTerms.ts). A comma splits, so the
// rare item name that holds one ("Chapter I, The Scatter Sky") is found by either half.
//
// "Condition" is the word on screen for one of them (owner: "what are AND OR called in programming,
// conditions right?").
//
// NO POPPER. The Loot toolbar mounts none (JOS-127, LootChrome's header), so the switch says what it
// does in native `title`s, and with no options the Autocomplete never opens a list.

import type { JSX } from 'react'
import { Autocomplete, type AutocompleteChangeReason, Chip, Stack, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { MAX_SEARCH_TERMS, addTerms, searchWords, type MatchMode, type TermSearch } from '../../../shared/searchTerms'

export interface ChipTermSearchProps {
  value: TermSearch
  onChange: (next: TermSearch) => void
  label: string
  /** Shown in the empty box before the first chip (default: how to make one). With chips there is
   *  no placeholder: beside them it would only show cut off, and the chips already show the way. */
  placeholder?: string
  /** The longest one word may be (a stored search keeps 80). */
  maxLength?: number
  /** The box's floor; it grows with its chips. */
  minWidth?: number
  /** Fill the row (a form field) rather than size to the chips (a toolbar). */
  fullWidth?: boolean
  /** On the text input; the switch gets `<testId>-mode`. */
  testId?: string
}

const NO_OPTIONS: string[] = []
const FIRST_HINT = 'Enter adds a condition'
/** At the cap Enter does nothing, so the box says why when hovered. */
const FULL_HINT = `${String(MAX_SEARCH_TERMS)} conditions at most`

/** The box after typing `text`: a comma makes the words before it chips and the rest stays typed;
 *  at the cap a comma is only a character. */
export function typedInto(value: TermSearch, text: string): TermSearch {
  if (value.terms.length >= MAX_SEARCH_TERMS || !text.includes(',')) return { ...value, text }
  const parts = text.split(',')
  const rest = (parts.pop() ?? '').trimStart()
  return { ...value, terms: addTerms(value.terms, parts), text: rest }
}

/** The box after MUI changes its chips: Enter makes the typed text a chip (not at the cap, and a
 *  repeat only empties the box), an x or Backspace takes one off, the clear button empties it all. */
export function chipsChanged(value: TermSearch, next: string[], reason: AutocompleteChangeReason): TermSearch {
  if (reason !== 'createOption') return { ...value, terms: next, text: reason === 'clear' ? '' : value.text }
  return value.terms.length >= MAX_SEARCH_TERMS ? value : { ...value, terms: addTerms(value.terms, [value.text]), text: '' }
}

/** Any / All, shown only with two or more words. Clicking the pressed one keeps it (MUI's null). */
function MatchToggle({ mode, onMode, testId }: { mode: MatchMode; onMode: (m: MatchMode) => void; testId?: string }): JSX.Element {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={mode}
      onChange={(_e, v: MatchMode | null) => {
        if (v !== null) onMode(v)
      }}
      aria-label="Match"
      data-testid={testId === undefined ? undefined : `${testId}-mode`}
    >
      <ToggleButton value="any" title="Match any condition">Any</ToggleButton>
      <ToggleButton value="all" title="Match all conditions">All</ToggleButton>
    </ToggleButtonGroup>
  )
}

export function ChipTermSearch({ value, onChange, label, placeholder, maxLength, minWidth = 260, fullWidth, testId }: ChipTermSearchProps): JSX.Element {
  const chipped = value.terms.length > 0
  const full = value.terms.length >= MAX_SEARCH_TERMS
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Autocomplete
        multiple
        freeSolo
        size="small"
        options={NO_OPTIONS}
        value={value.terms}
        inputValue={value.text}
        // Only typing is read here. MUI also reports the box emptied after a chip is added or the
        // clear button pressed, in the same event as onChange, which handles both.
        onInputChange={(_e, text, reason) => {
          if (reason === 'input') onChange(typedInto(value, text))
        }}
        onChange={(_e, next, reason) => onChange(chipsChanged(value, next, reason))}
        // Keyed by the word (chips are unique), not by position.
        renderValue={(terms, getItemProps) =>
          terms.map((term, index) => {
            const { key: _position, ...item } = getItemProps({ index })
            return <Chip {...item} key={term} size="small" label={term} />
          })
        }
        sx={fullWidth === true ? { minWidth, flex: 1 } : { minWidth }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={label}
            placeholder={chipped ? undefined : (placeholder ?? FIRST_HINT)}
            slotProps={{
              ...params.slotProps,
              htmlInput: { ...params.slotProps.htmlInput, maxLength, title: full ? FULL_HINT : undefined, 'data-testid': testId }
            }}
          />
        )}
      />
      {searchWords(value).length > 1 && <MatchToggle mode={value.mode} onMode={(mode) => onChange({ ...value, mode })} testId={testId} />}
    </Stack>
  )
}

export default ChipTermSearch
