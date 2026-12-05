// quests/questGuideData.ts — a quest page's "Wiki guide" text, loaded the first time a guide is opened:
// only that page's chunk (shared/quests/questGuide.ts), once per session; a failed load is tried again on
// the next ask.

import { useEffect, useState } from 'react'
import guideLoaders from 'virtual:eq-quest-guides'
import { questGuideBucket, questGuidePage, type QuestGuideBucket, type QuestGuidePage } from '@shared/quests/questGuide'

const loaded = new Map<number, QuestGuideBucket>()
const pending = new Map<number, Promise<QuestGuideBucket>>()

function loadBucket(n: number): Promise<QuestGuideBucket> {
  const have = loaded.get(n)
  if (have !== undefined) return Promise.resolve(have)
  const load = guideLoaders[n]
  if (load === undefined) return Promise.resolve({})
  let p = pending.get(n)
  if (p === undefined) {
    p = load().then(
      (m) => {
        loaded.set(n, m.default)
        pending.delete(n)
        return m.default
      },
      (e: unknown) => {
        pending.delete(n)
        throw e
      }
    )
    pending.set(n, p)
  }
  return p
}

export interface QuestGuideState {
  loading: boolean
  /** undefined once loaded: the app keeps no text for this page */
  page?: QuestGuidePage
  error?: string
}

/** The page's guide text; `loading` until its chunk lands (at once when it already has). */
export function useQuestGuide(title: string): QuestGuideState {
  const bucket = questGuideBucket(title)
  const now = loaded.get(bucket)
  const [state, setState] = useState<{ title: string; s: QuestGuideState }>(() => ({ title, s: now === undefined ? { loading: true } : found(now, title) }))
  useEffect(() => {
    let live = true
    loadBucket(bucket).then(
      (b) => {
        if (live) setState({ title, s: found(b, title) })
      },
      () => {
        if (live) setState({ title, s: { loading: false, error: 'Could not read the wiki guide. Restart the app to try again.' } })
      }
    )
    return () => {
      live = false
    }
  }, [bucket, title])
  if (state.title === title) return state.s
  return now === undefined ? { loading: true } : found(now, title)
}

function found(b: QuestGuideBucket, title: string): QuestGuideState {
  const page = questGuidePage(b, title)
  return page === undefined ? { loading: false } : { loading: false, page }
}
