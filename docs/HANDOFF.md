# HANDOFF: laptop (overwritten 2026-12-15, two-machine split)

This file belongs to the **laptop**. The Jetson has its own: `docs/jetson/HANDOFF.md`. How the two machines share the work: `docs/WORKFLOW.md` (binding). Session prompts: `docs/prompts/laptop-session.md` (this machine) and `docs/prompts/jetson-session.md`.

## State
- M10 to M12 are released and playable. M1 to M9 and M13 to M24 are written, validated and tested but not exported (`src/missions/data/index.ts`; release steps in `docs/RELEASE-M1-M9.md`). The user handles all commits, pushes and deploys.
- The earlier Jetson session's work (version 0.0.4: new `src/audio` files, graphics and perf changes, gun drill progress, `docs/qa/jetson-playtest.md`) is merged into the laptop tree. It has not been reviewed on the laptop yet.
- The repo was reorganised on 2026-12-15 for two machines. The art source (`assets-src/`, 335 `.blend` files, textures, glb) **stays on the laptop and out of git**; the Jetson never needs it. `.gitignore` was restored for that, and AGENTS.md, CLAUDE.md, `.claude/agents`, `docs/workers` and the session prompts are now tracked so both machines share the same rules.

## The user must do first (git writes are theirs)
1. The one-time repair of the interrupted push, `docs/WORKFLOW.md` section 10: squash the two local commits (0.0.5 with the 1.5 GB art source, 0.0.6 merge) into one clean commit on top of `origin/main` without the art source, then push.
2. Pull on the Jetson, set `JETSON_HOST` on the laptop (`docs/WORKFLOW.md` section 9) and start the two sessions with the two prompts in `docs/prompts/`.

## Next steps for the laptop session, in order
1. Resume protocol (`docs/prompts/laptop-session.md` sections 0 and 2): check `git ls-files assets-src` is about 322 files, run the gate, run `node assets-src/pipelines/run.mjs --check-tools`, note the GPU model.
2. Review what the Jetson landed in 0.0.4 (audio, graphics, perf, gun drill) and record problems in Bug triage.
3. Finish and wire the gun drill (E-19 gun drill; `TASKS.md` E-19 is the butt stroke): `src/gameplay/gun/` into M19 and M15, M19 layout to `pr_gun_6pdr`.
4. Graphics and perf: BT-L38-02, BT-L33-01, BT-L33-02, BT-L33-03, BT-L40-01, BT-L35-04, E-12.
5. Level, UI and bug triage: BT-03 to BT-07, BT-19, BT-21, BT-22, BT-25, M7 `m-coach`, M12 `voice-road`, BT-L30-01 to BT-L30-05.
6. Art leftovers: ART-06, ART-07, ART-16, ART-05i, `docs/ART-NEEDS.md`.
7. Art audit in parallel from the start; renderer crispness check; Low fps baseline; then the art enhancement pass (decisions below).
8. Full gate and `80_pack --verify`, then announce a COMMIT POINT and log it in `docs/STATUS.md`. Then the semver-minor `npm update` (TypeScript stays on 6) and the gate again.

## User decisions already made (do not re-ask)
- **Split:** the laptop is primary (engine, level, UI, all art and Blender); the Jetson runs sweeps, soak tests, audio, and mission research and data (`docs/WORKFLOW.md`). Worker cap: 4 across both machines.
- **Art pass:** Low 512, Medium 1K, High and Ultra 2K, no 4K shipped. Spend where the player looks (first-person arms, weapons, faces, hands, uniforms get the full tier; terrain, far props and background buildings stop at 1K). All 335 `.blend` files, in this family order: first-person arms and weapons, hero and pool characters with outfits and garments, the horse, M10 to M12 props and environments, ships, remaining environments. Blender steps in this order: UVs and texel density, normal and AO re-bake, LODs and impostors, hero sculpting last (LOD0, High and Ultra only). Check the renderer's filtering and post stack first.
- **Frame-rate guard:** measure the Low baseline before the first change and after each batch; roll back any change that takes Low under 30 fps; hard memory caps per preset in `80_pack --verify`; tighter LODs and culling; a pack over budget fails the build, cut content and never add a host.
- **Autonomous runs:** report at milestones and once at the end, with before and after contact sheets in `docs/qa/`.
- The repo is public and the user accepts that AGENTS.md, CLAUDE.md, `.claude/agents` and `docs/workers` are visible. No LICENSE file (README says all rights reserved). `.mcp.json` and `test-results-qa4281` get untracked by the repair commands.

## For the user before the first public deploy
- Confirm the credited player name in `CREDITS.md` and the "Playing as ..." screen can be public.
- A first deploy, and feedback on it, closes Phase 3.
- The Native-content read for M1, M4, M5 and M6 is held for the user.

## Open items
- Known remainders: stone-house snow roof at LOD1 reads grey; highland feet and one bonnet colourway; petticoat hem; M7 `m-coach` marker sits 2 m inside a collider; pacing flags BT-19, BT-21, BT-22 need a playtest read (the Jetson does that, J-2).
- Optional: building instancing (BT-L33-04); moving the woman pools back to `cast` to cut the first download further (ADR 0028).

## Process
- Per landing run tsc, eslint on changed files and Vitest on touched tests. The full gate runs at a commit point.
- Announce saves as `COMMIT POINT: <what>. Build: green/red. Suggested message: "..."`, log in `docs/STATUS.md`. Write `BUILD BROKEN: <reason>` if the build breaks.
- Run Vitest from PowerShell, or from Git Bash after `cd c:/...` (lowercase drive).
