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
 * M16, Oriskany (6 August 1777, the ravine near Oriska, Mohawk Valley). Source of truth for the
 * beats, numbers and wording is docs/missions/m16-oriskany.md; the dialogue ids below (d-camp,
 * d-sweep-1 ...) are the script's ids, and the data notes and deviations are in its section 17.
 * Rulings: docs/decisions/0019 (D-40: Old Smoke and Cornplanter are named NPCs with no lines),
 * 0020 (decision 10, `camp` on every Native actor, group and role), 0021 and 0022 (neutral
 * wording; Native content from published sources only), 0023 (captions with `to`), 0012 (S-28
 * segment holds, S-50 crop ids).
 *
 * One map (set #3 frontier kit, 1,000 x 800 m = 0.8 km2) and two short Oneida segments entered
 * with `switchRole` (the sweep and the word for Willett). Coordinates are map-local metres,
 * origin at the crop centre, +x east, +z south (-z north), heading 0 = north, clockwise. Every
 * position is a blockout value until the national historic landmark form and the state site
 * plan are read.
 *
 * Native people (tier A, the whole mission). No Native person speaks: no caption has a Native
 * speaker, and the two Oneida roles, Han Yerry, Tyonajanegen, Old Smoke and Cornplanter have no
 * line. Where a source records an act, the narrator tells it, attributed. Han Yerry and
 * Tyonajanegen carry only the acts the sources give; Old Smoke and Cornplanter are placed in
 * cover with their group, with no scripted deed, no casualty and no kill count (their position
 * is the game's and the History Notes say so). The Crown-side Seneca and Mohawk groups and the
 * Oneida fight under the same troop tuning and the same scripted-loss rule. No nation's self-name
 * appears, no caption says a nation reviewed anything, and no paint, feather, regalia, drum,
 * whoop or Native music is named.
 *
 * Engine notes (ADR 0020 and E-21b exist and are used): the militia circle is a `ring` group,
 * Old Smoke, Cornplanter, Han Yerry and Tyonajanegen are hidden actors brought in with
 * `spawnActor`, and the coat ruse is `holdFire` on the turncoat group. Still open: a mount
 * killed under its rider (Herkimer starts on foot and the narrator tells the horse), the
 * same-stage segment world freeze and thaw, and the creek-and-rim terrain window.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M16 would unlock after M15 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m16.test.ts.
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
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const holdFire = (target: string, on: boolean): Action => ({ do: 'holdFire', target, on });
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
// (2026-12-09): the Park Service lesson (the PDF text read from the file), the Park Service
// garrison page, both Oneida Indian Nation pages, the Oneida Nation of Wisconsin note (the PDF
// text read from the file), the Park Service Oneida article, Tyonajanegen and British Allied
// Forces pages, the Dictionary of Canadian Biography entry, the Onondaga Nation chronology and
// the American Battlefield Trust Oriskany page. The Oneida Indian Nation quotations come from two
// different pages of the Nation's site and each caption names its own page.
// ---------------------------------------------------------------------------

const NPS_LESSON: SourceRef = {
  title:
    'National Park Service, Teaching with Historic Places, The Battle of Oriskany: "Blood Shed a Stream Running Down"',
  url: 'https://www.nps.gov/teachers/classrooms/upload/TwHP-Lessons_79oriskany.pdf',
};
const NPS_ALLIED: SourceRef = {
  title: 'National Park Service, Siege 1777: The British Allied Forces',
  url: 'https://www.nps.gov/fost/blogs/siege-1777-the-british-allied-forces.htm',
};
const NPS_GARRISON: SourceRef = {
  title: 'National Park Service, Siege 1777: The Garrison of Fort Schuyler',
  url: 'https://www.nps.gov/articles/000/siege-1777-the-garrison-of-fort-schuyler.htm',
};
const NPS_ORISKA: SourceRef = {
  title: 'National Park Service, The Battle at Oriska',
  url: 'https://www.nps.gov/articles/000/the-battle-at-oriska.htm',
};
const NPS_ONEIDA: SourceRef = {
  title: 'National Park Service, The Oneida Nation in the American Revolution',
  url: 'https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm',
};
const NPS_SIX_NATIONS: SourceRef = {
  title: 'National Park Service, The Six Nations Confederacy during the American Revolution',
  url: 'https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm',
};
const NPS_TYONAJANEGEN: SourceRef = {
  title: 'National Park Service, Tyonajanegan or Two Kettles Together',
  url: 'https://www.nps.gov/people/tyonajanegan-or-two-kettles-together.htm',
};
const NPS_HAN_YERRY: SourceRef = {
  title: 'National Park Service, Tewahangarahken (Han Yerry Doxtader)',
  url: 'https://www.nps.gov/people/tewahangarahken-han-yerry-doxtader.htm',
};
const NPS_BRANT: SourceRef = {
  title: 'National Park Service, Thayendanegea (Joseph Brant)',
  url: 'https://www.nps.gov/people/joseph-brant-thayendanegea.htm',
};
const NPS_BLACKSNAKE: SourceRef = {
  title: 'National Park Service, Thaonawyuthe (Governor Blacksnake)',
  url: 'https://www.nps.gov/people/thaonawyuthe.htm',
};
const NPS_HERKIMER: SourceRef = {
  title: 'National Park Service, Nicholas Herkimer',
  url: 'https://www.nps.gov/people/nicholas-herkimer.htm',
};
const NPS_BUTLER: SourceRef = {
  title: 'National Park Service, John Butler',
  url: 'https://www.nps.gov/people/john-butler.htm',
};
const OIN_ORISKANY: SourceRef = {
  title:
    "Oneida Indian Nation, The Oriskany Battle of Oneida Hanyery and Mohawk Joseph Brant (the Nation's own page)",
  url: 'https://www.oneidaindiannation.org/the-oriskany-battle-of-oneida-hanyery-and-mohawk-joseph-brant',
};
const OIN_BIRTH: SourceRef = {
  title: "Oneida Indian Nation, Oneidas and the Birth of the U.S. (the Nation's own page)",
  url: 'https://www.oneidaindiannation.org/oneidas-and-the-birth-of-the-u-s',
};
const ONW_NOTE: SourceRef = {
  title:
    "Oneida Nation of Wisconsin, The Weekly Historical Note: The Battle at Oriskany, Nicolas Reynolds, 10 August 2009 (the Nation's own publication)",
  url: 'https://oneida-nsn.gov/wp-content/uploads/2016/04/12.1-09.08.10-The-Battle-at-Oriskany.pdf',
};
const ONONDAGA_CHRONOLOGY: SourceRef = {
  title:
    "Onondaga Nation, A Chronology of Major Events Affecting the Onondagas Before and After the American Revolution, 1763 to 1832 (the Nation's own page)",
  url: 'https://www.onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/',
};
const ABT_ORISKANY: SourceRef = {
  title: 'American Battlefield Trust, Oriskany Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/oriskany',
};
const JAR_LONGHOUSE: SourceRef = {
  title:
    'Journal of the American Revolution, Longhouse Lost: The Battle of Oriskany and the Iroquois Civil War',
  url: 'https://allthingsliberty.com/2020/07/longhouse-lost-the-battle-of-oriskany-and-the-iroquois-civil-war/',
};
const DCB_OLD_SMOKE: SourceRef = {
  title: 'Dictionary of Canadian Biography, Kaienkwaahton (Sayenqueraghta) (Old Smoke)',
  url: 'https://www.biographi.ca/en/bio/kaienkwaahton_4E.html',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the
// listener (ADR 0023). Durations are the engine's own formula, so no line sets durationMs. Every
// line a composite speaks (the company officer, the junior officer, the two neighbors) is
// invented, and the History Notes say so. Herkimer's lines restate what the sources say he did
// or said. The number of Native speakers is zero.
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
      '6 August 1777. Fort Stanwix, which the Americans now call Fort Schuyler, has been under siege since 3 August by a British, Loyalist and Native force.',
    ),
    nar(
      'About 800 Tryon County militia are marching to relieve it, many of them German-speaking farmers. A party of Oneida marches with them.',
    ),
    nar(
      'General Nicholas Herkimer was told to move when three cannon shots sounded from the fort. None came.',
    ),
    nar(
      'The evening before, Molly Brant, a Mohawk woman, sent word to Colonel St. Leger that the militia was ten to twelve miles away.',
    ),
    nar(
      'Here Haudenosaunee will fight Haudenosaunee, and neighbors in the Mohawk Valley will fight each other.',
    ),
  ],
  'd-camp': [
    l(
      'neighbour-1',
      'The general says we wait for three guns. The fort is six miles off, and I hear no guns.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'officer-junior',
      'General, the men are saying you are a Tory. Every hour we sit here, the fort is nearer its end.',
      'angry',
      { to: 'herkimer' },
    ),
    l('herkimer', 'I was told to move when the three guns sound.', 'neutral', {
      to: 'officer-junior',
    }),
    nar('Pressed by his officers, Herkimer gives way, and the column forms to march.'),
  ],
  'd-n1-wait': [
    l(
      'officer-company',
      'You say wait, as the general did. He is called a Tory for it.',
      'neutral',
      {
        to: 'player',
      },
    ),
  ],
  'd-n1-march': [
    l(
      'officer-company',
      'March, then. I would sooner be on the road than argue about it.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n1-scouts': [
    l(
      'officer-company',
      'The Oneida are going out ahead already, and along both sides. I will keep the wagons close behind them.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-n1-hesitate': [nar('You say nothing. The column marches.')],
  'd-s1': [
    nar(
      'The Oneida Nation of Wisconsin writes that "many Oneida Warriors had decided to show their support for the Colonial Army as independents."',
      ONW_NOTE,
    ),
    nar('The Oneida Indian Nation writes: "The Oneidas chose the colonists."', OIN_BIRTH),
    nar(
      'It says the Oneida Indian Nation served the American cause "with fidelity, effectiveness, and at terrible cost."',
      OIN_ORISKANY,
    ),
    nar('You are an Oneida of Oriska. A small party will go out ahead of the column.'),
  ],
  'd-n4-ahead': [
    nar(
      'The Oneida went out ahead of the column and to its sides. The National Park Service lesson says so.',
    ),
  ],
  'd-n4-report': [
    nar(
      'You will go out with the party, then come back to the militia officers. No source says a scout did more than report what was found.',
    ),
  ],
  'd-n4-wagons': [nar('You stay with the wagons. The rest of the party goes out without you.')],
  'd-n4-hesitate': [nar('You hesitate, and the party moves off. You go with them.')],
  'd-sweep-1': [nar('The road ahead is empty.')],
  'd-sweep-2': [nar('The north side of the road is quiet.')],
  'd-sweep-3': [nar('So is the south side.')],
  'd-sweep-4': [
    nar('The Park Service lesson says the Oneida scouts "detected no enemy."', NPS_LESSON),
  ],
  'd-sweep-5': [
    nar("The scouts' report to the officers is that they found no enemy."),
    l('officer-company', 'Quiet, then. The column goes down.', 'neutral', { to: 'player' }),
  ],
  'd-ravine': [
    nar(
      'The old military road drops into a ravine, crosses a marshy creek on a log road and climbs out the far side.',
    ),
    l('officer-company', 'Wagons close up. Keep the files together.', 'neutral', {
      to: 'player',
    }),
    l('neighbour-1', 'Thick wood all down the slope. I cannot see ten paces.', 'neutral', {
      to: 'player',
    }),
    nar(
      'About 600 men are in the ravine, with 15 wagons behind them. The rear guard of about 200 is still outside it.',
    ),
  ],
  'd-ambush': [
    nar(
      'Loyalists block the road. Native fighters, mostly Mohawk and Seneca, hold its sides and the rear.',
    ),
    nar(
      'Sir John Johnson commands the force. Old Smoke and Cornplanter, two Seneca war captains, have been elected leaders of its Native fighters.',
      NPS_ALLIED,
    ),
    nar('Joseph Brant, a Mohawk captain, takes part. The sources differ on what he did.'),
    nar(
      'Shots begin early, before the rear guard has entered the ravine. The sources differ on who fired first.',
    ),
    l('officer-company', 'Ambush! Down! Get behind something!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
    nar('About 200 men of the rear guard run, and are pursued.'),
  ],
  'd-n2-cover': [
    l('officer-company', 'Behind the trees, lads. Take your time.', 'determined', {
      to: 'player',
    }),
  ],
  'd-n2-line': [
    l('officer-company', 'On the road! Form a line!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n2-hesitate': [
    l('neighbour-1', 'Down! Here, behind this oak!', 'afraid', { delivery: 'shout', to: 'player' }),
  ],
  'd-fight1': [
    l('officer-company', 'The general is hit! Herkimer is down!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
    nar('Herkimer is shot through the right leg, and his horse is killed.'),
    l('herkimer', 'Set my saddle against that tree, and sit me on it.', 'determined', {
      to: 'officer-company',
    }),
    nar('The fighting closes to hand to hand, among the trees and on the log road.'),
    l('officer-company', 'To the hill! Up the slope, all who can walk!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-storm': [
    nar('About 45 minutes in, a thunderstorm breaks. The fighting stops for nearly an hour.'),
    l(
      'officer-company',
      'Under the trees, quick. Get the wounded up the hill while it rains.',
      'determined',
      { to: 'player' },
    ),
    l('herkimer', 'Fight in pairs. One fires while the other loads.', 'determined', {
      to: 'officer-company',
    }),
    nar(
      'Herkimer sits on his saddle under a tree, and the militia forms a rough circle on the hillside.',
    ),
    l('officer-company', 'General, let us carry you back from the line.', 'warm', {
      to: 'herkimer',
    }),
    l('herkimer', 'I will face the enemy.', 'determined', { to: 'officer-company' }),
  ],
  'd-circle': [
    nar('Oneida from Oriska fight beside the militia. The sources do not say where they stood.'),
    nar(
      "Han Yerry, an Oneida war captain from Oriska, is shot through the right wrist. A 1777 newspaper report, printed on the Oneida Indian Nation's page, says he then fought with his tomahawk.",
    ),
    nar(
      'The National Park Service says his wife, Tyonajanegen, prepared two pistols and then reloaded his gun for him each time he fired.',
    ),
    nar(
      'The Oneida Indian Nation prints an account that comes from her. In it she repeatedly loads his gun while he is on horseback. The accounts differ in their details.',
    ),
    l('officer-company', 'Pair off with the man beside you. Load for each other.', 'determined', {
      to: 'player',
    }),
    l('neighbour-pair', 'I load, you fire. Then we change.', 'determined', { to: 'player' }),
  ],
  'd-ruse': [
    nar(
      'A party of Loyalists turn their coats inside out, to pass as a relief column from the fort. The Park Service credits the trick to John Butler.',
    ),
    nar('The ruse fails, and the fighting that follows is worse.'),
    l('officer-company', 'Those are not our men! Hold the edge of the circle!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n3-stand': [
    l('officer-company', 'Stand with them, then. Keep the wounded behind you.', 'determined', {
      to: 'player',
    }),
  ],
  'd-n3-fall': [
    l('officer-company', 'Back to the far side of the hill!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n3-break': [nar('You run into the woods. The circle holds without you.')],
  'd-n3-hesitate': [nar('You freeze, and the line closes around you.')],
  'd-s2a': [
    nar(
      "The Park Service says an Oneida brought Lt. Col. Willett word that the camps of the Crown's allies around the fort were largely deserted.",
    ),
    nar(
      'It adds that before Willett set out, another Oneida passed as an ally of the Crown and gave the British detachment false news. The detachment marched toward Oriskany.',
    ),
  ],
  'd-s2b': [
    nar(
      'Willett takes about 250 men out of the fort. The Park Service page quotes him: the attack was "so sudden and rapid" that "the enemy had not time to form."',
      NPS_GARRISON,
    ),
    nar(
      'The Park Service says he returned to the fort "without the loss of a single man."',
      NPS_GARRISON,
    ),
  ],
  'd-end': [
    nar(
      'By about four in the afternoon the Native allies of the Crown have left the field, and then the Loyalists.',
    ),
    l('officer-company', 'They are going. Pick up the wounded.', 'exhausted', { to: 'player' }),
    nar(
      'The National Park Service says Tyonajanegen rode through the valley after the battle to give word.',
    ),
    nar(
      'The fight has lasted about six hours. The militia gathers its wounded, leaves its dead where they fell and goes back toward Fort Dayton.',
    ),
  ],
  'd-close': [
    nar(
      "About half of the militia were killed, wounded or captured. Most of the Crown side's losses fell on its Native allies, particularly the Seneca. No count is printed here: the sources do not agree.",
    ),
    nar(
      'General Herkimer died on 16 August, after his leg was amputated. About 22 August, Colonel St. Leger lifted the siege.',
    ),
    nar(
      'Oriska was destroyed, and the Oneida were attacked for the rest of the war. In 1780 one principal village was destroyed.',
    ),
    nar(
      "The 1784 Treaty of Fort Stanwix secured their lands, but that part was never enforced. New York's purchases eventually cut their land to 32 acres near Sherrill.",
    ),
    nar(
      'Today the Haudenosaunee include the Oneida Indian Nation, the Oneida Nation of Wisconsin, the Seneca Nation, the Cayuga Nation, the Onondaga Nation, the Saint Regis Mohawk Tribe, the Mohawk Council of Kahnawà:ke, the Six Nations of the Grand River and the Tuscarora Nation.',
    ),
  ],
  'd-run': [
    nar(
      'You ran back up the road with the rear guard, as about 200 men did. The sources say they were pursued. They do not say what became of each man.',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles, segments and cards
// ---------------------------------------------------------------------------

const REGION = 'Mohawk Valley, New York';
const RAVINE_LABEL = 'August 6, 1777, about ten in the morning';

/** The player: a composite Tryon County militiaman, fixed male (militia service by law). */
const MILITIAMAN: RoleDef = {
  title: 'A Tryon County militiaman (composite)',
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-farmer',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
  rounds: 15,
};

/**
 * The two Oneida segment roles: composites built on two documented acts (the scouts "detected no
 * enemy"; an Oneida brought Willett word that the camps were largely deserted). `sex: 'choice'`
 * because women were at the fight and no source gives the scouts' or the messenger's sex. Both
 * fight on the camp against the Crown (ADR 0020 decision 10), and neither has a spoken line.
 */
const ONEIDA_SCOUT: RoleDef = {
  title: 'An Oneida of Oriska (composite)',
  sex: 'choice',
  side: 'native',
  camp: 'against-crown',
  outfit: 'haudenosaunee-trade-cloth',
  loadout: ['trade-gun', 'powder-horn'],
  rounds: 12,
};
const ONEIDA_MESSENGER: RoleDef = {
  ...ONEIDA_SCOUT,
  title: 'An Oneida messenger (composite)',
};

const segments: SegmentDef[] = [
  {
    id: 'seg-oneida-sweep',
    role: ONEIDA_SCOUT,
    card: card('1777-08-06', 'August 6, 1777, morning', 'Near Oriska', REGION),
    spawn: at(236, 30, 270),
  },
  {
    id: 'seg-oneida-word',
    role: ONEIDA_MESSENGER,
    card: card('1777-08-06', 'August 6, 1777', 'The road to Fort Schuyler', REGION),
    spawn: at(-290, -70, 250),
  },
];

const RAVINE_CARD: Action = {
  do: 'showCard',
  card: card('1777-08-06', RAVINE_LABEL, 'The Oriskany ravine', REGION),
  text: 'The old military road drops into the ravine.',
  seconds: 4,
};

// ---------------------------------------------------------------------------
// Map: set #3 frontier kit, mission window 1,000 x 800 m (0.8 km2). The ravine runs north to
// south across the middle; the old military road crosses it west to east on a log road. The
// militia camp is the east edge, so the column marches west toward the fort. Every number is a
// blockout value.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  box('z-camp', 260, 10, 60, 70),
  circle('z-officer', 240, 8, 6),
  circle('z-lip', 45, 0, 12),
  circle('z-report', 80, 4, 8),
  circle('z-look-1', 170, 0, 8),
  circle('z-look-2', 150, -45, 8),
  circle('z-look-3', 140, 50, 8),
  box('z-ravine', -40, 0, 120, 200),
  box('z-creek', -40, 0, 10, 120),
  box('z-east-rim', 95, 0, 70, 120),
  circle('z-hill', 110, -60, 45),
  circle('z-circle', 110, -60, 22),
  circle('z-tree', 110, -70, 5),
  circle('z-hill-edge', 110, -60, 38),
  box('z-fort-edge', -480, -30, 30, 80),
  box('z-wagons', 60, 8, 40, 14),
  circle('z-block', -130, 0, 14),
  box('z-north-rim', -45, -45, 90, 30),
  box('z-south-rim', -45, 45, 90, 30),
  circle('z-rear-n', 80, -45, 12),
  circle('z-rear-s', 80, 35, 12),
];

const markers: MarkerDef[] = [
  marker('m-officer', 'Your company officer', v(240, 8)),
  marker('m-lip', 'The lip of the ravine', v(45, 0)),
  marker('m-look-1', 'The road ahead', v(170, 0)),
  marker('m-look-2', 'The north side of the road', v(150, -45)),
  marker('m-look-3', 'The south side of the road', v(140, 50)),
  marker('m-report', 'The militia officer', v(80, 4)),
  marker('m-herkimer', 'General Herkimer', v(-30, -8)),
  marker('m-wounded-1', 'A wounded neighbor', v(-30, 12)),
  marker('m-tree', 'The tree on the hill', v(110, -70)),
  marker('m-circle-c', 'The circle on the hill', v(110, -60)),
  marker('m-word-start', 'The woods road', v(-290, -70), false),
  marker('m-fort-edge', 'The road to Fort Schuyler', v(-480, -30)),
  marker('m-storm', 'The storm', v(0, -80), false),
  marker('m-block', 'The block on the road', v(-130, 0), false),
  marker('m-rear-flee', 'The road back east', v(480, 20), false),
];

const paths: PathDef[] = [
  // The scouting party and the sweep, about 330 m.
  path('p-sweep', [v(236, 30), v(170, 0), v(150, -45), v(140, 50), v(45, 0)]),
  // The woods road to the fort, about 200 m.
  path('p-word', [v(-290, -70), v(-390, -50), v(-480, -30)]),
  // The column from the camp down to the ravine floor, about 290 m.
  path('p-column', [v(240, 10), v(150, 0), v(45, 0), v(-30, 0)]),
  path('p-rear-guard-flee', [v(95, 0), v(250, 0), v(480, 20)]),
  path('p-crown-withdraw-1', [v(110, -60), v(0, -200), v(-40, -300)]),
  path('p-crown-withdraw-2', [v(110, -60), v(0, 200), v(-40, 300)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Every Native actor and group has a
// `camp`. No actor has a loadout field, so the props named in the script (Han Yerry's sword and
// tomahawk, Tyonajanegen's pistol) are art's. Old Smoke, Cornplanter, Han Yerry and Tyonajanegen
// start hidden and are brought in with `spawnActor` (E-21b).
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'herkimer',
    name: 'Brig. Gen. Nicholas Herkimer',
    character: 'militia-officer',
    side: 'patriot',
    spawn: at(225, -4, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'herkimer-nicholas',
  },
  {
    id: 'officer-company',
    name: 'An officer of your company',
    character: 'militia-officer',
    side: 'patriot',
    spawn: at(232, 10, 270),
    behavior: 'line-hold',
    essential: true,
  },
  {
    id: 'officer-junior',
    name: 'A junior officer',
    character: 'militia-officer',
    side: 'patriot',
    spawn: at(222, 0, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'neighbour-1',
    name: 'A neighbor from the Flatts (composite)',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(250, 18, 270),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'neighbour-pair',
    name: 'Your pair at the circle (composite)',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(255, 6, 270),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'han-yerry',
    name: 'Han Yerry',
    character: 'oneida-man',
    side: 'native',
    camp: 'against-crown',
    spawn: at(118, -55, 90),
    behavior: 'line-hold',
    essential: true,
    historicalFigure: 'han-yerry',
    initial: false,
  },
  {
    id: 'tyonajanegen',
    name: 'Tyonajanegen',
    character: 'oneida-woman',
    side: 'native',
    camp: 'against-crown',
    spawn: at(112, -52, 90),
    behavior: 'line-hold',
    essential: true,
    historicalFigure: 'tyonajanegen',
    initial: false,
  },
  {
    id: 'old-smoke',
    name: 'Old Smoke',
    character: 'seneca-man',
    side: 'native',
    camp: 'crown',
    spawn: at(-44, -48, 90),
    behavior: 'ambush-from-cover:z-north-rim',
    essential: true,
    historicalFigure: 'old-smoke',
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
    initial: false,
  },
  {
    id: 'cornplanter',
    name: 'Cornplanter',
    character: 'seneca-man',
    side: 'native',
    camp: 'crown',
    spawn: at(-38, -54, 90),
    behavior: 'ambush-from-cover:z-north-rim',
    essential: true,
    historicalFigure: 'cornplanter',
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 40 for the militia and about 1 in 10 for the
// Oneida; the History Notes say so. Which nation stood where is in no source: one Seneca and one
// Mohawk group hold each side of the pocket, and the notes say the placement is the game's.
// ---------------------------------------------------------------------------

const groups: GroupDef[] = [
  {
    id: 'g-column',
    side: 'patriot',
    unit: 'Tryon County militia, vanguard (16 shown of about 600)',
    character: 'militia-man',
    loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
    count: 16,
    formation: 'column',
    spawn: at(240, 10, 270),
    behavior: 'idle',
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.6 },
  },
  {
    id: 'g-circle',
    side: 'patriot',
    unit: 'The militia on the hill, in a rough circle (14 shown)',
    character: 'militia-man',
    loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
    count: 14,
    formation: 'ring',
    spawn: at(110, -60, 0),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.6 },
  },
  {
    id: 'g-wagons',
    side: 'patriot',
    unit: 'Supply wagons with drivers (5 shown of 15)',
    character: 'civilian-farmer',
    count: 5,
    formation: 'crowd',
    spawn: at(60, 8, 270),
    behavior: 'crowd:z-wagons',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-rear-guard',
    side: 'patriot',
    unit: 'The rear guard, outside the ravine (12 shown of about 200)',
    character: 'militia-man',
    loadout: ['militia-musket'],
    count: 12,
    formation: 'line',
    spawn: at(95, 0, 270),
    behavior: 'line-hold',
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.2 },
  },
  {
    id: 'g-oneida',
    side: 'native',
    camp: 'against-crown',
    unit: 'Oneida with the militia (6 shown; the sources run from 30 to 100)',
    character: 'oneida-man',
    loadout: ['trade-gun', 'powder-horn'],
    count: 6,
    formation: 'skirmish',
    spawn: at(236, -10, 270),
    behavior: 'idle',
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
  },
  {
    id: 'g-oneida-scouts',
    side: 'native',
    camp: 'against-crown',
    unit: 'The Oneida scouting party (4 shown)',
    character: 'oneida-man',
    loadout: ['trade-gun'],
    count: 4,
    formation: 'skirmish',
    spawn: at(245, 20, 270),
    behavior: 'column-march:p-sweep',
    initial: false,
  },
  {
    id: 'g-loyalists',
    side: 'loyalist',
    unit: 'Loyalists at the road block (12 shown)',
    character: 'loyalist-provincial',
    loadout: ['brown-bess-long', 'bayonet', 'cartridge-box'],
    count: 12,
    formation: 'line',
    spawn: at(-130, 0, 90),
    behavior: 'ambush-from-cover:z-block',
    initial: false,
    npc: { troop: 'regular', fireAt: 40, breakAt: 0.5 },
  },
  {
    id: 'g-seneca-1',
    side: 'native',
    camp: 'crown',
    unit: 'Seneca fighters, north rim (5 shown)',
    character: 'seneca-man',
    loadout: ['trade-gun', 'powder-horn'],
    count: 5,
    formation: 'skirmish',
    spawn: at(-40, -50, 90),
    behavior: 'ambush-from-cover:z-north-rim',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
  },
  {
    id: 'g-seneca-2',
    side: 'native',
    camp: 'crown',
    unit: 'Seneca fighters, behind the column (5 shown)',
    character: 'seneca-man',
    loadout: ['trade-gun', 'powder-horn'],
    count: 5,
    formation: 'skirmish',
    spawn: at(80, 35, 270),
    behavior: 'ambush-from-cover:z-rear-s',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
  },
  {
    id: 'g-mohawk-1',
    side: 'native',
    camp: 'crown',
    unit: 'Mohawk fighters, south rim (5 shown)',
    character: 'mohawk-man',
    loadout: ['trade-gun', 'powder-horn'],
    count: 5,
    formation: 'skirmish',
    spawn: at(-40, 50, 90),
    behavior: 'ambush-from-cover:z-south-rim',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
  },
  {
    id: 'g-mohawk-2',
    side: 'native',
    camp: 'crown',
    unit: 'Mohawk fighters, behind the column (5 shown)',
    character: 'mohawk-man',
    loadout: ['trade-gun', 'powder-horn'],
    count: 5,
    formation: 'skirmish',
    spawn: at(80, -45, 270),
    behavior: 'ambush-from-cover:z-rear-n',
    initial: false,
    npc: { troop: 'militia', fireAt: 40, breakAt: 0.5 },
  },
  {
    id: 'g-turncoats',
    side: 'loyalist',
    unit: 'Loyalists in turned coats, the ruse (8 shown)',
    character: 'loyalist-provincial',
    loadout: ['brown-bess-long', 'bayonet'],
    count: 8,
    formation: 'line',
    spawn: at(150, -130, 180),
    behavior: 'line-advance:m-circle-c',
    initial: false,
    npc: { troop: 'regular', fireAt: 20, breakAt: 0.4 },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Dialogue for each cutscene runs inside
// its shots (tested). c-end is four 14 s shots (56 s): its five cards run 54.9 s by the engine's
// formula, and the script allowed for a 56 s cutscene.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: 300, y: 3, z: 40 }, lookAt: { x: 260, y: 2, z: 10 }, seconds: 4 },
  {
    from: { x: 285, y: 2, z: 30 },
    lookAt: { x: 255, y: 1.5, z: 10 },
    to: { x: 270, y: 2, z: 20 },
    seconds: 12,
  },
  { from: { x: 280, y: 6, z: -40 }, lookAt: { x: 200, y: 1, z: 0 }, seconds: 12 },
  {
    from: { x: 215, y: 3, z: 14 },
    lookAt: { x: 225, y: 1.8, z: -4 },
    to: { x: 215, y: 3, z: 8 },
    seconds: 12,
  },
  { from: { x: 240, y: 1.8, z: 28 }, lookAt: { x: 236, y: 1.2, z: 22 }, seconds: 10 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 0, sound: 'snd-wagons' }],
  },
  {
    id: 'c-end',
    dialogue: 'd-close',
    shots: [
      { from: { x: 150, y: 14, z: -150 }, lookAt: { x: 110, y: 2, z: -60 }, seconds: 14 },
      {
        from: { x: 160, y: 16, z: -140 },
        lookAt: { x: 110, y: 2, z: -60 },
        to: { x: 150, y: 14, z: -150 },
        seconds: 14,
      },
      { from: { x: 150, y: 14, z: -150 }, lookAt: { x: 110, y: 2, z: -60 }, seconds: 14 },
      {
        from: { x: 150, y: 14, z: -150 },
        lookAt: { x: 110, y: 2, z: -60 },
        to: { x: 155, y: 15, z: -145 },
        seconds: 14,
      },
    ],
  },
  {
    id: 'c-run',
    dialogue: 'd-run',
    cues: [{ at: 0, sound: 'snd-musket-ragged' }],
    shots: [
      { from: { x: 60, y: 2, z: 10 }, lookAt: { x: 200, y: 1, z: 5 }, seconds: 5 },
      {
        from: { x: 120, y: 3, z: 8 },
        lookAt: { x: 300, y: 1, z: 10 },
        to: { x: 160, y: 3, z: 6 },
        seconds: 5,
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): four primary, three optional. Objectives are read only while active.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-hill',
    text: 'Go with the column, then reach the hillside.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-lip',
    completeWhen: all(flag('hit'), inZone('z-hill')),
  },
  {
    id: 'o-scout',
    text: 'Look along the road and its sides.',
    kind: 'primary',
    marker: 'm-look-1',
    completeWhen: all(flag('look-1'), flag('look-2'), flag('look-3')),
  },
  {
    id: 'o-hold',
    text: 'Hold the circle until the fight ends.',
    kind: 'primary',
    marker: 'm-circle-c',
    completeWhen: all(flag('fight-over'), not(flag('fell-back')), not(flag('broke'))),
    failWhen: any(flag('fell-back'), flag('broke')),
  },
  {
    id: 'o-word',
    text: 'Carry word to Fort Schuyler.',
    kind: 'primary',
    marker: 'm-fort-edge',
    completeWhen: inZone('z-fort-edge'),
  },
  {
    id: 'o-herkimer',
    text: 'Help carry General Herkimer to his saddle and the tree.',
    kind: 'optional',
    marker: 'm-herkimer',
    completeWhen: all(flag('herkimer-lifted'), inZone('z-tree', 'herkimer')),
    // The bearers set him down at the tree (ADR 0020 decision 11).
    onComplete: [{ do: 'unpair', actor: 'herkimer' }, setFlag('herkimer-carried')],
  },
  {
    id: 'o-wounded',
    text: 'Help a wounded neighbor up the hill.',
    kind: 'optional',
    marker: 'm-wounded-1',
    completeWhen: all(flag('n2-helped'), inZone('z-hill', 'neighbour-1')),
    onComplete: [{ do: 'unpair', actor: 'neighbour-1' }],
  },
  {
    id: 'o-pairs',
    text: 'Keep to your pair until the fight ends.',
    kind: 'optional',
    marker: 'm-circle-c',
    completeWhen: all(
      flag('fight-over'),
      not(flag('fell-back')),
      not(flag('broke')),
      not({ kind: 'actorDead', actor: 'neighbour-pair' }),
    ),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. A flight up the road is a documented act of real men, so it is the historical option
// and ends the mission as a pass, capped at C, with no verdict. Nothing here changes M17. Every option and hesitate result
// ends with the node's `done` flag.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-signal',
    prompt:
      'The officers are pressing Herkimer to march, and the three guns from the fort have not sounded. Your company looks to you.',
    speaker: 'officer-company',
    options: [
      {
        id: 'wait',
        label: 'Say the column should wait for the three guns',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You said the column should wait for the three guns. The column marched.',
        do: [say('d-n1-wait'), setFlag('said-wait'), setFlag('n1-done'), startTimer('t-n1', 6)],
      },
      {
        id: 'march',
        label: 'Say the column should march now',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You said the column should march. It did.',
        do: [say('d-n1-march'), setFlag('said-march'), setFlag('n1-done'), startTimer('t-n1', 6)],
      },
      {
        id: 'scouts',
        label: 'Ask for the Oneida to go ahead of the wagons',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You asked for the Oneida to go ahead of the wagons. They were already out.',
        do: [
          say('d-n1-scouts'),
          setFlag('asked-scouts'),
          setFlag('n1-done'),
          startTimer('t-n1', 7),
        ],
      },
    ],
    hesitate: {
      summary: 'You said nothing. The column marched.',
      gradeWeight: 0,
      do: [say('d-n1-hesitate'), setFlag('n1-done'), startTimer('t-n1', 4)],
    },
  },
  {
    id: 'n-scouts',
    prompt:
      'You are with the Oneida party at the edge of the camp. The column will not move until someone has looked along the road.',
    speaker: 'narrator',
    options: [
      {
        id: 'ahead',
        label: 'Go out ahead of the column and along its sides',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You went out ahead of the column and along its sides.',
        do: [
          say('d-n4-ahead'),
          show('m-look-1'),
          show('m-look-2'),
          show('m-look-3'),
          setFlag('n4-done'),
        ],
      },
      {
        id: 'report',
        label: "Go out, then bring the scouts' report to the officers",
        tone: 'heroic',
        gradeWeight: 1,
        summary: "You went out, then brought the scouts' report to the officers.",
        do: [
          say('d-n4-report'),
          show('m-look-1'),
          show('m-look-2'),
          show('m-look-3'),
          setFlag('report-planned'),
          setFlag('n4-done'),
        ],
      },
      {
        id: 'wagons',
        label: 'Stay with the wagons',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You stayed with the wagons while the party went out.',
        do: [
          say('d-n4-wagons'),
          setFlag('scout-skipped'),
          { do: 'setObjective', objective: 'o-scout', state: 'failed' },
          setFlag('n4-done'),
          startTimer('t-skip', 12),
        ],
      },
    ],
    hesitate: {
      summary: 'You hesitated, and went out with the party.',
      gradeWeight: 0,
      do: [
        say('d-n4-hesitate'),
        show('m-look-1'),
        show('m-look-2'),
        show('m-look-3'),
        setFlag('n4-done'),
      ],
    },
  },
  {
    id: 'n-volley',
    prompt:
      'Muskets open from the trees on every side. The rear guard is still outside the ravine, and the road is full of wagons.',
    speaker: 'officer-company',
    options: [
      {
        id: 'cover',
        label: 'Get behind a tree and return fire',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You took cover behind a tree and returned fire.',
        do: [say('d-n2-cover'), setFlag('n2-done'), startTimer('t-hit', 4)],
      },
      {
        id: 'line',
        label: 'Form a line on the road',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You formed a line on the road.',
        do: [say('d-n2-line'), setFlag('in-the-open'), setFlag('n2-done'), startTimer('t-hit', 4)],
      },
      {
        id: 'run',
        label: 'Run back up the road with the rear guard',
        tone: 'dark',
        historical: true,
        gradeWeight: 0,
        summary: 'You ran back up the road with the rear guard.',
        do: [setFlag('n2-done'), cutscene('c-run'), end('o-pass-run')],
      },
    ],
    hesitate: {
      summary: 'You froze until a neighbor pulled you down.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done'), startTimer('t-hit', 4)],
    },
  },
  {
    id: 'n-hand',
    prompt:
      'The fight has closed to hand to hand at the edge of the circle. The wounded lie behind you, and the line is thin.',
    speaker: 'officer-company',
    options: [
      {
        id: 'stand',
        label: 'Stand with the wounded at the edge of the circle',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stood with the wounded at the edge of the circle.',
        do: [say('d-n3-stand'), setFlag('held'), setFlag('n3-done'), startTimer('t-n3-res', 5)],
      },
      {
        id: 'fall',
        label: 'Fall back to the far side of the hill',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You fell back to the far side of the hill.',
        do: [
          say('d-n3-fall'),
          setFlag('fell-back'),
          behave('neighbour-pair', 'follow:player'),
          setFlag('n3-done'),
          startTimer('t-n3-res', 5),
        ],
      },
      {
        id: 'break',
        label: 'Break and run into the woods',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You broke and ran into the woods.',
        do: [
          say('d-n3-break'),
          setFlag('broke'),
          startTimer('t-rejoin', 45),
          show('m-circle-c'),
          setFlag('n3-done'),
          startTimer('t-n3-res', 5),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the line closed around you.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('held'), setFlag('n3-done'), startTimer('t-n3-res', 5)],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card or role switch is a hold, so the actions
// after it wait for it to end. Alertness (ADR 0020 decision 7): 0 in camp and on the sweep, 3
// from the ambush, 1 for the storm (volleys are held), 3 again at the circle, 0 when the field
// is left.
// ---------------------------------------------------------------------------

/** What happens when the sweep ends and the main role marches on (N4 `report` or `wagons`). */
const TO_RAVINE: Action[] = [
  despawn('g-oneida-scouts'),
  switchRole('main'),
  RAVINE_CARD,
  setFlag('ravine-go'),
  env(20, 9.8),
  behave('herkimer', 'column-march:p-column'),
  behave('officer-company', 'column-march:p-column'),
  behave('officer-junior', 'column-march:p-column'),
  behave('neighbour-1', 'column-march:p-column'),
  behave('neighbour-pair', 'column-march:p-column'),
  behave('g-column', 'column-march:p-column'),
  behave('g-oneida', 'column-march:p-column'),
];

/** Crown-side Native groups and the two named Seneca captains leave the field first. */
const NATIVE_WITHDRAW: Action[] = [
  behave('g-seneca-1', 'retreat:p-crown-withdraw-1'),
  behave('g-seneca-2', 'retreat:p-crown-withdraw-2'),
  behave('g-mohawk-1', 'retreat:p-crown-withdraw-2'),
  behave('g-mohawk-2', 'retreat:p-crown-withdraw-1'),
  behave('old-smoke', 'retreat:p-crown-withdraw-1'),
  behave('cornplanter', 'retreat:p-crown-withdraw-1'),
];

const triggers: MissionDef['triggers'] = [
  // --- The camp and the signal ---
  {
    id: 'tr-start',
    when: objective('o-hill', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(0),
      show('m-officer'),
      sound('snd-wagons', 'm-officer'),
      say('d-camp'),
    ],
  },
  { id: 'tr-n1', when: done('d-camp'), do: [hide('m-officer'), startChoice('n-signal')] },
  // --- Segment 1: the Oneida sweep ---
  {
    id: 'tr-to-sweep',
    when: timer('t-n1'),
    do: [
      switchRole('seg-oneida-sweep'),
      spawn('g-oneida-scouts'),
      objectiveOn('o-scout'),
      say('d-s1'),
      checkpoint('cp-sweep'),
    ],
  },
  { id: 'tr-n4', when: done('d-s1'), do: [startChoice('n-scouts')] },
  {
    id: 'tr-look-1',
    when: interact('m-look-1'),
    do: [setFlag('look-1'), hide('m-look-1'), say('d-sweep-1')],
  },
  {
    id: 'tr-look-2',
    when: interact('m-look-2'),
    do: [setFlag('look-2'), hide('m-look-2'), say('d-sweep-2')],
  },
  {
    id: 'tr-look-3',
    when: interact('m-look-3'),
    do: [setFlag('look-3'), hide('m-look-3'), say('d-sweep-3')],
  },
  {
    id: 'tr-sweep-done',
    when: all(flag('look-1'), flag('look-2'), flag('look-3')),
    do: [setFlag('sweep-over'), say('d-sweep-4')],
  },
  {
    // The officer waits where the scouts' report is made (N4 `report`).
    id: 'tr-report-show',
    when: all(flag('sweep-over'), flag('report-planned')),
    do: [show('m-report'), behave('officer-company', 'goto:m-report')],
  },
  {
    id: 'tr-report',
    when: all(flag('report-planned'), inZone('z-report')),
    do: [setFlag('reported'), hide('m-report'), say('d-sweep-5')],
  },
  {
    id: 'tr-to-ravine',
    when: all(
      flag('sweep-over'),
      done('d-sweep-4'),
      any(flag('reported'), not(flag('report-planned'))),
    ),
    do: TO_RAVINE,
  },
  { id: 'tr-skip', when: timer('t-skip'), do: TO_RAVINE },
  // --- The ravine and the ambush ---
  {
    id: 'tr-ravine',
    when: all(flag('ravine-go'), inZone('z-lip')),
    do: [checkpoint('cp-lip'), sound('snd-creek', 'm-storm'), say('d-ravine')],
  },
  {
    id: 'tr-ambush',
    when: all(flag('ravine-go'), inZone('z-creek')),
    do: [
      spawn('g-loyalists'),
      spawn('g-seneca-1'),
      spawn('g-seneca-2'),
      spawn('g-mohawk-1'),
      spawn('g-mohawk-2'),
      spawnActor('old-smoke'),
      spawnActor('cornplanter'),
      alertness(3),
      behave('g-rear-guard', 'line-hold'),
      behave('neighbour-1', 'line-hold'),
      sound('snd-musket-ragged'),
      sound('snd-wounded-calls'),
      env(15, 10, 'overcast'),
      checkpoint('cp-ambush'),
      say('d-ambush'),
      startTimer('t-n2', 12),
    ],
  },
  { id: 'tr-n2', when: timer('t-n2'), do: [startChoice('n-volley')] },
  {
    // The scripted losses are the same kind for every group (script 8.2). They are tuned, not
    // counted, and no figure is printed. Herkimer's horse is told by the narrator.
    id: 'tr-hit',
    when: timer('t-hit'),
    do: [
      casualty('g-column', 'dead', 5),
      casualty('g-column', 'wounded', 4),
      { do: 'casualty', target: 'herkimer', state: 'wounded', horse: 'killed' },
      casualty('neighbour-1', 'wounded'),
      behave('g-rear-guard', 'retreat:p-rear-guard-flee'),
      behave('g-wagons', 'flee:m-rear-flee'),
      behave('neighbour-pair', 'flee:z-hill'),
      show('m-herkimer'),
      show('m-wounded-1'),
      objectiveOn('o-herkimer'),
      objectiveOn('o-wounded'),
      setFlag('hit'),
      say('d-fight1'),
      startTimer('t-storm', 40),
    ],
  },
  {
    id: 'tr-herkimer',
    when: all(flag('hit'), interact('herkimer')),
    do: [
      setFlag('herkimer-lifted'),
      behave('officer-company', 'follow:player'),
      // The player at the shoulders, the company officer at the feet (ADR 0020 decision 11).
      { do: 'pair', kind: 'carry', actor: 'herkimer', with: ['player', 'officer-company'] },
      hide('m-herkimer'),
    ],
  },
  {
    id: 'tr-wounded',
    when: all(flag('hit'), interact('neighbour-1')),
    do: [
      setFlag('n2-helped'),
      { do: 'pair', kind: 'assist', actor: 'neighbour-1', with: ['player'] },
      hide('m-wounded-1'),
    ],
  },
  {
    id: 'tr-hill',
    when: all(flag('hit'), inZone('z-hill')),
    do: [checkpoint('cp-hill')],
  },
  // --- The storm and the circle ---
  {
    // The vanguard swaps for the ring of men on the hill, and the Oneida party, Han Yerry and
    // Tyonajanegen come up with them.
    id: 'tr-storm',
    when: timer('t-storm'),
    do: [
      env(20, undefined, 'storm'),
      alertness(1),
      despawn('g-column'),
      spawn('g-circle'),
      spawnActor('han-yerry'),
      spawnActor('tyonajanegen'),
      behave('g-oneida', 'goto:m-circle-c'),
      sound('snd-thunder', 'm-storm'),
      say('d-storm'),
      setFlag('storm-on'),
      startTimer('t-storm-end', 45),
    ],
  },
  {
    id: 'tr-circle',
    when: timer('t-storm-end'),
    do: [
      env(25, undefined, 'rain'),
      alertness(3),
      behave('g-oneida', 'line-hold'),
      behave('neighbour-pair', 'line-hold'),
      casualty('han-yerry', 'wounded'),
      casualty('g-oneida', 'dead', 2),
      casualty('g-oneida', 'wounded', 2),
      casualty('g-seneca-1', 'dead', 2),
      casualty('g-seneca-1', 'wounded', 2),
      casualty('g-seneca-2', 'wounded', 2),
      casualty('g-mohawk-1', 'dead', 1),
      casualty('g-mohawk-1', 'wounded', 2),
      casualty('g-loyalists', 'dead', 1),
      casualty('g-loyalists', 'wounded', 2),
      objectiveOn('o-hold'),
      objectiveOn('o-pairs'),
      sound('snd-rain-loop'),
      checkpoint('cp-circle'),
      setFlag('circle-live'),
      say('d-circle'),
      startTimer('t-ruse', 43),
    ],
  },
  {
    // The turncoat group advances with its fire held (E-21b `holdFire`) until the ruse fails.
    id: 'tr-ruse',
    when: timer('t-ruse'),
    do: [
      spawn('g-turncoats'),
      holdFire('g-turncoats', true),
      env(30, undefined, 'overcast'),
      setFlag('ruse-live'),
      sound('snd-melee-close'),
      say('d-ruse'),
      startTimer('t-ruse-fail', 8),
      startTimer('t-n3', 14),
    ],
  },
  {
    id: 'tr-ruse-fail',
    when: timer('t-ruse-fail'),
    do: [holdFire('g-turncoats', false), alertness(3)],
  },
  { id: 'tr-n3', when: timer('t-n3'), do: [startChoice('n-hand')] },
  // --- Segment 2: the word for Willett ---
  {
    id: 'tr-to-word',
    when: all(flag('n3-done'), timer('t-n3-res'), any(not(flag('broke')), inZone('z-circle'))),
    do: [
      switchRole('seg-oneida-word'),
      setFlag('word-go'),
      objectiveOn('o-word'),
      say('d-s2a'),
      checkpoint('cp-word'),
    ],
  },
  {
    id: 'tr-word',
    when: all(flag('word-go'), inZone('z-fort-edge')),
    do: [say('d-s2b')],
  },
  // --- The field is left, then the close ---
  {
    id: 'tr-end-fight',
    when: done('d-s2b'),
    do: [
      switchRole('main'),
      env(20, 15.8, 'overcast'),
      alertness(0),
      ...NATIVE_WITHDRAW,
      setFlag('fight-over'),
      say('d-end'),
      checkpoint('cp-end'),
      startTimer('t-loyalists-go', 6),
    ],
  },
  {
    id: 'tr-loyalists-go',
    when: timer('t-loyalists-go'),
    do: [
      behave('g-loyalists', 'retreat:p-crown-withdraw-2'),
      behave('g-turncoats', 'retreat:p-crown-withdraw-1'),
    ],
  },
  {
    id: 'tr-close',
    when: all(done('d-end'), not(flag('broke'))),
    do: [cutscene('c-end'), end('o-pass-full')],
  },
  {
    id: 'tr-close-late',
    when: all(done('d-end'), flag('broke')),
    do: [cutscene('c-end'), end('o-pass-late')],
  },
  { id: 'tr-rounds', when: { kind: 'ammoAtMost', rounds: 3 }, do: [setFlag('low-rounds')] },
  {
    id: 'tr-rejoin',
    when: all(flag('broke'), inZone('z-circle')),
    do: [{ do: 'cancelTimer', timer: 't-rejoin' }],
  },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` come to 196 words, inside the
// 200-word card cap, with the honest limits in their own block. Every figure is given with the
// source that gives it; none is printed on a card. No nation reviewed this mission, and no text
// here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'On 6 August 1777 about 800 Tryon County militia and a party of Oneida marched to relieve Fort Schuyler (Fort Stanwix). In a ravine near Oriska, Loyalists blocked the road, and Mohawk and Seneca fighters held its sides and rear. General Herkimer was shot in the leg, and about 200 men of the rear guard ran. A storm stopped the fight for nearly an hour, and the militia fought on from a circle on a hillside. Haudenosaunee fought Haudenosaunee. About half the militia were killed, wounded or captured. Today the Haudenosaunee nations include the Oneida Indian Nation, the Oneida Nation of Wisconsin, the Seneca Nation, the Cayuga Nation, the Onondaga Nation, the Saint Regis Mohawk Tribe, the Mohawk Council of Kahnawà:ke, the Six Nations of the Grand River and the Tuscarora Nation.';

const DRAMATIZED: string[] = [
  "The militiaman, his neighbors and the officers are invented, and so are their lines. Herkimer's lines restate what the sources say he did or said.",
  'No Oneida, Mohawk or Seneca person speaks. The Oneida scout and messenger are composites built on two recorded acts.',
  "Where each nation stood, and where Old Smoke and Cornplanter stood, is not recorded. The game's placement is a guess.",
];

const LIMITS: string[] = [
  "Militia strength. About 800 men, a vanguard of about 600, 15 wagons and a rear guard of about 200 are rounded figures in the National Park Service lesson, the American Battlefield Trust and the Park Service's page on the fort's garrison.",
  'Militia losses. The sources do not agree, so the card says "about half". The American Battlefield Trust gives 385 killed, 50 wounded and 30 missing or captured and, with them, an estimated total of 555; the Park Service garrison page says "around 500 of the 800"; the Park Service lesson says only about 150 of the 800 survived "without serious injury"; the Journal of the American Revolution says "nearly 50 percent"; the Oneida Nation of Wisconsin says more than 500 colonial troops died.',
  'Crown-side losses. No figure is printed. The Trust lists 7 killed and 21 wounded; the Park Service article on Oriska says around 60 were killed or wounded; the Journal of the American Revolution says most accounts give 68 warriors and 23 war chiefs, with no source named; the Park Service lesson says the Crown side\'s losses were "much lighter", most of them among its Native allies and particularly the Seneca. These cannot all be true.',
  'How many Native fighters, on each side. No figure is printed. For the Crown side the sources give about 400 Mohawk with Johnson (the Trust), roughly 500, mostly Mohawk and Seneca (the Park Service article on Oriska), 400 to 800 (the Journal of the American Revolution), 700 to 1,000 in the whole siege force (the Park Service on Fort Stanwix) and about 800 (the Park Service lesson). For the Oneida: 60 (the Trust), roughly 30 to 100 (the Park Service garrison page), "about fifty in number, including women and children" (Philip Schuyler, 1778, as the Oneida Indian Nation prints it), "perhaps a hundred" (a recollection of 1877, same page) and "a small party" (the Park Service article on Oriska). The Oneida Nation of Wisconsin writes that "it is believed" more than 30 Oneida Warriors died.',
  'Joseph Brant\'s part. The Park Service says his force was given the task of attacking the rear of the militia and cutting off its escape, and that he "only ever commanded his own unit". The Oneida Indian Nation says he "was at the battle, but the precise role he played is unknown" and that "no one claimed Brant was in an important position of command or that he chose the site of the ambush". Daniel Claus wrote in 1778 that he "signalised himself highly by advancing in the Rebels rear", and a Seneca veteran in 1850 gave him "about 50 or 60 Mohawks", as the Oneida Indian Nation prints them. The game gives him no deed.',
  'Who led the Crown side. The Park Service says Sir John Johnson was in overall command of the Loyalist and Native force, and that Old Smoke and Cornplanter, two experienced Seneca war captains, were elected as co-leaders of the combined Six Nations forces. The Park Service lesson, from 2001, still puts the Native fighters "under the command of Joseph Brant"; the Park Service now says early histories that put Brant in command of the Native forces during the siege of the fort are incorrect. The Dictionary of Canadian Biography says Old Smoke, Cornplanter and Brant "were all present to lead the Six Nations warriors" and gives none of them a position at Oriskany. The game shows Old Smoke and Cornplanter as named figures with the Crown-side Native force, with no line and no deed.',
  'Was the Oneida decision the nation\'s? The Oneida Indian Nation writes that the Oneidas "chose the colonists", and that the Nation served the American cause "with fidelity, effectiveness, and at terrible cost". The Oneida Nation of Wisconsin writes that by the summer of 1777 "many Oneida Warriors had decided to show their support for the Colonial Army as independents" and that "the Nation as a whole had not swayed from a neutral position to a declaration of war". The Park Service says most of the Oneida and some Tuscarora chose to support the American cause. The note gives all three and does not choose.',
  'Which nations fought for the Crown. The Park Service lesson says both sides "counted among their forces members of all six nations". The Onondaga Nation\'s chronology says: "Oneidas and Tuscaroras fought on the Patriot side. Mohawks, Onondagas, Cayugas, and Senecas fought on the British side." The Park Service says small numbers of Cayuga, Onondaga, some Tuscarora and some Oneida joined the British at a second council, and that in the Confederacy there was "not only nation fighting nation, but individuals within each nation taking different sides". Of the nations placed on the ground at Oriskany in the sources used for this mission, the Oneida were with the militia and the Mohawk and Seneca with the Crown. The captions name no others.',
  'The Tuscarora. The Park Service lesson and the Onondaga Nation say the Tuscarora sided with the Americans. No source used places Tuscarora fighters at Oriskany, so none are shown, and the nation is named only in the closing line.',
  'Who fired first. The Trust says some of the Native Americans at the rear of the militia column "opened fire preemptively"; the Park Service lesson says the Seneca attacked, "slightly premature" because the rear guard was not yet in the ravine; the Journal of the American Revolution says they appeared to fire too soon. The captions say the ambush was sprung early and the sources differ, and name no nation.',
  "When Willett's sortie happened. The Park Service lesson puts it between 2 and 4 in the afternoon; the Trust has it by 11 in the morning. The game tells it in the afternoon and says the sources differ.",
  'Thaonawyuthe (Governor Blacksnake). He is not placed and not quoted in a caption. He dictated a memoir years later (Abler, Chainbreaker, 1989), and the Park Service says it overstated the size of the militia and wrongly gave it cannon. Its lesson quotes him, and the game uses only the last sentence of that quotation: "The blood shed made a stream running down on the sloping ground." It is a recollection dictated long after the fact, and one man\'s recollection should not stand for the Seneca.',
  'Han Yerry. His name is spelled many ways: Hon Yerry, Honyerry, Hanyery and Han Yerry Tewahangarahken among them. The Park Service garrison page says he "is said to have killed nine of the enemy", and the Oneida Indian Nation prints a 1777 newspaper report that he "killed nine of the enemy" and then, wounded in the wrist, "fought with his tomahawk". The game prints no count. The Oneida Indian Nation also prints an account in which he had a sword at his side, a sign of his rank. The same account has him on horseback; the game shows him on foot at the circle. The garrison page names another Oneida warrior, Blatcop, and the game tells no act of his.',
  'Tyonajanegen. The Park Service says she prepared two pistols, joined her husband, reloaded his weapon each time he fired and later rode into the valley to report the outcome of the battle. The garrison page says someone took over loading his gun when he was wounded in the wrist. The Oneida Indian Nation prints an account that originates with her, in which she repeatedly loaded his gun while he was on horseback. The accounts differ in their details. "Two Kettles Together" is the name Europeans used for her (the Park Service).',
  "Molly Brant's house. It is not told in the game. The Park Service lesson says her house was looted after she fled and given to the Oneida chief Hon Yerry. The Oneida Indian Nation says there is no evidence that Oneidas drove her from her home or threatened her, and that it was said Hanyery moved into the house.",
  'The coat ruse. The Park Service credits John Butler, and the Trust says it failed. No first-hand account was opened.',
  "Prisoners. The game shows none. The Park Service lesson says many militia were taken prisoner by the Crown's Native allies. No source used says what happened to them.",
  'Herkimer. The Trust says he died on 16 August; the Park Service lesson says 11 days after the battle. Whether his leg was cut off at his home or at Fort Dayton differs by source. "I will face the enemy" is the Trust\'s wording, with no original named.',
  'When the siege was lifted. The Trust says the siege was lifted by the 21st; the Park Service lesson says early on 22 August. The card says about 22 August.',
  'The ravine. Every measurement is a guess. The lesson names the creek "Oriska (Oriskany)". About 35 feet deep and moderately steep comes from a second-hand summary of the national historic landmark form, which could not be read itself. The sources place the ravine about six miles east or southeast of the fort.',
  'Which nation stood where, and where Old Smoke and Cornplanter stood. No source says. The game places one Seneca and one Mohawk group on each side of the pocket, so that no nation holds only one side. The Oneida position is also not recorded; "fighting with the militia" is. Old Smoke and Cornplanter stand in cover beside one Seneca group on the north rim: the sources put them with the Crown-side force and no more, so that spot is a guess.',
  "Dress. No source used dresses the Oneida, Mohawk or Seneca of 1777 by nation, so the game gives all three one plain trade-cloth kit: a linen shirt, a breechcloth, wool leggings, moccasins and a blanket carried rather than worn. It rests on a Six Nations Polytechnic lesson (English linen shirts, silver ornaments, cloth leggings and a blanket robe were popular in the late 1700s) and on Maeve Kane's study of trader accounts, in which Mohawk Valley customers, mostly Mohawk and some Oneida, Cayuga and Seneca, bought breechcloths, leggings, calico shirts and moccasins between 1768 and 1775. No source used describes hair or head covering at Oriskany, or the dress of Oneida women in 1777, so none is shown as fact, and Tyonajanegen's plain dress is the game's own. None of them wears paint, feathers or regalia. That is the game's choice, not a claim that no one at Oriskany wore any. Every figure carries a gun so the fight can be played, although the one Seneca recollection used says \"a few guns\". The militia's and the Loyalists' coats are not described in any source used.",
  "The Oneida messenger. The Park Service garrison page says an Oneida brought Willett word that the camps were largely deserted on 6 August, and that before Willett set out another Oneida posed as an ally of the Crown and gave a British detachment false information that sent it marching toward Oriskany. The page names no one and gives no route. The game's route and the messenger's role are invented.",
  'The Oneida scouts. The Park Service lesson says they "detected no enemy". It does not say how many scouts there were or whom they told. The scouts\' report to the officers in the game is the game\'s own.',
  'Scale and compression. The game shows about 70 people, not 1,500 or more; moves the camp and the hill closer to the ravine; fits about six hours into about fourteen minutes; and tells the sortie rather than showing it.',
  'What "historical" means in the choices. No source records what any one militiaman said, did or saw at the council, the scouting, the ambush or the fight at the edge of the circle. The marked option at each choice is the likeliest reading, not an act on record: the column marching without waiting for the guns, scouts going ahead, the rear guard running back up the road, and men standing with the wounded. The game does not say any of these things happened to the player.',
];

const SOURCES: SourceRef[] = [
  NPS_LESSON,
  NPS_ALLIED,
  NPS_GARRISON,
  NPS_ORISKA,
  NPS_ONEIDA,
  NPS_SIX_NATIONS,
  NPS_TYONAJANEGEN,
  NPS_HAN_YERRY,
  NPS_BRANT,
  NPS_BLACKSNAKE,
  NPS_HERKIMER,
  NPS_BUTLER,
  OIN_ORISKANY,
  OIN_BIRTH,
  ONW_NOTE,
  ONONDAGA_CHRONOLOGY,
  ABT_ORISKANY,
  JAR_LONGHOUSE,
  DCB_OLD_SMOKE,
  {
    title:
      'Six Nations Polytechnic, Deyohahá:ge Indigenous Knowledge Centre, Hodinohsó:ni Art Lesson 11: Clothing Styles (a Haudenosaunee educational publication; general, not by nation)',
    url: 'https://snpolytechnic.com/sites/default/files/docs/resource/11_haudenosaunee_arts_-_clothing.pdf',
  },
  {
    title:
      'Maeve E. Kane, Shirts Powdered Red: Iroquois Women and the Politics of Consumer Civility, 1614-1860 (Cornell University doctoral dissertation, 2014)',
    url: 'https://ecommons.cornell.edu/server/api/core/bitstreams/a97a0b31-10a0-4ca0-b465-6148064c9874/content',
  },
  {
    title:
      "Seneca Nation of Indians, official website (the Nation's own site; named in the closing line, no history taken from it)",
    url: 'https://www.sni.org',
  },
  {
    title:
      "Cayuga Nation, official website (the Nation's own site; named in the closing line, no history taken from it)",
    url: 'https://www.cayuganation-nsn.gov',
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
  {
    title:
      "Six Nations of the Grand River, official website (the community's own site; named in the closing line, no history taken from it)",
    url: 'https://www.sixnations.ca',
  },
  {
    title:
      "Tuscarora Nation, official website (the Nation's own site; named in the closing line, no history taken from it)",
    url: 'https://tuscaroranation.org',
  },
];

export const M16: MissionDef = {
  schemaVersion: 3,
  id: 'a5-oriskany',
  act: 5,
  order: 16,
  title: 'Oriskany',
  date: { start: '1777-08-06', label: 'August 6, 1777, early morning' },
  // The coordinates are a reference-site point for the battlefield, accurate to a few kilometres.
  place: { name: 'Oriskany ravine, near Oriska', region: REGION, lat: 43.16, lon: -75.35 },
  role: MILITIAMAN,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-03-frontier',
    terrain: 'set-03-frontier-m1',
    sizeMeters: [1000, 800],
    spawn: at(236, 26, 270),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 8.5, weather: 'clear', season: 'summer' },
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
        'You fell at Oriskany. About half of the militia were killed, wounded or captured that day.',
    },
    {
      id: 'fc-taken',
      when: all(flag('broke'), timer('t-rejoin'), not(inZone('z-circle'))),
      outcome: 'o-fail-taken',
      message:
        'You were taken. The sources used for this game say many militiamen were taken prisoner. They do not record what happened to them.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The camp near Oriska' },
    { id: 'cp-sweep', label: 'The Oneida party at the edge of the camp' },
    { id: 'cp-lip', label: 'The lip of the ravine' },
    { id: 'cp-ambush', label: 'The road on the ravine floor' },
    { id: 'cp-hill', label: 'The hillside, before the storm' },
    { id: 'cp-circle', label: 'The circle, before the coat ruse' },
    { id: 'cp-word', label: 'The woods road to the fort' },
    { id: 'cp-end', label: 'The circle, as the field is left' },
  ],
  outcomes: [
    {
      id: 'o-pass-full',
      kind: 'pass',
      title: 'Held the Hill',
      summary:
        "You held the circle on the hillside until the fight ended. Haudenosaunee fought Haudenosaunee on both sides of the ravine, and the Oneida were among the militia's allies.",
    },
    {
      id: 'o-pass-late',
      kind: 'pass',
      title: 'Rejoined the Circle',
      summary:
        'You broke from the circle and came back as the fight ended. The circle held without you.',
      gradeCap: 'C',
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed in the Ravine',
      summary: 'You fell at Oriskany. About half of the militia were killed, wounded or captured.',
    },
    {
      id: 'o-fail-taken',
      kind: 'fail',
      title: 'Taken at the Hill',
      summary: 'You were taken. The sources do not record what happened to the captured militia.',
    },
    {
      id: 'o-pass-run',
      kind: 'pass',
      title: 'Back Up the Road',
      summary:
        'You ran back up the road with the rear guard, as about 200 men did. The sources say they were pursued.',
      gradeCap: 'C',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 25 },
      { metric: 'choices', weight: 25 },
      { metric: 'casualties', weight: 20, maxLosses: 2 },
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
