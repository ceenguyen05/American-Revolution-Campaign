# Front matter text for the vertical slice (R-19)

> **Status:** FIRST COMPLETE PASS (2026-12-03). Written by historian-mission-designer (B) for the UI worker. Everything a player reads is in the "Text" parts below. Everything else (this header, notes, source columns, HTML comments) is for developers and is never rendered.
> **R-20 (2026-12-03):** about-sources item 12 now has the post's own address; facts 01, 02, 05 and 06 re-sourced from opened pages (research source numbers MR 36, TL 171 to 174). Block ids and format unchanged.
> **Covers:** How to Play, About, first-launch content notice, Credits page order, 20 loading-screen facts (BRIEF section 5d).
> **Checked against:** `src/gameplay/player/keybinds.ts` (default bindings), `src/gameplay/player/input.ts`, `src/gameplay/weapons/player-musket.ts`, `musket-tuning.ts`, `src/ui/hud/ammo-model.ts`, `src/ui/hud/hud.ts`, `src/ui/mission/choice-model.ts`, ADR 0002, ADR 0005, `CREDITS.md`, `docs/research/native-nations.md`, `docs/research/music.md`.

## 0. How the UI worker reads this file

- **Block ids.** Every block starts with a level-4 heading that is only its id, for example `#### htp-movement`. The id is stable: use it as the DOM id, the test id and the localisation key. Do not rename ids; ask the historian to change text.
- **Fields.** A block is a set of lines of the form `field: value`. Fields: `title` (heading), `text` (the body; paragraphs are separated by a blank line inside the `text:` block, and lines that start with `- ` are bullets), `art` (an illustration hint for the art owner and the UI, never rendered), `status` (`ready` unless stated), `src` (never rendered).
- **Text rules.** Plain text. No markup inside `text`, except `{key:name}` tokens, which the UI replaces with the player's current binding (`name` is a `keybinds.ts` action id: `forward`, `back`, `left`, `right`, `run`, `jump`, `crouch`, `interact`, `fire`, `aim`, `reload`, `tend`, `melee`). Where a block lists a default key in words (for example "press R"), that is the default; the UI may swap in the `{key:...}` token if it wants remapping to show through. Both read the same.
- **Not rendered.** HTML comments, `src`, `art`, notes in square brackets that start with "NOTE".
- **Status values.** `ready` = render as written. `pending` = the feature does not exist yet; render the `text-pending` field instead of `text`, or hide the page, and see the block's NOTE.
- **Word counts** are in section 6.

---

## 1. How to Play

Page order for the How to Play screen (also opened from the pause menu): `htp-movement`, `htp-horses`, `htp-boat`, `htp-musket-ready`, `htp-musket-drill`, `htp-musket-misfire`, `htp-choices`, `htp-objectives`, `htp-grades`, `htp-difficulty`, `htp-controls`.

#### htp-movement
title: Moving and looking
status: ready
art: First-person view of a Boston street at dusk, a compass at the top edge, a low brick wall ahead.
text:
Move with W, A, S and D, or with the arrow keys. Hold Shift to run. Hold C to crouch, which also steadies your aim. Press Space to jump.

Move the mouse to look around. Click the game once to capture the mouse. That first click does not fire. Press Esc to free the mouse again.

You can climb low walls and ledges. Walk into one while pressing forward, or jump at it.

Press E to talk, open a door or pick something up. Press H to hide or show the on-screen display.
src: keybinds.ts DEFAULT_KEYBINDS; input.ts (first click locks the pointer and does not fire; Escape releases it); hud.ts (KeyH toggles the HUD); character.ts (mantle); musket-tuning.ts (coneCrouch 0.75)

#### htp-horses
title: Horses
status: pending
art: A saddled horse at a Charlestown gate, the player's hands on the reins in first person.
text-pending:
You ride in The Midnight Ride. The horse controls are being finished, and this page will list them when they are ready.

text-final-draft (do not render until E-10 ships and the keys are confirmed):
Walk up to a horse and press E to mount. Press E again to get down.

Press forward to ask for more speed and back to ask for less. A horse has four gaits: walk, trot, canter and gallop. The faster the gait, the wider the turn. Low fences can be jumped.

A hard fall costs time and counts against your grade. Gunfire and near misses can panic a horse, so keep your hands steady.
NOTE: E-10 (horse v1) is `todo` in `docs/TASKS.md`. The mount key, the gait keys, the jump and the whistle are not bound in `keybinds.ts` today (the `ACTIONS` list has no horse actions). The final draft above follows the E-10 spec (walk/trot/canter/gallop, mount and dismount, fence jumps, panic on near miss, fall counter feeding `losses`) and must be checked against the built controls before it is shown. The gallop turn-radius line is the spec's "turn radii per gait".
src: TASKS E-10; ADR 0005 section 6 (kinematic horse, gait model); ADR 0012 S-3 (fall counter feeds `losses`); M10 grading `casualties` metric

#### htp-boat
title: Crossing the river
status: pending
art: A small rowboat on moonlit water, a dark warship's bulk in the middle distance.
text-pending:
Part of The Midnight Ride is a boat crossing. Its controls are being finished and will be listed here.

text-final-draft (do not render until E-14 ships and the keys are confirmed):
You cross the Charles in a rowboat, past a warship. Choose a slow, steady or hard pace. A slow pace is quiet. A hard pace is fast, and sound carries a long way over water.

Steer to keep to the dark water, away from the ship's lanterns. Hold low when a light swings your way.
NOTE: E-14 (boat on a spline: three paces, up to 20 m lateral offset, a hold-low key) is `todo`. No boat keys exist yet. Treat this page as optional; hide it if E-14 slips.
src: TASKS E-14; ADR 0012 S-3 and S-59; naval-war.md section 1

#### htp-musket-ready
title: Raising and firing the musket
status: ready
art: First-person musket at half cock, then raised to the shoulder with the sights lined up.
text:
You carry the musket at half cock, which is the safe position. Hold the right mouse button to raise it to your shoulder. Raising it cocks the lock fully. Press the left mouse button to fire.

If you fire from half cock, the piece is made ready first, and that takes a moment.

After a shot the barrel is empty. The display shows how many cartridges you have left.

A musket is not a rifle. Your aim is steadiest when you stand still or crouch, and worst when you move. Smoke from a volley makes it worse again. The farther the target, the smaller your chance of a hit.
src: player-musket.ts header (right mouse raises and cocks, left fires, at half cock it makes ready first); musket-tuning.ts (coneAimedMrad, coneCrouch 0.75, coneMoving x2, coneSmoke x1.5); weapons-and-tactics.md section 1 and 6.1

#### htp-musket-drill
title: Loading
status: ready
art: Nine small panels in order, drawn as period drill-book plates, each with its name under it.
text:
Press R to load. Loading takes nine steps, in the order soldiers drilled them:

- Half cock
- Bite the cartridge
- Prime the pan
- Shut the pan
- Cast about (turn the piece to the loading position)
- Charge the barrel
- Draw the rammer
- Ram the ball home
- Return the rammer

The display names each step and counts it, as in "3 of 9".

A trained soldier fired two to four times a minute. The game loads a little faster than life so a fight stays playable, but the order is real. On Story you load faster. On Veteran you load slower.

Sprinting, jumping, climbing or raising the musket breaks off a load. Press R to take it up again. Steps you finished stay finished, but a pan that was primed and not yet shut spills its powder. Crouching does not interrupt a load.
src: musket-tuning.ts LOAD_STAGES and reloadScale (story 0.85, standard 1, veteran 1.2); ammo-model.ts STAGE_LABEL, DRILL_ORDER, drillStep; musket.ts header (interrupts; spilled pan); weapons-and-tactics.md 2.1 and 2.2 (sourced totals: 3 to 4 a minute ABT, 2 to 3 a minute NPS)
NOTE: "cast about" is the drill-book term. The gloss "turn the piece to the loading position" is deliberately loose. weapons-and-tactics.md 2.2 describes the motion as "piece turned, butt to the ground". Change the gloss if the art owner's animation shows something else.

#### htp-musket-misfire
title: Misfires
status: ready
art: Three small icons: a flash at the pan, a click with no spark, a puff of smoke after a pause.
text:
Flintlocks fail. The flint may not strike a spark. The priming may flash without firing the charge, which was called a flash in the pan. Or the shot may hang for a moment before it goes off. The display tells you which. For a hangfire, hold steady.

After a flash in the pan or a failure to spark, press R to clear it. This keeps your charge and takes a few seconds. If one charge fails three times, press R to draw it, then load again.

The vent fouls after about ten shots, and a flint wears out after about thirty. When the display says "Vent fouled" or "Flint worn", press V to tend the lock. Picking the vent is quick. Changing a flint takes longer.

Rain, fog and wind make misfires more likely. Veteran makes them more likely still, and Story makes them rarer.
src: ammo-model.ts promptsFor (R "to clear", R "to draw the charge", V "to tend"; titles "Flash in the pan", "Failed to spark", "Hangfire", "Failed three times", "Vent fouled", "Flint worn"); musket-tuning.ts (misfireBase 2, 5 and 8 percent by difficulty; foulingFreeShots 10; flintLifeShots 30; pickVentSeconds 4; changeFlintSeconds 20; misfiresBeforeDraw 3; weatherMultiplier rain 2, storm 3, fog 1.5; windMultiplier 1.2); weapons-and-tactics.md 1.4 and 2.5

#### htp-choices
title: Choices
status: ready
art: A choice card with three options, a thin timer bar along its top edge, the world behind it desaturated and nearly still.
text:
At key moments the world slows almost to a stop and choice cards appear. Each card is a decision for your character. Click a card, or press 1, 2, 3 or 4.

Every option has a tag: Bold, Measured or Ruthless. The tag shows the spirit of the choice. It does not tell you how things will turn out.

A bar runs along the card. By default you have 15 seconds. In Settings, under Gameplay, you can lengthen the timer or turn it off.

If time runs out, you hesitate. Hesitating counts as a choice. The game records it, it can change what happens, and it can cost you.

Your choices change the mission, your grade and the ending you reach. They never change which mission comes next, because the campaign follows what really happened. Some options end a mission early in a "what-if". The game keeps a record of every outcome you find.
src: choice-model.ts (keys 1 to 4, tags Bold, Measured, Ruthless from tone heroic, neutral, dark; timer, null result = hesitate); BRIEF LOCKED DECISIONS (choice timer on, 15 s default, toggleable) and 5b (choices never change the main storyline; what-if endings recorded)

#### htp-objectives
title: Objectives
status: ready
art: The HUD's one-line objective under the compass, then the pause menu's objective list.
text:
Your current objective shows at the top of the screen, under the compass.

Primary objectives are the ones you must finish to pass the mission. Optional objectives are extra tasks, such as waking more houses along the road or carrying a trunk of papers. You do not need them to pass, but each one you finish raises your grade.

Open the pause menu with Esc and choose Objectives to read the full list.

The game saves at key moments. A short notice tells you when it has. If you fail, you can return to the last one.
NOTE: The pause menu (UI-02b) is not built yet. Hide the paragraph that mentions it until it exists. The compass, objective line and checkpoint toast are built (UI-01, UI-04). Whether Esc opens the pause menu is the UI worker's call; Esc already frees the mouse in `input.ts`. Change the key name here if the pause key differs.
src: BRIEF 5a (primary and optional objectives, auto-checkpoints, retry from checkpoint) and 5d (pause menu: Objectives); m10-midnight-ride.md section 3.2 (examples of optional objectives: O-O3 alert houses, O-O5 carry Hancock's trunk)

#### htp-grades
title: Passing, failing and grades
status: ready
art: The mission result screen: a wax seal with a letter grade, a short list of what counted.
text:
A mission ends in one of three ways.

A pass finishes the story and earns a grade from S, the best, down to D.

A fail, such as being captured or killed, offers Retry from Checkpoint or Restart Mission.

A what-if is a different ending, reached when a choice takes your character off the historical path. It earns no grade, but the game records it as a branch you have discovered.

Your grade comes from your main objectives, your optional objectives, your choices and your time. Depending on the mission it also counts how unseen you stayed, how few losses you took and how well you shot. The results screen shows each part.

A History Note follows every mission. It explains what really happened and what the game invented. The mission list keeps your best grade and a count of the outcomes you have found, so you can replay for a better grade or a different ending.
src: BRIEF 5a (pass/fail, S to D, branch tracker, History Notes card, retry from checkpoint or restart); ADR 0003 item 5 (fails and what-ifs get no grade); m10-midnight-ride.md section 7 (metrics objectives, optional, choices, time, stealth, casualties, accuracy); m11-the-green.md grading

#### htp-difficulty
title: Difficulty
status: ready
art: Three wax seals marked Story, Standard and Veteran.
text:
There are three difficulty levels. Change them in Settings, under Gameplay.

Story is the most forgiving. Your aim is steadier, you load faster, misfires are rare and mistakes cost less.

Standard is the intended way to play.

Veteran is for people who want the drill to bite. You load more slowly, misfires come more often, your aim is looser and the soldiers against you are tougher.
src: ADR 0002 (Story lowers fail pressure; Veteran slower reloads, more misfires, tougher AI); musket-tuning.ts (reloadScale, misfireBase, coneScale 0.6, 1, 1.3)
NOTE: The Settings screen (UI-02b) does not exist yet and no Gameplay tab is built. "Mistakes cost less" is the ADR's "Story lowers fail pressure"; if the final Story rules are narrower, trim that clause.

#### htp-controls
title: Controls
status: ready
art: A keyboard-and-mouse diagram with the keys below highlighted, drawn as an engraved plate.
note: Table for the UI to render. Columns 1 and 2 are shown. Column 3 is a developer note and is never rendered. Default bindings come from `DEFAULT_KEYBINDS`.

| Action | Default input | Dev note (not rendered) |
|---|---|---|
| Move forward | W or Up arrow | forward |
| Move back | S or Down arrow | back |
| Move left | A or Left arrow | left |
| Move right | D or Right arrow | right |
| Run | Left Shift or Right Shift (hold) | run |
| Jump or climb a low ledge | Space | jump |
| Crouch | C (hold) | crouch; crouchToggle exists as a player setting but Settings does not expose it yet |
| Look | Mouse | needs pointer lock: click the game once |
| Interact (talk, open, pick up) | E | interact |
| Raise the musket (aim) | Right mouse button (hold) | aim |
| Fire | Left mouse button | fire |
| Load, clear a misfire, resume a load | R | reload |
| Tend the lock (pick the vent, change the flint) | V | tend |
| Butt stroke. Swing the musket butt at close range. Works with an empty musket. | F | melee |
| Fix or remove the bayonet. With one fixed, F thrusts instead of swinging the butt. | B | bayonet |
| Choose a card option | 1, 2, 3 or 4 (also numpad), or click | choice-model.ts |
| Hide or show the on-screen display | H | hud.ts, no modifier keys |
| Free the mouse | Esc | browser pointer lock release |
| Gamepad | Not supported in this version | no gamepad code exists in `src`; BRIEF lists it as a goal |

text-footer:
Controls can be changed in Settings, under Controls. Gamepad support is not in this version. Use a keyboard and mouse.
NOTE: The Settings Controls tab exists (UI-09: every action in `keybinds.ts` can be rebound, and the choice is saved), so the first sentence of `text-footer` always shows. The BRIEF wants gamepad support and a gamepad column on this page; the engine has none, so the page says so plainly. When the gamepad ships, add its column and remove the last two sentences.

---

## 2. About

Page order: `about-what`, `about-approach`, `about-invented`, `about-respect`, `about-nations`, `about-build`, `about-sources`.

#### about-what
title: What this game is
status: ready
text:
American Revolution: Campaign is a first-person game about the American Revolution, played in your browser, alone, with no voices and no account. You walk the streets, ride the roads and stand in the lines of the people who were there.

The full campaign follows about two dozen turning points, from 1737 to 1783. Each mission is a short, open map with objectives, hard choices and a grade. Your choices change how a mission goes. They do not change what happened next. History does that.

#### about-approach
title: How it handles history
status: ready
text:
The game is built from research first. Its people, places, dates, uniforms and weapons come from museum, archive and park service sources, and from what the people themselves wrote at the time. Where sources disagree, the game picks the best-supported account and says so in a History Note.

The game is accurate but game-paced. Real reloads take about fifteen seconds and the game runs a little faster. Roads are shorter than they were. A mission takes ten minutes or so, not a whole night.

#### about-invented
title: What is condensed or invented
status: ready
text:
Conversations are written for the game, because most of what people said was never recorded. Some minor characters, buildings and street scenes are invented to carry real events. A few well-known sayings are left out because they come from later legend, not from the record.

After every mission a History Note sets out what happened, what the game dramatized and which sources it used. Where the evidence is thin or the accounts conflict, the note says that too. If a note says something was invented, it was.

#### about-respect
title: Respectful depiction
status: ready
text:
The Revolution was fought by many peoples, and some of them have usually been left out. The game shows them as people with their own aims and their own arguments, not as scenery or as a danger in the woods.

Black Americans, free and enslaved, appear by name where the record gives a name, among them Crispus Attucks, Prince Estabrook, Peter Salem and Salem Poor. Enslaved people are never a role you play. Their lives are shown through witness scenes and History Notes.

British soldiers, Loyalists and Hessians are shown as people too. No role asks you to kill prisoners or civilians, or to burn a town. When history records such acts, the game tells it plainly from the side of the people who suffered, and does not make it a game.

Women appear where they appear in the record, and where a story is half legend, as with Molly Pitcher, the game says which half.

#### about-nations
title: Native nations
status: ready
text:
Across the campaign the game names the nations it shows, in their own terms where they publish them. They include the Lenape, the Haudenosaunee (Mohawk, Oneida, Onondaga, Cayuga, Seneca and Tuscarora), the Shawnee, the Odawa, the Wendat, the Mi'kmaq, the Cherokee, the Catawba, the Stockbridge-Mohican and the Wampanoag. Each nation's people have their own history and their own choices in these years. No single costume, language or ritual stands for all of them.

The game does not invent ceremonies, songs or words in any Native language. Native history here is built from published sources, including pages written by the nations themselves, and the sources used are listed in the Credits. No nation has reviewed or approved this game. If you spot an error, it is ours.

Every History Note about a nation ends in the present tense, with where its people live and govern themselves today. These histories did not end in 1783.

#### about-build
title: About this version
status: ready
text:
This version holds the first three missions: The Midnight Ride, The Green, and The Bridge and the Road Back. They take place on 18 and 19 April 1775, in and around Boston, Lexington and Concord. The other missions are listed but not yet playable.
NOTE: Matches ADR 0014 (slice open, the rest "In production"). Edit or remove this block when more missions ship.
src: ADR 0014; campaign-outline.md (M10, M11, M12 titles)

#### about-sources
title: Key sources
status: ready
note: Twelve works. The UI should render each as a title line with its URL as a link where the platform allows. The "Used for" part is shown in smaller type.
text-intro:
These are some of the works the game's history draws on. Every mission's History Note lists the sources for that mission.
items:
1. Paul Revere, letter to Jeremy Belknap (about 1798) and Revere's deposition of 1775. Massachusetts Historical Society. https://www.masshist.org/objects/cabinet/april2002/reveretranscription.htm and https://www.masshist.org/database/98. Used for: the Midnight Ride, in his own words.
2. National Park Service, Minute Man National Historical Park, "April 19, 1775". https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm. Used for: the day, hour by hour.
3. Paul Revere Memorial Association, "Paul Revere's Ride: The Real Story". https://paulreverehouse.org/wp-content/uploads/2016/08/PRMA-Paul-Reveres-Ride-r032019.pdf. Used for: the alarm network, the lanterns and the legends.
4. Derek W. Beck, "Dissecting the Timeline of Paul Revere's Ride". Journal of the American Revolution, 2014. https://allthingsliberty.com/2014/04/dissecting-the-timeline-of-paul-reveres-ride/. Used for: distances and times.
5. Frederick Mackenzie, A British Fusilier in Revolutionary Boston (Harvard University Press, 1926). https://archive.org/details/ABritishFusilierInRevolutionaryBoston_392. Used for: the British army's side, in a diary kept that week.
6. Frank Warren Coburn, The Battle of April 19, 1775 (Lexington, 1912). https://archive.org/download/battleofapril00cobu/battleofapril00cobu.pdf. Used for: militia companies by town and the American dead.
7. Jim Hollister, National Park Service, "The Embattled British Column". https://www.nps.gov/articles/000/the-embattled-british-column-survival-against-the-odds-on-the-battle-road.htm. Used for: the retreat from Concord.
8. National Park Service, "The Militia and Minute Men of 1775". https://www.nps.gov/mima/learn/historyculture/the-militia-and-minute-men-of-1775.htm. Used for: who served, and with what.
9. The Manual Exercise, as Ordered by His Majesty in the Year 1764. https://www.battlefields.org/learn/primary-sources/manual-exercise-ordered-his-majesty-1764. Used for: the musket drill.
10. Marjorie Hicks, Clothing for Ladies and Gentlemen of Higher and Lower Standing (National Park Service, 1976). https://www.npshistory.com/publications/mima/clothing.pdf. Used for: what people wore in 1775.
11. National Museum of the American Indian, Haudenosaunee Guide for Educators (2016). https://americanindian.si.edu/sites/1/files/pdf/education/HaudenosauneeGuide-2016.pdf. Used for: names and terms for the Haudenosaunee.
12. Mashpee Wampanoag Tribe, "Honoring Mashpee Wampanoag Warriors from the Revolutionary War". https://mashpeewampanoagtribe-nsn.gov/april2019mittarkblog/2019/4/1/honoring-mashpee-wampanoag-warriors-from-the-revolutionary-war. Used for: Wampanoag service in the war.
src: native-nations.md sources 1, 31 (both opened; 31 now carries the page address); midnight-ride.md sources 1, 2, 4, 9, 13, 24; lexington-concord.md sources 1, 3, 7; weapons-and-tactics.md source 2 (Manual Exercise) and 12 (NPS militia page, fetched); uniforms-and-clothing.md source 1 (read)
NOTE: Item 12's address is the post's own page (opened and re-checked in R-20; the post is dated 1 April 2019 and says "Some 50 Mashpee Wampanoag young men fought in the Revolutionary War"). It is now also recorded in `native-nations.md` source 31. Item 9 uses the ABT page that carries the full text (checked against the NLM copy in weapons-and-tactics.md source 2). Mackenzie's archive.org page is the `details` page for the scan the doc read.

---

## 3. First-launch content notice

Shown once, before the title screen's first menu, with a Continue button and an Open Settings button. Remember the choice.

#### notice-violence
title: Before you play
status: ready
text:
This game shows war realistically, with blood, wounds and the deaths of soldiers and civilians. It is meant for mature players.

Blood and Gore is on by default. You can turn it off at any time in Settings, under Gameplay.

Turning it off softens the effects. It does not change the history or what happens.
buttons: Continue | Open Settings
src: BRIEF LOCKED DECISIONS (Violence: Blood and Gore toggle, default on, content notice on first launch); native-nations.md 2.5 rule 3 (the Blood and Gore setting does not change what is depicted)
NOTE: "Does not change what happens" is true of events. The toggle changes effects only. If the engine's Blood and Gore switch ever alters which scenes are shown, change this sentence.

---

## 4. Credits page order

The Credits screen is generated from `CREDITS.md`. This is the order of the sections, the heading text, and what each section prints. Never add a mention of AI, Claude, Anthropic or OpenGame. OpenGame code does not ship, so it has no row.

| Order | Block id | Heading shown | Source in `CREDITS.md` | What it prints |
|---|---|---|---|---|
| 1 | `credits-creator` | (none; a large title line) | "Creator" | The game's name, then the line "Created by Casey Nguyen". Nothing else under it. |
| 2 | `credits-music` | Music | "Music" | The tune table (Tune, Arrangement, License), then the closing line below. |
| 3 | `credits-assets` | Art and sound | "Assets" | Table: Asset, Author, License, Source, Used in. **Hide the whole section while the table has no rows** (it is empty today). |
| 4 | `credits-native-sources` | Sources for Native history | per-mission rows (ADR 0011 D-25; not yet in `CREDITS.md`) | For each mission that touches Native history: the mission title, the nations named, and the nation-run or published sources used. Hide while there are no rows (the slice has none: it has no Native role). Never write "reviewed by", "endorsed by" or "in consultation with". |
| 5 | `credits-libraries` | Built with | "Libraries" | Table: Name, Use, License, Source. Keep the licence column in full: MIT, Apache-2.0, MPL-2.0. |
| 6 | `credits-history` | History | none | One line: "The sources for the history are listed under About, and each mission's History Note names its own." |

#### credits-creator
text:
American Revolution: Campaign

Created by Casey Nguyen

#### credits-music
text-closing:
Both tunes are traditional and in the public domain. The versions heard in the game are arranged by Casey Nguyen.
note: Put the closing line under the table. The "Source edition used for checking" column in `CREDITS.md` is for developers; the in-game table may show only Tune, Arrangement and License, or all columns in a small "Details" fold.

#### credits-history
text:
The sources for the history are listed under About, and each mission's History Note names its own.

NOTE for the architect (not rendered): `CREDITS.md` has no section for the per-mission Native sources that ADR 0011 D-25 says Credits must list. Add a "Native history sources" table (mission, nation, source, URL) when the first mission that needs one is built. The slice needs none. Also consider shipping the full MIT, Apache-2.0 and MPL-2.0 texts in a `licenses` page: the MIT and Apache licences ask that the notice travel with the code, and the Credits table alone does not carry the full text. The Libraries table says Vite is "not shipped"; that wording is fine in `CREDITS.md`, but the screen can show Use as "Build tool" if "not shipped" reads oddly.

---

## 5. Loading-screen facts

Twenty facts, shown at random, one at a time, with no repeat until the list is used. Render only the **Text** column. **Source** and **Check** are for developers. Source tags: `MR` = `docs/research/battles/midnight-ride.md`, `LC` = `docs/research/battles/lexington-concord.md`, `TL` = `docs/research/timeline.md`, `PP` = `docs/research/people.md`, `WT` = `docs/research/weapons-and-tactics.md`, `NW` = `docs/research/naval-war.md`; bracket numbers are that doc's source list. Check column: **opened** = a page or text was read in research; **search** = search summary only, so check before wider use; **doc** = stated in the research doc without a numbered source. None of the 20 uses the `music.md` avoid list (no tune, no Yankee Doodle, no fifes, no claim about what was played).

| Id | Text | Source | Check |
|---|---|---|---|
| fact-01 | Parliament passed the Boston Port Act on 31 March 1774. From 1 June it shut Boston harbor to most trade. General Thomas Gage arrived that May as the new governor of Massachusetts. | TL section 3 (Boston Port Act row, Gage row); sources [171] (MHS broadside), Yale Avalon text of the Act (in [171]), [172] (MHS Adams Papers, Gage landed 17 May) | opened (R-20); "most trade" because the Act exempts military stores and coastwise fuel and food |
| fact-02 | On 1 September 1774 General Gage sent about 250 soldiers to take the province's gunpowder from a powder house in Charlestown. A false report that they had fired on the people brought about four thousand armed men to Cambridge by morning. | TL section 3 (Powder Alarm row); source [173] (Selesky in the Encyclopedia of the American Revolution) | opened (R-20); the old "Navy fired on Boston" rumor was dropped because the opened source gives a different rumor; "about" kept because counts run from 3,000 to over 4,000 |
| fact-03 | Under Massachusetts law, nearly every man from 16 to 60 had to serve in the militia and bring his own musket, 20 bullets, a pound of powder and 12 flints. | LC Forces, American table, "Arms and organisation" row (NPS militia page [28]); WT 2.3 and source 12 | fetched (NPS page) |
| fact-04 | Boston in 1775 was a hilly peninsula joined to the mainland only by a narrow neck. The British fleet held the water around it, so leaving town meant passing a guard or a warship. | MR "Terrain and 1775 geography", Overall shape | doc; neck width deliberately not given (secondary summary) |
| fact-05 | The Old North Church's wooden spire, raised in 1740, was the tallest structure in Boston. The steeple standing today is a replica built in 1955. | MR Terrain table, Christ Church row; MR source [36] (oldnorth.com "Steeple & Bell Chamber" and "A Tale of Three Steeples") | opened (R-20); church's own pages |
| fact-06 | Paul Revere was forty, a Boston silversmith and engraver. On 13 December 1774 he rode to Portsmouth, New Hampshire, to warn that British troops were coming for the fort's powder. No troops had sailed, but local men took the powder anyway. | PP Paul Revere (ABT [1]); TL section 3 (13 to 14 Dec 1774 row), source [174] (Fischer; Exeter Historical Society; Paul Revere House biography) | opened (R-20); Fischer says no expedition had sailed, which the fact states |
| fact-07 | British soldiers gathering on the beach that night were told to move in small parties and to answer "Patrole" if anyone challenged them. | MR Timeline, 20:00 row (Mackenzie, 18 April, source [24]); LC Timeline first row | opened (Mackenzie read directly) |
| fact-08 | Two lanterns hung in the Old North steeple as a backup, to warn Charlestown if Revere could not cross the river. He already knew the troops would go by water and did not wait for them. | MR Uncertain 3 (source [4], PRMA); MR Timeline 16 Apr and 22:00 to 23:00 rows | opened (PRMA) |
| fact-09 | HMS Somerset lay in the ferry way between Boston and Charlestown. Revere wrote that she was "winding", swinging round her anchor as the tide began to rise. | NW section 2 (Revere's 1798 letter as quoted by Bell [4]; MR [1][6]) | opened (letter via MHS; Bell quotes it) |
| fact-10 | The moon was about 87 percent full and rose a little before ten o'clock. Revere wrote that it "shone bright" as he rode. | MR Weather, moon and light ([2], [21], [22]) | [2] opened; [21] search; 87 percent matches a computed check |
| fact-11 | In Charlestown, Deacon John Larkin lent Revere a horse. Revere called it "a very good horse". | MR Timeline 22:45 and 23:00 rows ([1][2]); MR Terrain table (Larkin row) | opened (Revere's letter and deposition) |
| fact-12 | Near Charlestown Neck two British officers waited under a tree. One charged at Revere, who wheeled his horse and galloped off, and the pursuer's horse stuck in a clay pond. | MR Timeline 23:00 to 23:15 row ([1]) | opened (Revere's letter) |
| fact-13 | Revere was one of dozens of riders who carried the alarm that night, and he never reached Concord. Dr. Samuel Prescott did, after he jumped a wall to get away from the patrol that stopped them. | MR Summary; Sources [4], [13], [17], [31] | opened |
| fact-14 | Revere probably never shouted "The British are coming!" The Paul Revere House says the likeliest words at a door were "The Regulars are coming out." | MR Attested words (the rows for Revere at doors and for 'The British are coming'); source [8] (Paul Revere House Radio). The 1822 first record of the phrase is left for the History Note | opened (summary); wording hedged with "probably" |
| fact-15 | Near Lincoln, a patrol under Major Edward Mitchell held Revere at pistol point for about an hour. They let him go on foot and kept his horse. | PP Maj. Edward Mitchell ([MR 1][MR 2][MR 3]); MR Summary | opened |
| fact-16 | The British landing at Lechmere Point was not finished until midnight. The soldiers stood in wet marsh waiting for rations, and did not march until about two in the morning. | MR Timeline 22:00 to 24:00, 00:00 and 02:00 rows (Mackenzie [24]; NPS [9]); LC Timeline 19 Apr 00:00 to 02:00 | opened (Mackenzie); start hour disputed (01:00 to 02:00), so "about two" |
| fact-17 | About 70 militiamen under Captain John Parker stood on Lexington Green at dawn. Eight were killed that morning, and no source can say who fired the first shot. | LC Summary, Forces (70 to 77), Uncertain 1; ABT [9]; NPS [8] | opened/fetched |
| fact-18 | Prince Estabrook, an enslaved man of Lexington, stood in Captain Parker's company on the Green and was wounded there. | PP Thaddeus Bowman, Prince Estabrook (NPS people page; Coburn [3]) | fetched |
| fact-19 | At the North Bridge in Concord, British soldiers fired first and killed Captain Isaac Davis of Acton and Abner Hosmer. Major John Buttrick then gave the order to fire back, and the regulars gave way. | LC Summary; Casualties, North Bridge row; NPS [12]; ABT [11][13] | fetched; Buttrick's exact words disputed, so none quoted |
| fact-20 | The British column marched about 16 miles back to Charlestown with militia from dozens of towns firing from walls, orchards and houses. By night about 273 British soldiers and 93 or 95 Americans were killed, wounded or missing. | LC Summary and Casualties day totals (NPS and Hollister [7][8]; Coburn [3]) | fetched; casualty counts differ by source, so both American figures given |

---

## 6. Word counts

Counted by script on the text a player reads (the `text` parts; not NOTE, src, art, notes or developer columns). Pending and draft variants are counted where they are written out, so the horse and boat figures include both versions.

| Part | Blocks | Words |
|---|---|---|
| How to Play (pages) | 11 | about 1,160 (movement 93, horses 97 with the draft, boat 74 with the draft, musket ready 109, drill 149, misfire 145, choices 154, objectives 97, grades 157, difficulty 66, controls footer 20) |
| About (seven blocks, sources intro only) | 7 | about 630, plus the 12 source entries at about 340 |
| First-launch notice | 1 | 55 |
| Credits (printed lines; the tables come from `CREDITS.md`) | 3 | about 40 |
| Loading-screen facts | 20 | 596 (16 to 41 words each, one to three sentences) |
