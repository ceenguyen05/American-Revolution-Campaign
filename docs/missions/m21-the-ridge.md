# M21. The Ridge (`a6-kings-mountain`): mission script

> **Status:** DATA WRITTEN (MD-21c, 2026-12-09; section 17). Earlier status: FIRST COMPLETE PASS (MD-21a, historian-mission-designer B, 2026-12-08); revised in MD-21b (2026-12-08) for the architect's MD-21a rulings: the stricter `c-catawba` (Q4) is applied, so `c-catawba` is two lines and 24 s, WFAE's photo caption is in History Notes limit 18 only, and the length totals, section 9.1, section 16.2 and section 16.4 follow it. Build-ready script in prose and tables that map one to one onto `MissionDef` (schema v3 with the ADR 0012, 0015, 0018, 0020 and 0023 additions). No data file yet: the typed file will be `src/missions/data/m21-the-ridge.ts` (a later task). Section 14 lists the engine features the script needs that do not exist yet, and section 16 the data notes, CREDITS rows and open questions for the architect.
> **Tier:** **B for the mission** (`native-nations.md` 4.1: "M20, M21 and M22 and the Act VI southern-war notes (Catawba, Cherokee ...)"). The Native content is one narrator-only note (`c-catawba`) and the History Notes `limits`. The line-by-line checklist is section 9.1, with the CREDITS row for every Native claim. No nation was contacted and none has reviewed this script (ADR 0011 D-14); nothing in the game says or implies that one did.
> **Approved by:** ADR 0011 (M21 on the approved list), ADR 0019 (Act V outline decisions; the script-format rulings), ADR 0020 decisions 7 to 13 (alertness, kills and losses, `camp`, pairs), ADR 0021 and ADR 0022 (neutral wording where sources differ; Native source handling for every act), ADR 0017 (D-37, the model for quoting a nation's own words in quotation marks), ADR 0012 and ADR 0023. Choices here never change M22.
> **Primary source:** `docs/research/battles/kings-mountain.md` (cited as **KM**, by section or source number). Other cites: **PP** = `people.md`; **TL** = `timeline.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **NN** = `native-nations.md`; **MG** = `maps-and-geography.md`; **OUT** = `campaign-outline.md`. Pages I re-opened on 2026-12-08, saved as raw page text and read in full (not a fetch summary), are the **W** list in section 15. Where KM differs from a raw page, the raw page wins and the difference is named.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning |
| ----- | ------- |
| **V** | Exact wording (or an exact fragment) from a page I opened. The row names the source |
| **S** | Standard published wording, reported later or second-hand. Check against the original before it goes on screen |
| **P**  | Paraphrase of something a source says happened or was said, in modern English |
| **I** | Invented by me to carry documented events. The History Notes say so |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2): an actor id or `player`. **Choice tags** (H, N, B, G): **H** = the best-scoring option (schema tone `heroic`), **N** = neutral, **B** = bad (tone `dark`, play goes on), **G** = a design frame with no source behind it. An option that is also what the record shows carries `historical: true`. A *what-if* is tone `dark` plus `endMission` to a `whatif` outcome and carries no grade.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). The ridge runs northeast to southwest on a bearing of 54 degrees, so every number below is computed from two values, `t` (metres along the crest from the south-western end, 0 to 550) and `o` (metres out from the crest on the south-eastern side; negative is the north-western side). Every number is **G** (blockout) until the park's trail map and lidar are in; the script depends on relationships, not on exact positions.

**Wording rules (ADR 0021, ADR 0022).** The Loyalists are neighbours on the other side, not villains: in the narrator's voice they are "Loyalists" or "Loyalist militia", never "Tories" (the word appears only inside a quotation, in a History Note) and never "rebels" or "savages". Both sides' dead "died" or "were killed". Contested points use neutral words ("sources differ") and **name each source**: the firing after the surrender, the court at Bickerstaff's, Ferguson's death, the strengths and the casualty figures. **No Native person speaks in this mission and none appears on the field**: the Catawba note is a narrator-only cutscene. No word of a Native language is printed. The Catawba self-name that the Nation's page prints is not on any card (ADR 0022). Dialogue is gender-neutral toward the player where the role is not fixed; the main role is a man (the column was a body of men) and so is the Loyalist segment.

---

## Summary

- **Premise.** 7 October 1780, about three in the afternoon (the Park Service handbook; Allaire and the Royalist letter say about two). More than 900 picked Patriot militiamen (the NPS handbook: "certain to have exceeded 900"; ABT 910), picked from about 1,790 at the Cowpens, rode all night through a drizzling rain, hitched their horses a mile off and went in on foot round a rocky ridge held by 1,104 Loyalists (NPS) under Maj. Patrick Ferguson, a British regular and the only non-American on the field. About 100 Provincials stand with about 1,000 militia, most from the Carolinas. Campbell's Virginians take the south-east slope. The Loyalists drive the climbers down with the bayonet more than once (three times by the handbook's count) and each time the riflemen rally behind trees and rocks and return. The other columns close the ring along the north and east slopes. Ferguson is struck from his horse trying to break out; Capt. Abraham de Peyster takes command and surrenders. For a time some Patriots keep firing into the crowd, some because they did not know a surrender had begun and others to avenge Buford's men at the Waxhaws (NPS); Campbell and Shelby stop it. Patriot officers condemn dozens of the prisoners at Bickerstaff's on 14 and 15 October, and nine are hanged.
- **Roles.** You are **a Virginia militiaman of Campbell's column** (composite, male, G): a rifle, no bayonet. A **Loyalist segment** (`seg-crest`) puts you on the crest for about two minutes as **a Loyalist militiaman** (composite, G), from the wagons to the surrender, and hands you back to the Patriot role at the clearing. Ferguson, Campbell, Shelby and de Peyster are silent NPCs.
- **Shape.** One map (set #9 `set-09-carolinas`, a Kings Mountain crop of 0.60 km2, no second crop). Four beats and one segment: the foot of the slope and the first climb (Beat 1), the bayonet charge and the rally (Beat 2), the ring and the push along the slope (Beat 2c), the Loyalist crest (the segment, a rewind), and the clearing at the surrender (Beat 3). Then the close (`c-end`) and the **Catawba note** (`c-catawba`).
- **Four choice nodes** (3 options each, plus a hesitate result): the approach (N1) and the bayonet charge (N2) in the Patriot role; the surrender seen from the crest (N3) in the Loyalist segment; and the prisoners (N4) back in the Patriot role. **Three outcomes:** one pass, one fail (killed) and one what-if (standing by while a comrade calls for revenge).
- **Violence.** No branch lets the player shoot a man who is surrendering or has surrendered (D-07). The Loyalist segment has `rounds: 0` and live fire off, so it is a scripted walk. The firing after the surrender is an **NPC act** the player can stop or witness, shown at 35 m or more with no close view. Harm to the Loyalists is shown as plainly as harm to the Patriots (NN 2.1 rule 9 is for Native harm, and the same restraint applies here).
- **Native note (Tier B).** `c-catawba`, narrator only, two lines (19.9 s of captions in a 24 s cutscene): the Catawba Indian Nation's own sentence on the Revolution, quoted and attributed, with the statement that the page does not name Kings Mountain; and a present-day line. WFAE's photo caption (quoted, labelled a news photo caption that names no source) and the statement that no other opened source places Catawba men on the ridge are in the History Notes `limits` only (limit 18), by the architect's ruling on Q4 (ADR 0022, the stricter reading). No Native person is placed or speaks.
- **Length.** 11 min 23 s on a first play that does all three optional tasks (section 2): inside the sheet's 10 to 12. A first play that skips every optional task is 9 min 28 s (32 s under the sheet's 10, 88 s over ADR 0007's 8-minute floor; not under 9 minutes, so nothing is padded). The mission clock (play only) is 8 min 7 s. The Q4 ruling cut `c-catawba` from 44 s to 24 s.
- **Not in the mission:** "Tories" in the narrator's voice, a Loyalist as a stage villain, "Give them Buford's play" or "Tarleton's quarter" as attested cries, a kill count, "Robert Young killed Ferguson" as fact, Ferguson's "king of the mountain" and "damned banditti", the sword fight with Williams, Campbell ordering riflemen to fire into the prisoners as fact, the claim that every Overmountain man was Scotch-Irish, "1,800 Overmountain Men", a named Black soldier given a spoken line, John Brody on screen, a Native person on the ridge, a Cherokee or Catawba claim for any man, and any killing of a man who has given himself up.

## Changes from the outline sheet (OUT, M21)

The sheet is the approved plan; these differences are deliberate and each is put to the architect in section 16. `campaign-outline.md` is being edited by historian A, so none of these is applied there yet: they are a list for a later sync.

1. **The Loyalist role is a segment, not an "or".** The sheet says "a Virginia militiaman ... or a Loyalist militiaman". The script plays both: the Patriot role for the climb, a same-stage rewind to the crest (`seg-crest`, `rounds: 0`) for the Loyalist side of Ferguson's fall and the surrender, and the return to the Patriot role at the clearing. It follows M15 and M17 (ADR 0019). The segment is the one place the player is a Loyalist neighbour, which the sheet's "civil war" premise asks for. If the same-stage `switchRole` fails its test, the fallback in section 14 item 2 moves the segment to the end.
2. **Four nodes, not three.** The sheet's three nodes are N1 (approach), N2 (bayonet charge) and a surrender node with a Patriot and a Loyalist reading. The script has N1 and N2 in the Patriot role, **N3 the surrender in the Loyalist segment** (lay down your musket, wait, or stay with the men still firing) and **N4 the prisoners in the Patriot role** (the sheet's third node: step between, hold fire, or stand by while a comrade calls for revenge). The sheet's Loyalist "answer the order to charge" is **not** a node: the sources put the bayonet charges with the Provincials and the best-trained militia (NPS lesson), no source gives a militiaman a choice, and a fifth node would take the mission past 12 minutes (section 16, Q2).
3. **The what-if has no grade.** The sheet's what-if is "stand by while the shooting spreads (graded down, never played as an act)". A what-if ends the mission and carries no grade (ADR 0003 item 5), so N4 `stand` plays a narrator-only cutscene (`c-stand`) and ends the mission without a score. A capped pass is the alternative (section 16, Q3).
4. **Objectives.** The sheet's primary ("take your place on the slope and survive the assault, or hold the crest") becomes five (`o-place`, `o-assault`, `o-ring`, `o-crest`, `o-surrender`) so the grade engine has primaries to count, and its optionals ("help the wounded; protect a surrendering man") become three (`o-neighbour`, `o-loy-neighbour`, `o-protect`).
5. **Grade.** The sheet says "choices, comrades saved, prisoners protected". The script weights `objectives` 20, `optional` 35, `choices` 45, so comrades saved (two optionals) and prisoners protected (one) carry 35 points and the four choices carry 45. No `casualties`, `time` or `accuracy` metric (section 7).
6. **The Catawba note: the stricter reading (Q4, ruled) and one attribution that differs from the sheet.** The first pass kept WFAE's photo caption and a statement that no other source places Catawba men on the ridge on the card, as the sheet allows. The architect ruled the stricter reading (ADR 0022, MD-21a rulings): `c-catawba` keeps the Nation's sentence with the statement that the page does not name Kings Mountain, and the present-day line; the caption and the statement moved to History Notes limit 18 in MD-21b. As to the attribution, the sheet says "a museum mural caption puts Catawba warriors at Kings Mountain, reported by WFAE with the Nation's archivist quoted", and KM Forces and "Native people" say the same. **Read as raw page text, the WFAE page says otherwise:** the sentence "Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780" is WFAE's own photo caption under a picture of "Mural in downtown Kings Mountain depicting what the area probably looked like around the time of the Revolutionary War". It is not a caption of the Kings Mountain Historical Museum and it is not a quotation of the archivist. The line "supported the patriots at almost every major battle and skirmish that took place in the South" is the reporter's, not the archivist's. The archivist, Ensley Guffey, is quoted only on the population ("from 1,000 to about 300"), the 1775 delegation's terms, and that Catawba men "served as scouts, as skirmishers, as backcountry guides"; none of it names Kings Mountain. Limit 18 attributes the caption to WFAE, calls it a news photo caption and says it names no source.
7. **The prisoner counts are checked against the raw pages.** The sheet gives "30 NPS, 32 Campbell, 36 JAR, 12 Encyclopedia.com". Read raw: the NPS handbook has 30 condemned and 9 hanged; Campbell's narrative has 32 condemned and 9 executed; JAR (2021) has 36 condemned; Encyclopedia.com says **30 were tried and convicted, of whom 12 were condemned to death and 9 hanged**; Allaire's diary and the Royalist letter both say 30 were condemned. Nine were hanged in every account. `c-end` prints the sheet's four figures, and the History Notes give all of them.
8. **Strengths.** The sheet says "about 900 picked men" and "about 1,000 Loyalists (about 200 were away foraging)". The raw pages: the NPS handbook says the picked party "exceeded 900" and the Loyalists numbered 1,104; the 200 foragers are the NPS lesson's figure for the militia; ABT's box says 910 against 1,125. The intro says "more than 900" and "1,104 ... by the Park Service count", and the History Notes carry the rest.
9. **The hour.** The sheet gives no hour. The script uses about three o'clock (the NPS handbook) and names Allaire's "about two o'clock" in `d-climb` (limit 4).
10. **The crop is 880 by 680 m (0.598 km2),** the sheet's 0.6, and the ridge is **not folded**: its 550 m (600 yards, NPS) fit the crop. The player starts on the south-east slope near the middle (`t` = 270), so the walk to the clearing is about 200 m, not 450 m. The crest widths follow KM's 3DEP rule (a plateau of 40 to 100 m with a bare crest line of 20 to 40 m).
11. **Length.** The sheet's 10 to 12 stands; the beat table gives 11 min 23 s with all three optionals and 9 min 28 s with none (section 2).
12. **Doc differences to sync (`kings-mountain.md`); (a) to (d) were applied in MD-21b on 2026-12-08 and are marked "Corrected 2026-12-08" where they stand, (e) is still open.** (a) KM Forces, "Native people" (4) and Uncertain row 27 call the Catawba line "one museum mural caption", and attribute "supported the patriots at almost every major battle and skirmish" to the archivist; both belong to WFAE (item 6). (b) KM source 17 says the Catawba Indian Nation's site is `catawbaindian.net` "(not opened)"; the page opened today is https://catawba.com/about-the-nation. (c) KM does not carry the Loyalist claims, from the Royalist letter (read as raw text today), that Campbell ordered the prisoners shot if they were attacked on the march and that on 15 October he ordered his men to fire on de Peyster and the officers and then on the men if Tarleton came up; limit 12 names them as one side's claims. (d) KM calls the Overmountain Victory page "no author"; the page's own header reads "Copyright © 2024 by Bob Sweeny" and "Updated December 31, 2024", and it names no sources. (e) KM and `native-nations.md` 1.8 do not carry the NPS lesson's sentence that before settlement the Kings Mountain area "was considered a buffer zone between the Catawba and Cherokee Indian nations", or ABT's sentence that the backcountry settlements "had fraught relationships with the neighboring Cherokee and Shawnee Nations" (limit 19).

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a6-kings-mountain` |
| `act`, `order` | 6, 21 |
| `title` | The Ridge |
| Title card (built from `date`, `place`) | **KINGS MOUNTAIN, SOUTH CAROLINA, 7 OCTOBER 1780** / *Mid-afternoon*. Role line under it: *You are a Virginia militiaman.* |
| `date` | `{ start: '1780-10-07', label: 'October 7, 1780, mid-afternoon' }` (the NPS handbook and the NPS tour have the alarm "about 3 p.m."; Allaire and the Royalist letter "about two o'clock"; Campbell "in the afternoon"; the hour is a range, KM Uncertain row 3) |
| `place` | `{ name: 'Kings Mountain ridge', region: 'South Carolina', lat: 35.142, lon: -81.380 }`. The point is the centre of KM's own 3DEP query window (35.1395 to 35.1450 N, 81.3835 to 81.3755 W), so it is **G** to a few hundred metres |
| `role` | `{ title: "A Virginia militiaman of Campbell's column (composite)", sex: 'male', side: 'patriot', outfit: 'hunting-shirt', loadout: ['long-rifle', 'powder-horn'], rounds: 20 }`. **Male, fixed**: the column was a body of men and no opened page puts a woman on the field. **20 balls** is G (no source gives the issue; a rifle fires about eight shots in this mission at the 32 s reload of M17). **No bayonet**: the NPS handbook says the Patriots "had no bayonets". The outfit and item ids are the M17 proposals (UC 5.1 for the hunting shirt; section 8) |
| `targetMinutes` | `[10, 12]` |
| `map` (start stage) | `pack: 'set-09-carolinas'`, `terrain: 'set-09-carolinas-m1'` (ADR 0012 S-50: the crop number is the level builder's to confirm; M20 uses `-m3` and Cowpens is the other crop), `sizeMeters: [880, 680]` (0.598 km2), `spawn: { position: (46, 0, 72), headingDeg: 324 }`; zones, markers and paths in 1.1 and 1.2 |
| `stages` | None. One map |
| `segments` | One. **`seg-crest`**: `role: { title: "A Loyalist militiaman (composite)", sex: 'male', side: 'loyalist', outfit: 'loyalist-militia', loadout: ['militia-musket', 'cartridge-box'], rounds: 0 }`; card `date: { start: '1780-10-07', label: 'October 7, 1780, mid-afternoon' }`, `place: { name: 'Kings Mountain ridge, the crest', region: 'South Carolina' }`; spawn (138, 0, -108), heading 234. Card on screen: **A LOYALIST MILITIAMAN** / *The crest, the same afternoon*. **`rounds: 0` is deliberate** (M17's Brunswick segment): it keeps the segment a scripted walk, so the player never shoots a Patriot and never shoots a man who has given himself up. The side is `loyalist`, the engine's tag for Provincials and militia on the Crown's side. The dress is a gap (UC; section 8): "no page I opened gives the Provincials' dress on 7 October" (KM Period details) |
| `environment` | `{ startHour: 14.5, weather: 'overcast', season: 'autumn' }`, no `timeScale`. Time moves by `setEnvironment` (section 12.2). `overcast` is the nearest value: the rain stopped in the afternoon and the ground is wet |
| `intro` | `{ cutscene: 'c-intro', seconds: 60 }` |
| Location set | #9 Carolinas (S11), a Kings Mountain crop `m1` of 0.598 km2 (OUT section 4: "Kings Mountain ridge ... 0.6; rocks and boulders are the one new prop family"). The pine-oak kit is shared with Cowpens; the October colour-shift material set is shared with the autumn sets (MG 7, G) |
| Sensitivity tier | **B** (OUT; NN 4.1): sections 9 and 9.1 |

### Weather, light, moon and season (research basis: KM "Weather, moon and light"; every claim re-read on the raw pages)

- **Rain.** The NPS handbook: the picked men "rode through the night toward their objective under the cover of a drizzling rain", with "bags, blankets, or even hunting shirts" wrapped round the flintlocks. Encyclopedia.com: "It had rained during the night, and a light drizzle kept up after daylight." Campbell's narrative: "The forenoon of the day was wet." ABT ("Hunting for Loyalists"): "When the rain finally relented on the afternoon of October 7." Bob Sweeny's Overmountain Victory page (a named author; no sources) says "Rain set in" on the ride and "The rain ceased" in the afternoon. Allaire's diary and the Royalist letter do not mention rain on the 7th. The game: **overcast, no rain in play**, wet ground, a dripping wood, damp bark; the night ride is a caption line in the intro and is not shown.
- **Sun (G).** Sunrise 6:05, sunset 5:35 p.m. local mean time; the sun stands about 38 degrees up at 2:00, 29 at 3:00, 18 at 4:00 and about 6 at 5:00 (KM, computed). Under cloud the light is flat and the shadows are soft; the end card is lit for dusk (hour 17.3).
- **Moon (G).** A waxing gibbous about 74 percent lit, rising about 3:15 p.m. (KM, computed). No source mentions it and it is not shown.
- **Ground and growth.** A stony, mostly bare crest; steep slopes with large trees and boulders; "widely spaced trees ... little or no underbrush" (NPS, "The Forest": "Many accounts of the battle describe the ridge top as bare, with widely spaced trees along the slopes of the mountain"); the tree line "almost to its top" (NPS handbook); a "mature hardwood forest with scattered stands of pine" (NPS lesson). Leaf colour on 7 October is in no opened page (KM): autumn colour is an art decision (G).
- **Wet powder.** None in play. The locks were wrapped the night before; by the fight the weather had cleared. The sergeant's first line tells the player to strip the wrapping (`d-form`).

---

## 1.1 Map geography for the level team (all G)

**Crop.** One window of 880 m east to west by 680 m north to south (0.598 km2). The ridge is **550 m long** (the NPS handbook's 600 yards) on a bearing of 54 degrees, from the south-western summit (the highest point, where the Centennial Monument stands) to a broader north-eastern end with Ferguson's camp, the wagons and the clearing where the surrender took place (NPS: the clearing "has changed little since 1780"). **The ridge is not folded.** The crest is 17 to 28 m above the ground 100 m to either side, the plateau 40 to 100 m wide and the bare crest line 20 to 40 m inside it (KM "For the engine", 3DEP, G); the slope outside the plateau drops about 10 to 17 m in 60 m, which is about 10 to 16 degrees (the character controller's slope limit is 45 degrees, `src/physics/character.ts`). The hitching ground, a mile away, is off the map.

**Distances kept (flagged).** The player starts on the south-east slope near the middle of the ridge (`t` = 270, Campbell's right-centre column took "the southeastern" slope, NPS), 85 m out from the crest. From the spawn to the foot is 24 m, to the rock band below the crest 58 m. **Walking distances:** foot to rocks 34 m; rocks to the second spring 34 m; spring to the view point 85 m; view point to the clearing's edge 85 m; clearing edge to the guard 16 m. At the game's 1.5 m/s on foot (G, as M12; about 0.9 m/s on the slope and 1.0 m/s with a wounded man) the whole Patriot walk is about 270 m. The Loyalist segment starts 31 m from where Ferguson falls, so he is a near NPC in the segment and a distant rider (110 m) from the Patriot's view point (PP: "a distant NPC for the Patriot role, a near NPC for the Loyalist role").

**Positions.** `t` is metres from the south-western end along the crest, `o` metres out from it on the south-east side. Coordinates are computed from them (bearing 54 degrees; the south-western end is (-222, 162)).

| Place | `t`, `o` | Centre (x, z) | Note |
| ----- | -------- | ------------- | ---- |
| The hitching ground (off-map) | 270, 115 | (64, 96) | "About a mile from the ridge" (NPS). The player spawns 30 m in from it |
| `z-start` (spawn) | 270, 85 | (46, 72) | r 8. The column forms here. Heading 324 (north-west, toward the crest) |
| `z-foot` ("the foot of the slope") | 270, 62 | (32, 53) | r 12. The rally ground: the handbook says the riflemen "rallied at the foot" |
| `z-slope-low` (first trees and rocks) | 270, 45 | (22, 39) | r 12. Scattered large trees and boulders; the first cover |
| `z-slope-high` (the rock band under the crest) | 270, 28 | (12, 26) | r 12. Where the climb ends in Beat 1 and the charge arrives. The Loyalists hold the crest above, behind "a chain of rocks" (Campbell) |
| The bare crest (the Loyalist line) | 270, 0 | (-4, 3) | `z-crest`, box 18 m wide along 80 m of crest. Closed to the player in the Patriot role by a boulder band and a steep face (a level-side limit, section 14 item 8) |
| `z-spring-2` (a spring on the south-east slope) | 300, 42 | (45, 19) | r 8. The NPS tour: two springs, to which "the wounded of both sides are believed to have made their way"; their positions are in no opened page, so both are G |
| `z-ne-view` (the view point, where the Patriot role ends Beat 2c) | 385, 40 | (113, -32) | r 12. Ferguson's camp is 110 m ahead |
| `z-clearing-edge` (the approach to the surrender) | 470, 35 | (178, -86) | r 18. N4 starts when the player enters it |
| `z-guard` (where the prisoners are held) | 470, 52 | (188, -73) | r 12 |
| `z-camp` (Ferguson's camp, the wagons, the clearing) | 490, 0 | (174, -126) | r 40. The camp was "near the northeastern end of the ridge" (NPS). **A few wagons, no breastwork**: Campbell says the wagons were drawn across the end "by which they made a strong breast-work", and the NPS lesson says Ferguson "prepared no breastworks" (KM Uncertain row 13) |
| `z-clearing` (the surrender) | 500, 0 | (182, -132) | r 32. The NPS "site of the surrender" |
| `z-spring-1` (a spring on the north-west side) | 440, -28 | (117, -120) | r 8. The Loyalist segment's wounded man is helped here |
| `z-ravine` (the north and north-east base, where the other columns formed) | 500, -80 | (135, -197) | box 200 by 60. "A ravine around the northern and northeastern base" (NPS) |
| The south-western summit (Campbell and Shelby hold it) | 20, 0 | (-206, 150) | `z-sw-summit` r 25, backdrop only, 480 m from the clearing |
| Ferguson's fall (the traditional spot) | 480, -14 | (158, -132) | `m-ferguson-fall`. The small NPS marker; "Cleveland's lines near the northeastern crest" |

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-start`; `z-foot`; `z-slope-low`; `z-slope-high`; `z-crest`; `z-spring-2`; `z-ne-view`; `z-clearing-edge`; `z-guard`; `z-camp`; `z-clearing`; `z-spring-1`; `z-ravine`; `z-sw-summit`; `z-ring-w` circle (-3, -47) r 25 and `z-ring-e` circle (169, -48) r 25 and `z-ring-n` circle (163, -193) r 25 (where the other columns come from; spawn points for `g-pat-ring`).

**Markers.** `m-sgt` (48, 61), `m-foot` (32, 53), `m-rocks` (12, 26), `m-charge-stop` (19, 35), `m-mate-b` (30, 25), `m-spring-2` (45, 19), `m-ne-view` (113, -32), `m-edge` (178, -86), `m-prisoner` (183, -96), `m-guard` (188, -73), `m-clearing` (182, -132), `m-spring-1` (117, -120), `m-loy-mate` (141, -112), `m-ferguson-fall` (158, -132), `m-flag` (178, -124).

**Paths.** `p-fall` (the column falls back): (12, 26), (22, 39), (32, 53), (36, 62). `p-prov-back` (the Provincials return up): (19, 35), (8, 18), (-4, 3). `p-push` (the column follows the line along the slope): (12, 26), (38, 10), (75, -7), (113, -32). `p-loy-ne` (the Loyalists are pushed along the crest): (-4, 3), (60, -35), (120, -85), (166, -120). `p-ferguson` (the break-out): (179, -128), (168, -140), (158, -132). `p-seg-climb` (Patriots climbing in the segment): (146, -63), (155, -90), (168, -118). `p-prisoners` (the crowd settles toward the guard): (182, -132), (186, -100), (188, -73). `p-campbell` (the colonels come to stop the firing): (206, -82), (194, -102), (186, -112).

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** New: `snd-rifle-crack` (M17 proposes it too), `snd-yell-climb` (the climbers' shout: **a men's shout, not a Native sound**; section 9), `snd-whistle-silver` (Ferguson's silver whistle, NPS), `snd-bayonet-rock` (steel on stone), `snd-volley-ragged` (a militia volley fired downhill), `snd-woods-drip` (a dripping wood after rain, a quiet loop). Reused: `snd-volley-regulars` (the Provincials' volley), `snd-shot-distant`, `snd-huzza-regulars`. **No music through the fight** (`music.md`). No birdsong or insects: no source mentions them (G).

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play, with the intro. Fixed beats use the caption lengths in section 6 (`captionDurationMs`, speed 1, rule `max(1.5, 0.6 + 0.06 x characters)`). Choice time is 10 s each. On foot the budget assumes 1.5 m/s (G, as M12), about 0.9 m/s climbing the slope and 1.0 m/s with a wounded man. Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze. **Optional** rows are the three optional tasks, counted because a first competent play does them.

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | Title card inside; `c-intro` (captions 50.9 s) | C | 60 |
| 1a | The foot: `d-form` (20.5 s) while the player walks 24 m to `z-foot` | P | 24 |
| N1 | The approach | Q | 10 |
| 1b | The N1 result (about 5 s), `t-first` 5 s, the climb of 34 m to the rock band with `d-climb` (20.1 s) and `d-volley` (7.4 s), one or two shots | P | 50 |
| 2a | The charge: `d-charge` (10 s), the N2 result inside it, the fall back of 34 m to the foot | P | 35 |
| N2 | The bayonet charge | Q | 10 |
| 2b | Back up the slope: `t-prov-back` 13 s, `d-rally` (11.8 s), the return climb of 34 m | P | 45 |
| 2b opt | A wounded neighbour: `d-wounded` (5.6 s), the pair walk of 34 m to `z-spring-2` (about 35 s), `d-wounded-safe` (3.7 s) | P | 45 |
| 2c | The ring and the push: `d-ring` (17.3 s) over the walk of 85 m to `z-ne-view` | P | 65 |
| ho 1 | Segment card (`seg-crest`) | K | 4 |
| S1a | The crest: `d-loy-card` (30.4 s) | P | 30 |
| S1b opt | A wounded neighbour: `d-loy-wounded` (3.5 s), the pair walk of 24 m to `z-spring-1` (about 25 s), `d-loy-spring` (11 s) | P | 40 |
| S1c | Ferguson falls: `d-loy-fall` (25.1 s) | P | 25 |
| N3 | The surrender, from the crest | Q | 10 |
| S1d | The N3 result (about 8 s), `d-loy-fire` (15.3 s) | P | 23 |
| ho 2 | Return card (the Patriot role) | K | 4 |
| 3a | Back on the slope: `d-back` (18.6 s) over the walk of 85 m to `z-clearing-edge` | P | 57 |
| N4 | The prisoners | Q | 10 |
| 3b | The N4 result (about 6 s), `d-cease` (11.9 s) | P | 18 |
| 3b opt | A man who has given himself up: `d-protect` (6.5 s), the pair walk of 16 m to `z-guard` and back, `d-protect-safe` (4.4 s) | P | 30 |
| 4a | `c-end` (captions 61.4 s) | C | 64 |
| 4b | `c-catawba` (captions 19.9 s), the Tier B note (two lines) | C | 24 |
| | **Total** | | **683 s = 11 min 23 s** |

By category: play 487 s (Beat 1 74, Beat 2 190, the segment 118, Beat 3 105), cutscene 148 s (`c-intro` 60, `c-end` 64, `c-catawba` 24; the what-if `c-stand` is a branch, 28 s), cards 8 s, choices 40 s. Cards and choice freezes hold the clock (S-5, S-32). **Without the three optional tasks the total is 568 s = 9 min 28 s.** (The Q4 ruling took 20 s off `c-catawba`: 703 s became 683 s and 588 s became 568 s.)

**Mission clock (S-5).** `elapsedSeconds` counts play only: **487 s (8 min 7 s)** for a first competent run with the optionals, about 372 s (6 min 12 s) without. The 8-minute floor (ADR 0011 R-B, S-22) is a **wall-time** floor measured on a first play with the intro: met with 3 min 23 s to spare (1 min 28 s with no optional task). The sheet's band is 10 to 12 minutes: a play that does all three optionals is at 11 min 23 s and a play that does none is 32 s under 10 minutes (and above 9 minutes), so section 12.1 gives the cuts for a run over and the adds for a run under.

**Compression.** The real fight ran about an hour from the first shot to the surrender (the NPS handbook: "the bloody 1-hour engagement"; Allaire: "an hour and five minutes"). The game compresses it to about seven minutes of play and one rewind: the light is moved by `setEnvironment` hours (section 12.2), and the three bayonet charges of the handbook are shown as one played charge with the later ones told in `d-rally` and `d-ring`.

### 2.2 Beats in one line each

1. **Intro.** Ferguson's message, the muster at Sycamore Shoals, the night ride in the rain, the Park Service's count of the Loyalists, the role.
2. **The foot of the slope (Beat 1a).** The horses are hitched; the sergeant gives the commanders' order; the player walks to the foot (**N1**).
3. **The climb (Beat 1b).** The pickets, the first shot, tree to rock; the Loyalists fire downhill, high.
4. **The charge (Beat 2a).** The Provincials come down with the bayonet (**N2**); the column falls back to the foot.
5. **Back up (Beat 2b).** The riflemen return from cover; a neighbour is hit and is helped to a spring (optional).
6. **The ring (Beat 2c).** The other columns close the ring; the Loyalists are pushed along the crest toward their camp; the player follows the line to a view of the camp.
7. **The Loyalist crest (the segment).** A Loyalist militiaman by the wagons; a neighbour hit and helped to the north spring (optional); Ferguson falls; de Peyster surrenders (**N3**); the firing does not stop at once.
8. **The clearing (Beat 3).** Back in the Patriot role: a flag is up and shots are still being fired; the player enters the clearing's edge (**N4**); Campbell and Shelby stop it; a man who has given himself up is taken to the guard (optional).
9. **The close.** The count of the dead, Dr. Johnson, Bickerstaff's and the nine, Cornwallis's delay, the Black soldiers' claims; then the Catawba note.

### 2.3 Tuning notes

- **The pace is the player's, with fallback timers.** The first charge arrives when the player reaches the rock band (`o-place` complete) or 75 s after `tr-first`, whichever is first (`t-charge-fb`); the ring closes 60 s after the rally call (`t-ring`). A player who stops is carried along; a player who is fast waits at most a few seconds.
- **Optional tasks cost walking time, not timers.** The wounded neighbour's spring is on the way along the slope, so the extra distance is about 10 m; the Loyalist spring is 24 m from the segment's spawn and back; `o-protect` is 16 m each way. If a playtest runs long, the Loyalist optional is the first to go to a caption (section 12.1).
- **Climbing time.** The slope is about 10 to 16 degrees and the climb is 34 m, so the budget's 40 s for the climb with fire is generous; the one risk is the cover pauses, which the sergeant's lines (`d-volley`) invite.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 60 s, `intro.seconds` = 60)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 4 | Black, then the title card | KINGS MOUNTAIN, SOUTH CAROLINA, 7 OCTOBER 1780 / Mid-afternoon. Role line: *You are a Virginia militiaman.* | |
| 1 | 24 | A trail through a wet hardwood wood, grey light, drizzle; a line of riders in blankets, far off, then nearer, no face held | The march of the volunteers, told over the trail | i01, i02 |
| 2 | 9 | Close on hands and gun locks wrapped in cloth and hunting shirts | "bags, blankets, or even hunting shirts" (NPS) | i03 |
| 3 | 13 | A rocky wooded ridge from the north-west in flat afternoon light, a bare crest, small figures and a few wagons at the far end, smoke | The ground the fight will use; the Park Service's count over the ridge | i04 |
| 4 | 10 | Men getting down from their horses and hitching them in a wet wood; cut to play at `z-start` | The horses are left a mile off | i05 |

Control passes at `z-start` at about half past two. Objective on screen: *Take your place on the slope.* The intro's captions run 50.9 s inside 60 s, starting at about 4 s. **No Native figure appears in any shot.** The ride at night is told, not shown, because the cutscene cannot set the weather (section 14 item 12).

Why these lines: Ferguson's message through the paroled Samuel Phillips and "a well-known account" (NPS handbook; the wording is reported, KM Attested words); the gathering at Sycamore Shoals on 25 September, the snow of 27 September and the 1,790 at the Cowpens (NPS handbook); the picked men "exceeded 900", the drizzling rain and the wrapped locks (NPS handbook); the Park Service's count of 1,104 and its sentence that, apart from Ferguson, every one was an American (NPS handbook and NPS "Patriots and Loyalists"); the role line is invented (I).

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 5 and `optionalTotal` is 3.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-place` (initially active) | Take your place on the slope | `m-rocks` | Player in `z-slope-high` | none |
| `o-assault` (active from `tr-rally`) | Rally and go back up the slope | `m-rocks` | all of: flag `rally-called`, player in `z-slope-high` | none |
| `o-ring` (active from `tr-ring`) | Follow the line along the slope | `m-ne-view` | Player in `z-ne-view` | none |
| `o-crest` (active from `tr-seg`) | Keep your place on the crest | `m-flag` | Flag `flag-up` | none |
| `o-surrender` (active from `tr-back`) | Reach the surrender at the clearing | `m-edge` | Flag `ceased` | none |

The sheet's primary ("take your place on the slope and survive the assault, or hold the crest") is `o-place`, `o-assault` and `o-crest`; `o-ring` and `o-surrender` carry the player to the two places the sheet's last node needs (Changes 4).

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-neighbour` | Help a wounded neighbour to the spring | `m-mate-b` | Flag `neighbour-helped` | Starts at `tr-wound`. Interact, then an assisted walk (S-20; the explicit `pair`, ADR 0020 decision 11). The sheet's "help the wounded"; the spring is the place the NPS says the wounded of both sides made for. A composite (G) |
| `o-loy-neighbour` | Help a wounded neighbour to the spring | `m-loy-mate` | Flag `loy-neighbour-helped` | Starts at `tr-loy-wound`, in the segment. The Loyalist mirror of `o-neighbour` (the sheet: "help a wounded comrade to the spring (Loyalist: the two springs are documented as the wounded's goal)", KM Objectives) |
| `o-protect` | Take a man who has given himself up to the guard | `m-prisoner` | Flag `protect-helped` | Starts at `tr-protect`. The sheet's "protect a surrendering man". He is a wounded Loyalist at the edge of the crowd with no musket. Interact, then an assisted walk to `z-guard`. No branch lets the player strike him |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | player dead | `o-fail-killed` | You fell on Kings Mountain. The Park Service counts 28 Patriots killed and 62 wounded and the Trust counts 157 Loyalists killed. Other sources differ. |
| what-if | N4 `stand` | `o-wi-stand` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6). **Player exposure** is an engine tuning target for E-11, not data (S-18); targets are in 7.5. **Not a fail, on purpose:** staying at the foot (N1 `hold`), hiding (the sergeant sends the player up), pressing forward (the engine's bayonet wound is the only cost), laying down the musket in the segment, leaving a wounded man, and standing by at the clearing (N4 `stand` is the what-if, not a fail). Nobody can die from a player branch except the player: every other casualty is scripted.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | The intro | The foot of the slope, the column forming |
| `cp-first` | N1 resolved (`tr-first`) | The foot or the slope, the first shots, 15.0 |
| `cp-rally` | N2 resolved (`tr-rally`) | The foot, the Provincials falling back, 15.3 |
| `cp-seg` | The segment's card (`tr-seg`) | The Loyalist crest, 15.4 |
| `cp-back` | The return to the Patriot role (`tr-back`) | The view point above the clearing, 15.8 |

---

## 4. Choice nodes (four)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (H, N, B, G as in the legend), what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* ends the mission as a discovered branch and carries no grade. No choice changes M22. Card labels are 60 characters or fewer. `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`. **Every node is a design frame**; the Source line of each node says what the record supports and the History Notes say which parts are design. Validator note: N4 carries no `historical` option (no source says anyone stepped between the prisoners and the fire; the sources say Campbell and Shelby stopped it), so it draws the "no option is marked historical" warning, accepted as M12's was (S-55).

### N1. The approach (`n-approach`, Beat 1a, speaker `sgt`)

**Trigger:** the player in `z-foot` with `d-form` done. **Source:** the NPS handbook: the columns "moved rapidly into their preassigned positions", "seeking cover in the wooded ravines"; Campbell's men took the south-east slope. No source reports men hiding, though the ride was long and the men "showed the effects of the tiring overland march" (NPS handbook): `hide` is G. KM Choice points 1: "Documented: columns moved into position in wooded ravines".

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `climb` "Climb with Campbell's column" | **H** | **Historical**, heroic | `d-n1-climb` | `setFlag climbed true`; `setFlag n1-done true`; `showMarker m-rocks`; `startTimer t-first 5` | +1 |
| 2 | `hold` "Hold at the foot until the column is up" | **N** | Neutral | `d-n1-hold` | `setFlag held true`; `setFlag n1-done true`; `showMarker m-rocks`; `startTimer t-first 12` | 0 |
| 3 | `hide` "Take cover behind a rock and stay there" | **B, G** | Dark | `d-n1-hide` | `setFlag hid true`; `setFlag n1-done true`; `showMarker m-rocks`; `startTimer t-first 8` | -0.75 |
| Hesitate | (timer) | | Neutral-bad | `d-n1-hesitate` | As option 2 | -0.25 |

**What the first choice does.** It sets the pace of the first shot and the sergeant's line. `hold` and `hide` do not stop `o-place` (the player climbs when the sergeant calls) and the climb is the same for everyone; the weights carry the difference.

### N2. The bayonet charge (`n-charge`, Beat 2a, speaker `sgt`)

**Trigger:** `d-charge` done. **Source:** the NPS handbook: the Tories "charged and drove them down the slope at the point of the bayonet. Though they had no bayonets, the patriots rallied at the foot ... Taking cover behind trees and rocks, the two patriot commands again forced the Tories to retreat toward the crest"; Robert Campbell's narrative: the Virginians "obstinately stood until some of them were thrust through the body ... they were forced to retreat. They were soon rallied". The record supports `fall`. `stand` is what some men did before they fell back (Campbell); no source reports a man pressing forward into the bayonets, so `press` is G. The riflemen had no bayonets, so a charge uphill into steel is the one thing the sources do not show. KM Choice points 2 and Disputed row 12 (two, three or "several" charges: the game plays one).

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `fall` "Fall back with the charge, then return from cover" | **H** | **Historical**, heroic | `d-n2-fall` | `setFlag fell-back true`; `setFlag n2-done true`; `setBehavior g-va-col retreat:p-fall`; `showMarker m-foot`; `startTimer t-prov-back 13` | +1 |
| 2 | `stand` "Fire from where you stand" | **N** | Neutral | `d-n2-stand` | `setFlag stood true`; `setFlag n2-done true`; `startTimer t-prov-back 14` (the Provincials reach the rock band; the engine's bayonet rule may wound the player, 7.5) | 0 |
| 3 | `press` "Press forward into the bayonets" | **B, G** | Dark | `d-n2-press` | `setFlag pressed true`; `setFlag n2-done true`; `startTimer t-prov-back 11` (the same bayonet rule; the sergeant calls the player back) | -0.75 |
| Hesitate | (timer) | | Neutral-bad | `d-n2-hesitate` | As option 2 | -0.25 |

### N3. The surrender, from the crest (`n-surrender-l`, the Loyalist segment, speaker `loy-sgt`)

**Trigger:** `d-loy-fall` done. **Source:** the NPS handbook: Capt. de Peyster "assumed command and attempted to rally the confused surviving Tories and Provincials, but his efforts were useless and he ordered a surrender"; the Royalist letter of 31 January 1781 and Allaire's diary: he saw it "impossible to form six men together" and thought it "necessary to surrender, to save the lives of the brave men who were left"; Campbell's narrative: he "raised a flag and called for quarters"; Encyclopedia.com: "shots from those who tried to fight back and white flags from those who tried to surrender", and Ferguson "having to cut down white flags" (one account, KM Uncertain row 7). The record supports `ground`. The segment has `rounds: 0`, so `resist` is a place to stand, not a shot.

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `ground` "Lay your musket down and raise your hands" | **H** (the Loyalist mirror) | **Historical**, heroic | `d-n3-ground` | `setFlag grounded true`; `setFlag n3-done true`; `setFlag flag-up true`; `startTimer t-loy-fire 11` | +1 |
| 2 | `wait` "Keep your place by the wagons and wait for the colonels" | **N** | Neutral | `d-n3-wait` | `setFlag waited true`; `setFlag n3-done true`; `setFlag flag-up true`; `startTimer t-loy-fire 4` | 0 |
| 3 | `resist` "Stay with the men who are still firing" | **B, G** | Dark | `d-n3-resist` | `setFlag resisted true`; `setFlag n3-done true`; `setFlag flag-up true`; `startTimer t-loy-fire 12` | -0.75 |
| Hesitate | (timer) | | Neutral-bad | `d-n3-hesitate` | As option 2 | -0.25 |

Every option sets `flag-up`: de Peyster's surrender does not depend on the player, and `o-crest` completes with it.

### N4. The prisoners (`n-prisoners`, Beat 3, speaker `sgt`)

**Trigger:** the player in `z-clearing-edge` with flag `back-done`. **Source:** the NPS handbook: "A number of patriots continued to fire into the group of defenseless Tories, because it was not known that a surrender had begun. Others fired upon the Tories to avenge the merciless slaughter of Col. Abraham Buford's patriot force"; Encyclopedia.com: "only with great difficulty did Shelby and Campbell finally stop the rebel firing", with Shelby's account that men "continually coming up ... continued to fire, without comprehending in the heat of the moment what had happened"; ABT: "surrendering men became targets for revenge"; Campbell's narrative: the flag was taken up and "the firing immediately ceased". **The sources differ on confusion versus revenge and on how quickly it stopped; the History Notes say so.** No source says that any man stepped between the prisoners and the fire (G). No branch lets the player fire on a man who has surrendered (D-07).

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `shield` "Step between the prisoners and the fire" | **H** | Heroic | `d-n4-shield` | `setFlag shielded true`; `setFlag n4-done true`; `casualty g-prisoners wounded` count 2; `startTimer t-cease 6` | +1 |
| 2 | `watch` "Hold your fire and stand by" | **N** | Neutral | `d-n4-watch` | `setFlag watched true`; `setFlag n4-done true`; `casualty g-prisoners dead` count 2; `casualty g-prisoners wounded` count 4; `startTimer t-cease 12` | 0 |
| 3 | `stand` "Stand by while a comrade calls for revenge" | **B, G**, what-if | **Dark, what-if** | (none: the cutscene carries `d-stand`) | `cutscene c-stand`; `endMission o-wi-stand` | n/a (0; a what-if carries no grade) |
| Hesitate | (timer) | | Neutral-bad | `d-n4-hesitate` | As option 2 | -0.25 |

**What the first two options do.** The scripted casualties fall at 35 m or more from the player on the crowd (never a close view, no blood detail in either Blood and Gore setting beyond a fall and a desaturation pulse) and never count as `losses` (S-16). That `shield` ends the firing six seconds after the player steps in and `watch` twelve is **a design consequence, not a sourced one** (G): the History Notes say that no source says anyone stepped between. The player never fires in this node.

**Hooks, strongest first:** N4 (the surrender as a choice the player can only stop or witness, with the sources' disagreement on screen), N3 (the same moment from the neighbour's side), N2 (the one place the record and the design agree: fall back and return), N1 (the approach as a plain duty).

---

## 5. Outcomes and the end-of-mission summary

Three outcomes, so the branch tracker reads "1 of 3 outcomes discovered" on a first pass. One is a pass, one is a fail and one is a what-if. A what-if is recorded as discovered but carries no grade. There is no capped pass: every choice already moves the grade (section 7).

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-ridge` | pass | The Ridge | The mission reaches `c-catawba` with the player alive | You climbed Kings Mountain with Campbell's column, saw the surrender from both sides and reached the clearing. The Park Service counts 28 Patriots killed and 62 wounded and the Trust 157 Loyalists killed and 698 taken. Other sources differ. | none |
| `o-fail-killed` | fail | Killed on the Ridge | `fc-killed` | You fell on Kings Mountain. The Park Service counts 28 Patriots killed and 62 wounded and the Trust counts 157 Loyalists killed. Other sources differ. | none |
| `o-wi-stand` | what-if | Standing By | N4 `stand` | You stood by while a comrade called for revenge. The Park Service says some men did not know a surrender had begun and others fired to avenge Buford's men. The sources do not agree which it was, and the game does not show what followed. | none |

Every outcome is reachable: `o-wi-stand` by N4 `stand`, `o-fail-killed` by `fc-killed`, `o-pass-ridge` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `climb` | You climbed with Campbell's column. |
| N1 `hold` | You held at the foot until the column was up. |
| N1 `hide` | You took cover behind a rock and were sent up the slope. |
| N1 hesitate | You froze at the foot, and the sergeant sent you up. |
| N2 `fall` | You fell back with the charge and returned from cover. |
| N2 `stand` | You fired from where you stood and were called back. |
| N2 `press` | You pressed forward into the bayonets and were called back. |
| N2 hesitate | You froze while the bayonets came down the slope. |
| N3 `ground` | You laid down your musket and raised your hands. |
| N3 `wait` | You kept your place by the wagons and waited for the colonels. |
| N3 `resist` | You stayed with the men who were still firing, and were told to put it down. |
| N3 hesitate | You froze until the sergeant told you to put it down or stand clear. |
| N4 `shield` | You stepped between the prisoners and the fire. |
| N4 `watch` | You held your fire and stood by. |
| N4 `stand` | You stood by while a comrade called for revenge. |
| N4 hesitate | You froze until the sergeant told you to do something or stand clear. |

---

---
## 6. Caption dialogue

Dialogue is captions only (ADR 0023). Each line has a speaker, an optional `to` (who is being addressed, so the face turns and the lip-sync targets the right head), a tone, a delivery note where it matters, a source tag and a duration. Duration is the engine's rule, `max(1.5, 0.6 + 0.06 x characters)` seconds, so the table values are a floor, not a script for the cut.

**Path column.** M = main path. B = a branch line, heard only if the player picks that option, or an optional task, or a trigger that depends on play.

**Tags.** V = verbatim from a source I opened (the source is named in the attested table below); P = paraphrase of a source, in modern English; I = invented in period register to carry documented events, named as invented in section 10; G = a game frame. No line is tagged G. **No line puts words in the mouth of Ferguson, de Peyster, Campbell, Shelby or Dr. Johnson.** The only words of Ferguson are two sentences the NPS handbook prints from his letters (the 6 October letter in `d-loy-card`; the message through Samuel Phillips in `d-intro` is a paraphrase of "a well-known account"), in the narrator's voice. The words of de Peyster come from a Loyalist officer's letter, in the narrator's voice. "I'm king of the mountain", "such damned banditti", "I will not stop until night ... " and Campbell's "For God's sake, don't shoot!" are not used (the first two and the last appear only on one unsourced page, KM Attested words; the third is Shelby's on the ride, not needed). The one cry heard in the what-if is invented and says so.

**Speakers.** `narrator`, `player`, `sgt` (a sergeant of Campbell's Virginians), `mate-a` (a neighbour of your company), `mate-b` (the wounded neighbour), `loy-sgt` (a sergeant of the Loyalist militia), `loy-mate` (a Loyalist neighbour), `fire-pat` (a Patriot rifleman at the edge of the crowd), `prisoner` (a Loyalist who has given himself up). `ferguson`, `de-peyster`, `campbell`, `shelby` and `johnson` have no lines. The player's lines are short and carry no sex-marked address. **No Native speaker has a line.**

**Counts.** 73 caption lines; 320.5 s on the main path and 153.9 s more on branches (the N results, the optional tasks and the what-if cutscene). Tags: I 33, P 24, V 16. The intro's captions run 50.9 s inside its 60 s; `d-end` 61.4 s inside 64 s; `d-catawba` 19.9 s inside 24 s.


#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; the captions run inside its 60 s, starting at about 4 s. All narrator.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | In September 1780 Major Patrick Ferguson sent word over the mountains. By a well-known account that the Park Service repeats, he would hang their leaders and lay their country waste if they did not stop opposing the Crown. | neutral |  | P | 13.9 |
| 2 | M | narrator |  | Volunteers gathered at Sycamore Shoals, crossed the Blue Ridge in snow and joined Carolina militia. By 6 October about 1,790 men were at the Cowpens. | neutral |  | P | 9.5 |
| 3 | M | narrator |  | More than 900 picked men rode on that night in a drizzling rain, with their gun locks wrapped in bags, blankets and hunting shirts. | neutral |  | P | 8.5 |
| 4 | M | narrator |  | The Park Service counts 1,104 men with Ferguson on Kings Mountain: about 100 Provincial soldiers and about 1,000 militia. Apart from Ferguson, it writes, every one of them was an American. | neutral |  | P | 11.9 |
| 5 | M | narrator |  | It is mid-afternoon on 7 October. You carry a rifle in Campbell's column of Virginians. You have no bayonet. | neutral |  | P (role line I) | 7.1 |

#### 1a The foot of the slope (play)

**`d-form`**. Plays at `tr-start` while the player walks the 24 m to `z-foot`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | A mile from the ridge the horses are hitched and the men go in on foot, in two lines of two columns. Campbell's men take the south-east slope. | neutral |  | P | 9.1 |
| 2 | M | sgt | player | Strip the wrapping off your lock. It has rained since last night. | neutral |  | I | 4.5 |
| 3 | M | sgt | player | Don't wait for the word of command. Let each one of you be your own officer and do the very best you can. | determined |  | V | 6.9 |

#### N1 result: climb with the column (`climb`)

**`d-n1-climb`**. Plays after N1 `climb`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Keep to the trees and the rocks. Pick your man before you fire. | determined |  | I | 4.4 |

#### N1 result: hold at the foot (`hold`)

**`d-n1-hold`**. Plays after N1 `hold`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Hold here, then. The column goes first. When the firing starts, come up behind it. | neutral |  | I | 5.5 |

#### N1 result: hide behind a rock (`hide`)

**`d-n1-hide`**. Plays after N1 `hide`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Up! No man lies behind a rock while the others climb. | angry | shout | I | 3.8 |

#### N1 hesitate

**`d-n1-hesitate`**. Plays when the N1 timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Move, or I will move you. | angry |  | I | 2.1 |

#### 1b The climb (play)

**`d-climb`**. Plays at `tr-first`: the pickets, the first shot and the first volleys.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Park Service says that about three o'clock Ferguson's pickets sound the alarm, and the first shot is the signal. Allaire, a Loyalist officer, puts the hour at about two. | neutral |  | P | 11.0 |
| 2 | M | sgt | player | Tree to rock! Keep out of the open! | determined | shout | I | 2.7 |
| 3 | M | narrator |  | The Park Service says the Loyalists fired downhill and much of it flew over the climbers' heads. | neutral |  | P | 6.4 |

#### 1c Fire from cover (play)

**`d-volley`**. Plays at `tr-volley`, while the player climbs and fires.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | mate-a | player | They are shooting high. Keep climbing. | neutral |  | I | 2.9 |
| 2 | M | sgt | player | Fire from behind a rock, then load there. A rifle takes a minute. | determined |  | P (NPS: about one minute to load) | 4.5 |

#### 2a The first charge (play)

**`d-charge`**. Plays at `tr-charge`, as the Provincials come down.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Then the Provincials and the best of the Loyalist militia come down the slope with the bayonet. The riflemen have none. | neutral |  | P | 7.7 |
| 2 | M | sgt | player | Bayonets! Back to the trees! | afraid | shout | I | 2.3 |

#### N2 result: fall back, then return (`fall`)

**`d-n2-fall`**. Plays after N2 `fall`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | The riflemen fall back, take cover behind trees and rocks and fire on the men who followed them. The Park Service handbook says they "rallied at the foot". | neutral |  | V | 9.9 |
| 2 | B | sgt | player | Now! Back up, from behind the rocks! | determined | shout | I | 2.8 |

#### N2 result: fire where you stand (`stand`)

**`d-n2-stand`**. Plays after N2 `stand`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | Some men did stand. Robert Campbell's narrative says they "obstinately stood until some of them were thrust through the body" and were forced to retreat. | neutral |  | V | 9.8 |
| 2 | B | sgt | player | Back, all of you! They have steel and you have none! | afraid | shout | I | 3.7 |

#### N2 result: press forward (`press`)

**`d-n2-press`**. Plays after N2 `press`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | The handbook says the riflemen rallied at the foot of the slope. It does not say that any went forward into the bayonets. | neutral |  | P | 7.9 |
| 2 | B | sgt | player | Down, you fool! Back to the rocks! | angry | shout | I | 2.6 |

#### N2 hesitate

**`d-n2-hesitate`**. Plays when the N2 timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Down the slope! Now! | afraid | shout | I | 1.8 |

#### 2b Back up the slope (play)

**`d-rally`**. Plays at `tr-rally`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Several times the Loyalists drive the climbers down with the bayonet, the Trust writes, and each time the riflemen return up the slope. | neutral |  | P | 8.7 |
| 2 | M | mate-a | player | They are running short of ridge. Keep low. | neutral |  | I | 3.1 |

#### 2b A wounded neighbour (optional, play)

**`d-wounded`**. Plays at `tr-wound`; `mate-b` is hit by a scripted casualty.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-b | player | My leg! I cannot put weight on it. | pain |  | I | 2.6 |
| 2 | B | player | mate-b | Lean on me. We will find water for you. | determined |  | I | 2.9 |

#### 2b At the spring (optional, play)

**`d-wounded-safe`**. Plays at `tr-wound-safe`, when the pair reaches `z-spring-2`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | mate-b | player | Leave me here and go back up. Tell them where I am. | exhausted |  | I | 3.7 |

#### 2c The ring closes (play)

**`d-ring`**. Plays at `tr-ring`, as the other columns reach their places.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | While Campbell and Shelby hold the south-western summit, the other columns close in along the northern and eastern slopes. The ring is shut. | neutral |  | P | 9.0 |
| 2 | M | narrator |  | The Loyalists are pushed along the crest toward their camp. The Park Service hears Ferguson's silver whistle above the shooting. | neutral |  | P | 8.3 |

#### S1 The Loyalist crest (segment `seg-crest`, play)

**`d-loy-card`**. Plays at `tr-seg`, after the segment card.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | You are a Loyalist militiaman. The Park Service writes that the Loyalists were American colonists who wanted to remain part of the British Empire, most of them from the Carolinas. | neutral |  | P | 11.3 |
| 2 | M | narrator |  | The day before, Ferguson wrote to Cornwallis that he had "taken a post where I do not think I can be forced by a stronger enemy than that against us." | neutral |  | V | 9.6 |
| 3 | M | loy-sgt | player | Keep your place by the wagons. They are all round us now. | afraid |  | I | 4.0 |
| 4 | M | loy-mate | player | We have been firing downhill all afternoon. Too much of our shot goes over them. | exhausted |  | P (NPS lesson: fire somewhat inaccurate downhill) | 5.4 |

#### S1 A wounded neighbour (optional, segment)

**`d-loy-wounded`**. Plays at `tr-loy-wound`; `loy-mate` is hit by a scripted casualty.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | loy-mate | player | My arm. Help me to the spring on the north side. | pain |  | I | 3.5 |

#### S1 At the spring (optional, segment)

**`d-loy-spring`**. Plays at `tr-loy-spring-ok`, when the pair reaches `z-spring-1`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | loy-mate | player | Water. Thank you. There are others here. | exhausted |  | I | 3.0 |
| 2 | B | narrator |  | The Park Service writes that the wounded of both sides are believed to have made their way to the two springs on the ridge. | neutral |  | V | 8.0 |

#### S1 Ferguson falls (segment)

**`d-loy-fall`**. Plays at `tr-loy-fall`; Ferguson is a rider on a white horse about 40 m off.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Ferguson tries to break through the Patriot line near the north-east crest and is struck from his horse. The Park Service says by at least eight balls. Accounts differ on how he died. | neutral |  | P | 11.6 |
| 2 | M | narrator |  | Captain Abraham de Peyster takes command. A Loyalist officer's letter says he saw it was "impossible to form six men together" and thought it necessary to surrender "to save the lives of the brave men who were left". | neutral |  | V | 13.6 |

#### N3 result: lay down your musket (`ground`)

**`d-n3-ground`**. Plays after N3 `ground`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | loy-sgt | player | Good. Keep your hands where they can be seen. | neutral |  | I | 3.3 |
| 2 | B | narrator |  | Encyclopedia.com says the official report has the Loyalists laying down their arms, most of them loaded. | neutral |  | P | 6.8 |

#### N3 result: keep your place (`wait`)

**`d-n3-wait`**. Plays after N3 `wait`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | loy-sgt | player | Ground your musket and stand still. Wait for the colonels. | neutral |  | I | 4.1 |

#### N3 result: stay with the men still firing (`resist`)

**`d-n3-resist`**. Plays after N3 `resist`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | Encyclopedia.com writes that shots came from men who tried to fight on and white flags from men who tried to surrender. | neutral |  | P | 7.7 |
| 2 | B | loy-sgt | player | Put it down! The flag is up! They will cut us all down! | afraid | shout | I | 3.9 |

#### N3 hesitate

**`d-n3-hesitate`**. Plays when the N3 timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | loy-sgt | player | Put it down or stand clear! | afraid | shout | I | 2.2 |

#### S1 The firing goes on (segment)

**`d-loy-fire`**. Plays at `tr-loy-fire`; scripted shots and falls at 35 m or more, no close view.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Shots still come from the slope. The Park Service says order and quiet "were not immediately restored". Campbell's narrative says the firing "immediately ceased". The two do not agree. | neutral |  | V | 11.6 |
| 2 | M | loy-sgt | player | Stay together. Hold up your hands and keep them up. | afraid |  | I | 3.7 |

#### 3a Back at the clearing (play)

**`d-back`**. Plays at `tr-back`, when the main role returns on the slope.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Ferguson is dead and the Loyalists are huddled round their wagons. A flag is up, but shots are still being fired into the crowd. | neutral |  | P | 8.3 |
| 2 | M | narrator |  | The Park Service gives two reasons: some men did not know a surrender had begun, and others fired to avenge Colonel Buford's men, killed at the Waxhaws on 29 May. | neutral |  | V | 10.3 |

#### N4 result: step in front of the prisoners (`shield`)

**`d-n4-shield`**. Plays after N4 `shield`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | player | fire-pat | Stop firing! They have given up! | angry | shout | I | 2.5 |
| 2 | B | sgt | player | Back him up! Hold your fire! Hold your fire! | determined | shout | I | 3.2 |

#### N4 result: hold your fire (`watch`)

**`d-n4-watch`**. Plays after N4 `watch`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Hold, all of you. Hold! The colonels are coming. | neutral |  | I | 3.5 |

#### N4 hesitate

**`d-n4-hesitate`**. Plays when the N4 timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Do something, or stand clear of the line of fire! | angry | shout | I | 3.5 |

#### 3b The firing stops (play)

**`d-cease`**. Plays at `tr-cease`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Encyclopedia.com writes that Shelby and Campbell stopped the firing only with great difficulty. | neutral |  | V | 6.3 |
| 2 | M | narrator |  | No page this game opened gives an agreed count of the men shot after the surrender. | neutral |  | P | 5.6 |

#### 3b A man who has given himself up (optional, play)

**`d-protect`**. Plays at `tr-protect`; `prisoner` is a Loyalist with a scripted wound at the edge of the crowd.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | prisoner | player | I have no musket. I yielded when the flag went up. | afraid |  | I | 3.6 |
| 2 | B | player | prisoner | Walk beside me and keep your hands up. | determined |  | I | 2.9 |

#### 3b At the guard (optional, play)

**`d-protect-safe`**. Plays at `tr-protect-safe`, when the pair reaches `z-guard`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | sgt | player | Put him with the rest. Well done. | neutral |  | I | 2.6 |
| 2 | B | prisoner | player | I will remember this. | sad |  | I | 1.9 |

#### 4 End (cutscene `c-end`)

**`d-end`**. Plays in `c-end`, narrator only, over the ridge at dusk. No face is held.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The fight lasted about an hour. The Park Service counts 28 Patriots killed and 62 wounded. The Trust counts 157 Loyalists killed, 163 wounded and 698 taken. Other sources differ. | neutral |  | V | 11.3 |
| 2 | M | narrator |  | Dr. Uzal Johnson, a Loyalist surgeon, tended Patriots and Loyalists alike, and Ferguson was buried on the field. | neutral |  | P | 7.3 |
| 3 | M | narrator |  | The prisoners were marched north in the rain. At Bickerstaff's plantation a court of Patriot officers condemned some of them, and on 14 and 15 October nine were hanged. | neutral |  | P | 10.7 |
| 4 | M | narrator |  | Sources count the condemned differently: 30 in the Park Service handbook, 32 in Campbell's narrative, 36 in the Journal of the American Revolution and 12 in Encyclopedia.com. The reasons are disputed too. | neutral |  | V | 12.8 |
| 5 | M | narrator |  | Cornwallis fell back from Charlotte to Winnsboro. The Park Service says the defeat delayed his march north by almost three months. | neutral |  | V | 8.4 |
| 6 | M | narrator |  | A park ranger told Queen City News that as many as a dozen Black men may have fought here. The report says five have been identified, free men and enslaved men among them. | neutral |  | V | 10.9 |

#### 5 The Catawba note (cutscene `c-catawba`, Tier B)

**`d-catawba`**. Plays in `c-catawba`, right after `c-end`. Narrator only: no Native person speaks and none is on screen. Section 9.1 maps every claim to its source and CREDITS row.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Catawba Indian Nation says on its own website: "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence." The page does not name Kings Mountain. | neutral |  | V | 14.6 |
| 2 | M | narrator |  | The Catawba Indian Nation has its lands in York County, South Carolina, today. | neutral |  | V | 5.3 |

Two lines, 19.9 s (14.6 + 5.3). Lines 2 and 3 of the first pass (WFAE's photo caption and "No other source this game opened places Catawba men on the ridge") moved to History Notes limit 18 by the Q4 ruling (section 10.2). The card never says what Catawba men did at a battle.

#### What-if (cutscene `c-stand`)

**`d-stand`**. Plays in `c-stand` after N4 `stand`; narrator and one invented cry, over a long view of the clearing. Never a close view.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | fire-pat |  | That is for Buford's men! | angry | shout | I | 2.1 |
| 2 | B | narrator |  | You stand by. One researcher's web page prints a cry, "Give them Buford's play", and names no source for it. The cry you heard is the game's. | neutral |  | P | 9.1 |
| 3 | B | narrator |  | The Park Service says some men did not know a surrender had begun and others fired to avenge Buford's men. Whether it was confusion or revenge, the sources do not agree. The game does not show what followed. | neutral |  | V | 13.0 |

### Lines that carry `attested` (schema `CaptionLine.attested`, a title and an address)

| Line | Source title | Address | Note |
| ---- | ------------ | ------- | ---- |
| `d-form` 3 (the commanders' order) | American Battlefield Trust, "Kings Mountain Battle Facts and Summary" | https://www.battlefields.org/learn/revolutionary-war/battles/kings-mountain | **V.** ABT prints it as what "the American commanders tell their men" and names no source for the words (KM Attested words). The sergeant passes it on |
| `d-climb` 1 (Allaire's hour) | Diary of Lt. Anthony Allaire, King's American Rangers (transcription) | https://tngenweb.org/revwar/kingsmountain/allaire1.html | **V**: "About two o'clock in the afternoon". The Park Service's "about 3 p.m." is the handbook's |
| `d-n2-fall` 1 | National Park Service, *Kings Mountain National Military Park* (Historical Handbook No. 22, 1955) | https://irma.nps.gov/DataStore/DownloadFile/466603 | **V**: "the patriots rallied at the foot" |
| `d-n2-stand` 1 | Robert Campbell, "Narrative of the Battle of King's Mountain" (Teaching American History) | https://teachingamericanhistory.org/library/document/narrative-of-the-battle-of-kings-mountain/ | **V**: "They obstinately stood until some of them were thrust through the body". The page dates it October 1780 and the transcription has OCR errors; the phrase read cleanly |
| `d-rally` 1 | American Battlefield Trust, "Hunting for Loyalists" | https://www.battlefields.org/learn/articles/hunting-loyalists | **P**: "Several times the Loyalists pushed the Patriots back with bayonets, only for the Patriots to return up the wooded slopes" |
| `d-loy-card` 2 (Ferguson to Cornwallis, 6 October) | NPS Historical Handbook No. 22 | https://irma.nps.gov/DataStore/DownloadFile/466603 | **V**: "I arrived to day at Kings Mountain & have taken a post where I do not think I can be forced by a stronger enemy than that against us", as the handbook prints it |
| `d-loy-spring` 2 | NPS Historical Handbook No. 22, self-guiding tour stop 10 | https://irma.nps.gov/DataStore/DownloadFile/466603 | **V**: "one of two springs to which the wounded of both sides are believed to have made their way for water" |
| `d-loy-fall` 2 (de Peyster's judgment) | "We were attacked" (a Royalist officer's letter headed 31 January 1781; ABT's introduction says it was written at Charlestown on 30 January and that it may be Allaire's; from Draper; American Battlefield Trust) | https://www.battlefields.org/learn/primary-sources/we-were-attacked | **V**: "seeing it impossible to form six men together, thought it necessary to surrender, to save the lives of the brave men who were left". Allaire's diary of 7 October has the same words with "saw" for "seeing". Printed in Rivington's *Royal Gazette* on 24 February 1781 (ABT's introduction) |
| `d-loy-fire` 1 | NPS Historical Handbook No. 22; Campbell's narrative | as above | **V**: "Order and quiet were not immediately restored" (handbook); "the firing immediately ceased" (Campbell) |
| `d-back` 2 | NPS Historical Handbook No. 22 | as above | **V** in substance: some "did not know a surrender had begun"; others fired "to avenge the merciless slaughter of Col. Abraham Buford's patriot force". The caption drops "merciless slaughter" (limit 10) |
| `d-cease` 1 | *Encyclopedia of the American Revolution: Library of Military History*, "Kings Mountain, South Carolina" (Encyclopedia.com) | https://www.encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/kings-mountain-south-carolina | **V**: "only with great difficulty did Shelby and Campbell finally stop the rebel firing" |
| `d-end` 1 | NPS Historical Handbook No. 22; ABT, "Kings Mountain Battle Facts and Summary" | as above | **V**: 28 killed and 62 wounded (both); 157 killed, 163 wounded, 698 missing and captured (ABT, and Encyclopedia.com) |
| `d-end` 3, 4 | NPS handbook (30 condemned, 9 hanged); Campbell (32 condemned, 9 executed); Journal of the American Revolution, William Caldwell, "The Fruits of Victory" (December 2021; 36 condemned); Encyclopedia.com (30 tried and convicted, 12 condemned, 9 hanged) | https://allthingsliberty.com/2021/12/the-fruits-of-victory-loyalist-prisoners-in-the-aftermath-of-kings-mountain/ | **V.** Allaire's diary and the Royalist letter also say 30 were condemned |
| `d-end` 5 | NPS Historical Handbook No. 22 | as above | **V**: "a delay of almost 3 months in Cornwallis' northward advance"; he "retreated to Winnsboro" |
| `d-end` 6 | Queen City News (FOX8), "America 250: The African Americans who fought in the Battle of Kings Mountain" | https://myfox8.com/news/south-carolina/america-250-the-african-americans-who-fought-in-the-battle-of-kings-mountain/amp/ | **V**: Holmes, a park ranger, says "as many as a dozen"; "Five African American men who fought at Kings Mountain have been identified" is the reporter's sentence |
| `d-catawba` 1 | Catawba Indian Nation, "About The Nation" (published by the Nation; undated) | https://catawba.com/about-the-nation | **V**, read as raw page text on 2026-12-08. The Nation's own words, quoted: the nation's page, not an institution's |
| `d-stand` 2 | Bob Sweeny, "The First Link: The Overmountain Victory" (overmountainvictory.org; updated 31 December 2024; names no sources) | https://overmountainvictory.org/km-one.html | **V**: the page prints "Give them Buford's play." and names no source for it |

---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one flag supplies. Checked against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`).

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 20 | Primary objectives done, out of 5 (`o-place`, `o-assault`, `o-ring`, `o-crest`, `o-surrender`) | `primaryDone / primaryTotal`. In a pass all five are done, so this part is a floor of 20 points; it exists so that a primary that can fail later (a data change, a cut optional made primary) has a place |
| `optional` | 35 | `o-neighbour`, `o-loy-neighbour`, `o-protect`, out of 3 | `optionalDone / optionalTotal`. This is where **comrades saved** (the two wounded neighbours, one on each side) and **prisoners protected** (the man taken to the guard) reach the grade |
| `choices` | 45 | Mean of the four nodes' `gradeWeight`, hesitations included | `choiceWeights[]`. The sheet's "choices" |
| `time` | 0 | Not used | The pace is the player's, within fallback timers (section 2.3); speed is not a virtue on this ridge |
| `accuracy` | 0 | Not used | The sheet does not list it, and no source asks for aimed fire here (M16 and M17 grade steady fire; the sheet for M21 does not) |
| `stealth` | 0 | Not used | No detection mechanic |
| `casualties` | 0 | Not used | Scripted casualties never count as `losses` (S-16, S-17) and nothing in play kills a neighbour or a prisoner, so the metric would always read full and hide the choices |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 20 }, { metric: 'optional', weight: 35 },
    { metric: 'choices', weight: 45 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

**How the sheet's inputs reach the grade.** "Choices" is `choices`. "Comrades saved" is `o-neighbour` and `o-loy-neighbour` in `optional`. "Prisoners protected" is `o-protect` in `optional` and N4 `shield` in `choices`. Survival is the pass itself: a fail has no grade.

### 7.2 Worked examples (formulas as in `grading.ts`, computed by script)

`objectives` = 20 x primary done / 5; `optional` = 35 x done / 3; `choices` value = (mean weight + 1) / 2 times 45; the score is the sum, rounded to one decimal. Choice weights run N1 to N4.

| Run | Primary | Optional | Choice weights (N1 to N4) | objectives / optional / choices | Score | Grade |
| --- | ------- | -------- | ------------------------- | ------------------------------- | ----- | ----- |
| Clean: climb, fall back, lay down the musket, step in, everything done | 5 of 5 | 3 of 3 | +1, +1, +1, +1 | 20 / 35 / 45 | 100.0 | **S** |
| Held at the foot, otherwise documented, all optionals | 5 of 5 | 3 of 3 | 0, +1, +1, +1 | 20 / 35 / 39.4 | 94.4 | **S** |
| All optionals, neutral at N3 and N4 | 5 of 5 | 3 of 3 | +1, +1, 0, 0 | 20 / 35 / 33.8 | 88.8 | **A** |
| The best choices, one optional missed | 5 of 5 | 2 of 3 | +1, +1, +1, +1 | 20 / 23.3 / 45 | 88.3 | **A** |
| Neutral everywhere, every optional done | 5 of 5 | 3 of 3 | 0, 0, 0, 0 | 20 / 35 / 22.5 | 77.5 | **A** |
| Good choices, no optional done | 5 of 5 | 0 of 3 | +1, +1, +1, +1 | 20 / 0 / 45 | 65.0 | **B** |
| Neutral everywhere, two optionals | 5 of 5 | 2 of 3 | 0, 0, 0, 0 | 20 / 23.3 / 22.5 | 65.8 | **B** |
| Neutral everywhere, one optional | 5 of 5 | 1 of 3 | 0, 0, 0, 0 | 20 / 11.7 / 22.5 | 54.2 | **C** |
| Froze at every node, one optional | 5 of 5 | 1 of 3 | -0.25, -0.25, -0.25, -0.25 | 20 / 11.7 / 16.9 | 48.5 | **C** |
| Neutral everywhere, no optional | 5 of 5 | 0 of 3 | 0, 0, 0, 0 | 20 / 0 / 22.5 | 42.5 | **C** |
| Froze at every node, nothing optional | 5 of 5 | 0 of 3 | -0.25, -0.25, -0.25, -0.25 | 20 / 0 / 16.9 | 36.9 | **D** |
| Poor conduct: hid, pressed forward, resisted, froze at the clearing, nothing optional | 5 of 5 | 0 of 3 | -0.75, -0.75, -0.75, -0.25 | 20 / 0 / 8.4 | 28.4 | **D** |

All five grades are reachable. **An S needs all three optionals and a choice mean of at least about 0.56** (three of the four nodes at the documented course), which is the intent: it needs both neighbours helped, the man taken to the guard and the documented course at most nodes. A player who plays four clean choices and never touches an optional task scores 65.0 (B). A player who does every optional and picks neutral at every node scores 77.5 (A), so the optionals are worth more than the choice mean up to the A line.

### 7.3 Outcome caps (schema `gradeCap`)

None. No pass has a cap (section 5). A capped pass for N4 `stand` is the alternative to the what-if (section 16, Q3).

### 7.4 Counters, flags and engine-owned values

Mission flags: `climbed`, `held`, `hid`, `n1-done`, `fell-back`, `stood`, `pressed`, `n2-done`, `rally-called`, `neighbour-carry`, `neighbour-helped`, `loy-carry`, `loy-neighbour-helped`, `grounded`, `waited`, `resisted`, `n3-done`, `flag-up`, `back-done`, `shielded`, `watched`, `n4-done`, `protect-carry`, `protect-helped`, `ceased`. The flags `climbed`, `held`, `hid`, `fell-back`, `stood`, `pressed`, `grounded`, `waited`, `resisted`, `shielded` and `watched` are informational: the choice condition reads the answer, and the flags exist so the summary lines and cutscenes can branch. Timers: `t-first`, `t-charge-fb`, `t-volley`, `t-prov-back`, `t-wound`, `t-ring`, `t-loy-wound`, `t-loy-fall`, `t-loy-fire`, `t-cease`, `t-end`. Stats read: none. No engine-owned flag is read. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `hid`, `pressed`, `waited`, `resisted`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: the Loyalists fired downhill and "much of the volley firing ... was aimed too high" (NPS handbook), the NPS lesson says their fire was "somewhat inaccurate", and JAR (2024) argues the Patriot losses were higher than the "about 30 killed" in most accounts (limit 11). The riflemen had no bayonets and the Provincials did. Targets (G):

- **The climb (Beat 1b).** Loyalist volleys fly high: the player is hit about 2 percent of the time across the climb and dies about 1 percent (engine tuning), so `fc-killed` is a rare, unlucky end. A downhill aim error for the Loyalist group is an engine item (section 14, item 9).
- **The bayonet charge (Beat 2a).** The Provincials stop at `m-charge-stop`, 12 m below the rock band. A player who falls back (N2 `fall`) is never within the 2 m reach (`CHARGE.reach`); a player who stands (`stand`) or presses (`press`) can be wounded by a thrust (`WOUND.playerBayonet`) once or twice and recovers; the sergeant calls the player back in either case. One thrust is a wound, not a death, at the story-difficulty default.
- **The push and the clearing (Beats 2c and 3).** The Loyalists are retreating and the Patriot groups fire at them, not at the player. From `tr-back` the alertness is 2, so NPC volleys are salutes fired high and the harm to the crowd is the scripted `casualty` actions, never a live ball near the player.
- **The segment.** Alertness 2 and `rounds: 0`: the Patriots in `g-seg-pat` fire blanks and the player is never hit. The harm at the end of the segment is scripted at 35 m or more.
- **Story difficulty:** `fc-killed` becomes a knock-down and recovery.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `patrol`, `follow`, `crowd`, `line-hold`, `line-advance`, `skirmish`, `retreat`, `charge-bayonet`, `ride`, and the rest of the registry); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** matched to the art and engine registries in the data task (ADR 0012 S-25). `militia-man`, `redcoat-officer`, `redcoat-line-infantry`, `civilian-artisan`, `militia-musket`, `brown-bess-short`, `bayonet`, `cartridge-box`, `cartridge-box-36` and `horse-officer` exist in `src/missions/data/registries.ts`. **No Native actor, group or role is in this mission, so no `camp` is set** (ADR 0020 decision 10); the Catawba note is narrator-only and section 9.1 says what would apply if a later pass added a figure (it must not). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed: no likeness of Campbell survives (the NPS caption says "No likeness can be found") and Ferguson is a silhouette or a near figure in a hat and a checked duster.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---- | --------------------- | --------------- | ---- | ----- |
| `sgt` | A sergeant of Campbell's column | `militia-man`, `hunting-shirt`, a rifle | patriot | (48, 61), 324 | `idle` at the foot; `follow:player` is not used (he calls from the line) | P | Composite; **essential**. `npc: { troop: 'rifle' }`. Speaks the Patriot role's orders. The unit is G: no source names a sergeant |
| `mate-a` | A neighbour of your company | `militia-man`, `hunting-shirt` | patriot | (31, 64), 324 | `skirmish` with `g-va-col` | P | Composite; **essential**. Speaks `d-volley` and `d-rally` |
| `mate-b` | A wounded neighbour | `militia-man`, `hunting-shirt` | patriot | (30, 25), 324 | `skirmish` in the line; `casualty wounded` at `tr-wound`; assisted walk on `interact` | P | Composite; **essential**; not `countsAsLoss` (S-17). A neighbour hit by a ball from the crest; he is not named and is not any real man |
| `loy-sgt` | A sergeant of the Loyalist militia | `loyalist-militia` (new; stand-in `militia-man` recolored) | loyalist | (135, -103), 234 | `idle` at the wagons | P | Composite; **essential**; `npc: { troop: 'militia' }`. Speaks the segment's orders. A Carolina man (NPS: most Loyalists were from the Carolinas) |
| `loy-mate` | A Loyalist neighbour | `loyalist-militia` | loyalist | (141, -112), 234 | `line-hold` with `g-seg-loy`; `casualty wounded` at `tr-loy-wound`; assisted walk on `interact` | P | Composite; **essential**. A neighbour in the same company, hit by a ball from the slope |
| `fire-pat` | A Patriot rifleman at the edge of the crowd | `militia-man`, `hunting-shirt` | patriot | (175, -65), 54 | `idle` in the trees; `scripted` at `tr-back` | P | Composite, invented; **essential**. The man who calls for revenge in the what-if and the man the player calls to in `shield`. He is not a named man and the cry is the game's |
| `prisoner` | A Loyalist who has given himself up | `loyalist-militia`, no weapon | loyalist | (183, -96), 90 | `idle` at the south edge of the crowd; `casualty wounded` at `tr-protect`; assisted walk on `interact` | P | Composite; **essential**; `npc: { troop: 'unarmed' }`. The man `o-protect` takes to the guard. Not a real man |
| `ferguson` | Maj. Patrick Ferguson | `redcoat-officer` with a checked duster over the coat (art ask), mounted `horse-officer` in white | british | (179, -128), 234 | `idle` at the camp; `ride:p-ferguson` at `tr-loy-fall`; `casualty dead` there | P | `historicalFigure: ferguson-patrick`; **essential**; **no speaking part**. The only non-American on the field (NPS). A silver whistle (sound), a white charger (NPS), a checked duster or shirt over the uniform (Sweeny's page: "a checked duster (light coat)"; Encyclopedia.com: "a checkered shirt, perhaps in a Scottish tartan pattern"; neither names a source). His right arm was shattered at Brandywine (NPS, Encyclopedia.com). He is not shown shooting anyone (ABT's biography says he shot a Patriot "when approached for surrender", an account nobody else gives, KM Uncertain row 7). A scripted `casualty dead` on a mounted actor needs a check (section 14 item 5) |
| `de-peyster` | Capt. Abraham de Peyster | `redcoat-officer` recolored (a Provincial officer; dress G), on foot | loyalist | (178, -124), 234 | `idle` at the wagons; raises a white flag at `tr-loy-fall` (a prop on a ramrod) | P | `historicalFigure: de-peyster-abraham` (proposed key); **essential**; **no speaking part**. "From New York" (NPS handbook); second in command; "ordered a surrender" |
| `campbell` | Col. William Campbell | `militia-man`, `hunting-shirt`, a tall build (about 6 feet 6 inches, NPS) | patriot | (206, -82), 234 | `idle` at the south edge; `goto:p-campbell` at `tr-cease` | P | `historicalFigure: campbell-william` (proposed key); **essential**; **no speaking part**. No likeness exists, so no face is claimed. "A Virginia officer who enslaved John Brody" is for the History Notes only |
| `shelby` | Col. Isaac Shelby | `militia-man`, `hunting-shirt` | patriot | (210, -93), 234 | `idle` beside `campbell`; `goto` at `tr-cease` | P | `historicalFigure: shelby-isaac` (proposed key); **essential**; **no speaking part**. "A sturdy, well-proportioned build" (NPS via PP); no likeness claimed |
| `johnson` | Dr. Uzal Johnson, a Loyalist surgeon | `civilian-artisan`, an apron, a bag | loyalist | (188, -87), 270 | `idle` at the guard, tending a seated man | P | `historicalFigure: johnson-uzal` (proposed key); **essential**; **no speaking part**. The NPS handbook says he "tended the wounds of patriots and Tories alike"; the **place and hour** (the guard line, late afternoon) are G, since KM says "that night" |

**Not placed on purpose:** Cleveland, Winston, Sevier, McDowell, Chronicle, Williams, Hambright, Lacey, Hill, Allaire, Chesney, Robert Young, John Brody, Andrew Ferguson, Esaias Bowman, Ishmael Titus, Doak, Kerr, and every named man of the Native nations. They are named in narrator lines or the History Notes only. **No Black man is named or given a line on screen** (section 9). Williams and Chronicle are narrator or History Notes names.

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-va-col` | Campbell's Virginians (14 shown of about 400) | `militia-man`, `hunting-shirt` | `long-rifle`, `powder-horn` | 14 | skirmish | (34, 81), 324 | `skirmish:z-slope-low`; `retreat:p-fall` at N2 `fall`; `skirmish:z-slope-high` at `tr-rally`; `skirmish:z-ne-view` at `tr-ring` (the column follows the line along the slope, `p-push` is the reference route); `npc: { troop: 'rifle', fireAt: 110, breakAt: 0.6 }` | yes |
| `g-loy-crest` | The Loyalist militia on the crest (20 shown of about 800 to 1,000) | `loyalist-militia` | `militia-musket`, `cartridge-box` | 20 | line | (-4, 3), 144 | `line-hold`; `retreat:p-loy-ne` at `tr-ring`; `npc: { troop: 'militia', fireAt: 90, breakAt: 0.35 }`; side `loyalist`; art ask: no caricature, plain homespun and a few coats | yes |
| `g-provincials` | The Provincials (10 shown of about 100) | `loyalist-provincial` (new; stand-in `redcoat-line-infantry` recolored) | `brown-bess-short`, `bayonet`, `cartridge-box-36` | 10 | line | (1, 9), 144 | `line-hold`; `charge-bayonet:m-charge-stop` at `tr-charge`; `retreat:p-prov-back` at `tr-rally`; `npc: { troop: 'regular', fireAt: 60, breakAt: 0.4 }`; side `loyalist`. Dress: the NPS handbook names the King's American Rangers, the New Jersey Volunteers and the Loyal American Regiment and gives no dress, so a plain regimental coat is G | yes |
| `g-pat-ring` | The other Patriot columns (16 shown) | `militia-man`, `hunting-shirt` | `long-rifle` | 16 | skirmish | (169, -48), 324 | `skirmish:z-camp` along the north and east slopes; `npc: { troop: 'rifle', fireAt: 110 }` | no (`tr-ring`) |
| `g-seg-loy` | Your company in the segment (14 shown) | `loyalist-militia` | `militia-musket`, `cartridge-box` | 14 | line | (138, -108), 234 | `line-hold`; alertness 2 so its fire is blank; `npc: { troop: 'militia', fireAt: 90 }`; side `loyalist` | no (`tr-seg`) |
| `g-seg-pat` | The Patriots climbing in the segment (16 shown) | `militia-man`, `hunting-shirt` | `long-rifle` | 16 | skirmish | (146, -63), 54 | `skirmish` along `p-seg-climb`; alertness 2 so its fire is blank | no (`tr-seg`) |
| `g-prisoners` | Loyalists who have given themselves up (14 shown) | `loyalist-militia`, with a few `loyalist-provincial` | none | 14 | crowd | (180, -112), 90 | `crowd:z-clearing`; `npc: { troop: 'unarmed' }`; scripted casualties at `tr-cease`-time | no (`tr-back`) |
| `g-pat-ne` | Patriot men at the clearing's south edge (6 shown) | `militia-man`, `hunting-shirt` | `long-rifle` | 6 | crowd | (160, -60), 54 | `idle`; alertness 2; `npc: { troop: 'rifle' }`. They are the men whose fire the scripted casualties stand for, and they cease at `tr-cease` | no (`tr-back`) |
| `g-guard` | The guard (4 shown) | `militia-man`, `hunting-shirt` | `long-rifle` | 4 | line | (188, -73), 54 | `idle`; `npc: { troop: 'rifle' }` | no (`tr-back`) |

- **American look.** Hunting shirts, breeches and gaiters of home-dyed tan cloth, wide-brimmed hats over hair tied in a queue, a knapsack, a blanket and a long rifle (the NPS handbook's description of the men at Sycamore Shoals: "hunting shirts of buckskin, breeches and gaiters of tan home-dyed cloth, and wide-brimmed hats covering long hair tied in a queue"). The Loyalist militiamen carried muskets and some had whittled butcher knives fixed to the barrel for want of bayonets (NPS lesson). **Loyalist dress at Kings Mountain is not in any opened page** (KM Period details; UC gap), so the first art pass is plain, with no cartoon of the Crown's side.
- **The Loyalists in play.** The Loyalists are neighbours, mostly Carolina men, "American colonists who wanted to remain part of the British Empire" (NPS). The art asks for plain working clothes and a few coats; the faces are the same pool as the Patriots'. The crest is not an enemy camp of strangers.
- **Pool faces and the Black soldiers.** The ranger's "as many as a dozen" of more than 900 Patriots is about one man in 75 (G arithmetic), so the art pool request is **one Black man among the 14 shown in `g-va-col` and one among the 16 in `g-pat-ring`, unnamed** (G: no source gives a unit). No Black man is placed in a Loyalist group, and none is named: John Brody, Andrew Ferguson, Esaias Bowman and Ishmael Titus are History Notes names ("accounts say"). ABT's battle page says there were "servants and slaves" among the Loyalists, so a Black man in `g-prisoners` would not be wrong, and none is claimed.
- **Head count.** Peak is Beat 2c: `g-va-col` 14 + `g-loy-crest` 20 + `g-provincials` 10 + `g-pat-ring` 16 + named and composite actors about 6 = about 66. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: in Beat 1 the player is with `g-va-col`, `sgt` and `mate-a` (about 17) and the crest is 40 to 80 m up. In the segment the peak is `g-seg-loy` 14 + `g-seg-pat` 16 + named 5 = 35. At the clearing about 30 people are within 30 m of the edge (the crowd's near rim at about 10 to 26 m, `g-guard`, `g-pat-ne` and the six named men), about 24 of them within 25 m: if E-11 cannot hold 30 fps there, `g-prisoners` drops to 10 (the S-24 fallback). **The scale is about 1 in 45 for the Loyalist militia, 1 in 10 for the Provincials and 1 in 30 for the Patriots;** the History Notes say the game shows a few dozen men where there were about two thousand.
- **Scripted casualties.** `tr-wound`: `casualty mate-b wounded`. `tr-loy-wound`: `casualty loy-mate wounded`. `tr-loy-fall`: `casualty ferguson dead`. `tr-loy-fire`: `casualty g-seg-loy dead` count 1, `wounded` count 3 (35 m or more). N4 `shield`: `casualty g-prisoners wounded` count 2; N4 `watch`: `dead` count 2 and `wounded` count 4 (35 m or more). `tr-protect`: `casualty prisoner wounded`. They are scaled **up** from nothing so the scene reads and **down** for both sides; the record does not give a count of men shot after the surrender (`d-cease` 2). Scripted deaths never count toward `losses`.

### 8.3 Props, horses and sounds

- **Props.** Boulders and a rock band on the slopes; large oaks and hickories with scattered pine; a stony, bare crest; a few wagons at the north-east camp with baggage and stacked arms; two small springs (a seep and a stone-edged pool, G); a white cloth on a ramrod for the flag; fallen leaves. A cairn and tablet at Ferguson's grave are **not** built (they date from 1930, NPS), and no later monuments are built (the Centennial Monument of 1880, the obelisk of 1909). **No breastwork and no stockade**: a few wagons only (limit 17; the level ruling is in 17.8). Rocks and boulders are the one new prop family for the set (OUT section 4).
- **Horses.** `ferguson` is mounted (`horse-officer`, a white variant: an art ask, S-19). The Patriots' horses are off-map. No horse is ridden by the player.
- **Sounds.** Section 1.2 lists the ids. No spoken voice. Rifle cracks, a ragged volley fired downhill, a men's shout in the climb, steel on stone, Ferguson's silver whistle, a dripping wood. **No music during the fight** (`music.md`).

---

## 9. Depiction and respectful-handling notes

- **Violence and the toggle.** The BRIEF's **Blood and Gore toggle** (default on) governs it. On: a small dark stain on a scripted fall and a short spray from a ball strike at 35 m or more, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse. **Neither setting** shows a close-up of a wound, a bayonet thrust in detail or any mutilation. No kill counter is shown, scored or recorded. The firing after the surrender is **never staged in close view and the player never takes part in it**: the only things the player can do in it are step between, stand and wait, or (as a what-if) stand by while a comrade calls out, and the what-if cuts to a long view and a card.
- **The Loyalists are neighbours.** The narrator says "Loyalists" and "Loyalist militia", never "Tories" or "rebels" in its own voice ("Tories" appears only inside quotations in the History Notes). The NPS says the Loyalists "were American colonists who wanted to remain part of the British Empire", most from the Carolinas, with about 100 Provincials from Connecticut, New York and New Jersey, and that "today, we know a lot less about the Loyalists who fought at Kings Mountain than we do about the Patriots", partly because Ferguson's papers, with the rosters, were burned and many escaped on the march. The Loyalist segment gives the player one of them, a militia neighbour who fires downhill all afternoon, helps a hurt man to water and lays down his musket. The captions give the Loyalists' losses and their prisoners' treatment as plainly as the Patriots' (`d-end` 3, 4; limit 12). No Loyalist is a stage fool, and no Patriot is a stage hero.
- **The surrender and the firing.** The sources conflict and the script follows none alone: the NPS handbook (some Patriots "continued to fire into the group of defenseless Tories, because it was not known that a surrender had begun"; others fired "to avenge"), Encyclopedia.com (Shelby's balanced account; another account that Campbell ordered riflemen to shoot into the prisoners and that a young officer said "We killed near a hundred of them"; the page calls the two accounts "the two extremes" and Shelby's "the most balanced version"), ABT ("surrendering men became targets for revenge"), Campbell's own narrative (the flag was raised and "the firing immediately ceased") and the Royalist letter and Allaire's diary (silent on the firing). **Do not script it as a massacre or as an orderly yielding.** The captions put the NPS and Campbell side by side (`d-loy-fire`) and say "the two do not agree". Campbell's ordering of the firing is not used. The what-if's cry is invented, labelled and never attested (limit 10).
- **The court at Bickerstaff's and the march.** A card in `c-end` with the nine hanged and the count of the condemned as four sources give it. The nine are named in the History Notes (limit 12), because they were men and neighbours; Mrs. Mills's night walk with her husband's body (JAR, from Dr. Johnson's diary) is there too. The script does not say that the nine were guilty or innocent: Campbell's narrative, the NPS handbook, JAR (the charges per Draper) and the Loyalist accounts are named side by side.
- **Ferguson.** A British officer, "With a slight frame ... not an individual of commanding appearance" (NPS), and the only non-American on the ridge (NPS: "Other than Major Patrick Ferguson, every one else was an American"). He is a silent near figure in the segment and a distant rider otherwise; no pistol shot at surrender, no sword fight with Williams, no "king of the mountain", no "damned banditti". The handbook's judgment that he earned "the respect of many of the people of the South" through "a sense of fairness and a degree of humanity" is one 1955 view and is not in a caption.
- **Campbell, Shelby, de Peyster and Dr. Johnson.** Silent. Campbell's name in the History Notes carries two sourced facts that cut both ways: the Loyalists called him "bloody tyrant of Washington County" (ABT's biography) and he enslaved John Brody (QCN). Shelby's and Sevier's wars on the Shawnee, Mingo and Cherokee are in `people.md` (Part 8), not in a caption.
- **Black soldiers.** A fact in the close and the History Notes, no more: a park ranger told Queen City News that as many as a dozen Black men may have fought at Kings Mountain, free and enslaved, and the report says five have been identified; it names John Brody (enslaved by Campbell, who cared for horses and cooked, and who rode as a messenger in the battle and was mistaken for an officer), Andrew Ferguson and Esaias Bowman (free men of color of the Virginia militia; one of Bowman's shots "may have" hit Ferguson, the ranger says) and Ishmael Titus (enslaved, who served in his master's place). They are "accounts say" claims from pension papers and family accounts, not records read here. **None is named on screen, none speaks, and enslaved life is not played** (D-07, NN rule 5): Brody is not an actor. ABT says some Loyalists were "servants and slaves, who believed the way to freedom was not through American independence"; no Black man is named on the Loyalist side in any opened page.
- **Women.** None on the field in any opened page, so none on screen. The Loyalist women who brought butter, milk and honey to the prisoners at Bethabara (Allaire, 21 October), Mrs. Mills and Mrs. Bickerstaff (JAR) belong to the History Notes.
- **The sound of the climb.** The NPS handbook says the Patriots' "shrill whoops" rose above the shooting, and Encyclopedia.com calls the frontiersmen's yells "probably the counterpart to the Confederate Yell of eight decades later". The game plays **a men's shout** (`snd-yell-climb`) and no caption calls it by any Native name. No Native sound is imitated.
- **The player's sex.** `sex: 'male'` in both roles: the column and the crest were bodies of men in every opened page, and the segment is a Loyalist militiaman. The captions use no sex-marked address to the player, so a later pass that opens the role needs no new text.
- **Native content (Tier B).** Section 9.1. In play: none. No Native person, camp or sound is on the ridge, because no opened source places a Native fighter on it (KM Forces; the Catawba line below). The Catawba note is a narrator-only cutscene over two landscape shots (no face held) that puts the Nation's own sentence first, says that the Nation's page does not name Kings Mountain, and names the Nation today. WFAE's photo caption and the statement that no other opened source places Catawba men on the ridge are History Notes limit 18 only (Q4, ruled). `native-nations.md` 2.4: "warriors" appears only inside the WFAE quotation in limit 18 (a 2026 news report's own photo caption), never in a caption, a card or a Native character's line (none exists).

### 9.1 The Tier B checklist (every Native line, with its source and its CREDITS row)

Checked against `native-nations.md` (Part 2 rules 1 to 10, 2.4, 2.5, 1.7, 1.8, Part 4) and ADR 0022. The sources are pages I opened on 2026-12-08 and read as raw page text or extracted PDF text, not a fetch summary (the **W** list in section 15). **W1** the Catawba Indian Nation's "About The Nation" (**nation-run**; title "The Catawba Nation - About The Nation", footer "© Catawba Indian Nation", undated). **W2** WFAE (a radio station; **not nation-run**; "Published July 17, 2026", Marshall Terry). **W3** the NPS Historical Handbook No. 22 (institutional). **W5** NPS "The Forest" (institutional; "Last updated: July 25, 2025"). **W6** the NPS lesson "Tactics in the Battle of Kings Mountain" (institutional). **W7** ABT "Hunting for Loyalists" (institutional). **W17** the Cherokee Nation's site, **W18** the United Keetoowah Band's site and **W19** the Absentee Shawnee Tribe's "About Us" page (all **nation-run**, opened for the present-day line only). **Where sources differ, each is named below.**

**CREDITS row keys** (short forms of rows in the "Native history sources" table of `CREDITS.md`; rows are named by wording, not by line number):

| Key | CREDITS row (as it stands today, or as it would be) |
| --- | -------------------------------- |
| **K1** | Catawba Indian Nation, "About The Nation" (published by the Nation; undated), https://catawba.com/about-the-nation. "Used in" today: "M20: the Catawba card ...; M21: the note beside the museum caption. The Nation's self-name on the page stays off every card and may appear in a Codex entry" |
| **K2** | **NEW.** WFAE, "Exhibit highlights Catawba Nation contributions to American Independence", Marshall Terry, 17 July 2026 (a news report, not nation-run), https://www.wfae.org/arts-culture/2026-07-17/exhibit-highlights-catawba-nation-contributions-to-american-independence |
| **K3** | **NEW.** National Park Service, "Tactics in the Battle of Kings Mountain" (teachers' reading; institutional), https://www.nps.gov/common/uploads/teachers/lessonplans/Reading%20-%20Tactices%20in%20the%20Battle%20of%20Kings%20Mountain.pdf |
| **K4** | **NEW.** National Park Service, Kings Mountain National Military Park, "The Forest" (institutional), https://www.nps.gov/kimo/learn/nature/the-forest.htm |
| **K5** | **NEW.** American Battlefield Trust, "Hunting for Loyalists" (institutional), https://www.battlefields.org/learn/articles/hunting-loyalists |
| **K6** | **NEW.** Cherokee Nation, official site (published by the Nation), https://www.cherokee.gov/ |
| **K7** | **NEW.** United Keetoowah Band of Cherokee Indians in Oklahoma, official site (published by the Band), https://www.ukb-nsn.gov/ |
| **K8** | Absentee-Shawnee Tribe, "About Us" (published by the Tribe), https://www.astribe.com/about-us. "Used in" today: the M6 History Note and closing card |
| **K9** | **NEW.** National Park Service, *Kings Mountain National Military Park, South Carolina* (Historical Handbook No. 22, 1955; institutional), https://irma.nps.gov/DataStore/DownloadFile/466603 |

**Status.** **DONE** = the row exists and its "Used in" text names this use. **WIDEN** = the row exists and the architect widens its "Used in" text (CREDITS is not mine to edit). **NEW** = no row exists; section 16.2 gives the wording. **OPEN** = depends on a question in section 16.

| # | Where | The claim, exactly | Source | Row | Check |
| - | ----- | ------------------ | ------ | --- | ----- |
| 1 | `d-catawba` 1, "on its own website" | The words that follow are the Catawba Indian Nation's own, from a page the Nation publishes | W1: the page is on catawba.com and its footer reads "© Catawba Indian Nation" | K1 | DONE. Same wording as M20 |
| 2 | `d-catawba` 1, the quotation | "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence." | W1, under "We are Proud of our Past", read from raw text on 2026-12-08: the sentence, word for word, with a lower-case "patriots" | K1 | **WIDEN** (the row's M21 text says "the note beside the museum caption" and must now name the quoted sentence and the statement in row 3). Quoted whole, in quotation marks, attributed to the Nation (ADR 0022; the model is ADR 0017 D-37). No word is cut and nothing is added to it. The sentence is the Nation's own and says the Catawba "fought with them against England"; it names no battle |
| 3 | `d-catawba` 1, the second sentence | "The page does not name Kings Mountain." | W1: a text search of the raw HTML and the stripped text found no "Kings Mountain", "King's Mountain", "Cowpens", "Camden", "Waxhaw", "Sumter", "1780", "1781", "Ferguson" or "Overmountain" | K1 | DONE. A statement about the page, not about the Nation. It makes the R-26 limit visible and claims no role |
| 4 | History Notes limit 18, the WFAE photo caption (moved off the card by the Q4 ruling) | WFAE's photo caption under a photo of a mural in downtown Kings Mountain, quoted whole: "Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780." It is labelled a news photo caption that names no source for the claim | W2, the photo caption read from the raw HTML (a `figcaption`): "Mural in downtown Kings Mountain depicting what the area probably looked like around the time of the Revolutionary War. Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780." The body text has no source for it and no Kings Mountain battle claim | K2 | **NEW row, for limit 18 only.** Attributed to WFAE as the station's own photo caption, quoted whole and never joined to the Nation's sentence (which is on the card; this is not). **It differs from the sheet and KM**, which call it a museum's mural caption and give the archivist the words "supported the patriots at almost every major battle and skirmish" (Changes 6): the caption is WFAE's, the "almost every major battle" line is the reporter's, and the archivist's actual words name no battle. "Supported" is WFAE's word and the limit does not turn it into "fought". "Warriors" appears only inside the quotation, in a History Note (NN 2.4) |
| 5 | History Notes limit 18 (moved off the card by the Q4 ruling) | "No other source this game opened places Catawba men on the ridge, so none appears in the mission." | A claim about this project's reading. The pages searched (W1 to W16, W20 and W21 in section 15, as raw text): the word "Catawba" occurs in the NPS handbook only as "Catawba River" (twice), in Encyclopedia.com as a district and river, in Allaire's diary, JAR (2021), Sweeny's page, ABT's "Hunting for Loyalists" and the NPS Forest page only as the river, in the NPS lesson in the buffer-zone sentence (row 11), and not at all in ABT's battle page, JAR (2024), Campbell, the Royalist letter, the NPS "Patriots and Loyalists" page or Queen City News | n/a | Passes. It reports both sources and picks neither, and it states a limit rather than a role |
| 6 | `d-catawba` 2 | The Catawba Indian Nation has its lands in York County, South Carolina, today | W1, under "Catawba Today": "The modern day tribal lands are located in York County, South Carolina." | K1 | **WIDEN** (M20's line 3 is the same sentence). Present tense (NN 2.1 rule 4). No citizen count: W1 says "over 3300 enrolled members" in one section and "over 3000 enrolled tribal citizens" in another |
| 7 | `d-catawba`, all | No Catawba person speaks; no word of a Native language is printed; the Nation's self-name (which W1 prints) is not on the card; no dress detail | NN 1.8; ADR 0022 | n/a | Passes |
| 8 | All other captions, cards and options | No Native person, nation or word appears in `d-intro`, `d-form` to `d-end` or `d-stand` | A search of section 6 for "Native", "Indian", "Catawba", "Cherokee", "Shawnee", "warrior" and "savage": hits only in `d-catawba` | n/a | Passes. "Indian" appears in no caption beyond the Nation's own name in `d-catawba`; "warriors" appears in no caption (it is only inside the quoted WFAE caption in limit 18) |
| 9 | Cast | No Native actor, group or role, so no `camp` field is set (ADR 0020 decision 10). If a later pass placed Catawba men the value would be `against-crown`; **recommend none**: no source places a Catawba man on the ridge and dress is an NN gap | ADR 0020 decision 10; NN 1.8, 2.2 | n/a | Passes |
| 10 | The climbers' shout (`snd-yell-climb`) | The sound is a men's shout; no caption calls it Native | W3: "the shrill whoops of the mountaineers"; Encyclopedia.com: "the frontiersmen's yells that were probably the counterpart to the Confederate Yell of eight decades later" | n/a | Passes. Campbell's narrative says the order was given "to raise the Indian war-whoop"; it is not used (row 14) |
| 11 | History Notes limit 19, the Native presence in the sources | (a) The NPS lesson: before settlement "the area surrounding the Kings Mountain range was considered a buffer zone between the Catawba and Cherokee Indian nations". (b) The NPS Forest page: "The Carolina piedmont was first occupied by Native Americans who shaped the landscape through burnings and agriculture", and "Local European settlers and perhaps earlier Native American inhabitants of the region had cleared the top of the mountain to create an area where hunters and travelers could encamp"; the page names no nation. (c) The NPS handbook: the first part of the march "followed old hunting and Indian trails"; Ferguson's route followed "the old Cherokee Ferry Road"; some volunteers stayed home "to protect the settlements from the Indians" (no nation named, so "the Cherokee" is this game's inference, G). (d) ABT: the settlements "had fraught relationships with the neighboring Cherokee and Shawnee Nations that required constant vigilance, lest Loyalist neighbors agitate them into war". (e) No opened page places Cherokee or Shawnee men on the ridge, on either side | (a) W6, read from the extracted PDF text; (b) W5; (c) W3, extracted PDF text; (d) W7 | K3 (a); K4 (b); K9 (c); K5 (d) | **NEW rows (four).** Passes with them. Every period word ("Indian", "Indians") is inside an attributed quotation in a History Note (NN 2.4). The nations are named (rule 1); the NPS pages that name none are said to name none; no deed is scripted; the lines say nothing of the Catawba or the Cherokee in the battle |
| 12 | History Notes limit 19, the present-day line | The Cherokee Nation and the United Keetoowah Band of Cherokee Indians are present today; the Absentee-Shawnee Tribe of Indians of Oklahoma is present today and its own page says there are three federally recognized Shawnee tribes | W17 (the Nation's site, "Cherokee Nation: cherokee.gov", with "Learn more about registering as a Cherokee Nation citizen"); W18 ("one of only three federally recognized Cherokee tribes in the United States", headquartered in Tahlequah, Oklahoma); W19 ("Today, there are three federally-recognized tribes of the Shawnee People: the Absentee-Shawnee, the (Loyal) Shawnee, and the Eastern Shawnee"; footer "© 2021 Absentee Shawnee Tribe of Indians of Oklahoma") | K6, K7, K8 | **NEW (K6, K7), WIDEN (K8).** NN 2.1 rule 4 and ADR 0019 (each nation named gets a row for its own site). The Eastern Band of Cherokee Indians' site could not be opened (a TLS failure on 2026-12-08), so the Eastern Band is not named; the Shawnee Tribe and the Eastern Shawnee Tribe are not named for the same reason. No place or count is printed |
| 13 | History Notes limit 18, what the Catawba note leaves out | The Nation's "one of only three tribes to do so" and its sentence that Washington's journals "mention the fierceness of the Catawba Warriors many times" are not used; its sentence that the Catawba "waged war with neighboring tribes, especially the Cherokee" is not scripted as a trait; the Nation's self-name is not printed; no population figure is printed (W1 says "less than 1,000" in 1760; the archivist, quoted by WFAE, "from 1,000 to about 300"); of WFAE's report the archivist's "served as scouts, as skirmishers, as backcountry guides", the reporter's "supported the patriots at almost every major battle and skirmish that took place in the South" and the museum's banner of "about 60 names" are named as WFAE's and as general, and are not on the card | W1, "Our Heritage" and "We are Proud of our Past"; W2 | K1, K2 | Passes (exclusions; the limit says so in a sentence, and it also carries WFAE's photo caption, row 4, and the statement in row 5). The exhibit is the Kings Mountain Historical Museum's, "Choosing Sides: The Catawba Nation and the Fight for Independence", on view through late October 2026 (W2); no museum statement is quoted |
| 14 | Not used, listed so the choice is visible | (a) Sweeny's aside "(We might call this the opening of that popular Cherokee plan, a 'ring fight.')", one author with no source. (b) Campbell's "to raise the Indian war-whoop". (c) Allaire's entry of 29 September, in which a Loyalist officer reports that a settler's wife "was caught by the Indians": hearsay, no nation named. (d) JAR (2021): Col. Preston refused the prisoners in part for fear of "an attack from British-allied Cherokee warriors". (e) JAR (2024): many Loyalist militiamen "had served alongside the Revolutionaries in the 1776 campaign against the Cherokee". (f) Encyclopedia.com: the Over Mountain settlements were "Recently beleaguered by British-supported Indian attack" and some of the Over Mountain Men "had to be left behind to defend against Indian attacks, a scourge from which the settlements had already greatly suffered": no nation named, and a claim about British support with no source | Sweeny, W15; Campbell, W10; Allaire, W11; W13; W14; Encyclopedia.com, W9 | none | Passes (exclusions). Each would add a Native claim that is not about the ridge or rests on one unsourced voice, (d) and (e) would need rows for two JAR articles, and (f) is the NPS handbook's sentence (row 11) said with more colour and one unsourced claim |

**What the checklist does not contain.** No Native person speaks. No Native-language word appears. The Nation's self-name is not on the card. No dress detail for any Native person. No Native actor or sound. No Native death in a scene. No line says or implies that a nation reviewed the script or the card. No claim that Catawba, Cherokee or Shawnee men fought at Kings Mountain. The Nation's page that "Catawba warriors were known as the fiercest in the land" is not scripted as a trait (NN 1.8).

**Where sources differ, each is named.** On Catawba men and Kings Mountain: the Nation's page (no battle named); WFAE's photo caption ("supported the patriots during the nearby Battle of Kings Mountain in 1780", no source); WFAE's narration (the Catawba "supported the patriots at almost every major battle and skirmish that took place in the South"); the archivist's quoted words (scouts, skirmishers, backcountry guides; no battle); the museum's banner of about 60 names (the museum's; no battle); and the seventeen other pages read, which place none. None puts a Catawba man in a named place on the ridge, and none is on the card. **ADR 0022 and the MD-21a rulings (Q4):** the stricter reading was ruled. The card is the Nation's sentence, the statement about the page and the present-day line; WFAE's photo caption and the statement that no other opened source places Catawba men on the ridge are History Notes limit 18 only, and the card never says what Catawba men did on the ridge.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (word counts from the text below; target 200 or fewer for `whatHappened` plus `dramatized`, M12 test)

**`whatHappened`** (124 words)

> On 7 October 1780 more than 900 Patriot militiamen from Virginia, the Carolinas and the mountain settlements climbed Kings Mountain in South Carolina. Major Patrick Ferguson held the ridge with about 1,100 Loyalists, and apart from him every man on it was an American. The Loyalists drove the climbers down with the bayonet more than once, and each time the riflemen came back from behind trees and rocks. Ferguson was killed trying to break out, and Captain Abraham de Peyster surrendered. Some Patriots kept firing on the surrendering men. About 700 Loyalists were taken, and Patriot officers hanged nine of them. The Catawba Indian Nation, whose own page says the Catawba fought with the Patriots, has its lands in York County, South Carolina, today.

**`dramatized`** (three short lines, 68 words; 124 + 68 = 192)

1. The rifleman, the sergeant, his neighbours, the Loyalist militiaman and the hurt and surrendering men are invented, and so are their lines.
2. Ferguson, de Peyster, Campbell and Shelby say nothing in play. The cry in the what-if is the game's, and no source says anyone stepped between the prisoners and the fire.
3. No Native person appears on the ridge. The map's distances and the springs' places are guesses.

### 10.2 What the sources cannot settle (`limits`, shown under its own heading)

Every figure and nation named below is given with the source that gives it; none of the contested figures is printed on a card as a single fact. The numbers in the first column are the ones the script cites ("limit 4", "limits 10 and 12", "limit 19").

| # | Limit | Sources and wording |
| - | ----- | ------------------- |
| 1 | **Patriot strength.** The game says "more than 900" | The NPS handbook: about 1,790 at the Cowpens on 6 October and a picked party "certain to have exceeded 900". ABT's box: 910 Americans against 1,125 British (2,035 engaged). Encyclopedia.com: "some 900 men", "the best-mounted", with 500 to 800 more left at the Cowpens, and the Over Mountain Men "less than half of the force". Campbell's narrative: the volunteers "near one thousand men", "About seven hundred choice riflemen" mounted. JAR (2024), counting 439 sworn pension claims of men present: "at least 1,300 Americans and as many as 1,750"; it adds that William Lenoir put the mounted men at "about five or six hundred" and Benjamin Sharp at 1,500 to 1,800. Allaire and the Royalist letter: "twenty-five hundred Rebels" |
| 2 | **Loyalist strength and make-up.** The game says "1,104 ... by the Park Service count" and "about 1,100" | The NPS handbook: 1,104, about 100 Rangers (the King's American Rangers, the New Jersey Volunteers and the Loyal American Regiment) and about 1,000 militia. The NPS lesson: about 1,100, about 125 Provincials from the King's American Rangers, the Queen's Rangers and the New Jersey Volunteers, and about 200 militia out foraging, leaving about 800 militia and 100 Provincials. ABT: 1,125, and "almost 4,000" recruited by September (a recruiting count, not the force on the ridge). Encyclopedia.com: about 200 sent to forage, 800 militia and 100 picked men left, and 1,018 as an estimate that "if correct, includes the foraging party that probably returned toward the end of the battle". Allaire: "Maj. Ferguson had eight hundred men". The Royalist letter: 800 militia and a detachment "reduced to an hundred men" (70 on the field). Campbell: 810 surrendered, "of whom one hundred were British regulars", which the NPS contradicts (Ferguson was the only Briton). JAR (2024): about 900 |
| 3 | **The ridge, its crest and its trees.** Every dimension is the game's | The NPS handbook: 600 yards long, about 60 feet above the country, "60 to 120 feet wide", "the tree line stood almost to its top". The NPS lesson: "approximately 600 yards long", crest "60 yards to 120 yards wide", "a mature hardwood forest with scattered stands of pine", "the crest had few trees", the slopes "large trees and boulders". NPS, "The Forest": the top bare, "widely spaced trees along the slopes", "little or no underbrush", and "none of the accounts reference the age of the forest or the types of trees". The unit conflict (feet in the handbook, yards in the lesson) is the NPS's own; KM's 3DEP profile (G, not reopened today) puts the plateau at 40 to 100 m and the bare crest line at 20 to 40 m. Sweeny: "open understory". Leaf colour on 7 October is in no opened page |
| 4 | **The hour and the pickets.** The game says "about three o'clock" and names Allaire's "about two" | The NPS handbook: "About 3 p. m., as the patriots began to encircle the ridge, Ferguson's pickets sounded the alarm and engaged the advancing mountaineers in a brief skirmish." Allaire: "About two o'clock in the afternoon"; the Royalist letter: "about two o'clock". Campbell: "in the afternoon", with the volunteers coming up "undiscovered" and taking the pickets, "they not having it in their power to give an alarm". Encyclopedia.com: Shelby's column "within a quarter-mile of the ridge before Loyalist sentries fired their first shots". Sweeny: Ferguson's adjutant, reviewing the pickets and reporting "all was well", heard the first shots. ABT: "early afternoon". The game uses the NPS hour and the NPS skirmish |
| 5 | **Length and the number of charges** | The NPS handbook: "the bloody 1-hour engagement"; three bayonet charges ("the third bayonet charge"). Allaire: "an hour and five minutes". Encyclopedia.com: "approximately an hour". ABT: "little more than an hour", over by 4:30 p.m. The Royalist letter: the Rebels "were charged and drove back several times". ABT: "Several times". The game plays one charge and tells the rest in `d-rally` and `d-ring` |
| 6 | **Column positions and who attacked first** | The NPS handbook: right flank Winston, Sevier and McDowell; right centre Campbell; left centre Shelby; left flank Chronicle, Cleveland and Williams; Campbell and McDowell took the south-eastern and eastern slopes, Sevier the western, Shelby the north-western; "Campbell and Shelby almost simultaneously opened the main attack". Campbell's narrative: the Washington and Sullivan regiments "formed in the front and on the right flank", the Carolina troops under Williams, Sevier, Cleveland, Lacey and Brandon "on the left". The NPS tour has Sevier and Campbell merging in the fight on the south-west. The game follows the NPS and names only Campbell's and Shelby's men |
| 7 | **Ferguson's death and wounds.** The game says "struck from his horse" and "at least eight balls", and that accounts differ | The NPS handbook: he tried "to cut through Cleveland's lines near the northeastern crest" and "was struck from his horse by at least eight balls"; "riddled with at least eight balls" at the traditional spot; one battle account has Robert Young say "I'll try and see what Sweet-Lips can do". ABT's biography: "shot from his horse and dragged to the Rebel side by his stirrup. When approached for surrender, he pulled his pistol and shot a Patriot Rebel. He was shot eight times". ABT ("Hunting for Loyalists"): "nine shots threw him from his saddle". Encyclopedia.com: Young's claim, "at least seven other bullets", and earlier Ferguson "having to cut down white flags". Campbell's narrative: with two Loyalist colonels he "charged on that part of the line" and "fell", and "the other two officers, attempting to retreat, soon shared the same fate". Queen City News: "one of the seven bullets", a shot that "may have come from" Esaias Bowman (the ranger's word). Sweeny's page: a sword fight with Williams, a fall from his horse, "shot to pieces", all unsourced, and de Peyster's view that he died "in the first 15 minutes". The game says only "struck from his horse" and names no shooter |
| 8 | **Words not used** | "I'm king of the mountain and God Almighty could not drive him from it" (the NPS lesson prints "God Almighty could not drive him from it" with no source; Sweeny prints the longer form, unsourced); "surrender to such damned banditti" (Sweeny, unsourced); Campbell's "Shout like hell and fight like devils" (ABT; Encyclopedia.com prints it too, as "Shout like hell and fight like devils", with no source named for either). Ferguson's two letters (5 and 6 October) are the NPS handbook's printing; the 6 October sentence is on screen. The message through Samuel Phillips is "a well-known account" (NPS handbook), not an original text. Shelby's "I will not stop until night, if I follow Ferguson into Cornwallis' lines" is "reported" (NPS handbook) and is not used |
| 9 | **The surrender and the firing, by name.** The game does not choose | The NPS handbook: de Peyster "ordered a surrender"; "Order and quiet were not immediately restored"; "A number of patriots continued to fire into the group of defenseless Tories, because it was not known that a surrender had begun. Others fired upon the Tories to avenge the merciless slaughter of Col. Abraham Buford's patriot force". Encyclopedia.com: "From the disorganized mass huddled around the wagons there came shots from those who tried to fight back and white flags from those who tried to surrender"; "only with great difficulty did Shelby and Campbell finally stop the rebel firing"; the official report "says benignly" that the firing stopped at once and the Loyalists laid down their arms, most of them loaded; another account has Campbell order the riflemen to shoot into the prisoners and a young officer say "We killed near a hundred of them"; Shelby's account, which the page calls "the most balanced version", is that men "continually coming up and continued to fire, without comprehending in the heat of the moment what had happened", and that some who had heard that at Buford's defeat the British "had refused quarters" were "willing to follow that bad example". Campbell's narrative: de Peyster "raised a flag and called for quarters. It was soon taken out of his hand by one of the officers on horseback ... and the firing immediately ceased". ABT: "chaos ensued as surrendering men became targets for revenge". Allaire and the Royalist letter: de Peyster surrendered "to save the lives of the brave men who were left", and nothing on firing after it. Sweeny: Shelby called "if you want quarters, throw down your arms", Campbell kicked a man's gun away and cried "It is murder to kill them now, for they have raised the flag", and de Peyster said "it was damned unfair" (all unsourced). The sources do not agree on confusion versus revenge or on how long it lasted |
| 10 | **"Buford's play", "Tarleton's quarter" and the what-if's cry** | No opened page records Patriots shouting "Tarleton's quarter" at Kings Mountain. Sweeny's page says "Tarleton's Quarter" is what no quarter came to be called after the Waxhaws, that the Patriots' password at Kings Mountain was "Buford", and that some "will call for giving Ferguson's men 'Buford's Play'", later "Give them Buford's play", all with no source. The NPS handbook says only that some fired "to avenge the merciless slaughter" of Buford's men by Tarleton's raiders on 29 May 1780; Encyclopedia.com has Shelby's account of men who had heard the British "had refused quarters". Whether Tarleton's men killed men trying to surrender at the Waxhaws is itself argued (see `camden.md` and `cowpens.md`, where "Tarleton's quarter" is Fleming's, for Cowpens). The captions say "Buford's men, killed at the Waxhaws". The one cry heard in the what-if ("That is for Buford's men!") is **invented**, and the game says so |
| 11 | **Casualties.** The game prints the NPS and ABT figures and says "Other sources differ" | Patriots: NPS handbook and ABT 28 killed, 62 wounded; Encyclopedia.com 28 and 64; Campbell "thirty killed, and something over fifty wounded"; the Royalist letter "Brig.-Gen. Williams, and one hundred and thirty-five, including officers, killed; wounded nearly equal to ours". JAR (2024): "almost certain that no accurate accounting of casualties was undertaken", Dr. Johnson's estimate of about 250 killed and 100 wounded is "undoubtedly high", and by Babits's method the "accepted numbers may not be accurate". Loyalists: ABT and Encyclopedia.com 157 killed, 163 wounded, 698 taken; Campbell "one hundred and fifty ... killed, and something over that number were wounded", 810 prisoners; JAR (2021), from Campbell's returns, 716 prisoners (68 Provincials and 648 militia), 163 hurt, and 713 in a later count; the Royalist letter, Ferguson's detachment 18 killed and 32 wounded, the militia 100 killed, 90 wounded and about 600 taken. Most prisoners escaped on the march: about 100 on 15 October (Allaire), 60 left by January 1781 (JAR 2021). The explanation that the Patriot losses were light because the Loyalists "aimed too high" (NPS handbook, NPS lesson) is disputed: JAR (2024) says the Loyalist militiamen "were experienced backcountry hunters", Draper called them "expert riflemen", and Chesney's remark that the slopes were "covered with wood which sheltered the Americans" is the likelier cause |
| 12 | **The prisoners, the court at Bickerstaff's and the march.** The game says "dozens" (card: four counts) and "nine hanged" | Condemned: 30 (NPS handbook, Allaire, the Royalist letter), 32 (Campbell), 36 (JAR 2021, from Draper), and Encyclopedia.com's "thirty prisoners were tried and convicted ... Of these, twelve were condemned to death and nine were actually hanged". Nine hanged in every account. When: "at six o'clock in the evening" of 14 October (the Royalist letter, Allaire "in the evening"), "by 2 a.m." on 15 October (JAR 2021), "the third night after the action" (Campbell). The nine, by JAR 2021: Ambrose Mills, Mr. Lafferty, Walter Gilkey, James Chitwood, Mr. Grimes, Robert Wilson, John McFall, John Bibby and Augustine Hobbs; Allaire names Mills, Wilson and Chitwood. A condemned man named Baldwin escaped when his younger brother cut his bonds; Sevier pardoned Samuel Chambers and James Crawford (JAR 2021). Why: the NPS handbook says the nine "had robbed, pillaged, and committed more serious crimes" and that the Patriots "also wished to retaliate for similar types of rude justice rendered so often in the past by the British"; Campbell says the Carolina officers complained that some had "committed cool and deliberate murder", and gives one case; JAR 2021 gives the charges per Draper ("breaking open houses, killing the men, turning the women and children out of doors, and burning the houses") and three explanations for why only nine of 36 hanged; the Loyalist accounts say they were hanged "for their Loyalty to their Sovereign" and "died like Romans" (JAR 2021) or fell to an "infamous mock jury" (Allaire). NPS says Cleveland was "believed to have been most responsible" (KM [1], not reopened today). **One side's claims, unconfirmed:** the Royalist letter says Campbell ordered that if the column were attacked on the march the prisoners should be fired on and destroyed, and on 15 October that if Tarleton came up the officers and then the men should be fired on; the letter and Allaire say men were "cut down", an ear of corn cost "thirty-five Continental dollars" and a drink of water forty. Campbell issued an order on 11 October against "disorderly manner of slaughtering and disturbing the prisoners" (JAR 2021). Johnson wrote that "Mrs. Mills, with a Young child in her Arms, set out all Night in the Rain with her Husband's Corpse" (JAR 2021). Dr. Johnson was himself assaulted by Cleveland while dressing a cut prisoner (JAR 2021, Allaire, the Royalist letter) |
| 13 | **Weather and the night ride** | See section 1. Rain on the night of 6 to 7 October and a wet forenoon (the NPS handbook, Encyclopedia.com, Campbell); the rain "relented" in the afternoon (ABT). Allaire and the Royalist letter do not mention it. The ride: "forty-five miles on that day and the night before" (Campbell), with a departure at about 8 or 9 p.m. (Encyclopedia.com and Sweeny; the NPS says "during the night"); the game gives no distance and no hour |
| 14 | **Dress, equipment and the Loyalist rifle.** The game's dress is a guess | The NPS handbook's description of the Patriots at Sycamore Shoals (hunting shirts of buckskin, breeches and gaiters of tan home-dyed cloth, wide-brimmed hats over hair tied in a queue, a knapsack, a blanket and a long rifle) is the only Patriot dress in a page. No page gives the Provincials' dress or the Loyalist militia's on 7 October. The NPS lesson: Loyalist militiamen without bayonets "used whittled-down butcher knives jabbed into the ends of their musket barrels"; the handbook: "a possible scattering of Ferguson breech-loading rifles". JAR (2024), citing Draper, says the Loyalist militiamen were themselves experienced hunters (limit 11) |
| 15 | **Scale and compression.** | The game shows about 66 people at most, not about 2,000; folds about an hour of fighting into about seven minutes of play and one rewind; and does not fold the ridge. Every distance on the map, the two springs' places and the rock band are the game's |
| 16 | **Black soldiers.** "Accounts say", not records read here | Queen City News: a park ranger, Robert Holmes, says "as many as a dozen" African Americans may have taken part; the report says five have been identified and names John Brody (enslaved by Col. Campbell; "believed to have been Campbell's half-brother, even though other evidence suggests that Brody was brought from overseas as a child"; freed in 1793; died 1859), Andrew Ferguson (free; died in Indiana in 1851 at about 96), Esaias Bowman (free; one bullet "may have" struck Ferguson) and Ishmael Titus (enslaved; served in place of his master; died at 110 in Massachusetts). The three on the plaque are Brody, Ferguson and Bowman. The sources are "historical and family accounts" and pension papers. ABT says some Loyalists were "servants and slaves". No page names a Black man on the Loyalist side. NPS pages list an Andrew Ferguson at Cowpens and Guilford Courthouse too; whether he is the same man is not stated (KM [18], not reopened). Campbell enslaved Brody, and the History Notes say so plainly. No Black man is named on screen |
| 17 | **Wagons and breastworks** | Campbell: the Loyalists "had their wagons drawn up on their flank across the end of the mountain, by which they made a strong breast-work". The NPS lesson: Ferguson "prepared no breastworks". Encyclopedia.com: the survivors "huddled around the wagons". The game shows a few wagons at the camp and no works |
| 18 | **The Catawba note and what it leaves out** (Tier B) | The Catawba Indian Nation's own page gives the Revolution in two sentences (the quoted one and "We fought along the side of the Patriots ... one of only three tribes to do so"), names no battle and no Catawba person in the war, and also says "George Washington's journals mention the fierceness of the Catawba Warriors many times", which no journal was checked to confirm; the card uses the first sentence only. **A news photo caption, quoted here and not on the card.** WFAE, a Charlotte radio station (Marshall Terry, 17 July 2026), prints this caption under a photo of a mural in downtown Kings Mountain: "Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780." It is the station's own photo caption, not the Nation's and not a museum's, and it names no source for the claim; the report's text gives none either. **No other source this game opened places Catawba men on the ridge**, so none appears in the mission. The rest of WFAE's report: the archivist's population figures; his words that Catawba men "served as scouts, as skirmishers, as backcountry guides"; the reporter's line that the Catawba "supported the patriots at almost every major battle and skirmish that took place in the South"; and the Kings Mountain Historical Museum's exhibit, "Choosing Sides: The Catawba Nation and the Fight for Independence", with a banner of "about 60 names", the museum's own. None of these names Kings Mountain except the photo caption. No population figure is printed (the Nation: "less than 1,000" in 1760; the archivist: "from 1,000 to about 300"). The Nation's self-name is not on the card (ADR 0022). The game does not say what Catawba men did on the ridge |
| 19 | **Native people near the ridge, as the sources give them** (Tier B) | The NPS lesson: before settlement the area "was considered a buffer zone between the Catawba and Cherokee Indian nations". NPS, "The Forest": the Carolina piedmont "was first occupied by Native Americans who shaped the landscape through burnings and agriculture", and "Local European settlers and perhaps earlier Native American inhabitants of the region had cleared the top of the mountain to create an area where hunters and travelers could encamp"; the page names no nation. The NPS handbook: the first part of the march "followed old hunting and Indian trails", Ferguson's route followed "the old Cherokee Ferry Road", and some volunteers stayed behind "to protect the settlements from the Indians" (no nation named; "the Cherokee" would be this game's inference). ABT: the backcountry settlements "had fraught relationships with the neighboring Cherokee and Shawnee Nations that required constant vigilance, lest Loyalist neighbors agitate them into war". **No opened page places Cherokee or Shawnee men on the ridge, on either side.** The Cherokee Nation and the United Keetoowah Band of Cherokee Indians are present today, and so is the Absentee-Shawnee Tribe of Indians of Oklahoma, whose own page says there are three federally recognized Shawnee tribes |
| 20 | **Period words and the climbers' shout** | The NPS handbook has the climbers moving "Indian fashion, from tree to rock" and "the shrill whoops of the mountaineers"; Encyclopedia.com has them moving "Indian fashion" and calls the yells "probably the counterpart to the Confederate Yell of eight decades later"; Campbell's narrative has the order given "to raise the Indian war-whoop and charge". These are the authors' words for how Patriot militiamen fought and are not used in a caption. The game plays a men's shout and no Native sound |
| 21 | **Women and families** | No woman on the field in any opened page. The NPS handbook says families and friends came to see the volunteers off at Sycamore Shoals; Allaire writes that Loyalist women brought butter, milk and honey to the prisoners at Bethabara on 21 October; JAR 2021 names Mrs. Mills (the walk) and Mrs. Bickerstaff (her plea to Shelby, a footnote). None is on the map |
| 22 | **The weaker sources** | Sweeny's page (named author, updated 31 December 2024, no sources) is used only for what it says its own way and always labelled; the 1955 handbook is dated and writes "Tories" and "the patriots believed they were justified"; the Royalist letter is by an unnamed Loyalist officer (ABT: possibly Allaire), headed 31 January 1781 while ABT's introduction says it was written on 30 January, printed in Rivington's *Royal Gazette* on 24 February 1781; Campbell's narrative is dated "October 1780" by the page and its transcription has OCR errors; JAR (2024) answers J. Watts de Peyster's defence of his ancestor's name and is itself a modern argument; Draper (1881), Shelby's 1823 pamphlet and Chesney's diary were not opened |
| 23 | **Not used as fact** | "Robert Young killed Ferguson"; "Ferguson drew a pistol at the surrender"; the sword fight with Williams; Campbell ordering the riflemen to shoot into the prisoners; "Give them Buford's play" or "Tarleton's quarter" as attested cries; "the first link in a chain of evils" (Clinton, as the NPS lesson quotes it, a later verdict); "1,800 Overmountain Men"; "the Overmountain Men were all Scotch-Irish" (the handbook says only "largely of Scotch-Irish descent"); a named Black soldier given a line; a Native person on the ridge; a kill count |

**The Catawba Indian Nation, the Cherokee Nation, the United Keetoowah Band and the Absentee-Shawnee Tribe today** (the closing lines, NN 2.1 rule 4). The card ends with the Catawba Indian Nation's lands named as its own page names them. No nation reviewed this script or any line of it.

### 10.3 Sources shown under the card (`sources`, title and address)

1. National Park Service, *Kings Mountain National Military Park, South Carolina* (Historical Handbook No. 22, 1955): https://irma.nps.gov/DataStore/DownloadFile/466603
2. National Park Service, Kings Mountain National Military Park, "Patriots and Loyalists": https://www.nps.gov/kimo/learn/patriots-and-loyalists.htm
3. National Park Service, Kings Mountain National Military Park, "The Forest": https://www.nps.gov/kimo/learn/nature/the-forest.htm
4. National Park Service, "Tactics in the Battle of Kings Mountain" (teachers' reading): https://www.nps.gov/common/uploads/teachers/lessonplans/Reading%20-%20Tactices%20in%20the%20Battle%20of%20Kings%20Mountain.pdf
5. American Battlefield Trust, "Kings Mountain Battle Facts and Summary": https://www.battlefields.org/learn/revolutionary-war/battles/kings-mountain
6. American Battlefield Trust, "Hunting for Loyalists": https://www.battlefields.org/learn/articles/hunting-loyalists
7. American Battlefield Trust, "Patrick Ferguson" (biography): https://www.battlefields.org/learn/biographies/patrick-ferguson
8. American Battlefield Trust, "William Campbell" (biography): https://www.battlefields.org/learn/biographies/william-campbell
9. *Encyclopedia of the American Revolution: Library of Military History*, "Kings Mountain, South Carolina" (Encyclopedia.com): https://www.encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/kings-mountain-south-carolina
10. Robert Campbell, "Narrative of the Battle of King's Mountain" (Teaching American History): https://teachingamericanhistory.org/library/document/narrative-of-the-battle-of-kings-mountain/
11. "We were attacked" (a Royalist officer's letter, January 1781; American Battlefield Trust): https://www.battlefields.org/learn/primary-sources/we-were-attacked
12. Diary of Lt. Anthony Allaire, King's American Rangers (transcription): https://tngenweb.org/revwar/kingsmountain/allaire1.html
13. Journal of the American Revolution, William Caldwell, "The Fruits of Victory: Loyalist Prisoners in the Aftermath of Kings Mountain" (December 2021): https://allthingsliberty.com/2021/12/the-fruits-of-victory-loyalist-prisoners-in-the-aftermath-of-kings-mountain/
14. Journal of the American Revolution, "The Battle of Kings Mountain: New Insights from Forgotten Documents" (September 2024): https://allthingsliberty.com/2024/09/the-battle-of-kings-mountain-new-insights-from-forgotten-documents/
15. Bob Sweeny, "The First Link: The Overmountain Victory" (overmountainvictory.org, updated 31 December 2024; no sources named): https://overmountainvictory.org/km-one.html
16. Queen City News (FOX8), "America 250: The African Americans who fought in the Battle of Kings Mountain": https://myfox8.com/news/south-carolina/america-250-the-african-americans-who-fought-in-the-battle-of-kings-mountain/amp/
17. Catawba Indian Nation, "About The Nation" (the Nation's own page): https://catawba.com/about-the-nation
18. WFAE, "Exhibit highlights Catawba Nation contributions to American Independence" (a radio station's report, 17 July 2026): https://www.wfae.org/arts-culture/2026-07-17/exhibit-highlights-catawba-nation-contributions-to-american-independence
19. Cherokee Nation (the Nation's own site): https://www.cherokee.gov/
20. United Keetoowah Band of Cherokee Indians in Oklahoma (the Band's own site): https://www.ukb-nsn.gov/
21. Absentee-Shawnee Tribe, "About Us" (the Tribe's own page): https://www.astribe.com/about-us

The card shows, for each nation-run source, that it is the nation's own publication, and for each other source that it is institutional, scholarly, popular, a news report or a private page. It does not say, in any wording, that a nation reviewed, approved or took part in this game (NN Part 4).

### 10.4 What the History Notes say about the surrender, the Catawba note and Brody

The longer "Learn more" panel adds three paragraphs. **First:** "The surrender is the part of Kings Mountain the sources describe least alike. The Park Service says some Patriots did not know a surrender had begun and others fired to avenge Buford's men. Encyclopedia.com gives Shelby's account and two other accounts. Campbell's own narrative says the firing stopped at once. The game shows men falling at a distance, lets you stand between or stand by, and never lets you fire." **Second:** "The Catawba Indian Nation's page gives the Revolution in two sentences and names no battle. A radio station's photo caption, quoted in the limits, names no source for what it says, and no other opened source places Catawba men on the ridge. The game gives each as its own and puts no Catawba man there." **Third:** "John Brody, a man Colonel Campbell enslaved, is named by a park ranger as a messenger in the battle. The game does not put him on screen and does not play enslaved life."

**Codex entries and self-names.** A nation's own name goes in the Codex, attributed, and never on a card or in a caption (ADR 0022). The Catawba page's self-name stays out of every card; if a Codex entry "The Catawba Indian Nation" is built, the name is printed as the Nation prints it, attributed to https://catawba.com/about-the-nation, and no other Native-language word appears.

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Set #9 is shared by M20, M21 and M22. All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a6-kings-mountain`

| Asset | Low MB | High MB | Note |
| ----- | ------ | ------- | ---- |
| Rock family: boulders in three sizes, a rock band under the crest, a stony crest decal, steep-face meshes | 0.45 | 1.10 | The set's one new prop family (OUT section 4) |
| Loyalist outfits: `loyalist-militia` (homespun, no uniform) and `loyalist-provincial` (a plain regimental coat), plus a white horse variant of `horse-officer` and Ferguson's duster | 0.40 | 1.00 | Dress is a gap (UC): plain until a museum check |
| The Patriot `hunting-shirt`, `long-rifle`, `powder-horn` | 0.00 | 0.00 | Shared with M17 if built as a bundle; counted there |
| Camp props: three wagons, baggage, stacked arms, a white cloth on a ramrod, two springs | 0.20 | 0.50 | Wagons may be shared with M19 and M18 |
| Sounds (6 new ids, section 1.2; Low 64 kbps) | 0.20 | 0.20 | Opus mono; the same files on both tiers |
| **Total (estimate)** | **1.25** | **2.80** | Inside the ADR 0010 averages |

### 11.2 Set #9 pack share (the Kings Mountain crop `m1`; not counted above)

One crop of 0.598 km2: a rocky ridge, a hardwood wood with scattered pine, a clearing and two springs. The Piedmont oak-pine kit and the October colour-shift material set are shared with Cowpens and the autumn sets; the crop needs the rock family above and a ridge heightmap with a bare crest. Plan about 2 MB Low and 6 MB High for the window (G), inside the set's average of 7 and 20.

### 11.3 Common pack (not counted here)

The `militia-man` archetype and pool faces, `militia-musket`, `cartridge-box`, `bayonet`, `brown-bess-short`, `redcoat-officer`, `redcoat-line-infantry`, `civilian-artisan`, `horse-officer`.

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

The beat table gives 11 min 23 s with all three optionals, which is 37 s inside the 12-minute ceiling, so these are a plan for a playtest overrun.

1. `d-volley` line 1 (2.9 s; the sergeant's line 2 stays).
2. `d-form` line 3 (6.9 s; the commanders' order is also in the sources list).
3. `d-intro` line 2 (9.5 s; Sycamore Shoals is in the sources and the limits).
4. `d-loy-card` line 2 (9.6 s; Ferguson's 6 October letter is in limit 8).
5. `o-loy-neighbour` with `d-loy-wounded` and `d-loy-spring` (about 40 s with the walk, `optionalTotal` becomes 2, the optional weight 17.5 per task). It is the first optional to go: the Patriot `o-neighbour` already covers "comrades saved".
6. `d-back` line 2 (10.3 s; it is repeated in limit 9 and `d-stand`).

**Never cut:** `c-catawba` (both lines: the Nation's sentence with the statement that its page names no battle, and the present-day line), `limits` 9, 10, 18 (it now carries WFAE's photo caption and the statement that no other opened source places Catawba men on the ridge) and 19, `d-loy-fire` (the two sources side by side), `d-end` lines 3 and 4 (the nine and the four counts), or any caption that attributes a quotation. Trims 1 to 4 bring the total to about 10 min 45 s; trims 1 to 6 to about 9 min 58 s.

If the mission runs **short** in playtest (a player who skips every optional is at 9 min 28 s, which is above 9 minutes and 88 s above ADR 0007's 8-minute floor, so no padding is added for the Q4 cut), lengthen `t-charge-fb` from 75 s to 95 s and add a second fire-from-cover pause at the rock band (`d-volley` replayed with `mate-a`'s line only, about 20 s); do not add a caption that states a count or a motive. The sheet's 10 to 12 is the wall-time band for a first play with the intro.

### 12.2 `setEnvironment` hours (weather `overcast` throughout; the engine blends over the transition)

| Moment | Hour | Weather | Blend |
| ------ | ---- | ------- | ----- |
| Start | 14.5 | overcast | 1 s |
| `tr-first` (the first shot, about three) | 15.0 | overcast | 3 s |
| `tr-rally` | 15.3 | overcast | 3 s |
| `tr-seg` (the rewind to the ring closing) | 15.4 | overcast | 2 s |
| `tr-loy-fall` | 15.6 | overcast | 3 s |
| `tr-back` (the return, a few minutes after the flag) | 15.8 | overcast | 3 s |
| `tr-end` (dusk for `c-end`; sunset 5:35 p.m., G) | 17.3 | overcast | 4 s |

The rewind moves the light back from about 15.5 to 15.4 and the segment runs to about 15.7, so the segment's end and the return (15.8) read as one moment seen twice.

### 12.3 Cutscenes

| Id | Length | Content |
| -- | ------ | ------- |
| `c-intro` | 60 s | Section 3.1 |
| `c-end` | 64 s | The ridge at dusk under cloud: the Loyalist prisoners drawn up under guard, a surgeon bending over a seated man (`johnson`, silent, no face held), a burial party far off, the wagons, a white cloth on the ground; the march north in rain over a last shot of a dark trail. No face is held. `d-end` (6 lines, 61.4 s) |
| `c-catawba` | 24 s | Two landscape shots, **no figure held on either**: (1) 17 s, the empty crest in the last light, over line 1 (it starts at about 1 s and runs 14.6 s); (2) 7 s, a slope of wet leaves and rock fading into the dark wood, over line 2 (about 16.5 s to 21.8 s), then a 2 s fade to the end card. No mural or photograph is reproduced, and no costume or ornament is shown for any Native person (NN 2.2 gap). `d-catawba` (2 lines, 19.9 s) |
| `c-stand` | 28 s | The what-if. A long view from the slope at 40 m or more across the clearing toward the huddled crowd, smoke on the ground, small figures at the edge with their backs turned, a slow fade to the card text. Never a close view, no wound shown. `d-stand` (3 lines, 24.2 s) |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. `repeat` triggers fire each time their condition goes from false to true (runtime: latched until the condition falls); none is needed here. **Alertness (ADR 0020 decision 7):** 2 at the start, 3 from `tr-first` (the first shot) to `tr-seg`, 2 from `tr-seg` to `tr-cease` (so no ball is live in the segment or at the surrender), 1 from `tr-cease`. Scripted deaths and wounds are `casualty` actions and never count toward `losses`. Timers advance only while the mission clock runs, so they hold during cutscenes, segment cards and choice freezes (`runtime.ts`).

| id | `when` | `do` |
| -- | ------ | ---- |
| `tr-start` | objective `o-place` active | `checkpoint cp-start`; `setAlertness 2`; `setEnvironment weather overcast, hour 14.5, 1 s`; `showMarker m-foot`; `playSound snd-woods-drip`; `playDialogue d-form` |
| `tr-n1` | all of: dialogue `d-form` done, inZone `z-foot` | `startChoice n-approach` |
| `tr-first` | timer `t-first` elapsed | `checkpoint cp-first`; `setEnvironment weather overcast, hour 15.0, 3 s`; `setAlertness 3`; `playSound snd-rifle-crack`; `playSound snd-volley-ragged at z-crest`; `showMarker m-rocks`; `playDialogue d-climb`; `startTimer t-volley 21`; `startTimer t-charge-fb 75` |
| `tr-volley` | timer `t-volley` elapsed | `playDialogue d-volley` |
| `tr-charge` | all of: timer `t-first` elapsed, any of (objective `o-place` complete, timer `t-charge-fb` elapsed) | `setBehavior g-provincials charge-bayonet:m-charge-stop`; `playSound snd-bayonet-rock`; `playSound snd-yell-climb`; `cancelTimer t-charge-fb`; `playDialogue d-charge` |
| `tr-n2` | dialogue `d-charge` done | `startChoice n-charge` |
| `tr-rally` | timer `t-prov-back` elapsed | `checkpoint cp-rally`; `setFlag rally-called true`; `setEnvironment weather overcast, hour 15.3, 3 s`; `setBehavior g-provincials retreat:p-prov-back`; `setBehavior g-va-col skirmish:z-slope-high`; `playSound snd-whistle-silver`; `setObjective o-assault active`; `showMarker m-rocks`; `playDialogue d-rally`; `startTimer t-wound 20`; `startTimer t-ring 60` |
| `tr-wound` | timer `t-wound` elapsed | `casualty mate-b wounded`; `setObjective o-neighbour active`; `showMarker m-mate-b`; `playDialogue d-wounded` |
| `tr-neighbour-carry` | interact `mate-b` | `setFlag neighbour-carry true`; `pair assist mate-b with player`; `hideMarker m-mate-b`; `showMarker m-spring-2` |
| `tr-wound-safe` | all of: flag `neighbour-carry`, inZone `z-spring-2` who `mate-b` | `unpair mate-b`; `setFlag neighbour-helped true`; `playDialogue d-wounded-safe` |
| `tr-ring` | all of: timer `t-ring` elapsed, any of (not flag `neighbour-carry`, flag `neighbour-helped`) | `setObjective o-ring active`; `spawnGroup g-pat-ring`; `setBehavior g-loy-crest retreat:p-loy-ne`; `setBehavior g-va-col skirmish:z-ne-view`; `playSound snd-whistle-silver`; `showMarker m-ne-view`; `playDialogue d-ring` |
| `tr-seg` | all of: objective `o-ring` complete, dialogue `d-ring` done | `despawnGroup g-va-col`; `despawnGroup g-loy-crest`; `despawnGroup g-provincials`; `despawnGroup g-pat-ring`; `spawnGroup g-seg-loy`; `spawnGroup g-seg-pat`; `setAlertness 2`; `setEnvironment weather overcast, hour 15.4, 2 s`; `checkpoint cp-seg`; `setObjective o-crest active`; `startTimer t-loy-wound 31`; `startTimer t-loy-fall 38`; `switchRole seg-crest`; `playDialogue d-loy-card` |
| `tr-loy-wound` | timer `t-loy-wound` elapsed | `casualty loy-mate wounded`; `setObjective o-loy-neighbour active`; `showMarker m-loy-mate`; `playDialogue d-loy-wounded` |
| `tr-loy-carry` | interact `loy-mate` | `setFlag loy-carry true`; `pair assist loy-mate with player`; `hideMarker m-loy-mate`; `showMarker m-spring-1` |
| `tr-loy-spring-ok` | all of: flag `loy-carry`, inZone `z-spring-1` who `loy-mate` | `unpair loy-mate`; `setFlag loy-neighbour-helped true`; `playDialogue d-loy-spring` |
| `tr-loy-fall` | all of: timer `t-loy-fall` elapsed, dialogue `d-loy-card` done, any of (not flag `loy-carry`, flag `loy-neighbour-helped`) | `setEnvironment weather overcast, hour 15.6, 3 s`; `playSound snd-whistle-silver`; `setBehavior ferguson ride:p-ferguson`; `casualty ferguson dead`; `showMarker m-ferguson-fall`; `playDialogue d-loy-fall` |
| `tr-n3` | dialogue `d-loy-fall` done | `showMarker m-flag`; `startChoice n-surrender-l` |
| `tr-loy-fire` | timer `t-loy-fire` elapsed | `casualty g-seg-loy dead` count 1; `casualty g-seg-loy wounded` count 3; `playSound snd-volley-ragged`; `playSound snd-shot-distant`; `playDialogue d-loy-fire` |
| `tr-back` | dialogue `d-loy-fire` done | `despawnGroup g-seg-loy`; `despawnGroup g-seg-pat`; `spawnGroup g-prisoners`; `spawnGroup g-pat-ne`; `spawnGroup g-guard`; `setEnvironment weather overcast, hour 15.8, 3 s`; `checkpoint cp-back`; `setBehavior fire-pat scripted`; `setObjective o-surrender active`; `switchRole MAIN_ROLE`; `playSound snd-shot-distant at z-clearing`; `playDialogue d-back` |
| `tr-back-done` | dialogue `d-back` done | `setFlag back-done true`; `showMarker m-edge` |
| `tr-n4` | all of: flag `back-done`, inZone `z-clearing-edge` | `startChoice n-prisoners` |
| `tr-cease` | timer `t-cease` elapsed | `setFlag ceased true`; `setAlertness 1`; `setBehavior campbell goto:m-clearing`; `setBehavior shelby goto:m-clearing`; `playDialogue d-cease` |
| `tr-protect` | dialogue `d-cease` done | `casualty prisoner wounded`; `setObjective o-protect active`; `showMarker m-prisoner`; `playDialogue d-protect`; `startTimer t-end 45` |
| `tr-protect-carry` | interact `prisoner` | `setFlag protect-carry true`; `pair assist prisoner with player`; `hideMarker m-prisoner`; `showMarker m-guard` |
| `tr-protect-safe` | all of: flag `protect-carry`, inZone `z-guard` who `prisoner` | `unpair prisoner`; `setFlag protect-helped true`; `playDialogue d-protect-safe` |
| `tr-end` | any of: timer `t-end` elapsed, dialogue `d-protect-safe` done | `setEnvironment weather overcast, hour 17.3, 4 s`; `cutscene c-end` |
| `tr-catawba` | dialogue `d-end` done | `cutscene c-catawba` |
| `tr-finish` | dialogue `d-catawba` done | `endMission o-pass-ridge` |

`tr-charge` waits for the first shot and then for the player's arrival at the rock band or the fallback timer, so a fast player is never waiting and a slow player is carried. `tr-ring` and `tr-loy-fall` wait for a pair walk in progress, so the dialogue never overlaps an assisted walk's lines. N3 and N4 set `t-loy-fire` and `t-cease` themselves (section 4). The what-if and the fail run from the node actions and `failConditions`. **A spawn swap** (`tr-seg` and `tr-back`) replaces the missing rewind of NPC state: the Patriot groups are despawned for the segment and the surrender crowd is spawned fresh.

---

## 14. Engine features M21 needs that do not exist yet

Everything below was checked against `src/` on 2026-12-08 by name (`src/gameplay` holds `boat`, `horse`, `mission`, `npc`, `player`, `speech` and `weapons`; `src/missions` the schema, runtime and validator); "none" means no match. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script.

| # | Feature | Why M21 needs it | Exists? | Priority | Fallback if late |
| - | ------- | ---------------- | ------- | -------- | ---------------- |
| 1 | **A player rifle**: 32 s reload, a patched ball, 3 mrad aim cone, no bayonet (WT 6.1 rows 5, 13, 22, 26) | The role carries a long rifle, and the mission's point is the rifleman among the trees | None. `src/gameplay/weapons` has the musket only (`musket-tuning.ts`, `player-musket.ts`); `rifle` exists as an NPC troop class (`npc-combat-tuning.ts`). The same item is M17's item 1 | **Needed** | A musket with the rifle's reload and cone, a rifle mesh on it |
| 2 | **A same-stage `switchRole` to a segment and back** (`MAIN_ROLE` returns the militiaman where he was left), with groups despawned and spawned between | The Loyalist rewind (`tr-seg`, `tr-back`) | Exists in `runtime.ts` and `runtime-api.ts` (the spawn is omitted for `MAIN_ROLE`); never run across a same-stage segment (M15 and M17 ask for the same test, E-20) | **Needed** (a test) | Move the segment to the end, as M12 does: the Patriot role plays through N4 and the mission ends on the Loyalist segment (N3, the flag and the firing from inside) before `c-end`; section 2.2 beats 7 and 8 swap |
| 3 | **A `surrender` behaviour** (ground arms, hands up) | The Loyalists give themselves up at the wagons and stand as `g-prisoners` | None. `BEHAVIORS_V1` has no `surrender` (M17 item 6) | **Needed** | The spawn swap the script uses: despawn `g-seg-loy`, spawn the unarmed `g-prisoners`; a caption marks the moment |
| 4 | **A man who has put down his arms, or is wounded, is not a target** for the player or any NPC | D-07, S-34; `prisoner`, `g-prisoners`, `loy-mate` | To check: E-11b stops a wounded NPC firing; the player's shot landing on one is not confirmed (M17 item 7). The player cannot fire at `g-prisoners` in practice (alertness 2, the player is at the edge) | **Needed** (check) | `prisoner` and `g-prisoners` are `essential` or unarmed and placed away from the player's line of fire; at the clearing the firing arc is blocked by the guard line |
| 5 | **A scripted `casualty dead` on a mounted actor** (Ferguson falls from a white horse) | `tr-loy-fall` | To check: `casualty` exists; a mounted actor's dismount is not confirmed (M17 item 9; ADR 0018 mounts for NPCs) | **Needed** (check) | Ferguson is dismounted and wounded in the camp, the horse rides off riderless, and the narrator's caption carries the fall |
| 6 | **Blank volleys and smoke on cue at alertness 2**, and scripted falls at 35 m or more | The firing after the surrender; the segment's Patriots | Partial: ADR 0020 decision 7 makes a volley a salute fired high at alertness below 3; smoke exists (`smoke.ts`); a flash and recoil on a scripted cue is not confirmed | **Needed** (VFX) | Sound, smoke and the scripted `casualty` actions; no muzzle flash |
| 7 | **Assisted walk and `pair`** (E-08c) for `mate-b`, `loy-mate` and `prisoner` | `o-neighbour`, `o-loy-neighbour`, `o-protect` | Exists: `pair`/`unpair` in `schema.ts` (ADR 0020 decisions 11 to 13); `unpair` takes one id. The `loyalist` side for `loy-mate` and `prisoner` in a pair is not confirmed | Needed | The S-20 rule: the man `follow:player` and walks beside the player |
| 8 | **A level-side limit** that turns the player back from the bare crest and the Loyalist line in the Patriot role (a boulder band and a steep face) | The Loyalist militia hold the crest; the player must not walk into it | None in the schema: zones do not block. Terrain, rock and bank meshes can | **Needed** (level) | A rock band and a fallen-tree fence along `z-slope-high`, and the sergeant's turn-back lines (`d-n1-hide`, `d-n2-press`) |
| 9 | **A downhill aim error for Loyalist fire** (an elevation-based spread or "aim high") | "Much of the volley firing ... was aimed too high" (NPS handbook) | None beyond the troop class's aim cone (`npc-combat-tuning.ts`); the NPS lesson ties the inaccuracy to firing downhill | Nice | A widened cone for `troop: 'militia'` on `g-loy-crest` and a longer `fireAt`; the player's exposure target 7.5 is tuned by hand |
| 10 | **A steep, rocky, wooded ridge with NPC pathing**: slope walking, a rock band, `skirmish` tree to rock, `charge-bayonet` down a slope to a stop marker and `retreat` up it | Beats 1 and 2 | The behaviours exist (E-11b built every `BEHAVIORS_V1` behaviour); NPC pathing on a 10 to 16 degree slope with boulders is untested; the character controller's slope limit is 45 degrees | **Needed** (level and a playtest) | A smoother crest ramp and fewer boulders; the charge is a straight line along the fall line |
| 11 | **Item, outfit, character and sound ids**: `long-rifle`, `powder-horn`, `hunting-shirt`, `loyalist-militia`, `loyalist-provincial`, a white `horse-officer` variant, and six sounds (`snd-rifle-crack`, `snd-yell-climb`, `snd-whistle-silver`, `snd-bayonet-rock`, `snd-volley-ragged`, `snd-woods-drip`) | The cast and the sound | None in `SLICE_*` (only `militia-man`, `redcoat-*`, `civilian-*`, `sailor`; `militia-musket`, `brown-bess-short`, `bayonet`, `cartridge-box` and `horse-officer` exist) | **Needed** (art: ART-06, ART-07) | Recolors of `militia-man` and `redcoat-line-infantry`; reuse `snd-shot-distant`, `snd-volley-regulars` and `snd-huzza-regulars` |
| 12 | **A wet, overcast look and a drizzle in the intro** | "The forenoon of the day was wet"; the night ride in the rain (intro) | Partial: `Weather` has `overcast` and `rain`; a cutscene cannot set weather, only camera shots | Nice | Overcast and a quiet `snd-woods-drip`; the intro's rain is a caption |
| 13 | **A rock and boulder prop family and a ridge heightmap with a bare crest** (set #9 `m1`) | The map | None (level and art) | **Needed** | A low-poly boulder set and the crest as a flat strip |
| 14 | **A caption line with `to` set to an actor in a segment** | `loy-sgt`, `loy-mate` speak to `player` | Exists (`CaptionLine.to`, ADR 0023); `player` is valid in a segment | n/a | n/a |
| 15 | **A segment role with `rounds: 0` and a musket in hand, and a `loyalist` role side** | The Loyalist segment | `RoleDef.rounds` of 0 passes the validator (M17 item 8); `Side` includes `loyalist` | Needed (a play check) | A `hessian` or `british` side tag is wrong; keep `loyalist` |
| 16 | **Dialogue overlap**: `playDialogue` calls within seconds of each other | `d-loy-wounded`, `d-loy-card`, `d-loy-fall` on timers | To check: the runtime's queue or overlap rule is not confirmed | Nice (check) | The gating conditions in section 13 (a pair in progress holds the next line) and timers 10 s or more apart |
| 17 | **Narrator-only cutscenes and `cues`** | `c-end`, `c-catawba`, `c-stand` | Exist (speaker `narrator`) | n/a | n/a |

---

## 15. Sources used for this script

**Pages I opened on 2026-12-08, saved as raw page text (curl, then HTML stripped to text, or `pdftotext` for the PDF) and read, not fetch summaries (W):**

- **W1.** Catawba Indian Nation, "About The Nation": https://catawba.com/about-the-nation . The Revolution sentence word for word; "Our Heritage"; "Catawba Today" (York County, "over 3300 enrolled members"); the self-name; footer "© Catawba Indian Nation". No hit for Kings Mountain, Cowpens, Camden, Waxhaw, Sumter, Ferguson, Overmountain, 1780 or 1781. Nation-run.
- **W2.** WFAE, "Exhibit highlights Catawba Nation contributions to American Independence", Marshall Terry, "Published July 17, 2026": https://www.wfae.org/arts-culture/2026-07-17/exhibit-highlights-catawba-nation-contributions-to-american-independence . Read from the HTML: the four `figcaption` captions (one quoted in limit 18), the reporter's lead sentence, the archivist Ensley Guffey's quotations, the banner of "about 60 names", "The nearby rival Cherokee tribe backed the loyalists" (the reporter's, which `native-nations.md` 1.7 does not support: the Cherokee were divided; not used), "Today, the tribe is based in Rock Hill and has more than 3,300 members". A radio station, not nation-run.
- **W3.** NPS, *Kings Mountain National Military Park, South Carolina* (Historical Handbook No. 22, 1955; reprint 1961): https://irma.nps.gov/DataStore/DownloadFile/466603 . Text extracted with `pdftotext`; read for the Ferguson threat, Sycamore Shoals, the march, the picked men, the rain and wrapped locks, the columns, the Loyalist strength, the battle, the surrender, the aftermath, the effects and the self-guiding tour. Institutional.
- **W4.** NPS, "Patriots and Loyalists": https://www.nps.gov/kimo/learn/patriots-and-loyalists.htm ("last updated February 27, 2025"). "Other than Major Patrick Ferguson, every one else was an American"; the Loyalists "were American colonists who wanted to remain part of the British Empire"; most from North and South Carolina; Provincials from Connecticut, New York and New Jersey; Ferguson's papers burned. Institutional.
- **W5.** NPS, "The Forest": https://www.nps.gov/kimo/learn/nature/the-forest.htm ("Last updated: July 25, 2025"). Institutional.
- **W6.** NPS, "Tactics in the Battle of Kings Mountain" (teachers' reading): https://www.nps.gov/common/uploads/teachers/lessonplans/Reading%20-%20Tactices%20in%20the%20Battle%20of%20Kings%20Mountain.pdf . Extracted text. Institutional.
- **W7.** ABT, "Hunting for Loyalists": https://www.battlefields.org/learn/articles/hunting-loyalists . Institutional.
- **W8.** ABT, "Kings Mountain Battle Facts and Summary": https://www.battlefields.org/learn/revolutionary-war/battles/kings-mountain . Institutional.
- **W9.** *Encyclopedia of the American Revolution: Library of Military History*, "Kings Mountain, South Carolina" (Encyclopedia.com): https://www.encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/kings-mountain-south-carolina .
- **W10.** Robert Campbell, "Narrative of the Battle of King's Mountain" (Teaching American History): https://teachingamericanhistory.org/library/document/narrative-of-the-battle-of-kings-mountain/ . The transcription has some OCR errors; the phrases quoted read cleanly.
- **W11.** Diary of Lt. Anthony Allaire (transcription): https://tngenweb.org/revwar/kingsmountain/allaire1.html .
- **W12.** "We were attacked" (a Royalist officer's letter, American Battlefield Trust): https://www.battlefields.org/learn/primary-sources/we-were-attacked .
- **W13.** JAR, William Caldwell, "The Fruits of Victory" (2 December 2021): https://allthingsliberty.com/2021/12/the-fruits-of-victory-loyalist-prisoners-in-the-aftermath-of-kings-mountain/ .
- **W14.** JAR, "The Battle of Kings Mountain: New Insights from Forgotten Documents" (September 2024): https://allthingsliberty.com/2024/09/the-battle-of-kings-mountain-new-insights-from-forgotten-documents/ .
- **W15.** Bob Sweeny, "The First Link: The Overmountain Victory" (overmountainvictory.org): https://overmountainvictory.org/km-one.html . "Copyright © 2024 by Bob Sweeny"; "Updated December 31, 2024"; names no sources. KM calls it "the Overmountain Victory page, no author".
- **W16.** Queen City News (FOX8), "America 250: The African Americans who fought in the Battle of Kings Mountain": https://myfox8.com/news/south-carolina/america-250-the-african-americans-who-fought-in-the-battle-of-kings-mountain/amp/ . The page shows "6 months ago" and no date.
- **W17.** Cherokee Nation: https://www.cherokee.gov/ (title "Cherokee Nation: cherokee.gov"). Nation-run; opened for the present-day line only.
- **W18.** United Keetoowah Band of Cherokee Indians in Oklahoma: https://www.ukb-nsn.gov/ ("one of only three federally recognized Cherokee tribes in the United States"; footer "© 2025 united keetoowah band OF CHEROKEE INDIANs in Oklahoma"). Nation-run; present-day line only.
- **W19.** Absentee-Shawnee Tribe, "About Us": https://www.astribe.com/about-us . "Today, there are three federally-recognized tribes of the Shawnee People: the Absentee-Shawnee, the (Loyal) Shawnee, and the Eastern Shawnee"; footer "© 2021 Absentee Shawnee Tribe of Indians of Oklahoma". Nation-run; present-day line only.
- **W20.** ABT, "Patrick Ferguson": https://www.battlefields.org/learn/biographies/patrick-ferguson . "dragged to the Rebel side by his stirrup ... pulled his pistol ... shot eight times".
- **W21.** ABT, "William Campbell": https://www.battlefields.org/learn/biographies/william-campbell . "bloody tyrant of Washington County".

The Eastern Band of Cherokee Indians' site (`ebci.com`, `www.ebci.com`, `ebci-nsn.gov`) did not connect from here on 2026-12-08 (a TLS failure), so the Eastern Band is not named.

**KM sources by number** (see `docs/research/battles/kings-mountain.md`, which opened each on 2026-12-03; I did not open these again): [14] NCDNCR; [16] NPS Biggerstaff's Old Fields (404; search-only); [18] NPS "African Americans at Guilford Courthouse"; [19] the NPS lesson (W6 re-reads it); [24] to [27] the NPS brochures and the geology page; [28] the USGS 3DEP point query (G). Draper (1881), Shelby's 1823 pamphlet, Chesney's diary, NCpedia and the NPS Overmountain Victory trail pages were not opened (KM Gaps). **No claim here rests on a page I did not open, except the 3DEP-based crest widths (G) and the Cleveland and Guilford items named as KM's in limits 12 and 16.**

**Other research docs read:** `people.md` Part 8 (Ferguson, Campbell, Shelby, Sevier, Cleveland, the other commanders, the Black men with Kings Mountain claims); `native-nations.md` 1.7, 1.8, 2.1 to 2.5, Part 4; `weapons-and-tactics.md` 4.9 and the M21 row of section 7; `maps-and-geography.md` 6.5; `uniforms-and-clothing.md` (hunting shirt, Loyalist provincials); `campaign-outline.md` M21 and Section 4; `docs/decisions/0012`, `0017`, `0019`, `0020`, `0021`, `0022`; the M17, M19 and M20 scripts as format models; `src/missions/schema.ts`, `grading.ts`, `validate.ts`, `runtime-api.ts` and `data/registries.ts`; `src/gameplay/npc/npc-combat*.ts`; `CREDITS.md` (the Native table only).

**Facts not in the research docs (all marked G in the script):** the player's company, the sergeant, the neighbours, every coordinate and zone size (all computed from the 54-degree bearing and the 550 m ridge), the spring positions, the rock band, the wagon count, the player's 20 balls, the flag on a ramrod, the alertness settings, the scripted casualty counts (and the difference between N4 `shield` and `watch`), the timings of the caption triggers, the dusk light for the end card, the white horse, Ferguson's duster, and the Provincials' coats. **Items still to verify before data lock (S or G):** the Royalist letter against Draper (1881, pages 516 and 517); Campbell's narrative against a clean transcription; the NPS handbook's tour text against the park's current trail map; Loyalist and Provincial dress at a museum; the park's trail map and the 3DEP lidar for the crest, slopes and springs; the WFAE page again at data lock (it carries a 2026 date and may be edited); the Catawba page again (undated).

---

## 16. Data notes, CREDITS rows and open questions (for the data task, `src/missions/data/m21-the-ridge.ts`)

### 16.1 Data notes

1. **Registry.** `long-rifle`, `powder-horn`, `hunting-shirt`, `loyalist-militia`, `loyalist-provincial` and the six sound ids (`snd-rifle-crack`, `snd-yell-climb`, `snd-whistle-silver`, `snd-bayonet-rock`, `snd-volley-ragged`, `snd-woods-drip`) are not in `SLICE_REGISTRIES`; the validator will reject them until they are added (section 14, item 11). `side: 'patriot'` on the role, `side: 'loyalist'` on the segment role and the Loyalist cast, `side: 'british'` on `ferguson` (the one British regular; the engine's Crown camp covers both). **No `camp` anywhere** and no `side: 'native'` (no Native actor).
2. **`historicalFigure` keys** are proposals: `ferguson-patrick`, `de-peyster-abraham`, `campbell-william`, `shelby-isaac`, `johnson-uzal`. Check them against `people.md` Part 8 (it has full entries for Ferguson, Campbell and Shelby and short ones for de Peyster and Johnson).
3. **Zone ids, markers and paths** are in 1.1 and 1.2; the crop is 880 by 680 m and every spawn is inside it (`maps` check: all x within -440 to 440, all z within -340 to 340).
4. **Pairs.** Three `pair assist` actions (`mate-b`, `loy-mate`, `prisoner`) with `unpair` of the same actor id. The explicit pair wins over S-20 (ADR 0020 decision 12). `unpair` takes one id (section 14, item 7).
5. **Choice flags.** The N1 to N3 options end with `startTimer`; N4 `shield` and `watch` start `t-cease` and add the casualties; N4 `stand` ends the mission and sets nothing else. N3 sets `flag-up` in every option. `t-loy-fire` is 4 s and `t-cease` 6 or 12 s; the timers hold during the choice freeze (S-5).
6. **Expected validator warnings.** N1, N2 and N3 each have one or two `historical` options (N1 `climb`; N2 `fall` and `stand`; N3 `ground`); N4 has none (accepted, as M12 S-55). Tone mix: every node heroic, neutral and dark. No Native actor, group or role exists, so no camp warning arises. The role has no bayonet and 20 rounds; the segment role `rounds: 0`.
7. **Triggers.** About 28 triggers, none `repeat`. The two spawn swaps are `tr-seg` and `tr-back`. `tr-charge` and `tr-loy-fall` gate on a flag or a timer so the dialogue never overlaps.
8. **Counts.** 73 caption lines (main path 320.5 s of caption time, 153.9 s more on branches and the what-if). Tags: P 24, I 33, V 16, no G and no S. The final count is the data file's (R-20).
9. **Cards.** `showCard` is not used. Both segment cards come from `switchRole`.
10. **Lines kept out on purpose:** "Tories", "rebels" and "savages" in the narrator's voice; "Give them Buford's play" and "Tarleton's quarter" as attested cries; "I'm king of the mountain" and "such damned banditti"; Shelby's "I will not stop until night"; Campbell's "For God's sake, don't shoot" and "Shout like hell and fight like devils" as caption speech; the sword fight with Williams; "Robert Young killed Ferguson"; Ferguson shooting a man at the surrender; Campbell ordering riflemen to fire into the prisoners; "Indian fashion" and "Indian war-whoop" in any caption; "warriors" outside the WFAE quotation in limit 18; any claim that Catawba, Cherokee or Shawnee men were on the ridge; the Nation's "only three tribes" and its Washington's-journals sentence; the Nation's self-name; a Catawba population figure; "1,800 Overmountain Men"; "Scotch-Irish" for all the Patriots; a named Black soldier with a line; John Brody on screen; any speech for Ferguson, de Peyster, Campbell, Shelby or Dr. Johnson; any Native person speaking.

### 16.2 CREDITS rows needed (not edited by me)

The Native table has 75 data rows (MD-18b; MD-19b widened three, added none). The M21 Native content needs **two widenings and five new rows** (six if the architect wants K9 as its own row for the handbook, which is an institutional source for non-Native facts and may stay in `sources` only):

| Action | Row | What to add |
| ------ | --- | ----------- |
| **Widen** (required) | Catawba Indian Nation, "About The Nation" (K1, https://catawba.com/about-the-nation) | M21 `c-catawba` lines 1 and 2: the quoted sentence, the statement that the page names no battle (a text search found no Kings Mountain, Cowpens, Camden, Waxhaw, Sumter, Ferguson, Overmountain, 1780 or 1781), and "The modern day tribal lands are located in York County, South Carolina." The row says "M21: the note beside the museum caption", which the Q4 ruling makes wrong (the card has no caption beside it) |
| **New** (required) | WFAE, "Exhibit highlights Catawba Nation contributions to American Independence", Marshall Terry, 17 July 2026 (K2; a news report, not nation-run), https://www.wfae.org/arts-culture/2026-07-17/exhibit-highlights-catawba-nation-contributions-to-american-independence | Nation column: Catawba (Catawba Indian Nation, South Carolina). M21 History Notes limit 18 only, not the card (the page's own photo caption quoted, labelled as WFAE's and as naming no source; the statement that no other opened source places Catawba men on the ridge; the archivist's words, the banner, the exhibit, the population figures) |
| **New** | NPS, "Tactics in the Battle of Kings Mountain" (K3; institutional), the PDF address above | Catawba and Cherokee, as the Park Service names them. M21 History Notes limit 19: "was considered a buffer zone between the Catawba and Cherokee Indian nations" |
| **New** | NPS, Kings Mountain NMP, "The Forest" (K4; institutional), https://www.nps.gov/kimo/learn/nature/the-forest.htm | Native Americans, no nation named. M21 limit 19: the piedmont "first occupied by Native Americans who shaped the landscape through burnings and agriculture"; the summit possibly cleared by "earlier Native American inhabitants" |
| **New** | ABT, "Hunting for Loyalists" (K5; institutional), https://www.battlefields.org/learn/articles/hunting-loyalists | Cherokee and Shawnee, as the Trust names them. M21 limit 19: the settlements' "fraught relationships with the neighboring Cherokee and Shawnee Nations" |
| **New** | Cherokee Nation, official site (K6; published by the Nation), https://www.cherokee.gov/ | Cherokee Nation (Oklahoma). M21 limit 19, the present-day line only |
| **New** | United Keetoowah Band of Cherokee Indians in Oklahoma, official site (K7; published by the Band), https://www.ukb-nsn.gov/ | Cherokee (the Band). M21 limit 19, the present-day line only |
| **Widen** | Absentee-Shawnee Tribe, "About Us" (K8, https://www.astribe.com/about-us) | M21 limit 19: the Tribe's own sentence that three federally recognized Shawnee tribes exist, and the Tribe named as present today. The row now covers M6 only |
| **Optional new** | NPS Historical Handbook No. 22 (K9; institutional), https://irma.nps.gov/DataStore/DownloadFile/466603 | Native content only in limit 19: "old hunting and Indian trails", "the old Cherokee Ferry Road", volunteers who stayed home "to protect the settlements from the Indians" (no nation named). Everything else the handbook gives is non-Native and goes in `sources` |

Non-Native sources (the Park Service pages, the Trust, Encyclopedia.com, Campbell, the Royalist letter, Allaire, both JAR articles, Sweeny, Queen City News) go in the History Notes `sources` list only; CREDITS has no table for them (as MD-19b noted). The Native count becomes 75 plus the new rows (80 with K9). `tests/unit/ui-front.test.ts` needs the new count if it counts rows.

### 16.3 If a row were removed

If K2 is not added, limit 18 loses the photo caption and the statement about other sources, and the card is unchanged (the Q4 ruling already took the caption off it). If K6 to K8 are not added, limit 19's closing sentence and the Cherokee and Shawnee names drop with them; the buffer-zone sentence names two nations and cannot be said without their present-day line (NN 2.1 rule 4), so **drop the whole of limit 19 except the Forest sentence in that case**, and keep K3 to K5 out. If K3 to K5 are not added, limit 19 drops entirely and nothing else changes.

### 16.4 Open questions (a recommendation in each; the architect ruled all of them in the MD-21a rulings, ADR 0022, and each bullet ends with its ruling)

- **Q1. A Loyalist segment, not an "or".** The sheet says "a Virginia militiaman ... or a Loyalist militiaman". This script plays both: the Patriot role for the climb and the clearing, and a two-minute rewind to the crest as a Loyalist neighbour. *Recommend the segment:* it puts "a civil war" on screen without a second role to build, follows M15 and M17, and gives the surrender two sides. If the rewind test fails, the fallback in section 14 item 2 stands. **Ruled: accepted (the Loyalist segment as a same-stage rewind).**
- **Q2. Four nodes.** N1 and N2 as the sheet's, the surrender twice (N3 Loyalist, N4 Patriot). The sheet's Loyalist "answer the order to charge" is not a node (Changes 2). *Recommend four and not five:* no source gives a Loyalist militiaman a choice about the charge, and a fifth node costs about 15 s and the 12-minute ceiling. **Ruled: accepted (four nodes).**
- **Q3. The what-if has no grade.** The sheet says "graded down". *Recommend the what-if* (N4 `stand`, a narrator cutscene): it ends the mission at the moment that must not be played, and the choice summary and History Notes say what the sources say. The alternative is a capped pass with `gradeCap: 'C'` and the one-line summary; it plays the aftermath in `d-cease` with the man standing by, which the BRIEF's "never played as an act" is harder to keep. **Ruled: accepted (the what-if `c-stand`, no grade).**
- **Q4. The Catawba note: two separately attributed sentences, or the Nation's alone.** **RULED, the stricter reading (architect, MD-21a rulings, ADR 0022): the Nation's alone.** `c-catawba` keeps line 1 (the Nation's sentence and "The page does not name Kings Mountain") and line 4 (York County today, now line 2). WFAE's photo caption and the statement that no other opened source places Catawba men on the ridge are in History Notes limit 18, quoted and labelled as a news photo caption that names no source. A card or note never says what Catawba men did at a battle, even in a quotation, unless the Nation's own page says it. Applied in MD-21b: the cutscene is 24 s, `d-catawba` is two lines (19.9 s), the beat total is 683 s = 11 min 23 s (568 s = 9 min 28 s with no optional), K2 is a `limits` row.
- **Q5. Repeat the Nation's sentence from M20.** M20 and M21 both quote it. *Recommend repeating it:* a player can replay any mission from the timeline in any order, and the sentence is the one the R-26 gate cleared. A pointer to M20 would make M21 depend on M20. **Ruled: repeating the Nation's sentence is fine (missions replay in any order).**
- **Q6. Limit 19 and its rows.** The NPS lesson's "buffer zone between the Catawba and Cherokee Indian nations", the Forest page's Native land use, ABT's "fraught relationships" and the handbook's "Indian trails", with a present-day line for the Cherokee Nation, the United Keetoowah Band and the Absentee-Shawnee Tribe (three new rows, one widened). *Recommend keeping it as written:* the sources do say it, the card has no Cherokee or Shawnee deed, and each nation is named with its own site. It is the first place the Cherokee appear in the campaign's History Notes with a source-named present-day line. If the architect prefers fewer rows, section 16.3 says what drops. The Eastern Band's site did not load; it is not named. **Ruled: limit 19 stands.** The Eastern Band stays unnamed until its site opens.
- **Q7. The WFAE card text names the radio station.** "WFAE, the Charlotte radio station" in a caption. *Recommend keeping it:* the page's title says "WFAE 90.7 - Charlotte's NPR News Source". The report is dated 17 July 2026; re-open it at data lock. **Ruled: accepted, with the station named in `limits` (limit 18), not in a caption (Q4).**
- **Q8. N4 consequences differ by branch (G).** `shield` ends the firing in 6 s with 2 men wounded; `watch` in 12 s with 2 dead and 4 wounded. No source says anyone stepped between the prisoners and the fire, and no source counts the men shot after the surrender. *Recommend keeping it:* a choice with no consequence is not a choice, the counts are small and at a distance, the History Notes say the design, and nothing is counted as `losses`. If the architect does not want a count to move with the choice, make both the same (2 dead and 4 wounded) and the difference is the sergeant's line and the grade. **Ruled: accepted (N4 `watch` casualties at 35 m or more, no close view).**
- **Q9. Scripted deaths of surrendered men.** `watch` includes 2 `dead`. Rule 2.5 allows "a cut, sound, a caption or a witness scene". *Recommend keeping 2 dead at 35 m with no close view,* because "surrendering men became targets for revenge" (ABT) and "a number of patriots continued to fire into the group of defenseless Tories" (NPS) say men died; a scene with no harm would be a falsehood in the other direction. **Ruled: accepted (none counted as losses).**
- **Q10. The mission clock is 8 min 7 s with all optionals.** Wall time is 11 min 43 s (11 min 23 s after the Q4 cut). *Recommend accepting;* section 12.1 gives the cuts and section 12.1's last paragraph the add. **Ruled: accepted.** After the Q4 cut the wall time is 11 min 23 s and the minimum 9 min 28 s (ADR 0022's text quotes the pre-Q4 figures, an 8 min 7 s clock and a 9 min 48 s minimum; the clock is unchanged). Both are inside ADR 0007's 8 to 15 minutes.
- **Q11. The grade weights.** `objectives` 20 (a floor, all five primaries done in any pass), `optional` 35, `choices` 45 (section 7). *Recommend keeping;* the sheet's "comrades saved" and "prisoners protected" are optionals and all five grades are reachable. If the architect wants `casualties` back, a `g-mess` of three would need NPC deaths from live fire the script mostly scripts away. **Ruled: accepted (weights 20/35/45).**
- **Q12. Black soldiers in `c-end`.** One sentence from Queen City News, attributed to the ranger and the report, "accounts say" in the History Notes. The report is a 2026 television news item that cites "historical and family accounts". *Recommend keeping it,* with the History Notes limit 16 stating the sources; the alternative is History Notes only. It is the only mention in the campaign's M21 material of the Black men with a Kings Mountain claim. **Ruled: accepted (the attributed Queen City News sentence, with limit 16).**
- **Q13. Corrections to `battles/kings-mountain.md`, `native-nations.md` 1.8 and the sheet (not mine to edit).** (a) The WFAE mural line is WFAE's photo caption, not a museum caption, and the "almost every major battle" line is the reporter's. (b) KM source 17's "catawbaindian.net (not opened)" should read https://catawba.com/about-the-nation. (c) KM Attested words has "Give them Buford's play" from the Overmountain Victory page; the page names no author in KM but shows Bob Sweeny's copyright. (d) The sheet's "30 NPS, 32 Campbell, 36 JAR, 12 Encyclopedia.com" is right as counts of condemned but Encyclopedia.com's page says 30 were tried and 12 condemned (Changes 7). (e) The loyalist-letter claims about Campbell's orders to fire on prisoners (limit 12) are not in KM. *Recommend a short R task to fix KM and NN 1.8, and the sheet at the next sync.* **Ruled: to MD-21b. Done in MD-21b, 2026-12-08:** (a) to (e) applied in `battles/kings-mountain.md` and `native-nations.md` 1.8 and marked "Corrected 2026-12-08" where they stand; the sheet's own wording is historian A's (MD-22a).
- **Q14. The KM crest-width rule is kept.** A plateau of 40 to 100 m with a bare crest line of 20 to 40 m (3DEP, G). *Recommend keeping it;* the NPS's own feet and yards conflict is limit 3. **Ruled: accepted (the KM crest-width rule).**
- **Q15. `historicalFigure` keys.** Five proposed keys (16.1 note 2). *Recommend confirming them against `people.md` in the data task.* **Ruled: accepted; the keys are checked against `people.md` at data lock.**

### 16.5 Not touched

`docs/missions/campaign-outline.md` (historian A), `CREDITS.md`, `src/`, the ADRs, `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md`, `docs/research/*` other than `battles/monmouth.md` (the MD-21a part 1 fix: its status line, its Stockbridge Company row and new source 36, which now give ABT's own list of peoples and attribute "Mohican, Wappinger, and Munsee men from Stockbridge, Massachusetts" to the NPS Van Cortlandt's Woods page), and `m16` to `m20` scripts.

## 17. Data written (MD-21c, 2026-12-09)

`src/missions/data/m21-the-ridge.ts` (export `M21`, id `a6-kings-mountain`), `src/missions/data/registries-m21.ts` and `tests/unit/mission-data-m21.test.ts` (40 tests). Registered in `src/missions/data/unreleased.ts` with M20 and not exported from `data/index.ts` (ADR 0014). The validator reports no errors and one warning, the accepted `choices[3]: no option is marked historical` (note 6 above).

1. **Counts.** 73 caption lines, 28 triggers, 13 actors, 9 groups, 12 zones, 14 markers, 4 cutscenes (`c-intro` 60 s, `c-end` 64 s, `c-catawba` 24 s, `c-stand` 28 s; the captions inside them run 50.9, 61.4, 19.9 and 24.2 s, so each fits its shots). Five checkpoints, one segment (`seg-crest`), three outcomes (pass, killed, the `o-wi-stand` what-if with no grade). Grading 20 / 35 / 45, thresholds S 90, A 75, B 58, C 40.
2. **Differences from the script, in the open.** (a) The sergeant is two ids, `sgt` on the slope and `sgt-cl` at the clearing (an actor spawns at one place; the two are 150 m apart); `sgt-cl` starts hidden and `tr-back` brings it in. (b) Every actor and group of a later beat uses `initial: false` and `spawnActor` / `spawnGroup`; the test checks which ones start hidden. (c) The Loyalist segment sets `weaponLock fire: true` in `tr-seg` and nothing unlocks it, so the player's fire stays locked at the clearing too; the script's fallback of "no ammunition" is not used. (d) The nine groups are the script's section 8.2 groups, unchanged (`g-prisoners` takes three character types through `characters`). (e) The registry adds five sound names (`snd-yell-climb`, `snd-whistle-silver`, `snd-bayonet-rock`, `snd-volley-ragged`, `snd-woods-drip`) ; `snd-shot-distant` is in the slice list and `snd-rifle-crack` comes from `M17_SOUNDS`, which with `M17_OUTFITS` is reused. (f) The `ferguson` actor uses mount `horse-officer` and is never shown shooting anyone; `casualty dead` for him is scripted and not a loss.
3. **Quote check at data lock (2026-12-09).** Re-read on their pages: the Trust's Kings Mountain battle page (the "be your own officer" line and the casualty figures), the Royalist officer's letter ("impossible to form six men together", "to save the lives of the brave men who were left"), Encyclopedia.com (the surrender passage, the official report "says benignly", "only with great difficulty"), Campbell's narrative ("obstinately stood until some of them were thrust through the body", "the firing immediately ceased"), Queen City News (the ranger's "as many as a dozen", five named) and the Catawba page (the sentence). **Not re-read at data lock, and named so in limit 22:** the Park Service handbook and teachers' reading, the Allaire transcription, both Journal of the American Revolution articles, and the Sweeny page; their wording in the captions is the MD-21a reading.
4. **Native checklist (script 9.1) after the data.** No Native actor, group, role, character id or `camp` (the test checks all); `c-catawba` is narrator only, two lines, each carrying the Nation's page as its source, the first ending "The page does not name Kings Mountain.", the second the York County line; no Native word or self-name printed; WFAE's photo caption, the Cherokee and Shawnee context and the "no page places Native men on the ridge" statement are in limits 18 to 20 only, and the test checks the caption text appears nowhere else; no text says a nation reviewed anything. The Nation's name carries the word "Indian" and nothing else in the captions does (the test allows "Indian" only there).
5. **Wording.** Loyalists are neighbours and men; "Tories" is not in any caption (the Park Service handbook's own word is quoted only in limit 22 as the source's habit). "brave" appears once, inside the Royalist officer's quotation. Ferguson, de Peyster, Campbell, Shelby and Dr. Johnson have no spoken line (the test checks). The surrender and the revenge are not chosen between in any caption (`d-back`, `d-cease`, `d-stand`).
6. **Engine needs, updated.** Built since the script and used here: `spawnActor` / `despawnActor`, hidden `initial: false`, `weaponLock`, group `mount`, `switchRole` same-stage segments, `pair assist`, `casualty` with `count`. Still needed from the level and engine side: (i) art for `loyalist-militia`, `loyalist-provincial`, `hunting-shirt` and the Loyalist outfit; (ii) `charge-bayonet`, `retreat:<path>`, `ride:<path>`, `column-march` and `crowd:<zone>` behaviours on the NPC side with the markers given; (iii) the level must keep the crest segment's 138, -108 spawn on the crest line and close any path back to the slope while the segment runs; (iv) the `scripted` behaviour for `fire-pat` (it only stands and shouts; no player-visible shot is fired at a surrendering man).
7. **Questions for the architect.** (a) The unreleased list now holds M13 to M24; no app file imports it, so nothing opens in mission select. (b) CREDITS rows in 16.2 are still the architect's to add (not touched by me). (c) The limits count is 22 and the sources 21; if the History Notes screen needs a cap, say so.
8. **Level ruling: no breastwork, no stockade on the ridge (2026-12-10).** The question was whether `cb_breastwork_a` (felled logs and an earth bank, 6 m) or `cb_stockade_a` (pointed upright logs, 6 m), both in `set-09-carolinas`, belong on the crest or at the camp. Answer: **neither.** What the sources give:
   - The Park Service teachers' reading (read in MD-21a, row 13 of the research table and limit 17): Ferguson "prepared no breastworks". The 1955 Park Service handbook (Project Gutenberg text, re-read 2026-12-10) describes the ground only as stony, 60 to 120 feet wide, with the tree line almost to the top, and names no built work; Ferguson wrote Cornwallis that he had "taken a post where I do not think I can be forced by a stronger enemy", the ground being his defence.
   - Campbell's narrative: the Loyalists had "their wagons drawn up on their flank across the end of the mountain, by which they made a strong breast-work", and sat behind "a chain of rocks". That is wagons and natural rock, which the layout already carries (four carts and baggage across the north-eastern end, the ledge outcrops and boulders on the crest band).
   - A secondary page (amrevnc.com) also says Ferguson built no defences and put his wagons in a small circle; it is a lead only and is not used for a number. No source describes logs, earth, stakes or a palisade, so a log breastwork or stockade would be an invention.
   - **Layout ids and rough positions (map metres, origin at the crop centre, +x east, -z north).** Keep the wagon arc: `cart` at about (179, -171), (192, -156), (203, -137) and (212, -116), baggage (barrels, bundles, a trunk) at about (170, -150) to (183, -125), the arc centred near (195, -145), 15 to 20 m north-east of the surrender clearing (182, -132, r 32) so the survivors can "huddle around the wagons" (Encyclopedia.com). Keep the `rk_ledge` run along the crest edge from about (-166, 137) to (109, -63) and the boulders on the slope. Do not add `cb_breastwork_a` or `cb_stockade_a` anywhere on the map.
   - **One layout concern for the level side.** The crest band is drawn with `cb_wall_stone_a/b`, a laid fieldstone wall, as the stand-in for the "chain of rocks". A regular dressed wall reads as a prepared defence, which is what the Park Service says did not exist. Prefer a denser, irregular line of `rk_ledge`, `rk_cluster` and `rk_boulder_a/b` over the same line (t 60 to 400, o 13 to 19, spacing 6 to 10 m), and keep the invisible block that stops the Patriot role from walking onto the bare crest. This is a request, not an edit: `src/level` is not mine.

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N4 `watch` (hold your fire and stand by) is now marked `historical` as the likeliest reading; the accepted warning is gone and a limit says so. The game does not say the act happened.


**Update 2026-12-11 (MD-16).** `t-volley` 14 to 21 s, `t-loy-wound` 20 to 31 s, `t-first` 3 to 5 s, `t-prov-back` 13, 14 and 11 s (fall, stand, press) and `t-loy-fire` 11 and 12 s (ground, resist), so each caption starts after the one before it ends.

## 18. Walked beats added 2026-12-17 (length work)

Data: `src/missions/data/m21-the-ridge.ts`; one limit added (24 in all).

- **Walk the column's line** (`o-line`, primary, now the first objective; `o-place` follows it): to the rear of the column (`z-line-w` (-4, 121)) and the head of Campbell's men (`z-line-e` (101, 45)), then the foot of the slope. Captions: an invented neighbour, and the Park Service's column positions. The Shelby remark stays unused.
- **The evening on the field** (after the prisoners, before `c-end`): `o-arms` (three piles of grounded arms in the clearing, `z-arms-a/b/c`), `o-water` (a kettle from the spring `z-spring-1` to Dr. Johnson at `z-johnson`), `o-grave` (the place Ferguson fell, `z-fall`). Basis: the handbook (the Patriots rested on the field, Dr. Johnson tended both sides, Ferguson was buried on the field), Encyclopedia.com on the grounded arms, Campbell's narrative for 1,500 stands of arms. Dr. Johnson has no line. `tr-end` now waits for `field-done`.
- The Loyalist segment is unchanged.
