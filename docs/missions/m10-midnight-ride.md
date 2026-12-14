# M10. The Midnight Ride: mission script (`a4-midnight-ride`)

> **Status:** FIRST COMPLETE PASS, build-ready script for the vertical slice (task MS-10, historian-mission-designer A, 2026-12-03). It is prose and tables; the typed data file is `src/missions/data/m10-midnight-ride.ts` (written in the slice, with `tests/unit/mission-data-m10.test.ts`), and where the two differ the data wins.
> **Approved by:** the user's mission-list approval (ADR 0011, 2026-12-03, D-14 and D-18). This is Act IV, the first mission of the slice. D-18 applies: the role is a standalone, fixed historical person; nothing carries over from Act I. Choices here never change M11.
> **Primary source:** `docs/research/battles/midnight-ride.md` (cited as **MR**, with its section or table name). Other cites: **MG** = `maps-and-geography.md`; **PP** = `people.md`; **UC** = `uniforms-and-clothing.md`; **WT** = `weapons-and-tactics.md`; **CO** = `docs/missions/campaign-outline.md`; **MHS** = Revere's 1798 letter to Belknap as transcribed on the Massachusetts Historical Society "Our Cabinet" page, re-opened for this script to check wording: https://www.masshist.org/objects/cabinet/april2002/reveretranscription.htm.

**Tag legend (used in every caption row and fact claim).**

| Tag | Meaning |
|---|---|
| **V** | Exact wording (or an exact fragment) returned by a source I opened. The research doc (MR "Attested words") or MHS carries it. "V (fragment)" means only the quoted bit is exact; the rest of the caption is mine |
| **S** | Standard published wording, not re-read in the original. Check before it goes on screen |
| **P** | Paraphrase of something a source says happened or was said, in modern readable English |
| **R** | Reconstruction: the likeliest wording per a museum or scholar, not an attested quote |
| **I** | Invented by me to carry documented events. The History Note says so |
| **G** | A guess about a fact (place, number, look). Not a quote. Must be checked before art or level lock |

**Caption tone tags** are the 11 face presets shared by `Tone` in `src/missions/schema.ts` and `assets-src/pipelines/specs/morph-contract.json`: neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted. Whispered or shouted lines also set `delivery: 'whisper' | 'shout'` in the data file (ADR 0012 S-2).

---

## 1. Header

| Field | Value |
|---|---|
| Mission id | `a4-midnight-ride` (act 4, campaign order 10) |
| Title | The Midnight Ride |
| Title card | **BOSTON, 18 APRIL 1775** / *About ten at night* |
| Role | **Paul Revere**, 40, silversmith, engraver and express rider for the Whig committees. Fixed historical man; no gender pick (PP Part 2, Paul Revere). Outfit: working man's frock coat as a surtout, boots, hat; no wig (MR Game use notes; PP; UC 1 and 2) |
| Target length | **12 to 13 minutes** (about 12.8 by the beat table in section 2.1). The campaign range is 8 to 15 min (ADR 0007). R-B: this is the first mission to trim if the total drifts, so section 12 lists cuts in order |
| Tier | C (CO table). Depiction notes in section 9 |
| Weather and light | Clear, cool, still night after daytime showers; damp roads; no rain at any time; breath faintly visible in the open; clear dawn. Moonrise about 21:55 in the east-southeast, 88 percent lit (waning gibbous); the sky is never dark after 22:00. Sunset 18:49; civil twilight 04:42; sunrise 05:08 (computed) (MR Weather, moon and light). Low river mist is atmosphere only and is flagged (MR Uncertain 13) |
| Season | Spring (no leaves yet beyond bud, G: MG 3.6 says leaf state is not documented) |
| Tide | "Young flood" (rising) at the crossing: Revere's own words (MHS). No exact tide hour is scripted (MR Weather) |

### 1.1 Stages and crops (schema v3 `stages`, up to 2 MapDefs and a handoff)

| Stage | Crop | Terrain and content | Play time |
|---|---|---|---|
| **Stage 1. Boston and the crossing** | **Location set #4, crop M1 "Boston North End and Charlestown" (S6a), 0.96 km2** (lat 42.3630 to 42.3735 N, lon -71.0630 to -71.0530 W; 0.82 km east-west by 1.17 km north-south; about one third water) (MG 3.0, 3.1) | North End streets (Revere House, Old North Church, Copp's Hill), the north shore and Revere's boat, the water gap with HMS *Somerset*, the Charlestown landing, Larkin's house, City Square. The Neck and the tree are not in this crop (MG 3.1) | About 5 min 40 s with the intro |
| **Stage 2. The ride and Lexington** | **Location set #5, crop M2 "Lexington Green", 0.91 km2** (lat 42.4455 to 42.4535 N, lon -71.2380 to -71.2255 W; 1.03 km by 0.89 km) (MG 3.0, 3.3). Plus **three small vignette tiles** R1 Charlestown Neck, R2 Medford, R3 Menotomy (about 0.1 km2 each, MG 3.2) | R1 to R3 are short spline-road set pieces linked by gallop fades, then the ride ends on the M2 crop: the Bay Road east approach, Clarke house, Buckman Tavern, burying ground, the Green, and the west road with the pasture and wood for the capture. The M2b Capture Site strip is **not** loaded: the patrol scene is staged on M2's west edge (ADR 0012 S-8) | About 7 min |

**Stage handoff trigger.** Stage 1 ends when all of these are true: objective O-P3 (horse from Larkin) is complete, the player is mounted, and the player enters zone `z-charlestown-road` (the north-west edge of the M1 crop, about 60 m east and 1,100 m north of the crop's south-west corner, G). The engine plays a 4 to 6 s fade with the segment card "CHARLESTOWN NECK / About eleven at night" and loads Stage 2 at R1. Within Stage 2, the vignettes hand over by the same fade-and-card pattern when the player enters each vignette's exit zone: `z-r1-exit` (Mystic road fork), `z-r2-exit` (Medford bridge), `z-r3-exit` (Menotomy, east end of the Bay Road). Checkpoints sit at each handoff (section 3.4).

**Segment cards** (R-D; each is a short date and place card, 2.5 s, no caption):

| Card | Text | When |
|---|---|---|
| Title | BOSTON, 18 APRIL 1775 / About ten at night | Start |
| Seg 2 | CHARLESTOWN NECK / About eleven at night | Stage handoff, into R1 |
| Seg 3 | MEDFORD / Near midnight | R1 to R2 |
| Seg 4 | MENOTOMY / After midnight | R2 to R3 |
| Seg 5 | LEXINGTON / Around midnight | R3 to the Bay Road, the clock is approximate (MR Uncertain 1: Lexington arrival is 23:30 to 00:30) |
| Seg 6 | THE ROAD TO CONCORD / Between one and two in the morning | Coda start (MR timeline: capture 01:00 to 01:50) |
| Seg 7 | LEXINGTON / About half past four | The trunk beat |

### 1.2 Map geography for the level team (crop-relative, all G until checked in GIS)

Offsets are in meters from each crop's **south-west corner** (E, N). They come from the coordinates in MG 3.1 and MG 3.3 using 1 degree of latitude = 111.2 km and 1 degree of longitude at 42.4 N = 82.3 km. Positions the sources do not give are marked "unrecorded".

| Place | M1 offset (E, N) | Note |
|---|---|---|
| Paul Revere House, North Square | 774, 78 | Survives. South-east corner of the crop (MG 3.1) |
| Old North Church (Christ Church) | 708, 366 | 1740 spire, the tallest structure in Boston (MR Terrain). Present steeple is a 1955 replica; build the 1740 spire |
| Copp's Hill | 593, 522 | Burying ground, eyeline across the river |
| Boat launch ("the North part of the Town") | about 640, 560 | Unrecorded; Revere says only "the North part of the Town" (MHS) |
| *Somerset* anchorage ("the ferry way") | about 400, 730 | Between 42.367 and 42.371 N (MG 3.1). Her station is in the ferry way; the exact point is G |
| Revere's route east of her | waypoint about 520, 750 | "A little to the eastward where the Somerset Man of War lay" (MHS, V) |
| Charlestown landing and City Square | about 250 to 300, 920 to 1040 | Waterfront rebuilt; modern re-enactors use Pier 1 and City Square Park (MR sources 12). The 1775 landing is approximate |
| Larkin's house | about 150, 1000 | City Square or Main Street area (MR Terrain); approximate |
| Warren's door, the start | about 650, 200 | **Unrecorded** in my sources (the player does not need it to be accurate; it is placed so the three errands are 520 m of road) |

| Place | M2 offset (E, N) | Note |
|---|---|---|
| The Green (centre) | about 576, 444 | 42.4495 N, -71.2310 W (MG 3.3, search sources) |
| Buckman Tavern | about 600, 380 | Across Bedford Street from the Green, about 65 m (MG 3.3) |
| Hancock-Clarke house | about 860, 730 | About 0.4 km north-east of the Green (G, MG 3.3) |
| Old burying ground | north-west of the Green, about 520, 560 | G |
| Bay Road, east approach (Revere arrives here) | enters at the east edge, about 1030, 420 | Revere came from Cambridge and Menotomy, so from the **east**, as the regulars did. MG 3.3 says the road "enters from the west for Revere"; that is right only for the walk back from the capture and for the ride out to Concord |
| West road, pasture, wood (the patrol) | west margin, about 60 to 260, 300 to 520 | Capture staged here; the real site is about 4.2 km west (MR sources 10; the fold is flagged) |

---

## 2. Beat sheet and length

### 2.1 Length budget

Seconds are play time at normal speed, assuming a first, competent run with an average of about 9 s spent on each choice (the cap is 15 s). Fixed cutscenes are about 3 min 10 s of the total.

| Beat | Content | s |
|---|---|---|
| 0 | Title card 4 s, intro cutscene 38 s | 42 |
| 1a | North End on foot: errands, patrols, boat | 110 |
| 1b | Crossing, N1, landing | 130 |
| 1c | Charlestown: Conant, Larkin, Devens, mount | 70 |
| ho | Stage handoff fade and card | 6 |
| 2a | R1 Neck, N2, chase | 75 |
| 2b | R2 Medford and the doors, N3 | 55 |
| 2c | R3 Menotomy | 40 |
| 2d | Lexington arrival, Munroe, Hancock and Adams, N4, Dawes | 140 |
| 3 | Coda: ride out, patrol, N5, release, trunk | 100 |
| | **Total** | **768 s = 12 min 48 s** |

A fast run that skips the optional doors and Clarke household comes in near 10 min; a slow one with retries from checkpoint is not timed. Main-path caption time is about 3 min 35 s (section 6 header).

### 2.2 Beats in one line each

1. **Intro.** Boston at night, the army's boats on the far shore, Warren's room, the three jobs.
2. **North End.** Reach the boat: ask a friend to show the signals, fetch boots and surtout, slip past two small patrols and sailors ashore. The Old North steeple lights two lanterns when the first errand is done.
3. **Crossing.** When the player reaches the boat and O-P1 completes, the checkpoint `cp-boat` is taken and the player boards the boat at the start of `p-boat-route`. Two friends row you toward Charlestown, east of the *Somerset*; moon rising behind you. The player steers within the route's corridor and can hold the low key (C) to keep down. **N1** when the watch boat's lantern sweeps the water: "slow and even" sets the rowing order to slow, "row hard" sets it to hard. At the landing O-P2 completes and the player goes ashore.
4. **Charlestown.** Conant, Larkin's horse, Devens's warning. Mount and go. Stage handoff.
5. **The Neck.** Two horsemen under a tree. **N2.** Wheel for the Mystic road; the pursuer's horse sticks in the clay.
6. **The road.** Medford and the Mystic bridge, Menotomy. **N3** sets which doors you knock at.
7. **Lexington.** Munroe at the Clarke house; the "Noise" exchange; Hancock and Adams; **N4**; Dawes arrives.
8. **Coda.** Ride out with Dawes; Prescott overtakes you; the patrol; Mitchell. **N5.** Released on foot; the trunk in Buckman's chamber; the column "upon a full march"; cut to M11.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (cutscene `c-intro`, 42 s including the title card)

| Shot | s | Camera | Content |
|---|---|---|---|
| 0 | 4 | Black, then the title card | BOSTON, 18 APRIL 1775 / About ten at night. Role line under it: *You are Paul Revere.* |
| 1 | 9 | High over Copp's Hill, looking south-west down the harbour | A clear, cool night. Across the water, tiny lanterns and boats at the beach below the Common, where the flank companies are gathering. Church bells; no music yet. Captions i01, i02 |
| 2 | 6 | Pan to the North End roofs, Old North's dark steeple | Candlelit windows, a patrol passing. No caption |
| 3 | 21 | Interior, Warren's room, two-shot, then close on Revere | Warren (candle, papers) gives the task. Captions i03 to i08. Lip and face animation per tone tags |
| 4 | 2 | Cut to the street door opening | Control passes to the player |

On-screen objective after the cutscene: *Send word for the signals. Fetch your boots and surtout (overcoat). Reach your boat on the north shore.* Mission-start date/time for the sky is 22:00 local; moon altitude about 1 degree at azimuth 115 (MR Weather table).

Why these lines: the army's orders to be on the beach "exactly at 10 oClock" and the drill of the flank companies are in Mackenzie's diary (MR Timeline, source 24). Warren's message ("light infantry and grenadiers are marching to the bottom of the Common, where boats are waiting") is Revere's own (MR Timeline, 22:00 row). The lantern's backup purpose is from the PRMA pamphlet (MR Uncertain 3). Warren's room is not located in any source I have.

### 3.2 Objectives

All locations are crop-relative; zone ids are suggestions for the data file. "Complete when" is the trigger condition. HUD wording is short, one line.

**Primary** (all five complete = pass; the engine's `primaryTotal` is 5)

| Id | HUD line | Map location | Complete when | Fail when |
|---|---|---|---|---|
| **O-P1** | Reach the boat | Start about (650, 200) on M1; boat at about (640, 560). Two required errands on the way: the friend near Old North (708, 366) and Revere House (774, 78) | Both errand flags `friend-told` and `boots-fetched` are set (any order), and the player is inside `z-boat`. On completion the checkpoint `cp-boat` is taken and the player boards the boat on `p-boat-route` | Two street challenges inside 90 s (F2) |
| **O-P2** | Cross the Charles unhailed | `z-boat` to `z-charlestown-landing` (about 280, 930) | Player in `z-charlestown-landing` and `somerset-hails` is less than 2. On completion the player goes ashore at the end of the route, then `cp-landing` is taken | `somerset-hails` reaches 2 (F1); N1 option 4 (what-if) |
| **O-P3** | Get Larkin's horse, and ride out of Charlestown | Larkin's house about (150, 1000); the road exit `z-charlestown-road` | Flag `horse-taken` set, player mounted, in `z-charlestown-road`. This is also the stage-handoff trigger | None here |
| **O-P4** | Get through the Neck to the Mystic road | R1 tile, Neck causeway to the Mystic road fork | Player in `z-r1-exit` while mounted and not `taken` | Taken at the Neck (F3); N2 options 3 and 4 (what-ifs) |
| **O-P5** | Warn Hancock and Adams | Hancock-Clarke house, about (860, 730) on M2 | Dialogue `g04` is done with both Hancock and Adams present (flag `told-hancock`) | None. Being late has no fail here (see 3.3) |

**Hand-off beat (not an objective, an ending):** the coda or the stay branch ends with Revere in Buckman Tavern's chamber seeing the column (caption k03); the mission passes when that cutscene completes. This is the "survive to see the regulars arrive" item in MR Objectives; it is the pass trigger rather than a sixth objective so the engine's ratio stays simple.

**Optional** (five; engine's `optionalTotal` is 5)

| Id | HUD line | Location | Complete when | Notes |
|---|---|---|---|---|
| **O-O1** | Confirm the signal with Conant | Charlestown landing, Conant at about (290, 960) | Dialogue `c01` is done | Not available if N1 option 3 was chosen (flag `conant-gone`) |
| **O-O2** | Rouse the Medford captain | R2, Hall's door | Interact with `hall-door` (dialogue e01 to e04 done) | Requires N3 option 1 |
| **O-O3** | Alert three or more houses | Hall's door and two farmhouse doors (R2 and R3) | Counter `doors-knocked` is 3 or more | Three doors, one per speaking household; each interact adds 1, so all three are needed. Revere's own claim is "almost every House" (MHS V fragment). N3 option 4 adds 2 via the boy, which is not enough alone |
| **O-O4** | Help the Clarke household move valuables | Clarke yard, cart at about (840, 700) | Carry 3 bundles from the house door to the cart before Dawes arrives (about 40 s window) | Dorothy Quincy and Lydia Hancock were in the house (MR sources 20, 29) |
| **O-O5** | Carry Hancock's trunk | Buckman Tavern upstairs chamber to the Green edge, about 30 m | Trunk picked up with Lowell and carried to `z-green-edge` | Revere's letter: Lowell "asked me to go to the Tavern with him, to git a Trunk of papers" (MHS, V fragment) |

### 3.3 Fail conditions

| Id | Condition | Result | Notes |
|---|---|---|---|
| **F1** | `somerset-hails` reaches 2 | Fail: **Taken off the river** (`o-fail-hailed`) | Hail 1 comes from a stealth failure or N1 option 2 or hesitation; hail 2 means the watch boat closes |
| **F2** | Two street challenges within 90 s in the North End. A challenge is a patrol that has *seen* you (ADR 0020 `spotted`), not a patrol you merely share a street with: crouch or keep out of its cone and you can visit the friend and reach the boat with no challenge at all | Fail: **Held in the North End** (`o-fail-street`) | The patrols are my staging (G: MR Phases #1 says "army patrols and sailors ashore"; the documented movement is the flank companies marching to the beach, Mackenzie) |
| **F3** | At the Neck: N2 hesitation, or two horse falls (`losses` 2 or more while O-P4 is active), or the run-out timer; "either officer within 3 m for 2 s" is not expressed (section 14, note 6) | Fail: **Taken at the Neck** (`o-fail-neck`) | Revere was not taken there; he wheeled and escaped (MHS) |
| What-if | N1 option 4, N2 options 3 and 4, N5 option 4 | A what-if ending, recorded as a discovered branch | Section 4 |

**Not a fail, on purpose.** Being captured by Mitchell's patrol is the historical outcome. Arriving at Lexington late is not a fail either: the real arrival is disputed by an hour (MR Uncertain 1), the ride is compressed, and the grade's time metric already rewards speed (section 7). MR Objectives had a "too late" cut-off; I dropped it because a timer on compressed travel reads as arbitrary.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
|---|---|---|
| `cp-start` | Intro | Street start |
| `cp-boat` | O-P1 complete (player enters `z-boat`), taken just before the player boards | Boat dock; restoring it boards the boat again. `friend-told` and `boots-fetched` set |
| `cp-landing` | N1 resolved and landing reached (O-P2), taken just after the player goes ashore | Charlestown landing, on foot, flags from N1 |
| `cp-ride` | Stage handoff | R1 start, mounted |
| `cp-neck` | N2 resolved and O-P4 complete | Mystic road fork |
| `cp-lex` | O-P5 complete (warn Hancock and Adams) | Clarke house door, before N4 |
| `cp-patrol` | Capture cutscene, before N5 | Pasture, before the question |

---

## 4. Choice nodes (five)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), and one **hesitate** result per node that fires on timeout. Each option lists its **tone** (historical, neutral, bad, what-if), what happens **inside this mission only**, and a **gradeWeight** in the schema's -1 to +1 scale (the grade mean is described in section 7). A *what-if* is an unhistorical option that ends the mission as a discovered branch; those carry no grade. No choice changes M11. Card labels are short (60 characters or fewer).

### N1. Passing the *Somerset* (Stage 1, the river)

**Trigger:** the watch boat's lantern sweeps into view about 80 m ahead and to starboard; the boat is on a `patrol` path across the ferry way. **Source:** MR Choice N1 and Game use notes; Revere's "a little to the eastward where the *Somerset* lay" (MHS, V fragment).

| # | Card | Tone | Caption on pick | Consequences | gradeWeight |
|---|---|---|---|---|---|
| 1 | Keep to the east side, slow and even | **Historical** | b04, b05 | Sets the rowing order to slow. Stealth cone passes. No detection. Arrival on time. O-O1 stays open | +1 |
| 2 | Row hard and straight across | **Neutral** | b06, b07, b08 | Sets the rowing order to hard. 25 s faster, but one hail: `somerset-hails` +1 and `detections` +1. The player can still hold low (key held) while the watch boat sweeps the second zone (`z-sweep-2`); while the player is holding low, hail 2 does not fire. A second hail is F1 | 0 |
| 3 | Turn back and wait for the watch to settle | **Bad** | b09, b10 | 60 s lost. Conant has gone home: flag `conant-gone` (O-O1 closed) and the Charlestown dialogue uses `c01x`. No detection | -0.5 |
| 4 | Hail the ship and ask for a pass | **What-if (treacherous)** | b11, b12 | Ends in a what-if: **Revere in irons** (`o-wi-irons`). Card: "Revere never did this. The ship's boat takes you aboard, and nobody rides for Lexington by water." | n/a |
| Hesitate | (timer) | Neutral-bad | b13 | You drift toward the ship; one hail (`somerset-hails` +1, `detections` +1); the boat then continues as in option 2 | -0.25 |

### N2. The Neck: two officers (Stage 2, R1)

**Trigger:** the player rides into `z-neck-trigger` and sees two horsemen under a tree about 80 m ahead; one is on the road and one up it. **Source:** the Brief's own example, MR Choice N2, MHS ("I saw two men on Horse back, under a Tree", V fragment; the pursuer's horse sticks in a clay pond).

| # | Card | Tone | Caption on pick | Consequences | gradeWeight |
|---|---|---|---|---|---|
| 1 | Wheel and ride hard for the Mystic road | **Historical** | d03, d04, d05, d06 | A 25 s chase on the causeway and road. The first officer's horse bogs in the `z-clay-pond` zone (soft clay beside the causeway, `footing` 0.7) and he drops back; the second gives up at the road fork. The player must keep the horse upright and off the clay; a fall counts as one `loss`, and two falls before the Mystic road fork is F3 | +1 |
| 2 | Ease back into the shadow and wait | **Neutral** | d07, d08 | After 8 s the second officer rides to cut the road. The chase is 40 s and the clay-pond escape is closed, so the player must out-ride both on the open road. Two falls or capture is F3 (the pond rim is about 4 m off the road line, so only a rider who cuts the corner meets it) | -0.25 |
| 3 | Turn back to Charlestown and warn no one | **Bad, ends the mission** | d09 | What-if: **No warning** (`o-wi-nowarning`). Card: "Charlestown, near midnight. Nobody tells Lexington." | n/a |
| 4 | Ride up and inform on the Patriots | **What-if (treacherous)** | d10, d11 | What-if: **The informer** (`o-wi-informer`). Card: "Revere never did this. Hancock and Adams are not warned." | n/a |
| Hesitate | (timer) | Bad | d12 | The second officer closes the road and you are taken: F3, `o-fail-neck` | n/a |

An earlier outline had a fifth option, "flee the colony" (MR N2). The schema allows 3 to 4 options, and fleeing is the same outcome as turning back, so it is folded into option 3 (approved, ADR 0012 S-6).

### N3. Which doors to wake (Stage 2, R2 fork at Medford)

**Trigger:** the Mystic road meets the Medford road at the bridge; Hall's house stands on the left. **Source:** MR Choice N3; Revere "alarmed almost every House, till I got to Lexington" and "In Medford, I awaked the Captain of the Minute men" (MHS, V fragments). The identification of the captain as Isaac Hall is a later one (MR Terrain, source 32).

| # | Card | Tone | Caption on pick | Consequences | gradeWeight |
|---|---|---|---|---|---|
| 1 | Wake Captain Hall, then knock at the farmhouses | **Historical** | e01 to e07, e12, e13 | Door prompts are active at Hall's door and at two farmhouse doors in R2 and R3 (three doors, `doors-knocked` up to 3). Medford is "on the road" in the epilogue card | +1 |
| 2 | Ride straight on for Lexington | **Neutral** | e11 | No prompts. Fastest arrival. `doors-knocked` stays 0 | 0 |
| 3 | Knock at a house you do not know | **Bad** | e08 | **Invented**: a Loyalist household takes word east. Flag `warned-officers`, `detections` +1, and a mounted officer pair patrols the Bay Road east approach into Lexington (a 20 s stealth stretch). One door counts | -0.5 |
| 4 | Send a boy ahead along the side roads | **Neutral** | e09, e10 | `doors-knocked` +2 (the boy's work), no prompts for you. No time lost | +0.25 |
| Hesitate | (timer) | Neutral | e11 | As option 2 | 0 |

The Loyalist household is unnamed and not a villain: many New Englanders had loyalties to the Crown. It exists only to give a bad option a cost; the History Note says it is invented.

### N4. Hancock and Adams first, or keep riding (Stage 2, Clarke house)

**Trigger:** after dialogue g08, at the Clarke house door. **Source:** MR Choice N4; Revere "told them my errand", asked for Dawes who "had not yet arrived", and about half an hour later "Daws came" (MHS).

| # | Card | Tone | Caption on pick | Consequences | gradeWeight |
|---|---|---|---|---|---|
| 1 | Wait for Dawes, then ride on together | **Historical** | g09, h01, h02 | O-O4 is available while you wait (about 40 s). Dawes arrives. The coda includes Prescott and the full patrol scene | +1 |
| 2 | Press on to Concord alone, at once | **Neutral** | g10, g11 | Skip Dawes and Prescott; the coda has you alone on the road and the patrol stops you at the pasture. Same capture, same N5. The outcome is `o-pass-alone` (grade capped at A, section 7) | 0 |
| 3 | Stay in Lexington and guard Hancock | **Neutral** | g12, g13 | Skip the coda patrol and N5. O-O4 is not played; go straight to the trunk beat. The outcome is `o-pass-stayed` (grade capped at B). The "Concord alarm" is simply not carried by you | 0 |
| 4 | Argue with Munroe and make a scene | **Bad** | g14, g15 | 20 s lost, the household wakes and is upset (a short caption exchange). Then the choice is offered again once, without option 4 | -0.5 |
| Hesitate | (timer) | Neutral | g09 | Munroe nudges you inside to wait; the path continues as option 1 with the weight below | -0.25 |

### N5. Mitchell's questions (Stage 2, coda, the pasture)

**Trigger:** after Mitchell asks his name (j05). **Source:** MR Choice N6 and Attested words table (Revere 1775 deposition, via ABT: https://www.battlefields.org/learn/primary-sources/paul-reveres-deposition-1775). Not played in the `o-pass-stayed` outcome.

| # | Card | Tone | Caption on pick | Consequences | gradeWeight |
|---|---|---|---|---|---|
| 1 | Give your name, admit you are an express, and bluff | **Historical** | j07, j08, j09 | Revere's own bluff: "I told him I esteemed my self a Man of truth" and the boats "were catch'd a ground" and "I should have 500 men their soon" (MR Attested words, V). The officers are uneasy; the patrol turns toward Lexington | +1 |
| 2 | Say nothing | **Neutral** | j10 | Pistol to the head and a 20 s delay; no other change | 0 |
| 3 | Lie about where the stores are | **Bad** | j11, j12 | The officers waste a moment, then doubt you; a second pistol threat; `detections` +1 | -0.5 |
| 4 | Tell them about the stores at Concord | **What-if (treacherous)** | j13 | What-if: **The stores are given up** (`o-wi-stores`). Card: "Revere never did this. He gave his name, and boasted of an army." | n/a |
| Hesitate | (timer) | Neutral | j14 | The pistol threat, a 20 s delay, then as option 2 | -0.25 |

**Hooks, strongest first** (MR game use notes): N2 (documented trick and the Brief's own example), N1 (the *Somerset* row), N5 (Mitchell's documented lines), N4 (Dawes and Prescott), N3 (the alarm network).

---
## 5. Outcomes and the end-of-mission summary

Ten outcomes, so the branch tracker reads "2 of 10 outcomes discovered". Three are passes (the player always gets a real-history pass for reaching Lexington), three are fails, four are what-ifs. A what-if is recorded as discovered but carries no grade and no checkpoint retry text beyond "Retry from checkpoint".

| Id | Kind | Name | How you get it | Summary line (end screen) |
|---|---|---|---|---|
| `o-pass-full` | pass | The Warning Delivered | O-P1 to O-P5, N4 option 1 (or hesitate), N5 any survivable option | You crossed the river, rode the road, woke Lexington, and were stopped by Major Mitchell's patrol on the way to Concord. This is how it went. |
| `o-pass-alone` | pass | Alone on the Concord Road | O-P1 to O-P5, N4 option 2 | You rode on without Dawes and Prescott. The patrol took you anyway. Samuel Prescott, not Revere, reached Concord. |
| `o-pass-stayed` | pass | The Guard at Lexington | O-P1 to O-P5, N4 option 3 | You stayed with Hancock's household and helped carry his trunk as the column came up the road. |
| `o-fail-hailed` | fail | Taken off the River | F1 | The *Somerset*'s boat caught you in the ferry way. Warren's second rider never reached Lexington. |
| `o-fail-street` | fail | Held in the North End | F2 | A patrol held you at the guard until the boats had gone. |
| `o-fail-neck` | fail | Taken at the Neck | F3 | The officers at Charlestown Neck had the road. The real Revere turned and got away. |
| `o-wi-irons` | what-if | Revere in Irons | N1 option 4 | You asked the ship for a pass. Revere never did. |
| `o-wi-nowarning` | what-if | No Warning | N2 option 3 | You turned back. Nobody tells Lexington until the column is on the road. |
| `o-wi-informer` | what-if | The Informer | N2 option 4 | You offered what you knew. Revere did not, and no Whig is known to have. |
| `o-wi-stores` | what-if | The Stores Given Up | N5 option 4 | You told Mitchell about Concord. He had asked only your name. |

**One-line choice summaries** for the end screen's "what each choice led to" panel (schema `summary` per option):

| Option | Summary |
|---|---|
| N1-1 | Slow strokes to the east of the ship got you across unseen. |
| N1-2 | The hard pull drew a hail from the *Somerset*. |
| N1-3 | Waiting cost a minute you did not have, and the colonel had gone home. |
| N1-4 | Asking the ship for a pass ended the ride. |
| N2-1 | You turned and ran for the Mystic road; the pursuer's horse stuck in the clay. |
| N2-2 | Waiting in the shadow let the second officer cut the road. |
| N2-3 | You turned back, and no one warned Lexington. |
| N2-4 | You offered the officers what you knew. |
| N3-1 | You woke the Medford captain and every house you could. |
| N3-2 | You rode straight through; the road stayed dark. |
| N3-3 | A stranger's door sent word east to the officers. |
| N3-4 | A boy ran the side lanes while you rode the main road. |
| N4-1 | You waited for Dawes and rode on together. |
| N4-2 | You went on alone; the patrol took you anyway. |
| N4-3 | You stayed to guard Hancock's household. |
| N4-4 | You argued with the sergeant and lost minutes. |
| N5-1 | You gave your name and bluffed with five hundred militia. |
| N5-2 | You said nothing and the pistol stayed at your head. |
| N5-3 | A false answer about the stores cost you the officers' trust. |
| N5-4 | You gave up the stores at Concord. |

---

## 6. Caption script

**Conventions.**
- Captions only. There is no voice acting; each line is shown as text and drives lip and face animation, using the tone tag as the face preset (morph-contract presets).
- **Duration** (s) is the engine's own rule from `src/missions/captions.ts`: `max(1.5, 0.6 + 0.06 x characters)` seconds at normal caption speed. Authored `durationMs` is only needed in cutscenes (intro, capture, trunk), where I use the same numbers. Speed scaling comes from Settings.
- **Path:** **M** = main path (a competent, historical run). **B** = branch or optional line (a choice result, a patrol challenge, ambient).
- **Speaker** ids: `player` is Revere (shown as "Paul Revere"); `narrator` is a short card line, not a character. `somerset-watch` is an unnamed sailor on the ship; `officer-neck-1` and `-2` are unnamed. Names that sources give: Warren, Conant, Larkin, Devens, Hall, Munroe, Hancock, Adams, Quincy, Lydia Hancock, Dawes, Prescott, Mitchell, Lowell. Rowers are unnamed on purpose (Revere says "two friends"; the names Bentley and Richardson are tradition, MR Uncertain 4).
- **Spelling:** modern American, with period words kept where attested ("surtout", "Regulars", "high Son of Liberty").
- **Lines kept out on purpose:** "The British are coming!" (legend, MR Attested words); "One if by land, two if by sea" (Longfellow 1860); "What a glorious morning for America" (reported 1801 to 1809; not on screen, History Note only); the oaths in the officers' attested speech are removed (MR: "Keep the oath out or soften it").
- **Counts:** 111 lines (main path about 3 min 35 s of caption time; branch lines about 2 min 35 s more, but only about a quarter of them play in one run). The intro's captions run 37 s.

#### 0 Intro (cutscene c-intro)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| i01 | M | narrator | For three days the army has drilled its flank companies in new maneuvers. | neutral | P | 5.0 |
| i02 | M | narrator | Tonight they are ordered to the beach below the Common, with a day's food and no knapsacks. | neutral | P | 6.1 |
| i03 | M | warren | They go tonight, Paul. Grenadiers and light infantry, marching to the foot of the Common. | determined | P | 5.9 |
| i04 | M | warren | The boats are waiting for them there. | determined | P | 2.8 |
| i05 | M | warren | Hancock and Adams are at Lexington. They must hear it from a friend, and tonight. | determined | P | 5.5 |
| i06 | M | warren | Dawes has gone by the Neck. I want you on the water. | determined | P | 3.7 |
| i07 | M | player | If they stop me, the lanterns will tell Charlestown. Two, if they go by water. | determined | P | 5.3 |
| i08 | M | warren | Then go. Quickly, and quietly. | warm | I | 2.4 |

#### 1a North End on foot (Stage 1)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| a01 | M | player | Show the signals. | determined | V (fragment) | 1.6 |
| a02 | M | friend | Two lanterns, for the water. I will see to it. | determined | I | 3.4 |
| a03 | M | player | Be careful. They are everywhere tonight. | afraid | I | 3.0 |
| a04 | M | player | Boots and surtout. Then the boat. | determined | P | 2.6 |
| a05 | B | sailor-1 | Boats for the Common tonight, so they say. | neutral | P | 3.1 |
| a06 | B | sailor-2 | Not our affair. Walk on. | neutral | I | 2.0 |
| a07 | B | sergeant | You there. Stand where you are. What is your business? | neutral | I | 3.8 |
| a08 | B | player | A tradesman, sergeant, going home. | neutral | I | 2.6 |
| a09 | B | sergeant | Then go home, and quickly. This is no night to be about. | contempt | I | 4.0 |
| a10 | B | sergeant | That is twice. You will come with me to the guard. | angry | I | 3.6 |
| a11 | M | rower-1 | She is ready, Paul. The tide has just turned. | determined | I | 3.3 |
| a12 | M | rower-2 | The Somerset lies square in the ferry way. | afraid | P | 3.1 |
| a13 | M | player | Then we pass to the eastward of her. | determined | V (fragment) | 2.8 |

#### 1b The crossing and N1 (Stage 1)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| b01 | M | rower-1 | Easy pulls. Keep the splash down. | neutral | I | 2.6 |
| b02 | M | player | The moon is rising behind us. Keep to the dark water. | neutral | R | 3.8 |
| b03 | M | rower-2 | Her boat. A lantern, off the bow. | afraid | I | 2.6 |
| b04 | B | player | Slow and even. Keep her to the eastward. | determined | V (fragment) | 3.0 |
| b05 | B | rower-1 | That is it. They have not seen us. | neutral | I | 2.6 |
| b06 | B | player | Pull hard! Straight across! | determined | I | 2.2 |
| b07 | B | somerset-watch | Boat ahoy! Who goes there? | angry | I | 2.2 |
| b08 | B | rower-2 | Down, Paul. Get down. | afraid | I | 1.9 |
| b09 | B | player | Back off. We wait until they settle. | neutral | I | 2.8 |
| b10 | B | rower-1 | Every minute we lose, they gain. | exhausted | I | 2.5 |
| b11 | B | player | Boat ahoy! I need a pass to the Charlestown shore! | afraid | I (what-if) | 3.6 |
| b12 | B | somerset-watch | Stand by. We are sending a boat. | contempt | I (what-if) | 2.5 |
| b13 | B | somerset-watch | Boat ahoy! Show yourselves! | angry | I (hesitate) | 2.2 |
| b14 | B | somerset-watch | Heave to, or we fire! | angry | I (second hail, fail) | 1.9 |
| b15 | M | rower-1 | Charlestown. Go, Paul. We have you ashore. | determined | I | 3.1 |
| b16 | M | player | My thanks, both of you. | warm | I | 2.0 |

#### 1c Charlestown (Stage 1)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| c01 | M | conant | Paul! We saw the lights. They go by water, then. | surprised | P | 3.5 |
| c01x | B | larkin | Colonel Conant has gone home. He took the lights for a rumor. Here is your horse. | neutral | I (if N1 option 3) | 5.5 |
| c02 | M | player | By water, to the Cambridge shore, tonight. I need a horse. | determined | P | 4.1 |
| c03 | M | larkin | Take mine. A good horse, and sound. Do not spare him. | determined | I | 3.8 |
| c04 | M | devens | Revere, I passed nine or ten officers on the Lexington road after sunset. Mounted, armed, in no hurry. | afraid | P | 6.7 |
| c05 | M | player | Then I will watch for them. God keep you, gentlemen. | determined | I | 3.7 |

#### 2a R1 Charlestown Neck and N2 (Stage 2)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| d01 | M | player | Two horsemen, under a tree. | afraid | V (fragment) | 2.2 |
| d02 | M | officer-neck-1 | Halt there! | angry | I | 1.5 |
| d03 | B | player | Mystic road! Hup! | determined | I | 1.6 |
| d04 | B | officer-neck-2 | After him! Cut him off at the road! | angry | I | 2.7 |
| d05 | B | officer-neck-1 | Damn it, the horse is stuck fast! | angry | I (the clay pond is in Revere 1798) | 2.6 |
| d06 | M | player | Medford, and every door on the way. | determined | I | 2.7 |
| d07 | B | player | Not yet. Back into the shadow. | afraid | I | 2.4 |
| d08 | B | officer-neck-2 | He is turning off! Ride him down! | angry | I | 2.6 |
| d09 | B | player | I cannot go that way. Back to the town. | sad | I (what-if) | 2.9 |
| d10 | B | player | Officer! I can tell you where Adams and Hancock are. | afraid | I (what-if) | 3.7 |
| d11 | B | officer-neck-1 | Can you, now? | contempt | I (what-if) | 1.5 |
| d12 | B | officer-neck-2 | You there! Stop where you are! | angry | I (hesitate) | 2.4 |

#### 2b R2 Medford and the road, N3 (Stage 2)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| e01 | M | player | Captain! The Regulars are coming out! | determined | R | 2.8 |
| e02 | M | hall | How many, and by what road? | surprised | I | 2.2 |
| e03 | M | player | Their best companies, by water to Cambridge. They will march before dawn. | determined | I | 5.0 |
| e04 | M | hall | Then Medford will be on the road. Ride on, Revere. | determined | I | 3.6 |
| e05 | M | householder | Who knocks at this hour? | afraid | I | 2.0 |
| e06 | M | player | The Regulars are coming out! Light your lamp and pass it on. | determined | R | 4.2 |
| e07 | M | householder | I will pass it on. God speed you. | warm | I | 2.6 |
| e08 | B | householder-loyalist | Rest easy, sir. I will see that word goes where it should. | contempt | I (flagged invention) | 4.1 |
| e09 | B | player | Take the side lanes, lad. Tell every door the Regulars are out. | determined | I | 4.4 |
| e10 | B | boy | Yes, sir! | surprised | I | 1.5 |
| e11 | B | player | Not a light on the road. They will learn it soon enough. | neutral | I | 4.0 |
| e12 | M | woman-farm | My husband is with the company. Is it the troops? | afraid | I | 3.5 |
| e13 | M | player | Yes. Send word to the next house. | determined | I | 2.6 |

#### 2d Lexington arrival and N4 (Stage 2)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| g01 | M | munroe | Halt! Who goes there? The family has gone to bed. You must not make a noise. | determined | I (from Munroe 1825) | 5.2 |
| g02 | M | player | Noise! You will have noise enough before long. The Regulars are coming out! | angry | S | 5.1 |
| g03 | M | hancock | Is that Revere? Let him in. | surprised | I | 2.2 |
| g04 | M | player | Dr. Warren sent me. The troops go out by water tonight. I think they want you, gentlemen, or the stores at Concord. | determined | P | 7.5 |
| g05 | M | adams | Then we must not be taken, and the stores must be moved. | determined | I | 4.0 |
| g06 | M | hancock | My papers are at Buckman's. Lowell will see to them. | determined | I | 3.7 |
| g07 | M | player | Where is Dawes? | neutral | P | 1.5 |
| g08 | M | adams | Not yet come. Rest a little, Mr. Revere. | warm | P | 3.0 |
| g09 | B | player | I will wait for Dawes. Two riders are safer than one. | determined | I | 3.8 |
| g10 | B | player | I cannot wait. Concord must hear of this. | determined | I | 3.1 |
| g11 | B | munroe | Take care on the road, sir. | neutral | I | 2.2 |
| g12 | B | player | I will stay and see you safely away. | warm | I | 2.8 |
| g13 | B | hancock | Then go with Lowell for the trunk when the light comes. | neutral | I | 3.9 |
| g14 | B | player | Is this how you guard Mr. Hancock? Snoring in the yard? | angry | I | 3.9 |
| g15 | B | munroe | Keep your voice down, sir! | angry | I | 2.2 |
| g16 | B | quincy | Mr. Revere, please help us carry what we can down to the cart. | afraid | I (opt. objective) | 4.3 |
| g17 | B | lydia-hancock | The silver first, and the linen. | determined | I (opt. objective) | 2.5 |
| g18 | B | player | At once, madam. | neutral | I | 1.5 |
| h01 | M | dawes | Paul. A long way round by the Neck and Cambridge. Have you told them? | exhausted | I | 4.7 |
| h02 | M | player | They know. We ride on to Concord, then. | determined | I | 2.9 |

#### 3 Coda: the road, the patrol, N5, the trunk (Stage 2)

| ID | Path | Speaker | Line | Tone | Tag | s |
|---|---|---|---|---|---|---|
| j01 | M | prescott | Gentlemen, I am for Concord, and I know every house on this road. | warm | I | 4.5 |
| j02 | M | player | Dr. Prescott is a high Son of Liberty. | neutral | V (fragment) | 2.9 |
| j03 | M | dawes | Then we ride three. Let us rouse the houses. | determined | I | 3.2 |
| j04 | M | officer-1 | Stop! One more step and you are a dead man. | angry | V (oath removed) | 3.2 |
| j05 | M | mitchell | Paul Revere? | neutral | V | 1.5 |
| j06 | M | mitchell | Where have you come from, and at what hour did you leave Boston? | neutral | P | 4.4 |
| j07 | B | player | I am a man of truth. I left Boston at ten. Your boats ran aground, and five hundred of ours will be there soon. | determined | V (assembled) | 7.3 |
| j08 | B | officer-2 | Major, if the country is already roused... | afraid | I | 3.1 |
| j09 | B | mitchell | We are going toward your friends. Run, or let us be insulted, and we shall blow your brains out. | angry | V | 6.4 |
| j10 | B | mitchell | Then we shall carry you along and see if your friends are as silent. | angry | I (option: silent) | 4.7 |
| j11 | B | player | The stores are at Worcester. Concord has nothing. | afraid | I (option: lie) | 3.5 |
| j12 | B | mitchell | We shall see. And if you lie, sir, it is your brains. | contempt | P | 3.8 |
| j13 | B | player | The stores are at Concord, in the town, in barns and the courthouse. | sad | I (what-if) | 4.7 |
| j14 | B | mitchell | Speak, or I will blow your brains out. | angry | P (hesitate) | 2.9 |
| j15 | M | mitchell | You will not ride with reins, sir. | neutral | V | 2.6 |
| j16 | M | officer-2 | Guns, from the meetinghouse. Those are alarm guns, Major. | afraid | I (a volley is in Revere 1775 and 1798) | 4.0 |
| j17 | M | mitchell | Sergeant, take that man's horse. | angry | V (fragment) | 2.5 |
| j18 | M | mitchell | Let him go. We have no more use for him. | neutral | I | 3.0 |
| j19 | M | player | Then I walk. Hancock and Adams must be moved. | exhausted | I | 3.3 |
| k01 | M | lowell | Mr. Revere, Mr. Hancock's papers are in the tavern chamber. Will you come with me? | determined | P | 5.5 |
| k02 | M | player | Aye. Quickly. | determined | I | 1.5 |
| k03 | M | player | The Regulars. Upon a full march. | afraid | V (fragment) | 2.5 |
| k04 | M | lowell | Take the trunk. Mind the militia on the Green. | determined | I | 3.4 |


---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003, item 5). The metrics are the ones in `src/missions/grading.ts`; every number below is something the engine already counts or can count with one counter.

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
|---|---|---|---|
| `objectives` | 30 | Primary objectives done, out of 5 | `primaryDone / primaryTotal`. Always 5 of 5 on a pass, so this is the floor |
| `optional` | 15 | O-O1 to O-O5 done, out of 5 | `optionalDone / optionalTotal`. O-O1 is closed by N1 option 3, O-O2 by N3 options 2 to 4, O-O3 by N3 options 2 (and by hesitation) and 3 in part, O-O4 by N4 option 2 (as noted in section 4); closed items still count in the total, which is a small, honest cost for the choice |
| `choices` | 20 | Mean of the five nodes' `gradeWeight` | `choiceWeights[]`, hesitations included (a hesitation uses the "Hesitate" weight in section 4) |
| `time` | 10 | Speed | `parSeconds` 600, `maxSeconds` 900, measured from the end of the intro to the mission-end cutscene, cutscenes included. Fixed cutscenes are about 190 s, so a fast, clean run is near 560 to 600 s |
| `stealth` | 20 | Times seen | `maxDetections` 4. `detections` counts: each *Somerset* hail, each street challenge, `warned-officers`, N5 option 3 |
| `casualties` | 5 | Horse falls | `maxLosses` 2. `losses` counts each horse fall on the Neck chase or the road (MR Grade inputs: "No lethal fall or horse injury") |
| `accuracy` | 0 | Not used | No weapon is fired in this mission (WT section on missions: "No musket; a pistol on Revere's saddle (G), unused") |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 30 }, { metric: 'optional', weight: 15 },
    { metric: 'choices', weight: 20 },
    { metric: 'time', weight: 10, parSeconds: 600, maxSeconds: 900 },
    { metric: 'stealth', weight: 20, maxDetections: 4 },
    { metric: 'casualties', weight: 5, maxLosses: 2 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

### 7.2 Worked examples (checked against the formulas in `grading.ts`)

| Run | objectives | optional | choices | time | stealth | casualties | Score | Grade |
|---|---|---|---|---|---|---|---|---|
| Clean historical: all five optional, every node historical, par time, no detections, no falls | 30 | 15 | 20 | 10 | 20 | 5 | 100 | **S** |
| Good: 3 of 5 optional, N3 boy (+0.25) instead of doors, one hail, time 0.6, no falls | 30 | 9 | about 18 | 6 | 15 | 5 | about 83 | **A** |
| Ordinary: 2 of 5 optional, three neutral or bad nodes (N3 bad), two detections, one fall, time 0.3 | 30 | 6 | about 11 | 3 | 10 | 2.5 | about 63 | **B** |
| Struggling: 1 optional, three bad or neutral nodes, three detections, two falls, over max time | 30 | 3 | about 6.5 | 0 | 5 | 0 | about 45 | **C** |

### 7.3 Outcome caps (schema `cap`)

| Outcome | Cap | Reason |
|---|---|---|
| `o-pass-full` | none | Historical path |
| `o-pass-alone` | A | You skip Dawes and Prescott and never test N5 with company; the best run is still very good, but the full path is richer |
| `o-pass-stayed` | B | You never ride on or face Mitchell; O-O4 and the coda are not played |

### 7.4 Counters the engine tracks

`somerset-hails` (0 to 2), `detections` (0 to 4+), `doors-knocked` (0 to 3, or 2 from the boy), `losses` (horse falls), `taken` (bool), `conant-gone`, `warned-officers`, `friend-told`, `boots-fetched`, `horse-taken`, `told-hancock`, and the five choice ids with the option taken.

---

## 8. NPCs, groups, props and horses

Behaviours are names from `BEHAVIORS_V1` in `src/missions/registries.ts` (`idle`, `goto`, `patrol:<path>`, `ride:<path>`, `guard:<zone>`, `stop-travellers:<zone>`, `follow:<target>`, `escort:<target>`, `flee:<place>`, `crowd:<zone>`, `panic`, `scripted`, and so on). Outfits are the ones in UC section 9.1: M1 civilian man family, M2 regimental coat family, M3 woman. Face column: **U** = unique face, **P** = a face from the shared pool (ADR 0010: only named, hero-level people get unique heads).

### 8.1 Named people

| Id | Who | Where (crop-relative) | Behaviour in plain words | Outfit | Face |
|---|---|---|---|---|---|
| `player` | Paul Revere, 40 | Starts near (650, 200) on M1 | Player. Walks and runs in the North End, steers a boat, rides a horse | M1 artisan or gentleman: dark frock coat as a surtout, boots, round hat, no wig. Copley (MFA, 1768) shows him in shirt sleeves and a waistcoat without a wig (PP; I did not open the MFA record) | U |
| `warren` | Dr. Joseph Warren, 33 | Intro room only | `scripted` in the cutscene | M1 gentleman, dark coat, own hair (G: PP has no description) | U |
| `friend` | "A friend" Revere asked to make the signals | At a house near Old North, about (690, 340) | `idle`, then `scripted` at the errand | M1 artisan, shirt sleeves under a waistcoat | P |
| `rower-1`, `rower-2` | Two unnamed friends who row you | At the boat, about (640, 560) | `scripted` rowing, then `idle` after landing | M1 artisan, rolled sleeves, knit caps | P (2) |
| `conant` | Col. William Conant | Charlestown landing, about (290, 960) | `idle` at the landing, `goto` the player when you land | M1 gentleman, plain coat | P |
| `larkin` | Deacon John Larkin | His house, about (150, 1000), with the horse | `idle`, `scripted` at the handover | M1 middling, dark coat and hat, the deacon's plain dress (G) | P |
| `devens` | Richard Devens, Committee of Safety | By Larkin's gate | `idle`, `goto` the player | M1 gentleman | P |
| `officer-neck-1`, `-2` | Two unnamed British officers on horseback under the tree | R1, under the lone tree on the Neck causeway | `stop-travellers:z-neck` | M2 officer: scarlet coat, gorget and sash under a plain riding cloak (G: Revere does not describe their dress; the cloak keeps night readability and avoids a regiment label) | P (2) |
| `hall` | Captain Isaac Hall of Medford (the identification is later; flag) | R2, at his door | `idle`, steps out when you stop | M1 militia captain: civilian layers, cockade or ribbon (UC 1.1, rank cockades), no uniform | P |
| `householder`, `woman-farm`, `householder-loyalist`, `boy` | Unnamed farm and village people on the road | R2 and R3 farmhouses | Door prompts: `idle` indoors, step to the door when you stop; the boy `goto` the road on N3-4 | M1 farmer; M3 working woman (night: bedgown and cap); boy: a smaller M1 (see asset list) | P |
| `munroe` | Sgt. William Munroe, 33 | Clarke house door, about (850, 700) | `guard:z-clarke-door` | M1 militia: civilian layers, musket, powder horn (UC 1.2) | U |
| `guard-1` to `guard-8` | Munroe's guard of eight | Around the Clarke house | `guard:z-clarke-door`, 3 visible at once, the rest silhouettes | M1 militia | P |
| `hancock` | John Hancock, 38 | At the upper window, then the door | `scripted` | M1 gentleman, banyan or coat thrown on over a nightshirt (G) | U |
| `adams` | Samuel Adams, 52 | In the Clarke front room | `scripted` | M1 gentleman, plain dark coat, own hair (UC 2) | U |
| `quincy` | Dorothy Quincy, Hancock's fiancee | Clarke house door | `idle`, `scripted` at O-O4 | M3 middling: night gown or bedgown, cap, shawl | P |
| `lydia-hancock` | Lydia Hancock, his aunt | Clarke house yard | `idle` | M3 middling, same | P |
| `dawes` | William Dawes, 30 | Arrives on the Bay Road from the east, then rides out with you | `ride:p-dawes-arrival`, then `follow:player` | M1 artisan or tanner: working coat, boots | U |
| `prescott` | Dr. Samuel Prescott, about 23 | Overtakes you on the west road | `ride:p-prescott` | M1 civilian, a young physician's plain coat | U |
| `mitchell` | Major Edward Mitchell, 5th Foot | The pasture, west margin | `stop-travellers:z-pasture`, then `scripted` | M2 officer, 5th Foot (green facings, narrow red lace, UC 9.3) under a riding cloak; mounted | U |
| `officer-1` to `officer-5` | The rest of the patrol (names unknown, MR Forces) | The pasture and wood | `stop-travellers:z-pasture`; 3 visible at a time | M2 officers, mixed facings from UC 9.3, no regiment named | P (3) |
| `lowell` | John Lowell, Hancock's clerk | Clarke house, then Buckman's chamber | `follow:player` for the trunk beat | M1 gentleman or clerk | P |
| `sergeant`, `sailor-1`, `sailor-2` | A British army sergeant and two seamen ashore. The sergeant leads patrol 1 (see `g-patrol-1`); he is the speaker of a07 to a10 | North End streets | `patrol:p-patrol-1` (starts 3.2 m ahead of the privates, two file slots, on the same loop, so he is not a duplicate body) and `crowd:<zone>` | M2 sergeant (mock scarlet, halberd, UC 3.4); M1 sailor (check shirt, short jacket, trousers, knit cap, UC 5.5) | P |
| `somerset-watch` | Unnamed lookout on HMS *Somerset* and her boat's crew | The ship and the boat | `guard:z-somerset-deck`; the boat `patrol:p-somerset-boat` | M1 sailor; naval officer of the watch is **not researched** (UC 5.5, "Naval officers: Gap"); use a plain dark coat (G) pending research | P |

### 8.2 Groups and crowds (keep the count low for the Low preset)

| Group id | What | Count (visible at once) | Where | Behaviour |
|---|---|---|---|---|
| `g-north-end` | Townspeople, mixed: white and free Black Bostonians, men, women, an enslaved person among them as part of the town (see section 9), a few children | 6 | North End streets, near Old North | `crowd:z-north-end` (drifting, staying clear of patrols) |
| `g-patrol-1`, `g-patrol-2` | British army foot patrols: one sergeant and three privates each (in patrol 1 the sergeant is the separate actor `sergeant`, so the group is 3 privates; patrol 2's group of 4 includes its sergeant) | 4 and 4 | Two street loops in the North End | `patrol:p-patrol-1` and `p-patrol-2`. Cone of vision 25 m, half angle 40 degrees; see the player at night within 12 m, or within 25 m if the player is lit or running |
| `g-wharf-sailors` | Seamen ashore at the wharf | 3 | Near the boat launch | `crowd:z-wharf` |
| `g-transport-lights` | The flank companies on the beach and the boats at the Common, seen across the water | Light sprites and 5 to 6 silhouettes only | South-west, off-crop, along the horizon | `scripted` (a few lights move) |
| `g-somerset-boat` | The *Somerset*'s watch boat: petty officer and 5 rowers | 6 | The ferry way | `patrol:p-somerset-boat` across the gap; lantern cone 30 m |
| `g-charlestown` | Townspeople at the landing | 4 | Charlestown waterfront | `crowd:z-landing` |
| `g-medford` | Two militiamen waking at Hall's yard | 2 | R2 | `idle` then `goto` the road |
| `g-lexington-green` | Parker's company drawn up on the Green, seen in the final beat | 12 full figures, the rest silhouettes (the same pool M11 uses) | The Green | `line-hold` (idle in formation), with the Buckman men beside it |
| `g-patrol-mitchell` | See officers above | 6 mounted | The west road | As above |
| `ambient-dogs` | 3 dogs on the road | 1 at a time | R2, R3 | `idle`, bark on approach (audio only) |

### 8.3 Props and horses

- **Revere's boat:** a small rowboat, about 4.5 m, two pairs of oars (G; Revere says only that two friends rowed him, MHS). **No muffled oars and no petticoat** (folklore, MR Uncertain 5); the rowers just keep a low stroke.
- **HMS *Somerset*:** a two-decker ship of the line with the hull side, gun ports, masts and rigging as a static anchored model with lit stern and bow lanterns (the ship was "winding" on a young flood, MHS, V fragment: she swings on her cable, so animate a slow yaw of a degree or two). She had 68 guns (RMG plan record "70, later reduced to 68"; Graves's January 1775 count via J. L. Bell) and her captain was Edward Le Cras (named in Graves's report as Bell quotes it); see MR Uncertain 14 and `naval-war.md` section 5.1. Neither goes on screen or in a caption.
- **Watch boat:** a ship's cutter with a lantern on the bow.
- **Lanterns:** hand lantern (street and house), two **steeple lanterns** at Old North (two lights in the belfry stage; nobody is shown holding them, because who showed them is disputed, MR Uncertain 2).
- **Old North Church:** the 1740 wooden spire, the tallest structure in Boston (MR Terrain; the 1955 replica and the 1804 and 1954 collapses are in the History Note only).
- **Revere House** (exterior and a door), **Hancock-Clarke house** (exterior, door, upstairs window), **Buckman Tavern** (exterior and an upstairs chamber, one interior room for the trunk), **meetinghouse** (1713, exterior), **burying ground** gate and stones.
- **Props to carry:** boots and surtout (a dressing animation or a fade; no new mesh), Hancock's **trunk** (a wooden chest about 80 cm), three **bundles** and a **cart** for O-O4 (silver and linen).
- **Pasture bars:** a stone wall with removable rails (Revere's own detail, MR Landmarks, Map 2), the wood edge and a road verge.
- **Horses:** `larkin-horse` (a dark bay or brown; **unnamed**, "Brown Beauty" is a 1930 genealogy's claim, MR Uncertain 11), `horse-neck-1`, `horse-neck-2`, `dawes-horse`, `prescott-horse`, the patrol's 6 horses (sharing the shared horse mesh with colour variants), `sergeant-horse` (a tired horse; Mitchell has Revere's taken for the sergeant). **Tack:** a plain saddle, saddlebags, a holstered pistol on Revere's saddle that is never fired (WT, G).
- **Vignette dressing for R1 to R3:** a lone tree on a causeway between marsh and mud on both sides, the clay pond, a plain road sign or milestone post for Medford, the Mystic bridge, a farmhouse and barn, a village tavern lit at one window for Menotomy (the Black Horse Tavern, MR Terrain), stone walls.
- **Mark's gibbet: no prop.** See section 9.

---

## 9. Depiction and respectful-handling notes

- **British officers and sailors** are professionals doing a job. Mitchell is rough but follows orders and ends by letting Revere go; he is not a cartoon (MR Game use notes). Mitchell's pistol is a documented threat, not a torture scene.
- **Boston's people.** The North End crowd includes free Black Bostonians and enslaved people as part of the ordinary town (MR Game use notes). No enslaved person is playable and none is a speaking role here (D-07, R-E). No caricature.
- **Mark.** Revere's letter fixes the Neck "nearly opposite where Mark was hung in Chains" (MR Terrain, Mark). Mark was enslaved, executed in 1755; his body was hung in chains on Charlestown Common (MR source 7, Paul Revere House). **There is no gibbet, no body and no jump scare.** Instead, when the player reaches `z-r1-exit` after N2, a quiet place card appears for 5 s: *"Near here, on Charlestown Common, an enslaved man named Mark was hung in chains in 1755. Revere used the place as a landmark."* and it is added to the History Notes. This is a Tier C review item (D-14 does not apply, no Native content). I have not confirmed how long the gibbet stood or its exact site (MR Terrain).
- **The Loyalist household** (N3 option 3) is invented, unnamed and not a villain; the Note says so.
- **Women at Clarke house** have no lines beyond what O-O4 needs; the sources do not give them speeches (PP, Quincy and Hancock).
- **Margaret Gage** is not dramatized as Warren's informant (MR Uncertain 6).
- **Violence:** none in this mission. There is no killing and no wounded, and the BRIEF's Blood and Gore toggle has nothing to do here.
- **No Native characters** appear; the mission claims no Native content.

---
## 10. History Notes card and honest limits

### 10.1 The card (shown after the mission; 199 words counting the dramatized lines)

**What happened**

On 18 April 1775 Joseph Warren learned that British troops would leave Boston. He sent William Dawes by land and Paul Revere by water to warn John Hancock and Samuel Adams at Lexington. Revere was rowed past HMS *Somerset*, borrowed Deacon John Larkin's horse, escaped two officers near Charlestown Neck and woke houses on the road. At Lexington he gave the warning. Riding on, he met Samuel Prescott. Major Edward Mitchell's patrol stopped them. Prescott reached Concord and Dawes got away. Revere was held about an hour and let go on foot.

**What was dramatized**

- Conversations are invented. The events come from Revere's accounts.
- The real ride was about 12 miles. The game compresses it.
- You steer the boat. Revere was rowed. The rowers' names are tradition.
- He did not cry "The British are coming." The likeliest words were "The Regulars are coming out."
- "One if by land, two if by sea" is Longfellow's, from 1860. Revere was one of many riders.
- Munroe's reply is known only from 1825. His words here are invented.
- Street patrols and the Loyalist house are invented.
- Revere named the gibbet of Mark, an enslaved man executed in 1755, as a landmark. The game shows a card.

**What the sources cannot settle** (`limits`, 75 words, shown under its own heading)

- Revere gave only two clock times that night, about 10 and about 11. Every other time is an estimate, and published timelines differ by up to an hour.
- Revere's accounts disagree on how many British officers Richard Devens saw on the Lexington road: nine in 1775, ten in 1798.
- Historians disagree on how Warren learned of the march. Some credit an informant close to General Gage. Others argue he read the signs in Boston himself.

**Sources** (schema `SourceRef`: title and URL; all https)

| Title | URL |
|---|---|
| Massachusetts Historical Society, Paul Revere to Jeremy Belknap, c. 1798 (transcription) | https://www.masshist.org/objects/cabinet/april2002/reveretranscription.htm |
| Massachusetts Historical Society, Paul Revere's deposition (fair copy) | https://www.masshist.org/database/98 |
| American Battlefield Trust, Paul Revere's Deposition, 1775 | https://www.battlefields.org/learn/primary-sources/paul-reveres-deposition-1775 |
| National Park Service, Minute Man National Historical Park, April 19, 1775 | https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm |
| National Park Service, Paul Revere Capture Site | https://www.nps.gov/places/paul-revere-capture-site.htm |
| Paul Revere Memorial Association, Paul Revere's Ride: The Real Story | https://paulreverehouse.org/wp-content/uploads/2016/08/PRMA-Paul-Reveres-Ride-r032019.pdf |
| Paul Revere House, What Did Paul Revere Actually Say? | https://www.paulreverehouse.org/revisit-the-ride-what-did-paul-revere-actually-say/ |
| Paul Revere House, Mark Hung in Chains | https://www.paulreverehouse.org/?p=4619 |
| Journal of the American Revolution, Dissecting the Timeline of Paul Revere's Ride | https://allthingsliberty.com/2014/04/dissecting-the-timeline-of-paul-reveres-ride/ |
| Journal of the American Revolution, Dr. Joseph Warren's Informant | https://allthingsliberty.com/2014/04/dr-joseph-warrens-informant/ |
| Frederick Mackenzie, A British Fusilier in Revolutionary Boston (1926) | https://archive.org/details/ABritishFusilierInRevolutionaryBoston_392 |

The text above, `limits` and the Warren's Informant source row included (DATA-01), is the `historyNotes` block in `src/missions/data/m10-midnight-ride.ts`, word for word. Earlier count (R-20, before `limits`): whatHappened 92 words, dramatized 107, total 199. The validator's rule on `historyNotes` is only that sources be https; the 200-word limit is the BRIEF's.

### 10.2 Honest limits (the longer note; suggested as a "Learn more" panel under the card, or kept in this doc if the card must stay short)

1. **What Revere said.** "The British are coming!" appears first in an 1822 dinner-party account of a Lexington man shouting at the sight of bayonets (MR Attested words). The Paul Revere House says the likeliest wording at doors was "The Regulars are coming out" (R). The "Noise! You'll have noise enough before long" exchange with Sgt. Munroe is printed in Munroe's sworn statement of 7 March 1825, 50 years later; J. L. Bell raises the possibility that the editor shaped the wording (MR Attested words, Uncertain 8). Revere's own 1798 letter does not mention Munroe (MHS). I treat it as **reported later (S)**.
2. **The lanterns.** Revere says only that he asked "a friend" to "make the Signals" (MHS, V fragment). The church's account has Robert Newman and John Pulling Jr. holding two lanterns for about a minute; J. L. Bell concludes both were probably involved and Capt. Thomas Barnard watched below; the Newman and Pulling families' stories date from the 1870s (MR Uncertain 2). The lanterns were a backup to alert Charlestown if Revere could not get out; Revere did not wait for them (MR Uncertain 3). In the game nobody is shown holding the lanterns.
3. **Dawes and Prescott.** The story that Dawes rode up to a farmhouse and shouted to imaginary comrades to scare off pursuers is family tradition and not in the mission (MR Uncertain 7). That Prescott was courting a Lexington woman is also a legend flagged by the ABT (MR Attested words, source 17); it is not in the mission. Revere says Prescott overtook the two of them after they left Lexington (MHS), which is what the coda plays. Dawes's arrival time is disputed (00:00, 00:30, about 01:00; MR Uncertain 1).
4. **The ride is compressed.** The real ride was about 12 to 13 miles (MR Terrain). The Neck, Medford and Menotomy are short set pieces. The capture happened about 4.2 km west of the Green (MR Terrain, source 10); it is staged at the west edge of the Lexington map.
5. **The clock.** Revere gives only "about 10 oClock" and "about 11 o'Clock" (MR Uncertain 1). Arrival at Lexington runs from 23:30 to 00:30 depending on the source; the capture from 01:00 to 01:50; the release about 02:30. The segment cards give ranges, not minutes.
6. **Moon, tide, weather.** Moonrise about 21:53 to 21:56, 87 to 88 percent lit (Olson and Doescher; my own check, MR Weather). The only tide fact is Revere's "young flood" (MHS). The weather has no diary for the night; "clear, cool" follows Revere's "pleasant" and the Blue Hill reconstruction (MR Weather). The river mist is atmosphere (MR Uncertain 13).
7. **Officers.** Nine in Devens's 1775 report and the Lexington scouts' deposition; ten in Revere's 1798 recollection; Revere meets two, then four, then six more (MR Uncertain 10). Only Mitchell is named in my sources. Their dress is not described anywhere I read; the riding cloak and officer's coat are mine (G). The "tree", the clay pond and the "new tavern" on the Neck road have no confirmed 1775 location (MR Uncertain 15).
8. ***Somerset*.** She lay in the ferry way and was "winding" on a young flood (MHS). She had 68 guns (RMG plan record "70 guns, later reduced to 68"; Graves's January 1775 count as J. L. Bell quotes it) and Captain Edward Le Cras is named in Graves's report as Bell quotes it (MR Uncertain 14; `naval-war.md` sources 3, 4 and 14). The count and the name stay off screen and out of game text.
9. **The rowers and the oars.** Revere says "two friends" rowed him (MHS). Joshua Bentley and Thomas Richardson are traditional names and the second is shaky (MR Uncertain 4). The muffled-oars-with-a-petticoat story is folklore (MR Uncertain 5). Revere was a passenger; letting the player steer is a game liberty.
10. **"Boats aground."** Revere told Mitchell the regulars' boats were aground and 500 militia would be at the landing (MHS and MR Attested words, V). The accounts of the embarkation I read do not describe an aground boat, though the troops did land in marsh (MR Uncertain 12). It is a bluff or a rumor; its effect on the officers is attested.
11. **Hancock and Adams.** Their lines here are invented. "What a glorious morning for America" is reported 1801 to 1809; Beck argues it was not said at the first shots (MR Uncertain 16); it is not used. Their journey to Burlington and Woburn with Dorothy Quincy and Lydia Hancock is not shown (MR Timeline, 03:00 row).
12. **The trunk.** Revere's letter has Lowell asking him "to git a Trunk of papers" and says they "went up Chamber" at the tavern and saw "the British very near, upon a full March" (MHS). MR says "an upstairs window"; the letter says "Chamber", so the game's window is a staging choice (G).
13. **Mark.** Handled as a place card, not a prop (section 9).
14. **Warren's informant.** Fischer and others propose Margaret Kemble Gage; Beck argues Warren reasoned from what he saw ("his only informant was his own two eyes"). The mission takes no side and does not show Mrs. Gage (MR Uncertain 6). Revere's long closing passage about Dr. Benjamin Church is not evidence of what Church did on 18 April (MR Uncertain 17); Church does not appear.
15. **Earlier rides.** Revere's 16 April ride to Lexington and the lantern agreement with Conant are in the 1798 letter only (MR Timeline); the mission starts on the 18th.

---

## 11. Asset needs and pack size

Sets #4 (Boston) and #5 (Lexington-Concord) own the terrain, buildings and common props; items below are the **mission-unique** and **hand-offs to set packs**. ADR 0010 planning averages: **2 MB Low and 5 MB High** for a mission-unique pack. All sizes are **G** (estimates from meshopt .glb and KTX2 at 512 / 1K tiers; the art lead owns the real numbers).

### 11.1 Mission-unique list

| Item | For | Low MB | High MB | Note |
|---|---|---|---|---|
| HMS *Somerset* hull, rigging and lanterns (about 5k tris Low) | Crossing | 0.45 | 1.00 | A static ship with a slow yaw. **Could be shared with M13 as a harbour backdrop; if so, move it to set #4** |
| Rowboat with oars; watch-boat cutter with lantern | Crossing | 0.12 | 0.25 | Reusable in M9 and M14 (D-19) |
| Lanterns (hand and steeple) | Street, church | 0.03 | 0.05 | Emissive sprites for the Low preset |
| Hancock's trunk, three bundles, a cart | O-O4 and O-O5 | 0.05 | 0.10 | Small |
| Revere's outfit: surtout over frock coat, boots | Player | 0.15 | 0.35 | Variant of M1, boots and a long coat are not in UC 9.1 yet |
| Unique heads: Revere, Warren, Mitchell, Hancock, Adams, Munroe, Dawes, Prescott (8) with face morphs | Cutscenes | 0.56 | 1.60 | Everyone else uses pool faces (section 8.1) |
| A boy figure (small M1) | N3 | 0.05 | 0.10 | |
| Night sky: moon disc and glitter strip, mist cards | Stage 1 and 2 | 0.05 | 0.10 | Mist is optional; flagged |
| Audio: oars and water, hooves on road and causeway, dogs, door knock, lantern clink, a distant bell, night ambient | All | 0.50 | 1.00 | No voice. SFX under CC0 (credits row needed) |
| Mission data (TypeScript chunk, captions, triggers) | All | 0.07 | 0.07 | About 60 to 70 KB minified (G) |
| Unique animations: rowing loop, knocking, mounting, dismounting, holding a lantern, carrying a trunk | All | 0.20 | 0.30 | Some may be in the shared kit already |
| Vignette tiles R1 to R3 plus the west margin: heightmaps, splat, prop lists | Stage 2 | 0.15 | 0.40 | Dressed from the Lexington-Concord kit (stone walls, farmhouses, tavern) |
| **Total** | | **2.38** | **5.32** | Slightly over 2 and 5 |

**If the Somerset hull moves to the set pack, the mission-unique total is about 1.93 Low and 4.32 High**, inside the planning averages. **Other options if needed:** share the unique Hancock, Adams and Dawes heads with M11 and M12 (they appear later), and drop the mist cards.

### 11.2 Set-pack items this mission needs (not counted above)

- **Set #4:** North End streets and houses (Georgian and vernacular wood), wharves and finger piers, Old North Church with the 1740 spire, Copp's Hill, Revere House, Charlestown waterfront and houses, flat water with a rising-tide edge and a moon glitter pass.
- **Set #5:** Lexington Green, meetinghouse (1713), Buckman Tavern, Hancock-Clarke house, burying ground, Bay Road, stone walls with bars, post-and-rail fences, farmhouses and barns, an orchard in bud, a wood edge, a tavern for Menotomy.
- **Common kit:** horse mesh and rig, M1, M2 and M3 body families, militia and officer outfits, a musket (for the militia on the Green), cart.

### 11.3 Level-team markers, zones and paths (suggested ids)

- **Stage 1 paths:** `p-patrol-1`, `p-patrol-2`, `p-somerset-boat`, `p-boat-route` (the player's boat route, east of the ship; the corridor stays at the engine default of 20 m either side of the line, about 40 m wide, so the data sets no `corridor`), `p-transport-lights`. **Zones:** `z-north-end`, `z-wharf`, `z-boat`, `z-somerset-deck`, `z-charlestown-landing`, `z-landing`, `z-charlestown-road`.
- **Stage 2 paths and zones:** `p-ride-r1`, `p-ride-r2`, `p-ride-r3`, `z-neck-trigger`, `z-neck`, `z-clay-pond` (circle at 270, 462 radius 13, `footing` 0.7), `z-r1-exit`, `z-r2-exit`, `z-r3-exit`, `z-clarke-door`, `p-dawes-arrival`, `p-prescott`, `z-pasture`, `z-green-edge`.

---

## 12. Trims, environment hours and architect rulings

### 12.1 If the mission runs over (R-B), cut in this order

| Order | Cut | Saves | Side effects |
|---|---|---|---|
| 1 | N5 and the Mitchell scene become one captured cutscene card (keeps the capture and the release) | about 60 s | Lose one choice node (still 4); `o-wi-stores` removed |
| 2 | R3 Menotomy becomes a fade; O-O3 needs two doors (the R3 door is lost) | about 35 s | Lose the late alarm door |
| 3 | The two North End patrols and F2 | about 25 s | `o-fail-street` removed; stealth only on the river |
| 4 | O-O4 Clarke household | about 25 s | Optional only, so time saved only for players who did it |
| 5 | Intro to 30 s (drop shots 2 and part of 1) | about 12 s | Warren's lines stay |
| | Total | about 157 s | Mission about 10 min 10 s |

N1, N2, N3 and N4 stay in every version, so the 2-node minimum is safe.

### 12.2 `setEnvironment` hours for the sky (weather clear throughout)

Start 22.0; crossing 22.3 to 22.75 (moon altitude 1 to 7.5 degrees, azimuth 115 to 122); handoff 23.0 (10 degrees, 125); Medford 23.5; Menotomy 23.9; Lexington 0.2 (about 18 degrees, 137 at 00:00); the road to Concord 1.3 (about 24 degrees, 150 at 01:00); the trunk beat 4.5 (civil twilight 04:42; the moon is washed out and high in the south-west, my estimate and not computed). Moon figures are from MR Weather, moon and light.

### 12.3 Architect rulings (ADR 0012, S-1 to S-14)

1. **Vignettes:** Stage 2's one MapDef holds M2 plus R1 to R3 as tiles of up to 0.1 km² each, packed along one edge (map rectangle ≤ 1.3 km²). R1 is free movement (the N2 chase); R2 (the N3 fork) and R3 are gallops on a spline. If the map comes out over 1.3 km², R2 and R3 become montages.
2. **Tone tags:** the contract's 11 names are the schema's `Tone`; whisper and shout go in `delivery`.
3. **Boat:** a boat on a spline (E-14) with slow, steady and hard paces, up to ±20 m lateral offset and a hold-low key. **Horse chase:** E-10's horse with a fall counter that feeds `losses`.
4. **Street patrols:** kept, using E-11 perception (vision cone plus a challenge line and a delay). Trim step 3 cuts them if E-11 slips.
5. **Time metric:** `elapsedSeconds` stops during pause, cutscenes, cards and the choice freeze, so the 600 s par stands.
6. **N2:** the fold into "turn back" is approved.
7. **Mark:** the 5 s place card at `z-r1-exit` is approved as written in section 9.
8. **Capture:** staged on M2's west edge; no third MapDef.
9. **Arrival direction:** Revere arrives from the east. `maps-and-geography.md` §3.3 is corrected.
10. **Overlap with M11:** fine; M10 ends before any shot.
11. **Heads:** Hancock, Adams, Dawes and Munroe go in the set #5 pack (shared with M11 and M12); Revere, Warren, Mitchell and Prescott stay in this mission's pack.
12. **Naval watch outfit:** a plain dark coat (G).
13. ***Somerset* hull:** goes in the set #4 pack (M13 reuses it). This mission's pack then comes to about 1.9 MB Low and 4.3 MB High.
14. **Summaries:** the section 5 one-liners go into the `summary` fields in MD-SLICE.

---

## 13. Sources used for this script

Citation style follows MR: the research doc's own numbered sources are reached through its sections (cited as "MR ..."). Items I opened myself for this script:

- Massachusetts Historical Society, Paul Revere to Jeremy Belknap, c. 1798 ("Our Cabinet" transcription), opened 2026-12-03: https://www.masshist.org/objects/cabinet/april2002/reveretranscription.htm. Supports the wording checks in sections 6 and 10 ("the Ship was winding", "took my Boots and Surtout", "two men on Horse back, under a Tree", "an Instant I was surrounded by four", "a high Son of Liberty", "Voley", "Trunk", "upon a full March"). The fetch tool returns passages of up to 125 characters, so long passages are paraphrased in my notes and only fragments are marked V.
- Everything else comes from the research docs listed in the header (MR, MG, PP, UC, WT, CO), the ADRs (0003, 0007, 0008, 0010, 0011), BRIEF 5a and 5b, and `src/missions/schema.ts`, `grading.ts`, `captions.ts` and `registries.ts` for the engine rules. No Wikipedia source is used.

**Items still to verify before data lock (G or S):** the wording of g02 (S) against Phinney 1825; every crop-relative offset in 1.2; the Warren and Clarke house placement; the outfit notes for officers and the naval watch; the 64-gun and Le Cras claims (not used in text); the size estimates in 11.1.

---

## 14. Data notes (MD-SLICE-10, `src/missions/data/m10-midnight-ride.ts`)

Where the script and the schema disagree, the schema wins. Each gap below is how the data file resolves it.

1. **Intro length.** Shot lengths come from `captionDurationMs`, not the script's round numbers: the shot with i01 and i02 runs 11.1 s (script 9) and the Warren shot runs 25.6 s (script 21). The intro is 49 s, not 42. There is no per-shot caption start, so the captions run from the start of the cutscene.
2. **No move or teleport action.** Tile handoffs (R1 to R2 to R3, Lexington, the coda, the trunk beat) are six same-role segments (`seg-neck`, `seg-medford`, `seg-menotomy`, `seg-lexington`, `seg-coda`, `seg-trunk`). `switchRole` repositions the player and shows the card. The Charlestown handoff is `enterStage` plus `switchRole seg-neck`, with no stage card, so only the segment card shows. NPCs cannot be moved either, so Dawes and Prescott are on the map from the start (`idle`) and ride their paths when told; `follow:player` brings them to the coda spawn. The two Bay Road officers (N3 option 3) are actors, not a group, because groups have no `mount`.
3. **Doors.** The script has three doors, one per speaking household (Hall, `householder`, `woman-farm`), and O-O3 (`doors-knocked` 3 or more) needs all three (ADR 0012 S-47). The boy gives +2 and the Loyalist house +1, so neither reaches 3. Door prompts cannot be switched on and off by data; the triggers only fire after N3 option 1, and the door markers only show then.
4. **Hails.** `somerset-hails` is a counter. Hail 1 (N1 option 2 or hesitation) adds one hail and one detection. Hail 2 fires when a hail has already been counted, the watch boat and the player are both in `z-sweep-2`, and the player is not holding low (`not boatLow`, ADR 0015); F1 reads `dialogueDone b-second-hail` so the line plays before the fail. Holding low is therefore the escape from hail 2.
5. **Street challenges (F2).** Since E-11a a patrol's sighting is visible to conditions (ADR 0020). Each of the four triggers `tr-ch-a-first`, `tr-ch-a-second`, `tr-ch-b-first` and `tr-ch-b-second` reads `{ kind: 'spotted', by }`: street A is `any(spotted g-patrol-1, spotted sergeant)` (the sergeant leads that patrol and speaks the lines), street B is `spotted g-patrol-2`. There is no zone gating, because a sighting is already local (25 m cone, shorter at night, crouching and still). Zone contact alone no longer counts, so the friend at Old North, who stands inside `z-street-a`, can be visited unseen. A spot does not count a detection by itself (ADR 0020 rule 4): each trigger adds one with `addDetection`. A first challenge sets `ch-a` or `ch-b` for 90 s (a timer and a cool-down trigger each); a challenge from the other patrol inside that window plays a10 and fails. Triggers fire once, so each patrol can issue one challenge per mission. `z-street-a` and `z-street-b` stay in the data as level and debug zones.
6. **N2 limits.** "Officer within 3 m for 2 s" cannot be expressed. F3 reads the hesitation flag `taken`, or a run-out timer (`t-neck-limit`: 75 s after the wheel, 90 s after the wait) with O-P4 not complete, or two horse falls: `{ kind: 'stat', stat: 'losses', atLeast: 2 }` while O-P4 is still active (ADR 0018). Each fall of the ridden horse adds 1 to `losses` (ADR 0012 S-3) and M10 has no other loss source (no actor or group sets `countsAsLoss`, and no weapon is fired), so `losses` is the fall count. It also runs through the whole mission, so a fall in Charlestown counts toward the two. After O-P4 completes, further falls still cost grade (`casualties`, `maxLosses` 2) but no longer fail the mission. The two timers are G and need a playtest. The N2 wait option also shifts the second officer onto `p-neck-cut` after 8 s.
7. **N4 option 4 (argue).** Re-offering the same node cannot hide option 4, because options belong to the node, and the runtime keeps only the last answer for a node, so the -0.5 weight is replaced by the re-offer's answer. The 20 s loss is not expressed. A second node would make six choices, against the script's five.
8. **N4 option 3 (stay).** Section 4 and section 7.3 agree that O-O4 is not played in that branch (ADR 0012 S-46). The data plays g12 and g13, then the trunk beat. The Clarke household lines g16 to g18 play only on the wait branch.
9. **Pass timing.** The script ends the mission when the chamber cutscene completes. The data ends it when the player carries the trunk (or walks) to `z-green-edge` after the chamber scene, 2 s after arrival, so O-O5 can be scored first. The k03 cutscene (`c-chamber`) is entered by interacting with `m-chamber`.
10. **Hesitation and the three passes.** The three endings read flags (`with-dawes`, `went-alone`, `stayed`), because a hesitation is not matchable by a `choice` condition. N4 hesitation sets `with-dawes` through the same action list as option 1.
11. **Boat and horse.** The boat controller (E-14) and the mount interaction are engine-side: the data boards the player on `p-boat-route` when O-P1 completes (after `cp-boat`), puts the player ashore when O-P2 completes (before `cp-landing`), and the data places Larkin's horse (`{ do: 'horse', mount: 'horse-bay', at: 'm-larkin' }`, ADR 0018) when O-P2 completes, before `cp-landing`, so a restore brings it back; E mounts it and O-P3 reads `playerMounted`. The horse is a bay (a dark bay or brown in the research; the name "Brown Beauty" is not used). Revere's role has no `mount` on foot; the ride segments carry `mount: 'horse-bay'`. The player's pistol has 0 rounds (`rounds: 0`).
12. **Character archetypes.** `ActorDef` has no outfit field, so wardrobes are archetype ids in `src/missions/data/registries.ts` (`civilian-gentleman`, `civilian-artisan`, `civilian-farmer`, `civilian-woman-working`, `civilian-woman-middling`, `civilian-boy`, `sailor`, `naval-watch`, `redcoat-sergeant`, plus the shared `militia-man` and `redcoat-*` ids). The unique-head people are bound to their actor ids by the art pipeline. `ambient-dogs` is audio only (`snd-dog-bark`), with no group.
13. **Stage 2 layout.** One map of 1030 x 1206 m (1.24 km2, under the 1.3 km2 cap): the M2 crop on the north 890 m and the three 300 x 300 m tiles in a strip along the south edge. All offsets are in the header of the data file. Positions the script marks G stay G.
14. **Caption count.** 111 distinct lines. c04 and c05 appear in two dialogues (the Charlestown variants), so the dialogue map holds 113 entries. Delivery: `whisper` on the secrecy lines (a01 to a04, a11 to a13, b01 and b02, b04, b05, b08 to b10, b15, d07), `shout` on hails, orders and the Munroe retort.
15. **History Notes.** The card now carries the Mark line (S-7) and drops "He was one of dozens of riders that night" and the lantern backup sentence to stay under 200 words (test: at most 200).
16. **S-37 counters** are used as ruled: `addFlag` for `somerset-hails` and `doors-knocked`, `addDetection` for each hail, street challenge, the Loyalist house and N5 option 3, `flagAtLeast` for O-O3 and F1's trigger.
17. **Map ids (S-50).** Stage 1 is `pack: 'set-04-boston'`, `terrain: 'set-04-boston-m1'`; stage 2 is `pack: 'set-05-lexington'`, `terrain: 'set-05-lexington-m2'` (shared with M11). The mission's own unique pack carries the mission id and is not named in the map.
18. **Cutscene sounds (S-52).** The church bells of script 3.1 shot 1 are the cue `{ at: 6, sound: 'snd-bell-distant' }` on `c-intro` (inside the 11.1 s Copp's Hill shot, which starts at 4 s). `c-capture` and `c-chamber` have no sound in the script and no cues.
19. **Alarm guns (j16).** Officer 2's "Guns, from the meetinghouse" is not in a cutscene, so the trigger `tr-release` plays `snd-alarm-gun` (new registry id, non-positional) as `j-release` starts, just before j16 names the sound.

**Update 2026-12-11 (MD-12).** `m-chamber` and `m-trunk` stand at the tavern door, at (83, -99.5) and (88.5, -99.5) in map metres, 2 to 7 m off the front wall, not at the building's centre (85, -93) and (88, -90): the tavern's body collider reaches 4.5 m from its centre and the interact reach is 2.6 m, so the centre markers could not be used and the ending, which waits on the chamber, was unreachable. The matching props in `midnight-ride-s2.ts` moved with them. `g09` (the wait) and `g16` to `g18` (the Clarke household) are now one dialogue, `g-wait`, so the player's answer and the household's request no longer show at the same time.

**Update 2026-12-11.** The `c-chamber` camera is now outside the tavern (the kit has no interior): on the Green side at (80, 2.0, -112), looking up at the lit upper window at (85, 5.4, -93). The caption (the player's "The Regulars. Upon a full march.") carries the scene; the length is unchanged.
