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
 * M5, The Flying Column (9 July 1755, the Monongahela, about eight miles from Fort Duquesne).
 * Source of truth for the beats, numbers and wording is docs/missions/m05-flying-column.md; the
 * dialogue ids below (d-start, d-ford ...) are the script's ids. Rulings: ADR 0021 D-46 (the
 * playable Odawa segment is cut; the Native fighters appear in an opening card from the two French
 * relations, with "the French wrote" in the text, and as ambient figures; no Native player, no
 * Native speech, no plunder choice, no prisoner choice), ADR 0022, `docs/research/native-nations.md`
 * 2.1 to 2.5 and the Tier A extra check, with no outreach and no claim that any nation reviewed it.
 * Langlade is named in the notes only, as his own claim.
 *
 * One map, one role. The map is the Monongahela field on location set 3 (900 x 900 m, 0.81 km2):
 * the river on the west edge with the second ford, the open walnut bottom, the denser second bottom
 * with three ravines (folded closer than Sargent's survey), the road about 3.7 m wide with trees
 * close on the left, two rising grounds ahead and on the right, and a rally post across the river.
 * The role is an invented Virginia provincial, a ranger or a carpenter (male, because the
 * companies were), with the vanguard; no source places a Virginia company in Gage's advance, so no
 * company is named. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise. Every position is a blockout value (G): the field is
 * now the town of Braddock and no survey of the ground survives.
 *
 * Words. Only the lines marked `attested` are quoted: Orme's journal (Sargent, 1855), the two
 * French relations (Sargent, Appendix IV, in English as the game renders them), Washington's letter
 * of 18 July, the Battlefield Trust and the Citizen Potawatomi Nation's own entry. Every spoken
 * line of the sergeant and the player is invented. Braddock, Washington, Gage, Beaujeu, Dumas and
 * Lignery speak no line, and no Native person speaks. Nobody is shown scalped, and no wounded man is
 * shown killed. The old "Indian prophecy", "No savage should inherit the land" and Braddock's later
 * last words are not used.
 *
 * `historical` marks the likeliest reading where no source records what a provincial did (the
 * coordinator's rule, 2026-12-10), never a recorded act; each node's note is in the History Notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014). Listed in ./unreleased.ts and covered by
 * tests/unit/mission-data-m05.test.ts.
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
const ammoAtMost = (rounds: number): Condition => ({ kind: 'ammoAtMost', rounds });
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
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const card = (label: string, place: string, text: string, seconds = 6): Action => ({
  do: 'showCard',
  card: {
    date: { start: '1755-07-09', label },
    place: { name: place, region: "Colony of Pennsylvania, by Pennsylvania's claim" },
  },
  text,
  seconds,
});

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10;
// the History Notes limits say what was re-read and what was carried from the earlier research)
// ---------------------------------------------------------------------------

const SARGENT: SourceRef = {
  title:
    "Winthrop Sargent, ed., The History of an Expedition against Fort Du Quesne in 1755 (1855): Orme's journal and, in Appendix IV, the two French relations of the battle",
  url: 'https://archive.org/details/historyofexpedit00sarg',
};
const ABT: SourceRef = {
  title: 'American Battlefield Trust, The Battle of the Monongahela, July 9, 1755',
  url: 'https://battlefields.org/learn/articles/battle-monongahela-july-9-1755',
};
const WASHINGTON_JA: SourceRef = {
  title:
    'George Washington to John Augustine Washington, 18 July 1755, Encyclopedia Virginia primary document',
  url: 'https://encyclopediavirginia.org/primary-documents/letter-from-george-washington-to-john-augustine-washington-july-18-1755/',
};
const CPN_ENTRY: SourceRef = {
  title: 'Citizen Potawatomi Nation Cultural Heritage Center, Battle of the Monongahela',
  url: 'https://www.potawatomiheritage.com/?p=1142',
};
const DCB_LANGLADE: SourceRef = {
  title: 'Dictionary of Canadian Biography, Mouet de Langlade, Charles-Michel',
  url: 'https://www.biographi.ca/en/bio/mouet_de_langlade_charles_michel_4E.html',
};
const NPS_BRADDOCK: SourceRef = {
  title:
    "National Park Service, Pennsylvania: 'Braddock's Defeat': Pittsburgh's Past and Public Memory",
  url: 'https://www.nps.gov/articles/000/pennsylvania-braddock-s-defeat-pittsburgh-s-past-public-memory.htm',
};
const LTBB: SourceRef = {
  title: 'Little Traverse Bay Bands of Odawa Indians, official website',
  url: 'https://ltbbodawa-nsn.gov/',
};
const GTB: SourceRef = {
  title: 'Grand Traverse Band of Ottawa and Chippewa Indians, official website',
  url: 'https://www.gtbindians.org/',
};
const CPN: SourceRef = {
  title: 'Citizen Potawatomi Nation, official website',
  url: 'https://www.potawatomi.org/',
};
const WYANDOTTE: SourceRef = {
  title: 'Wyandotte Nation, official website',
  url: 'https://wyandotte-nation.org/',
};
const ABSENTEE: SourceRef = {
  title: 'Absentee-Shawnee Tribe of Indians of Oklahoma, About Us',
  url: 'https://www.astribe.com/about-us',
};
const DELAWARE_NATION: SourceRef = {
  title: 'Delaware Nation, official website',
  url: 'https://www.delawarenation-nsn.gov/',
};
const SENECA_CAYUGA: SourceRef = {
  title: 'Seneca-Cayuga Nation, History',
  url: 'https://dev.sctribe.com/heritage/history.php',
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
  // --- Intro: the opening card at the fort (cutscene c-intro; D-46) ---
  'd-intro': [
    l(
      'narrator',
      'At Fort Duquesne, the morning of 9 July 1755. The French wrote that the Native fighters at the fort first refused to go, because the British were too many, and said so again that morning.',
      'neutral',
      { attested: SARGENT },
    ),
    l(
      'narrator',
      'Captain Beaujeu asked whether they would let their father go alone. They went. The French wrote that Beaujeu, Dumas and Lignery led.',
      'neutral',
      { attested: SARGENT },
    ),
    l(
      'narrator',
      'The accounts do not agree on who was with them. The Battlefield Trust names "Ottawa, Shawnee, Delaware, and Mingos." A later narrative adds Ojibwe, Potawatomi, Wyandot, Abenaki and Caughnawaga.',
      'neutral',
      { attested: ABT },
    ),
    l(
      'narrator',
      'The Citizen Potawatomi Nation\'s own history says: "It is said that a Potawatomi warrior dreamt and foresaw the battle." The entry names no one.',
      'neutral',
      { attested: CPN_ENTRY },
    ),
  ],

  // --- The second ford ---
  'd-start': [
    l(
      'narrator',
      'The Monongahela, about eleven in the morning, eight miles from the fort. The army has crossed the river and come to the second ford. The bank is not yet passable for the guns and wagons, and the column halts while it is cut.',
      'neutral',
    ),
    l(
      'narrator',
      'You are a Virginia provincial, a ranger or a carpenter, with the vanguard. You, your file and every line you hear except those marked as recorded are made up.',
      'neutral',
    ),
    l(
      'sergeant',
      'We stand here till the bank is cut. Ease your packs, and keep your powder dry.',
      'neutral',
      {
        to: 'player',
      },
    ),
  ],
  'd-washington': [
    l(
      'narrator',
      'Washington rides with the General as a volunteer aide, in what he called "a weak and feeble state of Health." He speaks no line here.',
      'neutral',
      { attested: WASHINGTON_JA },
    ),
  ],
  'd-n1-wait': [
    l('narrator', 'You wait with your file while the bank is cut. The hours pass.', 'neutral'),
  ],
  'd-n1-scout': [
    l('player', 'Send me with the scouts. I will look at the ground.', 'determined', {
      to: 'sergeant',
    }),
    l(
      'narrator',
      "You go out ahead of the column with a few others, as Gage's party had done at the first crossing, and look at the ground beyond the ford.",
      'neutral',
    ),
  ],
  'd-n1-parade': [
    l(
      'narrator',
      'You are told to cross in order when the word comes, and you wait for it.',
      'neutral',
    ),
  ],
  'd-n1-hesitate': [
    l('narrator', 'You stand at the water until the sergeant sets you in your place.', 'neutral'),
  ],
  'd-cross': [
    l(
      'narrator',
      'A little before two the army crosses in its best order. The Battlefield Trust has the fifes and drums beating "The Grenadier\'s March."',
      'neutral',
      { attested: ABT },
    ),
    l(
      'narrator',
      'Orme wrote that "It was now near two o\'clock." Gage\'s party and St. Clair\'s are ordered to march on "till three."',
      'neutral',
      { attested: SARGENT },
    ),
  ],

  // --- First contact ---
  'd-contact': [
    l(
      'narrator',
      'The road is "about twelve foot wide," with trees and underwood close on the left. Two rising grounds covered with trees lie about two hundred yards ahead and on the right.',
      'neutral',
      { attested: SARGENT },
    ),
    l(
      'narrator',
      'Orme wrote: "an excessive quick and heavy firing in the front." The advanced detachments "soon gave way and fell back." Beaujeu is killed in the first minutes. The French wrote that it was at the first discharge, and no more is said here.',
      'neutral',
      { attested: SARGENT },
    ),
    l('sergeant', 'Keep your place! Steady! Nobody leaves the road!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n2-line': [
    l(
      'narrator',
      "You stand in the road with your file and fire at the smoke, as ordered. Burd's report says the General struck men with his sword for going to the trees.",
      'neutral',
      { attested: SARGENT },
    ),
  ],
  'd-n2-cover': [
    l(
      'narrator',
      'You take cover behind a tree and fire from the flank. Washington wrote that the provincials who did suffered most.',
      'neutral',
    ),
  ],
  'd-n2-back': [
    l(
      'narrator',
      'You run back along the road. The column is coming up behind you, and you collide with it.',
      'neutral',
    ),
  ],
  'd-n2-hesitate': [
    l('narrator', 'You stand where you are while the first volleys go over.', 'afraid'),
  ],

  // --- The fight ---
  'd-fire': [
    l(
      'narrator',
      'The men crowd in the road. Orme wrote of them "loading as fast as possible and firing in the air," and that "neither entreaties nor threats could prevail" on them to form.',
      'neutral',
      { attested: SARGENT },
    ),
    l(
      'narrator',
      'Few of the British saw the French and Native fighters in the ravines and the trees. Dumas, who took command when Beaujeu fell, sent them to the wings.',
      'neutral',
    ),
    l('sergeant', 'Their officers are down! We cannot hold this!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n3-carry': [
    l('player', 'Take his other arm. We carry him back.', 'determined', { to: 'sergeant' }),
    l(
      'narrator',
      'You help a wounded officer from the road. He is heavy, and the carrying slows you.',
      'neutral',
    ),
  ],
  'd-n3-fire': [
    l(
      'narrator',
      'You go on firing until your box is empty. Orme wrote that the men "fired away all their ammunition."',
      'neutral',
      { attested: SARGENT },
    ),
  ],
  'd-n3-run': [
    l(
      'narrator',
      'You run. Orme wrote that the army "by one common consent left the field, running off with the greatest precipitation." The game does not mock it.',
      'neutral',
      { attested: SARGENT },
    ),
  ],
  'd-n3-hesitate': [
    l('narrator', 'You stand in the road a moment too long, with the smoke around you.', 'afraid'),
  ],
  'd-stand': [
    l(
      'narrator',
      'You stay in the road and the fire closes round you. No source says what any one man did in the road, and the game ends your day here.',
      'sad',
    ),
  ],
  'd-retreat': [
    l(
      'narrator',
      'The wagoners cut loose their teams and flee. The wounded and the General are carried back along the road. Orme wrote that about fifty fighters "pursued us to the river, and killed several men in the passage."',
      'neutral',
      { attested: SARGENT },
    ),
  ],

  // --- The river and the rally ---
  'd-river': [
    l(
      'narrator',
      'The river. About a hundred of the 48th rallied beyond the ford, on a spot a quarter mile from the road, until their officer was disabled.',
      'neutral',
      { attested: SARGENT },
    ),
    l('sergeant', 'Over, over! There is a post across the water!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n4-stop': [l('narrator', 'You stop at the rally post with the few who have come.', 'neutral')],
  'd-n4-keep': [
    l('narrator', 'You keep running past the post and up the road toward Dunbar.', 'neutral'),
  ],
  'd-n4-back': [
    l(
      'narrator',
      "You go back to the water's edge for a wounded man, and bring him over.",
      'neutral',
    ),
  ],
  'd-n4-hesitate': [
    l(
      'narrator',
      "You stand at the water's edge and are pulled over by the nearest hand.",
      'neutral',
    ),
  ],

  // --- Close (cutscene c-end) ---
  'd-end': [
    l(
      'narrator',
      'The General was wounded and carried off, and died on 13 July. Washington was sent to Dunbar for wagons; he wrote that he had "four Bullets through my Coat, and two Horses shot under me."',
      'neutral',
      { attested: WASHINGTON_JA },
    ),
    l(
      'narrator',
      'The Battlefield Trust counts "nearly 900 British and provincial soldiers killed, wounded, captured, or had gone missing," and says: "The wounded were not spared the hatchet."',
      'neutral',
      { attested: ABT },
    ),
    l(
      'narrator',
      'Three days before, on 6 July, Orme records, British rangers mistook friendly Native men for the enemy and "killed Monakatuca\'s son." The General sent for the father and condoled with him.',
      'neutral',
      { attested: SARGENT },
    ),
    l(
      'narrator',
      'The Little Traverse Bay Bands of Odawa Indians, the Grand Traverse Band of Ottawa and Chippewa Indians, the Citizen Potawatomi Nation, the Wyandotte Nation, the Absentee-Shawnee Tribe, the Delaware Nation and the Seneca-Cayuga Nation are here today. No nation was asked to review this mission.',
      'neutral',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

/**
 * The player: an invented Virginia provincial, a ranger or a carpenter with the vanguard (G). Male,
 * because the companies were. No Virginia company is placed in Gage's advance by any source, so the
 * role names none. Twenty rounds, none resupplied (Orme: "fired away all their ammunition").
 */
const PROVINCIAL: RoleDef = {
  title: 'A Virginia provincial with the vanguard, a ranger or a carpenter (invented)',
  sex: 'male',
  side: 'british',
  outfit: 'virginia-provincial',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
  rounds: 20,
};

// ---------------------------------------------------------------------------
// Map: location set 3, the Monongahela field, 900 x 900 m (0.81 km2). The river runs north to south
// at x = -300 with the second ford at (-300, 0); the open walnut bottom runs east to about x = 130;
// the second bottom, denser, rises from there to the hill line at x = 430. The road runs east along
// z = 0, about 3.7 m wide, trees close on the left (south). The three ravines are folded closer
// than Sargent's survey: ravine 1 at x = 160, ravine 2 at x = 300, ravine 3 at x = 400. Two rising
// grounds lie ahead and to the right (north-east) of the head of the column. The rally post is
// across the river at (-410, -150). All G; the field is under the town of Braddock.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-ford', -290, 0, 26, 'The second ford'),
  circle('z-beach', -260, 40, 24, 'The beach, where the baggage waits'),
  circle('z-march', 40, 0, 50, 'The road through the open bottom'),
  circle('z-line', 110, 0, 30, 'The head of the column'),
  circle('z-scout', 150, -20, 28, 'Ahead of the column'),
  circle('z-rise', 220, -90, 50, 'The rising grounds'),
  circle('z-ravine-1', 160, 0, 26),
  circle('z-ravine-2', 300, 30, 30),
  circle('z-ravine-3', 400, 10, 30),
  circle('z-left-wood', 120, 80, 70, 'The woods on the left'),
  circle('z-rally', -410, -150, 22, 'The rally post'),
];

const markers: MarkerDef[] = [
  marker('m-ford', 'The second ford', v(-290, 0)),
  marker('m-line', 'The head of the column', v(110, 0)),
  marker('m-scout', 'Ahead of the column', v(150, -20), false),
  marker('m-rally', 'The rally post', v(-410, -150)),
  { ...marker('m-wounded', 'A wounded officer', v(70, 8), false), side: 'friend' },
  {
    ...marker('m-river-wounded', 'A wounded man at the river', v(-300, 20), false),
    side: 'friend',
  },
];

const paths: PathDef[] = [
  path('p-east', [v(-270, 0), v(-120, 0), v(40, 0), v(110, 0)]),
  path('p-back', [v(110, 0), v(30, 0), v(-120, 4), v(-270, 4)]),
  path('p-pursuit', [v(110, 0), v(-60, 20), v(-250, 24)]),
];

// ---------------------------------------------------------------------------
// Cast. Braddock, Washington and Gage are named by caption only and speak no line.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'sergeant',
    name: 'A sergeant of your file',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-262, 8, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'washington',
    name: 'George Washington',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-250, -10, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'washington-george',
  },
  {
    id: 'braddock',
    name: 'Major General Edward Braddock',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(-240, -6, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'braddock-edward',
  },
  {
    id: 'wounded-officer',
    name: 'A wounded officer',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(70, 8, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'wounded-man',
    name: 'A wounded provincial',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-300, 20, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
];

const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-file',
    side: 'british',
    unit: 'Your file of provincials (8 shown)',
    character: 'virginia-provincial',
    loadout: ['militia-musket'],
    count: 8,
    formation: 'line',
    spawn: at(-266, 4, 90),
    behavior: 'idle',
    npc: { troop: 'militia', fireAt: 60, breakAt: 0.5 },
  },
  {
    id: 'g-regulars',
    side: 'british',
    unit: 'The 44th and 48th in the road (14 shown; about 1,400 went into the fight)',
    character: 'redcoat-line-infantry',
    loadout: ['militia-musket'],
    count: 14,
    formation: 'column',
    spawn: at(-200, -4, 90),
    behavior: 'idle',
    npc: { troop: 'regular', fireAt: 50, breakAt: 0.3 },
  },
  {
    id: 'g-gage',
    side: 'british',
    unit: "Gage's advance: grenadiers and a gun party (10 shown)",
    character: 'redcoat-grenadier',
    loadout: ['militia-musket'],
    count: 10,
    formation: 'column',
    spawn: at(70, -4, 90),
    behavior: 'idle',
    npc: { troop: 'regular', fireAt: 50, breakAt: 0.3 },
  },
  {
    id: 'g-baggage',
    side: 'civilian',
    unit: 'Wagoners and carters at the beach (8 shown)',
    character: 'civilian-farmer',
    count: 8,
    formation: 'crowd',
    spawn: at(-258, 44, 0),
    behavior: 'crowd:z-beach',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-french',
    side: 'french',
    unit: 'French marines and Canadians in the ravines and the trees (10 shown; about 250 in all)',
    character: 'french-marine',
    loadout: ['militia-musket'],
    count: 10,
    formation: 'skirmish',
    spawn: at(240, 40, 270),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'regular', fireAt: 45, breakAt: 0.8 },
  },
  {
    id: 'g-canadians',
    side: 'french',
    unit: 'Canadian militia in the left woods (8 shown)',
    character: 'canadian-militia',
    loadout: ['militia-musket'],
    count: 8,
    formation: 'skirmish',
    spawn: at(180, 100, 270),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.8 },
  },
  {
    // The Native men with the French: about 600 by the first relation, 637 by the second. One plain
    // kit for the group, no nation claimed, no paint as a villain marker; they fire from the trees
    // like everyone else, and are never shown scalping or killing a wounded man.
    id: 'g-native',
    side: 'native',
    camp: 'against-crown',
    unit: 'Native men with the French, in the ravines and the trees (10 shown; about 600 in all)',
    character: 'trade-cloth-man',
    loadout: ['trade-gun'],
    count: 10,
    formation: 'skirmish',
    spawn: at(300, 40, 270),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.8 },
  },
  {
    id: 'g-pursuit',
    side: 'native',
    camp: 'against-crown',
    unit: 'The fighters who pursued to the river (6 shown; about fifty, by Orme)',
    character: 'trade-cloth-man',
    loadout: ['trade-gun'],
    count: 6,
    formation: 'skirmish',
    spawn: at(110, 10, 270),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'militia', fireAt: 25, breakAt: 0.8 },
  },
  {
    id: 'g-rally',
    side: 'british',
    unit: 'Men of the 48th who rallied beyond the ford (8 shown; about 100)',
    character: 'redcoat-line-infantry',
    count: 8,
    formation: 'crowd',
    spawn: at(-410, -150, 90),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shots are blockout positions. No drum, whoop, flute or music cue for a Native person.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: 380, y: 30, z: 60 }, lookAt: { x: 300, y: 3, z: 30 }, seconds: 14 },
  { from: { x: 340, y: 6, z: 40 }, lookAt: { x: 300, y: 3, z: 30 }, seconds: 14 },
  { from: { x: 200, y: 50, z: 100 }, lookAt: { x: 110, y: 0, z: 0 }, seconds: 14 },
  { from: { x: -120, y: 60, z: 40 }, lookAt: { x: -290, y: 0, z: 0 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: -380, y: 12, z: -120 }, lookAt: { x: -410, y: 2, z: -150 }, seconds: 16 },
      { from: { x: -200, y: 70, z: 0 }, lookAt: { x: 100, y: 0, z: 0 }, seconds: 16 },
      { from: { x: 0, y: 120, z: 0 }, lookAt: { x: 200, y: 0, z: 20 }, seconds: 16 },
      { from: { x: -340, y: 20, z: -100 }, lookAt: { x: -300, y: 0, z: 0 }, seconds: 16 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives: three primary, three optional. No kill score.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-ford',
    text: 'Cross the second ford with your file.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-ford',
    completeWhen: flag('crossed'),
  },
  {
    id: 'o-road',
    text: 'March to the head of the column.',
    kind: 'primary',
    marker: 'm-line',
    completeWhen: flag('fire-held'),
  },
  {
    id: 'o-rally',
    text: 'Get across the river to the rally post.',
    kind: 'primary',
    marker: 'm-rally',
    completeWhen: flag('at-rally'),
    failWhen: playerDead,
  },
  {
    id: 'o-scout',
    text: 'Go ahead with the scouts and look at the ground.',
    kind: 'optional',
    marker: 'm-scout',
    completeWhen: flag('scouted'),
  },
  {
    id: 'o-carry',
    text: 'Help carry a wounded officer back.',
    kind: 'optional',
    marker: 'm-wounded',
    completeWhen: flag('carried'),
  },
  {
    id: 'o-cartridges',
    text: 'Keep a few cartridges until the river.',
    kind: 'optional',
    initiallyActive: true,
    completeWhen: flag('kept-rounds'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes. `historical` marks the likeliest reading or the nearest documented act, never an act
// on record for a provincial: the History Notes say which, node by node. The outcome does not change
// with the choice, as in history, and choices change nothing outside M5 (never M6).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-ford',
    prompt:
      'The column is halted at the second ford while the bank is cut for the guns and wagons.',
    speaker: 'narrator',
    options: [
      {
        id: 'wait',
        label: 'Wait with your file while the bank is cut',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You waited with your file while the bank was cut.',
        do: [say('d-n1-wait'), setFlag('n1-done')],
      },
      {
        id: 'scout',
        label: 'Volunteer to go ahead with the scouts',
        detail: "The duty Gage's party did.",
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You went ahead with the scouts.',
        do: [
          say('d-n1-scout'),
          objectiveOn('o-scout'),
          show('m-scout'),
          setFlag('scout'),
          setFlag('n1-done'),
        ],
      },
      {
        id: 'parade',
        label: 'Cross in parade order, drums and fifes, when the word comes',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You crossed in parade order when the word came.',
        do: [say('d-n1-parade'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You stood at the water until the sergeant set you in place.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-contact',
    prompt: 'The firing has begun in front, and the sergeant is shouting for the road.',
    speaker: 'narrator',
    options: [
      {
        id: 'line',
        label: 'Form line in the road as ordered',
        detail: 'Costly: the road is where the fire falls.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You formed in the road as ordered.',
        do: [say('d-n2-line'), setFlag('fire-held'), setFlag('in-road'), setFlag('n2-done')],
      },
      {
        id: 'cover',
        label: 'Take cover behind a tree and fire from the flank',
        detail: 'Breaks orders. Washington says the provincials who did suffered most.',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You took cover and fired from the flank.',
        do: [say('d-n2-cover'), setFlag('n2-done')],
      },
      {
        id: 'back',
        label: 'Run back down the road',
        detail: 'You collide with the column.',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You ran back along the road into the column.',
        do: [say('d-n2-back'), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'You stood where you were while the first volleys went over.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('fire-held'), setFlag('in-road'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-break',
    prompt: 'The line is breaking. The officers are down, and the road is full of smoke.',
    speaker: 'narrator',
    options: [
      {
        id: 'carry',
        label: 'Carry a wounded officer back',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You helped a wounded officer from the road.',
        do: [
          say('d-n3-carry'),
          objectiveOn('o-carry'),
          spawnActor('wounded-officer'),
          show('m-wounded'),
          { do: 'pair', kind: 'assist', actor: 'wounded-officer', with: ['player'] },
          setFlag('carried'),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'fire',
        label: 'Keep firing until the box is empty',
        detail: 'If you stay in the road, the day ends there.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You kept firing until your box was empty.',
        do: [say('d-n3-fire'), setFlag('stayed'), startTimer('t-stand', 35), setFlag('n3-done')],
      },
      {
        id: 'run',
        label: 'Run for the river with the others',
        detail: 'It is what most of the army did.',
        tone: 'neutral',
        historical: true,
        gradeWeight: -0.5,
        summary: 'You ran for the river with the others.',
        do: [say('d-n3-run'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You stood in the road a moment too long.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-rally',
    prompt:
      'You are at the river. About fifty fighters are behind you, and the rally post is across the water.',
    speaker: 'narrator',
    options: [
      {
        id: 'stop',
        label: 'Stop at the rally post',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stopped at the rally post.',
        do: [say('d-n4-stop'), setFlag('at-rally'), setFlag('n4-done')],
      },
      {
        id: 'keep',
        label: 'Keep running up the road',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You kept running past the post.',
        do: [say('d-n4-keep'), setFlag('at-rally'), setFlag('n4-done')],
      },
      {
        id: 'back',
        label: 'Go back to the water for a wounded man',
        detail: 'Optional and risky: the fighters are close.',
        tone: 'heroic',
        gradeWeight: 0.75,
        summary: 'You went back to the water for a wounded man.',
        do: [
          say('d-n4-back'),
          spawnActor('wounded-man'),
          show('m-river-wounded'),
          setFlag('went-back'),
          setFlag('at-rally'),
          setFlag('n4-done'),
        ],
      },
    ],
    hesitate: {
      summary: 'You were pulled over the river by the nearest hand.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('at-rally'), setFlag('n4-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order. A cutscene or card is a hold: the mission clock stops and the rest of
// the list waits.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- The second ford ---
  {
    id: 'tr-start',
    when: objective('o-ford', 'active'),
    do: [
      checkpoint('cp-ford'),
      card('9 July 1755', 'The Monongahela', 'About eleven in the morning. The second ford.', 5),
      sound('snd-river-crossing', 'm-ford'),
      sound('snd-teams-carts', 'z-beach'),
      say('d-start'),
    ],
  },
  { id: 'tr-washington', when: done('d-start'), do: [say('d-washington')] },
  { id: 'tr-n1', when: done('d-washington'), do: [startChoice('n-ford')] },
  {
    id: 'tr-scout',
    when: all(flag('scout'), inZone('z-scout')),
    do: [setFlag('scouted'), hide('m-scout')],
  },
  {
    id: 'tr-cross',
    when: flag('n1-done'),
    do: [
      env(13.8, 10),
      sound('snd-drums-fifes', 'm-ford'),
      setFlag('crossed'),
      objectiveOn('o-road'),
      behave('g-regulars', 'column-march:p-east'),
      behave('g-file', 'column-march:p-east'),
      say('d-cross'),
    ],
  },
  // --- First contact ---
  {
    id: 'tr-contact',
    when: all(flag('crossed'), inZone('z-line')),
    do: [
      checkpoint('cp-contact'),
      objectiveOn('o-road'),
      spawn('g-french'),
      spawn('g-canadians'),
      spawn('g-native'),
      behave('g-french', 'ambush-from-cover:z-ravine-2'),
      behave('g-canadians', 'skirmish:z-left-wood'),
      behave('g-native', 'ambush-from-cover:z-ravine-3'),
      sound('snd-volley-heavy', 'z-ravine-1'),
      say('d-contact'),
    ],
  },
  { id: 'tr-n2', when: done('d-contact'), do: [startChoice('n-contact')] },
  {
    id: 'tr-fire',
    when: flag('n2-done'),
    do: [env(14.6, 10), checkpoint('cp-fire'), say('d-fire'), startTimer('t-break', 10)],
  },
  { id: 'tr-n3', when: all(done('d-fire'), timer('t-break')), do: [startChoice('n-break')] },
  // --- The line breaks ---
  {
    id: 'tr-retreat',
    when: flag('n3-done'),
    do: [
      env(16.2, 20),
      behave('g-regulars', 'retreat:p-back'),
      behave('g-gage', 'retreat:p-back'),
      behave('g-file', 'retreat:p-back'),
      despawn('g-baggage'),
      show('m-rally'),
      objectiveOn('o-rally'),
      spawn('g-pursuit'),
      behave('g-pursuit', 'skirmish:z-march'),
      sound('snd-teams-carts', 'z-beach'),
      say('d-retreat'),
    ],
  },
  {
    // The game's what-if: stay in the road and the day ends there (Orme: the men crowded in the road
    // and no one can say what any one man did).
    id: 'tr-stand',
    when: all(timer('t-stand'), inZone('z-line')),
    do: [say('d-stand'), end('o-wi-road')],
  },
  {
    id: 'tr-wounded-home',
    when: all(flag('carried'), inZone('z-ford')),
    do: [{ do: 'unpair', actor: 'wounded-officer' }, setFlag('delivered')],
  },
  {
    id: 'tr-river',
    when: all(flag('n3-done'), any(inZone('z-ford'), inZone('z-rally'))),
    do: [
      checkpoint('cp-river'),
      spawn('g-rally'),
      sound('snd-river-crossing', 'm-ford'),
      say('d-river'),
    ],
  },
  { id: 'tr-n4', when: done('d-river'), do: [startChoice('n-rally')] },
  {
    id: 'tr-kept-rounds',
    when: all(flag('at-rally'), not(ammoAtMost(2))),
    do: [setFlag('kept-rounds')],
  },
  // --- Endings ---
  {
    id: 'tr-end-carried',
    when: all(flag('at-rally'), flag('carried')),
    do: [env(18.5, 20), cutscene('c-end'), end('o-pass-carried')],
  },
  {
    id: 'tr-end-rally',
    when: all(flag('at-rally'), not(flag('carried'))),
    do: [env(18.5, 20), cutscene('c-end'), end('o-pass-rally')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 9 July 1755 General Braddock's column of about 1,400 men crossed the Monongahela at the second ford, eight miles from Fort Duquesne, and was met in the road by about 900 French, Canadians and Native fighters under Captain Beaujeu. The French wrote that the Native fighters at the fort first refused to go, then agreed. The British regulars crowded in a road twelve feet wide; most of the army ran. The Battlefield Trust counts nearly 900 British and provincial soldiers killed, wounded, captured or missing. Braddock died on 13 July.";

const DRAMATIZED: string[] = [
  'You, your file, the sergeant and every line you hear except those marked as recorded are invented. No Native person speaks, and no one is shown scalped or killed.',
];

const LIMITS: string[] = [
  'The council at the fort. The French relations are the only record of what the Native fighters decided at Fort Duquesne, and they are French officers\' accounts: the fighters refused because the British were too many ("tu veux donc mourir et nous sacrifier"), and agreed when Beaujeu asked whether they would "let their father go alone." No Native source gives it. The Citizen Potawatomi Nation\'s own entry says "It is said that a Potawatomi warrior dreamt and foresaw the battle," names no one, places the battle at the forks of the Allegheny and Ohio near Pittsburgh (it was about eight miles away), says the force defeated Washington (he was an aide, not the commander) and says the ambush was at dawn (contact was in the afternoon). The game quotes the sentence as the Nation\'s and takes none of the frame.',
  'The nations. The French relations count about 600 or 637 "Sauvages," and the third letter 891 men in all, 250 of them French. The Battlefield Trust names "Ottawa, Shawnee, Delaware, and Mingos"; Sargent (1855, after Parkman) adds Ojibwe, Potawatomi, Abenaki, Caughnawaga, Wyandot and "scattered warriors of the Six Nations." The lists differ, no source says which nation did what, and the game does not say. The Native men in play wear one plain trade-cloth kit; Beaujeu\'s dress is disputed (the Trust: "bare-chested and covered in war paint"; Sargent: a hunting shirt with a silver gorget), so none is shown. Pontiac is not placed at the field.',
  'Langlade. The first outline and older notes had Charles Langlade lead the Native fighters. The Dictionary of Canadian Biography says only that "He claimed to have planned the ambush," with no other support in the entry, and names his mother as Domitilde, "sister of Nissowaquet." The first French relation names Beaujeu, Dumas and Lignery as the leaders. The game places him nowhere.',
  "Who invented what. You, your file, the sergeant and every line you hear except those marked as recorded are invented. No source places a Virginia company in Gage's advance (two grenadier companies, a detachment of 160 of the 44th and 48th, Gates's New York company and two six-pounders), and Peyronie's and Waggener's rangers and Polson's carpenters were in the first brigade, so the game names no company. Washington wrote of his \"weak and feeble state of Health\" in his letter of 18 July; the covered wagon on 8 July and the cushions on the 9th come from a note seen only in search results and are not used. He had \"four Bullets through my Coat, and two Horses shot under me.\" Washington speaks no line.",
  'The ground. The field is under the town of Braddock, so the terrain is rebuilt from Orme\'s plan, Mackellar\'s and Sargent\'s 1855 survey: a bottom about a quarter mile wide, a second bottom of about the same, three ravines at about 275 m and 140 m spacing (here folded closer), a road "about twelve foot wide," two "rising grounds covered with trees" about two hundred yards ahead and on the right. The Royal Collection plans state no reuse terms. The Braddock\'s Battlefield History Center\'s planning grant may produce better data. The weather is a bright dry day; no source gives a temperature, and "a hot day" is not used.',
  'The hour. Orme has the army cross a little before two ("It was now near two o\'clock"), the French relations date the meeting at about one o\'clock (the second) or eleven in the morning (Lotbiniere), and the French count the fight as lasting from one to five. The game uses the afternoon and compresses about four hours to about ten minutes of play.',
  'Braddock and cover. Burd\'s report, as Sargent prints it, says the General "struck them with his own Sword for attempting the Trees"; Washington and Halkett urged the opposite; Orme wrote that "neither entreaties nor threats could prevail" to form the men. The provincials who took trees suffered most (Washington). Both readings are given without a villain. Braddock\'s remark "We shall better know how to deal with them another time" and the "Indian prophecy" are not used, and "No savage should inherit the land" is a legend the Battlefield Trust qualifies with "supposedly."',
  'The wounded and the dead. The Battlefield Trust says "The wounded were not spared the hatchet"; the French letter blames plunder for letting many British escape ("Si nos Sauvages ne s\'etoient pas amuses a piller"), which is a French officer\'s view. Orme records that on 6 July British rangers killed Monakatuca\'s son and that three or four stragglers were killed and scalped. The game shows no scalping and no wounded man killed, and says these things in captions so that no side is the only one named. The numbers are 456 killed and 421 wounded by the return Sargent prints, nearly 900 by the Trust, about 1,000 on the Trust\'s sidebar, and about 25 French killed (the French relations) or about 90 (the Trust).',
  'What "historical" means in the choices. No source records what a provincial did, so the marked option is the likeliest reading or the nearest documented act, not an act on record. At the ford: the column halted while the bank was cut, from about eleven to one. At first contact: the men were ordered to keep the road, and the General kept them in it. At the break: most of the army ran "by one common consent," and the game does not mock it. At the river: about a hundred rallied beyond the ford. The game does not say any of these things happened to you.',
  "The what-if. Staying in the road and being cut down is the game's frame, not a record of any man. The outline's rule that the outcome does not change with the choice is kept: the army was beaten whatever any one man did.",
  'Present-day nations. The Little Traverse Bay Bands of Odawa Indians, the Grand Traverse Band of Ottawa and Chippewa Indians, the Citizen Potawatomi Nation, the Wyandotte Nation, the Absentee-Shawnee Tribe, the Delaware Nation and the Seneca-Cayuga Nation are named because their own sites loaded on 10 December 2026; the line says they are here today and nothing more. The Little Traverse Bay Bands\' "Our Land and Culture" file is image-only and was not read, and the Grand Traverse Band\'s timeline begins in the 1830s. No nation was contacted and none reviewed this mission, and no nation is credited with any act in the battle.',
  "What was re-read at data lock (10 December 2026). Orme's journal (the second ford, the fire, the rout, the retreat, the 6 July entry), the two French relations (the refusal, \"laisserez-vous aller notre pere seul,\" the loss figures, \"avant d'avoir pu gagner son poste\"), Washington's letter of 18 July to his brother, the Battlefield Trust page, the Citizen Potawatomi Nation's entry, the Dictionary of Canadian Biography on Langlade and the seven nations' home pages. Carried from the earlier research and not re-read: Burd's report and Sargent's survey, the first brigade's roster, Washington's letter to his mother and the return of 877.",
];

const SOURCES: SourceRef[] = [
  SARGENT,
  ABT,
  WASHINGTON_JA,
  CPN_ENTRY,
  DCB_LANGLADE,
  NPS_BRADDOCK,
  LTBB,
  GTB,
  CPN,
  WYANDOTTE,
  ABSENTEE,
  DELAWARE_NATION,
  SENECA_CAYUGA,
];

export const M5: MissionDef = {
  schemaVersion: 3,
  id: 'a2-monongahela',
  act: 2,
  order: 5,
  title: 'The Flying Column',
  date: { start: '1755-07-09', label: 'July 9, 1755' },
  place: {
    name: 'The Monongahela, eight miles from Fort Duquesne',
    region: "Colony of Pennsylvania, by Pennsylvania's claim",
    // A reference coordinate near the field, now the town of Braddock; not a survey point.
    lat: 40.4,
    lon: -79.86,
  },
  role: PROVINCIAL,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-03-frontier',
    terrain: 'set-03-frontier-m6',
    sizeMeters: [900, 900],
    spawn: at(-264, 6, 90),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 11, weather: 'clear', season: 'summer' },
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
      id: 'fc-dead',
      when: playerDead,
      outcome: 'o-fail-down',
      message:
        'You were killed on the road. The returns count 877 British and provincial killed or wounded, and no source follows any one man.',
    },
  ],
  checkpoints: [
    { id: 'cp-ford', label: 'The second ford, about eleven' },
    { id: 'cp-contact', label: 'The head of the column' },
    { id: 'cp-fire', label: 'The road, in the smoke' },
    { id: 'cp-river', label: 'The river' },
  ],
  outcomes: [
    {
      id: 'o-pass-carried',
      kind: 'pass',
      title: 'Across with a Wounded Officer',
      summary:
        'You helped a wounded officer from the road and crossed the river to the rally post. The army was beaten whatever any one man did.',
    },
    {
      id: 'o-pass-rally',
      kind: 'pass',
      title: 'The Rally Post',
      summary:
        'You crossed the river to the rally post with the few who came. The army was beaten whatever any one man did.',
    },
    {
      id: 'o-fail-down',
      kind: 'fail',
      title: 'Down on the Road',
      summary: 'You were killed in the road. No source follows any one man.',
    },
    {
      id: 'o-wi-road',
      kind: 'whatif',
      title: 'Stand and Be Cut Down',
      summary:
        'You stayed in the road until the fire closed round you. The game ends your day here; no source says what any one man did there.',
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
