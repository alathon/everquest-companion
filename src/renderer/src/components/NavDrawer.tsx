import type { JSX } from 'react'
import { Box, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material'
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft'
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight'
import SettingsIcon from '@mui/icons-material/Settings'
import ShieldMoonIcon from '@mui/icons-material/ShieldMoon'
import AssignmentIcon from '@mui/icons-material/Assignment'
import BarChartIcon from '@mui/icons-material/BarChart'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import StorefrontIcon from '@mui/icons-material/Storefront'
import FindInPageIcon from '@mui/icons-material/FindInPage'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import HandymanIcon from '@mui/icons-material/Handyman'
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium'
import ConstructionIcon from '@mui/icons-material/Construction'
import CollectionsBookmarkIcon from '@mui/icons-material/CollectionsBookmark'
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents'
import MilitaryTechIcon from '@mui/icons-material/MilitaryTech'
import LockOpenIcon from '@mui/icons-material/LockOpen'
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive'
import TimerIcon from '@mui/icons-material/Timer'
import TerminalIcon from '@mui/icons-material/Terminal'
// The title bar's Overlay button wears this icon; the Overlays row wears the same one.
import PictureInPictureAltIcon from '@mui/icons-material/PictureInPictureAlt'
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh'
import PetsIcon from '@mui/icons-material/Pets'
import MapIcon from '@mui/icons-material/Map'
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard'
import CheckroomIcon from '@mui/icons-material/Checkroom'
import GitHubIcon from '@mui/icons-material/GitHub'
import HandshakeIcon from '@mui/icons-material/Handshake'
import AutoStoriesIcon from '@mui/icons-material/AutoStories'
import UpdateChip from './UpdateChip'
import AaNavBadge from '../features/aa/AaNavBadge'
import { useNavMenu } from './useNavMenu'
import { NAV_ICON_SX, NAV_ROW_SX, NAV_TEXT_SX, NAV_WIDTH, RAIL_HEAD_SX, RAIL_ICON_SX, RAIL_PAPER_SX, RAIL_ROW_SX, navVars } from './navSx'
import { NavGroupSection, NavRowButton, RailTip, type NavGroup, type NavRow } from './NavRows'
import { useBoolPref } from '../features/combat/useCombatPrefs'
import { NEW_ISSUE_URL } from '@shared/issueLink'
import { NAV_RAIL_DEFAULT, NAV_RAIL_KEY, navRailWidth, railToggleLabel } from '@shared/navRail'
import type { PrefsRouting } from '../appRouting'
import { GEAR_AREA_VIEWS, SPELL_AREA_LABEL, SPELL_AREA_VIEWS, loadGearTab, loadSpellTab, type View } from '../appViews'

export const DRAWER_WIDTH = NAV_WIDTH

/* The row and heading components, and the NavRow / NavGroup shapes, live in NavRows.tsx. */

// Row ORDER is the nav's order. Overview leads, ungrouped: it is the at-a-glance landing surface.
//
// THE REST SIT UNDER THREE HEADINGS (owner ask, 2026-09-12): Stats/Data is what your own log says,
// Research is what the game holds, Config is what the app does for you - in that order, the log
// first (owner, same day: "put stats/data first"). The headings are
// presentational only - no routing, gating or testid changes - and exist because a dozen rows in
// one column read as one undifferentiated list. Where a tab could go either way it follows the
// question it answers: Loot is what YOU got, so it is data; Mobs is what the game HAS, so it is
// research. That separates the two rows an earlier decision (2026-08-04) put side by side; the
// links between them are unchanged, and each is now the first row under its own heading.
//
// AND ONE ROW IS NOT ONE VIEW ANY MORE (JOS-324, owner ruling 2026-08-13). The drawer's old law —
// exactly one row per view, no exceptions — held right up until three of the rows turned out to be
// three faces of a single question: what should I be wearing (Gear), what am I farming for
// (Exaltations) and what am I wearing right now (the dev-only Character sheet). Two of them sat
// consecutively here and the third hung off the bottom behind a flag, and nothing in a vertical
// list said any of them had anything to do with the others. They are now ONE row — Gear — over an
// in-area tab bar (components/AreaTabs.tsx) that also carries the fourth face the list had no
// room to grow, a Wish list. The row reads `selected` while any of the four is on screen, and it
// opens the one you last used. The law that survives is the one that mattered: a row is a
// DESTINATION, and clicking it takes you somewhere real.
const OVERVIEW: NavRow = { view: 'overview', icon: <SpaceDashboardIcon /> }

const GROUPS: NavGroup[] = [
{
    id: 'stats',
    heading: 'Stats/Data',
    rows: [
      { view: 'combat', icon: <BarChartIcon /> },
      { view: 'loot', icon: <ReceiptLongIcon /> },
      // BAZAAR sits under Loot: what you got, then what it is worth to other players.
      { view: 'bazaar', icon: <StorefrontIcon /> },
      // GAPS sits under Loot: what the log named that the app's data does not know.
      { view: 'gaps', icon: <FindInPageIcon /> },
      { view: 'buffs', icon: <AutoFixHighIcon /> },
      { view: 'leveling', icon: <TrendingUpIcon /> },
      // SKILLS sits under Leveling: the other thing your log watches go up.
      { view: 'skills', icon: <HandymanIcon /> },
      // ALT. ADVANCEMENT sits under Skills: the AA ranks the log has seen bought. Its '!' is 45+ unspent points.
      { view: 'aa', icon: <WorkspacePremiumIcon />, badge: <AaNavBadge /> }
    ]
  },
{
    id: 'research',
    heading: 'Research',
    rows: [
      { view: 'mobs', icon: <PetsIcon /> },
      // THE GEAR AREA follows Mobs: what drops it, and then what should I wear, farm for and want.
      // It reads the same committed corpus and links back into the Loot drill-down. The row keeps
      // Gear's icon and Gear's testid (`nav-gear`); the tabs behind it are named
      // by `VIEW_LABELS`, the one place any of this app's tabs is named.
      {
        view: 'gear',
        icon: <CheckroomIcon />,
        area: GEAR_AREA_VIEWS,
        opens: loadGearTab
      },
      { view: 'maps', icon: <MapIcon /> },
      // TRADESKILLS sits under Maps: the wiki's recipes, and where their materials come from.
      { view: 'tradeskills', icon: <ConstructionIcon /> },
      // COLLECTIONS sits under Tradeskills: the game's Collections book and what you hold of it.
      { view: 'collections', icon: <CollectionsBookmarkIcon /> },
      { view: 'bosses', icon: <EmojiEventsIcon /> },
      // SLAYER sits under Raid Targets: both are lists of things to go and kill.
      { view: 'slayer', icon: <MilitaryTechIcon /> },
      // UNLOCKS sits under it: the same dump, read for what is still closed.
      { view: 'unlocks', icon: <LockOpenIcon /> },
      { view: 'posky', icon: <ShieldMoonIcon /> },
      // QUESTS sits under Plane of Sky, which stays its own tab (owner, 2026-12-02).
      { view: 'quests', icon: <AssignmentIcon /> },
      // THE SPELLS AREA is research too: what exists, what a mote buys and what you ought to have
      // up. Its log-side counterpart, Buffs, is what is on you RIGHT NOW and sits under Stats/Data.
      // The row is named for the AREA rather than for its landing view — see `NavRow.label`.
      {
        view: 'spells',
        icon: <AutoStoriesIcon />,
        label: SPELL_AREA_LABEL,
        area: SPELL_AREA_VIEWS,
        opens: loadSpellTab
      },
      // The Factions tab draws the `/outputfile faction` dump's standings.
      { view: 'factions', icon: <HandshakeIcon /> }
    ]
  },
{
    id: 'config',
    heading: 'Config',
    rows: [
      { view: 'alerts', icon: <NotificationsActiveIcon /> },
      // MACROS sits under Alerts: the other thing you set up here for the game to use.
      { view: 'macros', icon: <TerminalIcon /> },
      // A second way to the overlays besides the title bar's menu (owner, 2026-11-28).
      { view: 'overlays', icon: <PictureInPictureAltIcon /> },
      // Respawn clocks (JOS-194): a list of things counting down, like Buffs, but it is the tab
      // where you SET them, so it sits with the app's other configuration rather than the data.
      { view: 'timers', icon: <TimerIcon /> }
    ]
  }
]


/** The fold's key. '1'/'0' via `useBoolPref`; absent means OPEN, the state a new user starts in. */
const groupOpenKey = (id: string): string => `eq.nav.open.${id}`

/** Bottom-aligned, outside GROUPS — it is not a feature view and never moves. */
const PREFERENCES: NavRow = { view: 'preferences', icon: <SettingsIcon /> }

/** The link row's name, drawn expanded and the hover text in the rail. */
const FEEDBACK_LABEL = 'Open GitHub issue'
/** The nav element's id, which the collapse button names as what it controls. */
const NAV_ID = 'eq-main-nav'

/**
 * The collapse button (owner, 2026-12-02), in a slim bar at the head of the menu: right-aligned
 * while expanded, centred in the rail. The bar sticks to the top while the rows scroll, so the
 * button is always in reach (the open menu is taller than the default window, expanded or not).
 * It sits outside the `nav` it controls, names it in `aria-controls`, and its name says what a
 * press does. Icon-only in both modes, so its tooltip shows in both.
 */
function RailHead({ rail, onToggle }: { rail: boolean; onToggle: () => void }): JSX.Element {
  const label = railToggleLabel(rail)
  return (
    <Box sx={{ ...RAIL_HEAD_SX, justifyContent: rail ? 'center' : 'flex-end', pr: rail ? 0 : 1 }}>
      <RailTip rail title={label}>
        <IconButton
          size="small"
          data-testid="nav-rail-toggle"
          aria-label={label}
          aria-expanded={!rail}
          aria-controls={NAV_ID}
          onClick={onToggle}
          sx={{ p: 0.25, color: 'text.secondary' }}
        >
          {rail ? <KeyboardDoubleArrowRightIcon fontSize="small" /> : <KeyboardDoubleArrowLeftIcon fontSize="small" />}
        </IconButton>
      </RailTip>
    </Box>
  )
}

/** The bottom block: Open GitHub issue, Preferences, and the update chip. */
function NavFoot({
  view,
  rail,
  onSelect,
  prefs
}: {
  view: View
  rail: boolean
  onSelect: (v: View) => void
  prefs: PrefsRouting
}): JSX.Element {
  return (
    <Box sx={{ mt: 'auto' }}>
      <Divider />
      <List disablePadding>
        {/* Reports go to this project's GitHub issues (RULES.md rule 20). A link, not a view, so
            the row has no `selected` state; it opens in the player's browser. */}
        <RailTip rail={rail} title={FEEDBACK_LABEL}>
          <ListItemButton
            component="a"
            href={NEW_ISSUE_URL}
            target="_blank"
            rel="noreferrer"
            data-testid="nav-feedback"
            aria-label={FEEDBACK_LABEL}
            sx={rail ? RAIL_ROW_SX : NAV_ROW_SX}
          >
            <ListItemIcon sx={rail ? RAIL_ICON_SX : NAV_ICON_SX}>
              <GitHubIcon />
            </ListItemIcon>
            {!rail && <ListItemText primary={FEEDBACK_LABEL} sx={NAV_TEXT_SX} />}
          </ListItemButton>
        </RailTip>
        <NavRowButton row={PREFERENCES} view={view} rail={rail} onSelect={onSelect} />
      </List>
      {/* …and directly beneath it, the AMBIENT update affordance (Task #60):
          a gold "Restart to update" chip when a build is downloaded and
          staged, otherwise a muted "checked 2h ago" line. Never a nag —
          ignoring it just means apply-on-quit does the work silently.
          That muted line is also where the app states the version you are
          running, so it carries the patch-notes icon (JOS-254). In the rail
          it keeps only its icons (`UpdateChip`'s `rail`). */}
      <UpdateChip rail={rail} onWhatsNew={() => prefs.openSection('whatsnew')} />
    </Box>
  )
}

/**
 * The permanent left nav: one row per destination — usually a view, and since JOS-324 once an
 * AREA of four (see `GROUPS`) — with Preferences bottom-aligned and the ambient update chip beneath
 * it.
 *
 * Frameless: the drawer is a normal in-flow child (no fixed OS bar above it), so it fills
 * the space under the title bar — `position: relative` + `height: 100%` keeps it inside
 * the flex row.
 *
 * COLLAPSIBLE TO AN ICON RAIL (owner, 2026-12-02: "also make the sidebar colapsable to the icons
 * with over text"). The choice is `eq.nav.rail` in renderer localStorage, like the folds, so it
 * holds across restarts; absent is expanded. The width changes at once, with no animation: the
 * content column is a flex sibling and takes the freed width in one layout, so a view that measures
 * itself (Combat, Maps, the Quests graph) resizes once rather than on every frame of a slide.
 * Before this the drawer was always 220px wide at every window size (the window's minimum is
 * 900px); nothing auto-hid or overlaid it, and nothing does now.
 */
export default function NavDrawer({
  view,
  onSelect,
  prefs
}: {
  view: View
  onSelect: (v: View) => void
  /** The Preferences SECTION router (JOS-254), for the patch-notes icon beside the version
   *  number in the chip below. A section is not a view, so it cannot travel through `onSelect`
   *  — and the drawer names its own destination the way `BottomStrips` does in App.tsx rather
   *  than taking one opaque callback per section a future row might want. */
  prefs: PrefsRouting
}): JSX.Element {
  const menu = useNavMenu()
  const [rail, setRail] = useBoolPref(NAV_RAIL_KEY, NAV_RAIL_DEFAULT)
  const width = rail ? navRailWidth(menu.iconPx) : DRAWER_WIDTH
  return (
    <Drawer
      variant="permanent"
      data-rail={rail ? 'true' : 'false'}
      sx={{
        width,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width,
          boxSizing: 'border-box',
          position: 'relative',
          height: '100%',
          borderTop: 'none',
          overflowY: 'auto',
          ...(rail ? RAIL_PAPER_SX : {}),
          ...navVars(menu)
        }
      }}
    >
      {/* The paper scrolls, and only when the menu does not fit (owner, 2026-11-28: "always allow a
          scrollbar but only if it needs it"). MUI's paper already does this; it is stated here so
          a restyle cannot take it away. The bottom block scrolls with the rows, as it always has. */}
      <RailHead rail={rail} onToggle={() => setRail(!rail)} />
      <Box component="nav" id={NAV_ID} aria-label="Main menu" sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
        {/* No top padding: the head bar above stands where it was. */}
        <List sx={{ pt: 0 }}>
          <NavRowButton row={OVERVIEW} view={view} rail={rail} onSelect={onSelect} />
          {GROUPS.map((group) => (
            <NavGroupSection key={group.id} group={group} foldKey={groupOpenKey(group.id)} view={view} rail={rail} onSelect={onSelect} />
          ))}
          {/* THE CHARACTER SHEET (JOS-45) USED TO HAVE A ROW HERE, and JOS-324 moved it INTO the gear
              area: it is now the area's last TAB. */}
        </List>

        {/* Bottom-aligned Preferences (Task #55) — replaces the old update-channel block. */}
        <NavFoot view={view} rail={rail} onSelect={onSelect} prefs={prefs} />
      </Box>
    </Drawer>
  )
}
