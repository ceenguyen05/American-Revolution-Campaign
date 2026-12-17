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
  StageDef,
  Tone,
  Transform,
  Vec3,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M7, The Distributor (14 August to 17 December 1765, Boston). Source of truth for the beats,
 * numbers and wording is docs/missions/m07-the-distributor.md; the dialogue ids below (d-intro,
 * d-sheriff ...) are the script's ids. Rulings: docs/decisions/0022-act-iii-outline-decisions.md
 * (neutral wording, no unsourced beat shown as fact) and the Boston research doc
 * docs/research/battles/boston-1765-1773.md.
 *
 * Two stages on the same crop of location set #4 (S6b, King Street and Dock Square, 900 x 600 m,
 * 0.54 km2): stage 1 is August (summer), stage 2 is the Liberty Tree at noon on 17 December
 * (winter, bare elm), handed off with `enterStage`. The player is Andrew Oliver, a fixed real
 * person, unarmed. Coordinates are map-local metres, origin at the crop centre, +x east, +z
 * south (-z north), heading 0 = north, clockwise. Every position is a blockout value: no source
 * locates Oliver's house, the stamp-office building or the route between them, and the real
 * distances from the elm to Fort Hill are folded to about 300 m.
 *
 * Native content: none. No source opened places a Native person in Boston in these events, so
 * no actor, group or role is Native and no `camp` is set.
 *
 * Crowd wording (ADR 0022): the narrator never says who gave an order. The only man of the
 * crowd the sources name is Ebenezer McIntosh; he speaks no line. The Loyal Nine are not named.
 * Oliver's own words come from his letters as Bell's post quotes them, and appear only in
 * narrator lines with an `attested` source. Every spoken line of Oliver, the Sheriff, the clerk
 * and the household is invented and said so in the History Notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014: an export would unlock it after M12). It
 * is listed in ./unreleased.ts and covered by tests/unit/mission-data-m07.test.ts.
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
const box = (id: string, x: number, z: number, sx: number, sy: number, sz: number): ZoneDef => ({
  id,
  shape: 'box',
  center: v(x, z),
  size: { x: sx, y: sy, z: sz },
});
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
const hour = (h: number, transitionSeconds: number): Action => ({
  do: 'setEnvironment',
  hour: h,
  transitionSeconds,
});
const startTimer = (name: string, seconds: number): Action => ({
  do: 'startTimer',
  timer: name,
  seconds,
});
const cancelTimer = (name: string): Action => ({ do: 'cancelTimer', timer: name });
const show = (id: string): Action => ({ do: 'showMarker', marker: id });
const hide = (id: string): Action => ({ do: 'hideMarker', marker: id });
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const despawnActor = (actor: string): Action => ({ do: 'despawnActor', actor });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10)
// ---------------------------------------------------------------------------

const MHS: SourceRef = {
  title:
    "Massachusetts Historical Society, The 259th Anniversary of Boston's Liberty Tree (John Rowe's diary and Cyrus Baldwin's letter)",
  url: 'https://www.masshist.org/beehiveblog/2024/08/the-259th-anniversary-of-bostons-liberty-tree',
};
const NPS_STAMP: SourceRef = {
  title: 'National Park Service, Anger and Opposition to the Stamp Act',
  url: 'https://www.nps.gov/articles/000/anger-and-opposition-to-the-stamp-act.htm',
};
const BELL: SourceRef = {
  title: "J. L. Bell, Boston 1775, Andrew Oliver's August resignation (25 August 2015)",
  url: 'https://boston1775.blogspot.com/2015/08/andrew-olivers-august-resignation.html',
};
const ABT: SourceRef = {
  title: 'American Battlefield Trust, Andrew Oliver',
  url: 'https://www.battlefields.org/learn/biographies/andrew-oliver',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula (captionDurationMs), so no line sets
// durationMs. Oliver's recorded words appear only in narrator lines with a source; the lines he,
// the Sheriff, the clerk and the household speak are invented.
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
  'd-intro': [
    l(
      'narrator',
      "Boston, 14 August 1765. Parliament's Stamp Act takes effect on 1 November, and Andrew Oliver has taken the post of stamp distributor for the province.",
      'neutral',
    ),
    l(
      'narrator',
      'The American Battlefield Trust says that he "privately opposed the legislation, he publicly supported it."',
      'neutral',
      { attested: ABT },
    ),
    l(
      'narrator',
      'At dawn a figure marked A. O. hangs from the elm at Essex and Orange Streets. Beside it hangs a boot with a devil climbing out of it.',
      'neutral',
    ),
    l(
      'narrator',
      'A notice reads, "He that takes this down is an enemy to his country."',
      'neutral',
      { attested: NPS_STAMP },
    ),
  ],
  'd-day-start': [
    l(
      'clerk',
      'Sir, there is a figure on the elm with your initials on it. The street is filling.',
      'afraid',
      { to: 'player' },
    ),
    l('player', 'Who hung it? Has anyone taken it down?', 'neutral', { to: 'clerk' }),
    l(
      'clerk',
      'No, sir. There is a notice pinned to it. Whoever touches it is called an enemy to his country.',
      'afraid',
      { to: 'player' },
    ),
    l(
      'narrator',
      'You can walk to the elm and see it for yourself, or stay and wait for news.',
      'neutral',
    ),
  ],
  'd-elm': [
    l(
      'narrator',
      'Cyrus Baldwin wrote that it hung "alday" over the main street, with a boot behind it and "the Devil Crawling out."',
      'neutral',
      { attested: MHS },
    ),
    l(
      'narrator',
      'The Park Service says the boot stands for Lord Bute, a former prime minister.',
      'neutral',
      { attested: NPS_STAMP },
    ),
    l(
      'narrator',
      'On the figure\'s breast is a verse that ends, "And now I have hangd myself."',
      'neutral',
      {
        attested: MHS,
      },
    ),
  ],
  'd-sheriff': [
    l(
      'sheriff',
      'Mr. Oliver. I went to the elm with another officer and asked leave to take that figure down. They would not hear of it.',
      'neutral',
      { to: 'player' },
    ),
    l('player', 'Will you try again?', 'neutral', { to: 'sheriff' }),
    l(
      'sheriff',
      'Not alone, sir. There are more of them every hour, and I cannot clear a street by myself.',
      'exhausted',
      { to: 'player' },
    ),
    l(
      'narrator',
      'Baldwin wrote that the Sheriff "askd liberty to take it dow but to no purpose."',
      'neutral',
      { attested: MHS },
    ),
  ],
  'd-n1-excused': [
    l(
      'narrator',
      'You begin a request to the Treasury "to be excused from executing the Office of Distributor of the Stamps," the words Oliver used the next day.',
      'neutral',
      { attested: BELL },
    ),
  ],
  'd-n1-council': [
    l(
      'narrator',
      'You send a clerk to the Council. Hutchinson wrote that the Council warned Oliver of the danger. Oliver wrote that the Government was "not being able to afford me any help."',
      'neutral',
      { attested: BELL },
    ),
  ],
  'd-n1-wait': [
    l('narrator', 'You stay in. From an upper window you can hear the street.', 'neutral'),
  ],
  'd-wi-door': [
    l(
      'narrator',
      'You stand at your own door and will not be moved. No source in hand says what a refusal would have brought. Oliver wrote only that he "stood the attack."',
      'neutral',
      { attested: BELL },
    ),
  ],
  'd-afternoon': [
    l('narrator', 'The afternoon goes by, and the figure stays on the elm.', 'neutral'),
  ],
  'd-dusk': [
    l(
      'narrator',
      'Baldwin wrote that "after sun sett the North gave up & the South keept not back."',
      'neutral',
      { attested: MHS },
    ),
    l(
      'narrator',
      'The Historical Society adds that the Sheriff began to read a proclamation ordering the crowd to disperse, and that it angered them more.',
      'neutral',
      { attested: MHS },
    ),
    l(
      'narrator',
      'Ebenezer McIntosh, a shoemaker, led them. The Park Service counts 40 to 50 artisans, laborers and mariners at the start.',
      'neutral',
      { attested: NPS_STAMP },
    ),
    l(
      'narrator',
      'They cut the figure down and carried it, Rowe wrote, "in Triumph" past the Town House and round by Oliver\'s dock.',
      'neutral',
      { attested: MHS },
    ),
    l(
      'narrator',
      'At the dock they pulled down a new building that some thought was meant for a stamp office. On Fort Hill they burned the figure.',
      'neutral',
      { attested: NPS_STAMP },
    ),
    l('narrator', 'That should have ended it, the Park Service says. It did not.', 'neutral', {
      attested: NPS_STAMP,
    }),
  ],
  'd-crowd-near': [
    l(
      'narrator',
      'The crowd comes up the street to your gate. The Park Service says they "pulled down Oliver\'s fences, broke windows, destroyed furniture, drank his wine, and stripped his trees of fruit."',
      'neutral',
      { attested: NPS_STAMP },
    ),
    l(
      'narrator',
      "No account says where Oliver stood. From here the night is the game's.",
      'neutral',
    ),
  ],
  'd-n2-speak': [
    l('narrator', 'You open the door and speak to them.', 'neutral'),
    l('player', 'I have sold no stamps. I ask you to leave my family alone.', 'determined'),
    l('narrator', 'Voices answer, but the noise swallows the words. Nobody goes home.', 'neutral'),
  ],
  'd-n2-bar': [
    l('narrator', 'You bar the door and take your household to the back rooms.', 'neutral'),
    l('household-w', 'Will they come in?', 'afraid', { to: 'player' }),
    l('player', 'Stay here and keep the boy by you.', 'determined', { to: 'household-w' }),
  ],
  'd-n2-back': [
    l('narrator', 'You take your household through the house toward the back lane.', 'neutral'),
  ],
  'd-n2-window': [
    l('player', "This is the King's office. You have no right here!", 'angry', {
      delivery: 'shout',
    }),
    l('narrator', 'The noise doubles. The windows are next.', 'neutral'),
  ],
  'd-n2-hesitate': [
    l(
      'narrator',
      'You stand at the door and cannot decide. Your household goes to the back rooms without waiting for you.',
      'neutral',
    ),
  ],
  'd-windows': [l('narrator', 'Windows break. Furniture comes out into the yard.', 'neutral')],
  'd-leave': [
    l(
      'narrator',
      'No account says when the crowd went away. The house was damaged, not burned.',
      'neutral',
    ),
  ],
  'd-morning': [
    l(
      'narrator',
      '15 August. Hutchinson wrote that Oliver, "Despairing of protection, and finding his family in terror and great distress," resolved to resign.',
      'neutral',
      { attested: BELL },
    ),
    l('player', 'I will write today.', 'neutral'),
  ],
  'd-n3-waterhouse': [
    l(
      'narrator',
      'You write to Samuel Waterhouse that you have asked to be excused from the office, and that you will not give out the stamps, only "secure them for the Crown."',
      'neutral',
      { attested: BELL },
    ),
  ],
  'd-n3-ingersoll': [
    l(
      'narrator',
      'You write to Jared Ingersoll that you stood "a single man against a whole People," with the Government "not being able to afford me any help."',
      'neutral',
      { attested: BELL },
    ),
  ],
  'd-n3-later': [
    l(
      'narrator',
      'You put the letter off. On 16 August Governor Bernard heard that gentlemen were urging Oliver to say publicly that he would resign, or his house would be destroyed. Bernard had left town, so he was passing on hearsay.',
      'neutral',
      { attested: BELL },
    ),
  ],
  'd-n3-hesitate': [
    l(
      'narrator',
      'You sit with the pen until you must write something. The letter goes out before evening.',
      'neutral',
    ),
  ],
  'd-tree-start': [
    l(
      'narrator',
      '17 December. A call goes round Boston for the Sons of Liberty to meet at the Liberty Tree at noon and hear Oliver resign in public, under oath.',
      'neutral',
    ),
    l('narrator', 'The elm is bare. The weather that day is not recorded.', 'neutral'),
  ],
  'd-tree-near': [
    l(
      'narrator',
      'Townsmen are gathered under the elm. What was said there, and who took the oath from you, is in none of the sources opened.',
      'neutral',
    ),
  ],
  'd-n4-oath': [
    l(
      'narrator',
      'You step forward and make your resignation in public. The words of the oath are not recorded.',
      'neutral',
    ),
    l(
      'player',
      'I will not act as stamp distributor for this province, now or later.',
      'determined',
    ),
  ],
  'd-n4-paper': [
    l(
      'narrator',
      'You send a written paper in your place. Whether the crowd would have taken it, no source says.',
      'neutral',
    ),
  ],
  'd-n4-refuse': [
    l('narrator', 'You do not go. No source in hand says what would have followed.', 'neutral'),
  ],
  'd-n4-hesitate': [
    l(
      'narrator',
      'You stand at the edge of the crowd until it is plain what is wanted. Then you go forward.',
      'neutral',
    ),
  ],
  'd-end': [
    l(
      'narrator',
      "Oliver's house was damaged, not burned. Twelve of the thirteen stamp distributors in the colonies resigned before they handed out a single stamp.",
      'neutral',
      { attested: NPS_STAMP },
    ),
    l('narrator', 'Parliament repealed the Stamp Act in March 1766.', 'neutral'),
    l('narrator', 'Oliver became lieutenant governor in 1771 and died in 1774.', 'neutral', {
      attested: ABT,
    }),
  ],
};

// ---------------------------------------------------------------------------
// Roles and cards
// ---------------------------------------------------------------------------

const REGION = 'Province of Massachusetts Bay';
const PLACE_NAME = 'Boston';

/** Andrew Oliver: a fixed real man, unarmed. No weapon, no cartridges. */
const OLIVER: RoleDef = {
  title: 'Andrew Oliver, merchant, provincial secretary and stamp distributor',
  historicalFigure: 'oliver-andrew',
  sex: 'male',
  side: 'loyalist',
  outfit: 'civilian-gentleman',
  loadout: [],
};

const cardAction = (iso: string, label: string, seconds: number, text?: string): Action => ({
  do: 'showCard',
  card: { date: { start: iso, label }, place: { name: PLACE_NAME, region: REGION } },
  ...(text === undefined ? {} : { text }),
  seconds,
});
const MORNING_CARD = cardAction('1765-08-14', 'August 14, 1765, morning', 4);
const DUSK_CARD = cardAction('1765-08-14', 'August 14, 1765, after sunset', 4);
const LETTER_CARD = cardAction('1765-08-15', 'August 15, 1765, afternoon', 4);
const SACK_CARD = cardAction(
  '1765-08-26',
  'August 26, 1765',
  6,
  'On 26 August a crowd wrecked Lt. Gov. Hutchinson\'s house. He wrote that "nothing Remained but bare walls and floor."',
);

// ---------------------------------------------------------------------------
// Maps: set #4, the S6b crop (King Street and Dock Square), 900 x 600 m (0.54 km2). The elm, the
// dock and Fort Hill are folded together (real distances are 0.5 to 0.8 km). Stage 2 reuses the
// same crop for the winter scene at the Liberty Tree.
// ---------------------------------------------------------------------------

const ELM_X = -130;
const ELM_Z = 45;

const zones: ZoneDef[] = [
  circle('z-yard', 0, -2, 24, "Oliver's yard"),
  circle('z-gate', 0, 16, 6),
  circle('z-door', 0, -28, 4),
  box('z-front', 0, -36, 22, 8, 10),
  box('z-safe', 0, -49, 20, 8, 8),
  circle('z-lane', 0, -92, 14),
  circle('z-elm-view', -105, 35, 25),
  circle('z-elm-crowd', ELM_X, ELM_Z, 12),
  circle('z-dock', 300, 60, 30),
  circle('z-fort-hill', 345, 170, 40),
];

const markers: MarkerDef[] = [
  marker('m-elm', 'The elm at Essex and Orange', v(ELM_X, ELM_Z)),
  marker('m-gate', 'The gate', v(0, 16)),
  marker('m-safe', 'The back rooms', v(0, -49)),
  marker('m-lane', 'The back lane', v(0, -92)),
  marker('m-desk', 'Your desk', v(-8, -46)),
  marker('m-front', 'The front of the house', v(0, -30), false),
  marker('m-coach', 'The coach house', v(34, -8), false),
  marker('m-street-east', 'The street, east', v(150, 30), false),
  marker('m-dock', "Oliver's dock", v(300, 60), false),
  marker('m-fort-hill', 'Fort Hill', v(345, 170), false),
];

const paths: PathDef[] = [
  path('p-sheriff', [v(-70, 40), v(-30, 30), v(0, 18)]),
  path('p-crowd-leave', [v(0, 20), v(120, 30), v(300, 40), v(430, 40)]),
];

const stage2Zones: ZoneDef[] = [
  circle('z-tree', ELM_X, ELM_Z, 8, 'The Liberty Tree'),
  circle('z-tree-crowd', ELM_X, ELM_Z, 28),
];
const stage2Markers: MarkerDef[] = [marker('m-tree', 'The Liberty Tree', v(ELM_X, ELM_Z))];

const stages: StageDef[] = [
  {
    id: 'st-tree',
    map: {
      pack: 'set-04-boston',
      terrain: 'set-04-boston-m2',
      sizeMeters: [900, 600],
      spawn: at(-10, 105, 290),
      zones: stage2Zones,
      markers: stage2Markers,
      paths: [],
    },
    card: {
      date: { start: '1765-12-17', label: 'December 17, 1765, noon' },
      place: { name: 'The Liberty Tree, Boston', region: REGION },
    },
    // The date is not in doubt, the weather is not recorded: overcast is the game's choice.
    environment: { startHour: 12, weather: 'overcast', season: 'winter' },
  },
];

// ---------------------------------------------------------------------------
// Cast (script 8). Nobody here is Native, so no `camp` is set anywhere. The household and the
// clerk are composites, said so in the History Notes; the Sheriff is unnamed because none of the
// sources opened names him.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'clerk',
    name: 'Your clerk',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(0, -26, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'household-w',
    name: 'A woman of your household',
    character: 'civilian-woman-middling',
    side: 'civilian',
    spawn: at(-6, -36, 180),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'household-b',
    name: 'A boy of your household',
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(4, -36, 180),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'household-s',
    name: 'A servant',
    character: 'civilian-woman-working',
    side: 'civilian',
    spawn: at(8, -38, 180),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'sheriff',
    name: 'The Sheriff',
    character: 'civilian-gentleman',
    side: 'civilian',
    spawn: at(-70, 40, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'mcintosh',
    name: 'Ebenezer McIntosh',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(150, 30, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'mcintosh-ebenezer',
    initial: false,
  },
];

/** Crowds are unarmed: no firearm, no fire, nobody is anybody's target. */
const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-elm-crowd',
    side: 'civilian',
    unit: 'Townspeople at the elm (12 shown of many)',
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'sailor', 'civilian-gentleman', 'civilian-boy'],
    count: 12,
    formation: 'crowd',
    spawn: at(ELM_X, ELM_Z, 0),
    behavior: 'crowd:z-elm-crowd',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-crowd',
    side: 'civilian',
    unit: "The crowd at Oliver's house (26 shown; the Park Service says 40 to 50 at the start)",
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'sailor', 'civilian-artisan'],
    count: 26,
    formation: 'crowd',
    spawn: at(150, 30, 270),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-tree',
    side: 'civilian',
    unit: 'Townsmen at the Liberty Tree (16 shown)',
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'sailor', 'civilian-gentleman', 'civilian-artisan'],
    count: 16,
    formation: 'crowd',
    spawn: at(ELM_X, ELM_Z, 0),
    behavior: 'crowd:z-tree-crowd',
    initial: false,
    stage: 'st-tree',
    npc: { ...CROWD_NPC },
  },
];

const HOUSEHOLD = ['household-w', 'household-b', 'household-s'] as const;
/** The same order to all three of the household. */
const household = (behavior: string): Action[] => HOUSEHOLD.map((id) => behave(id, behavior));
/** All three of the household stand inside one zone. */
const allIn = (zone: string): Condition => all(...HOUSEHOLD.map((id) => inZone(zone, id)));
/** Sheltered: all three in the back rooms or all three in the back lane (live). */
const shelteredNow: Condition = any(allIn('z-safe'), allIn('z-lane'));

// ---------------------------------------------------------------------------
// Cutscenes (script 12). Shots are blockout positions. Sounds are `cues`, timed from the
// cutscene's start.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -100, y: 3, z: 75 }, lookAt: { x: ELM_X, y: 6, z: ELM_Z }, seconds: 14 },
  {
    from: { x: -118, y: 3.5, z: 56 },
    lookAt: { x: ELM_X, y: 5, z: ELM_Z },
    to: { x: -124, y: 4, z: 52 },
    seconds: 14,
  },
  { from: { x: -40, y: 3, z: 25 }, lookAt: { x: 0, y: 3, z: -30 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-dusk',
    dialogue: 'd-dusk',
    cues: [
      { at: 1, sound: 'snd-crowd-roar' },
      { at: 24, sound: 'snd-timber-fall' },
      { at: 34, sound: 'snd-fire-crackle' },
    ],
    shots: [
      { from: { x: -100, y: 4, z: 72 }, lookAt: { x: ELM_X, y: 5, z: ELM_Z }, seconds: 11 },
      { from: { x: -60, y: 3, z: 50 }, lookAt: { x: -10, y: 2, z: 38 }, seconds: 11 },
      { from: { x: 250, y: 5, z: 72 }, lookAt: { x: 270, y: 3, z: 40 }, seconds: 11 },
      { from: { x: 300, y: 8, z: 130 }, lookAt: { x: 345, y: 5, z: 170 }, seconds: 11 },
    ],
  },
  {
    id: 'c-oath',
    dialogue: 'd-n4-oath',
    shots: [
      { from: { x: -100, y: 3, z: 75 }, lookAt: { x: ELM_X, y: 4, z: ELM_Z }, seconds: 8 },
      { from: { x: -110, y: 2, z: 52 }, lookAt: { x: ELM_X, y: 3, z: ELM_Z }, seconds: 8 },
      { from: { x: -90, y: 6, z: 20 }, lookAt: { x: ELM_X, y: 6, z: ELM_Z }, seconds: 8 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: -40, y: 3, z: 15 }, lookAt: { x: 0, y: 3, z: -40 }, seconds: 10 },
      { from: { x: -100, y: 5, z: 80 }, lookAt: { x: ELM_X, y: 8, z: ELM_Z }, seconds: 10 },
      { from: { x: -60, y: 30, z: 120 }, lookAt: { x: 100, y: 0, z: 0 }, seconds: 10 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): four primary, three optional
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-day',
    text: 'Decide what to do while the figure hangs on the elm.',
    kind: 'primary',
    initiallyActive: true,
    completeWhen: flag('n1-done'),
  },
  {
    id: 'o-night',
    text: 'Get through the night with your household unharmed.',
    kind: 'primary',
    marker: 'm-safe',
    completeWhen: flag('crowd-gone'),
  },
  {
    id: 'o-letter',
    text: 'Write your letter of 15 August.',
    kind: 'primary',
    marker: 'm-desk',
    completeWhen: all(flag('letter-done'), not(flag('letter-late'))),
    failWhen: flag('letter-late'),
  },
  {
    id: 'o-tree',
    text: 'Be at the Liberty Tree at noon on 17 December.',
    kind: 'primary',
    marker: 'm-tree',
    completeWhen: flag('tree-done'),
  },
  {
    id: 'o-elm',
    text: 'Look at the figure on the elm yourself.',
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-elm',
    completeWhen: flag('elm-seen'),
  },
  {
    id: 'o-sheriff',
    text: 'Hear what the Sheriff has to say.',
    kind: 'optional',
    marker: 'm-gate',
    completeWhen: flag('sheriff-heard'),
  },
  {
    id: 'o-calm',
    text: 'Keep your household together and calm.',
    kind: 'optional',
    marker: 'm-safe',
    completeWhen: all(flag('crowd-gone'), not(flag('provoked')), shelteredNow),
    failWhen: flag('provoked'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. N2 has no historical option on purpose: no source says what Oliver did at his door (the
// validator's one accepted warning). Nothing here changes anything outside M7 (the choices never
// change M8).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-day',
    prompt:
      'The Sheriff could not get the figure down, and the crowd at the elm is growing. The Governor has left town. What do you do before night?',
    speaker: 'narrator',
    options: [
      {
        id: 'excused',
        label: 'Write to the Treasury to ask to be excused',
        detail: 'On the 15th Oliver wrote that he had asked this.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You asked to be excused from the office, as Oliver did.',
        do: [say('d-n1-excused'), setFlag('asked-excused'), setFlag('n1-done')],
      },
      {
        id: 'council',
        label: 'Send to the Council for help',
        detail: 'Hutchinson says the Council warned Oliver. No help came.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You sent to the Council. No help came.',
        do: [say('d-n1-council'), setFlag('sent-council'), setFlag('n1-done')],
      },
      {
        id: 'wait',
        label: 'Stay in and wait',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stayed in and waited for night.',
        do: [say('d-n1-wait'), setFlag('n1-done')],
      },
      {
        id: 'door',
        label: 'Stand at the door and refuse to be moved',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You stood at your own door and refused to be moved.',
        do: [say('d-wi-door'), end('o-wi-door')],
      },
    ],
    hesitate: {
      summary: 'You let the day pass without deciding.',
      gradeWeight: -0.25,
      do: [say('d-n1-wait'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-night',
    prompt:
      'The crowd is in your yard and the fences are coming down. Your household is in the front rooms.',
    speaker: 'narrator',
    options: [
      {
        id: 'speak',
        label: 'Open the door and speak to them',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You opened the door and spoke. The noise drowned you out.',
        do: [
          say('d-n2-speak'),
          ...household('goto:m-safe'),
          setFlag('n2-done'),
          startTimer('t-fence', 6),
          startTimer('t-windows', 40),
        ],
      },
      {
        id: 'bar',
        label: 'Bar the door and keep the family in the back rooms',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.75,
        summary: 'You barred the door and kept your household in the back rooms.',
        do: [
          say('d-n2-bar'),
          ...household('goto:m-safe'),
          setFlag('n2-done'),
          startTimer('t-fence', 6),
          startTimer('t-windows', 40),
        ],
      },
      {
        id: 'back',
        label: 'Take the family out by the back',
        tone: 'neutral',
        gradeWeight: 0.75,
        summary: 'You took your household out by the back lane.',
        do: [
          say('d-n2-back'),
          ...household('follow:player'),
          show('m-lane'),
          setFlag('n2-done'),
          startTimer('t-fence', 6),
          startTimer('t-windows', 55),
        ],
      },
      {
        id: 'window',
        label: "Call from a window that the office is the King's",
        tone: 'dark',
        gradeWeight: -1,
        summary: "You shouted from a window that the office was the King's.",
        do: [
          say('d-n2-window'),
          ...household('follow:player'),
          show('m-safe'),
          setFlag('provoked'),
          setFlag('n2-done'),
          startTimer('t-fence', 3),
          startTimer('t-windows', 10),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze at the door while your household moved without you.',
      gradeWeight: -0.25,
      do: [
        say('d-n2-hesitate'),
        ...household('goto:m-safe'),
        setFlag('n2-done'),
        startTimer('t-fence', 6),
        startTimer('t-windows', 40),
      ],
    },
  },
  {
    id: 'n-letter',
    prompt:
      'It is the afternoon of 15 August. You must write today, and you must choose your words.',
    speaker: 'narrator',
    options: [
      {
        id: 'waterhouse',
        label: 'Write that you will only secure the stamps for the Crown',
        detail: 'Oliver wrote this to Samuel Waterhouse.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You wrote that you would only secure the stamps for the Crown.',
        do: [say('d-n3-waterhouse'), setFlag('letter-done'), setFlag('n3-done')],
      },
      {
        id: 'ingersoll',
        label: 'Write that you stood alone and the Government could not help',
        detail: 'Oliver wrote this to Jared Ingersoll.',
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You wrote that you stood alone and the Government could not help.',
        do: [say('d-n3-ingersoll'), setFlag('letter-done'), setFlag('n3-done')],
      },
      {
        id: 'later',
        label: 'Put the letter off a day',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You put the letter off a day.',
        do: [say('d-n3-later'), setFlag('letter-late'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You sat over the paper until the day was nearly gone.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('letter-done'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-tree',
    prompt:
      'Townsmen wait under the Liberty Tree for the public resignation you were called to make.',
    speaker: 'narrator',
    options: [
      {
        id: 'oath',
        label: 'Step forward and take the oath',
        detail: 'The call was for a public resignation, under oath.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You resigned in public, under oath, at the Liberty Tree.',
        do: [cutscene('c-oath'), setFlag('oath-done'), setFlag('tree-done')],
      },
      {
        id: 'paper',
        label: 'Send a written paper in your place',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You sent a written paper instead of going yourself.',
        do: [say('d-n4-paper'), setFlag('paper-done'), setFlag('tree-done')],
      },
      {
        id: 'refuse',
        label: 'Refuse to go',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You refused to go to the Liberty Tree.',
        do: [say('d-n4-refuse'), end('o-wi-refuse')],
      },
    ],
    hesitate: {
      summary: 'You hung back at the edge of the crowd, then went forward.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('oath-done'), setFlag('tree-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene or card is a hold, so the actions after it
// wait for it to end, and the dialogue of a cutscene counts as done when it ends. No weapon is
// carried, so there is no alertness and no fire.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- Beat 1: 14 August, the day of the effigy ---
  {
    id: 'tr-start',
    when: objective('o-day', 'active'),
    do: [
      MORNING_CARD,
      checkpoint('cp-start'),
      sound('snd-crowd-murmur', 'm-elm'),
      say('d-day-start'),
      startTimer('t-sheriff', 40),
    ],
  },
  {
    id: 'tr-elm-seen',
    when: inZone('z-elm-view'),
    do: [setFlag('elm-seen'), say('d-elm')],
  },
  {
    id: 'tr-sheriff-spawn',
    when: timer('t-sheriff'),
    do: [
      spawnActor('sheriff'),
      behave('sheriff', 'goto:m-gate'),
      objectiveOn('o-sheriff'),
      startTimer('t-sheriff-wait', 150),
    ],
  },
  {
    id: 'tr-sheriff-talk',
    when: interact('sheriff'),
    do: [setFlag('sheriff-heard'), cancelTimer('t-sheriff-wait'), say('d-sheriff')],
  },
  {
    id: 'tr-n1',
    when: any(done('d-sheriff'), timer('t-sheriff-wait')),
    do: [{ do: 'startChoice', node: 'n-day' }],
  },
  {
    id: 'tr-afternoon',
    when: flag('n1-done'),
    do: [
      checkpoint('cp-sheriff'),
      despawnActor('sheriff'),
      hour(17.6, 25),
      say('d-afternoon'),
      startTimer('t-dusk', 28),
    ],
  },
  // --- Beat 2: the night. One list: card, cutscene, then the crowd walks to the gate. ---
  {
    id: 'tr-dusk',
    when: timer('t-dusk'),
    do: [
      DUSK_CARD,
      hour(19.4, 2),
      despawn('g-elm-crowd'),
      hide('m-elm'),
      cutscene('c-dusk'),
      spawn('g-crowd'),
      spawnActor('mcintosh'),
      behave('g-crowd', 'goto:m-gate'),
      behave('mcintosh', 'goto:m-gate'),
      objectiveOn('o-night'),
      objectiveOn('o-calm'),
      show('m-safe'),
      checkpoint('cp-night'),
      hour(20.2, 40),
      sound('snd-crowd-roar', 'm-street-east'),
    ],
  },
  {
    id: 'tr-crowd-near',
    when: inZone('z-yard', 'g-crowd'),
    do: [
      behave('g-crowd', 'crowd:z-yard'),
      setFlag('crowd-here'),
      sound('snd-crowd-roar', 'm-gate'),
      say('d-crowd-near'),
    ],
  },
  {
    id: 'tr-n2',
    when: done('d-crowd-near'),
    do: [{ do: 'startChoice', node: 'n-night' }],
  },
  {
    id: 'tr-fence',
    when: timer('t-fence'),
    do: [sound('snd-timber-fall', 'm-gate'), startTimer('t-coach', 12)],
  },
  {
    id: 'tr-coach',
    when: timer('t-coach'),
    do: [sound('snd-timber-fall', 'm-coach')],
  },
  {
    // Everyone stays where he is once the windows go: a household in the front rooms then is a
    // household harmed (fc-harm), and the sheltered test is live, so no flag race.
    id: 'tr-windows',
    when: timer('t-windows'),
    do: [
      setFlag('windows'),
      sound('snd-glass-break', 'm-front'),
      ...household('idle'),
      say('d-windows'),
      startTimer('t-leave', 40),
    ],
  },
  {
    id: 'tr-leave',
    when: timer('t-leave'),
    do: [
      behave('g-crowd', 'retreat:p-crowd-leave'),
      behave('mcintosh', 'retreat:p-crowd-leave'),
      say('d-leave'),
      startTimer('t-despawn', 25),
    ],
  },
  {
    id: 'tr-gone',
    when: timer('t-despawn'),
    do: [despawn('g-crowd'), despawnActor('mcintosh'), setFlag('crowd-gone')],
  },
  // --- Beat 3: 15 August, the letter ---
  {
    id: 'tr-morning',
    when: flag('crowd-gone'),
    do: [
      checkpoint('cp-sheltered'),
      LETTER_CARD,
      hour(15, 2),
      hide('m-safe'),
      hide('m-lane'),
      objectiveOn('o-letter'),
      show('m-desk'),
      say('d-morning'),
    ],
  },
  {
    id: 'tr-desk',
    when: interact('m-desk'),
    do: [hide('m-desk'), { do: 'startChoice', node: 'n-letter' }],
  },
  // --- Beat 4: 17 December, the Liberty Tree. One list: card, stage, then the crowd. ---
  {
    id: 'tr-tree',
    when: flag('n3-done'),
    do: [
      SACK_CARD,
      { do: 'enterStage', stage: 'st-tree' },
      spawn('g-tree'),
      objectiveOn('o-tree'),
      show('m-tree'),
      checkpoint('cp-tree'),
      say('d-tree-start'),
    ],
  },
  {
    id: 'tr-tree-near',
    when: inZone('z-tree-crowd'),
    do: [setFlag('at-tree'), say('d-tree-near')],
  },
  {
    id: 'tr-n4',
    when: done('d-tree-near'),
    do: [{ do: 'startChoice', node: 'n-tree' }],
  },
  // --- The close ---
  {
    id: 'tr-end-late',
    when: all(flag('tree-done'), flag('letter-late')),
    do: [cutscene('c-end'), end('o-pass-late')],
  },
  {
    id: 'tr-end-paper',
    when: all(flag('tree-done'), flag('paper-done'), not(flag('letter-late'))),
    do: [cutscene('c-end'), end('o-pass-paper')],
  },
  {
    id: 'tr-end-oath',
    when: all(flag('tree-done'), not(flag('paper-done')), not(flag('letter-late'))),
    do: [cutscene('c-end'), end('o-pass-oath')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "The Stamp Act was to take effect on 1 November 1765. On 14 August a figure of the Boston distributor, Andrew Oliver, hung from an elm all day. After sunset a crowd led by the shoemaker Ebenezer McIntosh cut it down, carried it past the Town House to Oliver's dock, pulled down a building thought to be meant as a stamp office, burned the figure on Fort Hill, and then wrecked Oliver's fences and house. No one is recorded as hurt. On 15 August Oliver wrote that he had asked to be excused from the office. A call went out for him to resign in public, under oath, at the Liberty Tree on 17 December. Twelve of the thirteen distributors resigned before any stamps were handed out.";

const DRAMATIZED: string[] = [
  "Oliver's choices, his household, the Sheriff's words and where Oliver stood that night are invented; no account says where he was.",
  "The words of the oath are not recorded. The line the player speaks is the game's.",
  'The game folds the elm, the dock and Fort Hill to about 300 meters. The real streets are farther.',
];

const LIMITS: string[] = [
  'Where Oliver was on the night of 14 August. Hutchinson wrote that his family was in "terror and great distress"; Oliver wrote that he stood "a single man against a whole People." No account opened says he was at home, spoke to the crowd or hid. Bell doubts the "36 hours" Oliver claimed, since the timeline runs from dawn on the 14th to the evening of the 15th. The option marked historical at the night choice, barring the door and keeping the household in the back rooms, is the likeliest reading, and no source records what Oliver or his household did at that moment.',
  'The size of the crowd. The Park Service puts 40 to 50 artisans, laborers and mariners at the start; Rowe says "many thousands" gathered through the day. The game shows 26 at the house and a dozen at the elm.',
  'The public resignation. The date, 17 December at noon, and the call to hear Oliver resign "under oath" rest on a library catalog record of a broadside at Santa Clara University and an editorial note in the Adams Papers; neither page could be read for this game, and the Massachusetts Historical Society says only that he publicly resigned in December. The hour, who was present, who gave the oath, its words and the weather are not known. The overcast winter noon is the game\'s choice.',
  'Where the elm stood. The Park Service and the New England Historical Society say Essex and Orange Streets; Rowe calls it "Deacon Elliots Corner"; the Historical Society post says Orange Street in the South End; some maps place the Liberty Tree site at Hanover Square. The game says "the elm at Essex and Orange."',
  'What the game leaves out because no source has it: a delegation at midday, a guard sent by the Governor, stamped paper in Boston on 14 August, the Act read aloud to the crowd, and a burning of the house. Governor Bernard had left town, and Oliver wrote that the Government was "not being able to afford me any help."',
  'The Council. Hutchinson wrote that the Council warned Oliver, as Bell quotes him; Hutchinson also wrote on 20 August that Oliver acted "without my knowing any thing of it." The game has Oliver send to the Council as one of three options and does not say it was done.',
  'The Sheriff. Baldwin says the Sheriff and an officer or two asked leave to take the figure down and got none; the Historical Society post adds a proclamation read as the crowd grew. No source opened names the Sheriff. His spoken lines here are invented, and the proclamation rests on one reading of that post.',
  "The crowd's leaders. The Park Service names Ebenezer McIntosh and says the Loyal Nine chose him; no source opened names the Loyal Nine, so the game names none, and McIntosh speaks no line.",
  "Oliver's letters. His words are read through J. L. Bell's blog, a historian quoting them, because the original letters and Founders Online could not be read. The letter to Waterhouse and the one to Ingersoll were both written in August; the game offers one as a choice so that the player can see both, and the day each was written is not settled here.",
  'The weather and the moon. Rowe wrote "Wind Westerly" and nothing else about the 14th. The dark, moonless night is computed (the moon about 4 percent lit), not recorded.',
  "Distances. The elm, Oliver's dock and Fort Hill are placed from today's streets and folded; the game does not claim any spacing. No source places Oliver's house, the building the crowd pulled down or the route between them.",
  'Hutchinson\'s house. The sack of 26 August is told on a card and never shown. The Boston Gazette called it "utterly inconsistent with the first Principles of Government"; the card quotes Hutchinson\'s own words about the bare walls.',
];

const SOURCES: SourceRef[] = [
  NPS_STAMP,
  MHS,
  BELL,
  ABT,
  {
    title: 'New England Historical Society, The Loyal Nine Christen the Boston Liberty Tree',
    url: 'https://newenglandhistoricalsociety.com/loyal-nine-christen-boston-liberty-tree/',
  },
  {
    title: 'Santa Clara University Library, catalog record of the 17 December 1765 broadside',
    url: 'https://libcat.scu.edu/Record/b1937656',
  },
  {
    title: 'Founders Online, Adams Papers editorial note on the Liberty Tree, 1765',
    url: 'https://founders.archives.gov/documents/Adams/01-01-02-0009-0005-0002',
  },
];

export const M7: MissionDef = {
  schemaVersion: 3,
  id: 'a3-distributor',
  act: 3,
  order: 7,
  title: 'The Distributor',
  date: { start: '1765-08-14', end: '1765-12-17', label: 'August 14, 1765' },
  place: {
    name: PLACE_NAME,
    region: REGION,
    // A reference-site coordinate for the town, not a survey point.
    lat: 42.3601,
    lon: -71.0589,
  },
  role: OLIVER,
  targetMinutes: [10, 12],
  map: {
    pack: 'set-04-boston',
    terrain: 'set-04-boston-m2',
    sizeMeters: [900, 600],
    spawn: at(0, -22, 180),
    zones,
    markers,
    paths,
  },
  stages,
  environment: { startHour: 9.5, weather: 'clear', season: 'summer' },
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
      id: 'fc-harm',
      when: all(flag('windows'), not(flag('crowd-gone')), not(shelteredNow)),
      outcome: 'o-fail-harmed',
      message:
        'Your household was still in the front rooms when the windows went. No source records anyone hurt that night; in this game, that is a failure.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: "Oliver's yard, morning" },
    { id: 'cp-sheriff', label: 'The house, after the Sheriff' },
    { id: 'cp-night', label: 'The gate, as the crowd comes' },
    { id: 'cp-sheltered', label: 'The house, the morning after' },
    { id: 'cp-tree', label: 'The street to the Liberty Tree' },
  ],
  outcomes: [
    {
      id: 'o-pass-oath',
      kind: 'pass',
      title: 'Under the Liberty Tree',
      summary:
        'You kept your household safe through the night, wrote your letter on the 15th and resigned in public, under oath, at the Liberty Tree.',
    },
    {
      id: 'o-pass-paper',
      kind: 'pass',
      title: 'A Paper in Your Place',
      summary:
        'You kept your household safe and wrote your letter, then sent a paper to the Liberty Tree instead of going. No source says whether the crowd would have taken it.',
      gradeCap: 'B',
    },
    {
      id: 'o-pass-late',
      kind: 'pass',
      title: 'A Day Late',
      summary:
        'You kept your household safe but put your letter off a day, as Governor Bernard heard that gentlemen were urging Oliver to resign in public.',
      gradeCap: 'C',
    },
    {
      id: 'o-fail-harmed',
      kind: 'fail',
      title: 'The Front Rooms',
      summary:
        'Your household was still in the front rooms when the windows were broken. No source records anyone hurt on 14 August.',
    },
    {
      id: 'o-wi-door',
      kind: 'whatif',
      title: 'At the Door',
      summary:
        'You stood at your own door and would not move. No source in hand says what a refusal would have brought; Oliver wrote that he "stood the attack."',
    },
    {
      id: 'o-wi-refuse',
      kind: 'whatif',
      title: 'No Oath',
      summary:
        'You did not go to the Liberty Tree. No source in hand says what would have followed.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 40 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 40 },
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
