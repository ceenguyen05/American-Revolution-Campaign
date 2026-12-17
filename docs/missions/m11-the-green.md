# M11. The Green (`a4-lexington-green`): mission script

> **Status:** FIRST COMPLETE PASS (task MS-11, historian-mission-designer B, 2026-12-03). Slice mission 2 of 3 (M10 Midnight Ride, **M11 The Green**, M12 The Bridge and the Road Back), per ADR 0011. Written against schema v3 (`src/missions/schema.ts`), the 21 names in `BEHAVIORS_V1` and the validator rules in `src/missions/validate.ts`. The typed file is `src/missions/data/m11-the-green.ts` (section 18 lists where it differs from this script); every table below maps one to one onto `MissionDef` fields.
> **Scope:** one stage, one map (M2 crop, set #5), no role segments. Player: a Lexington militiaman in Parker's company, 19 April 1775, about 4:30 to 5:20 am.
> **Journal:** `docs/workers/historian-mission-designer-B.md`.

## How to read this doc

- **Source tags.** `LC` = `docs/research/battles/lexington-concord.md`, `MG` = `maps-and-geography.md`, `WT` = `weapons-and-tactics.md`, `PP` = `people.md`, `UC` = `uniforms-and-clothing.md`, `MR` = `battles/midnight-ride.md`, `OUT` = `docs/missions/campaign-outline.md`. A number or heading after the code is the section (`LC G4` = Game use notes G4; `UC 3.3` = section 3.3). `W1` to `W5` are sources I opened or searched for this script (list in "Sources", last section).
- **Status tags on lines and facts.** **A** attested wording (written by the speaker or a first-hand witness in 1775 or soon after). **P** paraphrase of an attested sense (the words are ours). **F** fiction written for the game. **N** narrator, facts cited. **SFX** a caption that describes a sound. **G** my guess or a blockout value that no source backs. **V / S** as in `LC` (V = seen in a source text; S = standard wording, check before use).
- **Choice tags.** The brief's four tags map onto the schema like this: *historical* = `historical: true`, tone `heroic` or `neutral`; *neutral* = tone `neutral`; *bad* = tone `dark` and play goes on; *what-if* = tone `dark` plus an `endMission` to a `whatif` outcome.
- **Coordinates.** Map-local metres, origin at the crop centre, +x east, -z north, heading 0 = north, clockwise (ADR 0003 item 7). Every coordinate below is **G** (blockout) until the lidar crop and the Doolittle and Lexington Historical Society layout are in; scripts depend only on the relationships between the Green, the tavern, the line, the wall and the road east (ADR 0012 S-21).
- **Caption tones.** `Tone` values are the 11 morph-contract face presets (ADR 0012 S-2); whispered or shouted lines carry the separate `delivery` tag, shown in its own column.
- **Prose rules.** Captions and cards avoid em dashes, filler and any mention of tools. Quotes are never put in a real person's mouth as fact unless tagged A.

## Summary

- **Premise.** You are a Lexington militiaman who answers Captain Parker's drum a little after half past four. The column is "half a mile" away. You stand in line on the Green with neighbours you know, watch light infantry come up the road in the half light, hear Parker order the company to disperse and not to fire, and then hear one shot from somewhere you cannot see. Volleys follow, then a bayonet rush, then Smith's drum and a ragged cheer. You walk out of it, or you carry someone out, and you stand in the roll call.
- **Three choice nodes** (A1 the drum, A2 disperse, A3 after the volley), 4 + 4 + 4 options and a hesitate on each. Five endings reachable by play (three passes, two fails) and three what-ifs.
- **Who fired first stays unresolved.** The shot is out of sight and out of line with any person on screen, with a non-directional sound. The one branch where the player fires is labelled a what-if and the card says history cannot tell us who fired.
- **Length.** Floor 8.9 min, typical 9.5 to 10.5 min with optional objectives (time budget below; ADR 0011 R-B asks for 8 min or more, target 9 to 10).
- **Not in the mission:** a kill score, a Black militiaman as the player role (Prince Estabrook, enslaved, appears as an NPC card only, ADR 0011 R-E), any invented dialogue for Estabrook, a shooter.

## Changes from the outline sheet (OUT, M11)

The outline sheet was a proposal; these differences are deliberate and approved (ADR 0012 S-23).

1. **A1 option 4 "Ride to warn Concord" is replaced** by "Run to the back lots and shout the sleepers out". Concord was already roused at about 1:30 to 2:00 am (LC Timeline), so the ride warns no one, and the schema has no action that moves the player, so a ride would have to be a cutscene with no play.
2. **Peter Salem is not placed in the line.** PP Part 5 has him in a Framingham company; Coburn's Meriam's Corner list (LC Forces) shows Framingham companies coming in at Concord's side of the road later in the day. He stays a candidate for M12.
3. **Buckman Tavern has no interior.** The start is the forecourt (brazier, bench, horse trough) with lit windows, which saves one interior kit.
4. **Optional "reach the tavern with the company roll"** becomes "take the roll from the bench before you go, and hand it to Sergeant Munroe at the rally". That makes it a real trade against the 150 s muster limit.
5. **Casualties are scaled.** The Green shows about a quarter of the company; the narrator names all eight dead. Two fall in front of you.
6. **Outcomes:** the outline's three (pass, fail, what-if) become eight (below), so the branch tracker has something to find.

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `schemaVersion` | 3 |
| `id` | `a4-lexington-green` |
| `act`, `order` | 4, 11 |
| `title` | The Green |
| Title card (runtime builds it from `date` and `place`) | THE GREEN / 19 April 1775, about half past four in the morning / Lexington, Massachusetts Bay |
| `date` | `{ start: '1775-04-19', label: 'April 19, 1775' }` (the card adds the hour) |
| `place` | `{ name: 'Lexington Green', region: 'Massachusetts Bay', lat: 42.4495, lon: -71.2310 }` (coordinates from MG 3.3, tagged S there) |
| `role` | `{ title: 'A Lexington militiaman (composite)', sex: 'male', side: 'patriot', outfit: 'militia-minuteman', loadout: ['militia-musket', 'cartridge-box', 'powder-horn'] }`, no `historicalFigure`, no `mount` |
| Sex | **Male, fixed.** OUT lists M11 as "composite, male". Militia service was by law for men aged 16 to 60 (LC Forces, American, NPS [28]); women of Lexington are not on the Green in any source I opened, so no sex choice is offered. |
| `targetMinutes` | `[9, 10]` |
| `map` | `pack: 'set-05-lexington'`, `terrain: 'set-05-lexington-m2'`, `sizeMeters: [1030, 890]` (0.92 km2, M2 crop 42.4455 to 42.4535 N, -71.2380 to -71.2255 W, MG 3.0 and 3.3), `spawn: { position: (144, 0, -62), headingDeg: 250 }` |
| `stages`, `segments` | none (single stage, ADR 0011 note in the brief) |
| `environment` | `{ startHour: 4.5, weather: 'clear', season: 'spring' }`, no `timeScale` (time moves by `setEnvironment` actions, see "Light and clock") |
| `intro` | `{ cutscene: 'c-intro', seconds: 38 }` |
| Location set | #5 Lexington-Concord road, crop M2 (shared with M10 and with Act IV "Percy's halt" if it is ever built) |
| Sensitivity tier | C (OUT), plus a respectful-depiction check on Prince Estabrook (PP Part 2: enslaved at the time, NPC card only, no invented speech) |

### Weather, light and fog (research basis)

- **Clear, cool, ground damp.** The Blue Hill reconstruction gives a cool, clear dawn with no rain on the 19th (LC Weather, source 33); the weather for the day is disputed, so this is a game default (LC "Game default"). **Fog is not documented at Lexington** and is not used as weather; the schema's `fog` value would also multiply misfire rates (WT 6.1 row 17). If art wants a low ground haze for the gloom the ABT article's title evokes ("Pre-Dawn Gloom", LC source 9), keep it cosmetic (G) and let powder smoke hold in it (WT 5.2, "Fog" row).
- **Sky.** Computed (LC Weather): civil twilight begins 04:42, sunrise 05:08; the moon is still up at about 25 to 28 degrees in the south-southwest, about 86 percent lit. At 04:30 the sky is nautical-twilight blue-black with the moon over the south side of the Green; at contact (about 04:58) it is civil twilight, shapes readable, colours grey; the sun clears the horizon during the aftermath, matching Coburn (the sun rose as the column re-formed and gave its huzza, LC Attested words / Weather).
- **Trees and ground.** Bare to budding trees, pale new grass, post-and-rail fences and low stone walls, mud on the road (MG 7.1 rule 5, 7.3 "Spring sets"). Doolittle's plates show leafed trees; the Blue Hill reading of that is an inference (LC Weather). Offer it as a Settings or History Notes remark, not a default.
- **Weapons state.** Dry. Militia misfire 8 percent, trained British 5 percent, Standard difficulty (WT 6.1 rows 11 and 12). The player starts loaded and primed.

### Light and clock

`startHour` 4.5 (04:30). Time advances only through `setEnvironment { hour, transitionSeconds }` at fixed beats, so the lighting at each beat is the same every run:

| Beat | Hour set | Over | Wall-clock time shown by the beat (G) |
|---|---|---|---|
| Play starts | 4.50 | n/a | 04:30 |
| A1 resolved (`tr-a1-after`) | 4.75 | 90 s | 04:45, civil twilight starts |
| Column in sight (`tr-sight`) | 4.92 | 45 s | 04:55 |
| After the shot (`tr-after`) | 5.02 | 40 s | 05:01 |
| Order restored (`tr-ceasefire`) | 5.10 | 60 s | 05:06 |
| Rally (`tr-march`) | 5.20 | 60 s | 05:12, sun just up (sunrise 05:08 by LC computed) |

About 40 minutes of dawn are played in about 8 to 10 minutes. The real gap between Bowman's warning (about 04:30) and the shooting (about 05:00) is as given by NPS [W1]; the compression is flagged in the History Notes.

## 2. The map (M2 crop, positions are G)

The crop is 1.03 km by 0.89 km. The action sits inside about 180 m of the Green; the rest is farmland, back lots and the two road arms, so the player has real room to run (A1 `rouse`) and the road east gives the column a visible approach. The Green's centroid is placed at about (+45, +10) from the crop-centre-local coordinate of MG 3.3 (Waymarking 42.4495 N, -71.2310 W); that is about 575 m from the crop's west edge and 445 m from its south edge (ADR 0012 S-21; MG 3.3 corrected).

### Landmarks (all layout G until checked against Doolittle plate IV and the Lexington Historical Society survey, MG 3.3)

| Landmark | Position (x, z) | Note |
|---|---|---|
| Buckman Tavern | (150, -72) | Across Bedford Street from the Green, about 60 m (MG 3.3: "about 0.04 miles"); about 40 men waited here the night before (W1). Exterior and forecourt only. |
| 1775 meetinghouse | (30, 45) | South side of the Green; Pitcairn's letter says shots also came from "a meeting house on the left" (LC Attested words, LC Uncertain 1). Not standing today. Belfry on the south side (MG 3.3). |
| Parker's line | centre (42, -2), box 3 x 30 m, heading 350 | Loose two ranks, about 20 m wide (G). Facing east-southeast, toward the road the column uses. The 1775 formation is not documented (the Doolittle plate shows a loose scatter, LC Period maps). |
| British deployment | marker (100, 12), facing west-northwest | About 58 m from the line (about 63 yd), inside the 80 to 100 yd range where the drill halts to fire (WT 4.0). Distance itself is G. |
| North wall | circle (60, -48), r 16 | Stone walls where the light infantry pursued the militia (Pitcairn, LC G3 landmarks). |
| West wall | circle (-22, 28), r 14 | Cover toward the back lots. G. |
| Back-lot houses | circle (30, -105), r 14 | For A1 `rouse`. G. |
| Player's house | circle (-190, 66), r 12 | For the `slip-home` what-if cutscene only. G. |
| Bay Road, east arm | path from (300, 40) to (102, 12) | The column's approach, "almost on the run" (Coburn, LC G3). |
| Bay Road, west arm | path from (102, 12) to (-515, 90) | Toward Concord; the column leaves this way. |

The Hancock-Clarke House (about 0.4 km north-east, MG 3.3), the Old Burying Ground and Munroe Tavern are outside play or beyond the crop's useful area; they can appear as distant rooflines.

### Zones (`map.zones`)

| id | Shape | Numbers | Use |
|---|---|---|---|
| `z-green` | polygon | (5, -55), (130, -12), (70, 68), (-25, 35) | The common, about 11,000 m2 (2.7 acres, inside MG 3.3's 2 to 3 acre range). |
| `z-tavern-yard` | circle | centre (145, 0, -62), r 12 | Start area; militia milling; rally ground. |
| `z-rally` | circle | centre (128, 0, -46), r 14 | The company's rally after the shooting. |
| `z-aid` | circle | centre (100, 0, -32), r 10 | Edge of the Green on the tavern side; where a carried man is set down. |
| `z-parker-line` | box | centre (42, 0, -2), size (3, 3, 30), heading 350 | The line. |
| `z-contact` | circle | centre (122, 0, 14), r 22 | The British arrive here. |
| `z-sight` | circle | centre (235, 0, 38), r 30 | First clear sight of the column. |
| `z-wall-north` | circle | centre (60, 0, -48), r 16 | Cover and a safe exit. |
| `z-wall-west` | circle | centre (-22, 0, 28), r 14 | Cover and a safe exit. |
| `z-sleepers` | circle | centre (30, 0, -105), r 14 | A1 `rouse` target. |
| `z-home` | circle | centre (-190, 0, 66), r 12 | `slip-home` cutscene only. |

### Markers (`map.markers`)

| id | Label | At | Compass |
|---|---|---|---|
| `m-tavern` | Buckman's Tavern | `z-tavern-yard` | yes |
| `m-roll` | Company roll | (150, 0, -60) | yes, until taken |
| `m-line` | Parker's line | `z-parker-line` | yes |
| `m-british-line` | (none shown) | (100, 0, 12) | no |
| `m-wall` | Wall (cover) | `z-wall-north` | yes, after the shot |
| `m-aid` | Edge of the Green | `z-aid` | yes, after the shot |
| `m-musket` | Dropped musket | (40, 0, -9) | yes, after the shot, until taken |
| `m-rally` | Company rally | `z-rally` | yes, after the huzza |
| `m-home` | Your house | `z-home` | no |
| `m-meetinghouse` | Meetinghouse | (30, 0, 45) | no |

### Paths (`map.paths`)

| id | Points (x, 0, z) | Use |
|---|---|---|
| `p-bay-road-east` | (300, 40), (235, 38), (190, 30), (150, 21), (125, 16), (102, 12) | Light companies and the officers in. About 205 m. |
| `p-smith-up` | (225, 32), (175, 22), (135, 16), (112, 13) | Smith's vanguard; about 115 m. |
| `p-bay-road-west` | (102, 12), (70, 48), (10, 56), (-100, 64), (-250, 72), (-400, 82), (-515, 90) | The column leaves toward Concord. |

## 3. Time budget (design estimate, to tune in playtest)

Fixed beats are timers and dialogue lengths from the caption tables (`captionDurationMs`, no `durationMs`, speed 1). Choice time uses 3 s for a fast player and 8 to 12 s for a typical one. Marching speed 1.2 m/s (quick step, WT 2.1).

| Beat | Floor (s) | Typical (s) | Notes |
|---|---|---|---|
| Intro `c-intro` | 38 | 38 | Skippable on replay (floor then about 8.05 min excluding the intro; ADR 0012 S-22) |
| Tavern forecourt, `t-bowman` | 70 | 70 | Roll on the bench, neighbours, `d-tavern` |
| Bowman and Parker (`d-bowman`) | 7 | 7 | |
| A1 choice | 3 | 10 | |
| Run to the line, `t-column` | 25 | 25 | Spawn timer after A1 |
| Column approach (167 s at 1.2 m/s) | 167 | 167 | Lines `d-column-1`, `d-column-2`, Parker walking the line, light brightening |
| Contact and `d-contact` | 6 | 6 | |
| A2 choice | 3 | 10 | |
| `d-pitcairn-hold` and `t-shot` | 9 | 9 | |
| Shot, scattered fire, `t-after` | 10 | 10 | |
| A3 choice | 3 | 10 | |
| `t-charge` wait and bayonet rush | 8 | 8 | |
| Smith's vanguard walks up (98 s at 1.2 m/s) | 98 | 98 | The aftermath window: carry, musket, cover |
| `d-ceasefire` | 8 | 8 | |
| `t-huzza` and `d-huzza` | 18 | 18 | |
| Rally walk and `d-rally-*` | 8 | 20 | Walk overlaps the dialogue |
| `d-roll-call` | 44 | 44 | Six lines with the Parker's company line the Park Service page supports |
| **Total** | **535 (8.9 min)** | **574 (9.6 min)** | Plus optional objectives (carry, musket, roll): +40 to 100 s, so 10 to 11 min on a full run |

The cheapest dial if playtests run long or short is the column's approach length (move the spawn point of `g-light` along `p-bay-road-east`; each 10 m is 8 s). The mission must not fall under 8 min for a first play, per ADR 0011 R-B.

## 4. Intro beat sheet (`c-intro`, 38 s, `intro.seconds` = 38)

The intro is an in-engine cutscene with captions only. It ends on the player's view in the tavern forecourt, before Bowman arrives, so play starts in the quiet and the alarm is the first gameplay beat. Caption timing comes from `captionDurationMs` (the table in section 10 gives each line); the shot lengths below are authored (`CameraShot.seconds`).

| # | Shot (`from` to `to`, `lookAt`) | s | What the viewer sees | Captions (`d-intro`) |
|---|---|---|---|---|
| 1 | from (200, 30, 80) to (120, 12, 30), look at (40, 20, -20) | 8 | A slow move in over the Bay Road toward the Green. Blue-black sky, the moon about 25 degrees up in the south-southwest, grey-white frost on the grass (G), the dark meetinghouse, one lit window in the tavern, a distant alarm gun and a bell (Lister's "alarm guns" and beacons, LC G10; the bell is G). | 1 |
| 2 | from (170, 2, -60), look at `m-tavern` | 9 | The tavern front: warm window light, a brazier in the forecourt, horses at a rail, men standing close to the fire with muskets leaned against the wall. | 2 |
| 3 | from (140, 1.7, -58), look at (146, 1.5, -66) | 11 | Faces by the fire (Munroe, the older man `elder`, the youngster). `neighbour` offers the player's character the fire. | 3, 4 |
| 4 | from the player spawn (144, 1.7, -62), look at (255, 2, 34), 6 s, then hold 4 s | 10 | The road east, empty and grey. A title card (THE GREEN, date and place) over the end of the shot. Control passes to the player. | 5 |

Beats and what each must carry:

- **Midnight to 1:30.** A rider came through at midnight (Revere reached Lexington about midnight; MR). Parker mustered, sent scouts east, then dismissed the company at about 01:30 to reassemble at the drum (W1, LC Timeline). Caption 2 states both facts without naming Revere, which M10 owns.
- **About 40 men at Buckman's** (W1). Men who lived away from the Green spent a nervous night there. This is why the forecourt has men and fire.
- **No hindsight.** Nobody in the scene knows what the column will do. Lines 3 and 4 are small talk about cold and priming, both things a loaded musket needs (WT 2.5: cold fingers, damp priming).

## 5. Objectives (`objectives`)

| id | Kind | Text (player-visible) | Active | Marker | `completeWhen` | `failWhen` | `onComplete` |
|---|---|---|---|---|---|---|---|
| `o-drum` | primary | Answer the drum and take your place in Captain Parker's company. | `initiallyActive` | `m-line` | all of: flag `a1-done` true, player in `z-parker-line` | none | `setObjective o-hold active`; `setFlag in-line true`; `playDialogue d-line`; `checkpoint cp-line` |
| `o-hold` | primary | Hold your place and keep your fire until Captain Parker gives the word. | by `o-drum` | `m-line` | flag `parker-order-given` true | none (a shot before the order is a what-if, not a fail; see `tr-early-fire`) | none |
| `o-clear` | primary | Get clear of the Green alive. | by `tr-shot` | `m-wall` | any of: player in `z-wall-north`, `z-wall-west`, `z-aid`, `z-rally` | none (death fails the mission through `fc-killed`) | `checkpoint cp-after` |
| `o-rally` | primary | Rejoin Captain Parker's company at the tavern. | by `tr-march` | `m-rally` | player in `z-rally` | none | none (`tr-rally-a` and `tr-rally-b` pick it up) |
| `o-wounded` | optional | Carry a wounded neighbour off the Green. | by `tr-shot` | `m-aid` | all of: flag `after` equals `carry`, actor `neighbour` in `z-aid` (`inZone` with `who: 'neighbour'`) | actor `neighbour` dead | none |
| `o-musket` | optional | Bring a fallen man's musket off the Green. | by `tr-shot` | `m-musket` | all of: flag `has-musket` true, player in `z-rally` | none | none |
| `o-roll` | optional | Take the company roll from the bench and keep it for Sergeant Munroe. | by `tr-start` | `m-roll` | all of: flag `has-roll` true, objective `o-rally` complete | none | none |

Why these three optionals. The wounded man and the musket are the outline's (OUT M11). Both cost seconds on a Green where the regulars are loading again. The roll is cheap in time but costs a detour of about 6 m on a clock (`t-muster-limit`), and the roll is a game device (G): no source I opened says Parker's roll lay on a bench that morning. The payoff is the roll call at the end of the mission.

## 6. Choice nodes

Three nodes, each with the player's timer (Settings default 15 s, no per-node override, so accessibility settings apply untouched). While a node is open the runtime applies the bullet-time freeze (ADR 0003 item 8). Every option has a short `summary` for the end card, and every node has a `hesitate` result. Grade weights feed the `choices` metric (section 12).

### 6.1 `n-drum` (A1, "The drum"), speaker `parker`

**Prompt:** The drum is beating on the Green. Bowman says the column is half a mile off.

| Option id | Tag | Tone | `historical` | Label | Detail | Weight | `summary` | Actions (`do`) |
|---|---|---|---|---|---|---|---|---|
| `fall-in` | historical | heroic | yes | Take your musket and run for the drum | Fall in on Captain Parker's line with the men who answered. | +1.0 | You answered the drum and took your place in Parker's company. | `setFlag a1-done true`; `setFlag muster-mode 'on-time'` |
| `tavern-door` | neutral | neutral | no | Stay at the tavern door with the men who are watching | You will join the line late, at the end of it. | 0 | You waited at Buckman's door and came to the line late. | `setFlag a1-done true`; `setFlag muster-mode 'late'` |
| `rouse` | neutral | neutral | no | Run to the back lots and shout the sleepers out | A few men who live beyond the Green may not have heard the drum. | +0.25 | You ran to the back-lot houses and brought three more men to the line. | `setFlag a1-done true`; `setFlag muster-mode 'roused'` |
| `slip-home` | what-if | dark | no | Slip away to your house on the Bay Road | Your family is alone, and the soldiers are on the road. | -0.5 | You went home. The company stood on the Green without you. Many Lexington men had been sent home after an earlier false alarm and were not on the Green that morning. | `cutscene c-home`; `endMission whatif-home` |
| hesitate | | | | | | 0 | You hesitated at the door while the drum went on beating. | same as `tavern-door` |

- **Basis.** Parker dismissed his company at about 01:30 to reassemble at the drum, and about 81 men of roughly 150 on the roll were on the Green at dawn, many having been sent home after a false alarm (W1, W2). Not everyone who could have come did, so `slip-home` is a plausible fork and the card does not shame it.
- **`fall-in`** is the historical option and the standard path. **`tavern-door`**: player's slot is the end of the line (G); Hesitate resolves to it (LC G4 A1).
- **`rouse`** is a design option (G) that replaces the outline's "ride to warn Concord" (see Changes). The player must reach `z-sleepers` (about 120 m; about 25 s at a run); `tr-sleepers` then spawns `g-roused` (2 men) and the `sleeper` actor (3 in all) and sends them to the line.
- **`slip-home`** ends play: the cutscene `c-home` walks the player's character west along the Bay Road to the house while the drum and then the first shots are heard behind (4 shots, 18 s, G).

### 6.2 `n-disperse` (A2, "Disperse"), speaker `parker`

**Prompt:** Pitcairn has ridden up. Parker orders the company to disperse and not to fire.

| Option id | Tag | Tone | `historical` | Label | Detail | Weight | `summary` | Actions (`do`) |
|---|---|---|---|---|---|---|---|---|
| `walk-off` | historical | heroic | yes | Lower your musket and walk away across the Green | Keep your piece, and do not fire. | +1.0 | You obeyed Parker's order, lowered your musket and began to walk away. | `setFlag disperse 'walk'`; `setBehavior g-militia-line goto:m-wall`; `playDialogue d-walk`; `playDialogue d-pitcairn-hold`; `startTimer t-shot 6` |
| `to-wall` | neutral | neutral | no | Step back to the stone wall with your musket primed | You are ready for whatever comes. | 0 | You backed toward the wall with your piece primed. | `setFlag disperse 'wall'`; `playDialogue d-wall`; `playDialogue d-pitcairn-hold`; `startTimer t-shot 5` |
| `raise-musket` | what-if | dark | no | Raise your musket toward the officers | Parker has ordered no one to fire. | -1.0 | In this version you raised your musket and the shooting began. No one knows who fired the first shot on the real morning. | `setFlag player-fired true`; `cutscene c-first-shot`; `endMission whatif-first-shot` |
| `lay-down` | what-if | dark | no | Lay your musket on the grass and stand empty-handed | Do what Pitcairn demands. | -0.5 | In this version you gave up your musket. None of the accounts we use says that any Lexington man did. | `cutscene c-empty`; `endMission whatif-empty` |
| hesitate | | | | | | 0 | You froze for a breath and the moment passed. | `setFlag disperse 'froze'`; `playDialogue d-froze`; `playDialogue d-pitcairn-hold`; `startTimer t-shot 5` |

- **Basis.** Parker's sworn deposition: he "immediately ordered our Militia to disperse and not to fire" (Beck, LC 10; two wordings exist). The order is attested; its audience is not documented, and the company did not drop arms (the accounts describe men dispersing with their muskets; none I opened has anyone laying arms down). Pitcairn's demand to "lay down your arms" is a reported-later wording (LC Attested words).
- **No branch resolves who fired.** `walk-off`, `to-wall` and hesitate lead to the same unattributed shot; `raise-musket` ends the mission with a card that says, in so many words, that the real first shot is unknown. History Notes carry each side's claim (LC Uncertain 1).
- **Staging rule for the shot.** No muzzle puff, no flash and no figure in the frame at the moment of the report; the sound is mono, non-directional, in the dawn gloom (G; `playSound` with no `at`, ADR 0012 S-15). The light infantry then fire after it, and this ordering is the NPS and ABT account ("a gunshot rang out from an unknown source", W1; ABT, LC 9). The American depositions say the British fired first; that is in the History Notes.
- **Hesitate** counts as `to-wall` for movement (the player has not moved), which is LC G4 A2's rule. The 4 s `t-shot` delay is shorter, because a frozen player is not in the line's dispersal.

### 6.3 `n-after` (A3, "After the volley"), speaker `narrator`

**Prompt:** Men are down on the Green. The regulars are loading, and some are chasing the militia toward the walls.

| Option id | Tag | Tone | `historical` | Label | Detail | Weight | `summary` | Actions (`do`) |
|---|---|---|---|---|---|---|---|---|
| `carry` | neutral (design) | heroic | no | Carry your wounded neighbour toward the tavern | He is hit in the arm and cannot walk alone. | +1.0 | You carried a wounded neighbour off the Green. | `setFlag after 'carry'`; `setBehavior neighbour follow:player`; `playDialogue d-after-carry`; `startTimer t-charge 10` |
| `fall-back` | historical | heroic | yes | Fall back with Parker's company and rally at the drum | Munroe is calling the men to the tavern. | +0.75 | You fell back with Parker's company and rallied at the tavern. | `setFlag after 'fallback'`; `setBehavior neighbour goto:m-aid`; `playDialogue d-after-fall`; `startTimer t-charge 8` |
| `cover` | neutral | neutral | no | Take cover and fire only at men who press you | Hold the wall; mind your priming. | 0 | You took cover behind a wall and held your fire unless pressed. | `setFlag after 'cover'`; `setBehavior neighbour goto:m-aid`; `playDialogue d-after-cover`; `startTimer t-charge 8` |
| `from-wall` | bad | dark | no | Fire at the regulars from the wall | Parker has said no one fires. | -0.75 | You fired on the regulars from the wall, against Parker's order. | `setFlag after 'from-wall'`; `setBehavior neighbour goto:m-aid`; `playDialogue d-after-wall`; `startTimer t-charge 8` |
| hesitate | | | | | | 0 | You stood stunned while the Green emptied around you. | `setFlag after 'stunned'`; `setBehavior neighbour idle`; `playDialogue d-after-stunned`; `startTimer t-charge 8` |

- **Basis.** Eight militia died and ten were wounded on the Green; the regulars pursued some of the dispersing militia toward the walls (Pitcairn, LC G3); the order was restored when Smith came up and had a drummer beat the cease fire (PBS, LC 29). Some militia fired in the confusion (Coburn, LC Uncertain); Parker had ordered no one to (LC G4 A3).
- **`carry`** has no historical mark: it is the outline's heroic option, a design choice (G). The wounded neighbour is a composite who stands for the ten wounded; he is not a named person.
- **Hesitate** is the one place the game punishes freezing: the neighbour stays where he fell, in the line of the bayonet rush, and is lost (see section 12, `losses`). This is a design rule (G), not a claim that any named person died this way.
- **`from-wall`** needs the player to have a loaded musket; if the shot was fired earlier (`player-fired`), the reload (12 s) applies (WT 6.1 row 1).
- The `follow:player` behaviour on `carry` uses the engine's follow. A matching "assisted walk" animation pair is an art ask (ADR 0012 S-20).

## 7. Triggers (`triggers`), in firing order

Conditions use only schema kinds. Flags named below are mission flags (free-form). Where a flag must be set by the engine rather than by data, it is marked **E**. The player's own shot is the `playerFired` condition (ADR 0012 S-15).

| id | `when` | `do` |
|---|---|---|
| `tr-start` | objective `o-drum` active | `checkpoint cp-start`; `playDialogue d-tavern`; `setObjective o-roll active`; `showMarker m-roll`; `showMarker m-tavern`; `startTimer t-bowman-run 56`; `startTimer t-bowman 70` |
| `tr-roll` | `interact` target `m-roll` | `setFlag has-roll true`; `hideMarker m-roll` |
| `tr-bowman-run` | timer `t-bowman-run` elapsed | `setBehavior bowman goto:m-tavern` |
| `tr-bowman` | timer `t-bowman` elapsed | `playDialogue d-bowman` |
| `tr-a1` | dialogue `d-bowman` done | `startChoice n-drum` |
| `tr-a1-after` | flag `a1-done` true | `startTimer t-column 25`; `startTimer t-muster-limit 150`; `setEnvironment hour 4.75, 90 s`; `showMarker m-line`; `setBehavior g-militia-line goto:m-line`; `setBehavior parker goto:m-line`; `setBehavior munroe goto:m-line`; `setBehavior estabrook goto:m-line`; `setBehavior neighbour goto:m-line`; `setBehavior elder goto:m-line`; `setBehavior youngster goto:m-line`; `setBehavior drummer-lexington goto:m-line` |
| `tr-sleepers` | all of: flag `muster-mode` equals `roused`, player in `z-sleepers` | `spawnGroup g-roused`; `playDialogue d-roused` (the `sleeper` actor also moves to the line) |
| `tr-line-hold` | group `g-militia-line` in `z-parker-line` (`inZone`, `who: g-militia-line`) | `setBehavior g-militia-line line-hold` |
| `tr-column` | timer `t-column` elapsed | `spawnGroup g-light`; `setBehavior light-sergeant column-march:p-bay-road-east`; `playDialogue d-column-1`; `setAlertness 1` |
| `tr-sight` | group `g-light` in `z-sight` | `setBehavior pitcairn ride:p-bay-road-east`; `setBehavior officer-a ride:p-bay-road-east`; `setBehavior officer-b ride:p-bay-road-east`; `playDialogue d-column-2`; `setEnvironment hour 4.92, 45 s` |
| `tr-contact` | group `g-light` in `z-contact` | `checkpoint cp-contact`; `setBehavior g-light open-order-advance:m-british-line`; `setAlertness 2`; `playDialogue d-contact` |
| `tr-disperse` | dialogue `d-contact` done | `setFlag parker-order-given true`; `startChoice n-disperse` |
| `tr-early-fire` | all of: flag `player-fired` true (**E**), not flag `shot-heard` | `cutscene c-first-shot`; `endMission whatif-first-shot` |
| `tr-shot` | timer `t-shot` elapsed | `setFlag shot-heard true` (**E**: also the audio hook for the non-directional report); `playDialogue d-shot`; `setBehavior g-light skirmish:z-green` (live at alertness 3, see section 12); `setBehavior g-militia-line flee:m-wall`; `setBehavior g-roused flee:m-wall`; `setBehavior youngster panic`; `setAlertness 3`; `setObjective o-clear active`; `setObjective o-wounded active`; `setObjective o-musket active`; `showMarker m-wall`; `showMarker m-aid`; `showMarker m-musket`; `startTimer t-after 10` |
| `tr-after` | timer `t-after` elapsed | `setEnvironment hour 5.02, 40 s`; `startChoice n-after` |
| `tr-musket` | `interact` target `m-musket` | `setFlag has-musket true`; `hideMarker m-musket` |
| `tr-charge` | timer `t-charge` elapsed | `setBehavior g-light charge-bayonet:m-wall`; `spawnGroup g-smith`; `setBehavior g-smith column-march:p-smith-up`; `setBehavior smith ride:p-smith-up` |
| `tr-ceasefire` | actor `smith` in `z-contact` | `setFlag smith-arrived true`; `playDialogue d-ceasefire`; `setBehavior g-light goto:m-british-line`; `setEnvironment hour 5.10, 60 s`; `startTimer t-huzza 12`; `setAlertness 1` |
| `tr-huzza` | timer `t-huzza` elapsed | `playDialogue d-huzza`; `setBehavior g-light volley-by-subdivision`; `setBehavior g-smith volley-by-subdivision` (alertness is 1, so the engine fires this as a salute high, no balls; note 21); `setFlag huzza-done true`; `startTimer t-march 8` |
| `tr-march` | timer `t-march` elapsed | `setBehavior g-light column-march:p-bay-road-west`; `setBehavior g-smith column-march:p-bay-road-west`; `setBehavior pitcairn ride:p-bay-road-west`; `setBehavior smith ride:p-bay-road-west`; `setEnvironment hour 5.20, 60 s`; `setObjective o-rally active`; `showMarker m-rally` |
| `tr-rally-a` | all of: objective `o-rally` complete, flag `has-roll` true | `playDialogue d-rally-roll` |
| `tr-rally-b` | all of: objective `o-rally` complete, not flag `has-roll` | `playDialogue d-rally-noroll` |
| `tr-roll-call` | any of: dialogue `d-rally-roll` done, dialogue `d-rally-noroll` done | `playDialogue d-roll-call` |
| `tr-end-bearer` | all of: dialogue `d-roll-call` done, choice `n-after` = `carry` | `endMission pass-bearer` |
| `tr-end-wall` | all of: dialogue `d-roll-call` done, choice `n-after` = `from-wall` | `endMission pass-wall` |
| `tr-end-company` | all of: dialogue `d-roll-call` done, not choice `n-after` = `carry`, not choice `n-after` = `from-wall` | `endMission pass-company` |

Notes on the table.

- `tr-start` uses `objective o-drum active` as the "mission just began" condition, since the schema has no start condition and `o-drum` is `initiallyActive`.
- `g-light` is `initial: false`; `g-smith` and `g-roused` also. The named British actors (`pitcairn`, `officer-a`, `officer-b`, `smith`, `light-sergeant`) spawn at the start in the far east of the road, outside the player's view, with behaviour `idle`, and are moved by the triggers above.
- If the player is still standing in `z-parker-line` when `tr-shot` fires, the dispersal behaviours still apply to NPCs. The player is not moved.
- The ending triggers wait for `d-roll-call`, so a player who loiters near the tavern still sees the roll call before the card.
- `cutscene` actions used: `c-intro` (intro), `c-home`, `c-first-shot`, `c-empty`. The three what-if cutscenes are 8 to 14 s each (shots only, no new captions beyond the node summaries; see section 10's note).

## 8. Fail conditions (`failConditions`) and checkpoints

| id | `when` | Outcome | Message |
|---|---|---|---|
| `fc-killed` | player dead | `fail-killed` | You fell on Lexington Green. Eight Americans died there that morning. |
| `fc-late` | all of: timer `t-muster-limit` elapsed, player not in `z-green`, not flag `parker-order-given` | `fail-late` | The column reached the Green before you did, and the company stood without you. |

Story difficulty: `fc-killed` becomes a knock-down and recovery (LC G6; ADR 0003 "Open for Phase 3"). The Green is not a place where the player ought to die often: see the exposure rule in section 12.

| Checkpoint id | Label | Set by |
|---|---|---|
| `cp-start` | The tavern forecourt | `tr-start` |
| `cp-line` | In Parker's line | `o-drum` onComplete |
| `cp-contact` | The column arrives | `tr-contact` (before A2, so a death retries the order) |
| `cp-after` | Clear of the Green | `o-clear` onComplete |

## 9. Outcomes (`outcomes`)

Eight in all: three passes, two fails, three what-ifs.

| id | Kind | Title | Summary (end card) | `gradeCap` |
|---|---|---|---|---|
| `pass-company` | pass | Back to the Drum | You left the Green alive and rejoined Parker's company at the tavern. | none |
| `pass-bearer` | pass | The Neighbour You Carried | You carried a wounded neighbour out of the fire and rejoined the company. | none |
| `pass-wall` | pass | Fired from the Wall | You fired on the regulars against Parker's order, and lived to rejoin the company. | B |
| `fail-killed` | fail | Killed on the Green | You fell on Lexington Green. | none |
| `fail-late` | fail | Too Late for the Drum | The column reached the Green before you did, and the company formed without you. | none |
| `whatif-first-shot` | whatif | The First Shot | In this version you raised your musket and the shooting began. No one knows who fired the first shot on the real morning. | none |
| `whatif-home` | whatif | The House on the Bay Road | You went home while the company stood on the Green. About 81 of Lexington's roughly 150 men were there at dawn. | none |
| `whatif-empty` | whatif | Empty-Handed | In this version you gave up your musket. None of the accounts we use says that any Lexington man did. | none |

Branch tracker: eight outcomes, of which five are found by ordinary play (the three passes and the two fails), and three are what-ifs. Every outcome is reachable: `whatif-first-shot` by `raise-musket` or `tr-early-fire`, `whatif-home` by `slip-home`, `whatif-empty` by `lay-down`, `fail-late` by `fc-late` (stand still after A1), `fail-killed` by `fc-killed`, and the three passes by `tr-end-*`.

## 10. Caption script (`dialogue`), in play order

50 distinct lines in 23 dialogues (48 as scripted, plus the Parker's company line and one split part). **Tone** is one of the morph-contract face presets that `Tone` now matches (ADR 0012 S-2): neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted. **Delivery** is the separate `delivery` field (`normal`, `whisper` or `shout`) that changes caption styling and mouth size. Durations are the engine's own `captionDurationMs` at speed 1 (600 ms plus 60 ms a character, minimum 1.5 s), so the lip sync and the card agree; no line sets `durationMs`, so the sound captions also use the formula. Status codes are in "How to read this doc".

**What is attested here, and how the lines treat it.**

- **Parker's order (A, sense).** "I immediately ordered our Militia to disperse and not to fire" (his 1775 deposition, as printed by Beck; a second summary words it differently, LC 10). The caption "Disperse, and do not fire!" is a paraphrase (P).
- **Parker's longer speech is not captioned.** "Stand your ground. Don't fire unless fired upon, but if they mean to have a war, let it begin here" is first recorded in an 1822 re-enactment and later family tradition (LC Attested words, Uncertain 2). The pre-contact line instead uses the earlier wording that Coburn prints from Revere's own account, in modern spelling ("Let the troops pass by, and do not molest them unless they begin first"); I did not see Revere's original, so the tag is P with S for the wording.
- **Pitcairn's "Soldiers, don't fire! Keep your ranks! Form, and surround them!"** is the wording in Lt. William Sutherland's letter (A; LC 10, tag V). Pitcairn's own letter says he ordered his men "on no account" to fire and that the light infantry fired "a scattered fire" against his orders (LC 6). The American depositions put "Fire, damn you, fire!" in his mouth (Coburn, reported later, contested). The script uses only the first two and does not caption the third; History Notes mention that the accounts differ.
- **"Disperse, you damned rebels! Lay down your arms!"** is reported later (Coburn from several depositions; Ebenezer Munroe's wording is the shorter "Disperse, you damned rebels!"). Tag P, wording varies.
- **Smith's "Beat the drum. Stop the firing."** is a paraphrase of PBS's note that he had a drummer beat the cease fire (P).
- **Bowman's warning** is attested as an event (NPS: "just a half mile away", W1); the words are mine (F).
- **Everyone else's lines are written for the game (F)** and are styled as ordinary background talk, not quoted history. Prince Estabrook has **no lines**: PP Part 2 forbids invented dialogue for him.
- **Not used.** Pitcairn and the brandy, the old man who struck him, Davis's "afraid to go", "the shot heard round the world" and "whites of their eyes" are tradition or belong elsewhere (LC Tradition and legend). The mounted officer who "fired his pistol first" is Coburn's synthesis and is not staged (LC Attested words, Tradition).

**Sound captions.** Lines marked SFX describe a sound in brackets, as closed captions do, for deaf and hard-of-hearing players. They are not speech and have no lip sync.

**What-if cutscenes.** `c-home`, `c-first-shot` and `c-empty` show the player's version of events with no new lines; the node `summary` text appears as the card. Outcome cards are in section 9.


#### `d-intro`: Intro cutscene `c-intro`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | narrator | neutral | normal | Lexington, in the dark before sunrise. A rider came through at midnight with word that the regulars were coming out. | 7.6 | N: LC Timeline; MR |
| 2 | narrator | neutral | normal | Captain Parker mustered the company and sent scouts east along the road. At about half past one he sent the men back to the fire, to wait for the drum. | 9.7 | N: LC Timeline; W1 |
| 3 | neighbour | warm | normal | Come in to the fire. Nothing will happen till the drum goes. | 4.2 | F |
| 4 | elder | neutral | normal | Cold enough to freeze the priming in the pan. Keep it dry, boy. | 4.4 | F |
| 5 | narrator | neutral | normal | About forty men are still at Buckman's Tavern. It is nearly half past four. | 5.1 | N: W1 (about 40 the night before) |

Total about 30.9 s.

#### `d-tavern`: Tavern forecourt, play begins (`tr-start` and timers)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | munroe | determined | normal | Check your flint and your priming, every man. When the drum goes we form on the Green. | 5.8 | F |
| 2 | youngster | afraid | normal | They say there are hundreds of them, Sergeant. | 3.4 | F |
| 3 | munroe | determined | normal | Then there are hundreds. You stand where you are told, and you do as the captain says. | 5.8 | F |
| 4 | munroe | determined | normal | The roll is on the bench by the door. Somebody take it, or we will not know who is missing. | 6.1 | F: sets up `o-roll` |

Total about 20.9 s.

#### `d-bowman`: Bowman arrives (`tr-bowman`), then choice A1

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | bowman | afraid | normal | Captain! They are not half a mile off. Close, and coming on. | 4.2 | F: The warning is attested [W1]; wording mine |
| 2 | parker | determined | normal | Beat the drum. Every man to the Green. | 2.9 | F |

Total about 7.1 s.

#### `d-roused`: A1 option `rouse`, at the back-lot houses

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | sleeper | afraid | normal | I never heard the drum. Are they here already? | 3.4 | F |

Total about 3.4 s.

#### `d-line`: Player reaches Parker's line (`tr-in-line`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | parker | determined | normal | Form on me. Let the troops pass by, and do not molest them unless they begin first. | 5.6 | P: Revere 1775 wording via Coburn (S) [LC Attested words] |
| 2 | neighbour | afraid | whisper | Listen. That is boots on the road. | 2.6 | F |
| 3 | elder | determined | normal | Keep your head and your place. The captain will tell us. | 4.0 | F |

Total about 12.2 s.

#### `d-column-1`: Column spawns (`tr-column`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | bowman | afraid | normal | There, by the road. They are coming on the run. | 3.4 | P: Coburn: "almost on the run" [LC G3] |
| 2 | youngster | afraid | normal | There are so many of them. | 2.2 | F |
| 3 | munroe | determined | normal | Steady. Nobody moves until the captain speaks. | 3.4 | F |

Total about 8.9 s.

#### `d-column-2`: Column in sight (`tr-sight`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | light-sergeant | determined | shout | Close up there! Keep your ranks! | 2.5 | F |

Total about 2.5 s.

#### `d-contact`: British arrive (`tr-contact`), then choice A2

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | pitcairn | angry | shout | Disperse, you damned rebels! Lay down your arms! | 3.5 | P: Reported later: Coburn, Wheeler [LC Attested words]; wording varies |
| 2 | parker | determined | shout | Disperse, and do not fire! | 2.2 | P: Parker deposition, 1775 [LC 10]; two wordings |

Total about 5.6 s.

#### `d-pitcairn-hold`: After choice A2 (options 1, 2 and hesitate)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | pitcairn | determined | shout | Soldiers, don't fire! Keep your ranks! Form, and surround them! | 4.4 | A: Sutherland letter via Beck [LC 10] |

Total about 4.4 s.

#### `d-walk`: A2 option `walk-off`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | neighbour | determined | whisper | Keep your piece, but walk. Do not run. | 2.9 | F |

Total about 2.9 s.

#### `d-wall`: A2 option `to-wall`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | youngster | afraid | shout | The wall! Get behind the wall! | 2.4 | F |

Total about 2.4 s.

#### `d-froze`: A2 hesitate

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | munroe | determined | shout | Move, man! Move! | 1.6 | F |

Total about 1.6 s.

#### `d-shot`: Shot and volleys (`tr-shot`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | narrator | neutral | normal | [A single shot, from somewhere out of sight.] | 3.3 | SFX |
| 2 | narrator | neutral | normal | [Then musket fire from the regulars.] | 2.8 | SFX |
| 3 | parker | determined | shout | Do not fire! Disperse! Get off the Green! | 3.1 | P: Sense of Parker's deposition |
| 4 | youngster | afraid | shout | They are firing on us! Run! | 2.2 | F |
| 5 | neighbour | pain | normal | I am hit! My arm, I am hit! | 2.2 | F: the wounded neighbour |

Total about 13.6 s.

#### `d-after-carry`: A3 option `carry`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | neighbour | pain | normal | Do not leave me here. I cannot feel my arm. | 3.2 | F |
| 2 | munroe | determined | shout | Get him to the tavern! Go! | 2.2 | F |

Total about 5.3 s.

#### `d-after-fall`: A3 option `fall-back`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | munroe | determined | shout | Back to the drum! Fall back and rally! | 2.9 | F |

Total about 2.9 s.

#### `d-after-cover`: A3 option `cover`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | elder | determined | normal | Get behind the wall and mind your priming. | 3.1 | F |

Total about 3.1 s.

#### `d-after-wall`: A3 option `from-wall`

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | parker | angry | shout | I said do not fire! Get off the Green, all of you! | 3.6 | F: basis: Parker deposition |

Total about 3.6 s.

#### `d-after-stunned`: A3 hesitate

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | munroe | determined | shout | Up! Get up, man! Come away! | 2.2 | F |

Total about 2.2 s.

#### `d-ceasefire`: Order restored (`tr-ceasefire`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | pitcairn | determined | shout | Stop! Form your companies! No more firing! | 3.1 | P: Pitcairn letter, 26 Apr 1775 [LC 6]; American depositions differ |
| 2 | smith | determined | normal | Beat the drum. Stop the firing. | 2.5 | P: PBS: Smith had a drummer beat the cease fire [LC 29] |
| 3 | narrator | neutral | normal | [A drum beats the cease fire.] | 2.4 | SFX |

Total about 8.0 s.

#### `d-huzza`: Smith's column re-forms (`tr-huzza`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | narrator | neutral | normal | [The regulars give a huzza and fire a volley. Then they re-form and march on toward Concord.] | 6.2 | SFX: Coburn, reported later [LC 3] |

Total about 6.2 s.

#### `d-rally-roll`: At the rally, the player holds the roll (`tr-rally`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | parker | determined | normal | Company, to me. Count off. Who is missing? | 3.1 | F |
| 2 | munroe | sad | normal | You kept the roll. Give it here. I will call it. | 3.5 | F |

Total about 6.6 s.

#### `d-rally-noroll`: At the rally, the player has no roll

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | parker | determined | normal | Company, to me. Count off. Who is missing? | 3.1 | F |
| 2 | munroe | sad | normal | The roll is back on the bench. I will call the names from memory. | 4.5 | F |

Total about 7.6 s.

#### `d-roll-call`: Roll call and close (`tr-roll-call`)

| # | Speaker | Tone | Delivery | Caption | s | Status and basis |
|---|---|---|---|---|---|---|
| 1 | narrator | neutral | normal | Eight men died on the Green: Jonas Parker, Robert Munroe, Jonathan Harrington Jr., Samuel Hadley, John Brown, Caleb Harrington, Isaac Muzzey and Asahel Porter of Woburn. | 10.7 | N: W2 (Lexington Historical Society list) |
| 2 | narrator | neutral | normal | Prince Estabrook, enslaved by Benjamin Estabrook of Lexington, was shot in the left shoulder. Ten men in all were wounded. | 7.9 | N: W3 (NPS); LC Casualties |
| 3 | parker | determined | normal | Send riders to every town. Tell them what was done here this morning. | 4.7 | F |
| 4 | narrator | neutral | normal | The column marched on for Concord. Before the day was out, the road behind it would be lined with militia. | 7.0 | N: LC Timeline |

Total about 30.4 s.

## 11. Cast: actors and groups

Behaviour names are all in `BEHAVIORS_V1` (idle, goto, ride, follow, flee, crowd, panic, line-hold, column-march, skirmish, scripted, volley-by-subdivision, charge-bayonet, open-order-advance); each argument resolves to a marker, zone or path above. Character, outfit and item ids are **proposals** to be matched to the art and engine registries (ADR 0012 S-25); outfits follow the names in UC 9.1.

### 11.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Notes |
|---|---|---|---|---|---|---|
| `parker` | Capt. John Parker | `militia-man`, `militia-minuteman` (older face, hat, frock coat) | patriot | (138, -58), 250 | `scripted` | `historicalFigure: parker-john`; essential. No portrait exists (PP Part 2): pool face of an older man. 45 on his dates; ABT says 46, and the illness claim is uncited, so nothing about it is shown. |
| `munroe` | Sgt. William Munroe | `militia-man`, `militia-minuteman` | patriot | (140, -64), 250 | `scripted` | `historicalFigure: munroe-william`; essential. Shared head in the set #5 pack (ADR 0012 S-11). |
| `bowman` | Thaddeus Bowman | `militia-man`, `male-civilian-farmer` | patriot | (255, 34), 280 | `idle`, then `goto:m-tavern` at `tr-bowman-run` | `historicalFigure: bowman-thaddeus`. Pool face. The scout of NPS [W1]. |
| `estabrook` | Prince Estabrook | `militia-man`, `militia-minuteman` | patriot | (146, -60), 250 | `crowd:z-tavern-yard`, then `goto:m-line` | `historicalFigure: estabrook-prince`; essential; **no dialogue**; shot in the left shoulder at `tr-shot` (NPS [W3]). He mustered under Parker and was on the Green; he was enslaved by Benjamin Estabrook. The player is never him (ADR 0011 R-E). Shown with the same standing as every other man in the line: same kit, same place. A short card at the roll call (section 10, `d-roll-call` line 2). |
| `neighbour` | A neighbour | `militia-man`, `militia-minuteman` | patriot | (142, -60), 250 | `crowd:z-tavern-yard`, then `goto:m-line` | Composite; stands to the player's right in the line (engine slot rule, G); wounded in the arm at the shot. Stands for the ten wounded. **Essential** (MD-SLICE-12c): live fire in play only wounds him, so his death stays the scripted one (`tr-stunned-loss`). |
| `elder` | An older farmer | `militia-man`, `male-civilian-farmer` | patriot | (147, -66), 250 | same | Composite; the steady voice. |
| `youngster` | A young militiaman | `militia-man`, `militia-minuteman` | patriot | (144, -58), 250 | same | Composite; the frightened voice; `panic` at the shot. |
| `sleeper` | A back-lot neighbour | `militia-man`, `male-civilian-farmer` | patriot | (30, -105), 90 | `idle`; `goto:m-line` at `tr-sleepers` | Composite; only matters on A1 `rouse`. |
| `drummer-lexington` | The company's drummer | `militia-man`, `militia-minuteman` | patriot | (143, -61), 250 | `crowd:z-tavern-yard`, then `goto:m-line` | Composite. NPS names no drummer [W1]. |
| `pitcairn` | Maj. John Pitcairn | `redcoat-officer` + `mount: horse-officer`, `british-officer` (Marines, white facings G, UC 3.2) | british | (300, 40), 280 | `idle`, then `ride:p-bay-road-east` at `tr-sight` | `historicalFigure: pitcairn-john`. Mounted; his horse is hit twice (his letter; nothing staged). He is shown giving orders; his words follow his own letter and Sutherland's, not the contested depositions. |
| `officer-a`, `officer-b` | A mounted officer | `redcoat-officer` + `mount: horse-officer`, `british-officer` | british | (302, 44), (298, 36), 280 | `idle`, then `ride:p-bay-road-east` | Unnamed, no pistols drawn and no shot: Coburn's "officer who fired first" is not staged. |
| `light-sergeant` | A light infantry sergeant | `redcoat-light-infantry`, `british-light-infantry` | british | (305, 40), 280 | `idle`, then `column-march:p-bay-road-east` | Composite. |
| `smith` | Lt. Col. Francis Smith | `redcoat-officer` + `mount: horse-officer`, `british-officer` (10th, yellow facings; UC 3.2 corrects Coburn's "green") | british | (225, 32), 280 | `idle`, then `ride:p-smith-up` at `tr-charge` | `historicalFigure: smith-francis`. Described as "a very fat, heavy man" by an officer's diary (LC); do not caricature him. Shared with M12. |
| `drummer-british` | A British drummer | `redcoat-drummer`, `british-drummer` (reversed coat, UC 3.4) | british | (222, 30), 280 | `scripted` | Beats the cease fire at `tr-ceasefire`; walks with `g-smith`. |

### 11.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour | Initial |
|---|---|---|---|---|---|---|---|---|
| `g-militia-line` | Lexington militia, Capt. Parker's company | `militia-man`, `militia-minuteman` | `militia-musket`, `cartridge-box`, `powder-horn` | 20 | line | (140, -62), 250 | `crowd:z-tavern-yard`; `goto:m-line` at `tr-a1-after`; `line-hold` at `tr-line-hold`; `flee:m-wall` at `tr-shot` | yes |
| `g-roused` | Men from the back lots | `militia-man`, `male-civilian-farmer` | same | 2 | skirmish | (30, -105), 90 | `goto:m-line`; `flee:m-wall` at `tr-shot` | no (spawned by `tr-sleepers`) |
| `g-light` | Light companies of Smith's detachment, led by the 4th and 10th (LC Forces) | `redcoat-light-infantry`, `british-light-infantry` | `brown-bess-short`, `bayonet`, `cartridge-box-36`, `camp-axe` | 36 | column | (300, 40), 280 | `column-march:p-bay-road-east`; `open-order-advance:m-british-line` at contact; `skirmish:z-green` after the shot; `charge-bayonet:m-wall`; `goto:m-british-line`; `volley-by-subdivision`; `column-march:p-bay-road-west` | no (spawned by `tr-column`) |
| `g-smith` | Smith's main body, vanguard (grenadier companies) | `redcoat-grenadier`, `british-grenadier` | `brown-bess-long`, `bayonet`, `cartridge-box-36` | 6 | column | (225, 32), 280 | `column-march:p-smith-up`; `volley-by-subdivision`; `column-march:p-bay-road-west` | no (spawned by `tr-charge`) |

- **Light infantry look.** Short coat, red square-cut waistcoat, black slings, 18-round box and 9-round pouch, bullet bag, horn, hatchet, leather cap (UC 3.3). **Wet to the knee, grey with a night march** (UC 3.5: the troops waded "knee deep" from the boats and stood in a "dirty road"; Lister had eaten nothing). No knapsacks. 36 rounds each (UC 3.5). Facing mask split for 36: 14 of the 4th (blue), 14 of the 10th (yellow), 8 mixed (5th green, Marines white); lace per UC 9.3.
- **Militia look.** One male-civilian base, no uniform: homespun and cloth-coloured coats, waistcoats, breeches, stockings, felt hats, cartridge box or pouch, horn, some bayonets, a hatchet on a few belts (UC 1.1 to 1.3). No floured hair (that is Acton's, NPS, for M12).
- **Head count on Low.** Peak is about 79 mission NPCs: militia 20 + 2 + 9 named, light 36 + sergeant, 3 officers, Smith and 6 grenadiers, 1 drummer. That fits Low's budget of 24 full-rig plus 60 mid-LOD (ADR 0005 section 4, preset budget table), because the British stand 60 m or more away; mission NPCs are the same on every preset, so there is no lower count to fall back to. Perf test: a 30-man volley scene at Low is E-11's own test.
- **Scale and odds.** About 29 militia on screen against about 77 present (1 in 2.7); about 43 British against 200 to 300 (1 in 5 to 7). The on-screen odds are therefore about 1.5 to 1 against, where the record says about 3 or 4 to 1 against. The History Notes say the game shows fewer men. The odds are told in a caption (`d-column-1`, "There are so many of them") rather than shown.
- **Scripted casualties** (G, by the scale): 2 militia slots killed and 1 slot wounded, plus `neighbour` and `estabrook` wounded, at the first volley. `m-musket` marks where one of the two dead falls, near the player (about 9 m). The eight named dead come from the narrator, not from the figures.
- **Where the dispersal goes.** Dispersal paths lead to `z-wall-north` and `z-wall-west`; the regulars' `skirmish` fire follows them there, per Pitcairn's own letter (LC G3).

## 12. Grading (`grading`)

No kill score and no time score. `elapsedSeconds` is not used (ADR 0012 S-5: it excludes pause, cutscenes, cards and the choice freeze; there is nothing to par here). Accuracy is not used either: the Green rewards holding fire (LC G7, WT 5.3), and the schema's `accuracy` metric rewards hit ratio.

```
metrics:
  objectives  weight 30                  primaryDone / primaryTotal  (4 primaries)
  optional    weight 15                  optionalDone / optionalTotal (3 optionals)
  choices     weight 40                  mean of gradeWeight over the nodes resolved, mapped to 0..1
  casualties  weight 15, maxLosses 1     1 - losses / 1
thresholds: S 90, A 82, B 60, C 40       (anything lower is D)
```

**What the engine must record.**

- `primaryDone`, `optionalDone`: from objective states. `choiceWeights`: each resolved option's `gradeWeight`; a hesitate result adds its own weight (0, 0, 0 here).
- `losses` = deaths of the actor `neighbour` only. The eight historical dead, the wounded and the scripted casualties must **not** count: only `neighbour` has `countsAsLoss: true`, and the volley uses `casualty` actions (ADR 0012 S-16, S-17).
- Fail and what-if outcomes award no grade (ADR 0003 item 5). `pass-wall` carries `gradeCap: 'B'`.

**Sample runs** (score = 30 x objectives + 15 x optional + 40 x choices-normalised + 15 x casualties):

| Run | Choices (A1, A2, A3) | Mean weight | Choices score | Objectives | Optional done | Losses | Score | Grade |
|---|---|---|---|---|---|---|---|---|
| Best | `fall-in`, `walk-off`, `carry` | +1.00 | 40.0 | 4 of 4 = 30 | 3 of 3 = 15 | 0 = 15 | 100 | S |
| Carry only | same | +1.00 | 40.0 | 30 | 1 of 3 = 5 | 0 = 15 | 90 | S |
| Historical, no optionals | `fall-in`, `walk-off`, `fall-back` | +0.92 | 38.3 | 30 | 0 | 15 | 83.3 | A |
| Historical, roll and musket | same | +0.92 | 38.3 | 30 | 2 of 3 = 10 | 15 | 93.3 | S |
| Neutral, roll and musket | `tavern-door`, `to-wall`, `cover` | 0 | 20.0 | 30 | 2 of 3 = 10 | 15 | 75 | B |
| Neutral, no optionals | same | 0 | 20.0 | 30 | 0 | 15 | 65 | B |
| Fired from the wall | `fall-in`, `walk-off`, `from-wall` | +0.42 | 28.3 | 30 | up to 10 | 15 | 73.3 to 83.3 | B (cap) |
| Froze at every node | all hesitate | 0 | 20.0 | 30 | 0 | 1 = 0 | 50 | C |

**Exposure rule (design target for E-11's tuning; not expressible in mission data).** The Green is a scene to survive, not a firefight to win, and the record shows about 23 percent of the company hit (8 killed and 10 wounded of 77 to 81). Target for the player: a player who walks off the Green within 8 s of the shot has about a 10 to 15 percent chance of one hit and under 3 percent of dying; one who stands in the open line for 20 s after the shot is more likely than not to die; cover (walls, meetinghouse side) halves the chance. The light infantry's `skirmish` fire after the shot is unaimed scattered fire at dispersing men (cone x2.5, moving target x2, WT 6.1 rows 22 and 24), not an aimed volley: aimed fire at 58 m would put about 35 percent of balls on a man-sized target (WT 6.1 row 23) and no one would live. The exposure rule exists so the player and the NPC line take hits near the real rate.

**Live fire and the militia toll (MD-SLICE-12c, E-11b finding 3).** The engine fires at will only at mission alertness 3 (ADR 0020 decision 7). In this data that is `tr-volley` to `tr-charge`: `tr-contact` sets 2, so the light infantry advance in open order without firing; `tr-volley` sets 3 and `g-light` takes `skirmish`; `tr-charge` swaps `skirmish` for `charge-bayonet`, which does not fire at will, so live fire lasts about 15 s (6.7 s to `n-after`, then the 8 s timer). The militia never fire in this mission (`flee`, `panic`, `goto`, `crowd` and `scripted` do not), so the live fire only adds to the scripted toll. A scratch run of this data in the NPC world (12 runs; not a repo test) gave, beyond the scripted 2 killed and 1 wounded on the 20-man line and the two named wounded, about 0.7 more killed and 2 more wounded in 15 s; the bayonet charge added nothing (the militia are at the walls); 25 s of live fire gave about 1.8 more killed and 4 more wounded. Scaled to the company, the record (8 killed and 10 wounded of 77 to 81, NPS and ABT) is about 2 killed and 2.6 wounded on a line of 20, so scripted plus live comes to about 2.7 killed and 5 hit against the record's 2.1 killed and 4.6 hit on the shown men, close enough and slightly over on the dead. **Decision: leave the live fire as it is.** No fire-free window and no `breakAt`: a window would remove the threat the exposure rule above needs (the player's walk-off and stand-and-die numbers are measured on this live fire), and the militia already break by script when `tr-volley` sends them to the wall, which is what the record shows (they dispersed under Parker's order and the regulars fired and rushed on). Deaths in play do not count in `losses` for the line (no `countsAsLoss`); `neighbour` is the one counted man and is now essential, so only the scripted death counts. The narrator's "eight killed and ten wounded" stays the figure the player is told.

## 13. History Notes card (`historyNotes`, 198 words)

**`whatHappened`**

> At about 4:30 on 19 April 1775 the scout Thaddeus Bowman told Captain John Parker that British light infantry were half a mile away, and the company formed on the Green at the drum. Counts of the men there run from about 70 to 81. Parker later swore he ordered them to disperse and not to fire. A shot rang out. The regulars fired volleys, then rushed forward with bayonets. Eight Americans were killed and ten wounded, among them Prince Estabrook, who was enslaved. The column marched on for Concord.

**`dramatized`** (five short lines)

1. You play a composite militiaman, and the men beside you are invented. Parker, Munroe, Bowman, Pitcairn and Smith were real, but their words are written for the game, except Pitcairn's "Soldiers, don't fire," from Lt. Sutherland's letter. Prince Estabrook, also real, has no lines.
2. No one knows who fired first. American depositions blame the British. British accounts blame a militiaman. The game never shows the shooter.
3. Time is compressed, and the game shows about a quarter of the men on each side.
4. Parker's order follows his sworn deposition. His speech "let it begin here" was first recorded decades later and is left out.
5. Optional tasks are game inventions.

**What the sources cannot settle** (`limits`, 78 words, shown under its own heading)

1. British accounts have Pitcairn ordering his men not to fire. American depositions, printed in Coburn, have him shouting "Fire, damn you, fire!" The sources cannot settle which is right.
2. Every source gives eight killed and ten wounded on the Green. Coburn's list of Lexington dead is longer because it also counts men who died later in the day.
3. The only British loss on the Green comes from Pitcairn's own letter: one private wounded and his horse hit twice.

**`sources`** (all https, none Wikipedia)

1. National Park Service, Minute Man NHP, "April 19, 1775": https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm
2. Lexington Historical Society, FAQ and casualty list: https://lexingtonhistory.org/faq
3. National Park Service, "Prince Estabrook of Lexington": https://www.nps.gov/people/prince-estabrook-of-lexington.htm
4. American Battlefield Trust, "Lexington Green: First Blood in the Pre-Dawn Gloom": https://www.battlefields.org/learn/articles/lexington-green-first-blood-pre-dawn-gloom
5. Derek W. Beck, "Who Shot First? The Americans!", Journal of the American Revolution: https://allthingsliberty.com/2014/04/who-shot-first-the-americans/
6. Maj. John Pitcairn, letter to Gen. Gage, 26 April 1775: https://teachingamericanhistory.org/document/report-on-the-battles-of-lexington-and-concord/
7. Frank Warren Coburn, *The Battle of April 19, 1775* (1912): https://archive.org/details/battleofapril00cobu

`limits` (DATA-01) adds 78 words to the data text and is word for word the list above. Word count (R-20, before `limits`, from the data): whatHappened 90, dramatized 108, total 198, inside the 200-word limit. The text is the `historyNotes` block in `src/missions/data/m11-the-green.ts`, word for word.

**Short "honest limits" line for the card footer (29 words):** Everything you saw is rebuilt from sources of unequal weight. Where they disagree, the game follows the National Park Service and says so. Building positions and head counts are estimates.

## 14. Honest limits (for the architect and the History Notes tab)

| # | What the script does | Why it is a limit | Status |
|---|---|---|---|
| 1 | The shot is unattributed and the player's own shot is a labelled what-if | Sources split: American depositions (British first), British letters (an American first), Munroe's 1825 deposition (a shot from Buckman's back door, still blaming the British), Beck's conclusion that an American probably fired, ABT and the National Archives (never known) (LC Uncertain 1) | Disputed; the game stays neutral |
| 2 | Parker's order is the deposition's sense | The longer speech is first recorded in 1822 and later tradition (LC Uncertain 2) | Attested sense, dramatized wording |
| 3 | Pitcairn is shown restraining his men and also ordering dispersal | His own letter and Sutherland say he told them not to fire; American depositions have him ordering fire, and the PBS note says he "furiously demanded a cease fire" (LC Uncertain 3) | Disputed; captions use only the first set |
| 4 | About 40 minutes of dawn compressed into about 9 | The NPS gives 4:30 for Bowman's warning and 5:00 for the first shots; Beck and Coburn tie the shooting to sunrise (LC Uncertain 4) | Flagged on the card |
| 5 | Crowd scale: about 29 militia and 43 British | 70 to 81 militia and 200 to 300 British were present; NPS 77, LHS about 81, Coburn 60 to 70 (LC Uncertain 6) | Flagged on the card |
| 6 | Eight named dead, two shown | The Lexington Historical Society list names eight killed (Caleb Harrington, John Brown, Samuel Hadley, Jonathan Harrington Jr., Jonas Parker, Ensign Robert Munroe, Isaac Muzzey, Asahel Porter of Woburn) [W2]. Coburn's Lexington list also names John Raymond, Jedediah Munroe and Nathaniel Wyman, whose deaths are not attributed to the Green by the LHS list; "Muzzey" is "Muzzy" in Coburn. Porter was a Woburn farmer detained by the column on the road and shot on the common; the claim that he was escaping rests on partisan testimony (W4, search summary only; not read in full) | Names verified against one source; spot-check spellings against the town records before shipping |
| 7 | No scene of Jonathan Harrington Jr. dying at his door | The popular telling is embellished (W5, search summary; fetch refused) | Left out; he is only in the narrator's list |
| 8 | Prince Estabrook shown in the line, wounded, no lines | NPS says he was enslaved, mustered under Parker, was on the Green and was shot in the left shoulder [W3]; earlier research could not confirm his status (PP Part 2), now sourced to NPS. His mission service after 1775 is outside this script | Sourced to NPS |
| 9 | Building and wall positions, the line's formation and the 58 m gap | Not measured; layout from Doolittle and an LHS survey still to do (MG 3.3) | G |
| 10 | Composites for neighbour, elder, youngster | No documented person fits; names are generic on purpose | Flagged on the card |
| 11 | Weather: clear, cool, no fog | No instrument record; reconstruction only (LC Weather) | Flagged on the card |
| 12 | "Half past four" at the tavern | The NPS gives 4:30 for the warning; the 01:30 dismissal is from the same page [W1] | Attested |
| 13 | British numbers on the Green | Pitcairn's six companies (about 200 NPS, about 300 LHS) | Range |
| 14 | Parker's illness and age | Uncited; his dates give 45, not ABT's 46 (PP) | Not shown |

**Corrections owed to other docs (not edited by me).** `lexington-concord.md` Uncertain 11 and the American dead list: the LHS list now names the eight killed on the Green [W2]. `people.md` Part 2 "Prince Estabrook": status now sourced to NPS (enslaved; left shoulder). `maps-and-geography.md` 3.3: "about 360 m from the west edge" is now corrected (ADR 0012 S-21).

## 15. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack 2 MB Low / 5 MB High; location set 7 / 20 MB. All sizes below are **G** estimates (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### Mission-unique pack `a4-lexington-green`

| Asset | Low (MB) | High (MB) | Notes |
|---|---|---|---|
| Buckman Tavern exterior, forecourt, brazier, bench, horse rail | 0.35 | 0.9 | Lit windows (emissive); no interior |
| 1775 meetinghouse (not standing today) with belfry | 0.2 | 0.5 | From Doolittle plate IV; layout G |
| Two back-lot houses, one barn | 0.15 | 0.4 | Shared with later reuse if any |
| Props: company roll, dropped musket, drum, powder horn variants | 0.05 | 0.15 | Musket and horn may already be in the common pack |
| Mounted officer outfit variant and three horse recolours | 0.1 | 0.3 | Horse mesh in the common pack |
| Animation clips: assisted walk pair, hit and fall reactions, drumming, rally wave | 0.15 | 0.4 | Common-pack candidates (M12 reuses falls and reactions) |
| Audio (compressed, no spoken voice): the unattributed shot, light-infantry fire, volleys, huzza, cease-fire drum pattern, alarm gun, bell | 0.3 | 0.5 | Web Audio, Opus or Ogg; no `.wav` ships |
| Mission data chunk (this script) | 0.03 | 0.03 | About 30 KB of text |
| **Total** | **about 1.3** | **about 3.2** | Inside the 2 / 5 MB averages |

### Location set #5 pack (shared with M10 and M12), M2 crop's share

| Asset | Low (MB) | High (MB) | Notes |
|---|---|---|---|
| M2 heightmap and splat (0.92 km2, 2 m grid) | 0.2 | 0.5 | MassGIS lidar, cleaned (MG 3.0, 3.6) |
| Stone-wall and post-and-rail kit | 0.1 | 0.3 | Shared with M12 |
| Spring trees (bare to budding), orchard, grass cards | 0.3 | 0.7 | Shared with M10 and M12 |
| **Crop total** | **about 0.6** | **about 1.5** | Inside the 7 / 20 MB set averages |

### From the common pack (not counted here)

Militia male-civilian base (M1, UC 9.2) and a recolour mask for farmer, `militia-minuteman` outfit with the gear layer; regimental coat mesh (M2) for the light-infantry short coat, grenadier wings and cap, officer and drummer add-ons; the Brown Bess short and long land models; the two British facing masks used here (4th blue, 10th yellow) plus the 5th green and Marines white for the mixed eight; pool faces for everyone except **Munroe, whose head is in the set #5 pack** (ADR 0012 S-11); smoke and muzzle VFX. Estabrook, Bowman, Parker, Pitcairn and Smith use pool faces with the right age and build; no portraits are involved.

## 16. Architect rulings (ADR 0012, S-15 to S-26)

1. **First Shot and the unattributed shot:** use the `playerFired` condition together with the `shot-heard` flag; play the shot with `playSound` and no `at` (non-positional). The trigger stays live, so the hold choice is real.
2. **Scripted casualties:** `casualty` actions (2 dead, 3 wounded in the first volley).
3. **Exposure rule:** owned by the engine (E-11). Section 12's figure is the acceptance target and Q-00 playtests it.
4. **Losses:** only `neighbour` has `countsAsLoss: true`; scripted casualties never count.
5. **Carry:** `follow:player` plus an assisted-walk pair (art ask). If the pair is late, the neighbour walks beside the player.
6. **Crop anchor:** the coordinate is right, at about 575 m from the west edge; MG 3.3 is corrected.
7. **Mounted officers:** `redcoat-officer` with `ActorDef.mount`, not a combined archetype.
8. and 11. **Length floor:** measured on a first play with the intro. Replays that skip it may run under 8 min.
9. **Outline changes 1 to 6:** all approved; `campaign-outline.md` M11 is updated.
10. **NPC budget:** kept. If E-11 can't hold 30 fps on Low, the 30 + 16 fallback applies on every preset and the card says so.
12. **Registry ids:** matched in MD-SLICE.
13. **Start condition:** `objective o-drum active` is fine.

## 17. Sources

New for this script (opened or searched on 2026-12-03). Everything else is cited by section from the research docs, whose own source lists give the URLs and how each was read.

| # | Source | URL | Used for | How read |
|---|---|---|---|---|
| W1 | National Park Service, Minute Man NHP, "April 19, 1775" | https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm | 4:30 warning, Bowman, "just a half mile away", Parker's drum instruction, about 40 men at Buckman's, 77 on the Green, 8 killed and 10 wounded, "a gunshot rang out from an unknown source" | Fetched |
| W2 | Lexington Historical Society, FAQ and casualty list | https://lexingtonhistory.org/faq | About 150 on the roll, about 81 present, many released after a false alarm; six light companies; the eight killed (names); ten Americans and one British soldier wounded; "Historians have not uncovered who fired the fatal first shot" | Fetched |
| W3 | National Park Service, "Prince Estabrook of Lexington" | https://www.nps.gov/people/prince-estabrook-of-lexington.htm | Enslaved from birth by Benjamin Estabrook; mustered under Parker; wounded on the Green (left shoulder); later tours; earned his freedom | Fetched |
| W4 | Boston 1775, "Mysteries of Asahel Porter" | https://boston1775.blogspot.com/2010/04/mysteries-of-asahel-porter.html | Porter as a Woburn farmer detained by the column; the escape account is partisan | Search summary only; read the page before using any detail |
| W5 | Lexington 250, "Minutemen of Lexington: Jonathan Harrington Jr." | https://lex250.org/minutemen-of-lexington-jonathan-harrington-jr/ | That the popular story of his death is embellished | Search summary only; fetch refused (403) |

Research-doc sources used by number (from `LC` Sources): 3 Coburn, 6 Pitcairn, 8 NPS timeline, 9 ABT Lexington Green, 10 Beck, 28 NPS militia page, 29 PBS British leaders, 33 Blue Hill weather. **No Wikipedia is cited.**

**Method note.** The research docs are the main base; I checked only the Lexington-specific points that earlier work flagged as unconfirmed (the eight dead, Estabrook, the numbers present). WebFetch returns summaries, so quotes came from the pages only where a short exact quote was returned; the rest are paraphrased and tagged. No git write command, no vercel command and no browser window was used.

## 18. Data notes (MD-SLICE-11)

`src/missions/data/m11-the-green.ts` (`export const M11`, id `a4-lexington-green`, order 11) is built to schema v3 (with the ADR 0012 S-49 and S-52 additions). Validator against `SLICE_REGISTRIES`: 0 errors, 0 warnings. Counts: 1 stage, 0 segments, 3 choice nodes (4 options each, plus a hesitate), 8 outcomes (3 pass, 2 fail, 3 what-if), 4 primary and 3 optional objectives, 2 fail conditions, 4 checkpoints, 4 cutscenes, 23 dialogues with 48 distinct captions, 15 actors, 4 groups, 29 triggers. Tests: `tests/unit/mission-data-m11.test.ts`. Each item below is a place where the script and the schema differ, with the choice made.

1. **Date label carries the hour.** `DateDef` has no time of day, and the runtime builds the title card from `date.label` and `place`. As in M10, the label is `April 19, 1775, about half past four in the morning`.
2. **Intro shot 4.** The script says "6 s, then hold 4 s". A shot has no hold field, so it is one 10 s shot with no `to`. The title card is the engine's.
3. **Cutscene audio.** Sounds inside a cutscene are `CutsceneDef.cues` (`at` seconds from the cutscene start, non-positional; ADR 0012 S-52). `c-intro` has the alarm gun at 2 s (`snd-alarm-gun`) and the bell at 5 s (`snd-bell-distant`), both inside shot 1 (0 to 8 s). `c-home` (14 s) has the muster drum at 1 s (`snd-drum-muster`) and four distant shots at 5, 6.5, 8.5 and 11 s (`snd-shot-distant`). Two ids were added to the registry: `snd-alarm-gun` and `snd-shot-distant`.
4. **`c-home` length.** Section 6.1 says 18 s and section 7 says 8 to 14 s. The data uses 14 s (two shots of 7 s).
5. **First-shot detection.** The script's engine flag `player-fired` is replaced by the `playerFired` condition (ADR 0012 S-15), so `tr-early-fire` is `playerFired` and `not flag shot-heard`. `raise-musket` no longer sets a `player-fired` flag; it plays `c-first-shot` and ends the mission.
6. **`tr-shot` is split in two.** Script: one list. Data: `tr-shot` sets `shot-heard`, plays `snd-shot-unseen` (no `at`, so non-positional) and `d-shot`, and starts `t-volley` 3.3 s (the length of caption 1); `tr-volley` plays `snd-volley-regulars` at `m-british-line`, orders the dispersal, runs the `casualty` actions (2 dead and 1 wounded from `g-militia-line`, `neighbour` and `estabrook` wounded), sets the objectives and starts `t-after` 6.7 s, so `t-after` still lands 10 s after the shot. The reason is that caption 2 says the regulars fire after the report, and the schema has no delay action.
7. **Cease-fire drum timing.** The sound `snd-drum-cease-fire` is played by a new trigger `tr-drum` on a 5.6 s timer (`t-drum`), so it sounds with caption 3 of `d-ceasefire` and not under Pitcairn's line.
8. **New sound id `snd-drum-muster`.** Played at `tr-a1` (before `n-drum`), positional at `z-parker-line`, so the choice card opens on a beating drum. The four proposed M11 ids (`snd-shot-unseen`, `snd-volley-regulars`, `snd-drum-cease-fire`, `snd-huzza-regulars`) are confirmed and now final. `snd-volley-regulars` is also used at the huzza volley.
9. **`o-wounded` needs the carry.** The script's completion test (`neighbour` in `z-aid`) is also true on `fall-back`, `cover` and `from-wall`, because those options send him to `m-aid` on his own, and the script's own sample runs count the objective as not done there. The data adds `flag after = carry` to the test, and the sample table in section 12 is corrected.
10. **The neighbor's death is scripted and counts (S-49).** Hesitating at A3 leaves him idle in the path of the bayonet rush. The new trigger `tr-stunned-loss` fires when `t-charge` ends and `after` is `stunned`, and runs `casualty neighbour dead` with `asLoss: true`, so the death the player's hesitation caused adds 1 to `losses` (the `casualties` metric, `maxLosses` 1). It is the only `asLoss` action in the mission; the eight historical dead never count (S-16). The trigger fires with the charge, so the death lands as the regulars reach the wall.
11. **Wardrobes are character ids.** `ActorDef` and `GroupDef` have no outfit field, so the script's "`militia-man` plus `male-civilian-farmer`" for Bowman, the elder, the sleeper and `g-roused` is the character `civilian-farmer`; the militia-uniform men are `militia-man`. Mounted officers are `redcoat-officer` plus `mount: horse-officer` (S-19).
12. **Rally orders added.** The script sends the militia to flee at the shot and then never gathers them for the roll call. `tr-march` adds `goto:m-rally` for `g-militia-line`, `g-roused`, Parker, Munroe, Estabrook, the elder, the youngster and the drummer. The neighbor is not included (he is wherever the A3 option put him).
13. **Rally and roll-call lines wait on the player.** `d-rally-roll` and `d-rally-noroll` fire on `o-rally` complete, as the script says, so they also fire if the player reaches `z-rally` early; the roll call and the ending follow them.
14. **`tr-in-line` is the `o-drum` completion action.** The script's `d-line` header names a trigger the trigger table does not have; the objective's `onComplete` already plays it.
15. **`m-british-line` needs a label.** The script gives it none; the data uses `British line` with the compass off.
16. **Spelling.** Player-visible text is American (neighbor, as elsewhere in the game); ids keep the script's `neighbour`, the flag values and the dialogue ids. The script's own prose keeps British spelling.
17. **Attested wording.** Only Pitcairn's "Soldiers, don't fire!" line carries `attested` (the Sutherland letter via Beck). The paraphrase lines (Parker's order, Revere's "do not molest them", Smith's drum) are tagged P in this script and do not claim attested wording.
18. **History Notes footer.** The 29-word "honest limits" footer line has no field in `HistoryNotesDef`; it stays in section 13 for the UI to render. The card itself (`whatHappened` plus `dramatized`) is 184 words.
19. **Map ids (S-50).** `pack` is the location set pack `set-05-lexington` and `terrain` is the crop id `set-05-lexington-m2`, shared with M10 stage 2. The mission's own unique pack carries the mission id and loads with it, so it is not named.
20. **Hold during dialogue queues.** `walk-off`, `to-wall` and the hesitate result queue `d-pitcairn-hold` right after a short line and start `t-shot` at 6 s (walk off) or 5 s (the wall and the hesitation), as the script says. The report can land inside Pitcairn's line; this is intended (the shot rings out as he shouts) and the runtime's dialogue queue decides how the captions overlap.
21. **The huzza volley is a salute fired high (MD-SLICE-12c, E-11b finding 2).** `tr-huzza` runs at alertness 1 (`tr-ceasefire` lowered it), and the engine treats a volley order below 3 as one salute fired high with no balls. That is the reading to keep. The source is Coburn's *The Battle of April 19, 1775* citing the Rev. Jonas Clarke as an eyewitness: "when they were all in marching order a volley was fired, and huzzas shouted as an expression of victory, and then they proceeded on their way" (https://archive.org/stream/battleofapril00cobu/battleofapril00cobu_djvu.txt, read in the text layer; LC 3 in the battle research doc; LC 3 also puts it as the sun rose). It is a victory volley after the fight, from a column in marching order: no source records a man hit by it, and the eight dead and ten wounded are all from the fighting before Smith came up. "Fired high" is the game's inference (a feu de joie is not described as fired in the air in the sources I read), so it is flagged G. The NPS "April 19, 1775" page and the ABT "Pre-Dawn Gloom" article, both opened, mention no huzza or victory volley, so Coburn is the only source in hand. A second huzza in the American depositions (Coburn: a mounted officer brandishes his sword and the regulars huzza before the first fire, from Thomas Fessenden's deposition) is a disputed account and is not staged; the shout the regulars gave before the volley (Revere's account in Coburn: they "give a great shout") is likewise not a separate beat.
22. **Live skirmish fire is left as is (finding 3).** See section 12, "Live fire and the militia toll". `neighbour` gains `essential: true` so a live hit cannot kill him before the scripted death at `tr-stunned-loss`; this changes nothing the player sees except that a wounded man cannot be finished by a stray ball.
23. **Officers carry no firearm in the engine (finding 4).** The engine arms an actor from the character; `redcoat-officer` and the drummers are not armed, `redcoat-light-infantry` and `militia-man` are. Light-company officers and sergeants carried fusils (WT, UC 3.3), but no source has Pitcairn, Smith or the two other mounted officers firing a weapon: Pitcairn's own letter has him ordering "on no account" to fire; the pistol shot by a mounted officer is Coburn's synthesis of American depositions and is not staged (section 11.1). So no M11 officer gets `npc.troop`. `light-sergeant` is a `redcoat-light-infantry` actor, so the engine arms him with a short Bess; he stays on `column-march` and will fire at will at alertness 3 like the men he leads, which suits a light company sergeant's fusil (UC 3.3) and Pitcairn's "scattered fire". Militia actors (`parker`, `munroe`, `estabrook`, `drummer-lexington`) are armed by character but never fire: they are `scripted` or `crowd`.


**Update 2026-12-11 (MD-16).** On the hesitation path `t-shot` is 5 s (it was 4), so `d-shot` starts after `d-froze` and `d-pitcairn-hold`.


**Update 2026-12-11 (MD-18).** `d-roll-call` has one more narrator line at the end, from the Park Service's page "Parker's Revenge: Lexington's Lost Battlefield" (opened 2026-12-11, last updated 23 November 2021): Nathan Munroe recalled fifty years later that Captain Parker, "having collected part of his company," went out to meet the regulars on their way back. The line says the page gives no count. The splitter cuts it in two, so the distinct caption count in the test is 50 (it was 48). The page is added to the History Notes sources and a limit says the hour is disputed, no source says what any one man did, and the game shows nothing of it. The page also fixes no time of day beyond "before noon", so the caption gives none. Nothing was added to play.

## 19. Walked beats added 2026-12-17 (length work)

Data: `src/missions/data/m11-the-green.ts`. Both beats are the game's (a limit in the notes says so).

- **The lookout.** After `d-line`, Parker sends the player to the east corner of the Green (`z-lookout` (118, -24) r 8, `m-watch`) to watch the Bay Road, then back to the line. `o-watch` (primary) completes when the player is back at the line, or when the order is given. Fills about 80 s of the wait for the column; nothing else waits on it.
- **The back lots.** After the company is called (`d-rally-*`), `o-collect` (primary): wake the men in the back lots (`z-sleepers`, `m-lots`) and bring them to the tavern (`z-rally`), then the roll call and the endings play. Basis: Nathan Munroe's recollection (via the Park Service) that Parker collected part of his company later in the day.
