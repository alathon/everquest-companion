#!/usr/bin/env bash
# release-gate.sh: the FULL pre-tag gate (RELEASING.md, "Before the tag", step 5), every lane at
# once, stamped by the tree it ran on.
#
# Why it exists (owner, 2026-12-14: "how come it takes us 2-4 hours to get a release out"): the
# gate ran its parts one after another (typecheck, lint, unit, cargo, then e2e: 25 minutes on
# 2026-12-14), and after a fix it ran everything again. Here the lanes run side by side, so the
# gate costs about the e2e wall (10 to 16 minutes), and a re-run after a fix re-runs only what the
# fix can have changed. Nothing is dropped: every lane runs on the tree that is tagged, or its
# result is carried from a tree whose inputs for that lane are the same.
#
# Usage (Git Bash, from the clone or worktree to gate, Node 24 first on PATH in /c/ form):
#   bash scripts/community/release-gate.sh           # the full gate on HEAD's tree
#   bash scripts/community/release-gate.sh --rerun   # after a fix to the last red gate (below)
#   bash scripts/community/release-gate.sh --status  # what is known about HEAD's tree; exit 0 if green
#   bash scripts/community/release-gate.sh --force   # run the full gate even on a tree already green
#   bash scripts/community/release-gate.sh --plan    # with or without --rerun: print what would run, run nothing
#
# Lanes, all started together:
#   e2e     npm run test:e2e (every spec; the runner's own alone-retry sorts flaky from red)
#   checks  npm run typecheck, then npm run lint
#   unit    known-reds.sh, then cargo test --workspace when an engine input changed since the
#           previous community-* tag (engine-changed.sh); otherwise cargo is "skipped". A unit test
#           that fails runs again ALONE once the other lanes are done: passing alone makes it
#           "flaky under load" (unit_flaky= in the stamp), failing again keeps the lane red.
#
# The stamp: <git common dir>/eqc-release-gate/<tree>.txt, one key=value per line. A tree that is
# already green is not gated again (RULES.md rule 11: a tree equal to the gated tree is not gated
# again); the run prints so and exits 0.
#
# --rerun reads the last red stamp and the files changed since its commit:
#   - typecheck, lint and unit always run again (about 3 minutes; they are cheap and global);
#   - cargo runs again if it was red or an engine input changed since then, else it is carried;
#   - e2e: carried when it was green and only docs or release tooling (scripts/community/) changed; when every change is a test file
#     (tests/e2e/**, tests/*.test.mts) only the red specs and the specs that import a changed e2e
#     helper (followed through helper imports) run; any other change (src/, engine/, scripts/,
#     fixtures, package files) runs every spec again. A test file cannot change what the app does,
#     so a spec whose own files did not change keeps its result.
set -uo pipefail

mode=full; plan=0
for a in "$@"; do
  case "$a" in
    --rerun) mode=rerun ;;
    --status) mode=status ;;
    --force) mode=force ;;
    --plan) plan=1 ;;
    -h|--help) sed -n '2,36p' "$0"; exit 0 ;;
    *) echo "release-gate: unknown argument $a" >&2; exit 2 ;;
  esac
done

repo=$(git rev-parse --show-toplevel)
cd "$repo"
common=$(cd "$(git rev-parse --git-common-dir)" && pwd)
stamps="$common/eqc-release-gate"
mkdir -p "$stamps"
tree=$(git rev-parse HEAD^{tree})
commit=$(git rev-parse HEAD)
stamp="$stamps/$tree.txt"

get() { # get <file> <key>
  grep -m1 "^$2=" "$1" 2>/dev/null | cut -d= -f2-
}

green_stamp() { # every lane green or skipped
  [ -f "$1" ] || return 1
  for k in typecheck lint unit cargo e2e; do
    case "$(get "$1" "$k")" in green|skipped|carried-green|carried-skipped) ;; *) return 1 ;; esac
  done
}

if [ "$mode" = status ]; then
  if [ -f "$stamp" ]; then cat "$stamp"; else echo "no gate has run on tree $tree (HEAD $commit)"; fi
  green_stamp "$stamp"; exit $?
fi

if [ $plan = 0 ] && [ "$mode" != force ] && green_stamp "$stamp"; then
  echo "release-gate: tree $tree is already green ($(get "$stamp" when), commit $(get "$stamp" commit)); nothing to run."
  exit 0
fi

if [ $plan = 0 ] && [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "release-gate: the tree has uncommitted changes; commit first so the stamp names what was gated." >&2
  exit 2
fi

node_major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ $plan = 0 ] && [ "$node_major" != 24 ]; then
  echo "release-gate: node $(node -v 2>/dev/null) is first on PATH; put Node 24 first in /c/ form (WORKFLOW.md)." >&2
  exit 2
fi

# ---- what each lane does this time ----------------------------------------------------------
run_unit=1; run_checks=1; run_cargo=auto; e2e_specs=all
carried_from=""
if [ "$mode" = rerun ]; then
  last=$(cat "$stamps/last-red" 2>/dev/null || true)
  prev="$stamps/$last.txt"
  [ -n "$last" ] && [ -f "$prev" ] || { echo "release-gate: --rerun needs an earlier red gate; none is recorded. Run the full gate." >&2; exit 2; }
  base=$(get "$prev" commit)
  git cat-file -e "$base^{commit}" 2>/dev/null || { echo "release-gate: the red gate's commit $base is gone; run the full gate." >&2; exit 2; }
  carried_from="$last"
  mapfile -t changed < <(git diff --name-only "$base" HEAD)
  echo "release-gate: re-run after the red gate on $base; ${#changed[@]} file(s) changed since."

  # cargo
  prev_cargo=$(get "$prev" cargo)
  if [ "$prev_cargo" != red ] && [ "$(bash scripts/community/engine-changed.sh "$base")" = no ]; then
    run_cargo="carry:$prev_cargo"
  fi

  # e2e
  only_docs=1; only_tests=1
  for f in "${changed[@]}"; do
    case "$f" in
      docs/*|*.md|scripts/community/*) ;;   # release tooling ships in no build
      tests/e2e/run-all.mts|tests/e2e/build.mts|tests/e2e/appWindow.mts) only_docs=0; only_tests=0 ;;
      tests/e2e/*|tests/*.test.mts) only_docs=0 ;;
      *) only_docs=0; only_tests=0 ;;
    esac
  done
  prev_e2e=$(get "$prev" e2e)
  if [ "$prev_e2e" = green ] || [ "$prev_e2e" = carried-green ]; then
    if [ $only_docs = 1 ]; then e2e_specs="carry"; fi
  fi
  if [ "$e2e_specs" = all ] && [ $only_tests = 1 ]; then
    # The red specs, plus every spec that reaches a changed e2e file through its imports.
    declare -A pick=()
    for s in $(get "$prev" e2e_red); do pick[$s]=1; done
    # Every spec that reaches a changed e2e file through its relative imports (one pass in node:
    # a grep per file and per touched name took minutes on Windows once a shared helper changed).
    mapfile -t reached < <(printf '%s\n' "${changed[@]}" | grep -E '^tests/e2e/[^/]+\.mts$' | node -e '
      const fs = require("fs"), path = require("path");
      const dir = "tests/e2e";
      const base = (f) => path.basename(f).replace(/\.(m?[jt]s)$/, "");
      const touched = new Set(fs.readFileSync(0, "utf8").split(/\r?\n/).filter(Boolean).map(base));
      const imports = {};
      for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".mts"))) {
        const src = fs.readFileSync(path.join(dir, f), "utf8");
        imports[base(f)] = [...src.matchAll(/from\s+["\x27]\.\/([^"\x27]+)["\x27]/g)].map((m) => base(m[1]));
      }
      for (let grew = true; grew; ) {
        grew = false;
        for (const [f, deps] of Object.entries(imports)) {
          if (!touched.has(f) && deps.some((d) => touched.has(d))) { touched.add(f); grew = true; }
        }
      }
      for (const t of touched) if (t.endsWith(".e2e") && imports[t]) console.log(t + ".mts");
    ')
    for s in "${reached[@]}"; do pick[$s]=1; done
    if [ ${#pick[@]} -eq 0 ]; then
      if [ "$prev_e2e" = green ] || [ "$prev_e2e" = carried-green ]; then e2e_specs="carry"; else e2e_specs=all; fi
    else
      e2e_specs="${!pick[*]}"
    fi
  fi
fi

engine_base=$(git describe --tags --match 'community-*' --abbrev=0 HEAD 2>/dev/null || echo main_community)
if [ "$run_cargo" = auto ]; then
  if [ "$(bash scripts/community/engine-changed.sh "$engine_base")" = yes ]; then run_cargo=1; else run_cargo=skip; fi
fi

if [ $plan = 1 ]; then
  echo "release-gate --plan: tree $tree, HEAD $commit"
  echo "  checks: typecheck + lint"
  echo "  unit:   known-reds.sh; cargo: $run_cargo (engine inputs since $engine_base)"
  echo "  e2e:    $e2e_specs"
  exit 0
fi

# ---- run the lanes ----------------------------------------------------------------------------
logs=$(mktemp -d "${TMPDIR:-/tmp}/release-gate-XXXXXX")
started=$(date +%s)
echo "release-gate: tree $tree, HEAD $commit; logs in $logs"
echo "  checks: typecheck + lint"
echo "  unit:   known-reds.sh; cargo: $run_cargo (engine inputs since $engine_base)"
echo "  e2e:    $e2e_specs"

lane_e2e() {
  case "$e2e_specs" in
    carry) echo carry > "$logs/e2e.status"; return ;;
    all) npm run test:e2e > "$logs/e2e.log" 2>&1 ;;
    *) # shellcheck disable=SC2086
       npm run test:e2e -- $e2e_specs > "$logs/e2e.log" 2>&1 ;;
  esac
  echo $? > "$logs/e2e.status"
}
lane_checks() {
  npm run typecheck > "$logs/typecheck.log" 2>&1; echo $? > "$logs/typecheck.status"
  npm run lint > "$logs/lint.log" 2>&1; echo $? > "$logs/lint.status"
}
lane_unit() {
  bash scripts/community/known-reds.sh > "$logs/unit.log" 2>&1; echo $? > "$logs/unit.status"
  case "$run_cargo" in
    1) ( cd engine && nice -n 10 cargo test --workspace --no-fail-fast ) > "$logs/cargo.log" 2>&1; echo $? > "$logs/cargo.status" ;;
    *) echo "$run_cargo" > "$logs/cargo.status" ;;
  esac
}

lane_e2e & p1=$!
lane_checks & p2=$!
lane_unit & p3=$!
wait $p2; echo "  checks done ($(( $(date +%s) - started ))s): typecheck $(cat "$logs/typecheck.status"), lint $(cat "$logs/lint.status")"
wait $p3; echo "  unit done ($(( $(date +%s) - started ))s): unit $(cat "$logs/unit.status"), cargo $(cat "$logs/cargo.status")"
wait $p1; echo "  e2e done ($(( $(date +%s) - started ))s): $(cat "$logs/e2e.status")"

# A unit test that failed while the other lanes loaded the machine is run again ALONE, now that they
# are done: the rule for unit flakes (WORKFLOW.md, "Known unit flake": re-run before treating it as
# red), done the way the e2e runner already does it. One that passes alone is "flaky under load",
# named in the stamp; one that fails again keeps the lane red. 2026-12-14: jsonChunkRead's 60 ms
# slice budget broke once beside e2e and cargo, and passed alone three times in three.
unit_flaky=""
if [ "$(cat "$logs/unit.status")" != 0 ]; then
  mapfile -t failing < <(tr -d '\r' < "$logs/unit.log" | sed -n '/^STOP: failing tests that are not known reds:/,$p' | sed -n 's/^  //p')
  if [ ${#failing[@]} -gt 0 ]; then
    echo "  unit: ${#failing[@]} failing test(s); each runs again alone"
    alone_ok=1
    for name in "${failing[@]}"; do
      mapfile -t files < <(grep -lF -- "$name" tests/*.test.mts 2>/dev/null)
      pattern=$(printf '%s' "$name" | sed 's/[][\\.^$*+?(){}|/]/\\&/g')
      out=""
      [ ${#files[@]} -gt 0 ] && out=$(node --import tsx --test --test-name-pattern="^${pattern}\$" "${files[@]}" 2>&1)
      printf '%s\n' "$out" >> "$logs/unit-alone.log"
      # Passed alone means it RAN and passed: a pattern that matched nothing also exits 0.
      if printf '%s' "$out" | tr -d '\r' | grep -qE '^ℹ pass [1-9]' && printf '%s' "$out" | tr -d '\r' | grep -qE '^ℹ fail 0$'; then
        echo "    passed alone: $name"
        unit_flaky="${unit_flaky:+$unit_flaky | }$name"
      else
        echo "    RED alone: $name"
        alone_ok=0
      fi
    done
    [ $alone_ok = 1 ] && echo 0 > "$logs/unit.status"
  fi
fi

# ---- the verdict and the stamp ----------------------------------------------------------------
verdict() { # verdict <status file content>
  case "$1" in
    0) echo green ;;
    skip) echo skipped ;;
    carry) echo "carried-$(get "$stamps/$carried_from.txt" e2e | sed 's/^carried-//')" ;;
    carry:*) echo "carried-${1#carry:}" | sed 's/carried-carried-/carried-/' ;;
    *) echo red ;;
  esac
}
tc=$(verdict "$(cat "$logs/typecheck.status")")
li=$(verdict "$(cat "$logs/lint.status")")
un=$(verdict "$(cat "$logs/unit.status")")
ca=$(verdict "$(cat "$logs/cargo.status")")
e2=$(verdict "$(cat "$logs/e2e.status")")

e2e_run=""; e2e_red=""; e2e_flaky=""
if [ -f "$logs/e2e.log" ]; then
  e2e_run=$(tr -d '\r' < "$logs/e2e.log" | grep -oE 'artifacts/[0-9TZ-]+/' | tail -1 | sed 's#artifacts/##; s#/$##')
  if [ -n "$e2e_run" ] && [ -f "tests/e2e/artifacts/$e2e_run/summary.json" ]; then
    e2e_red=$(node -e 'const s=require(process.argv[1]); console.log((s.red||[]).join(" "))' "$repo/tests/e2e/artifacts/$e2e_run/summary.json")
    e2e_flaky=$(node -e 'const s=require(process.argv[1]); console.log((s.flaky||[]).join(" "))' "$repo/tests/e2e/artifacts/$e2e_run/summary.json")
  fi
fi

{
  echo "tree=$tree"
  echo "commit=$commit"
  echo "when=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "seconds=$(( $(date +%s) - started ))"
  echo "mode=$mode"
  [ -n "$carried_from" ] && echo "rerun_of=$carried_from"
  echo "typecheck=$tc"
  echo "lint=$li"
  echo "unit=$un"
  echo "cargo=$ca"
  echo "e2e=$e2"
  echo "e2e_scope=$e2e_specs"
  echo "e2e_run=$e2e_run"
  echo "e2e_red=$e2e_red"
  echo "e2e_flaky=$e2e_flaky"
  echo "unit_flaky=$unit_flaky"
  echo "logs=$logs"
} > "$stamp"

echo
cat "$stamp"
if green_stamp "$stamp"; then
  echo
  echo "release-gate: GREEN on tree $tree."
  exit 0
fi
[ -n "${EQC_GATE_KEEP_LAST:-}" ] || echo "$tree" > "$stamps/last-red"   # delta-gate.sh sets it: its quest reds are expected
echo
echo "release-gate: RED. Read the red lane's log in $logs; fix on a work branch, merge, then run with --rerun." >&2
for k in typecheck lint unit cargo; do
  [ "$(get "$stamp" $k)" = red ] && { echo "--- $k (tail)" >&2; tail -25 "$logs/$k.log" >&2; }
done
[ "$e2" = red ] && echo "--- e2e red: $e2e_red (artifacts/$e2e_run/)" >&2
exit 1
