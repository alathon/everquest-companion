// quests/QuestWikiGuide.tsx — the "Wiki guide" view of a quest page (owner, 2026-12-05: "please add in a
// button or tab or section a user can see the wiki guide"): the page's own text from the committed cache,
// in the quest page's card, under the credit the wiki's licence asks for (Malkil: "as long as it's
// attributed"). Built from the shared pieces any tab can use: lib/WikiCredit.tsx and lib/WikiTextView.tsx
// over shared/wikiText/. This file adds only what the Quests tab already links: a quest in the catalog
// opens its page here (NameLink, as the tab's other quest names), an item the quest data knows shows the
// app's item card (KnownItemTooltip, as every item name in the tab).

import { type JSX, type ReactNode, useCallback, useMemo } from 'react'
import { Box, Typography } from '@mui/material'
import type { WikiRun } from '@shared/wikiText/wikiTextTypes'
import { wikiTextBlocks } from '@shared/wikiText/wikiTextBlocks'
import { wikiTextCredit } from '@shared/wikiText/wikiTextCredit'
import { QUEST_GUIDE_CHANGED, QUEST_GUIDE_OPTIONS } from '@shared/quests/questGuide'
import { questItemCardName } from '@shared/quests/questItemCard'
import { WikiCredit } from '../../lib/WikiCredit'
import { WikiTextView } from '../../lib/WikiTextView'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import type { QuestTabData } from './questData'
import { useQuestGuide } from './questGuideData'
import { QUEST_ITEM_NAME_SX } from './QuestItemText'
import { NameLink, QuestCard, QuestWikiLink } from './questUi'

export interface QuestWikiGuideProps {
  /** the quest's wiki page title */
  page: string
  data: QuestTabData
  onOpenQuest: (page: string) => void
}

/** A wiki link as the Quests tab's own link where it has one (another quest, an item), else undefined. */
function useGuideLinks(data: QuestTabData, onOpenQuest: (page: string) => void, self: string): (run: WikiRun) => ReactNode {
  return useCallback(
    (run: WikiRun) => {
      const page = run.page ?? ''
      if (page !== self && data.byPage.has(page)) return <NameLink text={run.s} onOpen={() => onOpenQuest(page)} />
      if (!Object.prototype.hasOwnProperty.call(data.items, page)) return undefined
      return (
        <KnownItemTooltip name={questItemCardName(page, data.items[page])} clickThrough>
          <Box component="span" data-testid="quest-guide-item" sx={QUEST_ITEM_NAME_SX}>
            {run.s}
          </Box>
        </KnownItemTooltip>
      )
    },
    [data, onOpenQuest, self]
  )
}

function Quiet({ children, testId }: { children: ReactNode; testId: string }): JSX.Element {
  return (
    <Typography variant="body2" data-testid={testId} sx={{ color: 'text.secondary' }}>
      {children}
    </Typography>
  )
}

export function QuestWikiGuide({ page, data, onOpenQuest }: QuestWikiGuideProps): JSX.Element {
  const guide = useQuestGuide(page)
  const text = guide.page?.text
  const blocks = useMemo(() => (text === undefined ? [] : wikiTextBlocks(text, QUEST_GUIDE_OPTIONS)), [text])
  const credit = useMemo(() => wikiTextCredit(page, guide.page?.rev, QUEST_GUIDE_CHANGED), [page, guide.page?.rev])
  const renderLink = useGuideLinks(data, onOpenQuest, page)
  return (
    <QuestCard title="Wiki guide" testId="quest-wiki-guide">
      {guide.loading ? (
        <Quiet testId="quest-wiki-guide-loading">Loading the wiki guide…</Quiet>
      ) : guide.error !== undefined ? (
        <Quiet testId="quest-wiki-guide-error">{guide.error}</Quiet>
      ) : blocks.length === 0 ? (
        <Quiet testId="quest-wiki-guide-none">
          The app keeps no text for this quest&apos;s wiki page. Open it on the wiki
          <QuestWikiLink page={page} />
        </Quiet>
      ) : (
        <>
          <Box sx={{ mb: 1.25, pb: 1, borderBottom: 1, borderColor: 'divider' }}>
            <WikiCredit credit={credit} testId="quest-wiki-credit" />
          </Box>
          <WikiTextView blocks={blocks} renderLink={renderLink} testId="quest-wiki-text" />
        </>
      )}
    </QuestCard>
  )
}
