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
 * M3, The Road South (October 1753, the Waggon-Road from Pennsylvania to a claim in the Shenandoah
 * Valley). Source of truth for the beats, numbers and wording is docs/missions/m03-road-south.md; the
 * dialogue ids below (d-intro, d-road ...) are the script's ids. Rulings: ADR 0011 (D-18 the hero
 * appears in Act I only), ADR 0022 and ADR 0024 (D-52 the Native beat is a passing Haudenosaunee
 * party shown as an NPC card, a conduct choice with no consequence for the claim, the 1744 Lancaster
 * sentences as attributed captions and the hunting party cut; the hero's term is four years and the
 * last year is released early, a flagged game device; the road is "the Waggon-Road" in play; the
 * route crosses at Harris's Ferry and passes Carlisle, both told as cards; the land terms follow
 * Hite and Borden), Tier B for the party (`docs/research/native-nations.md` 2.1 to 2.5, no outreach,
 * no claim of review).
 *
 * One map, one role. The role is the same invented young Ulster Scots-Irish person as M2, of either
 * sex, unarmed. The map is a creek window of the Valley on location set 3: the road runs north to
 * south along x = 0, a ford crosses it at z = -210, a store stands at z = -110 (the game's), a camp
 * lies at a spring east of the road at (60, 20) and the claim is the south end. Coordinates are
 * map-local metres, origin at the crop centre, +x east, +z south (-z north), heading 0 = north,
 * clockwise. Every position is a blockout value (G); the diary names no ford, and no source gives a
 * store, a price or a tavern on this road in 1753.
 *
 * Words. Only the lines marked `attested` are quoted: the Moravian diary of 1753 (Fries's
 * abridgement), the Lancaster treaty text of 1744 (Gachradodow's request for the road and for food,
 * Weiser interpreting) and Virginia Places on the Hite and Borden grants. Every spoken line of the
 * player, the family, the keeper, the Moravian leader and the agent is invented, plain, and said so
 * in the History Notes. The Haudenosaunee party speaks no line at all.
 *
 * `historical` marks the likeliest reading where no source records what a settler did (the
 * coordinator's rule, 2026-12-10), never a recorded act; each node's note is in the History Notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014). Listed in ./unreleased.ts and covered by
 * tests/unit/mission-data-m03.test.ts.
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
const hide = (id: string): Action => ({ do: 'hideMarker', marker: id });
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const card = (label: string, place: string, text: string, seconds = 5): Action => ({
  do: 'showCard',
  card: {
    date: { start: '1753-10-13', label },
    place: { name: place, region: 'The Waggon-Road' },
  },
  text,
  seconds,
});

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10;
// the History Notes limits say what was re-read and what was carried from the earlier research)
// ---------------------------------------------------------------------------

const FRIES: SourceRef = {
  title:
    'Adelaide L. Fries, ed., Records of the Moravians in North Carolina, vol. 1 (1922), the journey of 1753',
  url: 'https://archive.org/details/recordsofthemora01frie',
};
const LANCASTER: SourceRef = {
  title:
    'A Treaty Held at the Town of Lancaster (1744), in Indian Treaties Printed by Benjamin Franklin (Van Doren and Boyd, 1938), University of Nebraska early treaties portal',
  url: 'https://treatiesportal.unl.edu/earlytreaties/treaty.00003.html',
};
const VP_HITE: SourceRef = {
  title: 'Virginia Places, The Van Meter and Hite Grants',
  url: 'https://virginiaplaces.org/settleland/hite.html',
};
const VP_BORDEN: SourceRef = {
  title: 'Virginia Places, Borden Grant (the Irish Tract)',
  url: 'https://virginiaplaces.org/settleland/borden.html',
};
const CRAWFORD: SourceRef = {
  title:
    "B. Scott Crawford, A Frontier of Fear: Terrorism and Social Tension along Virginia's Western Waters, 1742 to 1775, West Virginia History 2:2 (2008)",
  url: 'https://textbooks.lib.wvu.edu/wvhistory/files/html/01_wv_history_reader_crawford/',
};
const BERKEBILE: SourceRef = {
  title: "Don H. Berkebile, Conestoga Wagons in Braddock's Campaign, 1755 (Smithsonian, 1959)",
  url: 'https://gutenberg.org/cache/epub/29653/pg29653-images.html',
};
const NPS_VALLEY: SourceRef = {
  title: 'National Park Service, Cedar Creek and Belle Grove, A Vital Valley Route',
  url: 'https://www.nps.gov/articles/000/a-vital-valley-route.htm',
};
const ONONDAGA: SourceRef = {
  title: 'Onondaga Nation, official website',
  url: 'https://www.onondaganation.org/',
};
const ONEIDA: SourceRef = {
  title: 'Oneida Indian Nation, official website',
  url: 'https://www.oneidaindiannation.org/',
};
const SENECA: SourceRef = {
  title: 'Seneca Nation of Indians, official website',
  url: 'https://sni.org/',
};
const CAYUGA: SourceRef = {
  title: 'Cayuga Nation, official website',
  url: 'https://www.cayuganation-nsn.gov',
};
const CONFEDERACY: SourceRef = {
  title: 'Haudenosaunee Confederacy, official website',
  url: 'https://www.haudenosauneeconfederacy.com/',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; `to` names the listener (ADR 0023). Durations are the engine's own
// formula (captionDurationMs). Only the lines marked `attested` are quoted.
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
      'October 1753. Your four years of service are over. A wagon, seed corn and about two weeks of road lie between you and a claim in the Shenandoah Valley, before the snow.',
      'neutral',
    ),
    l(
      'narrator',
      "In this game your master has let the last year go early. That is the game's device: a term bought in 1750 would run to 1754, and no source says it happened.",
      'neutral',
    ),
    l(
      'narrator',
      'The road is "the Waggon-Road" in a treaty of 1744, and it followed paths that Native people used first. You, your family and your wagon are made up.',
      'neutral',
      { attested: LANCASTER },
    ),
  ],

  // --- The road: cards and the diary ---
  'd-road': [
    l(
      'narrator',
      'A company of Moravian men on the same road that October wrote that they had "constantly to push the wagon, or hold it back by ropes."',
      'neutral',
      { attested: FRIES },
    ),
    l(
      'mother',
      'It is a poor road, but it is ours. Keep the team steady and we will be at the creek by midday.',
      'determined',
      { to: 'player' },
    ),
  ],

  // --- The ford ---
  'd-ford': [
    l(
      'narrator',
      "The creek runs low and clear over stones, and there is no bridge. A wagon must wade it. The depth is the game's: no source gives the depth of any ford on this road.",
      'neutral',
    ),
    l('brother', 'The water looks shallow enough. Why do we wait?', 'neutral', { to: 'player' }),
  ],
  'd-n1-scout': [
    l('player', 'Hold the team. I will walk it first.', 'determined', { to: 'brother' }),
    l(
      'narrator',
      'You wade the ford on foot, find the firm gravel and lead the team over with the load kept dry.',
      'neutral',
    ),
  ],
  'd-n1-cross': [
    l(
      'narrator',
      'You drive the team in at once. The water comes over the axle, and you lose an hour drying the seed corn on the far bank.',
      'neutral',
    ),
  ],
  'd-n1-dusk': [
    l(
      'narrator',
      'You take the loaded wagon in as the light goes. A wheel drops into a hole, the load shifts, and the wagon goes over with the seed corn in the water. No source records a dusk crossing. The game ends the road here.',
      'afraid',
    ),
  ],
  'd-n1-hesitate': [
    l(
      'narrator',
      'You stand at the edge while the team shifts and snorts, then go in without looking.',
      'neutral',
    ),
  ],
  'd-help': [
    l(
      'narrator',
      "A family's cart has stuck in the middle of the ford. You put your shoulder to the wheel with theirs until it comes free.",
      'neutral',
    ),
    l('farmer', 'God speed you. There is little enough to spare on this road.', 'warm', {
      to: 'player',
    }),
  ],

  // --- The store ---
  'd-store': [
    l(
      'narrator',
      'A store stands where a track meets the road. No source gives a store, a keeper or a price on this road in 1753, so it is the game\'s. The Moravians of that October found that "one can buy little or nothing" from the Irish farmers.',
      'neutral',
      { attested: FRIES },
    ),
    l('keeper', 'Salt and iron I have. Cash, or work, or a note against your harvest.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-n2-need': [
    l('player', 'Salt and a spare linchpin, and I will pay in coin.', 'determined', {
      to: 'keeper',
    }),
    l(
      'narrator',
      'You pay cash for what the wagon needs and no more. The diary records cash and work, and no credit.',
      'neutral',
    ),
  ],
  'd-n2-none': [
    l(
      'narrator',
      'You buy nothing. You will go short of salt and iron on the claim, and make do.',
      'neutral',
    ),
  ],
  'd-n2-credit': [
    l(
      'keeper',
      'A note against the harvest, then. It will be due when the corn is in.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'You take the goods on a note. The diary records no credit on this road, and the game adds it as a device. The debt follows you to the claim.',
      'neutral',
    ),
  ],
  'd-n2-hesitate': [
    l(
      'narrator',
      'The keeper turns to another customer before you have spoken, and you leave with nothing.',
      'neutral',
    ),
  ],

  // --- The camp and the Moravians ---
  'd-camp': [
    l(
      'narrator',
      'By evening you reach a spring where a company of Moravian men has put up a tent. They are bound for North Carolina.',
      'neutral',
    ),
    l(
      'narrator',
      'Their diary says they had their wagon cut "three inches narrower," and twice had to "take off half our load" to climb a slippery hill.',
      'neutral',
      { attested: FRIES },
    ),
    l(
      'moravian',
      'We are bound for a tract the Brethren have bought. There is room at the fire, and we have bread.',
      'warm',
      { to: 'player' },
    ),
  ],
  'd-n3-share': [
    l('player', 'Sit with us, and tell us what the road is ahead.', 'warm', { to: 'moravian' }),
    l(
      'moravian',
      'Bad road and little to buy. Keep the load light on the hills, and your horses will thank you.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n3-alone': [
    l(
      'narrator',
      'You eat by your own wagon and keep your own counsel. You will set out at first light.',
      'neutral',
    ),
  ],
  'd-n3-lend': [
    l(
      'narrator',
      'You lend your axe and spade for the night, and take back a loaf in the morning.',
      'neutral',
    ),
  ],
  'd-n3-hesitate': [
    l(
      'narrator',
      'You stand at the edge of the firelight until the leader waves you in.',
      'neutral',
    ),
  ],

  // --- The passing party (D-52) ---
  'd-party-1': [
    l(
      'narrator',
      'Toward dusk a party of Haudenosaunee comes down the road on foot, going south. They stop at the edge of the camp, and say nothing.',
      'neutral',
    ),
    l(
      'narrator',
      'No source puts a party on this road in October 1753. The game does, and does not say which nation they belong to.',
      'neutral',
    ),
  ],
  'd-party-2': [
    l(
      'narrator',
      'In 1744, at Lancaster, Gachradodow, whom the Cayuga had chosen to speak for the Six Nations, answered Virginia about the road: "We desire that may be the Road which was last made (the Waggon-Road.)" Conrad Weiser interpreted.',
      'neutral',
      { attested: LANCASTER },
    ),
    l(
      'narrator',
      'He asked that "the Persons in Power may know that we are to have reasonable Victuals when we are in want."',
      'neutral',
      { attested: LANCASTER },
    ),
  ],
  'd-n4-share': [
    l('player', 'There is bread and meal. Take what you need.', 'warm'),
    l(
      'narrator',
      'You set bread and meal at the edge of the road and step back. The party takes it and goes on south. They do not speak, and the game gives them no words.',
      'neutral',
    ),
  ],
  'd-n4-pass': [
    l(
      'narrator',
      'You stand aside and let them go by. They do not stop, and nothing is said.',
      'neutral',
    ),
  ],
  'd-n4-refuse': [
    l(
      'narrator',
      'You keep your food to yourself. The party goes by without a word, and nothing more comes of it. Nobody draws a weapon.',
      'neutral',
    ),
  ],
  'd-n4-hesitate': [
    l('narrator', 'You hold the bread in your hands too long, and the party goes by.', 'neutral'),
  ],
  'd-night': [
    l(
      'narrator',
      'The party goes on south into the dark. In the morning the frost is on the wagon cover.',
      'neutral',
    ),
  ],

  // --- The claim ---
  'd-claim': [
    l(
      'narrator',
      "The next morning you come to the claim: a spring, a stand of oak, bottom land along a creek, and a man waiting with papers. He is a composite of Jost Hite and Benjamin Borden, and what he says is the game's.",
      'neutral',
    ),
    l(
      'agent',
      'Land is to be had here. Ask me what you will, before you put your name to anything.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-terms': [
    l(
      'narrator',
      'Hite charged "3 pounds/100 acres" and gave buyers a bond that his title would be defended. Lord Fairfax called such buyers "trespassing squatters."',
      'neutral',
      { attested: VP_HITE },
    ),
    l(
      'narrator',
      'Borden gave a settler who built a cabin 100 acres, and sold more at "50 shillings per hundred acres." He "promised land to one group of 18 families" and deeded four.',
      'neutral',
      { attested: VP_BORDEN },
    ),
  ],
  'd-n5-survey': [
    l('player', 'Show me the grant and the survey before I pay anything.', 'determined', {
      to: 'agent',
    }),
    l(
      'agent',
      'A survey of the parcel first, then a patent at Williamsburg. It takes time, but it is the sure way.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n5-bond': [
    l('player', 'I will take it on your bond.', 'determined', { to: 'agent' }),
    l('agent', 'Three pounds the hundred acres, and I will stand behind the title.', 'neutral', {
      to: 'player',
    }),
    l(
      'narrator',
      'The Privy Council ruled for Fairfax in 1745. The Supreme Court of Virginia "ruled on May 8, 1786" that Hite was entitled to his land.',
      'neutral',
      { attested: VP_HITE },
    ),
  ],
  'd-n5-cabin': [
    l('player', 'I will build the cabin and hold the hundred acres.', 'determined', {
      to: 'agent',
    }),
    l(
      'narrator',
      'You raise a cabin on Borden\'s terms, with more land to buy at fifty shillings the hundred. Borden "transferred deeds to only four families before dying."',
      'neutral',
      { attested: VP_BORDEN },
    ),
  ],
  'd-n5-squat': [
    l(
      'narrator',
      'You cut a cabin on the bottom land and tell no one. No source records what became of any one squatter. The game ends your claim here.',
      'sad',
    ),
  ],
  'd-n5-hesitate': [
    l(
      'agent',
      'I have other buyers waiting. It will be the bond, then, if you will not choose.',
      'neutral',
      { to: 'player' },
    ),
  ],

  // --- Close ---
  'd-end': [
    l(
      'narrator',
      'The land these grants divided had owners. The road you came by followed paths that Native people used long before wagons.',
      'neutral',
    ),
    l(
      'narrator',
      'The Onondaga Nation, the Oneida Indian Nation, the Seneca Nation and the Cayuga Nation, with the other nations of the Haudenosaunee Confederacy, are here today.',
      'neutral',
    ),
    l(
      'narrator',
      'This mission follows their published pages and the treaty text of 1744. No nation was asked to review it, and it speaks for none.',
      'neutral',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

/**
 * The player: the same invented young Ulster Scots-Irish person as M2, of either sex (the player's
 * choice, ADR 0008 D-06), unarmed, appearing in Act I only (D-18). The name set by the app is never
 * written into a caption: captions say "you".
 */
const HERO: RoleDef = {
  title: 'A young Ulster Scots-Irish settler with a wagon (invented)',
  sex: 'choice',
  side: 'civilian',
  outfit: 'ulster-emigrant',
  loadout: [],
};

// ---------------------------------------------------------------------------
// Map: location set 3, a creek window of the Valley, 1000 x 700 m (0.70 km2). The ids are the next
// crop of the set after M1 (`m2`); the level builder confirms the number. All G.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-ford', 0, -205, 22, 'The creek ford'),
  circle('z-store', -8, -110, 42, 'A store on the road'),
  circle('z-camp', 60, 20, 34, 'A camp at a spring'),
  circle('z-halt', 10, 52, 10),
  circle('z-claim', -60, 262, 40, 'The claim'),
];

const markers: MarkerDef[] = [
  marker('m-wagon', 'Your wagon', v(0, -300)),
  marker('m-ford', 'The creek ford', v(0, -205)),
  { ...marker('m-stuck', "A family's cart", v(6, -214)), side: 'friend' },
  marker('m-store', 'A store', v(-30, -110)),
  marker('m-camp', 'The camp', v(60, 20)),
  marker('m-claim', 'The claim', v(-60, 262)),
];

const paths: PathDef[] = [
  // The party comes down the road from the north edge of the camp, and goes on south.
  path('p-party-in', [v(0, -75), v(0, -10), v(10, 52)]),
  path('p-party-out', [v(10, 52), v(0, 160), v(-20, 260), v(-30, 340)]),
];

// ---------------------------------------------------------------------------
// Cast. Everyone but the party is invented and plain. The party speaks no line.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'mother',
    name: 'Your mother',
    character: 'civilian-woman-working',
    side: 'civilian',
    spawn: at(-4, -292, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'brother',
    name: 'Your younger brother',
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(4, -292, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'farmer',
    name: 'A farmer at the ford',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(10, -212, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'keeper',
    name: 'The storekeeper',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(-32, -112, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'moravian',
    name: "The Moravians' leader",
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(56, 16, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    // A composite of Jost Hite and Benjamin Borden (both named in the notes only).
    id: 'agent',
    name: 'The land agent (composite)',
    character: 'civilian-gentleman',
    side: 'civilian',
    spawn: at(-56, 250, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
];

const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-family',
    side: 'civilian',
    unit: 'A family with a stuck cart (3 shown)',
    character: 'civilian-farmer',
    characters: ['civilian-farmer', 'civilian-woman-working', 'civilian-boy'],
    count: 3,
    formation: 'crowd',
    spawn: at(6, -214, 0),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-moravians',
    side: 'civilian',
    unit: 'A company of Moravian men on the road to North Carolina (7 shown; the company was 15)',
    character: 'civilian-farmer',
    count: 7,
    formation: 'crowd',
    spawn: at(60, 20, 0),
    behavior: 'crowd:z-camp',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    // D-52: a passing party, about six to ten on foot. No camp, no weapon shown, no line. The nation
    // is not named for the party (Tier B). The pool is the plain Haudenosaunee trade-cloth kit.
    id: 'g-party',
    side: 'native',
    unit: 'A Haudenosaunee party on foot, going south (8 shown)',
    character: 'haudenosaunee-trade-cloth',
    count: 8,
    formation: 'column',
    spawn: at(0, -75, 180),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shots are blockout positions. No drum, whoop, flute or music cue.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -30, y: 8, z: -330 }, lookAt: { x: 0, y: 2, z: -290 }, seconds: 14 },
  { from: { x: 40, y: 20, z: -250 }, lookAt: { x: 0, y: 0, z: -150 }, seconds: 14 },
  { from: { x: 0, y: 40, z: -100 }, lookAt: { x: 0, y: 0, z: 150 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: -100, y: 6, z: 230 }, lookAt: { x: -60, y: 2, z: 262 }, seconds: 12 },
      { from: { x: 60, y: 24, z: 150 }, lookAt: { x: 0, y: 0, z: 0 }, seconds: 12 },
      { from: { x: 30, y: 60, z: -100 }, lookAt: { x: 0, y: 0, z: -300 }, seconds: 12 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives: three primary, three optional. No distance, speed or acreage score, no timer.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-ford',
    text: 'Get the wagon over the creek.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-ford',
    completeWhen: flag('crossed'),
    failWhen: flag('wagon-lost'),
  },
  {
    id: 'o-camp',
    text: 'Stop at the store on the road, then make camp at the spring before dark.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-camp',
    completeWhen: flag('camped'),
  },
  {
    id: 'o-claim',
    text: 'Bring your family, wagon and seed corn to the claim before snow.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-claim',
    completeWhen: all(flag('n5-done'), not(flag('squatted'))),
    failWhen: any(flag('wagon-lost'), flag('squatted')),
  },
  {
    id: 'o-help',
    text: 'Help another family across the ford.',
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-stuck',
    completeWhen: flag('helped'),
  },
  {
    id: 'o-terms',
    text: 'Ask the land agent what the terms are.',
    kind: 'optional',
    completeWhen: flag('terms-heard'),
  },
  {
    id: 'o-share',
    text: 'Share food with a party on the road.',
    kind: 'optional',
    completeWhen: flag('shared'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes. `historical` marks the likeliest reading or the nearest documented act, never an
// act on record for a settler: the History Notes say which, node by node. Choices change nothing
// outside M3 (the next mission, M4, starts from its own role).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-ford',
    prompt: 'The team stands at the edge of the creek. The light is good, and the wagon is heavy.',
    speaker: 'narrator',
    options: [
      {
        id: 'scout',
        label: 'Wade it first on foot and then cross',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You scouted the ford on foot and crossed with the load dry.',
        do: [
          say('d-n1-scout'),
          sound('snd-ford-water', 'm-ford'),
          setFlag('crossed'),
          setFlag('n1-done'),
        ],
      },
      {
        id: 'cross',
        label: 'Cross at once',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You drove straight in and lost an hour drying the corn.',
        do: [
          say('d-n1-cross'),
          sound('snd-ford-water', 'm-ford'),
          setFlag('crossed'),
          setFlag('n1-done'),
        ],
      },
      {
        id: 'dusk',
        label: 'Cross at dusk with the loaded wagon',
        detail: 'Ends the road: no source records it.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You crossed at dusk with the load and the wagon went over.',
        do: [say('d-n1-dusk'), env(17.2, 6), setFlag('wagon-lost')],
      },
    ],
    hesitate: {
      summary: 'You stood at the edge, then went in without looking.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('crossed'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-store',
    prompt: 'The storekeeper has salt and iron, and a note-book. What do you buy?',
    speaker: 'narrator',
    options: [
      {
        id: 'need',
        label: 'Trade only for what you need, in coin',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You bought salt and a spare linchpin for coin.',
        do: [say('d-n2-need'), sound('snd-store-door', 'm-store'), setFlag('n2-done')],
      },
      {
        id: 'none',
        label: 'Buy nothing and go short of salt and iron',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You bought nothing, and will go short.',
        do: [say('d-n2-none'), setFlag('short'), setFlag('n2-done')],
      },
      {
        id: 'credit',
        label: 'Take goods on a note against the harvest',
        detail: 'The diary records no credit. The game adds it as a device.',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You took the goods on a note and carried the debt to the claim.',
        do: [say('d-n2-credit'), setFlag('debt'), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'The keeper turned to another customer and you left with nothing.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('short'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-fire',
    prompt: 'A company of Moravian men has a tent at the spring, and has asked you to their fire.',
    speaker: 'narrator',
    options: [
      {
        id: 'share',
        label: 'Share the fire and the news',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You shared the fire and the news with the Moravians.',
        do: [say('d-n3-share'), sound('snd-camp-fire', 'm-camp'), setFlag('n3-done')],
      },
      {
        id: 'alone',
        label: 'Keep to your own wagon',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You kept to your own wagon and set out at first light.',
        do: [say('d-n3-alone'), setFlag('n3-done')],
      },
      {
        id: 'lend',
        label: 'Lend them your tools for the night',
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You lent your tools for the night and got a loaf back.',
        do: [say('d-n3-lend'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You stood at the edge of the firelight until the leader waved you in.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-party',
    prompt:
      'A party of Haudenosaunee has stopped at the edge of the camp, going south. You have bread and meal.',
    speaker: 'narrator',
    options: [
      {
        id: 'share',
        label: 'Set out bread and meal for them',
        detail: 'In 1744 the Six Nations asked to be given food on this road.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You set out bread and meal for the party.',
        do: [say('d-n4-share'), setFlag('shared'), setFlag('n4-done')],
      },
      {
        id: 'pass',
        label: 'Stand aside and let them pass',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You stood aside and let the party pass.',
        do: [say('d-n4-pass'), setFlag('n4-done')],
      },
      {
        id: 'refuse',
        label: 'Keep your food to yourself',
        detail: 'Nothing comes of it. Nobody draws a weapon.',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You kept your food to yourself, and the party went by.',
        do: [say('d-n4-refuse'), setFlag('n4-done')],
      },
    ],
    hesitate: {
      summary: 'You held the bread too long, and the party went by.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('n4-done')],
    },
  },
  {
    id: 'n-agent',
    prompt: 'The agent has the terms, and other buyers are waiting. What do you sign?',
    speaker: 'narrator',
    options: [
      {
        id: 'survey',
        label: 'Ask to see the grant and the survey first',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You asked to see the grant and the survey before paying.',
        do: [say('d-n5-survey'), setFlag('route-survey'), setFlag('n5-done')],
      },
      {
        id: 'bond',
        label: "Buy on the agent's bond at three pounds the hundred",
        detail: 'A title risk: Lord Fairfax called such buyers squatters.',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.25,
        summary: "You bought on the agent's bond.",
        do: [say('d-n5-bond'), setFlag('route-bond'), setFlag('n5-done')],
      },
      {
        id: 'cabin',
        label: 'Build a cabin and hold a hundred acres',
        detail: "Borden's terms. More to buy at fifty shillings the hundred.",
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: "You built a cabin and held a hundred acres on Borden's terms.",
        do: [say('d-n5-cabin'), setFlag('route-cabin'), setFlag('n5-done')],
      },
      {
        id: 'squat',
        label: 'Squat without a deed',
        detail: 'Ends the claim: no source records any one squatter.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You squatted on the bottom land without a deed.',
        do: [say('d-n5-squat'), setFlag('squatted')],
      },
    ],
    hesitate: {
      summary: 'The agent chose for you and put you on his bond.',
      gradeWeight: -0.25,
      do: [say('d-n5-hesitate'), setFlag('route-bond'), setFlag('n5-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order. A cutscene or card is a hold: the mission clock stops and the rest of
// the list waits.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- The road, the cards ---
  {
    id: 'tr-start',
    when: objective('o-ford', 'active'),
    do: [
      checkpoint('cp-road'),
      card(
        'October 1753',
        "Harris's Ferry",
        'The river is low, and the ferry-boat cannot be used. Men and wagons wade.',
        6,
      ),
      card('October 1753', 'Carlisle', 'About sixty houses, chiefly inhabited by Irishmen.', 5),
      sound('snd-wagon-wheels'),
      say('d-road'),
    ],
  },
  // --- The ford ---
  {
    id: 'tr-ford',
    when: inZone('z-ford'),
    do: [
      spawn('g-family'),
      spawnActor('farmer'),
      sound('snd-ford-water', 'm-ford'),
      sound('snd-horses-ford', 'm-ford'),
      say('d-ford'),
    ],
  },
  { id: 'tr-n1', when: done('d-ford'), do: [startChoice('n-ford')] },
  {
    id: 'tr-help',
    when: interact('m-stuck'),
    do: [hide('m-stuck'), say('d-help'), setFlag('helped')],
  },
  // --- The store ---
  {
    id: 'tr-store',
    when: all(flag('crossed'), inZone('z-store')),
    do: [checkpoint('cp-store'), env(12, 20), sound('snd-store-door', 'm-store'), say('d-store')],
  },
  { id: 'tr-n2', when: done('d-store'), do: [startChoice('n-store')] },
  // --- The camp ---
  {
    id: 'tr-camp',
    when: all(flag('n2-done'), inZone('z-camp')),
    do: [
      setFlag('camped'),
      checkpoint('cp-camp'),
      env(16.6, 30),
      spawn('g-moravians'),
      spawnActor('moravian'),
      sound('snd-camp-fire', 'm-camp'),
      say('d-camp'),
    ],
  },
  { id: 'tr-n3', when: done('d-camp'), do: [startChoice('n-fire')] },
  // --- The passing party (D-52) ---
  {
    id: 'tr-party',
    when: flag('n3-done'),
    do: [
      env(17.4, 20),
      checkpoint('cp-party'),
      spawn('g-party'),
      behave('g-party', 'column-march:p-party-in'),
      sound('snd-woods-evening'),
    ],
  },
  {
    id: 'tr-halt',
    when: inZone('z-halt', 'g-party'),
    do: [behave('g-party', 'idle'), objectiveOn('o-share'), say('d-party-1')],
  },
  { id: 'tr-party-2', when: done('d-party-1'), do: [say('d-party-2')] },
  { id: 'tr-n4', when: done('d-party-2'), do: [startChoice('n-party')] },
  {
    id: 'tr-leave',
    when: flag('n4-done'),
    do: [behave('g-party', 'column-march:p-party-out'), startTimer('t-night', 18)],
  },
  {
    id: 'tr-night',
    when: timer('t-night'),
    do: [despawn('g-party'), env(7.2, 25), say('d-night')],
  },
  // --- The claim ---
  {
    id: 'tr-claim',
    when: all(done('d-night'), inZone('z-claim')),
    do: [
      checkpoint('cp-claim'),
      spawnActor('agent'),
      objectiveOn('o-terms'),
      say('d-claim'),
      startTimer('t-agent', 45),
    ],
  },
  {
    id: 'tr-terms',
    when: all(flag('camped'), interact('agent')),
    do: [say('d-terms'), setFlag('terms-heard')],
  },
  {
    id: 'tr-n5',
    when: any(done('d-terms'), timer('t-agent')),
    do: [startChoice('n-agent')],
  },
  // --- Endings ---
  {
    id: 'tr-end-claim',
    when: all(flag('n5-done'), not(flag('debt')), any(flag('route-survey'), flag('route-cabin'))),
    do: [env(10, 20, 'clear'), cutscene('c-end'), end('o-pass-claim')],
  },
  {
    id: 'tr-end-bond',
    when: all(flag('n5-done'), not(flag('debt')), flag('route-bond')),
    do: [env(10, 20, 'clear'), cutscene('c-end'), end('o-pass-bond')],
  },
  {
    id: 'tr-end-debt',
    when: all(flag('n5-done'), flag('debt')),
    do: [env(10, 20, 'clear'), cutscene('c-end'), end('o-wi-debt')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "In October 1753 a company of Moravian men took a wagon from Bethlehem down the road through Harris's Ferry and Carlisle, reaching Winchester in ten days and Staunton in sixteen. Settlers in the Valley bought land from Jost Hite, who sold at three pounds a hundred acres on a bond, or took Benjamin Borden's terms, while Lord Fairfax called Hite's buyers squatters. The road itself followed Native paths. At Lancaster in 1744 the Six Nations asked Virginia that the Waggon-Road be the road, and to be given food when in want.";

const DRAMATIZED: string[] = [
  "You, your family, the storekeeper, the farmer at the ford, the Moravians' leader, the agent and every line they speak are invented.",
  "The store, the ford, the passing party in October 1753 and the early end of your term are the game's.",
];

const LIMITS: string[] = [
  "The term and the date. The hero's four-year term, bought in October 1750, would run to October 1754. M3 sits on the 1753 journey, so the game lets the master release the last year early. No source says it happened. Whatever the player chose in M2 about the family, the hero reaches this road with a mother and a brother: choices never change the next mission, and the game says so rather than pretend otherwise.",
  'The road\'s name and path. The treaty text of 1744 calls it "the Waggon-Road"; "the Great Wagon Road" and "the Great Valley Road" are later names. It followed older Native paths, and whether the Six Nations used the same track or a parallel one in 1744 is not settled in the sources opened. The Park Service page on the valley route says the road crossed streams "at the easiest fordable location"; no source gives the depth or bed of the ford the game shows.',
  'The Moravian company. A company of Moravian men conducted by Nathaniel Seidel left Bethlehem on foot on 8 October 1753 (not Bishop Spangenberg, who surveyed land in 1752); the diary has them cross the Susquehanna at "Harrison\'s Ferry," so the river was waded; reach "Friedrichstown" (Winchester) in ten days and Staunton in sixteen; and meet the first snow on the Blue Ridge upper road on 30 and 31 October, far south of the game\'s window, so the game says "before snow" and not a date. The quotations were re-read in Fries\'s 1922 abridgement. The names of the company and their number (15 named, 11 stayed) were not re-read, and nothing the Moravians say aloud in the game is theirs.',
  'The store and prices. No source opened gives a store, a keeper, a price of salt or iron, or a tavern on this road in 1753. The diary records "one can buy little or nothing" from the Irish farmers, cash for oats and hay, and work for grain, and no credit. The note-book option is the game\'s device.',
  "The land agent and the terms. The agent is a composite of Jost Hite and Benjamin Borden. Hite's price of three pounds a hundred acres with a bond, Fairfax's \"trespassing squatters,\" the Privy Council's ruling of 1745 and the Virginia Supreme Court's of 8 May 1786, and Borden's cabin right, 50 shillings a hundred and four deeds to 18 promised families were re-read on Virginia Places, a site that names no author or sources. The steps of a survey and a patent at Williamsburg, and the 1731 and 1735 dates, were carried from the earlier read. No rent is documented for these grants, so none is offered.",
  'The passing party. No source puts a Haudenosaunee party on this road in October 1753; the game does, as a passing party shown on a card. What is documented is use of the road by Haudenosaunee war parties going south against the Catawba: an Oneida and Onondaga party of 30 to 36 with a Pennsylvania pass was escorted through Augusta County in December 1742 and clashed with the militia (Crawford, carried from the earlier read; who fired first and the number of dead differ by account and are not shown), and the 1744 text, re-read. The game names no nation for the party, shows no weapon and gives it no line. What the party carried, wore and ate is not documented here; the dress is the plain trade-cloth kit with nothing added. No Haudenosaunee-run account of the road or the treaty was found.',
  'The 1744 sentences. The printed treaty has Gachradodow, "Speaker for the Indians," ask on 30 June 1744, Weiser interpreting, that "the Road which was last made (the Waggon-Road)" be the road and "reasonable Victuals when we are in want." The text says the Cayuga chose him to speak that day. The earlier research and the first outline gave the speech to Canassatego on 29 June; the printed text does not, and this mission follows the printing. The treaty is the Pennsylvania printer\'s record, and the words are Weiser\'s rendering. Virginia answered that it would agree "to one on the Terms of the Treaty you made with Colonel Spotswood."',
  'What "historical" means in the choices. No source records what any settler did on this road, so the marked option is the likeliest reading or the nearest documented act, not an act on record. At the ford the Moravians waded the Susquehanna at low water, which a careful teamster scouting first fits; at the store the diary records cash and work; at the fire the diary records meetings with acquaintances on the road; at the party, the Six Nations asked in 1744 to be given food, and in 1742 the Augusta County authorities fed a party at public expense (Crawford, carried); at the agent, Hite\'s bond was the commonest sale in the record. The game does not say any of these things happened to you.',
  'Weather, light and the wagon. The diary has rain and snow later in October and a frozen morning on 31 October; the game shows clear weather with a frosty morning and no rain. The wagon is a plain farm wagon: the Conestoga type of the 1750s is documented by Berkebile, and no track width is stated here.',
  "Who is invented, and what is cut. You, your family, the storekeeper, the farmer, the Moravians' leader, the agent, and every line they speak. The hunting party of the first outline is cut (none is documented), and so is the pointer west to Gist's settlement at Laurel Hill (not re-checked). Settlers are not cast as heroes against a wilderness: the land these grants divided had owners.",
  'Present-day nations. The Onondaga Nation, the Oneida Indian Nation, the Seneca Nation, the Cayuga Nation and the Haudenosaunee Confederacy are named because their own sites loaded on 10 December 2026 and name them; the line says they are here today and nothing more. No nation was contacted or reviewed this mission, and it speaks for none. The party is not credited to any one of them.',
  "What was re-read at data lock (10 December 2026). Fries (the quoted phrases), the treaty text (Gachradodow, Virginia's reply, the date and the interpreter), Virginia Places (the Hite and Borden pages) and the five nations' home pages. Carried from the earlier research and not re-read: Crawford, Berkebile, the Park Service valley page, the Moravian names and dates other than the quoted ones, and the Library of Virginia land office records (never opened).",
];

const SOURCES: SourceRef[] = [
  FRIES,
  LANCASTER,
  VP_HITE,
  VP_BORDEN,
  CRAWFORD,
  BERKEBILE,
  NPS_VALLEY,
  ONONDAGA,
  ONEIDA,
  SENECA,
  CAYUGA,
  CONFEDERACY,
];

export const M3: MissionDef = {
  schemaVersion: 3,
  id: 'a1-road-south',
  act: 1,
  order: 3,
  title: 'The Road South',
  date: { start: '1753-10-13', end: '1753-10-26', label: 'October 1753' },
  place: {
    name: 'The Waggon-Road, Shenandoah Valley',
    region: 'Colony of Virginia',
    // A reference coordinate in the Valley near Winchester, not a survey point.
    lat: 39.19,
    lon: -78.16,
  },
  role: HERO,
  targetMinutes: [10, 12],
  map: {
    pack: 'set-03-frontier',
    terrain: 'set-03-frontier-m3',
    sizeMeters: [1000, 700],
    spawn: at(0, -300, 180),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 9, weather: 'clear', season: 'autumn' },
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
      id: 'fc-wagon',
      when: flag('wagon-lost'),
      outcome: 'o-fail-wagon',
      message:
        'The wagon went over at the ford with the seed corn. No source records a dusk crossing; in this game, it ends the road.',
    },
    {
      id: 'fc-squat',
      when: flag('squatted'),
      outcome: 'o-fail-squat',
      message:
        "You settled without a deed. No source records what became of any one squatter; Fairfax called Hite's own buyers squatters. In this game, a claim with no deed ends here.",
    },
  ],
  checkpoints: [
    { id: 'cp-road', label: 'The road, October 1753' },
    { id: 'cp-store', label: 'The store' },
    { id: 'cp-camp', label: 'The camp at the spring' },
    { id: 'cp-party', label: 'Dusk at the camp' },
    { id: 'cp-claim', label: 'The claim' },
  ],
  outcomes: [
    {
      id: 'o-pass-claim',
      kind: 'pass',
      title: 'A Claim with a Paper',
      summary:
        'You brought your wagon, family and seed corn to the claim before snow, and asked for the paper before you paid.',
    },
    {
      id: 'o-pass-bond',
      kind: 'pass',
      title: "On Hite's Bond",
      summary:
        "You reached the claim before snow and bought on the agent's bond. Lord Fairfax called such buyers squatters, and the courts did not settle it until 1786.",
      gradeCap: 'B',
    },
    {
      id: 'o-fail-wagon',
      kind: 'fail',
      title: 'Over at the Ford',
      summary: 'The wagon went over at the ford with the seed corn. The road ends here.',
    },
    {
      id: 'o-fail-squat',
      kind: 'fail',
      title: 'No Deed',
      summary:
        'You settled on the bottom land with no deed. No source says what became of any one squatter.',
    },
    {
      id: 'o-wi-debt',
      kind: 'whatif',
      title: 'Deep in Debt',
      summary:
        'You reached the claim before snow with a note against the harvest. The diary records no credit on this road; the game adds it as a device.',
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
