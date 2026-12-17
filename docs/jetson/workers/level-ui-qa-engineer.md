# Journal: level-ui-qa-engineer (Jetson, audio lane)

## 2026-12-16 J-4 start
Read AGENTS.md, WORKFLOW, jetson TASKS and STATUS, src/audio and the audio unit tests. Baseline: 11 audio test files, 342 tests green. The library already has 202 recipes, a master limiter, per-surface steps with 5 takes each, and a debug panel (in `src/audio/mission-audio.ts`, so inside my lane). Plan: coverage scan beyond mission registries, strict headroom tests, ambience for towns, a fuller Listen panel, report.

## 2026-12-16 J-4 milestone: audit and fixes
Cue scan over all of src found no missing recipe. Fixed: three recipes could pass full scale at the widest level spread (gain cap in `getRecipe`); `snd-dog-bark` had one take; gunfire group now has two takes. Added a street layer to ambience for the Boston missions. Moved the Listen panel to `src/audio/listen.ts` (about 80 buttons plus a browse-all control). New `tests/unit/audio-polish.test.ts` (26 tests).

## 2026-12-16 J-4 finish
tsc clean, eslint clean on changed files, 13 audio and bed test files green (373 tests). Report `docs/jetson/reports/j4-audio.md`. Request row added to `docs/requests/to-laptop.md` (four layouts with no bed). Nothing needs a user decision; the by-ear listen is still to do.

## 2026-12-16 J-7 start (pace bot)
Task from the laptop via the Lead: measure real walked minutes per route for BT-19 (M4, M13 to M16), BT-22 (M20, M22, M23 fail timers) and BT-21 (M7, M11), then extend to all 24 missions (dead stretches, markers, timers, NPCs, choice timing). No mission data changes. Built `tests/e2e/jetson/pace-bot.spec.ts` (opt-in PACE=1): an in-page bot that walks the player with `__game.input`, steps the sim K times real time with captions at the same factor, answers cards after a gap, uses targets when offered, watches stalls, dead waits, long legs, timers and mover NPCs. Calibration on M11 (MODE_30W_ALL, Chrome 159 headless, WebGL2, Low): K=1 gives 350.1 s of mission clock at 355.7 s wall, K=4 gives 350.6 s, so K does not change the clock. tsc and eslint clean.
