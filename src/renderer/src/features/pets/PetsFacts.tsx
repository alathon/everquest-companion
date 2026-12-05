// pets/PetsFacts.tsx: the Pet Den's Pet facts and Exaltations sections. Facts: each pet type at
// the tier your level casts (the Pet Guide, rev 201842), and the rules the tab leans on with their
// evidence. Exaltations is "later" (owner, 2026-12-04); its first part, the proc swap list, is in
// Best gear already.

import { useMemo, type JSX } from 'react'
import { Box, Chip, Link, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { petFactRows, PET_RULES, type PetFactRow, type PetRule, type RuleStatus } from '@shared/pets/petRules'
import { wikiPageUrl } from '@shared/wiki'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import type { PetsData } from './usePets'

type FactCol = 'pet' | 'pair' | 'spell' | 'at' | 'level' | 'dmg' | 'delay' | 'dw' | 'dwFrom'
const FACT_SORT: ColumnSortSpec<FactCol> = { keys: ['pet', 'pair', 'spell', 'at', 'level', 'dmg', 'delay', 'dw', 'dwFrom'], initial: null, natural: namesUpNumbersDown<FactCol>(['pet', 'pair', 'spell']) }
const factValue = (r: PetFactRow, k: FactCol): SortValue =>
  k === 'pet' ? r.family.name : k === 'pair' ? r.family.pair.join('/') : k === 'spell' ? r.tier.spell : k === 'at' ? r.tier.at : k === 'level' ? r.tier.petLevel : k === 'dmg' ? r.tier.dmg : k === 'delay' ? r.tier.delay : k === 'dw' ? r.tier.dw : r.family.dualWieldFrom

type RuleCol = 'rule' | 'status' | 'evidence'
const RULE_SORT: ColumnSortSpec<RuleCol> = { keys: ['rule', 'status', 'evidence'], initial: null, natural: namesUpNumbersDown<RuleCol>(['rule', 'status', 'evidence']) }
const ruleValue = (r: PetRule, k: RuleCol): SortValue => (k === 'rule' ? r.rule : k === 'status' ? r.status : r.evidence)
const STATUS_COLOR: Record<RuleStatus, 'success' | 'info' | 'warning' | 'error' | 'default'> = { Verified: 'success', Seen: 'success', Wiki: 'info', 'Game news': 'info', Unknown: 'error' }

function FactsTable({ d }: { d: PetsData }): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.petsFacts, FACT_SORT)
  const rows = useMemo(() => sortByColumn(petFactRows(d.mine, d.level), sort.sort, factValue, (r) => r.family.name), [d.mine, d.level, sort.sort])
  const head = (c: FactCol, label: string, right = false): JSX.Element => (
    <SortHeadCell col={c} state={sort} align={right ? 'right' : 'left'} testid={`pets-facts-sort-${c}`}>{label}</SortHeadCell>
  )
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small" data-testid="pets-facts">
        <TableHead>
          <TableRow>{head('pet', 'Pet')}{head('pair', 'Classes')}{head('spell', 'Spell for your level')}{head('at', 'Cast at', true)}{head('level', 'Pet level', true)}{head('dmg', 'Damage', true)}{head('delay', 'Delay', true)}{head('dw', 'Dual wield', true)}{head('dwFrom', 'Dual wields from', true)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.family.id} selected={d.types.includes(r.family.id)} sx={{ opacity: r.yours ? 1 : 0.7 }}>
              <TableCell>{r.family.name}</TableCell>
              <TableCell>{r.family.pair.join('/')}</TableCell>
              <TableCell sx={{ color: 'text.secondary' }}>{r.tier.spell}</TableCell>
              <TableCell align="right">{r.tier.at}</TableCell>
              <TableCell align="right">{r.tier.petLevel}</TableCell>
              <TableCell align="right">{r.tier.dmg}</TableCell>
              <TableCell align="right">{`${(r.tier.delay / 10).toFixed(1)} s`}</TableCell>
              <TableCell align="right">{r.tier.dw === null ? '?' : `${String(r.tier.dw)}%`}</TableCell>
              <TableCell align="right">{r.family.dualWieldFrom === null ? 'unknown' : `pet level ${String(r.family.dualWieldFrom)}`}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  )
}

function RulesTable(): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.petsRules, RULE_SORT)
  const rows = useMemo(() => sortByColumn(PET_RULES, sort.sort, ruleValue, (r) => r.rule), [sort.sort])
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small" data-testid="pets-rules">
        <TableHead>
          <TableRow>
            <SortHeadCell col="rule" state={sort}>Rule</SortHeadCell>
            <SortHeadCell col="status" state={sort}>How sure</SortHeadCell>
            <SortHeadCell col="evidence" state={sort}>Evidence</SortHeadCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.rule}>
              <TableCell sx={{ maxWidth: 360 }}>{r.rule}</TableCell>
              <TableCell><Chip size="small" variant="outlined" color={STATUS_COLOR[r.status]} label={r.status} /></TableCell>
              <TableCell sx={{ color: 'text.secondary' }}>{r.evidence}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  )
}

export function PetsFacts({ d }: { d: PetsData }): JSX.Element {
  const guide = wikiPageUrl('Pet Guide')
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pets-facts-section">
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Pet facts</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          {'From the wiki '}
          {guide ? <Link href={guide} target="_blank" rel="noreferrer">Pet Guide</Link> : 'Pet Guide'}
          {'. Delay is fixed per pet; only haste lowers it. A pet below its dual wield level uses one hand.'}
        </Typography>
        <FactsTable d={d} />
      </Paper>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Rules the tab leans on</Typography>
        <RulesTable />
      </Paper>
    </Box>
  )
}

export function PetsExaltations(): JSX.Element {
  return (
    <Paper variant="outlined" sx={{ p: 2, maxWidth: 900 }} data-testid="pets-exaltations">
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Exaltations for pet gear (later)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        The best exaltations for each pet item come later, from the socket code the Exaltations tab already has. First part already built: when a pet weapon&apos;s proc needs a higher level than the pet, Best gear lists the Proc Exaltations you own that the pet can fire, and where each is.
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        Missing for the rest: /pet inventory check prints names and +N only, so what sits in each socket of the pet&apos;s items is not known.
      </Typography>
    </Paper>
  )
}
