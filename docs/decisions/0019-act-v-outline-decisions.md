# ADR 0019: Act IV and Act V outline decisions

Status: accepted, 2026-12-03 (user decisions D-39 and D-40, asked after OUTLINE-ACT5; D-41, asked after R-24; D-42 to D-44, asked after OUTLINE-ACT4 on 2026-12-04).

## Context
OUTLINE-ACT5 revised the Act V sheets (M15 to M19) in `docs/missions/campaign-outline.md` against the R-14 battle docs. R-24 wrote the Act IV battle docs for M13 (`battles/breeds-hill.md`) and M14 (`battles/brooklyn-ferry.md`). Three Native content questions, then three more from OUTLINE-ACT4, were the user's to decide; the wording, grading and layout points were the architect's.

## Decision
1. **D-39, M18 The Winter Camp: the Oneida appear as an end card only.**
   - The NPS park page dates the Oneida arrival at Valley Forge to 15 May 1778, after the February camp the mission shows.
   - The end card gives the Oneida Indian Nation's own account first, then the NPS dates. No playable scene and no second crop.
2. **D-40, M16 Oriskany: no Seneca or Mohawk segment.**
   - No source published by either nation was found, and the outline's rule is that a Native segment needs one.
   - Seneca and Mohawk war captains (Old Smoke, Cornplanter) appear as named NPCs and in History Notes cards. Thaonawyuthe's later memoir may be cited in a History Note with the NPS caveats.
   - Confirmed by the user on 2026-12-07, after the MD-16a script proposed narration only: Old Smoke and Cornplanter are visible named NPCs with the Crown-side Native force at the ambush, with no lines and no scripted deeds. Their presence is sourced (NPS: elected leaders of the Native fighters); the History Notes say their exact position is the game's. Brant and Thaonawyuthe stay narration and History Notes only.
3. **D-41, M13 Breed's Hill: the Native volunteer segment becomes an NPC card at the rail fence.**
   - The named men (Mohegan men of Durkee's company, Joseph Paugenit, Ebenezer Ephraim, John Wampee) come from NPS and NMAI; no nation-run account of the battle was found.
   - The card names Ashbow, Occum, Paugenit and Ephraim, says "at least fifteen", and closes by naming the Mohegan Tribe, the Mashpee Wampanoag Tribe and the Hassanamisco Band of the Nipmuc today. No Stockbridge or Mashpee battle role is claimed.
4. **D-42, M13 History Note: quote the Stockbridge-Munsee Community's own timeline line.**
   - "Mohicans serve in Battle of Bunker Hill" is quoted with attribution to the Community, and the note says it names no one.
   - No Stockbridge men are named and no place or scene is given; the conflicting secondary claims are not used.
5. **D-43, M13 rail fence card: ships on the National Park Service and NMAI sources.**
   - The Mohegan Tribe's own pages could not be read; the card rests on NPS and NMAI (both citing Quintal, *Patriots of Color*, 2004).
   - Credits mark these rows as institutional sources. The game never says a nation reviewed the card.
6. **D-44, M13 retreat: the player plays Salem Poor from the breach.**
   - The player switches to Poor for the run to the west edge and the last choice, helping a wounded neighbour, his documented act.
   - His unit conflict stays in the History Note (petition: Frye's regiment, Ames's company; NPS: Drury's Andover company); the screen says "an Andover company".

## Architect rulings
- M18 foraging choice: captions say "paper". No opened source names the instrument, so neither "commissary certificate" nor "hard money" is used.
- M17 grading: steady aimed fire is graded, kills are not, the same as M16.
- M14 corridor (supersedes the "about 600 m" of ADR 0012 S-60): about 700 to 800 m, the real 1776 width at the Fulton ferry (R-24), with one full crossing and two short loads, if it fits the S8 ferry crop; otherwise the 600 m corridor stays and the History Note gives the real width.
- M13 choice node 2: relabelled to the documented course (fight on with musket butts and stones until the wall is breached, then go out by the rear), the other options Neutral and Bad. Node 1's "give rounds" is replaced by holding fire, the documented course.
- **M13 script rulings (MD-13a).**
  - The opening is a 60 s intro, a midnight card, a dawn card and a 30 s `c-dawn`, because the validator caps `intro.seconds` at 60. All three outline cards are kept.
  - Being taken in the redoubt (`fc-taken-redoubt`, a fail) and staying at the parapet ("The Parapet", the what-if at node 2) stay as two separate endings, so M13 has five outcomes.
  - History Notes `limits` may carry the Stockbridge-Munsee timeline quotation (D-42), attributed, with the note that it names no one and gives no place.
  - The rail fence card plays as a narrator-only cutscene (`c-fence`, 39 s), since `showCard` text is capped at 160 characters. The architect's Tier A check passed: it uses the D-43 wording unchanged, names specific men and nations, hedges what the records do not settle, gives no Native man a spoken line, and never says a nation reviewed it.
  - The butt stroke (the militia musket has no bayonet) is a new engine task, E-19. M13 cannot be built until it lands.
    - E-19 landed (architect ruling, 2026-12-08): keybind `melee` (default F), 1.4 s per swing (0.3 s wind-up, cooldown, no stamina), cancels a reload with progress kept, works with an empty musket. NPC militia swing when an enemy is within 2 m, or close in when out of rounds. Blows count as casualties through the normal hit path but not as shots: they never set `playerFired` and never enter `shotsHit`, so accuracy stays a measure of musketry (no `meleeHit` mission event). Militia under a `charge-bayonet` order keep the existing thrust path until a mission needs otherwise.
  - The outline sheet takes the script's other changes: "help a wounded neighbour" replaces "share powder" (S-36), the dead men's boxes give no rounds, Bunker Hill's rise is folded to about 330 m (G, flagged), and Peter Brown leaves by the rear gate.
  - "Fourteen officers" on the Poor petition stays out of captions until a source confirms it. It may appear in `limits`, flagged.
- **M14 script rulings (MD-14a).**
  - Length: keep the 700 m corridor (S-60 stands as written) and set `targetMinutes` to 12 to 14, inside ADR 0007's 8 to 15. The sheet's 10 to 13 becomes 12 to 14. The script's trims and the 600 m fallback stay as the cut plan.
  - The added node N2 "The load" stays (G, and the first trim). Staying ashore at N4 is a pass capped at C. Washington is a silhouette at the stairs with no lines. The gale uses the `rain` weather phase (40 m sight), not `storm`. Gale drag on the boat is not a v1 requirement.
  - Declaration note (Tier B): quoting "the merciless Indian Savages", attributed to the National Archives transcript, is accepted in History Notes `limits`, never in a caption. The architect's check passed except one sentence: the Oriskany line must not say the Onondaga and Cayuga fought for the Crown or that every Oneida and Tuscarora fought for the Americans; it is narrowed to what the cited NPS page says, attributed, with "most" or "many" where the source does. The three "wording G" flags in `native-nations.md` are cleared.
  - The crop id is assigned in the M14 data task from `maps-and-geography.md` 6.2, not guessed in the script.
  - Engine needs for an M14 data build (passengers and crew riding the boat with boarding, a load and swamp state, a lantern with a lit state, a weaponless role, and a test of `boat leave` then `switchRole` then `boat route`) go in one engine task, E-20, after the slice. Fallback if late: unseen crew, flags for load.
- **M15 script rulings (MD-15a).**
  - The player is a private of the 3rd Virginia (composite, G) who takes an oar in a Durham boat. The oar is a flagged device, since no source puts a private at an oar; it keeps M15 apart from M14's boatman and puts the player in the one unit the sources place in the King Street fight.
  - The Hessian segment is a mid-stage switch with a return, so the player later meets the man he played among the prisoners. If the same-stage `switchRole` fails its runtime test, the script's fallback (the segment as the last beat, as in M12) is used.
  - `durham-m15` joins the boat registry and profile table (ADR 0015 item 3) at the M15 data build. Until then `troop-boat-m14` stands in.
  - Surrender is a spawn swap in the first build: the garrison is despawned and an unarmed prisoner group spawned. A real `surrender` behaviour is built only if Act VI needs it.
  - The master table keeps 13 minutes for M15. The script runs 14 min 16 s, and its trims bring it to about 12 min 54 s, inside the 12 to 15 band.
  - E-20 also covers the `durham-m15` profile and a runtime test of a same-stage `switchRole` to a segment and back.
- **M16 script rulings (MD-16a).**
  - The architect's Tier A check of sections 6, 9, 10 and 11 passed, on condition that the CREDITS rows below are added before data lock. No Native person speaks, no kill count, no self-name on a card, no dress beyond the trade-cloth base, every Native group has a `camp`.
  - Old Smoke and Cornplanter: see D-40 above (named NPCs, no lines).
  - The Oneida roles are `sex: 'choice'`. Both Oneida segments stay; if the mission runs over, the messenger segment is the first to become a caption. Seneca and Mohawk groups may stand on both sides of the pocket, labelled in the History Notes as the game's placement. Captions are English only.
  - CREDITS: add the six new rows (NPS "Siege 1777: The British Allied Forces", NPS "The Battle at Oriska", NPS Molly Brant page, Dictionary of Canadian Biography on Old Smoke, ABT Oriskany, Journal of the American Revolution "Longhouse Lost"), each labelled institutional or scholarly, and widen C3, C5, C6, C11, C12 and C13 for the M16 uses.
  - The closing line naming the Haudenosaunee nations today stays, and each nation named gets a row for its own official site (shared with the M17 present-day line).
  - Han Yerry's "killed nine" stays out. The length (14 min 6 s) and the what-if "Back Up the Road" stay.
  - The "by 1846, 32 acres" sentence is checked against the NPS Oneida article before data lock and worded as the article has it.
- **M17 script rulings (MD-17a).**
  - The Tier B check of the Native card (`c-allies`) passed: every line traces to the NPS Campaign Timeline or Station C, the 150 figure is quoted as given, no deed is scripted, no one speaks.
  - The Brunswick segment sits at the redoubt only, as a rewind after N3. No ambient Native scouts are placed. `o-steady` and the 15 accuracy weight stay unless `shotsHit` proves unreliable. The master table keeps 13 minutes; the script's cuts bring it to about 12 min 25 s.
  - The present-day line may name the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawake once their CREDITS rows exist (same rows as M16); the Seven Nations of Canada stay in `limits` only.
  - `battles/bemis-heights.md` and `native-nations.md` take the live NPS wording "proves invaluable".
- **M18 script rulings (MD-18a).**
  - The architect's Tier A check of the Oneida end card (`c-oneida`) passed, on condition of the CREDITS rows below: narrator only over landscape, the Oneida Indian Nation's Polly Cooper account first and labelled oral tradition, each dating source named (NPS 15 May 1778, ABT April, NPS Oneida article winter 1777 to 1778), no Oneida placed in the February camp, no Native speech, word or self-name.
  - The laundress segment stays (the last trim). Steuben is an NPC with no lines; no Washington figure. The Rhode Island company stays silent. `fc-killed` and the choices weight of 40 stay. The master table keeps 12 minutes. The Ontario Oneida community stays off the card. Narration says "men"; "warriors" only inside quotations. Waldo's "an Indian" stays in `limits`, attributed.
  - The Tuscarora Nation line uses the Nation's own site row added in MD-16b (tuscaroranation.org).
  - The quotations taken from fetch summaries are re-read on the pages before data lock (MD-18b).
  - The outline's M24 closing caption and land ledger now carry the NPS wording (32 acres, no year); accepted.
- **M19 script rulings (MD-19a).**
  - The Tier B check of the Stockbridge caption (`c-company`) passed, on condition that the Stockbridge-Munsee Community timeline is re-read by eye before data lock (the "does not name Monmouth" claim) and the three rows are widened: narrator only, no Native figure placed, the Community's own timeline first, the ABT sentence quoted with its lack of detail stated, present-day line with the Community's written name and no place.
  - Mary Hays appears as a silent NPC with a pail, labelled "A woman of the artillery camp" on the HUD, with the tradition labelled in History Notes; the Molly Pitcher what-if at N3 is never scored. Washington and Lee are silent in `c-meeting`.
  - The data-only thirst clock and the fail `o-fail-heat` stay until an engine heat meter exists. Three grade metrics (35/30/35) stay. Both "first" options at N1 score +1.
  - The mission clock of about 7 min 21 s is accepted: the S-22 8-minute floor is wall time, and wall time is 11 min 8 s. The master table keeps 11 minutes.
  - No Kingsbridge pointer on the caption. No place printed for the Community.
  - The crop id `set-07-delaware-m4` is confirmed at the M19 data build.
  - `weapons-and-tactics.md` ("more men died of heat than enemy fire") and `timeline.md` (Hays "took her husband's place") are corrected to what the sources support.
  - MD-19b met the Tier B conditions: the Community timeline, read as raw page text, has no Monmouth entry; the three rows are widened. The timeline's Present Day entry gives Shawano County, WI; the ruling not to print a place stands. The ABT Nation column now follows ABT's own list (Mahican, Housatonic, Wappinger, Tunxis and Shawnee).

## Consequences
- The Act V outline already reads this way (OUTLINE-ACT5 applied the recommended options).
- OUTLINE-ACT4 applied D-41, the M13 and M14 rulings and R-24's mismatch tables to the Act IV sheets, with the recommended options of D-42 to D-44 already in place.
- The BRIEF is unchanged: these are mission content details under ADR 0011's approved list.
