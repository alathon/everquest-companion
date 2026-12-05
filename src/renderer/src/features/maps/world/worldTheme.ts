// maps/world/worldTheme.ts — each style's palette for the SVG layer (bubbles, dots, labels, badges). The
// route's and the links' colours, glow, width and type are the player's (shared/worldMap/linePrefs.ts);
// what stays here is each style's casing behind them, so a line reads on every ground.

import type { WorldStyle } from '@shared/worldMap/linePrefs'
import type { ZoneFit } from '@shared/zoneLevels'
// Relative, not `@shared/*`: a node test imports this file (tests/goodBad.test.mts).
import { GOOD_BAD_COLORBLIND, GOOD_BAD_COLORBLIND_LIGHT } from '../../../../../shared/goodBad'

export interface WorldTheme {
  /** the figure's background (the sea round the underlay) */
  bg: string
  /** text halo, dot rings */
  halo: string
  ink: string
  dim: string
  /** the ring behind the ready arc, and the arc */
  track: string
  ready: string
  bub: string
  /** how much of the region colour tints a bubble (percent) */
  mix: number
  /** a bubble's rim; absent = the region colour */
  rim?: string
  shine: boolean
  count: string
  minor: string
  minorLit: string
  minorTxt: string
  badge: string
  badgeTxt: string
  badgeStroke: string
  /** the dark casing under the route */
  routeCase: string
  routeCaseOp: number
  /** the faint casing under the links, and how see-through the links are */
  linkCase: string
  linkCaseOp: number
  linkOp: number
  /** label fonts and the zone-name size in screen pixels */
  font: string
  labelSize: number
  seaFont: string
  seaFill: string
  contFont: string
  contFill: string
  contOp: number
  /** bubble size factor (Ink's are smaller, ink-rimmed: owner, PoC review) */
  bubbleScale: number
  /** dot ring colour (Painted and Ink ring their dots so they read on any ground) */
  dotRing?: string
  /** Ink draws towns and dungeons as little pictures */
  icons: boolean
  light: boolean
  /** the Where to level ring per fit (the Leveling tab's chip colours) */
  fit: Readonly<Record<ZoneFit, string>>
  /** the best-zone badge behind its dark star text */
  best: string
}

const UI = 'Inter, "Segoe UI", Roboto, system-ui, sans-serif'
const FELL = '"IM Fell English", Georgia, "Times New Roman", serif'
const HAND = '"Patrick Hand SC", "Segoe Print", "Comic Sans MS", cursive'

const dark: WorldTheme = {
  bg: '#0b0e13', halo: '#0f1115', ink: '#e8e6e1', dim: '#9aa0ab', track: '#2f3542', ready: '#5fbf72', bub: '#171a21', mix: 22, shine: true,
  count: '#f4f1ea', minor: '#5a6170', minorLit: '#c9ccd3', minorTxt: '#8a909c', badge: '#d9b25f', badgeTxt: '#15130d', badgeStroke: '#0f1115',
  routeCase: '#0b0d10', routeCaseOp: 0.85, linkCase: '#0b0d10', linkCaseOp: 0.5, linkOp: 0.75, font: UI, labelSize: 13, seaFont: UI,
  seaFill: '#7d90a3', contFont: UI, contFill: '#d8dccf', contOp: 0.13, bubbleScale: 1, icons: false, light: false,
  fit: { even: '#5fbf72', hard: '#e0a94a', green: '#9aa0ab', deadly: '#e07a6a' }, best: '#5fbf72'
}

export const WORLD_THEMES: Readonly<Record<WorldStyle, WorldTheme>> = {
  dark,
  paint: {
    ...dark,
    bg: '#244258', halo: '#14171c', ready: '#6fd47f', mix: 18, minor: '#f2e6c8', minorLit: '#ffffff', minorTxt: '#f2f2ee', badge: '#ffc83d',
    badgeStroke: '#14171c', routeCase: '#14171c', routeCaseOp: 0.9, linkCase: '#14171c', linkCaseOp: 0.35, linkOp: 0.55, dotRing: '#14171c',
    seaFont: FELL, seaFill: '#d8e6ec', contFont: FELL, contFill: '#f4efe2', contOp: 0.9
  },
  parch: {
    ...dark,
    bg: '#e6d2a3', halo: '#efe2c0', ink: '#2a1f12', dim: '#6b5a40', track: '#d6c39a', ready: '#2f8a43', bub: '#f7eed6', mix: 26, count: '#2a1f12',
    minor: '#7d6a4a', minorLit: '#3b2e1e', minorTxt: '#5c4c34', badge: '#b3401a', badgeTxt: '#fff6e6', badgeStroke: '#5a3d10', routeCase: '#f3e7c8',
    routeCaseOp: 0.85, linkCase: '#efe2c0', linkCaseOp: 0.6, linkOp: 0.8, font: FELL, labelSize: 14, seaFont: FELL, seaFill: '#33464e',
    contFont: FELL, contFill: '#2a1f12', contOp: 0.85, light: true
  },
  ink: {
    ...dark,
    bg: '#f7f4ec', halo: '#f7f4ec', ink: '#1d1a16', dim: '#5c5548', track: '#ddd6c6', ready: '#4f7a4a', bub: '#ffffff', mix: 0, rim: '#1d1a16',
    shine: false, count: '#1d1a16', minor: '#3d6b7a', minorLit: '#1f4552', minorTxt: '#3d362c', badge: '#8a3b1e', badgeTxt: '#ffffff',
    badgeStroke: '#1d1a16', routeCase: '#f7f4ec', routeCaseOp: 1, linkCase: '#f7f4ec', linkCaseOp: 1, linkOp: 1, font: HAND, labelSize: 16,
    seaFont: HAND, seaFill: '#1d1a16', contFont: HAND, contFill: '#1d1a16', contOp: 1, bubbleScale: 0.8, dotRing: '#f7f4ec', icons: true, light: true
  }
}

/**
 * COLORBLIND-FRIENDLY COLOURS (Preferences > Appearance; shared/goodBad.ts): the good / bad marks of
 * every style in the Okabe-Ito set. The ready arc and the on-level ring are blue, a reach is the
 * caution colour, deadly is the bad one; a light ground (Parchment, Ink) takes the set made for paper.
 * Everything else about a style is unchanged, and so is every style with the switch off.
 */
function colorblindTheme(t: WorldTheme): WorldTheme {
  const p = t.light ? GOOD_BAD_COLORBLIND_LIGHT : GOOD_BAD_COLORBLIND
  return { ...t, ready: p.good, fit: { ...t.fit, even: p.good, hard: p.warn, deadly: p.bad }, best: GOOD_BAD_COLORBLIND.good }
}

export const WORLD_THEMES_COLORBLIND: Readonly<Record<WorldStyle, WorldTheme>> = {
  dark: colorblindTheme(WORLD_THEMES.dark),
  paint: colorblindTheme(WORLD_THEMES.paint),
  parch: colorblindTheme(WORLD_THEMES.parch),
  ink: colorblindTheme(WORLD_THEMES.ink)
}

/** A style's palette in the player's look. */
export function worldTheme(style: WorldStyle, colorblind: boolean): WorldTheme {
  return (colorblind ? WORLD_THEMES_COLORBLIND : WORLD_THEMES)[style]
}
