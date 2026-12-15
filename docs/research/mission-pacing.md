# Mission pacing audit (MD-15)

Static estimate of playing time for M1 to M24, made on 2026-12-11 from the mission data, the layouts' zone and marker positions and the engine's speeds. Nothing was run in a browser. The target is 8 to 15 minutes per mission (ADR 0007); each mission also carries its own narrower `targetMinutes`.

## How it was estimated

A temporary Vitest script (deleted afterwards) walked each mission's data as a player would, one route at a time, and counted time:

- **Intro, cutscenes, cards, stage and role switches** at their data lengths (a stage card 4.5 s, a role card 4 s, a scripted card 4 s unless it gives its own).
- **Dialogue** at `captionDurationMs` per caption, 600 ms plus 60 ms a character, at least 1.5 s. A trigger that waits on `done(dialogue)` waits that long.
- **Timers** at their data length. A trigger that waits on a timer waits for it.
- **Walking between consecutive stops** (the next zone centre or interact marker a condition names) as straight-line distance times a detour factor, at the engine's player speeds: walk 2.0 m/s, run 4.4 m/s (`src/physics/character.ts`). On a horse: the horse profile's gaits (walk 1.8, trot 3.8, canter 6.0, gallop 11.0 m/s). In a boat: the profile's slow, steady and hard paces (skiff 1.0, 2.0, 3.0; troop boat 1.3 at steady, 2.0 hard; Durham boat 1.1, 1.6). A boat route takes its path length over the pace.
- **Choices**: each node costs a decision time, then the option's actions run. Every mission was run five ways: the first option flagged `historical`, and options 1 to 4 at every node (nodes with fewer options take the last).
- **Two speeds.** *Fast* = run speed (4.4 m/s), detour 1.15, 4 s a choice, horse 8 m/s, boats at the hard pace. *Likely* = 3.2 m/s (a mix of walking and jogging), detour 1.3, 8 s a choice, horse 5.5 m/s (a canter), boats at the steady pace.
- **Only what the ending needs.** A first pass finds the chain of triggers and objectives the ending depends on; a second pass then skips optional stops (doors, bundles, wounded men) that are not on that chain. A player who does the optionals adds a few minutes.
- **What cannot be known statically** is assumed: a named NPC or group reaching a zone takes the distance from its spawn at 1.4 m/s (4 m/s mounted), at least 8 s and at most 150 s; a kill or a stat takes 25 s; a boat condition 5 s; a meter 60 s. The column "Assumed" counts these. A mission with a high count, or with a battle the engine plays out, can differ a lot from the figure.

So the "Likely" column is an **efficient player's floor**, not an average. Players read, look around, retry from a checkpoint and take optionals. The script docs' own time budgets (the "Design budget" column, from each doc's table) include that slack and are the better figure for the whole mission; this audit's value is in the relative size of the legs, the timers and the route spread.

## Table

| M | Mission | Own target (min) | Design budget (min) | Cutscene, card and intro (min) | Fast (min) | Likely (min) | Likely, all passing routes (min) | Assumed | Flags |
|---|---|---|---|---|---|---|---|---|---|
| 1 | The Walk | 10 to 12 | 11.5 | 3.4 | 8.6 | 10.7 | 10.0 to 10.7 | 2 | - |
| 2 | Below Deck | 12 to 15 | 12.8 | 2.5 | 5.3 | 7.2 | 5.5 to 7.2 | 0 | model under 8 |
| 3 | The Road South | 10 to 12 | 13.0 | 1.5 | 7.1 | 8.6 | 8.6 to 8.6 | 1 | - |
| 4 | Great Meadows | 12 to 15 | 14.3 | 3.2 | 9.7 | 11.3 | 11.2 to 11.3 | 0 | budget within 1 min of 15 |
| 5 | The Flying Column | 12 to 15 | 11.8 | 2.1 | 7.5 | 9.6 | 9.6 to 9.6 | 0 | - |
| 6 | Edge Hill | 12 to 15 | 12.1 | 3.5 | 6.6 | 6.8 | 6.8 to 6.8 | 0 | model under 8 |
| 7 | The Distributor | 10 to 12 | 12.5 | 1.7 | 2.1 | 3.6 | 3.2 to 3.6 | 1 | model under 8 |
| 8 | King Street | 12 to 15 | 13.3 | 1.5 | 6.3 | 7.6 | 7.5 to 8.0 | 1 | model under 8 |
| 9 | A Teapot Tonight | 12 to 15 | 13.3 | 3.5 | 6.8 | 10.1 | 8.2 to 10.1 | 0 | - |
| 10 | The Midnight Ride | 12 to 13 | 12.8 | 1.3 | 7.4 | 11.4 | 10.4 to 11.4 | 3 | - |
| 11 | The Green | 9 to 10 | 9.6 | 0.6 | 2.3 | 2.4 | 2.4 to 2.4 | 4 | model under 8 |
| 12 | The Bridge and the Road Back | 13 to 14 | 13.8 | 1.7 | 8.2 | 10.8 | 10.8 to 10.8 | 2 | - |
| 13 | Breed's Hill | 12 to 15 | 14.2 | 1.9 | 13.2 | 14.0 | 14.0 to 17.5 | 10 | longest route over 15; budget within 1 min of 15; NPC/combat waits assumed |
| 14 | Night Crossing | 12 to 14 | 14.4 | 1.3 | 7.8 | 12.7 | 11.8 to 12.7 | 0 | budget within 1 min of 15 |
| 15 | Crossing the Ice | 12 to 15 | 14.3 | 2.2 | 10.9 | 14.1 | 13.7 to 14.3 | 2 | budget within 1 min of 15 |
| 16 | Oriskany | 12 to 15 | 14.1 | 1.2 | 9.2 | 11.0 | 11.0 to 11.5 | 0 | budget within 1 min of 15 |
| 17 | Bemis Heights | 12 to 15 | 13.3 | 3.2 | 9.0 | 9.8 | 9.5 to 9.8 | 5 | NPC/combat waits assumed |
| 18 | Winter Camp | 10 to 13 | 12.1 | 1.5 | 5.5 | 6.0 | 6.0 to 6.0 | 0 | model under 8 |
| 19 | The Hottest Day | 10 to 13 | 11.1 | 3.3 | 10.2 | 10.5 | 10.5 to 10.7 | 3 | - |
| 20 | Camden | 10 to 12 | 11.3 | 2.4 | 8.5 | 10.7 | 10.7 to 10.7 | 4 | - |
| 21 | The Ridge | 10 to 12 | 11.4 | 2.6 | 8.1 | 9.1 | 9.0 to 9.2 | 3 | - |
| 22 | Cowpens | 10 to 12 | 11.8 | 3.2 | 11.5 | 13.2 | 12.9 to 13.2 | 5 | over own target; NPC/combat waits assumed |
| 23 | Redoubt 10 | 12 to 15 | 13.8 | 4.7 | 8.1 | 11.4 | 11.4 to 11.4 | 2 | - |
| 24 | Evacuation Day | 10 to 14 | 13.6 | 5.1 | 6.9 | 7.3 | 7.3 to 8.3 | 1 | model under 8 |

## Reading it

**Inside 8 to 15.** Every design budget is between 9.6 (M11) and 14.4 (M14) minutes. None is under 8 or over 15. M11 is the short one at 8.9 to 9.6 minutes and its doc budgets 10 to 11 with the optionals.

**Close to the 15-minute ceiling.** M4 (14.3), M13 (14.2), M14 (14.4), M15 (14.3) and M16 (14.1) budget within a minute of 15. A player who retries from a checkpoint or reads the History Notes mid-run will pass 15; that costs nothing in play, so it is not a defect. In the model M13 has a route that runs to 17.5 minutes (the longest of its five runs, with 10 assumed waits), and M15's likely route is 14.1 minutes with 2 minutes of fixed cutscene and card time. Options are in the Bug triage section of `docs/TASKS.md` (BT-19).

**Model well under the budget (under 8 likely).** M2, M6, M8, M18 and M24 come out at 6.0 to 7.6 minutes, and M7 and M11 at 3.6 and 2.4. Two causes:

1. Real-time NPC beats the model cannot see. M11's doc budget has a 98 s wait while Smith's vanguard walks up the road at 1.2 m/s, and the 18 s `t-huzza`; M7's crowd walks to the gate. The model's NPC walking times are rough, and where an NPC trigger has no distance to measure it costs 8 s.
2. Optional and exploratory time. M2, M6, M18 and M24 are largely dialogue and choice, and the budget counts the optionals (the child, the trade, the Weiser walk, the ladder).

None of these missions is short by design: each doc budgets 11.5 to 13.6 minutes (M11 9.6 to 11). They need a playtest read, not a data change.

**Missions where the model agrees with the budget (within 25 %).** M1, M4, M5, M9, M10, M12, M14, M15, M16, M19, M20, M21, M22 and M23.

**Over its own target.** M22 (Cowpens) is estimated at 13.2 minutes against its own 10 to 12 and a design budget of 11.8. It is inside the ADR range.

## Timers: distance against time

The model took each timer that fails an objective or the mission, found the zone the player must reach before it runs out, and measured the straight-line distance from where the player is when the timer starts.

| Mission | Timer | Result |
|---|---|---|
| M11 | `t-muster-limit` 150 s to `z-green` | 100 m: 26 s running, 65 s walking. Fair. |
| M14 | `t-last` 75 s to `z-last-boat` | 22 m: 6 s running, 14 s walking. Fair. |
| M20 | `t-cut` 300 s (was 170, BT-22) to `z-rally` | 410 m from the point the model started it; the script doc says about 290 m from the stand. 107 s running, 267 s walking with the detour factor. Fair at a run (doc: a runner 66 s, an assisted walk 120 s). A player who strolls fails. |
| M22 | `t-dragoons` 180 s (was 120, BT-22) to `z-hollow` | 208 m: 54 s running, 135 s walking with the detour factor (104 s straight at 2.0 m/s). The doc gives 65 s at a run and 90 s for the assisted walk. Fair at a run, tight at a walk. |
| M23 | `t-ten` 200 s (was 140, BT-22) to `z-work` | 248 m: 65 s running, 161 s walking with the detour factor (124 s straight). The doc gives a walk of about 86 s and a 25 s wait at the abatis. Fair at a run, tight at a walk. |

No timer is impossible, and none is unfair at a run. M20, M22 and M23 are tight if the player only walks; their docs say the margins are tuned for a fight on the way and are to be tuned in playtest. No data was changed. The mission flags that matter for fairness are the strain meters of M19 and M20 (heat and thirst cut the run speed up to a set share at full strain; see `src/gameplay/player/strain.ts`), which would make M20's timer tighter late in a run.

## Findings that are not about length

- **The historical option always passes (user ruling, 2026-12-11).** M1 `n-account` option `colony`, M16 `n-volley` option `run` and M18 `n-night` option `slip` used to end in a what-if that did not unlock the next mission; they now end in passes (`o-pass-heard` capped at B, `o-pass-run` and `o-pass-desert` capped at C). The table above was measured before the change: for M1, M16 and M18 its "Likely" column is the first route that passed then, a full play of the mission, not the historical route. The historical route of M16 (the flight) and of M18 (leaving in the night) is shorter than the figure shown, because it ends the mission early.
- **Routes that pass.** In every mission at least two of the five routes tried reach a pass; most reach three or four. The others end in a what-if or a fail on purpose (the dark options), or the model could not resolve them (M3 and M4 option 4: the endings come from fail conditions, which the model does not run).

## What was changed

Nothing in the mission data. No timer is unfair, no optional objective is out of reach and no mission is outside 8 to 15 by its design budget. The Bug triage section of `docs/TASKS.md` has BT-19 to BT-21: the missions near the ceiling, the historical-what-if flag, and the two missions the model cannot judge.
