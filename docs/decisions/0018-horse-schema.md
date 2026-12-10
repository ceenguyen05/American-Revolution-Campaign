# ADR 0018: Horse schema additions

Status: accepted, 2026-12-03 (architect ruling on E-10's proposals A to D; amended 2026-12-04 after E-10b).

## Context
E-10 (horse v1) built the kinematic horse, mounting through `role.mount`, falls counted as `friendlyLoss`, and horse checkpoints. Mission data cannot yet place a riderless horse, seat or unseat the player mid-mission, test a stat, or mark soft ground. M10 needs the first two at O-P3 (`m-larkin`) and the stat test for F3 ("horse falls twice", M10 script §14 note 6).

## Decision
1. **Action `horse`** (proposal A), in the `Action` union:
   - `{ do: 'horse'; mount: string; at?: string; ride?: boolean }`. With `at` (a marker or zone id) it places a riderless horse there and E mounts it. With `ride: true` it seats the player where they stand.
   - `{ do: 'horse'; dismount: true }` steps the player down.
   - Validator: `mount` must be in `registries.mounts`; `at` must be a known marker or zone; `dismount` is not combined with `mount`, `at` or `ride`; `at` and `ride` are not combined.
2. **Condition `stat`** (proposal B): `{ kind: 'stat'; stat: 'losses' | 'detections' | 'shotsFired' | 'shotsHit'; atLeast: number }`, read from `MissionStats`. Validator: `atLeast` is a whole number of 1 or more.
3. **`ZoneDef.footing?: number`** (proposal C): 0 firm to 1 deep mud. The engine turns it into a horse bad-ground zone. Validator: within 0 to 1. The `horse.ground` command stays for tests.
4. **`HORSE_PROFILE_IDS` in `src/missions/registries.ts`** (proposal D), the default for `MissionRegistries.mounts`, the same way as `BOAT_PROFILE_IDS`. The gameplay profile table is typed over these ids, so `src/missions` still imports no gameplay (ADR 0005 §7).
5. The runtime pieces live in `src/gameplay/mission/horse-link.ts` and the horse system. The lazy `mission-horse` chunk loads only when a mission uses `role.mount` or a `horse` action.

6. **Shot-down horse (E-10b, ADR 0016 D-33).** A dead horse sends one `friendlyLoss`, so it adds 1 to `losses`; a death is never a fall. It stays down through checkpoints and cannot be remounted. A later `horse` action or mounted `switchRole` places a new horse.
7. **`horseLost` event and condition: deferred.** The proposal `{ type: 'horseLost' }` / `{ kind: 'horseLost' }` is accepted in principle and is built with the first mission whose data lets NPCs fire live at a mounted player (no slice mission does: M10 never reaches alertness 3). Such a mission must give any objective that needs `playerMounted` a fail or recovery branch.
8. **Blood follows the BRIEF.** Blood & Gore defaults **on** (BRIEF Violence row and section 5, locked). The engine flag `HorseSystem.blood` is fed from the Settings value by `settings-wire.ts` (UI-07), and any other system that draws blood reads the same setting.

## Consequences
- E-10a implements this (schema, validator, unit tests, runtime).
- MD-SLICE-10c (historian) then adds the M10 data: the O-P3 horse at `m-larkin`, F3 as a `stat` condition, `footing` on `clay-pond`.
