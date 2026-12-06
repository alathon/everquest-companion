// wikiText/wikiTextLinks.ts — which outside links in a wiki page's text the app can open. A link the
// player clicks goes to the system browser through main's window-open handler, which opens only the
// hosts on its allowlist (src/main/security.ts) and drops the rest; a link it would drop is drawn as
// text with its site named, never as a link that does nothing. tests/wikiText.test.mts holds every URL
// this lets through to that allowlist.

/** The wikis' own hosts, all on main's allowlist. */
const OPEN_HOSTS = new Set(['eqlwiki.com', 'www.eqlwiki.com', 'wiki.project1999.com'])

/** The URL when the app can open it, else undefined. */
export function wikiTextOpenUrl(url: string | undefined): string | undefined {
  if (url === undefined) return undefined
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && OPEN_HOSTS.has(u.hostname) ? u.href : undefined
  } catch {
    return undefined
  }
}

/** The site a link points at, for the words beside a link the app does not open ("allakhazam.com"). */
export function wikiTextLinkSite(url: string | undefined): string {
  try {
    return new URL(url ?? '').hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
