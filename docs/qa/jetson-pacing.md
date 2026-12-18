# Jetson pacing and route read (walking bot)

2026-12-16. Every number here is **MODE_30W_ALL, Chrome 159 headless, WebGL2, Low, `?test=1` manual-step build** (all-missions scratch build on port 4281). Walk gait 2.0 m/s unless a row says run (4.4 m/s). Mission minutes are the runtime `elapsedSeconds` clock (it stops for cutscenes, cards and the choice freeze). Wall minutes are what the bot needed with the caption pace sped up (K=4 or 5), so they say nothing about player time. Spec: `tests/e2e/jetson/pace-bot.spec.ts` (`PACE=1`, `PACE_ONLY=<ids>`, `PACE_OUT`, `PACE_GAIT`, `PACE_K`, `PACE_PICKS`, `PACE_GOD`). Static marker check: `tests/e2e/jetson/tools/marker-check.mjs`. No mission data was changed.

## Method and limits

- The bot drives `__game.input` only (move, look, interact, jump), steers straight at the active marker, answers each choice card 1.5 s after it opens (the historical option, else the first), presses E when `level.offered` is an interact target, rows boats at the `steady` gear, and never fires. No pathfinding: it detours and jumps when blocked.
- It takes one main route per mission. Named routes and objective-to-coordinate hints (`ROUTES` in the spec) are listed in the table. Where a marker is not enough to finish a stage the hint is the only thing that moves the bot on, and that is itself a finding.
- Stall rules: 60 s of moving with no progress, or 150 s of waiting, logs position, objective and blocker, nudges the bot (8 m, then 20 m), and after two waiting stalls or three moving stalls gives up. "Assists" (injecting a missing zone entry for stuck NPC groups) are counted and their seconds subtracted.
- Calibration: M11 (fall-in, to-wall, carry) is 350.1 s at K=1 (wall 355.7 s) and 350.6 s at K=4. K does not change the mission clock. The laptop's 580 to 650 s for M11 came from teleported runs and is a floor for a different thing; the walked figure is 5.8 min with 132 s of that spent waiting at the Parker line for scripted column timers (no held cutscene time).
- Not driven: M10 (horse, scripted ride). It was played end to end by hand on 2026-12-14 (`docs/qa/jetson-playtest.md`). The bot cannot fire or avoid detection, so missions that need either end early or are marked "to the failure point".

## Results

Target is 8 to 15 min per mission. "min" = mission-clock minutes at the end shown. Timer margin is the smallest time left on a named fail timer along the run.

| Mission | Route | Ending / reached | Mission min | Wall min | Timer margin | Stalls | Verdict |
|---|---|---|---|---|---|---|---|
| M1 a1-the-walk | ford first, then home | pass o-pass-heard | 4.8 | 1.6 | t-dusk 252 s of 330; t-wait ends the wait at 90 s | 1 wait (party at ford) | Short (target 8 to 12). Going home before the ford loses the mission at 240 s (o-fail-lost) |
| M2 a1-below-deck | main | pass o-pass-contract | 4.2 | n/a | none | 1 (crowd at pump) | Short |
| M3 a1-road-south | main | not finished, bot stuck at camp 17 min | 17.2 | 3.7 | t-night 0 reached | gave up at camp | Progression gap: store never visited (see findings). Direct line estimate 6 to 8 min |
| M4 a2-great-meadows | main | pass o-pass-line grade S | 7.5 | n/a | none | 0 | Under target 12 to 15 by about 5 min. 623 m walked, 34 s held |
| M5 a2-monongahela | main + idleGoto to z-line | o-road done 6.1, rally 6.5, then stuck 15 min | 23.3 | 4.8 | t-break not a fail | gave up at m-rally | Marker bug (see findings). Estimate 10 to 11 min if the ford is passed |
| M6 a2-edge-hill | main | pass o-pass-ring | 2.8 | n/a | none | 0 | Far short (target 12 to 15) |
| M7 a3-distributor | A, B | o-fail-harmed at 450.7 s, tree stage never reached | 7.5+ | n/a | t-sheriff-wait 150 s unused | 0 | Fails at the stage change on every run (see findings) |
| M8 a3-king-street | main | o-fail-struck | 9.7 | n/a | none | 0 | On length to the failure; first segment 298 s walk to the circle |
| M9 a3-teapot | main | all flags to n4-done, then waiting | 12.6+ | n/a | none | 1 wait at end | Long enough, end not driven |
| M10 a3-lexington (horse) | not driven | n/a | n/a | n/a | n/a | n/a | Played by hand earlier |
| M11 a4-lexington-green | fall-in, to-wall, carry | pass, grade A | 5.8 | 1.6 at K=4 | t-muster-limit 150 s not an issue | 0 | Short (target 9 to 10). 132 s dead wait |
| M12 a4-north-bridge | hint to z-volley-line | bridge 3.1, st-meriam 3.9, stuck at Meriam's Corner 9.4 | 9.4+ | 2.3 | t-aftermath ok | 1 (o-brook marker 9 m short) | On target to that point. Without the hint the bot never leaves the marker 40 m past the volley line |
| M13 a4-breeds-hill | assists on | 4 assists (600 s wasted) then o-fail-taken | 20.2 gross, about 10.2 net | 4.8 | t-gate 27.4 s of 45; t-run (139.7 s for 335 m) cannot be won at a walk | 4 assists | NPC assault bug plus a run-only timer |
| M14 a4-night-crossing | main + idleGoto | o-cross done 11.7, o-fail-missed 13.3 | 13.3 to failure | 2.9 | t-last 0 (75 s) | 0 | Rowing alone is 8.8 min (527 s, 1.3 m/s). Mission length is on target. Respawn bug and guidance gap |
| M15 a5-trenton | main + idleGoto to z-outpost | crossing 5.3, column done 6.7, o-attack done 7.2, o-fail-broken | 7.4 to failure | 1.8 | t-march ran out as designed | 0 | Bot cannot fire; length unknown beyond 7.4 |
| M16 a5-oriskany | wander | scout done 4.6, then stuck at lip | 9.7 | 2.2 | none | gave up at m-lip | m-lip 43.5 m short of z-hill; column halts on the marker |
| M17 a5-bemis-heights | main | seg-back at 11.3, stalled at m-redoubt-in | 18.2 | n/a | none | gave up | Length fine, last stretch needs something the bot lacks |
| M18 a5-valley-forge | main | stalled at m-issue 3.4 m away (crowd) | 5.0 | n/a | none | gave up | Crowd blocks the 2.6 m reach |
| M19 a5-monmouth | main | pass o-pass-guns | 6.7 | n/a | timers all run to zero normally | 0 | Short (target 10 to 13) |
| M20 a6-camden | A | pass | 9.1 | n/a | t-cut 174 s of 300 | 0 | On target |
| M20 a6-camden | B (carry lieutenant) | pass | 10.3 | n/a | t-cut 98 s of 300 | 0 | On target. Without the hint the bot stood on m-second-brigade and t-cut expired at 704.8 s |
| M21 a6-kings-mountain | main | pass o-pass-ridge | 5.6 | n/a | none | 0 | Short (target 10 to 12) |
| M22 a6-cowpens | A (no optionals) | pass | 9.4 | n/a | t-dragoons 70.1 s of 180 | 1 (crowd, 8 m nudge) | On target |
| M22 a6-cowpens | B (wounded + runner, K=5) | pass | 9.9 | n/a | t-dragoons 44.4 s of 180 (59 s in an earlier run) | 0 | Tight with the wounded man; an earlier suspect run failed o-fail-ridden at 0.3 s |
| M23 a6-redoubts | A, hint to Redoubt 9 | seg-french at 5.1, o-r9 done 7.7 | 7.7 to the French segment's work | n/a | t-ten 154 to 184 s of 200 (easy); t-fr-ten 170 s, margin about 15 s at a walk (0.2 s in a slow run, failed) | gave up inside Redoubt 9 | Tight at a walk. The o-r9 marker sits 12.4 m short of z-r9-parapet. Several runs died at the parapet (o-fail-killed), bot cannot take cover |
| M24 a6-evacuation | main | pass o-pass-book | 9.4 | n/a | t-ship 40.9 s of 240 | 0 | On target, t-ship tight at a walk |

BT answers: BT-19 (near the 15 min ceiling): M4 7.5 min, M13 about 10 min net, M14 13.3 min to failure (about 14 to 15 with an ending), M15 7.4 min to failure, M16 9.7 min and stuck. None is over 15 min at a walk; M14 is the only one close. BT-22 timers: M20 t-cut is safe (98 s worst), M22 t-dragoons is the tight one (44 s with the wounded man), M23 t-ten is safe and t-fr-ten is tight. BT-21: M7 never gets past 7.5 min because of the fail at the stage change; M11 is 5.8 min walked, below the laptop's 580 to 650 s.

## Findings, most noticeable first

### 1. Progression blocked or lost (the player is stuck or fails with no cause)
1. **M7 a3-distributor**: `o-fail-harmed` fires at 450.7 s on every route and pick, on the same tick `o-letter` completes and stage `st-tree` loads. `fc-harm` checks that the household is in `z-safe` or the lane; right after the stage swap the household actors are not in the new stage. The tree stage is never reached.
2. **M12 a4-north-bridge**: `m-bridge` (116, 54) is 40 m past `z-volley-line` (75, 55, r 6). `o-march` only completes in the zone, so a player who follows the marker overshoots, stands on the marker and the mission waits for ever. A straight walk also leaves `z-march-lane` and sets `left-column`. Fix: place the marker in the zone and make `z-march-lane` forgiving of the straight line.
3. **M5 a2-monongahela**: after the retreat `o-rally` shows `m-rally` (-410, -150). The choice `n-rally` is started by `tr-river`, which needs the player inside `z-ford` (-290, 0, r 26). The straight line to the rally post passes 115 m south of the ford, so nothing ever happens. Fix: point `o-rally` at the ford first, or key the choice to `z-rally`. Also, between the river crossing at 40 s and `z-line`, no objective or marker points at the line (110, 0): the first 330 s have no pointer.
4. **M3 a1-road-south**: `o-camp` needs `n2-done`, which only the store trigger sets (`z-store` at (-30, -110)). The straight line from the ford to the camp misses it, the marker `m-store` is never shown, and the player waits at the camp for ever.
5. **M13 a4-breeds-hill**: assault groups `g-assault-2` and `g-assault-3` (`line-advance:m-redoubt-east`) halt at x about -22, 45 m short of the east wall, while their triggers need `z-band-2`, `z-open-3`, `z-wall-east`. Reproduced in three runs. Assault 1 only works because x = -22 is the edge of `z-band-1`.
6. **M14 a4-night-crossing**: after the gale leg `seg-calm` has no active objective and no marker for the boat (`tr-boat-2` needs the player in `z-boat-1`). After choosing `n-last` the player was seen still at the Manhattan landing, about (-349, -60), not at the segment spawn (362, 14); `t-last` (75 s) then expired. Check that the segment spawn is applied after a boat `leave` (engine) and add a marker.
7. **M15 a5-trenton**: `o-column` shows `m-road` at the road start and completes only on entering `z-outpost` (-20, -330). Nothing points there; the bot waited 20 min in two early runs.
8. **M16 a5-oriskany**: `m-lip` (45, 0) is 43.5 m from `z-hill` (110, -60, r 45); the column halts on the marker. Objectives with several places (`look-1/2/3` are E presses) list only the first marker.
9. **M23 a6-redoubts**: `m-r9-abatis` is 12.4 m short of `z-r9-parapet`; the bot stood at the marker and `t-fr-ten` failed. After `o-r9` completes in the French segment nothing points at the Redoubt 9 interior.
10. **M20 a6-camden**: `m-second-brigade` (-115, 0) is on the east edge of `z-road` (x -185 to -115). Standing on the marker does not complete `o-road`; `t-cut` ran out at 704.8 s.
11. **M17, M18**: M17 stalls at `m-redoubt-in` after seg-back (11.3 min); M18 `m-issue` is 3.4 m from the nearest reachable spot with a crowd in the way (reach is 2.6 m). Not diagnosed to the cause.

### 2. Timers
- **M13 `t-run` (139.7 s, 335 m to `z-west-edge`)** needs 2.4 m/s or more: a player who walks loses. Either lengthen it to about 190 s or flag the run prompt. `t-gate` is 27 s margin of 45.
- **M22 `t-dragoons` (180 s)**: 70 s margin alone, 44 s with the wounded man. Tight but fair; a slower pair (1.2 m/s) is why.
- **M23 `t-fr-ten` (170 s)**: about 15 s margin at a walk with the hint; the marker offset makes it worse without the hint. **`t-ten` (200 s)** never matters (154 s or more left).
- **M24 `t-ship` (240 s)**: 41 s margin at a walk.
- **M20 `t-cut` (300 s)**: never matters if the marker is fixed (98 s or more).
- **M1 `t-dusk`** (330 s, 252 s left) and **M14 `t-last`** (75 s, reachable only after the spawn bug) need no change.

### 3. Dead stretches over 60 s with nothing to do
- M11: 102 to 234 s at the Parker line (132 s) for the scripted column timers.
- M7: 40 to 190 s waiting for the `n-day` choice (`t-sheriff-wait`, 150 s) unless the optional elm and Sheriff objectives are taken; again 233 to 324 s at `m-safe`.
- M5: the walk from the ford to z-line (about 330 s) has no objective text or marker; M3 camp; M17 478 to 578 s.
- M14: after the gale, 240 s or more with no pointer; the crossing itself is 8.8 min of holding W and steering, the longest scripted stretch in the set.
- M13: walking 335 m to reach the first fight is about 2.7 min of walking with the east wall idle.

### 4. Markers wrong or inside zones' edges (static check plus confirmed in play)
Confirmed in play: M5, M12, M16, M20, M23, M3 (store). From `marker-check.mjs`, not all played: M10 O-P3 `m-larkin` 109.5 m out and O-O5 `m-trunk` 12.5 m; M11 `o-drum` `m-line` 1.5 m inside the edge, `o-musket` pickup marker 81.5 m out; M12 `o-brook` 9 m, `o-blanchard` 6.2 m, `o-davis` 40.7 m; M18 `o-farm` `m-farm` 69.2 m from `z-hut`; M19 `o-word` `m-wagons` 50.2 m. Some are deliberate waypoints; those with a single objective and a zone-based `completeWhen` are not.

### 5. NPCs stuck or idle
- M13: `peter-brown` never moves; assault groups halt short (above).
- M12: `laurie` and `wounded-regular` do not move for the whole run (stationary wounded, intended); column halts at the end of `p-column` (83 to 121 s still) while the player waits at `m-bridge`.
- M16: Herkimer's column halts for 272 s at the lip (x 49 to 56).
- M23: officers (`hamilton`, `gimat`, `laurens`, `sgt-lt`) and the French mates stand still for 200 to 300 s at the work (intended).

### 6. Choices at a bad moment
- M7: `n-day` waits on a 150 s timer with nothing to do. 
- M11: choices open while the bot is in the walk to the wall; no card blocked movement for long (hold 0).
- M14: `n-last` opens during the boat leave, which is probably what moves the respawn.
- No other card opened on top of a fail timer; M23 `n-inside` and M22 hollow cards open inside the timer windows but cost under 5 s.

### 7. Short missions (target 8 to 15)
M1 4.8, M2 4.2, M4 7.5, M6 2.8, M11 5.8, M19 6.7, M21 5.6 minutes walked. M6 at 2.8 min and M21 at 5.6 min are the furthest under. A first-time player is slower (reading, looking round), so add perhaps 30 to 50 percent, but M6 stays short.

## Open items
- M10 not driven (horse). M15 length beyond the attack, M16 past the lip, M3 and M7 endings, M12 after Meriam's Corner, and M17/M18 ends need a bot that fires and carries, or the laptop playing them.
- The M23 and M13 runs used a non-firing bot, so the parapet deaths are a bot artifact unless a human finds the same.
- K affects only caption pace; two browsers at once dropped fps to 10 to 13 and changed caption timing, so all kept records were run singly.

## Re-run after the 2026-12-17 data fixes (MODE_30W_ALL, Chrome 159 headless, WebGL2, Low, walk gait, caption speed x4)
Build: all 24 missions from `src/missions/data/index.ts` (the scratch all-missions config is no longer needed). The spec now loads every exported mission.

| Mission | Result | Mission minutes | Note |
|---|---|---|---|
| M3 a1-road-south | pass `o-pass-bond` | 6.5 | was stuck at camp for 17 min |
| M5 a2-monongahela | pass `o-pass-rally` | 9.5 | was stuck 23 min; `o-road` now reads "March to the head of the column" |
| M7 a3-distributor | pass `o-pass-oath`, two routes | 8.5 and 9.6 | failed at 450 s on every run before (`fc-harm`) |
| M12 a4-north-bridge | pass `o-pass-full` | 10.3 | `o-brook` now points at `m-brook-east`; was stuck at Meriam's Corner |
| M13 a4-breeds-hill | pass `o-pass-full` | 20.6 | 4 stalls inside; run-only `t-run` now 190 s. Over the 15 min ceiling at a walking bot with stalls; net length still to be read |
| M15 a5-trenton | killed at 7.8 min | 7.8 | non-firing bot is shot at the outpost; as before, not a data fault |
| M16 a5-oriskany | not finished | 7.4 and counting | `m-lip` now points at the creek (`z-creek`), the real ambush trigger; the bot still waits 150 s on each `m-look` press (offered, then slow to register). Looks like a bot press issue; not yet confirmed by a player |
| M20 a6-camden | pass `o-pass-rally`, two routes | 9.4 and 10.6 | |
| M23 a6-redoubts | killed at 3.8 min | 3.8 | non-firing bot dies at the parapet, as in the first read |

Real finding from this round: in M16 the ambush needs the player at `z-creek` (-40, 0), 85 m past `z-lip`, so the first `m-lip` marker pointed at the wrong place twice (at the old lip, then at the hill).

## Short missions after the added beats (same setup; bot walks, caption speed x4)
| Mission | Before | After (bot) | Outcome | Note |
|---|---|---|---|---|
| M6 a2-edge-hill | 2.8 min | 15.2 min | pass `o-pass-ring` | At the 15 min ceiling for a walking bot; a player who skips nothing is the long case |
| M21 a6-kings-mountain | 5.6 min | 13.5 min | pass `o-pass-ridge` | |
| M2 a1-below-deck | 4.2 min | 10.8 min | pass `o-pass-contract` | 1 stall (150 s wait) inside |
| M19 a5-monmouth | about 5 min | 9.2 min | pass `o-pass-guns` | |
| M11 a4-lexington-green | about 3 to 4 min | 11.1 min to `o-collect` | not finished | Bot artifact: `o-collect` keeps `m-lots` as its marker after the lots are done; the pip a player sees moves to `m-rally`, the bot follows the objective's marker only |
| M18 a5-valley-forge | n/a | 5 min, stalled | no ending | Known: crowd at `m-issue` (engine side, in to-laptop.md) |

M13 net length: 1235.8 s gross includes 600 s the bot spent waiting on three NPC assault groups that halt short (the engine-side ask in `docs/requests/to-laptop.md`, 4 assists). Net about 10.6 min, inside the 8 to 15 target.
