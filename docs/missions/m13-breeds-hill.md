# M13. Breed's Hill (`a4-breeds-hill`): mission script

> **Status:** FIRST COMPLETE PASS (MD-13a, historian-mission-designer A, 2026-12-04). Build-ready script for the thirteenth mission. It is prose and tables that map one to one onto `MissionDef` (schema v3, with the ADR 0012 additions and the ADR 0020 and 0023 fields: `casualty`, `countsAsLoss`, `ammoAtMost`, `RoleDef.rounds`, `showCard`, `npc.troop`, `npc.fireAt`, `npc.breakAt`, `CaptionLine.to`). The typed file is `src/missions/data/m13-breeds-hill.ts` (not written yet). Section 16 lists every place where the script and the schema differ, and section 14 lists the engine features that do not exist yet.
> **Tier A item:** the rail fence card (section 6, `d-fence-card`) needs the architect's extra check against `native-nations.md` before any build (ADR 0011 D-14, ADR 0019 D-43). No nation reviewed it, and the game never says one did.
> **Approved by:** ADR 0011 (the 24-mission list), ADR 0019 D-41 to D-44 and the M13 sheet of `campaign-outline.md`. Choices here never change M14.
> **Primary source:** `docs/research/battles/breeds-hill.md` (cited as **BR**, by section or table). Other cites: **MG** = `maps-and-geography.md`; **PP** = `people.md`; **UC** = `uniforms-and-clothing.md`; **WT** = `weapons-and-tactics.md`; **NN** = `native-nations.md`; **OUT** = `campaign-outline.md`. I re-opened no web page for this script: every fact comes from BR, whose source list (30 items, mostly NPS, ABT, MHS) is cited by number in section 15.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning                                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **V** | Exact wording (or an exact fragment) from a source BR opened, with the quoted words in quotation marks and an `attested` ref in the data                                  |
| **S** | Standard published wording, reported later or from one secondary source. Check before it goes on screen                                                                   |
| **P** | Paraphrase of something a source says happened or was said, in modern English                                                                                             |
| **R** | Reconstruction: the likeliest wording per a scholar or museum, not an attested quote (none is used in this mission)                                                       |
| **I** | Invented by me to carry documented events. The History Notes say so                                                                                                       |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock                                                                            |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2): an actor id or `player`, set wherever a listener matters. **Choice tags** map onto the schema as in M11 and M12: *historical* = `historical: true`; *neutral* = tone `neutral`; *bad* = tone `dark`, play goes on; *what-if* = tone `dark` plus `endMission` to a `whatif` outcome; the schema's `heroic` tone is used for the options that score best.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the 1775 plan and the lidar crop are in; the script depends on relationships, not on exact positions.

**Wording rules (ADR 0021).** In the narrator's voice the dead "died" or "were killed". Contested points use neutral words ("the records do not say", "sources differ"); stronger words appear only inside attributed quotes. No heat is claimed, and the name "Bunker Hill" is used as the everyday name, with the note that the fight was on Breed's Hill.

---

## Summary

- **Premise.** 16 to 17 June 1775. About a thousand Massachusetts and Connecticut men march out of Cambridge at nine at night with picks and shovels. Ward's orders named Bunker Hill; the officers choose the nearer, lower Breed's Hill, and the digging begins at midnight. At dawn the ships open fire. In the afternoon General Howe lands more than two thousand men and attacks three times. The first two attacks break at the rail fence and the redoubt. The third takes the redoubt, hand to hand, after the Americans run short of powder. You are a composite Massachusetts militiaman of Prescott's regiment (G) beside Peter Brown, the Westford private whose letter of 25 June is the best ordinary soldier's account. When the wall is breached you play **Salem Poor**, a free man of Andover, for the run to the crop's west edge (D-44).
- **One map, one role segment.** One 1.0 km2 crop (set #4, S6d). The night march and the choice of hill are the intro; the landing is a caption, not a scene; the Neck is not ground. The Native soldiers at the rail fence are an NPC card (D-41) on the player's way through the line, and the Stockbridge-Munsee Community's own timeline line is quoted in the History Notes (D-42).
- **Three choice nodes** (3 to 4 options each, plus a hesitate result): the first assault (hold fire), the third assault (the documented course is to fight on and go out by the rear), and Poor's neighbour on the run. Five outcomes: two passes (one capped at C), two fails, one what-if ("The Parapet").
- **Powder is the limit.** The player starts with 15 rounds and there is no resupply. Poor starts the run with 2. No kill score and no accuracy metric: the grade measures hold-fire discipline, rounds kept, a wounded man helped, place in the line and conduct.
- **Length.** 14 min 11 s on a first play by the beat table (section 2), inside 12 to 15. The mission clock (play only) is about 10 min 35 s. Section 12.1 lists cuts.
- **Not in the mission:** a kill score, any Native speaking part or playable role (D-41), any Stockbridge or Mashpee battle role, the Abercrombie shot, a Peter Salem speech or a played Pitcairn shot, Warren's or Pitcairn's deaths on screen, a heat mechanic, civilians in Charlestown at risk, the player setting the fire, violence offered against a wounded or helpless person (ADR 0012 S-34), any scripted death of the player's company beyond the sourced losses.

## Changes from the outline sheet (OUT, M13)

The outline sheet is the proposal; these differences are deliberate and are listed again in the report for the architect.

1. **The opening is a 60 s intro plus a 30 s dawn cutscene, not one 90 s cutscene.** The validator rejects `intro.seconds` above 60 (`validate.ts`: 15 to 60). The night march and the choice of hill fill `c-intro` (60 s), a date and place card ("about midnight") opens play, and a dawn card plus `c-dawn` (30 s) carries the guns. The three cards of the outline (nine at night, midnight, dawn) are all kept.
2. **"Share powder with a wounded neighbour" becomes "help a wounded neighbour behind the wall".** ADR 0012 S-36 ruled that the schema has no cartridge-transfer action, so no rounds can change hands, and ADR 0019 already took the sharing out of node 1. The optional objective `o-wounded` keeps the idea and uses the assisted walk (S-20). It stays marked G: no source records either.
3. **Node 1's third option ("look in the dead men's boxes") has no mechanical gain.** The schema has no action that adds rounds, so the option is the choice to leave your place; it finds nothing and scores badly. The Putnam cannon-ball anecdote is still not used.
4. **The rail fence card is a cutscene (`c-fence`, 39 s), not a `showCard`.** `showCard` text is limited to 160 characters (ADR 0012 S-32) and the card is about 100 words. The wording is the outline's draft, unchanged.
5. **The "captured" fail is lingering in the redoubt after the breach (`fc-taken-redoubt`), not a separate scene.** "The Parapet" (staying on purpose) is the what-if at node 2. Both end with the same fact: about thirty Americans were taken.
6. **Bringing Peter Brown out is `o-brown`, done at the rear gate.** Brown follows the player from the breach to `z-rear-out`, and after the switch to Poor he runs to the west edge on his own, which is what his own letter says ("Jump'd over the wall and ran half a Mile"). He does not follow Poor.
7. **Five outcomes, not a larger tree.** Pass (two), fail (two), what-if (one). The outline lists no other what-if.
8. **Bunker Hill's rise is folded.** The real distance from the redoubt is about 0.5 km (G); the crop places the rise about 330 m from it so that the retreat has a hill to run toward. The History Notes and the stage card say so.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a4-breeds-hill` |
| `act`, `order` | 4, 13 |
| `title` | Breed's Hill |
| Title card (built from `date` and `place`) | **CAMBRIDGE, 16 JUNE 1775** / *About nine at night* |
| `date` | `{ start: '1775-06-16', end: '1775-06-17', label: 'June 16, 1775, about nine at night' }` |
| `place` | `{ name: "Breed's Hill, Charlestown", region: 'Massachusetts Bay', lat: 42.3763, lon: -71.0609 }` (a reference-site coordinate for the hill, so **G**; BR, MG 6.1) |
| `role` | `{ title: 'A Massachusetts militiaman of Prescott\'s regiment (composite)', sex: 'male', side: 'patriot', outfit: 'militia-minuteman', loadout: ['militia-musket', 'cartridge-box', 'powder-horn'], rounds: 15 }` (15 rounds, G from the militia law of 20 and the box block of 17 to 19, BR Game numbers 1; **no bayonet**, because few men had one) |
| Sex | **Male, fixed.** Militia service was by law for men 16 to 60. No female pick is offered |
| `targetMinutes` | `[12, 15]` |
| `map` (stage `start`) | `pack: 'set-04-boston'`, `terrain: 'set-04-boston-m6'` (ADR 0012 S-50: S6d is the sixth crop of set #4), `sizeMeters: [1000, 1000]` (1.0 km2), `spawn: { position: (-95, 0, 152), headingDeg: 90 }` |
| `stages` | None. One map. The Neck, the landing and the ships' berths are off the crop |
| `segments` | One: `seg-poor`. `role: { title: 'Salem Poor, free man of Andover', historicalFigure: 'poor-salem', sex: 'male', side: 'patriot', outfit: 'militia-minuteman', loadout: ['militia-musket', 'cartridge-box', 'powder-horn'], rounds: 2 }` (2 rounds: the box is nearly empty, G). `card`: `date: { start: '1775-06-17', label: 'June 17, 1775, late afternoon' }`, `place: { name: "Breed's Hill, Charlestown", region: 'Massachusetts Bay' }`. `spawn: (-120, 0, 124)`, heading 270. Card text on screen: **SALEM POOR** / *Breed's Hill, 17 June 1775, late afternoon* |
| `environment` | `{ startHour: 21.0, weather: 'clear', season: 'summer' }`, no `timeScale` (time moves by `setEnvironment`, section 12.2). Clear, warm and humid, with no heat mechanic and no misfire change (BR Weather; the `weather` value stays `clear`) |
| `intro` | `{ cutscene: 'c-intro', seconds: 60 }` (validator maximum, change 1) |
| Location set | #4 Boston and Charlestown (crop S6d; shares the kit with M1, M7 to M10). New to this mission: the redoubt, the breastwork, the rail fence, the beach wall, the hay pasture and the burning town |
| Sensitivity tier | C (OUT); **Tier A for the rail fence card only**. Depiction notes in section 9 |

### Weather, light, moon and season (research basis: BR "Weather, moon, tide and light")

- **Clear, warm, humid afternoon.** About 61 F in the morning rising to about 80 F, a clear sky, a southwest wind (Ludlum, via the Blue Hill Observatory, BR [27]). "The hottest day" is a later tradition and is not used; no heat drain, no misfire multiplier. Smoke, not haze, is the atmosphere: the ships, the volleys and the burning town.
- **Moon.** 87 percent lit and waning; it rises about 22:20 on the 16th and stands about 15 degrees up at midnight (G, BR). The march is by lantern before the moonrise. No source opened mentions the moon that night; the script does not claim it.
- **Sun (G, BR).** Sunrise 04:21, civil twilight from 03:47. The sun stands about 49 degrees up in the south-west at 3:00 p.m. and about 37 at 4:00. The defenders face east, so the sun is behind them and in the British eyes (geometry only, no source says it); sunset is 19:38.
- **Tide (S).** Rising toward high water between about 2:00 and 3:00 p.m.: a wet beach and wide flats on the Mystic side. No tide mechanic.
- **Ground.** Long uncut hay and grass with stone walls, rail fences and hedges hidden in it, a few apple trees, a marsh toward the Mystic (BR Terrain). The dig is on bare, trodden earth.

---

## 1.1 Map geography for the level team (all G)

**Crop.** About 1,000 m by 1,000 m (1.0 km2). With the redoubt at (-90, 120) the crop centre is about 90 m east and 120 m north of the hill, so a reference box (1 degree of latitude = 111.2 km, 1 degree of longitude at 42.38 N = 82.3 km) is about 42.3729 to 42.3819 N and -71.0659 to -71.0537 W. The level builder checks it against the Page 1775 plan and the Leventhal Neck plans; BR could not measure the plan (no coordinates in any page opened).

**What the crop leaves out.** The Neck is about 1.2 km from the redoubt and the landing at Moulton's Point about 800 m (G, BR Terrain): neither fits. The landing is a caption (`d-wait` line 3). The Neck is a caption (`d-run` line 1). The run ends at the west edge on a card.

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| Redoubt (earth fort, roughly square, 6 to 8 ft walls, wooden firing step, fascines, gabions and barrels, one entrance at the rear) | centre (-90, 120), about 45 m a side (x -112.5 to -67.5, z 97.5 to 142.5); rear gate in the west wall at (-113, 120) | Sources disagree on the size (BR Terrain table); the level uses 40 to 50 m a side and no figure is printed |
| Breastwork (about 100 yd, from the redoubt toward the Mystic marsh) | (-80, 98) to (-75, 10) | About 88 m; BR Terrain |
| Rail fence (posts, rails and hay), held by Durkee's company | line x = -260, z 28 to -300, south end at (-250, 28) | About 190 m from the redoubt (BR: about 200 yd back, to the left of the redoubt, running toward the Mystic); the player's walk to it is along the back of the breastwork |
| Beach wall (Stark's stone wall on the Mystic beach, an extension of the fence) | (-260, -300) to (-260, -336) | The first column was stopped here (BR) |
| Mystic beach and marsh | z about -310 to -340; the river beyond | North edge of the crop |
| Bunker Hill rise (folded, change 8) | centre (-380, -40), radius 60 | Real distance about 0.5 km, G; stands as the hill the retreat runs toward |
| Morton's Hill (35 ft) | (340, -250) | North-east; ambient |
| Charlestown (wooden houses on the south slope, fired with heated shot) | box centre (100, 375), size (300, 10, 160) | South edge; smoke drifts across the American right |
| British forming ground (the foot of the hill, east) | x 20 to 60, z 100 to 130 at each assault's start | The real forming ground was at the foot of the hill, east and south-east; the game places the lines about 90 to 130 m from the east wall (the intro and the card say the landing was farther back) |
| The Neck | off the crop, west | A caption only |

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-company` circle (-90, 150) r 14; `z-redoubt` box centre (-90, 120) size (45, 6, 45); `z-rear-gate` circle (-113, 120) r 7; `z-rear-wall` circle (-100, 128) r 10 (the sheltered ground behind the west wall); `z-rear-out` box centre (-150, 125) size (70, 6, 90) (the slope outside the rear wall); `z-wall-east` box centre (-67, 120) size (3, 4, 45); `z-breastwork` box centre (-78, 54) size (6, 3, 88); `z-open-1` box centre (-30, 120) size (75, 6, 110) (75 m from the east wall, where the British open fire); `z-band-1` box centre (-44.5, 120) size (46, 6, 110) (46 m, the hold-fire band of assault 1, BR Game numbers 3); `z-band-2` box centre (-55, 120) size (25, 6, 110) (25 m, assault 2, BR Game numbers 4); `z-open-3` box centre (-42, 120) size (50, 6, 110) (the charge shock range, ADR 0020 and `npc-combat-tuning.ts`); `z-fence` circle (-250, 28) r 20 (the card trigger); `z-durkee` box centre (-260, 40) size (14, 4, 60); `z-beach-wall` box centre (-260, -318) size (4, 3, 36); `z-neighbour` circle (-175, 125) r 9; `z-ship-miss` circle (-300, 105) r 10; `z-bunker-rise` circle (-380, -40) r 60; `z-west-edge` box centre (-455, 60) size (20, 6, 300); `z-charlestown` box centre (100, 375) size (300, 10, 160); `z-dig-1` circle (-100, 152) r 8; `z-dig-2` circle (-80, 154) r 8.

**Markers.** `m-redoubt` (-90, 120); `m-dig-1` (-100, 152); `m-dig-2` (-80, 154); `m-prescott` (-90, 104); `m-salem` (-75, 115); `m-neighbour-1` (-95, 112); `m-redoubt-east` (-67, 120) (the British objective); `m-fence` (-250, 28); `m-beach-wall` (-260, -316); `m-west-edge` (-455, 60); `m-ships` (-300, 400) (the sound position of the ships' guns, on the Charles side, south-west); `m-landing` (480, -150) (a faint sound position at the east edge: drums and oars); `m-charlestown` (100, 375).

**Paths.** `p-fence-walk` (-90, 100), (-100, 60), (-150, 40), (-250, 30) (about 193 m, behind the breastwork); `p-retreat` (-113, 120), (-200, 122), (-300, 105), (-380, 80), (-455, 60) (about 336 m); `p-british-fall-back` (20, 110), (120, 110), (300, 100); `p-beach-back` (-250, -312), (-120, -300), (0, -310).

**Sound ids (proposals for `MissionRegistries.sounds`).** Existing ids reused: `snd-volley-regulars` (British volleys), `snd-volley-bridge-militia` (American volleys; rename candidate `snd-volley-militia`), `snd-drum-muster`, `snd-huzza-regulars`. New: `snd-ship-gun`, `snd-ship-impact`, `snd-drum-advance`, `snd-wall-melee`, `snd-fire-town`. Positional ones use `at` a marker; the ships' guns use `m-ships`, the drums `m-landing`.

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play with the intro. Fixed beats are caption lengths from section 6 (`captionDurationMs`, speed 1). Choice time uses 10 s each. March pace is engine-owned (S-29): British lines advance at E-11's quick pace and stop to re-dress at fences, and mission data carries no pace number. Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze (stops the clock, S-5).

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | `c-intro`, title card inside (Cambridge, 9 p.m.; the halt on Bunker Hill; the first spades) | C | 60 |
| 0b | Card: Breed's Hill, about midnight | K | 4 |
| 1a | Dig in with the company, `d-dig` | P | 55 |
| 1b | Card: dawn, then `c-dawn` (30 s) | K, C | 34 |
| 1c | The first shots from the ships, `d-lively` | P | 35 |
| 1d | The long morning, the landing, the town alight, `d-wait`; optional Salem | P | 45 |
| 2a | First assault, forming and approach, `d-a1-form` | P | 40 |
| N1 | The first assault | Q | 10 |
| 2b | The volley and the break, `d-a1-volley`, `d-a1-after` | P | 55 |
| 2z | The lull before the second | P | 10 |
| 3 | Second assault: forming, volley, break, `d-a2-*` | P | 70 |
| 4a | Powder check and the walk to the fence, `d-check` | P | 57 |
| 4b | `c-fence` (the card) | C | 39 |
| 4c | The walk back, `d-fence-back` | P | 53 |
| 5a | Third assault, forming and approach, `d-a3-form` | P | 40 |
| N2 | The third assault | Q | 10 |
| 5b | At the wall: the butt and the powder, `d-a3-clash`, `d-low`, `d-empty` | P | 55 |
| 5c | Card (Warren, Pitcairn), `d-breach`, out by the rear | K, P | 35 |
| 6a | Segment card (Poor) | K | 4 |
| 6b | Poor's run, `d-poor-start`, `d-run` | P | 90 |
| N3 | The neighbour | Q | 10 |
| 7 | `c-end` and the end summary | C | 40 |
| | **Total** | | **851 s = 14 min 11 s** |

By category: play 635 s, cutscene 169 s (`c-intro` 60, `c-dawn` 30, `c-fence` 39, `c-end` 40; the title card is inside `c-intro`), cards 17 s (midnight 4, dawn 4, the breach 5, the segment 4), choices 30 s. Cards hold the clock (S-32, S-5).

**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **635 s (10 min 35 s)**, a fast run that skips every optional is about 560 s, and a replay that skips the intro is about 13 min of wall time. The 8-minute floor (ADR 0011 R-B, S-22) is met with a wide margin. No time metric is graded (section 7): the assaults are timed by the script, not by the player.

### 2.2 Beats in one line each

1. **Intro.** Lanterns on Cambridge Common, the halt on Bunker Hill, the argument, Breed's Hill, the first spades.
2. **The dig.** Spades and packed earth; the barrels. Peter Brown works beside you.
3. **Dawn.** HMS *Lively* fires; the men drop their tools; Prescott walks the parapet.
4. **The long morning.** More men come up; Stark's men and Knowlton's fill the rail fence; the landing and the burning town are told in captions.
5. **First assault.** Two lines up the slope, the hold-fire order, **N1**, the volley, the break.
6. **Second assault.** Again, nearer; the grenadiers fall; a neighbour is hit.
7. **The powder check.** Little powder left; the walk to the rail fence and the card on Durkee's company.
8. **Third assault.** Packs off, bayonets, no firing; **N2**; the wall, the butt and the stones; the breach.
9. **Salem Poor.** Out by the rear to the slope; **N3**, the neighbour; the run to the west edge; Peter Brown over the wall.
10. **The close.** The petition card, the British held the field, Charlestown in ashes.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 60 s, `intro.seconds` = 60)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 4 | Black, then the title card | CAMBRIDGE, 16 JUNE 1775 / About nine at night. Role line under it: *You are a militiaman of Prescott's regiment.* | none |
| 1 | 14 | Low, Cambridge Common by lantern | Two sergeants with lanterns lead; about a thousand men in everyday coats fall in behind carts of picks, shovels and fascines. Prescott is the only man in uniform (NPS lesson, BR). A quiet column, no drum | i01 |
| 2 | 14 | A halt on a hill in the dark | Officers argue over a map by lantern: Prescott, Putnam, the engineer Gridley (shown from behind, no faces beyond Prescott's). A hand points toward the nearer hill | i02 |
| 3 | 14 | The lower hill, a rising moon behind it | Men stack their muskets and take up spades; the engineer lays out the lines with stakes and string; the first earth is turned | i03, i04 |
| 4 | 14 | Close on the player's spade | A Westford man (Peter Brown) hands over a spade. Cut to play | none |

Control passes in the redoubt's south side at `m-dig-1`. Objective on screen: *Dig in with your company.* The intro's captions run 26.8 s.

Why these lines: the 9 p.m. march, the 800 Massachusetts and 200 Connecticut men, the two lantern sergeants and Prescott's uniform are NPS and Brown's (BR Timeline); Ward's orders and the choice of Breed's Hill are NPS (BR Summary); the digging at "about 12, o Clock" is Prescott's own wording (attested, BR Attested words).

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 6 and `optionalTotal` is 5.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-dig` (initially active) | Dig in with your company | `m-dig-1`, `m-dig-2` | Flags `dug-1` and `dug-2` both true (each set by `interact`) | none |
| `o-hold1` | Hold the works through the first assault | `z-redoubt` | Flag `a1-done` true (set when the first line breaks, `tr-a1-break`) | none |
| `o-hold2` | Hold the works through the second assault | `z-redoubt` | Flag `a2-done` true | none |
| `o-fence` | Ask at the rail fence for powder | `m-fence` | Flag `fence-done` true (set after `c-fence`) | none |
| `o-stand` | Stay at the wall in the third assault until it is breached | `z-wall-east` | all of: flag `breached`, not flag `fell-back`, not flag `left-before` | any of: flag `fell-back`, flag `left-before` (a failed objective, not a failed mission) |
| `o-out` | Get out by the rear and reach the west edge | `z-west-edge` | all of: flag `switched`, player in `z-west-edge` | `fc-taken-redoubt`, `fc-taken-run`, `fc-killed` |

The outline's old "hold the redoubt through the assaults and fall back with your company" is amended, because the redoubt fell, many men had left before the third assault, and Prescott's own letter says "We was obliged to retreat through them" (BR mismatch 5).

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-place` | Keep your place in the line | `z-redoubt` | Flag `a3-live` true and not flag `left-line` | `left-line` is set by N1 `boxes` and N2 `fall` and `left` |
| `o-wounded` | Help a wounded neighbour behind the wall | `m-neighbour-1` to `z-rear-wall` | all of: flag `n1-helped`, actor `neighbour-1` in `z-rear-wall` | Interact with `neighbour-1` (wounded by `casualty` at `tr-a2-fire`); he follows with the assisted walk (S-20); a composite (G; BR Game use notes). Replaces "share powder" (change 2) |
| `o-rounds` | Keep six rounds for the third assault | `z-redoubt` | Flag `kept-rounds` true | Set once by `tr-kept-rounds` at the start of assault 3 if the player has at least six rounds (`not ammoAtMost 5`). Starting from 15, this means no more than nine shots in the first two assaults |
| `o-brown` | Bring Peter Brown out | `z-rear-out` | Flag `brown-out` true | Active from the breach (`tr-breach-brown`). Set when Brown and the player are both in `z-rear-out` after the breach. Not available after N2 `left` (Brown stays) |
| `o-neighbour` | Help Poor's neighbour to the west edge | `z-neighbour` to `z-west-edge` | all of: flag `poor-helped`, actor `neighbour-poor` in `z-west-edge`, not actor `neighbour-poor` dead | Set active at `tr-switch`; completes only with N3 `help` |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | player dead | `o-fail-killed` | You fell on the hill. The Americans lost about 450 killed, wounded or taken that day. |
| `fc-taken-redoubt` | all of: timer `t-gate` elapsed, not flag `switched` | `o-fail-taken` | You were still in the works when the British took them. About thirty Americans were captured. |
| `fc-taken-run` | all of: timer `t-run` elapsed, not flag `edge-done` | `o-fail-taken` | The British reached you on the slope. About thirty Americans were captured. |
| what-if | N2 `parapet` | `o-wi-parapet` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6). **Player exposure** is an engine tuning target for E-11, not data (S-18); the targets are in 7.5.

**Not a fail, on purpose.** An empty cartridge box is a state, not a death (`ammoAtMost 0`, S-27): the officer's line and the butt stroke are what remain. Breaking early (N2 `fall` or `left`) is not a fail: it fails `o-stand`, costs choice weight, and `left` caps the grade.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | Intro and the midnight card | The dig, at the south wall |
| `cp-dig` | `o-dig` complete | The redoubt at dawn, before `c-dawn` |
| `cp-a1` | `tr-a1-form` | The parapet, before the first assault steps off |
| `cp-a1-done` | The first break | The redoubt, between assaults |
| `cp-check` | The powder check begins | The redoubt, before the walk |
| `cp-fence` | After `c-fence` | The fence, before the walk back |
| `cp-a3` | `tr-a3-form` | The parapet, before the third assault |
| `cp-poor` | The switch to Poor | The slope outside the rear wall |

---

## 4. Choice nodes (three)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone**, what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* is an unhistorical option that ends the mission as a discovered branch and carries no grade. No choice changes M14. Card labels are 60 characters or fewer (the longest is 49). `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`.

### N1. The first assault (`n-first`, speaker `officer-company`)

**Trigger:** `d-a1-form` done; `g-assault-1` is advancing up the slope. **Source:** the hold-fire orders are documented for Prescott (the enemy "advanced within 30 yards when we gave them such a hot fire", attested), Stark (fire held until the British passed a stake 35 yards out, Blumberg) and Knowlton ("within fifteen rods", Ketchum, S) (BR Commanders, Game use notes). The thirst and hunger are Brown's and NPS's. **Option 2 and 3 are design options.** No source records anyone firing early or leaving his place in the first assault.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `hold` "Hold your fire until the word" | **Historical**, heroic | `d-a1-hold` | none beyond `n1-done` | +1 |
| 2 | `early` "Fire at the first line coming up the slope" | **Neutral** | `d-a1-early` | `setFlag fired-early true` (powder wasted; the player is told to hold, so the shot is a choice, and the first-shot trigger `tr-early-fire` also sets this flag if the player fires before the band) | -0.25 |
| 3 | `boxes` "Leave your place to look through the nearby boxes" | **Bad** | `d-a1-boxes` | `setFlag left-line true`; no rounds are gained (S-36: no transfer action); you rejoin at the parapet | -0.75 |
| Hesitate | (timer) | Neutral | `d-a1-hesitate` | You hold by freezing: same as option 1 | 0 |

### N2. The third assault (`n-third`, speaker `officer-company`)

**Trigger:** `d-a3-form` done; `g-assault-3` is coming up with bayonets, no firing, packs off. **Source:** Prescott: "We was obliged to retreat through them while they kept up as hot a fire as it was possible for them to make" (attested); "very few Bayonets"; "Our Amunition being nearly exausted could keep up only a scattering Fire" (attested); many militiamen had left before the third assault (NPS lesson, Prescott, Blumberg, BR Choice points 2); about 30 Americans were captured (ABT, MHS). **No order to withdraw is recorded in any source BR opened**, so options 2 and 3 are the men's own choices, and "stand to the bayonet" is gone because the Americans had very few.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `fight` "Fight on with the butt until the wall is breached" | **Historical**, heroic | `d-a3-fight` | none beyond `n2-done` (the documented course: fight, then go out by the rear) | +1 |
| 2 | `fall` "Fall back at once toward Bunker Hill" | **Neutral** | `d-a3-fall` | `setFlag fell-back true`; `setFlag left-line true`; `setBehavior peter-brown follow:player` (you go with your company) | 0 |
| 3 | `left` "Leave the redoubt before the assault, as many did" | **Bad** | `d-a3-left` | `setFlag left-before true`; `setFlag left-line true`; Brown stays at the wall. Ends in `o-pass-gone` (cap C) | -0.75 |
| 4 | `parapet` "Stay at the parapet to the end" | **Bad, what-if** | `d-a3-parapet` | `cutscene c-parapet`; `endMission o-wi-parapet` | n/a |
| Hesitate | (timer) | Neutral-bad | `d-a3-hesitate` | You stand and the wall decides: same as option 1 | -0.25 |

### N3. The neighbour (`n-neighbour`, Salem Poor segment, speaker `narrator`)

**Trigger:** the player enters `z-neighbour` after `tr-switch`. **Source:** the NPS says Poor "helped wounded men" in the retreat (BR Salem Poor); nothing records who, where or how. The neighbour is a composite and the screen flags him. **Option 1 is `historical` only in the general sense the NPS gives; every detail is design (G).**

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `help` "Stop and help the wounded man" | **Historical**, heroic | `d-poor-help` | `setFlag poor-helped true`; `setBehavior neighbour-poor follow:player` (the assisted walk, S-20; carrying slows the player to 0.6 of run speed, BR Game numbers 11) | +1 |
| 2 | `go` "Keep going" | **Neutral** | `d-poor-go` | `setBehavior neighbour-poor idle` | 0 |
| 3 | `throw` "Throw down your musket to run faster" | **Bad** | `d-poor-throw` | `setFlag threw-musket true` (no action takes a weapon away, so this is a flag and a caption; section 14 asks for one) | -0.75 |
| Hesitate | (timer) | Neutral | `d-poor-hesitate` | Another soldier takes him along: `setBehavior neighbour-poor flee:m-west-edge` (he is helped, but not by you) | 0 |

**Hooks, strongest first:** N2 (the real moment: the documented course is the hard one), N1 (the discipline that the sources praise), N3 (Poor's one documented act).

---

## 5. Outcomes and the end-of-mission summary

Five outcomes, so the branch tracker reads "2 of 5 outcomes discovered". Two are passes, two are fails, one is a what-if. A what-if is recorded as discovered but carries no grade.

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-full` | pass | Out by the Rear | `o-dig` to `o-out` done, no `left-before` | You held the works through two assaults, fought at the wall in the third, and went out by the rear. Salem Poor's run took you to the west edge. | none |
| `o-pass-gone` | pass | Gone Before the Third | N2 `left`, otherwise a pass | You left before the third assault, as many militiamen did. The run took you to the west edge. | C |
| `o-fail-killed` | fail | Killed on the Hill | `fc-killed` | You fell on the hill. The Americans lost about 450 killed, wounded or taken. | none |
| `o-fail-taken` | fail | Taken at the Redoubt | `fc-taken-redoubt` or `fc-taken-run` | You were taken. About thirty Americans were captured that day. | none |
| `o-wi-parapet` | what-if | The Parapet | N2 `parapet` | You stayed at the parapet after the wall was breached. About thirty Americans were captured that day. | none |

Every outcome is reachable: `o-wi-parapet` by `parapet`, `o-fail-killed` by `fc-killed`, `o-fail-taken` by dithering in the works past `t-gate` or on the run past `t-run`, `o-pass-gone` by `left`, `o-pass-full` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `hold` | You held your fire until the British were close. |
| N1 `early` | You fired at the first line and wasted powder. |
| N1 `boxes` | You left your place to look through the boxes and found nothing. |
| N1 hesitate | You froze at the parapet and held by accident. |
| N2 `fight` | You fought on at the wall until it was breached. |
| N2 `fall` | You fell back toward Bunker Hill before the wall was breached. |
| N2 `left` | You left the redoubt before the assault. |
| N2 `parapet` | You stayed at the parapet to the end. |
| N2 hesitate | You froze, and the wall decided for you. |
| N3 `help` | You stopped and helped the wounded man. |
| N3 `go` | You kept going and left him to others. |
| N3 `throw` | You threw down your musket and ran. |
| N3 hesitate | You stood over him until another soldier took him along. |

---

## 6. Caption script (`dialogue`)

**Conventions.**
- Captions only. There is no voice acting; each line is shown as text and drives lip and face animation, using the tone as the face preset. `narrator` is a short card line or a quoted letter, never a character.
- **Duration** (s) is the engine's rule from `src/missions/captions.ts`: `max(1.5, 0.6 + 0.06 x characters)` seconds at normal speed, no authored `durationMs`. The table sums below were computed by script from the exact text.
- **Path:** **M** = main path of a competent historical run. **B** = branch, optional, or a choice result.
- **Speakers.** `player` is the composite militiaman (shown as "You") before the switch and **Salem Poor** after it. Names the sources give: Prescott, Brown, Peter Salem (no line is his), Stark and others in narrator lines only. Unnamed and invented: `officer-company`, `neighbour-1`, `neighbour-poor`. No Native man speaks, and no man at the rail fence speaks.
- **Spelling:** modern American, with the attested quotations keeping their own spelling ("Intrenchmant", "Amunition", "exausted", "Jump'd").
- **Lines kept out on purpose:** "Don't fire until you see the whites of their eyes" as a fact or as any named man's order (it appears only as "It is said", `d-a1-form` line 4); any sourced Peter Salem line (none exists); any speech for Salem Poor beyond plain commands (the petition is his voice, read on the end card); any Native character's speech; the Abercrombie shot; the Putnam cannon-ball anecdote (a single secondary source); "I have no command here" as Warren's speech (the narrator says he took no command, tagged S); the claim that the Americans were out of powder because they were badly led (Brown's suspicion of "treachery" is one soldier's letter).
- **Real people's lines.** Prescott's and Brown's captions are modern wordings of what their own letters say, or the letters' exact fragments in quotation marks with an `attested` ref (V). **Prescott never says an invented word:** his spoken lines (`d-lively` line 3, `d-a1-form` line 2, `d-a3-form` line 3, `d-breach` line 2) restate the content of his letter to John Adams (the shot cannot reach them, the enemy within 30 yards, powder nearly gone, retreat through them) and are tagged P. Brown's spoken lines in `d-dig` and `d-a1-after`, `d-a2-after` are I. Everything else the named men say is I or P and the History Notes say so.
- **Counts:** 80 lines as scripted (82 caption parts in the data after the splitter cut two long lines) (main path 333.3 s, about 5 min 33 s of caption time, 117.5 s of it inside cutscenes; branch lines 77.8 s more, of which about a quarter play in one run). Tags: V 8, P 35, I 36, S 1, no R, no G.


#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its 60 s.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Night of 16 June 1775. About a thousand Massachusetts and Connecticut men leave Cambridge Common with picks and shovels. | neutral |  | P | 7.8 |
| 2 | M | narrator |  | General Ward's orders named Bunker Hill. Colonel Prescott, General Putnam and the engineer Richard Gridley decide to fortify the lower hill nearer Boston. | neutral |  | P | 9.8 |
| 3 | M | narrator |  | Prescott later wrote, "we began the Intrenchmant about 12, o Clock." | neutral |  | V | 4.7 |
| 4 | M | narrator |  | The hill is Breed's Hill, and the ships in the harbor can see it. | neutral |  | P | 4.5 |

#### 1a The digging (play)

**`d-dig`**. Plays at `tr-start`, when control begins. Objective `o-dig`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | Take a spade and start on the south wall. We want the face done before it gets light. | determined |  | I | 5.7 |
| 2 | M | peter-brown | player | Westford men are on the north side. Keep the earth coming this way. | neutral |  | I | 4.6 |
| 3 | M | player | peter-brown | Where do I put it? | neutral |  | I | 1.7 |
| 4 | M | peter-brown | player | Pack it behind the barrels and tamp it down hard. | neutral |  | I | 3.5 |

#### 1b Dawn (cutscene `c-dawn`)

**`d-dawn`**. Plays in `c-dawn` after the dawn card.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | At about five in the morning the guns of HMS Lively open fire on the new works. | neutral |  | P | 5.3 |
| 2 | M | narrator |  | The men have had no sleep. Peter Brown, a Westford private, wrote of "very little to eat, no drink but rum." | neutral |  | V | 7.1 |
| 3 | M | narrator |  | Colonel Prescott walks the parapet to show his men that the shot cannot hurt them. | neutral |  | P | 5.5 |

#### 1c The first shots (play)

**`d-lively`**. Plays at `tr-lively`, when control returns after `c-dawn`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | Down behind the wall! | afraid | shout | I | 1.9 |
| 2 | M | narrator |  | The first shots fall short, and the men go back to digging. | neutral |  | P | 4.1 |
| 3 | M | prescott | officer-company | The balls cannot reach us here. Back to your work. | determined |  | P | 3.6 |

#### 1d The long morning (play)

**`d-wait`**. Plays at `tr-wait`, after `o-dig`. The player may idle or walk the works (Salem, the wounded).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Through the morning more men come up. Colonel Stark's New Hampshire men and Captain Knowlton's Connecticut company strengthen a rail fence to the north with posts, rails and hay. | neutral |  | P | 11.3 |
| 2 | M | narrator |  | Dr. Joseph Warren comes to the hill as a volunteer and takes no command. | neutral |  | S | 4.9 |
| 3 | M | narrator |  | Early afternoon. Boats land the British at Moulton's Point. They form at the foot of the hill, and some of them sit down to eat. | neutral |  | P | 8.3 |
| 4 | M | narrator |  | Heated shot sets the wooden houses of Charlestown alight. The smoke drifts across the American right. | neutral |  | P | 6.7 |

#### 1e Peter Salem (optional)

**`d-salem`**. `interact` with `peter-salem`. No line is his.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | Peter Salem, a Framingham man freed to enlist, stands in Captain Drury's company in the redoubt. The story that he shot Major Pitcairn is often disputed. | neutral |  | P | 9.8 |

#### 2a First assault, forming (play)

**`d-a1-form`**. Plays at `tr-a1-form`, when `g-assault-1` steps off. N1 follows.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | They are coming up in two lines, and it is a long, steep climb for them. | neutral |  | I | 4.9 |
| 2 | M | prescott | officer-company | Hold your fire. Not until they are within thirty yards. | determined |  | P | 3.9 |
| 3 | M | narrator |  | On the left, Colonel Stark sets a stake thirty-five yards out and orders no firing until the British pass it. | neutral |  | P | 7.1 |
| 4 | M | narrator |  | It is said that an officer told the men to wait for the whites of the enemy's eyes. No writer of the time records it, and Prescott, Putnam and Stark have each been credited with the words. | neutral |  | P | 11.9 |

#### N1 results

**`d-a1-hold`**. Pick `hold`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | Steady. Wait for the word. | determined |  | I | 2.2 |

#### N1 results

**`d-a1-early`**. Pick `early`, or `tr-early-fire` before the band.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | officer-company | player | Who fired? Save your powder, man. We have no more coming. | angry |  | I | 4.0 |

#### N1 results

**`d-a1-boxes`**. Pick `boxes`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You go through the nearest boxes. Nobody has powder to spare. | neutral |  | I | 4.3 |
| 2 | B | officer-company | player | Back to your place! | angry | shout | I | 1.7 |

#### N1 results

**`d-a1-hesitate`**. Timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You stand at the parapet and do not move. The line comes on, and you hold only because you did not think to fire. | neutral |  | I | 7.4 |

#### 2b First assault, the volley (play)

**`d-a1-volley`**. Plays at `tr-a1-fire`, when `g-assault-1` is in `z-band-1`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Prescott wrote that the enemy "advanced within 30 yards when we gave them such a hot fire." | neutral |  | V | 6.1 |
| 2 | M | officer-company | player | Now! Give it to them! | determined | shout | I | 1.9 |

#### 2c First assault, after (play)

**`d-a1-after`**. Plays at `tr-a1-break`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The first line breaks and falls back down the slope. On the beach the light infantry meet Stark's stone wall, and they break there too. | neutral |  | P | 8.7 |
| 2 | M | peter-brown | player | They are going back. They are going back! | surprised |  | I | 3.1 |

#### 3a Second assault (play)

**`d-a2-form`**. Plays at `tr-a2-form`, 15 s after the break.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | About a quarter of an hour later the British come again, at the fence and the redoubt together. | neutral |  | P | 6.3 |
| 2 | M | officer-company | player | Again. Hold, hold, and let them close. | determined |  | I | 2.9 |

#### 3b Second assault, the volley (play)

**`d-a2-volley`**. Plays at `tr-a2-fire`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Grenadiers of the 4th, 10th and 52nd Foot are cut down on the slope. Much of General Howe's staff is killed or wounded. | neutral |  | P | 7.7 |
| 2 | M | neighbour-1 | player | I am hit. It is only my leg. | pain |  | I | 2.3 |

#### 3c After the second assault (play)

**`d-a2-after`**. Plays at `tr-a2-break`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | peter-brown | player | My horn is near empty. How many have you? | exhausted |  | I | 3.1 |
| 2 | M | player | peter-brown | Not enough. | exhausted |  | I | 1.5 |

#### 3d The wounded neighbour (optional)

**`d-wounded`**. `interact` with `neighbour-1`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | neighbour-1 | player | Get me back behind the wall. | pain |  | I | 2.3 |
| 2 | B | player | neighbour-1 | Put your arm over my shoulder. | determined |  | I | 2.4 |

#### 4a The powder check (play)

**`d-check`**. Plays at `tr-check`. Objective `o-fence`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | Powder is going fast. Go along behind the breastwork to the rail fence and ask if anyone there can spare some. | determined |  | I | 7.2 |
| 2 | M | player | officer-company | I will ask. | neutral |  | I | 1.5 |

#### 4b The rail fence card (cutscene `c-fence`, Tier A)

**`d-fence-card`**. Plays in `c-fence`. Narrator only, no speech by any man at the fence. Wording is the outline draft (D-41, D-43).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | At the rail fence stood Captain John Durkee's company of Connecticut men, a mixed company of white, Black and Native men. | neutral |  | P | 7.9 |
| 2 | M | narrator |  | Two Mohegan men were stationed there, Samuel Ashbow Jr. and Jonathan Occum. | neutral |  | P | 5.1 |
| 3 | M | narrator |  | Joseph Paugenit, a Mashpee Wampanoag man, and Ebenezer Ephraim, a Nipmuc man of Hassanamisco, also fought on the hill, though the records do not say where. | neutral |  | P | 9.9 |
| 4 | M | narrator |  | At least fifteen Native men fought that day. Samuel Ashbow Jr. is believed to have died in the last assault. | neutral |  | P | 7.1 |
| 5 | M | narrator |  | The Mohegan Tribe, the Mashpee Wampanoag Tribe and the Hassanamisco Band of the Nipmuc are present today. | neutral |  | P | 6.9 |

#### 4c Back at the redoubt (play)

**`d-fence-back`**. Plays at `tr-fence-back`, when the player returns to `z-company`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | player | officer-company | They have none to spare. | neutral |  | I | 2.0 |
| 2 | M | officer-company | player | Then we make what we have last. | determined |  | I | 2.5 |

#### 5a Third assault, forming (play)

**`d-a3-form`**. Plays at `tr-a3-form`. N2 follows.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | General Howe has the packs and some coats taken off, brings up fresh men and orders bayonets and no firing. | neutral |  | P | 7.0 |
| 2 | M | narrator |  | Prescott wrote that his men had "very few Bayonets." | neutral |  | V | 3.7 |
| 3 | M | prescott | officer-company | Our powder is nearly gone. | exhausted |  | P | 2.2 |
| 4 | M | officer-company | player | When the powder is gone, use the butt. | determined |  | I | 2.9 |

#### N2 results

**`d-a3-fight`**. Pick `fight`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | Stand fast, then. Butts and stones when the powder is gone. | determined |  | I | 4.1 |

#### N2 results

**`d-a3-fall`**. Pick `fall`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | officer-company | player | Where are you going? The wall is not down yet! | angry | shout | I | 3.4 |
| 2 | B | narrator |  | No order to withdraw is recorded. You go on your own account. | neutral |  | P | 4.3 |

#### N2 results

**`d-a3-left`**. Pick `left`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | Many militiamen had already gone by now. You go with them, and the hill behind you fills up with men who are not fighting. | neutral |  | P | 7.9 |

#### N2 results

**`d-a3-parapet`**. Pick `parapet` (cutscene `c-parapet`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You stay at the parapet to the end. The British come over the wall, and about thirty Americans are taken that day. | neutral |  | P | 7.4 |

#### N2 results

**`d-a3-hesitate`**. Timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You stand with your musket and do not move. The wall will decide for you. | neutral |  | I | 5.0 |

#### 5b Third assault, the wall (play)

**`d-a3-clash`**. Plays at `tr-a3-clash`, when `g-assault-3` is at the wall.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Prescott wrote that with "Our Amunition being nearly exausted" his men "could keep up only a scattering Fire." | neutral |  | V | 7.2 |
| 2 | M | narrator |  | The British come over the wall. The Americans answer with musket butts and stones. | neutral |  | P | 5.5 |

#### 5c Powder running out (play)

**`d-low`**. Plays once at `tr-low`, when `ammoAtMost 3` holds during the third assault.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | Count your rounds. Keep what you have for the wall. | determined |  | I | 3.7 |

#### 5d The empty box (play)

**`d-empty`**. Plays once at `tr-empty` (`ammoAtMost 0`). Not a fail.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | Your box is empty. Most of the men around you are in the same case. | neutral |  | P | 4.6 |

#### 5e The breach (play)

**`d-breach`**. Plays at `tr-breach`, after its `showCard` (Warren and Pitcairn).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | officer-company | player | The wall is down! Out by the rear! | afraid | shout | I | 2.6 |
| 2 | M | prescott | officer-company | We must go back through them. | determined |  | P | 2.3 |

#### 6a Salem Poor (play)

**`d-poor-start`**. Plays at `tr-poor`, when the segment begins.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Salem Poor, of Andover, bought his freedom in 1769. He is in an Andover company on the hill. | neutral |  | P | 6.1 |
| 2 | M | neighbour-poor | player | I cannot put my weight on it. | pain |  | I | 2.3 |

#### N3 results

**`d-poor-help`**. Pick `help`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | player | neighbour-poor | Put your arm over my shoulder. We go west, over the hill. | determined |  | I | 4.0 |
| 2 | M | neighbour-poor | player | Leave me. They will catch you. | pain |  | I | 2.4 |
| 3 | M | player | neighbour-poor | No. Walk. | determined |  | I | 1.5 |

#### N3 results

**`d-poor-go`**. Pick `go`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You leave him for the men behind you. The slope is full of men going the same way. | neutral |  | I | 5.5 |

#### N3 results

**`d-poor-throw`**. Pick `throw`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You throw down your musket and run light. | neutral |  | I | 3.1 |

#### N3 results

**`d-poor-hesitate`**. Timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You stand over him. Another soldier hauls him up and takes him along. | neutral |  | I | 4.7 |

#### 6b The run (play)

**`d-run`**. Plays at `tr-run`, when the player passes `z-bunker-rise`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Ahead lies Charlestown Neck, about thirty-five yards wide at its narrowest. The ships fire on it, and it is the only road out. | neutral |  | P | 8.2 |
| 2 | M | narrator |  | Peter Brown wrote that he "Jump'd over the wall and ran half a Mile," while "balls flew like hail stones." | neutral |  | V | 7.0 |

#### 7 The close (cutscene `c-end`)

**`d-end`**. Plays in `c-end` after `tr-edge`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | In December 1775 his officers petitioned for a reward for Salem Poor. They wrote that he "behaved like an experienced officer, as well as an excellent soldier." | neutral |  | V | 10.2 |
| 2 | M | narrator |  | The General Court never acted on the petition. | neutral |  | P | 3.4 |
| 3 | M | narrator |  | Prescott wrote that the fort held about one hour and twenty minutes after the attack began. | neutral |  | P | 6.1 |
| 4 | M | narrator |  | The British held the field. They had lost more than a thousand killed and wounded. The Americans lost about 450 killed, wounded or taken. | neutral |  | P | 8.8 |
| 5 | M | narrator |  | Charlestown was in ashes. On 18 June Abigail Adams wrote that Dr. Warren "fell gloriously fighting for his Country." | neutral |  | V | 7.6 |

---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one counter or flag supplies.

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 30 | Primary objectives done, out of 6 | `primaryDone / primaryTotal`. `o-stand` is failed by N2 `fall` and `left`, so those runs top out at 5 of 6 |
| `optional` | 25 | `o-place`, `o-wounded`, `o-rounds`, `o-brown`, `o-neighbour`, out of 5 | `optionalDone / optionalTotal`. Items closed by a choice still count in the total |
| `choices` | 25 | Mean of the three nodes' `gradeWeight`, hesitations included | `choiceWeights[]` |
| `casualties` | 20 | Neighbours lost in play | `maxLosses` 2. `losses` counts deaths in play of the two actors flagged `countsAsLoss: true`: `neighbour-1` and `neighbour-poor`. Prescott, Brown, Salem (all essential), the scripted casualties and the defender groups never count (S-16, S-17) |
| `time` | 0 | Not used | The assaults are timed by the script, so speed would reward nothing the sources value |
| `accuracy` | 0 | Not used | No kill score: the grade measures holding fire and keeping powder, not hits (BR Game use notes; M16 uses the same rule) |
| `stealth` | 0 | Not used | No detection mechanic |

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

**How hold-fire discipline, powder kept and a wounded man helped reach the grade.** Hold-fire discipline is N1's weight and `fired-early` (the first shot outside the band). Powder kept is `o-rounds`. A wounded man helped is `o-wounded` and `o-neighbour`. Place in the line is `o-place`. The grade has no separate shot-distance metric (section 14 asks for a per-window shot counter).

### 7.2 Worked examples (recomputed with the formulas in `grading.ts`, by script)

`choices` value = (mean weight + 1) / 2; `casualties` value = 1 - losses / 2; `objectives` and `optional` are ratios.

| Run | Primary | Optional | Choice weights (N1 to N3) | Losses | objectives / optional / choices / casualties | Score | Grade |
| --- | ------- | -------- | ------------------------- | ------ | -------------------------------------------- | ----- | ----- |
| Clean historical: all optional, no loss | 6 of 6 | 5 of 5 | +1, +1, +1 | 0 | 30 / 25 / 25 / 20 | 100 | **S** |
| Good: 3 of 5 optional, N3 `go` | 6 of 6 | 3 of 5 | +1, +1, 0 | 0 | 30 / 15 / 20.8 / 20 | 85.8 | **A** |
| Ordinary: 2 optional, one neighbour lost | 6 of 6 | 2 of 5 | +1, 0, 0 | 1 | 30 / 10 / 16.7 / 10 | 66.7 | **B** |
| Fell back at N2, 3 optional | 5 of 6 | 3 of 5 | +1, 0, +1 | 0 | 25 / 15 / 20.8 / 20 | 80.8 | **A** |
| Left before the third (cap C), 1 optional | 5 of 6 | 1 of 5 | +1, -0.75, 0 | 0 | 25 / 5 / 13.5 / 20 | 63.5 raw B | **C** (cap) |
| Struggling: early fire, one loss | 5 of 6 | 1 of 5 | -0.25, 0, 0 | 1 | 25 / 5 / 11.5 / 10 | 51.5 | **C** |
| Froze at every node, no optional, two losses | 5 of 6 | 0 of 5 | 0, -0.25, 0 | 2 | 25 / 0 / 11.5 / 0 | 36.5 | **D** |

### 7.3 Outcome caps (schema `gradeCap`)

| Outcome | Cap | Reason |
| ------- | --- | ------ |
| `o-pass-full` | none | The record's course, or better |
| `o-pass-gone` | C | You left before the assault; the best run is no longer the best |

### 7.4 Counters, flags and engine-owned values

Mission flags: `dug-1`, `dug-2`, `a1-live`, `fire-free-1`, `fired-early`, `a1-done`, `a2-live`, `a2-done`, `n1-helped`, `fence-done`, `a3-live`, `kept-rounds`, `kept-set`, `clash`, `breached`, `fell-back`, `left-before`, `left-line`, `brown-out`, `switched`, `poor-helped`, `threw-musket`, `edge-done`, `charlestown-burning`, `n1-done`, `n2-done`, `n3-done`. **No engine-owned flags (S-27):** the cartridge count is read with `ammoAtMost` (`not ammoAtMost 5` for six or more, `ammoAtMost 3` for the warning, `ammoAtMost 0` for an empty box). Stats: `losses` as above; `shotsFired` and `shotsHit` are recorded but not graded. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `charlestown-burning`, `fired-early`, `a2-live`, `clash`, `n1-done`, `n2-done`, `n3-done`, `threw-musket`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: about 450 Americans killed, wounded or taken of about 1,400 to 2,200 engaged, and the British lost more than a thousand of about 2,200 (BR Casualties, Forces; the usual figures are in the History Notes).

- **Assaults 1 and 2.** The player stands behind the parapet or the breastwork, rested on the wall. The British line fires from `fireAt` 55 m by volley (G) and their aim is poor on a climb (cone x1.6 on a volley, WT 6.1 row 22). A player who holds and stays behind the wall has about a 5 percent chance of one hit and under 1 percent of dying in each assault. Early firing does not change exposure; leaving the wall to search the boxes (N1 `boxes`) doubles it for about 10 s.
- **Assault 3.** The redoubt is stormed with the bayonet and no volleys (`fireAt` 5): the danger is the melee at the wall. A player who fights on at the wall has about a 25 percent chance of one hit and 8 percent of dying before the breach (engine tuning; `playerBayonet` and thrust values are in `npc-combat-tuning.ts`).
- **The run (Poor).** British riflemen and men on the redoubt wall fire on the retreating Americans (Prescott: "as hot a fire as it was possible for them to make"). About 20 percent for one hit and 4 percent for death on Standard across the run, 1.4 times as high while carrying (the player is slower and the neighbour is a target). The ships' one scripted near miss does no damage.
- **Story:** `fc-killed` becomes a knock-down and recovery.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `ride`, `follow`, `flee`, `crowd`, `line-hold`, `line-advance`, `column-march`, `retreat`, `skirmish`, `scripted`, `volley-by-subdivision`, `charge-bayonet`, `open-order-advance`, `ambush-from-cover`); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** to be matched to the art and engine registries (S-25). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed (S-11, S-35): Prescott and Poor have no close-up beyond a pool face's range.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---- | --------------------- | --------------- | ---- | ----- |
| `prescott` | Col. William Prescott | `militia-officer` (new art request; stand-in `civilian-gentleman`), the only man in uniform per NPS lesson (G on the look) | patriot | (-90, 104), 90 | `scripted` (walks the parapet at `c-dawn`; stands at `m-prescott`) | P | `historicalFigure: prescott-william`; **essential**; unarmed in the engine. His captions restate his letter (section 6) |
| `officer-company` | An officer of your company | `militia-officer` (stand-in `civilian-gentleman`) | patriot | (-95, 135), 90 | `line-hold` | P | Composite; **essential**; unarmed. Gives the orders and the powder check (G) |
| `peter-brown` | Peter Brown | `militia-man`, `militia-minuteman` | patriot | (-85, 148), 90 | `idle` at the dig; `line-hold` from `tr-a1-form`; `follow:player` at `tr-breach` and N2 `fall`; `flee:m-west-edge` at `tr-switch` | P | `historicalFigure: brown-peter`; 22, a private and company clerk of Westford (NPS, ABT; BR); **essential**. Armed. His spoken lines in the dig and between assaults are I; the letter's exact words appear only in narrator lines |
| `peter-salem` | Peter Salem | `militia-man`, `militia-minuteman` | patriot | (-75, 115), 90 | `line-hold` | P | `historicalFigure: salem-peter`; Captain Drury's company, in the redoubt (NPS); **essential**; **no speaking part**; `interact` plays `d-salem` (narrator). The Pitcairn tale is never shown |
| `neighbour-1` | A wounded neighbour | `militia-man`, `militia-minuteman` | patriot | (-95, 112), 90 | `line-hold`; wounded by `casualty` at `tr-a2-fire`; `follow:player` on `interact` | P | Composite, invented; **`countsAsLoss: true`**; not essential |
| `neighbour-poor` | A wounded neighbour (Poor's) | `militia-man`, `militia-minuteman` | patriot | (-175, 125), 270 | `idle` (wounded); `follow:player` on N3 `help` | P | Composite, invented, flagged on the segment card; **`countsAsLoss: true`**; not essential; spawns at `tr-switch` |
| `bo-1`, `bo-2`, `bo-3` | A British officer | `redcoat-officer`, `british-officer` | british | at each assault's line | `line-advance`, then `retreat` (1 and 2) or `charge-bayonet` (3) | P | Unnamed, unarmed. His fall shakes the line (ADR 0020 decision 8; `moraleOfficer`). Howe, Pigot, Clinton, Pitcairn and Burgoyne are never shown by name |

Not placed on purpose: Putnam, Stark, Knowlton, Gridley, Durkee, Warren, Howe, Pitcairn. They are named in narrator lines and cards only, to keep the NPC count down and to keep invented speech away from real men. Warren and Pitcairn die on the breach card, not on screen.

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-dig` | Prescott's diggers (about 14 shown of about 1,000) | `militia-man`, `militia-minuteman` | `militia-musket`, `cartridge-box` | 14 | crowd | (-95, 135), 90 | `crowd:z-company`; dropped at `tr-wait` to `line-hold` | yes |
| `g-redoubt` | Defenders in the redoubt (about 150 by Prescott's count, 16 shown) | `militia-man`, `militia-minuteman` | `militia-musket`, `cartridge-box`, `powder-horn` | 16 | line | (-100, 120), 90 | `line-hold` from `tr-a1-form`; `retreat:p-retreat` at `tr-breach`. `npc: { troop: 'militia', fireAt: 30, breakAt: 0.5 }` (30 m is Prescott's 30 yards; `breakAt` raised so the group does not break before the script says, since no source has militia leaving the redoubt in the first two assaults) | yes |
| `g-breastwork` | Defenders at the breastwork (about 200 by Ketchum, 12 shown) | same | same | 12 | line | (-78, 54), 90 | same `npc`; `retreat:p-retreat` at `tr-breach` | yes |
| `g-durkee` | Capt. John Durkee's company at the rail fence (about 10 shown; a mixed company of white, Black and Native men, per NPS and NMAI) | `militia-man`, `militia-minuteman` (pool heads and skin tones, an art request) | same | 10 | line | (-260, 40), 90 | `line-hold`; `npc: { troop: 'militia', fireAt: 30 }`. **No NPC is labelled as any named man**; no Native actor is created, so no `camp` is needed (ADR 0020 decision 10 applies to `side: 'native'` only). The men speak no lines | yes |
| `g-bunker` | Men on Bunker Hill who did not fight (hundreds, MHS essay; 10 shown) | `militia-man`, `civilian-farmer` | none | 10 | crowd | (-380, -40), 270 | `crowd:z-bunker-rise` (unarmed: `npc.troop: 'unarmed'`) | no (`tr-switch`) |
| `g-assault-1` | First assault: grenadiers and line companies (20 shown) | `redcoat-grenadier`, `british-grenadier` | `brown-bess-long`, `bayonet`, `cartridge-box-36` | 20 | line | (20, 110), 270 | `line-advance:m-redoubt-east` from `tr-a1-form` (alertness 2: holds fire); live fire from `tr-a1-open` (alertness 3); `retreat:p-british-fall-back` at `tr-a1-break`. `npc: { troop: 'regular', fireAt: 55, breakAt: 0.35 }` (BR Game numbers 9: the British lost about 35 percent and attacked again; `fireAt` is G) | no (`tr-a1-form`) |
| `g-light-beach` | Light infantry on the beach (8 shown), stopped at Stark's stone wall | `redcoat-light-infantry`, `british-light-infantry` | `brown-bess-short`, `bayonet`, `cartridge-box-36` | 8 | skirmish | (-120, -300), 270 | `line-advance:m-beach-wall` from `tr-a1-form`; `retreat:p-beach-back` at `tr-a1-break` and again at `tr-a2-break`; same `npc` as `g-assault-1`. They fight `g-durkee` out of the player's reach, which is the audio of the left | no (`tr-a1-form`) |
| `g-assault-2` | Second assault: grenadiers of the 4th, 10th and 52nd (20 shown) | `redcoat-grenadier`, `british-grenadier` | same | 20 | line | (40, 125), 270 | same as `g-assault-1`; `retreat:p-british-fall-back` at `tr-a2-break` | no (`tr-a2-form`) |
| `g-assault-3` | Third assault: line companies and Marines, packs off (24 shown) | `redcoat-line-infantry`, `british-line-infantry` (shirtsleeves and waistcoats on some, a look variant) | `brown-bess-long`, `bayonet` | 24 | line | (60, 120), 270 | `charge-bayonet:m-redoubt-east` from `tr-a3-form`; `line-hold` after the breach (they fire on the retreat). `npc: { troop: 'regular', fireAt: 5, breakAt: 0.6 }` (Howe ordered bayonets and no firing, BR; the group does not break before the wall falls) | no (`tr-a3-form`) |

- **Defender look.** Everyday coats and low-heeled shoes, cartridge boxes or pouches slung across the vest, powder horns, a few bayonets, picks and shovels in the early beats; nothing is uniform (BR Period details, `uniforms-and-clothing.md` 1.1 to 1.3). Few blankets (hundreds were lost on the day). Night dirt and earth on every coat by dawn. The one man in uniform is Prescott.
- **Native and Black men.** In `g-durkee` and in the redoubt, the pool heads include Black and Native men in plain militia kit. **No regalia, no paint, no feathers, no clothing claim** (NN 2.1 to 2.5; BR: no source describes any Native soldier's clothing at the battle). Native men are not shown as unsourced extras anywhere else (NN 1.11). Art asks for varied pool heads and skin tones for `g-durkee` and `g-redoubt` (the same mechanism as M12's S-58).
- **British look.** Red wool coats, grenadier caps, the Marines with white facings (documented from secondary sources; lace unsettled, UC 3.7 C). **The 5th Foot (gosling-green facings) and the 1st Battalion of Marines were both on the hill (R-25, UC 3.7 D, BR "British units on 17 June")**: the 5th may supply the line companies of `g-assault-1` and part of `g-assault-3`, the Marines the Marine share of `g-assault-3`; show no unit number or wing in captions, since the sources differ on the 5th's wing and on which Marine battalion came. By the third assault packs are off and some coats are too (NPS lesson, BR). Blood on a few, not many.
- **Head count.** Peak at the third assault: `g-assault-3` 24 + `g-redoubt` 16 + `g-breastwork` 12 + `g-durkee` 10 + named and composite actors about 7 + `bo-3` 1 = about 70 (the beach group has retreated and `g-dig` has become the redoubt line). It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the British line is 60 m or more away until the charge, and the player stands among `g-redoubt` (16). **The scale is about 1 in 50 for the British** (24 of about 2,200 landed) and about 1 in 10 for the defenders; the History Notes say the game shows far fewer men than fought. If E-11 cannot hold 30 fps on Low, the fallback (12 per assault line, 8 defenders per group) applies on every preset.
- **Scripted casualties.** `tr-a1-fire`: `casualty g-assault-1 dead` (count 7), `wounded` (count 4). `tr-a2-fire`: `casualty g-assault-2 dead` (count 8), `wounded` (count 4), `casualty neighbour-1 wounded`. `tr-a3-clash`: `casualty g-redoubt dead` (count 3), `wounded` (count 4); `casualty g-breastwork wounded` (count 3). Scaled **up** from the real tolls so the scene reads: the British lost about 1,054 of about 2,200 in total, the Americans about 450.

### 8.3 Props, horses and sounds

- **Props.** The redoubt (earth walls, firing step, fascines, gabions, barrels, one rear gate, an east-wall breach state bound to flag `breached`); the breastwork; the rail fence (posts, rails, fresh hay, bound to Stark's and Knowlton's work); the beach stone wall; stone walls, rail fences and hedges hidden in uncut hay across the slope (they slow the British line and make it re-dress, BR Terrain); apple trees; Charlestown's wooden houses with a burning state bound to flag `charlestown-burning`; picks, shovels, carts and fascines; the ships' hulls at distance (HMS *Somerset* is in the set #4 pack, S-13); boats at the landing as a faint dot at the east edge; powder smoke, thickening from the second assault and drifting into the town's black smoke. **No body is shown at close range, no wounded man's wound is shown, no mutilation prop (section 9).**
- **Horses.** None. No officer is mounted on screen.
- **Sounds.** Section 1.2 lists the ids. No spoken voice, and **no music through the assaults** (BR Engine and art hints; `music.md`). Ships' guns every few seconds from dawn (`snd-ship-gun` at `m-ships`), the town burning, drums, shouts at the fence.

---

## 9. Depiction and respectful-handling notes

- **Violence and the toggle.** The mission has killing: the volleys, the melee at the wall, the run. The BRIEF's **Blood and Gore toggle** (default on) governs it. On: dark stains and a small spray at close range, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse. **Neither setting** shows a close-up of a wound, a body part or any mutilation. No kill counter is shown, scored or recorded in the grade. The player is never offered violence against a wounded, captive or helpless person (S-34).
- **Warren and Pitcairn** die on a card, not on screen. Sources differ on where Warren fell (the third assault, or while trying to rally a rear guard) and on where Pitcairn was hit, so the card says "in the last fight" and "at the redoubt" (BR Uncertain 9, 23).
- **Salem Poor** is a free man who bought his freedom in 1769 (NPS), played with dignity: he is a soldier doing his duty, not a symbol. He has no invented inner life and no speech beyond plain commands to the neighbour (I). His voice is the petition on the end card, in his officers' words. The Abercrombie story is legend (NPS and ABT) and is not played. His unit is disputed (section 10.2, item 4); the screen says "an Andover company". The segment is a free man's choice (D-07): no enslaved person is ever played.
- **Peter Salem** was freed to enlist. He is a named NPC with no lines. The Pitcairn tale is "often disputed" (NPS) and the narrator says so.
- **Native soldiers at the rail fence (Tier A, D-41, D-43).** A mixed company in plain militia kit, speaking no lines. The card names men the NPS and NMAI name: Samuel Ashbow Jr. and Jonathan Occum (Mohegan, Durkee's company, "stationed at the rail fence"), Joseph Paugenit (Mashpee Wampanoag) and Ebenezer Ephraim (Hassanamisco Nipmuc), whose posts the records do not give; "at least fifteen Native men fought that day." **The card ends in the present tense and names the Mohegan Tribe, the Mashpee Wampanoag Tribe and the Hassanamisco Band of the Nipmuc.** It says "believed" about Ashbow's death and does not use "the first Native American killed" (an NPS phrase without a source in BR). The card rests on the NPS and the NMAI, both citing Quintal's *Patriots of Color* (2004); the Mohegan Tribe's own pages could not be read (R-26), so nothing nation-run supports or adds to it, and **the game never says or implies that a nation reviewed it**. The Credits table marks these rows as institutional sources. No Native man is a playable role, because that would have needed an invented inner life (NN 2.1 rule 7).
- **Stockbridge men.** The Stockbridge-Munsee Community's own timeline says "Mohicans serve in Battle of Bunker Hill" (D-42). The History Notes quote it, attributed to the Community, and say it names no one and gives no place. No Stockbridge man is named, none is placed at a position, and there is no scene. The secondary claims (a museum blog's captain and sixteen men, a journal article's one dead man) have no source behind them and are not used.
- **British regulars** are professionals doing a job and suffering for it. Howe's grenadiers are cut down on a slope in wool coats and packs; the third assault takes off the packs. None is a cartoon. The caption never mocks them.
- **The militia** are farmers and tradesmen with names, towns and ages where the sources give them, tired, thirsty, frightened and steady by turns. They are not a mob and not a legend: the "whites of their eyes" line is a legend, and the caption says "it is said".
- **Charlestown.** The burning is a documented fact (heated shot, NPS). The player never sets the fire, and no civilian is shown at risk or in the town (BRIEF).
- **Invented people.** The player's composite, `officer-company`, `neighbour-1` and `neighbour-poor` are not historical. The History Notes say so.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (word counts from the text below; target 200 or fewer for `whatHappened` plus `dramatized`, M12 test)

**`whatHappened`** (about 100 words)

> On the night of 16 June 1775 about a thousand Massachusetts and Connecticut men fortified Breed's Hill, not Bunker Hill as General Ward had ordered. British ships fired on them from dawn. In the afternoon General Howe landed more than two thousand men and attacked three times. The first two attacks broke at the rail fence and the redoubt. The third took the redoubt after the Americans ran short of powder. The British lost more than a thousand killed and wounded, the Americans about 450 killed, wounded or taken. Charlestown burned. Black and Native men fought on the American side, among them Salem Poor, Peter Salem and at least fifteen Native men.

**`dramatized`** (five short lines, about 100 words)

1. The militiaman, his company, the officer, the wounded neighbours and almost every spoken line are invented. Peter Brown's and Colonel Prescott's words come from their own letters.
2. Salem Poor speaks only plain commands. His officers' petition of December 1775 is real. Accounts differ on his unit: Colonel Frye's regiment and Captain Ames's company (the petition), or an Andover company of Colonel Nixon's regiment (National Park Service).
3. The rail fence card names Native men from National Park Service and National Museum of the American Indian pages. No nation's own account of the day was found. The Stockbridge-Munsee Community's timeline says "Mohicans serve in Battle of Bunker Hill" and names no one.
4. "Don't fire until you see the whites of their eyes" is a legend. No writer of the time records it.
5. The game shows about seventy men, not thousands, moves the landing and the Neck off the map, and fits about two hours into fourteen minutes.

**What the sources cannot settle** (`limits`, shown under its own heading)

1. The British loss: 226 killed and 828 wounded is the usual figure; the American Battlefield Trust narrative gives 282 and 800, and a National Park Service lesson gives 268 killed. The card says "more than a thousand" for that reason.
2. The American loss: 115 or 140 killed, 271 or 305 wounded, 30 or 31 captured, about 450 in all.
3. The height of Breed's Hill: 62 feet (National Park Service), 75 feet (Massachusetts Historical Society); some say the hilltops were scraped in the 1820s and 1830s. The level uses the 1775 plan.
4. The time of each stage: the landing between about 1:00 and 2:00 p.m., the first assault at about 3:00 or 3:30, the gap between assaults from a quarter hour to an hour. The unit layout, Howe's and Pigot's wings and the size of the redoubt are reconstructions.
5. Where Warren died (in the third assault or in the retreat) and where Pitcairn was hit; who shot Pitcairn, if anyone, is disputed.
6. The Stockbridge-Munsee Community's own timeline says "Mohicans serve in Battle of Bunker Hill" (1775). It names no one and gives no place, so the game names no Stockbridge man and shows no scene. The Mashpee Wampanoag Tribe's own post on its Revolutionary War service does not mention the battle. The Mohegan Tribe's own pages could not be read.
7. Petition: a commonly given number is fourteen officers; the source pages BR opened do not say the number, so the card says "his officers".

**`sources`** (schema `SourceRef`: title and URL, all https, none Wikipedia)

| Title | URL |
| ----- | --- |
| National Park Service, The Battle of Bunker Hill | https://www.nps.gov/articles/000/the-battle-of-bunker-hill.htm |
| National Park Service, Breed's v. Bunker Hill | https://www.nps.gov/articles/000/breeds-v-bunker-hill.htm |
| National Park Service, Fields of Deception: The Bunker Hill Battlefield | https://home.nps.gov/articles/bunker-hill-battlefield.htm |
| National Park Service, Native Americans at Bunker Hill | https://www.nps.gov/bost/learn/historyculture/nativeamerican.htm |
| National Park Service, Samuel Ashbow: A Forgotten Casualty of Bunker Hill | https://home.nps.gov/articles/samuel-ashbow-a-forgotten-casualty-of-bunker-hill.htm |
| National Park Service, Salem Poor | https://www.nps.gov/people/salem-poor.htm |
| National Park Service, Peter Salem | https://www.nps.gov/people/peter-salem.htm |
| American Battlefield Trust, Bunker Hill | https://www.battlefields.org/learn/revolutionary-war/battles/bunker-hill |
| American Battlefield Trust, Salem Poor | https://www.battlefields.org/learn/biographies/salem-poor |
| American Battlefield Trust, Peter Brown to Sarah Brown, 25 June 1775 | https://www.battlefields.org/learn/primary-sources/bunker-hill-we-entrenchd-made-fort |
| Massachusetts Historical Society, William Prescott to John Adams, 25 August 1775 | https://www.masshist.org/publications/adams-papers/index.php/view/ADMS-06-03-02-0070 |
| Massachusetts Historical Society, The Decisive Day Is Come | https://www.masshist.org/features/bunker-hill/essay |
| National Museum of the American Indian, From Boston's Streets to Bunker Hill (Hauptman) | https://www.americanindianmagazine.org/story/bostons-streets-to-bunker-hill |
| Stockbridge-Munsee Community, tribal history timeline | https://mohican-nsn.gov/tribal-history-timeline/ |

Also cited in captions through `attested` refs but not listed on the card (the card's list is capped at fourteen, as in M12): Abigail Adams to John Adams, 18 June 1775 (Massachusetts Historical Society, https://www.masshist.org/publications/adams-papers/index.php/view/ADMS-04-01-02-0150). The data file may extend the list if the UI allows.

### 10.2 Honest limits (a "Learn more" panel under the card; the longer note)

| # | What the script does | Why it is a limit | Status |
| - | -------------------- | ----------------- | ------ |
| 1 | The mission is called Breed's Hill | Everyday speech says Bunker Hill. Ward's orders named Bunker Hill; the officers chose the nearer hill (NPS; BR Summary) | Settled; the card says so |
| 2 | Prescott's lines restate his letter | His letter to Adams of 25 August 1775 is the only first-hand command account; it does not say what he said to the men at any moment. The exact wording of the hold-fire order is not recorded | Letter content, P; wording G |
| 3 | The 30-yard hold-fire band | Prescott: 30 yards (attested); Stark's stake at 35 yards (Blumberg, secondary); Knowlton "within fifteen rods" (Ketchum, S); MHS and ABT about 150 feet (BR Game numbers 3) | The game uses 30 m as the defenders' `fireAt` and a 46 m band for the cue |
| 4 | Poor's unit is "an Andover company" | The petition names Col. Frye's regiment and Capt. Ames's company (ABT); the NPS places him in Capt. Thomas Drury's Andover company of Nixon's regiment with Peter Salem. BR could not settle it | Disputed; both claims are in the note (D-44) |
| 5 | Poor helps a neighbour on the run | The NPS says he helped wounded men in the retreat; no source says whom, where or how. The neighbour and every command are invented | The one general fact; the details are I |
| 6 | The rail fence card | The NPS and NMAI (both citing Quintal, 2004) name Mohegan men in Durkee's company at the fence, and name Paugenit and Ephraim without a post. The NMAI article (Hauptman, after Quintal) calls Durkee's "an integrated company of American troops, whites, Africans and Indians" (BR [22]) | Institutional sources; Tier A check; no nation reviewed it |
| 7 | The walk to the fence is the way the player meets the card | The officer's request and the walk are invented (G). Where Durkee's men stood and where the powder was kept are not documented | G |
| 8 | Peter Brown by Prescott's side | Brown names Prescott's, Frye's and "Nickson's" regiments; he was a Westford private and company clerk. Where he stood in the redoubt is not recorded | Brown is placed at the player's elbow, G |
| 9 | Peter Salem in the redoubt | The NPS puts him in Drury's company and "in the redoubt"; the Pitcairn tradition has at least three other claimants and is "often disputed" | Placed; no line, no shot |
| 10 | Casualties by group | See `limits` 1 and 2. The game scales the scripted losses up so the scene reads (section 8.2) | Flagged |
| 11 | The third assault: butts and stones | Prescott: "very few Bayonets"; "retreat through them"; hand-to-hand with butts, stones and bayonets (NPS, BR Timeline). No source records a withdraw order | The wall holds until a timer; the fight is a reconstruction |
| 12 | The ships and the burning town | Documented (NPS); the places of *Lively*, *Glasgow*, *Somerset* and the Copp's Hill battery are not in BR | Ambient; no damage to the player except one scripted near miss |
| 13 | The Neck and the landing are not ground | Neither fits the 1.0 km2 crop with the redoubt (BR Terrain) | Captions |
| 14 | Bunker Hill's rise is folded to about 330 m from the redoubt | Real distance about 0.5 km (G) | Flagged on the card |
| 15 | Weather and light | Warm, about 80 F, clear, southwest wind (Ludlum via Blue Hill); the old "hottest day" is later. Sun angles, the moon and the tide are my estimates (BR) | G; no heat mechanic |
| 16 | Stark's, Knowlton's and Durkee's men all at the fence | NPS lesson, Blumberg and NMAI agree in kind; the order of arrival is not in BR | Reconstruction |
| 17 | Intro and cards | The 9 p.m. march, the argument on Bunker Hill and the midnight digging are NPS and Prescott; the lantern sergeants and "the only man in uniform" are Brown and the NPS lesson (a school lesson of mixed reliability, BR [4]) | Attested, with that caveat |
| 18 | Warren on a card | The Ketchum quotation ("I have no command here") is search-level (S) and not used as speech | Narrator only |

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. The shared Boston and Charlestown kit goes in the **set #4 pack**. All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a4-breeds-hill`

| Asset | For | Low (MB) | High (MB) | Note |
| ----- | --- | -------- | --------- | ---- |
| Redoubt: earth walls, firing step, fascines, gabions, barrels, rear gate; an intact and a breached east wall | All | 0.18 | 0.40 | Could join set #4 if a later mission reuses it (none does) |
| Breastwork and spoil heaps; picks, shovels, carts | Dig, all | 0.08 | 0.16 | |
| Rail fence with hay, Stark's stone wall, hidden walls and hedges for the slope | A1 to A3, fence | 0.12 | 0.25 | Rail fences are in the common pack for Act IV; only the hay variant is new |
| Burning Charlestown: fire and black smoke on kit houses; distant ship hulls; faint boats | Ambient | 0.15 | 0.30 | *Somerset*'s hull is in set #4 (S-13) |
| Militia officer outfit (`militia-officer`), a shirtsleeves British variant, mixed pool heads and skin tones for the Black and Native men | All | 0.20 | 0.40 | Pool heads are a shared art ask (ART-06) |
| Animations: dig, kneel and rest on a wall, butt stroke (player and NPC pair), assisted walk, melee at the wall, open-order run, fall | All | 0.28 | 0.45 | The assisted-walk pair is the same ask as M11 and M12 (S-20, S-33) |
| Audio (no voice): ship guns and impacts, drums, volleys, melee at the wall, a town burning, shouts at the fence, a cart and a spade | All | 0.45 | 0.90 | Web Audio, Opus or Ogg; no `.wav` ships; CC0 credits row needed |
| Mission data chunk (82 caption parts, about 55 triggers, three nodes) | All | 0.06 | 0.06 | About 55 KB minified (G) |
| **Total (sum of the rows above)** | | **1.52** | **2.92** | Inside the 2 and 5 averages |

### 11.2 Set #4 pack share (the S6d crop; not counted above)

| Asset | Low (MB) | High (MB) | Note |
| ----- | -------- | --------- | ---- |
| S6d heightmap and splat (1.0 km2) | 0.30 | 0.75 | The 1775 landform, not the modern one: hilltops and landfill need the 1775 plan (BR Terrain; MG 6.1) |
| Wooden Charlestown houses (south slope) | 0.30 | 0.75 | Kit buildings with variants |
| Hay grass cards, orchard, wet meadow | 0.12 | 0.30 | |
| **M13's share** | **about 0.72** | **about 1.80** | Together with M1, M7 to M10's shares inside the 7 and 20 MB set averages (G) |

### 11.3 Common pack (not counted here)

Militia male-civilian base and the `militia-minuteman` outfit with its gear layer; the regimental coat mesh and facing masks; Brown Bess long and short; pool faces for everyone (no unique head is needed); stone walls, rail fences, trees and grass cards; smoke and muzzle VFX; the M11 hit and fall clips; Percy's field guns (not used in M13); `redcoat-grenadier`, `redcoat-line-infantry` and `redcoat-officer`.

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

| Order | Cut | Saves | Side effects |
| ----- | --- | ----- | ------------ |
| 1 | Shorten the lull and the morning: `t-lively` 12 to 6 s, `t-wait` 45 to 25 s | about 25 s | `d-wait` has to be read faster |
| 2 | Move the rail fence 60 m closer along the breastwork (the walk is two trips of about 33 s) | about 30 s | The fence is nearer than the 200 yards of the sources, so History Notes flags it |
| 3 | Drop `d-salem` and the optional Peter Salem interaction | about 10 s | No NPC line lost; Salem is dressing only |
| 4 | Cut assault 2's walk-up: spawn `g-assault-2` 30 m closer | about 20 s | The second assault is shorter than the first |
| 5 | Intro to 48 s: drop shot 2's argument (and `d-intro` line 2 moves to shot 1) | about 12 s | The argument over the hill is told by one caption only |
| 6 | Shorten the Poor run: `z-west-edge` moves to x = -400, about 55 m closer | about 20 s | The end card still names the Neck |

Cuts 1 to 3 leave every node and every outcome. N1 and N2 stay in every version, and the rail fence card is never cut (the Tier A beat is the point of the walk).

### 12.2 `setEnvironment` hours (weather clear throughout)

| When | Hour | Transition | Note |
| ---- | ---- | ---------- | ---- |
| Mission start (`c-intro`) | 21.0 | n/a | Lantern march, no moon yet |
| `tr-start` | 0.5 | 2 s | Moon about 15 degrees up (G) |
| Dawn card | 4.5 | 20 s | Sunrise 04:21; civil twilight 03:47 |
| `tr-wait` | 13.5 | 30 s | A bright, warm, humid midday |
| `tr-a1-form` | 15.0 | 20 s | Sun about 49 degrees up in the south-west, behind the defenders |
| `tr-a2-form` | 15.4 | 15 s | Powder smoke thicker |
| `tr-a2-break` | 15.9 | 20 s | |
| `tr-a3-form` | 16.5 | 20 s | Sun about 37 to 30 degrees; smoke from the town |
| `tr-switch` | 16.9 | 20 s | Late afternoon |
| `tr-edge` (`c-end`) | 17.3 | 20 s | "Firing slackened" after 5:30 (Ketchum); sunset 19:38 |

### 12.3 Cutscenes

| Id | Length | Content |
| -- | ------ | ------- |
| `c-intro` | 60 s | Section 3.1 |
| `c-dawn` | 30 s | The redoubt at first light from the rear; HMS *Lively* far off on the water; a ball falls short; men drop their tools; Prescott on the parapet. `d-dawn` (3 lines, 17.9 s). A `showCard` of 4 s comes first ("Breed's Hill, 17 June 1775, dawn") |
| `c-fence` | 39 s | A slow shot of the rail fence from the walk's end: a mixed company in plain militia kit stands in a line, hay stuffed in the rails; no man speaks; at the end the camera drifts to the beach wall. `d-fence-card` (5 lines, 36.8 s). Tier A |
| `c-parapet` | 10 s | The player at the parapet, the British coming over the wall, a white-out. `d-a3-parapet` (1 line, 7.4 s). What-if |
| `c-end` | 40 s | The slope at dusk, the smoke over the town, the hill in the distance; fade to the end summary. `d-end` (5 lines, 36 s) |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. The player's own shot is the `playerFired` condition (S-15). Scripted deaths and wounds are `casualty` actions and never count toward `losses`. **Alertness (ADR 0020 decision 7):** the mission starts at 0, goes to 1 at dawn (the ships' fire is scripted and live NPCs do not fire), to 2 when an assault steps off (an advance at alertness 2 holds its fire), and to 3 when the line enters the open-fire zone (live fire from then on). It drops to 2 after each break and to 1 in the long lull before the third. After the breach it stays at 3 (the British fire on the retreat). Every node's options and hesitate result also end with `setFlag nX-done true`; the table shows only the flags other triggers read.

| id | `when` | `do` |
| -- | ------ | ---- |
| `tr-start` | objective `o-dig` active | `showCard` (Breed's Hill, 17 June 1775, about midnight; 4 s); `checkpoint cp-start`; `setAlertness 0`; `setEnvironment hour 0.5, 2 s`; `showMarker m-dig-1`; `showMarker m-dig-2`; `playDialogue d-dig` |
| `tr-dig-1` | `interact` target `m-dig-1` | `setFlag dug-1 true`; `hideMarker m-dig-1` |
| `tr-dig-2` | `interact` target `m-dig-2` | `setFlag dug-2 true`; `hideMarker m-dig-2` |
| `tr-dawn` | objective `o-dig` complete | `checkpoint cp-dig`; `showCard` (dawn, 4 s); `setEnvironment hour 4.5, 20 s`; `cutscene c-dawn`; then `setAlertness 1`; `playSound snd-ship-gun at m-ships`; `playDialogue d-lively`; `startTimer t-lively 12` |
| `tr-wait` | timer `t-lively` elapsed | `setEnvironment hour 13.5, 30 s`; `setFlag charlestown-burning true`; `playSound snd-fire-town at m-charlestown`; `playSound snd-drum-advance at m-landing`; `setBehavior g-dig line-hold`; `showMarker m-salem`; `playDialogue d-wait`; `startTimer t-wait 45` |
| `tr-salem` | `interact` target `peter-salem` | `playDialogue d-salem` |
| `tr-a1-form` | timer `t-wait` elapsed | `checkpoint cp-a1`; `setObjective o-hold1 active`; `setObjective o-place active`; `setObjective o-rounds active`; `spawnGroup g-assault-1`; `spawnGroup g-light-beach`; `setBehavior g-assault-1 line-advance:m-redoubt-east`; `setBehavior g-light-beach line-advance:m-beach-wall`; `setBehavior g-redoubt line-hold`; `setBehavior g-breastwork line-hold`; `setBehavior g-durkee line-hold`; `setAlertness 2`; `setEnvironment hour 15.0, 20 s`; `setFlag a1-live true`; `playSound snd-drum-advance at m-landing`; `playDialogue d-a1-form` |
| `tr-n1` | dialogue `d-a1-form` done | `startChoice n-first` |
| `tr-early-fire` | all of: flag `a1-live`, not flag `fire-free-1`, `playerFired`, not choice `n-first` option `early` | `setFlag fired-early true`; `playDialogue d-a1-early` (the first shot only; `playerFired` stays true, which is why only assault 1 is checked, section 14) |
| `tr-fire-free-1` | `inZone` `z-band-1` who `g-assault-1` | `setFlag fire-free-1 true` |
| `tr-a1-open` | `inZone` `z-open-1` who `g-assault-1` | `setAlertness 3` |
| `tr-a1-fire` | `inZone` `z-band-1` who `g-assault-1` | `playDialogue d-a1-volley`; `playSound snd-volley-bridge-militia at m-redoubt`; `casualty g-assault-1 dead` (count 7); `casualty g-assault-1 wounded` (count 4); `startTimer t-a1-break 12` |
| `tr-a1-break` | timer `t-a1-break` elapsed | `checkpoint cp-a1-done`; `setFlag a1-done true`; `setBehavior g-assault-1 retreat:p-british-fall-back`; `setBehavior g-light-beach retreat:p-beach-back`; `setAlertness 2`; `playDialogue d-a1-after`; `startTimer t-a2 13` |
| `tr-a2-form` | timer `t-a2` elapsed | `despawnGroup g-assault-1`; `spawnGroup g-assault-2`; `setBehavior g-assault-2 line-advance:m-redoubt-east`; `setBehavior g-light-beach line-advance:m-beach-wall`; `setObjective o-hold2 active`; `setFlag a2-live true`; `setAlertness 2`; `setEnvironment hour 15.4, 15 s`; `playSound snd-drum-advance at m-landing`; `playDialogue d-a2-form` |
| `tr-a2-open` | `inZone` `z-open-1` who `g-assault-2` | `setAlertness 3` |
| `tr-a2-fire` | `inZone` `z-band-2` who `g-assault-2` | `playDialogue d-a2-volley`; `playSound snd-volley-bridge-militia at m-redoubt`; `casualty g-assault-2 dead` (count 8); `casualty g-assault-2 wounded` (count 4); `casualty neighbour-1 wounded`; `startTimer t-a2-break 14` |
| `tr-a2-break` | timer `t-a2-break` elapsed | `setFlag a2-done true`; `setBehavior g-assault-2 retreat:p-british-fall-back`; `setBehavior g-light-beach retreat:p-beach-back`; `setAlertness 1`; `setObjective o-wounded active`; `showMarker m-neighbour-1`; `setEnvironment hour 15.9, 20 s`; `playDialogue d-a2-after`; `startTimer t-check 8` |
| `tr-wounded` | `interact` target `neighbour-1` | `setFlag n1-helped true`; `setBehavior neighbour-1 follow:player`; `hideMarker m-neighbour-1`; `playDialogue d-wounded` |
| `tr-check` | timer `t-check` elapsed | `checkpoint cp-check`; `despawnGroup g-assault-2`; `setObjective o-fence active`; `showMarker m-fence`; `playDialogue d-check`; `startTimer t-nag 60` |
| `tr-check-nag` | all of: timer `t-nag` elapsed, not flag `fence-done` | `playDialogue d-check` (once more) |
| `tr-fence` | `inZone` `z-fence` | `cancelTimer t-nag`; `hideMarker m-fence`; `cutscene c-fence`; then `setFlag fence-done true`; `checkpoint cp-fence` |
| `tr-fence-back` | all of: flag `fence-done`, `inZone` `z-company` | `playDialogue d-fence-back`; `startTimer t-a3 6` |
| `tr-a3-form` | timer `t-a3` elapsed | `checkpoint cp-a3`; `spawnGroup g-assault-3`; `setBehavior g-assault-3 charge-bayonet:m-redoubt-east`; `setObjective o-stand active`; `setFlag a3-live true`; `setAlertness 2`; `setEnvironment hour 16.5, 20 s`; `playSound snd-drum-advance at m-landing`; `playDialogue d-a3-form` |
| `tr-kept-rounds` | all of: flag `a3-live`, not `ammoAtMost` 5, not flag `kept-set` | `setFlag kept-rounds true`; `setFlag kept-set true` |
| `tr-n2` | dialogue `d-a3-form` done | `startChoice n-third` |
| `tr-a3-open` | `inZone` `z-open-3` who `g-assault-3` | `setAlertness 3` |
| `tr-a3-clash` | `inZone` `z-wall-east` who `g-assault-3` | `playDialogue d-a3-clash`; `playSound snd-wall-melee at m-redoubt-east`; `setFlag clash true`; `casualty g-redoubt dead` (count 3); `casualty g-redoubt wounded` (count 4); `casualty g-breastwork wounded` (count 3); `startTimer t-breach 30` |
| `tr-low` | all of: flag `a3-live`, `ammoAtMost` 3 | `playDialogue d-low` (once) |
| `tr-empty` | all of: flag `a3-live`, `ammoAtMost` 0 | `playDialogue d-empty` (once; the box is empty, not a fail, S-27) |
| `tr-breach` | timer `t-breach` elapsed | `setFlag breached true`; `showCard` (Breed's Hill, 17 June 1775, late afternoon; text "Dr. Joseph Warren was killed in the last fight. Major John Pitcairn of the Marines was mortally wounded at the redoubt."; 5 s); `playDialogue d-breach`; `setBehavior g-redoubt retreat:p-retreat`; `setBehavior g-breastwork retreat:p-retreat`; `setBehavior g-assault-3 line-hold`; `setBehavior peter-brown follow:player`; `setObjective o-out active`; `startTimer t-gate 45`; `setAlertness 3` |
| `tr-brown-out` | all of: flag `breached`, `inZone` `z-rear-out`, `inZone` `z-rear-out` who `peter-brown`, not flag `left-before` | `setFlag brown-out true` |
| `tr-switch` | all of: flag `breached`, `inZone` `z-rear-out` | `setFlag switched true`; `cancelTimer t-gate`; `switchRole seg-poor`; `spawnGroup g-bunker`; `setBehavior peter-brown flee:m-west-edge`; `setObjective o-neighbour active`; `startTimer t-run 140`; `checkpoint cp-poor`; `setEnvironment hour 16.9, 20 s`; `playDialogue d-poor-start` |
| `tr-n3` | all of: flag `switched`, `inZone` `z-neighbour` | `startChoice n-neighbour` |
| `tr-ship-miss` | `inZone` `z-ship-miss` | `playSound snd-ship-impact at z-ship-miss` (the one scripted near miss: a splash of earth, no damage) |
| `tr-run` | `inZone` `z-bunker-rise` | `playDialogue d-run` |
| `tr-edge` | all of: flag `switched`, `inZone` `z-west-edge` | `cancelTimer t-run`; `setEnvironment hour 17.3, 20 s`; `cutscene c-end`; then `setFlag edge-done true` |
| `tr-end-gone` | all of: flag `edge-done`, flag `left-before` | `endMission o-pass-gone` |
| `tr-end-full` | all of: flag `edge-done`, not flag `left-before` | `endMission o-pass-full` |

Notes.

- `tr-start` uses `objective o-dig active` as the "just began" condition (ADR 0012 S-26). The title card is the engine's (it shows for `c-intro`), and the midnight card is the first action.
- `showCard` holds like a stage card (S-32): the clock stops and the rest of the action list waits, so in `tr-start`, `tr-dawn` and `tr-breach` the card shows first.
- `fc-taken-redoubt`: `t-gate` starts at the breach (45 s) and is cancelled at the switch. A player who has already left the works (N2 `fall` or `left`) switches at once, because they are in `z-rear-out`.
- `o-stand` completes by its own `completeWhen` when `breached` is set and neither `fell-back` nor `left-before`.
- Cartridges are read only through `ammoAtMost` (`o-rounds`, `tr-kept-rounds`, `tr-low`, `tr-empty`); no trigger sets or reads a rounds flag (S-27).
- The `breached` flag also drives the east wall's breach state (level assembly reads it), and `charlestown-burning` drives the town's fire. Neither is a schema action.
- `casualty` actions on a group use `count`; scripted casualties never add to `losses` (S-16).

---

## 14. Engine features needed

Everything below was checked against `src/` and `docs/TASKS.md` on 2026-12-04 by name; "none" means no match in `src/gameplay`, `src/render` or `src/missions`. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script.

| # | Feature | Why M13 needs it | Exists? | Priority | Fallback if late |
| - | ------- | ---------------- | ------- | -------- | ---------------- |
| 1 | **Butt stroke** (player melee with the musket butt, and an NPC pair) | The Americans had "very few Bayonets", and the third assault is fought with butts and stones (Prescott, NPS). `weapons-and-tactics.md` row 37 lists it as an alternate to the bayonet | None. Bayonet thrust values exist in `npc-combat-tuning.ts` (`WOUND.playerBayonet`, `CHARGE`) but the player musket has no butt action | **Needed** | The player's musket has no bayonet, so without it the player cannot fight at the wall at all; no fallback |
| 2 | **Ship and shore artillery as ambient scripted fire** | *Lively* and the other ships fire from dawn; Copp's Hill battery fires; one scripted near miss on the run. No hits on the player except the one scripted near miss, which does no damage | None. Field guns and `playSound` exist; no scripted impact VFX or ballistic cue | **Needed** (VFX and sound at a marker; no ballistic simulation) | Sound only, a screen shake on the near miss |
| 3 | **Redoubt earthworks as level geometry with a firing step, a rear gate and a breach state** | The redoubt is the stage: a walkable parapet, cover, one entrance at the rear (Blumberg), and a wall that opens at the breach | None (no earthwork in `src/render`; the level team builds it) | **Needed** (art and level) | A static wall with a gap that appears by prop swap bound to flag `breached` |
| 4 | **Ammunition running out** | Powder is the mission's limit: 15 rounds, no resupply, a dry box at the third assault and a warning at three rounds | **Exists** for the count (`RoleDef.rounds`, `ammoAtMost`, ADR 0012 S-27). **Confirm** the HUD shows the low and empty states and that a dry musket still lets the butt stroke work | Needed (HUD state; confirm) | Count in the debug panel only |
| 5 | **Burning Charlestown** | Heated shot set the town alight; smoke and flames sit on the American right all afternoon (NPS) | None | **Needed** (VFX bound to flag `charlestown-burning`) | Black smoke columns only |
| 6 | **Retreat over Charlestown Neck** | The Neck is about 1.2 km away and does not fit the crop. The run goes to the west edge and ends on a card | Not ground; no engine work | Not needed | The run to the west edge and the end card (already the design) |
| 7 | **Night render and a rising moon** for `c-intro` and the dig | The first half of the mission is a night dig by lantern, a moon about 15 degrees up at midnight (G) | Partial: `setEnvironment hour` and `weather` exist; moon and lanterns under check | **Needed** (a night preset with lantern light) | A flat night sky and a dim light, no moon |
| 8 | **A dig interaction** | `o-dig` asks for two interact points; the earth should rise as men dig | None (plain `interact` exists) | Nice | The interact is a short pause with a spade animation |
| 9 | **Thrown stones at the wall** | Prescott's letter and the NPS lesson have stones used at the end. A scripted beat, not a system | None | Nice | Narrator line only (`d-a3-clash` line 2) |
| 10 | **Assisted walk and the body carry** (E-08, S-20, S-33) | `o-wounded` and N3 `help` use `follow:player` with a carry pair; carrying slows the player to 0.6 of run speed | Asked in M11 and M12; the pair is an art ask | **Needed** | The neighbour walks beside the player |
| 11 | **A drop-weapon action** | N3 `throw` ("throw down your musket to run faster") | None | Nice | The option is a flag and a caption, with a grade penalty |
| 12 | **A per-window shot counter** (for example `playerFiredSince` or a reset on `setFlag`) | Hold-fire discipline in assaults 2 and 3: `playerFired` is true once and stays true, so only assault 1's first shot is checked | None | Nice | `o-rounds` and N1 carry the grade |
| 13 | **A hold-fire cue on the HUD** (a 46 m band marker) | BR Game numbers 3: "hold-fire cue at 46 m". The band is what the player is graded on | None | Nice | The officer's caption says it |
| 14 | **A per-phase `fireAt`** (an action that sets an NPC group's `npc` tuning) | Assault 2's defenders hold to 25 m and assault 1's to 32 m (BR Game numbers 3 and 4). The script uses 30 m for both because `npc.fireAt` is static | None | Nice | One `fireAt` of 30 m |
| 15 | **Line obstacles: halt and re-dress at fences** | The hay pasture hides walls and fences that slow the line and make it stop (NPS, BR Terrain) | Not seen in `npc` code | Nice | The line walks straight at E-11's quick pace |
| 16 | **Charge shock check** | `charge-bayonet` shakes militia within 50 m (`CHARGE.shockRange`, `standsCharge: false` for `militia`). `g-redoubt` must not break before `t-breach` | In place; **needs a playtest** | **Needed** (check) | Give `g-redoubt` `npc.troop: 'continental'` (stands the charge) as a stand-in |
| 17 | **Distant ship hulls and faint boats** | The ships and the landing are seen only as dots | *Somerset*'s hull is in set #4 (S-13); others are not | Nice (one more hull variant) | Smoke and sound only |
| 18 | **Mixed pool heads and skin tones, and a `militia-officer` outfit** | `g-durkee` and `g-redoubt` include Black and Native men in plain kit; Prescott and the company officer need an officer look | ART-06 and ART-07 (asked in M12, S-58) | **Needed** (art ask) | `civilian-gentleman` for the officers; the pool as is |
| 19 | **Sounds** | `snd-ship-gun`, `snd-ship-impact`, `snd-drum-advance`, `snd-wall-melee`, `snd-fire-town` | Five new ids (section 1.2) | Needed (audio) | Reuse `snd-volley-regulars` for the guns |
| 20 | **`intro.seconds` above 60** | The outline asked for a 90 s opening | The validator rejects it (15 to 60) | Not needed (the script uses 60 s plus `c-dawn`) | n/a |
| 21 | **Per-member look in a group** | The mixed company needs Black and Native men in a group of one character id | None (the same problem as M12's S-58) | Needed as an art-pool request, not as data | Pool seeded per group |

---

## 15. Sources used for this script

No page was re-opened for this script (BR is a first complete pass from 2026-12-03 with every claim tagged V or S). Everything cited here is from BR and the other research docs; BR's source list numbers are in brackets.

| # | Source | What it gave | BR ref |
| - | ------ | ------------ | ------ |
| 1 | NPS, The Battle of Bunker Hill | Timeline, ships, the landing, the three assaults, Charlestown burned | [3] |
| 2 | NPS lesson, Now We Are at War | The march, the argument, Prescott's uniform, the packs off, the 35 percent loss; a school lesson of mixed reliability | [4] |
| 3 | NPS, Breed's v. Bunker Hill; Fields of Deception | The hill's name and height; the ground and fences | [5], [6] |
| 4 | NPS, Native Americans at Bunker Hill; the Ashbow and Occum pages | The Native soldiers, "at least fifteen", Ashbow's death, Rebecca Tanner | [7], [8], [9], [10] |
| 5 | NPS, Salem Poor; Peter Salem; Peter Brown | The petition, his freedom, the unit conflict, the Salem tradition, Brown's letter | [11], [12], [13] |
| 6 | ABT, Bunker Hill; Salem Poor; Peter Brown's letter | Casualties, the petition, the "whites of their eyes" attribution, Brown's words | [1], [14], [18] |
| 7 | MHS, Prescott to Adams; the essay; the Bunker Hill page | Prescott's attested wording, the limits on strength | [16], [21], [15] |
| 8 | NMAI (Hauptman) | The Native men's names, the Durkee company | [22] |
| 9 | Stockbridge-Munsee Community, timeline | "Mohicans serve in Battle of Bunker Hill" (D-42) | [23] |
| 10 | Blue Hill Observatory (Ludlum) | The day's weather | [27] |
| 11 | Ketchum (American Heritage); Blumberg (Military Heritage) | Stark's stake, Knowlton's fifteen rods, the fence and beach, Howe's staff | [19], [20] |
| 12 | Abigail Adams to John Adams, 18 June 1775 | "fell gloriously fighting for his Country" | [28] |
| 13 | `weapons-and-tactics.md` rows 30 to 40; `uniforms-and-clothing.md` 1 and 3; `native-nations.md` 1.9, 1.11 and Part 2; `maps-and-geography.md` 6.1 | Hold-fire distances, troop classes, militia kit, depiction rules, the S6d crop | cross-refs |
| 14 | ADR 0003, 0011, 0012, 0019, 0020, 0021, 0023; `schema.ts`, `validate.ts`, `captions.ts`, `grading.ts`, `registries.ts`, `npc-combat-tuning.ts` | The schema, the engine rules and the rulings | n/a |

Wikipedia surfaced in some of BR's searches and is not used.

**Items still to verify before data lock (G or S):** the Prescott wording against the MHS edition (V items only); the Brown quotations against the ABT page of the letter; the wording of the rail fence card against `native-nations.md` (Tier A) and the three Quintal-citing pages; every offset in sections 1.1 and 1.2; the 1775 hill heights; the fourteen-officer petition figure; the pack sizes in 11; the Poor segment's `rounds: 2`; the engine's charge-shock behaviour (item 16 above).

---

## 16. Data notes and open questions (for MD-13b, `src/missions/data/m13-breeds-hill.ts`)

Each item below is a place where the script and the schema differ, or a decision that is the architect's.

1. **`intro.seconds` is 60.** The outline's 90 s is a validator error (change 1). The file's `c-intro` shots sum to 60 s and `c-dawn` is a second cutscene.
2. **`terrain` id.** `set-04-boston-m6` assumes S6d is the sixth crop (S-50). If the pack builder numbers it differently, rename.
3. **A cutscene's dialogue is not something the script can wait on** (S-54, M12 note 2): the triggers that fire on `d-dawn` or `d-fence-card` done are folded into the list after `cutscene` (as in `tr-dawn` and `tr-fence`). `d-end` is read by `c-end`; `tr-edge`'s `then` sets `edge-done`.
4. **A cutscene's cues.** `c-dawn` gets the first ship's gun (`snd-ship-gun`) as a `cues` entry at about 2 s (non-positional, S-52). `c-parapet` gets `snd-wall-melee` at 1 s.
5. **`o-brown` and the follow behaviour.** `follow:player` on Brown is a data behaviour; he is essential, so he can only be wounded. After the switch he gets `flee:m-west-edge`, which is a stand-in for his own account.
6. **N3 `throw` has no weapon-removal action** (section 14, item 11): it sets `threw-musket` and prints the caption. The flag scores through the choice weight only.
7. **Group `fireAt` and `breakAt` are static.** The script's single `fireAt: 30` for defenders replaces the two bands (BR numbers 3 and 4); the 46 m band is the HUD cue and the grade's `fired-early` check (item 14 of section 14).
8. **`playerFired` is sticky.** Only the first shot is checked (`tr-early-fire`); discipline in assaults 2 and 3 is carried by `o-rounds` and the choice weights.
9. **The mixed company** is a pool-head request, not data (S-58, section 14 item 21). Level QA checks that `g-durkee` shows Black men and Native men in the militia kit; if the seed does not give them, E-11 takes a per-group pool hint from the art manifest, not from mission data. No Native actor is created, so no `camp`.
10. **`kept-set`** is set once so `tr-kept-rounds` records the count at the start of assault 3, not later.
11. **Registry ids.** New characters: `militia-officer`; new outfit use: `militia-minuteman` for Poor; new sounds: section 1.2. Existing: `redcoat-grenadier`, `redcoat-line-infantry`, `redcoat-light-infantry`, `redcoat-officer`, `civilian-farmer`, `civilian-gentleman`, `militia-man`.
12. **Attested wording.** Eight lines carry `attested`: Prescott (`d-intro` line 3, `d-a1-volley` line 1, `d-a3-form` line 2, `d-a3-clash` line 1: all MHS Adams Papers edition, with the "very few Bayonets" fragment via the Emerging Revolutionary War transcription); Brown (`d-dawn` line 2, `d-run` line 2: ABT); the petition (`d-end` line 1: NPS and ABT); Abigail Adams (`d-end` line 5: MHS). The data keeps the quotations in their own spelling.

**Questions.** None for the user. For the architect: (a) confirm the 60 s plus 30 s opening, which is an outline change; (b) confirm that `fc-taken-redoubt` and the what-if "The Parapet" may stay as two separate endings (the sheet lists captured as a fail and the Parapet as a what-if); (c) decide whether the butt stroke (section 14, item 1) is an E-10 or an E-11 task, since the mission is not buildable without it; (d) confirm that the History Notes `limits` can carry the Stockbridge-Munsee quotation (D-42), because the card's word cap applies to `whatHappened` and `dramatized` only.

---

## 17. Data file notes (MD-13b, `src/missions/data/m13-breeds-hill.ts`, 2026-12-09)

The typed file is written, validated (no errors, no warnings against `A4_REGISTRIES` in `registries-a4.ts`) and covered by `tests/unit/mission-data-m13.test.ts`. It is listed in `unreleased.ts` and NOT exported from `data/index.ts` (ADR 0014: an export would unlock M13 after M12). Where the file differs from the script above:

1. **`o-place` completes at the breach**, not when `a3-live` is set: the script's condition is true the moment the third assault forms, before N2 can set `left-line`. It now reads `breached` and not `left-line`, and fails on `left-line`.
2. **`tr-switch` waits for Brown.** It needs the player in `z-rear-out` and either Brown in `z-rear-out` or flag `left-before`, so `o-brown` can be earned. A split trigger `tr-breach-brown` gives Brown `follow:player` unless the player left before the assault. `t-gate` (45 s) still fails the mission if the player lingers.
3. **Pairs, not bare `follow`.** `tr-wounded` and N3 `help` use `pair assist` (ADR 0020 decision 11), with `unpair` triggers `tr-wounded-home` and `tr-poor-home`. `neighbour-poor` starts hidden (`initial: false`) and `tr-switch` calls `spawnActor`.
4. **British officers `bo-1` to `bo-3`** start hidden and are spawned and despawned with their assaults. `g-light-beach` is despawned at `tr-check`. `g-dig` gets `retreat:p-retreat` at the breach so the diggers do not stand frozen.
5. **`tr-edge`** also waits for a helped neighbour to arrive (or die), so `o-neighbour` can complete before the end card. `tr-low`, `tr-empty`, `tr-ship-miss` and `tr-run` are guarded by `switched` where they would otherwise fire during Poor's run.
6. **History Notes card trimmed to 200 words** (the script's draft counted 267 by script). The Stockbridge-Munsee quotation and the two unit claims for Salem Poor (Frye and Ames; the NPS Andover company in Nixon's regiment) now live in `limits` only. Limits are 11, sources 15 (the fourteen of section 10.1 plus the Abigail Adams letter).
7. **Quotations re-checked on the source pages** (WebFetch, 2026-12-09): Prescott (MHS) "we began the Intrenchmant about 12, o Clock", "advanced within 30 yards when we gave them such a hot fire", "We having very few Bayonets", "Our Amunition being nearly exausted could keep up only a scattering Fire", "about one hour and twenty Minutes"; Brown (ABT) all three phrases; Abigail Adams (MHS) "fell gloriously fighting for his Country". The petition wording and its December 1775 date are on the ABT Salem Poor page; the NPS page has only "behaved like an experienced officer", so the caption attests the ABT page. `d-end` line 3 (the 80 minutes) now carries the Prescott `attested` ref too (9 attested lines, not 8).
8. **Intro staging.** Cambridge Common is not on the crop, so the intro's march is staged at the west edge of the map; the camera positions are blockout values.
9. **R-25 (Lead's rulings).** No caption, card or History Note names a regiment number or wing for the 5th Foot or the Marines; "of the Marines" appears once, on the breach card, as Pitcairn's corps. Pitcairn and Mitchell are not actors and do not speak. The third-assault facing mask (uniforms-and-clothing 3.7 D) is a design note for the art team only and is not in the data; `g-assault-3`'s unit string says "line companies and Marines" and is not player-visible. The grenadier line `d-a2-volley` still names the 4th, 10th and 52nd Foot as the script has it.


**Update 2026-12-11 (MD-13).** `o-brown` is now activated in `tr-breach-brown`; it was never active, so "Bring Peter Brown out" could not be earned.


**Update 2026-12-11 (MD-16).** `t-a2` 10 to 13 s, so `d-a2-form` follows `d-a1-after`.
