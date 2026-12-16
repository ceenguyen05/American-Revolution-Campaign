# M17. Bemis Heights (`a5-bemis-heights`): mission script

> **Status:** DATA WRITTEN (MD-17c, 2026-12-09): `src/missions/data/m17-bemis-heights.ts`, listed in `unreleased.ts` and not exported from `data/index.ts` (ADR 0014). First complete script pass MD-17a, 2026-12-07. Section 17 lists the data deviations and the quote-check changes (where it differs from sections 3 to 10, the data wins); section 14 lists the engine features still needed and section 16 the earlier open questions.
> **Tier:** C for the mission, **B for the Native card** (`native-nations.md` 4.1: "the Native card of M17 (Oneida, Tuscarora and Stockbridge with Gates)"). The Tier B checklist is section 9.1. No nation was contacted and none has reviewed this script (ADR 0011 D-14).
> **Approved by:** ADR 0011 (M17 on the approved list), ADR 0019 (Act V outline decisions, including "M17 grading: steady aimed fire is graded, kills are not"), ADR 0020 decisions 7 to 10, ADR 0022 (Native source handling) and ADR 0012. Choices here never change M18.
> **Primary source:** `docs/research/battles/bemis-heights.md` (cited as **BH**, by section or source number). Other cites: **PP** = `people.md`; **TL** = `timeline.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **NN** = `native-nations.md`; **MG** = `maps-and-geography.md`; **OUT** = `campaign-outline.md`. Pages I re-opened on 2026-12-07 are the **W** list in section 15; everything else comes from BH, whose 25 sources are cited by number.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning                                                                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **V** | Exact wording (or an exact fragment) from a page I or BH opened. The row names the source                                                       |
| **S** | Standard published wording, reported later or second-hand (a memoir, a pension application, a quotation a page prints with no original named). Check before it goes on screen |
| **P** | Paraphrase of something a source says happened or was said, in modern English                                                                   |
| **I** | Invented by me to carry documented events. The History Notes say so                                                                             |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock                                                 |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2). **Choice tags** (H, N, B, G): **H** = the best-scoring option (schema tone `heroic`), **N** = neutral, **B** = bad (tone `dark`, play goes on), **G** = a design frame with no source behind it. An option that is also what the record shows carries `historical: true`. A *what-if* is tone `dark` plus `endMission` to a `whatif` outcome.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the park's contour maps are in; the script depends on relationships, not on exact positions. **Spelling:** the card says "Bemis Heights" (the outline and the American Battlefield Trust); the National Park Service writes "Bemus Heights" and the History Notes say so.

**Wording rules (ADR 0021, ADR 0022).** In the narrator's voice the dead "died" or "were killed". Contested points use neutral words ("sources differ") and name each source. The Brunswick soldiers are named as Brunswick soldiers: men hired out by their prince, not villains and not a stage fool. No Native person speaks in this mission, and no word of a Native language is printed.

---

## Summary

- **Premise.** 7 October 1777, mid-afternoon. Burgoyne's reconnaissance in force (about 1,500 to 1,700 men and ten guns) stops in the Barber wheatfields while foragers cut wheat. Gates, told they "offer you battle" (Wilkinson's memoir, S), says "order on Morgan to begin the game". Morgan's corps and Dearborn's light infantry strike the British right, Poor's brigade the left, Learned's the centre. Brig. Simon Fraser is shot in the body while rallying the right; the British break within about an hour and lose eight guns and more than 400 men. Learned's brigade, Morgan's riflemen and fresh Massachusetts regiments then go for the Breymann redoubt, held by about 200 Brunswick grenadiers, jägers and Loyalists, with two Canadian militia companies in cabins beside it. Arnold, with no command of his own, rides in and is shot in the left leg; Lt. Col. Breymann is killed. Darkness ends the fight. The British lose more than 600, the Americans about 150.
- **Roles.** You are **a rifleman of Morgan's corps** (composite, male, G). A **Brunswick segment** follows **a soldier of Breymann's detachment** (composite, G; never Breymann) at the log wall, and hands you back to the American role for the aftermath.
- **Shape.** One map (set #8, one window of about 0.92 km2, no second crop). Two beats in the American role joined by a time cut (a same-role segment `seg-redoubt`, ADR 0012 S-42): the wheatfield (Beat 1) and the redoubt (Beat 2). Then the Brunswick segment as a rewind (as M15's Hessian segment), then the return and a short aftermath (Beat 4).
- **Five choice nodes** (3 options each, plus a hesitate result): the wheat field (N1), Fraser (N2), the redoubt (N3), and in the Brunswick segment the line at the wall (N4) and the demand (N5). **Four outcomes:** one pass, one fail and two what-ifs.
- **Violence.** No branch lets the player shoot a man who is clearly giving up (D-07, ADR 0012 S-34). The Brunswick segment has no ammunition for the player and live fire off (alertness 2), so the segment is a scripted walk in which nobody is hurt by a player branch. Breymann is never placed; his death is told. Fraser falls at a distance and the result is the same whoever fires.
- **Native card (Tier B).** A narrator-only cutscene, `c-allies`, after the end summary. It says what the Park Service says and nothing more: 150 Oneida and Tuscarora joined Gates on 20 September, the Stockbridge (Mohican) were already with the army, and about 150 Fort Hunter Mohawk were with Burgoyne. No deed on 7 October is scripted for anyone, no Native figure is placed, and no Native person speaks.
- **Length.** 13 min 18 s on a first play by the beat table (section 2), inside the 12 to 15 band and close to the outline's 13. The mission clock (play only) is about 9 min 30 s. Section 12.1 lists the cuts.
- **Not in the mission:** a kill score, Timothy Murphy as the man who shoots Fraser, "Arnold led the whole victory" as fact, Arnold "formally relieved" as fact, any deed for a Native man or any Native figure, a named Black soldier, a speaking part for Gates, Morgan, Dearborn, Fraser, Arnold or Breymann beyond words a source attests (and those are narrator lines), a Brunswick soldier shot at the wall as a "trap", the Baroness Riedesel on screen, and violence against a surrendering, wounded or captive man.

## Changes from the outline sheet (OUT, M17)

The sheet is the approved plan; these differences are deliberate, and each is put to the architect in section 16.

1. **The Brunswick segment is at the redoubt only.** The sheet's node (a) puts the Brunswick soldier "in the line in the wheat" and has him fall back toward the Balcarres redoubt. The sources put Breymann's detachment in the right redoubt, and the National Park Service gives the redoubt a detailed sequence (fire, tents to reload, fire again on the demand, flight into the woods behind); BH has nothing for a Brunswick man in the wheat. The segment is therefore one place and one return, and the sheet's two Brunswick nodes become N4 (the line at the wall) and N5 (the demand).
2. **The segment is a rewind after N3, not a separate stage.** As in M15 (ADR 0019): the American role takes the assault to the log wall, the segment shows the other side from the first alarm to the flight, and the American role resumes inside the redoubt at dusk. If the same-stage `switchRole` fails its runtime test, the fallback is to end the mission on the segment, as M12 does.
3. **"Keep your rifle clean" is dropped as an optional objective.** Fouling starts after about ten shots since cleaning (WT 6.1 row 15). At the game rifle reload of 32 s (row 5) a player fires about eight shots in the whole mission, so the objective could never fail. It is replaced by `o-steady`, "Make your shots count" (three hits or more, from the `shotsHit` stat), which is the sheet's "steady aimed fire" in a form the engine can count. The sheet's "damp" is already dropped in the outline (no source describes the weather on the 7th).
4. **`o-comrade` is added** (help a wounded Brunswick comrade to the tents), so the segment has a rescue of its own, and the sheet's "carry a wounded man" is kept as `o-wounded` in the American role.
5. **Fraser's node.** The sheet marks "aim at the officer" N and "aim at the line" H. Kept. The wound is a scripted `casualty` on an `essential` actor, so the result is the same either way and the narrator says nobody knows who fired.
6. **The Native card is one cutscene, not a History Note only.** The sheet lists the scouts' card under "Cards". It is `c-allies` (50.6 s of narrator lines), Tier B, and its content is limited to the National Park Service sentences in section 9.1. The Seven Nations of Canada are kept out of the card (no source names the nations or their present-day communities) and stay in the History Notes `limits` as the Park Service's own wording.
7. **Length.** The beat table gives 13 min 18 s against the outline's 13 and the band's 12 to 15.
8. **The "Fun with them" line goes to a narrator**, as the Park Service prints it (it was said to Gates, not to the men, and no source is named for the words). Arnold speaks no line in play.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a5-bemis-heights` |
| `act`, `order` | 5, 17 |
| `title` | Bemis Heights |
| Title card (built from `date`, `place`) | **BARBER WHEATFIELDS, SARATOGA, NEW YORK, 7 OCTOBER 1777** / *Mid-afternoon*. Role line under it: *You are a rifleman of Morgan's corps.* |
| `date` | `{ start: '1777-10-07', label: 'October 7, 1777, mid-afternoon' }` (ABT "a little after 2", the NPS audio tour 2:30 to 3:30; the hour is a range, BH uncertain row 3) |
| `place` | `{ name: 'Barber wheatfields, Saratoga', region: 'New York' }`. No `lat` or `lon`: MG 6.4 gives crops by area only |
| `role` | `{ title: "A rifleman of Morgan's corps (composite)", sex: 'male', side: 'patriot', outfit: 'hunting-shirt', loadout: ['long-rifle', 'powder-horn'], rounds: 24 }`. **Male, fixed**: the corps was a body of men. **24 balls** is G (no source gives a rifleman's count; a rifle fires about eight shots in this mission). The outfit and item ids are proposals (section 8; UC 5.1 for the hunting shirt) |
| `targetMinutes` | `[12, 15]` |
| `map` (start stage) | `pack: 'set-08-saratoga'`, `terrain: 'set-08-saratoga-m1'` (ADR 0012 S-50: crop number confirmed by the level builder), `sizeMeters: [800, 1150]` (0.92 km2), `spawn: { position: (-230, 0, 330), headingDeg: 50 }`; zones, markers and paths in 1.1 and 1.2 |
| `stages` | None. One map |
| `segments` | Two. **`seg-redoubt`**, same role as the main role (a same-role `switchRole` repositions the player and shows the card, ADR 0012 S-42): spawn (-140, 0, -290), heading 10; card `date: { start: '1777-10-07', label: 'October 7, 1777, about five o\'clock' }`, `place: { name: 'Breymann redoubt, Saratoga', region: 'New York' }`. **`seg-brunswick`**: `role: { title: "A soldier of Breymann's detachment (composite)", sex: 'male', side: 'hessian', outfit: 'brunswick-grenadier', loadout: ['brunswick-musket', 'cartridge-box', 'bayonet'], rounds: 0 }`; card `date: { start: '1777-10-07', label: 'October 7, 1777, about half past five' }`, `place: { name: 'Breymann redoubt, Saratoga', region: 'New York' }`; spawn (-62, 0, -438), heading 180. Card on screen: **A BRUNSWICK SOLDIER** / *Breymann redoubt, about half past five*. `side: 'hessian'` is the engine's tag for German auxiliaries on the Crown's side; the men are from Brunswick, not Hesse, and every caption and card says Brunswick. **`rounds: 0` is deliberate**: it keeps the segment a scripted walk (section 9). The unit is G: no source puts the player's man in a regiment |
| `environment` | `{ startHour: 14.5, weather: 'clear', season: 'autumn' }`, no `timeScale`. Time moves by `setEnvironment` (section 12.2) |
| `intro` | `{ cutscene: 'c-intro', seconds: 60 }` |
| Location set | #8 Saratoga (S10), crop `m1` (Bemis Heights, one window). The only mission on the set (OUT section 4) |
| Sensitivity tier | C (OUT). **B for the Native card** (NN 4.1): sections 9 and 9.1 |

### Weather, light, moon and season (research basis: BH "Weather, moon and light")

- **7 October.** No source I or BH opened describes the daytime sky. The game default is a clear, dry autumn afternoon with cool air and dry ground (**G**). The only weather in an opened source is Woodruff's: the night after the battle was "clear, but cold and frosty" (BH [16], V). The downpour belongs to the 8th (ABT map page, the NPS timeline) and is a card line only.
- **Sun (G).** Sunset about 17:33 local mean time at Stillwater (BH, my computation). The data clock is mid-afternoon 14.5, late afternoon 17.0, near sunset 17.2, dusk 17.4, end 18.0. At 17.0 (late afternoon) the sun is low in the south-west, so the light at the redoubt comes from behind the American approach and into the garrison's eyes only if the redoubt faces south-west (G; it is a design choice, flagged). Darkness ends the fight (BH [5]).
- **Moon (G).** A thin crescent about five days after new moon, set by evening. The sky after dusk is dark. No moon is shown.
- **Wet powder.** None. Dry misfire rates only (WT 6.1 row 11 to 13). The outline's "damp" is dropped.
- **Season.** Early October; wheat standing in the Barber fields because foragers were cutting it (NPS [4]). Autumn colour-shift material set (MG 7, G).

---

## 1.1 Map geography for the level team (all G)

**Crop.** One window of about 0.92 km2 (800 m east to west by 1,150 m north to south). The woods and the American hill are in the south-west, the Barber wheatfields in the south, the Balcarres ridge in the middle and the Breymann redoubt in the north. The Hudson is off the east edge; the American works on Bemis Heights and the Great Redoubt are off-map. **Folded distances (flagged):** the real Barber fields lie about 1,100 yards south-west of the 19 September ground (Stone 1877, BH [20]) and the Breymann redoubt lies "a little more than 500 yards" beyond the Balcarres redoubt (NPS, BH [5]); the crop keeps the 500 yards (about 450 m) and folds the rest, so the fields sit about 250 m south of the Balcarres works. The Breymann wall is about 300 yards long in the NPS tour and about 100 in a search summary (BH uncertain row 12); the crop builds a wall of about 60 m (G) and says so.

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| The American hill, in the woods west of the British line (Morgan's corps; the player starts here) | (-235, 330) | "A hilltop west of the British line" (NPS, BH [4]); a wooded rise (G). Spawn (-230, 330) |
| The woods edge, the firing line over the wheat | box (-125, 240), size 40 by 160 | `z-edge`. About 110 m from the British line. A fence rail at the edge (G): the one rest the player has |
| The Barber wheatfields (two adjacent fields; the road crosses both) | F1 (-10, 290), 140 by 100; F2 (-10, 180), 140 by 100 | `z-wheat`. Standing wheat, then trampled after `tr-break`. The road runs east to west between them (G) |
| The British line in the wheat (Balcarres's light infantry; Fraser rallies it) | north to south at x = -10, from z = 160 to z = 320 | `z-brit-line`. Facing west. Ten guns in the probe: two shown at (30, 240) |
| The foragers | (45, 240) | `z-forage`. Soldiers cutting wheat in shirtsleeves, unarmed (BH Terrain) |
| The Balcarres redoubt (the larger work; eight guns) | (70, 0) | A backdrop and a destination for the British fall; not enterable. The light infantry redoubt is beside it (G) |
| The hill in front of the redoubt (Learned's and Morgan's men form here) | circle (-90, -330), r 25 | `z-hill-redoubt` |
| `seg-redoubt` spawn (the time cut) | (-140, -290) | Heading 10 |
| The Breymann redoubt (a log wall, no earth banked outside, two six-pounders) | wall from (-90, -430) to (-30, -430), facing south | `z-redoubt`. About 60 m (G, section 1.1 note). Guns at (-75, -430) and (-45, -430) |
| The Canadian militia cabins | (-130, -440) and (-125, -412) | Two companies lived in log cabins beside the redoubt and were driven out first (NPS, BH [5]) |
| The gap (the open left flank; riflemen and part of Learned's command went through it) | circle (-118, -428), r 12 | `z-gap` |
| The tents (the garrison's tents, inside) | (-60, -470) | `z-tents`. The Germans "went to their tents to reload" (NPS, BH [4]) |
| The woods behind (north of the redoubt; the Germans fled into them) | box (-60, -545), size 200 by 60 | `z-woods-back` |
| The Neilson house (the American camp, at the edge) | (335, 520) | Backdrop only. The house still stands (BH [11]); Gates's own headquarters was Woodworth's house, about half a mile south, and is off-map |
| The inside of the redoubt (Beat 4) | circle (-60, -455), r 22 | `z-redoubt-inside` |

**The distances.** The Balcarres redoubt to the Breymann redoubt is about 449 m (the NPS "a little more than 500 yards" is 457 m, so the crop is slightly short, G). From `seg-redoubt` to the wall is about 160 m: at the game's 1.5 m/s walk (WT 6.1 row 36 gives 1.2 m/s quick step, so 1.5 is a run-and-halt average, G) that is about 110 s with the assault.

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-start` circle (-230, 330) r 20; `z-edge` as above; `z-wheat` the two fields; `z-brit-line`; `z-forage`; `z-hill-redoubt`; `z-redoubt` (the wall, box (-60, -430) size 70 by 14); `z-gap`; `z-tents`; `z-woods-back`; `z-redoubt-inside`; `z-wounded-safe` circle (-205, 320) r 10 (the trees where a wounded man is left); `z-bru-wounded-safe` circle (-60, -470) r 8 (the tents); `z-guard` circle (-40, -490) r 12 (where prisoners are held); `z-balcarres` circle (70, 0) r 40 (the fall-back).

**Markers.** `m-sgt`, `m-mate`, `m-morgan` (the hill), `m-dearborn`, `m-brit-line`, `m-wheat-edge`, `m-balcarres`, `m-redoubt-front`, `m-gap`, `m-bru-sgt`, `m-bru-lt`, `m-bru-giver`, `m-arnold` (the road at (-150, -320)), `m-fraser` (40, 215).

**Paths.** `p-brit-fall`: (-10, 240), (30, 120), (60, 20), to `z-balcarres` (the British fall back). `p-fraser`: (40, 215), (60, 150) (he is carried back). `p-arnold`: (-150, -320), (-110, -380), (-90, -420) (he rides to the redoubt). `p-bru-woods`: (-60, -470), (-60, -540) (the Germans flee). `p-forage`: (45, 240), (110, 200) (the foragers leave). `p-canadians`: (-130, -440), (-175, -520).

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** New: `snd-rifle-crack`, `snd-wheat-rustle`, `snd-guns-balcarres` (the British guns, distant), `snd-huzza-assault`. Reused: `snd-volley-regulars`, `snd-shot-distant`, `snd-field-gun` (M15's rename of `snd-guns-percy`), `snd-drum-muster`. **No music through the fight** (`music.md`); a single drum for the Fraser line at most.

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play, with the intro. Fixed beats use the caption lengths in section 6 (`captionDurationMs`, speed 1, rule `max(1.5, 0.6 + 0.06 x characters)`). Choice time is 10 s each. On foot the budget assumes 1.5 m/s (G, as M12). Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze.

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | Title card inside; `c-intro` (captions 56.9 s) | C | 60 |
| 1a | The hill: `d-hill` (24.9 s) and a 25 m walk to the edge | P | 40 |
| N1 | The wheat field | Q | 10 |
| 1b | The fight in the wheat: `d-wheat` (21.0 s), the optional wounded man (`d-wounded`, 9.1 s) | P | 150 |
| N2 | Fraser | Q | 10 |
| 1c | The British give way: `d-break` (5.0 s), `d-fraser` (18.4 s) | P | 40 |
| ho 1 | Segment card (`seg-redoubt`) | K | 4 |
| 2a | `d-cut` (31.1 s) while the player walks to the hill in front of the redoubt | P | 35 |
| 2b | The approach: `d-approach` (24.2 s), a 70 m walk and the cover | P | 75 |
| N3 | The redoubt | Q | 10 |
| 2c | The assault: `d-assault` (15.7 s), the gap, the wall | P | 60 |
| ho 2 | Segment card (`seg-brunswick`) | K | 4 |
| 3a | The Brunswick soldier at the wall: `d-bru-card` (22.2 s), the optional comrade (4.7 s) | P | 45 |
| 3b | The volley and the tents: `d-bru-reload` (10.1 s) | P | 30 |
| N4 | The line at the wall | Q | 10 |
| 3c | The cabins and the gap: `d-bru-cabins` (12.3 s) | P | 20 |
| N5 | The demand | Q | 10 |
| 3d | The fall of the redoubt: `d-bru-end` (11.3 s) | P | 25 |
| ho 3 | Return card (the American role) | K | 4 |
| 4 | Inside the redoubt at dusk: `d-back` (13.2 s), the man giving up (`d-spare`, 7.7 s) | P | 50 |
| 5a | `c-end` (captions 52.2 s) | C | 54 |
| 5b | `c-allies` (captions 50.6 s), the Native card | C | 52 |
| | **Total** | | **798 s = 13 min 18 s** |

By category: play 570 s (the hill and the wheat 230, the approach and assault 170, the Brunswick segment 120, the aftermath 50), cutscene 166 s (`c-intro` 60, `c-end` 54, `c-allies` 52; the two what-if cutscenes are branches), cards 12 s, choices 50 s. Cards hold the clock (S-5, S-32).


**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **570 s (9 min 30 s)**; a fast run that skips every optional is about 500 s; a replay that skips the intro is about 11 min 40 s of wall time. The 8-minute floor (ADR 0011 R-B, S-22) is met on a first play and, on the mission clock, with a margin.

**Compression.** The real fight ran from mid-afternoon to dusk, about three hours; the British broke "within about an hour" (BH). The game shows the fight in the wheat as one short engagement, jumps by card to late afternoon (17.0), and shows the redoubt as one assault. The hours between are told in captions and a card.

### 2.2 Beats in one line each

1. **Intro.** Freeman's Farm, the wait, the probe, the wheat, Wilkinson's report and Gates's order (both attributed, S), Morgan's riflemen to the hill.
2. **The hill (Beat 1a).** The woods west of the British line; Dearborn's bayonets beside the riflemen; the first choice (**N1**).
3. **The wheat (Beat 1b).** The British light infantry across the wheat; the foragers run; the wounded rifleman (optional); the British waver.
4. **Fraser (Beat 1c).** The officer on the horse (**N2**); Fraser is hit; the British leave eight guns.
5. **The cut (card).** Late afternoon (17.0): the British in their redoubts; Arnold, with no command; the "Fun with them" line, attributed.
6. **The approach (Beat 2).** The hill in front of the Breymann redoubt; the log wall, two guns, cabins; the third choice (**N3**).
7. **The assault.** The gap on the left; the wall; or cover fire from the front.
8. **The other side (Beat 3).** A Brunswick soldier at the wall: the volley, the tents (**N4**), the cabins and the gap, the demand (**N5**), Breymann's fall told, the redoubt lost.
9. **The aftermath (Beat 4).** The American role inside the redoubt at dusk; a Brunswick soldier gives himself up.
10. **The close.** The casualties, Woodruff's night, Fraser's burial, the surrender of 17 October, the Black soldiers of the army; then the Native card.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 60 s, `intro.seconds` = 60)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 5 | Black, then the title card | BARBER WHEATFIELDS, SARATOGA, NEW YORK, 7 OCTOBER 1777 / Mid-afternoon. Role line: *You are a rifleman of Morgan's corps.* | i01 |
| 1 | 14 | A wide autumn valley, the Hudson in the distance, two camps | The American works on the heights; the British camp to the north; no figure close | i02, i03 |
| 2 | 14 | Two wheatfields, a line of red coats, men cutting wheat | The probe halts across a road; foragers with sickles | i04 |
| 3 | 13 | A farmhouse headquarters, men on a porch (no faces held) | Gates's headquarters at a distance; a rider arrives. No face is held, and nobody speaks | i05, i06 |
| 4 | 14 | A hilltop of riflemen in hunting shirts, a sergeant looking at the wheat | Cut to play at `z-start` | i07 |

Control passes at `z-start` at about half past two. Objective on screen: *Hold the woods edge over the wheat.* The intro's captions run 56.9 s.

Why these lines: Freeman's Farm (about 600 British, about twice the American loss; NPS lesson, BH [8]), the wait for Clinton (BH Summary), the probe and its strength (about 1,500 to 1,700 and ten guns; BH uncertain row 1, "about 1,500" is used), the wheat (NPS [4]) and the Wilkinson exchange (the Park Service audio tour quoting Wilkinson's memoir, BH [7], tagged **S**; the sentence is introduced as "years later" and "he wrote", so no one is shown to have said it that day). The Gates and Wilkinson scene is **not** played: the player is in the woods, not at headquarters.

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 5 and `optionalTotal` is 4.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-wheat` (initially active) | Hold the woods edge over the wheat | `z-edge` | Flag `wheat-broken` true (set at `tr-break`) | none |
| `o-hill` | Reach the hill in front of the redoubt | `z-hill-redoubt` | Player in `z-hill-redoubt` | none |
| `o-assault` | Support the attack on the redoubt | `z-redoubt` | Flag `assault-done` true (set when the player is in `z-redoubt` after `charge`, or when `t-cover` ends after `cover`) | none |
| `o-brunswick` | Stay with the grenadiers until the wall falls | `m-bru-sgt` | Flag `bru-end` true | none |
| `o-redoubt` | Be inside the redoubt when it falls | `z-redoubt-inside` | all of: flag `back-main`, player in `z-redoubt-inside` | none |

The outline's "hold your ground in the wheatfield" is `o-wheat`; its "support the attack on the Breymann redoubt" is `o-assault`; the Brunswick segment's "hold with the grenadiers" is `o-brunswick`.

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-wounded` | Help a wounded rifleman to the trees | `m-mate` | all of: flag `mate-helped`, actor `mate` in `z-wounded-safe` | Starts at `tr-mate-hit`. Interact; assisted walk (S-20). A composite (G). The sheet's "carry a wounded man" |
| `o-steady` | Make your shots count | none | stat `shotsHit` at least 3 | The sheet's "steady aimed fire". A rifle is slow, so three hits means three chosen shots. Replaces "keep your rifle clean" (Changes 3) |
| `o-comrade` | Help a wounded comrade to the tents | `m-bru-comrade` | all of: flag `comrade-helped`, actor `bru-comrade` in `z-bru-wounded-safe` | Brunswick segment. A composite (G). Set active at `tr-bru-comrade` |
| `o-spare` | Spare a man who is giving up | `m-bru-giver` | all of: flag `soldier-spared`, actor `bru-giver` in `z-guard` | Interact; `follow:player` to the guard. The sheet's "spare a surrendering Brunswick soldier". A composite (G) |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | all of: player dead, not flag `seg-brunswick` | `o-fail-killed` | You fell at Bemis Heights. About 150 Americans were killed or wounded that day. |
| what-if | N2 `refuse`; N3 `stay` | `o-wi-lowered`, `o-wi-behind` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6). **Player exposure** is an engine tuning target for E-11, not data (S-18); targets are in 7.5. **Not a fail, on purpose:** a missed shot, a slow reload, a wounded man left behind, a Brunswick man not spared. The Brunswick segment has no fail: live fire is off (alertness 2) and the player has no ammunition, so nothing can kill or be killed by a player branch.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | The intro | The hill, the company in the trees |
| `cp-edge` | N1 resolved | The woods edge, the line across the wheat |
| `cp-cut` | The card (`seg-redoubt`) | The hill in front of the redoubt, late afternoon (17.0) |
| `cp-assault` | N3 resolved | The hill, before the assault |
| `cp-bru` | The switch to the Brunswick soldier | The log wall, before the first volley |
| `cp-back` | The return to the American role | Inside the redoubt, before the man gives himself up |

---

## 4. Choice nodes (five)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (H, N, B, G as in the legend), what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* ends the mission as a discovered branch and carries no grade. No choice changes M18. Card labels are 60 characters or fewer. `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`. **Every node is a design frame with a documented background** (BH Game use notes); the Source line of each node says what the record supports and the History Notes say which parts are design.

### N1. The wheat field (`n-wheat`, Beat 1a, speaker `sgt-co`)

**Trigger:** `d-hill` done (the player is at `z-start`; the British line is across the wheat). **Source:** Morgan's riflemen fired from cover on the British right and Dearborn's bayonets covered their reloads (ABT, BH [3]); the Americans' attack worked. No source describes soldiers holding back (BH Choice points).

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `edge` "Fire from the woods edge" | **H** | **Historical**, heroic | `d-edge` | `setFlag edge-held true`; `setBehavior g-morgan skirmish:z-edge`; `startTimer t-fight 6` | +1 |
| 2 | `open` "Move forward into the open wheat" | **N** | Neutral | `d-open` | `setFlag in-open true`; `startTimer t-fight 6` (the player stands in the wheat, where the British line fires at 75 m, so the exposure target is higher, section 7.5) | 0 |
| 3 | `hold` "Hold back behind the hill" | **B** | Bad | `d-hold` | `setFlag held-back true`; `startTimer t-fight 14` (the fight starts later; `o-wheat` still completes at `tr-break`, because the company wins it) | -0.75 |
| Hesitate | (timer) | | Neutral-bad | `d-n1-hesitate` | `startTimer t-fight 8` | -0.25 |

### N2. Fraser (`n-fraser`, Beat 1c, speaker `sgt-co`)

**Trigger:** `d-break` done. **Source:** Fraser, commanding the right and rear, was shot in the body (ABT "the stomach"; Woodruff "through the body") while rallying his men; **nobody knows who shot him** (BH uncertain row 6). The name Timothy Murphy first appears in print in 1845 and the Morgan order to kill him in Stone (1877) (BH [17], [20]). **The result is the same for every option**: his wound is a scripted `casualty` on an `essential` actor. "The officer on the horse" is a hint, not a rule.

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `line` "Aim at the man at the end of the line" | **H** | **Historical**, heroic | `d-fr-line` | `setFlag n2-done true`; `startTimer t-fraser 6` | +1 |
| 2 | `officer` "Aim at the officer on the horse" | **N** | Neutral | `d-fr-officer` | `setFlag n2-done true`; `startTimer t-fraser 6` | 0 |
| 3 | `refuse` "Lower your rifle and do not fire" | **what-if, G** | Dark | `d-fr-refuse` | `tr-end-lowered` (when `d-fr-refuse` is done) plays `cutscene c-lowered` and `endMission o-wi-lowered` | n/a |
| Hesitate | (timer) | | Neutral-bad | `d-fr-hesitate` | `setFlag n2-done true`; `startTimer t-fraser 5` | -0.25 |

### N3. The redoubt (`n-redoubt`, Beat 2, speaker `sgt-co`)

**Trigger:** `d-approach` done and the player in `z-hill-redoubt`. **Source:** Learned's brigade, Morgan's riflemen and fresh Massachusetts regiments struck the redoubt; Arnold led men against it; part of Learned's command and some riflemen slipped through a gap left by the Canadian militia; "a dozen riflemen went around the open left flank of the main wall" (NPS, BH [4][6]). All three options are documented tasks (a front assault, riflemen firing from the front, the rear). "Stay behind" has no source and is the what-if (BH Choice points).

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `charge` "Join the charge through the gap" | **H** | **Historical**, heroic | `d-rd-charge` | `setFlag charging true`; `setFlag n3-done true`; `setBehavior g-learned line-advance:m-redoubt-front`; `playSound snd-huzza-assault`; `startTimer t-assault 25` | +1 |
| 2 | `cover` "Give cover fire from the front" | **N** | Neutral | `d-rd-cover` | `setFlag covering true`; `setFlag n3-done true`; `setBehavior g-learned line-advance:m-redoubt-front`; `startTimer t-cover 25` | 0 |
| 3 | `stay` "Stay behind on the hill" | **B, what-if** | **Bad, what-if** | `d-rd-stay` | `tr-end-behind` (when `d-rd-stay` is done) plays `cutscene c-behind` and `endMission o-wi-behind` | n/a |
| Hesitate | (timer) | | Neutral-bad | `d-rd-hesitate` | As option 1 (the sergeant carries you on) | -0.25 |

### N4. The line at the wall (`n-line`, Brunswick segment, speaker `bru-lt`)

**Trigger:** `d-bru-reload` done. **Source:** the Park Service says the Germans fired, went back to their tents to reload and fired again (NPS, BH [4][5]). So going to the tents is the documented course (**H**, historical); holding the wall is **N**; slipping away to the rear is **B** (a design option: no source describes a man leaving before the demand; BH Choice points).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `tents` "Go to the tents with the others and reload" | **H**, heroic, **historical** | `d-bru-tents` | `setFlag bru-tents true`; `setFlag n4-done true`; `startTimer t-cabins 6` | +1 |
| 2 | `wall` "Hold the wall with the grenadiers" | **N** | `d-bru-hold` | `setFlag bru-wall true`; `setFlag n4-done true`; `startTimer t-cabins 6` | 0 |
| 3 | `rear` "Slip away toward the rear" | **B**, G | `d-bru-rear` | `setFlag bru-slip true`; `setFlag n4-done true`; `startTimer t-cabins 10` (the lieutenant turns you back; nobody is hurt) | -0.75 |
| Hesitate | (timer) | Neutral-bad | `d-bru-hesitate` | As option 2 | -0.25 |

### N5. The demand (`n-demand`, Brunswick segment, speaker `am-officer`)

**Trigger:** `d-bru-cabins` done. **Source:** the Park Service says the Germans fired again when Arnold demanded surrender, and then fled into the woods behind the redoubt (NPS, BH [4][5]). **It is not shown as a trap**: the demand is a call, the fire is the garrison's reply, and the flight is what the Park Service records. So the documented course is the woods (`woods`, **N**, `historical: true`). Putting down the musket (`ground`, **H**, not historical) scores best, because no source says that men did and it is the one option that ends without anyone firing. Staying at the wall (`stay`, **N**) ends the same way.

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ---- | --------------- | ------- | ----------- |
| 1 | `ground` "Put down your musket and yield" | **H**, heroic | `d-bru-ground` | `setFlag bru-grounded true`; `setFlag n5-done true`; `startTimer t-bru-end 8` | +1 |
| 2 | `stay` "Stay at the wall" | **N** | `d-bru-stay` | `setFlag bru-stayed true`; `setFlag n5-done true`; `startTimer t-bru-end 8` | 0 |
| 3 | `woods` "Go out through the woods behind the redoubt" | **N**, **historical** | `d-bru-woods` | `setFlag bru-fled true`; `setFlag n5-done true`; `setBehavior g-seg-bru retreat:p-bru-woods`; `startTimer t-bru-end 10` | 0 |
| Hesitate | (timer) | Neutral-bad | `d-bru-hesitate5` | As option 2 | -0.25 |

**Hooks, strongest first:** N5 (the demand and the choice between yielding, standing and the woods, with the documented fire and flight held apart from the player's own act), N3 (the charge the sheet is built on, and a what-if that is a plain refusal), N2 (the officer on the horse and the honest answer that nobody knows), N4 (the tents, a piece of the record few players know), N1 (cover at the woods edge).

---

## 5. Outcomes and the end-of-mission summary

Four outcomes, so the branch tracker reads "1 of 4 outcomes discovered" on a first pass. One is a pass, one is a fail, two are what-ifs. A what-if is recorded as discovered but carries no grade. There is no capped pass: every choice already moves the grade (section 7).

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-redoubt` | pass | The Redoubt Taken | The mission reaches `c-end` with the player alive | You held the woods edge over the Barber wheat, went on to the Breymann redoubt, and stood inside it at dusk. The British and Germans lost more than 600 men that day, the Americans about 150. | none |
| `o-fail-killed` | fail | Killed at Bemis Heights | `fc-killed` | You fell at Bemis Heights. About 150 Americans were killed or wounded that day. | none |
| `o-wi-behind` | what-if | Behind the Hill | N3 `stay` | You stayed behind on the hill. No source describes a rifleman who held back, and the redoubt fell without you. | none |
| `o-wi-lowered` | what-if | The Rifle Lowered | N2 `refuse` | You lowered your rifle. No source describes a rifleman who would not fire, and the British right broke all the same. | none |

Every outcome is reachable: `o-wi-lowered` by N2 `refuse`, `o-wi-behind` by N3 `stay`, `o-fail-killed` by `fc-killed`, `o-pass-redoubt` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `edge` | You fired from the woods edge with Dearborn's bayonets beside you. |
| N1 `open` | You went out into the open wheat. |
| N1 `hold` | You held back behind the hill and were ordered forward. |
| N1 hesitate | The sergeant drove you to the edge of the trees. |
| N2 `line` | You aimed at the line, and the British right gave way. |
| N2 `officer` | You aimed at the officer on the horse. Nobody knows who shot Fraser. |
| N2 `refuse` | You lowered your rifle. |
| N2 hesitate | You froze, and the sergeant shouted at you to fire. |
| N3 `charge` | You went through the gap with the sergeant. |
| N3 `cover` | You gave cover fire from the front. |
| N3 `stay` | You stayed behind on the hill. |
| N3 hesitate | You froze, and the sergeant carried you on. |
| N4 `tents` | You went to the tents with the others to reload. |
| N4 `wall` | You held the wall with the grenadiers. |
| N4 `rear` | You tried to slip away and were turned back. |
| N4 hesitate | You stood at the wall. |
| N5 `ground` | You put down your musket and yielded. |
| N5 `stay` | You stayed at the wall. |
| N5 `woods` | You went out through the woods behind the redoubt. |
| N5 hesitate | You stood at the wall until the Americans came over it. |

---



## 6. Caption dialogue

Dialogue is captions only (ADR 0023). Each line has a speaker, an optional `to` (who is being addressed, so the face turns and the lip-sync targets the right head), a tone, a delivery note where it matters, a source tag and a duration. Duration is the engine's rule, `max(1.5, 0.6 + 0.06 x characters)` seconds, so the table values are a floor, not a script for the cut.

**Path column.** M = main path. B = a branch line, heard only if the player picks that option.

**Tags.** V = verbatim from a primary source (the source is named in the line or the History Notes); S = a quotation the Park Service prints from a later memoir or account (named in the line); P = paraphrase of a source; I = invented in period register, named as invented in section 10; G = a game frame. No line is tagged G. No line puts words in the mouth of Gates, Morgan, Dearborn, Fraser, Arnold or Breymann.

**Speakers.** `narrator`, `player`, `sgt-co`, `mate`, `bru-sgt`, `bru-lt`, `bru-comrade`, `am-officer`, `bru-giver`. German speech is rendered in English with no accent and no mockery. No Native speaker has a line.

**Counts.** 92 caption lines; 435.1 s on the main path and 50.7 s more on branches. Tags: P 32, I 53, S 3, V 4.


#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its 60 s. Tag S lines are quotations the Park Service prints from Wilkinson's memoir.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | It is 7 October 1777. Thirty miles north of Albany, on the west bank of the Hudson, two armies have faced each other for almost three weeks. | neutral |  | P | 9.0 |
| 2 | M | narrator |  | On 19 September General Burgoyne's army held the field at Freeman's Farm, but it lost about 600 men, twice the American loss. | neutral |  | P | 8.1 |
| 3 | M | narrator |  | Since then he has waited for help from New York. It has not come in force, and his men are short of supplies. | neutral |  | P | 7.1 |
| 4 | M | narrator |  | Today he sends about 1,500 men and ten guns to look at the American left. They halt in two wheatfields on the Barber farm, and foragers begin to cut the wheat. | neutral |  | P | 10.1 |
| 5 | M | narrator |  | Years later Wilkinson, General Gates's adjutant, wrote that he told Gates, "They are foraging and endeavoring to reconnoiter your left, and I think, sir, they offer you battle." | neutral |  | S | 11.2 |
| 6 | M | narrator |  | Gates, he wrote, answered, "Well then, order on Morgan to begin the game." | neutral |  | S | 5.0 |
| 7 | M | narrator |  | Colonel Daniel Morgan takes his riflemen to a hill west of the British line. You are one of them. | neutral |  | P | 6.4 |

#### 1a The hill (play)

**`d-hill`**. Plays at `tr-start`, when control begins, about half past two. Objective `o-wheat`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | Keep to the trees. Nobody fires until I say so. | neutral |  | I | 3.4 |
| 2 | M | player | sgt-co | How many are out there? | neutral |  | I | 2.0 |
| 3 | M | sgt-co | player | Enough to cut that wheat and enough to hurt us. See the line across the road? | neutral |  | I | 5.2 |
| 4 | M | narrator |  | Colonel Henry Dearborn's light infantry stand with the riflemen. Their muskets and bayonets protect the riflemen while they reload. | neutral |  | P | 8.5 |
| 5 | M | narrator |  | A rifle took about a minute to load, so a rifleman fired few shots and chose each one. | neutral |  | P | 5.8 |

#### N1 result: fire from the woods edge (`edge`)

**`d-edge`**. Plays on pick. Sets `edge-held`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | Good. Rest your rifle on the rail and pick a man. Wait for the word. | determined |  | I | 4.7 |
| 2 | M | player | sgt-co | I have my man. | determined |  | I | 1.5 |

#### N1 result: move forward into the open (`open`)

**`d-open`**. Plays on pick. Sets `in-open`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt-co | player | Out into the wheat? Then keep low and keep moving. They can see you out there. | afraid |  | I | 5.3 |

#### N1 result: hold back (`hold`)

**`d-hold`**. Plays on pick. Sets `held-back`; the company goes on without you for a short time.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt-co | player | Where are you going? Get back up here with the company. | angry | shout | I | 3.9 |

#### N1 hesitate

**`d-n1-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt-co | player | The edge of the trees. Now. | angry |  | I | 2.2 |

#### 1b The fight in the wheat (play)

**`d-wheat`**. Plays at `tr-fight`, when the line opens. The British light infantry are about 110 m off, across the wheat (G).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co |  | Fire as you have your aim. Reload behind a tree, not in the open. | determined |  | I | 4.5 |
| 2 | M | narrator |  | Morgan's riflemen and Dearborn's light infantry strike the British right. Poor's brigade strikes the left, and Learned's brigade the centre. | neutral |  | P | 9.0 |
| 3 | M | mate | player | Did you see the foragers run? They dropped their sickles. | surprised |  | I | 4.0 |
| 4 | M | sgt-co | player | Stay in the trees. Their guns are looking for us. | neutral |  | I | 3.5 |

#### 1b The wounded rifleman (optional, play)

**`d-wounded`**. Plays at `tr-mate-hit`. Starts `o-wounded`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate | player | I am hit. My leg. I cannot stand. | pain |  | I | 2.6 |
| 2 | B | sgt-co | player | Get him back to the trees if you can. I cannot spare anyone else. | determined |  | I | 4.5 |
| 3 | B | player | mate | Lean on me. I have you. | warm |  | I | 2.0 |

#### 1c The British give way (play)

**`d-break`**. Plays at `tr-break`. Then N2.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | They are wavering. That officer on the horse is holding the line together. | surprised |  | I | 5.0 |

#### N2 result: aim at the line (`line`)

**`d-fr-line`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | player | sgt-co | The man at the end of the line. I will take him. | determined |  | I | 3.5 |
| 2 | M | sgt-co | player | Steady. Take your time. | warm |  | I | 2.0 |

#### N2 result: aim at the officer (`officer`)

**`d-fr-officer`**. Plays on pick.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | player | sgt-co | The officer on the horse. I have him. | determined |  | I | 2.8 |
| 2 | M | sgt-co | player | Then do it. Do not waste the ball. | neutral |  | I | 2.6 |

#### N2 result: lower the rifle (`refuse`, what-if)

**`d-fr-refuse`**. Plays on pick; then `c-lowered`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | player | sgt-co | I will not fire. I cannot. | afraid |  | I | 2.2 |

#### N2 hesitate

**`d-fr-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt-co | player | Fire, man! Fire at something! | angry | shout | I | 2.3 |

#### 1c Fraser is hit (play)

**`d-fraser`**. Plays at `tr-fraser`, after N2, whatever the pick. Fraser's fall is scripted (`casualty wounded`), so the result is the same for every option.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Brigadier Simon Fraser, rallying his men, is shot in the body. No one on the hill can say who fired. | neutral |  | P | 6.6 |
| 2 | M | narrator |  | A later story names a rifleman, Timothy Murphy. The name first appears in a book printed in 1845. | neutral |  | P | 6.4 |
| 3 | M | narrator |  | The British fall back. They leave eight guns and more than 400 men in the wheat. | neutral |  | P | 5.4 |

#### 2a Card: late afternoon (segment `seg-redoubt`)

**`d-cut`**. Plays on the card at `tr-cut`; the segment card gives the date and place.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The survivors reach the Balcarres redoubt and the light infantry redoubt. The Americans re-form, and the day is nearly done. | neutral |  | P | 8.0 |
| 2 | M | narrator |  | General Arnold has no command today. The Park Service says he rode out anyway and led a counterattack against Gates's orders. Sources differ on whether he was relieved or confined to camp. | neutral |  | P | 11.9 |
| 3 | M | narrator |  | The Park Service quotes him asking Gates for men: "it is Late in the Day but Let me have men & we will have some Fun with them Before Sun Set." It names no source for the words. | neutral |  | S | 11.2 |

#### 2b The approach (play)

**`d-approach`**. Plays at `tr-approach`, when control returns at the hill. Objective `o-hill`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | Next is the Breymann redoubt, a log wall with two guns. Learned's men go at the front. | neutral |  | I | 5.8 |
| 2 | M | sgt-co | player | We go round the flank with Morgan. Keep off the road. | neutral |  | I | 3.8 |
| 3 | M | narrator |  | About 200 Brunswick grenadiers, jägers and Loyalists hold the redoubt. Two Canadian militia companies have log cabins beside it. | neutral |  | P | 8.3 |
| 4 | M | player | sgt-co | How far is it? | neutral |  | I | 1.5 |
| 5 | M | sgt-co | player | Not far. Look for the smoke. Pick your ground before the guns see you. | determined |  | I | 4.8 |

#### N3 result: join the charge (`charge`)

**`d-rd-charge`**. Plays on pick. Sets `charging`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | With me! Through the gap on the left, then over the wall! | determined | shout | I | 4.0 |
| 2 | M | player | sgt-co | Coming! | determined | shout | I | 1.5 |

#### N3 result: cover fire from the front (`cover`)

**`d-rd-cover`**. Plays on pick. Sets `covering`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | Then keep their heads down. Fire at the wall while Learned's men go in. | determined |  | I | 4.9 |

#### N3 result: stay behind (`stay`, what-if)

**`d-rd-stay`**. Plays on pick; then `c-behind`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | player | sgt-co | I will stay here. | afraid |  | I | 1.6 |
| 2 | B | sgt-co | player | Then stay. We go without you. | contempt |  | I | 2.3 |

#### N3 hesitate

**`d-rd-hesitate`**. Plays on timeout. Same as `charge`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt-co | player | Move, man! With me! | angry | shout | I | 1.7 |

#### 2c The assault (play)

**`d-assault`**. Plays at `tr-assault`. The redoubt is not yet taken when the segment begins.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Part of Learned's command and some riflemen slip through a gap left by the Canadian militia and reach the rear of the redoubt. The Park Service says a dozen riflemen go round the open left flank of the main wall. | neutral |  | P | 13.3 |
| 2 | M | sgt-co | player | There is the wall. Keep close! | determined | shout | I | 2.4 |

#### 3a Segment: a Brunswick soldier (card text and first lines)

**`d-bru-card`**. Plays at `tr-bru-start`, right after the segment card. The player is a composite soldier of Breymann's detachment. German speech is shown in English.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | A soldier of Lieutenant Colonel Breymann's detachment. His prince has hired his regiment to the Crown, and he is far from home. | neutral |  | P | 8.2 |
| 2 | M | narrator |  | Most of the garrison went out with the probe at noon. About 200 are left to hold this wall. | neutral |  | P | 6.1 |
| 3 | M | bru-sgt | player | Stand to the wall. The riflemen are in the trees. | determined |  | I | 3.5 |
| 4 | M | player | bru-sgt | How many? | afraid |  | I | 1.5 |
| 5 | M | bru-sgt | player | Enough. Fire when they show themselves. | neutral |  | I | 2.9 |

#### 3a The wounded comrade (optional, Brunswick segment)

**`d-bru-comrade`**. Plays at `tr-bru-comrade`. Starts `o-comrade`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | bru-comrade | player | My leg. Help me to the tents. | pain |  | I | 2.3 |
| 2 | B | player | bru-comrade | Put your arm over my shoulder. | warm |  | I | 2.4 |

#### 3b The line at the wall (Brunswick segment)

**`d-bru-reload`**. Plays at `tr-bru-volley`, after the first volley. Then N4.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Park Service says the Germans fired, went back to their tents to reload, and fired again. | neutral |  | P | 6.2 |
| 2 | M | bru-lt | player | To the tents, by sections! Load, then back to the wall! | determined | shout | I | 3.9 |

#### N4 result: go to the tents and reload (`tents`)

**`d-bru-tents`**. Plays on pick. Sets `bru-tents`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | player | bru-sgt | To the tents. Back before the next rush. | determined |  | I | 3.0 |

#### N4 result: hold the wall (`wall`)

**`d-bru-hold`**. Plays on pick. Sets `bru-wall`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | bru-sgt | player | Stay at the wall, then. Keep your head down. | neutral |  | I | 3.2 |

#### N4 result: slip away to the rear (`rear`)

**`d-bru-rear`**. Plays on pick. Sets `bru-slip`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | bru-lt | player | Where do you think you are going? Back to your place! | angry | shout | I | 3.8 |

#### N4 hesitate

**`d-bru-hesitate`**. Plays on timeout. Same as `wall`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | bru-sgt | player | Stand where you are, then! | angry |  | I | 2.2 |

#### 3c The cabins and the gap (Brunswick segment)

**`d-bru-cabins`**. Plays at `tr-bru-cabins`. Then N5.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Canadian militia in the cabins are driven out first. That opens the left of the redoubt and its rear. | neutral |  | P | 6.9 |
| 2 | M | bru-sgt | player | They are behind us! They are coming through the gap! | afraid | shout | I | 3.7 |
| 3 | M | am-officer | player | Lay down your arms! | determined | shout | I | 1.7 |

#### N5 result: put down the musket (`ground`)

**`d-bru-ground`**. Plays on pick. Sets `bru-grounded`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | player | am-officer | I yield. Do not fire. | afraid |  | I | 1.9 |
| 2 | M | am-officer | player | Put it down and stand back from it. | neutral |  | I | 2.7 |

#### N5 result: stay at the wall (`stay`)

**`d-bru-stay`**. Plays on pick. Sets `bru-stayed`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | bru-sgt | player | Hold here. They will be on us in a moment. | afraid |  | I | 3.1 |

#### N5 result: go out through the woods behind (`woods`)

**`d-bru-woods`**. Plays on pick. Sets `bru-fled`. The Park Service says the Germans fled into the woods behind the redoubt.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | bru-sgt | player | The woods! Back through the woods! | afraid | shout | I | 2.6 |

#### N5 hesitate

**`d-bru-hesitate5`**. Plays on timeout. Same as `stay`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | bru-sgt | player | Do not stand there! | afraid |  | I | 1.7 |

#### 3d The fall of the redoubt (Brunswick segment)

**`d-bru-end`**. Plays at `tr-bru-end`. The segment then returns to the main role.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Lieutenant Colonel Breymann is shot trying to stop his men from leaving. The Park Service says many believe his own men shot him. | neutral |  | P | 8.3 |
| 2 | M | narrator |  | The light is going. The redoubt is lost. | sad |  | P | 3.0 |

#### 4a Back in the American role (play)

**`d-back`**. Plays at `tr-back`, after the return card. Objective `o-redoubt`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | sgt-co | player | That is the wall. Mind your feet. There are wounded all through here. | exhausted |  | I | 4.7 |
| 2 | M | narrator |  | Darkness ends the fight. The British leave their right-flank camps and move into the Great Redoubt, with their fires still burning. | neutral |  | P | 8.5 |

#### 4b A man giving up (optional)

**`d-spare`**. Plays when the player stands at `m-bru-giver`. Starts `o-spare`; the player may interact.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | bru-giver | player | I yield. I have no more powder. | exhausted |  | I | 2.5 |
| 2 | B | player | bru-giver | Come with me. Keep your hands where I can see them. | neutral |  | I | 3.7 |
| 3 | B | bru-giver | player | Thank you. | sad |  | I | 1.5 |

#### 5 End (cutscene `c-end`)

**`d-end`**. Plays in `c-end`; captions run inside its 52 s. Woodruff is the Connecticut militiaman Samuel Woodruff (pension application, 1832, as the American Battlefield Trust prints it).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Americans lose about 150 men that day. The British and Germans lose more than 600, killed, wounded or captured. | neutral |  | P | 7.5 |
| 2 | M | narrator |  | Arnold is shot in the left leg. Lieutenant Colonel Breymann is dead. | neutral |  | P | 4.7 |
| 3 | M | narrator |  | Samuel Woodruff, a Connecticut militiaman, remembered "a clear, but cold and frosty, night". He wrote that he helped bury between twenty and thirty dead grenadiers. | neutral |  | V | 10.4 |
| 4 | M | narrator |  | Fraser dies about eight the next morning. He is buried at sunset in the Great Redoubt, at his own request, with Burgoyne present. That night the army retreats in a downpour. | neutral |  | P | 11.0 |
| 5 | M | narrator |  | On 17 October nearly 6,000 British and German soldiers lay down their arms. Congress holds them as prisoners, and most of them stay in America. | neutral |  | P | 9.2 |
| 6 | M | narrator |  | The Park Service says about five percent of the American troops at Saratoga were Black men. No source this game opened names one, so none is named. | neutral |  | P | 9.4 |

#### 6 The Native card (cutscene `c-allies`, Tier B)

**`d-allies`**. Plays in `c-allies`, right after `c-end`. Narrator only: no Native person speaks, and no Native figure is on screen. Every statement is the National Park Service's, attributed in the line. The quoted words keep the Service's own terms, as `native-nations.md` 2.4 allows inside an attributed quotation.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Native people were at Saratoga that autumn, on both sides. The sources this game used do not say what any of them did on 7 October, so none appears in the fight. | neutral |  | P | 10.3 |
| 2 | M | narrator |  | The Park Service writes that on 20 September 150 Oneida and Tuscarora joined Gates's army, "galvanized by their losses at the Battle of Oriskany". | neutral |  | V | 9.4 |
| 3 | M | narrator |  | The Stockbridge, who are Mohican, were already with it. The Park Service calls their service as scouts and intelligence gatherers invaluable. | neutral |  | V | 9.1 |
| 4 | M | narrator |  | With Burgoyne's army, the Park Service writes, were about 150 "Fort Hunter Mohawk warriors and their families". | neutral |  | V | 7.3 |
| 5 | M | narrator |  | The Oneida Indian Nation, the Oneida Nation of Wisconsin, the Tuscarora Nation, the Stockbridge-Munsee Community and the Mohawk nation, among them the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke, are present today. | neutral |  | P | 14.5 |

#### What-if (`c-behind`)

**`d-behind`**. Plays in `c-behind`, after N3 `stay`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The redoubt fell without you. No source mentions a rifleman who held back. Learned's men and Morgan's riflemen took it in the last light. | neutral |  | P | 8.8 |

#### What-if (`c-lowered`)

**`d-lowered`**. Plays in `c-lowered`, after N2 `refuse`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | You lowered your rifle. The fight went on without your shot, and the British right broke all the same. | neutral |  | P | 6.7 |
| 2 | M | narrator |  | No source describes a rifleman who would not fire. Fraser was hit by someone, and no one knows who. | neutral |  | P | 6.5 |


## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one flag supplies. Checked against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`).

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 25 | Primary objectives done, out of 5 | `primaryDone / primaryTotal`. Always 5 of 5 on `o-pass-redoubt`, so this is the floor |
| `optional` | 20 | `o-wounded`, `o-steady`, `o-comrade`, `o-spare`, out of 4 | `optionalDone / optionalTotal` |
| `choices` | 25 | Mean of the five nodes' `gradeWeight`, hesitations included | `choiceWeights[]`. This is where "orders kept" and conduct are graded: the bad options are the only way to lose points for holding back, freezing or trying to slip away |
| `accuracy` | 15 | Steady aimed fire: hits over shots fired | `shotsHit / shotsFired`. **Not a kill count** (ADR 0019): a hit is not a kill, since 75 percent of hits only wound (WT 6.1 row 28), and nobody is counted as killed. Not firing is never penalised (`grading.ts`) |
| `casualties` | 15 | Comrades saved: men of `g-morgan` lost in play | `maxLosses` 3. `losses` counts deaths in play of members of `g-morgan` (flagged `countsAsLoss: true`). The segment's men, `mate`, Learned's men and every scripted casualty never count (S-16, S-17) |
| `time` | 0 | Not used | The weather and the fall of the evening set the pace |
| `stealth` | 0 | Not used | No detection mechanic |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 25 }, { metric: 'optional', weight: 20 },
    { metric: 'choices', weight: 25 }, { metric: 'accuracy', weight: 15 },
    { metric: 'casualties', weight: 15, maxLosses: 3 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

**How the sheet's inputs reach the grade.** Comrades saved is `casualties` plus `o-wounded` and `o-comrade`. Orders kept is the `choices` metric. Ground held is `objectives` (`o-wheat`, `o-assault`). Steady aimed fire is `accuracy` and `o-steady`. A man spared is `o-spare`. Kills are not graded, as in M16.

### 7.2 Worked examples (formulas as in `grading.ts`, computed by script)

`choices` value = (mean weight + 1) / 2 times 25; `optional` = done / 4 times 20; `accuracy` = hits / shots times 15 (a mission with no shots fired scores the full 15); `casualties` = (1 minus losses / 3) times 15; `objectives` = 25 on a full pass.

| Run | Primary | Optional | Choice weights (N1 to N5) | Losses | objectives / optional / choices / accuracy / casualties | Score | Grade |
| --- | ------- | -------- | ------------------------- | ------ | ------------------------------------------------------- | ----- | ----- |
| Clean historical: all optional, 4 of 5 shots hit, no loss | 5 of 5 | 4 of 4 | +1, +1, +1, +1, +1 | 0 | 25 / 20 / 25 / 12 / 15 | 97.0 | **S** |
| Good: officer aimed at (0), 3 optional, 3 of 5 hit | 5 of 5 | 3 of 4 | +1, 0, +1, +1, +1 | 0 | 25 / 15 / 22.5 / 9 / 15 | 86.5 | **A** |
| Ordinary: neutral at every node, 2 optional, half the shots hit, one loss | 5 of 5 | 2 of 4 | 0, 0, 0, 0, 0 | 1 | 25 / 10 / 12.5 / 7.5 / 10 | 65.0 | **B** |
| Never fired: clean choices, 2 optional, two losses | 5 of 5 | 2 of 4 | +1, +1, +1, +1, +1 | 2 | 25 / 10 / 25 / 15 / 5 | 80.0 | **A** |
| Poor conduct: held back, froze at N2 and N3, slipped away, 1 optional, 1 of 3 hit, two losses | 5 of 5 | 1 of 4 | -0.75, -0.25, -0.25, -0.75, 0 | 2 | 25 / 5 / 7.5 / 5 / 5 | 47.5 | **C** |
| Froze at every node, no optional, every shot missed, three losses | 5 of 5 | 0 of 4 | -0.25 at every node | 3 | 25 / 0 / 9.4 / 0 / 0 | 34.4 | **D** |

All five grades are reachable. A player who never fires keeps the full accuracy mark (`grading.ts` never penalises not firing) but cannot reach `o-steady`; the sheet's "steady aimed fire" is rewarded, not enforced.

### 7.3 Outcome caps (schema `gradeCap`)

None. No pass has a cap (section 5).

### 7.4 Counters, flags and engine-owned values

Mission flags: `edge-held`, `in-open`, `held-back`, `wheat-broken`, `n1-done`, `n2-done`, `n3-done`, `n4-done`, `n5-done`, `mate-carry`, `bru-carry`, `mate-helped`, `charging`, `covering`, `assault-done`, `seg-brunswick`, `bru-tents`, `bru-wall`, `bru-slip`, `bru-grounded`, `bru-stayed`, `bru-fled`, `comrade-helped`, `bru-end`, `back-main`, `soldier-spared`. The flags `edge-held`, `in-open`, `held-back`, `bru-tents`, `bru-wall`, `bru-slip`, `bru-grounded`, `bru-stayed`, `bru-fled` are informational: the choice condition `choice` reads the answer, and the flags exist so the summary lines and cutscenes can branch. Timers: `t-fight`, `t-wheat-max` (90 s), `t-mate`, `t-forage`, `t-fraser`, `t-cut`, `t-approach`, `t-assault`, `t-cover`, `t-bru-start`, `t-bru-comrade`, `t-bru-volley`, `t-cabins`, `t-bru-end`, `t-back`, `t-giver`. Stats read: `shotsHit` (`o-steady`), `losses`, `shotsFired` (accuracy). No engine-owned flag is read. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `edge-held`, `in-open`, `held-back`, `bru-tents`, `bru-wall`, `bru-slip`, `bru-grounded`, `bru-stayed`, `bru-fled`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: about 150 Americans killed and wounded in the whole day (NPS Bemus Heights, ABT; BH casualties) and more than 600 British and Germans (NPS says "more than 630"; BH casualties); the strengths of the forces that attacked in the first hour are in no opened source (BH uncertain row 2). Targets (G):

- **The woods edge (N1 `edge`).** The British line is about 110 m off and fires from `fireAt` 75 m (WT 6.1 row 30), so the line cannot reach the edge until it advances. The player at the rail is hit about 2 percent of the time across the fight. The British guns are a sound and a screen shake with scripted casualties.
- **The open wheat (N1 `open`).** The player is within 75 m of the line: about a 12 percent chance of one hit and 3 percent of dying across the fight (engine tuning). A player who goes out is paid for it with exposure, not with the grade.
- **The redoubt.** The garrison fires from `fireAt` 50 m (G) behind a log wall. A player who charges through the gap with the company has about a 10 percent chance of one hit and 2 percent of dying; a player who gives cover fire from the front has about 5 percent and 1 percent.
- **The Brunswick segment.** Alertness 2: volleys are salutes fired high with no balls (ADR 0020 decision 7). The player has no ammunition and cannot die in it.
- **Story:** `fc-killed` becomes a knock-down and recovery.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `follow`, `flee`, `crowd`, `line-hold`, `line-advance`, `column-march`, `retreat`, `skirmish`, `scripted`, `charge-bayonet`); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** matched to the art and engine registries in the data task (ADR 0012 S-25). `redcoat-light-infantry`, `redcoat-officer`, `redcoat-gunner`, `militia-man`, `powder-horn`, `bayonet`, `cartridge-box`, `cartridge-box-36`, `six-pounder`, `brown-bess-short` and `horse-officer` exist in `src/missions/data/registries.ts`. **No Native actor, group or role is in this mission, so no `camp` is set** (ADR 0020 decision 10); section 9.1 says what would apply if a later pass added one. **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed: nobody has a close-up. Fraser, Arnold, Morgan and Dearborn are seen at a distance or as figures with no lines.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---- | --------------------- | --------------- | ---- | ----- |
| `sgt-co` | A sergeant of your company | `continental-sergeant` (new; stand-in `militia-man`) | patriot | (-225, 335), 50 | `idle`; `skirmish:z-edge` with `g-morgan` | P | Composite; **essential**; armed. Speaks `d-hill`, `d-edge`, `d-wheat`, `d-approach`, `d-assault`, `d-back` |
| `mate` | A rifleman of your company | `rifleman` (new; stand-in `militia-man`) | patriot | (-215, 322), 50 | `skirmish:z-edge`; `casualty wounded` at `tr-mate-hit`; `follow:player` on `interact` | P | Composite, invented; **essential** (S-38); not `countsAsLoss` |
| `morgan` | Col. Daniel Morgan | `continental-officer` | patriot | (-245, 345), 60 | `idle` | P | `historicalFigure: morgan-daniel`; **essential**; **no speaking part**. The tradition that he ordered Fraser shot ("should die", Stone 1877) is in the History Notes only |
| `dearborn` | Col. Henry Dearborn | `continental-officer` | patriot | (-215, 270), 50 | `idle` with `g-dearborn` | P | `historicalFigure: dearborn-henry`; **essential**; **no speaking part** |
| `arnold` | Maj. Gen. Benedict Arnold | `continental-officer`, mounted `horse-officer` | patriot | (-150, -320), 0 | `idle` until `tr-assault`, then `scripted` along `p-arnold` | P | `historicalFigure: arnold-benedict`; **essential**; **no speaking part**. The Park Service quotes him to Gates in a narrator line (`d-cut`, S). His wound is a narrator line, not a scene |
| `fraser` | Brig. Simon Fraser | `redcoat-officer`, mounted `horse-officer` | british | (40, 215), 270 | `scripted` at the British line; `casualty wounded` at `tr-fraser`; `retreat:p-fraser` | P | `historicalFigure: fraser-simon`; **essential**; **no speaking part**. He is seen about 130 m off. His wound is a stagger and a fall, not a close shot. Do not name a shooter (PP, BH [17]) |
| `bru-sgt` | A sergeant of the grenadiers | `brunswick-grenadier` (new; stand-in `redcoat-grenadier` recolored blue) | hessian | (-62, -440), 180 | `line-hold` with `g-seg-bru` | P | Composite; **essential**; German speech shown in English; no accent, no mockery |
| `bru-lt` | A lieutenant of the detachment | `brunswick-officer` (new; stand-in `redcoat-officer` recolored blue) | hessian | (-56, -446), 180 | `line-hold` | P | Composite; **essential**. Breymann is **not placed** (told, not shown) |
| `bru-comrade` | A comrade of your company | `brunswick-grenadier` | hessian | (-70, -436), 180 | `line-hold`; `casualty wounded` at `tr-bru-comrade`; `follow:player` on `interact` | P | Composite, invented; **essential**; no loss counts |
| `am-officer` | An American officer | `continental-officer` | patriot | (-110, -400), 180 | `idle` at the gap until `tr-bru-cabins` | P | Composite; **essential**; speaks one line, "Lay down your arms!" (I). It is **not** Arnold: no source gives the words of Arnold's demand |
| `bru-giver` | A Brunswick soldier giving himself up | `brunswick-grenadier` | hessian | (-52, -470), 90 | `idle` (unarmed: `npc.troop: 'unarmed'`); `follow:player` on `interact` | P | Composite, invented; **essential**; spawned at `tr-back`; no branch targets or hurts him |

**Not placed on purpose:** Gates, Wilkinson, Burgoyne, Breymann, Riedesel and the Baroness, Poor, Learned, Murphy, Balcarres, Speth and every named man of the Native nations. They are named in narrator lines and cards only. The only Black soldier the script can show is one of the pool faces in an American group (section 9).

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-morgan` | Morgan's riflemen (12 shown of about 500) | `rifleman` (new; stand-in `militia-man`) | `long-rifle`, `powder-horn` | 12 | skirmish | (-230, 330), 50 | `skirmish:z-edge`; `npc: { troop: 'rifle', fireAt: 110, breakAt: 0.6 }`; `countsAsLoss: true` | yes |
| `g-dearborn` | Dearborn's light infantry (10 shown) | `continental-private`, worn | `continental-musket`, `bayonet`, `cartridge-box` | 10 | line | (-215, 275), 50 | `line-hold`; `charge-bayonet:m-brit-line` at `tr-break`; `npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 }` | yes |
| `g-brit-line` | Balcarres's light infantry (24 shown of the probe's 1,500 to 1,700) | `redcoat-light-infantry` | `brown-bess-short`, `bayonet`, `cartridge-box-36` | 24 | line | (-10, 240), 270 | `line-hold`; `retreat:p-brit-fall` at `tr-break`; `npc: { troop: 'regular', fireAt: 75, breakAt: 0.35 }` | yes |
| `g-foragers` | Foragers cutting wheat (10 shown) | `redcoat-light-infantry`, shirtsleeves (art ask) | none | 10 | crowd | (45, 240), 90 | `crowd:z-forage`; `flee:m-balcarres` at `tr-fight`; despawned at `tr-forage-gone`; `npc: { troop: 'unarmed' }` | yes |
| `g-brit-guns` | The British guns (two of ten shown, six gunners) | `redcoat-gunner` | `six-pounder` (prop, two) | 6 | crowd | (30, 240), 270 | `idle`; fire is sound and a screen shake (`snd-field-gun`); `flee:m-balcarres` at `tr-break` | yes |
| `g-learned` | Learned's men and the fresh Massachusetts regiments (20 shown) | `continental-private`, worn | `continental-musket`, `bayonet` | 20 | line | (-95, -310), 0 | `idle`; `line-advance:m-redoubt-front` at N3; `npc: { troop: 'continental', fireAt: 50, breakAt: 0.7 }` | no (`tr-cut`) |
| `g-redoubt` | The Brunswick garrison (16 shown of about 200: grenadiers, jägers, Loyalists) | `brunswick-grenadier` | `brunswick-musket`, `bayonet`, `cartridge-box-36` | 16 | line | (-60, -445), 180 | `line-hold`; `retreat:p-bru-woods` at `tr-bru-seg`; `npc: { troop: 'regular', fireAt: 50, breakAt: 0.4 }` | no (`tr-cut`) |
| `g-canadians` | Canadian militia in the cabins (8 shown, two companies) | `militia-man` (dress G; no source) | `brown-bess-short` | 8 | crowd | (-128, -428), 180 | `idle`; `retreat:p-canadians` at `tr-assault`; despawned at `tr-bru-seg`. Side `british` | no (`tr-cut`) |
| `g-bru-guns` | The redoubt's two six-pounders (4 gunners shown) | `redcoat-gunner` recolored blue | `six-pounder` (prop, two) | 4 | crowd | (-60, -432), 180 | `idle`; fire is sound and a screen shake; despawned at `tr-bru-seg` | no (`tr-cut`) |
| `g-seg-bru` | Your company in the Brunswick segment (16 shown) | `brunswick-grenadier` | `brunswick-musket`, `bayonet` | 16 | line | (-60, -445), 180 | `line-hold`; `retreat:p-bru-woods` at N5 `woods`; `npc: { troop: 'regular', fireAt: 50 }` | no (`tr-bru-seg`) |
| `g-seg-canadians` | The Canadian militia, in the segment (8 shown) | same as `g-canadians` | same | 8 | crowd | (-128, -428), 180 | `idle`; `retreat:p-canadians` at `tr-bru-cabins` | no (`tr-bru-seg`) |
| `g-seg-us` | The American column in the segment (20 shown) | `continental-private`, worn | `continental-musket`, `bayonet` | 20 | line | (-100, -330), 0 | `line-advance:m-redoubt-front` at `tr-bru-volley`; alertness 2 so its fire is blank | no (`tr-bru-seg`) |
| `g-us-inside` | Americans in the redoubt at dusk (8 shown) | `continental-private`, worn | `continental-musket`, `bayonet` | 8 | crowd | (-60, -455), 0 | `crowd:z-redoubt-inside`; alertness 1 | no (`tr-back`) |
| `g-prisoners` | Brunswick men who have given up (10 shown) | `brunswick-grenadier` | none (`npc.troop: 'unarmed'`) | 10 | crowd | (-45, -480), 90 | `crowd:z-guard`; the `g-us-inside` men stand guard | no (`tr-back`) |

- **American look.** Hunting shirts for Morgan's riflemen (UC 5.1: "linen overshirt to the knee, belted, with a fringed cape", leaf brown; BH Period details has no Saratoga description of coats, so this is G), worn Continental coats and mixed clothing for the infantry, a few captured British coats. Each man carried over 40 pounds of equipment (NPS Station C, BH [10]). No flag is carried.
- **British and Brunswick look.** British light infantry in short skirts and caps (UC 2, the light-company variant of M12). The **Brunswick dress is a gap**: blue Prussian-style coats and a grenadier cap are G (UC 5.2: five German contingents in blue, "search only" for the grenadier cap), so the first art pass is plain and a museum check is asked (section 14, item 11). The Canadian militia's dress is in no opened source (G).
- **Pool faces and the Black soldiers.** About five percent of the American troops at Saratoga were Black men, in Continental and militia units, the Park Service writes (Station C, BH [10]). The art pool request (as ADR 0012 S-58) asks that `g-learned` and `g-dearborn` include Black men from the pool at about that proportion (one man in twenty). **No source says which units they served in**, and none names a man, so none is named and none is placed in Morgan's corps by claim.
- **Head count.** Peak is the assault: `g-morgan` 12 + `g-learned` 20 + `g-redoubt` 16 + `g-canadians` 8 + `g-bru-guns` 4 + named and composite actors about 8 = about 68. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the garrison is 50 m or more off until the player is at the wall. The Beat 1 peak is `g-brit-line` 24 + `g-morgan` 12 + `g-dearborn` 10 + `g-foragers` 10 + `g-brit-guns` 6 = 62. **The scale is about 1 in 100 for the British probe and about 1 in 40 for the American riflemen;** the History Notes say the game shows a few dozen men where there were thousands.
- **Scripted casualties.** `tr-break`: `casualty g-brit-line dead` (count 5), `wounded` (count 6). `tr-fraser`: `casualty fraser wounded`. `tr-assault`: `casualty g-redoubt dead` (count 3), `wounded` (count 5). `tr-bru-comrade`: `casualty bru-comrade wounded`. They are scaled **up** from the record so the scene reads and **down** for the Americans. Scripted deaths never count toward `losses`.

### 8.3 Props, horses and sounds

- **Props.** Standing wheat (two fields) that becomes trampled after `tr-break`; a road between them; a fence rail at the woods edge; foragers' sickles and sheaves; the British guns (two shown) and limbers; the Balcarres and light infantry redoubts as backdrop earthworks; the Breymann log wall with two six-pounders, **no earth banked outside** (NPS, BH [5]); two log cabins; tents inside the redoubt; the Neilson house at the edge. The Boot Monument, a later memorial, is **not** built (BH Engine and art hints).
- **Horses.** `fraser` and `arnold` are mounted (`horse-officer`, ADR 0018 mounts for NPCs, S-19). No horse is ridden by the player.
- **Sounds.** Section 1.1 lists the ids. No spoken voice. Rifle fire in the wheat, guns on both sides, shouted German and English, the volleys at the redoubt in the last light, and ABT's "darkness covered the ground as the sun set" (BH [3]). No music through the fight.

---

## 9. Depiction and respectful-handling notes

- **Violence and the toggle.** The mission has fighting. The BRIEF's **Blood and Gore toggle** (default on) governs it. On: dark stains and a small spray at close range, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse. **Neither setting** shows a close-up of a wound or any mutilation. No kill counter is shown, scored or recorded in the grade (ADR 0019).
- **No branch hurts a man who is giving up.** The player is never offered violence against a wounded, surrendering or captive man (S-34, D-07). In the American role the Brunswick men who yield are not targets: the engine must treat a man who has put down his musket as not targetable (section 14, item 7). In the Brunswick segment the player has no ammunition (`rounds: 0`) and the Americans' fire is blank, so nothing the player does hurts anyone.
- **The surrender is not a trap.** The Park Service says the Germans fired, went to their tents to reload, fired again when Arnold demanded surrender, and then fled (BH [4][5]). The narrator says exactly that and no more: no one is shown firing from a "pretended" surrender, and no caption says the Germans were treacherous.
- **The Brunswick soldiers.** They were hired out by their prince, and about 3,000 German auxiliaries served with the army (NPS Station C, BH [10]). They fought for pay and duty. The lines give them fear and weariness, not villainy, and nobody is called a "mercenary" in a caption. Breymann is told, not shown: "shot trying to stop his men from leaving; many believe, the Park Service says, his own men shot him" (BH [5]). Sources differ (ABT says his own men after he killed four; Lowell "shot dead"), so the caption gives the Service's hedge and the History Notes name the others.
- **Black soldiers.** A fact (about five percent) and one caption; no named soldier, no invented one, and no claim about Morgan's corps. The art pool request keeps the proportion on screen (section 8.2).
- **Women.** The Baroness Riedesel, three small children and the officers' wives were with the army (BH [13]); Fraser was brought to her cabin on the audio tour's account (BH [7]) but Woodruff has him at the Smith house. The script puts neither on screen; the place is a limit, not a scene.
- **Arnold.** The hero of the day and later the traitor (PP Part 5). The End card and the History Notes say both: "later turned traitor" is a History Notes line (PP, BH). He speaks no line in play; his status is told three ways and the card says "sources differ".
- **Timothy Murphy.** Never the shooter. The name first appears in print in 1845 (JAR, BH [17]); the narrator says so and does not name a shooter.
- **Native content (Tier B).** Section 9.1. In play: none. No Native person, scout, warrior or camp is placed in the fight, because no source opened says what any of them did on 7 October (BH Gaps) and no source describes their dress (NN 2.2 gap). The card is a narrator-only cutscene over landscape shots (no face held), and every sentence in it is the National Park Service's, attributed. `native-nations.md` 2.4: the Park Service's own words, "warriors" and "Iroquois", appear **only inside quotation marks**; the narrator's own words are "Oneida and Tuscarora", "the Stockbridge, who are Mohican", "Fort Hunter Mohawk".

### 9.1 The Tier B checklist (every Native line, with its source)

Checked against `native-nations.md` (Part 2 rules 1 to 10, 2.4, 2.5, Part 4) and ADR 0022. The sources are the two National Park Service pages I re-opened on 2026-12-07 (**W1** Campaign Timeline, updated 9 December 2020; **W2** Station C, updated 26 September 2022). Both are institutional sources, **not nation-run**, and the Credits say so.

| # | Where | The claim, exactly | Source | CREDITS row | Check |
| - | ----- | ------------------ | ------ | ----------- | ----- |
| 1 | `d-allies` line 1 | Native people were at Saratoga, on both sides; the sources used do not say what any of them did on 7 October; none appears in the fight | W1 (the 7 October entry names no Native person) and W2 | Rows "M17: the Native card" (the Campaign Timeline row) and "M17: the Native card (the Mohawk and Seven Nations warriors...)" (the Station C row) | Passes. States a limit, claims no deed (rule 2 respected by not scripting one; BH Uncertain 15) |
| 2 | `d-allies` line 2 | On 20 September 150 Oneida and Tuscarora joined Gates's army, "galvanized by their losses at the Battle of Oriskany" | W1: "Galvanized by their losses at the Battle of Oriskany, 150 Oneida and Tuscarora join Gates army at Bemus Heights." | Same Campaign Timeline row | Passes. Attributed ("The Park Service writes"); exact fragment in quotation marks; the nations are named; the reason is the Service's, not a Native person's words. The number is **150** (W1), not "about 150" |
| 3 | `d-allies` line 3 | The Stockbridge, who are Mohican, were already with the army; the Park Service calls their service as scouts and intelligence gatherers invaluable | W1: "Along with the Stockbridge (Mohican) Indians already present with the army, their service as scouts and intelligence gatherers proves invaluable." | Same Campaign Timeline row | Passes. Fixes a slip in BH, which has "proves valuable" for the Timeline's "proves invaluable" (corrected in `battles/bemis-heights.md` and `native-nations.md` by MD-16b; section 16, Q4 resolved). "Indians" is not repeated in the narrator's words |
| 4 | `d-allies` line 4 | With Burgoyne's army, the Park Service writes, were about 150 "Fort Hunter Mohawk warriors and their families" | W2: "they were joined by Native people, including about 150 Fort Hunter Mohawk warriors and their families" (the sentence is about the British forces in Burgoyne's army) | Station C row | Passes. Quoted inside quotation marks; "warriors" is the Service's word. The **Seven Nations of Canada** sentence ("dozens of Iroquois and Algonquin warriors from the Seven Nations of Canada") is **not on the card** (see limit 15 in 10.2) |
| 5 | `d-allies` line 5 | The Oneida Indian Nation, the Oneida Nation of Wisconsin, the Tuscarora Nation, the Stockbridge-Munsee Community and the Mohawk nation, among them the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke, are present today | NN 1.1 and 1.9 (present-day nations); each nation's own official site, opened 2026-12-07 (MD-16b) | **All rows exist** (MD-16b, 2026-12-07; see below): the Oneida Indian Nation, the Oneida Nation of Wisconsin and the Stockbridge-Munsee Community by widened rows; the Tuscarora Nation, Saint Regis Mohawk Tribe and Mohawk Council of Kahnawà:ke by three new rows | The present-day line is required (rule 4). The names are the nations' own spellings from NN. **It claims no descent from the Fort Hunter group**: it names the Mohawk nation, not a successor of one village |
| 6 | `d-allies`, all lines | No Native person speaks; no word of a Native language is printed; no claim that any nation reviewed the card | NN rules 6 and 7; ADR 0011 D-14 | n/a | Passes |
| 7 | Cast | No Native actor, group or role, so no `camp` field is set (ADR 0020 decision 10). If a later pass adds ambient scouts, the values are: Oneida, Tuscarora and Stockbridge `against-crown`; Fort Hunter Mohawk `crown`; each tied to a named nation. **Recommendation: place none** (dress is an NN gap and no deed is sourced) | ADR 0020 decision 10; NN 2.2 | n/a | Passes |
| 8 | Intro and captions | Native people are not mentioned outside `c-allies` except in the History Notes | n/a | n/a | Passes. The intro says "the American army grows" in no line; it names no nation |
| 9 | History Notes `limits` | The Seven Nations sentence, with the Service's own words in quotation marks and the statement that no source opened names the nations | W2 | Station C row | Passes. The brochure figure (about 400, seen only in a search summary, BH [22]) is **not used**, and the note says why |

**Where sources differ, each is named.** The Oneida, Tuscarora and Stockbridge arrival is W1 alone; no second source disagrees. Arnold's status (NPS person page: "relieved of command"; NPS audio tour: "confined to camp"; an NPS event page, search-only, suggests a myth), Breymann's death (NPS; ABT; Lowell) and where Fraser died (Woodruff's Smith house; the NPS audio tour's cabin) are named in the History Notes with their sources. The Native strength figures differ: W2 gives about 150 Fort Hunter Mohawk plus "dozens" from the Seven Nations; a brochure seen only through a search summary gives about 400. The note names both and uses the first only.

**CREDITS rows (MD-16b, 2026-12-07: every row the card needs now exists).**

- **The card's facts:** the M17 Campaign Timeline row (lines 2 and 3 of the card) and the M17 Station C row (line 4 and limit 8).
- **The present-day line (card line 5):** each nation named has a row citing its own official site, and each page was opened on 2026-12-07 and loaded. Oneida Indian Nation: the existing "Oneidas and the Birth of the U.S." row, widened to M17 (site https://www.oneidaindiannation.org, loaded). Oneida Nation of Wisconsin: the existing row, widened to M17 (https://oneida-nsn.gov, loaded). Stockbridge-Munsee Community: the existing timeline row, widened to M17 (https://mohican-nsn.gov/tribal-history-timeline/, loaded). **New rows:** Tuscarora Nation (https://tuscaroranation.org), Saint Regis Mohawk Tribe (https://www.srmt-nsn.gov) and Mohawk Council of Kahnawà:ke (https://www.kahnawake.com). The rows cite the sites for each nation's name and existence only; no history is taken from them. **Native row count after MD-16b: 73** (61 before; M16's six P rows and six site rows, three of which M17 shares).
- **Q2 resolved:** the line keeps the longer form naming the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke, since both rows now exist. It claims no descent from the Fort Hunter group: BH finds no source linking that group to either community.

The `sources` list (10.1) stays honest about the present-day line: the NMAI guide, the Stockbridge-Munsee Community's own timeline and the five official sites (each with a CREDITS row since MD-16b, each opened on 2026-12-07) stand beside the card as the nations' own pages. None of the five is a statement about the battle, and no nation reviewed the game. **Rows 10 and 15 of 10.2 are the Tier B notes**; row 15 is the one place where the Seven Nations sentence appears. **Restored in MD-19b (2026-12-08):** the History Notes section 10 and 10.1 (the card text, the `dramatized` lines, the `limits` pointer and the `sources` list) were missing from this file, and are rebuilt from this file's own 10.2 limits, 9.1 checklist, section 15 sources and captions, with no new claim. Rows 15 to 18 of 10.2 were added then from 9.1 (rows 4 and 9 and the paragraph "Where sources differ, each is named") so that every source disagreement named there has a `limits` row.

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (rebuilt in MD-19b; word counts from the text below; target 200 or fewer for `whatHappened` plus `dramatized`, M12 test)

**`whatHappened`** (123 words)

> On 7 October 1777 General Burgoyne sent about 1,500 men and ten guns to look at the American left. Morgan's riflemen and Dearborn's light infantry struck them in the Barber wheatfields. Brigadier Simon Fraser was shot while rallying the British right, and the British fell back. The Americans then took the Breymann redoubt, held by about 200 men. Arnold was shot in the left leg and Breymann was killed. The British and Germans lost more than 600 men, the Americans about 150. Native people were at Saratoga on both sides; the Park Service does not say what any did that day. The Oneida Indian Nation, the Oneida Nation of Wisconsin, the Tuscarora Nation, the Stockbridge-Munsee Community and the Mohawk nation are present today.

**`dramatized`** (three short lines, 68 words; 123 + 68 = 191)

1. The rifleman, his sergeant and comrade, the Brunswick soldier, the American officer at the gap and their lines are invented.
2. Gates, Morgan, Dearborn, Fraser, Arnold and Breymann say nothing in play. Wilkinson's and Arnold's words are as the Park Service prints them. No one knows who shot Fraser.
3. No Native person appears in the fight. The distances are folded, and the wall, cabins and weather are the game's.

Where each line comes from: the figures (about 1,500, ten guns, about 200, more than 600, about 150) are the `d-intro`, `d-bru-card` and `d-end` captions and limits 1 and 12 below; Fraser, Arnold and Breymann are `d-end`, `d-cut` and `d-bru-end`; the Native sentence is `d-allies` line 1 and 9.1 row 1; the present-day names are `d-allies` line 5 in the short form (the card's shorter form leaves out the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke, which the cutscene names, because 200 words is the cap); `dramatized` 2 and 3 are limits 3, 4, 5, 6, 11 and 18 and the actor table (8.1).

**`limits`** (shown under its own heading): the 18 rows of 10.2, one sentence each in the data file. Every figure and nation named is given with the source that gives it; none of the contested figures is printed on a card. The `limits` block is long (about 560 words in the lost draft); if the architect wants it shorter, move rows 3, 4, 8 and 13 to the "Learn more" panel and keep the rest.

**`sources`** (schema `SourceRef`: title and URL, all https, none Wikipedia). Each is labelled in the data as institutional, scholarly, popular or the nation's own publication, as in M16 and M18.

1. National Park Service, Saratoga NHP, "Campaign Timeline" (updated 9 December 2020; institutional, not nation-run): https://www.nps.gov/sara/learn/historyculture/campaign-timeline.htm
2. National Park Service, "Station C" (Wilkinson Trail; updated 26 September 2022; institutional, not nation-run): https://www.nps.gov/places/station-c.htm
3. American Battlefield Trust, "The Battle of Bemis Heights": https://www.battlefields.org/learn/articles/battle-bemis-heights
4. National Park Service, Saratoga NHP, "Battle of Bemus Heights": https://www.nps.gov/sara/learn/historyculture/battle-of-bemus-heights.htm
5. National Park Service, "Tour Stop 7: The Decisive Moment": https://www.nps.gov/places/tour-stop-7-the-decisive-moment.htm
6. National Park Service, "The Decisive Moment 7: Breymann Redoubt (continued)": https://www.nps.gov/places/the-decisive-moment-7-breymann-redoubt-continued.htm
7. National Park Service, Saratoga NHP, "Battlefield Road Audio Tour": https://www.nps.gov/sara/learn/photosmultimedia/battlefield-road-audio-tour.htm
8. National Park Service, "Saratoga: The Tide Turns on the Frontier" (Teaching with Historic Places): https://www.nps.gov/articles/saratoga-the-tide-turns-on-the-frontier-teaching-with-historic-places.htm
9. National Park Service, Saratoga NHP, "The Neilson House and Farm": https://www.nps.gov/sara/learn/historyculture/the-neilson-house.htm
10. National Park Service, "Benedict Arnold": https://home.nps.gov/people/benedict-arnold.htm
11. National Park Service, Saratoga NHP, "Frederica Charlotte Louise Riedesel": https://www.nps.gov/sara/learn/historyculture/frederica-charlotte-louise-riedesel.htm
12. Samuel Woodruff, pension application (1832), "Saratoga: 'The royal army continued their retreat'" (American Battlefield Trust primary source, from Dann, *The Revolution Remembered*, 1980): https://www.battlefields.org/learn/primary-sources/saratoga-royal-army-continued-their-retreat
13. Journal of the American Revolution, "The Myth of Rifleman Timothy Murphy and the Power of the Written Word" (March 2013): https://allthingsliberty.com/2013/03/the-myth-of-rifleman-timothy-murphy-and-the-power-of-the-written-word/
14. New York State Military Museum, "Timothy Murphy: Frontier Rifleman": https://museum.dmna.ny.gov/unit-history/conflict/revolutionary-war-1775-1783/timothy-murphy-frontier-rifleman
15. Edward J. Lowell, *The Hessians in the Revolution* (1884), chapter XIII, as reproduced at American Wars (a nineteenth-century secondary account): https://americanwars.org/hessians-revolution/chapter-XIII.htm
16. William L. Stone, *Visits to the Saratoga Battle-Grounds, 1780-1880* (1895 printing; the 1877 account of 7 October), archive.org full text: https://archive.org/stream/visitstosaratogb00stoniala/visitstosaratogb00stoniala_djvu.txt
17. National Museum of the American Indian (Smithsonian), Haudenosaunee Guide for Educators, 2016 (institutional): https://americanindian.si.edu/sites/1/files/pdf/education/HaudenosauneeGuide-2016.pdf
18. Stockbridge-Munsee Community, tribal history timeline (the Community's own publication): https://mohican-nsn.gov/tribal-history-timeline/
19. Oneida Indian Nation, official website (the Nation's own site; named in the closing line, no history taken from it): https://www.oneidaindiannation.org
20. Oneida Nation of Wisconsin, official website (the Nation's own site; as above): https://oneida-nsn.gov
21. Tuscarora Nation, official website (the Nation's own site; as above): https://tuscaroranation.org
22. Saint Regis Mohawk Tribe, official website (the Tribe's own site; as above): https://www.srmt-nsn.gov
23. Mohawk Council of Kahnawà:ke, official website (the Council's own site; as above): https://www.kahnawake.com

The card shows, for each nation-run source, that it is the nation's own publication, and for each other source that it is institutional, scholarly or a nineteenth-century account. It does not say, in any wording, that a nation reviewed, approved or took part in this game (NN Part 4). Sources 17 to 23 stand beside the present-day line only. The ABT battle-facts and map pages (BH [1], [2]) and the search-only items (BH [21] to [25]) are not listed, since no claim here rests on them.

### 10.2 Honest limits (the `limits` rows; a "Learn more" panel under the card; the longer note)

| # | What the script does | Why it is a limit | Status |
| - | -------------------- | ----------------- | ------ |
| 1 | The probe is "about 1,500" | The Trust, the Park Service and Lowell say about 1,500; the Park Service lesson and audio tour say 1,700; the card says about 1,500 and the table says "to 1,700" | Range |
| 2 | The hour is "mid-afternoon" | "A little after 2" (Trust), "early afternoon" (Park Service) and 2:30 to 3:30 (audio tour) differ | Range |
| 3 | Distances are folded | The Barber fields to the Breymann redoubt are about 1.4 km by the sources; the crop is 1.15 km and the Balcarres-to-Breymann leg is the NPS 500 yards | G, flagged |
| 4 | The Breymann wall is about 60 m | NPS tour: about 300 yards; a search summary: about 100 yards and seven feet high; NY State Military Museum: 200 yards (PP) | G; conflict stated |
| 5 | Wilkinson's words and Gates's answer | A memoir written decades later, as the Park Service audio tour quotes it | S |
| 6 | Arnold's "Fun with them" | On the Park Service page with no source named; said to Gates, not to the men | S |
| 7 | Fraser's wound and fall | "In the body" (Trust), "through the body" (Woodruff); the game shows a stagger and a fall at 130 m | Attested; the staging is G |
| 8 | The Canadian militia's dress and the Brunswick dress | In no opened source | G; museum check asked |
| 9 | The Black soldiers | Station C gives about five percent, and no name or unit | Fact and a caption only |
| 10 | The Native people at Saratoga | Section 9.1 | Attested (NPS); no deed scripted |
| 11 | The weather on the 7th | No source; the Woodruff night is clear and frosty | G |
| 12 | Freeman's Farm | About 580 to 600 British and about 320 American (NPS timeline; the lesson says about 600 British); other pages give 567 and 225 (a packet, search-only) | Range; a card line only |
| 13 | The rifle | The game reload is 32 s (WT 6.1 row 5); the sources give about a minute (NPS lesson) to 60 to 120 s (ABT) | Game pace, flagged |
| 14 | The surrender of 17 October | "Nearly 6,000" (Park Service); "about 5,800" (PP from ABT) | Range; the card says nearly 6,000 |
| 15 | The Mohawk and Seven Nations warriors with Burgoyne | Station C writes that about 150 "Fort Hunter Mohawk warriors and their families" joined the British army, and adds "dozens of Iroquois and Algonquin warriors from the Seven Nations of Canada"; it names neither the nations nor their present-day communities. A Saratoga brochure seen only in a search summary gives about 400 warriors; it is not used. The card line uses the Park Service's own words, the Seven Nations sentence stays here, and the game links the Fort Hunter group to no present-day community | Tier B; attested (NPS); no deed scripted |
| 16 | Arnold's status that day | The Park Service's person page says "relieved of command"; its audio tour says "confined to camp"; an NPS event page, seen only in a search summary, suggests a myth. The card says sources differ. "Later turned traitor" is told in these notes | Sources named; the card hedges |
| 17 | How Breymann died, and where Fraser died | Breymann: the Park Service says he was shot trying to stop his men from leaving and that many believe his own men shot him; the Trust says his own men, after he killed four; Lowell says "shot dead". Fraser: Woodruff has him at the Smith house; the Park Service audio tour has a cabin. The game places neither death | Sources differ; told, not shown |
| 18 | Timothy Murphy and Fraser | Fraser fell to someone, and no one knows who. The name Murphy first appears in print in 1845 (Journal of the American Revolution), and the order to kill Fraser is Stone's account of 1877. The narrator names no shooter and Murphy is not placed | Later tradition; not used as fact |

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Set #8 is single-use but low cost (OUT section 4). All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a5-bemis-heights`

| Asset | Low MB | High MB | Note |
| ----- | ------ | ------- | ---- |
| The Breymann log wall (no earth banked outside), two guns, two cabins, tents | 0.45 | 1.2 | Log-wall kit; the six-pounder is reused from the M12 common pack |
| Standing wheat and trampled wheat (two fields), sheaves | 0.30 | 0.8 | The new element; a state swap at `tr-break` |
| Brunswick outfits (`brunswick-grenadier`, `brunswick-officer`, a grenadier cap) | 0.35 | 1.0 | Blue Prussian-style coats; plain until a museum check. Shared with M15's Hessian outfits if the architect makes an Act V German bundle (M15 section 11.1) |
| Rifleman kit (hunting shirt, long rifle, powder horn, worn Continental kit) | 0.25 | 0.7 | The rifle is new; shares the Act IV militia body family |
| Sounds (4 new ids, section 1.1; Low 64 kbps) | 0.15 | 0.15 | Opus mono; the same files on both tiers |
| **Total (estimate)** | **1.50** | **3.85** | Inside the ADR 0010 averages |

### 11.2 Set #8 pack share (the Bemis Heights crop `m1`; not counted above)

One crop of 0.92 km2: farm fields, a ridge, woods and bluffs (MG 6.4). The autumn colour-shift material set (MG 7) and the Balcarres earthworks are shared by nothing else (the set is single-use), so the set pack runs at its average of about 7 MB Low and 20 MB High (G).

### 11.3 Common pack (not counted here)

The musket and cartridge box, the bayonet, `six-pounder`, the militia and civilian pools, `redcoat-light-infantry`, `redcoat-officer`, `redcoat-gunner`, `horse-officer`. The Continental outfits are in the common pack's ART-07 queue (M15).

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

1. `o-wounded` and `d-wounded` (about 9 s).
2. `d-intro` lines 2 and 3 into one line (about 8 s).
3. `d-approach` lines 4 and 5 (about 5 s).
4. `d-bru-card` line 2 (about 7 s).
5. `d-end` line 3, Woodruff (about 10 s).
6. `d-cut` line 2, Arnold's status (about 14 s; it moves to the History Notes, where it already is).

**Never cut:** `c-allies` (the Tier B card) and its present-day line, the `limits` items 7 and 8, or any caption that attributes a quotation. These six trims bring the total to about 12 min 25 s, inside the 12 to 15 band.

### 12.2 `setEnvironment` hours (weather as listed; the engine blends over the transition)

| Moment | Hour | Weather | Blend |
| ------ | ---- | ------- | ----- |
| Start | 14.5 | clear | 1 s |
| `tr-cut` (late afternoon) | 17.0 | clear | 3 s |
| `tr-bru-seg` (near sunset) | 17.2 | clear | 2 s |
| `tr-back` (dusk) | 17.4 | clear | 3 s |
| `tr-end` (dark) | 18.0 | clear | 3 s |

### 12.3 Cutscenes

| Id | Length | Content |
| -- | ------ | ------- |
| `c-intro` | 60 s | Section 3.1 |
| `c-lowered` | 14 s | The rifleman on the hill with his rifle at his side while the line breaks; white-out. `d-lowered` (2 lines, 13.2 s of captions). What-if |
| `c-behind` | 10 s | The hill, the sergeant and the company moving off up the slope, a single figure staying behind; the redoubt in the distance. `d-behind` (1 line, 8.8 s). What-if |
| `c-end` | 54 s | The field at dusk with campfires burning in the British camp; the redoubt in the dark; a Connecticut militiaman's dark field, the burial party at a distance; the Great Redoubt at sunset and rain beginning. `d-end` (6 lines, 52.2 s). No face is held |
| `c-allies` | 52 s | Landscape only: the Barber wheat after the fight, the Hudson, the American heights in the evening, an empty road. `d-allies` (5 lines, 50.6 s). **No figure is held on any shot**, and no costume or ornament is shown for any Native person (NN 2.2 gap) |


---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. **Alertness (ADR 0020 decision 7):** 2 at the start and in the Brunswick segment (volleys are salutes fired high), 3 from `tr-fight` and `tr-approach`, 1 at `tr-back`. Scripted deaths and wounds are `casualty` actions and never count toward `losses`.

| id | `when` | `do` |
| -- | ------ | ---- |
| `tr-start` | objective `o-wheat` active | `checkpoint cp-start`; `setAlertness 2`; `setEnvironment weather clear, hour 14.5, 1 s`; `showMarker m-sgt`; `playSound snd-wheat-rustle at z-forage`; `playDialogue d-hill` |
| `tr-n1` | dialogue `d-hill` done | `startChoice n-wheat` |
| `tr-fight` | timer `t-fight` elapsed | `checkpoint cp-edge`; `setAlertness 3`; `playDialogue d-wheat`; `setBehavior g-foragers flee:m-balcarres`; `startTimer t-forage 12`; `startTimer t-mate 25`; `startTimer t-wheat-max 90`; `playSound snd-guns-balcarres` |
| `tr-forage-gone` | timer `t-forage` elapsed | `despawnGroup g-foragers` |
| `tr-mate-hit` | timer `t-mate` elapsed | `casualty mate wounded`; `setObjective o-wounded active`; `showMarker m-mate`; `playDialogue d-wounded` |
| `tr-mate-carry` | interact `mate` | `setFlag mate-carry true`; `setBehavior mate follow:player` |
| `tr-mate-safe` | all of: flag `mate-carry`, inZone `z-wounded-safe` who `mate` | `setFlag mate-helped true`; `setBehavior mate idle` |
| `tr-break` | any of: groupDefeated `g-brit-line` fraction 0.35; timer `t-wheat-max` elapsed | `setFlag wheat-broken true`; `casualty g-brit-line dead` count 5; `casualty g-brit-line wounded` count 6; `setBehavior g-brit-line retreat:p-brit-fall`; `setBehavior g-dearborn charge-bayonet:m-brit-line`; `setBehavior g-brit-guns flee:m-balcarres`; `setEnvironment weather clear, hour 15.5, 3 s`; `playDialogue d-break` |
| `tr-n2` | dialogue `d-break` done | `startChoice n-fraser` |
| `tr-fraser` | timer `t-fraser` elapsed | `casualty fraser wounded`; `setBehavior fraser retreat:p-fraser`; `playSound snd-shot-distant`; `playDialogue d-fraser`; `startTimer t-cut 4` |
| `tr-cut` | all of: timer `t-cut` elapsed, dialogue `d-fraser` done | `despawnGroup g-brit-line`; `despawnGroup g-brit-guns`; `despawnGroup g-dearborn`; `spawnGroup g-learned`; `spawnGroup g-redoubt`; `spawnGroup g-canadians`; `spawnGroup g-bru-guns`; `switchRole seg-redoubt`; `setEnvironment weather clear, hour 17.0, 3 s`; `checkpoint cp-cut`; `setObjective o-hill active`; `playDialogue d-cut`; `startTimer t-approach 32` |
| `tr-approach` | timer `t-approach` elapsed | `setAlertness 3`; `playDialogue d-approach` |
| `tr-n3` | all of: dialogue `d-approach` done, inZone `z-hill-redoubt` | `startChoice n-redoubt` |
| `tr-assault` | flag `n3-done` | `checkpoint cp-assault`; `playDialogue d-assault`; `playSound snd-field-gun at z-redoubt`; `setBehavior g-canadians retreat:p-canadians`; `setBehavior arnold scripted:p-arnold`; `casualty g-redoubt dead` count 3; `casualty g-redoubt wounded` count 5 |
| `tr-assault-charge` | all of: flag `charging`, inZone `z-redoubt` | `setFlag assault-done true` |
| `tr-assault-cover` | all of: flag `covering`, timer `t-cover` elapsed | `setFlag assault-done true` |
| `tr-bru-seg` | flag `assault-done` | `despawnGroup g-redoubt`; `despawnGroup g-learned`; `despawnGroup g-canadians`; `despawnGroup g-bru-guns`; `spawnGroup g-seg-bru`; `spawnGroup g-seg-us`; `spawnGroup g-seg-canadians`; `setAlertness 2`; `setFlag seg-brunswick true`; `switchRole seg-brunswick`; `setEnvironment weather clear, hour 17.2, 2 s`; `checkpoint cp-bru`; `setObjective o-brunswick active`; `startTimer t-bru-start 1` |
| `tr-bru-start` | timer `t-bru-start` elapsed | `playDialogue d-bru-card`; `startTimer t-bru-comrade 12`; `startTimer t-bru-volley 24` |
| `tr-bru-comrade` | timer `t-bru-comrade` elapsed | `casualty bru-comrade wounded`; `setObjective o-comrade active`; `showMarker m-bru-comrade`; `playDialogue d-bru-comrade` |
| `tr-bru-carry` | interact `bru-comrade` | `setFlag bru-carry true`; `setBehavior bru-comrade follow:player` |
| `tr-bru-comrade-safe` | all of: flag `bru-carry`, inZone `z-bru-wounded-safe` who `bru-comrade` | `setFlag comrade-helped true`; `setBehavior bru-comrade idle` |
| `tr-bru-volley` | timer `t-bru-volley` elapsed | `playSound snd-volley-regulars`; `setBehavior g-seg-us line-advance:m-redoubt-front`; `playDialogue d-bru-reload` |
| `tr-n4` | dialogue `d-bru-reload` done | `startChoice n-line` |
| `tr-bru-cabins` | timer `t-cabins` elapsed | `playDialogue d-bru-cabins`; `setBehavior g-seg-canadians retreat:p-canadians` |
| `tr-n5` | dialogue `d-bru-cabins` done | `startChoice n-demand` |
| `tr-bru-end` | timer `t-bru-end` elapsed | `setFlag bru-end true`; `playDialogue d-bru-end`; `startTimer t-back 13` |
| `tr-back` | all of: timer `t-back` elapsed, dialogue `d-bru-end` done | `setFlag seg-brunswick false`; `despawnGroup g-seg-bru`; `despawnGroup g-seg-us`; `despawnGroup g-seg-canadians`; `spawnGroup g-us-inside`; `spawnGroup g-prisoners`; `spawnGroup bru-giver` (an actor, spawned at the marker); `setAlertness 1`; `switchRole main`; `setFlag back-main true`; `setEnvironment weather clear, hour 17.4, 3 s`; `checkpoint cp-back`; `setObjective o-redoubt active`; `playDialogue d-back`; `startTimer t-giver 14` |
| `tr-giver` | timer `t-giver` elapsed | `setObjective o-spare active`; `showMarker m-bru-giver`; `playDialogue d-spare` |
| `tr-giver-follow` | interact `bru-giver` | `setBehavior bru-giver follow:player` |
| `tr-giver-safe` | inZone `z-guard` who `bru-giver` | `setFlag soldier-spared true`; `setBehavior bru-giver idle` |
| `tr-end` | objective `o-redoubt` complete | `setEnvironment weather clear, hour 18.0, 3 s`; `cutscene c-end` |
| `tr-allies` | dialogue `d-end` done | `cutscene c-allies` |
| `tr-finish` | dialogue `d-allies` done | `endMission o-pass-redoubt` |

`tr-end` waits for `o-redoubt`, which waits for the player to be inside `z-redoubt-inside` after `back-main`. The what-if endings run from the node actions (sections 4 and 5) and the fail from `fc-killed`.

---

## 14. Engine features M17 needs that do not exist yet

Everything below was checked against `src/` on 2026-12-07 by name; "none" means no match in `src/gameplay`, `src/render`, `src/missions` or the registries. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script.

| # | Feature | Why M17 needs it | Exists? | Priority | Fallback if late |
| - | ------- | ---------------- | ------- | -------- | ---------------- |
| 1 | **A player rifle**: 32 s reload, a patched ball, 3 mrad aim cone, no bayonet, 5 percent misfires, accuracy to about 180 m (WT 6.1 rows 5, 13, 22, 26) | The role is a rifleman; "one careful shot at the start, slow follow-ups" is the point of the mission | None. `src/gameplay/weapons` has the musket only (`musket-tuning.ts`, `player-musket.ts`); `rifle` exists as an NPC troop class (`npc-combat-tuning.ts`) | **Needed** | A musket with the rifle's reload and cone, a rifle mesh on it |
| 2 | **Item, outfit and character ids**: `long-rifle`, `brunswick-musket`, `hunting-shirt`, `brunswick-grenadier`, `brunswick-officer`, `rifleman`, `continental-sergeant`, `continental-private`, `continental-officer` | The cast of both roles | None in `SLICE_*` (only `redcoat-*`, `militia-man`, civilians, `sailor`) | **Needed** (art: ART-06, ART-07) | Recolors of `redcoat-grenadier`, `redcoat-officer` and `militia-man` |
| 3 | **Standing wheat that is cut and trampled** (a vegetation state swap at `tr-break`) | "The wheat is the new element" (BH Engine hints) | None | Nice | Static wheat, and a darker, flattened wheat texture swapped by a prop at `tr-break` |
| 4 | **A log redoubt kit**: a wall with no earth banked outside, two gun positions, a gap, cabins, tents | The Breymann redoubt is the second beat | None (level and art) | **Needed** | A low palisade wall prop and a flat tent group |
| 5 | **A same-stage `switchRole` to a segment and back** (`MAIN_ROLE` returns the rifleman where he was left), with groups despawned and spawned between | The Brunswick rewind | Exists in `runtime.ts`; M15 asked for the same test (E-20) and it has not run across a same-stage segment | **Needed** (a test) | End the mission on the Brunswick segment and move `o-redoubt`, the man giving up and `c-end` before it, as M12 does |
| 6 | **A `surrender` behaviour** (ground arms, hands up) | The garrison yields at N5 and the prisoners stand at the end | None. `BEHAVIORS_V1` has no `surrender` | **Needed** | The spawn swap M15 uses: despawn the garrison, spawn the unarmed `g-prisoners`; a caption marks the moment |
| 7 | **A man who has put down his arms, or is wounded, is not a target** for the player or any NPC | "No branch lets the player shoot a man who is clearly giving up" (D-07, S-34); `bru-giver`, `g-prisoners` | To check: E-11b stops a wounded NPC firing; the player's shot still landing is not confirmed (M15 item 14) | **Needed** (check) | `bru-giver` and `g-prisoners` are `essential` and unarmed; they are placed away from the line of fire |
| 8 | **A role with no ammunition and a musket in hand** (`rounds: 0`) | The Brunswick segment | Exists: `RoleDef.rounds` of 0 passes the validator | Needed (a play check) | None needed |
| 9 | **A `casualty` on a mounted actor** (Fraser falls from `horse-officer` and is led off) | The Fraser beat | To check: `casualty` exists; a mounted actor's dismount is not confirmed (ADR 0018 mounts for NPCs) | **Needed** (check) | Fraser is `casualty wounded` and the horse rides off riderless; the narrator line carries the fall |
| 10 | **Assisted walk** (E-08, S-20) for `mate`, `bru-comrade` and `bru-giver`, including the `hessian` side for `bru-comrade` and `bru-giver` | `o-wounded`, `o-comrade`, `o-spare` | Asked in M11, M12, M15 (the pair is an art ask) | **Needed** | The man walks beside the player |
| 11 | **Brunswick and Canadian militia dress** (a museum check) | The segment cast | None; a gap in UC | **Needed** (art) | Plain blue coats and the militia pool |
| 12 | **Field guns firing on cue** (British guns in the wheat, two guns at the redoubt) | "Guns on both sides" | None. `six-pounder` is a prop id; `snd-guns-percy` is a sound only (M13 item 2, M15 item 10) | **Needed** (VFX and sound; casualties are scripted) | Sound only, a screen shake and the `casualty` actions |
| 13 | **A low-sun dusk look** (a long light at 17:00 to 18:00, smoke drifting across it) | "Sun low at the redoubt about 5:00 to 5:30" (BH Engine hints) | Partial. `setEnvironment hour` exists; smoke exists (`smoke.ts`) | Nice | A warm, dim afternoon at 17.0 and a dark sky at 18.0 |
| 14 | **A fixed rule that the `shotsHit` stat counts hits on any NPC**, and that a hit on an `essential` actor still counts | `o-steady` and the `accuracy` metric | To check (S-40: E-07 decides how a hit reaches the runtime) | **Needed** (check) | Drop `o-steady`; keep the `accuracy` weight |
| 15 | **New sound ids** (`snd-rifle-crack`, `snd-wheat-rustle`, `snd-guns-balcarres`, `snd-huzza-assault`) | Section 1.1 | Four new ids | Needed (audio) | Reuse `snd-shot-distant`, `snd-volley-regulars` and `snd-huzza-flank` |
| 16 | **A held-fire order for the player** ("nobody fires until I say so") | `d-hill` line 1 | None; the player may fire any time, as in M11 (`playerFired`) | Nice | The line is a caption only; no mechanic and no penalty |
| 17 | **A caption speaker with no actor** for the narrator-only cutscenes | `c-end`, `c-allies` | Exists (`narrator`) | n/a | n/a |

---

## 15. Sources used for this script

**Pages I re-opened on 2026-12-07 (W):**

- **W1.** National Park Service, Saratoga NHP, Campaign Timeline (updated 9 December 2020): https://www.nps.gov/sara/learn/historyculture/campaign-timeline.htm . The 20 September entry (150 Oneida and Tuscarora, "Galvanized by their losses at the Battle of Oriskany"; the Stockbridge (Mohican) already present; scouts and intelligence gatherers "proves invaluable"), the 7 October entry (about 150 American and about 600 British casualties; "Breymann's Post ... is overrun") and the 17 October entry ("nearly 6000").
- **W2.** National Park Service, "Station C" (updated 26 September 2022): https://www.nps.gov/places/station-c.htm . The Fort Hunter Mohawk and Seven Nations sentence (about the British forces in Burgoyne's army, followed by "The rest of the forces included French Canadians and American Loyalists") and "about five percent of the American troops here at Saratoga were black men".

**BH sources by number** (see `docs/research/battles/bemis-heights.md`, which opened each on 2026-12-03; I opened none of these again): [1] ABT Saratoga; [2] ABT map page; [3] ABT, The Battle of Bemis Heights; [4] NPS, Battle of Bemus Heights; [5] NPS Tour Stop 7; [6] NPS, The Decisive Moment 7; [7] NPS Battlefield Road Audio Tour; [8] NPS, Saratoga: The Tide Turns on the Frontier; [9] NPS Campaign Timeline (W1 re-reads it); [10] NPS Station C (W2 re-reads it); [11] NPS, The Neilson House and Farm; [12] NPS, Benedict Arnold; [13] NPS, Frederica Charlotte Louise Riedesel; [16] Woodruff's pension application, via ABT; [17] JAR, The Myth of Rifleman Timothy Murphy; [18] NY State Military Museum, Timothy Murphy; [19] Lowell, The Hessians in the Revolution, chapter XIII; [20] Stone, Visits to the Saratoga Battle-Grounds. [21] to [25] are search-only in BH and **no claim here rests on them alone** (the Saratoga brochure's about 400 warriors is mentioned in the limits only to say it is not used).

**Other research docs read:** `people.md` Part 5 (Burgoyne, Gates, Morgan, Arnold) and Part 7 (Fraser, Riedesel, Breymann, Dearborn, Murphy); `timeline.md` Section 5 (the Saratoga rows) and the approved-list check; `weapons-and-tactics.md` 1.1, 1.4, 2.4, 6.1 (rows 5, 11 to 13, 22, 26, 28, 30, 36) and 7; `uniforms-and-clothing.md` 5.1 and 5.2; `maps-and-geography.md` 6.4; `native-nations.md` 1.1, 1.9, 2.1 to 2.5, 3, 4.1 and 4.2; `campaign-outline.md` M17 and the Act V intro; `docs/decisions/0012`, `0019`, `0020`, `0022`; the M13, M14 and M15 scripts as format models; `src/missions/schema.ts`, `grading.ts`, `validate.ts`, `registries.ts` and `data/registries.ts`.

**Facts not in the research docs (all marked G in the script):** the player's regiment and company, the rifle ball count, all coordinates and zone sizes, the folded distances, the log wall's length, the positions of the cabins, tents and the gap, the alertness settings, the wounded rifleman and Brunswick comrade, the man who gives himself up, the American officer's call "Lay down your arms!", the clear afternoon, and the light at the redoubt. **Items still to verify before data lock (S or G):** Wilkinson's exchange against the memoir; Arnold's "Fun with them" against the original; Brunswick dress at a museum; the Canadian militia's dress; the park's contour map for the hill and the redoubt.

---

## 16. Data notes and open questions (for MD-17b, `src/missions/data/m17-bemis-heights.ts`)

1. **Registry.** `long-rifle`, `brunswick-musket`, `hunting-shirt`, `brunswick-grenadier`, `brunswick-officer`, `rifleman`, `continental-sergeant`, `continental-private`, `continental-officer` and the four sound ids are not in `SLICE_REGISTRIES`; the validator will reject them until they are added (section 14, items 2 and 15). `side: 'hessian'` on the Brunswick segment and groups is the engine's tag for German auxiliaries and a placeholder colour; no E-18 `camp` is needed (a Native camp only goes with `side: 'native'`).
2. **Actors live in one stage,** so each speaker has one id. `am-officer` stands at the gap from the start of Beat 2 and is Americans-only dressing during the American fight; `bru-giver` is spawned at `tr-back`. If a spawn-by-actor action is not in the schema (only `spawnGroup` is), place `bru-giver` at the start on `idle` in a hidden zone, or make a one-man group `g-bru-giver`; the data builder chooses.
3. **Same-stage segment.** `tr-bru-seg` despawns and spawns groups before the switch and relies on the world returning the main character on `switchRole main` (section 14, item 5).
4. **`o-wounded` flags.** `tr-mate-carry` and `tr-bru-carry` set `mate-carry` and `bru-carry`, so the safe-zone triggers fire only after the player has taken the man's arm.
5. **Expected validator warnings.** N1 and N3 have a `historical` option each, N2 has none (both options are design: accepted, as M12 S-55), N4 has one (`tents`), N5 has one (`woods`). No Native actor, group or role exists, so no camp warning arises.
6. **`c-lowered` length.** Its captions run 13.2 s, so the cutscene is 14 s (section 12.3).
7. **Counts.** 92 caption lines (main path 435.1 s of caption time, 50.7 s more on branches). Tags: P 32, I 53, S 3, V 4, no R, no G in lines.
8. **Lines kept out on purpose:** "Murphy shot Fraser" as a fact (the narrator names the later story and its date); "Arnold led the whole victory"; "Arnold was formally relieved"; any Native deed on 7 October; any word for a Native person; "the Germans were treacherous"; Gates, Morgan, Dearborn, Fraser, Arnold and Breymann as speakers; the "damp October day" of `weapons-and-tactics.md` section 7.
9. **Questions for the architect (recommendation in each).**
   - **Q1. The Brunswick segment's place.** At the redoubt only, as a rewind after N3 (this script), or in the wheat as the sheet has it. *Recommend the redoubt only:* the sources place Breymann's detachment there and the Park Service gives its sequence; the rewind keeps the same-stage test M15 already needs.
   - **Q2 (resolved in MD-16b: the longer form stays, rows exist). The present-day line for the Mohawk.** Name the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke (this script, as M9 does), or say only "the Mohawk nation is present today". *Recommend the longer form only if the architect adds a Credits row for their pages (NN source 64); otherwise the short form.* BH finds no source that links the Fort Hunter group to either community, and the line claims none.
   - **Q3. The Seven Nations of Canada.** Keep them out of the card and in the History Notes `limits` (this script) or add them to the card. *Recommend leaving them out of the card:* no source opened names the nations or their present-day communities, so rule 4 cannot be met in the card.
   - **Q4. The Timeline slip in BH.** BH wrote "proves valuable"; the page says "proves invaluable". **Resolved (MD-16b, 2026-12-07):** corrected in BH and `native-nations.md`.
   - **Q5. Place ambient scouts?** None are placed (this script). *Recommend none:* no deed is sourced, dress is an NN gap, and a silent figure would imply a role the card says no source gives.
   - **Q6. `o-steady` against the `accuracy` metric.** Both measure steady aimed fire. *Recommend keeping both*, since the metric rewards ratio and the objective rewards three chosen hits, and dropping `o-steady` only if the `shotsHit` stat (item 14) is unreliable.
   - **Q7. The outline's 13 minutes.** The beat table gives 13 min 18 s. *Recommend leaving 13 in the master table;* the trims in 12.1 bring it to about 12 min 25 s.

---

## 17. Data file notes and deviations (MD-17c, `src/missions/data/m17-bemis-heights.ts`, 2026-12-09)

The typed file is written, validated against `M17_REGISTRIES` in the new `src/missions/data/registries-m17.ts` (no errors; one accepted warning, `choices[1]: no option is marked historical`, because aiming at a chosen man at Fraser's node is the game's design and not the record's) and covered by `tests/unit/mission-data-m17.test.ts` (47 tests, including six runtime playthroughs on the fake host). It is listed in `unreleased.ts` and NOT exported from `data/index.ts` (ADR 0014). It has 40 dialogue groups and 92 lines (the script's count), 12 actors, 14 groups, 5 cutscenes, 6 checkpoints, 31 triggers, 5 nodes of 3 options plus a hesitate result, 4 outcomes, 5 primary and 4 optional objectives, grade 25/20/25/15/15, 23 History Notes limits and 17 sources. Where this section and an earlier section differ, the data and this section win. Sections 3 to 10 above still carry the first-draft wording of the captions the quote check changed (listed in item 1); the data is the text that ships.

1. **Quotation check at data lock (2026-12-09), and the wording it changed.** Re-read on the pages themselves (WebFetch): the Park Service Battlefield Road Audio Tour, "Battle of Bemus Heights", Tour Stop 7, Campaign Timeline, Station C and Benedict Arnold pages; the American Battlefield Trust battle article and its Woodruff primary source; the Journal of the American Revolution article on Timothy Murphy; Lowell's chapter XIII. **Changes the check forced:**
   - **Wilkinson and Gates** (`d-intro` 5 and 6). The audio tour introduces the lines as "James Wilkinson, the American Deputy Adjutant General, reported the British position to General Gates saying". It does NOT say "years later" or "he wrote". The captions now say the audio tour has Wilkinson say them; the memoir origin is in limit 5 as "not opened".
   - **Arnold, status and the "Fun with them" line** (`d-cut`). Three Park Service pages differ: the person page ("Arnold was relieved of command"; he rode to the field "all against Gates' orders"), the audio tour ("had no command, and was confined to camp due to an altercation with his commander, General Gates"), and the battle page (Arnold returned to camp, updated Gates and asked to lead a reinforcement; the battle page is where the "Fun with them" line is printed, with no source named). The old line 2 ("rode out anyway and led a counterattack against Gates's orders") merged two of them. Now one caption gives the two disagreeing pages and the quotation is attributed to the battle page.
   - **Fraser** (`d-fraser`). The Trust says "in the stomach" and "often identified as Timothy Murphy"; Woodruff says "received a rifle shot through his body" and "supposed to be from one of Colonel Morgan's sharpshooters". The caption quotes Woodruff for the wound; "rallying his men" is dropped (no re-read page says it). The line "no one on the hill can say who fired" is replaced by the attributed 1845 date. "They leave eight guns and more than 400 men in the wheat" was wrong in place: the audio tour says "By 5 PM the British probing column had lost 8 cannon and had suffered more than 400 casualties", so the caption says by five o'clock the column has lost them.
   - **Arnold's wound** is "in the leg" (the battle page: "a leg wound"; the Trust: "in the leg"). Neither says left. The script's "left leg" is out of the captions, the End card and the History Notes, and the test checks.
   - **Dearborn** is Major Henry Dearborn on the audio tour ("light infantry under Major Henry Dearborn"), not Colonel. The actor name and the caption follow the page. Dearborn's reload-cover claim is not on any page re-read, so `d-hill` 4 says only that the light infantry fight beside the riflemen.
   - **Garrison and cabins** (`d-approach`, `d-bru-card`, `d-bru-cabins`). Tour Stop 7: "a mixed group of only 200 Brunswick grenadiers, jaegers, and Loyalists"; the Canadians "were soon driven from their posts, exposing the left and rear". The page says nothing of "log cabins" or "two companies", so the captions say "posted beside it" and "driven from their posts". `d-bru-card` 2 is now Lowell's account (Breymann's corps of about 500, 300 on the reconnaissance, "Breymann and his two hundred men"). The script's "hired out by his prince" has no page behind it (Station C says only that there were "almost 3,000 officers and men" of German auxiliaries; Lowell does not mention hiring), so the caption uses Station C and limit 12 says the usual account is unsourced here.
   - **Intro** (`d-intro` 1 to 4). "Thirty miles north of Albany" and "short of supplies" are dropped (no re-read page says them). The Freeman's Farm line is the Timeline's "about 320" and "about 580". The Clinton sentence is the Timeline's 6 October entry ("belated hope"). "About 1,500" is "1,500 to 1,700": the Trust says 1,500 under Fraser, the audio tour "Over 1700 officers and men". The foragers "forage for grain" (audio tour), not "cut wheat".
   - **Breymann** (`d-bru-end`): the audio tour has him shot "many believe by his own men" while trying to stop them fleeing; the Trust says killed by his own men after killing four who were retreating; Lowell says "shot dead". All three are in limit 11.
   - **Dusk line** (`d-back` 2): the "British leave their right-flank camps ... fires burning" claim is on no page re-read. It is the Trust's "now held a position on the British flank as the sun set and darkness covered the ground", quoted exactly (the old reordered form was not).
   - **End** (`d-end`): Woodruff "helped bury" (his pension application: "we found and assisted to bury between twenty and thirty dead bodies of the royal grenadiers"), and the cold night is "It was a clear, but cold and frosty, night" in his words. Fraser's burial is from the audio tour, his death at eight from Woodruff, the downpour from the Timeline. "Congress holds them ... most stay in America" is dropped (no page re-read); the surrender line is the Timeline's "nearly 6000" plus its sentence "proves America's ability to beat a world-class army". Station C's five percent is quoted exactly, with the Service's word "black".
   - **Times.** No re-read page times the redoubt assault or Arnold's wound. The cards say "late afternoon", "near sunset" and "dusk" in place of the script's "about five o'clock" and "about half past five" (the audio tour's "by 5 PM" is for the first column's losses). Limit 2 says so.
   - **Native card** (`d-allies`). The Timeline's 20 September and Stockbridge sentences are exact. Line 2 is now the whole Timeline sentence in quotation marks (it opens "Galvanized", so the old lower-case fragment would have changed the case); line 3 keeps "proves invaluable" in quotation marks; line 4 quotes "including about 150 Fort Hunter Mohawk warriors and their families" and says the sentence is Station C's, about the British army (the page's sentence before it is about German auxiliaries and the one after it about Canadians and Loyalists). "Seven Nations" stays in limit 16.
   - **Not re-read at data lock (the card no longer carries a production-note limit):** the Park Service lesson (the rifle load of about a minute, limit 20), the "Learned's brigade" wording (Tour Stop 7 says "Learned's men"; the data says men or command), the cabins and two Canadian companies, and the six present-day nation sites. **Search-confirmed only: none.** Every quotation in a caption or limit was read on its page this session.
2. **Segments (deviation from script 1 and 13).** The script returns to `main` after the Brunswick segment, but `switchRole main` returns the player where the main role was left, which is the Barber wheatfield (the runtime sends no spawn for `main`). The return is a third same-role segment, `seg-back`, with the rifleman's role again and a spawn at the south wall of the redoubt (-80, -396, heading 0), so the player walks about 40 m in to `z-redoubt-inside`. The flag `back-main` is `back-in`. `seg-redoubt` is the script's same-role time cut, unchanged. The role cartridges restart at 24 at each rifleman segment (a runtime rule, S-27); `shotsFired` and `shotsHit` are mission-wide.
3. **Hidden actors.** `spawnActor` (E-21b) exists, so every actor that belongs to the redoubt starts hidden (`initial: false`) and is brought in: `sgt-rd`, `arnold`, `am-officer` at the cut; `bru-sgt`, `bru-lt`, `bru-comrade` at the segment; `bru-giver` at dusk. Beat 1 actors (`sgt-co`, `mate`, `morgan`, `dearborn`, `fraser`) are despawned at the cut (`despawnActor`), as are the Brunswick actors at dusk. **The sergeant is two actors** (`sgt-co` on the hill, `sgt-rd` at the redoubt): an actor spawns at one fixed place and the two places are 600 m apart. The art pool should give both the same head; an engine action that moves an actor (a teleport) would let one id do both. `sgt-rd` is sent `goto:m-redoubt-in` at the start of the Brunswick segment so he is inside the redoubt when `d-back` plays (a risk: the walk crosses the garrison's ground; the fallback is a third actor spawned inside).
4. **Behaviours.** `scripted:p-arnold` is not valid (`scripted` takes no argument), so Arnold rides `column-march:p-arnold`. `surrender` (E-21a) exists now: the prisoners are `surrender:z-guard`, `bru-giver` starts on `surrender` and walks `follow:player` when he is led, then back to `surrender` at the guard. M15's ruling kept a spawn-swap surrender; this data uses the engine behaviour because the script's gap 6 asks for it and ADR 0020 decision 7 sets the rest. Question for the architect below. At N5 `ground` only the player yields (the script's "no source says men did"); the company does not get a `surrender` order.
5. **Weapon lock (script gap 16).** `weaponLock { fireBelowAlertness: 3 }` at `tr-start` makes "Nobody fires until I say so" a rule: alertness 2 at the start locks the player's fire, `tr-fight` sets 3 and unlocks it, and the lock stays (a role change does not clear it), so the Brunswick segment (alertness 2, no ammunition) and the dusk beat (alertness 1) stay at no fire. A locked press shows as blocked and counts as no shot. `rounds: 0` still sets the Brunswick segment's ammunition.
6. **Timers and triggers added or changed.** `tr-bru-comrade` now fires on `d-bru-card` done (the script had a 12 s timer inside the 26 s card), then starts `t-bru-volley` at 20 s. `t-assault` is 150 s and drives `tr-assault-late` (the script's 25 s was never read, and the wall is about 110 s away), so a player who stops on the way cannot hold the mission. `tr-end` waits for `o-redoubt` and for `t-linger`, a 20 s timer started when `d-spare` finishes, so the optional man is available; a first play runs about 13 min 40 s of wall time, inside the 12 to 15 band (cutscenes 180 s). `tr-giver-safe` only sets the guard behaviour; `o-spare` completes by its condition. `tr-mate-safe` and `tr-bru-comrade-safe` are objective `onComplete` actions (`unpair`, flag), as M16 does for its pairs, and use `pair assist` rather than the S-20 `follow:player`. The two what-if options set no done flag (N3's starts the assault); every other option and hesitate result does. The closing cutscenes are chained in `tr-end` (`c-end`, `c-allies`, `endMission`), since actions after a cutscene wait for it.
7. **Registries.** `registries-m17.ts` adds three characters (`rifleman`, `brunswick-grenadier`, `brunswick-officer`), two outfits (`hunting-shirt`, `brunswick-grenadier`), one item (`brunswick-musket`) and four sounds (`snd-rifle-crack`, `snd-wheat-rustle`, `snd-guns-balcarres`, `snd-huzza-assault`). It reuses `continental-sergeant` (Act V list), `continental-private`, `continental-officer` and `continental-musket` (Act VI list), `long-rifle` (already in the slice list since E-21b), `six-pounder` and the slice ids. The script's `snd-field-gun` is not a registered id anywhere; the field guns use `snd-guns-percy`, as M15 does.
8. **Terrain id.** `pack: 'set-08-saratoga'`, `terrain: 'set-08-saratoga-m1'` follows S-50 and the outline's set numbering (#8 Saratoga). **Neither `set-03-frontier` (M16) nor `set-08-saratoga` is in `assets-src/pipelines/specs/packs.json` yet**: that file has only `common`, `set-05-lexington` and `set-04-boston` entries, so the set ids are the outline's numbers and the names are the proposals of M10's S-50 form, to be added when ART builds those packs.
9. **Cutscene lengths.** `c-intro` 60 s (five shots; captions 53.6 s). `c-end` is four 15 s shots (60 s; its captions run 57.4 s against the script's 54 s because the re-read lines are longer) and `c-allies` four 15 s shots (60 s; captions 56.4 s against 52 s). `c-lowered` 14 s and `c-behind` 10 s as scripted.
10. **Objectives and groups.** `o-steady` is switched on at `tr-start` and reads the `shotsHit` stat. Markers not in the script: `m-hill-redoubt`, `m-redoubt-in`, `m-bru-comrade` (objective markers). Group sides: the Canadians are `british`, the garrison and its guns `hessian`. The foragers and the British guns have no scripted casualty beyond the line's. The Balcarres guns fire as sound only (`snd-guns-balcarres`).
11. **Native card checklist (section 9.1) after the data.** No Native actor, group or role, so no `camp` (the test checks); no Native speaker; the card's lines are narrator-only; every Park Service quotation is exact; "Indians" appears only inside the Oneida Indian Nation's name; no self-name, no regalia, drum or whoop id; the present-day line claims no descent from the Fort Hunter group and no review (asserted in the test). The Seven Nations sentence is in limit 16, not on the card.

**Engine needs (section 14, updated).** Built since the script: `surrender` (E-21a), `spawnActor` and `holdFire` (E-21b), the `weaponLock`, the pair walk (E-08c) and the `long-rifle` item id. Still needed: item 1 (the rifle's reload, cone and ranges in play, not only the id); item 3 (standing and trampled wheat); item 4 (the log redoubt kit); item 5 (a same-stage `switchRole` freeze and thaw: the first build runs it three times, to `seg-redoubt`, `seg-brunswick` and `seg-back`); item 9 (`casualty` on a mounted actor: Fraser's fall from `horse-officer`, with the horse riderless as the fallback); item 12 (field-gun fire on cue); item 13 (the dusk look); item 14 (the `shotsHit` stat counting a hit on an `essential` actor); an actor teleport (the sergeant); the `goto` of `sgt-rd` across the redoubt; item 11 and the Brunswick and Canadian art (UC 5.2). No boat or other profile is named.

**Questions.** None for the user. For the architect: (a) accept the third segment `seg-back` for the return (item 2); (b) accept two sergeant ids (item 3) or ask for an actor teleport; (c) `surrender` behaviour on the prisoners and the man who yields, against M15's spawn-swap ruling (item 4); (d) the `weaponLock` for the held fire (item 5); (e) the cards' "late afternoon, near sunset, dusk" in place of the script's clock times (item 1); (f) limit 23 keeps the not-re-read list on the card or moves to the Codex; (g) the terrain and pack ids against the pipelines' pack list (item 8).

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N2 `officer` (aim at the officer on the horse) is now marked `historical` as the likeliest reading; the accepted warning is gone and a limit says no source records which man any rifleman aimed at. The game does not say the act happened.


**Update 2026-12-11 (MD-14).** The two what-if endings that follow a spoken answer (refusing Fraser, staying behind the redoubt) now start their cutscene from a trigger when the answer is done (`tr-end-lowered`, `tr-end-behind`), so the captions no longer stack. The caption splitter also cut `d-allies` lines 4 and 5 (the present-day nations list), so the card has six lines.


**Update 2026-12-11 (MD-16).** `t-approach` 28 to 32 s, `t-back` 12 to 13 s and `t-fraser` 5 to 6 s (the two Fraser options), so each caption starts after the one before it ends.
