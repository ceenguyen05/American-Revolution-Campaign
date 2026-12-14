# M7. The Distributor (`a3-distributor`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-07a/MD-07c). Data: `src/missions/data/m07-the-distributor.ts`, names in `registries-a3.ts`, tests in `tests/unit/mission-data-m07.test.ts` (21 tests). Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). Tier C (`native-nations.md` 4.1): no Native person, group or role. Sources: `docs/research/battles/boston-1765-1773.md` (`BO`), the outline sheet (`OUT`, `campaign-outline.md` M7), ADR 0022, and four pages re-opened at data lock (below). Every spoken line is invented except where a narrator line carries an `attested` source. Wording that the full caption text of the data file settles is not repeated here: the dialogue ids in section 6 are the data's ids.

## Summary

You are Andrew Oliver, a Boston merchant and the province's secretary, who took the stamp distributor's post. Four beats on one crop of Boston: the day the figure hangs on the elm (14 August 1765), the night the crowd comes to your house, the letter of the 15th, and the public resignation at the Liberty Tree on 17 December. The mission is a study in pressure, not combat: no weapon, no fight, no kill score. You choose how to act inside a documented frame, and the grade weighs restraint, plain speech and your household's safety. Length: 10 to 12 minutes (section 2).

## Changes from the outline sheet (OUT, M7)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Premise names three beats, then a fourth, 17 December | Same four, in that order | `BO` timeline; MHS says Oliver "publicly resigned in December" |
| 2 | Primary "write the letter of the 15th" | Same, and `o-letter` fails if the player puts it off (`letter-late`) | Bernard's 16 August report is hearsay of pressure to resign in public (Bell) |
| 3 | Optional: hear the Sheriff, send to the Council, keep the household calm | Optional: look at the elm, hear the Sheriff, keep the household calm. Sending to the Council is an option at N1 | An option and an optional objective for the same act would double count |
| 4 | N2 "no option called documented" | Changed 2026-12-10 (coordinator rule): `bar` is marked `historical` as the likeliest reading, the validator warning is gone, and the History Notes say no source records the act | No source says what Oliver did at his door; the mark is a best reading, never stated as fact in a caption |
| 5 | Stage: one map, the tree as opening and closing scene | Two stages on the same S6b crop: summer for August, winter for December | An elm in leaf in December would be wrong; stage environment carries the season |
| 6 | Night fail: "you or a family member harmed" | Fail when the windows break with the household not all in the back rooms or all in the back lane (live test, no flag) | No source records anyone hurt on 14 August, so this is a game rule and the fail message says so |
| 7 | Oliver's 15 August letter: "asked to be excused" | N3 offers Waterhouse (secure the stamps for the Crown, historical), Ingersoll (stood alone), or put it off | Bell's post quotes both letters; it gives the afternoon of 15 August for the resignation |
| 8 | "The Sheriff's request is Baldwin's; that he told Oliver is G" | Kept. The Sheriff's lines are invented; Baldwin's words are a narrator line | `BO` Contested 4 |
| 9 | Sheriff reads nothing | One narrator line says the Historical Society post adds that he began to read a proclamation as the crowd grew | New in the MHS post (read at data lock); flagged in limits as one reading of that page |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a3-distributor`, 3, 7 |
| `title`, `date` | The Distributor; 1765-08-14 to 1765-12-17, label "August 14, 1765" |
| `place` | Boston, Province of Massachusetts Bay (42.3601, -71.0589, a reference point) |
| `role` | Andrew Oliver (`oliver-andrew`), male, side `loyalist`, outfit `civilian-gentleman`, loadout empty (unarmed) |
| `targetMinutes` | [10, 12] |
| `map` | `set-04-boston`, `set-04-boston-m2` (S6b, the second crop of set 4), 900 x 600 m (0.54 km2), spawn (0, -22) facing south |
| `stages` | `st-tree`: the same pack and crop, winter, noon, overcast, spawn (-10, 105) facing west; card "December 17, 1765, noon" |
| `environment` | start 09:30, clear (Rowe: "Wind Westerly"; no weather recorded), summer |
| `intro` | `c-intro`, 42 s (three shots), four narrator captions |

**Light.** 14 August sunset about 19:03, moon about 4 percent lit (computed, `BO`): the night is dark with torches. The game moves the hour to 17.6 after N1, 19.4 at the dusk card, 20.2 for the night, 15.0 for the 15th, 12.0 for 17 December.

**Map geography (all G).** No source locates Oliver's house, the stamp-office building or the route. The crop is a blockout: the elm at (-130, 45); Oliver's house centred at (0, -42), front door south at (0, -30), yard circle at (0, -2), the gate at (0, 16), back rooms at (0, -49), the back lane at (0, -92), the study desk at (-8, -46); Oliver's dock at (300, 60); Fort Hill at (345, 170). Real distances from the elm to Fort Hill are 0.5 to 0.8 km; here about 300 m, folded. The crowd's march is a cutscene, and the crowd spawns at (150, 30) and walks about 150 m to the gate.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 42 |
| 1. The day | Morning card, clerk, optional walk to the elm (about 110 m each way, 2 min if taken), the Sheriff at the gate, N1 | 150 (270 with the walk) |
| 1b. Afternoon | Hour jump, `d-afternoon` | 30 |
| 2. The night | Card, `c-dusk` (44 s), crowd walk-in about 50 s, `d-crowd-near` 17 s, N2, gathering the household 40 to 55 s, windows, the crowd leaves (65 s) | 270 |
| 3. The letter | Card, `d-morning`, walk to the desk, N3, one caption | 70 |
| 4. The tree | Card on 26 August, stage card, walk to the tree about 130 m (75 s), `d-tree-near`, N4, `c-oath` 24 s | 150 |
| End | `c-end` 30 s | 30 |
| **Total** | | **about 750 s (12.5 min with the elm walk, 10.5 without)** |

The estimate is a design target. If it runs over, cut the Sheriff's walk-in and the afternoon jump first.

## 3. Intro, objectives, fail, checkpoints

**Intro (42 s).** Three shots: the elm and the figure, a close view of the boot and the notice, Oliver's house. Four narrator lines: the date and the Act; the American Battlefield Trust's "privately opposed the legislation, he publicly supported it"; the figure marked A. O. and the boot; the notice (NPS wording).

**Objectives.** Primary: `o-day` (decide what to do while the figure hangs; done when N1 resolves), `o-night` (get through the night with your household unharmed; done when the crowd has gone), `o-letter` (write the letter of 15 August; fails if put off), `o-tree` (be at the Liberty Tree at noon on 17 December). Optional: `o-elm` (look at the figure yourself), `o-sheriff` (hear the Sheriff), `o-calm` (keep the household together and calm: fails if the player provokes the crowd; completes if the household is sheltered when the crowd goes).

**Fail.** `fc-harm`: the windows are broken (`windows` flag) and the household is not all in the back rooms (`z-safe`) or all in the back lane (`z-lane`). It reads the zone test live (no `sheltered` flag), so there is no race between a flag trigger and the fail check; at the moment the windows go the household is set to `idle` so it stays where it stands.

**Checkpoints.** `cp-start`, `cp-sheriff`, `cp-night`, `cp-sheltered`, `cp-tree`.

## 4. Choice nodes (four)

| Node | Prompt | Options (tone, weight) | Documented |
|---|---|---|---|
| `n-day` | The Sheriff failed, the crowd grows, the Governor has left town | **excused** write to the Treasury to ask to be excused (heroic, +1, historical); **council** send to the Council (neutral, +0.25); **wait** stay in (neutral, 0); **door** stand at the door and refuse to be moved (dark, -1, what-if `o-wi-door`) | Excused: Oliver's own words of the 15th, moved earlier. Council: Hutchinson says it warned him; none helped |
| `n-night` | The crowd is in the yard | **speak** (neutral, +0.25); **bar** and keep the family in the back rooms (neutral, +0.75); **back** by the lane (neutral, +0.75); **window**: call that the office is the King's (dark, -1, sets `provoked`) | None. No source says what Oliver did |
| `n-letter` | 15 August, afternoon | **waterhouse** only secure the stamps for the Crown (heroic, +1, historical); **ingersoll** stood alone (neutral, +0.5); **later** put it off a day (dark, -0.75, `letter-late`) | Both letters are Oliver's (Bell) |
| `n-tree` | Townsmen under the elm | **oath** step forward (heroic, +1, historical); **paper** send a written paper (neutral, +0.25, cap B); **refuse** (dark, -1, what-if `o-wi-refuse`) | The call for a public resignation under oath (S) |

Hesitation (timer out): N1 -0.25 (day passes), N2 -0.25 (the household goes to the back rooms without the player), N3 -0.25 (the letter goes out before evening), N4 -0.25 (the player goes forward). **N2 effects:** `speak` and `bar` send the household to the back rooms (`goto:m-safe`), windows after 40 s; `back` has the household follow the player to the lane, windows after 55 s; `window` has the household follow the player, windows after 10 s. The household never takes a hit: the fail is a position test. Choices change nothing outside M7 (they never change M8).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-oath` | pass | N4 `oath` (or hesitation), letter on time |
| `o-pass-paper` | pass, cap B | N4 `paper`, letter on time |
| `o-pass-late` | pass, cap C | letter put off, any N4 pass |
| `o-fail-harmed` | fail | `fc-harm` |
| `o-wi-door` | what-if | N1 `door` |
| `o-wi-refuse` | what-if | N4 `refuse` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`, `d-day-start`, `d-elm`, `d-sheriff`, `d-n1-excused`, `d-n1-council`, `d-n1-wait`, `d-wi-door`, `d-afternoon`, `d-dusk`, `d-crowd-near`, `d-n2-speak`, `d-n2-bar`, `d-n2-back`, `d-n2-window`, `d-n2-hesitate`, `d-windows`, `d-leave`, `d-morning`, `d-n3-waterhouse`, `d-n3-ingersoll`, `d-n3-later`, `d-n3-hesitate`, `d-tree-start`, `d-tree-near`, `d-n4-oath`, `d-n4-paper`, `d-n4-refuse`, `d-n4-hesitate`, `d-end`. 57 lines; all have tones; one shouted line (the window).

**Attested (narrator only, each with its source).** Rowe, 14 August: "in Triumph"; Baldwin, 15 August: "alday", "the Devil Crawling out", "askd liberty to take it dow but to no purpose", "after sun sett the North gave up & the South keept not back"; the effigy's verse ends "And now I have hangd myself" (MHS); the notice "He that takes this down is an enemy to his country" and the crowd's acts at the house (NPS); Oliver to Ingersoll "a single man against a whole People" and "not being able to afford me any help"; to Waterhouse "secure them for the Crown"; to the Treasury "to be excused from executing the Office of Distributor of the Stamps"; Hutchinson "Despairing of protection, and finding his family in terror and great distress" (all Bell); "privately opposed the legislation, he publicly supported it" (ABT). **Invented, and said so in the History Notes:** every line spoken by Oliver (the player), the clerk, the Sheriff and the household, and the oath line. **Neutral wording (ADR 0022):** the narrator never says who gave an order; McIntosh speaks no line; the Loyal Nine are not named.

## 7. Grading

Weights: objectives 40, optional 20, choices 40. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no casualties metric (the household never dies; a fail is a position test). Worked examples (via `gradeMission`): all four primary and three optional with weights [1, 0.75, 1, 1] gives 98.8, S; two optional with [0.25, 0.75, 0.5, 0.25] gives A; one optional with a `later` pass is capped at C; two primaries missed with all-bad choices is D. Caps: `o-pass-paper` B, `o-pass-late` C.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `clerk` | Your clerk | `civilian-artisan` | Composite; speaks at the start |
| `household-w`, `-b`, `-s` | A woman, a boy and a servant of your household | `civilian-woman-middling`, `civilian-boy`, `civilian-woman-working` | Composites; `countsAsLoss`; no source names the household |
| `sheriff` | The Sheriff | `civilian-gentleman` | Unnamed: no source opened names him; starts hidden |
| `mcintosh` | Ebenezer McIntosh | `civilian-artisan` | The one named man of the crowd (`mcintosh-ebenezer`); silent; starts hidden |
| `g-elm-crowd` | Townspeople at the elm | mixed civilians | 12 shown |
| `g-crowd` | The crowd at the house | `civilian-artisan` and `sailor` | 26 shown (NPS: 40 to 50 at the start; Rowe "many thousands" through the day); unarmed |
| `g-tree` | Townsmen at the Liberty Tree | mixed | 16 shown; stage `st-tree` |

## 9. Depiction

Oliver is a cautious merchant under pressure, not a villain (`people.md`; ABT: he privately opposed the Act). No portrait was checked, so the art team picks a plain period face. The crowd is artisans, laborers and mariners (NPS), not a mob of faceless men: sailors and tradesmen in working dress. No violence against a person is shown. The sack of Hutchinson's house on 26 August is a card.

## 10. History Notes card and honest limits

The card (what happened, dramatized) is 183 words (the card limit is 200). Twelve honest limits (the data file has the text): where Oliver was; crowd size; the public resignation resting on a catalog record and an editorial note that could not be read, with the weather the game's choice; the elm's site; what the game leaves out; the Council; the Sheriff; the crowd's leaders; Oliver's letters read through Bell; weather and moon; distances; Hutchinson's house. Seven sources: NPS "Anger and Opposition to the Stamp Act"; MHS Liberty Tree post; Bell, Boston 1775; ABT "Andrew Oliver"; New England Historical Society "Loyal Nine"; Santa Clara University catalog record; Adams Papers note (Founders Online). **Sources that did not open:** the Santa Clara record (403) and the Founders Online note (empty), so 17 December stays marked S in the limits.

## 11. Asset needs

Mission-unique pack: none beyond the shared Boston kit. Needs from set 4, crop S6b: a Georgian merchant's house with a yard, a fence line and a coach house, an interior of two rooms (front, back) with a desk, a back lane, a large elm (summer and bare winter variants), a boot-and-figure prop for the elm, Oliver's dock with a building site, Fort Hill with a fire. Torches as emissive props (Low preset).

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **Same-crop second stage.** `st-tree` reuses `set-04-boston-m2` at the same size, winter season, so the level layout must load a winter variant of the same crop (bare elm, snow optional). If the layout cannot carry two variants, the fallback is one stage with the elm bare only in a December `setEnvironment` (the schema has no mid-stage season change).
2. **Unarmed role.** `loadout: []` and no `rounds`; the HUD needs no cartridge count and the fire key does nothing. The player cannot fight, and no trigger fires a weapon.
3. **A walkable house interior.** Two rooms (front, back) with a door, a desk the player can use (`interact:m-desk`) and a way out the back to the lane; or the level team builds the house as a yard with two shed-like rooms. The zones `z-front`, `z-safe`, `z-door` and `z-lane` need to line up with whatever is built.
4. **Household behaviors.** `goto:m-safe` and `follow:player` for civilians, ending with `idle`, as in M13's wounded neighbour and M24's crowds.
5. **`crowd:` zones for large civilian groups** (26 men) with the `unarmed` troop class, no firing, nobody a target.
6. **Sounds** (`A3_SOUNDS`): `snd-crowd-murmur`, `snd-crowd-roar`, `snd-timber-fall`, `snd-glass-break`, `snd-fire-crackle`.
7. **Level-builder checks.** Confirm that S6b is crop `m2` (S-50; M10 uses `m1` and M13 uses `m6`).

## 13. Triggers (in firing order)

`tr-start` (card, checkpoint, murmur, clerk), `tr-elm-seen`, `tr-sheriff-spawn` (40 s), `tr-sheriff-talk`, `tr-n1` (after the Sheriff's dialogue or 150 s), `tr-afternoon`, `tr-dusk` (card, cutscene, crowd spawn), `tr-crowd-near`, `tr-n2`, `tr-fence`, `tr-coach`, `tr-windows`, `tr-leave`, `tr-gone`, `tr-morning` (card, desk), `tr-desk`, `tr-tree` (26 August card, stage, crowd), `tr-tree-near`, `tr-n4`, and three end triggers (`tr-end-late`, `tr-end-paper`, `tr-end-oath`).

## 14. Sources used for this script

- National Park Service, "Anger and Opposition to the Stamp Act." https://www.nps.gov/articles/000/anger-and-opposition-to-the-stamp-act.htm (opened 2026-12-10: the notice, the 40 to 50, Fort Hill, the house, the 26 August sack, "twelve of the thirteen").
- Massachusetts Historical Society, "The 259th Anniversary of Boston's Liberty Tree." https://www.masshist.org/beehiveblog/2024/08/the-259th-anniversary-of-bostons-liberty-tree (opened: Rowe, Baldwin, the verse, the Sheriff and the proclamation, "publicly resigned in December 1765").
- J. L. Bell, Boston 1775, "Andrew Oliver's August resignation." https://boston1775.blogspot.com/2015/08/andrew-olivers-august-resignation.html (opened through the mobile page: the afternoon of 15 August, Ingersoll, Waterhouse, Hutchinson, Bernard).
- American Battlefield Trust, "Andrew Oliver." https://www.battlefields.org/learn/biographies/andrew-oliver (not re-opened; wording as recorded in `BO`).
- New England Historical Society, "The Loyal Nine Christen the Boston Liberty Tree" (`BO` 7).
- Santa Clara University Library catalog record, https://libcat.scu.edu/Record/b1937656 (403); Founders Online, Adams Papers note, https://founders.archives.gov/documents/Adams/01-01-02-0009-0005-0002 (empty): neither read.

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator reports no warnings: N2 `bar` is marked historical as the likeliest reading (coordinator rule, 2026-12-10), and the History Notes say no source records the act.
2. `A3_REGISTRIES` is a new file (`registries-a3.ts`); M8 and M9 add their names to it.
3. The `d-elm` caption quotes Baldwin's "alday" and the MHS page's spelling of the verse. The first MHS quote of Rowe ("hung up all Day") is not used; only "in Triumph" is.
4. Oliver's wife is not a character: ABT names a second wife, but it is not clear she was living in 1765, so the household is composite.
5. The 17 December line "I will not act as stamp distributor for this province, now or later" is the game's.
6. Open for the architect: the ABT quotation is carried from `BO` (V) and not re-opened today; the Commonwealth Museum page returned no text, so it is not cited.


**Note 2026-12-11 (MD-18).** A view of the Fort Hill fire from Oliver's yard was read for and not added. The Park Service page "Anger and Opposition to the Stamp Act" says the crowd burned the effigies on Fort Hill and then went to Oliver's house, and does not say where the house stood or that anything could be seen from it; the Massachusetts Historical Society post gives Cyrus Baldwin's letter ("made a great bonfire," kept up "till about 11 o'Clock") and also says nothing about visibility or the house's place. The beat would put an invented sight line in Oliver's mouth or eyes, so the existing narrator line (the dock building pulled down, the figure burned on Fort Hill) stands.
