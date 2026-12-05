// maps/world/WorldMapView.tsx — the Maps tab's World view (plan docs/community/plans/2026-12-03-quest-map.md;
// owner 2026-12-04: "the map would be the main page they go to"). Every zone as a bubble at its spot on
// the classic poster's layout (approximate, not to scale), sized by the plan's open steps with a green arc
// for the ready ones, the zone lines the map packs state, the suggested route with numbered stops from
// where you stand, a side panel, four styles (Painted by default). Lazily loaded: its own chunk.
//
// Doors: a zone's header in the panel (or a double click on its bubble) jumps to the Zone view on that
// zone; a step opens its panel on the Quests tab, with Back to here.

import { useCallback, useMemo, useRef, useState, type JSX } from 'react'
import { Box, GlobalStyles, IconButton, Paper, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import CropFreeIcon from '@mui/icons-material/CropFree'
import { fitWorld, layoutWorld, worldRegions } from '@shared/worldMap/layout'
import { worldLines } from '@shared/worldMap/linePrefs'
import { worldStartOptions } from '@shared/worldMap/panel'
import { buildRoute } from '@shared/worldMap/route'
import { worldKeepClear, worldScene, worldSites, worldWords } from '@shared/worldMap/scene'
import type { Sheet } from '@shared/worldMap/layout'
import { NO_WORLD_FILTER } from '@shared/worldMap/filters'
import fellUrl from '../../../assets/fonts/IMFellEnglish-Regular-latin.woff2'
import handUrl from '../../../assets/fonts/PatrickHandSC-Regular-latin.woff2'
// the fonts' OFL licence texts travel in the build beside them (the bundler emits each as an asset)
import fellLicence from '../../../assets/fonts/OFL-IMFellEnglish.txt?url'
import handLicence from '../../../assets/fonts/OFL-PatrickHandSC.txt?url'
import { useWorldData } from './useWorldData'
import { useWorldLayers } from './useWorldLayers'
import { useWorldFilter } from './useWorldFilter'
import { useFigureSize, useWorldView } from './useWorldView'
import { setWorldPrefs, useWorldPrefs } from './worldPrefs'
import { worldTheme } from './worldTheme'
import { useColorblind } from '../../../lib/useColorblind'
import { placeLabels, type Box as LabelBox } from './worldLabels'
import { paperUrl } from './underBasic'
import { WorldUnderlay } from './WorldUnderlay'
import { WorldLinks, WorldRoute, routePoints } from './WorldLines'
import { WorldZones } from './WorldZones'
import { WorldSheetWords, WorldZoneWords } from './WorldSheet'
import { WorldControls } from './WorldControls'
import { WorldSide } from './WorldSide'

export interface WorldMapProps {
  /** open the Zone view on this zone (a map stem) */
  onJumpZone: (zone: string) => void
  /** open the Quests tab's plan with this step's panel */
  onOpenStep: (key: string) => void
  onOpenLoot: (item: string) => void
  onOpenLeveling: () => void
}

const FONTS = (
  <GlobalStyles
    styles={`@font-face{font-family:"IM Fell English";src:url(${fellUrl}) format("woff2");font-display:swap}@font-face{font-family:"Patrick Hand SC";src:url(${handUrl}) format("woff2");font-display:swap}@keyframes worldFlow{to{stroke-dashoffset:calc(var(--flow) * -4)}}.world-route-flow{animation:worldFlow 2.4s linear infinite}@media (prefers-reduced-motion: reduce){.world-route-flow{animation:none}}`}
  />
)

/** Where the continent names print (42 poster units tall), in layout units. */
function continentBoxes(sh: Sheet, kunark: boolean): LabelBox[] {
  return worldWords(kunark, new Set()).continents.map((c) => {
    const w = c.name.length * 42 * 0.36 * sh.s
    const x = sh.ox + c.at[0] * sh.s
    const y = sh.oy + c.at[1] * sh.s
    return [x - w, y - 36 * sh.s, x + w, y + 6 * sh.s] as const
  })
}

function useStart(here: string | null, has: (z: string) => boolean): [string | null, (z: string) => void] {
  const [picked, setPicked] = useState<string | null>(null)
  const start = picked !== null && has(picked) ? picked : here !== null && has(here) ? here : has('freporte') ? 'freporte' : null
  return [start, setPicked]
}

export default function WorldMapView(p: WorldMapProps): JSX.Element {
  const prefs = useWorldPrefs()
  const d = useWorldData()
  const layers = useWorldLayers(prefs)
  const theme = worldTheme(prefs.style, useColorblind())
  const lines = worldLines(prefs.lines, prefs.style)
  const fig = useRef<HTMLDivElement>(null)
  const size = useFigureSize(fig)
  const [sel, setSel] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const has = useCallback((z: string) => d.net.byId.has(z), [d.net])
  const [start, setStart] = useStart(d.here, has)
  // the layout reads every open step (bubbles keep their size and spot); the filters decide what they count
  const { counts, all, kinds, ...fl } = useWorldFilter(d, prefs.filter, layers.wish)
  const ids = useMemo(() => d.net.zones.map((z) => z.id), [d.net])
  const kunark = useMemo(() => d.net.zones.some((z) => z.kunark), [d.net])
  const layout = useMemo(() => layoutWorld({ ids, count: (id) => all.get(id)?.n ?? 0, w: Math.max(size.w, 320), h: Math.max(size.h, 320), scale: theme.bubbleScale, kunark }), [ids, all, size, theme.bubbleScale, kunark])
  const fit = useMemo(() => fitWorld(Math.max(size.w, 320), Math.max(size.h, 320), layout), [size, layout])
  const vp = useWorldView(fig, fit, { pick: setSel, jump: p.onJumpZone }, `${String(Math.round(size.w))}x${String(Math.round(size.h))}`)
  const k = vp.view.k
  const regions = useMemo(() => worldRegions(ids, d.net.adj, (id) => d.net.byId.get(id)?.kunark === true), [ids, d.net])
  const route = useMemo(() => (prefs.route && d.linked && start !== null ? buildRoute({ steps: fl.steps, adj: d.net.adj, start, mode: prefs.mode, open: has }) : null), [prefs.route, prefs.mode, d.linked, fl.steps, d.net, start, has])
  const scene = useMemo(() => worldScene({ net: d.net, layout, counts, regions, route, sel, hover, start, k, dim: fl.dim, ...(layers.wish === undefined ? {} : { wish: layers.wish }), ...(layers.level === undefined ? {} : { level: layers.level }) }), [d.net, layout, counts, regions, route, sel, hover, start, k, fl.dim, layers.wish, layers.level])
  const reserved = useMemo(() => continentBoxes(layout.sheet, kunark), [layout, kunark])
  const labels = useMemo(() => placeLabels(layout.pos, { bigs: scene.bigs, minors: scene.minors, fs: (theme.labelSize * Math.min(Math.max(k, 0.6), 1.25)) / k, k, reserved }), [layout, scene, theme.labelSize, k, reserved])
  const sites = useMemo(() => worldSites(d.net, layout), [d.net, layout])
  const clear = useMemo(() => worldKeepClear(d.net, layout, all), [d.net, layout, all])
  const shown = useMemo(() => new Set(ids), [ids])
  const options = useMemo(() => worldStartOptions(d.net, counts), [d.net, counts])
  const routeD = useMemo(() => (route === null ? '' : routePoints(route.stops, layout.pos)), [route, layout])
  const sizeKey = `${String(Math.round(size.w))}x${String(Math.round(size.h))}`
  const underKeys = useMemo(() => ({ land: `${String(ids.length)}|${String(kunark)}`, size: sizeKey, bubbles: [...all].map(([z, c]) => `${z}${String(c.n)}`).join(',') }), [ids, kunark, sizeKey, all])
  const onHover = (e: React.PointerEvent): void => {
    const g = (e.target as Element).closest('[data-z]')
    const z = g === null ? null : g.getAttribute('data-z')
    if (z !== hover) setHover(z)
  }
  const v = vp.view
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, flexGrow: 1, minHeight: 0 }} data-testid="world-map" data-font-licences={`${fellLicence} ${handLicence}`}>
      {FONTS}
      <WorldControls options={options} start={start} here={d.here} onStart={setStart} filters={{ plan: d.plan, questName: d.questName, kinds, levelOf: layers.levelOf }} />
      <Box sx={{ flexGrow: 1, minHeight: 360, display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) 360px' }, gap: 1 }}>
        <Paper
          variant="outlined"
          ref={fig}
          data-testid="world-figure"
          data-style={prefs.style}
          onPointerMove={onHover}
          onPointerLeave={() => setHover(null)}
          sx={{ position: 'relative', overflow: 'hidden', minHeight: 360, touchAction: 'none', cursor: vp.dragging ? 'grabbing' : 'grab', bgcolor: theme.bg, backgroundImage: prefs.style === 'parch' ? `url(${paperUrl()})` : 'none', backgroundSize: 'cover' }}
        >
          <WorldUnderlay style={prefs.style} layout={layout} keys={underKeys} sites={sites} clear={clear} kunark={kunark} view={v} />
          <svg role="img" aria-label="Zones of Norrath linked by zone lines" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}>
            <defs>
              <radialGradient id="world-shine" cx="35%" cy="30%" r="65%">
                <stop offset="0" stopColor="#fff" stopOpacity={0.1} />
                <stop offset="1" stopColor="#fff" stopOpacity={0} />
              </radialGradient>
            </defs>
            <g transform={`translate(${v.x.toFixed(1)},${v.y.toFixed(1)}) scale(${k.toFixed(4)})`}>
              <WorldSheetWords sheet={layout.sheet} theme={theme} kunark={kunark} shown={shown} />
              <WorldLinks links={d.net.links} pos={layout.pos} k={k} line={lines.links} theme={theme} hover={hover} />
              {prefs.route && <WorldRoute d={routeD} k={k} line={lines.route} theme={theme} dim={hover !== null} />}
              <WorldZones zones={scene.zones} k={k} theme={theme} routeColor={lines.route.color} />
              <WorldZoneWords texts={labels.texts} leaders={labels.leaders} theme={theme} k={k} hovering={hover !== null} />
            </g>
          </svg>
          <Typography variant="caption" data-world-ui sx={{ position: 'absolute', left: 10, bottom: 8, px: 1, py: 0.25, borderRadius: 1, bgcolor: theme.light ? 'rgba(247,240,224,.85)' : 'rgba(15,17,21,.75)', color: theme.light ? '#4a3b26' : 'text.secondary' }}>
            Approximate map, not to scale · dashed: dock or portal{layers.level !== undefined && layers.levelOf !== null ? ` · rings: your level ${String(layers.levelOf)}` : ''}
          </Typography>
          <Box data-world-ui sx={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <IconButton size="small" onClick={() => vp.zoomBy(1.3)} aria-label="Zoom in" data-testid="world-zoom-in" sx={{ bgcolor: 'background.paper' }}>
              <AddIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" onClick={() => vp.zoomBy(1 / 1.3)} aria-label="Zoom out" data-testid="world-zoom-out" sx={{ bgcolor: 'background.paper' }}>
              <RemoveIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" onClick={() => vp.setView(fit)} aria-label="Fit all" data-testid="world-fit" sx={{ bgcolor: 'background.paper' }}>
              <CropFreeIcon fontSize="small" />
            </IconButton>
          </Box>
        </Paper>
        <Paper variant="outlined" sx={{ overflow: 'auto', p: 1.75, minHeight: 0, maxHeight: { md: '100%' } }} aria-live="polite">
          <WorldSide
            net={d.net}
            linked={d.linked}
            steps={fl.steps}
            {...(fl.on ? { filtered: { of: d.steps.length, onClear: () => setWorldPrefs({ filter: NO_WORLD_FILTER }) } } : {})}
            counts={counts}
            regions={regions}
            plan={d.plan}
            questName={d.questName}
            route={route}
            mode={prefs.mode}
            start={start}
            sel={sel}
            {...(layers.wish === undefined ? {} : { wish: layers.wish })}
            {...(layers.level === undefined ? {} : { level: layers.level })}
            onSel={setSel}
            onStart={setStart}
            onJump={p.onJumpZone}
            onOpenStep={p.onOpenStep}
            onOpenItem={p.onOpenLoot}
            onOpenLeveling={p.onOpenLeveling}
          />
        </Paper>
      </Box>
    </Box>
  )
}
