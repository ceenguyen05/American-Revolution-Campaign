import type {
  Action,
  ActorDef,
  BoatOrder,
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
  SegmentDef,
  SourceRef,
  Tone,
  Transform,
  Vec3,
  Weather,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M14, The Night Crossing (night of 29 and 30 August 1776, Brooklyn ferry). Source of truth for
 * the beats, numbers and wording is docs/missions/m14-night-crossing.md; the dialogue ids below
 * (d-stairs, d-list ...) are the script's ids. Rulings: docs/decisions/0019 (M14 corridor and
 * script rulings), 0012 (S-42 same-role segments, S-59 and S-60 boat pace), 0015 (boat), 0022
 * (Native source handling; this mission's Declaration note is Tier B).
 *
 * One map (set #6, the S8 ferry strip of 1000 x 600 m, 0.60 km2, no second stage) and two
 * same-role segments (`seg-calm`, `seg-fog`) that carry the two time jumps. Coordinates are
 * map-local metres, origin at the crop centre, +x east, +z south (-z north), heading 0 = north,
 * clockwise. Brooklyn is at the east end, Manhattan at the west end, so the boat runs east to
 * west. Every position is a blockout value until the crop and the period plans are in.
 *
 * Nobody is hurt, no weapon is carried and no Native person appears. The only Native content is
 * the Declaration note in the History Notes limits, built from the National Archives transcript,
 * the Onondaga Nation's own chronology and the National Park Service. No nation was contacted
 * and none has reviewed this mission (ADR 0011 D-14).
 *
 * Boat needs that the engine does not have yet (boat-attached crew and passengers, a load and
 * swamp state, a lit lantern with a way to put it out, a role with no weapon, a tested
 * `boat leave` then `switchRole` then `boat route`) are engine task E-20 (ADR 0019). The data
 * below degrades to flags and zone checks until then (script section 15).
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M14 would unlock after M13 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m14.test.ts.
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
const poly = (id: string, points: Array<[number, number]>): ZoneDef => ({
  id,
  shape: 'polygon',
  points: points.map(([x, z]) => ({ x, z })),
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
const objectiveDone = (id: string): Action => ({
  do: 'setObjective',
  objective: id,
  state: 'complete',
});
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
const cancelTimer = (name: string): Action => ({ do: 'cancelTimer', timer: name });
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const boat = (order: BoatOrder): Action => ({ do: 'boat', ...order });
/** The three boatmen who row every crossing (E-20). */
const MATES = ['mate-eben', 'mate-nick', 'mate-free'];
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const switchRole = (segment: string): Action => ({ do: 'switchRole', segment });

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-09:
// Johnston's chapter on the retreat in the Internet Archive full text; the American Battlefield
// Trust Tallmadge page)
// ---------------------------------------------------------------------------

const JOHNSTON: SourceRef = {
  title:
    'Henry P. Johnston, The Campaign of 1776 around New York and Brooklyn (1878), chapter "The Retreat to New York"',
  url: 'https://archive.org/details/campaignof1776ar00john',
};
const TALLMADGE: SourceRef = {
  title:
    'American Battlefield Trust, Benjamin Tallmadge, "The Fog Saved a Part of Our Army from Being Captured"',
  url: 'https://www.battlefields.org/learn/primary-sources/1776-fog-saved-part-our-army-being-captured',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted and whispered lines carry `delivery`; `to` names the
// listener (ADR 0023). Durations are the engine's own formula (captionDurationMs), so no line sets
// durationMs. Every line a composite speaks (the aide, the three crewmen, the levy man, the
// Maryland man, the officer at the landing) is invented, and the History Notes say so. McDougall
// and Washington speak no line. Chambers, Tallmadge, Greene and Johnston appear only through
// the narrator, in their recorded words. No caption names a Native nation or uses a loaded word.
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
      "On 9 July the army heard the Declaration of Independence read on its parades at New York. That night a crowd pulled down the king's statue at Bowling Green.",
      'neutral',
    ),
    l(
      'narrator',
      'On 27 August General Howe beat the army on Long Island. About nine thousand men are penned on Brooklyn Heights, with the East River at their backs.',
      'neutral',
    ),
    l(
      'narrator',
      'The order of the 29th: regiments "to parade with their arms, accoutrements, and knapsacks, at 7 o\'clock" and wait for orders.',
      'neutral',
      { attested: JOHNSTON },
    ),
    l(
      'narrator',
      "Colonel Glover's Marblehead men and Colonel Hutchinson's Salem men are at the oars. You are one of the crews.",
      'neutral',
    ),
  ],
  'd-stairs': [
    l(
      'aide',
      'You, Marblehead. This is your boat. The general wants the militia and the levies over first.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'mate-eben',
      'Tide is making against us, and that is rain coming up the river. Nobody asked a sailor.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'aide',
      'Say nothing to the men. They are told that only a few regiments are going over.',
      'neutral',
      { delivery: 'whisper', to: 'player' },
    ),
    l(
      'narrator',
      'A Rhode Island man wrote that the baggage went to the boats "through mud and mire and not a ray of light visible."',
      'neutral',
      { attested: JOHNSTON },
    ),
  ],
  'd-levy': [
    l(
      'levy-man',
      'I never went in a boat on anything wider than a millpond. Not in this.',
      'afraid',
      { to: 'player' },
    ),
    l(
      'player',
      'Sit low and hold the thwart. Look at me, not the water. We row this every day at home.',
      'warm',
      { to: 'levy-man' },
    ),
    l('levy-man', 'Low. Hold the thwart. All right.', 'neutral', { to: 'player' }),
  ],
  'd-maryland': [
    l(
      'maryland-man',
      'Maryland. They said the sick went over this morning. Nobody came for me.',
      'exhausted',
      { to: 'player' },
    ),
    l('player', 'Somebody has now. Can you walk to the boat?', 'warm', { to: 'maryland-man' }),
    l(
      'maryland-man',
      "With an arm under me. We were at Cortelyou's house on the twenty-seventh. Many of us did not come back.",
      'sad',
      { to: 'player' },
    ),
  ],
  'd-list': [
    l('player', 'Militia and levies first, by the list. Hold the regiments back.', 'determined', {
      to: 'aide',
    }),
    l('aide', 'Good. Quick and quiet, now.', 'neutral', { to: 'player' }),
  ],
  'd-sick': [
    l('player', 'The sick man goes before the list. I will answer for it.', 'determined', {
      to: 'aide',
    }),
    l('aide', 'The sick were to go this morning. Take him, and be quick.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-own': [
    l('player', "Pass the word. Glover's men aboard first.", 'determined', { to: 'mate-eben' }),
    l('aide', 'That is not on the list! Out, and take the militia as ordered!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
    l('mate-eben', "Now we have lost time and the colonel's good name.", 'exhausted', {
      to: 'player',
    }),
  ],
  'd-list-hesitate': [
    l('aide', 'Stand there if you like. I will call them myself.', 'contempt', { to: 'player' }),
  ],
  'd-load-30': [
    l('player', 'Thirty, and not another man. She will be low enough.', 'determined', {
      to: 'aide',
    }),
    l('aide', 'Thirty, then.', 'neutral', { to: 'player' }),
  ],
  'd-load-pack': [
    l('player', 'Pack them in. The general wants every boat full.', 'neutral', { to: 'aide' }),
    l(
      'mate-eben',
      'Three inches of freeboard, in this sea. That is a coffin with oars.',
      'afraid',
      { to: 'player' },
    ),
  ],
  'd-load-20': [
    l(
      'player',
      'Twenty. The rest wait for the next boat. She rides high or she does not ride.',
      'determined',
      { to: 'aide' },
    ),
    l('aide', 'More trips, then.', 'neutral', { to: 'player' }),
  ],
  'd-load-hesitate': [
    l('aide', 'Thirty-five! In with them, in with them!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-cast-off': [
    l('mate-nick', 'Oars out. We give way when you say.', 'determined', { to: 'player' }),
    l('mate-eben', 'Mind the stairs and the boat beside us. Then it is all water.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-gale-pull': [
    l('player', 'Give way together! Hard, all of you, against the ebb!', 'determined', {
      delivery: 'shout',
      to: 'mate-eben',
    }),
    l('mate-eben', 'Pull, boys! It is only weather!', 'happy', { to: 'player' }),
  ],
  'd-gale-sail': [
    l('player', 'Step the mast. Let the wind do the work.', 'determined', { to: 'mate-nick' }),
    l(
      'narrator',
      'Glover\'s men "could do nothing with the sloops and sail-boats." (Johnston, 1878)',
      'neutral',
      { attested: JOHNSTON },
    ),
    l(
      'mate-eben',
      'The northeaster has us by the nose. Ship the mast and take the oars.',
      'exhausted',
      { to: 'player' },
    ),
  ],
  'd-gale-wait': [
    l('player', 'Hold her at the stairs. The wind may ease.', 'neutral', { to: 'mate-eben' }),
    l(
      'mate-eben',
      'It will not ease for hours, and there are nine thousand men waiting.',
      'exhausted',
      { to: 'player' },
    ),
  ],
  'd-gale-hesitate': [
    l('aide', 'Shove off, or give her to a crew that will!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-gale-card': [
    l(
      'narrator',
      'The gale held until eleven. Then the northeast wind died, and the river lay "as smooth as glass."',
      'neutral',
      { attested: JOHNSTON },
    ),
  ],
  'd-calm-load': [
    l('aide', 'Fill her. The water is smooth and the night is going.', 'neutral', {
      to: 'player',
    }),
    l('mate-nick', 'Smooth as a pond. We could cross this all night.', 'warm', { to: 'player' }),
    l('mate-eben', 'We shall.', 'exhausted', { to: 'mate-nick' }),
  ],
  'd-cross-1': [
    l('mate-nick', 'Steady stroke. Keep her head on the Manhattan side.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-cross-2': [
    l(
      'narrator',
      'The passage was "direct, easy, and expeditious." Some boats were loaded "to within three inches of the water."',
      'neutral',
      { attested: JOHNSTON },
    ),
    l('mate-nick', 'So many boats, and not a light among them.', 'neutral', { to: 'player' }),
  ],
  'd-cross-3': [
    l(
      'narrator',
      'No British ship is in the river. The fleet lies at the Narrows, trying to get up with the wind ahead.',
      'neutral',
    ),
  ],
  'd-cross-4': [l('mate-eben', 'There. The stairs. Easy, easy.', 'neutral', { to: 'player' })],
  // Mid-river lines (mission-feel pass 2026-12-17): the long gaps between the first four beats.
  // Composite crewmen, invented like the rest of their lines. The free Black crewman has no line.
  'd-cross-1b': [
    l('mate-eben', 'The tide is against us. Long strokes and she will carry.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-cross-1c': [
    l('mate-nick', 'Oars muffled, voices low. Sound goes a long way on water.', 'neutral', {
      to: 'player',
      delivery: 'whisper',
    }),
  ],
  'd-cross-2b': [
    l('mate-eben', 'That creak is another boat, just there. All night, back and forth.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-cross-3b': [
    l('mate-nick', 'Dark shore ahead. Not far now, and she is riding well.', 'warm', {
      to: 'player',
    }),
  ],
  'd-landed': [
    l(
      'narrator',
      'About two in the morning a major mistook his orders and started the covering force for the ferry. Washington turned it back.',
      'neutral',
    ),
    l(
      'narrator',
      'Shortly before dawn, with more than half the army over, a fog came down. Major Tallmadge: "I could scarcely discern a man at six yards\' distance."',
      'neutral',
      { attested: TALLMADGE },
    ),
    l(
      'landing-officer',
      'The men from the lines are still to come, and the fog is down. One more trip?',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-again': [
    l('player', 'One more. There are men still on the lines.', 'determined', {
      to: 'landing-officer',
    }),
    l('landing-officer', 'Then go, and go quietly.', 'neutral', { to: 'player' }),
  ],
  'd-stay': [
    l('player', 'I am done. Let a fresh crew take her.', 'exhausted', { to: 'mate-eben' }),
    l('mate-eben', 'Fair enough. We will see to the unloading.', 'warm', { to: 'player' }),
  ],
  'd-go': [
    l('player', 'Cast off. I am taking her downriver.', 'afraid', { to: 'mate-eben' }),
    l('mate-eben', 'No. Not me, and not this boat.', 'contempt', { to: 'player' }),
  ],
  'd-again-hesitate': [
    l('landing-officer', 'The boat will not row itself. Go.', 'neutral', { to: 'player' }),
  ],
  'd-fog-stairs': [
    l(
      'narrator',
      'Lieutenant Colonel Chambers of the covering force wrote: "We kept up fires, with outposts stationed, until all the rest were over."',
      'neutral',
      { attested: JOHNSTON },
    ),
    l(
      'aide',
      'The covering force is coming down now. Take this load, and then no more.',
      'neutral',
      { to: 'player' },
    ),
    l('aide', 'The utmost silence. No talking, and no light.', 'neutral', {
      delivery: 'whisper',
      to: 'player',
    }),
    l(
      'narrator',
      'At the head of the stairs a figure stands, watching the last boats go.',
      'neutral',
    ),
  ],
  'd-quiet': [
    l('player', 'Short stroke. Do not let the oars knock.', 'determined', {
      delivery: 'whisper',
      to: 'mate-eben',
    }),
    l('mate-eben', 'Aye.', 'neutral', { delivery: 'whisper', to: 'player' }),
  ],
  'd-hard': [
    l('player', 'Pull hard. The sooner we are out of this, the better.', 'determined', {
      to: 'mate-eben',
    }),
    l('aide', 'That is not the order.', 'contempt', { delivery: 'whisper', to: 'player' }),
  ],
  'd-lantern': [
    l('player', 'Light the lantern. I cannot see the bow.', 'afraid', { to: 'mate-nick' }),
    l('mate-nick', 'The order says no light.', 'afraid', { delivery: 'whisper', to: 'player' }),
  ],
  'd-quiet-hesitate': [
    l('mate-eben', 'Slow, man. Slow.', 'exhausted', { delivery: 'whisper', to: 'player' }),
  ],
  'd-douse': [
    l('player', 'Put it out. I would rather be blind.', 'determined', {
      delivery: 'whisper',
      to: 'mate-nick',
    }),
  ],
  'd-shade': [
    l('player', 'Hold your coat over it. Just a glow, no more.', 'afraid', {
      delivery: 'whisper',
      to: 'mate-nick',
    }),
    l('mate-nick', 'A glow is still a light.', 'afraid', { delivery: 'whisper', to: 'player' }),
  ],
  'd-keep': [l('player', 'Leave it burning. We have to see.', 'afraid', { to: 'mate-nick' })],
  'd-end': [
    l(
      'narrator',
      'Lieutenant Colonel Chambers: "General Washington saw the last over himself." Before seven o\'clock the entire force had crossed to New York.',
      'neutral',
      { attested: JOHNSTON },
    ),
    l(
      'narrator',
      'One boat with four stragglers was taken. Five heavy guns could not be moved through the mud.',
      'neutral',
    ),
    l(
      'narrator',
      'General Greene wrote that "it was the best effected retreat I ever read or heard of."',
      'neutral',
      { attested: JOHNSTON },
    ),
    l(
      'narrator',
      'On 22 September Captain Nathan Hale, a young officer who had volunteered to spy for Washington, was hanged in New York.',
      'neutral',
    ),
  ],
  'd-end-ashore': [
    l(
      'narrator',
      'You stayed at the landing and helped unload. Other crews rowed the last boats. "General Washington saw the last over himself."',
      'neutral',
      { attested: JOHNSTON },
    ),
  ],
  'd-end-lantern': [
    l(
      'narrator',
      'A light on the water. No lantern is recorded that night, and the army got away without being stopped.',
      'neutral',
    ),
  ],
  'd-end-deserted': [
    l(
      'narrator',
      'A boat drifted downriver and the last load waited. No source has a boat abandoned that night.',
      'neutral',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles and cards
// ---------------------------------------------------------------------------

const REGION = 'Long Island, New York';
const PLACE_NAME = 'Brooklyn ferry';

/**
 * The player: a composite Marblehead boatman of Glover's regiment, fixed male (the regiment was
 * a regiment of men). He carries a hand lantern and no firearm; `rounds: 0` because the role has
 * no musket (the weaponless role is part of engine task E-20).
 */
const BOATMAN: RoleDef = {
  title: "A Marblehead boatman of Glover's regiment (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'sailor',
  loadout: ['hand-lantern'],
  rounds: 0,
};

/** Same-role segments carry the two time jumps (ADR 0012 S-42): the card and a respawn at the stairs. */
const segments: SegmentDef[] = [
  {
    id: 'seg-calm',
    role: BOATMAN,
    card: {
      date: { start: '1776-08-29', label: 'August 29, 1776, about eleven at night' },
      place: { name: PLACE_NAME, region: REGION },
    },
    spawn: at(362, 14, 270),
  },
  {
    id: 'seg-fog',
    role: BOATMAN,
    card: {
      date: {
        start: '1776-08-30',
        label: 'August 30, 1776, about a quarter past six in the morning',
      },
      place: { name: PLACE_NAME, region: REGION },
    },
    spawn: at(362, 14, 270),
  },
];

// ---------------------------------------------------------------------------
// Map: set #6, the S8 ferry strip, 1000 x 600 m (0.60 km2). The river is 700 m wide on the
// corridor with about 150 m of shore at each end; the real width at the ferry was about 790 m.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-brooklyn-stairs', 338, 5, 12, 'The Brooklyn stairs'),
  circle('z-boat-1', 343, 3, 6, 'The first boat'),
  circle('z-gale-n3', 330, 4, 5),
  circle('z-clear-slips', 322, 3, 8),
  circle('z-short-end', 300, 0, 6),
  circle('z-cross-1', 245, -4, 14),
  circle('z-cross-2', -3, -32, 14),
  circle('z-cross-3', -172, -47, 14),
  circle('z-cross-4', -292, -56, 14),
  // Between the beats above: one line each, so no stretch of the crossing is silent for long.
  circle('z-cross-1b', 150, -14, 14),
  circle('z-cross-1c', 60, -25, 14),
  circle('z-cross-2b', -85, -41, 14),
  circle('z-cross-3b', -235, -52, 14),
  circle('z-manhattan-landing', -345, -60, 15, 'The Manhattan landing'),
  circle('z-last-boat', 343, 3, 6, 'The last boat'),
  circle('z-last-n5', 335, 4, 4),
  circle('z-levy', 356, 20, 6),
  circle('z-maryland', 356, -10, 6),
  poly('z-shore-east', [
    [370, -40],
    [500, -40],
    [500, 60],
    [370, 60],
  ]),
  poly('z-shore-west', [
    [-420, -120],
    [-300, -120],
    [-300, -20],
    [-420, -20],
  ]),
];

const markers: MarkerDef[] = [
  { ...marker('m-aide', 'The aide with the list', v(352, 8)), side: 'friend' },
  marker('m-boat-1', 'Your boat', 'z-boat-1'),
  { ...marker('m-levy', 'A frightened levy', v(356, 20)), side: 'friend' },
  { ...marker('m-maryland', 'A sick Maryland man', v(356, -10)), side: 'friend' },
  marker('m-washington', 'The head of the stairs', v(352, -4), false),
  marker('m-washington-away', 'Out of sight, up Ferry Road', v(480, 100), false),
  marker('m-gun-mud', 'A gun in the mud', v(420, 20), false),
  {
    ...marker('m-landing-officer', 'The officer at the landing', v(-340, -55), false),
    side: 'friend',
  },
  marker('m-manhattan-landing', 'The Manhattan landing', 'z-manhattan-landing'),
  marker('m-short-end', 'Clear of the slips', 'z-short-end'),
  marker('m-last-boat', 'The last boat', 'z-last-boat'),
];

const paths: PathDef[] = [
  // The first load's pull, about 48 m.
  path('p-gale', [v(345, 5), v(297, 0)]),
  // The one full crossing, about 693 m (145.6 + 141.0 + 160.9 + 245.7).
  path('p-crossing', [v(345, 5), v(200, -8), v(60, -25), v(-100, -42), v(-345, -60)]),
  // The last boat, about 45 m, over the same ground as p-gale.
  path('p-last', [v(345, 5), v(300, 0)]),
  // The covering force down Ferry Road to the stairs.
  path('p-covering', [v(500, 5), v(420, 5), v(352, 5)]),
  // The regiments waiting on Ferry Road file down to the stairs.
  path('p-column-1', [v(500, 20), v(400, 12), v(352, 8)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Nobody here is Native, so no `camp` is set anywhere. Outfits follow the
// archetype (the schema gives an actor one character id); no Continental officer wardrobe exists
// yet, so the aide and the officer at the landing stand in as `civilian-gentleman` (art request).
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'aide',
    name: 'An aide of General McDougall',
    character: 'civilian-gentleman',
    side: 'patriot',
    spawn: at(352, 8, 270),
    behavior: 'idle',
  },
  {
    id: 'mcdougall',
    name: 'Brig. Gen. Alexander McDougall',
    character: 'civilian-gentleman',
    side: 'patriot',
    spawn: at(372, -6, 270),
    behavior: 'scripted',
    essential: true,
    historicalFigure: 'mcdougall-alexander',
  },
  {
    id: 'mate-eben',
    name: 'Eben, a Marblehead boatman',
    character: 'sailor',
    side: 'patriot',
    spawn: at(343, 2, 270),
    behavior: 'idle',
  },
  {
    id: 'mate-nick',
    name: 'Nick, a young Marblehead boatman',
    character: 'sailor',
    side: 'patriot',
    spawn: at(343, -2, 270),
    behavior: 'idle',
  },
  {
    id: 'mate-free',
    name: 'A free Black Marbleheader',
    character: 'sailor',
    side: 'patriot',
    spawn: at(343, 6, 270),
    behavior: 'idle',
  },
  {
    id: 'levy-man',
    name: 'A levy man, afraid of the water',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(356, 20, 270),
    behavior: 'idle',
  },
  {
    id: 'maryland-man',
    name: 'A sick man of a Maryland company',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(356, -10, 270),
    behavior: 'idle',
  },
  {
    id: 'landing-officer',
    name: 'An officer at the Manhattan landing',
    character: 'civilian-gentleman',
    side: 'patriot',
    spawn: at(-340, -55, 90),
    behavior: 'idle',
  },
  {
    // Washington is a figure at the head of the stairs in the fog, with no line. He stays out of
    // the world until the last load (spawnActor at the second handoff).
    id: 'washington-figure',
    name: 'General Washington',
    character: 'civilian-gentleman',
    side: 'patriot',
    spawn: at(480, 100, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'washington-george',
    initial: false,
  },
];

const groups: GroupDef[] = [
  {
    id: 'g-levies',
    side: 'patriot',
    unit: 'Militia and levies waiting to cross (the first to go)',
    character: 'militia-man',
    count: 10,
    formation: 'crowd',
    spawn: at(360, 5, 270),
    behavior: 'crowd:z-brooklyn-stairs',
  },
  {
    id: 'g-waiting',
    side: 'patriot',
    unit: 'Regiments waiting on Ferry Road',
    character: 'militia-man',
    count: 14,
    formation: 'crowd',
    spawn: at(440, 12, 270),
    behavior: 'crowd:z-shore-east',
  },
  {
    id: 'g-baggage',
    side: 'patriot',
    unit: 'Rhode Islanders carrying baggage on their shoulders',
    character: 'militia-man',
    count: 6,
    formation: 'column',
    spawn: at(482.5, 19, 270),
    behavior: 'column-march:p-column-1',
  },
  {
    id: 'g-boat-crews',
    side: 'patriot',
    unit: 'Other Marblehead crews at the slips',
    character: 'sailor',
    count: 6,
    formation: 'crowd',
    spawn: at(340, 22, 270),
    behavior: 'idle',
  },
  {
    id: 'g-passengers',
    side: 'patriot',
    unit: 'The passengers in your boat',
    character: 'militia-man',
    count: 12,
    formation: 'crowd',
    spawn: at(343, 3, 270),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-manhattan',
    side: 'patriot',
    unit: 'Men leaving the boats at the Manhattan landing',
    character: 'militia-man',
    count: 8,
    formation: 'crowd',
    spawn: at(-352, -58, 90),
    behavior: 'crowd:z-shore-west',
  },
  {
    id: 'g-covering',
    side: 'patriot',
    unit: 'The covering force coming down Ferry Road in the fog',
    character: 'militia-man',
    count: 10,
    formation: 'column',
    spawn: at(500, 5, 270),
    behavior: 'column-march:p-covering',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Bowling Green is off the crop, so the
// intro's July still is staged at the Manhattan shore at the west edge (art swaps in a still).
// Sounds are `cues` (S-52), timed from the cutscene's start.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -440, y: 4, z: -80 }, lookAt: { x: -400, y: 3, z: -70 }, seconds: 4 },
  { from: { x: -440, y: 3, z: -70 }, lookAt: { x: -395, y: 4, z: -60 }, seconds: 10 },
  {
    from: { x: 470, y: 25, z: 40 },
    lookAt: { x: 200, y: 0, z: 0 },
    to: { x: 440, y: 22, z: 20 },
    seconds: 12,
  },
  { from: { x: 352, y: 2, z: 22 }, lookAt: { x: 340, y: 1.2, z: 5 }, seconds: 12 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 14, sound: 'snd-rain-river' }],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    cues: [{ at: 0, sound: 'snd-lap-water' }],
    shots: [
      { from: { x: 330, y: 2.5, z: -6 }, lookAt: { x: 352, y: 2, z: -4 }, seconds: 10 },
      {
        from: { x: 400, y: 2.5, z: 10 },
        lookAt: { x: 420, y: 1, z: 20 },
        to: { x: 360, y: 2.2, z: 8 },
        seconds: 10,
      },
      { from: { x: 330, y: 3, z: 0 }, lookAt: { x: -100, y: 1, z: -40 }, seconds: 10 },
    ],
  },
  {
    id: 'c-end-ashore',
    dialogue: 'd-end-ashore',
    cues: [{ at: 0, sound: 'snd-lap-water' }],
    shots: [
      { from: { x: -330, y: 2.5, z: -50 }, lookAt: { x: -345, y: 1.5, z: -60 }, seconds: 12 },
    ],
  },
  {
    id: 'c-lantern',
    dialogue: 'd-end-lantern',
    cues: [{ at: 0, sound: 'snd-lantern-clink' }],
    shots: [{ from: { x: 320, y: 1.8, z: 2 }, lookAt: { x: 315, y: 1.4, z: 1 }, seconds: 10 }],
  },
  {
    id: 'c-deserted',
    dialogue: 'd-end-deserted',
    cues: [{ at: 0, sound: 'snd-lap-water' }],
    shots: [{ from: { x: 335, y: 2.5, z: 4 }, lookAt: { x: 300, y: 0.5, z: 0 }, seconds: 10 }],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): four primary, four optional. Objectives are read only while active,
// and an objective is completed before the triggers run in the same pass, so a trigger never
// waits on `objective ... active` for something its own `completeWhen` finishes.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-load',
    text: 'Load your boat at the stairs.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-boat-1',
    completeWhen: all(flag('n1-done'), flag('n2-done'), inZone('z-boat-1')),
  },
  {
    id: 'o-gale',
    text: 'Clear the slips against the gale.',
    kind: 'primary',
    marker: 'm-short-end',
    completeWhen: all(inZone('z-short-end'), flag('phase-a')),
  },
  {
    id: 'o-cross',
    text: 'Take the loaded boat across the river.',
    kind: 'primary',
    marker: 'm-manhattan-landing',
    completeWhen: all(inZone('z-manhattan-landing'), flag('phase-b')),
  },
  {
    id: 'o-last',
    text: 'Make the last load before the fog lifts.',
    kind: 'primary',
    marker: 'm-last-boat',
    completeWhen: all(flag('phase-c'), inZone('z-last-boat'), done('d-fog-stairs')),
    failWhen: timer('t-last'),
  },
  {
    id: 'o-dry',
    text: 'Keep the boat dry: thirty aboard at most.',
    kind: 'optional',
    marker: 'm-boat-1',
    completeWhen: flag('dry-ok'),
  },
  {
    id: 'o-calm-man',
    text: 'Calm a frightened levy.',
    kind: 'optional',
    marker: 'm-levy',
    completeWhen: flag('levy-calmed'),
  },
  {
    id: 'o-maryland',
    text: 'Take the sick man of a Maryland company aboard.',
    kind: 'optional',
    marker: 'm-maryland',
    completeWhen: flag('maryland-aboard'),
  },
  {
    // Script 3.2 completes this when `o-last` is complete and no lantern was lit, but `o-last`
    // completes at the last stairs, before the fog choice. `tr-dark` completes it at the end of
    // the last pull, and it fails the moment the lantern is lit.
    id: 'o-dark',
    text: 'Show no light.',
    kind: 'optional',
    marker: 'm-last-boat',
    failWhen: flag('lantern-lit'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. Every node is a design frame: N2 (the load) and the lantern follow-up have no
// historical option, because no source records them. Nothing here changes M15.
// ---------------------------------------------------------------------------

/**
 * The second handoff (script 1.1): the player goes back to the stairs for the last load. The
 * `boat leave` already ran at the landing (`tr-arrive`). The card holds the list, so the timer
 * and the dialogue start when it ends.
 */
const lastLoadHandoff = (pick: string): Action[] => [
  say(pick),
  setFlag('n4-done'),
  setFlag('phase-b', false),
  setFlag('phase-c'),
  switchRole('seg-fog'),
  env(3, 6.25, 'fog'),
  spawn('g-covering'),
  spawnActor('washington-figure'),
  behave('washington-figure', 'goto:m-washington'),
  startTimer('t-last', 75),
  objectiveOn('o-last'),
  objectiveOn('o-dark'),
  checkpoint('cp-fog'),
  say('d-fog-stairs'),
  sound('snd-voices-stairs'),
];

const choices: MissionDef['choices'] = [
  {
    id: 'n-first',
    prompt:
      "The aide holds the order list: the militia and levies go first, then the regiments. A sick man and your own colonel's men are waiting at the stairs.",
    speaker: 'aide',
    options: [
      {
        id: 'list',
        label: 'Call them in the order on the list',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You called the men in the order on the list.',
        do: [say('d-list'), setFlag('n1-done')],
      },
      {
        id: 'sick',
        label: 'Take the sick man ahead of the list',
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You took a sick man ahead of the list.',
        do: [say('d-sick'), setFlag('n1-done'), setFlag('maryland-aboard'), setFlag('sick-first')],
      },
      {
        id: 'own',
        label: "Take Glover's men aboard first",
        tone: 'dark',
        gradeWeight: -0.75,
        summary: "You put Glover's men aboard first and were rebuked.",
        do: [say('d-own'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'The aide called the list himself.',
      gradeWeight: -0.25,
      do: [say('d-list-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-load',
    prompt:
      'The boat is at the slip and the wind is rising. The aide wants her loaded. How many go aboard?',
    speaker: 'aide',
    options: [
      {
        id: 'thirty',
        label: 'Thirty, and no more',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You took thirty men and no more.',
        do: [say('d-load-30'), setFlag('n2-done'), setFlag('dry-ok'), setFlag('load', 30)],
      },
      {
        id: 'twenty',
        label: 'Twenty, so she rides high',
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You took twenty and let the boat ride high.',
        do: [say('d-load-20'), setFlag('n2-done'), setFlag('dry-ok'), setFlag('load', 20)],
      },
      {
        id: 'pack',
        label: 'Pack them in, the general wants every boat full',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You packed the boat to the thwarts.',
        do: [say('d-load-pack'), setFlag('n2-done'), setFlag('load-heavy'), setFlag('load', 40)],
      },
    ],
    hesitate: {
      summary: 'The officers loaded thirty-five.',
      gradeWeight: -0.25,
      do: [say('d-load-hesitate'), setFlag('n2-done'), setFlag('load', 35)],
    },
  },
  {
    id: 'n-gale',
    prompt:
      'A northeast gale and the ebb are against you. The sloop crews nearby are trying their sails.',
    speaker: 'mate-eben',
    options: [
      {
        id: 'pull',
        label: 'Pull hard against the wind and the ebb',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You pulled hard against the wind and the ebb.',
        do: [say('d-gale-pull'), boat({ gear: 'hard' })],
      },
      {
        id: 'sail',
        label: 'Hoist the sail, as the sloop crews are doing',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You hoisted a sail that could do nothing.',
        do: [say('d-gale-sail'), boat({ gear: 'rest' }), startTimer('t-sail', 20)],
      },
      {
        id: 'wait',
        label: 'Wait at the stairs for the wind to ease',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You waited at the stairs and lost time.',
        do: [say('d-gale-wait'), boat({ gear: 'rest' }), startTimer('t-wait', 25)],
      },
    ],
    hesitate: {
      summary: 'The aide shouted you off the stairs.',
      gradeWeight: -0.25,
      do: [say('d-gale-hesitate'), boat({ gear: 'steady' })],
    },
  },
  {
    id: 'n-last',
    prompt:
      'You have landed your load. The fog is down, and the men from the lines are still to come.',
    speaker: 'landing-officer',
    options: [
      {
        id: 'again',
        label: 'Go back for another load',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You went back for another load.',
        do: lastLoadHandoff('d-again'),
      },
      {
        id: 'stay',
        label: 'Stay ashore and see to the unloading',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You stayed ashore to see to the unloading.',
        do: [say('d-stay'), setFlag('n4-done')],
      },
      {
        id: 'go',
        label: 'Take the boat and go',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You took the boat and left.',
        do: [say('d-go'), setFlag('n4-done')],
      },
    ],
    hesitate: {
      summary: 'The officer sent you back for another load.',
      gradeWeight: -0.25,
      do: lastLoadHandoff('d-again-hesitate'),
    },
  },
  {
    id: 'n-quiet',
    prompt:
      'The covering force is coming down to the stairs behind you. The order is silence and no light, and the fog is thick.',
    speaker: 'aide',
    options: [
      {
        id: 'quiet',
        label: 'Pull slow and silent',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You pulled slow and kept silence.',
        do: [say('d-quiet'), boat({ gear: 'slow' })],
      },
      {
        id: 'hard',
        label: 'Pull hard, there is no time',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You pulled hard and broke the order of silence.',
        do: [say('d-hard'), boat({ gear: 'hard' })],
      },
      {
        id: 'lantern',
        label: 'Light the lantern to see the way',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You lit the lantern against the order.',
        do: [
          say('d-lantern'),
          setFlag('lantern-lit'),
          sound('snd-lantern-clink'),
          startChoice('n-lantern'),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze and the boat ran on at a steady stroke.',
      gradeWeight: -0.25,
      do: [say('d-quiet-hesitate'), boat({ gear: 'steady' })],
    },
  },
  {
    // Follow-up to the lantern: the sheet's "a what-if if it stays lit". The `shade` option is
    // not in the script; the validator wants three options at every node (script deviation 1).
    id: 'n-lantern',
    prompt: 'The lantern is lit in the fog. The mate is looking at it.',
    speaker: 'mate-nick',
    timerSeconds: 6,
    options: [
      {
        id: 'douse',
        label: 'Put it out',
        tone: 'neutral',
        historical: true,
        gradeWeight: -0.5,
        summary: 'You put the lantern out.',
        do: [say('d-douse'), sound('snd-lantern-clink')],
      },
      {
        id: 'shade',
        label: 'Hood it with your coat and keep it low',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You hooded the lantern, and it was still a light.',
        do: [say('d-shade')],
      },
      {
        id: 'keep',
        label: 'Leave it burning',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You left the lantern burning.',
        do: [say('d-keep')],
      },
    ],
    hesitate: {
      summary: 'The mate put the lantern out.',
      gradeWeight: -0.5,
      do: [say('d-douse'), sound('snd-lantern-clink')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card or role switch is a hold, so the
// actions after it wait for it to end. Every `boat` order depends on the boat's ready state; the
// host queues and replays orders that arrive early. The segment handoffs are `boat leave`,
// `switchRole` (its card is the date and place card), `setEnvironment`, `checkpoint`,
// `playDialogue`, in that order (script 1.1); E-20 owns the test of that order.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // The three endings that follow a spoken answer (N4 stay, N4 go, the lantern kept) start their
  // cutscene when that answer has been heard, so the two sets of captions do not stack.
  { id: 'tr-end-stay', when: done('d-stay'), do: [cutscene('c-end-ashore'), end('o-pass-ashore')] },
  { id: 'tr-end-go', when: done('d-go'), do: [cutscene('c-deserted'), end('o-wi-deserted')] },
  { id: 'tr-end-keep', when: done('d-keep'), do: [cutscene('c-lantern'), end('o-wi-lantern')] },
  // --- Beat 1, phase A: the stairs and the gale ---
  {
    id: 'tr-start',
    when: objective('o-load', 'active'),
    do: [
      setFlag('phase-a'),
      sound('snd-rain-river'),
      objectiveOn('o-dry'),
      objectiveOn('o-calm-man'),
      objectiveOn('o-maryland'),
      checkpoint('cp-start'),
      say('d-stairs'),
    ],
  },
  { id: 'tr-n1', when: done('d-stairs'), do: [startChoice('n-first')] },
  {
    id: 'tr-n1-done',
    when: flag('n1-done'),
    do: [
      behave('g-waiting', 'column-march:p-column-1'),
      behave('g-baggage', 'column-march:p-column-1'),
      startChoice('n-load'),
    ],
  },
  {
    id: 'tr-levy',
    when: interact('m-levy'),
    do: [say('d-levy'), setFlag('levy-calmed')],
  },
  {
    id: 'tr-maryland',
    when: all(interact('m-maryland'), not(flag('maryland-aboard'))),
    do: [say('d-maryland'), setFlag('maryland-aboard'), behave('maryland-man', 'follow:player')],
  },
  {
    id: 'tr-maryland-sick',
    when: flag('sick-first'),
    do: [behave('maryland-man', 'follow:player')],
  },
  { id: 'tr-n2-done', when: flag('n2-done'), do: [say('d-cast-off')] },
  {
    id: 'tr-boat-1',
    when: all(done('d-cast-off'), inZone('z-boat-1'), flag('phase-a')),
    do: [
      despawn('g-levies'),
      spawn('g-passengers'),
      checkpoint('cp-boat-1'),
      boat({
        route: 'p-gale',
        gear: 'rest',
        profile: 'troop-boat-m14',
        crew: MATES,
        passengers: ['g-passengers'],
      }),
      objectiveOn('o-gale'),
    ],
  },
  {
    id: 'tr-n3',
    when: all(inZone('z-gale-n3'), flag('phase-a')),
    do: [startChoice('n-gale')],
  },
  { id: 'tr-sail-down', when: timer('t-sail'), do: [boat({ gear: 'steady' })] },
  { id: 'tr-wait-over', when: timer('t-wait'), do: [boat({ gear: 'steady' })] },
  // --- Handoff 1: a card jumps the rest of the gale ---
  {
    id: 'tr-gale-end',
    when: all(inZone('z-short-end'), flag('phase-a')),
    do: [
      setFlag('phase-a', false),
      setFlag('phase-b'),
      despawn('g-passengers'),
      despawn('g-boat-crews'),
      boat({ leave: true }),
      switchRole('seg-calm'),
      env(3, 23, 'clear'),
      checkpoint('cp-calm'),
      say('d-gale-card'),
    ],
  },
  // The aide speaks after the card, not over it.
  { id: 'tr-calm-load', when: done('d-gale-card'), do: [say('d-calm-load')] },
  // --- Beat 2, phase B: the calm and the one full crossing ---
  {
    id: 'tr-boat-2',
    when: all(done('d-calm-load'), inZone('z-boat-1'), flag('phase-b')),
    do: [
      spawn('g-passengers'),
      boat({
        route: 'p-crossing',
        gear: 'rest',
        profile: 'troop-boat-m14',
        crew: MATES,
        passengers: ['g-passengers'],
      }),
      objectiveOn('o-cross'),
      env(5, 23.3),
    ],
  },
  { id: 'tr-cross-1', when: all(inZone('z-cross-1'), flag('phase-b')), do: [say('d-cross-1')] },
  {
    id: 'tr-cross-2',
    when: all(inZone('z-cross-2'), flag('phase-b')),
    do: [say('d-cross-2'), sound('snd-lap-water')],
  },
  {
    id: 'tr-cross-3',
    when: all(inZone('z-cross-3'), flag('phase-b')),
    do: [say('d-cross-3'), env(10, 23.5)],
  },
  { id: 'tr-cross-4', when: all(inZone('z-cross-4'), flag('phase-b')), do: [say('d-cross-4')] },
  { id: 'tr-cross-1b', when: all(inZone('z-cross-1b'), flag('phase-b')), do: [say('d-cross-1b')] },
  { id: 'tr-cross-1c', when: all(inZone('z-cross-1c'), flag('phase-b')), do: [say('d-cross-1c')] },
  { id: 'tr-cross-2b', when: all(inZone('z-cross-2b'), flag('phase-b')), do: [say('d-cross-2b')] },
  { id: 'tr-cross-3b', when: all(inZone('z-cross-3b'), flag('phase-b')), do: [say('d-cross-3b')] },
  {
    id: 'tr-arrive',
    when: all(inZone('z-manhattan-landing'), flag('phase-b')),
    do: [
      boat({ leave: true }),
      despawn('g-passengers'),
      // The hour wraps through midnight, not noon (script 15, G10).
      env(10, 5.5, 'fog'),
      say('d-landed'),
      checkpoint('cp-landing'),
    ],
  },
  {
    id: 'tr-n4',
    when: all(done('d-landed'), objective('o-cross', 'complete'), not(flag('n4-done'))),
    do: [startChoice('n-last')],
  },
  // --- Beat 3, phase C: the last load in the fog. The handoff itself is N4 `again`. ---
  {
    id: 'tr-last-boat',
    when: all(flag('phase-c'), done('d-fog-stairs'), inZone('z-last-boat')),
    do: [
      cancelTimer('t-last'),
      boat({ route: 'p-last', gear: 'rest', profile: 'troop-boat-m14', crew: MATES }),
    ],
  },
  {
    id: 'tr-n5',
    when: all(flag('phase-c'), inZone('z-last-n5')),
    do: [startChoice('n-quiet'), sound('snd-shovels-far')],
  },
  {
    id: 'tr-dark',
    when: all(
      flag('phase-c'),
      inZone('z-short-end'),
      objective('o-last', 'complete'),
      not(flag('lantern-lit')),
    ),
    do: [objectiveDone('o-dark')],
  },
  {
    id: 'tr-last-end',
    when: all(flag('phase-c'), inZone('z-short-end'), objective('o-last', 'complete')),
    do: [cutscene('c-end'), end('o-pass-full')],
  },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1; trimmed to the 200-word card cap, with the honest limits in their
// own block). The Declaration note is Tier B (native-nations.md 4.1 and 2.4): the six-word
// quotation of the grievance stays in `limits`, attributed to the National Archives transcript,
// and the Oriskany sentence is narrowed to the National Park Service wording (MD-14b).
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 29 August 1776, two days after the defeat on Long Island, about 9,000 American soldiers were penned on Brooklyn Heights with the East River at their backs. Washington decided to cross to New York that night. Colonel John Glover's Marblehead men and Colonel Israel Hutchinson's Salem men rowed the boats. A northeast gale and rain began about nine, and the wind died about eleven. Fog came down only shortly before dawn, when more than half the army was over. Before seven o'clock the whole army had crossed. Washington saw the last over himself.";

const DRAMATIZED: string[] = [
  'The boatman, his crew, his passengers and every line they speak are invented.',
  'The game shows one full crossing and two short loads. The real work was a great many loads over about eleven hours.',
  'No source says how many men a boat carried that night. Loads of 20, 30 and 40 are design figures.',
  'The sick Maryland man is a composite, and the sick had been ordered across by day.',
  'Washington is only a figure in the fog and says nothing. The lantern and the choice of who goes first are invented.',
];

const LIMITS: string[] = [
  'The river at the ferry was about 0.8 km wide in 1776 (Johnston\'s arithmetic from the Brooklyn Bridge piers; a British traveller of the occupation wrote "something more than half a mile"). Tallmadge, writing decades later, called it "a mile". The game crosses about 700 m.',
  'Summaries often put the fog over the whole night. Johnston and Tallmadge put it only just before dawn, after more than half the army was over. The first hours were rain, a gale and an adverse tide.',
  'The Declaration of Independence was read to the army on 9 July. Its list of grievances charges the king with bringing on "the merciless Indian Savages" (National Archives transcript). It names no nation. The six nations of the Haudenosaunee Confederacy each made their own decisions. The Onondaga Nation\'s chronology records councils at Fort Pitt on 10 October 1775 and 6 July 1776 where the Haudenosaunee agreed to neutrality if the 1768 Treaty of Fort Stanwix was honored. The National Park Service says the Confederacy, "unable to agree on a unified course of action", split, "with not only nation fighting nation, but individuals within each nation taking different sides"; the majority of the nations supported England "in some form or another", and "only the Oneida and Tuscarora gave major support to the Americans". The Haudenosaunee nations are present today. No nation was contacted and none has reviewed this note.',
  "Nathan Hale's capture is told two ways, and his words on the gallows are reported later. He was hanged on 22 September 1776; the site is not known.",
  "Johnston puts the start of the embarkation between seven and eight o'clock, other accounts say eight, and Tallmadge's regiment was embarked by ten. The game opens at nine, when the gale began. The gale at about nine and the calm at about eleven are Johnston's times; the rain and the clear sky are the game's own weather.",
  'No source gives the number of boats, crews or men to a boat that night. At forty men a load, nine thousand men is about 225 loads. Johnston says some boats were loaded to within three inches of the water, in the calm. No source records a boat lost in the gale, so the swamping at the slips is a cost the game invents.',
  'The Brooklyn landing follows a 1977 New York landmarks report: Ferry Road, the Corporation House, a market. No source gives the wharf, the stairs or the slips. The Manhattan landing is a reconstruction; the order says only "the east harbor of the City".',
  "No British ship or picket is shown. The fleet lay at the Narrows, trying to get up the river with the wind ahead, and the game puts the British lines about two kilometres from the ferry, which is an estimate. Some accounts say the oars and wheels were muffled and name no source, so the game does not say it. The documents give an order for silence and a Rhode Islander's note of no light.",
  "Chambers says Washington saw the last over himself. Where he stood is not recorded, so he appears only as a figure in the fog. The hour of the last load, about a quarter past six, is a guess: Chambers's men left the lines after it was fair day, and the whole force was across before seven.",
  'Losses: the American Battlefield Trust says the army crossed without losing a single life. Johnston notes one boat with four stragglers taken; Encyclopedia.com names three men who stayed to plunder and five heavy guns left in the mud. The army was about 9,000 men (National Park Service) or almost 10,000 (Encyclopedia.com).',
  'The Maryland loss of 27 August is given as about 400 men with more than 250 killed or captured (American Battlefield Trust), and as half a battalion with 259 missing (Johnston). The sick man is a composite.',
  "One crewman is a free Black Marbleheader with no lines. The American Battlefield Trust says free African Americans served in Glover's regiment. No crosser of that night is named in any source opened, so the man is invented.",
];

const SOURCES: SourceRef[] = [
  {
    title: 'American Battlefield Trust, Brooklyn Battle Facts and Summary',
    url: 'https://www.battlefields.org/learn/revolutionary-war/battles/brooklyn',
  },
  JOHNSTON,
  TALLMADGE,
  {
    title: 'American Battlefield Trust, John Glover and the Marblehead Men of Massachusetts',
    url: 'https://www.battlefields.org/learn/articles/john-glover-and-marblehead-men-massachusetts',
  },
  {
    title: 'National Park Service, Governors Island, The Battle of Brooklyn',
    url: 'https://www.nps.gov/gois/learn/historyculture/battle-of-brooklyn.htm',
  },
  {
    title: 'National Park Service, Saratoga, A Hero of 1776',
    url: 'https://www.nps.gov/sapa/planyourvisit/overlooked-hero_a-hero-of-1776.htm',
  },
  {
    title: 'Encyclopedia.com, Long Island, New York, Evacuation of',
    url: 'https://encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/long-island-new-york-evacuation',
  },
  {
    title:
      'NYC Landmarks Preservation Commission, Fulton Ferry Historic District Designation Report (1977)',
    url: 'https://s-media.nyc.gov/agencies/lpc/lp/0956.pdf',
  },
  {
    title: 'National Archives, Declaration of Independence: A Transcription',
    url: 'https://www.archives.gov/founding-docs/declaration-transcript',
  },
  {
    title:
      'Onondaga Nation, A Chronology of Major Events Affecting the Onondagas Before and After the American Revolution',
    url: 'https://onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/',
  },
  {
    title: 'National Park Service, The Six Nations Confederacy During the American Revolution',
    url: 'https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm',
  },
  {
    title: 'National Museum of the American Indian, Haudenosaunee Guide for Educators (2016)',
    url: 'https://americanindian.si.edu/sites/1/files/pdf/education/HaudenosauneeGuide-2016.pdf',
  },
];

export const M14: MissionDef = {
  schemaVersion: 3,
  id: 'a4-night-crossing',
  act: 4,
  order: 14,
  title: 'The Night Crossing',
  date: {
    start: '1776-08-29',
    end: '1776-08-30',
    label: 'August 29, 1776, about nine in the evening',
  },
  // No lat or lon: the S8 ferry crop is set by area only (maps-and-geography 6.2).
  place: { name: PLACE_NAME, region: REGION },
  role: BOATMAN,
  targetMinutes: [12, 14],
  map: {
    pack: 'set-06-new-york',
    terrain: 'set-06-new-york-m1',
    sizeMeters: [1000, 600],
    spawn: at(362, 14, 270),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 21, weather: 'rain', season: 'summer' },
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
      id: 'fc-swamped',
      when: all(flag('load-heavy'), inZone('z-clear-slips')),
      outcome: 'o-fail-swamped',
      message:
        'The boat shipped water at the slips and settled. No source records a boat lost that way, but boats were loaded to within three inches of the water and the gale was rising.',
    },
    {
      id: 'fc-last-missed',
      when: all(timer('t-last'), not(objective('o-last', 'complete'))),
      outcome: 'o-fail-missed',
      message:
        "The last load went without you. Washington saw the last over himself, and the army was across before seven o'clock.",
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The Brooklyn stairs, in the rain' },
    { id: 'cp-boat-1', label: 'The boat at the slip, loaded' },
    { id: 'cp-calm', label: 'The stairs, in the calm, before the second load' },
    { id: 'cp-landing', label: 'The Manhattan landing, with the fog coming down' },
    { id: 'cp-fog', label: 'The stairs in the fog, before the last load' },
  ],
  outcomes: [
    {
      id: 'o-pass-full',
      kind: 'pass',
      title: 'The Night Crossing',
      summary:
        "You took a boat of the army across the East River in the gale and the calm, and rowed the last load out of the fog. The whole army was over before seven o'clock.",
    },
    {
      id: 'o-pass-ashore',
      kind: 'pass',
      title: 'Ashore at the Landing',
      summary: 'You crossed once and stayed to help unload. Other crews rowed the last boats.',
      gradeCap: 'C',
    },
    {
      id: 'o-fail-swamped',
      kind: 'fail',
      title: 'Swamped at the Slips',
      summary:
        "You packed the boat past what she would carry. No source records a boat lost that way; the night's loads were heavy.",
    },
    {
      id: 'o-fail-missed',
      kind: 'fail',
      title: 'The Last Boat Went Without You',
      summary:
        'You were not at the stairs when the last load was called. The army was across before seven.',
    },
    {
      id: 'o-wi-lantern',
      kind: 'whatif',
      title: 'A Light on the Water',
      summary:
        'You left a light burning in the fog. No lantern is recorded that night; the orders allowed none.',
    },
    {
      id: 'o-wi-deserted',
      kind: 'whatif',
      title: 'The Boat Went Downriver',
      summary:
        'You took the boat and left the last load waiting. No source has a boat abandoned that night.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 35 },
      { metric: 'optional', weight: 25 },
      { metric: 'choices', weight: 40 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened: WHAT_HAPPENED,
    dramatized: DRAMATIZED,
    limits: [
      ...LIMITS,
      'What "historical" means at the load and the lantern. No source records how many men a boat carried on this night or what a boatman did with a lantern, so the option marked historical there, thirty aboard, and putting the lantern out,, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
