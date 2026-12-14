# M3. The Road South (`a1-road-south`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-03). Data: `src/missions/data/m03-road-south.ts`, names in `registries-a1.ts`, tests in `tests/unit/mission-data-m03.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). **Tier B** for the one Native beat (`native-nations.md` Part 4, ADR 0011 D-14, ADR 0022, ADR 0024 D-52): a passing Haudenosaunee party shown as an NPC card, sourced words only, no outreach, no claim of review. Sources: `docs/research/battles/great-wagon-road.md` (`GW`), `docs/research/colonial-life.md` (`CL`, section 8 M3), the outline sheet (`OUT`, `campaign-outline.md` M3), ADR 0024, and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

One map, one role: the same invented young Ulster Scots-Irish person as M2 (either sex), four years of service over, with a wagon, seed corn, a mother and a younger brother, on the Waggon-Road to a claim in the Shenandoah Valley in October 1753. Cards carry Harris's Ferry and Carlisle; the map is a creek window with a ford, a store (the game's), a camp at a spring where a company of Moravian men has stopped, and the claim. Five choice nodes: the ford, the store, the fire, the passing party, the agent's terms. At dusk a party of Haudenosaunee comes down the road on foot, going south, and says nothing; the 1744 words of the Six Nations about this road and about being given food are narrator captions. No weapon, no kill score. Length 10 to 12 minutes (section 2).

## Changes from the outline sheet (OUT, M3)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Placement "set #3 valley window" | `set-03-frontier`, `set-03-frontier-m3`, 1000 x 700 m (0.70 km2). `m1` is the Oriskany ravine (M16) and `m2` is M1's Lehigh crop | Crop ids are `<pack>-m<N>` (ADR 0012 S-50) |
| 2 | Five-fold optional list (ford help, terms, share food, thresh, ...) | Three optional objectives: `o-help` (the stuck cart at the ford), `o-terms` (ask the agent), `o-share` (the party). Threshing is cut | No honest mechanic for threshing; the diary line is cash and work |
| 3 | Fourth node "ask to see the grant and survey (H) / Hite's bond (N) / Borden's cabin right (N) / squat (B)" | Same four. `bond` is marked `historical` (Hite's bond was the commonest sale in the record). `squat` is a fail (the outline's "later eviction"), not an ending | The marked option is the likeliest reading, never the best score (coordinator's rule, 2026-12-10) |
| 4 | N3 "share fire and news / push on alone / lend your tools" | Same; `share` is marked | The diary has meetings with acquaintances |
| 5 | Party conduct choice | A fifth node `n-party` (share food / stand aside / keep your food), no consequence for the claim; `share` is marked (the 1744 request for food; Augusta County fed a party at public expense in 1742, carried) | D-52 |
| 6 | "1744 sentences: Canassatego, 29 June" | The printed treaty has **Gachradodow, "Speaker for the Indians," on 30 June 1744**, whom the Cayuga chose to speak that day; Weiser interpreting. The captions say so | The text re-read today does not give these sentences to Canassatego or to 29 June |
| 7 | Closing card "The Onondaga Nation, the Oneida Indian Nation and the Seneca Nation, with the other nations of the Haudenosaunee, are present today" | Adds the Cayuga Nation (the speaker's nation), says "are here today", and names the Haudenosaunee Confederacy; each nation's own site loaded on 2026-12-10 | Rule 4 (present tense) |
| 8 | Closing caption points west to Gist's settlement at Laurel Hill | Cut | Not re-checked in R-25c; no source re-read |
| 9 | Fail "wagon lost or a family member too ill" | Fails: `o-fail-wagon` (N1 `dusk`) and `o-fail-squat` (N5 `squat`). Illness is not built | No source for illness in the hero's family; the game would be inventing it |
| 10 | What-if "arrive deep in debt" | `o-wi-debt`: any ending after N2 `credit` (the diary records no credit; flagged a device) | One flag, one ending |
| 11 | Hero's family | The same mother and younger brother as M2, whatever M2's table chose (choices never change the next mission, and a History Notes limit says so) | ADR 0011 R-D |
| 12 | Hero's name | Never in a caption (the app sets it; captions say "you") | No name token in the schema |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a1-road-south`, 1, 3 |
| `title`, `date` | The Road South; 1753-10-13 to 1753-10-26, label "October 1753" |
| `place` | The Waggon-Road, Shenandoah Valley, Colony of Virginia (39.19, -78.16, a reference point near Winchester) |
| `role` | A young Ulster Scots-Irish settler with a wagon (invented), `sex: choice`, side `civilian`, outfit `ulster-emigrant` (woman's cut `ulster-emigrant-f`), loadout empty |
| `targetMinutes` | [10, 12] |
| `map` | `set-03-frontier`, `set-03-frontier-m3`, 1000 x 700 m; spawn (0, -300) facing south |
| `environment` | start 9.0, clear, autumn |
| `intro` | `c-intro`, 42 s (three shots), three narrator captions |

**Light.** Sunrise about 06:30 and sunset about 17:30 in late October (computed, `GW`); full moon about 11 October, a waning moon by the end (computed). The first snow in the diary is 30 and 31 October on the Blue Ridge upper road, far south of the window, so "before snow" is a caption and not a date. The game shows clear weather, evening on the day of the camp (17.4 on the clock) and a frosty morning for the claim.

**Map geography (all G).** The Waggon-Road runs north to south along x = 0. The ford is at (0, -205), the store at (-30, -110), the camp at the spring (60, 20) with the party's halt at (10, 52), the claim at (-60, 262). The diary names no ford in the Valley and no store; the ford, the store and the depth are the game's. The party comes in from the road's north end of the camp (0, -75) and goes out south.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 42 |
| 1. The road | Two cards (11 s), `d-road`, walk to the ford (95 m) | 90 |
| 2. The ford | `d-ford`, N1, the cart, the crossing | 100 |
| 3. The store | walk 95 m, `d-store`, N2 | 90 |
| 4. The camp | walk 150 m, `d-camp`, N3 | 130 |
| 5. The party | dusk, the walk-in 60 s, `d-party-1`, `d-party-2`, N4, the leaving | 150 |
| 6. The claim | the night, the walk 250 m, `d-claim`, `d-terms`, N5 | 140 |
| End | `c-end` 36 s | 36 |
| **Total** | | **about 780 s (13 min)** |

The master table keeps M3 at 11 minutes. If it runs over, shorten the walk (move the store to the camp) and cut `d-help`.

## 3. Intro, objectives, fail, checkpoints

**Intro (42 s).** The wagon at the north edge, the road south, the claim. Three narrator lines: the date and the four-year term, said to be over; the early release as the game's device; the road's name and who used it first, with who is made up.

**Objectives.** Primary: `o-ford` (get the wagon over the creek; done at `crossed`, fails at `wagon-lost`), `o-camp` (make camp at the spring before dark), `o-claim` (bring your family, wagon and seed corn to the claim before snow; done when N5 resolves with no `squatted`, fails at `wagon-lost` or `squatted`). Optional: `o-help`, `o-terms`, `o-share`. No distance, no timer beyond the story, no acreage score.

**Fail.** `fc-wagon` (N1 `dusk`), `fc-squat` (N5 `squat`). Each message says no source records the act.

**Checkpoints.** `cp-road`, `cp-store`, `cp-camp`, `cp-party`, `cp-claim`.

## 4. Choice nodes (five)

| Node | Prompt | Options (tone, weight) | Marked historical, and why |
|---|---|---|---|
| `n-ford` | The team stands at the creek | **scout** wade it first (heroic, +1); **cross** at once (neutral, +0.25); **dusk** with the loaded wagon (dark, -1, fail) | `scout`: the Moravians waded the Susquehanna at low water; nothing records a settler scouting, and the ford is the game's |
| `n-store` | The storekeeper's goods | **need** coin for what you need (heroic, +1); **none** buy nothing (neutral, 0, `short`); **credit** a note (dark, -0.75, `debt`) | `need`: the diary records cash and work, and no credit |
| `n-fire` | Moravians at the spring | **share** fire and news (heroic, +1); **alone** (neutral, 0); **lend** tools (neutral, +0.5) | `share`: the diary has meetings with acquaintances |
| `n-party` | The party at the camp edge | **share** bread and meal (heroic, +1, `shared`); **pass** (neutral, +0.25); **refuse** (dark, -0.75) | `share`: the Six Nations asked in 1744 to be given food on this road; a settler's act is not on record |
| `n-agent` | The agent's terms | **survey** ask to see the grant (heroic, +1); **bond** buy on Hite's bond (neutral, +0.25); **cabin** Borden's terms (neutral, +0.5); **squat** (dark, -1, fail) | `bond`: Hite's bond was the commonest sale in the record; no source says what one buyer chose |

Hesitation: N1 -0.25 (`cross`), N2 -0.25 (`none`), N3 -0.25 (`share`), N4 -0.25 (the party passes), N5 -0.25 (the agent puts you on his bond). Choices change nothing outside M3 (never M4).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-claim` | pass | N5 `survey` or `cabin`, no `debt` |
| `o-pass-bond` | pass, cap B | N5 `bond` (or hesitation), no `debt` |
| `o-fail-wagon` | fail | N1 `dusk` |
| `o-fail-squat` | fail | N5 `squat` |
| `o-wi-debt` | what-if | N2 `credit`, any N5 route but `squat` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the road: `d-road`; the ford: `d-ford`, `d-n1-scout`, `d-n1-cross`, `d-n1-dusk`, `d-n1-hesitate`, `d-help`; the store: `d-store`, `d-n2-need`, `d-n2-none`, `d-n2-credit`, `d-n2-hesitate`; the camp: `d-camp`, `d-n3-share`, `d-n3-alone`, `d-n3-lend`, `d-n3-hesitate`; the party: `d-party-1`, `d-party-2`, `d-n4-share`, `d-n4-pass`, `d-n4-refuse`, `d-n4-hesitate`, `d-night`; the claim: `d-claim`, `d-terms`, `d-n5-survey`, `d-n5-bond`, `d-n5-cabin`, `d-n5-squat`, `d-n5-hesitate`; the close: `d-end`.

**Attested (each with its source).** Fries (1922), the diary of 1753: "constantly to push the wagon, or hold it back by ropes"; "one can buy little or nothing"; "three inches narrower"; "take off half our load"; Carlisle "about 60 houses" and "chiefly inhabited by Irishmen" (card). Treaty of Lancaster, 30 June 1744 (Gachradodow, Weiser interpreting): "We desire that may be the Road which was last made (the Waggon-Road.)"; "we are to have reasonable Victuals when we are in want." Virginia Places: Hite "3 pounds/100 acres" and the bond, "trespassing squatters," "ruled on May 8, 1786"; Borden's "50 shillings per hundred acres," "promised land to one group of 18 families" and deeds to "only four families." **Invented, and said so in the History Notes:** every line the player, the mother, the brother, the farmer, the keeper, the Moravians' leader and the agent speak. The party speaks no line.

## 7. Grading

Weights: objectives 35, optional 20, choices 45. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. Caps: `o-pass-bond` B.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `mother`, `brother` | your mother, your younger brother | `civilian-woman-working`, `civilian-boy` | Invented; the wagon's side |
| `farmer`, `g-family` | a farmer and his family at the ford | `civilian-farmer`, pools | Invented; the stuck cart |
| `keeper` | the storekeeper | `civilian-artisan` | Invented; the game's store |
| `moravian`, `g-moravians` (7) | the Moravians' leader and company | `civilian-farmer` | Invented lines; the company is modelled on Seidel's (named in the notes only) |
| `agent` | the land agent | `civilian-gentleman` | A composite of Jost Hite and Benjamin Borden, said so on screen |
| `g-party` (8) | a Haudenosaunee party on foot | `haudenosaunee-trade-cloth` | Side `native`, no camp, unarmed, no line, no nation named |

## 9. Depiction

The party is a group of people on the road with their own business, not a menace, not scenery and not a hunting party. The plain trade-cloth kit that M16 built, with nothing added: no paint, feathers, headdress, beadwork pattern or Plains imagery; heads vary person to person. What they carried and wore in 1753 is not documented here, so the dress is provisional and no weapon is shown. They are silent because no source gives them a line beyond the 1744 sentences, which are the narrator's. The settlers are neither heroes against a wilderness nor villains: the land had owners, and the closing card says so. The Moravians are shown as a company with a tent and a fire, with no ritual invented.

## 10. History Notes card and honest limits

The card is within 200 words. Twelve limits (the data file has the text): the term and the date; the road's name; the Moravian company; the store and prices; the agent and the terms; the passing party; the 1744 sentences (speaker and date corrected); what "historical" means; weather, light and the wagon; who is invented and what is cut; present-day nations; what was re-read and what was carried. Twelve sources: Fries; the Lancaster treaty; Virginia Places (Hite, Borden); Crawford; Berkebile; the Park Service valley page; and the home pages of the Onondaga Nation, the Oneida Indian Nation, the Seneca Nation, the Cayuga Nation and the Haudenosaunee Confederacy.

## 11. Asset needs

From set 3 (the forest and valley kit): oak and chestnut in autumn colour, a creek with a gravel ford, a dirt road with ruts, a split-rail fence, a log cabin and a corn patch at the claim, a spring with a camp (a tent, a fire, a horse line), a plain store (a log or frame building with a door and a hitching rail; the game's). One farm wagon with a canvas cover and four horses (Berkebile: a Conestoga type; no gauge stated) that follows the player along the road or stands at each stop. A Haudenosaunee pool already exists (`haudenosaunee-trade-cloth`). People: slice civilians. Frost on the grass and the wagon cover in the morning.

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Terrain id.** `set-03-frontier-m3` is the next crop of set 3; its layout is `src/level/layouts/road-south-m3.ts`, with the ford, the creek and the road.
2. **The wagon.** A wagon prop that follows the player on the road (or stays at each stop). Nothing in the data drives it.
3. **A Native group with `side: 'native'` and no camp** that nobody targets, walking `column-march` and halting at a zone (`inZone z-halt who g-party`).
4. **`showCard` mid-mission** (twice at the start, with a short text).
5. **`interact` on an actor** (`agent`) and on markers (`m-stuck`).
6. **Timers during choice cards.** `t-agent` and `t-night` assume the mission clock stops during a cutscene or a choice card.
7. **Sounds** (`A1_SOUNDS`): `snd-wagon-wheels`, `snd-camp-fire`, `snd-store-door`; the ford, horses and woods ids of M1 are reused. No drum, whoop, flute or music.
8. **Art ids:** `haudenosaunee-trade-cloth` (a character pool that exists), `ulster-emigrant` and its woman's cut (M2).

## 13. Triggers (in firing order)

`tr-start` (cards, checkpoint, the diary line), `tr-ford`, `tr-n1`, `tr-help`, `tr-store`, `tr-n2`, `tr-camp`, `tr-n3`, `tr-party` (spawns and walks the party in), `tr-halt`, `tr-party-2`, `tr-n4`, `tr-leave`, `tr-night`, `tr-claim`, `tr-terms`, `tr-n5`, and three endings `tr-end-claim`, `tr-end-bond`, `tr-end-debt`, each playing `c-end`.

## 14. Sources used for this script (re-opened 2026-12-10)

- Adelaide L. Fries, ed., Records of the Moravians in North Carolina, vol. 1 (1922). https://archive.org/details/recordsofthemora01frie (the full-text stream, characters 150,000 to 250,000, read through a fetch tool: "about 60 houses and is chiefly inhabited by Irishmen"; "chiefly Irish, and have good lands, but one can buy little or nothing from them"; "constantly to push the wagon, or hold it back by ropes"; "take off half our load"; "three inches narrower"; the river "so low the ferry-boat could not be used"; the ferry is spelled "Harrison's Ferry, [Harrisburg, Pa.]"; the men "had to help a farmer thresh oats before they could buy them" in the tool's words, not quoted).
- A Treaty Held at the Town of Lancaster (1744). https://treatiesportal.unl.edu/earlytreaties/treaty.00003.html (characters 0 to 100,000: "In the COURT-HOUSE Chamber at Lancaster, June 30, 1744, A. M."; Gachradodow, "Speaker for the Indians"; "We desire that may be the Road which was last made (the Waggon-Road.)"; "It is always a Custom among Brethren or Strangers to use each other kindly"; "we are to have reasonable Victuals when we are in want"; the Cayogo Nation chose him as its speaker; Virginia's reply "to one on the Terms of the Treaty you made with Colonel Spotswood"; Weiser interpreting).
- Virginia Places, the Hite and Borden pages. https://virginiaplaces.org/settleland/hite.html and https://virginiaplaces.org/settleland/borden.html (the quoted phrases above; no author or sources named on either page).
- The Onondaga Nation (https://www.onondaganation.org/), the Oneida Indian Nation (https://www.oneidaindiannation.org/), the Seneca Nation of Indians (https://sni.org/), the Cayuga Nation (https://www.cayuganation-nsn.gov) and the Haudenosaunee Confederacy (https://www.haudenosauneeconfederacy.com/): home pages loaded on 2026-12-10. Nothing from them is quoted.
- Carried from `great-wagon-road.md` and not re-read today: Crawford (1742), Berkebile, the Park Service valley page, the Moravian company's names and dates other than the phrases above, the survey and patent steps.

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no errors and no warnings: every node has a marked option (the coordinator's rule).
2. `set-03-frontier-m3` is the crop id of M3's layout (`road-south-m3.ts`), which builds the creek, ford and road.
3. The party's `haudenosaunee-trade-cloth` pool is a character id added to `A1_CHARACTERS`; no outfit id is needed.
4. The early outline and the research doc gave the 1744 sentences to Canassatego on 29 June. The printed text gives them to Gachradodow on 30 June; `great-wagon-road.md`, `native-nations.md` and `campaign-outline.md` still carry the old attribution and should be corrected by their owner.
5. Open for the architect: whether the party's count (8) and a single pool are enough, or whether the level wants a second pool for women; and whether `o-camp` ("before dark") needs a visible dusk, since there is no timer.


**Update 2026-12-11 (MD-16).** The splitter now cuts `d-party-2` line 1 before "Conrad Weiser interpreted."; the words are unchanged.
