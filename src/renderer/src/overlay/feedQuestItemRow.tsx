// feedQuestItemRow — one quest item line in the Event log (owner, relayed 2026-12-02: the loot warning
// is "a message in the Event log"). The main window's watcher writes the line (shared/quests/
// questItemLog.ts); this draws it like the feed's own rows: a glyph and the left edge in the alert's
// colour, the time, the line, and the quest it is for. No hover card: the line says it all. An epic keep
// list line (2026-12-04) links its epic's quest page on the wiki while the overlay is unlocked, the way
// the feed's own quest rows link theirs.
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import type { JSX } from 'react'
import type { QuestItemLogEntry } from '@shared/quests/questItemLog'
import { wikiPageUrl } from '@shared/wiki'
import { formatTime } from '../lib/formatDate'

export function QuestItemFeedRow({ q, interactive = false }: { q: QuestItemLogEntry; interactive?: boolean }): JSX.Element {
  const href = interactive && q.page !== undefined ? wikiPageUrl(q.page) : undefined
  return (
    <div
      data-testid="feed-quest-item"
      data-signal={q.signal}
      style={{
        display: 'flex',
        gap: 6,
        alignItems: 'baseline',
        padding: '3px 4px',
        borderLeft: `2px solid ${q.color}`,
        marginBottom: 2,
        background: 'rgba(255,255,255,0.04)',
        borderRadius: 3,
        fontSize: 11,
        lineHeight: 1.3
      }}
    >
      <span style={{ color: q.color, flexShrink: 0, width: 10, textAlign: 'center', fontWeight: 700 }}>◆</span>
      <span style={{ color: 'rgba(255,255,255,0.45)', flexShrink: 0, fontVariantNumeric: 'tabular-nums', fontSize: 10 }}>{formatTime(q.ts)}</span>
      <span style={{ flexGrow: 1, minWidth: 0 }}>
        <span style={{ color: q.color, fontWeight: 600 }}>{q.line}</span>
        {q.quest !== '' && href === undefined && <span style={{ color: 'rgba(255,255,255,0.6)', marginLeft: 5 }}>{`for ${q.quest}`}</span>}
        {q.quest !== '' && href !== undefined && (
          <span style={{ color: 'rgba(255,255,255,0.6)', marginLeft: 5 }}>
            {'for '}
            <a data-testid="feed-quest-item-link" href={href} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
              {q.quest}
            </a>
          </span>
        )}
      </span>
    </div>
  )
}
