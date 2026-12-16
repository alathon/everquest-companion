import { Fragment, type JSX } from 'react'
import { Box, Chip, CircularProgress, Stack, Typography } from '@mui/material'
import AutoStoriesIcon from '@mui/icons-material/AutoStories'
import type { ItemKnowledge, ItemQuestUse, ItemRecipeUse } from '@shared/types'
import { craftedByLabel, craftedByParts, recipeUseLabel } from '@shared/itemKnowledge'
import { tradeskillOf } from '@shared/tradeskills'
import { wikiPageUrl } from '@shared/wiki'
import { CellLink } from '../../lib/CellLink'
import { ItemIcon } from '../../lib/ItemIcon'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { useTradeskillLink } from '../../lib/tradeskillLink'
import { useQuestPageLink } from '../../lib/questPageLink'
import { opensInQuestsTab } from '@shared/questCatalogUses'
import { questUseOutcomes, questUseWhere } from '../../lib/itemKnowledgeView'
import { QuestEraChip } from '../planner/PlannerChips'
// What the item is on the way to (a race, a class, a deity), drawn under the quest uses.
import UnlockChips from '../unlocks/UnlockChips'
import { itemUnlockPaths } from '../unlocks/unlockJoins'
import { keyPiecesOf } from '@shared/zoneKeys'
import { KeyPieceLines } from '../../lib/KeyPieceLine'

/**
 * The card's two routes OUT (owner, 2026-09-14: "link the quest to the Plane of Sky tab, and put
 * the reward next to it so I don't have to jump there at all"). Both optional so the section
 * stands alone wherever no router is in hand (the Mobs tab's dialog); absent, the chip is inert
 * and the reward is plain text, exactly as the tooltip prints it.
 */
export interface KnowledgeLinks {
  /** a Sky quest's `Class::Name` key → the Plane of Sky tab, revealed (App's `openQuest`) */
  onOpenQuest?: (key: string) => void
  /** a reward's name → that item's own page (the pane's in-place hop) */
  onOpenItem?: (item: string) => void
}

// The quiet "still asking" state — shown only while the FIRST lookup for this item is in
// flight (a re-open with cached data never flashes it).
function KnowledgeLoading(): JSX.Element {
  return (
    <Box sx={{ mb: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'text.secondary' }}>
        <CircularProgress size={14} />
        <Typography variant="caption">Looking up what this is for…</Typography>
      </Stack>
    </Box>
  )
}

// Does OUR knowledge add anything the in-game item window can't already say? Nothing
// notable AND we successfully checked the wiki — stay silent (don't add noise to ordinary
// vendor trash). If it was offline/notFound with no local data, also silent.
function hasKnowledge(data: ItemKnowledge, recipes: ItemRecipeUse[], crafted?: string): boolean {
  return data.lore || data.quest || data.questUses.length > 0 || recipes.length > 0 || !!crafted || keyPiecesOf(data.name).length > 0
}

/** The key's name on the item page: its card on hover, its own page on click when the pane can hop. */
function KeyName({ name, onOpenItem }: { name: string; onOpenItem?: (item: string) => void }): JSX.Element {
  return (
    <KnownItemTooltip name={name}>
      <Box component="span" sx={{ fontWeight: 600 }}>
        {onOpenItem === undefined ? name : <CellLink text={name} onOpen={() => onOpenItem(name)} />}
      </Box>
    </KnownItemTooltip>
  )
}

function KnowledgeHeader({ offline }: { offline?: boolean }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
      <AutoStoriesIcon fontSize="small" sx={{ color: 'secondary.main' }} />
      <Typography variant="subtitle2">What it&apos;s for</Typography>
      {offline && (
        <Typography variant="caption" sx={{ color: 'text.disabled' }}>
          (offline - showing what&apos;s known locally)
        </Typography>
      )}
    </Stack>
  )
}

/**
 * ONE QUEST USE, SPELLED IN FULL: the quest, what this item IS to it, and where it happens.
 *
 * The chip used to read `quest · giver` and drop the rest on the floor — so a use that knew its
 * start zone, or that this item is the quest's REWARD rather than its turn-in, said neither. The
 * hover card (`lib/KnownItemTooltip`) already stated all three, which meant the drill-down knew
 * less than the tooltip it replaced. Roles are the source's words, not ours: `role` is present
 * only on the quests-catalog uses, so an absent one prints nothing rather than assuming "turn-in".
 * `questUseWhere` is the ONE spelling of "giver · zone" (lib/itemKnowledgeView), shared with the
 * tooltip so the two surfaces can never word it differently.
 */
function questUseLabel(u: ItemQuestUse): string {
  const role = u.role === undefined ? undefined : u.role === 'reward' ? 'reward' : 'turn-in'
  return [u.quest, role, questUseWhere(u)].filter((s): s is string => s !== undefined && s !== '').join(' · ')
}

/**
 * ONE QUEST USE AS A UNIT: the chip, and beside it what turning the item in gets you.
 *
 * The chip is a LINK when the use is a Plane of Sky quest and the router is in hand: it lands on
 * the Sky tab with the quest revealed — every filter cleared and the search box set to the quest's
 * name (`revealQuest`, posky/useQuestList.ts), the same door the celebration toast uses, so a
 * "hide completed" tick or a class pick can never leave the reader staring at an empty list the
 * chip promised something in. The reward beside it is the answer to "and what do I get" without
 * the jump: `questUseOutcomes` is the tooltip's rule for which uses have one, and each name is a
 * `CellLink` into that item's own page when the pane can hop, plain text otherwise. Either way it
 * hovers with the reward's item card (owner ask, 2026-10-03: no bare item names).
 *
 * The unit is an inline row so the outer wrap keeps working: a rune used by a dozen quests still
 * flows across lines rather than stacking twelve rows.
 */
/** A catalog quest opens in the Quests tab (plan 2026-12-01-quests F1.5) when the app published the
 *  door; else a non-Sky use opens its wiki page (owner ask, 2026-10-11); a Sky use keeps the tab door. */
function useQuestUseDoor(use: ItemQuestUse): { onPage?: () => void; wiki?: string } {
  const openPage = useQuestPageLink()
  if (opensInQuestsTab(use) && openPage !== null) {
    const page = use.page ?? use.quest
    return { onPage: () => openPage(page) }
  }
  return use.source === 'posky' ? {} : { wiki: wikiPageUrl(use.page ?? use.quest) }
}

function QuestUseChip({ use, links }: { use: ItemQuestUse; links: KnowledgeLinks }): JSX.Element {
  const key = use.poskyKey
  const openQuest = links.onOpenQuest
  const linked = key !== undefined && openQuest !== undefined
  const { onPage, wiki } = useQuestUseDoor(use)
  const outcomes = questUseOutcomes(use)
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Chip
        size="small"
        variant="outlined"
        data-testid="loot-quest-use"
        color={use.source === 'posky' ? 'primary' : 'default'}
        label={questUseLabel(use)}
        clickable={linked || onPage !== undefined || wiki !== undefined}
        onClick={linked ? () => openQuest(key) : onPage}
        {...(wiki !== undefined && { component: 'a', href: wiki, target: '_blank', rel: 'noreferrer', title: 'open on eqlwiki.com' })}
        sx={{ height: 22 }}
      />
      {outcomes.length > 0 && (
        <Typography variant="caption" data-testid="loot-quest-reward" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
          {'reward: '}
          {outcomes.map((name, i) => (
            <Box component="span" key={name} sx={{ color: 'text.primary' }}>
              {i > 0 && ', '}
              <ItemIcon name={name} size={14} inline hold={false} sx={{ mr: 0.25 }} />
              <KnownItemTooltip name={name} clickThrough>
                <span>{links.onOpenItem ? <CellLink text={name} onOpen={() => links.onOpenItem?.(name)} /> : name}</span>
              </KnownItemTooltip>
            </Box>
          ))}
        </Typography>
      )}
    </Stack>
  )
}

// The quest chips (quest · role · giver · zone), or — when the wiki flagged the item but named no
// quest — the honest admission. That admission is worth printing ONLY when we genuinely have
// nothing else: the recipe list below explains most QUEST-ITEM-flagged components.
function QuestUsesBlock({
  data,
  recipes,
  crafted,
  links
}: {
  data: ItemKnowledge
  recipes: ItemRecipeUse[]
  crafted?: string
  links: KnowledgeLinks
}): JSX.Element | null {
  if (data.questUses.length > 0) {
    return (
      <Box>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Used in {data.questUses.length === 1 ? 'quest' : 'quests'}:
        </Typography>
        <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
          {/* A lookup (what is this item for), so an out-of-era quest stays listed and is chipped. */}
          {data.questUses.map((u) => (
            <Fragment key={`${u.source}:${u.quest}:${u.role ?? ''}`}>
              <QuestUseChip use={u} links={links} />
              <QuestEraChip eraTag={u.eraTag} />
            </Fragment>
          ))}
        </Stack>
      </Box>
    )
  }
  if (!data.quest || recipes.length > 0 || crafted) return null
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
      Flagged as a quest item on the wiki (no specific quest association found).
    </Typography>
  )
}

/**
 * ONE RECIPE THAT USES THE ITEM. A link when the wiki's word names a tradeskill and the app
 * published the Tradeskills door (lib/tradeskillLink): that tradeskill's workbench, on the recipe
 * that makes what the chip names. The quest chip's own gesture (`QuestUseChip`): a chip that goes
 * somewhere is clickable, one that cannot is the plain chip it was.
 */
function RecipeUseChip({ use }: { use: ItemRecipeUse }): JSX.Element {
  const open = useTradeskillLink()
  const tradeskill = tradeskillOf(use.tradeskill)
  const linked = open !== null && tradeskill !== undefined
  return (
    <Chip
      size="small"
      variant="outlined"
      data-testid="loot-recipe-use"
      label={recipeUseLabel(use)}
      clickable={linked}
      onClick={linked ? () => open({ tradeskill, item: use.recipe }) : undefined}
      {...(linked && { title: `Open this recipe in ${tradeskill}` })}
      sx={{ height: 22 }}
    />
  )
}

// The tradeskill recipes that CONSUME this item (`|recipes`).
function RecipesBlock({ recipes, questUseCount }: { recipes: ItemRecipeUse[]; questUseCount: number }): JSX.Element | null {
  if (recipes.length === 0) return null
  return (
    <Box sx={{ mt: questUseCount > 0 ? 1 : 0 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Used in {recipes.length === 1 ? 'recipe' : 'recipes'}:
      </Typography>
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
        {recipes.map((r) => (
          <RecipeUseChip key={`${r.tradeskill ?? ''}:${r.recipe}`} use={r} />
        ))}
      </Stack>
    </Box>
  )
}

// The prose fallback for when `|recipes` wasn't a parseable bullet list — printed only when
// there is no structured recipe list to print instead.
function RecipesNote({ note, recipeCount }: { note?: string; recipeCount: number }): JSX.Element | null {
  if (!note || recipeCount > 0) return null
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }}>
      Used in: {note}
    </Typography>
  )
}

/**
 * How the item is made. Each way that names a tradeskill is a link to that tradeskill's workbench
 * with this item's recipe picked (`CellLink`, the reward names' gesture above); a way that names
 * none, the prose fallback, and a window with no Tradeskills door stay the plain text they were.
 * After them, "Plan this item": the Tradeskills section's Make an item screen on this item
 * (owner, 2026-11-20: "item page should link back to how to plan page").
 */
function CraftedNote({ data, crafted }: { data: ItemKnowledge; crafted?: string }): JSX.Element | null {
  const open = useTradeskillLink()
  if (!crafted) return null
  const parts = open === null ? [] : craftedByParts(data)
  const planOn = parts.find((part) => part.tradeskill !== undefined)?.tradeskill
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }} data-testid="loot-crafted">
      Crafted:{' '}
      {parts.length === 0 && crafted}
      {parts.map((part, i) => {
        const tradeskill = part.tradeskill
        return (
          <Fragment key={`${String(i)}:${part.label}`}>
            {i > 0 && ' · '}
            {open === null || tradeskill === undefined ? (
              part.label
            ) : (
              <CellLink text={part.label} onOpen={() => open({ tradeskill, item: data.name })} />
            )}
          </Fragment>
        )
      })}
      {open !== null && planOn !== undefined && (
        <span data-testid="loot-crafted-plan">
          {' · '}
          <CellLink text="Plan this item" onOpen={() => open({ tradeskill: planOn, item: data.name, plan: true })} />
        </span>
      )}
    </Typography>
  )
}

// Attribution. ONE place builds eqlwiki URLs (src/shared/wiki.ts): eqlwiki serves articles
// from the ROOT — the `/wiki/<Title>` form this used to build 404s for EVERY item. The URL is
// undefined when there's no page title, so the link renders only when it can actually go
// somewhere.
function SourceNote({ wikiUrl, questUses }: { wikiUrl?: string; questUses: ItemQuestUse[] }): JSX.Element | null {
  if (!wikiUrl) return null
  return (
    <Typography variant="caption" sx={{ color: 'text.disabled', display: 'block', mt: 1 }}>
      Source: <a href={wikiUrl} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>eqlwiki.com</a>
      {questUses.some((u) => u.source === 'posky') && ' + Plane of Sky dataset'}
    </Typography>
  )
}

/**
 * The "What it's for" card: quest chips (with giver when known), the tradeskill recipes
 * that consume the item, and source attribution. Quiet loading/offline/empty states — no
 * narration. Rendered only when there's something to say (or while loading). The item's own
 * stats/lore live in the game-style item window above; this block is only what OUR sources
 * add on top of it.
 */
export function KnowledgeSection({
  data,
  loading,
  onOpenQuest,
  onOpenItem
}: KnowledgeLinks & {
  data: ItemKnowledge | null
  loading: boolean
}): JSX.Element | null {
  if (loading && !data) return <KnowledgeLoading />
  if (!data) return null

  // Tradeskill knowledge (Task #61): a QUEST ITEM flag with no quest anywhere means the
  // item is a recipe COMPONENT, and `|recipes` says which. That's a real answer, so it
  // opens the card on its own even for an item nothing flags.
  const recipes = data.recipes ?? []
  const crafted = craftedByLabel(data)
  // THE LINK IS NOT PART OF THE ANSWER, IT IS PART OF THE PAGE (JOS-333). `hasKnowledge` decides
  // whether OUR sources add anything worth a card — and it used to gate the eqlwiki link too, which
  // meant every item that is only ever an item lost the one affordance for going and reading about
  // it. The owner reported it as Shield of Hatred showing no wiki link at all; the corpus never lost
  // that row's page (`page: "Shield of Hatred"`, and `eqlmetadata` confirms the page is live and in
  // era), the card it lived inside simply never mounted. So the attribution line stands alone when
  // there is nothing else: one quiet caption, no header and no icon, which is not the "noise on
  // vendor trash" the gate exists to prevent.
  // An unlock's reward or turn-in is knowledge too: the one line the card exists to add when the
  // item is a Sky reward nothing else on the page can explain.
  const unlocks = itemUnlockPaths(data.name, data.questUses)
  if (!hasKnowledge(data, recipes, crafted) && unlocks.length === 0) {
    return <SourceNote wikiUrl={wikiPageUrl(data.page)} questUses={data.questUses} />
  }

  return (
    <Box sx={{ mb: 2 }}>
      <KnowledgeHeader offline={data.offline} />
      {/* The zone key it is a piece of (the wiki's key quests), the line the card exists for when it is one. */}
      {keyPiecesOf(data.name).length > 0 && (
        <Box sx={{ mb: 0.75 }}>
          <KeyPieceLines item={data.name} fontSize={13} keyName={(k) => <KeyName name={k} onOpenItem={onOpenItem} />} />
        </Box>
      )}
      <QuestUsesBlock data={data} recipes={recipes} crafted={crafted} links={{ onOpenQuest, onOpenItem }} />
      {unlocks.length > 0 && (
        <Box sx={{ mt: 0.75 }} data-testid="loot-unlocks">
          <UnlockChips paths={unlocks} />
        </Box>
      )}
      <RecipesBlock recipes={recipes} questUseCount={data.questUses.length} />
      <RecipesNote note={data.recipesNote} recipeCount={recipes.length} />
      <CraftedNote data={data} crafted={crafted} />
      <SourceNote wikiUrl={wikiPageUrl(data.page)} questUses={data.questUses} />
    </Box>
  )
}
