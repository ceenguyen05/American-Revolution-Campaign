# Jetson play-test, M10 to M12 and a load sweep of M13 to M24 (2026-12-14)

Owner: QA worker. Machine: Jetson AGX Xavier, 8 cores. Browser: ARM64 Chrome headless on the Tegra GPU
(`--use-angle=gl-egl`, WebGL2, preset Low, 1280x720, internal 960x540). WebGPU is software only here, so
every number is WebGL2.

**Power mode.** Runs finished before about 14:01 were in `MODE_30W_ALL`; the user switched to `MAXN` at
about 14:01 and every later run is MAXN. Each number below carries its mode. Other workers were building
and running tests on the same machine the whole time (load average 8 to 18), so every fps figure is a
floor, not a clean reading.

## How it was driven

A private build (`vite build --outDir /mnt/nvme/tmp/dist-qa`, port 4304), `?mission=<id>&test=1&preset=low`,
a scripted autopilot in the page (walk, ride, press E, answer choices through `__mission.choose`, one sim
step per real frame times a speed factor, captions sped up with `?captionSpeed`). The autopilot is under
`/mnt/nvme/tmp/qa` and is not part of the repo. Screenshots: `/mnt/nvme/tmp/qa/shots` (66 files, not
committed). The mission clock waits for the loading screen, so the harness waits for `awaitingReveal` to
clear first.

## Outcomes

| Mission | Route | Result | Sim time | Console |
| --- | --- | --- | --- | --- |
| M10 `a4-midnight-ride` | all five stages, choices east-slow, wheel, doors, wait, bluff | `o-pass-full`, after the marker fix below | about 23 min with the slow harness legs | no errors; warnings only the headless "No available adapters" (WebGPU probe) and one `glGetProgramiv` warning at the trunk beat |
| M11 `a4-lexington-green` | fall-in, to-wall, carry | `pass-bearer`, grade A, score 88 | 8:01 | no errors |
| M11 | fall-in never reached (walked in a straight line into a wall) | `fail-late` as designed | 3:45 | n/a |
| M12 `a4-north-bridge` | press, hold, water, careful, fall-in | `o-pass-full` | 8:42 | no errors |

M10 was played in legs from checkpoints (`cp-boat`, `cp-landing`, `cp-ride`, `cp-neck`, `cp-lex`,
`cp-patrol`); each leg was also reached from the previous one by play at least once, and the restore
path works at every checkpoint tried.

## Bugs found and fixed

| ID | Where | Finding | Fix |
| --- | --- | --- | --- |
| QA-01 | M10 trunk beat | `m-chamber` (83, -99.5) and `m-trunk` (88.5, -99.5) were 3 m inside the Buckman Tavern collider (the kit box, with forecourt and ell, reaches 9.5 m north of the tavern's centre, not 4.5 m; the box grew in the ART-33 repack). The player is stopped at z -102.8 and the interact reach is 2.6 m, so **neither could be used**. The three endings that need `done(k-trunk)` (`o-pass-full`, `o-pass-alone`, `o-pass-stayed` through `tr-trunk-arrive`) could not be reached after the Lowell beat. | Markers and the two layout props moved to z -104, 1.5 m off the box on the Green side: `src/missions/data/m10-midnight-ride.ts`, `src/level/layouts/midnight-ride-s2.ts`. Replayed: chamber and trunk offered, `o-pass-full` reached. |
| QA-02 | M11 | `elder` spawned 2.8 m inside the Buckman Tavern collider (an NPC in a wall). | Spawn (147, -66) to (145, -62). |
| QA-03 | M8 | `shipmate` spawned 0.2 m inside a townhouse collider. | (196, -70) to (196, -71.5). |
| QA-04 | M11, M12 | A wounded man told `follow:player` was never released, so he kept walking beside the player, capping the pace, for the rest of the mission (M11 `neighbour` after the carry, M12 `blanchard` after the wall). | `onComplete: behave(..., 'idle')` on `o-wounded` and `o-blanchard`. The same scan over all 24 missions found `wounded-regular` and `pte-roberts` (M12) and `hess-comrade` (M15) with no release; these end the mission or the segment soon after, left as is (report only). |
| QA-05 | Outcome screen, every mission | A fail condition's message often repeats the outcome summary with a few words more ("The column reached the Green before you did, and the company formed without you." then the same sentence again in italics). Seen on the M11 late fail; a scan of all 24 missions found about 45 fail conditions whose message shares 60 percent or more of its words with the summary. | `outcomeText` in `src/ui/mission/outcome-model.ts`: when 60 percent of the shorter text's words are in the longer, only the longer shows. Unit test added. |
| QA-06 | Title, Play in a browser with no WebGL2 (Firefox on this Jetson) | The boot threw `this.gl is null` and the player got "Mission could not start" with a Retry that could never work. | `src/app/draw-support.ts` (lazy, 0.8 kB) asks for WebGL2 or a WebGPU adapter before the boot; `showCannotDraw` in `src/ui/front/start-failed.ts` says the browser cannot draw the game and to try another browser with graphics acceleration, with Back only. Unit test and e2e (`start-failed.spec.ts`) added. Main chunk 29.26 kB (was 29.27). |

## Triage table items

| ID | Result |
| --- | --- |
| BT-05 (M12 `voice-road` in a wall) | Closed earlier (house moved, BT-L32-01). The all-missions scan below finds no actor inside a house collider in M12. |
| BT-06 (long single-sentence captions M11 and M12) | Seen in play: three lines at the caption width, readable, no clipping. Accept. |
| BT-L30-05 (first checkpoint missing) | Not reproduced; the saved path is as BT-L31-02 describes. `cp-start` exists at the start of M10 (event `O-P1`). |
| BT-22 (fail timers M20, M22, M23) | Not played (M13 to M24 are not in the released build). Only loaded; see below. Still open. |
| BT-L35-04 (M15 `mergeGeometries` errors) | **Not seen** in a Trenton load (`a5-trenton`), nor in the other 11 missions of the sweep: no error and no mergeAttributes/uv warning in the console. Dressed men 12 at 2.5 s, merged meshes fine. Close unless it comes back. |

## Overlapping captions

The caption model allows two lines at once by design (ADR 0012 S-51). Measured with the autopilot:

- M10: none over the run.
- M11: 0.5 s at the line-up (`Close up there!` over `Form on me`) and 2.2 s at `n-disperse` (`The wall!` over `Soldiers, don't fire!`). Short, fine.
- M12: 3.0 s at the step-off (`Now, then, while the smoke...` over the fife line, then over `Slow step`), 2.7 s and 2.0 s in the Brooks Hill beat. Three lines at the step-off is two slots plus the third arriving as the first leaves; readable.

## Stuck spots and reach checks

- M10: none after QA-01. Walked, rode and used the friend, door, boat, Larkin horse, Hall, householder, woman, Clarke bundles, chamber and trunk. Mounting and dismounting worked. The Bay Road east of x 200 is walled on both sides (z -126 and -104) and the Clarke lane leaves it west of x 200; a rider who starts at the east end (500, -133) is north of the north wall and rides straight to the house. An early run that steered a straight line from inside the walled stretch stopped against the wall: by design, not a bug.
- M10 intro: the first harness walk to the boat from the door crossed patrol 1 and ended in `o-fail-street` (second patrol sighting inside 90 s); the route west of both patrol loops avoids it.
- M11, M12: no stuck points. Walking is blocked at the stone walls by the first collision (the autopilot hops once); a player jumps them.
- All-missions scan (points inside a placed building's collider box, all 24 missions, 211 kit boxes, using the current pack bounding boxes): after the fixes above the list is M4 `m-store` (2.2 m deep, the crib is the storehouse; reachable at the edge, a unit test pins the marker within 1 m of the crib), M7 `m-coach` (2.4 m, already BT-29, compass off), M10 `m-steeple` and M11 `m-meetinghouse` (look-at points, compass off), M14 `m-gun-mud` (0.5 m, compass off), **M15 `m-potts` 1.3 m and `m-church` 0.7 m inside Delaware frame house and church boxes** (M15 layout is not mine; check they are interact targets).

## Frames per second and draws (Low, WebGL2, headless Chrome)

Idle frame rate over 3 s at the named point, no sim stepping during the sample. "30W" is `MODE_30W_ALL`.

| Mission and point | Mode | fps | draw calls | triangles |
| --- | --- | --- | --- | --- |
| M11 spawn | 30W | 8.7 | 355 | 802k |
| M11 choice card (n-drum) | 30W | 13.9 | 312 | 682k |
| M11 at Parker's line | 30W | 16.2 | 47 | 332k |
| M11 at the wall | 30W | 10.6 | 194 | 450k |
| M11 march (after the volley) | 30W | 26.4 | 120 | 413k |
| M10 boat leg | 30W | 24.8 | 100 | 313k |
| M10 Charlestown landing | 30W | 44.4 | 48 | 195k |
| M10 Neck, Medford (second run) | MAXN | 30.5, 51.7 | 78, 109 | 305k, 265k |
| M10 Menotomy, Lexington road, coda | MAXN | 44.6, 49.6, 45.7 | 123, 80, 100 | 299k, 243k, 292k |
| M12 spawn, file | MAXN | 25.8, 23.6 | 313, 300 | 544k, 683k |
| M12 causeway volley | MAXN | 59.5 | 84 | 342k |
| M12 Meriam's Corner, Brooks Hill, Percy | MAXN | 36.6, 60, 49.4 | 216, 63, 65 | 517k, 291k, 217k |

The worst points are the first frame of a town mission with the whole crowd in view: M11 spawn
(355 draws, 802k triangles) and M12 spawn (313 draws, 544k). The 30W figures were taken with the machine
fully loaded by other builds, so M11 should be read again on MAXN.

Sweep of the first stage of M13 to M24, 2.5 s after the reveal, MAXN:

| Mission | fps | draws | triangles | dressed men (cap 48) | Notes |
| --- | --- | --- | --- | --- | --- |
| M13 `a4-breeds-hill` | 36.1 | 177 | 406k | 35 | clean |
| M14 `a4-night-crossing` | 45.9 | 134 | 371k | 37 | clean |
| M15 `a5-trenton` | 17.6 | 458 | 684k | 12 (still dressing) | clean; the slowest; draws over the 400 Low budget |
| M16 `a5-oriskany` | 42.9 | 216 | 420k | 27 | clean; player spawns at y -2.4 (ravine floor, expected) |
| M17 `a5-bemis-heights` | 31.1 | 336 | 590k | 26 | clean |
| M18 `a5-valley-forge` | 45.1 | 191 | 396k | 20 | clean |
| M19 `a5-monmouth` | 52.4 | 193 | 420k | 24 | clean |
| M20 `a6-camden` | 15.7 | 256 | 694k | 20 | clean; a dressed man in the left of the first frame has no lower legs (see below) |
| M21 `a6-kings-mountain` | 31.6 | 223 | 498k | 47 | clean |
| M22 `a6-cowpens` | 50.5 | 119 | 288k | 10 | clean |
| M23 `a6-redoubts` | 17.2 | 376 | 519k | 28 | clean |
| M24 `a6-evacuation` | 15.4 | 277 | 417k | 23 | clean; far buildings read as flat grey silhouettes (BT-L40-01) |

All 12 loaded (probe 9 to 15 s, reveal 10 to 18 s after navigation, MAXN) with no console error, no failed
request and no HTTP 4xx. The sweep used a throwaway build that also exports M13 to M24
(`/mnt/nvme/tmp/qa/vite.all.config.mjs`, a plugin that redirects `../missions/data`); the repo's
`data/index.ts` still exports only M10 to M12 (ADR 0014).

Load times for M10 to M12 on the released build: probe (scene up) 28 to 31 s with a cold cache under the
30W and heavy-load runs, 14 to 18 s on MAXN; the reveal waits another 12 to 24 s for the dressed crowd.

## Open and not done

- M13 to M24 were only loaded, not played (BT-22 timer tuning, M15 and M19 layouts untouched). They are not in the released build.
- A dressed man standing at the edge of the first frame in M15 (left) and M20 (left) shows no lower legs: the body ends at the knees, which looks like a man floating. Likely the stand-in legs (`placeholder-legs.ts`) not yet attached when the first frame is drawn. Engine to check; the frame is seconds old.
- fps below 30 at the M15, M20, M23, M24 first frames and at the M11 and M12 spawns on a loaded MAXN machine. Stage draws (M15 458) exceed the 400-draw Low budget. Engine/Art.
- `tests/e2e/npc-crowd.spec.ts:259` now expects the Low cap (48 dressed of 79). Its fps assertion (greater than 30 on the S-24 layout) failed at 26.1 on a loaded MAXN machine with 48 dressed, 120 draws on the first read; it is a real performance miss, not a stale expectation.
- The first-person walk into an NPC reaches 0.01 m: the player walks into a standing man (the friend at Old North) with no push-back. Collision between the player and idle NPCs is absent or very soft. Engine to confirm intended.

## Caption reads BT-03, BT-04, BT-06 (Jetson, 2026-12-16)

Read from the data and the engine rule in `src/missions/captions.ts` (600 ms plus 60 ms per character, at least 1.5 s, divided by caption speed; two lines stack at most). Not yet confirmed by eye.

- **BT-03 (M11, `d-pitcairn-hold` over `d-walk`, `d-wall`, `d-froze`): reads fine at normal speed.** `d-walk` runs about 2.9 s and `d-pitcairn-hold` about 4.4 s. Both sit in the two-line stack for the first 2.9 s, so a whisper and a shout share the screen, but `t-shot` fires at 5 to 6 s and `d-shot` line 1 (about 2.8 s) arrives after Pitcairn has cleared. It would get muddy only at a caption speed near 0.5. No data change.
- **BT-04 (M10, `d-stuck` against the tail of `d-wheel`): tight but fine.** `d-wheel` is about 4.4 s. The officer starts about 45 m from the clay pond edge and gallops at 11.5 m/s (`npc-tuning.ts`), so `d-stuck` lands at about 4 to 5 s, at or just after the end of `d-wheel`. The stack holds both if it lands early. Worth one measured run once the pacing bot covers M10.
- **BT-06 (M11 `d-intro[1]`, `d-roll-call[0]`, M12 `d-road[1]`, `d-menotomy[1]`): dense but not muddy.** Each is 151 to 169 characters, about 9.7 to 10.7 s, which is about 16 characters a second, the top of the comfortable subtitle range. Nothing else is queued behind them in the data I read. If the laptop wants them easier, split the sentence at the quote (the split stays at 210 by decision, so no change is asked).
