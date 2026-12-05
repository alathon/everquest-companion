// The Quests tab's "Wiki guide" text, built at bundle time by scripts/vite/questGuidePlugin.ts from the
// committed quest cache: one loader per chunk (src/shared/quests/questGuide.ts, QUEST_GUIDE_BUCKETS), each a
// dynamic import, so nothing of it is read until a guide is opened.
declare module 'virtual:eq-quest-guides' {
  const loaders: readonly (() => Promise<{ default: import('@shared/quests/questGuide').QuestGuideBucket }>)[]
  export default loaders
}
