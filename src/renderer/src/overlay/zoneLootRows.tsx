// zoneLootRows — the Zone & loot overlay's list (owner, mockup revision 7): a section header, a mob
// row indented under it, its drops indented further. A mob's title row is its name, one short tag,
// its level in its con colour, then eye, pin, map marker and clock. Open, it says one quiet line and
// lists its drops: name, slot word, "rare" on a magic item, stats (when Stats is on), the
// times you looted it, and the heart. With Categories off the rows stand in one flat list, and a
// raid, rare or placeholder row carries its kind as a small tag (owner, 2026-11-28). MUI-free.

import type { JSX } from 'react'
import { CON_COLOR_HEX, type ConColor } from '@shared/conColor'
import { itemDisplayName } from '@shared/itemDisplayName'
import { ZONE_LOOT_SECTION_LABEL, type ZoneLootDrop, type ZoneLootFold, type ZoneLootMob } from '@shared/zoneLoot'
import { groupLooted, groupPreview, splitDrops, tieredStats, type TierLens, type ZoneLootGroup } from '@shared/zoneLootStats'
import { slainTag } from '@shared/zoneLootView'
import { useSecondsClock } from '../lib/useSecondsClock'
import { ICONS, IconSlot, RowIcon } from './zoneLootIcons'

const TEXT = '#f2f2f2'
const DIM = 'rgba(255,255,255,0.55)'
const FAINT = 'rgba(255,255,255,0.38)'
const SECTION_TONE: Readonly<Record<ZoneLootFold, string>> = { raid: '#e8b45f', rare: '#c3aef5', ph: '#8ec5ff', trash: FAINT, all: DIM, hidden: FAINT }
const KIND_TONE = { raid: SECTION_TONE.raid, rare: SECTION_TONE.rare, PH: SECTION_TONE.ph } as const
const KIND_ARIA = { raid: 'raid target', rare: 'rare or named', PH: 'placeholder' } as const
const NAME_TONE: Readonly<Record<string, string>> = { raid: '#e8b45f', rare: '#e3dafb', ph: '#cfe4ff', trash: DIM }
const TIER_TONE: Readonly<Record<string, string>> = { S: '#ff7a7a', A: '#ffb36b', B: '#f2d14b', C: '#7fd18b', D: '#8ec5ff', F: '#9aa0a6' }
const TAG_TONE = { plain: FAINT, ph: '#8ec5ff', slain: '#ffb38a', back: '#e8b45f', reveal: '#f2d14b' } as const

/** A fixed tag, or a kill whose respawn counts down in the tag itself (`SlainCountdown`). */
export type RowTag = { text: string; tone: keyof typeof TAG_TONE } | { killedAt: number } | null

/** Everything a row needs that is not the mob itself: the list's state and its handlers. */
export interface RowCtx {
  q: string
  showDrops: boolean
  lens: TierLens | null
  tierMax: number
  counts: ReadonlyMap<string, number>
  wished: ReadonlySet<string>
  openGroups: ReadonlySet<string>
  onToggleGroup: (key: string) => void
  onWish: (d: ZoneLootDrop) => void
}

/** One mob's own state and handlers. */
export interface MobRowState {
  open: boolean
  hit: ConColor | null
  inHidden: boolean
  pinned: boolean
  watched: boolean
  tag: RowTag
  /** The row's kind as a small tag, in the flat list only (`flatTag`); null under the sections. */
  kind: 'raid' | 'rare' | 'PH' | null
  levelColor: ConColor | null
  meta: string
  /** The spawn spot as shown, "(y, x, z)" (`coordText`), or null for a mob with none. */
  spot: string | null
  /** The waypoint copy, or null for a mob with no spawn spot. */
  onCopy: (() => void) | null
  onToggle: () => void
  onHide: () => void
  onPin: () => void
  onWatch: () => void
  /** 0..1 while a reveal runs, so the row fades with its countdown. */
  fade?: number
}

export function SectionHeader({ id, count, closed, onToggle }: { id: ZoneLootFold; count: number; closed: boolean; onToggle: () => void }): JSX.Element {
  return (
    <button
      type="button"
      data-testid="zone-loot-section"
      data-section={id}
      aria-expanded={!closed}
      onClick={onToggle}
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 2,
        display: 'flex',
        gap: 6,
        alignItems: 'center',
        width: '100%',
        boxSizing: 'border-box',
        padding: '5px 8px 3px',
        font: 'inherit',
        fontSize: '0.78em',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        background: 'rgb(18,21,26)',
        color: SECTION_TONE[id],
        border: 'none',
        borderTop: id === 'hidden' ? '1px solid rgba(255,255,255,0.08)' : 'none',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        cursor: 'pointer',
        textAlign: 'left'
      }}
    >
      <span>{closed ? '▸' : '▾'}</span>
      <span style={{ flex: '1 1 auto' }}>{ZONE_LOOT_SECTION_LABEL[id]}</span>
      <span>{count}</span>
    </button>
  )
}

function Stats({ d, ctx }: { d: ZoneLootDrop; ctx: RowCtx }): JSX.Element | null {
  if (!ctx.lens || d.stats.length === 0) return null
  const shown = tieredStats(d.stats, ctx.lens, ctx.tierMax)
  if (shown.length === 0) return null
  return (
    <div data-testid="zone-loot-stats" style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '3px 8px', padding: '0 0 2px 8px', fontSize: '0.84em', color: DIM }}>
      {shown.map((s) => (
        <span key={s.key}>
          <b style={{ color: TIER_TONE[s.tier], fontSize: '0.85em', marginRight: 2 }}>{s.tier}</b>
          {s.key} {s.value}
        </span>
      ))}
    </div>
  )
}

function DropRow({ d, ctx, inGroup }: { d: ZoneLootDrop; ctx: RowCtx; inGroup: boolean }): JSX.Element {
  const hit = ctx.q.trim() !== '' && d.name.toLowerCase().includes(ctx.q.trim().toLowerCase())
  const n = ctx.counts.get(d.key) ?? 0
  const on = ctx.wished.has(d.key)
  const detail = [inGroup || d.slot === undefined ? '' : d.slot.split(' ')[0].toLowerCase(), d.magic ? 'rare' : '']
    .filter((w) => w !== '')
    .join(' · ')
  return (
    <div data-testid="zone-loot-drop" data-item={d.key} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, auto) minmax(0, 1fr) auto auto', columnGap: 6, alignItems: 'baseline', fontSize: '0.92em' }}>
      <span style={{ color: hit ? '#ef9f76' : d.magic ? TEXT : DIM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{itemDisplayName(d.name)}</span>
      <span style={{ color: FAINT, fontSize: '0.86em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{detail}</span>
      <span data-testid="zone-loot-looted" style={{ color: n > 0 ? '#4ccf5a' : FAINT, fontSize: '0.86em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {n > 0 ? `×${String(n)}` : ''}
      </span>
      <RowIcon act="wish" tone="wish" on={on} label={on ? `On your Wish list: ${d.name}` : `Add to your Wish list: ${d.name}`} onClick={() => ctx.onWish(d)}>
        {ICONS.heart}
      </RowIcon>
      {d.stats.length > 0 && <Stats d={d} ctx={ctx} />}
    </div>
  )
}

function GroupRow({ g, gk, ctx }: { g: ZoneLootGroup; gk: string; ctx: RowCtx }): JSX.Element {
  const q = ctx.q.trim().toLowerCase()
  const open = ctx.openGroups.has(gk) || (q !== '' && g.items.some((d) => d.name.toLowerCase().includes(q)))
  const total = groupLooted(g, ctx.counts)
  return (
    <div data-testid="zone-loot-group" style={{ borderTop: '1px dashed rgba(255,255,255,0.08)', paddingTop: 2 }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => ctx.onToggleGroup(gk)}
        style={{ display: 'flex', gap: 6, alignItems: 'baseline', cursor: 'pointer', fontSize: '0.92em', padding: '1px 0', background: 'none', border: 'none', color: 'inherit', font: 'inherit', width: '100%', textAlign: 'left' }}
      >
        <span style={{ width: 8, flexShrink: 0, fontSize: '0.75em', color: FAINT }}>{open ? '▾' : '▸'}</span>
        <span style={{ color: TEXT, whiteSpace: 'nowrap' }}>
          {g.name} {g.items.length}
        </span>
        <span style={{ color: FAINT, fontSize: '0.86em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, flex: '1 1 0' }}>· {groupPreview(g)}…</span>
        {g.guess && (
          <span data-testid="zone-loot-guess" style={{ fontSize: '0.8em', padding: '0 4px', borderRadius: 3, border: '1px solid rgba(242,209,75,0.45)', color: '#f2d14b', whiteSpace: 'nowrap' }}>
            guess
          </span>
        )}
        <span style={{ color: '#4ccf5a', fontSize: '0.86em', fontVariantNumeric: 'tabular-nums' }}>{total > 0 ? `×${String(total)}` : ''}</span>
      </button>
      {open && (
        <div style={{ paddingLeft: 14, display: 'grid', gap: 1 }}>
          {g.items.map((d) => (
            <DropRow key={d.key} d={d} ctx={ctx} inGroup />
          ))}
        </div>
      )}
    </div>
  )
}

/** The closed row's preview: up to three drops (rare ones bold), "+N", then the group names. */
function Preview({ m }: { m: ZoneLootMob }): JSX.Element | null {
  const { singles, groups } = splitDrops(m.drops)
  if (singles.length === 0 && groups.length === 0) return null
  const more = singles.length - 3
  return (
    <div style={PREVIEW}>
      {singles.slice(0, 3).map((d, i) => (
        <span key={d.key}>
          {i > 0 ? ', ' : ''}
          {d.magic ? <b style={{ color: TEXT, fontWeight: 500 }}>{itemDisplayName(d.name)}</b> : itemDisplayName(d.name)}
        </span>
      ))}
      {more > 0 ? ` +${String(more)}` : ''}
      {groups.length > 0 ? `${singles.length > 0 ? ' · ' : ''}${groups.map((g) => g.name).join(', ')}` : ''}
    </div>
  )
}
const PREVIEW: React.CSSProperties = { padding: '0 8px 4px 42px', fontSize: '0.86em', color: DIM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: -2 }

/**
 * The open row's spawn spot, a click that copies its /waypoint (owner, 2026-12-03: "all locations in
 * the app should be copiable /way commands"), the same copy as the row's pin icon. A plain element
 * with no `title` (overlays carry no tooltips, tests/overlayTooltipPolicy.test.mts): the hint is its
 * name. A pinned overlay is click-through, so it answers only while unlocked or in interact mode,
 * as every other control on the row does.
 */
function Spot({ text, onCopy }: { text: string; onCopy: () => void }): JSX.Element {
  const copy = (e: { stopPropagation: () => void }): void => {
    e.stopPropagation()
    onCopy()
  }
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={`Copy /waypoint ${text}`}
      data-testid="zone-loot-spot"
      onClick={copy}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        copy(e)
      }}
      style={SPOT}
    >
      {text}
    </span>
  )
}
const SPOT: React.CSSProperties = { cursor: 'pointer', textDecoration: 'underline dotted', textUnderlineOffset: 2 }

function Detail({ m, s, ctx }: { m: ZoneLootMob; s: MobRowState; ctx: RowCtx }): JSX.Element {
  const { singles, groups } = splitDrops(m.drops)
  const quiet: React.CSSProperties = { fontSize: '0.84em', color: FAINT, lineHeight: 1.4 }
  return (
    <div style={{ padding: '2px 8px 7px 42px', display: 'grid', gap: 3 }}>
      <div data-testid="zone-loot-meta" style={quiet}>
        {s.spot !== null && s.onCopy !== null && (
          <>
            <Spot text={s.spot} onCopy={s.onCopy} />
            {' · '}
          </>
        )}
        {s.meta}
      </div>
      {m.drops.length === 0 && <div style={quiet}>{m.merchant === true ? 'Merchant, no drops.' : 'No drops listed.'}</div>}
      {m.drops.length > 0 && singles.length === 0 && groups.length === 0 && <div style={quiet}>No rare drops.</div>}
      {singles.map((d) => (
        <DropRow key={d.key} d={d} ctx={ctx} inGroup={false} />
      ))}
      {groups.map((g) => (
        <GroupRow key={g.name} g={g} gk={`${m.key}|${g.name}`} ctx={ctx} />
      ))}
    </div>
  )
}

function Icons({ m, s }: { m: ZoneLootMob; s: MobRowState }): JSX.Element {
  return (
    <span style={{ display: 'inline-flex', gap: 2, flexShrink: 0, alignSelf: 'center' }}>
      <RowIcon act="hide" tone="plain" on={s.inHidden} label={s.inHidden ? `Unhide ${m.name}` : `Hide ${m.name}`} onClick={s.onHide}>
        {s.inHidden ? ICONS.eyeOff : ICONS.eye}
      </RowIcon>
      <RowIcon act="pin" tone="pin" on={s.pinned} label={s.pinned ? `Pinned: kept shown, ${m.name}` : `Pin: keep shown, ${m.name}`} onClick={s.onPin}>
        {ICONS.pin}
      </RowIcon>
      {s.onCopy ? (
        <RowIcon act="way" tone="plain" label={`Copy a waypoint to ${m.name}`} onClick={s.onCopy}>
          {ICONS.loc}
        </RowIcon>
      ) : (
        <IconSlot />
      )}
      <RowIcon act="watch" tone="watch" on={s.watched} label={s.watched ? `Watching ${m.name}` : `Watch ${m.name}`} onClick={s.onWatch}>
        {ICONS.clock}
      </RowIcon>
    </span>
  )
}

/**
 * The row's kind words: in the flat list a small box (raid, rare or PH, in its section's colour);
 * a mob a /con called "a rare creature" says "rare" once, in the box when the flat list draws one.
 */
function KindTags({ kind, rareSpawn }: { kind: MobRowState['kind']; rareSpawn: boolean }): JSX.Element {
  const rareAria = 'rare: your /con called it a rare creature'
  return (
    <>
      {kind !== null && (
        <span
          data-testid="zone-loot-kind"
          aria-label={rareSpawn && kind === 'rare' ? rareAria : KIND_ARIA[kind]}
          style={{ fontSize: '0.74em', lineHeight: 1.2, padding: '0 3px', borderRadius: 3, border: `1px solid ${KIND_TONE[kind]}73`, color: KIND_TONE[kind], whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          {kind}
        </span>
      )}
      {rareSpawn && kind !== 'rare' && (
        <span data-testid="zone-loot-rare" aria-label={rareAria} style={{ fontSize: '0.8em', color: SECTION_TONE.rare, whiteSpace: 'nowrap', flexShrink: 0 }}>
          rare
        </span>
      )}
    </>
  )
}

function TagText({ text, tone }: { text: string; tone: keyof typeof TAG_TONE }): JSX.Element {
  const bold = tone === 'ph' || tone === 'back'
  return (
    <span data-testid="zone-loot-tag" style={{ fontSize: '0.8em', color: TAG_TONE[tone], whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums', fontWeight: bold ? 600 : 400 }}>
      {text}
    </span>
  )
}

/**
 * A kill's "back in 4:12", then "may be up". THE CLOCK IS THIS TAG'S OWN (efficiency review,
 * 2026-12-03): it ticks only until the respawn has passed, and redraws this span alone, not the
 * whole list every second for the rest of the zone visit.
 */
function SlainCountdown({ m, killedAt }: { m: ZoneLootMob; killedAt: number }): JSX.Element {
  const until = killedAt + (m.respawnSec ?? 0) * 1000
  const running = Date.now() < until
  const now = useSecondsClock(running)
  // Stopped means the respawn has passed, even when the last tick fell just short of it.
  const t = slainTag(m, killedAt, running ? now : until)
  return <TagText text={t.text} tone={t.back ? 'back' : 'slain'} />
}

function TitleRow({ m, s }: { m: ZoneLootMob; s: MobRowState }): JSX.Element {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={s.open}
      onClick={s.onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          s.onToggle()
        }
      }}
      style={{ display: 'flex', alignItems: 'baseline', gap: 6, padding: '4px 8px 4px 18px', cursor: 'pointer', opacity: m.outOfEra ? 0.6 : 1 }}
    >
      <span style={{ width: 8, flexShrink: 0, fontSize: '0.75em', color: FAINT }}>{s.open ? '▾' : '▸'}</span>
      <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: s.inHidden ? FAINT : NAME_TONE[m.section], fontWeight: m.section === 'raid' ? 600 : 400 }}>
        {m.name}
      </span>
      <KindTags kind={s.kind} rareSpawn={m.rareSpawn === true} />
      {s.tag && ('killedAt' in s.tag ? <SlainCountdown m={m} killedAt={s.tag.killedAt} /> : <TagText text={s.tag.text} tone={s.tag.tone} />)}
      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0, fontSize: '0.95em', color: s.levelColor ? CON_COLOR_HEX[s.levelColor] : DIM }}>{m.level}</span>
      <Icons m={m} s={s} />
    </div>
  )
}

export function MobRow({ m, s, ctx }: { m: ZoneLootMob; s: MobRowState; ctx: RowCtx }): JSX.Element {
  const hit = s.hit === null ? null : CON_COLOR_HEX[s.hit]
  return (
    <div
      data-testid="zone-loot-mob"
      data-k={m.key}
      data-section={m.section}
      data-hit={s.hit ?? undefined}
      style={{
        borderBottom: '1px solid rgba(255,255,255,0.04)',
        ...(hit === null ? {} : { background: `${hit}29`, boxShadow: `inset 0 0 0 1px ${hit}8c` }),
        ...(s.fade === undefined ? {} : { opacity: 0.3 + 0.7 * s.fade })
      }}
    >
      <TitleRow m={m} s={s} />
      {!s.open && ctx.showDrops && m.drops.length > 0 && <Preview m={m} />}
      {s.open && <Detail m={m} s={s} ctx={ctx} />}
    </div>
  )
}
