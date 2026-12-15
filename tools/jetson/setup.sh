#!/usr/bin/env bash
# Jetson first-run check. Reports what is installed and what is missing. Changes nothing.
# Usage (repo root): bash tools/jetson/setup.sh
# See docs/WORKFLOW.md section 9.

set -u
ok()   { printf '  [ok]   %s\n' "$1"; }
warn() { printf '  [MISS] %s\n' "$1"; MISSING=1; }
MISSING=0

echo "== Machine"
uname -srm
[ -r /etc/nv_tegra_release ] && head -n 1 /etc/nv_tegra_release
[ -r /proc/device-tree/model ] && printf 'Board: %s\n' "$(tr -d '\0' < /proc/device-tree/model)"
echo "Cores: $(nproc)   Memory: $(free -h | awk '/^Mem:/ {print $2}')"

echo "== Power mode (label every performance number with this)"
if command -v nvpmodel >/dev/null 2>&1; then
  (sudo -n nvpmodel -q 2>/dev/null || nvpmodel -q 2>/dev/null) | head -n 2
else
  warn "nvpmodel not found"
fi
command -v jetson_clocks >/dev/null 2>&1 && echo "jetson_clocks present (run 'sudo jetson_clocks --show' to read the clock state)"

echo "== GPU"
if command -v nvidia-smi >/dev/null 2>&1; then nvidia-smi -L; else echo "nvidia-smi not present (normal on Jetson; try tegrastats)"; fi
[ -d /usr/local/cuda ] && ok "CUDA at /usr/local/cuda" || echo "  (no /usr/local/cuda; only matters for optional GPU batch jobs)"

echo "== Disk (both drives were nearly full on the earlier Jetson)"
df -h . | tail -n 1

echo "== Tools"
if command -v node >/dev/null 2>&1; then
  v=$(node -v); major=${v#v}; major=${major%%.*}
  if [ "$major" -ge 22 ]; then ok "node $v"; else warn "node $v (need 22 or newer; the old Jetson used /mnt/nvme/tools/arc-env.sh)"; fi
else
  warn "node not found (source /mnt/nvme/tools/arc-env.sh if it exists)"
fi
command -v npm >/dev/null 2>&1 && ok "npm $(npm -v)" || warn "npm"
command -v git >/dev/null 2>&1 && ok "git $(git --version | awk '{print $3}')" || warn "git"
for c in google-chrome chromium chromium-browser chrome; do
  if command -v "$c" >/dev/null 2>&1; then ok "browser: $c"; BROWSER=1; break; fi
done
[ "${BROWSER:-0}" = 1 ] || warn "no Chrome or Chromium on PATH (set the path in playwright.jetson.config.ts)"
command -v toktx >/dev/null 2>&1 && ok "toktx (optional, KTX2 trials)" || echo "  (toktx not installed; only needed for optional KTX2 trials)"
if command -v blender >/dev/null 2>&1; then
  echo "  NOTE: Blender is installed here. This machine never runs Blender (docs/WORKFLOW.md)."
fi

echo "== Repo"
[ -f package.json ] && ok "package.json" || warn "run this from the repo root"
[ -d node_modules ] && ok "node_modules present" || echo "  (run: npm ci)"
[ -f playwright.jetson.config.ts ] && ok "playwright.jetson.config.ts" || warn "playwright.jetson.config.ts (copy playwright.config.ts, set headless, WebGL2, Chrome path; it is gitignored)"
if [ -d .git ]; then
  n=$(git ls-files assets-src 2>/dev/null | wc -l)
  if [ "$n" -gt 1000 ]; then warn "git tracks $n files under assets-src: the one-time repair in docs/WORKFLOW.md section 10 has not been done"; else ok "assets-src tracked files: $n (expected about 322)"; fi
fi

echo
if [ "$MISSING" -eq 0 ]; then echo "Setup check passed."; else echo "Setup check found missing items (see [MISS] above)."; fi
