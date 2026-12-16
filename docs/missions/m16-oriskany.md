# M16. Oriskany (`a5-oriskany`): mission script

> **Status:** FIRST COMPLETE PASS (MD-16a, historian-mission-designer B, 2026-12-04); REVISED in MD-16b (2026-12-07): Old Smoke and Cornplanter are visible named NPCs (ADR 0019 D-40, confirmed 2026-12-07), the CREDITS Native rows are added, the "by 1846" sentence follows the NPS article, and the status of every row in section 11 is updated. Build-ready script for the sixteenth mission. It is prose and tables that map one to one onto `MissionDef` (schema v3 with the ADR 0012, 0020 and 0023 fields: `casualty`, `countsAsLoss`, `ammoAtMost`, `RoleDef.rounds`, `RoleDef.camp`, `GroupDef.camp`, `ActorDef.camp`, `showCard`, `npc.troop`, `npc.fireAt`, `npc.breakAt`, `CaptionLine.to`). The typed file is `src/missions/data/m16-oriskany.ts` (written in MD-16c, 2026-12-09; section 17 lists where it differs from this script, including the quotation fixes). Section 15 lists the engine features that do not exist yet; section 16 lists the CREDITS rows (added or widened in MD-16b) and the open questions, now resolved.
> **Tier A, the whole mission.** The architect checks this script line by line against `native-nations.md` (Parts 2 and 4) and ADR 0022 before any build (ADR 0011 D-14). Section 11 is the checklist: every Native line in the doc, the source it rests on and the CREDITS row that carries it. No nation reviewed this script, and the game never says or implies that one did.
> **Approved by:** ADR 0011 (the 24-mission list), ADR 0019 D-40 (no Seneca or Mohawk segment), ADR 0020 decision 10 (`camp`), ADR 0022 (the R-26 source-handling rulings) and the M16 sheet of `campaign-outline.md`. Choices here never change M17.
> **Primary source:** `docs/research/battles/oriskany.md` (cited as **OR**, by section or by the source number in its list). Other cites: **NN** = `native-nations.md`; **PP** = `people.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **MG** = `maps-and-geography.md`; **TL** = `timeline.md`; **OUT** = `campaign-outline.md`. I opened one web page for this script because a fact was missing: the NPS "Siege 1777: The Garrison of Fort Schuyler" article, for what it says about the Oneida messenger (OR source 6, re-opened 2026-12-04; recorded in section 14 and in my journal, and to be added to `oriskany.md` by the architect). Everything else comes from OR, NN and PP.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning                                                                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **V** | Exact wording (or an exact fragment) from a source OR opened, in quotation marks, with an `attested` ref in the data                     |
| **S** | Standard published wording, reported later or from one secondary source. Check before it goes on screen                                  |
| **P** | Paraphrase of something a source says happened or was said, in modern English                                                            |
| **R** | Reconstruction (none is used in this mission)                                                                                            |
| **I** | Invented by me to carry documented events. The History Notes say so. **No Native person ever speaks an I line.**                         |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock                                          |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'`. **`To`** is `CaptionLine.to` (ADR 0023 decision 2): an actor id or `player`. **Choice tags** map onto the schema as in M11 to M13: *historical* = `historical: true`; *neutral* = tone `neutral`; *bad* = tone `dark`, play goes on; *what-if* = tone `dark` plus `endMission` to a `whatif` outcome; the schema's `heroic` tone marks the options that score best.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the NHL form (NRIS 66000558) and the New York State Parks site plan have been read; the script depends on relationships, not on exact positions. The column marches **west**, from Fort Dayton toward the fort, so the near rim of the ravine is its east rim.

**Wording rules (ADR 0021, ADR 0022, NN 2.1 to 2.5).**
- In the narrator's voice the dead "died" or "were killed". Contested points use neutral words ("the sources differ", "the records do not say").
- Native people are named by nation and by name where a source names them. No caption calls any group "the Indians". The words "savage", "brave", "warpath", "war whoop", "Tory Indians" never appear (NN 2.3 and 2.4). Loyalist and Patriot are the game's words, not "Tory" and "Rebel" (except inside the attributed insult in `d-camp`, which the sources record).
- **No Native person speaks.** Not Han Yerry, not Tyonajanegen, not Old Smoke, Cornplanter, Brant, Thaonawyuthe or Molly Brant, and not either player-segment role. Where a Native person has no recorded words, the narrator tells what a source records they did, attributed. Native-language lines do not occur, so no tag like "[in Mohawk]" is needed.
- A nation's self-name never appears on a card or in a caption. It may appear in a Codex entry, attributed to the nation or to NMAI (section 10.4).
- A member-authored essay hosted on a nation's site is labelled as the member's own work. This mission uses none.
- Where sources differ, each is named (ADR 0022). Where they cannot be reconciled, no figure is printed.

---

## Summary

- **Premise.** 6 August 1777. About 800 Tryon County militia, many of them German-speaking farmers, and a party of Oneida are marching to relieve Fort Stanwix (the Americans call it Fort Schuyler). In a ravine near Oriska, Loyalists block the road and Mohawk and Seneca fighters hold the sides and the rear. The ambush opens early, about 200 men of the rear guard run, and Herkimer is shot in the leg. A storm halts the fight for nearly an hour. The militia then forms a rough circle on a hillside and fights in pairs. Willett's sortie raids the camps around the fort, the Crown's Native allies and then the Loyalists leave the field about four, and the militia carries its wounded back toward Fort Dayton.
- **Haudenosaunee fought Haudenosaunee.** The sources describe the split in different words, and the History Notes give each (section 10.2, limits 6 to 9). What no caption does is say more than the sources do: **the captions name only the Oneida (with the militia) and the Mohawk and Seneca (with the Crown)**, the three nations OR documents on the ground at Oriskany. The NPS lesson and the Onondaga Nation's chronology put the Onondaga and Cayuga on the Crown side as nations; the NPS Fort Stanwix page says small numbers of Cayuga, Onondaga, some Tuscarora and some Oneida joined the British at a second council; and both sides "counted among their forces members of all six nations" (NPS lesson). Both sides get the same weight: the same animation sets, the same morale, the same scripted losses per head, the same named leaders told in the same way.
- **One map, a main role and two short segments.** One 1,000 m by 800 m window (0.8 km2, set #3 kit plus a mission-unique ravine window, G). The player is a composite **Tryon County militiaman** for the camp, the ravine, the circle and the end. Two Oneida segments: **the sweep** (a small party goes out ahead and to the sides, and "detected no enemy", NPS lesson) and **the word** (an Oneida brings Willett word that the camps are largely deserted, NPS garrison page). The Oneida also appear as NPCs beside the militia at the circle, with Han Yerry and Tyonajanegen as named NPCs cast only with the acts the sources give. On the Crown side, Old Smoke and Cornplanter stand as named NPCs with the Seneca fighters, with no lines and no scripted deeds (ADR 0019 D-40, confirmed 2026-12-07).
- **Four choice nodes** (3 to 4 options each, plus a hesitate result): N1 the signal (camp), N4 the sweep (Oneida segment start), N2 the first volleys, N3 hand to hand at the circle. Five outcomes: three passes (two capped at C), two fails, and a third pass ("Back Up the Road", capped at C, the historical flight).
- **Powder is the limit.** The militiaman starts with 15 rounds and there is no resupply (G, from the militia law, as M13). Kills are never graded: the grade measures wounded carried, discipline in the circle and the pairs, a neighbour saved, and conduct.
- **Length.** 14 min 6 s on a first play by the beat table (section 2), inside 12 to 15. The mission clock (play only) is about 11 min 30 s. Section 12.1 lists cuts.
- **Not in the mission:** a kill score; any Native speech; a playable Seneca or Mohawk role (ADR 0019 D-40); Thaonawyuthe, Brant or Molly Brant as placed NPCs; any line, deed, wound or kill count for Old Smoke or Cornplanter; any deed scripted for Brant; Han Yerry's "killed nine" or any kill count; Blatcop's fight; scalping, torture or mutilation in any form; the fate of captured militia (told as unrecorded, never shown); the "Beast" sentence from Blacksnake's memoir; "war paint", feathers or regalia on any Native figure; whoops, drums or "Native" music; violence offered against a wounded, captive or helpless person (ADR 0012 S-34).

## Changes from the outline sheet (OUT, M16)

The outline sheet is the proposal; these differences are deliberate and are listed again in the report for the architect.

1. **The sweep is the morning of 6 August, not "the night of 5 August".** OR has the militia camped near Oriska on the evening of the 5th and the scouts "ahead and to the sides" of the marching column. No source dates the sweep to the night. The segment card says "morning, near Oriska".
2. **Two Oneida segments, not one with an "alternative second beat".** The sweep and the messenger beat are both documented, and both fit. The third Oneida beat in the sheet, "Oneida warriors fighting in the ravine", is NPCs only: "their position is not attested" (OUT), and a player role in the melee would need an invented position and inner life.
3. **N1 moves to the camp and "halt the column" becomes "say wait".** A private cannot halt a column (the M4 ruling, ADR 0021). The node is the company's mood at the signal argument. All options end in the same march (the record), and an after-card says the scout choice bought nothing.
4. **N2 option 3 "run for the river" becomes "run back up the road".** No source puts a river on the rear guard's route. The option stays, as the historical option, a pass capped at C, with the "were pursued" fact and no verdict (OR choice point 2).
5. **N4 (the outline's fourth, Oneida node) sits at the start of the sweep.** Its H option, "warn the militia officers about the silence in the woods", becomes "report back to the officers": no Oneida person speaks, so the report is the scouts' finding told by the narrator ("detected no enemy"). Flagged G, undocumented.
6. **Old Smoke and Cornplanter are named NPCs; Thaonawyuthe and Brant are narrator and History Notes names.** The first pass (MD-16a) left all four out, because no source puts any of them at a point in the ravine. ADR 0019 D-40, confirmed by the user on 2026-12-07, makes Old Smoke and Cornplanter visible named NPCs with the Crown-side Native force at the ambush, with no lines and no scripted deeds. Their presence rests on the NPS (elected co-leaders of the Six Nations forces) and the Dictionary of Canadian Biography (Old Smoke, Cornplanter and Brant "were all present to lead the Six Nations warriors"); the position is the game's (section 8.1) and the History Notes say so. Thaonawyuthe and Brant stay in narration and History Notes only (section 16, Q1, resolved).
7. **Han Yerry and Tyonajanegen are NPCs at the circle with narrator lines only.** Their position is G (OR: "fighting with the militia is attested; the position in the ravine is not"). Her acts are told in the two sources' own words and the note says they differ (OR Uncertain 13).
8. **Willett's sortie is told, not shown** (segment 2). The page gives no figure for what was taken, so no loot is shown. The time conflict (ABT by 11:00; the NPS lesson 2 to 4 p.m.) stays in the History Notes.
9. **Length 14 min 6 s** against the sheet's "12 to 15 min" and the master table's 14.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a5-oriskany` |
| `act`, `order` | 5, 16 |
| `title` | Oriskany |
| Title card (built from `date` and `place`) | **NEAR ORISKA, NEW YORK, 6 AUGUST 1777** / *Early morning* |
| `date` | `{ start: '1777-08-06', label: 'August 6, 1777, early morning' }` |
| `place` | `{ name: 'Oriskany ravine, near Oriska', region: 'Mohawk Valley, New York', lat: 43.16, lon: -75.35 }` (a reference-site coordinate for the battlefield, accurate to a few kilometres, so **G**; check against NRIS 66000558) |
| `role` | `{ title: 'A Tryon County militiaman (composite)', sex: 'male', side: 'patriot', outfit: 'militia-farmer', loadout: ['militia-musket', 'cartridge-box', 'powder-horn'], rounds: 15 }` (15 rounds, G, as M13; the butt stroke is E-19, which M13 already needs) |
| Sex | **Male, fixed** for the main role (militia service by law, men 16 to 60). The two Oneida segments offer a choice (Q2) |
| `targetMinutes` | `[12, 15]` |
| `map` (stage `start`) | `pack: 'set-03-frontier'`, `terrain: 'a5-oriskany-ravine'` (mission-unique window, G; OUT: set #3 kit plus a Mohawk Valley ravine window), `sizeMeters: [1000, 800]` (0.8 km2), `spawn: { position: (236, 0, 26), headingDeg: 270 }` |
| `stages` | None. One map |
| `segments` | Two, both with `camp: 'against-crown'`. **`seg-oneida-sweep`**: `role: { title: 'An Oneida of Oriska (composite)', sex: 'choice', side: 'native', camp: 'against-crown', outfit: 'haudenosaunee-trade-cloth' (woman's cut `haudenosaunee-trade-cloth-f`), loadout: ['trade-gun', 'powder-horn'], rounds: 12 }`; `card`: `date: { start: '1777-08-06', label: 'August 6, 1777, morning' }`, `place: { name: 'Near Oriska', region: 'Mohawk Valley, New York' }`; `spawn (236, 0, 30)`, heading 270. Card text: **ONEIDA SCOUTS** / *6 August 1777, morning, near Oriska*. **`seg-oneida-word`**: same role (title `An Oneida messenger (composite)`); `card`: `date: { start: '1777-08-06', label: 'August 6, 1777' }`, `place: { name: 'The road to Fort Schuyler', region: 'Mohawk Valley, New York' }`; `spawn (-290, 0, -70)`, heading 250. Card text: **ONEIDA MESSENGER** / *6 August 1777, the road to Fort Schuyler* |
| `environment` | `{ startHour: 8.5, weather: 'clear', season: 'summer' }`, no `timeScale`; hours and weather move by `setEnvironment` (section 12.2). Humid early August (OR: harvest in the valley; no temperature record) |
| `intro` | `{ cutscene: 'c-intro', seconds: 50 }` |
| Location set | #3 Frontier kit (forest, ravine, ford, wagon, split rail, cabin) plus the mission-unique ravine window. New to this mission: the corduroy log road, the marsh creek, the east and west rims, the hillside with trees for the circle, the Oneida camp edge |
| Sensitivity tier | **A (the whole mission).** Depiction notes in section 9, checklist in section 11 |

### Weather, light and season (OR "Weather, season and light")

- **Season.** Early August, harvest time in the valley. A petition of 28 August 1777 (NPS lesson) says "the Harvests not yet gathered in are rotting upon the ground", used in History Notes only.
- **Time.** The ambush opens about 10 a.m. (lesson, ABT) and the fight lasts about six hours, ending about 4 p.m. (lesson). The camp beat is set about 8:30 and the sweep about 9.
- **Thunderstorm.** About 45 minutes after the first volley, lasting 45 minutes to "nearly an hour" (lesson, ABT). Tradition says it soaked powder. The sources opened say only that it halted the fight and let the militia reach the high ground, so **there is no wet-powder or misfire mechanic**; the storm is a pause.
- **Ground.** "Dense virgin forest" and underbrush in the ravine (lesson, ABT); a marshy little creek crossed by a narrow corduroy road; moderately steep sides, about 35 feet deep (search-only, G). No moon, no tide.
- **Sound.** Wagons, the first volleys from every side, the storm, wounded men calling in German, Dutch and English (G), the creek. **No whoops, no drums, no Native music** (NN 2.3, 2.4). No music during the storm or the fight (OR Engine hints; `music.md`).

---

## 1.1 Map geography for the level team (all G)

**Crop.** 1,000 m east to west by 800 m north to south (0.8 km2). The ravine runs north to south across the middle; the old military road crosses it east to west on a corduroy log road. The real distance from the camp near Oriska to the ravine is in no source opened; the crop uses about 195 m so that the sweep fits.

**What the crop leaves out.** Fort Schuyler (about six miles west), Fort Dayton (about 30 miles east), the Mohawk River and the village of Oriska. OR cautions that Oriska "was close to the fort and not on the field", so the village is **not** on the map; the camp "near Oriska" is the militia's camp at the east edge, and the Oneida party's own ground is the camp's north side (no houses, no claim).

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| Militia camp near Oriska (cooking fires, stacked arms, 15 wagons parked) | box centre (260, 10), size (60, 4, 70) | East edge. The player spawns here. A frame house and barn at the north edge (400, -90) are the settled look of a valley farm (OR: Han Yerry had a frame house, barn, wagon and sleigh); no one lives there in the script |
| Old military road | east to west along z = 0, from (500, 0) to (-500, 0) | Descends to the creek and climbs out the far side (lesson) |
| East rim and the lip | `m-lip` (45, 0) | The column halts here to close up. Rear guard stands on the east rim, x 60 to 130 |
| Ravine and creek | creek line x = -40 (z -400 to 400); ravine band x -100 to 20; floor about 11 m below the rims | About 35 ft deep, moderately steep (search-only, G). The corduroy road crosses at (-40, 0) |
| West rim | x -100 to -140 | The road climbs out the far side. The Loyalist block stands at (-130, 0) |
| North rim and south rim | z -30 to -60 and z 30 to 60, x -90 to 0 | Cover for the Crown's Native groups and Loyalists (section 8.2) |
| The hillside (the circle) | centre (110, -60), radius 45; rises about 12 m | East of the ravine (OR terrain table). A grove of trees at the crown; `m-tree` (110, -70) |
| Sweep checks | `m-look-1` (170, 0), `m-look-2` (150, -45), `m-look-3` (140, 50) | Road ahead, north side, south side |
| Messenger route | start (-290, -70), end `z-fort-edge` box centre (-480, -30), size (30, 6, 80) | The last 200 m of a woods road toward the fort, about six miles away (G; the route is not in any source) |
| Dense forest | the rest of the crop | The old-growth look of the Great Meadows and Monongahela kit |

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-camp` box centre (260, 10) size (60, 4, 70); `z-officer` circle (240, 8) r 6; `z-lip` circle (45, 0) r 12; `z-report` circle (80, 4) r 8 (where the officer waits for the scouts' report); `z-look-1` circle (170, 0) r 8; `z-look-2` circle (150, -45) r 8; `z-look-3` circle (140, 50) r 8; `z-ravine` box centre (-40, 0) size (120, 12, 200); `z-creek` box centre (-40, 0) size (10, 4, 120); `z-east-rim` box centre (95, 0) size (70, 6, 120); `z-hill` circle (110, -60) r 45; `z-circle` circle (110, -60) r 22 (the ring); `z-tree` circle (110, -70) r 5; `z-hill-edge` circle (110, -60) r 38 (the outer ring, where the fight is); `z-fort-edge` box centre (-480, -30) size (30, 6, 80); `z-wagons` box centre (60, 8) size (40, 4, 14); `z-block` circle (-130, 0) r 14.

**Markers.** `m-officer` (240, 8); `m-herkimer-start` (225, -4); `m-lip` (45, 0); `m-look-1`, `m-look-2`, `m-look-3` as above; `m-report` (80, 4); `m-tree` (110, -70); `m-circle-c` (110, -60); `m-wounded-1` (-20, 20) (where `neighbour-1` is hit); `m-word-start` (-290, -70); `m-fort-edge` (-480, -30); `m-storm` (0, -80) (thunder, positional); `m-block` (-130, 0).

**Paths.** `p-sweep` (236, 30), (170, 0), (150, -45), (140, 50), (45, 0) (about 330 m); `p-word` (-290, -70), (-390, -50), (-480, -30) (about 200 m); `p-to-hill` (-20, 20), (40, -10), (100, -50) (about 150 m, the climb); `p-rear-guard-flee` (95, 0), (250, 0), (480, 20); `p-crown-withdraw-1` (110, -60) outward to (-40, -300); `p-crown-withdraw-2` outward to (-40, 300) (sections 8.2 and 13).

**Sound ids (proposals for `MissionRegistries.sounds`).** Existing ids reused: `snd-volley-bridge-militia` (militia and Loyalist volleys; rename candidate `snd-volley-militia`). New: `snd-thunder` (`at` `m-storm`), `snd-rain-loop`, `snd-wagons`, `snd-creek`, `snd-melee-close` (muffled; no cries), `snd-musket-ragged` (scattered fire from the rims, the same file for both nations), `snd-wounded-calls` (German, Dutch and English calls, indistinct). **There is no `snd-whoop`, `snd-drum-native` or Native music id.**

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play with the intro. Fixed beats are caption lengths from section 6 (`captionDurationMs`, speed 1, computed by script from the exact text). Choice time uses 10 s each. March and run pace are engine-owned (S-29). Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze (stops the clock, S-5).

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | `c-intro`, title card inside (near Oriska, early morning; the camp, the siege told, the signal that did not come) | C | 50 |
| 1 | The camp, `d-camp` (20.5 s) and the walk to the officer | P | 50 |
| N1 | The signal | Q | 10 |
| 1b | N1 result (one of four plays), the column forms | P | 6 |
| 2a | Segment card: Oneida scouts | K | 4 |
| 2b | `d-s1` (21.6 s), the nations' own words on the decision, then the role line | P | 22 |
| N4 | The sweep | Q | 10 |
| 2c | N4 result and the sweep with three checks, `d-sweep` (the report branch adds about 14 s, not counted) | P | 96 |
| 2d | Back to the main role; place card: the ravine | K | 4 |
| 3 | The descent into the ravine, `d-ravine` (21.1 s) | P | 66 |
| 4 | The ambush opens, `d-ambush` (33.9 s) | P | 36 |
| N2 | The first volleys | Q | 10 |
| 4b | N2 result and the fight in the ravine | P | 56 |
| 5 | Herkimer is shot, `d-fight1` (19.0 s), the climb to the hill (optional carries) | P | 59 |
| 6 | The storm and the pause, `d-storm` (25.1 s) | P | 50 |
| 7 | The circle forms, `d-circle` (39.9 s), the first fight in pairs | P | 70 |
| 8 | The coat ruse, `d-ruse` (16.7 s), the second fight | P | 52 |
| N3 | Hand to hand | Q | 10 |
| 8b | N3 result; segment card: Oneida messenger | P, K | 6 + 4 |
| 9 | The word for Willett, `d-s2` (33.5 s), the run to `z-fort-edge` | P | 75 |
| 10 | Back at the circle, the Crown's allies and then the Loyalists leave, `d-end` (25.1 s) | P | 45 |
| 11 | `c-end` and the end summary (`d-close`, 54.9 s) | C | 55 |
| | **Total** | | **846 s = 14 min 6 s** |

By category: play 689 s, cutscene 105 s (`c-intro` 50, `c-end` 55; `c-run` plays only on the flight), cards 12 s (segment sweep 4, ravine 4, messenger 4), choices 40 s. Cards hold the clock (S-32, S-5).

**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **689 s (11 min 29 s)**, a fast run that skips every optional is about 600 s, and a replay that skips the intro is about 13 min of wall time. The 8-minute floor (ADR 0011 R-B, S-22) is met with a wide margin. No time metric is graded (section 7).

### 2.2 Beats in one line each

1. **Intro.** The camp near Oriska at dawn, the siege told, three guns that did not sound, Molly Brant's word to the Crown camp, Haudenosaunee against Haudenosaunee.
2. **The camp.** Herkimer is pressed by his officers and gives way. **N1**, the signal. The column forms.
3. **The sweep (Oneida).** The nations' own words on the decision; **N4**; a small party goes out ahead and to the sides and finds no enemy.
4. **The ravine.** The old road drops to the creek on a log road; 600 men in, the rear guard still out.
5. **The ambush.** Loyalists on the road, Mohawk and Seneca fighters on the sides and rear, the rear guard runs. **N2**.
6. **Herkimer is shot.** The leg, the saddle and the tree; the climb to the hill.
7. **The storm.** A pause of nearly an hour; the circle forms; pairs.
8. **The circle.** Oneida beside the militia; Han Yerry and Tyonajanegen; the coat ruse; **N3**.
9. **The word (Oneida).** A messenger carries word to Willett; the sortie is told.
10. **The field is left.** The Crown's allies go, then the Loyalists. About six hours.
11. **The close.** The cost, the siege, Oriska, the 1784 treaty and the land that followed, and the Haudenosaunee nations today.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 50 s, `intro.seconds` = 50)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 4 | Black, then the title card | NEAR ORISKA, NEW YORK, 6 AUGUST 1777 / Early morning. Role line under it: *You are a militiaman of Tryon County.* | none |
| 1 | 12 | Low, the camp at first light | Cooking fires, stacked arms, 15 wagons, men in farm clothes washing and eating, German and Dutch murmur (no captions). No uniforms; no one is shown as a type | i01 |
| 2 | 12 | A map card of the Oneida Carry | Fort Stanwix at the portage, six miles west of this camp; the Mohawk River, Wood Creek. A drawn card, no soldiers (art ask: a period-style plan, no invented place names) | i02, i03 |
| 3 | 12 | Distance: a knot of officers | A tall figure (Herkimer, from behind, no face) and younger officers, talking hard in German and English. The Oneida party gathers on the camp's north side, rifles slung | i04 |
| 4 | 10 | Close on the player's hands | Packing a cartridge box. Cut to play | i05 |

Control passes in `z-camp` at `(236, 0, 26)`. Objective on screen: *Go with the column.* The intro's captions run 39.6 s.

Why these lines. The siege dates, the 800 men, the "many German-speaking farmers", the party of Oneida, the three-gun signal and the officers' pressure are the NPS lesson, ABT and the NPS garrison page (OR Summary). Molly Brant's word to St. Leger on the evening of the 5th is the NPS lesson (OR Timeline, source 1 and 9). Line i05 is the game's frame (nations on both sides of the ravine), a paraphrase of OR's summary that the battle was a civil war on three levels and the first on this scale in which Haudenosaunee fought Haudenosaunee.

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 4 and `optionalTotal` is 3.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-hill` (initially active) | Go with the column, then reach the hillside | `m-lip`, `z-hill` | all of: flag `hit`, player in `z-hill` | none |
| `o-scout` (hidden; active at `tr-to-sweep`) | Look along the road and its sides | `z-look-1`, `z-look-2`, `z-look-3` | Flags `look-1`, `look-2` and `look-3` all true (each set by `interact`) | N4 `wagons` (`scout-skipped`): a failed objective, not a failed mission |
| `o-hold` (hidden; active at `tr-circle`) | Hold the circle until the fight ends | `z-circle` | all of: flag `fight-over`, not flag `fell-back`, not flag `broke` | any of: flag `fell-back`, flag `broke` |
| `o-word` (hidden; active at `tr-to-word`) | Carry word to Fort Schuyler | `z-fort-edge` | Player in `z-fort-edge` (segment role) | none (no enemy in the segment) |

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-herkimer` | Help carry General Herkimer to his saddle and the tree | `z-tree` | Flag `herkimer-carried` true | Interact with `herkimer` (wounded by `casualty` at `tr-hit`); the carry pair (E-08) takes him with `officer-company` to `z-tree`. Told by the NPS lesson and ABT: "carried up the hill and sat on his saddle under a tree" (OR Timeline) |
| `o-wounded` | Help a wounded neighbour up the hill | `m-wounded-1` to `z-hill` | all of: flag `n2-helped`, actor `neighbour-1` in `z-hill` | `neighbour-1` is wounded at `tr-hit`; interact starts the assisted walk (S-20). A composite (G). OR names wounded men being carried off the field (lesson) |
| `o-pairs` | Keep to your pair until the fight ends | `z-circle` | all of: flag `fight-over`, not flag `fell-back`, not flag `broke`, not actor `neighbour-pair` dead | Herkimer told the men to fight in pairs, one loading while the other fires (OR Timeline, lesson, ABT). The partner is `neighbour-pair`, a composite |

Fail on an optional never ends the mission. `o-scout` is the only objective that a choice can fail in the first half (N4 `wagons`); `o-hold` is failed by N3 `fall` and `break`.

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | player dead | `o-fail-killed` | You fell at Oriskany. About half of the militia were killed, wounded or captured that day. |
| `fc-taken` | all of: flag `broke`, timer `t-rejoin` elapsed, not player in `z-circle` | `o-fail-taken` | You were taken. The sources used for this game say many militiamen were taken prisoner. They do not record what happened to them. |
| pass, cap C | N2 `run` | `o-pass-run` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6). **Player exposure** is an engine tuning target for E-11, not data (S-18); the targets are in 7.5.

**Not a fail, on purpose.** An empty cartridge box is a state, not a death (`ammoAtMost 0`, S-27). The player in the Oneida segments cannot fail: no enemy is placed in either segment, because no source records one.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | Intro | The camp, before the signal argument |
| `cp-sweep` | N4 resolved | The Oneida party at the camp edge, before the sweep |
| `cp-lip` | Back in the main role at `m-lip` | The lip of the ravine, before the descent |
| `cp-ambush` | `tr-ambush` (before N2) | The road on the ravine floor, shots opening |
| `cp-hill` | Player in `z-hill` after `hit` | The hillside, before the storm |
| `cp-circle` | `tr-circle` | The circle, rain thinning, before the coat ruse |
| `cp-word` | `tr-to-word` | The woods road, before the run |
| `cp-end` | `tr-end-fight` | The circle, as the Crown's allies leave |

---

## 4. Choice nodes (four)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone**, what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* is an unhistorical option that ends the mission as a discovered branch and carries no grade. No choice changes M17. Card labels are 60 characters or fewer (the longest is 53). `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`.

### N1. The signal (`n-signal`, camp, speaker `officer-company`)

**Trigger:** `d-camp` done. **Source:** Herkimer was to move on three cannon shots; none came; his officers called him a Tory; he moved (OR Timeline, lesson, ABT, NPS garrison page). The company's mood is **design (G)**: no private's part in the argument is recorded, and the result is the same either way, so the node's only scored option is the one that mirrors a documented act (the scouts going ahead, lesson). **The after-card says the choice bought nothing**: the Oneida scouts went out ahead and to the sides and "detected no enemy", and the ambush came anyway (lesson).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `wait` "Say the column should wait for the three guns" | **Neutral** | `d-n1-wait` | `setFlag said-wait true` | 0 |
| 2 | `march` "Say the column should march now" | **Historical**, neutral | `d-n1-march` | `setFlag said-march true` (the column did march) | 0 |
| 3 | `scouts` "Ask for the Oneida to go ahead of the wagons" | **Heroic** | `d-n1-scouts` | `setFlag asked-scouts true` | +1 |
| Hesitate | (timer) | Neutral | `d-n1-hesitate` | The column marches: same as option 2 | 0 |

### N4. The sweep (`n-scouts`, Oneida segment start, speaker `narrator`)

**Trigger:** `d-s1` done. **Source:** the Oneida scouts went out ahead and to the sides and "detected no enemy" (NPS lesson, OR Game use notes). **Option 2 is design (G) and flagged**: no source says the scouts brought word to the officers beyond that finding, and **no Oneida person speaks it**: the narrator tells the report and the militia officer answers. The Oneida role has no invented words.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `ahead` "Go out ahead of the column and along its sides" | **Historical**, neutral | `d-n4-ahead` | `showMarker m-look-1`, `m-look-2`, `m-look-3` | 0 |
| 2 | `report` "Go out, then bring the scouts' report to the officers" | **Heroic** | `d-n4-report` | markers as above; `setFlag report-planned true`; `showMarker m-report` after the third check | +1 |
| 3 | `wagons` "Stay with the wagons" | **Bad** | `d-n4-wagons` | `setFlag scout-skipped true`; `setObjective o-scout failed`; `startTimer t-skip 12` (the sweep ends without you) | -0.75 |
| Hesitate | (timer) | Neutral | `d-n4-hesitate` | You go with the party: same as option 1 | 0 |

### N2. The first volleys (`n-volley`, speaker `officer-company`)

**Trigger:** `t-n2` elapsed, 12 s after `tr-ambush`. **Source:** the ambush was sprung early, before the rear guard had entered the ravine; about 200 men of the rear guard "fled" and were followed (lesson, ABT; OR choice point 2). A flight is a documented act of real men, so the option is a what-if with no verdict (OR: "leave out any cowardice wording"). **Options 1 and 2 are design**: no source records how a man took cover or formed.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `cover` "Get behind a tree and return fire" | **Heroic** | `d-n2-cover` | none beyond `n2-done` | +1 |
| 2 | `line` "Form a line on the road" | **Neutral** | `d-n2-line` | `setFlag in-the-open true` (exposure x1.4 on the road for about 15 s; section 7.5) | 0 |
| 3 | `run` "Run back up the road with the rear guard" | **Bad, but historical** (a pass capped at C) | `d-n2-run` | `cutscene c-run`; `endMission o-pass-run` | n/a |
| Hesitate | (timer) | Neutral | `d-n2-hesitate` | A neighbour pulls you behind a tree: same as option 1 but `gradeWeight` -0.25 | -0.25 |

### N3. Hand to hand (`n-hand`, circle, speaker `officer-company`)

**Trigger:** `t-n3` elapsed, 14 s after `tr-ruse`. **Source:** the storm halted the fight; Herkimer "was carried up the hill and sat on his saddle under a tree" and told the men to fight in pairs; wounded men were carried off the field (lesson). The outline says the outcome does not change: the militia held the hillside until the Crown's allies left, with or without the player.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `stand` "Stand with the wounded at the edge of the circle" | **Historical**, heroic | `d-n3-stand` | `setFlag held true` | +1 |
| 2 | `fall` "Fall back to the far side of the hill" | **Neutral** | `d-n3-fall` | `setFlag fell-back true`; `setBehavior neighbour-pair follow:player` (you go with your pair) | 0 |
| 3 | `break` "Break and run into the woods" | **Bad** | `d-n3-break` | `setFlag broke true`; `startTimer t-rejoin 45`; `showMarker m-circle-c`; the caption says the circle holds without you. Ends in `o-pass-late` (cap C) if you rejoin before `t-rejoin`, else `fc-taken` | -0.75 |
| Hesitate | (timer) | Neutral-bad | `d-n3-hesitate` | You stand and the line closes around you: same as option 1 | -0.25 |

**Hooks, strongest first:** N2 (the real moment: men ran, and the game does not judge), N4 (the one Oneida choice; every option rests on the NPS finding), N3 (the circle), N1 (the argument that changed nothing).

---

## 5. Outcomes and the end-of-mission summary

Five outcomes, so the branch tracker reads "2 of 5 outcomes discovered". Three are passes, two are fails. The flight up the road is a pass capped at C: "historical always passes" (user ruling 2026-12-11), so it unlocks M17.

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-full` | pass | Held the Hill | Mission reaches `c-end` with `fight-over`, no `broke` | You held the circle on the hillside until the fight ended. Haudenosaunee fought Haudenosaunee on both sides of the ravine, and the Oneida were among the militia's allies. | none |
| `o-pass-late` | pass | Rejoined the Circle | N3 `break`, back in `z-circle` before `t-rejoin` | You broke from the circle and came back as the fight ended. The circle held without you. | C |
| `o-fail-killed` | fail | Killed in the Ravine | `fc-killed` | You fell at Oriskany. About half of the militia were killed, wounded or captured. | none |
| `o-fail-taken` | fail | Taken at the Hill | `fc-taken` | You were taken. The sources do not record what happened to the captured militia. | none |
| `o-pass-run` | pass, cap C | Back Up the Road | N2 `run` | You ran back up the road with the rear guard, as about 200 men did. The sources say they were pursued. | C |

Every outcome is reachable: `o-pass-run` by N2 `run`, `o-fail-killed` by `fc-killed`, `o-fail-taken` by N3 `break` and staying out, `o-pass-late` by `break` and rejoining, `o-pass-full` otherwise (including N3 `fall`, which fails `o-hold` but is not capped).

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `wait` | You said the column should wait for the three guns. The column marched. |
| N1 `march` | You said the column should march. It did. |
| N1 `scouts` | You asked for the Oneida to go ahead of the wagons. They were already out. |
| N1 hesitate | You said nothing. The column marched. |
| N4 `ahead` | You went out ahead of the column and along its sides. |
| N4 `report` | You went out, then brought the scouts' report to the officers. |
| N4 `wagons` | You stayed with the wagons while the party went out. |
| N4 hesitate | You hesitated, and went out with the party. |
| N2 `cover` | You took cover behind a tree and returned fire. |
| N2 `line` | You formed a line on the road. |
| N2 `run` | You ran back up the road with the rear guard. |
| N2 hesitate | You froze until a neighbour pulled you down. |
| N3 `stand` | You stood with the wounded at the edge of the circle. |
| N3 `fall` | You fell back to the far side of the hill. |
| N3 `break` | You broke and ran into the woods. |
| N3 hesitate | You froze, and the line closed around you. |

**After-cards (shown in `c-end` before the pass summary, tags P).** (1) *The scouts:* "The Oneida scouts found no enemy, and the ambush came anyway. Nothing said at the camp changed that." (2) *The rear guard:* "About 200 men of the rear guard ran. The sources say they were pursued." Both repeat what the captions have already said; they are not new Native claims.

---

## 6. Caption script (`dialogue`)

**Conventions.**
- Captions only. There is no voice acting; each line is shown as text and drives lip and face animation, using the tone as the face preset. `narrator` is a short card line or a quoted source, never a character.
- **Duration** (s) is the engine's rule from `src/missions/captions.ts`: `max(1.5, 0.6 + 0.06 x characters)` seconds at normal speed, no authored `durationMs`. The table sums below were computed by script from the exact text.
- **Path:** **M** = main path of a competent historical run. **B** = branch, optional, or a choice result.
- **Speakers.** `player` is the militiaman (shown as "You") or the Oneida of the segments; he or she never speaks, and appears only as a listener in `To`. Speaking actors: `officer-company` (composite), `officer-junior` (composite), `neighbour-1`, `neighbour-pair` (composites) and `herkimer`. **The number of Native speakers is zero.** Nothing is put in the mouth of Han Yerry, Tyonajanegen, Old Smoke, Cornplanter, Brant, Thaonawyuthe, Molly Brant, an Oneida party member or either segment role (NN 2.1 rule 7, the Tier A rule of this task). Their acts are told by `narrator`, attributed to the source that records them.
- **Spelling:** modern American. Attributed quotations keep their own wording.
- **Lines kept out on purpose:** the "Beast" sentence and the rest of Blacksnake's quotation but its last sentence (that sentence is in History Notes `limits` 12 only, with the NPS caution); "killed nine of the enemy" and any kill count for Han Yerry; any act of Blatcop's (the History Notes name him and tell no act); the Arnold proclamation language about "savages" (NN 2.4); "Tory Indians", "Indian Tories", "braves", "warpath"; any speech for Brant or Johnson; Herkimer's pipe (the NPS person page tells it as fact, OR calls it P, and the beat adds nothing); "coward" as a word for anyone; the fate of captured militia; any figure for Native numbers or casualties.
- **Real people's lines.** Herkimer's spoken lines restate what the sources say he did or said, and none quotes an invented word: waiting for the three guns (`d-camp` 3, P), setting his saddle against a tree (`d-fight1` 3, P: the saddle and the tree are in the lesson and ABT, the wording is mine), fighting in pairs (`d-storm` 3, P) and "I will face the enemy" (`d-storm` 6, P: ABT gives it with no original named). The junior officer's "Tory" line restates the NPS garrison page and the lesson (P). Every `neighbour` and `officer-company` line is I.
- **Tag counts:** 78 lines as scripted (79 caption parts in the data after the splitter) (main path 362.2 s, about 6 min 2 s of caption time, 94.5 s of it inside cutscenes; branch lines 87.7 s more, of which about a quarter play in one run). Tags: V 5, P 42, I 31, no R, no G. The 31 I lines are all spoken by non-Native composites or by the narrator as game frames (the role line, the sweep checks, the report, the choice results).
- **German and Dutch.** Many of the militia spoke German or Dutch (OR). The captions are in English; `CaptionLine` has no language field, so no line is tagged; no caption below is spoken in German or Dutch, and the murmur in the camp is sound only (Q6).
- **Ids for the sweep checks.** `d-sweep` is one table here; in data each row is its own dialogue (`d-sweep-1` to `d-sweep-6`) so each check plays when its marker is used. The same goes for the `d-s2` rows (`d-s2a` for rows 1 and 2, `d-s2b` for rows 3 and 4) and the `d-end` rows.

#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its shots.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | 6 August 1777. Fort Stanwix, which the Americans now call Fort Schuyler, has been under siege since 3 August by a British, Loyalist and Native force. | neutral |  | P | 9.5 |
| 2 | M | narrator |  | About 800 Tryon County militia are marching to relieve it, many of them German-speaking farmers. A party of Oneida marches with them. | neutral |  | P | 8.6 |
| 3 | M | narrator |  | General Nicholas Herkimer was told to move when three cannon shots sounded from the fort. None came. | neutral |  | P | 6.6 |
| 4 | M | narrator |  | The evening before, Molly Brant, a Mohawk woman, sent word to Colonel St. Leger that the militia was ten to twelve miles away. | neutral |  | P | 8.2 |
| 5 | M | narrator |  | Here Haudenosaunee will fight Haudenosaunee, and neighbors in the Mohawk Valley will fight each other. | neutral |  | P | 6.7 |

#### 1 The camp near Oriska (play)

**`d-camp`**. Plays at `tr-start`, when control begins. Objective `o-camp`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | neighbour-1 | player | The general says we wait for three guns. The fort is six miles off, and I hear no guns. | neutral |  | I | 5.8 |
| 2 | M | officer-junior | herkimer | General, the men are saying you are a Tory. Every hour we sit here, the fort is nearer its end. | angry |  | P | 6.3 |
| 3 | M | herkimer | officer-junior | I was told to move when the three guns sound. | neutral |  | P | 3.3 |
| 4 | M | narrator |  | Pressed by his officers, Herkimer gives way, and the column forms to march. | neutral |  | P | 5.1 |

#### N1 results (`n-signal`)

**`d-n1-*`**. One group per option.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | officer-company | player | You say wait, as the general did. He is called a Tory for it. | neutral |  | I | 4.3 |
| 2 | B | officer-company | player | March, then. I would sooner be on the road than argue about it. | neutral |  | I | 4.4 |
| 3 | B | officer-company | player | The Oneida are going out ahead already, and along both sides. I will keep the wagons close behind them. | determined |  | I | 6.8 |
| 4 | B | narrator |  | You say nothing. The column marches. | neutral |  | I | 2.8 |

#### 2 Oneida scouts (segment `seg-oneida-sweep`, play)

**`d-s1`**. Plays after `switchRole seg-oneida-sweep`; the segment card is `showCard` (ONEIDA SCOUTS / 6 August 1777, morning, near Oriska). **No Oneida person speaks in this segment.**

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Oneida Nation of Wisconsin writes that "many Oneida warriors had decided to show their support for the Colonial Army as independents." | neutral |  | V | 8.9 |
| 2 | M | narrator |  | The Oneida Indian Nation says its people "chose the colonists" with "fidelity, effectiveness, and at terrible cost." | neutral |  | V | 7.6 |
| 3 | M | narrator |  | You are an Oneida of Oriska. A small party will go out ahead of the column. | neutral |  | I | 5.1 |

#### N4 results (`n-scouts`)

**`d-n4-*`**. One group per option.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | The Oneida went out ahead of the column and to its sides. The National Park Service lesson says so. | neutral |  | P | 6.5 |
| 2 | B | narrator |  | You will go out with the party, then come back to the militia officers. No source says a scout did more than report what was found. | neutral |  | I | 8.5 |
| 3 | B | narrator |  | You stay with the wagons. The rest of the party goes out without you. | neutral |  | I | 4.7 |
| 4 | B | narrator |  | You hesitate, and the party moves off. You go with them. | neutral |  | I | 4.0 |

#### 2b The sweep (play)

**`d-sweep`**. Plays at the three checks and the return, `interact` on `m-look-1`, `m-look-2`, `m-look-3`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The road ahead is empty. | neutral |  | I | 2.0 |
| 2 | M | narrator |  | The north side of the road is quiet. | neutral |  | I | 2.8 |
| 3 | M | narrator |  | So is the south side. | neutral |  | I | 1.9 |
| 4 | M | narrator |  | The Park Service lesson says the Oneida scouts "detected no enemy." | neutral |  | V | 4.6 |
| 5 | B | narrator |  | The scouts' report to the officers is that they found no enemy. | neutral |  | P | 4.4 |
| 6 | B | officer-company | player | Quiet, then. The column goes down. | neutral |  | I | 2.6 |

#### 3 The ravine (play)

**`d-ravine`**. Plays at `tr-ravine` (the main role returns at `m-lip`); the place card is `showCard` (ORISKANY RAVINE / 6 August 1777, about ten in the morning).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The old military road drops into a ravine, crosses a marshy creek on a log road and climbs out the far side. | neutral |  | P | 7.1 |
| 2 | M | officer-company | player | Wagons close up. Keep the files together. | neutral |  | I | 3.1 |
| 3 | M | neighbour-1 | player | Thick wood all down the slope. I cannot see ten paces. | neutral |  | I | 3.8 |
| 4 | M | narrator |  | About 600 men are in the ravine, with 15 wagons behind them. The rear guard of about 200 is still outside it. | neutral |  | P | 7.1 |

#### 4 The ambush (play)

**`d-ambush`**. Plays at `tr-ambush`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Loyalists block the road. Native fighters, mostly Mohawk and Seneca, hold its sides and the rear. | neutral |  | P | 6.4 |
| 2 | M | narrator |  | Sir John Johnson commands the force. Old Smoke and Cornplanter, two Seneca war captains, have been elected leaders of its Native fighters. | neutral |  | P | 8.9 |
| 3 | M | narrator |  | Joseph Brant, a Mohawk captain, takes part. The sources differ on what he did. | neutral |  | P | 5.3 |
| 4 | M | narrator |  | Shots begin early, before the rear guard has entered the ravine. The sources differ on who fired first. | neutral |  | P | 6.8 |
| 5 | M | officer-company | player | Ambush! Down! Get behind something! | afraid | shout | I | 2.7 |
| 6 | M | narrator |  | About 200 men of the rear guard run, and are pursued. | neutral |  | P | 3.8 |

#### N2 results (`n-volley`)

**`d-n2-*`**. One group per option.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | officer-company | player | Behind the trees, lads. Take your time. | determined |  | I | 2.9 |
| 2 | B | officer-company | player | On the road! Form a line! | afraid | shout | I | 2.1 |
| 3 | B | narrator |  | You run back up the road with the rear guard. About 200 men did. The sources say they were pursued, and do not say what became of each man. | neutral |  | P | 8.9 |
| 4 | B | neighbour-1 | player | Down! Here, behind this oak! | afraid | shout | I | 2.3 |

#### 5 Herkimer is shot (play)

**`d-fight1`**. Plays at `tr-hit`, a few seconds after N2.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | The general is hit! Herkimer is down! | afraid | shout | I | 2.8 |
| 2 | M | narrator |  | Herkimer is shot through the right leg, and his horse is killed. | neutral |  | P | 4.4 |
| 3 | M | herkimer | officer-company | Set my saddle against that tree, and sit me on it. | determined |  | P | 3.6 |
| 4 | M | narrator |  | The fighting closes to hand to hand, among the trees and on the log road. | neutral |  | P | 5.0 |
| 5 | M | officer-company | player | To the hill! Up the slope, all who can walk! | determined | shout | I | 3.2 |

#### 6 The storm (play)

**`d-storm`**. Plays at `tr-storm`; the weather phase is `storm`, with no music.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | About 45 minutes in, a thunderstorm breaks. The fighting stops for nearly an hour. | neutral |  | P | 5.5 |
| 2 | M | officer-company | player | Under the trees, quick. Get the wounded up the hill while it rains. | determined |  | I | 4.6 |
| 3 | M | herkimer | officer-company | Fight in pairs. One fires while the other loads. | determined |  | P | 3.5 |
| 4 | M | narrator |  | Herkimer sits on his saddle under a tree, and the militia forms a rough circle on the hillside. | neutral |  | P | 6.3 |
| 5 | M | officer-company | herkimer | General, let us carry you back from the line. | warm |  | I | 3.3 |
| 6 | M | herkimer | officer-company | I will face the enemy. | determined |  | P | 1.9 |

#### 7 The circle (play)

**`d-circle`**. Plays at `tr-circle`, when the rain thins and the fighting resumes.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Oneida from Oriska fight beside the militia. The sources do not say where they stood. | neutral |  | P | 5.7 |
| 2 | M | narrator |  | Han Yerry, an Oneida war captain from Oriska, is shot through the right wrist. The Oneida Indian Nation says he fought on with a sword and a tomahawk. | neutral |  | P | 9.6 |
| 3 | M | narrator |  | His wife, Tyonajanegen, had prepared two pistols the night before. The National Park Service says she reloaded his gun when his wrist was wounded. | neutral |  | P | 9.4 |
| 4 | M | narrator |  | The Oneida Indian Nation says her own account has her loading his gun again and again while he was on horseback. The two accounts differ. | neutral |  | P | 8.8 |
| 5 | M | officer-company | player | Pair off with the man beside you. Load for each other. | determined |  | I | 3.8 |
| 6 | M | neighbour-pair | player | I load, you fire. Then we change. | determined |  | I | 2.6 |

#### 8 The coat ruse (play)

**`d-ruse`**. Plays at `tr-ruse`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | A party of Loyalists turn their coats inside out, to pass as a relief column from the fort. The Park Service credits the trick to John Butler. | neutral |  | P | 9.1 |
| 2 | M | narrator |  | The ruse fails, and the fighting that follows is worse. | neutral |  | P | 3.9 |
| 3 | M | officer-company | player | Those are not our men! Hold the edge of the circle! | angry | shout | I | 3.7 |

#### N3 results (`n-hand`)

**`d-n3-*`**. One group per option.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | officer-company | player | Stand with them, then. Keep the wounded behind you. | determined |  | I | 3.7 |
| 2 | B | officer-company | player | Back to the far side of the hill! | afraid | shout | I | 2.6 |
| 3 | B | narrator |  | You run into the woods. The circle holds without you. | neutral |  | I | 3.8 |
| 4 | B | narrator |  | You freeze, and the line closes around you. | neutral |  | I | 3.2 |

#### 9 The word for Willett (segment `seg-oneida-word`, play)

**`d-s2`**. Plays after `switchRole seg-oneida-word`; the segment card is `showCard` (ONEIDA MESSENGER / 6 August 1777, the road to Fort Schuyler). **No Oneida person speaks in this segment.**

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Park Service says an Oneida brought Lt. Col. Willett word that the camps of the Crown's allies around the fort were largely deserted. | neutral |  | P | 8.8 |
| 2 | M | narrator |  | It adds that before Willett set out, another Oneida passed as an ally of the Crown and gave the British detachment false news. The detachment marched toward Oriskany. | neutral |  | P | 10.6 |
| 3 | M | narrator |  | Willett takes about 250 men out of the fort. The page says the attack was "so sudden and rapid" that "the enemy had not time to form." | neutral |  | V | 8.6 |
| 4 | M | narrator |  | The Park Service says he returned to the fort "without the loss of a single man." | neutral |  | V | 5.5 |

#### 10 The field is left (play)

**`d-end`**. Plays at `tr-end-fight`, after `switchRole main`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | By about four in the afternoon the Native allies of the Crown have left the field, and then the Loyalists. | neutral |  | P | 7.0 |
| 2 | M | officer-company | player | They are going. Pick up the wounded. | exhausted |  | I | 2.8 |
| 3 | M | narrator |  | The National Park Service says Tyonajanegen rode through the valley after the battle to give word. | neutral |  | P | 6.5 |
| 4 | M | narrator |  | The fight has lasted about six hours. The militia gathers its wounded, leaves its dead where they fell and goes back toward Fort Dayton. | neutral |  | P | 8.8 |

#### 11 The close (cutscene `c-end`)

**`d-close`**. Plays in `c-end`, on the cards. Outcome-neutral; the pass summary follows on the end screen.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | About half of the militia were killed, wounded or captured. Most of the Crown side's losses fell on its Native allies, particularly the Seneca. No count is printed here: the sources do not agree. | neutral |  | P | 12.3 |
| 2 | M | narrator |  | General Herkimer died on 16 August, after his leg was amputated. About 22 August, Colonel St. Leger lifted the siege. | neutral |  | P | 7.6 |
| 3 | M | narrator |  | Oriska was destroyed, and the Oneida were attacked for the rest of the war. In 1780 one principal village was destroyed. | neutral |  | P | 7.8 |
| 4 | M | narrator |  | The 1784 Treaty of Fort Stanwix secured their lands, but that part was never enforced. New York's purchases eventually cut their land to 32 acres near Sherrill. | neutral |  | P | 10.2 |
| 5 | M | narrator |  | Today the Haudenosaunee include the Oneida Indian Nation, the Oneida Nation of Wisconsin, the Seneca Nation, the Cayuga Nation, the Onondaga Nation, the Saint Regis Mohawk Tribe, the Mohawk Council of Kahnawà:ke, the Six Nations of the Grand River and the Tuscarora Nation. | neutral |  | P | 17.0 |

#### W The flight card (cutscene `c-run`)

**`d-run`**. Plays in `c-run`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You ran back up the road with the rear guard, as about 200 men did. The sources say they were pursued. They do not say what became of each man. | neutral |  | P | 9.2 |

---

## 7. Grading rubric (S to D)

Pass outcomes only (the flight is one, capped at C); fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one counter or flag supplies. Written against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`).

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 30 | Primary objectives done, out of 4 | `primaryDone / primaryTotal`. `o-scout` is failed by N4 `wagons`; `o-hold` by N3 `fall` and `break`, so those runs top out at 3 of 4 |
| `optional` | 25 | `o-herkimer`, `o-wounded`, `o-pairs`, out of 3 | `optionalDone / optionalTotal`. Items closed by a choice still count in the total |
| `choices` | 25 | Mean of the four nodes' `gradeWeight`, hesitations included | `choiceWeights[]` |
| `casualties` | 20 | Neighbours lost in play | `maxLosses` 2. `losses` counts deaths in play of the two actors flagged `countsAsLoss: true`: `neighbour-1` and `neighbour-pair`. Herkimer, Han Yerry, Tyonajanegen, `officer-company` and `officer-junior` (all essential), the scripted casualties and every group never count (S-16, S-17) |
| `time` | 0 | Not used | The beats are timed by the script |
| `accuracy` | 0 | Not used | **No kill score and no accuracy metric**: the Oneida and Crown-side Native groups are fought exactly like the Loyalists, and a hit on any of them is never counted for or against the player (OR Grade inputs; the outline: "Kills are never graded") |
| `stealth` | 0 | Not used | The sweep has no enemy to detect |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 30 }, { metric: 'optional', weight: 25 },
    { metric: 'choices', weight: 25 },
    { metric: 'casualties', weight: 20, maxLosses: 2 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

**How the outline's grade inputs reach the grade.** "Wounded carried" is `o-herkimer` and `o-wounded`. "Discipline (keeping to the circle and the pairs)" is `o-pairs`, `o-hold` and N3's weight. "A neighbour saved" is the `casualties` metric (a neighbour lost costs 10 points) plus `o-wounded`. No Native-side "victory" is scored: the sweep's `o-scout` and the messenger's `o-word` are done by looking and by walking, and the Oneida NPCs' fights have no counter.

### 7.2 Worked examples (recomputed with the formulas in `grading.ts`, by script)

`choices` value = (mean weight + 1) / 2; `casualties` value = 1 - losses / 2; `objectives` and `optional` are ratios.

| Run | Primary | Optional | Choice weights (N1, N4, N2, N3) | Losses | objectives / optional / choices / casualties | Score | Grade |
| --- | ------- | -------- | ------------------------------- | ------ | -------------------------------------------- | ----- | ----- |
| Clean: scouts, report, cover, stand, all optional, no loss | 4 of 4 | 3 of 3 | +1, +1, +1, +1 | 0 | 30.0 / 25.0 / 25.0 / 20.0 | 100.0 | **S** |
| Good: march, ahead, cover, stand, 2 of 3 optional | 4 of 4 | 2 of 3 | +1, 0, +1, +1 | 0 | 30.0 / 16.7 / 21.9 / 20.0 | 88.5 | **A** |
| Ordinary: line at N2, 1 optional, one neighbour lost | 4 of 4 | 1 of 3 | 0, 0, 0, +1 | 1 | 30.0 / 8.3 / 15.6 / 10.0 | 64.0 | **B** |
| Fell back at N3 (neutral), 2 optional | 3 of 4 | 2 of 3 | +1, 0, +1, 0 | 0 | 22.5 / 16.7 / 18.8 / 20.0 | 77.9 | **A** |
| Stayed with the wagons at N4, 1 optional | 3 of 4 | 1 of 3 | 0, -0.75, +1, +1 | 0 | 22.5 / 8.3 / 16.4 / 20.0 | 67.2 | **B** |
| Broke at N3 and rejoined (cap C), 1 optional | 3 of 4 | 1 of 3 | +1, 0, +1, -0.75 | 0 | 22.5 / 8.3 / 16.4 / 20.0 | 67.2 raw B | **C** (cap) |
| Struggling: froze at N2 and N3, no optional, two losses | 3 of 4 | 0 of 3 | 0, 0, -0.25, -0.25 | 2 | 22.5 / 0.0 / 10.9 / 0.0 | 33.4 | **D** |

### 7.3 Outcome caps (schema `gradeCap`)

| Outcome | Cap | Reason |
| ------- | --- | ------ |
| `o-pass-full` | none | The record's course, or better |
| `o-pass-late` | C | You broke from the circle; the best run is no longer the best |

### 7.4 Counters, flags and engine-owned values

Mission flags: `said-wait`, `said-march`, `asked-scouts`, `n1-done`, `n4-done`, `report-planned`, `scout-skipped`, `look-1`, `look-2`, `look-3`, `reported`, `sweep-over`, `ambush`, `in-the-open`, `n2-done`, `n2-helped`, `hit`, `herkimer-carried`, `storm-on`, `circle-live`, `ruse-live`, `held`, `fell-back`, `broke`, `n3-done`, `word-done`, `fight-over`, `n-sortie-told`. **No engine-owned flags (S-27):** the cartridge count is read with `ammoAtMost` (the 3-round warning, the empty box). Stats: `losses` as above; `shotsFired` and `shotsHit` are recorded but not graded. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `low-rounds`, `herkimer-carried`, `said-wait`, `said-march`, `asked-scouts`, `in-the-open`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. The trigger `tr-rounds` was removed with its flag. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: about half of about 800 militia killed, wounded or captured (the usual figures differ widely, section 10.2) and Crown-side losses "much lighter", falling mostly on the Native allies (lesson).

- **The road and the ravine floor.** A militiaman on the open road during the first 12 s (before N2) has about a 12 percent chance of one hit and about 2 percent of dying. Behind a tree (N2 `cover`) the risk is about half; on the road in a line (N2 `line`) it is about x1.4 for 15 s. The Crown-side groups fire from cover at ranges from 15 to 45 m (`fireAt`, G).
- **The circle.** About a 20 percent chance of one hit and 5 percent of dying across the second fight for a player who stays at the edge; about 10 and 2 percent while keeping to the pair in the centre. Breaking (N3 `break`) raises exposure x1.6 for 20 s.
- **The Oneida segments.** No enemy is placed, so exposure is zero, as the sources record: the scouts "detected no enemy", and nothing records a challenge to the messenger.
- **Story:** `fc-killed` becomes a knock-down and recovery.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `ride`, `follow`, `flee`, `crowd`, `line-hold`, `line-advance`, `column-march`, `retreat`, `skirmish`, `scripted`, `volley-by-subdivision`, `charge-bayonet`, `open-order-advance`, `ambush-from-cover`); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** to be matched to the art and engine registries (S-25). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is requested (S-11, S-35). **Camp** column: ADR 0020 decision 10; every Native actor and group has one. The validator warns on a Native actor or group with a fighting behaviour and no `camp`, and errors on a `camp` with any side but `native`.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side, camp | Spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---------- | --------------------- | --------------- | ---- | ----- |
| `herkimer` | Brig. Gen. Nicholas Herkimer | `militia-officer` (stand-in `civilian-gentleman`), mounted (`mount: horse-saddle`, art stand-in) until `tr-hit`; on foot after (see engine gap 7) | patriot | (225, -4), 270 | `scripted` (rides at the column's head; sits at `m-tree` after the carry) | P | `historicalFigure: herkimer-nicholas`; **essential**; unarmed in the engine. His captions restate the sources (section 6). The horse is killed by a scripted casualty on the mount (gap 7) |
| `officer-company` | An officer of your company | `militia-officer` (stand-in `civilian-gentleman`) | patriot | (232, 10), 270 | `line-hold` | P | Composite; **essential**; unarmed. Gives the orders |
| `officer-junior` | A junior officer | `militia-officer` (stand-in) | patriot | (222, 0), 270 | `idle` | P | Composite; **essential**; unarmed. One line, in `d-camp`, restating that Herkimer's junior officers called him a Tory (NPS garrison page) |
| `neighbour-1` | A neighbour from the Flatts (composite) | `militia-man`, `militia-farmer` | patriot | (250, 18), 270 | `column-march:m-lip`, then `line-hold`; wounded by `casualty` at `tr-hit`; `follow:player` on `interact` | P | Composite, invented, flagged on the History Notes card; **`countsAsLoss: true`**; not essential. "The Flatts" is German Flatts, where Herkimer and the column came from (G) |
| `neighbour-pair` | Your pair at the circle (composite) | `militia-man`, `militia-farmer` | patriot | (255, 6), 270 | `column-march:m-lip`, then `flee:z-hill` at `tr-hit`, then `line-hold:z-circle` | P | Composite, invented; **`countsAsLoss: true`**; not essential. The "pair" of Herkimer's order |
| `han-yerry` | Han Yerry | `oneida-man`, `haudenosaunee-trade-cloth` (shared kit, no paint, no feather, no regalia; shirt only, sword at his side; `docs/research/native-dress-oriskany.md` 3.3) | native, **`against-crown`** | (118, -55), 90 | `line-hold` at the circle; wounded by `casualty` at `tr-circle` (the wrist; nothing is shown) | P | `historicalFigure: han-yerry`; Oneida war captain from Oriska (NPS garrison page: "War Captain Honyerry"); **essential**; armed (`trade-gun`, `hatchet`, `small-sword`: the sword and tomahawk are the Oneida Indian Nation's words). **No speech, no kill count.** His captions are `d-circle` 2 only |
| `tyonajanegen` | Tyonajanegen | `oneida-woman`, `haudenosaunee-trade-cloth-f` (provisional: no source describes Oneida women's dress in 1777; native-dress-oriskany.md 3.4) | native, **`against-crown`** | (112, -52), 90 | `line-hold` beside `han-yerry` | P | `historicalFigure: tyonajanegen`; **essential**; armed (`trade-gun`, `pistol`: NPS "two pistols", OIN "a gun"). **No speech.** Cast only with the acts the sources give (section 9). Her captions are `d-circle` 3 and 4 and `d-end` 3 |
| `old-smoke` | Old Smoke | `seneca-man`, `haudenosaunee-trade-cloth` (the shared kit every Native figure wears: no paint, feather, regalia or mark of rank; NN 2.2, 2.3) | native, **`crown`** | (-44, -48), 90 (G: in cover on the north rim with `g-seneca-1`) | `ambush-from-cover` (hidden until the ambush springs at alertness 3, as his group; `retreat:p-crown-withdraw-1` at `tr-end-fight`) | P | `historicalFigure: old-smoke`; a Seneca war captain; **essential**; armed (`trade-gun`, `powder-horn`, as the group). **No speech, no scripted deed, no `casualty`, no kill count; no objective or cutscene touches him.** Presence: NPS ("elected as co-leaders of the combined Six Nations forces") and the DCB ("were all present to lead the Six Nations warriors"). **His position, look and age are the game's (G):** no source gives them. His name label is `Old Smoke`, with the nation label `Seneca` |
| `cornplanter` | Cornplanter | same | native, **`crown`** | (-38, -54), 90 (G: beside `old-smoke`) | `ambush-from-cover`, as `old-smoke`; `retreat:p-crown-withdraw-1` | P | `historicalFigure: cornplanter`; a Seneca war captain; **essential**; armed as the group. **No speech, no scripted deed, no `casualty`, no kill count.** Presence and the G position as for `old-smoke`. His name label is `Cornplanter`, with the nation label `Seneca` |

**Not placed on purpose:** Thaonawyuthe, Joseph Brant, Molly Brant, Sir John Johnson, John Butler, Col. St. Leger, Col. Willett, Col. Gansevoort, Blatcop, the Oneida who posed as an ally of the Crown. They are named in narrator lines and cards only, so no one is placed at a position no source gives and no one is made to speak. Old Smoke and Cornplanter are placed under D-40 (rows above), with no lines; their spot on the north rim is the game's and the History Notes say so (limit 22).

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Side, camp, behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------------------- | ------- |
| `g-column` | Tryon County militia, vanguard (16 shown of about 600) | `militia-man`, `militia-farmer` (farm clothes, hunting shirts; a base from UC 1.1 to 1.3, G: no source describes their coats) | `militia-musket`, `cartridge-box`, `powder-horn` | 16 | column | (240, 10), 270 | patriot; `column-march:m-lip` then `line-hold`; `npc: { troop: 'militia', fireAt: 40, breakAt: 0.6 }` (`breakAt` raised so the vanguard does not break before the script says) | yes |
| `g-wagons` | Supply wagons (5 shown of 15) with drivers | `civilian-farmer`, `wagon` prop | none | 5 | crowd | (60, 8), 270 | patriot; `crowd:z-wagons`; `npc.troop: 'unarmed'`; flee to the east rim at `tr-hit` | yes |
| `g-rear-guard` | Rear guard, outside the ravine (12 shown of about 200) | `militia-man`, `militia-farmer` | `militia-musket` | 12 | line | (95, 0), 270 | patriot; `line-hold`; `flee:p-rear-guard-flee` at `tr-hit`. `npc: { troop: 'militia', fireAt: 40, breakAt: 0.2 }`. Not a verdict on the men: the sources say about 200 fled and were followed | yes |
| `g-oneida` | Oneida with the militia (6 shown of "about 60"; the sources run from 30 to 100) | `oneida-man`, `haudenosaunee-trade-cloth` | `trade-gun`, `powder-horn` | 6 | skirmish | (236, -10), 270 | native, **`against-crown`**; `column-march:m-lip`, then `skirmish` on the vanguard's flank, then `line-hold:z-circle` at `tr-circle`. `npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 }`. **Position in the fight is G**: fighting with the militia is attested, the position is not | yes |
| `g-oneida-scouts` | The scouting party (4 shown) | same | `trade-gun` | 4 | skirmish | (245, 20), 270 | native, **`against-crown`**; `skirmish:p-sweep` (ahead of the player); despawn at `tr-to-ravine`. "A small party" (NPS Oriska) | no (`tr-to-sweep`) |
| `g-loyalists` | Loyalists at the road block: King's Royal Regiment of New York detachments, Indian Department Rangers, and some Hesse-Hanau Jäger (OR source 5; 12 shown; the Jäger are not modelled, a dress gap) | `loyalist-provincial` (new art request; stand-in `civilian-farmer` with a long gun; the coats are not described in any source opened: UC gap) | `brown-bess-long`, `bayonet`, `cartridge-box` | 12 | line | (-130, 0), 90 | loyalist; `ambush-from-cover` at `tr-ambush`; `retreat:p-crown-withdraw-2` at `tr-end-fight`. `npc: { troop: 'regular', fireAt: 40, breakAt: 0.5 }` | no (`tr-ambush`) |
| `g-seneca-1` | Seneca fighters, north rim (5 shown) | `seneca-man`, `haudenosaunee-trade-cloth` | `trade-gun`, `powder-horn` | 5 | skirmish | (-40, -50), 90 | native, **`crown`**; `ambush-from-cover`; `retreat:p-crown-withdraw-1` at `tr-end-fight`. `npc: { troop: 'militia', fireAt: 45, breakAt: 0.5 }` | no (`tr-ambush`) |
| `g-seneca-2` | Seneca fighters, behind the column (5 shown) | same | same | 5 | skirmish | (80, 35), 270 | native, **`crown`**; same as `g-seneca-1`; `retreat:p-crown-withdraw-2` | no (`tr-ambush`) |
| `g-mohawk-1` | Mohawk fighters, south rim (5 shown) | `mohawk-man`, `haudenosaunee-trade-cloth` | same | 5 | skirmish | (-40, 50), 90 | native, **`crown`**; same | no (`tr-ambush`) |
| `g-mohawk-2` | Mohawk fighters, behind the column (5 shown) | same | same | 5 | skirmish | (80, -45), 270 | native, **`crown`**; same; `retreat:p-crown-withdraw-1` | no (`tr-ambush`) |
| `g-turncoats` | Loyalists in turned coats, the ruse (8 shown) | `loyalist-provincial`, a coat-turned look variant (G: the coat colours are in no source opened) | `brown-bess-long`, `bayonet` | 8 | line | (150, -130), 180 | loyalist; `line-advance:m-circle-c` at alertness 2 (no fire) until `ruse-failed`, then alertness 3; `retreat:p-crown-withdraw-1` at `tr-end-fight`. `npc: { troop: 'regular', fireAt: 20, breakAt: 0.4 }` | no (`tr-ruse`) |

**Which nation stood where is not in any source.** OR says only that Native fighters "held both sides and the rear" and that most were Mohawk and Seneca. The level places one Seneca and one Mohawk group on each of the two sides of the pocket, a mixed arrangement chosen so that no nation is made to hold a single side; the History Notes say it is the game's (limit 22). `old-smoke` and `cornplanter` stand in cover beside `g-seneca-1` on the north rim, ordinary members of the line with a name, not set apart as commanders (the DCB gives Old Smoke no individual command or position at Oriskany). **Native headcount on screen:** 20 Crown-side Native fighters against 6 Oneida with the militia and 4 scouts: about 3 to 1 against a real ratio the sources put higher (hundreds to about 60); the notes say the game shows far fewer men than fought.

- **Nation labels, not costume codes.** Because the same kit is used for the Oneida, Mohawk and Seneca (no source dresses them apart, NN 2.2; the ids are nation-named, `oneida-man`, `seneca-man`, `mohawk-man`, `oneida-woman`, but share one outfit), friend and foe are told apart by the engine's side markers and a nation label on look (`Oneida`, `Mohawk`, `Seneca`, `Loyalists`, `Tryon County militia`), never by colour, paint or feather. The label uses the English nation name only, never a self-name (section 10.4).
- **Defender look.** Farm clothes, hunting shirts, low shoes, cartridge boxes or pouches, powder horns, a mix of muskets and fowling pieces (G, UC base); nothing is uniform. German and Dutch murmurs in the camp. No blankets or tents shown beyond the camp's baggage.
- **Crown-side look.** Loyalist provincial dress is a UC gap (the 8th and 34th Foot were at the siege, not in the ravine). The Jäger are not modelled. The coat ruse needs a look variant (coats worn inside out).
- **Head count.** Peak at the circle: `g-column` 16 + `g-oneida` 6 + `g-seneca` 10 + `g-mohawk` 10 + `g-loyalists` 12 + `g-turncoats` 8 + `han-yerry` and `tyonajanegen` 2 + `old-smoke` and `cornplanter` 2 + named and composite actors about 5 = about 71. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player. The scale is about 1 in 40 for the militia and about 1 in 10 for the Oneida; the History Notes say so. The fallback (10 militia, 8 per Native group) applies on every preset if E-11 cannot hold 30 fps on Low.
- **Scripted casualties, both sides alike (G, scaled up from the tolls).** `tr-hit`: `casualty g-column dead` (count 5) and `wounded` (4); `casualty g-rear-guard` is not used (they flee); `casualty neighbour-1 wounded`; `casualty herkimer wounded`. `tr-circle`: `casualty han-yerry wounded`; `casualty g-oneida dead` (count 2) and `wounded` (2); `casualty g-seneca-1 dead` (2) and `wounded` (2); `casualty g-seneca-2 wounded` (2); `casualty g-mohawk-1 dead` (1) and `wounded` (2); `casualty g-loyalists dead` (1) and `wounded` (2). The lesson says most Crown-side losses fell on the Native allies, "particularly the Seneca"; the counts follow that order and are not figures. `tr-ruse`: `casualty g-turncoats` none. The 28 Crown casualties in one ABT table and the 68 warriors and 23 chiefs in another do not reconcile, so none is printed.

### 8.3 Props, horses and sounds

- **Props.** The corduroy log road (a narrow road of logs across the marsh creek, lesson); the creek; the ravine rims; stacked arms, cooking fires and baggage at the camp; 15 wagons (5 shown, with teams); a saddle at `m-tree`; the grove at the circle; powder smoke thickening from the first volleys and drifting into the rain; the storm (heavy rain, thunder, wet leaves). No fort and no village (off the crop). **No body is shown at close range, no wound, no mutilation prop, no scalp, no trophy** (section 9).
- **Horses.** Herkimer's, until `tr-hit` (gap 7). No other.
- **Sounds.** Section 1.2 lists the ids. No spoken voice, and **no music through the fight** and none during the storm. Volleys from several sides at once, wagons, the creek, thunder, rain, wounded men calling in several languages.

---

## 9. Depiction and respectful-handling notes

Tier A. Every item here is checked against `native-nations.md` 2.1 to 2.5 and ADR 0022.

- **Violence and the toggle.** The mission has fighting: the ambush, the ravine, the circle. The BRIEF's **Blood and Gore toggle** (E-17, default on) governs it. On: dark stains and a small spray at close range, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse. **Neither setting** shows a close-up of a wound, a body part, a scalp or any mutilation. **No scalping prop or animation, no torture, no trophy for any side** (NN 2.3, 2.5). No kill counter is shown, scored or recorded in the grade. The player is never offered violence against a wounded, captive or helpless person (S-34).
- **Hand to hand** is musket, butt and bayonet for the militia and Loyalists, and the same close fighting for the Native groups, with the same animation sets for every group. The lesson lists "knives, hatchets, clubs, and spears" as the weapons of the hand-to-hand fight; OR says to treat the list as the lesson's, not a documented kit, so the game does not give one side a prop the other lacks. Han Yerry's sword and tomahawk are the Oneida Indian Nation's words and appear as props on him only.
- **Prisoners.** The NPS lesson says "many" militia were taken prisoner. No source opened says what happened to them. The game shows no prisoner scene and does not guess; the `fc-taken` fail and its message say the record is silent. This is not left to the player's imagination as an atrocity: the message names what is unrecorded.
- **Haudenosaunee fought Haudenosaunee, and both sides get the same dignity.** The Crown-side Seneca and Mohawk are political actors with leaders the sources name, not a menace: the narrator names Old Smoke and Cornplanter (elected war captains) and Joseph Brant (a Mohawk captain) in the same plain register as Han Yerry and Tyonajanegen, and Old Smoke and Cornplanter stand on the field as named figures, as Han Yerry and Tyonajanegen do. The word "ambush" is the sources'; the narrator does not call the Crown-side fighters "attackers", "savages" or "hostile". Their side is shown in their own nations' terms where a nation-run line exists (the Onondaga Nation's chronology, and Six Nations of the Grand River on the war, both in History Notes `limits`, subject to the CREDITS rows in section 16). No group is called "the Indians" in any caption, label, card, HUD line or Codex heading.
- **Losses on every side.** The Oneida lose people too: scripted casualties fall on the Oneida, the Seneca, the Mohawk, the Loyalists and the militia (section 8.2). No count is printed for any Native nation (the sources do not reconcile).
- **Oneida segments.** Two composite roles built on two documented acts. `sex: 'choice'` is recommended (Q2): women were at the fight (Tyonajanegen, NPS and OIN; "including women and children", Schuyler, 1778, as quoted by the Oneida Indian Nation), and no source says the scouts or the messenger were men. The roles have **no invented inner life, no spoken line, no ceremony, no tracking trope, no vision, no "sixth sense"** (NN 2.3). The sweep is plain looking: three checks and a report. The messenger beat is a run along a road. Neither segment is a stealth segment, because no source records anyone to hide from.
- **The Oneida decision.** Told in the nations' own words and with the difference named: the Oneida Indian Nation ("chose the colonists", "at terrible cost"), the Oneida Nation of Wisconsin ("as independents"; the nation as a whole "had not swayed from a neutral position to a declaration of war"), and the NPS (allies of the Americans). `d-s1` quotes the first two attributed; History Notes `limits` 7 gives the second sentence and the NPS. The game does not choose.
- **Han Yerry** is an Oneida war captain named by the NPS ("War Captain Honyerry") and the Oneida Indian Nation. He is shown wounded at the wrist and fighting on, as the Nation says. **No kill count is printed or implied**: "killed nine of the enemy" is in the NPS Oneida article and the garrison page and absent from the NPS person page (OR Uncertain 14), and the game does not use it. His name's gloss is History Notes only.
- **Tyonajanegen** is cast with the documented acts and no more: two pistols prepared the night before (NPS), reloading his gun (NPS: when his wrist was wounded; Oneida Indian Nation: "her account says" again and again, while he was on horseback), riding through the valley with word after the battle (NPS). The two accounts are both given and the note says they differ. She is not a helper in the background: her acts are stated as acts.
- **Joseph Brant.** "Takes part" and "the sources differ on what he did." No scripted deed, no word, no position (NPS: part of the ambush force; Oneida Indian Nation: "the precise role he played is unknown" and "no one claimed he held command"). History Notes `limits` 5.
- **Old Smoke and Cornplanter.** Visible named NPCs with the Seneca fighters of the Crown side (ADR 0019 D-40, confirmed 2026-12-07), and named once by the narrator in `d-ambush` 2 with the NPS wording (elected leaders of the Native fighters). **No line, no scripted deed, no `casualty`, no kill count, no objective, no cutscene focus.** They act as the members of their group act, and the engine keeps them alive (`essential`). They wear the base every Native figure wears: no paint, feather, regalia, mark of rank or added stature, because no source dresses or describes them (NN 2.2 and 2.3). Presence rests on two sources (the NPS British Allied Forces page; the DCB: Old Smoke, Cornplanter and Brant "were all present to lead the Six Nations warriors"). **The position is the game's** (History Notes limit 22); the DCB gives Old Smoke no individual command or position at Oriskany, so they stand in their group's line, not apart. They get the same dignity as Han Yerry and Tyonajanegen: a name, the same animation sets and a place in the field.
- **Thaonawyuthe (Governor Blacksnake).** Not placed. His last sentence about the blood is in History Notes `limits` 12 as a memoir dictated years later, with the NPS caution that he overstated the militia and wrongly gave it cannon. The "Beast" sentence from the same quotation is not used: it would turn one man's later recollection into a characterisation of the Seneca (OR Attested words).
- **Molly Brant.** One narrator line (`d-intro` 4): she sent word to St. Leger. She is not an NPC. The contested point about her house (the lesson says it was looted and given to an Oneida chief; the Oneida Indian Nation says it knows of no evidence the Oneida drove her out) is History Notes only.
- **Dress and body.** Built from `docs/research/native-dress-oriskany.md` (the art spec, MD-16d): one plain Haudenosaunee trade-cloth kit (linen shirt, breechcloth, wool leggings, moccasins, a blanket carried rolled) for the Oneida, Mohawk and Seneca, named by nation (`oneida-man`, `oneida-woman`, `seneca-man`, `mohawk-man`). Hair and head wear are shown as no source-backed fact (bare heads, plain hats or headscarves on a minority). **No war paint, no feathers, no headdress, no regalia, no beaded kilt or sash** (NN 2.3: no source dates them for 1777). A distinct face per person (NN 2.6): unique faces for the pool heads of each nation, never a shared template. **Dress for each nation is a gap** (NN 2.2); the notes say so.
- **Sound.** No whoops, no drums, no flute, no Native music (NN 2.3, 2.4).
- **Language.** No Native-language word is printed (NN 2.4 rule 6). Names of people are the forms the NPS and the Nations use; no nation's self-name appears on a card or caption (section 10.4).
- **Militia and Loyalists** are farmers and neighbours with their own reasons, German and Dutch as well as English speakers, tired, frightened and steady by turns. The lesson says the valley's German, Dutch and English settlers distrusted each other long before the war (OR); no caption mocks anyone. The Loyalists are not villains: they are the men from the same valley on the other side (the History Notes say Herkimer's brother Han Yost was with the Crown).
- **The fort.** Fort Schuyler is off the crop. Willett's sortie is told, with no loot shown.
- **Invented people.** The militiaman, the junior officer, `officer-company`, `neighbour-1`, `neighbour-pair` and both Oneida role characters are not historical. The History Notes say so.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (word counts from the text below; target 200 or fewer for `whatHappened` plus `dramatized`, M12 test)

**`whatHappened`** (132 words)

> On 6 August 1777 about 800 Tryon County militia and a party of Oneida marched to relieve Fort Schuyler (Fort Stanwix). In a ravine near Oriska, Loyalists blocked the road, and Mohawk and Seneca fighters held its sides and rear. General Herkimer was shot in the leg, and about 200 men of the rear guard ran. A storm stopped the fight for nearly an hour, and the militia fought on from a circle on a hillside. Haudenosaunee fought Haudenosaunee. About half the militia were killed, wounded or captured. Today the Haudenosaunee nations include the Oneida Indian Nation, the Oneida Nation of Wisconsin, the Seneca Nation, the Cayuga Nation, the Onondaga Nation, the Saint Regis Mohawk Tribe, the Mohawk Council of Kahnawà:ke, the Six Nations of the Grand River and the Tuscarora Nation.

**`dramatized`** (three short lines, 64 words; 132 + 64 = 196)

1. The militiaman, his neighbors and the officers are invented, and so are their lines. Herkimer's lines restate what the sources say he did or said.
2. No Oneida, Mohawk or Seneca person speaks. The Oneida scout and messenger are composites built on two recorded acts.
3. Where each nation stood, and where Old Smoke and Cornplanter stood, is not recorded. The game's placement is a guess.

**What the sources cannot settle** (`limits`, shown under its own heading). Every figure and nation named below is given with the source that gives it; none is printed on a card. The numbers in the first column are the ones the script cites ("limit 5", "limits 6 to 9").

| # | Limit | Sources and wording |
| - | ----- | ------------------- |
| 1 | **Militia strength.** About 800 men, a vanguard of about 600, 15 wagons, a rear guard of about 200 | NPS lesson, ABT, NPS garrison page. The count is rounded in every source |
| 2 | **Militia losses.** The sources do not agree, so the card says "about half" | ABT gives 385 killed, 50 wounded and 30 missing or captured (465) and, elsewhere on the page, 555; the NPS garrison page says "around 500 of the 800"; the NPS lesson says "only about 150 of the 800" survived "without serious injury"; the Journal of the American Revolution says "nearly 50 percent"; the Oneida Nation of Wisconsin says "more than 500". |
| 3 | **Crown-side losses.** No figure is printed | ABT lists 7 killed and 21 wounded (28); NPS "The Battle at Oriska" says "around 60 Indians killed or wounded"; the Journal of the American Revolution says "most accounts" give 68 warriors and 23 war chiefs, with no source named; the NPS lesson says the losses were "much lighter", most of them among the Native allies and particularly the Seneca. These cannot all be true. |
| 4 | **How many Native fighters, on each side.** No figure is printed | For the Crown side: about 400 Mohawk with Johnson (ABT), "roughly 500 Indians, mostly Mohawk and Seneca" (NPS Oriska), 400 to 800 (Journal of the American Revolution), 700 to 1,000 in the whole siege force (NPS Fort Stanwix), "about 800" under Brant (NPS lesson). For the Oneida: "about 60" (ABT; Oneida Indian Nation), "roughly 30 to 100" (NPS garrison page), "about fifty in number, including women and children" (Schuyler, 1778, as the Oneida Indian Nation quotes him), "perhaps a hundred" (a recollection of 1877, same source), "a small party" (NPS Oriska). The Oneida Nation of Wisconsin says "it is believed" more than 30 Oneida warriors died. |
| 5 | **Joseph Brant's part.** "Took part", and no more | NPS: part of the ambush force, with orders to attack the rear and cut off retreat, only partly done because the trap was sprung early. Oneida Indian Nation: "the precise role he played is unknown" and "no one claimed he held command or chose the ambush site". Daniel Claus, 1778, wrote that he "signalised himself highly". A Seneca veteran in 1850 gave him "about 50 or 60 Mohawks" (as OR records it). |
| 6 | **Who led the Crown side.** | NPS Fort Stanwix: Sir John Johnson held overall command of the Loyalist and Native force at the ambush; Old Smoke and Cornplanter, two Seneca war captains, were elected co-leaders of the combined force of the Six Nations; Brant commanded his own unit; "early histories wrongly put him in command of the Indian forces". The 2001 NPS lesson still puts the Native fighters "under the command of Joseph Brant". The Dictionary of Canadian Biography says Old Smoke, Cornplanter and Brant "were all present to lead the Six Nations warriors" at Oriskany and gives none of them a command or position there. The game shows Old Smoke and Cornplanter as named figures with the Crown-side Native force; where they stand is the game's (limit 22). |
| 7 | **Was the Oneida decision the nation's?** | The Oneida Indian Nation says the Oneida opposed war, then "chose the colonists", with "fidelity, effectiveness, and at terrible cost". The Oneida Nation of Wisconsin says that by the summer of 1777 "many Oneida warriors had decided to show their support for the Colonial Army as independents" and that "the Nation as a whole had not swayed from a neutral position to a declaration of war". The NPS describes the Oneida as allies of the United States. The note gives all three and does not choose. |
| 8 | **Which nations fought for the Crown.** | NPS lesson: the Mohawk, Onondaga, Cayuga and Seneca chose the Crown, and both sides "counted among their forces members of all six nations". Onondaga Nation chronology (6 August 1777): "Oneidas and Tuscaroras fought on the Patriot side. Mohawks, Onondagas, Cayugas, and Senecas fought on the British side." NPS Fort Stanwix: small numbers of Cayuga, Onondaga, some Tuscarora and some Oneida joined the British at a second grand council. NPS Six Nations page: the Confederacy split "with not only nation fighting nation, but individuals within each nation taking different sides". In the sources opened for this script, the nations placed on the ground at Oriskany are the Oneida (with the militia) and the Mohawk and Seneca (with the Crown); the captions name no others. |
| 9 | **The Tuscarora.** | The NPS lesson and the Onondaga chronology say the Tuscarora sided with the Americans. No source opened places Tuscarora fighters at Oriskany, so none are shown, and the nation is named only in the closing line. |
| 10 | **Who fired first.** | ABT: "some Native warriors at the rear"; the NPS lesson: the Seneca, "slightly premature"; the Journal of the American Revolution: they "appeared" to fire too soon. The captions say the ambush was sprung early and the sources differ; the narrator names no nation. |
| 11 | **When Willett's sortie happened.** | The NPS lesson puts it between 2 and 4 p.m.; ABT has it by 11 a.m. The game tells it in the afternoon and flags the difference. |
| 12 | **Thaonawyuthe (Governor Blacksnake).** Not placed, not quoted in a caption | A Seneca war leader who fought at Oriskany. He dictated a memoir years later (Abler, *Chainbreaker*, 1989), and the NPS says he overstated the size of the militia and wrongly said it had three cannon. The lesson quotes him, and the note uses only the last sentence of that quotation: "The blood shed made a stream running down on the sloping ground." It is given as a recollection dictated years after the fact. The rest of the NPS quotation is left out: one man's later recollection should not stand for the Seneca. |
| 13 | **Han Yerry.** | The NPS writes his name "Hon Yerry" (the lesson), "Honyerry" (the garrison page) and "Han Yerry Tewahangarahken", glossed "He Who Takes Up the Snowshoe"; his other spellings run to a dozen. His birth year is c. 1724 (NPS) or c. 1720 (Oneida Indian Nation). The NPS Oneida article and the garrison page say he is said to have killed nine of the enemy, a line repeated from a 1777 newspaper per the Oneida Indian Nation; the NPS person page does not say it. The game prints no count. The garrison page also names the Oneida warrior Blatcop; no act of his is told here. |
| 14 | **Tyonajanegen.** | NPS: she prepared two pistols the night before, reloaded his gun when his wrist was wounded and rode through the valley with word after the battle; the page names no sources of its own. Oneida Indian Nation: "her account says" she loaded his gun repeatedly while he was on horseback, and fought with a gun and pistols for six hours. The sources differ on the pistols and on whether she fired herself. "Two Kettles Together" is the name Europeans used for her (NPS). |
| 15 | **Molly Brant's house.** Not told in the game | The NPS lesson says her house was looted after she fled and given to the Oneida chief Hon Yerry. The Oneida Indian Nation says it knows of no evidence that the Oneida drove her out. |
| 16 | **The coat ruse.** | The NPS credits John Butler; ABT says it failed. No first-hand account was opened. |
| 17 | **The Central Council fire.** Not used | An Onondaga sachem or Oneida chiefs, in January 1777, said the council fire was put out (the Journal of the American Revolution's footnote disagrees with its text); the NPS lesson says the fire was put out "due to deaths of sachems and chiefs caused by disease". The speaker and date are uncertain. |
| 18 | **Prisoners.** The game shows none | The NPS lesson says "many Rebels were taken prisoner" by the Crown's allies. No source opened says what happened to them. |
| 19 | **Herkimer.** | He died on 16 August (ABT; the NPS says "ten days later", the lesson "11 days"). Whether his leg was cut off at his home or at Fort Dayton differs by source. "I will face the enemy" is ABT's wording, with no original named. The pipe he smoked on the saddle is on the NPS person page and in no other source opened, and is not shown. |
| 20 | **When the siege was lifted.** | ABT: by the 21st. The NPS lesson: early on the 22nd. The card says about 22 August. |
| 21 | **The ravine.** Every measurement is a guess | The lesson names the creek "Oriska (Oriskany)"; the older landmark form is said to call it "Battle Brook" (search result only). About 35 feet deep and moderately steep is from a search summary of the landmark nomination form, which could not be read. The sources place the ravine six miles east or southeast of the fort. |
| 22 | **Which nation stood where, and where Old Smoke and Cornplanter stood.** | No source says. The level places one Seneca and one Mohawk group on each side of the pocket, so that no nation holds only one side. The Oneida position is also not recorded; "fighting with the militia" is. Old Smoke and Cornplanter stand in cover beside one Seneca group on the north rim: the NPS and the DCB put them with the Crown-side force and no more, so that spot is a guess. |
| 23 | **Dress.** | As the data limit (reworded in MD-16d, sources Six Nations Polytechnic lesson and Kane): one plain trade-cloth kit for all three nations; no source describes hair or head wear at Oriskany, or Oneida women's dress in 1777; none of them wears paint, feathers or regalia, as the game's choice and not a claim; a gun on every figure although the one Seneca recollection says "a few guns". The militia's and the Loyalists' coats are not described in any source opened. Full evidence table: `docs/research/native-dress-oriskany.md` section 2. |
| 24 | **The Oneida messenger.** | The NPS garrison page says an Oneida brought Willett word that the camps were largely deserted on 6 August, and that, before Willett set out, another Oneida posed as an ally of the Crown and gave a British detachment false information that sent it marching toward Oriskany. The page names no one and gives no route. The game's route and the messenger's role are invented. |
| 25 | **Scale and compression.** | The game shows about 70 people, not 1,500 or more; moves the camp and the hill closer to the ravine; fits about six hours into about fourteen minutes; and tells the sortie rather than showing it. |
| 26 | **The Oneida scouts.** | The lesson says they "detected no enemy". It does not say how many scouts there were or whom they told. The scouts' report to the officers (N4 `report`) is the game's. |

**The Haudenosaunee nations today** (the closing line, per NN 2.1 rule 4). The card ends with the nine nations named above, from the addresses in `native-nations.md` 1.1. No nation reviewed this script or any line of it.

### 10.2 Sources shown under the card (`sources`, title and address)

1. National Park Service, Teaching with Historic Places, "The Battle of Oriskany: 'Blood Shed a Stream Running Down'" (Kusch and Jones, 2001): https://www.nps.gov/teachers/classrooms/upload/TwHP-Lessons_79oriskany.pdf
2. National Park Service, "Siege 1777: The British Allied Forces" (Fort Stanwix National Monument): https://www.nps.gov/fost/blogs/siege-1777-the-british-allied-forces.htm
3. National Park Service, "Siege 1777: The Garrison of Fort Schuyler": https://www.nps.gov/articles/000/siege-1777-the-garrison-of-fort-schuyler.htm
4. National Park Service, "The Battle at Oriska": https://www.nps.gov/articles/000/the-battle-at-oriska.htm
5. National Park Service, "The Oneida Nation in the American Revolution": https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm
6. National Park Service, "The Six Nations Confederacy during the American Revolution": https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm
7. National Park Service, "Tyonajanegan or Two Kettles Together": https://www.nps.gov/people/tyonajanegan-or-two-kettles-together.htm
8. National Park Service, "Tewahangarahken (Han Yerry Doxtader)": https://www.nps.gov/people/tewahangarahken-han-yerry-doxtader.htm
9. National Park Service, "Thayendanegea (Joseph Brant)": https://www.nps.gov/people/joseph-brant-thayendanegea.htm
10. National Park Service, "Thaonawyuthe (Governor Blacksnake)": https://www.nps.gov/people/thaonawyuthe.htm
11. National Park Service, "Nicholas Herkimer": https://www.nps.gov/people/nicholas-herkimer.htm
12. National Park Service, "John Butler": https://www.nps.gov/people/john-butler.htm
13. Oneida Indian Nation, "The Oriskany Battle of Oneida Hanyery and Mohawk Joseph Brant" (the Nation's own page; no author or date shown): https://www.oneidaindiannation.org/the-oriskany-battle-of-oneida-hanyery-and-mohawk-joseph-brant
14. Oneida Indian Nation, "Oneidas and the Birth of the U.S." (the Nation's own page): https://www.oneidaindiannation.org/oneidas-and-the-birth-of-the-u-s
15. Oneida Nation of Wisconsin, "The Weekly Historical Note: The Battle at Oriskany," Nicolas Reynolds, 10 August 2009 (the Nation's own publication): https://oneida-nsn.gov/wp-content/uploads/2016/04/12.1-09.08.10-The-Battle-at-Oriskany.pdf
16. Onondaga Nation, "A Chronology of Major Events Affecting the Onondagas Before and After the American Revolution, 1763 to 1832" (2012; the Nation's own page): https://www.onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/
17. American Battlefield Trust, "Oriskany Battle Facts and Summary": https://www.battlefields.org/learn/revolutionary-war/battles/oriskany
18. Brady J. Crytzer, "Longhouse Lost: The Battle of Oriskany and the Iroquois Civil War," Journal of the American Revolution, 30 July 2020: https://allthingsliberty.com/2020/07/longhouse-lost-the-battle-of-oriskany-and-the-iroquois-civil-war/
19. Dictionary of Canadian Biography, "Kaieñˀkwaahtoñ (Sayenqueraghta) (Old Smoke)": https://www.biographi.ca/en/bio/kaienkwaahton_4E.html
20. Thomas S. Abler, ed., *Chainbreaker: The Revolutionary War Memoirs of Governor Blacksnake* (University of Nebraska Press, 1989), cited through the NPS page on Thaonawyuthe and not read.
21. Seneca Nation of Indians, official website (the Nation's own site; named in the closing line, no history taken from it): https://www.sni.org
22. Cayuga Nation, official website (the Nation's own site; as above): https://www.cayuganation-nsn.gov
23. Saint Regis Mohawk Tribe, official website (the Tribe's own site; as above): https://www.srmt-nsn.gov
24. Mohawk Council of Kahnawà:ke, official website (the Council's own site; as above): https://www.kahnawake.com
25. Six Nations of the Grand River, official website (the community's own site; as above): https://www.sixnations.ca
26. Tuscarora Nation, official website (the Nation's own site; as above): https://tuscaroranation.org

The card shows, for each nation-run source, that it is the nation's own publication, and for each other source that it is institutional or secondary. It does not say, in any wording, that a nation reviewed, approved or took part in this game (NN Part 4).

### 10.3 What the History Notes say about the two Oneida roles and the invented route

The card's `dramatized` lines 1 and 2 and `limits` 24 and 26 carry this. The longer "Learn more" panel adds one paragraph: "The scout and the messenger have no speech because no source records one. Their acts are the two the sources record. Where the Oneida stood in the fight, who the messenger was and how he or she reached Willett are not recorded."

### 10.4 Codex entries and self-names

A nation's own name goes in the Codex, attributed, and never on a card or in a caption (ADR 0022). If the Codex entry "The Six Nations in 1777" is built for this mission, it can give the self-names as the NMAI *Haudenosaunee Guide for Educators* (2016) gives them (Mohawk: Kanien'kehá:ka; Oneida: Onayotekaono, written Onyota'a:ka in the NMAI form recorded in NN 1.1; Onondaga: Onundagaono; Cayuga: Guyohkohnyoh; Seneca: Onondowahgah; Tuscarora: Skaruhreh), with each spelling labelled as the guide's and a note that the nations' own sites may write them differently (NN 1.1). Pronunciations are the guide's too (NN 2.4). No other language word appears.

---

## 11. Tier A checklist (for the architect's line-by-line check against `native-nations.md`)

**How to read this.** Every line or placed figure in the doc that makes a claim about a Native person or nation is listed once, with the source it rests on and the CREDITS Native row that carries it. Row names are short forms of the rows in the "Native history sources" table of `CREDITS.md` (73 data rows after MD-16b; 61 before):

| Key | CREDITS row (as it stands today) |
| --- | -------------------------------- |
| **C1** | Oneida Indian Nation, "The Oriskany Battle of Oneida Hanyery and Mohawk Joseph Brant" (nation-run; M9 and M16) |
| **C2** | Oneida Indian Nation, "Oneidas and the Birth of the U.S." (nation-run; M16, M17) |
| **C3** | Oneida Nation of Wisconsin, "The Weekly Historical Note: The Battle at Oriskany" (nation-run; M16, M17) |
| **C4** | NPS, "The Oneida Nation in the American Revolution" (M9, M16, M18, M24; its M16 text corrected in MD-16b) |
| **C5** | NPS, Teaching with Historic Places, "The Battle of Oriskany" (the lesson; M16, widened) |
| **C6** | NPS, "Siege 1777: The Garrison of Fort Schuyler" (M16, widened) |
| **C7** | NPS, "Tyonajanegan or Two Kettles Together" (M16) |
| **C8** | NPS, "Tewahangarahken (Han Yerry Doxtader)" (M16) |
| **C9** | NPS, "Thayendanegea (Joseph Brant)" (M16) |
| **C10** | NPS, "Thaonawyuthe (Governor Blacksnake)" (M16) |
| **C11** | Onondaga Nation, chronology and "Timeline" (nation-run; M9, M14, M16) |
| **C12** | NPS, "The Six Nations Confederacy during the American Revolution" (M14, M16) |
| **C13** | NMAI, Haudenosaunee Guide for Educators, 2016 (About, M3, M9, M16) |
| **P1 to P6** | Rows added in MD-16b (institutional or scholarly, labelled so on the table). P1 NPS "Siege 1777: The British Allied Forces"; P2 NPS "The Battle at Oriska"; P3 NPS "Konwatsi'tsiaienni, Molly Brant"; P4 Dictionary of Canadian Biography, Old Smoke; P5 ABT "Oriskany Battle Facts and Summary"; P6 Journal of the American Revolution, Crytzer, "Longhouse Lost" |
| **N1 to N6** | Rows added in MD-16b for the nation's own official site (each opened 2026-12-07): N1 Seneca Nation of Indians (sni.org); N2 Cayuga Nation (cayuganation-nsn.gov); N3 Saint Regis Mohawk Tribe (srmt-nsn.gov); N4 Mohawk Council of Kahnawà:ke (kahnawake.com); N5 Six Nations of the Grand River (sixnations.ca); N6 Tuscarora Nation (tuscaroranation.org) |

**Status.** **OK** = the row exists and its "Used in" text covers the claim. Every row was marked WIDEN or NEW in MD-16a; MD-16b (2026-12-07) widened or added each, so every status below reads OK, with the row named. The final list is in 16.2.

### 11.1 Captions, cards and options

| # | Where | Native claim (exact wording or fact) | Source | Row | Status |
| - | ----- | ------------------------------------ | ------ | --- | ------ |
| 1 | `d-intro` 2 | "A party of Oneida marches with them." | NPS lesson ("a small party"), NPS garrison page | C5, C6 | OK |
| 2 | `d-intro` 4 | Molly Brant, a Mohawk woman, sent word to St. Leger that the militia was ten to twelve miles away (the evening of 5 August) | NPS lesson (OR Timeline, 5 Aug). The NMAI says she passed the Americans' plans to the British (NN 3.3) | C5 | OK (C5 widened in MD-16b); P3 added for her person page |
| 3 | `d-intro` 5 | "Haudenosaunee will fight Haudenosaunee" | NPS lesson ("brother to fight brother"), ABT ("the first on this scale"), NPS Oriska | C5 | OK |
| 4 | `d-n1-scouts` (I, spoken by `officer-company`) | The Oneida "are going out ahead already, and along both sides" | NPS lesson ("detected no enemy"; scouts ahead and to the sides) | C5 | OK. No Native person speaks it |
| 5 | `d-s1` 1 | Oneida Nation of Wisconsin: "many Oneida warriors had decided to show their support for the Colonial Army as independents" | Nicolas Reynolds, 10 Aug 2009, the Nation's own page | C3 | OK |
| 6 | `d-s1` 2 | Oneida Indian Nation: its people "chose the colonists" with "fidelity, effectiveness, and at terrible cost" | The Nation's own page | C2 | OK |
| 7 | `d-s1` 3 | "You are an Oneida of Oriska. A small party will go out ahead of the column." (the role) | "A small party" (NPS Oriska); Oriska a village "composed mostly of Oneida" (Oneida Nation of Wisconsin) | C3; P2 for "a small party" | OK (P2 added in MD-16b for "a small party"; C3 for Oriska) |
| 8 | `d-n4-ahead`, `d-n4-hesitate` | "The Oneida went out ahead of the column and to its sides. The National Park Service lesson says so." | NPS lesson | C5 | OK |
| 9 | N4 `report`, `d-n4-report`, `d-sweep` 5 and 6 | The scouts' report to the officers: that they found no enemy | Finding: NPS lesson ("detected no enemy"). **The report to the officers is the game's** (G), stated in the caption as "No source says a scout did more than report what was found" | C5 | OK for the finding; the report is flagged G, and no Oneida person speaks it |
| 10 | `d-sweep` 4 | The Oneida scouts "detected no enemy." | NPS lesson | C5 | OK |
| 11 | `d-ambush` 1 | "Native fighters, mostly Mohawk and Seneca, hold its sides and the rear." | NPS Oriska ("roughly 500 Indians, mostly Mohawk and Seneca"); NPS lesson (Native fighters on the sides and rear, "a U-shaped pocket") | C5 for sides and rear; P2 for "mostly Mohawk and Seneca" | OK (P2 added in MD-16b; C5 widened) |
| 12 | `d-ambush` 2 | "Sir John Johnson commands the force." | NPS Fort Stanwix ("Johnson held overall command of the Loyalist and Native force") | P1 | OK (P1 added in MD-16b). Johnson is not Native |
| 13 | `d-ambush` 2 | "Old Smoke and Cornplanter, two Seneca war captains, have been elected leaders of its Native fighters." | NPS Fort Stanwix | P1, P4 | OK (P1 and P4 added in MD-16b). The same sources carry the named figures, `old-smoke` and `cornplanter` (rows 42 and 43) |
| 14 | `d-ambush` 3 | "Joseph Brant, a Mohawk captain, takes part. The sources differ on what he did." | NPS Brant page (part of the ambush force); Oneida Indian Nation ("the precise role he played is unknown") | C9, C1 | OK |
| 15 | `d-ambush` 4 | The shots begin early; "the sources differ on who fired first" (no nation named) | ABT, NPS lesson, JAR | none (no Native claim in the caption) | OK. Limit 10 names the sources |
| 16 | `d-circle` 1 | "Oneida from Oriska fight beside the militia. The sources do not say where they stood." | NPS garrison page ("Oneida fought with Herkimer at Oriskany"); NPS lesson; Oneida Indian Nation | C6, C5, C1 | OK |
| 17 | `d-circle` 2 | Han Yerry, an Oneida war captain from Oriska, was shot through the right wrist and, the Oneida Indian Nation says, fought on "with a sword and a tomahawk" | NPS Han Yerry page (the wrist; Oriska); NPS garrison page ("War Captain Honyerry"); Oneida Indian Nation (the sword and tomahawk) | C8, C1; "war captain" in C6 | OK (C6 widened in MD-16b for "War Captain"). No kill count |
| 18 | `d-circle` 3 | "His wife, Tyonajanegen, had prepared two pistols the night before. The National Park Service says she reloaded his gun when his wrist was wounded." | NPS Tyonajanegan page | C7 | OK |
| 19 | `d-circle` 4 | The Oneida Indian Nation says "her own account has her loading his gun again and again while he was on horseback. The two accounts differ." | Oneida Indian Nation ("her account says") | C1 | OK |
| 20 | `d-ruse` | (No Native claim.) The coat ruse is credited to John Butler by the NPS | NPS John Butler page | none | OK (Loyalist, not Native). Listed because it is told next to the Native groups |
| 21 | `d-s2` 1 | "An Oneida brought Lt. Col. Willett word that the camps of the Crown's allies around the fort were largely deserted." | NPS garrison page ("the Indian and Loyalist camps were largely deserted on August 6th") | C6 | OK |
| 22 | `d-s2` 2 | Before Willett set out, "another Oneida passed as an ally of the Crown and gave the British detachment false news" that sent it marching toward Oriskany | NPS garrison page | C6 | OK (C6 widened in MD-16b) |
| 23 | `d-s2` 3 and 4 | Willett's sortie of about 250; "so sudden and rapid" that "the enemy had not time to form"; "without the loss of a single man" | NPS garrison page | C6 | OK (C6 widened in MD-16b) |
| 24 | `d-end` 1 | "By about four in the afternoon the Native allies of the Crown have left the field, and then the Loyalists." | NPS lesson (OR Timeline: the Native allies and then the Loyalists left about four); NPS garrison page | C5 | OK (C5 widened in MD-16b) |
| 25 | `d-end` 3 | Tyonajanegen "rode through the valley after the battle to give word" | NPS Tyonajanegan page | C7 | OK |
| 26 | `d-close` 1 | "Most of the Crown side's losses fell on its Native allies, particularly the Seneca." | NPS lesson ("much lighter", mostly among the Native allies, particularly the Seneca) | C5 | OK (C5 widened in MD-16b) |
| 27 | `d-close` 3 | "Oriska was destroyed, and the Oneida were attacked for the rest of the war. In 1780 one principal village was destroyed." | NPS Oneida article ("One of the principal Oneida villages was destroyed in 1780", no village named); Oneida Indian Nation ("Their once tranquil village of Oriska was destroyed"; "In 1780, the Oneida fortress at present day Oneida Castle also was destroyed"); NPS lesson | C4, C5, C2 | OK. MD-16b removed the name "Kanonwalohale" and the word "burned": neither the NPS article nor the Oneida Indian Nation page uses them |
| 28 | `d-close` 4 | "The 1784 Treaty of Fort Stanwix secured their lands, but that part was never enforced. New York's purchases eventually cut their land to 32 acres near Sherrill." | NPS Oneida article, opened 2026-12-07: a provision of the 1784 treaty "secured the Oneida and Tuscarora their traditional lands", and "the new government never enforced this part of the treaty"; the process of New York purchases "eventually reduced the Oneidas' land holdings down to a small reservation of 32 acres" near the modern city of Sherrill | C4 | OK. MD-16b removed "by 1846": the article gives no year for the 32 acres (its paragraph names 1784, 1785 and 1788), so the caption says "eventually" |
| 29 | `d-close` 5 and `whatHappened` | The nine nations named as the Haudenosaunee nations today | C13 (the six nations' names); the nine governments each carry a row for the nation's own site: C2 (Oneida Indian Nation), C3 (Oneida Nation of Wisconsin), C11 (Onondaga Nation), and N1 to N6 (Seneca Nation of Indians, Cayuga Nation, Saint Regis Mohawk Tribe, Mohawk Council of Kahnawà:ke, Six Nations of the Grand River, Tuscarora Nation) | C13 (the six nations' names) for the roll; **NEW** for the nine present-day governments | OK. All nine rows exist (MD-16b); each nation's own page was opened 2026-12-07 and confirmed to load. The rows cite the sites for the Nation's existence and name only; no history is taken from the six new ones |
| 30 | `d-run` (the flight) | None. "As about 200 men did. The sources say they were pursued." | NPS lesson, ABT | none (militia) | OK |
| 31 | Cards ONEIDA SCOUTS and ONEIDA MESSENGER | The segment titles | The roles are composites of the two acts in rows 8 to 10 and 21 and 22 | C5, C6 | OK |
| 32 | After-card 1 | "The Oneida scouts found no enemy, and the ambush came anyway." | NPS lesson | C5 | OK |

### 11.2 Actors, groups and roles

| # | Item | Native claim | Source | Row | Status |
| - | ---- | ------------ | ------ | --- | ------ |
| 33 | `han-yerry` (actor, `camp: against-crown`) | An Oneida war captain of the Wolf Clan from Oriska, armed, wounded at the wrist; sword and tomahawk props; **no speech, no kill count** | NPS Han Yerry page; NPS garrison page; Oneida Indian Nation | C8, C6, C1 | OK (see row 17) |
| 34 | `tyonajanegen` (actor, `camp: against-crown`) | Two pistols and a gun at his side; **no speech** | NPS (two pistols); Oneida Indian Nation (a gun, then pistols) | C7, C1 | OK. The dress is a provisional base (NN 2.6: Oneida women are a source gap) |
| 35 | `g-oneida`, `g-oneida-scouts` (`camp: against-crown`) | Oneida with the militia and a scouting party | Rows 1, 7, 8 and 16 | C5, C6, C1 | OK |
| 36 | `g-seneca-1`, `g-seneca-2` (`camp: crown`) | Seneca fighters on the Crown side, on both sides of the pocket | NPS Oriska and the lesson (mostly Mohawk and Seneca); **the position of each nation is not recorded** (limit 22) | C5; P2 | OK (P2 added in MD-16b; C5 widened) |
| 37 | `g-mohawk-1`, `g-mohawk-2` (`camp: crown`) | Mohawk fighters on the Crown side | NPS Oriska | P2 | OK (P2 added in MD-16b) |
| 38 | Segments `seg-oneida-sweep`, `seg-oneida-word` (`camp: against-crown`) | The roles: composite Oneida, `sex: 'choice'` | Rows 8 to 10 and 21 and 22 | C5, C6 | OK |
| 39 | Dress: one trade-cloth kit for the Oneida, Mohawk and Seneca; no paint, no feathers, no regalia; no hair or head treatment as fact | NN 2.2 and 2.3; native-dress-oriskany.md | SNP lesson, Kane | none | OK; flagged in limit 23 |
| 40 | The Native groups' scripted losses (`casualty` on the Oneida, Seneca and Mohawk groups) | "Most of the Crown side's losses fell on its Native allies, particularly the Seneca" and the Oneida lost people too (the Oneida Nation of Wisconsin: "it is believed" more than 30) | NPS lesson; Oneida Nation of Wisconsin | C5, C3 | OK (C5 widened in MD-16b). The counts in the script are not figures and are not printed |
| 41 | Sound: no whoops, drums or Native music | NN 2.3 and 2.4 | NN | none | OK |
| 42 | `old-smoke` (actor, `camp: crown`) | A Seneca war captain, named; stands in cover on the north rim with the Seneca group; armed as the group; **no speech, no scripted deed, no `casualty`, no kill count; no mark of rank, paint, feather or regalia** | NPS British Allied Forces ("two experienced Seneca War Captains", "elected as co-leaders of the combined Six Nations forces"); DCB ("were all present to lead the Six Nations warriors"; no command or position given). **The position is the game's (limit 22)** | P1, P4 | OK (ADR 0019 D-40, confirmed 2026-12-07). Dress is a gap (NN 2.2); the base is the trade-cloth garment |
| 43 | `cornplanter` (actor, `camp: crown`) | As row 42 | As row 42 | P1, P4 | OK (as row 42) |

### 11.3 History Notes limits (10.1)

| Limit | Native claim | Source | Row | Status |
| ----- | ------------ | ------ | --- | ------ |
| 2 | The Oneida Nation of Wisconsin says "more than 500" militia died | The Nation's own page | C3 | OK (add the figure to the row's text if the architect wants it) |
| 3 | The NPS lesson on Crown-side losses; NPS Oriska "around 60 Indians killed or wounded"; the JAR "68 warriors and 23 war chiefs" | NPS lesson, NPS Oriska, JAR | C5; P2; P6 | OK (C5 widened; P2 and P6 added in MD-16b) |
| 4 | Native numbers on each side (400, 500, 400 to 800, 700 to 1,000, "about 800"; 60, 30 to 100, "about fifty ... including women and children", "perhaps a hundred", "a small party", "it is believed" more than 30 Oneida died) | ABT, NPS Oriska, JAR, NPS Fort Stanwix, NPS lesson, NPS garrison page, Oneida Indian Nation, Oneida Nation of Wisconsin | C1, C3, C5, C6; P1, P2, P5, P6 | OK (P1, P2, P5 and P6 added in MD-16b) |
| 5 | Brant's part | NPS Brant page; NPS Fort Stanwix; Oneida Indian Nation; Claus (1778) and a Seneca veteran (1850) as the Oneida Indian Nation and NPS give them | C9, C1; P1 | OK for C9 and C1; the Claus and veteran details come through C1 only. P1 for "attack the rear and cut off retreat" |
| 6 | Who led the Crown side; Old Smoke and Cornplanter's part (present, no recorded command or position) | NPS Fort Stanwix; NPS lesson; DCB | C5; P1, P4 | OK (P1 and P4 added in MD-16b) |
| 7 | The Oneida decision (three accounts) | Oneida Indian Nation, Oneida Nation of Wisconsin, NPS | C2, C3, C4 | OK |
| 8 | Which nations fought for the Crown (four accounts, including the Onondaga Nation's "Oneidas and Tuscaroras fought on the Patriot side. Mohawks, Onondagas, Cayugas, and Senecas fought on the British side.") | NPS lesson, Onondaga Nation, NPS Fort Stanwix, NPS Six Nations page | C5, C11, C12; P1 | OK (C11, C12 and C5 widened; P1 added in MD-16b) |
| 9 | The Tuscarora | NPS lesson; Onondaga Nation | C5, C11 | OK (C11 widened in MD-16b) |
| 10 | Who fired first | ABT; NPS lesson; JAR | C5; P5, P6 | OK (P5 and P6 added in MD-16b) |
| 12 | Thaonawyuthe: the last sentence of his memoir quotation | NPS Thaonawyuthe page and lesson | C10, C5 | OK. The "Beast" sentence is not used |
| 13 | Han Yerry: spellings, birth year, "killed nine", Blatcop named | NPS lesson, garrison page, Han Yerry page, Oneida article; Oneida Indian Nation | C5, C6, C8, C4, C1 | OK (C6 widened in MD-16b for Blatcop) |
| 14 | Tyonajanegen: two accounts | NPS; Oneida Indian Nation | C7, C1 | OK |
| 15 | Molly Brant's house | NPS lesson; Oneida Indian Nation | C5, C1; P3 | OK (C5 widened in MD-16b; P3 added for her person page, which is not used for the house) |
| 17 | The Central Council fire (not used in a caption) | NPS lesson; JAR | C5; P6 | OK (P6 added in MD-16b) |
| 18 | Prisoners | NPS lesson | C5 | OK (C5 widened in MD-16b) |
| 22 | Which nation stood where, and where Old Smoke and Cornplanter stood | None (the gap itself) | none | OK |
| 24 | The messenger and the false-information Oneida | NPS garrison page | C6 | OK (C6 widened in MD-16b) |
| 26 | The scouts | NPS lesson | C5 | OK |

**Rows that needed a new or widened row (MD-16a).** Rows 2, 7 (small party), 11, 12, 13, 17 (War Captain), 22, 23, 24, 26, 29, 36, 37 and 40 in 11.1 and 11.2 and limits 3 to 6, 8 to 10, 13, 15, 17 and 18 in 11.3. All now trace (section 16.2). Rows 27 and 28 were corrected against the NPS Oneida article.

**What the checklist does not contain.** No Native person speaks (the two named Seneca captains included). No Native-language word appears. No nation's self-name is on a card or in a caption. No dress detail beyond the trade-cloth base. No scalping, torture or mutilation. No count of Native dead. No kill count. No line says or implies that a nation reviewed the script.

---

## 12. Asset needs, trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

1. N1 (the signal) becomes a caption with no choice: the argument still plays and the weights are redistributed (the node's weight is 0 for every option but `scouts`).
2. `o-pairs` (the optional objective) and `neighbour-pair`.
3. The report branch of N4 (`report`) and `m-report`.
4. `g-turncoats` and the `d-ruse` beat (16.7 s).
5. The second Oneida segment (`seg-oneida-word`): the NPS messenger sentences move to the `d-end` narrator lines as a caption (about 34 s).
6. The sweep's third look (`m-look-3`).

### 12.2 `setEnvironment` hours and weather

Start `{ startHour: 8.5, weather: 'clear' }`. `tr-to-ravine`: hour 9.8 over 20 s. `tr-ambush`: hour 10.0, weather `overcast`, over 15 s. `tr-storm`: weather `storm` over 20 s (sight 40 m, no music). `tr-circle`: weather `rain` over 25 s, then `overcast`. `tr-end-fight`: hour 15.8, weather `overcast`, over 20 s. The close (`c-end`) keeps the last state. Time is compressed (the storm lasted nearly an hour; the game's pause is about 45 s).

### 12.3 Cutscenes

| Id | Seconds | Shots | Captions |
| -- | ------- | ----- | -------- |
| `c-intro` | 50 | The camp at first light; the map card; the officers; the cartridge box (section 3.1) | `d-intro` |
| `c-end` | 55 | Five cards, one per `d-close` line, over a held, wide shot of the hillside in rain: the cost, the siege, Oriska, the 1784 treaty and the land, the nations today. No faces, no bodies. The captions run 54.9 s, so the cutscene has 0.1 s to spare; if the data task times the cards longer, set `c-end` to 56 s | `d-close` |
| `c-run` | 10 | The flight: a fade up the road with the fleeing rear guard, backs to the camera, no faces | `d-run` |

### 12.4 Asset needs and pack size

**Mission-unique pack `a5-oriskany`** (OUT: a Mohawk Valley ravine window; ADR 0007: about 5 MB Low and 15 MB High, G): the ravine terrain window (0.8 km2), the corduroy log road, the marsh creek, the east and west rims with old-growth trees (reusing the Great Meadows and Monongahela forest kit), the hillside grove, the camp props (stacked arms, fires, baggage), a saddle, the storm sky and rain. **Reuses:** the set #3 kit (forest, ravine, wagon, split rail, cabin). **Art asks (ART queue; each flagged G until a source describes it):**
- `militia-farmer` outfit (hunting shirt, farm coat, low shoes; base UC 1.1 to 1.3).
- `oneida-man`, `oneida-woman`, `seneca-man` and `mohawk-man` pool heads with distinct faces (the nation id never sets the face), and the `haudenosaunee-trade-cloth` outfit and its woman's cut `haudenosaunee-trade-cloth-f` (spec: `docs/research/native-dress-oriskany.md`): linen shirt, breechcloth, wool leggings, moccasins, a rolled blanket; **no paint, no feathers, no regalia, no beaded sash or kilt** (NN 2.3). One base for all three nations because no source dresses them apart (NN 2.2).
- `loyalist-provincial` outfit (a UC gap) and a coats-turned variant for the ruse.
- Props for Han Yerry (sword, hatchet, trade gun) and Tyonajanegen (trade gun, pistol).
- A seated-wounded pose for Herkimer and the E-08 carry pair (S-33).
- Sounds: `snd-thunder`, `snd-rain-loop`, `snd-wagons`, `snd-creek`, `snd-melee-close`, `snd-musket-ragged`, `snd-wounded-calls`. No whoop, drum or flute.

---

## 13. Triggers (`triggers`), in firing order

All triggers fire once unless marked. Ids are proposals.

| Id | When | Do |
| -- | ---- | -- |
| `tr-start` | Always (the runtime evaluates from the first tick, S-26) | `setObjective o-hill active`; `playDialogue d-camp`; `checkpoint cp-start` |
| `tr-n1` | `dialogueDone d-camp` | `startChoice n-signal` |
| `tr-to-sweep` | flag `n1-done` | `switchRole seg-oneida-sweep`; `spawnGroup g-oneida-scouts`; `setObjective o-scout active`; `playDialogue d-s1`; `checkpoint cp-sweep` |
| `tr-n4` | `dialogueDone d-s1` | `startChoice n-scouts` |
| `tr-look-1`, `-2`, `-3` | `interact m-look-1`, `-2`, `-3` | `setFlag look-N true`; `playDialogue d-sweep-N` |
| `tr-sweep-done` | flags `look-1`, `look-2`, `look-3` | `setFlag sweep-over true`; `playDialogue d-sweep-4`; `setObjective o-scout complete`; if flag `report-planned`: `showMarker m-report` |
| `tr-report` | all of: flag `report-planned`, `inZone z-report` | `setFlag reported true`; `playDialogue d-sweep-5` and `d-sweep-6` |
| `tr-to-ravine` | all of: flag `sweep-over`, any of: flag `reported`, not flag `report-planned` | `despawnGroup g-oneida-scouts`; `switchRole main`; `showCard` ravine; `setEnvironment hour 9.8`; `playDialogue d-ravine`; `checkpoint cp-lip` |
| `tr-skip` | `timerElapsed t-skip` | the same list as `tr-to-ravine` (N4 `wagons`) |
| `tr-ambush` | `inZone z-creek` | `spawnGroup` for `g-loyalists`, `g-seneca-1`, `g-seneca-2`, `g-mohawk-1`, `g-mohawk-2` (`old-smoke` and `cornplanter` are actors, hidden on `ambush-from-cover` since the start, and spring with the groups at alertness 3; engine gap 18); `setAlertness 3`; `setBehavior g-rear-guard line-hold`; `playSound snd-musket-ragged`; `playDialogue d-ambush`; `startTimer t-n2 12`; `checkpoint cp-ambush`; `setEnvironment hour 10.0` |
| `tr-n2` | `timerElapsed t-n2` | `startChoice n-volley` |
| `tr-hit` | flag `n2-done` | the scripted casualties of 8.2; `casualty herkimer wounded`; `casualty neighbour-1 wounded`; `setBehavior g-rear-guard flee:p-rear-guard-flee`; `setBehavior g-wagons flee`; `playDialogue d-fight1`; `setFlag hit true`; `startTimer t-storm 40` |
| `tr-herkimer` | `interact herkimer` | `setBehavior herkimer follow:player`; flag `herkimer-carried` when in `z-tree` |
| `tr-wounded` | `interact neighbour-1` | `setBehavior neighbour-1 follow:player`; flag `n2-helped` when in `z-hill` |
| `tr-storm` | `timerElapsed t-storm` | `setEnvironment weather storm 20`; `setAlertness 1` (a pause: volley orders are fired high or held); `playSound snd-thunder at m-storm`; `playDialogue d-storm`; `startTimer t-storm-end 45`; `setFlag storm-on true` |
| `tr-circle` | `timerElapsed t-storm-end` | `setEnvironment weather rain`; `setAlertness 3`; `setBehavior g-oneida line-hold:z-circle`; the circle casualties of 8.2; `setObjective o-hold active`; `playDialogue d-circle`; `startTimer t-ruse 43`; `checkpoint cp-circle` |
| `tr-ruse` | `timerElapsed t-ruse` | `spawnGroup g-turncoats`; `playDialogue d-ruse`; `startTimer t-n3 14` |
| `tr-n3` | `timerElapsed t-n3` | `startChoice n-hand` |
| `tr-to-word` | all of: flag `n3-done`, any of: not flag `broke`, `inZone z-circle` | `switchRole seg-oneida-word`; `setObjective o-word active`; `playDialogue d-s2a`; `checkpoint cp-word` |
| `tr-word` | `inZone z-fort-edge` | `playDialogue d-s2b`; `setObjective o-word complete` |
| `tr-end-fight` | `dialogueDone d-s2b` | `switchRole main`; `setEnvironment hour 15.8`; `setAlertness 0`; `setBehavior` retreat for every Crown-side group (`p-crown-withdraw-1`, `-2`) and for `old-smoke` and `cornplanter` (`p-crown-withdraw-1`); `setFlag fight-over true`; `playDialogue d-end`; `checkpoint cp-end` |
| `tr-close` | `dialogueDone d-end` | `cutscene c-end`; `endMission o-pass-full` (and a second trigger with flag `broke` for `o-pass-late`) |
| `tr-rounds` | `ammoAtMost 3` | `setFlag low-rounds true` (no caption) |
| `tr-rejoin` | all of: flag `broke`, `inZone z-circle` | `cancelTimer t-rejoin` |

The fail conditions are in 3.3. **Native groups fight on their `camp`** (ADR 0020 decision 10): the Seneca and Mohawk groups and `g-loyalists` fire on the militia and the Oneida; the militia and the Oneida fire on all of them; the player (militia or Oneida role) is a target for the Crown side and never for the Oneida or the militia.

---

## 14. Sources used for this script

All from `battles/oriskany.md` (source numbers 1 to 21 there) and `native-nations.md`, except the one page re-opened on 2026-12-04:

- **Re-opened 2026-12-04:** NPS, "Siege 1777: The Garrison of Fort Schuyler", https://www.nps.gov/articles/000/siege-1777-the-garrison-of-fort-schuyler.htm (OR source 6). Under the heading "The Oneida Indian Nation" it says an Oneida brought Willett "the information that the Indian and Loyalist camps were largely deserted on August 6th"; that "prior to Willett setting out, another Oneida posed as a British allied Indian" and "gave the British detachment that could have stopped Willett false information that sent them marching towards Oriskany"; that "Oneida fought with Herkimer at Oriskany"; it names "the Oneida warrior Blatcop" and "War Captain Honyerry", and says Honyerry "is said to have killed nine of the enemy" and that someone "took over loading his rifle after Honyerry was wounded in the wrist". It puts Willett's sortie at 250 men, quotes "So sudden and rapid was the attack, that the enemy had not time to form" and says he returned "without the loss of a single man". It gives no figure for what was taken and no Native casualty count. **Not yet in `oriskany.md`; the architect should add it** (the "Oneida posed as" sentence, War Captain Honyerry and the wrist are new to OR, which has them from other pages).
- Cited from OR by number: 1 NPS lesson; 2 NPS Oriskany Battlefield; 3 ABT Oriskany; 4 ABT map; 5 NPS Fort Stanwix British Allied Forces; 6 NPS garrison page; 7 NPS Herkimer; 8 NPS Brant; 9 NPS Oriska; 10 NPS Oneida article; 11 to 14 NPS people pages; 15 and 16 Oneida Indian Nation; 17 Oneida Nation of Wisconsin; 18 JAR; 19 NHL form (search-only).
- From `people.md`: Parts 5 and 6 (Herkimer, Gansevoort, Willett, St. Leger, Johnson, Old Smoke, Cornplanter, Thaonawyuthe, Molly Brant) and the Dictionary of Canadian Biography entry on Old Smoke (PP source 47).
- From `native-nations.md`: 1.1, 2.1 to 2.6, 3.1 and 3.3, Part 4.
- From `timeline.md` Section 5 and `weapons-and-tactics.md` 4.5 (ambush in broken country); `uniforms-and-clothing.md` 1.1 to 1.3 (militia base). I did not re-read these three for this script beyond the OR cross-references; none supplies a Native claim.

---

## 15. Engine features M16 needs that do not exist yet

Checked read-only against `src/missions/schema.ts` and the ADRs. "Exists" means the schema or an ADR already provides it; "gap" means M16 needs something new or needs a behaviour verified. Numbering is stable: sections 8 and 9 cite gap 7.

| # | Need | Status | What M16 asks for | Fallback |
| - | ---- | ------ | ----------------- | -------- |
| 1 | **The ravine ambush** | Partly exists (`ambush-from-cover:zone` is in `BEHAVIORS_V1`; ADR 0020 decision 7: NPCs fire live at alertness 3 or "from a sprung ambush") | A group in cover that springs on a trigger (`tr-ambush`) from the sides and rear of a pocket, with fire from several directions at once, an "early" spring while a second group (the rear guard) is still outside, and a fire arc that does not depend on the player entering a zone. Needs a test that one `setBehavior` at the trigger springs all five groups together | Spawn the groups at `tr-ambush` with `line-hold` at alertness 3 |
| 2 | **The storm pause** | Mostly exists (`setEnvironment weather: 'storm'`; `setAlertness 1` makes a volley a salute, ADR 0020 decision 7) | A mission-wide hold-fire for about 45 s that every group respects, including `skirmish` and `ambush-from-cover` groups; no wet-powder rule; thunder and rain audio; no music. Needs a test that no NPC fires live at alertness 1 and that the pause ends cleanly at alertness 3 | None needed if the test passes |
| 3 | **The defensive circle** | **Gap** | A ring formation: members of a group stand on a circle around a point (`z-circle`), face outward, with wounded and Herkimer in the middle. `GroupDef.formation` is `line`, `column`, `skirmish`, `crowd` or `patrol`; `line-hold` takes a zone but lays a line. Ask: a `ring` formation, or `line-hold` that spaces members round a zone's edge. The outward fight then needs `fireAt` and targeting to work for a ring | A line along the hill's near crest and a half-ring of `crowd` members behind it |
| 4 | **Carrying the wounded Herkimer** (E-08 pairs, ADR 0012 S-20 and S-33) | Gap pending E-08 | An assisted-walk or body-carry pair animation for the player and `officer-company` taking an essential actor to `z-tree`, a seated pose for Herkimer on a saddle against a tree, and a speed limit while carrying (0.6 of run speed, G). `inZone who: herkimer` is enough to complete `o-herkimer` | The wounded man walks beside the player (S-20's fallback); if the pair is late, `o-herkimer` is cut |
| 5 | **Willett's sortie, told or shown** | No gap (told) | The sortie is told by captions in `seg-oneida-word`. To show it, a distant group `line-advance` off the west edge toward the camps, with a three-pounder's report; **optional** and not in the budget | Captions only (as scripted) |
| 6 | **Per-group alertness (the coat ruse)** | **Gap** | `setAlertness` is mission-wide, so a group that advances without firing (the Loyalists in turned coats) cannot be told apart from the rest. Ask: a per-group hold-fire flag, or `npc.fireAt` that a `setBehavior` can change. Until then `g-turncoats` has `fireAt: 8` and closes before it fires | `fireAt 8` as scripted; or cut the ruse (12.1) |
| 7 | **A rider killed and an NPC dismounted** | **Gap** | `ActorDef.mount` seats an NPC (S-19) but nothing kills the horse or sets the rider down. Herkimer is shot in the leg and "his horse was killed" (lesson). Ask: a `casualty` on a mount, or a `horse dismount` for an NPC, with the rider falling to the seated pose | Herkimer starts on foot, and the narrator line "his horse is killed" is kept |
| 8 | **Pairs** | Gap, optional | Herkimer told the men to fight in pairs, "one fires while the other loads". `neighbour-pair` is a presence check (`o-pairs` needs the pair in `z-circle`). A reload bonus while a partner stands within 2 m would make it a mechanic; not required. Depends on E-19, the butt stroke the militia musket needs (ADR 0019, M13) | `o-pairs` by presence only |
| 9 | **Both Haudenosaunee sides on one map** | Exists (ADR 0020 decision 10) but untested for this layout | `camp: 'crown'` Native groups (Seneca, Mohawk), `camp: 'against-crown'` Native groups and a role segment (the Oneida), and `side: 'patriot'` militia and `side: 'loyalist'` groups on one map. Needs a test that crown-camp Native NPCs fire on the Oneida and militia and not on Loyalists, that Oneida NPCs and the militia do not challenge the Oneida player, and that the two Native groups' hit reactions, morale and scripted losses use the same tuning | None |
| 10 | **The world while a segment is played** | Gap to verify | `switchRole seg-oneida-word` moves the player 400 m from the circle, which must keep its fight (or freeze it) and resume at `switchRole main`. S-28 allows the switch; the NPC loop must either simulate off-camera groups or freeze them on switch and thaw on return | Freeze and thaw (the script works either way) |
| 11 | **Same-tuning fairness check** | New test | A test that every group's hit reaction, Blood and Gore toggle response (E-17), `breakAt`, `fireAt` defaults and reload times come from its `troop` class and not from its `side` or `camp`, so Native groups are not given a reaction the others lack | None |
| 12 | **No Native audio, no gore-by-nation** | New check | The audio registry holds no `snd-whoop`, drum or flute id for this mission (section 1.2), and no hit reaction depends on nation. A lint on mission sound ids is enough | None |
| 13 | **The ravine terrain window** | Needs the level builder | A mission-unique 0.8 km2 window with a walkable creek, steep rims (about 11 m, G), a corduroy-road prop and a hillside grove; the heights come from the NHL form (NRIS 66000558), which could not be read here, and the New York State Parks site plan. The terrain tech must hold the slope the script uses and keep the circle on a rise | A flat blockout with an authored rise |
| 14 | **Native characters** | Art | `oneida-man`, `oneida-woman`, `seneca-man`, `mohawk-man` pool heads with distinct faces; `haudenosaunee-trade-cloth` and `-f` (a `SEX_OUTFIT_VARIANTS` row); no paint, feather or regalia variants; spec in `docs/research/native-dress-oriskany.md` (NN 2.2, 2.3, 2.6) | Stand-in civilian meshes with a nation label |
| 15 | **Loyalist provincial dress and a coats-turned variant** | Art | A UC gap (OR); the coat colours are in no source opened | A stand-in |
| 16 | **A language field on `CaptionLine`** | Not needed | None of the captions is spoken in German or Dutch. If a later pass wants "[in German]" lines, the schema has no field for it | Plain English captions, with the speech noted in the sound |
| 17 | **A map card with no soldiers** | Cutscene content | The intro's shot 2 is a drawn card of the Oneida Carry; the cutscene camera needs a flat card shot (art ask, no new engine) | A held title card |
| 18 | **A named NPC that stays hidden until the ambush** | Verify | `old-smoke` and `cornplanter` are `ActorDef`s, which exist from the start; there is no `spawnActor` action (only `spawnGroup`). They need `ambush-from-cover` to hold them hidden until alertness 3, as the groups are held, so the player does not see two named men in cover before the ambush springs. Needs a test that an actor on `ambush-from-cover` is neither visible nor targetable before the spring | A one-man group each (`g-old-smoke`, `g-cornplanter`, `initial: false`, spawned at `tr-ambush`), which loses the name label; the data task chooses (as M17 section 16, item 2) |

---

## 16. Data notes, open questions and CREDITS rows

### 16.1 Data notes for the build task (`src/missions/data/m16-oriskany.ts`)

- **Ids.** All ids in this doc are proposals. The map pack and terrain ids (`set-03-frontier`, `a5-oriskany-ravine`) are assigned from `maps-and-geography.md` in the data task, not guessed here.
- **Targets.** `targetMinutes: [12, 15]`; the first-play length is 14 min 6 s, the mission clock about 11 min 30 s.
- **Counts.** 4 primary, 3 optional objectives; 4 choice nodes (16 options with hesitate results); 5 outcomes; 78 caption lines in 18 dialogue groups (the per-row splits in section 6 are for timing); `primaryTotal` 4, `optionalTotal` 3.
- **Validator expectations.** No warning is accepted except, if the validator raises it, a node with no `historical` option on N1 (option 2 `march` is the historical one). Every Native actor and group has a `camp`; the `camp` is on no non-Native entry; no Native `ActorDef` has a spoken line (a test can assert that no caption's `speaker` is `han-yerry`, `tyonajanegen`, `old-smoke` or `cornplanter`, and that the last two have `camp: 'crown'`, `essential: true` and no `casualty` action aimed at them).
- **Attested refs.** The `attested` refs go on the five V rows only (`d-s1` 1 and 2, `d-sweep` 4, `d-s2` 3 and 4). Herkimer's lines are P: none carries an `attested` ref.
- **The flight.** `o-pass-run` is reached by N2 `run` with `cutscene c-run` then `endMission`; it is graded like any pass, capped at C.

### 16.2 CREDITS rows: widened and added (done in MD-16b, 2026-12-07)

**Widened** (the "Used in" text only; the source and address stay): C5 (NPS lesson), C6 (NPS garrison page), C11 (Onondaga Nation), C12 (NPS Six Nations page), C3 (Oneida Nation of Wisconsin; also M17), C13 (NMAI guide), C2 (Oneida Indian Nation, "Oneidas and the Birth of the U.S."; also M17), and the Stockbridge-Munsee timeline row (M17). **Corrected:** C4 (NPS Oneida article): its M16 text no longer says "Kanonwalohale burned in 1780" or "32 acres by 1846", neither of which the article says (section 11.1 rows 27 and 28).

**Added, institutional or scholarly sources** (P1 to P6): NPS "Siege 1777: The British Allied Forces"; NPS "The Battle at Oriska"; NPS "Konwatsi'tsiaienni, Molly Brant"; Dictionary of Canadian Biography, Old Smoke (scholarly reference); ABT "Oriskany Battle Facts and Summary"; Journal of the American Revolution, Crytzer, "Longhouse Lost" (secondary). Each page was opened on 2026-12-07 (P1 to P4, P6) or confirmed to load (P5).

**Added, the nation's own official site** (N1 to N6), one row for each present-day nation the M16 closing line and the M17 present-day line name that had none: Seneca Nation of Indians (https://www.sni.org), Cayuga Nation (https://www.cayuganation-nsn.gov), Saint Regis Mohawk Tribe (https://www.srmt-nsn.gov), Mohawk Council of Kahnawà:ke (https://www.kahnawake.com), Six Nations of the Grand River (https://www.sixnations.ca), Tuscarora Nation (https://tuscaroranation.org). Each was opened on 2026-12-07 and loaded. The rows cite the sites for the Nation's name and existence; no history is taken from them. The Oneida Indian Nation, Oneida Nation of Wisconsin, Onondaga Nation and Stockbridge-Munsee Community already had rows from their own sites; their pages were re-opened on 2026-12-07.

**Count.** The Native table has **73** data rows (61, plus 6 P rows, plus 6 N rows). `tests/unit/ui-front.test.ts` line 355 must expect 73. Widenings change no count.

### 16.3 If the architect adds no row (no longer needed)

The cuts MD-16a listed for this case (drop the nation names, "small", limits 3, 4, 6, 10 and 17, shorten the closing line) are not needed: every row now exists. They are kept out of the script.

### 16.4 Open questions

Marked **Architect** (a design or source-handling call) or **User** (a genuinely open decision for the user). **None is genuinely the user's call**; Q1 comes closest because ADR 0019 D-40 was a user decision, and my recommendation is stricter than D-40's wording.

| # | Question | Recommendation | Whose call |
| - | -------- | -------------- | ---------- |
| Q1 | ADR 0019 D-40 allows Old Smoke, Cornplanter, Thaonawyuthe and Brant "as named NPCs". Place any of them as a figure on the map? | **Resolved (2026-12-07, user, D-40 confirmation):** Old Smoke and Cornplanter are visible named NPCs with the Crown-side Native force, `camp: crown`, no lines, no deeds; the History Notes say their position is the game's (limit 22). Thaonawyuthe and Brant stay in narration and History Notes. MD-16a had recommended placing none | Resolved |
| Q2 | The two Oneida segments: `sex: 'choice'`, or fixed? | **Choice.** Women were at the fight (Tyonajanegen; Schuyler's "women and children") and no source gives the scouts' or the messenger's sex. Both roles have no speech and no inner life | Architect |
| Q3 | Two Oneida segments or one? | **Both.** The two documented acts (the scouts, the messenger) are the only ones a segment can rest on, and the messenger beat is the only place the Oneida's own role at the fort is shown. Trim 5 in 12.1 cuts the second to a caption if the mission runs over | Architect |
| Q4 | Is a mixed placement of Seneca and Mohawk groups on each side of the pocket acceptable, since no source says who stood where? | **Yes**, and limit 22 says it is the game's. The alternative (all Mohawk on one side, all Seneca on the other) asserts a layout | Architect |
| Q5 | The closing line names nine present-day nations, and only some have CREDITS rows (the Oneida and Onondaga do; the Seneca Nation, Cayuga Nation, Saint Regis Mohawk Tribe, Mohawk Council of Kahnawà:ke, Six Nations of the Grand River and Tuscarora Nation do not). Keep the nine, or shorten (16.3)? | **Resolved (MD-16b):** the nine stay; rows N1 to N6 were added from each nation's own site, all opened on 2026-12-07. Six Nations of the Grand River's Haldimand sentence stays out of the closing line (the outline raised it; the new row cites the site for the community's name only, and the sentence is about the war, not the battle) | Architect |
| Q6 | Captions spoken in German or Dutch (many of the militia): the schema has no language field. | **Leave all captions in English.** The camp murmur is sound only. Add a field only if a later mission needs it | Architect |
| Q7 | Add the garrison page's "Oneida posed as a British ally" sentence to `battles/oriskany.md`, and the NPS "British Allied Forces" and "Battle at Oriska" lines (already in OR) to CREDITS? | **Resolved (MD-16b):** the garrison page's sentence is in `battles/oriskany.md`; the rows are added (16.2). The first is the only source for the second half of the messenger beat | Architect | |
| Q8 | Han Yerry's "killed nine": the NPS Oneida article and the garrison page say it, the NPS person page does not. | **Leave it out** (limit 13 names the conflict). It would turn a documented war captain into a body count | Architect |
| Q9 | Length: 14 min 6 s first play. Inside 12 to 15. | Keep. Trims 1 to 6 (12.1) cover an overrun | Architect |
| Q10 | "Back Up the Road" ends the mission. Is a flight a fair option, or should N2 have no flight option? | **Keep it**, because about 200 men did it (lesson, ABT) and the outline asks for it. It carries no verdict; the user ruled on 2026-12-11 that the historical option always passes, so it is a pass capped at C | Architect |

### 16.5 Not touched

The outline, ADRs, tests and source files were not edited in MD-16b. No git write, no server, no browser.

---

## 17. Data file notes and deviations (MD-16c, `src/missions/data/m16-oriskany.ts`, 2026-12-09)

The typed file is written, validated against `M16_REGISTRIES` in the new `src/missions/data/registries-m16.ts` (no errors and no warnings; the N1 node has a historical option, `march`, so no warning is accepted) and covered by `tests/unit/mission-data-m16.test.ts` (50 tests, including four runtime playthroughs on the fake host). It is listed in `unreleased.ts` and NOT exported from `data/index.ts` (ADR 0014). It has 34 dialogue groups and 78 lines, 9 actors, 12 groups, 3 cutscenes, 8 checkpoints, 32 triggers, 4 nodes of 3 options each plus a hesitate result, 5 outcomes, 4 primary and 3 optional objectives, grade 30/25/25/20, 26 History Notes limits and 25 sources. Where this section and an earlier section differ, the data and this section win. Where the file differs from the script above:

1. **Quotation check at data lock (2026-12-09), and the wording it changed.** Re-read on the pages themselves: the Oneida Nation of Wisconsin note (PDF text extracted from the downloaded file: "By the summer of 1777 many Oneida Warriors had decided to show their support for the Colonial Army as independents. The Nation as a whole had not swayed from a neutral position to a declaration of war on the British.", and "it is believed that more than 30 Oneida Warriors sacrificed their lives and more than 500 colonial troops died"); the Park Service lesson (PDF text extracted: "Oneida scouts out front and to the sides of the Rebel militia detected no enemy", "slightly premature", the saddle and the tree, pairs, "Many Rebels were taken prisoner", "much lighter ... particularly the Senecas", "early on August 22", the Blacksnake sentence, Molly Brant's house); the Park Service garrison page (Willett, "posed as a British allied Indian", Honyerry, Blatcop, "so sudden and rapid", "without the loss of a single man"); both Oneida Indian Nation pages; the Park Service British Allied Forces, Tyonajanegen and Oneida pages; the Dictionary of Canadian Biography entry; the Onondaga Nation chronology (6 August entry); the American Battlefield Trust Oriskany page. **Changes the check forced:**
   - `d-s1`: the Oneida Nation of Wisconsin quote keeps the capital "Warriors" of the original. The old line 2 joined two phrases from two different Oneida Indian Nation pages. "The Oneidas chose the colonists." is on "Oneidas and the Birth of the U.S."; "served the American cause with fidelity, effectiveness, and at terrible cost" is on "The Oriskany Battle of Oneida Hanyery and Mohawk Joseph Brant". The caption is now two lines, each attested to its own page (`d-s1` has four lines, not three; seven `attested` lines in all, not five).
   - `d-circle` 2: the Oneida Indian Nation page does NOT say "with a sword and a tomahawk". It prints a sword at his side "indicative of his rank" (the Draper account) and a Pennsylvania Journal report of 3 September 1777 that "the Indian killed nine of the enemy ... he then fought with his tomahawk". The caption now says a 1777 newspaper report printed on the Nation's page says he then fought with his tomahawk. The sword appears in the limits only.
   - `d-circle` 3: "the night before" is not in the Park Service page ("Two Kettles prepared two pistols and made ready to join her husband"; "She then took up the task of reloading his weapon for him each time he fired"). The caption follows the page. `d-circle` 4: the Oneida Indian Nation prints "an account originating from Tyanajanegen" (the "her account says" wording is not on the page) in which she "repeatedly loaded" his gun while he was "on horseback"; the caption says so and that the accounts differ in their details. The limit no longer says she fought "for six hours".
   - `d-s2b` 1: the "so sudden and rapid" wording is Willett's own, quoted on the Park Service page; the caption now says the page quotes him. "without the loss of a single man" is said of Willett's return, helped by Maj. Badlam's detachment.
   - Limits: the Oneida Indian Nation does not say "about 60" (the Trust says "60 Oneidas"); it does not say "no one claimed he held command" but "no one claimed Brant was in an important position of command or that he chose the site of the ambush"; it does not say it "knows of no evidence" about Molly Brant but "there is no evidence Oneidas drove her from her home or threatened her", and that Hanyery "moved into" her house, "it was said" (so "given" is the lesson's word only). The Park Service does not say "wrongly": it says early histories put Brant in command of the Indian forces "during the siege of the fort, but that is incorrect", and "Brant only ever commanded his own unit". The Trust says some of the Native Americans at the rear "opened fire preemptively". The Trust's page does not say "the first on this scale" (no caption uses it). Three clauses I could not re-verify were dropped (the NPS person page's silence on "killed nine", Han Yerry's birth year, the Herkimer pipe), and the Central Council fire limit is left out (no caption uses it).
   - **Not re-read at data lock** (the card no longer carries a production-note limit): the Park Service "The Battle at Oriska" figures (500, 60, "a small party"), the Fort Stanwix and Six Nations pages, the Journal of the American Revolution figures, the Trust's casualty lists beyond 385/50/30/555 and 7/21, the Han Yerry person page, the John Butler page and the NHL form (search-only).
   - **Search-confirmed only: none.** Every quotation in a caption or limit was read on its page or in the downloaded file. The Oneida Nation of Wisconsin note and the Park Service lesson are PDFs; the fetch tool cannot read them, so their text was extracted from the saved files.
2. **Registries.** A new `registries-m16.ts` adds five characters (`oneida-man`, `oneida-woman`, `seneca-man`, `mohawk-man`, `loyalist-provincial`; the first four renamed from `native-man` and `native-woman` in MD-16d), three outfits (`militia-farmer`, `haudenosaunee-trade-cloth`, `haudenosaunee-trade-cloth-f`), one item (`trade-gun`) and seven sounds (`snd-thunder`, `snd-rain-loop`, `snd-wagons`, `snd-creek`, `snd-melee-close`, `snd-musket-ragged`, `snd-wounded-calls`), and reuses `militia-officer` (Act IV) and the slice ids. No id for paint, feathers, regalia, a drum, a whoop or Native music exists; the test checks. Actors have no loadout field, so Han Yerry's sword and tomahawk and Tyonajanegen's pistols are art props, not data.
3. **Terrain id.** `terrain: 'set-03-frontier-m1'` follows S-50 (`<set pack>-m<N>`), not the script's mission-unique `a5-oriskany-ravine` (the mission pack `a5-oriskany` loads with the mission anyway). The set number 03 is the script's guess; the architect fixes it if the set list says otherwise.
4. **Engine features that exist now (E-21b), and what they changed.** The script's gaps 3, 6 and 18 are built. The militia circle is a `ring` group, `g-circle` (14 men, `line-hold`, hidden), which replaces `g-column` at the storm (`despawn g-column`, `spawn g-circle`) because a ring is a spawn-time formation. Old Smoke, Cornplanter, Han Yerry and Tyonajanegen are `initial: false` actors: the first two come in with `spawnActor` at the ambush, the second two at the storm (the script had Han Yerry and Tyonajanegen standing on the hill from the start). The coat ruse is `holdFire` on `g-turncoats` (on at spawn, off 8 s later) in place of `fireAt: 8`. Still open: gap 7, a mount killed under its rider.
5. **Herkimer starts on foot** (the script's fallback for gap 7): no `mount`, the narrator tells "his horse is killed". The carry uses the E-08c `pair carry` (the player at the shoulders, `officer-company` at the feet) and `unpair` on completion, as M12 does for Davis; the wounded neighbor uses `pair assist`, as M13 does.
6. **Behavior arguments.** `flee` takes a place and `retreat` a path, and `line-hold` takes none, so the script's `flee:p-rear-guard-flee` is `retreat:p-rear-guard-flee`, the wagons `flee:m-rear-flee` (a new marker), the Oneida `goto:m-circle-c` then `line-hold`, and the scouting party `column-march:p-sweep`. A path `p-column` (240,10 to -30,0, about 290 m) carries the column to the ravine floor; every `ambush-from-cover` group has a zone (`z-north-rim`, `z-south-rim`, `z-rear-n`, `z-rear-s` are new).
7. **The return to the main role.** `switchRole main` returns the player where the main role was left (the camp), so the script's "the main role returns at `m-lip`" is not data: the column marches from the camp (`TO_RAVINE`) and `d-ravine` plays when the player reaches `z-lip` (`tr-ravine`, gated on a `ravine-go` flag). The 200 m walk is the descent beat's play time.
8. **Triggers added or changed.** Timers carry the result captions (`t-n1` 6 s, `t-hit` 4 s, `t-n3-res` 5 s). `tr-report-show` and `tr-report` split the report beat; `tr-to-ravine` also waits for `d-sweep-4`. `tr-end-fight` sends the Native groups and the two named captains away first and `tr-loyalists-go` sends the Loyalists 6 s later (the script's order). `tr-hill` sets `cp-hill`. `d-sweep-5` holds both report lines (script rows 5 and 6); `d-s2a` and `d-s2b` split `d-s2`.
9. **`d-n2-run` is not a dialogue group.** The flight option goes straight to `c-run`, whose `d-run` caption says the same thing, so the narrator line would have played twice.
10. **One tuning for every Native group.** `fireAt` is 40 and `breakAt` 0.5 for the Oneida, Seneca and Mohawk groups and for Old Smoke and Cornplanter (the script had 45 for the Crown-side groups). The test checks it, as the script's fairness rule asks (gap 11).
11. **Cutscenes.** `c-intro` is 50 s (5 shots), `c-end` is four 14 s shots (56 s; its five cards run 54.9 s), `c-run` is two 5 s shots. Shots are blockout positions.
12. **Objectives.** `o-scout` and `o-hold` complete by their conditions; the wagons option fails `o-scout` by action. `o-herkimer` completes on the carry reaching `z-tree` and sets `herkimer-carried`; `o-wounded` on `neighbour-1` reaching `z-hill`.
13. **Grade.** Unchanged (30/25/25/20, maximum 2 losses, S 90, A 75, B 58, C 40, cap C on `o-pass-late`). The test grades a clean run S and checks the other runs' grades; the script's worked examples were computed by hand and not all are asserted to the decimal.
14. **Playthroughs.** The fake-host runs in the test reach `o-pass-full` (grade S), `o-pass-late`, `o-fail-taken`, `o-fail-killed` and `o-pass-run`, and the sweep skipped with the wagons.
15. **Native content checklist (section 11) after the data.** No Native speaker; 10 Native actors and groups each with a `camp`; Old Smoke and Cornplanter `essential`, hidden until the ambush, with no line, deed or casualty; the only scripted casualty on a named Native person is Han Yerry's wrist wound (`wounded`); every Native group tuned alike; the sounds list has no whoop, drum or Native music; no self-name, no regalia word (except the Dress limit, which says none is used), no "the Indians" and no claim that a nation reviewed anything (all asserted in the test).

**Engine needs (script section 15, updated).** Built since the script: ring formation, `spawnActor`, `holdFire`, `pair carry` and `assist`, the Native `camp`. Still needed: gap 7 (a mount killed under its rider, or a dismount for an NPC); gap 10 (a same-stage `switchRole` that freezes and thaws the world: the first build must run it twice, to `seg-oneida-sweep` and `seg-oneida-word`, and back); gap 1's early-spring test (five groups and two hidden actors springing on one trigger, with a second group still outside); the same-tuning fairness test (gap 11) against the engine, not only the data; the creek, rims and hill terrain window with the circle on a rise (gap 13); the Native and Loyalist art (gaps 14 and 15); `snd-*` builds. No boat or other profile is named.


16. **MD-16d (2026-12-10): Native dress spec.** `docs/research/native-dress-oriskany.md` is the art spec for every Native figure in M16. Data changes: the generic ids became nation-named ones (`oneida-man` for `han-yerry`, `g-oneida`, `g-oneida-scouts`; `oneida-woman` for `tyonajanegen`; `seneca-man` for `old-smoke`, `cornplanter`, `g-seneca-1`, `g-seneca-2`; `mohawk-man` for `g-mohawk-1` and `g-mohawk-2`; outfit `haudenosaunee-trade-cloth` for both Oneida segment roles, with `-f` as the woman's cut); the History Notes Dress limit (row 23 in section 10.1, data index 21) reworded with two new sources (Six Nations Polytechnic lesson, Kane's dissertation; 27 sources); the Han Yerry limit notes the account has him on horseback and the game shows him on foot. No caption changed: the captions already name only Oneida, Mohawk and Seneca, and no staging change was needed.

**Questions.** None for the user. For the architect: (a) confirm the terrain crop id and the set number (item 3); (b) accept the `g-column` to `g-circle` swap at the storm and `spawnActor` for the Oneida pair (item 4); (c) the four Oneida Indian Nation and NPS wording corrections in item 1 (the Nation's page does not say what the script said about the sword and tomahawk, and the "terrible cost" line is on a different page from "chose the colonists"): CREDITS rows C1 and C2 may need their "Used in" text checked; (d) limit 26 tells players which wording was not re-read: keep it on the card or move it to the Codex; (e) accept the unverified Park Service Oriska, Fort Stanwix, Six Nations and Journal of the American Revolution figures as "not re-read" (item 1) until those pages are re-opened.


**Update 2026-12-11 (MD-16).** `t-ruse` 40 to 43 s, so `d-ruse` follows `d-circle`.


**Update 2026-12-11 (MD-23, user ruling "historical always passes").** N2 `run`, the historical option, now ends in a pass: `o-wi-run` became `o-pass-run`, capped at C like `o-pass-late`. It still ends the mission with `c-run`, and still unlocks M17. The outcome count is three passes and two fails; the History Notes text is unchanged (it never called the flight a what-if).
