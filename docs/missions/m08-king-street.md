# M8. King Street (`a3-king-street`)

> **Status.** Script and data written 2026-12-10 (historian, task MD-08). Data: `src/missions/data/m08-king-street.ts`, names in `registries-a3.ts`, tests in `tests/unit/mission-data-m08.test.ts`. Listed in `unreleased.ts`, not exported from `data/index.ts` (ADR 0014). Tier C plus E (`native-nations.md` 4.1): no Native person, group or role; Crispus Attucks is an NPC of "mixed African and Indigenous ancestry" (Park Service) and no nation is named. Sources: `docs/research/battles/boston-1765-1773.md` (`BO`), the outline sheet (`OUT`, `campaign-outline.md` M8), ADR 0022 (D-50, D-51, neutral wording), and the pages re-opened at data lock (section 14). Every spoken line is invented except where a line carries an `attested` source; the dialogue ids in section 6 are the data's ids.

## Summary

Three role chunks on one crop of Boston, in order. A woman in a neighbour's front room in February 1770, at a spinning bee, when an importer's shopkeeper comes to the door (3 minutes, a small indoor scene, D-50). A Boston sailor in the crowd on King Street on the night of 5 March (7 minutes): snowballs at the sentry, Captain Preston's party, Crispus Attucks and the sailors, a line of soldiers, one voice calling "fire", the volley. Newton Prince on the stand at Preston's trial in October 1770, saying only what the record has him say (3 minutes, D-51). Nobody is armed and nobody scores a kill. You choose conduct inside a documented frame; the grade weighs restraint, the neighbour and the record. Length 12 to 15 minutes (section 2).

## Changes from the outline sheet (OUT, M8)

| # | Outline says | This script | Why |
|---|---|---|---|
| 1 | Segment (a) closes on a card about 22 February | Same; the card says "a customs man, Ebenezer Richardson, fired birdshot into a crowd outside an importer's shop" and "Christopher Seider, eleven, died"; Lillie is not named on the card | The Park Service page read for this game gives "February 1770" only and says Richardson "fired birdshot into the crowd"; "informer" and "from his house" are search-level and are left to the limits |
| 2 | Trial "in the Town House" is flagged G | The courtroom is built at the Town House because it is on the crop, and the data and the note say no page opened says where the trials sat | Park Service, MHS and Famous Trials are all silent; a search listing names Suffolk Superior Court, Boston |
| 3 | Prince's optional lines are Bell's quotations | The three Prince lines are verbatim: Famous Trials' "I have heard no Orders given to fire, only the people in general cried fire," and Bell's "people with sticks striking on their guns at the right wing" and "snow balls, flung by some youngsters" | Famous Trials prints his words; Bell quotes the record. Bell's article does not contain "heard no orders"; the Park Service and Famous Trials do |
| 4 | Node 2 `walk away` | "Turn away and keep to the edge of the street": the player stays on the street | There is no teleport; leaving the scene is N3's `leave` |
| 5 | Node 3 has three options | Four: the fourth, `strike`, is the what-if the outline asks for ("the player throws or strikes first") | One list keeps the grade, the what-if and the choices together |
| 6 | Node 4 "duck, shield a neighbour or run; each is a fair choice" | Same; each sets a flag read by the fail test; hesitation ducks by reflex | The fail rule reads live zones (section 3) |
| 7 | Prince's testimony: decline is neutral | Decline ends on `o-pass-silent` (grade cap C) and the summary says the record shows he testified | The mission must still end; the cap says it is not the record |
| 8 | Outline cites Adams's "motley rabble of saucy boys, Negroes, and mulattos" (NPS) | Not used anywhere. The Park Service trial page read for this game has "Facts are stubborn things" and not that phrase | A quotation the page does not carry is not printed; limit 12 says so |
| 9 | "Carry a wounded man off the street" | Kept as optional `o-carry`; the lane door is the game's, and the caption says no source places a doctor at the Main Guard | `BO` correction 5 |
| 10 | Optional: hear the other witnesses | Optional `o-hear`: interact with the witnesses' bench; their words are narrator lines with a source | Other people's words appear only as attributed testimony |
| 11 | Preston and eight soldiers | Preston (`preston`, named), White (`white`, named), and a group of seven; the Park Service names Preston and eight others | Tudor counts "8 or 9" |
| 12 | Seven or eight fired | The narrator says "the soldiers"; the volley is a sound cue and three scripted casualties, with Attucks | Sources differ (limit 8) |

## 1. Header (maps onto `MissionDef`)

| Field | Value |
|---|---|
| `id`, `act`, `order` | `a3-king-street`, 3, 8 |
| `title`, `date` | King Street; 1770-02-01 to 1770-10-30, label "March 5, 1770" |
| `place` | Boston, Province of Massachusetts Bay (42.3601, -71.0589, a reference point) |
| `role` | A Boston sailor (composite), male, side `civilian`, outfit `sailor`, loadout empty |
| `segments` | `seg-woman` (a woman of a Boston household, composite, outfit `civilian-gown`, card "February 1770, afternoon"); `seg-prince` (Newton Prince, `prince-newton`, outfit `civilian-artisan`, card "October 24 to 30, 1770") |
| `targetMinutes` | [12, 15] |
| `map` | `set-04-boston`, `set-04-boston-m2` (S6b, the same crop as M7), 900 x 600 m (0.54 km2), main spawn (210, -70) facing west |
| `stages` | `st-trial`: the same pack and crop, autumn, 10:00, overcast, no stage card (the segment card carries the date) |
| `environment` | start 14.5, clear, winter (snow underfoot) |
| `intro` | `c-intro`, 36 s (three shots), three narrator captions |

**Light.** 5 March 1770: sunset about 17:55, moon about 60 percent lit and well up at nine (computed, G; the Park Service says snow covered the streets, Calef in the Famous Trials evidence says "the moon shone"). The game moves the hour to 20.2 for the street, 20.7 as Preston's party comes, 21.05 for the volley. Weather is clear: snow lies, none falls.

**Map geography (all G).** King Street runs east to west along z = 0 and the Town House stands at its head (west). The Main Guard is at (-40, 14), the Custom House door at (60, -10) (the sentry's post), about 100 m east of the Main Guard. The line of soldiers forms at (52, 0); the line of fire is the circle `z-fire` at (48, -4) r 14; the crowd ring `z-ring` is at (50, 0) r 30. The lane by the Custom House is at (62, -48), the open door at (20, -40), the watch house at (150, 60). Dock Square lies north-east; the sailors arrive from (230, -110). The bee is a house at (-262, -150) with the door at (-250, -138). The courtroom is the Town House (-110, 0 area): the bench at (-104, -24), the witnesses' bench at (-122, -8), the stand at (-100, -18), the gallery at (-112, 4). No source places any of these on the S6b crop; real distances are folded.

## 2. Beats and length (design estimate, to tune in playtest)

| Beat | Content | Seconds |
|---|---|---|
| Intro | `c-intro` | 36 |
| 1. The bee | Segment card, `d-bee-start` about 22 s, shop 14 s wait and `d-shop` about 25 s, N1, the shopkeeper out, the Seider card 6 s | 170 |
| 2. King Street | Cards, `d-street`, walk to the ring about 25 s, `d-sentry`, Attucks, N2, Preston, the line, N3, N4, the shots, the aftermath, the wounded man, the end of the night | 400 |
| 3. The court | Stage and segment card, `d-prince-card`, bench (optional) 30 s, N5, `c-end` 42 s | 190 |
| **Total** | | **about 800 s (13.3 min)** |

If it runs over, cut the optional bench and the carry, then the Seider card's hold. If it runs short, nothing is added.

## 3. Intro, objectives, fail, checkpoints

**Intro (36 s).** Three shots: the Custom House door at night, the Main Guard, the bee's house. Three narrator lines: Boston in winter 1770 and the pledges not to buy British goods; soldiers on guard in the town; the three people you will be.

**Objectives.** Primary: `o-bee` (join the circle and decide; done when N1 resolves), `o-survive` (stay alive through the shots; done after the volley window with the player not struck), `o-testify` (give your account in the words of the record; done when `testified` and not `declined`; fails if the player declines). Optional: `o-circle` (keep the circle together; fails if the player presses the shopkeeper), `o-neighbour` (shield a neighbour: N4 `shield`), `o-carry` (carry a wounded man out of the street: interact, `pair assist`, deliver to the open door), `o-hear` (hear the other witnesses: interact with the bench).

**Fail.** `fc-struck`: the volley flag is on, the two-second `aftermath` window is not yet closed, the player is inside `z-fire`, and neither `ducked` nor `shielded` is set. It reads the zone live, so there is no race. N3 `leave` starts a 45 s timer to reach the watch house; a player still in `z-fire` at the volley is struck. The fail message says the five who died are named people and the player is none of them, and says plainly that being struck ends the run.

**Checkpoints.** `cp-bee`, `cp-street`, `cp-sentry`, `cp-line`, `cp-after`, `cp-trial`.

## 4. Choice nodes (five)

| Node | Prompt | Options (tone, weight) | Documented |
|---|---|---|---|
| `n-bee` | The shopkeeper is at the door with English cloth | **pledge** join the circle and pledge homespun (heroic, +1); **press** press the shopkeeper (neutral, 0, sets `pressed`); **stay** stay out (neutral, 0) | None: no bee in Boston is documented. Warning accepted |
| `n-sentry` | Snowballs fly at the sentry; a youth holds one | **walk** turn away (heroic, +0.75); **shout** (neutral, 0, historical: insults, NPS); **snowball** (dark, -0.75, historical: Tudor); **between** stand between the youth and the sentry (heroic, +1) | Snowballs, ice and insults |
| `n-line` | The soldiers have formed a line | **stay** (neutral, 0); **push** with the sailors (dark, -1, historical: sailors with clubs, NPS); **leave** for the town watch (heroic, +1, 45 s to reach it); **strike** at a soldier (dark, -1, what-if `o-wi-strike`) | Sailors came up with clubs |
| `n-shot` | The guns are coming up; you have seconds | **duck** (neutral, +0.5, sets `ducked`); **shield** your neighbour (heroic, +1, sets `shielded`); **run** for the lane (neutral, +0.25, 11 s to leave `z-fire`) | None recorded. `run` is marked historical as the likeliest reading (coordinator rule, 2026-12-10); the History Notes say no source records the act |
| `n-testify` | The court asks what you saw and heard | **heard** (heroic, +1, historical); **more** add what you think (dark, -0.75, `added`, cap B); **decline** (neutral, -0.25, cap C) | The record |

Hesitation: N1 -0.25 (the shopkeeper takes her cloth away), N2 -0.25, N3 -0.25 (you stay), N4 -0.25 (you drop at the first shot, so the player is not struck for freezing), N5 -0.25 (the record's words are said). Choices change nothing outside M8 (never M9).

## 5. Outcomes

| Id | Kind | Condition |
|---|---|---|
| `o-pass-testified` | pass | N5 `heard` or hesitation, no strike |
| `o-pass-added` | pass, cap B | N5 `more` |
| `o-pass-silent` | pass, cap C | N5 `decline` |
| `o-fail-struck` | fail | `fc-struck` |
| `o-wi-strike` | what-if | N3 `strike` |

## 6. Captions (dialogue ids; full text in the data file)

`d-intro`; the bee: `d-bee-start`, `d-shop`, `d-n1-pledge`, `d-n1-press`, `d-n1-stay`, `d-n1-hesitate`, `d-bee-end`; the street: `d-street`, `d-sentry`, `d-attucks`, `d-n2-walk`, `d-n2-shout`, `d-n2-snowball`, `d-n2-between`, `d-n2-hesitate`, `d-preston`, `d-line`, `d-n3-stay`, `d-n3-push`, `d-n3-leave`, `d-wi-strike`, `d-n3-hesitate`, `d-n4-duck`, `d-n4-shield`, `d-n4-run`, `d-n4-hesitate`, `d-volley`, `d-after`, `d-wounded`, `d-carried`, `d-end-street`; the court: `d-prince-card`, `d-bench`, `d-n5-heard`, `d-n5-more`, `d-n5-decline`, `d-end`.

**Attested (each with its source).** Tudor: "began by some boys and young fellows throwing snowballs at the sentry". Park Service: "A light snow covered the streets and walkways"; Preston "led a small cadre of soldiers to rescue Private White"; "one shot rang out in the night"; Attucks "a sailor of mixed African and Indigenous ancestry"; "Two musket balls ripped through Attucks' chest"; Prince "a free Black man" and "standing in front of the soldiers"; the verdict and the branding. Famous Trials: Wyatt's "Damn your bloods fire be the consequences what it will" (he could not see the officer's face), Palmes "know who gave the word fire", Preston's "don't fire, stop your firing", the crowd's "damn you why don't you fire", and Prince's "I have heard no Orders given to fire, only the people in general cried fire." Bell: Prince's "people with sticks striking on their guns at the right wing" and "snow balls, flung by some youngsters", and his later life. The American Battlefield Trust: "have made spinning their only employment" (a 1767 report) and "cheerfully agreed to omit tea" (undated). **Invented, and said so in the History Notes:** every line of the host, the neighbour, the shopkeeper, the shipmate and the youth, and every line the player speaks outside Prince's three. **Neutral wording (ADR 0022):** the narrator never says who gave the order; the one "A voice called 'fire'" caption has no speaker's face; Preston, White and Attucks speak no line.

## 7. Grading

Weights: objectives 40, optional 20, choices 40. Thresholds S 90, A 75, B 58, C 40. No time, no accuracy, no kill score. Worked examples (via `gradeMission`): all primary, all four optional, choices all 1 is S; two optionals with `[0, 0.75, 0, 0.5, 1]` is A; one optional with a decline pass is capped at C; one primary with all-bad choices is D.

## 8. Cast

| Id | Name | Character | Note |
|---|---|---|---|
| `host`, `neighbour-w` | The woman of the house, a neighbour | `civilian-woman-middling`, `civilian-woman-working` | Composites; the bee |
| `shopkeeper` | A shopkeeper | `civilian-woman-middling` | Unnamed; Lillie is a card, not a scene. Starts hidden |
| `shipmate`, `youth`, `neighbour`, `wounded` | A shipmate, a youth, a neighbour in the crowd, a wounded man | `sailor`, `civilian-boy`, `civilian-artisan`, `civilian-artisan` | Composites, `essential` |
| `white` | Private Hugh White | `redcoat-line-infantry` | Named; the sentry; speaks no line |
| `preston`, `preston-dock` | Captain Thomas Preston | `redcoat-officer` | Named; speaks no line; the second appears in the dock at the trial |
| `attucks` | Crispus Attucks | `sailor` | Named; an NPC; speaks no line; never the player |
| `g-bee`, `g-crowd`, `g-sailors`, `g-guard`, `g-witnesses`, `g-court`, `g-gallery` | 3, 34, 6, 7, 5, 6, 14 | civilian mixes, `sailor`, `redcoat-line-infantry` | Crowds `unarmed`; the guard `regular` and never targets anyone |

## 9. Depiction

The soldiers have names and ranks in the History Notes (Preston; Pvts. White, Montgomery, Hartigan, McCauley, Wemms, Carroll, Kilroy, Warren); they are not villains and the crowd is not a faceless mob: sailors, tradesmen and boys. Attucks is a sailor at the head of a group with a club, as the Park Service has him, and never the player; no face is invented. Newton Prince is a free Black Bostonian, a pastry cook and an Old South member (Bell); no portrait was opened, so the art team picks a plain period face and the game gives him no private thoughts. The dead are named in the closing caption and never shown. No gore: a shot, men falling, a body in snow seen from a distance. The depiction of the Seider killing is a card.

## 10. History Notes card and honest limits

The card (what happened, dramatized) is within 200 words. Thirteen honest limits (the data file has the text): who gave the order; what Attucks did and his ancestry; where the trials sat; Prince's words; Prince's life; the spinning bee; the Seider shooting; the crowd and guard counts; weather and moon; the street geometry; what the game leaves out; words not re-read; the invented lines. Eight sources: NPS Boston Massacre; NPS Boston Massacre Trial; NPS Crispus Attucks; Famous Trials evidence; Tudor's diary in Teaching American History; Bell on Prince; ABT "The Daughters of Liberty"; MHS "The Boston Massacre trials".

## 11. Asset needs

Mission-unique pack: none beyond the shared Boston kit. From set 4, crop S6b: the Town House and the Custom House on King Street with a sentry post, the Main Guard, a lane and an open doorway, a watch house, a merchant's front room with spinning wheels (a small interior), a courtroom interior (bench, jury box, witnesses' bench, witness stand, gallery). Snow underfoot on every street; muzzle smoke in snow; bells. Characters: `civilian-gown` outfit (new; gown, apron and cap), `redcoat-line-infantry` and `redcoat-officer` in the 29th's dress, `sailor`, `civilian-artisan` for Prince.

## 12. Engine and level needs for the Lead (no engine file was edited)

1. **A role segment as the mission's first play.** The mission opens on `seg-woman` by `switchRole` in the first trigger, after the intro; the main role (the sailor) does not play until the second beat. If the engine cannot switch at time zero, give it a frame to draw the intro and switch before control. `switchRole('main')` must return to `map.spawn` of the same stage.
2. **Stage handoff then segment.** `enterStage` followed by `switchRole('seg-prince')` in one list, as M12 does. The stage has no card; the segment card shows once.
3. **Unarmed roles.** `loadout: []` and no `rounds` on all three roles; no HUD cartridge count; the fire key does nothing. The role side is `civilian`: soldiers must not target the player or the crowd (`civilian` as nobody's target, as a Native NPC without a camp is). If `civilian` targets nothing, the volley cannot be an AI act.
4. **A scripted volley.** There is no firing behaviour for soldiers shooting at civilians. The data plays `snd-shots-ragged` at `m-line` and applies `casualty` to Attucks, two members and three wounded members of `g-crowd`, and one actor. The engine should draw muzzle flash and smoke from the cue or from `line-hold` men raising their pieces when the cue plays.
5. **The live struck test.** `fc-struck` reads `inZone z-fire` at the instant the `volley` flag turns on. Duck is a flag, not an animation; the player ducks by reflex or choice. A drop-to-the-snow clip is welcome, not required.
6. **Pair assist for a civilian.** `pair assist` between the player and `wounded`, ending at `z-houses`. A civilian wounded actor needs the walk-assisted clip.
7. **Crowd zones.** `crowd:z-ring` for 34 men, `crowd:z-gallery` for 14, with the `unarmed` troop class.
8. **Sounds** (`A3_SOUNDS`): `snd-spinning-wheel`, `snd-snowball-thud`, `snd-bells-alarm`, `snd-shots-ragged`, `snd-courtroom-murmur`; reused: `snd-crowd-murmur`, `snd-crowd-roar`, `snd-door-knock`.
9. **Outfit.** `civilian-gown` is a new outfit id in `A3_OUTFITS`; the art team builds it or aliases a working gown (M18's `woman-with-army` is a camp dress and is not right for a Boston front room).
10. **Level-builder checks.** Confirm S6b is crop `m2` (as for M7). The courtroom may be an interior of the Town House blockout or a freestanding set; the zones `z-stand`, `z-bench`, `z-gallery` follow it.

## 13. Triggers (in firing order)

`tr-start` (the segment switch, checkpoint, sound, caption), `tr-shop` (14 s), `tr-n1` (in the circle after `d-shop`), `tr-bee-after`, `tr-street` (Seider card, cast swap, role switch, street card, hour, spawn), `tr-sentry`, `tr-attucks`, `tr-n2`, `tr-preston`, `tr-line`, `tr-n3`, `tr-n4`, `tr-volley`, `tr-safe`, `tr-after`, `tr-wounded`, `tr-carry`, `tr-carry-done`, `tr-end-street`, `tr-trial` (stage and segment), `tr-bench`, `tr-n5`, and three end triggers (`tr-end-heard`, `tr-end-added`, `tr-end-silent`).

## 14. Sources used for this script (opened 2026-12-10)

- National Park Service, "Boston Massacre." https://www.nps.gov/articles/000/boston-massacre.htm (read: "A light snow covered the streets and walkways", the sentry, Preston's "small cadre", "one shot rang out", five dead and six wounded, the Lillie shop and Seider passage, the funeral at 10,000).
- National Park Service, "Boston Massacre Trial." https://www.nps.gov/articles/000/boston-massacre-trial.htm (read: Prince "a free Black man", "standing in front of the soldiers", "heard no orders given to fire"; 24 October, six days, 30 October; the soldiers' trial from 27 November; the branded thumbs; "Facts are stubborn things"; the page does not say where the trials sat and has no "motley rabble").
- National Park Service, "Crispus Attucks." https://www.nps.gov/people/crispus-attucks.htm (read: "a sailor of mixed African and Indigenous ancestry", "at the head of a group of sailors brandishing clubs", the cordwood club, "snowballs, ice, and insults", "Two musket balls ripped through Attucks' chest").
- Famous Trials, evidence page. https://famous-trials.com/massacre/210-evidence (read: Wyatt, Preston's deposition, Palmes, Bliss's stick, Calef's "the moon shone", and Prince's "I have heard no Orders given to fire, only the people in general cried fire." and the crowd's "damn you why don't you fire"). Not read: its chronology page (404).
- John Tudor's diary, 5 March 1770, in Teaching American History. https://teachingamericanhistory.org/document/account-of-the-boston-massacre/ (read through a reading tool that summarised the entry and quoted only "began by some boys and young fellows throwing snowballs at the sentry", "8 or 9 soldiers" and "the captain commanded the soldiers to fire"; the bells, the ten o'clock request, the one o'clock dispersal and the arrest after three are the tool's paraphrase).
- J. L. Bell, "Newton Prince and the Struggle for Liberty," Journal of the American Revolution, 2 December 2014. https://allthingsliberty.com/2014/12/newton-prince-and-the-struggle-for-liberty/ (read: bells and "the cry of fire", "it was something better than fire", the sticks and snowballs quotes, free by March 1767, Old South, defense witness at two trials, Halifax and London, the pension).
- American Battlefield Trust, "The Daughters of Liberty." https://www.battlefields.org/learn/articles/daughters-liberty (read: the 1767 report that women "have made spinning their only employment"; "cheerfully agreed to omit tea", undated and not placed in Boston).
- Massachusetts Historical Society, "The Boston Massacre trials." https://www.masshist.org/features/massacre/trials (read: 24 and 30 October, 27 November and 5 December; no venue; no mention of Prince; says the two were branded "on the hand" where the Park Service says the right thumb).
- Not read: Founders Online and the Adams Papers (blocked), Hodgson's shorthand of the soldiers' trial, the Massachusetts Historical Society's women and nonimportation set (redirect), Famous Trials' chronology (404), and the Boston 1775 post on Prince as a massacre witness.

## 15. Data notes and open questions (data lock 2026-12-10)

1. The validator's two warnings (`choices[0]` and `choices[3]`: no historical option) are accepted and tested.
2. `d-street` has the sailor's shipmate speak; his lines are invented and he is composite.
3. "Preston is taken to jail a little after three" and the Hutchinson lines rest on a reading tool's summary of Tudor; they are not quoted.
4. Sources disagree on the branding: the Park Service says the right thumb, the Historical Society says the hand with an "M". The game follows the Park Service and the note names the other.
5. Whether the player may be struck on `ran` if the lane is out of reach: the 11 s is a design number (about 40 m).
6. Open for the architect: whether `civilian` is a legal side for a player role in the engine (it is a legal `Side` value and every role here uses it); the `civilian-gown` outfit; and whether seven soldiers plus Preston and White is the right group size at the Custom House on the Low preset.

**Update 2026-12-10 (coordinator rule).** N1 `pledge` and N4 `run` are now marked `historical` as the likeliest readings; the validator reports no warnings and two History Notes limits say that no source records either action. Captions state neither as fact.


**Update 2026-12-11 (MD-16).** `t-shop` 14 to 26 s, `t-attucks` 3 to 18 s, `t-after-wounded` 4 to 22 s and `t-trial` 8 to 14 s, so each beat's caption starts after the one before it ends.

**Update 2026-12-11 (MD-22).** The crowd and guard limit now also says that the options marked historical at the sentry and the line (shouting, throwing snowballs, pushing forward) follow what witnesses say the crowd did as a group, and that no source says any one person did them.
