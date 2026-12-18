# STATUS: Jetson (owner: Jetson Lead)

## Resumed 2026-12-15 (first run, stronger Jetson AGX, 8 cores, 30 GB)
- Power mode: MODE_30W_ALL (user decision: stay on 30 W, not MAXN). Every number here is labelled so; `sudo` needs a password, so clocks cannot be read or changed.
- Tools: `source /mnt/nvme/tools/arc-env.sh` (Node 22.24, Chrome 159, npm cache on NVMe). Plain `node` is v20: always source it. Headless Chrome reaches the Tegra GPU through WebGL2; WebGPU reports "No available adapters".
- Gate: typecheck green, 3,249 unit tests green (2 skipped), build green. Lint RED: 10 errors, all in the tracked root file `zz-viewer.ts` (request sent to the laptop).
- Disk: the NVMe has about 1.2 GB free (other projects fill it; not touched). Scratch builds go to `/mnt/nvme/tmp` and are deleted after use.
- Local, uncommitted tooling: `playwright.jetson.config.ts` (gitignored), `tests/e2e/jetson/` (J-1 sweep spec and its config, tracked, in my lane).
- J-1 scratch build: `src/missions/data/index.ts` was edited temporarily to export M1 to M9 and M13 to M24, built into `/mnt/nvme/tmp/dist-all`, then restored (sha256 verified). It is not in the tree.

## Log
- 2026-12-15 first sweep: M10 stayed on its loading screen for 150 s in headless Chrome with no console errors (load appears slow at 30 W, not a crash). Retrying with a 420 s limit.

## COMMIT POINTs
(none yet)

## 2026-12-15 M11 load probe (MODE_30W_ALL, Chrome 159 headless, WebGL2, Low)
- a4-lexington-green loaded in 286.6 s with no console errors and no failed requests. First-stage fps 1.3, p95 1317 ms, 195 draws, heap 149 MB.
- The page is correct but the headless Chrome path on this Jetson is far too slow to read as a GPU number. Treat load time and fps here as relative only; the error and failed-request columns are the useful part of the sweep.
- Full 24-mission J-1 sweep started in the background (log /mnt/nvme/tmp/sweep-full.out, data /mnt/nvme/tmp/load-sweep.jsonl). Expect hours.

## 2026-12-16 J-1 done
24/24 missions load, no errors, no failed requests. Report: docs/jetson/reports/load-sweep.md. Slow headless render (0.5-3 fps) means timings are relative only.

## 2026-12-16 correction: first J-1 sweep used software GL
The 2026-12-15 sweep ran without `--use-gl=angle --use-angle=gl-egl`, so Chrome drew in software (0.5-3 fps, 90-250 s loads). Its report was withdrawn. With the flags (now in tests/e2e/jetson/playwright.jetson.config.ts) M11 loads in 35 s at 30.6 fps, 57 draws, MODE_30W_ALL. Full 24-mission sweep re-run started (log /mnt/nvme/tmp/sweep-full2.out). Result of the first pass still holds: 24/24 loaded, no errors, no failed requests.
Note: docs/qa/jetson-playtest.md (2026-12-14, earlier Jetson session) already covers the M10 to M12 playthrough; J-2 here is a re-read for BT-19/21/22 plus a regression run.

## 2026-12-16 J-1 and J-5 done
- J-1 rerun on GPU: 24/24 load clean, fps 17 to 60 (lowest M24 17.3, M23 20.3, M21 23.9). Report: docs/jetson/reports/load-sweep.md.
- J-5: M13-M24 data polished (captions tightened, 63 unread flags removed, timers verified, History Notes under 200 words). tsc and 494 mission unit tests pass. Reports: j5-mission-data.md, j5-native-flags.md.
- Next: J-4 audio worker, then J-3 soak and J-2 regression.
COMMIT POINT: Jetson load sweep, M13-M24 data polish, jetson lane docs. Build: green (tsc, mission tests; lint red only on zz-viewer.ts). Suggested message: "feat(jetson): load sweep spec and report, polish M13-M24 mission data"
- 2026-12-16 J-3 soak started (M17, M15, M10; 10 min each, 15 s samples; audio worker running vitest alongside, so numbers are floors). Data: /mnt/nvme/tmp/soak.jsonl

## 2026-12-16 J-4 done
Audio audit and polish in src/audio: street layer for Boston missions, extra dog/volley/far-shot takes, gain cap so no recipe can reach full scale, new Listen debug folders (src/audio/listen.ts, about 80 buttons plus a browse-all control), 26 new tests (tests/unit/audio-polish.test.ts). tsc and eslint clean; 373 audio tests pass. Open: four layouts have no looping bed (request sent to the laptop). Nobody has listened to it yet.
COMMIT POINT: Jetson audio polish with listen panel and tests. Build: green (lint red only on zz-viewer.ts). Suggested message: "feat(audio): street layer, takes, gain cap, listen panel and tests"

## 2026-12-16 J-3 done
30 minutes of soak on M17, M15, M10 (MODE_30W_ALL, Chrome 159 headless, WebGL2, Low): 0 errors, no heap growth, no throttling (CPU at most 51.5 C, GPU at most 49.5 C). Report: docs/jetson/reports/soak.md. J-2 regression and the BT-19/21/22 re-read carry over to the next session.
COMMIT POINT: Jetson soak spec and report. Build: green (tsc clean; lint red only on zz-viewer.ts). Suggested message: "test(jetson): thermal and memory soak spec and J-3 report"

## 2026-12-16 (after pull of 0.0.6)
- Tartan check done: docs/research/highland-tartan-check.md (no blocker).
- Pacing read BT-19/21/22: user chose a walking bot in headless Chrome. Worker (level-ui-qa-engineer) building tests/e2e/jetson/pace-bot.spec.ts; output docs/qa/jetson-pacing.md. All-missions scratch build at /mnt/nvme/tmp/dist-all served on :4281 (built with /mnt/nvme/tmp/qa/vite.all.config.mjs, index.ts untouched).

## 2026-12-16 M21 hardening
`m21-the-ridge.ts`: `tr-protect-carry` and `tr-end` now also require `done('d-protect')`, so the Protect triggers cannot fire before the segment starts. `mission-routes-branching.test.ts` 28/28 pass. The tsc error seen at the same time is in the pacing worker's unfinished `pace-bot.spec.ts` and is rechecked when it finishes.

## 2026-12-17 mission feel fixes (data only, my lane)
Fixes from the walking-bot read (`docs/qa/jetson-pacing.md`), all in `src/missions/data` (no `index.ts`): M3 store zone widened and shifted onto the road (objective text names the store); M5 road marker from the crossing, river beat also fires at `z-rally`; M7 `fc-harm` ends with `crowd-gone` (it failed every run at the stage change); M12 `m-bridge` moved into `z-volley-line`; M13 `t-run` 140 s to 190 s (user choice); M15 `o-column` marker on the outpost; M16 `m-lip` inside `z-hill`; M20 `m-second-brigade` inside `z-road`; M23 `o-r9` marker on the parapet. Re-run on the bot (MODE_30W_ALL, Chrome 159 headless, WebGL2, Low): M3 passes (6.5 min, was stuck), M5 passes (9.5 min, was stuck), M7 passes both routes (8.5 and 9.6 min), M20 passes both routes (9.4 and 10.6 min). M12 now crosses the bridge but stalls at Meriam's Corner (`o-brook` marker); M16 stalls at the `m-look-3` press (possibly bot). M13, M15 and M23 not re-run yet.
Gate: tsc clean, eslint clean on `src/missions/data` and `tests/e2e/jetson`, Vitest 201 files, 3435 pass, 2 skipped.
Note: the first fix commit (25fa72a) was reset by the user; everything is uncommitted again.
COMMIT POINT: M21 gating, 9 mission marker/timer fixes, pacing bot and report, tartan check, caption reads. Build: green. Suggested message: "fix(missions): marker, timer and stage fixes from the walking-bot pacing read (M3, M5, M7, M12, M13, M15, M16, M20, M21, M23); test(jetson): pacing bot; docs: pacing report, tartan check, caption reads"

## 2026-12-17 resumed at 705e73f (merged laptop work)
- Disk step 1: the NVMe is still 99% (2.8 GB free); my share under `/mnt/nvme/tmp` was 72 MB, and the rest is other projects (not touched). Proposed and deleted, all regenerable: `tmp/node-compile-cache` 24 MB, `tmp/playwright-transform-cache-1000` 11 MB. Kept: `tmp/qa` (bot config, 7.7 MB), `node_modules` (232 MB), repo `dist/` (69 MB, gitignored, left for the laptop's gate). `/mnt/nvme/tmp` is now 38 MB. The scratch build `tmp/dist-all` is made per run and deleted after.
- `index.ts` now exports all 24 missions, so the scratch all-missions config is no longer needed: plain `vite build --outDir /mnt/nvme/tmp/dist-all` works.
- Compass `side` (friend/foe) set on 59 person markers across 22 mission files.
- Sound-cue captions: `src/audio/sound-captions.ts` plus hooks in `src/audio/mission-audio.ts` (script sounds, cutscene cues, `gun.fired`). Test: `tests/unit/audio-sound-captions.test.ts`.
- M12 `o-brook` now points at new marker `m-brook-east` (zone `z-brook-east`); bot re-run: M12 passes `o-pass-full` at 617.7 s.
- Short missions lengthened (user approved): M6, M21, M11, M19, M2 (worker report, my gate). Bot minutes in `docs/qa/jetson-pacing.md`: M6 15.2, M21 13.5, M2 10.8, M19 9.2, M11 about 11 to the last objective.
- M16: `m-lip` now points at `z-creek` (the real ambush trigger), switches to `m-circle-c` after the hit.
- Audio may not import the UI (ADR 0005 §7): captions go out through `MissionAudioOptions.soundCue`; the laptop passes `announceSoundCue` (request sent).
- Open for the laptop: SSH from the Jetson to the laptop times out on port 22 (ping works); the user was told what to enable.
COMMIT POINT: marker/side/caption/short-mission work after the merge. Build: green (final gate below). Suggested message: "feat(missions,audio): friend/foe compass marks, sound-cue captions, M12/M16 marker fixes, lengthen M2/M6/M11/M19/M21; test(jetson): pace bot loads all 24"
- Audio travel sound: new looping bed `snd-march-column` (boots on packed earth, kit) in `src/audio/sounds.ts`; M20 plays it from `tr-start` until the halt at `z-clash`. Oars (`boat.stroke`) and hooves (`horse.beat`) were already wired in `world-audio.ts`. M5 and M22 columns still to get it (M5 file is with a worker; M22 has no march leg).
- M13 net length about 10.6 min (gross 20.6 less 600 s of assists on the stalled NPC assault).
