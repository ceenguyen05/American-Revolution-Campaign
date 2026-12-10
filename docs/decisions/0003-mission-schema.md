# ADR 0003: Mission schema v1 and engine interfaces

**Date:** 2026-12-02 · **Status:** accepted (architect) · **Owner:** Lead Architect

## Context
BRIEF §5 requires data-driven missions: open map, primary and optional objectives, fail conditions, 2+ choice points with 3–4 options, pass / fail / "what-if" endings, an S–D grade, auto-checkpoints, captions, and History Notes. Designers (the historian worker) must be able to add missions and choices without engine changes, and every branch must be reachable and testable (§7 "done" criteria).

## Decision
1. **Missions are typed TypeScript data** (`src/missions/data/<id>.ts`, each exporting a `MissionDef`). TypeScript catches shape errors at build time, and each mission is a separate dynamic `import()` chunk, so it streams with its asset pack. JSON was rejected because it gives no editor checking and needs a separate schema tool.
2. **Schema:** `src/missions/schema.ts` (v1, `MISSION_SCHEMA_VERSION`). One small scripting vocabulary:
   - `Condition` (flag, objective state, choice taken, in zone, actor dead, group defeated, timer, dialogue done, interact, player dead/mounted, detected, and `all`/`any`/`not`).
   - `Action` (set flag/objective, start choice, play dialogue, spawn/despawn group, set behavior/alertness, show/hide marker, timers, checkpoint, cutscene, end mission).
   - `TriggerDef` = when Condition → do Action[].

   Objectives, choice options and the hesitate result all carry Action lists. `behavior` strings are names the gameplay AI registers (e.g. `patrol-road`). The engine side lists the set it supports.
3. **Choices:** options carry `tone` (heroic / neutral / dark), `historical`, `gradeWeight` (−1…+1), an end-of-mission `summary`, and actions. `hesitate` fires on timeout. The timer length comes from Settings (default 15 s, LOCKED), with an optional per-node override.
4. **Outcomes:** `pass`, `fail` and `whatif`. A what-if is a failed alternate-history ending that still counts as a discovered branch. The branch tracker shows outcomes discovered out of `outcomes.length`.
5. **Grading** (`src/missions/grading.ts`, pure). Weighted metrics (objectives, optional, choices, time, accuracy, stealth, casualties) are normalised to 0–1, giving a score of 0–100 that maps to S/A/B/C/D thresholds, with an optional per-outcome cap. Failed runs get no grade. Not firing never lowers accuracy.
6. **Validator** (`src/missions/validate.ts`): every mission must pass `validateMission` with zero errors in a unit test. It checks:
   - unique ids
   - every reference resolves, including inside nested conditions
   - ≥1 primary objective and ≥1 pass outcome
   - ≥2 choice nodes with 3–4 options each
   - every choice is started somewhere and every outcome is reachable
   - intro 15–60 s and a target length of 8–15 min (ADR 0007; was 8–25)
   - spawns inside the map
   - sane grade thresholds
   - https History Notes sources
   - **player-visible prose:** no AI/Claude/Anthropic/OpenGame, no "delve"/"tapestry"-style phrases, no emoji. More than one em dash in a field gives a warning.

   Warnings cover maps outside 0.25–1.5 km² (ADR 0007; target 0.5–1 km²), nodes without a historical option, and single-tone option sets.
7. **Coordinates:** map-local meters, origin at the map centre, +x east, +y up, −z north, heading 0 = north, clockwise.
8. **Engine boundary** (`src/missions/runtime-api.ts`):
   - The mission runtime owns mission state (`MissionRuntimeState`) and calls the `MissionWorld` and `MissionUi` hooks.
   - The engine pushes `MissionEvent`s back.
   - `presentChoice` resolves to an option id, or null for hesitate. While it's open the engine applies bullet-time (world slowed, UI real-time).
   - Checkpoints = `{ runtime state, WorldSnapshot }`.
9. **Saves** (`src/core/save/save-store.ts`): `SaveStore` interface (campaign progress, per-mission checkpoint, settings, reset). It's implemented first with IndexedDB; cloud sync can come later behind the same interface (§9b). `MissionProgress` holds best grade/score, outcomes and choices discovered, and plays.

## Consequences
- The historian writes missions straight against these types. `npm test` rejects broken graphs and banned prose before review.
- The mission runtime (a pure state machine over this schema) is a Phase 3 task with its own unit tests: it plays a mission headlessly from scripted events, so every branch can be tested in Vitest before Playwright.
- Changing the schema bumps `MISSION_SCHEMA_VERSION` and needs an ADR note here.

## Open for Phase 3
- The list of `behavior` names and `character`/`outfit` ids comes from the engine (T-01) and art (T-02) plans.
- Difficulty (Story / Standard / Veteran) adjusts fail pressure and AI in the engine, not in mission data. A mission can opt out of a fail condition on Story later via a `difficulty` filter if needed.

## v2 changes (2026-12-02, ADR 0006 ruling 1, task A-03)
`MISSION_SCHEMA_VERSION` = 2. All changes come from ADR 0005 §11.
- `MapDef.paths: PathDef[]` (id, ≥2 points, optional `loop`) for patrols, rides, columns and boats.
- Behavior strings are `name` or `name:arg`, parsed by `parseBehavior`. `src/missions/registries.ts` holds `BEHAVIORS_V1` (17 names and the kind of argument each takes). The validator rejects unknown names, missing or extra arguments, and arguments that don't resolve. This applies to actors, groups and `setBehavior`.
- `GroupDef.character` (archetype id, required) and an optional `loadout`.
- **Spawn height rule:** positions snap to the first walkable surface below them. `absoluteY` on a `Transform`, `MarkerDef` or `PathDef` keeps y exactly as written.
- `inZone.who` is `'player'` (the default), an actor id, or a group id (true while any member is inside). `zoneWatchList(m)` builds the engine's per-zone watch list, and `collectScript(m)` is shared with the validator.
- New action `setEnvironment { weather?, hour?, transitionSeconds }`, and `MissionWorld.setEnvironment`.
- `MissionWorld.setChoiceFreeze(active)`: the runtime wraps `MissionUi.presentChoice` with it.
- `captionDurationMs(line, captionSpeed)` in `src/missions/captions.ts` is the one timing function for both captions and lip sync.
- `validateMission(m, registries?)`: when character, outfit, item or mount lists are supplied, every id of that kind is checked against them. Lists that aren't supplied aren't checked yet.
- Deferred to v2.x (additive): `CutsceneDef.cues` (with E-08). Per-group alertness stays engine-internal.

## v3 changes (2026-12-03, ADR 0011 rulings R-A, R-C, R-D; task A-05)
`MISSION_SCHEMA_VERSION` = 3.
- **Stages:** `MissionDef.map` is the first stage (id `START_STAGE` = `'start'`). `MissionDef.stages?: StageDef[]` adds at most one more (two maps per mission). A `StageDef` has `id`, `map`, an optional `card` (date + place title card) and an optional partial `environment`. A new action `{ do: 'enterStage', stage }` hands off. Every declared stage must be entered.
- Zone, marker and path ids share **one namespace across all stages**, so scripts never prefix them. Markers may point only at zones in their own stage.
- `ActorDef.stage?` / `GroupDef.stage?` name the stage an actor or group lives in (default `'start'`). Spawns are bounds-checked against that stage's map.
- `MapDef.bounded?`: a ship deck, interior or cutscene stage. It is exempt from the 0.25 km² lower size warning; the 1.5 km² upper warning still applies.
- **Role segments** (ADR 0008 D-08): `MissionDef.segments?: SegmentDef[]` (`id`, `role`, `card`, `spawn`). New action `{ do: 'switchRole', segment }`; `MAIN_ROLE` = `'main'` returns to the mission's role. Every segment must be started. Segment titles and card text are linted as player-visible prose.
- `BEHAVIORS_V1` gains `volley-by-subdivision` (none), `charge-bayonet` (place), `open-order-advance` (place) and `ambush-from-cover` (zone), from R-09.
- Not added: a `MissionProgress` carry field (R-F), dropped by ADR 0011 D-18.
- **Caption tone (ADR 0012 S-2):** `Tone` is the 11 face presets of the morph contract (neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted). `CaptionLine.delivery?: 'normal' | 'whisper' | 'shout'` carries delivery separately.
- **M11 additions (ADR 0012 S-15 to S-19):** condition `playerFired`; actions `playSound { sound, at? }` and `casualty { target, state, count? }` (scripted casualties never count as losses); `countsAsLoss?` on actors and groups (default false; only flagged deaths add to `losses`); `ActorDef.mount?`; `MissionRegistries.sounds`.
- **M12 additions (ADR 0012 S-27, S-32):** condition `ammoAtMost { rounds }`; `RoleDef.rounds?` (cartridges at role start, default from the item registry); action `showCard { card, text?, seconds? }`, a mid-mission date and place card that holds like a stage card.
- **Loss from a choice, cutscene sounds, map ids (ADR 0012 S-49, S-50, S-52 to S-54):** `casualty` takes `asLoss?: true` (a scripted death caused by the player's choice counts toward `losses`; needs `state: 'dead'`; never counts an actor already dead in play). A cutscene's `dialogue` counts as done (`dialogueDone`) when the cutscene ends. `CutsceneDef.cues?: { at, sound }[]` plays registry sounds at seconds from the cutscene start. `MapDef.pack` is the location set pack `set-NN-<place>` (the mission's own pack, named by the mission id, always loads); `terrain` is the crop id `<set pack id>-m<N>`.
- **Counters (ADR 0012 S-37, S-38):** action `addFlag { flag, by }`, condition `flagAtLeast { flag, value }`, action `addDetection`. `essential` actors are kept alive by the engine; only a scripted `casualty` kills them.
- **Mission clock (ADR 0012 S-5):** `elapsedSeconds` counts gameplay sim time only; it stops during pause, cutscenes, cards and the choice freeze.
- **Pairs (ADR 0020 decisions 11 to 15, E-08c):** actions `{ do: 'pair', kind: 'assist' | 'carry', actor, with }` and `{ do: 'unpair', actor }`; `with` holds actor ids or `'player'` (one helper for `assist`; shoulders then feet for `carry`). The validator rejects an unknown kind, a wrong count, a group or the player as `actor`, a repeated member and members from different stages; an `unpair` naming no paired id is a warning. `MissionWorld.pair` and `unpair` are optional.
- The runtime (E-06) implements `enterStage` (unload the current stage, load the next, keep flags, objectives and timers) and `switchRole` (swap the player character, outfit and loadout, show the card, keep mission state).
- **Weapon locks and an empty start (E-21a):** action `{ do: 'weaponLock', reload?, fire?, fireBelowAlertness? }` (each field optional; a later action overwrites the fields it names). `reload: true` stops the load drill, `fire: true` stops the shot, `fireBelowAlertness: n` locks fire while mission alertness is under `n`. A blocked pull counts no shot and sends no `shotFired`; the engine emits bus `weapon.blocked` (the HUD shows a short cue). `RoleDef.loaded?: false` starts the role with an empty piece (M20 night, M23). Locks are saved with the checkpoint. `MissionWorld.setWeaponLock` and `setPlayerLoaded` are optional.
- **Surrender (E-21a):** behaviour `surrender` in `BEHAVIORS_V1`, arg optional (a marker or zone: walk there with hands up; bare: hands up in place). See ADR 0020 decision 16.

## v3 additions from E-21b (2026-12-08)
All additive; the version stays 3. Every new `MissionWorld` and `MissionUi` hook is optional, so older fakes keep working, and the runtime logs a warning when an action needs a hook the world lacks.
- **Meters (M19 heat and thirst):** `MissionDef.meters?: MeterDef[]` (`id`, `label` (player-visible prose, linted), `start?` 0 to 1 default 0, `rate?` per second, -1 to 1, default 0). Condition `{ kind: 'meter', meter, atLeast?, atMost? }` (at least one bound, both 0 to 1). Action `{ do: 'meter', meter, set?, add?, rate? }` (at least one field; `set` 0 to 1, `add` and `rate` -1 to 1). Values clamp to 0..1, tick only while the mission clock runs, are in `summary().meters` and `state().meters` (only when meters exist) and are saved in the checkpoint (an older checkpoint resets them to the data). The HUD hook is `MissionUi.setMeter(id, label, value)`, throttled to 0.25 s and a 0.01 step; the mission host also emits bus `mission.meter`. Shade, a spring or a ration are data triggers using `meter`. Not built: any effect of a meter on the player (sprint, sway, damage). Mission data reads the meter and decides; the fallback is a trigger that sets a flag at a threshold and fires `weaponLock` or a caption.
- **Hold fire (M16, M23 item 6):** action `{ do: 'holdFire', target, on? }` (`on` default true). The target is an actor id, a group id, or one member or a range (`g#n`, `g#a-b`, see below). A held man fires no musket and fires no salute; he still marches, charges and strikes with the butt. Held ids are saved (`NpcSave.holdFire`).
- **Hidden actors (M16 Old Smoke and Cornplanter, M24 Washington, Clinton and suite):** `ActorDef.initial?: boolean` (default true). `initial: false` creates no agent. Actions `{ do: 'spawnActor', actor }` and `{ do: 'despawnActor', actor }`; both ref-checked. The validator warns when an `initial: false` actor is never spawned. Spawned state is saved (`NpcSave.spawnedActors`).
- **Mounted groups (M20 dragoons):** `GroupDef.mount?: string` (the `mounts` registry, default the horse profile ids). Members count as mounted: their files and anchors spread 2x (`MOUNT_SPREAD`) and `NpcAgent.mounted` is true. Mounted fighting uses the troop class as before; there is no separate cavalry combat yet.
- **Ring formation:** `GroupFormation` gains `'ring'` (`GROUP_FORMATIONS`). The validator needs at least 3 men. Members stand around the centroid facing out; radius from count (1.3 m spacing, 3 m minimum). Re-formed on any `line` or `present` order. Use it for M16's defence and for a guard around a wagon.
- **`present-arms` behaviour:** a group or member stands at attention with the piece presented; kind `none`; a held man lowers it. M24 uses it for the Continental guard.
- **Member selectors (M24):** `setBehavior` and `holdFire` targets accept `group#n` (one member, 1-based) and `group#a-b` (a range), validated against the group `count`. A whole-group order clears member overrides. `goto`, `flee` and `surrender` spread the chosen men at the place so they do not stack.
- **Character pools (M24):** `GroupDef.characters?: string[]` (non-empty, every id in the characters registry). The engine picks per member from a seeded draw, so the look is stable across saves.
- **Player rifle (M17):** the `long-rifle` firearm (`FIREARMS` and `SLICE_ITEMS`): 24 rounds, 3 mrad aimed cone, barrel 1.07 m, no bayonet, `kind: 'rifle'`. Its load drill takes `drillScale` 3.17, so a reload is about 31 s. The tuning is an overlay on the player's musket (`FirearmItem.tuning`), chosen from the role loadout at start and again at `switchRole` (engine command `musket.set { item }`). NPC rifles keep the `rifle` troop class. The view-model barrel is not swapped (art follow-up).
- **Fallbacks, not built:** (a) *Moving NPC boats* (M24 evacuation): the boat sim serves the player only. Use static prop boats with crews that walk down the quay and `despawnGroup` at the water, or place the player on a boat (E-14). A route-following NPC boat is a follow-up engine task (task id to be assigned by the Lead Architect). (b) *Face hints per group*: character pools carry the look; per-line tone on `CaptionLine.tone` carries the expression. A per-group face hint is not needed until art asks for it.
