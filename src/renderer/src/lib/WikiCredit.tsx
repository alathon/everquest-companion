// lib/WikiCredit.tsx — the attribution line every piece of wiki text shown in the app carries (the model is
// shared/wikiText/wikiTextCredit.ts): the page title linking to the page, the revision shown linking to that
// revision, "eqlwiki contributors" linking to the page's history, the licence linking to its deed, and how
// the shown text was changed. Drawn as the app's other source lines are (the quest page's foot: caption,
// secondary text, secondary-colour links that the system browser opens).

import type { JSX } from 'react'
import { Link, Typography } from '@mui/material'
import type { WikiTextCredit } from '@shared/wikiText/wikiTextCredit'

function Out({ href, children, testId, title }: { href: string | undefined; children: string; testId: string; title?: string }): JSX.Element {
  if (href === undefined) return <>{children}</>
  return (
    <Link href={href} target="_blank" rel="noreferrer" color="secondary" data-testid={testId} {...(title === undefined ? {} : { title })}>
      {children}
    </Link>
  )
}

export function WikiCredit({ credit, testId = 'wiki-credit' }: { credit: WikiTextCredit; testId?: string }): JSX.Element {
  const { licence } = credit
  return (
    <Typography variant="caption" component="div" data-testid={testId} sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.5 }}>
      From <Out href={credit.pageUrl} testId={`${testId}-page`}>{credit.title}</Out> on the {licence.credit} (eqlwiki.com)
      {credit.rev !== undefined && (
        <>
          {', '}
          <Out href={credit.revUrl} testId={`${testId}-rev`} title="The page as it read when the app took this text">{`revision ${String(credit.rev)}`}</Out>
        </>
      )}
      {', by '}
      <Out href={credit.historyUrl} testId={`${testId}-history`} title="Who wrote this page">eqlwiki contributors</Out>
      {', licensed '}
      <Out href={licence.deed} testId={`${testId}-licence`} title={licence.name}>{licence.short}</Out>
      {`. ${credit.changed}`}
    </Typography>
  )
}
