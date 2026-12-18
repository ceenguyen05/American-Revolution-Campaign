import type {
  Action,
  ActorDef,
  CameraShot,
  CardDef,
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
 * M20, Camden (15 to 16 August 1780, near Camden, South Carolina). Source of truth for the beats,
 * numbers and wording is docs/missions/m20-camden.md; the dialogue ids below (d-column, d-clash ...)
 * are the script's ids, and the data notes and deviations are in its section 17. Rulings:
 * docs/decisions/0022 (the Catawba card: the Nation's own sentence, attributed, and nothing about
 * what Catawba men did at Camden; the MD-20a widening to three lines), 0020 (decisions 7 to 13),
 * 0021 (neutral wording), 0023 (captions with `to`), 0012 (S-42, S-50) and 0019.
 *
 * One map (set #9, the Camden longleaf window, 900 x 900 m = 0.81 km2), no stage and no segment.
 * The player is a Virginia militiaman of Stevens's brigade (composite) with a musket, a bayonet and
 * 20 rounds. The night is folded into five moments joined by `setEnvironment` jumps and one dawn
 * card. Nothing is a duel or a kill count. Coordinates are map-local metres, origin at the crop
 * centre, +x east, +z south (-z north), heading 0 = north, clockwise; the American army faces south
 * and every position is a blockout value until the park's plan and the 1780 maps are read.
 *
 * Native people (Tier B for the Catawba card only). No Native actor, group or role exists, so no
 * `camp` is set: the card (`c-catawba`) is a narrator-only cutscene over landscape shots with three
 * lines, each carried by the Nation's own page and attributed to it. No Native person speaks, no
 * Native word or self-name is printed, no line says Catawba men fought at Camden, and no text says
 * that a nation reviewed anything.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M20 would unlock after M19 (ADR 0014). It is listed in ./unreleased.ts
 * and covered by tests/unit/mission-data-m20.test.ts.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const path = (id: string, points: Vec3[]): PathDef => ({ id, points });
const circle = (id: string, x: number, z: number, radius: number): ZoneDef => ({
  id,
  shape: 'circle',
  center: v(x, z),
  radius,
});
const box = (id: string, x: number, z: number, sizeX: number, sizeZ: number): ZoneDef => ({
  id,
  shape: 'box',
  center: v(x, z),
  size: { x: sizeX, y: 4, z: sizeZ },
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
const alertness = (level: 0 | 1 | 2 | 3): Action => ({ do: 'setAlertness', level });
const objectiveOn = (id: string): Action => ({
  do: 'setObjective',
  objective: id,
  state: 'active',
});
const show = (id: string): Action => ({ do: 'showMarker', marker: id });
const hide = (id: string): Action => ({ do: 'hideMarker', marker: id });
const env = (transitionSeconds: number, hourValue: number, weather: Weather = 'clear'): Action => ({
  do: 'setEnvironment',
  weather,
  hour: hourValue,
  transitionSeconds,
});
const startTimer = (name: string, seconds: number): Action => ({
  do: 'startTimer',
  timer: name,
  seconds,
});
const cancelTimer = (name: string): Action => ({ do: 'cancelTimer', timer: name });
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const wound = (target: string): Action => ({ do: 'casualty', target, state: 'wounded' });
const card = (dateStart: string, label: string, name: string, region: string): CardDef => ({
  date: { start: dateStart, label },
  place: { name, region },
});

// ---------------------------------------------------------------------------
// Sources named on caption lines. The wording of each quotation was read on its page or
// transcription (MD-20a on 2026-12-08, re-read at data lock on 2026-12-09 for the Catawba page,
// Williams and the Trust's 10 Facts); the History Notes name what was not re-read.
// ---------------------------------------------------------------------------

const WILLIAMS: SourceRef = {
  title:
    'Otho Holland Williams, "A Narrative of the Campaign of 1780" (1822), transcription (an American officer\'s account, written later)',
  url: 'https://losthistory.net/battleofcamden/ohw_narrative.htm',
};
const KIRKWOOD: SourceRef = {
  title: 'Capt. Robert Kirkwood, journal (Delaware Regiment), transcription',
  url: 'https://losthistory.net/battleofcamden/kirkwood.htm',
};
const CORNWALLIS: SourceRef = {
  title: 'Cornwallis to Germain, Camden, 21 August 1780, transcription',
  url: 'https://losthistory.net/battleofcamden/cc800821.htm',
};
const ABT_FACTS: SourceRef = {
  title: 'American Battlefield Trust, 10 Facts: The Battle of Camden',
  url: 'https://www.battlefields.org/learn/articles/10-facts-battle-camden',
};
const ABT_CAMDEN: SourceRef = {
  title: 'American Battlefield Trust, Camden Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/camden',
};
const ABT_KALB: SourceRef = {
  title: 'American Battlefield Trust, Johann de Kalb',
  url: 'https://www.battlefields.org/learn/biographies/johann-de-kalb',
};
const NPS_KM: SourceRef = {
  title: 'National Park Service, Kings Mountain Historical Handbook No. 22 (1955)',
  url: 'https://irma.nps.gov/DataStore/DownloadFile/466603',
};
const NPS_MINORITIES: SourceRef = {
  title: 'National Park Service, Patriot Minorities at the Battle of Cowpens',
  url: 'https://www.nps.gov/articles/000/patriot-minorities-at-the-battle-of-cowpens.htm',
};
const MSA_BLACK: SourceRef = {
  title: 'Maryland State Archives, Black Military Service',
  url: 'https://msa.maryland.gov/msa/main/html/bpmilitary.html',
};
const CATAWBA: SourceRef = {
  title: "Catawba Indian Nation, About The Nation (the Nation's own page)",
  url: 'https://catawba.com/about-the-nation',
};
const JAR_GATES: SourceRef = {
  title: 'Journal of the American Revolution, The Mysterious March of Horatio Gates',
  url: 'https://allthingsliberty.com/2020/09/the-mysterious-march-of-horatio-gates/',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's formula, so no line sets durationMs. Every line a
// composite speaks (the lieutenants, the sergeant, the mess, the stragglers and the rally officer)
// is invented, and the History Notes say so. Gates, Stevens, de Kalb, Williams, Cornwallis,
// Kirkwood, Hamilton and every named officer speak nowhere: their words are the narrator's
// attributed quotations or paraphrases. The number of Native speakers is zero.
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
const nar = (text: string, attested?: SourceRef): CaptionLine =>
  attested ? l('narrator', text, 'neutral', { attested }) : l('narrator', text, 'neutral');
const toPlayer = (speaker: string, text: string, tone: Tone, delivery?: Delivery): CaptionLine =>
  delivery
    ? l(speaker, text, tone, { to: 'player', delivery })
    : l(speaker, text, tone, { to: 'player' });

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    nar(
      'On 12 May the army at Charleston surrendered. The American Battlefield Trust counts nearly 6,000 Americans out of the war, with no organized army left in the South.',
      ABT_FACTS,
    ),
    nar(
      "On 29 May Tarleton's cavalry destroyed Colonel Abraham Buford's force at the Waxhaws. The Park Service's Kings Mountain handbook calls it \"the merciless slaughter\" of that force.",
      NPS_KM,
    ),
    nar(
      'Congress gave the new army to Horatio Gates, the general of Saratoga, although Washington had wanted Nathanael Greene.',
      ABT_FACTS,
    ),
    nar(
      'Gates took the short road through the pine barrens. Otho Holland Williams wrote that the longer road, with more food, would have been safest.',
      WILLIAMS,
    ),
    nar(
      'Williams wrote that more than two thirds of the army were militia who had never exercised together. A return counted 3,052 men fit for duty.',
      WILLIAMS,
    ),
    nar(
      "On 15 August each man drew meat, meal and a gill of molasses, and the army marched south at about ten at night. You are a Virginia militiaman in Stevens's brigade.",
      WILLIAMS,
    ),
  ],
  'd-column': [
    nar(
      'The orders for the march were these: the troops would keep "the profoundest silence," and a soldier who fired without his officer\'s command would be put to death.',
      WILLIAMS,
    ),
    toPlayer(
      'mate-2',
      'Whatever was in that molasses, it has gone through me like a knife.',
      'pain',
    ),
    toPlayer(
      'mate-1',
      'Half the column is in the bushes already. Keep your place and keep your mouth shut.',
      'determined',
    ),
    nar(
      'Williams wrote that the meal and molasses disordered very many of the men, who were breaking the ranks all night.',
      WILLIAMS,
    ),
  ],
  'd-sick': [
    l('mate-2', 'Give me your arm. If I have an arm I can keep my feet.', 'exhausted', {
      to: 'player',
    }),
    l('player', 'Lean on me. It is not far.', 'warm', { to: 'mate-2' }),
    toPlayer('mate-1', 'Good. Bring him up before the sergeant counts.', 'neutral'),
  ],
  'd-clash': [
    nar(
      "The advance guards met in the pines in the small hours. Williams says midnight, Kirkwood one o'clock, and Cornwallis half past two.",
      WILLIAMS,
    ),
    toPlayer(
      'lt-va',
      'Down! Get down, all of you! That is musketry in front of us!',
      'afraid',
      'shout',
    ),
    nar(
      "Armand's horsemen, hit in front, fell back on the infantry and threw the column into disorder, Williams wrote. Then the firing stopped.",
      WILLIAMS,
    ),
    toPlayer('mate-1', 'That was no patrol. Somebody has met the whole of them.', 'afraid'),
    toPlayer(
      'lt-va',
      'Form on the left of the line. Keep your files and keep your priming dry.',
      'determined',
    ),
  ],
  'd-council': [
    nar(
      'A prisoner told Williams that Lord Cornwallis himself commanded about three thousand regulars, five or six hundred yards in front.',
      WILLIAMS,
    ),
    nar(
      'Gates called his generals together. Williams wrote that he asked, "Gentlemen, what is best to be done?"',
      WILLIAMS,
    ),
    nar(
      'Williams wrote that all were mute until Brigadier General Stevens, of the Virginia militia, said, "Gentlemen, is it not too late now to do any thing but fight?"',
      WILLIAMS,
    ),
    nar(
      'Told of the British in front, de Kalb asked Williams, in Williams\'s account, "has the general given you orders to retreat the army?" No other advice was offered.',
      WILLIAMS,
    ),
    toPlayer(
      'mate-1',
      'Sleep if you can. They will come at first light, and the heat with them.',
      'exhausted',
    ),
  ],
  'd-dawn': [
    nar(
      'At dawn Captain Singleton saw the British uniforms about two hundred yards in front, and Williams ordered his guns to open.',
      WILLIAMS,
    ),
    toPlayer('lt-va', 'Steady. Look to your flints. Nobody fires without the word.', 'determined'),
    nar(
      'Williams saw the British deploying to their right and told Gates. Gates said "that\'s right" and "let it be done," the last order Williams received.',
      WILLIAMS,
    ),
    toPlayer(
      'lt-va',
      'Brigade, forward! Keep your dressing, and fix bayonets when you are told!',
      'determined',
      'shout',
    ),
    nar(
      'Stevens at once advanced his brigade. Williams then asked him for forty or fifty volunteers to run forward, take trees and begin the attack.',
      WILLIAMS,
    ),
  ],
  'd-rush': [
    nar(
      'The British came on firing and cheering. Williams wrote that General Stevens put his men in mind of their bayonets.',
      WILLIAMS,
    ),
    toPlayer('lt-va', 'Hold! Hold your fire until they are close! Make ready!', 'afraid', 'shout'),
  ],
  'd-li-stand': [
    l('player', 'Stand fast, lads. Fire when they are in range.', 'determined', { to: 'lt-va' }),
    toPlayer('lt-va', 'Good men! One volley, and then the bayonet!', 'determined', 'shout'),
    nar(
      'Williams wrote that the British came on so fast, "firing and huzzaing," that the militia were thrown into a panic, and that a panic "operates instantaneously."',
      WILLIAMS,
    ),
  ],
  'd-li-fall': [
    l('player', 'Back, back with the rest. There is no standing here.', 'afraid', { to: 'mate-1' }),
    nar(
      "Williams wrote that the militia generally threw down their loaded arms and fled. Part of Dixon's North Carolina regiment, beside the Maryland brigade, fired two or three rounds.",
      WILLIAMS,
    ),
  ],
  'd-n1-hesitate': [
    toPlayer('lt-va', 'Well, man? Stand or go, but do not stand there!', 'angry', 'shout'),
  ],
  'd-break': [
    nar(
      'The American Battlefield Trust writes that when the British presented bayonets, the Virginians "immediately turned and ran," and the North Carolinians followed.',
      ABT_CAMDEN,
    ),
    toPlayer(
      'mate-1',
      'The line is gone! The Marylanders are still standing by the road!',
      'afraid',
      'shout',
    ),
  ],
  'd-rd-join': [
    l('player', 'To the road! Go in with the Marylanders!', 'determined', {
      to: 'mate-1',
      delivery: 'shout',
    }),
    toPlayer(
      'sgt-md',
      'Virginia man! In on the right, and load! There is room in this line.',
      'determined',
      'shout',
    ),
    nar(
      'Williams wrote that the Second Maryland Brigade and the Delaware battalion met the British left "with very great firmness," and even advanced and took prisoners.',
      WILLIAMS,
    ),
  ],
  'd-rd-withdraw': [
    l('player', 'Through the second line! Fall in with the First Brigade!', 'afraid', {
      to: 'mate-1',
      delivery: 'shout',
    }),
    nar(
      'Williams wrote that the militia broke "pell mell" through the second line, which was the First Maryland Brigade, and that order was restored there in time to give the British a severe check.',
      WILLIAMS,
    ),
  ],
  'd-rd-follow': [
    l('player', 'Go! Go with them. Anywhere that is not here!', 'afraid', {
      to: 'mate-1',
      delivery: 'shout',
    }),
    nar(
      'Williams wrote that most of the Virginians fled to Hillsborough, where General Stevens soon discharged them, their terms of service being short.',
      WILLIAMS,
    ),
  ],
  'd-n2-hesitate': [
    toPlayer(
      'sgt-md',
      'Virginia man! Here or there, but do not stand in the road!',
      'angry',
      'shout',
    ),
  ],
  'd-stand': [
    nar(
      "Lord Rawdon's wing came against the Second Brigade, and Colonel Webster's 23rd and 33rd wheeled onto its open left.",
    ),
    nar(
      'Kirkwood of the Delaware Regiment wrote that the action became "very Desperate" and lasted about half an hour. Cornwallis wrote three quarters of an hour.',
      KIRKWOOD,
    ),
    nar(
      'Johann de Kalb fought on foot with the Second Brigade and fell. The Trust says he took some eleven wounds, most from the bayonet.',
      ABT_KALB,
    ),
  ],
  'd-stand-join': [
    toPlayer(
      'sgt-md',
      'Steady, Marylanders! Load and give fire! Hold the road!',
      'determined',
      'shout',
    ),
    toPlayer('mate-1', 'Your cartridge box is half full. Make every one count.', 'neutral'),
  ],
  'd-flank': [
    nar(
      'Cornwallis, seeing no American cavalry opposed to him, pushed forward his dragoons while his infantry charged with fixed bayonets. That ended it, Williams wrote.',
      WILLIAMS,
    ),
    toPlayer(
      'mate-1',
      'Horse on the right! Make for the swamp, they cannot follow us in that!',
      'afraid',
      'shout',
    ),
    nar(
      'Williams wrote that every corps was broken and that "Every one escaped as he could."',
      WILLIAMS,
    ),
  ],
  'd-neck': [
    toPlayer('lt-md', 'My leg. I cannot stand on it. Do not leave me for the horse.', 'pain'),
    nar(
      'Williams wrote that some men gave up their horses to carry off the wounded, and that the road for miles was strewn with signs of distress.',
      WILLIAMS,
    ),
  ],
  'd-rt-carry': [
    l('player', 'Put your arm over my neck. We go together.', 'determined', { to: 'lt-md' }),
    toPlayer('lt-md', 'Thank you. Go slow, and keep to the swamp edge.', 'exhausted'),
  ],
  'd-rt-stay': [
    l('player', 'Together, lads. We go as a mess, or not at all.', 'determined', { to: 'mate-1' }),
    nar(
      'Williams wrote that Major Anderson rallied a few men of different companies as he retreated, and that their firmness protected those who joined them.',
      WILLIAMS,
    ),
  ],
  'd-rt-save': [
    l('player', 'I am sorry, sir. I cannot carry you.', 'afraid', { to: 'lt-md' }),
    toPlayer('lt-md', 'Go, then.', 'exhausted'),
  ],
  'd-n3-hesitate': [toPlayer('lt-md', 'Soldier! Do not leave me here!', 'pain', 'shout')],
  'd-gather': [
    toPlayer('straggler', 'I lost my company in the swamp. Where are the Marylanders?', 'afraid'),
    l('player', 'On the road to the north. Come with me.', 'determined', { to: 'straggler' }),
  ],
  'd-rally': [
    toPlayer('rally-officer', 'Fall in here, and keep together. We march as a body.', 'determined'),
    nar(
      'Williams wrote that Colonel Gunby, Lieutenant Colonel Howard, Captain Kirkwood and Captain Dobson joined the retreat with a few officers and fifty or sixty men.',
      WILLIAMS,
    ),
  ],
  'd-end': [
    nar(
      'Gates, carried off with the militia, reached Charlotte that night, about 60 miles away, and Hillsborough by 19 August. Hamilton wrote of "One hundred and eighty miles in three days and a half."',
      ABT_FACTS,
    ),
    nar(
      'De Kalb was taken to Camden and died there on 19 August. The Trust says only half the Maryland and Delaware Continentals made it out.',
      ABT_KALB,
    ),
    nar(
      'American losses are not agreed. The Trust gives 1,050 and 324 British. Cornwallis wrote that eight or nine hundred were killed and about a thousand taken.',
      ABT_CAMDEN,
    ),
    nar(
      'From the summer of 1776 every Maryland infantry unit was integrated. The State Archives counts 95 Black men in the Maryland Line in 1778, about 2.7 percent.',
      MSA_BLACK,
    ),
    nar(
      'Pension applications say two Black men were at Camden: Record Primes, who said he was wounded in the head there, and Edward Harris. Both records are late.',
      NPS_MINORITIES,
    ),
    nar('In December Nathanael Greene took command of a new Southern army.'),
  ],
  'd-catawba': [
    nar(
      'The Catawba Indian Nation says on its own website: "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence."',
      CATAWBA,
    ),
    nar('The page does not say what Catawba men did at Camden.', CATAWBA),
    nar('The Catawba Indian Nation has its lands in York County, South Carolina, today.', CATAWBA),
  ],
  'd-ran': [
    nar(
      'You turn and run before the British reach the line. Williams wrote that most of the militia fled without firing a shot, and that he saw it himself.',
      WILLIAMS,
    ),
    nar(
      'The militia were hungry, sick from the night march and untried together. This game does not call them cowards, and it does not score this ending.',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role and map. The role is a composite Virginia militiaman, fixed male (the brigade was a body of
// men). 20 rounds and the bayonet are blockout values: no source gives the militia's issue.
// ---------------------------------------------------------------------------

const MILITIAMAN: RoleDef = {
  title: "A Virginia militiaman of Stevens's brigade (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-summer',
  loadout: ['militia-musket', 'bayonet', 'cartridge-box'],
  rounds: 20,
};

const REGION = 'South Carolina';

const zones: ZoneDef[] = [
  circle('z-start', -150, -270, 14),
  circle('z-clash', -150, -200, 14),
  box('z-va-line', 60, -5, 120, 16),
  box('z-advance', 60, 55, 120, 16),
  box('z-second-brigade', -115, 0, 80, 30),
  box('z-road', -150, -100, 70, 400),
  circle('z-neck', -150, -170, 16),
  circle('z-rally', -170, -285, 18),
];

const markers: MarkerDef[] = [
  marker('m-halt', 'The halt', 'z-clash'),
  marker('m-va-line', 'The Virginia line', 'z-va-line'),
  marker('m-nc-line', 'The North Carolina line', v(-35, -5), false),
  marker('m-advance', 'The advance', 'z-advance'),
  marker('m-first-line', 'The First Brigade', v(-90, -188)),
  marker('m-brit-line', 'The British line', v(-20, 178), false),
  marker('m-second-brigade', 'The Second Brigade', v(-150, 0)),
  { ...marker('m-lt-md', 'The wounded lieutenant', v(-150, -170)), side: 'friend' },
  marker('m-rally', 'The rally', 'z-rally'),
  { ...marker('m-strag', 'A lost militiaman', v(-205, -250)), side: 'friend' },
  { ...marker('m-mate-2', 'The sick man', v(-154, -240)), side: 'friend' },
  marker('m-flee', 'Away from the field', v(120, -430), false),
];

const paths: PathDef[] = [
  // The column's march to the halt, 70 m.
  path('p-night-road', [v(-150, -270), v(-150, -200)]),
  // The Virginia brigade files to the left of the line, about 295 m.
  path('p-deploy', [v(-150, -200), v(-60, -120), v(60, -30), v(60, -5)]),
  // Armand's horsemen come back through the column.
  path('p-armand-back', [v(-150, -90), v(-150, -250)]),
  // The Maryland and Delaware men fall back to the north along the road.
  path('p-md-retreat', [v(-115, 0), v(-140, -170), v(-165, -285)]),
  // The British dragoons ride for the road.
  path('p-dragoons', [v(-60, 120), v(-130, -40), v(-150, -170)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Nobody here is Native, so no `camp` is
// set. Everyone named is essential: only a scripted `casualty` can wound or kill them, and none of
// those count toward `losses`. Actors that belong to a later beat start hidden and come in with
// `spawnActor` (E-21b).
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'lt-va',
    name: 'A lieutenant of your company',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-150, -262, 180),
    behavior: 'column-march:p-night-road',
    essential: true,
  },
  {
    id: 'mate-1',
    name: 'An older militiaman of your mess',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-146, -266, 180),
    behavior: 'column-march:p-night-road',
    essential: true,
  },
  {
    // Sick from the molasses; alive in every run.
    id: 'mate-2',
    name: 'A young militiaman of your mess',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-154, -240, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'sgt-md',
    name: 'A sergeant of the Second Maryland Brigade',
    character: 'continental-sergeant',
    side: 'patriot',
    spawn: at(-125, 0, 180),
    behavior: 'line-hold',
    essential: true,
    initial: false,
  },
  {
    // Composite and invented: no real officer is the wounded man.
    id: 'lt-md',
    name: 'A lieutenant of the First Maryland Brigade',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-150, -170, 180),
    behavior: 'line-hold',
    essential: true,
  },
  {
    id: 'rally-officer',
    name: 'An officer of the Maryland Line',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-175, -280, 180),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'straggler',
    name: 'A lost militiaman',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-205, -250, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    // Real person; no spoken line. His reported words are the narrator's quotation (`d-council`).
    id: 'stevens',
    name: 'Brigadier General Edward Stevens',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(80, -25, 180),
    behavior: 'idle',
    essential: true,
    mount: 'horse-officer',
    initial: false,
  },
  {
    // Seen at 25 m or more, on foot with the Second Brigade, with no line.
    id: 'de-kalb',
    name: 'Major General Johann de Kalb',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-120, -2, 180),
    behavior: 'line-hold',
    essential: true,
    historicalFigure: 'de-kalb-johann',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 50 for the Virginians, 1 in 200 for the North
// Carolinians and 1 in 80 for the British; the History Notes say so. The mounted groups use
// `GroupDef.mount` (E-21b), so no rider is a separate actor.
// ---------------------------------------------------------------------------

const groups: GroupDef[] = [
  {
    id: 'g-va',
    side: 'patriot',
    unit: "Stevens's Virginia brigade (14 shown of about 700)",
    character: 'militia-man',
    loadout: ['militia-musket', 'bayonet'],
    count: 14,
    formation: 'column',
    spawn: at(-150, -262, 180),
    behavior: 'column-march:p-night-road',
    npc: { troop: 'militia', fireAt: 60, breakAt: 0.1 },
  },
  {
    id: 'g-mess',
    side: 'patriot',
    unit: 'Your mess (3 shown)',
    character: 'militia-man',
    loadout: ['militia-musket'],
    count: 3,
    formation: 'crowd',
    countsAsLoss: true,
    spawn: at(-155, -268, 180),
    behavior: 'column-march:p-night-road',
    npc: { troop: 'militia', fireAt: 60 },
  },
  {
    id: 'g-nc',
    side: 'patriot',
    unit: 'North Carolina militia (8 shown of about 1,800)',
    character: 'militia-man',
    loadout: ['militia-musket'],
    count: 8,
    formation: 'line',
    spawn: at(-35, -5, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'militia', fireAt: 60, breakAt: 0.1 },
  },
  {
    id: 'g-md2',
    side: 'patriot',
    unit: 'Second Maryland Brigade and the Delaware regiment (12 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet', 'cartridge-box'],
    count: 12,
    formation: 'line',
    spawn: at(-115, -5, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'continental', fireAt: 50, breakAt: 0.6 },
  },
  {
    id: 'g-md1',
    side: 'patriot',
    unit: 'First Maryland Brigade, the second line (6 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet', 'cartridge-box'],
    count: 6,
    formation: 'line',
    spawn: at(-90, -188, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'continental', fireAt: 50, breakAt: 0.5 },
  },
  {
    id: 'g-guns',
    side: 'patriot',
    unit: "Singleton's battery (2 guns, 6 gunners shown)",
    character: 'continental-artillery',
    loadout: ['six-pounder'],
    count: 6,
    formation: 'line',
    spawn: at(-35, -10, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'continental' },
  },
  {
    id: 'g-webster',
    side: 'british',
    unit: 'The British right: light infantry, 23rd and 33rd (14 shown)',
    character: 'redcoat-line-infantry',
    characters: ['redcoat-line-infantry', 'redcoat-light-infantry'],
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
    count: 14,
    formation: 'line',
    spawn: at(60, 178, 0),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'regular', fireAt: 75 },
  },
  {
    // Dress of the Volunteers of Ireland, the Legion infantry and the Royal North Carolina
    // Regiment is an art gap; the line infantry look stands in.
    id: 'g-rawdon',
    side: 'british',
    unit: 'The British left: Volunteers of Ireland, Legion infantry, Royal North Carolina Regiment (10 shown)',
    character: 'redcoat-line-infantry',
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
    count: 10,
    formation: 'line',
    spawn: at(-90, 178, 0),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'regular', fireAt: 75 },
  },
  {
    id: 'g-rally',
    side: 'patriot',
    unit: 'The rally (10 shown of 50 or 60)',
    character: 'continental-private',
    loadout: ['continental-musket'],
    count: 10,
    formation: 'crowd',
    spawn: at(-170, -285, 0),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-strag',
    side: 'patriot',
    unit: 'Two stragglers beside the lost militiaman',
    character: 'militia-man',
    count: 2,
    formation: 'crowd',
    spawn: at(-207, -252, 90),
    behavior: 'idle',
    initial: false,
  },
  {
    // A squadron cannot be one actor; the mount field puts the two riders on `horse-bay`.
    id: 'g-armand',
    side: 'patriot',
    unit: "Horsemen of Armand's Legion (2 shown)",
    character: 'militia-man',
    count: 2,
    formation: 'column',
    mount: 'horse-bay',
    spawn: at(-150, -90, 0),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-dragoons',
    side: 'british',
    unit: 'British Legion dragoons (3 shown)',
    character: 'redcoat-light-infantry',
    count: 3,
    formation: 'column',
    mount: 'horse-bay',
    spawn: at(-60, 250, 0),
    behavior: 'idle',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Dialogue for each cutscene runs inside its
// shots (tested). No figure is held on any shot of `c-end`, `c-catawba` or `c-ran`.
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(-160, 3, -300), p3(-150, 2, -250), 5),
  shot(p3(-190, 18, -330), p3(-150, 6, -240), 12, p3(-120, 22, -300)),
  shot(p3(-190, 3, -255), p3(-150, 2, -240), 11),
  shot(p3(-150, 2, -285), p3(-150, 2, -240), 11),
  shot(p3(-150, 8, -300), p3(-150, 4, -200), 21, p3(-150, 12, -260)),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 0, sound: 'snd-night-pines' }],
  },
  {
    // The what-if: a lone figure running north along a pale sand road in the first light, others
    // behind him, backs only. No face is held, no pursuit and no punishment.
    id: 'c-ran',
    dialogue: 'd-ran',
    shots: [
      shot(p3(-130, 3, -60), p3(-150, 2, -140), 11),
      shot(p3(-170, 4, -260), p3(-150, 2, -330), 11),
    ],
  },
  {
    // The pine ground in a hot haze: no figure held, no grave, wound or body shown.
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      shot(p3(-200, 6, -120), p3(-150, 3, -60), 14),
      shot(p3(-150, 3, -300), p3(-150, 2, -200), 15),
      shot(p3(-210, 5, -340), p3(-170, 2, -345), 15),
      shot(p3(-140, 12, -250), p3(-150, 3, -450), 14),
    ],
  },
  {
    // Landscape only: no figure held on any shot, no costume, ornament or sound for any Native
    // person, no church, graveyard or grave, and no image of a Catawba person.
    id: 'c-catawba',
    dialogue: 'd-catawba',
    shots: [
      shot(p3(-150, 4, -100), p3(-150, 18, 100), 6),
      shot(p3(-130, 3, -200), p3(-150, 2, -300), 6),
      shot(p3(210, 6, 20), p3(260, 1, 60), 6),
      shot(p3(60, 3, 120), p3(120, 3, 180), 6),
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): four primary, four optional. Objectives are read only while active.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-march',
    text: 'Keep up with the column',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-halt',
    completeWhen: flag('halted'),
  },
  {
    id: 'o-line',
    text: 'Take your place on the left of the line',
    kind: 'primary',
    marker: 'm-va-line',
    completeWhen: inZone('z-va-line'),
  },
  {
    id: 'o-road',
    text: 'Reach the Waxhaws Road',
    kind: 'primary',
    marker: 'm-second-brigade',
    completeWhen: all(flag('n2-done'), not(flag('fled-militia')), inZone('z-road')),
  },
  {
    id: 'o-rally',
    text: 'Reach the rally at the north end of the road',
    kind: 'primary',
    marker: 'm-rally',
    completeWhen: all(flag('n3-done'), inZone('z-rally')),
  },
  {
    id: 'o-sick',
    text: 'Help the sick man keep his place',
    kind: 'optional',
    marker: 'm-mate-2',
    completeWhen: all(flag('sick-carry'), inZone('z-clash', 'mate-2')),
    failWhen: all(inZone('z-va-line'), not(flag('sick-helped')), not(flag('sick-carry'))),
    onComplete: [
      { do: 'unpair', actor: 'mate-2' },
      setFlag('sick-helped'),
      behave('mate-2', 'idle'),
    ],
  },
  {
    id: 'o-fire',
    text: 'Fire before the line goes',
    kind: 'optional',
    marker: 'm-advance',
    completeWhen: flag('fired-before-break'),
  },
  {
    id: 'o-gather',
    text: 'Bring the stragglers to the rally',
    kind: 'optional',
    marker: 'm-strag',
    completeWhen: all(flag('strag-led'), inZone('z-rally', 'straggler')),
  },
  {
    id: 'o-wounded',
    text: 'Carry the lieutenant to the rally',
    kind: 'optional',
    marker: 'm-lt-md',
    completeWhen: all(flag('carrying'), inZone('z-rally', 'lt-md')),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. Every node is a game frame: no source records one militiaman choosing. The what-if option
// ends the mission in a cutscene and carries no grade. Nothing here changes M21. Every other option
// and hesitate result ends with the node's `done` flag.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-line',
    prompt: 'The British are coming on at the run, firing and cheering. What do you do?',
    speaker: 'lt-va',
    options: [
      {
        id: 'stand',
        label: 'Stand and fire as they close',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You stood and fired as the British came on, and the line went around you.',
        do: [say('d-li-stand'), setFlag('held'), startTimer('t-break', 17), setFlag('n1-done')],
      },
      {
        id: 'fall',
        label: 'Fall back with the line when it gives way',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You fell back with the line when it gave way, as most of the Virginians did.',
        do: [say('d-li-fall'), setFlag('fell-back'), startTimer('t-break', 16), setFlag('n1-done')],
      },
      {
        // The what-if: the same act the record shows, done before the British arrive. Not scored,
        // and no caption calls anyone a coward.
        id: 'run',
        label: 'Run before they reach the line',
        tone: 'dark',
        historical: true,
        gradeWeight: 0,
        summary: 'You ran before the British reached the line.',
        do: [cutscene('c-ran'), end('o-wi-ran')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the line took you back with it.',
      gradeWeight: -0.25,
      do: [
        say('d-n1-hesitate'),
        setFlag('fell-back'),
        startTimer('t-break', 14),
        setFlag('n1-done'),
      ],
    },
  },
  {
    id: 'n-road',
    prompt:
      'The militia are streaming past, and the Marylanders still stand by the road. What do you do?',
    speaker: 'sgt-md',
    options: [
      {
        id: 'join',
        label: 'Go in with the Second Brigade on the road',
        tone: 'heroic',
        gradeWeight: 1,
        summary:
          'You went in with the Second Maryland Brigade and the Delaware regiment on the road.',
        do: [
          say('d-rd-join'),
          setFlag('at-road'),
          show('m-second-brigade'),
          startTimer('t-stand', 19),
          setFlag('n2-done'),
        ],
      },
      {
        id: 'withdraw',
        label: 'Fall in with the First Brigade behind the road',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You fell in with the First Brigade behind the road.',
        do: [
          say('d-rd-withdraw'),
          show('m-first-line'),
          startTimer('t-stand', 17),
          setFlag('n2-done'),
        ],
      },
      {
        // Not a what-if: the player reaches the neck and the rally by the same road, and `o-road`
        // fails. Williams records that most of the Virginians went this way.
        id: 'follow',
        label: 'Follow the militia off the field',
        tone: 'dark',
        historical: true,
        gradeWeight: -0.75,
        summary: 'You followed the militia off the field, as most of the Virginians did.',
        do: [
          say('d-rd-follow'),
          setFlag('fled-militia'),
          { do: 'setObjective', objective: 'o-road', state: 'failed' },
          show('m-flee'),
          startTimer('t-stand', 13),
          setFlag('n2-done'),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant pointed you at the second line.',
      gradeWeight: -0.25,
      do: [
        say('d-n2-hesitate'),
        show('m-first-line'),
        startTimer('t-stand', 10),
        setFlag('n2-done'),
      ],
    },
  },
  {
    id: 'n-retreat',
    prompt:
      'A wounded lieutenant lies at the neck of the road, and the dragoons are close. What do you do?',
    speaker: 'lt-md',
    options: [
      {
        id: 'carry',
        label: 'Take his arm and carry him out',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You carried a wounded lieutenant out along the road.',
        do: [
          say('d-rt-carry'),
          { do: 'pair', kind: 'assist', actor: 'lt-md', with: ['player'] },
          setFlag('carrying'),
          show('m-rally'),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'stay',
        label: 'Stay with your mess and keep going',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You stayed with your mess and kept going.',
        do: [
          say('d-rt-stay'),
          behave('g-mess', 'follow:player'),
          show('m-rally'),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'save',
        label: 'Leave him and save yourself',
        tone: 'dark',
        historical: true,
        gradeWeight: -0.75,
        summary: 'You left the wounded man and saved yourself.',
        do: [say('d-rt-save'), setFlag('alone'), show('m-rally'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You froze, and your mess pulled you on without him.',
      gradeWeight: -0.25,
      do: [
        say('d-n3-hesitate'),
        behave('g-mess', 'follow:player'),
        show('m-rally'),
        setFlag('n3-done'),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card or role switch is a hold, so the actions
// after it wait for it to end. Alertness (ADR 0020 decision 7): 0 at the start, 1 from the dawn
// card, 2 on the advance, 3 from the British rush (live fire), 1 again at the rally. The weapon
// lock keeps the player's fire shut below alertness 2, as Williams's orders for the march have it.
// ---------------------------------------------------------------------------

const DAWN_CARD: Action = {
  do: 'showCard',
  card: card('1780-08-16', 'August 16, 1780, first light', 'Sanders Creek, near Camden', REGION),
  text: 'Cornwallis wrote of a dead calm, with a little haziness in the air that kept the smoke from rising.',
  seconds: 4,
};

const triggers: MissionDef['triggers'] = [
  // --- Beat 1: the night road ---
  {
    id: 'tr-start',
    when: objective('o-march', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(0),
      { do: 'weaponLock', fireBelowAlertness: 2 },
      env(1, 22),
      show('m-halt'),
      show('m-mate-2'),
      objectiveOn('o-sick'),
      sound('snd-night-pines'),
      { do: 'playSound', sound: 'snd-march-column', loop: true },
      say('d-column'),
    ],
  },
  {
    id: 'tr-sick',
    when: interact('mate-2'),
    do: [
      setFlag('sick-carry'),
      hide('m-mate-2'),
      { do: 'pair', kind: 'assist', actor: 'mate-2', with: ['player'] },
      say('d-sick'),
    ],
  },
  {
    id: 'tr-clash',
    when: inZone('z-clash'),
    do: [
      { do: 'stopSound', sound: 'snd-march-column' },
      setFlag('halted'),
      objectiveOn('o-line'),
      show('m-va-line'),
      env(5, 0.5),
      behave('g-va', 'column-march:p-deploy'),
      behave('lt-va', 'goto:m-va-line'),
      behave('mate-1', 'follow:player'),
      behave('g-mess', 'follow:player'),
      spawn('g-armand'),
      behave('g-armand', 'ride:p-armand-back'),
      sound('snd-shot-unseen'),
      sound('snd-hooves-road'),
      say('d-clash'),
    ],
  },
  {
    id: 'tr-council',
    when: inZone('z-va-line'),
    do: [
      checkpoint('cp-line'),
      hide('m-va-line'),
      despawn('g-armand'),
      spawn('g-nc'),
      spawn('g-md2'),
      spawn('g-md1'),
      spawn('g-guns'),
      spawnActor('sgt-md'),
      spawnActor('de-kalb'),
      spawnActor('stevens'),
      env(8, 3),
      startTimer('t-dawn', 46),
      sound('snd-night-pines'),
      say('d-council'),
    ],
  },
  // --- Beat 2: first light and the advance ---
  {
    id: 'tr-dawn',
    when: timer('t-dawn'),
    do: [
      DAWN_CARD,
      env(6, 4.9),
      checkpoint('cp-dawn'),
      alertness(1),
      spawn('g-webster'),
      spawn('g-rawdon'),
      objectiveOn('o-fire'),
      show('m-brit-line'),
      sound('snd-cannon-six'),
      sound('snd-drum-muster'),
      // E-19: Singleton's two guns serve until the line breaks (canister once the British close).
      behave('g-guns', 'gun-drill'),
      say('d-dawn'),
    ],
  },
  {
    // A player who stays at the line still meets the British: the rush also follows a timer.
    id: 'tr-advance',
    when: done('d-dawn'),
    do: [
      alertness(2),
      behave('g-va', 'line-advance:m-advance'),
      show('m-advance'),
      startTimer('t-rush', 45),
    ],
  },
  {
    id: 'tr-rush',
    when: any(inZone('z-advance'), timer('t-rush')),
    do: [
      alertness(3),
      hide('m-advance'),
      behave('g-webster', 'line-advance:m-va-line'),
      behave('g-rawdon', 'line-advance:m-nc-line'),
      sound('snd-huzza-regulars'),
      sound('snd-volley-regulars'),
      say('d-rush'),
    ],
  },
  { id: 'tr-n1', when: done('d-rush'), do: [startChoice('n-line')] },
  {
    id: 'tr-fired',
    when: all({ kind: 'stat', stat: 'shotsFired', atLeast: 2 }, not(flag('line-broke'))),
    do: [setFlag('fired-before-break')],
  },
  // --- Beat 3: the break and the stand ---
  {
    id: 'tr-break',
    when: timer('t-break'),
    do: [
      setFlag('line-broke'),
      env(3, 5.5),
      checkpoint('cp-break'),
      objectiveOn('o-road'),
      behave('g-va', 'flee:m-flee'),
      behave('g-nc', 'flee:m-flee'),
      behave('g-guns', 'flee:m-flee'),
      behave('g-rawdon', 'line-advance:m-second-brigade'),
      behave('g-webster', 'charge-bayonet:m-nc-line'),
      startTimer('t-gone', 45),
      say('d-break'),
    ],
  },
  { id: 'tr-n2', when: done('d-break'), do: [startChoice('n-road')] },
  {
    id: 'tr-gone',
    when: timer('t-gone'),
    do: [despawn('g-va'), despawn('g-nc'), despawn('g-guns')],
  },
  {
    id: 'tr-stand',
    when: timer('t-stand'),
    do: [
      behave('g-md1', 'retreat:p-md-retreat'),
      startTimer('t-dekalb', 20),
      startTimer('t-flank', 40),
      sound('snd-volley-regulars'),
      say('d-stand'),
    ],
  },
  {
    id: 'tr-stand-join',
    when: all(done('d-stand'), flag('at-road')),
    do: [say('d-stand-join')],
  },
  { id: 'tr-dekalb', when: timer('t-dekalb'), do: [wound('de-kalb')] },
  // --- Beat 4: the retreat and the rally ---
  {
    id: 'tr-flank',
    when: timer('t-flank'),
    do: [
      setFlag('flank-on'),
      env(3, 5.9),
      wound('lt-md'),
      behave('g-md2', 'retreat:p-md-retreat'),
      spawn('g-dragoons'),
      behave('g-dragoons', 'ride:p-dragoons'),
      behave('g-webster', 'charge-bayonet:z-road'),
      spawn('g-rally'),
      spawn('g-strag'),
      spawnActor('rally-officer'),
      spawnActor('straggler'),
      startTimer('t-cut', 300),
      objectiveOn('o-rally'),
      objectiveOn('o-gather'),
      show('m-strag'),
      show('m-rally'),
      sound('snd-hooves-road'),
      say('d-flank'),
    ],
  },
  {
    id: 'tr-neck',
    when: all(flag('flank-on'), inZone('z-neck')),
    do: [
      checkpoint('cp-neck'),
      objectiveOn('o-wounded'),
      show('m-lt-md'),
      sound('snd-groan', 'z-neck'),
      say('d-neck'),
    ],
  },
  { id: 'tr-n3', when: done('d-neck'), do: [startChoice('n-retreat')] },
  {
    id: 'tr-strag',
    when: interact('straggler'),
    do: [
      setFlag('strag-led'),
      hide('m-strag'),
      behave('straggler', 'follow:player'),
      behave('g-strag', 'follow:player'),
      say('d-gather'),
    ],
  },
  {
    id: 'tr-rally',
    when: all(flag('n3-done'), inZone('z-rally')),
    do: [
      cancelTimer('t-cut'),
      { do: 'unpair', actor: 'lt-md' },
      alertness(1),
      setFlag('rallied'),
      hide('m-rally'),
      despawn('g-webster'),
      despawn('g-rawdon'),
      despawn('g-dragoons'),
      say('d-rally'),
    ],
  },
  // --- The close and the Catawba card ---
  {
    id: 'tr-end',
    when: done('d-rally'),
    do: [env(3, 7), cutscene('c-end')],
  },
  {
    id: 'tr-catawba',
    when: done('d-end'),
    do: [env(3, 9), cutscene('c-catawba')],
  },
  { id: 'tr-finish', when: done('d-catawba'), do: [end('o-pass-rally')] },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` stay within the 200-word card cap,
// with the honest limits in their own block. Every figure is given with the source that gives it.
// No nation reviewed this mission, and no text here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 16 August 1780 Lord Cornwallis defeated Horatio Gates's Southern Army near Camden, South Carolina. Both armies marched in the night, met in the pines in the small hours and formed up. At dawn the British came on with the bayonet, the Virginia militia on the left broke, and the North Carolina militia followed. The Maryland and Delaware Continentals held the right until the British turned their flank. Johann de Kalb was mortally wounded, and Gates rode to Charlotte that night. The Trust counts 1,050 American casualties and 324 British, though the sources differ. Nathanael Greene took command in December.";

const DRAMATIZED: string[] = [
  'The militiaman, his mess, the lieutenant, the sergeant, the wounded lieutenant, the rally officer and every line they speak are invented.',
  'The ground is folded: the lines were about 1,200 yards wide, and the map shows about a third.',
  'The three choices are game frames. No source records one Virginia militiaman choosing among them.',
  'The words of Gates, Stevens, de Kalb and Williams are reported by Williams, years later, and the narrator reads them.',
  'The wounded lieutenant and the rally are staged. The sources say only that wounded men were left and that fifty or sixty rallied.',
];

const LIMITS: string[] = [
  "Williams is the main source, written in 1822 by the army's deputy adjutant general, who had his own part in the day. Pinckney's narrative and Senf's journal defend the night march as a plan to reach a defensive position on Sanders Creek (Journal of the American Revolution); the tradition that Gates meant to surprise the British rests on Williams. The words the game gives to Gates, Stevens and de Kalb are Williams's reports of what they said.",
  'The hour of the night contact: midnight (Williams), about one in the morning (Kirkwood) and about half past two (Cornwallis). The game says "in the small hours".',
  'American strength. Gates\'s own estimate was "upwards of seven thousand" (Williams). A field return counted 3,052 rank and file fit for duty: Williams has it handed to Gates as the council that read the night orders broke up, and some timelines date it to 13 August. The Trust counts 3,690 engaged against 2,239 British. Cornwallis put his own force at about 1,400 regulars and provincials with 400 to 500 others. The game says "3,052 fit" and prints no other figure.',
  'The order of battle. Williams puts the Maryland division, "including the Delawares", on the right, the North Carolina militia in the center and the Virginia militia on the left, with the First Brigade as a second line about 200 yards behind. Kirkwood\'s journal puts the Second Brigade on the right, the First "in the Center" and the militia on the left. The game follows Williams.',
  '"At least two thirds" of the army fled without firing is Williams\'s own estimate from what he saw. Part of Dixon\'s regiment fired "two or three rounds of cartridge". The Trust\'s words are that the Virginians "immediately turned and ran". The militia were more than two thirds of the army, had never exercised together, and many were ill from the night\'s molasses. The game does not call anyone a coward.',
  'Whether every Virginian carried a bayonet is in no source. Williams says Stevens "put his men in mind of their bayonets"; the game gives the player one.',
  "De Kalb's wounds: \"some eleven wounds, the majority from the bayonet\" (the Trust's biography); three gunshot wounds and several bayonet wounds (the Trust's 10 Facts); a sabre cut among several (Encyclopedia.com). He lingered three days and died on 19 August (the Trust).",
  'How the retreat went. Williams writes that "Not even a company retired in any order", and also that Anderson rallied "a few men of different companies" and that Gunby, Howard, Kirkwood and Dobson formed a junction with "fifty or sixty men". The Trust writes that the remaining Continentals "made their way through the swamp thicket to the west" and that only half of the Maryland and Delaware Continentals got out. Kirkwood lost Lieutenant Colonel Vaughan, Major Patten, six officers and 70 rank and file as prisoners.',
  'American losses: 1,050 (the Trust\'s data box); "between eight and nine hundred were killed" and about 1,000 prisoners (Cornwallis); about 1,900 killed or captured (the Library of Congress blog); nearly 1,000 killed and 1,000 captured (a state brochure). British losses: 324 (the Trust, from Fortescue) or 331 (carolana). The game says "about 1,000" and "about 325".',
  'Gates\'s ride is "about 60 miles" to Charlotte that night (the Trust\'s 10 Facts); Hamilton\'s "One hundred and eighty miles in three days and a half" is the Trust\'s quotation, and the letter itself was not re-read. Gates later regained a northern command. Williams says Armand\'s Legion "did not take any part in the action of the 16th", and the game does not follow that thread.',
  'The Catawba card. The Nation\'s page says its people "aligned with the patriots and fought with them against England"; it names no battle and no person in the war. It also says "one of only three tribes to do so" and that Washington\'s journals "mention the fierceness of the Catawba Warriors many times"; no journal was checked and neither is used. The page gives 1760 as "less than 1,000" and the Nation\'s archivist, quoted by a news report, "about 300", so no number is printed. The Nation\'s self-name is on its page and not on the card. The smallpox losses and the land loss are the Nation\'s history to tell and are not scripted here.',
  'Williams (1822), an American officer, lists "the whole tribe of Catawba Indians (about three hundred in number, about fifty or sixty of whom were warriors, but indifferently armed)" among the people on the road from Charlotte to Salisbury after the battle. It is a later description by one man, and it places the group on that road, not at Camden.',
  'The Waxhaws. The Park Service\'s Kings Mountain handbook, in its own voice, calls it "the merciless slaughter" of Buford\'s force when it describes what some Patriots wanted to avenge at Kings Mountain. Whether it was policy or a loss of control is argued by historians; no page opened for this mission settles it.',
  'Black soldiers. The State Archives counts 95 Black men in the Maryland Line in 1778, about 2.7 percent, not counting men before or after 1778 or in the state militia. Record Primes (a free man of color, pension application 16 December 1846, aged 86) is summarised by the Park Service as wounded in the head at Camden, and his claim was denied for lack of six months\' proof. Edward Harris (19 November 1852) "stated that he and his parents were free blacks" and lists Camden among his battles. These are late statements; no muster roll was opened.',
  'The ground. The lines were about 1,200 yards wide (Encyclopedia.com) and the map shows about a third; no source gives heights, slopes or the width of the road, and the neck, the swamp edge and the rally are the game\'s placement of the Trust\'s "swamp thicket to the west". The weather is Cornwallis\'s "dead calm, with a little haziness"; the moon is a computation, not a source.',
];

const SOURCES: SourceRef[] = [
  ABT_CAMDEN,
  ABT_FACTS,
  ABT_KALB,
  WILLIAMS,
  KIRKWOOD,
  CORNWALLIS,
  NPS_KM,
  NPS_MINORITIES,
  MSA_BLACK,
  JAR_GATES,
  CATAWBA,
];

export const M20: MissionDef = {
  schemaVersion: 3,
  id: 'a6-camden',
  act: 6,
  order: 20,
  title: 'Camden',
  date: { start: '1780-08-15', end: '1780-08-16', label: 'August 15, 1780, ten at night' },
  place: { name: 'Camden battlefield', region: REGION, lat: 34.31, lon: -80.6 },
  role: MILITIAMAN,
  targetMinutes: [10, 12],
  map: {
    pack: 'set-09-carolinas',
    terrain: 'set-09-carolinas-m3',
    sizeMeters: [900, 900],
    spawn: at(-150, -270, 180),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 22, weather: 'clear', season: 'summer' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  actors,
  groups,
  dialogue: splitCaptions(dialogue, 210),
  cutscenes,
  objectives,
  choices,
  triggers,
  failConditions: [
    {
      id: 'fc-killed',
      when: { kind: 'playerDead' },
      outcome: 'o-fail-killed',
      message:
        'You died at Camden. The Trust gives 1,050 American casualties, and the sources do not agree on the number.',
    },
    {
      // 300 s from the flank turning, for a player outside the rally. Capture is historical
      // (Cornwallis: about 1,000 taken; Kirkwood: 70 rank and file of his regiment and its officers).
      id: 'fc-taken',
      when: all(timer('t-cut'), not(inZone('z-rally'))),
      outcome: 'o-fail-taken',
      message:
        'The British cavalry caught you on the road. Cornwallis wrote that about a thousand Americans were taken.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The column on the road, before the halt' },
    { id: 'cp-line', label: 'The Virginia line in the dark' },
    { id: 'cp-dawn', label: 'The line at first light, before the advance' },
    { id: 'cp-break', label: 'The broken line, before the choice' },
    { id: 'cp-neck', label: 'The neck of the road, before the choice' },
  ],
  outcomes: [
    {
      id: 'o-pass-rally',
      kind: 'pass',
      title: 'Rally on the Road',
      summary:
        "You reached the rally on the Waxhaws Road. About 1,000 Americans were lost at Camden by the Trust's count, and 50 or 60 men formed on the retreat and went on together.",
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed at Camden',
      summary:
        'You died at Camden. The sources do not agree on American losses; the Trust gives 1,050.',
    },
    {
      id: 'o-fail-taken',
      kind: 'fail',
      title: 'Taken at Camden',
      summary:
        'The British cavalry caught you on the road. Cornwallis wrote that about 1,000 Americans were taken, and Kirkwood that 70 rank and file of his regiment were.',
    },
    {
      id: 'o-wi-ran',
      kind: 'whatif',
      title: 'The First to Run',
      summary:
        'You ran before the British reached the line. Williams wrote that at least two thirds of the army fled without firing a shot, and that he saw it himself.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 30 },
      { metric: 'casualties', weight: 20, maxLosses: 3 },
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
