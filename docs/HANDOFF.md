# HANDOFF (overwritten 2026-12-14, on the Jetson)

## State
M10 to M12 are released and playable. M1 to M9 and M13 to M24 are written but not exported. Base commit d3ca234 equals `origin/main`; everything since is uncommitted. The user handles all commits, pushes and deploys.

## This machine
- Jetson AGX Xavier, 8 cores, Ubuntu 20.04 arm64. MAXN since 2026-12-14 14:01 (earlier that day MODE_30W_ALL); label performance numbers with the mode. Both drives are nearly full.
- Play locally with `npm run preview`, then `/mnt/nvme/tools/play.sh`. Firefox cannot run the game here (no WebGL2).
- Tools live outside the repo on the NVMe; `source /mnt/nvme/tools/arc-env.sh` sets Node 22, the npm cache and Chrome.
- Playthroughs: `npx playwright test -c playwright.jetson.config.ts` (local file, not in git). Headless, on the Tegra GPU, WebGL2. WebGPU is software only here.
- Only 512 px textures are present (user decision: stay on 512). No Blender installed; needed only to rebuild art.

## In progress (four workers, separate file areas)
| Area | Task | Owns |
|---|---|---|
| Engine | Wire the gun drill (`src/gameplay/gun/`, spec in `docs/research/gun-drill-spec.md`) into M19 and M15 | `src/gameplay`, mission registries, M15 and M19 data and layouts |
| Graphics | Frame rates, lighting, terrain, smoke (BT-L38-02, BT-L33-03, BT-L40-01) | `src/render`, `src/core/capabilities`, `src/core/presets.ts`, terrain |
| Audio | Sound effects and ambience | `src/audio` |
| QA | M10 to M12 playtest, M13 to M24 load sweep, `docs/qa/jetson-playtest.md` | `src/level`, `src/ui`, `src/app`, other mission data, `tests/e2e` |

The gun drill is tracked as E-19 in the previous handoff; E-19 in `TASKS.md` is the butt stroke.

## Next steps, in order
1. Review each area as it lands.
2. Full gate on a quiet machine: lint, typecheck, format check, unit tests, build, all playthroughs. `80_pack --verify` will keep reporting the missing blob staging files.
3. Take the semver-minor dependency updates (`npm update`), then repeat the gate. TypeScript stays on 6.
4. Update `STATUS.md` and `TASKS.md`, then announce a COMMIT POINT.
5. The user listens to the new sounds.
6. Queue: crowd draw cost and cap (BT-L33-01, BT-L33-02), vegetation, water and thermal soak (E-12), Q-SLICE, release M1 to M9 (`docs/RELEASE-M1-M9.md`) and M13 to M24.

## For the user before pushing publicly (git writes are theirs)
- `git rm --cached .mcp.json` and `git rm --cached -r test-results-qa4281` if they are still tracked.
- No LICENSE file exists (README says all rights reserved).
- Confirm the credited player name in `CREDITS.md` and the "Playing as ..." screen can be public.
- A first deploy, and feedback on it, closes Phase 3.

## Open items
- Native-content read for M1, M4, M5 and M6 is held for the user.
- Known remainders: stone-house snow roof at LOD1 reads grey; highland feet and one bonnet colourway; petticoat hem; pacing flags BT-19, BT-21, BT-22 need a playtest read; M7 `m-coach` marker sits 2 m inside a collider.

## Process
- Per landing run tsc, eslint on changed files and Vitest on touched tests. The full gate runs at a commit point.
- Announce saves as `COMMIT POINT: <what>. Build: green/red. Suggested message: "..."`, log in `docs/STATUS.md`. Write `BUILD BROKEN: <reason>` if the build breaks.
