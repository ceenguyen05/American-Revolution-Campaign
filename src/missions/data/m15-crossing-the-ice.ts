import type {
  Action,
  ActorDef,
  BoatOrder,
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
  SegmentDef,
  SourceRef,
  StageDef,
  Tone,
  Transform,
  Vec3,
  Weather,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M15, Crossing the Ice (night of 25 December and morning of 26 December 1776, McConkey's Ferry
 * and Trenton). Source of truth for the beats, numbers and wording is
 * docs/missions/m15-crossing-the-ice.md; the dialogue ids below (d-slope, d-gun-help ...) are the
 * script's ids, and the data notes and deviations are in its section 17. Rulings: docs/decisions/
 * 0019 (M15 script rulings: a Virginian at an oar, a mid-stage Hessian segment with a return,
 * `durham-m15` at the data build, a spawn-swap surrender), 0012 (S-28 stage holds, S-50 crop
 * ids), 0020 (alertness; E-21a `surrender` exists but the ruling keeps the spawn swap), 0021
 * (neutral wording), 0023 (captions with `to`). No Native person or nation appears in this
 * mission (tier C).
 *
 * Two stages and one segment. Stage `start` is the ferry window (set #7, crop m2, 700 x 500 m =
 * 0.35 km2; a bounded set piece of one river and its two banks). Stage `trenton` is the town
 * (set #7, crop m1, 700 x 1000 m = 0.70 km2). The Hessian segment (`seg-hess`) is entered with
 * `switchRole` inside the Trenton stage, and `switchRole main` returns the American to where he
 * was left. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise. Every position is a blockout value until the crop
 * and the period plans are in.
 *
 * Nobody is hurt by a player branch: the Hessian wounded, the surrendering garrison and the
 * prisoners are never targets, Rall never appears, and the segment is a scripted walk (alertness
 * 2, scripted casualties).
 *
 * Engine needs the data degrades around (engine task E-20, script section 14): the `durham-m15`
 * boat profile (named on the boarding since E-20; the Durham rows with two of the company and a
 * set load), the flat ferry boats, river ice, sleet, the street
 * fight and a same-stage `switchRole` to a segment and back (the first build must run it once).
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M15 would unlock after M14 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m15.test.ts.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const path = (id: string, points: Vec3[], corridor?: number): PathDef =>
  corridor === undefined ? { id, points } : { id, points, corridor };
const circle = (id: string, x: number, z: number, radius: number, label?: string): ZoneDef =>
  label
    ? { id, label, shape: 'circle', center: v(x, z), radius }
    : { id, shape: 'circle', center: v(x, z), radius };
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
const not = (of: Condition): Condition => ({ kind: 'not', of });
const inZone = (zone: string, who?: string): Condition =>
  who === undefined ? { kind: 'inZone', zone } : { kind: 'inZone', zone, who };
const done = (dialogue: string): Condition => ({ kind: 'dialogueDone', dialogue });
const timer = (name: string): Condition => ({ kind: 'timerElapsed', timer: name });
const interact = (target: string): Condition => ({ kind: 'interact', target });
const chose = (node: string, option: string): Condition => ({ kind: 'choice', node, option });
const atLeast = (name: string, value: number): Condition => ({
  kind: 'flagAtLeast',
  flag: name,
  value,
});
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
const addFlag = (name: string, by: number): Action => ({ do: 'addFlag', flag: name, by });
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
const env = (transitionSeconds: number, hourValue?: number, weather?: Weather): Action => ({
  do: 'setEnvironment',
  ...(weather === undefined ? {} : { weather }),
  ...(hourValue === undefined ? {} : { hour: hourValue }),
  transitionSeconds,
});
const startTimer = (name: string, seconds: number): Action => ({
  do: 'startTimer',
  timer: name,
  seconds,
});
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const boat = (order: BoatOrder): Action => ({ do: 'boat', ...order });
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const switchRole = (segment: string, freeze?: boolean): Action => ({
  do: 'switchRole',
  segment,
  ...(freeze ? { freeze } : {}),
});
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };
const card = (dateStart: string, label: string, name: string, region: string): CardDef => ({
  date: { start: dateStart, label },
  place: { name, region },
});

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-09:
// the Journal of the American Revolution crossing and Monroe pages, its Rall article, the
// American Battlefield Trust Trenton and Ten Crucial Days pages and its 5 January 1777 letter
// page; Washington's 27 December letter was confirmed by search results only, the Founders
// Online page itself reading blank to the fetch tool)
// ---------------------------------------------------------------------------

const ABT_TRENTON: SourceRef = {
  title: 'American Battlefield Trust, Trenton Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/trenton',
};
const ABT_TEN: SourceRef = {
  title: 'American Battlefield Trust, The Ten Crucial Days: The Path to Trenton',
  url: 'https://www.battlefields.org/learn/articles/ten-crucial-days-path-trenton',
};
const ABT_JAN5: SourceRef = {
  title: 'American Battlefield Trust, Washington to Hancock, 5 January 1777',
  url: 'https://battlefields.org/learn/primary-sources/our-situation-was-most-critical',
};
const JAR_CROSS: SourceRef = {
  title: 'Journal of the American Revolution, Christmas Night, 1776: How Did They Cross?',
  url: 'https://allthingsliberty.com/2020/12/christmas-night-1776-how-did-they-cross/',
};
const JAR_RALL: SourceRef = {
  title:
    'Journal of the American Revolution, Johann Gottlieb Rall: Tactical Negligence or Personal Negligence at Trenton?',
  url: 'https://allthingsliberty.com/2023/02/johann-gottlieb-rall-tactical-negligence-or-personal-negligence-at-trenton/',
};
const JAR_MONROE: SourceRef = {
  title:
    'Journal of the American Revolution, James Monroe: Bona Fide Hero of the American Revolution',
  url: 'https://allthingsliberty.com/2013/01/james-monroe-bona-fide-hero-of-the-american-revolution/',
};
const THS: SourceRef = {
  title: 'Trenton Historical Society, First Battle of Trenton (walking-tour script)',
  url: 'https://trentonhistory.org/Tour/Battles_of_Trenton_Script.pdf',
};
const FOUNDERS_HANCOCK: SourceRef = {
  title: 'Founders Online, George Washington to John Hancock, 27 December 1776',
  url: 'https://founders.archives.gov/documents/Washington/03-07-02-0355',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted and whispered lines carry `delivery`; `to` names the
// listener (ADR 0023). Durations are the engine's own formula (captionDurationMs), so no line sets
// durationMs. Every line a composite speaks (the sergeants, the gun sergeant, the boat sergeant,
// the footsore man, the Hessian sergeant, officer, comrade, wounded man and prisoner) is invented,
// and the History Notes say so. Knox, Washington, Glover, Monroe, William Washington, Rall and
// Bauermeister speak no line of their own: the narrator carries their recorded words. No caption
// calls a Hessian drunk, and none shows an invented word in a real person's mouth.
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
      "Christmas night, 1776. Washington's army stands on the Pennsylvania bank of the Delaware. Between it and the Hessians at Trenton lies a river full of ice.",
      'neutral',
    ),
    l(
      'narrator',
      'The army has been driven out of New York and across New Jersey. Most enlistments end with the year.',
      'neutral',
    ),
    l(
      'narrator',
      'Washington means to strike before dawn. Three crossings are planned. Only his own, about 2,400 men and 18 guns, will get over.',
      'neutral',
    ),
    l(
      'narrator',
      "The men go over in long, flat-bottomed Durham boats. Guns and horses go in flat ferry boats. Colonel John Glover's Marblehead men, fishermen from Massachusetts, handle the oars.",
      'neutral',
    ),
    l('narrator', 'The watchword that night is said to have been "Victory or Death."', 'neutral'),
  ],
  'd-slope': [
    l(
      'sergeant-co',
      'Keep your cartridge box under your coat. Nothing on this bank is dry.',
      'neutral',
      { to: 'player' },
    ),
    l('player', 'How long until our boat?', 'neutral', { to: 'sergeant-co' }),
    l(
      'sergeant-co',
      'When the ice lets it come in. Look at the ramp. That gun is stuck.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'Guns and horses went over in the flat ferry boats and were the slowest part of the crossing.',
      'neutral',
    ),
    l(
      'narrator',
      'Colonel Henry Knox ran the crossing. He later wrote to his wife, "Floating ice in the river made the labor almost incredible."',
      'neutral',
      { attested: JAR_CROSS },
    ),
  ],
  'd-gun-help': [
    l('gun-sergeant', 'Put your shoulder to the wheel. Together now. Heave!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
    l('player', "It's moving!", 'surprised', { to: 'gun-sergeant' }),
    l('gun-sergeant', 'Good man. Now back to your company before they leave you.', 'warm', {
      to: 'player',
    }),
  ],
  'd-gun-stay': [
    l('sergeant-co', 'Stay with me. The gunners know their work.', 'neutral', { to: 'player' }),
  ],
  'd-gun-wait': [
    l('player', "I'll wait here until the ice clears.", 'neutral', { to: 'sergeant-co' }),
    l(
      'sergeant-co',
      'It will not clear. Get in the boat when it comes, or you are left on this bank.',
      'angry',
      { to: 'player' },
    ),
  ],
  'd-refuse': [
    l('player', "I won't cross in that.", 'afraid', { to: 'sergeant-co' }),
    l('sergeant-co', 'Then you will answer for it.', 'angry', { to: 'player' }),
    l(
      'narrator',
      'No account describes a soldier refusing to cross. The army went over.',
      'neutral',
    ),
  ],
  'd-gun-hesitate': [
    l('sergeant-co', 'Do not stand there gaping. Your boat is coming in.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-board': [
    l('boat-sergeant', 'In with you. Take that oar, and keep time with the man ahead.', 'neutral', {
      to: 'player',
    }),
    l('player', "I'm no boatman.", 'neutral', { to: 'boat-sergeant' }),
    l('boat-sergeant', 'You will be by the far shore. Give way together!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
    l(
      'narrator',
      "Glover's regiment was mixed, Black and white seamen from Marblehead. The records do not name the individual men at the oars.",
      'neutral',
    ),
  ],
  'd-cross': [
    l(
      'narrator',
      'The river is about 300 yards wide. The crews fought floating ice all night.',
      'neutral',
    ),
    l(
      'boat-sergeant',
      'Easy through the ice. Pole off that cake before it takes the bow.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-ice': [
    l('boat-sergeant', "Slow! Fend her off, don't ram it. Slow and steady.", 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-storm': [
    l(
      'narrator',
      "About eleven o'clock a northeast storm struck. Snow turned to sleet and hail, and the moon was hidden.",
      'neutral',
    ),
    l('narrator', 'John Greenwood wrote that the wind "blew a perfect hurricane."', 'neutral', {
      attested: JAR_CROSS,
    }),
    l('boat-sergeant', 'Keep her head up and pull. The far bank is close now.', 'determined', {
      to: 'player',
    }),
  ],
  'd-landing': [
    l('boat-sergeant', 'Ashore! Up the bank, and find your company.', 'neutral', {
      delivery: 'shout',
      to: 'player',
    }),
    l('sergeant-co', 'Over here. Stamp your feet and keep the lock under your coat.', 'neutral', {
      to: 'player',
    }),
    l(
      'narrator',
      'At two in the morning Knox reported the troops across. By three the artillery was over. The march began about four, three hours behind the plan.',
      'neutral',
    ),
  ],
  'd-march': [
    l(
      'narrator',
      'At four in the morning the army marched for Trenton, about ten miles away.',
      'neutral',
    ),
    l(
      'narrator',
      'Washington had to decide whether to go on. He wrote later that he "determined to push on at all Events."',
      'neutral',
      { attested: FOUNDERS_HANCOCK },
    ),
    l(
      'narrator',
      'About halfway the army split. General Sullivan took the river road. General Greene took the inland road to the north of the town.',
      'neutral',
    ),
    l(
      'narrator',
      'Sullivan sent word that the powder was wet. Washington is said to have answered, "Tell General Sullivan to use the bayonet. I am resolved to take Trenton."',
      'neutral',
      { attested: ABT_TEN },
    ),
    l(
      'narrator',
      'Accounts of the march describe blood on the road from the feet of men in broken shoes.',
      'neutral',
    ),
    l(
      'narrator',
      'Sergeant Thomas McCarty called it "the worst day of sleet rain that could be."',
      'neutral',
      { attested: JAR_CROSS },
    ),
  ],
  'd-road': [
    l(
      'sergeant-t',
      'Close up, and keep your place. We do not stop until the guns are in.',
      'determined',
      { to: 'player' },
    ),
    l('footsore', 'My shoes are gone, Sergeant.', 'exhausted', { to: 'sergeant-t' }),
    l(
      'sergeant-t',
      'Then somebody give him an arm. I want him at the front when we step off.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'Washington wrote in January that many of his men were "quite bear foot."',
      'neutral',
      { attested: ABT_JAN5 },
    ),
  ],
  'd-footsore': [
    l('player', 'Lean on me.', 'warm', { to: 'footsore' }),
    l('footsore', 'Thank you. I cannot feel my feet at all.', 'exhausted', { to: 'player' }),
  ],
  'd-stray': [
    l('sergeant-t', 'Back in the road! Do you want to be left behind?', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-picket': [
    l(
      'narrator',
      "Between eight and nine o'clock the Hessian pickets on the Pennington Road fired first.",
      'neutral',
    ),
    l(
      'sergeant-t',
      'Pickets! Forward at the trot. Keep your pieces under your coats!',
      'determined',
      {
        delivery: 'shout',
        to: 'player',
      },
    ),
    l(
      'narrator',
      'The Virginians went forward through the sleet at what one account calls a "long trot."',
      'neutral',
      { attested: JAR_MONROE },
    ),
    l('sergeant-t', 'The priming is wet. Fix bayonets and trust the steel.', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-guns': [
    l(
      'narrator',
      "Colonel Knox's guns took the high ground where King Street and Queen Street meet. Captain Hamilton's and Captain Forrest's guns stood on the Pennington Road.",
      'neutral',
    ),
    l(
      'narrator',
      "Hamilton's gunners fired round shot and canister down the packed streets.",
      'neutral',
    ),
    l(
      'sergeant-t',
      "The Hessian guns, in front of the colonel's quarters! Follow Captain Washington!",
      'determined',
      { delivery: 'shout', to: 'player' },
    ),
    l(
      'narrator',
      'Captain William Washington was hit in both hands. Lieutenant James Monroe, eighteen, took the company on.',
      'neutral',
      { attested: JAR_MONROE },
    ),
    l(
      'narrator',
      'Monroe wrote that they "rushed forward ... and put the troops around the cannon to flight, and took possession of them."',
      'neutral',
      { attested: JAR_MONROE },
    ),
  ],
  'd-st-prompt': [
    l(
      'sergeant-t',
      'King Street, straight ahead! The Hessians are forming in the road!',
      'determined',
      {
        delivery: 'shout',
        to: 'player',
      },
    ),
  ],
  'd-st-advance': [
    l('sergeant-t', 'Keep to the street with the guns behind us. Steady, steady.', 'determined', {
      to: 'player',
    }),
    l('player', 'Aye, Sergeant.', 'neutral', { to: 'sergeant-t' }),
  ],
  'd-st-fence': [
    l('player', 'The tanyard fence. We can fire from behind it.', 'neutral', { to: 'sergeant-t' }),
    l('sergeant-t', 'Take it, then. Fire low, and mind your priming.', 'neutral', {
      to: 'player',
    }),
    l(
      'narrator',
      'One account has Virginians firing from cover at a tanyard fence on King Street. Where the fence stood is not recorded.',
      'neutral',
      { attested: JAR_MONROE },
    ),
  ],
  'd-st-house': [
    l('player', "I'm getting out of this street. Into that house!", 'afraid', {
      to: 'sergeant-t',
    }),
    l(
      'sergeant-t',
      'Not that one! There are people in the cellar. Out of that doorway, and back in line.',
      'angry',
      { delivery: 'shout', to: 'player' },
    ),
    l('narrator', "Trenton's civilians sheltered in their cellars through the fight.", 'neutral'),
  ],
  'd-st-hesitate': [
    l('sergeant-t', 'Move, man! Down the street with the rest!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-street': [
    l(
      'narrator',
      'The Hessians formed in the streets and were swept by the guns at the head of King Street and Queen Street.',
      'neutral',
    ),
    l('sergeant-t', 'Close up! Fire by files, and low!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
    l(
      'narrator',
      'Knox wrote, "here succeeded a scene of war of which I had often conceived but never saw before."',
      'neutral',
      { attested: THS },
    ),
    l(
      'narrator',
      "Colonel Rall rallied his men behind St. Michael's Church and counterattacked. Forrest's guns and howitzers raked his regiment.",
      'neutral',
    ),
    l('narrator', 'The Hessians fell back toward an orchard east of the town.', 'neutral'),
  ],
  'd-hess-wounded': [
    l('hess-wounded', 'Water, please. Water.', 'pain', { to: 'player' }),
    l('player', "Easy. I have you. Let's get you out of the road.", 'warm', {
      to: 'hess-wounded',
    }),
    l(
      'narrator',
      'More than eighty Hessians were wounded that morning. Forty to fifty sick Hessians stayed in Trenton on parole.',
      'neutral',
    ),
  ],
  'd-hess-start': [
    l(
      'narrator',
      'These men have slept in their coats since 21 December. The alarm turned them out on the 22nd, the 23rd and the 25th.',
      'neutral',
    ),
    l(
      'narrator',
      'Rall had asked for help. General Grant, the British commander in New Jersey, thought him alarmist and refused.',
      'neutral',
    ),
    l(
      'narrator',
      'Major von Bauermeister wrote that Rall called the brigade "extremely fatigued" and "in no condition to defend the post without relief and reinforcements."',
      'neutral',
      { attested: JAR_RALL },
    ),
    l('hess-sergeant', 'Up, up! The pickets are firing on the Pennington Road!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
    l('player', 'Again? They told us last night it was nothing.', 'exhausted', {
      to: 'hess-sergeant',
    }),
    l(
      'hess-sergeant',
      'This time it is not nothing. Get your piece and fall in on the street.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-hess-form': [
    l('hess-officer', 'Form across the street. Dress your ranks!', 'determined', {
      delivery: 'shout',
      to: 'hess-sergeant',
    }),
    l(
      'narrator',
      'American guns stood at the head of both streets, and their canister swept the road.',
      'neutral',
    ),
    l('hess-comrade', 'In this sleet I cannot see where they are firing from.', 'afraid', {
      to: 'player',
    }),
    l(
      'narrator',
      'It is said that Rall told his officers, "Let them come. We will go at them with the bayonet." No original source for the words has been found.',
      'neutral',
      { attested: ABT_TRENTON },
    ),
  ],
  'd-hess-counter': [
    l(
      'hess-officer',
      'We go for the guns behind the church. The powder is wet, so bayonets!',
      'determined',
      { delivery: 'shout', to: 'hess-sergeant' },
    ),
    l(
      'narrator',
      "Rall's men moved to retake the guns. The American guns on the Pennington Road fired on them.",
      'neutral',
    ),
    l('hess-comrade', 'I am hit! My leg!', 'pain', { to: 'player' }),
    l(
      'hess-sergeant',
      'They say the colonel is hit. They are carrying him into the church.',
      'afraid',
      { to: 'player' },
    ),
  ],
  'd-hess-comrade': [
    l('player', 'Lean on my shoulder. We are going back to the orchard.', 'warm', {
      to: 'hess-comrade',
    }),
    l('hess-comrade', 'Thank you, friend. Leave me if they come close.', 'pain', {
      to: 'player',
    }),
  ],
  'd-hess-prompt': [
    l(
      'hess-officer',
      'We are cut off in Second Street! Hold the line, or follow the colors to the orchard!',
      'afraid',
      { delivery: 'shout', to: 'player' },
    ),
  ],
  'd-h-hold': [
    l('hess-officer', 'Hold the street! Reload and hold!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
    l(
      'narrator',
      'The line could not stand under the guns. It went back toward the orchard.',
      'neutral',
    ),
  ],
  'd-h-ground': [
    l('player', 'We cannot stand here, Herr Leutnant. We will go with the colors.', 'sad', {
      to: 'hess-officer',
    }),
    l('hess-officer', 'Then stay in the ranks. We go to the orchard together.', 'sad', {
      to: 'player',
    }),
  ],
  'd-h-run': [
    l('player', "I'm getting out of this.", 'afraid', { to: 'hess-sergeant' }),
    l(
      'hess-sergeant',
      'Not that way! They have the creek crossing. Back to the company!',
      'afraid',
      {
        delivery: 'shout',
        to: 'player',
      },
    ),
    l(
      'narrator',
      "Sullivan's column had been sent to cut off the way over the Assunpink Creek.",
      'neutral',
    ),
  ],
  'd-h-hesitate': [
    l('hess-officer', 'Do not stand there! Hold, or follow the colors!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-hess-orchard': [
    l(
      'narrator',
      'The Hessians fell back to an orchard east of the town. American columns had closed in from the north and the west.',
      'neutral',
    ),
    l('hess-officer', 'Ground arms.', 'sad', { to: 'player' }),
    l('narrator', 'They laid down their colors.', 'neutral'),
    l('player', 'We did what we could.', 'sad', { to: 'hess-comrade' }),
  ],
  'd-surrender': [
    l('narrator', 'About nine hundred Hessians surrendered, some with their families.', 'neutral'),
    l(
      'narrator',
      'Washington Crossing Historic Park says there is no evidence they were drunk. They were worn out.',
      'neutral',
    ),
    l('narrator', 'Rall is said to have asked Washington to treat his men humanely.', 'neutral'),
  ],
  'd-pr-prompt': [
    l(
      'sergeant-t',
      'The prisoners go back to the ferry. They need a guard on the road.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-pr-escort': [
    l('player', "I'll walk with them to the road.", 'neutral', { to: 'sergeant-t' }),
    l('sergeant-t', 'Keep them closed up, and give a hand to any who cannot walk.', 'neutral', {
      to: 'player',
    }),
    l(
      'narrator',
      "The prisoners were marched about ten miles to McConkey's Ferry that afternoon and night, with their guns and stores.",
      'neutral',
    ),
  ],
  'd-pr-leave': [
    l('sergeant-t', 'Then fall in with the company. The guard has them.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-pr-souvenir': [
    l('player', "I'll take this for a keepsake.", 'neutral', { to: 'hess-prisoner' }),
    l('hess-prisoner', "That was my father's.", 'sad', { to: 'player' }),
    l('sergeant-t', 'Give it back, now. They have surrendered.', 'angry', { to: 'player' }),
  ],
  'd-pr-hesitate': [
    l('sergeant-t', 'Do not stand there. Fall in with the company.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-end': [
    l(
      'narrator',
      'Washington reported his own loss as "very trifling indeed." About five Americans were wounded.',
      'neutral',
      { attested: FOUNDERS_HANCOCK },
    ),
    l(
      'narrator',
      'About 22 Hessians were killed and 83 to 86 wounded. About 900 were taken.',
      'neutral',
    ),
    l(
      'narrator',
      'The victory gave heart to an army whose enlistments were ending. On 2 January Washington held the Assunpink against Cornwallis, and on 3 January he fought at Princeton.',
      'neutral',
    ),
    l(
      'narrator',
      'The Marblehead regiment that rowed that night had Black and white men in its ranks. No account names the men who crossed.',
      'neutral',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles and cards
// ---------------------------------------------------------------------------

const REGION = 'Delaware River';
const FERRY_NAME = "McConkey's Ferry, Pennsylvania";
const TRENTON_NAME = 'Trenton, New Jersey';
const MORNING_LABEL = 'December 26, 1776, about eight in the morning';

/**
 * The player: a composite private of the 3rd Virginia in Capt. William Washington's company,
 * fixed male (Continental service in 1776). 20 rounds is the law's figure and a design number.
 */
const VIRGINIA_PRIVATE: RoleDef = {
  title: 'A private of the 3rd Virginia (composite)',
  sex: 'male',
  side: 'patriot',
  outfit: 'continental-worn',
  loadout: ['continental-musket', 'cartridge-box', 'bayonet'],
  rounds: 20,
};

/** The Hessian segment's player: a composite private. The regiment is a guess (script 1). */
const HESSIAN_PRIVATE: RoleDef = {
  title: 'A private of the Knyphausen Regiment (composite)',
  sex: 'male',
  side: 'hessian',
  outfit: 'hessian-musketeer',
  loadout: ['hessian-musket', 'cartridge-box', 'bayonet'],
  rounds: 30,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-hess',
    role: HESSIAN_PRIVATE,
    card: card('1776-12-26', MORNING_LABEL, TRENTON_NAME, REGION),
    spawn: at(-30, 10, 0),
  },
];

const RALL_CARD: Action = {
  do: 'showCard',
  card: card(
    '1776-12-26',
    'December 26, 1776, in the morning',
    "St. Michael's Church, Trenton",
    'New Jersey',
  ),
  text: 'Colonel Rall is hit twice and carried into the church. He dies of his wounds.',
  seconds: 4,
};
const ORCHARD_CARD: Action = {
  do: 'showCard',
  card: card(
    '1776-12-26',
    'December 26, 1776, about ten in the morning',
    'The orchard, Trenton',
    'New Jersey',
  ),
  text: 'The garrison lays down its arms.',
  seconds: 4,
};

// ---------------------------------------------------------------------------
// Stage 1 map: the ferry window, set #7 crop m2, 700 x 500 m (0.35 km2). The river runs north to
// south through the middle, 275 m wide (about 300 yards). Pennsylvania is the west bank.
// ---------------------------------------------------------------------------

const stage1Zones: ZoneDef[] = [
  box('z-pa-slope', -245, 0, 210, 400),
  circle('z-company', -250, 30, 12),
  circle('z-gun-ramp', -170, 90, 9),
  circle('z-boat-launch', -150, -20, 12),
  circle('z-ice-w', -105, -15, 25),
  box('z-ice-field', -30, 0, 50, 130),
  circle('z-midriver', 40, 12, 25),
  circle('z-ice-e', 105, 22, 25),
  circle('z-nj-landing', 150, 30, 12),
  box('z-nj-bank', 230, 30, 160, 300),
  circle('z-column-start', 260, 20, 20),
];

const stage1Markers: MarkerDef[] = [
  marker('m-company', 'Your company', v(-250, 30)),
  marker('m-gun', 'A gun stuck on the ramp', v(-170, 90)),
  marker('m-flat', 'The flat ferry boat', v(-150, 100), false),
  marker('m-boat', 'Your boat', v(-150, -20)),
  marker('m-knox', 'Colonel Knox at the ramp', v(-185, 70), false),
  marker('m-glover', "Colonel Glover's boats", v(-160, -45), false),
  marker('m-ice', 'Floating ice', v(-30, 0), false),
  marker('m-storm', 'The storm line', v(40, 12), false),
  marker('m-landing', 'The Jersey landing', v(150, 30)),
];

const stage1Paths: PathDef[] = [
  // About 285 m (the script says about 280); the boat is held by a 25 m corridor, not a wall.
  path('p-cross', [v(-140, -20), v(-70, -12), v(0, 2), v(70, 16), v(140, 30)], 25),
  // The flat ferry boat carrying the gun (a prop path).
  path('p-gun-flat', [v(-170, 90), v(-150, 100)]),
];

// ---------------------------------------------------------------------------
// Stage 2 map: Trenton, set #7 crop m1, 700 x 1000 m (0.70 km2). King Street and Queen Street run
// south from the high ground at the north end; the Assunpink is the south edge. Folded and
// reconstructed ground: the church, the tanyard fence and the orchard are placed where the level
// needs them (no source gives their positions).
// ---------------------------------------------------------------------------

const stage2Zones: ZoneDef[] = [
  // Wider than the script's 30 m so the spawn and the line to the picket stay inside it.
  box('z-road', -38, -365, 76, 150),
  circle('z-outpost', -20, -330, 25),
  box('z-head', 0, -285, 150, 50),
  box('z-king', -40, -60, 26, 440),
  box('z-queen', 40, -60, 26, 440),
  box('z-second', 0, -40, 360, 20),
  circle('z-hessian-guns', -42, -170, 12),
  circle('z-potts', -55, -155, 10),
  circle('z-church', 65, -95, 15),
  box('z-tanyard', -70, -205, 4, 40),
  circle('z-door', -62, -120, 4),
  circle('z-orchard', 130, -30, 40),
  box('z-assunpink', 0, 330, 600, 24),
  circle('z-col-form', 90, -110, 20),
  circle('z-hess-aid', -80, -100, 8),
  circle('z-hess-line', -30, -20, 14),
  circle('z-hess-second', 20, -35, 14),
];

const stage2Markers: MarkerDef[] = [
  marker('m-road', 'The Pennington Road', 'z-road'),
  marker('m-head', 'The high ground', 'z-head'),
  marker('m-pickets', 'The Hessian pickets', v(-20, -330), false),
  marker('m-knox-guns', "Knox's guns", v(-15, -290), false),
  marker('m-ham-guns', "Hamilton's guns", v(70, -300), false),
  marker('m-forrest', "Forrest's guns", v(-90, -300), false),
  marker('m-hess-guns', 'The Hessian guns', v(-42, -170)),
  marker('m-potts', "The colonel's quarters", v(-52, -155), false),
  marker('m-church', "St. Michael's Church", v(62, -95), false),
  marker('m-orchard', 'The orchard', v(130, -30)),
  marker('m-footsore', 'A footsore man', v(-50, -385)),
  marker('m-hess-wounded', 'A wounded Hessian', v(-35, -110)),
  marker('m-hess-comrade', 'Your wounded comrade', v(10, -60)),
  marker('m-door', 'A shut door', v(-62, -120), false),
  marker('m-assunpink', 'The Assunpink Creek', v(0, 330), false),
  marker('m-king', 'King Street', v(-40, -60), false),
  marker('m-hess-line', 'The Hessian line', v(-30, -20)),
  marker('m-col-form', 'The column for the road back', 'z-col-form'),
];

const stage2Paths: PathDef[] = [
  // The Virginians' charge, about 190 m.
  path('p-trot', [v(-45, -380), v(-20, -330), v(-30, -280), v(-40, -200)]),
  path('p-picket-back', [v(-20, -330), v(-30, -285), v(-45, -200)]),
  // The Hessians fall back to the orchard, about 100 m.
  path('p-hess-fall', [v(30, -60), v(80, -45), v(130, -30)]),
  path('p-prisoners', [v(130, -30), v(110, -70), v(90, -110)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). No Native person is in this mission, so no `camp` is set. Outfits follow the
// archetype (the schema gives an actor one character id). The gun sergeant and gunners reuse the
// Act VI `continental-artillery` look (the script's `continental-gunner` was a proposal for it).
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  // Stage 1
  {
    id: 'sergeant-co',
    name: 'A sergeant of your company',
    character: 'continental-private', // stand-in pool: continental-sergeant has none yet
    side: 'patriot',
    spawn: at(-245, 25, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'gun-sergeant',
    name: 'A gun sergeant',
    character: 'continental-private', // stand-in pool: continental-artillery has none yet
    side: 'patriot',
    spawn: at(-172, 85, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'boat-sergeant',
    name: 'The sergeant of the boat',
    character: 'militia-man', // stand-in pool: sailor has none yet
    side: 'patriot',
    spawn: at(-150, -22, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'glover',
    name: 'Col. John Glover',
    character: 'militia-man', // stand-in pool: sailor has none yet
    side: 'patriot',
    spawn: at(-160, -45, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'glover-john',
  },
  {
    id: 'knox',
    name: 'Col. Henry Knox',
    character: 'continental-private', // stand-in pool: continental-officer has none yet
    side: 'patriot',
    spawn: at(-185, 70, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'knox-henry',
  },
  // Stage 2
  {
    id: 'sergeant-t',
    name: 'A sergeant of your company',
    character: 'continental-private', // stand-in pool: continental-sergeant has none yet
    side: 'patriot',
    spawn: at(-55, -395, 160),
    behavior: 'scripted',
    essential: true,
    stage: 'trenton',
  },
  {
    id: 'footsore',
    name: 'A footsore man',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-50, -385, 160),
    behavior: 'follow:sergeant-t',
    essential: true,
    stage: 'trenton',
  },
  {
    id: 'william-washington',
    name: 'Capt. William Washington',
    character: 'continental-private', // stand-in pool: continental-officer has none yet
    side: 'patriot',
    spawn: at(-45, -300, 160),
    behavior: 'scripted',
    essential: true,
    historicalFigure: 'washington-william',
    stage: 'trenton',
  },
  {
    id: 'monroe',
    name: 'Lt. James Monroe',
    character: 'continental-private', // stand-in pool: continental-officer has none yet
    side: 'patriot',
    spawn: at(-50, -310, 160),
    behavior: 'scripted',
    essential: true,
    historicalFigure: 'monroe-james',
    stage: 'trenton',
  },
  {
    id: 'hess-wounded',
    name: 'A wounded Hessian',
    character: 'hessian-musketeer',
    side: 'hessian',
    spawn: at(-35, -110, 90),
    behavior: 'idle',
    essential: true,
    stage: 'trenton',
  },
  {
    id: 'hess-prisoner',
    name: 'A Hessian prisoner',
    character: 'hessian-musketeer',
    side: 'hessian',
    spawn: at(130, -30, 270),
    behavior: 'idle',
    essential: true,
    stage: 'trenton',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'hess-sergeant',
    name: 'A sergeant of the Knyphausen Regiment',
    character: 'hessian-musketeer',
    side: 'hessian',
    spawn: at(-34, -22, 0),
    behavior: 'line-hold',
    essential: true,
    stage: 'trenton',
  },
  {
    id: 'hess-officer',
    name: 'A lieutenant of the Knyphausen Regiment',
    character: 'hessian-musketeer', // stand-in pool: hessian-officer has none yet
    side: 'hessian',
    spawn: at(-30, -28, 0),
    behavior: 'line-hold',
    essential: true,
    stage: 'trenton',
  },
  {
    id: 'hess-comrade',
    name: 'A comrade of your company',
    character: 'hessian-musketeer',
    side: 'hessian',
    spawn: at(10, -60, 0),
    behavior: 'line-hold',
    essential: true,
    stage: 'trenton',
  },
];

const groups: GroupDef[] = [
  // Stage 1
  {
    id: 'g-company-1',
    side: 'patriot',
    unit: "Your company on the slope (10 shown, of Capt. William Washington's)",
    character: 'continental-private',
    loadout: ['continental-musket', 'cartridge-box'],
    count: 10,
    formation: 'crowd',
    spawn: at(-250, 30, 90),
    behavior: 'crowd:z-company',
  },
  {
    id: 'g-queue',
    side: 'patriot',
    unit: 'The army waiting on the slope (20 shown of about 2,400)',
    character: 'continental-private',
    count: 20,
    formation: 'crowd',
    spawn: at(-290, -60, 90),
    behavior: 'crowd:z-pa-slope',
  },
  {
    id: 'g-gunners',
    side: 'patriot',
    unit: "A gun crew and the flat's men at the ramp (6 shown)",
    character: 'continental-private', // stand-in pool: continental-artillery has none yet
    loadout: ['six-pounder'],
    count: 6,
    formation: 'crowd',
    spawn: at(-172, 88, 90),
    behavior: 'crowd:z-gun-ramp',
  },
  {
    id: 'g-company-2',
    side: 'patriot',
    unit: 'Your company on the Jersey bank (10 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'cartridge-box'],
    count: 10,
    formation: 'crowd',
    spawn: at(260, 20, 270),
    behavior: 'crowd:z-column-start',
    initial: false,
  },
  {
    id: 'g-nj-column',
    side: 'patriot',
    unit: 'The army forming on the Jersey bank (24 shown)',
    character: 'continental-private',
    loadout: ['continental-musket'],
    count: 24,
    formation: 'column',
    spawn: at(250, 60, 270),
    behavior: 'idle',
    initial: false,
  },
  // Stage 2
  {
    id: 'g-column',
    side: 'patriot',
    unit: 'The column ahead on the Pennington Road (16 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'cartridge-box', 'bayonet'],
    count: 16,
    formation: 'column',
    spawn: at(-50, -410, 160),
    behavior: 'column-march:p-trot',
    stage: 'trenton',
    npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 },
  },
  {
    id: 'g-company',
    side: 'patriot',
    unit: "Your company (10 shown, of Capt. William Washington's)",
    character: 'continental-private',
    loadout: ['continental-musket', 'cartridge-box', 'bayonet'],
    count: 10,
    formation: 'line',
    countsAsLoss: true,
    spawn: at(-55, -405, 160),
    behavior: 'column-march:p-trot',
    stage: 'trenton',
    npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 },
  },
  {
    id: 'g-pickets',
    side: 'hessian',
    unit: 'The Hessian picket (6 shown)',
    character: 'hessian-musketeer',
    loadout: ['hessian-musket', 'bayonet'],
    count: 6,
    formation: 'patrol',
    spawn: at(-20, -330, 180),
    behavior: 'guard:z-outpost',
    stage: 'trenton',
    npc: { troop: 'regular', fireAt: 40 },
  },
  {
    id: 'g-us-guns',
    side: 'patriot',
    unit: 'The American battery at the head of King and Queen Streets (4 shown, one gun)',
    character: 'continental-private', // stand-in pool: continental-artillery has none yet
    loadout: ['six-pounder'],
    count: 4,
    formation: 'crowd',
    spawn: at(-15, -290, 180),
    behavior: 'idle',
    stage: 'trenton',
    // A few gunners stand to their piece: one man hit does not send the rest running.
    npc: { breakAt: 0.6 },
  },
  {
    id: 'g-us-guns-west',
    side: 'patriot',
    unit: 'The west battery (4 shown, one gun)',
    character: 'continental-private',
    loadout: ['six-pounder'],
    count: 4,
    formation: 'crowd',
    spawn: at(-86, -298, 180),
    behavior: 'idle',
    stage: 'trenton',
    npc: { breakAt: 0.6 },
  },
  {
    id: 'g-us-guns-east',
    side: 'patriot',
    unit: 'The east battery (4 shown, one gun)',
    character: 'continental-private',
    loadout: ['six-pounder'],
    count: 4,
    formation: 'crowd',
    spawn: at(66, -298, 180),
    behavior: 'idle',
    stage: 'trenton',
    npc: { breakAt: 0.6 },
  },
  {
    id: 'g-hess-gun-crew',
    side: 'hessian',
    unit: 'The two Hessian guns (6 shown)',
    character: 'hessian-musketeer', // stand-in pool: hessian-gunner has none yet
    loadout: ['six-pounder'],
    count: 6,
    formation: 'crowd',
    spawn: at(-42, -170, 0),
    behavior: 'idle',
    stage: 'trenton',
  },
  {
    id: 'g-hess-main',
    side: 'hessian',
    unit: 'The Hessian garrison in the streets (24 shown of about 1,400)',
    character: 'hessian-musketeer',
    loadout: ['hessian-musket', 'bayonet', 'cartridge-box-36'],
    count: 24,
    formation: 'line',
    spawn: at(-40, -80, 0),
    behavior: 'line-hold',
    stage: 'trenton',
    npc: { troop: 'regular', fireAt: 50, breakAt: 0.35 },
  },
  {
    id: 'g-seg-hess',
    side: 'hessian',
    unit: 'Your company in the Hessian segment (16 shown)',
    character: 'hessian-musketeer',
    loadout: ['hessian-musket', 'bayonet', 'cartridge-box-36'],
    count: 16,
    formation: 'line',
    spawn: at(-30, 5, 0),
    behavior: 'line-hold',
    stage: 'trenton',
    initial: false,
    npc: { troop: 'regular', fireAt: 50 },
  },
  {
    id: 'g-seg-us',
    side: 'patriot',
    unit: 'The American column in the segment (20 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 20,
    formation: 'column',
    spawn: at(-50, -280, 180),
    behavior: 'idle',
    stage: 'trenton',
    initial: false,
  },
  {
    // Not in script 8.2: the script's `tr-h-run` spawns it with no definition (deviation 7).
    id: 'g-sullivan',
    side: 'patriot',
    unit: "Sullivan's skirmishers at the creek road (6 shown)",
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 6,
    formation: 'skirmish',
    spawn: at(10, 80, 0),
    behavior: 'line-hold',
    stage: 'trenton',
    initial: false,
    npc: { troop: 'continental' },
  },
  {
    id: 'g-prisoners',
    side: 'hessian',
    unit: 'The surrendered garrison (24 shown of about 900)',
    character: 'hessian-musketeer',
    count: 24,
    formation: 'column',
    spawn: at(130, -30, 270),
    behavior: 'idle',
    stage: 'trenton',
    initial: false,
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-guard',
    side: 'patriot',
    unit: 'The American guard at the orchard (8 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 8,
    formation: 'line',
    spawn: at(150, -10, 270),
    behavior: 'line-hold',
    stage: 'trenton',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Sounds are `cues` (S-52), timed from the
// cutscene's start. Dialogue for each cutscene runs inside its shots (tested).
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -300, y: 3, z: 60 }, lookAt: { x: -250, y: 2, z: 30 }, seconds: 4 },
  {
    from: { x: -330, y: 15, z: 100 },
    lookAt: { x: -200, y: 0, z: 0 },
    to: { x: -300, y: 10, z: 60 },
    seconds: 14,
  },
  { from: { x: -170, y: 3, z: -10 }, lookAt: { x: -150, y: 1, z: -20 }, seconds: 14 },
  {
    from: { x: -140, y: 3, z: -14 },
    lookAt: { x: -60, y: 0, z: -10 },
    to: { x: -120, y: 3, z: -12 },
    seconds: 14,
  },
  { from: { x: -258, y: 1.8, z: 36 }, lookAt: { x: -250, y: 1.6, z: 28 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 14, sound: 'snd-ice-scrape' }],
  },
  {
    // The script gave 8 s; its three lines run 8.9 s, so the cutscene is 10 s (deviation 8).
    id: 'c-refuse',
    dialogue: 'd-refuse',
    cues: [{ at: 0, sound: 'snd-sleet-wind' }],
    shots: [
      { from: { x: -255, y: 1.8, z: 36 }, lookAt: { x: -150, y: 1, z: -20 }, seconds: 5 },
      {
        from: { x: -200, y: 3, z: 40 },
        lookAt: { x: -120, y: 0, z: -20 },
        to: { x: -190, y: 3, z: 30 },
        seconds: 5,
      },
    ],
  },
  {
    id: 'c-march',
    dialogue: 'd-march',
    cues: [{ at: 0, sound: 'snd-sleet-wind' }],
    shots: [
      { from: { x: 240, y: 6, z: 20 }, lookAt: { x: 270, y: 2, z: 30 }, seconds: 11 },
      {
        from: { x: 250, y: 4, z: 80 },
        lookAt: { x: 300, y: 1, z: 20 },
        to: { x: 260, y: 4, z: 40 },
        seconds: 11,
      },
      { from: { x: 300, y: 3, z: 10 }, lookAt: { x: 330, y: 1, z: -60 }, seconds: 11 },
      {
        from: { x: 320, y: 8, z: -100 },
        lookAt: { x: 340, y: 1, z: -200 },
        to: { x: 330, y: 10, z: -160 },
        seconds: 11,
      },
    ],
  },
  {
    id: 'c-surrender',
    dialogue: 'd-surrender',
    cues: [{ at: 0, sound: 'snd-drum-ground' }],
    shots: [
      { from: { x: 95, y: 3, z: -45 }, lookAt: { x: 130, y: 1.5, z: -30 }, seconds: 8 },
      {
        from: { x: 170, y: 4, z: -10 },
        lookAt: { x: 130, y: 1, z: -30 },
        to: { x: 160, y: 4, z: -20 },
        seconds: 8,
      },
      { from: { x: 120, y: 2, z: -20 }, lookAt: { x: 140, y: 0.5, z: -32 }, seconds: 8 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: 90, y: 4, z: -90 }, lookAt: { x: 110, y: 1.5, z: -70 }, seconds: 11 },
      {
        from: { x: -20, y: 8, z: -300 },
        lookAt: { x: -40, y: 1, z: -200 },
        to: { x: -30, y: 8, z: -260 },
        seconds: 11,
      },
      { from: { x: 0, y: 10, z: 300 }, lookAt: { x: 0, y: 0, z: 330 }, seconds: 10 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): six primary, six optional. Objectives are read only while active, and
// an objective is completed before the triggers run in the same pass.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-cross',
    text: 'Cross the Delaware with your company.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-landing',
    completeWhen: flag('landed'),
  },
  {
    id: 'o-column',
    text: 'Keep your place in the column.',
    kind: 'primary',
    marker: 'm-road',
    completeWhen: flag('reached-outpost'),
    failWhen: atLeast('stray-count', 3),
  },
  {
    id: 'o-attack',
    text: 'Take your place in the attack.',
    kind: 'primary',
    marker: 'm-head',
    completeWhen: inZone('z-head'),
  },
  {
    id: 'o-guns',
    text: 'Help take the Hessian guns.',
    kind: 'primary',
    marker: 'm-hess-guns',
    completeWhen: flag('guns-taken'),
  },
  {
    id: 'o-surrender',
    text: 'See the garrison surrender.',
    kind: 'primary',
    marker: 'm-orchard',
    completeWhen: flag('surrendered'),
  },
  {
    id: 'o-orchard',
    text: 'Get to the orchard with your company.',
    kind: 'primary',
    marker: 'm-orchard',
    completeWhen: all(flag('seg-hess'), flag('n4-done'), inZone('z-orchard')),
  },
  {
    id: 'o-gun',
    text: 'Help ferry a gun.',
    kind: 'optional',
    marker: 'm-gun',
    completeWhen: flag('gun-across'),
  },
  {
    id: 'o-place',
    text: 'Do not fall out of the column.',
    kind: 'optional',
    marker: 'm-road',
    completeWhen: all(flag('reached-outpost'), not(atLeast('stray-count', 1))),
  },
  {
    id: 'o-footsore',
    text: 'Help the footsore man to the front.',
    kind: 'optional',
    marker: 'm-footsore',
    completeWhen: all(flag('footsore-helped'), inZone('z-outpost', 'footsore')),
  },
  {
    id: 'o-hess-help',
    text: 'Help a wounded Hessian out of the street.',
    kind: 'optional',
    marker: 'm-hess-wounded',
    completeWhen: all(flag('hess-helped'), inZone('z-hess-aid', 'hess-wounded')),
  },
  {
    id: 'o-prisoners',
    text: 'See the prisoners to the column.',
    kind: 'optional',
    marker: 'm-col-form',
    completeWhen: all(flag('escorting'), inZone('z-col-form')),
  },
  {
    id: 'o-comrade',
    text: 'Help your wounded comrade to the orchard.',
    kind: 'optional',
    marker: 'm-hess-comrade',
    completeWhen: all(flag('comrade-helped'), inZone('z-orchard', 'hess-comrade')),
    // He stays at the orchard: a wounded man still told to follow caps the player's pace.
    onComplete: [behave('hess-comrade', 'idle')],
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. N1 has no historical option: no source records soldiers lending a hand at the ramp, so
// the validator warns once and that warning is accepted. No branch hurts a wounded or captive man.
// Nothing here changes M16.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-gun',
    prompt:
      "A gun is stuck on the ramp of the ferry flat, and your boat has not come in yet. The gun sergeant looks at you and your company's sergeant looks at the river.",
    speaker: 'gun-sergeant',
    options: [
      {
        id: 'help',
        label: 'Put your shoulder to the wheel',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You helped push a stuck gun up the ramp.',
        do: [say('d-gun-help'), setFlag('gun-help'), setFlag('n1-done'), startTimer('t-gun', 14)],
      },
      {
        id: 'stay',
        label: 'Stay with your company',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stayed with your company while the gunners worked.',
        do: [say('d-gun-stay'), setFlag('n1-done'), startTimer('t-boat', 4)],
      },
      {
        id: 'wait',
        label: 'Wait on the bank until the ice clears',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You waited for the ice to clear and held up your boat.',
        do: [say('d-gun-wait'), setFlag('waited'), setFlag('n1-done'), startTimer('t-boat', 25)],
      },
      {
        id: 'refuse',
        label: 'Say you will not cross in this ice',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You refused to cross.',
        do: [setFlag('n1-done'), cutscene('c-refuse'), end('o-wi-refuse')],
      },
    ],
    hesitate: {
      summary: 'You stood on the bank until your boat came in.',
      gradeWeight: -0.25,
      do: [say('d-gun-hesitate'), setFlag('n1-done'), startTimer('t-boat', 5)],
    },
  },
  {
    id: 'n-streets',
    prompt:
      'King Street lies ahead, and the Hessians are forming in the road. The sleet is in your face.',
    speaker: 'sergeant-t',
    options: [
      {
        id: 'advance',
        label: 'Go down King Street with the guns behind you',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You went down King Street with the guns behind you.',
        do: [
          say('d-st-advance'),
          setFlag('street-live'),
          setFlag('n2-done'),
          startTimer('t-street', 8),
        ],
      },
      {
        id: 'fence',
        label: 'Take the tanyard fence and fire from cover',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You fired from behind the tanyard fence.',
        do: [
          say('d-st-fence'),
          setFlag('street-live'),
          setFlag('n2-done'),
          startTimer('t-street', 15),
        ],
      },
      {
        id: 'house',
        label: 'Run into a house to get out of the street',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You ran for a house and were turned out of the doorway.',
        do: [
          say('d-st-house'),
          setFlag('left-line'),
          setFlag('street-live'),
          setFlag('n2-done'),
          startTimer('t-street', 14),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the company carried you on.',
      gradeWeight: -0.25,
      do: [
        say('d-st-hesitate'),
        setFlag('street-live'),
        setFlag('n2-done'),
        startTimer('t-street', 8),
      ],
    },
  },
  {
    id: 'n-prisoners',
    prompt:
      'The garrison has laid down its arms. The prisoners go back to the ferry, and they need a guard on the road.',
    speaker: 'sergeant-t',
    options: [
      {
        id: 'escort',
        label: 'Walk with the prisoners to the column',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You walked with the prisoners to the column.',
        do: [
          say('d-pr-escort'),
          setFlag('escorting'),
          setFlag('n3-done'),
          objectiveOn('o-prisoners'),
          behave('g-prisoners', 'follow:player'),
          startTimer('t-end', 40),
        ],
      },
      {
        id: 'leave',
        label: 'Leave them to the guard and rejoin your company',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You left the prisoners to the guard.',
        do: [
          say('d-pr-leave'),
          setFlag('n3-done'),
          behave('g-prisoners', 'column-march:p-prisoners'),
          startTimer('t-end', 25),
        ],
      },
      {
        id: 'keepsake',
        label: 'Take a keepsake from a prisoner',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You took a keepsake from a prisoner and were made to give it back.',
        do: [
          say('d-pr-souvenir'),
          setFlag('keepsake'),
          setFlag('n3-done'),
          behave('g-prisoners', 'column-march:p-prisoners'),
          startTimer('t-end', 30),
        ],
      },
    ],
    hesitate: {
      summary: 'You stood still, and the guard took the prisoners.',
      gradeWeight: -0.25,
      do: [
        say('d-pr-hesitate'),
        setFlag('n3-done'),
        behave('g-prisoners', 'column-march:p-prisoners'),
        startTimer('t-end', 25),
      ],
    },
  },
  {
    id: 'n-hessian',
    prompt:
      'Your company is cut off in Second Street, and the American guns are firing down it. The line is breaking.',
    speaker: 'hess-officer',
    options: [
      {
        id: 'hold',
        label: 'Hold the street as ordered',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You held the street until the line gave way.',
        do: [say('d-h-hold'), setFlag('n4-done'), startTimer('t-h-break', 6)],
      },
      {
        id: 'ground',
        label: 'Follow the colors and ground arms with your company',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You followed the colors and grounded arms with your company.',
        do: [
          say('d-h-ground'),
          setFlag('n4-done'),
          behave('g-seg-hess', 'retreat:p-hess-fall'),
          startTimer('t-h-orchard', 8),
        ],
      },
      {
        id: 'run',
        label: 'Run for the creek',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You ran for the creek and were turned back.',
        do: [
          say('d-h-run'),
          setFlag('ran'),
          setFlag('n4-done'),
          behave('g-seg-hess', 'retreat:p-hess-fall'),
          startTimer('t-h-orchard', 14),
        ],
      },
    ],
    hesitate: {
      summary: 'You stood in the street until the line went back.',
      gradeWeight: -0.25,
      do: [say('d-h-hesitate'), setFlag('n4-done'), startTimer('t-h-break', 6)],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card, stage load or role switch is a hold, so
// the actions after it wait for it to end. Alertness (ADR 0020 decision 7): 0 on the river, 1 on
// the road, 2 at the pickets, 3 from the trot through the street fight, 2 for the Hessian
// segment (volleys are salutes fired high) and 1 again after the return.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- Stage 1: the slope, the gun and the crossing ---
  {
    id: 'tr-start',
    when: objective('o-cross', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(0),
      env(1, 22.5, 'overcast'),
      objectiveOn('o-gun'),
      show('m-gun'),
      sound('snd-ice-scrape', 'm-ice'),
      say('d-slope'),
    ],
  },
  { id: 'tr-n1', when: done('d-slope'), do: [startChoice('n-gun')] },
  {
    id: 'tr-gun-across',
    when: all(flag('gun-help'), timer('t-gun')),
    do: [setFlag('gun-across'), hide('m-gun'), startTimer('t-boat', 4)],
  },
  {
    id: 'tr-board',
    when: timer('t-boat'),
    do: [
      checkpoint('cp-board'),
      hide('m-gun'),
      show('m-boat'),
      say('d-board'),
      startTimer('t-cast', 18),
    ],
  },
  {
    id: 'tr-cast',
    when: timer('t-cast'),
    do: [
      despawn('g-company-1'),
      env(20, 23, 'snow'),
      boat({
        route: 'p-cross',
        profile: 'durham-m15',
        crew: ['boat-sergeant', 'sergeant-co'],
        load: 24,
      }),
      sound('snd-oars-water'),
      say('d-cross'),
    ],
  },
  {
    id: 'tr-ice-w',
    when: inZone('z-ice-w'),
    do: [boat({ gear: 'slow' }), sound('snd-ice-scrape', 'm-ice')],
  },
  {
    id: 'tr-ice-field',
    when: inZone('z-ice-field'),
    do: [boat({ gear: 'slow' }), say('d-ice'), sound('snd-ice-scrape', 'm-ice')],
  },
  {
    id: 'tr-storm',
    when: inZone('z-midriver'),
    do: [setFlag('storm'), sound('snd-sleet-wind'), say('d-storm')],
  },
  { id: 'tr-ice-e', when: inZone('z-ice-e'), do: [boat({ gear: 'slow' })] },
  {
    id: 'tr-landed',
    when: inZone('z-nj-landing'),
    do: [
      boat({ leave: true }),
      setFlag('landed'),
      spawn('g-company-2'),
      spawn('g-nj-column'),
      checkpoint('cp-landed'),
      say('d-landing'),
      startTimer('t-march', 30),
    ],
  },
  // --- The march (a cutscene), then Stage 2: the Pennington Road ---
  {
    id: 'tr-march',
    when: timer('t-march'),
    do: [
      env(2, 4),
      cutscene('c-march'),
      setFlag('march-done'),
      { do: 'enterStage', stage: 'trenton' },
      checkpoint('cp-trenton'),
      alertness(1),
      env(1, 8, 'snow'),
      objectiveOn('o-column'),
      objectiveOn('o-place'),
      objectiveOn('o-footsore'),
      show('m-footsore'),
      say('d-road'),
    ],
  },
  {
    id: 'tr-stray',
    repeat: true,
    when: all(objective('o-column', 'active'), not(inZone('z-road'))),
    do: [addFlag('stray-count', 1), say('d-stray')],
  },
  {
    id: 'tr-footsore',
    when: interact('footsore'),
    do: [
      setFlag('footsore-helped'),
      behave('footsore', 'follow:player'),
      hide('m-footsore'),
      say('d-footsore'),
    ],
  },
  {
    id: 'tr-picket',
    when: inZone('z-outpost'),
    do: [
      checkpoint('cp-guns'),
      setFlag('reached-outpost'),
      alertness(2),
      behave('g-pickets', 'retreat:p-picket-back'),
      behave('g-column', 'line-advance:m-knox-guns'),
      sound('snd-shot-distant', 'm-pickets'),
      say('d-picket'),
      startTimer('t-trot', 21),
    ],
  },
  {
    id: 'tr-trot',
    when: timer('t-trot'),
    do: [
      alertness(3),
      objectiveOn('o-attack'),
      objectiveOn('o-guns'),
      show('m-hess-guns'),
      behave('g-company', 'line-advance:m-hess-guns'),
      // E-19: the batteries at the head of the streets and the two Hessian guns go into action.
      behave('g-us-guns', 'gun-drill'),
      behave('g-us-guns-west', 'gun-drill'),
      behave('g-us-guns-east', 'gun-drill'),
      behave('g-hess-gun-crew', 'gun-drill'),
      sound('snd-guns-percy', 'm-knox-guns'),
      sound('snd-guns-percy', 'm-ham-guns'),
      sound('snd-canister', 'm-forrest'),
      say('d-guns'),
    ],
  },
  {
    id: 'tr-guns-taken',
    when: inZone('z-hessian-guns'),
    do: [
      setFlag('guns-taken'),
      hide('m-hess-guns'),
      checkpoint('cp-street'),
      behave('g-hess-gun-crew', 'flee:m-church'),
      casualty('g-hess-gun-crew', 'wounded', 2),
      casualty('william-washington', 'wounded'),
      casualty('monroe', 'wounded'),
      sound('snd-volley-bridge-militia', 'm-hess-guns'),
      startTimer('t-n2', 5),
    ],
  },
  { id: 'tr-n2', when: timer('t-n2'), do: [say('d-st-prompt')] },
  { id: 'tr-n2b', when: done('d-st-prompt'), do: [startChoice('n-streets')] },
  {
    id: 'tr-street',
    when: timer('t-street'),
    do: [
      alertness(3),
      sound('snd-guns-percy', 'm-ham-guns'),
      sound('snd-canister', 'm-knox-guns'),
      sound('snd-window-break'),
      sound('snd-volley-regulars', 'm-king'),
      casualty('g-hess-main', 'dead', 4),
      casualty('g-hess-main', 'wounded', 5),
      say('d-street'),
      startTimer('t-fall', 38),
    ],
  },
  {
    id: 'tr-fall',
    when: timer('t-fall'),
    do: [
      setFlag('fall-done'),
      behave('g-hess-main', 'retreat:p-hess-fall'),
      alertness(2),
      RALL_CARD,
      objectiveOn('o-hess-help'),
      show('m-hess-wounded'),
      startTimer('t-hess-seg', 16),
    ],
  },
  {
    id: 'tr-hess-help',
    when: interact('hess-wounded'),
    do: [
      setFlag('hess-helped'),
      behave('hess-wounded', 'follow:player'),
      hide('m-hess-wounded'),
      say('d-hess-wounded'),
    ],
  },
  // --- The Hessian segment: a rewind inside Stage 2, entered by switchRole ---
  {
    id: 'tr-hess-seg',
    when: timer('t-hess-seg'),
    do: [
      checkpoint('cp-hess'),
      behave('g-company', 'idle'),
      behave('g-column', 'idle'),
      despawn('g-hess-main'),
      spawn('g-seg-hess'),
      spawn('g-seg-us'),
      switchRole('seg-hess', true),
      setFlag('seg-hess'),
      alertness(2),
      env(2, 7.9),
      objectiveOn('o-orchard'),
      show('m-hess-line'),
      sound('snd-drum-alarm', 'm-hess-line'),
      say('d-hess-start'),
    ],
  },
  {
    // The script read `inZone z-hess-line` alone; the American walks through that zone in King
    // Street, so the segment flag is added (deviation 5).
    id: 'tr-hess-form',
    when: all(flag('seg-hess'), inZone('z-hess-line')),
    do: [
      hide('m-hess-line'),
      behave('g-seg-us', 'line-advance:m-king'),
      sound('snd-guns-percy', 'm-knox-guns'),
      sound('snd-canister', 'm-knox-guns'),
      say('d-hess-form'),
      startTimer('t-hess-counter', 22),
    ],
  },
  {
    id: 'tr-hess-counter',
    when: timer('t-hess-counter'),
    do: [
      objectiveOn('o-comrade'),
      show('m-hess-comrade'),
      behave('g-seg-hess', 'charge-bayonet:m-hess-guns'),
      casualty('hess-comrade', 'wounded'),
      say('d-hess-counter'),
      startTimer('t-n4', 18),
    ],
  },
  {
    id: 'tr-comrade',
    when: interact('hess-comrade'),
    do: [
      setFlag('comrade-helped'),
      behave('hess-comrade', 'follow:player'),
      hide('m-hess-comrade'),
      say('d-hess-comrade'),
    ],
  },
  { id: 'tr-n4', when: timer('t-n4'), do: [say('d-hess-prompt')] },
  { id: 'tr-n4b', when: done('d-hess-prompt'), do: [startChoice('n-hessian')] },
  {
    id: 'tr-h-break',
    when: timer('t-h-break'),
    do: [behave('g-seg-hess', 'retreat:p-hess-fall'), startTimer('t-h-orchard', 10)],
  },
  {
    // The line of American skirmishers that turns back a runner. They close the way, they do not
    // shoot: blank fire at alertness 2.
    id: 'tr-h-run',
    when: chose('n-hessian', 'run'),
    do: [spawn('g-sullivan')],
  },
  {
    id: 'tr-h-call',
    when: timer('t-h-orchard'),
    do: [show('m-orchard'), behave('hess-officer', 'goto:m-orchard')],
  },
  {
    id: 'tr-hess-orchard',
    when: all(flag('seg-hess'), flag('n4-done'), inZone('z-orchard')),
    do: [
      setFlag('h-orchard'),
      hide('m-orchard'),
      sound('snd-drum-ground', 'm-orchard'),
      say('d-hess-orchard'),
    ],
  },
  // --- The return to the American role: the surrender, the prisoners, the end ---
  {
    // The garrison is a spawn swap (ADR 0019): the segment's men and the skirmishers leave, an
    // unarmed prisoner group and the guard come in. `switchRole main` puts the American where he
    // was left.
    id: 'tr-hess-return',
    when: done('d-hess-orchard'),
    do: [
      despawn('g-seg-hess'),
      despawn('g-seg-us'),
      despawn('g-sullivan'),
      spawn('g-prisoners'),
      spawn('g-guard'),
      switchRole('main'),
      ORCHARD_CARD,
      setFlag('back-main'),
      setFlag('seg-hess', false),
      behave('g-company', 'line-hold'),
      // E-19: the guns cease with the surrender.
      behave('g-us-guns', 'idle'),
      behave('g-us-guns-west', 'idle'),
      behave('g-us-guns-east', 'idle'),
      alertness(1),
      env(3, 9.8),
      objectiveOn('o-surrender'),
      checkpoint('cp-orchard'),
      cutscene('c-surrender'),
      setFlag('surrendered'),
      show('m-orchard'),
    ],
  },
  {
    id: 'tr-orchard-us',
    when: all(flag('surrendered'), inZone('z-orchard'), not(flag('n3-done'))),
    do: [hide('m-orchard'), say('d-pr-prompt')],
  },
  { id: 'tr-n3', when: done('d-pr-prompt'), do: [startChoice('n-prisoners')] },
  {
    id: 'tr-end',
    when: timer('t-end'),
    do: [env(6, 14, 'rain'), cutscene('c-end'), end('o-pass-trenton')],
  },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1, trimmed to the 200-word card cap with the honest limits in their own
// block). Wording follows the pages opened at data lock; nothing here says what any Hessian
// regiment did at any post, and nothing calls the garrison drunk.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On Christmas night 1776 Washington took about 2,400 men and 18 guns across the ice-choked Delaware. Two other crossings failed in the ice, and the army was about three hours late. It marched about ten miles through sleet and attacked the Hessian garrison at Trenton. Colonel Johann Rall, hit twice, was carried into St. Michael's Church. The Hessians fell back to an orchard east of the town and surrendered by about ten o'clock. About 900 were taken, and about five Americans were wounded. There is no evidence the Hessians were drunk. They were worn out from weeks of alarms.";

const DRAMATIZED: string[] = [
  'The two privates, their sergeants, officers and comrades and every spoken line are invented. Quotations are given as other writers print them.',
  "No account puts a private at an oar. Glover's Marblehead men worked the boats, so the player's oar and the stuck gun are devices.",
  "Rall's last hours are told, not shown. The note said to have been handed to him at a supper table is tradition.",
  'The game shows about a hundred men, not thousands, and tells the ten-mile march in a cutscene.',
  "No source places any Hessian regiment at any post. The segment's regiment is a guess.",
];

const LIMITS: string[] = [
  'The prisoners are counted as 800, "close to 900", "almost 900", 896, 916 or 948, depending on the source. The Hessian wounded are 83 or 86. No source reconciles them; they probably differ on whether the wounded, the sick left behind and any men who got away are counted. The card says "about 900".',
  'American strength is given as about 2,400 (American Battlefield Trust, Washington Crossing Historic Park), "2500 or three thousand" (Knox) and 4,500 in one count; the park says no list of the crossers exists. The garrison is about 1,400 (the park) or 1,500 (the Trust).',
  'The hour of the attack is about nine (the Trust) or eight (another account), and the fight was over by about ten (Trenton Historical Society). The cards say about eight in the morning, the earlier figure.',
  'Rall died that night (Trenton Historical Society), within 48 hours (the park) or on 27 December (a secondary note). The card says only that he died of his wounds.',
  "No source counts the boats. One reconstruction has 16 Durham boats and four or five flat boats; others have 40 to 100 Durham boats. The river was about 300 yards wide (the Trust) or 850 to 1,000 feet (Journal of the American Revolution); that article's depth and its current of 11 to 12 miles an hour are its author's reconstruction and are not used.",
  'Some words are second-hand. "Let them come" appears on the American Battlefield Trust\'s Trenton page with no named source, and "use the bayonet" is in its narrative the same way. "Push on at all Events" and "very trifling indeed" are Washington\'s own report of 27 December, read only as excerpts because the Founders Online page would not load. Knox\'s "scene of war" line is printed by the Trenton Historical Society with a bracketed word in the next sentence that the game leaves out. "Victory or Death" is said to have been the watchword; the sources differ and the park names no password. Paine\'s pamphlet read to the troops is not documented and is not used. The caption on blood from men in broken shoes is a paraphrase: accounts of the march describe it, and the game does not give the wording to any one writer.',
  "No place-level terrain source exists for either bank. The Library of Congress sketch by Lt. Wiederholdt was not opened. The number and places of the Assunpink bridges and the Old Barracks' role are not in the sources opened, and the game places St. Michael's, the tanyard fence and the orchard where the level needs them.",
  'No source describes American coats, hats or blankets at Trenton. Hessian dress by regiment (facings, caps, packs) is not in any page opened, and the brass caps are a claim in one secondary summary only. The first art pass is plain.',
  'Who fired on a Hessian outpost on the Pennington Road, and when, differs: Ewing\'s men (one article), Virginians of Stephen\'s brigade (a reader comment) or fifty Virginians "that morning" (the Trust). The game says only that the pickets fired first.',
  'The Marblehead regiment was integrated (Washington Crossing Historic Park). No individual crosser is documented, and Prince Whipple is not named: the park cannot place him, and it is unclear whether the figure in the 1851 painting is Whipple or stands for Black soldiers in general.',
  "Hessians who got away over the creek are mentioned only in one summary with no named source, so no scene rests on them. The Hessian segment's regiment, officer and comrade are composites: no source places any regiment at any post.",
  "The player is a Virginian at an oar. The sources say Marblehead crews worked the boats and infantry rode in the Durhams; none puts a private at an oar. The crossing at about eleven, in the storm, is also the game's choice, because the order of crossing is unknown.",
];

const SOURCES: SourceRef[] = [
  ABT_TRENTON,
  ABT_TEN,
  {
    title:
      "American Battlefield Trust, Thunder in New Jersey: Washington's Artillery during the Ten Crucial Days",
    url: 'https://www.battlefields.org/learn/articles/thunder-new-jersey-washingtons-artillery-during-ten-crucial-days',
  },
  {
    title: 'American Battlefield Trust, Hessians Auxiliaries',
    url: 'https://www.battlefields.org/learn/articles/hessians-auxiliaries',
  },
  ABT_JAN5,
  FOUNDERS_HANCOCK,
  {
    title: 'Washington Crossing Historic Park, History',
    url: 'https://www.washingtoncrossingpark.org/cross-with-us/history/',
  },
  {
    title: 'Washington Crossing Historic Park, Myths and Legends About the Crossing',
    url: 'https://www.washingtoncrossingpark.org/cross-with-us/myths/',
  },
  {
    title:
      'Washington Crossing Historic Park, Were the Hessians Drunk When Washington Attacked Trenton?',
    url: 'https://www.washingtoncrossingpark.org/hessians-drunk/',
  },
  {
    title: "Washington Crossing Historic Park, Why Didn't the Hessians Fortify Trenton?",
    url: 'https://www.washingtoncrossingpark.org/hessians-fortify-trenton/',
  },
  {
    title: 'Washington Crossing Historic Park, What Happened to the Captured Hessians?',
    url: 'https://www.washingtoncrossingpark.org/captured-hessians/',
  },
  {
    title: 'Washington Crossing Historic Park, What Became of Trenton After the Battle?',
    url: 'https://www.washingtoncrossingpark.org/trenton-after-washington/',
  },
  JAR_CROSS,
  JAR_RALL,
  JAR_MONROE,
  THS,
];

export const M15: MissionDef = {
  schemaVersion: 3,
  id: 'a5-trenton',
  act: 5,
  order: 15,
  title: 'Crossing the Ice',
  date: {
    start: '1776-12-25',
    end: '1776-12-26',
    label: 'December 25, 1776, about ten at night',
  },
  // The coordinates are a reference-site point for the park on the Pennsylvania bank.
  place: { name: FERRY_NAME, region: REGION, lat: 40.2965, lon: -74.8658 },
  role: VIRGINIA_PRIVATE,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-07-delaware',
    terrain: 'set-07-delaware-m2',
    sizeMeters: [700, 500],
    spawn: at(-250, 30, 90),
    zones: stage1Zones,
    markers: stage1Markers,
    paths: stage1Paths,
  },
  stages: [
    {
      id: 'trenton',
      map: {
        pack: 'set-07-delaware',
        terrain: 'set-07-delaware-m1',
        sizeMeters: [700, 1000],
        spawn: at(-60, -400, 160),
        zones: stage2Zones,
        markers: stage2Markers,
        paths: stage2Paths,
      },
      card: {
        date: { start: '1776-12-26', label: MORNING_LABEL },
        place: { name: TRENTON_NAME, region: REGION, lat: 40.2206, lon: -74.7597 },
      },
      environment: { startHour: 8, weather: 'snow' },
    } satisfies StageDef,
  ],
  segments,
  // `overcast` is the moon-washed sky before the storm; `snow` stands in for sleet (no `sleet`).
  environment: { startHour: 22.5, weather: 'overcast', season: 'winter' },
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
      id: 'fc-killed',
      when: { kind: 'playerDead' },
      outcome: 'o-fail-killed',
      message: 'You fell at Trenton. The fight lasted about two hours.',
    },
    {
      id: 'fc-broken',
      when: all(not(flag('seg-hess')), {
        kind: 'groupDefeated',
        group: 'g-company',
        fraction: 0.5,
      }),
      outcome: 'o-fail-broken',
      message: 'Your company was broken. The Americans had about five wounded that morning.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The Pennsylvania slope, in the cold' },
    { id: 'cp-board', label: 'The launch, before the crossing' },
    { id: 'cp-landed', label: 'The Jersey bank' },
    { id: 'cp-trenton', label: 'The Pennington Road' },
    { id: 'cp-guns', label: 'The road, before the trot' },
    { id: 'cp-street', label: 'The head of King Street' },
    { id: 'cp-hess', label: 'The Hessian quarters' },
    { id: 'cp-orchard', label: 'The street, before the surrender' },
  ],
  outcomes: [
    {
      id: 'o-pass-trenton',
      kind: 'pass',
      title: 'Trenton Taken',
      summary:
        'You crossed the ice with the army, went down King Street with the Virginians, and saw the Hessian garrison surrender. About 900 men were taken.',
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Down at Trenton',
      summary: 'You fell at Trenton. The fight lasted about two hours.',
    },
    {
      id: 'o-fail-broken',
      kind: 'fail',
      title: 'The Company Broken',
      summary:
        'Your company broke in the street. In the real fight the Americans had about five wounded.',
    },
    {
      id: 'o-wi-refuse',
      kind: 'whatif',
      title: 'The Refusal',
      summary:
        'You would not cross. No record describes a soldier refusing, and the army went over without you.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 25 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 30 },
      { metric: 'casualties', weight: 15, maxLosses: 2 },
      { metric: 'time', weight: 10, parSeconds: 720, maxSeconds: 1260 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened: WHAT_HAPPENED,
    dramatized: DRAMATIZED,
    limits: [
      ...LIMITS,
      'What "historical" means at the ramp. No source records a soldier lending a hand with a gun at the ramp, so the option marked historical there, putting your shoulder to the wheel, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
