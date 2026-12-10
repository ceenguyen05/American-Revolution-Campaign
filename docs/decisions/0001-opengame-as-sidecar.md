# ADR 0001: Use OpenGame as a sidecar on our build output

**Date:** 2026-12-02 · **Status:** accepted

## Context
§3b asks whether each mission should run as an OpenGame draft (using its playtest/QA tools) or whether OpenGame should sit beside our Vite build. OpenGame drafts are single-entry `index.html` web games with deterministic exports, 50-tick validation and short headless playtests, sized for mini-games and playable ads. Our game is a multi-mission WebGPU/WebGL2 three.js + Rapier app that streams mission packs.

## Decision
Use OpenGame as a **sidecar**:
- The Vite/TS repo is the only source of truth for shipped code.
- For QA, point OpenGame at our production build (`dist/`). Where a tool needs a draft, copy a thin build of one mission into a throwaway draft in the OpenGame workspace. Never edit game code there.
- Use OpenGame for design docs and template study (Tidebreaker for three.js patterns), no-key media (Web Audio music, procedural sprites/textures, styled captions), validate/simulate/playtest, cover capture and trailers.
- Playwright (`tests/e2e`) stays the main automated playthrough harness for every mission branch.

## Amendment 2026-12-02: OpenGame QA gate per act (user-approved)
The user asked for OpenGame QA to run regularly, not only at polish. It is now a gate at the **end of the vertical slice and at the end of every act** (and again in Polish), run by `level-ui-qa-engineer`. Playwright stays the primary harness. The gate adds a second, independent check.

**Procedure:**
1. Preconditions: `npm run build` green, the Playwright branch suite for the act green.
2. For each mission finished in the act, make a thin single-mission build. This build boots straight into the mission, with no menus, and is produced by a build script added in Phase 3 (task Q-00).
3. Copy it into a throwaway draft named `arc-qa-<missionId>` in the OpenGame workspace. Never edit game code there.
4. Run `openmotion_game_validate`, `openmotion_game_simulate` and `openmotion_game_playtest`. Record errors, console warnings, frame times and input response.
5. Write the report to `docs/qa/<act>-opengame-qa.md`: one row per mission, with pass/fail and repro steps for every failure. Each failure becomes a bug task in `docs/TASKS.md`, routed to the owning worker through the architect.
6. Archive or delete the throwaway drafts.
   - Never call `openmotion_game_publish` or `openmotion_game_wechat`.
   - Never use the paid AI features.
   - Browsers stay headless or off-screen (AGENTS.md).

**Pass rule:** an act is not marked done until both Playwright and the OpenGame gate are clean. The architect may waive a failure only by writing the reason in the report.

## Configuration
- Checkout: `C:/Users/caseyn/tools/opengame`. Workspace: `C:/Users/caseyn/.opengame/workspace` (outside both repos).
- Studio port **4317**, to avoid clashing with Vite preview/Playwright (port 4280; 4173 belongs to the user's other OpenGame session).
- Telemetry is off (`OPENMOTION_TELEMETRY=0`, `DO_NOT_TRACK=1`).
- No paid provider keys are configured.

## Consequences
Nothing from OpenGame ships in the bundle, so the game needs no OpenGame credit (LOCKED DECISION: no AI tells). If we ever ship OpenGame code, credit its Apache-2.0 license in `CREDITS.md`.
