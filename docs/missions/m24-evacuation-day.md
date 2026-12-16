# M24. Evacuation Day (`a6-evacuation`): mission script

> **Status:** DATA WRITTEN (MD-24c, 2026-12-08; section 17). FIRST COMPLETE PASS (MD-24a, historian-mission-designer B, 2026-12-08). Build-ready script in prose and tables that map one to one onto `MissionDef` (schema v3 with the ADR 0012, 0015, 0018, 0020 and 0023 additions). The typed file is `src/missions/data/m24-evacuation-day.ts` (section 17 lists where it differs from this script). Every quotation in the captions was checked on 2026-12-08 against the raw text of the page, book or transcription named in section 15, not a fetch summary. Section 14 lists the engine features the script needs that do not exist yet, and section 16 the CREDITS rows needed, data notes and open questions for the architect.
> **Tier:** **C** with the `+E` content (the free Black Loyalist segment), and **Tier A** for the epilogue lines on Native nations (`campaign-outline.md` M24 sheet; `native-nations.md` 4.1). The Tier A content is the Gnadenhutten card, the Treaty of Paris line and the closing card on land. The checklist is section 9.1: every Native line, the source it rests on and the CREDITS row that carries it. No nation was contacted and none has reviewed this script (ADR 0011 D-14); nothing in the game says or implies that one did.
> **Approved by:** ADR 0011 (M24 on the approved list), ADR 0017 (D-35 the free composite, D-36 the woman with a bundle, D-37 the Gnadenhutten card quotes the Delaware Nation, D-38 the Fraunces Tavern card, and the architect rulings from the same report), ADR 0022 (Native source handling for every act: where sources differ the text says so and names each; a nation's language self-name stays off every card; no card says what Native men did at a battle unless the Nation's own page says it), ADR 0019 (format rulings), ADR 0020 decisions 7 to 13 (alertness, kills and losses, `camp`, pairs), ADR 0021 (neutral wording), ADR 0012 and ADR 0023. Choices here never change anything outside M24; M24 is the last mission.
> **Primary source:** `docs/research/battles/evacuation-day.md` (cited as **EV**, by section or by source number). Other cites: **PP** = `people.md` (Part 10); **TL** = `timeline.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **NN** = `native-nations.md`; **MG** = `maps-and-geography.md`; **OUT** = `campaign-outline.md`; **M22** = `m22-cowpens.md` (the format model). Pages and transcriptions I opened on 2026-12-08 are the **W** list in section 15.

**Tag legend (every caption row and fact claim).**

| Tag | Meaning |
|---|---|
| **V** | The line is carried by exact quoted words from a page or transcription I opened. The row or the History Notes name the source |
| **S** | Words a source attributes to a real person but gives without naming where they come from. None is used in this mission |
| **P** | Paraphrase of something a source says happened or was said, in modern English. A quoted fragment inside a P line is exact |
| **I** | Invented by me to carry documented events, spoken only by a composite or invented person, or narrated as the player's own situation. The History Notes say so |
| **G** | A guess about a fact (place, number, look, outfit, a command's wording). Not a quote. Check before art or level lock |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2). **Choice tags** (H, N, B, G): **H** = the best-scoring option (schema tone `heroic`), **N** = neutral, **B** = bad (tone `dark`, play goes on, except the what-if), **G** = a design frame with no source behind it. An option that is also what the record shows carries `historical: true`. A _what-if_ is tone `dark` plus `endMission` to a `whatif` outcome.

**Coordinates.** The map follows ADR 0003 item 7: origin at the crop centre, +x east, +z south, heading 0 = north, clockwise (so a man marching south down Broadway has heading 180). Every position is **G** (blockout) until the art director has opened a copy of the Ratzer plan, as ADR 0017 requires before any street grid is laid out. The script depends on relationships (Cape's Tavern at the north end, Bowling Green in the middle, Fort George and the Battery at the south, the North River shore on the west), not on exact positions. **The Broadway leg is folded** (section 1.1): EV's straight-line distances (310, 560 and 690 m from Fort George) are shortened so that the march takes about three minutes.

**Wording rules (ADR 0021, ADR 0022, NN 2.1 to 2.5, EV "Not to use as fact").**

- **The British leave in order.** In the narrator's voice they are "the British" or "British soldiers", never a joke or a mob. The Loyalists are people who lost their homes, not villains; the word "Tories" does not appear. The day is solemn as well as glad.
- **No real person speaks in this mission.** Washington, Knox, Clinton, Van Arsdale, Carleton and Birch are named and some are seen, but every word about them is the narrator's, with the name of the source on it. The fourteen speaking parts are composites. Washington's words appear only in two cards, as quoted from a source (Tallmadge's memoir at Fraunces Tavern; his own address at Annapolis).
- **The Black Loyalist segment (D-35).** The player is a free composite who holds a certificate. The enslaved past is one ledger caption, `d-entered` row 1, and is never played. No line gives Birch, Carleton or any real Black Loyalist a word. Period labels from the Book ("fellow", "wench") appear nowhere; the entry shows plain fields. The word "slaves" as a noun for the player's group does not appear: Boston King's own sentence is paraphrased and only his sentence on the certificate is quoted. No branch returns the player to bondage: a poor choice costs time, a missed ship or a lower grade.
- **Native content (Tier A).** The words in quotation marks on the three Tier A cards are each nation's own or the Park Service's, attributed in the caption; nobody on screen is Native; no Native person speaks; no language-form self-name is printed (the names on the cards are the English names the nations' own pages use: Lenape, Haudenosaunee Confederacy, the nations' official names); no card says what Native men did at any battle. Section 9.1.
- The words "warriors" and "Indians" appear in no caption except inside a nation's own official name ("Delaware Tribe of Indians"). Section 9.

---

## Summary

- **Premise.** 25 November 1783, a cold, bright day with a north-west wind. Knox's detachment of about 800 enters New York first, down Broadway to Cape's Tavern, and Washington and Governor George Clinton follow in a civic procession. You are **a private of the light infantry**, one of the company that the orders of 24 November send to Fort George as the main guard. At the Battery the British have left their flag on the staff with the halyards cut and the pole greased; the guard stands its post while it is dealt with. A segment then follows **a free Black Loyalist** (a composite and not a real person, a boatman who holds a certificate signed under Brig. Gen. Samuel Birch) through the queue and the clerk's table at the wharf, to be entered in the Book of Negroes. The mission ends with the epilogue: Nova Scotia, Gnadenhutten, Newburgh, the Treaty of Paris, Fraunces Tavern, Annapolis, and a last cutscene on Oneida, Tuscarora and Lenape land.
- **Roles.** The private (composite, male, G) is the main role. The segment `seg-loyalist` is a second composite (male, G): a free man who came into the British lines in 1776 and has worked the North River boats since. No real person is the player.
- **Shape.** One map (set #6, the lower Manhattan crop of about 0.55 km2, no second stage). Five beats: the halt at Cape's Tavern (Beat 1), the march down Broadway (Beat 2), the staff at Fort George (Beat 3), the segment at the wharf (Beat 4), then the close (Beat 5: seven narrator-only cutscenes, Nova Scotia, Gnadenhutten, Newburgh, Paris, Fraunces Tavern, Annapolis and the land card, the middle five behind date cards).
- **Three choice nodes** (three options each, plus a hesitate result): the column (N1, soldier), the quay (N2, segment) and the claim line (N3, segment). **Five outcomes:** one pass, three fails (crushed in the crowd, taken up by the rear guard, a missed ship) and one what-if (take the woman's place).
- **No combat.** Nobody fires and nobody is shot. The player's musket is carried, not fired, and has no rounds (G). The flagstaff incident (the nailed flag, the cut halyards, the greased pole, the ladder, the guns fired early) is scenery with every claim marked "reported" (ADR 0017 D-36); it is not a choice.
- **Native cards (Tier A).** `c-gnaden`, the Treaty line inside `c-paris`, and `c-land`, narrator only, over landscape shots with no figure held. Section 9.1 is the line-by-line checklist.
- **Length.** 13 min 36 s on a first play by the beat table (section 2), inside the sheet's 10 to 14 band. The mission clock (play only) is about 8 min 00 s. Section 12.1 lists the cuts.
- **Not in the mission:** any speech for Washington, Knox, Clinton, Van Arsdale, Carleton or Birch; Knox climbing the flagstaff; the silver "poured into her lap" (a family tradition); "The World Turned Upside Down" or any tune (none is attested at the evacuation); "The Sheep-Stealers" song (Riker prints it as composed "for that day" with no source); James Duane at the evacuation (no source places him there); a named ship for the composite; any real Black Loyalist as the player or at the dock (Boston King and Harry Washington sailed on 31 July; Thomas Peters's sailing date is not given); the Book's period labels in the player's UI; any claim that a Native nation was invited to Paris; "fought on both sides" on the Treaty card; the word "illegal" for the Oneida land transactions (the Nation's timeline uses it only of a court ruling); and a Native person on screen anywhere.

## Changes from the outline sheet (OUT, M24)

The sheet is the approved plan, revised at scripting time to ADR 0017 and R-15c's twelve mismatches. These differences are deliberate, and each is put to the architect in section 16.

1. **The player's unit is fixed.** The sheet says "a private in a Continental light infantry company, the main guard that marches to Fort George (the M24 script may keep you in view of the flagstaff)". The script keeps him at the staff throughout Beat 3, so the player is inside the scene Riker describes, with the post as an objective.
2. **N2 and N3 both sit in the segment.** The sheet's choice 2 ("At the wharf: help a woman with a heavy bundle / ignore / take her place in line") needs a queue to take a place in. The script puts the queue at the wharf in the segment, with the woman a composite free Black woman in the line, and keeps N3 (the claim line) after it. The soldier's one choice is N1. The woman's scene is dramatized, not sourced (D-36), and the History Notes say so.
3. **N1's options are given a game rule.** "Join the cheering crowd" and "break to look for kin" are both neutral on the sheet. The script makes each a deadline: step out of the file and you must be back in 45 s (the crowd) or 50 s (kin), or the fail fires (`fc-crush`, `fc-arrest`). The two fails are the sheet's "hurt in a crowd crush or arrested". The rear guard that takes up men who fall out is a game frame (G); no source records an arrest.
4. **"Do not fire early" is dropped from the grade as a measurable item.** The sheet grades "discipline in the column (keep step, present arms, do not fire early)". The player carries no round, so there is nothing to fire early (the premature guns at the staff are the artillery's, and the sources call them premature). The grade keeps "keep step" (`o-column`), "stand your post and present arms" (`o-post`) and the choices. Q4 asks whether to give the player one round for a salute instead.
5. **The segment's goal follows EV.** The certificate comes ashore from Birch before boarding, so the goal is "be entered in the Book", reached through the queue and the clerk's table, not "obtain a certificate at the dock". The Book also lists people as the property of Loyalists, so the script never puts the player inside such an entry.
6. **N3's second option is a witness; the neighbor is an optional task.** The sheet's "(N, or H when you vouch for a neighbor without papers)" becomes two things: `witness` (N, bring a man who knows your record, a walk of 78 m each way) and the optional objective `o-vouch` (speak for a neighbor who has no paper), which adds to the optional score. This keeps every choice weight fixed in data.
7. **The Treaty line is reworded again.** The sheet's card reads "No Native nation did, and it made no provision for the Haudenosaunee, who had fought on both sides". "Fought on both sides" is a statement about what men did in the war, and the Park Service's page does not give it; the card now says "No Native nation signed it" and quotes the Park Service: "neither the English nor the Americans had made provisions for their Six Nations allies." Q2 asks the architect to confirm.
8. **The closing card on land is the last card, after Annapolis.** The sheet puts Annapolis "the closing cutscene" and the land captions "closing captions". The script runs the cards in date order (Nova Scotia, Gnadenhutten, Newburgh, Paris, Fraunces Tavern, Annapolis) and ends on the land card, so the campaign's last words are the nations' own. Q1 gives the alternative.
9. **The Oneida line gives no year on the card.** The Park Service gives none; the card says "from 1785" for the negotiations and gives the Nation's own count (26 transactions between 1795 and 1846), so the year of the 32 acres is the Nation's, not mine. The sheet's "called illegal by the Oneida Nation of Wisconsin" is not in the timeline (its word "illegal" refers to a court's account of the transactions in the 2000s), so the card does not use it (limit 14).
10. **The Gnadenhutten card carries the Delaware Nation's words only.** NPS's "more than 90, a third of whom were children" is in the History Notes, as D-37 says. The card also does not use the Park Service's word "allegedly" for the earlier killings of settlers, because it would be a claim about what Lenape people did; limit 14 gives the NPS sentence whole.
11. **Lengths.** 13 min 36 s against the sheet's "10 to 14".
12. **R-15c's mismatches applied.** Knox's 800 enter first and Washington and Clinton follow (intro row 1); the player is a light infantry private (section 1); the segment's goal (item 5); Newburgh's dates and the spectacles story marked "reported"; the Treaty reword; the corrected land captions; Birch and Carleton get no lines; the Book's labels stay out of the UI; "World Turned Upside Down" is not played; Fraunces Tavern is a card (D-38); James Duane is not seated; the composite's ship is unnamed; the Ratzer plan is still to be opened by art.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `schemaVersion` | 3 |
| `id` | `a6-evacuation` |
| `act`, `order` | 6, 24 |
| `title` | Evacuation Day |
| Title card (built from `date`, `place`) | **NEW YORK, 25 NOVEMBER 1783** / _Afternoon._ Role line under it: _You are a private in the light infantry._ |
| `date` | `{ start: '1783-11-25', label: 'November 25, 1783, afternoon' }` |
| `place` | `{ name: 'Broadway and Fort George, New York', region: 'New York', lat: 40.7053, lon: -74.0118 }` (the centre of EV's box, north edge 40.7100, south 40.7005, west -74.0150, east -74.0085; **G** to about 100 m) |
| `role` | `{ title: "A private of the light infantry in Knox's column (composite)", sex: 'male', side: 'patriot', outfit: 'continental-light-infantry', loadout: ['continental-musket', 'bayonet'], rounds: 0 }`. **Male, fixed**: a company of soldiers. **No rounds**: the musket is carried, not fired (G; EV "Period details for level and art"), so nothing in the mission can be fired early (Changes, item 4). Dress: blue coat with red facings (UC: blue since 2 October 1779, "Blue coats with red facings for all but generals and staff" in 1782), and a felt or black leather cap for light infantry (UC 1779 regulations); a gap in the sources for this column's coats, boots and arms (EV), so the outfit id is a proposal |
| `targetMinutes` | `[10, 14]` |
| `map` (start stage) | `pack: 'set-06-new-york'`, `terrain: 'set-06-new-york-m2'` (ADR 0012 S-50: M14 takes `m1`, the Brooklyn ferry crop; the number), `sizeMeters: [550, 1000]` (0.55 km2), `spawn: { position: (20, 0, -160), headingDeg: 180 }`; zones, markers and paths in 1.1 and 1.2 |
| `stages` | None. One map |
| `segments` | One: `seg-loyalist`, role `{ title: 'A free Black Loyalist, a boatman (composite)', sex: 'male', side: 'loyalist', outfit: 'civilian-boatman', loadout: [], rounds: 0 }`, card `{ date: { start: '1783-11-26', end: '1783-11-30', label: 'Late November 1783' }, place: { name: 'The North River wharves, New York', region: 'New York' } }`, spawn `(-170, 0, 20)` heading 270. **Free, with a Birch certificate in hand** (D-35); a boatman because the sources name pioneers, boatmen and wagoners (EV, "A free Black Loyalist's 1783") and the quay is a boat place; **no ship named**, no date more exact than "late November" because the Nova Scotia Archives' late-November entries were not readable (EV Gaps). The segment date is G: the Book's registers closed on 30 November, ships were still loading until then (EV), and the card says only that |
| `environment` | `{ startHour: 14.0, weather: 'clear', season: 'autumn' }`, no `timeScale`. Time moves by `setEnvironment` (section 12.2) |
| `intro` | `{ cutscene: 'c-intro', seconds: 46 }` |
| Location set | #6 New York (S8), a new lower-Manhattan crop of about 0.55 km2 in the same set as M14's ferry crop, so no new set (OUT section 4; EV "Location set"). Fraunces Tavern is inside the crop, so the D-38 card costs nothing |
| Sensitivity tier | **C** (+E) with **A** for the epilogue lines on Native nations (OUT master table and sheet; NN 4.1). The Tier A content is the Gnadenhutten card, the Treaty line and the land card: sections 9 and 9.1 |

### Weather, moon, light and season (research basis: EV "Weather, moon and light")

- **Cold and clear.** Riker (1883, read raw): "At an early hour, on that cold, but radiant morning, the whole population seemed to be abroad ... regardless of a keen nor'wester." The Fraunces Tavern Museum: "On the cold and clear morning of November 25, 1783." No page gives a temperature, a cloud report or a diary entry for the day (EV Gaps). The game keeps `clear` all day; a north-west wind moves flags, hat plumes and the harbour, and breath shows.
- **Sun (G, EV).** Sunrise 6:59, apparent noon 11:47, sunset 4:36 p.m. in local mean time (a clock then kept local time). At 2 p.m. the sun stood about 21 degrees up in the south-west (azimuth 213) and at 3 p.m. about 14 degrees (azimuth 226), so a low autumn sun comes across the harbour from the south-west over the Battery and into the faces of men standing at the staff. The segment's hours are G (morning).
- **Moon (G).** The 25th has a 2 percent waxing crescent that sets at 5:09 p.m., so the evening is moonless. The mission ends before dusk, so this matters only to the art director if a dusk shot is added.
- **No tune.** "No music is attested for the entry" (EV; `music.md`): drums, cheering, a salute of guns and wind are field sound, and the score is silent in play. The three epilogue cutscenes carry no tune either, since "The World Turned Upside Down" is not attested at the evacuation (EV "Not to use as fact").
- **Season.** Late November: bare street trees, mud, frost-pale ground at the shaded edges (G).

---

## 1.1 Map geography for the level team (all G)

**Crop.** One window of about 0.55 km2 (550 m east to west by 1,000 m north to south) in lower Manhattan as it stood in 1783, Broadway the spine, rotated to nothing (north is up). The north 330 m hold Cape's Tavern, the Common's edge and the approach of the Bowery and Chatham Street (a backdrop; the British left that way about one o'clock, and Washington's procession comes down it); the middle holds the burned district on the west and Wall Street and the City Hall on the east; the south holds Bowling Green, the foot of Broad Street with Fraunces Tavern at Pearl, Fort George and the Battery, with the harbour and Governor's Island beyond. The North River shore forms the west edge. **The Broadway leg is folded.** EV's straight-line figures (G) are Fort George to Bowling Green 180 m, to Fraunces Tavern 310 m, to Trinity at Wall Street 560 m and to Cape's Tavern 690 m. The map uses **136 m, 165 m, 315 m and 409 m** (a fold of about 0.6), so the march from Cape's to the staff is 378 m and takes about three minutes at the E-05 walk of 2.0 m/s. The level team lays the real streets out from the Ratzer plan (1766 to 1767; EV "Rebuild base"), which shows the city before the fires, so the burned district is drawn as lots with chimneys, cellars, cleared ground and canvas huts. No page opened gives 1783 shorelines, heights or the street widths (EV Gaps).

| Place | Map (x, z) | Note |
|---|---|---|
| Cape's Tavern, Broadway (site of the later Boreel Building) | (35, -175) | The column halts "opposite and below" it (Riker). The Whigs met there on 18 November; Washington's reply to the citizens' address was given there |
| The halt and the spawn | (20, -160) | `z-halt`, circle r 18. Heading 180, facing south down Broadway |
| Wall Street at Broadway; Trinity Church ruin | (-10, -90); (-40, -85) | `z-wall`, circle r 25. Trinity burned in 1776 and "still lay in ruin" (Fraunces Tavern Museum). The City Hall and the British main guard stood on Wall Street opposite Broad Street (Riker): (90, -95) |
| The burned district | west of Broadway, x -275 to -45, z -110 to 90 | Backdrop and set dressing: lots, chimneys, cellar holes, canvas huts (Riker). `z-burned` (-10, -30) r 25 is the walking zone on Broadway |
| Bowling Green, with the empty plinth | (-10, 95) | `z-green`, circle r 25. The statue of George III was toppled on 9 July 1776 (NPS) |
| Fraunces Tavern, Pearl Street at Broad | (110, 135) | A backdrop building, one of the four dated cards (4 December); not a play zone. Hanover Square (190, 100), the site of Peter Goelet's hardware store (Riker), is a backdrop |
| Fort George, dismantled, and its flagstaff | fort (-25, 230); staff (-20, 210) | `z-post`, circle r 38 (the main guard's post); `z-post-wide`, circle r 75. "Dismantled", stores and heavy guns on board, other cannon dismounted under the walls (Riker) |
| The Battery and the water stairs | (-80, 260); stairs (-70, 245) | `z-steps`, circle r 10. The British boats rest on their oars off the Battery (-90, 290) |
| The Hudson shore and the wharves | x about -255, z -80 to 120 | Where the Book was written: transports at anchor in the North River (Riker; EV) |
| The segment's quay | queue (-215, 5); clerk's table (-235, -25); second table (-235, 40) | `z-queue` r 20, `z-clerk` r 14, `z-other` r 12 |
| A transport at the quay, unnamed | beyond the west edge, about (-272, -30) | A backdrop ship with a gangway at `z-gang` (-262, -27), r 10 |

**Distances (map metres).** Halt to the file 14 m. Halt to the kin zone 51 m (about 22 m beyond the lane's edge). The march along `p-broadway` 378 m (189 s at 2.0 m/s). Staff to the ladder 6 m. Staff to the Loyalist family 38 m, family to the steps 25 m, steps back to the staff 61 m. Segment spawn to the queue 47 m; to the neighbor 26 m, neighbor to the queue 22 m. Queue to the clerk 36 m (24 s in an assisted walk at 1.5 m/s). Clerk to the witness 78 m, and to the second table 65 m. Clerk to the gangway 27 m.

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-halt` (20, -160) r 18; `z-file` (10, -150) r 8; `z-lane` a polygon about 36 m wide along `p-broadway`, points (2, -164), (-13, -112), (-28, -92), (-28, 0), (-28, 95), (-38, 190), (-38, 216), (-2, 216), (8, 190), (8, 95), (8, 0), (8, -88), (23, -108), (38, -158); `z-wall` (-10, -90) r 25; `z-burned` (-10, -30) r 25; `z-green` (-10, 95) r 25; `z-crowd` a box at (50, -140), 30 by 40; `z-kin` (70, -150) r 10; `z-post` (-20, 210) r 38; `z-post-wide` (-20, 210) r 75; `z-steps` (-70, 245) r 10; `z-approach` (-15, 170) r 15; `z-seg-start` (-170, 20) r 14; `z-queue` (-215, 5) r 20; `z-neighbor` (-195, 14) r 10; `z-clerk` (-235, -25) r 14; `z-other` (-235, 40) r 12; `z-witness` (-165, -60) r 12; `z-gang` (-262, -27) r 10.

**Markers.** `m-file`, `m-crowd`, `m-kin`, `m-ladder`, `m-trunk`, `m-steps`, `m-queue`, `m-neighbor`, `m-witness`, `m-other`, `m-gang`, `m-clerk` (-235, -25), `m-boats` (-90, 290), `m-boats-away` (-170, 410).

**Paths.** `p-broadway` (the column's route, and the player's lane): (20, -160), (5, -110), (-10, -90), (-10, 0), (-10, 95), (-20, 190), (-20, 210). `p-procession` (Washington and Clinton riding up to the staff from behind the houses east of the fort): (62, 176), (20, 176), (-18, 175), about 80 m, a trot of about 5 m/s (G), 15 s. No other path is needed: the British column is not on the map, and the boats use `goto`.

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** New: `snd-crowd-cheer`, `snd-guns-thirteen`, `snd-hammer-nails` (the cleats), `snd-ledger-pen`, `snd-wind-harbour`. Reused (they exist): `snd-drum-muster`, `snd-oars-water`, `snd-hooves-road`. **No music anywhere in the mission.** Drums, cheering, a gun salute and wind are field sound.

---

## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play of the best path (N1 `step`, N2 `help`, N3 `record`, all three optional objectives done), with the intro. Fixed beats use the caption lengths in section 6 (`captionDurationMs`, speed 1, rule `max(1.5, 0.6 + 0.06 x characters)`). Choice time is 10 s each. On foot the budget uses the E-05 speeds, walk 2.0 m/s, with an assisted walk of 1.5 m/s (G); captions play while the player moves, so a beat counts the longer of the two. Category: **P** play (counts on the mission clock), **C** cutscene, **K** card, **Q** choice freeze.

| Beat | Content | Cat | s |
|---|---|---|---|
| 0 | Title card inside; `c-intro` | C | 46 |
| 1a | `d-halt` while the player walks 14 m to the file | P | 29 |
| N1 | The column | Q | 10 |
| 2 | The march: 378 m at 2.0 m/s; `d-n1-step` and `d-march-1` to `d-march-3` play inside it | P | 189 |
| 3a | Arrival at the post: `d-fort`, the ladder, the trunk; `t-procession` 90 s and the riders' 15 s | P | 105 |
| 3b | `d-wash`, then `t-present` (8 s) | P | 20 |
| 3c | `c-colors` (18 s, carrying `d-colors`) | C | 18 |
| 4a | Segment card (4 s); `d-seg-card` over the 47 m walk and the neighbor | K 4, P | 50 |
| 4b | `d-quay` | P | 17 |
| N2 | The quay | Q | 10 |
| 4c | N2 `help`: `d-n2-help` and the carry of 36 m at 1.5 m/s | P | 24 |
| 4d | `d-clerk` | P | 15 |
| N3 | The claim line | Q | 10 |
| 4e | N3 `record`: `d-n3-record` and `d-vouch` | P | 21 |
| 4f | `d-entered`, then 27 m to the gangway | P | 14 |
| 5a | `c-nova` | C | 30 |
| 5b | Card (4 s); `c-gnaden` (Tier A) | K 4, C | 38 |
| 5c | Card (4 s); `c-newburgh` | K 4, C | 29 |
| 5d | Card (4 s); `c-paris` (Tier A line) | K 4, C | 25 |
| 5e | Card (4 s); `c-fraunces` | K 4, C | 18 |
| 5f | Card (4 s); `c-annapolis` | K 4, C | 21 |
| 5g | `c-land` (Tier A) | C | 77 |
|  | **Total** |  | **816 s = 13 min 36 s** |

By category: play 480 s, cutscene 282 s (`c-intro` 46, `c-colors` 18, `c-nova` 30, `c-gnaden` 34, `c-newburgh` 25, `c-paris` 21, `c-fraunces` 14, `c-annapolis` 17, `c-land` 77; `c-place` is the what-if only), cards 24 s (the segment card and the five date cards, 4 s each), choices 30 s. Cards hold the clock (S-5, S-32).

**Mission clock (S-5).** `elapsedSeconds` counts play only, so a first competent run is about **8 min 00 s**. The 8-minute floor (ADR 0011 R-B, S-22) is measured on a first play with the intro and is met by the total wall time; the play clock alone sits at about the floor, so a faster player's clock can fall under it; the floor is read on wall time. With none of the three optional objectives the wall time is about 13 min 25 s (the procession timer `t-procession` holds the staff beat at 90 s and the vouching captions go). A run through a `witness` or an `other` at N3 adds 78 s or 65 s of walking and is capped by `t-ship`. A `kin` or `crowd` deviation adds up to 50 s or 45 s. No time metric is graded (section 7).

**Compression.** The real scene at the staff "consumed full an hour" (Riker); the game gives it about three minutes with a timer. The British left at about one o'clock; the column reached Cape's in the afternoon; the segment is placed on a different day (late November) and is a separate card. The epilogue compresses 21 months into seven short cutscenes.

### 2.2 Beats in one line each

1. **Intro.** The day, the wreck of the city, the orders.
2. **The halt (Beat 1).** Cape's Tavern, the sergeant, the file, **N1** (the column).
3. **The march (Beat 2).** Broadway, the laurel and the cockades, the burned district, Bowling Green.
4. **The staff (Beat 3).** Fort George dismantled, the flag, the ladder (optional), the Loyalist family (optional), Washington and Clinton arrive, present arms, the colors, the guns, the boats row out.
5. **The wharf (Beat 4, the segment).** The card, the Book, the queue and **N2** (the woman with the bundle), the neighbor (optional), the clerk's table and **N3** (the claim line), the entry.
6. **The close (Beat 5).** Nova Scotia, Gnadenhutten, Newburgh, Paris, Fraunces Tavern, Annapolis, and the land card.

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 46 s, `intro.seconds` = 46)

| Shot | s | Camera | Content | Captions (`d-intro`) |
|---|---|---|---|---|
| 0 | 5 | Black, then the title card | NEW YORK, 25 NOVEMBER 1783 / Afternoon. Role line: _You are a private in the light infantry._ | none (the first caption starts at 3 s, as the card fades) |
| 1 | 12 | A long shot down Broadway from the north: crowds on both sides, laurel in hats, drums in the distance | Crowds and a column far off; no face held | i1, i2 |
| 2 | 15 | Empty lots, chimneys, cellar holes and canvas huts in the burned district; a gutted church front | A landscape; no figure | i3 |
| 3 | 14 | Cape's Tavern and the halted column; light infantry fall in | Backs and shoulders only; cut to play at `z-halt` | i4 |

Control passes at `z-halt` in the early afternoon. Objective on screen: _Fall in with the light company._ The intro's four captions run 42.9 s, from 3 s to about 46 s, so the last one ends as control passes.

Why these lines: the Fraunces Tavern Museum's account of the day and its description of what Washington saw, Riker's weather, and the orders of 24 November as Riker prints them (the light infantry's company for the main guard). The seven years' occupation is the Museum's and History.com's.

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 5 and `optionalTotal` is 3.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
|---|---|---|---|---|
| `o-fall-in` (initially active) | Fall in with the light company | `z-file` | Player in `z-file` | none |
| `o-column` (active at N1's pick) | Keep your place in the column to Fort George | `p-broadway` | all of: player in `z-post`, not flag `left-column` | Flag `left-column`: set by N1 `kin`, and by `tr-lane-out` when the player has been outside `z-lane` for 8 s (`t-lane`) on the march without having picked `crowd` or `kin` |
| `o-post` (active at `tr-fort`) | Stand your post until the colors are up | `z-post` | all of: flag `colors-up`, not flag `left-post` | Flag `left-post`: set when the player leaves `z-post-wide` while the objective is active |
| `o-wharf` (active at `tr-seg`) | Reach the clerk's table | `z-clerk` | Player in `z-clerk` | none (the timer fail covers it) |
| `o-book` (active at `tr-seg`) | Be entered in the Book | `z-clerk` | Flag `entered` | none (the timer fail covers it) |

The sheet's primary ("keep your place in the column to the Battery and stand your post at Fort George") is `o-column` and `o-post`; the segment's ("reach the clerk with your certificate and be entered in the Book") is `o-wharf` and `o-book`; `o-fall-in` is the first beat, so five primaries.

**Optional**

| Id | HUD line | Location | Complete when | Notes |
|---|---|---|---|---|
| `o-ladder` | Hold the ladder at the staff | `m-ladder` | flag `ladder-held` | Active at `tr-fort`. Interact with `ladder-man`. Riker: a ladder, cleats nailed on, "willing hands"; the climber is reported, never the player (Changes, item 1) |
| `o-trunk` | Carry a Loyalist family's trunk to the steps | `m-trunk` | flag `trunk-done` | Active at `tr-fort`. Interact with `loy-woman`; walk to `z-steps` and back. The steps are inside `z-post-wide`, so the post holds. The family is a composite and a vignette (G): ships were still loading until 30 November, and EV says to keep the vignette at the dock or the Battery, not in the column's street |
| `o-vouch` | Speak for a neighbor with no paper | `m-neighbor` | flag `vouched` | Active at `tr-seg`. Interact with `neighbor` sets `vouching`; the speech at the clerk's table sets `vouched`. The Fraunces Tavern commission settled disputed claims by testimony and documents (EV); the neighbor's fate is not shown |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
|---|---|---|---|
| `fc-crush` | all of: timer `t-crowd` elapsed, not inZone `z-lane` | `o-fail-crush` | You were swept off your feet in the press of the crowd and lost your place. Riker records "not the slightest outbreak or disturbance" that day, so this is the game's own rule. |
| `fc-arrest` | all of: timer `t-kin` elapsed, not inZone `z-lane` | `o-fail-arrest` | The rear guard took you up for leaving the ranks. No source records an arrest that day; this is the game's own rule. |
| `fc-missed` | all of: timer `t-ship` elapsed, not flag `entered` | `o-fail-missed` | The boat pulled off before your name was written. The register stayed open until 30 November, so a later sailing was possible, but this game ends the segment here. Nobody in it is claimed as property. |
| what-if | N2 `place` | `o-wi-place` | Section 5 |

`t-crowd` starts when the player steps out of `z-lane` after N1 `crowd` (45 s) and `t-kin` when the player steps out after N1 `kin` (50 s); both are cancelled when the player is back in the lane. `t-ship` starts at `tr-seg` for 240 s and is cancelled at `tr-entered`. The honest worst path (the neighbor's detour, the carry, a `witness` walk and the captions) reaches the entry at about 166 s, so 240 s leaves about 74 s of margin (G, tune in playtest; timers are assumed to pause while a choice card is open, section 14 item 5). **Not a fail, on purpose:** leaving the post after the colors are up, skipping all three optional tasks, never speaking for the neighbor, ignoring the woman, choosing the other line, hesitating at any node. Each costs grade, never the mission.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
|---|---|---|
| `cp-start` | The intro | The halt at Cape's, before the file |
| `cp-march` | N1's result | The head of the march, before Wall Street |
| `cp-fort` | `tr-fort` | The post at the staff, before the procession timer |
| `cp-seg` | The segment's card | The Hudson shore, before the queue |
| `cp-clerk` | `tr-clerk` | The clerk's table, before N3 |

---

## 4. Choice nodes (three, and a what-if)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (H, N, B, G as in the legend), what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A _what-if_ ends the mission as a discovered branch and carries no grade. No choice changes anything outside M24. Card labels are 60 characters or fewer. `historical: true` marks what the record shows happening, not what scores best. **Every node is a design frame**; the Source line of each node says what the record supports. No source records one private, one boatman or one woman choosing: the options turn the documented behaviour of the day into choices for one person.

### N1. The column (`n-column`, Beat 1, soldier role, speaker `sgt-lt`)

**Trigger:** `d-halt` done and the player in `z-file` (the main guard is falling in; the sergeant gives the word to step off). **Source:** the orders of 24 November as Riker prints them ("The Light Infantry will furnish a company for Main Guard to-morrow. As soon as the troops are formed in the city, the Main Guard will be marched off to Fort George"); Riker on the street ("crowds of freemen who lined the streets, or fairer forms drawn to the windows and balconies by the beat of the American drums and the vociferous cheering"); and his verdict on the day ("not the slightest outbreak or disturbance occurred"). The crowd's cup and the player's brother are the game's (G), and so is the rear guard that takes up a man who falls out (Riker names Maj. John Burnet's rear guard as the column's last unit; no source gives it a policing role).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `step` "Step off and keep your place in the file" | **H**, heroic, `historical: true` | `d-n1-step` | `setFlag march-on true`; `setBehavior g-light column-march:p-broadway`; `setBehavior g-column column-march:p-broadway`; `setBehavior sgt-lt column-march:p-broadway`; `setBehavior mate-lt follow:player`; `setObjective o-column active`; `checkpoint cp-march`; `setFlag n1-done true` | +1 |
| 2 | `crowd` "Step into the cheering crowd for a moment" | **N**, neutral | `d-n1-crowd` | as `step`, plus `setFlag crowd-step true`; `showMarker m-crowd` | 0 |
| 3 | `kin` "Break away to look for your brother in the crowd" | **N**, neutral | `d-n1-kin` | as `step`, plus `setFlag kin-step true`; `setFlag left-column true`; `showMarker m-kin` | -0.25 |
| Hesitate | (timer) | Neutral-bad | `d-n1-hesitate` | As option 1 (the sergeant drives you into the file) | -0.25 |

`crowd` and `kin` are deadlines, not endings. `tr-crowd-out` starts `t-crowd` (45 s) when the player is outside `z-lane` after `crowd`; `tr-kin-out` starts `t-kin` (50 s) the same way after `kin`. Back in the lane before the timer ends and play goes on; the fails are `fc-crush` and `fc-arrest`. `crowd` keeps `o-column` (the player is back in the file) but scores 0 against `step`'s +1; `kin` fails `o-column` at the pick, because the player has left the ranks on purpose. A player who picks `crowd` and never leaves the lane has simply kept step, and scores 0 (G; the game cannot tell intent from position).

### N2. The quay (`n-quay`, Beat 4, segment role, speaker `woman-bundle`)

**Trigger:** `d-quay` done (the player is in `z-queue`; the queue stands along the quay to the clerk's table). **Source:** none for the scene. EV: "the Doron and Taulbert cases show queues and claims", "families went together", "a clerk entered each person in the ledger". **D-36: the scene is dramatized, not sourced, and the History Note says so.** The woman is a composite in the queue (her race and her paper are not stated; the Book holds women, children and families, EV).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `help` "Carry the bundle to the table with her" | **H**, heroic | `d-n2-help` | `setFlag helped true`; `pair assist` (actor `woman-bundle`, with `player`; fallback `setBehavior woman-bundle follow:player`); `setFlag n2-done true` | +1 |
| 2 | `ignore` "Keep your place and say nothing" | **N**, neutral | `d-n2-ignore` | `setFlag n2-done true` | 0 |
| 3 | `place` "Take her place in the line ahead" | **B**, dark. A **what-if**: not `historical` | `d-place` | `cutscene c-place`; `endMission o-wi-place` | -1 (unused: the mission ends) |
| Hesitate | (timer) | Neutral-bad | `d-n2-hesitate` | As option 2 | -0.25 |

`help` costs time: the carry is an assisted walk of 36 m at 1.5 m/s (24 s) against 18 s alone. The sheet's what-if, "take the woman's place", is option 3 and ends the mission with no grade, as M22's `stay` does.

### N3. The claim line (`n-claim`, Beat 4, segment role, speaker `clerk`)

**Trigger:** `d-clerk` done (the player is in `z-clerk`). **Source:** the certificate template ("By Order of Brigadier General Birch", NARA Prologue), the commission at Fraunces Tavern that settled disputed claims "by testimony and documents" (Gotham Center; Eno), the Doron case (a certificate dated 14 May 1782 that could not be validated, EV) and the Taulbert case: "a certificate was not a guarantee". **The clerk is a procedure, not a villain, and no American claimant appears on the quay** (EV: "a claimant appears as a procedure"). A poor choice costs time, a missed ship or a lower grade, **never bondage** (D-35, EV).

| # | Card | Tone | Caption on pick | Actions | gradeWeight |
|---|---|---|---|---|---|
| 1 | `record` "State your own record plainly" | **H**, heroic, `historical: true` | `d-n3-record` | `setFlag record-given true`; `setFlag n3-done true` | +1 |
| 2 | `witness` "Fetch a man who knows your record" | **N**, neutral, `historical: true` as a kind of act | `d-n3-witness` (plays on the return) | `setFlag witness-sent true`; `showMarker m-witness`; `setFlag n3-done true` | 0 |
| 3 | `other` "Try the shorter line at the next table" | **N**, neutral | `d-n3-other` (plays at the second table) | `setFlag other-sent true`; `showMarker m-other`; `setFlag n3-done true` | -0.25 |
| Hesitate | (timer) | Neutral-bad | `d-n3-hesitate` | As option 3 (the clerk calls "Next!" and you must go to the other table and back) | -0.25 |

`record` is marked historical because testimony and documents were the method (EV) and the player holds a document. `witness` is a walk of 78 m each way to a pioneer who served with the player (composite); `other` a walk of 65 m each way to a table that sends the player back (G). The optional neighbor (`o-vouch`) is not an option: at the table, if `vouching` is set, the clerk asks who speaks for him and `d-vouch` plays after the result lines. The sheet's "(N, or H when you vouch for a neighbor without papers)" is therefore `witness` at 0 and `o-vouch` in the optional score.

**Hooks, strongest first:** N3 (a certificate and a witness against the clerk's pen, with Doron in the notes), N2 (a bundle in the mud), N1 (the crowd's cup and the player's brother).

---

## 5. Outcomes and the end-of-mission summary

Five outcomes, so the branch tracker reads "1 of 5 outcomes discovered" on a first pass. One is a pass, three are fails and one is a what-if. A what-if is recorded as discovered but carries no grade. There is no capped pass: every choice already moves the grade (section 7).

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
|---|---|---|---|---|---|
| `o-pass-book` | pass | Entered in the Book | The mission reaches `c-land` with the column finished and the segment entered | You kept your place in the column to the Battery. In the segment you were entered in the Book of Negroes with your certificate: the Nova Scotia Museum says over 3,000 Black Loyalists were enrolled. | none |
| `o-fail-crush` | fail | Lost in the Crowd | `fc-crush` | You lost your place in the press of the crowd on Broadway. Riker records "not the slightest outbreak or disturbance" that day. | none |
| `o-fail-arrest` | fail | Taken Up | `fc-arrest` | The rear guard took you up for leaving the ranks to look for your brother. No source records an arrest that day. | none |
| `o-fail-missed` | fail | A Missed Ship | `fc-missed` | The boat pulled off before your name was written. The register stayed open until 30 November. | none |
| `o-wi-place` | what-if | Her Place | N2 `place` | You took the woman's place in the line. No source records a scene like this, and this game does not score it. | none |

Every outcome is reachable: `o-wi-place` by N2 `place`, `o-fail-crush` by N1 `crowd` plus staying out of the lane, `o-fail-arrest` by N1 `kin` plus staying out of the lane, `o-fail-missed` by dawdling past `t-ship`, `o-pass-book` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
|---|---|
| N1 `step` | You stepped off with the main guard and kept your place in the file. |
| N1 `crowd` | You stepped into the cheering crowd, and the sergeant sent you back to the file. |
| N1 `kin` | You left the ranks to look for your brother in the crowd. |
| N1 hesitate | You froze, and the sergeant drove you into the file. |
| N2 `help` | You carried the woman's bundle to the clerk's table with her. |
| N2 `ignore` | You kept your place in the line and said nothing. |
| N2 `place` | You took the woman's place in the line. |
| N2 hesitate | You froze, and she said she would manage. |
| N3 `record` | You told the clerk your own record and showed your paper. |
| N3 `witness` | You fetched a man who knew your record, and he spoke for you. |
| N3 `other` | You tried the other table, and it sent you back. |
| N3 hesitate | You froze, and the clerk sent you to stand aside. |

---

## 6. Caption dialogue

Dialogue is captions only (ADR 0023). Each line has a speaker, an optional `to` (who is being addressed, so the face turns and the lip-sync targets the right head), a tone, a delivery note where it matters, a source tag and a duration. Duration is the engine's rule, `max(1.5, 0.6 + 0.06 x characters)` seconds, so the table values are a floor, not a script for the cut.

**Path column.** M = main path (heard on the best path through the choices, including every cutscene). B = a branch line, heard only if the player picks that option, uses an optional objective or is in the what-if.

**Tags.** V = verbatim from a source (named in the line or the History Notes); P = paraphrase of a source (a quoted fragment inside it is exact); I = invented in period register by a composite, or narrated as the player's own situation, and named as invented in section 10; S and G = none in a caption line here. **No line puts invented words in the mouth of a real person**, and no real person speaks at all.

**Speakers.** `narrator`, `player` (the private in Beats 1 to 3, the free Black Loyalist in Beat 4), and eleven composites: `sgt-lt`, `mate-lt`, `crowd-w`, `ladder-man`, `loy-woman`, `loy-man` (soldier role); `woman-bundle`, `neighbor`, `clerk`, `clerk-2`, `witness-pio` (segment). Washington, Knox, Clinton, Van Arsdale, Carleton and Birch have no lines. No Native speaker has a line and no Native word is printed.

**Counts.** 85 caption lines; 529.1 s on the main path and 145.4 s more on branches. Tags: P 21, I 44, V 20, S 0, G 0.

**The cards.** Five date cards (`showCard`, 4 s, S-32) open the epilogue cutscenes: Gnadenhutten, Newburgh, Paris, Fraunces Tavern and Annapolis. Each card shows a date and a place and leaves the optional line under it empty (Gnadenhutten, Ohio, March 8, 1782; Newburgh, New York, March 15, 1783; Paris, France, September 3, 1783; Fraunces Tavern, New York, December 4, 1783; the State House, Annapolis, Maryland, December 23, 1783, noon), so the first caption row of each cutscene gives the account. The engine has no card-only screen and the map is lower Manhattan, so each cutscene runs over camera shots on this map (the harbour, the empty Battery and the front of Fraunces Tavern), with no figure held.

#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its 46 s.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | On 25 November 1783 the last British troops left New York, which they had held for seven years. Henry Knox led about 800 American soldiers in from the north, and George Washington and Governor George Clinton rode in behind. | neutral |  | P | 14.0 |
| 2 | M | narrator |  | James Riker wrote in 1883 that it was a "cold, but radiant morning," with "a keen nor'wester" blowing. | neutral |  | V | 6.7 |
| 3 | M | narrator |  | The city was a wreck after seven years and two great fires. The Fraunces Tavern Museum says Washington saw "a desolate city of empty lots, burned-out buildings, and churches despoiled of pews." | neutral |  | V | 12.2 |
| 4 | M | narrator |  | You are a private in a Continental light infantry company. The orders of 24 November send one company of the light infantry to Fort George as the main guard. | neutral |  | P | 10.0 |

#### 1a The halt at Cape's Tavern (play)

**`d-halt`**. Plays at `tr-start`, when control begins. Objective `o-fall-in`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Knox's column has halted on Broadway, opposite Cape's Tavern. Riker says crowds lined the streets and women leaned from the windows, drawn "by the beat of the American drums." | neutral |  | V | 11.1 |
| 2 | M | sgt-lt | player | Light company, fall in on me. We are the main guard. We march to Fort George, take it over and hold it until the colors are up. Pieces on your shoulders and eyes front. | determined |  | I | 10.7 |
| 3 | M | mate-lt | player | Seven years I have waited to walk down this street. Now I am afraid I will spend it looking at my feet. | warm |  | I | 6.8 |

#### N1 result: keep step (`step`)

**`d-n1-step`**. Plays after the choice, as the column steps off.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | sgt-lt | player | Good. Keep your dress and your interval. Half this city is looking at us. | determined |  | I | 5.0 |
| 2 | M | narrator |  | Riker writes that for all the joy of the day "not the slightest outbreak or disturbance occurred." | neutral |  | V | 6.5 |

#### N1 result: the crowd (`crowd`)

**`d-n1-crowd`**. Plays if the player steps out of the file. `t-crowd` starts (45 s).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | crowd-w | player | Come here, soldier, you have earned a cup! They say it is over, they say it is truly over! | happy |  | I | 6.0 |
| 2 | B | sgt-lt | player | Main guard! Back in the file, or you will march behind the rear guard! | angry | shout | I | 4.8 |

#### N1 result: look for kin (`kin`)

**`d-n1-kin`**. Plays if the player breaks away. `t-kin` starts (50 s).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | mate-lt | player | Your brother? In this crush? He could be anywhere on Broadway. Go and look, and be quick. | afraid |  | I | 5.9 |
| 2 | B | sgt-lt | player | You there, back in the file! The rear guard takes up any man who falls out! | angry | shout | I | 5.1 |

#### N1 branch: the kin zone (play)

**`d-kin-found`**. Plays at `tr-kin-found`, when the player reaches `z-kin`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | The crowd gives you a hundred faces and none of them is your brother's. The drums are already moving down Broadway. | neutral |  | I | 7.5 |

#### N1 hesitate

**`d-n1-hesitate`**. Plays if the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | sgt-lt | player | Step off, I said! Left foot first, and eyes front! | angry | shout | I | 3.6 |

#### 2a Wall Street (play)

**`d-march-1`**. Plays at `tr-wall`, when the player reaches `z-wall`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Riker says the citizens who rode out to meet Washington each wore a sprig of laurel in the hat and, on the left breast, a Union cockade of black and white ribbon. | neutral |  | P | 10.3 |
| 2 | M | mate-lt | player | Look at the lots. Chimneys and cellar holes all the way down to the river, and canvas strung between the walls where somebody had to sleep. | sad |  | I | 8.9 |

#### 2b The burned district (play)

**`d-march-2`**. Plays at `tr-burned`, when the player reaches `z-burned`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Great Fire of September 1776 destroyed hundreds of buildings. Sources count from 493 houses to 1,500, and they still argue whether it was set or an accident. | neutral |  | P | 10.3 |
| 2 | M | narrator |  | Riker writes that refugees "occupied huts made by stretching canvass from the ruined walls of the burnt districts." | neutral |  | V | 7.5 |

#### 2c Bowling Green (play)

**`d-march-3`**. Plays at `tr-green`, when the player reaches `z-green`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | At Bowling Green the pedestal is empty. The Park Service says the statue of George III was toppled on 9 July 1776. | neutral |  | P | 7.4 |
| 2 | M | mate-lt | player | There is the fort, and not a gun on the wall. They have left us nothing to take but the ground. | neutral |  | I | 6.3 |

#### 3a The staff at Fort George (play)

**`d-fort`**. Plays at `tr-fort`, when the player reaches the post. Objective `o-post`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Fort George is dismantled. Riker says the British took the stores and the heavy guns on board and left other cannon dismounted under the walls. | neutral |  | P | 9.2 |
| 2 | M | narrator |  | The British left their flag on the staff. A letter written the next day says, "they cut away the halyards from the flagstaff in the fort, and likewise greased the post; so that we were obliged to have a ladder to fix a new rope." | neutral |  | V | 14.3 |
| 3 | M | sgt-lt | player | Main guard, to the staff, and stand your ground. Nobody leaves until the colors are up. Whatever you see, you keep your post. | determined |  | I | 8.1 |
| 4 | M | narrator |  | The usual story, as Riker tells it, is that a sergeant named John Van Arsdale climbed the pole on cleats and took the flag down. Captain John Van Dyck wrote in 1831 that "there was no British flag on the staff to pull down." Both are reported long after. | neutral |  | P | 15.8 |
| 5 | M | narrator |  | Impatient men fired three or four guns with the colors on a pole before they were raised on the staff. Riker calls this "premature and humiliating." | neutral |  | V | 9.5 |
| 6 | M | narrator |  | Out on the water, boats full of British soldiers rest on their oars. In one account they "kept silence" and watched the Americans try to hoist the colors. | neutral |  | V | 9.8 |

#### 3a The ladder (optional, play)

**`d-ladder`**. Plays when the player interacts with `ladder-man`. Objective `o-ladder`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | ladder-man | player | You, soldier, take the foot of this ladder and hold her steady. The pole is slick as a wet eel, and I would like the lad to come down the same way he went up. | determined |  | I | 10.1 |
| 2 | B | player | ladder-man | I have her. Go on. | determined |  | I | 1.7 |

#### 3a A Loyalist family (optional, play)

**`d-trunk`**. Plays when the player interacts with `loy-woman`. Objective `o-trunk`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | loy-woman | player | Please, soldier. Only the trunk, down to the steps. The boat will not wait, and I cannot lift it and the child. | afraid |  | I | 7.3 |
| 2 | B | loy-man | player | We sold what we could. The rest is in that trunk. | sad |  | I | 3.5 |
| 3 | B | player | loy-woman | Mind the stones. I have it. | warm |  | I | 2.2 |
| 4 | B | narrator |  | The Dictionary of Canadian Biography says about 30,000 troops and up to 27,000 refugees left New York between May 1782 and November 1783. The Gotham Center calls the refugees Black and white British subjects. | neutral |  | P | 13.1 |

#### 3b Washington at the fort (play)

**`d-wash`**. Plays at `tr-wash`, when the procession reaches the Battery.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Washington and Governor Clinton ride up from Cape's Tavern with their suites. By the orders, the officers salute, the troops present arms and the drums beat a march. | neutral |  | P | 10.5 |
| 2 | M | sgt-lt | player | Present arms! | determined | shout | I | 1.5 |

#### 3c The colors (play)

**`d-colors`**. Plays as the dialogue of the short cutscene `c-colors` (18 s), which `tr-colors` starts.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The American flag goes up and the artillery fires thirteen guns. The British boats row out to their ships, which weigh anchor and go down the bay. | neutral |  | P | 9.4 |
| 2 | M | mate-lt | player | Thirteen. I counted every one, and I would count them again. | happy |  | I | 4.2 |
| 3 | M | sgt-lt | player | Stand easy. That is the post done, and well done. | warm |  | I | 3.5 |

#### 4a The Book of Negroes (segment, play)

**`d-seg-card`**. Plays at `tr-seg`, after the segment card. Objective `o-wharf`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Between April and November 1783 clerks wrote down Black men, women and children as they boarded British ships, in the Book of Negroes. The Nova Scotia Museum says over 3,000 Black Loyalists were enrolled. The Book lists people who were free and people still listed as the property of Loyalists. | neutral |  | P | 18.2 |
| 2 | M | narrator |  | You are free. You came into the British lines in 1776 and have worked the North River boats since. The paper in your coat ends, "By Order of Brigadier General Birch." | neutral |  | I | 10.6 |
| 3 | M | narrator |  | Boston King, who sailed in July, wrote that a report went round New York that those who had come into the lines would be given up to their owners. Then, he wrote, "each of us received a certificate from the commanding officer at New-York, which dispelled all our fears." | neutral |  | V | 16.8 |

#### 4a A neighbor with no paper (optional, segment, play)

**`d-neighbor`**. Plays when the player interacts with `neighbor`. Objective `o-vouch`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | neighbor | player | I never got a paper. I have my name and the men who know it. Would you speak for me, if the clerk asks? | afraid |  | I | 6.8 |
| 2 | B | player | neighbor | We worked the same landing in the summer of '78. I will say so. | determined |  | I | 4.4 |
| 3 | B | narrator |  | The Gotham Center writes that the commission at Fraunces Tavern settled disputed claims by testimony and documents. A certificate was not always enough. | neutral |  | P | 9.7 |

#### 4b The quay (segment, play)

**`d-quay`**. Plays at `tr-quay`, when the player reaches the queue. Then N2.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The line runs along the quay to the clerk's table, families together, with bundles and trunks. The register stays open until 30 November. | neutral |  | P | 8.8 |
| 2 | M | woman-bundle | player | Would you take the other end? It is only bedding and a kettle, but my arms are finished and I will not set it down in this mud. | exhausted |  | I | 8.2 |

#### N2 result: help (`help`)

**`d-n2-help`**. Plays after the choice.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | player | woman-bundle | Give it here. We go to the table together. | warm |  | I | 3.1 |
| 2 | M | woman-bundle | player | Thank you. I will remember this, whoever you are. | warm |  | I | 3.5 |

#### N2 result: ignore (`ignore`)

**`d-n2-ignore`**. Plays after the choice.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | The line shuffles forward. She sets the bundle down in the mud, lifts it again, and says nothing. | neutral |  | I | 6.4 |

#### N2 hesitate

**`d-n2-hesitate`**. Plays if the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | woman-bundle | player | Never mind. Never mind, I will manage. | sad |  | I | 2.9 |

#### What-if: her place (cutscene `c-place`)

**`d-place`**. Plays in `c-place` (20 s) after N2 `place`. What-if only.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | narrator |  | You step into her place. The line moves up, and she is left behind with her bundle. | neutral |  | I | 5.6 |
| 2 | B | narrator |  | No source records a scene like this, and this game does not score it. | neutral |  | I | 4.7 |

#### 4c The clerk (segment, play)

**`d-clerk`**. Plays at `tr-clerk`, when the player reaches the table. Then N3.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | clerk | player | Name. Age. When did you come in, and by whose proclamation? And what paper have you? | neutral |  | I | 5.6 |
| 2 | M | narrator |  | Ships were inspected one by one. In May Washington named Egbert Benson, William Stephens Smith and Daniel Parker his commissioners of embarkation. | neutral |  | P | 9.4 |

#### N3 result: your own record (`record`)

**`d-n3-record`**. Plays after the choice.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | player | clerk | I came into the lines in 1776, and I have worked the North River boats ever since. Here is my paper. | determined |  | I | 6.6 |
| 2 | M | clerk | player | Birch's name. That will do. Stand there. | neutral |  | I | 3.0 |

#### N3 result: a witness (`witness`)

**`d-n3-witness`**. Plays when the player returns to the table with `witness-pio`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | witness-pio | clerk | I knew him on the boats in the summer of '78. He is what he says he is. | determined |  | I | 4.9 |
| 2 | B | clerk | player | A paper and a witness both. That is more than most bring. Stand there. | neutral |  | I | 4.8 |

#### N3 result: the other line (`other`)

**`d-n3-other`**. Plays at `tr-other-there`, when the player reaches `z-other`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | clerk-2 | player | This table is for the other ship. You want the first table, and the line has moved up since you left it. | neutral |  | I | 6.8 |
| 2 | B | player | clerk-2 | Then I will go back. | exhausted |  | I | 1.8 |

#### N3 hesitate

**`d-n3-hesitate`**. Plays if the timer runs out.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | clerk | player | Next! If you cannot say it, stand aside and let the line go by. | angry | shout | I | 4.4 |

#### N3 branch: vouching for the neighbor (optional)

**`d-vouch`**. Plays at the table if flag `vouching` is set.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | B | clerk | neighbor | No paper? Who speaks for this man? | neutral |  | I | 2.6 |
| 2 | B | player | clerk | I do. We worked the same landing, and I have known him since the winter of '77. | determined |  | I | 5.3 |
| 3 | B | clerk | player | Then I write that down, and your name beside it. | neutral |  | I | 3.5 |

#### 4d Entered (segment, play)

**`d-entered`**. Plays at `tr-entered`, after the choice results. The one ledger caption.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The clerk writes: name, age. Left his owner in 1776. Certificate of General Birch. Bound for Nova Scotia. | neutral |  | I | 6.9 |
| 2 | M | clerk | player | The master will call your name when the boat is ready. Mind the gangway. | neutral |  | I | 4.9 |

#### 5a Nova Scotia (cutscene `c-nova`)

**`d-nova`**. Plays in `c-nova` over a ship leaving and a low island.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | You are entered in the Book, and you go aboard. The island is behind you. | neutral |  | I | 5.0 |
| 2 | M | narrator |  | The Nova Scotia Archives says Black Loyalists received "indifferent and inferior treatment compared to white Loyalists" when land and supplies were granted. | neutral |  | V | 10.0 |
| 3 | M | narrator |  | Birchtown, Nova Scotia, took its name from the general whose name was on many of the certificates. In 1792 some 1,200 Black Loyalists left Nova Scotia for Sierra Leone. | neutral |  | P | 10.7 |

#### 5b Gnadenhutten, 8 March 1782 (cutscene `c-gnaden`, Tier A)

**`d-gnaden`**. Plays in `c-gnaden` after its date card, narrator only, over the harbour. Checklist: section 9.1.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Delaware Nation's history page says: "On March 8th 1782, American militiamen slaughtered 96 Lenape elders, men, women, children, and infants at Gnadenhutten, Ohio." | neutral |  | V | 10.7 |
| 2 | M | narrator |  | The page calls them Christianized Moravian Lenape "known for their neutrality and pacifism, murdered in cold blood." This is the Delaware Nation's account. | neutral |  | V | 9.9 |
| 3 | M | narrator |  | The Delaware Nation (Oklahoma), the Delaware Tribe of Indians (Oklahoma) and the Delaware Nation at Moraviantown (Ontario) are among the descendants of the Lenape. | neutral |  | P | 10.4 |

#### 5c Newburgh (cutscene `c-newburgh`)

**`d-newburgh`**. Plays in `c-newburgh` after its date card.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | At Newburgh, New York, officers angry about unpaid wages were urged to confront Congress. On 15 March Washington asked them to trust it, and on 19 March Congress voted full pay for five years. | neutral |  | P | 12.1 |
| 2 | M | narrator |  | Captain Samuel Shaw reported that Washington put on his spectacles and said he had "grown gray in their service, and now found himself growing blind." | neutral |  | V | 9.6 |

#### 5d The Treaty of Paris (cutscene `c-paris`, Tier A line)

**`d-paris`**. Plays in `c-paris` after its date card. The second row is in the Tier A checklist.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | Four men signed the Treaty of Paris: David Hartley for Britain, and John Adams, Benjamin Franklin and John Jay for the United States. | neutral |  | P | 8.6 |
| 2 | M | narrator |  | No Native nation signed it. The Park Service writes that "neither the English nor the Americans had made provisions for their Six Nations allies." | neutral |  | V | 9.4 |

#### 5e Fraunces Tavern (cutscene `c-fraunces`)

**`d-fraunces`**. Plays in `c-fraunces` after its date card (D-38).

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | At Fraunces Tavern Washington told his officers, in Tallmadge's memoir, "With a heart full of love and gratitude I now take leave of you." Knox was the first to embrace him. | neutral |  | V | 11.0 |

#### 5f Annapolis (cutscene `c-annapolis`, the closing cutscene)

**`d-annapolis`**. Plays in `c-annapolis` after its date card, narrator only.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | In the Maryland State House at Annapolis, Washington gave his commission back to Congress. | neutral |  | P | 6.0 |
| 2 | M | narrator |  | "I here offer my Commission, and take my leave of all the employments of public life." | neutral |  | V | 5.8 |
| 3 | M | narrator |  | Then he went home. | neutral |  | P | 1.7 |

#### 5g What came after for two nations (cutscene `c-land`, Tier A)

**`d-land`**. Plays in `c-land`, narrator only, over the harbour. The last card of the mission. Checklist: section 9.1.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
|---|---|---|---|---|---|---|---|---|
| 1 | M | narrator |  | The Park Service writes that a provision of the 1784 Treaty of Fort Stanwix "secured the Oneida and Tuscarora their traditional lands," but "the new government never enforced this part of the treaty." New York's negotiations from 1785 left the Oneida "a small reservation of 32 acres near the modern City of Sherrill, NY." | neutral |  | V | 19.9 |
| 2 | M | narrator |  | The Oneida Nation of Wisconsin's timeline counts "26 transactions" between 1795 and 1846 by which New York acquired the remaining land, and says the Supreme Court ruled for the Oneida in a test case in 1985. | neutral |  | V | 13.0 |
| 3 | M | narrator |  | The Delaware Nation's history page says that between 1778 and 1830 the Lenape governing bodies that became the Delaware Nation and the Delaware Tribe of Indians were "party to over 15 treaties with the United States," each "eventually broken or forced into renegotiation." | neutral |  | V | 16.9 |
| 4 | M | narrator |  | The Delaware Tribe of Indians writes that after the Walking Purchase of 1737 the Lenape trek west "lasted 130 years" and ended in what is now Oklahoma. | neutral |  | V | 9.7 |
| 5 | M | narrator |  | The Oneida Indian Nation, the Oneida Nation of Wisconsin and the Haudenosaunee Confederacy, and the Delaware Nation, the Delaware Tribe of Indians and the Delaware Nation at Moraviantown, carry these histories today. | neutral |  | P | 13.6 |


---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one flag supplies. Written against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`). The sheet's inputs are "discipline in the column (keep step, present arms, do not fire early), kindness at the wharf, and handling the claim". Speed is not graded, and nobody can be hurt, so there is no casualty, stealth or accuracy mark.

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
|---|---|---|---|
| `objectives` | 35 | Primary objectives done, out of 5 | `primaryDone / primaryTotal`. `o-column` is failed by N1 `kin` and by drifting out of the lane for 8 s; `o-post` is failed by leaving the post wide zone before the colors are up. So a run can top out at 4 of 5 or 3 of 5. `o-fall-in`, `o-wharf` and `o-book` have no fail flag and are reached by every run that reaches the segment |
| `optional` | 20 | `o-ladder`, `o-trunk`, `o-vouch`, out of 3 | `optionalDone / optionalTotal`. `o-ladder` and `o-trunk` are the sheet's "kindness" in Beat 3 and `o-vouch` its "vouching for a neighbor" |
| `choices` | 45 | Mean of the three nodes' `gradeWeight`, hesitations included | `choiceWeights[]`. N1 is the sheet's discipline, N2 its kindness at the wharf, N3 the claim. The weight is high because the mission has no combat and the three choices are most of what the player decides |
| `casualties` | 0 | Not used | Nobody is hurt, and no member of any group is flagged `countsAsLoss` |
| `time` | 0 | Not used | Speed is not graded. `t-ship` is a fail, not a mark |
| `accuracy` | 0 | Not used | The player has no rounds |
| `stealth` | 0 | Not used | Nobody is hunting the player |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.**

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 35 }, { metric: 'optional', weight: 20 },
    { metric: 'choices', weight: 45 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

### 7.2 Worked examples (formulas as in `grading.ts`, computed by script)

`objectives` = done / 5 times 35; `optional` = done / 3 times 20; `choices` value = (mean weight + 1) / 2 times 45.

| Run | Primary | Optional | Choice weights (N1, N2, N3) | objectives / optional / choices | Score | Grade |
|---|---|---|---|---|---|---|
| Clean: step, help, record, all three optional | 5 of 5 | 3 of 3 | +1, +1, +1 | 35.0 / 20.0 / 45.0 | 100.0 | **S** |
| Good: step, help, record, two optional | 5 of 5 | 2 of 3 | +1, +1, +1 | 35.0 / 13.3 / 45.0 | 93.3 | **S** |
| Good: step, help, record, one optional | 5 of 5 | 1 of 3 | +1, +1, +1 | 35.0 / 6.7 / 45.0 | 86.7 | **A** |
| Step, help, witness, two optional | 5 of 5 | 2 of 3 | +1, +1, 0 | 35.0 / 13.3 / 37.5 | 85.8 | **A** |
| Ordinary: crowd, ignore, witness, one optional | 5 of 5 | 1 of 3 | 0, 0, 0 | 35.0 / 6.7 / 22.5 | 64.2 | **B** |
| Crowd, ignore, the other line, no optional | 5 of 5 | 0 of 3 | 0, 0, -0.25 | 35.0 / 0.0 / 20.6 | 55.6 | **C** |
| Kin, ignore, the other line, no optional (`o-column` fails) | 4 of 5 | 0 of 3 | -0.25, 0, -0.25 | 28.0 / 0.0 / 18.8 | 46.8 | **C** |
| Froze at every node, no optional | 5 of 5 | 0 of 3 | -0.25, -0.25, -0.25 | 35.0 / 0.0 / 16.9 | 51.9 | **C** |
| Kin, froze twice, left the post (`o-column` and `o-post` fail) | 3 of 5 | 0 of 3 | -0.25, -0.25, -0.25 | 21.0 / 0.0 / 16.9 | 37.9 | **D** |

All five grades are reachable. A neutral run (`crowd`, `ignore`, `witness`, one optional objective) lands at B (64.2). S needs a run of best choices at all three nodes with at least two optional objectives (93.3); with one optional objective the same choices score 86.7, an A, and a `witness` instead of `record` costs 7.5 points on the choices mark (85.8 with two optional). A player who skips every optional task and takes the best choice each time scores 80.0, an A, so the optional work is a bonus and not a gate. The two fails that depend on a timer (`fc-crush`, `fc-arrest`) and `fc-missed` carry no grade, as for every fail.

### 7.3 Outcome caps (schema `gradeCap`)

None. No pass has a cap (section 5).

### 7.4 Counters, flags and engine-owned values

Mission flags: `march-on`, `n1-done`, `crowd-step`, `kin-step`, `left-column`, `at-post`, `left-post`, `ladder-held`, `trunk-taken`, `trunk-done`, `present`, `colors-up`, `seg-on`, `vouching`, `vouched`, `n2-done`, `helped`, `n3-done`, `record-given`, `witness-sent`, `other-sent`, `witness-back`, `entered`. `crowd-step`, `kin-step`, `helped`, `record-given`, `witness-sent` and `other-sent` are informational (the choice condition reads the answer; the flags let the summary lines branch). Timers: `t-lane` (8 s), `t-crowd` (45 s), `t-kin` (50 s), `t-procession` (90 s), `t-present` (8 s), `t-ship` (240 s). Stats and conditions are the only reads: `playerFired` and `shotsFired` are never read, and no engine-owned flag is. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `present`, `witness-back`, `n1-done`, `helped`, `record-given`, `n3-done`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

None. **Alertness is 0 for the whole mission** (ADR 0020 decision 7), nobody carries a loaded weapon that can be turned on the player, and no scene has a fall, a blow or a hit. The crowd press is a timer, not a damage model. The flagstaff guns are sound only, and no round is fired by anyone the player can see.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `follow`, `crowd`, `line-hold`, `column-march`, `ride`, `scripted`); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** matched to the art and engine registries in the data task (ADR 0012 S-25). `civilian-gentleman`, `civilian-artisan`, `civilian-woman-working`, `civilian-woman-middling`, `civilian-boy`, `redcoat-line-infantry`, `redcoat-gunner`, `redcoat-officer`, `sailor`, `horse-bay` and `horse-officer` exist in `src/missions/data/registries.ts`; **`continental-private`, `continental-officer`, `continental-artillery`, the outfits `continental-light-infantry` and `civilian-boatman`, `continental-musket`, and the five new sound ids do not** (section 14, item 1). **No Native actor, group or role is in this mission, so no `camp` is set** (ADR 0020 decision 10). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed: Knox, Clinton and Washington are seen at 25 m or more, and no real Black Loyalist is on the map.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
|---|---|---|---|---|---|---|---|
| `sgt-lt` | A sergeant of the light company | `continental-private`, `continental-light-infantry` | patriot | (14, -152), 180 | `idle` at the halt; `column-march:p-broadway` at N1's pick; `goto:z-post` at `tr-fort` | P | Composite, invented; **essential**. Speaks `d-halt`, `d-n1-step`, `d-n1-crowd`, `d-n1-kin`, `d-n1-hesitate`, `d-fort`, `d-wash`, `d-colors`. Speaker of N1. Unarmed in play (a carried musket, no rounds) |
| `mate-lt` | A young man of your file | `continental-private`, `continental-light-infantry` | patriot | (6, -150), 180 | `idle`; `follow:player` at N1's pick; `idle` at the post | P | Composite, invented; **essential**. Speaks `d-halt` 3, `d-n1-kin` 1, `d-march-1` 2, `d-march-3` 2, `d-colors` 2 |
| `knox` | Major General Henry Knox | `continental-officer`, mounted | patriot | (42.5, -167), 180; mount `horse-officer` | `idle` at Cape's Tavern | P (no close-up) | Real person; `historicalFigure: knox-henry` (the key is checked against PP Part 5 in the data task); **essential**; unarmed; **no speaking part**. He is named once, in `d-intro` 1 (the narrator's words, from the Fraunces Tavern Museum and Riker) |
| `washington` | General George Washington | `continental-officer` stand-in `civilian-gentleman`, mounted | patriot | (62, 176), 270; mount `horse-bay` | `idle` behind the houses east of the fort; `ride:p-procession` at `tr-wash` | P (no close-up) | Real person; `historicalFigure: washington-george`; **essential**; unarmed; **no speaking part**. Seen at 35 m or more from the staff. His words reach the game only inside two cards, as quoted from a source (Tallmadge at Fraunces Tavern; his own address at Annapolis) |
| `clinton` | Governor George Clinton | `civilian-gentleman`, mounted | patriot | (66, 180), 270; mount `horse-bay` | same as `washington` | P (no close-up) | Real person; `historicalFigure: clinton-george`; **essential**; unarmed; **no speaking part**. Named in `d-intro` 1 and `d-wash` 1 |
| `suite-1`, `suite-2` | Officers of the suite | `continental-officer`, mounted | patriot | (70, 178) and (74, 182), 270; mount `horse-bay` | same as `washington` | P | Composite, invented; **essential**; no lines. A group cannot be mounted (M22 item 2), so each rider is an actor |
| `crowd-w` | A woman in the crowd | `civilian-woman-middling` | patriot | (52, -138), 270 | `idle` in `z-crowd` | P | Composite, invented. Speaks `d-n1-crowd` 1 |
| `ladder-man` | A man at the staff | `redcoat-gunner` stand-in (`continental-artillery`, new) | patriot | (-16, 205), 180 | `idle` at the staff; the ladder is a prop | P | Composite, invented. Speaks `d-ladder` 1. Riker reports a ladder and "willing hands"; this man is not the climber, and no climber is placed |
| `loy-woman`, `loy-man`, `loy-child` | A Loyalist family | `civilian-woman-middling`, `civilian-artisan`, `civilian-boy` (a girl's look is G) | loyalist | (-55, 225), (-58, 228), (-53, 228); heading 225 | `idle`; `follow:player` at `tr-trunk`; `idle` at the steps | P | Composite, invented, a vignette (G). `loy-woman` speaks `d-trunk` 1 and 3, `loy-man` `d-trunk` 2; the child has no lines |
| `woman-bundle` | A woman in the queue | `civilian-woman-working` (pool hint: a Black woman in her thirties, G) | loyalist | (-212, 2), 270 | `idle` in the queue; `pair assist` with the player after N2 `help` (fallback `follow:player`); `unpair` at `tr-clerk` | P | Composite, invented (D-36: the scene is dramatized). Speaks `d-quay` 2, `d-n2-help` 2, `d-n2-hesitate`. Speaker of N2. Her paper is not stated |
| `neighbor` | A neighbor with no paper | `civilian-artisan` (pool hint: a Black man in his forties, G) | loyalist | (-195, 14), 270 | `idle`; `follow:player` at the interact | P | Composite, invented. Speaks `d-neighbor` 1 and `d-vouch` 1 |
| `clerk` | A clerk at the table | `civilian-gentleman` | british | (-238, -27), 90 | `idle` at `z-clerk` | P | Composite, invented; **a procedure, not a villain** (EV; Section 4). Speaks `d-clerk`, `d-n3-record`, `d-n3-witness`, `d-n3-hesitate`, `d-vouch`, `d-entered`. Speaker of N3 |
| `clerk-2` | A clerk at the other table | `civilian-gentleman` | british | (-238, 38), 90 | `idle` at `z-other` | P | Composite, invented. Speaks `d-n3-other` 1 |
| `witness-pio` | A man of the Black Pioneers (composite) | `civilian-artisan` (a pioneer's dress is G) | loyalist | (-165, -60), 270 | `idle` at `z-witness`; `follow:player` after N3 `witness` | P | Composite, invented; **not a real Black Pioneer**. Speaks `d-n3-witness` 1 |

Nobody here is a real Black Loyalist or a named American claimant. Birch, Carleton, Van Arsdale, Boston King, Harry Washington and Thomas Peters appear only in captions, as the narrator's words with a source named.

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
|---|---|---|---|---|---|---|---|---|
| `g-light` | The light company, the main guard (12 shown) | `continental-private`, `continental-light-infantry` | `continental-musket` (no rounds), `bayonet` | 12 | column | (10, -150), 180 | `idle`; `column-march:p-broadway` at N1; `line-hold` around the staff at `tr-fort`; `npc: { troop: 'continental' }` | yes |
| `g-column` | Knox's column behind (24 shown of about 800) | `continental-private` (stand-in `militia-man` until ART-07) | `continental-musket`, `bayonet` | 24 | column | (30, -195), 180 | `idle` at the halt; `column-march:p-broadway` at N1; despawned at `tr-fort` | yes |
| `g-crowd-n` | Spectators at Cape's Tavern and the Wall Street end (14) | `civilian-artisan`, `civilian-woman-working`, `civilian-woman-middling`, `civilian-boy`, `civilian-gentleman` | none | 14 | crowd | around (50, -140) and (-45, -90), 270 and 90 | `crowd`; cheering sound; sprigs of laurel in some hats (Riker says this of the citizens who rode out; the street crowd's dress is G) | yes |
| `g-crowd-s` | Spectators in the burned district and at Bowling Green (12) | same pool | none | 12 | crowd | along `z-lane`'s edge, (-45, -30) and (25, 95) | `crowd`; some in canvas huts' doorways; fewer cheers, quieter than the north | yes |
| `g-crowd-fort` | Spectators at the Battery (14) | same pool | none | 14 | crowd | (-60, 160) to (20, 190), outside `z-post-wide` | `crowd` | no (`tr-fort`) |
| `g-gunners` | The American gunners at the Battery (4 shown) | `redcoat-gunner` stand-in (`continental-artillery`, new) | `six-pounder` (two guns), cartridge pouches | 4 | line | (-45, 240), 180 | `idle`; `line-hold` at `tr-colors`; fires from `tr-colors` (sound only); `npc: { troop: 'regular' }`, alertness 0 | no (`tr-fort`) |
| `g-boat-crew-1`, `g-boat-crew-2` | British soldiers resting on their oars (4 each) | `redcoat-line-infantry` | none | 4 each | line | (-90, 290) and (-100, 300), 180 | `idle` seated; `goto:m-boats-away` at `tr-colors` with the boat | no (`tr-fort`) |
| `g-queue` | The queue at the quay (16 shown) | `civilian-artisan`, `civilian-woman-working`, `civilian-boy`; **pool hint (S-58): Black men, women and children of mixed ages, families together** | bundles, trunks | 16 | crowd | along (-215, 5) to (-225, -15) | `idle`; three members `goto:z-clerk` as the line moves | no (`tr-seg`) |
| `g-quay-crowd` | Porters, carters, sailors on the wharf (8) | `civilian-artisan`, `sailor` | none | 8 | crowd | (-245, 60) to (-255, -70) | `crowd`; `snd-oars-water` | no (`tr-seg`) |
| `g-quay-guard` | British soldiers at the gangway (4) | `redcoat-line-infantry` | none (muskets grounded) | 4 | line | (-258, -22), 90 | `line-hold`; alertness 0 | no (`tr-seg`) |

- **Look.** Blue coat with red facings and a felt cap (UC 1779 and 1782 regulations; the column's real dress is a gap, EV), the main guard in fresh order for the day; the burned district as lots, chimneys and canvas huts (Riker); the quay with ships' boats, ledgers, trunks and bundles; a north-west wind (hat plumes, flags, breath). No flag other than the American is placed except the British one on the staff at the start of Beat 3 (a prop, section 8.3).
- **Head count.** Peak is the quay: `g-queue` 16, `g-quay-crowd` 8, `g-quay-guard` 4 plus 6 named actors in view, about 34 live. The march has `g-light` 12, `g-column` 24, the crowd groups 40 and 4 named, about 80 along the whole street but fewer than 45 in view at once. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the nearest are `g-light`, `sgt-lt` and the nearest crowd members. E-11c must prove the Low check. **The scale is about 1 in 65 for the column and 1 in 5 for the street, so the History Notes say the game shows a few dozen men where there were hundreds** (the street crowd was "the whole population" in Riker's words).
- **Scripted casualties.** None. Nobody is hurt in this mission.

### 8.3 Props, horses and sounds

- **Props.** The flagstaff with a British flag nailed to it, the halyards cut and the pole greased (the "reported" scene: every claim in captions is marked reported), a ladder with cleats nailed on, the dismantled Fort George (stores gone, other cannon dismounted under the walls), the empty plinth at Bowling Green, Trinity's ruin, canvas huts and chimneys in the burned district, Fraunces Tavern as a backdrop, a transport and a gangway at the quay, a clerk's table with a ledger and ink, trunks and bundles, two British boats with oars out off the Battery, drums, an American flag on a pole, bare street trees, mud and frost-pale ground at the shaded edges. No grave, hospital or burial is shown.
- **Horses.** `knox`, `washington`, `clinton`, `suite-1` and `suite-2` (`horse-bay` and `horse-officer`). The player is on foot throughout.
- **Sounds.** Section 1.2 lists the ids. No spoken voice. Drums on the march, the crowd's cheering, wind off the harbour, hammering at the staff, thirteen guns, oars in water, a clerk's pen. No music anywhere (EV; `music.md`).

---

## 9. Depiction and respectful-handling notes

- **No violence.** Nobody fires or is hurt, so the BRIEF's Blood and Gore toggle has no effect here. The player's musket is carried, not fired. The only guns are the thirteen of the salute, as sound.
- **The British leave in order.** They are soldiers going home or to other ports, not a joke or a mob. The captions give the day's hurt as well as its joy: the burned city, the Loyalist family at the steps, the Book's people, and the two nations at the close. The word "Tories" appears nowhere.
- **The flagstaff story.** The usual story, a sergeant on a greased pole, is Riker's and was collected decades later; Van Dyck's 1831 denial is in the caption beside it (`d-fort` 4). Both are marked as reported long after. No one in the game climbs the staff, and the player never does. The premature guns are given as Riker's "premature and humiliating" and are the artillery's, not the player's.
- **The Black Loyalist segment (D-35).** The player is a free man who holds a certificate. The enslaved past is one ledger caption, `d-entered` 1, which says he "left his owner in 1776"; it is never played and no scene shows an owner. No branch returns him to bondage: N3 and `t-ship` cost time, a missed ship or grade. The segment's captions use plain fields, and none carries the Book's period labels ("fellow", "wench") or the word "slaves" as a noun for the player's group. Boston King's own sentence, "each of us received a certificate from the commanding officer at New-York, which dispelled all our fears", is quoted, and his fear of being given up is the narrator's paraphrase of his report. The clerk is a procedure (a table, a ledger, a question), and **no American claimant appears on the quay** (EV). No real Black Loyalist is on the quay: Boston King and Harry Washington sailed on 31 July, and Thomas Peters's date is not given.
- **The woman with a bundle (D-36).** The scene is dramatized, not sourced, and says so in History Notes. She has no stated paper and no stated past. She is neither a lesson nor a prop: a player who ignores her sees her manage alone, and one who helps carries her bundle to the table.
- **The Loyalist family.** They are people who lost their homes. They are not shown as villains, and nothing in the captions blames them. The Dictionary of Canadian Biography's numbers (about 30,000 troops, up to 27,000 refugees) are given as the biography's.
- **Women.** `crowd-w`, `loy-woman`, `woman-bundle` and the queue's women are composites. No real woman speaks. The Murray Street landlady and the people named in the Book (Violet King, Sally Peters) are not used.
- **Solemnity.** Gnadenhutten, the Treaty line and the land card are narrator-only, run over a harbour and a quiet city, and carry no music or tune. The captions on them are the nations' own or the Park Service's, attributed.
- **Native content (Tier A).** Section 9.1. In play: none; no Native person is on the map, and no scene in play names a Native nation. The three cards are narrator-only cutscenes over landscape shots with no figure held. Each sentence is quoted from the page it is attributed to, or is a plain statement of fact named as the narrator's. **No Native person speaks, no Native-language word or self-name is printed, no card says what Native men did at any battle, and no line says or implies that a nation reviewed the card.** The words "warriors" and "Indians" appear only inside a nation's own official name ("Delaware Tribe of Indians", "Oneida Indian Nation").

### 9.1 The Tier A checklist (every Native line, with its source and its CREDITS row)

Checked against `native-nations.md` (Part 2 rules 1 to 10, 2.4, 2.5, Part 4) and ADR 0022. The raw pages below were fetched on 2026-12-08 and read as text (tags stripped), not as fetch summaries. **Row keys** are short forms for the rows in the "Native history sources" table of `CREDITS.md`:

| Key | Page and CREDITS row | Status |
|---|---|---|
| **D1** | Delaware Nation (Oklahoma), history page, https://www.delawarenation-nsn.gov/history/ (the Nation's own site). The row exists and already lists M24 for the Gnadenhutten card and the closing caption | EXISTS. Widen: the three nation names on `d-gnaden` 3 and the present-day line in `d-land` 5 |
| **D2** | Delaware Tribe of Indians, "The Walking Purchase" (culture sheet), https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf. The row exists and lists M24 for the 130-year caption | EXISTS. No change |
| **D3** | Delaware Tribe of Indians, About Us, https://delawaretribe.org/about-us/. The row exists for M1 and M6 | EXISTS. Widen to M24 (the Tribe named in `d-gnaden` 3 and `d-land` 5) |
| **D4** | Delaware Nation at Moraviantown, home page, https://delawarenation.on.ca/ (title "Eelünaapéewi Lahkéewiit – Delaware Nation"), the Nation's own site, opened 2026-12-08: "We are the Lenape (Lunaapeew) People of the Delaware Nation at Moraviantown. Our community is found on the southern shores of the Thames River, near the small town of Thamesville, approximately 3 hours west of Toronto." No row exists | **NEW** (required: `d-gnaden` 3 and `d-land` 5 name it) |
| **P1** | NPS, "Timeline: Moravian Lenape at Pilgerruh", https://home.nps.gov/articles/000/timeline-moravian-lenape-at-pilgerruh.htm (institutional). The row exists for M24's History Note | EXISTS. No change |
| **O1** | NPS, "The Oneida Nation in the American Revolution", https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm (institutional). The row exists and lists M24 | EXISTS. No change |
| **O2** | Oneida Nation of Wisconsin, Cultural Heritage Department, "Oneida Land Claims Time Line of New York State" (2015), on the Nation's site. The row exists and lists M24 | EXISTS. **Revise the "Used in" text**: it says "which the Nation calls illegal", and the timeline does not (limit 14). It should say "the Nation's count of 26 transactions between 1795 and 1846 and its entry for the 1985 Supreme Court decision" |
| **O3** | Oneida Nation of Wisconsin, home page, https://oneida-nsn.gov/ (title "Oneida Nation"; the page says "Our people began to relocate to Wisconsin"), the Nation's own site, opened 2026-12-08 | **NEW** (small; names the Nation in `d-land` 5. The alternative is to widen O2 and say the same Nation published both) |
| **S1** | NPS, "The Six Nations Confederacy during the American Revolution" (updated 10 October 2024), https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm. The row exists for M14 and M16 | **WIDEN** to M24: the Treaty line on `d-paris` 2 |
| **H1** | Haudenosaunee Confederacy, home page, https://www.haudenosauneeconfederacy.com/ (title "Home - Haudenosaunee Confederacy"), the Confederacy's own site, opened 2026-12-08 | **NEW** (names the Confederacy in `d-land` 5; no history is taken from it) |
| **I1** | Oneida Indian Nation, "Oneidas and the Birth of the U.S.", https://www.oneidaindiannation.org/oneidas-and-the-birth-of-the-u-s. The row exists for M16 to M18 | **WIDEN** to M24: the Nation named in `d-land` 5 (no history taken for that line) |

**Status.** **NEW** = the row does not exist and the architect adds it before data lock (CREDITS is not mine to edit). **WIDEN** = the row exists and the architect widens its "Used in" text. **Passes** = no row is needed.

| # | Where | Native claim (exact wording or fact) | Source | Row | Status |
|---|---|---|---|---|---|
| 1 | `d-gnaden` 1 | "On March 8th 1782, American militiamen slaughtered 96 Lenape elders, men, women, children, and infants at Gnadenhutten, Ohio." Attributed to "The Delaware Nation's history page says" | D1, raw text: "On March 8 th 1782, American militiamen slaughtered 96 Lenape elders, men, women, children, and infants at Gnadenhutten, Ohio" (the PDF-style spacing in "8 th" is not reproduced) | D1 | EXISTS. The whole sentence is the Nation's, in quotation marks, with its count of 96 |
| 2 | `d-gnaden` 2 | The page "calls them Christianized Moravian Lenape 'known for their neutrality and pacifism, murdered in cold blood.' This is the Delaware Nation's account." | D1, raw text: "these were Christianized Moravian Lenape known for their neutrality and pacifism, murdered in cold blood" | D1 | EXISTS. "Christianized Moravian Lenape" is the Nation's phrase in the narrator's words; the quoted fragment is exact |
| 3 | `d-gnaden` 3 | The Delaware Nation (Oklahoma), the Delaware Tribe of Indians (Oklahoma) and the Delaware Nation at Moraviantown (Ontario) "are among the descendants of the Lenape" | D1 and D3 (each Nation's own page uses "Lenape"), D4 ("We are the Lenape (Lunaapeew) People of the Delaware Nation at Moraviantown"). "Ontario" is mine: the page gives Thamesville and "3 hours west of Toronto" | D1, D3, D4 | WIDEN D1 and D3, **NEW D4**. "Ontario" is a geographic gloss, flagged to the architect (Q11). No Native-language form is printed ("Lunaapeew" and the page's heading are not used) |
| 4 | `d-paris` 2, the first sentence | "No Native nation signed it" | NARA, "Treaty of Paris (1783)", the signature list (Hartley, Adams, Franklin, Jay); a fact about the signers | n/a | Passes. It claims nothing about what any nation did; the History Note names the archive (limit 15). The outline's "invited" and "fought on both sides" are not used |
| 5 | `d-paris` 2, the quotation | "neither the English nor the Americans had made provisions for their Six Nations allies." (the NPS page's sentence: "In this treaty however, neither the English nor the Americans had made provisions for their Six Nations allies.") | S1, raw text | S1 | WIDEN. A fragment in quotation marks, the period inside as the sentence ended there. "Six Nations" is the Park Service's English term; no self-name is printed |
| 6 | `d-land` 1, first and second sentence | A provision of the 1784 Treaty of Fort Stanwix "secured the Oneida and Tuscarora their traditional lands," but "the new government never enforced this part of the treaty." New York's negotiations from 1785 left the Oneida "a small reservation of 32 acres near the modern City of Sherrill, NY." | O1, raw text: "A provision of the 1784 Treaty of Fort Stanwix secured the Oneida and Tuscarora their traditional lands as Americas allies; but the new government never enforced this part of the treaty. Starting in 1785, the State of New York entered into various treaty negotiations ... This process eventually reduced the Oneidas' land holdings down to a small reservation of 32 acres near the modern City of Sherrill, NY." | O1 | EXISTS. The comma inside the first closing quotation mark is the caption's punctuation; the words "as Americas allies" are left out |
| 7 | `d-land` 2 | The Oneida Nation of Wisconsin's timeline counts "26 transactions" between 1795 and 1846 by which New York acquired the remaining land, and says the Supreme Court ruled for the Oneida in a test case in 1985 | O2, raw text: "1795-1846: Through 26 transactions the State of New York acquired the remaining land except for 32 acres"; "1985- Landmark decision: Supreme Court rules in favor of the Oneida in the test case" | O2 | EXISTS. Revise the row's "Used in" text (above). The word "illegal" is not used |
| 8 | `d-land` 3 | Between 1778 and 1830 the Lenape governing bodies that became the Delaware Nation and the Delaware Tribe of Indians were "party to over 15 treaties with the United States," each "eventually broken or forced into renegotiation." | D1, raw text: "Between 1778 and 1830 the Lenape governing bodies that would become known as Delaware Tribe of Indians and Delaware Nation were party to over 15 treaties with the United States ... Each treaty agreement was eventually broken or forced into renegotiation" | D1 | EXISTS |
| 9 | `d-land` 4 | The Delaware Tribe of Indians "writes that after the Walking Purchase of 1737 the Lenape trek west 'lasted 130 years' and ended in what is now Oklahoma." | D2, raw text: "Their trek, which lasted 130 years, finally brought them to what was known as Indian Territory, now Oklahoma." | D2 | EXISTS. The year 1737 is the narrator's (the sheet's sentence is about the walk without a year); the fragment is exact |
| 10 | `d-land` 5 | The Oneida Indian Nation, the Oneida Nation of Wisconsin and the Haudenosaunee Confederacy, and the Delaware Nation, the Delaware Tribe of Indians and the Delaware Nation at Moraviantown, "carry these histories today." | I1, O3 (or O2), H1; D1, D3, D4 (each page opened and each Nation named as the page names itself) | I1, O3, H1, D1, D3, D4 | WIDEN I1, D1, D3; **NEW** O3, H1, D4. A present-tense line (NN 2.1 rule 4); no history is taken from H1, I1 or O3 for it |
| 11 | All three cards | No Native person speaks, appears, or is shown; no Native-language word or self-name is printed; no dress, ceremony or sacred object | NN 1.7, 2.1 rule 7, 2.4; ADR 0022 | n/a | Passes |
| 12 | All three cards | No line says what Native men did at any battle. Gnadenhutten says what militiamen did to Lenape civilians, in the Nation's words; the Treaty line says what the two powers did not provide; the land card says what happened to land and to treaties | ADR 0022 rule on battle deeds; the brief's hard rule | n/a | Passes |
| 13 | Cast | No Native actor, group or role, so no `camp` is set | ADR 0020 decision 10 | n/a | Passes |
| 14 | History Notes limits 12 to 17 | The Gnadenhutten counts and the NPS wording; the NPS Treaty page's assertion that the Confederacy "was forced to sign a separate treaty" is **not** used; "illegal" is not used; the Treaty "invited" claim is dropped | P1, S1, O2 | P1, S1, O2 | Passes with the row notes above |
| 15 | Everything | No line says or implies that a nation reviewed, approved or endorsed the cards | ADR 0011 D-14 | n/a | Passes |

**Where sources differ, each is named.** On Gnadenhutten: the Delaware Nation says 96 "elders, men, women, children, and infants"; the Park Service (P1) says "more than 90, a third of whom were children" and dates the attack 8 to 9 March; the research timeline gives 7, 8 and 9 March. On the Oneida's land: the Park Service says New York's negotiations "eventually reduced" the land to 32 acres near Sherrill and gives no year; the Nation's timeline gives 26 transactions between 1795 and 1846. On the Treaty: the Park Service says the treaty made no provision for the Six Nations; the outline's "no Native nation was invited" is in no page opened.

**What the checklist does not contain.** No Native person speaks. No Native-language word appears. No self-name is on a card. No dress detail for any Native person. No Native actor or sound. No Native death in a scene. The causes of Gnadenhutten, the Treaty of Fort Stanwix as the Haudenosaunee Confederacy tells it, and the Oneida land claims in court are the Nations' own histories to tell and are not scripted here beyond the quoted lines. No line says or implies that a nation reviewed the script or the cards.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (draft; word counts are by script, the data file gets the R-20 count)

**`whatHappened`** (90 words)

> On 25 November 1783 the last British troops left New York after seven years. Henry Knox led about 800 American soldiers in from the north, and George Washington and Governor George Clinton followed. By one account the British left their flag nailed to the staff at Fort George, the halyards cut and the pole greased. Over that year clerks entered about 3,000 Black men, women and children in the Book of Negroes. Washington took leave of his officers on 4 December and resigned his commission at Annapolis on 23 December.

**`dramatized`** (five short lines, 100 words; with `whatHappened` 190 words, inside the 200-word target)

1. The private, his sergeant, the crowd woman, the Loyalist family and every line they speak are invented, as are the boatman, the woman with a bundle, the neighbor and the clerks.
2. The woman with a bundle, the neighbor and the claim line are staged. No source records one boatman choosing among them.
3. Broadway is shortened by about 40 percent, the map shows dozens where there were thousands, and the segment is set in late November.
4. No real person speaks. Every quotation carries its source.
5. The flagstaff scene is reported scenery, not a choice, and the player's musket has no rounds.

**What the sources cannot settle** (`limits`, shown under its own heading)

1. Riker's _Evacuation Day, 1783_ (1883) is the fullest text for the day. It is a centennial compilation of statements he gathered in 1844 to 1848, a few documents and the orders of 24 November, which reach the game only through his notes (Founders Online returned a blank page for the originals). No diary of the day by Washington, Heath, Tallmadge or Clinton was found. The game gives Riker's words with his name on them.
2. The flagstaff. Riker credits a sergeant, John Van Arsdale, who climbed on cleats nailed to the pole, with witnesses of 1844 to 1848 and a letter of the next day that the British "cut away the halyards ... and likewise greased the post". Captain John Van Dyck wrote in 1831 that "there was no British flag on the staff to pull down", with no ladder. A search summary has Knox "had the privilege"; it is not used. The game says "by one account" and puts both names in the caption. The Fort George guns fired early, "premature and humiliating" in Riker's words, and the order of events (colors, thirteen guns, Governor Clinton received) was delayed by the staff.
3. The hour, the day and the route. The day was fixed for 22 November and moved to the 25th by rain (EBSCO). The British were to leave at noon and Knox waited until about one o'clock (Riker; the Gotham Center says one). Riker's route is the Bowery, Chatham Street, Pearl, Wall and Broadway; the Fraunces Tavern Museum says "Queen Street (now Pearl) and Broadway". The procession ended at Cape's Tavern and then the Battery (Riker), or "ended here" at Bowling Green (the Park Service). The game follows Riker and says Bowling Green is nearby.
4. Numbers. Knox's column was about 800 (the Fraunces Tavern Museum and the Maryland State Archives). The Dictionary of Canadian Biography says Carleton had "some 30,000 troops and up to 27,000 refugees" to move between May 1782 and November 1783; the Fraunces Tavern Museum says "more than 30,000" troops and "an estimated 27,000" refugees; the Gotham Center says "over 30,000" troops and "27,000 Black and white British subjects"; EBSCO gives Brook Watson's count of 29,244 gone between January and November and "just over 6,000" in November. The game prints the Biography's figures with its name.
5. The fires. The Great Fire of September 1776 is counted at 493 houses (David Grim, the figure the Gotham Center author finds most credible), 1,000 (a British chaplain) and 1,500 (a Loyalist letter); the same center's count from Ratzer's plan is about 600; whether it was set or an accident is still argued. The 1778 fire burned 54 houses (Gotham Center) or about 60 (the city archaeology page). The caption gives the range, "493 houses to 1,500", and the argument.
6. The Book of Negroes. The Nova Scotia Museum says over 3,000 Black Loyalists were enrolled; the Nova Scotia Archives' search lists 3,009 entries; 114 ships were inspected (the Museum). The first entry is 23 April (the National Archives) or 26 April (the Gotham Center), and the last 30 November. The Book lists people who were free and people listed as the property of Loyalists, so it records people still enslaved. The Museum says the Americans were paid money for them and DocsTeach says no record of a payment has been found; the game states neither. The game says "over 3,000".
7. The Book's words. Entries use the period's labels ("fellow", "wench", "likely", "stout"); the game's entry uses the plain fields (name, age, left his owner in 1776, certificate of General Birch, destination) and none of the labels. The ledger caption `d-entered` 1 is the one place the enslaved past appears, as a field, and it is written for the game.
8. Boston King. King's _Memoirs_ (1798) are the one first-person account the game uses. The narrator paraphrases his report that "a report prevailed" in New York of delivery to owners, and quotes one sentence: "each of us received a certificate from the commanding officer at New-York, which dispelled all our fears". King sailed on L'Abondance on 31 July and reached Birchtown in August; he was not at the quay on 25 November, and neither were Harry Washington (31 July) or Thomas Peters (sailing date not given). They are named only in these notes, not placed.
9. Carleton, Birch and the certificate. Carleton held that anyone who came into the British lines before 30 November 1782 was free; Washington demanded return under Article 7 of the preliminary articles (Eno; the Gotham Center). Birch signed most of the certificates ("By Order of Brigadier General Birch", the National Archives' template); his dates are in no page opened. Birchtown is named for him (the Black Loyalist site). Neither man speaks in the game. The certificate came ashore before boarding (Eno; the Gotham Center); one museum page says names were recorded "aboard a vessel". The game shows the certificate first and the entry as you board.
10. The commission and the claim line. A joint commission met at Fraunces Tavern, eight times from 30 May to 7 August (the Gotham Center) or on Wednesdays from May to November (Eno). Disputed claims were settled by testimony and documents; in the Doron case a certificate dated 14 May 1782 could not be validated, and in the Taulbert case a woman was returned. The game's clerk, the witness and the neighbor are staged on that method, with no claimant on screen, and a poor choice costs time or a ship, never bondage. The Black Pioneers were "among the last regiments to leave Manhattan Island" (the Gotham Center, with no document cited).
11. Nova Scotia. The Nova Scotia Archives writes of "indifferent and inferior treatment compared to white Loyalists" in grants of land and supplies and says some 1,200 Black Loyalists left for Sierra Leone in 1792; a search summary gives 1,196 on 15 ships. A figure for Birchtown's population (nearly 1,500 or more than 2,500) is in search summaries only and is not printed.
12. Gnadenhutten. The Delaware Nation's history page gives 96 Lenape "elders, men, women, children, and infants" killed on 8 March 1782 and calls them "known for their neutrality and pacifism, murdered in cold blood"; the card quotes the Nation and credits it. The Park Service says the militiamen attacked "March 8-9, 1782 ... in retaliation for the killing of White Pennsylvanians, allegedly by Lenape", that "these pacifists had nothing to do with those killings", and that the massacre "results in the murder of more than 90, a third of whom were children". The research timeline records 7, 8 and 9 March. A breakdown of 28, 29 and 39 is in one search summary only and is not used. The card does not use the Park Service's "allegedly" for the earlier killings, because it would be a claim about what Lenape people did.
13. Newburgh. The meeting was 15 March 1783 (the American Battlefield Trust) and Congress voted on 19 March for five years of full pay, called commutation (the Trust). Captain Samuel Shaw's April account gives Washington's spectacles in indirect speech ("grown gray in their service, and now found himself growing blind", which the card quotes as Shaw's words) and the Trust prints a direct form; where the moment fell in the speech differs between them. The game says "reported".
14. The Oneida land. The Park Service says New York's negotiations "eventually reduced" the land to 32 acres near Sherrill and gives no year for the 32 acres; the Oneida Nation of Wisconsin's timeline counts 26 transactions from 1795 to 1846 and records the Supreme Court's decision for the Oneida in the test case in 1985. The Nation's timeline uses the word "illegal" only of what a court said in the 2000s, so the card does not call the transactions illegal. A Park Service sentence says the 1784 treaty "secured the Oneida and Tuscarora their traditional lands as Americas allies"; the card quotes the first part only. The Oneida Indian Nation's own page on land after the war was not read for this card.
15. The Treaty of Paris. The signers were David Hartley, John Adams, Benjamin Franklin and John Jay (the National Archives), and no Native nation signed. The outline said "no Native nation was invited" and "fought on both sides". No page opened says the first, and the second is a claim about what men did in the war, so the card says "No Native nation signed it" and quotes the Park Service ("neither the English nor the Americans had made provisions for their Six Nations allies"). The Park Service adds that the Confederacy "was forced to sign a separate treaty with the United States in 1784"; the card does not use that sentence. The treaty was signed on 3 September 1783 and ratified by Congress on 14 January 1784 (the research timeline).
16. Fraunces Tavern and Annapolis. Washington's farewell words are Tallmadge's, from his memoir, as the Fraunces Tavern Museum prints them, and the card says so; the farewell was on 4 December and Knox was the first to embrace him. The Annapolis words are Washington's own address of 23 December (the Maryland State Archives); the reports that his hands trembled are McHenry's and are not used.
17. What the game leaves out on purpose. No tune: "The World Turned Upside Down" is not attested at the evacuation, and the note in the sheet is dropped. "The Sheep-Stealers" song is printed by Riker as composed "for that day", with no source for its date or tune, and is not sung. James Duane is not seated: no page opened places him at the evacuation. The silver "poured into her lap" is a family tradition. Knox climbing the pole is in no page opened. No Black Loyalist is placed at the dock. A temperature for the day is in no source: "cold, but radiant" and "a keen nor'wester" are Riker's, and "cold and clear" is the Fraunces Tavern Museum's.
18. The map. Ratzer's plan of 1766 to 1767 (several libraries hold it) shows the city before the fires, and no copy was opened for this script, so every position is a guess; the 1783 shoreline, the Fort George site and the Cape's Tavern site come from Riker's modern addresses. The march is folded to about 40 percent of its real length (section 1.1). The sun and moon are computed (EV, G): a 2 percent crescent that set at 5:09 p.m.
19. The Native content. (a) The Gnadenhutten card quotes the Delaware Nation's own words and names the Nation, the Delaware Tribe of Indians and the Delaware Nation at Moraviantown as among the descendants of the Lenape, from each Nation's own page; "Lenape" is the English name those pages use and no Lenape-language word is printed. (b) The land card quotes the Park Service on the Oneida and Tuscarora, the Oneida Nation of Wisconsin's own timeline, the Delaware Nation's and the Delaware Tribe's own pages, and names the Oneida Indian Nation, the Oneida Nation of Wisconsin and the Haudenosaunee Confederacy and the three Lenape nations as carrying these histories today. (c) No card says what Native men did at a battle, no Native person speaks or is shown, and none of the nations was contacted or reviewed the cards; the Nations' own histories of these events are theirs to tell, and the game quotes only the sentences named here.

**`sources`** (SourceRef title and url; each opened 2026-12-08 unless noted):

- Fraunces Tavern Museum, "Evacuation, Occupation, and Farewell: The Last Chapter of the Revolutionary War in New York City": https://www.frauncestavernmuseum.org/evacuation-day-washingtons-farewell
- James Riker, _"Evacuation Day," 1783: Its Many Stirring Events, with Recollections of Capt. John Van Arsdale_ (New York, 1883), Project Gutenberg ebook 33419: https://www.gutenberg.org/ebooks/33419
- Maryland State Archives, "Address to Congress on Resigning His Commission": https://msa.maryland.gov/msa/stagser/s1259/131/html/gwresign.html
- National Park Service, "Bowling Green": https://www.nps.gov/places/bowling-green.htm
- Gotham Center for New York City History, "Black Loyalists in the Evacuation of New York City, 1783": https://www.gothamcenter.org/blog/black-loyalists-evaculation-zy4la
- Gotham Center for New York City History, "The Meaning of Evacuation Day Escapes Most New Yorkers Today": https://www.gothamcenter.org/blog/the-meaning-of-evacuation-day-escapes-most-new-yorkers-today
- Gotham Center for New York City History, "Notes on the Great Fires of 1776 and 1778" and "David Grim's Fairy Tale": https://www.gothamcenter.org/blog/notes-on-the-great-fires-of-1776-and-1778
- Dictionary of Canadian Biography, "Carleton, Guy": https://www.biographi.ca/en/bio/carleton_guy_5E.html
- Nova Scotia Museum, "Who Were the Black Loyalists?": https://museum.novascotia.ca/stories/who-were-black-loyalists
- Nova Scotia Archives, "Book of Negroes": https://archives.novascotia.ca/africanns/archives/?ID=26
- Nova Scotia Archives, "Settlement": http://archives.novascotia.ca/african-heritage/settlement/
- National Archives, Prologue, "Forgotten Soldier at American Revolution Museum at Yorktown": https://prologue.blogs.archives.gov/2019/07/15/forgotten-soldier-at-american-revolution-museum-yorktown
- Boston King, _Memoirs of the Life of Boston King, a Black Preacher_ (1798), "Experiences of a Black Loyalist", Teaching American History: https://teachingamericanhistory.org/document/experiences-of-a-black-loyalist/
- Black Loyalists: Our Story, Our People, "Birch": https://www.blackloyalist.com/cdc/people/influential/birch.htm
- DocsTeach, "Inspection Roll of Negroes, Book No. 1": https://www.docsteach.org/documents/document/inspection-roll-book-1 (read 2026-12-03)
- EBSCO Research Starter, "Evacuation of the British Troops from New York": https://www.ebsco.com/research-starters/history/evacuation-british-troops-new-york (read 2026-12-03)
- R. D. Eno, "The Strange Fate of the Black Loyalists," _American Heritage_ 34, no. 4 (1983): https://www.americanheritage.com/strange-fate-black-loyalists?issue=54726 (read 2026-12-03)
- American Battlefield Trust, "The Newburgh Conspiracy": https://www.battlefields.org/learn/articles/newburgh-conspiracy
- Captain Samuel Shaw, "An Officer's Account of Washington's Remarks" (April 1783), Teaching American History: https://teachingamericanhistory.org/document/an-officers-account-of-washingtons-remarks/
- National Archives, "Treaty of Paris (1783)": https://www.archives.gov/milestone-documents/treaty-of-paris
- National Park Service, "The Six Nations Confederacy during the American Revolution": https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm
- National Park Service, "The Oneida Nation in the American Revolution": https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm
- National Park Service, "Timeline: Moravian Lenape at Pilgerruh": https://home.nps.gov/articles/000/timeline-moravian-lenape-at-pilgerruh.htm
- Delaware Nation (Oklahoma), "History": https://www.delawarenation-nsn.gov/history/
- Delaware Tribe of Indians, "The Walking Purchase": https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf
- Delaware Tribe of Indians, "About Us": https://delawaretribe.org/about-us/
- Delaware Nation at Moraviantown, home page: https://delawarenation.on.ca/
- Oneida Nation of Wisconsin, Cultural Heritage Department, "Oneida Land Claims Time Line of New York State": https://oneida-nsn.gov/wp-content/uploads/2016/04/ONEIDA-LAND-CLAIMS-TIME-LINE-OF-NEW-YORK-STATE-9.13.pdf
- Oneida Nation of Wisconsin, home page: https://oneida-nsn.gov/
- Oneida Indian Nation, "Oneidas and the Birth of the U.S.": https://www.oneidaindiannation.org/oneidas-and-the-birth-of-the-u-s
- Haudenosaunee Confederacy, home page: https://www.haudenosauneeconfederacy.com/

### 10.2 Where sources differ, by name

| Item | Sources and what each says | The game |
|---|---|---|
| Who raised the flag | Riker: Sergeant John Van Arsdale, on cleats and a ladder, with witnesses of 1844 to 1848. Van Dyck (1831): "there was no British flag on the staff to pull down". A search summary: Knox "had the privilege" | "The usual story" and Van Dyck's denial both, in `d-fort` 4 |
| The flag left nailed and greased | A letter of 26 November, Riker's note and later witnesses: halyards cut, the post greased. One officer denies it | "The British left their flag on the staff", with the letter's own words |
| Time of the British move | Riker: noon fixed, Knox waited until about one. The Gotham Center: 1 p.m. | "The afternoon" in the title card; no hour in a caption |
| Where the procession ended | Riker: Cape's Tavern, then the Battery. The Park Service: "ended here" at Bowling Green | Battery for the flag; Bowling Green nearby |
| Troops and refugees | The DCB: 30,000 troops, up to 27,000 refugees. The Fraunces Tavern Museum: more than 30,000 and an estimated 27,000. The Gotham Center: over 30,000 and 27,000. EBSCO: 29,244 (Watson) and just over 6,000 in November | The DCB's figures with its name |
| The Great Fire of 1776 | Grim: 493 houses. A chaplain: 1,000. A Loyalist letter: 1,500. The Gotham Center, from Ratzer: about 600 | "493 houses to 1,500" and the argument |
| Size of the Book | Nova Scotia Museum: over 3,000. The Nova Scotia Archives' search: 3,009. Eno: "over three thousand" | "Over 3,000" |
| First entry | The National Archives: 23 April. The Gotham Center: 26 April | "Between April and November" |
| Where the certificate was issued | Eno and the Gotham Center: ashore by Birch. One museum page: aboard a vessel | The certificate in hand, the entry as you board |
| Compensation | The Nova Scotia Museum: the Americans were paid money. DocsTeach: no record of payment found | Neither stated |
| Gnadenhutten | The Delaware Nation: 96. The Park Service: more than 90, a third of them children, 8 to 9 March. The research timeline: 7, 8 and 9 March | `d-gnaden` 1 quotes the Nation, with its count; the Park Service's figure is here |
| Newburgh's spectacles | Shaw (April 1783): indirect speech. The Trust: a direct form, differently placed | "Reported", with Shaw's words |
| The Oneida land | The Park Service: a small reservation of 32 acres near Sherrill, no year. The Nation's timeline: 26 transactions, 1795 to 1846, and the 1985 decision | Both, each named; "illegal" not used |
| The Treaty and the Native nations | The outline: "no Native nation was invited", "fought on both sides". The Park Service: "neither the English nor the Americans had made provisions for their Six Nations allies". The National Archives: the four signers | "No Native nation signed it", with the Park Service quoted |
| The Lenape's 130 years | The Delaware Tribe: the trek "lasted 130 years". The Delaware Nation: over 15 treaties from 1778 to 1830, each broken or forced into renegotiation | Each named in `d-land` 3 and 4 |

---

## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Set #6 is shared with M14 (the Brooklyn ferry crop; OUT section 4). All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a6-evacuation`

| Asset | Low MB | High MB | Note |
|---|---|---|---|
| Continental light infantry dress (blue coat with red facings, felt cap, cartouche box, shouldered musket) | 0.40 | 1.20 | Shares the Continental body family with M15 and M23 |
| Civilian street dress with laurel sprigs and black and white cockades, canvas-hut and burned-district props | 0.25 | 0.70 | Shares the civilian pool with M10 to M14 |
| Boatman and wharf looks (free Black boatman, pioneer, clerk, queue families, trunks and bundles) | 0.15 | 0.45 | Pool hint for the queue (S-58) |
| Props: Fort George (dismantled), the flagstaff with halyards and ladder, the Bowling Green plinth, Trinity's ruin, Fraunces Tavern front, clerk's table with ledger, a transport with a gangway, two British boats | 0.55 | 1.50 | The shell of the fort and the tavern share the New York set |
| American flag, the British flag on the staff, drums | 0.05 | 0.15 | |
| Mounted riders (5) on `horse-bay` and `horse-officer` | 0.08 | 0.25 | The horse mesh is common |
| Sounds (5 new ids, section 1.2; Low 64 kbps) | 0.15 | 0.15 | Opus mono; the same files on both tiers |
| **Total (estimate)** | **1.63** | **4.40** | Inside the ADR 0010 averages |

### 11.2 Set #6 pack share (the lower Manhattan crop `m2`; not counted above)

One crop of 0.55 km2: the shell of the lower city (Broadway, Wall Street, Bowling Green, the Battery, Pearl and Broad Streets, the North River shore with wharves), a burned-district variant with cleared lots and chimneys, and winter street trees. It is the same set as M14's ferry crop and shares its building kit, so the cost is the burned variant and the wharves. The set pack runs at its average of about 7 MB Low and 20 MB High (G).

### 11.3 Common pack (not counted here)

`civilian-gentleman`, `civilian-artisan`, the civilian women and boy, `redcoat-line-infantry`, `redcoat-gunner`, `sailor`, the horse meshes, the `six-pounder` and the cartridge box. The Continental outfits are in the common pack's ART-07 queue (M15).

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

The mission is inside the 10 to 14 band as scripted (13 min 36 s). If a playtest runs over, cut these, which are the only items that save wall time (captions during a walk or a timer cost none):

1. `t-procession` from 90 s to 60 s (30 s). The `d-fort` captions (66.7 s) overlap the procession; the ladder and most of the trunk walk still fit if done in order.
2. `d-nova` row 3, Birchtown and Sierra Leone (10.7 s, plus 3 s of `c-nova`); it moves to History Notes limit 11.
3. `d-newburgh` row 2, Shaw's spectacles (9.6 s); it stays in limit 13.
4. `d-halt` row 3, the messmate (6.8 s).
5. `d-intro` row 2, Riker's weather (6.7 s); the weather stays in section 1 and limit 17.

These bring the total to about 12 min 29 s.

**Never cut:** `c-gnaden`, `c-paris` and `c-land` (the Tier A cards; each may only be dropped whole, never shortened, and only if the architect's Tier A re-check rejects it), `d-fort` row 4 (Van Dyck's denial beside the usual story), `d-seg-card` row 1 (the Book lists free people and people listed as property), `d-entered` row 1, every attributed quotation in the captions, or the History Notes `limits` items 7, 8, 12, 14, 15 and 19.

### 12.2 `setEnvironment` hours (weather as listed; the engine blends over the transition)

| Moment | Hour | Weather | Blend |
|---|---|---|---|
| Start | 14.0 | clear | 1 s |
| `tr-fort` | 14.8 | clear | 6 s |
| `tr-colors` | 15.3 | clear | 4 s |
| `tr-seg-start` (the segment, a morning in late November) | 9.5 | clear | 2 s |
| `tr-nova` (`c-nova`) | 9.0 | clear | 3 s |
| `tr-gnaden` (`c-gnaden`) | 11.0 | clear | 3 s |
| `tr-annapolis` (`c-annapolis`, noon) | 12.0 | clear | 3 s |
| `tr-land` (`c-land`) | 15.5 | clear | 3 s |

Weather stays `clear`, as Riker's "radiant" and the Fraunces Tavern Museum's "cold and clear" give it, and the sun at 14.8 to 15.3 stands about 15 degrees up in the south-west (EV, G). The date cards (Gnadenhutten, Newburgh, Paris, Fraunces Tavern, Annapolis) change the hour only to vary the light on the same harbour shots; no card asserts the weather of its day.

### 12.3 Cutscenes

| Id | Length | Content |
|---|---|---|
| `c-intro` | 46 s | Section 3.1 |
| `c-colors` | 18 s | The flag going up the staff in the afternoon sun, the guns' smoke along the Battery, the boats pulling away and the ships weighing anchor down the bay. `d-colors` (3 lines, 17.1 s) plays as its dialogue. No face is held |
| `c-place` | 20 s | What-if. The quay's line moving up, a bundle left on the mud, then the empty wharf. `d-place` (2 lines, 10.3 s). No face is held |
| `c-nova` | 30 s | A transport leaving the quay in the grey morning, a gangway coming in, a wake on the harbour and a low coast in the distance. `d-nova` (3 lines, 25.7 s). No face is held |
| `c-gnaden` | 34 s | Landscape only: the empty Battery, bare trees and the harbour at late morning, a quiet street. `d-gnaden` (3 lines, 31.0 s). **No figure is held on any shot**, no costume, ornament, building or grave is shown for any Native person, and no image of a Lenape person |
| `c-newburgh` | 25 s | The North River shore and a window light on a wall, empty. `d-newburgh` (2 lines, 21.7 s). No figure is held |
| `c-paris` | 21 s | A harbour wind and a bare quay. `d-paris` (2 lines, 18.0 s). **No figure is held** and no Native person is shown |
| `c-fraunces` | 14 s | The front of Fraunces Tavern in cold light, a closed door, the street empty. `d-fraunces` (1 line, 11.0 s) |
| `c-annapolis` | 17 s | The harbour at noon, the empty Battery and a sky. `d-annapolis` (3 lines, 13.5 s). The closing cutscene of the main story, with no tune |
| `c-land` | 77 s | Landscape only: the harbour at low afternoon sun, a bare street tree, empty lots, a slow reach of the river. `d-land` (5 lines, 73.1 s). **No figure is held on any shot**, no costume, ornament, building, church, graveyard or grave is shown for any Native person, and no image of an Oneida, Tuscarora or Lenape person |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. **Alertness (ADR 0020 decision 7):** 0 for the whole mission. Triggers fire once unless marked `repeat`. Timers are assumed to pause while a choice card is open (section 14, item 4).

| id | `when` | `do` |
|---|---|---|
| `tr-start` | objective `o-fall-in` active | `checkpoint cp-start`; `setAlertness 0`; `showMarker m-file`; `playSound snd-wind-harbour`; `playSound snd-drum-muster`; `playDialogue d-halt` |
| `tr-n1` | all of: inZone `z-file`, dialogue `d-halt` done | `hideMarker m-file`; `startChoice n-column` |
| `tr-lane-start` (`repeat`) | all of: flag `march-on`, not inZone `z-lane`, not flag `crowd-step`, not flag `kin-step`, not flag `at-post` | `startTimer t-lane 8` |
| `tr-lane-back` (`repeat`) | all of: flag `march-on`, inZone `z-lane` | `cancelTimer t-lane` |
| `tr-lane-out` | timer `t-lane` elapsed | `setFlag left-column true` |
| `tr-crowd-out` (`repeat`) | all of: flag `crowd-step`, not inZone `z-lane` | `startTimer t-crowd 45` |
| `tr-crowd-back` (`repeat`) | all of: flag `crowd-step`, inZone `z-lane` | `cancelTimer t-crowd` |
| `tr-kin-out` (`repeat`) | all of: flag `kin-step`, not inZone `z-lane` | `startTimer t-kin 50` |
| `tr-kin-back` (`repeat`) | all of: flag `kin-step`, inZone `z-lane` | `cancelTimer t-kin` |
| `tr-kin-found` | inZone `z-kin` | `hideMarker m-kin`; `playDialogue d-kin-found` |
| `tr-wall` | inZone `z-wall` | `playSound snd-crowd-cheer`; `playDialogue d-march-1` |
| `tr-burned` | inZone `z-burned` | `playDialogue d-march-2` |
| `tr-green` | inZone `z-green` | `playDialogue d-march-3` |
| `tr-fort` | all of: flag `march-on`, inZone `z-post` | `checkpoint cp-fort`; `setFlag at-post true`; `setObjective o-post active`; `setObjective o-ladder active`; `setObjective o-trunk active`; `showMarker m-ladder`; `showMarker m-trunk`; `despawnGroup g-column`; `spawnGroup g-crowd-fort`; `spawnGroup g-gunners`; `spawnGroup g-boat-crew-1`; `spawnGroup g-boat-crew-2`; `setBehavior g-light line-hold`; `setBehavior sgt-lt goto:z-post`; `setBehavior mate-lt idle`; `setEnvironment hour 14.8, 6 s`; `startTimer t-procession 90`; `playSound snd-hammer-nails`; `playDialogue d-fort` |
| `tr-left-post` | all of: objective `o-post` active, not inZone `z-post-wide` | `setFlag left-post true` |
| `tr-ladder` | interact `ladder-man` | `hideMarker m-ladder`; `setFlag ladder-held true`; `playSound snd-hammer-nails`; `playDialogue d-ladder` |
| `tr-trunk` | interact `loy-woman` | `hideMarker m-trunk`; `showMarker m-steps`; `setFlag trunk-taken true`; `setBehavior loy-woman follow:player`; `setBehavior loy-man follow:player`; `setBehavior loy-child follow:player`; `playDialogue d-trunk` |
| `tr-steps` | all of: flag `trunk-taken`, inZone `z-steps` | `hideMarker m-steps`; `setFlag trunk-done true`; `setBehavior loy-woman idle`; `setBehavior loy-man idle`; `setBehavior loy-child idle` |
| `tr-wash` | timer `t-procession` elapsed | `setBehavior washington ride:p-procession`; `setBehavior clinton ride:p-procession`; `setBehavior suite-1 ride:p-procession`; `setBehavior suite-2 ride:p-procession`; `playSound snd-hooves-road`; `playSound snd-drum-muster`; `playDialogue d-wash` |
| `tr-present` | inZone `z-approach` who `washington` | `setFlag present true`; `setBehavior g-light scripted:present-arms`; `startTimer t-present 8` |
| `tr-colors` | timer `t-present` elapsed | `setFlag colors-up true`; `setEnvironment hour 15.3, 4 s`; `hideMarker m-ladder`; `hideMarker m-trunk`; `setBehavior g-gunners line-hold`; `setBehavior g-boat-crew-1 goto:m-boats-away`; `setBehavior g-boat-crew-2 goto:m-boats-away`; `playSound snd-guns-thirteen`; `playSound snd-oars-water`; `cutscene c-colors` |
| `tr-seg` | dialogue `d-colors` done | `despawnGroup g-light`; `despawnGroup g-gunners`; `despawnGroup g-crowd-n`; `despawnGroup g-crowd-s`; `despawnGroup g-crowd-fort`; `despawnGroup g-boat-crew-1`; `despawnGroup g-boat-crew-2`; `setFlag seg-on true`; `switchRole seg-loyalist` |
| `tr-seg-start` | flag `seg-on` | `checkpoint cp-seg`; `setEnvironment weather clear, hour 9.5, 2 s`; `setObjective o-wharf active`; `setObjective o-book active`; `setObjective o-vouch active`; `showMarker m-queue`; `showMarker m-neighbor`; `spawnGroup g-queue`; `spawnGroup g-quay-crowd`; `spawnGroup g-quay-guard`; `startTimer t-ship 240`; `playSound snd-wind-harbour`; `playDialogue d-seg-card` |
| `tr-neighbor` | interact `neighbor` | `hideMarker m-neighbor`; `setFlag vouching true`; `setBehavior neighbor follow:player`; `playDialogue d-neighbor` |
| `tr-quay` | all of: flag `seg-on`, inZone `z-queue` | `hideMarker m-queue`; `playDialogue d-quay` |
| `tr-n2` | dialogue `d-quay` done | `startChoice n-quay` |
| `tr-clerk-go` | flag `n2-done` | `showMarker m-clerk`; `setBehavior g-queue goto:z-clerk` (three members only) |
| `tr-clerk` | all of: inZone `z-clerk`, flag `n2-done` | `hideMarker m-clerk`; `unpair woman-bundle`; `checkpoint cp-clerk`; `playSound snd-ledger-pen`; `playDialogue d-clerk` |
| `tr-n3` | dialogue `d-clerk` done | `startChoice n-claim` |
| `tr-witness-there` | all of: flag `witness-sent`, inZone `z-witness` | `hideMarker m-witness`; `showMarker m-clerk`; `setFlag witness-fetched true`; `setBehavior witness-pio follow:player` |
| `tr-witness-back` | all of: flag `witness-fetched`, inZone `z-clerk` | `hideMarker m-clerk`; `setFlag witness-back true`; `playDialogue d-n3-witness` |
| `tr-other-there` | all of: flag `other-sent`, inZone `z-other` | `hideMarker m-other`; `showMarker m-clerk`; `setFlag other-seen true`; `playDialogue d-n3-other` |
| `tr-other-back` | all of: flag `other-seen`, inZone `z-clerk` | `hideMarker m-clerk`; `setFlag other-back true` |
| `tr-vouch` | all of: flag `vouching`, any of: dialogue `d-n3-record` done, dialogue `d-n3-witness` done, flag `other-back` | `setFlag vouched true`; `playDialogue d-vouch` |
| `tr-entered` | any of: all of (not flag `vouching`, any of: dialogue `d-n3-record` done, dialogue `d-n3-witness` done, flag `other-back`), dialogue `d-vouch` done | `setFlag entered true`; `cancelTimer t-ship`; `showMarker m-gang`; `playSound snd-ledger-pen`; `playDialogue d-entered` |
| `tr-nova` | all of: dialogue `d-entered` done, inZone `z-gang` | `hideMarker m-gang`; `setEnvironment hour 9.0, 3 s`; `cutscene c-nova` |
| `tr-gnaden` | dialogue `d-nova` done | `showCard` (Gnadenhutten, Ohio; "March 8, 1782"; no line; 4 s); `setEnvironment hour 11.0, 3 s`; `cutscene c-gnaden` |
| `tr-newburgh` | dialogue `d-gnaden` done | `showCard` (Newburgh, New York; "March 15, 1783"; no line; 4 s); `cutscene c-newburgh` |
| `tr-paris` | dialogue `d-newburgh` done | `showCard` (Paris, France; "September 3, 1783"; no line; 4 s); `cutscene c-paris` |
| `tr-fraunces` | dialogue `d-paris` done | `showCard` (Fraunces Tavern, New York; "December 4, 1783"; no line; 4 s); `cutscene c-fraunces` |
| `tr-annapolis` | dialogue `d-fraunces` done | `showCard` (The State House, Annapolis, Maryland; "December 23, 1783, noon"; no line; 4 s); `setEnvironment hour 12.0, 3 s`; `cutscene c-annapolis` |
| `tr-land` | dialogue `d-annapolis` done | `setEnvironment hour 15.5, 3 s`; `cutscene c-land` |
| `tr-finish` | dialogue `d-land` done | `endMission o-pass-book` |

N1 and N2 set the flags and behaviours in section 4. N2 `place` runs `c-place` and `endMission o-wi-place`, and the fails fire from `fc-crush`, `fc-arrest` and `fc-missed`. `tr-kin-found` is flavour only: N1 `kin` has already failed `o-column`, and the timer, not the zone, is the rule. `tr-present` reads the arrival of `washington` in `z-approach`; if `who` cannot name an actor, `t-riders` (15 s from `tr-wash`) replaces it. `tr-clerk-go` lets three queue members move up in step with the player; the rest stay. The `showCard` text line is empty on all five cards, well under the 160-character limit (S-32); each card holds the clock for 4 s. The segment's unfinished soldier-role optional objectives (`o-ladder`, `o-trunk`) are left as they are and score as not done; the HUD drops them at `switchRole` (section 14, item 12).

---

## 14. Engine features M24 needs that do not exist yet

Everything below was checked against `src/` and `docs/TASKS.md` on 2026-12-08 by name; "none" means no match in `src/gameplay`, `src/render`, `src/missions` or the registries. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script. Features the script uses that already exist: `showCard`, `switchRole`, `pair assist` and `unpair` (E-08c), `follow`, `crowd`, `column-march`, `inZone` with `who`, `interact` on actors, `startChoice`, narrator-only cutscenes with their own dialogue.

| # | Feature | Why M24 needs it | Exists? | Priority | Fallback if late |
|---|---|---|---|---|---|
| 1 | **Character, outfit, item and sound ids**: `continental-private`, `continental-officer`, `continental-artillery`, outfits `continental-light-infantry` and `civilian-boatman`, item `continental-musket`, five new sound ids | The light company, the gunners, the segment role and the field sound | None in `SLICE_*` (only `militia-man`, the civilians, `redcoat-*`, `sailor`; `six-pounder`; the shared sounds) | **Needed** (art: ART-07) | Recolours of `militia-man`, `civilian-gentleman`, `redcoat-gunner`, `civilian-artisan`; reused sounds |
| 2 | **A role with a carried musket and zero rounds** (`rounds: 0`) | The player carries a musket and cannot fire it | `RoleDef.rounds` exists; whether a zero-round player draws and carries the weapon is not checked | Nice | The musket shown shouldered in the idle pose; the fire key does nothing |
| 3 | **A group `present-arms` stance** (`scripted:present-arms`) | Washington's arrival | None (not in `BEHAVIORS_V1`) | Nice | `line-hold`; the sergeant's caption carries it |
| 4 | **Timers pause while a choice card is open** (E-21) | `t-crowd`, `t-kin`, `t-ship` | Assumed (bullet-time freeze, S-41), not read in `runtime.ts` | Needed (a check) | Start each timer after the card closes |
| 5 | **Hidden actors until a trigger** (E-21 `spawnActor` or hidden actors) | `washington`, `clinton`, `suite-1`, `suite-2` wait behind the houses east of the fort | Level device; no schema field | Nice | A building mask east of the fort in the level; they stand idle behind it |
| 6 | **British boats with a seated crew moving on a path** (E-20 boat needs: passengers and crew riding the moving boat) | The boats resting on their oars and rowing out | E-20 is todo | Nice | Two static boat props with crews idle; at `tr-colors` the crews despawn with `snd-oars-water` and the boats sink out of sight below the sea edge |
| 7 | **Cutscene lines by a speaker who is an in-scene actor** | `d-colors` rows 2 and 3 (`mate-lt`, `sgt-lt`) inside `c-colors` | Narrator-only cutscenes exist; actor speakers inside a cutscene are not checked | Nice | Cut the two rows, or have the camera hold the guard at the staff while they speak |
| 8 | **A crowd pool with a hint** (S-58): mixed ages, Black men, women and children in `g-queue`; laurel and cockade variants in `g-crowd-n` | The queue and the street | E-11c and ART-06 are todo | **Needed** (art: ART-06; E-11c) | A mixed pool of three face sets in `g-queue`; no variants |
| 9 | **About 34 live NPCs on the quay and about 45 in view on the march, on Low** (24 within 25 m) | Both crowds | E-11c is todo | **Needed** (the Low check) | Halve the crowd groups (`g-crowd-n` to 7, `g-crowd-s` to 6, `g-queue` to 10); the card says so |
| 10 | **A same-stage `switchRole` with groups despawned and spawned between** | The soldier to the segment | Used by M10 and M12 | Exists | n/a |
| 11 | **Segment-scoped objectives and HUD**: the soldier optionals `o-ladder` and `o-trunk` drop from the HUD at `switchRole` | Clean HUD in the segment | Not checked | Nice | Leave them listed; they score as not done |
| 12 | **A `showCard` with an empty line, then a narrator-only cutscene, five times** | The five date cards | `showCard` takes `text?` and `seconds?`; five in a row is not checked | Needed (a check) | One longer card between the cutscenes, or the date in the cutscene's first caption |
| 13 | **A cold look**: breath vapour, frost-pale grass floors at the shaded edges, bare street trees, a north-west wind in flags and hat plumes | "Cold and radiant" | None | Nice | A cooler colour grade, flags and plumes animated by a wind value |
| 14 | **A low sun from the south-west into the faces at the staff** at 14.8 to 15.3 | The look of the staff beat | The sky and the sun exist; the shading on the cast is not checked | Nice | A warmer light at hours 14.8 to 15.3 |
| 15 | **The Ratzer plan opened and the street grid laid out from it** (ADR 0017) | Every position in sections 1.1 and 1.2 is G | Art-director action before the level lock | **Needed** (art) | The positions in this script |
| 16 | **A caption speaker with no actor** (`narrator`) and a narrator-only cutscene | The five cards, `c-nova`, `c-land`, the intro | Exists | n/a | n/a |

---

## 15. Sources used for this script

**Pages, books and transcriptions opened on 2026-12-08 and read from their raw text (W1 to W23).** Each exact sentence in a caption was checked on the page itself, not on a fetch summary: a script took every quoted fragment of 12 characters or more from the captions and found it in the raw text of one of these pages (the one miss was the Delaware Nation's "8th", which the page sets as a superscript and my text normalisation read as "8 th").

- **W1.** James Riker, _"Evacuation Day," 1783: Its Many Stirring Events, with Recollections of Capt. John Van Arsdale_ (New York, 1883), Project Gutenberg ebook 33419, read from the mirror https://mirror.xmission.com/gutenberg/3/3/4/1/33419/33419-h/33419-h.htm . Read for: "cold, but radiant morning"; "a keen nor'wester"; the 24 November orders; the citizens' laurel and Union cockade; the huts "made by stretching canvass from the ruined walls of the burnt districts"; Fort George dismantled; the letter on the halyards; Van Arsdale and Van Dyck; "premature and humiliating"; the boats "kept silence"; "not the slightest outbreak or disturbance"; the Fraunces Tavern farewell; "The Sheep Stealers".
- **W2.** Fraunces Tavern Museum, "Evacuation, Occupation, and Farewell: The Last Chapter of the Revolutionary War in New York City", https://www.frauncestavernmuseum.org/evacuation-day-washingtons-farewell . "a desolate city of empty lots, burned-out buildings, and churches despoiled of pews"; the 800 under Knox; the seven years; more than 30,000 troops and an estimated 27,000 refugees; Tallmadge's account of the farewell ("With a heart full of love and gratitude I now take leave of you"); Knox first to embrace him.
- **W3.** Maryland State Archives, "George Washington's Resignation Speech: Address to Congress on Resigning His Commission", https://msa.maryland.gov/msa/stagser/s1259/131/html/gwresign.html . "I here offer my Commission, and take my leave of all the employments of public life."
- **W4.** National Park Service, "Bowling Green", https://www.nps.gov/places/bowling-green.htm . The statue of George III toppled on 9 July 1776; the empty pedestal.
- **W5.** Gotham Center for New York City History, "Black Loyalists in the Evacuation of New York City, 1783", https://www.gothamcenter.org/blog/black-loyalists-evaculation-zy4la ; and "The Meaning of Evacuation Day Escapes Most New Yorkers Today", https://www.gothamcenter.org/blog/the-meaning-of-evacuation-day-escapes-most-new-yorkers-today . The commission (Benson, Smith, Parker), testimony and documents, the Doron case, over 30,000 troops and "27,000 Black and white British subjects", the Black Pioneers among the last to leave.
- **W6.** Dictionary of Canadian Biography, "Carleton, Guy", https://www.biographi.ca/en/bio/carleton_guy_5E.html . "to evacuate some 30,000 troops and up to 27,000 refugees", May 1782 to November 1783; "about 1,200 settled near Halifax".
- **W7.** Nova Scotia Museum, "Who Were the Black Loyalists?", https://museum.novascotia.ca/stories/who-were-black-loyalists . "over 3,000"; the certificates; 114 ships. Nova Scotia Archives, "Book of Negroes", https://archives.novascotia.ca/africanns/archives/?ID=26 (3,009 entries). Nova Scotia Archives, "Settlement", http://archives.novascotia.ca/african-heritage/settlement/ . "indifferent and inferior treatment compared to white Loyalists"; some 1,200 to Sierra Leone in 1792.
- **W8.** National Archives, Prologue, "Forgotten Soldier at American Revolution Museum at Yorktown", https://prologue.blogs.archives.gov/2019/07/15/forgotten-soldier-at-american-revolution-museum-yorktown . The certificate template ("By Order of Brigadier General Birch"); the first entry of 23 April.
- **W9.** Boston King, _Memoirs of the Life of Boston King, a Black Preacher_ (1798), "Experiences of a Black Loyalist", Teaching American History, https://teachingamericanhistory.org/document/experiences-of-a-black-loyalist/ . "each of us received a certificate from the commanding officer at New-York, which dispelled all our fears".
- **W10.** Black Loyalists: Our Story, Our People, "Birch", https://www.blackloyalist.com/cdc/people/influential/birch.htm . "Birchtown in Shelburne was named in his honour."
- **W11.** American Battlefield Trust, "The Newburgh Conspiracy", https://www.battlefields.org/learn/articles/newburgh-conspiracy ; and "Henry Knox", https://www.battlefields.org/learn/biographies/henry-knox . The meeting of 15 March; the vote of 19 March.
- **W12.** Captain Samuel Shaw, "An Officer's Account of Washington's Remarks" (April 1783), Teaching American History, https://teachingamericanhistory.org/document/an-officers-account-of-washingtons-remarks/ . "grown gray in their service, and now found himself growing blind".
- **W13.** National Archives, "Treaty of Paris (1783)", https://www.archives.gov/milestone-documents/treaty-of-paris . The four signers.
- **W14.** National Park Service, "The Six Nations Confederacy during the American Revolution" (updated 10 October 2024), https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm . "neither the English nor the Americans had made provisions for their Six Nations allies."
- **W15.** National Park Service, "The Oneida Nation in the American Revolution", https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm . The 1784 Treaty of Fort Stanwix provision; "the new government never enforced this part of the treaty"; "a small reservation of 32 acres near the modern City of Sherrill, NY".
- **W16.** National Park Service, "Timeline: Moravian Lenape at Pilgerruh", https://home.nps.gov/articles/000/timeline-moravian-lenape-at-pilgerruh.htm . "more than 90, a third of whom were children".
- **W17.** Delaware Nation (Oklahoma), "History", https://www.delawarenation-nsn.gov/history/ (the Nation's own site). The Gnadenhutten sentence and its count of 96; "party to over 15 treaties with the United States"; "eventually broken or forced into renegotiation".
- **W18.** Delaware Tribe of Indians, "The Walking Purchase" (culture sheet), https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf (the Tribe's own). "Their trek, which lasted 130 years".
- **W19.** Oneida Nation of Wisconsin, Cultural Heritage Department, "Oneida Land Claims Time Line of New York State" (Jennifer M. Stevens, 2015), https://oneida-nsn.gov/wp-content/uploads/2016/04/ONEIDA-LAND-CLAIMS-TIME-LINE-OF-NEW-YORK-STATE-9.13.pdf (the Nation's own, text extracted from the PDF). "Through 26 transactions the State of New York acquired the remaining land except for 32 acres"; the 1985 decision.
- **W20.** Delaware Nation at Moraviantown, home page, https://delawarenation.on.ca/ (the Nation's own site; title "Eelünaapéewi Lahkéewiit – Delaware Nation"). "We are the Lenape (Lunaapeew) People of the Delaware Nation at Moraviantown."
- **W21.** Oneida Nation of Wisconsin, home page, https://oneida-nsn.gov/ (title "Oneida Nation"). The Nation's own site; "Our people began to relocate to Wisconsin."
- **W22.** Haudenosaunee Confederacy, home page, https://www.haudenosauneeconfederacy.com/ (title "Home - Haudenosaunee Confederacy"). The Confederacy's own site; no history taken from it.
- **W23.** Oneida Indian Nation, "Oneidas and the Birth of the U.S.", https://www.oneidaindiannation.org/oneidas-and-the-birth-of-the-u-s . The Nation's own page; no history taken from it for the present-day line.
- **Read on 2026-12-03 by the research pass and not re-opened for this script:** the Gotham Center's two fire pages (the 493, 1,000 and 1,500 figures), EBSCO's Research Starter (Watson's 29,244), DocsTeach's inspection roll and instructions to the commissioners, R. D. Eno's article, Harvey Whitfield's paper, the Maryland State Archives' State House exhibit, the Journal of the American Revolution and Teaching American History pages on Annapolis (McHenry's "trembling"), the Delaware Tribe's About Us page. They are cited in the History Notes only where the research pass read them.
- **Not opened:** the Ratzer plan (no copy), Founders Online (blank), Mount Vernon (403), the Library of Congress "Peace" page and the Smithsonian NMAI page (403; the outline's "left out of the talks" claim rests on search summaries and is not used), the Canadian Encyclopedia's article bodies, Library and Archives Canada's Book of Negroes (a connection reset), the Black Loyalist Heritage Centre, the Oneida Indian Nation's own page on land after the war, and the Nova Scotia Archives' late-November entries.

**Other research docs read:** `docs/research/battles/evacuation-day.md` (all), `people.md` Part 10, `native-nations.md` 1.1, 1.2, 2.1 to 2.5, 4.1 and 4.2, `uniforms-and-clothing.md` (the Continental light infantry rows), `weapons-and-tactics.md` (the walk speeds), `music.md` (no tune); `campaign-outline.md` M24; `docs/decisions/0017`, `0019`, `0020`, `0021`, `0022`, `0023`; `docs/missions/m22-cowpens.md` as the format model; `src/missions/schema.ts`, `grading.ts` and `data/registries.ts`; `docs/TASKS.md` rows E-05, E-08c, E-11c, E-20 and E-21.

**Facts not in the research docs (all marked G in the script):** the player's company and file, the sergeant, the messmate, the woman in the crowd, the man at the ladder, the Loyalist family, the boatman, the woman with a bundle, the neighbor, the clerks and the pioneer; the position of every zone and the distances, including the fold of Broadway; the timers (`t-ship` 240 s and the others); the look of the crowds and the queue; the route of the procession's last 80 m; the segment's day.

---

## 16. Data notes, CREDITS rows and open questions (for the data task, `src/missions/data/m24-evacuation-day.ts`)

### 16.1 Data notes

1. **Registry.** `continental-private`, `continental-officer`, `continental-artillery`, the outfits `continental-light-infantry` and `civilian-boatman`, `continental-musket` and the five new sound ids (`snd-crowd-cheer`, `snd-guns-thirteen`, `snd-hammer-nails`, `snd-ledger-pen`, `snd-wind-harbour`) are not in `SLICE_REGISTRIES`; the validator will reject them until they are added (section 14, item 1). **No Native id is needed**: there is no Native actor, group or role, so no `camp` and no `side: 'native'` appears. `historicalFigure` keys `knox-henry`, `washington-george` and `clinton-george` are proposals to check against `people.md` Parts 5 and 10.
2. **Actors live in one stage,** so each speaker has one id. `spawnGroup` covers groups only, so the five mounted riders are actors that stand idle out of sight until their trigger (section 14, item 5). The segment's actors stand in their places from the start and are far from the soldier role's scenes.
3. **Pairs.** `pair assist` (`{ kind: 'assist', actor: 'woman-bundle', with: ['player'] }`) needs E-08c, which is done. `unpair` runs at `tr-clerk`.
4. **`interact` on actors.** `tr-ladder`, `tr-trunk` and `tr-neighbor` interact with actors; `m-ladder`, `m-trunk` and `m-neighbor` are the markers the HUD shows.
5. **Choice flags.** N1, N2 and N3 each end with flags, and N3's `witness` and `other` branches use the zones `z-witness` and `z-other`. The hesitate results of N1 and N2 repeat the second option's actions; N3's hesitate repeats `other`'s. A `crowd` or `kin` pick starts no timer by itself: the timers start when the player is outside `z-lane` (section 13). `tr-lane-start` and its siblings are `repeat` triggers.
6. **Expected validator warnings.** N1 has one `historical` option (`step`); N2 has none (D-36: the scene is dramatized), so a "no historical option" warning, if the validator has one, is expected there; N3 has `record` and `witness`. Each node mixes tones (heroic, neutral, dark), so the "every option historical" check should not fire. The what-if `place` is not `historical`. No Native actor, group or role exists, so no camp warning arises. The role has a musket and zero rounds: the validator may warn on `rounds: 0` with a loadout.
7. **Cards.** The five date cards' ISO dates are exact (`1782-03-08`, `1783-03-15`, `1783-09-03`, `1783-12-04`, `1783-12-23`); the segment's card has `start: '1783-11-26'` and `end: '1783-11-30'`. The `showCard` line is empty.
8. **Counts.** 85 caption lines; 529.1 s on the main path and 145.4 s more on branches. Tags: P 21, I 44, V 20, S 0, G 0. The final count is the data file's (R-20).
9. **Timers.** `t-ship` is 240 s on the assumption that timers pause during a choice (section 14, item 4); `cp-clerk` restores it running.
10. **Lines kept out on purpose:** any speech for Washington, Knox, Clinton, Van Arsdale, Carleton or Birch; Knox on the pole; "The World Turned Upside Down" or any tune; the "Sheep-Stealers" song; James Duane; the silver "poured into her lap"; a named ship for the composite; any real Black Loyalist as the player or at the dock; the Book's period labels in the UI; "slaves" as a noun for the player's group; "Tories" for the Loyalists; "no Native nation was invited", "fought on both sides" and "illegal" on any card; the NPS Treaty page's "forced to sign a separate treaty"; Native-language words and self-names; "warriors" and "Indians" outside a nation's own name; any claim that a nation reviewed anything; and any line that calls the British cruel or the Loyalists villains.

### 16.2 CREDITS rows needed (not edited by me)

The Native table in `CREDITS.md` already has the Delaware Nation, the Delaware Tribe (Walking Purchase), NPS Oneida, Oneida Nation of Wisconsin (timeline) and NPS Pilgerruh rows, each listing M24. The checklist (section 9.1) needs **three new rows, three widenings and one revision**:

| Action | Row | What to add |
|---|---|---|
| **New** (required) | **D4** Delaware Nation at Moraviantown, home page (published by the Nation), https://delawarenation.on.ca/ | Nation: Lenape (Delaware Nation at Moraviantown, Ontario). Used in: M24 Gnadenhutten card line 3 and the closing present-day line (the Nation named as the page names itself) |
| **New** (required) | **H1** Haudenosaunee Confederacy, home page (published by the Confederacy), https://www.haudenosauneeconfederacy.com/ | Used in: M24 closing present-day line (the Confederacy named; no history taken from it) |
| **New** (small) | **O3** Oneida Nation of Wisconsin, home page (published by the Nation), https://oneida-nsn.gov/ | Used in: M24 closing present-day line (the Nation named). Or widen the timeline row and say the same Nation published both |
| **Widen** | **D1** Delaware Nation, history page | M24 Gnadenhutten card line 3 and the present-day line (the nation names) |
| **Widen** | **D3** Delaware Tribe of Indians, About Us | M24 Gnadenhutten card line 3 and the present-day line |
| **Widen** | **S1** NPS, "The Six Nations Confederacy during the American Revolution" | M24 `c-paris` (the Park Service's sentence on the Six Nations and the Treaty of Paris) |
| **Widen** | **I1** Oneida Indian Nation, "Oneidas and the Birth of the U.S." | M24 closing present-day line (the Nation named; no history taken) |
| **Revise** | **O2** Oneida Nation of Wisconsin, "Oneida Land Claims Time Line of New York State" | Replace "which the Nation calls illegal" with "the Nation's count of 26 transactions between 1795 and 1846 and its entry for the 1985 Supreme Court decision"; the timeline's "illegal" is not used |

Non-Native sources (Riker, the Fraunces Tavern Museum, the Maryland State Archives, NPS Bowling Green, the Gotham Center, the Dictionary of Canadian Biography, the Nova Scotia Museum and Archives, NARA, Boston King's Memoirs, the Black Loyalist site, the American Battlefield Trust, Shaw's account) go in the History Notes `sources` list only; CREDITS has no table for them (as MD-19b and MD-22a noted). `tests/unit/ui-front.test.ts` needs the new Native row count when rows are added.

### 16.3 If a row were removed

If **D4** or **H1** or **O3** were not added, the nation named by that row cannot be named in `d-land` 5 (and `d-gnaden` 3 for D4): drop the name from the line and keep the others; no other line changes. If **D1**, **D2**, **O1**, **O2** or **S1** were not available, the card that quotes it could not ship; drop that card whole (`c-gnaden`, `c-paris` row 2 or the matching `c-land` row) and keep the History Note.

### 16.4 Open questions (a recommendation in each)

- **Q1. Where the mission ends.** The sheet puts Annapolis as the closing cutscene and the land captions after it. The script runs the cards in date order and ends on the land card. _Recommend keeping it_, so the last words are the nations' own; the alternative is to end on Annapolis and move the land card before it, out of date order.
- **Q2. The Treaty line.** The sheet's "fought on both sides" is a claim about what men did; the script says "No Native nation signed it" and quotes the Park Service. _Recommend keeping the reword_ (ADR 0022).
- **Q3. Caption trims.** Section 12.1 lists the cuts that save wall time. _Recommend accepting the order_ if a playtest runs over; nothing is cut now.
- **Q4. One round for a salute.** The player has no rounds, so nothing can be fired early; the sheet's "do not fire early" is dropped. _Recommend keeping it_; a round would add a way to fail a solemn scene.
- **Q5. Length and clock.** 13 min 36 s by the beat table, a mission clock of 8 min 00 s (play only), inside the 10 to 14 band. _Recommend accepting._
- **Q6. Deadlines as fails.** N1 `crowd` and `kin` are timers (45 s and 50 s) that fail the mission if the player stays out of the lane; the sheet had them neutral. _Recommend keeping it_, since otherwise the options score nothing.
- **Q7. `witness` and `o-vouch`.** The sheet's N3 "(N, or H when you vouch for a neighbor)" is split: a witness walk for N3 (neutral) and an optional neighbor objective (+1 optional). _Recommend keeping it_; it keeps every weight fixed.
- **Q8. The segment's date.** The card says "Late November 1783" (26 to 30 November); no page gives an exact date for the composite. _Recommend keeping it_; the Book closes 30 November.
- **Q9. The Nova Scotia lines.** `d-nova` row 3 gives Birchtown's naming and the 1792 departure for Sierra Leone. The Nova Scotia Archives' 1792 figure is "some 1,200"; a search summary says 1,196, and is not used. _Recommend keeping it_ (first trim in 12.1 if short).
- **Q10. The composite boatman.** A free man who came into the lines in 1776 and worked the North River boats. _Recommend keeping it_; Black Pioneers, boatmen and wagoners are the occupations the sources name.
- **Q11. The naming source for the Delaware Nation at Moraviantown.** Resolved in this pass: its own site (https://delawarenation.on.ca/) names the Nation and the Lenape (Lunaapeew) people. "Ontario" in `d-gnaden` 3 is my gloss from "Thamesville, approximately 3 hours west of Toronto". _Recommend a check of the CREDITS row D4 and the gloss at data lock._
- **Q12. The Oneida Nation of Wisconsin's wording.** The row for the timeline says "calls illegal". The timeline uses the word only of a court's account in the 2000s, so the card gives the Nation's count of 26 transactions and its 1985 entry instead. _Recommend revising row O2 as above._
- **Q13. Sources for the architect's check.** The three Tier A cards (`c-gnaden`, the Treaty line in `c-paris`, `c-land`) against section 9.1; the National Archives Prologue page's certificate template (the caption quotes only its signature line, "By Order of Brigadier General Birch"); the Nova Scotia 3,009 figure (not used; "over 3,000" is); and the present-day pages for the Haudenosaunee Confederacy, the Oneida Nation and the Delaware Nation at Moraviantown (opened for the nation names only).


## 17. Data file notes and deviations (MD-24c, `src/missions/data/m24-evacuation-day.ts`, 2026-12-08)

Written after sections 1 to 16 and registered in `src/missions/data/unreleased.ts`, not in `data/index.ts` (ADR 0014); `tests/unit/mission-data-m24.test.ts` checks both. Where this section differs from the script above, the data wins. Entry added to this file on 2026-12-10 from the MD-24c journal.

1. **Counts.** 17 actors, 11 groups, 3 choice nodes of 3 options each, 5 outcomes (pass, crush, arrest, missed ship, the `place` what-if), 5 checkpoints, 34 triggers. The History Notes card is the script's text, 190 words.
2. **Merged trigger chains.** The epilogue and the soldier-to-segment chain are single action lists (`tr-colors`, `tr-epilogue`), because a cutscene or card holds the list and a cutscene's own dialogue counts as done when it ends. The script's separate `tr-seg`, `tr-seg-start`, `tr-nova` to `tr-finish` rows are merged.
3. **Guards on the failure and march triggers.** `fc-crush`, `fc-arrest`, `tr-crowd-out` and `tr-kin-out` add `not flag at-post`; `tr-kin-found` also needs `kin-step`; `tr-wall`, `tr-burned` and `tr-green` need `march-on`; `tr-left-post` needs `not seg-on`; `tr-fort` cancels `t-lane`.
4. **Cues.** The thirteen guns and the oars are `cues` inside `c-colors`; `c-intro` carries a crowd cheer and a wind cue.
5. **Offstage.** At the segment switch the eleven soldier-phase actors go to a new hidden marker `m-offstage`, so no figure stands in the Tier A cutscene shots. New zones `z-crowd-s`, `z-crowd-fort`, `z-quay-crowd`; new marker `m-post`. `c-paris` looks from the Battery over the water.
6. **Player-facing text.** The Native cards and limits were rewritten without design-document wording; the facts and quotations are the same. Limit 19(a) says the Delaware Nation's page names Thamesville and the Thames River but not "Ontario", so "Ontario" is a geographic note. Limit 19(c) says no nation was contacted and none reviewed the cards.
7. **Open requests to the engine side.** A "present arms" stance for a group; moving part of a group; per-group character pools for the queue and the crowds (the schema gives one `character` id per group). Registry ids are in `registries-a6.ts` until the architect folds them into the slice lists.

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N2 `ignore` (keep your place and say nothing) is now marked `historical` as the likeliest reading; the accepted warning is gone and a limit says so. The game does not say the act happened.


**Update 2026-12-11 (MD-14).** `knox` now spawns at (42.5, -167), clear of Cape's Tavern (it was at (40, -172), inside the collider). The caption splitter now cuts the long single-sentence captions (`d-land`, `d-fort`, `d-seg-card`, `d-intro`); the words are unchanged.
