# M5. The Flying Column (`a2-monongahela`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-05). Data: `src/missions/data/m05-flying-column.ts`, names in `registries-a2.ts`, tests in `tests/unit/mission-data-m05.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). **Tier A** for the opening card (`native-nations.md` Part 4, ADR 0011 D-14, ADR 0021 D-46, ADR 0022): the playable Odawa segment is cut; the Native fighters appear in a card from the two French relations ("the French wrote"), and as ambient figures; no Native player, no Native speech, no plunder or prisoner choice, no claim of review. Sources: `docs/research/battles/monongahela.md` (`MO`), `docs/research/native-nations.md` 1.3, 1.6 and 2.1 to 2.5, the outline sheet (`OUT`, `campaign-outline.md` M5), and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

One map, one role. You are an invented Virginia provincial, a ranger or a carpenter, with the vanguard (no source places a Virginia company in Gage's advance, so none is named), carrying 20 cartridges. An opening card at Fort Duquesne tells the council as the French wrote it. Then the second ford at about eleven on 9 July 1755, the halt while the bank is cut, the army's crossing in parade order, the first fire "in the front," the road crowded with men, the rout, the retreat to the river with about fifty fighters behind, and the rally post across the water. Four choice nodes, two passes, one fail (killed), one what-if (stay in the road). The outcome does not change with the choices, as in history. No kill score, no scalping, no wounded man killed on screen. Length 12 to 15 minutes (section 2).

## Changes from the outline sheet (OUT, M5)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Terrain "set #3" | `set-03-frontier-m6`, 900 x 900 m (0.81 km2); `m1` to `m5` are the Oriskany ravine, the Lehigh, the Valley, the Glen and the Meadows | ADR 0012 S-50 |
| 2 | Opening card names the nations, Langlade "as present in some accounts" | The card names the nations from the Battlefield Trust ("Ottawa, Shawnee, Delaware, and Mingos") and says a later narrative adds others; **Langlade is named in the notes only** | The Dictionary of Canadian Biography says only that he "claimed to have planned the ambush" |
| 3 | Closing present-tense line names seven nations | Same seven, on the end card, each site loaded 2026-12-10 | Rule 4 |
| 4 | Opening card quotes the Citizen Potawatomi Nation | Same sentence, with "The entry names no one"; the Nation's three slips are in the notes | The entry re-read today says "ambushed the British at dawn," "forks of the Allegheny and Ohio Rivers" and "a young Virginia colonel named George Washington" |
| 5 | N1 "wait with your party (H) / scout (N, bonus) / cross in parade order (N)" | Same; `wait` is marked `historical` | The documented halt |
| 6 | N2 "form line (H, costly) / take cover (N) / run back down the road (B)" | Same; `line` is marked `historical` | Braddock kept the men in the road |
| 7 | N3 "carry a wounded officer back (H) / keep firing (N) / run (B in grade only)" | Same; the run is neutral in tone and `historical` (Orme: "by one common consent"), weight -0.5; `fire` ends the day in the road if the player stays | The game does not mock it |
| 8 | N4 "stop at the rally post (H) / keep running (N) / go back for the wounded (H)" | Same; `stop` is marked `historical` | About a hundred rallied |
| 9 | Fail "killed or captured" | Killed only (`playerDead`); capture is not modelled | No capture mechanic, and no source on one private |
| 10 | "Orme: the men 'fired away all their ammunition'" | The quotation is on a card; `o-cartridges` is complete if the player reaches the post with more than two rounds | A grade item, not a fail |
| 11 | End card: wounded left on the field were killed (ABT) with the French and Native accounts in the note | `d-end`: the Trust's "The wounded were not spared the hatchet," Monakatuca's son killed by British rangers on 6 July (Orme), Washington's coat | So no side is the only one named |
| 12 | Washington "ill, rode weak" | A caption with his own "a weak and feeble state of Health" (18 July letter); the covered wagon and the cushions are not used | Search summary only |
| 13 | Beaujeu's dress | Not shown; his death is a card line ("killed at the first discharge" in the second relation) | Sources disagree |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a2-monongahela`, 2, 5 |
| `title`, `date` | The Flying Column; 1755-07-09, label "July 9, 1755" |
| `place` | The Monongahela, eight miles from Fort Duquesne (40.40, -79.86, a reference point in the town of Braddock) |
| `role` | A Virginia provincial with the vanguard, a ranger or a carpenter (invented), male, side `british`, outfit `virginia-provincial`, `militia-musket`, `cartridge-box`, `powder-horn`, 20 rounds |
| `targetMinutes` | [12, 15] |
| `map` | `set-03-frontier`, `set-03-frontier-m6`, 900 x 900 m; spawn (-264, 6) facing east; 11:00, clear, summer |
| `intro` | `c-intro`, 56 s (four shots), the opening card in four narrator captions |

**Light.** Sunrise about 04:37 and sunset about 19:31 (computed, `MO`); a new moon. No weather is recorded for the day, so it is bright and dry, with no heat mechanic ("a hot day" is not used). Thick powder smoke from the first minutes and a haze in the lower bottom from the afternoon.

**Map geography (all G).** The river along x = -300 with the second ford at (-290, 0), the beach where the baggage waits at (-260, 40); the open walnut bottom to x = 130; the second bottom, denser, to the hill line at x = 430; the road east along z = 0, about 3.7 m wide, trees close on the left (south); ravine 1 at x = 160, ravine 2 at x = 300, ravine 3 at x = 400 (folded closer than Sargent's survey of about 275 m and 140 m); two rising grounds ahead and to the right at (220, -90); the head of the column at (110, 0); the rally post across the river at (-410, -150), about 120 m beyond the ford (a card gives the 400 m).

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` (the card at the fort) | 56 |
| 1. The ford | card, `d-start`, `d-washington`, N1, `d-cross` | 130 |
| 2. The march | the walk along the road (about 400 m) | 100 |
| 3. First contact | `d-contact`, N2 | 90 |
| 4. The fire | `d-fire`, ten seconds, N3 | 90 |
| 5. The retreat | `d-retreat`, the run to the ford (about 400 m, pursued) | 100 |
| 6. The river | `d-river`, N4, the rally post | 80 |
| End | `c-end` 64 s | 64 |
| **Total** | | **about 710 s (11.8 min)** |

If it runs over, shorten the march (start the head of the column nearer) and `d-cross`.

## 3. Intro, objectives, fail, checkpoints

**Intro (56 s).** The French fort, the fighters at its gate, the column's road, the river. Four narrator lines: the refusal and the council as the French wrote it; Beaujeu's question; the nations as the sources list them; the Citizen Potawatomi Nation's sentence.

**Objectives.** Primary: `o-ford` (cross the second ford with your file), `o-road` (stand in the road when the firing begins; done by N2 `line`), `o-rally` (get across the river to the rally post; fails if you die). Optional: `o-scout` (active when the scouts option is taken), `o-carry` (active when the carry option is taken), `o-cartridges` (active from the start).

**Fail.** `fc-dead` (`playerDead`): "You were killed on the road. The returns count 877 British and provincial killed or wounded, and no source follows any one man."

**Checkpoints.** `cp-ford`, `cp-contact`, `cp-fire`, `cp-river`.

## 4. Choice nodes (four)

| Node | Prompt | Options (tone, weight) | Marked historical, and why |
|---|---|---|---|
| `n-ford` | The column is halted while the bank is cut | **wait** (heroic, +1); **scout** go ahead (neutral, +0.5); **parade** cross when the word comes (neutral, +0.25) | `wait`: the army halted at the second ford from about eleven to one; no source records what any provincial chose |
| `n-contact` | The firing has begun | **line** in the road (heroic, +1); **cover** behind a tree (neutral, 0); **back** down the road (dark, -0.75) | `line`: the men were ordered to keep the road, and Orme says threats and entreaties could not form them |
| `n-break` | The line is breaking | **carry** a wounded officer (heroic, +1, `assist` pair); **fire** until the box is empty (neutral, +0.25, the what-if if you stay); **run** for the river (neutral, -0.5) | `run`: "by one common consent" (Orme); the game does not mock it |
| `n-rally` | At the river | **stop** at the post (heroic, +1); **keep** running (neutral, -0.25); **back** for a wounded man (heroic, +0.75) | `stop`: about a hundred rallied beyond the ford |

Hesitation: -0.25 at each node. The outcome does not change with the choice, and choices change nothing outside M5 (never M6).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-carried` | pass | reached the post, `carried` |
| `o-pass-rally` | pass | reached the post |
| `o-fail-down` | fail | `playerDead` |
| `o-wi-road` | what-if | N3 `fire` and still at the head of the column after 35 s |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the ford: `d-start`, `d-washington`, `d-n1-wait`, `d-n1-scout`, `d-n1-parade`, `d-n1-hesitate`, `d-cross`; contact: `d-contact`, `d-n2-line`, `d-n2-cover`, `d-n2-back`, `d-n2-hesitate`; the fire: `d-fire`, `d-n3-carry`, `d-n3-fire`, `d-n3-run`, `d-n3-hesitate`, `d-stand`, `d-retreat`; the river: `d-river`, `d-n4-stop`, `d-n4-keep`, `d-n4-back`, `d-n4-hesitate`; the close: `d-end`.

**Attested (each with its source).** Orme's journal (Sargent, 1855): "It was now near two o'clock"; "about twelve foot wide"; "two rising grounds covered with trees"; "an excessive quick and heavy firing in the front"; "the advanced detachments soon gave way and fell back"; "neither entreaties nor threats could prevail"; "loading as fast as possible and firing in the air"; "fired away all their ammunition"; "by one common consent left the field, running off with the greatest precipitation"; "About fifty Indians pursued us to the river, and killed several men in the passage"; 6 July: "killed Monakatuca's son." The French relations (Sargent, Appendix IV): the refusal, "laisserez-vous aller notre pere seul?", "avant d'avoir pu gagner son poste," "a la premiere discharge," the loss figures. Washington (18 July): "four Bullets through my Coat, and two Horses shot under me"; "A weak and feeble state of Health." The Battlefield Trust: "Ottawa, Shawnee, Delaware, and Mingos"; "The Grenadier's March"; "nearly 900 British and provincial soldiers"; "The wounded were not spared the hatchet"; "supposedly." The Citizen Potawatomi Nation's entry: "It is said that a Potawatomi warrior dreamt and foresaw the battle." **Invented, and said so in the History Notes:** every line the sergeant and the player speak.

## 7. Grading

Weights: objectives 35, optional 20, choices 45. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. No caps.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `sergeant` | a sergeant of your file | `virginia-provincial` | Invented; the only speaker |
| `washington`, `braddock` | Washington, the General | `virginia-provincial`, `redcoat-officer` | No lines; named by caption |
| `wounded-officer`, `wounded-man` | wounded men | `redcoat-officer`, `virginia-provincial` | Spawned by the node options |
| `g-file` (8), `g-regulars` (14), `g-gage` (10), `g-baggage` (8), `g-rally` (8) | the British side | `virginia-provincial`, `redcoat-line-infantry`, `redcoat-grenadier`, `civilian-farmer` | `g-regulars` break first |
| `g-french` (10), `g-canadians` (8), `g-native` (10), `g-pursuit` (6) | the French side | `french-marine`, `canadian-militia`, `trade-cloth-man` | `g-native` and `g-pursuit` are camp `against-crown`; they speak nothing and are never shown scalping |

## 9. Depiction

The Native men with the French are people with aims of their own, shown in the ravines and the trees in the plain trade-cloth kit, at 25 to 55 m, mostly unseen (Sharpe, quoted by Sargent: none of the English "saw more than 100"). Their council is told as the French wrote it and the Nation's sentence is the Nation's own. No nation is credited with any act in the field. Beaujeu's dress is not shown. The British regulars crowd in the road and break; the provincials who took trees suffered most. The retreat is shown without mockery. No scalping, no wounded man killed, no war cry.

## 10. History Notes card and honest limits

The card is within 200 words. Twelve limits (the data file has the text): the council at the fort; the nations; Langlade; who is invented; the ground; the hour; Braddock and cover; the wounded and the dead; what "historical" means; the what-if; present-day nations; what was re-read and what was carried. Thirteen sources: Sargent (Orme and the French relations); the Battlefield Trust; Washington's letter of 18 July; the Citizen Potawatomi Nation's entry; the Dictionary of Canadian Biography; the Park Service on Braddock's Defeat; and seven nations' home pages.

## 11. Asset needs

Mission-unique: none. `virginia-provincial` (M4), `french-marine`, `canadian-militia`, `trade-cloth-man` (M4), the slice `redcoat-line-infantry`, `redcoat-grenadier`, `redcoat-officer`, `civilian-farmer`. From set 3: a river with a ford and a steep bank, a walnut-wood bottom, a denser second bottom, ravines, a cut road, a beach with wagons, carts and teams, two guns on carriages. Powder smoke, a hard bright sun, dappled shade under the second bottom's trees; a dusk grade for the end card.

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Terrain id and layout.** `set-03-frontier-m6`; the field is under Braddock, so the layout (`src/level/layouts/monongahela-m5.ts`) builds it from Orme's plan and Sargent's survey.
2. **Camps.** The French-allied men are `against-crown` against the player's `british` side; no Native fighter is on the player's side.
3. **`ambush-from-cover`, `skirmish`, `retreat`, `column-march`, `crowd`** for the groups; a `retreat` that makes the regulars run down the road past the player.
4. **`pair assist`** for a wounded officer, and `unpair` at the ford.
5. **A fire lock is not used.** The player may fire freely; the engine's wet-powder rule is off (dry day).
6. **`ammoAtMost`** in `tr-kept-rounds`; `playerDead` as the fail.
7. **Sounds** (`A2_SOUNDS`): `snd-drums-fifes`, `snd-volley-heavy`, `snd-teams-carts`, `snd-river-crossing`. British drums and fifes at the ford only; no whoop, war cry or Native music.
8. **Timers during cards:** `t-break`, `t-stand` assume the clock stops during a cutscene and a choice card.

## 13. Triggers (in firing order)

`tr-start`, `tr-washington`, `tr-n1`, `tr-scout`, `tr-cross`, `tr-contact` (spawns the French side), `tr-n2`, `tr-fire`, `tr-n3`, `tr-retreat`, `tr-stand`, `tr-wounded-home`, `tr-river`, `tr-n4`, `tr-kept-rounds`, and two endings `tr-end-carried`, `tr-end-rally`, each playing `c-end`.

## 14. Sources used for this script (re-opened 2026-12-10)

- Sargent (1855), Orme's journal and Appendix IV. https://archive.org/details/historyofexpedit00sarg (the full-text stream, characters 600,000 to 872,833, read through a fetch tool: the phrases above and the French text "quoi, mon pere, tu veux donc mourir et nous sacrifier"; "laisserez-vous aller notre pere seul?"; "avant d'avoir pu gagner son poste"; "637 Sauvages"; "trois officiers, dont Monsieur de Beaujeu, 25 Soldats"; "a la premiere discharge"; "Si nos Sauvages ne s'etoient pas amuses a piller"). Orme's "a little before two o'clock" is not in the text: it reads "It was now near two o'clock."
- Washington to John Augustine Washington, 18 July 1755. https://encyclopediavirginia.org/primary-documents/letter-from-george-washington-to-john-augustine-washington-july-18-1755/ ("four Bullets through my Coat, and two Horses shot under me"; "A weak and feeble state of Health"). The phrases "scarce thirty" and "cut to pieces" are not in this letter (they are from the letter to his mother, not re-read).
- American Battlefield Trust. https://battlefields.org/learn/articles/battle-monongahela-july-9-1755 ("Ottawa, Shawnee, Delaware, and Mingos"; "nearly 900 British and provincial soldiers"; "The wounded were not spared the hatchet"; "bare-chested and covered in war paint"; "The Grenadier's March"; "supposedly").
- Citizen Potawatomi Nation Cultural Heritage Center. https://www.potawatomiheritage.com/?p=1142 (no author; the sentences quoted in the notes).
- Dictionary of Canadian Biography on Langlade. https://www.biographi.ca/en/bio/mouet_de_langlade_charles_michel_4E.html ("He claimed to have planned the ambush"; his mother Domitilde, "sister of Nissowaquet").
- Seven nations' home pages loaded 2026-12-10: the Little Traverse Bay Bands (https://ltbbodawa-nsn.gov/), the Grand Traverse Band (https://www.gtbindians.org/), the Citizen Potawatomi Nation (https://www.potawatomi.org/), the Wyandotte Nation (https://wyandotte-nation.org/), the Absentee-Shawnee Tribe (https://www.astribe.com/about-us), the Delaware Nation (https://www.delawarenation-nsn.gov/) and the Seneca-Cayuga Nation (https://dev.sctribe.com/heritage/history.php). Nothing from them is quoted.
- Carried from `monongahela.md` and not re-read: Burd's report, Sargent's survey, the roster, Washington's letter to his mother, the return of 877, the Park Service page.

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no errors and no warnings: every node has a marked option.
2. The Little Traverse Bay Bands' "Our Land and Culture" file is image-only and was not read; the Grand Traverse Band's timeline begins in the 1830s.
3. Open for the architect: whether `fire` (the what-if) is better as an objective failure than an ending, since the sources have men standing in the road without saying who stayed; and whether the road's 12 feet (3.7 m) is wide enough for the engine's NPC columns.

**Update 2026-12-11 (MD-07).** The end card says "friendly Native men", not "friendly Indians", in the narrator's voice; "killed Monakatuca's son" stays quoted from Orme.


**Update 2026-12-11 (MD-13).** `o-carry` is now activated by the carry option and `o-cartridges` is `initiallyActive`; neither was ever active, so they could not be earned.
