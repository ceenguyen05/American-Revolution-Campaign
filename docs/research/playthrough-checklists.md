# Real-GPU playthrough checklists, M1 to M24

For the headed (parked off-screen) or manual playthroughs on a real GPU. One section per mission: the playable slice first (M10, M11, M12), then M13 to M24 in campaign order, then M1 to M9 (Acts I to III, written and tested but not yet exported). Generated from the mission data on 2026-12-11, after the MD-14 to MD-18 changes (caption splits, MD-16 timer values, the M11 aftermath caption), so the numbers match what the game now holds. Nothing here was run in a browser.

## How to use a checklist

- **Start.** The spawn is in map metres from the crop centre (+x east, -z north), with the heading in degrees (0 = north, clockwise). The intro plays first and cannot be skipped on a first run; the length is given.
- **Objectives.** The marker name is the one on the compass and the HUD. "From the last point" is the straight-line distance from the previous primary objective's marker (or from the spawn or stage spawn for the first). Walk is 2.0 m/s, run 4.4 m/s; on a horse the gaits are walk 1.8, trot 3.8, canter 6.0, gallop 11.0 m/s; boats 1.0 to 3.0 m/s depending on the hull and pace. Optional objectives show their marker only. Objectives with no marker or zone in the data show a dash.
- **Beats.** The list follows the trigger order in the data, which is close to the order they fire. Seconds are the caption time at normal caption speed (600 ms plus 60 ms a character, at least 1.5 s a line; a trigger that plays two dialogues shows them in two stacked slots), the cutscene length, or the timer length. Timers are in seconds and are the values after MD-16, where a caption now finishes before the next timer-driven one starts. Check that a card or cutscene does not cut a caption off.
- **Choices.** An asterisk marks the option the sources support as the likeliest reading (`historical: true`). The card also times out to the "Hesitate" line (the timer setting in Settings; off if the player turned it off). Take the starred option at every node for the main route and check the grade; then take a dark option once per mission to see the what-if ending.
- **Outcomes.** Every outcome is listed with its kind. Pass endings unlock the next mission. A what-if shows the ending card and still counts as a discovered branch but does not unlock. Since the user's ruling of 2026-12-11 ("historical always passes") the starred option always ends in a pass: M1 `n-account` `colony` (capped at B), M16 `n-volley` `run` and M18 `n-night` `slip` (capped at C) end the mission early with a pass and unlock the next mission.
- **After a pass.** M10 and M11 unlock the next slice mission. M12's next mission, M13, shows "In production" until the data is exported into `src/missions/data/index.ts`; the same holds for every mission after it. Until then the checklists for M13 to M24 are for a build with that export, or for the test harness.
- **Timers that fail the mission.** M11 `t-muster-limit` 150 s to reach the Green, M14 `t-last` 75 s, M20 `t-cut` 300 s, M22 `t-dragoons` 180 s, M23 `t-ten` 200 s (retuned under BT-22; J-5 re-checked the distances on 2026-12-16 and left them). All are fair at a run, and a plain walk (2.0 m/s, or about 1.5 m/s when paired with a wounded man) also passes with margin (docs/research/mission-pacing.md).
- **Things to look at on every mission.** The caption band never shows more than two stacked slots; a caption never runs past a cutscene's last shot; the compass marker for the active objective is where the table says; the save after a pass records the grade and the outcome; the select screen's History Notes open for the mission.

---

## M10 The Midnight Ride

April 18, 1775, about ten at night. Boston. Role: Paul Revere, silversmith and express rider. Target 12 to 13 min. Id `a4-midnight-ride`.

- **Start.** Map `set-04-boston-m1` (820 x 1170 m), spawn (240, 385) facing 90 degrees. Intro `c-intro` 49 s, then play begins. Start hour 22, clear.
- **Stage `s-ride`.** Map `set-05-lexington-m2` (1030 x 1206 m), spawn (460, 445).
- **Segment `seg-neck`.** Spawn (460, 445), mounted.
- **Segment `seg-medford`.** Spawn (140, 445), mounted.
- **Segment `seg-menotomy`.** Spawn (-200, 445), mounted.
- **Segment `seg-lexington`.** Spawn (500, -133), mounted.
- **Segment `seg-coda`.** Spawn (20, -122), mounted.
- **Segment `seg-trunk`.** Spawn (60, -55).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `O-P1` Reach the boat | primary, at start | `m-boat` (230, 25) | 360 |
| `O-P2` Cross the Charles unhailed | primary | `m-landing` (-130, -345) | 516 |
| `O-P3` Get Larkin's horse, and ride out of Charlestown | primary | `m-larkin` (-260, -415) | 148 |
| `O-P4` Get through the Neck to the Mystic road | primary | `m-r1-exit` (215, 445) | 245 (on s-ride) |
| `O-R2` Ride on through Medford | primary | `m-r2-exit` (-135, 445) | 350 (on s-ride) |
| `O-R3` Ride the Bay Road to Lexington | primary | `m-r3-exit` (-475, 445) | 340 (on s-ride) |
| `O-R4` Ride west on the Concord road | primary | `m-concord-road` (-300, -125) | 596 (on s-ride) |
| `O-P5` Warn Hancock and Adams | primary | `m-clarke` (335, -413) | 697 (on s-ride) |
| `O-O1` Confirm the signal with Conant | optional | - | - |
| `O-O2` Rouse the Medford captain | optional | `m-hall-door` (35, 420) | optional (on s-ride) |
| `O-O3` Alert three houses on the road | optional | - | - |
| `O-O4` Help the Clarke household move valuables | optional | `m-cart` (325, -413) | optional (on s-ride) |
| `O-O5` Carry Hancock's trunk | optional | `m-trunk` (89, -100) | optional (on s-ride) |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-friend` `a-signal` 8 s
- `tr-boots` `a-boots` 3 s
- `tr-wharf` `a-sailors` 5 s
- `tr-ch-a-first` timer `t-ch-a` 90 s; `a-challenge` 10 s
- `tr-ch-a-second` `a-held` 4 s
- `tr-ch-b-first` timer `t-ch-b` 90 s; `a-challenge` 10 s
- `tr-ch-b-second` `a-held` 4 s
- `tr-crossing-talk` `b-start` 6 s
- `tr-n1-sight` `b-lantern` 3 s
- `tr-n1-ask` **choice `n1-somerset`**
- `tr-end-irons` **end `o-wi-irons`**
- `tr-hail-2` `b-second-hail` 2 s
- `tr-landing-conant` `c-conant` 8 s
- `tr-larkin` `c-larkin` 14 s
- `tr-larkin-gone` `c-larkin-gone` 16 s
- `tr-neck-sight` `d-sight` 4 s
- `tr-neck-ask` **choice `n2-neck`**
- `tr-pond` `d-stuck` 3 s
- `tr-end-nowarning` **end `o-wi-nowarning`**
- `tr-end-informer` **end `o-wi-informer`**
- `tr-fork` **choice `n3-doors`**
- `tr-door-hall` `e-hall` 14 s
- `tr-door-householder` `e-householder` 9 s
- `tr-door-woman` `e-woman` 6 s
- `tr-r2-exit` **role `seg-menotomy`**
- `tr-r3-exit` **role `seg-lexington`**
- `tr-clarke` `g-arrival` 32 s
- `tr-dawes-here` `h-dawes` 8 s
- `tr-coda-start` **role `seg-coda`**
- `tr-alone-go` **role `seg-coda`**
- `tr-stay-go` **role `seg-trunk`**
- `tr-prescott` `j-prescott` 11 s
- `tr-pasture` **cutscene `c-capture`** 9 s; **choice `n5-mitchell`**
- `tr-end-stores` **end `o-wi-stores`**
- `tr-release` `j-release` 15 s
- `tr-release-done` **role `seg-trunk`**
- `tr-trunk-start` `k-lowell` 7 s
- `tr-chamber` **cutscene `c-chamber`** 6 s; `k-trunk` 3 s
- `tr-trunk-arrive` timer `t-end` 2 s
- `tr-end-full` **end `o-pass-full`**
- `tr-end-alone` **end `o-pass-alone`**
- `tr-end-stayed` **end `o-pass-stayed`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n1-somerset`: The Somerset's watch boat swings a lantern across the water ahead. Options: `east-slow`* (heroic), `row-hard` (neutral), `turn-back` (dark), `ask-pass` (dark). Hesitate: You drifted toward the ship and drew a hail.
- `n2-neck`: Two horsemen wait under a tree on the road ahead. One has seen you. Options: `wheel`* (heroic), `wait` (neutral), `turn-back` (dark), `inform` (dark). Hesitate: You froze, and the second officer closed the road.
- `n3-doors`: The Mystic road meets the Medford road at the bridge. Hall's house stands on the left. Options: `doors`* (heroic), `straight` (neutral), `stranger` (dark), `boy` (neutral). Hesitate: You rode straight through; the road stayed dark.
- `n4-lexington`: Hancock and Adams know. Dawes has not come. Options: `wait`* (heroic), `alone` (neutral), `stay` (neutral), `argue` (dark). Hesitate: Munroe nudged you inside to wait for Dawes.
- `n5-mitchell`: Major Mitchell wants your answer. A pistol is at your head. Options: `bluff`* (heroic), `silent` (neutral), `lie` (dark), `stores` (dark). Hesitate: You hesitated, and the pistol came up.

**Fail conditions:** `f1-hailed` to `o-fail-hailed`, `f2-street` to `o-fail-street`, `f3-neck` to `o-fail-neck`.

**Outcomes to verify:**

- `o-pass-full` (pass): The Warning Delivered
- `o-pass-alone` (pass, cap A): Alone on the Concord Road
- `o-pass-stayed` (pass, cap B): The Guard at Lexington
- `o-fail-hailed` (fail): Taken off the River
- `o-fail-street` (fail): Held in the North End
- `o-fail-neck` (fail): Taken at the Neck
- `o-wi-irons` (whatif): Revere in Irons
- `o-wi-nowarning` (whatif): No Warning
- `o-wi-informer` (whatif): The Informer
- `o-wi-stores` (whatif): The Stores Given Up

**After a pass:** the select screen shows M11 The Green as Ready; the saved best grade for this mission is set.

---

## M11 The Green

April 19, 1775, about half past four in the morning. Lexington Green. Role: A Lexington militiaman (composite). Target 9 to 10 min. Id `a4-lexington-green`.

- **Start.** Map `set-05-lexington-m2` (1030 x 890 m), spawn (144, -62) facing 250 degrees. Intro `c-intro` 38 s, then play begins. Start hour 4.5, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-drum` Answer the drum and take your place in Captain Parker's company. | primary, at start | `m-line` (42, -2) | 118 |
| `o-hold` Hold your place and keep your fire until Captain Parker gives the word. | primary | `m-line` (42, -2) | 0 |
| `o-clear` Get clear of the Green alive. | primary | `m-wall` (60, -48) | 49 |
| `o-rally` Rejoin Captain Parker's company at the tavern. | primary | `m-rally` (128, -46) | 68 |
| `o-wounded` Carry a wounded neighbor off the Green. | optional | `m-aid` (100, -32) | optional |
| `o-musket` Bring a fallen man's musket off the Green. | optional | `m-musket` (40, -9) | optional |
| `o-roll` Take the company roll from the bench and keep it for Sergeant Munroe. | optional | `m-roll` (150, -60) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-tavern` 21 s; timer `t-bowman-run` 56 s; timer `t-bowman` 70 s
- `tr-bowman` `d-bowman` 7 s
- `tr-a1` **choice `n-drum`**
- `tr-a1-after` timer `t-column` 25 s; timer `t-muster-limit` 150 s
- `tr-sleepers` `d-roused` 3 s
- `tr-column` `d-column-1` 9 s
- `tr-sight` `d-column-2` 3 s
- `tr-contact` `d-contact` 6 s
- `tr-disperse` **choice `n-disperse`**
- `tr-early-fire` **cutscene `c-first-shot`** 10 s; **end `whatif-first-shot`**
- `tr-shot` `d-shot` 14 s; timer `t-volley` 3.3 s
- `tr-volley` timer `t-after` 6.7 s
- `tr-after` **choice `n-after`**
- `tr-ceasefire` `d-ceasefire` 8 s; timer `t-drum` 5.6 s; timer `t-huzza` 12 s
- `tr-huzza` `d-huzza` 6 s; timer `t-march` 8 s
- `tr-rally-a` `d-rally-roll` 7 s
- `tr-rally-b` `d-rally-noroll` 8 s
- `tr-roll-call` `d-roll-call` 44 s
- `tr-end-bearer` **end `pass-bearer`**
- `tr-end-wall` **end `pass-wall`**
- `tr-end-company` **end `pass-company`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-drum`: The drum is beating on the Green. Bowman says the column is half a mile off. Options: `fall-in`* (heroic), `tavern-door` (neutral), `rouse` (neutral), `slip-home` (dark). Hesitate: You hesitated at the door while the drum went on beating.
- `n-disperse`: Pitcairn has ridden up. Parker orders the company to disperse and not to fire. Options: `walk-off`* (heroic), `to-wall` (neutral), `raise-musket` (dark), `lay-down` (dark). Hesitate: You froze for a breath and the moment passed.
- `n-after`: Men are down on the Green. The regulars are loading, and some are chasing the militia toward the walls. Options: `carry` (heroic), `fall-back`* (heroic), `cover` (neutral), `from-wall` (dark). Hesitate: You stood stunned while the Green emptied around you.

**Fail conditions:** `fc-killed` to `fail-killed`, `fc-late` to `fail-late`.

**Outcomes to verify:**

- `pass-company` (pass): Back to the Drum
- `pass-bearer` (pass): The Neighbor You Carried
- `pass-wall` (pass, cap B): Fired from the Wall
- `fail-killed` (fail): Killed on the Green
- `fail-late` (fail): Too Late for the Drum
- `whatif-first-shot` (whatif): The First Shot
- `whatif-home` (whatif): The House on the Bay Road
- `whatif-empty` (whatif): Empty-Handed

**After a pass:** the select screen shows M12 The Bridge and the Road Back as Ready; the saved best grade for this mission is set.

---

## M12 The Bridge and the Road Back

April 19, 1775, about nine in the morning. Old North Bridge, Concord. Role: An Acton minuteman (composite). Target 13 to 14 min. Id `a4-north-bridge`.

- **Start.** Map `set-05-lexington-m3` (1000 x 800 m), spawn (-135, 35) facing 90 degrees. Intro `c-intro` 36 s, then play begins. Start hour 9, clear.
- **Stage `st-meriam`.** Map `set-05-lexington-m4` (990 x 780 m), spawn (-250, -90).
- **Segment `seg-private-23rd`.** Spawn (-250, -90).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-join` Join Captain Davis's company. | primary, at start | `m-acton` (-100, 20) | 38 |
| `o-march` March to the bridge in the column. | primary | `m-bridge` (117, 55) | 220 |
| `o-hold` Hold your fire until Major Buttrick's word. | primary | - | - |
| `o-bridge` Take the bridge. | primary | `m-bridge-east` (140, 58) | 23 |
| `o-brook` Get your file across Elm Brook. | primary | `m-meriam-corner` (-99, 3) | 177 (on st-meriam) |
| `o-neck` Bring the column to Charlestown Neck. | primary | `m-neck` (470, 85) | 575 (on st-meriam) |
| `o-column` Keep your place in the column. | optional | `m-bridge` (117, 55) | optional |
| `o-blanchard` Help Luther Blanchard to the wall. | optional | `m-blanchard` (78, 52) | optional |
| `o-davis` Carry Captain Davis clear of the bridge. | optional | `m-davis-body` (82, 55) | optional |
| `o-rounds` Keep ten rounds for the last stretch. | optional | `m-neck` (470, 85) | optional (on st-meriam) |
| `o-mate` Bring Private Roberts to the end alive. | optional | `m-neck` (470, 85) | optional (on st-meriam) |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-join` `d-ridge` 17 s
- `tr-hosmer` `d-hosmer` 10 s
- `tr-council` `d-council` 12 s
- `tr-n1` **choice `n-ridge`**
- `tr-march` `d-march` 5 s
- `tr-early-fire` **cutscene `c-first-shot`** 8 s; **end `o-wi-firstshot`**
- `tr-planks` `d-planks` 10 s
- `tr-causeway` `d-three-shots` 5 s
- `tr-n2` **choice `n-shots`**
- `tr-volley` `d-volley` 29 s; timer `t-order` 6 s; timer `t-break` 30 s
- `tr-guard-broken` `d-after` 7 s
- `tr-blanchard` `d-blanchard` 4 s
- `tr-davis` `d-davis` 10 s
- `tr-wounded` `d-wounded` 8 s
- `tr-n3` **choice `n-wounded`**
- `tr-aftermath` timer `t-aftermath` 40 s
- `tr-standoff` **cutscene `c-standoff`** 30 s; **enter stage `st-meriam`**; **role `seg-private-23rd`**; `d-meriam` 32 s; timer `t-meriam-fire` 25 s
- `tr-rounds` `d-rounds` 5 s
- `tr-n4` **choice `n-rounds`**
- `tr-brooks` `d-brooks` 28 s; timer `t-recall` 25 s
- `tr-road` `d-road` 16 s
- `tr-empty` `d-empty` 3 s
- `tr-run` `d-run` 9 s
- `tr-n5` **choice `n-run`**
- `tr-percy` card "April 19, 1775, about three in the afternoon"; **cutscene `c-percy`** 28 s
- `tr-menotomy` card "April 19, 1775, late afternoon"; **cutscene `c-menotomy`** 30 s; `d-last` 14 s; timer `t-dusk` 110 s
- `tr-neck` card "April 19, 1775, about seven in the evening"; **cutscene `c-neck`** 26 s
- `tr-neck-mate` `d-neck-mate` 2 s
- `tr-end-shaken` **end `o-pass-shaken`**
- `tr-end-full` **end `o-pass-full`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-ridge`: The smoke over the village looks like burning houses. The officers have agreed to march. Options: `press`* (heroic), `wait` (neutral), `flank` (neutral), `away` (dark). Hesitate: The column moved and you ran to catch up.
- `n-shots`: Three shots splash into the river. The guard has not been ordered to fire on you yet. Options: `hold`* (heroic), `wall` (neutral), `fire` (dark), `cover` (dark). Hesitate: You froze and held by accident.
- `n-wounded`: A wounded regular lies beside the road and asks for water. Options: `water` (heroic), `musket` (neutral), `carry`* (neutral). Hesitate: A comrade gave him water while you stood by.
- `n-rounds`: You have thirty-six rounds and a long road to Charlestown. Options: `careful` (heroic), `free`* (neutral), `stay` (neutral), `hang-back` (dark). Hesitate: The sergeant shouted you into the fire.
- `n-run`: The column is breaking into a run for the guns. The officers have drawn their bayonets. Options: `fall-in`* (heroic), `run` (dark), `house` (dark), `help` (heroic). Hesitate: You were swept along with the run.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-left` to `o-fail-left`.

**Outcomes to verify:**

- `o-pass-full` (pass): The Bridge and the Road Back
- `o-pass-shaken` (pass, cap B): Behind the Wall
- `o-fail-killed` (fail): Killed in the Fight
- `o-fail-left` (fail): Left on the Road
- `o-wi-ridge` (whatif): The Ridge
- `o-wi-firstshot` (whatif): Who Fired First
- `o-wi-house` (whatif): Left in the House

**After a pass:** the select screen shows M13 Breed's Hill as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M13 Breed's Hill

June 16, 1775, about nine at night. Breed's Hill, Charlestown. Role: A Massachusetts militiaman of Prescott's regiment (composite). Target 12 to 15 min. Id `a4-breeds-hill`.

- **Start.** Map `set-04-boston-m6` (1000 x 1000 m), spawn (-95, 152) facing 90 degrees. Intro `c-intro` 60 s, then play begins. Start hour 21, clear.
- **Segment `seg-poor`.** Spawn (-120, 124).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-dig` Dig in with your company. | primary, at start | `m-dig-1` (-100, 152) | 5 |
| `o-hold1` Hold the works through the first assault. | primary | `m-redoubt` (-90, 120) | 34 |
| `o-hold2` Hold the works through the second assault. | primary | `m-redoubt` (-90, 120) | 0 |
| `o-fence` Ask at the rail fence for powder. | primary | `m-fence` (-250, 28) | 185 |
| `o-stand` Stay at the wall in the third assault until it is breached. | primary | `m-redoubt` (-90, 120) | 185 |
| `o-out` Get out by the rear and reach the west edge. | primary | `m-west-edge` (-455, 60) | 370 |
| `o-place` Keep your place in the line. | optional | `m-redoubt` (-90, 120) | optional |
| `o-wounded` Help a wounded neighbour behind the wall. | optional | `m-neighbour-1` (-95, 112) | optional |
| `o-rounds` Keep six rounds for the third assault. | optional | `m-redoubt` (-90, 120) | optional |
| `o-brown` Bring Peter Brown out. | optional | - | - |
| `o-neighbour` Help Poor's neighbour to the west edge. | optional | `m-west-edge` (-455, 60) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` card "June 17, 1775, about midnight"; `d-dig` 16 s
- `tr-dawn` card "June 17, 1775, dawn"; **cutscene `c-dawn`** 30 s; `d-lively` 10 s; timer `t-lively` 12 s
- `tr-wait` `d-wait` 32 s; timer `t-wait` 45 s
- `tr-salem` `d-salem` 10 s
- `tr-a1-form` `d-a1-form` 28 s
- `tr-n1` **choice `n-first`**
- `tr-early-fire` `d-a1-early` 4 s
- `tr-a1-fire` `d-a1-volley` 8 s; timer `t-a1-break` 12 s
- `tr-a1-break` `d-a1-after` 12 s; timer `t-a2` 13 s
- `tr-a2-form` `d-a2-form` 9 s
- `tr-a2-fire` `d-a2-volley` 10 s; timer `t-a2-break` 14 s
- `tr-a2-break` `d-a2-after` 5 s; timer `t-check` 8 s
- `tr-wounded` `d-wounded` 5 s
- `tr-check` `d-check` 9 s; timer `t-nag` 60 s
- `tr-check-nag` `d-check` 9 s
- `tr-fence` **cutscene `c-fence`** 39 s
- `tr-fence-back` `d-fence-back` 5 s; timer `t-a3` 6 s
- `tr-a3-form` `d-a3-form` 16 s
- `tr-n2` **choice `n-third`**
- `tr-a3-clash` `d-a3-clash` 13 s; timer `t-breach` 30 s
- `tr-low` `d-low` 4 s
- `tr-empty` `d-empty` 5 s
- `tr-breach` card "June 17, 1775, late afternoon"; `d-breach` 5 s; timer `t-gate` 45 s
- `tr-switch` **role `seg-poor`**; timer `t-run` 140 s; `d-poor-start` 8 s
- `tr-n3` **choice `n-neighbour`**
- `tr-run` `d-run` 15 s
- `tr-edge` **cutscene `c-end`** 40 s
- `tr-end-gone` **end `o-pass-gone`**
- `tr-end-full` **end `o-pass-full`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-first`: Two lines of British regulars are climbing the slope toward the wall. Your officer has told you to wait. Options: `hold`* (heroic), `early` (neutral), `boxes` (dark). Hesitate: You froze at the parapet and held by accident.
- `n-third`: The British come up a third time with bayonets and no firing. Your box is nearly empty and the wall is low. Options: `fight`* (heroic), `fall` (neutral), `left` (dark), `parapet` (dark). Hesitate: You froze, and the wall decided for you.
- `n-neighbour`: A wounded man lies on the slope outside the rear wall. The retreating men are passing him. Options: `help`* (heroic), `go` (neutral), `throw` (dark). Hesitate: You stood over him until another soldier took him along.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-taken-redoubt` to `o-fail-taken`, `fc-taken-run` to `o-fail-taken`.

**Outcomes to verify:**

- `o-pass-full` (pass): Out by the Rear
- `o-pass-gone` (pass, cap C): Gone Before the Third
- `o-fail-killed` (fail): Killed on the Hill
- `o-fail-taken` (fail): Taken at the Redoubt
- `o-wi-parapet` (whatif): The Parapet

**After a pass:** the select screen shows M14 The Night Crossing as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M14 The Night Crossing

August 29, 1776, about nine in the evening. Brooklyn ferry. Role: A Marblehead boatman of Glover's regiment (composite). Target 12 to 14 min. Id `a4-night-crossing`.

- **Start.** Map `set-06-new-york-m1` (1000 x 600 m), spawn (362, 14) facing 270 degrees. Intro `c-intro` 38 s, then play begins. Start hour 21, rain.
- **Segment `seg-calm`.** Spawn (362, 14).
- **Segment `seg-fog`.** Spawn (362, 14).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-load` Load your boat at the stairs. | primary, at start | `m-boat-1` (343, 3) | 22 |
| `o-gale` Clear the slips against the gale. | primary | `m-short-end` (300, 0) | 43 |
| `o-cross` Take the loaded boat across the river. | primary | `m-manhattan-landing` (-345, -60) | 648 |
| `o-last` Make the last load before the fog lifts. | primary | `m-last-boat` (343, 3) | 691 |
| `o-dry` Keep the boat dry: thirty aboard at most. | optional | `m-boat-1` (343, 3) | optional |
| `o-calm-man` Calm a frightened levy. | optional | `m-levy` (356, 20) | optional |
| `o-maryland` Take the sick man of a Maryland company aboard. | optional | `m-maryland` (356, -10) | optional |
| `o-dark` Show no light. | optional | `m-last-boat` (343, 3) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-end-stay` **cutscene `c-end-ashore`** 12 s; **end `o-pass-ashore`**
- `tr-end-go` **cutscene `c-deserted`** 10 s; **end `o-wi-deserted`**
- `tr-end-keep` **cutscene `c-lantern`** 10 s; **end `o-wi-lantern`**
- `tr-start` `d-stairs` 25 s
- `tr-n1` **choice `n-first`**
- `tr-n1-done` **choice `n-load`**
- `tr-levy` `d-levy` 13 s
- `tr-maryland` `d-maryland` 15 s
- `tr-n2-done` `d-cast-off` 7 s
- `tr-n3` **choice `n-gale`**
- `tr-gale-end` **role `seg-calm`**; `d-gale-card` 6 s
- `tr-calm-load` `d-calm-load` 9 s
- `tr-cross-1` `d-cross-1` 4 s
- `tr-cross-2` `d-cross-2` 10 s
- `tr-cross-3` `d-cross-3` 7 s
- `tr-cross-4` `d-cross-4` 2 s
- `tr-arrive` `d-landed` 23 s
- `tr-n4` **choice `n-last`**
- `tr-n5` **choice `n-quiet`**
- `tr-last-end` **cutscene `c-end`** 30 s; **end `o-pass-full`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-first`: The aide holds the order list: the militia and levies go first, then the regiments. A sick man and your own co... Options: `list`* (heroic), `sick` (neutral), `own` (dark). Hesitate: The aide called the list himself.
- `n-load`: The boat is at the slip and the wind is rising. The aide wants her loaded. How many go aboard? Options: `thirty`* (heroic), `twenty` (neutral), `pack` (dark). Hesitate: The officers loaded thirty-five.
- `n-gale`: A northeast gale and the ebb are against you. The sloop crews nearby are trying their sails. Options: `pull`* (heroic), `sail` (neutral), `wait` (dark). Hesitate: The aide shouted you off the stairs.
- `n-last`: You have landed your load. The fog is down, and the men from the lines are still to come. Options: `again`* (heroic), `stay` (neutral), `go` (dark). Hesitate: The officer sent you back for another load.
- `n-quiet`: The covering force is coming down to the stairs behind you. The order is silence and no light, and the fog is ... Options: `quiet`* (heroic), `hard` (neutral), `lantern` (dark). Hesitate: You froze and the boat ran on at a steady stroke.
- `n-lantern`: The lantern is lit in the fog. The mate is looking at it. Options: `douse`* (neutral), `shade` (dark), `keep` (dark). Hesitate: The mate put the lantern out.

**Fail conditions:** `fc-swamped` to `o-fail-swamped`, `fc-last-missed` to `o-fail-missed`.

**Outcomes to verify:**

- `o-pass-full` (pass): The Night Crossing
- `o-pass-ashore` (pass, cap C): Ashore at the Landing
- `o-fail-swamped` (fail): Swamped at the Slips
- `o-fail-missed` (fail): The Last Boat Went Without You
- `o-wi-lantern` (whatif): A Light on the Water
- `o-wi-deserted` (whatif): The Boat Went Downriver

**After a pass:** the select screen shows M15 Crossing the Ice as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M15 Crossing the Ice

December 25, 1776, about ten at night. McConkey's Ferry, Pennsylvania. Role: A private of the 3rd Virginia (composite). Target 12 to 15 min. Id `a5-trenton`.

- **Start.** Map `set-07-delaware-m2` (700 x 500 m), spawn (-250, 30) facing 90 degrees. Intro `c-intro` 60 s, then play begins. Start hour 22.5, overcast.
- **Stage `trenton`.** Map `set-07-delaware-m1` (700 x 1000 m), spawn (-60, -400); card "December 26, 1776, about eight in the morning, Trenton, New Jersey".
- **Segment `seg-hess`.** Spawn (-30, 10).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-cross` Cross the Delaware with your company. | primary, at start | `m-landing` (150, 30) | 400 |
| `o-column` Keep your place in the column. | primary | `m-road` (-38, -365) | 41 (on trenton) |
| `o-attack` Take your place in the attack. | primary | `m-head` (0, -285) | 89 (on trenton) |
| `o-guns` Help take the Hessian guns. | primary | `m-hess-guns` (-42, -170) | 122 (on trenton) |
| `o-surrender` See the garrison surrender. | primary | `m-orchard` (130, -30) | 222 (on trenton) |
| `o-orchard` Get to the orchard with your company. | primary | `m-orchard` (130, -30) | 0 (on trenton) |
| `o-gun` Help ferry a gun. | optional | `m-gun` (-170, 90) | optional |
| `o-place` Do not fall out of the column. | optional | `m-road` (-38, -365) | optional (on trenton) |
| `o-footsore` Help the footsore man to the front. | optional | `m-footsore` (-50, -385) | optional (on trenton) |
| `o-hess-help` Help a wounded Hessian out of the street. | optional | `m-hess-wounded` (-35, -110) | optional (on trenton) |
| `o-prisoners` See the prisoners to the column. | optional | `m-col-form` (90, -110) | optional (on trenton) |
| `o-comrade` Help your wounded comrade to the orchard. | optional | `m-hess-comrade` (10, -60) | optional (on trenton) |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-slope` 26 s
- `tr-n1` **choice `n-gun`**
- `tr-gun-across` timer `t-boat` 4 s
- `tr-board` `d-board` 17 s; timer `t-cast` 18 s
- `tr-cast` `d-cross` 10 s
- `tr-ice-field` `d-ice` 4 s
- `tr-storm` `d-storm` 15 s
- `tr-landed` `d-landing` 17 s; timer `t-march` 30 s
- `tr-march` **cutscene `c-march`** 44 s; **enter stage `trenton`**; `d-road` 17 s
- `tr-stray` `d-stray` 3 s
- `tr-footsore` `d-footsore` 5 s
- `tr-picket` `d-picket` 20 s; timer `t-trot` 21 s
- `tr-trot` `d-guns` 35 s
- `tr-guns-taken` timer `t-n2` 5 s
- `tr-n2` `d-st-prompt` 5 s
- `tr-n2b` **choice `n-streets`**
- `tr-street` `d-street` 28 s; timer `t-fall` 38 s
- `tr-fall` card "December 26, 1776, in the morning"; timer `t-hess-seg` 16 s
- `tr-hess-help` `d-hess-wounded` 13 s
- `tr-hess-seg` **role `seg-hess`**; `d-hess-start` 37 s
- `tr-hess-form` `d-hess-form` 22 s; timer `t-hess-counter` 22 s
- `tr-hess-counter` `d-hess-counter` 17 s; timer `t-n4` 18 s
- `tr-comrade` `d-hess-comrade` 7 s
- `tr-n4` `d-hess-prompt` 6 s
- `tr-n4b` **choice `n-hessian`**
- `tr-h-break` timer `t-h-orchard` 10 s
- `tr-hess-orchard` `d-hess-orchard` 13 s
- `tr-hess-return` **role `main`**; card "December 26, 1776, about ten in the morning"; **cutscene `c-surrender`** 24 s
- `tr-orchard-us` `d-pr-prompt` 5 s
- `tr-n3` **choice `n-prisoners`**
- `tr-end` **cutscene `c-end`** 32 s; **end `o-pass-trenton`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-gun`: A gun is stuck on the ramp of the ferry flat, and your boat has not come in yet. The gun sergeant looks at you... Options: `help`* (heroic), `stay` (neutral), `wait` (dark), `refuse` (dark). Hesitate: You stood on the bank until your boat came in.
- `n-streets`: King Street lies ahead, and the Hessians are forming in the road. The sleet is in your face. Options: `advance`* (heroic), `fence` (neutral), `house` (dark). Hesitate: You froze, and the company carried you on.
- `n-prisoners`: The garrison has laid down its arms. The prisoners go back to the ferry, and they need a guard on the road. Options: `escort`* (heroic), `leave` (neutral), `keepsake` (dark). Hesitate: You stood still, and the guard took the prisoners.
- `n-hessian`: Your company is cut off in Second Street, and the American guns are firing down it. The line is breaking. Options: `hold` (neutral), `ground`* (heroic), `run` (dark). Hesitate: You stood in the street until the line went back.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-broken` to `o-fail-broken`.

**Outcomes to verify:**

- `o-pass-trenton` (pass): Trenton Taken
- `o-fail-killed` (fail): Down at Trenton
- `o-fail-broken` (fail): The Company Broken
- `o-wi-refuse` (whatif): The Refusal

**After a pass:** the select screen shows M16 Oriskany as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M16 Oriskany

August 6, 1777, early morning. Oriskany ravine, near Oriska. Role: A Tryon County militiaman (composite). Target 12 to 15 min. Id `a5-oriskany`.

- **Start.** Map `set-03-frontier-m1` (1000 x 800 m), spawn (236, 26) facing 270 degrees. Intro `c-intro` 50 s, then play begins. Start hour 8.5, clear.
- **Segment `seg-oneida-sweep`.** Spawn (236, 30).
- **Segment `seg-oneida-word`.** Spawn (-290, -70).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-hill` Go with the column, then reach the hillside. | primary, at start | `m-lip` (45, 0) | 193 |
| `o-scout` Look along the road and its sides. | primary | `m-look-1` (170, 0) | 125 |
| `o-hold` Hold the circle until the fight ends. | primary | `m-circle-c` (110, -60) | 85 |
| `o-word` Carry word to Fort Schuyler. | primary | `m-fort-edge` (-480, -30) | 591 |
| `o-herkimer` Help carry General Herkimer to his saddle and the tree. | optional | `m-herkimer` (-30, -8) | optional |
| `o-wounded` Help a wounded neighbor up the hill. | optional | `m-wounded-1` (-30, 12) | optional |
| `o-pairs` Keep to your pair until the fight ends. | optional | `m-circle-c` (110, -60) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-camp` 21 s
- `tr-n1` **choice `n-signal`**
- `tr-to-sweep` **role `seg-oneida-sweep`**; `d-s1` 26 s
- `tr-n4` **choice `n-scouts`**
- `tr-look-1` `d-sweep-1` 2 s
- `tr-look-2` `d-sweep-2` 3 s
- `tr-look-3` `d-sweep-3` 2 s
- `tr-sweep-done` `d-sweep-4` 5 s
- `tr-report` `d-sweep-5` 7 s
- `tr-to-ravine` **role `main`**; card "August 6, 1777, about ten in the morning"
- `tr-skip` **role `main`**; card "August 6, 1777, about ten in the morning"
- `tr-ravine` `d-ravine` 21 s
- `tr-ambush` `d-ambush` 34 s; timer `t-n2` 12 s
- `tr-n2` **choice `n-volley`**
- `tr-hit` `d-fight1` 19 s; timer `t-storm` 40 s
- `tr-storm` `d-storm` 25 s; timer `t-storm-end` 45 s
- `tr-circle` `d-circle` 43 s; timer `t-ruse` 43 s
- `tr-ruse` `d-ruse` 17 s; timer `t-ruse-fail` 8 s; timer `t-n3` 14 s
- `tr-n3` **choice `n-hand`**
- `tr-to-word` **role `seg-oneida-word`**; `d-s2a` 19 s
- `tr-word` `d-s2b` 15 s
- `tr-end-fight` **role `main`**; `d-end` 25 s; timer `t-loyalists-go` 6 s
- `tr-close` **cutscene `c-end`** 56 s; **end `o-pass-full`**
- `tr-close-late` **cutscene `c-end`** 56 s; **end `o-pass-late`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-signal`: The officers are pressing Herkimer to march, and the three guns from the fort have not sounded. Your company l... Options: `wait` (neutral), `march`* (neutral), `scouts` (heroic). Hesitate: You said nothing. The column marched.
- `n-scouts`: You are with the Oneida party at the edge of the camp. The column will not move until someone has looked along... Options: `ahead`* (neutral), `report` (heroic), `wagons` (dark). Hesitate: You hesitated, and went out with the party.
- `n-volley`: Muskets open from the trees on every side. The rear guard is still outside the ravine, and the road is full of... Options: `cover` (heroic), `line` (neutral), `run`* (dark). Hesitate: You froze until a neighbor pulled you down.
- `n-hand`: The fight has closed to hand to hand at the edge of the circle. The wounded lie behind you, and the line is th... Options: `stand`* (heroic), `fall` (neutral), `break` (dark). Hesitate: You froze, and the line closed around you.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-taken` to `o-fail-taken`.

**Outcomes to verify:**

- `o-pass-full` (pass): Held the Hill
- `o-pass-late` (pass, cap C): Rejoined the Circle
- `o-fail-killed` (fail): Killed in the Ravine
- `o-fail-taken` (fail): Taken at the Hill
- `o-pass-run` (pass, cap C): Back Up the Road

**After a pass:** the select screen shows M17 Bemis Heights as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M17 Bemis Heights

October 7, 1777, mid-afternoon. Barber wheatfields, Saratoga. Role: A rifleman of Morgan's corps (composite). Target 12 to 15 min. Id `a5-bemis-heights`.

- **Start.** Map `set-08-saratoga-m1` (800 x 1150 m), spawn (-230, 330) facing 50 degrees. Intro `c-intro` 60 s, then play begins. Start hour 14.5, clear.
- **Segment `seg-redoubt`.** Spawn (-140, -290).
- **Segment `seg-brunswick`.** Spawn (-62, -436).
- **Segment `seg-back`.** Spawn (-80, -396).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-wheat` Hold the woods edge over the wheat | primary, at start | `m-wheat-edge` (-125, 240) | 138 |
| `o-hill` Reach the hill in front of the redoubt | primary | `m-hill-redoubt` (-90, -330) | 571 |
| `o-assault` Support the attack on the redoubt | primary | `m-redoubt-front` (-60, -400) | 76 |
| `o-brunswick` Stay with the grenadiers until the wall falls | primary | `m-bru-sgt` (-62, -440) | 40 |
| `o-redoubt` Be inside the redoubt when it falls | primary | `m-redoubt-in` (-60, -455) | 15 |
| `o-wounded` Help a wounded rifleman to the trees | optional | `m-mate` (-125, 240) | optional |
| `o-steady` Make your shots count | optional | - | - |
| `o-comrade` Help a wounded comrade to the tents | optional | `m-bru-comrade` (-70, -436) | optional |
| `o-spare` Spare a man who is giving up | optional | `m-bru-giver` (-52, -470) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-end-lowered` **cutscene `c-lowered`** 14 s; **end `o-wi-lowered`**
- `tr-end-behind` **cutscene `c-behind`** 10 s; **end `o-wi-behind`**
- `tr-start` `d-hill` 21 s
- `tr-n1` **choice `n-wheat`**
- `tr-fight` `d-wheat` 21 s; timer `t-forage` 12 s; timer `t-mate` 25 s; timer `t-wheat-max` 90 s
- `tr-mate-hit` `d-wounded` 9 s
- `tr-break` `d-break` 5 s
- `tr-n2` **choice `n-fraser`**
- `tr-fraser` `d-fraser` 27 s; timer `t-cut` 4 s
- `tr-cut` **role `seg-redoubt`**; `d-cut` 31 s; timer `t-approach` 32 s
- `tr-approach` `d-approach` 25 s
- `tr-n3` **choice `n-redoubt`**
- `tr-assault` `d-assault` 15 s
- `tr-bru-seg` **role `seg-brunswick`**; timer `t-bru-start` 1 s
- `tr-bru-start` `d-bru-card` 26 s
- `tr-bru-comrade` `d-bru-comrade` 5 s; timer `t-bru-volley` 20 s
- `tr-bru-volley` `d-bru-reload` 10 s
- `tr-n4` **choice `n-line`**
- `tr-bru-cabins` `d-bru-cabins` 14 s
- `tr-n5` **choice `n-demand`**
- `tr-bru-end` `d-bru-end` 12 s; timer `t-back` 13 s
- `tr-back` **role `seg-back`**; `d-back` 14 s; timer `t-giver` 14 s
- `tr-giver` `d-spare` 8 s
- `tr-linger` timer `t-linger` 20 s
- `tr-end` **cutscene `c-end`** 60 s; **cutscene `c-allies`** 60 s; **end `o-pass-redoubt`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-wheat`: The British line stands across the wheat. Where do you take your stand? Options: `edge`* (heroic), `open` (neutral), `hold` (dark). Hesitate: The sergeant drove you to the edge of the trees.
- `n-fraser`: An officer on a horse is holding the British line together. Where do you aim? Options: `line` (heroic), `officer`* (neutral), `refuse` (dark). Hesitate: You froze, and the sergeant shouted at you to fire.
- `n-redoubt`: The redoubt is ahead: a log wall, two guns and a gap on the left. What do you do? Options: `charge`* (heroic), `cover` (neutral), `stay` (dark). Hesitate: You froze, and the sergeant carried you on.
- `n-line`: The first volley is fired, and your lieutenant sends the men back to reload. What do you do? Options: `tents`* (heroic), `wall` (neutral), `rear` (dark). Hesitate: You stood at the wall.
- `n-demand`: The Canadians are driven out, and an American officer calls on you to lay down your arms. What do you do? Options: `ground` (heroic), `stay` (neutral), `woods`* (neutral). Hesitate: You stood at the wall until the Americans came over it.

**Fail conditions:** `fc-killed` to `o-fail-killed`.

**Outcomes to verify:**

- `o-pass-redoubt` (pass): The Redoubt Taken
- `o-fail-killed` (fail): Killed at Bemis Heights
- `o-wi-behind` (whatif): Behind the Hill
- `o-wi-lowered` (whatif): The Rifle Lowered

**After a pass:** the select screen shows M18 The Winter Camp as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M18 The Winter Camp

February 23, 1778. Valley Forge. Role: A private in a Continental regiment (composite). Target 10 to 13 min. Id `a5-valley-forge`.

- **Start.** Map `set-07-delaware-m3` (900 x 1000 m), spawn (-190, 35) facing 90 degrees. Intro `c-intro` 60 s, then play begins. Start hour 7.5, overcast.
- **Segment `seg-laundress`.** Spawn (-150, 128).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-ration` Draw the mess's ration | primary, at start | `m-issue` (-140, 52) | 53 |
| `o-farm` Go to the farm and bring back what you can | primary | `m-farm` (-228, 112) | 107 |
| `o-drill` Take your place in Steuben's drill | primary | `m-parade` (-130, -70) | 207 |
| `o-wash` Take the dry shirts to the sick hut | primary | `m-wash` (-150, 140) | 211 |
| `o-night` Get through the night with your mess | primary | `m-hut` (-190, 38) | 110 |
| `o-forage` Bring food home from the farm | optional | `m-hut` (-190, 38) | optional |
| `o-share` Share your food with the next hut | optional | `m-neighbour-b` (-106, 36) | optional |
| `o-sick` Help the coughing man to the fire | optional | `m-mate-2` (-196, 30) | optional |
| `o-learn` Keep your place through every command | optional | `m-front-file` (-150, -62) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-hut` 27 s
- `tr-ration` `d-ration` 27 s
- `tr-share` `d-share` 9 s
- `tr-farm` `d-farm` 12 s
- `tr-n1` **choice `n-farm`**
- `tr-home-fed` `d-home-fed` 9 s
- `tr-home-empty` `d-home-empty` 8 s
- `tr-parade-call` card "Late February 1778"; `d-parade` 20 s
- `tr-steuben` `d-steuben` 20 s
- `tr-n2` **choice `n-drill`**
- `tr-cmd-1` `d-cmd-1` 3 s; timer `t-chk-1` 6 s; timer `t-cmd-2` 12 s
- `tr-cmd-2` `d-cmd-2` 3 s; timer `t-chk-2` 6 s; timer `t-cmd-3` 12 s
- `tr-cmd-3` `d-cmd-3` 2 s; timer `t-chk-3` 6 s; timer `t-cmd-4` 12 s
- `tr-cmd-4` `d-cmd-4` 2 s; timer `t-chk-4` 6 s; timer `t-drill-end` 12 s
- `tr-drill-end` `d-dr-end` 16 s
- `tr-wash-seg` **role `seg-laundress`**; timer `t-wash-start` 1 s
- `tr-wash-start` `d-wash` 31 s
- `tr-wash-pick` `d-wash-names` 17 s
- `tr-wash-done` `d-wash-end` 4 s; timer `t-night` 5 s
- `tr-night` **role `main`**; card "February 27, 1778, night"; `d-night` 24 s
- `tr-n3` **choice `n-night`**
- `tr-sick` `d-sick` 7 s
- `tr-dawn` `d-dawn` 6 s
- `tr-end` **cutscene `c-end`** 48 s; **cutscene `c-oneida`** 77 s; **end `o-pass-week`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-farm`: The farmer stands in his door. What do you do? Options: `pay`* (heroic), `take` (dark), `hungry` (neutral). Hesitate: You froze, and the farmer shut his door.
- `n-drill`: The sergeant asks for a file of fresh men for Steuben's model company. What do you do? Options: `join`* (heroic), `motions` (neutral), `skip` (dark). Hesitate: You froze, and the sergeant put you in the rear rank.
- `n-night`: The roof leaks, the pot is empty and the camp is dark. What do you do? Options: `stay` (heroic), `trade` (neutral), `slip`* (dark). Hesitate: You stood in the leak until the mess pulled you down by the fire.

**Fail conditions:** `fc-killed` to `o-fail-killed`.

**Outcomes to verify:**

- `o-pass-week` (pass): Through the Week
- `o-fail-killed` (fail): Died at Valley Forge
- `o-pass-desert` (pass, cap C): The Road Away

**After a pass:** the select screen shows M19 The Hottest Day as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M19 The Hottest Day

June 28, 1778, about a quarter past one. Perrine's ridge, Monmouth Court House. Role: A water carrier with the guns (composite). Target 10 to 13 min. Id `a5-monmouth`.

- **Start.** Map `set-07-delaware-m4` (900 x 900 m), spawn (-266, -10) facing 90 degrees. Intro `c-intro` 60 s, then play begins. Start hour 13.25, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-reach` Reach the guns on Perrine's ridge | primary, at start | `m-crew` (-226, 15) | 47 |
| `o-water-a` Water the crew: first round | primary | `m-crew` (-226, 15) | 0 |
| `o-water-b` Keep the crews supplied | primary | `m-crew` (-226, 15) | 0 |
| `o-guns` Stay with the crew until the British break off | primary | `m-crew` (-226, 15) | 0 |
| `o-gunner` Help the wounded gunner to the aid station | optional | `m-gunner` (-222, -38) | optional |
| `o-heat` Get the man down with the heat into the shade | optional | `m-heat` (-300, -10) | optional |
| `o-word` Take word to the wagons and back | optional | `m-wagons` (-262, 62) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-spring` 20 s
- `tr-meeting` **cutscene `c-meeting`** 34 s
- `tr-n1` **choice `n-water`**
- `tr-cannon` `d-cannon` 26 s; timer `t-wound` 35 s; timer `t-hays` 55 s; timer `t-heat` 80 s; timer `t-word` 105 s; timer `t-greene` 135 s; timer `t-hedgerow` 280 s
- `tr-thirst` `d-thirst` 4 s
- `tr-wound` `d-gunner` 11 s
- `tr-gunner-safe` `d-aid` 9 s
- `tr-hays` `d-hays` 10 s
- `tr-heat` `d-heat` 17 s
- `tr-heat-safe` `d-heat-safe` 14 s
- `tr-word` `d-word` 8 s
- `tr-word-wagon` `d-word-wagon` 4 s
- `tr-word-back` `d-word-back` 2 s
- `tr-greene` `d-greene` 9 s
- `tr-hedgerow` `d-fall` 17 s
- `tr-n2` **choice `n-line`**
- `tr-charge` `d-charge` 14 s; timer `t-canister` 22 s
- `tr-canister` `d-canister` 12 s
- `tr-n3` **choice `n-sponge`**
- `tr-break` `d-break` 20 s
- `tr-end` **cutscene `c-end`** 63 s; **cutscene `c-company`** 40 s; **end `o-pass-guns`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-water`: The guns are about to open, and you hold a full bucket. Where does it go first? Options: `crew`* (heroic), `wounded` (heroic), `shelter` (neutral), `hoard` (dark). Hesitate: You froze with a full bucket, and the lieutenant sent you to the guns.
- `n-line`: The infantry are falling back over the bridge. What do you do? Options: `stay`* (heroic), `fallback` (neutral), `leave` (dark). Hesitate: You stood still while the infantry went past.
- `n-sponge`: The charge has broken and a gunner has gone down with the heat. What do you do? Options: `water`* (heroic), `vent` (neutral), `shade` (dark), `place` (dark). Hesitate: You froze until the lieutenant told you to pour or step aside.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-heat` to `o-fail-heat`.

**Outcomes to verify:**

- `o-pass-guns` (pass): The Guns Served
- `o-fail-killed` (fail): Killed at Monmouth
- `o-fail-heat` (fail): Down With the Heat
- `o-wi-sponge` (whatif): At the Sponge

**After a pass:** the select screen shows M20 Camden as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M20 Camden

August 15, 1780, ten at night. Camden battlefield. Role: A Virginia militiaman of Stevens's brigade (composite). Target 10 to 12 min. Id `a6-camden`.

- **Start.** Map `set-09-carolinas-m3` (900 x 900 m), spawn (-150, -270) facing 180 degrees. Intro `c-intro` 60 s, then play begins. Start hour 22, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-march` Keep up with the column | primary, at start | `m-halt` (-150, -200) | 70 |
| `o-line` Take your place on the left of the line | primary | `m-va-line` (60, -5) | 287 |
| `o-road` Reach the Waxhaws Road | primary | `m-second-brigade` (-115, 0) | 175 |
| `o-rally` Reach the rally at the north end of the road | primary | `m-rally` (-170, -285) | 290 |
| `o-sick` Help the sick man keep his place | optional | `m-mate-2` (-154, -240) | optional |
| `o-fire` Fire before the line goes | optional | `m-advance` (60, 55) | optional |
| `o-gather` Bring the stragglers to the rally | optional | `m-strag` (-205, -250) | optional |
| `o-wounded` Carry the lieutenant to the rally | optional | `m-lt-md` (-150, -170) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-column` 28 s
- `tr-sick` `d-sick` 9 s
- `tr-clash` `d-clash` 30 s
- `tr-council` timer `t-dawn` 46 s; `d-council` 41 s
- `tr-dawn` card "August 16, 1780, first light"; `d-dawn` 36 s
- `tr-advance` timer `t-rush` 45 s
- `tr-rush` `d-rush` 11 s
- `tr-n1` **choice `n-line`**
- `tr-break` timer `t-gone` 45 s; `d-break` 15 s
- `tr-n2` **choice `n-road`**
- `tr-stand` timer `t-dekalb` 20 s; timer `t-flank` 40 s; `d-stand` 26 s
- `tr-stand-join` `d-stand-join` 8 s
- `tr-flank` timer `t-cut` 300 s; `d-flank` 21 s
- `tr-neck` `d-neck` 13 s
- `tr-n3` **choice `n-retreat`**
- `tr-strag` `d-gather` 7 s
- `tr-rally` `d-rally` 16 s
- `tr-end` **cutscene `c-end`** 58 s
- `tr-catawba` **cutscene `c-catawba`** 24 s
- `tr-finish` **end `o-pass-rally`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-line`: The British are coming on at the run, firing and cheering. What do you do? Options: `stand` (heroic), `fall`* (neutral), `run`* (dark). Hesitate: You froze, and the line took you back with it.
- `n-road`: The militia are streaming past, and the Marylanders still stand by the road. What do you do? Options: `join` (heroic), `withdraw` (neutral), `follow`* (dark). Hesitate: You froze, and the sergeant pointed you at the second line.
- `n-retreat`: A wounded lieutenant lies at the neck of the road, and the dragoons are close. What do you do? Options: `carry` (heroic), `stay`* (neutral), `save`* (dark). Hesitate: You froze, and your mess pulled you on without him.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-taken` to `o-fail-taken`.

**Outcomes to verify:**

- `o-pass-rally` (pass): Rally on the Road
- `o-fail-killed` (fail): Killed at Camden
- `o-fail-taken` (fail): Taken at Camden
- `o-wi-ran` (whatif): The First to Run

**After a pass:** the select screen shows M21 The Ridge as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M21 The Ridge

October 7, 1780, mid-afternoon. Kings Mountain ridge. Role: A Virginia militiaman of Campbell's column (composite). Target 10 to 12 min. Id `a6-kings-mountain`.

- **Start.** Map `set-09-carolinas-m1` (880 x 680 m), spawn (46, 72) facing 324 degrees. Intro `c-intro` 60 s, then play begins. Start hour 14.5, overcast.
- **Segment `seg-crest`.** Spawn (138, -108).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-place` Take your place on the slope | primary, at start | `m-rocks` (12, 26) | 57 |
| `o-assault` Rally and go back up the slope | primary | `m-rocks` (12, 26) | 0 |
| `o-ring` Follow the line along the slope | primary | `m-ne-view` (113, -32) | 116 |
| `o-crest` Keep your place on the crest | primary | `m-flag` (178, -124) | 113 |
| `o-surrender` Reach the surrender at the clearing | primary | `m-edge` (178, -86) | 38 |
| `o-neighbour` Help a wounded neighbour to the spring | optional | `m-mate-b` (30, 25) | optional |
| `o-loy-neighbour` Help a wounded neighbour to the spring | optional | `m-loy-mate` (141, -112) | optional |
| `o-protect` Take a man who has given himself up to the guard | optional | `m-prisoner` (183, -96) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-form` 21 s
- `tr-n1` **choice `n-approach`**
- `tr-first` `d-climb` 20 s; timer `t-volley` 21 s; timer `t-charge-fb` 75 s
- `tr-volley` `d-volley` 7 s
- `tr-charge` `d-charge` 10 s
- `tr-n2` **choice `n-charge`**
- `tr-rally` `d-rally` 12 s; timer `t-wound` 20 s; timer `t-ring` 60 s
- `tr-wound` `d-wounded` 6 s
- `tr-wound-safe` `d-wounded-safe` 4 s
- `tr-ring` `d-ring` 17 s
- `tr-seg` timer `t-loy-wound` 31 s; timer `t-loy-fall` 38 s; **role `seg-crest`**; `d-loy-card` 30 s
- `tr-loy-wound` `d-loy-wounded` 3 s
- `tr-loy-spring-ok` `d-loy-spring` 11 s
- `tr-loy-fall` `d-loy-fall` 26 s
- `tr-n3` **choice `n-surrender-l`**
- `tr-loy-fire` `d-loy-fire` 15 s
- `tr-back` **role `main`**; `d-back` 19 s
- `tr-n4` **choice `n-prisoners`**
- `tr-cease` `d-cease` 12 s
- `tr-protect` `d-protect` 6 s; timer `t-end` 45 s
- `tr-protect-safe` `d-protect-safe` 4 s
- `tr-end` **cutscene `c-end`** 64 s
- `tr-catawba` **cutscene `c-catawba`** 24 s
- `tr-finish` **end `o-pass-ridge`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-approach`: The column forms at the foot of the slope. What do you do? Options: `climb`* (heroic), `hold` (neutral), `hide` (dark). Hesitate: You froze at the foot, and the sergeant sent you up.
- `n-charge`: The Provincials are coming down the slope with the bayonet. What do you do? Options: `fall`* (heroic), `stand`* (neutral), `press` (dark). Hesitate: You froze while the bayonets came down the slope.
- `n-surrender-l`: Ferguson is down and de Peyster has called for quarters. What do you do? Options: `ground`* (heroic), `wait` (neutral), `resist` (dark). Hesitate: You froze until the sergeant told you to put it down or stand clear.
- `n-prisoners`: Shots are still coming from the slope into the crowd round the wagons. What do you do? Options: `shield` (heroic), `watch`* (neutral), `stand` (dark). Hesitate: You froze until the sergeant told you to do something or stand clear.

**Fail conditions:** `fc-killed` to `o-fail-killed`.

**Outcomes to verify:**

- `o-pass-ridge` (pass): The Ridge
- `o-fail-killed` (fail): Killed on the Ridge
- `o-wi-stand` (whatif): Standing By

**After a pass:** the select screen shows M22 Cowpens as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M22 Cowpens

January 16, 1781, dusk. The Cowpens. Role: A South Carolina militiaman of Pickens's regiment (composite). Target 10 to 12 min. Id `a6-cowpens`.

- **Start.** Map `set-09-carolinas-m2` (950 x 950 m), spawn (-200, -155) facing 333 degrees. Intro `c-intro` 60 s, then play begins. Start hour 17, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-camp` Join your mess at the fire | primary, at start | `m-fire` (-210, -175) | 22 |
| `o-take` Take your place in Pickens's line | primary | `m-line` (-40, 25) | 262 |
| `o-fire` Fire from the line as ordered | primary | - | - |
| `o-hollow` Fall back to the hollow behind the second crest | primary | `m-hollow` (-125, -165) | 208 |
| `o-return` Go back in on the Highlanders' flank | primary | `m-return` (-190, 20) | 196 |
| `o-hold` Hold fire until they are close | optional | `m-line` (-40, 25) | optional |
| `o-runner` Turn a runner back to the hollow | optional | `m-runner` (-185, -115) | optional |
| `o-wounded` Walk the wounded man to the hollow | optional | `m-wounded` (-65, -135) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-camp` 47 s
- `tr-fire` timer `t-night` 10 s
- `tr-alarm` `d-alarm` 25 s
- `tr-dawn` card "January 17, 1781"; `d-dawn` 45 s
- `tr-rush` `d-rush` 15 s
- `tr-n1` **choice `n-line`**
- `tr-volleys` timer `t-volleys` 25 s; `d-volleys` 24 s
- `tr-charge` `d-charge` 19 s
- `tr-n2` **choice `n-fall`**
- `tr-dragoons` timer `t-dragoons` 180 s; timer `t-wash` 12 s; `d-dragoons` 19 s
- `tr-wounded` `d-wounded` 18 s
- `tr-runner` `d-runner` 24 s
- `tr-hollow` `d-hollow` 50 s
- `tr-n3` **choice `n-turn`**
- `tr-turn` timer `t-turn-end` 48 s; `d-turn` 46 s
- `tr-surrender` `d-surrender` 30 s
- `tr-end` **cutscene `c-end`** 72 s
- `tr-cherokee` **cutscene `c-cherokee`** 55 s
- `tr-finish` **end `o-pass-turn`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-line`: The British are coming on with bayonets and drums. When do you fire? Options: `hold`* (heroic), `early`* (neutral), `break` (dark). Hesitate: You froze, and the man beside you fired, and you with him.
- `n-fall`: The British line is surging forward. The militia are to fall back. Which way? Options: `left`* (heroic), `right`* (neutral), `horses`* (dark), `stay` (dark). Hesitate: You froze, and the sergeant drove you left.
- `n-turn`: Morgan is forming the militia behind the hill. What do you do? Options: `reform`* (heroic), `flank`* (neutral), `out`* (dark). Hesitate: You froze, and the sergeant drove you back in.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-ridden` to `o-fail-ridden`.

**Outcomes to verify:**

- `o-pass-turn` (pass): The Turn
- `o-fail-killed` (fail): Killed at the Cowpens
- `o-fail-ridden` (fail): Ridden Down
- `o-wi-stayed` (whatif): The Line

**After a pass:** the select screen shows M23 Redoubt 10 as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M23 Redoubt 10

October 14, 1781, evening. Redoubt 10, Yorktown. Role: A private in a light company of Gimat's battalion (composite). Target 12 to 15 min. Id `a6-redoubts`.

- **Start.** Map `set-10-yorktown-m1` (1000 x 800 m), spawn (220, -145) facing 298 degrees. Intro `c-intro` 60 s, then play begins. Start hour 17.6, clear.
- **Stage `st-field`.** Map `set-10-yorktown-m2` (800 x 625 m), spawn (0, 120); card "October 19, 1781, about two in the afternoon, Surrender Field, Yorktown".
- **Segment `seg-french`.** Spawn (-135, 90).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-form` Fall in with your company | primary, at start | `m-form` (200, -165) | 28 |
| `o-advance` Go to the abatis in silence | primary | `m-abatis` (45, -252) | 178 |
| `o-take` Take Redoubt 10 | primary | `m-work` (0, -260) | 46 |
| `o-r9` Reach the parapet of Redoubt 9 with the French | primary | `m-r9-abatis` (-193, -47) | 287 |
| `o-secure` Secure the work and its prisoners | primary | `m-work` (0, -260) | 287 |
| `o-fast` Be on the parapet within two minutes | optional | `m-parapet` (14, -260) | optional |
| `o-carry` Walk the wounded man to the ambulance | optional | `m-wounded` (45, -245) | optional |
| `o-spare` Take a surrendering soldier's arms | optional | `m-work` (0, -260) | optional |
| `o-hold9` Hold your fire to the parapet | optional | `m-r9-abatis` (-193, -47) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-trench` 53 s
- `tr-n1` **choice `n-approach`**
- `tr-dark` timer `t-dark` 20 s
- `tr-signal` timer `t-fast` 120 s; `d-signal` 12 s
- `tr-approach` `d-approach` 34 s
- `tr-discovered` timer `t-ten` 200 s; `d-discovered` 14 s
- `tr-n2` **choice `n-abatis`**
- `tr-ditch` `d-cross` 11 s
- `tr-parapet` `d-inside` 29 s
- `tr-fall` **choice `n-inside`**
- `tr-secure` timer `t-secure` 15 s
- `tr-after` timer `t-carry` 45 s; `d-after` 34 s
- `tr-wounded` timer `t-carry2` 90 s; `d-wounded` 11 s
- `tr-segment` **role `seg-french`**
- `tr-fr-start` timer `t-fr-ten` 170 s; `d-fr-start` 29 s
- `tr-fr-challenge` `d-fr-challenge` 19 s
- `tr-n4` **choice `n-fr`**
- `tr-fr-open` timer `t-fr-open` 25 s
- `tr-fr-parapet` `d-fr-parapet` 44 s
- `tr-fr-end` **cutscene `c-dig`** 34 s
- `tr-field` **enter stage `st-field`**; **cutscene `c-surrender`** 105 s
- `tr-cards` **cutscene `c-cards`** 81 s
- `tr-finish` **end `o-pass-redoubt`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-approach`: The order is to go in with an empty musket. What do you do? Options: `silent`* (heroic), `ditch`* (neutral), `lag` (dark), `shot` (dark). Hesitate: You froze, and the sergeant made you draw your charge.
- `n-abatis`: The garrison is firing and the abatis is in front of you. How do you cross it? Options: `over`* (heroic), `gap`* (neutral), `wait` (dark). Hesitate: You froze, and the sergeant pointed you to the gap.
- `n-inside`: The defenders are throwing down their arms. What do you do? Options: `spare`* (heroic), `press` (neutral), `leave` (dark). Hesitate: You froze, and the sergeant put a prisoner in your charge.
- `n-fr`: The abatis of Redoubt 9 is in front of you and the garrison is firing. What do you do? Options: `hold`* (heroic), `fire` (neutral), `down` (dark). Hesitate: You froze, and the sergeant steadied you.

**Fail conditions:** `fc-killed` to `o-fail-killed`, `fc-left` to `o-fail-left`, `fc-left-fr` to `o-fail-left`.

**Outcomes to verify:**

- `o-pass-redoubt` (pass): The Work Taken
- `o-fail-killed` (fail): Killed at Yorktown
- `o-fail-left` (fail): Left at the Abatis
- `o-wi-shot` (whatif): The Shot

**After a pass:** the select screen shows M24 Evacuation Day as In production until its data is exported into `data/index.ts`; the saved best grade for this mission is set.

---

## M24 Evacuation Day

November 25, 1783, afternoon. Broadway and Fort George, New York. Role: A private of the light infantry in Knox's column (composite). Target 10 to 14 min. Id `a6-evacuation`.

- **Start.** Map `set-06-new-york-m2` (550 x 1000 m), spawn (20, -160) facing 180 degrees. Intro `c-intro` 46 s, then play begins. Start hour 14, clear.
- **Segment `seg-loyalist`.** Spawn (-170, 20).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-fall-in` Fall in with the light company. | primary, at start | `m-file` (10, -150) | 14 |
| `o-column` Keep your place in the column to Fort George. | primary | `m-post` (-20, 210) | 361 |
| `o-post` Stand your post until the colors are up. | primary | `m-post` (-20, 210) | 0 |
| `o-wharf` Reach the clerk's table. | primary | `m-clerk` (-235, -25) | 319 |
| `o-book` Be entered in the Book. | primary | `m-clerk` (-235, -25) | 0 |
| `o-ladder` Hold the ladder at the staff. | optional | `m-ladder` (-16, 205) | optional |
| `o-trunk` Carry a Loyalist family's trunk to the steps. | optional | `m-trunk` (-55, 225) | optional |
| `o-vouch` Speak for a neighbor with no paper. | optional | `m-neighbor` (-195, 14) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-halt` 29 s
- `tr-n1` **choice `n-column`**
- `tr-lane-start` timer `t-lane` 8 s
- `tr-crowd-out` timer `t-crowd` 45 s
- `tr-kin-out` timer `t-kin` 50 s
- `tr-kin-found` `d-kin-found` 8 s
- `tr-wall` `d-march-1` 19 s
- `tr-burned` `d-march-2` 18 s
- `tr-green` `d-march-3` 14 s
- `tr-fort` timer `t-procession` 90 s; `d-fort` 68 s
- `tr-ladder` `d-ladder` 12 s
- `tr-trunk` `d-trunk` 26 s
- `tr-wash` `d-wash` 12 s
- `tr-present` timer `t-present` 8 s
- `tr-colors` **cutscene `c-colors`** 18 s; **role `seg-loyalist`**; timer `t-ship` 240 s; `d-seg-card` 47 s
- `tr-neighbor` `d-neighbor` 21 s
- `tr-quay` `d-quay` 17 s
- `tr-n2` **choice `n-quay`**
- `tr-clerk` `d-clerk` 15 s
- `tr-n3` **choice `n-claim`**
- `tr-witness-back` `d-n3-witness` 10 s
- `tr-other-there` `d-n3-other` 9 s
- `tr-vouch` `d-vouch` 11 s
- `tr-entered` `d-entered` 12 s
- `tr-epilogue` **cutscene `c-nova`** 30 s; card "March 8, 1782"; **cutscene `c-gnaden`** 34 s; card "March 15, 1783"; **cutscene `c-newburgh`** 25 s; card "September 3, 1783"; **cutscene `c-paris`** 21 s; card "December 4, 1783"; **cutscene `c-fraunces`** 14 s; card "December 23, 1783, noon"; **cutscene `c-annapolis`** 17 s; **cutscene `c-land`** 77 s; **end `o-pass-book`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-column`: The main guard is falling in to march to Fort George. The crowd presses at the edge of the street. Options: `step`* (heroic), `crowd` (neutral), `kin` (neutral). Hesitate: You froze, and the sergeant drove you into the file.
- `n-quay`: A woman in the line is losing her grip on a bundle of bedding and a kettle. Options: `help` (heroic), `ignore`* (neutral), `place` (dark). Hesitate: You froze, and she said she would manage.
- `n-claim`: The clerk waits with his pen over the ledger. Your paper is in your coat. Options: `record`* (heroic), `witness`* (neutral), `other` (neutral). Hesitate: You froze, and the clerk sent you to stand aside.

**Fail conditions:** `fc-crush` to `o-fail-crush`, `fc-arrest` to `o-fail-arrest`, `fc-missed` to `o-fail-missed`.

**Outcomes to verify:**

- `o-pass-book` (pass): Entered in the Book
- `o-fail-crush` (fail): Lost in the Crowd
- `o-fail-arrest` (fail): Taken Up
- `o-fail-missed` (fail): A Missed Ship
- `o-wi-place` (whatif): Her Place

**After a pass:** the campaign ends; the Credits and History Notes show.

---

# M1 to M9 (Acts I to III, unreleased)

These nine missions are written, validated and tested but are not in `src/missions/data/index.ts`, so no build offers them yet; they live in `src/missions/data/unreleased.ts`. A playthrough needs an export build that moves them into `index.ts` (the steps, the engine and art gaps and the unlock-chain change are in `docs/RELEASE-M1-M9.md`). Once they are exported the chain is M1 to M9, then M10, so M10 stays locked until M9 is passed. The format is the same as above; the sections were generated from the data on 2026-12-11, after the MD-13 to MD-16 changes (objectives that now activate, the M9 `d-held` caption, the M1 walk card wait, the new timer values). Layouts exist for all nine (`walk-m1`, `below-deck-m2`, `road-south-m3`, `great-meadows-m4`, `monongahela-m5`, `edge-hill-m6`, `distributor-m7`, `king-street-m8`, `teapot-m9`); the Philadelphia set has an empty kit, so M2's anchorage is the roughest to look at.

## M1 The Walk

September 19, 1737 (September 30 by our calendar). The Lehigh River, near Pettit's ford. Role: A young Lenape person of a town near the Lehigh (invented). Target 10 to 12 min. Id `a1-the-walk`. **Unreleased: needs an export build.**

- **Start.** Map `set-03-frontier-m2` (900 x 700 m), spawn (-262, -106) facing 90 degrees. Intro `c-intro` 42 s, then play begins. Start hour 11.4, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-ford` Reach the ford and meet the observers before the party crosses. | primary, at start | `m-ford` (0, -45) | 269 |
| `o-account` Stay with what you see and hear, so that your account is faithful. | primary, at start | - | - |
| `o-home` Be at the fire with your family by nightfall. | primary, at start | `m-fire` (-238, -98) | 244 |
| `o-blaze` Find the trees the surveyor blazed in 1735. | optional, at start | `m-blaze` (42, -108) | optional |
| `o-neighbour` Hear from a neighbour what is said of the August council. | optional, at start | `m-neighbour` (-215, -125) | optional |
| `o-elder` Look after an old man on the path home. | optional | `m-elder` (-120, -70) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-start` 23 s
- `tr-neighbour` `d-neighbour` 30 s
- `tr-blaze` `d-blaze` 9 s
- `tr-arrive` timer `t-wait` 90 s
- `tr-ford` `d-party` 29 s
- `tr-n1` **choice `n-ford`**
- `tr-cross` `d-crossing` 15 s; timer `t-over` 8 s
- `tr-walkcard` **cutscene `c-walk`** 36 s; timer `t-leave` 3 s
- `tr-leave` `d-leave` 16 s
- `tr-n2` **choice `n-cross`**
- `tr-dusk-turn` timer `t-dusk` 330 s
- `tr-keep-end` `d-keep-end` 12 s; timer `t-dusk` 360 s
- `tr-sh` timer `t-dusk` 300 s
- `tr-elder` `d-elder` 4 s
- `tr-elder-home` `d-elder-home` 3 s
- `tr-home` `d-home` 7 s
- `tr-sh-lines` `d-second-hand` 17 s
- `tr-n3-w` **choice `n-account`**
- `tr-n3-s` **choice `n-account`**
- `tr-say-w` `d-n3-council-w` 10 s
- `tr-say-s` `d-n3-council-s` 7 s
- `tr-end-council` **cutscene `c-morning`** 36 s; **cutscene `c-end`** 64 s; **end `o-pass-council`**
- `tr-end-second` **cutscene `c-morning`** 36 s; **cutscene `c-end`** 64 s; **end `o-pass-second`**
- `tr-end-between` **cutscene `c-morning`** 36 s; **cutscene `c-between`** 24 s; **cutscene `c-end`** 64 s; **end `o-pass-between`**
- `tr-end-colony` **cutscene `c-morning`** 36 s; **cutscene `c-colony`** 24 s; **cutscene `c-end`** 64 s; **end `o-pass-heard`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-ford`: The party has come down to the south bank. The three observers are with it. Options: `beside`* (heroic), `watch` (neutral), `town` (neutral). Hesitate: You stood on the bank until the party was in the water.
- `n-cross`: The party is over the river. Tuneam and Tom are turning back, and Combush is staying. Options: `turn`* (heroic), `keep` (neutral), `challenge` (dark). Hesitate: You stood on the bank, then followed the observers home.
- `n-account`: The council is gathered at the fire. What do you do with your account? Options: `council` (heroic), `colony`* (neutral), `between` (dark). Hesitate: You stood at the fire until the council asked you to speak.

**Fail conditions:** `fc-late` to `o-fail-lost`, `fc-dark` to `o-fail-lost`, `fc-threat` to `o-fail-threat`.

**Outcomes to verify:**

- `o-pass-council` (pass): What You Saw
- `o-pass-second` (pass, cap B): Second-Hand
- `o-pass-between` (pass, cap B): The Wrong Door
- `o-fail-lost` (fail): Lost Account
- `o-fail-threat` (fail): A Warning
- `o-pass-heard` (pass, cap B): Heard, and Nothing Changes

**After a pass:** the select screen shows M2 Eight Weeks Below Deck as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M2 Eight Weeks Below Deck

August to October 1750. Belfast Lough to the Delaware. Role: A young Ulster Scots-Irish emigrant (invented). Target 12 to 15 min. Id `a1-below-deck`. **Unreleased: needs an export build.**

- **Start.** Map `set-01-atlantic-m1` (60 x 24 m), spawn (-18, 2) facing 90 degrees. Intro `c-intro` 42 s, then play begins. Start hour 17, overcast.
- **Stage `st-anchor`.** Map `set-02-philadelphia-m1` (700 x 1000 m), spawn (142, 2); card "Early October 1750, by our calendar, At anchor before Philadelphia".

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-sail` Get across with your family. | primary, at start | - | - |
| `o-kin` Keep your mother and brother with you to the end. | primary, at start | - | - |
| `o-sign` Sign your term of service at the buyers' table. | primary | `m-table` (146, 2) | 4 (on st-anchor) |
| `o-child` Keep the neighbour's child fed. | optional, at start | `m-child` (-12, -5) | optional |
| `o-trade` Bargain for a trade to learn. | optional | - | - |
| `o-weiser` Notice the farmer at the German ship's gangway. | optional | `m-weiser` (150, -42) | optional (on st-anchor) |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-wait` 23 s
- `tr-n1` **choice `n-provisions`**
- `tr-sea` card "Mid-September 1750"; `d-sea` 28 s
- `tr-n2` **choice `n-rations`**
- `tr-storm` `d-storm` 17 s
- `tr-n3` **choice `n-storm`**
- `tr-pump-done` `d-pump-done` 4 s
- `tr-calm` `d-calm` 13 s
- `tr-land` card "Early October 1750"; `d-land` 9 s
- `tr-anchor` **enter stage `st-anchor`**; **cutscene `c-arrival`** 42 s; `d-anchor` 15 s
- `tr-witness` `d-witness` 12 s
- `tr-convict` `d-convict` 9 s
- `tr-ready` `d-master` 11 s
- `tr-weiser` `d-weiser` 12 s
- `tr-bargain` **choice `n-bargain`**
- `tr-end-shop` **cutscene `c-end`** 48 s; **end `o-pass-trade`**
- `tr-end-contract` **cutscene `c-end`** 48 s; **end `o-pass-contract`**
- `tr-end-redeemed` **cutscene `c-end`** 48 s; **end `o-pass-redeemed`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-provisions`: The ship is waiting on the wind. Boats are alongside with water and meal. Options: `spend`* (heroic), `little` (neutral), `save` (dark). Hesitate: The boats went back before you decided.
- `n-rations`: The neighbour asks for a share of your ration. The berths are foul and the sick lie beside the well. Options: `share` (heroic), `keep`* (neutral), `deck` (dark). Hesitate: You had not answered when the watch bell rang.
- `n-storm`: The gale is on the ship. The hatches are coming down and the pumps are going. Options: `pumps`* (heroic), `hold` (neutral), `rush` (dark). Hesitate: You froze at the foot of the ladder.
- `n-bargain`: The master and the buyers are at the table. Your coin, your brother and your years are all on it. Options: `shop` (heroic), `farm`* (neutral), `countryman` (heroic), `together` (neutral). Hesitate: The master chose for you: four years on the farm, and your brother sol

**Fail conditions:** `fc-fever` to `o-fail-fever`.

**Outcomes to verify:**

- `o-pass-trade` (pass): A Trade to Learn
- `o-pass-contract` (pass): Signed
- `o-pass-redeemed` (pass, cap B): In a Countryman's Debt
- `o-fail-fever` (fail): Fever Aboard
- `o-wi-ladder` (whatif): The Ladder

**After a pass:** the select screen shows M3 The Road South as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M3 The Road South

October 1753. The Waggon-Road, Shenandoah Valley. Role: A young Ulster Scots-Irish settler with a wagon (invented). Target 10 to 12 min. Id `a1-road-south`. **Unreleased: needs an export build.**

- **Start.** Map `set-03-frontier-m3` (1000 x 700 m), spawn (0, -300) facing 180 degrees. Intro `c-intro` 42 s, then play begins. Start hour 9, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-ford` Get the wagon over the creek. | primary, at start | `m-ford` (0, -205) | 95 |
| `o-camp` Make camp at the spring before dark. | primary, at start | `m-camp` (60, 20) | 233 |
| `o-claim` Bring your family, wagon and seed corn to the claim before snow. | primary, at start | `m-claim` (-60, 262) | 270 |
| `o-help` Help another family across the ford. | optional, at start | `m-stuck` (6, -214) | optional |
| `o-terms` Ask the land agent what the terms are. | optional | - | - |
| `o-share` Share food with a party on the road. | optional | - | - |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` card "October 1753"; card "October 1753"; `d-road` 15 s
- `tr-ford` `d-ford` 14 s
- `tr-n1` **choice `n-ford`**
- `tr-help` `d-help` 12 s
- `tr-store` `d-store` 20 s
- `tr-n2` **choice `n-store`**
- `tr-camp` `d-camp` 23 s
- `tr-n3` **choice `n-fire`**
- `tr-halt` `d-party-1` 16 s
- `tr-party-2` `d-party-2` 22 s
- `tr-n4` **choice `n-party`**
- `tr-leave` timer `t-night` 18 s
- `tr-night` `d-night` 6 s
- `tr-claim` `d-claim` 19 s; timer `t-agent` 45 s
- `tr-terms` `d-terms` 20 s
- `tr-n5` **choice `n-agent`**
- `tr-end-claim` **cutscene `c-end`** 36 s; **end `o-pass-claim`**
- `tr-end-bond` **cutscene `c-end`** 36 s; **end `o-pass-bond`**
- `tr-end-debt` **cutscene `c-end`** 36 s; **end `o-wi-debt`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-ford`: The team stands at the edge of the creek. The light is good, and the wagon is heavy. Options: `scout`* (heroic), `cross` (neutral), `dusk` (dark). Hesitate: You stood at the edge, then went in without looking.
- `n-store`: The storekeeper has salt and iron, and a note-book. What do you buy? Options: `need`* (heroic), `none` (neutral), `credit` (dark). Hesitate: The keeper turned to another customer and you left with nothing.
- `n-fire`: A company of Moravian men has a tent at the spring, and has asked you to their fire. Options: `share`* (heroic), `alone` (neutral), `lend` (neutral). Hesitate: You stood at the edge of the firelight until the leader waved you in.
- `n-party`: A party of Haudenosaunee has stopped at the edge of the camp, going south. You have bread and meal. Options: `share`* (heroic), `pass` (neutral), `refuse` (dark). Hesitate: You held the bread too long, and the party went by.
- `n-agent`: The agent has the terms, and other buyers are waiting. What do you sign? Options: `survey` (heroic), `bond`* (neutral), `cabin` (neutral), `squat` (dark). Hesitate: The agent chose for you and put you on his bond.

**Fail conditions:** `fc-wagon` to `o-fail-wagon`, `fc-squat` to `o-fail-squat`.

**Outcomes to verify:**

- `o-pass-claim` (pass): A Claim with a Paper
- `o-pass-bond` (pass, cap B): On Hite's Bond
- `o-fail-wagon` (fail): Over at the Ford
- `o-fail-squat` (fail): No Deed
- `o-wi-debt` (whatif): Deep in Debt

**After a pass:** the select screen shows M4 Rain on the Great Meadows as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M4 Rain on the Great Meadows

May 28 and July 3, 1754. Jumonville Glen and the Great Meadows. Role: A private in Adam Stephen's company, Virginia Regiment (invented). Target 12 to 15 min. Id `a2-great-meadows`. **Unreleased: needs an export build.**

- **Start.** Map `set-03-frontier-m4` (630 x 630 m), spawn (-282, 248) facing 45 degrees. Intro `c-intro` 42 s, then play begins. Start hour 22.5, storm.
- **Stage `st-meadows`.** Map `set-03-frontier-m5` (775 x 775 m), spawn (-20, 10); card "July 2, 1754, The Great Meadows".

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-follow` Follow the messenger through the night to the Half King's camp. | primary, at start | `m-indian-camp` (-20, 70) | 317 |
| `o-volley` Take your place on the ledge and wait for the word. | primary | `m-ledge` (60, -70) | 161 |
| `o-prisoners` Keep the prisoners together until they are sent east. | primary | `m-prisoners` (70, -60) | 14 |
| `o-line` Hold your place in the line in the rain. | primary | `m-trench` (-24, 10) | 4 (on st-meadows) |
| `o-terms` Stay in the fort with the wounded until the terms come back. | primary | `m-store` (4, -3) | 31 (on st-meadows) |
| `o-carry` Help a wounded man to the storehouse. | optional | `m-wounded` (-12, 18) | optional (on st-meadows) |
| `o-dry` Keep your cartridges dry. | optional | - | - |
| `o-table` Be there when the text is read at the table. | optional | - | - |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` `d-march` 26 s
- `tr-n1` **choice `n-march`**
- `tr-camp` `d-camp` 45 s
- `tr-band` `d-band` 11 s
- `tr-ledge` `d-ledge` 14 s
- `tr-n2` **choice `n-volley`**
- `tr-order` `d-order` 21 s; timer `t-after` 22 s
- `tr-after` **cutscene `c-glen-card`** 42 s; `d-prisoners` 12 s
- `tr-n3` **choice `n-prisoners`**
- `tr-send` timer `t-east` 14 s
- `tr-east` `d-east` 10 s
- `tr-meadows` **cutscene `c-weeks`** 36 s; **enter stage `st-meadows`**; `d-trench` 14 s
- `tr-n4` **choice `n-before`**
- `tr-attack` `d-attack` 15 s; timer `t-rain` 40 s
- `tr-rain` `d-rain` 13 s
- `tr-n5` **choice `n-rain`**
- `tr-evening` `d-evening` 9 s
- `tr-parley` `d-parley` 17 s
- `tr-n6` **choice `n-hour`**
- `tr-table` **cutscene `c-table`** 28 s; `d-terms` 6 s
- `tr-end-clean` **cutscene `c-end`** 42 s; **end `o-pass-line`**
- `tr-end-rum` **cutscene `c-end`** 42 s; **end `o-pass-rum`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-march`: The path is one man wide, the night is black, and the messenger is ahead. Options: `follow`* (heroic), `lag` (neutral), `fire` (dark). Hesitate: You stood in the wet until a hand moved you on.
- `n-volley`: The French are in the ravine below you, and the line is waiting for the word. Options: `hold`* (heroic), `early` (neutral), `keep` (dark). Hesitate: You waited with your finger off the lock.
- `n-prisoners`: The Half King's party asks for the prisoners. Washington has refused. Options: `keep`* (heroic), `look` (neutral), `aside` (dark). Hesitate: You were still deciding when the escort came up.
- `n-before`: The regiment is back at the Meadows. There are hours before the French come. Options: `dig`* (heroic), `forage` (neutral), `cut` (neutral). Hesitate: You stood about until the sergeant set you to the trench.
- `n-rain`: The rain has not stopped, the trench is knee-deep, and the powder is wet. Options: `dry`* (heroic), `long` (neutral), `rum` (dark). Hesitate: You crouched in the water and did nothing for a long while.
- `n-hour`: The French are calling a parley. It is not for a private to answer. Options: `hold`* (heroic), `wounded` (heroic), `rum` (dark). Hesitate: You stood where you were until the officers came back.

**Fail conditions:** `fc-prisoners` to `o-fail-prisoners`, `fc-line` to `o-fail-line`.

**Outcomes to verify:**

- `o-pass-line` (pass): In the Line
- `o-pass-rum` (pass, cap B): The Rum Cask
- `o-fail-prisoners` (fail): The Prisoners Claimed
- `o-fail-line` (fail): The Line Broken

**After a pass:** the select screen shows M5 The Flying Column as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M5 The Flying Column

July 9, 1755. The Monongahela, eight miles from Fort Duquesne. Role: A Virginia provincial with the vanguard, a ranger or a carpenter (invented). Target 12 to 15 min. Id `a2-monongahela`. **Unreleased: needs an export build.**

- **Start.** Map `set-03-frontier-m6` (900 x 900 m), spawn (-264, 6) facing 90 degrees. Intro `c-intro` 56 s, then play begins. Start hour 11, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-ford` Cross the second ford with your file. | primary, at start | `m-ford` (-290, 0) | 27 |
| `o-road` Stand in the road when the firing begins. | primary | `m-line` (110, 0) | 400 |
| `o-rally` Get across the river to the rally post. | primary | `m-rally` (-410, -150) | 541 |
| `o-scout` Go ahead with the scouts and look at the ground. | optional | `m-scout` (150, -20) | optional |
| `o-carry` Help carry a wounded officer back. | optional | `m-wounded` (70, 8) | optional |
| `o-cartridges` Keep a few cartridges until the river. | optional, at start | - | - |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` card "9 July 1755"; `d-start` 30 s
- `tr-washington` `d-washington` 9 s
- `tr-n1` **choice `n-ford`**
- `tr-cross` `d-cross` 16 s
- `tr-contact` `d-contact` 30 s
- `tr-n2` **choice `n-contact`**
- `tr-fire` `d-fire` 24 s; timer `t-break` 10 s
- `tr-n3` **choice `n-break`**
- `tr-retreat` `d-retreat` 14 s
- `tr-stand` `d-stand` 9 s; **end `o-wi-road`**
- `tr-river` `d-river` 12 s
- `tr-n4` **choice `n-rally`**
- `tr-end-carried` **cutscene `c-end`** 64 s; **end `o-pass-carried`**
- `tr-end-rally` **cutscene `c-end`** 64 s; **end `o-pass-rally`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-ford`: The column is halted at the second ford while the bank is cut for the guns and wagons. Options: `wait`* (heroic), `scout` (neutral), `parade` (neutral). Hesitate: You stood at the water until the sergeant set you in place.
- `n-contact`: The firing has begun in front, and the sergeant is shouting for the road. Options: `line`* (heroic), `cover` (neutral), `back` (dark). Hesitate: You stood where you were while the first volleys went over.
- `n-break`: The line is breaking. The officers are down, and the road is full of smoke. Options: `carry` (heroic), `fire` (neutral), `run`* (neutral). Hesitate: You stood in the road a moment too long.
- `n-rally`: You are at the river. About fifty fighters are behind you, and the rally post is across the water. Options: `stop`* (heroic), `keep` (neutral), `back` (heroic). Hesitate: You were pulled over the river by the nearest hand.

**Fail conditions:** `fc-dead` to `o-fail-down`.

**Outcomes to verify:**

- `o-pass-carried` (pass): Across with a Wounded Officer
- `o-pass-rally` (pass): The Rally Post
- `o-fail-down` (fail): Down on the Road
- `o-wi-road` (whatif): Stand and Be Cut Down

**After a pass:** the select screen shows M6 Edge Hill as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M6 Edge Hill

August 5 and 6, 1763. Edge Hill, near Bushy Run. Role: A packhorse driver with Bouquet's convoy (invented). Target 12 to 15 min. Id `a2-edge-hill`. **Unreleased: needs an export build.**

- **Start.** Map `set-03-frontier-m7` (950 x 950 m), spawn (255, 8) facing 270 degrees. Intro `c-intro` 44 s, then play begins. Start hour 12.4, clear.

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-ring` Bring your string into the ring on the hill. | primary, at start | `m-ring` (150, 0) | 105 |
| `o-stay` Stay with your horses and the wounded through both days. | primary | `m-ring` (150, 0) | 0 |
| `o-hold` Keep your string together as the ring contracts. | primary | - | - |
| `o-carry` Help a wounded soldier into the middle of the ring. | optional | `m-wounded` (190, 20) | optional |
| `o-water` Give your canteen to a wounded man. | optional | - | - |
| `o-horse` Catch a bolting horse. | optional | `m-bolter` (190, -30) | optional |
| `o-post` Stay at your post when other drivers run. | optional | - | - |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` card "5 August 1763"; `d-start` 16 s; timer `t-ambush` 35 s
- `tr-ambush` **cutscene `c-ambush`** 56 s; `d-fall` 15 s
- `tr-n1` **choice `n-fall`**
- `tr-fight1` `d-fight1` 17 s; timer `t-dark` 30 s
- `tr-water` `d-water` 11 s
- `tr-n2` **choice `n-water`**
- `tr-night` `d-night` 22 s
- `tr-n3` **choice `n-night`**
- `tr-dawn` `d-dawn` 20 s; timer `t-contract` 40 s
- `tr-contract` `d-contract` 16 s
- `tr-n4` **choice `n-ring`**
- `tr-sally` **cutscene `c-sally`** 40 s
- `tr-end-clean` **cutscene `c-end`** 64 s; **end `o-pass-ring`**
- `tr-end-slipped` **cutscene `c-end`** 64 s; **end `o-pass-slipped`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-fall`: The convoy has halted on the hill and the troops are drawing back to it. The wounded are being laid in the mid... Options: `bags`* (heroic), `stand` (neutral), `alone` (dark). Hesitate: You stood holding the rope while the fire came across the road.
- `n-water`: There is no water on the hill. A wounded soldier is asking you for yours. Options: `give` (heroic), `keep`* (neutral), `drink` (dark). Hesitate: You held the canteen and the wounded man looked away.
- `n-night`: The night is dark, and no fires are lit. The sentries are soldiers. Options: `post` (heroic), `rest`* (neutral), `slip` (neutral). Hesitate: You lay awake and did neither.
- `n-ring`: The ring is drawing in, and the attackers are pressing at the gap. Options: `stay`* (heroic), `pull` (heroic), `run` (dark). Hesitate: You stood holding the rope while the gap opened.

**Fail conditions:** `fc-dead` to `o-fail-down`, `fc-outside` to `o-fail-open`.

**Outcomes to verify:**

- `o-pass-ring` (pass): Held in the Ring
- `o-pass-slipped` (pass, cap B): Turned Back by a Sentry
- `o-fail-down` (fail): Killed in the Ring
- `o-fail-open` (fail): Outside the Ring
- `o-wi-trees` (whatif): Into the Trees

**After a pass:** the select screen shows M7 The Distributor as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M7 The Distributor

August 14, 1765. Boston. Role: Andrew Oliver, merchant, provincial secretary and stamp distributor. Target 10 to 12 min. Id `a3-distributor`. **Unreleased: needs an export build.**

- **Start.** Map `set-04-boston-m2` (900 x 600 m), spawn (0, -22) facing 180 degrees. Intro `c-intro` 42 s, then play begins. Start hour 9.5, clear.
- **Stage `st-tree`.** Map `set-04-boston-m2` (900 x 600 m), spawn (-10, 105); card "December 17, 1765, noon, The Liberty Tree, Boston".

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-day` Decide what to do while the figure hangs on the elm. | primary, at start | - | - |
| `o-night` Get through the night with your household unharmed. | primary | `m-safe` (0, -49) | 27 |
| `o-letter` Write your letter of 15 August. | primary | `m-desk` (-8, -46) | 9 |
| `o-tree` Be at the Liberty Tree at noon on 17 December. | primary | `m-tree` (-130, 45) | 134 (on st-tree) |
| `o-elm` Look at the figure on the elm yourself. | optional, at start | `m-elm` (-130, 45) | optional |
| `o-sheriff` Hear what the Sheriff has to say. | optional | `m-gate` (0, 16) | optional |
| `o-calm` Keep your household together and calm. | optional | `m-safe` (0, -49) | optional |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` card "August 14, 1765, morning"; `d-day-start` 20 s; timer `t-sheriff` 40 s
- `tr-elm-seen` `d-elm` 18 s
- `tr-sheriff-spawn` timer `t-sheriff-wait` 150 s
- `tr-sheriff-talk` `d-sheriff` 21 s
- `tr-n1` **choice `n-day`**
- `tr-afternoon` `d-afternoon` 4 s; timer `t-dusk` 28 s
- `tr-dusk` card "August 14, 1765, after sunset"; **cutscene `c-dusk`** 44 s
- `tr-crowd-near` `d-crowd-near` 17 s
- `tr-n2` **choice `n-night`**
- `tr-fence` timer `t-coach` 12 s
- `tr-windows` `d-windows` 4 s; timer `t-leave` 40 s
- `tr-leave` `d-leave` 5 s; timer `t-despawn` 25 s
- `tr-morning` card "August 15, 1765, afternoon"; `d-morning` 11 s
- `tr-desk` **choice `n-letter`**
- `tr-tree` card "August 26, 1765"; **enter stage `st-tree`**; `d-tree-start` 13 s
- `tr-tree-near` `d-tree-near` 8 s
- `tr-n4` **choice `n-tree`**
- `tr-end-late` **cutscene `c-end`** 30 s; **end `o-pass-late`**
- `tr-end-paper` **cutscene `c-end`** 30 s; **end `o-pass-paper`**
- `tr-end-oath` **cutscene `c-end`** 30 s; **end `o-pass-oath`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-day`: The Sheriff could not get the figure down, and the crowd at the elm is growing. The Governor has left town. Wh... Options: `excused`* (heroic), `council` (neutral), `wait` (neutral), `door` (dark). Hesitate: You let the day pass without deciding.
- `n-night`: The crowd is in your yard and the fences are coming down. Your household is in the front rooms. Options: `speak` (neutral), `bar`* (neutral), `back` (neutral), `window` (dark). Hesitate: You froze at the door while your household moved without you.
- `n-letter`: It is the afternoon of 15 August. You must write today, and you must choose your words. Options: `waterhouse`* (heroic), `ingersoll` (neutral), `later` (dark). Hesitate: You sat over the paper until the day was nearly gone.
- `n-tree`: Townsmen wait under the Liberty Tree for the public resignation you were called to make. Options: `oath`* (heroic), `paper` (neutral), `refuse` (dark). Hesitate: You hung back at the edge of the crowd, then went forward.

**Fail conditions:** `fc-harm` to `o-fail-harmed`.

**Outcomes to verify:**

- `o-pass-oath` (pass): Under the Liberty Tree
- `o-pass-paper` (pass, cap B): A Paper in Your Place
- `o-pass-late` (pass, cap C): A Day Late
- `o-fail-harmed` (fail): The Front Rooms
- `o-wi-door` (whatif): At the Door
- `o-wi-refuse` (whatif): No Oath

**After a pass:** the select screen shows M8 King Street as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M8 King Street

March 5, 1770. Boston. Role: A Boston sailor (composite). Target 12 to 15 min. Id `a3-king-street`. **Unreleased: needs an export build.**

- **Start.** Map `set-04-boston-m2` (900 x 600 m), spawn (210, -70) facing 270 degrees. Intro `c-intro` 36 s, then play begins. Start hour 14.5, clear.
- **Stage `st-trial`.** Map `set-04-boston-m2` (900 x 600 m), spawn (-118, 24).
- **Segment `seg-woman`.** Spawn (-262, -128).
- **Segment `seg-prince`.** Spawn (-118, 24).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-bee` Join the circle and decide where you stand. | primary, at start | `m-circle` (-262, -150) | 479 |
| `o-survive` Stay alive through the shots on King Street. | primary | `m-ring` (50, 0) | 346 |
| `o-testify` Give your account at the trial, in the words of the record. | primary | `m-stand` (-100, -18) | 46 (on st-trial) |
| `o-circle` Keep the spinning circle together. | optional, at start | `m-circle` (-262, -150) | optional |
| `o-neighbour` Shield a neighbour when the shots come. | optional | - | - |
| `o-carry` Carry a wounded man out of the street. | optional | `m-wounded` (36, 6) | optional |
| `o-hear` Hear what the other witnesses say. | optional | `m-bench` (-122, -8) | optional (on st-trial) |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` **role `seg-woman`**; `d-bee-start` 25 s; timer `t-shop` 26 s
- `tr-shop` `d-shop` 22 s
- `tr-n1` **choice `n-bee`**
- `tr-bee-after` `d-bee-end` 5 s; timer `t-bee-end` 6 s
- `tr-street` card "February 22, 1770"; **role `main`**; card "March 5, 1770, evening"; `d-street` 20 s
- `tr-sentry` `d-sentry` 17 s; timer `t-attucks` 18 s
- `tr-attucks` `d-attucks` 14 s
- `tr-n2` **choice `n-sentry`**
- `tr-preston` `d-preston` 13 s; timer `t-line` 16 s
- `tr-line` `d-line` 11 s
- `tr-n3` **choice `n-line`**
- `tr-n4` **choice `n-shot`**
- `tr-volley` timer `t-safe` 2 s; `d-volley` 9 s
- `tr-after` `d-after` 21 s; timer `t-after-wounded` 22 s
- `tr-wounded` `d-wounded` 12 s; timer `t-street` 40 s
- `tr-carry-done` `d-carried` 3 s
- `tr-end-street` `d-end-street` 13 s; timer `t-trial` 14 s
- `tr-trial` **enter stage `st-trial`**; **role `seg-prince`**; `d-prince-card` 14 s
- `tr-bench` `d-bench` 29 s
- `tr-n5` **choice `n-testify`**
- `tr-end-heard` **cutscene `c-end`** 42 s; **end `o-pass-testified`**
- `tr-end-added` **cutscene `c-end`** 42 s; **end `o-pass-added`**
- `tr-end-silent` **cutscene `c-end`** 42 s; **end `o-pass-silent`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-bee`: The shopkeeper is at the door with English cloth, and the circle has turned to look at you. Options: `pledge`* (heroic), `press` (neutral), `stay` (neutral). Hesitate: You said nothing, and the shopkeeper took her cloth away.
- `n-sentry`: Snowballs are flying at the sentry. A youth in front has one in his hand. Options: `walk` (heroic), `shout`* (neutral), `snowball`* (dark), `between` (heroic). Hesitate: You stood and stared while the crowd decided for you.
- `n-line`: The soldiers have formed a line before the Custom House. Where do you stand? Options: `stay` (neutral), `push`* (dark), `leave` (heroic), `strike` (dark). Hesitate: You were still deciding when the street went quiet.
- `n-shot`: The soldiers are bringing their guns up. You have seconds. Options: `duck` (neutral), `shield` (heroic), `run`* (neutral). Hesitate: You froze, and dropped into the snow at the first shot.
- `n-testify`: You are called to the stand. The court asks what you saw and heard on the night of 5 March. Options: `heard`* (heroic), `more` (dark), `decline` (neutral). Hesitate: You waited at the stand until the clerk called you again, then spoke.

**Fail conditions:** `fc-struck` to `o-fail-struck`.

**Outcomes to verify:**

- `o-pass-testified` (pass): What the Record Says
- `o-pass-added` (pass, cap B): More Than He Said
- `o-pass-silent` (pass, cap C): No Word
- `o-fail-struck` (fail): In Front of the Line
- `o-wi-strike` (whatif): The First Blow

**After a pass:** the select screen shows M9 A Teapot Tonight as Ready (in an export build that holds it); the saved best grade for this mission is set.

---

## M9 A Teapot Tonight

December 16, 1773. Boston. Role: A Boston tradesman, a shipwright (composite). Target 12 to 15 min. Id `a3-teapot`. **Unreleased: needs an export build.**

- **Start.** Map `set-04-boston-m2` (900 x 600 m), spawn (-150, 90) facing 90 degrees. Intro `c-intro` 36 s, then play begins. Start hour 10.5, clear.
- **Stage `st-wharf`.** Map `set-04-boston-m3` (700 x 700 m), spawn (-285, -40); card "December 16, 1773, a quarter to six, Old South Meeting House, Boston".
- **Segment `seg-messenger`.** Spawn (-150, 90).

| Objective | Kind | Marker or zone | From the last point (m) |
|---|---|---|---|
| `o-letter` Carry the printed letter to a representative. | primary, at start | `m-rep-door` (80, -60) | 275 |
| `o-board` Walk to the wharf with your group and go aboard. | primary | `m-ship-a` (140, -22) | 425 (on st-wharf) |
| `o-tea` Destroy the tea, and only the tea. | primary | `m-chest-1` (132, -22) | 8 (on st-wharf) |
| `o-printer` Leave a copy at the printer's shop. | optional, at start | `m-printer` (-120, 82) | optional |
| `o-crew` Tell the crew no harm is meant. | optional | - | - |
| `o-boy` Help the boy off the deck. | optional | `m-boy` (150, -18) | optional (on st-wharf) |
| `o-report` Report the broken lock to your party's leaders. | optional | - | - |

**Beats in script order** (trigger id: what plays; seconds are caption time or timer length):

- `tr-start` **role `seg-messenger`**; `d-seg-start` 36 s
- `tr-n1` **choice `n-letter`**
- `tr-door` `d-delivered` 25 s
- `tr-printer-route` `d-printed` 10 s
- `tr-held` `d-held` 5 s
- `tr-seg-after` timer `t-seg-end` 6 s
- `tr-wharf` **enter stage `st-wharf`**; **role `main`**; **cutscene `c-oldsouth`** 42 s; `d-street` 14 s
- `tr-n2` **choice `n-recess`**
- `tr-march` `d-march` 10 s
- `tr-wharf-head` `d-split` 9 s
- `tr-aboard` `d-aboard` 12 s
- `tr-n3` **choice `n-aboard`**
- `tr-tea` `d-tea` 9 s
- `tr-lock` `d-lock` 9 s
- `tr-n4` **choice `n-lock`**
- `tr-end-held` **cutscene `c-end`** 20 s; **cutscene `c-nations`** 98 s; **end `o-pass-held`**
- `tr-end-printer` **cutscene `c-end`** 20 s; **cutscene `c-nations`** 98 s; **end `o-pass-printer`**
- `tr-end-tea` **cutscene `c-end`** 20 s; **cutscene `c-nations`** 98 s; **end `o-pass-tea`**

**Choice nodes** (historical option marked with an asterisk; the card may time out to the hesitation line):

- `n-letter`: You have a bundle of the printed letter. Where does it go? Options: `deliver`* (heroic), `printer` (neutral), `hold` (dark). Hesitate: You stood in the street and then carried it to a door.
- `n-recess`: The shout is going up for the wharf. Rotch is back, and there is no pass. Options: `wait` (neutral), `cry`* (neutral), `warn` (dark). Hesitate: You stood in the rain until the crowd moved off, then hurried after it
- `n-aboard`: You are on the Dartmouth's deck. The mate is watching your hands, and a boy is by the rail. Options: `tell`* (heroic), `smash` (dark), `pocket` (dark), `boy` (heroic). Hesitate: You stood on the deck until the work began around you.
- `n-lock`: A lock on the hold has broken. Nobody meant it. Options: `report`* (heroic), `replace` (neutral), `silent` (dark). Hesitate: You looked at the lock and left it where it lay.

**Fail conditions:** `fc-cargo` to `o-fail-cargo`, `fc-named` to `o-fail-named`.

**Outcomes to verify:**

- `o-pass-tea` (pass): Only the Tea
- `o-pass-printer` (pass, cap B): By the Printer
- `o-pass-held` (pass, cap C): Held Back
- `o-fail-cargo` (fail): More Than the Tea
- `o-fail-named` (fail): A Name on the Wharf
- `o-wi-warn` (whatif): A Warning

**After a pass:** the select screen shows M10 The Midnight Ride as Ready (in an export build that holds it); the saved best grade for this mission is set.
