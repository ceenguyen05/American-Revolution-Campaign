#!/usr/bin/env bash
# Jetson gate and playthrough sweep. Writes a short text summary into docs/jetson/reports/.
# Usage (repo root): bash tools/jetson/sweep.sh [--skip-e2e]
# Label results with the power mode. Never run git writes. See docs/WORKFLOW.md section 8.

set -u
SKIP_E2E=0
[ "${1:-}" = "--skip-e2e" ] && SKIP_E2E=1

[ -f package.json ] || { echo "Run from the repo root."; exit 2; }
mkdir -p docs/jetson/reports jetson-transfer

STAMP=$(date +%Y-%m-%d_%H%M)
OUT="docs/jetson/reports/sweep-$STAMP.md"
MODE=$( (sudo -n nvpmodel -q 2>/dev/null || nvpmodel -q 2>/dev/null) | head -n 2 | tr '\n' ' ')
[ -n "$MODE" ] || MODE="unknown (nvpmodel not readable)"

{
  echo "# Jetson sweep $STAMP"
  echo
  echo "- Power mode: $MODE"
  echo "- Machine: $(uname -srm), node $(node -v 2>/dev/null)"
  echo "- Commit: $(git rev-parse --short HEAD 2>/dev/null) (working tree changes: $(git status --short 2>/dev/null | wc -l))"
  echo
  echo "| Step | Result |"
  echo "|---|---|"
} > "$OUT"

FAIL=0
run() {
  local name="$1"; shift
  local log="jetson-transfer/sweep-$STAMP-$(echo "$name" | tr ' ' '_').log"
  echo "== $name"
  if "$@" > "$log" 2>&1; then
    echo "| $name | pass |" >> "$OUT"
  else
    echo "| $name | FAIL (see $log) |" >> "$OUT"
    FAIL=1
  fi
}

run "lint"       npm run lint
run "typecheck"  npm run typecheck
run "unit tests" npm test
run "build"      npm run build

if [ "$SKIP_E2E" -eq 0 ]; then
  if [ -f playwright.jetson.config.ts ]; then
    run "playthroughs" npx playwright test -c playwright.jetson.config.ts
  else
    echo "| playthroughs | skipped: playwright.jetson.config.ts missing |" >> "$OUT"
  fi
fi

echo >> "$OUT"
if [ "$FAIL" -eq 0 ]; then echo "Result: green." >> "$OUT"; else echo "Result: RED. Logs are in jetson-transfer/ (not in git)." >> "$OUT"; fi
echo "Summary written to $OUT"
exit "$FAIL"
