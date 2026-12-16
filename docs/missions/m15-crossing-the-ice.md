# M15. Crossing the Ice (`a5-trenton`): mission script

> **Status:** FIRST COMPLETE PASS (MD-15a, historian-mission-designer A, 2026-12-04). Build-ready script for the fifteenth mission. It is prose and tables that map one to one onto `MissionDef` (schema v3, with the ADR 0012 additions and the ADR 0015, 0018, 0020 and 0023 fields: `boat`, `casualty`, `countsAsLoss`, `ammoAtMost`, `RoleDef.rounds`, `showCard`, `enterStage`, `switchRole`, `npc.troop`, `npc.fireAt`, `npc.breakAt`, `CaptionLine.to`). The typed file is `src/missions/data/m15-crossing-the-ice.ts` (written in MD-15c, 2026-12-09; section 17 lists where it differs from this script). Section 16 lists every place where the script and the schema or registries differ, and section 14 lists the engine features that do not exist yet.
> **Tier:** C. No Native content. The Hessian segment is a respect item (section 9), checked against the BRIEF's rule that no branch hurts a wounded or captive man.
> **Approved by:** ADR 0011 (the 24-mission list), ADR 0019 (Act V outline decisions) and the M15 sheet of `campaign-outline.md`. Choices here never change M16.
> **Primary source:** `docs/research/battles/trenton.md` (cited as **TR**, by section or by its source number). Other cites: **NW** = `naval-war.md`; **PP** = `people.md`; **TL** = `timeline.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **MG** = `maps-and-geography.md`; **OUT** = `campaign-outline.md`. I re-opened no web page for this script: every fact comes from TR, whose 20 sources (ABT, Washington Crossing Historic Park, the Journal of the American Revolution, the Trenton Historical Society, the Library of Congress) are cited by number in section 15. Where a quotation reaches me only as another writer prints it, the tag is **S**.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning                                                                                                                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **V** | Exact wording (or an exact fragment) from a source TR opened, with the quoted words in quotation marks. TR printed the quote from a letter or memoir as another writer gives it |
| **S** | Standard published wording, reported later or second-hand, or a quotation whose original TR could not open. Check before it goes on screen                                |
| **P** | Paraphrase of something a source says happened or was said, in modern English                                                                                            |
| **R** | Reconstruction: the likeliest wording per a scholar or museum, not an attested quote (none is used in this mission)                                                      |
| **I** | Invented by me to carry documented events. The History Notes say so                                                                                                      |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock                                                                          |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2): an actor id or `player`, set wherever a listener matters. **Choice tags** in the nodes (H, N, B, G): **H** = the best-scoring option (schema tone `heroic`), **N** = neutral, **B** = bad (tone `dark`, play goes on), **G** = a design frame with no source behind it. An option that is also what the record shows carries `historical: true`. A *what-if* is tone `dark` plus `endMission` to a `whatif` outcome.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the Wiederholdt sketch (LOC gm71002184, not opened) and the lidar crops are in; the script depends on relationships, not on exact positions.

**Wording rules (ADR 0021).** In the narrator's voice the dead "died" or "were killed". Contested points use neutral words ("the records do not say", "sources differ"). The Hessians are named as Hessians and as men from Hesse and other German states. No Hessian is a stage fool, and nobody is called drunk.

---

## Summary

- **Premise.** Christmas night, 25 December 1776. Washington's army is on the Pennsylvania bank of the ice-choked Delaware. Of three planned crossings only his own gets over: about 2,400 men and 18 guns, about three hours late, in a northeast storm that turns snow to sleet about eleven. The army marches about ten miles from about four in the morning, splits halfway, and reaches Trenton between eight and nine. Knox's and Hamilton's guns at the head of King and Queen Streets sweep the streets, the Virginians charge the Hessian guns, Rall is hit twice and carried into St. Michael's Church, and the Hessians fall back to an orchard east of town and surrender by about ten. About 900 are taken.
- **Roles.** You are a **private of the 3rd Virginia** (composite, male, G) in Capt. William Washington's company, who takes an oar in a Durham boat and then goes down King Street behind Lt. James Monroe. A **Hessian segment** follows **a private of the Knyphausen Regiment** (composite, G) from the first alarm to the orchard, then hands you back to the American role for the surrender and the prisoners.
- **Two stages and one segment.** Stage 1, the crossing (a ferry window, about 0.35 km2, G): the Pennsylvania slope, the gun on the ramp, one boat route across about 250 m of ice and storm, the Jersey bank. A 44 s cutscene (`c-march`) carries the ten-mile march. Stage 2, Trenton (about 0.7 km2): the Pennington Road, the high ground at the head of King and Queen Streets, the streets, St. Michael's, the Stacy Potts house, a tanyard fence, Second Street and the east orchard. The Assunpink bridges are seen at the south edge and are not walked to.
- **Four choice nodes** (3 to 4 options each, plus a hesitate result): the gun on the ramp (N1), the streets (N2), the prisoners (N3) and, in the Hessian segment, the street (N4). **Four outcomes:** one pass (Trenton Taken), two fails (killed; company broken) and one what-if (The Refusal).
- **Violence.** No branch hurts a wounded or captive Hessian, in either role. Rall's wounding and death are told, not shown, and Rall never appears as a figure on screen. The Hessian segment is a scripted walk: live fire is off in it (alertness 2) and its casualties are scripted.
- **Length.** 14 min 16 s on a first play by the beat table (section 2), inside the 12 to 15 band. The mission clock (play only) is about 10 min 40 s. The outline keeps 13; section 12.1 lists the cuts that bring it to about 12 min 45 s.
- **Not in the mission:** a kill score, any drunk Hessian, Paine's pamphlet read to the troops (TR: not documented), Washington standing in a boat or any flag in a boat (Leutze's painting is not copied), a named crosser such as Prince Whipple, a speech by Washington, Knox, Glover, Rall, Hamilton, Monroe or William Washington beyond the words TR attests, Rall or his death on screen, the Princeton and Assunpink fights as scenes, the claim that Hessians took no prisoners at the Assunpink (TR: unverified), any civilian shown at risk, and violence against a wounded, captive or helpless person (ADR 0012 S-34).

## Changes from the outline sheet (OUT, M15)

The outline sheet is the proposal; these differences are deliberate and are listed again in the report for the architect.

1. **The role is a private of the 3rd Virginia, in William Washington's company (G).** The outline says only "a Continental soldier". The Virginians are the one American unit the sources tie to a place in the fight: they charged the Hessian guns on King Street under William Washington and Monroe (JAR Monroe, TR [13]) and the Virginians fired from a tanyard fence (TR [13][14]). The player's own place in the company is invented.
2. **The player takes an oar (G).** The crossing needs something to do on the water (the boat on its spline, ADR 0015). The sources say the Marblehead crews worked the boats and put infantry in the Durhams (TR [7][11]); none puts a private at an oar. It is a device, named in the History Notes. The alternative, a passenger with no control, is in the report as a question.
3. **"Keep your place in the column through the storm" is played in Stage 2,** on the Pennington Road approach. The march itself is a cutscene (the outline's "a card and a cutscene cover the ten-mile march"), so there is no column to keep on the way there. The storm reaches the player in Stage 1 (the boat) and stays on through Stage 2.
4. **The Hessian segment is a rewind inside Stage 2,** entered by `switchRole` after the Americans have driven the Hessians from the streets, and left by a return to the main role at the orchard. So the player sees the surrender from both sides, and the prisoners scene (N3) comes after the Hessian segment, with the segment's men standing in it. The outline put the segment last.
5. **N3 wording.** "Look away" becomes "leave them to the guard" (a neutral option with nobody left to look away from). "Take a souvenir" stays as the bad option, as a keepsake from a prisoner's pocket that a sergeant orders back at once; nobody is hurt.
6. **N1 gains a fourth option, the what-if.** The outline lists "refuse the crossing (G; no source describes soldiers refusing)" as the what-if; it needs a place to start from, so N1 offers it.
7. **Hessian "run" no longer shows men who got away.** TR (uncertain row 15) says the sources do not describe them. The runner is turned back at the Assunpink by Sullivan's column, which the sources do place there (TR [3][14]); no scene rests on a man getting through.
8. **The attack hour is a range.** Sources give 8:00 or 9:00 (TR uncertain row 4); the captions say "between eight and nine" and the stage card says "about eight in the morning" (the earlier of the two, for the card only).
9. **"Stalling in the sleet" is graded by a generous time metric** (par 12 min of play, so a normal first play of about 10 min 40 s loses nothing), because the outline asks to penalise stalling only, never a late arrival.
10. **Ground.** Stage 1 is a ferry window of about 0.35 km2 (G; the outline says "a ferry window" with no size). Stage 2 is the outline's 0.7 km2. Both are set #7 crops, new numbers `m2` and `m1` (section 1; the level builder confirms them, ADR 0012 S-50).

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a5-trenton` |
| `act`, `order` | 5, 15 |
| `title` | Crossing the Ice |
| Title card (built from `date` and `place`) | **McCONKEY'S FERRY, PENNSYLVANIA, 25 DECEMBER 1776** / *About ten at night* |
| `date` | `{ start: '1776-12-25', end: '1776-12-26', label: 'December 25, 1776, about ten at night' }` |
| `place` | `{ name: "McConkey's Ferry, Pennsylvania", region: 'Delaware River', lat: 40.2965, lon: -74.8658 }` (a reference-site coordinate for the park on the Pennsylvania bank, so **G**; TR Terrain, MG 6.3) |
| `role` | `{ title: 'A private of the 3rd Virginia (composite)', sex: 'male', side: 'patriot', outfit: 'continental-worn', loadout: ['continental-musket', 'cartridge-box', 'bayonet'], rounds: 20 }` (**male, fixed**: Continental service in 1776. **20 rounds** is G, from the law's 20 (WT 2.3) and the wet-box setting; WT row 40 gives about 40 for a Continental, S. The outfit and musket ids are proposals, section 8) |
| `targetMinutes` | `[12, 15]` |
| `map` (stage `start`, "the ferry") | `pack: 'set-07-delaware'`, `terrain: 'set-07-delaware-m2'` (ADR 0012 S-50: crop number is the level builder's to confirm), `sizeMeters: [700, 500]` (0.35 km2, G), `spawn: { position: (-250, 0, 30), headingDeg: 90 }`; zones, markers and paths in 1.1 and 1.2 |
| `stages` | One: `trenton`. `map: { pack: 'set-07-delaware', terrain: 'set-07-delaware-m1', sizeMeters: [700, 1000], spawn: (-60, 0, -400) heading 160 }` (0.7 km2). `card`: `date: { start: '1776-12-26', label: 'December 26, 1776, about eight in the morning' }`, `place: { name: 'Trenton, New Jersey', region: 'Delaware River', lat: 40.2206, lon: -74.7597 }` (the lat and lon are G). `environment: { weather: 'snow', startHour: 8.0 }`. Card on screen: **TRENTON, NEW JERSEY, 26 DECEMBER 1776** / *About eight in the morning* |
| `segments` | One: `seg-hess`. `role: { title: 'A private of the Knyphausen Regiment (composite)', sex: 'male', side: 'hessian', outfit: 'hessian-musketeer', loadout: ['hessian-musket', 'cartridge-box', 'bayonet'], rounds: 30 }` (the regiment is G: no source places any regiment at any post; **30 rounds** is G). `card`: `date: { start: '1776-12-26', label: 'December 26, 1776, about eight in the morning' }`, `place: { name: 'Trenton, New Jersey', region: 'Delaware River' }`. `spawn: (-30, 0, 10)`, heading 0. Card text on screen: **A HESSIAN SOLDIER** / *Trenton, 26 December 1776, about eight in the morning* |
| `environment` | `{ startHour: 22.5, weather: 'overcast', season: 'winter' }`, no `timeScale` (time moves by `setEnvironment`, section 12.2). `overcast` is the moon-washed sky before the storm; `snow` is the stand-in for sleet (the engine has no `sleet`, section 14) |
| `intro` | `{ cutscene: 'c-intro', seconds: 60 }` |
| Location set | #7 Delaware Valley winter (crops: Trenton `m1`, the ferry window `m2`; Valley Forge and Monmouth take the later numbers). New to this mission: the ferry window, the Durham boats, the ice and the Trenton streets |
| Sensitivity tier | C (OUT). Depiction notes in section 9 |

### Weather, light, moon and season (research basis: TR "Weather, moon and light")

- **Temperature and sky on the 25th (V, TR [11]).** 29 F at 3 p.m.; sunset 4:40 p.m.; moonrise 5:31 p.m., "nearly full", giving some early light. A northeast storm at about 11 p.m. hid the moon and turned snow to sleet and hail. ABT says "howling wind and driving sleet" at the crossing and calls it a full moon (TR [1][2]); both can be true before eleven.
- **Moon (G, my own count in TR).** 98 percent lit or more on Christmas night. Not a citable figure. The game shows a dim, moon-washed sky at the river before the storm, and no moon after it.
- **The 26th.** A storm all day: McCarty called it "the worst day of sleet rain that could be" (V as quoted, TR [11]); the storm turned to rain by the afternoon (WCHP, TR [9]). Sunrise about 7:15 (G, computed in TR), so the attack came in full daylight under cloud (ABT, TR [1]). The game default is sleet and wet snow at the march and in the streets, easing to rain in the closing cutscene.
- **River.** About 300 yards wide (ABT, TR [1]); JAR gives 850 to 1,000 feet. JAR's depth and its current of 11 to 12 mph are the author's reconstruction and look too high, so no speed is used (TR). Floating ice had to be broken through along the shores, and the crews fought floes all night.
- **Wet powder (WT 6.1, row 17).** Sleet or snow multiplies the misfire rate by 2.5 (the engine's `snow` multiplier is 2.5, `musket-tuning.ts`). Washington's answer to Sullivan, "use the bayonet", is a reported line (S).

---

## 1.1 Map geography for the level team (all G)

### Stage 1, the ferry (about 0.35 km2, 700 m by 500 m)

**Crop.** The Delaware runs north to south through the middle of the crop (G: the real river bends). The Pennsylvania bank is the west, with McConkey's Ferry on it; the New Jersey bank is the east, with Johnson's Ferry. There were no docks, only sloping roads to the water (TR [11]). The river is about 275 m wide, from x = -137 to x = +137 (300 yards, ABT).

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| Pennsylvania slope (a sloping road to the water; troops waiting, carts, fires are not claimed) | box (-245, 0), size 210 by 400 | The player starts at (-250, 30). No dock. |
| The gun on the ramp (a gun in a flat ferry boat's ramp; the gun-sergeant, gunners, a limber) | (-170, 90) | `z-gun-ramp` r 9. The flat ferry boats work from here (guns and horses went in flats, TR [7][11]) |
| Boat launch (the Durham boat the player boards) | (-150, -20) | `z-boat-launch` r 8. The route `p-cross` starts here |
| Shore ice, west | circle (-105, -15), r 25 | Slow water |
| The floe field (heavy floes, mid-river west of centre) | box (-30, 0, 0), size 50 by 130 | Slow water, the mission's hardest rowing |
| Mid-river (the storm line) | circle (40, 12), r 25 | `tr-storm` fires here |
| Shore ice, east | circle (105, 22), r 25 | Slow water |
| The Jersey landing | circle (150, 30), r 12 | The route ends here; the player steps ashore |
| The Jersey bank (the army forms; the guns and horses come ashore) | box (230, 0, 30), size 160 by 300 | Knox's guns and horses land here later; the column forms at (260, 20) |

**What the crop leaves out.** The march is ten miles (ABT; WCHP gives nine to the ferry), the second ferry crossings (Cadwalader and Ewing, stopped by ice, TR [3]) and the Pennsylvania camp are off the map. The 300-yard river is the real width, not folded.

### Stage 2, Trenton (about 0.7 km2, 700 m by 1,000 m)

**Crop.** King Street (now Warren) and Queen Street (now Broad) meet on high ground at the north end, and run south through the town to the Assunpink Creek (TR [14]; the street geometry is G). The town is one-and-a-half and two-story frame houses on fenced quarter-acre lots (TR [14]). TR has no place-level terrain source for either bank; the level builder opens the Wiederholdt sketch (LOC gm71002184, 403 to the fetch tool, read only through the LOC blog [15][16]) and the Faden map before any lock.

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| The Pennington Road (the approach, from the north-north-west) | box (-45, 0, -365), size 30 by 150 | `z-road`. The column advances here; the pickets stand at `z-outpost` |
| Hessian picket (the outpost) | circle (-20, -330), r 25 | ABT: an outpost "about a mile from town"; folded to 150 m here |
| The high ground at the head of King and Queen Streets (Knox's guns; the Battle Monument stands here today) | box (0, 0, -285), size 150 by 50 | `z-head`. Hamilton and Forrest on the Pennington Road beside it (TR [4][14]) |
| King Street | box (-40, 0, -60), size 26 by 440 | About 20 m wide with fences on both sides (G) |
| Queen Street | box (40, 0, -60), size 26 by 440 | Same |
| Second Street (now State), the cross street | box (0, 0, -40), size 360 by 20 | The market was at King and Second (TR [14]) |
| The two Hessian guns, in front of Rall's headquarters | circle (-42, -170), r 12 | Two brass three-pounders (TR [13][4]); Washington reported four of six guns taken |
| The Stacy Potts house, Rall's headquarters, King Street | circle (-55, -155), r 10 | TR [14]. The house does not survive |
| St. Michael's Church (closed during the Revolution), Rall's rally point | circle (65, -95), r 15 | TR [14]. The place is **G** (the sources give no position) |
| The tanyard fence, on King Street | box (-70, 0, -205), size 4 by 40 | Virginians fired from it (JAR Monroe, TR [13][14]); the place is G |
| A shut house door, for N2 `house` | circle (-62, -120), r 4 | There are people in the cellar (TR [10]) |
| The orchard on the east side of town (the surrender ground) | circle (130, -30), r 40 | Gone today (TR [14]); folded about 60 m in from the real east edge so that it is a short walk (G) |
| The Assunpink Creek and its bridges | box (0, 0, 330), size 600 by 24 | Seen from the south end of the streets; no bridge is crossed. Count and places of the bridges are G (TR) |
| The column forms for the road back | circle (90, -110), r 20 | `z-col-form`. The ten miles to McConkey's Ferry are told, not played |
| Aid wall for a wounded Hessian | circle (-80, -100), r 8 | `z-hess-aid` |
| The Hessian line across King Street at Second | circle (-30, -20), r 14 | `z-hess-line` |
| Second Street, where the segment's company is cut off | circle (20, -35), r 14 | `z-hess-second`, N4 |

### 1.2 Zones, markers and paths (suggested ids)

Zone, marker and path ids share one namespace across the stages (schema note), so the ids below are unique.

**Stage 1 zones.** `z-pa-slope`, `z-company` circle (-250, 30) r 12, `z-gun-ramp`, `z-boat-launch`, `z-ice-w`, `z-ice-field`, `z-midriver`, `z-ice-e`, `z-nj-landing`, `z-nj-bank`, `z-column-start` circle (260, 20) r 20.

**Stage 1 markers.** `m-company` (-250, 30); `m-gun` (-170, 90); `m-flat` (-150, 100); `m-boat` (-150, -20); `m-knox` (-185, 70); `m-glover` (-160, -45); `m-ice` (-30, 0); `m-storm` (40, 12); `m-landing` (150, 30).

**Stage 1 paths.** `p-cross` (-140, 0, -20), (-70, 0, -12), (0, 0, 2), (70, 0, 16), (140, 0, 30), corridor 25 m (about 280 m of line; the player is held by the corridor, not by a wall). `p-gun-flat` (-170, 90), (-150, 100) (the flat ferry boat carrying the gun, a prop path).

**Stage 2 zones.** `z-road`, `z-outpost`, `z-head`, `z-king`, `z-queen`, `z-second`, `z-hessian-guns`, `z-potts`, `z-church`, `z-tanyard`, `z-door`, `z-orchard`, `z-assunpink`, `z-col-form`, `z-hess-aid`, `z-hess-line`, `z-hess-second`.

**Stage 2 markers.** `m-pickets` (-20, -330); `m-knox-guns` (-15, -290); `m-ham-guns` (70, -300); `m-forrest` (-90, -300); `m-hess-guns` (-42, -170); `m-potts` (-55, -155); `m-church` (65, -95); `m-orchard` (130, -30); `m-footsore` (-50, -385); `m-hess-wounded` (-35, -110); `m-hess-comrade` (10, -60); `m-door` (-62, -120); `m-assunpink` (0, 330); `m-king` (-40, -60); `m-hess-line` (-30, -20).

**Stage 2 paths.** `p-trot` (-45, -380), (-20, -330), (-30, -280), (-40, -200) (the Virginians' charge, about 190 m); `p-picket-back` (-20, -330), (-30, -285), (-45, -200); `p-hess-fall` (30, -60), (80, -45), (130, -30) (about 100 m); `p-prisoners` (130, -30), (110, -70), (90, -110).

**Sound ids (proposals for `MissionRegistries.sounds`).** Existing ids reused: `snd-oars-water`, `snd-shot-distant`, `snd-volley-regulars` (the Hessian volley), `snd-volley-bridge-militia` (the American, rename candidate `snd-volley-militia`), `snd-drum-muster`, `snd-guns-percy` (rename candidate `snd-field-gun`). New: `snd-ice-scrape`, `snd-sleet-wind`, `snd-canister`, `snd-window-break`, `snd-drum-alarm` (the Hessian alarm), `snd-drum-ground` (one drum for the surrender, `music.md`). Positional ones use `at` a marker.

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play with the intro. Fixed beats use the caption lengths in section 6 (`captionDurationMs`, speed 1). Choice time is 10 s each. The boat's pace is engine-owned (E-14, `troop-boat-m14` numbers: slow 0.7, steady 1.3, hard 2.0 m/s, hard for 60 s then 20 s at steady); the crossing figure assumes the player alternates hard and steady, rows the 50 m floe field and the two 20 m shore-ice patches at slow, and covers about 250 m of the 280 m route inside the corridor (G). March pace is engine-owned (S-29). Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze (stops the clock, S-5).

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | `c-intro`, title card inside (the Pennsylvania bank, the river, the first boats at six, the watchword) | C | 60 |
| 1a | The Pennsylvania slope, `d-slope` | P | 35 |
| N1 | The gun on the ramp | Q | 10 |
| 1b | Help with the gun, `d-gun-help` (the competent run helps) | P | 20 |
| 1c | Boarding, `d-board` | P | 20 |
| 1d | The crossing: shore ice, the floe field, the storm, `d-cross`, `d-ice`, `d-storm` | P | 200 |
| 1e | The Jersey bank, `d-landing` | P | 25 |
| 2 | `c-march`, the ten miles (44 s; captions 42.9 s) | C | 44 |
| 3 | Stage 2 card (Trenton, 26 December) | K | 4 |
| 3a | The Pennington Road, `d-road`; the footsore man (optional) | P | 55 |
| 3b | The picket and the trot, `d-picket` | P | 25 |
| 3c | The guns, `d-guns` (the charge on the Hessian guns) | P | 40 |
| N2 | The streets | Q | 10 |
| 3d | The street fight, `d-street` | P | 45 |
| 3e | The Hessians fall back; the wounded Hessian (optional) | P | 15 |
| 3f | Card: Rall hit and carried into the church | K | 4 |
| 4a | Segment card (a Hessian soldier) | K | 4 |
| 4b | The alarm, `d-hess-start` | P | 40 |
| 4c | Forming in the street, `d-hess-form` | P | 25 |
| 4d | The counterattack, `d-hess-counter`; the comrade (optional) | P | 30 |
| N4 | The street | Q | 10 |
| 4e | The orchard, `d-hess-orchard` | P | 25 |
| 5a | Return card (the orchard, about ten) | K | 4 |
| 5b | `c-surrender` | C | 24 |
| N3 | The prisoners | Q | 10 |
| 5c | The prisoners to the column | P | 40 |
| 6 | `c-end` and the end summary | C | 32 |
| | **Total** | | **856 s = 14 min 16 s** |

By category: play 640 s (stage 1 300, Pennington Road to the street fight 180, Hessian segment 120, prisoners 40), cutscene 160 s (`c-intro` 60, `c-march` 44, `c-surrender` 24, `c-end` 32; `c-refuse` is a branch), cards 16 s (Trenton 4, Rall 4, segment 4, return 4), choices 40 s. Cards hold the clock (S-32, S-5).

**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **640 s (10 min 40 s)**, a fast run that skips every optional is about 560 s, and a replay that skips the intro is about 13 min of wall time. The 8-minute floor (ADR 0011 R-B, S-22) is met with a wide margin. The one time metric (section 7) has a par above a normal run.

### 2.2 Beats in one line each

1. **Intro.** The river at dusk, the first boats, the dark.
2. **The slope.** Men, carts and guns on a sloping road to the water; the stuck gun (**N1**).
3. **The crossing.** An oar in a Durham boat; shore ice, a floe field, the storm at about eleven.
4. **The Jersey bank.** The wait in the sleet; Knox's report; the march, told in a cutscene.
5. **The Pennington Road.** The column in the storm; a footsore man; the pickets fire first; the long trot.
6. **The guns.** Knox's guns on the high ground; the charge on the Hessian guns; Washington and Monroe hit.
7. **The streets.** King Street (**N2**); the Hessians in the street; Rall carried into the church; the Hessians fall back.
8. **The other side.** A private of the Knyphausen Regiment: the alarm, the street, the counterattack, the cut-off company (**N4**), the orchard.
9. **The surrender.** Back in the American role: the orchard, the prisoners (**N3**), the column.
10. **The close.** The casualties, the next days, the mixed regiment.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 60 s, `intro.seconds` = 60)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 4 | Black, then the title card | McCONKEY'S FERRY, PENNSYLVANIA, 25 DECEMBER 1776 / About ten at night. Role line under it: *You are a private of the 3rd Virginia.* | none |
| 1 | 14 | A late afternoon on the Pennsylvania bank, 29 F | Long flat-bottomed boats pulled up on a sloping road; men standing in lines; floes on the water | i01, i02 |
| 2 | 14 | Dusk, a nearly full moon rising behind cloud | Marblehead men at the oars of the first boats; a gun and a limber at a ferry flat | i03 |
| 3 | 14 | The first boats on the black water | Floes against the hulls; the far bank unseen | i04 |
| 4 | 14 | A man in a worn coat, his face wet with sleet | The player's company in the dark, a sergeant looking at the river. Cut to play | i05 |

Control passes at `z-company` at about ten at night. Objective on screen: *Cross the Delaware with your company.* The intro's captions run 40.2 s.

Why these lines: the three planned crossings, the 2,400 men and 18 guns, the Durham boats and the flats (guns and horses in the flats, infantry in the Durhams), Glover's men at the oars and the watchword "Victory or Death" are TR [1][3][7][11] and [3][14]; the watchword is **P** (the park's page names no password, TR). The first boats left about six (TR [6][11]); the player's own turn is late in the night (G). The enlistments line is TL 5.

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 6 and `optionalTotal` is 6.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-cross` (initially active) | Cross the Delaware with your company | `m-landing` | Flag `landed` true (set when the boat reaches `z-nj-landing`) | none |
| `o-column` | Keep your place in the column | `z-road` | Flag `reached-outpost` true | flagAtLeast `stray-count` 3 (a failed objective, not a failed mission) |
| `o-attack` | Take your place in the attack | `z-head` | Player in `z-head` | none |
| `o-guns` | Help take the Hessian guns | `m-hess-guns` | Flag `guns-taken` true (set when the player reaches `z-hessian-guns`) | none |
| `o-surrender` | See the garrison surrender | `m-orchard` | Flag `surrendered` true (set after `c-surrender`) | none |
| `o-orchard` | Get to the orchard with your company (Hessian segment) | `m-orchard` | Player in `z-orchard` while flag `seg-hess` true | none |

The outline's "keep your place in the column through the storm" is `o-column`, moved to Stage 2 (change 3). The outline's "help take the Hessian guns or the garrison" is split into `o-guns` and `o-surrender`.

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-gun` | Help ferry a gun | `m-gun` | Flag `gun-across` true | Set by N1 `help` after the pull (timer `t-gun`). The guns and horses were the bottleneck (TR [11]); soldiers pushing a gun is G |
| `o-place` | Do not fall out of the column | `z-road` | all of: flag `reached-outpost`, not flagAtLeast `stray-count` 1 | A clean walk |
| `o-footsore` | Help the footsore man to the front | `m-footsore` | all of: flag `footsore-helped`, actor `footsore` in `z-outpost` | Interact; assisted walk (S-20). Many men were barefoot or in broken shoes (Washington's letter, Wilkinson; TR [11][17]); the man is a composite (G) |
| `o-hess-help` | Help a wounded Hessian out of the street | `m-hess-wounded` | all of: flag `hess-helped`, actor `hess-wounded` in `z-hess-aid` | A composite (G). The sources give 83 to 86 Hessian wounded (TR); nothing says how they were treated in the street |
| `o-prisoners` | See the prisoners to the column | `z-col-form` | all of: flag `escorting`, player in `z-col-form` | Only with N3 `escort` |
| `o-comrade` | Help your wounded comrade to the orchard (Hessian segment) | `m-hess-comrade` | all of: flag `comrade-helped`, actor `hess-comrade` in `z-orchard` | A composite (G). Set active at `tr-hess-counter` |

"Carry a sick or frozen man" in the outline becomes `o-footsore`, because the body carry is the heavier animation ask (S-33) and a man helped along a road is what Washington's and Wilkinson's words describe.

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | player dead | `o-fail-killed` | You fell at Trenton. The fight lasted about two hours. |
| `fc-broken` | all of: not flag `seg-hess`, groupDefeated `g-company` fraction 0.5 | `o-fail-broken` | Your company was broken. The Americans had about five wounded that morning. |
| what-if | N1 `refuse` | `o-wi-refuse` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6). **Player exposure** is an engine tuning target for E-11, not data (S-18); targets are in 7.5. **No fail on the river:** no source reports a boat lost or a man drowned at the crossing (TR; the park says two men died on the march of exposure), so the ice slows the boat and never sinks it, and a stalled boat only costs time. **Not a fail, on purpose:** falling out of the column three times fails `o-column`, not the mission; the Hessian segment is a scripted walk with live fire off, so the player cannot die in it.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | The intro | The Pennsylvania slope |
| `cp-board` | The boat is called | The launch, before the crossing |
| `cp-landed` | The landing | The Jersey bank |
| `cp-trenton` | Stage 2 loads | The Pennington Road |
| `cp-guns` | The picket's fire | The road, before the trot |
| `cp-street` | `o-guns` done | The head of King Street, before N2 |
| `cp-hess` | The switch to the Hessian | The Hessian quarters |
| `cp-orchard` | The return to the American role | The street, before the surrender cutscene |

﻿
---

## 4. Choice nodes (four)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (H, N, B, G as in the legend), what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* ends the mission as a discovered branch and carries no grade. No choice changes M16. Card labels are 60 characters or fewer (the longest is 51). `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`. **Every node is G in its frame:** the sources show what the armies did, not what any private chose. Where an option rests on a documented act, the row says so.

### N1. The gun on the ramp (`n-gun`, Stage 1, speaker `gun-sergeant`)

**Trigger:** `d-slope` done. **Source:** guns and horses were the bottleneck of the crossing and went in the flats (TR [7][11]); no source records soldiers lending a hand at a ramp, so **no option is `historical`** (the validator warns once, accepted as in M12 S-55). "Wait out the ice" and "refuse" are design options: no source describes either (TR choice points). The sergeant and the stuck gun are invented.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `help` "Put your shoulder to the wheel" | **H**, heroic | `d-gun-help` | `setFlag gun-help true`; `startTimer t-gun 14` (then `gun-across`, `tr-gun-across`) | +1 |
| 2 | `stay` "Stay with your company" | **N** | `d-gun-stay` | `startTimer t-boat 4` | 0 |
| 3 | `wait` "Wait on the bank until the ice clears" | **B**, G | `d-gun-wait` | `setFlag waited true`; `startTimer t-boat 25` (a short, flagged delay; the boat is called late) | -0.75 |
| 4 | `refuse` "Say you will not cross in this ice" | **what-if**, G | `d-refuse` | `cutscene c-refuse`; `endMission o-wi-refuse` | n/a |
| Hesitate | (timer) | Neutral-bad | `d-gun-hesitate` | You stand and the boat comes in: `startTimer t-boat 5` | -0.25 |

### N2. The streets (`n-streets`, Stage 2, speaker `sergeant-t`)

**Trigger:** `d-st-prompt` done; the Hessian guns are taken and the Hessians are forming in King Street. **Source:** the American columns came down the streets under the guns at the head of King and Queen (TR [4][14]); the Virginians fired from cover behind a tanyard fence (JAR Monroe, TR [13][14]; the fence's place is G); Trenton's civilians sheltered in their cellars and windows broke from the concussion (WCHP, TR [10]). **The house option is design,** and its door stays shut: nobody is hurt and nobody is shown inside.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `advance` "Go down King Street with the guns behind you" | **H**, heroic, **historical** | `d-st-advance` | `setFlag street-live true`; `startTimer t-street 8` | +1 |
| 2 | `fence` "Take the tanyard fence and fire from cover" | **N** (a sourced act, place G) | `d-st-fence` | `setFlag street-live true`; `startTimer t-street 15` | 0 |
| 3 | `house` "Run into a house to get out of the street" | **B**, G | `d-st-house` | `setFlag left-line true`; `setFlag street-live true`; `startTimer t-street 14` | -0.75 |
| Hesitate | (timer) | Neutral-bad | `d-st-hesitate` | The company carries you on: same as option 1 | -0.25 |

### N3. The prisoners (`n-prisoners`, Stage 2, speaker `sergeant-t`)

**Trigger:** the player enters `z-orchard` after `flag surrendered`. **Source:** about 900 Hessians surrendered; the prisoners, six guns and stores were marched about ten miles to McConkey's Ferry that afternoon and night (WCHP, TR [9]); 40 to 50 sick Hessians stayed in Trenton on parole (TR [10]); Rall asked Washington to treat his men humanely (THS, TL, S). The sources name no church in Trenton as a holding place and do not describe any hold-over, so the scene does not (TR). The keepsake is a design option (G); it is returned at once and nobody is hurt.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `escort` "Walk with the prisoners to the column" | **H**, heroic, **historical** | `d-pr-escort` | `setFlag escorting true`; `setObjective o-prisoners active`; `setBehavior g-prisoners follow:player`; `startTimer t-end 40` | +1 |
| 2 | `leave` "Leave them to the guard and rejoin your company" | **N** | `d-pr-leave` | `setBehavior g-prisoners column-march:p-prisoners`; `startTimer t-end 25` | 0 |
| 3 | `keepsake` "Take a keepsake from a prisoner" | **B**, G | `d-pr-souvenir` | `setFlag keepsake true`; `setBehavior g-prisoners column-march:p-prisoners`; `startTimer t-end 30` | -0.75 |
| Hesitate | (timer) | Neutral | `d-pr-hesitate` | Same as option 2 | -0.25 |

### N4. The street (`n-hessian`, Hessian segment, speaker `hess-officer`)

**Trigger:** `d-hess-prompt` done. **Source:** the garrison formed in the streets, was swept by the guns, counterattacked behind St. Michael's and fell back to the orchard, where it surrendered (THS, TR [14], [4]). The option "surrender with the company" is what the garrison did, so it is `historical`. "Hold the street as ordered" is the soldier's duty before the surrender. "Run for the creek" is G: the sources do not describe men who got away (TR uncertain 15), so the runner is turned back at the Assunpink by Sullivan's column, which the sources do place there (TR [3][14]). **No branch shows a Hessian hurt by the player.**

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `hold` "Hold the street as ordered" | **N** | `d-h-hold` | `startTimer t-h-break 6` (then `tr-h-break` sends the line back and starts `t-h-orchard`) | 0 |
| 2 | `ground` "Follow the colors and ground arms with your company" | **H**, heroic, **historical** | `d-h-ground` | `setBehavior g-seg-hess retreat:p-hess-fall`; `startTimer t-h-orchard 8` | +1 |
| 3 | `run` "Run for the creek" | **B**, G | `d-h-run` | `setFlag ran true`; `setBehavior g-seg-hess retreat:p-hess-fall`; `startTimer t-h-orchard 14` (the player is turned back at `z-assunpink` and walks to the orchard) | -0.75 |
| Hesitate | (timer) | Neutral-bad | `d-h-hesitate` | Same as option 1 | -0.25 |

**Hooks, strongest first:** N4 (the other side of the same morning, the only choice the garrison's own record can answer), N2 (the street fight, with a Virginia detail behind it), N1 (the cost of the ice), N3 (the choice the Hessian man you just played hands back to you).

---

## 5. Outcomes and the end-of-mission summary

Four outcomes, so the branch tracker reads "1 of 4 outcomes discovered" on a first pass. One is a pass, two are fails, one is a what-if. A what-if is recorded as discovered but carries no grade. There is no capped pass: every choice already moves the grade (section 7), and the one choice that could end the mission early is the what-if.

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-trenton` | pass | Trenton Taken | The mission reaches `c-end` with the player alive and the company unbroken | You crossed the ice with the army, went down King Street with the Virginians, and saw the Hessian garrison surrender. About 900 men were taken. | none |
| `o-fail-killed` | fail | Down at Trenton | `fc-killed` | You fell at Trenton. The fight lasted about two hours. | none |
| `o-fail-broken` | fail | The Company Broken | `fc-broken` | Your company broke in the street. In the real fight the Americans had about five wounded. | none |
| `o-wi-refuse` | what-if | The Refusal | N1 `refuse` | You would not cross. No record describes a soldier refusing, and the army went over without you. | none |

Every outcome is reachable: `o-wi-refuse` by `refuse`, `o-fail-killed` by `fc-killed`, `o-fail-broken` by letting the company be destroyed in the street, `o-pass-trenton` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `help` | You helped push a stuck gun up the ramp. |
| N1 `stay` | You stayed with your company while the gunners worked. |
| N1 `wait` | You waited for the ice to clear and held up your boat. |
| N1 `refuse` | You refused to cross. |
| N1 hesitate | You stood on the bank until your boat came in. |
| N2 `advance` | You went down King Street with the guns behind you. |
| N2 `fence` | You fired from behind the tanyard fence. |
| N2 `house` | You ran for a house and were turned out of the doorway. |
| N2 hesitate | You froze, and the company carried you on. |
| N3 `escort` | You walked with the prisoners to the column. |
| N3 `leave` | You left the prisoners to the guard. |
| N3 `keepsake` | You took a keepsake from a prisoner and were made to give it back. |
| N3 hesitate | You stood still, and the guard took the prisoners. |
| N4 `hold` | You held the street until the line gave way. |
| N4 `ground` | You followed the colors and grounded arms with your company. |
| N4 `run` | You ran for the creek and were turned back. |
| N4 hesitate | You stood in the street until the line went back. |

---

---

## 6. Caption script (`dialogue`)

**Conventions.**
- Captions only. There is no voice acting; each line is shown as text and drives lip and face animation, using the tone as the face preset. `narrator` is a short card line or a quoted letter, never a character.
- **Duration** (s) is the engine's rule from `src/missions/captions.ts`: `max(1.5, 0.6 + 0.06 x characters)` seconds at normal speed, no authored `durationMs`. The sums below were computed by script from the exact text.
- **Path:** **M** = main path of a competent historical run. **B** = branch, optional, or a choice result.
- **Speakers.** `player` is the composite Virginia private (shown as "You") before the switch and the composite Hessian private after it. Names the sources give: Knox, Washington, Glover, Hamilton, Forrest, Monroe, William Washington, Rall, Sullivan, Greene, Wiederholdt, Wilkinson, McCarty, Greenwood and Bauermeister appear in narrator lines only. Unnamed and invented: `sergeant-co`, `sergeant-t`, `gun-sergeant`, `boat-sergeant`, `footsore`, `hess-wounded`, `hess-prisoner`, `hess-sergeant`, `hess-officer`, `hess-comrade`. No real person speaks an invented word.
- **Spelling:** modern American, with the attested quotations keeping their own spelling ("push on at all Events", "quite bear foot").
- **German** is shown in English. The Hessian lines carry no accent and no mockery.
- **Lines kept out on purpose:** "The Hessians were drunk"; Paine's pamphlet read to the troops; "Washington stood in the boat"; any named crosser; "If I had read that at Mr. Hunt's I'd not be here" (a tradition about Rall's death, kept to the History Notes); any statement of how Rall died beyond "died of his wounds"; the Assunpink prisoners claim; "about an hour a gun" (one reconstruction, not on screen); any boat count; any speech for Washington, Knox, Glover, Hamilton, Monroe or William Washington.
- **Real people's lines.** Every quotation is a narrator line with its source named in the sentence ("Knox wrote", "Monroe wrote", "Sergeant Thomas McCarty called it"). The two reported lines are marked "is said to have" and "It is said that": Washington's "use the bayonet" (the Trust, no named source) and Rall's "Let them come" (the Trust and the park, no original found).
- **Counts:** 118 lines as scripted (119 caption parts in the data after the splitter) (main path 465.2 s of caption time, about 7 min 45 s, 129.6 s of it inside cutscenes; branch lines 112.0 s more, of which about a quarter play in one run). Tags: P 38, I 66, V 7, S 7, no R, no G in lines.

#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its 60 s. Tag **P** lines are built on the Trenton research doc (TR).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Christmas night, 1776. Washington's army stands on the Pennsylvania bank of the Delaware. Between it and the Hessians at Trenton lies a river full of ice. | neutral |  | P | 9.8 |
| 2 | M | narrator |  | The army has been driven out of New York and across New Jersey. Most enlistments end with the year. | neutral |  | P | 6.5 |
| 3 | M | narrator |  | Washington means to strike before dawn. Three crossings are planned. Only his own, about 2,400 men and 18 guns, will get over. | neutral |  | P | 8.2 |
| 4 | M | narrator |  | The men go over in long, flat-bottomed Durham boats. Guns and horses go in flat ferry boats. Colonel John Glover's Marblehead men, fishermen from Massachusetts, handle the oars. | neutral |  | P | 11.2 |
| 5 | M | narrator |  | The watchword that night is said to have been "Victory or Death." | neutral |  | P | 4.5 |

#### 1a The Pennsylvania slope (play)

**`d-slope`**. Plays at `tr-start`, when control begins, about ten at night. Objective `o-cross`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | sergeant-co | player | Keep your cartridge box under your coat. Nothing on this bank is dry. | neutral |  | I | 4.7 |
| 2 | M | player | sergeant-co | How long until our boat? | neutral |  | I | 2.0 |
| 3 | M | sergeant-co | player | When the ice lets it come in. Look at the ramp. That gun is stuck. | neutral |  | I | 4.6 |
| 4 | M | narrator |  | Guns and horses went over in the flat ferry boats and were the slowest part of the crossing. | neutral |  | P | 6.1 |
| 5 | M | narrator |  | Colonel Henry Knox ran the crossing. He later wrote to his wife, "Floating ice in the river made the labor almost incredible." | neutral |  | V | 8.2 |

#### N1 result: help with the gun (`help`)

**`d-gun-help`**. Plays on pick. Sets `gun-help`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | gun-sergeant | player | Put your shoulder to the wheel. Together now. Heave! | determined | shout | I | 3.7 |
| 2 | M | player | gun-sergeant | It's moving! | surprised |  | I | 1.5 |
| 3 | M | gun-sergeant | player | Good man. Now back to your company before they leave you. | warm |  | I | 4.0 |

#### N1 result: stay with the company (`stay`)

**`d-gun-stay`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sergeant-co | player | Stay with me. The gunners know their work. | neutral |  | I | 3.1 |

#### N1 result: wait out the ice (`wait`)

**`d-gun-wait`**. Plays on pick. The player is held on the bank for a short time (flag `waited`; the boat is called after timer `t-waited`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | sergeant-co | I'll wait here until the ice clears. | neutral |  | I | 2.8 |
| 2 | B | sergeant-co | player | It will not clear. Get in the boat when it comes, or you are left on this bank. | angry |  | I | 5.3 |

#### N1 result: refuse to cross (`refuse`, what-if)

**`d-refuse`**. Plays on pick, in `c-refuse`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | sergeant-co | I won't cross in that. | afraid |  | I | 1.9 |
| 2 | B | sergeant-co | player | Then you will answer for it. | angry |  | I | 2.3 |
| 3 | B | narrator |  | No account describes a soldier refusing to cross. The army went over. | neutral |  | P | 4.7 |

#### N1 hesitate

**`d-gun-hesitate`**. Plays when the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sergeant-co | player | Do not stand there gaping. Your boat is coming in. | neutral |  | I | 3.6 |

#### 1b Boarding (play)

**`d-board`**. Plays when the boat is called (`tr-board`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | boat-sergeant | player | In with you. Take that oar, and keep time with the man ahead. | neutral |  | I | 4.3 |
| 2 | M | player | boat-sergeant | I'm no boatman. | neutral |  | I | 1.5 |
| 3 | M | boat-sergeant | player | You will be by the far shore. Give way together! | determined | shout | I | 3.5 |
| 4 | M | narrator |  | Glover's regiment was mixed, Black and white seamen from Marblehead. The records do not name the individual men at the oars. | neutral |  | P | 8.0 |

#### 1c The crossing (play)

**`d-cross`**. Plays when the boat leaves the bank (`tr-cross`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The river is about 300 yards wide. The crews fought floating ice all night. | neutral |  | P | 5.1 |
| 2 | M | boat-sergeant | player | Easy through the ice. Pole off that cake before it takes the bow. | neutral |  | I | 4.5 |

#### 1c Mid-river ice (play, `z-ice-field`)

**`d-ice`**. Plays once when the boat enters the floe field.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | boat-sergeant | player | Slow! Fend her off, don't ram it. Slow and steady. | determined | shout | I | 3.6 |

#### 1c The storm (play)

**`d-storm`**. Plays when the boat reaches the middle of the river (`tr-storm`); the weather has changed by then.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | About eleven o'clock a northeast storm struck. Snow turned to sleet and hail, and the moon was hidden. | neutral |  | P | 6.7 |
| 2 | M | narrator |  | John Greenwood wrote that the wind "blew a perfect hurricane." | neutral |  | V | 4.3 |
| 3 | M | boat-sergeant | player | Keep her head up and pull. The far bank is close now. | determined |  | I | 3.8 |

#### 1d The Jersey bank (play)

**`d-landing`**. Plays when the player lands (`tr-landed`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | boat-sergeant | player | Ashore! Up the bank, and find your company. | neutral | shout | I | 3.2 |
| 2 | M | sergeant-co | player | Over here. Stamp your feet and keep the lock under your coat. | neutral |  | I | 4.3 |
| 3 | M | narrator |  | At two in the morning Knox reported the troops across. By three the artillery was over. The march began about four, three hours behind the plan. | neutral |  | P | 9.2 |

#### Cutscene `c-march` (the march)

**`d-march`**. Plays in `c-march`; captions run inside its 38 s. The ten miles are told, not played.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | At four in the morning the army marched for Trenton, about ten miles away. | neutral |  | P | 5.0 |
| 2 | M | narrator |  | Washington had to decide whether to go on. He wrote later that he "determined to push on at all Events." | neutral |  | S | 6.8 |
| 3 | M | narrator |  | About halfway the army split. General Sullivan took the river road. General Greene took the inland road to the north of the town. | neutral |  | P | 8.3 |
| 4 | M | narrator |  | Sullivan sent word that the powder was wet. Washington is said to have answered, "Tell General Sullivan to use the bayonet. I am resolved to take Trenton." | neutral |  | S | 9.9 |
| 5 | M | narrator |  | James Wilkinson wrote of the road "tinged here and there with blood from the feet of the men who wore broken shoes." | neutral |  | V | 7.6 |
| 6 | M | narrator |  | Sergeant Thomas McCarty called it "the worst day of sleet rain that could be." | neutral |  | V | 5.3 |

#### 2a The Pennington Road (play)

**`d-road`**. Plays at `tr-trenton-start`, when control begins in Stage 2.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | sergeant-t | player | Close up, and keep your place. We do not stop until the guns are in. | determined |  | I | 4.7 |
| 2 | M | footsore | sergeant-t | My shoes are gone, Sergeant. | exhausted |  | I | 2.3 |
| 3 | M | sergeant-t | player | Then somebody give him an arm. I want him at the front when we step off. | neutral |  | I | 4.9 |
| 4 | M | narrator |  | Washington wrote in January that many of his men were "quite bear foot." | neutral |  | V | 4.9 |

#### 2a Help the footsore man (play, `interact`)

**`d-footsore`**. Plays when the player helps him (`tr-footsore`). Objective `o-footsore`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | footsore | Lean on me. | warm |  | I | 1.5 |
| 2 | B | footsore | player | Thank you. I cannot feel my feet at all. | exhausted |  | I | 3.0 |

#### 2a Falling out of the column

**`d-stray`**. Plays when the player leaves `z-road` (a repeat trigger; the counter is `stray-count`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sergeant-t | player | Back in the road! Do you want to be left behind? | angry | shout | I | 3.5 |

#### 2b The picket and the trot (play)

**`d-picket`**. Plays when the column reaches `z-outpost` (`tr-picket`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Between eight and nine o'clock the Hessian pickets on the Pennington Road fired first. | neutral |  | P | 5.8 |
| 2 | M | sergeant-t | player | Pickets! Forward at the trot. Keep your pieces under your coats! | determined | shout | I | 4.4 |
| 3 | M | narrator |  | The Virginians went forward through the sleet at what one account calls a "long trot." | neutral |  | P | 5.8 |
| 4 | M | sergeant-t | player | The priming is wet. Fix bayonets and trust the steel. | determined | shout | P | 3.8 |

#### 2c The guns (play)

**`d-guns`**. Plays when the company reaches `z-head` (`tr-guns`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Colonel Knox's guns took the high ground where King Street and Queen Street meet. Captain Hamilton's and Captain Forrest's guns stood on the Pennington Road. | neutral |  | P | 10.0 |
| 2 | M | narrator |  | Hamilton's gunners fired round shot and canister down the packed streets. | neutral |  | P | 5.0 |
| 3 | M | sergeant-t | player | The Hessian guns, in front of the colonel's quarters! Follow Captain Washington! | determined | shout | I | 5.4 |
| 4 | M | narrator |  | Captain William Washington was hit in both hands. Lieutenant James Monroe, eighteen, took the company on. | neutral |  | P | 6.9 |
| 5 | M | narrator |  | Monroe wrote that they "rushed forward ... and put the troops around the cannon to flight, and took possession of them." | neutral |  | V | 7.8 |

#### N2 prompt (`n-streets`)

**`d-st-prompt`**. Plays at `tr-n2`, before the choice freeze.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | sergeant-t | player | King Street, straight ahead! The Hessians are forming in the road! | determined | shout | I | 4.6 |

#### N2 result: down King Street (`advance`)

**`d-st-advance`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | sergeant-t | player | Keep to the street with the guns behind us. Steady, steady. | determined |  | I | 4.1 |
| 2 | M | player | sergeant-t | Aye, Sergeant. | neutral |  | I | 1.5 |

#### N2 result: the tanyard fence (`fence`)

**`d-st-fence`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | sergeant-t | The tanyard fence. We can fire from behind it. | neutral |  | I | 3.4 |
| 2 | B | sergeant-t | player | Take it, then. Fire low, and mind your priming. | neutral |  | I | 3.4 |
| 3 | B | narrator |  | One account has Virginians firing from cover at a tanyard fence on King Street. Where the fence stood is not recorded. | neutral |  | S | 7.7 |

#### N2 result: into a house (`house`)

**`d-st-house`**. Plays on pick. The door stays shut; no one is harmed and no one is shown inside.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | sergeant-t | I'm getting out of this street. Into that house! | afraid |  | I | 3.5 |
| 2 | B | sergeant-t | player | Not that one! There are people in the cellar. Out of that doorway, and back in line. | angry | shout | I | 5.6 |
| 3 | B | narrator |  | Trenton's civilians sheltered in their cellars through the fight. | neutral |  | P | 4.5 |

#### N2 hesitate

**`d-st-hesitate`**. Plays when the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sergeant-t | player | Move, man! Down the street with the rest! | angry | shout | I | 3.1 |

#### 2d The street fight (play)

**`d-street`**. Plays at `tr-street` once the company is among the houses.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Hessians formed in the streets and were swept by the guns at the head of King Street and Queen Street. | neutral |  | P | 7.0 |
| 2 | M | sergeant-t | player | Close up! Fire by files, and low! | determined | shout | I | 2.6 |
| 3 | M | narrator |  | Knox wrote, "here succeeded a scene of war of which I had often conceived but never saw before." | neutral |  | S | 6.4 |
| 4 | M | narrator |  | Colonel Rall rallied his men behind St. Michael's Church and counterattacked. Forrest's guns and howitzers raked his regiment. | neutral |  | P | 8.2 |
| 5 | M | narrator |  | The Hessians fell back toward an orchard east of the town. | neutral |  | P | 4.1 |

#### 2e A wounded Hessian (play, `interact`)

**`d-hess-wounded`**. Plays when the player helps him (`tr-hess-help`). Objective `o-hess-help`. The man is a composite (G).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | hess-wounded | player | Water, please. Water. | pain |  | I | 1.9 |
| 2 | B | player | hess-wounded | Easy. I have you. Let's get you out of the road. | warm |  | I | 3.5 |
| 3 | B | narrator |  | More than eighty Hessians were wounded that morning. Forty to fifty sick Hessians stayed in Trenton on parole. | neutral |  | P | 7.2 |

#### 3a The alarm (Hessian segment, play)

**`d-hess-start`**. Plays at `tr-hess-start`, when the segment begins. The man is a private of the Knyphausen Regiment (composite, G). German is shown in English.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | These men have slept in their coats since 21 December. The alarm turned them out on the 22nd, the 23rd and the 25th. | neutral |  | P | 7.6 |
| 2 | M | narrator |  | Rall had asked for help. General Grant, the British commander in New Jersey, thought him alarmist and refused. | neutral |  | P | 7.2 |
| 3 | M | narrator |  | Major von Bauermeister wrote that Rall called the brigade "extremely fatigued" and "in no condition to defend the post without relief and reinforcements." | neutral |  | V | 9.8 |
| 4 | M | hess-sergeant | player | Up, up! The pickets are firing on the Pennington Road! | afraid | shout | I | 3.8 |
| 5 | M | player | hess-sergeant | Again? They told us last night it was nothing. | exhausted |  | I | 3.4 |
| 6 | M | hess-sergeant | player | This time it is not nothing. Get your piece and fall in on the street. | determined |  | I | 4.8 |

#### 3b Forming in the street (Hessian segment, play)

**`d-hess-form`**. Plays when the player reaches `z-hess-line` (`tr-hess-form`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | hess-officer | hess-sergeant | Form across the street. Dress your ranks! | determined | shout | I | 3.1 |
| 2 | M | narrator |  | American guns stood at the head of both streets, and their canister swept the road. | neutral |  | P | 5.6 |
| 3 | M | hess-comrade | player | In this sleet I cannot see where they are firing from. | afraid |  | I | 3.8 |
| 4 | M | narrator |  | It is said that Rall told his officers, "Let them come. We will go at them with the bayonet." No original source for the words has been found. | neutral |  | S | 9.1 |

#### 3c The counterattack (Hessian segment, play)

**`d-hess-counter`**. Plays at `tr-hess-counter`. Rall is not shown; he is told.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | hess-officer | hess-sergeant | We go for the guns behind the church. The powder is wet, so bayonets! | determined | shout | I | 4.7 |
| 2 | M | narrator |  | Rall's men moved to retake the guns. The American guns on the Pennington Road fired on them. | neutral |  | P | 6.1 |
| 3 | M | hess-comrade | player | I am hit! My leg! | pain |  | I | 1.6 |
| 4 | M | hess-sergeant | player | They say the colonel is hit. They are carrying him into the church. | afraid |  | I | 4.6 |

#### 3c Help the comrade (Hessian segment, `interact`)

**`d-hess-comrade`**. Plays when the player helps him (`tr-hess-comrade`). Objective `o-comrade`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | hess-comrade | Lean on my shoulder. We are going back to the orchard. | warm |  | I | 3.8 |
| 2 | B | hess-comrade | player | Thank you, friend. Leave me if they come close. | pain |  | I | 3.4 |

#### N4 prompt (`n-hessian`)

**`d-hess-prompt`**. Plays at `tr-n4`, before the choice freeze.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | hess-officer | player | We are cut off in Second Street! Hold the line, or follow the colors to the orchard! | afraid | shout | I | 5.6 |

#### N4 result: hold the street (`hold`)

**`d-h-hold`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | hess-officer | player | Hold the street! Reload and hold! | determined | shout | I | 2.6 |
| 2 | M | narrator |  | The line could not stand under the guns. It went back toward the orchard. | neutral |  | P | 5.0 |

#### N4 result: ground arms with the company (`ground`)

**`d-h-ground`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | player | hess-officer | We cannot stand here, Herr Leutnant. We will go with the colors. | sad |  | I | 4.4 |
| 2 | M | hess-officer | player | Then stay in the ranks. We go to the orchard together. | sad |  | I | 3.8 |

#### N4 result: run for the creek (`run`)

**`d-h-run`**. Plays on pick. The player runs south and is turned back at the Assunpink.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | hess-sergeant | I'm getting out of this. | afraid |  | I | 2.0 |
| 2 | B | hess-sergeant | player | Not that way! They have the creek crossing. Back to the company! | afraid | shout | I | 4.4 |
| 3 | B | narrator |  | Sullivan's column had been sent to cut off the way over the Assunpink Creek. | neutral |  | P | 5.2 |

#### N4 hesitate

**`d-h-hesitate`**. Plays when the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | hess-officer | player | Do not stand there! Hold, or follow the colors! | angry | shout | I | 3.4 |

#### 3d The orchard (Hessian segment, play)

**`d-hess-orchard`**. Plays at `tr-hess-orchard`, when the player is in `z-orchard`. The segment ends after it.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Hessians fell back to an orchard east of the town. American columns had closed in from the north and the west. | neutral |  | P | 7.4 |
| 2 | M | hess-officer | player | Ground arms. | sad |  | I | 1.5 |
| 3 | M | narrator |  | They laid down their colors. | neutral |  | P | 2.3 |
| 4 | M | player | hess-comrade | We did what we could. | sad |  | I | 1.9 |

#### Cutscene `c-surrender`

**`d-surrender`**. Plays in `c-surrender` after the return to the American role; captions run inside its 24 s.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | About nine hundred Hessians surrendered, some with their families. | neutral |  | P | 4.6 |
| 2 | M | narrator |  | Washington Crossing Historic Park and the American Battlefield Trust both say they were not drunk. They were worn out. | neutral |  | P | 7.7 |
| 3 | M | narrator |  | Rall is said to have asked Washington to treat his men humanely. | neutral |  | S | 4.4 |

#### N3 prompt (`n-prisoners`)

**`d-pr-prompt`**. Plays at `tr-n3`, before the choice freeze.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | sergeant-t | player | The prisoners go back to the ferry. They need a guard on the road. | neutral |  | I | 4.6 |

#### N3 result: escort them (`escort`)

**`d-pr-escort`**. Plays on pick. Sets `escorting`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | player | sergeant-t | I'll walk with them to the road. | neutral |  | I | 2.5 |
| 2 | M | sergeant-t | player | Keep them closed up, and give a hand to any who cannot walk. | neutral |  | I | 4.2 |
| 3 | M | narrator |  | The prisoners were marched about ten miles to McConkey's Ferry that afternoon and night, with their guns and stores. | neutral |  | P | 7.6 |

#### N3 result: leave them to the guard (`leave`)

**`d-pr-leave`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sergeant-t | player | Then fall in with the company. The guard has them. | neutral |  | I | 3.6 |

#### N3 result: take a keepsake (`keepsake`)

**`d-pr-souvenir`**. Plays on pick. A fusilier's clasp knife; nobody is hurt (G).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | hess-prisoner | I'll take this for a keepsake. | neutral |  | I | 2.4 |
| 2 | B | hess-prisoner | player | That was my father's. | sad |  | I | 1.9 |
| 3 | B | sergeant-t | player | Give it back, now. They have surrendered. | angry |  | I | 3.1 |

#### N3 hesitate

**`d-pr-hesitate`**. Plays when the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sergeant-t | player | Do not stand there. Fall in with the company. | neutral |  | I | 3.3 |

#### Cutscene `c-end`

**`d-end`**. Plays in `c-end`; captions run inside its 32 s.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Washington reported his own loss as "very trifling indeed." About five Americans were wounded. | neutral |  | S | 6.2 |
| 2 | M | narrator |  | About 22 Hessians were killed and 83 to 86 wounded. About 900 were taken. | neutral |  | P | 5.0 |
| 3 | M | narrator |  | The victory gave heart to an army whose enlistments were ending. On 2 January Washington held the Assunpink against Cornwallis, and on 3 January he fought at Princeton. | neutral |  | P | 10.7 |
| 4 | M | narrator |  | The Marblehead regiment that rowed that night had Black and white men in its ranks. No account names the men who crossed. | neutral |  | P | 7.9 |


---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one counter or flag supplies. Checked against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`).

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 25 | Primary objectives done, out of 6 | `primaryDone / primaryTotal`. `o-column` fails after three departures from the road, so a run that wanders tops out at 5 of 6 |
| `optional` | 20 | `o-gun`, `o-place`, `o-footsore`, `o-hess-help`, `o-prisoners`, `o-comrade`, out of 6 | `optionalDone / optionalTotal`. Items closed by a choice still count in the total |
| `choices` | 30 | Mean of the four nodes' `gradeWeight`, hesitations included | `choiceWeights[]`. This is where conduct is graded: the bad options are the only way to lose points for how you behave to a prisoner or a civilian door |
| `casualties` | 15 | Men of your company lost in play | `maxLosses` 2. `losses` counts deaths in play of members of `g-company` (flagged `countsAsLoss: true`). The Hessian segment's men, Washington, Monroe, `footsore`, the wounded and prisoners, and every scripted casualty never count (S-16, S-17) |
| `time` | 10 | Stalling only | `parSeconds` 720 and `maxSeconds` 1,260 of mission clock (play only). A first competent play is about 640 s, so a normal run scores full marks; only dawdling, such as 21 minutes of play, loses the whole 10 |
| `accuracy` | 0 | Not used | No kill score, as in M13 and M16: the mission measures keeping together, helping and conduct, not hits |
| `stealth` | 0 | Not used | No detection mechanic |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 25 }, { metric: 'optional', weight: 20 },
    { metric: 'choices', weight: 30 },
    { metric: 'casualties', weight: 15, maxLosses: 2 },
    { metric: 'time', weight: 10, parSeconds: 720, maxSeconds: 1260 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

**How the outline's inputs reach the grade.** Company kept together is `casualties` and `o-column`/`o-place`. Guns across is `o-gun`. Prisoners safe is `o-prisoners`, `o-hess-help` and the three bad options of N3, N2 and N4 that cost -0.75 each. Stalling in the sleet is the `time` metric with a par above a normal run, so **a late arrival is never penalised** (the attack came in daylight, historically, TR). The sleet makes no demand of the player beyond the engine's wet-powder misfires.

### 7.2 Worked examples (recomputed with the formulas in `grading.ts`, by script)

`choices` value = (mean weight + 1) / 2; `casualties` value = 1 - losses / 2; `time` value is 1 up to par and falls to 0 at the maximum; `objectives` and `optional` are ratios.

| Run | Primary | Optional | Choice weights (N1 to N4) | Losses | Mission clock | objectives / optional / choices / casualties / time | Score | Grade |
| --- | ------- | -------- | ------------------------- | ------ | ------------- | ------------------------------------------------- | ----- | ----- |
| Clean historical: all optional, no loss | 6 of 6 | 6 of 6 | +1, +1, +1, +1 | 0 | 700 s | 25 / 20 / 30 / 15 / 10 | 100 | **S** |
| Good: 4 optional, stayed with the company at N1 | 6 of 6 | 4 of 6 | 0, +1, +1, +1 | 0 | 760 s | 25 / 13.3 / 26.2 / 15 / 9.3 | 88.8 | **A** |
| Ordinary: 2 optional, one loss, neutral at every node | 6 of 6 | 2 of 6 | 0, 0, 0, 0 | 1 | 800 s | 25 / 6.7 / 15 / 7.5 / 8.5 | 62.7 | **B** |
| Wandered from the column (5 of 6), 2 optional | 5 of 6 | 2 of 6 | +1, 0, +1, +1 | 0 | 780 s | 20.8 / 6.7 / 26.2 / 15 / 8.9 | 77.6 | **A** |
| Poor conduct: waited, house, keepsake, ran | 6 of 6 | 1 of 6 | -0.75 at every node | 0 | 900 s | 25 / 3.3 / 3.8 / 15 / 6.7 | 53.8 | **C** |
| Stalling: clean choices, 21 minutes of play | 6 of 6 | 3 of 6 | +1, +1, +1, +1 | 0 | 1,300 s | 25 / 10 / 30 / 15 / 0 | 80.0 | **A** |
| Froze at every node, no optional, two losses | 5 of 6 | 0 of 6 | -0.25 at every node | 2 | 1,000 s | 20.8 / 0 / 11.2 / 0 / 4.8 | 36.9 | **D** |

All five grades are reachable. The only way to lose the S is a skipped optional, a neutral choice, a loss, or stalling beyond 12 minutes.

### 7.3 Outcome caps (schema `gradeCap`)

None. No pass has a cap (section 5).

### 7.4 Counters, flags and engine-owned values

Mission flags: `gun-help`, `gun-across`, `waited`, `storm`, `landed`, `march-done`, `stray-count` (a counter), `reached-outpost`, `footsore-helped`, `guns-taken`, `street-live`, `left-line`, `fall-done`, `hess-helped`, `seg-hess`, `ran`, `comrade-helped`, `h-orchard`, `back-main`, `surrendered`, `escorting`, `keepsake`, `n1-done`, `n2-done`, `n3-done`, `n4-done`. The flags `march-done`, `storm`, `street-live`, `left-line`, `fall-done`, `ran`, `keepsake`, `h-orchard` and `back-main` are informational: no condition reads them, and the checkpoints, the debug panel and the end summary use them. **No engine-owned flags (S-27):** the cartridge count is read through `ammoAtMost`, and falling out of the column is the one counter the script keeps (`addFlag stray-count`, `flagAtLeast`, S-37). Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `march-done`, `fall-done`, `h-orchard`, `back-main`, `waited`, `street-live`, `left-line`, `keepsake`, `ran`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: about five Americans wounded of about 2,400 (ABT; Washington: "very trifling indeed"), and about 22 Hessians killed and 83 to 86 wounded of about 1,400 to 1,500 (TR). The park says the Continental Army "lost only two men on the march" (TR [7]).

- **The crossing.** No fire. The only danger is time: a stalled boat drifts inside the corridor and costs seconds, never the mission.
- **The Pennington Road and the guns.** The player's company advances behind the pickets' first fire. Sleet multiplies the misfire rate by 2.5 for both sides (WT 6.1 row 17). A player who stays with the company and takes the guns has about a 5 percent chance of one hit and under 1 percent of dying before the street (engine tuning).
- **The street.** The Hessian line fires from `fireAt` 50 m (G) with wet priming; the American guns on the high ground do most of the work. A player who stays in the street has about a 10 percent chance of one hit and 2 percent of dying across the whole fight; a player on the fence side of King Street is a little safer. The aim is to keep the fight close to the record's one-sidedness (ABT: "decidedly one-sided").
- **The Hessian segment.** Alertness 2: volleys are salutes fired high with no balls (ADR 0020 decision 7), and the casualties are scripted. The player cannot die in it, and no Hessian is hurt by a player branch.
- **Story:** `fc-killed` becomes a knock-down and recovery.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `follow`, `flee`, `crowd`, `line-hold`, `line-advance`, `column-march`, `retreat`, `skirmish`, `scripted`, `volley-by-subdivision`, `charge-bayonet`); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** to be matched to the art and engine registries (S-25). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed (S-11, S-35): Knox, Glover, Monroe and William Washington have no close-up beyond a pool face's range. **An actor lives in one stage** (`ActorDef.stage`), so the sergeant has two ids (`sergeant-co` in Stage 1, `sergeant-t` in Stage 2).

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Stage, spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---- | ---------------------------- | --------------- | ---- | ----- |
| `sergeant-co` | A sergeant of your company | `continental-sergeant` (new art request; stand-in `militia-man`) | patriot | start, (-245, 25), 90 | `idle` | P | Composite; **essential**; armed. Speaks `d-slope`, `d-gun-*`, `d-refuse`, `d-landing` |
| `gun-sergeant` | A gun sergeant | `continental-gunner` (new; stand-in `redcoat-gunner` recolored) | patriot | start, (-172, 85), 90 | `idle` at the gun | P | Composite; **essential**; speaks N1 |
| `boat-sergeant` | The sergeant of the boat | `sailor` (a Marblehead man; mixed pool) | patriot | start, (-150, -22), 90 | `idle` in the boat | P | Composite; **essential**. A man of Glover's regiment (G); no name |
| `glover` | Col. John Glover | `sailor`, `continental-officer` (G on the look) | patriot | start, (-160, -45), 90 | `idle` | P | `historicalFigure: glover-john`; **essential**; **no speaking part** (PP: no words attested). Washington's phrase for his men, "bred to the sea", is a History Notes line |
| `knox` | Col. Henry Knox | `continental-officer` | patriot | start, (-185, 70), 90 | `idle` at the ramp | P | `historicalFigure: knox-henry`; **essential**; **no speaking part**. His one quoted line is carried by the narrator (`d-slope`, V as printed in JAR) |
| `sergeant-t` | A sergeant of your company | same as `sergeant-co` | patriot | trenton, (-55, -395), 160 | `scripted` (walks with the column) | P | The same man as `sergeant-co`; composite; **essential** |
| `footsore` | A footsore man | `continental-private`, worn (feet in rags; art ask) | patriot | trenton, (-50, -385), 160 | `follow:sergeant-t`; `follow:player` on `interact` | P | Composite, invented; **essential** (he can only be wounded, S-38); not `countsAsLoss` |
| `william-washington` | Capt. William Washington | `continental-officer` | patriot | trenton, (-45, -300), 160 | `scripted` (leads the charge; `casualty wounded` at `tr-guns-taken`) | P | `historicalFigure: washington-william`; **essential**; **no speaking part**; the ABT page does not say how he was wounded and JAR says both hands (PP, TR). Shown wounded and led aside, not in detail |
| `monroe` | Lt. James Monroe | `continental-officer` | patriot | trenton, (-50, -310), 160 | `scripted` (takes the company; `casualty wounded` after the guns) | P | `historicalFigure: monroe-james`; **essential**; **no speaking part**; aged 18, shot in the shoulder, a local doctor tied off the artery (PP, TR [13]). His wound is a stagger and a hand to the shoulder; the later presidency does not shape the scene (PP) |
| `hess-wounded` | A wounded Hessian | `hessian-musketeer` | hessian | trenton, (-35, -110), 90 | `idle` (down, wounded) | P | Composite, invented; **essential**; the player may help him (assisted walk); no branch targets or hurts him. Not `countsAsLoss` |
| `hess-prisoner` | A Hessian prisoner | `hessian-musketeer` | hessian | trenton, (130, -30), 270 | `idle` (unarmed: `npc.troop: 'unarmed'`) | P | Composite; **essential**; speaks one line (`d-pr-souvenir`) |
| `hess-sergeant` | A sergeant of the Knyphausen Regiment | `hessian-musketeer` | hessian | trenton, (-34, -22), 0 | `line-hold` with `g-hess-main` in the American scene; at the player's elbow in the segment | P | Composite; **essential**; German speech shown in English |
| `hess-officer` | A lieutenant of the Knyphausen Regiment | `hessian-officer` (new; stand-in `redcoat-officer` recolored blue) | hessian | trenton, (-30, -28), 0 | `line-hold`; leads `charge-bayonet` in the segment | P | Composite, "Leutnant" in the captions; **essential**. Wiederholdt is the model for a picket officer, "under another name" (PP): no name is borrowed |
| `hess-comrade` | A comrade of your company | `hessian-musketeer` | hessian | trenton, (10, -60), 0 | `line-hold`; wounded by `casualty` at `tr-hess-counter`; `follow:player` on `interact` | P | Composite, invented; **essential**; no loss counts |

**Not placed on purpose:** Washington, Rall, von Donop, Hamilton, Forrest, Sullivan, Greene, Wiederholdt and Abraham Hunt. They are named in narrator lines and cards only. **Rall never appears:** his rally, his wound and his death are told (section 6), so no figure is hurt on screen and no invented speech is put in his mouth. The attributed line "Let them come" is carried by the narrator as "It is said" (S).

### 8.2 Groups (`groups`)

Stage 1:

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-company-1` | Your company on the slope (10 shown) | `continental-private`, worn | `continental-musket`, `cartridge-box` | 10 | crowd | (-250, 30), 90 | `crowd:z-company`; despawned at `tr-cast` | yes |
| `g-queue` | The army waiting on the slope (20 shown of about 2,400) | same | none | 20 | crowd | (-290, -60), 90 | `crowd:z-pa-slope`; ambient | yes |
| `g-gunners` | A gun crew and the flat's men at the ramp (6 shown) | `continental-gunner` | `six-pounder` (prop) | 6 | crowd | (-172, 88), 90 | `crowd:z-gun-ramp`; `idle` | yes |
| `g-company-2` | Your company on the Jersey bank (10 shown) | same as `g-company-1` | same | 10 | crowd | (260, 20), 270 | `crowd:z-column-start`; spawned at `tr-landed` | no |
| `g-nj-column` | The army forming on the Jersey bank (24 shown) | same | `continental-musket` | 24 | column | (250, 60), 270 | `idle`; spawned at `tr-landed` | no |

Stage 2:

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-column` | The column ahead on the Pennington Road (16 shown) | `continental-private`, worn | `continental-musket`, `cartridge-box`, `bayonet` | 16 | column | (-50, -410), 160 | `column-march:p-trot`; `line-advance:m-knox-guns` at `tr-picket`. `npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 }` | yes |
| `g-company` | Your company (10 shown, of Capt. William Washington's) | same | same | 10 | line | (-55, -405), 160 | `column-march` then `line-advance:m-hess-guns` at `tr-trot`; `countsAsLoss: true`; same `npc` | yes |
| `g-pickets` | The Hessian picket (6 shown) | `hessian-musketeer` | `hessian-musket`, `bayonet` | 6 | patrol | (-20, -330), 180 | `guard:z-outpost`; `retreat:p-picket-back` at `tr-picket`. `npc: { troop: 'regular', fireAt: 40 }` | yes |
| `g-us-guns` | The American batteries at the head (12 shown, three guns: Knox, Hamilton, Forrest) | `continental-gunner` | `six-pounder` (prop, three) | 12 | crowd | (-15, -290), 180 | `idle`; scripted fire as sound and VFX (`snd-field-gun`, `snd-canister`) at `m-knox-guns`, `m-ham-guns`, `m-forrest` | yes |
| `g-hess-gun-crew` | The two Hessian guns (6 shown) | `hessian-gunner` (new; stand-in `redcoat-gunner` recolored blue) | `six-pounder` (prop, two) | 6 | crowd | (-42, -170), 0 | `idle` at the guns; `flee:m-church` at `tr-guns-taken`; `casualty wounded` (count 2) | yes |
| `g-hess-main` | The Hessian garrison in the streets (24 shown of about 1,400) | `hessian-musketeer` | `hessian-musket`, `bayonet`, `cartridge-box-36` | 24 | line | (-40, -80), 0 | `line-hold` across King Street from `tr-street`; `retreat:p-hess-fall` at `tr-fall`. `npc: { troop: 'regular', fireAt: 50, breakAt: 0.35 }` (50 m is G; `breakAt` set so the line holds until the script says) | yes |
| `g-seg-hess` | Your company in the Hessian segment (16 shown) | `hessian-musketeer` | same | 16 | line | (-30, 5), 0 | `line-hold:z-hess-line`; `charge-bayonet:m-hess-guns` at `tr-hess-counter`; `retreat:p-hess-fall` at N4. `npc: { troop: 'regular', fireAt: 50 }` | no (`tr-hess-seg`) |
| `g-seg-us` | The American column in the segment (20 shown) | `continental-private`, worn | `continental-musket`, `bayonet` | 20 | column | (-50, -280), 180 | `line-advance:m-king` at `tr-hess-form`; alertness 2 so its fire is blank | no (`tr-hess-seg`) |
| `g-prisoners` | The surrendered garrison (24 shown of about 900) | `hessian-musketeer` | none | 24 | column | (130, -30), 270 | `idle` at the orchard (unarmed: `npc.troop: 'unarmed'`); `follow:player` or `column-march:p-prisoners` at N3 | no (`tr-hess-return`) |
| `g-guard` | The American guard at the orchard (8 shown) | `continental-private`, worn | `continental-musket`, `bayonet` | 8 | line | (150, -10), 270 | `line-hold`; `column-march:p-prisoners` with the prisoners | no (`tr-hess-return`) |

- **American look.** Late 1776 and worn: a mix of coats, hunting shirts and captured British coats, the great coat and blanket, wool caps and mitts, many men with rags tied round broken shoes and a few barefoot (Washington, 5 January: "quite bear foot"; Wilkinson's blood on the road). No opened source describes coats, hats or blankets at Trenton, so the look is G from UC 5.1 (TR period details). No flag is carried.
- **Hessian look.** A blue Prussian-style coat for the Hesse-Cassel regiments, and tall brass-fronted grenadier caps in a few (UC 5.2: the Rall, Knyphausen and Lossberg regiments were known to the Americans for brass caps, **search only**; facings by regiment not obtained). **Hessian dress by regiment is a gap** (TR period details), so the first art pass is plain and the History Notes say so. Prussian-pattern muskets with bayonets (WT, G). A few women and children are with the soldiers (TR [10]): none are placed in the street, and the `g-prisoners` group has none in the first pass (the card says "some with their families").
- **Boats and ice.** The Durham boat: flat-bottomed, sharp at bow and stern, about 60 ft long (the park gives 40 to 66 ft), about 8 ft wide, holds 3 to 3.5 ft deep, 18-foot oars, iron-tipped setting poles and a stern sweep, five to seven crew, about 30 to 35 men a trip (TR period details). The flat ferry boat: 40 to 50 ft, up to 12 ft wide, hinged ramps, moved by cables, poles and ropes. Guns and horses in the flats, infantry in the Durhams. Leutze's 1851 boat and flag are not copied. **No count of boats is stated:** 16 Durhams and four or five flats (one reconstruction) or 40 to 100 Durhams (others) is unsettled (TR).
- **Head count.** Peak is the street fight: `g-company` 10 + `g-column` 16 + `g-us-guns` 12 + `g-hess-gun-crew` 6 + `g-hess-main` 24 + named and composite actors about 9 = about 77. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the Hessian line is 50 m or more away until the player is in the street, and the player stands among `g-company` (10). **The scale is about 1 in 60 for the Hessians and about 1 in 150 for the Americans;** the History Notes say the game shows far fewer men than fought. If E-11 cannot hold 30 fps on Low, the fallback (12 per line) applies and the card says so.
- **Scripted casualties.** `tr-guns-taken`: `casualty g-hess-gun-crew wounded` (count 2); `casualty william-washington wounded`; `casualty monroe wounded`. `tr-street`: `casualty g-hess-main dead` (count 4), `wounded` (count 5). `tr-hess-counter`: `casualty hess-comrade wounded`. They are scaled **up** from the record (about 22 Hessians killed in the whole fight of about 1,400) so the scene reads, and **down** for the Americans. Scripted deaths never count toward `losses`.

### 8.3 Props, horses and sounds

- **Props.** The Pennsylvania slope (a sloping road to the water, no dock, carts and limbers); the flat ferry boat with a hinged ramp and a gun (prop path `p-gun-flat`); the Durham boat with its oars and poles (the boat view, ART); drifting ice floes and shore ice (the engine's ice, section 14); the Jersey bank; the Pennington Road; Knox's guns on the high ground; two Hessian three-pounders; frame houses with fences, a tanyard fence, a shut door, St. Michael's (closed), the Stacy Potts house; the market at King and Second; an orchard (bare trees, snow); the Assunpink Creek; sleet, wet snow and gun smoke; windows that break (VFX bound to `snd-window-break`).
- **Horses.** Gun horses at the flat and on the Jersey bank as ambient props (95 to 105 horses by one estimate, TR [11]; none are ridden). No horse is a mission asset beyond props (ADR 0018 is not used).
- **Sounds.** Section 1.2 lists the ids. No spoken voice. **No music through the crossing;** a single drum (`snd-drum-ground`) for the surrender at most (`music.md`). Ice scraping on the hulls, oars, wind and sleet, the artillery on the high ground, glass breaking in the street, the Hessian drum at the alarm.

---

## 9. Depiction and respectful-handling notes

- **Violence and the toggle.** The mission has fighting: the volleys and the street. The BRIEF's **Blood and Gore toggle** (default on) governs it. On: dark stains and a small spray at close range, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse. **Neither setting** shows a close-up of a wound, a body part or any mutilation. No kill counter is shown, scored or recorded in the grade.
- **No branch hurts a wounded or captive Hessian.** The player is never offered violence against a wounded, surrendering or captive man (S-34). Wounded Hessians in the street are down and are not targets: the engine must treat a downed NPC as not targetable (section 14, item 16). The only bad option that touches a prisoner is the keepsake, and the sergeant orders it back at once.
- **Rall is told, not shown.** The narrator says that he rallied his men behind St. Michael's, led a counterattack, was hit twice and was carried into the church; a 4 s card says he died of his wounds; no figure of Rall is seen on screen. His attributed line "Let them come" is "It is said" and the caption says no original has been found (S). The warning note at Hunt's table and "If I had read that at Mr. Hunt's I'd not be here" are tradition (P): they are kept to the History Notes, because the note would have to be shown or implied as fact. Rall is a professional officer worn out by three weeks of alarms, not a stage fool (PP sensitivities): historians still argue over whether he was negligent, and JAR (2023) argues the charge is false.
- **The Hessians.** They are named as Hessians, from Hesse and other German states, many hired out by their princes, and some later stayed in America (the park cites about 23 percent of survivors, other estimates up to 40; TR [5][9]). They were not drunk: Washington Crossing Historic Park and ABT both say there is no evidence of it, and `d-surrender` says so. Their speech is German shown in English, and the segment card says "A Hessian soldier", with no mockery in any line.
- **The American army.** Cold, barefoot in places, short of men whose enlistments end with the year, and frightened by turns, but not a legend: the crossing is ugly work and no one stands in a boat holding a flag.
- **The mixed regiment.** Glover's Marblehead regiment was integrated (the park; ABT says free Black men served in it). A free Black Marbleheader may be among the crew, a composite with no name and no lines. **No individual crosser is documented, and Prince Whipple is not named** (the park cannot place him; it is unclear whether Leutze's figure is Whipple or stands for Black soldiers in general). The closing caption says so.
- **Trenton's families.** Civilians sheltered in their cellars and women, children and enslaved people were left to guard houses (WCHP, TR [10]). None is shown, and nobody breaks into a house: the `house` option fails in the doorway. Enslaved people are not played.
- **The Princeton and Assunpink fights** are card lines only. The claim that Hessians took no prisoners at the Assunpink on 2 January (Rosbrugh's death) is unverified (THS) and stays out.
- **Invented people.** The player's composite, `sergeant-co`, `sergeant-t`, `gun-sergeant`, `boat-sergeant`, `footsore`, `hess-wounded`, `hess-prisoner`, `hess-sergeant`, `hess-officer` and `hess-comrade` are not historical. The History Notes say so.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (word counts from the text below; target 200 or fewer for `whatHappened` plus `dramatized`, M12 test)

**`whatHappened`** (100 words)

> On Christmas night 1776 Washington took about 2,400 men and 18 guns across the ice-choked Delaware. Two other crossings failed because of the ice, and the army was about three hours late. It marched about ten miles through sleet and attacked the Hessian garrison at Trenton in the morning. Colonel Johann Rall, hit twice, was carried into St. Michael's Church. The Hessians fell back to an orchard east of the town and surrendered by about ten o'clock. About 900 were taken, and about five Americans were wounded. The Hessians were not drunk. They were worn out from weeks of alarms.

**`dramatized`** (five short lines, 100 words)

1. The two privates, their sergeants, officers and comrades and every spoken line are invented. Quotations are given as other writers print them.
2. No account puts a private at an oar. Glover's Marblehead men worked the boats, so the player's oar and the stuck gun are devices.
3. Rall's last hours are told, not shown. The note said to have been handed to him at a supper table is tradition.
4. The game shows about a hundred men, not thousands, and tells the ten-mile march in a cutscene.
5. No source places any Hessian regiment at any post. The segment's regiment is a guess.

**What the sources cannot settle** (`limits`, shown under its own heading)

1. The prisoners: 800, "close to 900", "almost 900", 896, 916 or 948 by source. The card says "about 900". Hessian wounded: 83 or 86. No source reconciles them; they probably differ on whether the wounded, the sick left behind and any men who got away are counted.
2. American strength: about 2,400 (American Battlefield Trust, Washington Crossing Historic Park), "2500 or three thousand" (Knox), 4,500 in one count; the park says no list of the crossers exists. The garrison: about 1,400 (the park) or 1,500 (the Trust).
3. The hour of the attack: about nine (the Trust) or eight (another account); over by about ten (Trenton Historical Society).
4. Rall's death: that night (Trenton Historical Society), within 48 hours (the park) or 27 December (a secondary note). The card says "died of his wounds".
5. The boats and the river: 16 Durham boats and four or five flat boats in one reconstruction, 40 to 100 Durham boats in others, so the game states no count. The river was about 300 yards wide (the Trust) or 850 to 1,000 feet (the Journal of the American Revolution); that article's depth and its current of 11 to 12 miles an hour are its author's reconstruction and are not used.
6. The words: "Let them come" has no original source found; "use the bayonet" is in the Trust's narrative with no named source; "push on at all Events" is quoted second-hand, because the Founders Online page was blank to the research tools; Knox's "scene of war" line is printed by the Trenton Historical Society with a bracketed word in the next sentence that the game leaves out; "Victory or Death" is the watchword (the Trust), the park names no password, and Dr. Rush is said to have seen it on a paper Washington dropped. Paine's pamphlet read to the troops is not documented and is not used.
7. The ground: no place-level terrain source exists for either bank. The Library of Congress sketch by Lt. Wiederholdt was not opened. The number and places of the Assunpink bridges and the Old Barracks' role are not in the sources opened, and the game places St. Michael's, the tanyard fence and the orchard where the level needs them.
8. Dress: no source describes American coats, hats or blankets at Trenton; Hessian dress by regiment (facings, caps, packs) is not in any page opened, and the brass caps are a search-result claim only.
9. Who fired on a Hessian outpost on the Pennington Road, and when: Ewing's men (one article), Virginians of Stephen's brigade (a reader comment) or fifty Virginians "that morning" (the Trust). The game says only that the pickets fired first.
10. The Marblehead regiment was integrated (the park). No individual crosser is documented, and Prince Whipple is not named.
11. Hessians who got away over the creek: told only in a search summary, so no scene rests on them.

**`sources`** (schema `SourceRef`: title and URL, all https, none Wikipedia)

| Title | URL |
| ----- | --- |
| American Battlefield Trust, Trenton Battle Facts and Summary | https://www.battlefields.org/learn/revolutionary-war/battles/trenton |
| American Battlefield Trust, The Ten Crucial Days: The Path to Trenton | https://www.battlefields.org/learn/articles/ten-crucial-days-path-trenton |
| American Battlefield Trust, Thunder in New Jersey: Washington's Artillery during the Ten Crucial Days | https://www.battlefields.org/learn/articles/thunder-new-jersey-washingtons-artillery-during-ten-crucial-days |
| American Battlefield Trust, Hessians Auxiliaries | https://www.battlefields.org/learn/articles/hessians-auxiliaries |
| American Battlefield Trust, Washington to Hancock, 5 January 1777 | https://battlefields.org/learn/primary-sources/our-situation-was-most-critical |
| Washington Crossing Historic Park, History | https://www.washingtoncrossingpark.org/cross-with-us/history/ |
| Washington Crossing Historic Park, Myths and Legends About the Crossing | https://www.washingtoncrossingpark.org/cross-with-us/myths/ |
| Washington Crossing Historic Park, Why Didn't the Hessians Fortify Trenton? | https://www.washingtoncrossingpark.org/hessians-fortify-trenton/ |
| Washington Crossing Historic Park, What Happened to the Captured Hessians? | https://www.washingtoncrossingpark.org/captured-hessians/ |
| Washington Crossing Historic Park, What Became of Trenton After the Battle? | https://www.washingtoncrossingpark.org/trenton-after-washington/ |
| Journal of the American Revolution, Christmas Night, 1776: How Did They Cross? | https://allthingsliberty.com/2020/12/christmas-night-1776-how-did-they-cross/ |
| Journal of the American Revolution, Johann Gottlieb Rall: Tactical Negligence or Personal Negligence at Trenton? | https://allthingsliberty.com/2023/02/johann-gottlieb-rall-tactical-negligence-or-personal-negligence-at-trenton/ |
| Journal of the American Revolution, James Monroe: Bona Fide Hero of the American Revolution | https://allthingsliberty.com/2013/01/james-monroe-bona-fide-hero-of-the-american-revolution/ |
| Trenton Historical Society, First Battle of Trenton (walking-tour script) | https://trentonhistory.org/Tour/Battles_of_Trenton_Script.pdf |

Also cited in captions or the notes but not listed on the card (the card's list is capped at fourteen, as in M12 and M13): American Battlefield Trust, Trenton (map page), https://www.battlefields.org/learn/maps/trenton-first-battle-dec-26-1776; Library of Congress Geography and Map Division blog, https://blogs.loc.gov/maps/2018/12/connecting-collections-the-battle-of-trenton-and-princeton/ (the Wiederholdt sketch, LOC gm71002184, was not opened). The data file may extend the list if the UI allows.

### 10.2 Honest limits (a "Learn more" panel under the card; the longer note)

| # | What the script does | Why it is a limit | Status |
| - | -------------------- | ----------------- | ------ |
| 1 | The player is a Virginian at an oar | The sources say Marblehead crews worked the boats and infantry rode in the Durhams (TR [7][11]); none puts a private at an oar | Design device (G) |
| 2 | The player crosses at about eleven, in the storm | The order of crossing is unknown (TR people table); the storm fell at about eleven and the crossing ran from about six to two | G |
| 3 | The ice is mid-river and at both shores | Floes had to be broken through along the shores and the crews fought floes all night (TR [11]); no source maps them | Reconstruction |
| 4 | The river is 275 m wide | ABT's 300 yards; JAR's 850 to 1,000 feet (260 to 305 m) agrees with it | Sourced, two sources |
| 5 | A stuck gun on the ramp | The guns and horses were the bottleneck (TR [11]); one reconstruction gives about an hour a gun; no source records a gun stuck or soldiers pushing | Design (G); the "about an hour" figure is not on screen |
| 6 | The march is a cutscene | About ten miles from about four (ABT; the park gives nine to the ferry); split halfway, Sullivan by the river road, Greene inland | Sourced |
| 7 | The Virginians' long trot and the charge on the guns | JAR Monroe: the Virginians advanced at a "long trot" through sleet; William Washington was hit and Monroe took over, rushed forward and took the guns (TR [13]) | Sourced, secondary; the player's place is G |
| 8 | Washington's "use the bayonet" | The Trust gives it with no named source (TR [3]) | S; the caption says "is said to have answered" |
| 9 | King Street and the tanyard fence | The streets met at the north end (THS); Virginians fired from a tanyard fence on King Street (JAR Monroe, THS) | The geometry and the fence's place are G |
| 10 | Rall behind St. Michael's, hit twice, carried in | THS [14] and ABT Thunder [4]; the place of the church is G | Told, not shown |
| 11 | The surrender in an orchard east of town | THS [14]; the orchard is gone | The place is folded 60 m in (G) |
| 12 | The Hessian segment's regiment, officer and comrade | No source places any regiment at any post; Wiederholdt is a Knyphausen officer and Dechow Knyphausen's major (TR) | Composite (G) |
| 13 | The Hessian segment's words | Alarm, order and comfort lines are invented; the one attributed Rall line is "It is said" | I |
| 14 | The segment's casualty and fire settings | Alertness 2 (blank fire) and scripted casualties protect a role whose end is the surrender | Design |
| 15 | N4 `run` turns back at the Assunpink | Sullivan's column was sent to cut off the way over the creek (TR [3][14]); men who got away are told only in a search summary | The turn-back is G |
| 16 | The prisoners' road | About ten miles to McConkey's Ferry that afternoon and night, with six guns and stores (WCHP [9]); the sources name no church in Trenton as a holding place | Sourced; the walk is shortened to the column |
| 17 | The wounded and sick | 83 to 86 Hessian wounded; 40 to 50 sick Hessians stayed in Trenton on parole (WCHP [10]); no source describes the American treatment of a man in the street | The helping is G |
| 18 | The keepsake | No source reports plunder from prisoners | Design (G) |
| 19 | Weather | Sleet and wet snow stand in for a nor'easter that turned snow to sleet and hail at about eleven; rain by afternoon (TR [9][11]); sun and moon are my computations | G for sun and moon |

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. The shared Delaware Valley kit goes in the **set #7 pack** (Trenton, Valley Forge, Monmouth: snow, fences, frame houses, winter trees). All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a5-trenton`

| Asset | Low MB | High MB | Note |
| ----- | ------ | ------- | ---- |
| Durham boat (hull, oars, poles, crew pose set; two LODs) | 0.55 | 1.2 | Flat-bottomed, about 18 m (G); one variant plus recolor |
| Flat ferry boat with a hinged ramp and a gun carriage | 0.35 | 0.8 | The six-pounder is reused from the M12 common pack |
| Ice: floes (four meshes), shore ice strips, a drift particle set | 0.3 | 0.8 | The engine ice (section 14) draws these |
| Trenton unique buildings (St. Michael's, the Stacy Potts house, a tanyard fence, a market shed) | 0.4 | 1.3 | The generic frame houses are in the set #7 pack |
| Hessian outfits (`hessian-musketeer`, `hessian-officer`, `hessian-gunner`, a grenadier cap variant) | 0.35 | 1.0 | Blue Prussian-style coats; plain until a museum check (UC gap) |
| Worn Continental kit (rag-wrapped feet, hunting-shirt and captured-coat variants, sergeant, gunner, officer) | 0.2 | 0.6 | Shares the Act IV militia body family |
| Sounds (7 new ids, section 1.2; Low 64 kbps) | 0.25 | 0.25 | Opus mono; the same files on both tiers |
| **Total (estimate)** | **2.40** | **5.95** | Over the ADR 0010 average by about 0.4 and 1.0 MB |

**If over budget:** move the Hessian outfits into an Act V common bundle shared with M17's Brunswick men (about 0.35 and 1.0 MB, G), and cut the grenadier cap variant first. That brings the unique pack to about 2.05 MB Low and 4.95 MB High.

### 11.2 Set #7 pack share (the Trenton crop `m1`, the ferry window `m2`; not counted above)

The Trenton crop (0.7 km2) reuses the Delaware Valley winter kit; the ferry window (0.35 km2) is new ground and water, a terrain heightmap with a river surface, about 1 MB Low and 2.5 MB High (G) on top of the set's average. Valley Forge (M18) shares the snow, fence and winter-tree kit; Monmouth (M19) has its own summer window (OUT).

### 11.3 Common pack (not counted here)

The musket and cartridge box, the bayonet, `six-pounder` (the Percy gun prop of M12), `sailor` and the militia and civilian pools (as M12 S-33). The Hessian and Continental outfits are new to the common pack's ART-07 queue.

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

1. `o-footsore` and its caption (`d-footsore`): about 12 s.
2. The first three narrator lines of `d-hess-start` (the sleep, Grant's refusal, Bauermeister's quotation move to the History Notes): about 18 s.
3. The last two lines of `c-march` (Wilkinson, McCarty): about 11 s.
4. Shorten the floe field from 50 m to 30 m: about 25 s.
5. `d-board` line 4 (the mixed regiment, repeated at the end): about 8 s.
6. `d-street` line 3 (Knox's "scene of war"): about 8 s.

Together about 82 s, which brings the 856 s to about 774 s (12 min 54 s). The outline keeps 13 minutes. Never cut the Hessian segment: it is the mission's second view (ADR 0011).

### 12.2 `setEnvironment` hours (weather as listed; the engine blends over the transition)

| When | `weather` | `hour` | Transition | Why |
| ---- | --------- | ------ | ---------- | --- |
| Start (play begins) | overcast | 22.5 | 1 s | Moon-washed cloud before the storm (TR) |
| `tr-cast` (the boat casts off) | snow | 23.0 | 20 s | The northeast storm: snow turning to sleet, the moon hidden (TR [11]) |
| `tr-march` (the cutscene) | snow | 4.0 | 2 s | The march begins about four (TR [3][11]) |
| Stage 2 entry | snow | 8.0 | 1 s | The attack, between eight and nine (TR) |
| `tr-hess-seg` (the segment) | snow | 7.9 | 2 s | The alarm, a little before the attack; the clock steps back six minutes |
| `tr-hess-return` | snow | 9.8 | 3 s | The surrender, about ten (TR) |
| `tr-end` (`c-end`) | rain | 14.0 | 6 s | "Easing to rain by the afternoon" (WCHP [9]) |

### 12.3 Cutscenes

| Id | Length | Content |
| -- | ------ | ------- |
| `c-intro` | 60 s | Section 3.1 |
| `c-refuse` | 8 s | The player stands on the slope and the boats go out past him; a white-out. `d-refuse` (3 lines, 8.9 s). What-if |
| `c-march` | 44 s | Stage 1's Jersey bank at four in the morning: the column steps off into sleet along the east edge, the guns after it, a long line of dark figures; no figure speaks. `d-march` (6 lines, 42.9 s); the ten miles are told, not played |
| `c-surrender` | 24 s | The orchard in sleet: the Hessians in their ranks, their arms laid down in front, a drummer, American lines closing round. `d-surrender` (3 lines, 16.7 s). A single drum (`snd-drum-ground`). No face is held on a man for longer than a second |
| `c-end` | 32 s | The column of prisoners and guns on the Pennington Road in the afternoon rain, then the river, then the dark bank at McConkey's Ferry; fade to the end summary. `d-end` (4 lines, 29.8 s) |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. A boat is boarded with `boat` and `route` (ADR 0015); the gear action sets the rowing order while the player is aboard (the player may raise it again). Scripted deaths and wounds are `casualty` actions and never count toward `losses`. **Alertness (ADR 0020 decision 7):** 0 in Stage 1, 1 on the Pennington Road, 2 when the column nears the pickets, 3 from the trot to the end of the street fight, 2 for the Hessian segment (volleys are salutes fired high with no balls), and 1 again after the return. `enterStage` holds the list until the map is loaded, so the actions after it run in Stage 2 (S-28); `switchRole` holds the same way, and a return to the main role puts the American at the place he was left (the world's `MAIN_ROLE` rule).

| id | `when` | `do` |
| -- | ------ | ---- |
| `tr-start` | objective `o-cross` active | `checkpoint cp-start`; `setAlertness 0`; `setEnvironment weather overcast, hour 22.5, 1 s`; `showMarker m-gun`; `playSound snd-ice-scrape at m-ice`; `playDialogue d-slope` |
| `tr-n1` | dialogue `d-slope` done | `startChoice n-gun` |
| `tr-gun-across` | all of: flag `gun-help`, timer `t-gun` elapsed | `setFlag gun-across true`; `hideMarker m-gun`; `startTimer t-boat 4` |
| `tr-board` | timer `t-boat` elapsed | `checkpoint cp-board`; `hideMarker m-gun`; `showMarker m-boat`; `playDialogue d-board`; `startTimer t-cast 18` |
| `tr-cast` | timer `t-cast` elapsed | `despawnGroup g-company-1`; `setEnvironment weather snow, hour 23.0, 20 s`; `boat route p-cross profile durham-m15`; `playSound snd-oars-water`; `playDialogue d-cross` |
| `tr-ice-w` | inZone `z-ice-w` | `boat gear slow`; `playSound snd-ice-scrape at m-ice` |
| `tr-ice-field` | inZone `z-ice-field` | `boat gear slow`; `playDialogue d-ice`; `playSound snd-ice-scrape at m-ice` |
| `tr-storm` | inZone `z-midriver` | `setFlag storm true`; `playSound snd-sleet-wind`; `playDialogue d-storm` |
| `tr-ice-e` | inZone `z-ice-e` | `boat gear slow` |
| `tr-landed` | inZone `z-nj-landing` | `boat leave true`; `setFlag landed true`; `spawnGroup g-company-2`; `spawnGroup g-nj-column`; `checkpoint cp-landed`; `playDialogue d-landing`; `startTimer t-march 30` |
| `tr-march` | timer `t-march` elapsed | `setEnvironment hour 4.0, 2 s`; `cutscene c-march`; then `setFlag march-done true`; `enterStage trenton`; then `checkpoint cp-trenton`; `setAlertness 1`; `setEnvironment weather snow, hour 8.0, 1 s`; `setObjective o-column active`; `setObjective o-place active`; `setObjective o-footsore active`; `showMarker m-footsore`; `playDialogue d-road` |
| `tr-stray` | all of: objective `o-column` active, not inZone `z-road` (repeat) | `addFlag stray-count 1`; `playDialogue d-stray` |
| `tr-footsore` | interact `footsore` | `setFlag footsore-helped true`; `setBehavior footsore follow:player`; `hideMarker m-footsore`; `playDialogue d-footsore` |
| `tr-picket` | inZone `z-outpost` | `checkpoint cp-guns`; `setFlag reached-outpost true`; `setAlertness 2`; `setBehavior g-pickets retreat:p-picket-back`; `setBehavior g-column line-advance:m-knox-guns`; `playSound snd-shot-distant at m-pickets`; `playDialogue d-picket`; `startTimer t-trot 21` |
| `tr-trot` | timer `t-trot` elapsed | `setAlertness 3`; `setObjective o-attack active`; `setObjective o-guns active`; `showMarker m-hess-guns`; `setBehavior g-company line-advance:m-hess-guns`; `playSound snd-field-gun at m-knox-guns`; `playSound snd-field-gun at m-ham-guns`; `playSound snd-canister at m-forrest`; `playDialogue d-guns` |
| `tr-guns-taken` | inZone `z-hessian-guns` | `setFlag guns-taken true`; `hideMarker m-hess-guns`; `checkpoint cp-street`; `setBehavior g-hess-gun-crew flee:m-church`; `casualty g-hess-gun-crew wounded` (count 2); `casualty william-washington wounded`; `casualty monroe wounded`; `playSound snd-volley-bridge-militia at m-hess-guns`; `startTimer t-n2 5` |
| `tr-n2` | timer `t-n2` elapsed | `playDialogue d-st-prompt` |
| `tr-n2b` | dialogue `d-st-prompt` done | `startChoice n-streets` |
| `tr-street` | timer `t-street` elapsed | `setAlertness 3`; `playSound snd-field-gun at m-ham-guns`; `playSound snd-canister at m-knox-guns`; `playSound snd-window-break`; `playSound snd-volley-regulars at m-king`; `casualty g-hess-main dead` (count 4); `casualty g-hess-main wounded` (count 5); `playDialogue d-street`; `startTimer t-fall 38` |
| `tr-fall` | timer `t-fall` elapsed | `setFlag fall-done true`; `setBehavior g-hess-main retreat:p-hess-fall`; `setAlertness 2`; `showCard` (St. Michael's Church, Trenton, 26 December 1776; line: "Colonel Rall is hit twice and carried into the church. He dies of his wounds."; 4 s); `setObjective o-hess-help active`; `showMarker m-hess-wounded`; `startTimer t-hess-seg 16` |
| `tr-hess-help` | interact `hess-wounded` | `setFlag hess-helped true`; `setBehavior hess-wounded follow:player`; `hideMarker m-hess-wounded`; `playDialogue d-hess-wounded` |
| `tr-hess-seg` | timer `t-hess-seg` elapsed | `checkpoint cp-hess`; `setBehavior g-company idle`; `setBehavior g-column idle`; `despawnGroup g-hess-main`; `spawnGroup g-seg-hess`; `spawnGroup g-seg-us`; `switchRole seg-hess`; then `setFlag seg-hess true`; `setAlertness 2`; `setEnvironment hour 7.9, 2 s`; `setObjective o-orchard active`; `showMarker m-hess-line`; `playSound snd-drum-alarm at m-hess-line`; `playDialogue d-hess-start` |
| `tr-hess-form` | inZone `z-hess-line` | `hideMarker m-hess-line`; `setBehavior g-seg-us line-advance:m-king`; `playSound snd-field-gun at m-knox-guns`; `playSound snd-canister at m-knox-guns`; `playDialogue d-hess-form`; `startTimer t-hess-counter 22` |
| `tr-hess-counter` | timer `t-hess-counter` elapsed | `setObjective o-comrade active`; `showMarker m-hess-comrade`; `setBehavior g-seg-hess charge-bayonet:m-hess-guns`; `casualty hess-comrade wounded`; `playDialogue d-hess-counter`; `startTimer t-n4 18` |
| `tr-comrade` | interact `hess-comrade` | `setFlag comrade-helped true`; `setBehavior hess-comrade follow:player`; `hideMarker m-hess-comrade`; `playDialogue d-hess-comrade` |
| `tr-n4` | timer `t-n4` elapsed | `playDialogue d-hess-prompt` |
| `tr-n4b` | dialogue `d-hess-prompt` done | `startChoice n-hessian` |
| `tr-h-break` | timer `t-h-break` elapsed | `setBehavior g-seg-hess retreat:p-hess-fall`; `startTimer t-h-orchard 10` |
| `tr-h-run` | choice `n-hessian` option `run` | `spawnGroup g-sullivan` (a line of six American skirmishers at the south end of Second Street, `line-hold`, blank fire at alertness 2; they close the way south, they do not shoot) |
| `tr-h-call` | timer `t-h-orchard` elapsed | `showMarker m-orchard`; `setBehavior hess-officer goto:m-orchard` |
| `tr-hess-orchard` | all of: flag `seg-hess`, inZone `z-orchard` | `setFlag h-orchard true`; `hideMarker m-orchard`; `playSound snd-drum-ground at m-orchard`; `playDialogue d-hess-orchard` |
| `tr-hess-return` | dialogue `d-hess-orchard` done | `despawnGroup g-seg-hess`; `despawnGroup g-seg-us`; `despawnGroup g-sullivan`; `spawnGroup g-prisoners`; `spawnGroup g-guard`; `switchRole main`; then `showCard` (the orchard, Trenton, 26 December 1776; line: "The garrison lays down its arms."; 4 s); `setFlag back-main true`; `setFlag seg-hess false`; `setBehavior g-company line-hold`; `setAlertness 1`; `setEnvironment hour 9.8, 3 s`; `checkpoint cp-orchard`; `cutscene c-surrender`; then `setFlag surrendered true`; `showMarker m-orchard` |
| `tr-orchard-us` | all of: flag `surrendered`, inZone `z-orchard`, not flag `n3-done` | `hideMarker m-orchard`; `playDialogue d-pr-prompt` |
| `tr-n3` | dialogue `d-pr-prompt` done | `startChoice n-prisoners` |
| `tr-end` | timer `t-end` elapsed | `setEnvironment weather rain, hour 14.0, 6 s`; `cutscene c-end`; then `endMission o-pass-trenton` |

`tr-gun-across` waits on `gun-help`, so only N1 option 1 sets `gun-across` and `o-gun`. `t-boat` is started by `tr-gun-across` (option 1) or directly by `stay`, `wait` and the hesitate result, so every route to the boat passes `tr-board`.

---

## 14. Engine features needed

Everything below was checked against `src/` and `docs/TASKS.md` on 2026-12-04 by name; "none" means no match in `src/gameplay`, `src/render`, `src/missions` or the boat profile table. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script.

| # | Feature | Why M15 needs it | Exists? | Priority | Fallback if late |
| - | ------- | ---------------- | ------- | -------- | ---------------- |
| 1 | **River ice and floes** (drifting floes, shore ice, slow water, a scrape sound, a bump when a floe is hit) | The crossing is "ice-choked"; the crews fought floes all night (TR [11]); the boat is slowed in `z-ice-w`, `z-ice-field` and `z-ice-e` | None. `boat-profiles.ts` has wave amplitude by weather and a sight table but no floe | **Needed** | Static prop floes and `boat gear slow` on entering each ice zone (as the script already does); no bump |
| 2 | **A Durham boat profile and view** (`durham-m15`: about 18 m, beam about 2.4 m, five to seven crew and 30 to 35 men, pace slower than `troop-boat-m14`) | The boat is the stage; `BOAT_PROFILE_IDS` lists only `skiff-m10` and `troop-boat-m14` (ADR 0015 item 3) | None. The registry needs one id and `PROFILE_TABLE` one entry | **Needed** | `profile: 'troop-boat-m14'` (length 8 m, stroke rates a little high) with the 18 m hull as art only |
| 3 | **A crewed boat**: the player at an oar or pole among NPC rowers and passengers; other boats crossing on routes | The crew and the passengers fill the Durham; ambient Durhams and flats on the river show the crossing was a mass movement | None. The boat view seats the player only; no NPC rides a boat | **Needed** (art plus a small engine hook) | Static crew pose set in the hull; ambient boats as props on a path (`p-gun-flat` style) |
| 4 | **Flat ferry boats with guns and horses**, a hinged ramp, moved on a cable or by poles | Guns and horses were the bottleneck (TR [7][11]); `o-gun` and the Jersey landing show it | None. Props only; no boat carries cargo | **Needed** (art and level) | A prop flat on a prop path; the gun is a prop; the pull is a timer |
| 5 | **Shared push on a heavy prop** (a gun that moves while the player holds E) | N1 `help` | None. Plain `interact` only | Nice | A timed prop move after N1 `help` (`t-gun`) |
| 6 | **Sleet and wet snow rendering** (a `sleet` weather value or a snow variant, wet surfaces, hail) | The nor'easter turned snow to sleet and hail at about eleven (TR [11]); the march was "the worst day of sleet rain" | Partial. `Weather` has `snow`, which the muskets treat as x2.5 misfires (`musket-tuning.ts`); no sleet look | **Needed** (VFX) | `snow` with a grey tint and heavier particles; the History Notes say sleet |
| 7 | **A night preset with a moon, then cloud cover and no moon** | The crossing is a night scene, moon-washed before eleven, dark after (TR) | Partial. `setEnvironment hour` and `weather` exist; moon and cloud blend under check (M13 item 7) | **Needed** (a night preset) | A flat night sky; the storm just darkens |
| 8 | **Cold: reload +20 percent and numb fingers** | WT 2.5 lists Trenton as a cold mission; the sleet is x2.5 misfires and the cold is +20 percent reloads | Comment only in `musket-tuning.ts` (the cold row has no code) | Nice | The sleet misfires alone |
| 9 | **A town fight in streets**: NPC lines forming across a street between fences and houses, stopping to re-dress, firing by files in a lane (the "street-firing" practice, WT 4.1 [45][46], S) | N2 and the street fight; the Hessians "form in the streets" (TR) | Partial. `line-hold`, `line-advance`, `retreat`, `charge-bayonet` exist; pathing around buildings and a lane-width formation are E-11c work | **Needed** (check) | Lines across an open space with fences as cover props; no street drill |
| 10 | **Field guns firing on cue** (American batteries, two Hessian pieces): round shot and canister VFX, sound and a casualty cone on a zone | Knox's and Hamilton's guns swept the streets (TR [4][14]) | None. `six-pounder` is a prop id; `snd-guns-percy` is a sound only; no ballistics (the same row as M13 item 2) | **Needed** (VFX and sound at a marker; the casualties are scripted `casualty` actions) | Sound only, a screen shake and the `casualty` actions |
| 11 | **Capturing a gun** (a prop swap bound to flag `guns-taken`, the Hessian crew flees) | "Took possession of them" (Monroe, TR [13]) | None | Nice | The crew flees and the gun is left; no swap |
| 12 | **A `surrender` behaviour**: ground arms, put hands up, put the arms down, drop the weapon prop | The Hessian garrison laid down its colors in an orchard (THS) | None. `BEHAVIORS_V1` has 21 names and no `surrender` | **Needed** | Despawn `g-hess-main` and spawn the unarmed `g-prisoners` at the orchard (what the script does); a drum and a caption mark the moment |
| 13 | **A prisoner column**: unarmed NPCs on `column-march` or `follow:player`, a guard that walks with them | N3 `escort`; the prisoners went ten miles to the ferry (WCHP [9]) | Partial. `column-march` and `follow` exist; `npc.troop: 'unarmed'` exists | Needed (check) | The group walks `column-march:p-prisoners` with no guard |
| 14 | **Downed and wounded NPCs are not targets and take no further hit from the player** | "No branch hurts a wounded or captive Hessian" (BRIEF); the wounded Hessians in the street | To check: E-11b stops a wounded NPC firing; whether the player's shots still land is not confirmed | **Needed** (check) | The wounded actors are `essential` (they can only be wounded, S-38) and are placed away from the line of fire |
| 15 | **A same-stage `switchRole` to a segment and back** (`MAIN_ROLE` returns the American to where he was left), with groups despawned and spawned between | The Hessian segment's rewind and return | Exists in `runtime.ts` and `npc-link.ts` (role changes the senses' hostility); not run across a same-stage segment | **Needed** (a test) | End the mission on the Hessian segment, as M12 does, and move N3 and the surrender cutscene before it |
| 16 | **Hessian and worn-Continental characters and outfits**: `hessian-musketeer`, `hessian-officer`, `hessian-gunner`, `continental-private`, `continental-sergeant`, `continental-gunner`, `continental-officer`, rag-wrapped feet; mixed pool heads | The cast of both roles; none exists in `SLICE_CHARACTERS` or `SLICE_OUTFITS` | None. Only `redcoat-*`, `militia-man`, civilians and `sailor` | **Needed** (art: ART-06 and ART-07) | Recolors of `redcoat-line-infantry`, `redcoat-officer` and `militia-man` |
| 17 | **Assisted walk** (E-08, S-20) for `footsore`, `hess-wounded` and `hess-comrade` | `o-footsore`, `o-hess-help`, `o-comrade`; the Hessian pairs must work for `side: 'hessian'` actors | Asked in M11 and M12 (the pair is an art ask) | **Needed** | The man walks beside the player |
| 18 | **Windows that break and a shut door** (VFX plus `snd-window-break`); cellar voices as sound only | Windows shattered by the concussion; civilians in cellars (WCHP [10]) | None | Nice | Sound only |
| 19 | **A blocking line of NPCs** (so the player cannot run through `g-sullivan`) | N4 `run` is turned back at the creek | To check whether NPC bodies block a walking player | Nice | The south edge of the crop is the limit; the caption does the rest |
| 20 | **New sound ids** (`snd-ice-scrape`, `snd-sleet-wind`, `snd-canister`, `snd-window-break`, `snd-drum-alarm`, `snd-drum-ground`; `snd-field-gun` renames `snd-guns-percy`) | Sections 1.2 and 13 | Seven new ids | Needed (audio) | Reuse `snd-oars-water`, `snd-volley-regulars` and `snd-guns-percy` |
| 21 | **Boat gear while the engine slows the boat in ice** | The data sets `gear slow` on entry, but the player can raise it; the ice must cap the pace | None (no ice) | **Needed** with item 1 | The player may row hard through the floes at no cost; the grade and the clock still count |

---

## 15. Sources used for this script

**TR sources by number** (see `docs/research/battles/trenton.md`, which opened each on 2026-12-03; I opened none again):

1. TR [1] American Battlefield Trust, Trenton Battle Facts and Summary. 2. TR [2] ABT, Trenton (map page). 3. TR [3] ABT, The Ten Crucial Days. 4. TR [4] ABT, Thunder in New Jersey. 5. TR [5] ABT, Hessians Auxiliaries. 6. TR [6] Washington Crossing Historic Park, History. 7. TR [7] WCHP, Myths and Legends. 8. TR [8] WCHP, Why Didn't the Hessians Fortify Trenton? 9. TR [9] WCHP, What Happened to the Captured Hessians? 10. TR [10] WCHP, What Became of Trenton? 11. TR [11] Journal of the American Revolution, Christmas Night, 1776: How Did They Cross? 12. TR [12] JAR, Johann Gottlieb Rall. 13. TR [13] JAR, James Monroe. 14. TR [14] Trenton Historical Society, First Battle of Trenton walking-tour script. 15. TR [15] Library of Congress Geography and Map Division blog. 16. TR [16] LOC, Wiederholdt sketch (search only). 17. TR [17] ABT, Washington to Hancock, 5 January 1777. 18. TR [18] Founders Online, Washington to Hancock, 27 December 1776 (search only).

**Other research docs read:** `naval-war.md` (the boat numbers; **it has no Delaware crossing section, so no number for the Durham boat comes from it**); `people.md` Part 5 (Washington, Knox, Hamilton) and Part 6 (Rall, von Donop, Glover, Monroe, William Washington, Wiederholdt); `timeline.md` Section 5 (the Trenton rows) and the approved-list check; `weapons-and-tactics.md` 2.5, 4.11, 6.1 (rows 17 and 40) and 7; `uniforms-and-clothing.md` 5.1 and 5.2; `maps-and-geography.md` 6.3; `campaign-outline.md` M15 and Section 5; ADR 0003, 0012, 0015, 0019, 0020, 0021 and 0023. Engine and schema read: `src/missions/schema.ts`, `src/missions/grading.ts`, `src/missions/validate.ts`, `src/missions/registries.ts`, `src/missions/data/registries.ts`, `src/gameplay/boat/boat-profiles.ts`, `src/gameplay/weapons/musket-tuning.ts`.

**Facts not in the research docs (all marked G in the script):** the player's regiment and company, the Durham boat's game dimensions and profile numbers, all coordinates and zone sizes, the positions of St. Michael's, the tanyard fence and the orchard, the Hessian segment's regiment, the 20 and 30 round counts, the keepsake and the stuck gun, the alertness settings, the wounded Hessian and the comrade. **Items still to verify before data lock (S or G):** Knox's "scene of war" sentence against the original letter; Washington's "push on at all Events" against the Founders Online page; the Monroe quotation against the JAR article's own source; the wording of "long trot" against the JAR page; the Wiederholdt sketch for the church, the fence, the orchard and the bridges; Hessian uniforms by regiment against a museum source; the position of the Durham boat's oars and poles against the park's boat.

---

## 16. Data notes and open questions (for MD-15b, `src/missions/data/m15-crossing-the-ice.ts`)

1. **Registry.** `profile: 'durham-m15'` is not in `BOAT_PROFILE_IDS` (ADR 0015 item 3, `registries.ts`); the validator will reject it. The architect adds the id with E-14's table entry, or the data uses `troop-boat-m14` (section 14, item 2). Character ids (`continental-private`, `continental-sergeant`, `continental-gunner`, `continental-officer`, `hessian-musketeer`, `hessian-officer`, `hessian-gunner`), outfit ids (`continental-worn`, `hessian-musketeer`) and items (`continental-musket`, `hessian-musket`) are proposals; none is in `SLICE_REGISTRIES`.
2. **Actors live in one stage,** so the sergeant has two ids (`sergeant-co`, `sergeant-t`); every Stage 2 caption row above uses `sergeant-t`. The segment cast (`hess-sergeant`, `hess-officer`, `hess-comrade`) stands in the Hessian line from the start of Stage 2 and is Hessian-garrison dressing during the American fight; if that reads badly, the architect may allow a second `enterStage` into the same map as a clean reset (not tested).
3. **Same-stage segment.** `tr-hess-seg` despawns and spawns groups before the switch, parks `g-company` and `g-column` on `idle`, and relies on the world returning the main character on `switchRole main`. The first build must run this once in the runtime test (section 14, item 15).
4. **`startChoice` follows `dialogueDone`** for N2 and N4 (as M13 does) and fires straight after `d-slope` for N1.
5. **`boat leave`** at `tr-landed` is the player stepping ashore at the end of `p-cross`; the `landed` flag is set in the same list, so `o-cross` completes there. The corridor is 25 m; the route is about 280 m of line.
6. **Expected validator warnings.** N1 has no `historical` option (accepted, as M12 S-55). A `boatLow` condition is not used. A Hessian `side` with a `line-hold` behaviour is not a Native camp, so no E-18 camp is needed.
7. **Lines kept out on purpose:** "Let them come" as a fact (it is `It is said` in `d-hess-form`); any speech for Washington, Knox, Glover, Rall, Hamilton, Monroe or William Washington beyond the attested words; Paine's pamphlet; "the Hessians were drunk"; any named crosser; the Rall tradition of the unread note (History Notes only); "the first Native"-type claims (none arise).
8. **Counts.** 118 caption lines (main path 465.2 s of caption time; 112.0 s more on branches). Tags: P 38, I 66, V 7, S 7, no R, no G in lines. Cutscene captions: `c-intro` 40.2, `c-march` 42.9, `c-surrender` 16.7, `c-end` 29.8 and `c-refuse` 8.9 seconds, inside their shot lengths.
9. **Open questions for the architect (recommendation in each).**
   - **Q1. The player's role.** A Virginian at an oar (this script) or a Marblehead boatman (like M14) or a passenger with no control. *Recommend the Virginian at an oar:* it uses a documented unit in the street and keeps M14 and M15 different; the oar is a flagged device.
   - **Q2. The Hessian segment's place.** A mid-stage rewind with a return (this script) or the last beat, as M12 does. *Recommend the rewind,* because the player then meets the man he has just played among the prisoners; fall back to the last-beat form if the same-stage switch fails its test.
   - **Q3. `durham-m15` in the boat registry** (ADR 0015 item 3). *Recommend adding it with the profile table's entry,* because a 60 ft Durham and an 8 m troop boat row differently; the data falls back to `troop-boat-m14`.
   - **Q4. A `surrender` behaviour.** *Recommend the spawn swap for the first build* (the group is replaced by an unarmed one) and a real behaviour only if Act VI's surrenders (M20, M23) need it.
   - **Q5. The outline's minutes.** The beat table gives 14 min 16 s; the outline says 13. *Recommend leaving 13 in the master table* (the band is 12 to 15; the trim list in 12.1 brings it to about 12 min 54 s) and letting the first playtest decide.

---

## 17. Data file notes and deviations (MD-15c, `src/missions/data/m15-crossing-the-ice.ts`, 2026-12-09)

The typed file is written, validated against `A5_REGISTRIES` in the new `src/missions/data/registries-a5.ts` (no errors; one accepted warning, "no option is marked historical" at N1, as section 4 says) and covered by `tests/unit/mission-data-m15.test.ts` (40 tests). It is listed in `unreleased.ts` and NOT exported from `data/index.ts` (ADR 0014). It has 42 dialogue groups and 118 lines (the script's count), 14 actors, 16 groups, 5 cutscenes, 8 checkpoints, 4 nodes (4, 3, 3 and 3 options), 4 outcomes, 6 primary and 6 optional objectives, grade 25/20/30/15/10 with par 720 s and maximum 1,260 s. The seven worked examples of section 7.2 are asserted in the test and come out as the table says. Where the file differs from the script above:

1. **Registries.** A new `registries-a5.ts` adds four characters (`continental-sergeant`, `hessian-musketeer`, `hessian-officer`, `hessian-gunner`), two outfits (`continental-worn`, `hessian-musketeer`), one item (`hessian-musket`) and six sounds (`snd-ice-scrape`, `snd-sleet-wind`, `snd-canister`, `snd-window-break`, `snd-drum-alarm`, `snd-drum-ground`). It reuses the Act VI ids `continental-private`, `continental-officer`, `continental-artillery` and `continental-musket` (ART-07) instead of repeating them. The gun sergeant and the gunners are `continental-artillery`, not the script's proposed `continental-gunner`. The script's `snd-field-gun` is not added: the data plays the existing `snd-guns-percy` (the rename candidate stays a candidate).
2. **TODO for E-20, not in data: the boat profile.** No `boat` action names a `profile`, as for M14 (Lead ruling). When E-20 adds `durham-m15` to `BOAT_PROFILE_IDS` and the profile table, the one boarding in `tr-cast` gains `profile: 'durham-m15'` (fallback `'troop-boat-m14'`, the Lead's call). Until then the default `skiff-m10` applies, whose paces (slow 1.0, steady 2.0, hard 3.0 m/s) are faster than the troop-boat paces the length budget of section 2 assumed (0.7, 1.3, 2.0), so the river runs shorter than the 200 s in the beat table until the profile lands.
3. **Quotations re-checked at data lock (2026-12-09).** Opened and matched: Knox, "Floating ice in the river made the labor almost incredible", Greenwood, "blew a perfect hurricane", and McCarty, "the worst day of sleet rain that could be" (Journal of the American Revolution crossing page); Monroe, "rushed forward . . . and put the troops around the cannon to flight, and took possession of them", the "long trot" and Capt. Washington "hit in both hands" (JAR Monroe page); Bauermeister's "extremely fatigued" and "in no condition to defend the post without relief and reinforcements" (JAR Rall page, from his journal); "Tell General Sullivan to use the bayonet. I am resolved to take Trenton." and the 2,400 men, 3 a.m. and 4 a.m. figures (American Battlefield Trust, Ten Crucial Days); "quite bear foot" (American Battlefield Trust, the 5 January 1777 letter page); "Let them come ... We will go at them with the bayonet" with no source named (American Battlefield Trust, Trenton page). Confirmed by search results only, because the Founders Online page read blank to the fetch tool: "determined to push on at all Events" and "Our Loss is very trifling indeed" (Washington to Hancock, 27 December 1776). Knox's "scene of war" sentence: the search results show it in a New Jersey state archives PDF and on an American Battlefield Trust primary-source page, in two slightly different forms; the Trenton Historical Society PDF was unreadable to the fetch tool, so the caption keeps the script's wording and is attested to that page as the script had it. Not found: **Wilkinson's** "tinged here and there with blood from the feet of the men who wore broken shoes". The caption in `d-march` is now an unattributed paraphrase ("Accounts of the march describe blood on the road from the feet of men in broken shoes"), and limit 6 says the wording is not given to any one writer. Washington Crossing Historic Park's "Were the Hessians drunk" page says there is no evidence of it; the American Battlefield Trust pages opened say nothing either way, so `d-surrender` line 2 now names the park alone (the script said the park and the Trust) and the card line reads "There is no evidence the Hessians were drunk".
4. **Triggers that read the segment flag.** `tr-hess-form` is `flag seg-hess` and `inZone z-hess-line`, not the zone alone, because the American walks through that zone in King Street and would start the Hessian drill early. `tr-hess-orchard` and the primary objective `o-orchard` also wait for `n4-done`, so the orchard cannot be reached before the cut-off choice (script 4, N4) has been made.
5. **Objectives that nothing in the script switched on.** `o-gun` is switched on in `tr-start`, `o-surrender` in `tr-hess-return` (after the card, before the cutscene, so the line shows only when it can be finished), `o-hess-help` in `tr-fall` and `o-comrade` in `tr-hess-counter`. Three markers are added so every objective has a compass marker: `m-road`, `m-head`, `m-col-form`. The unfinished `o-hess-help` is still active when the segment starts; whether the HUD carries it into the Hessian role is an open question below.
6. **`g-sullivan` is defined.** The script's `tr-h-run` spawns a group that section 8.2 never lists. It is six `continental-private` skirmishers at (10, 0, 80), `line-hold`, `troop: continental`, hidden until the run option, and it is despawned at `tr-hess-return`.
7. **Cutscene length.** `c-refuse` is 10 s (two shots of 5 s), not 8 s: its three lines run 8.9 s by the engine's formula. `c-march` captions come to about 41 s inside its 44 s (the Wilkinson line is shorter). `c-intro`, `c-surrender` and `c-end` are as written.
8. **Zones and paths.** `z-road` is a 76 m wide box (the script's 30 m left the spawn on its edge and put the picket outside it). `z-boat-launch` has radius 12 so the route start (10 m away) is inside it. `p-cross` is 284.7 m with a 25 m corridor. The march-scene shots, the intro's shots and every zone are blockout values.
9. **Cards.** The Rall card's date label is "December 26, 1776, in the morning" (the script gave no hour), place "St. Michael's Church, Trenton"; the return card is "about ten in the morning". The Trenton stage card and the segment card are "about eight in the morning" (the earlier of the two attack hours, for the card only).
10. **Characters.** `sergeant-co` and `sergeant-t` are both `essential`; `glover` stands as `sailor` and `knox` as `continental-officer` (looks are art's). The wounded men follow the player under the S-20 auto rule (`follow:player`) as the script says; an explicit `pair assist` (E-08c, ADR 0020 decision 11) is a one-line swap if the engine wants it.
11. **History Notes.** `whatHappened` and `dramatized` come to 199 words (the script's text ran 203 after the drunkenness line was reworded: "in the morning" and "because of the ice" were trimmed). `limits` has 12 items: the script's 11 reworded for players (no research-doc tags, no "search result" wording beyond the Rall date, which is a note someone found) plus the Virginian-at-an-oar limit. `sources` has 16, the script's 14 plus Founders Online (Washington to Hancock) and the park's drunkenness page; no UI cap applies to the list. Fourteen caption lines carry `attested`.
12. **Native content.** None. The test asserts no Native actor, group, camp or word.
13. **Surrender.** The garrison is the spawn swap ADR 0019 ruled. E-21a has since built a `surrender` behaviour (`surrender:m-orchard`), which could replace the swap in `tr-hess-return` with `behave('g-seg-hess' ...)` equivalents; the Lead decides, because the swap is what the script, the History Notes and this test describe.

**Engine needs unchanged (section 14; E-20).** The `durham-m15` profile and the E-20 runtime test of a same-stage `switchRole` to `seg-hess` and back to the main role (with groups despawned and spawned between, section 13 `tr-hess-seg` and `tr-hess-return`); a crewed Durham with ambient boats and flat ferries; river ice that caps the boat pace in `z-ice-w`, `z-ice-field` and `z-ice-e`; a sleet look; the lane-width street fight; field-gun VFX at markers; windows that break; assisted walk for `side: 'hessian'` actors; downed NPCs that are not targets; NPC bodies that stop a walking player (`g-sullivan`). Fallbacks are in the section 14 table.

**Questions.** None for the user. For the architect: (a) does `tr-cast` name `profile: 'durham-m15'` when E-20 lands it, or `'troop-boat-m14'` until then (item 2); (b) keep the `n4-done` gate on the orchard (item 4); (c) should an unfinished `o-hess-help` leave the HUD when the segment starts (item 5); (d) swap in the `surrender` behaviour now that E-21a has it, or keep the spawn swap (item 13); (e) accept "push on at all Events", "very trifling indeed" and Knox's "scene of war" line as search-confirmed only until the Founders Online and Trenton Historical Society pages can be read.

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N1 `help` (shoulder to the wheel) is now marked `historical` as the likeliest reading; the accepted warning is gone and a limit says no source records it. The game does not say the act happened.


**Update 2026-12-11 (MD-16).** `t-cast` 16 to 18 s, `t-trot` 14 to 21 s, `t-n4` 14 to 18 s, and `t-street` 8 to 15 s (fence) and 10 to 14 s (house), so each caption starts after the one before it ends.
