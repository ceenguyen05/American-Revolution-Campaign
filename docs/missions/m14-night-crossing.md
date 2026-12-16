# M14. The Night Crossing (`a4-night-crossing`): mission script

> **Status:** FIRST COMPLETE PASS (MD-14a, 2026-12-04, historian-mission-designer B). Follow-ups applied (MD-14b, 2026-12-04): `targetMinutes` 12 to 14, Q1 to Q13 resolved, the Oriskany sentence narrowed. A build-ready script in prose and tables that map one to one onto `MissionDef` (schema v3 with the ADR 0012, 0015, 0018, 0020 and 0023 additions). The typed file is `src/missions/data/m14-night-crossing.ts` (MD-14c, 2026-12-09; deviations in section 17). Section 15 lists the engine features the script needs that do not exist yet, and section 16 the open questions for the architect.
> **Approved by:** ADR 0011 (M14 on the approved list), ADR 0019 (M14 corridor ruling), ADR 0012 S-59 and S-60 (boat pace, weather by phase, no British warship). Choices here never change M15. D-18 style rule: the boatman is a standalone composite; nothing carries over from M13.
> **Primary source:** `docs/research/battles/brooklyn-ferry.md` (cited as **BF**, by section or table). Other cites: **NW** = `naval-war.md`; **MG** = `maps-and-geography.md`; **PP** = `people.md`; **NN** = `native-nations.md`; **UC** = `uniforms-and-clothing.md`; **OUT** = `campaign-outline.md`. Pages I re-opened on 2026-12-04 are the **W** list in section 14.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning                                                                                                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **V** | Exact wording (or an exact fragment) from a source I opened or that BF carries as V. The row names the source. "V (via Johnston)" means Johnston (1878) prints the document |
| **S** | Standard published wording, reported later or with variants, not checked in the original                                                                                      |
| **P** | Paraphrase of something a source says happened or was said, in modern English                                                                                                 |
| **I** | Invented by me to carry documented events. The History Notes say so                                                                                                           |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock                                                                               |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Whispered or shouted lines carry `delivery: 'whisper' | 'shout'` (ADR 0012 S-2). **Choice tags** (the sheet's letters): **H** = historical (`historical: true`, what the record shows), **N** = neutral, **B** = bad (tone `dark`, play goes on, or a what-if), **G** = a design option with no source (every node here is a design frame, so G is stated in the "Source" line of each node, and H marks only the option the record supports). The schema's `heroic` tone marks the option that scores best.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Brooklyn is at the **east** end of the strip, Manhattan at the **west** end, so the boat runs east to west. Every number is **G** (blockout) until the crop and the period plans are in; the script depends on relationships, not on exact positions.

---

## Summary

- **Premise.** 29 to 30 August 1776. Two days after the defeat on Long Island, about 9,000 men are penned on Brooklyn Heights with the East River behind them. Washington has decided to cross to New York that night. The cover story is a general order to parade with arms and knapsacks at seven and wait for orders. You are a Marblehead boatman of Colonel Glover's 14th Continental, one of several crews (composite, male). The weather runs by phase, as BF has it: a northeast gale, pouring rain and an adverse tide from about nine; a calm "as smooth as glass" from about eleven; a dense fog only "shortly before dawn", after more than half the army was over. The covering force kept its fires burning until after sunrise. "Before seven o'clock the entire force had crossed", and Washington "saw the last over himself" (Chambers).
- **Shape.** One map (the S8 ferry strip), three beats, one stage, **two same-role segments** that carry the time jumps (ADR 0012 S-42). Beat 1 (the gale): the stairs, the order list, the load, the first pull out. Beat 2 (the calm): the one full crossing, about 700 m, the bulk of the mission. Beat 3 (the fog): the last load and the last boat, pulled in silence.
- **Five choice nodes** (3 to 4 options each, plus a hesitate result) and one follow-up node reached only from the lantern option: the list, the load, the gale, the last boat, the fog. Six outcomes: two passes (one capped at C), two fails, two what-ifs.
- **Length.** 14 min 24 s on a first play by the beat table at steady pace only (section 2); about 11 min 50 s with the boat's hard bursts. That is inside the 12 to 14 minutes the architect set in ADR 0019 (the outline sheet's 10 to 13 becomes 12 to 14) and inside ADR 0007's 8 to 15. The arithmetic is in section 2 and the trims in section 12.1 stay as the cut plan; this was open question Q1 (resolved).
- **Not in the mission:** any weapon, any killing, any wounding shown, a British soldier, a British ship, a Native character, any playable or shown person who was enslaved at the time, Washington as a speaking part, "muffled oars".

## Changes from the outline sheet (OUT, M14)

The sheet is the approved plan; these differences are deliberate and were put to the architect in section 16; all thirteen questions are now resolved (ADR 0019, M14 script rulings).

1. **Choice order and numbering.** The sheet's four nodes run: (1) who goes first, (2) into the gale, (3) the fog, (4) the last boat. The last-boat decision cannot come after the fog row, because "make another trip" is asked at the Manhattan landing. Play order is therefore: **N1** who goes first (sheet 1), **N2** the load (new), **N3** into the gale (sheet 2), **N4** the last boat (sheet 4), **N5** the fog (sheet 3). Content and H, N, B labels are the sheet's.
2. **A fifth node, N2 "The load" (G).** The sheet makes a swamped boat a fail and "do not load past three inches" an optional objective, but gives the player no choice that causes either. N2 is that choice: how many go aboard. It is the first trim in section 12.1.
3. **A follow-up node `n-lantern`.** The sheet marks the lantern option "a what-if if it stays lit". The follow-up lets the player put it out (bad, play goes on) or leave it burning (the what-if), so both halves of the sheet's sentence are reachable.
4. **Primary objectives 3 to 4.** `o-gale` ("clear the slips against the gale") is added so Beat 1 has a goal of its own.
5. **Time jumps by `switchRole`, not teleport.** The "return pull is a card" and "a card jumps the rest of the gale" are built with `boat leave`, a date and place card, and a same-role segment that repositions the player at the stairs (ADR 0012 S-42). There is no teleport action.
6. **"Stay ashore" is a capped pass, not a fail.** The sheet marks it N but lists "the last boat is missed" as a fail. A neutral option that fails the mission reads wrongly, so `stay` ends in `o-pass-ashore` (grade capped at C, the last-load objective missed). The sheet's fail is kept as a timer fail: the last load is not made in time (`fc-last-missed`).
7. **The 9 July reading is the first caption of the intro**, not a separate card. It does not quote the Declaration's grievance (Tier B, NN 4.1); the History Note does, with the context (section 10). The statue's fall and the reading were not the player's memory: Glover's regiment joined the army in August (BF Timeline).
8. **No weapon.** The role's loadout is a hand lantern only. The sheet says no weapon is used; the role carries none.
9. **The shovels at dawn.** The sheet gives them as "an off-map card and a distant sound". BF Terrain puts the ferry about 2 km (G) from the lines, so the sound is G. It is kept as one optional cue (`snd-shovels-far`, cut first) and the fact itself is carried by a caption in the History Notes.
10. **Length** is over the sheet's 13 minutes at steady pace (section 2).

---

## 1. Header (maps onto `MissionDef`)

| Field                                    | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`                          | 3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `id`                                     | `a4-night-crossing`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `act`, `order`                           | 4, 14                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `title`                                  | The Night Crossing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Title card (built from `date`, `place`)  | **BROOKLYN FERRY, 29 AUGUST 1776** / _About nine in the evening_. Role line under it: _You are a Marblehead boatman._                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `date`                                   | `{ start: '1776-08-29', end: '1776-08-30', label: 'August 29, 1776, about nine in the evening' }`                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `place`                                  | `{ name: 'Brooklyn ferry', region: 'Long Island, New York' }`. No `lat` or `lon`: MG 6.2 sets the S8 ferry crop by area only, with no coordinates yet                                                                                                                                                                                                                                                                                                                                                                                               |
| `role`                                   | `{ title: 'A Marblehead boatman of Glover\'s regiment (composite)', sex: 'male', side: 'patriot', outfit: 'sailor', loadout: ['hand-lantern'] }`. No `historicalFigure`, no `rounds`, no `mount`. `sailor` and `hand-lantern` are in the slice registries already (UC 5.5; M10)                                                                                                                                                                                                                                                                     |
| Sex                                      | **Male, fixed.** Glover's regiment was a regiment of men. No female pick is offered                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `targetMinutes`                          | `[12, 14]` (ADR 0019 M14 script rulings: the sheet's 10 to 13 becomes 12 to 14; Q1 resolved)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `map` (start stage)                      | `pack: 'set-06-new-york'`, `terrain: 'set-06-new-york-m1'` (G: ADR 0012 S-50 numbers the slice crops; the architect assigns the crop number for S8, open question Q8), `sizeMeters: [1000, 600]` (0.60 km2, MG 6.2 and ADR 0019: a strip about 1.0 km west to east by 0.6 km north to south), `spawn: { position: (362, 0, 14), headingDeg: 270 }`                                                                                                                                                                                                  |
| `stages`                                 | None. One map.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `segments`                               | Two, both with the **same role** as the main role (a same-role `switchRole` repositions the player and shows the card, ADR 0012 S-42): `seg-calm` (spawn (362, 0, 14), heading 270; card: `date: { start: '1776-08-29', label: 'August 29, 1776, about eleven at night' }`, `place: { name: 'Brooklyn ferry', region: 'Long Island, New York' }`) and `seg-fog` (same spawn; card: `date: { start: '1776-08-30', label: 'August 30, 1776, about a quarter past six in the morning' }`, same place). The 06:15 hour is **G** (BF: "before seven", after sunrise) |
| `environment`                            | `{ startHour: 21.0, weather: 'rain', season: 'summer' }`, no `timeScale`. Time moves by `setEnvironment` (section 12.2)                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `intro`                                  | `{ cutscene: 'c-intro', seconds: 38 }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Location set                             | #6 New York, crop S8 ferry (0.6 km2 strip). Shares the set with the Act VI epilogue (M24)                                                                                                                                                                                                                                                                                                                                                                       |
| Sensitivity tier                         | **C** (OUT). **B for the Declaration note** (NN 4.1): section 10.1, limit 3, and section 10.3                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### Weather, light and phases (research basis)

The night has three weather phases and the script follows them exactly. The fog of the old outline belongs to the last hours only (BF Weather; Johnston, correcting Reed's biographer, Stiles and Field).

| Phase                | Clock (local sun time)                   | `setEnvironment`                                                                                  | Sight and sound the engine gives                                                                               | Source                                                                                                                                         |
| -------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. The gale**      | about 21:00 to 23:00                     | `weather: 'rain'`, hour 21.0. (`storm` is 30 m of sight and taller waves; `rain` is the sheet's 40 m, Q6) | Sight 40 m; every audible radius x0.3; wave amplitude 0.12 m                                                   | "About nine o'clock the adverse wind and tide and pouring rain began to make the navigation of the river difficult. A north-easter sprang up" (Johnston, V) |
| **B. The calm**      | about 23:00 to 04:30                     | `weather: 'clear'`, hour 23.0 to 23.5                                                              | Sight 150 m (the design figure is about 100 m; BF game numbers row 6); steady pace heard at 70 m               | "At eleven the north-east wind died away", then "a gentle breeze set in from the south-west"; "as smooth as glass" (Johnston, V and P)         |
| **C. The fog**       | about 04:30 to 07:00 (the last load at about 06:15, G) | `weather: 'fog'`, hour 5.5 then 6.25                                                              | Sight 5 m; audible radii at their listed values                                                                | "Shortly before dawn" a heavy fog; Tallmadge: "I could scarcely discern a man at six yards' distance" (Johnston; Tallmadge, memoir, 1858, V late) |

**Sun and moon (G, my computed values in BF, 40.70 N, 74.00 W, local mean time).** Sunset 18:35 and civil dark about 19:04 on the 29th; moonrise 19:10, 99 percent lit; the Moon is 28 degrees up at 22:00, 40 degrees at midnight and 02:00, 27 degrees at 04:00, and sets about 06:45. Cloud hides it until about 23:00 (no source mentions the Moon that night; do not say it was seen). Civil twilight begins 04:57, sunrise 05:25. At 06:15 the sun is a pale disc in the fog. These agree within five to ten minutes with NW row 25.

**Sound.** Rain multiplies every audible radius by 0.3 (NW row 17 note). The calm hours are the only bright hours, and the hours when a voice carries (a conversation at 40 m, a whisper at 5 m, a hail at 500 m; NW rows 11 to 17). Speed of sound about 342 m/s at about 18 C (EST). The British works were about 2 km from the ferry (G, BF Terrain), so no British sound reaches the player and no British picket hears or sees a boat; the cost of noise and light in this mission is a broken order, not capture. The earlier reason (pickets near enough to hear) is dropped.

**Tide.** Estimated only: high water at the Battery about 21:00, the ebb running until about 03:15, a spring tide (BF Tide, EST, plus or minus an hour). Johnston's "adverse tide" from nine fits. No hard tide mechanic is scripted.

**Season.** Late August, leaf-on (summer set, MG). Air temperature that night is not recorded; about 18 C is assumed for the speed of sound (EST).

### 1.1 Stage, segments and handoff

There is **one map** and no second stage. The time jumps use two segments with the same role as the main role (`seg-calm`, `seg-fog`), exactly as S-42 builds tile handoffs: the segment's card is the date and place card and its `spawn` puts the player back at the stairs. The handoff list for a jump is, in order: `boat leave`, `switchRole` (its segment card is the date and place card, so no separate `showCard`), `setEnvironment`, `checkpoint`, `playDialogue`. Actions in a list run in order and a hold (card, role switch) stops the rest of the list until it ends (S-28, S-32, S-41), so the player is never visible mid-river between the `leave` and the new spawn. E-06 must test this order (Q-N3 in section 16).

| Handoff                                   | Triggered by                                                                         | Card (date label)                                  | Environment after                                    | Spawn                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------- | ---------------------------------------------------- | ----------------------------- |
| Beat 1 to Beat 2 (`seg-calm`)             | Player reaches `z-short-end` in phase A (the first load has cleared the slips)       | August 29, 1776, about eleven at night             | `clear`, hour 23.0, 3 s blend                        | (362, 0, 14), heading 270     |
| Beat 2 to Beat 3 (`seg-fog`)              | N4 `again` (or its hesitate result)                                                  | August 30, 1776, about a quarter past six          | `fog`, hour 6.25, 3 s blend                          | (362, 0, 14), heading 270     |

### 1.2 Map geography for the level team (all G)

The strip is 1,000 m east to west by 600 m north to south. The river is **700 m wide on the corridor** with about 150 m of shore at each end (ADR 0019). The real 1776 width at the Fulton ferry was about 790 m (Johnston's pier arithmetic) or "more than half a mile" (Smyth); the corridor is the real width less the shore stages. The Brooklyn shore is documented in part; the Manhattan landing and every stair and slip are reconstructions.

| Place                                                           | Centre (x, z)                     | Note                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brooklyn stairs and slips (boarding point, route start)         | (345, 5)                          | Foot of Ferry Road. No source gives the wharf, stairs or number of slips (BF Terrain). A short timber landing and beach (G)                                                                                                                             |
| Ferry Road                                                      | (350, 5) running east to (500, 5) | Laid out 1704 as the Road to the Ferry; the principal street of Brooklyn (LPC 1977, V via BF)                                                                                                                                                           |
| Stone ferry-house site (burned 1748)                            | (368, 30)                         | A "three-story rectangular building with stepped gables" in an early print; what replaced it is not stated (LPC, V via BF). A ruin or a replacement (G); the level builder must flag the choice                                                          |
| Corporation House, "about sixty feet square", set far into the road | (400, -10)                    | Two-storey stone tavern; later the King's Head (LPC, V via BF). About 18 m a side                                                                                                                                                                       |
| Rapalje house, with gardens down to the river                   | (385, -45)                        | North-west corner of Front Street and Ferry Road (Ratzer plan 1766 to 1767, via LPC)                                                                                                                                                                    |
| Market and slaughterhouses                                      | (415, 60)                         | "A busy ferry landing, a large public market and adjacent slaughter houses" (LPC, V via BF); empty at night                                                                                                                                            |
| Front Street (the last street above the waterline)              | x = 358 running north to south    | Furman Street was under water at the Fulton end and Water Street did not exist (LPC, V via BF)                                                                                                                                                         |
| The Heights (backdrop)                                          | east edge, rising                 | Columbia Heights, where Fort Stirling stood; the lines and Fort Putnam are about 2 km inland (G) and stay off the map                                                                                                                                   |
| Manhattan landing (route end)                                   | (-345, -60)                       | Hughes's order says "the east harbor of the City"; a 1774 plan of the Peck Slip ferry stairs is a lead (search-only); the landing is a reconstruction (BF Terrain). North of the Brooklyn landing, because Peck Slip lies north-east of the Fulton ferry (G) |
| Manhattan shore (backdrop)                                      | west edge                         | Wharves, shipyards above Catherine Street, dark roofs. No lights (G)                                                                                                                                                                                    |
| Distant riding lights                                           | south edge, off the crop          | The fleet lay at the Narrows about 10 km away (NW 5.2, EST). Two or three faint points at most, only in phase B, or none                                                                                                                                |

**The corridor.** `p-crossing` is the one full crossing: (345, 5), (200, -8), (60, -25), (-100, -42), (-345, -60), about **693 m** by arithmetic (145.6 + 141.0 + 160.9 + 245.7). At the game pace of 1.3 m/s steady (NW row 4, ADR 0012 S-59) that is **533 s, 8 min 53 s**. The ADR 0019 corridor is "about 700 m (800 m at most)"; the fallback is 600 m, 7 min 42 s (ADR 0012 S-60). `PathDef.corridor` is the lateral half-width, default 20 m (ADR 0015); the boat may steer 20 m either side.

### 1.3 Zones, markers and paths (suggested ids)

**Zones.** `z-brooklyn-stairs` circle (338, 5) r 12; `z-boat-1` circle (343, 3) r 6 (the first boarding); `z-gale-n3` circle (330, 4) r 5 (N3 trigger, about 15 m out); `z-clear-slips` circle (322, 3) r 8 (the swamp check, about 23 m out); `z-short-end` circle (300, 0) r 6 (the end of both short routes); `z-cross-1` circle (245, -4) r 14 (100 m out); `z-cross-2` circle (-3, -32) r 14 (350 m out); `z-cross-3` circle (-172, -47) r 14 (520 m out); `z-cross-4` circle (-292, -56) r 14 (640 m out); `z-manhattan-landing` circle (-345, -60) r 15; `z-last-boat` circle (343, 3) r 6 (the last boarding); `z-last-n5` circle (335, 4) r 4 (N5 trigger, about 10 m out); `z-levy` circle (356, 20) r 6; `z-maryland` circle (356, -10) r 6; `z-shore-east` and `z-shore-west` polygons for crowd behaviour (the level team draws them).

**Markers.** `m-aide`, `m-boat-1`, `m-levy`, `m-maryland`, `m-washington` (the stairs head, (352, -4)), `m-washington-away` (480, 100, where he waits until Beat 3), `m-gun-mud` (one abandoned gun in the road mud at (420, 20), a prop), `m-landing-officer`, `m-manhattan-landing`.

**Paths.** `p-gale`: (345, 5), (297, 0), about 48 m (the first load's pull). `p-crossing`: as above, about 693 m. `p-last`: (345, 5), (300, 0), about 45 m (the last boat; the same ground as `p-gale`, separated by the flags `phase-a` and `phase-c`). `p-covering` for `g-covering`: (500, 5), (420, 5), (352, 5) along Ferry Road to the stairs. `p-column-1` for `g-waiting`: (500, 20), (400, 12), (352, 8).

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** `snd-rain-river`, `snd-wind-gale`, `snd-voices-stairs` (low murmur, men filing down the road), `snd-lap-water`, `snd-oars-water` (exists, M10; the engine's stroke sound covers rowing), `snd-lantern-clink` (exists), `snd-shovels-far` (G, optional, cut first). **No music through the crossing** (BF Engine and art hints; `music.md`). No bell: the Brooklyn church bell is in no source (BF).

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play **at steady pace only**, with the intro. Fixed beats are caption lengths from section 6 (`captionDurationMs`, speed 1, rule `max(1.5, 0.6 + 0.06 x characters)`). Choice time uses 10 s each (the cap is 15 s). **On foot** the budget assumes about 1.5 m/s (G, as M12). **Rowing** uses the `troop-boat-m14` profile: slow 0.7, steady 1.3, hard 2.0 m/s, hard for 60 s then 20 s at steady (NW rows 4 to 6; ADR 0012 S-59). Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze (stops the clock, ADR 0012 S-5).

| Beat | Content                                                                                                          | Cat  | s    |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ---- | ---- |
| 0    | Title card 4 s; `c-intro` 38 s (card inside)                                                                      | K, C | 38   |
| 1a   | The stairs: walk 18 m to the stairs, `d-stairs` (24.7 s of captions), optional levy and Maryland man            | P    | 25   |
| N1   | Who goes first                                                                                                   | Q    | 10   |
| 1b   | The list is called (6 to 11 s of captions), the men file in                                                      | P    | 8    |
| N2   | The load                                                                                                         | Q    | 10   |
| 1c   | The load is set (5 to 8 s), `d-cast-off` (7 s)                                                                   | P    | 14   |
| 1d   | Cast off and pull 48 m in the gale at steady (37 s); N3 at 15 m                                                   | P    | 37   |
| N3   | Into the gale                                                                                                    | Q    | 10   |
| ho 1 | Segment card (4 s)                                                                                               | K    | 4    |
| 2a   | The second load: `d-gale-card` (6.4 s), then `d-calm-load` (8.8 s) once it is done (`tr-calm-load`), over the boarding                           | P    | 10   |
| 2b   | **The full crossing**, 693 m at 1.3 m/s                                                                          | P    | 533  |
| 2c   | The landing and the hours that pass: `d-landed` (about 23 s), fog blends in                                      | P    | 25   |
| N4   | The last boat                                                                                                    | Q    | 10   |
| ho 2 | Segment card (4 s)                                                                                               | K    | 4    |
| 3a   | The last load, `d-fog-stairs` (21.5 s)                                                                           | P    | 22   |
| 3b   | The last pull, 45 m, at slow 0.7 m/s (the H choice) is 64 s; N5 at 10 m                                           | P    | 64   |
| N5   | The fog                                                                                                          | Q    | 10   |
| 4    | `c-end` (28.5 s of captions in 30 s)                                                                             | C    | 30   |
|      | **Total**                                                                                                        |      | **864 s = 14 min 24 s** |

By category: play 738 s (12 min 18 s on the mission clock), cutscene 68 s (38 + 30), cards 8 s, choices 50 s. The 8-second K row is the two segment cards (the title card is inside the 38 s intro). Cards hold the clock (S-5, S-32).

**Why it runs long, and what the real play will be.** The crossing alone is 533 s at steady (8 min 53 s). The sheet said so: "a mission of this arithmetic runs at the top of its band". Cutscenes, cards and choices put another 126 s of wall time around it before any other play. Three things move the number:

- **Hard bursts.** The boat can pull hard (2.0 m/s) for 60 s, then holds steady for 20 s. A player who uses every burst covers about 146 m per 80 s, so the crossing is about 380 s and the whole mission **about 711 s, 11 min 51 s**. Most players will land between that and the steady-only figure, so a realistic first play is **12 to 14 minutes**.
- **No gale drag yet.** The engine has no wind, tide or crosscurrent (section 15, G3). When it does, Beat 1 and the start of Beat 2 get slower. Beat 1's pull is only 48 m, so the extra time is small if the drag applies in phase A only.
- **Trims.** Section 12.1 lists them in order. With trims 1 to 3 (N2, a shorter intro, a shorter `c-end`) the steady-only total is about 833 s (13 min 53 s); with the 600 m fallback corridor as well, 762 s (12 min 42 s).

**Mission clock (S-5).** `elapsedSeconds` counts play only: a first competent run is about **738 s** at steady and about 585 s with bursts. The 8-minute floor (ADR 0011 R-B, S-22) is met on any play.

**Compression.** The real night was about eleven hours and, at 40 men a load, over 200 loads (BF Boats, CALC). The player makes **one full crossing and two short loads**; every other load, every return pull and the hours between are captions and cards. A card says so: "The boats ran on through the night."

### 2.2 Beats in one line each

1. **Intro.** The Declaration of 9 July, the defeat of the 27th, the order of the 29th, Glover's and Hutchinson's men at the oars.
2. **The stairs (phase A).** Rain, a crowd on Ferry Road, the aide with the list. **N1** who goes first, **N2** the load.
3. **The first pull.** Cast off into the gale, **N3** into the gale, clear the slips (the swamp check), a card jumps the rest of the gale.
4. **The calm (phase B).** The second load, then the one full crossing: 693 m of smooth water under a clear sky, boats all round, no light.
5. **The landing.** Manhattan landing at the end of the crossing. The hours pass in captions: Scammell's mistake, the fog coming down. **N4** the last boat.
6. **The fog (phase C).** The last load at the Brooklyn stairs with the covering force coming down the road. **N5** the fog: slow and silent, hard, or a lantern. A figure at the head of the stairs. The last boat is pulled into the fog, and `c-end` closes the night.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 38 s, `intro.seconds` = 38)

| Shot | s  | Camera                                                         | Content                                                                                                                                                | Captions (`d-intro`) |
| ---- | -- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| 0    | 4  | Black, then the title card                                     | BROOKLYN FERRY, 29 AUGUST 1776 / About nine in the evening. Role line: _You are a Marblehead boatman._                                                 | none                 |
| 1    | 10 | Low over Bowling Green, an evening in July (a still, no motion) | A gilded statue on its plinth, a crowd with ropes, torchlight. This is the 9 July card, not the player's memory (the regiment was not yet in New York) | i01                  |
| 2    | 12 | High on the Heights at dusk, looking west to the river         | The camp on the slope, tents struck, men in lines; rain coming up the river; the far shore dark                                                         | i02, i03             |
| 3    | 12 | Down at the Brooklyn stairs, wet cobbles                       | Boats along the shore, Glover's men in tarred hats, the crowd on Ferry Road, the aide with a paper                                                      | i04                  |

Control passes at the stairs at the end of shot 3. Objective on screen: _Take your boat at the stairs._ The captions run 34.6 s against the 38 s intro (captions play in order from the cutscene start, S-43). The Declaration line does not quote the document's grievance; section 10.3 explains.

**Why these lines.** The 9 July reading on the brigade parades at six o'clock and the statue's fall that evening are Johnston's and the Onondaga Nation's chronology's (BF Timeline; NN 1.1 and the Onondaga chronology, July 9 entry, opened 2026-12-04). The 9,000 men are the NPS Governors Island page's and Washington's own reply to Mifflin (BF Forces). The order of the 29th is Col. Douglas's order book as Johnston prints it (V). Glover's and Hutchinson's men are Johnston's "between seven and eight o'clock the boats were manned by Glover's and Hutchinson's men" (V).

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 4, `optionalTotal` is 4.

**Primary**

| Id                              | HUD line                                | Map location                       | Complete when                                                                                                       | Fail when                                  |
| ------------------------------- | --------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `o-load` (initially active)     | Load your boat at the stairs            | `z-boat-1`                         | Flags `n1-done` and `n2-done` and player in `z-boat-1`                                                                | none                                       |
| `o-gale`                        | Clear the slips against the gale        | `p-gale` to `z-short-end`          | Player in `z-short-end`, flag `phase-a` true                                                                          | `fc-swamped`                               |
| `o-cross`                       | Take the loaded boat across the river   | `p-crossing` to `z-manhattan-landing` | Player in `z-manhattan-landing`, flag `phase-b` true                                                              | none                                       |
| `o-last`                        | Make the last load before the fog lifts | `z-last-boat`                      | Flag `phase-c` true and player in `z-last-boat` and dialogue `d-fog-stairs` done                                    | `fc-last-missed` (the timer `t-last`)      |

**Optional**

| Id                | HUD line                               | Location                  | Complete when                                                                                                       | Notes                                                                                                                                                                                                   |
| ----------------- | -------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `o-dry`           | Keep the boat dry: thirty aboard at most | `z-boat-1`              | Flag `dry-ok` (set by N2 `thirty` or `twenty`)                                                                      | The sheet's "do not load past the three inches". Missed by N2 `pack` (which also fails the mission, see `fc-swamped`) and by the N2 hesitate result (35 aboard)                                          |
| `o-calm-man`      | Calm a frightened levy                 | `m-levy`                  | Flag `levy-calmed`                                                                                                  | Interact with `m-levy` before boarding. G (the sheet's "quiet a frightened passenger"). The man is a composite (section 8)                                                                               |
| `o-maryland`      | Take the sick man of a Maryland company aboard | `m-maryland`      | Flag `maryland-aboard`                                                                                              | Interact with `m-maryland`, or N1 `sick`. G: the sick were ordered across by day, so a sick man at night is a design addition (BF Mismatch 6). Composite                                                |
| `o-dark`          | Show no light                          | `z-last-boat`             | all of: objective `o-last` complete, not flag `lantern-lit`                                                         | Fails the moment N5 `lantern` is chosen. The orders allowed no light, "not a ray of light visible" (V via Johnston)                                                                                      |

### 3.3 Fail conditions (`failConditions`)

There is no `fc-killed`: nothing in this mission can kill the player. The player cannot be hurt, and the role carries no weapon.

| Id               | `when`                                                              | Outcome         | Message                                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fc-swamped`     | all of: flag `load-heavy`, player in `z-clear-slips`                | `o-fail-swamped` | The boat shipped water at the slips and settled. No source records a boat lost that way, but the boats were "loaded to within three inches of the water" (Johnston) and the gale was rising. |
| `fc-last-missed` | all of: timer `t-last` elapsed, not objective `o-last` complete     | `o-fail-missed` | The last load went without you. Washington "saw the last over himself", and the army was across before seven o'clock.                                                |
| what-if          | N4 `go`; N5 follow-up `keep`                                        | `o-wi-deserted`, `o-wi-lantern` | Section 5                                                                                                                                         |

**Story difficulty.** A fail is a restore from the last checkpoint, as in M10 to M12. **Not a fail, on purpose.** A slow crossing: speed is not graded beyond "before dawn", because the weather set the pace (OUT). A frightened levy, an unlit sick man, a hard pull in the fog, a lantern that is put out again.

### 3.4 Checkpoints (auto)

| Id            | After                                                       | Restores                                  |
| ------------- | ----------------------------------------------------------- | ----------------------------------------- |
| `cp-start`    | Intro                                                       | The stairs, rain, the aide with the list  |
| `cp-boat-1`   | N2 resolved, boarding (`tr-boat-1`)                         | The boat at the slip, loaded              |
| `cp-calm`     | Handoff 1 (`seg-calm`)                                      | The stairs, phase B, before the second load |
| `cp-landing`  | Player in `z-manhattan-landing`, before N4                  | The Manhattan landing, fog blending in    |
| `cp-fog`      | Handoff 2 (`seg-fog`)                                       | The stairs in fog, `t-last` not yet started |

---

## 4. Choice nodes (five, and one follow-up)

Rules for all nodes: bullet-time freeze, 15 s default timer, one **hesitate** result per node that fires on timeout. Each option lists its tone, what happens **inside this mission only**, and a `gradeWeight` in the schema's -1 to +1 scale. A what-if is an unhistorical option that ends the mission as a discovered branch and carries no grade. Card labels are 60 characters or fewer. **Every node here is a design frame with a documented background**: each Source line says what the record supports and the History Notes say which parts are design. `historical: true` marks only an option the record supports, not what scores best.

### N1. Who goes first (`n-first`, Beat 1, speaker `aide`)

**Trigger:** `d-stairs` done (the player is at `z-brooklyn-stairs`; the crowd waits on Ferry Road). About 21:00. **Source:** Johnston: the militia and levies crossed first, "some vexing delay in getting them off", then the regiments as the lines were "changed", the covering force last; the sick had been ordered to the hospital and across by day (BF Timeline, Game use notes). So following the list is the documented course (**H**). The sick-first option is a humane **G** option graded well; "take your own unit" breaks the plan (**B**) (BF Mismatch 4).

| #        | Card                                                | Sheet | Tone                  | Caption on pick  | Actions                                                                                                                                                                              | gradeWeight |
| -------- | --------------------------------------------------- | ----- | --------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1        | `list` "Call them in the order on the list"         | **H** | **Historical**, heroic | `d-list`         | `setFlag n1-done true`; `setFlag order-kept true`                                                                                                                                      | +1          |
| 2        | `sick` "Take the sick man ahead of the list"        | **N** | Neutral               | `d-sick`         | `setFlag n1-done true`; `setFlag maryland-aboard true`; `setFlag sick-first true` (a design cost of about 15 s; the engine reads the flag when the loading system exists, section 15 G6) | +0.5        |
| 3        | `own` "Take Glover's men aboard first"              | **B** | Bad                   | `d-own`          | `setFlag n1-done true`; `setFlag broke-plan true` (the aide's rebuke; a design cost of about 15 s)                                                                                     | -0.75       |
| Hesitate | (timer)                                             |       | Neutral-bad           | `d-list-hesitate` | `setFlag n1-done true`; the aide calls the list himself                                                                                                                              | -0.25       |

### N2. The load (`n-load`, Beat 1, speaker `aide`)

**Trigger:** flag `n1-done`. **Added by me (G).** **Source:** Johnston: the boats were "loaded to within three inches of the water" (in the account of the calm passage); Glover's own letter of 7 October 1776 gives 40 men a boat for six boats in the Montresor's Island raid of 23 September, a different operation (V via BF Boats). **No source gives a load for the night of 29 August**: 20, 30 and 40 are design figures (NW row 9: 25 to 30 passengers, up to 40 as an overload). That "three inches" in a northeast gale is dangerous is **G**; no source records a boat swamped.

| #        | Card                                                  | Tone                    | Caption on pick  | Actions                                                                                                                                                                   | gradeWeight |
| -------- | ----------------------------------------------------- | ----------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1        | `thirty` "Thirty, and no more"                        | Neutral-good, heroic    | `d-load-30`      | `setFlag n2-done true`; `setFlag dry-ok true`; `setFlag load 30`                                                                                                           | +1          |
| 2        | `twenty` "Twenty, so she rides high"                  | Neutral                 | `d-load-20`      | `setFlag n2-done true`; `setFlag dry-ok true`; `setFlag load 20` (more trips for the same men, told by a caption only)                                                    | +0.5        |
| 3        | `pack` "Pack them in, the general wants every boat full" | Bad                  | `d-load-pack`    | `setFlag n2-done true`; `setFlag load-heavy true`; `setFlag load 40`. In the gale this fails at `z-clear-slips` (`fc-swamped`)                                              | -0.75       |
| Hesitate | (timer)                                               | Neutral-bad             | `d-load-hesitate` | `setFlag n2-done true`; `setFlag load 35`. Not heavy, so no swamp; `dry-ok` stays false                                                                                    | -0.25       |

### N3. Into the gale (`n-gale`, Beat 1, speaker `mate-eben`)

**Trigger:** player in `z-gale-n3` (15 m out, after `d-cast-off`). **Source:** Johnston: "A north-easter sprang up, and Glover's men could do nothing with the sloops and sail-boats" (V); sails were useless until the wind died at eleven. So pulling hard is the documented course (**H**), the sail is what the sloop crews tried (**N**, time lost), and waiting at the stairs is **B**: no source records boats waiting (BF Mismatch 5).

| #        | Card                                                     | Sheet | Tone                    | Caption on pick   | Actions                                                                                                                                                                  | gradeWeight |
| -------- | -------------------------------------------------------- | ----- | ----------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1        | `pull` "Pull hard against the wind and the ebb"          | **H** | **Historical**, heroic  | `d-gale-pull`     | `boat gear: 'hard'` (60 s at 2.0 m/s, then steady, by the profile)                                                                                                        | +1          |
| 2        | `sail` "Hoist the sail, as the sloop crews are doing"    | **N** | Neutral                 | `d-gale-sail`     | `boat gear: 'rest'`; `startTimer t-sail 20`; at `tr-sail-down` (timer elapsed) `boat gear: 'steady'`. The sail does nothing; you lose 20 s (the rest-gear drift)                | -0.25       |
| 3        | `wait` "Wait at the stairs for the wind to ease"         | **B** | Bad                     | `d-gale-wait`     | `boat gear: 'rest'` (the boat stays at the slip); `startTimer t-wait 25`; `tr-wait-over` then `boat gear: 'steady'`. A lost load, in design only; the first load's pull is replayed after 25 s | -0.75       |
| Hesitate | (timer)                                                  |       | Neutral-bad             | `d-gale-hesitate` | `boat gear: 'steady'`; the aide shouts you off the stairs                                                                                                                | -0.25       |

### N4. The last boat (`n-last`, Beat 2 landing, speaker `landing-officer`)

**Trigger:** `d-landed` done (the player is at `z-manhattan-landing`; the fog has come down; about 05:30). **Source:** Chambers (letter, V via Johnston): "General Washington saw the last over himself"; Johnston: one boat with four stragglers was taken; the covering force left the lines after "fair day" and crossed last. So going back for another load is the documented course (**H**); staying ashore is **N**; taking the boat and going is **B**, a what-if (no source has a boat abandoned) (BF Choice points).

| #        | Card                                              | Sheet | Tone                    | Caption on pick     | Actions                                                                                                                                                                                                                                               | gradeWeight |
| -------- | ------------------------------------------------- | ----- | ----------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1        | `again` "Go back for another load"                | **H** | **Historical**, heroic  | `d-again`           | `setFlag n4-done true`; `setFlag phase-c true`; `setFlag phase-b false`; handoff 2 (`boat leave` already done; `switchRole seg-fog`; `setEnvironment fog hour 6.25`; `startTimer t-last 75`; `setObjective o-last active`; `playDialogue d-fog-stairs`; `checkpoint cp-fog`) | +1          |
| 2        | `stay` "Stay ashore and see to the unloading"     | **N** | Neutral                 | `d-stay`            | `setFlag n4-done true`; then `tr-end-stay` (when `d-stay` is done) plays `cutscene c-end-ashore` and `endMission o-pass-ashore`                                                                                                                                                                             | -0.25       |
| 3        | `go` "Take the boat and go"                       | **B** | **Bad, what-if**        | `d-go`              | `tr-end-go` (when `d-go` is done) plays `cutscene c-deserted` and `endMission o-wi-deserted`                                                                                                                                                                                                         | n/a         |
| Hesitate | (timer)                                           |       | Neutral-bad             | `d-again-hesitate`  | As option 1 (the officer sends you back)                                                                                                                                                                                                                  | -0.25       |

### N5. The fog (`n-quiet`, Beat 3, speaker `aide`)

**Trigger:** player in `z-last-n5` (10 m out, in the last boat). **Source:** Col. Douglas's order, "march immediately with the utmost silence" (V via Johnston, an order to marching troops, here applied to the boats, G); a Rhode Islander's letter: "not a ray of light visible" (V via Johnston). Both are orders, not warnings about the British: **the British works were about 2 km from the ferry (G), so no British picket sees or hears the boat; the cost is a broken order** (BF Mismatch 3). So slow and silent is the documented course (**H**), pulling hard is **N**, and the lantern is **B**.

| #        | Card                                         | Sheet | Tone                    | Caption on pick       | Actions                                                                                                                                                              | gradeWeight |
| -------- | -------------------------------------------- | ----- | ----------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1        | `quiet` "Pull slow and silent"               | **H** | **Historical**, heroic  | `d-quiet`             | `boat gear: 'slow'`; `setFlag quiet-kept true`                                                                                                                         | +1          |
| 2        | `hard` "Pull hard, there is no time"         | **N** | Neutral                 | `d-hard`              | `boat gear: 'hard'`; `setFlag order-broken true` (the aide's whispered rebuke)                                                                                         | -0.25       |
| 3        | `lantern` "Light the lantern to see the way" | **B** | Bad                     | `d-lantern`           | `setFlag lantern-lit true`; `playSound snd-lantern-clink`; `startChoice n-lantern`                                                                                      | -0.75       |
| Hesitate | (timer)                                      |       | Neutral-bad             | `d-quiet-hesitate`    | `boat gear: 'steady'`; `setFlag order-broken true`                                                                                                                     | -0.25       |

### N5b. The lantern, follow-up (`n-lantern`, Beat 3, speaker `mate-nick`)

**Trigger:** N5 `lantern`, at once. **Source:** none; this node exists so the sheet's "a what-if if it stays lit" can be reached. The lantern prop is the role's `hand-lantern` (section 15 G7). The node has a 6 s timer (`timerSeconds: 6`). It counts toward the choices metric only if answered `douse`.

| #        | Card                         | Tone                | Caption on pick | Actions                                                                                                          | gradeWeight |
| -------- | ---------------------------- | ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------- | ----------- |
| 1        | `douse` "Put it out"         | Neutral             | `d-douse`       | `setFlag lantern-out true`; `playSound snd-lantern-clink`. The flag `lantern-lit` stays true, so `o-dark` is missed | -0.5        |
| 2        | `keep` "Leave it burning"    | **Bad, what-if**    | `d-keep`        | `tr-end-keep` (when `d-keep` is done) plays `cutscene c-lantern` and `endMission o-wi-lantern`                                                                    | n/a         |
| Hesitate | (timer)                      | Neutral-bad         | `d-douse`       | As option 1 (the mate puts it out)                                                                               | -0.5        |

**Hooks, strongest first:** N5 (the one place the player decides between speed and an order with the covering force on the road), N4 (a tired choice with the honest answer written on a document), N3 (the gale the sailors really fought), N2 (the weight of a boat), N1 (a list that was the plan).

---

## 5. Outcomes and the end-of-mission summary

Six outcomes, so the branch tracker reads "2 of 6 outcomes discovered". Two are passes, two are fails, two are what-ifs. A what-if is recorded as discovered but carries no grade. Nothing in any outcome kills, wounds or shows harm to a person.

| Id                | Kind    | Title                          | How you get it                                                                        | Summary line (end screen)                                                                                                                                        | `gradeCap` |
| ----------------- | ------- | ------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `o-pass-full`     | pass    | The Night Crossing             | `o-load`, `o-gale`, `o-cross`, `o-last` complete                                      | You took a boat of the army across the East River in the gale and the calm, and rowed the last load out of the fog. The whole army was over before seven o'clock. | none       |
| `o-pass-ashore`   | pass    | Ashore at the Landing          | N4 `stay`                                                                             | You crossed once and stayed to help unload. Other crews rowed the last boats.                                                                                    | C          |
| `o-fail-swamped`  | fail    | Swamped at the Slips           | `fc-swamped`                                                                          | You packed the boat past what she would carry. No source records a boat lost that way; the night's loads were heavy.                                             | none       |
| `o-fail-missed`   | fail    | The Last Boat Went Without You | `fc-last-missed`                                                                      | You were not at the stairs when the last load was called. The army was across before seven.                                                                      | none       |
| `o-wi-lantern`    | what-if | A Light on the Water           | N5 `lantern`, then N5b `keep` | You left a light burning in the fog. No lantern is recorded that night; the orders allowed none.                                                                 | none       |
| `o-wi-deserted`   | what-if | The Boat Went Downriver        | N4 `go`                                                                               | You took the boat and left the last load waiting. No source has a boat abandoned that night.                                                                      | none       |

Every outcome is reachable: `o-pass-full` by playing through, `o-pass-ashore` by `stay`, `o-fail-swamped` by N2 `pack`, `o-fail-missed` by dawdling at the last stairs (75 s), `o-wi-lantern` by N5 `lantern` then `keep`, `o-wi-deserted` by N4 `go`.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option                | Summary                                                  |
| --------------------- | -------------------------------------------------------- |
| N1 `list`             | You called the men in the order on the list.             |
| N1 `sick`             | You took a sick man ahead of the list.                   |
| N1 `own`              | You put Glover's men aboard first and were rebuked.      |
| N1 hesitate           | The aide called the list himself.                        |
| N2 `thirty`           | You took thirty men and no more.                         |
| N2 `twenty`           | You took twenty and let the boat ride high.              |
| N2 `pack`             | You packed the boat to the thwarts.                      |
| N2 hesitate           | The officers loaded thirty-five.                         |
| N3 `pull`             | You pulled hard against the wind and the ebb.            |
| N3 `sail`             | You hoisted a sail that could do nothing.                |
| N3 `wait`             | You waited at the stairs and lost time.                  |
| N3 hesitate           | The aide shouted you off the stairs.                     |
| N4 `again`            | You went back for another load.                          |
| N4 `stay`             | You stayed ashore to see to the unloading.               |
| N4 `go`               | You took the boat and left.                              |
| N4 hesitate           | The officer sent you back for another load.              |
| N5 `quiet`            | You pulled slow and kept silence.                        |
| N5 `hard`             | You pulled hard and broke the order of silence.          |
| N5 `lantern`          | You lit the lantern against the order.                   |
| N5 hesitate           | You froze and the boat ran on at a steady stroke.        |
| N5b `douse`           | You put the lantern out.                                 |
| N5b `keep`            | You left the lantern burning.                            |

---

## 6. Caption script (`dialogue`)

**Conventions.**

- Captions only. There is no voice acting; each line is shown as text and drives lip and face animation, using the tone as the face preset. `to` (ADR 0023) is set on lines where the listener is not the last other speaker, so the speaker's eyes go to the right face: an actor id or `player`.
- **Duration** (s) is the engine's rule from `src/missions/captions.ts`: `max(1.5, 0.6 + 0.06 x characters)` seconds at normal speed, no authored `durationMs`. The cutscene lengths in section 12.3 are authored to fit the caption sums.
- **Path:** **M** = main path of a competent historical run. **B** = branch, optional, or a choice result.
- **Speakers.** `player` is the composite boatman, shown as "You". `narrator` is a short card line or a quoted document, never a character. Named by the sources: Washington (silhouette only, no line), McDougall (a figure only, no line), Chambers, Tallmadge, Greene, Johnston (quoted). Unnamed composites: `aide`, `mate-eben`, `mate-nick`, `mate-free` (no lines), `levy-man`, `maryland-man`, `landing-officer`. The names Eben and Nick are invented (I).
- **Recorded words** are used exactly and the source is named in the caption or in the History Notes: the order of 29 August, a Rhode Islander's "not a ray of light visible", Johnston's "as smooth as glass", "direct, easy, and expeditious" and "to within three inches of the water" (period phrases he does not attribute, so the card names Johnston where the line is long), Tallmadge's "I could scarcely discern a man at six yards' distance" (memoir, 1858), Chambers's two sentences, Greene's "the best effected retreat I ever read or heard of". Everything a composite or an officer says here is **I** (or **P** where a documented fact is put in his mouth), and the History Notes say the conversations are invented.
- **Lines kept out on purpose:** "muffled oars" and "muffled wheels" (modern claims with no source named; BF Uncertain 3); Washington's "Good God! What brave fellows I must this day lose!" (a 27 August remark, Reported later, not this night); "I only regret, that I have but one life to lose for my country" as a spoken Hale line (reported later, no record of the speech; History Notes only); any line of Washington's own; any line that has a British soldier in the river; the Declaration's grievance about "the merciless Indian Savages" in any caption (Tier B, section 10.3); "the fog saved the army" (Johnston refutes it); a church bell.
- **Counts:** 78 lines in 39 groups (main path 177.1 s, about 2 min 57 s of caption time, 63.1 s of it inside cutscenes; branch lines 172.6 s more, of which about a third play in one run). Tags: V 9, P 11, I 57, G 1, no S.


**`d-intro`**. Intro cutscene `c-intro` (34 s, captions about 29 s).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | On 9 July the army heard the Declaration of Independence read on its parades at New York. That night a crowd pulled down the king's statue at Bowling Green. | neutral |  | P | 10.0 |
| 2 | M | narrator |  | On 27 August General Howe beat the army on Long Island. About nine thousand men are penned on Brooklyn Heights, with the East River at their backs. | neutral |  | P | 9.4 |
| 3 | M | narrator |  | The order of the 29th: regiments "to parade with their arms, accoutrements, and knapsacks, at 7 o'clock" and wait for orders. | neutral |  | V | 8.1 |
| 4 | M | narrator |  | Colonel Glover's Marblehead men and Colonel Hutchinson's Salem men are at the oars. You are one of the crews. | neutral |  | P | 7.1 |

**`d-stairs`**. Beat 1, the stairs (play, rain, about 21:00).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | aide | player | You, Marblehead. This is your boat. The general wants the militia and the levies over first. | neutral |  | I | 6.1 |
| 2 | M | mate-eben | player | Tide is making against us, and that is rain coming up the river. Nobody asked a sailor. | neutral |  | I | 5.8 |
| 3 | M | aide | player | Say nothing to the men. They are told that only a few regiments are going over. | neutral | whisper | P | 5.3 |
| 4 | M | narrator |  | A Rhode Island man wrote that the baggage went to the boats "through mud and mire and not a ray of light visible." | neutral |  | V | 7.4 |

**`d-levy`**. Optional, the frightened levy (interact at `m-levy`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | levy-man | player | I never went in a boat on anything wider than a millpond. Not in this. | afraid |  | I | 4.8 |
| 2 | B | player | levy-man | Sit low and hold the thwart. Look at me, not the water. We row this every day at home. | warm |  | I | 5.8 |
| 3 | B | levy-man | player | Low. Hold the thwart. All right. | neutral |  | I | 2.5 |

**`d-maryland`**. Optional, the sick man of a Maryland company (interact at `m-maryland`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | maryland-man | player | Maryland. They said the sick went over this morning. Nobody came for me. | exhausted |  | I | 4.9 |
| 2 | B | player | maryland-man | Somebody has now. Can you walk to the boat? | warm |  | I | 3.2 |
| 3 | B | maryland-man | player | With an arm under me. We were at Cortelyou's house on the twenty-seventh. Many of us did not come back. | sad |  | I | 6.8 |

**`d-list`**. N1 `list`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | aide | Militia and levies first, by the list. Hold the regiments back. | determined |  | I | 4.4 |
| 2 | B | aide | player | Good. Quick and quiet, now. | neutral |  | I | 2.2 |

**`d-sick`**. N1 `sick`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | aide | The sick man goes before the list. I will answer for it. | determined |  | I | 4.0 |
| 2 | B | aide | player | The sick were to go this morning. Take him, and be quick. | neutral |  | I | 4.0 |

**`d-own`**. N1 `own`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | Pass the word. Glover's men aboard first. | determined |  | I | 3.1 |
| 2 | B | aide | player | That is not on the list! Out, and take the militia as ordered! | angry | shout | I | 4.3 |
| 3 | B | mate-eben | player | Now we have lost time and the colonel's good name. | exhausted |  | I | 3.6 |

**`d-list-hesitate`**. N1 hesitate.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | aide | player | Stand there if you like. I will call them myself. | contempt |  | I | 3.5 |

**`d-load-30`**. N2 `thirty`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | aide | Thirty, and not another man. She will be low enough. | determined |  | I | 3.7 |
| 2 | B | aide | player | Thirty, then. | neutral |  | I | 1.5 |

**`d-load-pack`**. N2 `pack`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | aide | Pack them in. The general wants every boat full. | neutral |  | I | 3.5 |
| 2 | B | mate-eben | player | Three inches of freeboard, in this sea. That is a coffin with oars. | afraid |  | I | 4.6 |

**`d-load-20`**. N2 `twenty`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | aide | Twenty. The rest wait for the next boat. She rides high or she does not ride. | determined |  | I | 5.2 |
| 2 | B | aide | player | More trips, then. | neutral |  | I | 1.6 |

**`d-load-hesitate`**. N2 hesitate.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | aide | player | Thirty-five! In with them, in with them! | angry | shout | I | 3.0 |

**`d-cast-off`**. Beat 1, cast off (play).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | mate-nick | player | Oars out. We give way when you say. | determined |  | I | 2.7 |
| 2 | M | mate-eben | player | Mind the stairs and the boat beside us. Then it is all water. | neutral |  | I | 4.3 |

**`d-gale-pull`**. N3 `pull`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | Give way together! Hard, all of you, against the ebb! | determined | shout | I | 3.8 |
| 2 | B | mate-eben | player | Pull, boys! It is only weather! | happy |  | I | 2.5 |

**`d-gale-sail`**. N3 `sail`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-nick | Step the mast. Let the wind do the work. | determined |  | I | 3.0 |
| 2 | B | narrator |  | Glover's men "could do nothing with the sloops and sail-boats." (Johnston, 1878) | neutral |  | V | 5.4 |
| 3 | B | mate-eben | player | The northeaster has us by the nose. Ship the mast and take the oars. | exhausted |  | I | 4.7 |

**`d-gale-wait`**. N3 `wait`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | Hold her at the stairs. The wind may ease. | neutral |  | I | 3.1 |
| 2 | B | mate-eben | player | It will not ease for hours, and there are nine thousand men waiting. | exhausted |  | I | 4.7 |

**`d-gale-hesitate`**. N3 hesitate.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | aide | player | Shove off, or give her to a crew that will! | angry | shout | I | 3.2 |

**`d-gale-card`**. Beat 2 opening, said over the segment card (clear, about 23:00).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The gale held until eleven. Then the northeast wind died, and the river lay "as smooth as glass." | neutral |  | P | 6.4 |

**`d-calm-load`**. Beat 2, the second load.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | aide | player | Fill her. The water is smooth and the night is going. | neutral |  | I | 3.8 |
| 2 | M | mate-nick | player | Smooth as a pond. We could cross this all night. | warm |  | I | 3.5 |
| 3 | M | mate-eben | player | We shall. | exhausted |  | I | 1.5 |

**`d-cross-1`**. Beat 2, first stretch (trigger at `z-cross-1`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | mate-nick | player | Steady stroke. Keep her head on the Manhattan side. | neutral |  | I | 3.7 |

**`d-cross-2`**. Beat 2, mid river (trigger at `z-cross-2`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The passage was "direct, easy, and expeditious." Some boats were loaded "to within three inches of the water." | neutral |  | V | 7.2 |
| 2 | M | mate-nick | player | So many boats, and not a light among them. | neutral |  | I | 3.1 |

**`d-cross-3`**. Beat 2, the far side (trigger at `z-cross-3`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | No British ship is in the river. The fleet lies at the Narrows, trying to get up with the wind ahead. | neutral |  | P | 6.7 |

**`d-cross-4`**. Beat 2, the landing (trigger at `z-cross-4`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | mate-eben | player | There. The stairs. Easy, easy. | neutral |  | I | 2.4 |

**`d-landed`**. The landing, then the hours pass (play, fog blends in).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | About two in the morning a major mistook his orders and started the covering force for the ferry. Washington turned it back. | neutral |  | P | 8.0 |
| 2 | M | narrator |  | Shortly before dawn, with more than half the army over, a fog came down. Major Tallmadge: "I could scarcely discern a man at six yards' distance." | neutral |  | V | 9.4 |
| 3 | M | landing-officer | player | The men from the lines are still to come, and the fog is down. One more trip? | neutral |  | I | 5.2 |

**`d-again`**. N4 `again`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | landing-officer | One more. There are men still on the lines. | determined |  | I | 3.2 |
| 2 | B | landing-officer | player | Then go, and go quietly. | neutral |  | I | 2.0 |

**`d-stay`**. N4 `stay`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | I am done. Let a fresh crew take her. | exhausted |  | I | 2.8 |
| 2 | B | mate-eben | player | Fair enough. We will see to the unloading. | warm |  | I | 3.1 |

**`d-go`**. N4 `go`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | Cast off. I am taking her downriver. | afraid |  | I | 2.8 |
| 2 | B | mate-eben | player | No. Not me, and not this boat. | contempt |  | I | 2.4 |

**`d-again-hesitate`**. N4 hesitate.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | landing-officer | player | The boat will not row itself. Go. | neutral |  | I | 2.6 |

**`d-fog-stairs`**. Beat 3, the last load (play, fog, about 06:15).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Lieutenant Colonel Chambers of the covering force wrote: "We kept up fires, with outposts stationed, until all the rest were over." | neutral |  | V | 8.5 |
| 2 | M | aide | player | The covering force is coming down now. Take this load, and then no more. | neutral |  | I | 4.9 |
| 3 | M | aide | player | The utmost silence. No talking, and no light. | neutral | whisper | I | 3.3 |
| 4 | M | narrator |  | At the head of the stairs a figure stands, watching the last boats go. | neutral |  | G | 4.8 |

**`d-quiet`**. N5 `quiet`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | Short stroke. Do not let the oars knock. | determined | whisper | I | 3.0 |
| 2 | B | mate-eben | player | Aye. | neutral | whisper | I | 1.5 |

**`d-hard`**. N5 `hard`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-eben | Pull hard. The sooner we are out of this, the better. | determined |  | I | 3.8 |
| 2 | B | aide | player | That is not the order. | contempt | whisper | I | 1.9 |

**`d-lantern`**. N5 `lantern`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-nick | Light the lantern. I cannot see the bow. | afraid |  | I | 3.0 |
| 2 | B | mate-nick | player | The order says no light. | afraid | whisper | I | 2.0 |

**`d-quiet-hesitate`**. N5 hesitate.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | mate-eben | player | Slow, man. Slow. | exhausted | whisper | I | 1.6 |

**`d-douse`**. Follow-up `douse`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-nick | Put it out. I would rather be blind. | determined | whisper | I | 2.8 |

**`d-keep`**. Follow-up `keep`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | player | mate-nick | Leave it burning. We have to see. | afraid |  | I | 2.6 |

**`d-end`**. Closing cutscene `c-end` (about 20 s).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Lieutenant Colonel Chambers: "General Washington saw the last over himself." Before seven o'clock the entire force had crossed to New York. | neutral |  | V | 8.9 |
| 2 | M | narrator |  | One boat with four stragglers was taken. Five heavy guns could not be moved through the mud. | neutral |  | P | 6.1 |
| 3 | M | narrator |  | General Greene wrote that "it was the best effected retreat I ever read or heard of." | neutral |  | V | 5.7 |
| 4 | M | narrator |  | On 22 September Captain Nathan Hale, a young officer who had volunteered to spy for Washington, was hanged in New York. | neutral |  | P | 7.7 |

**`d-end-ashore`**. Outcome `o-pass-ashore` (cutscene `c-end-ashore`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You stayed at the landing and helped unload. Other crews rowed the last boats. "General Washington saw the last over himself." | neutral |  | V | 8.2 |

**`d-end-lantern`**. What-if `o-wi-lantern` (cutscene `c-lantern`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | A light on the water. No lantern is recorded that night, and the army got away without being stopped. | neutral |  | P | 6.7 |

**`d-end-deserted`**. What-if `o-wi-deserted` (cutscene `c-deserted`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | A boat drifted downriver and the last load waited. No source has a boat abandoned that night. | neutral |  | P | 6.2 |

---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one flag supplies.

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures                                                                 | Engine input                                                                                                                                                                         |
| --------------- | ------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `objectives`    | 35     | Primary objectives done, out of 4                                                | `primaryDone / primaryTotal`. Always 4 of 4 on `o-pass-full`, so this is the floor. `o-pass-ashore` has 3 of 4 and is capped at C                                                    |
| `optional`      | 25     | `o-dry`, `o-calm-man`, `o-maryland`, `o-dark`, out of 4                          | `optionalDone / optionalTotal`                                                                                                                                                        |
| `choices`       | 40     | Mean of the answered nodes' `gradeWeight`, hesitations included                  | `choiceWeights[]`. The order list, the load, the gale, the last boat and the fog (and the lantern follow-up if reached) carry the "silence kept", "order list followed" and "boat dry" of the sheet |
| `time`          | 0      | Not used. The sheet: "speed is not graded beyond 'before dawn', because the weather set the pace" | none                                                                                                                                                                                 |
| `accuracy`      | 0      | Not used. No weapon, no kill score                                               | none                                                                                                                                                                                 |
| `stealth`       | 0      | Not used. No picket is near enough to detect the boat (section 1), so a detection count would be false | none                                                                                                                                                                       |
| `casualties`    | 0      | Not used. Nothing can be lost in play                                            | none                                                                                                                                                                                 |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.** No pass can score below 44 (objectives 35 plus the lowest choices), so D exists only for the schema's sake; a player who ends below that has failed or taken a what-if.

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 35 }, { metric: 'optional', weight: 25 },
    { metric: 'choices', weight: 40 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

### 7.2 Worked examples (formulas as in `grading.ts`, computed by script)

`choices` value = (mean weight + 1) / 2 times 40; `optional` = done / 4 times 25; `objectives` = 35 on a full pass.

| Run                                                                                              | Choice weights (N1 to N5, then N5b)         | optional | choices | Score | Grade |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------- | -------- | ------- | ----- | ----- |
| Clean historical, all four optional                                                               | +1, +1, +1, +1, +1                          | 25.0     | 40.0    | 100.0 | **S** |
| Good: sick man ahead of the list, three optional                                                  | +0.5, +1, +1, +1, +1                        | 18.8     | 38.0    | 91.8  | **S** |
| Ordinary: two optional, a sail hoisted, a hard pull in the fog                                    | +0.5, +0.5, -0.25, +1, -0.25                | 12.5     | 26.0    | 73.5  | **B** |
| Own regiment first, a sail, two optional                                                          | -0.75, +1, -0.25, +1, +1                    | 12.5     | 28.0    | 75.5  | **A** |
| Lantern lit then put out, three optional                                                          | +1, +1, +1, +1, -0.75, -0.5                 | 18.8     | 29.2    | 82.9  | **A** |
| Froze at every node, one optional                                                                 | -0.25 x 5                                   | 6.3      | 15.0    | 56.3  | **C** |
| Floor of a full pass: own regiment first, 35 aboard, waited, hesitated twice, no optional         | -0.75, -0.25, -0.75, -0.25, -0.25           | 0.0      | 11.0    | 46.0  | **C** |
| Stayed ashore (`o-pass-ashore`), two optional: raw 82.5, capped                                   | +1, +1, +1, -0.25, +1                       | 12.5     | 35.0    | 82.5 raw A | **C** (cap) |

### 7.3 Outcome caps (schema `gradeCap`)

| Outcome         | Cap | Reason                                                                   |
| --------------- | --- | ------------------------------------------------------------------------ |
| `o-pass-full`   | none | The record's path, or better                                            |
| `o-pass-ashore` | C   | You did not make the last load; the sheet's primary objective is missed |

### 7.4 Counters, flags and engine-owned values

Mission flags: `phase-a` (true from start), `phase-b`, `phase-c`, `n1-done`, `n2-done`, `n4-done`, `order-kept`, `sick-first`, `broke-plan`, `maryland-aboard`, `levy-calmed`, `dry-ok`, `load` (number: 20, 30, 35 or 40), `load-heavy`, `quiet-kept`, `order-broken`, `lantern-lit`, `lantern-out`. Timers: `t-sail` (20 s), `t-wait` (25 s), `t-last` (75 s from handoff 2). Stats: none graded. No engine-owned flag is read. **The boat's gear is not readable by data** (only `boatLow` is, section 15 G4), so "silence kept" is carried by the N5 flags and weights, not by a measurement. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `order-kept`, `broke-plan`, `quiet-kept`, `order-broken`, `lantern-out`, `lantern-shaded`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure

None. There is nothing to be hit by. The only real consequence is a fail at the slips (`fc-swamped`) or the stairs (`fc-last-missed`), and both restore from a checkpoint under story difficulty.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `crowd`, `column-march`, `scripted`); each argument resolves to a marker, zone or path in section 1.3. Character, outfit and item ids are **proposals** matched to the registries in the data task (ADR 0012 S-25). `sailor`, `civilian-gentleman`, `civilian-farmer`, `militia-man` and `hand-lantern` exist in `src/missions/data/registries.ts`. No Native actor, group or role is in this mission, so no `camp` is set (ADR 0020 decision 10). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. Nobody in M14 needs a unique head, because nobody has a close-up; Washington's unique head from M15 onward is reused if it is built.

### 8.1 Named and composite actors (`actors`)

| id                    | Name shown                              | Character, outfit                               | Side    | Spawn (x, z), heading            | Start behaviour                                                               | Face | Notes                                                                                                                                                                                                                                                              |
| --------------------- | --------------------------------------- | ----------------------------------------------- | ------- | -------------------------------- | ----------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aide`                | An aide of General McDougall            | `civilian-gentleman`, `civilian-gentleman` (G: a cockade and a paper; no Continental officer outfit exists yet) | patriot | (352, 8), 270                    | `idle`, at the stairs                                                         | P    | Composite. Carries the order list. Speaks the I lines at the stairs in Beats 1 and 3. Not a named person                                                                                                                                                              |
| `mcdougall`           | Brig. Gen. Alexander McDougall          | `civilian-gentleman`, `civilian-gentleman`      | patriot | (372, -6), 270                   | `scripted` (gestures at the stairs)                                           | P    | `historicalFigure: mcdougall-alexander`; **essential**. He "superintended" the embarkation at the ferry (Johnston, PP Part 11). **No lines**: the aide gives his orders. Seen at the stairs in Beat 1                                                                  |
| `mate-eben`           | Eben, a Marblehead boatman              | `sailor`, `sailor`                              | patriot | (343, 2), 270                    | `idle` at the slip; rides the boat (section 15 G1)                            | P    | Composite, invented name (I). Older, dry, tired. Rows stroke. Most of the boat's talk                                                                                                                                                                                |
| `mate-nick`           | Nick, a young Marblehead boatman        | `sailor`, `sailor`                              | patriot | (343, -2), 270                   | `idle` at the slip; rides the boat                                            | P    | Composite, invented name (I). Younger, easier. Speaks the calm-water lines                                                                                                                                                                                            |
| `mate-free`           | A free Black Marbleheader               | `sailor`, `sailor`                              | patriot | (343, 6), 270                    | `idle` at the slip; rides the boat                                            | P    | Composite NPC, **no lines** (OUT; G). ABT says free African Americans served in the 14th (V). An ordinary member of the crew with a seat and an oar; the pool head covers the range (ADR 0012 S-58)                                                                   |
| `levy-man`            | A levy man, afraid of the water         | `civilian-farmer`, `male-civilian-farmer`       | patriot | (356, 20), 270                   | `idle`                                                                        | P    | Composite (G). Optional, `o-calm-man`. Not a caricature: he is afraid of a river he has not crossed. `interact` at `m-levy`                                                                                                                                            |
| `maryland-man`        | A sick man of a Maryland company        | `militia-man`, `male-civilian-farmer` (G: a bandaged arm; no uniform documented) | patriot | (356, -10), 270                  | `idle`; `follow:player` once N1 `sick` or the interact                        | P    | Composite (G; BF Mismatch 6). Optional, `o-maryland`. Not Gist, not Smallwood, not any named Marylander. `interact` at `m-maryland`                                                                                                                                    |
| `landing-officer`     | An officer at the Manhattan landing     | `civilian-gentleman`, `civilian-gentleman`      | patriot | (-340, -55), 90                  | `idle`, at the Manhattan landing                                              | P    | Composite. Asks N4. Not a named person                                                                                                                                                                                                                                |
| `washington-figure`   | General Washington                      | `civilian-gentleman`, `civilian-gentleman` (G)  | patriot | (480, 100), 270 (`m-washington-away`) | `idle`; at `seg-fog` `goto:m-washington` and `idle`                       | P    | `historicalFigure: washington-george`; **essential**. A figure at the head of the stairs in the fog, seen at 5 m or less, **no lines**. Chambers: he "saw the last over himself" (V). The figure's presence at the stairs is G; the caption says "a figure" and does not name him until `c-end` |

### 8.2 Groups (`groups`)

| id                | Unit                                                                    | Character, outfit                              | Loadout         | Count | Formation | Spawn (x, z), heading | Behaviour                                                                                       | Initial |
| ----------------- | ----------------------------------------------------------------------- | ---------------------------------------------- | --------------- | ----- | --------- | --------------------- | ----------------------------------------------------------------------------------------------- | ------- |
| `g-levies`        | Militia and levies waiting to cross (the first to go)                   | `militia-man`, `male-civilian-farmer`          | none            | 10    | crowd     | (360, 5), 270         | `crowd:z-brooklyn-stairs`; despawn at `tr-boat-1`                                               | yes     |
| `g-waiting`       | Regiments waiting on Ferry Road                                         | `militia-man`, `male-civilian-farmer`          | none            | 14    | crowd     | (440, 12), 270        | `crowd:z-shore-east`; `column-march:p-column-1` at `tr-n1-done`, despawn at the stairs          | yes     |
| `g-baggage`       | Rhode Islanders carrying baggage on their shoulders (Hitchcock's men)   | `militia-man`, `male-civilian-farmer`          | none            | 6     | column    | (482.5, 19), 270        | `column-march:p-column-1`, despawn at the stairs. Bundles on the shoulder (prop)                | yes     |
| `g-boat-crews`    | Other Marblehead crews at the slips                                     | `sailor`, `sailor`                             | none            | 6     | crowd     | (340, 22), 270        | `idle`; despawn at handoff 1 (the other boats are away)                                         | yes     |
| `g-passengers`    | The passengers in your boat (12 shown for 20 to 40)                     | `militia-man`, `male-civilian-farmer`          | none            | 12    | crowd     | at the boat, seated   | seated aboard (section 15 G1); spawn at `tr-boat-1` and `tr-boat-2`, despawn at the landing     | no      |
| `g-manhattan`     | Men leaving the boats at the Manhattan landing                          | `militia-man`, `male-civilian-farmer`          | none            | 8     | crowd     | (-352, -58), 90       | `crowd:z-manhattan-landing`; walk off along the shore                                           | yes     |
| `g-covering`      | The covering force coming down Ferry Road in the fog                    | `militia-man`, `male-civilian-farmer`          | none            | 10    | column    | (500, 5), 270         | `column-march:p-covering`; seen at 5 m only                                                     | no (`seg-fog`) |

- **Look.** Wet wool and linen, tarred hats and knit caps for the seamen (UC 5.5; Copley's *Watson and the Shark* for the range, V via UC), militia coats and hunting shirts for the passengers (UC section 1, mixed, no uniform; BF Period details). Glover's men were "bred to the sea" (Washington, PP Part 6). No uniform is documented for the 14th at Brooklyn (G). No knapsacks except `g-baggage`. Nobody carries a musket in the boat scenes (G): the men at the stairs have none visible; arms and knapsacks were ordered, but the boat is a boat.
- **Head count.** Beat 1 at the stairs: 8 named (aide, McDougall, three mates, levy man, Maryland man, and Washington off to the side) plus `g-levies` 10, `g-boat-crews` 6, `g-waiting` 14, `g-baggage` 6: about 44, of which at most 24 are within 25 m of the player at the slip, so it fits Low's 24 full-rig plus 60 mid-LOD (ADR 0012 S-24). Beat 2: 3 mates plus 12 passengers, then 8 at the Manhattan landing. Beat 3: 5 named plus `g-covering` 10.
- **Scale.** About 40 men on screen against about 9,000 in the army. The History Notes say the game shows far fewer than the 200 or so loads of the real night.
- **Scripted casualties.** None. No `casualty` action appears in this mission.

### 8.3 Props, boats and sounds

- **Props.** The player's boat (the `troop-boat-m14` profile, 8 m by 2.2 m, four oar pairs; BF "Boats": row-boats, flat-boats, whale-boats, pettiaugers, sloops and sail-boats; no drawing of the 1776 boats exists in any opened source). Six to ten hulls at the slips and shore in Beats 1 and 3 (instanced, on the beach, G). In Beat 2 six to eight hulls on the river on parallel splines, instanced, no light (section 15 G12). A single sloop with a furled sail at anchor off the crop (the *Middlesex*, Capt. Stephen Hogeboom, was the one named craft, Johnston; the name stays off screen). Ferry-house shell, Corporation House, Rapalje house (section 1.2), a market stall roof, stacked baggage, one abandoned gun in the mud (`m-gun-mud`; BF: five heavy guns could not be moved through the mud, Encyclopedia.com), wet cobbles, Ferry Road mud. **No lantern is lit anywhere**; the player's `hand-lantern` is the only light and it is shaded. Faint orange glows on the Heights to the east in Beats 2 and 3: the covering force "kept up fires" (Chambers, V). Their position is G.
- **Horses.** None in play. The mounted Washington of the paintings is not used (G).
- **Sounds.** Section 1.3 lists the ids. No spoken voice. Rain on water, oars and tackle, low voices, boats at the landing and men filing down the road (Douglas: "utmost silence"); the only distant mechanical sound is the optional shovels. **No music** through the crossing (BF; `music.md`).

---

## 9. Depiction and respectful-handling notes

- **No violence, no weapon, no harm.** Nobody is killed, wounded or struck in this mission, and the player cannot be hurt. The role carries a lantern and no firearm. The BRIEF's Blood and Gore toggle has nothing to govern here. Hale's hanging is told in one caption and not shown.
- **The men.** Marblehead fishermen and sailors with a trade and a colonel they respect, wet, tired and afraid in a gale. The crew speaks plainly and dryly. The levy man is afraid of the water, not stupid, and nobody mocks him. The sick man is a man, not a symbol.
- **A free Black Marbleheader (G).** The 14th Continental included free African American men (ABT, V; the Marblehead regiment was racially mixed, PP Part 6). One crewmate is shown as an ordinary member of the boat's crew: he has a seat, an oar and a share of the work, and no line (the sheet's rule: a composite with no lines). No individual crosser is documented and none is named (PP Part 6: do not name Prince Whipple as a crosser; that is M15's rule and holds here). Nobody addresses him differently from the others.
- **Enslaved people.** Brooklyn and New York held enslaved people in 1776. No opened source places any at the ferry that night, so none appears and nothing in the script implies otherwise. This is a limit, listed in 10.2. No enslaved life is a playable role (ADR 0008, NN 2.1 rule 5).
- **Native people.** None appears, and the mission makes no claim about any nation on screen. The one Native-related content is the Declaration History Note (section 10.3), which is Tier B: it names the nations and ends on the present day (NN 2.1 rule 4, 2.4), and it does not say any nation reviewed it. No Native person speaks, and no caption uses "savages" outside the attributed quotation in the note.
- **British and Loyalists.** None on screen. Howe, Montresor and the fleet are named in captions and notes only, as a professional army digging a siege and a patrol that found the retreat late. There is no British figure to caricature.
- **Washington.** A silhouette in fog and a name on a closing card. He has no line, and nothing he says is invented (BF: "never a speaking part beyond the quotations"). The "tall figure on a horse" of the paintings is not used. His appearance at the stairs is G.
- **Real people's lines.** McDougall and Washington have none. Chambers, Tallmadge and Greene speak only through the narrator, in their own recorded words, with the source named. Every line a composite speaks is I, and the History Notes tell the player so.
- **Fear and honesty about the army.** The army is beaten and afraid of a siege, but the mission does not turn the retreat into a flight: the boats are loaded in order, the cover story holds, nobody is left behind but five guns and three plunderers. The History Notes keep the real losses as the sources give them, and the sources disagree (10.2).
- **Hale.** A one-line closing caption: a young officer who had volunteered to spy, hanged on 22 September. No capture story, no scaffold, no speech. The capture is told two ways and the hanging site is not known (PP Part 5; TL), so the note says both. "I only regret, that I have but one life to lose for my country" is reported later, with no record of the speech, so it is a History Notes item only and never a spoken line.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (draft; word counts are by hand, the data file gets the R-20 count)

**`whatHappened`** (105 words)

> On 29 August 1776, two days after the defeat on Long Island, about 9,000 American soldiers were penned on Brooklyn Heights with the East River at their backs. Washington decided to cross to New York that night. Regiments were ordered to parade at seven and wait for orders. Colonel John Glover's Marblehead men and Colonel Israel Hutchinson's Salem men rowed the boats. A northeast gale and rain began about nine, and the wind died about eleven. Fog came down only shortly before dawn, when more than half the army was over. Before seven o'clock the whole army had crossed. Washington saw the last over himself.

**`dramatized`** (five short lines, 121 words)

1. The boatman, his crew, his passengers and every line they speak are invented. No source names the crew of any boat that night.
2. The game shows one full crossing and two short loads. The real work was a great many loads over about eleven hours, and no source gives a count of boats or trips.
3. No source says how many men a boat carried that night. Loads of 20, 30 and 40 are design figures.
4. The sick man of a Maryland company is a composite. The sick had been ordered across by day.
5. Washington appears only as a figure in the fog and says nothing. The lantern, the choice of who goes first and the order of the loads are invented.

**What the sources cannot settle** (`limits`, 199 words, shown under its own heading)

1. The river at the ferry was about 0.8 km wide in 1776 (Johnston's arithmetic from the Brooklyn Bridge piers; Smyth: "something more than half a mile"). Tallmadge, writing decades later, called it "a mile". The game crosses about 700 m.
2. Summaries often put the fog over the whole night. Johnston and Tallmadge put it only just before dawn, after more than half the army was over. The first hours were rain, a gale and an adverse tide.
3. The Declaration of Independence was read to the army on 9 July. Its list of grievances charges the king with bringing on "the merciless Indian Savages" (National Archives transcript). It names no nation. The six nations of the Haudenosaunee Confederacy each made their own decisions. The Onondaga Nation's chronology records councils at Fort Pitt on 10 October 1775 and 6 July 1776 where the Haudenosaunee agreed to neutrality if the 1768 Treaty of Fort Stanwix was honored. The National Park Service says the Confederacy, unable to agree on a course, split, "with not only nation fighting nation, but individuals within each nation taking different sides"; the majority of the nations supported England "in some form or another", and only the Oneida and Tuscarora gave major support to the Americans. The Haudenosaunee nations are present today.
4. Nathan Hale's capture is told two ways, and his words on the gallows are reported later.

**`sources`** (schema `SourceRef`: title and URL, all https, none Wikipedia)

| Title                                                                                                                  | URL                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| American Battlefield Trust, Brooklyn Battle Facts and Summary                                                          | https://www.battlefields.org/learn/revolutionary-war/battles/brooklyn                                             |
| Henry P. Johnston, The Campaign of 1776 around New York and Brooklyn (1878), chapter "The Retreat to New York"        | https://archive.org/details/campaignof1776ar00john                                                                |
| American Battlefield Trust, Benjamin Tallmadge, "The Fog Saved a Part of Our Army from Being Captured"                 | https://www.battlefields.org/learn/primary-sources/1776-fog-saved-part-our-army-being-captured                    |
| American Battlefield Trust, John Glover and the Marblehead Men of Massachusetts                                        | https://www.battlefields.org/learn/articles/john-glover-and-marblehead-men-massachusetts                          |
| National Park Service, Governors Island, The Battle of Brooklyn                                                        | https://www.nps.gov/gois/learn/historyculture/battle-of-brooklyn.htm                                              |
| National Park Service, Saratoga, A Hero of 1776                                                                        | https://www.nps.gov/sapa/planyourvisit/overlooked-hero_a-hero-of-1776.htm                                         |
| Encyclopedia.com, Long Island, New York, Evacuation of                                                                 | https://encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/long-island-new-york-evacuation      |
| NYC Landmarks Preservation Commission, Fulton Ferry Historic District Designation Report (1977)                        | https://s-media.nyc.gov/agencies/lpc/lp/0956.pdf                                                                  |
| National Archives, Declaration of Independence: A Transcription                                                        | https://www.archives.gov/founding-docs/declaration-transcript                                                     |
| Onondaga Nation, A Chronology of Major Events Affecting the Onondagas Before and After the American Revolution        | https://onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/ |
| National Park Service, The Six Nations Confederacy During the American Revolution                                      | https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm                   |
| National Museum of the American Indian, Haudenosaunee Guide for Educators (2016)                                       | https://americanindian.si.edu/sites/1/files/pdf/education/HaudenosauneeGuide-2016.pdf                             |

The card text above is a draft. The `limits` block is longer than M12's (199 words against 77); if the architect wants it shorter, move items 1 and 2 to the "Learn more" panel (10.2) and keep items 3 and 4. Item 3 is the Tier B note: it is the only place in the game that quotes the Declaration's grievance. Its Oriskany sentence was replaced in MD-14b by the NPS Six Nations division sentence (see 10.3), so the limits block is about 29 words longer than the 199 above.

### 10.2 Honest limits (a "Learn more" panel under the card; the longer note)

| #  | What the script does                                                                      | Why it is a limit                                                                                                                                                                                                                                                                                                                                                     | Status                                                              |
| -- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1  | The corridor is about 700 m                                                               | Johnston (1878) works from the Brooklyn Bridge piers: 1,600 + 800 + 200 feet is about 790 m, a floor because of "or more"; Smyth, a British traveller of the occupation: "only something more than half a mile wide"; Tallmadge's memoir: "full a mile wide" (about 1.6 km, late). The rowed track ran 0.8 to 1.0 km because the boats set downstream (G). The corridor is the real width less the shore stages (ADR 0019) | Range; the stage card and the note give the real width              |
| 2  | Fog only in the last phase                                                                | ABT and NPS summaries put fog over the whole retreat; Johnston and Tallmadge put it only "shortly before dawn", after more than half the army was over. Johnston corrects Reed's biographer, Stiles and Field, who wrote of a fog on the 29th. The first hours were "pouring rain" and a northeast gale until about eleven                                              | Attested (Johnston, Tallmadge). The old outline's "under fog" is wrong |
| 3  | The gale and the calm at about nine and about eleven                                      | Johnston gives the times and the phrases ("adverse wind and tide and pouring rain", "A north-easter sprang up", "the north-east wind died away", "as smooth as glass"). The phrases are period words Johnston does not attribute on that page. NPS says only "ebb tide and a strong north east wind" early                                                              | Attested (secondary). The game's `rain` and `clear` presets are design |
| 4  | Embarkation begins "between seven and eight"                                              | Johnston: between seven and eight; Encyclopedia.com and HistoryNet: 8 p.m.; Tallmadge's regiment "embarked by 10 o'clock" (memoir). The mission starts at nine because the gale began then                                                                                                                                                                              | Range                                                               |
| 5  | Boat count, crew and load are design figures                                              | No source gives them. Glover's letter of 7 October 1776 gives "40 men each" for six boats in the Montresor's Island raid of 23 September, a different operation. At 40 a load, 9,000 men is about 225 loads; about 14 boats is a floor for eleven hours (CALC, BF). The player boat's 8 m length and 6 to 8 oars are NW row 9 and row 10 (EST and G)                    | G                                                                   |
| 6  | "To within three inches of the water" and the swamp fail                                  | Johnston prints the phrase of the loaded boats of the calm passage. A boat swamped in the gale is not recorded; the swamp fail is a design cost for overloading in phase A                                                                                                                                                                                             | G                                                                   |
| 7  | The Brooklyn landing: Ferry Road, ferry-house site, Corporation House, Rapalje house, market | LPC 1977 (via BF). The stone ferry-house burned in 1748 and what replaced it is not stated; the wharf, stairs and number of slips are not in any opened source; the Ratzer plan (1766 to 1767) and the Faden and Montresor plans were not opened                                                                                                                       | Reconstruction, flagged                                             |
| 8  | The Manhattan landing                                                                     | Hughes's order says "the east harbor of the City"; Johnston names no landing; a 1774 plan of the Peck Slip ferry stairs is catalogued in the New York Public Library (search-only) and is the lead                                                                                                                                                                      | Reconstruction                                                      |
| 9  | The tide and the Moon                                                                     | My own computed values (BF, NW): high water about 21:00, ebb to about 03:15, a spring tide; the Moon 99 percent lit, 28 to 40 degrees up in the calm hours. No source mentions the Moon or an hour of the tide; cloud hid the Moon until about 23:00 (G)                                                                                                                 | EST and CALC; no tide mechanic                                      |
| 10 | No "muffled oars" or "muffled wheels"                                                     | NPS (Saratoga, Governors Island) says oars and wheels were muffled and names no source. Douglas's order "march immediately with the utmost silence" and the "not a ray of light visible" letter are attested                                                                                                                                                          | Left out of captions                                                |
| 11 | No British ship, no picket near the ferry                                                 | Johnston (Reed, Howe): the fleet lay at the Narrows trying to get up "with the wind ahead"; the *Roebuck* alone could reach Red Hook. HistoryNet: Howe's boats "were nowhere to be seen". The British works were "not more than musket shot" from the covering force, at the lines; the lines were about 2 km from the ferry (G). Montresor's patrol found the retreat early and was late with the pursuit | Attested for the ships; the 2 km is G                               |
| 12 | The shovels at dawn                                                                       | The covering force heard "the sound of pickaxe and shovel at the British works" (Johnston) at the lines. A sound at the ferry is G, an optional cue                                                                                                                                                                                                                   | G                                                                   |
| 13 | Washington as a figure at the stairs                                                      | Chambers: "General Washington saw the last over himself" (V). Johnston: he "seemed to be everywhere during the night". Where he stood at the last boat is not recorded; the figure's place at the Brooklyn stairs is G                                                                                                                                                  | G for the place                                                     |
| 14 | The Maryland sick man and the "stone house"                                               | Of the Maryland battalion on 27 August: ABT about 400 men, "more than 250" or 256 killed or captured; Johnston, half a battalion, 259 reported missing, only nine crossed the creek with Gist, the number killed "doubtless small". The house is Cortelyou's (the later Old Stone House). The sick were ordered across by day (Johnston), so a sick man at night is G | Conflict stated; the man is a composite                             |
| 15 | Glover's regiment                                                                         | Johnston: the regiment "did not join the army at New York until August", was assigned to Stirling's brigade on 12 August and to Fellows's on the 15th, crossed to Long Island early on 28 August and held the line from Fort Putnam to the Wallabout. ABT: free African Americans in the ranks. No headcount is on the ABT page (PP says nearly 500); no Native man is named in any opened source | Attested                                                            |
| 16 | The order of loading                                                                      | Johnston: the militia and levies crossed first, then the regiments as the lines were "changed", the covering force last. The detail of who boarded when is design                                                                                                                                                                                                     | Thin; flagged                                                       |
| 17 | The cover story                                                                           | The general order told regiments to parade at seven "and there wait for orders"; many men thought only a few regiments were going (Johnston); troops from New Jersey were said to be coming to relieve others                                                                                                                                                          | Attested                                                            |
| 18 | Mifflin's covering force and Scammell at about 2 a.m.                                     | Maj. Scammell mistook his orders and started the covering force to the ferry; Washington met the column and sent it back (Johnston). Chambers: "We kept up fires, with outposts stationed, until all the rest were over. We left the lines after it was fair day"                                                                                                       | Attested; told in a caption                                         |
| 19 | The council of war and the decision                                                       | Johnston puts the decision on the morning of the 29th; Washington's 1784 letter to Hughes dates a verbal order to "the 27th"; the council's attendee list is from a search summary of the Founders Online note (the page returned no text). Not shown                                                                                                                  | Conflict; not shown                                                 |
| 20 | Losses in the night                                                                       | ABT and a Mount Vernon summary: "without losing a single life". Johnston: one boat with four stragglers taken. Encyclopedia.com: three men who stayed to plunder and five heavy guns left in the mud. Washington to Trumbull, 6 September: "without any loss of men and but little baggage"                                                                             | Range; the closing caption gives the stragglers and the guns        |
| 21 | Army size                                                                                 | NPS: about 9,000; Encyclopedia.com: almost 10,000; Washington's answer to Mifflin: about 9,000                                                                                                                                                                                                                                                                        | "About nine thousand" on a caption                                  |
| 22 | The last load at about 06:15                                                              | The clock is G: Chambers's men "left the lines after it was fair day" (after 05:25), and the whole force was across "before seven"                                                                                                                                                                                                                                      | G                                                                   |
| 23 | Compression                                                                               | The real night was about eleven hours and over 200 loads; the mission shows one full crossing and two short loads, with hours between told in captions                                                                                                                                                                                                                | Flagged on the card                                                 |
| 24 | Hale                                                                                      | Hanged 22 September 1776 aged 21 (ABT, PP Part 5). Caught by Maj. Robert Rogers (a Loyalist shopkeeper's letter) or by his Loyalist cousin Samuel Hale (ABT); the hanging site is not known (TL). "I only regret, that I have but one life to lose for my country" is reported later and no record of the speech exists (ABT)                                              | Two accounts; the words are Reported later                          |
| 25 | The Declaration, 4 July, 8 July, 9 July                                                   | NPS and the National Archives: adopted 4 July (the transcript header reads "In Congress, July 4, 1776"); first public reading in Philadelphia at noon on 8 July by Col. John Nixon (TL, NPS); read to the army on its brigade parades at six on 9 July and the statue of George III pulled down at Bowling Green that evening (Johnston); the Onondaga Nation's chronology has "News of the Declaration of Independence arrives in New York City from Philadelphia and is read publicly in Bowling Green" under 9 July. The regiment was not in New York for it (Johnston) | Attested; the intro line does not make it the player's memory       |

### 10.3 The Declaration note (Tier B, `native-nations.md` 4.1 and 2.4)

NN 4.1 puts "the Declaration History Note" in Tier B (standard check) and NN 2.4 says the card does not quote the grievance unless the History Note carries the Haudenosaunee and NMAI account. This script follows both.

- **The card does not quote it.** The opening caption (`i01`) says the army heard the Declaration read and a crowd pulled down the statue. It does not quote any grievance.
- **The note quotes it, with the context.** Limit 3 of the card quotes six words, "the merciless Indian Savages", attributed to the National Archives transcript. **The wording is now checked.** I opened https://www.archives.gov/founding-docs/declaration-transcript on 2026-12-04. The grievance is one sentence: it begins "He has excited domestic insurrections amongst us", runs through "the merciless Indian Savages, whose known rule of warfare" and ends "all ages, sexes and conditions." The transcript header reads "In Congress, July 4, 1776". The phrase quoted in the note is the checked fragment. The three "wording G" flags in NN 2.4, the NN Part 3 table and the NN Gaps list are cleared (MD-14b) and point here.
- **Period word only inside a quotation (NN 2.4).** "Savages" appears nowhere else: not in any caption, objective or card, and no Native character speaks.
- **Name the nations (NN 2.1 rule 1).** The note names the Haudenosaunee Confederacy and the six nations by name, and says the Declaration names none.
- **Political actors, not scenery (rule 2).** The note gives the Haudenosaunee's own decisions: councils at Fort Pitt on 10 October 1775 and 6 July 1776 where they "agree to neutrality" on condition that the Patriots stop breaking the 1768 Treaty of Fort Stanwix (Onondaga Nation's chronology, re-opened on 2026-12-04: the 6 July entry reads "Conference at Fort Pitt. Again the Haudenosaunee agree to neutrality on the condition that the Patriots cease violating" the treaty). Then the Confederacy's division, in the NPS's words only (see the next bullet).
- **The 1777 division, narrowed (MD-14b, the architect's Tier B ruling).** The first draft said that at Oriskany the Oneida and Tuscarora fought for the Americans and the Mohawk, Onondaga, Cayuga and Seneca for the Crown. That was wider than the cited sources: no nation-run Seneca, Mohawk or Cayuga page names its own fighters at Oriskany, the M16 sheet keeps the Onondaga "Oneidas and Tuscaroras fought on the Patriot side" line off every card, and the NPS Oriskany lesson says both sides counted members of all six nations among their forces. I re-opened the NPS "The Six Nations Confederacy During the American Revolution" page (updated 10 October 2024; recorded as NN source 6). It does not mention Oriskany and does not name the Mohawk, Onondaga, Cayuga or Seneca as sides. The note now says only what it says: that "unable to agree on a unified course of action, the Confederacy split, with not only nation fighting nation, but individuals within each nation taking different sides"; that "the majority of the nations supported England in some form or another"; and that "only the Oneida and Tuscarora gave major support to the Americans". It attributes all three to the NPS, names no nation as fighting at Oriskany, and does not say that every Oneida or Tuscarora acted alike. Oriskany itself is left to M16.
- **Present tense (rule 4).** The note ends on "The Haudenosaunee nations are present today." The Credits "Native history sources" table now carries the M14 uses: the Onondaga Nation chronology row names the 1775 and 1776 neutrality councils and the 9 July entry, and a new row lists the NPS Six Nations page, labelled "institutional, not nation-run" (MD-14b). The National Archives transcript is not a Native source and has no row there.
- **No claim of review.** The note and the Credits do not say or imply that any nation reviewed, approved or endorsed this content (ADR 0011 D-14).
- **What the note does not do.** It does not say what the Declaration "meant" for Native nations beyond what the Onondaga chronology and NPS say; it does not name a Haudenosaunee nation's reason for its choice in 1777 beyond those sources; it does not use any language word. The Onondaga Nation's entry of 6 July 1776 falls two days after adoption and three days before the reading to the army; it is quoted as the nation's own chronology, not as a reaction to the document.
- **The architect's Tier B check (resolved, ADR 0019 M14 script rulings).** (a) Quoting "the merciless Indian Savages", attributed to the National Archives transcript, is accepted in History Notes `limits`, never in a caption. (b) The Oriskany sentence is narrowed as above. (c) The "Fort Pitt" councils remain the Onondaga Nation's wording; no Seneca, Mohawk or Cayuga nation page on the point was opened, and the Seneca and Mohawk pages read in R-26 were silent on Oriskany (NN Gaps).

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Shared New York kit goes in the **set #6 pack** (the S8 crop family; M24 Evacuation Day reuses the harbour). All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a4-night-crossing`

| Item                                                                                              | Low (MB) | High (MB) | Note                                                                                                                        |
| ------------------------------------------------------------------------------------------------- | -------- | --------- | --------------------------------------------------------------------------------------------------------------------------- |
| Brooklyn stairs and slips, timber landing, beach edge                                             | 0.25     | 0.60      | Reconstruction (section 10.2 row 7)                                                                                         |
| Player troop boat (8 m by 2.2 m), four oar pairs, thwarts, shaded hand lantern                     | 0.35     | 0.80      | Replaces the engine's placeholder hull. One real mesh; boat variants below                                                  |
| Rowing mates and passengers: poses (rowing seated, boarding, sitting low) on the shared rig       | 0.20     | 0.40      | Animation share; no new rig                                                                                                 |
| Baggage bundles, one abandoned gun in the mud (the common-pack six-pounder carriage, G)           | 0.10     | 0.25      | The five heavy guns of Encyclopedia.com are heavier than a six-pounder; the prop is a stand-in                              |
| Boarding and unloading animation set (hand a man down, step over the gunwale)                     | 0.15     | 0.40      | Level QA checks it against Low                                                                                              |
| Faint camp-fire glows on the Heights, a rain and fog look kit using the engine presets (no extra particles) | 0.05 | 0.10    | The Low preset's rain and fog (BF Engine and art hints)                                                                     |
| Mission-unique textures (wet cobbles, mud, boat planks)                                           | 0.25     | 0.80      | 512 Low, 1K High                                                                                                            |
| **Total**                                                                                         | **1.35** | **3.35**  | Inside the 2 MB and 5 MB averages                                                                                           |

### 11.2 Set #6 pack share (not counted above)

Whale-boat, flat-boat and pettiauger hulls (instanced, on the river and the shore; Johnston's list is the only reference), the Corporation House, ferry-house shell, Rapalje house, market stall roofs, a Manhattan wharf front, Ferry Road mud and cobble ground, and a Heights backdrop. The Manhattan wharf front and the 1776 hulls are plausible reuse for M24 and for M9's harbour boats if the art director shares the kit.

### 11.3 From the common pack (not counted here)

`sailor` and `civilian-gentleman` and `civilian-farmer` characters, `militia-man`, `hand-lantern`, rain, fog and clear sky presets, the boat view and oar animation (E-14). **Art asks (new):** a `continental-officer` wardrobe for the aide and the landing officer (a plain coat with a cockade and a sash, G; none exists, so the registry's `civilian-gentleman` stands in), and a boarding pose set on the shared rig.

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

| Step | Cut                                                                                                        | Saves (wall time) | What breaks                                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------- |
| 1    | N2 "The load": 30 men aboard, fixed; remove `o-dry`, `fc-swamped`, `o-fail-swamped`, `load` flags          | 17 s              | The swamped fail goes (the sheet's second fail); the optional total falls to 3                    |
| 2    | Shorten the intro to 30 s: shot 1 (Bowling Green) becomes a still of 6 s                                   | 8 s               | None                                                                                              |
| 3    | Shorten `c-end` to 24 s: drop the stragglers and guns line                                                 | 6 s               | The losses move to the History Notes only                                                          |
| 4    | Drop N5b: `lantern` becomes the what-if at once                                                            | 0 to 6 s          | The "put it out" half of the sheet's sentence goes                                                 |
| 5    | Use the **600 m corridor fallback** (ADR 0012 S-60): `p-crossing` runs 600 m                               | 71 s              | The stage card must give the real width; the strip is shorter                                      |
| 6    | Drop `d-cross-2` and `d-cross-3` and the shovels cue                                                       | 0 s on the clock  | Captions only; the hours are told in `d-landed`                                                    |

Steps 1 to 3 take the steady-only total from 864 s to about 833 s (13 min 53 s); step 5 as well, to about 762 s (12 min 42 s). Per the sheet, trim Beat 1 before the crossing.

### 12.2 `setEnvironment` hours

| Moment                                      | `weather` | `hour` | `transitionSeconds` | Note                                                                                                              |
| ------------------------------------------- | --------- | ------ | ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mission start                               | `rain`    | 21.0   | none                | `environment` block                                                                                               |
| Handoff 1 (`seg-calm`)                      | `clear`   | 23.0   | 3                   | The wind dies "about eleven"                                                                                      |
| `tr-boat-2` (the crossing begins)           | none      | 23.3   | 5                   | The Moon is up, 28 to 40 degrees (G)                                                                              |
| `z-cross-3`                                 | none      | 23.5   | 10                  | The far side                                                                                                      |
| `tr-arrive` (the landing)                   | `fog`     | 5.5    | 10                  | The hours pass in `d-landed`; wraps through midnight, not noon (section 15 G10)                                   |
| Handoff 2 (`seg-fog`)                       | `fog`     | 6.25   | 3                   | Pale sun in the fog (sunrise 05:25, G)                                                                            |

### 12.3 Cutscenes

| Id             | Seconds | Shots and content                                                                                                                                                                                     | Captions | Cues                                  |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------- |
| `c-intro`      | 38      | Section 3.1                                                                                                                                                                                            | `d-intro` | `snd-rain-river` at 14                |
| `c-end`        | 30      | (1) 10 s: the stairs in fog, the figure at the head, the last boat fading; (2) 10 s: the empty stairs, the abandoned gun in the mud, a pale sun; (3) 10 s: a view down the river with no boats, a dark shore | `d-end`  | `snd-lap-water` at 0                  |
| `c-end-ashore` | 12      | The Manhattan landing in fog, men unloading, one boat pulling away into grey                                                                                                                           | `d-end-ashore` | `snd-lap-water` at 0             |
| `c-lantern`    | 10      | A small light in the fog at 5 m, then a grey blank                                                                                                                                                     | `d-end-lantern` | `snd-lantern-clink` at 0         |
| `c-deserted`   | 10      | An empty boat drifting in the fog; the stairs behind                                                                                                                                                    | `d-end-deserted` | `snd-lap-water` at 0             |

Captions run in order from the cutscene start (ADR 0012 S-43). `c-end`'s caption sum is 28.5 s in its 30 s; the others run under their length. Cutscene dialogue is marked done when the cutscene ends (S-54).

---

## 13. Triggers (`triggers`), in firing order

Every `when` uses schema conditions; `done(d)` is `dialogueDone d`. Flags that gate a phase are `phase-a` (true at start), `phase-b`, `phase-c`.

| Id                   | When                                                                                       | Do                                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tr-start`           | objective `o-load` active                                                                   | `setFlag phase-a true`; `playSound snd-rain-river`; `playDialogue d-stairs`; `checkpoint cp-start`                                                                                                                                      |
| `tr-n1`              | `done(d-stairs)`                                                                           | `startChoice n-first`                                                                                                                                                                                                                  |
| `tr-n1-done`         | flag `n1-done`                                                                             | `setBehavior g-waiting column-march:p-column-1`; `setBehavior g-baggage column-march:p-column-1`; `startChoice n-load`                                                                                                                  |
| `tr-levy`            | `interact m-levy`                                                                          | `playDialogue d-levy`; `setFlag levy-calmed true`; `setObjective o-calm-man complete`                                                                                                                                                   |
| `tr-maryland`        | all of: `interact m-maryland`, not flag `maryland-aboard`                                  | `playDialogue d-maryland`; `setFlag maryland-aboard true`; `setObjective o-maryland complete`                                                                                                                                           |
| `tr-maryland-sick`   | flag `sick-first`                                                                          | `setObjective o-maryland complete`; `setBehavior maryland-man follow:player`                                                                                                                                                           |
| `tr-n2-done`         | flag `n2-done`                                                                             | `playDialogue d-cast-off`; if `dry-ok`, `setObjective o-dry complete` (a second trigger, `tr-dry`, with `when` flag `dry-ok`)                                                                                                            |
| `tr-boat-1`          | all of: `done(d-cast-off)`, in `z-boat-1`, flag `phase-a`                                  | `despawnGroup g-levies`; `spawnGroup g-passengers`; `setObjective o-load complete`; `checkpoint cp-boat-1`; `boat { route: 'p-gale', gear: 'rest' }`; `setObjective o-gale active`                                                      |
| `tr-n3`              | all of: in `z-gale-n3`, flag `phase-a`                                                     | `startChoice n-gale`                                                                                                                                                                                                                   |
| `tr-sail-down`       | timer `t-sail` elapsed                                                                     | `boat { gear: 'steady' }`                                                                                                                                                                                                              |
| `tr-wait-over`       | timer `t-wait` elapsed                                                                     | `boat { gear: 'steady' }`                                                                                                                                                                                                              |
| `tr-gale-end`        | all of: in `z-short-end`, flag `phase-a`, objective `o-gale` active                        | `setObjective o-gale complete`; `setFlag phase-a false`; `setFlag phase-b true`; `despawnGroup g-passengers`; `despawnGroup g-boat-crews`; `boat { leave: true }`; `switchRole seg-calm`; `setEnvironment clear 23.0`; `checkpoint cp-calm`; `playDialogue d-gale-card`; (`d-calm-load` plays from `tr-calm-load` when `d-gale-card` is done) |
| `tr-boat-2`          | all of: `done(d-calm-load)`, in `z-boat-1`, flag `phase-b`, not objective `o-cross` active | `spawnGroup g-passengers`; `boat { route: 'p-crossing', gear: 'rest' }`; `setObjective o-cross active`; `setEnvironment hour 23.3`                                                                                                      |
| `tr-cross-1`         | all of: in `z-cross-1`, flag `phase-b`                                                     | `playDialogue d-cross-1`                                                                                                                                                                                                               |
| `tr-cross-2`         | all of: in `z-cross-2`, flag `phase-b`                                                     | `playDialogue d-cross-2`; `playSound snd-lap-water`                                                                                                                                                                                    |
| `tr-cross-3`         | all of: in `z-cross-3`, flag `phase-b`                                                     | `playDialogue d-cross-3`; `setEnvironment hour 23.5`                                                                                                                                                                                   |
| `tr-cross-4`         | all of: in `z-cross-4`, flag `phase-b`                                                     | `playDialogue d-cross-4`                                                                                                                                                                                                               |
| `tr-arrive`          | all of: in `z-manhattan-landing`, objective `o-cross` active                               | `boat { leave: true }`; `setObjective o-cross complete`; `despawnGroup g-passengers`; `setEnvironment fog 5.5`; `playDialogue d-landed`; `checkpoint cp-landing`                                                                      |
| `tr-n4`              | all of: `done(d-landed)`, objective `o-cross` complete, not flag `n4-done`                 | `startChoice n-last`                                                                                                                                                                                                                   |
| (N4 `again` list)    | n/a                                                                                        | `setFlag phase-b false`; `setFlag phase-c true`; `switchRole seg-fog`; `setEnvironment fog 6.25`; `spawnGroup g-covering`; `setBehavior washington-figure goto:m-washington`; `startTimer t-last 75`; `setObjective o-last active`; `checkpoint cp-fog`; `playDialogue d-fog-stairs`; `playSound snd-voices-stairs` |
| `tr-last-boat`       | all of: flag `phase-c`, `done(d-fog-stairs)`, in `z-last-boat`, objective `o-last` active  | `cancelTimer t-last`; `setObjective o-last complete`; `boat { route: 'p-last', gear: 'rest' }`                                                                                                                                          |
| `tr-n5`              | all of: flag `phase-c`, in `z-last-n5`                                                     | `startChoice n-quiet`; the optional `playSound snd-shovels-far`                                                                                                                                                                         |
| `tr-last-end`        | all of: flag `phase-c`, in `z-short-end`, objective `o-last` complete                      | `cutscene c-end`; `endMission o-pass-full`                                                                                                                                                                                              |

`fc-swamped` and `fc-last-missed` are fail conditions (section 3.3), not triggers. The what-if endings run inside their option actions (sections 4 and 5). Every `boat` order depends on the boat's `ready` state; the host queues and replays orders that arrive before the boat chunk has loaded (`boat-link.ts`).

---

## 14. Sources used for this script

**W list: pages I opened on 2026-12-04 for this script.**

1. National Archives, "Declaration of Independence: A Transcription": https://www.archives.gov/founding-docs/declaration-transcript . V. Used for the grievance wording (a checked fragment: "the merciless Indian Savages, whose known rule of warfare"), the sentence's opening and ending, and the header "In Congress, July 4, 1776". The page tool limits quotation length, so only those fragments are checked.
2. Onondaga Nation, "A Chronology of Major Events Affecting the Onondagas Before and After the American Revolution, 1763-1832": https://onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/ . V. Used for the entries of 25 August and 10 October 1775, 6 July 1776 (Fort Pitt, neutrality) and 9 July 1776 (the reading at Bowling Green). Entries are quoted to the tool's length limit only.

**From the research docs (opened in R-10, R-24 and R-26; not reopened):** `battles/brooklyn-ferry.md` and its sources 1 to 11 (ABT Brooklyn; Johnston 1878; Johnston on the general order of 29 August; Mifflin to Heath and Washington to Hughes; Glover's boats; Encyclopedia.com; ABT, Tallmadge; the LPC 1977 report; NPS Saratoga "A Hero of 1776"; NPS Governors Island; ABT, John Glover and the Marblehead Men), `naval-war.md` 1, 3 and 5.2, `people.md` Parts 5, 6 and 11, `timeline.md` part 4 (sources 110, 111, 113 and 115), `native-nations.md` 1.1, 2.1, 2.4, 4.1 and Part 3, `maps-and-geography.md` 6.2, `uniforms-and-clothing.md` 5.5, and ADRs 0011, 0012, 0015, 0019, 0020 and 0023.

**Not opened.** The Mount Vernon encyclopedia page on Long Island (403 in R-24) and Founders Online document 03-06-02-0132 (the council of war; blank in R-24). The Ratzer plan and the 1774 Peck Slip ferry-stairs plan. Heath's *Memoirs*, Gordon's history and the Hughes memorial (read through Johnston's quotations).

Wikipedia is not used.

---

## 15. Engine features M14 needs that do not exist yet

Checked read-only against `src/missions/` (schema, registries, validator) and `src/gameplay/boat/`, `src/gameplay/mission/`, `src/gameplay/npc/` on 2026-12-04. **What exists and is enough:** the boat on a spline with gears and hold-low (`boat-sim.ts`, `boat-system.ts`); the `troop-boat-m14` profile (slow 0.7, steady 1.3, hard 2.0 m/s, 8 m by 2.2 m, four oar pairs; `boat-profiles.ts`); the `boat` action with `route`, `gear` and `leave`, the `boatLow` condition and the `boatState` event (ADR 0015); `setEnvironment` with weather and hour, which the host forwards to the boat as `boat.set weather` (`mission-host.ts`), so sight radius (clear 150, rain 40, fog 5 m), the rain factor on audible radii (0.3) and wave amplitude change with the phase (`SIGHT_RADIUS`, `audibleWeatherFactor`, `WAVE_AMPLITUDE`); `showCard`, same-role `switchRole` with a card, `spawnGroup` and `despawnGroup`, `addFlag` and `flagAtLeast`, `interact`, timers, `startChoice` inside an option's actions, `CaptionLine.to`, cutscene `cues`, and `NpcTuningDef.lantern`.

| #   | Feature M14 needs                                                                                 | What exists today                                                                                                                                       | The gap                                                                                                                                                                                        | How the script copes now                                                                                                        | Owner                |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| G1  | **Passengers and crew aboard the moving boat**                                                      | The boat seats the player and draws a hull, oars and a water plane (`boat-view.ts`, `mission-boat.ts`). Actors and groups spawn at map points                | No actor or group can ride a boat: three mates rowing and `g-passengers` seated, moving with the hull. No boarding pathing from the stairs to the boat                                         | Mates and passengers spawn at the slip and then must be attached by the engine at boarding; fallback is captions with unseen speakers, which loses the faces (ADR 0023 range rule) | gameplay-engine-lead |
| G2  | **Load capacity, freeboard and swamping**                                                          | `FREEBOARD = 0.42` is a hull-drawing constant in `boat-view.ts`; nothing reads a load                                                                    | A boat load (20, 30, 35, 40), freeboard that falls with it, wave shipping and a swamp state (a mission-visible event or a condition such as `boatLoad` or `boatSwamped`). Nothing in `schema.ts`   | N2 sets flags (`load`, `load-heavy`); the swamp is a zone check at `z-clear-slips` (`fc-swamped`). No visible waterline change   | gameplay-engine-lead |
| G3  | **Gale drag and tide**: wind, ebb and crosscurrent                                                  | `boat-sim.ts` has hold-low drift and a fixed pace per gear. No wind, tide or current. The profile table has no per-phase factor; overrides exist only through the debug `boat.set` | The sheet's phase A "hard only, 0.7 to 1.0 m/s over ground against wind and ebb" and the 0.5 to 1.0 m/s crosscurrent (BF Game numbers 4 and 8) are not modelled. `BoatOrder` can pick a profile and a gear, not a drag | Phase A is rain, sight, noise and waves only; the pull is 48 m, so the loss is small. The `sail` option's lost time is a 20 s rest gear | gameplay-engine-lead |
| G4  | **A gear or noise condition**                                                                       | `boatLow` only                                                                                                                                          | No `boatGear` / `boatNoisy` condition and no record of how long the boat ran hard. The player's own input probably overrides a data `gear` order (the boat system reads the player's seated input; unverified) | Silence is graded by the N5 choice weights and flags, not measured                                                              | engine, schema       |
| G5  | **`noticedBy` / a watcher that hears a hard pull**                                                  | `boat.noticed` is an engine bus event; `boat.watchers` is a debug command; ADR 0015 deferred `noticedBy`                                                 | Not exposed as a mission condition. Needed only if the architect wants a graded silence check; as scripted no British picket is near the ferry (G: 2 km)                                       | None needed                                                                                                                     | architect            |
| G6  | **A loading step**: a manifest, an order of boarding and an embarkation time cost                   | None                                                                                                                                                    | N1's order list and the 15 s costs are flags only; no system makes the stairs slower or faster                                                                                                | Flags (`order-kept`, `sick-first`, `broke-plan`) read by the grade; costs told by captions only                                 | engine, level        |
| G7  | **A lantern on the player's boat**: lit and dim states, a way to douse it, and light that can be seen | `hand-lantern` is in the item registry; `boat-view.ts` draws a bow lantern only on the test watch boat (an unlit sprite); `NpcTuningDef.lantern` is for NPCs | The role's lantern has no lit state, no light on the water, no "visible from afar" for watchers, and no interact-while-aboard to put it out                                                    | N5b is a choice node; the lantern is a flag. The visual is art plus engine                                                       | art, engine          |
| G8  | **Interact while aboard** (the optional men are boarded at the stairs, so not needed in v1)         | `interact` conditions target actors and markers; behaviour aboard a moving boat is untested                                                              | Unverified                                                                                                                                                                                     | All interacts are at the stairs                                                                                                 | engine               |
| G9  | **Moon and night sky**: phase, position, cloud cover                                                | `setEnvironment` takes weather and hour; `EnvironmentDef` has no moon field                                                                              | The sheet's 99 percent Moon at 28 to 40 degrees, hidden by cloud until about 23:00, needs a night-light model or a fixed night look for hours 23 to 4                                         | Phase B uses `clear` and an hour; the art director decides the night look                                                       | art, engine          |
| G10 | **Hour wrap**: a `setEnvironment` from 23.5 to 5.5                                                   | Hour is a number 0 to 24; blending behaviour across midnight is not documented                                                                           | Must pass through night, not noon (6 hours, not 18). Unverified                                                                                                                                | Test in E-06; the fallback is a hard cut at the landing                                                                          | engine               |
| G11 | **Re-boarding and leaving mid-river under a card**                                                  | ADR 0015's `boat` action: `route` boards at the route start, `leave: true` puts the player ashore at the route's end. M10 boards once                    | A second and third boarding with a new route in one mission, and `leave` at a route end that is mid-river followed at once by `switchRole`, are untested. S-42 covers the tile handoff only        | E-06 test (`boat leave`, `switchRole`, `boat route`); fallback is a route that ends at a real landing                            | engine               |
| G12 | **Ambient boats and shore crowds**                                                                  | No ambient-boat system. The crowd behaviour `crowd` exists for people                                                                                    | 6 to 10 instanced hulls on parallel splines in Beat 2, rowing men, dozens of men filing down the road, and a few faint riding lights toward the Narrows. Must stay cheap on Low                | Static hulls at the shore; the river is empty if the system is cut                                                               | engine, art          |
| G13 | **Fog tied to sight radius**                                                                        | `SIGHT_RADIUS.fog = 5` is for detection only; how the renderer's fog distance follows `weather: 'fog'` was not checked                                   | The renderer's fog distance for `fog` should read about 5 to 15 m so what the player sees matches Tallmadge's "six yards". Unverified                                                          | None                                                                                                                            | engine               |
| G14 | **An unarmed role**                                                                                 | `RoleDef.loadout` is a list; `rounds` is optional                                                                                                        | Whether a role with no musket shows no weapon view and a dead fire input is unverified (M10's Revere carries a pistol)                                                                          | Loadout is `hand-lantern` only                                                                                                  | engine               |
| G15 | **Real water for the S8 crop**                                                                      | `mission-boat.ts` draws a placeholder water plane under the route until real water (E-12)                                                                | Rain rings, wave amplitude by weather and a river shader                                                                                                                                       | Placeholder plane                                                                                                               | engine               |
| G16 | **HUD for the boat** (pace order, load, a "silence" cue)                                             | UI owns the HUD; a boat HUD for gears is not specified here                                                                                              | A pace callout and, if G2 lands, the load. Outside this doc                                                                                                                                    | None                                                                                                                            | level-ui-qa-engineer |
| G17 | **The Continental officer wardrobe and boarding poses**                                              | `civilian-gentleman` stands in                                                                                                                          | An art ask (section 11.3)                                                                                                                                                                       | Stand-in outfit                                                                                                                 | art-director         |

Cut-first if the engine is late, in order: G12 (ambient boats), G9 (the Moon model), G7 (the lantern visual, keeping N5b as captions), G2 (the load node, trim step 1), G1 (fallback to unseen crew).

---

## 16. Open questions: all resolved

The architect's rulings are in ADR 0019 (M14 script rulings, MD-14a) and the follow-ups in MD-14b.

| #   | Question | Ruling |
| --- | --- | --- |
| Q1  | **Length.** The sheet says 10 to 13 minutes. The beat table gives 14 min 24 s at steady pace only and about 11 min 51 s with hard bursts, because the one full crossing is 8 min 53 s at 1.3 m/s | **Resolved (ADR 0019).** Keep the 700 m corridor and set `targetMinutes` to `[12, 14]`; the sheet's 10 to 13 becomes 12 to 14. Trims 1 to 3 and the 600 m corridor stay as the cut plan. |
| Q2  | **The added node N2 "The load" (G)** and its swamp fail. It is not in the sheet                            | **Resolved.** N2 "The load" stays (G) and is the first trim. |
| Q3  | **Declaration note (Tier B).** Quote six words of the grievance, "the merciless Indian Savages", in limit 3, with the Haudenosaunee context? NN 2.4 left the wording G; I have now checked it against the National Archives transcript | **Resolved.** The six-word quotation, attributed to the National Archives transcript, is accepted in `limits` only. The Oriskany sentence is narrowed to the NPS Six Nations wording (10.1, 10.3). The three "wording G" flags in `native-nations.md` are cleared (MD-14b). |
| Q4  | **`stay` ashore is a pass capped at C** (`o-pass-ashore`), not a fail                                      | **Resolved.** Staying ashore at N4 is a pass capped at C. |
| Q5  | **Washington as a silhouette at the stairs (G)**, no line, named only on `c-end`                           | **Resolved.** Washington is a silhouette at the stairs with no lines. |
| Q6  | **Phase A weather: `rain` or `storm`.** `rain` is 40 m sight (the sheet's figure) and 0.12 m waves; `storm` is 30 m and 0.28 m waves | **Resolved.** The gale uses the `rain` weather phase (40 m sight), not `storm`. |
| Q7  | **Gale drag (G3).** Is wind, ebb and crosscurrent a v1 requirement?                                        | **Resolved.** Gale drag on the boat is not a v1 requirement. |
| Q8  | **Terrain crop id for S8.** I used `set-06-new-york-m1`                                                    | **Resolved.** The crop id is assigned in the M14 data task from `maps-and-geography.md` 6.2, not guessed in the script. 6.2 now says no crop coordinates exist yet (MD-14b). |
| Q9  | **Unarmed role.** The role has `hand-lantern` and no weapon                                               | **Resolved.** The weaponless role goes in engine task E-20 (after the slice). |
| Q10 | **Boat-attached mates and passengers (G1).** The faces and the boarding crowd depend on it                 | **Resolved.** Boat-attached crew and passengers, with boarding, go in E-20. Fallback if late: unseen crew with captions. |
| Q11 | **Handoffs by `boat leave`, `switchRole` and a new `boat route`** (G11)                                    | **Resolved.** A test of `boat leave`, then `switchRole`, then `boat route` goes in E-20. Fallback: a route that ends at a real landing for each jump. |
| Q12 | **Credits rows.** The M14 uses of the Onondaga chronology (the 1775 and 1776 councils, the 9 July entry), the NPS Six Nations page and the National Archives transcript are not in the "Native history sources" table | **Resolved (MD-14b).** `CREDITS.md` now carries the M14 uses: the Onondaga Nation chronology row is widened and the NPS Six Nations page has its own row, "institutional, not nation-run". The National Archives transcript is not a Native source and gets no row there. |
| Q13 | **Other docs owed an update (not mine).** `maps-and-geography.md` 6.2 (no crop coordinates yet), ADR 0012 S-60's wording (the architect said it would be updated for the 700 m corridor), and `naval-war.md` row 4 | **Resolved (MD-14b), apart from the ADR wording.** `maps-and-geography.md` 6.2 and `naval-war.md` row 4 are updated to the 700 m corridor. ADR 0012 S-60's wording stays the architect's. |

---

## 17. Data file notes (MD-14c, `src/missions/data/m14-night-crossing.ts`, 2026-12-09)

The typed file is written, validated against `A4_REGISTRIES` in `registries-a4.ts` (no errors; two accepted warnings, both "no option is marked historical", at N2 and the lantern follow-up, because no source records the load or the lantern) and covered by `tests/unit/mission-data-m14.test.ts`. It is listed in `unreleased.ts` and NOT exported from `data/index.ts` (ADR 0014). `terrain` is `set-06-new-york-m1` (the crop id Q8 left to the data task; M24 takes `m2`). Where the file differs from the script above:

1. **The lantern follow-up has three options.** The validator needs three or four options at every node. `n-lantern` gains `shade` ("Hood it with your coat and keep it low", dark, -0.75, play goes on, `o-dark` missed, new dialogue `d-shade` of two invented lines) beside `douse` and `keep`. There are 40 dialogue groups and 80 lines (script: 39 and 78). Open question 1 below.
2. **`o-dark` is completed by a trigger, not a condition.** The script's "objective `o-last` complete and no lantern lit" is true at the last stairs, before the fog choice. `o-dark` now has `failWhen` flag `lantern-lit` and no `completeWhen`; `tr-dark` completes it when the boat reaches `z-short-end` with `o-last` complete and no lantern lit, ahead of `tr-last-end` in data order.
3. **Triggers do not wait on `objective ... active`.** The runtime completes an objective before the triggers run in the same pass, so `tr-gale-end`, `tr-arrive` and `tr-last-boat` read zones, flags and `done(d-fog-stairs)` instead of `o-gale`, `o-cross` and `o-last` being active, and the `setObjective ... complete` calls in `tr-boat-1`, `tr-levy`, `tr-maryland`, `tr-maryland-sick` and `tr-last-boat` are replaced by `completeWhen` flags. Only `tr-start` reads `objective o-load active`. The four optional objectives are switched on in `tr-start` (`o-dark` with the last load), because objectives are read only while active.
4. **`washington-figure` starts hidden** (`initial: false`, ADR E-21b) and `spawnActor` brings him in at the second handoff before `goto:m-washington`, instead of idling at `m-washington-away` through Beats 1 and 2. The marker stays for the level team.
5. **Rounds.** The role carries `rounds: 0` (the script had no field); the loadout is `hand-lantern` only. The weaponless role is E-20.
6. **Handoff 2 is one shared list.** N4 `again` and its hesitate result run the same actions with a different opening caption (`d-again`, `d-again-hesitate`). `startTimer t-last 75` follows the segment card, so the 75 s start when the hold ends.
7. **`tr-maryland` also gives the sick man `follow:player`**, as `tr-maryland-sick` does, so he walks to the boat whichever way he is taken aboard.
8. **Extra markers and zone use.** `m-short-end` and `m-last-boat` are added so `o-gale` and `o-last` have a compass marker. `g-manhattan` crowds in `z-shore-west` (the script said `z-manhattan-landing`); `z-shore-east` and `z-shore-west` are drawn as rectangles (the script left them to the level team). Blockout values.
9. **Intro staging.** Bowling Green is off the crop, so shot 1 (the July still) is staged at the Manhattan shore on the west edge; art swaps in a still. Camera positions are blockout. The intro is four shots of 4, 10, 12 and 12 s (38 s).
10. **Choice prompts and the history card are new text.** The script gave speakers and cards but no prompt lines; the prompts are written from each node's source line. The History Notes card is cut to the 200-word cap (whatHappened 94 words and five `dramatized` lines, 187 in all, down from the script's 226), and `limits` has 12 items: the script's four plus the embarkation hours, the design loads, the landings, no British ship or picket, Washington's place and the last-load hour, the losses and army size, the Maryland loss and the free Black crewman. The Declaration limit gains one sentence, "No nation was contacted and none has reviewed this note", as in M13 (a denial, ADR 0011 D-14).
11. **Sound ids.** `snd-rain-river`, `snd-lap-water`, `snd-voices-stairs` and `snd-shovels-far` are added to `A4_SOUNDS`. `snd-wind-gale` is not used by any trigger and is left out; `snd-oars-water` is not played by data (the engine's stroke sound covers rowing); `snd-lantern-clink` is the M10 id.
12. **Boat profile.** No `boat` action names `profile`, so the default `skiff-m10` applies. The `troop-boat-m14` profile (8 m by 2.2 m, slow 0.7, steady 1.3, hard 2.0 m/s) is in the engine; whether the host picks it for M14 is part of E-20 (naming it from data is one line, `profile: 'troop-boat-m14'`, on the three boardings; the Lead decides, because the 12 to 14 minute budget assumes its paces).
13. **Quotations re-checked at data lock (2026-12-09).** Johnston (Internet Archive full text, chapter on the retreat): "Between seven and eight o'clock the boats were manned by Glover's and Hutchinson's men"; "the adverse wind and tide and pouring rain"; "A north-easter sprang up"; "Glover's men could do nothing with the sloops and sail-boats"; the order "to parade with their arms, accoutrements, and knapsacks"; Hitchcock's Rhode Islanders "through mud and mire and not a ray of light visible"; "direct, easy, and expeditious" (in quotation marks in Johnston, no named speaker); boats "loaded to within three inches of the water" (no quotation marks in Johnston); "as smooth as glass" (narrative, no speaker); Maj. Scammell "mistook his orders", and Mifflin's party "promptly faced about" (so "turned it back" is a paraphrase); Chambers "We kept up fires, with outposts stationed, until all the rest were over" and "General Washington" ... "saw the last over himself"; "Before seven o'clock the entire force had crossed to New York"; "One boat with four stragglers was taken by the enemy" (a footnote); Greene "it was the best effected retreat I ever read or heard of"; Washington "seemed to be everywhere during the night"; McDougall "superintended". The Tallmadge sentence ("so very dense was the atmosphere that I could scarcely discern a man at six yards' distance", 1858 memoir) was read on the American Battlefield Trust page; the NPS Six Nations page and the National Archives "merciless Indian Savages" fragment were re-read. Not re-checked: the Onondaga chronology entries (re-opened 2026-12-04 for the script), Encyclopedia.com and the LPC report. Ten lines carry `attested`.
14. **Engine needs unchanged (section 15; E-20).** Passengers and crew riding the moving boat with boarding (G1), a load and swamp state (G2), a lit lantern and a way to put it out (G7), a role with no weapon (G14) and the `boat leave` then `switchRole` then `boat route` test (G11) are E-20. Until then: the swamp is a zone check at `z-clear-slips` (`fc-swamped`), the load is flags only, the lantern is a flag and the mates and passengers are spawned at the slip. Gale drag (G3), a gear condition (G4) and the fog render distance (G13) stay as written. Two things the data adds to the E-06 and E-20 test list: the shared N4 handoff list (a `switchRole` after `say d-again`), and the hour wrap from 23.5 to 5.5 (G10).
15. **Heading and map.** The player and both segments spawn at (362, 0, 14), heading 270 (west, toward the river); the boat's three boardings are 2 to 5 m from the route starts, inside `z-boat-1` and `z-last-boat`.

16. **East shore zone clamped (2026-12-10).** `z-shore-east` ran to x 520, 20 m past the 1,000 m map edge (x 500); its east side is now x 500. `g-covering` still starts at (500, 5), on the edge.

**Questions.** None for the user. For the architect: (a) accept the added `shade` option at the lantern follow-up (the alternative is to cut `n-lantern` to a what-if at once, trim step 4, and drop the "put it out" half of the sheet); (b) decide whether the three boardings name `profile: 'troop-boat-m14'` (item 12); (c) whether `snd-wind-gale` should be a cue at all (the gale is rain and sight only today).

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N2 `thirty` and the lantern node's `douse` are now marked `historical` as the likeliest readings; the two accepted warnings are gone and a limit says no source records either. The game does not say the act happened.


**Update 2026-12-11 (MD-13).** `d-calm-load` now plays from `tr-calm-load` when `d-gale-card` is done, not in the same list as the card (the two captions ran together for 6.4 s).


**Update 2026-12-11 (MD-14).** `g-baggage` now spawns at (482.5, 19), outside the gambrel house (it was at (480, 18), 1.5 m inside it). The three endings that follow a spoken answer (`n-last` stay, `n-last` go, the lantern kept) now start their cutscene from a trigger when that answer is done (`tr-end-stay`, `tr-end-go`, `tr-end-keep`), so the captions of the answer and of the cutscene no longer stack.
