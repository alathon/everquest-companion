// maps/world/WorldLineSettings.tsx — the World map's line settings (owner, 2026-12-04: "allow users to
// change the COLOR and glow and width and TYPE of line in a settings area for this"). A popover from the
// controls row: the route and the zone links, each with a colour (the browser's own picker, as the cursor
// ring's), glow, width and line type, for the style on screen (each style keeps its own: a colour that
// reads on Painted may not on Parchment), and Reset to style defaults. Applies live: lines are SVG.

import { type JSX } from 'react'
import { Box, Button, MenuItem, Popover, Slider, Stack, TextField, Typography } from '@mui/material'
import {
  LINE_TYPES,
  LINE_TYPE_LABEL,
  WIDTH_RANGE,
  WORLD_STYLE_LABEL,
  resetWorldLines,
  setWorldLine,
  worldLines,
  type LineStyle,
  type LineType,
  type WorldLine
} from '@shared/worldMap/linePrefs'
import { setWorldPrefs, useWorldPrefs } from './worldPrefs'

const LINE_LABEL: Readonly<Record<WorldLine, string>> = { route: 'Route', links: 'Zone links' }

function LineRow({ line, value, onChange }: { line: WorldLine; value: LineStyle; onChange: (patch: Partial<LineStyle>) => void }): JSX.Element {
  const [lo, hi] = WIDTH_RANGE[line]
  const id = `world-line-${line}-color`
  return (
    <Box data-testid={`world-line-${line}`} sx={{ display: 'grid', gridTemplateColumns: '70px 1fr', columnGap: 1.5, rowGap: 0.5, alignItems: 'center' }}>
      <Typography sx={{ gridColumn: '1 / -1', fontWeight: 600, fontSize: 13 }}>{LINE_LABEL[line]}</Typography>
      <Typography component="label" htmlFor={id} variant="caption" sx={{ color: 'text.secondary' }}>
        Colour
      </Typography>
      <input id={id} type="color" data-testid={`world-line-${line}-color`} value={value.color} onChange={(e) => onChange({ color: e.target.value })} style={{ width: 56, height: 26, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Glow
      </Typography>
      <Slider size="small" min={0} max={100} step={5} value={value.glow} onChange={(_e, v) => onChange({ glow: v })} aria-label={`${LINE_LABEL[line]} glow`} data-testid={`world-line-${line}-glow`} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Width
      </Typography>
      <Slider size="small" min={lo} max={hi} step={0.1} value={value.width} onChange={(_e, v) => onChange({ width: v })} aria-label={`${LINE_LABEL[line]} width`} data-testid={`world-line-${line}-width`} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Type
      </Typography>
      <TextField select size="small" value={value.type} onChange={(e) => onChange({ type: e.target.value as LineType })} slotProps={{ htmlInput: { 'data-testid': `world-line-${line}-type` } }} sx={{ maxWidth: 160 }}>
        {LINE_TYPES.map((t) => (
          <MenuItem key={t} value={t}>
            {LINE_TYPE_LABEL[t]}
          </MenuItem>
        ))}
      </TextField>
    </Box>
  )
}

export function WorldLineSettings({ anchor, onClose }: { anchor: HTMLElement | null; onClose: () => void }): JSX.Element {
  const prefs = useWorldPrefs()
  const lines = worldLines(prefs.lines, prefs.style)
  const set = (line: WorldLine) => (patch: Partial<LineStyle>) => setWorldPrefs({ lines: setWorldLine(prefs.lines, prefs.style, line, patch) })
  return (
    <Popover open={anchor !== null} anchorEl={anchor} onClose={onClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
      <Stack spacing={1.5} sx={{ p: 2, width: 300 }} data-testid="world-line-settings">
        <Typography sx={{ fontWeight: 700 }}>Map settings · {WORLD_STYLE_LABEL[prefs.style]}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', mt: -1 }}>
          Each map style keeps its own lines.
        </Typography>
        <LineRow line="route" value={lines.route} onChange={set('route')} />
        <LineRow line="links" value={lines.links} onChange={set('links')} />
        <Button size="small" color="inherit" onClick={() => setWorldPrefs({ lines: resetWorldLines(prefs.lines, prefs.style) })} data-testid="world-line-reset">
          Reset to style defaults
        </Button>
      </Stack>
    </Popover>
  )
}
