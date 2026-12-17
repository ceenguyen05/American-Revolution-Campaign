import type {
  Action,
  ActorDef,
  CameraShot,
  CaptionLine,
  Condition,
  Delivery,
  FlagValue,
  GroupDef,
  MarkerDef,
  MissionDef,
  PathDef,
  RoleDef,
  SourceRef,
  Tone,
  Transform,
  Vec3,
  Weather,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M6, Edge Hill (5 to 6 August 1763, the hill about a mile east of the Bushy Run station,
 * Pennsylvania; the fight is now called Bushy Run). Source of truth for the beats, numbers and
 * wording is docs/missions/m06-edge-hill.md; the dialogue ids below (d-intro, d-start ...) are the
 * script's ids. Rulings: ADR 0021 D-47 (the playable fighter segment is cut; the Native side is an
 * ambush card, ambient figures at a distance and a present-tense closing card; no Native speech and
 * no scalping, no prisoner killed on screen), ADR 0022 D-48 (the smallpox blankets are told in the
 * History Notes only, in neutral, attributed wording; no scene shows them), ADR 0024, and
 * docs/research/native-nations.md 2.1 to 2.5 with the Tier A extra check, no outreach and no claim
 * of review.
 *
 * One map, one role, no weapon. The map is the hill on location set 3 (950 x 950 m, 0.90 km2): the
 * road runs east to west along z = 0 on the ridge, the convoy halts on the hill and Bouquet forms a
 * ring about 100 m across at (150, 0), the ground the sally came from is a hidden hollow to the
 * north-east, and the next hill to the west (the graves) is off the play area. There is no water on
 * the hill and no stream on the map: no source records anyone fetching water on either day. The
 * role is an invented packhorse driver, a civilian (male, G: no source says how drivers were hired),
 * with a string of horses and a canteen. The sally is a cutscene and the player is not in it.
 * Coordinates are map-local metres, origin at the crop centre, +x east, +z south (-z north),
 * heading 0 = north, clockwise. Every position is a blockout value (G): the monument marks only the
 * traditional site, and no source gives the ring's size or any company's place.
 *
 * Words. Only the lines marked `attested` are quoted: Bouquet's two letters (5 and 6 August), as
 * printed by Explore PA History and in Parkman's Appendix D, Parkman's text, Fenn (2000), Trent's
 * journal, the Army's page, the Trust's printing of the Proclamation and the Delaware Nation's own
 * history page. Every spoken line of the head driver and the wounded man is invented. Bouquet and
 * Campbell speak no line; their words are quoted by the narrator. No Native person speaks.
 *
 * `historical` marks the likeliest reading where no source records what a driver did (the
 * coordinator's rule, 2026-12-10), never a recorded act; each node's note is in the History Notes.
 *
 * Walked beats added 2026-12-17 (to bring the mission toward its 12 to 15 minute target): the walk
 * back along the string before the ambush, a flour-bag fetch if the player chose to stack bags, a
 * round of the ring at night, and the aftermath (the litters, the flour that could not be carried,
 * the road on toward the Bushy Run camp). Each rests on Bouquet's letter of 6 August where it rests on
 * anything; every driver, soldier and spoken line in them is invented and said so in the notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014). Listed in ./unreleased.ts and covered by
 * tests/unit/mission-data-m06.test.ts.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const path = (id: string, points: Vec3[]): PathDef => ({ id, points });
const circle = (id: string, x: number, z: number, radius: number, label?: string): ZoneDef =>
  label
    ? { id, label, shape: 'circle', center: v(x, z), radius }
    : { id, shape: 'circle', center: v(x, z), radius };
const marker = (id: string, label: string, where: string | Vec3, compass = true): MarkerDef =>
  compass ? { id, label, at: where } : { id, label, at: where, compass: false };

const flag = (name: string, equals?: FlagValue): Condition =>
  equals === undefined ? { kind: 'flag', flag: name } : { kind: 'flag', flag: name, equals };
const all = (...of: Condition[]): Condition => ({ kind: 'all', of });
const any = (...of: Condition[]): Condition => ({ kind: 'any', of });
const not = (of: Condition): Condition => ({ kind: 'not', of });
const inZone = (zone: string, who?: string): Condition =>
  who === undefined ? { kind: 'inZone', zone } : { kind: 'inZone', zone, who };
const done = (dialogue: string): Condition => ({ kind: 'dialogueDone', dialogue });
const timer = (name: string): Condition => ({ kind: 'timerElapsed', timer: name });
const interact = (target: string): Condition => ({ kind: 'interact', target });
const objective = (id: string, state: 'active' | 'complete'): Condition => ({
  kind: 'objective',
  objective: id,
  state,
});
const playerDead: Condition = { kind: 'playerDead' };

const setFlag = (name: string, value: FlagValue = true): Action => ({
  do: 'setFlag',
  flag: name,
  value,
});
const say = (dialogue: string): Action => ({ do: 'playDialogue', dialogue });
const behave = (target: string, behavior: string): Action => ({
  do: 'setBehavior',
  target,
  behavior,
});
const objectiveOn = (id: string): Action => ({
  do: 'setObjective',
  objective: id,
  state: 'active',
});
const env = (h: number, transitionSeconds: number, weather?: Weather): Action =>
  weather === undefined
    ? { do: 'setEnvironment', hour: h, transitionSeconds }
    : { do: 'setEnvironment', hour: h, weather, transitionSeconds };
const startTimer = (name: string, seconds: number): Action => ({
  do: 'startTimer',
  timer: name,
  seconds,
});
const show = (id: string): Action => ({ do: 'showMarker', marker: id });
const hide = (id: string): Action => ({ do: 'hideMarker', marker: id });
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const thirst = (add: number): Action => ({ do: 'meter', meter: 'thirst', add });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const card = (label: string, text: string, seconds = 6): Action => ({
  do: 'showCard',
  card: {
    date: { start: '1763-08-05', label },
    place: { name: 'Edge Hill, near Bushy Run', region: 'Colony of Pennsylvania' },
  },
  text,
  seconds,
});

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10;
// the History Notes limits say what was re-read and what was carried from the earlier research)
// ---------------------------------------------------------------------------

const BOUQUET5: SourceRef = {
  title: 'Henry Bouquet to Jeffery Amherst, camp at Edge Hill, 5 August 1763, Explore PA History',
  url: 'https://explorepahistory.com/odocument.php%3FdocId=1-4-56.html',
};
const BOUQUET6: SourceRef = {
  title: 'Henry Bouquet to Jeffery Amherst, camp at Bushy Run, 6 August 1763, Explore PA History',
  url: 'https://explorepahistory.com/odocument.php%3FdocId=1-4-57.html',
};
const PARKMAN: SourceRef = {
  title:
    'Francis Parkman, The Conspiracy of Pontiac, chapter XX and Appendix D, Project Gutenberg 39253',
  url: 'https://gutenberg.org/39253/39253.txt',
};
const FENN: SourceRef = {
  title:
    'Elizabeth A. Fenn, "Biological Warfare in Eighteenth-Century North America: Beyond Jeffery Amherst," Journal of American History 86 (2000)',
  url: 'https://www.gwern.net/doc/history/2000-fenn.pdf',
};
const TRENT: SourceRef = {
  title: 'Journal of William Trent, 1763, University of Massachusetts Amherst legal-studies page',
  url: 'https://www.umass.edu/legal/derrico/amherst/trent.html',
};
const ARMY: SourceRef = {
  title: 'U.S. Army, Training Ground: The Battle of Bushy Run, August 5 to 6, 1763',
  url: 'https://www.army.mil/article/4153/training_ground_the_battle_of_bushy_run_august_5_6_1763',
};
const ABT_PONTIAC: SourceRef = {
  title: "American Battlefield Trust, Pontiac's Rebellion",
  url: 'https://www.battlefields.org/learn/articles/pontiacs-rebellion',
};
const ABT_PROC: SourceRef = {
  title: 'American Battlefield Trust, Royal Proclamation of 1763 (primary source)',
  url: 'https://www.battlefields.org/learn/primary-sources/royal-proclamation-1763',
};
const NPS_STANWIX: SourceRef = {
  title: 'National Park Service, 1768 Boundary Line Treaty of Fort Stanwix',
  url: 'https://www.nps.gov/articles/000/1768-boundary-line-treaty-of-fort-stanwix.htm',
};
const DELAWARE_HISTORY: SourceRef = {
  title: 'Delaware Nation, History',
  url: 'https://www.delawarenation-nsn.gov/history/',
};
const DELAWARE_TRIBE: SourceRef = {
  title: 'Delaware Tribe of Indians, About Us',
  url: 'https://delawaretribe.org/about-us/',
};
const SHAWNEE_TRIBE: SourceRef = {
  title: 'Shawnee Tribe, official website',
  url: 'https://shawnee-nsn.gov/',
};
const ABSENTEE: SourceRef = {
  title: 'Absentee-Shawnee Tribe of Indians of Oklahoma, About Us',
  url: 'https://www.astribe.com/about-us',
};
const SENECA_CAYUGA: SourceRef = {
  title: 'Seneca-Cayuga Nation, History',
  url: 'https://dev.sctribe.com/heritage/history.php',
};
const WYANDOTTE: SourceRef = {
  title: 'Wyandotte Nation, official website',
  url: 'https://wyandotte-nation.org/',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener (ADR 0023).
// Durations are the engine's own formula (captionDurationMs).
// ---------------------------------------------------------------------------

function l(
  speaker: string,
  text: string,
  tone: Tone,
  extra: { delivery?: Delivery; attested?: SourceRef; to?: string } = {},
): CaptionLine {
  const line: CaptionLine = { speaker, text, tone };
  if (extra.delivery) line.delivery = extra.delivery;
  if (extra.to) line.to = extra.to;
  if (extra.attested) line.attested = extra.attested;
  return line;
}

const dialogue: Record<string, CaptionLine[]> = {
  // --- Intro (cutscene c-intro) ---
  'd-intro': [
    l(
      'narrator',
      'August 1763. Colonel Henry Bouquet is marching from Fort Ligonier to relieve Fort Pitt with about 500 soldiers and about 340 horses loaded with flour. The wagons and the oxen stayed at Ligonier.',
      'neutral',
    ),
    l(
      'narrator',
      'You are a packhorse driver, a civilian and not a soldier, with a string of horses. You and your string, and every line you hear except those marked as recorded, are made up. No source says how the drivers were hired.',
      'neutral',
    ),
    l(
      'narrator',
      'This is the war called Pontiac\'s. One summary of its causes is the preaching of a Delaware holy man, Neolin, who in a vision "conversed with the Master of Life," who, the Battlefield Trust writes, "emphasized to him the need to reject colonial society."',
      'neutral',
      { attested: ABT_PONTIAC },
    ),
  ],

  // --- The march ---
  'd-start': [
    l(
      'narrator',
      'The road through the forest is the one General Forbes cut in 1758. By one in the afternoon the column has come 17 miles.',
      'neutral',
      { attested: BOUQUET5 },
    ),
    l(
      'head-driver',
      'Walk back down the string and see that every pack is lashed, then tell the last driver to close up. The front is half a mile ahead, and the guides say the run is not far.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-string-mid': [
    l(
      'narrator',
      'Every horse in the string carries flour for the garrison at Fort Pitt. A horse that goes lame on this road is a load left behind.',
      'neutral',
    ),
  ],
  'd-tail': [
    l(
      'tail-driver',
      'All sound back here, and lashed. Seventeen miles since morning and the horses are blown. Is the head driver going to halt us soon?',
      'neutral',
      { to: 'player' },
    ),
    l(
      'player',
      'He says to close up and keep the ropes short. The front is not far.',
      'determined',
      { to: 'tail-driver' },
    ),
    l('tail-driver', 'Then we close up. Go and tell him I said so.', 'neutral', {
      to: 'player',
    }),
  ],

  // --- The ambush card (cutscene c-ambush) ---
  'd-ambush': [
    l(
      'narrator',
      '5 August, about one o\'clock. Bouquet wrote that it was "at one o\'clock this afternoon, after a march of 17 miles" that his advanced guard was suddenly attacked.',
      'neutral',
      { attested: BOUQUET5 },
    ),
    l(
      'narrator',
      "Native fighters met the column here. The Army's page names Delaware, Shawnee, Western Seneca, Mingo and some Ottawa. Bouquet names no nation, and the accounts we have were written by the British side.",
      'neutral',
      { attested: ARMY },
    ),
    l(
      'narrator',
      'A letter from Fort Pitt, printed in the Pennsylvania Gazette, says the men who had fired on the fort in July went off, and its writer took them to be the ones who met the column. Bouquet does not say so. The game gives no count and no speaker.',
      'neutral',
      { attested: PARKMAN },
    ),
  ],

  // --- Day 1: the fall back ---
  'd-fall': [
    l(
      'narrator',
      'The advance guard is driven in, and the fire opens on both flanks and then on the convoy. Bouquet draws the troops back to the horses and forms a ring on the hill.',
      'neutral',
      { attested: PARKMAN },
    ),
    l('head-driver', 'Bring the string in to the hill! The hurt go in the middle!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n1-bags': [
    l(
      'narrator',
      'You stack flour bags over the wounded in the middle of the ring. The name "flour bag fort" is a monument\'s, much later, and nobody builds a fort of bags.',
      'neutral',
    ),
  ],
  'd-n1-stand': [
    l('narrator', 'You stand with your horses at the edge of the ring and hold them.', 'neutral'),
  ],
  'd-n1-alone': [
    l(
      'narrator',
      'You take your string on toward the stream. Nobody follows you, and no source records a driver doing so. The game ends your day outside the ring.',
      'sad',
    ),
  ],
  'd-n1-hesitate': [
    l(
      'narrator',
      'You stand holding the lead rope while the fire comes across the road.',
      'afraid',
    ),
  ],
  'd-fight1': [
    l(
      'narrator',
      'The firing runs until dark. Bouquet\'s note counts more than sixty killed or wounded in the first day, "including Rangers and Drivers."',
      'neutral',
      { attested: BOUQUET5 },
    ),
    l(
      'narrator',
      'There is no water on the hill. The stream is about a mile ahead, and no source records anyone fetching water on either day.',
      'neutral',
      { attested: BOUQUET5 },
    ),
  ],

  // --- Water, the night ---
  'd-water': [
    l(
      'narrator',
      'Night comes, and the hill is dark. Parkman writes that Bouquet "stationed numerous sentinels and outposts" against an attack.',
      'neutral',
      { attested: PARKMAN },
    ),
    l('wounded-1', 'Water. Have you any water in that canteen?', 'pain', { to: 'player' }),
  ],
  'd-n2-give': [
    l('player', 'Here. Drink what you can, and leave a mouthful.', 'warm', { to: 'wounded-1' }),
    l(
      'narrator',
      'You give your canteen to the wounded man. It is nearly empty when it comes back.',
      'neutral',
    ),
  ],
  'd-n2-keep': [
    l(
      'narrator',
      'You keep your canteen for yourself and your horses. You tell yourself there is none to spare.',
      'neutral',
    ),
  ],
  'd-n2-drink': [
    l(
      'narrator',
      'You drink alone, in the dark, while the others wait. The thirst goes for an hour.',
      'neutral',
    ),
  ],
  'd-n2-hesitate': [
    l('narrator', 'You hold the canteen in your hand and the wounded man looks away.', 'sad'),
  ],
  'd-night': [
    l(
      'narrator',
      'The night is dark and no fires are lit. The soldiers lie down on their arms. Bouquet\'s letter to Amherst says: "Whatever our fate may be, I thought it necessary to give your Excellency this early information."',
      'neutral',
      { attested: PARKMAN },
    ),
    l(
      'head-driver',
      "Somebody has to stand a post with the soldiers, and it is not a driver's duty. Nobody will think the worse of you either way.",
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n3-post': [
    l('player', 'I will take a post. I can see in the dark as well as any soldier.', 'determined', {
      to: 'head-driver',
    }),
    l(
      'narrator',
      'You stand a post at the edge of the ring beside a soldier of the 42nd. Nothing moves in the trees.',
      'neutral',
    ),
  ],
  'd-n3-rest': [
    l(
      'narrator',
      'You lie down by your horses and sleep in snatches. Horses and men shift in the dark.',
      'neutral',
    ),
  ],
  'd-n3-slip': [
    l(
      'narrator',
      'You lead a pack animal toward the edge of the ring, and a sentry turns you back before you are clear of it. No source records a driver trying; Bouquet writes only that horses bolted, and the game does not mock you.',
      'neutral',
    ),
  ],
  'd-n3-hesitate': [
    l('narrator', 'You lie awake while the night goes by, doing neither.', 'neutral'),
  ],

  // --- Added beats: the bags, the round of the ring ---
  'd-bags-fetch': [
    l(
      'narrator',
      'The packs from the horses lie in a heap on the east side of the ring. Bouquet wrote that the wounded were covered with the flour bags.',
      'neutral',
      { attested: BOUQUET6 },
    ),
  ],
  'd-bags-cover': [
    l(
      'narrator',
      'You carry the bags to the middle and lay them over the wounded, one row on another. The name "flour bag fort" is a monument\'s, much later.',
      'neutral',
    ),
  ],
  'd-word-start': [
    l(
      'head-driver',
      'Pass the word round the ring before it is full dark: no fires, no talk above a whisper, and hold every horse by the head. Start with the east side.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-word-a': [
    l(
      'player',
      'Word from the head driver. No fires, and nobody talks above a whisper.',
      'neutral',
      { to: 'driver-east' },
    ),
    l(
      'driver-east',
      'Not a spark on this hill, I know it. I have my hand on her nose so she does not call to the others.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-word-b': [
    l('player', 'Word from the head driver. Hold your horses by the head.', 'neutral', {
      to: 'driver-south',
    }),
    l(
      'driver-south',
      'I counted nineteen at noon and I have thirteen now. Tell him that when you go back.',
      'sad',
      { to: 'player' },
    ),
  ],
  'd-word-c': [
    l('player', 'No fires, and low voices. That is from the head driver.', 'neutral', {
      to: 'sentry-42',
    }),
    l(
      'sentry-42',
      'Aye. Stay inside the line, then. If you hear anything out there, say it low and say it to me.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'The word goes round the ring. Nothing moves in the trees that you can see.',
      'neutral',
    ),
  ],

  // --- Day 2 ---
  'd-dawn': [
    l(
      'narrator',
      'Day two. At dawn Bouquet wrote that the camp was "Surrounded ... at the distance of about 500 yards," and that the troops were "Distressed to the Last Degree, by a Total Want of Water."',
      'neutral',
      { attested: PARKMAN },
    ),
    l(
      'narrator',
      'Parkman says the thirst was "more intolerable" to the troops, in their commander\'s words, "than the enemy\'s fire."',
      'neutral',
      { attested: PARKMAN },
    ),
  ],
  'd-contract': [
    l(
      'narrator',
      'Bouquet wrote that two light companies were ordered "within the Circle," and that the attackers were "mistaking these motions for a Retreat." What the fighters thought is not recorded.',
      'neutral',
      { attested: BOUQUET6 },
    ),
    l('head-driver', 'They are coming in at the gap! Pull the horses back!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n4-stay': [
    l('narrator', 'You stay with your horses at the middle of the ring and hold them.', 'neutral'),
  ],
  'd-n4-pull': [
    l(
      'narrator',
      'You pull your string back from the gap, and a horse bolts. You catch it by the rope.',
      'neutral',
    ),
  ],
  'd-n4-run': [
    l(
      'narrator',
      'You break for the trees. Bouquet wrote that drivers "Stupified by Fear, hid themselves in the Bushes," and drivers were also killed and wounded. Nobody mocks you, and the game ends your day in the open.',
      'neutral',
      { attested: BOUQUET6 },
    ),
  ],
  'd-n4-hesitate': [
    l('narrator', 'You stand holding the rope while the gap opens beside you.', 'afraid'),
  ],

  // --- The sally (cutscene c-sally) ---
  'd-sally': [
    l(
      'narrator',
      'Bouquet wrote that Major Campbell, with the first two companies, "Sallied out" from a part of the hill the attackers could not see, and that the third light company and the 42nd grenadiers supported him.',
      'neutral',
      { attested: BOUQUET6 },
    ),
    l(
      'narrator',
      'The hour is disputed. Parkman has "about ten o\'clock" and the Army\'s page "mid-afternoon." You are not in the sally. You are in the ring with the horses and the wounded.',
      'neutral',
      { attested: ARMY },
    ),
  ],

  // --- Added beats: after the sally ---
  'd-after': [
    l(
      'narrator',
      'The attackers are driven off the hill. Bouquet had too few horses left to carry the wounded and the flour both, and wrote that the flour "for want of Horses could not be carried."',
      'neutral',
      { attested: BOUQUET6 },
    ),
    l(
      'head-driver',
      'We cannot carry the flour, so cut the packs open at the heap on the east side. Then come to the middle, where they are making the litters.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-litters': [
    l(
      'narrator',
      'Litters are made for the wounded from what is at hand. Men who were lying on the ground yesterday are lifted onto them.',
      'neutral',
    ),
  ],
  'd-flour': [
    l(
      'narrator',
      'You cut the lashings and spill the flour out on the ground. It is what the column came to carry, and it stays on the hill. Then back to the middle.',
      'neutral',
    ),
  ],
  'd-way-1': [
    l(
      'head-driver',
      'Keep to the road. The litters set the pace, and we set ours by theirs. Lead what horses you have left.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-way-2': [
    l(
      'narrator',
      'Bouquet wrote that the march on to the Bushy Run camp was "without molestation." Parkman says the camp was fired on. The sources disagree, and the game does not choose.',
      'neutral',
      { attested: BOUQUET6 },
    ),
  ],
  'd-way-3': [
    l(
      'narrator',
      'You pass the head of the column, where the advance guard was struck the day before. By the accounts, two light infantry companies drove the attackers back here before they came on again at the flanks and the convoy.',
      'neutral',
    ),
  ],
  'd-camp': [
    l(
      'narrator',
      "Bushy Run, the stream the column was marching for on the 5th, is a short march on. Bouquet's letter of the 6th is dated from the camp there.",
      'neutral',
    ),
  ],

  // --- Close (cutscene c-end) ---
  'd-end': [
    l(
      'narrator',
      'Bouquet wrote that "the Flour and every thing" that could not be carried was destroyed. Litters were made for the wounded, and the column reached Fort Pitt on 10 August.',
      'neutral',
      { attested: BOUQUET6 },
    ),
    l(
      'narrator',
      'Native losses are not known. Parkman reports that the soldiers shot one prisoner "like a captive wolf"; the game shows nothing of it.',
      'neutral',
      { attested: PARKMAN },
    ),
    l(
      'narrator',
      'On 7 October 1763 the Crown\'s Proclamation reserved land beyond the Appalachian crest "for the use of the said Indians" and told settlers on it "forthwith to remove themselves." In 1768 the Haudenosaunee and Sir William Johnson drew a new line at Fort Stanwix.',
      'neutral',
      { attested: ABT_PROC },
    ),
    l(
      'narrator',
      'The Delaware Nation, the Delaware Tribe of Indians, the Shawnee Tribe, the Absentee-Shawnee Tribe, the Seneca-Cayuga Nation and the Wyandotte Nation are here today, with other Lenape and Shawnee nations. No nation was asked to review this mission, and it speaks for none.',
      'neutral',
      { attested: DELAWARE_TRIBE },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

/**
 * The player: an invented packhorse driver, a civilian and not a soldier, with a string of horses
 * and a canteen. Male (G: the sources say little of how the drivers were hired). Unarmed: no weapon
 * and no cartridge box, so the mission has no kill score and the player is not in the sally.
 */
const DRIVER: RoleDef = {
  title: "A packhorse driver with Bouquet's convoy (invented)",
  sex: 'male',
  side: 'civilian',
  // The attackers take him for one of the convoy (a civilian is otherwise nobody's target).
  fights: 'british',
  outfit: 'packhorse-driver',
  loadout: [],
};

// ---------------------------------------------------------------------------
// Map: location set 3, the hill at Edge Hill, 950 x 950 m (0.90 km2). The road runs east to west
// along z = 0 on the ridge. The convoy halts on the hill and the ring is about 100 m across at
// (150, 0). The hidden hollow for the sally is to the north-east (230, -120). The next hill to the
// west (the graves) is off the play area. No stream, no water on the map. All G.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-ring', 150, 0, 50, 'The ring on the hill'),
  circle('z-ring-wide', 150, 0, 120),
  circle('z-middle', 150, 0, 12, 'The middle of the ring'),
  circle('z-gap', 110, -30, 14, 'The gap'),
  circle('z-hollow', 230, -120, 40, 'The hidden hollow'),
  circle('z-trees', 150, 120, 60, 'The trees south of the hill'),
  circle('z-head', -100, 0, 40, 'The head of the column'),
  // Added beats (2026-12-17). All blockout values (G).
  circle('z-string-mid', 335, 0, 12),
  circle('z-tail', 415, 0, 12, 'The tail of the string'),
  circle('z-pile', 205, 28, 7, 'The unloaded packs'),
  circle('z-word-a', 185, 26, 8, 'The east side of the ring'),
  circle('z-word-b', 130, 38, 8, 'The south side of the ring'),
  circle('z-word-c', 118, -36, 8, 'The north-west side of the ring'),
  circle('z-flour', 200, -30, 8, 'The flour left behind'),
  circle('z-way-1', 70, 0, 14),
  circle('z-way-2', -10, 0, 14),
  circle('z-way-3', -100, 0, 14),
  circle('z-camp-road', -165, 0, 12, 'The road on to the camp'),
];

const markers: MarkerDef[] = [
  marker('m-string', 'Your string', v(255, 8)),
  marker('m-ring', 'The ring on the hill', v(150, 0)),
  { ...marker('m-wounded', 'A wounded soldier', v(190, 20)), side: 'friend' },
  marker('m-middle', 'The middle of the ring', v(150, 0), false),
  marker('m-bolter', 'A bolting horse', v(190, -30)),
  marker('m-hollow', 'The hidden hollow', v(230, -120), false),
  marker('m-flee', 'The woods beyond the hollow', v(380, -260), false),
  // Added beats (2026-12-17).
  { ...marker('m-tail', 'The last driver', v(415, 0)), side: 'friend' },
  marker('m-pile', 'The unloaded packs', v(205, 28)),
  marker('m-cover', 'The wounded in the middle', v(150, 3)),
  { ...marker('m-word-a', 'A driver on the east side', v(185, 26)), side: 'friend' },
  { ...marker('m-word-b', 'A driver on the south side', v(130, 38)), side: 'friend' },
  { ...marker('m-word-c', 'A sentry of the 42nd', v(118, -36)), side: 'friend' },
  marker('m-litters', 'The litters', v(150, 3)),
  marker('m-flour', 'The flour left behind', v(200, -30)),
  marker('m-camp', 'The road on to the camp', v(-165, 0)),
];

const paths: PathDef[] = [
  path('p-road', [v(440, 0), v(300, 0), v(180, 0), v(60, 0), v(-100, 0)]),
  path('p-sally', [v(230, -120), v(160, -60), v(90, -30)]),
  path('p-away', [v(90, -30), v(20, -120), v(-120, -260)]),
];

// ---------------------------------------------------------------------------
// Cast. Bouquet and Major Campbell are named by caption only and speak no line.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'head-driver',
    name: 'The head driver',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(262, 4, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'bouquet',
    name: 'Colonel Henry Bouquet',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(155, 4, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'bouquet-henry',
    initial: false,
  },
  {
    id: 'tail-driver',
    name: 'The last driver in the string',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(418, 3, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'driver-east',
    name: 'A driver on the east side',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(185, 26, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'driver-south',
    name: 'A driver on the south side',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(130, 38, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'sentry-42',
    name: 'A sentry of the 42nd',
    character: 'highland-soldier',
    side: 'british',
    spawn: at(118, -36, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'wounded-1',
    name: 'A wounded soldier of the 42nd',
    character: 'highland-soldier',
    side: 'british',
    spawn: at(190, 20, 180),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
];

const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-drivers',
    side: 'civilian',
    unit: 'The other drivers (8 shown; about 340 horses were loaded)',
    character: 'civilian-farmer',
    count: 8,
    formation: 'crowd',
    spawn: at(250, 0, 270),
    behavior: 'crowd:z-ring',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-ring',
    side: 'british',
    unit: 'The 42nd and the 77th in the ring (16 shown; about 450 to 500 in all)',
    character: 'highland-soldier',
    loadout: ['militia-musket'],
    count: 16,
    formation: 'ring',
    spawn: at(150, 0, 0),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'regular', fireAt: 60, breakAt: 0.1 },
  },
  {
    id: 'g-wounded',
    side: 'british',
    unit: 'The wounded in the middle, under flour bags (6 shown; about 60 by night)',
    character: 'highland-soldier',
    count: 6,
    formation: 'crowd',
    spawn: at(146, 4, 0),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-light',
    side: 'british',
    unit: 'Light companies and grenadiers who sally from the hollow (10 shown)',
    character: 'highland-soldier',
    loadout: ['militia-musket'],
    count: 10,
    formation: 'column',
    spawn: at(230, -120, 180),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'regular', fireAt: 40, breakAt: 0.1 },
  },
  {
    // Native fighters on day 1 and day 2, at 60 to 150 m, mostly unseen. One plain kit, no nation
    // claimed for any group (the accounts differ on who was there and none says who stood where), no
    // paint as a villain marker, no weapon raised at the player. They never touch a prisoner or a
    // wounded man.
    id: 'g-native-1',
    side: 'native',
    camp: 'against-crown',
    unit: 'Native fighters in the trees on the first day (10 shown; no source gives a number)',
    character: 'trade-cloth-man',
    loadout: ['trade-gun'],
    count: 10,
    formation: 'skirmish',
    spawn: at(40, 130, 0),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'militia', fireAt: 90, breakAt: 0.8 },
  },
  {
    id: 'g-native-2',
    side: 'native',
    camp: 'against-crown',
    unit: 'Native fighters round the ring on the second day (12 shown; the line stood about 500 yards out)',
    character: 'trade-cloth-man',
    loadout: ['trade-gun'],
    count: 12,
    formation: 'skirmish',
    spawn: at(150, 140, 0),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'militia', fireAt: 90, breakAt: 0.8 },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shots are blockout positions. No drum, whoop, flute or music cue for a Native person.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: 440, y: 12, z: 20 }, lookAt: { x: 300, y: 3, z: 0 }, seconds: 14 },
  { from: { x: 280, y: 4, z: 20 }, lookAt: { x: 250, y: 3, z: 0 }, seconds: 14 },
  { from: { x: 200, y: 40, z: 60 }, lookAt: { x: 150, y: 0, z: 0 }, seconds: 16 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    // The ambush card, from Bouquet's letter turned to the other side; the camera is on the sky and
    // the trees, never on a person.
    id: 'c-ambush',
    dialogue: 'd-ambush',
    cues: [{ at: 2, sound: 'snd-fire-scattered' }],
    shots: [
      { from: { x: -40, y: 30, z: 20 }, lookAt: { x: -100, y: 8, z: -20 }, seconds: 14 },
      { from: { x: -60, y: 50, z: -40 }, lookAt: { x: -120, y: 10, z: 0 }, seconds: 14 },
      { from: { x: 20, y: 60, z: 40 }, lookAt: { x: -60, y: 10, z: -10 }, seconds: 14 },
      { from: { x: 120, y: 70, z: 80 }, lookAt: { x: 150, y: 0, z: 0 }, seconds: 14 },
    ],
  },
  {
    id: 'c-sally',
    dialogue: 'd-sally',
    cues: [{ at: 1, sound: 'snd-fire-scattered' }],
    shots: [
      { from: { x: 260, y: 14, z: -60 }, lookAt: { x: 230, y: 2, z: -120 }, seconds: 14 },
      { from: { x: 120, y: 30, z: 40 }, lookAt: { x: 90, y: 2, z: -30 }, seconds: 14 },
      { from: { x: 150, y: 50, z: 100 }, lookAt: { x: 150, y: 0, z: 0 }, seconds: 12 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: 160, y: 8, z: 30 }, lookAt: { x: 150, y: 1, z: 0 }, seconds: 16 },
      { from: { x: 60, y: 14, z: -30 }, lookAt: { x: -60, y: 0, z: 0 }, seconds: 16 },
      { from: { x: 0, y: 60, z: 80 }, lookAt: { x: 150, y: 0, z: 0 }, seconds: 16 },
      { from: { x: 320, y: 30, z: 120 }, lookAt: { x: 150, y: 0, z: 0 }, seconds: 16 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives: three primary, four optional. No kill score; the player is not in the sally.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-string',
    text: 'Walk back down your string and see that the packs are lashed.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-tail',
    completeWhen: flag('string-checked'),
  },
  {
    id: 'o-ring',
    text: 'Bring your string into the ring on the hill.',
    kind: 'primary',
    marker: 'm-ring',
    completeWhen: flag('in-ring'),
  },
  {
    id: 'o-stay',
    text: 'Stay with your horses and the wounded through both days.',
    kind: 'primary',
    marker: 'm-ring',
    completeWhen: flag('sally-done'),
    failWhen: playerDead,
  },
  {
    id: 'o-hold',
    text: 'Keep your string together as the ring contracts.',
    kind: 'primary',
    completeWhen: flag('held'),
  },
  {
    id: 'o-word',
    text: 'Pass the word round the ring: no fires, no talk, hold the horses.',
    kind: 'primary',
    marker: 'm-word-a',
    completeWhen: flag('word-done'),
  },
  {
    id: 'o-litters',
    text: 'Go to the middle of the ring, where the litters are being made.',
    kind: 'primary',
    marker: 'm-litters',
    completeWhen: flag('litters-done'),
  },
  {
    id: 'o-flour',
    text: 'Cut open the flour packs the horses cannot carry.',
    kind: 'primary',
    marker: 'm-flour',
    completeWhen: flag('flour-done'),
  },
  {
    id: 'o-march',
    text: 'Lead your string out along the road toward the camp.',
    kind: 'primary',
    marker: 'm-camp',
    completeWhen: flag('march-done'),
  },
  {
    id: 'o-carry',
    text: 'Help a wounded soldier into the middle of the ring.',
    kind: 'optional',
    marker: 'm-wounded',
    completeWhen: flag('carried'),
  },
  {
    id: 'o-bags',
    text: 'Fetch flour bags from the unloaded packs and lay them over the wounded.',
    kind: 'optional',
    marker: 'm-pile',
    completeWhen: flag('bagged'),
  },
  {
    id: 'o-water',
    text: 'Give your canteen to a wounded man.',
    kind: 'optional',
    completeWhen: flag('gave'),
  },
  {
    id: 'o-horse',
    text: 'Catch a bolting horse.',
    kind: 'optional',
    marker: 'm-bolter',
    completeWhen: flag('caught'),
  },
  {
    id: 'o-post',
    text: 'Stay at your post when other drivers run.',
    kind: 'optional',
    completeWhen: flag('stood'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes. `historical` marks the likeliest reading or the nearest documented act, never an act
// on record for a driver: the History Notes say which, node by node. The outcome does not change
// with the choice, as in history, and choices change nothing outside M6 (never M7).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-fall',
    prompt:
      'The convoy has halted on the hill and the troops are drawing back to it. The wounded are being laid in the middle.',
    speaker: 'narrator',
    options: [
      {
        id: 'bags',
        label: 'Stack flour bags over the wounded in the middle',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stacked flour bags over the wounded in the middle of the ring.',
        do: [
          say('d-n1-bags'),
          setFlag('bags'),
          setFlag('bags-open'),
          objectiveOn('o-bags'),
          setFlag('n1-done'),
        ],
      },
      {
        id: 'stand',
        label: 'Stand with the horses and wait',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You stood with the horses at the edge of the ring.',
        do: [say('d-n1-stand'), setFlag('n1-done')],
      },
      {
        id: 'alone',
        label: 'Lead your string on toward the stream alone',
        detail: 'Ends your day outside the ring.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You led your string out of the ring toward the stream.',
        do: [say('d-n1-alone'), end('o-fail-open')],
      },
    ],
    hesitate: {
      summary: 'You stood holding the rope while the fire came across the road.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-water',
    prompt: 'There is no water on the hill. A wounded soldier is asking you for yours.',
    speaker: 'narrator',
    options: [
      {
        id: 'give',
        label: 'Give your canteen to the wounded man',
        detail: 'It costs you: thirst rises.',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You gave your canteen to the wounded man.',
        do: [
          say('d-n2-give'),
          thirst(0.12),
          objectiveOn('o-water'),
          setFlag('gave'),
          setFlag('n2-done'),
        ],
      },
      {
        id: 'keep',
        label: 'Keep your canteen',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You kept your canteen.',
        do: [say('d-n2-keep'), setFlag('n2-done')],
      },
      {
        id: 'drink',
        label: 'Drink alone while the others wait',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You drank alone in the dark while the others waited.',
        do: [say('d-n2-drink'), thirst(-0.1), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'You held the canteen and the wounded man looked away.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-night',
    prompt: 'The night is dark, and no fires are lit. The sentries are soldiers.',
    speaker: 'narrator',
    options: [
      {
        id: 'post',
        label: 'Volunteer for a post with the soldiers',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You volunteered for a post with the soldiers.',
        do: [
          say('d-n3-post'),
          objectiveOn('o-post'),
          setFlag('stood'),
          sound('snd-night-hill'),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'rest',
        label: 'Rest by your horses',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.25,
        summary: 'You rested by your horses.',
        do: [say('d-n3-rest'), sound('snd-night-hill'), setFlag('n3-done')],
      },
      {
        id: 'slip',
        label: 'Slip away with a pack animal',
        detail: 'A sentry turns you back. Grade only.',
        tone: 'neutral',
        gradeWeight: -0.75,
        summary: 'You tried to slip away with a pack animal and a sentry turned you back.',
        do: [say('d-n3-slip'), setFlag('slipped'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You lay awake and did neither.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-ring',
    prompt: 'The ring is drawing in, and the attackers are pressing at the gap.',
    speaker: 'narrator',
    options: [
      {
        id: 'stay',
        label: 'Stay with the horses at the middle of the ring',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stayed with the horses at the middle of the ring.',
        do: [say('d-n4-stay'), setFlag('held'), setFlag('n4-done')],
      },
      {
        id: 'pull',
        label: 'Pull the horses back from the gap',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You pulled the horses back from the gap.',
        do: [
          say('d-n4-pull'),
          sound('snd-horses-bolt', 'm-bolter'),
          show('m-bolter'),
          objectiveOn('o-horse'),
          setFlag('held'),
          setFlag('n4-done'),
        ],
      },
      {
        id: 'run',
        label: 'Run for the trees',
        detail: 'Ends your day in the open: a what-if.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You ran for the trees.',
        do: [say('d-n4-run'), end('o-wi-trees')],
      },
    ],
    hesitate: {
      summary: 'You stood holding the rope while the gap opened.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('held'), setFlag('n4-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order. A cutscene or card is a hold: the mission clock stops and the rest of
// the list waits, so timers that follow a cutscene start after it.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- The march and the ambush ---
  {
    id: 'tr-start',
    when: objective('o-string', 'active'),
    do: [
      checkpoint('cp-march'),
      card('5 August 1763', 'The road from Fort Ligonier. A march of 17 miles.', 5),
      sound('snd-teams-carts'),
      say('d-start'),
      startTimer('t-march-limit', 150),
    ],
  },
  {
    // A player who never walks back along the string is carried on to the ambush.
    id: 'tr-march-skip',
    when: all(timer('t-march-limit'), not(flag('string-checked'))),
    do: [
      setFlag('string-checked'),
      objectiveOn('o-ring'),
      hide('m-tail'),
      startTimer('t-ambush', 10),
    ],
  },
  {
    id: 'tr-string-mid',
    when: all(objective('o-string', 'active'), inZone('z-string-mid')),
    do: [say('d-string-mid')],
  },
  {
    id: 'tr-tail',
    when: all(objective('o-string', 'active'), inZone('z-tail')),
    do: [
      say('d-tail'),
      setFlag('string-checked'),
      objectiveOn('o-ring'),
      startTimer('t-ambush', 20),
    ],
  },
  {
    id: 'tr-ambush',
    when: timer('t-ambush'),
    do: [
      cutscene('c-ambush'),
      env(13.2, 6),
      sound('snd-volley-small', 'z-head'),
      spawnActor('bouquet'),
      spawn('g-ring'),
      spawn('g-wounded'),
      spawnActor('wounded-1'),
      show('m-wounded'),
      objectiveOn('o-carry'),
      behave('g-drivers', 'crowd:z-ring'),
      setFlag('fighting'),
      checkpoint('cp-ambush'),
      say('d-fall'),
    ],
  },
  { id: 'tr-n1', when: done('d-fall'), do: [startChoice('n-fall')] },
  {
    id: 'tr-ring',
    when: all(flag('n1-done'), inZone('z-ring')),
    do: [setFlag('in-ring'), objectiveOn('o-stay'), objectiveOn('o-hold')],
  },
  {
    id: 'tr-wounded-pair',
    when: interact('m-wounded'),
    do: [
      { do: 'pair', kind: 'assist', actor: 'wounded-1', with: ['player'] },
      hide('m-wounded'),
      setFlag('paired'),
    ],
  },
  {
    id: 'tr-wounded-home',
    when: all(flag('paired'), inZone('z-middle')),
    do: [{ do: 'unpair', actor: 'wounded-1' }, setFlag('carried')],
  },
  // --- The first day's fighting, then the water ---
  {
    id: 'tr-fight1',
    when: flag('n1-done'),
    do: [
      env(16.5, 20),
      spawn('g-native-1'),
      behave('g-native-1', 'skirmish:z-trees'),
      sound('snd-fire-scattered', 'z-ring'),
      say('d-fight1'),
      startTimer('t-dark', 45),
      startTimer('t-bags-limit', 150),
    ],
  },
  // The bag fetch: to the heap and back to the middle (the night waits until it is done).
  {
    id: 'tr-bag-fetch',
    when: all(flag('bags-open'), inZone('z-pile')),
    do: [say('d-bags-fetch'), setFlag('bag-fetched'), hide('m-pile'), show('m-cover')],
  },
  {
    id: 'tr-bag-cover',
    when: all(flag('bag-fetched'), inZone('z-middle')),
    do: [say('d-bags-cover'), setFlag('bagged'), setFlag('bags-open', false), hide('m-cover')],
  },
  {
    id: 'tr-water',
    when: all(timer('t-dark'), any(not(flag('bags-open')), timer('t-bags-limit'))),
    do: [
      despawn('g-native-1'),
      env(21, 20),
      sound('snd-night-hill'),
      checkpoint('cp-night'),
      spawnActor('driver-east'),
      spawnActor('driver-south'),
      spawnActor('sentry-42'),
      say('d-water'),
    ],
  },
  { id: 'tr-n2', when: done('d-water'), do: [startChoice('n-water')] },
  { id: 'tr-night', when: flag('n2-done'), do: [say('d-night')] },
  { id: 'tr-n3', when: done('d-night'), do: [startChoice('n-night')] },
  // --- The round of the ring at night, between the choice and the dawn ---
  {
    id: 'tr-word-start',
    when: flag('n3-done'),
    do: [say('d-word-start'), objectiveOn('o-word'), startTimer('t-word-limit', 150)],
  },
  {
    id: 'tr-word-a',
    when: all(objective('o-word', 'active'), inZone('z-word-a')),
    do: [say('d-word-a'), hide('m-word-a'), show('m-word-b'), setFlag('word-a')],
  },
  {
    id: 'tr-word-b',
    when: all(flag('word-a'), inZone('z-word-b')),
    do: [say('d-word-b'), hide('m-word-b'), show('m-word-c'), setFlag('word-b')],
  },
  {
    id: 'tr-word-c',
    when: all(flag('word-b'), inZone('z-word-c')),
    do: [say('d-word-c'), hide('m-word-c'), setFlag('word-done'), setFlag('dawn-ready')],
  },
  {
    id: 'tr-word-skip',
    when: all(timer('t-word-limit'), not(flag('dawn-ready'))),
    do: [setFlag('dawn-ready'), hide('m-word-a'), hide('m-word-b'), hide('m-word-c')],
  },
  // --- Day 2 ---
  {
    id: 'tr-dawn',
    when: flag('dawn-ready'),
    do: [
      env(5.2, 20),
      spawn('g-native-2'),
      behave('g-native-2', 'skirmish:z-trees'),
      sound('snd-fire-scattered', 'z-ring'),
      checkpoint('cp-dawn'),
      say('d-dawn'),
      startTimer('t-contract', 40),
    ],
  },
  { id: 'tr-contract', when: timer('t-contract'), do: [say('d-contract')] },
  { id: 'tr-n4', when: done('d-contract'), do: [startChoice('n-ring')] },
  {
    id: 'tr-caught',
    when: all(flag('held'), interact('m-bolter')),
    do: [hide('m-bolter'), setFlag('caught')],
  },
  // --- The sally and the end ---
  {
    id: 'tr-sally',
    when: flag('n4-done'),
    do: [
      env(14.5, 6),
      cutscene('c-sally'),
      despawn('g-native-2'),
      setFlag('sally-done'),
      setFlag('fighting', false),
      checkpoint('cp-sally'),
    ],
  },
  // --- After the sally: the litters, the flour, the road on toward the camp ---
  {
    id: 'tr-after',
    when: flag('sally-done'),
    do: [objectiveOn('o-flour'), say('d-after')],
  },
  {
    id: 'tr-flour',
    when: all(objective('o-flour', 'active'), inZone('z-flour')),
    do: [say('d-flour'), setFlag('flour-done'), objectiveOn('o-litters')],
  },
  {
    id: 'tr-litters',
    when: all(objective('o-litters', 'active'), inZone('z-middle')),
    do: [say('d-litters'), setFlag('litters-done'), objectiveOn('o-march')],
  },
  {
    id: 'tr-way-1',
    when: all(objective('o-march', 'active'), inZone('z-way-1')),
    do: [say('d-way-1')],
  },
  {
    id: 'tr-way-2',
    when: all(objective('o-march', 'active'), inZone('z-way-2')),
    do: [say('d-way-2')],
  },
  {
    id: 'tr-way-3',
    when: all(objective('o-march', 'active'), inZone('z-way-3')),
    do: [say('d-way-3')],
  },
  {
    id: 'tr-camp',
    when: all(objective('o-march', 'active'), inZone('z-camp-road')),
    do: [say('d-camp'), setFlag('march-done')],
  },
  {
    id: 'tr-end-clean',
    when: all(flag('march-done'), not(flag('slipped'))),
    do: [env(18, 20), cutscene('c-end'), end('o-pass-ring')],
  },
  {
    id: 'tr-end-slipped',
    when: all(flag('march-done'), flag('slipped')),
    do: [env(18, 20), cutscene('c-end'), end('o-pass-slipped')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 5 August 1763 Colonel Henry Bouquet's column of about 500 soldiers and about 340 flour-laden horses, marching to relieve Fort Pitt, was attacked by Native fighters about a mile east of Bushy Run. Bouquet drew back to the convoy and formed a ring on the hill, with the wounded under flour bags. There was no water. On 6 August two light companies drew back and the others struck from ground the attackers could not see. Bouquet reached Fort Pitt on 10 August.";

const DRAMATIZED: string[] = [
  "You, your string, the head driver and every line they speak are invented. The ring's size and place are the game's. No Native person speaks, and no one is shown scalped or killed after the fighting.",
];

const LIMITS: string[] = [
  'The name and the place. Bouquet dated his letter of the 5th from Edge Hill and the 6th from Bushy Run; the fight was about a mile east of the Bushy Run station and is now called Bushy Run. The reading tool did not return the words "Edge Hill" from the letter of the 5th today, so the heading is carried from the earlier read. The letter says the run was "a mile beyond this Camp," and the guides\' "half a mile" is from the earlier research. The place now carries a memorial stone on the traditional site, and the National Historic Landmark nomination was read earlier and not today; its acreage runs from 162 (1961) to 250 and more by other sources.',
  "Who the fighters were. The Army's page names \"primarily Delaware, Shawnee, Western Seneca, Mingo and some Ottawa\"; other pages add Wyandot. Bouquet names no nation and no number; Parkman says \"about equal in number\" without a source; a Fort Pitt letter's \"about 400\" is the garrison's figure for the fort. Whether those at Edge Hill were the men who had fired on Fort Pitt rests on one letter in the Pennsylvania Gazette of 12 August 1763 (its writer's belief) and Parkman, who repeats it from the same letter; Bouquet's letters are silent. The game gives the letter's belief as the letter's, no number and no nation as the besiegers. Fighters are shown at a distance, mostly unseen, in one plain kit, and the game does not say which nation stood where. The one named Native person at the field in the sources, Keelyuskung, a Delaware chief reported killed in a settler's letter, is carried from the earlier read and has no recorded words.",
  'The Native side in the nations\' own words. No page published by a nation covers Bushy Run. The Delaware Nation\'s history page says "Colonists place bounties on the heads of Lenape people, and multiple massacres occur throughout this time period" and names neither 1763 nor Pontiac. The Seneca-Cayuga Nation\'s page says the Mingo "moved early in the eighteenth century from Pennsylvania to the Ohio," the Absentee-Shawnee Tribe\'s that few Shawnee groups moved west "to avoid colonial encroachment," and neither covers 1763. The Eastern Shawnee Tribe\'s site would not load and is not named on the card. Killbuck told William Johnson in 1765, as Johnson\'s clerk wrote it, that "The Shawanes lost in three Months time 149 Men besides Women & Children by Sickness above a year ago" and that many "dyed last Summer of the Small Pox"; Fenn spells the name Killibuck, and whether he is Keelyuskung is not settled.',
  'The smallpox blankets (told here only; the mission begins after them). On 24 June 1763, at Fort Pitt, two Delaware envoys, Turtle\'s Heart and Mamaltee, spoke with the garrison. The trader William Trent wrote in his journal, in the printing that dates the entry "May 24th," "Out of our regard to them we gave them two Blankets and an Handkerchief out of the Small Pox Hospital," and, in the earlier read, "I hope it will have the desired effect." An invoice for the replacements, which Fenn quotes, names "Sundries got to Replace in kind those which were taken from people in the Hospital to Convey the Smallpox to the Indians"; Captain Ecuyer certified it. On 7 July Amherst wrote to Bouquet, "Could it not be contrived to Send the Small Pox among those Disaffected Tribes of Indians?"; on 13 July Bouquet wrote, "I will try to inocculate the Indians by means of Blankets that may fall in their hands, taking care however not to get the disease myself"; on 16 July Amherst answered, "You will Do well to try to Innoculate the Indians by means of Blanketts." Fenn writes that "the documents currently available make no mention" of a second, later act at Amherst\'s behest, that the timing "is uncanny," and that the epidemic "stemmed from multiple sources of infection" was likely. The gift is documented; whether it caused an outbreak is disputed. Smallpox was already in the Ohio country. No scene shows it, and none of these words is read as the narrator\'s view.',
  'The day. Bouquet\'s letters give "a total want of water," the stream ahead and the wounded under flour bags; they say the troops "did not fire a Shot without orders" only in a blog transcript, which is not used. Parkman gives "numerous sentinels and outposts," the one prisoner shot "like a captive wolf" (a line, never a scene) and the thirst as "more intolerable ... than the enemy\'s fire." No source records anyone fetching water on either day, so there is no water run. No fires were lit (Parkman; the letter does not say). The "flour bag fort" is a later name. The weather is not recorded: the game shows it dry and shows no heat.',
  'The sally. Bouquet\'s letter of the 6th has the two light companies ordered "within the Circle," the attackers "mistaking these motions for a Retreat," and Major Campbell with the first two companies "Sallied out." Parkman has four companies completing the rout; the Fort Pitt letter has the light infantry and grenadiers striking "on their Right and Left Flanks." The game follows Bouquet. The hour is disputed: Parkman "about ten o\'clock," the Army "mid-afternoon." Bouquet writes that the march to Bushy Run camp was "without molestation" and Parkman that it was fired on. The ring\'s size (about 100 m) and the hidden hollow\'s place are the game\'s.',
  'The casualties. Bouquet\'s note of the first day says the loss "exceeds Sixty killed or Wounded," "including Rangers and Drivers." HistoryNet, from Bouquet\'s later return, gives 50 killed, 60 wounded and five missing, and Parkman eight officers and 115 men; neither was re-read. "More than 50" is the Army\'s first-day count, and Native losses are an estimate by British contemporaries. The letter of the 6th says the drivers, "Stupified by Fear, hid themselves in the Bushes"; the game never mocks a driver for it, because drivers were also killed and wounded.',
  'What "historical" means in the choices. No source records what a driver did, so the marked option is the likeliest reading or the nearest documented act, not an act on record. The wounded were covered with flour bags (Bouquet). A driver keeping his canteen is the likeliest conduct where there was none to spare. Sentries were soldiers (Parkman), so a driver resting is the likeliest reading. Bouquet records drivers who hid and horses that bolted, and the game takes staying with the horses as the likeliest reading for a driver who did not. The game does not say any of these things happened to you.',
  "The walked beats added to lengthen the mission. Nothing in them is a recorded act of a driver. The walk back along the string and the round of the ring at night are the game's own tasks, and so are the driver at the tail, the two drivers and the sentry of the 42nd, who are invented, as is every line they speak. The fetch of flour bags follows Bouquet's line that the wounded were covered with the flour bags; he does not say who carried them. After the sally the litters and the flour left behind follow his letter of the 6th (\"for want of Horses could not be carried\"); the road on toward the camp is the game's staging of that march, which is off the map (the ring and the head of the column are blockout positions, and the camp itself is not shown). On whether the march to the camp was fired on, Bouquet and Parkman disagree, and the caption says so.",
  "The game's rules. Leading the string out of the ring is the game's bad option, and a driver slipping away with a pack animal at night is the game's device (a sentry turns him back); no source records either. Thirst is the pressure: sharing the canteen costs the player's own. The player is unarmed and not in the sally.",
  "Who is invented. You, your string, the head driver, the wounded man and the other drivers, and every line they speak, are invented. Bouquet and Major Campbell speak none; their words are quoted by the narrator. No Native person speaks. No source says how the drivers were hired. The 42nd's Highland dress comes from Parkman, and no source describes the drivers' or the Native fighters' dress at the field, so every build is provisional.",
  'The Proclamation and Stanwix. The Trust\'s printing of the Proclamation of 7 October 1763 reserves land "for the use of the said Indians," bars private purchases from them and directs settlers "forthwith to remove themselves from such Settlements." The 1768 line at Fort Stanwix is carried from the Park Service page read for M9. The causes of the war are many; the Neolin line is the Battlefield Trust\'s summary, which calls him a Delaware holy man, and no Delaware nation\'s page found covers him. The dates of his vision (1760, 1761 or 1762 by different historians) and his teaching on European goods are from Conn (2020), a secondary article not re-read, and are not used.',
  "Present-day nations and what was re-read. The Delaware Nation, the Delaware Tribe of Indians, the Shawnee Tribe, the Absentee-Shawnee Tribe, the Seneca-Cayuga Nation and the Wyandotte Nation are named because their own sites loaded on 10 December 2026; the card says they are here today and nothing more. No nation was contacted and none reviewed this mission, and none is credited with any act at the field. Re-read: Bouquet's letter of 6 August, the letter of 5 August, Parkman (chapter XX and Appendix D), Fenn (text extracted), the Trent page, the Army page, the Trust's Proclamation and the Delaware Nation's page. Carried and not re-read: the National Historic Landmark nomination, HistoryNet and the Gazette letters in Parkman's notes.",
];

const SOURCES: SourceRef[] = [
  BOUQUET5,
  BOUQUET6,
  PARKMAN,
  FENN,
  TRENT,
  ARMY,
  ABT_PONTIAC,
  ABT_PROC,
  NPS_STANWIX,
  DELAWARE_HISTORY,
  DELAWARE_TRIBE,
  SHAWNEE_TRIBE,
  ABSENTEE,
  SENECA_CAYUGA,
  WYANDOTTE,
];

export const M6: MissionDef = {
  schemaVersion: 3,
  id: 'a2-edge-hill',
  act: 2,
  order: 6,
  title: 'Edge Hill',
  date: { start: '1763-08-05', end: '1763-08-06', label: 'August 5 and 6, 1763' },
  place: {
    name: 'Edge Hill, near Bushy Run',
    region: 'Colony of Pennsylvania',
    // A reference coordinate near the battlefield park, not a survey point.
    lat: 40.4,
    lon: -79.67,
  },
  role: DRIVER,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-03-frontier',
    terrain: 'set-03-frontier-m7',
    sizeMeters: [950, 950],
    spawn: at(255, 8, 270),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 12.4, weather: 'clear', season: 'summer' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  meters: [{ id: 'thirst', label: 'Thirst', start: 0, rate: 0.0012 }],
  actors,
  groups,
  dialogue: splitCaptions(dialogue),
  cutscenes,
  objectives,
  choices,
  triggers,
  failConditions: [
    {
      id: 'fc-dead',
      when: playerDead,
      outcome: 'o-fail-down',
      message:
        'You were killed in the ring. Bouquet counted drivers among his dead and wounded, and no source follows any one man.',
    },
    {
      id: 'fc-outside',
      when: all(flag('fighting'), flag('in-ring'), not(inZone('z-ring-wide'))),
      outcome: 'o-fail-open',
      message:
        'You left the ring while the fighting went on and were caught in the open. No source records what became of any one driver outside it.',
    },
  ],
  checkpoints: [
    { id: 'cp-march', label: 'The road, one in the afternoon' },
    { id: 'cp-ambush', label: 'The ring on the hill' },
    { id: 'cp-night', label: 'The night on the hill' },
    { id: 'cp-dawn', label: 'The second morning' },
    { id: 'cp-sally', label: 'After the sally' },
  ],
  outcomes: [
    {
      id: 'o-pass-ring',
      kind: 'pass',
      title: 'Held in the Ring',
      summary:
        'You stayed with your horses and the wounded through both days, and the ring held the hill until the sally.',
    },
    {
      id: 'o-pass-slipped',
      kind: 'pass',
      title: 'Turned Back by a Sentry',
      summary:
        'You tried to slip away in the night and were turned back, and you held through the second day.',
      gradeCap: 'B',
    },
    {
      id: 'o-fail-down',
      kind: 'fail',
      title: 'Killed in the Ring',
      summary: 'You were killed in the ring. No source follows any one driver.',
    },
    {
      id: 'o-fail-open',
      kind: 'fail',
      title: 'Outside the Ring',
      summary:
        'You left the ring and were caught in the open. No source records what became of any one driver there.',
    },
    {
      id: 'o-wi-trees',
      kind: 'whatif',
      title: 'Into the Trees',
      summary:
        "You broke for the trees as the ring drew in. The outcome of the day did not change with any one man's choice.",
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 35 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 45 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened: WHAT_HAPPENED,
    dramatized: DRAMATIZED,
    limits: LIMITS,
    sources: SOURCES,
  },
};
