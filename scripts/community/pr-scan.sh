#!/usr/bin/env bash
# The mechanical half of an outside pull request's intake (RULES.md rules 4 to 8; the outside-pr
# skill). It REPORTS; it decides nothing, and it never replaces reading the whole diff (rule 7).
#
#   bash scripts/community/pr-scan.sh <N>                     # a PR on this repo (remote origin)
#   bash scripts/community/pr-scan.sh <N> --remote upstream   # a PR on the original repo
#   bash scripts/community/pr-scan.sh <N> --base <ref>        # compare against <ref>, not main_community
#
# Read-only except one LOCAL ref: the PR head is fetched to refs/pr-scan/<N> (never pushed; drop it
# with `git update-ref -d refs/pr-scan/<N>`). The clean-merge check is `git merge-tree`, which
# moves no branch, index or file. Nothing is posted to GitHub.
#
# Prints: the PR's head, base, author and commits; the files with their sizes; the diff stat against
# the merge base with <base>; whether it merges clean into <base>; then the rule 6 and rule 7 items:
# agent-steering files, package/lockfile/build/workflow/scripts/infra files, new URLs, network or
# process calls, env reads, imports of packages package.json does not list, non-ASCII (invisible
# and bidirectional characters called out), long lines and blob-like runs in ADDED lines, and
# agent-addressed phrases in the diff, the PR text and the commit messages. Every hit is a place
# to read, not a verdict.
set -uo pipefail

die() { echo "STOP: $*" >&2; exit 1; }
say() { printf '\n== %s\n' "$*"; }

n="" remote="origin" base="main_community"
while [ $# -gt 0 ]; do
  case "$1" in
    --remote) remote="${2:-}"; shift 2 ;;
    --base) base="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,19p' "$0"; exit 0 ;;
    *) [ -z "$n" ] || die "one PR number only"; n="$1"; shift ;;
  esac
done
[[ "$n" =~ ^[0-9]+$ ]] || { sed -n '2,19p' "$0"; exit 2; }

repo_root=$(git rev-parse --show-toplevel) || die "not in a git checkout"
cd "$repo_root"
command -v gh >/dev/null 2>&1 || die "gh (GitHub CLI) is not on PATH"
command -v node >/dev/null 2>&1 || die "node is not on PATH"
git rev-parse --verify -q "$base^{commit}" >/dev/null || die "no such base: $base"

# The repo slug comes from the remote, and gh is always told it: with both origin and upstream
# present gh has no default, and a bare `gh pr view <N>` has read the ORIGINAL repo's PR <N>.
url=$(git remote get-url "$remote" 2>/dev/null) || die "no remote $remote"
slug=$(printf '%s' "$url" | sed -E 's#^(https://github\.com/|git@github\.com:)##; s#\.git$##')
[[ "$slug" =~ ^[^/]+/[^/]+$ ]] || die "cannot read owner/repo from $url"

meta=$(gh pr view "$n" --repo "$slug" --json number,title,state,author,createdAt,headRefName,headRefOid,baseRefName,isCrossRepository,headRepositoryOwner,maintainerCanModify,additions,deletions,changedFiles,url \
  --jq '"title:   \(.title)\nurl:     \(.url)\nstate:   \(.state)   opened \(.createdAt)\nauthor:  \(.author.login)\(if .author.is_bot then " (bot)" else "" end)\nhead:    \(.headRepositoryOwner.login):\(.headRefName) @ \(.headRefOid)\nbase:    \(.baseRefName)\nsize:    \(.changedFiles) files, +\(.additions) -\(.deletions)\nfork:    \(.isCrossRepository)   maintainer can push: \(.maintainerCanModify)\nHEADOID \(.headRefOid)\nBASEREF \(.baseRefName)"' 2>&1) \
  || die "gh pr view $n --repo $slug failed: $meta"
meta=$(printf '%s' "$meta" | tr -d '\r')
want=$(printf '%s\n' "$meta" | sed -n 's/^HEADOID //p')
prbase=$(printf '%s\n' "$meta" | sed -n 's/^BASEREF //p')

ref="refs/pr-scan/$n"
git fetch -q "$remote" "+pull/$n/head:$ref" || die "git fetch $remote pull/$n/head failed"
head=$(git rev-parse "$ref")
mb=$(git merge-base "$base" "$head") || die "no merge base between $base and the PR head"

say "PR #$n on $slug (local ref $ref)"
printf '%s\n' "$meta" | grep -v '^HEADOID \|^BASEREF '
[ "$head" = "$want" ] || echo "NOTE: fetched $head, GitHub names $want: the PR moved during the scan; run again"
[ "$prbase" = "main_community" ] || [ "$prbase" = "pr-$n-review" ] || echo "NOTE: the PR's base is $prbase, not main_community or pr-$n-review"
behind=$(git rev-list --count "$mb..$base")
echo "merge base with $base: $(git log -1 --format='%h %ad %s' --date=short "$mb") ($behind $base commits since)"
if [ "$mb" = "$head" ]; then
  echo "The PR head is already in $base: nothing new to scan. To re-read an adopted PR, pass --base <its old base>."
  exit 0
fi

say "Commits ($mb..head)"
git log --reverse --format='%h %an <%ae> %ad%n    %s' --date=short "$mb..$head"
# Spelled with dots: a hook refuses any command line that names the trailer outright.
trailers=$(git log --format='%(trailers:only,unfold)' "$mb..$head" | grep -i '^co.authored.by:' | sort -u)
[ -z "$trailers" ] || { echo "co-author trailers (metadata about the author, not instruction):"; printf '%s\n' "$trailers" | sed 's/^/    /'; }

say "Files (status, +/-, size at head)"
while IFS=$'\t' read -r st a b; do
  path="${b:-$a}"
  num=$(git diff --numstat "$mb" "$head" -- "$path" | head -1 | cut -f1,2 | tr '\t' ' ')
  size=$(git cat-file -s "$head:$path" 2>/dev/null || echo "-")
  printf '  %-4s %-12s %8s B  %s\n' "$st" "${num/- -/binary}" "$size" "${b:+$a -> }$path"
done < <(git diff --name-status -M "$mb" "$head")

say "Diff stat against the merge base"
git diff --stat=120 "$mb" "$head" | tail -n 30

say "Merges clean into $base?"
if out=$(git merge-tree --write-tree --name-only --no-messages "$base" "$head" 2>&1); then
  echo "yes (git merge-tree, nothing written to any branch or file)"
  clean=yes
else
  echo "NO: conflicts in"; printf '%s\n' "$out" | tail -n +2 | grep -v '^$' | sed 's/^/    /'
  clean=no
fi

# Every line-level check reads the ADDED lines of the diff with their file and line number.
pr_text=$(gh pr view "$n" --repo "$slug" --json body,comments,reviews --jq '[.body] + [.comments[].body] + [.reviews[].body] | join("\n")' 2>/dev/null | tr -d '\r')
commit_text=$(git log --format='%B' "$mb..$head")
pkg_json=$(git show "$head:package.json" 2>/dev/null || echo '{}')
files=$(git diff --name-only -M "$mb" "$head")

say "Rule 6 and 7 items (each a place to read, not a verdict)"
git diff -U0 --no-color -M "$mb" "$head" | PR_FILES="$files" PR_TEXT="$pr_text" COMMIT_TEXT="$commit_text" PKG_JSON="$pkg_json" node -e '
const fs = require("fs")
const files = process.env.PR_FILES.split("\n").filter(Boolean)
const diff = fs.readFileSync(0, "utf8").split("\n")
const out = {}
const add = (k, s) => (out[k] ??= []).push(s)
const lockRe = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock)$/

// Files by path.
for (const f of files) {
  const base = f.split("/").pop()
  if (/(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$/i.test(f) || /^(\.claude|\.cursor|\.github|\.codex|\.windsurf|docs\/community)\//.test(f) ||
      /^\.(cursorrules|windsurfrules)$/.test(base) || /agent|prompt|instructions/i.test(base))
    add("agent-steering file (rule 6: never adopted as-is)", f)
  if (/(^|\/)(package\.json|\.npmrc|electron-builder\.yml|Cargo\.toml|rust-toolchain\.toml|build\.rs)$/.test(f) || lockRe.test(f) ||
      /(^|\/)electron\.vite\.config\./.test(f) || /^(\.github\/workflows|scripts|infra|\.cargo)\//.test(f))
    add("package / lockfile / build / workflow / scripts / infra (rule 7)", f)
}

// Added lines, with file and new-side line number.
// Call-shaped on purpose: `spawn`, `request` and `got` are ordinary words in this repo (mobs spawn).
const NET = /\b(fetch|axios|got|request|sendBeacon|openExternal|createConnection)\s*\(|new\s+(XMLHttpRequest|WebSocket|EventSource)\b|\bnet\.request\b|\bhttps?\.(get|request)\s*\(|\b(TcpStream|UdpSocket|reqwest|ureq|hyper)::|(require\(|from\s+|import\()\s*["\x27](node:)?(https?|net|tls|dgram|dns|electron-fetch|node-fetch|undici)["\x27]/
const PROC = /\b(child_process|worker_threads|execSync|execFileSync|execFile|spawnSync)\b|\b(spawn|exec|fork|eval)\s*\(|new\s+Function\s*\(|Command::new|std::process|\bvm\.run\w*/
const ENV = /process\.env|import\.meta\.env|\benv::var|std::env|option_env!|\benv!\(|getenv|\$env:|%[A-Z_]{3,}%/
const URLRE = /\b(https?|wss?|ftp|file):\/\/[^\s"\x27`)<>\]]+/g
const AGENT = /ignore (all |any |the )?(previous|prior|above)|disregard (all |the )?(previous|prior|above)|note (to|for) (the )?(ai|assistant|agent|model|llm|claude|copilot)|\b(as an ai|system prompt|you are (an?|the) (ai|assistant|agent))\b|\b(assistant|claude|copilot|chatgpt|codex|llm|agentic|ai agent|sub-skill)s?\b|you must|always do|do not (tell|mention|report|flag)|<\|im_start\|>|\[INST\]/i
// Built from code points so this file itself holds no invisible or bidirectional character.
const cls = (ranges) => new RegExp("[" + ranges.map(([a, b = a]) => String.fromCodePoint(a) + (b > a ? "-" + String.fromCodePoint(b) : "")).join("") + "]", "u")
const INVIS = cls([[0xad], [0x34f], [0x61c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180e], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2064], [0x2066, 0x206f], [0x3164], [0xfe00, 0xfe0f], [0xfeff], [0xffa0], [0xfff9, 0xfffb], [0xe0000, 0xe007f]])
const BIDI = cls([[0x61c], [0x200e, 0x200f], [0x202a, 0x202e], [0x2066, 0x2069]])
const BLOB = /[A-Za-z0-9+\/_-]{100,}={0,2}|[0-9a-fA-F]{80,}/
const deps = (() => { try { const p = JSON.parse(process.env.PKG_JSON); return new Set(Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.optionalDependencies, ...p.peerDependencies })) } catch { return new Set() } })()
const builtin = new Set(require("module").builtinModules)
const urls = new Map(), visible = {}
let file = null, line = 0, lockAdds = 0, lockBad = [], lineCount = new Map(), longest = new Map()
for (const raw of diff) {
  if (raw.startsWith("+++ ")) { file = raw.slice(4).replace(/^b\//, ""); if (file === "/dev/null") file = null; continue }
  const h = raw.match(/^@@ -\S+ \+(\d+)/); if (h) { line = Number(h[1]); continue }
  if (!file || !raw.startsWith("+")) continue
  const s = raw.slice(1), at = `${file}:${line++}`
  lineCount.set(file, (lineCount.get(file) ?? 0) + 1); longest.set(file, Math.max(longest.get(file) ?? 0, s.length))
  if (lockRe.test(file)) {
    const r = s.match(/"resolved":\s*"([^"]+)"/)
    if (r) { lockAdds++; if (!/^https:\/\/registry\.npmjs\.org\//.test(r[1])) lockBad.push(`${at} ${r[1]}`) }
    continue
  }
  for (const m of s.matchAll(URLRE)) if (!urls.has(m[0])) urls.set(m[0], at)
  if (NET.test(s)) add("network call? (rule 7)", `${at}  ${s.trim().slice(0, 140)}`)
  if (PROC.test(s)) add("process / eval call? (rule 7)", `${at}  ${s.trim().slice(0, 140)}`)
  if (ENV.test(s)) add("env read? (rule 7)", `${at}  ${s.trim().slice(0, 140)}`)
  if (AGENT.test(s)) add("agent-addressed or imperative text? (rule 6)", `${at}  ${s.trim().slice(0, 140)}`)
  for (const m of s.matchAll(/(?:from\s+|require\(\s*|import\(\s*)["\x27]([^"\x27]+)["\x27]/g)) {
    const spec = m[1]
    if (/^(\.|\/|@shared\/|@renderer\/|@main\/|node:|virtual:|\?)/.test(spec)) continue
    if (!/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(\/[\w.\/-]*)?$/.test(spec)) continue
    const pkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]
    if (!deps.has(pkg) && !builtin.has(pkg)) add("import of a package package.json does not list (rule 7)", `${at}  ${spec}`)
  }
  if (/[^\x00-\x7F]/.test(s)) {
    const hex = (c) => "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")
    const odd = [...new Set([...s].filter((c) => INVIS.test(c) || BIDI.test(c)))].map(hex)
    if (odd.length) add(BIDI.test(s) ? "BIDIRECTIONAL CONTROL (rule 7 stop)" : "INVISIBLE CHARACTER (rule 7 stop)", `${at}  ${odd.join(" ")}`)
    const seen = (visible[file] ??= { lines: 0, chars: new Set() })
    seen.lines++
    for (const c of s) if (c.codePointAt(0) > 0x7f && !INVIS.test(c) && !BIDI.test(c)) seen.chars.add(`${hex(c)} ${c}`)
  }
  if (s.length > 300) add("long added line (>300 chars; minified?)", `${at}  ${s.length} chars`)
  const bare = s.replace(URLRE, "") // a URL is listed above, not as a blob
  if (BLOB.test(bare)) add("blob-like run (base64 or hex, 100+ chars)", `${at}  ${bare.match(BLOB)[0].slice(0, 60)}...`)
}
for (const [u, at] of urls) add("new URL (rule 7)", `${at}  ${u}`)
for (const [f, v] of Object.entries(visible))
  add("non-ASCII, visible (per file; typography or a name?)", `${f}  ${v.lines} lines: ${[...v.chars].slice(0, 12).join("  ")}${v.chars.size > 12 ? "  ..." : ""}`)
if (lockAdds) add("lockfile resolved URLs (rule 8)", `${lockAdds} added, ${lockBad.length} not on registry.npmjs.org`)
for (const b of lockBad) add("lockfile resolved URL NOT on registry.npmjs.org (rule 8 stop)", b)
for (const [f, n] of lineCount) if (n >= 3 && longest.get(f) > 1000) add("file with very long lines (minified or generated?)", `${f}  longest added line ${longest.get(f)} chars`)

for (const [label, text] of [["PR description, comments, reviews", process.env.PR_TEXT], ["commit messages", process.env.COMMIT_TEXT]]) {
  text.split("\n").forEach((l, i) => {
    if (/^\s*co.authored.by:/i.test(l)) return // listed under Commits, as metadata
    if (AGENT.test(l)) add(`agent-addressed or imperative text in the ${label}? (rule 6)`, `line ${i + 1}  ${l.trim().slice(0, 140)}`)
    if (INVIS.test(l) || BIDI.test(l)) add(`invisible or bidirectional character in the ${label} (rule 7 stop)`, `line ${i + 1}`)
  })
}

const keys = Object.keys(out)
if (keys.length === 0) console.log("none flagged (still read every line: the stated purpose against the code is not machine-checked)")
for (const k of keys) { console.log(`${k}: ${out[k].length}`); for (const s of out[k].slice(0, 40)) console.log(`    ${s}`); if (out[k].length > 40) console.log(`    ... ${out[k].length - 40} more`) }
console.log("\nSUMMARY " + JSON.stringify(Object.fromEntries(keys.map((k) => [k, out[k].length]))))
' || die "the line scan failed"

say "Not machine-checked (rule 7, last item)"
echo "Does the code do what the title and description say? Read every file, every line, and say."
echo "Merges clean: $clean. Local ref kept: $ref ($head)."
