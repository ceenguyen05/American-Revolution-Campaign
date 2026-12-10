# HANDOFF (overwritten 2026-12-10, stopped by the user to move to a Linux machine with an NVIDIA GPU)

## State
All four workers were stopped mid-task at the user's request. No workers are running. `npx tsc --noEmit` was clean after the stop (exit 0). Full Vitest, `npm run build` and `80_pack --verify` were NOT re-run after the stop. Treat the tree as "typechecks, unverified".

Done by the Lead this session: compass objective pips and goal line (src/ui/hud/compass-targets.ts, hud.ts, hud.css, wire.ts, assemble.ts), stand-in pools for pool-less characters (looks.ts STAND_IN_POOLS, dress-attach.ts), vite.config.ts watcher ignore for assets-src, tests for both. M16 line-1604 syntax break was fixed by the historian.

Stopped mid-edit (inspect with read-only `git status` / `git diff`, finish or discard):
- Engine playthrough (M10 to M12 bug hunt): was editing src/gameplay/player and mission-host.ts. Its subtitle, E-34 boat-water and end-card checks were never reported.
- Engine arms ids and registries (FP_ARMS_OUTFITS, 7 arms ids, a full npm test run): was updating tests after new pools. Failing suites unknown.
- Level/UI title scene harbour ship plus front-menu polish: was at the screenshot step.
- Art Haudenosaunee pools for M16 (oneida-man, seneca-man, mohawk-man, oneida-woman, haudenosaunee-trade-cloth and -f): just started, probably nothing built. Spec: docs/research/native-dress-oriskany.md.

## Next steps, in order
1. On the new machine: npm install, then `npx tsc --noEmit`, full `npm test` (run Vitest from PowerShell or Git Bash after `cd c:/...` on Windows; on Linux normal paths), `npm run build` (main chunk cap 29.27 kB), `80_pack --verify`. Fix anything the stopped workers left broken.
2. Play the slice on a real GPU: `npm run build`, `npm run preview` (port 4280), M10 `?mission=a4-midnight-ride`, M11 `a4-lexington-green`, M12 `a4-north-bridge`. Check captions on screen, no grey capsules (the dressed crowd attaches lazily), the compass pips and goal line, the boat at the E-34 water level, hails, choices, end card, console errors.
3. Respawn workers (Sonnet 5.5 high, max 4): Art builds the Haudenosaunee pools and adds CREDITS.md rows for the two new History Notes sources (Eastern Band source too); Engine adds the SEX_OUTFIT_VARIANTS row 'haudenosaunee-trade-cloth' -> female 'haudenosaunee-trade-cloth-f' in src/gameplay/mission/player-look.ts. Do not map the new Native ids to STAND_IN_POOLS.
4. Open polish: civilian-boy and naval-watch use stand-in pools; M24 quay deck at the waterline; Yorktown bluff not re-shot; fascine texture near-black on Low; NPC boat state not in checkpoints; Trenton town stage not shot; no pause-menu row for the character pick; swap carts for pr_wagon_* in Kings Mountain and Cowpens; remaining art gaps (M20 gunsmoke bank, M24 transport ship, trees, grenadier wings, dragoon helmet, sailor jacket).
5. At a lull: full gate, announce a COMMIT POINT, log it in docs/STATUS.md, update docs/TASKS.md.
6. M18 laundress stays; character select is built. First deploy is the user's.


---
## PASTE THIS INTO THE NEW SESSION (Linux, NVIDIA GPU)
(The same text is in docs/NEW-SESSION-PROMPT.md.)

# New session prompt: American Revolution: Campaign (Linux, NVIDIA GPU)

You are the Lead Architect for "American Revolution: Campaign". Resume per docs/BRIEF.md section 11: read docs/HANDOFF.md, docs/STATUS.md, docs/TASKS.md, docs/workers/*, read-only git, then build and test. The LOCKED DECISIONS table in BRIEF is binding. Ask the user only through AskUserQuestion, recommended option first, for decisions that are genuinely theirs. AGENTS.md rules apply: no git writes, no vercel commands, no PR bots, free hosting only, no AI/Claude/Anthropic mentions anywhere a player or the bundle can see, native content from published sources only (ADR 0022), they/them for the user, keep their email private.

The user's goal for this machine: the best graphics, the best game design and the best mechanics possible. Use the real GPU to find the ceiling, then raise the game to it.

## Step 0: environment (Linux)
- Windows-only habits do not apply: use normal paths, run Vitest normally. Node and npm install first (`npm install`). Playwright browsers: `npx playwright install chromium`.
- Ports: preview 4280, dev 5173. Never use 4173. Kill orphan `vite preview` processes before starting one (the last session left several from workers).
- Headless rule: run headless, or a headed window parked off-screen. On this machine use real GPU flags for the probe: `--use-angle=vulkan --enable-features=Vulkan --enable-unsafe-webgpu --ignore-gpu-blocklist --enable-gpu-rasterization` (try `--use-gl=egl` or `--use-angle=gl` if Vulkan fails). Confirm the adapter with `navigator.gpu.requestAdapter()` and read `renderer.info`; record the GPU model.
- The last session ended with all workers killed mid-edit. Run `git status` and `git diff --stat`, then `npx tsc --noEmit`, `npm test`, `npm run build` (main chunk cap 29.27 kB), `node assets-src/pipelines/80_pack --verify` (check the exact path in docs). Fix what the stopped workers left broken: engine playthrough (player.ts, mission-host.ts), engine arms ids and tests, Level/UI title-scene ship, art Haudenosaunee pools (barely started).

## Step 1: graphics ceiling test (do this first, write results to docs/research/gpu-ceiling.md)
1. Build, then serve with `npm run preview`. Load M10 (`?mission=a4-midnight-ride&test=1&renderer=webgpu&preset=ultra&notice=0&audio=0&skipIntro=1`), M11, M12, the title scene and the densest stage (Delaware crossing, Yorktown or Saratoga) in turn.
2. For each preset (Low, Medium, High, Ultra) and each renderer (WebGPU, WebGL2): measure avg and 1% low frame time over 30 s of scripted movement, draw calls, triangles, GPU memory, load time, and VRAM-heavy items (shadow map size, texture tier, MSAA/TAA, SSAO, bloom, volumetrics, crowd count, vegetation density, view distance). Use the existing debug panels and perf hooks; add a small headless benchmark script if none exists.
3. Push beyond Ultra on purpose: try 2K texture tier everywhere (Blob/High tiers per ADR 0010), larger shadow cascades, longer view distance, more crowd and impostor-to-mesh range, higher vegetation density, SSR water, ray-marched volumetric fog and gunsmoke. Find what the GPU holds at 60 fps at 1080p and at 1440p. Take screenshots (headless) of each preset on the same camera for comparison and look at them yourself.
4. Report: the best settings the GPU sustains, what Ultra currently leaves unused, and the cost of each feature.

## Step 2: how this changes development (decide and record in an ADR)
- Perf baseline stays 30+ fps on Low on an Intel integrated GPU (WebGL2). Do not break it. Higher quality is added as tiers above Low, never by raising Low.
- Consider a new "Extreme" preset (WebGPU only, auto-selected only on strong GPUs) for whatever the measurements show is affordable. Keep the 600 MB asset budget; High/Extreme tiers on Blob with a Low fallback. If 2K textures push past the budget, cut content, never add a host.
- Every graphics feature needs a quality gate (preset flag), a fallback path and a debug toggle.
- Test on Low every time a shared system changes.

## Step 3: design and mechanics pass (the slice first)
The vertical slice is M10 Midnight Ride (`a4-midnight-ride`), M11 Lexington Green (`a4-lexington-green`), M12 North Bridge (`a4-north-bridge`). Play each on this GPU at Ultra and judge it as a player. Check and fix:
- Subtitles on screen for every spoken line; hails, choices and end cards work; checkpoints resume correctly.
- No grey capsules for people (the dressed crowd attaches lazily; confirm on real GPU it finishes in seconds; remaining stand-ins: civilian-boy, naval-watch; Native ids oneida-man, seneca-man, mohawk-man, oneida-woman, haudenosaunee-trade-cloth(-f) have no pools yet).
- HUD compass pips and goal line point at the active objective; boat at the E-34 water level in M10.
- Feel: horse riding, sabre, musket reload, strain/collapse, camera, footsteps, music at key moments, rain and lightning. Write a prioritized list of what feels weak and fix the top items.
- Mission design: pacing against the 8 to 15 minute budget, clear objective text, fail states that teach, choices that matter inside the mission but never change the next mission (ADR 0011).

## Step 4: run the workers (Sonnet 5.5 high, max 4 at once, no worktrees, spawn the next as each finishes)
Roster in `.claude/agents/`: gameplay-engine-lead, art-director, historian-mission-designer, level-ui-qa-engineer. Suggested queue:
1. Art: Haudenosaunee pools for M16 from docs/research/native-dress-oriskany.md (no paint, feathers, headdress, regalia; add CREDITS.md rows for the new sources; no stand-in mapping for these ids).
2. Engine: SEX_OUTFIT_VARIANTS row `'haudenosaunee-trade-cloth': { female: 'haudenosaunee-trade-cloth-f' }` in src/gameplay/mission/player-look.ts, FP arms ids, registries, then the graphics tiers from Step 2.
3. Level/UI: title-scene harbour ship, front-menu polish, pause-menu character row, e2e subset.
4. Historian: remaining mission scripts and History Notes polish (campaign is about 24 missions; check docs/missions/campaign-outline.md and TASKS for what is unfinished).
Open polish: M24 quay deck at the waterline, Yorktown bluff, fascine texture near-black on Low, NPC boat state not in checkpoints, Trenton town stage not shot, Kings Mountain and Cowpens carts to pr_wagon_*, M20 gunsmoke bank, M24 transport ship, trees, grenadier wings, dragoon helmet, sailor jacket.

## Process
- LEAN mode: fewer checks. Per landing: tsc, eslint on changed files, Vitest on touched tests. Full gate (full Vitest, build confirming 29.27 kB, pack verify, e2e subset) only at a commit point.
- Announce saves as `COMMIT POINT: <what>. Build: green/red. Suggested message: "..."`, log in docs/STATUS.md; write `BUILD BROKEN: <reason>` if the build breaks.
- After each finished task post the todo checklist, the agent queue with models, and phase completion. Overwrite docs/HANDOFF.md at every pause with the exact next step.
- First deploy is the user's job.
