# ADR 0015: Boat schema additions and the mission probe

Status: accepted, 2026-12-03 (architect ruling on E-14's proposals; user decision D-31).

## Context
E-14 built the boat on a corridor spline (`src/gameplay/boat/**`), driven by engine commands (`boat.board`, `boat.leave`, `boat.set`). Mission data cannot use it yet. M10's script needs boarding after O-P1, leaving after O-P2, the pace that matches the N1 choice, and "holding low prevents the second hail" (`tr-hail-2`).

UI-02a moved the mission boot into `src/app/mission-boot.ts`, which is shared by the thin build and the main app. As a result the main build now ships the `window.__mission` probe to every player. `window.__game` is still installed only with `?test=1`.

## Decision
Mission schema v3 gains these additions. They are backwards-compatible, so existing data stays valid.

1. **Action** `{ do: 'boat'; route?: string; profile?: string; gear?: 'back' | 'rest' | 'slow' | 'steady' | 'hard'; leave?: boolean }`.
   - With `route` it boards the player on that path id, using the given profile (default `skiff-m10`).
   - With only `gear` it sets the rowing order while the player is aboard.
   - With `leave: true` it puts the player ashore at the route's end.
   - The validator rejects `leave` combined with `route`, and rejects an unknown path or profile.
2. **Condition** `{ kind: 'boatLow' }`: true while the player is aboard and holding low.
   - The engine reports the state through a new `MissionEvent` (`{ type: 'boatState'; low: boolean; gear; aboard }`), so the condition is evaluated in the runtime like `playerMounted`.
   - A detection-driven `noticedBy` condition is deferred until a mission needs it. M10 scripts its own hails.
3. **`MissionRegistries.boats`**: the profile id list from `boat-profiles.ts`, checked by the validator.
4. **`PathDef.corridor?: number`**: the lateral corridor half-width in metres, default 20.

The M10 data change (board on `p-boat-route` at O-P1, leave at O-P2, N1 `row-hard` sets `gear: 'hard'` and `east-slow` sets `gear: 'slow'`, `tr-hail-2` gains `not boatLow`) is historian work (MD-SLICE-10b), done after the engine side lands (E-14b).

**D-31 (user, 2026-12-03): the mission probe.**
- The main build creates `window.__mission` only with `?test=1`. The thin mission build keeps it always, because it is a test build.
- In `tests/e2e/mission-build.spec.ts` "the normal build carries nothing from the thin build", the `wpn-musket-report` assertion is deleted, because the main game now plays that sound.
- The `window.__mission` text assertion becomes a runtime check: in the main build, there is no probe without `?test=1`, and there is one with it.
- The `virtual:mission-def`, `a4-sample-ride` and `mission-build.json` checks stay.
- This is task INT-02 (level-ui), after UI-02b.

## Consequences
- The engine owns the action, condition and event handling (`mission-host.ts`, `runtime-conditions.ts`). The schema, validator and registries change under the architect's ruling.
- Players never get a debug surface they did not ask for. Playtests pass `?test=1`, as they already do for `__game`.
