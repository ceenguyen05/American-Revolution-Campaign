# QA: thin single-mission builds and how to run them

Owner: `level-ui-qa-engineer`. Used by the OpenGame QA gate (ADR 0001 amendment, step 2) and by playtests.

## Build one mission

```
npm run build:mission -- <mission-id>          # a mission exported by src/missions/data/index.ts
npm run build:mission -- fixture:sample        # a test fixture (sample, staged), to prove the pipeline
```

Options: `--out <dir>` (default `dist-mission/<mission-id>`; fixtures use `dist-mission/fixture-<name>`),
`--no-typecheck` (skips the `tsc -p tools/tsconfig.json` pass; the e2e smoke test uses it).

What it does:

1. Loads the mission through Vite's SSR loader and runs `validateMission` on it. A missing id, an unknown
   fixture or a validation error stops the build with a message (and, for a missing id, the ids that exist).
2. Builds `tools/mission-build/` (its own `index.html` and `entry.ts`) with the definition embedded. The entry
   boots the engine, the test scene (terrain, physics, first-person player), then loads the mission through
   `MissionHost` with the stub backend and starts it. No title screen, no menus, no service worker.
3. Writes `dist-mission/<id>/` (about 5.6 MB, 9 files, relative paths, so it opens from any folder or sub-path)
   and `mission-build.json` (mission id, source, app version, file list and sizes).

`dist-mission/` is gitignored. The normal `npm run build` is unchanged: the thin entry lives under `tools/`,
fixtures are only read by the build script, and `tests/e2e/mission-build.spec.ts` checks `dist/` for leaks.

Until UI-01 replaces the stub UI, choices are answered through the hook below (or, in real-time runs, the stub's
choice timer hesitates on its own). Artwork and world are the test scene, not the mission's map.

## Run it

```
npx vite preview --outDir dist-mission/<id> --port 4174 --strictPort
```

Then open `http://localhost:4174/` with these query switches:

| Query          | Effect                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------- |
| `skipIntro=1`  | Skip the intro cutscene hold and go straight to play.                                        |
| `test=1`       | Installs `window.__game` (manual-step mode). Use `__game.mission.*` and `__game.step(n)`.    |
| `seed=<n>`     | Root seed (test mode defaults to 1).                                                         |
| `preset=low`   | Force a quality preset. Test Low first.                                                      |
| `renderer=webgl2` | Force the WebGL2 backend.                                                                 |
| `debug`        | Debug panel, including the Mission panel.                                                    |
| `perf`         | Performance overlay.                                                                         |

Without `test=1` the sim runs in real time and `window.__mission` is available instead: `id`, `summary()`
(phase, stage, clock, open choice, flags, objectives), `choice()`, `choose(optionId | null)` and `result()`.
Both views report `phase: 'play'` once the mission is running (`'ended'` after the result).

Keep browsers headless or off-screen (`--window-position=-32000,-32000`, as `PW_GPU=1` does).

## Automated smoke test

```
npx playwright test mission-build                                     # fixture:sample plus the real M10 (a4-midnight-ride), about 1 minute
MISSION_BUILD_ID=<mission-id> npx playwright test mission-build       # swap the real mission
```

It builds `fixture:sample` (and the real slice mission, which must reach `play`), serves it on a free port with a small static server, checks the mission reaches `play`,
a choice can be answered through `__game.mission`, the real-time probe works, the intro holds the clock without
`skipIntro`, and the normal `dist/` contains nothing from the thin build.

## Pointing OpenGame at a thin build (gate step 3 onward)

For each mission finished in the act (ADR 0001 amendment):

1. `npm run build:mission -- <mission-id>`.
2. Create a throwaway draft named `arc-qa-<mission-id>` in the OpenGame workspace
   (`C:/Users/caseyn/.opengame/workspace`) and copy the contents of `dist-mission/<mission-id>/` into it
   (entry `index.html`, plus `assets/`). Never edit game code in the draft.
3. Run `openmotion_game_validate`, `openmotion_game_simulate` and `openmotion_game_playtest` on the draft. Use the
   page URL with `?skipIntro=1` where a tool takes a start URL, and note that the playtest sees a canvas game with no
   menus. Record errors, console warnings, frame times and input response.
4. Write `docs/qa/<act>-opengame-qa.md` (one row per mission, pass or fail, repro steps for each failure).
5. Archive the drafts. Never publish, never use paid features.

Draft entry shape is untested until the first gate run (Q-SLICE): if a tool insists on a single self-contained
`index.html`, the fix belongs in `tools/build-mission.mjs` (a single-file output option), not in game code.

## Mission UI in the thin build (UI-01)

The thin build runs the real mission UI (`src/ui/mission`, a lazy chunk): captions, title cards, choice cards, objectives, checkpoint toast, outcome screen. Query switches: `?stubUi=1` uses the call-log stub instead, `?captionSpeed=6` plays captions six times faster. `window.__mission.choose(id|null)` and `.choice()` drive the real card (`{ node, options, timer }`); `window.__mission.ui` is the UI handle for playtests. Keys 1 to 4 or a click answer a choice card.

## Mission audio in the thin build (AU-01)

The thin build runs the mission audio system (`src/audio`, a lazy chunk; not in the normal build yet): script `playSound` (positional at a marker or zone centre when `at` is given), cutscene `cues` (fixed seconds from the cutscene start, non-positional), and the musket bus events. All sounds are synthesised placeholders. Nothing sounds before the first click or key press (browser rule); `?audio=0` turns the system off. `window.__mission.audio()` returns a probe (`state`, `voices`, `requests`, `cuesFired`, `pendingCues`, bus levels) so playtests assert what was requested without listening. The debug panel (`?debug`) has an "Audio" folder with bus levels, mutes, voices and the last 10 sounds.
