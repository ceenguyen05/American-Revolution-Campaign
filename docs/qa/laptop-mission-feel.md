# Mission feel, all 24, laptop walk (L-49, 2026-12-17)

## How this was judged

Two passes, neither of them a human playthrough.

1. A model walk of every mission through the real mission runtime: a player who runs at 4.4 m/s,
   takes the first choice each time and hears every caption and cutscene at its real length. It
   gives legs, silent stretches and gaps with no objective. Horse and boat legs are priced at
   running speed, so their seconds are too high.
2. A look on Low (WebGL2, 960 x 540, headless or off screen) at the spawn and up to three objective
   markers in every mission. M2 was looked at much more closely.

Numbers are seconds or metres from those passes.

## Across many missions

| Problem | Where | Owner | State |
|---|---|---|---|
| Groups with a `characters` list draw faces from the group's base pool only, so members of the other characters stay grey capsules for the whole mission | M1, M2, M3, M7, M8, M9, M20, M21, M23 (table below) | Engine (`src/gameplay/npc/looks.ts`) | open |
| Walks with no objective and no compass pip | M5, M23, M22, M20, M21, M12, M24 | Data | asked (to-jetson) |
| Long stretches with no caption | M10, M14, M2, M23, M8, M15, M21, M13 | Data and audio | asked (to-jetson) |
| Checkpoint toast lay across the compass at 540p to 1080p | all | UI | fixed |
| Linen bundles read as white cubes | all that use `bundle` | Level | fixed |
| Camp fires drawn as iron braziers on legs | M15, M16, M18, M22 | Level | fixed |

Capsules, counted against the shipped pool manifests (M2 was checked on screen and matches):

| Mission | Group: capsules / members |
|---|---|
| M1 | `g-town` 4/8, `g-council` 2/6 |
| M2 | `g-passengers` 6/10, `g-buyers` 3/5, `g-sick` 2/4, `g-german` 5/10 |
| M3 | `g-family` 2/3 |
| M7 | `g-elm-crowd` 9/12, `g-crowd` 9/26, `g-tree` 8/16 |
| M8 | `g-crowd` 25/34, `g-witnesses` 2/5, `g-gallery` 10/14 |
| M9 | `g-street` 6/8, `g-shore` 15/20 |
| M20 | `g-webster` 7/14 |
| M21 | `g-prisoners` 4/14 |
| M23 | `g-crowd` 3/10 |

Cause: `LookBook.pickOf(group)` picks every member from `manifests.get(g.character)`, then the
dresser looks that head and outfit up in the member's own character manifest, finds neither and
leaves the man a capsule. The pick (and `allEntries`, for preload) has to be per member character.

## Ranked, worst first

| Rank | Mission | What a player meets | Action |
|---|---|---|---|
| 1 | M2 Below Deck | The whole family and all passengers stood on the weather deck, so the player began alone in an empty hold (fixed). Still: capsules for 6 of 10 passengers, passengers walk through the hull, a 112 s silent spell at the pump with no objective | Floor fixed; rest is engine and data |
| 2 | M8 King Street | Most of the crowd and gallery are capsules; about 100 s with no line at the spinning circle | Engine; data |
| 3 | M9 A Teapot Tonight | Most of the wharf crowd are capsules; very short (about 3.5 min) | Engine; data |
| 4 | M7 The Distributor | Half the crowd at the elm are capsules; about 2.5 min long | Engine; data |
| 5 | M5 The Flying Column | 344 m with no objective and no pip after the ford; two silent minutes on the march and retreat | Data |
| 6 | M10 Midnight Ride | Silent ride legs up to about 3 min; after the Concord road objective only optional ones remain | Data, audio |
| 7 | M24 Evacuation Day | The last walk (230 m to the gangway) has no objective; a failed column objective leaves nothing on screen | Data |
| 8 | M23 The Redoubts | 40 s with neither objective nor pip after falling in; a silent two-minute march | Data |
| 9 | M21 Kings Mountain | 170 s between objectives while climbing; prisoners partly capsules | Data (Jetson owns the file), engine |
| 10 | M22 Cowpens | 55 s with no objective before the line; mess fires were braziers (fixed) | Data |
| 11 | M20 Camden | 48 s with no objective once in line; half of Webster's men are capsules | Data, engine |
| 12 | M12 Bridge and Road | 35 s after joining Davis with a pip but no primary objective | Data |
| 13 | M14 The Night Crossing | About two minutes of rowing with no line | Data, audio |
| 14 | M13 Breed's Hill | About 50 s between the dig and the first assault with nothing to do | Data |
| 15 | M16 Oriskany | A minute between the hillside and the circle without an objective; camp braziers (fixed) | Data |
| 16 | M3 The Road South | By the manifest count two of your own family of three are capsules; the creek is a flat pale slab with hard ends seen from 20 m | Engine; art (water) |
| 17 | M1 The Walk | Town and council partly capsules; a quiet minute on the walk back to the fire | Engine; data |
| 18 | M15 Crossing the Ice | Quiet minute on the column march; otherwise always directed. Camp braziers (fixed) | Data |
| 19 | M4 Great Meadows | Two quiet minutes on the night march, which suits it; a line or two would help | Data |
| 20 | M11 The Green | About 2 min on a first-option run; check the other routes | Pacing bot |
| 21 | M6 Edge Hill | Short on a first-option run (about 2.5 min) | Pacing bot |
| 22 | M17 Bemis Heights | 45 s without a primary after the wheat field | Data, minor |
| 23 | M18 Winter Camp | Always directed; fire fixed | none |
| 24 | M19 The Hottest Day | Always directed; no gap worth a change | none |

No mission logged a page error or console error on load, and every one opened with its cutscene.

## Not covered

No mission was played to the end by hand; ends were judged from the runtime walk. Weapons, combat
feel and horse handling were not judged. Medium and above were not looked at.
