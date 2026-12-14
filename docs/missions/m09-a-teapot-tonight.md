# M9. A Teapot Tonight (`a3-teapot`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-09). Data: `src/missions/data/m09-a-teapot-tonight.ts`, names in `registries-a3.ts`, tests in `tests/unit/mission-data-m09.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). Tier C plus E; Tier B for the two closing cutscenes (`native-nations.md` 4.1, ADR 0022 and D-49): no Native person, group or role, and no claim that any nation or community reviewed the cards. Sources: `docs/research/battles/boston-1765-1773.md` (`BO`), the outline sheet (`OUT`, `campaign-outline.md` M9), ADR 0022, and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

Two chunks on two crops of Boston, in order. A free Black Bostonian in April 1773 carries a bundle of the printed letter of 20 April, signed by Peter Bestes, Sambo Freeman, Felix Holbrook and Chester Joie, to a representative's door (3 minutes, D-49; the player is not a signer and not Newton Prince). A Boston tradesman, a shipwright by the game's choice, in the crowd outside Old South on 16 December: the cry, the walk to Griffin's Wharf, the Dartmouth's deck, the tea, the broken lock (9 minutes). The mission is about discipline: only the tea, no one hurt, nobody named. No weapon and no kill score. Two closing cutscenes follow: the costume borrowed the Mohawk name and the Kanien'kehá:ka are here today; and the land line of 1768 and 1774 told from the nations' own pages. Length 12 to 15 minutes (section 2).

## Changes from the outline sheet (OUT, M9)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Segment (a) delivers to "a representative's house" | Same (D-49), and the History Notes say Bell's one documented delivery was to Dexter at the Council Chamber door, not a house | Bell: Dexter recalled being "called out of the Council Chamber". The door is the game's |
| 2 | "Dexter, a merchant and legislator" | Named only in one caption, as the man Bell says Prince presented a pamphlet to; Bell has him on the Council in 1773 | Bell calls him "then on the Council" |
| 3 | Wording from the letter ("fire every humane breast", "deplorable case") | One sentence is printed: "The divine spirit of freedom, seems to fire every humane breast on this continent, except such as are bribed to assist in executing the execrable plan." The "deplorable case" and "natural right" lines are not printed | The sentence came from a search excerpt of a Macmillan sourcebook page that would not open; the Bochum page gave a paraphrase only |
| 4 | N1: deliver / printer / hold back | Same; the optional `o-printer` (leave a copy at the shop) can be done on any route; the printer route is a pass capped at B | One shop serves both |
| 5 | Outline N2 "at the recess" | At the first moment the shout goes up, after a cutscene that tells the day (10:00, 3:00, 4:00, 5:45) | The recess is told, not played |
| 6 | N3 `pocket tea` flagged G | Kept as a bad option with the line "A common story says some did; no page opened for this game has it" | Not opened |
| 7 | Fail: "recognised and named by a loyalist or customs man" | A `customs-man` NPC (sight 16 m, cone 40 degrees, a lantern) watches the shore end; the engine's `spotted` ends the run. A game rule, said so in the fail message | No source says anyone was named |
| 8 | Fail: "damage to anything but the tea" | N3 `smash` sets `damaged`, which fails at once; the party is told to destroy only the tea | Outline |
| 9 | "A running counter of 342 on a card" | No counter; three stacks of chests, interact each; the end cutscene says all 342 (NPS) | There is no per-ship count in a source |
| 10 | The Samuel Adams line only on a card "tradition says" | Narrator line in the Old South cutscene: "takes it as tradition", "no contemporary record" | The Trust page does not call it tradition; the game does |
| 11 | Closing present-tense card names the Kanien'kehá:ka, the Saint Regis Mohawk Tribe, the Mohawk Council of Kahnawà:ke | Same, as the first of two cutscenes | Architect's acceptance, ADR 0022 consequences |
| 12 | The land line is on the History Notes card | A cutscene (`c-nations`, 7 narrator lines) plus the limits; the schema's History Notes have no Tier B slot | M16 and M17 do the same |
| 13 | The NPS says Johnson pushed the treaty through "beyond his authority" | Not used: the NPS page read for this game says the Board of Trade ordered him to change the line and he refused | The phrase is not on the page |
| 14 | "Point Pleasant ... Cornstalk" | Cut at data lock 2026-12-10 (MD-01): the `c-nations` caption ran long, so the Point Pleasant sentence is gone and Camp Charlotte stays in the Onondaga line. No casualty figure, no nation-hosted member essay | ADR 0022 R-26 rulings |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a3-teapot`, 3, 9 |
| `title`, `date` | A Teapot Tonight; 1773-04-20 to 1773-12-16, label "December 16, 1773" |
| `place` | Boston, Province of Massachusetts Bay (42.3601, -71.0589, a reference point) |
| `role` | A Boston tradesman, a shipwright (composite), male, side `civilian`, outfit `tea-party-disguise`, loadout empty |
| `segments` | `seg-messenger` (a free Black Bostonian carrying the printed letter, composite, `sex: choice`, outfit `civilian-artisan`, card "April 1773") |
| `targetMinutes` | [12, 15] |
| `map` | `set-04-boston`, `set-04-boston-m2` (S6b, the letter's crop, 900 x 600 m, 0.54 km2); spawn (-150, 90) facing east |
| `stages` | `st-wharf`: `set-04-boston-m3` (S6c, Griffin's Wharf, 700 x 700 m, 0.49 km2; the terrain id is a guess to confirm), rain, 17:45, winter; stage card "December 16, 1773, a quarter to six" |
| `environment` | start 10.5, clear, spring |
| `intro` | `c-intro`, 36 s (three shots), three narrator captions |

**Light.** 16 December 1773: sunset about 16:29, a thin moon about 7 percent lit and set early (computed, `BO`): full dark from six. The Park Service has "freezing December rain" at 5:45; the game keeps rain at the start and moves to overcast by about 18:20 and 21:00. Hewes remembered "the stillest night". No tide is given anywhere (section 12).

**Map geography (all G).** Letter: the street at (-110, 70), the printer at (-120, 82), the representative's door at (80, -60). Wharf: Old South is a cutscene at the crop's west edge (-285, -40); the street runs east along z = -40 and bends to the wharf head at (20, 0); the wharf runs east to (170, 0); the Beaver lies at (60, -22), the Dartmouth at (140, -22), the Eleanor at (100, 24). The three stacks of chests are at (132, -22), (146, -22) and (140, -27). The customs watcher stands at (10, 70), well away from the route. The real Old South to wharf walk is about 0.8 km (a G estimate that matches the Park Service's ten minutes); the game folds it to about 280 m. The wharf's exact site is disputed.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 36 |
| 1. The letter | Segment card, `d-seg-start` about 35 s, N1, the walk (about 40 to 60 m to a door or the shop), delivery lines about 25 s | 170 |
| 2. Old South | Stage card, `c-oldsouth` 42 s, `d-street`, N2 | 90 |
| 3. The walk | `d-march`, the walk about 280 m (about 75 s), the head of the wharf, `d-split` | 120 |
| 4. The ship | Deck, `d-aboard`, N3, chests (three interactions, about 90 s), the lock, N4 | 270 |
| End | `c-end` 20 s, `c-nations` 98 s | 118 |
| **Total** | | **about 800 s (13.4 min)** |

The Point Pleasant sentence is already cut (MD-01). If it still runs over, trim another `c-nations` line, then the optional printer visit.

## 3. Intro, objectives, fail, checkpoints

**Intro (36 s).** Three shots: the wharf with the ships, the printer's street, a high view of the wharf. Three narrator lines: the three ships and 342 chests; a letter in the spring that has nothing to do with tea; the two people you will be.

**Objectives.** Primary: `o-letter` (carry the printed letter to a representative; done when `delivered`, fails if `held`), `o-board` (walk to the wharf with your group and go aboard; done when `aboard`), `o-tea` (destroy the tea, and only the tea; done when three stacks are split). Optional: `o-printer` (leave a copy at the printer's shop), `o-crew` (tell the crew no harm is meant), `o-boy` (help the boy off the deck), `o-report` (report the broken lock to the leaders).

**Fail.** `fc-cargo`: N3 `smash` sets `damaged`. `fc-named`: the customs watcher has the player spotted (the engine's `spotted` condition, live) before the tea is done. A game rule; the message says no source records anyone being named. There is no fail for harm to a person: nobody can be hurt in this mission, and the history confirms none was.

**Checkpoints.** `cp-letter`, `cp-oldsouth`, `cp-wharf`, `cp-deck`.

## 4. Choice nodes (four)

| Node | Prompt | Options (tone, weight) | Documented |
|---|---|---|---|
| `n-letter` | A bundle of the printed letter; where does it go | **deliver** to a representative's house (heroic, +1, historical); **printer** to be handed out (neutral, +0.25, cap B); **hold** back (dark, -1, `held`, cap C) | The letter was printed for the legislators (Bell says it was printed for distribution to legislators) |
| `n-recess` | The shout goes up | **wait** (neutral, +0.25); **cry** the Park Service's words (neutral, +0.25, historical); **warn** a ship's master (dark, -1, what-if `o-wi-warn`) | The cry |
| `n-aboard` | The Dartmouth's deck | **tell** the crew no harm is meant (heroic, +1, historical, `told`); **smash** other cargo (dark, -1, fails); **pocket** tea (dark, -0.75); **boy** help him off the deck (heroic, +1) | Wyeth ordered the crew to open the hatches (not re-read); the others are the game's |
| `n-lock` | A lock has broken | **report** (heroic, +1, historical, `reported`); **replace** it yourself (neutral, +0.25); **silent** (dark, -0.75) | The Sons of Liberty replaced it (NPS) |

Hesitation: N1 -0.25 (you carry it to a door), N2 -0.25 (you hurry after the crowd), N3 -0.25 (you stand until the work begins), N4 -0.25 (you leave the lock). Choices change nothing outside M9 (never M10).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-tea` | pass | the letter delivered at a door, three stacks split, N4 done |
| `o-pass-printer` | pass, cap B | N1 `printer` |
| `o-pass-held` | pass, cap C | N1 `hold` |
| `o-fail-cargo` | fail | N3 `smash` |
| `o-fail-named` | fail | `fc-named` |
| `o-wi-warn` | what-if | N2 `warn` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the letter: `d-seg-start`, `d-n1-deliver`, `d-n1-printer`, `d-n1-hold`, `d-n1-hesitate`, `d-delivered`, `d-printed`, `d-held`; the night: `d-oldsouth` (the cutscene), `d-street`, `d-n2-wait`, `d-n2-cry`, `d-wi-warn`, `d-n2-hesitate`, `d-march`, `d-split`, `d-aboard`, `d-n3-tell`, `d-n3-smash`, `d-n3-pocket`, `d-n3-boy`, `d-n3-hesitate`, `d-tea`, `d-lock`, `d-n4-report`, `d-n4-replace`, `d-n4-silent`, `d-n4-hesitate`; the close: `d-end`, `d-nations`.

**Attested (each with its source).** Park Service: "Nearly 5,000 people, a third of Boston's entire population"; Rotch's return "through the freezing December rain"; "concealing their identities with cloaks and soot for their faces"; "Boston Harbor, a teapot tonight!"; "no resistance from the ships' crews"; "A single lock has been accidentally broken during the action"; Hewes's "the stillest night ensued that Boston had enjoyed for many months"; "Mohawk motifs as a symbol". American Battlefield Trust: Adams's "This meeting can do nothing further to save the country" (labelled tradition). Bochum page: the letter's date and four signers. Macmillan sourcebook (through a search excerpt): the printed sentence of the letter. Bell: Dexter's recollection. Park Service, Onondaga Nation, Oneida Indian Nation, Encyclopedia Virginia, the Absentee-Shawnee Tribe: the land-line lines. **Invented, and said so in the History Notes:** every line the player, the representative, the printer, the mate, the boy and the leader speak. **Petitioners:** named in a narrator line, quoted as printed, and given no spoken line.

## 7. Grading

Weights: objectives 40, optional 20, choices 40. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. Caps: `o-pass-printer` B, `o-pass-held` C.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `rep`, `printer` | A representative (at the townhouse door, (78.5, -60.5)), a printer | `civilian-gentleman`, `civilian-artisan` | Composites; unnamed; the letter segment |
| `mate`, `boy`, `leader` | The Dartmouth's mate, a boy of the crew, one of the party's leaders | `sailor`, `civilian-boy`, `tea-party-man` | Composites; `essential`; the boy is the game's (no source places one on the ships) |
| `customs-man` | A customs watcher | `civilian-gentleman`, side `loyalist` | Composite; `guard:z-customs`; sight 16 m, cone 40 degrees, a lantern; a game rule |
| `g-street`, `g-party-a`, `-b`, `-e`, `g-crews`, `g-shore` | 8, 12 each, 12, 20 | civilians, `tea-party-man`, `sailor` | Crowds `unarmed` |

No Native, no Black participant, no historical figure is on the stage. Newton Prince and Samuel Dexter are named in one narrator caption each; the petitioners are named in one.

## 9. Depiction

The party is Boston tradesmen in cloaks or blankets, hats, soot and red ochre on the face. Nothing in the costume is a Native costume: no feathers, no headdress, no beadwork, no paint pattern, no weapon. The Park Service says the men wore "Mohawk motifs as a symbol"; the Trust says they were disguised as Indians, "later described as Mohawks." Both are quoted; the note says it was a costume worn by colonists and names the nations it borrowed from, in the present tense. Hutchinson and Rotch are not on stage; the crews are not villains and are not harmed. The messenger is a free Black Bostonian by construction (G): the signers were enslaved, the player never plays an enslaved person (ADR 0008 R-E), and no real person gets an invented inner life. No face is invented for Prince.

## 10. History Notes card and honest limits

The card (what happened, dramatized) is within 200 words. Thirteen honest limits (the data file has the text): the trade; the letter; Prince and the door; the party's size; Samuel Adams; the wharf; the tide; the costume; the customs watcher; the boy and the pocketed tea; the lock; the land line; the nations' names. Twelve sources: Park Service tea party timeline; Trust "Boston a Teapot Tonight!"; the Bochum letter page; the Macmillan sourcebook letter page; Bell on Prince; Park Service Fort Stanwix 1768; Onondaga chronology; Oneida Indian Nation "Hanyery"; Encyclopedia Virginia "Lord Dunmore's War"; the Absentee-Shawnee Tribe; the Saint Regis Mohawk Tribe; the Mohawk Council of Kahnawà:ke.

## 11. Asset needs

Mission-unique: the outfit `tea-party-disguise` and the character `tea-party-man` (cloak or blanket, hat, soot and red ochre on the face; the art team must not use any Native garment or ornament). From set 4: S6b for the letter (a street, a printer's shop front with a door, a representative's door); S6c for the wharf (Old South's street, the wharf with a gangway, three ships with decks and hatches, stacks of chests that break open, a dark shore). Tea in the water as a particle or decal; rain and wet wood; lanterns on the wharf (emissive, few on the Low preset).

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **A role segment as the mission's first play**, as in M8: `switchRole('seg-messenger')` in the first trigger after the intro; the main role does not play until `st-wharf`. `enterStage` then `switchRole('main')` must spawn the main role at the stage's `map.spawn`, not the mission's.
2. **Terrain id.** `set-04-boston-m3` for S6c is kept (section 15 item 2) and is the wharf stage's crop in `src/level/layouts/teapot-m9.ts`.
3. **`civilian` roles and the unarmed rule** as in M8 (no cartridges, nobody targets the player).
4. **`spotted` for a civilian NPC.** The `customs-man` needs sight, a cone and a lantern; a masked man must be seen by a civilian actor, not by a soldier. Checked in the engine: a `loyalist` sentry (`guard`) is hostile to a `civilian` player, so `spotted` works and no dwell fallback is needed.
5. **A boat-free deck.** Walkable ship decks at a quay (three ships), with hatches that open and stacks of chests the player can interact with (`m-chest-1..3`); `absoluteY` may be needed for the deck.
6. **Column march and `goto` for three party groups** into three ship zones, then idle; `crowd:z-shore`, `crowd:z-street` for civilians, with the `unarmed` troop class.
7. **Sounds** (`A3_SOUNDS`): `snd-rain-street`, `snd-ship-creak`, `snd-chest-break`, `snd-tea-splash`, `snd-lock-break`; reused: `snd-crowd-murmur`.
8. **Art ids** (`A3_CHARACTERS`, `A3_OUTFITS`): `tea-party-man`, `tea-party-disguise`, with the no-Native-garment rule above; `civilian-gown` from M8.
9. **No tide and no Navy boat** are modelled; the ships sit alongside.

## 13. Triggers (in firing order)

`tr-start` (the segment switch, checkpoint, sound, caption), `tr-n1`, `tr-printer-visit`, `tr-door`, `tr-printer-route`, `tr-held` (plays `d-held`), `tr-seg-after` (waits for the letter caption, then a 6 s timer), `tr-wharf` (stage, role, cutscene, spawns, objective, sound, caption), `tr-n2`, `tr-march`, `tr-wharf-head` (crews, watcher, mate, boy, leader, party split), `tr-aboard`, `tr-n3`, `tr-tea`, `tr-chest-1`, `-2`, `-3`, `tr-lock`, `tr-n4`, `tr-tea-done`, and three end triggers (`tr-end-held`, `tr-end-printer`, `tr-end-tea`), each followed by `c-end` and `c-nations`.

## 14. Sources used for this script (opened 2026-12-10)

- National Park Service, "Boston Tea Party in Real Time." https://home.nps.gov/articles/000/boston-tea-party-in-real-time.htm (read: the 10:00 crowd, the adjournment to 3:00, Rotch's ten-mile trek, the restless 4:00, 5:45 "through the freezing December rain", 6:00 "Boston Harbor, a teapot tonight!", about 150 men with "Mohawk motifs", "cloaks and soot", the ten-minute walk, three groups, "no resistance from the ships' crews", 342 chests, one lock broken, Hewes).
- American Battlefield Trust, "Boston a Teapot Tonight!" https://www.battlefields.org/learn/articles/boston-teapot-tonight (read: "disguised as Indians (later described as 'Mohawks')", soot and red ochre, "approximately 150", the two cries, Adams's line, "Many details remain unknown about who exactly the 'Mohawks' were").
- Ruhr-Universität Bochum, "Petition by four Slaves, 1773." https://www.ruhr-uni-bochum.de/gna/Quellensammlung/02/02_petitionbyfourslaves_1773.htm (read through a reading tool that paraphrased the German headnote and gave the citation line "Boston Committee of Correspondence, April 20th, 1773, (Boston, 1773)"; the full letter was not reproduced).
- Macmillan sourcebook page, "Peter Bestes and Massachusetts Slaves, Letter to Local Representatives (1773)." https://digfir-published.macmillanusa.com/hewittsources/hewittsources_ch5_6.html (did not open; one sentence of the letter came from a search excerpt that cited it).
- J. L. Bell, "Newton Prince and the Struggle for Liberty." https://allthingsliberty.com/2014/12/newton-prince-and-the-struggle-for-liberty/ (read: the letter dated "Boston, April 20th, 1773" printed for distribution to legislators; Dexter's recollection and note, "lemon merchant"; copies for other House members; no response described).
- National Park Service, "1768 Boundary Line Treaty of Fort Stanwix." https://www.nps.gov/articles/000/1768-boundary-line-treaty-of-fort-stanwix.htm (read: the six nations that signed, "on behalf of the Six Nations, Shawnee, Delaware, Mingo", 2 and 5 November, the Oneida carrying place dispute, the Board of Trade and "Johnson refused").
- Onondaga Nation, "A chronology of major events ... 1763 to 1832." https://www.onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832 (read: 24 October through 6 November, "a line the Haudenosaunee assert is the final line", Camp Charlotte "violates the 1768 Treaty of Fort Stanwix").
- Oneida Indian Nation, "Hanyery: Beyond Oriskany." https://www.oneidaindiannation.com/stories-and-heritage-hanyery-beyond-oriskany (read: "When the British coerced the Oneidas into ceding a section of their territory, including lands encompassing Oriska").
- Encyclopedia Virginia, "Lord Dunmore's War." https://encyclopediavirginia.org/entries/lord-dunmores-war/ (read: Point Pleasant on 10 October 1774 under Cornstalk; Camp Charlotte terms accepted 19 October; the Shawnee "did not recognize the authority of the Six Nations to cede the territory").
- Absentee-Shawnee Tribe of Indians of Oklahoma, "About Us." https://www.astribe.com/about-us (read: "there are three federally-recognized tribes of the Shawnee People").
- Saint Regis Mohawk Tribe, https://www.srmt-nsn.gov, and Mohawk Council of Kahnawà:ke, https://www.kahnawake.com (read: the Tribe's name and Akwesasne; the Council's name and "Kanienkehaka" on its welcome page and "Kanien'kehá:ka" on a registry page; no history is taken from either).
- Not read: Colonial Williamsburg and PBS on the 6 January 1773 petition (403 earlier), a page for Wyeth's recollection, the Eastern Shawnee Tribe and the Shawnee Tribe sites, a member's essay on Point Pleasant on the Seneca-Cayuga Nation's site, Edelson (the earlier research used them; none is taken here).

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no errors and no warnings: every node has a historical option.
2. Terrain id (MD-01 check, 2026-12-10): `set-04-boston-m3` is kept. Grep of `src/level`, `assets-src/pipelines/specs` (`packs.json`, specs) and `docs/research/maps-and-geography.md` finds no crop definition for S6c anywhere; the only Boston ids in use are `m1` (S6a, M10), `m2` (S6b, M7 and M8) and `m6` (S6d, M13), and the id rule is ADR 0012 S-50 (`<set pack id>-m<N>`, N the crop number). `m3` is unclaimed and is the next number after S6b. The level builder has to give S6c its layout; if it numbers the crop otherwise, rename here and in the data.
3. Spotted rule (MD-01 check): kept. The engine's `hostile()` makes a `loyalist` actor in a sentry mode (`guard`) hostile to a `civilian` player, so `customs-man` can raise `spotted`; the six-second dwell fallback is not needed.
4. Point Pleasant cut from `c-nations` (MD-01).
5. The `Kanien'kehá:ka` spelling is the Council's registry-page form; the welcome page spells it "Kanienkehaka". The Lead ruled (MD-01) to keep the registry spelling.
6. Open for the architect: the sentence of the letter (one source, a search excerpt) and whether to print it; the `civilian` role side; whether the `customs-man` rule (a civilian NPC who spots a masked man) is worth the engine work or should become a zone dwell; and whether `c-nations` at 98 s is too long (the master table keeps M9 at 13 minutes).


**Update 2026-12-11 (MD-13).** `tr-held` now plays `d-held` (the caption was defined and never played) and `tr-seg-after` waits for it, replacing the 5 s timer.


**Update 2026-12-11 (MD-14).** `rep` now stands at (78.5, -60.5), at the door of the townhouse and not inside it (it was at (80, -64), 2.3 m inside the collider). The caption splitter (`src/missions/data/split-captions.ts`) now also breaks a long single sentence at a semicolon, at a comma before a conjunction, or after a closing quotation, so some captions in this mission are cut in two; the words are unchanged.
