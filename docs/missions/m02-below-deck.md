# M2. Eight Weeks Below Deck (`a1-below-deck`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-02). Data: `src/missions/data/m02-below-deck.ts`, names in `registries-a1.ts`, tests in `tests/unit/mission-data-m02.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). Tier C plus E (the witness beat); no Native person, group or role (ADR 0022, 0024 D-53 and D-54). Sources: `docs/research/battles/voyage-1750.md` (`VY`), `docs/research/colonial-life.md` (`CL`, section 8 M2 and the hero names), the outline sheet (`OUT`, `campaign-outline.md` M2), ADR 0024, and the pages re-opened at data lock (section 14). The dialogue ids in section 6 are the data's ids.

## Summary

Two small maps, one invented role. You are a young Ulster Scots-Irish person (either sex, name picked by the player from the period list) with a mother and a younger brother, aboard an invented merchant ship in Belfast Lough in August 1750. Beat one: waiting for the wind and what to buy (a wait of fourteen days is documented for one Ulster family of 1734). Beat two: at sea, rations, a neighbour's sick child, a gale (Mittelberger's "2 or 3 nights and days"; pumps worked "day and night" on a 1734 Ulster ship). Beat three: the ship at anchor off Philadelphia in early October, where buyers come aboard and the sale of your years is bargained at a table on deck. Four choice nodes, three passes, one fail, one what-if. No weapon, no kill score and no count of the dead. Length 12 to 15 minutes (section 2).

## Changes from the outline sheet (OUT, M2)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Primary: "reach Philadelphia alive with a signed contract and at least one kin still with you" | Three primaries: `o-sail` (get across with your family), `o-kin` (keep your mother and brother with you to the end; fails if the family is parted), `o-sign` (sign at the table). A `fever` meter ends the run if too many hard choices pile up | Splits one sentence into testable parts; "kin" is two named kin |
| 2 | N1 "spend coin on water and food (H) / buy a little (N) / save the coin (B for health, better at the bargaining table)" | Same three; `spend` is marked `historical` (the documented cost of waiting) | Coordinator's rule, 2026-12-10: the likeliest reading is marked and the notes say it is not a recorded act |
| 3 | N2 "share rations with a sick child (H) / keep them (N) / sleep on deck in bad weather (B, exposure)" | Same. `keep` is marked `historical` (the likeliest conduct of a hungry family), not `share`; `deck` adds the most fever | A mark is a best reading, never a verdict |
| 4 | N3 "help at the pumps (H) / hold the hatch (N) / rush the ladder (B)" | Same. `pumps` marked `historical` (pumps "day and night" on an Ulster ship in 1734); `rush` ends the run as the what-if `o-wi-ladder` | The outline had no what-if; "arrive in debt on a longer term" is now `o-pass-redeemed` capped at B |
| 5 | N4 four options including "sign for your children's service to stay together" | The hero is young and has a brother, so the fourth is "sign with your brother for one household"; `farm` is marked `historical` (four years is the usual term) and parts the family | A young person has no children; the separation of families is the documented harm |
| 6 | Optional "learn a trade term" | `o-trade`: active when the shop option is taken, done when the shop term is signed (`trade` flag) | One act, one flag |
| 7 | Weiser "caption-only NPC at the German ship's gangway" | Kept, with `o-weiser` (optional: walk to the ship's rail and notice him) and the caption saying no source puts him there in October 1750 | D-54 |
| 8 | Witness beat in the outline's words | Kept ("a few enslaved people ashore to be sold. No one on it had a say"), heard as oars, a hatch and a buyer's voice; nothing staged; no number | D-53; the 1911 and 2012 counts cannot be reconciled |
| 9 | "A convict ship ... a hull with a guard and the sound of chains" | A hull and the sound of chains; no guard actor is placed (a guard would be a person on a convict ship) | "never its people" |
| 10 | Fail "all kin lost or separated and no contract" | One fail: the fever meter reaches 0.59, from saving the coin, sleeping in the wet and freezing in the gale together. The family parting is the `o-kin` objective failing and a lower pass, not a fail | The sources give no honest way to lose all kin by one choice; a chain of hard ones is the game's frame |
| 11 | Louisbourg arrival caption (outline "Section 5") | Not used | `VY` mismatch row 14: no source was opened |
| 12 | Hero name | Never in a caption: the app sets it; captions say "you" | The schema has no name token (open question 3) |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a1-below-deck`, 1, 2 |
| `title`, `date` | Eight Weeks Below Deck; 1750-08-15 to 1750-10-10, label "August to October 1750" |
| `place` | Belfast Lough to the Delaware (54.67, -5.80, a reference point) |
| `role` | A young Ulster Scots-Irish emigrant (invented), `sex: choice`, side `civilian`, outfit `ulster-emigrant` (woman's cut `ulster-emigrant-f`), loadout empty |
| `targetMinutes` | [12, 15] |
| `map` | `set-01-atlantic`, `set-01-atlantic-m1`, 60 x 24 m, `bounded: true` (the ship; ADR 0011 R-C); spawn (-18, 2) facing east |
| `stages` | `st-anchor`: `set-02-philadelphia`, `set-02-philadelphia-m1`, 700 x 1000 m (0.7 km2), 07:12, clear, autumn; stage card "Early October 1750, by our calendar" |
| `environment` | start 17.0, overcast, summer |
| `meters` | `fever`: "Fever in the family", 0 to 1, no rate |
| `intro` | `c-intro`, 42 s (three shots), three narrator captions |

**Light.** Early October 1750: sunrise about 06:15 and sunset about 17:40 (computed, `VY`); the moon is 72 percent lit and waxing (computed). The weather is not recorded for any day, so the game chooses: overcast in the Lough, a storm in the gale, a clear cool morning at anchor. Below deck is lamp light.

**Map geography (all G).** Ship: the hold, the cook area and the ladder on the west half (x -25 to 5), the deck east of the ladder (x 8 to 28), the pump at (23, -4). No source gives a deck height, a berth size or a layout. Anchorage: the player's deck at (150, 0) in the river, about 8 m abeam (everything on it sits within 4 m of the centreline, `z-anchor-deck` r 6, the table at (146, 2), the rail at (148, -3); changed 2026-12-10 for the level), the German ship at (150, -42), the convict ship at (150, 46), the small West Indian vessel at (150, 112), the Market Street wharf at the west edge (-300, 0). The sale is aboard at anchor; the wharf is where the free walk ashore and is a distant marker only.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 42 |
| 1. The Lough | `d-wait` about 28 s, N1, the choice's reply | 90 |
| 2. At sea | Card 6 s, `d-sea` about 28 s, N2, the reply | 100 |
| 3. The gale | `d-storm`, N3, the pumps (three turns, about 30 s) or the hatch (22 s), `d-calm`, `d-land` with a 5 s card | 200 |
| 4. At anchor | Stage card, `c-arrival` (42 s), `d-anchor`, `d-witness`, `d-convict`, the walk to the rail and the table | 200 |
| 5. The table | `d-master`, N4, the reply | 90 |
| End | `c-end` 48 s | 48 |
| **Total** | | **about 770 s (12.8 min)** |

If it runs over, shorten `d-sea` line 2, then cut the `o-weiser` walk.

## 3. Intro, objectives, fail, checkpoints

**Intro (42 s).** The ship's hold, the deck, and the berths. Three narrator lines: the date and that the ship is made up; the sources (an Ulster family of 1734 and one German passenger of 1750); who you are, said to be made up.

**Objectives.** Primary: `o-sail` (get across with your family; done at `landed`, which an ending sets; fails with the fever), `o-kin` (keep your mother and brother with you to the end; done when `signed` and not `apart`, fails at `apart`), `o-sign` (sign at the table; marker the table). Optional: `o-child` (keep the neighbour's child fed; done by sharing), `o-trade` (bargain for a trade; active from the shop option and done by its term), `o-weiser` (notice the farmer at the German ship's gangway; done when you reach the rail). No distance, no clock against the voyage, no count of the dead.

**Fail.** `fc-fever`: the `fever` meter reaches 0.59. Save the coin (+0.15), sleep on deck (+0.35) and freeze in the gale (+0.1) together reach 0.6; any honest route stays far below. The fail message says one German ship's tally is not an average and that the end is the game's frame.

**Checkpoints.** `cp-lough`, `cp-sea`, `cp-storm`, `cp-anchor`.

## 4. Choice nodes (four)

| Node | Prompt | Options (tone, weight, effect) | Marked historical, and why |
|---|---|---|---|
| `n-provisions` | Waiting on the wind; boats alongside | **spend** most of the coin (heroic, +1); **little** (neutral, +0.25, fever +0.05); **save** the coin (dark, -0.5, fever +0.15) | `spend`: passengers waiting in port spent money and food (Mittelberger on Rotterdam; Witherspoon's family lay windbound fourteen days). No source says what one passenger bought |
| `n-rations` | The neighbour asks for a share | **share** (heroic, +1, fever +0.05, `child-fed`); **keep** your ration (neutral, 0); **deck** sleep in the wet (dark, -0.75, fever +0.35) | `keep`: the likeliest conduct of a hungry family; no source records what any passenger did |
| `n-storm` | The gale | **pumps** (heroic, +1, three interactions or a 120 s fallback); **hold** the hatch (neutral, +0.25, 22 s); **rush** the ladder (dark, -1, what-if) | `pumps`: pumps worked "day and night" on an Ulster ship in 1734 (Witherspoon, one ship); nothing records a passenger at the pump |
| `n-bargain` | The table on deck | **shop** five years (heroic, +1, `trade`); **farm** four years (neutral, +0.25, `apart`); **countryman** stands surety (heroic, +0.5, pass capped at B); **together** one household (neutral, +0.5) | `farm`: four years is the usual term in the secondary count; terms of three to six years are Mittelberger's |

Hesitation: N1 -0.25 (fever +0.1), N2 -0.25 (fever +0.1), N3 -0.25 (fever +0.1, hold), N4 -0.5 (the master chooses the farm and parts the family). Choices change nothing outside M2 (never M3, where the hero's term is four years whatever is chosen).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-trade` | pass | N4 `shop` |
| `o-pass-contract` | pass | N4 `farm` or `together`, or hesitation |
| `o-pass-redeemed` | pass, cap B | N4 `countryman` |
| `o-fail-fever` | fail | `fc-fever` |
| `o-wi-ladder` | what-if | N3 `rush` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the Lough: `d-wait`, `d-n1-spend`, `d-n1-little`, `d-n1-save`, `d-n1-hesitate`; at sea: `d-sea`, `d-n2-share`, `d-n2-keep`, `d-n2-deck`, `d-n2-hesitate`; the gale: `d-storm`, `d-n3-pumps`, `d-pump-done`, `d-n3-hold`, `d-n3-rush`, `d-n3-hesitate`, `d-calm`, `d-land`; the anchorage: `d-arrive`, `d-anchor`, `d-witness`, `d-convict`, `d-weiser`, `d-master`; the table: `d-n4-shop`, `d-n4-farm`, `d-n4-countryman`, `d-n4-together`, `d-n4-hesitate`; the close: `d-end`.

**Attested (each with its source).** Ford (1915): Witherspoon's "lay windbound in the Lough at Belfast fourteen days" and the leak that kept the pumps going "day and night". Mittelberger (1898 translation): "warm food is served only three times a week"; the water "very black, thick and full of worms"; "a gale rages for 2 or 3 nights and days" and "the people cry and pray most piteously"; "32 children ... thrown into the sea"; "weep for joy, and pray and sing"; "go on board the newly arrived ship"; "must often remain on board in front of the city for 2 or 3 weeks"; buyers "20, 30, or 40 hours away"; "till they are 21 years old"; "Many parents must sell and trade away their children like so many head of cattle." **Invented, and said so in the History Notes:** every line the player, the mother, the brother, the neighbour, the mate, the master and the buyers speak. Weiser has no line.

## 7. Grading

Weights: objectives 35, optional 20, choices 45. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. Caps: `o-pass-redeemed` B.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `mother`, `brother` (stage 1), `mother-2`, `brother-2` (stage 2) | your mother, your younger brother | `civilian-woman-working`, `civilian-boy` | Invented; `essential`; two ids because an actor lives in one stage |
| `neighbour`, `sick-child` | a neighbour, her child | `civilian-woman-working`, `civilian-boy` | Invented; stage 1 |
| `mate` | the ship's mate | `sailor` | Invented; the gale |
| `master`, `buyer-a`, `buyer-b`, `countryman` | the master, a town buyer, a country buyer, a countryman | `civilian-gentleman`, `civilian-artisan`, `civilian-farmer` | Invented; `countryman` only on the surety route |
| `weiser` | Conrad Weiser, farmer of Tulpehocken | `civilian-farmer` | Real; caption only, no line; `historicalFigure` `weiser-conrad` |
| `g-passengers` (10), `g-crew` (4), `g-buyers` (5), `g-sick` (4), `g-german` (10) | people aboard and on the German ship | slice civilians, `sailor` | Unarmed crowds; `g-sick` lies and is never examined |

No Native, no enslaved person, no convict and no historical figure other than Weiser is on any stage.

## 9. Depiction

Plain wool and linen of a farming or weaving family of Ulster (a gown, apron and cap and a shawl for the woman's cut; no source opened gives Ulster dress for 1750, `uniforms-and-clothing.md` governs). The ship is a merchant vessel with a low between-decks, berths, a hatch and a ladder, a cook area and a pump; no deck height or berth size is documented. Nothing is shown of a child overboard (a caption and a bell), a physical inspection, or any person on the convict ship. The witness beat is oars, a hatch and a buyer's voice across the water. Sick people lie aboard. The hero's name is not in any caption.

## 10. History Notes card and honest limits

The card is within 200 words. Twelve limits (the data file has the text): the ship and the dates; Mittelberger (one witness, one ship); the mixed company; who is invented; the sale; terms and money; what "historical" means in the choices; the witness beat; Weiser; the calendar; scale and compression; and what was re-read and what was carried. Eight sources: Mittelberger, Ford, the Conrad Weiser Homestead timeline, Ferris, Turner, the Encyclopedia of Greater Philadelphia essay, the Encyclopedia Virginia essay on convict labor and the Haudenosaunee Confederacy's own site (for the one present-tense line).

## 11. Asset needs

Mission-unique: the outfits `ulster-emigrant` and `ulster-emigrant-f`. From set 1: a merchant ship's interior (a low between-decks with bunks or berths, a hatch and ladder, a cook area, a pump) and deck, rigging and sea, and a Lough backdrop; a ship's rolling motion at low amplitude. From set 2: the Delaware waterfront at the Market Street wharf, a river with the player's ship at anchor and three neighbouring vessels (a German ship, a convict ship and a small sloop or brig), a table and a ship's boat on the deck. People: the slice civilians, `sailor`, `civilian-boy`. Lamp light below deck, one or two lanterns; no gore.

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Two bounded-ish stages.** The ship (60 x 24 m) is a bounded set piece on `set-01-atlantic-m1`; the anchorage is the `set-02-philadelphia-m1` crop with the ship at anchor and a deck the player walks on over water (`absoluteY` or a deck collider). Neither crop has a layout yet and neither pack is in `packs.json`.
2. **Stage change with a new spawn.** `enterStage` puts the player on the stage's spawn (142, 2) on the deck; the stage-1 actors are despawned and stage-2 copies are spawned (an actor lives in one stage).
3. **The `meter` action and condition.** `fever` is a meter with no rate that grows by `add`; the objective `o-sail` fails and `fc-fever` fires at 0.59. If a meter shows on the HUD, the label is "Fever in the family".
4. **`showCard` mid-stage** (twice, with a short text under the date and place).
5. **A moving, rolling ship** (a gentle camera sway at low amplitude, off with the motion setting) and a storm weather with a darker look; a hatch battened sound at the ladder.
6. **Interactions.** `m-pump` three times (hidden until the option; `pump-route`), `m-table` once. `inZone z-rail-n` for the optional Weiser.
7. **`crowd:z-hold` and `crowd:z-deck`** for civilians on a ship, and `civilian` side for all (nobody targets the player). No cartridge HUD.
8. **Sounds** (`A1_SOUNDS`): `snd-ship-timbers`, `snd-ship-bell`, `snd-gale-rigging`, `snd-pump-handle`, `snd-hatch-battened`, `snd-chains-hull`, `snd-gulls-river`, `snd-buyers-murmur`; `snd-oars-water` is reused from the slice.
9. **Art ids** (`A1_OUTFITS`): `ulster-emigrant`, `ulster-emigrant-f` (art adds the latter to `SEX_OUTFIT_VARIANTS`).
10. **The hero's name.** The picker lives in the app (D-24); the data never writes the name, and there is no token to place it in a caption.

## 13. Triggers (in firing order)

`tr-start`, `tr-n1`, `tr-sea`, `tr-n2`, `tr-storm`, `tr-n3`, `tr-pump`, `tr-pump-done`, `tr-storm-timer`, `tr-calm`, `tr-land`, `tr-anchor` (stage, cutscene, spawns), `tr-witness`, `tr-convict`, `tr-ready`, `tr-weiser`, `tr-bargain`, and three endings `tr-end-shop`, `tr-end-contract`, `tr-end-redeemed`, each playing `c-end`.

## 14. Sources used for this script (re-opened 2026-12-10)

- Gottlieb Mittelberger, Journey to Pennsylvania (1898 translation). https://archive.org/details/gottliebmittelbe00gott (the full-text stream, characters 0 to 100,000, read through a fetch tool: "warm food is served only three times a week"; "very black, thick and full of worms"; "a gale rages for 2 or 3 nights and days" and "the people cry and pray most piteously"; "no less than 32 children in our ship, all of whom were thrown into the sea"; "weep for joy, and pray and sing"; "go on board the newly arrived ship"; "like so many head of cattle"; "serve 3, 4, 5 or 6 years" and "till they are 21 years old"; "say 20, 30, or 40 hours away"; "remain on board in front of the city for 2 or 3 weeks"). The sentence on the fare and on the sale of enslaved people did not appear in that stretch.
- Henry Jones Ford, The Scotch-Irish in America, chapter V part 4. https://libraryireland.com/ScotchIrishAmerica/V-4.php (Witherspoon: "We went on shipboard the 14th of September, and lay windbound in the Lough at Belfast fourteen days"; the leak and the pumps "day and night"; the page does not say who supplied food).
- Conrad Weiser Homestead, timeline. https://conradweiserhomestead.org/timeline/ (August 1749 conference in Philadelphia; 1750: builds a home in Reading, Path Valley in May and June, Onondaga in August and September with Daniel Claus; the page also has July 1742 and 18 August 1744).
- Haudenosaunee Confederacy, home page. https://www.haudenosauneeconfederacy.com/ (title "Home - Haudenosaunee Confederacy"; "official website of the Haudenosaunee Confederacy").
- Carried from `voyage-1750.md` and not re-read today: Ferris on terms ("four to seven years"; under four rare), Turner (1911) and the Encyclopedia of Greater Philadelphia (2012) on enslaved arrivals, Encyclopedia Virginia on convict transport, Bolton and the Ulster-Scots Agency on the length and the Seaflower.

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no errors and no warnings: every node has a marked option (the coordinator's rule).
2. `set-01-atlantic` and `set-02-philadelphia` are both in `assets-src/pipelines/specs/packs.json` and built under `public/packs/` (the Philadelphia set has an empty kit); the ship and the Delaware anchorage are in `src/level/layouts/below-deck-m2.ts`.
3. The hero's name has no token in the schema; captions say "you". If the Lead wants the name in the pass cards, a name token must be added to the schema and the UI.
4. The `fever` fail is the game's frame. Open for the architect: whether to keep it (a way to fail by chained hard choices) or turn the fever into a grade-only meter and keep the family-parted case as the only fail.
5. The hero's term is four years in M3 whatever N4 chooses (ADR 0024); the shop and the one-household terms are five years here, so the data and M3 differ by a year on those routes. The History Notes do not say what became of the term.
6. `weiser` is the only named person; the key `weiser-conrad` is not yet a `people.md` page (the person is in Part 14 as Conrad Weiser).


**Update 2026-12-11 (MD-13).** `o-trade` is now activated by the shop option (`objectiveOn` before `setFlag trade`); it was never active, so the optional could not be earned.

## 16. Walked beats added 2026-12-17 (length work)

Data: `src/missions/data/m02-below-deck.ts`. Six primary objectives, all zone-based, each tied to a gate so the story still moves in order: `o-air` (stern and back, before the first choice), `o-meal` (the cook area, before the second), `o-chores` (cask and berth) then `o-prayers` (deck) before the gale, `o-shore` (stern rail, before the stage change), and on the anchor stage `o-gear` (bundle and chest to the table, before `o-sign` and the bargain). The ship is 55 m long, so the added walking is short; the added time is mostly the walks plus the captions. A thirteenth limit says what is Mittelberger's own ship (food, water, lice, prayers, joy at land) and what is the game's.
