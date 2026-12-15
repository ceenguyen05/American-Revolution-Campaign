> **If you are resuming, follow §11's Resume protocol in `docs/BRIEF.md` first** (read `docs/HANDOFF.md`, `docs/STATUS.md`, `docs/TASKS.md`, `docs/workers/*`; read-only git; build + test; then continue).

# American Revolution: Campaign: agent rules

First-person, 3D, open-map, story-driven solo campaign about the American Revolution. Browser only (static Vite build on Vercel), desktop only, free, offline with local saves. Full spec: [`docs/BRIEF.md`](docs/BRIEF.md). Its **LOCKED DECISIONS** table is binding and is never re-asked.

## Non-negotiables
- **Official name:** `American Revolution: Campaign`, used everywhere.
- **No git writes, no deploys.** Never run `git add/commit/push/merge/rebase/reset/stash/checkout/switch/branch/worktree/tag` or any `vercel` command. Read-only `git status/diff/log` is fine. Announce save points as
  `COMMIT POINT: <what>. Build: green/red. Suggested message: "<conventional commit>"` and log them in `docs/STATUS.md`.
- **No bots that touch PRs** (no Dependabot or Renovate). CI is the single workflow in `.github/workflows/ci.yml`.
- **Free only:** no paid keys, stores or services. Hosting stays $0 (Vercel Hobby + Blob).
- **Vercel budget (ADR 0007, user decision):** about 24 condensed main-story missions (3/3/3/5/5/5 by act, ADR 0008), 8–15 min each, 0.5–1 km² maps, about 10 shared location sets, texture tiers 512/1K/2K (no 4K), ≤ 600 MB of assets in total (per-pack caps are ceilings; plan to the ADR 0010 averages). Pack builds fail when over budget. Low packs in git, High texture tiers on Vercel Blob with a Low fallback, no Git LFS (ADR 0010). Fix overruns by cutting content, never by adding another host.
- **No AI tells in the shipped game:** no mention of AI, Claude, Anthropic or OpenGame (unless OpenGame code ships, and then only its license in Credits) anywhere a player or a bundle can see: UI, credits, meta tags, console logs, asset names, comments in shipped code. In-game prose reads as human-written: no filler, no "delve" or "tapestry", no emoji, few em dashes.
- **No voice acting.** Characters speak silently through captions plus lip/face animation.
- **Respectful depiction.** Name specific nations and people. No caricatures. Follow `docs/research/native-nations.md` rules. Native content is built from published sources only (no outreach); never claim a nation reviewed it (ADR 0011).
- **Campaign plan:** the approved 24 missions are in `docs/missions/campaign-outline.md` (ADR 0011). Choices never change the next mission; the Act I hero appears in Act I only.
- **Perf baseline:** 30+ fps on the Low preset on an Intel integrated-GPU laptop (WebGL2 fallback). Test on Low every time.
- **Version footer** `v1.0.0` comes from `package.json` via `__APP_VERSION__`.

## Commands
| Task | Command |
|---|---|
| Dev server | `npm run dev` (port 5173) |
| Lint / typecheck / unit tests | `npm run lint` · `npm run typecheck` · `npm test` |
| Production build + preview | `npm run build` · `npm run preview` (port 4280; port 4173 is kept free for the user's OpenGame session) |
| Playwright playtests (local only) | `npm run test:e2e` |
| Format | `npm run format` |

Build, lint, typecheck and tests must stay green. If the build breaks, write `BUILD BROKEN: <reason>` in `docs/STATUS.md` straight away.

## Architecture (initial; ADRs in `docs/decisions/`)
- TypeScript strict + Vite. three.js `WebGPURenderer` + TSL (`three/webgpu`) with a WebGL2 fallback. Rapier (`@dimforge/rapier3d-simd-compat`) for physics. Production builds ship its WASM as a separate file through the `rapierWasmFile()` plugin in `vite.config.ts` (ADR 0005 amendment; re-check on Rapier upgrades).
- ECS + **data-driven missions**: missions, objectives and choice graphs are data (`src/missions/`), never hard-coded.
- HTML/CSS UI overlay. IndexedDB saves behind a `SaveStore` interface so cloud sync can be added later.
- Quality presets Low / Medium / High / Ultra, auto-detected on first launch.

### Layout
```
src/core/        boot, version, config, quality presets, capability detection
src/render/      renderer, post FX, terrain, vegetation, water, sky
src/physics/     Rapier world, character controller
src/gameplay/    player, weapons, horses, NPC AI, choices, grading
src/missions/    mission schema + mission data
src/ui/          title, menus, HUD, captions, choice cards
src/audio/       Web Audio
tests/unit/      Vitest      tests/e2e/   Playwright
assets-src/      raw source art (gitignored), pipelines/ scripts are tracked
public/          compressed runtime assets only (meshopt .glb, KTX2)
docs/            BRIEF, STATUS, TASKS, HANDOFF, workers/, research/, missions/, decisions/
```

### Conventions
- One owner per file at a time (see the worker roster). Workers report what changed, how to use it and perf numbers.
- Every system gets a debug panel and a test.
- Every third-party asset or library goes in `CREDITS.md` with its license. Never redistribute raw Mixamo files.
- Raw art (`.blend`, 4K PNG/EXR, `.fbx`, `.wav`) never goes in `public/`.
- Long jobs (Blender, gltf-transform, playtests) are idempotent and resumable. Write progress to `assets-src/.pipeline-state.json`.
- **No browser windows on the user's screen.** Every Chrome/Playwright launch (tests, probes, benchmarks, OpenGame) is headless. If real-GPU numbers are needed, use a headed window parked off-screen (`--window-position=-32000,-32000`, as `PW_GPU=1` does in `playwright.config.ts`). Always close the browser in a `finally`.
- Tasks are sized at 30–45 minutes or less and end in a testable state.
- **Run Vitest from PowerShell, or from Git Bash after `cd c:/...` (lowercase drive).** `cd /c/...` loads two copies of Vitest and every suite fails with "reading 'config'".

## Worker roster (`.claude/agents/`)
Cap: **at most 4 workers running at once, all Sonnet 5.5 at `high` effort** (ADR 0025, user decision D-56 on 2026-12-08; Opus 5.5 is retired for workers). No `isolation: worktree`, no branches.

| Worker | Model | Owns |
|---|---|---|
| `gameplay-engine-lead` | Sonnet | `src/core`, `src/render`, `src/physics`, `src/gameplay` (engine side), perf |
| `art-director` | Sonnet | `assets-src/pipelines`, `public/` assets, materials/shaders look, characters, animation, `CREDITS.md` asset rows |
| `historian-mission-designer` | Sonnet | `docs/research/`, `docs/missions/`, `src/missions/data/` |
| `level-ui-qa-engineer` | Sonnet | `src/ui`, `src/audio`, level assembly, `tests/e2e`, `vercel.json`, `docs/DEPLOY.md` |

The Lead Architect (main session) owns architecture, interfaces between workers, integration, code review, `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md` and every question to the user. Each worker appends to `docs/workers/<name>.md` on start, at milestones and on finish.

## Cut-off safety (§11)
Update `docs/STATUS.md` before and after every task. Mark tasks `in-progress` in `docs/TASKS.md` before starting them. Overwrite `docs/HANDOFF.md` at each pause with the exact next step.

## OpenGame (Super Game Agent)
Local MCP server `opengame` (`.mcp.json`), checkout at `~/tools/opengame`, workspace `~/.opengame/workspace`, Studio on port 4317, telemetry off. Tools are `openmotion_game_*`; the workflow resource is `openmotion://workflow/game/start`. Use its no-key features only (procedural sprites, Web Audio music, validation, simulation, playtest, cover, trailer). This repo stays the source of truth.

## Two machines (2026-12-15; full rules in `docs/WORKFLOW.md`, which is binding)
- **Laptop** (Windows, primary): Lead Architect, engine, level, UI, all Blender and art work, the Low fps baseline. **Jetson** (Ubuntu arm64): headless sweeps and soak tests, `src/audio`, mission research and data. The Jetson never runs Blender.
- One owner per file across both machines. Per-machine status files: laptop `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md`, `docs/workers/`; Jetson `docs/jetson/`. Cross-machine asks go in `docs/requests/to-laptop.md` and `docs/requests/to-jetson.md`; never edit the other machine's files.
- The art source (`assets-src/` except `pipelines/` and the README) never goes through git. The Jetson gets large files only through `tools/sync/` (scp).
- Worker cap: 4 at once across both machines (laptop up to 3, Jetson 1). Session prompts: `docs/prompts/`.
