# M1. The Walk (`a1-the-walk`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-01). Data: `src/missions/data/m01-the-walk.ts`, names in `registries-a1.ts`, tests in `tests/unit/mission-data-m01.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). **Tier A** (`native-nations.md` Part 4, ADR 0011 D-14, ADR 0022, ADR 0024 D-52 to D-55): the one mission led by a Native character. Sources only, no outreach, no claim that any nation or community reviewed it. Sources: `docs/research/battles/walking-purchase.md` (`WP`), `docs/research/native-nations.md` 2.1 to 2.7 and 1.2 (`NN`), the outline sheet (`OUT`, `campaign-outline.md` M1), and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

One map and one role. You are an invented young Lenape person of a town near the Lehigh, sent at midday on 19 September 1737 (Old Style; 30 September by our calendar) to the ford to be a witness and messenger. The Penns' men are walking off "as far as a man can go in one-day-and-a-half" from a draft deed that the Delaware Tribe of Indians says was falsely represented as a contract. Three young Lenape men named by the sachems, John Combush, Neepaheilomon (Joe Tuneam) and Tom, are with the walkers. You meet them at the ford, see the crossing, choose how closely to stay with it, come home by nightfall and give the account. You never walk the line, measure, sign, ride or race. No weapon, no kill score, no distance counter and no acreage overlay. Every Lenape speech line is either one of five attested short sentences (flagged `attested`) or invented, plain and listed as invented. Length 10 to 12 minutes (section 2).

## Changes from the outline sheet (OUT, M1)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Placement: "set #3, S3 forest window" | Pack `set-03-frontier`, terrain `set-03-frontier-m2`, 900 x 700 m (0.63 km2). `set-03-frontier-m1` is the Oriskany ravine (M16's layout), so M1 takes the next id | Crop ids are `<pack>-m<N>` (ADR 0012 S-50); `m1` is used |
| 2 | N1 "walk beside the observers (H) / watch from the river path (N) / go back to the town (N, weaker)" | Same three. All three are kept; `town` caps the pass at B and fails the objective `o-account` | The weaker account is the game's frame (G) |
| 3 | N2 "turn back with the observers when they leave (H) / keep walking (N) / challenge the sheriff's party (B)" | Same. `keep` is a walk of about 170 m up the marked path and about 330 m home (not "to see where the line ends": the line ended the next day); `challenge` ends the run with the fail `o-fail-threat` and no violence | The map is 0.63 km2; the second day is a card |
| 4 | N3 "give the account to the council (H) / carry it to a Quaker friend or the colonial government (N) / carry it to a Haudenosaunee go-between" | Council (full pass, `o-pass-council`); "someone who can put it before the colony" (a pass, `o-pass-heard`, capped at B; the "Quaker friend" is dropped, because Quaker support for the Lenape complaint dates from 1756); a Six Nations leader (`o-pass-between`, capped at B, 1742 card) | Quaker 1737 friend is a G invention the outline already flagged; the colony option has a record (Nutimus's letter of 1740) |
| 5 | Primary objective "reach the observers at the ford before they cross" | Kept as `o-ford`; the party waits at the south bank 90 s of play for you. A fail rule `fc-late` ends the run if it has "crossed" without you | The sheet's own pressure, with no race: the walkers are not timed against you |
| 6 | Fail "the community splits" | Not built | No source and no honest mechanism: a single young person's act cannot be shown splitting a community without inventing its politics (`NN` 2.1 rule 7) |
| 7 | Optional "hear the council's mood from a neighbour" | `o-neighbour` ("what is said of the August council"); the neighbour repeats only what the Penn side's minutes of 24 August record, said so on screen | No Lenape-side account of the mood exists |
| 8 | Cards (a) to (f) | (a) the date label and `d-intro`; (b) `d-intro` line 2; (c) `c-walk`; (d) `c-morning`; (e) `c-between`; (f) `c-end`; the Penn letter of 11 October is `c-colony` | The schema's History Notes have no Tier A card slot |
| 9 | Closing card: the Delaware Nation's "a little over a million acres", the Tribe's "place after place", the two nations named, "descended from the Lenape of the Forks" | The same figures, quoted, plus the Third Circuit's sentence and the Tribe's own FAQ line. The nations are called "federally recognized Lenape nations"; "descended from the Lenape of the Forks" is not on either page, so it is not used | Each nation's own words only |
| 10 | Lappawinsoe's "for the bad" | Quoted as "all the best of the land and they might go to the devil" | The page re-read today carries that wording; the longer form was carried from the earlier read |
| 11 | "Historical" marks the record's option | Each node's marked option is the likeliest reading, and the History Notes say so (coordinator's rule, 2026-12-10); N2 `turn` and N3 `colony` follow documented acts (the departure of Tuneam and Tom; Nutimus's letter) but no source records what a townsperson did | The rule applies to M1 and later |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a1-the-walk`, 1, 1 |
| `title`, `date` | The Walk; 1737-09-19 to 1737-09-20 (the record's date), label "September 19, 1737 (September 30 by our calendar)" |
| `place` | The Lehigh River, near Pettit's ford, Province of Pennsylvania (40.60, -75.37, a reference point on the Lehigh below the later Bethlehem) |
| `role` | A young Lenape person of a town near the Lehigh (invented), `sex: choice`, side `native` with no camp, outfit `lenape-plain` (woman's cut `lenape-plain-f`), loadout empty |
| `targetMinutes` | [10, 12] |
| `map` | `set-03-frontier`, `set-03-frontier-m2`, 900 x 700 m (0.63 km2); spawn (-262, -106) facing east |
| `environment` | start 11.4, clear, autumn |
| `intro` | `c-intro`, 42 s (three shots), three narrator captions |

**Light.** Sunrise about six and sunset about 17:55 (computed, `WP`); first quarter moon, set about midnight (G, not shown). The first day's weather is not recorded; the game shows it dry. "Dull and rainy" is the second morning (Buck) and appears only in `c-morning`, with a light rain cue.

**Map geography (all G).** The Lehigh runs east-west through the crop at z = 0; the ford is at (0, 0) with its north landing at (0, -45) and the walkers' waiting place at the south landing (0, 48). The town is on the north bank at (-230, -110) with the fire at (-238, -98). The walkers come up from the south edge along `p-in` and cross along `p-across`, which runs north-north-east through the blazed trees at (42, -108) and on to (78, -195). No source puts a Lenape town at the ford: the player's town is "a town near the Lehigh", a flagged placement. The walk did not pass through the Forks at Easton, and no Moravian building stands anywhere (they reached the Lehigh in 1741).

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 42 |
| 1. The town | `d-start`, optional neighbour, `d-blaze` is on the way | 40 |
| 2. To the ford | about 240 m on the path; the party spawns at the halfway zone | 80 |
| 3. The ford | the party arrives, `d-party`, N1 | 90 |
| 4. The crossing | `d-crossing`, `c-walk` (36 s), `d-leave` | 100 |
| 5. The leaving | N2 | 40 |
| 6. The way home | about 300 m, the old man on the path | 130 |
| 7. The fire | `d-home`, N3 | 70 |
| End | `c-morning` 36 s, `c-end` 64 s (a pass); `c-between` or `c-colony` +24 s | 100 |
| **Total** | | **about 690 s (11.5 min)** |

The `keep` route adds about 100 s; the `town` route removes the crossing and the leaving (about 160 s) and adds `d-second-hand`. If it runs over, shorten `c-end` first (cut the Third Circuit line), then drop `c-walk` line 3.

## 3. Intro, objectives, fail, checkpoints

**Intro (42 s).** Three shots: the river from the south, the ford from the north bank, the town's fire. Three narrator lines: the date by both calendars; the deed and the Tribe's "falsely represented" sentence; who the player is, said to be made up.

**Objectives.** Primary: `o-ford` (reach the ford and meet the observers before the party crosses; done at `at-ford`), `o-account` (stay with what you see and hear; done at `witnessed`, fails at `second-hand`), `o-home` (be at the fire by nightfall; done at `home`). Optional: `o-blaze` (the trees blazed in 1735; interact `m-blaze`), `o-neighbour` (what is said of the August council), `o-elder` (look after an old man on the path home; done when he reaches the town with you). No distance, no clock against the walkers, no acreage.

**Fail.** `fc-late`: the party waited 90 s at the south bank and you were not at the ford. `fc-dark`: the dusk timer (330 s on the turn route, 360 s after `keep`, 300 s on the `town` route) ran out before you reached the fire. `fc-threat`: N2 `challenge`. The two first end as `o-fail-lost`.

**Checkpoints.** `cp-town`, `cp-ford`, `cp-back`, `cp-fire`.

## 4. Choice nodes (three)

| Node | Prompt | Options (tone, weight) | Marked historical, and why |
|---|---|---|---|
| `n-ford` | The party is at the south bank | **beside** walk down with the observers (heroic, +1); **watch** from the river path (neutral, +0.25); **town** go back and hear it there (neutral, 0, `second-hand`, pass capped at B) | `beside`: the sachems sent observers to see it done; no source records a townsperson going with them |
| `n-cross` | Tuneam and Tom are turning back | **turn** back with them (heroic, +1); **keep** with the walkers (neutral, +0.25); **challenge** the sheriff's party (dark, -1, fail) | `turn`: the record has the two leaving that day; no source records a townsperson with them |
| `n-account` | The council is at the fire | **council** give it (heroic, +1); **colony** carry it toward the colony (neutral, +0.25, historical; a pass capped at B); **between** carry it to a Six Nations leader (dark, -0.5, pass capped at B) | `colony`: Nutimus and others wrote to the colony (letter of 21 November 1740); no source records an account of the walk being carried |

Hesitation: N1 -0.25 (you watch from the bank), N2 -0.25 (you follow them home, `turn`), N3 -0.25 (the council hears you, `council`). Choices change nothing outside M1 (never M2).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-council` | pass | witness route, N3 `council` |
| `o-pass-second` | pass, cap B | N1 `town`, N3 `council` |
| `o-pass-between` | pass, cap B | N3 `between` |
| `o-fail-lost` | fail | `fc-late` or `fc-dark` |
| `o-fail-threat` | fail | N2 `challenge` |
| `o-pass-heard` | pass, cap B | N3 `colony` (the historical option; "historical always passes", user ruling 2026-12-11) |

No outcome restores the land. Each ending's closing cards state the loss in the nations' own words.

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the town: `d-start`, `d-neighbour`, `d-blaze`; the ford: `d-party`, `d-n1-beside`, `d-n1-watch`, `d-n1-town`, `d-n1-hesitate`, `d-crossing`, `d-leave`; the turning: `d-n2-turn`, `d-n2-keep`, `d-n2-challenge`, `d-n2-hesitate`, `d-keep-end`; the way home: `d-elder`, `d-elder-home`; the fire: `d-home`, `d-second-hand`, `d-n3-council-w`, `d-n3-council-s`, `d-n3-colony`, `d-n3-between`, `d-n3-hesitate`; the cards: `d-walkcard`, `d-morning`, `d-between`, `d-colony`, `d-end`.

**Attested (each with its source).** Delaware Tribe of Indians: "falsely represented an old, incomplete, unsigned draft of a deed as a legal contract"; "Only one of the 'walkers' was able to complete the 'walk'"; "1200 square miles of Lenape land in Pennsylvania, an area about the size of Rhode Island"; "The Lenape were given place after place"; "But instead of walking the whites ran, and got a huge piece of land" (Culture FAQ); Lappawinsoe's "should have walkt along by the River Delaware or the next Indian path to it". Delaware Nation: "a little over a million acres in total". Buck (1886, printing the depositions of 1757): Tuneam's "that it was not fair" (Heider), Combush's "that he must walk fair" (Goodwin), Tuneam and Tom "badly cheated", Lappawinsoe's "all the best of the land and they might go to the devil" (Marshall), "dull and rainy", the shoes (Furniss), the blazed line and the start at six. Jennings: the observers left the party in protest at the river; Logan's warning of 1735 in Teedyuscung's account; "Tempers flared high". Third Circuit: "yet another sad example of our forefathers' interactions with the Indian nations"; the Purchase "extinguished" any aboriginal rights at Tatamy's Place; filed 4 May 2006. **Invented, and said so in the History Notes:** every line the player, the elder, the neighbour, the family, the old man and the council speak.

## 7. Grading

Weights: objectives 35, optional 20, choices 45. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score; never acres, miles or speed. Caps: `o-pass-second` B, `o-pass-between` B.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `elder-a`, `neighbour`, `kin-1`, `kin-2`, `elder-path` | an elder, a neighbour, the player's family, an old man on the path | `lenape-woman`, `lenape-man` | Invented; plain lines; `essential` |
| `combush`, `tuneam`, `tom` | John Combush, Joe Tuneam (Neepaheilomon), Tom | `lenape-man` | Real, named by the sachems; only attested sentences; `follow:g-walkers`; `historicalFigure` keys `combush-john`, `tuneam-joe`, `tom-observer` (not yet in `people.md` as separate pages: the entry is "John Combush, Neepaheilomon (Joe Tuneam) and Tom") |
| `tuneam-t`, `tom-t` | the same two men at the town in the evening | `lenape-man` | Only on the `town` route |
| `smith` | Timothy Smith, sheriff of Bucks County | `civilian-gentleman`, mounted | Silent; the watch is documented |
| `g-walkers` (2), `g-riders` (6, mounted), `g-town` (8), `g-council` (6) | walkers, riders, townspeople, council | `civilian-farmer`, `civilian-gentleman`, Lenape pools | Unarmed crowds |

No Penn-side person speaks. No sachem is on the stage; Lappawinsoe, Nutimus, Tishcohan and Manawkyhickon are named in cards or notes only.

## 9. Depiction

Lenape people are political actors who judge the walk, not scenery and not a hazard. The builds are plain and provisional because no source opened describes Lenape dress, hair, houses, food or work at the Lehigh in 1737: breechcloth, leggings, moccasins and a robe for the man, a wrap skirt, leggings and moccasins for the woman (the documented early items, `NN` 2.2), nothing added, no paint, no regalia, no feathers, no beadwork pattern, no wampum belt, no sacred object, no ceremony. The Delaware Tribe's 1524 drawings are not 1737 and are not used. The Haudenosaunee trade-cloth kit is a different nation's and is not reused. Heads vary person to person. Silent speech uses the caption cards and neutral mouth movement; no Lenape word is printed. The camp's "shoutings at a cantico" is not staged. The record's one non-Lenape detail kept for the Penn side is that they were mostly on horseback.

## 10. History Notes card and honest limits

The card (what happened, dramatized) is within 200 words. Thirteen limits (the data file has the text): the calendar; the deed (four readings); the three observers (who spoke when, and where the game moves it); who is invented; the town and dress; the silent Penn side; the walk's length and the land taken; the Six Nations in 1737 and 1742; the aftermath; what "historical" means in the choices (the coordinator's rule); the challenge; the present-day nations; what was re-read at data lock. Eight sources: Buck; the Tribe's sheet, About page and Culture FAQ; the Nation's history page; Jennings; the Third Circuit; the 1742 treaty.

## 11. Asset needs

Mission-unique: none beyond the names below. Provisional character pools `lenape-man` and `lenape-woman` (the heads vary person to person), outfits `lenape-plain` and `lenape-plain-f` (art adds the latter to `SEX_OUTFIT_VARIANTS`), with the no-ornament rule of section 9. From set 3 (the forest kit): oak, chestnut and pine, a river with a ford (shallow, wadeable, with a gravel approach on both banks), a worn footpath, a cleared ground for a small town at the west edge, blaze decals on 6 to 10 trunks (a scarred rectangle on the south-east side), a meadow or two. **The town's dwellings are an open art decision:** no source describes them, so the level builder and art lead choose a plain, unlabelled structure, or show only the fire, the clearing and smoke, and say so in the credits. Horses (`horse-bay`) for the riders and Smith. No farm buildings near the ford, no Moravian building, no fence line (the sources place none).

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Terrain id.** `set-03-frontier-m2` is the next crop of set 3 (m1 is the Oriskany ravine); its layout is `src/level/layouts/walk-m1.ts`.
2. **A Native `side` role with no camp** that nobody targets and that carries nothing; no cartridge HUD, no weapon wield.
3. **Group `follow`.** The three observers use `follow:g-walkers` (a group id). If `follow` takes an actor only, the fallback is `goto:` the party's last marker.
4. **Mounted groups on a path.** `g-riders` is `ride:p-in` then `ride:p-across` with `mount: horse-bay`, and `smith` the same as an actor; `column-march` for the two on foot. A shallow ford the horses wade across.
5. **`inZone` with a group.** `tr-arrive` reads `inZone z-south who g-walkers`; `tr-elder-home` reads `inZone z-town who elder-path`.
6. **Hold during cards.** Timers started after a cutscene (`t-leave`) assume the mission clock stops during a cutscene and a choice card; if not, shorten the intervals.
7. **Hesitation on N3** is the council option, so a stalled card still ends in a pass with a small penalty.
8. **Sounds** (`A1_SOUNDS`): `snd-ford-water`, `snd-horses-ford`, `snd-woods-day`, `snd-woods-evening`, `snd-rain-light`. No drum, whoop, flute or music; reuse nothing from the camp.
9. **Art ids** (`A1_CHARACTERS`, `A1_OUTFITS`): `lenape-man`, `lenape-woman`, `lenape-plain`, `lenape-plain-f`, with the rule in section 9.

## 13. Triggers (in firing order)

`tr-start`, `tr-neighbour`, `tr-blaze`, `tr-mid` (spawns the party, Smith and the three observers), `tr-arrive` (starts the 90 s wait), `tr-ford`, `tr-n1`, then the witness route `tr-cross`, `tr-walkcard` (the card, then the afternoon light and the leaving timer), `tr-leave`, `tr-witnessed`, `tr-n2`; the way home `tr-back`, `tr-dusk-turn`, `tr-keep`, `tr-keep-end`; the second-hand route `tr-sh`; `tr-elder`, `tr-elder-home`; the fire `tr-home`, `tr-sh-lines`, `tr-n3-w`, `tr-n3-s`, `tr-say-w`, `tr-say-s`; and four endings `tr-end-council`, `tr-end-second`, `tr-end-between`, `tr-end-colony`, each playing `c-morning`, any variant card, then `c-end`.

## 14. Sources used for this script (re-opened 2026-12-10)

- Delaware Tribe of Indians, "The Walking Purchase." https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf (read through a fetch tool: "falsely represented an old, incomplete, unsigned draft of a deed as a legal contract"; "Only one of the 'walkers' was able to complete the 'walk,' but he went fifty-five miles"; "1200 square miles ... about the size of Rhode Island"; "The Lenape were given place after place"; Lappawinsoe's sentence. The page text was truncated; "130 years" was not seen today and is not used).
- Delaware Tribe of Indians, About Us. https://delawaretribe.org/about-us/ ("a federally recognized tribe of the Lenape people headquartered in Bartlesville, Oklahoma"; "LENAPE ... means something like 'The People'").
- Delaware Tribe of Indians, Culture FAQs. https://delawaretribe.org/cultural-education/culture-and-language/culture-faqs-3/ ("But instead of walking the whites ran, and got a huge piece of land"; "A great deal of their land in eastern Pennsylvania was taken by trickery").
- Delaware Nation, History. https://www.delawarenation-nsn.gov/?p=28764 ("a little over a million acres in total"; "land grab scheme"; "a sovereign federally recognized Nation of Lenape people"; Anadarko, Oklahoma). The fetch tool did not return the word "illegitimate treaty" in a quoted sentence today; the History Notes cite it as carried from the earlier read.
- William J. Buck, History of the Indian Walk (1886). https://archive.org/details/historyofindianw00buck (the full-text stream from character 150,000 read through a fetch tool: Tuneam "that it was not fair" (Heider), Combush "that he must walk fair" (Goodwin), "badly cheated", "dull and rainy", Lappawinzo "all the best of the land and they might go to the devil" (Marshall), Steel's letter "see the land fairly walked over", Furniss and the shoes, "shoutings of the Indians at a cantico", "a ford near the residence of Ebenezer Pettit", "Precisely at six o'clock").
- Francis Jennings, Pennsylvania History 37 (1970), as hosted by the Delaware Tribe. https://delawaretribe.org/wp-content/uploads/2026/04/Walking_Purchase_Jennings.pdf (the PDF's text extracted locally: Teedyuscung on Logan, "big Trees and Logs, and great Rocks and Stones"; "official observers left the walking party in protest when the party reached the Delaware West Branch and started to cross it. Tempers flared high"; the "draught" labels; the minutes of 24 August; Nutimus to Langhorne, 21 November 1740, in a note).
- Third Circuit, Delaware Nation v. Commonwealth of Pennsylvania, 446 F.3d 410 (filed 4 May 2006). https://www2.ca3.uscourts.gov/opinarch/044593p.pdf (text extracted locally: "yet another sad example of our forefathers' interactions with the Indian nations"; rights "extinguished by Thomas Penn via the Walking Purchase of 1737").
- The 1742 treaty text (Project Gutenberg 18635), carried from the R-25c read and not re-read.
- Not re-read: Scull's and Eastburn's distances, Buck's 66 and a half, Penn's letter of 11 October 1737, the Encyclopedia of Greater Philadelphia and Hamel (the earlier research used them; the game's cards use the first three only through Buck).

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no errors and no warnings: every node has a marked option (the coordinator's rule: the likeliest reading is marked and the notes say it is not a recorded act).
2. `set-03-frontier-m2` is the crop id of M1's layout (`walk-m1.ts`). The Frontier pack has a river-less kit (log cabin, stockade, rails, trees); the ford, the river and the footpath are built in that layout.
3. The observers' `historicalFigure` keys (`combush-john`, `tuneam-joe`, `tom-observer`) are not separate `people.md` pages; `people.md` has one combined entry. The Lead may rename the keys.
4. The Lenape pools and outfits are new art names; see section 9 for what they must not carry. The ordinary Native `side` carries no camp, so nobody targets the player or the observers.
5. Open for the architect: whether to keep the `fc-late` rule (the party waits 90 s) or to remove the fail and let `town` follow a late arrival; whether `c-end` at 64 s is too long (the master table keeps M1 at 11 minutes).


**Update 2026-12-11 (MD-13).** `tr-walkcard` now waits for `d-crossing` as well as `t-over` (the 8 s timer ended before the 14.7 s narration, so the walk card's captions ran over it).


**Update 2026-12-11 (MD-23, user ruling "historical always passes").** N3 `colony`, the historical option, now ends in a pass: `o-wi-heard` (a what-if) became `o-pass-heard` (pass, capped at B, the same cap as the other two weaker routes). The ending text is unchanged; "what-if" no longer applies to it.
