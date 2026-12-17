# M6. Edge Hill (`a2-edge-hill`)

> **Status.** Script and data written 2026-12-11 (historian, task MD-06). Data: `src/missions/data/m06-edge-hill.ts`, names in `registries-a2.ts`, tests in `tests/unit/mission-data-m06.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). **Tier A** for the ambush card and the closing card (`native-nations.md` Part 4, ADR 0011 D-14, ADR 0021 D-47, ADR 0022 D-48): the playable fighter segment is cut; the Native side is a card from Bouquet's letters turned to the other side, ambient fighters at a distance and a present-tense closing card; no Native speech; sourced words only; no outreach; no claim of review. The smallpox blankets are told in the History Notes only, in neutral, attributed wording. Sources: `docs/research/battles/bushy-run.md` (`BU`), `docs/research/native-nations.md` 1.2, 1.3 and 2.1 to 2.5, the outline sheet (`OUT`, `campaign-outline.md` M6), and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

One hill, one role, no weapon. You are an invented packhorse driver, a civilian and not a soldier, with a string of horses and a canteen, in Colonel Henry Bouquet's column of about 500 soldiers and about 340 flour-laden horses on 5 and 6 August 1763. An ambush card (Bouquet's own words, "the French" side of nothing: the Native fighters named as the accounts name them, with the Fort Pitt letter's belief given as the letter's). The convoy halts on the hill and Bouquet forms a ring; the wounded are laid in the middle and covered with flour bags. There is no water. A night with no fires. On the second morning the ring contracts, two light companies draw within the circle, the attackers press the gap and the sally comes from ground they cannot see: a cutscene, and you are not in it. Four choice nodes, two passes, two fails, one what-if. The outcome does not change with the choices, as in history. Length 12 to 15 minutes (section 2).

## Changes from the outline sheet (OUT, M6)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Terrain "set #3" | `set-03-frontier-m7`, 950 x 950 m (0.90 km2); `m1` to `m6` are taken | ADR 0012 S-50 |
| 2 | N1 "stack flour bags (H) / stand with the horses (N) / lead your string toward Bushy Run alone (B)" | Same; `bags` is marked `historical`; `alone` ends the day outside the ring (`o-fail-open`) | Bouquet: the wounded were covered with flour bags |
| 3 | N2 "give your canteen (H) / keep it (N) / drink alone (B)" | Same; `keep` is marked `historical` (the likeliest conduct where there was no water to spare); giving costs a thirst meter | Coordinator's rule |
| 4 | N3 "volunteer for a post (H) / rest (N) / slip away (B in grade only)" | Same; `rest` is marked `historical` (the sentries were soldiers); the slip is neutral in tone, -0.75, a sentry turns you back, grade cap B | Never scorn |
| 5 | N4 "stay with the horses (H) / pull the horses back from the gap (H) / run into the trees (B)" | Same; `stay` is marked `historical`; `run` ends the day as `o-wi-trees` | The outline's what-if |
| 6 | "Each group tied to one named nation" | Not done: the Army's page lists "primarily Delaware, Shawnee, Western Seneca, Mingo and some Ottawa," no source says who stood where, so the groups wear one plain trade-cloth kit and no nation is claimed for any group | Tier A: nothing invented |
| 7 | Ambush card quotes the Fort Pitt letter | Same, "its writer took them to be the ones who met the column. Bouquet does not say so. The game gives no count and no speaker." | The siege check (`BU`) |
| 8 | Closing card names seven nations including the Eastern Shawnee Tribe | Six nations; the Eastern Shawnee Tribe's site returned 403 today, so it is not named on the card and the notes say so | A nation is named only where its own page loaded |
| 9 | Fail "killed in the ring, or caught outside it" | `fc-dead` and `fc-outside` (in the ring, then beyond 120 m of its centre while fighting) | Live tests |
| 10 | "The hour of the sally disputed" | A cutscene with no clock time; both hours are in the caption | Parkman "about ten o'clock", the Army "mid-afternoon" |
| 11 | Native "half a mile" to Bushy Run | The 5 August letter, as re-read, says "a mile beyond this Camp"; the caption says "about a mile" | Verbatim |
| 12 | Bouquet "speaks only lines drawn from his letters" | He speaks nothing; the narrator quotes the letters | Same rule as M4 and M5 |
| 13 | Killbuck and Keelyuskung | In the notes only; Fenn spells the name "Killibuck" | Neither has a recorded word on the field |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a2-edge-hill`, 2, 6 |
| `title`, `date` | Edge Hill; 1763-08-05 to 1763-08-06, label "August 5 and 6, 1763" |
| `place` | Edge Hill, near Bushy Run, Colony of Pennsylvania (40.40, -79.67, a reference point) |
| `role` | A packhorse driver with Bouquet's convoy (invented), male, side `civilian`, outfit `packhorse-driver`, loadout empty |
| `targetMinutes` | [12, 15] |
| `map` | `set-03-frontier`, `set-03-frontier-m7`, 950 x 950 m; spawn (255, 8) facing west; 12:24, clear, summer |
| `meters` | `thirst`, "Thirst", rate 0.0012 per second, no fail on the meter |
| `intro` | `c-intro`, 43 s (three shots), three narrator captions (split to five lines for the caption band) |

**Light.** Sunrise about 05:00 and sunset about 19:10 (computed, `BU`); a waning crescent moon, 14 percent on the 5th, rising a few hours before dawn; a dark night. No weather is recorded: the game shows a dry, clear day and no heat mechanic. Thirst is the pressure.

**Map geography (all G).** The road runs east to west along z = 0 on the ridge, the convoy comes in from the east edge (the player spawns at (255, 8) with the string); the ring is about 100 m across at (150, 0) (`z-ring` r 50, `z-ring-wide` r 120 for the fail test, so a driver chasing a horse is not failed); the gap is at (110, -30); the hidden hollow for the sally is north-east at (230, -120); the trees where the fighters stand are south at (150, 120). The head of the column, where the ambush begins, is at (-100, 0). The next hill west (the graves) is off the play area, and there is no stream and no water anywhere on the map: no source records anyone fetching water.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 44 |
| 1. The march | card, `d-start`, wait 35 s | 70 |
| 2. The ambush | `c-ambush` 56 s, `d-fall`, N1, the walk into the ring (about 100 m) | 160 |
| 3. Day 1 | `d-fight1`, the wounded man (carry about 40 m), 30 s | 100 |
| 4. Night | `d-water`, N2, `d-night`, N3 | 130 |
| 5. Day 2 | `d-dawn`, 40 s, `d-contract`, N4 | 120 |
| 6. The sally | `c-sally` 40 s | 40 |
| End | `c-end` 64 s | 64 |
| **Total** | | **about 726 s (12.1 min)** |

If it runs over, shorten the 35 s wait and `d-fight1`.

## 3. Intro, objectives, fail, checkpoints

**Intro (44 s, three shots of 14, 14 and 16 s; the longer last shot fits the split captions).** The road, the string, the hill. Three narrator lines: the column and the date; who you are, said to be made up, and that no source says how the drivers were hired; the Neolin line as one summary of the war's causes, from the Battlefield Trust (a Delaware holy man whose vision of the Master of Life "emphasized ... the need to reject colonial society"), without his dates or his teaching on goods.

**Objectives.** Primary: `o-ring` (bring your string into the ring on the hill), `o-stay` (stay with your horses and the wounded through both days; done at the sally; fails if you die), `o-hold` (keep your string together as the ring contracts). Optional: `o-carry`, `o-water` (active when the canteen is given), `o-horse` (active when the horses are pulled back), `o-post` (active when the post is volunteered for). No kill score.

**Fail.** `fc-dead` (`playerDead`), `fc-outside` (the player has been in the ring and is beyond `z-ring-wide` while `fighting`); N1 `alone` also ends as `o-fail-open`.

**Checkpoints.** `cp-march`, `cp-ambush`, `cp-night`, `cp-dawn`, `cp-sally`.

## 4. Choice nodes (four)

| Node | Prompt | Options (tone, weight) | Marked historical, and why |
|---|---|---|---|
| `n-fall` | The convoy halts on the hill | **bags** stack flour bags over the wounded (heroic, +1); **stand** with the horses (neutral, +0.25); **alone** toward the stream (dark, -1, fail) | `bags`: Bouquet: "covered our wounded with the Flour" bags; no source records a driver doing it |
| `n-water` | A wounded man asks for your canteen | **give** (heroic, +1, thirst +0.12); **keep** (neutral, 0); **drink** alone (dark, -0.75) | `keep`: where there was no water to spare, the likeliest conduct |
| `n-night` | The night, no fires, soldiers on guard | **post** volunteer (heroic, +1); **rest** (neutral, +0.25); **slip** away with a pack animal (neutral, -0.75, a sentry turns you back, pass capped at B) | `rest`: Parkman has the sentinels and outposts, and nothing makes a driver stand one |
| `n-ring` | The ring is drawing in | **stay** at the middle with the horses (heroic, +1); **pull** the horses back from the gap (heroic, +1); **run** for the trees (dark, -1, the what-if) | `stay`: Bouquet records drivers who hid and horses that bolted; staying is the likeliest reading for a driver who did not |

Hesitation: -0.25 at each node. The outcome does not change with the choice, and choices change nothing outside M6 (never M7).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-ring` | pass | the sally done, no slip |
| `o-pass-slipped` | pass, cap B | the sally done, N3 `slip` |
| `o-fail-down` | fail | `fc-dead` |
| `o-fail-open` | fail | `fc-outside` or N1 `alone` |
| `o-wi-trees` | what-if | N4 `run` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the march: `d-start`; the ambush card: `d-ambush`; day 1: `d-fall`, `d-n1-bags`, `d-n1-stand`, `d-n1-alone`, `d-n1-hesitate`, `d-fight1`; the night: `d-water`, `d-n2-give`, `d-n2-keep`, `d-n2-drink`, `d-n2-hesitate`, `d-night`, `d-n3-post`, `d-n3-rest`, `d-n3-slip`, `d-n3-hesitate`; day 2: `d-dawn`, `d-contract`, `d-n4-stay`, `d-n4-pull`, `d-n4-run`, `d-n4-hesitate`, `d-sally`; the close: `d-end`.

**Attested (each with its source).** Bouquet's letters: "at one o'clock this afternoon, after a march of 17 miles" (5th); "including Rangers and Drivers"; "We took Post last night on the Hill where our Convoy halted," the camp "Surrounded ... at the distance of about 500 yards," "Distressed to the Last Degree, by a Total Want of Water," "within the Circle," "mistaking these motions for a Retreat," "Stupified by Fear, hid themselves in the Bushes," "Sallied out," "the Flour and every thing" destroyed (6th). Parkman: "stationed numerous sentinels and outposts," "Whatever our fate may be, I thought it necessary to give your Excellency this early information," "like a captive wolf," "about ten o'clock," the thirst. The Army: "primarily Delaware, Shawnee, Western Seneca, Mingo and some Ottawa," "mid-afternoon." The Trust: the Proclamation's "for the use of the said Indians," "forthwith to remove themselves." **Invented, and said so in the History Notes:** every line the head driver, the wounded man and the player speak. Bouquet and Major Campbell speak none; no Native person speaks.

## 7. Grading

Weights: objectives 35, optional 20, choices 45. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. Caps: `o-pass-slipped` B.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `head-driver` | the head driver | `civilian-farmer` | Invented; the main speaker |
| `bouquet` | Colonel Henry Bouquet | `redcoat-officer` | No lines; spawned at the ambush |
| `wounded-1` | a wounded soldier of the 42nd | `highland-soldier` | Invented; one line asking for water |
| `g-drivers` (8), `g-ring` (16, ring), `g-wounded` (6), `g-light` (10) | the ring | `civilian-farmer`, `highland-soldier` | `g-light` is the sally's party |
| `g-native-1` (10), `g-native-2` (12) | Native fighters at 60 to 150 m | `trade-cloth-man` | `side native`, camp `against-crown`, no line, no scalping, no nation claimed |

## 9. Depiction

Native fighters appear at a distance, in the trees, mostly unseen, never one "Indian" look but also never a nation the sources do not give; the plain trade-cloth kit with nothing added. No scalping, no prisoner shot (the one in Parkman is a caption line), no sound of a war cry. The drivers are working men: Bouquet records them dead, wounded and hiding, and the game never scorns a driver. The soldiers are the 42nd and others in plain Highland and line dress (Parkman's "kilts and plaids" is secondary). No fort of flour bags is built: the bags cover the wounded.

## 10. History Notes card and honest limits

The card is within 200 words. Twelve limits (the data file has the text): the name and the place; who the fighters were; the Native side in the nations' own words; the smallpox blankets (told here only, neutral, attributed); the day; the sally; the casualties; what "historical" means; the game's rules; who is invented; the Proclamation, Stanwix and Neolin; present-day nations and what was re-read. Fifteen sources: Bouquet's two letters, Parkman, Fenn, Trent, the Army, the Trust's Pontiac's Rebellion page, the Trust's Proclamation, the Park Service on Stanwix, and six nations' pages.

## 11. Asset needs

New: `highland-soldier` (the 42nd in plain Highland dress and the line dress of the 60th and 77th, as one pool with two looks), outfit `packhorse-driver` (plain linen and wool, broad hat, nothing else). `trade-cloth-man` and `redcoat-officer`, `civilian-farmer` exist. From set 3: a ridge road through tall forest, a hilltop with room for a 100 m ring, a hidden hollow, stumps and fallen timber, flour bags in stacks, a string of loaded packhorses (a prop group: a horse with a flour pack, about 12 to 20 visible, some bolting), litters. A dark night with no light sources; powder smoke; dry light.

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Terrain id and layout.** `set-03-frontier-m7`; its layout is `src/level/layouts/edge-hill-m6.ts`, with the ring, the hollow and the road.
2. **Packhorses.** A prop or actor model for a loaded horse that can stand in a string, be led, bolt (`snd-horses-bolt`) and be caught by interacting with `m-bolter`. The data does not drive them.
3. **A `ring` formation** for `g-ring` (E-21b), with `line-hold`; `skirmish` for the Native fighters round the ring; `crowd` for drivers.
4. **Camps.** The Native fighters are camp `against-crown`; the player is `civilian` and unarmed, so they do not target the player in the data; whether they should be able to hurt a civilian in the engine is the Lead's call (the fail is `playerDead`).
5. **`pair assist`** for a wounded soldier to `z-middle`, and `unpair`.
6. **A `thirst` meter** with a rate of 0.0012 a second and nothing but a HUD label and slow stamina or aim drain; no fail on the meter.
7. **A cutscene with no scene of a person.** `c-ambush` looks at trees and sky; `c-sally` may show soldiers moving from the hollow but nobody is hit.
8. **Timers during cards:** `t-ambush`, `t-dark`, `t-contract` assume the clock stops during a cutscene and a choice card.
9. **Sounds** (`A2_SOUNDS`): `snd-horses-bolt`, `snd-fire-scattered`, `snd-night-hill`, with `snd-volley-small` and `snd-teams-carts` reused. No whoop, war cry, drum, flute or Native music.
10. **Art ids:** `highland-soldier` (character), `packhorse-driver` (outfit).

## 13. Triggers (in firing order)

`tr-start` (card, march, 35 s timer), `tr-ambush` (cutscene, spawns), `tr-n1`, `tr-ring`, `tr-wounded-pair`, `tr-wounded-home`, `tr-fight1`, `tr-water`, `tr-n2`, `tr-night`, `tr-n3`, `tr-dawn`, `tr-contract`, `tr-n4`, `tr-caught`, `tr-sally` (cutscene), and two endings `tr-end-clean`, `tr-end-slipped`, each playing `c-end`.

## 14. Sources used for this script (re-opened 2026-12-10 and 2026-12-11)

- Bouquet to Amherst, 6 August 1763. https://explorepahistory.com/odocument.php%3FdocId=1-4-57.html ("We took Post last night on the Hill where our Convoy halted"; "Surrounded our Camp, at the distance of about 500 yards"; "total want of water"; "mistaking these motions for a Retreat"; "Major Campbell"; "Sallied out"; "the Flour and every thing destroyed"; "without molestation"; the drivers "Stupified by Fear, hid themselves in the Bushes"; the flour "Bags" reads "Hags" in the scan).
- Bouquet to Amherst, 5 August 1763. https://explorepahistory.com/odocument.php%3FdocId=1-4-56.html ("at one o'clock this afternoon, after a march of 17 miles"; "Bushy Run /a mile beyond this Camp/"; "exceeds Sixty killed or Wounded"; "including Rangers and Drivers"). The words "Edge Hill" and "no water" were not returned by the reading tool.
- Parkman (Gutenberg 39253): chapter XX, "like a captive wolf," "about ten o'clock," "stationed numerous sentinels and outposts," the thirst, "passed the fort in a body," the besiegers' march to attack Bouquet; Appendix D's "Distressed to the Last Degree, by a Total Want of Water." (The text read in parts: characters 540,000 to 640,000 and 900,000 to 1,000,000.)
- Fenn (2000), the saved PDF extracted locally: the memo of 7 July, Bouquet's 13 July reply, Amherst's 16 July answer, the invoice "to Convey the Smallpox to the Indians," "uncanny," "multiple sources of infection," "make no mention," Killibuck's 1765 words, 24 June.
- Trent's journal. https://www.umass.edu/legal/derrico/amherst/trent.html (the heading "May 24th [1763]"; Turtle's Heart and Mamaltee; "Out of our regard to them we gave them two Blankets and an Handkerchief out of the Small Pox Hospital").
- The Army, Training Ground. https://www.army.mil/article/4153/training_ground_the_battle_of_bushy_run_august_5_6_1763 ("primarily Delaware, Shawnee, Western Seneca, Mingo and some Ottawa"; "mid-afternoon of August 6"; "more than 50 casualties").
- The Trust's Royal Proclamation. https://www.battlefields.org/learn/primary-sources/royal-proclamation-1763 (7 October 1763; "for the use of the said Indians"; "forthwith to remove themselves from such Settlements"; the ban on private purchases).
- Delaware Nation history page (the bounties sentence; no 1763 and no Pontiac), Delaware Tribe of Indians About Us, Shawnee Tribe ("WE ARE THE SHAWNEE TRIBE"), Absentee-Shawnee Tribe, Seneca-Cayuga Nation and Wyandotte Nation: loaded 2026-12-10 and 2026-12-11. The Eastern Shawnee Tribe's site returned 403.
- Carried and not re-read: the National Historic Landmark nomination, HistoryNet, the Gazette letters in Parkman's notes, Burd's report, the Park Service page on Stanwix (read for M9).

## 15. Data notes and open questions (data lock 2026-12-11)

1. The validator reports no errors and no warnings: every node has a marked option (the coordinator's rule).
2. The Neolin line is sourced to the Battlefield Trust's Pontiac's Rebellion page (read 2026-12-11); Conn's dates and the "European goods" wording were dropped (coordinator ruling).
3. The sally cutscene has nobody speak; Bouquet's "very wisely Concerted" (Amherst, 31 August) is in no caption.
4. Open for the architect: whether a civilian player should be hittable by the `against-crown` groups in the engine (the data fails on `playerDead` only); and whether the 100 m ring is large enough for 16 soldiers, 8 drivers, 6 wounded and horses.


**Update 2026-12-11 (MD-13).** `o-water`, `o-post` and `o-horse` are now activated by their options (give the canteen, volunteer for a post, pull the horses back); none was ever active, so they could not be earned.


**Update 2026-12-11 (MD-14).** The intro's last shot is 16 s (intro 44 s): the splitter cut `d-intro` into seven parts and the captions need 43.9 s.

## 19. Walked beats added 2026-12-17 (length work)

Added to bring the walked play from about 2.8 minutes toward the 12 to 15 minute target. Data: `src/missions/data/m06-edge-hill.ts`. None is a recorded act of a driver; the notes carry a thirteenth limit saying so. Native content is unchanged: no new Native speaker, group or line.

| Beat | Objective, zones, markers | What the player does |
|---|---|---|
| Walk back down the string (before the ambush) | `o-string` (primary), `z-string-mid`, `z-tail`, `m-tail`; actor `tail-driver` | About 160 m east along the road to the last driver, a caption at the middle, then the ambush timer (20 s) starts; `o-ring` now begins after this |
| Flour bags (only if the player chose `bags`) | `o-bags` (optional), `z-pile`, `m-pile`, `m-cover`; flag `bags-open` holds the night until it is done | To the heap of unloaded packs (Bouquet: the wounded were covered with the flour bags) and back to the middle |
| The round of the ring at night | `o-word` (primary), `z-word-a/b/c`, `m-word-a/b/c`; actors `driver-east`, `driver-south`, `sentry-42` (spawn at `tr-water`); fallback timer `t-word-limit` 150 s | Pass the word "no fires, no talk, hold the horses" to three posts round the ring (Parkman: no fires, sentinels posted) |
| After the sally | `o-flour`, `o-litters`, `o-march` (primary), `z-flour`, `z-way-1/2/3`, `z-camp-road`, `m-flour`, `m-litters`, `m-camp` | Cut open the packs that cannot be carried (Bouquet of 6 August: the flour "for want of Horses could not be carried"), go to the litters, then lead the string west along the road; captions on the way, one on Bouquet's "without molestation" against Parkman's report that the camp was fired on. The mission now ends at `z-camp-road`, then `c-end` |

Not added, on purpose: any scene of a Native person; a water run (no source); a pair-carry with a litter (needs an interact spot in `src/level/layouts/edge-hill-m6.ts`). The new tasks are all zone-based so they need no layout change.
