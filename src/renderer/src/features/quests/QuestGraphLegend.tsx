// quests/QuestGraphLegend.tsx — the graph legend (plan D20: "The existing legend is a bit too similar
// and might be hard to tell what is what"). It names every step kind, every state and every faction /
// danger mark in three groups, each drawn with its real look (a small node sample or the mark's icon),
// so no two entries look alike. "Edit colours" opens a picker per mark from the fixed, contrast-checked
// palette, with "Back to defaults"; shapes stay fixed (shared/quests/questLegend.ts).

import { type JSX, useState } from 'react'
import { Box, Button, Stack } from '@mui/material'
import { mixHex } from '@shared/quests/questGraphView'
import { QUEST_LEGEND, QUEST_MARK_DEFAULTS, QUEST_PALETTE, questLegendGroups, type QuestLegendEntry, type QuestMarkColors } from '@shared/quests/questLegend'
import type { QuestColors } from './questColors'
import { resetQuestMarkColors, setQuestMarkColor, useQuestMarkColors } from './questMarkColors'
import { QuestMarkIcon, type QuestMarkIconKind } from './QuestMarkIcons'

const dim = { color: 'text.secondary', fontSize: 12 }
const ICON: Partial<Record<QuestLegendEntry['shape'], QuestMarkIconKind>> = { diamond: 'needs', triangleDown: 'hurts', triangleUp: 'helps', octagon: 'danger', info: 'note' }

/** A small node drawn with the mark's real look. */
function NodeSample({ e, color, c }: { e: QuestLegendEntry; color: string; c: QuestColors }): JSX.Element {
  const base = { position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', width: 34, height: 18, boxSizing: 'border-box', border: '1px solid', borderColor: c.line, borderRadius: '4px', bgcolor: c.paper, fontSize: 9, lineHeight: 1, pr: '3px', flex: 'none', color } as const
  const bar = (bg: string): JSX.Element => <Box component="span" sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: bg }} />
  switch (e.shape) {
    case 'barLeft':
      return <Box component="span" sx={base}>{bar(color)}</Box>
    case 'barCross':
      return <Box component="span" sx={base}>{bar(`repeating-linear-gradient(180deg, ${color} 0 4px, transparent 4px 7px)`)}</Box>
    case 'plain':
      return <Box component="span" sx={{ ...base, borderColor: mixHex(c.paper, color, 0.3) }} />
    case 'dashed':
      return <Box component="span" sx={{ ...base, borderStyle: 'dashed', borderColor: color }} />
    case 'double':
      return <Box component="span" sx={{ ...base, borderColor: color, boxShadow: `inset 0 0 0 2px ${c.ground}, inset 0 0 0 3px ${color}73` }} />
    case 'coin':
      return <Box component="span" sx={{ ...base, borderColor: color }}>¤</Box>
    case 'fill':
      return <Box component="span" sx={{ ...base, bgcolor: mixHex(c.paper, color, 0.14), borderColor: color }}>✓</Box>
    case 'border':
      return <Box component="span" sx={{ ...base, borderColor: color }}>held</Box>
    case 'ring':
      return <Box component="span" sx={{ ...base, boxShadow: `0 0 0 2px ${color}` }}>ready</Box>
    default:
      return <Box component="span" sx={base} />
  }
}

/** A loud mark's node look beside its icon: the bar under a node that lowers a faction, the dashed ring of a danger. */
function LoudSample({ e, color, c }: { e: QuestLegendEntry; color: string; c: QuestColors }): JSX.Element | null {
  if (e.shape !== 'triangleDown' && e.shape !== 'octagon') return null
  const look = e.shape === 'triangleDown' ? { borderBottom: `3px solid ${color}` } : { outline: `2px dashed ${color}`, outlineOffset: '1px' }
  return <Box component="span" aria-hidden sx={{ display: 'inline-block', width: 20, height: 12, boxSizing: 'border-box', border: '1px solid', borderColor: c.line, borderRadius: '3px', bgcolor: c.paper, ml: 0.75, mr: 0.5, verticalAlign: '-2px', ...look }} />
}

function Sample({ e, m, c }: { e: QuestLegendEntry; m: QuestMarkColors; c: QuestColors }): JSX.Element {
  const icon = ICON[e.shape]
  if (icon === undefined) return <NodeSample e={e} color={m[e.id]} c={c} />
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
      {icon === 'needs' ? (
        <>
          <QuestMarkIcon kind="needs" color={m[e.id]} size={13} need="met" />
          <QuestMarkIcon kind="needs" color={m[e.id]} size={13} need="unmet" />
          <QuestMarkIcon kind="needs" color={m[e.id]} size={13} need="unknown" />
        </>
      ) : (
        <QuestMarkIcon kind={icon} color={m[e.id]} size={13} />
      )}
      <LoudSample e={e} color={m[e.id]} c={c} />
    </Box>
  )
}

function Swatches({ e, m }: { e: QuestLegendEntry; m: QuestMarkColors }): JSX.Element {
  return (
    <Box role="radiogroup" aria-label={`Colour for ${e.label}`} sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
      {QUEST_PALETTE.map((p) => {
        const on = m[e.id] === p.hex
        return (
          <Box
            key={p.hex}
            component="button"
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${p.name}${p.hex === QUEST_MARK_DEFAULTS[e.id] ? ' (default)' : ''}`}
            title={p.name}
            data-testid="quest-legend-swatch"
            data-mark={e.id}
            data-hex={p.hex}
            onClick={() => setQuestMarkColor(e.id, p.hex)}
            sx={{ width: 18, height: 18, p: 0, m: 0, borderRadius: '50%', cursor: 'pointer', bgcolor: p.hex, border: '2px solid', borderColor: on ? 'common.white' : 'transparent', outline: on ? '1px solid #000' : 'none', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
          />
        )
      })}
    </Box>
  )
}

function Editor({ m, c }: { m: QuestMarkColors; c: QuestColors }): JSX.Element {
  return (
    <Box data-testid="quest-legend-editor" sx={{ mt: 1, p: 1.25, border: 1, borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper', display: 'grid', gridTemplateColumns: 'max-content max-content 1fr', columnGap: 1.25, rowGap: 0.75, alignItems: 'center', fontSize: 12 }}>
      {QUEST_LEGEND.map((e) => (
        <Box key={e.id} sx={{ display: 'contents' }}>
          <Sample e={e} m={m} c={c} />
          <span>{e.label}</span>
          <Swatches e={e} m={m} />
        </Box>
      ))}
      <Box sx={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 1.5, mt: 0.5 }}>
        <Button size="small" variant="outlined" color="inherit" onClick={resetQuestMarkColors} data-testid="quest-legend-reset" sx={{ textTransform: 'none' }}>
          Back to defaults
        </Button>
        <Box component="span" sx={dim}>Shapes stay fixed so every mark reads without colour too. Kept on this computer.</Box>
      </Box>
    </Box>
  )
}

export function QuestGraphLegend({ zones, colors: c }: { zones: boolean; colors: QuestColors }): JSX.Element {
  const m = useQuestMarkColors()
  const [editing, setEditing] = useState(false)
  return (
    <Box data-testid="quest-legend" sx={{ mt: 0.75, ...dim }}>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 2.5, rowGap: 0.75, alignItems: 'center' }}>
        <span>Left: do first → right: the reward</span>
        {questLegendGroups().map((g) => (
          <Stack key={g.id} direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 1.25, rowGap: 0.5, alignItems: 'center' }} data-group={g.id}>
            <Box component="span" sx={{ fontWeight: 600 }}>{g.title}:</Box>
            {g.entries.map((e) => (
              <Box key={e.id} component="span" title={e.hint} data-testid="quest-legend-entry" data-mark={e.id} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <Sample e={e} m={m} c={c} />
                {e.label}
              </Box>
            ))}
          </Stack>
        ))}
        {zones && (
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <Box component="span" sx={{ display: 'inline-block', width: 34, height: 18, borderRadius: '6px', bgcolor: `${c.blue}1f`, border: `1px solid ${c.blue}80` }} />
            same zone
          </Box>
        )}
        <Button size="small" onClick={() => setEditing((v) => !v)} aria-expanded={editing} data-testid="quest-legend-edit" sx={{ minWidth: 0, py: 0, fontSize: 12, textTransform: 'none' }}>
          {editing ? 'Done editing' : 'Edit colours'}
        </Button>
      </Stack>
      {editing && <Editor m={m} c={c} />}
    </Box>
  )
}
