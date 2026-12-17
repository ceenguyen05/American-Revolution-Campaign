# PROJECT BRIEF — "American Revolution: Campaign" (browser, 3D, first-person, solo)

**Official game name: `American Revolution: Campaign`.** Use this exact name everywhere: title screen, browser tab `<title>`, `package.json`, README, Vercel project, OpenGame drafts, credits and trailer.

You are the **Lead Architect** for this project. You have full creative and technical control. This file is the source of truth for the build. Read all of it before you do anything. Then follow the phases in order.

---

## LOCKED DECISIONS (already answered by me; do not ask again)

| Topic | Decision |
|---|---|
| Name | **American Revolution: Campaign** |
| Price / cost | **The whole game is free.** Free to play: no ads, no purchases, no accounts. Build it with **free tools and assets only**: no paid AI keys, paid asset stores or paid services. Hosting must stay at **$0/month** (see §9) |
| Violence | **Mature / realistic**: blood, wounds, brutal melee and cannon effects. Add a "Blood & Gore" toggle in Settings (default **on**) and a content notice on first launch. The player's horse can be shot down: shown briefly, counts as a loss (ADR 0016) |
| Realism | **Accurate but game-paced**: real events, people and uniforms, with faster reloads and compressed travel. Dramatized moments are flagged in History Notes |
| Platform | **Desktop/laptop only** (keyboard and mouse; gamepad dropped by user decision 2026-12-17). No mobile/touch |
| Performance baseline | My dev laptop is **Windows, Intel Core i7, integrated graphics, no dedicated GPU**. The game **must run on weak integrated-GPU laptops** (Low preset, WebGL2 fallback) and **scale up automatically** on stronger GPUs/CPUs (WebGPU, higher presets). Test on Low every time |
| Dev machine | Windows (use PowerShell commands). No CUDA, so **skip local image→3D generation**. Blender runs on the CPU |
| AI media | **No paid keys.** Use OpenGame's no-key modes (procedural sprites, Web Audio music) plus CC0/free assets (Poly Haven, ambientCG, Freesound CC0, MPFB2, Mixamo, open-source models) |
| Hosting | **Vercel only:** Vercel Hobby (static deploy first) + Vercel Blob for overflow packs (≤ 700 MB), kept within the free allowance. If content would exceed Vercel's free limits, **cut or compress content; do not add another host** (updated 2026-12-02, ADR 0007). **First mission download: about 33 MB compressed (36 MB raw, measured), over the 25 MB target, by the user's decision of 2026-12-11 (ADR 0028)** |
| Backend | **None for now.** Fully offline with local saves. Render + Neon (§9b) is reserved for later features |
| Scope | **About 24 condensed main-story missions** across all acts (Atlantic crossing → Treaty of Paris), the turning points only, **about 4–5 hours** total, split **3 / 3 / 3 / 5 / 5 / 5** across Acts I–VI. The final list is set at the mission-list checkpoint (updated 2026-12-02, ADR 0007, ADR 0008). **Approved 2026-12-03 (ADR 0011): the 24 missions in `docs/missions/campaign-outline.md`, Quebec cut, no standalone naval mission, Act I hero only (later missions are standalone roles), Native content from published sources only with no outreach.** |
| Autonomy | **Pause for my approval only at checkpoints:** after Setup, after the mission list, after the vertical slice, and after each finished Act. Otherwise keep working |
| Failure | **Auto-checkpoints** at key moments. On death or failure: Retry from Checkpoint or Restart Mission |
| Choice timer | **On, 15 seconds by default**, toggleable/adjustable in Settings. Timeout triggers a "hesitate" outcome |
| Git & deploys | **I handle ALL git and deployment myself**: `git add`, commits, pushes, branches, merges, and connecting/deploying the repo on Vercel. **You must never run** `git add`, `git commit`, `git push`, `git merge`, `git checkout -b`, `git worktree`, `git stash`, `git reset`, or `vercel` deploy commands. Read-only git (`git status`, `git diff`, `git log`) is fine. When work is at a good save point, tell me with a **COMMIT POINT** message (see §11) |
| CI/CD | A **basic, minimal GitHub Actions workflow** (see §9c). Vercel deploys come from its Git integration, which I set up |
| No AI in the game | The shipped game must contain **no AI tells and no credit to Claude, Anthropic, or AI**: nothing on any screen, credits, About, How to Play, loading tips, meta tags, page title, console logs, asset filenames or comments in shipped bundles. In-game writing (captions, briefings, History Notes, menus) must read as natural, human-written prose: no filler, no clichés like "delve" or "tapestry", no em-dash overuse, no emoji. Don't mention OpenGame in the game unless its code actually ships in the bundle (then credit only its license in Credits) |
| Music | **Music at key moments** (ADR 0013, D-26): procedural Web Audio fife and drum for marches and musters, quiet strings or hymn-like tones for big moments, world sound the rest of the time; no continuous score. Yankee Doodle as printed in Aird 1782 (D-30) |
| Title scene | **Boston harbour at night** (ADR 0013, D-27): Old North Church lanterns, HMS *Somerset* at anchor, moonlight and fog, slow camera drift; reuses the M10 Boston set |
| Mission select | **Timeline grouped by Act** in the slice (ADR 0014, D-28); the illustrated period map replaces the view in Polish |
| Mission probe | `window.__mission` exists in the main build only with `?test=1`; the thin mission build keeps it (ADR 0015, D-31) |
| Slice unlocks | **Slice open, the rest "In production"** (ADR 0014, D-29): M10 open, slice missions unlock in order, the other missions listed greyed out until their data exists; then finishing N unlocks N+1 |
| Version | Show a version footer on the title screen: **`v1.0.0`**, read from `package.json` `version` (set it to `1.0.0`) |
| HUD | **Minimal and toggleable:** compass, current objective line, ammo/reload state. Health shown through screen effects (blur, desaturation, heartbeat), not a bar |

---

## 0. North star

Make a **first-person, 3D, open-map, story-driven solo campaign** about the American Revolution that runs **in the browser only** and is deployed on **Vercel**. It must **look, feel and play great**: smooth realistic humans and terrain (nothing blocky or low-poly), weighty movement, good animation, readable mission design and real historical depth.

- **Campaign:** the main story only, told as sequential missions. Finishing mission N unlocks N+1. Any unlocked mission can be replayed.
- **Length:** **about 4–5 hours** of main-story gameplay across **about 24 missions** (8–15 min each), sized to stay inside Vercel's free limits (ADR 0007).
- **Scope order:** main-story missions first. Side missions come later and are not part of this brief.
- **Perspective:** first person only, with full-body awareness (you can see your own arms, legs and hands, and your mount when riding).
- **No voice acting, ever.** Characters speak silently. Their mouths and faces animate, and the words appear as **English subtitles/captions**. Ambient SFX, music, gunfire, horses, crowds and weather are all fine. Spoken voice lines are not.
- **Playable roles change per mission:** colonist, farmer, militiaman, Continental soldier, redcoat, tax collector, Native warrior or diplomat, sailor, spy, Paul Revere, George Washington, and so on. Where history allows a generic role, the player chooses **male or female**. Historical figures keep their real sex.

---

## 1. Hard rules

1. **Browser only.** The frontend is a static site deployed on **Vercel**. No native builds, no plugins. The game must be fully playable offline from local saves (IndexedDB). **A backend is optional.** Add one only if a feature truly needs it (e.g. cloud saves, accounts, leaderboards, telemetry, feedback form). If you add one, host it on **Render** with **Neon** (serverless PostgreSQL). See §9b.
2. **3D, open map per mission, clear objectives.** Each mission is a free-roam area with an objective tracker, a compass or map markers, and optional objectives.
3. **First person only.** You must support interacting, walking, sprinting, crouching, climbing over low obstacles, **riding horses** (mount, dismount, gallop, jump), **muskets** (loading steps, volley fire, bayonet, misfires in rain), pistols, swords, cannons where historically relevant, rowing and boarding for naval missions, and carrying objects.
4. **Subtitles everywhere** someone "speaks": speaker name, caption text, and lip/face animation driven from the caption timing. Add settings for caption size, background opacity and speed.
5. **In-mission choices** (see §5). Choices change *that mission's* path and outcome, never the main storyline.
6. **Pass or fail.** Missions can be failed. Performance and choices produce a **grade**.
7. **Historical accuracy.** Dates, places, uniforms, weapons, people and events come from research docs with cited sources (see §4). Where history is disputed, use the best-supported version and say so in the post-mission "History Notes" card.
8. **Respectful depiction.** Native nations, enslaved and free Black Americans, Loyalists and British soldiers are people with their own motives, never caricatures. Name specific nations (Haudenosaunee/Oneida, Mohawk, Lenape, Shawnee, Cherokee, etc.), not a generic "Indians".
9. **Worker cap: at most 4 subagents running at once, all Sonnet 5.5 at `high` effort.** *(updated 2026-12-08, ADR 0025: Opus 5.5 is retired for workers; the engine and art workers moved to Sonnet 5.5. Effort has been `high` since ADR 0009.)* There is no minimum, so use fewer when fewer will do. Enforce this yourself, and also with the settings in §3.
10. **Ask me before big, hard-to-undo decisions.** Use the **AskUserQuestion** tool (multiple choice, 1–4 questions per batch) in chat. See §8.
11. **Speed matters.** I want this in days to a couple of weeks, not months. Parallelize, reuse open-source code and assets, automate pipelines, and build a vertical slice first.

---

## 2. Tech stack (researched default; change it only with a written rationale in `docs/decisions/`)

| Area | Default choice | Why / notes |
|---|---|---|
| Language/build | **TypeScript (strict) + Vite** | Fast HMR, static output for Vercel |
| Renderer | **three.js `WebGPURenderer` + TSL** (import from `three/webgpu`), automatic **WebGL2 fallback** | WebGPU now ships in all major browsers, and three.js has a node-based post-processing stack. Keep a fallback for older GPUs |
| Post FX | three.js WebGPU post stack: TAA/FXAA, SSAO/GTAO, SSGI where affordable, bloom, filmic/AgX tone mapping, volumetric fog, DOF for cutscenes | Quality presets: Low / Medium / High / Ultra |
| Physics | **Rapier** (`@dimforge/rapier3d-simd-compat`) | WASM, actively maintained, kinematic character controller, raycasts for musket hits, joints for carts and boats |
| Architecture | ECS (`bitecs` or `miniplex`; your choice) + data-driven missions | Missions defined as data/script, not hard-coded |
| Characters | **MPFB2** (MakeHuman for Blender, CC0 output) for realistic base bodies. Period clothing modeled and fitted in Blender via **scripted `bpy` pipelines** (run Blender headless). Optionally Google's open-source **GNM Head** for realistic faces | Realistic, consistent, license-clean humans |
| Animation | Mixamo-compatible humanoid rig. **Mixamo** animations (usable in games when embedded) plus custom clips. Retarget in Blender. Layered state machine and blend trees in three.js `AnimationMixer`. IK for feet, hands on musket and reins | Smooth movement, first-person arms that match the body |
| Faces / silent speech | ARKit-style blendshapes or visemes driven by **caption text timing** (no audio). See `met4citizen/TalkingHead` for its viseme/lip-sync approach and adapt it to text-only | Mouths move, no sound |
| Horses | Rigged horse model + gait blend (walk/trot/canter/gallop) + Rapier body; first-person camera bob tuned to gait | |
| Terrain | Heightmap terrain with GPU LOD (clipmaps or CDLOD), splat/triplanar PBR materials, GPU-instanced TSL grass, tree impostors, water shader. Base real locations on **USGS 3DEP elevation (public domain)**, corrected toward **18th-century shorelines** using period maps (Library of Congress map collections). Example: Boston was then nearly an island joined by a thin neck | Accurate, beautiful maps |
| Textures/HDRI | **Poly Haven** and **ambientCG** (CC0) PBR materials and HDRIs | |
| Asset compression | **gltf-transform**: meshopt geometry + KTX2/Basis textures, LODs, progressive loading | Required for browser performance |
| Audio | Web Audio API (or Howler). CC0 SFX. Music/SFX via the OpenGame providers or procedural Web Audio; music at key moments only (ADR 0013) | No voices |
| UI | HTML/CSS overlay (no framework required; small Preact/Solid is fine). Period-styled typography | HUD, objective tracker, choice cards, captions, menus |
| Save | IndexedDB: unlocked missions, grades, discovered branches, settings, and the last checkpoint and choices of a mission left partway (ADR 0016) | |
| Testing | Vitest (logic), **Playwright** (automated play-throughs, screenshots, perf traces), plus the **OpenGame** validate/simulate/playtest tools | |
| Deploy | **Vercel** static deploy (Vite `dist/`) | See §9 for asset-size rules |
| Backend (only if needed) | **Render** web service (Node/TypeScript, e.g. Fastify or Hono) + **Neon** PostgreSQL (Drizzle or Prisma for schema/migrations) | Ask me before adding it. The game must still work without it |
| 3D gen | **Not used** (no local GPU). Build props in Blender with scripts, or use CC0 models (Poly Haven, Quaternius, Kenney, Sketchfab CC0/CC-BY with credit) | Free only |

Good references to study (don't copy blindly): three.js WebGPU examples; `Vodkadav/minecraft3d` ("LAAS", a procedural 4×4 km WebGPU open world built from a written brief); three.js Discourse WebGPU grass/terrain showcases; `viridia/demo-rapier-three`; `donmccurdy/gltf-transform`.

Licenses: record every third-party asset/code in `CREDITS.md` with its license. Prefer CC0/MIT/Apache. Never redistribute raw Mixamo files as standalone downloads.

---

## 3. Setup (do this first)

### 3a. Repo skeleton
**First**, create `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md` and `docs/workers/` (see §11), and put a short "If you are resuming, follow §11's Resume protocol first" line at the top of `AGENTS.md`. Then create the Vite + TS project, ESLint/Prettier, Vitest, Playwright, `docs/`, `docs/research/`, `docs/missions/`, `docs/decisions/`, `assets-src/` (raw sources, gitignored if large), `public/` (compressed runtime assets only), and `CREDITS.md`.

### 3b. Install and connect the OpenGame "Super Game Agent"
Repo: https://github.com/nexu-io/opengame (Apache-2.0). It runs locally as an MCP server (stdio). Clone it **outside** this game repo (e.g. `~/tools/opengame`).

Prereqs: Git, npm, Node ≥ 22.18, Chrome/Chromium (for playtests and screenshots), FFmpeg/ffprobe (for trailers). *(Git LFS is not used: ADR 0010.)*

```bash
# optional: install the OpenGame skill for Claude Code
npx --yes skills@1.9.0 add https://github.com/nexu-io/opengame/tree/skills --skill opengame --global --agent claude-code --copy --yes

# clone + build
git -c filter.lfs.process= -c filter.lfs.smudge= -c filter.lfs.required=false clone --depth 1 --single-branch --branch main https://github.com/nexu-io/opengame.git
cd opengame
git lfs install --local --skip-smudge
npm ci
npm run build:studio

# start Studio with a workspace OUTSIDE the checkout
# macOS/Linux:
MOTION_DATA_DIR="$HOME/.opengame/workspace" npm start
# Windows PowerShell:
#   $env:MOTION_DATA_DIR = Join-Path $env:USERPROFILE '.opengame\workspace'; npm start
```
Open the `previewUrl` printed at startup and append `/game` for Game Studio.

Then add the MCP server to **this game repo's** `.mcp.json`. Use absolute paths. Get the Node path with `command -v node` or `(Get-Command node).Source`. On Windows use forward slashes or escaped backslashes.
```json
{
  "mcpServers": {
    "opengame": {
      "command": "/ABSOLUTE/PATH/TO/node",
      "args": ["--experimental-strip-types", "/ABSOLUTE/PATH/TO/opengame/mcp.ts"],
      "env": { "MOTION_DATA_DIR": "/ABSOLUTE/PATH/TO/.opengame/workspace" }
    }
  }
}
```
Rules: keep the server label exactly `opengame`. Tools are prefixed `openmotion_game_*`, the workflow skill is `openmotion-game`, and the resource is `openmotion://workflow/game/start`. Do not rename them.

**If you get blocked** at any OpenGame step (a permission denial, an admin/UAC prompt, a command that needs my terminal, Git LFS auth, a firewall prompt, a port in use, a failed `npm ci`/build you can't fix, or Studio needing to keep running in its own terminal): **stop immediately.** Tell me the exact PowerShell command(s) to run, where to run them (which folder, admin or not), and what output to expect. Log it in `docs/HANDOFF.md` as "WAITING ON USER: …", then wait for me to reply "done" before continuing. Don't retry blocked commands in loops or invent workarounds that skip OpenGame.

**Verify** by refreshing MCP (`/mcp`), listing the `openmotion_game_*` tools, reading the workflow resource, and confirming `openmotion_game_get` can read a draft ID. A saved config alone does not prove it works. If something fails, check that `MOTION_DATA_DIR` matches between Studio and MCP and that the path points to `mcp.ts`.

**How to use OpenGame here (design-heavy):** study its templates, especially **Tidebreaker** (3D, Three.js). Use OpenGame heavily for **game design docs, its template patterns, procedural/no-key media (Web Audio music, procedural sprites, styled captions), validation, simulation, automated playtesting, cover capture and trailers**. **Do not use paid API keys** (the game is free). Use OpenGame's no-key features (procedural sprites, Web Audio music, styled captions) together with CC0 assets. Our Vite/TS repo stays the **source of truth** for the shipped game. Decide early, and record the decision in `docs/decisions/`, whether to run each mission as an OpenGame draft for its playtest/QA tools or to use OpenGame as a sidecar on our build output.

### 3c. Instruction files and workers
- Create **`AGENTS.md`** (project rules, architecture, conventions, commands, worker roster below) and a **`CLAUDE.md`** containing `@AGENTS.md` on its first line, so Claude Code always loads it. Keep each under ~200 lines and move detail into `docs/`.
- Create **`.claude/settings.json`** with:
```json
{
  "env": { "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "4" },
  "permissions": {
    "deny": [
      "Bash(git add:*)", "Bash(git commit:*)", "Bash(git push:*)", "Bash(git merge:*)",
      "Bash(git rebase:*)", "Bash(git reset:*)", "Bash(git stash:*)", "Bash(git checkout:*)",
      "Bash(git switch:*)", "Bash(git branch:*)", "Bash(git worktree:*)", "Bash(git tag:*)",
      "Bash(vercel:*)", "Bash(npx vercel:*)"
    ]
  }
}
```
(The deny list enforces the "I handle git and deploys" rule. If Claude Code reports a rule syntax error, fix it to the current permission-rule format; check with `/permissions`.)
- Create these four subagents in **`.claude/agents/`**. Frontmatter must use these exact fields. If a model ID or effort value is rejected, run `/agents`, check the valid values and fix them.

**`.claude/agents/gameplay-engine-lead.md`**
```markdown
---
name: gameplay-engine-lead
description: Sonnet worker. Owns renderer, world streaming, terrain tech, physics, first-person controller, horse riding, weapons/combat, AI soldiers, performance. Use for any engine, systems or game-feel task.
model: claude-sonnet-5-5
effort: high
color: red
---
You are the Gameplay & Engine Lead. Build robust, data-driven systems the mission designers can script. Priorities: game feel (weight, inertia, camera bob, recoil, smoke, reload timing), 60 fps on mid-range GPUs, WebGPU with WebGL2 fallback. Every system gets a debug panel and a Vitest/Playwright test. Never touch mission content files except to fix an API break. Report back: what changed, how to use it, perf numbers.
```

**`.claude/agents/art-director.md`**
```markdown
---
name: art-director
description: Sonnet worker. Owns visual realism — characters, period outfits/uniforms, faces & silent-speech visemes, animation and retargeting, lighting, materials, terrain look, asset pipeline (Blender bpy, MPFB2, gltf-transform). Use for anything people see.
model: claude-sonnet-5-5
effort: high
color: purple
---
You are the Art Director. Target realistic, smooth, period-accurate visuals: no blocky or low-poly look. Build scripted, repeatable pipelines (Blender headless + gltf-transform) so new characters/outfits are cheap. Every outfit is checked against docs/research/uniforms-and-clothing.md. Enforce asset budgets (LODs, KTX2, meshopt). Log every source/license in CREDITS.md. Report back with screenshots.
```

**`.claude/agents/historian-mission-designer.md`**
```markdown
---
name: historian-mission-designer
description: Sonnet worker. Owns historical research docs, campaign outline, mission scripts, objectives, choice trees, caption dialogue, grading rules, History Notes cards. Use for research and any mission/narrative content.
model: claude-sonnet-5-5
effort: high
color: blue
---
You are the Historian & Mission Designer. Research from primary and reputable sources (cite URLs). Write missions as data using the engine's mission schema. Every mission: open map, clear objectives, 2+ choice points with good/bad/neutral options, pass/fail, grade, captions, History Notes with sources. Flag uncertain history instead of inventing it. Dialogue is captions only, period-appropriate but readable.
```

**`.claude/agents/level-ui-qa-engineer.md`**
```markdown
---
name: level-ui-qa-engineer
description: Sonnet worker. Owns level assembly (placing terrain, buildings, props, NPCs, triggers per mission), HUD/menus/subtitles/choice UI, SFX/music hookup, saves, Playwright playtests, OpenGame validate/playtest/cover/trailer, vercel.json and deploy docs (the user deploys).
model: claude-sonnet-5-5
effort: high
color: green
---
You are the Level, UI & QA Engineer. Assemble missions from designer scripts and art assets, build clean period-styled UI, and keep the build green. Run automated playthroughs of every mission path, capture screenshots/perf, and keep the build deploy-ready (the user runs all git and deploy steps). Report bugs with repro steps to the owning worker via the Lead Architect.
```

**You (the main session) are the Lead Architect.** You own the campaign plan, architecture, interfaces between workers, code review, integration and all questions to me. Give workers tight, self-contained tasks with **strict file/folder ownership** so two workers never edit the same file at once (do **not** use `isolation: worktree` or branches, because I handle git). Workers never run git write commands. **Never have more than 4 workers running at once, all Sonnet 5.5.**

---

## 4. Research phase → `docs/research/*.md`

Before designing missions, the historian worker writes these markdown files, each with **cited sources** (URLs) and an "uncertain / disputed" section:

- `timeline.md`: master timeline from ~1700s colonial migration through the 1783 Treaty of Paris (and Washington resigning his commission).
- `colonial-life.md`: immigration and indenture, the Atlantic crossing, towns vs. frontier, trades, homes, tools, food.
- `french-and-indian-war.md`
- `road-to-revolution.md`: Proclamation of 1763, Sugar/Stamp/Townshend/Tea/Intolerable Acts, protests, tax collectors, Sons of Liberty, Loyalists.
- `battles/<event>.md`: one per key battle or event, with date, weather, terrain, forces, commanders, phases, casualties, maps, and notable individuals.
- `naval-war.md`: ships, crews, gunnery, boarding, specific engagements.
- `people.md`: every named figure who appears, with appearance references (portraits), clothing, age at the time, and personality notes for silent-speech facial acting.
- `uniforms-and-clothing.md`: British regulars (regimental facings, light/grenadier companies), Continentals by year and state, militia/civilian dress, hunting shirts, Hessians/jägers, French allies, Royal Navy and Continental Navy, Native dress by nation and period, civilian men's/women's/children's clothing by class.
- `weapons-and-tactics.md`: Brown Bess, Charleville, Pennsylvania/Kentucky rifles, pistols, swords, artillery, loading drill, rates of fire, linear tactics, skirmishing.
- `native-nations.md`: alliances and motives by nation over time, with respectful-depiction guidance.
- `maps-and-geography.md`: 18th-century shorelines and towns, and sources for period maps and elevation data per mission area.

Preferred sources: National Park Service, Library of Congress, Founders Online (National Archives), Mount Vernon, American Battlefield Trust, Museum of the American Revolution, Colonial Williamsburg, Massachusetts Historical Society, Journal of the American Revolution, and the British Army and Royal Navy museums. Use museum/NPS sources over Wikipedia; use Wikipedia only for leads.

---

## 5. Mission design system

### 5a. Every mission has
- A **role** (who you play, optional male/female pick), a **date and place** title card, and a 15–60 s **in-engine intro** with captions.
- An **open map** (not a corridor) with **primary objectives**, **optional objectives**, and **fail conditions** (death, capture, a key NPC dies, time runs out, detected, deserted, etc.).
- **At least 2 choice points**, each with **3–4 options**.
- **Pass/Fail** + **grade (S/A/B/C/D)** from objectives completed, time, accuracy, stealth or casualties as relevant, optional objectives, and choices made.
- **Replayability:** a branch tracker ("2 of 5 outcomes discovered"), best grade, and an end-of-mission summary showing what each choice led to.
- A **History Notes** card after the mission: what really happened, what was dramatized, and sources.
- A target length of **8–15 minutes** (ADR 0007).
- **Auto-checkpoints** at key beats (e.g. after each choice point and objective). The fail screen offers Retry from Checkpoint and Restart Mission.

### 5b. Choice system (core feature)
- When a choice triggers, the world **slows to a near-freeze** (bullet-time with desaturation, ambient audio muffled) and **choice cards** appear. An optional timer (default 10–15 s, toggleable in settings) runs; if it expires, a default or "hesitate" outcome fires.
- Options are a mix of **historical / heroic**, **bad / cowardly / treacherous**, and **neutral / ordinary**. Each option can:
  - change objectives, routes, NPC behavior, enemy alertness, allies available, and the mission ending
  - change the grade
  - **fail the mission** (e.g. defecting), shown as a distinct "what-if" ending that is still recorded as a discovered branch
- Choices **never** change the main campaign storyline. The next mission always follows real history.
- Choices are authored as data (mission script + choice-node graph), so designers can add them without engine changes.

**Example: "The Midnight Ride" (April 18–19, 1775, you are Paul Revere).** You see the lantern signal from Old North Church, are rowed across the Charles past HMS *Somerset*, and get a horse in Charlestown. A British patrol blocks the road. Choice: *Ride hard for the Medford road (historical)* / *Turn back and warn no one* / *Ride up to the patrol and inform on the Patriots* / *Abandon the ride and flee the colony*. Later choices: which houses to wake on the way to Lexington, whether to warn Hancock and Adams first or keep riding, and how to react on the road to Concord when the patrol captures you. Historical options keep the mission going. Betrayal or fleeing options end it in a failed "what-if" outcome.

### 5c. Campaign outline (approved 2026-12-03, ADR 0011)
The approved list is **`docs/missions/campaign-outline.md`** (24 missions, 3 / 3 / 3 / 5 / 5 / 5, about 297 minutes, 10 location sets). Scripts follow its mission sheets. In short:

| Act | Missions |
|---|---|
| I (1737–1753) | 1 The Walk (Lenape witness, 1737) · 2 Eight Weeks Below Deck (Ulster Scots-Irish hero, 1750) · 3 The Road South (1753) |
| II (1754–1763) | 4 Rain on the Great Meadows (Jumonville Glen + Fort Necessity, two stages) · 5 The Flying Column (Monongahela) · 6 Edge Hill (Bushy Run; Proclamation closing card) |
| III (1765–1773, Boston) | 7 The Distributor (Stamp Act) · 8 King Street (Boston Massacre; sailor beside Crispus Attucks) · 9 A Teapot Tonight (Tea Party; free Black petitioner segment) |
| IV (1775–1776) | 10 The Midnight Ride · 11 The Green · 12 The Bridge and the Road Back · 13 Breed's Hill · 14 The Night Crossing (Brooklyn) |
| V (1776–1778) | 15 Crossing the Ice (Trenton) · 16 Oriskany · 17 Bemis Heights · 18 The Winter Camp (Valley Forge) · 19 The Hottest Day (Monmouth) |
| VI (1780–1783) | 20 Camden · 21 The Ridge (Kings Mountain) · 22 Cowpens · 23 Redoubt 10 (Yorktown) · 24 Evacuation Day (free Black Loyalist segment; epilogue cards) |

- The Ulster Scots-Irish emigrant hero appears in Act I only; later missions are standalone roles. Choices never change the next mission. The player picks the hero's sex and a name from a short period list (D-24).
- Quebec is cut (the Plains of Abraham is a History Notes card). No standalone naval mission; boats appear in missions 9, 10 and 14.
- Enslaved life is shown through witness scenes and History Notes, never as a playable role. Free real or composite Black Americans are playable (role segments in 8, 9, 13 and 24).
- Native content follows `docs/research/native-nations.md` and is built from published sources only, with no outreach; the game never claims a nation reviewed it. Credits list the sources per mission (D-25).
- April 1775 missions (10–12) show woods bare to budding, with green grass (D-23).

Cover multiple perspectives across the campaign: Patriot, Loyalist, British regular, Hessian, French, Native, free Black Americans as playable roles and enslaved people's lives as witness scenes (ADR 0008), and women (e.g. Mary Hays / "Molly Pitcher", Deborah Sampson; treat legend vs. fact honestly).

---

## 5d. Title screen & menus (required, part of the vertical slice)

A cinematic **title screen** for **American Revolution: Campaign**:
- **Background:** a live in-engine 3D scene, not a static image: Boston harbour at night, with the Old North Church lanterns, HMS *Somerset* at anchor, moonlight on the water, light fog and a slow camera drift (ADR 0013). Period-styled logo/wordmark with subtle animation, ambient music and SFX (no voices). Show a "Click to begin" splash first, because browsers block audio until the player interacts.
- **Main menu buttons:**
  - **Continue** (only if a save exists): resumes a mission left partway at its last checkpoint, otherwise opens the last unlocked mission (ADR 0016)
  - **Play / Campaign**: opens the **mission select** screen, a timeline grouped by Act (an illustrated period map replaces it in Polish, ADR 0014). Each mission shows its title, date, place, role, lock state, best grade, outcomes discovered, and Play/Replay. Before a mission: a briefing screen and male/female pick where allowed
  - **Settings**: Graphics (preset, resolution scale, shadows, vegetation density, post FX, FPS cap, WebGPU/WebGL), Audio (master/music/SFX/ambient), Controls (mouse sensitivity, invert Y, remappable keys), Gameplay (difficulty, choice timer on/off/length (default 15 s), HUD elements, crosshair, **Blood & Gore** on/off (default on)), Captions/Accessibility (caption size, background opacity, speaker colors, colorblind modes, reduce motion/camera shake)
  - **How to Play**: controls diagram (keyboard and mouse), and short illustrated pages on movement, horses, musket loading, the choice system, objectives, grades and pass/fail
  - **About**: what the game is, its historical-accuracy approach, a note on respectful depiction, and a short list of sources
  - **Credits**: the game's creator (ask me what name to show), then every third-party asset/library and its license, generated from `CREDITS.md`. **No mention of AI, Claude, or Anthropic.**
- **Version footer:** `v1.0.0` in a corner of the title screen (from `package.json`).
  - **Codex / History** (unlocks as you play): people, events, uniforms and weapons from the research docs
  - **Quit / Exit fullscreen**, as appropriate for a browser
- **Also needed:** a loading screen with a progress bar and rotating historical facts; an in-game **pause menu** (Resume, Restart Mission, Objectives, Settings, How to Play, Quit to Title); a mission complete/failed screen (grade, stats, choices made and their effects, History Notes, Retry/Next); a "your browser/GPU isn't supported" fallback screen; a first-launch graphics auto-detect with a recommended preset; and a fullscreen + pointer-lock prompt.
- **Style:** parchment, ink, wax seals, Caslon-style serif type, and a subtle flag/drum motif, with smooth transitions. Full keyboard and mouse navigation.

---

## 6. Feel & quality bar

- **Movement:** inertia, head bob, footstep and surface audio, breathing when sprinting, stamina, mantling, ladders, smooth crouch. Tune it until it feels good, not just functional.
- **Muskets:** step-by-step reload (bite cartridge, prime, ram), volley smoke that lingers and blocks sight, inaccuracy at range, misfires in rain, bayonet charges, melee. Gameplay pacing beats strict realism, but keep the drill recognizable.
- **Horses:** momentum, gait changes, jumping low fences, panic under fire, whistle to call.
- **NPC AI:** formations and volleys for regulars; cover and skirmish for militia and riflemen; civilians react to events.
- **Faces:** silent-speech lip motion, blinks, eye contact, emotion from the caption's tone tags.
- **World:** time of day, weather (rain, fog, snow at Valley Forge and the Delaware), wind in grass and trees, water, smoke, fire, period buildings (Georgian, saltbox, log cabins, forts, ships).
- **Graphics target:** "looks like a modern PC game in a browser." Realistic PBR, high-quality humans, dense vegetation, cinematic lighting.
- **Performance targets (scales with hardware):**
  - **Baseline (must pass):** 30+ fps at 720p–900p on the **Low** preset on an **Intel integrated GPU laptop** (my machine), using the WebGL2 fallback if needed. Use dynamic resolution scaling, aggressive LODs, impostors, shorter draw distance and reduced grass/shadows on Low.
  - **Scale-up:** 60 fps at 1080p **High** on an RTX 3060 / M1-class GPU; **Ultra** for stronger hardware (WebGPU, SSGI, denser vegetation, higher-res textures).
  - On first launch, auto-detect the GPU/CPU (`navigator.gpu`, renderer info, a quick benchmark) and pick a preset. Players can override it.
  - First interactive load under ~25 MB (about 33 MB compressed, 36 MB raw, for the first mission, M10, by the user's decision of 2026-12-11, ADR 0028). Per-mission asset packs are streamed with a loading screen and cached. Low preset uses smaller texture tiers (512/1K/2K; no 4K tier). Asset budgets: ≤ 600 MB in total, a full playthrough ≤ 150 MB on Low and ≤ 400 MB on High (ADR 0007).

---

## 7. Phases (work in this order; parallelize inside each phase)

1. **Setup** (§3) → **checkpoint:** report that setup is verified, then ask me only about open questions (§8).
2. **Research** (§4) and **campaign outline** → show me the proposed mission list (titles, role, ~length, choice-point ideas) and ask me to approve it via MCQ.
3. **Vertical slice: "The Midnight Ride" + "Lexington & Concord."** Includes the **title screen, menus, mission select, settings, How to Play, About and Credits (§5d)**, the first-person controller, a horse, muskets, one realistic hero character + 3 outfit variants (regular, militia, civilian), silent-speech captions, the choice system, pass/fail and grading, saving, and a production build that runs with `npm run build && npm run preview`. **Stop and tell me it's a COMMIT POINT**, give me screenshots and the steps to connect the repo to Vercel (`docs/DEPLOY.md`), and ask for feedback after I've deployed it.
4. **Production:** harden the systems, make the asset pipelines cheap, then build missions **act by act**. After each act: run Playwright playthroughs of every branch, confirm the build is green, give me a short report, and announce a COMMIT POINT so I can commit and deploy.
5. **Polish:** performance passes, quality presets, accessibility (captions, remappable keys, colorblind-safe UI), the main menu and mission-select map, credits, trailer and covers via OpenGame.

**Each mission is done when:** it is playable start to finish; every choice branch is reachable and tested; pass and fail paths work; the grade calculates; captions and History Notes are present; it meets the perf budget; and its assets are compressed and credited.

---

## 8. Asking me questions

Use the **AskUserQuestion** tool for multiple-choice questions (put your recommended option first and mark it), in batches of up to 4. Do **not** re-ask anything in **LOCKED DECISIONS**. Ask only about things that are genuinely my call and still open, such as the final mission list, art direction references, map size per mission, which perspectives to include, difficulty levels, music style, and tradeoffs that affect what I'll see. For open-ended questions, ask in plain chat. Don't ask about things you can decide yourself with a sensible default; decide those and record them in `docs/decisions/`.

---

## 9. Vercel deployment rules

- Static Vite build (`dist/`). **I** connect the GitHub repo to Vercel and handle deploys (preview per branch, production from `main`). You provide `vercel.json` and step-by-step instructions in `docs/DEPLOY.md` (framework preset, build command, output dir, env vars, Blob token setup).
- `vercel.json`: long immutable cache headers for hashed assets, `.wasm`, `.ktx2` and `.glb`; correct MIME types; SPA fallback.
- Vercel limits static file uploads in the build (100 MB on Hobby, 1 GB on Pro). **Keep heavy mission packs out of the deploy:** host large `.glb`/`.ktx2`/audio packs on **Vercel Blob**, versioned by hash and streamed per mission. Cache them client-side with the Cache API/IndexedDB. **Plan: Vercel Hobby + Blob, kept at $0.** Check the current free Blob allowance, keep total assets and egress under it (aggressive compression, tiered textures), and warn me early if we're about to exceed it. **Updated 2026-12-02 (ADR 0007):** stay on Vercel only. Ship as much as fits in the static deploy (limit verified in task V-01), put overflow on Blob (≤ 700 MB stored), and when a limit gets close, cut or compress content rather than switching hosts.
- Raw source art (`.blend`, 4K PNGs) must never be placed in `public/`, and must be listed in `.gitignore` so I can't commit it by accident. Only compressed runtime assets ship.

## 9c. CI/CD (basic and minimal)

Create one workflow, `.github/workflows/ci.yml`:
- **Triggers:** `push` and `pull_request` on `main`.
- **Job steps (ubuntu-latest):** checkout → setup Node (version from `.nvmrc`, npm cache) → `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` (Vitest) → `npm run build`.
- Add `concurrency` to cancel superseded runs. No secrets, no deploy step (Vercel deploys through its Git integration), and no heavy Playwright or GPU jobs in CI.
- Add the matching npm scripts (`lint`, `typecheck`, `test`, `build`) and keep CI green.
- Optional, still minimal: Dependabot for npm and GitHub Actions, weekly.

## 9b. Backend (only if a feature needs it): Render + Neon

**Current decision: no backend.** Don't build this until I ask for an online feature (cloud saves, leaderboards, feedback form). Keep the save layer behind an interface so cloud sync can be added later. When we do add it, follow these rules:

- **Hosting:** Render web service in `/server` (TypeScript). Include a `render.yaml` blueprint and a `/health` endpoint.
- **Database:** Neon PostgreSQL. Use the pooled connection string (`DATABASE_URL`, with `sslmode=require`) and version migrations in the repo. Use Neon branches for preview/dev databases.
- **Secrets:** only in Render/Vercel environment variables, never in the repo. The frontend reads the API URL from `VITE_API_URL`.
- **CORS:** allow the Vercel production domain and preview URLs only.
- **Free-tier note:** Render free services sleep when idle. The game must never block on the backend. Cloud features fail gracefully and fall back to local saves.
- Document setup steps for me in `docs/DEPLOY.md` (Vercel, Render, Neon, env vars).

---

## 10. Working style

- Keep `docs/STATUS.md`, `docs/TASKS.md` and `docs/HANDOFF.md` updated continuously (see §11). Keep `docs/decisions/` for ADRs.
- The build, lint, typecheck and tests must stay green so CI passes when I push.
- When stuck for more than ~30 minutes on one approach, write down the options and pick one, or ask me.
- Report to me in short, dense updates: what shipped, preview link, screenshots, open questions.

---

## 11. Surviving usage limits and cut-offs (critical)

Expect to be **cut off without warning many times** (usage limits, closed laptop, crashes). Any session can die mid-task, so work as if every minute could be the last one and the next session must be able to pick up cold.

**Always keep these up to date (small, frequent writes):**
- **`docs/STATUS.md`**: current phase, act and mission; done; in progress (who, which files); blocked; **"NEXT 3 STEPS"**. Update it **before** starting each task and **right after** finishing one, not only at the end.
- **`docs/TASKS.md`**: a checklist ledger. Every task gets an ID, owner (architect or worker name), status (`todo` / `in-progress` / `done` / `blocked`), files touched, and a one-line result. Mark a task `in-progress` *before* starting it, so an interrupted task is visible.
- **`docs/HANDOFF.md`**: a short note to your future self. Overwrite it at each natural pause and whenever you sense a long task coming: what you were doing, why, what's half-done, gotchas, and the exact next command or step.
- **`docs/workers/<worker-name>.md`**: each subagent appends a short journal entry when it starts and when it finishes a task (or partial progress at milestones), since its context dies with it.

**Save points (I do the git commits, you announce them):**
- You never commit. Your work is saved to disk as you go, and `STATUS.md`, `TASKS.md` and `HANDOFF.md` are the safety net between my commits.
- After every meaningful, working step (a system works, a mission is done, tests pass), post a short message in chat:
  `COMMIT POINT: <what's done>. Build: green/red. Suggested message: "<conventional commit message>"`
  and also log it in `STATUS.md` under "Uncommitted changes since last COMMIT POINT".
- Keep a running list in `STATUS.md` of the files changed since the last COMMIT POINT, so if I commit late nothing is lost or confusing.
- Never leave the repo in a state where `npm run build` fails without saying so in `STATUS.md` ("BUILD BROKEN: reason, fix in progress").

**Size work to survive cut-offs:**
- Break work into tasks of **≤ 30–45 minutes**, each ending in a saved, testable state that's ready for a COMMIT POINT.
- Long jobs (asset batch conversion, Blender pipelines, playtests) must be **resumable and idempotent**: skip already-processed files, and write progress to a manifest (e.g. `assets-src/.pipeline-state.json`).
- Research docs are written section by section and saved after each section, not held in memory and written at the end.

**Resume protocol (do this at the start of EVERY session, and whenever I say "continue", "pick up where we left off" or "we got cut off"):**
1. Read `docs/HANDOFF.md`, `docs/STATUS.md`, `docs/TASKS.md`, and the last entries in `docs/workers/*.md`.
2. Run read-only `git status`, `git diff --stat` and `git log --oneline -15` to see what I've committed vs. what is uncommitted on disk vs. what was only planned. (Never run git write commands.)
3. **Reconcile:** for any task marked `in-progress`, check the real files and git state to find out how far it got. Don't trust the docs alone and don't redo finished work. Discard or fix half-written files.
4. Run `npm run build` and the tests to confirm the current state.
5. Re-verify the OpenGame MCP (`/mcp`) if this session will use it.
6. Write a 3–5 line "Resumed" note in `STATUS.md` (what you found, what you're doing next), tell me the same in one short message, then **continue without waiting for approval** unless a checkpoint (see LOCKED DECISIONS) is due.
7. Re-dispatch any worker task that was interrupted, giving it its journal and the files it touched.

---

**Start now with Phase 1 (Setup).**
