# WORKFLOW: two machines, one repo

Written 2026-12-15. This file is binding for both machines and for every session on them. It sits under `docs/BRIEF.md` (LOCKED DECISIONS win) and `AGENTS.md` (the rules win on git, free-only and no-AI-tells).

## 1. Goals this workflow serves
1. **Great graphics:** crisp textures, clean models, good lighting, tested at the High and Ultra presets.
2. **High fps:** 30+ fps on the Low preset on an Intel integrated-GPU laptop (WebGL2). Better quality is added as tiers above Low.
3. **A finished 24-mission campaign** inside the Vercel budget (ADR 0007, ADR 0010).
4. **No merge pain.** The two machines never edit the same file.

## 2. The two machines

| | **Laptop** (Windows 11, x64) | **Jetson** (Ubuntu arm64, NVIDIA) |
|---|---|---|
| Role | **Primary.** Source of truth, the player's-eye view, all art work | **Second desk and test rig.** Headless sweeps, soak tests, text-heavy work |
| Why | Official Blender builds (4.5 and 5.3 are installed), hardware that matches the Low target, WebGL2 and WebGPU in a real browser | An always-on box with a real NVIDIA GPU for long headless jobs. No official Blender build, and WebGPU in Chrome is software only there, so it never judges "how it looks" |
| Lead session | Lead Architect for the whole project | Jetson Lead: runs only the Jetson's lane (section 4) |
| Workers | `gameplay-engine-lead`, `art-director`, `level-ui-qa-engineer` | `historian-mission-designer` or `level-ui-qa-engineer` (audio), one at a time |
| Git | The user commits and pushes here first | The user pulls here and commits its small reports back |
| Blender and the art pipeline | **Yes, all of it** | **No.** Never installs or runs Blender |

**Worker cap (ADR 0025, amended by this workflow):** at most **4 workers running at once across both machines**, all Sonnet 5.5 at `high`. Default: laptop up to 3, Jetson 1. This keeps the account's usage limit from killing workers mid-task.

## 3. What goes through git and what does not

| Goes through git (small, text, shipped) | Never goes through git (large, derived, raw) |
|---|---|
| `src/`, `tests/`, `tools/`, `docs/`, configs | `assets-src/**` except `README.md` and `pipelines/` (ADR 0010) |
| `public/packs/` (Low packs and manifests) | `assets-src/blob-packs/` (High texture tiers; Vercel Blob) |
| `AGENTS.md`, `CLAUDE.md`, `.claude/agents/`, `docs/workers/`, `docs/prompts/`, `docs/jetson/`, `docs/requests/` | `.blend`, 4K or raw PNG, EXR, FBX, WAV, model weights, zips |
| Reports and numbers (`docs/qa/`, `docs/jetson/reports/`) | Screenshots over about 1 MB, videos, logs, browser traces |

If the Jetson needs art files that git does not carry (for example the High-tier blob packs to test High on a real GPU), the laptop sends them with `tools/sync/jetson-send.ps1` (scp over the LAN). Results that are not text come back with `tools/sync/jetson-fetch.ps1`. Both only touch the paths the script allows.

## 4. File ownership (one owner per file at a time)

| Area | Owner |
|---|---|
| `src/core`, `src/render`, `src/physics`, `src/gameplay`, `src/level`, `src/ui`, `src/app`, `src/missions/data/index.ts` (what is released), `public/`, `assets-src/pipelines`, `CREDITS.md` asset rows, `vercel.json`, `package.json`, `package-lock.json`, `tests/unit`, `tests/e2e` (except `tests/e2e/jetson/`), `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md`, `docs/decisions/`, `docs/workers/` | **Laptop** |
| `src/audio` (sound design) | **Jetson** |
| `src/missions/data/*` (everything except `index.ts`), `docs/research/`, `docs/missions/` | **Jetson** (historian lane) |
| `tests/e2e/jetson/`, `playwright.jetson.config.ts` (local), `docs/jetson/`, `docs/qa/jetson-*` | **Jetson** |
| `docs/requests/to-laptop.md` | written only by the Jetson |
| `docs/requests/to-jetson.md` | written only by the laptop |

If a session needs a change in the other machine's area, it does **not** edit the file. It appends a request to the right file in `docs/requests/` (date, what, why, files, how to verify). The owner picks it up at its next resume.

Per-machine status files (this removes the usual conflicts on `STATUS.md`, `TASKS.md` and `HANDOFF.md`):
- Laptop: `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md`, `docs/workers/<name>.md`. Task ids as before (E-, ART-, L-, UI-, BT-).
- Jetson: `docs/jetson/STATUS.md`, `docs/jetson/TASKS.md` (ids `J-nn`), `docs/jetson/HANDOFF.md`, `docs/jetson/workers/<name>.md`. Bugs found on the Jetson go in `docs/jetson/TASKS.md` as `JBT-nn`; the laptop Lead copies the ones it owns into `docs/TASKS.md`.

## 5. The loop

1. **Start (either machine):** the user pulls, then opens a session with that machine's prompt (`docs/prompts/laptop-session.md` or `docs/prompts/jetson-session.md`). The session follows the resume protocol: read `AGENTS.md`, this file, its handoff, its status and tasks, `docs/requests/to-<this machine>.md`, read-only git, then build and test.
2. **Work:** workers stay inside their lane. The Lead reviews every landing.
3. **Save point:** the session announces `COMMIT POINT: <what>. Build: green/red. Suggested message: "<conventional commit>"` and logs it in its own status file.
4. **The user commits and pushes** (sessions never run git writes). On the other machine the user pulls before the next session.
5. **Pause:** the session overwrites its handoff file with the exact next step.

Rhythm: the laptop commits after each family of art or each engine task; the Jetson commits its reports and lane work at the end of each long run. Always **pull before starting and push before stopping**, so the machines never drift apart by more than one session.

## 6. Performance rules
- **The laptop decides what Low costs.** Any shared render system change is measured on the laptop on Low before it counts. Record the GPU model in `docs/qa/perf-baseline-low.md`.
- **Jetson numbers are labelled** with the power mode (`sudo nvpmodel -q`), the clock state (`sudo jetson_clocks --show`), the browser and WebGL2 or WebGPU. They are good for relative checks (did this change cost frames) and for soak (heat, memory growth), never for "Low passes".
- A change that takes Low under 30 fps on the baseline is rolled back.
- Hard mesh and texture memory caps per preset are checked by `80_pack --verify`. A pack over budget fails the build; cut content, never add a host.

## 7. The art pass (laptop only)
Decisions already made by the user; do not re-ask.
- Tiers by preset: **Low 512, Medium 1K, High and Ultra 2K.** No 4K shipped.
- Spend where the player looks: first-person arms, weapons, faces, hands and uniforms get the full tier; terrain, far props and background buildings stop at 1K.
- Order of families: first-person arms and weapons, hero and pool characters with outfits and garments, the horse, M10 to M12 props and environments, ships, remaining environments. Progress is written to `assets-src/.pipeline-state.json` after each family (idempotent, resumable).
- Blender steps in this order: fix topology, UVs and texel density; re-bake normals and AO; regenerate LODs and impostors; subdivide and sculpt hero meshes last (LOD0, High and Ultra only).
- Before any asset change: take a baseline screenshot set and the Low fps baseline; check anisotropic filtering, mipmap bias, TAA blur, render scale and sharpening.
- Re-export through the pipeline stages, never by hand.

## 8. The Jetson lane in detail
1. **Gate and sweeps:** `tools/jetson/sweep.sh` (lint, typecheck, unit tests, build, then the headless playthroughs). A load and crash sweep of all 24 missions needs a local, uncommitted build that exports M1 to M9 and M13 to M24; announce it and never commit it.
2. **Soak:** long runs of the heaviest missions for heat, memory growth and frame-time drift (E-12 thermal soak). Reports go in `docs/jetson/reports/`.
3. **Text-heavy lanes:** the historian worker (research docs, mission scripts, History Notes, mission data) and the audio worker (`src/audio`; the user listens to the results).
4. **Optional GPU batch jobs** on files the laptop sends: KTX2 encoding trials, and texture upscaling trials with a free, permissively licensed tool. Nothing from a trial ships without a `CREDITS.md` row, and results go back by scp, not git.
5. Nothing on the Jetson judges art quality by eye. It is headless.

## 9. Setup checklist

**Laptop**
1. `npm ci`, then `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
2. `node assets-src/pipelines/run.mjs --check-tools` (Blender 5.3, MPFB, gltf-transform, ktx). Install what it names as missing.
3. SSH to the Jetson works: `ssh <user>@<jetson-host>`. Set `JETSON_HOST` (for example `nvidia@jetson.local`) and optionally `JETSON_DIR` as user environment variables; `tools/sync/*.ps1` read them.
4. Record the laptop GPU model in `docs/qa/perf-baseline-low.md`.

**Jetson**
1. Clone or pull the repo. Run `bash tools/jetson/setup.sh`; it reports Node, Chrome, GPU, power mode, disk and what is missing, and changes nothing.
2. Create `playwright.jetson.config.ts` locally from `playwright.config.ts` (it is gitignored): headless, WebGL2, Chrome from the Jetson's path.
3. Never install Blender there.

## 10. One-time repair of the interrupted push (the user runs these; sessions never run git writes)
State on 2026-12-15: local `main` is 2 commits ahead of `origin/main`. Commit 0.0.5 holds the whole art source (4,927 files, 1.5 GB); 0.0.6 is the merge of the Jetson's 0.0.4. Nothing was pushed. The plan is to squash both into one clean commit on top of `origin/main` that leaves the art source out. In Git Bash:

```bash
git status                                  # must be clean first
git fetch origin
git reset --soft origin/main                # keeps every file and the merged result, drops the two local commits
git ls-files -i -c --exclude-standard -z | xargs -0 git rm --cached -q    # untracks the 4,910 ignored art-source files (the files stay on disk)
git add -A
git status --short | head                   # check: no assets-src outputs, only code, docs, tools and .gitignore
git commit -m "feat: jetson work, two-machine workflow, art source stays local"
git push
git gc --prune=now                          # optional: frees about 1.5 GB of dropped objects
```

In PowerShell, replace the `xargs` line with `git ls-files -i -c --exclude-standard | ForEach-Object { git rm --cached -q -- $_ }`. Size check afterwards: `git count-objects -vH` should show a small pack, and `git ls-files assets-src` should list about 322 files (the pipelines and the README).

## 11. Troubleshooting
- **Both machines edited one file:** the lane table was broken. Keep the owner's version and move the other side's change into `docs/requests/`.
- **A pull conflicts in a docs file:** it is almost always a handoff or status file edited on the wrong machine. Keep the owner's file.
- **The Jetson needs a High-tier test:** the laptop runs `tools/sync/jetson-send.ps1 -Path assets-src/blob-packs`, then the Jetson builds against it.
- **A usage limit killed a worker:** the handoff names the unfinished task; resume that worker first.
