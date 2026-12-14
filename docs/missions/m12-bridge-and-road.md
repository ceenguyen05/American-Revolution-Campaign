# M12. The Bridge and the Road Back (`a4-north-bridge`): mission script

> **Status:** REVISED in MS-12b (2026-12-03, historian-mission-designer A) to ADR 0012 S-27 to S-35, from the first complete pass of MS-12. Build-ready script for the third slice mission. It is prose and tables that map one to one onto `MissionDef` (schema v3, including the ADR 0012 additions: `playerFired`, `playSound`, `casualty`, `countsAsLoss`, `ActorDef.mount`, and for M12 the condition `ammoAtMost`, `RoleDef.rounds` and the action `showCard`). The typed file is `src/missions/data/m12-bridge-and-road.ts` (MD-SLICE-12); section 16 lists every place where the script and the schema differ.
> **Approved by:** ADR 0011 (D-20, D-21; R-A two stages, R-D role segment) and the M12 sheet of `campaign-outline.md`. Choices here never change M13. D-18: the Acton man is a standalone composite; nothing carries over from Act I.
> **Primary source:** `docs/research/battles/lexington-concord.md` (cited as **LC**, by section or table). Other cites: **MG** = `maps-and-geography.md`; **PP** = `people.md`; **UC** = `uniforms-and-clothing.md`; **WT** = `weapons-and-tactics.md`; **OUT** = `campaign-outline.md`. Pages I re-opened on 2026-12-03 for this script are the **W** list in section 14.

**Tag legend (every caption row and fact claim).**

| Tag | Meaning |
|---|---|
| **V** | Exact wording (or an exact fragment) from a source I opened for this script or that LC carries as V. "V (via NPS)" means the park page quotes a diary and I did not open the diary; "V (fragment)" means only the quoted bit is exact |
| **S** | Standard published wording, reported later or with variants, not checked in the original. Check before it goes on screen |
| **P** | Paraphrase of something a source says happened or was said, in modern English |
| **R** | Reconstruction: the likeliest wording per a scholar or museum, not an attested quote |
| **I** | Invented by me to carry documented events. The History Notes say so |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Whispered or shouted lines also carry `delivery: 'whisper' | 'shout'` (ADR 0012 S-2). **Choice tags** map onto the schema as in M11: *historical* = `historical: true`; *neutral* = tone `neutral`; *bad* = tone `dark`, play goes on; *what-if* = tone `dark` plus `endMission` to a `whatif` outcome; the schema's `heroic` tone is used for the options that score best.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the lidar crop and the NPS GIS are in; the script depends on relationships, not on exact positions.

---

## Summary

- **Premise.** 19 April 1775. Stage 1: you are a minuteman in Captain Isaac Davis's Acton company on the ridge above Concord's North Bridge, a little after nine, with smoke rising over the village. You march down by twos behind Davis and Major John Buttrick, hold fire through three warning shots, stand through the British volley that kills Davis and Abner Hosmer, fire on Buttrick's word, take the bridge, and decide what to do for a wounded regular. Stage 2: the same day from the other column. A cut to Meriam's Corner at about half past twelve, where you are a private of the light company of the 23rd Foot (Royal Welch Fusiliers) on Lt. Col. Smith's retreat. You cross Elm Brook under fire, climb Brooks Hill, count 36 rounds against a long road, break or hold when the column starts to run, see Percy's guns, pass through Menotomy as a witness and reach Charlestown Neck at about seven.
- **Two stages, one role segment.** Stage 1 is crop M3 (set #5), Stage 2 is crop M4 (set #5), handed off with `enterStage`. The redcoat private is one `switchRole` segment with its own date and place card (ADR 0011 R-D). The Acton man never returns: `endMission` ends the mission during the segment (S-28). Percy's relief, Menotomy and the Neck are cutscene captions and History Notes on the M4 road, each opened by a `showCard` date and place card (S-32); there is no third map.
- **Five choice nodes** (3 to 4 options each, plus a hesitate result): the ridge, three shots in the water, the wounded man, thirty-six rounds, the run. Seven outcomes: two passes (one capped at B), two fails, three what-ifs.
- **Length.** 13 min 46 s on a first play by the beat table (section 2), 13 to 14 inside the 8 to 15 range. M12 is on the R-B trim list; section 12.1 lists cuts in order.
- **Not in the mission:** a kill score (no `accuracy` metric), any violence offered against a wounded or helpless man (S-34), a scalping or any mutilation shown, a stage of Percy's Menotomy fight, Pitcairn (he belongs to M11), any Native character, any playable person who was enslaved at the time.

## Changes from the outline sheet (OUT, M12)

The outline sheet was a proposal; these differences are deliberate and were put to the architect, who ruled on them in ADR 0012 S-27 to S-35 (section 15).

1. **Stage 2 opens straight into the segment.** OUT had a militia beat at Meriam's Corner (LC G4 C1, C2) and then the private. Playing the Acton man for a minute and then cutting would cost about 90 s and an extra choice node, and the segment would not carry the Brooks Hill and road beats. The redcoat view takes the funnel.
2. **"Clear the west bank" is wrong in OUT.** The militia came down the west side; Laurie's guard stood on the east bank and fell back toward the village (LC Timeline, G3). The objective is "Take the bridge".
3. **A fifth node, N5 "The run"**, is added to OUT's four (B1 ridge, B2 shots, B4 wounded man, D1 rounds). It uses De Berniere's "we began to run rather than retreat in order" and the officers' bayonets (V via NPS). It is the first trim in the order that costs a node (12.1, step 4).
4. **B4's "Strike the wounded man" is dropped (S-34).** Rule for every mission: the player is never offered violence against a wounded, captive or helpless person. N3 keeps water, musket and carry. The hatchet incident stays as a sourced and contested History Notes item (the Park Service says it is believed; British claims of scalping are unproven). See sections 9 and 10.
5. **No ammunition fail.** LC G6 lists "out of ammunition with the Neck still ahead" as a fail. An empty box is a state, not a death: it is the condition `ammoAtMost 0` (S-27), the sergeant says "fix bayonets" (`tr-empty`), the optional objective `o-rounds` is missed, and the player can still march. The mission fails on death or when the dusk timer runs out (`fc-left`).
6. **B3 (Buttrick's order) is a scripted beat, not a node.** Davis and Hosmer die by `casualty` actions; no option changes that.
7. **The private is in a flank company (G).** The 23rd's battalion companies came with Percy and were the rear guard from Lexington (LC Forces, Mackenzie); only the 23rd's grenadier (29) and light (35) companies were with Smith (LC Forces). A light company man is at Meriam's Corner, then at the head of the column from Lexington (Mackenzie: the flank companies "stayed at the head ... where indeed, latterly, the fire was nearly as severe as in the rear", LC Forces). Which of the 23rd's flank companies was where at the bridge or at Meriam's Corner is not documented.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `schemaVersion` | 3 |
| `id` | `a4-north-bridge` |
| `act`, `order` | 4, 12 |
| `title` | The Bridge and the Road Back |
| Title card (built from `date` and `place`) | **CONCORD, 19 APRIL 1775** / *About nine in the morning* |
| `date` | `{ start: '1775-04-19', label: 'April 19, 1775, about nine in the morning' }` |
| `place` | `{ name: 'Old North Bridge, Concord', region: 'Massachusetts Bay', lat: 42.4690, lon: -71.3506 }` (a reference-site coordinate, so **G**: MG 3.4) |
| `role` | `{ title: 'An Acton minuteman (composite)', sex: 'male', side: 'patriot', outfit: 'militia-minuteman', loadout: ['militia-musket', 'cartridge-box', 'powder-horn'], rounds: 17 }` (the militia box block of 17, UC 1.2; S-27), no `historicalFigure`, no `mount` |
| Sex | **Male, fixed.** Militia service was by law for men 16 to 60 (LC Forces, NPS militia page); the Acton minute company is 37 men, all men (ABT). No female pick is offered |
| `targetMinutes` | `[13, 14]` |
| `map` (stage `start`) | `pack: 'set-05-lexington'`, `terrain: 'set-05-lexington-m3'` (S-50), `sizeMeters: [1000, 800]` (0.80 km2), `spawn: { position: (-135, 0, 35), headingDeg: 90 }`. Crop box: 42.4659 to 42.4731 N, **-71.3581 to -71.3459 W** (ADR 0012 S-30; `maps-and-geography.md` 3.4 is corrected to match) |
| `stages` | One: `st-meriam`. `map`: `pack: 'set-05-lexington'`, `terrain: 'set-05-lexington-m4'` (S-50), `sizeMeters: [990, 780]` (0.77 km2, MG 3.5 box 42.4560 to 42.4630 N, -71.3290 to -71.3170 W), `spawn: { position: (-250, 0, -90), headingDeg: 100 }`. `environment: { startHour: 12.5 }`. **No `card`** on the stage: the segment card carries the date and place (see below) |
| `segments` | One: `seg-private-23rd`. `role: { title: 'A private of the 23rd Foot, light company', sex: 'male', side: 'british', outfit: 'british-light-infantry', loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'], rounds: 36 }` (36 rounds at `switchRole`, S-27; no `historicalFigure`; the man is invented, called **Hughes** in captions). `card`: `date: { start: '1775-04-19', label: 'April 19, 1775, about half past twelve' }`, `place: { name: "Meriam's Corner, Concord", region: 'Massachusetts Bay', lat: 42.4595, lon: -71.3242 }` (NPS, via a search result in MG 3.5, so **G**). `spawn: (-250, 0, -90)`, heading 100. Card text on screen: **THE ROAD BACK** / *Meriam's Corner, 19 April 1775, about half past twelve* |
| `environment` | `{ startHour: 9.0, weather: 'clear', season: 'spring' }`, no `timeScale` (time moves by `setEnvironment`, section 12.2) |
| `intro` | `{ cutscene: 'c-intro', seconds: 36 }` |
| Location set | #5 Lexington-Concord road (M3 then M4; shares the kit with M10 and M11) |
| Sensitivity tier | C (OUT). Depiction notes in section 9 (killing, a wounded man, Menotomy, Black militiamen) |

### Weather, light and season (research basis)

- **Clear, cool morning, a light breeze, drying roads.** The Blue Hill reconstruction gives a cool, clear dawn, afternoon cumulus and no rain on the 19th (LC Weather, source 33); the day's weather is disputed (some authorities say warm, one says "cold, windy, with a bright sun", search excerpt only). Game default: clear all day. Mud from the 18th's showers is likely but undocumented (LC). No fog (it would also triple the misfire rate, WT 6.1 row 17).
- **Smoke is the documented atmosphere.** The militia on the ridge saw "huge volumes of smoke" over the village and feared the town was being burned (Coburn; NPS April 19: "Seeing smoke over town, they feared the Regulars were burning Concord"). Powder smoke from volleys is cosmetic and tactical (WT 5.2). Smoke columns lean east in a light westerly (wind direction is **G**).
- **Sun (computed by me, rough, plus or minus 3 degrees, G; sunrise 05:08 and sunset 18:50 are LC's).** About 40 degrees up in the east-south-east at 09:00, about 45 at 09:30; about 58 near due south at 12:30; about 40 in the west-south-west at 15:00; about 18 in the west at 17:00; just above the horizon at 18:30. Civil twilight ends 19:16. The moon set about 08:00 and rises at about 22:57, so there is no moon in this mission (LC Weather).
- **Trees and ground.** Bare to budding branches with early buds, pale new grass, plough and pasture, orchards just coming into bud (D-23; MG 7.3 spring rules; LC says orchard bloom is undocumented). Doolittle's plates show leafed trees; Blue Hill's reading of that is an inference (LC Weather). Wet meadows on both banks at the bridge (MG 3.4).

### 1.1 Stages and handoff

| Stage | Crop | Content | Play time |
|---|---|---|---|
| **Stage 1. The North Bridge** | M3 (set #5), 0.80 km2 | The ridge with Buttrick's house and the Muster Field, the lane down to the causeway (about 183 m by 12 m, with a low stone wall on its north side), the timber bridge over the Concord River, the east bank with the road to the village, Emerson's house (the Old Manse) and Elisha Jones's house, wet meadows both banks, smoke on the southern skyline. The village (Wright Tavern, courthouse, jail yard) and Barrett's farm are off the crop (MG 3.4) | About 7 min 30 s with the intro |
| **Stage 2. Meriam's Corner and the road back** | M4 (set #5), 0.77 km2 | Meriam Hill, the Elm Brook bridge, the Meriam house and barns, Brooks Hill (folded close, see section 1.2), the Bay Road east for about 0.6 km with farms and stone walls. The road's east end stands in for the Lexington heights, Menotomy, the Cambridge junction and Charlestown Neck by dressing and `setEnvironment` only | About 6 min |

**Stage handoff.** Stage 1 ends when the post-bridge window closes: `tr-standoff` plays `c-standoff` (30 s, narrator only, hour 10 to 12.3), and the same action list then runs `enterStage st-meriam` and `switchRole seg-private-23rd` (S-28). Actions in a list run in order and `enterStage` holds the list until the map is loaded, so no player control exists between the two, and a stage with no card shows only the segment card. E-06 tests both. The segment is the last playable beat: `endMission` ends the mission while the segment is active, and `MAIN_ROLE` is never restored (S-28). A checkpoint `cp-meriam` follows at once. Stage 1 groups and actors are unloaded by the engine; flags, objectives and timers carry over (ADR 0003 v3).

**Cards (S-32).** The title card (4 s) and the segment card (4 s) open the two stages. Percy's halt, Menotomy and the Neck each open with a `showCard` action, `{ do: 'showCard', card: { date, place }, text?, seconds? }`. It holds like a stage card: the clock stops and the rest of the action list waits, so the card shows first and the cutscene follows it. The cutscene captions no longer carry the time and place. `place.lat` and `place.lon` are left out (the ground is not pinned down, G).

| Opens | `card.date` (`start`: `1775-04-19`) label | `card.place` (`region`: Massachusetts Bay) | `text` (160 characters or fewer) | `seconds` |
|---|---|---|---|---|
| Percy's halt (`tr-percy`) | April 19, 1775, about three in the afternoon | East of Lexington | Lord Percy brings a fresh brigade and two guns to meet the column. | 5 |
| Menotomy (`tr-menotomy`) | April 19, 1775, late afternoon | Menotomy (now Arlington) | none | 4 |
| The Neck (`tr-neck`) | April 19, 1775, about seven in the evening | Charlestown Neck | none | 4 |

On screen: **EAST OF LEXINGTON** / *19 April 1775, about three in the afternoon* and the one line; **MENOTOMY** / *19 April 1775, late afternoon*; **CHARLESTOWN NECK** / *19 April 1775, about seven in the evening*.

### 1.2 Map geography for the level team (all G)

Offsets are **centre-origin metres (x, z)**, computed from the crop boxes with 1 degree of latitude = 111.2 km and 1 degree of longitude at 42.47 N = 82.2 km (MG 3.0 uses 82.3). The SW-corner offsets in brackets are for GIS checking.

**Coordinates re-derived for S-30.** The M3 box is 42.4659 to 42.4731 N, -71.3581 to -71.3459 W (about 1,003 m by 801 m). Every M3 offset below, including the M3 zones, markers and paths in 1.3, was built on this box. It is the shift MS-12 proposed (0.003 degrees of longitude, about 246 m at 42.47 N), so the content already sat about 246 m west in map-local x of where the old box (-71.3611 to -71.3489, the bridge at x of about +362) would have put it, and no M3 number moved in MS-12b. I re-checked by script: the bridge at 42.4690 N, -71.3506 W is about 616 m from the west edge and 386 m from the east edge (0.6 and 0.39 km, as S-30 says), at centre-origin (115, 56), which the tables round to (117, 55). The M3 offsets are relational blockout (G) anchored on the bridge. **M4 is not touched by S-30**: its box and offsets are as before, and only the Brooks Hill row follows S-31.

**M3 North Bridge** (centre = SW corner + 500 E, 400 N). Bridge at 42.4690 N, -71.3506 W: SW offset (617, 345), centre (117, 55).

| Place | Centre (x, z) | Note |
|---|---|---|
| Bridge (timber, loose planks, replaced 1770) | (117, 55); west end (100, 55), east end (134, 55) | Length not found; about 18 m (G) |
| Causeway, 183 m by 12 m, crowned sandy clay, stone wall on its north side | foot (-83, 55) to west bridge end (100, 55) | NPS cultural landscape inventory via MG 3.4 (opened there) |
| Muster Field and ridge top (Capt. David Brown's cow pasture; the militia hill) | (-90, 15) | NPS inventory puts the British guard here, Coburn and OUT put the militia here; see 14 limit 8 |
| Maj. John Buttrick's house, other ridge houselots (Flint, Brown, Ephraim and Willard Buttrick) | (-170, -5), (-200, 20), (-150, -40) | Five houselots on the ridge (MG 3.4); positions G |
| Rev. William Emerson's house (the Old Manse) | (205, -40) | East of the river, built about 1769 to 1770 |
| Elisha Jones's house | (190, 165) | East of the river |
| British guard line (Laurie, about 96 men in OUT's sources; the game shows 14) | (150, 60) | Beyond the east end of the bridge, on the road |
| Road to the village (British retreat) | (150, 60) to (215, 395) | Village about 1.2 km south, off the crop |
| Smoke columns over Concord | bearing south, marker `m-smoke` (230, 395) | Coburn; NPS |
| Wet meadow route (N1 option 3) | north of the causeway, z 25 to 40 | Musketequid "grass-ground river" (MG 3.4) |

**M4 Meriam's Corner** (centre = SW corner + 495 E, 390 N). Corner at 42.45948 N, -71.324192 W: SW offset (396, 387), centre (-99, 3).

| Place | Centre (x, z) | Note |
|---|---|---|
| Elm Brook bridge (small plank bridge) at Meriam's Corner | (-99, 3) | The brook runs north to south through the Corner |
| Meriam Hill (the flank guard walks down it) | top (-255, -95) | Lister: "as we descended the hill into the Road" (V via ABT) |
| Meriam house and two barns (militia cover, within range of the bridge and road) | house (-60, -25); barns (-45, 32) and (-84, -50) | NPS Meriam's Corner (opened) |
| Brooks Hill, **folded** to about 200 m east of the Corner | (110, -45), about 18 m high (Coburn: about 60 ft) | MG 3.5 once put it 0.55 km out; the retreat needs the road past it, so the fold is about 200 m (S-31, kept), leaving about 390 m of road east of the hill to the crop edge. History Notes flags the fold |
| Bay Road (`p-battle-road`) | (-480,-8), (-300,-45), (-180,-18), (-99,3), (0,10), (100,6), (200,18), (290,38), (380,62), (470,85) | About 950 m on the map; the real road to Charlestown is about 15 miles |
| `z-percy` (the Lexington heights stand-in) | (290, 38) | Percy's brigade on the rise to the east of the road |
| `z-menotomy-trigger` | (380, 62) | Shut houses and a tavern from the kit |
| `z-neck-end` (Charlestown Neck stand-in) | (470, 85) | Flat approach with marsh on both sides, as in M10's R1 (G) |

### 1.3 Zones, markers and paths (suggested ids)

**Stage 1 zones.** `z-acton-file` circle (-100, 20) r 6; `z-council` circle (-95, 15) r 20; `z-march-lane` a 14 m corridor around `p-column` that includes the causeway wall strip (the level team draws the polygon); `z-planks` circle (-10, 55) r 8; `z-causeway-mid` circle (35, 55) r 8 (65 m from the west end of the bridge, 115 m from the guard); `z-volley-line` circle (75, 55) r 6 (75 m from the guard, WT 6.1 row 30); `z-bridge-west` circle (100, 55) r 10; `z-bridge-east` circle (140, 58) r 10; `z-bridge-wall` circle (60, 49) r 12; `z-acton-rally` circle (30, 38) r 14; `z-causeway-wall` box centre (0, 49) size (180, 3, 3); `z-meadow` polygon north of the causeway.

**Stage 1 markers.** `m-acton`, `m-bridge`, `m-bridge-east`, `m-guard` (150, 60), `m-davis-body` (82, 55), `m-blanchard` (78, 52), `m-wounded` (138, 62), `m-smoke` (230, 395), `m-hosmer`.

**Stage 1 paths.** `p-column` (-100,20) to (-83,55) to (75,55) to (100,55); `p-flank` (-83,55), (-40,32), (30,28), (88,40); `p-british-retreat` (150,60), (172,130), (190,250), (215,395).

**Stage 2 zones.** `z-meriam-hill` circle (-255,-95) r 35; `z-brook-west` (-120, 3) r 10; `z-brook-east` (-78, 3) r 12; `z-meriam-barns` polygon (-95..-20, -60..45); `z-brooks-hill` circle (110,-45) r 45; `z-road-1` (150, 12) r 10; `z-run-trigger` (200, 18) r 12; `z-percy` (290, 38) r 20; `z-menotomy-trigger` (380, 62) r 15; `z-neck-end` (470, 85) r 20.

**Stage 2 markers.** `m-meriam-corner`, `m-brooks-hill`, `m-percy`, `m-neck`, `m-house-run` (a shut farmhouse beside the road at (230, 30), the what-if refuge).

**Stage 2 paths.** `p-battle-road` (above), `p-brooks-attack` (100,6) to (110,-40).

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** `snd-bell-concord`, `snd-fife-cockade` (a loop of "The White Cockade" with a drum cadence), `snd-three-shots-splash`, `snd-volley-bridge-british`, `snd-volley-bridge-militia`, `snd-fife-cut`, `snd-volley-meriam-militia`, `snd-guns-percy` (two six-pounders), `snd-huzza-flank`, `snd-brook`. Positional ones use `at` a marker or zone; the bells and the huzza are non-positional.

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play with the intro. Fixed beats are caption lengths from section 6 (`captionDurationMs`, speed 1). Choice time uses 10 s each (the cap is 15 s). March pace is engine-owned (S-29): the budget assumes the column and the player move at about 1.5 m/s on the lane (quick time, WT 2.1, **G**) and about 3 m/s on the Stage 2 road (WT 4.2: light infantry moved at "slow march, quick time or run"). Mission data carries no pace or fatigue number. Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze (stop the clock, S-5).

| Beat | Content | Cat | s |
|---|---|---|---|
| 0 | Title card 4 s; `c-intro` 36 s (card inside) | K, C | 36 |
| 1a | Ridge: join Davis's file, `d-ridge`, optional Hosmer, council `d-council` | P | 90 |
| N1 | The ridge | Q | 10 |
| 1b | March down the lane and causeway (about 223 m at 1.5 m/s), `d-march`, `d-planks` | P | 150 |
| N2 | Three shots in the water | Q | 10 |
| 1c | The volley, Davis and Hosmer fall, fire on Buttrick's word, the guard breaks | P | 50 |
| 1d | Take the bridge; Blanchard (optional) | P | 30 |
| N3 | The wounded man | Q | 10 |
| 1e | Aftermath window: Davis (optional) | P | 40 |
| 1f | `c-standoff` | C | 30 |
| ho | Segment card (4 s) and handoff (4 s) | K | 8 |
| 2a | Meriam Hill, Elm Brook, the first volley, `d-meriam` | P | 60 |
| N4 | Thirty-six rounds | Q | 10 |
| 2b | Brooks Hill counter-attack and recall | P | 60 |
| 2c | The road, `d-road` | P | 45 |
| N5 | The run | Q | 10 |
| 2d | Card (5 s), then `c-percy` | K, C | 33 |
| 2e | The head of the column | P | 40 |
| 2f | Card (4 s), then `c-menotomy` | K, C | 34 |
| 2g | The last stretch to the Neck | P | 40 |
| 2h | Card (4 s), then `c-neck` and the end card | K, C | 30 |
| | **Total** | | **826 s = 13 min 46 s** |

By category: play 605 s, cutscene 150 s (the intro's 4 s title card is inside its 36 s), cards 21 s (the 8 s segment handoff and the three `showCard` cards of 5, 4 and 4 s), choices 50 s. Cards hold the clock (S-32, S-5), so they add to wall time and not to `elapsedSeconds`.

**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **605 s**, a fast run that skips every optional is about **510 s**, and a slow one with retries from checkpoint is not timed. The 8-minute floor (ADR 0011 R-B, S-22) is met with a wide margin even on a replay that skips the intro (about 13 min).

### 2.2 Beats in one line each

1. **Intro.** The ridge, the smoke, Acton's thirty-seven men, Barrett's order.
2. **Join and council.** Fall in second behind Davis. Barrett asks if Acton will lead. **N1.**
3. **The march.** By twos down the lane, the fife, the planks, Laurie's guard on the road. **N2** at the three shots.
4. **The volley.** Davis falls. Buttrick's word. The guard breaks.
5. **The bridge.** Take it. Blanchard. **N3** at the wounded regular. Davis. The standoff cutscene.
6. **Meriam's Corner.** A private of the 23rd comes down Meriam Hill into the road. The first volley from the barns. **N4.**
7. **Brooks Hill and the road.** Smith's counter-attack, the recall, thirst, cartridges. **N5.**
8. **Percy.** Guns on a hill, the flank companies shout, the halt. The flank companies lead.
9. **Menotomy and the Neck.** Houses cleared (a witness cutscene), the left road, the last mile, Charlestown Neck at seven, Barker's last line.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 36 s, `intro.seconds` = 36)

| Shot | s | Camera | Content | Captions (`d-intro`) |
|---|---|---|---|---|
| 0 | 4 | Black, then the title card | CONCORD, 19 APRIL 1775 / About nine in the morning. Role line under it: *You are an Acton minuteman.* | none |
| 1 | 10 | High on the ridge above the Muster Field, looking south-south-east | A clear, cool morning. Companies gather on the slope: Concord, Lincoln, Bedford men in everyday coats, no uniform. Beyond the river and the village roofs, thick smoke leans east. A bell far off | i01, i02 |
| 2 | 10 | Low, at the top of the lane; the Acton company arrives in files | Thirty-seven men (twelve on screen), several with floured hair (NPS), Davis at the head, a fifer and a drummer. Brown and Concord officers turn to watch them | i03 |
| 3 | 12 | Over Barrett's shoulder, then close on the ridge crowd | Col. Barrett on a horse at the rear. A man points at the smoke. Faces, a rail fence, a stone wall | i04, i05, i06 |

Control passes on the Acton file at `z-acton-file`'s edge. Objective on screen: *Join Captain Davis's company.* The intro's captions run 28 s.

Why these lines: the 700 regulars, the eight dead at Lexington and the 400 militia are the NPS timeline's (LC Timeline; NPS April 19). The 37 Acton men and the company's leaving Davis's house about 6 are ABT's. The smoke and the militia's fear are Coburn's and NPS's. Barrett's order is ABT's: he had the militia "load their guns but not fire until fired upon", riding at the rear to repeat it.

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 6, `optionalTotal` is 5 (4 if `o-davis` is cut, S-33).

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
|---|---|---|---|---|
| `o-join` (initially active) | Join Captain Davis's company | `z-acton-file` | Player in `z-acton-file` | none |
| `o-march` | March to the bridge in the column | `p-column` to `z-volley-line` | Player in `z-volley-line` | none |
| `o-hold` | Hold your fire until Buttrick's word | the causeway | Flag `fire-free` is true (set 6 s after the volley begins, by `tr-order`) | N2 option `fire`, or any shot before `fire-free` (`tr-early-fire`): what-if `o-wi-firstshot` |
| `o-bridge` | Take the bridge | `z-bridge-east` | Player in `z-bridge-east`, flag `fire-free` true | none |
| `o-brook` | Get your file across Elm Brook | `z-brook-east` | Player in `z-brook-east` | none |
| `o-neck` | Bring the column to Charlestown Neck | `z-neck-end` | Player in `z-neck-end` | `fc-left` (the dusk timer) |

**Optional**

| Id | HUD line | Location | Complete when | Notes |
|---|---|---|---|---|
| `o-column` | Keep your place in the column | `z-march-lane` | Player in `z-volley-line` and not flag `left-column` | `left-column` is set by `tr-left-lane` and by N1 `flank` and N2 `cover`. Stepping to the causeway wall (N2 `wall`) stays inside the lane |
| `o-blanchard` | Help Luther Blanchard to the wall | `m-blanchard` to `z-bridge-wall` | Flag `blanchard-helped` and player in `z-bridge-wall` | Interact with `m-blanchard`; he is wounded (NPS: throat; ABT: a graze), so he has no line |
| `o-davis` | Carry Captain Davis clear of the bridge | `m-davis-body` to `z-acton-rally` | Flag `davis-lifted` and player in `z-acton-rally` | Interact with `m-davis-body`; `acton-1` follows and helps. Optional so the player may leave him. **Cut if the body-carry pair animation is late (S-33):** then `o-davis`, `tr-davis`, `d-davis` and `m-davis-body` go, `optionalTotal` is 4, and the narrator line on Davis's family (`d-davis` line 3) moves to the end of `d-after` |
| `o-rounds` | Keep ten rounds for the last stretch | `z-neck-end` | all of: player in `z-neck-end`, not `ammoAtMost` 9 | Ten or more rounds in the box at the Neck. `ammoAtMost` is a schema condition (S-27) read from the engine's cartridge count; no flag is involved. The box starts at 36 (`rounds: 36` on the segment role) |
| `o-mate` | Bring Private Roberts to the end alive | `z-neck-end` | Player in `z-neck-end`, actor `pte-roberts` also in `z-neck-end` (`inZone who`), not actor `pte-roberts` dead | He is wounded at Meriam's Corner by `casualty`; N4 `stay` and N5 `help` make the objective easier |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
|---|---|---|---|
| `fc-killed` | player dead | `o-fail-killed` | You fell in the fight. On 19 April 1775 about 93 to 95 Americans and 273 British were killed, wounded or missing. |
| `fc-left` | all of: timer `t-dusk` elapsed, not objective `o-neck` complete | `o-fail-left` | The column went on to Charlestown without you. Twenty-six or twenty-seven British were missing or taken that day. |
| what-if | N1 `away`, N2 `fire`, N5 `house`, and `tr-early-fire` | `o-wi-ridge`, `o-wi-firstshot`, `o-wi-house` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6). **Player exposure** (the chance of being hit) is an engine tuning target for E-11, not data (S-18); it is stated as targets in 7.5.

**Not a fail, on purpose.** Davis and Hosmer's deaths are history, not failures. An empty cartridge box is not a fail (Changes, item 5). Breaking cover at the shots is not a fail: it caps the grade instead.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
|---|---|---|
| `cp-start` | Intro | The ridge at the file |
| `cp-ridge` | N1 resolved (`tr-march`) | The lane, column forming |
| `cp-causeway` | Player at `z-causeway-mid`, before the choice | The causeway, before N2 |
| `cp-bridge` | Guard broken (`tr-guard-broken`) | The west bank, before N3 |
| `cp-standoff` | Aftermath window over | The end of Stage 1 (before `c-standoff`) |
| `cp-meriam` | Stage handoff | Meriam Hill, column descending |
| `cp-brook` | `o-brook` complete | East of the bridge, before N4 |
| `cp-percy` | Percy's halt over | The head of the column |
| `cp-last` | `c-menotomy` over | The last stretch, `t-dusk` not yet started |

---

## 4. Choice nodes (five)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (historical, neutral, bad, what-if), what happens **inside this mission only** (the `do` actions), and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* is an unhistorical option that ends the mission as a discovered branch and carries no grade (its `gradeWeight` is set to -1 in data and is never used). No choice changes M13. Card labels are 60 characters or fewer (the longest is 46). `historical: true` marks what the record shows happening, not what scores best: in N4 the historical option is the neutral one.

### N1. The ridge (`n-ridge`, Stage 1, speaker `buttrick`)

**Trigger:** `d-council` done. About 09:20; the smoke over the village looks like burning houses, and the officers have agreed to march. **Source:** NPS April 19 (the smoke, the council, Barrett's order), Coburn (the council), ABT (Davis leads). The options are **design options** (LC G4 B1): no source has a company swing through the meadow or a man walk off the hill. The History Note says so.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `press` "Press for the bridge at once" | **Historical**, heroic | `d-ridge-press` | `setFlag march-go true` | +1 |
| 2 | `wait` "Wait on the ridge for more companies" | **Neutral** | `d-ridge-wait` | `setFlag rear-half true`; `startTimer t-wait 20`; `tr-wait-over` then sets `march-go`. 20 s lost; you march in the rear half of the column (G: ten files behind Davis instead of one) | -0.25 |
| 3 | `flank` "Take a few men along the river meadow" | **Neutral** | `d-ridge-flank` | `setFlag flank-route true`; `setFlag left-column true`; `setBehavior acton-1 follow:player`; `setBehavior acton-2 follow:player`; the player is not moved (the route is `p-flank`, marker shown); `setFlag march-go true`. The meadow is open ground in sight of the guard's right, so exposure for the three of you is higher (engine tuning, S-18); a file-mate lost there is a real `losses` count | 0 |
| 4 | `away` "Say the cause is lost and slip away" | **Bad, what-if** | `d-ridge-away` | `cutscene c-ridge-away`; `endMission o-wi-ridge` | n/a |
| Hesitate | (timer) | Neutral-bad | `d-ridge-hesitate` | `setFlag march-go true`; the column steps off without you and you jog to catch up (15 s) | -0.25 |

### N2. Three shots in the water (`n-shots`, Stage 1, speaker `barrett`)

**Trigger:** `d-three-shots` done (the player is in `z-causeway-mid`, 115 m from the guard). **Source:** NPS North Bridge FAQ (three gunshots, all splashing into the river, then the rest fired into the column; "Without an order to fire ... the remaining British soldiers then commenced firing"); Emerson's letter of 19 April 1775 (the militia "received the fire of the enemy in three several and separate discharges of their pieces before it was returned by our commanding officer", V via ABT's primary-source page); Barrett's order (ABT: load but do not fire until fired upon). De Berniere's same-day report says the opposite (Laurie's party "attacked by about 1500 rebels", V via NPS), so both sides blamed the other (LC Uncertain 8).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `hold` "Hold your fire and your place" | **Historical**, heroic | `d-shots-hold` | `startTimer t-volley 6` | +1 |
| 2 | `wall` "Step to the causeway wall and rest your musket" | **Neutral** | `d-shots-wall` | `setFlag at-wall true` (the engine gives the rested-fire modifier, WT 6.1 row 22: x0.6); `startTimer t-volley 6`. The player is still inside `z-march-lane` | 0 |
| 3 | `fire` "Fire at the nearest redcoat" | **Bad, what-if** | `d-shots-fire` | `cutscene c-first-shot`; `endMission o-wi-firstshot` | n/a |
| 4 | `cover` "Break from the column and take cover" | **Bad** | `d-shots-cover` | `setFlag broke-cover true`; `setFlag left-column true`; `startTimer t-volley 6`. You live, the column goes on without you, and the ending is `o-pass-shaken` (cap B) | -0.75 |
| Hesitate | (timer) | Neutral | `d-shots-hesitate` | You hold, but only by freezing: same as option 1 with `startTimer t-volley 6` | 0 |

`tr-early-fire` also catches a free-aimed shot before `fire-free` (`playerFired` and not `fire-free`, while `marching` is true). The trigger stays live, so holding is the visible choice (ADR 0012 S-15).

### N3. The wounded man (`n-wounded`, Stage 1, speaker `narrator`)

**Trigger:** `d-wounded` done (the player is in `z-bridge-east`; a wounded regular lies at `m-wounded`). **Source:** NPS (three British dead or mortally wounded, nine wounded; the Park Service says it is believed that Ami White struck a wounded soldier in the head with a hatchet); Boston 1775 (J. L. Bell) carrying Emerson's wording and the British scalping claim, with Zechariah Brown and Thomas Davis publicly denying it (secondary, search only); De Berniere, Gage and Percy accusing the colonists of scalping (British claims, unproven; LC). **No option is flagged `historical`:** the sources do not say what anyone did for the wounded man except that one blow is "believed". The validator will warn that the node has no historical option; that warning is accepted (S-34). **The strike option is dropped (S-34):** the player is never offered violence against a wounded, captive or helpless person, and the hatchet episode is a History Notes item only (sections 9 and 10).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `water` "Give him water and bind his wound" | **Neutral-good**, heroic | `d-wounded-water` | `setFlag wounded-aided true`; `setFlag n3-done true` | +1 |
| 2 | `musket` "Take his musket and leave him" | **Neutral** | `d-wounded-musket` | `setFlag n3-done true` | 0 |
| 3 | `carry` "Call a comrade to carry him toward the village" | **Neutral** | `d-wounded-carry` | `setFlag wounded-aided true`; `setBehavior wounded-regular follow:player` (the assisted-walk pair, S-20; if the pair is late he walks beside you); `setFlag n3-done true`. Costs 20 s and puts you on the open road east | +0.5 |
| Hesitate | (timer) | Neutral-bad | `d-wounded-hesitate` | A file-mate gives him water while you stand by: `setFlag wounded-aided true`; `setFlag n3-done true` | -0.25 |

### N4. Thirty-six rounds (`n-rounds`, Stage 2, speaker `sergeant`)

**Trigger:** `d-rounds` done (the player is east of the Elm Brook bridge, in `z-brook-east`). **Source:** UC 3.5 (36 rounds issued on the Cambridge shore); Percy's "only our 36 rounds" (V via Coburn, LC Attested words); De Berniere: "our ammunition began to fail" (V via NPS). Whether Smith's men were resupplied at Lexington is not established in my sources (G): the script gives no resupply. **No ammunition lock is built into data**: the cartridge count is the engine's (the segment role starts it at 36, `RoleDef.rounds`, S-27). The node sets intent, the sergeant's and file-mates' reactions and the grade; `o-rounds` measures the result with the condition `ammoAtMost` ("keep ten rounds" is `not ammoAtMost 9`), and an empty box (`ammoAtMost 0`) fires `tr-empty`.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `careful` "Fire at clear targets and keep ten rounds back" | **Neutral-good**, heroic | `d-rounds-careful` | `setFlag fire-policy careful` | +1 |
| 2 | `free` "Fire at every flash and puff of smoke" | **Historical**, neutral | `d-rounds-free` | `setFlag fire-policy free`. The record shows men firing freely and running low by Lexington | 0 |
| 3 | `stay` "Stay with wounded Roberts and cover him" | **Neutral** | `d-rounds-stay` | `setFlag stayed-with-mate true`; `setBehavior pte-roberts follow:player` (he stays in your file and you keep pace beside him). No rounds change hands, so the cartridge count that `o-rounds` reads stays honest (S-36) | +0.25 |
| 4 | `hang-back` "Keep your head down and let the others fire" | **Bad** | `d-rounds-hang` | `setFlag hung-back true`; `setFlag fire-policy none` | -0.5 |
| Hesitate | (timer) | Neutral-bad | `d-rounds-hesitate` | `setFlag fire-policy free`; the sergeant shouts you into the fire | -0.25 |

### N5. The run (`n-run`, Stage 2, speaker `officer-light`)

**Trigger:** `d-run` done (the player is in `z-run-trigger`, about 14:30 by the hour). **Source:** De Berniere: "we began to run rather than retreat in order", and the officers "presented their bayonets, and told the men if they advanced they should die" (V via NPS, Hollister's article, opened). Whether any soldier hid in a house is not recorded in my sources; the what-if is a design option.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `fall-in` "Hold your file and walk, do not run" | **Historical**, heroic | `d-run-fall` | `setFlag run-steady true`; `setBehavior g-light-column column-march:p-battle-road` | +1 |
| 2 | `run` "Run with the others for the guns" | **Bad** | `d-run-run` | `setFlag ran true`; `setBehavior pte-jones flee:m-percy`; the file breaks up and the player is exposed for about 8 s | -0.5 |
| 3 | `house` "Slip into a shut house and wait for dark" | **Bad, what-if** | `d-run-house` | `cutscene c-house`; `endMission o-wi-house` | n/a |
| 4 | `help` "Take Roberts's arm and walk him on" | **Neutral-good**, heroic | `d-run-help` | `setFlag helped-mate true`; `setBehavior pte-roberts follow:player`; costs about 20 s | +0.5 |
| Hesitate | (timer) | Neutral-bad | `d-run-hesitate` | `setFlag ran true`; the player is carried along with the run | -0.5 |

**Hooks, strongest first** (LC G5, adjusted): N2 (the only node where firing early ends the mission, and the sources split on who fired), N3 (mercy, or none, for a wounded man after the first organised American volley), N5 and N4 (a retreat that feels like one), N1 (a hesitation with no documented alternative, but the smoke is real).

---

## 5. Outcomes and the end-of-mission summary

Seven outcomes, so the branch tracker reads "2 of 7 outcomes discovered". Two are passes (the player always has a real-history pass for reaching the Neck), two are fails, three are what-ifs. A what-if is recorded as discovered but carries no grade.

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
|---|---|---|---|---|---|
| `o-pass-full` | pass | The Bridge and the Road Back | O-join to O-neck complete, no `broke-cover` | You stood with Davis's company at the North Bridge, then marched with the 23rd Foot from Meriam's Corner to Charlestown Neck. | none |
| `o-pass-shaken` | pass | Behind the Wall | N2 `cover`, otherwise a pass | You left the column on the causeway and rejoined it after the volley. | B |
| `o-fail-killed` | fail | Killed in the Fight | `fc-killed` | You fell. About 93 to 95 Americans and 273 British were killed, wounded or missing that day. | none |
| `o-fail-left` | fail | Left on the Road | `fc-left` | The column reached Charlestown without you. | none |
| `o-wi-ridge` | what-if | The Ridge | N1 `away` | You walked off the hill. No man of Davis's company is known to have. | none |
| `o-wi-firstshot` | what-if | Who Fired First | N2 `fire` or `tr-early-fire` | You fired before the order. At the real bridge each side said the other shot first. | none |
| `o-wi-house` | what-if | Left in the House | N5 `house` | You hid in a house while the column went on. The British counted 26 or 27 missing that day. | none |

Every outcome is reachable: `o-wi-ridge` by `away`, `o-wi-firstshot` by `fire` or by shooting early, `o-wi-house` by `house`, `o-fail-killed` and `o-fail-left` by their fail conditions, `o-pass-shaken` by `cover`, `o-pass-full` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
|---|---|
| N1 `press` | You marched down at once, second behind Captain Davis. |
| N1 `wait` | Waiting cost you the head of the column. |
| N1 `flank` | You went by the river meadow, outside the column. |
| N1 `away` | You walked off the ridge. |
| N1 hesitate | The column moved and you ran to catch up. |
| N2 `hold` | You held your fire through the three shots. |
| N2 `wall` | You rested your musket on the causeway wall. |
| N2 `fire` | You fired first. |
| N2 `cover` | You left the column and took cover. |
| N2 hesitate | You froze and held by accident. |
| N3 `water` | You gave the wounded man water and bound his wound. |
| N3 `musket` | You took his musket and left him. |
| N3 `carry` | You called men to carry him toward the village. |
| N3 hesitate | A comrade gave him water while you stood by. |
| N4 `careful` | You fired at clear targets and kept ten rounds back. |
| N4 `free` | You fired at every flash. |
| N4 `stay` | You stayed beside wounded Roberts. |
| N4 `hang-back` | You kept your head down. |
| N4 hesitate | The sergeant shouted you into the fire. |
| N5 `fall-in` | You held your file and walked. |
| N5 `run` | You ran for the guns. |
| N5 `house` | You hid in a house. |
| N5 `help` | You walked Roberts on. |
| N5 hesitate | You were swept along with the run. |

---

## 6. Caption script (`dialogue`)

**Conventions.**
- Captions only. There is no voice acting; each line is shown as text and drives lip and face animation, using the tone as the face preset. Lines that describe a sound are in square brackets, spoken by `narrator`, and tagged by what the sound is based on.
- **Duration** (s) is the engine's rule from `src/missions/captions.ts`: `max(1.5, 0.6 + 0.06 x characters)` seconds at normal speed, no authored `durationMs`. The cutscene lengths in section 12.3 are authored to fit the caption sums (see the table there).
- **Path:** **M** = main path of a competent historical run. **B** = branch, optional, or a choice result.
- **Speakers.** `player` is the composite Acton man in Stage 1 (shown as "You") and **Private Hughes** in Stage 2 (invented, I). `narrator` is a short card line or a quoted diary, never a character. Names the sources give: Davis, Buttrick, Barrett, Brown, Hosmer, Blanchard, Laurie, Lister, Smith, Percy. Unnamed: `acton-1`, `acton-2`, `concord-officer`, `wounded-regular`, `sergeant`, `pte-roberts`, `pte-jones`, `officer-light`, `voice-road`.
- **Spelling:** modern American, with period words kept where attested ("regulars", "King Hancock forever").
- **Lines kept out on purpose:** "The shot heard round the world" (Emerson's hymn of 1837, not 1775); "Don't fire until you see the whites of their eyes" (a Bunker Hill legend); Parker's "let it begin here" (M11); the Pitcairn tavern anecdote and the old man who struck him (tradition, LC); "firing jackknives" (a British soldier's remark about a spent ball, secondary only); the oaths in Buttrick's and Brown's reported speech (removed or softened); Percy's and Hulton's scalping claims as captions (History Notes only).
- **Real people's lines.** Davis, Hosmer, Buttrick, Barrett, Brown, Laurie, Smith and Percy have **no attested speech in the game's words**. Davis's "afraid to go" and Buttrick's order are reported later with variant wordings (S or P in the Tag column). Everything else they say here is I and the History Notes say so.
- **Counts:** 122 lines (main path 323.5 s, about 5 min 24 s of caption time, 127 s of it inside cutscenes; branch lines 132 s more, of which about a quarter play in one run). Tags: V 11, S 3, P 38, I 70, no R, no G. MS-12b removed the two strike lines, added one (`d-empty`) and shortened three narrator lines that the new cards now carry.

#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run 28 s of its 36.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | About seven hundred British regulars came out from Boston to destroy the colony's stores at Concord. | neutral |  | P | 6.6 |
| 2 | M | narrator | At dawn, on Lexington Green, they shot down eight men of the town company. | neutral |  | P | 5.0 |
| 3 | M | narrator | Now the Acton company stands on the ridge above the North Bridge. Thirty-seven men; some have floured their hair. | neutral |  | P | 7.4 |
| 4 | M | narrator | Across the river, smoke is climbing over the village. | neutral |  | P | 3.8 |
| 5 | M | acton-2 | They are burning the town! | afraid | shout | I | 2.2 |
| 6 | M | barrett | Load, but do not fire unless they fire first. | determined |  | P | 3.3 |


#### 1a The ridge (Stage 1)

**`d-ridge`**. Plays at `tr-join`, when the player reaches `z-acton-file`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | acton-1 | Fall in here, friend. We stand second behind the captain. | determined |  | I | 4.0 |
| 2 | M | player | Where are the Concord men? | neutral |  | I | 2.2 |
| 3 | M | acton-1 | Below with Brown's company. Bedford has come up behind us. | neutral |  | I | 4.1 |
| 4 | M | concord-officer | Will you let them burn the town down? | angry |  | S | 2.8 |
| 5 | M | davis | Look to your locks, men. Dry priming, and keep it dry. | determined |  | I | 3.8 |

**`d-hosmer`**. Optional: `interact` with `hosmer` (Abner Hosmer, `m-hosmer`).

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | hosmer | Cold morning for standing about. | neutral |  | I | 2.5 |
| 2 | B | hosmer | If they burn the town, we cannot stand here and watch. | determined |  | I | 3.8 |
| 3 | B | player | Seventeen rounds in the box and a full horn. | neutral |  | I | 3.2 |

**`d-council`**. Plays when `d-ridge` is done. N1 follows.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | barrett | Captain Davis. Will your company lead? | neutral |  | P | 2.9 |
| 2 | M | davis | My company is ready. Not a man of us is afraid to go. | determined |  | P | 3.8 |
| 3 | M | buttrick | Then we go down by twos, Acton in front, and no firing until they fire first. | determined |  | P | 5.2 |


#### N1 results

**`d-ridge-press`**. Pick `press`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Now, then, while the smoke is still rising. | determined |  | I | 3.2 |
| 2 | B | buttrick | Acton in front! Keep your files closed! | determined | shout | I | 2.9 |

**`d-ridge-wait`**. Pick `wait`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Wait. More companies are on the road. | neutral |  | I | 2.8 |
| 2 | B | buttrick | We have waited long enough! Acton, fall in! | angry | shout | I | 3.2 |

**`d-ridge-flank`**. Pick `flank`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Give me a few men and the meadow. | determined |  | I | 2.6 |
| 2 | B | acton-1 | Wet to the knees, then. Lead on. | neutral |  | I | 2.5 |

**`d-ridge-away`**. Pick `away` (what-if).

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | It is no use. I am going home. | sad |  | I | 2.4 |
| 2 | B | acton-2 | Then go. We will not wait on you. | contempt |  | I | 2.6 |

**`d-ridge-hesitate`**. Hesitate.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | buttrick | Acton! March! | determined | shout | I | 1.5 |


#### 1b The march (Stage 1)

**`d-march`**. Plays at `tr-march`, with `snd-fife-cockade` starting.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | [Fife and drum play "The White Cockade".] | neutral |  | P | 3.1 |
| 2 | M | acton-1 | Slow step. Keep your distance. | determined |  | I | 2.4 |

**`d-planks`**. Plays at `z-planks`, when the planks come up.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | acton-2 | They are pulling up the planks! | afraid | shout | P | 2.5 |
| 2 | M | buttrick | Leave the bridge alone! Stop that! | angry | shout | P | 2.6 |
| 3 | M | laurie | Light company, form on the road outside the bridge. Hold your fire. | determined |  | I | 4.6 |

**`d-three-shots`**. Plays at `z-causeway-mid` with `snd-three-shots-splash`. N2 follows.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | [Three shots from the far bank. All three splash into the river.] | neutral |  | P | 4.5 |


#### N2 results

**`d-shots-hold`**. Pick `hold`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Steady. We hold. | determined |  | I | 1.6 |
| 2 | B | barrett | Hold your fire, Acton. They have not hit us yet. | determined |  | P | 3.5 |

**`d-shots-wall`**. Pick `wall`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | The wall is stone. Rest the piece on it. | determined |  | I | 3.0 |

**`d-shots-fire`**. Pick `fire` (what-if).

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | They fired on us! Fire back! | angry | shout | I | 2.3 |
| 2 | B | buttrick | No! Who fired? Hold! | afraid | shout | I | 1.8 |

**`d-shots-cover`**. Pick `cover`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | God help me. I cannot. | afraid |  | I | 1.9 |
| 2 | B | acton-1 | Stay low, then. We go on. | contempt |  | I | 2.1 |

**`d-shots-hesitate`**. Hesitate.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | acton-1 | Hold your place, friend. Hold. | determined |  | I | 2.4 |


#### 1c The volley (Stage 1)

**`d-volley`**. Plays at `tr-volley` (6 s after N2). The order line (5) is the one that sets `fire-free` through `tr-order`. The militia's `line-hold` (their fire at will) also starts at `tr-order`, not at the volley: at `tr-volley` the whole column halts and holds its fire (MD-SLICE-12c).

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | [The regulars fire into the column.] | neutral |  | P | 2.8 |
| 2 | M | narrator | Captain Isaac Davis falls, shot through the heart. Abner Hosmer is struck beside him and dies. | sad |  | P | 6.2 |
| 3 | M | acton-1 | The captain is down! Davis is down! | afraid | shout | I | 2.7 |
| 4 | M | narrator | [The fife stops. Luther Blanchard falls wounded.] | sad |  | P | 3.5 |
| 5 | M | buttrick | Fire! For God's sake, fire! | determined | shout | S | 2.2 |
| 6 | M | brown | They are firing balls! Fire, men, fire! | angry | shout | S | 2.9 |
| 7 | M | laurie | Fall back! Back to the village road! | afraid | shout | I | 2.8 |
| 8 | M | narrator | [The militia fire. Several regulars fall. The guard breaks and falls back toward the village.] | neutral |  | P | 6.2 |


#### 1d The bridge (Stage 1)

**`d-after`**. Plays at `tr-guard-broken`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | buttrick | Cease firing! Hold the bridge. We do not follow them. | determined | shout | P | 3.8 |
| 2 | M | acton-1 | Blanchard is hit. Help me get him to the wall. | afraid |  | I | 3.4 |

**`d-blanchard`**. Optional: `interact` with `m-blanchard`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | acton-1 | He breathes. Get him off the road. | neutral |  | I | 2.6 |
| 2 | B | player | Take his arm. Easy. | warm |  | I | 1.7 |


#### N3 setup and results

**`d-wounded`**. Plays when the player enters `z-bridge-east`. N3 follows.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | wounded-regular | Water. For pity's sake, water. | pain |  | I | 2.4 |
| 2 | M | acton-2 | Leave him. His friends fired on us. | angry |  | I | 2.7 |
| 3 | M | acton-1 | He is a man down. His own will come for him. | neutral |  | I | 3.2 |

**`d-wounded-water`**. Pick `water`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Easy. Drink. Hold still. | warm |  | I | 2.0 |
| 2 | B | wounded-regular | God bless you, friend. | exhausted |  | I | 1.9 |

**`d-wounded-musket`**. Pick `musket`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Your piece is no use to you now. | neutral |  | I | 2.5 |

**`d-wounded-carry`**. Pick `carry`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Two of you, here. We carry him toward the village road. | determined |  | I | 3.9 |
| 2 | B | acton-2 | Quickly, then, before their reinforcements are up. | afraid |  | I | 3.6 |

**`d-wounded-hesitate`**. Hesitate.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | acton-2 | Stand off, then. I will see to him. | neutral |  | I | 2.7 |


#### 1e Aftermath (Stage 1)

**`d-davis`**. Optional: `interact` with `m-davis-body`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | acton-1 | Captain Davis. Will you take his shoulders? | sad |  | I | 3.2 |
| 2 | B | player | Gently. Lift together. | sad |  | I | 1.9 |
| 3 | B | narrator | Isaac Davis was thirty. He left a wife, Hannah, and four children at home. | sad |  | P | 5.0 |


#### 1f The standoff (cutscene `c-standoff`)

**`d-standoff`**. Narrator over the camera; 30 s.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | Captain Laurie reported to General Gage that "a general popping from them ensued." | neutral |  | V (via Am. Heritage) | 5.5 |
| 2 | M | narrator | Smith's grenadiers come up too late. The militia pull back to a wall and a hill beyond the bridge. | neutral |  | P | 6.5 |
| 3 | M | narrator | At about eleven, the companies from Barrett's farm cross the bridge. The militia do not fire. | neutral |  | P | 6.2 |
| 4 | M | narrator | At noon, Lieutenant Colonel Smith begins the march back to Boston, with militia coming in from every town. | neutral |  | P | 7.0 |


#### 2a Meriam's Corner (Stage 2, segment `seg-private-23rd`)

**`d-meriam`**. Plays at `tr-seg-start`; lines 4 and 6 to 7 fall on `tr-meriam-fire`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | sergeant | Light company, in to the road! Close up on the bridge! | determined | shout | I | 3.8 |
| 2 | M | narrator | [No drum, no fife. Only feet on the road.] | neutral |  | P | 3.1 |
| 3 | M | narrator | Ensign Jeremy Lister wrote that as they came down into the road, the rebels "begun a brisk fire." | neutral |  | V (fragment, via ABT) | 6.4 |
| 4 | M | narrator | [Muskets crack from the Meriam barns. Two men fall by the brook.] | neutral |  | P | 4.5 |
| 5 | M | sergeant | Cross! Over the bridge and keep moving! | angry | shout | I | 2.9 |
| 6 | M | pte-roberts | Hughes! I am hit! | pain |  | I | 1.6 |
| 7 | M | lister | My arm! I cannot lift it. | pain |  | P | 2.1 |
| 8 | M | sergeant | Stay with your file, Hughes! Do not stop on the bridge! | angry | shout | I | 3.9 |
| 9 | M | pte-jones | There is nobody to shoot at. Only smoke and walls. | afraid |  | P | 3.6 |


#### N4 setup and results

**`d-rounds`**. Plays when the player is in `z-brook-east`. N4 follows.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | sergeant | Thirty-six rounds each, and a long road home. Mind how you spend them. | determined |  | P | 4.8 |

**`d-rounds-careful`**. Pick `careful`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Clear targets only. I keep ten back. | determined |  | I | 2.8 |
| 2 | B | sergeant | Ten back. Aye, that is sense. | warm |  | I | 2.3 |

**`d-rounds-free`**. Pick `free`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Fire at every flash! Give them back what they give! | angry | shout | I | 3.7 |
| 2 | B | pte-jones | That is the way! Pour it on! | angry |  | I | 2.3 |

**`d-rounds-stay`**. Pick `stay`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Roberts, I am staying by you. Sit against the wall. | warm |  | I | 3.7 |
| 2 | B | pte-roberts | God keep you, Hughes. | exhausted |  | I | 1.9 |

**`d-rounds-hang`**. Pick `hang-back`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Let the others fire. I keep close. | afraid |  | I | 2.6 |
| 2 | B | sergeant | Hughes! Keep your piece up, and your head too! | angry | shout | I | 3.4 |

**`d-rounds-hesitate`**. Hesitate.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | sergeant | Hughes! What are you waiting for? Pick a mark! | angry | shout | I | 3.4 |


**`d-empty`**. Plays once at `tr-empty`, when the player's box is empty (`ammoAtMost 0`, S-27). Not a fail.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | sergeant | Your box is empty, Hughes. Fix bayonets. | determined |  | I | 3.0 |


#### 2b Brooks Hill (Stage 2)

**`d-brooks`**. Plays at `tr-brooks`; line 4 at the recall.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | At Brooks Hill about five hundred militia stand above the road. Smith orders a counter-attack. | neutral |  | P | 6.2 |
| 2 | M | officer-light | Light companies, up the hill! Open order! | determined | shout | I | 3.1 |
| 3 | M | narrator | Captain William Soutar of the Marines wrote: "Sometimes we took possession of one hill, sometimes of another..." | neutral |  | V (NPS Hollister, W5; `attested`) | 7.2 |
| 4 | M | sergeant | Recall! Back to the road and close the column! | determined | shout | I | 3.4 |
| 5 | M | narrator | Lieutenant John Barker wrote that they were "totally surrounded with such an incessant fire as it's impossible to conceive." | neutral |  | V (via ABT) | 8.0 |


#### 2c The road (Stage 2)

**`d-road`**. Plays at `z-road-1`. The sergeant's last line leads into the run.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | pte-jones | My tongue is a rag. Is there water? | exhausted |  | I | 2.7 |
| 2 | M | narrator | Ensign Henry De Berniere wrote that the light companies were "so fatigued with flanking they were scarce able to act," and that "our ammunition began to fail." | exhausted |  | V (fragment, via NPS) | 10.1 |
| 3 | M | sergeant | Count your cartridges. How many have you? | determined |  | I | 3.1 |


#### N5 setup and results

**`d-run`**. Plays at `z-run-trigger`. N5 follows.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | De Berniere again: "we began to run rather than retreat in order." | neutral |  | V (fragment, via NPS) | 4.6 |
| 2 | M | officer-light | Fall in, all of you! The next man past me gets the bayonet! | angry | shout | P | 4.1 |

**`d-run-fall`**. Pick `fall-in`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Hold your file! Walk, do not run! | determined | shout | I | 2.6 |

**`d-run-run`**. Pick `run`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Run! They will cut us to pieces! | afraid | shout | I | 2.5 |
| 2 | B | sergeant | Hughes! Stand! Hughes! | angry | shout | I | 1.9 |

**`d-run-house`**. Pick `house` (what-if).

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | That house. I can lie there until dark. | afraid |  | I | 2.9 |

**`d-run-help`**. Pick `help`.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | player | Roberts. Lean on me. We walk it together. | warm |  | I | 3.1 |
| 2 | B | pte-roberts | I am a weight on you, Hughes. | exhausted |  | I | 2.3 |

**`d-run-hesitate`**. Hesitate.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | sergeant | Move, man! With the file, not against it! | angry | shout | I | 3.1 |


#### 2d Percy (cutscene `c-percy`)

**`d-percy`**. Narrator and Percy over the camera; 28 s.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | Lord Percy's brigade holds a hill beside the road: about a thousand men and two guns. | neutral |  | P | 5.7 |
| 2 | M | percy | Bring the guns up. Clear the road. | determined |  | P | 2.6 |
| 3 | M | narrator | [Two six-pounders fire. The militia fall back from the road.] | neutral |  | P | 4.3 |
| 4 | M | narrator | The flank companies shout for joy, and for a time the firing stops. | neutral |  | P | 4.6 |
| 5 | M | narrator | Percy takes command. After about half an hour he orders the march. The flank companies lead; the 23rd Foot forms the rear guard. | neutral |  | P | 8.3 |


#### 2f Menotomy (cutscene `c-menotomy`)

**`d-menotomy`**. Narrator over the camera; no killing is shown; 30 s.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | Percy has ordered the houses cleared of men who fire from them. | neutral |  | P | 4.4 |
| 2 | M | narrator | Lieutenant Frederick Mackenzie wrote that the soldiers "forced open many of the houses from which the fire proceeded and put to death all those found in them." | sad |  | V (via NPS) | 10.1 |
| 3 | M | narrator | "Many houses were plundered," he added, "notwithstanding the efforts of the Officers to prevent it." | sad |  | V (fragment) | 6.6 |
| 4 | M | voice-road | King Hancock forever! | angry | shout | V | 1.9 |
| 5 | M | narrator | Percy wrote of a fire that "like a moving circle surrounded and followed us wherever we went." | neutral |  | V (Percy to Harvey, W12; `attested`) | 6.6 |


#### 2g The last stretch (Stage 2)

**`d-last`**. Plays when `c-menotomy` ends (the end of `tr-menotomy`).

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | At the Cambridge junction Percy takes the left road, toward Charlestown. The right road leads to a bridge the militia have taken up. | neutral |  | P | 8.5 |
| 2 | M | pte-jones | The light is going. | exhausted |  | I | 1.7 |
| 3 | M | sergeant | Keep your files closed. Charlestown is ahead. | determined |  | I | 3.3 |


#### 2h The Neck (cutscene `c-neck`)

**`d-neck`**. Narrator over the camera; 26 s. Ends the mission.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | M | narrator | The column crosses the Neck and halts on the heights. | neutral |  | P | 3.8 |
| 2 | M | narrator | Of about 1,700 British engaged, 273 were killed, wounded or missing. American losses were 95, of whom 49 were killed. | neutral |  | P | 7.6 |
| 3 | M | narrator | Lieutenant John Barker wrote: "Thus ended this expedition, which from beginning to end was as ill planned and ill executed as it was possible to be." | neutral |  | V (Wheeler, W11; `attested`) | 9.5 |

**`d-neck-mate`**. Plays when `c-neck` ends, only if `pte-roberts` is alive; the ending waits for it.

| # | Path | Speaker | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|
| 1 | B | pte-roberts | We are through, Hughes. | exhausted |  | I | 2.0 |

---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one counter or flag supplies.

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
|---|---|---|---|
| `objectives` | 30 | Primary objectives done, out of 6 | `primaryDone / primaryTotal`. Always 6 of 6 on a pass, so this is the floor |
| `optional` | 20 | `o-column`, `o-blanchard`, `o-davis`, `o-rounds`, `o-mate`, out of 5 (out of 4 if `o-davis` is cut, S-33) | `optionalDone / optionalTotal`. Items closed by a choice still count in the total (N1 `flank` and N2 `cover` close `o-column`) |
| `choices` | 25 | Mean of the five nodes' `gradeWeight`, hesitations included | `choiceWeights[]` |
| `time` | 10 | Speed | `parSeconds` 560, `maxSeconds` 840. The clock is play only (S-5): a first competent run is about 605 s, a fast clean one about 510 s |
| `casualties` | 15 | File-mates lost in play | `maxLosses` 2. `losses` counts deaths in play of the four actors flagged `countsAsLoss: true`: `acton-1`, `acton-2`, `pte-roberts`, `pte-jones`. Davis, Hosmer, Blanchard, Lister, the guard's wounded and every `casualty` action never count (S-16, S-17) |
| `accuracy` | 0 | Not used | No kill score: the metric rewards hit ratio, and this mission rewards holding fire and keeping rounds (WT 5.3, LC G7) |
| `stealth` | 0 | Not used | No detection mechanic |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 30 }, { metric: 'optional', weight: 20 },
    { metric: 'choices', weight: 25 },
    { metric: 'time', weight: 10, parSeconds: 560, maxSeconds: 840 },
    { metric: 'casualties', weight: 15, maxLosses: 2 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

### 7.2 Worked examples (recomputed with the formulas in `grading.ts`, by script, again in MS-12b after the N3 change)

`choices` value = (mean weight + 1) / 2; `time` value = 1 below par, else 1 - (seconds - 560) / 280; `casualties` value = 1 - losses / 2.

| Run | Choice weights (N1 to N5) | objectives | optional | choices | time | casualties | Score | Grade |
|---|---|---|---|---|---|---|---|---|
| Clean historical: all 5 optional, par time, no losses | +1, +1, +1, +1, +1 | 30 | 20 | 25 | 10 (560 s) | 15 | 100 | **S** |
| Good: 3 of 5 optional, carry at N3, stay at N4 | +1, +1, +0.5, +0.25, +1 | 30 | 12 | 21.9 | 7.1 (640 s) | 15 | 86.0 | **A** |
| Ordinary: 2 optional, one file-mate lost, neutral nodes | +1, 0, 0, 0, -0.5 | 30 | 8 | 13.8 | 5.0 (700 s) | 7.5 | 64.2 | **B** |
| Struggling: 1 optional, hesitations, one loss | -0.25, 0, -0.25, -0.25, -0.5 | 30 | 4 | 9.4 | 1.4 (800 s) | 7.5 | 52.3 | **C** |
| Broke cover at N2, rest historical, 3 optional | +1, -0.75, +1, +1, +1 | 30 | 12 | 20.6 | 7.9 (620 s) | 15 | 85.5 raw A | **B** (cap) |
| Good, with `o-davis` cut (3 of 4 optional), carry at N3, stay at N4 | +1, +1, +0.5, +0.25, +1 | 30 | 15 | 21.9 | 7.1 (640 s) | 15 | 89.0 | **A** |
| Froze at every node, no optional, over max time, two losses | -0.25, 0, -0.25, -0.25, -0.5 | 30 | 0 | 9.4 | 0 (900 s) | 0 | 39.4 | **D** |

### 7.3 Outcome caps (schema `gradeCap`)

| Outcome | Cap | Reason |
|---|---|---|
| `o-pass-full` | none | The record's path, or better |
| `o-pass-shaken` | B | You left the column at the shots; the best run is no longer the best |

### 7.4 Counters, flags and engine-owned values

Mission flags: `marching`, `march-go`, `rear-half`, `flank-route`, `left-column`, `at-wall`, `broke-cover`, `fire-free`, `blanchard-helped`, `davis-lifted`, `wounded-aided`, `n3-done`, `fire-policy` (string: `careful`, `free`, `none`), `stayed-with-mate`, `hung-back`, `run-steady`, `ran`, `helped-mate`, `rounds-done`. **No engine-owned flags (S-27):** the cartridge count is read with the condition `ammoAtMost` (`not ammoAtMost 9` for ten or more, `ammoAtMost 0` for an empty box). Stats: `losses` as above; `shotsFired` and `shotsHit` are recorded but not graded.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: at the bridge the volley killed two Americans and wounded about four more of about 400 (NPS FAQ and ABT; casualty counts differ, LC Casualties). On the road about 49 Americans and 73 British were killed (NPS, Hollister).

- **Stage 1.** A player standing within 6 m of Davis at the volley has about a 10 percent chance of one hit and under 3 percent of dying (aimed trained fire at 75 m is about 27 percent per ball on a man-sized target, WT 6.1 row 23, and fewer than 15 balls are aimed at the leading files; the rest go over or short). After `fire-free`, the guard's fire is scattered (cone x2.5). A player on the N1 `flank` route in the open meadow is about 1.5 times as exposed. The N2 `wall` option halves the exposure on that one volley (rest modifier, WT 6.1 row 22).
- **Stage 2.** Across Meriam's Corner and Brooks Hill, about 15 to 20 percent for one hit, 4 percent for death on Standard; across the whole segment about 35 percent for one hit and 10 percent for death. Running (N5 `run`) raises exposure for about 8 s (moving x2). Militia fire is from cover at 40 to 80 m (WT 4.3, 6.1 rows 24 and 31) and is unaimed at moving flankers (cone x2).
- **Story:** `fc-killed` becomes a knock-down and recovery.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `ride`, `follow`, `flee`, `crowd`, `line-hold`, `column-march`, `retreat`, `skirmish`, `scripted`, `volley-by-subdivision`, `open-order-advance`, `ambush-from-cover`); each argument resolves to a marker, zone or path in section 1.3. Character, outfit, item and mount ids are **proposals** to be matched to the art and engine registries (S-25). **Face** column: **U** = unique head, **P** = a pool face with the right age and build (S-11: Hancock, Adams, Dawes and Munroe are the set #5 shared heads and none appears here).

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
|---|---|---|---|---|---|---|---|
| `davis` | Capt. Isaac Davis | `militia-man`, `militia-minuteman` (floured hair, G on the look) | patriot | (-102, 22), 90 | `column-march:p-column` | **U** | `historicalFigure: davis-isaac`. Gunsmith, 30, elected captain (ABT). Killed at `tr-volley` by `casualty`. Close-ups in `c-intro` and the volley justify the unique head. Do not model him on the 1875 Minute Man statue (ABT: "reputedly") |
| `buttrick` | Maj. John Buttrick | `militia-man`, `male-civilian-farmer` | patriot | (-108, 18), 90 | `column-march:p-column` | **U** | `historicalFigure: buttrick-john`; **essential**. Gives the order (S). His close-up at the order justifies the unique head |
| `barrett` | Col. James Barrett | `militia-man`, `male-civilian-farmer` (an older man) + `mount: horse-saddle` | patriot | (-140, 25), 90 | `scripted` (rides at the rear and repeats the order, ABT) | P | `historicalFigure: barrett-james`. In the intro and N2 only |
| `brown` | Capt. David Brown, Concord | `militia-man`, `male-civilian-farmer` | patriot | (-95, 30), 90 | `column-march:p-column` | P | Real (Coburn: 52 men); not yet in `people.md` (owed, section 10) |
| `concord-officer` | An officer of the Concord companies | `militia-man`, `male-civilian-farmer` | patriot | (-92, 12), 90 | `idle` | P | The "burn the town down" line is reported of an officer called Lt. Joseph Hosmer in later accounts (American Heritage, secondary); left unnamed. He is not Abner Hosmer |
| `hosmer` | Abner Hosmer | `militia-man`, `militia-minuteman` | patriot | (-104, 24), 90 | `column-march:p-column`; `interact` at `m-hosmer` | P | `historicalFigure: hosmer-abner`; 20 or 21 (Lucy Hosmer's diary, ABT). Killed at `tr-volley` by `casualty` (NPS: under the right eye, killed instantly; not shown). His lines are I |
| `blanchard` | Luther Blanchard | `militia-man`, `militia-minuteman` (a fife) | patriot | (-106, 22), 90 | `column-march:p-column` (plays `snd-fife-cockade`) | P | `historicalFigure: blanchard-luther`. Wounded at `tr-volley` by `casualty` (NPS: throat; ABT: a graze; he has **no** line). `m-blanchard` is his interact point. **Essential** (MD-SLICE-12c): live fire in play only wounds him, so `o-blanchard` always has its subject; he halts (`idle`) at `tr-volley` |
| `acton-1`, `acton-2` | Acton file-mates | `militia-man`, `militia-minuteman` | patriot | (-101, 22), (-99, 24), 90 | `column-march:p-column`; `idle` at `tr-volley`; `line-hold` at `tr-order`; `follow:player` on N1 `flank` | P | Composite. **`countsAsLoss: true`**: a live kill in play counts in `losses` |
| `laurie` | Capt. Walter Laurie, 43rd | `redcoat-officer`, `british-officer` (43rd, white facings, UC 3.2) | british | (155, 60), 270 | `line-hold`, then `retreat:p-british-retreat` | P | `historicalFigure: laurie-walter` (spelling varies, PP). On foot (G). He asked Smith for help just before the firing (LC) |
| `wounded-regular` | A wounded regular | `redcoat-light-infantry`, `british-light-infantry` | british | (138, 62), 270 | `idle` (set by `casualty wounded` at `tr-guard-broken`) | P | Unnamed, invented. Bandage and pallor, no open wound on the Blood and Gore off setting; see section 9. Follows the player on N3 `carry` |
| `sergeant` | A light company sergeant | `redcoat-light-infantry`, `british-light-infantry` (mock scarlet, UC 3.4) | british | (-262, -88), 100 | `column-march:p-battle-road` | P | Composite |
| `pte-roberts`, `pte-jones` | Privates of the file | `redcoat-light-infantry`, `british-light-infantry` | british | (-258, -90), (-246, -92), 100 | `column-march:p-battle-road`; Roberts `follow:player` on N4 `stay` and N5 `help` | P | Composite, invented names. **`countsAsLoss: true`**. Roberts is wounded by `casualty` at `tr-meriam-fire` |
| `officer-light` | A light company officer | `redcoat-officer`, `british-officer` (23rd, blue facings; no mount) | british | (-240, -95), 100 | `column-march:p-battle-road` | P | Unnamed; carries a fusil as a look prop (UC 3.3, G) but is **unarmed in the engine** (no `npc.troop`): no source has any light-company officer firing his fusil at Meriam's Corner or on the road (MD-SLICE-12c, section 16 note 21) |
| `lister` | Ens. Jeremy Lister, 10th | `redcoat-officer`, `british-officer` (10th, yellow facings) | british | (-230, -93), 100 | `column-march:p-battle-road` | P | `historicalFigure: lister-jeremy`. Wounded at `tr-meriam-fire` by `casualty` (his own words: "a shot through my right elbow joint", NPS) |
| `smith` | Lt. Col. Francis Smith, 10th | `redcoat-officer` + `mount: horse-officer`, `british-officer` (10th, yellow facings) | british | (80, 20), 90 at `tr-brooks`; (300, 45) at `tr-percy` | `ride:p-battle-road` | P | `historicalFigure: smith-francis`. Shared with M11. "A very fat, heavy man" (an officer's diary in Coburn): a heavy build, never a caricature. Leg bandaged at `c-percy` (G; the place of the wound is disputed) |
| `percy` | Brig. Gen. Hugh, Earl Percy | `redcoat-officer` + `mount: horse-officer`, `british-officer` | british | (310, 45), 270 | `scripted` | P | `historicalFigure: percy-hugh`. At `c-percy` only |
| `voice-road` | A militiaman, unseen | `militia-man` | patriot | (400, 40), 270 | `scripted` | P | Speaks the one attested line in `c-menotomy`; seen at most as a silhouette on a wall |

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour | Initial |
|---|---|---|---|---|---|---|---|---|
| `g-acton` | Acton minute company (37 men, 12 shown) | `militia-man`, `militia-minuteman` (floured hair) | `militia-musket`, `cartridge-box`, `powder-horn` | 12 | column | (-110, 25), 90 | `column-march:p-column`; `idle` at `tr-volley` (the column halts); `line-hold` at `tr-order` | yes |
| `g-concord` | Concord, Lincoln and Bedford companies | `militia-man`, `male-civilian-farmer` | same | 14 | column | (-125, 28), 90 | `column-march:p-column`; `idle` at `tr-volley`; `line-hold` at `tr-order` | yes |
| `g-bridge-guard` | Laurie's guard (4th, 10th, 43rd light companies, about 96 men, 12 shown) | `redcoat-light-infantry`, `british-light-infantry` (blue, yellow, white facings mixed) | `brown-bess-short`, `bayonet`, `cartridge-box-36` | 12 | line | (150, 58), 270 | `line-hold`; `volley-by-subdivision` at `tr-volley`; `retreat:p-british-retreat` at `tr-guard-broken` | yes |
| `g-plank-party` | Three men at the bridge's east end | same | `brown-bess-short` | 3 | skirmish | (130, 55), 270 | `scripted` (lifting planks), then `retreat:p-british-retreat` | yes |
| `g-light-column` | Light companies of Smith's column (the 23rd's among them, 28 shown) | `redcoat-light-infantry`, `british-light-infantry` | `brown-bess-short`, `bayonet`, `cartridge-box-36` | 28 | column | (-440, -10), 90 | `column-march:p-battle-road`; `retreat:p-battle-road` for the counter-attack recall | no (`tr-seg-start`) |
| `g-light-flank` | The flank guard (Foster: "about 80 or 100 men", 8 shown) | same | same | 8 | skirmish | (-300, -60), 100 | `open-order-advance:m-brooks-hill` at `tr-brooks`; rejoin the column at `tr-percy` | no |
| `g-militia-meriam` | Reading, Chelmsford and Billerica companies | `militia-man`, `male-civilian-farmer` | `militia-musket`, `cartridge-box`, `powder-horn` | 10 | skirmish | (-60, -5), 270 | `ambush-from-cover:z-meriam-barns`; `skirmish:z-brooks-hill` after `tr-brooks`; despawn at `tr-percy` | no |
| `g-militia-brooks` | Sudbury and other companies on Brooks Hill ("some 500", 14 shown) | same | same | 14 | skirmish | (110, -45), 270 | `ambush-from-cover:z-brooks-hill`; `skirmish:z-run-trigger` after the recall; despawn at `tr-percy` | no |
| `g-percy` | Percy's brigade (about 1,000, 24 shown: 4th, 47th, Marines, 23rd battalion companies) | `redcoat-line-infantry`, `british-line-infantry` (ART-07, S-33: cocked hat, white tape, laced coat; UC 3.3) | `brown-bess-long`, `bayonet`, `cartridge-box-36` | 24 | line | (310, 45), 270 | `line-hold` | no (`tr-percy`) |
| `g-percy-guns` | Two six-pounder crews | `redcoat-gunner`, `british-gunner` (ART-07, S-33; G: dark blue, UC gap) | `six-pounder` | 6 | skirmish | (320, 40), 270 | `scripted` | no (`tr-percy`) |

- **Light infantry look.** Short coat, red square-cut waistcoat, black slings, leather cap, horn and bullet bag, hatchet (UC 3.3). No knapsacks, 36 rounds each (UC 3.5). **Damp and dirty from a night in the marsh**, coats torn and caps lost by afternoon (UC 3.5, De Berniere). Hair plaited and tucked. Facing masks for the 23rd are blue with the yellow, blue and red lace of UC 3.2 (Prince of Wales feathers on the button decal). ART-07 builds the 23rd light-company variant (S-33).
- **Militia look.** Homespun and cloth-coloured coats, waistcoats, breeches, felt hats, wool stockings, cartridge boxes (17 to 19 round block) or horns; some bayonets, a hatchet on a few belts (UC 1.1 to 1.3). The Acton men have floured hair (NPS militia page); the look is a pool head variant, cut first if late (S-33). The player's horn has an orange ribbon at each end (Willard Buttrick's horn did, NPS; a detail to pass to art, G for this man). Nothing is uniform.
- **Head count.** Stage 1 peak about 52 NPCs (militia 12 + 14 + 9 named; British 12 + 3 + 2). Stage 2 peak about 73 at `c-percy` (column 28 + flank 8, Percy's 24 + 6, 7 named, the militia groups despawned). It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the guard and Percy's brigade stand 60 m or more away. If E-11 cannot hold 30 fps on Low, the same fallback as M11 applies on every preset.
- **Scale.** About 26 militia on screen against about 400 present at the bridge (1 in 15) and 12 British against about 96 (1 in 8): the on-screen odds are about 2 to 1 for the militia where the record says about 4 to 1. The History Notes say the game shows far fewer men; a caption (`d-intro` line 3) gives the Acton count.
- **Scripted casualties.** Stage 1, `tr-volley`: `casualty davis dead`, `casualty hosmer dead`, `casualty blanchard wounded`, `casualty g-acton wounded` (count 1). `tr-guard-broken`: `casualty g-bridge-guard dead` (count 2), `casualty g-bridge-guard wounded` (count 3), `casualty wounded-regular wounded`. Scaled **up** from the NPS toll of 3 dead or mortally wounded and 9 wounded of about 96, so the scene reads. Stage 2, `tr-meriam-fire`: `casualty g-light-column dead` (count 2, Foster), `casualty pte-roberts wounded`, `casualty lister wounded`.

### 8.3 Props, horses and sounds

- **Props.** North Bridge (timber, loose planks with a removed-plank state), causeway stone wall, Elm Brook plank bridge, fife and drum, planks, two six-pounders with limbers (common pack, S-33), the player's powder horn and cartridge box, a farmhouse door for `m-house-run`, smoke columns over Concord, stone walls and rail fences, bare-to-budding orchard. **No scalp, no hatchet blow, no corpse mutilation prop, anywhere.**
- **Horses.** `horse-saddle` (Barrett, a farm horse), `horse-officer` (Smith, Percy, the Percy staff), colour variants of the shared horse mesh. Nothing rides in Stage 1 except Barrett.
- **Sounds.** Section 1.3 lists the ids. No spoken voice. Alarm guns and bells at a distance (WT 5.2 audibility: a musket volley is heard about 4 km, a cannon 20 km).

---

## 9. Depiction and respectful-handling notes

- **Violence and the toggle.** This mission has killing: Davis and Hosmer at the bridge, the guard's dead, the player's own musket, the running fight, the shut houses of Menotomy in narration. The BRIEF's **Blood and Gore toggle** (default on) governs it. On: dark stains on clothing and a small spray at close range, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse, no stains. **Neither setting** shows a close-up of a wound, a body part, a head strike or any mutilation. The deaths of Davis and Hosmer are a fall and a fixed camera moving away, not a spectacle. No kill counter is shown, scored or recorded in the grade.
- **The wounded man at the bridge.** The NPS says only that it "is believed" that Ami White struck a wounded soldier in the head with a hatchet (FAQ, opened); Percy's report of 20 April and Hulton's letter say wounded soldiers were scalped and mutilated, which the Park Service calls news that "inflamed British feelings" (unconfirmed, LC); two Concord men publicly denied any scalping, and a militiaman later saw the soldier "sitting up and wounded" (Boston 1775, secondary, search only). The mission treats this as **sourced and contested** and does not stage it: a wounded man asks for water, and the player chooses between water, his musket and a carry. By the rule in S-34 the player is never offered violence against a wounded, captive or helpless person, in this mission or any other. No blow, no scalping and no name appears on screen, and both the Park Service's "believed" and the unproven British charge are History Notes items only (section 10.2, item 6).
- **British regulars** are professionals doing a job and suffering for it. Laurie holds a bridge, Smith commands a march he did not choose, Percy ends a rout, De Berniere and Barker write regretfully. The private, the sergeant and the file are not cartoons: the sergeant is fair, Jones is thirsty, Roberts is hit. Menotomy is told by Mackenzie's own words, with the officers' effort to stop plunder in the same breath, and no killing is staged.
- **The militia** are farmers, craftsmen and a gunsmith with names, towns and ages, not a faceless mob. They fear for their houses (the smoke), and they are frightened, angry and sometimes cruel, as the sources allow.
- **Hannah Davis and the Acton families.** Hannah Davis appears only in a narrator line and in the History Notes (ABT; her recollection 60 years later: "take good care of the children"). No Acton woman is on screen.
- **People of colour (R-E).** About 20 Black men, free and enslaved, answered the alarm on 19 April (NPS militia page). The mission places **two Black militiamen as ordinary, unnamed members** of the Concord and Lincoln ranks, with no lines and no card, where the sources do not name them. Caesar Jones and Cambridge Moore of Bedford, enslaved men said to have marched with the Bedford companies, appear only in a search summary; they are **not placed**, and if verified they become NPC cards only (never playable). Mackenzie's "a Negro (the only one who was observed to fire at the Kings troops) was wounded near the houses close to the Neck" is a History Notes item (the man is unnamed, his status unknown); he is not staged. Prince Estabrook belongs to M11.
- **Native people.** None appears, and the mission makes no Native claim. Ami White (the name the Park Service gives) is not a Native person.
- **The invented private.** "Hughes" is not a historical person; his name, Jones and Roberts are generic. The 23rd was the Royal Welch Fusiliers by name, but men of many origins served in it (G): no accent or stereotype is given to any of them.
- **Real people's lines.** Everything a named real person says here is tagged P, S or I, and the History Notes tell the player the conversations are invented.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (199 words counting the dramatized lines; word count from the data, R-20)

**`whatHappened`** (98 words)

> On 19 April 1775 about 400 militia marched to the North Bridge. About 96 British light infantry under Captain Walter Laurie guarded it. Three shots splashed into the river. The regulars then fired into the column and killed Captain Isaac Davis and Abner Hosmer of Acton. Major John Buttrick ordered the militia to fire, and the British fell back. At noon Lieutenant Colonel Smith began the march to Boston, and militia fired on the column all the way. Lord Percy's brigade met it near Lexington. The British lost 273 of about 1,700 men. The colonists lost about 95.

**`dramatized`** (five short lines, 101 words)

1. The Acton minuteman, the 23rd Foot private and his file-mates are invented. Real people's lines are written for the game, except a few quoted from their letters and diaries.
2. Both sides said the other fired first at the bridge. The National Park Service says the British did.
3. Davis's and Buttrick's words were recorded later and vary.
4. How a wounded soldier at the bridge died is unclear. The British said militia scalped him. That is unconfirmed and is not shown.
5. The game shows far fewer men, moves Brooks Hill closer and shortens the road. Tasks such as helping Luther Blanchard are invented.

**What the sources cannot settle** (`limits`, 77 words, shown under its own heading)

1. The British loss of 273 is the National Park Service count. Gage's official return gives 272, and Mackenzie's own return gives different numbers again.
2. The National Park Service has three British companies at the bridge. American Battlefield Trust has one at the bridge end and two on the road.
3. Percy's brigade is placed at Lexington at about 2:30 (Mackenzie) or about 3:00 (the National Park Service), so the hour of its meeting with Smith's column is uncertain.

**`sources`** (schema `SourceRef`: title and URL, all https, none Wikipedia)

| Title | URL |
|---|---|
| National Park Service, Minute Man NHP, North Bridge FAQ | https://www.nps.gov/mima/north-bridge-questions.htm |
| National Park Service, Minute Man NHP, April 19, 1775 | https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm |
| National Park Service, Meriam's Corner | https://www.nps.gov/mima/learn/historyculture/meriam-s-corner.htm |
| National Park Service (Hollister), The Embattled British Column | https://www.nps.gov/articles/000/the-embattled-british-column-survival-against-the-odds-on-the-battle-road.htm |
| National Park Service, The Militia and Minute Men of 1775 | https://www.nps.gov/mima/learn/historyculture/the-militia-and-minute-men-of-1775.htm |
| American Battlefield Trust, Three Men of Acton | https://www.battlefields.org/learn/articles/three-men-acton |
| American Battlefield Trust, North Bridge: First Forcible Resistance to the British Advance | https://www.battlefields.org/learn/articles/north-bridge-first-forcible-resistance-british-advance |
| American Battlefield Trust, Rev. William Emerson's account of 19 April 1775 | https://www.battlefields.org/learn/primary-sources/concord-north-bridge |
| American Heritage, The Drama at Old North Bridge | https://americanheritage.com/drama-old-north-bridge |
| Richard Wheeler, Voices of Lexington and Concord, American Heritage (April 1971) | https://www.americanheritage.com/voices-lexington-and-concord?page=4 |
| Letters of Hugh, Earl Percy, from Boston and New York, 1774-1776 (ed. Bolton, 1902), letter XVIII, Percy to General Harvey, 20 April 1775 | https://archive.org/details/cu31924032740585 |
| Frederick Mackenzie, A British Fusilier in Revolutionary Boston (1926) | https://archive.org/details/ABritishFusilierInRevolutionaryBoston_392 |
| Frank Warren Coburn, The Battle of April 19, 1775 (1912) | https://archive.org/details/battleofapril00cobu |
| Arlington Historical Society, The Battle of Menotomy | https://arlingtonhistorical.org/learn/articles/the-battle-of-menotomy/ |

The text above, `limits` included (DATA-01, 77 words), is the `historyNotes` block in `src/missions/data/m12-bridge-and-road.ts`, word for word. The 199-word count is from R-20, before `limits`.

### 10.2 Honest limits (a "Learn more" panel under the card; the longer note)

| # | What the script does | Why it is a limit | Status |
|---|---|---|---|
| 1 | The British fire first at the bridge, three shots then a volley | NPS and ABT say so; Emerson, a witness on the American side, wrote the same day that the militia "received the fire of the enemy in three several and separate discharges ... before it was returned" (V via ABT); De Berniere's report of the same day says Laurie's party was "attacked by about 1500 rebels" (V via NPS); Laurie wrote "A general popping from them ensued" (V via American Heritage) (LC Uncertain 8) | Disputed; the game follows NPS and says so |
| 2 | Davis's "not a man of us is afraid to go" and Buttrick's "Fire! For God's sake, fire!" | The Davis line has no named primary source in ABT; Wheeler credits a report by Thomas Thorp, Coburn prints a different version. Buttrick's order has three printed wordings (NPS: "Fire, for god's sake fire!") (LC Uncertain 9). The oaths in Brown's reported shout are removed | Reported later (S or P); the card says so |
| 3 | About 400 militia and about 96 British, with 26 militia and 12 British shown | NPS and ABT: about 400 and about 96; Coburn: "at least 490" and companies of 43rd, 10th and 4th; ABT: about 100 British across the bridge; NPS: three companies, seven in all, four to Barrett's farm; ABT: nearly 250 first gathered at Buttrick's call (LC Uncertain 6, 7) | Ranges; the card says the game shows far fewer |
| 4 | Davis and Hosmer die at the volley; Blanchard is wounded | NPS: Davis "shot through the heart", Hosmer struck under the right eye and killed instantly, Blanchard "shot through the throat"; ABT: Hosmer "tumbled down with a mortal wound" and Blanchard's arm was grazed. Hosmer is 20 (Lucy Hosmer's diary) or 21 (ABT). Davis and "one of his men" fell in the first volley (ABT) | Disputed in detail; the script follows NPS for the dead, gives Blanchard no line, and does not name an age on screen |
| 5 | The planks are half up when the militia arrive | NPS: an officer suggested ripping up the planks and another sent men into the fields; ABT: the British recrossed in time to tear up "a few planks"; LC: Buttrick told them to stop | Attested in outline |
| 6 | A wounded regular at the east end who asks for water; no option to strike him (S-34) | NPS: it "is believed" that Ami White struck a wounded soldier in the head with a hatchet. J. L. Bell's Boston 1775 posts (secondary, search only; one page was too long for my fetch to read in full) carry Emerson's wording and Gage's account of a scalped soldier, with Zechariah Brown and Thomas Davis publicly denying scalping and Thomas Thorp recalling the man "sitting up and wounded". Percy and Hulton made the same charge (LC) | Contested. The game shows no blow, offers none and names no one on screen. URL: https://boston1775.blogspot.com/2013/05/very-barbarously-broke-his-scull-and.html |
| 7 | Where the militia stood | The NPS cultural landscape inventory puts the British guard on the causeway and the Buttrick houselots and the "Muster Field"; its overview and Coburn put the militia on the hill west of the bridge; the militia first formed on Punkatasset Hill, outside the unit (MG 3.4). NPS FAQ: the militia gathered at Punkatasset Hill and advanced to Brown's pasture, the Muster Field | The mission uses the Muster Field as the ridge; layout is G |
| 8 | The march is 223 m at 1.5 m/s and the music is "The White Cockade" | NPS says only "field music"; Coburn names the tune and the fifers (Luther Blanchard and John Buttrick, who was in Brown's company); ABT says Blanchard learned it. Real distance and pace are not recorded | Tune: reported; pace: G |
| 9 | Floured hair for the Acton men | NPS militia page says the company was noted for "flouring" their hair for the march (V via LC). ABT does not mention it | Attested by one source |
| 10 | Stage 2 starts at "about half past twelve" | NPS: 12:30 for Meriam's Corner; the retreat starts at noon (Hollister: "around noon") | Attested; approximate |
| 11 | The British fire a volley after crossing the Elm Brook bridge; the militia answer | Foster (NPS): the British "faced about suddenly, and fired a volley of musketry upon us"; Capt. John Brooks's account says the colonists fired first. NPS calls Brooks's fire the colonists' first offensive action of the war. Two British dead at the brook (Foster) | Disputed; the script follows Foster for the volley and for the two dead |
| 12 | A flank guard of 8 shown for "about 80 or 100 men" | Foster's estimate (NPS) | Scaled; the card says the game shows few |
| 13 | Brooks Hill is moved from about 1.6 km to about 200 m east of the Corner | Folded for length (MG 3.5 once put the hill about 0.55 km out; S-31 keeps the fold at about 200 m) | Flagged on the card |
| 14 | The private is in a light company of the 23rd | The 23rd's grenadiers (29) and light (35) companies were with Smith; the battalion companies were with Percy and formed the rear guard from Lexington (Mackenzie, LC Forces). Where the 23rd's flank companies were at the bridge and at Meriam's Corner is not documented. At the head of the column from Lexington is Mackenzie's own order | G |
| 15 | 36 rounds, no resupply | UC 3.5 and LC: 36 issued; De Berniere: "our ammunition began to fail"; Percy: "only our 36 rounds" (V via Coburn, which brigade the figure applies to is not clear). Whether Smith's men were resupplied at Lexington is not established in my sources | G on the mechanic |
| 16 | Percy at about three, with two six-pounders | Mackenzie: "at half after 2"; NPS: about three; NPS calls the guns the first artillery fire of the war (LC Uncertain 13). The flank companies shouting is Mackenzie's | Range; the card says "about three" |
| 17 | The road to Charlestown is shortened to 950 m | Fiske Hill, Parker's Revenge, Elm Brook Hill and Bloody Angle, Hartwell Tavern, the Lexington halt, Menotomy, the Cambridge junction and Great Bridge are all dropped from the map and told in captions and in this table. The real running fight was 15 to 18 miles (Percy, Hollister; LC Uncertain 21) | Flagged on the card |
| 18 | Menotomy by narration | About 25 Americans and 40 British dead by one count; 11 or 12 killed in and around the Jason Russell House (Arlington Historical Society, Concord Museum); Russell was about 59 and lame, Samuel Whittemore about 80 and survived; the Cooper Tavern killings. Percy ordered houses cleared; Mackenzie wrote the soldiers "put to death all those found in them" (V via NPS) and that houses were plundered despite the officers (V, read directly) (LC Uncertain 12, 20) | Attested in outline; counts differ. Not staged |
| 19 | "King Hancock forever" | What Mackenzie says the militia "frequently" called out behind the column (V, read directly); the road it is shouted on is G | Attested (a British hearing) |
| 20 | "Thus ended this expedition ..." | Barker's closing line, credited to him in Wheeler's anthology (V, W11); I could not open the diary itself (LC Uncertain 26) | Quoted as a narrator caption |
| 21 | Black participants | About 20 Black men, free and enslaved, answered the alarm (NPS militia page). Mackenzie: "A Negro (the only one who was observed to fire at the Kings troops) was wounded near the houses close to the Neck" (V, read directly), unnamed, status unknown. Two unnamed militiamen are in the ranks, no lines (section 9) | Handled by R-E |
| 22 | Casualty totals | British 273 of about 1,700 (73 killed, 174 wounded, 26 missing; NPS, Hollister); Gage's return 272; ABT 300. Americans 95 with 49 killed, or 93 (LC Uncertain 10) | Range; NPS first |
| 23 | Weather and light | No instrument record; the Blue Hill reconstruction is cool and clear; some sources say warm or cold (LC Uncertain 24) | Flagged; the sun heights in 1 are my rough run (G) |
| 24 | Smith's wound and his command | Wounded in the leg or the thigh somewhere west of Lexington (LC Uncertain 15); ABT's retreat page (as my tool summarised it) credits Pitcairn with the Concord search and the retreat order, while every other source gives Smith command, so Pitcairn is not in this mission (LC Uncertain 22) | Not shown beyond a bandage |

**Corrections that were owed to other docs (now made).** The architect has corrected `maps-and-geography.md` 3.4 (the M3 box and the bridge's distance from the east edge, S-30) and 3.5 (the Brooks Hill fold, S-31) and `lexington-concord.md` G2 (S-30). Still open, and not mine to edit: `people.md` has no entries for Capt. David Brown of Concord or for Lt. Joseph Hosmer of Concord; `lexington-concord.md` Uncertain 22 should give Blanchard's wound as "throat" (NPS FAQ, re-opened) or "graze" (ABT, re-opened), and the NPS also says Hosmer was killed instantly, which the ABT does not.

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Shared Lexington-Concord kit goes in the **set #5 pack** (S-11, the M10 and M11 ruling). All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a4-north-bridge`

| Asset | For | Low (MB) | High (MB) | Note |
|---|---|---|---|---|
| North Bridge: timber, about 40 loose planks, an intact and a half-pulled state; causeway stone wall | Stage 1 | 0.12 | 0.30 | Could join set #5 if a later mission reuses it |
| Elm Brook plank bridge | Stage 2 | 0.04 | 0.08 | |
| British light-company variant: short coat, leather cap, black slings, horn and bullet bag; 23rd blue mask, lace stripes and button decal; a damp, torn texture variant | Stage 2, guard | 0.20 | 0.45 | Regimental coat mesh and facing masks are in the common pack (UC 3.6) |
| Acton variants: floured-hair head texture, a horn with orange ribbon, a fife and a drum | Stage 1 | 0.07 | 0.15 | The floured-hair look is a pool head variant, cut first if late (S-33) |
| Unique heads with face morphs: Davis and Buttrick (2) | Cutscenes | 0.14 | 0.40 | Each has a close-up (S-35). Barrett, Brown, Laurie, Smith, Percy and Lister use pool faces |
| A wounded-man figure (lying pose, bandage and pallor state, a no-gore variant) | N3 | 0.04 | 0.08 | |
| Smoke columns over Concord, volley smoke cards | Both | 0.03 | 0.05 | |
| Animations: column of two, kneel-and-rest on a wall, give water, bind, carry (pair), open-order run, assisted walk | Both | 0.20 | 0.30 | Falls, hits and the assisted walk are in the M11 pack; the body-carry pair joins the assisted-walk ask (E-08, ART-04b, S-33), and if it is late `o-davis` is cut |
| Audio (no voice): the fife and drum "White Cockade" loop and drum cadence, three shots into water, the British and militia volleys at the bridge, fife cut, brook, Meriam's volley, two six-pounders, flank-company huzza, distant bell | Both | 0.45 | 0.90 | Web Audio, Opus or Ogg; no `.wav` ships; CC0 credits row needed |
| Mission data chunk (122 captions, 36 triggers, five nodes) | Both | 0.07 | 0.07 | About 65 KB minified (G) |
| **Total (sum of the rows above)** | | **1.36** | **2.78** | Inside the 2 and 5 averages. See the reconciliation below |

**Reconciliation with ADR 0012 S-35 (flagged for the architect).** S-35 quotes about 1.65 MB Low and 3.53 MB High. The first pass of this script was 1.51 and 3.13 and already included the two unique heads (0.14 and 0.40), so adding the heads again gives 1.65 and 3.53. S-33 then moved Percy's two six-pounders with limbers and the gunner outfit (0.15 Low, 0.35 High) to the common pack, which takes this pack from 1.51 and 3.13 to 1.36 and 2.78. The rows above are the honest sum. Davis and Buttrick stay unique heads (S-35) and are counted once, in the heads row. If the architect prefers to keep the quoted 1.65 and 3.53 as a ceiling, nothing in the pack changes, and both figures sit inside the 2 and 5 MB averages.

### 11.2 Set #5 pack share (M3 and M4 crops; not counted above)

| Asset | Low (MB) | High (MB) | Note |
|---|---|---|---|
| M3 heightmap and splat (0.80 km2) | 0.25 | 0.60 | MassGIS lidar, cleaned (MG 3.4: the modern allee, monuments and reforested edges removed) |
| M4 heightmap and splat (0.77 km2) | 0.25 | 0.60 | Low change (MG 3.6) |
| Farmhouses and barns for the ridge houselots, the Old Manse, Elisha Jones's, the Meriam house and two barns | 0.45 | 1.10 | Kit buildings with variants |
| Wet meadow cards, a river water material | 0.10 | 0.25 | |
| **M12's share** | **about 1.05** | **about 2.55** | Together with M10's and M11's shares inside the 7 and 20 MB set averages (G) |

### 11.3 Common pack (not counted here)

Militia male-civilian base and the `militia-minuteman` outfit with gear layer; the regimental coat mesh and the 4th, 10th, 23rd and 43rd facing masks (plus 47th and Marines white for Percy's men); Brown Bess short and long models; horse mesh and tack; pool faces for everyone except Davis and Buttrick; stone walls, rail fences, spring trees, orchard, grass cards; smoke and muzzle VFX; the M11 hit and fall clips. The shared set #5 heads (Hancock, Adams, Dawes, Munroe) are not used in M12. Added by S-33: Percy's two six-pounders with limbers and the `redcoat-gunner` outfit (M13 and Acts V and VI reuse field guns; about 0.15 MB Low and 0.35 MB High, G), and `redcoat-line-infantry` for the battalion companies, both from ART-07 with the 23rd light-company variant.

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

| Order | Cut | Saves | Side effects |
|---|---|---|---|
| 1 | Move the Stage 1 spawn 60 m closer to the file and drop the idle walk-in | about 30 s | None |
| 2 | Drop beat 2e: move `z-menotomy-trigger` to just past `z-percy`, so the road goes straight from `c-percy` to `c-menotomy` | about 40 s | No node lost; the "head of the column" fight is lost |
| 3 | Shrink the aftermath window (`t-aftermath` 40 to 15 s) | about 25 s for players who did the optionals | `o-davis` and `o-blanchard` become hard to finish |
| 4 | Replace N5 with a short cutscene card (the run) | about 35 s | Four nodes left; `o-wi-house` and `o-mate`'s help path go; seven outcomes |
| 5 | Intro to 28 s (drop `d-intro` lines 3 and 4) | about 8 s | The Acton count is lost from the intro |
| 6 | Cut N1; `d-council` ends in the march | about 20 s | Three nodes left (above the 2-node minimum); `o-wi-ridge` goes; six outcomes |
| | Total | about 158 s | Mission about 11 min |

N2, N3 and N4 stay in every version.

**Art-late cuts (S-33), taken before any trim above, with no length saving.** If the body-carry pair animation is late, `o-davis` is cut (section 3.2): `optionalTotal` becomes 4. If the Acton floured-hair head variant is late, the Acton men use pool heads and nothing else changes.

### 12.2 `setEnvironment` hours (weather clear throughout)

| When | Hour | Transition | Note |
|---|---|---|---|
| Mission start | 9.0 | n/a | Sun about 40 degrees, east-south-east |
| `tr-march` | 9.5 | 150 s | Sun about 45 |
| `tr-guard-broken` | 10.0 | 40 s | |
| `tr-standoff` (`c-standoff`) | 12.3 | 30 s | Smoke thinner; the bell |
| Stage 2 start | 12.5 | n/a | Sun about 58 degrees, due south, hard noon light |
| `tr-brooks` | 13.2 | 30 s | |
| `tr-road` | 14.4 | 45 s | |
| `tr-percy` | 15.0 | 10 s | Sun in the west-south-west, about 40 |
| `tr-percy`, after `c-percy` | 15.7 | 20 s | |
| `tr-menotomy` | 17.0 | 20 s | About 18 degrees up, long shadows, smoke lit gold |
| `tr-menotomy`, after `c-menotomy` | 18.4 | 40 s | Sunset 18:50 (LC); a red-gold sky is Blue Hill's and unsourced (G) |
| `tr-neck` | 18.9 | 10 s | Civil twilight ends 19:16 |

### 12.3 Cutscenes

| Id | Length | Content |
|---|---|---|
| `c-intro` | 36 s | Section 3.1 |
| `c-first-shot` | 8 s | A militia musket raised, a flash, the guard's line seen over the barrel, a white-out and a fade. No caption beyond the choice summary (what-if) |
| `c-ridge-away` | 8 s | The player turning down the back of the ridge, files marching away behind him. No caption beyond the summary |
| `c-standoff` | 30 s | From a high shot of the east bank at hour 10, the village smoke thinning, to the bridge at noon with the British column forming in the distance. Narrator `d-standoff` (4 lines, 25.1 s) |
| `c-house` | 10 s | The player through a farmhouse door, a column going by outside, a shut shutter. No caption beyond the summary |
| `c-percy` | 28 s | A hill east of the road; Percy's brigade in line, two guns, the flank companies in the road looking up; smoke from the guns; a cheer. `d-percy` (5 lines, 25.5 s). A `showCard` of 5 s comes first |
| `c-menotomy` | 30 s | A road lined with shut houses, smoke from one chimney that is not a hearth, a distant shot, doors closed. No body is shown. `d-menotomy` (5 lines, 27.4 s). A `showCard` of 4 s comes first |
| `c-neck` | 26 s | The column on the flat road to the Neck at dusk, the heights, a long red light; fade to the end card. `d-neck` (3 lines, 20.9 s). A `showCard` of 4 s comes first |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. The player's own shot is the `playerFired` condition (ADR 0012 S-15). Scripted deaths and wounds are `casualty` actions and never count toward `losses`. Flags marked **E** are set by the engine. Every node's options and hesitate result also end with `setFlag nX-done true` (X is the node number: `n1-done` ... `n5-done`); the table shows only the flags other triggers read. Stage 1 groups and actors spawn `idle` on the ridge (the guard spawns `line-hold`) and are given `column-march:p-column` by `tr-march`.

| id | `when` | `do` |
|---|---|---|
| `tr-start` | objective `o-join` active | `checkpoint cp-start`; `showMarker m-acton`; `showMarker m-smoke`; `playSound snd-bell-concord`; `setAlertness 1` |
| `tr-join` | objective `o-join` complete | `playDialogue d-ridge`; `showMarker m-hosmer` |
| `tr-hosmer` | `interact` target `hosmer` | `playDialogue d-hosmer` |
| `tr-council` | dialogue `d-ridge` done | `playDialogue d-council` |
| `tr-n1` | dialogue `d-council` done | `startChoice n-ridge` |
| `tr-wait-over` | timer `t-wait` elapsed | `setFlag march-go true` |
| `tr-march` | flag `march-go` true | `checkpoint cp-ridge`; `setFlag marching true`; `setObjective o-march active`; `setObjective o-column active`; `showMarker m-bridge`; `setBehavior davis column-march:p-column` (likewise `buttrick`, `hosmer`, `blanchard`, `brown`, `acton-1`, `acton-2`, `g-acton`, `g-concord`); `playSound snd-fife-cockade`; `playDialogue d-march`; `setEnvironment hour 9.5, 150 s` |
| `tr-left-lane` | all of: flag `marching` true, not flag `fire-free` true, not `inZone` `z-march-lane` | `setFlag left-column true` |
| `tr-early-fire` | all of: flag `marching` true, `playerFired`, not flag `fire-free` true | `cutscene c-first-shot`; `endMission o-wi-firstshot` |
| `tr-planks` | `inZone` `z-planks` | `playDialogue d-planks` |
| `tr-causeway` | `inZone` `z-causeway-mid` | `checkpoint cp-causeway`; `playSound snd-three-shots-splash at m-guard`; `playDialogue d-three-shots` |
| `tr-n2` | dialogue `d-three-shots` done | `startChoice n-shots` |
| `tr-volley` | timer `t-volley` elapsed | `playSound snd-volley-bridge-british at m-guard`; `playDialogue d-volley`; `setBehavior g-bridge-guard volley-by-subdivision`; `casualty davis dead`; `casualty hosmer dead`; `casualty blanchard wounded`; `casualty g-acton wounded` (count 1); `playSound snd-fife-cut`; `setBehavior idle` on `buttrick`, `brown`, `acton-1`, `acton-2`, `blanchard`, `g-acton` and `g-concord` (the column halts and holds fire); `setAlertness 3`; `startTimer t-order 6`; `startTimer t-break 30` |
| `tr-order` | timer `t-order` elapsed | `setFlag fire-free true`; `playSound snd-volley-bridge-militia at z-volley-line`; `setBehavior line-hold` on `acton-1`, `acton-2`, `g-acton` and `g-concord` (Buttrick's word: the militia fire at will from here) |
| `tr-guard-broken` | timer `t-break` elapsed | `checkpoint cp-bridge`; `casualty g-bridge-guard dead` (count 2); `casualty g-bridge-guard wounded` (count 3); `casualty wounded-regular wounded`; `setBehavior g-bridge-guard retreat:p-british-retreat` (likewise `g-plank-party`, `laurie`); `setObjective o-bridge active`; `setObjective o-blanchard active`; `setObjective o-davis active`; `showMarker m-bridge-east`; `showMarker m-blanchard`; `showMarker m-davis-body`; `playDialogue d-after`; `setEnvironment hour 10.0, 40 s`; `setAlertness 1` |
| `tr-blanchard` | `interact` target `m-blanchard` | `setFlag blanchard-helped true`; `setBehavior blanchard follow:player`; `hideMarker m-blanchard`; `playDialogue d-blanchard` |
| `tr-davis` | `interact` target `m-davis-body` | `setFlag davis-lifted true`; `setBehavior acton-1 follow:player`; `hideMarker m-davis-body`; `playDialogue d-davis` |
| `tr-wounded` | objective `o-bridge` complete | `showMarker m-wounded`; `playDialogue d-wounded` |
| `tr-n3` | dialogue `d-wounded` done | `startChoice n-wounded` |
| `tr-aftermath` | flag `n3-done` true | `startTimer t-aftermath 40` |
| `tr-standoff` | timer `t-aftermath` elapsed | `checkpoint cp-standoff`; `setEnvironment hour 12.3, 30 s`; `cutscene c-standoff`; then, in the same list, `enterStage st-meriam`; `switchRole seg-private-23rd`; `checkpoint cp-meriam`; `spawnGroup g-light-column`; `spawnGroup g-light-flank`; `spawnGroup g-militia-meriam`; `spawnGroup g-militia-brooks`; `setObjective o-brook active`; `setObjective o-neck active`; `setObjective o-rounds active`; `setObjective o-mate active`; `setBehavior g-light-column column-march:p-battle-road`; `setBehavior g-militia-meriam ambush-from-cover:z-meriam-barns`; `setBehavior g-militia-brooks ambush-from-cover:z-brooks-hill`; `playSound snd-brook at m-meriam-corner`; `playDialogue d-meriam`; `startTimer t-meriam-fire 25` |
| `tr-meriam-fire` | timer `t-meriam-fire` elapsed | `playSound snd-volley-meriam-militia at z-meriam-barns`; `casualty g-light-column dead` (count 2); `casualty pte-roberts wounded`; `casualty lister wounded`; `setAlertness 3` |
| `tr-rounds` | objective `o-brook` complete | `checkpoint cp-brook`; `playDialogue d-rounds` |
| `tr-n4` | dialogue `d-rounds` done | `startChoice n-rounds` |
| `tr-brooks` | flag `n4-done` true | `setEnvironment hour 13.2, 30 s`; `playDialogue d-brooks`; `setBehavior g-light-flank open-order-advance:m-brooks-hill`; `setBehavior g-militia-meriam skirmish:z-brooks-hill`; `setBehavior smith ride:p-battle-road`; `startTimer t-recall 25` |
| `tr-recall` | timer `t-recall` elapsed | `setBehavior g-light-flank retreat:p-battle-road`; `setBehavior g-militia-brooks skirmish:z-run-trigger` |
| `tr-road` | `inZone` `z-road-1` | `setEnvironment hour 14.4, 45 s`; `playDialogue d-road` |
| `tr-empty` | all of: `ammoAtMost` 0, objective `o-neck` active | `playDialogue d-empty` (once; the box is empty, not a fail, S-27) |
| `tr-run` | `inZone` `z-run-trigger` | `playDialogue d-run` |
| `tr-n5` | dialogue `d-run` done | `startChoice n-run` |
| `tr-percy` | all of: flag `n5-done` true, `inZone` `z-percy` | `showCard` (Percy card, 5 s, section 1.1); `despawnGroup g-militia-meriam`; `despawnGroup g-militia-brooks`; `spawnGroup g-percy`; `spawnGroup g-percy-guns`; `setEnvironment hour 15.0, 10 s`; `cutscene c-percy` (the guns and the huzza are its `cues`); then `checkpoint cp-percy`; `setEnvironment hour 15.7, 20 s`; `setBehavior g-light-flank column-march:p-battle-road`; `setBehavior g-percy column-march:p-battle-road` |
| `tr-menotomy` | `inZone` `z-menotomy-trigger` | `showCard` (Menotomy card, 4 s); `setEnvironment hour 17.0, 20 s`; `cutscene c-menotomy`; then `checkpoint cp-last`; `playDialogue d-last`; `setEnvironment hour 18.4, 40 s`; `startTimer t-dusk 110`; `showMarker m-neck` |
| `tr-neck` | objective `o-neck` complete | `cancelTimer t-dusk`; `showCard` (Neck card, 4 s); `setEnvironment hour 18.9, 10 s`; `cutscene c-neck`; then `setFlag neck-done` |
| `tr-neck-mate` | all of: flag `neck-done`, not actor `pte-roberts` dead | `playDialogue d-neck-mate` |
| `tr-end-shaken` | all of: flag `neck-done`, (actor `pte-roberts` dead, or dialogue `d-neck-mate` done), flag `broke-cover` true | `endMission o-pass-shaken` |
| `tr-end-full` | all of: flag `neck-done`, (actor `pte-roberts` dead, or dialogue `d-neck-mate` done), not flag `broke-cover` true | `endMission o-pass-full` |

Notes.

- `tr-start` uses `objective o-join active` as the "just began" condition (ADR 0012 S-26).
- `o-hold` completes through its own `completeWhen` (flag `fire-free`), as do the other objectives in section 3.2.
- `showCard` holds like a stage card (S-32): the clock stops and the rest of the action list waits, so in `tr-percy`, `tr-menotomy` and `tr-neck` the card shows first and the cutscene starts after it.
- `tr-end-shaken` and `tr-end-full` fire during the segment: `endMission` ends the mission whatever role is active, and the Acton man's `MAIN_ROLE` is not restored (S-28).
- Cartridges are read only through `ammoAtMost` (`o-rounds`, `tr-empty`); no trigger sets or reads a rounds flag (S-27).
- `fc-left`: `t-dusk` starts at the end of `tr-menotomy`, is 110 s against about 40 s of walking, and is cancelled at `tr-neck`.
- `casualty` actions on a group use `count`; the group's survivors are the ones the engine did not select, and never include the actors `acton-1`, `acton-2`, `pte-roberts`, `pte-jones`, which are actors, not group members.
- The stage handoff, the segment switch and the Stage 2 set-up are one action list (`tr-standoff`), so no player control exists between the two maps, and `enterStage` holds the list until the map is loaded (S-28).

---

## 14. Sources used for this script

Pages I **re-opened or searched on 2026-12-03** for wording (W list). Everything else is cited by section from the research docs, whose source lists give the URLs and how each was read.

| # | Source | URL | What it gave | How read |
|---|---|---|---|---|
| W1 | NPS Minute Man, North Bridge FAQ | https://www.nps.gov/mima/north-bridge-questions.htm | About 96 British under Laurie, about 400 militia, three shots, "Fire, for god's sake fire!", Davis, Hosmer, Blanchard, Ami White "believed", the planks, Punkatasset Hill and the Muster Field, "field music" | Fetched |
| W2 | ABT, Three Men of Acton | https://www.battlefields.org/learn/articles/three-men-acton | 37 Acton men, left about half an hour after 5:30, Blanchard grazed and "The White Cockade", Davis's "I haven't a man who is afraid to go", Hosmer 20 or 21, Hannah Davis and four children | Fetched |
| W3 | ABT, North Bridge | https://www.battlefields.org/learn/articles/north-bridge-first-forcible-resistance-british-advance | Barrett's order, "ranks of two", the British tore up a few planks, about 100 over the bridge, Davis and one man in the first volley, Smith's reinforcements "far too late" | Fetched |
| W4 | NPS Minute Man, Meriam's Corner | https://www.nps.gov/mima/learn/historyculture/meriam-s-corner.htm | Foster's flank guard and volley, Brooks's account, the Meriam houses and barns, Lister's elbow, two dead at the brook | Fetched |
| W5 | NPS (Hollister), The Embattled British Column | https://www.nps.gov/articles/000/the-embattled-british-column-survival-against-the-odds-on-the-battle-road.htm | The 23rd as rear guard, "our ammunition began to fail", "began to run rather than retreat in order", the officers' bayonets, Percy near Lexington, Menotomy "put to death all those found in them", the left road, Charlestown at about seven, 273 of 1,700 | Fetched |
| W6 | ABT, Battle Road: The Harried British Retreat to Boston | https://www.battlefields.org/learn/articles/battle-road-harried-british-retreat-boston | Lister's "begun a brisk fire", Barker's "totally surrounded", Brooks Hill and Smith's failed counter-attack, Baldwin's "scatter" | Fetched |
| W7 | NPS Minute Man, April 19, 1775 | https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm | 9:00 smoke and the council, Barrett's order, 9:30 fight, noon decision, 12:30 Meriam's Corner, 3:00 Percy and "the first artillery fire of the war" | Fetched |
| W8 | ABT primary source, Rev. William Emerson, 19 April 1775 | https://www.battlefields.org/learn/primary-sources/concord-north-bridge | "three several and separate discharges ... before it was returned"; "two were killed on each side" | Fetched |
| W9 | American Heritage, The Drama at Old North Bridge | https://americanheritage.com/drama-old-north-bridge | Capt. Brown's shout, the officer's "Will you let them burn the town down?", Laurie's "A general popping from them ensued", Ammi White | Fetched (summary) |
| W10 | Boston 1775 (J. L. Bell), "Very barbarously broke his scull and let out his brains" | https://boston1775.blogspot.com/2013/05/very-barbarously-broke-his-scull-and.html | Context on Emerson's wording, Gage's account and the denials; the page body was too long for my fetch to read in full | Search summary only |
| W11 | Richard Wheeler, "Voices of Lexington and Concord," *American Heritage* (April 1971), page 4 | https://www.americanheritage.com/voices-lexington-and-concord?page=4 | Re-opened 2026-12-03 (R-16): "Lieutenant Barker says: Thus ended this expedition, which from beginning to end was as ill planned and ill executed as it was possible to be." Barker's diary itself not opened (the archive.org copy is lending-only) | Fetched |
| W12 | Letters of Hugh, Earl Percy, from Boston and New York, 1774-1776, ed. Charles K. Bolton (1902), letter XVIII, Percy to General Harvey, 20 April 1775, p. 52 | https://archive.org/details/cu31924032740585 | Full text read (R-16). The letter, in the editor's abbreviated spelling: "we retired for 15 m under an incessant fire, wh like a moving circle surrounded & fol'' us wherever we went, till we arrived at Charlestown at 8 in the ev'g". The caption modernises the abbreviations and quotes only the words from "like" on | Read directly (OCR) |
| W13 | NPS (Hollister), The Embattled British Column (W5) re-opened for Soutar | https://www.nps.gov/articles/000/the-embattled-british-column-survival-against-the-odds-on-the-battle-road.htm | R-16: "Marine Captain William Soutar wrote 'Sometimes we took possession of one hill, sometimes of another...'" (the page's own ellipsis); the page credits Vincent Kehoe, *We Were There! April 19, 1775* (1974), which I did not open | Fetched |

- Sun heights in section 1 are my own rough run (a standard solar-position formula for 42.47 N, 19 April, local mean time), plus or minus 3 degrees, **G**. The sunrise, sunset and twilight times are LC's.
- Everything else comes from the research docs listed in the header (LC, MG, PP, UC, WT, OUT), ADR 0003, 0007, 0010, 0011, 0012 (S-1 to S-35), BRIEF 5a and 5b, and `src/missions/schema.ts`, `grading.ts`, `captions.ts`, `registries.ts` and `runtime-api.ts` for the engine rules. No Wikipedia source is used.

**Items still to verify before data lock (G or S):** the wording of the Davis, Buttrick, Brown and "burn the town" lines (S) against the originals; every crop-relative offset in 1.2 and 1.3; the 223 m causeway length (march pace is the engine's, S-29); the outfit notes for the 23rd's flank companies and the gunner; the pack sizes in 11; the unseen militiaman's road; Hosmer's age.

---

## 15. Architect rulings (ADR 0012, S-27 to S-36)

The open questions of the first pass were answered in `docs/decisions/0012-slice-script-rulings.md`. The body of this script follows them.

1. **S-27, ammunition count:** the condition `{ kind: 'ammoAtMost', rounds }` replaces the engine-owned flags. `RoleDef.rounds`: 17 for the Acton man, 36 on the 23rd Foot segment. "Keep ten rounds" is `not ammoAtMost 9`; an empty box is `ammoAtMost 0` (`tr-empty`). An empty box is not a fail.
2. **S-28, segment and stage:** `endMission` ends the mission whatever role is active, and `enterStage` plus `switchRole` in one list shows only the segment card. E-06 tests both.
3. **S-29, pace and fatigue:** engine-owned (E-11). Mission data carries no pace or fatigue numbers and does not script them by hour.
4. **S-30, M3 crop box:** 42.4659 to 42.4731 N, -71.3581 to -71.3459 W. The M3 coordinates in this script were already built on it (section 1.2), so none moved. `maps-and-geography.md` 3.4 and `lexington-concord.md` G2 are corrected.
5. **S-31, Brooks Hill:** the box is kept and the hill is folded to about 200 m east of Meriam's Corner, leaving about 390 m of road. History Notes flags the fold (limit 13). `maps-and-geography.md` 3.5 is updated.
6. **S-32, cards inside a segment:** `showCard` opens Percy's halt, Menotomy and the Neck (section 1.1); the beat table counts them (section 2).
7. **S-33, art and registry asks:** `redcoat-line-infantry` and `redcoat-gunner` go to ART-07 with the 23rd light-company variant; the floured-hair head is a pool variant, cut first if late; the body-carry pair joins the assisted-walk ask (E-08, ART-04b) and `o-davis` is cut if it is late; Percy's guns go in the common pack. Registry ids are matched in MD-SLICE (S-25).
8. **S-34, N3 strike option:** dropped. The player is never offered violence against a wounded, captive or helpless person. The hatchet incident is a sourced and contested History Notes item. N3 keeps water, musket and carry (no option is historical; the validator warning is accepted). Seven outcomes.
9. **S-35, unique heads:** Davis and Buttrick stay unique heads. Pack figures are in 11.1, with a note on the 1.65 and 3.53 MB quoted in the ADR.
10. **S-36, N4 `stay`:** the `share` option became staying with the wounded Roberts (`stay`, caption `d-rounds-stay`, flag `stayed-with-mate`). No rounds change hands, so `o-rounds` reads an honest cartridge count.

Accepted without a question: the invented private Hughes, the added N5 node, the length of about 13.5 min (now 13 min 46 s by the beat table; the outline keeps 14) and the trim order in 12.1.


---

## 16. Data notes (MD-SLICE-12, `src/missions/data/m12-bridge-and-road.ts`)

`export const M12` (id `a4-north-bridge`, order 12) is built to schema v3 as is; no schema field was added. Validator against `SLICE_REGISTRIES`: 0 errors, 1 accepted warning (note 6). Counts: 2 stages (M3, then M4 as `st-meriam`), 1 role segment (`seg-private-23rd`), 5 choice nodes (4, 4, 3, 4, 4 options, each with a hesitate), 7 outcomes (2 pass, 2 fail, 3 what-if), 6 primary and 5 optional objectives, 2 fail conditions, 9 checkpoints, 8 cutscenes, 48 dialogues with 122 distinct captions, 19 actors, 10 groups, 36 triggers. Tests: `tests/unit/mission-data-m12.test.ts`. Each item below is a place where the script and the schema differ, with the choice made.

1. **File and ids.** The file is `m12-bridge-and-road.ts`; the mission id stays `a4-north-bridge`. Both maps use the location set pack `set-05-lexington`; the crops are `set-05-lexington-m3` and `-m4` (S-50). The mission's own unique pack (section 11.1) loads with it and is not named.
2. **A cutscene's dialogue is not something the script can wait on.** The runtime sets `dialogueDone` only for dialogues it plays itself, and conditions are not evaluated while a cutscene runs. The script's triggers that fired on `d-standoff`, `d-percy`, `d-menotomy` and `d-neck` done are folded into the list that plays the cutscene: the actions after `cutscene` run when it ends (the pattern M10 uses). So `tr-stage2` joins `tr-standoff`, `tr-halt` joins `tr-percy` and `tr-last` joins `tr-menotomy`: 39 script triggers become 36. Section 13 is rewritten to match.
3. **Cutscene sounds are `cues` (S-52, non-positional), timed from the caption they go with.** `c-intro`: the bell (`snd-bell-concord`) at 6 s, inside the ridge shot that starts at 4 s. `c-standoff`: the noon bell as caption 4 begins (about 18.2 s). `c-percy`: the two guns (`snd-guns-percy`) as caption 3 begins (about 8.3 s) and the flank companies' huzza (`snd-huzza-flank`) as caption 4 begins (about 12.6 s); `tr-percy` no longer plays them, since a trigger sound would fire before the cutscene. `c-menotomy`: one distant shot (`snd-shot-distant`, a new registry id shared with M11) as caption 2 begins (about 4.4 s). `c-neck` and the three what-if cutscenes have none (the script lists no sound for them). Cue times come from `captionDurationMs` in the file, so they follow a caption edit. The guns lose the script's `at z-percy` because a cue has no position.
4. **Start behaviours.** The cast table gives `column-march:p-column` from the start, but the trigger notes say Stage 1 groups and actors spawn `idle` and `tr-march` sets the march. The data follows the trigger notes: `davis`, `buttrick`, `hosmer`, `blanchard`, `brown`, `acton-1`, `acton-2`, `g-acton` and `g-concord` spawn `idle`. Likewise `smith` and `g-light-flank` spawn `idle` until `tr-brooks`, because the spawn rows put Smith at (80, 20) and the flank guard on Meriam Hill before they move.
5. **Wardrobes are character ids** (as in M11): the Acton men, Hosmer, Blanchard, Davis and `voice-road` are `militia-man`; Buttrick, Barrett, Brown, `concord-officer`, `g-concord` and both militia groups in Stage 2 are `civilian-farmer`. Officers are `redcoat-officer` (Smith, Percy and Barrett with a `mount`, S-19). Percy's battalion men are `redcoat-line-infantry` and the gun crews `redcoat-gunner` (S-33).
6. **N3 has no historical option, and the validator warns.** The sources do not say what anyone did for the wounded man, so none of water, musket and carry is `historical: true` (S-34). The one warning (`choices[2]: no option is marked historical`) is the accepted list in the test. N3 keeps three options (the minimum), mixed tones (water is `heroic`).
7. **Costs the schema cannot express.** N1 `wait` ("ten files behind Davis"), N3 `carry` (20 s), N5 `help` (20 s) and N5 `run` (exposed for 8 s) have no data action, so they are carried as flags only (`rear-half`, `wounded-aided`, `helped-mate`, `ran`); the grade weight is the cost the data records. Exposure on the `flank` route and on the `wall` rest are E-11 values (S-18).
8. **The ending waits for the mate's line.** The script played `d-neck-mate` inside `c-neck`, but a cutscene has one `dialogue` id. `tr-neck` sets `neck-done` after the cutscene. `tr-neck-mate` plays the line when Roberts is alive. The two ending triggers wait for `neck-done` and for either Roberts's death or `d-neck-mate` done, so the line is heard before the mission ends. (An alternative is a second cutscene that carries both dialogues.)
9. **Markers.** One marker was added: `m-flank` (30, 28), shown by N1 `flank` ("the route is `p-flank`, marker shown" had no id). `m-guard` has the compass off (it is a sound position). Marker labels are short place names.
10. **Objectives.** `o-hold` has no `failWhen` (a shot before the order ends the mission as a what-if through `tr-early-fire` and N2 `fire`). `o-neck` has no `failWhen` either; `fc-left` is the fail condition. `o-hold` is activated at `tr-march` with `o-march` and `o-column`.
11. **`asLoss` is not used.** No death in M12 is caused by the player's own choice: Davis, Hosmer and the guard's dead are history (S-16), and Roberts is only wounded by script. A file-mate lost in play counts through `countsAsLoss` on the four actors.
12. **Two Black militiamen (section 9, R-E) are not in the data.** A group has one character id and no per-member look, so "two unnamed Black militiamen in the Concord and Lincoln ranks" cannot be written. It is an art-pool request (ART-07: pool heads and skin tones for `g-concord`), not data; see the report.
13. **Attested wording (revised in R-16).** Eleven lines carry `attested`: De Berniere (two, NPS Hollister), Mackenzie (the houses forced open, via the NPS Hollister page; the plundering and "King Hancock forever", from the Mackenzie book), Lister and Barker's "totally surrounded" (ABT retreat page), Laurie's "popping" (American Heritage), and three added by R-16 after opening a source for each: Soutar (NPS Hollister, W13), Barker's closing line (Wheeler, W11) and the "moving circle" line (Percy, W12). **The "moving circle" line was wrongly credited to Gage.** The research doc and a *Forgotten Battle of Menotomy* page in `American Heritage` credit Gage's report to London, but neither of Gage's accounts that I opened has the phrase (his 22 April letter to Dartmouth on the Digital History and Teaching American History pages, and the printed account on the ABT primary-source page, which has only "continued without Intermission"). The words are in Percy's letter to Harvey of 20 April 1775 (W12), and Fischer's *Paul Revere's Ride* quotes them as Percy's. The caption now names Percy and quotes only his own words. "A moving circle of fire" is not Percy's exact phrase either, so it is not used. Soutar's quotation ends in the NPS page's own ellipsis, kept in the caption.
14. **History Notes.** The card is the script's: `whatHappened` 109 words, five `dramatized` lines 87 words, 196 in all (test: at most 200); fourteen sources (Wheeler and the Percy letter added in R-16), all https, none Wikipedia. The 24-row "honest limits" table (section 10.2) has no field in `HistoryNotesDef` and stays for the Learn more panel.
15. **N4 `stay` (S-36).** Label `Stay with wounded Roberts and cover him`, flag `stayed-with-mate`, Roberts follows the player; no rounds change hands, so `o-rounds` and `tr-empty` read an honest count.
16. **Intro.** The title card is the engine's, so shot 1 is a 4 s shot of the ridge with the card over it. The intro is 36 s (4, 10, 10, 12); its captions run 28 s from the cutscene start.
17. **Spelling.** Player-visible text is American; ids keep the script's.
18. **The militia fire at Buttrick's word, not at the volley (MD-SLICE-12c, E-11b finding 1).** Table 8.2 and the script put `line-hold` at `tr-order`, but the data had both group calls in `tr-volley`, next to `setAlertness 3`, so the militia answered at once. Alertness 3 stays at `tr-volley` because the guard's volley needs it to be live (ADR 0020 decision 7). The engine fires at will in `line-hold` and also in `column-march`, so moving the group calls alone would leave the marching column shooting from `tr-volley` (the column path ends at (100, 55), 50 m from the guard, inside the militia's 55 m opening range). `tr-volley` therefore halts the column with `idle` for `buttrick`, `brown`, `acton-1`, `acton-2`, `blanchard`, `g-acton` and `g-concord` (`idle` never fires), and `tr-order` gives `line-hold` to the two armed file-mates and both groups. Buttrick and Brown are `civilian-farmer` and unarmed in the engine, so they only halt. `blanchard` is now `essential` so live fire cannot finish the man `o-blanchard` asks the player to help.
19. **Measured effect (scratch run of this data in the NPC world, not a repo test).** With the militia 75 to 90 m from the guard, none of the 12 guards was hit in 24 s of play, with `line-hold` at either trigger and also with `npc.fireAt` raised to 80 m on the militia (6 runs each): the guard's loss is the scripted 2 dead and 3 wounded at `tr-guard-broken`. The guard's volley killed about 0.3 to 0.5 of the 26 militia and downed about 1 beyond the scripted casualties. The record is 2 Americans killed and about 4 wounded of about 400 (section 7.5) and 2 or 3 British killed and 9 to 12 wounded of about 96, so no change is needed: no `fireAt`, no `breakAt`. If the level places the militia line nearer than 55 m, return fire becomes real, and the guard breaks at 20 percent of its losses on its own account before `t-break` at 30 s.
20. **Stage 2 ambushes spring on contact (E-11b finding 5): left as data, no change.** The engine springs `ambush-from-cover` when an enemy comes inside the zone or inside the unit's fire range, or when mission alertness reaches 3. `tr-meriam-fire` (25 s after the stage loads) sets alertness 3, so both militia groups open fire then at the latest, and a player or a British NPC who walks up to the barns or to Brooks Hill earlier simply starts the fire earlier. The history supports that: the NPS, as quoted in WT 4.3, describes men firing "from concealment behind stone walls, hedges, houses and woods" at whatever came within range, with no signal (WT 4.3, LC 18). The scripted casualties at `tr-meriam-fire` (2 dead of the column, Roberts and Lister wounded) are the story beats and stay on their timer. A player who triggers the ambush early meets live fire before the scripted casualties: that is the cost of leaving the column.
21. **Officers carry no firearm in the engine (E-11b finding 4).** The engine arms an actor from the character (`militia-man` and the light, grenadier and line infantry characters are armed; `redcoat-officer`, `civilian-farmer`, drummers and gunners are not) unless `npc.troop` says otherwise. Sources give light-company officers a fusil (WT section on arms, 44; UC 3.3), and Clinton, quoted there, criticised officers who fired it. No source has Laurie, Lister, `officer-light`, Smith or Percy firing a weapon at the bridge or on the road: Lister was wounded in the elbow at Meriam's Corner (NPS 16) and nothing more is said. So no M12 officer gets `npc.troop`. The fusil stays a look prop. If a later source shows a named officer firing, arm that one actor only.

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N3 `carry` (calling a comrade to carry the wounded man toward the village) is now marked `historical` as the likeliest reading, the validator warning is gone, a History Notes limit says so, and `ABT_RETREAT` was added to the sources (two attested lines named it). The game does not say the act happened.
