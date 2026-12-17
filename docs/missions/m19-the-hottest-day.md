# M19. The Hottest Day (`a5-monmouth`): mission script

> **Status:** DATA FILE WRITTEN (MD-19c, 2026-12-09; section 17). Before that: FIRST COMPLETE PASS (MD-19a, historian-mission-designer B, 2026-12-08). Build-ready script in prose and tables that map one to one onto `MissionDef` (schema v3 with the ADR 0012, 0015, 0018, 0020 and 0023 additions). The typed file is `src/missions/data/m19-the-hottest-day.ts` (section 17 lists where it differs from this script). Section 14 lists the engine features the script needs that do not exist yet, and section 16 the data notes, CREDITS rows and open questions for the architect. **MD-19b (2026-12-08):** the three CREDITS rows are widened in `CREDITS.md`, the Community timeline and the Hale letter were re-read as raw page text, and the wording below was fixed where a page did not support it (sections 9.1, 10.2, 10.3, 15 and 16).
> **Tier:** C for the mission, **B for the Stockbridge caption** (`native-nations.md` 4.1: "the Stockbridge caption of M19"). The Tier B checklist is section 9.1. No nation was contacted and none has reviewed this script (ADR 0011 D-14).
> **Approved by:** ADR 0011 (M19 on the approved list), ADR 0019 (Act V outline decisions), ADR 0020 decisions 7 and 10, ADR 0022 (Native source handling), ADR 0012. Choices here never change M20.
> **Primary source:** `docs/research/battles/monmouth.md` (cited as **MM**, by section or source number). Other cites: **PP** = `people.md`; **TL** = `timeline.md`; **WT** = `weapons-and-tactics.md`; **UC** = `uniforms-and-clothing.md`; **NN** = `native-nations.md`; **MG** = `maps-and-geography.md`; **OUT** = `campaign-outline.md`. Pages I re-opened on 2026-12-08 are the **W** list in section 15; everything else comes from MM, whose 35 sources are cited by number.

**Tag legend (every caption row and fact claim).**

| Tag   | Meaning |
| ----- | ------- |
| **V** | Exact wording (or an exact fragment) from a page I or MM opened. The row names the source |
| **S** | Standard published wording, reported later or second-hand (a court-martial account, a journal as a page prints it). Check against the original before it goes on screen |
| **P**  | Paraphrase of something a source says happened or was said, in modern English |
| **I** | Invented by me to carry documented events. The History Notes say so |
| **G** | A guess about a fact (place, number, look, outfit). Not a quote. Check before art or level lock |

**Caption tones** are the 11 face presets in `Tone` (`neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted`). Shouted lines carry `delivery: 'shout'` (ADR 0012 S-2). **`To`** is `CaptionLine.to` (ADR 0023 decision 2). **Choice tags** (H, N, B, G): **H** = the best-scoring option (schema tone `heroic`), **N** = neutral, **B** = bad (tone `dark`, play goes on), **G** = a design frame with no source behind it. An option that is also what the record shows carries `historical: true`. A *what-if* is tone `dark` plus `endMission` to a `whatif` outcome.

**Coordinates.** Map-local metres, origin at the crop centre, +x east, +z south (so -z is north), heading 0 = north, clockwise (ADR 0003 item 7). Every number is **G** (blockout) until the park's contour maps and LiDAR are in (MM Gaps: no source opened gives distances, heights or slopes); the script depends on relationships, not on exact positions.

**Wording rules (ADR 0021, ADR 0022).** In the narrator's voice the dead "died" or "were killed". Contested points use neutral words ("sources differ") and name each source. The British Guards and Grenadiers, and the German grenadiers with the column, are men worn out by the same heat, not villains and not a stage fool. Lee is a general with a bad plan and a real argument against attacking, never a traitor and never a coward in a caption (MM Game use notes). **No Native person speaks in this mission and none appears on the field**: the Stockbridge caption is a narrator-only cutscene. No word of a Native language is printed. Dialogue is gender-neutral toward the player (the role is `sex: 'choice'`): no "sir", "miss" or "lad".

---

## Summary

- **Premise.** 28 June 1778, about a quarter past one. Clinton's army of about 10,000 and a baggage train "miles long" is marching from Philadelphia to New York; Washington followed from Valley Forge. Lee's advance (about 5,000 men) met the British rear guard, then fell back, and Scott began the withdrawal without orders. About 1:00 pm (12:45 to 1:30 by source) Washington meets the retreating men on a rise east of the West Morass. Knox's guns (about a dozen) stand on Perrine's ridge behind the morass; Varnum's brigade and Livingston's battalion hold the Hedgerow until late afternoon, and an artillery duel runs about two and a half hours. About 3:00 Greene puts Virginians and four guns on Comb's Hill. Late in the afternoon the Hedgerow men fall back across the bridge and the British Guards and Grenadiers charge the bridge and meet American guns; Wayne's men push them back to the Parsonage. The British break off between 5 and 6 pm and march away late that night. It was about 96 degrees (ABT), after thunderstorms in the night, on deep sandy ground.
- **Role.** You are **a water carrier with a gun crew of Knox's artillery on Perrine's ridge** (composite, `sex: 'choice'`, G). You carry no weapon. You are not Mary Hays: she is a silent NPC and a History Note (OUT, ADR 0019), and the Molly Pitcher scene is the what-if, never scored.
- **Shape.** One map (set #7 `set-07-delaware`, a new summer crop, one window of 0.81 km2, no second crop and no segments). Three beats in the same ground: the spring and the arrival (1:15 pm), the cannonade (2:00 to 4:30 pm, compressed to about 280 s of play), the break and the evening (4:30 to 6:00 pm). Time is compressed by `setEnvironment` jumps; the mission is **paced by timers, not by the player's route** (section 2).
- **Core loop.** Fill a bucket at the spring (walk in), carry it to a gun crew, a wounded man or a man down with the heat (walk in), repeat. No new input is needed: the data fills and pours by **zone entry and a flag**, so the loop works with today's engine. Section 14 lists the nicer hold-to-pour version.
- **Three choice nodes** (three or four options each, plus a hesitate result): the water (N1), when the Hedgerow men fall back (N2), and after the charge breaks (N3). **Four outcomes:** one pass, two fails (killed; down with the heat) and one what-if (the Molly Pitcher scene).
- **Heat.** The sheet says heat is a stamina state, not a score. The engine models no fatigue in v1 (ADR 0012 S-29), so the script gives heat one data device: a thirst clock that the spring resets, a warning, and the fail `o-fail-heat` if the player never fills. It is not in the grade (section 3.3, 7).
- **Violence.** The player carries no weapon and has none to shoot. British and German soldiers are never targets. The charge breaks as scripted canister casualties at 110 m with no close view. The wounded gunner and the man down with the heat are essential actors (S-38) and nothing a player does hurts anyone.
- **Native card (Tier B).** A narrator-only cutscene, `c-company`, after the end summary. It puts the Stockbridge-Munsee Community's own timeline first (it names the Siege of Boston, the Saratoga campaign and Kingsbridge, **not Monmouth**), then the American Battlefield Trust's one sentence that the Stockbridge Company "fought at the Battle of Monmouth", then the limit (no date, role, number or name) and a present-day line. No Stockbridge figure is placed and no one speaks.
- **Length.** 11 min 8 s on a first play by the beat table (section 2): inside the 10 to 13 band and on the sheet's 11. The mission clock (play only) is about 7 min 20 s. Section 12.1 lists the cuts and the adds.
- **Not in the mission:** a heat death count scored or shown as an American total, "Washington swore at Lee" as fact, "damned poltroon" as fact, "Sergeant Molly" or any promotion, Hays as the player or as a mythic figure, Hays's husband's name or second marriage, a named gun on a named hill, Lafayette in the meeting scene, Steuben on the field, "the first American victory in the open field", Washington's horse dying of the heat, a named Black soldier, a Native soldier on the field, and violence against a wounded or surrendering man.

## Changes from the outline sheet (OUT, M19)

The sheet is the approved plan; these differences are deliberate and each is put to the architect in section 16. `campaign-outline.md` is being edited by historian A, so none of these is applied there yet: they are a list for a later sync.

1. **Each node carries a bad option.** The sheet's N1 has two heroic options and one neutral; the script adds `hoard` (drink your fill and wait in the shade, B). The sheet's N3 gains `shade` (B) beside the vent (N) and the legend (what-if).
2. **N2 "fall back with the crew" becomes "step back behind the ridge with the infantry".** The sheet itself says the ridge guns held, and no source says a crew limbered up and fell back. The option is a design frame, kept neutral, and the narrator says the guns stayed (`d-n2-fallback`).
3. **The sheet's one primary objective becomes four** (`o-reach`, `o-water-a`, `o-water-b`, `o-guns`). The grade engine has no counter metric, so "crews watered" reaches the grade as the share of primary objectives done: `o-water-a` at 2 deliveries, `o-water-b` at 4 (G, tune in playtest).
4. **Heat has a data device.** The sheet's fail "killed or down with the heat" needs a heat state the schema cannot read. The script uses a thirst clock (`t-thirst` 180 s, `t-faint` 50 s) reset at the spring; an engine heat meter would replace it (section 14, item 3). Heat stays out of the grade, as the sheet says.
5. **"Carry word to the rear" becomes "word to the wagons"**: a run from the gun to the ammunition wagons behind the ridge and back, 60 m each way (G; no source describes a message).
6. **The fallen man at N3 is "down with the heat"**, not wounded, and the player's what-if is to take his place at the sponge. The sheet's "take a fallen man's place at the sponge" is kept as the what-if.
7. **Mary Hays is placed.** The sheet makes her "an NPC and a History Note". She is `hays` (shown on the HUD as "A woman of the artillery camp", so the screen never states her name as fact), a silent woman with a pail who walks from the spring to the next gun, introduced by one narrator line that labels the Hays story as tradition (`d-hays`). She never stands at the player's gun and does nothing the sources do not attribute to a woman at Monmouth.
8. **The Stockbridge caption puts the nation's own account first.** The sheet says the nation's own account "has not been found", and MM says "the nation's own account first (not yet found)". On 2026-12-08 the Stockbridge-Munsee Community's own history timeline was opened: it names the Siege of Boston, the Saratoga campaign and Kingsbridge, and **does not name Monmouth**. The caption says so, then gives the American Battlefield Trust sentence (W2 first, then W1). It is a narrator-only cutscene, not a single line.
9. **Dates for Lee's sentence are left off the card**, as the sheet says; the caption says "a year".
10. **Length.** The sheet's 10 to 13 and "11" stand; the beat table gives 11 min 8 s.
11. **The intro names Steuben once** (a Steuben "card" in the sheet). His drill is one caption line and a History Notes `dramatized` line; ABT's claim that he was sent to take Lee's troops in the afternoon is in `limits`, flagged as single-source, and he is not placed.
12. **Doc differences to sync, not decisions here.** `weapons-and-tactics.md` section 6.1 and its 3.3 row list "more men died of heat than enemy fire [26]"; MM (casualties and Uncertain row 5) says only the British count of 59 is attested, and the Continental Line's "almost half" has no source, so this script prints neither. `timeline.md` section 5 gives "William Hays" for the husband and says Hays "carried water and took her husband's place"; MM and PP give two first names and mark both as tradition, so the script prints neither. Both docs should read as MM does at the next sync. **Fixed in MD-19b (2026-12-08):** `weapons-and-tactics.md` 2.5 (the Heat row; MD-19a wrote "3.3") and 7 (the M19 row) and `timeline.md` (the 28 June row and the Act V row) now name the sources where they differ. The ABT weather article [26] does say "more men died from heat exhaustion than enemy musket balls or cannon shots" (opened 2026-12-08), with no figure or source, while ABT's Monmouth article gives Clinton's 65 British killed against 59 dead of fatigue; the Hays line gives what the record has (the 1830 memoir, the 1822 pension, the name linked about 1856) and says her husband's first name differs by source, so none is printed.

---

## 1. Header (maps onto `MissionDef`)

| Field | Value |
| ----- | ----- |
| `schemaVersion` | 3 |
| `id` | `a5-monmouth` |
| `act`, `order` | 5, 19 |
| `title` | The Hottest Day |
| Title card (built from `date`, `place`) | **PERRINE'S RIDGE, MONMOUTH COURT HOUSE, NEW JERSEY, 28 JUNE 1778** / *About a quarter past one*. Role line under it: *You carry water for a gun crew.* |
| `date` | `{ start: '1778-06-28', label: 'June 28, 1778, about a quarter past one' }` (the meeting is "about 1:00 p.m.", JAR 12:45 to about 1:15, ABT about 1:00, MM Uncertain row 7; the card is a range) |
| `place` | `{ name: "Perrine's ridge, Monmouth Court House", region: 'New Jersey' }`. No `lat` or `lon`: MG 6.7 does not cover Monmouth |
| `role` | `{ title: 'A water carrier with the guns (composite)', sex: 'choice', side: 'patriot', outfit: 'camp-water-carrier', loadout: ['water-bucket', 'dipper'], rounds: 0 }`. **No weapon**: `rounds: 0` and no firearm in the loadout keep the role weaponless (section 14, item 2). The outfit and item ids are proposals (section 8; the dress is a UC gap, G). **`sex: 'choice'`**: the sheet says the role is open to women; the art maps one outfit id to a man's and a woman's version (summer linen, no uniform) |
| `targetMinutes` | `[10, 13]` |
| `map` | `pack: 'set-07-delaware'`, `terrain: 'set-07-delaware-m4'` (ADR 0012 S-50: the crop number is the level builder's to confirm; M15 has m1 and m2, M18 m3), `sizeMeters: [900, 900]` (0.81 km2), `spawn: { position: (-266, 0, -10), headingDeg: 90 }`; zones, markers and paths in 1.1 and 1.2 |
| `stages`, `segments` | None. One map, one role |
| `environment` | `{ startHour: 13.25, weather: 'clear', season: 'summer' }`, no `timeScale`. Time moves by `setEnvironment` (section 12.2). `weather: 'clear'` is the nearest value; the heat haze and the thick air are an art and VFX ask (section 14, item 4) |
| `intro` | `{ cutscene: 'c-intro', seconds: 60 }` |
| Location set | #7 Delaware Valley (S9), a new Monmouth summer window `m4` (OUT section 4: "a Monmouth summer field window (new)"; 0.8 km2 in OUT, 0.81 here). Fences and woodlot meshes are shared with Trenton and Valley Forge; foliage and soil are new (MM Game use notes) |
| Sensitivity tier | C (OUT). **B for the Stockbridge caption** (NN 4.1): sections 9 and 9.1 |

### Weather, light, moon and season (research basis: MM "Weather, moon and light")

- **Heat.** ABT ("In the Heat of the Moment", MM [2]) says the day "dawned sweltering", made worse by thunderstorms the night before, and gives "the scorching 96-degree heat". The Continental Line (MM [17]) says 96. American Heritage (1976) says "the hundred-degree heat"; HistoryNet "exceeded 100 degrees"; the Warfare History Network "well into the 90s". **No source cites an instrument reading** (MM Uncertain row 4). The intro says 96 and names the Trust; the limits give the other four. The sheet's "near 100" is popular shorthand, and the card does not print it.
- **Washington's report (1 July 1778).** "Rainy and excessive hot Weather" before the battle; "the extreme heat of the Weather" made pursuit impractical; the British retreat was through "a deep, sandy Country almost entire destitute of Water". Read from a HistoryCentral transcript with OCR slips (MM [12]), so no caption quotes it.
- **Sun (G).** About 73 degrees above the horizon at noon, still high at the start (13.25), slanting from about 5:00, sunset about 7:33 p.m. local mean time (MM, computed). The end card is lit for sunset (hour 19.3), as the sheet says.
- **Moon (G).** A thin waxing crescent about 14 percent lit that sets two to three hours after sunset (MM, rough). No moon is shown; the British night march is a card line.
- **Ground and growth.** Deep sandy roads and dust; cornfield, apple orchard (the Parsonage), cider orchard (the Sutphin farm), rail fences, pine woods and a morass with a wooden bridge (MM Terrain). "Fruit trees and pumpkins" is HistoryNet's phrase (MM [15]).
- **Wet powder.** None. The thunderstorms were the night before; no gun misfires from damp in this mission, and the player has no firearm.

---

## 1.1 Map geography for the level team (all G)

**Crop.** One window of 900 m east to west by 900 m north to south (0.81 km2). West to east, as MM gives the order (MM Terrain): the pines and the ammunition wagons, the spring, **Perrine's ridge** with the gun line, **the West Morass** with its wooden bridge, **the rise** where Washington met Lee, **the Hedgerow** and its rail fences, and the British lines beyond the east edge. Comb's Hill is off to the south (Greene's four guns), the Parsonage and orchard and the Tennent Meeting House (the field hospital) to the north. The British guns are off-map to the east (a British officer's letter puts the duel at about 600 yards, the Warfare History Network at about 1,000; the script uses neither as a number, MM Uncertain row 15): their fire is sound, smoke and shot landing in the ground.

**Distances folded and invented (flagged).** MM gives no distance, height or slope (MM Gaps): the ridge to the bridge (about 110 m), the bridge to the rise (about 100 m) and the rise to the Hedgerow (about 120 m) are the game's. The crop is much tighter than the field (the real battle spread over several miles; the Hedgerow is "across the morass" from the ridge, and the Parsonage fight was a mile or more away). **No named gun stands on a named hill**: no source puts a particular company or gun on Perrine's ridge, and HistoryNet's tradition puts Hays's gun on Comb's Hill while ABT puts Knox on the ridge (MM Uncertain rows 23, 24).

| Place | Centre or line (x, z) | Note |
| ----- | --------------------- | ---- |
| The spring behind the ridge | (-266, -10) | `z-spring` r 6. ABT's "possible origin" of the water story (MM [3]); a spring behind the ridge is the tradition's, so it is a G placement |
| Perrine's ridge, the gun line | crest at x = -222; guns at (-222, 15), (-221, -45), (-220, 75) | `z-ridge` box (-225, 10), size 60 by 200. Three six-pounders shown of "about a dozen" (MM Uncertain row 13). Guns face east |
| The player's crew | (-226, 15) | `z-crew` r 9; the neighbouring crew `z-crew2` (-225, -45) r 9 |
| The wounded, laid in the shade behind the ridge | (-262, 25) | `z-wounded-lay` r 8 (G: men from the morning's fight and from the heat) |
| The aid station | (-275, -40) | `z-aid` r 9. G; the field hospital was the Tennent Meeting House and Parsonage (MM [2][16]), off-map to the north |
| The ammunition wagons | (-262, 62) | `z-wagons` r 10 (G) |
| The pine woods behind | box (-380, -60), size 120 by 260 | The stragglers' shade. `z-shade` r 14 at (-345, 15) on the woods edge |
| The West Morass | box (-110, 0), size 80 by 420 | `z-morass`. "The Spotswood Middle Brook boggy ravine" (MM [2][16][17]) |
| The wooden bridge | box (-110, -10), size 30 by 8 | `z-bridge`. The road from the east crosses here; the Hedgerow men fall back over it and the British charge it |
| The rise where Washington met Lee | circle (-10, -30), r 22 | `z-knoll`. "A rise west of the Hedgerow" (MM Uncertain row 8); JAR calls it Oswald's Knoll. About 215 m from the ridge: two riders and a crowd are figures, not faces |
| The Hedgerow and rail fences | box (105, -30), size 14 by 200 | `z-hedgerow`. Where Varnum's brigade and Livingston's battalion stand |
| Comb's Hill (Greene's four guns, Virginians) | circle (-70, 320), r 35 | `z-combs`, a backdrop 330 m south: guns firing along the British line about three o'clock |
| The Parsonage, apple orchard and Tennent Meeting House | circle (170, -330), r 45; meeting house (-40, -370) | Backdrop. Wayne's fight ends here (told, not shown) |
| The Sutphin cider orchard | circle (300, 90), r 45 | Backdrop. The swale behind it pinned the 42nd (MM [2]); not used in play |
| The cornfield | box (230, 200), size 140 by 120 | Backdrop. The British marched through a cornfield (MM [15]) |
| The British lines (off-map) | x greater than 450 | Guns and the grenadiers' start; the charge enters at (210, -20) |

### 1.2 Zones, markers and paths (suggested ids)

**Zones.** `z-start` circle (-266, -10) r 6 (the same as `z-spring`, spawn); `z-spring`; `z-ridge`; `z-crew`; `z-crew2`; `z-wounded-lay`; `z-aid`; `z-wagons`; `z-shade`; `z-morass`; `z-bridge`; `z-knoll`; `z-hedgerow`; `z-combs`; `z-front-of-guns` box (-190, 10), size 20 by 200 (a no-go line; the player turns back at the guns); `z-road-behind` circle (-300, -10) r 10 (where the man falls).

**Markers.** `m-spring`, `m-crew`, `m-crew2`, `m-wounded`, `m-gunner` (-222, -38), `m-aid`, `m-heat` (-300, -10), `m-shade`, `m-wagons`, `m-knoll`, `m-bridge` (-85, -10), `m-combs`, `m-hays` (-245, -25).

**Paths.** `p-retreat` (Lee's men cross the bridge going west): (160, -50), (60, -35), (-10, -30), (-80, -15), (-110, -10), (-150, -5), (-200, -10), (-300, -12), (-390, -25). `p-fall-back` (the Hedgerow men fall back over the bridge past the ridge): (95, -40), (30, -25), (-80, -12), (-110, -10), (-160, -8), (-205, -12), (-320, -20). `p-brit-withdraw` (the broken charge): (-60, -12), (40, -20), (140, -20), (240, -20). `p-hays` (loop): (-266, -5), (-240, -25), (-226, -42).

**Sound ids (proposals for `MissionRegistries.sounds`, ADR 0012 S-15).** New: `snd-cannon-duel` (distant British and American guns, a rolling loop), `snd-canister`, `snd-rail-splinter`, `snd-water-fill`, `snd-water-pour`. Reused: `snd-field-gun` (M15's rename of `snd-guns-percy`), `snd-shot-distant`, `snd-volley-regulars`. **No music through the guns** (`music.md`). No cicadas or birdsong: no source mentions them (G).

---
﻿## 2. Beat sheet and length

### 2.1 Length budget (design estimate, to tune in playtest)

Seconds are wall time on a first competent play, with the intro. Fixed beats use the caption lengths in section 6 (`captionDurationMs`, speed 1, rule `max(1.5, 0.6 + 0.06 x characters)`). Choice time is 10 s each. On foot the budget assumes 1.5 m/s (G, as M12). Category: **P** play (counts on the mission clock), **C** cutscene, **Q** choice freeze. There are no cards (no stage or segment). **The cannonade beat is a fixed 280 s window run by timers** (section 13): the player does not make the mission shorter by walking faster, and the mission clock counts the same seconds for every player.

| Beat | Content | Cat | s |
| ---- | ------- | --- | --- |
| 0 | Title card inside; `c-intro` (captions 55.2 s) | C | 60 |
| 1a | The spring: `d-spring` (19.6 s), the first fill, a 47 m walk up to the guns | P | 45 |
| 1b | `c-meeting` (`d-meeting`, captions 32.3 s) | C | 34 |
| N1 | The water | Q | 10 |
| 1c | The N1 result caption (about 5 s), then `t-cannon` (6 s after `crew`, 5 s after `wounded`, 4 s on the hesitation) and the guns open | P | 8 |
| 2 | The cannonade, 280 s of timed events and trips: `d-cannon` (26.3 s), the wounded gunner (`d-gunner` 10.5 s, `d-aid` 9.0 s), `d-hays` (10.3 s), the man down with the heat (`d-heat` 16.6 s, `d-heat-safe` 14.0 s), word to the wagons (`d-word` 8.2 s, `d-word-wagon` 4.4 s, `d-word-back` 2.4 s), `d-greene` (8.6 s), `d-thirst` (4.2 s, only if needed), and the water trips | P | 280 |
| 3a | The Hedgerow gives way: `d-fall` (16.9 s) | P | 17 |
| N2 | When the infantry fall back | Q | 10 |
| 3b | The charge: `t-charge` 12 s, then 22 s to the canister (`d-charge` 13.5 s runs inside) | P | 34 |
| 3c | Canister at the bridge: `d-canister` (11.6 s) | P | 12 |
| N3 | After the break | Q | 10 |
| 3d | `t-break` runs 25 s while the crew serves the gun | P | 25 |
| 3e | The British break off: `d-break` (19.5 s) and the stand-down | P | 20 |
| 4a | `c-end` (`d-end`, captions 60.9 s) | C | 63 |
| 4b | `c-company` (`d-company`, captions 37.6 s), the Stockbridge caption | C | 40 |
| | **Total** | | **668 s = 11 min 8 s** |

By category: play 441 s (the spring and the arrival 53, the cannonade 280, the break and the evening 108), cutscene 197 s (`c-intro` 60, `c-meeting` 34, `c-end` 63, `c-company` 40; the what-if cutscene is a branch), choices 30 s. Cutscenes and choice freezes hold the clock (S-5).

**Mission clock (S-5).** `elapsedSeconds` counts play only: about **441 s (7 min 21 s)** for every first run (the timers set the pace); a replay that skips the intro is about 10 min of wall time. The 8-minute floor (ADR 0011 R-B, S-22) is a wall-time floor measured on a first play with the intro: met with a margin (11 min 8 s). **The mission clock sits under 8 minutes** (a water carrier's afternoon is short in the play seconds): the sheet's band is the wall time of 10 to 13, which this meets. If the architect wants the clock at 8 minutes, lengthen the window in 2.3 (section 16, Q3).

**Compression.** The real afternoon ran from about 1:15 to between 5 and 6 pm, about four hours, with a duel of about two and a half hours (MM Timeline; Dearborn). The game shows it in three jumps of the light: 13.25 at the start, 14.0 when the guns open, 15.0 at Greene's guns, 16.3 when the Hedgerow gives way, 17.6 at the break and 19.3 for the end card (section 12.2). The hours in between are told by the narrator and by the intro.

### 2.2 Beats in one line each

1. **Intro.** The British leave Philadelphia, Washington follows, Steuben's winter, the heat, Lee's advance and its retreat, Knox's guns going into line, the role.
2. **The spring (Beat 1a).** The player fills a bucket, hears of the retreating army, and walks up to the ridge.
3. **The meeting (Beat 1b).** From the ridge the player sees Washington and Lee as a silent two-shot on the rise, with the two attested accounts as captions; Knox's guns open (**N1**).
4. **The cannonade (Beat 2).** Water trips to the crew, the wounded and the shade, under counter-battery fire and in the heat. Three optional tasks arrive on timers: a wounded gunner, a man down with the heat, a run to the wagons. A silent woman with a pail passes (the tradition, labelled). Greene's guns open from the south at about three.
5. **The Hedgerow gives way (Beat 3a).** The infantry fall back over the bridge past the ridge (**N2**).
6. **The charge.** The British Guards and Grenadiers come for the bridge and meet canister (scripted losses at 110 m). A gunner goes down with the heat (**N3**).
7. **The break (Beat 3d and 3e).** The attack ends; Wayne's fight at the Parsonage is told. The crew stands easy.
8. **The close.** The night march, the heat toll and its limits, Solomon Parsons, Lee's court-martial, Martin's unnamed woman and Mary Hays, the Black soldiers of the brigades; then the Stockbridge caption.

### 2.3 Tuning notes

- **Window length.** `t-hedgerow` is 280 s. With three optional tasks (about 55, 100 and 90 s including walking) and two free deliveries (the wounded gunner at the aid station and the man in the shade count as deliveries when the bucket is full), a first competent run can reach 4 deliveries and all three optionals in about 355 s of the 378 s between `tr-cannon` and `tr-break`: S is possible and tight. The thresholds 2 and 4 on `o-water-a` and `o-water-b` and the 180 s thirst clock are G for playtest.
- **Thirst.** A trip to the spring and back is about 80 s, so a player who keeps working fills every 80 to 120 s and never sees the warning. The warning and the faint are for the player who stops (hoarding, sheltering, standing at the guns).

---

## 3. Intro, objectives, fail conditions, checkpoints

### 3.1 Intro (`c-intro`, 60 s, `intro.seconds` = 60)

| Shot | s | Camera | Content | Captions (`d-intro`) |
| ---- | - | ------ | ------- | ------------------- |
| 0 | 4 | Black, then the title card | PERRINE'S RIDGE, MONMOUTH COURT HOUSE, NEW JERSEY, 28 JUNE 1778 / About a quarter past one. Role line: *You carry water for a gun crew.* | |
| 1 | 21 | A long sandy road across rolling ground in a heat haze, a baggage column and a marching line far off, men in wool | The British column on the road to New York and the Continentals behind it; no face is held | i01, i02 |
| 2 | 19 | A ridge of cannon, a marsh below it, a rise across the marsh, riders | The ground the fight will use: gun line, morass, bridge, rise. Heat shimmer over the sand | i03, i04 |
| 3 | 9 | A line of men walking west on a road, coats open, hats in hand | Lee's men coming back; no face is held | i05 |
| 4 | 7 | The ridge, the guns going into line, a spring in the trees behind | Cut to play at `z-start` | i06 |

Control passes at `z-start` at about a quarter past one. Objective on screen: *Reach the guns on Perrine's ridge.* The intro's captions run 55.2 s inside 60 s, starting at about 4 s.

Why these lines: the departure on 18 June and the move to New York (MM [19][20]), Valley Forge on the 19th (Warfare History Network; a search summary of an NPS page, MM Timeline, **S for the NPS**), Steuben's winter drill (ABT: the army "had trained at Valley Forge over the winter", MM [1]; Steuben by name from `valley-forge.md`), the heat (ABT, 96 degrees; no instrument reading, MM Uncertain row 4), Lee's advance of about 5,000 (Washington's report, MM Uncertain row 3), Scott's withdrawal without orders (ABT Lee article, MM [4]). Washington's meeting is **not** played in the intro: the player sees it from the ridge at `c-meeting`.

### 3.2 Objectives

Zone ids are suggestions. "Complete when" uses only schema conditions. HUD wording is short, one line. `primaryTotal` is 4 and `optionalTotal` is 3.

**Primary**

| Id | HUD line | Map location | Complete when | Fail when |
| -- | -------- | ------------ | ------------- | --------- |
| `o-reach` (initially active) | Reach the guns on Perrine's ridge | `z-ridge` | Player in `z-ridge` | none |
| `o-water-a` (active from `tr-cannon`) | Water the crew: first round | `m-crew` | `flagAtLeast` `water-trips` 2 | none |
| `o-water-b` (active from `tr-cannon`) | Keep the crews supplied | `m-crew` | `flagAtLeast` `water-trips` 4 | none |
| `o-guns` (active from `tr-cannon`) | Stay with the crew until the British break off | `m-crew` | Flag `british-break` true | none |

The sheet's one primary ("keep a gun crew supplied with water from about 1:15 pm until the British break off") is `o-water-a`, `o-water-b` and `o-guns`; `o-reach` is the arrival (Changes 3).

**Optional**

| Id | HUD line | Location | Complete when | Notes |
| -- | -------- | -------- | ------------- | ----- |
| `o-gunner` | Help the wounded gunner to the aid station | `m-gunner` | Flag `gunner-helped` | Starts at `tr-wound`. Interact; assisted walk (S-20). The sheet's "help a wounded gunner". A composite (G) |
| `o-heat` | Get the man down with the heat into the shade | `m-heat` | Flag `heat-helped` | Starts at `tr-heat`. Interact; assisted walk. The sheet's "tend a man down with the heat" (stragglers were taken into the woods to cool, MM [18]). A composite (G) |
| `o-word` | Take word to the wagons and back | `m-wagons` | all of: flag `word-given`, player in `z-crew` | Starts at `tr-word`. The sheet's "carry word to the rear" (Changes 5). No source describes a message (G) |

### 3.3 Fail conditions (`failConditions`)

| Id | `when` | Outcome | Message |
| -- | ------ | ------- | ------- |
| `fc-killed` | player dead | `o-fail-killed` | You fell at Monmouth. Most counts put American losses between about 280 and 370. |
| `fc-heat` | all of: flag `thirsty` true, timer `t-faint` elapsed | `o-fail-heat` | You went down with the heat. Men on both sides did, and no one counted them all. Solomon Parsons was left for dead on this field and found alive at dusk. |
| what-if | N3 `place` | `o-wi-sponge` | Section 5 |

Story difficulty: `fc-killed` becomes a knock-down and recovery (ADR 0003, LC G6); `fc-heat` becomes a faint and a drink (the player wakes at the spring with `thirsty` cleared and the clock reset). **Player exposure** is an engine tuning target for E-11, not data (S-18); targets are in 7.5. **Not a fail, on purpose:** hoarding the water, sheltering, leaving the guns (the lieutenant turns the player back), a wounded man left behind, a dropped bucket. Nobody can die from a player branch except the player: the British and the gun crews are scripted.

**The thirst device.** `tr-fill` (every fill at the spring) resets `t-thirst` to 180 s and cancels `t-faint`. `tr-thirst` (a `repeat` trigger: 180 s with no fill) sets `thirsty` true, plays `d-thirst` and starts `t-faint` 50 s. The player who has not filled when `t-faint` elapses fails. All values are G. If the engine adds a heat meter (section 14, item 3), `fc-heat` and the clock are removed and the meter drives the faint.

### 3.4 Checkpoints (auto)

| Id | After | Restores |
| -- | ----- | -------- |
| `cp-start` | The intro | The spring, the bucket empty |
| `cp-guns` | N1 resolved (`tr-cannon`) | The ridge, the crew at the gun, 14:00 |
| `cp-line` | N2 resolved (`tr-charge`) | The ridge, the infantry falling back, 16.3 |
| `cp-evening` | N3 resolved (set in each N3 option except `place`, and in the hesitate result) | The ridge, the British falling back, 17.6 |

---

## 4. Choice nodes (three)

Rules for all nodes: bullet-time freeze, 15 s default timer (Settings can change it), one **hesitate** result per node that fires on timeout. Each option lists its **tone** (H, N, B, G as in the legend), what happens **inside this mission only** (the `do` actions) and a **gradeWeight** in the schema's -1 to +1 scale. A *what-if* ends the mission as a discovered branch and carries no grade. No choice changes M20. Card labels are 60 characters or fewer. `historical: true` marks what the record shows happening, not what scores best. Every node's options and hesitate result also end with `setFlag nX-done true`. **Every node is a design frame**; the Source line of each node says what the record supports and the History Notes say which parts are design. Validator note: N1 and N3 carry no `historical` option (no source says who watered whom, or who served the gun), so each draws the "no option is marked historical" warning, accepted as M12's was (S-55).

### N1. The water (`n-water`, Beat 1b, speaker `lt-art`)

**Trigger:** `d-meeting` done (the guns are about to open; the player holds a full bucket). **Source:** no source says which came first, the guns or the wounded. Both needs are documented: men falling from heat on both sides (MM [2][5][18]) and a field hospital at the Tennent Meeting House (MM [2][16]). The sheet's two heroic options stay; the bad option is new (Changes 1).

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `crew` "Carry the bucket to the gun crew first" | **H** | Heroic | `d-n1-crew` | `setFlag first-crew true`; `setFlag n1-done true`; `showMarker m-crew`; `startTimer t-cannon 6` | +1 |
| 2 | `wounded` "Carry the bucket to the wounded first" | **H** | Heroic | `d-n1-wounded` | `setFlag first-wounded true`; `setFlag n1-done true`; `showMarker m-wounded`; `startTimer t-cannon 5` | +1 |
| 3 | `shelter` "Take cover behind the ridge until the fire eases" | **N** | Neutral | `d-n1-shelter` | `setFlag sheltered true`; `setFlag n1-done true`; `startTimer t-cannon 9` | 0 |
| 4 | `hoard` "Drink your fill and wait in the shade" | **B, G** | Dark | `d-n1-hoard` | `setFlag hoarded true`; `setFlag bucket-full false`; `setFlag n1-done true`; `startTimer t-cannon 9` | -0.75 |
| Hesitate | (timer) | | Neutral-bad | `d-n1-hesitate` | `setFlag n1-done true`; `startTimer t-cannon 4` | -0.25 |

**What the first choice does.** It moves a marker and fixes the caption; **deliveries are accepted at every zone from `n1-done` on**, so "crew first" and "wounded first" are scored the same (+1) and only the narrator's line differs. `shelter` and `hoard` lose six seconds of the cannonade's start, which the 280 s window absorbs (they shorten nothing; `t-cannon` only delays the timers that follow it).

### N2. When the infantry fall back (`n-line`, Beat 3a, speaker `lt-art`)

**Trigger:** `d-fall` done. **Source:** the ridge guns held, and it was the Hedgerow men who fell back late in the afternoon (ABT, Continental Line, MM [2][17]). The record supports `stay` (`historical: true`). No source says a ridge crew limbered up, fell back or left (Changes 2); `fallback` and `leave` are design options.

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `stay` "Stay at the guns with the crew" | **H** | **Historical**, heroic | `d-n2-stay` | `setFlag stayed true`; `setFlag n2-done true`; `startTimer t-charge 12` | +1 |
| 2 | `fallback` "Step back behind the ridge with the infantry" | **N** | Neutral | `d-n2-fallback` | `setFlag stepped-back true`; `setFlag n2-done true`; `startTimer t-charge 14` (the player stands about 30 m behind the ridge until the lieutenant calls; no one is hurt) | 0 |
| 3 | `leave` "Leave the field with the stragglers" | **B, G** | Dark | `d-n2-leave` | `setFlag left-guns true`; `setFlag n2-done true`; `startTimer t-charge 16` (the lieutenant turns the player back at the pines; no one is hurt) | -0.75 |
| Hesitate | (timer) | | Neutral-bad | `d-n2-hesitate` | As option 2 | -0.25 |

### N3. After the charge breaks (`n-sponge`, Beat 3c, speaker `lt-art`)

**Trigger:** `d-canister` done (`gunner-b` has gone down with the heat). **Source:** Martin's unnamed woman stayed at a gun throughout (published 1830; MM [3][11][25]); the tradition says a woman took her husband's place at the gun, and the first printed link to Mary Hays is about 1856 (JAR, MM [10]). Heat dropped men on both sides (MM [2][12][13]). The three non-legend options are design frames. The legend is a what-if and is never scored.

| # | Card | Sheet | Tone | Caption on pick | Actions | gradeWeight |
| - | ---- | ----- | ---- | --------------- | ------- | ----------- |
| 1 | `water` "Keep to the water: pour for him and the crew" | **H** | Heroic | `d-n3-water` | `setFlag kept-water true`; `setFlag n3-done true`; `checkpoint cp-evening`; `startTimer t-break 25` | +1 |
| 2 | `vent` "Hand the vent man his pick and pail while the crew loads" | **N** | Neutral | `d-n3-vent` | `setFlag helped-vent true`; `setFlag n3-done true`; `checkpoint cp-evening`; `startTimer t-break 25` | 0 |
| 3 | `shade` "Take a long drink in the shade and let them manage" | **B, G** | Dark | `d-n3-shade` | `setFlag rested true`; `setFlag n3-done true`; `checkpoint cp-evening`; `startTimer t-break 25` | -0.75 |
| 4 | `place` "Take the fallen man's place at the sponge" | **what-if** (the legend) | **Dark, what-if** | (none: the cutscene carries `d-legend`) | `cutscene c-legend`; `endMission o-wi-sponge` | n/a (0; a what-if carries no grade) |
| Hesitate | (timer) | | Neutral-bad | `d-n3-hesitate` | As option 3 (including `checkpoint cp-evening`) | -0.25 |

**Hooks, strongest first:** N3 (the legend offered, labelled and never scored, beside a plain duty), N2 (the one place the record and the design agree: the guns stayed), N1 (the first bucket and the choice a thirsty crew makes plain), with the sheet's trio kept in each.

---

## 5. Outcomes and the end-of-mission summary

Four outcomes, so the branch tracker reads "1 of 4 outcomes discovered" on a first pass. One is a pass, two are fails, one is a what-if. A what-if is recorded as discovered but carries no grade. There is no capped pass: every choice already moves the grade (section 7).

| Id | Kind | Title | How you get it | Summary line (end screen) | `gradeCap` |
| -- | ---- | ----- | -------------- | ------------------------- | ---------- |
| `o-pass-guns` | pass | The Guns Served | The mission reaches `c-company` with the player alive | You carried water to the guns on Perrine's ridge from the first fire until the British broke off. It was about 96 degrees by the Trust's account, and the heat felled men on both sides. Nobody counted them all. | none |
| `o-fail-killed` | fail | Killed at Monmouth | `fc-killed` | You fell at Monmouth. Most counts put American losses between about 280 and 370. | none |
| `o-fail-heat` | fail | Down With the Heat | `fc-heat` | You went down with the heat. Men on both sides did, and no one counted them all. Solomon Parsons was left for dead on this field and found alive at dusk. | none |
| `o-wi-sponge` | what-if | At the Sponge | N3 `place` | You took the sponge. No source puts a water carrier at a gun at Monmouth. The Molly Pitcher story is a tradition, and its evidence comes decades later. | none |

Every outcome is reachable: `o-wi-sponge` by N3 `place`, `o-fail-killed` by `fc-killed`, `o-fail-heat` by `fc-heat`, `o-pass-guns` otherwise.

**One-line choice summaries** (schema `summary` per option; the hesitate results carry their own):

| Option | Summary |
| ------ | ------- |
| N1 `crew` | You carried the first bucket to the gun crew. |
| N1 `wounded` | You carried the first bucket to the wounded. |
| N1 `shelter` | You took cover behind the ridge while the guns opened. |
| N1 `hoard` | You drank your fill first and were sent back to fill another bucket. |
| N1 hesitate | You froze with a full bucket, and the lieutenant sent you to the guns. |
| N2 `stay` | You stayed with the crew while the infantry fell back over the bridge. |
| N2 `fallback` | You stepped back behind the ridge with the infantry. |
| N2 `leave` | You tried to leave with the stragglers and were turned back. |
| N2 hesitate | You stood still while the infantry went past. |
| N3 `water` | You poured for the gunner who went down, and for the crew. |
| N3 `vent` | You handed the vent man what he needed while the crew loaded. |
| N3 `shade` | You rested in the shade while the crew worked. |
| N3 `place` | You took the fallen man's place at the sponge. |
| N3 hesitate | You froze until the lieutenant told you to pour or step aside. |

---
## 6. Caption dialogue

Dialogue is captions only (ADR 0023). Each line has a speaker, an optional `to` (who is being addressed, so the face turns and the lip-sync targets the right head), a tone, a delivery note where it matters, a source tag and a duration. Duration is the engine's rule, `max(1.5, 0.6 + 0.06 x characters)` seconds, so the table values are a floor, not a script for the cut.

**Path column.** M = main path. B = a branch line, heard only if the player picks that option, or an optional task, or a trigger that depends on play.

**Tags.** V = verbatim from a source I or MM opened (the source is named in the line or in the attested table below); S = a quotation reported later or second-hand (Lee's own account of Washington's words, Tilghman's court-martial testimony as JAR reports it); P = paraphrase of a source; I = invented in period register to carry documented events, named as invented in section 10; G = a game frame. No line is tagged G. **No line puts words in the mouth of Washington, Lee, Knox, Greene, Wayne, Dearborn or Mary Hays.** The only words of Washington and Lee are the two attested accounts in `d-meeting`, in the narrator's voice and labelled as Lee's account and as Tilghman's testimony; the "damned poltroon" story and "swore like an angel" are not used (MM Attested words, Uncertain row 9).

**Speakers.** `narrator`, `player`, `lt-art` (a lieutenant of artillery), `gunner-a` (an older gunner, the sponge man), `gunner-b` (a young gunner), `gunner-c` (a gunner who is wounded), `heat-man` (a soldier down with the heat), `surgeon` (a surgeon's mate), `teamster` (at the wagons). `hays`, `washington` and `lee` have no lines. The player's lines are short and carry no sex, so one text serves both choices of the role. No Native speaker has a line.

**Counts.** 71 caption lines; 344.6 s on the main path and 111.8 s more on branches. Tags: P 31, I 34, S 2, V 4. The intro's captions run 55.2 s inside its 60 s; `d-meeting` 32.3 s inside the 34 s cutscene; `d-end` 60.9 s inside 63 s; `d-company` 37.6 s inside 40 s.

#### 0 Intro (cutscene `c-intro`)

**`d-intro`**. Plays in `c-intro`; captions run inside its 60 s. All narrator.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | On 18 June 1778 the British army marched out of Philadelphia for New York, with a baggage train miles long. Washington's army left Valley Forge the next day and followed. | neutral |  | P | 10.8 |
| 2 | M | narrator |  | It had spent the winter at Valley Forge, where Baron von Steuben drilled it. Ten days after the British left, it meets their rear guard near Monmouth Court House. | neutral |  | P | 10.3 |
| 3 | M | narrator |  | Thunderstorms in the night have left the air thick. The American Battlefield Trust puts the afternoon heat at 96 degrees. | neutral |  | P | 7.9 |
| 4 | M | narrator |  | General Charles Lee commands the advance, about 5,000 men by Washington's own report. He has no settled plan, and when the British turn on him his line falls back. | neutral |  | P | 10.4 |
| 5 | M | narrator |  | The Trust writes that Brigadier General Scott began the withdrawal without orders. Washington rides forward to meet the men coming back. | neutral |  | P | 8.8 |
| 6 | M | narrator |  | Behind a marsh, on Perrine's ridge, Knox's guns are going into line. You carry water for one of the crews. | neutral |  | P (role line I) | 7.0 |

#### 1a The spring (play)

**`d-spring`**. Plays at `tr-start`, about a quarter past one. Objective `o-reach`. `gunner-b` stands at the spring.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | gunner-b | player | Drink first, then fill the bucket. The lieutenant has no use for a water carrier who faints. | exhausted |  | I | 6.1 |
| 2 | M | player | gunner-b | How far to the guns? | neutral |  | I | 1.8 |
| 3 | M | gunner-b | player | Up the ridge, sixty steps. Look at the road. That is our army coming back. | neutral |  | I | 5.0 |
| 4 | M | narrator |  | Across the marsh the road is full of men walking west in the heat. They are the men of Lee's advance. | neutral |  | P | 6.7 |

#### 1b The meeting (cutscene `c-meeting`)

**`d-meeting`**. Plays in `c-meeting`, a silent two-shot seen from the ridge. Narrator only: nobody on the rise speaks in a caption. The quoted words are the two attested accounts and are labelled as such.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | At about one o'clock Washington meets the retreating men on a rise east of the marsh. | neutral |  | P | 5.7 |
| 2 | M | narrator |  | Lee wrote in his own defence that Washington asked: "I desire to know, sir, what is the reason, whence arises this disorder and confusion?" | neutral |  | S | 8.9 |
| 3 | M | narrator |  | Washington's aide Tench Tilghman testified at the court-martial that Lee answered only, "Sir? Sir?" | neutral |  | S | 6.5 |
| 4 | M | narrator |  | No sworn account records an oath. The story that Washington cursed Lee first appears in 1824. | neutral |  | P | 6.2 |
| 5 | M | narrator |  | Washington orders the line formed behind the marsh, and Knox's guns open. | neutral |  | P | 5.0 |

#### N1 result: the crew first (`crew`)

**`d-n1-crew`**. Plays on pick. Sets `first-crew`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | lt-art | player | Good. Wet the sponge first, then pass the dipper. A dry bore is a dangerous bore. | determined |  | I | 5.5 |

#### N1 result: the wounded first (`wounded`)

**`d-n1-wounded`**. Plays on pick. Sets `first-wounded`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | The wounded first? Be quick about it. The guns will want you next. | neutral |  | I | 4.6 |

#### N1 result: take cover (`shelter`)

**`d-n1-shelter`**. Plays on pick. Sets `sheltered`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | gunner-a | player | Wait behind the ridge, then. But a full bucket does nobody any good. | neutral |  | I | 4.7 |

#### N1 result: drink your fill and wait (`hoard`)

**`d-n1-hoard`**. Plays on pick. Sets `hoarded`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | That bucket was for the crew, not for you. Fill another and bring it here. | angry |  | I | 5.0 |

#### N1 hesitate

**`d-n1-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | Do not stand there with a full bucket. To the guns. | angry |  | I | 3.7 |

#### 2a The cannonade (play)

**`d-cannon`**. Plays at `tr-cannon`. Objectives `o-water-a`, `o-water-b` and `o-guns` start.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Knox's guns open, and the British answer. The duel will run about two and a half hours. | neutral |  | P | 5.8 |
| 2 | M | narrator |  | Henry Dearborn, an officer of light infantry, wrote in his journal that it was "the finest musick" he ever heard, and added that the balls came "too near". | neutral |  | V | 9.9 |
| 3 | M | narrator |  | The British fuses are cut too long, so many shells burst on the ground. They still wound men with splinters. | neutral |  | P | 7.1 |
| 4 | M | gunner-a | player | Here! The sponge man's mouth is dust. The bucket! | afraid | shout | I | 3.5 |

#### 2b A wounded gunner (optional, play)

**`d-gunner`**. Plays at `tr-wound`. Starts `o-gunner`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | gunner-c | player | A splinter from the trail. My leg. I cannot stand. | pain |  | I | 3.6 |
| 2 | B | lt-art | player | Get him behind the ridge to the surgeon's mate. I cannot spare a man. | determined |  | I | 4.7 |
| 3 | B | player | gunner-c | Lean on me. It is not far. | warm |  | I | 2.2 |

#### 2b The aid station (optional, play)

**`d-aid`**. Plays when the wounded gunner reaches `z-aid`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | surgeon | player | Set him down in the shade. Anyone who can walk goes on to the meeting house. The rest wait here. | exhausted |  | I | 6.4 |
| 2 | B | gunner-c | player | Thank you. Go back to your bucket. | warm |  | I | 2.6 |

#### 2c A man down with the heat (optional, play)

**`d-heat`**. Plays at `tr-heat`. Starts `o-heat`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | A soldier has dropped on the road behind the ridge. Men on both sides are falling in the heat. | neutral |  | P | 6.2 |
| 2 | B | heat-man | player | No wound. My head is going. I could not take another step. | exhausted |  | I | 4.1 |
| 3 | B | gunner-a | player | Take him to the pines and give him water. They are laying them in the shade all along the road. | determined |  | I | 6.3 |

#### 2c The pines (optional, play)

**`d-heat-safe`**. Plays when the man reaches `z-shade`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | narrator |  | The Encyclopedia of the American Revolution says stragglers were taken into the woods to cool, and that some of the missing Americans likely died of heat and were buried there. | neutral |  | P | 11.2 |
| 2 | B | heat-man | player | Thank you. I will be on my feet soon. | warm |  | I | 2.8 |

#### 2d A woman with a pail (play)

**`d-hays`**. Plays at `tr-hays`. `hays` walks between the spring and the next gun. She does not speak.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | A woman from the artillery's camp carries water to the next gun. Tradition says she is Mary Hays. The record puts a woman at a gun at Monmouth, but gives no name. | neutral |  | P | 10.3 |

#### 2e Word to the wagons (optional, play)

**`d-word`**. Plays at `tr-word`. Starts `o-word`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | The cartridges are running low. Go to the wagons behind the ridge and tell the sergeant to send more. Then come straight back. | determined |  | I | 8.2 |

#### 2e At the wagons (optional, play)

**`d-word-wagon`**. Plays when the player enters `z-wagons` with `o-word` active.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | teamster | player | More boxes for the lieutenant? Tell him they are coming up now. | neutral |  | I | 4.4 |

#### 2e Back at the gun (optional, play)

**`d-word-back`**. Plays when `o-word` completes.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | Good. Now back to your bucket. | warm |  | I | 2.4 |

#### 2f Comb's Hill (play)

**`d-greene`**. Plays at `tr-greene`, about three o'clock.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | About three o'clock General Greene puts Virginia troops and four guns on Comb's Hill, to the south. Their fire rakes the British line. | neutral |  | P | 8.6 |

#### Thirst warning (play)

**`d-thirst`**. Plays at `tr-thirst`, when 180 s have passed since the player last filled at the spring. The faint (fail) follows 50 s later if the player has not filled.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | gunner-a | player | You are swaying. Go and drink at the spring before you drop. | afraid |  | I | 4.2 |

#### 3a The Hedgerow gives way (play)

**`d-fall`**. Plays at `tr-hedgerow`, late in the afternoon. Then N2.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | Late in the afternoon the Hedgerow gives way. Varnum's brigade and Livingston's battalion have held it while British shot splintered the rail fences. Now they fall back across the bridge. | neutral |  | P | 11.8 |
| 2 | M | lt-art | gunner-a | The infantry are coming back over the bridge. The guns stay where they are. | determined |  | I | 5.1 |

#### N2 result: stay (`stay`)

**`d-n2-stay`**. Plays on pick. Sets `stayed`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | lt-art | player | Then fill and bring. They will come for the bridge, and we will give them canister. | determined |  | I | 5.6 |

#### N2 result: step back (`fallback`)

**`d-n2-fallback`**. Plays on pick. Sets `stepped-back`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | Behind the ridge, then, but keep the bucket full. I will call when I need you. | neutral |  | I | 5.3 |

#### N2 result: leave (`leave`)

**`d-n2-leave`**. Plays on pick. Sets `left-guns`. Nobody is hurt; the player is turned back.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | Where are you going? The woods are full of men who did the same. Come back here. | angry | shout | I | 5.4 |

#### N2 hesitate

**`d-n2-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | They are past us. Make up your mind. | angry |  | I | 2.8 |

#### 3b The charge (play)

**`d-charge`**. Plays at `tr-charge`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The British Guards and Grenadiers come on toward the bridge. Lieutenant Hale of a grenadier battalion wrote on 4 July that his men marched five miles over sand in heat with no water. | neutral |  | P | 11.5 |
| 2 | M | lt-art | gunner-a | Canister! Load canister! | determined | shout | I | 2.0 |

#### 3b Canister at the bridge (play)

**`d-canister`**. Plays at `tr-canister`. `gunner-b` goes down with the heat. Then N3.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | At the bridge the British meet American guns, and the charge breaks. | neutral |  | P | 4.7 |
| 2 | M | gunner-a | player | They are going back. Look at them. Look at the state of them. | exhausted |  | I | 4.3 |
| 3 | M | lt-art | player | Gunner down! Water here, quickly! | afraid | shout | I | 2.6 |

#### N3 result: keep to the water (`water`)

**`d-n3-water`**. Plays on pick. Sets `kept-water`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | lt-art | player | Pour for him, then the rest. Small sips, all of you. | determined |  | I | 3.7 |

#### N3 result: help clear the vent (`vent`)

**`d-n3-vent`**. Plays on pick. Sets `helped-vent`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | Keep the pail by the wheel and stay clear of the muzzle. Pass what the vent man asks for. | neutral |  | I | 5.9 |

#### N3 result: a long drink in the shade (`shade`)

**`d-n3-shade`**. Plays on pick. Sets `rested`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | gunner-a | player | Rest, then. We will manage without you. | contempt |  | I | 2.9 |

#### N3 hesitate

**`d-n3-hesitate`**. Plays on timeout.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | B | lt-art | player | Pour for him or step aside. | angry |  | I | 2.2 |

#### 3c The British break off (play)

**`d-break`**. Plays at `tr-break`, between five and six o'clock. `o-guns` completes.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | By five or six the British assault is spent. To the north, Wayne's Pennsylvanians push them back to the Parsonage. | neutral |  | P | 7.4 |
| 2 | M | narrator |  | Wayne wants to press on. Washington, the Trust writes, believes his men are "beat out and with heat and fatigue". | neutral |  | V | 7.4 |
| 3 | M | lt-art | player | Stand easy. They have stopped. Water for the crews, and last for you. | exhausted |  | I | 4.7 |

#### 4 End (cutscene `c-end`)

**`d-end`**. Plays in `c-end`, narrator only, over the field at evening. No face is held.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | That night the British slip away toward Sandy Hook. Washington had wanted to fight again in the morning. | neutral |  | P | 6.8 |
| 2 | M | narrator |  | Nobody counted all the men the heat killed. Clinton's report counts 59 British dead of fatigue. Washington buried 249 British dead, and the sources do not say how many of them died of heat. | neutral |  | P | 11.9 |
| 3 | M | narrator |  | Solomon Parsons, left for dead in the heat, was found alive by American pickets at dusk. | neutral |  | P | 5.9 |
| 4 | M | narrator |  | Lee asked for a court-martial. He was found guilty on all three charges and suspended for a year, and never led troops in battle again. | neutral |  | P | 8.7 |
| 5 | M | narrator |  | Private Joseph Plumb Martin wrote fifty years later of a woman at a gun. He did not name her. | neutral |  | P | 6.2 |
| 6 | M | narrator |  | Pennsylvania granted Mary Hays McCauley $40 a year in 1822 for services. The name Molly Pitcher was tied to her about 1856. What she did at Monmouth is tradition. | neutral |  | P | 10.3 |
| 7 | M | narrator |  | The National Park Service says more than 700 Black soldiers were reported in the brigades that fought here. No source this game opened names one at Monmouth, so none is named. | neutral |  | P | 11.1 |

#### 5 The Stockbridge caption (cutscene `c-company`, Tier B)

**`d-company`**. Plays in `c-company`, right after `c-end`. Narrator only: no Native person speaks, and no Native figure is on screen. Section 9.1 maps every claim to its source and CREDITS row.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | The Stockbridge-Munsee Community's own history timeline lists "Stockbridge Indian companies" serving in the Siege of Boston, the Saratoga campaign and the Battle of Kingsbridge. It does not mention Monmouth. | neutral |  | V | 13.0 |
| 2 | M | narrator |  | The American Battlefield Trust writes that the Stockbridge Company "joined Washington's army at Valley Forge" and "fought at the Battle of Monmouth". | neutral |  | V | 9.5 |
| 3 | M | narrator |  | The Trust gives no date, role, number or name for Monmouth, and no other source this game opened says more. So no Stockbridge soldier appears on the field. | neutral |  | P | 9.9 |
| 4 | M | narrator |  | The Stockbridge-Munsee Community, Band of Mohican Indians, is present today. | neutral |  | P | 5.2 |

#### What-if (`c-legend`)

**`d-legend`**. Plays in `c-legend`, after N3 `place`.

| # | Path | Speaker | To | Line | Tone | Delivery | Tag | s |
| - | ---- | ------- | -- | ---- | ---- | -------- | --- | - |
| 1 | M | narrator |  | You take the sponge. No source puts a water carrier at a gun at Monmouth, and none names one. | neutral |  | P | 6.2 |
| 2 | M | narrator |  | The Molly Pitcher tradition says a woman took her husband's place at his gun. It is a tradition: the earliest printed link to Mary Hays is about 1856. The game does not score it. | neutral |  | P | 11.3 |

### Lines that carry `attested` (schema `CaptionLine.attested`, a title and an address)

| Line | Source title | Address | Note |
| ---- | ------------ | ------- | ---- |
| `d-meeting` 2 (Lee's account) | American Battlefield Trust, "Major General Charles Lee and the Battle of Monmouth" | https://www.battlefields.org/learn/articles/major-general-charles-lee-and-battle-monmouth | **S.** Lee wrote it in his own defence, so he has an interest (MM Attested words). MM did not re-open the court-martial text |
| `d-meeting` 3 (Tilghman's "Sir? Sir?") | Journal of the American Revolution, "George Washington Confronts Charles Lee" (October 2024) | https://allthingsliberty.com/2024/10/george-washington-confronts-charles-lee-fresh-insights-into-the-mammoth-moment-at-monmouth/ | **S.** Court-martial testimony as JAR reports it; JAR calls it the most credible account, which the caption does not say |
| `d-cannon` 2 (Dearborn) | American Battlefield Trust, primary source, Henry Dearborn, journal, "The Plains Near Monmouth Court House" | https://battlefields.org/learn/primary-sources/henry-dearborn-plains-near-monmouth-court-house | **V** as ABT prints it ("the finest musick", "too near") |
| `d-break` 2 (Washington on his men) | American Battlefield Trust, "Monmouth Battle Facts and Summary" | https://www.battlefields.org/learn/revolutionary-war/battles/monmouth | **V** as ABT quotes it ("beat out and with heat and fatigue") |
| `d-company` 1 (the Community's timeline) | Stockbridge-Munsee Community, tribal history timeline (published by the Community) | https://mohican-nsn.gov/tribal-history-timeline/ | **V**, opened 2026-12-08 (W2). The Community's own words, quoted; the nation's page, not an institution's |
| `d-company` 2 (the Trust) | American Battlefield Trust, "The Stockbridge Company" | https://www.battlefields.org/learn/articles/stockbridge-company | **V**, opened 2026-12-08 (W1). Institutional, not nation-run |


---

## 7. Grading rubric (S to D)

Pass outcomes only; fails and what-ifs get no grade (ADR 0003 item 5). Every number is something the engine already counts or that one flag supplies. Checked against `src/missions/grading.ts` (`metricValue`, `computeScore`, `scoreToGrade`).

### 7.1 Metrics and weights

| Metric (schema) | Weight | What it measures | Engine input |
| --------------- | ------ | ---------------- | ------------ |
| `objectives` | 35 | Primary objectives done, out of 4 (`o-reach`, `o-water-a`, `o-water-b`, `o-guns`) | `primaryDone / primaryTotal`. This is where **crews watered** and **ground held** reach the grade: `o-water-a` and `o-water-b` are the two delivery milestones (2 and 4), `o-guns` is staying at the crew until the break |
| `optional` | 30 | `o-gunner`, `o-heat`, `o-word`, out of 3 | `optionalDone / optionalTotal`. **Wounded helped** is `o-gunner` and `o-heat` (the sheet's "wounded helped" and "tend a man down with the heat") |
| `choices` | 35 | Mean of the three nodes' `gradeWeight`, hesitations included | `choiceWeights[]`. This is where **orders kept** is graded: hoarding, sheltering and leaving are the only ways to lose points for the water and the guns |
| `time` | 0 | Not used | Timers set the pace (section 2) |
| `accuracy` | 0 | Not used | The role carries no weapon |
| `stealth` | 0 | Not used | No detection mechanic |
| `casualties` | 0 | Not used | Deaths among the crews and the wounded are scripted `casualty` actions and never count as `losses` (S-16, S-17); nothing in play can kill a crew member, so the metric would always read full and hide the choices |

Weights sum to 100. Thresholds: **S 90, A 75, B 58, C 40, below 40 is D.** The sheet says heat is a state of the player and the grade never counts heat deaths avoided, because no American heat count exists (MM Casualties): **heat is not in any metric.** The thirst clock can fail the mission (3.3) but never moves a score.

```
grading: {
  metrics: [
    { metric: 'objectives', weight: 35 }, { metric: 'optional', weight: 30 },
    { metric: 'choices', weight: 35 },
  ],
  thresholds: { S: 90, A: 75, B: 58, C: 40 },
}
```

**How the sheet's inputs reach the grade.** "Crews watered" is `objectives` through `o-water-a` and `o-water-b`. "Wounded helped" is `optional`. "Survival" is the pass itself: a fail has no grade. "Orders kept" is `choices`. The sheet's note that heat is a stamina state, not a score, stands.

### 7.2 Worked examples (formulas as in `grading.ts`, computed by script)

`objectives` = 35 x primary done / 4; `optional` = 30 x done / 3; `choices` value = (mean weight + 1) / 2 times 35; the score is the sum, rounded to one decimal.

| Run | Primary | Optional | Choice weights (N1 to N3) | objectives / optional / choices | Score | Grade |
| --- | ------- | -------- | ------------------------- | ------------------------------- | ----- | ----- |
| Clean: the crew first, stay, keep to the water, everything done | 4 of 4 | 3 of 3 | +1, +1, +1 | 35 / 30 / 35 | 100.0 | **S** |
| All the best choices, one optional missed | 4 of 4 | 2 of 3 | +1, +1, +1 | 35 / 20 / 35 | 90.0 | **S** (the edge) |
| Good: the wounded first (+1), stay (+1), help the vent man (0), one optional missed | 4 of 4 | 2 of 3 | +1, +1, 0 | 35 / 20 / 29.2 | 84.2 | **A** |
| Ordinary: neutral at every node, one delivery milestone missed | 3 of 4 | 2 of 3 | 0, 0, 0 | 26.25 / 20 / 17.5 | 63.8 | **B** |
| Froze at every node, one optional done | 3 of 4 | 1 of 3 | -0.25, -0.25, -0.25 | 26.25 / 10 / 13.1 | 49.4 | **C** |
| Poor conduct: hoarded, tried to leave, rested in the shade, nothing optional | 2 of 4 | 0 of 3 | -0.75, -0.75, -0.75 | 17.5 / 0 / 4.4 | 21.9 | **D** |

All five grades are reachable. A player who plays clean choices and never touches an optional task scores 35 + 0 + 35 = 70.0 (B); a player who does everything and picks neutral at every node scores 35 + 30 + 17.5 = 82.5 (A). **An S needs three of the sheet's inputs at once**, which is the intent: it needs the water delivered, most of the optionals done and the documented course at the nodes.

### 7.3 Outcome caps (schema `gradeCap`)

None. No pass has a cap (section 5).

### 7.4 Counters, flags and engine-owned values

Mission flags: `bucket-full` (set false at `tr-start` for clarity; the runtime reads an unset flag as matching `equals: false`, `runtime-conditions.ts`), `thirsty`, `water-trips` (a number, `addFlag`), `first-crew`, `first-wounded`, `sheltered`, `hoarded`, `n1-done`, `stayed`, `stepped-back`, `left-guns`, `n2-done`, `kept-water`, `helped-vent`, `rested`, `n3-done`, `gunner-carry`, `gunner-helped`, `heat-carry`, `heat-helped`, `word-given`, `british-break`. The flags `first-crew`, `first-wounded`, `sheltered`, `hoarded`, `stayed`, `stepped-back`, `left-guns`, `kept-water`, `helped-vent`, `rested` are informational: the choice condition reads the answer, and the flags exist so the summary lines and cutscenes can branch. Timers: `t-thirst`, `t-faint`, `t-cannon`, `t-wound`, `t-hays`, `t-heat`, `t-word`, `t-greene`, `t-hedgerow`, `t-charge`, `t-canister`, `t-break`. Stats read: none. No engine-owned flag is read. Removed from the data in J-5 (2026-12-16, BT-07), because they were set and never read by a condition, a layout or a test: `first-crew`, `first-wounded`, `sheltered`, `hoarded`, `stepped-back`, `left-guns`, `kept-water`, `helped-vent`, `rested`. The choice record (`choice` conditions, the saved option ids) already holds the same facts, so no behaviour changed. Tables and prose in this script that still name them describe the original design; the data is the source of truth.

### 7.5 Player exposure (design targets for E-11; not expressible in mission data, S-18)

The record: American losses are 63 killed and 219 wounded in Dearborn's journal (282), about 370 in ABT's text (69 dead, 161 wounded, 140 missing), 325 in ABT's sidebar, and 362 in Encyclopedia.com; the totals differ by source and none is printed on a card as a fact (MM Casualties, Uncertain row 6). British shells burst on the ground because the fuses were cut long and wounded with splinters (ABT, MM [2]). Targets (G):

- **The ridge.** British guns are off-map to the east at 550 m or more (MM Uncertain row 15), so counter-battery fire is a sound, a screen shake, smoke and dust, and scripted splinter wounds on NPCs. The player is hit about 1 percent of the time across the mission and dies about 0.5 percent (engine tuning), so `fc-killed` is a rare, unlucky end.
- **The bridge and the morass.** Closed to the player by `z-front-of-guns` (a level-side limit, section 14 item 8). The British charge is stopped at the bridge, 110 m from the ridge, and the grenadiers' `fireAt` 75 m (WT 6.1 row 30) never reaches the guns: no musket threat to the player.
- **Heat.** A thirst clock only (3.3). The sources do not support a heat death count for the Americans (MM), so none is shown.
- **Story:** `fc-killed` becomes a knock-down and recovery; `fc-heat` becomes a faint and a drink.

---

## 8. NPCs, groups, props and mounts

Behaviour names are all in `BEHAVIORS_V1` (`idle`, `goto`, `patrol`, `follow`, `crowd`, `line-hold`, `line-advance`, `column-march`, `retreat`, `scripted`, and the rest of the registry); each argument resolves to a marker, zone or path in section 1.2. Character, outfit, item and mount ids are **proposals** matched to the art and engine registries in the data task (ADR 0012 S-25). `redcoat-grenadier`, `redcoat-gunner`, `civilian-woman-working`, `civilian-farmer`, `cartridge-box`, `cartridge-box-36`, `brown-bess-short`, `bayonet`, `six-pounder` and `horse-officer` exist in `src/missions/data/registries.ts`. **No Native actor, group or role is in this mission, so no `camp` is set** (ADR 0020 decision 10); the Stockbridge caption is narrator-only and section 9.1 says what would apply if a later pass added a figure (it must not). **Face** column: **U** = unique head, **P** = a pool face with the right age and build. No unique head is needed: Washington and Lee are about 215 m off and nobody has a close-up of a historical figure.

### 8.1 Named and composite actors (`actors`)

| id | Name shown | Character, outfit | Side | Spawn (x, z), heading | Start behaviour | Face | Notes |
| -- | ---------- | ----------------- | ---- | --------------------- | --------------- | ---- | ----- |
| `lt-art` | A lieutenant of artillery | `continental-officer` (new; stand-in `redcoat-officer` recolored), summer coat open | patriot | (-229, 22), 90 | `idle` at the gun | P | Composite; **essential**; unarmed. Speaks the three node prompts and most orders. The unit is G: no source puts a named officer or company at this gun (Proctor's company is the tradition's, MM uncertain row 23) |
| `gunner-a` | An older gunner | `continental-private` (new), sleeves rolled | patriot | (-224, 8), 90 | `idle` at the gun | P | Composite; **essential**; unarmed. The sponge man. Speaks `d-cannon`, `d-heat`, `d-thirst`, `d-n1-shelter`, `d-n3-shade`, `d-canister` |
| `gunner-b` | A young gunner | `continental-private` | patriot | (-264, -13), 90 | `idle` at the spring; `goto:m-crew` after the first fill; `casualty wounded` at `tr-canister` (the collapse) | P | Composite; **essential**; unarmed. Speaks `d-spring`. His fall is a heat collapse, not a wound: the animation is a slump and a hand to the head, with no blood in either Blood and Gore setting |
| `gunner-c` | A gunner of the next crew | `continental-private` | patriot | (-222, -38), 90 | `idle` at crew 2; `casualty wounded` at `tr-wound`; `follow:player` on `interact` | P | Composite, invented; **essential** (S-38); not `countsAsLoss`. Speaks `d-gunner`, `d-aid` |
| `heat-man` | A soldier down with the heat | `continental-private`, coat open, hat off | patriot | (-300, -10), 90 | `idle` on the road; `casualty wounded` at `tr-heat` (the collapse); `follow:player` on `interact` | P | Composite, invented; **essential**; unarmed. Sources: soldiers collapsed on both sides, and stragglers were taken into the woods to cool (MM [2][18]). He is not Solomon Parsons |
| `surgeon` | A surgeon's mate | `civilian-artisan` (existing), apron | patriot | (-275, -42), 90 | `idle` | P | Composite; **essential**. Speaks `d-aid`. The aid station is G; the field hospital was the Tennent Meeting House (MM [2][16]) |
| `teamster` | A teamster | `civilian-farmer` (existing) | patriot | (-262, 64), 90 | `idle` at the wagons | P | Composite; **essential**. Speaks `d-word-wagon` |
| `hays` | A woman of the artillery camp | `civilian-woman-working` (existing), summer working dress, a pail | patriot | (-266, -5), 90 | `idle`; `patrol:p-hays` at `tr-hays` | P | `historicalFigure: hays-mary`; **essential**; **no speaking part and no deed beyond a pail**. Not the player, not at the player's gun, no rank, no husband named. The sources place a woman at a gun at Monmouth (Martin, 1830) and the tradition says Hays carried water, in the 1856 son's obituary and later; JAR says no contemporary evidence exists (MM, section "The Molly Pitcher tradition"). Her dress is a UC gap (G) |
| `washington` | General George Washington | `continental-officer`, mounted `horse-officer` | patriot | (-14, -34), 270 | `idle` on the rise | P | `historicalFigure: washington-george`; **essential**; **no speaking part**. A horse and a rider about 215 m off. The tale that his horse died of the heat is P in popular accounts (MM Uncertain row 29) and is not shown |
| `lee` | Maj. Gen. Charles Lee | `continental-officer`, mounted `horse-officer` | patriot | (-6, -24), 90 | `idle` on the rise | P | `historicalFigure: lee-charles`; **essential**; **no speaking part**. No caption puts Lee in a posture of cowardice (MM Game use notes) |

**Not placed on purpose:** Knox, Greene, Stirling, Wayne, Varnum, Livingston, Oswald, Proctor, du Plessis, Scott, Dearborn, Cilley, Lafayette, Steuben, Clinton, Cornwallis, Knyphausen and every named man of the Native nations. They are named in narrator lines and cards only. Lafayette is not in the meeting scene (JAR says he was not there, MM Uncertain row 11); Steuben is a caption line (MM Uncertain row 12). The only Black soldiers the script can show are pool faces in an American infantry group (section 9).

### 8.2 Groups (`groups`)

| id | Unit | Character, outfit | Loadout | Count | Formation | Spawn (x, z), heading | Behaviour and `npc` | Initial |
| -- | ---- | ----------------- | ------- | ----- | --------- | --------------------- | ------------------- | ------- |
| `g-crew1` | The player's gun crew (6 shown) | `continental-private`, sleeves rolled | `six-pounder` (prop) | 6 | crowd | (-224, 15), 90 | `idle`; the gun fires on cue as sound, smoke and a screen shake (`snd-field-gun`); `npc: { troop: 'unarmed' }` | yes |
| `g-crew2` | The next crew (6 shown) | same | `six-pounder` (prop) | 6 | crowd | (-223, -45), 90 | as `g-crew1` | yes |
| `g-crew3` | A third crew (4 shown) | same | `six-pounder` (prop) | 4 | crowd | (-220, 75), 90 | as `g-crew1` | yes |
| `g-retreat` | Lee's retreating men (16 shown of thousands) | `continental-private`, coats open | `continental-musket`, `cartridge-box` | 16 | column | (160, -50), 270 | `column-march:p-retreat`; art ask: slow, hat in hand; despawned at `tr-cannon`; `npc: { troop: 'continental' }` | yes |
| `g-hedgerow` | Varnum's brigade and Livingston's battalion (14 shown) | `continental-private` | `continental-musket`, `bayonet`, `cartridge-box` | 14 | line | (105, -30), 270 | `line-hold`; `retreat:p-fall-back` at `tr-hedgerow`; `npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 }` | yes |
| `g-reserve` | Troops behind the ridge (10 shown) | `continental-private` | `continental-musket` | 10 | line | (-245, 120), 90 | `line-hold`; `npc: { troop: 'continental' }`; background and pool-face variety | yes |
| `g-brit-charge` | The British Guards and Grenadiers (18 shown) | `redcoat-grenadier` (existing), coats open, slow | `brown-bess-short`, `bayonet`, `cartridge-box-36` | 18 | line | (210, -20), 270 | `line-advance:m-bridge` at `tr-charge`; `retreat:p-brit-withdraw` at `tr-canister`; `npc: { troop: 'regular', fireAt: 75, breakAt: 0.35 }`; art ask: tired, not villainous | no (`tr-charge`) |
| `g-combs` | Greene's four guns and Virginians (8 shown) | `continental-private` | `six-pounder` (two, prop) | 8 | crowd | (-70, 320), 0 | `idle`; fire is sound and flash at `tr-greene` (`snd-field-gun` at `z-combs`) | yes |
| `g-wounded` | Wounded and heat-stricken men in the shade (4 shown) | `continental-private`, coats off | none | 4 | crowd | (-262, 25), 90 | `idle`; unarmed; they sit and lie | yes |

- **American look.** Mixed dress in summer: regimental coats worn open, some hunting shirts, shirtsleeves, hats in hand; sleeves rolled for the gun crews. **No source I opened describes Continental dress at Monmouth** (MM Period details, a gap): UC covers the Continental coat only for the 1779 regulations, so this is G and the art pass is plain. The "Monmouth" knit cap in UC is a cap style, not a battle detail.
- **British and German look.** British grenadiers in wool coats and heavy packs on a march in the 90s (the Warfare History Network says over 60 pounds, MM [16]); Hessian grenadiers marched with the column (MM Forces) but **no source places them in the Hedgerow or bridge charge**, so none are shown. The Queen's Rangers and the 42nd are in the History Notes only. Show the British as exhausted men: loose coats, slow steps, a man leaning on a musket.
- **Pool faces and the Black soldiers.** The NPS says more than 700 Black Patriots were reported in the participating brigades (MM [21]); the NPS Valley Forge page puts a company of Black soldiers from Rhode Island with the 2nd Rhode Island at Monmouth (MM [22]); ABT does not link the 1st Rhode Island to Monmouth (MM [23]). The art pool request asks that `g-retreat`, `g-hedgerow` and `g-reserve` include Black men from the pool, a visible few (G: no source gives a proportion for Monmouth). No source places a Black soldier in an artillery crew, so the crews are not asked for them. **None is named.**
- **Head count.** Peak is the charge: `g-brit-charge` 18 + `g-hedgerow` 14 + the three crews 16 + `g-reserve` 10 + `g-combs` 8 + `g-wounded` 4 + named and composite actors about 10 = about 80. It fits Low's 24 full-rig plus 60 mid-LOD (S-24) if no more than 24 are within 25 m of the player: the crews, the wounded and the named actors near the guns are about 20; the Hedgerow and the British are 330 m and 110 m off. Early beats peak at `g-retreat` 16 plus the crews. **The scale is about 1 in 100 for the infantry and about 1 in 8 for the gun crews (16 gunners shown for about a dozen guns of ten men each);** the History Notes say the game shows a few dozen men where there were thousands.
- **Scripted casualties.** `tr-wound`: `casualty gunner-c wounded`. `tr-heat`: `casualty heat-man wounded` (the collapse). `tr-canister`: `casualty g-brit-charge dead` (count 4), `wounded` (count 6), and `casualty gunner-b wounded` (the collapse from heat). They are scaled **up** for the British so the scene reads and **down** for the Americans (no American dies on screen). Scripted deaths never count toward `losses`.

### 8.3 Props, horses and sounds

- **Props.** Three six-pounders on the ridge with limbers and a pile of round shot, sponge, rammer, linstock, vent pick and a wooden bucket at each (G: MM says the sources do not describe the crew's buckets); the water bucket and dipper the player carries; two covered ammunition wagons; the spring (a small stone-edged pool, G); rail fences and a hedgerow along `z-hedgerow`; the wooden bridge over the morass; a sandy road; pine woods; the Parsonage, apple orchard and meeting house as backdrop; the Sutphin cider orchard; a cornfield. No later memorials (the Wayside markers and the monument) are built.
- **Horses.** `washington` and `lee` are mounted (`horse-officer`, ADR 0018 mounts for NPCs, S-19). No horse is ridden by the player.
- **Sounds.** Section 1.2 lists the ids. No spoken voice. Rolling cannon in two batteries (`snd-cannon-duel`), splintering rails (`snd-rail-splinter`), canister (`snd-canister`), buckets filling and pouring, shouted orders, the thunder of the night before only in a card line. No music during the duel (`music.md`).

---
## 9. Depiction and respectful-handling notes

- **Violence and the toggle.** The mission has little fighting on screen. The BRIEF's **Blood and Gore toggle** (default on) governs it. On: a small dark stain on a scripted British casualty at 110 m and a short spray from the guns, never a lingering wound shot. Off: a stagger and fall with a desaturation pulse. **Neither setting** shows a close-up of a wound or any mutilation, and the heat collapses (`gunner-b`, `heat-man`) are slumps with a hand to the head and no blood in either setting. No kill counter is shown, scored or recorded.
- **Heat is not a spectacle.** The narrator says men "collapsed", "fell" or "were found alive"; Solomon Parsons is told, not staged. No caption says most of the dead died of the heat: only the British count of 59 is attested (Clinton's report, MM Casualties), no American count exists, and the Continental Line's "almost half" names no source. The "burst" corporal in Hale's letter is an anecdote (MM [13]) and is not used.
- **The British and the German grenadiers.** They marched and fought in wool coats and heavy packs in the same heat, and the game shows them tired: loose coats, slow steps, a man leaning on a musket. Lieutenant Hale's letter (4 July 1778) is the one first-hand British account. The lines give them exhaustion, not villainy, and the caption says only that the charge "breaks". Hessian grenadiers marched with the column but no opened source places them in the charge, so none is shown.
- **Lee.** A general with a bad plan and a real argument against attacking; the sources say he was court-martialed and found guilty on all three charges. The caption gives his own account of the meeting, labelled as his, and Tilghman's report that he answered "Sir? Sir?", labelled as testimony. **No caption calls him a coward or a traitor** (MM Game use notes; his later conduct is a separate story, PP Part 7), and no profanity is put in Washington's mouth.
- **Washington.** A rider on a rise, 215 m off. He speaks no line in a caption. The tales of an oath and of his horse dying of the heat are told as tales or left out.
- **Mary Hays and the Molly Pitcher tradition (labelled).** She is a silent NPC with a pail. The narrator names her only as tradition, and `d-end` says what the record has: a woman at a gun in a private's memoir fifty years later, a pension of $40 a year in 1822 for "services", an 1832 obituary that does not say she fired a gun, and a printed link to the name "Molly Pitcher" about 1856. **No legend is scored**: the what-if (N3 `place`) is the tradition's scene, and it ends the mission with the game saying so. The player is not Hays, and a woman playing the role (`sex: 'choice'`) is not shown as her. No husband's first name, no second marriage, no death year and no "promoted to sergeant" is printed (MM Uncertain rows 19 to 22 and 24). **Margaret Corbin** (Congress, 6 July 1779) is a different woman with firmer evidence and is not conflated (MM).
- **The player's sex.** `sex: 'choice'`: women carried water, tended the sick and followed the army (MM; the Prologue and NWHM accounts), and the sheet opens the role to both. The captions use no sex-marked address. The art builds one summer working outfit in a man's and a woman's version (G; a UC gap).
- **Black soldiers.** A fact and one caption: more than 700 Black soldiers were reported in the participating brigades (NPS), a company of Black soldiers from Rhode Island fought attached to the 2nd Rhode Island (NPS Valley Forge page), and no opened source names a Black soldier at Monmouth. None is named, none speaks, and the art pool request keeps a visible few on screen in the infantry groups (section 8.2).
- **Steuben.** One intro line and a History Notes line. His drill at Valley Forge is the lead-in; whether it decided the day is argued (MM [18]), and the game does not claim it.
- **Native content (Tier B).** Section 9.1. In play: none. No Native person, soldier or camp is placed on the field, because no opened source says what the Stockbridge Company did at Monmouth and no source describes its dress (NN 2.2 gap). The caption is a narrator-only cutscene over landscape shots (no face held) that puts the Community's own timeline first, says that it does not mention Monmouth, gives the Trust's one sentence and its limit, and names the Community today. `native-nations.md` 2.4: the Community's own words, "Stockbridge Indian companies", appear **only inside quotation marks**; the narrator's own words are "Stockbridge Company" (the Trust's name) and "the Stockbridge-Munsee Community, Band of Mohican Indians" (the Community's own form).

### 9.1 The Tier B checklist (every Native line, with its source)

Checked against `native-nations.md` (Part 2 rules 1 to 10, 2.4, 2.5, Part 4) and ADR 0022. The sources are four pages I opened on 2026-12-08 and re-read in MD-19b as raw page text, not a fetch summary (the **W** list in section 15): **W1** the American Battlefield Trust article "The Stockbridge Company" (institutional, **not nation-run**; the page shows two dates, "Updated November 13, 2026" and "November 17, 2024", and no author); **W2** the Stockbridge-Munsee Community's tribal history timeline (**nation-run**, the Community's own publication); **W3** the National Park Service, Valley Forge, "American Indian Allies at Valley Forge" (institutional); **W4** the Community's home page, mohican-nsn.gov (nation-run; opened as a cross-check only, since the timeline page carries the same written name, and no claim now rests on it). **Where sources differ, each is named below.**

**CREDITS row keys** (short forms of the rows in the "Native history sources" table of `CREDITS.md`; rows are named by wording, not by line number):

| Key | CREDITS row (as it stands today) |
| --- | -------------------------------- |
| **K1** | Stockbridge-Munsee Community, tribal history timeline (published by the Community), https://mohican-nsn.gov/tribal-history-timeline/ . Used in: the Breed's Hill History Note and the M17 present-day line |
| **K2** | American Battlefield Trust, "The Stockbridge Company" (institutional, not nation-run), https://www.battlefields.org/learn/articles/stockbridge-company . Used in: "M19: the Stockbridge caption (the company fought at Monmouth; the page gives no role, number or name)" |
| **K3** | National Park Service, Valley Forge National Historical Park, "American Indian Allies at Valley Forge" (institutional, not nation-run), https://www.nps.gov/vafo/learn/historyculture/americanindians.htm . Used in: the M18 Oneida end card |

**Status.** **OK** = the row exists and its "Used in" text covers the claim. **WIDEN** = the row exists and its "Used in" text must be extended for M19. **NEW** = no row exists. MD-19a found **no NEW row** and three WIDEN rows. **MD-19b (2026-12-08): the three rows are widened in `CREDITS.md` (marked WIDENED below), no new row was added, and the Native table stays at 75 data rows.** The Check column keeps MD-19a's reasoning and adds the MD-19b re-read result.

| # | Where | The claim, exactly | Source | CREDITS row | Check |
| - | ----- | ------------------ | ------ | ----------- | ----- |
| 1 | `d-company` 1, first sentence | The Stockbridge-Munsee Community's own history timeline lists "Stockbridge Indian companies" serving in the Siege of Boston, the Saratoga campaign and the Battle of Kingsbridge | W2, the entry dated 1775-83: "Stockbridge Indian companies serve in Siege of Boston, Saratoga (NY) Campaign, Battle of Kingsbridge (Bronx)." | K1 (**WIDENED**, MD-19b) | Passes. The nation's own account comes first (NN 4.3, 2.1 rule 1). The period word "Indian" is the Community's own and appears only inside the quotation (NN 2.4). The nations named are the Community's. The three places are the timeline's, not mine. **MD-19b re-read (raw text):** the entry reads word for word "Stockbridge Indian companies serve in Siege of Boston, Saratoga (NY) Campaign, Battle of Kingsbridge (Bronx)." (the page breaks the line after "in" and after "Boston,"). Confirmed |
| 2 | `d-company` 1, second sentence | "It does not mention Monmouth." | W2 as read on 2026-12-08: the entries the tool returned for 1775 to 1783 are the 1775-83 line above and "Mohicans serve in Battle of Bunker Hill" (1775) and "George Washington sponsors Ox Roast feast as thanks, as tribe simultaneously forced from Stockbridge lands" (1783); none names Monmouth | K1 (**WIDENED**) | **Passes; the flag is cleared (MD-19b).** The page was fetched as raw HTML (736 KB) and stripped to text; "Monmouth" appears in neither. The entries from 1774 to 1783 are 1774 (the Stockbridge land cut to 1,200 acres), 1775-83 (the line above), 1775 ("Mohicans serve in Battle of Bunker Hill.") and 1783 (the Ox Roast); no 1778 entry exists. The caption's statement is true of the page as it stands on 2026-12-08 |
| 3 | `d-company` 2 | The American Battlefield Trust writes that the Stockbridge Company "joined Washington's army at Valley Forge" and "fought at the Battle of Monmouth" | W1, the single sentence: "After the British surrender at Saratoga in 1777, the Stockbridge Company joined Washington's army at Valley Forge, fought at the Battle of Monmouth and joined Sullivan's Expedition against the Iroquois Confederacy." | K2 (**WIDENED**) | Passes. **MD-19b re-read (raw text):** both fragments are exact in the page's sentence; the page shows the dates "Updated November 13, 2026" and "November 17, 2024" and names no author. Attributed; both fragments are exact; institutional and not nation-run, as the Credits label it. The sentence goes on to Sullivan's Expedition (the destruction of Cayuga and Seneca towns, NN 2.5); the caption stops before it and prints no scene of it |
| 4 | `d-company` 3, first clause | "The Trust gives no date, role, number or name for Monmouth" | W1: Monmouth appears in that one sentence only (the fetch asked for every Monmouth sentence); the page gives no date within 1778, role, number or man's name | K2 (**WIDENED**) | Passes. **MD-19b re-read:** "Monmouth" occurs once in the whole page (the sentence above). States a limit and claims no deed (rule 2 respected by not scripting one) |
| 5 | `d-company` 3, second clause | "...and no other source this game opened says more" | MM Forces ("No other Native fighters are placed at Monmouth in any opened page"), MM Period details; W3 names "Mohicans, and the Stockbridge-Munsee Nations" among the allies at Valley Forge and does not mention Monmouth; W2 is silent on Monmouth | K1, K3 (**WIDENED**), K2 | Passes. **MD-19b re-read:** the NPS page (W3) reads "These allies included large numbers from the Oneidas, Tuscaroras, Mohicans, and the Stockbridge-Munsee Nations" and has no "Monmouth" in its HTML or text. A claim about this project's own reading, true of the pages named. **Differing sources:** W1 says the company fought at Monmouth; W2 and W3 say nothing of it. The caption reports both and picks neither |
| 6 | `d-company` 3, last sentence | "So no Stockbridge soldier appears on the field." | The cast (section 8) has no Native actor, group or role | n/a | Passes |
| 7 | `d-company` 4 | "The Stockbridge-Munsee Community, Band of Mohican Indians, is present today." | W2 (MD-19b): the timeline page's title (it ends "Stockbridge-Munsee Community \| Band of Mohican Indians"), its copyright line ("Stockbridge-Munsee Community \| Band of Mohican Indians" after the copyright sign and 2026) and its last entry, Present Day: "Council Fire and Seat of our government persists in Shawano County, WI. We continue as modern 21stcentury Stockbridge-Munsee Mohicans who are proud of our heritage and history." ("21stcentury" is the page's typing). The home page (W4) carries the same written name and a PO Box in Bowler, WI | K1 (**WIDENED**: name, existence and the Present Day entry) | The present-day line (rule 4). The name is the Community's own written form (rule 1), taken from the timeline page, so **no mohican-nsn.gov home-page row was added** (the line relies on the timeline page only, which is K1's address). **No place is printed on the card (ADR 0019).** MD-19a said no source in the credits gave a place; **that was wrong:** the Community's own Present Day entry gives Shawano County, WI, and the ABT page says the Community "is located in Shawano County, Wisconsin". A place could be printed from K1 if the architect wants one (section 16, Q7). The line claims no descent from, or authority over, the 1778 company beyond the Community's own timeline naming "Stockbridge Indian companies" |
| 8 | All other captions, cards and options | No Native person, nation or word appears in `d-intro`, `d-spring`, `d-meeting`, `d-cannon` to `d-break`, `d-end` or `d-legend` | The text of section 6 (a search for "Native" and "Indian" finds only `d-company` and the History Notes) | n/a | Passes |
| 9 | Cast | No Native actor, group or role, so no `camp` field is set (ADR 0020 decision 10). If a later pass added a figure, the value would be `against-crown` for the Stockbridge Company, tied to the named nation. **Recommendation: place none** (no deed is sourced, dress is an NN gap) | ADR 0020 decision 10; NN 1.9, 2.2 | n/a | Passes |
| 10 | No Native speaker, no Native-language word, no claim of nation review | | NN rules 6 and 7; ADR 0011 D-14 | n/a | Passes |
| 11 | History Notes `limits` 18 | The three sources on the Stockbridge Company (W1, W2, W3), the two dates on W1, the company's makeup, which differs by source (W1 lists "the Mahican, Housatonic, Wappinger, Tunxis and Shawnee tribes" as the people of Stockbridge; the NPS Van Cortlandt's Woods page says "Mohican, Wappinger, and Munsee men from Stockbridge", and the NPS Kingsbridge article says "Mohican and Munsee families" and never "Wappinger"; corrected in MD-21b, the "sources differ on the Wappinger" note was this document's own reasoning, not either page's), and the fact that the NPS figure of about 60 men belongs to Kingsbridge, a later battle | W1, W2, W3; NN 1.9 (the two NPS Kingsbridge-related pages, sources [27][28], re-read as raw text on 2026-12-08; not CREDITS rows) | K1, K2, K3 | Passes. The Kingsbridge figure is named only to say it is not applied to Monmouth; no Kingsbridge claim is made, so no NPS Kingsbridge row is needed. If the architect wants a pointer to Kingsbridge in the note, add that NPS row first (section 16, Q6) |

**CREDITS rows (done in MD-19b, 2026-12-08; `CREDITS.md`).**

1. **K1 widened** (the Community's timeline row): the 1775-83 entry quoted word for word, the statement that the timeline has no Monmouth entry (re-read as raw page text), the Community named in the present-day line as the page's title and copyright line write it, and the note that no place is printed although the Present Day entry gives Shawano County, WI.
2. **K2 widened** (the American Battlefield Trust "The Stockbridge Company" row): the two quoted fragments, the statement that the page gives no date, role, number or man's name for Monmouth, the page's two dates and lack of an author, and limit 18's list of peoples. The Nation column no longer reads "Mohican, Munsee and Wappinger men", which the ABT page does not say (see the correction below).
3. **K3 widened** (the NPS "American Indian Allies at Valley Forge" row): the page's sentence naming the Mohicans and the Stockbridge-Munsee Nations among the allies, and that it does not mention Monmouth. The Nation column now names the Mohican and Stockbridge-Munsee Nations as the Park Service does.
4. **No new row.** The present-day line relies on the timeline page (K1), which carries the Community's written name. The Native table keeps 75 data rows.

**Correction found in MD-19b.** `docs/research/battles/monmouth.md` (the status line and the Forces row) and the first K2 row said ABT calls the company "Mohican, Munsee and Wappinger men". The ABT page does not: it names the "Mahican, Housatonic, Wappinger, Tunxis and Shawnee tribes" as the people of Stockbridge, and "Munsee" appears on it only inside the name "Stockbridge-Munsee Community". "Mohican, Wappinger and Munsee men" is the wording of the NPS Van Cortlandt's Woods page (NN 1.9, source [27]); the NPS Kingsbridge article (source [28]) says "Mohican and Munsee families" and does not use "Wappinger" (the first MD-19b note gave the Wappinger wording to the Kingsbridge page; corrected in MD-21b, 2026-12-08, from both raw pages). No M19 caption uses either list. `monmouth.md` carried the old attribution and was fixed in MD-21a.

**What the checklist does not cover (by design).** The Kingsbridge massacre of 31 August 1778 is a different mission's note (NN 1.9, 2.5: no playable violence, told from the Community's published account). The M19 caption does not mention it. NN 1.9 says the Stockbridge-Munsee THPO's published Kingsbridge material is the source to follow; it is not opened here.

---

## 10. History Notes card (`historyNotes`) and honest limits

### 10.1 The card (word counts from the text below; target 200 or fewer for `whatHappened` plus `dramatized`, M12 test)

**`whatHappened`** (117 words)

> On 28 June 1778 Washington's army, which had spent the winter at Valley Forge, met the British rear guard near Monmouth Court House, New Jersey, in about 96 degrees of heat. General Lee's advance fell back. Washington rallied the line behind a marsh, where Knox's guns fought the British guns for about two and a half hours. Late in the day the British charge at the bridge broke on American guns, and the British marched away that night. Men on both sides collapsed in the heat, and no one counted them all. Lee was court-martialed and suspended. The Stockbridge-Munsee Community, Band of Mohican Indians, whose Stockbridge Company the American Battlefield Trust says fought here, is present today.

**`dramatized`** (three short lines, 83 words; 117 + 83 = 200)

1. The water carrier, the gun crew, the lieutenant, the wounded gunner, the man down with the heat and the surgeon's mate are invented, and so are their lines.
2. Washington and Lee say nothing in play: the narrator gives Lee's own account and Tilghman's testimony, both labelled. Mary Hays carries a pail, and the game does not say what she did.
3. No Native person appears on the field or speaks. Where the game put the guns, the bridge and the Hedgerow is a guess.

### 10.2 What the sources cannot settle (`limits`, shown under its own heading)

Every figure and nation named below is given with the source that gives it; none of the contested figures is printed on a card. The numbers in the first column are the ones the script cites ("limit 18", "limits 2 and 15").

| # | Limit | Sources and wording |
| - | ----- | ------------------- |
| 1 | **Temperature.** The game says "about 96 degrees" | ABT ("scorching 96-degree heat") and the Continental Line ("reached 96") give 96; American Heritage (1976) says "the hundred-degree heat"; HistoryNet says "exceeded 100 degrees"; the Warfare History Network says "well into the 90s". None cites an instrument reading |
| 2 | **Heat deaths.** No American count; the card prints none | Clinton's report lists 59 British dead "with fatigue" (ABT); the Warfare History Network gives the same 59 as the official British count of heatstroke deaths. Dearborn: many of the enemy died of heat "and some of my own men". Encyclopedia.com: some of the American missing likely died of heat and were buried in nearby woods. The Continental Line says almost half of the casualties on both sides came from heat exhaustion and names no source. Washington's report says several of his men died of heat the day before the battle. A search summary of a West Point paper has Dr. Samuel Forman writing that Hessians refused to fight in the heat; it could not be opened and is not used. The game does not say most deaths were from the heat |
| 3 | **Casualty totals.** The fail message says "most counts put American losses between about 280 and 370" | ABT's sidebar: 706 (325 American, 381 British). ABT's text: American 69 dead, 161 wounded, 140 missing (370); British 65 killed, 140 wounded, 64 missing (269), plus 59 dead of fatigue. Washington's report: 4 British officers and 245 privates buried, about 50 British wounded left behind. Dearborn's journal: Americans 63 killed and 219 wounded (282), the enemy 327 killed, 500 wounded and 95 prisoners. Encyclopedia.com: American 106 killed, 161 wounded, 95 missing (362). American Heritage: about 72 American and about 250 British and German dead. HistoryNet: "350 dead and 160 wounded" for the Americans (510), outside the range. Warfare History Network: 361 British by official figures. These cannot be reconciled |
| 4 | **Strengths.** The only figure in a caption is Lee's "about 5,000" | Washington's report: about 5,000, with detachments of about 600 (Morgan), 1,500 (Scott), 1,000 (Wayne) and militia of about 700 to 800. ABT's text says about 4,500 or 5,000. The Continental Line has "500", apparently a misprint. The whole American army: 5,400 (ABT's box), about 11,000 (HistoryNet), about 8,500 at Manalapan Bridge (Continental Line); ABT's text says "outnumbered two to one", which does not match its own box. British: 10,000 (ABT), "over 10,000" (Gloucester City Historical Society), about 11,000 (HistoryNet), about 20,000 people with the train (JAR) |
| 5 | **Lee's retreat and command.** The game shows a confrontation, not a dismissal, and says only that the Trust writes Scott began the withdrawal without orders | How it began: ABT's Lee article says Scott's brigade began the withdrawal without orders, after Clinton turned Cornwallis's division on Lee; Dearborn's journal has Lee's troops on the right making "Tracks Quick Step twoards English Town" about 11 a.m.; Encyclopedia.com has Lee's line breaking between the courthouse and the East Ravine; Lee told Washington he was "one of the last to leave the field" (ABT's Lee article, no source named on the page). Command: ABT's battle page says Washington "removed Lee from command"; ABT's Lee article says he was not relieved on the field, held a rear-guard sector at the Point of Woods and Hedgerow and was ordered to reform at Englishtown; Encyclopedia.com says he was "given command of the rear guard" |
| 6 | **The meeting: hour, place and words.** The caption says "about one o'clock" and "a rise east of the marsh" | Hour: 12:45 (published histories, per JAR), about 1:15 (JAR, on the evidence), about 1:00 (ABT), "around noon" (American Heritage). Place: Oswald's Knoll (JAR), near the West Ravine (Encyclopedia.com), the West Morass bridge about 1:00 (Warfare History Network). Words: Lee's own account ("I desire to know, sir, what is the reason, whence arises this disorder and confusion?"; "All may be very true, sir, but you ought not to have undertaken it unless you intended to go through with it"), Tilghman's testimony ("Sir? Sir?"; JAR calls it the most credible account), "What is all this?" (Washington's words as Lee testified), "What is this you have been about to day?" (an unnamed Continental, ABT). The "damned poltroon" is Lafayette's, told on 15 August 1824, and JAR says he was not at the meeting; "swore like an angel from heaven" is Scott's, in Custis (1860), and JAR doubts he was in earshot; "d--n him" is a soldier's, told to Martin, who was about half a mile off and thought it "very unlike him". The only sworn accounts, from the July 1778 court-martial, record no profanity. None is printed as fact |
| 7 | **The 1 July report.** No caption quotes it | Read from a HistoryCentral transcript with OCR slips ("a zsth", "l500"); the Founders Online copy returned blank. The figures used from it are the ones with context |
| 8 | **Lafayette and Steuben.** Neither is on the field | JAR says Lafayette was not at the meeting. ABT's Lee article says Steuben was sent to take command of Lee's troops in the afternoon; no other opened page says so, and ABT's own Steuben page returned 404. `d-intro` says only that he drilled the army, and whether the drill decided the day is argued (Encyclopedia.com asks if Monmouth was "the proof of the forge") |
| 9 | **Guns.** "A dozen" is not printed | American: about 16 on Perrine's ridge (ABT), ten (Continental Line), twelve (Warfare History Network, Knox), about 12 (Dearborn). British: 14 Royal Artillery pieces and two howitzers (ABT), ten cannon and howitzers (Continental Line), a battery of ten (Warfare History Network). Range of the duel: about 600 yards (Hale) or about 1,000 (Warfare History Network); neither is used. Length: about two and a half hours (Dearborn), "above two hours" (Hale), "for much of the afternoon" (ABT) |
| 10 | **No named gun on a named hill.** The player's crew is invented | HistoryNet's tradition puts Hays's gun on Comb's Hill; ABT puts Knox's guns on Perrine's ridge; Capt. Francis Proctor's battery threw canister into an apple orchard (ABT), and where it stood is in no page opened. The game's lieutenant and crew belong to no named unit |
| 11 | **The ground.** Every distance, height and position is the game's | The New Jersey park pages returned only "NJDEP" and the walking-tour PDFs were 404. The sources give an order (Court House, Hedgerow and Point of Woods, Oswald's Knoll, West Morass and bridge, Perrine's ridge, with Comb's Hill south and the Parsonage north), not metres. The real fight covered miles; the game's crop is 900 m |
| 12 | **The Hedgerow and the bridge.** Who held it and who charged | Varnum's brigade with Livingston's battalion (ABT, Continental Line) or Wayne's merged regiments (Encyclopedia.com) held the Hedgerow; Oswald's two guns covered it (a search summary of JAR). The British Guards and Grenadiers charged the Hedgerow and the bridge (ABT, Continental Line); whether Hessian grenadiers joined the charge is in no page opened. "About 4:30" for the fall-back is the game's compression. Wayne's fight at the Parsonage is told, not shown |
| 13 | **When it ended.** The caption says "five or six" and "that night" | ABT: by 6 p.m. the British "felt they had enough"; Encyclopedia.com: after about 5 p.m. Washington declined to counterattack. The British left about 11 p.m. (Continental Line), about midnight (HistoryNet) or "before dawn" (Encyclopedia.com). Greene's guns on Comb's Hill: about 3:00 p.m. (ABT, Continental Line) |
| 14 | **"Washington buried 249 British dead."** | Washington's report: 4 officers and 245 privates (including Col. Monckton) buried. ABT says Washington found 249 officers and men dead on the field. Whether the 59 Clinton counted as dead of fatigue are among them is not stated; Dearborn lists Monckton among the wounded |
| 15 | **The Molly Pitcher tradition and Mary Hays.** The game says what the record has and labels the rest | Joseph Plumb Martin (8th Connecticut, published 1830, about 52 years later): a woman whose husband was in the artillery stayed at the piece, a shot passed under her skirts and tore away the lower part of her petticoat; he does not name her, does not say she carried water and does not say her husband was hurt; the wording differs among ABT, the Library of Congress and the National Archives (Prologue), and the original page was not read. Pennsylvania granted Mary McCauley $40 a year in 1822 "for services rendered" (JAR: the act does not mention a cannon). Her 1832 obituary says she "shared its hardships" and was "an efficient aid" to the sick and wounded. The first printed link to the name that JAR cites is her son's obituary, about 1856 ("fired the cannon at the British when her husband was killed"). An 1876 Carlisle letter, John B. Landis in 1905 and 1911 and a statue in 1916 followed. Tradition: the cannonball and petticoat; water from a spring behind the ridge (ABT: "the possible origin"); taking her husband's place; "Sergeant Molly"; joining Proctor's company on 28 June (stated by the National Women's History Museum and Prologue; JAR says no evidence from the time exists for any of it). The name: soldiers called "Molly, pitcher!" (Library of Congress); "Molly" a common nickname and "pitcher" perhaps buckets (NWHM). Husband William (NWHM, ABT) or John (Prologue); second husband John (NWHM, JAR) or George (Prologue, LOC) McCauley; born 13 October 1754 (an estimate, per JAR citing the ANB); died 22 January 1832 (NWHM) or 1833 (Prologue, the tombstone): none printed. Margaret Corbin (Congress, 6 July 1779: "heroically filled the post of her husband") is a different woman, and Deborah Sampson was also called "Molly" (Prologue) |
| 16 | **Hale's letter.** One British officer's account, and an excerpt | Re-read as raw page text in MD-19b (Teaching American History, "British Account of the Battle of Monmouth Court House", "Lieutenant Hale", July 4, 1778; the page has ellipses and gives no regiment, recipient or original source). Hale wrote: "We proceeded five miles in a road composed of nothing but sand which scorched through our shoes with intolerable heat", with "not a drop of water to assuage our parching thirst"; "a number of soldiers were unable to support the fatigue, and died on the spot"; and that Clinton appeared "crying out 'Charge, Grenadiers, never heed forming'". He later writes that the remains of his battalion under cover of the hill "suffered little, but from thirst and heat of which several died". The page does not say in so many words that his battalion was a grenadier battalion: it says "The Grenadiers were ordered to march", "our Battalion" and, of another unit, "the 1st Battalion of Grenadiers", so "of a grenadier battalion" is a reading. The corporal who drank until he "burst", the two "raving mad" and Hale's figures (4,000; 800; Washington's army "said by deserters to be 16,000") are not used |
| 17 | **Black soldiers.** "More than 700" is not a casualty or muster count | The NPS says more than 700 Black Patriots were reported in the participating brigades after the battle; the NPS Valley Forge page says a company of Black soldiers from Rhode Island "later fought at the Battle of Monmouth Courthouse while attached to the 2d Rhode Island Regiment"; ABT's article does not link the 1st Rhode Island to Monmouth and counts at least 755 Black soldiers in the August 1778 muster rolls at White Plains. No page names a Black soldier at Monmouth. Agrippa Hull is named for Valley Forge only |
| 18 | **The Stockbridge Company** (Tier B) | Three sources, none a full account. The Stockbridge-Munsee Community's own timeline (W2) names the Siege of Boston, the Saratoga campaign and Kingsbridge and does not mention Monmouth. The American Battlefield Trust (W1) says the company "joined Washington's army at Valley Forge, fought at the Battle of Monmouth and joined Sullivan's Expedition"; it gives no date within 1778, role, number or name, and the page shows two dates ("Updated November 13, 2026" and "November 17, 2024") with no author. The NPS Valley Forge page (W3) names "Mohicans, and the Stockbridge-Munsee Nations" among the allies at Valley Forge and does not mention Monmouth. The pages word the company's makeup differently and none is printed: ABT names "the Mahican, Housatonic, Wappinger, Tunxis and Shawnee tribes" as the people of Stockbridge; the NPS Van Cortlandt's Woods page says "Mohican, Wappinger, and Munsee men from Stockbridge"; the NPS Kingsbridge article says "Mohican and Munsee families" and has no "Wappinger". Its "approximately 60 Stockbridge-Munsee" belongs to Kingsbridge on 31 August 1778 (a later battle) and is not applied to Monmouth. The game places no Stockbridge soldier on the field |
| 19 | **Dress.** The game's dress is a guess | No opened source describes Continental dress at Monmouth, or camp women's dress there; British grenadier dress and the 60-pound pack come from the Warfare History Network; the "Monmouth cap" is a cap style |
| 20 | **Scale and compression.** | The game shows about 80 people, not thousands; fits about four hours into about seven minutes of play; moves the bridge, the rise and the Hedgerow within 330 m; and tells the Parsonage fight and Greene's guns rather than showing them |
| 21 | **Not used as fact** | "The first American victory in the open field" (ABT calls the day inconclusive; HistoryNet says a draw to most historians); Washington's horse dying of the heat and the chestnut mare (the Warfare History Network and popular accounts, no source); "By God, they shall do it!" (Warfare History Network, no source named); "They are flying from a shadow!" (HistoryNet, no source named); Hays promoted to sergeant; "most of the dead died of heat" |

**The Stockbridge-Munsee Community today** (the closing line, NN 2.1 rule 4). The card ends with the Community named as it writes its name (the timeline page's title and copyright line, W2). No nation reviewed this script or any line of it.

### 10.3 Sources shown under the card (`sources`, title and address)

1. American Battlefield Trust, "Monmouth Battle Facts and Summary": https://www.battlefields.org/learn/revolutionary-war/battles/monmouth
2. American Battlefield Trust, "In the Heat of the Moment at Monmouth": https://www.battlefields.org/learn/articles/heat-moment-monmouth
3. American Battlefield Trust, "Molly Pitcher and the Battle of Monmouth": https://www.battlefields.org/learn/articles/molly-pitcher-and-battle-monmouth
4. American Battlefield Trust, "Major General Charles Lee and the Battle of Monmouth": https://www.battlefields.org/learn/articles/major-general-charles-lee-and-battle-monmouth
5. Henry Dearborn, journal, "The Plains Near Monmouth Court House" (American Battlefield Trust primary source): https://battlefields.org/learn/primary-sources/henry-dearborn-plains-near-monmouth-court-house
6. Journal of the American Revolution, "George Washington Confronts Charles Lee" (October 2024): https://allthingsliberty.com/2024/10/george-washington-confronts-charles-lee-fresh-insights-into-the-mammoth-moment-at-monmouth/
7. Journal of the American Revolution, "Did George Washington Swear at Charles Lee During the Battle of Monmouth?" (March 2022): https://allthingsliberty.com/2022/03/did-george-washington-swear-at-charles-lee-during-the-battle-of-monmouth/
8. Journal of the American Revolution, "Mary Hays McCauley's Claim to Fame" (May 2013): https://allthingsliberty.com/2013/05/mary-hays-mccauleys-claim-to-fame/
9. National Archives, *Prologue*, Emily Teipe, "Will the Real Molly Pitcher Please Stand Up?" (Summer 1999): https://www.archives.gov/publications/prologue/1999/summer/pitcher.html
10. Library of Congress, American Folklife Center blog, "Molly Pitcher" (June 2015): https://blogs.loc.gov/folklife/2015/06/molly-pitcher/
11. National Women's History Museum, "Mary Ludwig Hays": https://www.womenshistory.org/education-resources/biographies/mary-ludwig-hays
12. George Washington to the President of Congress, 1 July 1778 (HistoryCentral transcript, with OCR slips): https://historycentral.com/Revolt/washreports/070178.html
13. Lt. Hale, letter of 4 July 1778 (Teaching American History): https://teachingamericanhistory.org/document/british-account-of-the-battle-of-monmouth-court-house/
14. *Encyclopedia of the American Revolution: Library of Military History*, "Monmouth, New Jersey" (revised by Wayne K. Bodle), Encyclopedia.com: https://encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/monmouth-new-jersey
15. The Continental Line, "What Really Happened At: The Battle of Monmouth" (a reenactment society page): https://www.continentalline.org/CL/?p=1113
16. Warfare History Network, Eric Niderost, "Monmouth: Longest Battle of the American Revolution" (popular; several claims have no source named): https://warfarehistorynetwork.com/article/monmouth-longest-battle-of-the-american-revolution/
17. HistoryNet, "Hallowed Ground: Monmouth, New Jersey" (popular; no sources named): https://historynet.com/hallowed-ground-monmouth-new-jersey/
18. *American Heritage*, "Monmouth" (August 1976): https://www.americanheritage.com/monmouth?issue=53435
19. Gloucester City Historical Society, "1778 British Evacuation of Philadelphia": https://www.gloucestercityhistoricalsociety.org/revolution/1778-british-evacuation-of-philadelphia
20. National Park Service, "Black Patriots: An Untold Story of the American Revolution": https://www.nps.gov/articles/000/black-patriots-an-untold-story-of-the-american-revolution.htm
21. National Park Service, Valley Forge, "Patriots of Color at Valley Forge": https://www.nps.gov/vafo/learn/historyculture/patriotsofcoloratvalleyforge.htm
22. American Battlefield Trust, "George Washington's Integrated Army": https://www.battlefields.org/learn/articles/george-washingtons-integrated-army
23. American Battlefield Trust, "The Stockbridge Company" (institutional, not nation-run): https://www.battlefields.org/learn/articles/stockbridge-company
24. Stockbridge-Munsee Community, tribal history timeline (the Community's own publication; its title and copyright line are the source of the name in the closing line): https://mohican-nsn.gov/tribal-history-timeline/
25. National Park Service, Valley Forge, "American Indian Allies at Valley Forge" (institutional, not nation-run): https://www.nps.gov/vafo/learn/historyculture/americanindians.htm

The card shows, for each nation-run source, that it is the nation's own publication, and for each other source that it is institutional, scholarly, popular or a reenactment society page. It does not say, in any wording, that a nation reviewed, approved or took part in this game (NN Part 4).

### 10.4 What the History Notes say about the Stockbridge caption, Hays and the self-name

The card's `dramatized` lines 2 and 3 and `limits` 15 and 18 carry this. The longer "Learn more" panel adds two paragraphs. **First:** "The Stockbridge caption has no speech and no figure because no source records what the company did at Monmouth. The Trust's one sentence says it fought there. The Community's own timeline does not name the battle. Both are given, and neither is chosen." **Second:** "The woman with a pail is Mary Hays as the tradition names her. The record puts a woman at a gun at Monmouth in a private's memoir of 1830, and a pension to Mary Hays McCauley for services in 1822. It does not say she carried water or fired a gun, and the game does not either."

**Codex entries and self-names.** A nation's own name goes in the Codex, attributed, and never on a card or in a caption (ADR 0022). The Community's written form on its own timeline page is "Stockbridge-Munsee Community | Band of Mohican Indians" (W2; the home page, W4, writes it the same way), and that is the form the card uses. If a Codex entry "The Stockbridge Company" is built, any spelling NN 1.9 records (Muh-he-con-neok, Mahican) is labelled as the page's and as a spelling the Community's own sites may write differently; no other language word appears.

---
## 11. Asset needs and pack size

ADR 0010 planning averages: mission-unique pack **2 MB Low and 5 MB High**; location set 7 and 20 MB. Set #7 is shared by M15, M18 and M19. All sizes are **G** (meshopt GLB, 512 textures on Low, 1K on High) and nothing is measured.

### 11.1 Mission-unique pack `a5-monmouth`

| Asset | Low MB | High MB | Note |
| ----- | ------ | ------- | ---- |
| Gun-line kit: sponge, rammer, linstock, vent pick, round-shot pile, limber, a wooden bucket per gun; the six-pounder itself is reused from the common pack | 0.30 | 0.80 | New small props |
| The player's bucket and dipper, two covered ammunition wagons | 0.25 | 0.70 | The wagons may be shared with M18's Valley Forge camp if the architect makes a wagon bundle |
| The wooden bridge, the hedgerow and a rail-fence run (fences shared with M15 and M18) | 0.30 | 0.80 | The bridge and hedgerow are new |
| Summer outfits: `camp-water-carrier` (man and woman), `continental-private` and `continental-officer` in summer dress with coats open (`continental-*` are shared with M17 and M18 if built as a bundle) | 0.45 | 1.20 | Plain until a museum check; Continental dress at Monmouth is a gap |
| Sounds (5 new ids, section 1.2; Low 64 kbps) | 0.15 | 0.15 | Opus mono; the same files on both tiers |
| **Total (estimate)** | **1.45** | **3.65** | Inside the ADR 0010 averages |

### 11.2 Set #7 pack share (the Monmouth summer window `m4`; not counted above)

One crop of 0.81 km2: a coastal-plain ridge, morass, orchards, a cornfield, pine woods and sandy roads. The summer foliage and sand soil are new to the set (OUT section 4: "Monmouth needs its own summer foliage and soil"); the snow kit serves Trenton and Valley Forge only. Plan the Monmouth window at about 2 MB Low and 6 MB High over the set's shared fence and woodlot meshes (G), inside the set's average of 7 and 20.

### 11.3 Common pack (not counted here)

The six-pounder, the musket and cartridge box, the bayonet, `redcoat-grenadier`, `redcoat-gunner`, `civilian-woman-working`, `civilian-farmer`, `civilian-artisan`, `horse-officer`, the militia and civilian pools.

---

## 12. Trims, environment hours and cutscenes

### 12.1 If the mission runs over (R-B), cut in this order

The beat table gives 11 min 8 s, inside the 10 to 13 band, so these are a plan for a playtest overrun, not a requirement.

1. `d-heat-safe` line 1 (about 9 s; the Encyclopedia.com sentence is already in `limits` 2).
2. `d-intro` line 5 (about 9 s; Scott is in `limits`).
3. `d-meeting` line 4 (about 6 s; the oath is in `limits` 6).
4. `d-cannon` line 3 (about 7 s; the fuses are in the History Notes sources).
5. `o-word` with `d-word`, `d-word-wagon`, `d-word-back` (about 15 s of captions), and `t-hedgerow` shortened from 280 s to 220 s (the optional's walking time, about 60 s).

**Never cut:** `c-company` (the Tier B caption) and its present-day line, `limits` 15 and 18, `d-hays` (the tradition label), or any caption that attributes a quotation (`d-meeting` 2 and 3, `d-cannon` 2, `d-break` 2). Trims 1 to 4 bring the total to about 10 min 37 s; trim 5 brings it to about 9 min 20 s, which is under the band, so use it only with a longer fixed window.

If the mission runs **short** in playtest, lengthen `t-hedgerow` in steps of 30 s (each adds 30 s of wall time and play), which also makes S easier (section 2.3).

### 12.2 `setEnvironment` hours (weather `clear` throughout; the engine blends over the transition)

| Moment | Hour | Weather | Blend |
| ------ | ---- | ------- | ----- |
| Start | 13.25 | clear | 1 s |
| `tr-n1` (the guns open) | 13.5 | clear | 1 s |
| `tr-cannon` | 14.0 | clear | 3 s |
| `tr-greene` (about three o'clock) | 15.0 | clear | 3 s |
| `tr-hedgerow` | 16.3 | clear | 3 s |
| `tr-charge` | 16.6 | clear | 2 s |
| `tr-break` (between five and six) | 17.6 | clear | 3 s |
| `tr-end` (sunset light, G: 7:33 p.m.) | 19.3 | clear | 4 s |

### 12.3 Cutscenes

| Id | Length | Content |
| -- | ------ | ------- |
| `c-intro` | 60 s | Section 3.1 |
| `c-meeting` | 34 s | Four shots from the ridge: (1, 7 s) east across the morass, the bridge, men streaming west (`d-meeting` 1); (2, 10 s) a long lens to the rise, two riders and a crowd, a hand pointing, no face held (2); (3, 9 s) the same, a rider turns and rides to the line (3, 4); (4, 8 s) the guns swing round and the first fires (5). `cues`: `snd-field-gun` at 28 s. `d-meeting` (5 lines, 32.3 s of captions). Silent two-shot: no one speaks in a caption |
| `c-end` | 63 s | The field at evening in sunset light: wounded carried under the pines, a water party moving along the road, the ridge guns standing cold, a burial party at a distance, the British campfires far east; no face is held. `d-end` (7 lines, 60.9 s) |
| `c-company` | 40 s | Landscape only: the ridge in the last light, the empty bridge, the road to the east. `d-company` (4 lines, 37.6 s). **No figure is held on any shot**, and no costume or ornament is shown for any Native person (NN 2.2 gap) |
| `c-legend` | 22 s | The player's hands on the sponge, the crew around the gun, a slow white-out. `d-legend` (2 lines, 17.5 s). What-if |

---

## 13. Triggers (`triggers`), in firing order

Conditions use only schema kinds. `repeat` triggers fire each time their condition goes from false to true (runtime: latched until the condition falls). **Alertness (ADR 0020 decision 7):** 2 at the start, 3 from `tr-n1` (the guns open), 1 from `tr-break`. Scripted deaths and wounds are `casualty` actions and never count toward `losses`. Timers advance only while the mission clock runs, so they hold during cutscenes and choice freezes (`runtime.ts`).

| id | `when` | `do` |
| -- | ------ | ---- |
| `tr-start` | objective `o-reach` active | `checkpoint cp-start`; `setAlertness 2`; `setEnvironment weather clear, hour 13.25, 1 s`; `setFlag bucket-full false`; `setFlag thirsty false`; `setFlag water-trips 0`; `startTimer t-thirst 180`; `showMarker m-spring`; `playDialogue d-spring` |
| `tr-fill` (repeat) | all of: inZone `z-spring`, flag `bucket-full` equals false | `setFlag bucket-full true`; `playSound snd-water-fill at m-spring`; `cancelTimer t-thirst`; `cancelTimer t-faint`; `setFlag thirsty false`; `startTimer t-thirst 180`; `hideMarker m-spring`; `showMarker m-crew` |
| `tr-gunner-b-go` | flag `bucket-full` | `setBehavior gunner-b goto:m-crew` |
| `tr-meeting` | objective `o-reach` complete | `cutscene c-meeting` |
| `tr-n1` | dialogue `d-meeting` done | `setEnvironment weather clear, hour 13.5, 1 s`; `setAlertness 3`; `startChoice n-water` |
| `tr-cannon` | timer `t-cannon` elapsed | `despawnGroup g-retreat`; `checkpoint cp-guns`; `setEnvironment weather clear, hour 14.0, 3 s`; `playSound snd-cannon-duel`; `playDialogue d-cannon`; `setObjective o-water-a active`; `setObjective o-water-b active`; `setObjective o-guns active`; `startTimer t-wound 35`; `startTimer t-hays 55`; `startTimer t-heat 80`; `startTimer t-word 105`; `startTimer t-greene 135`; `startTimer t-hedgerow 280` |
| `tr-deliver-crew` (repeat) | all of: any of (inZone `z-crew`, inZone `z-crew2`), flag `bucket-full`, flag `n1-done` | `addFlag water-trips 1`; `setFlag bucket-full false`; `playSound snd-water-pour at z-crew`; `hideMarker m-crew`; `showMarker m-spring` |
| `tr-deliver-care` (repeat) | all of: any of (inZone `z-wounded-lay`, inZone `z-aid`, all of (inZone `z-shade`, flag `heat-helped`)), flag `bucket-full`, flag `n1-done` | `addFlag water-trips 1`; `setFlag bucket-full false`; `playSound snd-water-pour`; `hideMarker m-crew`; `showMarker m-spring` |
| `tr-thirst` (repeat) | timer `t-thirst` elapsed | `setFlag thirsty true`; `playDialogue d-thirst`; `showMarker m-spring`; `startTimer t-faint 50` |
| `tr-wound` | timer `t-wound` elapsed | `casualty gunner-c wounded`; `setObjective o-gunner active`; `showMarker m-gunner`; `playSound snd-rail-splinter at z-crew2`; `playDialogue d-gunner` |
| `tr-gunner-carry` | interact `gunner-c` | `setFlag gunner-carry true`; `setBehavior gunner-c follow:player`; `showMarker m-aid` |
| `tr-gunner-safe` | all of: flag `gunner-carry`, inZone `z-aid` who `gunner-c` | `setFlag gunner-helped true`; `setBehavior gunner-c idle`; `playDialogue d-aid` |
| `tr-hays` | timer `t-hays` elapsed | `setBehavior hays patrol:p-hays`; `playDialogue d-hays` |
| `tr-heat` | timer `t-heat` elapsed | `casualty heat-man wounded`; `setObjective o-heat active`; `showMarker m-heat`; `playDialogue d-heat` |
| `tr-heat-carry` | interact `heat-man` | `setFlag heat-carry true`; `setBehavior heat-man follow:player`; `showMarker m-shade` |
| `tr-heat-safe` | all of: flag `heat-carry`, inZone `z-shade` who `heat-man` | `setFlag heat-helped true`; `setBehavior heat-man idle`; `playDialogue d-heat-safe` |
| `tr-word` | timer `t-word` elapsed | `setObjective o-word active`; `showMarker m-wagons`; `playDialogue d-word` |
| `tr-word-wagon` | all of: objective `o-word` active, inZone `z-wagons` | `setFlag word-given true`; `playDialogue d-word-wagon`; `showMarker m-crew` |
| `tr-word-back` | objective `o-word` complete | `playDialogue d-word-back` |
| `tr-greene` | timer `t-greene` elapsed | `setEnvironment weather clear, hour 15.0, 3 s`; `playSound snd-field-gun at z-combs`; `playDialogue d-greene` |
| `tr-hedgerow` | timer `t-hedgerow` elapsed | `setEnvironment weather clear, hour 16.3, 3 s`; `setBehavior g-hedgerow retreat:p-fall-back`; `playSound snd-rail-splinter`; `playDialogue d-fall` |
| `tr-n2` | dialogue `d-fall` done | `startChoice n-line` |
| `tr-charge` | timer `t-charge` elapsed | `checkpoint cp-line`; `setEnvironment weather clear, hour 16.6, 2 s`; `spawnGroup g-brit-charge`; `setBehavior g-brit-charge line-advance:m-bridge`; `playSound snd-shot-distant`; `playDialogue d-charge`; `startTimer t-canister 22` |
| `tr-canister` | timer `t-canister` elapsed | `playSound snd-canister at z-bridge`; `casualty g-brit-charge dead` count 4; `casualty g-brit-charge wounded` count 6; `setBehavior g-brit-charge retreat:p-brit-withdraw`; `casualty gunner-b wounded`; `playDialogue d-canister` |
| `tr-n3` | dialogue `d-canister` done | `startChoice n-sponge` |
| `tr-break` | timer `t-break` elapsed | `setEnvironment weather clear, hour 17.6, 3 s`; `setFlag british-break true`; `despawnGroup g-brit-charge`; `setAlertness 1`; `playDialogue d-break` |
| `tr-end` | all of: flag `british-break`, dialogue `d-break` done | `setEnvironment weather clear, hour 19.3, 4 s`; `cutscene c-end` |
| `tr-company` | dialogue `d-end` done | `cutscene c-company` |
| `tr-finish` | dialogue `d-company` done | `endMission o-pass-guns` |

`tr-thirst` is the only trigger that can start the fail clock; `fc-heat` reads `t-faint`. The deliveries read `n1-done`, which each N1 option and the hesitate result set, so no delivery happens before the choice. The what-if and the fails run from the node actions (sections 4 and 5) and `failConditions`.

---

## 14. Engine features M19 needs that do not exist yet

Everything below was checked against `src/` on 2026-12-08 by name (`src/gameplay` holds `boat`, `horse`, `mission`, `npc`, `player`, `speech` and `weapons`; `src/missions` the schema, runtime and validator); "none" means no match. **Needed** = the mission cannot ship as scripted without it. **Nice** = a fallback is written into the script.

| # | Feature | Why M19 needs it | Exists? | Priority | Fallback if late |
| - | ------- | ---------------- | ------- | -------- | ---------------- |
| 1 | **A carried bucket: fill at the spring, pour at a crew** (hold to pour, a full and an empty animation) | The core loop of the role | None. The script fills and pours by zone entry and the `bucket-full` flag (`tr-fill`, `tr-deliver-*`) | Nice | The script as written: arriving fills or pours, a sound and a marker flip mark it |
| 2 | **A weaponless role** (`rounds: 0`, no firearm item): empty hands, no fire input, no ammunition HUD | The player carries a bucket, not a musket | Partial. `RoleDef.rounds` of 0 passes the validator (M17 item 8); empty hands and a hidden ammunition HUD are not confirmed (M14 asked for a weaponless role in E-20) | **Needed** (a play check) | A musket item with `rounds: 0` carried slung and never raised |
| 3 | **A heat or thirst state** (drain, shade and drink restore, a HUD vignette, a faint) | The sheet's "heat is a stamina state" and its fail "down with the heat" | None. ADR 0012 S-29: v1 models no fatigue; WT 6.1 has a heat row (stamina drain) with no engine behind it | Nice | The thirst clock in 3.3 (`t-thirst`, `t-faint`, `fc-heat`); it is data only and is removed when a meter lands |
| 4 | **A hot, hazy summer look** (shimmer, a bleached sky, sweat-darkened coats, dust in the gun smoke) and a summer foliage kit | "Hot and humid, hazy" (MM Engine hints); a new set window | None. `Weather` has no humid-haze value; `setEnvironment hour` exists; `smoke.ts` exists | Nice (VFX); **Needed** (the summer kit, art) | `weather: 'clear'` at hours 13 to 17 with a warm grade; the set's autumn foliage recolored |
| 5 | **A gun crew service loop** (sponge, load, ram, vent, fire, run up) as an NPC behaviour, and **field guns firing on cue** with smoke and recoil | Three crews on the ridge and the guns at Comb's Hill | None. `six-pounder` is a prop id; `snd-field-gun` (M15) is a sound only (M17 item 12). WT 3.3 gives the loop times (G) | **Needed** (VFX and animation; casualties are scripted) | Crews `idle` with a looping work animation; fire is sound, smoke, a screen shake on a timer |
| 6 | **A heat-collapse animation** for `casualty wounded` (a slump and a hand to the head, no blood) and a distinct wounded-leg pose | `gunner-b` and `heat-man` collapse; `gunner-c` is wounded | None. `casualty` states are `wounded` and `dead` only (`schema.ts`) | Nice (art) | The wounded pose with no blood for all three |
| 7 | **Assisted walk** (E-08, S-20) for `gunner-c` and `heat-man` | `o-gunner`, `o-heat` | Asked in M11, M12, M15 and M17 (an art pair) | **Needed** | The man walks beside the player |
| 8 | **A level-side limit** that turns the player back at `z-front-of-guns`, the morass and the bridge | The player must not walk to the British lines | None in the schema: zones do not block. Terrain, fence and bank meshes can | **Needed** (level) | Fence runs and a steep bank on the east side of the ridge; the lieutenant's turn-back line `d-n2-leave` |
| 9 | **Counter-battery fire as a hazard**: shot landing and shells bursting near the player, with a small chance of a hit | "Shells burst on the ground", splinters | None as a player hazard (E-11 exposure is for musket fire) | Nice | Sound, dust and a screen shake only, no player damage (7.5) |
| 10 | **Dialogue overlap**: `playDialogue` calls within seconds of each other (timers are 10 s or more apart) | `d-gunner`, `d-hays`, `d-heat`, `d-word`, `d-aid` can overlap with play-driven lines | To check: the runtime's queue or overlap rule is not confirmed | Nice (check) | The staggered timers in section 13; `d-aid`, `d-heat-safe` and `d-word-wagon` are play-driven and are one or two lines |
| 11 | **Item, outfit, character and sound ids**: `water-bucket`, `dipper`, `camp-water-carrier`, `continental-private`, `continental-officer`, `continental-musket`, and five sounds | The cast and the loop | None in `SLICE_*` (only `redcoat-*`, `militia-man`, `civilian-*`, `sailor`) | **Needed** (art: ART-06, ART-07) | Recolors of `militia-man` and `redcoat-officer`; reuse `snd-shot-distant` and `snd-field-gun` |
| 12 | **A `sex: 'choice'` role that maps one outfit id to a man's and a woman's body** | The role is open to women | To check. The registry has `civilian-woman-working` and a man's `civilian-artisan`; no mission with `sex: 'choice'` is built yet | **Needed** (check) | Two outfit ids by sex chosen in the data task, if the resolver cannot map one |
| 13 | **A bridge, hedgerow, orchards, cornfield, pine wood and spring** (set #7 `m4`) | The map | None (level and art) | **Needed** | A flat bridge prop, a tree-line hedgerow and the set's existing woodlot |
| 14 | **A same-id mounted idle pair** (`washington`, `lee` on `horse-officer`) | The rise | Exists (ADR 0018 mounts for NPCs, S-19) | n/a | n/a |
| 15 | **A cutscene cue and narrator-only cutscenes** | `c-meeting` cue; `c-end`, `c-company` | Exist (`CutsceneDef.cues`, speaker `narrator`) | n/a | n/a |
| 16 | **`repeat` triggers with nested `any` and `all`, `cancelTimer` and `addFlag`** | `tr-fill`, `tr-deliver-*`, `tr-thirst` | Exist (`runtime.ts`: repeat latching, `cancelTimer`, `addFlag`; `runtime-conditions.ts` nests `any` and `all`) | n/a | n/a |

---

## 15. Sources used for this script

**Pages I re-opened on 2026-12-08 (W):**

- **W1.** American Battlefield Trust, "The Stockbridge Company": https://www.battlefields.org/learn/articles/stockbridge-company . The sentence "After the British surrender at Saratoga in 1777, the Stockbridge Company joined Washington's army at Valley Forge, fought at the Battle of Monmouth and joined Sullivan's Expedition against the Iroquois Confederacy" (the page's one use of "Monmouth"); the nation names the page uses ("Mahican, Housatonic, Wappinger, Tunxis and Shawnee tribes", "Stockbridge-Mohicans", "Mohican community"; "Munsee" only inside "Stockbridge-Munsee Community"); the two dates the page shows ("Updated November 13, 2026" and "November 17, 2024", no author). Institutional, not nation-run.
- **W2.** Stockbridge-Munsee Community, tribal history timeline: https://mohican-nsn.gov/tribal-history-timeline/ . The 1775-83 entry ("Stockbridge Indian companies serve in Siege of Boston, Saratoga (NY) Campaign, Battle of Kingsbridge (Bronx)"), the 1775 entry ("Mohicans serve in Battle of Bunker Hill"), the 1783 entry; no Monmouth entry (re-read as raw page text in MD-19b); its Present Day entry places the council fire in Shawano County, WI; its title and copyright line write the Community's name as "Stockbridge-Munsee Community | Band of Mohican Indians". Nation-run.
- **W3.** National Park Service, Valley Forge, "American Indian Allies at Valley Forge": https://www.nps.gov/vafo/learn/historyculture/americanindians.htm . "These allies included large numbers from the Oneidas, Tuscaroras, Mohicans, and the Stockbridge-Munsee Nations"; thirty-four of the original fifty returned home in mid-June; no mention of Monmouth. Institutional.
- **W4.** Stockbridge-Munsee Community, official website: https://mohican-nsn.gov/ . Cross-check only (MD-19b): the same written name in its copyright line, and a PO Box in Bowler, WI. No claim rests on it and it is not in `sources`. Nation-run.

**MM sources by number** (see `docs/research/battles/monmouth.md`, which opened each on 2026-12-03; I opened none of these again): [1] ABT battle page; [2] ABT "In the Heat of the Moment"; [3] ABT Molly Pitcher; [4] ABT Lee; [5] Dearborn's journal; [6] ABT map page; [7] JAR on the meeting; [8] JAR on the swearing; [9] JAR on the wagons; [10] JAR on Hays; [11] Prologue; [12] Washington's report, HistoryCentral; [13] Lt. Hale; [14] American Heritage; [15] HistoryNet; [16] Warfare History Network; [17] Continental Line; [18] Encyclopedia.com; [19] Monmouth Timeline; [20] Gloucester City Historical Society; [21] NPS Black Patriots; [22] NPS Patriots of Color at Valley Forge; [23] ABT integrated army; [24] NWHM; [25] LOC folklife blog; [27] ABT Charles Lee; [28] ABT Dearborn; [29] ABT Stockbridge Company (W1 re-reads it). [26], [30] to [35] are search-only or 403 in MM, and **no claim here rests on them alone**.

**Other research docs read:** `people.md` Part 5 (Washington, Knox, Hays and Corbin), Part 7 (Dearborn, Lee, Hays); `timeline.md` Section 5 (the Monmouth row and the approved-list check); `weapons-and-tactics.md` 3.3, 4.7, 6.1 (rows 5, 9, 22, 30, 36, 39) and 7; `uniforms-and-clothing.md` (women, Continental, the "Monmouth cap"); `maps-and-geography.md` 6.7; `native-nations.md` 1.9, 2.1 to 2.5, 3, 4.1 and 4.2; `campaign-outline.md` M19 and Section 4; `docs/decisions/0012`, `0019`, `0020`, `0022`; the M13 to M17 scripts as format models (M17 and M16 closely; M17's missing History Notes section 10.1 was restored in MD-19b: section 16, Q10); `src/missions/schema.ts`, `grading.ts`, `validate.ts`, `runtime.ts`, `runtime-conditions.ts`, `registries.ts` and `data/registries.ts`.

**Facts not in the research docs (all marked G in the script):** the player's crew, officer and every named composite, the bucket loop, all coordinates and zone sizes, the folded distances, the spring's and the aid station's and the wagons' positions, the lieutenant's orders, the thirst clock values, the alertness settings, the wounded gunner, the man down with the heat, the surgeon's mate, the teamster, the fallen gunner at N3, the timing of the caption triggers inside the 280 s window, the sunset light for the end card, and the hot clear sky. **Items still to verify before data lock (S or G):** Lee's and Tilghman's words against the court-martial proceedings; Dearborn's two phrases against the journal; Continental dress and camp women's dress at a museum; the park's walking-tour leaflets and LiDAR for the ridge, bridge, rise and Hedgerow.

---

## 16. Data notes and open questions (for MD-19b, `src/missions/data/m19-the-hottest-day.ts`)

1. **Registry.** `continental-private`, `continental-officer`, `camp-water-carrier`, `water-bucket`, `dipper`, `continental-musket` and the five sound ids (`snd-cannon-duel`, `snd-canister`, `snd-rail-splinter`, `snd-water-fill`, `snd-water-pour`) are not in `SLICE_REGISTRIES`; the validator will reject them until they are added (section 14, items 11). `side: 'patriot'` on the role and cast; **no `camp` anywhere** (no Native actor).
2. **Spawn inside `z-spring`.** `tr-fill` fires at the start because the player spawns in `z-spring` with `bucket-full` unset (an unset flag matches `equals: false`, `runtime-conditions.ts`). Keep the spawn inside the zone, and keep `tr-start` first in the trigger list.
3. **Flag and timer ids** are in 7.4. `water-trips` is a number; `addFlag` treats an unset flag as 0, so `setFlag water-trips 0` is for clarity.
4. **Expected validator warnings.** N1 and N3 have no `historical` option (accepted, as M12 S-55); N2 has one (`stay`). Tone mix: N1 heroic, neutral, dark; N2 heroic, neutral, dark; N3 heroic, neutral, dark. `o-fail-heat` is reachable through `failConditions`; `o-wi-sponge` through `endMission`. No Native actor, group or role exists, so no camp warning arises.
5. **Triggers.** About 30 triggers, four of them `repeat` (`tr-fill`, `tr-deliver-crew`, `tr-deliver-care`, `tr-thirst`).
6. **Counts.** 71 caption lines (main path 344.6 s of caption time, 111.8 s more on branches). Tags: P 31, I 34, S 2, V 4, no G in lines.
7. **Lines kept out on purpose:** "Washington swore at Lee" as fact; "damned poltroon"; "swore like an angel"; Lee called a coward or a traitor; Hays promoted, Hays named with a husband's first name, or Hays at the player's gun; the water carrier named; "most of the dead died of heat"; any American heat count; a named gun on a named hill; Lafayette at the meeting; Steuben on the field; "the first American victory in the open field"; Washington's horse; any Native soldier on the field; any word for a Native person beyond the quoted Community and Trust text; "Wappinger" or any composition for the Stockbridge Company.
8. **CREDITS rows:** K1, K2 and K3 were widened in MD-19b and no new row was added (section 9.1); the Native table stays at 75 data rows. Non-Native sources go in the History Notes `sources` list only (CREDITS has no table for them).
9. **Sheet differences for a later sync of `campaign-outline.md`:** the twelve numbered in "Changes from the outline sheet".
10. **Questions for the architect (recommendation in each).**
    - **Q1. Mary Hays on screen.** A silent woman with a pail shown as "A woman of the artillery camp" and named only by the narrator as tradition (this script), or no figure and a History Note only. *Recommend the silent figure:* the sheet says NPC, the HUD never states the name as fact, and the narrator line carries the label.
    - **Q2. The thirst clock.** A data-only fail clock (this script) or no heat fail until the engine has a meter. *Recommend keep the clock:* it keeps the sheet's "down with the heat" fail and the Parsons fail message; it is easy to remove.
    - **Q3. The mission clock is 7 min 21 s.** Wall time is 11 min 8 s, inside the sheet's 10 to 13 and ADR 0011 R-B's wall-time floor. *Recommend accept;* if the clock must reach 8 minutes, lengthen `t-hedgerow` by 40 s (wall 11 min 48 s).
    - **Q4. Three grade metrics.** `objectives` 35, `optional` 30, `choices` 35 (this script) or add `casualties` once E-11 counts crew losses. *Recommend keep:* nothing in play kills a crew member, so `casualties` would always read full.
    - **Q5. N1 scores both "first" options at +1.** *Recommend keep:* the sheet marks both H and no source says which came first; the choice is the narrator's line and a marker.
    - **Q6. A Kingsbridge pointer.** The Stockbridge caption stops at Monmouth (this script). *Recommend no pointer:* Kingsbridge needs its own Tier B check and the NPS Kingsbridge rows, which are not in CREDITS.
    - **Q7. A place for the Community in the present-day line.** None printed (this script and ADR 0019). **MD-19b correction:** the Community's own timeline (K1) says its "Council Fire and Seat of our government persists in Shawano County, WI", and the ABT page says the Community is "located in Shawano County, Wisconsin", so a place can be sourced now. *Recommend leaving it out* as ruled, unless the architect wants "in Shawano County, Wisconsin" added, with the Community's own words as the source.
    - **Q8. Re-read the Community timeline** for any Monmouth entry. **Done in MD-19b (2026-12-08):** the page was fetched as raw HTML and read as text; "Monmouth" is in neither, so row 2 of the Tier B checklist stands and `d-company` 1 is unchanged. Re-open the page at data lock, since it carries a 2026 copyright and may be edited.
    - **Q9. The Hale line in `d-charge`.** It names Lieutenant Hale and the five miles over sand from his letter. **Re-read as raw page text in MD-19b: the line passes.** The letter says "five miles", "nothing but sand" and "not a drop of water"; the caption says "his men" where Hale writes "we" and "our Battalion", and "of a grenadier battalion" is a reading (limit 16). *Keep as P.*
    - **Q10. M17's History Notes section.** `m17-bemis-heights.md` has no section 10 or 10.1 (headings jump from 9.1 to 10.2): the card text, the `dramatized` lines and the sources list are missing. **Resolved in MD-19b (2026-12-08):** section 10, 10.1 (the card, 191 words with `dramatized`, and 23 sources) and four added limits rows (15 to 18) are restored in `m17-bemis-heights.md` from that doc's own 10.2 limits, 9.1 checklist, section 15 sources and captions.

### 16.1 Not touched

`docs/missions/campaign-outline.md` (historian A), `src/`, the ADRs, `docs/STATUS.md`, `docs/TASKS.md`, `docs/HANDOFF.md`, `docs/research/*` other than the two stale lines named in Changes 12, which MD-19b corrected (`weapons-and-tactics.md` and `timeline.md`); `docs/research/battles/monmouth.md` still carries the "Mohican, Munsee and Wappinger men" attribution to ABT noted in section 9.1.

## 17. Data file notes and deviations (MD-19c, `src/missions/data/m19-the-hottest-day.ts`, 2026-12-09)

The typed file is written and validated against `M19_REGISTRIES` in the new `src/missions/data/registries-m19.ts` (no errors; two accepted warnings, `choices[0]` and `choices[2]: no option is marked historical`). It is covered by `tests/unit/mission-data-m19.test.ts` (44 tests, including runtime playthroughs for an S run, hoarding, the thirst warning and then the heat fail, the meter reset, the sponge what-if and a killed run). It is listed in `unreleased.ts` and not exported from `data/index.ts` (ADR 0014). Counts: 71 caption lines in 34 groups, 10 actors, 9 groups, 5 cutscenes, 4 checkpoints, 27 triggers, 7 objectives (4 primary, 3 optional), 3 nodes (4, 3 and 4 options), 4 outcomes.

1. **No new source checks.** The data follows the script as left by MD-19b; nothing was re-opened at data lock. Run the usual quote check before release, and re-open the Stockbridge-Munsee page named in the Tier B notes.
2. **Heat is a meter, not a clock.** `meters: [{ id: 'thirst', label: 'Thirst', start: 0, rate: 0.0044 }]` replaces the script's `t-thirst`, `t-faint` and the `thirsty` flag. `tr-fill` resets it (`meter`, `set: 0`), `tr-thirst` is a repeat trigger at 0.78 and `fc-heat` fires at 1. This needs the Thirst meter on the HUD (E-21b meter exists; the display is the engine side).
3. **Deliveries.** A `guns-open` flag, set at `tr-cannon`, gates deliveries in place of `n1-done`.
4. **Washington and Lee** are hidden actors that spawn at `tr-meeting` and despawn at `tr-cannon`. The teamster is `civilian`. The `c-intro` cue was removed.
5. **Sponge what-if.** `n-sponge` has four options, one of them the `place` what-if that ends the mission as a discovered branch with no grade.
6. **Role.** `sex: 'choice'` with one water-carrier outfit, `rounds: 0`; no stages and no segments. Alertness runs 2, then 3, then 1.
7. **History Notes.** Limits 21 ("search summary" reworded), sources 25. `d-company` names Kingsbridge once, as the Community timeline's own place name.
8. **Registries.** `registries-m19.ts` adds the outfit `camp-water-carrier`, the items `water-bucket` and `dipper`, and the sounds `snd-cannon-duel`, `snd-canister`, `snd-rail-splinter`, `snd-water-fill` and `snd-water-pour`. `snd-field-gun` is not registered; `snd-guns-percy` is used.
9. **Terrain id.** `set-07-delaware-m4` follows the outline's numbering and is likely not in `packs.json` yet.

**Engine needs (section 14, updated, for E-20).** A weaponless role; a single outfit mapped to a man and a woman (`sex: 'choice'`); the Thirst meter on the HUD; the assisted walk for `mate-2`, `gunner-c` and `heat-man`; a heat-collapse pose; a bucket fill and pour animation (optional); the gun-crew service loop and field-gun fire effects; a level-side block at `z-front-of-guns`; faces in the pool as in M18.

**Update 2026-12-11 (MD-07 audit, coordinator rule).** N1 `crew` and N3 `water` are now marked `historical` as the likeliest readings; the two accepted warnings are gone and a limit says no source records who watered whom or who served the gun. The game does not say the act happened.


**Update 2026-12-11 (MD-16).** `t-cannon` is 6 s for the crew option, 5 s for the wounded option and 4 s on the hesitation (was 3), so `d-cannon` follows the answer. The guns open 1 to 3 s later.

## 18. Walked beats added 2026-12-17 (length work)

Data: `src/missions/data/m19-the-hottest-day.ts`. The cannonade window is now 430 s (`t-hedgerow`, was 280), `o-water-b` needs 6 trips (was 4).

- **The third crew** (`o-crew3`, primary, `z-crew3` (-220, 70), `m-crew3`; timer `t-crew3` 150 s): the lieutenant sends a bucket to the south end of the line. Uses the existing `g-crew3`. About 90 s round trip from the spring.
- **A second box of cartridges** (`o-boxes`, optional; timer `t-boxes` 235 s): from the wagons to the next crew (`m-boxes-crew` at `z-crew2`). About 100 s.
A new limit (the 23rd) says both are the game's tasks.
