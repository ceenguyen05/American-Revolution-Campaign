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
 * M1, The Walk (19 September 1737 by the English calendar, the Lehigh ford near Ebenezer Pettit's,
 * Province of Pennsylvania). Source of truth for the beats, numbers and wording is
 * docs/missions/m01-the-walk.md; the dialogue ids below (d-intro, d-start ...) are the script's ids.
 * Rulings: docs/decisions/0011 (sources only, no outreach, no claim of review), 0022 and 0024 (the
 * Walk's mismatch table: the walkers may be named in notes, dates are Old Style with the New Style
 * date in the note, the three observers speak only attested lines, D-55), and
 * docs/research/native-nations.md 2.1 to 2.7 (Tier A: name the nation, no invented culture, no
 * ceremony, no language words, dispossession is never a game).
 *
 * One map, one role: a young Lenape person of a town near the Lehigh (invented; sex is the
 * player's choice because no source says), unarmed, a witness and messenger. The player never
 * walks the line, measures, signs, rides or runs a race. There is no distance counter, no
 * stopwatch against the walkers and no acreage overlay. Coordinates are map-local metres, origin
 * at the crop centre, +x east, +z south (-z north), heading 0 = north, clockwise. The Lehigh runs
 * east-west through the middle of the crop; the ford is at its centre; the walkers come up from
 * the south. Every position is a blockout value (G): the real crossing was near Pettit's, below
 * the later Bethlehem, and no source places a Lenape town there.
 *
 * Speech (D-55, native-nations.md 2.7). The three observers, John Combush, Neepaheilomon (called
 * Joe Tuneam) and Tom, say only sentences taken from the depositions of 1757 that William Buck
 * printed in 1886, each carrying `attested`. The direct-speech form is the game's rendering of
 * reported speech and the History Notes say so. The sachem Lappawinsoe speaks only in narrator
 * captions, as recorded in English by the colonial government. Every other Lenape line (the elder,
 * the neighbour, the family, the old man on the path, and the player) is invented, plain, and
 * listed as invented in the History Notes. No Penn-side person speaks. No Lenape word is printed.
 *
 * Not exported from data/index.ts on purpose (ADR 0014: an export would unlock it by order).
 * It is listed in ./unreleased.ts and covered by tests/unit/mission-data-m01.test.ts.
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
const despawnActor = (actor: string): Action => ({ do: 'despawnActor', actor });
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10;
// the History Notes limits say what was re-read and what was carried from the earlier research)
// ---------------------------------------------------------------------------

const BUCK: SourceRef = {
  title:
    'William J. Buck, History of the Indian Walk (Philadelphia, 1886), printing the depositions of 1757',
  url: 'https://archive.org/details/historyofindianw00buck',
};
const DT_SHEET: SourceRef = {
  title: 'Delaware Tribe of Indians, The Walking Purchase (culture sheet)',
  url: 'https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf',
};
const DT_ABOUT: SourceRef = {
  title: 'Delaware Tribe of Indians, About Us',
  url: 'https://delawaretribe.org/about-us/',
};
const DT_FAQ: SourceRef = {
  title: 'Delaware Tribe of Indians, Culture FAQs',
  url: 'https://delawaretribe.org/cultural-education/culture-and-language/culture-faqs-3/',
};
const DN_HISTORY: SourceRef = {
  title: 'Delaware Nation, History (section "The Walking Purchase & Forced Removal")',
  url: 'https://www.delawarenation-nsn.gov/?p=28764',
};
const JENNINGS: SourceRef = {
  title:
    'Francis Jennings, "The Scandalous Indian Policy of William Penn\'s Sons," Pennsylvania History 37 (1970), as hosted by the Delaware Tribe of Indians',
  url: 'https://delawaretribe.org/wp-content/uploads/2026/04/Walking_Purchase_Jennings.pdf',
};
const CA3: SourceRef = {
  title: 'Delaware Nation v. Commonwealth of Pennsylvania, 446 F.3d 410 (3d Cir. 4 May 2006)',
  url: 'https://www2.ca3.uscourts.gov/opinarch/044593p.pdf',
};
const TREATY_1742: SourceRef = {
  title:
    'The Treaty Held with the Indians of the Six Nations at Philadelphia, in July 1742 (Benjamin Franklin, 1743), Project Gutenberg',
  url: 'https://www.gutenberg.org/cache/epub/18635/pg18635.txt',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; `to` names the listener (ADR 0023). Durations are the engine's
// own formula (captionDurationMs). Only the three observers carry `attested`, and only for the
// short sentences the depositions give; the narrator quotes the pages by name.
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
      'The Lehigh River, 19 September 1737 by the English calendar, which is 30 September by ours. This is the country of the Lenape, called Delaware by the English.',
      'neutral',
    ),
    l(
      'narrator',
      'The Penns hold an unsigned draft of a deed, said to be fifty years old. The Delaware Tribe of Indians says they "falsely represented an old, incomplete, unsigned draft of a deed as a legal contract."',
      'neutral',
      { attested: DT_SHEET },
    ),
    l(
      'narrator',
      'You are a young Lenape person of a town near the river. You, your town and your family are made up. The walk, the deed and the three young men sent to watch it are from the record.',
      'neutral',
    ),
  ],

  // --- The town, midday ---
  'd-start': [
    l(
      'narrator',
      "Midday, at a town near the Lehigh. Everything said here between townspeople is the game's, and the notes say so.",
      'neutral',
    ),
    l(
      'elder-a',
      'The sachems named three young men to go with the walkers and see the land fairly walked over. They are somewhere on the road with them.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'elder-a',
      'Go down to the ford and stay near them. Then come back and tell us what you saw. Be at the fire before dark.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-neighbour': [
    l(
      'neighbour',
      'I am told the paper was read to the sachems at Philadelphia in August. They said they did not fully understand the lines in it.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'neighbour',
      'Then a map was drawn for them, and after that they said they were convinced. We took a day and a half to mean a slow walk along the river.',
      'sad',
      { to: 'player' },
    ),
    l(
      'narrator',
      "The neighbour speaks for the game. The sentences follow the Penn side's minutes of 24 August 1737 as Francis Jennings prints them; no Lenape account of the council's mood survives in any source used here.",
      'neutral',
      { attested: JENNINGS },
    ),
  ],
  'd-blaze': [
    l(
      'narrator',
      "Trees cut with a blaze on the south-east side of the trunk. The Penns' surveyor, John Chapman, marked a line like this in the spring of 1735.",
      'neutral',
      { attested: BUCK },
    ),
  ],

  // --- The party at the ford ---
  'd-party': [
    l(
      'narrator',
      'A column comes down to the river from the south: Sheriff Timothy Smith of Bucks County and surveyors on horseback, riders with pack horses, and two men on foot, Edward Marshall and James Yates.',
      'neutral',
    ),
    l(
      'narrator',
      'With them walk the three the sachems named: John Combush, Neepaheilomon, whom the English call Joe Tuneam, and Tom.',
      'neutral',
    ),
    l(
      'narrator',
      "What the three say here comes from depositions taken in 1757 by men on the Penn side. Each line is one man's hearing of it, shown as speech.",
      'neutral',
      { attested: BUCK },
    ),
  ],
  'd-n1-beside': [
    l('player', 'I will go down to the water with you.', 'determined', { to: 'tuneam' }),
    l('narrator', 'You walk down to the ford beside them.', 'neutral'),
  ],
  'd-n1-watch': [
    l(
      'narrator',
      'You keep to the river path above the ford, where you can see the crossing and hear little of it.',
      'neutral',
    ),
  ],
  'd-n1-town': [
    l(
      'narrator',
      'You turn back toward the town. What you learn will come second-hand. Most of what is written of this day was written by men on the Penn side.',
      'neutral',
    ),
  ],
  'd-n1-hesitate': [
    l(
      'narrator',
      'You stand on the bank until the party is already in the water, and watch from there.',
      'neutral',
    ),
  ],
  'd-crossing': [
    l(
      'narrator',
      'The riders wade the ford. Smith keeps the time by his watch. Marshall and Yates push on ahead of the rest.',
      'neutral',
      { attested: BUCK },
    ),
    l('tuneam', 'That is not fair.', 'angry', { attested: BUCK }),
    l(
      'narrator',
      'One of the three says his shoes are not fit for the road. The deposition does not say which.',
      'neutral',
      { attested: BUCK },
    ),
  ],
  'd-leave': [
    l(
      'narrator',
      'On the north bank Tuneam and Tom stop. Jennings writes that the observers left the walking party in protest when it reached the river and started to cross it.',
      'neutral',
      { attested: JENNINGS },
    ),
    l('tuneam', 'Badly cheated.', 'angry', { attested: BUCK }),
    l('tom', 'Badly cheated.', 'angry', { attested: BUCK }),
    l('narrator', 'Combush stays with the walkers.', 'neutral'),
  ],
  'd-n2-turn': [l('narrator', 'You turn back with Tuneam and Tom.', 'neutral')],
  'd-n2-keep': [
    l(
      'narrator',
      'You stay with the walkers and Combush, and follow the party north along the marked path.',
      'neutral',
    ),
  ],
  'd-n2-challenge': [
    l('player', 'This is not the walk we were told of.', 'angry', { to: 'smith' }),
    l(
      'narrator',
      'Smith\'s party takes note of you. No source records anyone challenging them that day. In 1735, as Teedyuscung told it in 1762, James Logan warned the Lenape that trouble about the land would make "the big Trees and Logs, and great Rocks and Stones tumble down into our Road."',
      'neutral',
      { attested: JENNINGS },
    ),
  ],
  'd-n2-hesitate': [
    l(
      'narrator',
      'You stand on the bank. Tuneam and Tom go on without you, and you follow them home.',
      'neutral',
    ),
  ],
  'd-keep-end': [
    l(
      'narrator',
      'Late in the afternoon, as Marshall hurries to catch up with Yates, Combush calls to him.',
      'neutral',
      { attested: BUCK },
    ),
    l('combush', 'Walk fair.', 'angry', { attested: BUCK }),
    l('narrator', 'You go no farther. The road home is long and the light is going.', 'neutral'),
  ],
  'd-elder': [
    l('elder-path', 'My feet are slow today. Walk with me and I will keep up.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-elder-home': [l('elder-path', 'This one walked with me the whole way.', 'warm')],

  // --- The fire at dusk ---
  'd-home': [
    l('kin-1', 'You are here before dark. Sit by the fire.', 'warm', { to: 'player' }),
    l('kin-2', 'The council is gathered. They are waiting to hear you.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-second-hand': [
    l(
      'narrator',
      'Toward evening Tuneam and Tom come in from the road. No source says where they went or when they came home.',
      'neutral',
    ),
    l('tuneam-t', 'Badly cheated.', 'angry', { attested: BUCK }),
    l('tom-t', 'Badly cheated.', 'angry', { attested: BUCK }),
    l(
      'narrator',
      'That is all this account holds from them: two words as one man heard them. You did not see the walk.',
      'sad',
    ),
  ],
  'd-n3-council-w': [
    l(
      'player',
      'They did not walk the river path. They ran, and the sheriff kept the time. Tuneam said it was not fair, and he and Tom said they were cheated, and they left.',
      'determined',
    ),
  ],
  'd-n3-council-s': [
    l(
      'player',
      'I did not see the walk. Tuneam and Tom came home and said they were badly cheated, and I tell you only that.',
      'sad',
    ),
  ],
  'd-n3-colony': [
    l('player', 'I will take it to someone who can put it before the colony.', 'determined'),
    l(
      'narrator',
      'Nutimus and others wrote to Jeremiah Langhorne of the colony on 21 November 1740. The Walk stood.',
      'neutral',
      { attested: JENNINGS },
    ),
  ],
  'd-n3-between': [
    l(
      'player',
      'I will take it to the Six Nations leaders, who may speak to the governor.',
      'determined',
    ),
  ],
  'd-n3-hesitate': [
    l(
      'narrator',
      'The fire burns low while you decide. At last you stand before the council.',
      'neutral',
    ),
  ],

  // --- Cards and endings ---
  'd-walkcard': [
    l(
      'narrator',
      'The walk lasted eighteen hours over two days. It ended near the Pocono mountain at about two on the afternoon of the 20th.',
      'neutral',
      { attested: BUCK },
    ),
    l(
      'narrator',
      'Edward Marshall finished. James Yates gave out about half an hour before the end, and Solomon Jennings gave up on the first morning.',
      'neutral',
      { attested: BUCK },
    ),
    l(
      'narrator',
      'One surveyor swore to "not more than fifty-five" miles. A historian puts it at about sixty-six and a half. The Delaware Tribe of Indians says only one walker finished.',
      'neutral',
      { attested: DT_SHEET },
    ),
  ],
  'd-morning': [
    l(
      'narrator',
      'The morning of the 20th is "dull and rainy." The surveyors ask the sachem Lappawinsoe for more observers.',
      'neutral',
      { attested: BUCK },
    ),
    l(
      'narrator',
      'As Marshall recalled in 1757, Lappawinsoe answered that Penn\'s side had "all the best of the land and they might go to the devil," and sent no more.',
      'neutral',
      { attested: BUCK },
    ),
    l(
      'narrator',
      'The colonial record, as the Delaware Tribe of Indians prints it, has him say the runners "should have walkt along by the River Delaware or the next Indian path to it."',
      'neutral',
      { attested: DT_SHEET },
    ),
  ],
  'd-between': [
    l(
      'narrator',
      "In July 1742, at Philadelphia, with Pennsylvania's governor and council in the room, the Onondaga speaker Canassatego told the Lenape of the Forks to leave their land.",
      'neutral',
      { attested: TREATY_1742 },
    ),
    l(
      'narrator',
      'Conrad Weiser interpreted into English and Cornelius Spring into Lenape. William Buck believed the Six Nations leaders were not consulted in 1737. In 1742 they sided with Pennsylvania.',
      'neutral',
      { attested: BUCK },
    ),
  ],
  'd-colony': [
    l(
      'narrator',
      'Thomas Penn wrote to his brothers on 11 October 1737 that the walk "takes in as much ground as any person here ever expected."',
      'neutral',
      { attested: BUCK },
    ),
    l(
      'narrator',
      'The Lenape complaint was heard and kept on file. The minutes of the August council were later edited, Jennings argues, and the land stayed taken.',
      'neutral',
      { attested: JENNINGS },
    ),
  ],
  'd-end': [
    l(
      'narrator',
      'The Delaware Tribe of Indians says the Penns acquired "1200 square miles of Lenape land in Pennsylvania, an area about the size of Rhode Island." The Delaware Nation says "a little over a million acres in total."',
      'neutral',
      { attested: DT_SHEET },
    ),
    l(
      'narrator',
      'The Delaware Tribe of Indians says, "The Lenape were given place after place." Its own culture page puts the Walk in one sentence: "But instead of walking the whites ran, and got a huge piece of land."',
      'neutral',
      { attested: DT_FAQ },
    ),
    l(
      'narrator',
      "In 2006 a federal court held that the Walking Purchase extinguished the Delaware Nation's aboriginal rights to 315 acres called Tatamy's Place, calling its history \"yet another sad example of our forefathers' interactions with the Indian nations.\"",
      'neutral',
      { attested: CA3 },
    ),
    l(
      'narrator',
      'The Delaware Tribe of Indians (Bartlesville, Oklahoma) and the Delaware Nation (Anadarko, Oklahoma) are federally recognized Lenape nations. They are here today. This mission follows their published pages; no nation was asked to review it, and it speaks for no one.',
      'neutral',
      { attested: DT_ABOUT },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

/**
 * The player: an invented young Lenape person, a witness and messenger, not a sachem, not a walker
 * and not a named person. `sex: 'choice'` because no source gives it. `side: 'native'` with no
 * `camp`: the player is nobody's target and carries nothing. The outfit is the provisional plain
 * build (registries-a1.ts), never a nation costume.
 */
const YOUNG_LENAPE: RoleDef = {
  title: 'A young Lenape person of a town near the Lehigh (invented)',
  sex: 'choice',
  side: 'native',
  outfit: 'lenape-plain',
  loadout: [],
};

// ---------------------------------------------------------------------------
// Map: location set 3 (the Pennsylvania forest kit), the Lehigh crop, 900 x 700 m (0.63 km2).
// `set-03-frontier-m1` is the Oriskany ravine (M16), so this crop is the next id; the level
// builder confirms the number. The river runs east-west at z = 0 and the ford is at (0, 0). The
// town is on the north bank in the west; the walkers come up from the south edge and go on north
// past the blazed trees. All G.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-town', -230, -110, 42, 'A town near the Lehigh'),
  circle('z-fire', -238, -98, 9, 'The fire'),
  circle('z-mid', -105, -70, 30),
  circle('z-ford', 0, -45, 22, 'The ford'),
  circle('z-south', 0, 48, 18),
  circle('z-north', 78, -195, 26, 'The marked path north'),
];

const markers: MarkerDef[] = [
  marker('m-ford', 'The ford', v(0, -45)),
  marker('m-fire', 'The fire', v(-238, -98)),
  marker('m-blaze', 'Marked trees', v(42, -108)),
  { ...marker('m-neighbour', 'A neighbour', v(-215, -125)), side: 'friend' },
  { ...marker('m-elder', 'An old man on the path', v(-120, -70)), side: 'friend' },
  marker('m-north', 'The marked path north', v(78, -195), false),
];

const paths: PathDef[] = [
  // The walkers and riders come up from the south edge and wait at the south bank.
  path('p-in', [v(30, 340), v(24, 230), v(8, 120), v(0, 48)]),
  // Then across the ford and on north along the blazed line.
  path('p-across', [
    v(0, 48),
    v(0, 0),
    v(0, -45),
    v(45, -112),
    v(78, -195),
    v(105, -270),
    v(130, -335),
  ]),
];

// ---------------------------------------------------------------------------
// Cast. The observers are named for what the depositions say and speak only attested lines. The
// Penn side is silent. The townspeople are invented and plain.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'elder-a',
    name: 'An elder of the town',
    character: 'lenape-woman',
    side: 'native',
    spawn: at(-244, -112, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'neighbour',
    name: 'A neighbour',
    character: 'lenape-man',
    side: 'native',
    spawn: at(-215, -128, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'kin-1',
    name: 'Your mother or aunt',
    character: 'lenape-woman',
    side: 'native',
    spawn: at(-241, -96, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'kin-2',
    name: 'Your father or uncle',
    character: 'lenape-man',
    side: 'native',
    spawn: at(-235, -95, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'elder-path',
    name: 'An old man of the town',
    character: 'lenape-man',
    side: 'native',
    spawn: at(-120, -74, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'combush',
    name: 'John Combush',
    character: 'lenape-man',
    side: 'native',
    spawn: at(26, 336, 0),
    behavior: 'follow:g-walkers',
    essential: true,
    historicalFigure: 'combush-john',
    initial: false,
  },
  {
    id: 'tuneam',
    name: 'Joe Tuneam (Neepaheilomon)',
    character: 'lenape-man',
    side: 'native',
    spawn: at(34, 336, 0),
    behavior: 'follow:g-walkers',
    essential: true,
    historicalFigure: 'tuneam-joe',
    initial: false,
  },
  {
    id: 'tom',
    name: 'Tom',
    character: 'lenape-man',
    side: 'native',
    spawn: at(30, 342, 0),
    behavior: 'follow:g-walkers',
    essential: true,
    historicalFigure: 'tom-observer',
    initial: false,
  },
  {
    // The same two men, back at the town in the evening of the second-hand route.
    id: 'tuneam-t',
    name: 'Joe Tuneam (Neepaheilomon)',
    character: 'lenape-man',
    side: 'native',
    spawn: at(-205, -92, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'tuneam-joe',
    initial: false,
  },
  {
    id: 'tom-t',
    name: 'Tom',
    character: 'lenape-man',
    side: 'native',
    spawn: at(-208, -86, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'tom-observer',
    initial: false,
  },
  {
    // The sheriff keeps the time by his watch (Buck). He is silent; no Penn-side line is invented.
    id: 'smith',
    name: 'Timothy Smith, sheriff of Bucks County',
    character: 'civilian-gentleman',
    side: 'civilian',
    spawn: at(36, 330, 0),
    behavior: 'ride:p-in',
    mount: 'horse-bay',
    essential: true,
    historicalFigure: 'smith-timothy',
    initial: false,
  },
];

const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-town',
    side: 'native',
    unit: 'People of the town (8 shown)',
    character: 'lenape-man',
    characters: ['lenape-man', 'lenape-woman', 'lenape-woman', 'lenape-man'],
    count: 8,
    formation: 'crowd',
    spawn: at(-228, -112, 0),
    behavior: 'crowd:z-town',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-council',
    side: 'native',
    unit: 'The council, gathered at the fire (6 shown)',
    character: 'lenape-man',
    characters: ['lenape-man', 'lenape-woman', 'lenape-man'],
    count: 6,
    formation: 'crowd',
    spawn: at(-250, -90, 90),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-walkers',
    side: 'civilian',
    unit: 'Edward Marshall and James Yates, the two walkers still on foot',
    character: 'civilian-farmer',
    count: 2,
    formation: 'column',
    spawn: at(28, 334, 0),
    behavior: 'column-march:p-in',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-riders',
    side: 'civilian',
    unit: 'Surveyors and riders on horseback, with the pack horses (6 shown)',
    character: 'civilian-gentleman',
    count: 6,
    formation: 'column',
    spawn: at(24, 345, 0),
    behavior: 'ride:p-in',
    mount: 'horse-bay',
    initial: false,
    npc: { ...CROWD_NPC },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shots are blockout positions. No drum, whoop, flute or music cue.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -40, y: 12, z: 120 }, lookAt: { x: 0, y: 2, z: 0 }, seconds: 14 },
  { from: { x: 60, y: 5, z: -20 }, lookAt: { x: 20, y: 3, z: 60 }, seconds: 14 },
  { from: { x: -200, y: 6, z: -70 }, lookAt: { x: -238, y: 3, z: -100 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-walk',
    dialogue: 'd-walkcard',
    shots: [
      { from: { x: 30, y: 8, z: -60 }, lookAt: { x: 60, y: 2, z: -140 }, seconds: 12 },
      { from: { x: 90, y: 14, z: -150 }, lookAt: { x: 105, y: 3, z: -270 }, seconds: 12 },
      { from: { x: 70, y: 30, z: -60 }, lookAt: { x: 120, y: 0, z: -300 }, seconds: 12 },
    ],
  },
  {
    id: 'c-morning',
    dialogue: 'd-morning',
    cues: [{ at: 1, sound: 'snd-rain-light' }],
    shots: [
      { from: { x: -190, y: 5, z: -90 }, lookAt: { x: -238, y: 2, z: -100 }, seconds: 12 },
      { from: { x: -150, y: 10, z: -130 }, lookAt: { x: -230, y: 3, z: -105 }, seconds: 12 },
      { from: { x: -260, y: 18, z: -60 }, lookAt: { x: -230, y: 0, z: -110 }, seconds: 12 },
    ],
  },
  {
    id: 'c-between',
    dialogue: 'd-between',
    shots: [
      { from: { x: -190, y: 5, z: -90 }, lookAt: { x: -238, y: 2, z: -100 }, seconds: 12 },
      { from: { x: -260, y: 10, z: -130 }, lookAt: { x: -230, y: 2, z: -100 }, seconds: 12 },
    ],
  },
  {
    id: 'c-colony',
    dialogue: 'd-colony',
    shots: [
      { from: { x: -190, y: 5, z: -90 }, lookAt: { x: -238, y: 2, z: -100 }, seconds: 12 },
      { from: { x: -260, y: 10, z: -130 }, lookAt: { x: -230, y: 2, z: -100 }, seconds: 12 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: -120, y: 14, z: -40 }, lookAt: { x: -230, y: 2, z: -110 }, seconds: 16 },
      { from: { x: -40, y: 10, z: 20 }, lookAt: { x: 0, y: 1, z: 0 }, seconds: 16 },
      { from: { x: 70, y: 30, z: -90 }, lookAt: { x: 0, y: 0, z: 0 }, seconds: 16 },
      { from: { x: -250, y: 20, z: -140 }, lookAt: { x: -235, y: 2, z: -100 }, seconds: 16 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives: three primary, three optional. No distance, speed or acreage anywhere.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-ford',
    text: 'Reach the ford and meet the observers before the party crosses.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-ford',
    completeWhen: flag('at-ford'),
  },
  {
    id: 'o-account',
    text: 'Stay with what you see and hear, so that your account is faithful.',
    kind: 'primary',
    initiallyActive: true,
    completeWhen: flag('witnessed'),
    failWhen: flag('second-hand'),
  },
  {
    id: 'o-home',
    text: 'Be at the fire with your family by nightfall.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-fire',
    completeWhen: flag('home'),
  },
  {
    id: 'o-blaze',
    text: 'Find the trees the surveyor blazed in 1735.',
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-blaze',
    completeWhen: flag('blaze-seen'),
  },
  {
    id: 'o-neighbour',
    text: 'Hear from a neighbour what is said of the August council.',
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-neighbour',
    completeWhen: flag('neighbour-heard'),
  },
  {
    id: 'o-elder',
    text: 'Look after an old man on the path home.',
    kind: 'optional',
    marker: 'm-elder',
    completeWhen: flag('elder-home'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes. `historical` marks the best-supported reading, never a recorded act: no source
// records what a Lenape townsperson did that day, and the History Notes say so for each node
// (the coordinator's rule for the campaign). Nothing here changes anything outside M1.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-ford',
    prompt: 'The party has come down to the south bank. The three observers are with it.',
    speaker: 'narrator',
    options: [
      {
        id: 'beside',
        label: 'Go down and walk beside the observers',
        detail: 'The record of the walk will be yours.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You walked down to the ford beside the observers.',
        do: [say('d-n1-beside'), setFlag('n1-done')],
      },
      {
        id: 'watch',
        label: 'Watch from the river path',
        detail: 'You will see the crossing and hear little of it.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You watched the crossing from the river path.',
        do: [say('d-n1-watch'), setFlag('n1-done')],
      },
      {
        id: 'town',
        label: 'Go back to the town and hear it there',
        detail: 'A weaker account. The grade is capped at B.',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You went back to the town and heard the day second-hand.',
        do: [say('d-n1-town'), setFlag('second-hand'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You stood on the bank until the party was in the water.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-cross',
    prompt: 'The party is over the river. Tuneam and Tom are turning back, and Combush is staying.',
    speaker: 'narrator',
    options: [
      {
        id: 'turn',
        label: 'Turn back with Tuneam and Tom',
        detail: 'Both accounts have them leaving that afternoon.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You turned back with Tuneam and Tom.',
        do: [say('d-n2-turn'), setFlag('turned'), setFlag('heading-back'), setFlag('n2-done')],
      },
      {
        id: 'keep',
        label: 'Keep with the walkers a while longer',
        detail: 'A fuller record, a long road home, and less trust.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You kept with the walkers and went home late.',
        do: [say('d-n2-keep'), setFlag('kept'), setFlag('n2-done')],
      },
      {
        id: 'challenge',
        label: "Challenge the sheriff's party",
        detail: 'Ends the mission. No violence, and no source for it.',
        tone: 'dark',
        gradeWeight: -1,
        summary: "You spoke against the walk to the sheriff's party.",
        do: [say('d-n2-challenge'), setFlag('challenged')],
      },
    ],
    hesitate: {
      summary: 'You stood on the bank, then followed the observers home.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('turned'), setFlag('heading-back'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-account',
    prompt: 'The council is gathered at the fire. What do you do with your account?',
    speaker: 'narrator',
    options: [
      {
        id: 'council',
        label: 'Give it to the council',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You gave your account to the town council.',
        do: [setFlag('n3-council'), setFlag('n3-done')],
      },
      {
        id: 'colony',
        label: 'Carry it to someone who can put it before the colony',
        detail: 'Lenape leaders did write to the colony. It changed nothing.',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.25,
        summary: 'You carried your account toward the colony.',
        do: [say('d-n3-colony'), setFlag('n3-colony'), setFlag('n3-done')],
      },
      {
        id: 'between',
        label: 'Carry it to a Six Nations leader',
        detail: 'A hard choice with a cost. The record shows what came of it.',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: 'You carried your account to a Six Nations leader.',
        do: [say('d-n3-between'), setFlag('n3-between'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You stood at the fire until the council asked you to speak.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-council'), setFlag('n3-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order. A cutscene or card is a hold: the mission clock stops and the rest
// of the list waits, so timers that follow a cutscene start after it.
// ---------------------------------------------------------------------------

const END_CARDS = (...cards: string[]): Action[] => [
  env(19, 20, 'overcast'),
  cutscene('c-morning'),
  ...cards.map(cutscene),
  cutscene('c-end'),
];

const triggers: MissionDef['triggers'] = [
  {
    id: 'tr-start',
    when: objective('o-ford', 'active'),
    do: [checkpoint('cp-town'), sound('snd-woods-day'), say('d-start')],
  },
  {
    id: 'tr-neighbour',
    when: interact('m-neighbour'),
    do: [say('d-neighbour'), setFlag('neighbour-heard')],
  },
  { id: 'tr-blaze', when: interact('m-blaze'), do: [say('d-blaze'), setFlag('blaze-seen')] },
  // The party comes up from the south when the player is half way to the ford.
  {
    id: 'tr-mid',
    when: inZone('z-mid'),
    do: [
      spawn('g-walkers'),
      spawn('g-riders'),
      spawnActor('smith'),
      spawnActor('combush'),
      spawnActor('tuneam'),
      spawnActor('tom'),
      sound('snd-horses-ford', 'm-ford'),
    ],
  },
  {
    id: 'tr-arrive',
    when: inZone('z-south', 'g-walkers'),
    do: [setFlag('arrived'), startTimer('t-wait', 90)],
  },
  {
    id: 'tr-ford',
    when: all(flag('arrived'), inZone('z-ford')),
    do: [
      setFlag('at-ford'),
      checkpoint('cp-ford'),
      sound('snd-ford-water', 'm-ford'),
      say('d-party'),
    ],
  },
  { id: 'tr-n1', when: done('d-party'), do: [startChoice('n-ford')] },
  // --- The witness route: the crossing, the card, the leaving ---
  {
    id: 'tr-cross',
    when: all(flag('n1-done'), not(flag('second-hand'))),
    do: [
      behave('g-walkers', 'column-march:p-across'),
      behave('g-riders', 'ride:p-across'),
      behave('smith', 'ride:p-across'),
      sound('snd-ford-water', 'm-ford'),
      say('d-crossing'),
      startTimer('t-over', 8),
    ],
  },
  {
    id: 'tr-walkcard',
    when: all(timer('t-over'), done('d-crossing')),
    do: [cutscene('c-walk'), env(13.8, 4), startTimer('t-leave', 3)],
  },
  {
    id: 'tr-leave',
    when: timer('t-leave'),
    do: [say('d-leave'), behave('tuneam', 'goto:z-town'), behave('tom', 'goto:z-town')],
  },
  { id: 'tr-witnessed', when: done('d-leave'), do: [setFlag('witnessed')] },
  { id: 'tr-n2', when: done('d-leave'), do: [startChoice('n-cross')] },
  // The player turns back (or hesitates). The sky darkens slowly toward dusk.
  {
    id: 'tr-back',
    when: flag('heading-back'),
    do: [
      env(17.7, 300),
      spawnActor('elder-path'),
      show('m-elder'),
      objectiveOn('o-elder'),
      setFlag('can-home'),
      checkpoint('cp-back'),
    ],
  },
  {
    id: 'tr-dusk-turn',
    when: all(flag('heading-back'), flag('turned')),
    do: [startTimer('t-dusk', 330)],
  },
  // Keeping with the walkers: a long way north, then home.
  {
    id: 'tr-keep',
    when: flag('kept'),
    do: [env(16.4, 10), sound('snd-woods-day'), show('m-north')],
  },
  {
    id: 'tr-keep-end',
    when: all(flag('kept'), inZone('z-north')),
    do: [say('d-keep-end'), setFlag('heading-back'), startTimer('t-dusk', 360)],
  },
  // --- Second-hand route: back to the town, the two men come home at evening ---
  {
    id: 'tr-sh',
    when: flag('second-hand'),
    do: [
      despawn('g-walkers'),
      despawn('g-riders'),
      despawnActor('smith'),
      despawnActor('combush'),
      despawnActor('tuneam'),
      despawnActor('tom'),
      env(17.7, 240),
      setFlag('can-home'),
      startTimer('t-dusk', 300),
      checkpoint('cp-back'),
    ],
  },
  // The old man on the path.
  {
    id: 'tr-elder',
    when: interact('m-elder'),
    do: [
      hide('m-elder'),
      behave('elder-path', 'follow:player'),
      say('d-elder'),
      setFlag('elder-met'),
    ],
  },
  {
    id: 'tr-elder-home',
    when: all(flag('elder-met'), inZone('z-town', 'elder-path')),
    do: [setFlag('elder-home'), say('d-elder-home')],
  },
  // --- The fire at dusk ---
  {
    id: 'tr-home',
    when: all(flag('can-home'), inZone('z-fire')),
    do: [
      setFlag('home'),
      spawn('g-council'),
      sound('snd-woods-evening'),
      checkpoint('cp-fire'),
      say('d-home'),
    ],
  },
  {
    id: 'tr-sh-lines',
    when: all(done('d-home'), flag('second-hand')),
    do: [spawnActor('tuneam-t'), spawnActor('tom-t'), say('d-second-hand')],
  },
  {
    id: 'tr-n3-w',
    when: all(done('d-home'), not(flag('second-hand'))),
    do: [startChoice('n-account')],
  },
  { id: 'tr-n3-s', when: done('d-second-hand'), do: [startChoice('n-account')] },
  // The council's hearing, said in the player's own (invented) words.
  {
    id: 'tr-say-w',
    when: all(flag('n3-council'), not(flag('second-hand'))),
    do: [say('d-n3-council-w')],
  },
  {
    id: 'tr-say-s',
    when: all(flag('n3-council'), flag('second-hand')),
    do: [say('d-n3-council-s')],
  },
  // --- Endings ---
  {
    id: 'tr-end-council',
    when: done('d-n3-council-w'),
    do: [...END_CARDS(), end('o-pass-council')],
  },
  { id: 'tr-end-second', when: done('d-n3-council-s'), do: [...END_CARDS(), end('o-pass-second')] },
  {
    id: 'tr-end-between',
    when: done('d-n3-between'),
    do: [...END_CARDS('c-between'), end('o-pass-between')],
  },
  {
    id: 'tr-end-colony',
    when: done('d-n3-colony'),
    do: [...END_CARDS('c-colony'), end('o-pass-heard')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'In August 1737 four Lenape sachems were shown a draft deed and a map at Philadelphia and confirmed land "as far as a man can go in one-day-and-a-half." On 19 September by the English calendar (30 September by ours) Edward Marshall, James Yates and Solomon Jennings set out from Wrightstown at six, with Sheriff Timothy Smith keeping time. Three young Lenape men, John Combush, Neepaheilomon (Joe Tuneam) and Tom, went to see it fairly done. The Delaware Tribe of Indians says the Penns falsely represented the draft as a contract; the Delaware Nation calls it a land grab scheme.';

const DRAMATIZED: string[] = [
  'The player, the town, the elder, the neighbour, the family and the council, and every line they speak, are invented. Only the walk, the deed, the three young men and the sentences marked as recorded are from the record.',
];

const LIMITS: string[] = [
  "The calendar. The record dates the walk Old Style: 19 September 1737 is 30 September by our calendar. The date field uses the record's date. Sunrise was about six and sunset about 17:55 (computed); the weather on the first day is not recorded, so the game shows it dry.",
  'The deed. The Delaware Tribe of Indians says the Penns "falsely represented an old, incomplete, unsigned draft of a deed as a legal contract"; the Delaware Nation calls it "a land grab scheme" and an "illegitimate treaty." William Buck judged the paper a crude forgery in 1886. Francis Jennings reads it as an unconsummated draft, and says the "draught" shown to the sachems had its labels switched so that what looked like Tohickon Creek was marked "West Branch River Delaware." These readings differ and the game takes none as settled. The 1686 deed itself was not opened, and the Third Circuit\'s "forgery" is the Nation\'s allegation in a recital, not a finding.',
  'The three observers. John Combush, Neepaheilomon (called Joe Tuneam) and Tom were named by the sachems to see the land fairly walked over (James Steel\'s letter of 27 August 1737, in Buck). Every line they speak is a sentence from a deposition of 1757, taken twenty years later by men on the Penn side for an inquiry into the Penns\' conduct and printed by Buck, whose book argues a case. Each sentence is one man\'s hearing, put into speech by the game: "that it was not fair" (John Heider heard Tuneam cry it out, near the start of the walk, not at the ford); "that he must walk fair" (Combush to Marshall, an afternoon of the first day, said in the game on the northern path); "badly cheated" (Tuneam and Tom, in Buck\'s account, as they left). The record gives no place for the departure; Jennings puts it where the party reached the river and began to cross, and Buck has the two leave several hours before sunset. The game stages both at the ford. Whether they were observers or also walkers is disputed; the game follows Steel\'s letter. Captain Harrison of Pokopoghcunk is not shown.',
  "Who is invented. The player, the town, the elder, the neighbour, the family, the old man on the path and the council, and every line they speak, are invented, as is every sentence of the player's. They are kept plain on purpose: no source opened for this game says what a Lenape townsperson felt, said at home or decided that day. The neighbour's lines follow the Penn side's minutes of 24 August 1737 as Jennings prints them and nothing more.",
  "The town and dress. No source places a Lenape town at the ford, and no nation-run or other source opened describes the houses, dress, hair, food or work of Lenape people at the Lehigh in 1737. The Delaware Tribe of Indians' pages show early dress only. The town, the clothes and the elder's work are therefore plain, provisional builds with no ornament, paint, ceremony or language, and every placement is flagged. Buck's \"shoutings at a cantico\" at the camp is not staged.",
  "The Penn side is silent. Smith, Marshall, Yates, the surveyors and the riders speak no line; Smith's watch is documented, his speech is not. Marshall and Yates are shown on foot together, which Buck's account has at different times of the day, and the number of riders and horses is the game's.",
  "The walk's length. The depositions give eighteen hours over two days. Scull swore to \"not more than fifty-five\" miles, Eastburn's map says about sixty, and Buck's best estimate is about sixty-six and a half; the Delaware Tribe of Indians says only one walker finished and went fifty-five miles. The game gives a range and runs no clock against the walkers. The Tribe says the Penns acquired 1200 square miles; the Delaware Nation says a little over a million acres in total. Both are given and not reconciled.",
  'The Six Nations in 1737 and 1742. Buck believed Shikellamy, Sassoonan and Civility were "in no way consulted" in 1737; the Encyclopedia of Greater Philadelphia\'s essay on go-betweens gives Weiser and Shikellamy a part, and the sources disagree. In July 1742 Canassatego, with Pennsylvania\'s governor and council in the room, told the Lenape of the Forks to remove to Wyoming or Shamokin. Historians read his word "Women" as subordination or as a peacemaking role. The game quotes none of it and interprets none. No Haudenosaunee-run page on 1742 was opened.',
  'The aftermath. Thomas Penn wrote to his brothers on 11 October 1737. No war was declared and no eviction attempted at first (Jennings). Nutimus and others wrote to Jeremiah Langhorne on 21 November 1740 (Jennings\'s note). The Delaware Nation sued in 2004 for 315 acres at Tatamy\'s Place and lost: on 4 May 2006 the Third Circuit held that any aboriginal rights there "were extinguished by Thomas Penn via the Walking Purchase of 1737," and wrote that the place\'s history "is yet another sad example of our forefathers\' interactions with the Indian nations."',
  'What "historical" means in the choices. No source records what any Lenape townsperson did that day. The marked option at each node is the likeliest reading, not an act on record. At the ford, going down beside the observers is the likeliest way to keep a witness at the crossing, since the sachems sent observers to see it. At the turning, going home with Tuneam and Tom matches the record that the two left that day. At the fire, taking the account to the colony matches the record that Lenape leaders wrote to the colony afterward, which changed nothing. The game does not say any of these things happened.',
  "The one step the game adds. A challenge to the sheriff's party is the game's: no source records one. Logan's warning of 1735 is Teedyuscung's account of 1762. The game ends the run without violence.",
  "Present-day nations. The Delaware Tribe of Indians (Bartlesville, Oklahoma) and the Delaware Nation (Anadarko, Oklahoma) are named because their own published pages are this mission's Lenape sources. There are other Lenape communities and organizations, and the Lenape Nation of Pennsylvania and the Nanticoke Lenni-Lenape Tribal Nation pages were opened and say nothing of the Walk. The game takes no side among Lenape bodies and speaks for none. No nation was contacted and none reviewed this mission.",
  "What was re-read at data lock (10 December 2026). Read again: the Delaware Tribe of Indians' sheet and About page and Culture FAQ, the Delaware Nation's history page, the Third Circuit opinion (filed 4 May 2006), Jennings (Teedyuscung and Logan, the observers' protest, \"Tempers flared high,\" the 24 August minutes), and Buck's text for Tuneam's and Combush's words, \"badly cheated,\" \"dull and rainy,\" Lappawinsoe's words, Steel's letter, Furniss's shoes, Pettit's ford and the six o'clock start. Carried from the earlier research and not re-read: Scull's and Eastburn's distances, Buck's sixty-six and a half, Penn's letter of 11 October, the 1742 treaty text, the Encyclopedia of Greater Philadelphia and the Hayburn essay.",
];

const SOURCES: SourceRef[] = [
  BUCK,
  DT_SHEET,
  DT_ABOUT,
  DT_FAQ,
  DN_HISTORY,
  JENNINGS,
  CA3,
  TREATY_1742,
];

export const M1: MissionDef = {
  schemaVersion: 3,
  id: 'a1-the-walk',
  act: 1,
  order: 1,
  title: 'The Walk',
  // The record's Old Style date; the label gives both.
  date: {
    start: '1737-09-19',
    end: '1737-09-20',
    label: 'September 19, 1737 (September 30 by our calendar)',
  },
  place: {
    name: "The Lehigh River, near Pettit's ford",
    region: 'Province of Pennsylvania',
    // A reference coordinate on the Lehigh below the later Bethlehem, not a survey point.
    lat: 40.6,
    lon: -75.37,
  },
  role: YOUNG_LENAPE,
  targetMinutes: [10, 12],
  map: {
    pack: 'set-03-frontier',
    terrain: 'set-03-frontier-m2',
    sizeMeters: [900, 700],
    spawn: at(-262, -106, 90),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 11.4, weather: 'clear', season: 'autumn' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  actors,
  groups,
  dialogue: splitCaptions(dialogue),
  cutscenes,
  objectives,
  choices,
  triggers,
  failConditions: [
    {
      id: 'fc-late',
      when: all(timer('t-wait'), not(flag('at-ford'))),
      outcome: 'o-fail-lost',
      message:
        'The party crossed the river before you reached the ford, and your account is lost. No source says that anyone was sent late; in this game, it ends the run.',
    },
    {
      id: 'fc-dark',
      when: all(timer('t-dusk'), not(flag('home'))),
      outcome: 'o-fail-lost',
      message:
        'The light failed before you reached the fire, and the council met without your account.',
    },
    {
      id: 'fc-threat',
      when: flag('challenged'),
      outcome: 'o-fail-threat',
      message:
        "You spoke against the walk to the sheriff's party. No source records anyone doing so; the game takes James Logan's warning of 1735 as the model and ends the run with no violence.",
    },
  ],
  checkpoints: [
    { id: 'cp-town', label: 'The town, midday' },
    { id: 'cp-ford', label: 'The ford' },
    { id: 'cp-back', label: 'The path home' },
    { id: 'cp-fire', label: 'The fire at dusk' },
  ],
  outcomes: [
    {
      id: 'o-pass-council',
      kind: 'pass',
      title: 'What You Saw',
      summary:
        'You stayed with what you saw and heard, and your account reached the council before dark. The land stayed taken.',
    },
    {
      id: 'o-pass-second',
      kind: 'pass',
      title: 'Second-Hand',
      summary:
        'You heard the day from others and told it to the council. Most of the record of this walk was written by the Penn side.',
      gradeCap: 'B',
    },
    {
      id: 'o-pass-between',
      kind: 'pass',
      title: 'The Wrong Door',
      summary:
        'You carried your account to a Six Nations leader. In 1742 the Six Nations chiefs sided with Pennsylvania, and the Lenape of the Forks were told to leave.',
      gradeCap: 'B',
    },
    {
      id: 'o-fail-lost',
      kind: 'fail',
      title: 'Lost Account',
      summary:
        'The light, or the ford, was gone before your account was. Nobody at the fire heard it.',
    },
    {
      id: 'o-fail-threat',
      kind: 'fail',
      title: 'A Warning',
      summary:
        "You spoke against the walk to the sheriff's party. No source records anyone doing so.",
    },
    {
      id: 'o-pass-heard',
      kind: 'pass',
      title: 'Heard, and Nothing Changes',
      summary: 'Your account went to the colony and was kept on file. Nothing was restored.',
      gradeCap: 'B',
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
