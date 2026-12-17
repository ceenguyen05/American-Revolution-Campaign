import type {
  Action,
  ActorDef,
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
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M11, The Green (19 April 1775, about 4:30 to 5:20 in the morning). Source of truth for the
 * beats, numbers and wording is docs/missions/m11-the-green.md; the dialogue ids below
 * (d-bowman, d-contact ...) are the script's ids. Rulings: docs/decisions/0012-slice-script-rulings.md
 * (S-15 to S-26, plus S-2 tones, S-37 counters and S-42 to S-48 for the data conventions).
 *
 * One stage, one map: the M2 crop (location set #5), 1030 x 890 m. Coordinates are map-local
 * metres, origin at the crop centre, +x east, -z north, as in the script. Every position is a
 * blockout value until the lidar crop and the Doolittle and Lexington Historical Society
 * layout are in.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const path = (id: string, points: Vec3[]): PathDef => ({ id, points });
const circle = (id: string, center: Vec3, radius: number, label?: string): ZoneDef =>
  label ? { id, label, shape: 'circle', center, radius } : { id, shape: 'circle', center, radius };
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
const picked = (node: string, option: string): Condition => ({ kind: 'choice', node, option });
const objective = (id: string, state: 'active' | 'complete'): Condition => ({
  kind: 'objective',
  objective: id,
  state,
});
const playerFired: Condition = { kind: 'playerFired' };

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
const show = (id: string): Action => ({ do: 'showMarker', marker: id });
const hide = (id: string): Action => ({ do: 'hideMarker', marker: id });
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };
/** A death the player's own choice caused, so it adds to `losses` (ADR 0012 S-49). */
const casualtyAsLoss = (target: string): Action => ({
  do: 'casualty',
  target,
  state: 'dead',
  asLoss: true,
});

// ---------------------------------------------------------------------------
// Sources named on caption lines
// ---------------------------------------------------------------------------

const SUTHERLAND: SourceRef = {
  title:
    'Lt. William Sutherland, letter on the Lexington skirmish, as printed by Derek W. Beck (Journal of the American Revolution)',
  url: 'https://allthingsliberty.com/2014/04/who-shot-first-the-americans/',
};

const NPS_REVENGE: SourceRef = {
  title: "National Park Service, Minute Man NHP, Parker's Revenge: Lexington's Lost Battlefield",
  url: 'https://home.nps.gov/mima/learn/historyculture/parker-s-revenge-lexington-s-lost-battlefield.htm',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; whispered and shouted lines carry `delivery`. Durations are
// the engine's own formula (captionDurationMs), so no line sets durationMs.
// ---------------------------------------------------------------------------

function l(
  speaker: string,
  text: string,
  tone: Tone,
  extra: { delivery?: Delivery; attested?: SourceRef } = {},
): CaptionLine {
  const line: CaptionLine = { speaker, text, tone };
  if (extra.delivery) line.delivery = extra.delivery;
  if (extra.attested) line.attested = extra.attested;
  return line;
}
const whisper = { delivery: 'whisper' } as const;
const shout = { delivery: 'shout' } as const;

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    l(
      'narrator',
      'Lexington, in the dark before sunrise. A rider came through at midnight with word that the regulars were coming out.',
      'neutral',
    ),
    l(
      'narrator',
      'Captain Parker mustered the company and sent scouts east along the road. At about half past one he sent the men back to the fire, to wait for the drum.',
      'neutral',
    ),
    l('neighbour', 'Come in to the fire. Nothing will happen till the drum goes.', 'warm'),
    l('elder', 'Cold enough to freeze the priming in the pan. Keep it dry, boy.', 'neutral'),
    l(
      'narrator',
      "About forty men are still at Buckman's Tavern. It is nearly half past four.",
      'neutral',
    ),
  ],
  'd-tavern': [
    l(
      'munroe',
      'Check your flint and your priming, every man. When the drum goes we form on the Green.',
      'determined',
    ),
    l('youngster', 'They say there are hundreds of them, Sergeant.', 'afraid'),
    l(
      'munroe',
      'Then there are hundreds. You stand where you are told, and you do as the captain says.',
      'determined',
    ),
    l(
      'munroe',
      'The roll is on the bench by the door. Somebody take it, or we will not know who is missing.',
      'determined',
    ),
  ],
  'd-bowman': [
    l('bowman', 'Captain! They are not half a mile off. Close, and coming on.', 'afraid'),
    l('parker', 'Beat the drum. Every man to the Green.', 'determined'),
  ],
  'd-roused': [l('sleeper', 'I never heard the drum. Are they here already?', 'afraid')],
  'd-line': [
    l(
      'parker',
      'Form on me. Let the troops pass by, and do not molest them unless they begin first.',
      'determined',
    ),
    l('neighbour', 'Listen. That is boots on the road.', 'afraid', whisper),
    l('elder', 'Keep your head and your place. The captain will tell us.', 'determined'),
  ],
  'd-watch': [
    l(
      'parker',
      'You there. Go to the east corner of the Green and watch the road. Come back and tell me the moment they are close.',
      'determined',
    ),
  ],
  'd-lookout': [
    l(
      'narrator',
      'From the east corner you can see the Bay Road run away in the half light. The head of the column is a dark line on it.',
      'neutral',
    ),
    l('player', 'They are coming steady, and there are a great many.', 'afraid'),
  ],
  'd-watch-back': [
    l('parker', 'How close?', 'determined'),
    l('player', 'Close. A few hundred yards.', 'afraid'),
    l('parker', 'Then stand where you are, and keep your piece to yourself.', 'determined'),
  ],
  'd-column-1': [
    l('bowman', 'There, by the road. They are coming on the run.', 'afraid'),
    l('youngster', 'There are so many of them.', 'afraid'),
    l('munroe', 'Steady. Nobody moves until the captain speaks.', 'determined'),
  ],
  'd-column-2': [l('light-sergeant', 'Close up there! Keep your ranks!', 'determined', shout)],
  'd-contact': [
    l('pitcairn', 'Disperse, you damned rebels! Lay down your arms!', 'angry', shout),
    l('parker', 'Disperse, and do not fire!', 'determined', shout),
  ],
  'd-pitcairn-hold': [
    l('pitcairn', "Soldiers, don't fire! Keep your ranks! Form, and surround them!", 'determined', {
      ...shout,
      attested: SUTHERLAND,
    }),
  ],
  'd-walk': [l('neighbour', 'Keep your piece, but walk. Do not run.', 'determined', whisper)],
  'd-wall': [l('youngster', 'The wall! Get behind the wall!', 'afraid', shout)],
  'd-froze': [l('munroe', 'Move, man! Move!', 'determined', shout)],
  'd-shot': [
    l('narrator', '[A single shot, from somewhere out of sight.]', 'neutral'),
    l('narrator', '[Then musket fire from the regulars.]', 'neutral'),
    l('parker', 'Do not fire! Disperse! Get off the Green!', 'determined', shout),
    l('youngster', 'They are firing on us! Run!', 'afraid', shout),
    l('neighbour', 'I am hit! My arm, I am hit!', 'pain'),
  ],
  'd-after-carry': [
    l('neighbour', 'Do not leave me here. I cannot feel my arm.', 'pain'),
    l('munroe', 'Get him to the tavern! Go!', 'determined', shout),
  ],
  'd-after-fall': [l('munroe', 'Back to the drum! Fall back and rally!', 'determined', shout)],
  'd-after-cover': [l('elder', 'Get behind the wall and mind your priming.', 'determined')],
  'd-after-wall': [
    l('parker', 'I said do not fire! Get off the Green, all of you!', 'angry', shout),
  ],
  'd-after-stunned': [l('munroe', 'Up! Get up, man! Come away!', 'determined', shout)],
  'd-ceasefire': [
    l('pitcairn', 'Stop! Form your companies! No more firing!', 'determined', shout),
    l('smith', 'Beat the drum. Stop the firing.', 'determined'),
    l('narrator', '[A drum beats the cease fire.]', 'neutral'),
  ],
  'd-huzza': [
    l(
      'narrator',
      '[The regulars give a huzza and fire a volley. Then they re-form and march on toward Concord.]',
      'neutral',
    ),
  ],
  'd-rally-roll': [
    l('parker', 'Company, to me. Count off. Who is missing?', 'determined'),
    l('munroe', 'You kept the roll. Give it here. I will call it.', 'sad'),
  ],
  'd-rally-noroll': [
    l('parker', 'Company, to me. Count off. Who is missing?', 'determined'),
    l('munroe', 'The roll is back on the bench. I will call the names from memory.', 'sad'),
  ],
  'd-collect': [
    l(
      'munroe',
      'Half the back lots never heard the drum, Captain. They are still in their beds, or at their doors.',
      'sad',
    ),
    l(
      'parker',
      'Then wake them. Every man who has a musket comes to the tavern. Go, and be quick.',
      'determined',
    ),
  ],
  'd-collect-lots': [
    l(
      'narrator',
      'Lamps come on in the back lots. Men pull on their coats and take down their muskets as you knock at the doors.',
      'neutral',
    ),
    l('sleeper', 'I heard the guns. Is it true? Is it true they fired on the company?', 'afraid'),
  ],
  'd-roll-call': [
    l(
      'narrator',
      'Eight men died on the Green: Jonas Parker, Robert Munroe, Jonathan Harrington Jr., Samuel Hadley, John Brown, Caleb Harrington, Isaac Muzzey and Asahel Porter of Woburn.',
      'neutral',
    ),
    l(
      'narrator',
      'Prince Estabrook, enslaved by Benjamin Estabrook of Lexington, was shot in the left shoulder. Ten men in all were wounded.',
      'neutral',
    ),
    l(
      'parker',
      'Send riders to every town. Tell them what was done here this morning.',
      'determined',
    ),
    l(
      'narrator',
      'The column marched on for Concord. Before the day was out, the road behind it would be lined with militia.',
      'neutral',
    ),
    l(
      'narrator',
      'Nathan Munroe recalled fifty years later that Captain Parker, "having collected part of his company," went out to meet the regulars on their way back. The Park Service page gives no count for the men.',
      'neutral',
      { attested: NPS_REVENGE },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

const MILITIAMAN: RoleDef = {
  title: 'A Lexington militiaman (composite)',
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-minuteman',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
};

// ---------------------------------------------------------------------------
// Map: the M2 crop, 1030 x 890 m (0.92 km2), origin at the crop centre
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  {
    id: 'z-green',
    label: 'Lexington Green',
    shape: 'polygon',
    points: [
      { x: 5, z: -55 },
      { x: 130, z: -12 },
      { x: 70, z: 68 },
      { x: -25, z: 35 },
    ],
  },
  circle('z-tavern-yard', v(145, -62), 12, "Buckman's forecourt"),
  circle('z-rally', v(128, -46), 14, 'Company rally'),
  circle('z-aid', v(100, -32), 10, 'Edge of the Green'),
  {
    id: 'z-parker-line',
    shape: 'box',
    center: v(42, -2),
    size: { x: 3, y: 3, z: 30 },
    headingDeg: 350,
  },
  circle('z-contact', v(122, 14), 22),
  circle('z-sight', v(235, 38), 30),
  circle('z-wall-north', v(60, -48), 16, 'North wall'),
  circle('z-wall-west', v(-22, 28), 14, 'West wall'),
  circle('z-sleepers', v(30, -105), 14, 'Back-lot houses'),
  circle('z-home', v(-190, 66), 12, 'Your house'),
  // Added beat (2026-12-17): the lookout at the east corner of the Green. A blockout value (G).
  circle('z-lookout', v(118, -24), 8, 'East corner of the Green'),
];

const markers: MarkerDef[] = [
  marker('m-tavern', "Buckman's Tavern", 'z-tavern-yard'),
  marker('m-roll', 'Company roll', v(150, -60)),
  marker('m-line', "Parker's line", 'z-parker-line'),
  marker('m-british-line', 'British line', v(100, 12), false),
  marker('m-wall', 'Wall (cover)', 'z-wall-north'),
  marker('m-aid', 'Edge of the Green', 'z-aid'),
  marker('m-musket', 'Dropped musket', v(40, -9)),
  marker('m-rally', 'Company rally', 'z-rally'),
  marker('m-home', 'Your house', 'z-home', false),
  marker('m-meetinghouse', 'Meetinghouse', v(30, 45), false),
  marker('m-watch', 'East corner of the Green', 'z-lookout'),
  marker('m-lots', 'The back-lot houses', 'z-sleepers'),
];

const paths: PathDef[] = [
  path('p-bay-road-east', [v(300, 40), v(235, 38), v(190, 30), v(150, 21), v(125, 16), v(102, 12)]),
  path('p-smith-up', [v(225, 32), v(175, 22), v(135, 16), v(112, 13)]),
  path('p-bay-road-west', [
    v(102, 12),
    v(70, 48),
    v(10, 56),
    v(-100, 64),
    v(-250, 72),
    v(-400, 82),
    v(-515, 90),
  ]),
];

// ---------------------------------------------------------------------------
// Cast
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'parker',
    name: 'Capt. John Parker',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(138, -58, 250),
    behavior: 'scripted',
    essential: true,
    historicalFigure: 'parker-john',
  },
  {
    id: 'munroe',
    name: 'Sgt. William Munroe',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(140, -64, 250),
    behavior: 'scripted',
    essential: true,
    historicalFigure: 'munroe-william',
  },
  {
    id: 'bowman',
    name: 'Thaddeus Bowman',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(255, 34, 280),
    behavior: 'idle',
    historicalFigure: 'bowman-thaddeus',
  },
  {
    id: 'estabrook',
    name: 'Prince Estabrook',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(146, -60, 250),
    behavior: 'crowd:z-tavern-yard',
    essential: true,
    historicalFigure: 'estabrook-prince',
  },
  {
    id: 'neighbour',
    name: 'A neighbor',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(142, -60, 250),
    behavior: 'crowd:z-tavern-yard',
    countsAsLoss: true,
    // Wounded at the first volley. His death is only ever the scripted one (`tr-stunned-loss`,
    // S-49), so live fire in play must not finish him first: essential actors are only wounded.
    essential: true,
  },
  {
    id: 'elder',
    name: 'An older farmer',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(145, -62, 250),
    behavior: 'crowd:z-tavern-yard',
  },
  {
    id: 'youngster',
    name: 'A young militiaman',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(144, -58, 250),
    behavior: 'crowd:z-tavern-yard',
  },
  {
    id: 'sleeper',
    name: 'A back-lot neighbor',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(30, -105, 90),
    behavior: 'idle',
  },
  {
    id: 'drummer-lexington',
    name: "The company's drummer",
    character: 'militia-man',
    side: 'patriot',
    spawn: at(143, -61, 250),
    behavior: 'crowd:z-tavern-yard',
  },
  {
    id: 'pitcairn',
    name: 'Maj. John Pitcairn',
    character: 'redcoat-officer',
    mount: 'horse-officer',
    side: 'british',
    spawn: at(300, 40, 280),
    behavior: 'idle',
    historicalFigure: 'pitcairn-john',
  },
  {
    id: 'officer-a',
    name: 'A mounted officer',
    character: 'redcoat-officer',
    mount: 'horse-officer',
    side: 'british',
    spawn: at(302, 44, 280),
    behavior: 'idle',
  },
  {
    id: 'officer-b',
    name: 'A mounted officer',
    character: 'redcoat-officer',
    mount: 'horse-officer',
    side: 'british',
    spawn: at(298, 36, 280),
    behavior: 'idle',
  },
  {
    id: 'light-sergeant',
    name: 'A light infantry sergeant',
    character: 'redcoat-light-infantry',
    side: 'british',
    spawn: at(305, 40, 280),
    behavior: 'idle',
  },
  {
    id: 'smith',
    name: 'Lt. Col. Francis Smith',
    character: 'redcoat-officer',
    mount: 'horse-officer',
    side: 'british',
    spawn: at(225, 32, 280),
    behavior: 'idle',
    historicalFigure: 'smith-francis',
  },
  {
    id: 'drummer-british',
    name: 'A British drummer',
    character: 'redcoat-drummer',
    side: 'british',
    spawn: at(222, 30, 280),
    behavior: 'scripted',
  },
];

const MILITIA_KIT = ['militia-musket', 'cartridge-box', 'powder-horn'];

const groups: GroupDef[] = [
  {
    id: 'g-militia-line',
    side: 'patriot',
    unit: "Lexington militia, Capt. Parker's company",
    character: 'militia-man',
    loadout: MILITIA_KIT,
    count: 20,
    formation: 'line',
    spawn: at(140, -62, 250),
    behavior: 'crowd:z-tavern-yard',
  },
  {
    id: 'g-roused',
    side: 'patriot',
    unit: 'Men from the back lots',
    character: 'civilian-farmer',
    loadout: MILITIA_KIT,
    count: 2,
    formation: 'skirmish',
    spawn: at(30, -105, 90),
    behavior: 'goto:m-line',
    initial: false,
  },
  {
    id: 'g-light',
    side: 'british',
    unit: "Light companies of Smith's detachment, led by the 4th and 10th Foot",
    character: 'redcoat-light-infantry',
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36', 'camp-axe'],
    count: 36,
    formation: 'column',
    spawn: at(300, 40, 280),
    behavior: 'column-march:p-bay-road-east',
    initial: false,
  },
  {
    id: 'g-smith',
    side: 'british',
    unit: "Smith's main body, vanguard of the grenadier companies",
    character: 'redcoat-grenadier',
    loadout: ['brown-bess-long', 'bayonet', 'cartridge-box-36'],
    count: 6,
    formation: 'column',
    spawn: at(225, 32, 280),
    behavior: 'column-march:p-smith-up',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Intro and what-if cutscenes. The intro shots are the script's authored lengths (38 s);
// the captions in `d-intro` play from the cutscene start and run about 31 s.
// ---------------------------------------------------------------------------

const INTRO_SHOTS = [
  {
    from: { x: 200, y: 30, z: 80 },
    lookAt: { x: 40, y: 20, z: -20 },
    to: { x: 120, y: 12, z: 30 },
    seconds: 8,
  },
  { from: { x: 170, y: 2, z: -60 }, lookAt: 'm-tavern', seconds: 9 },
  {
    from: { x: 140, y: 1.7, z: -58 },
    lookAt: { x: 146, y: 1.5, z: -66 },
    seconds: 11,
  },
  { from: { x: 144, y: 1.7, z: -62 }, lookAt: { x: 255, y: 2, z: 34 }, seconds: 10 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

// ---------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-drum',
    text: "Answer the drum and take your place in Captain Parker's company.",
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-line',
    completeWhen: all(flag('a1-done'), inZone('z-parker-line')),
    onComplete: [
      objectiveOn('o-hold'),
      setFlag('in-line'),
      say('d-line'),
      { do: 'checkpoint', checkpoint: 'cp-line' },
    ],
  },
  {
    id: 'o-hold',
    text: 'Hold your place and keep your fire until Captain Parker gives the word.',
    kind: 'primary',
    marker: 'm-line',
    completeWhen: flag('parker-order-given'),
  },
  {
    id: 'o-watch',
    text: 'Watch the Bay Road from the east corner of the Green, then come back to the line.',
    kind: 'primary',
    marker: 'm-watch',
    completeWhen: all(
      flag('lookout-done'),
      any(inZone('z-parker-line'), flag('parker-order-given')),
    ),
  },
  {
    id: 'o-clear',
    text: 'Get clear of the Green alive.',
    kind: 'primary',
    marker: 'm-wall',
    completeWhen: any(
      inZone('z-wall-north'),
      inZone('z-wall-west'),
      inZone('z-aid'),
      inZone('z-rally'),
    ),
    onComplete: [{ do: 'checkpoint', checkpoint: 'cp-after' }],
  },
  {
    id: 'o-rally',
    text: "Rejoin Captain Parker's company at the tavern.",
    kind: 'primary',
    marker: 'm-rally',
    completeWhen: inZone('z-rally'),
  },
  {
    id: 'o-collect',
    text: 'Wake the men in the back lots and bring them to the tavern.',
    kind: 'primary',
    marker: 'm-lots',
    completeWhen: all(flag('lots-done'), inZone('z-rally')),
  },
  {
    id: 'o-wounded',
    text: 'Carry a wounded neighbor off the Green.',
    kind: 'optional',
    marker: 'm-aid',
    completeWhen: all(flag('after', 'carry'), inZone('z-aid', 'neighbour')),
    failWhen: { kind: 'actorDead', actor: 'neighbour' },
    // Set him down: a wounded man still told to follow caps the player's pace for the rest of the day.
    onComplete: [behave('neighbour', 'idle')],
  },
  {
    id: 'o-musket',
    text: "Bring a fallen man's musket off the Green.",
    kind: 'optional',
    marker: 'm-musket',
    completeWhen: all(flag('has-musket'), inZone('z-rally')),
  },
  {
    id: 'o-roll',
    text: 'Take the company roll from the bench and keep it for Sergeant Munroe.',
    kind: 'optional',
    marker: 'm-roll',
    completeWhen: all(flag('has-roll'), objective('o-rally', 'complete')),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes
// ---------------------------------------------------------------------------

const lateMuster: Action[] = [setFlag('a1-done'), setFlag('muster-mode', 'late')];

const choices: MissionDef['choices'] = [
  {
    id: 'n-drum',
    prompt: 'The drum is beating on the Green. Bowman says the column is half a mile off.',
    speaker: 'parker',
    options: [
      {
        id: 'fall-in',
        label: 'Take your musket and run for the drum',
        detail: "Fall in on Captain Parker's line with the men who answered.",
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You answered the drum and took your place in Parker's company.",
        do: [setFlag('a1-done'), setFlag('muster-mode', 'on-time')],
      },
      {
        id: 'tavern-door',
        label: 'Stay at the tavern door with the men who are watching',
        detail: 'You will join the line late, at the end of it.',
        tone: 'neutral',
        gradeWeight: 0,
        summary: "You waited at Buckman's door and came to the line late.",
        do: lateMuster,
      },
      {
        id: 'rouse',
        label: 'Run to the back lots and shout the sleepers out',
        detail: 'A few men who live beyond the Green may not have heard the drum.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You ran to the back-lot houses and brought three more men to the line.',
        do: [setFlag('a1-done'), setFlag('muster-mode', 'roused')],
      },
      {
        id: 'slip-home',
        label: 'Slip away to your house on the Bay Road',
        detail: 'Your family is alone, and the soldiers are on the road.',
        tone: 'dark',
        gradeWeight: -0.5,
        summary:
          'You went home. The company stood on the Green without you. Many Lexington men had been sent home after an earlier false alarm and were not on the Green that morning.',
        do: [{ do: 'cutscene', cutscene: 'c-home' }, end('whatif-home')],
      },
    ],
    hesitate: {
      summary: 'You hesitated at the door while the drum went on beating.',
      gradeWeight: 0,
      do: lateMuster,
    },
  },
  {
    id: 'n-disperse',
    prompt: 'Pitcairn has ridden up. Parker orders the company to disperse and not to fire.',
    speaker: 'parker',
    options: [
      {
        id: 'walk-off',
        label: 'Lower your musket and walk away across the Green',
        detail: 'Keep your piece, and do not fire.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You obeyed Parker's order, lowered your musket and began to walk away.",
        do: [
          setFlag('disperse', 'walk'),
          behave('g-militia-line', 'goto:m-wall'),
          say('d-walk'),
          say('d-pitcairn-hold'),
          startTimer('t-shot', 6),
        ],
      },
      {
        id: 'to-wall',
        label: 'Step back to the stone wall with your musket primed',
        detail: 'You are ready for whatever comes.',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You backed toward the wall with your piece primed.',
        do: [
          setFlag('disperse', 'wall'),
          say('d-wall'),
          say('d-pitcairn-hold'),
          startTimer('t-shot', 5),
        ],
      },
      {
        id: 'raise-musket',
        label: 'Raise your musket toward the officers',
        detail: 'Parker has ordered no one to fire.',
        tone: 'dark',
        gradeWeight: -1,
        summary:
          'In this version you raised your musket and the shooting began. No one knows who fired the first shot on the real morning.',
        do: [{ do: 'cutscene', cutscene: 'c-first-shot' }, end('whatif-first-shot')],
      },
      {
        id: 'lay-down',
        label: 'Lay your musket on the grass and stand empty-handed',
        detail: 'Do what Pitcairn demands.',
        tone: 'dark',
        gradeWeight: -0.5,
        summary:
          'In this version you gave up your musket. None of the accounts we use says that any Lexington man did.',
        do: [{ do: 'cutscene', cutscene: 'c-empty' }, end('whatif-empty')],
      },
    ],
    hesitate: {
      summary: 'You froze for a breath and the moment passed.',
      gradeWeight: 0,
      do: [
        setFlag('disperse', 'froze'),
        say('d-froze'),
        say('d-pitcairn-hold'),
        startTimer('t-shot', 5),
      ],
    },
  },
  {
    id: 'n-after',
    prompt:
      'Men are down on the Green. The regulars are loading, and some are chasing the militia toward the walls.',
    speaker: 'narrator',
    options: [
      {
        id: 'carry',
        label: 'Carry your wounded neighbor toward the tavern',
        detail: 'He is hit in the arm and cannot walk alone.',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You carried a wounded neighbor off the Green.',
        do: [
          setFlag('after', 'carry'),
          behave('neighbour', 'follow:player'),
          say('d-after-carry'),
          startTimer('t-charge', 10),
        ],
      },
      {
        id: 'fall-back',
        label: "Fall back with Parker's company and rally at the drum",
        detail: 'Munroe is calling the men to the tavern.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 0.75,
        summary: "You fell back with Parker's company and rallied at the tavern.",
        do: [
          setFlag('after', 'fallback'),
          behave('neighbour', 'goto:m-aid'),
          say('d-after-fall'),
          startTimer('t-charge', 8),
        ],
      },
      {
        id: 'cover',
        label: 'Take cover and fire only at men who press you',
        detail: 'Hold the wall; mind your priming.',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You took cover behind a wall and held your fire unless pressed.',
        do: [
          setFlag('after', 'cover'),
          behave('neighbour', 'goto:m-aid'),
          say('d-after-cover'),
          startTimer('t-charge', 8),
        ],
      },
      {
        id: 'from-wall',
        label: 'Fire at the regulars from the wall',
        detail: 'Parker has said no one fires.',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: "You fired on the regulars from the wall, against Parker's order.",
        do: [
          setFlag('after', 'from-wall'),
          behave('neighbour', 'goto:m-aid'),
          say('d-after-wall'),
          startTimer('t-charge', 8),
        ],
      },
    ],
    hesitate: {
      summary: 'You stood stunned while the Green emptied around you.',
      gradeWeight: 0,
      do: [
        setFlag('after', 'stunned'),
        behave('neighbour', 'idle'),
        say('d-after-stunned'),
        startTimer('t-charge', 8),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order
// ---------------------------------------------------------------------------

/** Everyone gathers on the tavern side once the column has marched off. */
const RALLY_UP: Action[] = [
  behave('g-militia-line', 'goto:m-rally'),
  behave('g-roused', 'goto:m-rally'),
  behave('parker', 'goto:m-rally'),
  behave('munroe', 'goto:m-rally'),
  behave('estabrook', 'goto:m-rally'),
  behave('elder', 'goto:m-rally'),
  behave('youngster', 'goto:m-rally'),
  behave('drummer-lexington', 'goto:m-rally'),
];

const toTheLine: Action[] = [
  behave('g-militia-line', 'goto:m-line'),
  behave('parker', 'goto:m-line'),
  behave('munroe', 'goto:m-line'),
  behave('estabrook', 'goto:m-line'),
  behave('neighbour', 'goto:m-line'),
  behave('elder', 'goto:m-line'),
  behave('youngster', 'goto:m-line'),
  behave('drummer-lexington', 'goto:m-line'),
];

const triggers: MissionDef['triggers'] = [
  {
    id: 'tr-start',
    when: objective('o-drum', 'active'),
    do: [
      { do: 'checkpoint', checkpoint: 'cp-start' },
      say('d-tavern'),
      objectiveOn('o-roll'),
      show('m-roll'),
      show('m-tavern'),
      startTimer('t-bowman-run', 56),
      startTimer('t-bowman', 70),
    ],
  },
  {
    id: 'tr-roll',
    when: interact('m-roll'),
    do: [setFlag('has-roll'), hide('m-roll')],
  },
  { id: 'tr-bowman-run', when: timer('t-bowman-run'), do: [behave('bowman', 'goto:m-tavern')] },
  { id: 'tr-bowman', when: timer('t-bowman'), do: [say('d-bowman')] },
  {
    id: 'tr-a1',
    when: done('d-bowman'),
    do: [sound('snd-drum-muster', 'z-parker-line'), { do: 'startChoice', node: 'n-drum' }],
  },
  {
    id: 'tr-a1-after',
    when: flag('a1-done'),
    do: [
      startTimer('t-column', 25),
      startTimer('t-muster-limit', 150),
      hour(4.75, 90),
      show('m-line'),
      ...toTheLine,
    ],
  },
  {
    id: 'tr-watch',
    when: done('d-line'),
    do: [say('d-watch'), objectiveOn('o-watch'), show('m-watch')],
  },
  {
    id: 'tr-lookout',
    when: all(objective('o-watch', 'active'), inZone('z-lookout')),
    do: [say('d-lookout'), hide('m-watch'), setFlag('lookout-done')],
  },
  {
    id: 'tr-watch-back',
    when: all(objective('o-watch', 'complete'), not(flag('parker-order-given'))),
    do: [say('d-watch-back')],
  },
  {
    id: 'tr-sleepers',
    when: all(flag('muster-mode', 'roused'), inZone('z-sleepers')),
    do: [
      { do: 'spawnGroup', group: 'g-roused' },
      say('d-roused'),
      behave('sleeper', 'goto:m-line'),
    ],
  },
  {
    id: 'tr-line-hold',
    when: inZone('z-parker-line', 'g-militia-line'),
    do: [behave('g-militia-line', 'line-hold')],
  },
  {
    id: 'tr-column',
    when: timer('t-column'),
    do: [
      { do: 'spawnGroup', group: 'g-light' },
      behave('light-sergeant', 'column-march:p-bay-road-east'),
      say('d-column-1'),
      { do: 'setAlertness', level: 1 },
    ],
  },
  {
    id: 'tr-sight',
    when: inZone('z-sight', 'g-light'),
    do: [
      behave('pitcairn', 'ride:p-bay-road-east'),
      behave('officer-a', 'ride:p-bay-road-east'),
      behave('officer-b', 'ride:p-bay-road-east'),
      say('d-column-2'),
      hour(4.92, 45),
    ],
  },
  {
    id: 'tr-contact',
    when: inZone('z-contact', 'g-light'),
    do: [
      { do: 'checkpoint', checkpoint: 'cp-contact' },
      behave('g-light', 'open-order-advance:m-british-line'),
      { do: 'setAlertness', level: 2 },
      say('d-contact'),
    ],
  },
  {
    id: 'tr-disperse',
    when: done('d-contact'),
    do: [setFlag('parker-order-given'), { do: 'startChoice', node: 'n-disperse' }],
  },
  {
    id: 'tr-early-fire',
    when: all(playerFired, not(flag('shot-heard'))),
    do: [{ do: 'cutscene', cutscene: 'c-first-shot' }, end('whatif-first-shot')],
  },
  {
    // The unattributed report: no muzzle puff, no figure, a non-positional cue (S-15).
    id: 'tr-shot',
    when: timer('t-shot'),
    do: [
      setFlag('shot-heard'),
      sound('snd-shot-unseen'),
      say('d-shot'),
      startTimer('t-volley', 3.3),
    ],
  },
  {
    // The regulars' fire follows the report, as caption 2 of d-shot says. Alertness 3 turns the
    // light infantry's skirmish fire live (E-11b, ADR 0020) until `tr-charge` swaps `skirmish`
    // for `charge-bayonet`, which does not fire at will: about 15 s in play (6.7 s to `n-after`,
    // then the 8 s timer). The militia are never shooters here (`flee` and `panic` do not fire),
    // so the extra toll is only what the live fire adds to the scripted casualties; a measured
    // run of this data adds about 0.7 deaths and 2 wounded on the 20-man line (script doc 12).
    id: 'tr-volley',
    when: timer('t-volley'),
    do: [
      sound('snd-volley-regulars', 'm-british-line'),
      behave('g-light', 'skirmish:z-green'),
      behave('g-militia-line', 'flee:m-wall'),
      behave('g-roused', 'flee:m-wall'),
      behave('youngster', 'panic'),
      casualty('g-militia-line', 'dead', 2),
      casualty('g-militia-line', 'wounded', 1),
      casualty('neighbour', 'wounded'),
      casualty('estabrook', 'wounded'),
      { do: 'setAlertness', level: 3 },
      objectiveOn('o-clear'),
      objectiveOn('o-wounded'),
      objectiveOn('o-musket'),
      show('m-wall'),
      show('m-aid'),
      show('m-musket'),
      startTimer('t-after', 6.7),
    ],
  },
  {
    id: 'tr-after',
    when: timer('t-after'),
    do: [hour(5.02, 40), { do: 'startChoice', node: 'n-after' }],
  },
  {
    id: 'tr-musket',
    when: interact('m-musket'),
    do: [setFlag('has-musket'), hide('m-musket')],
  },
  {
    id: 'tr-charge',
    when: timer('t-charge'),
    do: [
      behave('g-light', 'charge-bayonet:m-wall'),
      { do: 'spawnGroup', group: 'g-smith' },
      behave('g-smith', 'column-march:p-smith-up'),
      behave('smith', 'ride:p-smith-up'),
    ],
  },
  {
    // The hesitation at n-after leaves the wounded neighbor idle in the bayonet rush. His death is
    // scripted and the player's choice caused it, so it counts as a loss (S-49).
    id: 'tr-stunned-loss',
    when: all(timer('t-charge'), flag('after', 'stunned')),
    do: [casualtyAsLoss('neighbour')],
  },
  {
    id: 'tr-ceasefire',
    when: inZone('z-contact', 'smith'),
    do: [
      setFlag('smith-arrived'),
      say('d-ceasefire'),
      behave('g-light', 'goto:m-british-line'),
      hour(5.1, 60),
      startTimer('t-drum', 5.6),
      startTimer('t-huzza', 12),
      { do: 'setAlertness', level: 1 },
    ],
  },
  {
    id: 'tr-drum',
    when: timer('t-drum'),
    do: [sound('snd-drum-cease-fire', 'm-british-line')],
  },
  {
    // A victory volley and huzza as the column re-forms (Coburn, citing Rev. Jonas Clarke; no
    // source has anyone hit by it). Alertness is 1 here (`tr-ceasefire`), so the engine plays
    // this order as a salute fired high with no balls. That is the intended reading.
    id: 'tr-huzza',
    when: timer('t-huzza'),
    do: [
      sound('snd-huzza-regulars', 'm-british-line'),
      say('d-huzza'),
      behave('g-light', 'volley-by-subdivision'),
      behave('g-smith', 'volley-by-subdivision'),
      sound('snd-volley-regulars', 'm-british-line'),
      setFlag('huzza-done'),
      startTimer('t-march', 8),
    ],
  },
  {
    id: 'tr-march',
    when: timer('t-march'),
    do: [
      behave('g-light', 'column-march:p-bay-road-west'),
      behave('g-smith', 'column-march:p-bay-road-west'),
      behave('pitcairn', 'ride:p-bay-road-west'),
      behave('smith', 'ride:p-bay-road-west'),
      hour(5.2, 60),
      objectiveOn('o-rally'),
      show('m-rally'),
      ...RALLY_UP,
    ],
  },
  {
    id: 'tr-rally-a',
    when: all(objective('o-rally', 'complete'), flag('has-roll')),
    do: [say('d-rally-roll')],
  },
  {
    id: 'tr-rally-b',
    when: all(objective('o-rally', 'complete'), not(flag('has-roll'))),
    do: [say('d-rally-noroll')],
  },
  {
    id: 'tr-collect',
    when: any(done('d-rally-roll'), done('d-rally-noroll')),
    do: [say('d-collect'), objectiveOn('o-collect'), show('m-lots')],
  },
  {
    id: 'tr-collect-lots',
    when: all(objective('o-collect', 'active'), inZone('z-sleepers')),
    do: [say('d-collect-lots'), hide('m-lots'), show('m-rally'), setFlag('lots-done')],
  },
  {
    id: 'tr-roll-call',
    when: objective('o-collect', 'complete'),
    do: [say('d-roll-call')],
  },
  {
    id: 'tr-end-bearer',
    when: all(done('d-roll-call'), picked('n-after', 'carry')),
    do: [end('pass-bearer')],
  },
  {
    id: 'tr-end-wall',
    when: all(done('d-roll-call'), picked('n-after', 'from-wall')),
    do: [end('pass-wall')],
  },
  {
    id: 'tr-end-company',
    when: all(
      done('d-roll-call'),
      not(picked('n-after', 'carry')),
      not(picked('n-after', 'from-wall')),
    ),
    do: [end('pass-company')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

export const M11: MissionDef = {
  schemaVersion: 3,
  id: 'a4-lexington-green',
  act: 4,
  order: 11,
  title: 'The Green',
  date: {
    start: '1775-04-19',
    label: 'April 19, 1775, about half past four in the morning',
  },
  place: { name: 'Lexington Green', region: 'Massachusetts Bay', lat: 42.4495, lon: -71.231 },
  role: MILITIAMAN,
  targetMinutes: [9, 10],
  map: {
    pack: 'set-05-lexington',
    terrain: 'set-05-lexington-m2',
    sizeMeters: [1030, 890],
    spawn: at(144, -62, 250),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 4.5, weather: 'clear', season: 'spring' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  actors,
  groups,
  dialogue: splitCaptions(dialogue),
  cutscenes: [
    {
      id: 'c-intro',
      shots: INTRO_SHOTS,
      dialogue: 'd-intro',
      // A distant alarm gun and a bell over the Bay Road shot (script section 4, shot 1: 0 to 8 s).
      cues: [
        { at: 2, sound: 'snd-alarm-gun' },
        { at: 5, sound: 'snd-bell-distant' },
      ],
    },
    {
      id: 'c-home',
      // The drum behind the player, then four distant shots (script section 7, `slip-home`).
      cues: [
        { at: 1, sound: 'snd-drum-muster' },
        { at: 5, sound: 'snd-shot-distant' },
        { at: 6.5, sound: 'snd-shot-distant' },
        { at: 8.5, sound: 'snd-shot-distant' },
        { at: 11, sound: 'snd-shot-distant' },
      ],
      shots: [
        {
          from: { x: 60, y: 1.7, z: 50 },
          lookAt: { x: -250, y: 2, z: 72 },
          to: { x: -60, y: 1.7, z: 62 },
          seconds: 7,
        },
        { from: { x: -150, y: 1.7, z: 66 }, lookAt: 'z-home', seconds: 7 },
      ],
    },
    {
      id: 'c-first-shot',
      shots: [
        { from: { x: 70, y: 2, z: -30 }, lookAt: 'm-line', seconds: 5 },
        { from: { x: 100, y: 6, z: -10 }, lookAt: 'm-british-line', seconds: 5 },
      ],
    },
    {
      id: 'c-empty',
      shots: [
        {
          from: { x: 48, y: 1.7, z: -6 },
          lookAt: { x: 60, y: 0.5, z: -2 },
          to: { x: 52, y: 1.7, z: -6 },
          seconds: 10,
        },
      ],
    },
  ],
  objectives,
  choices,
  triggers,
  failConditions: [
    {
      id: 'fc-killed',
      when: { kind: 'playerDead' },
      outcome: 'fail-killed',
      message: 'You fell on Lexington Green. Eight Americans died there that morning.',
    },
    {
      id: 'fc-late',
      when: all(timer('t-muster-limit'), not(inZone('z-green')), not(flag('parker-order-given'))),
      outcome: 'fail-late',
      message: 'The column reached the Green before you did, and the company stood without you.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The tavern forecourt' },
    { id: 'cp-line', label: "In Parker's line" },
    { id: 'cp-contact', label: 'The column arrives' },
    { id: 'cp-after', label: 'Clear of the Green' },
  ],
  outcomes: [
    {
      id: 'pass-company',
      kind: 'pass',
      title: 'Back to the Drum',
      summary: "You left the Green alive and rejoined Parker's company at the tavern.",
    },
    {
      id: 'pass-bearer',
      kind: 'pass',
      title: 'The Neighbor You Carried',
      summary: 'You carried a wounded neighbor out of the fire and rejoined the company.',
    },
    {
      id: 'pass-wall',
      kind: 'pass',
      title: 'Fired from the Wall',
      summary: "You fired on the regulars against Parker's order, and lived to rejoin the company.",
      gradeCap: 'B',
    },
    {
      id: 'fail-killed',
      kind: 'fail',
      title: 'Killed on the Green',
      summary: 'You fell on Lexington Green.',
    },
    {
      id: 'fail-late',
      kind: 'fail',
      title: 'Too Late for the Drum',
      summary: 'The column reached the Green before you did, and the company formed without you.',
    },
    {
      id: 'whatif-first-shot',
      kind: 'whatif',
      title: 'The First Shot',
      summary:
        'In this version you raised your musket and the shooting began. No one knows who fired the first shot on the real morning.',
    },
    {
      id: 'whatif-home',
      kind: 'whatif',
      title: 'The House on the Bay Road',
      summary:
        "You went home while the company stood on the Green. About 81 of Lexington's roughly 150 men were there at dawn.",
    },
    {
      id: 'whatif-empty',
      kind: 'whatif',
      title: 'Empty-Handed',
      summary:
        'In this version you gave up your musket. None of the accounts we use says that any Lexington man did.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 15 },
      { metric: 'choices', weight: 40 },
      { metric: 'casualties', weight: 15, maxLosses: 1 },
    ],
    thresholds: { S: 90, A: 82, B: 60, C: 40 },
  },
  historyNotes: {
    whatHappened:
      'At about 4:30 on 19 April 1775 the scout Thaddeus Bowman told Captain John Parker that British light infantry were half a mile away, and the company formed on the Green at the drum. Counts of the men there run from about 70 to 81. Parker later swore he ordered them to disperse and not to fire. A shot rang out. The regulars fired volleys, then rushed forward with bayonets. Eight Americans were killed and ten wounded, among them Prince Estabrook, who was enslaved. The column marched on for Concord.',
    dramatized: [
      "You play a composite militiaman, and the men beside you are invented. Parker, Munroe, Bowman, Pitcairn and Smith were real, but their words are written for the game, except Pitcairn's \"Soldiers, don't fire,\" from Lt. Sutherland's letter. Prince Estabrook, also real, has no lines.",
      'No one knows who fired first. American depositions blame the British. British accounts blame a militiaman. The game never shows the shooter.',
      'Time is compressed, and the game shows about a quarter of the men on each side.',
      'Parker\'s order follows his sworn deposition. His speech "let it begin here" was first recorded decades later and is left out.',
      'Optional tasks are game inventions.',
    ],
    limits: [
      'British accounts have Pitcairn ordering his men not to fire. American depositions, printed in Coburn, have him shouting "Fire, damn you, fire!" The sources cannot settle which is right.',
      "Every source gives eight killed and ten wounded on the Green. Coburn's list of Lexington dead is longer because it also counts men who died later in the day.",
      'What "historical" means in the choices. No source records what any one man of Parker\'s company did when the drum beat, when the order to disperse came, or after the firing began. The marked option at each choice is the likeliest reading, not an act on record: answering the drum with a musket, walking off across the Green as ordered, and falling back with the company. The game does not say any of these things happened to the player.',
      "The only British loss on the Green comes from Pitcairn's own letter: one private wounded and his horse hit twice.",
      "The lookout and the back-lot errand. No source records Parker sending a man to watch the road after Bowman's warning, or sending anyone to rouse the back lots after the firing; both are the game's. What the sources do give: Bowman's warning (the Park Service), the company dismissed at about half past one to wait for the drum, and Nathan Munroe's recollection, fifty years later, that Parker \"collected part of his company\" later in the day. The corner of the Green and the back lots are blockout positions.",
      "Parker's company later in the day. The Park Service's page on Parker's Revenge quotes Nathan Munroe, writing about fifty years afterward, that Parker \"collected part of his company\" and met the regulars in the bounds of Lincoln. The page gives no count, other accounts put the hour differently, and no source says what any one man did. The game gives one caption and shows nothing of it.",
    ],
    sources: [
      {
        title: 'National Park Service, Minute Man NHP, April 19, 1775',
        url: 'https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm',
      },
      {
        title: 'Lexington Historical Society, FAQ and casualty list',
        url: 'https://lexingtonhistory.org/faq',
      },
      {
        title: 'National Park Service, Prince Estabrook of Lexington',
        url: 'https://www.nps.gov/people/prince-estabrook-of-lexington.htm',
      },
      {
        title: 'American Battlefield Trust, Lexington Green: First Blood in the Pre-Dawn Gloom',
        url: 'https://www.battlefields.org/learn/articles/lexington-green-first-blood-pre-dawn-gloom',
      },
      {
        title: 'Derek W. Beck, Who Shot First? The Americans! (Journal of the American Revolution)',
        url: 'https://allthingsliberty.com/2014/04/who-shot-first-the-americans/',
      },
      {
        title: 'Maj. John Pitcairn, letter to Gen. Gage, 26 April 1775',
        url: 'https://teachingamericanhistory.org/document/report-on-the-battles-of-lexington-and-concord/',
      },
      {
        title: 'Frank Warren Coburn, The Battle of April 19, 1775 (1912)',
        url: 'https://archive.org/details/battleofapril00cobu',
      },
      NPS_REVENGE,
    ],
  },
};
