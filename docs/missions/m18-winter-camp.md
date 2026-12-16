# M18. The Winter Camp (`a5-valley-forge`): mission script

> **Status:** DATA FILE WRITTEN (MD-18c, 2026-12-09; section 17). Before that: FIRST COMPLETE PASS (MD-18a, historian-mission-designer A, 2026-12-07); quotations re-read on the live pages, CREDITS rows widened or added and the script corrected where the pages differed (MD-18b, 2026-12-08). Build-ready script in prose and tables that map one to one onto `MissionDef` (schema v3 with the ADR 0012, 0015, 0018, 0020 and 0023 additions). No data file yet: the typed file will be `src/missions/data/m18-winter-camp.ts` (a later task). Section 14 lists the engine features the script needs that do not exist yet, and section 16 the CREDITS rows (done), data notes and open questions for the architect.
> **Tier:** C for the mission, **A for the Oneida end card** (`native-nations.md` 4.1: "M18 The Winter Camp (the Oneida end card)"). The Tier A checklist is section 9.1: every Native line, the source it rests on and the CREDITS row that carries it. No nation was contacted and none has reviewed this script (ADR 0011 D-14); nothing in the game says or implies that one did.
> **Approved by:** ADR 0011 (M18 on the approved list), ADR 0019 (D-39: the Oneida appear as an end card only, the Oneida Indian Nation's account first, then the NPS dates; the architect ruling that the foraging captions say "paper"), ADR 0020 decisions 7 to 10, ADR 0022 (Native source handling), ADR 0012 and ADR 0023. Choices here never change M19.
> **Primary source:** `docs/research/battles/valley-forge.md` (cited as **VF**, by section or by source number). Other cites: **PP** = `people.md`; **TL** = `timeline.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **NN** = `native-nations.md`; **MG** = `maps-and-geography.md`; **OUT** = `campaign-outline.md`. Pages I opened on 2026-12-07 are the **W** list in section 15; everything else comes from VF, whose 25 sources are cited by number.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **V** | Exact wording (or an exact fragment) from a page I or VF opened. The row names the source                                                                            |
| **S** | Standard published wording, reported later or second-hand. Check before it goes on screen                                                                            |
| **P** | Paraphrase of something a source says happened or was said, in modern English. A quoted fragment inside a P line is exact                                            |
| **I** | Invented by me to carry documented events. The History Notes say so                                                                                                  |
| **G** | A guess about a fact (place, number, look, outfit, a drill command's wording). Not a quote. Check before art or level lock                                           |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2). **Choice tags** (H, N, B, G): **H** = the best-scoring option (schema tone `heroic`), **N** = neutral, **B** = bad (tone `dark`, play goes on), **G** = a design frame with no source behind it. An option that is also what the record shows carries `historical: true`. A *what-if* is tone `dark` plus `endMission` to a `whatif` outcome.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the park's unigrid and the Duportail plan are read; the script depends on relationships, not on exact positions.

**Wording rules (ADR 0021, ADR 0022, NN 2.1 to 2.5).**

- In the narrator's voice the dead "died" or "were killed". Contested points use neutral words ("sources differ") and name each source.
- The Oneida end card names the Oneida Indian Nation's account first and says plainly where a source differs. It uses the English nation name only (never a self-name). The words "warriors" and "Indians" appear only inside an attributed quotation in the History Notes, never in the narrator's words (NN 2.4). **No Native person speaks in this mission**, no word of a Native language is printed, no Native actor, group, costume or sound is placed, and Polly Cooper is not shown.
- The local farmers are neither villains nor victims. Hunger is shown as a hardship that officers and soldiers both reported.
- The captions say "paper" for what the army paid with (architect ruling, ADR 0019). No opened source names the instrument.

---

## Summary

- **Premise.** 23 to 28 February 1778, Valley Forge, Pennsylvania. The army has been in its log huts for two months. The mission is a non-combat week of survival and drill: the ration of flour, a farm past the line, Steuben's model company on the Grand Parade, the women's wash, and the hungry night of the 27 February storm. Nobody fires a shot.
- **Roles.** You are **a private in a Continental regiment** (composite, male, G; the regiment is left unnamed). A short **women's segment** follows **a woman with the army** (composite, a laundress, G) at the creek and the sick hut, and hands you back to the private for the night.
- **Shape.** One map (set #7, a Valley Forge window of about 0.9 km2, no second crop). Four beats and a card: the hut street and the farm (Beat 1), the drill (Beat 2), the wash (Beat 3, the segment), the hungry night (Beat 4). Then the close (`c-end`) and the **Oneida end card** (`c-oneida`), which is a cutscene, not a scene in the camp.
- **Three choice nodes** (3 options each, plus a hesitate result): foraging at the farm (N1), the drill (N2), the hungry night (N3). **Three outcomes:** one pass, one fail and one more pass (leaving in the night, capped at C).
- **Nothing here is a fight.** Alertness is 0 throughout, the player's role has no ammunition (`rounds: 0`), no enemy is placed, and no death or sickness is shown as a spectacle. The only fail condition is the player's own death, which no scripted event can cause (section 3.3).
- **Native card (Tier A).** `c-oneida`, narrator only, over landscape shots with no figure held. It gives the Oneida Indian Nation's account of Polly Cooper and the corn mission first (the walk as oral tradition, no year), then the sources that differ (the NPS Valley Forge page: 15 May 1778; the American Battlefield Trust: April; an NPS article: the winter of 1777 to 1778), then Barren Hill and the 34 who went home, then the Oneida Indian Nation, the Oneida Nation of Wisconsin and the Tuscarora Nation today. It says that this game shows no Oneida in the February camp because the sources do not agree. Section 9.1 is the line-by-line checklist.
- **Length.** 12 min 4 s on a first play by the beat table (section 2), inside the 10 to 13 band and close to the master table's 12. The mission clock (play only) is about 8 min 24 s. Section 12.1 lists the cuts.
- **Not in the mission:** a Native person on screen or speaking; Polly Cooper placed at camp in February; a February arrival for the Oneida; any hut count in a caption; "the coldest winter", "Washington's bloody footprints" and "Washington praying" (not in any opened source); Waldo's "No Meat!" and "Fire Cake" presented as February (they are 21 December, and the intro says so); a named Black soldier given invented speech; a named woman given invented speech; Washington placed or speaking in play; deaths, burials or sickness as a spectacle; punishment of a deserter; and any line that says the Quaker farmers were hostile or saintly.

## Changes from the outline sheet (OUT, M18)

The sheet is the approved plan; these differences are deliberate, and each is put to the architect in section 16.

1. **The woman with the army is a short segment, not a second whole role.** The sheet says "a Continental private ... or a woman with the army". A choice of two whole missions would double the cast, the captions and the build, so the private is the main role and the woman is a 90 s segment at the creek and the sick hut. It is the first trim after the optional lines (section 12.1) if the mission runs over; Q1 asks whether to keep it. The segment's person is a composite; Jane Norton and Mary Geyer are named in one narrator line (NPS) and not placed.
2. **The foraging choice is made at the farmer's door.** The sheet's N1 is "pay with paper / take food without pay / go hungry". The script sends the player to the farm with the sergeant's paper, so the three options are the three things a man at the door can do: offer the paper (H), take what he needs from the barn (B), or turn back (N, "go hungry"). A player who never reaches the farm cannot make the choice, so the sergeant's order makes the trip a primary objective (`o-farm`).
3. **Desertion is a historical pass.** The sheet lists "Fail: death or desertion. What-if: desert." The script made desertion the what-if; the user ruled on 2026-12-11 that the historical option always passes, so it ends the mission as a pass capped at C. Death stays as the one fail, with no scripted way to reach it (section 3.3).
4. **"Read the Oneida end card" is not an optional objective.** A cutscene cannot be skipped into an objective, and the card is Tier A and never cut. It plays after `c-end` on every pass.
5. **A fourth source on the Oneida dates.** VF and the sheet give the NPS Valley Forge page (15 May), the American Battlefield Trust (April) and the NPS Oneida article (winter). I re-opened all three on 2026-12-07 and the card names each, after the Nation's own account. The Nation's page itself says "the bitter cold winter" and gives no year, so the card says that too.
6. **Optional objectives.** The sheet's "forage; share food; help a sick neighbour" are kept as `o-forage`, `o-share` and `o-sick`. A fourth, `o-learn` (keep your place through all four commands), gives the drill a measurable "learned".
7. **The Rhode Island company is a closing caption and a background group, not a scene.** The sheet puts the Black and Native soldiers of Rhode Island in the History Notes. The NPS places them in one company under Capt. Thomas Arnold from February, so the script puts them in the closing narration (a Tier A row, section 9.1) and in a silent background group on the parade.
8. **The week is folded.** Steuben arrived on 23 February; the NPS dates the start of the drill "late February to March"; the storm is 27 February. The cards say "Late February 1778" for the parade and the wash, and the mission's end is dawn on 28 February.
9. **Length.** 12 min 4 s against the sheet's "10 to 13" and the master table's 12.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a5-valley-forge` |
| `act`, `order` | 5, 18 |
| `title` | The Winter Camp |
| Title card (built from `date`, `place`) | **VALLEY FORGE, PENNSYLVANIA, 23 FEBRUARY 1778** / *The army has been here two months.* Role line under it: *You are a private in a Continental regiment.* |
| `date` | `{ start: '1778-02-23', end: '1778-02-28', label: 'February 23, 1778' }` (Steuben's arrival; the mission ends at dawn on the 28th) |
| `place` | `{ name: 'Valley Forge', region: 'Pennsylvania', lat: 40.097, lon: -75.438 }` (a reference-site coordinate for the park, accurate to a few kilometres, so **G**) |
| `role` | `{ title: 'A private in a Continental regiment (composite)', sex: 'male', side: 'patriot', outfit: 'continental-worn', loadout: ['continental-musket', 'cartridge-box'], rounds: 0 }`. **Male, fixed**: enlisted men were men (the woman's segment is separate). **`rounds: 0` is deliberate**: the drill is dry and the mission has no enemy. The outfit and item ids are proposals (section 8; UC 5.1 for mixed clothing in 1778: blue coats are official only from 2 October 1779) |
| `targetMinutes` | `[10, 13]` |
| `map` (start stage) | `pack: 'set-07-delaware'`, `terrain: 'set-07-delaware-m3'` (ADR 0012 S-50: the crop number is confirmed by the level builder; Trenton and the Monmouth window are the other crops), `sizeMeters: [900, 1000]` (0.9 km2), `spawn: { position: (-190, 0, 35), headingDeg: 90 }`; zones, markers and paths in 1.1 and 1.2 |
| `stages` | None. One map |
| `segments` | One. **`seg-laundress`**: `role: { title: 'A woman with the army (composite)', sex: 'female', side: 'patriot', outfit: 'woman-with-army', loadout: [], rounds: 0 }`; card `date: { start: '1778-02-25', label: 'Late February 1778' }`, `place: { name: 'Valley Creek, Valley Forge', region: 'Pennsylvania' }` (the ISO date is a placeholder inside the week: no source dates the wash; the label is what the player sees); spawn (-150, 0, 128), heading 180. Card on screen: **A WOMAN WITH THE ARMY** / *Late February 1778, the creek* |
| `environment` | `{ startHour: 7.5, weather: 'overcast', season: 'winter' }`, no `timeScale`. Time moves by `setEnvironment` (section 12.2) |
| `intro` | `{ cutscene: 'c-intro', seconds: 60 }` |
| Location set | #7 Delaware Valley winter (S9), the Valley Forge Outer Line crop. Shared with M15 (Trenton) and M19 (Monmouth); the hut street, the farm and the woodlot with stumps are new to this crop |
| Sensitivity tier | C (OUT). **A for the Oneida end card** (NN 4.1): sections 9 and 9.1 |

### Weather, moon, light and season (research basis: VF "Weather, moon and light")

- **The winter as a whole.** "Neither the coldest nor the snowiest of the war" (NPS history, VF [1]); ABT: "milder than many Pennsylvania winters" (VF [4]). Repeated freezing and thawing, snow, rain and mud made it hard. Diaries: 11 January "Very snowy Day as I almost Ever Saw"; 9 February snow too deep to leave the huts; 27 February storms (VF [9][10]). Nothing in an opened source describes the sky on 23 or 25 February, so the game uses a grey, cold, damp morning with smoke over the huts and thaw mud between them (**G**). Snow on the ground is ground dressing, not weather: the engine has `snow` weather but the start is `overcast` so the sky does not snow on a mud street.
- **Sun (G, VF).** At about 40 degrees north: sunrise about 6:41 and sunset about 5:46 local mean time on 25 February (VF, my computation, not a source). On 27 February Colonel Angell wrote of rain until about noon and snow all afternoon "untill Sunsit, when it brook away and the Sun Sett Clear" (NPS February journal, re-read 2026-12-08), so the night is `clear` (the engine has no `sleet`; the cold, dark sky is G). The roof still drips: Angell wrote that his hut leaked on 11 and 27 February.
- **Moon (G).** By the mean-month count of `midnight-ride.md` the new moon fell about 27 February 1778 (error up to about 14 hours), so the night is dark. Night needs hut fires and one lantern.
- **Smoke.** Waldo complains of smoke from the hut fires (21 and 24 December, VF [8]); the huts' chimneys smoke all day. The fire cake bakes on a stone in the coals.
- **Season.** Late winter. The woods around the camp are stripped for fuel and huts (ABT, VF Terrain), so the woodlot is stumps. Fields and pastures are divided by fences and hedgerows (NPS landscape page, MG 6.3).

---

## 1.1 Map geography for the level team (all G)

**Crop.** One window of about 0.9 km2 (900 m east to west by 1,000 m north to south) on the Outer Line near the Grand Parade (VF Terrain: "one window ... on the Outer Line near the Grand Parade and a brigade street"). The content sits in a cluster about 300 m across; the rest of the window carries more brigade streets, the Outer Line earthwork on the west edge, a woodlot of stumps on the east and the creek on the south. The Schuylkill, the Potts house (Washington's headquarters) and the hospitals are off-map. **Distances are folded** so no leg takes more than about 65 s at the game's 1.5 m/s walk (G, as M12): the real farms lay at various distances and the real Grand Parade is not 110 m from a hut street (the NPS unigrid would settle this).

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| The hut street of your company (huts in two rows, stones laid between them) | street along z = 40 from x = -260 to x = -60; north row z = 18, south row z = 62 | Huts about 4.3 m by 4.9 m (14 by 16 feet, VF orders), log walls, a clay-lined fireplace and chimney at the rear, bunks inside, stones between the huts to keep men out of the mud (VF Terrain) |
| Your hut (the mess) | (-190, 18), door facing the street | `z-hut`, circle (-190, 38) r 14. Spawn (-190, 35) |
| The mess fire (outside the door) | (-182, 46) | `z-hut-fire`, circle r 5; `z-fire-place` is the same ground (the coughing man's place by the fire) |
| The issue (a clerk's hut and table) | (-140, 45) | `z-issue`, circle (-140, 52) r 8. About 50 m from the hut |
| The next hut (the hungry neighbour) | (-110, 22) | `neighbour-b` at (-106, 36) |
| The farm (a stone farmhouse, a barn, a fence and a yard) | (-230, 120) | `z-farm`, circle (-228, 112) r 14. About 96 m from the issue and 82 m from the hut. Past the Outer Line on the south-west edge (G) |
| The Grand Parade (a wide cleared field; the model company drills here) | box (-130, -70), size 220 by 90 | `z-parade`. Its near edge is about 60 m north of the street; the player marches about 110 m with the company |
| The front file of the model company | box (-150, -62), size 8 by 8 | `z-front-file` |
| The rear rank | box (-150, -48), size 24 by 6 | `z-back-rank` |
| Steuben and his aides | (-125, -78) | `steuben`, with an interpreter group of two (no lines). Seen at 25 m or more |
| The Rhode Island company (a background group on the parade's east end) | (-40, -70) | `g-ri-company`. Silent, in Continental dress |
| The wash (a creek that is half ice; a line of drying shirts) | (-150, 140), box 40 by 14 | `z-wash`. The segment spawns at (-150, 128) |
| The sick hut | (-120, 80) | `z-sick-hut`, circle r 8. A nurse (composite) stands at the door |
| The woodlot with stumps | (-330, 200) and (300, 100), boxes about 100 by 60 | Backdrop; no objective. The woods were stripped for huts and fuel |
| The Outer Line earthwork | the west edge, x = -430 | Backdrop |

**The distances.** Hut to issue about 50 m; issue to farm about 96 m; farm to hut about 82 m; hut to parade about 110 m; wash to sick hut about 67 m. At 1.5 m/s these are 33, 64, 55, 73 and 45 s.

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-start` circle (-190, 35) r 14; `z-hut`; `z-hut-fire`; `z-fire-place`; `z-issue`; `z-farm`; `z-street` box (-160, 40) size 200 by 20; `z-parade`; `z-front-file`; `z-back-rank`; `z-wash`; `z-sick-hut`.

**Markers.** `m-sgt`, `m-issue`, `m-farm`, `m-neighbour-b`, `m-parade`, `m-front-file`, `m-steuben`, `m-wash`, `m-sick-hut`, `m-mate-2`, `m-fire-place`.

**Paths.** `p-company-parade`: (-190, 38), (-170, -10), (-150, -55) (the company marches to the parade). `p-drill`: (-150, -62), (-150, -80), (-150, -62) (the model company marches out and back during the ordinary and quick steps; the player's zone stays fixed, section 14 item 2). `p-women`: (-150, 140), (-120, 100) (a laundress carries a basket).

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** New: `snd-axe-chop`, `snd-cough`, `snd-roof-drip`, `snd-creek-ice`, `snd-fife-drill`. Reused: `snd-drum-muster`, `snd-brook`, `snd-fife-cockade`. **No music through the hungry night** (`music.md`); a single drum for the drill at most.

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play, with the intro. Fixed beats use the caption lengths in section 6 (`captionDurationMs`, speed 1, rule `max(1.5, 0.6 + 0.06 x characters)`). Choice time is 10 s each. On foot the budget assumes 1.5 m/s (G); captions play while the player walks, so a beat counts the longer of the two. Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze.

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | Title card inside; `c-intro` (captions 58.1 s) | C | 60 |
| 1a | The hut street: `d-hut` (27.2 s) while the player walks 50 m to the issue | P | 35 |
| 1b | The issue: `d-ration` (26.8 s); the 96 m walk to the farm overlaps the captions | P | 70 |
| 1c | The farm: `d-farm` (12.2 s) | P | 14 |
| N1 | Foraging | Q | 10 |
| 1d | N1 result (about 12 s on average), the 82 m walk back, `d-home-fed` or `d-home-empty` (9.2 s or 8.0 s), the optional `d-share` (9.3 s) | P | 80 |
| 2a | Card (the Grand Parade, late February); the march of 110 m with the company, `d-parade` (19.6 s) | K 4, P 55 | 59 |
| 2b | The parade: `d-steuben` (20.0 s) | P | 22 |
| N2 | The drill | Q | 10 |
| 2c | N2 result (about 5 s), four commands about 12 s apart (`d-cmd-1` to `d-cmd-4`, 10.2 s of captions), `d-dr-end` (15.7 s) | P | 70 |
| 3a | Segment card (a woman with the army) | K | 4 |
| 3b | The wash: `d-wash` (31.2 s), gather the shirts (15 s), `d-wash-names` (16.8 s) over the 67 m walk, `d-wash-end` (4.1 s) | P | 90 |
| 4a | Night card (27 February); `d-night` (24.8 s) | K 4, P 28 | 32 |
| N3 | The hungry night | Q | 10 |
| 4b | N3 result (about 6 s), the coughing man (optional: `d-sick` 6.6 s and a 15 m assisted walk), `d-dawn` (6.2 s) | P | 40 |
| 5a | `c-end` (captions 43.9 s) | C | 45 |
| 5b | `c-oneida` (captions 72.7 s), the Tier A card | C | 73 |
| | **Total** | | **724 s = 12 min 4 s** |

By category: play 504 s (the hut street and the farm 199, the drill 147, the wash 90, the night 68), cutscene 178 s (`c-intro` 60, `c-end` 45, `c-oneida` 73; `c-desert` plays only on leaving), cards 12 s, choices 30 s. Cards hold the clock (S-5, S-32).

**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **504 s (8 min 24 s)**; a fast run that skips every optional is about 470 s; a replay that skips the intro is about 11 min of wall time. The 8-minute floor (ADR 0011 R-B, S-22) is measured on a first play with the intro and is met with a margin. No time metric is graded (section 7).

**Compression.** The real week ran from 23 February to the storm on the 27th, and the drill's start is "late February to March" (NPS). The game shows four moments, joined by cards, and tells the rest in captions.

### 2.2 Beats in one line each

1. **Intro.** Brandywine, Paoli and Germantown in one line, the huts, the hunger of December and February, Steuben's arrival.
2. **The hut street (Beat 1a).** The hut, the mess, a blanket for six; the sergeant sends you to the issue.
3. **The issue and the farm (Beats 1b to 1d).** Flour, no beef; the sergeant's paper; the farmer at his door (**N1**); home with food, or not.
4. **The parade (Beat 2).** The march, Steuben's model company, **N2**, four commands.
5. **The wash (Beat 3).** A woman with the army at the creek and the sick hut.
6. **The night (Beat 4).** 27 February, after the storm cleared at sunset, a leaking roof, **N3**, a coughing neighbour, dawn.
7. **The close.** The deaths of March to May, Steuben's company, the Rhode Island company; then the Oneida end card.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 60 s, `intro.seconds` = 60)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 5 | Black, then the title card | VALLEY FORGE, PENNSYLVANIA, 23 FEBRUARY 1778 / The army has been here two months. Role line: *You are a private in a Continental regiment.* | none |
| 1 | 12 | A wide grey plateau, chimney smoke from rows of log huts, Mount Joy behind | The camp from a rise; no figure close | i1, i2 |
| 2 | 11 | A hut street in mud, stones between the huts, a cook fire | Men at fires; faces turned away | i3 |
| 3 | 11 | A hut door, smoke, a man at a fire with a tin cup | A cold morning; no face held | i4 |
| 4 | 11 | A farmhouse headquarters at a distance, a rider arriving | The Potts house, far off; no face is held and nobody speaks | i5 |
| 5 | 10 | The hut street at dawn, a sergeant at the door | Cut to play at `z-start` | i6, i7 |

Control passes at `z-start` at about half past seven. Objective on screen: *Draw the mess's ration.* The intro's captions run 58.1 s.

Why these lines: the distance to Philadelphia (about 18 miles, VF [2]), Brandywine, Paoli and Germantown as one-line context (TL 5; OUT section 5 sends them to the M18 intro cards), the 19 December march in, the huts and their size, "not the coldest winter" (NPS, ABT), Waldo's two famous lines dated **21 December** (the outline's rule), the 13 February committee and Washington's 16 February letter, and Steuben's arrival on 23 February (NPS).

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 5 and `optionalTotal` is 4.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-ration` (initially active) | Draw the mess's ration | `z-issue` | Flag `ration-drawn` true (set at `tr-ration`, on `interact` with `issue-clerk`) | none |
| `o-farm` (active at `tr-ration`) | Go to the farm and bring back what you can | `z-farm`, `z-hut` | all of: flag `n1-done`, player in `z-hut` | none. The objective is the trip, not the food: a man who turns back empty-handed still comes home |
| `o-drill` (active at `tr-parade-call`) | Take your place in Steuben's drill | `z-parade` | all of: flag `drill-over`, not flag `skipped` | flag `skipped` (N2 `skip`): a failed objective, not a failed mission |
| `o-wash` (active at `tr-wash-seg`) | Take the dry shirts to the sick hut | `z-wash`, `z-sick-hut` | Flag `wash-done` true (segment role) | none |
| `o-night` (active at `tr-night`) | Get through the night with your mess | `z-hut` | Flag `dawn` true | none (N3 `slip` ends the mission as a pass before it) |

The outline's "take part in Steuben's drill" is `o-drill`; its "bring the company's mess through the week" is `o-ration`, `o-farm` and `o-night` together.

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-forage` | Bring food home from the farm | `z-hut` | all of: flag `has-food`, flag `n1-done`, player in `z-hut` | `has-food` is set by N1 `pay` or `take`. The sheet's "forage" |
| `o-share` | Share your food with the next hut | `m-neighbour-b` | Flag `shared` true | Active at `tr-ration`; interact with `neighbour-b`. The sheet's "share food". A composite (G) |
| `o-sick` | Help the coughing man to the fire | `m-mate-2`, `z-fire-place` | all of: flag `sick-helped`, actor `mate-2` in `z-fire-place` | Active at `tr-sick-on` (after N3); interact starts the assisted walk (S-20). The sheet's "help a sick neighbour". A composite (G) |
| `o-learn` | Keep your place through every command | `z-front-file` | Flag `learned` true (set when `drill-ok` reaches 4) | Reachable only from N2 `join`. The sheet's "drill learned" in a form the engine can count |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | player dead | `o-fail-killed` | You died at Valley Forge. Nearly 2,000 men did that winter, most of them of disease and most in March to May. |
| pass, cap C | N3 `slip` | `o-pass-desert` | Section 5 |

**No scripted event can cause `fc-killed`.** Alertness is 0, no enemy or hazard is placed, and the mission has no cold or hunger clock (section 14 item 15). The fail exists because the schema wants one and the sheet lists "death"; story difficulty turns it into a knock-down and recovery (ADR 0003, LC G6). **Not a fail, on purpose:** coming home empty-handed, taking food without paying, missing the drill, a slow march, a coughing man left by the door. Each costs grade, never the mission.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | The intro | The hut street, before the issue |
| `cp-farm` | The player enters `z-farm` | The farm yard, before N1 |
| `cp-parade` | The parade card | The march, before the parade |
| `cp-wash` | The switch to the woman's segment | The creek, before the wash |
| `cp-night` | The night card | The hut, before the night |

---

## 4. Choice nodes (three)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (H, N, B, G as in the legend), what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* ends the mission as a discovered branch and carries no grade. No choice changes M19. Card labels are 60 characters or fewer. `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`. **Every node is a design frame with a documented background**; the Source line of each node says what the record supports.

### N1. The farm (`n-farm`, Beat 1c, speaker `farmer`)

**Trigger:** `d-farm` done (the player is in `z-farm`). **Source:** farmers were often unpaid and unwilling to supply the army (Wayne, 26 December, VF [8]); the commissary was allowed to compel purchases in Philadelphia and Bucks counties from 12 January (VF [9]); the camp market north of the Schuylkill sold produce (VF [1]); the local people were pro-British, pro-American and religious pacifist, and Quakers, Moravians and Ephrata members often helped the sick (NPS, VF [1]). **No opened source names the instrument the army paid with or a private's payment at a farm**, so the captions say "paper" and nothing more, and no option is `historical`.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `pay` "Offer the army's paper and ask what he will sell" | **H**, heroic | `d-fa-pay` | `setFlag has-food true`; `setFlag paid true`; `setFlag n1-done true` | +1 |
| 2 | `take` "Take food from the barn and leave" | **B**, dark | `d-fa-take` | `setFlag has-food true`; `setFlag took true`; `setFlag n1-done true` (nobody is hurt and nobody confronts you) | -0.75 |
| 3 | `hungry` "Turn back and go hungry" | **N**, neutral | `d-fa-hungry` | `setFlag n1-done true` | 0 |
| Hesitate | (timer) | Neutral-bad | `d-n1-hesitate` | As option 3 (the farmer shuts the door) | -0.25 |

### N2. The drill (`n-drill`, Beat 2b, speaker `drill-sgt`)

**Trigger:** `d-steuben` done (the player is in `z-parade`). **Source:** the model company of about 100 to 120 men came from every state and the Commander in Chief's Guard and taught others; Steuben drilled the soldiers himself; his oaths, in several languages, made him liked (NPS, VF [5][13]). The three options are design frames: no source records a private choosing whether to take part.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `join` "Step into the front file of the model company" | **H**, heroic | `d-dr-join` | `setFlag in-front true`; `setBehavior g-model line-hold:m-front-file`; `startTimer t-cmd-1 5`; `setFlag n2-done true` | +1 |
| 2 | `motions` "Stand in the rear rank and go through the motions" | **N**, neutral | `d-dr-motions` | `setFlag in-back true`; `startTimer t-cmd-1 5`; `setFlag n2-done true` (the commands run and the checks are made in `z-back-rank`, so `o-drill` completes, but `o-learn` cannot) | 0 |
| 3 | `skip` "Slip away to the hut" | **B**, dark | `d-dr-skip` | `setFlag skipped true`; `setObjective o-drill failed`; `startTimer t-cmd-1 15`; `setFlag n2-done true` (the company drills without you) | -0.75 |
| Hesitate | (timer) | Neutral-bad | `d-n2-hesitate` | As option 2 (the sergeant puts you in the rear rank) | -0.25 |

### N3. The hungry night (`n-night`, Beat 4, speaker `mate-1`)

**Trigger:** `d-night` done. **Source:** one blanket for six or eight men (3 February); desertion is documented in both directions: eleven deserters came in from the British side on 30 December and a British officer in Philadelphia wrote on 2 February that "Many deserters came in to-day" (VF [8][10]). The number of American desertions is a search figure only and is not used. **No source names a soldier who traded a blanket for food**, so `trade` is flagged G in the caption itself. `slip` is the what-if and is marked `historical: true` as a kind of act the record shows, never as a verdict.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `stay` "Stay with the mess and share what is left" | **H**, heroic | `d-ni-stay` | `setFlag stayed true`; `setFlag n3-done true`; `startTimer t-night-end 50` | +1 |
| 2 | `trade` "Trade the mess's spare blanket for a loaf" | **N**, neutral, G | `d-ni-trade` | `setFlag traded true`; `setFlag n3-done true`; `startTimer t-night-end 50` | 0 |
| 3 | `slip` "Slip away toward the road" | **B, but historical** (a pass capped at C) | `d-desert` (in `c-desert`) | `cutscene c-desert`; `endMission o-pass-desert` | n/a |
| Hesitate | (timer) | Neutral-bad | `d-ni-hesitate` | As option 1 (the mess pulls you down by the fire) | -0.25 |

**Hooks, strongest first:** N3 (the hard night and the one documented act of leaving, with no punishment shown), N1 (the farmer, the paper and the barn), N2 (the drill, with Steuben).

---

## 5. Outcomes and the end-of-mission summary

Three outcomes, so the branch tracker reads "1 of 3 outcomes discovered" on a first pass. Two are passes (one capped at C: leaving in the night, which is historical and so passes by the 2026-12-11 ruling) and one is a fail. Every choice also moves the grade (section 7).

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-week` | pass | Through the Week | The mission reaches `c-oneida` with the player alive | You got your mess through a week at Valley Forge. Nearly 2,000 men died in the camp that winter, most of them after this week, and the army marched out on 19 June. | none |
| `o-fail-killed` | fail | Died at Valley Forge | `fc-killed` | You died at Valley Forge. Nearly 2,000 men did that winter, most of them of disease. | none |
| `o-pass-desert` | pass, cap C | The Road Away | N3 `slip` | You left the camp in the night. Desertion is recorded in both directions, and no source used here says what became of you. | C |

Every outcome is reachable: `o-pass-desert` by N3 `slip`, `o-fail-killed` by `fc-killed` (engine only), `o-pass-week` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `pay` | You offered the army's paper, and the farmer sold you meal and turnips. |
| N1 `take` | You took food from the barn and left without paying. |
| N1 `hungry` | You turned back and the mess went on with fire cake. |
| N1 hesitate | You froze, and the farmer shut his door. |
| N2 `join` | You stood in the front file of Steuben's model company. |
| N2 `motions` | You drilled in the rear rank. |
| N2 `skip` | You slipped away to the hut while the company drilled. |
| N2 hesitate | You froze, and the sergeant put you in the rear rank. |
| N3 `stay` | You stayed with the mess and split what was left. |
| N3 `trade` | You traded the mess's spare blanket for a loaf. |
| N3 `slip` | You left the camp in the night. |
| N3 hesitate | You stood in the leak until the mess pulled you down by the fire. |

---


## 6. Caption dialogue

Dialogue is captions only (ADR 0023). Each line has a speaker, an optional `to` (who is being addressed, so the face turns and the lip-sync targets the right head), a tone, a delivery note where it matters, a source tag and a duration. Duration is the engine's rule, `max(1.5, 0.6 + 0.06 x characters)` seconds, so the table values are a floor, not a script for the cut.

**Path column.** M = main path. B = a branch line, heard only if the player picks that option, uses an optional objective or leaves in the night.

**Tags.** V = verbatim from a source (named in the line or the History Notes); P = paraphrase of a source (a quoted fragment inside it is exact); I = invented in period register, named as invented in section 10; G = a game frame (the drill commands' wording, flagged: Steuben's 1779 text differs). **No line puts words in the mouth of Washington, Steuben or any named woman.** Steuben, Washington, Waldo, Wayne, Angell, Greene and the committee appear only as quotations or paraphrases in the narrator's voice.

**Speakers.** `narrator`, `player`, `sgt-co`, `mate-1`, `mate-2`, `mate-3`, `issue-clerk`, `farmer`, `neighbour-b`, `drill-sgt`, `woman-1`. No Native speaker has a line, and no Native word is printed.

**Counts.** 84 caption lines; 398.4 s on the main path and 124.4 s more on branches. Tags: P 27, I 47, V 6, G 4.


#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its 60 s.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | It is 23 February 1778. The army has been at Valley Forge, Pennsylvania, for two months, eighteen miles from Philadelphia, which the British hold. | neutral |  | P | 9.4 |
| 2 | M | narrator |  | In the autumn the army lost at Brandywine, was surprised at Paoli and was turned back at Germantown. | neutral |  | P | 6.6 |
| 3 | M | narrator |  | On 19 December more than 12,000 men marched in and built about 2,000 log huts, about twelve men to a hut. It was not the coldest winter of the war. Snow, thaw, mud, bare feet and too few blankets did the harm. | neutral |  | P | 13.1 |
| 4 | M | narrator |  | On 21 December the surgeon Albigence Waldo heard the cry "No Meat!" go through the camp. Asked what was for dinner, a man answered, "Nothing but Fire Cake & Water, Sir." | neutral |  | V | 10.7 |
| 5 | M | narrator |  | By 13 February a committee of Congress wrote that "Some Brigades have not tasted Flesh for four days." On 16 February Washington called the camp "little less, than a famine." | neutral |  | V | 11.0 |
| 6 | M | narrator |  | Baron von Steuben reaches the camp today. You are a private in a Continental regiment, and your mess is hungry. | neutral |  | P | 7.3 |

#### 1a The hut street (play)

**`d-hut`**. Plays at `tr-start`, when control begins. Objective `o-ration`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The hut is fourteen feet by sixteen, and about twelve men sleep in it. | neutral |  | P | 4.8 |
| 2 | M | mate-1 | player | Six of us under one blanket again. I dreamed I had a whole one. | exhausted |  | I | 4.4 |
| 3 | M | mate-3 | player | Wet rawhide round the foot. It stinks, but it keeps the ice out. | determined |  | I | 4.4 |
| 4 | M | narrator |  | On 3 February two captains wrote that their men were "Barefooted, naked and miserable," with one blanket to six or eight men. | neutral |  | V | 8.1 |
| 5 | M | sgt-co | player | Up. The issue is open at the clerk's hut. Draw our share and bring it to the fire. | determined |  | I | 5.5 |

#### 1b The issue (play)

**`d-ration`**. Plays when the player uses `issue-clerk` (`tr-ration`).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | issue-clerk | player | Flour. That is all there is today. The beef has not come. | neutral |  | I | 4.0 |
| 2 | M | player | issue-clerk | Flour for twelve men? | afraid |  | I | 1.9 |
| 3 | M | issue-clerk | player | Flour for twelve men. Make fire cake of it. | exhausted |  | I | 3.2 |
| 4 | M | sgt-co | player | That will not fill a hut. There is a farm past the line. Take this paper and see what the man will sell. | neutral |  | I | 6.8 |
| 5 | M | narrator |  | The army pays farmers in paper. On 26 December General Wayne wrote that local people were unwilling to supply the army, because they were often not paid for what was taken. | neutral |  | P | 10.9 |

#### 1c The farm (play)

**`d-farm`**. Plays when the player reaches `z-farm` (`tr-farm`). Then N1.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | farmer | player | Soldiers again. Say what you want. | neutral |  | I | 2.6 |
| 2 | M | narrator |  | The Park Service says the people of the neighbourhood were pro-British, pro-American and religious pacifist. Some sold to the army, and some did not. | neutral |  | P | 9.5 |

#### N1 result: pay with paper (`pay`)

**`d-fa-pay`**. Plays on pick. Sets `has-food`, `paid`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | player | farmer | I have the army's paper. What will you sell for it? | neutral |  | I | 3.7 |
| 2 | B | farmer | player | I have a drawer of that paper already. A sack of meal and a few turnips. No more. | neutral |  | I | 5.5 |
| 3 | B | player | farmer | It will feed the hut today. Thank you. | warm |  | I | 2.9 |

#### N1 result: take food (`take`)

**`d-fa-take`**. Plays on pick. Sets `has-food`, `took`. Nobody is hurt and nobody confronts you.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | You take a sack from the barn and leave the paper in your coat. Nobody stops you. | neutral |  | I | 5.5 |
| 2 | B | narrator |  | The sources do not say how often soldiers took food without paying. They do say farmers complained of going unpaid, and that from 12 January the commissary could compel purchases in the counties. | neutral |  | P | 12.3 |

#### N1 result: turn back (`hungry`)

**`d-fa-hungry`**. Plays on pick. No food.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | player | farmer | Never mind. We will manage. | exhausted |  | I | 2.2 |
| 2 | B | farmer | player | Then good day to you. | neutral |  | I | 1.9 |

#### N1 hesitate

**`d-n1-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | farmer | player | Well? I have work to do. | neutral |  | I | 2.0 |

#### 1d Back at the hut, with food (play)

**`d-home-fed`**. Plays when the player is back in `z-hut` with `has-food`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | mate-1 | player | Meal and turnips? Then tonight we eat something that is not fire cake. | happy |  | I | 4.8 |
| 2 | M | sgt-co | player | Good. Fall in on the parade. The Baron wants every state on it. | determined |  | I | 4.4 |

#### 1d Back at the hut, empty-handed (play)

**`d-home-empty`**. Plays when the player is back in `z-hut` without `has-food`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-1 | player | Fire cake again, then. It fills the belly for an hour. | exhausted |  | I | 3.8 |
| 2 | B | sgt-co | player | Eat and fall in. The Baron wants every state on the parade. | neutral |  | I | 4.1 |

#### 1e Sharing (optional, play)

**`d-share`**. Plays when the player uses `neighbour-b` (`tr-share`). Completes `o-share`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | neighbour-b | player | We have had nothing but water since yesterday. | exhausted |  | I | 3.4 |
| 2 | B | player | neighbour-b | Take half of this. It is not much. | warm |  | I | 2.6 |
| 3 | B | neighbour-b | player | It is more than we had. I will not forget it. | warm |  | I | 3.3 |

#### 2a The march to the parade (play)

**`d-parade`**. Plays at `tr-parade`, after the card. Objective `o-drill`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Steuben was a Prussian-trained volunteer. He wrote his drills in French at night, and his aides put them into English before morning. | neutral |  | P | 8.6 |
| 2 | M | sgt-co | player | A hundred men or so from every state, and the Baron will teach them himself. They will teach the rest. | neutral |  | I | 6.7 |
| 3 | M | mate-3 | player | They say he curses in German, and when that fails, in French. | happy |  | I | 4.3 |

#### 2b The parade (play)

**`d-steuben`**. Plays when the player reaches `z-parade` (`tr-steuben`). Then N2.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The model company has about 100 to 120 men, from every state and the Commander in Chief's Guard. The Park Service says Steuben drilled them himself. | neutral |  | P | 9.5 |
| 2 | M | narrator |  | He swore at them in several languages, the Park Service writes, and the men liked him for it. | neutral |  | P | 6.2 |
| 3 | M | drill-sgt | player | You there. The Baron wants a file of fresh men. Will you stand? | determined |  | I | 4.4 |

#### N2 result: the front file (`join`)

**`d-dr-join`**. Plays on pick. Sets `in-front`. The player moves to `z-front-file`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | drill-sgt | player | Front file. Keep your dress and keep your step. | determined |  | I | 3.4 |
| 2 | B | player | drill-sgt | I will. | determined |  | I | 1.5 |

#### N2 result: the rear rank (`motions`)

**`d-dr-motions`**. Plays on pick. Sets `in-back`. The player moves to `z-back-rank`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | drill-sgt | player | Rear rank, then. Eyes front, and do not fall asleep. | neutral |  | I | 3.7 |

#### N2 result: slip away (`skip`)

**`d-dr-skip`**. Plays on pick. Sets `skipped`; `o-drill` fails.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt-co | player | Where are you going? The Baron will want every man. | angry | shout | I | 3.7 |
| 2 | B | narrator |  | You go back to the hut while the company drills. Nobody is punished in this game for it, and the Park Service does not say what came of men who missed a drill. | neutral |  | I | 10.1 |

#### N2 hesitate

**`d-n2-hesitate`**. Plays on timeout. The sergeant puts you in the rear rank.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | drill-sgt | player | Rear rank. Move. | angry |  | I | 1.6 |

#### 2c Command 1 (play)

**`d-cmd-1`**. Plays at `tr-cmd-1`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | drill-sgt | player | Company, attention! Shoulder your firelocks! | determined | shout | G | 3.2 |

#### 2c Command 2 (play)

**`d-cmd-2`**. Plays at `tr-cmd-2`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | drill-sgt | player | Ordinary step, march! Keep your files closed! | determined | shout | G | 3.3 |

#### 2c Command 3 (play)

**`d-cmd-3`**. Plays at `tr-cmd-3`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | drill-sgt | player | Quick step, march! | determined | shout | G | 1.7 |

#### 2c Command 4 (play)

**`d-cmd-4`**. Plays at `tr-cmd-4`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | drill-sgt | player | Halt! Front! Stand easy. | determined | shout | G | 2.0 |

#### 2d The drill ends (play)

**`d-dr-end`**. Plays at `tr-drill-end`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Steuben later wrote that the army he found was "literally naked." The Park Service says it usually took two years to train a soldier, so one morning is only a start. | neutral |  | V | 10.5 |
| 2 | M | sgt-co | player | Back to the hut. Not a bad morning for a man who swears in several languages. | happy |  | I | 5.2 |

#### 3 The wash (segment `seg-laundress`)

**`d-wash`**. Plays at `tr-wash-start`, after the segment card. Objective `o-wash`. The player is a woman with the army (composite).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | About 250 to 400 women work in the camp as laundresses, nurses, bakers and sutlers. Many draw half rations. The Park Service writes that they "filled roles deemed essential to the survival of the army." | neutral |  | V | 12.7 |
| 2 | M | woman-1 | player | Forty shirts, and the creek is half ice again. | exhausted |  | I | 3.4 |
| 3 | M | player | woman-1 | Then we break the ice and begin. | determined |  | I | 2.5 |
| 4 | M | narrator |  | On 10 February General Wayne wrote that hundreds of his men were without shirts, with vermin and sickness among them. | neutral |  | P | 7.6 |
| 5 | M | woman-1 | player | Take the dry ones up the street. The sick hut wants its pile before dark. | neutral |  | I | 5.0 |

#### 3 The women (segment, plays when the shirts are gathered)

**`d-wash-names`**. Plays at `tr-wash-gathered`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Park Service names two of the women who worked here: Jane Norton, a nurse, and Mary Geyer, a laundress of the 13th Pennsylvania. | neutral |  | P | 8.5 |
| 2 | M | narrator |  | Martha Washington reached camp on the evening of 5 February. General Greene wrote, "Mrs Washington arrivd in Camp this evening." | neutral |  | V | 8.3 |

#### 3 The shirts are delivered (segment)

**`d-wash-end`**. Plays at `tr-wash-done`; the role switches back.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | woman-1 | player | That is the sick hut done. Now the next brigade's mending. | neutral |  | I | 4.1 |

#### 4 The night of the storm (play)

**`d-night`**. Plays at `tr-night`, after the card. Objective `o-night`. Then N3.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | It is the night of 27 February. The storm cleared at sunset, and Colonel Angell wrote that his hut leaked. | neutral |  | P | 7.0 |
| 2 | M | mate-1 | player | Water through the roof and nothing in the pot. This is the worst night yet. | exhausted |  | I | 5.1 |
| 3 | M | mate-2 | player | Leave me be. It is only the damp. | exhausted |  | I | 2.6 |
| 4 | M | narrator |  | In January Washington wrote that more than 2,000 men in camp needed inoculation against smallpox. A notice about it is nailed to a hut door on the street. | neutral |  | P | 9.8 |

#### N3 result: stay with the mess (`stay`)

**`d-ni-stay`**. Plays on pick. Sets `stayed`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-1 | player | Then sit by me. We split what fire cake is left, a mouthful each. | warm |  | I | 4.5 |
| 2 | B | player | mate-1 | A mouthful each. | warm |  | I | 1.6 |

#### N3 result: trade the blanket (`trade`)

**`d-ni-trade`**. Plays on pick. Sets `traded`. No source names a soldier who did this.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-3 | player | A loaf for a blanket? We will be cold, and we will eat. | neutral |  | I | 3.9 |
| 2 | B | narrator |  | No source names a soldier who traded a blanket for food. The game offers it as a hard choice, not as a record. | neutral |  | I | 7.2 |

#### N3 hesitate

**`d-ni-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-1 | player | Sit down before you fall down. | neutral |  | I | 2.4 |

#### 4b The coughing man (optional, play)

**`d-sick`**. Plays when the player uses `mate-2` (`tr-sick`). Completes `o-sick` when he is in `z-fire-place`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-2 | player | My chest is bad tonight. Do not tell the sergeant. | pain |  | I | 3.6 |
| 2 | B | player | mate-2 | Come to the fire. You can have my place. | warm |  | I | 3.0 |

#### 4c Dawn (play)

**`d-dawn`**. Plays at `tr-dawn`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | Up. The storm is past, and the drill is at nine. | neutral |  | I | 3.5 |
| 2 | M | mate-1 | player | Still twelve of us. I counted twice. | warm |  | I | 2.8 |

#### W The leaving card (cutscene `c-desert`)

**`d-desert`**. Plays in `c-desert`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | You left the camp in the night. Desertion is recorded in both directions: eleven deserters came in from the British side on 30 December, and a British officer in Philadelphia wrote on 2 February that many came in that day. | neutral |  | P | 13.9 |
| 2 | B | narrator |  | The sources used for this game give no count of American deserters, and nothing here says what became of you. | neutral |  | P | 7.1 |

#### 5 The close (cutscene `c-end`)

**`d-end`**. Plays in `c-end`. Outcome-neutral; the pass summary follows on the end screen.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Nearly 2,000 men died at Valley Forge, about two thirds of them in March, April and May, mostly of disease. The Park Service credits smallpox inoculation and sanitation rules with limiting the toll. This week came before the worst. | neutral |  | P | 14.5 |
| 2 | M | narrator |  | Steuben's model company taught the army, company by company. By spring whole brigades drilled together. | neutral |  | P | 6.8 |
| 3 | M | narrator |  | About 700 to 720 Patriots of African descent were at Valley Forge, the Park Service says. In February, Rhode Island's Black and Native soldiers were consolidated into one company under Captain Thomas Arnold. The Muster Roll Project counts at least 115 Black soldiers from Rhode Island. | neutral |  | P | 17.7 |
| 4 | M | narrator |  | On 19 June the army marched out. Nine days later it fought at Monmouth. | neutral |  | P | 4.9 |

#### 6 The Oneida (cutscene `c-oneida`, Tier A)

**`d-oneida`**. Plays in `c-oneida`, after `c-end`. Narrator only; landscape shots; no figure held. Every line is attributed to its source.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The sources tell one part of this winter differently. The Oneida Indian Nation says that, through the bitter cold winter, Polly Cooper walked hundreds of miles from Central New York to Valley Forge, on a relief mission organized by Chief Shenendoah. | neutral |  | P | 15.5 |
| 2 | M | narrator |  | The Nation says the Oneida brought hundreds of bushels of white corn. It calls the walk oral tradition and gives no year. It says she refused payment, saying helping friends in "their time of need" was her duty. | neutral |  | P | 13.3 |
| 3 | M | narrator |  | The Park Service dates the arrival of close to fifty Oneida and Tuscarora men to 15 May 1778, after Washington asked for them that spring. The American Battlefield Trust has Cooper's party leaving New York in April. | neutral |  | P | 13.5 |
| 4 | M | narrator |  | A Park Service article on the Oneida says fifty men served here in the winter of 1777 to 1778. The sources do not agree, so this game shows no Oneida in the February camp. | neutral |  | P | 10.9 |
| 5 | M | narrator |  | At Barren Hill, on 18 to 20 May, Oneida men with Lafayette delayed the British, and it is thought that six were killed. In mid-June thirty-four of the fifty went home, after threats against their families. | neutral |  | P | 12.9 |
| 6 | M | narrator |  | The Oneida Indian Nation, the Oneida Nation of Wisconsin and the Tuscarora Nation are present today. | neutral |  | P | 6.6 |


---

## 7. Grading rubric (S to D)

Pass outcomes only (leaving in the night is one, capped at C); fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one flag supplies. Written against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`). The outline's inputs are "company kept fed and well, drill learned, no theft from civilians, speed is not graded".

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 35 | Primary objectives done, out of 5 | `primaryDone / primaryTotal`. `o-drill` is failed by N2 `skip`, so that run tops out at 4 of 5 |
| `optional` | 25 | `o-forage`, `o-share`, `o-sick`, `o-learn`, out of 4 | `optionalDone / optionalTotal`. Items closed by a choice still count in the total. "Kept fed and well" is `o-forage`, `o-share` and `o-sick`; "drill learned" is `o-learn` |
| `choices` | 40 | Mean of the three nodes' `gradeWeight`, hesitations included | `choiceWeights[]`. "No theft from civilians" is N1 (`take` is -0.75); "drill" is N2; "stays with the company" is N3 |
| `time` | 0 | Not used | Speed is not graded (outline) |
| `accuracy` | 0 | Not used | Nobody fires. Not firing is never penalised, so the metric would be 15 free points |
| `stealth` | 0 | Not used | No enemy |
| `casualties` | 0 | Not used | No loss is possible: no group or actor is flagged `countsAsLoss`, and no scripted death exists |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 35 }, { metric: 'optional', weight: 25 },
    { metric: 'choices', weight: 40 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

The `choices` weight is high on purpose: with no combat, the three nodes are where the mission's conduct is measured (the outline's "no theft from civilians" and "drill learned" are choices), and a neutral run lands in the middle of B.

### 7.2 Worked examples (formulas as in `grading.ts`, computed by script)

`choices` value = (mean weight + 1) / 2 times 40; `objectives` = done / 5 times 35; `optional` = done / 4 times 25.

| Run | Primary | Optional | Choice weights (N1, N2, N3) | objectives / optional / choices | Score | Grade |
| --- | ------- | -------- | --------------------------- | ------------------------------- | ----- | ----- |
| Clean: pay, join, stay, all four optional | 5 of 5 | 4 of 4 | +1, +1, +1 | 35.0 / 25.0 / 40.0 | 100.0 | **S** |
| Pay, join, trade the blanket, three optional | 5 of 5 | 3 of 4 | +1, +1, 0 | 35.0 / 18.8 / 33.3 | 87.1 | **A** |
| Good: pay, join, stay, two optional | 5 of 5 | 2 of 4 | +1, +1, +1 | 35.0 / 12.5 / 40.0 | 87.5 | **A** |
| Ordinary: turn back, rear rank, trade, one optional | 5 of 5 | 1 of 4 | 0, 0, 0 | 35.0 / 6.3 / 20.0 | 61.3 | **B** |
| Took the food, rear rank, stayed, two optional | 5 of 5 | 2 of 4 | -0.75, 0, +1 | 35.0 / 12.5 / 21.7 | 69.2 | **B** |
| Froze at every node, no optional | 5 of 5 | 0 of 4 | -0.25, -0.25, -0.25 | 35.0 / 0.0 / 15.0 | 50.0 | **C** |
| Took the food, skipped the drill, traded, one optional | 4 of 5 | 1 of 4 | -0.75, -0.75, 0 | 28.0 / 6.3 / 10.0 | 44.3 | **C** |
| Worst: took the food, skipped, froze at the night, no optional | 4 of 5 | 0 of 4 | -0.75, -0.75, -0.25 | 28.0 / 0.0 / 8.3 | 36.3 | **D** |

All five grades are reachable. S needs the three best choices and three or more optional objectives; a player who turns back at the farm cannot reach `o-forage`, and a player who takes the rear rank cannot reach `o-learn`, so the best S run pays, joins and stays.

### 7.3 Outcome caps (schema `gradeCap`)

None. No pass has a cap (section 5).

### 7.4 Counters, flags and engine-owned values

Mission flags: `ration-drawn`, `shared`, `has-food`, `paid`, `took`, `n1-done`, `in-front`, `in-back`, `skipped`, `n2-done`, `drill-ok` (a counter, `addFlag`), `chk-1-closed` to `chk-4-closed`, `drill-over`, `learned`, `shirts-gathered`, `wash-done`, `stayed`, `traded`, `n3-done`, `sick-helped`, `dawn`. The flags `paid`, `took`, `in-front`, `in-back`, `stayed` and `traded` are informational: the choice condition reads the answer, and the flags exist so summary lines and cutscenes can branch. Timers: `t-cmd-1` to `t-cmd-4`, `t-chk-1` to `t-chk-4`, `t-drill-end`, `t-wash-start`, `t-night`, `t-night-end`. **No engine-owned flags (S-27)** and no stat is read: `losses`, `shotsFired` and `shotsHit` stay at 0. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `in-back`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

None. The mission has no live fire, no hazard and no hunger or cold clock; the player cannot be hurt. **Story:** `fc-killed` becomes a knock-down and recovery and cannot be reached by any scripted event.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `follow`, `crowd`, `line-hold`, `column-march`, `scripted`); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** matched to the art and engine registries in the data task (ADR 0012 S-25). `militia-man`, `civilian-farmer`, `civilian-artisan`, `civilian-gentleman`, `civilian-woman-working` and `cartridge-box` exist in `src/missions/data/registries.ts`; **the Continental ids, `woman-with-army` and `continental-musket` do not** (section 14, item 1). **No Native actor, group or role is in this mission, so no `camp` is set** (ADR 0020 decision 10; a Native camp only goes with `side: 'native'`). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed: Steuben is seen at 25 m or more.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---- | --------------------- | --------------- | ---- | ----- |
| `sgt-co` | A sergeant of your company | `continental-sergeant` (new; stand-in `militia-man`) | patriot | (-195, 40), 90 | `idle` | P | Composite; **essential**; unarmed. Speaks `d-hut`, `d-ration`, `d-home-*`, `d-parade`, `d-dr-skip`, `d-dr-end`, `d-dawn` |
| `mate-1` | An older soldier of your mess | `continental-private`, worn | patriot | (-183, 44), 0 | `idle` at the fire | P | Composite, invented; **essential**. Speaks `d-hut`, `d-home-*`, `d-night`, `d-ni-stay`, `d-dawn`. Speaker of N3 |
| `mate-2` | A young soldier of your mess | `continental-private`, worn | patriot | (-196, 30), 180 | `idle` in the doorway; `follow:player` on `interact` (assisted walk) | P | Composite, invented; **essential**; coughs (`snd-cough`). He is the sick neighbour of `o-sick`. **Alive at the end of every run**: no death is shown or scripted |
| `mate-3` | A soldier of your mess | `continental-private`, worn | patriot | (-178, 36), 270 | `idle` | P (a Black man, from the pool) | Composite, invented; **essential**. Speaks `d-hut`, `d-parade`, `d-ni-trade`. See section 9 |
| `issue-clerk` | A commissary clerk | `civilian-artisan` (a coat and a ledger) | patriot | (-140, 47), 180 | `idle` | P | Composite; **essential**; unarmed |
| `farmer` | A farmer of the neighbourhood | `civilian-farmer` | patriot (a civilian, no sides drawn) | (-226, 110), 90 | `idle` at the door | P | Composite, invented; **essential**; unarmed. His views are not stated: the NPS says the neighbourhood was mixed. Speaker of N1 |
| `neighbour-b` | A soldier of the next hut | `continental-private`, worn | patriot | (-106, 36), 270 | `idle` | P | Composite; **essential**. `o-share` |
| `steuben` | Baron von Steuben | `continental-officer` (stand-in `civilian-gentleman`) | patriot | (-125, -78), 180 | `idle` at the head of the model company | P (a cocked hat; no close-up) | `historicalFigure: steuben-friedrich`; **essential**; unarmed. **No speaking part.** His oaths are a narrator line (NPS paraphrase). Never mimicked with an accent |
| `drill-sgt` | A sergeant of the model company | `continental-sergeant` | patriot | (-150, -75), 180 | `idle` | P | Composite; **essential**. Speaks the commands (tag G) and `d-steuben`, `d-dr-*`. Speaker of N2 |
| `woman-1` | A laundress at the creek | `civilian-woman-working` (a gown, apron and cap) | patriot | (-146, 138), 0 | `idle` at the line; in the segment only | P | Composite; **essential**. Speaks `d-wash` and `d-wash-end` |
| `nurse` | A nurse at the sick hut | `civilian-woman-working` | patriot | (-122, 78), 0 | `idle` | P | Composite; **essential**. No lines. **Jane Norton is named in a narrator line and is not placed** |

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-hut-street` | Soldiers at their huts (14 shown) | `continental-private`, worn | none | 14 | crowd | (-160, 40), 0 | `crowd:z-street`; `npc: { troop: 'unarmed' }`; despawned at `tr-parade-call` | yes |
| `g-company` | Your company on the march (14 shown) | `continental-private`, worn | `continental-musket` | 14 | column | (-190, 40), 0 | `column-march:m-front-file` at `tr-parade-call`; `line-hold` on the parade; `npc: { troop: 'continental' }`; alertness 0 so nothing fires | no (`tr-parade-call`) |
| `g-model` | Steuben's model company (20 shown of about 100 to 120) | `continental-private`, worn | `continental-musket` | 20 | line | (-150, -62), 180 | `line-hold:m-front-file`; `column-march:p-drill` at each command; `idle` at `tr-drill-end` | no (`tr-parade-call`) |
| `g-ri-company` | The Rhode Island company (8 shown, background) | `continental-private`, worn (pool faces include Black and Native men; the same army clothes as everyone; no regalia) | `continental-musket` | 8 | line | (-40, -70), 180 | `line-hold`; silent; `npc: { troop: 'continental' }` | no (`tr-parade-call`) |
| `g-aides` | Steuben's aides and interpreter (2) | `continental-officer` | none | 2 | crowd | (-120, -80), 180 | `idle`; no lines | no (`tr-parade-call`) |
| `g-women` | Women at the wash (4 shown, with `woman-1`) | `civilian-woman-working` | none | 4 | crowd | (-150, 140), 0 | `crowd:z-wash`; `npc: { troop: 'unarmed' }`; despawned at `tr-night` | no (`tr-wash-seg`) |

- **Look.** Mixed clothing, not a uniform: blue coats are official only from 2 October 1779 (UC 5.1). The privates wear worn coats, hunting shirts, knit caps, blanket coats and rawhide moccasins on some feet (Martin made moccasins of raw cowhide, NPS footwear, VF [11]); a few men have no shoes (Stirling, about 3 December: over half the men barefoot, VF [11]). The sergeants carry a cartridge box. The women wear working gowns, aprons and caps. Steuben wears a good coat and a cocked hat; no star or medal is shown.
- **Head count.** Peak is the parade: `g-model` 20 + `g-company` 14 + `g-ri-company` 8 + `g-aides` 2 + named and composite actors about 4 = about 48. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the player stands at the model company's edge, so the nearest 20 are full-rig and the Rhode Island company is 90 m off. **The scale is about 1 in 5 for the model company and about 1 in 40 for the camp**; the History Notes say the game shows a few dozen men where there were thousands.
- **Scripted casualties.** None. Nobody is wounded or killed in this mission.

### 8.3 Props, horses and sounds

- **Props.** Log huts (14 by 16 feet) in two rows with stones between them, clay-lined chimneys and smoke; bunks inside the hut; a mess fire with a stone and a pot; the issue hut with a table and sacks of flour; an inoculation notice nailed to a hut door (no readable text); a farmhouse, a barn, a fence and a yard; a sack of meal and a few turnips; the creek with ice at the edges; a washing line and baskets of shirts; blanket rolls; the Grand Parade with a worn track; the Outer Line earthwork on the west edge; stumps in the woodlot; a tin cup and a leaking roof (a drip). No flag is carried, no star or banner is shown, and no grave or burial is shown.
- **Horses.** None. Steuben is on foot.
- **Sounds.** Section 1.2 lists the ids. No spoken voice. Axes and saws far off, the hut fires, a cough, the creek and its ice, a roof drip, a single drum and fife for the drill (G, `music.md`). No music through the hungry night.

---

## 9. Depiction and respectful-handling notes

- **No violence.** The mission has no fighting, so the Blood and Gore toggle changes nothing here. No death, burial, grave or hospital scene is shown. The coughing man lives. The drowned wagons of 27 February and the deaths of March to May are told in a card and a caption, never shown (VF "Sickness").
- **Hunger as a shared hardship.** Officers and soldiers both reported it (a congressional committee on 13 February, Washington on 16 February, two captains on 3 February). The captions use their words and do not make a villain of a clerk, a commissary or a farmer.
- **The farmers.** The NPS says the locals were "pro-British, pro-American, and religious pacifist (Quaker)" and that some were persecuted as suspected Tories (VF [1]). The farmer's caption shows both sides: he has a drawer of the army's paper and he still sells. He is not named as a Quaker and no religion is shown.
- **Taking food without paying (`take`).** The narrator says that the sources do not say how often soldiers did it, that farmers complained of going unpaid, and that the commissary could compel purchases from 12 January. No one is shown being robbed, hurt or threatened.
- **Black soldiers.** About 700 to 720 Patriots of African descent were at Valley Forge (NPS, from John U. Rees, labelled revised, VF [15]). `mate-3` is a composite Black soldier of the player's mess. He speaks three lines in the same register as every other soldier; he is **not** cast as a cook, a servant, a symbol or a rescuer, and the History Notes name real soldiers (Agrippa Hull, Salem Poor, Prince Simbo and others the NPS names) with **no invented speech**. The Rhode Island company is a silent background group and one closing caption. No enslaved person appears (D-07).
- **Native soldiers in the army's own ranks.** The NPS says the army consolidated Rhode Island's Black and Native soldiers into one company in February 1778. They are shown in the army's clothes, as soldiers, with no regalia, paint or feather (NN 2.3). Waldo's 4 January entry about a soldier thought to be dying, who died before he arrived and whom he called "an Indian" and "an excellent Soldier", is in the History Notes limits only, with the quotation marks. The Park Service names no nation for either group.
- **Women.** The NPS says the women "filled roles deemed essential to the survival of the army". The segment shows work (the wash, the shirts, the sick hut), the half ration in a caption, and nothing about Martha Washington beyond Greene's one sentence. No woman is a love interest, a victim or a decoration. Jane Norton and Mary Geyer are named in one narrator line (NPS) and not placed or given words.
- **Steuben.** A Prussian-trained volunteer who spoke little English. He is shown at a distance, speaks no line, and is never given an accent in the captions. His oaths are the NPS's paraphrase ("profanity ... in several languages"), told by the narrator as a fact the men liked.
- **Washington.** Not placed. His words reach the player only as quotations in the narrator's voice ("little less, than a famine", 16 February).
- **Desertion.** The leaving card says desertion is recorded in both directions and that no source used says what became of you. No punishment is shown or implied.
- **Native content (Tier A).** Section 9.1. In play: none. No Native person, scout, delegate or camp is placed in February, because the sources do not agree that any were there, and no source opened describes their dress (NN 2.2 gap). The card is a narrator-only cutscene over landscape shots, and every sentence is attributed to a named source. The Oneida Indian Nation's account is first. `native-nations.md` 2.4: the NPS's own words "warriors" and "Indians" appear **only inside quotation marks in the History Notes**; the narrator's own words are "Oneida and Tuscarora men" and "Oneida men". **No Native person speaks, no Native word is printed, and no line says or implies that a nation reviewed the card.**

### 9.1 The Tier A checklist (every Native line, with its source and its CREDITS row)

Checked against `native-nations.md` (Part 2 rules 1 to 10, 2.4, 2.5, Part 4) and ADR 0022. **Row names below are short forms of the rows in the "Native history sources" table of `CREDITS.md`.** MD-18b (2026-12-08) widened the rows named below and added two (the table now has 75 data rows; it had 73). Every page named below was opened again on 2026-12-08 and read from its raw text, not from a fetch summary. The wording changes that came out of the re-read follow the table.

| Key | CREDITS row (as it stands after MD-18b) |
| --- | --------------------------------------- |
| **K1** | Oneida Indian Nation, "Polly Cooper: Oneida Heroine" (nation-run; widened: the walk, the bitter cold winter, "organized by Chief Shenendoah", bushels, no year, the "duty" sentence, the shawl and bonnet, the 2005 induction) |
| **K2** | NPS Valley Forge NHP, "American Indian Allies at Valley Forge" (widened: Washington's request, "close to fifty", 15 May 1778, Barren Hill, "six Oneidas", the 34, the reason they went home, Washington's quotation, the Connecticut note) |
| **K3** | American Battlefield Trust, "Polly Cooper" (widened: April 1778, "roughly 50 warriors", baskets, Skenandoah, "few details", the shawl) |
| **K4** | NPS, "The Oneida Nation in the American Revolution" (widened: "sent 50 men", the cook sentence) |
| **K5** | NMAI, Haudenosaunee Guide for Educators, 2016 (widened: the names Oneida and Tuscarora as the guide writes them) |
| **K6** | Oneida Indian Nation, "Oneidas and the Birth of the U.S." (the Nation's own site; widened: M18 present-day line) |
| **K7** | Oneida Nation of Wisconsin, "The Weekly Historical Note: The Battle at Oriskany" (the Nation's own site, oneida-nsn.gov; widened: M18 present-day line) |
| **K8** | Tuscarora Nation, official website (MD-16b's row; widened: M18 present-day line) |
| **N1** | NPS Valley Forge NHP, "Patriots of Color at Valley Forge" (new row) |
| **N2** | NPS, "Journals of Valley Forge, January" (new row) |

**Status.** **DONE** = the row exists and its "Used in" text names this use (widened or added on 2026-12-08), and the claim was checked against the page opened on 2026-12-08. **CHANGED** = the re-read showed the script's wording was off and it was changed (see "What the re-read changed" below).

| # | Where | Native claim (exact wording or fact) | Source | Row | Status |
| - | ----- | ------------------------------------ | ------ | --- | ------ |
| 1 | `d-oneida` 1 | The Oneida Indian Nation says that, through the bitter cold winter, Polly Cooper walked hundreds of miles from Central New York to Valley Forge, on a relief mission organized by Chief Shenendoah | W2, the Nation's page: "According to oral tradition, Polly Cooper walked hundreds of miles from Central New York to Valley Forge through the bitter cold winter of a relief mission organized by Chief Shenendoah." | K1 | DONE |
| 2 | `d-oneida` 1 | "Chief Shenendoah" is the Nation's spelling of a personal name; the NPS and ABT write Skenandoah | W2; W3 ("Oneida Chief Oskanondonha, or Skenandoah") | K1, K3 | DONE. Both spellings are in the History Notes. It is a person's name, not a nation's self-name (NN 2.1) |
| 3 | `d-oneida` 2 | The Nation says the Oneida brought hundreds of bushels of white corn | W2: "The Oneidas brought hundreds of bushels of white corn to feed Gen. George Washington's starving troops." | K1 | DONE |
| 4 | `d-oneida` 2 | The Nation calls the walk oral tradition and gives no year | W2: the walk sentence opens "According to oral tradition". The page gives no year for the mission; the only year on it is 2005, a Hall of Fame induction | K1 | CHANGED ("the walk", not "this"; the page puts "oral tradition" on the walk sentence only). Row DONE |
| 5 | `d-oneida` 2 | The Nation says she refused payment, saying helping friends in "their time of need" was her duty | W2: "After the war, the Colonial Army tried to pay Polly Cooper for her service, but she refused any recompense, stating that it was her duty to help friends in their time of need." The sentence is the Nation's own telling of what she stated, after the war; it is not inside the "According to oral tradition" sentence | K1 | CHANGED (the old line had her call it a duty with no mention of payment or of the war; it now follows the page). Row DONE |
| 6 | `d-oneida` 3 | The Park Service dates the arrival of close to fifty Oneida and Tuscarora men to 15 May 1778, after Washington asked for them that spring | W1 (updated 25 March 2025): "In the spring of 1778, General George Washington asked to have a delegation of Oneida and Tuscarora warriors with his army at Valley Forge"; "Close to fifty warriors from these nations would be sent to Valley Forge. On May 15, 1778 they arrived at the encampment." A caption on the page also says "A delegation of 47 Oneida warriors arrive in May of 1778". The narrator says "men" for the page's "warriors" | K2 | DONE |
| 7 | `d-oneida` 3 | The American Battlefield Trust has Cooper's party leaving New York in April | W3: "Cooper's party began its journey from New York in April 1778, traveling hundreds of miles by foot to Pennsylvania." | K3 | DONE |
| 8 | `d-oneida` 4 | A Park Service article says fifty Oneida men served at Valley Forge in the winter of 1777 to 1778 | W4 (updated 28 July 2025): "During the winter of 1777-78, the Oneida sent 50 men to serve with Washington's army at Valley Forge" | K4 | DONE |
| 9 | `d-oneida` 4 | "The sources do not agree, so this game shows no Oneida in the February camp." | The game's own statement; it makes no claim about any nation. It rests on rows 1, 6, 7 and 8 | none | DONE (a design statement, flagged G in the History Notes) |
| 10 | `d-oneida` 5 | At Barren Hill, 18 to 20 May, Oneida men with Lafayette delayed the British and it is thought that six were killed | W1: "On May 18, they were directed to participate in a reconnaissance in force"; "The Oneida warriors ambushed some the British soldiers and provided some delaying action"; "It is thought that six Oneidas were killed during this engagement" | K2 | DONE |
| 11 | `d-oneida` 5 | In mid-June thirty-four of the fifty went home, after threats against their families | W1: "In the middle of June, thirty-four of the original fifty returned home. Their reason for their quick return was threats from the British and British American Indian Allies on their families and homes." The narrator drops who made the threats; the History Notes give the NPS wording in full, in quotation marks | K2 | DONE |
| 12 | `d-oneida` 6 | The Oneida Indian Nation, the Oneida Nation of Wisconsin and the Tuscarora Nation are present today | Each nation's own site, opened on 2026-12-08 (HTTP 200; no history is taken from them for this line): oneidaindiannation.org, oneida-nsn.gov and tuscaroranation.org (page title "Tuscarora Nation") | K6, K7, K8 | DONE (the Tuscarora line points at the Nation's own site row, K8, not at K5) |
| 13 | `d-oneida`, all | No Native person speaks; no word of a Native language is printed; no self-name on a card; no costume, paint, feather or sound; no claim that any nation reviewed the card | NN rules 6, 7, 2.3, 2.4; ADR 0011 D-14 | n/a | Passes |
| 14 | `d-end` 3 | The Park Service: the army consolidated Rhode Island's Black and Native soldiers into one company under Captain Thomas Arnold in February 1778; the Muster Roll Project counts at least 115 Black soldiers from Rhode Island | W5, "Patriots of Color at Valley Forge" (updated 7 August 2023): "Native and Black Americans already served throughout the 1st and 2d Rhode Island Regiments. Yet during the February 1778 reorganization, the Continental Army consolidated (or segregated) them into a single company commanded by Captain Thomas Arnold." and "the Valley Forge encampment included at least 115 Black soldiers from Rhode Island" | N1 | CHANGED (the page's 115 is a count of Black soldiers from Rhode Island, not of the combined company; the old line put the 115 on both groups). Row DONE. "and Native" stays: the page prints it |
| 15 | `g-ri-company` | Native men in the Rhode Island company are shown in army clothes, as soldiers, with no regalia | NN 2.2 and 2.3 | n/a | Passes |
| 16 | History Notes limit 9 | Waldo, 4 January, was called to a soldier thought to be dying, who died before he arrived, and wrote "He was an Indian" and "an excellent Soldier"; no nation is named | W6, "Journals of Valley Forge, January" (updated 29 July 2025), 4 January, diary of the surgeon Albigence Waldo: he was "call'd to relieve a Soldier tho't to be dying" who "expir'd before I reach'd the Hutt"; "He was an Indian" and "an excellent Soldier" (the page prints dashes between the phrases; they are left out here) | N2 | CHANGED ("a dying soldier" became "a soldier thought to be dying, who died before he arrived"). Row DONE. "Indian" appears only inside the quotation (NN 2.4) |
| 17 | History Notes limit 8 | Washington wrote, as the Park Service quotes him, "The Oneidas and Tuscaroras have a particular claim to attention and kindness, for their perseverance and fidelity." | W1: the same sentence, in a letter "to General Philip Schuyler" | K2 | DONE |
| 18 | History Notes limit 7 | The ABT says "Historians have uncovered few details about her life in the archival record", and that, according to oral tradition, some soldiers' wives or even Martha Washington herself gave her a black shawl. The Nation says she accepted a shawl and bonnet from Martha Washington | W3; W2: she "did accept a token of appreciation from Martha Washington", "a shawl and bonnet" | K3, K1 | CHANGED (the Nation's version of the shawl was added so the two accounts sit side by side). Rows DONE. The shawl sentences carry no dashes: the ABT's page prints dashes inside its sentence, so the limit paraphrases it and quotes only the "few details" sentence |
| 19 | Cast | No Native actor, group or role, so no `camp` is set | ADR 0020 decision 10 | n/a | Passes. If a later pass places the Oneida delegation (mid-May), the values would be `against-crown` for both Oneida and Tuscarora groups; **recommend none** |
| 20 | Intro and all other captions | Native people are not mentioned outside `c-end` line 3 and `c-oneida` except in the History Notes | n/a | n/a | Passes |

**What the re-read changed (2026-12-08, each against the raw page text).**

1. **"Duty" (Polly Cooper page).** The fetch summary said she "called helping friends in 'their time of need' her duty". The page says the Army tried to pay her after the war and she "refused any recompense, stating that it was her duty to help friends in their time of need." Caption `d-oneida` 2 now says she refused payment, saying helping friends in "their time of need" was her duty, and gives it as the Nation's telling. The "oral tradition" label is now on the walk (where the page puts it), not on the corn or the duty sentence.
2. **The 115 (Patriots of Color).** The page's "at least 115" counts Black soldiers from Rhode Island (the Valley Forge Muster Roll Project). It does not give a count for the Native men or for the combined company. Caption `d-end` 3 and limit 6 now say so. The page's own word for the February change is "consolidated (or segregated)"; the caption says "consolidated" and limit 6 gives the parenthesis.
3. **Waldo, 4 January (Journals, January).** The quoted words are right ("He was an Indian", "an excellent Soldier"). Waldo had been called to a soldier "tho't to be dying" who "expir'd before I reach'd the Hutt", so "a dying soldier" became "a soldier thought to be dying, who died before he arrived".
4. **The drowned wagons (Journals, February).** The page puts Colonel Israel Angell's entry under 27 February, and it reads "there was one Malencully Accident happen'd the night before last. Eight waggons &c horses and their Drivers was all drownd crossing Schuylkill." The accident was therefore the night before last (about 25 February), not 27 February. The `tr-night` card now says so, in Angell's attribution.
5. **The night of 27 February (Journals, February).** Angell's entry says rain until about noon, snow all afternoon "untill Sunsit, when it brook away and the Sun Sett Clear". The script had the night as rain. It is now clear after sunset (G for the dark), with the roof drip kept (Angell's hut "Leakt So bad"); the rain sound id is gone. See 1.2, 12.2 and 13.
6. **The shawl.** The Nation says Martha Washington gave her a shawl and bonnet; the ABT says some soldiers' wives or even Martha Washington herself gave a black shawl. Limit 7 now gives both.

**Where sources differ, each is named.** The Oneida timing: the Nation (a bitter cold winter, no year), the NPS Valley Forge page (15 May 1778), the ABT (leaving New York in April) and the NPS Oneida article (the winter of 1777 to 1778), all in `c-oneida` lines 1 to 4. The number: "close to fifty" and 47 (NPS Valley Forge), about 50 (ABT, NPS Oneida article), 34 of the 50 went home (NPS), in the History Notes. The corn: "hundreds of bushels" (the Nation), "hundreds of baskets" (ABT, in the limits). Her role: the Nation (relief mission, taught the soldiers, refused payment after the war) and the NPS Oneida article ("became a cook for Gen. Washington for the winter"), in the limits. Who gave the shawl: the Nation (Martha Washington) and the ABT's two possibilities, in the limits.

**What the checklist does not contain.** No Native person speaks. No Native-language word appears. No nation's self-name is on a card or in a caption. No dress detail for any Oneida or Tuscarora person. No Native actor or sound. No Native death in a scene. No line says or implies that a nation reviewed the script.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (draft; word counts are by hand, the data file gets the R-20 count)

**`whatHappened`** (99 words)

> The Continental Army, more than 12,000 men, marched into Valley Forge on 19 December 1777 and built about 2,000 log huts. It was not the coldest winter of the war. Snow, thaw, mud, hunger and bare feet did the harm, and on 13 February a committee of Congress wrote that some brigades had not tasted meat for four days. Baron von Steuben reached camp on 23 February and taught a model company, which taught others. Nearly 2,000 men died, most in March to May. The army marched out on 19 June 1778 and fought at Monmouth nine days later.

**`dramatized`** (five short lines, 78 words; with `whatHappened` 177 words, inside the 200-word target)

1. The private, his mess, the clerk, the farmer, the drill sergeant, the laundress and every line they speak are invented.
2. The week is folded: the drill began in late February or March, and the storm was on 27 February.
3. The paper, the farm and the choices are game frames. No source describes a private's payment or a blanket traded for food.
4. The drill commands are the game's words, not Steuben's.
5. Waldo's "No Meat!" and "Fire Cake" are from 21 December.

**What the sources cannot settle** (`limits`, shown under its own heading)

1. The number of huts is "more than 1,500", "2,000-odd" and "about 2,000" in different pages, and each held about twelve men by the orders of 18 December (14 by 16 feet). A search summary gives 12 by 12 feet, which the orders contradict. The game says about 2,000 and prints no hut count in a caption.
2. Nearly 2,000 men died (the Park Service), "1,700 to 2,000" (its teachers' page) or "more than 2,000" (the American Battlefield Trust). About two thirds died in March, April and May, so this week came before the worst.
3. Washington reported 2,898 men unfit for lack of shoes and clothing. The Park Service's footwear page dates the figure to 23 December and its history page to early March. The game says "in December" or says nothing.
4. The Park Service dates the start of Steuben's drill to "late February to March". "I should have been pelted" is from his letters of the 1780s, and that his oaths, in several languages, made him liked is the Park Service's paraphrase. The model company was about 100 to 120 men.
5. No opened source names the instrument the army paid farmers with, how often soldiers took food without paying, or any soldier who traded a blanket for food. The captions say "paper" and the choices are marked as game frames.
6. About 700 to 720 Patriots of African descent were at Valley Forge (the Park Service, from a 2021 presentation by John U. Rees). In February the army consolidated Rhode Island's Black and Native soldiers into one company under Captain Thomas Arnold (the page's own words are "consolidated (or segregated)"), and the Valley Forge Muster Roll Project counts at least 115 Black soldiers from Rhode Island. The page gives no count for the Native men. The Park Service names Agrippa Hull (18, from Massachusetts, at camp in December and January) and others; none speaks here.
7. Polly Cooper comes to the game as the Oneida Indian Nation tells her. The Nation's page opens the walk with "According to oral tradition" and gives no year. It says hundreds of bushels of white corn, and that after the war she refused payment, "stating that it was her duty to help friends in their time of need"; it also says she accepted a shawl and bonnet from Martha Washington. The American Battlefield Trust writes that "Historians have uncovered few details about her life in the archival record", says hundreds of baskets, and says that, according to oral tradition, some soldiers' wives or even Martha Washington herself gave her a black shawl. The Nation says she walked hundreds of miles, and the Park Service's Oneida article says she "became a cook for Gen. Washington for the winter". The Nation's page names Chief Shenendoah; the Park Service and the Trust write Skenandoah.
8. When the Oneida came is told four ways: the Nation's page says a bitter cold winter and gives no year; the Park Service's Valley Forge page says 15 May 1778 for a delegation of "close to fifty" (47 in one caption sentence); the Trust says Cooper's party left New York in April; the Park Service's Oneida article says the winter of 1777 to 1778. The Park Service quotes Washington: "The Oneidas and Tuscaroras have a particular claim to attention and kindness, for their perseverance and fidelity." About six Oneida are thought to have died at Barren Hill, and thirty-four of the fifty went home in mid-June because of "threats from the British and British American Indian Allies on their families and homes", as the page words it. This game shows no Oneida in the February camp.
9. Native men also served in the army's own ranks. On 4 January Waldo was called to a soldier thought to be dying, who died before he arrived, and wrote "He was an Indian" and "an excellent Soldier". The Park Service names Black, Pequot and mixed-heritage men in Connecticut regiments. No source opened names the nation of the man Waldo wrote about.
10. The wash and the nurse are composites. The Park Service names Jane Norton, a nurse, and Mary Geyer, a laundress of the 13th Pennsylvania, and says 250 to 400 women worked in the camp (the Trust: more than 400 women and children). The local people were mixed, and the Park Service names none.

**`sources`** (schema `SourceRef`: title and URL, all https, none Wikipedia)

| Title | URL |
| ----- | --- |
| National Park Service, Valley Forge NHP, What Happened at Valley Forge | https://www.nps.gov/vafo/learn/historyculture/valley-forge-history-and-significance.htm |
| American Battlefield Trust, Valley Forge Encampment | https://www.battlefields.org/learn/articles/valley-forge-encampment |
| American Battlefield Trust, Winter at Valley Forge | https://www.battlefields.org/learn/articles/winter-valley-forge |
| American Battlefield Trust, Albigence Waldo, "Why are we sent here to starve and Freeze?" | https://www.battlefields.org/learn/primary-sources/valley-forge-why-are-we-sent-here-starve-and-freeze |
| National Park Service, Journals of Valley Forge, December | https://www.nps.gov/articles/000/journals-of-valley-forge-dec.htm |
| National Park Service, Journals of Valley Forge, January | https://www.nps.gov/articles/000/journals-of-valley-forge-jan.htm |
| National Park Service, Journals of Valley Forge, February | https://www.nps.gov/articles/000/journals-of-valley-forge-feb.htm |
| National Park Service, Valley Forge Footwear | https://www.nps.gov/articles/000/valley-forge-footwear-3.htm |
| National Park Service, General von Steuben | https://www.nps.gov/vafo/learn/historyculture/vonsteuben.htm |
| National Park Service, The Women Present at Valley Forge | https://www.nps.gov/vafo/learn/historyculture/valleyforgewomen.htm |
| National Park Service, Patriots of Color at Valley Forge | https://www.nps.gov/vafo/learn/historyculture/patriotsofcoloratvalleyforge.htm |
| National Park Service, American Indian Allies at Valley Forge | https://www.nps.gov/vafo/learn/historyculture/americanindians.htm |
| National Park Service, The Oneida Nation in the American Revolution | https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm |
| Oneida Indian Nation, Polly Cooper: Oneida Heroine | https://www.oneidaindiannation.org/polly-cooper-oneida-heroine/ |
| American Battlefield Trust, Polly Cooper | https://www.battlefields.org/learn/biographies/polly-cooper |

The `sources` list names the Oneida Indian Nation's own page first among the Native sources. The Oneida Indian Nation, Oneida Nation of Wisconsin and Tuscarora Nation sites for the present-day line each have a CREDITS row now (section 9.1, row 12); no history is taken from them for that line, so they are not in this list. The limits block is long (about 600 words); if the architect wants it shorter, move items 1, 2, 3, 4 and 10 to the "Learn more" panel and keep items 5 to 9. **Items 6 to 9 are the Tier A notes.**

### 10.2 Honest limits (a "Learn more" panel under the card; the longer note)

| # | What the script does | Why it is a limit | Status |
| - | -------------------- | ----------------- | ------ |
| 1 | The hut is 14 by 16 feet and holds about twelve | The orders of 18 December; a 12 by 12 foot figure is a search summary; the NPS audio tour says 2 officers to 12 enlisted, ABT 8 to 12 | Range |
| 2 | "Neither the coldest nor the snowiest" | NPS and ABT; the diaries say "Very snowy" (11 Jan) and snow too deep to leave the huts (9 Feb) | Attested |
| 3 | The weather on 23 and 25 February | In no opened source; the grey, damp morning is a guess. The storm of 27 February is in the NPS February journal (rain, then snow, a clear sunset); the clear, dark night that follows is G | G |
| 4 | The foraging captions | Wayne (26 Dec) and the 12 January commissary order are the record; the farm, the farmer and the paper are the game's | G, flagged |
| 5 | Waldo's lines | The ABT quotes "Nothing but Fire Cake & Water, Sir." and the cry of "No Meat!"; they are 21 December, and the 1897 edition was not read | Attested; dated |
| 6 | Steuben's drill | The NPS gives the method (model company, night drills translated by aides) and "late February to March"; the commands in the script are the game's | S for the date; G for the words |
| 7 | The 27 February storm and the drowned wagons | Colonel Angell's entry (NPS February journal, re-read 2026-12-08): "Eight waggons &c horses and their Drivers was all drownd crossing Schuylkill", which he calls an accident of "the night before last". The card says so in his name, and nothing is shown | Attested; re-read |
| 8 | The women and the sick hut | The NPS gives the work and the rations; the hut's position, the wash and the creek are G | G |
| 9 | Black and Native soldiers | Counts and names only; the 115 is the Muster Roll Project's count of Black soldiers from Rhode Island, and no count is given for the Native men; no source opened has a word from a Black soldier at camp; Waldo's 4 January entry is the one period word about a Native soldier | Fact and a caption only |
| 10 | The Oneida | Section 9.1 and limits 7 to 9 | Attested; four accounts named |
| 11 | The ground | The NPS landscape page and the Duportail plan are not read; the street plan, the farm and the distances are G | G; unigrid asked |
| 12 | "Late February 1778" on two cards | The card's ISO date is a placeholder inside the week; no source dates the drill or the wash to a day | Range |

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Set #7 is shared with M15 and M19 (OUT section 4). All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a5-valley-forge`

| Asset | Low MB | High MB | Note |
| ----- | ------ | ------- | ---- |
| Log hut rows (walls, roof, clay chimney, bunks), stones between, the issue hut and table, sacks | 0.60 | 1.60 | The new element. One hut modelled once and instanced |
| The farm (farmhouse, barn, fence, yard, sack and turnips) | 0.40 | 1.10 | Shares fences with the Delaware Valley kit |
| Continental dress (worn coats, hunting shirts, knit caps, rawhide moccasins, blanket rolls) | 0.35 | 1.00 | Shares the Act V body family; M15 owns the first Continental outfit |
| The woman with the army (gown, apron, cap, basket) and a nurse | 0.20 | 0.60 | Reuses `civilian-woman-working` (stand-in) |
| Props (mess fire, notice, washing line, creek ice, Grand Parade track, stumps) | 0.25 | 0.70 | |
| Sounds (6 new ids, section 1.2; Low 64 kbps) | 0.15 | 0.15 | Opus mono; the same files on both tiers |
| **Total (estimate)** | **1.95** | **5.15** | Inside the ADR 0010 averages |

### 11.2 Set #7 pack share (the Valley Forge crop `m3`; not counted above)

One crop of 0.9 km2: rolling Piedmont fields divided by fences and hedgerows, a woodlot with stumps and a creek (MG 6.3). The set pack runs at its average of about 7 MB Low and 20 MB High (G), shared with Trenton and Monmouth.

### 11.3 Common pack (not counted here)

The cartridge box, the militia and civilian pools, `civilian-woman-working`, `civilian-farmer`, `civilian-artisan`, `civilian-gentleman`. The Continental outfits are in the common pack's ART-07 queue (M15).

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

1. `o-share` and `d-share` (about 9 s of captions and a 20 s walk).
2. `d-parade` line 3, Mate 3's joke (about 5 s).
3. `d-wash-names` line 2, Greene's sentence (about 7 s).
4. `d-intro` line 2, Brandywine, Paoli and Germantown (about 5 s; the context moves to the History Notes).
5. `d-fa-take` line 2 (about 12 s; it moves to the limits, where it already is).
6. The women's segment (`seg-laundress`), about 100 s with its card: the last trim, and the first the architect may choose to keep or cut (Q1).

**Never cut:** `c-oneida` (the Tier A card) and every attributed quotation in it, `c-end` line 3 (the Rhode Island company), the History Notes `limits` items 6 to 9, or any caption that attributes a quotation. These trims bring the total to about 10 min 30 s with the segment cut, inside the 10 to 13 band.

### 12.2 `setEnvironment` hours (weather as listed; the engine blends over the transition)

| Moment | Hour | Weather | Blend |
| ------ | ---- | ------- | ----- |
| Start | 7.5 | overcast | 1 s |
| `tr-parade-call` | 10.0 | overcast | 3 s |
| `tr-wash-seg` | 13.0 | overcast | 3 s |
| `tr-night` | 21.0 | clear | 4 s |
| `tr-dawn` | 6.7 | overcast | 6 s |
| `tr-end` (`c-end`) | 16.0 | overcast | 3 s |
| `tr-oneida` (`c-oneida`) | 9.0 | clear | 3 s |

### 12.3 Cutscenes

| Id | Length | Content |
| -- | ------ | ------- |
| `c-intro` | 60 s | Section 3.1 |
| `c-desert` | 22 s | A silhouette leaving the hut street along a hedgerow on a cold night; the camp's fires behind. `d-desert` (2 lines, 21.1 s of captions). What-if. No face is held, no pursuit and no punishment |
| `c-end` | 45 s | The plateau in a grey light, chimney smoke over the huts, the Grand Parade with worn files, the road out of the camp in June. `d-end` (4 lines, 43.9 s). **No figure is held and no grave, hospital or burial is shown** |
| `c-oneida` | 73 s | Landscape only: bare hills in grey light, a road through a woodlot, the Schuylkill with its ice breaking, the hut street at first light with no one in it, a green field in May. `d-oneida` (6 lines, 72.7 s). **No figure is held on any shot**, no costume, ornament or sound is shown for any Native person (NN 2.2 gap), no church, graveyard or grave (Barren Hill's burial is a caption only), and no image of Polly Cooper |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. **Alertness (ADR 0020 decision 7):** 0 throughout, so nothing fires and no group reacts to the player. Scripted deaths and wounds are not used.

| id | `when` | `do` |
| -- | ------ | ---- |
| `tr-start` | objective `o-ration` active | `checkpoint cp-start`; `setAlertness 0`; `setEnvironment weather overcast, hour 7.5, 1 s`; `showMarker m-sgt`; `playSound snd-axe-chop`; `playDialogue d-hut` |
| `tr-ration` | interact `issue-clerk` | `setFlag ration-drawn true`; `setObjective o-farm active`; `setObjective o-share active`; `showMarker m-farm`; `showMarker m-neighbour-b`; `playDialogue d-ration` |
| `tr-share` | all of: interact `neighbour-b`, flag `ration-drawn` | `setFlag shared true`; `hideMarker m-neighbour-b`; `playDialogue d-share` |
| `tr-farm` | all of: flag `ration-drawn`, inZone `z-farm` | `checkpoint cp-farm`; `playDialogue d-farm` |
| `tr-n1` | dialogue `d-farm` done | `startChoice n-farm` |
| `tr-home-fed` | all of: flag `n1-done`, flag `has-food`, inZone `z-hut` | `showMarker m-hut`; `playDialogue d-home-fed` |
| `tr-home-empty` | all of: flag `n1-done`, not flag `has-food`, inZone `z-hut` | `playDialogue d-home-empty` |
| `tr-parade-call` | any of: dialogue `d-home-fed` done, dialogue `d-home-empty` done | `despawnGroup g-hut-street`; `spawnGroup g-company`; `spawnGroup g-model`; `spawnGroup g-ri-company`; `spawnGroup g-aides`; `setEnvironment weather overcast, hour 10.0, 3 s`; `checkpoint cp-parade`; `setObjective o-drill active`; `showCard` (Grand Parade, Valley Forge; "Late February 1778"; line: "Steuben's drills began in late February or March, by the Park Service's dating. The game puts them in this week."; 4 s); then `playDialogue d-parade` |
| `tr-steuben` | inZone `z-parade` | `showMarker m-front-file`; `playDialogue d-steuben` |
| `tr-n2` | dialogue `d-steuben` done | `startChoice n-drill` |
| `tr-cmd-n` (n = 1 to 4) | timer `t-cmd-n` elapsed | `playDialogue d-cmd-n`; `playSound snd-drum-muster`; `setBehavior g-model column-march:p-drill`; `startTimer t-chk-n 6`; for n = 1 to 3 `startTimer t-cmd-(n+1) 12`; for n = 4 `startTimer t-drill-end 12`. The N2 options start `t-cmd-1` at 5 s (15 s after the skip option, which says its line first), so the commands fall at 5, 17, 29 and 41 s |
| `tr-chk-n-ok` (n = 1 to 4) | all of: timer `t-chk-n` elapsed, not flag `chk-n-closed`, any of: (all of: flag `in-front`, inZone `z-front-file`), (all of: flag `in-back`, inZone `z-back-rank`) | `addFlag drill-ok 1`; `setFlag chk-n-closed true` |
| `tr-chk-n-miss` (n = 1 to 4) | all of: timer `t-chk-n` elapsed, not flag `chk-n-closed`, not (any of: (all of: flag `in-front`, inZone `z-front-file`), (all of: flag `in-back`, inZone `z-back-rank`)) | `setFlag chk-n-closed true` (a missed check is closed, so stepping into the file later cannot earn it) |
| `tr-learned` | flag `drill-ok` at least 4 | `setFlag learned true` |
| `tr-drill-end` | timer `t-drill-end` elapsed | `setFlag drill-over true`; `setBehavior g-model idle`; `playDialogue d-dr-end`; `showMarker m-hut` |
| `tr-wash-seg` | all of: dialogue `d-dr-end` done, inZone `z-hut` | `despawnGroup g-company`; `despawnGroup g-model`; `despawnGroup g-ri-company`; `despawnGroup g-aides`; `spawnGroup g-women`; `setEnvironment weather overcast, hour 13.0, 3 s`; `checkpoint cp-wash`; `switchRole seg-laundress`; `setObjective o-wash active`; `showMarker m-wash`; `startTimer t-wash-start 1` |
| `tr-wash-start` | timer `t-wash-start` elapsed | `playDialogue d-wash`; `playSound snd-creek-ice at z-wash` |
| `tr-wash-pick` | interact `m-wash` | `setFlag shirts-gathered true`; `hideMarker m-wash`; `showMarker m-sick-hut`; `playDialogue d-wash-names` |
| `tr-wash-done` | all of: flag `shirts-gathered`, inZone `z-sick-hut` | `setFlag wash-done true`; `playDialogue d-wash-end`; `startTimer t-night 5` |
| `tr-night` | all of: timer `t-night` elapsed, dialogue `d-wash-end` done | `despawnGroup g-women`; `switchRole main`; then `showCard` (Valley Forge; "February 27, 1778, night"; line: "Colonel Angell wrote on 27 February that eight wagons, with their horses and drivers, had drowned crossing the Schuylkill the night before last."; 4 s); `setEnvironment weather clear, hour 21.0, 4 s`; `checkpoint cp-night`; `setObjective o-night active`; `playSound snd-roof-drip at z-hut`; `playDialogue d-night` |
| `tr-n3` | dialogue `d-night` done | `startChoice n-night` |
| `tr-sick-on` | flag `n3-done` | `setObjective o-sick active`; `showMarker m-mate-2`; `showMarker m-fire-place`; `playSound snd-cough at m-mate-2` |
| `tr-sick` | interact `mate-2` | `playDialogue d-sick`; `setBehavior mate-2 follow:player` |
| `tr-sick-safe` | inZone `z-fire-place` who `mate-2` | `setFlag sick-helped true`; `setBehavior mate-2 idle` |
| `tr-dawn` | timer `t-night-end` elapsed | `setFlag dawn true`; `setEnvironment weather overcast, hour 6.7, 6 s`; `playDialogue d-dawn` |
| `tr-end` | all of: flag `dawn`, dialogue `d-dawn` done | `setEnvironment weather overcast, hour 16.0, 3 s`; `cutscene c-end` |
| `tr-oneida` | dialogue `d-end` done | `setEnvironment weather clear, hour 9.0, 3 s`; `cutscene c-oneida` |
| `tr-finish` | dialogue `d-oneida` done | `endMission o-pass-week` |

The `showCard` text lines are at most 160 characters (S-32): the parade line is 116 characters and the night line 99. The leaving runs from N3's actions (section 4) and the fail from `fc-killed`. The two `tr-home-*` triggers are mutually exclusive on `has-food`.

---

## 14. Engine features M18 needs that do not exist yet

Everything below was checked against `src/` on 2026-12-07 by name; "none" means no match in `src/gameplay`, `src/render`, `src/missions` or the registries. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script.

| # | Feature | Why M18 needs it | Exists? | Priority | Fallback if late |
| - | ------- | ---------------- | ------- | -------- | ---------------- |
| 1 | **Item, outfit and character ids**: `continental-private`, `continental-sergeant`, `continental-officer`, `continental-worn`, `woman-with-army`, `continental-musket` | The cast of both roles and the three groups | None in `SLICE_*` (only `militia-man`, civilians, `redcoat-*`, `sailor`) | **Needed** (art: ART-07) | Recolors of `militia-man`, `civilian-gentleman` and `civilian-woman-working`; `militia-musket` for the drill |
| 2 | **A drill look**: a manual-of-arms loop and a rank that steps off together on `column-march:p-drill`, with the player's "keep your place" measured by a fixed zone | Beat 2 | None. There is `line-hold` and `column-march`, no drill animation and no moving player rank | Nice | The model company marches out and back; the checks are on a static zone, so "keeping step" is not measured |
| 3 | **A same-stage `switchRole` to a female segment and back** (`MAIN_ROLE` returns the private at `z-hut`, with groups despawned and spawned between) | The wash | Exists in `runtime.ts`; M15 and M17 asked for the same test (E-20) and it has not run across a same-stage segment | **Needed** (a test) | Cut the segment (the last trim); `o-wash` and its group go; the primary count becomes 4 |
| 4 | **Carrying a visible item** (a basket of shirts, a sack of meal) | `o-wash`, N1 | None; `interact` sets a flag and the level can show a prop | Nice | Flags and zones only; the prop is dressing |
| 5 | **Assisted walk** (E-08, S-20) for `mate-2` | `o-sick` | Asked in M11, M12, M15, M17 | **Needed** | The man walks beside the player |
| 6 | **A hut kit**: log hut rows with clay chimneys, bunks, stones between huts, a mud ground, a notice prop | The map | None (level and art) | **Needed** | Blocks with a log texture, a flat mud decal |
| 7 | **Thaw mud and patchy snow ground** (a wet-ground look at `overcast`) | Valley Forge in February (VF Weather) | None. `snow` weather exists, no ground cover | Nice | `overcast` and a brown mud decal |
| 8 | **Hut-fire smoke drifting along the street** | "Smoke from the hut fires" (VF) | Partial: `smoke.ts` exists | Nice | A static column of smoke at each chimney |
| 9 | **A roof drip with a sound** | Angell's leaking hut; the hungry night | None | Nice | `snd-roof-drip` only |
| 10 | **Five new sound ids** (`snd-axe-chop`, `snd-cough`, `snd-roof-drip`, `snd-creek-ice`, `snd-fife-drill`) | Section 1.2 | Five new ids | Needed (audio) | Reuse `snd-brook` for the creek and `snd-drum-muster` for the drill; the rest are ambient |
| 11 | **Pool faces including Black and Native men at about the NPS proportion** for `g-company`, `g-model`, `g-ri-company` and the mess | The 700 to 720 Patriots of African descent; Native men in the Rhode Island company | Art pool request (as ADR 0012 S-58) | **Needed** (art) | A mixed pool without the proportion; `mate-3` stays |
| 12 | **A weaponless-in-effect role**: a musket in hand and `rounds: 0` | The private | Exists: `RoleDef.rounds` of 0 passes the validator | Needed (a play check) | None needed |
| 13 | **A woman's carry pose** (a basket on the hip) and a female outfit | The segment | None (art) | **Needed** if the segment stays | A standing pose with the basket as a prop |
| 14 | **A condition pair for "in this zone at this moment"** (`tr-chk-n-ok` and `-miss`) | N2's drill checks | Works with existing conditions (section 13) | n/a | n/a |
| 15 | **A hunger or cold clock** | None needed: the sheet's "fail: death" is not scripted | None | n/a | `fc-killed` stays an engine-only fail |
| 16 | **A caption speaker with no actor** for the narrator-only cutscenes | `c-end`, `c-oneida`, `c-desert` | Exists (`narrator`) | n/a | n/a |

---

## 15. Sources used for this script

**Pages opened on 2026-12-07 (W1 to W4) and read again from their raw text on 2026-12-08 (MD-18b), with W5 to W7 first read on 2026-12-08.** Each exact sentence below was checked on the page itself, not on a fetch summary.

- **W1.** National Park Service, Valley Forge NHP, "American Indian Allies at Valley Forge" (updated 25 March 2025): https://www.nps.gov/vafo/learn/historyculture/americanindians.htm . The arrival ("On May 15, 1778 they arrived at the encampment"), "Close to fifty warriors from these nations would be sent to Valley Forge", "A delegation of 47 Oneida warriors" (a caption sentence), Washington's spring request, Barren Hill (18 to 20 May, 2,200 under Lafayette, "provided some delaying action", last across the Schuylkill, "It is thought that six Oneidas were killed", buried at St. Peter's Church Cemetery), "In the middle of June, thirty-four of the original fifty returned home", the reason ("threats from the British and British American Indian Allies on their families and homes"), and Washington's "The Oneidas and Tuscaroras have a particular claim to attention and kindness, for their perseverance and fidelity." The page does not mention Polly Cooper.
- **W2.** Oneida Indian Nation, "Polly Cooper: Oneida Heroine": https://www.oneidaindiannation.org/polly-cooper-oneida-heroine/ . "According to oral tradition, Polly Cooper walked hundreds of miles from Central New York to Valley Forge"; "through the bitter cold winter of a relief mission organized by Chief Shenendoah"; "The Oneidas brought hundreds of bushels of white corn to feed Gen. George Washington's starving troops"; "their time of need"; **no year** for the mission (the only year on the page is 2005). Also: "After the war, the Colonial Army tried to pay Polly Cooper for her service, but she refused any recompense, stating that it was her duty to help friends in their time of need. However, she did accept a token of appreciation from Martha Washington", a shawl and bonnet; "Polly Cooper taught the soldiers how to cook the corn and stayed on to help after the others departed for their homeland."
- **W3.** American Battlefield Trust, "Polly Cooper": https://www.battlefields.org/learn/biographies/polly-cooper . "Oneida Chief Oskanondonha, or Skenandoah, sent a group of warriors to join the army at Valley Forge"; "he also sent a gift of surplus corn"; "Cooper's party began its journey from New York in April 1778, traveling hundreds of miles by foot to Pennsylvania"; "some of the soldiers' wives, or even Martha Washington herself, presented Cooper with a black shawl"; "Historians have uncovered few details about her life in the archival record."
- **W4.** National Park Service, "The Oneida Nation in the American Revolution" (updated 28 July 2025): https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm . "During the winter of 1777-78, the Oneida sent 50 men to serve with Washington's army at Valley Forge." "An Oneida woman who accompanied them, known as Polly Cooper, became a cook for Gen. Washington for the winter." The 32-acre sentence is **not** used on this card (it is M16's, and historian B is checking its "by 1846" wording in MD-16b).
- **W5.** National Park Service, Valley Forge NHP, "Patriots of Color at Valley Forge" (updated 7 August 2023): https://www.nps.gov/vafo/learn/historyculture/patriotsofcoloratvalleyforge.htm . "Approximately 700 to 720 Patriots of African descent at Valley Forge, mostly in Rhode Island, Connecticut, and Massachusetts units"; "Native and Black Americans already served throughout the 1st and 2d Rhode Island Regiments. Yet during the February 1778 reorganization, the Continental Army consolidated (or segregated) them into a single company commanded by Captain Thomas Arnold"; "the Valley Forge encampment included at least 115 Black soldiers from Rhode Island" (according to the Valley Forge Muster Roll Project); Agrippa Hull "as an 18-year-old soldier from Massachusetts in December 1777 and January 1778"; the other named soldiers (Martin Black, William Condo, Nero Hawley, Agrippa Hull, William Lee, Colonel Louis, Salem Poor, Richard Rhodes, Stacey Williams, Prince Simbo); Connecticut men of Black, Pequot or combined heritage (Cash Africa, Robert Freeman and possibly others).
- **W6.** National Park Service, "Journals of Valley Forge, January" (updated 29 July 2025): https://www.nps.gov/articles/000/journals-of-valley-forge-jan.htm . 4 January, diary of the surgeon Albigence Waldo: "I was call'd to relieve a Soldier tho't to be dying", "he expir'd before I reach'd the Hutt", "He was an Indian", "an excellent Soldier" (the page prints dashes between the phrases). 22 January, George Washington to Major General William Heath: "upwards of Two thousand Men to be innoculated in Camp at this time" (the hungry-night caption).
- **W7.** National Park Service, "Journals of Valley Forge, February" (updated 25 August 2025): https://www.nps.gov/articles/000/journals-of-valley-forge-feb.htm . 27 February, diary of Colonel Israel Angell: rain until about noon, snow "untill Sunsit, when it brook away and the Sun Sett Clear", "our hutt all of a float", and "there was one Malencully Accident happen'd the night before last. Eight waggons &c horses and their Drivers was all drownd crossing Schuylkill." Also 13 February (a committee of Congress: "Some Brigades have not tasted Flesh for four days") and a letter of 16 February ("little less, than a famine in camp").
- **Tuscarora Nation, official website** (https://tuscaroranation.org): opened by MD-16b on 2026-12-07 and again on 2026-12-08 (HTTP 200, page title "Tuscarora Nation"). It is the Nation's own site, and the M18 present-day line points at its CREDITS row (K8). No history is taken from it. The Tuscarora Nation of North Carolina is a different group and is not cited.

**VF sources by number** (see `docs/research/battles/valley-forge.md`, which opened each on 2026-12-03; I opened none of these again): [1] NPS What Happened at Valley Forge; [2] ABT Valley Forge Encampment; [3] ABT Winter at Valley Forge; [4] ABT 10 Facts; [5] NPS Cell Phone Guide Transcript; [6] NPS Valley Forge by the Numbers; [7] NPS The Continental Army Arrives; [8] NPS Journals, December; [9] NPS Journals, January; [10] NPS Journals, February; [11] NPS Valley Forge Footwear; [12] NPS Christmas at Valley Forge; [13] NPS General von Steuben; [14] NPS The Women Present at Valley Forge; [15] NPS Patriots of Color at Valley Forge; [16] NPS American Indian Allies (W1 re-reads it); [17] NPS The Oneida Nation in the American Revolution (W4 re-reads part of it); [18] Oneida Indian Nation, Polly Cooper (W2 re-reads part of it); [19] ABT Polly Cooper (W3 re-reads part of it); [20] NPS Skenandoah; [21] ABT Waldo diary.

**Other research docs read:** `native-nations.md` 1.1, 2.1 to 2.5, 3.3, 4.1 and 4.2; `people.md` Part 5 (Steuben, Washington, Polly Cooper, women with the army) and Part 6; `timeline.md` Section 5 (the Valley Forge rows and the autumn 1777 rows); `weapons-and-tactics.md` 2, 4.7 and 6.1 (rows 5 and 36); `uniforms-and-clothing.md` 5.1; `maps-and-geography.md` 6.3; `campaign-outline.md` M18 and the Act V intro; `docs/decisions/0012`, `0019`, `0020`, `0022`; the M13 to M17 scripts as format models; `src/missions/schema.ts`, `grading.ts`, `validate.ts` and `data/registries.ts`.

**Facts not in the research docs (all marked G in the script):** the player's regiment and mess, the issue's contents on a given day, the farm and its position, the farmer's words, the paper's use, the drill commands' wording, the position of every zone and the distances, the creek and the sick hut, the weather on 23 and 25 February, the night's leaking roof as the player's own hut, the coughing man, the neighbour, the clear night sky, and the Rhode Island company's place on the parade. **Items still to verify before data lock (S or G):** the park's unigrid for the street plan. The four quotation checks (the "duty" sentence, the drowned wagons, Patriots of Color and Waldo's 4 January entry) and the Tuscarora Nation's own page were done on 2026-12-08 (section 9.1).

---

## 16. Data notes, CREDITS rows and open questions (for the data task, `src/missions/data/m18-winter-camp.ts`)

### 16.1 Data notes

1. **Registry.** `continental-private`, `continental-sergeant`, `continental-officer`, `continental-worn`, `woman-with-army`, `continental-musket` and the six sound ids are not in `SLICE_REGISTRIES`; the validator will reject them until they are added (section 14, items 1 and 10). **No Native id is needed**: there is no Native actor, group or role, so no `camp` and no `side: 'native'` appears (a Native camp only goes with `side: 'native'`).
2. **Actors live in one stage,** so each speaker has one id. `woman-1` and `nurse` stand at the creek and the sick hut from the start and are dressing until the segment; the farmer and the drill sergeant likewise. `spawnGroup` covers groups only, so no actor is spawned by id.
3. **Same-stage segment.** `tr-wash-seg` requires the player in `z-hut` so the main role is left at the hut, and `tr-night` relies on `switchRole main` returning the private there (section 14, item 3).
4. **`interact` on a marker.** `tr-wash-pick` interacts with `m-wash`, a marker; the validator accepts a marker or a zone (`interact` target warning otherwise).
5. **Expected validator warnings.** N1 has no `historical` option (no source records a private's payment), N2 has none (a design frame), N3 has one (`slip`). Both N1 and N2 mix tones (heroic, dark, neutral). No Native actor, group or role exists, so no camp warning arises.
6. **Cards.** The segment card's ISO date `1778-02-25` is a placeholder (section 1); the parade card repeats it. The `showCard` line is at most 160 characters.
7. **Counts.** 84 caption lines (main path 398.4 s of caption time, 124.4 s more on branches). Tags: P 27, I 47, V 6, G 4, no R.
8. **Re-read changes (MD-18b).** Three captions and one card changed after the pages were read again: `d-night` line 1 (the storm cleared at sunset), `d-end` line 3 (the 115 is Black soldiers from Rhode Island), `d-oneida` line 2 (the Nation's own "duty" sentence, after the war) and the `tr-night` card (the wagons drowned "the night before last"). `tr-night` now sets `clear` weather and plays `snd-roof-drip` only; there is no `snd-rain-hut`. Details in section 9.1.
9. **Lines kept out on purpose:** "Washington's bloody footprints", "Washington praying", "the coldest winter", a hut count in a caption, Waldo's lines as February, any speech for Steuben, Washington, Jane Norton, Mary Geyer, Agrippa Hull or any named person, a February arrival for the Oneida, Polly Cooper placed at camp, the Smithsonian headline "over 200 miles in the snow" (search-only), any Native person speaking, and any line that says the farmers were hostile or that a Black soldier cooked for the mess.

### 16.2 CREDITS rows (done in MD-18b, 2026-12-08; the Native table now has 75 data rows)

**Widened (the row existed; the M18 use was added).**

| Row | What the M18 use now names |
| --- | -------------------------- |
| Oneida Indian Nation, "Polly Cooper: Oneida Heroine" | The walk ("According to oral tradition"), "hundreds of miles", "the bitter cold winter", "organized by Chief Shenendoah", "hundreds of bushels of white corn", no year, the after-the-war "duty" sentence, the shawl and bonnet (limit 7) |
| NPS Valley Forge NHP, "American Indian Allies at Valley Forge" | Washington's spring request, "Close to fifty warriors", 15 May 1778, Barren Hill and "six Oneidas", the 34, the reason they went home, Washington's quotation (limit 8), the Connecticut note (limit 9) |
| American Battlefield Trust, "Polly Cooper" | April 1778, "few details", "roughly 50 warriors", baskets, Skenandoah, the shawl in oral tradition (limit 7) |
| NPS, "The Oneida Nation in the American Revolution" | The 50 men of the winter of 1777 to 1778 and the cook sentence (limit 7) |
| Oneida Indian Nation, "Oneidas and the Birth of the U.S." (the Nation's own site) and Oneida Nation of Wisconsin, "The Weekly Historical Note" (the Nation's own site) | "M18: the closing present-day line", no history taken for that line |
| Tuscarora Nation, official website | "M18: the closing present-day line", no history taken for that line. **This replaces the NMAI row for the Tuscarora line** (Q2) |
| NMAI, Haudenosaunee Guide for Educators, 2016 | The names Oneida and Tuscarora as the guide writes them; no self-name is printed |

**Added.**

| Source | Used in | Address |
| ------ | ------- | ------- |
| NPS Valley Forge NHP, "Patriots of Color at Valley Forge," updated 7 August 2023 (institutional, not nation-run) | `d-end` line 3 and limit 6 | https://www.nps.gov/vafo/learn/historyculture/patriotsofcoloratvalleyforge.htm |
| NPS, "Journals of Valley Forge, January," updated 29 July 2025 (institutional, not nation-run) | Limit 9 (Waldo, 4 January) and the inoculation caption | https://www.nps.gov/articles/000/journals-of-valley-forge-jan.htm |

The architect copies the new count (75) into `tests/unit/ui-front.test.ts`.

### 16.3 If a row were removed

Cuts that keep every line inside the table without that row: drop "and Native" from `d-end` line 3 and limit 6's company sentence (the page prints "Native and Black Americans"; the cut erases words the Park Service prints), drop Waldo's 4 January sentence (limit 9), drop the Washington quotation (limit 8), drop the shawl, drop "six were killed" and the reason the 34 went home from `c-oneida` line 5, and name only the Oneida Indian Nation and the Oneida Nation of Wisconsin in line 6. **Keep the rows:** each cut removes something a published source says.

### 16.4 Open questions (a recommendation in each)

- **Q1. The woman's segment.** Keep the 100 s segment (this script) or cut it and leave the women to the captions? *Recommend keeping it:* the outline names the role, 250 to 400 women are documented, and it costs one outfit, one face and one basket. It is the last trim, and a failed `switchRole` test (item 3) cuts it automatically.
- **Q2. The Tuscarora Nation.** *Resolved in MD-18b:* the Nation's own site (tuscaroranation.org) has a CREDITS row (added in MD-16b) and the M18 present-day line points at it, so the NMAI guide is no longer the source for that line. No history is taken from the site.
- **Q3. Other Oneida nations.** NN 1.1 says Oneida groups moved to Wisconsin by 1820 and Ontario in 1840 and 1845. The card names the sheet's two Oneida nations and the Tuscarora Nation. *Recommend leaving the Ontario community off the card until a row exists,* and saying in the limits (item 8) only what the NPS says.
- **Q4. "Warriors" in the narrator's mouth.** The NPS says "warriors"; the card says "men". *Recommend "men" throughout the narration* and "warriors" only in the quotations in the limits (NN 2.4).
- **Q5. Steuben on screen.** A named NPC at 25 m or more with no lines (this script), or no figure at all. *Recommend the figure,* with no unique head and no accent; the drill needs someone the company faces.
- **Q6. The Rhode Island company.** A silent background group plus one caption (this script), or a caption only. *Recommend keeping both,* provided the art pool request (item 11) lands; the caption is the load-bearing one.
- **Q7. `fc-killed`.** The fail cannot be reached by script. *Recommend keeping it* (the sheet lists "death", the schema wants a fail, and it costs nothing); no hunger or cold clock is proposed.
- **Q8. The `choices` weight of 40.** It is high because there is no combat. *Recommend keeping it:* the outline's "no theft" and "drill learned" are choices, and a neutral run lands at B (61.3).
- **Q9. The outline's 12 minutes.** The beat table gives 12 min 4 s. *Recommend leaving 12 in the master table;* the trims in 12.1 bring it to about 10 min 30 s.
- **Q10. Waldo's "an Indian" in the limits.** It is a period quotation about a Native soldier who died before the surgeon reached him, in quotation marks, with no nation named. *Recommend keeping it:* it is the one opened source that puts a Native man in the army's ranks at camp, and the rule (NN 2.4) allows the word inside an attributed quotation in a History Note.
- **Q11. Washington in play.** Not placed; his words reach the player as two quotations (13 and 16 February). *Recommend no figure,* as the sheet allows "a caption".

## 17. Data file notes and deviations (MD-18c, `src/missions/data/m18-winter-camp.ts`, 2026-12-09)

The typed file is written and validated against `M18_REGISTRIES` in the new `src/missions/data/registries-m18.ts` (no errors; two accepted warnings, `choices[0]` and `choices[1]: no option is marked historical`, because the farm and drill nodes are design frames the record does not decide). It is covered by `tests/unit/mission-data-m18.test.ts` (36 tests, including runtime playthroughs on the fake host for an S run, B and C passes, a skipped drill, the desertion what-if and a killed run). It is listed in `unreleased.ts` and not exported from `data/index.ts` (ADR 0014). Counts: 84 caption lines in 34 groups, 11 actors, 6 groups, 4 cutscenes, 5 checkpoints, 34 triggers, 9 objectives (5 primary, 4 optional), 3 nodes, 3 outcomes.

1. **No new source checks.** The data follows the script as left by MD-18b (the quotations re-read on the live pages there). Nothing was re-opened at data lock in this task; run the usual quote check before release.
2. **Segment.** `seg-laundress` is a same-stage segment (outfit `woman-with-army`, card "Late February 1778"); `tr-night` returns with `switchRole('main')`. The card's date is a placeholder ISO value (1778-02-25) used only for sorting. Whether the segment stays is script Q1.
3. **Hidden actors.** `farmer`, `steuben`, `drill-sgt`, `woman-1` and `nurse` start with `initial: false` and arrive through `spawnActor`. The farmer's side is `civilian`.
4. **`o-forage`** is switched on at `tr-ration`; the script never activated it.
5. **Drill rule.** The check counts only the front file (`IN_PLACE = all(flag('in-front'), inZone('z-front-file'))`). The script's own conditions let the rear rank reach `o-learn`, which contradicted its intent. `line-hold:m-front-file` is plain `line-hold` (that behaviour takes no argument).
6. **Sick comrade.** `o-sick` uses a `pair` assist, with `unpair` in `onComplete`.
7. **End.** One trigger runs the end sequence: environment, `c-end`, environment, `c-oneida`, `endMission`. The Native card is narrator-only.
8. **Marker.** `m-hut` was added.
9. **History Notes.** Limits are 12 (a weather and Angell item and a ground item were added; the phrase "search summary" is reworded to "online summary"), sources 18. The three nation sites (Oneida Indian Nation, Oneida Nation of Wisconsin, Tuscarora Nation) are in `sources`.
10. **Registries.** `registries-m18.ts` adds the outfit `woman-with-army` and the sounds `snd-axe-chop`, `snd-cough`, `snd-roof-drip` and `snd-creek-ice`. `snd-fife-drill` is dropped because no trigger plays it.
11. **Terrain id.** `set-07-delaware` and `set-07-delaware-m3` follow the outline's set numbering; neither is likely in `assets-src/pipelines/specs/packs.json` yet.

**Engine needs (section 14, updated, for E-20).** A weaponless role (`rounds: 0`, empty hands, no ammunition display); the same-stage `switchRole` freeze and thaw (`seg-laundress` and back to `main`); the assisted walk for the sick comrade; the hut kit and thaw mud and the `continental-worn` and `woman-with-army` outfits; a pool request for faces including Black and Native men at the Rhode Island company, as ordinary soldiers in army clothes.

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N1 `pay` and N2 `join` are now marked `historical` as the likeliest readings; the two accepted warnings are gone and a limit says no source records either. The game does not say the act happened.


**Update 2026-12-11 (MD-16).** `t-night` 3 to 5 s and, on the skip option, `t-cmd-1` 5 to 15 s.


**Update 2026-12-11 (MD-23, user ruling "historical always passes").** N3 `slip`, the historical option, now ends in a pass: `o-wi-desert` became `o-pass-desert`, capped at C. It still ends the mission with `c-desert` and now unlocks M19. The ending text is unchanged.
