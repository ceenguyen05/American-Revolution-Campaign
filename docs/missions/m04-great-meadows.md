# M4. Rain on the Great Meadows (`a2-great-meadows`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-04). Data: `src/missions/data/m04-great-meadows.ts`, names in `registries-a2.ts`, tests in `tests/unit/mission-data-m04.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). **Tier A** for the Half King beat (`native-nations.md` Part 4, ADR 0011 D-14, ADR 0021 D-45, ADR 0022): a named, non-playable presence, sourced words only, no outreach, no claim of review. Sources: `docs/research/battles/great-meadows.md` (`GM`), `docs/research/native-nations.md` 1.1 and 2.1 to 2.5, the outline sheet (`OUT`, `campaign-outline.md` M4), and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

Two events five weeks and seven or eight miles apart, joined by a card. You are an invented private in Captain Adam Stephen's company of the Virginia Regiment, with a flintlock and 12 cartridges. **The Glen (stage 1, 0.40 km2).** A night march behind a messenger (the Park Service handbook's Silverheels, no words, no nation), the Half King's camp before dawn with Monacatoocha, the ledge above the ravine, the volley held until the word, a neutral card on Jumonville's death with no scene, and the prisoners kept together until they go east. **The Meadows (stage 2, 0.60 km2).** The trench, the rain, the call "Voulez-vous parler?" seen from the line, the table where the French text calls Jumonville's death an "assassinat" and the English officers hear "death," and the march out. Six choice nodes, two passes, two fails and no what-if (the outline's was cut, row 9). No kill score, nobody is shown hit or killed. Length 12 to 15 minutes (section 2).

## Changes from the outline sheet (OUT, M4)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Terrain "two stages, set #3" | `set-03-frontier-m4` (Glen, 630 x 630 m, 0.40 km2) and `set-03-frontier-m5` (Meadows, 775 x 775 m, 0.60 km2); `m1` Oriskany, `m2` Lehigh, `m3` Valley are taken | ADR 0012 S-50 |
| 2 | Native party "ten or eleven warriors" | The caption gives the handbook's ten or eleven and Dixon's "less than a dozen," and the Half King's band is six shown; the word "warriors" appears only inside the quotation of a source and not at all in play text | `native-nations.md` 2.4 |
| 3 | Card gives the Park Service's shot line "a shot was fired and no one knows by whom" | The page re-read today reads "A shot was fired, no one really knows by whom" and the caption uses that | Verbatim |
| 4 | Jumonville card "was wounded in the fight and died at the Glen ... Washington said the French were killed in a skirmish" | The card gives the counts (Park Service 13 dead and 21 taken, Washington ten and 21), the French account, Washington's journal, Monacatoocha's quoted words and "Historians do not agree"; it does not say he was wounded in the fight | No page re-read says it |
| 5 | Half King sentence "from his own letter" | Kept, set at the camp by the game, said so on screen, with the letter's printed capitals ("Strike Us") | Dixon's printing |
| 6 | Misfire at the Glen cut | Cut. A fire lit on the march is a grade penalty only | No misfire or fire is recorded |
| 7 | Node 3 "stand aside while they are claimed (B, fail)" | Kept as `o-fail-prisoners`; the Half King's party is named only in the card and the notes | No harm to a prisoner is shown |
| 8 | Node 6 "drink from the rum cask (B)" | Kept; the rum is graded once through weights and a pass capped at B | The outline's rule |
| 9 | What-if: a messenger at dawn | **Cut** (coordinator ruling 2026-12-10): no source has a private or anyone on the ledge calling for a messenger. The volley node has three options. Contrecoeur's orders to Jumonville are in the notes only | A what-if needs a source for the act |
| 10 | Carry a wounded man (optional) | An actor and an `assist` pair to the storehouse; a node option also completes it | A private who helps a wounded man |
| 11 | The table as two cards "seen from the line" | `c-table`: the French text, the English hearing, Washington signs; Stephen's candle and Van Braam's three crossings are in the notes, not quoted | Alberts was not re-read |
| 12 | Fails: broken line or out of powder before dark, or prisoners lost | `fc-line` (the player leaves the fort while the French are out) and `fc-prisoners`; running out of rounds only fails the objective `o-line` (a grade penalty), so firing early at the Glen cannot fail the mission (coordinator ruling 2026-12-10) | Live tests; a grade penalty is the proportion |
| 13 | Hero name | Not applicable: the private has no picked name | Act II roles are standalone |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a2-great-meadows`, 2, 4 |
| `title`, `date` | Rain on the Great Meadows; 1754-05-28 to 1754-07-04, label "May 28 and July 3, 1754" |
| `place` | Jumonville Glen and the Great Meadows, the Laurel Highlands, Pennsylvania (39.81, -79.59, a reference point) |
| `role` | A private in Adam Stephen's company, Virginia Regiment (invented), male, side `british`, outfit `virginia-provincial`, `militia-musket`, `cartridge-box`, `powder-horn`, 12 rounds |
| `targetMinutes` | [12, 15] |
| `map` | `set-03-frontier`, `set-03-frontier-m4`, 630 x 630 m; spawn (-282, 248) facing north-east, 22:30, storm, summer |
| `stages` | `st-meadows`: `set-03-frontier-m5`, 775 x 775 m, 17:00 on 2 July, overcast; card "July 2, 1754" |
| `intro` | `c-intro`, 42 s (three shots), three narrator captions |

**Light.** Sunrise about 04:35 and sunset about 19:18 on 28 May, 19:31 on 3 July (computed, `GM`). The moon on 27 May is a waxing crescent behind rain; full on 3 July behind rain. The Glen night is black; the ledge at 07:00 is damp and overcast (G; no source gives the dawn weather); the Meadows is rain-grey all day, a storm by evening.

**Map geography (all G).** Glen: a wet trail from the south-west edge (-290, 250) to the Half King's camp (-20, 70), then north-east to the ledge (60, -70); the ravine lies to the east with its camp at the bottom and its far end at (250, -110); the road east is (300, 0). Meadows: the stockade (16 m across, `z-fort` r 44 with the trench ring) at the centre, the run beside it, the storehouse (4, -3), the southeast woods about 55 m away at (58, 52), the southwest hillside at (-250, 140) and the road from Gist's from the west. The seven-mile march and the 550 m of the French first fire are cards.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 42 |
| 1. The march | `d-march`, N1, walk about 330 m | 130 |
| 2. The camp | `d-camp`, `d-band` | 70 |
| 3. The ledge | walk 160 m, `d-ledge`, N2, the wait (9 s), `d-order` | 120 |
| 4. The card and the prisoners | `c-glen-card` 42 s, `d-prisoners`, N3, `d-east` | 130 |
| 5. The weeks | `c-weeks` 36 s, stage card | 50 |
| 6. Before the attack | `d-trench`, N4 | 60 |
| 7. 3 July | `d-attack`, the wounded man, `d-rain`, N5, `d-evening` | 140 |
| 8. The parley | `d-parley`, N6, `c-table` 28 s, `d-terms` | 80 |
| End | `c-end` 42 s | 42 |
| **Total** | | **about 860 s (14.3 min)** |

If it runs over, shorten `d-weeks` line 1, then drop the optional `o-table`.

## 3. Intro, objectives, fail, checkpoints

**Intro (42 s).** The wet trail, the camp, the ledge. Three narrator lines: the disputed Ohio country; the Half King's trip to Fort Le Boeuf; who you are, said to be made up.

**Objectives.** Primary: `o-follow` (follow the messenger to the Half King's camp), `o-volley` (take your place on the ledge and wait for the word), `o-prisoners` (keep them together until they go east; fails at `prisoners-lost`), `o-line` (hold your place in the line in the rain; fails when the player has no rounds left while the French are out and before the parley; a broken line, the player outside `z-fort` while `fighting`, ends the mission through `fc-line`), `o-terms` (stay in the fort until the terms come back; active from the parley, `tr-parley`). Optional: `o-carry`, `o-dry`, `o-table` (active from the parley, done when the text is read at the table).

**Fail.** `fc-prisoners` (N3 `aside`) and `fc-line` (the player is outside `z-fort` while `fighting`), giving `o-fail-prisoners` and `o-fail-line`. Having no rounds before the parley fails only the objective `o-line`.

**Checkpoints.** `cp-march`, `cp-camp`, `cp-ledge`, `cp-meadows`, `cp-attack`, `cp-evening`, `cp-table`.

## 4. Choice nodes (six)

| Node | Prompt | Options (tone, weight) | Marked historical, and why |
|---|---|---|---|
| `n-march` | The path, the dark, the messenger | **follow** silent (heroic, +1); **lag** (neutral, -0.25); **fire** a light (dark, -1, grade only) | `follow`: the party kept a one-man path, and a few lost it; no private is on record |
| `n-volley` | The French below, the line waiting | **hold** until the word (heroic, +1); **early** (neutral, -0.5); **keep** firing after they run (dark, -0.75) | `hold`: Washington ordered the volley and the line fired together; nobody records a private firing early |
| `n-prisoners` | The Half King's party asks for them | **keep** together (heroic, +1); **look** away (neutral, 0); **aside** (dark, -1, fail) | `keep`: Washington refused the demand (Alberts, carried) |
| `n-before` | The regiment is back at the Meadows | **dig** the trench (heroic, +1); **forage** (neutral, +0.25); **cut** the trees (neutral, +0.25) | `dig`: the outer trench was dug on 1 and 2 July |
| `n-rain` | The rain, the wet powder | **dry** cartridges (heroic, +1); **long** range (neutral, 0); **rum** (dark, -1) | `dry`: the work of the day; nothing records what any private did |
| `n-hour` | The parley called | **hold** your place (heroic, +1); **wounded** help (heroic, +1); **rum** (dark, -0.75) | `hold`: a private could not accept or refuse the parley |

Hesitation: -0.25 at each node. The march, the volley and the prisoners stages are separate loads from the Meadows. Choices change nothing outside M4 (never M5).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-line` | pass | the terms back, no rum |
| `o-pass-rum` | pass, cap B | the terms back, any rum |
| `o-fail-prisoners` | fail | `fc-prisoners` |
| `o-fail-line` | fail | `fc-line` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the march: `d-march`, `d-n1-follow`, `d-n1-lag`, `d-n1-fire`, `d-n1-hesitate`; the camp: `d-camp`, `d-band`; the ledge: `d-ledge`, `d-n2-hold`, `d-n2-early`, `d-n2-keep`, `d-n2-hesitate`, `d-order`, `d-glen-card`; the prisoners: `d-prisoners`, `d-n3-keep`, `d-n3-look`, `d-n3-aside`, `d-n3-hesitate`, `d-east`; the weeks: `d-weeks`; the Meadows: `d-trench`, `d-n4-dig`, `d-n4-forage`, `d-n4-cut`, `d-n4-hesitate`, `d-attack`, `d-rain`, `d-n5-dry`, `d-n5-long`, `d-n5-rum`, `d-n5-hesitate`, `d-evening`, `d-parley`, `d-n6-hold`, `d-n6-wounded`, `d-n6-rum`, `d-n6-hesitate`, `d-table`, `d-terms`; the close: `d-end`.

**Attested (each with its source).** Toner's 1893 edition of the journal as printed in French in 1756: "in a heavy rain, and in a night as dark as pitch, along a path scarce broad enough for one man"; "sometimes fifteen or twenty minutes out of the path"; "we concluded to attack them together"; "I then ordered my company to fire"; "wilfully, or ignorantly, deceived by our interpreter" (1757). Dixon (2007): the Half King's letter of April 1754 ("We have been waiting this long time for the French to Strike Us ... Be strong, and come as soon as possible."); Monacatoocha's "had blooded the Edge of his Hatchet a little"; "less than a dozen"; "Voulez-vous parler?"; Villiers's force and the nations with it. The Park Service: "A shot was fired, no one really knows by whom"; 13 dead and 21 prisoners; "all-night march"; the capitulation's "assassination," "loss" or "death of," the signatures; Tanaghrisson "a Seneca who was chosen by the Haudenosaunee"; "French acted as great Cowards and the English as Fools." **Invented, and said so in the History Notes:** every line the sergeant and the player speak; Washington, Stephen, Mackay and Van Braam have none.

## 7. Grading

Weights: objectives 35, optional 20, choices 45. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. Caps: `o-pass-rum` B.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `sergeant`, `sergeant-2` | a sergeant of your company | `virginia-provincial` | Invented; the only speaker apart from the Half King |
| `silverheels` | Silverheels | `trade-cloth-man` | Named by the Park Service handbook; no line, no nation |
| `half-king` | The Half King (Tanaghrisson) | `seneca-man` | `side: native`, camp `crown`; one attested sentence |
| `monacatoocha` | Monacatoocha | `oneida-man` | camp `crown`; no line |
| `washington`, `washington-2`, `mackay`, `van-braam` | named officers | `virginia-provincial`, `redcoat-line-infantry` | No lines; Mackay is the South Carolina captain |
| `g-virginians-glen` (14), `g-band` (6), `g-french-glen` (14), `g-prisoners` (8), `g-escort` (4) | the Glen | `virginia-provincial`, `trade-cloth-man`, `french-marine` | Unarmed or ordered; no one is hit |
| `g-garrison` (16), `g-mackay` (6), `g-french-sw` (10), `g-french-se` (10), `g-french-nat` (6) | the Meadows | `virginia-provincial`, `redcoat-line-infantry`, `french-marine`, `canadian-militia`, `trade-cloth-man` | `g-french-nat` is camp `against-crown` |

## 9. Depiction

The Half King's band and the Native men with Villiers are people with aims of their own: Dixon reads the Ohio nations' acts as their own policy. They wear the plain NPS-documented trade-cloth kit (linen shirt, wool breechclout, leggings, garters, moccasins, matchcoat), with no feather war bonnet, no paint as a villain marker, no scalping, no war cry, no stripes under the eyes. The Half King is `seneca-man`, Monacatoocha `oneida-man`, everyone else `trade-cloth-man`; no named man's dress is in any source, so every build is provisional. The game never shows the killing at the Glen: the card is narration over the sky and the trees, no caption makes the Half King say the deserter's line, and "murdered" and "assassinated" never appear in the narrator's voice.

## 10. History Notes card and honest limits

The card is within 200 words. Twelve limits (the data file has the text): Jumonville (three accounts); the Half King and the nations; the Native men with Villiers; the Glen; the march and the weather; the Meadows; the table and the word; what "historical" means; the what-ifs and the game's rules; who is invented; present-day nations; what was re-read and what was carried. Twelve sources: Toner; Dixon; four Park Service pages; Alberts; the Tilberg handbook; the Dictionary of Canadian Biography; and the home pages of the Seneca Nation of Indians, the Seneca-Cayuga Nation and the Oneida Indian Nation.

## 11. Asset needs

New: the character `virginia-provincial` and outfit of the same name (plain provincial wool and linen; no source gives the regiment's dress in 1754), `french-marine`, `canadian-militia`, `trade-cloth-man` (the plain kit, heads varying); `seneca-man` and `oneida-man` already exist (M16). From set 3: a wet forest trail, a ravine with a ledge and boulders, a small rock shelter, a meadow with a run, a 53-foot stockade of split oak with a 14-foot storehouse inside, an outer trench that fills with water, the southeast woods. Rain, standing water, a low brown-grey light; a swivel gun prop; a table with one candle.

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Terrain ids and layouts.** `set-03-frontier-m4` (Glen) and `-m5` (Meadows); the layouts are in `src/level/layouts/great-meadows-m4.ts`, with the ravine's far end, the ledge and the trench ring; the Glen crop is 0.40 km2 and the Meadows 0.60 km2.
2. **A fire lock until the word.** `weaponLock fire` is on from the start and off at `tr-order`; the early option lifts it. It carries over the stage change, so `tr-attack` lifts it again.
3. **Native camps.** The Half King's band `crown`, the French-allied men `against-crown` (the engine's two camps, ADR 0020 decision 10), and `french` as a fighting side against `british`.
4. **`flee`, `skirmish`, `column-march`, `line-hold`** for the French, the band and the garrison; unarmed prisoners and an escort.
5. **A wet-powder rule** at the Meadows (a misfire chance that rises with time in the trench; a `dry` flag lowers it) and standing water (0.2 m rising to 0.5 m).
6. **`pair assist`** for the wounded man to `m-store`, and `unpair`.
7. **A cutscene with no scene.** `c-glen-card` looks at the sky and the trees; the camera never shows the ravine floor.
8. **Sounds** (`A2_SOUNDS`): `snd-rain-forest`, `snd-rain-heavy`, `snd-swivel-gun`, `snd-drum-french`, `snd-volley-small`, `snd-musket-wet`, `snd-trench-water`. No whoop, war cry, flute or Native music.
9. **Timers during cards:** `t-order`, `t-after`, `t-east`, `t-rain` assume the clock stops during a cutscene and a choice card.

## 13. Triggers (in firing order)

`tr-start`, `tr-n1`, `tr-camp`, `tr-band`, `tr-ledge`, `tr-n2`, `tr-order`, `tr-after`, `tr-n3`, `tr-send`, `tr-east`, `tr-meadows` (cutscene, stage, spawns), `tr-n4`, `tr-attack`, `tr-rain`, `tr-n5`, `tr-evening`, `tr-parley`, `tr-n6`, `tr-wounded-pair`, `tr-wounded-home`, `tr-table`, and two endings `tr-end-clean`, `tr-end-rum`, each playing `c-end`.

## 14. Sources used for this script (re-opened 2026-12-10)

- Toner (1893), the journal. https://archive.org/details/journalofcolonel00wash (the full-text stream, characters 0 to 200,000, read through a fetch tool: the night march, "we concluded to attack them together," "I then ordered my company to fire," "about sun-rise we arrived at the Indian camp").
- Dixon (2007). https://www.npshistory.com/publications/fone/ph-v74n3-2007.pdf (the PDF text extracted locally: the letter dictated by the Half King; Monacatoocha to Governor Morris; "less than a dozen warriors"; "Thirty-two French soldiers, under the command of Ensign Coulon de Jumonville"; Davison's "Eight Indians who did most of the Execution"; Villiers's "six hundred French and Canadian soldiers, and approximately one hundred Indians" and the nations; "Voulez-vous parler?").
- National Park Service: Jumonville Glen (13 dead, 21 prisoners, "A shot was fired, no one really knows by whom," "all-night march," "stormy"); Articles of Capitulation ("assassination," "loss" or "death of," the signatures, "eight o'clock at night"); Tanaghrisson ("a Seneca who was chosen by the Haudenosaunee"; died 4 October 1754 at Harris's Ferry; the unsourced "killed, boiled and eaten his father"; "great Cowards ... Fools").
- Home pages of the Seneca Nation of Indians (https://sni.org/), the Seneca-Cayuga Nation (https://dev.sctribe.com/heritage/history.php) and the Oneida Indian Nation (https://www.oneidaindiannation.org/), loaded on 2026-12-10. Nothing from them is quoted.
- Carried from `great-meadows.md` and not re-read: Alberts (the 1975 handbook is over the reading tool's size limit), the Tilberg handbook, the Jumonville page and the Dictionary of Canadian Biography.

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no errors and no warnings: every node has a marked option (the coordinator's rule).
2. The Native pools: `trade-cloth-man` is a new generic id for Silverheels, the band and the French-allied men; art may make it more than one pool. `seneca-man` and `oneida-man` come from M16.
3. The Park Service page re-read for the Glen gives no mileage and no Native count; the outline's "seven miles" and "ten or eleven" are from the handbook (carried). The data states the handbook figure and says so.
4. Closed 2026-12-10 (coordinator): the messenger what-if is cut and running out of rounds is a grade penalty only. M4 therefore has no what-if outcome; the Lead may wish to add one later if a source supports an act a private could do.

**Update 2026-12-11 (MD-07).** The narrator's "the Indian camp" is now "the Half King's camp" in the captions and the notes (the word "Indian" stays only in names and quotations).

**Update 2026-12-11 (engine actions).** The Meadows trench now rises by `setWater` (absolute surface height in metres over the -0.75 m floor): -0.55 (0.2 m deep) at the attack, -0.40 over 120 s at the afternoon rain, -0.25 (0.5 m deep) over 90 s toward evening. `powderDry` is false at the attack and follows N5: `dry` sets it true; `long`, `rum` and the hesitation set it false. `setWater` moves the **main** water plane, and the Meadows layout declares only local water bodies, so the level worker must give the layout a main water (or route the action to the trench body) for the rise to show.


**Update 2026-12-11 (MD-13).** `o-terms` (primary) and `o-table` (optional) are now activated in `tr-parley`; neither was ever active, so the HUD never showed them and they could not complete.


**Update 2026-12-11 (MD-16).** `t-after` 20 to 22 s and, on the early volley option, `t-order` 3 to 8 s, so the next caption starts after the last one ends.

**Update 2026-12-11 (MD-22).** The `d-n3-keep` caption no longer says "The Half King's party gives way": the sources record that Washington refused the demand, not what the party did next, so the line stops at "You stand with the prisoners until the escort comes."
