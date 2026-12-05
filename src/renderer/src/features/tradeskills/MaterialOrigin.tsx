// tradeskills/MaterialOrigin.tsx — where a material comes from when a recipe is not the answer
// (owner, 2026-12-04: "you still haven't fixed the Vial of Distilled Mana, but you tell me it's
// crafted"). Under the wiki's words, a material's Where cell (RecipePanel.tsx `WhereCell`) says:
//
//   spell     "Made by spell: Distill Mana (Enchanter, level 38)": every material a player spell
//             summons. The spell's name is the app's spell name (lib/SpellCard `SpellTooltip`):
//             its card on hover, its own page on click.
//   merchant  "Bought from <merchant> (<zone>)": a material the wiki calls Crafted that no recipe
//             makes, which a merchant page lists as sold. Cut and era-filtered like its drops.
//   gap       "Crafted, but its recipe is not in our data." with its wiki page: only when none of
//             these, nor its drops or forage, say where it comes from.
//
// The words above them leave out Crafted whenever one of the others answers. Which, and the words,
// are shared/tradeskillWiki.ts `materialOrigin` and shared/tradeskillSpells.ts.

import { Fragment, useMemo, type JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { BookIngredient, BookSpell, MaterialDrops } from '@shared/tradeskillBook'
import { sellerIndex, type SellerIndex } from '@shared/tradeskillMerchant'
import { castersText, spellMadeLabel } from '@shared/tradeskillSpells'
import { CRAFTED_NO_RECIPE_TEXT, materialOrigin, type MaterialOrigin } from '@shared/tradeskillWiki'
import { mergeItemSources, sourcesFor } from '../../lib/itemSources'
import { SpellTooltip } from '../../lib/SpellCard'
import { useSpellLink } from '../../lib/spellLink'
import { useMetVersion } from '../../lib/useMetInLog'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { useFacts } from './benchFacts'
import { MobLink, ZoneList } from './tradeskillLinks'
import { WikiPageLink } from './WikiGap'

const LINE_SX = { color: 'text.secondary', display: 'block' } as const

/** The look of a link (lib/CellLink), on the span the spell card makes clickable. */
const SPELL_LINK_SX = {
  textDecoration: 'underline dotted',
  textUnderlineOffset: 2,
  '&:hover': { color: 'primary.main' },
  '&:focus-visible': { outline: '1px solid', outlineColor: 'primary.main', borderRadius: 0.5 }
} as const

// Built once per window, off the catalog the Mobs tab already loaded (tradeskillLinks' arrangement).
let SELLERS: SellerIndex | null = null

/** The spells, merchants and verdict for a material, from the book, the mob catalog and its drop sources. */
export function useMaterialOrigin(ingredient: BookIngredient): MaterialOrigin {
  const { index, eraOnly } = useFacts()
  // An out-of-era mob the player's log has met is shown again (lib/useMetInLog).
  const met = useMetVersion()
  return useMemo(() => {
    void met
    SELLERS ??= sellerIndex(MOB_CATALOG)
    const drops = mergeItemSources(sourcesFor(ingredient.key), index.materials.get(ingredient.key)?.dropsFrom)
    return materialOrigin(index, ingredient, { sellers: SELLERS, eraOnly, drops })
  }, [index, ingredient, eraOnly, met])
}

/** A spell's name: its card on hover and its page on click where the app publishes the opener; plain text elsewhere. */
function SpellName({ name }: { name: string }): JSX.Element {
  const linked = useSpellLink() !== null
  return (
    <SpellTooltip name={name}>
      <Box component="span" sx={linked ? SPELL_LINK_SX : undefined} data-testid="tradeskill-spell-link">
        {name}
      </Box>
    </SpellTooltip>
  )
}

/** "Made by spell: Distill Mana (Enchanter, level 38)"; nothing when no player spell summons it. */
export function SpellMadeLine({ spells }: { spells: readonly BookSpell[] }): JSX.Element | null {
  if (spells.length === 0) return null
  return (
    <Typography variant="caption" sx={LINE_SX} data-testid="tradeskill-material-spell">
      {spellMadeLabel(spells)}{' '}
      {spells.map((spell, i) => (
        <Fragment key={spell.name}>
          {i > 0 && ', '}
          <SpellName name={spell.name} /> {castersText(spell)}
        </Fragment>
      ))}
    </Typography>
  )
}

/** "Bought from <merchant> (<zone>); ..."; nothing when the material was not asked about or no merchant stocks it. */
export function SellersLine({ sellers }: { sellers: MaterialDrops | null }): JSX.Element | null {
  if (sellers === null || sellers.shown.length + sellers.outOfEra === 0) return null
  if (sellers.shown.length === 0) {
    return (
      <Typography variant="caption" sx={LINE_SX} data-testid="tradeskill-material-sellers">
        Bought from a merchant: {sellers.outOfEra} out of era, hidden
      </Typography>
    )
  }
  return (
    <Typography variant="caption" sx={LINE_SX} data-testid="tradeskill-material-sellers">
      Bought from{' '}
      {sellers.shown.map((source, i) => (
        <Box key={`${source.mobPage ?? ''}:${source.mob}`} component="span">
          {i > 0 && '; '}
          <MobLink source={source} />
          {source.zones.length > 0 && (
            <>
              {' ('}
              <ZoneList zones={source.zones} />
              {')'}
            </>
          )}
        </Box>
      ))}
      {sellers.more > 0 && ` +${String(sellers.more)} more`}
    </Typography>
  )
}

/**
 * The wiki calls the material Crafted, no recipe in the book makes it, and nothing else says where
 * it comes from (no page, or a page that names no source): said under the source words, with its
 * wiki page, so the missing recipe button has its reason and a player who knows can add the recipe.
 */
export function CraftedGapLine({ ingredient, gap }: { ingredient: BookIngredient; gap: boolean }): JSX.Element | null {
  if (!gap) return null
  return (
    <Typography variant="caption" sx={LINE_SX} data-testid="tradeskill-crafted-no-recipe">
      {CRAFTED_NO_RECIPE_TEXT} <WikiPageLink recipe={{ item: ingredient.name }} />
    </Typography>
  )
}
