# HANDOFF: Jetson (created 2026-12-15, two-machine split)

This file belongs to the **Jetson Lead**. The laptop has its own: `docs/HANDOFF.md`. How the machines share the work: `docs/WORKFLOW.md` (binding). Your prompt: `docs/prompts/jetson-session.md`.

## State
- First run on the stronger Jetson. Nothing has been done here under the new split yet.
- Your lane: sweeps and soak tests, `src/audio`, mission research and data (`docs/research/`, `docs/missions/`, `src/missions/data/*` except `index.ts`), `tests/e2e/jetson/`, `docs/jetson/`. No Blender, no art, no engine edits.
- The art source is no longer in git. You do not need it. If you need High-tier textures to test, ask the laptop through `docs/requests/to-laptop.md`; it sends them with `tools/sync/jetson-send.ps1`.

## Notes carried over from the earlier Jetson session (check what still holds on this machine)
- The earlier machine was a Jetson AGX Xavier (8 cores, Ubuntu 20.04 arm64). Tools lived outside the repo on the NVMe (`/mnt/nvme/tools/arc-env.sh` sets Node 22, the npm cache and Chrome; `play.sh` opens the game). Both drives were nearly full. Firefox could not run the game (no WebGL2). Playthroughs ran with `npx playwright test -c playwright.jetson.config.ts` (a local file, not in git), headless, on the Tegra GPU with WebGL2. WebGPU was software only.
- Label every number with the power mode (that machine was on MAXN from 2026-12-14 14:01; earlier it was MODE_30W_ALL).
- `80_pack --verify` reports missing blob staging files on this machine; that is expected (the blob packs are not in git).
- Run Vitest with `node node_modules/vitest/vitest.mjs run <file>` if `npx` fails.

## Next steps, in order
1. `bash tools/jetson/setup.sh`, create `playwright.jetson.config.ts`, `npm ci`, `bash tools/jetson/sweep.sh`.
2. Read `docs/requests/to-jetson.md` and do what the laptop asked first.
3. J-1 load and crash sweep of all 24 missions; J-2 M10 to M12 playthrough and pacing flags; J-3 thermal and memory soak; J-4 sound design; J-5 mission data polish; J-6 optional GPU batch jobs (see the prompt's work queue).
4. Create `docs/jetson/STATUS.md` and `docs/jetson/TASKS.md`; announce COMMIT POINTs there.
