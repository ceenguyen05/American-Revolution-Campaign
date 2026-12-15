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
 * M17, Bemis Heights (7 October 1777, the Barber wheatfields and the Breymann redoubt, Saratoga,
 * New York). Source of truth for the beats, numbers and wording is docs/missions/m17-bemis-
 * heights.md; the dialogue ids below (d-hill, d-wheat ...) are the script's ids, and the data notes
 * and deviations are in its section 17. Rulings: docs/decisions/0019 (the M17 grading: steady aimed
 * fire is graded, kills are not), 0020 (decisions 7 to 10; alertness, no Native camp without a
 * Native actor), 0021 and 0022 (neutral wording; Native content from published sources only),
 * 0023 (captions with `to`), 0012 (S-42 same-role segment, S-50 crop ids).
 *
 * One map (set #8, crop m1, 800 x 1150 m = 0.92 km2) and three segments entered with `switchRole`.
 * The player is a rifleman of Morgan's corps. Beat 1 (the wheat) is the main role. `seg-redoubt`
 * is the same rifleman at the Breymann redoubt (a time cut, with its card). `seg-brunswick` is a
 * soldier of Breymann's detachment, a rewind to the same assault seen from the wall; the player has
 * no ammunition there, so nobody can be hurt by a player branch. `seg-back` is the rifleman again,
 * inside the redoubt at dusk. (The script returns to `main`, but `switchRole main` puts the player
 * back where the main role was left, in the wheat, so the return is a third same-role segment with
 * its own spawn.) Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise. Every position is a blockout value until the park's
 * contour maps are in.
 *
 * Native people (Tier B card only). No Native actor, group or role exists: no deed is sourced for
 * any Native person on 7 October, and no source this mission used describes their dress. The card
 * is a narrator-only cutscene (`c-allies`) whose every statement is the National Park Service's,
 * attributed, with the Service's own words inside quotation marks. No Native person speaks, no
 * Native word is printed, and no text says a nation reviewed anything.
 *
 * Violence: no branch hurts a man who is giving up. The prisoners and the man who yields use the
 * E-21a `surrender` behaviour (piece down, nobody's target). The player's weapon is locked below
 * alertness 3 (`weaponLock`), so "nobody fires until I say so" is a rule and not only a caption.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M17 would unlock after M16 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m17.test.ts.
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
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const despawnActor = (actor: string): Action => ({ do: 'despawnActor', actor });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const switchRole = (segment: string): Action => ({ do: 'switchRole', segment });
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };
const card = (dateStart: string, label: string, name: string, region: string): CardDef => ({
  date: { start: dateStart, label },
  place: { name, region },
});

// ---------------------------------------------------------------------------
// Sources named on caption lines. Wording was checked on the pages opened at data lock
// (2026-12-09): the Park Service audio tour, battle page, Tour Stop 7, campaign timeline,
// Station C and Benedict Arnold pages, the American Battlefield Trust battle article and its
// Woodruff primary source, the Journal of the American Revolution article on Timothy Murphy and
// Lowell's chapter XIII.
// ---------------------------------------------------------------------------

const NPS_TIMELINE: SourceRef = {
  title:
    'National Park Service, Saratoga National Historical Park, Campaign Timeline (institutional, not nation-run)',
  url: 'https://www.nps.gov/sara/learn/historyculture/campaign-timeline.htm',
};
const NPS_STATION_C: SourceRef = {
  title: 'National Park Service, Station C (Wilkinson Trail; institutional, not nation-run)',
  url: 'https://www.nps.gov/places/station-c.htm',
};
const NPS_BATTLE: SourceRef = {
  title: 'National Park Service, Saratoga National Historical Park, Battle of Bemus Heights',
  url: 'https://www.nps.gov/sara/learn/historyculture/battle-of-bemus-heights.htm',
};
const NPS_AUDIO: SourceRef = {
  title: 'National Park Service, Saratoga National Historical Park, Battlefield Road Audio Tour',
  url: 'https://www.nps.gov/sara/learn/photosmultimedia/battlefield-road-audio-tour.htm',
};
const NPS_TOUR7: SourceRef = {
  title: 'National Park Service, Tour Stop 7: The Decisive Moment',
  url: 'https://www.nps.gov/places/tour-stop-7-the-decisive-moment.htm',
};
const NPS_ARNOLD: SourceRef = {
  title: 'National Park Service, Benedict Arnold',
  url: 'https://home.nps.gov/people/benedict-arnold.htm',
};
const NPS_LESSON: SourceRef = {
  title:
    'National Park Service, Saratoga: The Tide Turns on the Frontier (Teaching with Historic Places)',
  url: 'https://www.nps.gov/articles/saratoga-the-tide-turns-on-the-frontier-teaching-with-historic-places.htm',
};
const ABT_BATTLE: SourceRef = {
  title: 'American Battlefield Trust, The Battle of Bemis Heights',
  url: 'https://www.battlefields.org/learn/articles/battle-bemis-heights',
};
const WOODRUFF: SourceRef = {
  title:
    "Samuel Woodruff, pension application (1832), Saratoga: 'The royal army continued their retreat' (American Battlefield Trust primary source)",
  url: 'https://www.battlefields.org/learn/primary-sources/saratoga-royal-army-continued-their-retreat',
};
const JAR_MURPHY: SourceRef = {
  title:
    'Journal of the American Revolution, The Myth of Rifleman Timothy Murphy and the Power of the Written Word',
  url: 'https://allthingsliberty.com/2013/03/the-myth-of-rifleman-timothy-murphy-and-the-power-of-the-written-word/',
};
const LOWELL: SourceRef = {
  title:
    'Edward J. Lowell, The Hessians in the Revolution (1884), chapter XIII (a nineteenth-century secondary account)',
  url: 'https://americanwars.org/hessians-revolution/chapter-XIII.htm',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the
// listener (ADR 0023). Durations are the engine's own formula, so no line sets durationMs. Every
// line a composite speaks (the sergeant, the wounded riflemen and grenadier, the Brunswick
// sergeant and lieutenant, the American officer, the man who yields) is invented, and the History
// Notes say so. Gates, Morgan, Dearborn, Fraser, Arnold and Breymann speak nowhere: Wilkinson's
// and Arnold's words are the narrator's attributed quotations. The number of Native speakers
// is zero.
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

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    nar(
      'It is 7 October 1777, on the Hudson north of Albany. Two armies have faced each other for almost three weeks.',
    ),
    nar(
      "On 19 September the British held the field at Freeman's Farm, at a cost of about 580 men to the Americans' 320.",
    ),
    nar(
      'Burgoyne hoped for help from New York. On 6 October General Clinton took two forts on the Hudson, a belated try to relieve him.',
    ),
    nar(
      'Today he sends 1,500 to 1,700 men and ten guns to find the American defenses. They halt in the Barber wheatfields to forage for grain.',
    ),
    nar(
      'The Park Service audio tour has Wilkinson, Gates\'s deputy adjutant general, say: "They are foraging and endeavoring to reconnoiter your left, and I think, sir, they offer you battle."',
      NPS_AUDIO,
    ),
    nar('Gates answers, "Well then, order on Morgan to begin the game."', NPS_AUDIO),
    nar(
      'Colonel Daniel Morgan takes his riflemen to a hill west of the British line. You are one of them.',
    ),
  ],
  'd-hill': [
    l('sgt-co', 'Keep to the trees. Nobody fires until I say so.', 'neutral', { to: 'player' }),
    l('player', 'How many are out there?', 'neutral', { to: 'sgt-co' }),
    l(
      'sgt-co',
      'Enough to cut that wheat and enough to hurt us. See the line across the road?',
      'neutral',
      { to: 'player' },
    ),
    nar("Major Henry Dearborn's light infantry fight beside the riflemen."),
    nar('A rifle took about a minute to load, so a rifleman fired few shots and chose each one.'),
  ],
  'd-edge': [
    l(
      'sgt-co',
      'Good. Rest your rifle on the rail and pick a man. Wait for the word.',
      'determined',
      { to: 'player' },
    ),
    l('player', 'I have my man.', 'determined', { to: 'sgt-co' }),
  ],
  'd-open': [
    l(
      'sgt-co',
      'Out into the wheat? Then keep low and keep moving. They can see you out there.',
      'afraid',
      { to: 'player' },
    ),
  ],
  'd-hold': [
    l('sgt-co', 'Where are you going? Get back up here with the company.', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n1-hesitate': [l('sgt-co', 'The edge of the trees. Now.', 'angry', { to: 'player' })],
  'd-wheat': [
    l('sgt-co', 'Fire as you have your aim. Reload behind a tree, not in the open.', 'determined'),
    nar(
      "Morgan's riflemen and Dearborn's light infantry strike the British right. Poor's brigade strikes the left, and General Learned's men the centre.",
    ),
    l('mate', 'Did you see the foragers run? They dropped their sickles.', 'surprised', {
      to: 'player',
    }),
    l('sgt-co', 'Stay in the trees. Their guns are looking for us.', 'neutral', { to: 'player' }),
  ],
  'd-wounded': [
    l('mate', 'I am hit. My leg. I cannot stand.', 'pain', { to: 'player' }),
    l('sgt-co', 'Get him back to the trees if you can. I cannot spare anyone else.', 'determined', {
      to: 'player',
    }),
    l('player', 'Lean on me. I have you.', 'warm', { to: 'mate' }),
  ],
  'd-break': [
    l(
      'sgt-co',
      'They are wavering. That officer on the horse is holding the line together.',
      'surprised',
      { to: 'player' },
    ),
  ],
  'd-fr-line': [
    l('player', 'The man at the end of the line. I will take him.', 'determined', {
      to: 'sgt-co',
    }),
    l('sgt-co', 'Steady. Take your time.', 'warm', { to: 'player' }),
  ],
  'd-fr-officer': [
    l('player', 'The officer on the horse. I have him.', 'determined', { to: 'sgt-co' }),
    l('sgt-co', 'Then do it. Do not waste the ball.', 'neutral', { to: 'player' }),
  ],
  'd-fr-refuse': [l('player', 'I will not fire. I cannot.', 'afraid', { to: 'sgt-co' })],
  'd-fr-hesitate': [
    l('sgt-co', 'Fire, man! Fire at something!', 'angry', { delivery: 'shout', to: 'player' }),
  ],
  'd-fraser': [
    nar(
      'Brigadier Simon Fraser is mortally wounded in the Barber wheatfield. Samuel Woodruff, an American militiaman, wrote that he "received a rifle shot through his body."',
      WOODRUFF,
    ),
    nar(
      'A later story names a rifleman, Timothy Murphy. The Journal of the American Revolution says the name first appears in print in 1845.',
    ),
    nar(
      "The British fall back. By five o'clock their column has lost eight guns and more than 400 men, the Park Service says.",
    ),
  ],
  'd-cut': [
    nar('The British fall back to their works, and the Americans re-form. It is late afternoon.'),
    nar(
      "The Park Service's pages do not agree on Arnold's place that day. One says he was relieved of command and rode to the field against Gates's orders. The audio tour says he was confined to camp after a quarrel with Gates.",
    ),
    nar(
      'The battle page quotes him asking Gates for men: "it is Late in the Day but Let me have men & we will have some Fun with them Before Sun Set." It names no source for the words.',
      NPS_BATTLE,
    ),
  ],
  'd-approach': [
    l(
      'sgt-rd',
      "Next is the Breymann redoubt, a log wall with two guns. Learned's men go at the front.",
      'neutral',
      { to: 'player' },
    ),
    l('sgt-rd', 'We go round the flank with Morgan. Keep off the road.', 'neutral', {
      to: 'player',
    }),
    nar(
      'The Park Service says a mixed group of only 200 Brunswick grenadiers, jägers and Loyalists holds it. Canadian militia are posted beside it.',
    ),
    l('player', 'How far is it?', 'neutral', { to: 'sgt-rd' }),
    l(
      'sgt-rd',
      'Not far. Look for the smoke. Pick your ground before the guns see you.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-rd-charge': [
    l('sgt-rd', 'With me! Through the gap on the left, then over the wall!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
    l('player', 'Coming!', 'determined', { delivery: 'shout', to: 'sgt-rd' }),
  ],
  'd-rd-cover': [
    l(
      'sgt-rd',
      "Then keep their heads down. Fire at the wall while Learned's men go in.",
      'determined',
      { to: 'player' },
    ),
  ],
  'd-rd-stay': [
    l('player', 'I will stay here.', 'afraid', { to: 'sgt-rd' }),
    l('sgt-rd', 'Then stay. We go without you.', 'contempt', { to: 'player' }),
  ],
  'd-rd-hesitate': [
    l('sgt-rd', 'Move, man! With me!', 'angry', { delivery: 'shout', to: 'player' }),
  ],
  'd-assault': [
    nar(
      "Part of General Learned's command sweeps through a gap left by the Canadians and reaches the rear of the redoubt. The Park Service says a dozen riflemen moved around the open left flank of the main wall.",
    ),
    l('sgt-rd', 'There is the wall. Keep close!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-bru-card': [
    nar(
      "A soldier of Lieutenant Colonel Breymann's detachment, one of almost 3,000 German auxiliaries with Burgoyne's army, the Park Service says. He is far from home.",
    ),
    nar(
      "Most of Breymann's corps is out with the probe. Lowell, writing in 1884, says he held the redoubt with two hundred men.",
    ),
    l('bru-sgt', 'Stand to the wall. The riflemen are in the trees.', 'determined', {
      to: 'player',
    }),
    l('player', 'How many?', 'afraid', { to: 'bru-sgt' }),
    l('bru-sgt', 'Enough. Fire when they show themselves.', 'neutral', { to: 'player' }),
  ],
  'd-bru-comrade': [
    l('bru-comrade', 'My leg. Help me to the tents.', 'pain', { to: 'player' }),
    l('player', 'Put your arm over my shoulder.', 'warm', { to: 'bru-comrade' }),
  ],
  'd-bru-reload': [
    nar(
      'The Park Service writes: "The Germans fired, retreated to their tents in the rear, and reloaded."',
      NPS_BATTLE,
    ),
    l('bru-lt', 'To the tents, by sections! Load, then back to the wall!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-bru-tents': [
    l('player', 'To the tents. Back before the next rush.', 'determined', { to: 'bru-sgt' }),
  ],
  'd-bru-hold': [
    l('bru-sgt', 'Stay at the wall, then. Keep your head down.', 'neutral', { to: 'player' }),
  ],
  'd-bru-rear': [
    l('bru-lt', 'Where do you think you are going? Back to your place!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-bru-hesitate': [l('bru-sgt', 'Stand where you are, then!', 'angry', { to: 'player' })],
  'd-bru-cabins': [
    nar(
      "The Canadian militia are driven from their posts. The Park Service says that exposes the left and rear of Breymann's position.",
    ),
    l('bru-sgt', 'They are behind us! They are coming through the gap!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
    l('am-officer', 'Lay down your arms!', 'determined', { delivery: 'shout', to: 'player' }),
  ],
  'd-bru-ground': [
    l('player', 'I yield. Do not fire.', 'afraid', { to: 'am-officer' }),
    l('am-officer', 'Put it down and stand back from it.', 'neutral', { to: 'player' }),
  ],
  'd-bru-stay': [
    l('bru-sgt', 'Hold here. They will be on us in a moment.', 'afraid', { to: 'player' }),
  ],
  'd-bru-woods': [
    l('bru-sgt', 'The woods! Back through the woods!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-bru-hesitate5': [l('bru-sgt', 'Do not stand there!', 'afraid', { to: 'player' })],
  'd-bru-end': [
    nar(
      'Lieutenant Colonel Breymann is shot as he tries to stop his men from running. The Park Service audio tour says many believe his own men shot him.',
    ),
    l('narrator', 'The light is going. The redoubt is lost.', 'sad'),
  ],
  'd-back': [
    l(
      'sgt-rd',
      'That is the wall. Mind your feet. There are wounded all through here.',
      'exhausted',
      { to: 'player' },
    ),
    nar(
      'The American Battlefield Trust writes that the Americans "now held a position on the British flank as the sun set and darkness covered the ground."',
      ABT_BATTLE,
    ),
  ],
  'd-spare': [
    l('bru-giver', 'I yield. I have no more powder.', 'exhausted', { to: 'player' }),
    l('player', 'Come with me. Keep your hands where I can see them.', 'neutral', {
      to: 'bru-giver',
    }),
    l('bru-giver', 'Thank you.', 'sad', { to: 'player' }),
  ],
  'd-end': [
    nar(
      'The Americans lose about 150 men killed and wounded that day. The British and Germans lose more than 600 killed, wounded or captured, the American Battlefield Trust writes.',
    ),
    nar('Arnold is shot in the leg. Lieutenant Colonel Breymann is dead.'),
    nar(
      'Samuel Woodruff, an American militiaman, remembered "a clear, but cold and frosty, night". The next day he helped bury between twenty and thirty dead grenadiers.',
      WOODRUFF,
    ),
    nar(
      'Fraser dies about eight the next morning. He asked to be buried in the Great Redoubt, and Burgoyne attends the burial at sunset on the 8th. That night the army retreats in a downpour.',
    ),
    nar(
      'On 17 October nearly 6,000 British and German soldiers surrender their arms. The Park Service writes that this "proves America\'s ability to beat a world-class army".',
      NPS_TIMELINE,
    ),
    nar(
      'The Park Service says "about five percent of the American troops here at Saratoga were black men." No page this game opened names one, so none is named.',
      NPS_STATION_C,
    ),
  ],
  'd-allies': [
    nar(
      'Native people were at Saratoga that autumn, on both sides. The Park Service pages this game used say nothing of what any of them did on 7 October, so none appears in the fight.',
    ),
    nar(
      'The Park Service timeline reads, for 20 September: "Galvanized by their losses at the Battle of Oriskany, 150 Oneida and Tuscarora join Gates army at Bemus Heights."',
      NPS_TIMELINE,
    ),
    nar(
      'The Stockbridge, who are Mohican, were already with the army. The timeline says their service as scouts and intelligence gatherers "proves invaluable".',
      NPS_TIMELINE,
    ),
    nar(
      'Station C, the Park Service page on the camp, says the British army was joined by Native people, "including about 150 Fort Hunter Mohawk warriors and their families".',
      NPS_STATION_C,
    ),
    nar(
      'The Oneida Indian Nation, the Oneida Nation of Wisconsin, the Tuscarora Nation, the Stockbridge-Munsee Community and the Mohawk nation, among them the Saint Regis Mohawk Tribe and the Mohawk Council of Kahnawà:ke, are present today.',
    ),
  ],
  'd-behind': [
    nar(
      "The redoubt fell without you. No source mentions a rifleman who held back. Learned's and Morgan's men took it as the light went.",
    ),
  ],
  'd-lowered': [
    nar(
      'You lowered your rifle. The fight went on without your shot, and the British right broke all the same.',
    ),
    nar('No source describes a rifleman who would not fire. Fraser was hit by someone.'),
  ],
};

// ---------------------------------------------------------------------------
// Roles, segments and cards
// ---------------------------------------------------------------------------

const REGION = 'New York';
const REDOUBT_PLACE = 'Breymann redoubt, Saratoga';

/**
 * The player: a composite rifleman of Morgan's corps, fixed male (the corps was a body of men).
 * The 24 balls are a game figure: no source gives a rifleman's count.
 */
const RIFLEMAN: RoleDef = {
  title: "A rifleman of Morgan's corps (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'hunting-shirt',
  loadout: ['long-rifle', 'powder-horn'],
  rounds: 24,
};

/**
 * The Brunswick role. `side: 'hessian'` is the engine's tag for German auxiliaries on the Crown's
 * side (the men are from Brunswick, not Hesse, and every caption and card says Brunswick).
 * `rounds: 0` is deliberate: the segment is a scripted walk and nobody can be hurt by it.
 */
const BRUNSWICK: RoleDef = {
  title: "A soldier of Breymann's detachment (composite)",
  sex: 'male',
  side: 'hessian',
  outfit: 'brunswick-grenadier',
  loadout: ['brunswick-musket', 'cartridge-box', 'bayonet'],
  rounds: 0,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-redoubt',
    role: RIFLEMAN,
    card: card('1777-10-07', 'October 7, 1777, late afternoon', REDOUBT_PLACE, REGION),
    spawn: at(-140, -290, 10),
  },
  {
    id: 'seg-brunswick',
    role: BRUNSWICK,
    card: card('1777-10-07', 'October 7, 1777, near sunset', REDOUBT_PLACE, REGION),
    spawn: at(-62, -436, 180),
  },
  {
    // The script returns to the main role; `switchRole main` would put the player back in the
    // wheat, so the return is this same-role segment at the south wall of the redoubt.
    id: 'seg-back',
    role: RIFLEMAN,
    card: card('1777-10-07', 'October 7, 1777, dusk', REDOUBT_PLACE, REGION),
    spawn: at(-80, -396, 0),
  },
];

// ---------------------------------------------------------------------------
// Map: set #8 Saratoga, one window of 800 x 1150 m (0.92 km2). The woods and the American hill lie
// south-west, the Barber wheatfields south, the Balcarres ridge in the middle and the Breymann
// redoubt in the north. Distances are folded (the real redoubt is farther), the wall is about 60 m
// where the Park Service gives about 300 yards, and every number is a blockout value.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-start', -230, 330, 20),
  box('z-edge', -125, 240, 40, 160),
  box('z-wheat', -10, 235, 140, 210),
  box('z-brit-line', -10, 240, 12, 160),
  circle('z-forage', 45, 240, 20),
  circle('z-hill-redoubt', -90, -330, 25),
  box('z-redoubt', -60, -430, 70, 14),
  circle('z-gap', -118, -428, 12),
  circle('z-tents', -60, -470, 10),
  box('z-woods-back', -60, -545, 200, 60),
  circle('z-redoubt-inside', -60, -455, 22),
  circle('z-wounded-safe', -205, 320, 10),
  circle('z-bru-wounded-safe', -60, -470, 8),
  circle('z-guard', -40, -490, 12),
  circle('z-balcarres', 70, 0, 40),
];

const markers: MarkerDef[] = [
  marker('m-sgt', 'Your sergeant', v(-225, 335)),
  marker('m-mate', 'The wounded rifleman', v(-125, 240)),
  marker('m-brit-line', 'The British line', v(-10, 240)),
  marker('m-wheat-edge', 'The woods edge', v(-125, 240)),
  marker('m-balcarres', 'The Balcarres redoubt', 'z-balcarres', false),
  marker('m-hill-redoubt', 'The hill before the redoubt', v(-90, -330)),
  marker('m-redoubt-front', 'The front of the redoubt', v(-60, -400), false),
  marker('m-redoubt-in', 'Inside the redoubt', v(-60, -455)),
  marker('m-bru-sgt', 'The sergeant of the grenadiers', v(-62, -440)),
  marker('m-bru-comrade', 'The wounded comrade', v(-70, -436)),
  marker('m-bru-giver', 'The Brunswick soldier giving up', v(-52, -470)),
];

const paths: PathDef[] = [
  // The British fall back toward their works, about 250 m.
  path('p-brit-fall', [v(-10, 240), v(30, 120), v(60, 20), v(70, 0)]),
  // Fraser is carried back, about 70 m.
  path('p-fraser', [v(40, 215), v(60, 150)]),
  // Arnold rides to the redoubt, about 110 m.
  path('p-arnold', [v(-150, -320), v(-110, -380), v(-90, -420)]),
  // The Germans flee into the woods behind the redoubt.
  path('p-bru-woods', [v(-60, -470), v(-60, -540)]),
  // The Canadian militia leave their posts.
  path('p-canadians', [v(-130, -440), v(-175, -520)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Actors that belong to the redoubt
// start hidden and come in with `spawnActor` (E-21b). The sergeant of the redoubt is a second
// actor (`sgt-rd`): an actor spawns at one fixed place, and the hill and the redoubt are 600 m
// apart. Nobody here is Native, so no `camp` is set.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'sgt-co',
    name: 'A sergeant of your company',
    character: 'continental-sergeant',
    side: 'patriot',
    spawn: at(-225, 335, 50),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate',
    name: 'A rifleman of your company (composite)',
    character: 'rifleman',
    side: 'patriot',
    spawn: at(-215, 322, 50),
    behavior: 'skirmish:z-edge',
    essential: true,
  },
  {
    id: 'morgan',
    name: 'Col. Daniel Morgan',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-245, 345, 60),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'morgan-daniel',
  },
  {
    id: 'dearborn',
    name: 'Maj. Henry Dearborn',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-215, 270, 50),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'dearborn-henry',
  },
  {
    id: 'fraser',
    name: 'Brig. Simon Fraser',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(40, 215, 270),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'fraser-simon',
  },
  {
    id: 'sgt-rd',
    name: 'A sergeant of your company',
    character: 'continental-sergeant',
    side: 'patriot',
    spawn: at(-135, -295, 10),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'arnold',
    name: 'Maj. Gen. Benedict Arnold',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-150, -320, 0),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'arnold-benedict',
    initial: false,
  },
  {
    id: 'am-officer',
    name: 'An American officer',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-110, -400, 180),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'bru-sgt',
    name: 'A sergeant of the grenadiers',
    character: 'brunswick-grenadier',
    side: 'hessian',
    spawn: at(-66, -442, 180),
    behavior: 'line-hold',
    essential: true,
    initial: false,
  },
  {
    id: 'bru-lt',
    name: 'A lieutenant of the detachment',
    character: 'brunswick-officer',
    side: 'hessian',
    spawn: at(-56, -446, 180),
    behavior: 'line-hold',
    essential: true,
    initial: false,
  },
  {
    id: 'bru-comrade',
    name: 'A comrade of your company (composite)',
    character: 'brunswick-grenadier',
    side: 'hessian',
    spawn: at(-70, -436, 180),
    behavior: 'line-hold',
    essential: true,
    initial: false,
  },
  {
    id: 'bru-giver',
    name: 'A Brunswick soldier giving himself up',
    character: 'brunswick-grenadier',
    side: 'hessian',
    spawn: at(-52, -470, 90),
    behavior: 'surrender',
    essential: true,
    npc: { troop: 'unarmed' },
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 100 for the British probe and about 1 in 40 for the
// American riflemen; the History Notes say so.
// ---------------------------------------------------------------------------

const groups: GroupDef[] = [
  {
    id: 'g-morgan',
    side: 'patriot',
    unit: "Morgan's riflemen (12 shown of about 500)",
    character: 'rifleman',
    loadout: ['long-rifle', 'powder-horn'],
    count: 12,
    formation: 'skirmish',
    countsAsLoss: true,
    spawn: at(-230, 330, 50),
    behavior: 'skirmish:z-edge',
    npc: { troop: 'rifle', fireAt: 110, breakAt: 0.6 },
  },
  {
    id: 'g-dearborn',
    side: 'patriot',
    unit: "Dearborn's light infantry (10 shown)",
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet', 'cartridge-box'],
    count: 10,
    formation: 'line',
    spawn: at(-215, 275, 50),
    behavior: 'line-hold',
    npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 },
  },
  {
    id: 'g-brit-line',
    side: 'british',
    unit: "Balcarres's light infantry (24 shown of the probe's 1,500 to 1,700)",
    character: 'redcoat-light-infantry',
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
    count: 24,
    formation: 'line',
    spawn: at(-10, 240, 270),
    behavior: 'line-hold',
    npc: { troop: 'regular', fireAt: 75, breakAt: 0.35 },
  },
  {
    id: 'g-foragers',
    side: 'british',
    unit: 'Foragers cutting wheat (10 shown)',
    character: 'redcoat-light-infantry',
    count: 10,
    formation: 'crowd',
    spawn: at(45, 240, 90),
    behavior: 'crowd:z-forage',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-brit-guns',
    side: 'british',
    unit: 'The British guns (two of ten shown, six gunners)',
    character: 'redcoat-gunner',
    loadout: ['six-pounder'],
    count: 6,
    formation: 'crowd',
    spawn: at(30, 240, 270),
    behavior: 'idle',
  },
  {
    id: 'g-learned',
    side: 'patriot',
    unit: "Learned's men and the fresh Massachusetts regiments (20 shown)",
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 20,
    formation: 'line',
    spawn: at(-95, -310, 0),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'continental', fireAt: 50, breakAt: 0.7 },
  },
  {
    id: 'g-redoubt',
    side: 'hessian',
    unit: 'The Brunswick garrison (16 shown of about 200: grenadiers, jägers, Loyalists)',
    character: 'brunswick-grenadier',
    loadout: ['brunswick-musket', 'bayonet', 'cartridge-box-36'],
    count: 16,
    formation: 'line',
    spawn: at(-60, -445, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'regular', fireAt: 50, breakAt: 0.4 },
  },
  {
    id: 'g-canadians',
    side: 'british',
    unit: 'Canadian militia posted beside the redoubt (8 shown)',
    character: 'militia-man',
    loadout: ['brown-bess-short'],
    count: 8,
    formation: 'crowd',
    spawn: at(-128, -428, 180),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-bru-guns',
    side: 'hessian',
    unit: "The redoubt's two six-pounders (6 gunners shown)",
    character: 'redcoat-gunner',
    loadout: ['six-pounder'],
    count: 6,
    formation: 'crowd',
    spawn: at(-60, -426, 180),
    behavior: 'gun-drill',
    initial: false,
  },
  {
    id: 'g-seg-bru',
    side: 'hessian',
    unit: 'Your company in the Brunswick segment (16 shown)',
    character: 'brunswick-grenadier',
    loadout: ['brunswick-musket', 'bayonet'],
    count: 16,
    formation: 'line',
    spawn: at(-60, -445, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'regular', fireAt: 50 },
  },
  {
    id: 'g-seg-canadians',
    side: 'british',
    unit: 'The Canadian militia, in the Brunswick segment (8 shown)',
    character: 'militia-man',
    loadout: ['brown-bess-short'],
    count: 8,
    formation: 'crowd',
    spawn: at(-128, -428, 180),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-seg-us',
    side: 'patriot',
    unit: 'The American column, in the Brunswick segment (20 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 20,
    formation: 'line',
    spawn: at(-100, -330, 0),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-us-inside',
    side: 'patriot',
    unit: 'Americans in the redoubt at dusk (8 shown)',
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 8,
    formation: 'crowd',
    spawn: at(-60, -455, 0),
    behavior: 'crowd:z-redoubt-inside',
    initial: false,
  },
  {
    id: 'g-prisoners',
    side: 'hessian',
    unit: 'Brunswick men who have given up (10 shown)',
    character: 'brunswick-grenadier',
    count: 10,
    formation: 'crowd',
    spawn: at(-45, -480, 90),
    behavior: 'surrender:z-guard',
    initial: false,
    npc: { troop: 'unarmed' },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Dialogue for each cutscene runs inside
// its shots (tested). c-end and c-allies run longer than the script's 54 s and 52 s because the
// re-read wording is longer than the first draft.
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(-300, 6, 420), p3(-230, 2, 330), 5),
  shot(p3(300, 60, 600), p3(0, 0, 0), 14, p3(320, 70, 560)),
  shot(p3(-110, 3, 260), p3(20, 1, 240), 14),
  shot(p3(330, 5, 500), p3(335, 3, 520), 13),
  shot(p3(-240, 2, 320), p3(-125, 1, 240), 14),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 0, sound: 'snd-wheat-rustle' }],
  },
  {
    id: 'c-lowered',
    dialogue: 'd-lowered',
    cues: [{ at: 4, sound: 'snd-rifle-crack' }],
    shots: [
      shot(p3(-130, 2, 250), p3(-125, 1.4, 240), 7),
      shot(p3(-110, 4, 235), p3(-10, 1, 240), 7),
    ],
  },
  {
    id: 'c-behind',
    dialogue: 'd-behind',
    shots: [
      shot(p3(-215, 4, 330), p3(-150, 1, 250), 5),
      shot(p3(-200, 6, 335), p3(-90, 2, -330), 5),
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      shot(p3(-90, 8, -300), p3(-60, 2, -450), 15),
      shot(p3(-40, 4, -420), p3(-60, 1, -470), 15),
      shot(p3(60, 10, -300), p3(70, 2, 0), 15),
      shot(p3(120, 14, -100), p3(120, 3, -300), 15),
    ],
  },
  {
    id: 'c-allies',
    dialogue: 'd-allies',
    shots: [
      shot(p3(-60, 5, 250), p3(-10, 1, 240), 15),
      shot(p3(380, 20, 100), p3(420, 0, 0), 15),
      shot(p3(-230, 6, 330), p3(-120, 2, 240), 15),
      shot(p3(-40, 2, 100), p3(-60, 1, -100), 15),
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): five primary, four optional. Objectives are read only while active.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-wheat',
    text: 'Hold the woods edge over the wheat',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-wheat-edge',
    completeWhen: flag('wheat-broken'),
  },
  {
    id: 'o-hill',
    text: 'Reach the hill in front of the redoubt',
    kind: 'primary',
    marker: 'm-hill-redoubt',
    completeWhen: inZone('z-hill-redoubt'),
  },
  {
    id: 'o-assault',
    text: 'Support the attack on the redoubt',
    kind: 'primary',
    marker: 'm-redoubt-front',
    completeWhen: flag('assault-done'),
  },
  {
    id: 'o-brunswick',
    text: 'Stay with the grenadiers until the wall falls',
    kind: 'primary',
    marker: 'm-bru-sgt',
    completeWhen: flag('bru-end'),
  },
  {
    id: 'o-redoubt',
    text: 'Be inside the redoubt when it falls',
    kind: 'primary',
    marker: 'm-redoubt-in',
    completeWhen: all(flag('back-in'), inZone('z-redoubt-inside')),
  },
  {
    id: 'o-wounded',
    text: 'Help a wounded rifleman to the trees',
    kind: 'optional',
    marker: 'm-mate',
    completeWhen: all(flag('mate-carry'), inZone('z-wounded-safe', 'mate')),
    onComplete: [{ do: 'unpair', actor: 'mate' }, setFlag('mate-helped')],
  },
  {
    id: 'o-steady',
    text: 'Make your shots count',
    kind: 'optional',
    completeWhen: { kind: 'stat', stat: 'shotsHit', atLeast: 3 },
  },
  {
    id: 'o-comrade',
    text: 'Help a wounded comrade to the tents',
    kind: 'optional',
    marker: 'm-bru-comrade',
    completeWhen: all(flag('bru-carry'), inZone('z-bru-wounded-safe', 'bru-comrade')),
    onComplete: [{ do: 'unpair', actor: 'bru-comrade' }, setFlag('comrade-helped')],
  },
  {
    id: 'o-spare',
    text: 'Spare a man who is giving up',
    kind: 'optional',
    marker: 'm-bru-giver',
    completeWhen: all(flag('giver-follow'), inZone('z-guard', 'bru-giver')),
    onComplete: [setFlag('soldier-spared')],
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. A what-if is a dark option that ends the mission in a cutscene and carries no grade.
// Nothing here changes M18. Every other option and hesitate result ends with the node's `done`
// flag; the two what-if options set no done flag, because they end the mission (and the done flag
// of N3 starts the assault).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-wheat',
    prompt: 'The British line stands across the wheat. Where do you take your stand?',
    speaker: 'sgt-co',
    options: [
      {
        id: 'edge',
        label: 'Fire from the woods edge',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You fired from the woods edge with Dearborn's bayonets beside you.",
        do: [
          say('d-edge'),
          setFlag('edge-held'),
          behave('g-morgan', 'skirmish:z-edge'),
          setFlag('n1-done'),
          startTimer('t-fight', 6),
        ],
      },
      {
        id: 'open',
        label: 'Move forward into the open wheat',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You went out into the open wheat.',
        do: [say('d-open'), setFlag('in-open'), setFlag('n1-done'), startTimer('t-fight', 6)],
      },
      {
        id: 'hold',
        label: 'Hold back behind the hill',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You held back behind the hill and were ordered forward.',
        do: [say('d-hold'), setFlag('held-back'), setFlag('n1-done'), startTimer('t-fight', 14)],
      },
    ],
    hesitate: {
      summary: 'The sergeant drove you to the edge of the trees.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done'), startTimer('t-fight', 8)],
    },
  },
  {
    id: 'n-fraser',
    prompt: 'An officer on a horse is holding the British line together. Where do you aim?',
    speaker: 'sgt-co',
    options: [
      {
        id: 'line',
        label: 'Aim at the man at the end of the line',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You aimed at the line, and the British right gave way.',
        do: [say('d-fr-line'), setFlag('n2-done'), startTimer('t-fraser', 6)],
      },
      {
        id: 'officer',
        label: 'Aim at the officer on the horse',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You aimed at the officer on the horse. Nobody knows who shot Fraser.',
        do: [say('d-fr-officer'), setFlag('n2-done'), startTimer('t-fraser', 6)],
      },
      {
        id: 'refuse',
        label: 'Lower your rifle and do not fire',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You lowered your rifle.',
        do: [say('d-fr-refuse')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant shouted at you to fire.',
      gradeWeight: -0.25,
      do: [say('d-fr-hesitate'), setFlag('n2-done'), startTimer('t-fraser', 5)],
    },
  },
  {
    id: 'n-redoubt',
    prompt: 'The redoubt is ahead: a log wall, two guns and a gap on the left. What do you do?',
    speaker: 'sgt-rd',
    options: [
      {
        id: 'charge',
        label: 'Join the charge through the gap',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You went through the gap with the sergeant.',
        do: [
          say('d-rd-charge'),
          setFlag('charging'),
          setFlag('n3-done'),
          behave('g-learned', 'line-advance:m-redoubt-front'),
          sound('snd-huzza-assault'),
          startTimer('t-assault', 150),
        ],
      },
      {
        id: 'cover',
        label: 'Give cover fire from the front',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You gave cover fire from the front.',
        do: [
          say('d-rd-cover'),
          setFlag('covering'),
          setFlag('n3-done'),
          behave('g-learned', 'line-advance:m-redoubt-front'),
          startTimer('t-cover', 25),
        ],
      },
      {
        id: 'stay',
        label: 'Stay behind on the hill',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You stayed behind on the hill.',
        do: [say('d-rd-stay')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant carried you on.',
      gradeWeight: -0.25,
      do: [
        say('d-rd-hesitate'),
        setFlag('charging'),
        setFlag('n3-done'),
        behave('g-learned', 'line-advance:m-redoubt-front'),
        sound('snd-huzza-assault'),
        startTimer('t-assault', 150),
      ],
    },
  },
  {
    id: 'n-line',
    prompt:
      'The first volley is fired, and your lieutenant sends the men back to reload. What do you do?',
    speaker: 'bru-lt',
    options: [
      {
        id: 'tents',
        label: 'Go to the tents with the others and reload',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You went to the tents with the others to reload.',
        do: [
          say('d-bru-tents'),
          setFlag('bru-tents'),
          setFlag('n4-done'),
          startTimer('t-cabins', 6),
        ],
      },
      {
        id: 'wall',
        label: 'Hold the wall with the grenadiers',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You held the wall with the grenadiers.',
        do: [say('d-bru-hold'), setFlag('bru-wall'), setFlag('n4-done'), startTimer('t-cabins', 6)],
      },
      {
        id: 'rear',
        label: 'Slip away toward the rear',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You tried to slip away and were turned back.',
        do: [
          say('d-bru-rear'),
          setFlag('bru-slip'),
          setFlag('n4-done'),
          startTimer('t-cabins', 10),
        ],
      },
    ],
    hesitate: {
      summary: 'You stood at the wall.',
      gradeWeight: -0.25,
      do: [
        say('d-bru-hesitate'),
        setFlag('bru-wall'),
        setFlag('n4-done'),
        startTimer('t-cabins', 6),
      ],
    },
  },
  {
    id: 'n-demand',
    prompt:
      'The Canadians are driven out, and an American officer calls on you to lay down your arms. What do you do?',
    speaker: 'am-officer',
    options: [
      {
        id: 'ground',
        label: 'Put down your musket and yield',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You put down your musket and yielded.',
        do: [
          say('d-bru-ground'),
          setFlag('bru-grounded'),
          setFlag('n5-done'),
          startTimer('t-bru-end', 8),
        ],
      },
      {
        id: 'stay',
        label: 'Stay at the wall',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stayed at the wall.',
        do: [
          say('d-bru-stay'),
          setFlag('bru-stayed'),
          setFlag('n5-done'),
          startTimer('t-bru-end', 8),
        ],
      },
      {
        id: 'woods',
        label: 'Go out through the woods behind the redoubt',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You went out through the woods behind the redoubt.',
        do: [
          say('d-bru-woods'),
          setFlag('bru-fled'),
          setFlag('n5-done'),
          behave('g-seg-bru', 'retreat:p-bru-woods'),
          startTimer('t-bru-end', 10),
        ],
      },
    ],
    hesitate: {
      summary: 'You stood at the wall until the Americans came over it.',
      gradeWeight: -0.25,
      do: [
        say('d-bru-hesitate5'),
        setFlag('bru-stayed'),
        setFlag('n5-done'),
        startTimer('t-bru-end', 8),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card or role switch is a hold, so the actions
// after it wait for it to end. Alertness (ADR 0020 decision 7): 2 at the start and in the
// Brunswick segment (volleys are salutes fired high), 3 from the fight, 1 at dusk. The player's
// weapon is locked below alertness 3, so nobody fires until the fight begins. Scripted deaths and
// wounds are `casualty` actions and never count toward `losses`.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // The two what-if endings that follow a spoken answer (refusing Fraser, staying behind the redoubt)
  // start their cutscene when that answer has been heard, so the two sets of captions do not stack.
  {
    id: 'tr-end-lowered',
    when: done('d-fr-refuse'),
    do: [cutscene('c-lowered'), end('o-wi-lowered')],
  },
  { id: 'tr-end-behind', when: done('d-rd-stay'), do: [cutscene('c-behind'), end('o-wi-behind')] },
  // --- Beat 1: the wheat ---
  {
    id: 'tr-start',
    when: objective('o-wheat', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(2),
      { do: 'weaponLock', fireBelowAlertness: 3 },
      env(1, 14.5),
      show('m-sgt'),
      sound('snd-wheat-rustle', 'z-forage'),
      objectiveOn('o-steady'),
      say('d-hill'),
    ],
  },
  { id: 'tr-n1', when: done('d-hill'), do: [hide('m-sgt'), startChoice('n-wheat')] },
  {
    id: 'tr-fight',
    when: timer('t-fight'),
    do: [
      checkpoint('cp-edge'),
      alertness(3),
      say('d-wheat'),
      behave('g-foragers', 'flee:m-balcarres'),
      startTimer('t-forage', 12),
      startTimer('t-mate', 25),
      startTimer('t-wheat-max', 90),
      sound('snd-guns-balcarres'),
      sound('snd-rifle-crack', 'z-edge'),
      // E-19: the two British guns in the wheat open on the woods (they limber up at `tr-break`).
      behave('g-brit-guns', 'gun-drill'),
    ],
  },
  { id: 'tr-forage-gone', when: timer('t-forage'), do: [despawn('g-foragers')] },
  {
    id: 'tr-mate-hit',
    when: timer('t-mate'),
    do: [casualty('mate', 'wounded'), objectiveOn('o-wounded'), show('m-mate'), say('d-wounded')],
  },
  {
    id: 'tr-mate-carry',
    when: interact('mate'),
    do: [
      setFlag('mate-carry'),
      { do: 'pair', kind: 'assist', actor: 'mate', with: ['player'] },
      hide('m-mate'),
    ],
  },
  {
    id: 'tr-break',
    when: any(
      { kind: 'groupDefeated', group: 'g-brit-line', fraction: 0.35 },
      timer('t-wheat-max'),
    ),
    do: [
      setFlag('wheat-broken'),
      casualty('g-brit-line', 'dead', 5),
      casualty('g-brit-line', 'wounded', 6),
      behave('g-brit-line', 'retreat:p-brit-fall'),
      behave('g-dearborn', 'charge-bayonet:m-brit-line'),
      behave('g-brit-guns', 'flee:m-balcarres'),
      env(3, 15.5),
      say('d-break'),
    ],
  },
  { id: 'tr-n2', when: done('d-break'), do: [startChoice('n-fraser')] },
  {
    id: 'tr-fraser',
    when: timer('t-fraser'),
    do: [
      casualty('fraser', 'wounded'),
      behave('fraser', 'retreat:p-fraser'),
      sound('snd-shot-distant'),
      say('d-fraser'),
      startTimer('t-cut', 4),
    ],
  },
  // --- The time cut, then Beat 2: the redoubt ---
  {
    id: 'tr-cut',
    when: all(timer('t-cut'), done('d-fraser')),
    do: [
      { do: 'unpair', actor: 'mate' },
      despawn('g-brit-line'),
      despawn('g-brit-guns'),
      despawn('g-dearborn'),
      despawn('g-morgan'),
      despawnActor('sgt-co'),
      despawnActor('mate'),
      despawnActor('morgan'),
      despawnActor('dearborn'),
      despawnActor('fraser'),
      spawn('g-learned'),
      spawn('g-redoubt'),
      spawn('g-canadians'),
      spawn('g-bru-guns'),
      spawnActor('sgt-rd'),
      spawnActor('arnold'),
      spawnActor('am-officer'),
      switchRole('seg-redoubt'),
      env(3, 17),
      checkpoint('cp-cut'),
      objectiveOn('o-hill'),
      say('d-cut'),
      startTimer('t-approach', 32),
    ],
  },
  {
    id: 'tr-approach',
    when: timer('t-approach'),
    do: [alertness(3), say('d-approach')],
  },
  {
    id: 'tr-n3',
    when: all(done('d-approach'), inZone('z-hill-redoubt')),
    do: [startChoice('n-redoubt')],
  },
  {
    id: 'tr-assault',
    when: flag('n3-done'),
    do: [
      checkpoint('cp-assault'),
      say('d-assault'),
      sound('snd-guns-percy', 'z-redoubt'),
      behave('g-canadians', 'retreat:p-canadians'),
      behave('arnold', 'column-march:p-arnold'),
      casualty('g-redoubt', 'dead', 3),
      casualty('g-redoubt', 'wounded', 5),
      objectiveOn('o-assault'),
    ],
  },
  {
    id: 'tr-assault-charge',
    when: all(flag('charging'), inZone('z-redoubt')),
    do: [setFlag('assault-done')],
  },
  {
    // The wall is about 160 m away and the walk takes under two minutes; the timer only keeps a
    // player who stops on the way from holding the mission.
    id: 'tr-assault-late',
    when: all(flag('charging'), timer('t-assault')),
    do: [setFlag('assault-done')],
  },
  {
    id: 'tr-assault-cover',
    when: all(flag('covering'), timer('t-cover')),
    do: [setFlag('assault-done')],
  },
  // --- Beat 3: the Brunswick segment (a rewind to the same assault) ---
  {
    id: 'tr-bru-seg',
    when: flag('assault-done'),
    do: [
      despawn('g-redoubt'),
      despawn('g-learned'),
      despawn('g-canadians'),
      despawn('g-bru-guns'),
      despawnActor('arnold'),
      behave('sgt-rd', 'goto:m-redoubt-in'),
      spawn('g-seg-bru'),
      spawn('g-seg-us'),
      spawn('g-seg-canadians'),
      spawnActor('bru-sgt'),
      spawnActor('bru-lt'),
      spawnActor('bru-comrade'),
      alertness(2),
      setFlag('seg-brunswick'),
      switchRole('seg-brunswick'),
      env(2, 17.2),
      checkpoint('cp-bru'),
      objectiveOn('o-brunswick'),
      startTimer('t-bru-start', 1),
    ],
  },
  { id: 'tr-bru-start', when: timer('t-bru-start'), do: [say('d-bru-card')] },
  {
    id: 'tr-bru-comrade',
    when: done('d-bru-card'),
    do: [
      casualty('bru-comrade', 'wounded'),
      objectiveOn('o-comrade'),
      show('m-bru-comrade'),
      say('d-bru-comrade'),
      startTimer('t-bru-volley', 20),
    ],
  },
  {
    id: 'tr-bru-carry',
    when: interact('bru-comrade'),
    do: [
      setFlag('bru-carry'),
      { do: 'pair', kind: 'assist', actor: 'bru-comrade', with: ['player'] },
      hide('m-bru-comrade'),
    ],
  },
  {
    id: 'tr-bru-volley',
    when: timer('t-bru-volley'),
    do: [
      sound('snd-volley-regulars'),
      behave('g-seg-us', 'line-advance:m-redoubt-front'),
      say('d-bru-reload'),
    ],
  },
  { id: 'tr-n4', when: done('d-bru-reload'), do: [startChoice('n-line')] },
  {
    id: 'tr-bru-cabins',
    when: timer('t-cabins'),
    do: [say('d-bru-cabins'), behave('g-seg-canadians', 'retreat:p-canadians')],
  },
  { id: 'tr-n5', when: done('d-bru-cabins'), do: [startChoice('n-demand')] },
  {
    id: 'tr-bru-end',
    when: timer('t-bru-end'),
    do: [setFlag('bru-end'), say('d-bru-end'), startTimer('t-back', 13)],
  },
  // --- Beat 4: inside the redoubt at dusk ---
  {
    id: 'tr-back',
    when: all(timer('t-back'), done('d-bru-end')),
    do: [
      setFlag('seg-brunswick', false),
      { do: 'unpair', actor: 'bru-comrade' },
      despawn('g-seg-bru'),
      despawn('g-seg-us'),
      despawn('g-seg-canadians'),
      despawnActor('bru-sgt'),
      despawnActor('bru-lt'),
      despawnActor('bru-comrade'),
      spawn('g-us-inside'),
      spawn('g-prisoners'),
      spawnActor('bru-giver'),
      alertness(1),
      setFlag('back-in'),
      switchRole('seg-back'),
      env(3, 17.4),
      checkpoint('cp-back'),
      objectiveOn('o-redoubt'),
      say('d-back'),
      startTimer('t-giver', 14),
    ],
  },
  {
    id: 'tr-giver',
    when: timer('t-giver'),
    do: [objectiveOn('o-spare'), show('m-bru-giver'), say('d-spare')],
  },
  {
    id: 'tr-giver-follow',
    when: interact('bru-giver'),
    do: [setFlag('giver-follow'), behave('bru-giver', 'follow:player'), hide('m-bru-giver')],
  },
  {
    id: 'tr-giver-safe',
    when: all(flag('giver-follow'), inZone('z-guard', 'bru-giver')),
    do: [behave('bru-giver', 'surrender')],
  },
  { id: 'tr-linger', when: done('d-spare'), do: [startTimer('t-linger', 20)] },
  // --- The close and the Native card ---
  {
    id: 'tr-end',
    when: all(objective('o-redoubt', 'complete'), timer('t-linger')),
    do: [env(3, 18), cutscene('c-end'), cutscene('c-allies'), end('o-pass-redoubt')],
  },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` stay within the 200-word card
// cap, with the honest limits in their own block. Every figure is given with the source that
// gives it. No nation reviewed this mission, and no text here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 7 October 1777 General Burgoyne sent 1,500 to 1,700 men and ten guns to look at the American left. Morgan's riflemen and Dearborn's light infantry struck them in the Barber wheatfields, and Brigadier Simon Fraser was mortally wounded. By five o'clock the British column had lost eight guns and more than 400 men. The Americans then took the Breymann redoubt, held by about 200 men. Arnold was shot in the leg, and Breymann was killed. The British and Germans lost more than 600 men, the Americans about 150. Native people were at Saratoga on both sides; the Park Service pages used do not say what any did that day. The Oneida Indian Nation, the Oneida Nation of Wisconsin, the Tuscarora Nation, the Stockbridge-Munsee Community and the Mohawk nation are present today.";

const DRAMATIZED: string[] = [
  'The rifleman, his sergeant and comrade, the Brunswick soldier, the American officer at the gap and their lines are invented.',
  "Gates, Morgan, Dearborn, Fraser, Arnold and Breymann say nothing in play. Wilkinson's and Arnold's words are as the Park Service prints them.",
  "No Native person appears in the fight. The distances are folded, and the wall, cabins and weather are the game's.",
];

const LIMITS: string[] = [
  'Strength of the probe. The American Battlefield Trust says 1,500 men moved out under Fraser; the Park Service audio tour says "Over 1700 officers and men, including General Burgoyne himself", with ten cannon served by 107 artillerymen. The captions give the range, and the card gives 1,500 to 1,700.',
  'The hour. The Trust says the battle began "a little after 2 p.m."; the audio tour says the American attack opened "between 2:30 and 3:30 PM". The title card says mid-afternoon. The times of the redoubt assault and of Arnold\'s wound are in no page this mission re-read; the cards say late afternoon, near sunset and dusk, and the Trust\'s "as the sun set and darkness covered the ground" is the one anchor.',
  'Distances are folded. The Park Service says the Balcarres redoubt lies "a little more than 500 yards" from the Breymann redoubt, and the crop keeps about that. The game folds the rest of the distance from the wheatfields to the redoubts so that both fit one crop.',
  'The Breymann wall. The Park Service says it was "about 300 yards long", mounted two six-pounders and had "no earth packed against the outside". The game builds a wall of about 60 m so the assault fits a 0.92 square kilometre crop. Cabins, tents and the exact gap are the game\'s.',
  "Wilkinson's words and Gates's answer. The Park Service audio tour prints them as Wilkinson reporting to Gates and names no original. They read as a later recollection; the captions say only that the tour has Wilkinson say them. Wilkinson's published memoirs, which are the usual source, were not opened.",
  'Arnold\'s "Fun with them". The Park Service battle page prints it ("it is Late in the Day but Let me have men & we will have some Fun with them Before Sun Set") as Arnold asking Gates to lead a reinforcement, and names no source for the words.',
  'Arnold\'s status that day. The Park Service person page says "Arnold was relieved of command" and that he rode to the field "against Gates\' orders". The audio tour says he "had no command, and was confined to camp due to an altercation with his commander, General Gates". The battle page has him return to camp, update Gates and ask to lead a reinforcement, and does not say he was refused. The pages do not agree, so the game gives all three and Arnold speaks no line. Arnold later turned traitor; the Park Service\'s page says his name became "synonymous with the word \'traitor\' in the United States".',
  'Fraser\'s wound. The Trust says he was hit "in the stomach"; Woodruff wrote that he "received a rifle shot through his body" and that it was "supposed to be from one of Colonel Morgan\'s sharpshooters". The game shows a stagger and a fall at a distance of about 130 m, which is its own staging.',
  'Who shot Fraser. The Trust says a rifleman "often identified as Timothy Murphy" fired. The Journal of the American Revolution says the name first appears in print in 1845 (Simms), that Morgan\'s order that Fraser "should die" comes from an 1820 visitor\'s second-hand account in Stone\'s later book, and that Stone\'s claim that the account names Murphy is wrong. The narrator names no shooter and Murphy is not placed.',
  'Where Fraser died. Woodruff says "the Smith house", then Burgoyne\'s headquarters; the audio tour says a small house occupied by Madame von Riedesel. The game places neither. His burial in the Great Redoubt at sunset on 8 October, at his own request, is from the audio tour.',
  'How Breymann died. The audio tour says he was shot "many believe by his own men" as he tried to stop them fleeing; the Trust says he was killed by his own men "after he had killed four of them who were attempting to retreat"; Lowell says "the lieutenant-colonel was shot dead"; the Park Service battle page says only that he was killed. The game tells it and does not show it.',
  'The garrison. The Park Service says "only 200 Brunswick grenadiers, jaegers, and Loyalists" held the redoubt; Lowell says "Breymann and his two hundred men", with 300 of his corps out on the reconnaissance. The Park Service says the Canadians "were soon driven from their posts". The game places 16 Brunswick men, 8 Canadian militia and two guns. That the Brunswick men were hired out by their prince is the usual account; no page opened for this mission says so in words, so no caption does.',
  "Dress. No page opened for this mission describes the Brunswick dress, the Canadian militia's dress or what Morgan's riflemen wore at Saratoga. The game uses plain blue coats for the Brunswick men, a militia body for the Canadians and hunting shirts for the riflemen.",
  'Black soldiers at Saratoga. Station C says "about five percent of the American troops here at Saratoga were black men". No page this mission opened names one or gives a unit, so none is named and none is placed in Morgan\'s corps by claim. The art pool request keeps that proportion in the American groups.',
  'Native people at Saratoga. This card is limited to the Park Service. Its timeline says 150 Oneida and Tuscarora joined Gates on 20 September and that the Stockbridge (Mohican) were already with the army; Station C says the British army had about 150 Fort Hunter Mohawk warriors and their families. No page opened says what any of them did on 7 October, so no deed is scripted and no Native figure appears in play. The card claims no descent from the Fort Hunter group for any present-day community.',
  'The Seven Nations of Canada. Station C also says "dozens of Iroquois and Algonquin warriors from the Seven Nations of Canada" were with Burgoyne, and names neither those nations nor their present-day communities, so the sentence is not on the card. A Saratoga brochure, which this mission could not read itself, is said to give a larger figure for the Native force; it is not used.',
  'Weather. No page opened describes the sky on the 7th. The game uses a clear afternoon; Woodruff calls the night after "clear, but cold and frosty". The downpour belongs to the night of the 8th.',
  "Freeman's Farm. The Park Service timeline gives about 580 British and about 320 American casualties on 19 September. Other pages give other figures, which were not re-read.",
  'Losses on 7 October. The Trust says Burgoyne lost "more than 600 men killed, wounded, or captured" and Gates "about 150 men killed and wounded"; the Park Service battle page says "over 630" and "about 150"; the timeline says about 600 and about 150. The card says more than 600 and about 150. By five o\'clock the first column alone had lost eight guns and "more than 400 casualties" (audio tour).',
  "The rifle. The game reload is 32 seconds, which is the game's own pace. The Park Service lesson, read in an earlier session and not re-read, puts a rifleman's load at about a minute.",
  'The surrender of 17 October. The timeline says "nearly 6000"; other pages give about 5,800 and were not re-read.',
  "Scale and compression. The game shows about 60 men at a time, not 1,500 or more, folds the distances, and fits a fight of about three hours into about thirteen minutes. The Brunswick segment is a rewind to the same assault, and it takes place at the redoubt because that is where the Park Service puts Breymann's detachment.",
];

const NATION_SITES: SourceRef[] = [
  {
    title:
      "Stockbridge-Munsee Community, tribal history timeline (the Community's own publication; named in the closing line, no history taken from it)",
    url: 'https://mohican-nsn.gov/tribal-history-timeline/',
  },
  {
    title:
      "Oneida Indian Nation, official website (the Nation's own site; named in the closing line, no history taken from it)",
    url: 'https://www.oneidaindiannation.org',
  },
  {
    title:
      "Oneida Nation of Wisconsin, official website (the Nation's own site; named in the closing line, no history taken from it)",
    url: 'https://oneida-nsn.gov',
  },
  {
    title:
      "Tuscarora Nation, official website (the Nation's own site; named in the closing line, no history taken from it)",
    url: 'https://tuscaroranation.org',
  },
  {
    title:
      "Saint Regis Mohawk Tribe, official website (the Tribe's own site; named in the closing line, no history taken from it)",
    url: 'https://www.srmt-nsn.gov',
  },
  {
    title:
      "Mohawk Council of Kahnawà:ke, official website (the Council's own site; named in the closing line, no history taken from it)",
    url: 'https://www.kahnawake.com',
  },
];

const SOURCES: SourceRef[] = [
  NPS_TIMELINE,
  NPS_STATION_C,
  NPS_BATTLE,
  NPS_AUDIO,
  NPS_TOUR7,
  NPS_ARNOLD,
  NPS_LESSON,
  ABT_BATTLE,
  WOODRUFF,
  JAR_MURPHY,
  LOWELL,
  ...NATION_SITES,
];

export const M17: MissionDef = {
  schemaVersion: 3,
  id: 'a5-bemis-heights',
  act: 5,
  order: 17,
  title: 'Bemis Heights',
  date: { start: '1777-10-07', label: 'October 7, 1777, mid-afternoon' },
  place: { name: 'Barber wheatfields, Saratoga', region: REGION },
  role: RIFLEMAN,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-08-saratoga',
    terrain: 'set-08-saratoga-m1',
    sizeMeters: [800, 1150],
    spawn: at(-230, 330, 50),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 14.5, weather: 'clear', season: 'autumn' },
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
      when: all({ kind: 'playerDead' }, { kind: 'not', of: flag('seg-brunswick') }),
      outcome: 'o-fail-killed',
      message: 'You fell at Bemis Heights. About 150 Americans were killed or wounded that day.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The hill, the company in the trees' },
    { id: 'cp-edge', label: 'The woods edge, the line across the wheat' },
    { id: 'cp-cut', label: 'The hill in front of the redoubt, late afternoon' },
    { id: 'cp-assault', label: 'The hill, before the assault' },
    { id: 'cp-bru', label: 'The log wall, before the first volley' },
    { id: 'cp-back', label: 'The redoubt at dusk' },
  ],
  outcomes: [
    {
      id: 'o-pass-redoubt',
      kind: 'pass',
      title: 'The Redoubt Taken',
      summary:
        'You held the woods edge over the Barber wheat, went on to the Breymann redoubt, and stood inside it at dusk. The British and Germans lost more than 600 men that day, the Americans about 150.',
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed at Bemis Heights',
      summary: 'You fell at Bemis Heights. About 150 Americans were killed or wounded that day.',
    },
    {
      id: 'o-wi-behind',
      kind: 'whatif',
      title: 'Behind the Hill',
      summary:
        'You stayed behind on the hill. No source describes a rifleman who held back, and the redoubt fell without you.',
    },
    {
      id: 'o-wi-lowered',
      kind: 'whatif',
      title: 'The Rifle Lowered',
      summary:
        'You lowered your rifle. No source describes a rifleman who would not fire, and the British right broke all the same.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 25 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 25 },
      { metric: 'accuracy', weight: 15 },
      { metric: 'casualties', weight: 15, maxLosses: 3 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened: WHAT_HAPPENED,
    dramatized: DRAMATIZED,
    limits: [
      ...LIMITS,
      'What "historical" means at the officer on the horse. No source records which man any one rifleman aimed at when Fraser fell, so the option marked historical there, aiming at the officer on the horse, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
