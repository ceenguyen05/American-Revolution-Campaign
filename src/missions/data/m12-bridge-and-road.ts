import { captionDurationMs } from '../captions';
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
  StageDef,
  Tone,
  Transform,
  Vec3,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M12, The Bridge and the Road Back (19 April 1775, about nine in the morning to dusk). Source
 * of truth for the beats, numbers and wording is docs/missions/m12-bridge-and-road.md; the
 * dialogue ids below (d-ridge, d-volley ...) are the script's ids. Rulings:
 * docs/decisions/0012-slice-script-rulings.md (S-27 to S-36, plus S-2 tones, S-15 to S-19,
 * S-37, S-42 to S-52 for the data conventions).
 *
 * Two stages, both in location set #5. Stage 1 is the M3 crop (1000 x 800 m, the North Bridge),
 * stage 2 is the M4 crop (990 x 780 m, Meriam's Corner and the Bay Road), handed off with
 * `enterStage` then `switchRole` to the one role segment, a private of the 23rd Foot. Coordinates
 * are map-local metres, origin at the crop centre, +x east, -z north, as in the script. Every
 * position is a blockout value until the lidar crops are in.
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
const polygon = (id: string, points: Array<[number, number]>): ZoneDef => ({
  id,
  shape: 'polygon',
  points: points.map(([x, z]) => ({ x, z })),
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
const ammoAtMost = (rounds: number): Condition => ({ kind: 'ammoAtMost', rounds });
const playerFired: Condition = { kind: 'playerFired' };
const dead = (actor: string): Condition => ({ kind: 'actorDead', actor });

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
const checkpoint = (id: string): Action => ({ do: 'checkpoint', checkpoint: id });
const cutscene = (id: string): Action => ({ do: 'cutscene', cutscene: id });
const spawn = (group: string): Action => ({ do: 'spawnGroup', group });
const despawn = (group: string): Action => ({ do: 'despawnGroup', group });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };
const nDone = (n: 1 | 2 | 3 | 4 | 5): Action => setFlag(`n${n}-done`);

// ---------------------------------------------------------------------------
// Sources named on caption lines (attested wording only: the page opened for the script)
// ---------------------------------------------------------------------------

const NPS_HOLLISTER: SourceRef = {
  title: 'National Park Service (Hollister), The Embattled British Column',
  url: 'https://www.nps.gov/articles/000/the-embattled-british-column-survival-against-the-odds-on-the-battle-road.htm',
};
const ABT_RETREAT: SourceRef = {
  title: 'American Battlefield Trust, Battle Road: The Harried British Retreat to Boston',
  url: 'https://www.battlefields.org/learn/articles/battle-road-harried-british-retreat-boston',
};
const AMHERITAGE: SourceRef = {
  title: 'American Heritage, The Drama at Old North Bridge',
  url: 'https://americanheritage.com/drama-old-north-bridge',
};
const WHEELER: SourceRef = {
  title: 'Richard Wheeler, Voices of Lexington and Concord, American Heritage (April 1971)',
  url: 'https://www.americanheritage.com/voices-lexington-and-concord?page=4',
};
const PERCY_HARVEY: SourceRef = {
  title:
    'Letters of Hugh, Earl Percy, from Boston and New York, 1774-1776 (ed. Bolton, 1902), letter XVIII, Percy to General Harvey, 20 April 1775',
  url: 'https://archive.org/details/cu31924032740585',
};
const MACKENZIE: SourceRef = {
  title: 'Frederick Mackenzie, A British Fusilier in Revolutionary Boston (1926)',
  url: 'https://archive.org/details/ABritishFusilierInRevolutionaryBoston_392',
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

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    l(
      'narrator',
      "About seven hundred British regulars came out from Boston to destroy the colony's stores at Concord.",
      'neutral',
    ),
    l(
      'narrator',
      'At dawn, on Lexington Green, they shot down eight men of the town company.',
      'neutral',
    ),
    l(
      'narrator',
      'Now the Acton company stands on the ridge above the North Bridge. Thirty-seven men; some have floured their hair.',
      'neutral',
    ),
    l('narrator', 'Across the river, smoke is climbing over the village.', 'neutral'),
    l('acton-2', 'They are burning the town!', 'afraid', { delivery: 'shout' }),
    l('barrett', 'Load, but do not fire unless they fire first.', 'determined'),
  ],
  'd-ridge': [
    l('acton-1', 'Fall in here, friend. We stand second behind the captain.', 'determined'),
    l('player', 'Where are the Concord men?', 'neutral'),
    l('acton-1', "Below with Brown's company. Bedford has come up behind us.", 'neutral'),
    l('concord-officer', 'Will you let them burn the town down?', 'angry'),
    l('davis', 'Look to your locks, men. Dry priming, and keep it dry.', 'determined'),
  ],
  'd-hosmer': [
    l('hosmer', 'Cold morning for standing about.', 'neutral'),
    l('hosmer', 'If they burn the town, we cannot stand here and watch.', 'determined'),
    l('player', 'Seventeen rounds in the box and a full horn.', 'neutral'),
  ],
  'd-council': [
    l('barrett', 'Captain Davis. Will your company lead?', 'neutral'),
    l('davis', 'My company is ready. Not a man of us is afraid to go.', 'determined'),
    l(
      'buttrick',
      'Then we go down by twos, Acton in front, and no firing until they fire first.',
      'determined',
    ),
  ],
  'd-ridge-press': [
    l('player', 'Now, then, while the smoke is still rising.', 'determined'),
    l('buttrick', 'Acton in front! Keep your files closed!', 'determined', { delivery: 'shout' }),
  ],
  'd-ridge-wait': [
    l('player', 'Wait. More companies are on the road.', 'neutral'),
    l('buttrick', 'We have waited long enough! Acton, fall in!', 'angry', { delivery: 'shout' }),
  ],
  'd-ridge-flank': [
    l('player', 'Give me a few men and the meadow.', 'determined'),
    l('acton-1', 'Wet to the knees, then. Lead on.', 'neutral'),
  ],
  'd-ridge-away': [
    l('player', 'It is no use. I am going home.', 'sad'),
    l('acton-2', 'Then go. We will not wait on you.', 'contempt'),
  ],
  'd-ridge-hesitate': [l('buttrick', 'Acton! March!', 'determined', { delivery: 'shout' })],
  'd-march': [
    l('narrator', '[Fife and drum play "The White Cockade".]', 'neutral'),
    l('acton-1', 'Slow step. Keep your distance.', 'determined'),
  ],
  'd-planks': [
    l('acton-2', 'They are pulling up the planks!', 'afraid', { delivery: 'shout' }),
    l('buttrick', 'Leave the bridge alone! Stop that!', 'angry', { delivery: 'shout' }),
    l(
      'laurie',
      'Light company, form on the road outside the bridge. Hold your fire.',
      'determined',
    ),
  ],
  'd-three-shots': [
    l('narrator', '[Three shots from the far bank. All three splash into the river.]', 'neutral'),
  ],
  'd-shots-hold': [
    l('player', 'Steady. We hold.', 'determined'),
    l('barrett', 'Hold your fire, Acton. They have not hit us yet.', 'determined'),
  ],
  'd-shots-wall': [l('player', 'The wall is stone. Rest the piece on it.', 'determined')],
  'd-shots-fire': [
    l('player', 'They fired on us! Fire back!', 'angry', { delivery: 'shout' }),
    l('buttrick', 'No! Who fired? Hold!', 'afraid', { delivery: 'shout' }),
  ],
  'd-shots-cover': [
    l('player', 'God help me. I cannot.', 'afraid'),
    l('acton-1', 'Stay low, then. We go on.', 'contempt'),
  ],
  'd-shots-hesitate': [l('acton-1', 'Hold your place, friend. Hold.', 'determined')],
  'd-volley': [
    l('narrator', '[The regulars fire into the column.]', 'neutral'),
    l(
      'narrator',
      'Captain Isaac Davis falls, shot through the heart. Abner Hosmer is struck beside him and dies.',
      'sad',
    ),
    l('acton-1', 'The captain is down! Davis is down!', 'afraid', { delivery: 'shout' }),
    l('narrator', '[The fife stops. Luther Blanchard falls wounded.]', 'sad'),
    l('buttrick', "Fire! For God's sake, fire!", 'determined', { delivery: 'shout' }),
    l('brown', 'They are firing balls! Fire, men, fire!', 'angry', { delivery: 'shout' }),
    l('laurie', 'Fall back! Back to the village road!', 'afraid', { delivery: 'shout' }),
    l(
      'narrator',
      '[The militia fire. Several regulars fall. The guard breaks and falls back toward the village.]',
      'neutral',
    ),
  ],
  'd-after': [
    l('buttrick', 'Cease firing! Hold the bridge. We do not follow them.', 'determined', {
      delivery: 'shout',
    }),
    l('acton-1', 'Blanchard is hit. Help me get him to the wall.', 'afraid'),
  ],
  'd-blanchard': [
    l('acton-1', 'He breathes. Get him off the road.', 'neutral'),
    l('player', 'Take his arm. Easy.', 'warm'),
  ],
  'd-wounded': [
    l('wounded-regular', "Water. For pity's sake, water.", 'pain'),
    l('acton-2', 'Leave him. His friends fired on us.', 'angry'),
    l('acton-1', 'He is a man down. His own will come for him.', 'neutral'),
  ],
  'd-wounded-water': [
    l('player', 'Easy. Drink. Hold still.', 'warm'),
    l('wounded-regular', 'God bless you, friend.', 'exhausted'),
  ],
  'd-wounded-musket': [l('player', 'Your piece is no use to you now.', 'neutral')],
  'd-wounded-carry': [
    l('player', 'Two of you, here. We carry him toward the village road.', 'determined'),
    l('acton-2', 'Quickly, then, before their reinforcements are up.', 'afraid'),
  ],
  'd-wounded-hesitate': [l('acton-2', 'Stand off, then. I will see to him.', 'neutral')],
  'd-davis': [
    l('acton-1', 'Captain Davis. Will you take his shoulders?', 'sad'),
    l('player', 'Gently. Lift together.', 'sad'),
    l(
      'narrator',
      'Isaac Davis was thirty. He left a wife, Hannah, and four children at home.',
      'sad',
    ),
  ],
  'd-standoff': [
    l(
      'narrator',
      'Captain Laurie reported to General Gage that "a general popping from them ensued."',
      'neutral',
      { attested: AMHERITAGE },
    ),
    l(
      'narrator',
      "Smith's grenadiers come up too late. The militia pull back to a wall and a hill beyond the bridge.",
      'neutral',
    ),
    l(
      'narrator',
      "At about eleven, the companies from Barrett's farm cross the bridge. The militia do not fire.",
      'neutral',
    ),
    l(
      'narrator',
      'At noon, Lieutenant Colonel Smith begins the march back to Boston, with militia coming in from every town.',
      'neutral',
    ),
  ],
  'd-meriam': [
    l('sergeant', 'Light company, in to the road! Close up on the bridge!', 'determined', {
      delivery: 'shout',
    }),
    l('narrator', '[No drum, no fife. Only feet on the road.]', 'neutral'),
    l(
      'narrator',
      'Ensign Jeremy Lister wrote that as they came down into the road, the rebels "begun a brisk fire."',
      'neutral',
      { attested: ABT_RETREAT },
    ),
    l('narrator', '[Muskets crack from the Meriam barns. Two men fall by the brook.]', 'neutral'),
    l('sergeant', 'Cross! Over the bridge and keep moving!', 'angry', { delivery: 'shout' }),
    l('pte-roberts', 'Hughes! I am hit!', 'pain'),
    l('lister', 'My arm! I cannot lift it.', 'pain'),
    l('sergeant', 'Stay with your file, Hughes! Do not stop on the bridge!', 'angry', {
      delivery: 'shout',
    }),
    l('pte-jones', 'There is nobody to shoot at. Only smoke and walls.', 'afraid'),
  ],
  'd-rounds': [
    l(
      'sergeant',
      'Thirty-six rounds each, and a long road home. Mind how you spend them.',
      'determined',
    ),
  ],
  'd-rounds-careful': [
    l('player', 'Clear targets only. I keep ten back.', 'determined'),
    l('sergeant', 'Ten back. Aye, that is sense.', 'warm'),
  ],
  'd-rounds-free': [
    l('player', 'Fire at every flash! Give them back what they give!', 'angry', {
      delivery: 'shout',
    }),
    l('pte-jones', 'That is the way! Pour it on!', 'angry'),
  ],
  'd-rounds-stay': [
    l('player', 'Roberts, I am staying by you. Sit against the wall.', 'warm'),
    l('pte-roberts', 'God keep you, Hughes.', 'exhausted'),
  ],
  'd-rounds-hang': [
    l('player', 'Let the others fire. I keep close.', 'afraid'),
    l('sergeant', 'Hughes! Keep your piece up, and your head too!', 'angry', { delivery: 'shout' }),
  ],
  'd-rounds-hesitate': [
    l('sergeant', 'Hughes! What are you waiting for? Pick a mark!', 'angry', { delivery: 'shout' }),
  ],
  'd-empty': [l('sergeant', 'Your box is empty, Hughes. Fix bayonets.', 'determined')],
  'd-brooks': [
    l(
      'narrator',
      'At Brooks Hill about five hundred militia stand above the road. Smith orders a counter-attack.',
      'neutral',
    ),
    l('officer-light', 'Light companies, up the hill! Open order!', 'determined', {
      delivery: 'shout',
    }),
    l(
      'narrator',
      'Captain William Soutar of the Marines wrote: "Sometimes we took possession of one hill, sometimes of another..."',
      'neutral',
      { attested: NPS_HOLLISTER },
    ),
    l('sergeant', 'Recall! Back to the road and close the column!', 'determined', {
      delivery: 'shout',
    }),
    l(
      'narrator',
      'Lieutenant John Barker wrote that they were "totally surrounded with such an incessant fire as it\'s impossible to conceive."',
      'neutral',
      { attested: ABT_RETREAT },
    ),
  ],
  'd-road': [
    l('pte-jones', 'My tongue is a rag. Is there water?', 'exhausted'),
    l(
      'narrator',
      'Ensign Henry De Berniere wrote that the light companies were "so fatigued with flanking they were scarce able to act," and that "our ammunition began to fail."',
      'exhausted',
      { attested: NPS_HOLLISTER },
    ),
    l('sergeant', 'Count your cartridges. How many have you?', 'determined'),
  ],
  'd-run': [
    l('narrator', 'De Berniere again: "we began to run rather than retreat in order."', 'neutral', {
      attested: NPS_HOLLISTER,
    }),
    l('officer-light', 'Fall in, all of you! The next man past me gets the bayonet!', 'angry', {
      delivery: 'shout',
    }),
  ],
  'd-run-fall': [
    l('player', 'Hold your file! Walk, do not run!', 'determined', { delivery: 'shout' }),
  ],
  'd-run-run': [
    l('player', 'Run! They will cut us to pieces!', 'afraid', { delivery: 'shout' }),
    l('sergeant', 'Hughes! Stand! Hughes!', 'angry', { delivery: 'shout' }),
  ],
  'd-run-house': [l('player', 'That house. I can lie there until dark.', 'afraid')],
  'd-run-help': [
    l('player', 'Roberts. Lean on me. We walk it together.', 'warm'),
    l('pte-roberts', 'I am a weight on you, Hughes.', 'exhausted'),
  ],
  'd-run-hesitate': [
    l('sergeant', 'Move, man! With the file, not against it!', 'angry', { delivery: 'shout' }),
  ],
  'd-percy': [
    l(
      'narrator',
      "Lord Percy's brigade holds a hill beside the road: about a thousand men and two guns.",
      'neutral',
    ),
    l('percy', 'Bring the guns up. Clear the road.', 'determined'),
    l('narrator', '[Two six-pounders fire. The militia fall back from the road.]', 'neutral'),
    l('narrator', 'The flank companies shout for joy, and for a time the firing stops.', 'neutral'),
    l(
      'narrator',
      'Percy takes command. After about half an hour he orders the march. The flank companies lead; the 23rd Foot forms the rear guard.',
      'neutral',
    ),
  ],
  'd-menotomy': [
    l('narrator', 'Percy has ordered the houses cleared of men who fire from them.', 'neutral'),
    l(
      'narrator',
      'Lieutenant Frederick Mackenzie wrote that the soldiers "forced open many of the houses from which the fire proceeded and put to death all those found in them."',
      'sad',
      { attested: NPS_HOLLISTER },
    ),
    l(
      'narrator',
      '"Many houses were plundered," he added, "notwithstanding the efforts of the Officers to prevent it."',
      'sad',
      { attested: MACKENZIE },
    ),
    l('voice-road', 'King Hancock forever!', 'angry', { delivery: 'shout', attested: MACKENZIE }),
    l(
      'narrator',
      'Percy wrote of a fire that "like a moving circle surrounded and followed us wherever we went."',
      'neutral',
      { attested: PERCY_HARVEY },
    ),
  ],
  'd-last': [
    l(
      'narrator',
      'At the Cambridge junction Percy takes the left road, toward Charlestown. The right road leads to a bridge the militia have taken up.',
      'neutral',
    ),
    l('pte-jones', 'The light is going.', 'exhausted'),
    l('sergeant', 'Keep your files closed. Charlestown is ahead.', 'determined'),
  ],
  'd-neck': [
    l('narrator', 'The column crosses the Neck and halts on the heights.', 'neutral'),
    l(
      'narrator',
      'Of about 1,700 British engaged, 273 were killed, wounded or missing. American losses were 95, of whom 49 were killed.',
      'neutral',
    ),
    l(
      'narrator',
      'Lieutenant John Barker wrote: "Thus ended this expedition, which from beginning to end was as ill planned and ill executed as it was possible to be."',
      'neutral',
      { attested: WHEELER },
    ),
  ],
  'd-neck-mate': [l('pte-roberts', 'We are through, Hughes.', 'exhausted')],
};

/** Seconds from a cutscene's start to the start of caption `index` in its dialogue. */
const lineStart = (id: string, index: number): number =>
  Math.round(
    dialogue[id]!.slice(0, index).reduce((sum, line) => sum + captionDurationMs(line), 0),
  ) / 1000;

// ---------------------------------------------------------------------------
// Roles and cards
// ---------------------------------------------------------------------------

const REGION = 'Massachusetts Bay';
const DAY = '1775-04-19';
const card = (label: string, place: string, lat?: number, lon?: number): CardDef => ({
  date: { start: DAY, label },
  place:
    lat === undefined || lon === undefined
      ? { name: place, region: REGION }
      : { name: place, region: REGION, lat, lon },
});

/** The Acton man: a composite, fixed male. The militia box block of 17 rounds (S-27). */
const ACTON_MAN: RoleDef = {
  title: 'An Acton minuteman (composite)',
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-minuteman',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
  rounds: 17,
};

/** Hughes, an invented private of the 23rd Foot light company; 36 rounds at `switchRole` (S-27). */
const PRIVATE_23RD: RoleDef = {
  title: 'A private of the 23rd Foot, light company',
  sex: 'male',
  side: 'british',
  outfit: 'british-light-infantry',
  loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
  rounds: 36,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-private-23rd',
    role: PRIVATE_23RD,
    card: card(
      'April 19, 1775, about half past twelve',
      "Meriam's Corner, Concord",
      42.4595,
      -71.3242,
    ),
    spawn: at(-250, -90, 100),
  },
];

const PERCY_CARD: Action = {
  do: 'showCard',
  card: card('April 19, 1775, about three in the afternoon', 'East of Lexington'),
  text: 'Lord Percy brings a fresh brigade and two guns to meet the column.',
  seconds: 5,
};
const MENOTOMY_CARD: Action = {
  do: 'showCard',
  card: card('April 19, 1775, late afternoon', 'Menotomy (now Arlington)'),
  seconds: 4,
};
const NECK_CARD: Action = {
  do: 'showCard',
  card: card('April 19, 1775, about seven in the evening', 'Charlestown Neck'),
  seconds: 4,
};

// ---------------------------------------------------------------------------
// Stage 1 map: the M3 crop, 1000 x 800 m (0.80 km2), the North Bridge
// ---------------------------------------------------------------------------

const stage1Zones: ZoneDef[] = [
  circle('z-acton-file', v(-100, 20), 6, "Davis's company"),
  circle('z-council', v(-95, 15), 20),
  // A 14 m corridor around p-column that takes in the causeway wall strip.
  // The corner at the file (-100, 20) sat on the lane's own edge, so a player waiting at Davis's file
  // was 'out of the column' the moment it stepped off and lost o-column before he moved.
  polygon('z-march-lane', [
    [-112, 10],
    [-88, 10],
    [-76, 46],
    [100, 46],
    [100, 62],
    [-90, 62],
    [-112, 30],
  ]),
  circle('z-planks', v(-10, 55), 8),
  circle('z-causeway-mid', v(35, 55), 8),
  circle('z-volley-line', v(75, 55), 6, 'Causeway, 75 m from the guard'),
  circle('z-bridge-west', v(100, 55), 10),
  circle('z-bridge-east', v(140, 58), 10, 'East end of the bridge'),
  circle('z-bridge-wall', v(60, 49), 12, 'Causeway wall'),
  circle('z-acton-rally', v(30, 38), 14, 'Acton rally'),
  { id: 'z-causeway-wall', shape: 'box', center: v(0, 49), size: { x: 180, y: 3, z: 3 } },
  polygon('z-meadow', [
    [-80, 25],
    [-40, 25],
    [30, 22],
    [90, 34],
    [90, 44],
    [30, 36],
    [-40, 38],
    [-80, 40],
  ]),
];

const stage1Markers: MarkerDef[] = [
  { ...marker('m-acton', "Davis's company", 'z-acton-file'), side: 'friend' },
  marker('m-bridge', 'The causeway, toward North Bridge', v(75, 55)),
  marker('m-bridge-east', 'East end of the bridge', 'z-bridge-east'),
  { ...marker('m-guard', "Laurie's guard", v(150, 60), false), side: 'foe' },
  { ...marker('m-davis-body', 'Captain Davis', v(82, 55)), side: 'friend' },
  { ...marker('m-blanchard', 'Luther Blanchard', v(78, 52)), side: 'friend' },
  marker('m-wounded', 'Wounded regular', v(138, 62)),
  marker('m-smoke', 'Smoke over Concord', v(230, 395)),
  { ...marker('m-hosmer', 'Abner Hosmer', v(-104, 24)), side: 'friend' },
  marker('m-flank', 'River meadow route', v(30, 28), false),
];

const stage1Paths: PathDef[] = [
  path('p-column', [v(-100, 20), v(-83, 55), v(75, 55), v(100, 55)]),
  path('p-flank', [v(-83, 55), v(-40, 32), v(30, 28), v(88, 40)]),
  path('p-british-retreat', [v(150, 60), v(172, 130), v(190, 250), v(215, 395)]),
];

// ---------------------------------------------------------------------------
// Stage 2 map: the M4 crop, 990 x 780 m (0.77 km2), Meriam's Corner and the Bay Road
// ---------------------------------------------------------------------------

const stage2Zones: ZoneDef[] = [
  circle('z-meriam-hill', v(-255, -95), 35),
  circle('z-brook-west', v(-120, 3), 10),
  circle('z-brook-east', v(-78, 3), 12, 'East of the brook'),
  polygon('z-meriam-barns', [
    [-95, -60],
    [-20, -60],
    [-20, 45],
    [-95, 45],
  ]),
  circle('z-brooks-hill', v(110, -45), 45, 'Brooks Hill'),
  circle('z-road-1', v(150, 12), 10),
  circle('z-run-trigger', v(200, 18), 12),
  circle('z-percy', v(290, 38), 20, "Percy's brigade"),
  circle('z-menotomy-trigger', v(380, 62), 15),
  circle('z-neck-end', v(470, 85), 20, 'Charlestown Neck'),
];

const stage2Markers: MarkerDef[] = [
  marker('m-meriam-corner', "Meriam's Corner", v(-99, 3)),
  marker('m-brook-east', 'East of the brook', 'z-brook-east'),
  marker('m-brooks-hill', 'Brooks Hill', v(110, -45)),
  { ...marker('m-percy', "Percy's brigade", v(290, 38)), side: 'foe' },
  marker('m-neck', 'Charlestown Neck', v(470, 85)),
  marker('m-house-run', 'Shut farmhouse', v(230, 30), false),
];

const stage2Paths: PathDef[] = [
  path('p-battle-road', [
    v(-480, -8),
    v(-300, -45),
    v(-180, -18),
    v(-99, 3),
    v(0, 10),
    v(100, 6),
    v(200, 18),
    v(290, 38),
    v(380, 62),
    v(470, 85),
  ]),
  path('p-brooks-attack', [v(100, 6), v(110, -40)]),
];

// ---------------------------------------------------------------------------
// Cast
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  // --- Stage 1 (the North Bridge) ---
  {
    id: 'davis',
    name: 'Capt. Isaac Davis',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-102, 22, 90),
    behavior: 'idle',
    historicalFigure: 'davis-isaac',
  },
  {
    id: 'buttrick',
    name: 'Maj. John Buttrick',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(-108, 18, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'buttrick-john',
  },
  {
    id: 'barrett',
    name: 'Col. James Barrett',
    character: 'civilian-farmer',
    mount: 'horse-saddle',
    side: 'patriot',
    spawn: at(-140, 25, 90),
    behavior: 'scripted',
    historicalFigure: 'barrett-james',
  },
  {
    id: 'brown',
    name: 'Capt. David Brown',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(-95, 30, 90),
    behavior: 'idle',
  },
  {
    id: 'concord-officer',
    name: 'A Concord officer',
    character: 'civilian-farmer',
    side: 'patriot',
    spawn: at(-92, 12, 90),
    behavior: 'idle',
  },
  {
    id: 'hosmer',
    name: 'Abner Hosmer',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-104, 24, 90),
    behavior: 'idle',
    historicalFigure: 'hosmer-abner',
  },
  {
    id: 'blanchard',
    name: 'Luther Blanchard',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-106, 22, 90),
    behavior: 'idle',
    // Wounded at the volley and the subject of `o-blanchard`: live fire must not finish him.
    essential: true,
    historicalFigure: 'blanchard-luther',
  },
  {
    id: 'acton-1',
    name: 'An Acton man',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-101, 22, 90),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'acton-2',
    name: 'An Acton man',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-99, 24, 90),
    behavior: 'idle',
    countsAsLoss: true,
  },
  {
    id: 'laurie',
    name: 'Capt. Walter Laurie, 43rd Foot',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(155, 60, 270),
    behavior: 'line-hold',
    historicalFigure: 'laurie-walter',
  },
  {
    id: 'wounded-regular',
    name: 'A wounded regular',
    character: 'redcoat-light-infantry',
    side: 'british',
    spawn: at(138, 62, 270),
    behavior: 'idle',
  },
  // --- Stage 2 (Meriam's Corner and the Bay Road) ---
  {
    id: 'sergeant',
    name: 'A light company sergeant',
    character: 'redcoat-light-infantry',
    side: 'british',
    spawn: at(-262, -88, 100),
    behavior: 'column-march:p-battle-road',
    stage: 'st-meriam',
  },
  {
    id: 'pte-roberts',
    name: 'Private Roberts',
    character: 'redcoat-light-infantry',
    side: 'british',
    spawn: at(-258, -90, 100),
    behavior: 'column-march:p-battle-road',
    countsAsLoss: true,
    stage: 'st-meriam',
  },
  {
    id: 'pte-jones',
    name: 'Private Jones',
    character: 'redcoat-light-infantry',
    side: 'british',
    spawn: at(-246, -92, 100),
    behavior: 'column-march:p-battle-road',
    countsAsLoss: true,
    stage: 'st-meriam',
  },
  {
    id: 'officer-light',
    name: 'A light company officer',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(-240, -95, 100),
    behavior: 'column-march:p-battle-road',
    stage: 'st-meriam',
  },
  {
    id: 'lister',
    name: 'Ens. Jeremy Lister, 10th Foot',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(-230, -93, 100),
    behavior: 'column-march:p-battle-road',
    historicalFigure: 'lister-jeremy',
    stage: 'st-meriam',
  },
  {
    id: 'smith',
    name: 'Lt. Col. Francis Smith, 10th Foot',
    character: 'redcoat-officer',
    mount: 'horse-officer',
    side: 'british',
    spawn: at(80, 20, 90),
    behavior: 'idle',
    historicalFigure: 'smith-francis',
    stage: 'st-meriam',
  },
  {
    id: 'percy',
    name: 'Brig. Gen. Hugh, Earl Percy',
    character: 'redcoat-officer',
    mount: 'horse-officer',
    side: 'british',
    spawn: at(310, 45, 270),
    behavior: 'scripted',
    historicalFigure: 'percy-hugh',
    stage: 'st-meriam',
  },
  {
    id: 'voice-road',
    name: 'A militiaman on the road',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(400, 40, 270),
    behavior: 'scripted',
    stage: 'st-meriam',
  },
];

const MILITIA_KIT = ['militia-musket', 'cartridge-box', 'powder-horn'];
const LIGHT_KIT = ['brown-bess-short', 'bayonet', 'cartridge-box-36'];

const groups: GroupDef[] = [
  // --- Stage 1 ---
  {
    id: 'g-acton',
    side: 'patriot',
    unit: 'Acton minute company (37 men, 12 shown)',
    character: 'militia-man',
    loadout: MILITIA_KIT,
    count: 12,
    formation: 'column',
    spawn: at(-110, 25, 90),
    behavior: 'idle',
  },
  {
    id: 'g-concord',
    side: 'patriot',
    unit: 'Concord, Lincoln and Bedford companies',
    character: 'civilian-farmer',
    loadout: MILITIA_KIT,
    count: 14,
    formation: 'column',
    spawn: at(-125, 28, 90),
    behavior: 'idle',
  },
  {
    id: 'g-bridge-guard',
    side: 'british',
    unit: "Laurie's guard: the 4th, 10th and 43rd Foot light companies (about 96 men, 12 shown)",
    character: 'redcoat-light-infantry',
    loadout: LIGHT_KIT,
    count: 12,
    formation: 'line',
    spawn: at(150, 58, 270),
    behavior: 'line-hold',
  },
  {
    id: 'g-plank-party',
    side: 'british',
    unit: "Three men at the bridge's east end",
    character: 'redcoat-light-infantry',
    loadout: ['brown-bess-short'],
    count: 3,
    formation: 'skirmish',
    spawn: at(130, 55, 270),
    behavior: 'scripted',
  },
  // --- Stage 2 ---
  {
    id: 'g-light-column',
    side: 'british',
    unit: "Light companies of Smith's column, the 23rd's among them (28 shown)",
    character: 'redcoat-light-infantry',
    loadout: LIGHT_KIT,
    count: 28,
    formation: 'column',
    spawn: at(-440, -10, 90),
    behavior: 'column-march:p-battle-road',
    initial: false,
    stage: 'st-meriam',
  },
  {
    id: 'g-light-flank',
    side: 'british',
    unit: 'The flank guard (about 80 or 100 men, 8 shown)',
    character: 'redcoat-light-infantry',
    loadout: LIGHT_KIT,
    count: 8,
    formation: 'skirmish',
    spawn: at(-300, -60, 100),
    behavior: 'idle',
    initial: false,
    stage: 'st-meriam',
  },
  {
    id: 'g-militia-meriam',
    side: 'patriot',
    unit: 'Reading, Chelmsford and Billerica companies',
    character: 'civilian-farmer',
    loadout: MILITIA_KIT,
    count: 10,
    formation: 'skirmish',
    spawn: at(-60, -5, 270),
    behavior: 'ambush-from-cover:z-meriam-barns',
    initial: false,
    stage: 'st-meriam',
  },
  {
    id: 'g-militia-brooks',
    side: 'patriot',
    unit: 'Sudbury and other companies on Brooks Hill (about 500, 14 shown)',
    character: 'civilian-farmer',
    loadout: MILITIA_KIT,
    count: 14,
    formation: 'skirmish',
    spawn: at(110, -45, 270),
    behavior: 'ambush-from-cover:z-brooks-hill',
    initial: false,
    stage: 'st-meriam',
  },
  {
    id: 'g-percy',
    side: 'british',
    unit: "Percy's brigade: the 4th, 47th, Marines and 23rd battalion companies (about 1,000, 24 shown)",
    character: 'redcoat-line-infantry',
    loadout: ['brown-bess-long', 'bayonet', 'cartridge-box-36'],
    count: 24,
    formation: 'line',
    spawn: at(310, 45, 270),
    behavior: 'line-hold',
    initial: false,
    stage: 'st-meriam',
  },
  {
    id: 'g-percy-guns',
    side: 'british',
    unit: "Two six-pounder crews of Percy's brigade",
    character: 'redcoat-gunner',
    loadout: ['six-pounder'],
    count: 6,
    formation: 'crowd',
    spawn: at(308, 2, 270),
    behavior: 'gun-drill',
    initial: false,
    stage: 'st-meriam',
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shot lengths are the script's authored lengths (section 12.3); the captions of a
// cutscene's dialogue play in order from its start. Sounds are `cues` (S-52, non-positional),
// timed from the caption they go with.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -120, y: 30, z: -20 }, lookAt: 'm-smoke', seconds: 4 },
  {
    from: { x: -90, y: 40, z: -10 },
    lookAt: 'm-smoke',
    to: { x: -70, y: 38, z: 0 },
    seconds: 10,
  },
  { from: { x: -112, y: 1.7, z: 30 }, lookAt: 'z-acton-file', seconds: 10 },
  {
    from: { x: -150, y: 2.6, z: 24 },
    lookAt: { x: -100, y: 1.8, z: 20 },
    to: { x: -126, y: 2.2, z: 22 },
    seconds: 12,
  },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    // "A bell far off" in the ridge shot, which starts at 4 s (script 3.1).
    cues: [{ at: 6, sound: 'snd-bell-concord' }],
  },
  {
    id: 'c-first-shot',
    shots: [
      { from: { x: -5, y: 1.7, z: 52 }, lookAt: 'm-guard', seconds: 4 },
      { from: { x: 20, y: 1.7, z: 55 }, lookAt: 'm-guard', seconds: 4 },
    ],
  },
  {
    id: 'c-ridge-away',
    shots: [
      {
        from: { x: -96, y: 2, z: 12 },
        lookAt: { x: -140, y: 2, z: -40 },
        to: { x: -112, y: 2, z: -4 },
        seconds: 8,
      },
    ],
  },
  {
    id: 'c-standoff',
    dialogue: 'd-standoff',
    // The bell for noon, as line 4 begins ("At noon, Lieutenant Colonel Smith ...").
    cues: [{ at: lineStart('d-standoff', 3), sound: 'snd-bell-concord' }],
    shots: [
      { from: { x: 170, y: 30, z: 150 }, lookAt: 'm-smoke', seconds: 12 },
      {
        from: { x: 60, y: 15, z: 40 },
        lookAt: 'm-bridge-east',
        to: { x: 100, y: 10, z: 50 },
        seconds: 18,
      },
    ],
  },
  {
    id: 'c-house',
    shots: [
      { from: { x: 225, y: 1.7, z: 28 }, lookAt: 'm-house-run', seconds: 5 },
      { from: { x: 232, y: 1.7, z: 28 }, lookAt: { x: 215, y: 1.7, z: 22 }, seconds: 5 },
    ],
  },
  {
    id: 'c-percy',
    dialogue: 'd-percy',
    // The two guns as line 3 begins, the flank companies' huzza as line 4 begins.
    cues: [
      { at: lineStart('d-percy', 2), sound: 'snd-guns-percy' },
      { at: lineStart('d-percy', 3), sound: 'snd-huzza-flank' },
    ],
    shots: [
      { from: { x: 200, y: 25, z: 0 }, lookAt: 'z-percy', seconds: 10 },
      { from: { x: 260, y: 3, z: 20 }, lookAt: 'm-percy', seconds: 10 },
      { from: { x: 300, y: 5, z: 50 }, lookAt: { x: 200, y: 1.7, z: 18 }, seconds: 8 },
    ],
  },
  {
    id: 'c-menotomy',
    dialogue: 'd-menotomy',
    // One distant shot behind the shut doors, under Mackenzie's line about the forced houses.
    cues: [{ at: lineStart('d-menotomy', 1), sound: 'snd-shot-distant' }],
    shots: [
      { from: { x: 350, y: 3, z: 50 }, lookAt: 'z-menotomy-trigger', seconds: 15 },
      { from: { x: 380, y: 2, z: 55 }, lookAt: { x: 420, y: 2, z: 70 }, seconds: 15 },
    ],
  },
  {
    id: 'c-neck',
    dialogue: 'd-neck',
    shots: [
      { from: { x: 430, y: 3, z: 70 }, lookAt: 'z-neck-end', seconds: 13 },
      { from: { x: 470, y: 30, z: 60 }, lookAt: 'm-neck', seconds: 13 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-join',
    text: "Join Captain Davis's company.",
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-acton',
    completeWhen: inZone('z-acton-file'),
  },
  {
    id: 'o-march',
    text: 'March to the bridge in the column.',
    kind: 'primary',
    marker: 'm-bridge',
    completeWhen: inZone('z-volley-line'),
  },
  {
    id: 'o-hold',
    text: "Hold your fire until Major Buttrick's word.",
    kind: 'primary',
    completeWhen: flag('fire-free'),
  },
  {
    id: 'o-bridge',
    text: 'Take the bridge.',
    kind: 'primary',
    marker: 'm-bridge-east',
    completeWhen: all(inZone('z-bridge-east'), flag('fire-free')),
  },
  {
    id: 'o-brook',
    text: 'Get your file across Elm Brook.',
    kind: 'primary',
    marker: 'm-brook-east',
    completeWhen: inZone('z-brook-east'),
  },
  {
    id: 'o-neck',
    text: 'Bring the column to Charlestown Neck.',
    kind: 'primary',
    marker: 'm-neck',
    completeWhen: inZone('z-neck-end'),
  },
  {
    id: 'o-column',
    text: 'Keep your place in the column.',
    kind: 'optional',
    marker: 'm-bridge',
    completeWhen: all(inZone('z-volley-line'), not(flag('left-column'))),
  },
  {
    id: 'o-blanchard',
    text: 'Help Luther Blanchard to the wall.',
    kind: 'optional',
    marker: 'm-blanchard',
    completeWhen: all(flag('blanchard-helped'), inZone('z-bridge-wall')),
    // He stays at the wall: a wounded man still told to follow caps the player's pace.
    onComplete: [behave('blanchard', 'idle')],
  },
  {
    id: 'o-davis',
    text: 'Carry Captain Davis clear of the bridge.',
    kind: 'optional',
    marker: 'm-davis-body',
    completeWhen: all(flag('davis-lifted'), inZone('z-acton-rally')),
    // E-08c: the bearers set him down at the rally (ADR 0020 D11).
    onComplete: [{ do: 'unpair', actor: 'davis' }],
  },
  {
    id: 'o-rounds',
    text: 'Keep ten rounds for the last stretch.',
    kind: 'optional',
    marker: 'm-neck',
    completeWhen: all(inZone('z-neck-end'), not(ammoAtMost(9))),
  },
  {
    id: 'o-mate',
    text: 'Bring Private Roberts to the end alive.',
    kind: 'optional',
    marker: 'm-neck',
    completeWhen: all(
      inZone('z-neck-end'),
      inZone('z-neck-end', 'pte-roberts'),
      not(dead('pte-roberts')),
    ),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-ridge',
    prompt:
      'The smoke over the village looks like burning houses. The officers have agreed to march.',
    speaker: 'buttrick',
    options: [
      {
        id: 'press',
        label: 'Press for the bridge at once',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You marched down at once, second behind Captain Davis.',
        do: [say('d-ridge-press'), setFlag('march-go'), nDone(1)],
      },
      {
        id: 'wait',
        label: 'Wait on the ridge for more companies',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'Waiting cost you the head of the column.',
        do: [say('d-ridge-wait'), setFlag('rear-half'), startTimer('t-wait', 20), nDone(1)],
      },
      {
        id: 'flank',
        label: 'Take a few men along the river meadow',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You went by the river meadow, outside the column.',
        do: [
          say('d-ridge-flank'),
          setFlag('flank-route'),
          setFlag('left-column'),
          behave('acton-1', 'follow:player'),
          behave('acton-2', 'follow:player'),
          show('m-flank'),
          setFlag('march-go'),
          nDone(1),
        ],
      },
      {
        id: 'away',
        label: 'Say the cause is lost and slip away',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You walked off the ridge.',
        do: [say('d-ridge-away'), cutscene('c-ridge-away'), end('o-wi-ridge')],
      },
    ],
    hesitate: {
      summary: 'The column moved and you ran to catch up.',
      gradeWeight: -0.25,
      do: [say('d-ridge-hesitate'), setFlag('march-go'), nDone(1)],
    },
  },
  {
    id: 'n-shots',
    prompt: 'Three shots splash into the river. The guard has not been ordered to fire on you yet.',
    speaker: 'barrett',
    options: [
      {
        id: 'hold',
        label: 'Hold your fire and your place',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You held your fire through the three shots.',
        do: [say('d-shots-hold'), startTimer('t-volley', 6), nDone(2)],
      },
      {
        id: 'wall',
        label: 'Step to the causeway wall and rest your musket',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You rested your musket on the causeway wall.',
        do: [say('d-shots-wall'), setFlag('at-wall'), startTimer('t-volley', 6), nDone(2)],
      },
      {
        id: 'fire',
        label: 'Fire at the nearest redcoat',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You fired first.',
        do: [say('d-shots-fire'), cutscene('c-first-shot'), end('o-wi-firstshot')],
      },
      {
        id: 'cover',
        label: 'Break from the column and take cover',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You left the column and took cover.',
        do: [
          say('d-shots-cover'),
          setFlag('broke-cover'),
          setFlag('left-column'),
          startTimer('t-volley', 6),
          nDone(2),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze and held by accident.',
      gradeWeight: 0,
      do: [say('d-shots-hesitate'), startTimer('t-volley', 6), nDone(2)],
    },
  },
  {
    id: 'n-wounded',
    prompt: 'A wounded regular lies beside the road and asks for water.',
    speaker: 'narrator',
    options: [
      {
        id: 'water',
        label: 'Give him water and bind his wound',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You gave the wounded man water and bound his wound.',
        do: [say('d-wounded-water'), setFlag('wounded-aided'), nDone(3)],
      },
      {
        id: 'musket',
        label: 'Take his musket and leave him',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You took his musket and left him.',
        do: [say('d-wounded-musket'), nDone(3)],
      },
      {
        id: 'carry',
        label: 'Call a comrade to carry him toward the village',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.5,
        summary: 'You called men to carry him toward the village.',
        do: [
          say('d-wounded-carry'),
          setFlag('wounded-aided'),
          behave('wounded-regular', 'follow:player'),
          nDone(3),
        ],
      },
    ],
    hesitate: {
      summary: 'A comrade gave him water while you stood by.',
      gradeWeight: -0.25,
      do: [say('d-wounded-hesitate'), setFlag('wounded-aided'), nDone(3)],
    },
  },
  {
    id: 'n-rounds',
    prompt: 'You have thirty-six rounds and a long road to Charlestown.',
    speaker: 'sergeant',
    options: [
      {
        id: 'careful',
        label: 'Fire at clear targets and keep ten rounds back',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You fired at clear targets and kept ten rounds back.',
        do: [say('d-rounds-careful'), setFlag('fire-policy', 'careful'), nDone(4)],
      },
      {
        id: 'free',
        label: 'Fire at every flash and puff of smoke',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You fired at every flash.',
        do: [say('d-rounds-free'), setFlag('fire-policy', 'free'), nDone(4)],
      },
      {
        id: 'stay',
        label: 'Stay with wounded Roberts and cover him',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You stayed beside wounded Roberts.',
        do: [
          say('d-rounds-stay'),
          setFlag('stayed-with-mate'),
          behave('pte-roberts', 'follow:player'),
          nDone(4),
        ],
      },
      {
        id: 'hang-back',
        label: 'Keep your head down and let the others fire',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: 'You kept your head down.',
        do: [say('d-rounds-hang'), setFlag('hung-back'), setFlag('fire-policy', 'none'), nDone(4)],
      },
    ],
    hesitate: {
      summary: 'The sergeant shouted you into the fire.',
      gradeWeight: -0.25,
      do: [say('d-rounds-hesitate'), setFlag('fire-policy', 'free'), nDone(4)],
    },
  },
  {
    id: 'n-run',
    prompt:
      'The column is breaking into a run for the guns. The officers have drawn their bayonets.',
    speaker: 'officer-light',
    options: [
      {
        id: 'fall-in',
        label: 'Hold your file and walk, do not run',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You held your file and walked.',
        do: [
          say('d-run-fall'),
          setFlag('run-steady'),
          behave('g-light-column', 'column-march:p-battle-road'),
          nDone(5),
        ],
      },
      {
        id: 'run',
        label: 'Run with the others for the guns',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: 'You ran for the guns.',
        do: [say('d-run-run'), setFlag('ran'), behave('pte-jones', 'flee:m-percy'), nDone(5)],
      },
      {
        id: 'house',
        label: 'Slip into a shut house and wait for dark',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You hid in a house.',
        do: [say('d-run-house'), cutscene('c-house'), end('o-wi-house')],
      },
      {
        id: 'help',
        label: "Take Roberts's arm and walk him on",
        tone: 'heroic',
        gradeWeight: 0.5,
        summary: 'You walked Roberts on.',
        do: [
          say('d-run-help'),
          setFlag('helped-mate'),
          behave('pte-roberts', 'follow:player'),
          nDone(5),
        ],
      },
    ],
    hesitate: {
      summary: 'You were swept along with the run.',
      gradeWeight: -0.5,
      do: [say('d-run-hesitate'), setFlag('ran'), nDone(5)],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order
// ---------------------------------------------------------------------------

/** Everyone in the Stage 1 column steps off together (tr-march). */
const STEP_OFF: Action[] = [
  'davis',
  'buttrick',
  'hosmer',
  'blanchard',
  'brown',
  'acton-1',
  'acton-2',
  'g-acton',
  'g-concord',
].map((id) => behave(id, 'column-march:p-column'));

/** The volley halts the whole column; nobody fires until Buttrick's word. */
const HOLD_COLUMN: Action[] = [
  'buttrick',
  'brown',
  'acton-1',
  'acton-2',
  'blanchard',
  'g-acton',
  'g-concord',
].map((id) => behave(id, 'idle'));

/** Buttrick's word: the armed file-mates and both groups form a line where they stand and fire. */
const FIRE_LINE: Action[] = ['acton-1', 'acton-2', 'g-acton', 'g-concord'].map((id) =>
  behave(id, 'line-hold'),
);

/** The mate's line plays after the Neck cutscene, if Roberts is alive; the ending waits for it. */
const mateSettled = any(dead('pte-roberts'), done('d-neck-mate'));

const triggers: MissionDef['triggers'] = [
  // --- Stage 1: the ridge, the march, the volley ---
  {
    id: 'tr-start',
    when: objective('o-join', 'active'),
    do: [
      checkpoint('cp-start'),
      show('m-acton'),
      show('m-smoke'),
      sound('snd-bell-concord'),
      { do: 'setAlertness', level: 1 },
    ],
  },
  {
    id: 'tr-join',
    when: objective('o-join', 'complete'),
    do: [say('d-ridge'), show('m-hosmer')],
  },
  { id: 'tr-hosmer', when: interact('hosmer'), do: [say('d-hosmer')] },
  { id: 'tr-council', when: done('d-ridge'), do: [say('d-council')] },
  { id: 'tr-n1', when: done('d-council'), do: [{ do: 'startChoice', node: 'n-ridge' }] },
  { id: 'tr-wait-over', when: timer('t-wait'), do: [setFlag('march-go')] },
  {
    id: 'tr-march',
    when: flag('march-go'),
    do: [
      checkpoint('cp-ridge'),
      setFlag('marching'),
      objectiveOn('o-march'),
      objectiveOn('o-hold'),
      objectiveOn('o-column'),
      show('m-bridge'),
      ...STEP_OFF,
      sound('snd-fife-cockade'),
      say('d-march'),
      hour(9.5, 150),
    ],
  },
  {
    id: 'tr-left-lane',
    when: all(flag('marching'), not(flag('fire-free')), not(inZone('z-march-lane'))),
    do: [setFlag('left-column')],
  },
  {
    // The player's own shot before Buttrick's word: the labelled what-if (S-15).
    id: 'tr-early-fire',
    when: all(flag('marching'), playerFired, not(flag('fire-free'))),
    do: [cutscene('c-first-shot'), end('o-wi-firstshot')],
  },
  { id: 'tr-planks', when: inZone('z-planks'), do: [say('d-planks')] },
  {
    id: 'tr-causeway',
    when: inZone('z-causeway-mid'),
    do: [
      checkpoint('cp-causeway'),
      sound('snd-three-shots-splash', 'm-guard'),
      say('d-three-shots'),
    ],
  },
  { id: 'tr-n2', when: done('d-three-shots'), do: [{ do: 'startChoice', node: 'n-shots' }] },
  {
    id: 'tr-volley',
    when: timer('t-volley'),
    do: [
      sound('snd-volley-bridge-british', 'm-guard'),
      say('d-volley'),
      behave('g-bridge-guard', 'volley-by-subdivision'),
      casualty('davis', 'dead'),
      casualty('hosmer', 'dead'),
      casualty('blanchard', 'wounded'),
      casualty('g-acton', 'wounded', 1),
      sound('snd-fife-cut'),
      // Alertness 3 makes the guard's volley live. A column on the march fires at will at
      // alertness 3, so the whole column halts here (`idle` never fires) and holds its fire
      // until Buttrick's word, 6 s on (`tr-order`).
      ...HOLD_COLUMN,
      { do: 'setAlertness', level: 3 },
      startTimer('t-order', 6),
      startTimer('t-break', 30),
    ],
  },
  {
    id: 'tr-order',
    when: timer('t-order'),
    do: [setFlag('fire-free'), sound('snd-volley-bridge-militia', 'z-volley-line'), ...FIRE_LINE],
  },
  {
    id: 'tr-guard-broken',
    when: timer('t-break'),
    do: [
      checkpoint('cp-bridge'),
      casualty('g-bridge-guard', 'dead', 2),
      casualty('g-bridge-guard', 'wounded', 3),
      casualty('wounded-regular', 'wounded'),
      behave('g-bridge-guard', 'retreat:p-british-retreat'),
      behave('g-plank-party', 'retreat:p-british-retreat'),
      behave('laurie', 'retreat:p-british-retreat'),
      objectiveOn('o-bridge'),
      objectiveOn('o-blanchard'),
      objectiveOn('o-davis'),
      show('m-bridge-east'),
      show('m-blanchard'),
      show('m-davis-body'),
      say('d-after'),
      hour(10, 40),
      { do: 'setAlertness', level: 1 },
    ],
  },
  {
    id: 'tr-blanchard',
    when: interact('m-blanchard'),
    do: [
      setFlag('blanchard-helped'),
      behave('blanchard', 'follow:player'),
      hide('m-blanchard'),
      say('d-blanchard'),
    ],
  },
  {
    id: 'tr-davis',
    when: interact('m-davis-body'),
    do: [
      setFlag('davis-lifted'),
      behave('acton-1', 'follow:player'),
      // E-08c (ADR 0020 D11, S-33): the player at the shoulders, the Acton man at the feet.
      { do: 'pair', kind: 'carry', actor: 'davis', with: ['player', 'acton-1'] },
      hide('m-davis-body'),
      say('d-davis'),
    ],
  },
  {
    id: 'tr-wounded',
    when: objective('o-bridge', 'complete'),
    do: [show('m-wounded'), say('d-wounded')],
  },
  { id: 'tr-n3', when: done('d-wounded'), do: [{ do: 'startChoice', node: 'n-wounded' }] },
  { id: 'tr-aftermath', when: flag('n3-done'), do: [startTimer('t-aftermath', 40)] },
  {
    // One list from the standoff to the segment: the cutscene holds it (S-28), then the
    // stage loads and the segment card shows. A cutscene's own dialogue is not a
    // `dialogueDone` the script can wait on, so nothing here reads d-standoff.
    id: 'tr-standoff',
    when: timer('t-aftermath'),
    do: [
      checkpoint('cp-standoff'),
      // The carried regular stays behind at the standoff: a follower caps the player's pace.
      behave('wounded-regular', 'idle'),
      hour(12.3, 30),
      cutscene('c-standoff'),
      { do: 'enterStage', stage: 'st-meriam' },
      { do: 'switchRole', segment: 'seg-private-23rd' },
      checkpoint('cp-meriam'),
      spawn('g-light-column'),
      spawn('g-light-flank'),
      spawn('g-militia-meriam'),
      spawn('g-militia-brooks'),
      objectiveOn('o-brook'),
      objectiveOn('o-neck'),
      objectiveOn('o-rounds'),
      objectiveOn('o-mate'),
      behave('g-light-column', 'column-march:p-battle-road'),
      behave('g-militia-meriam', 'ambush-from-cover:z-meriam-barns'),
      behave('g-militia-brooks', 'ambush-from-cover:z-brooks-hill'),
      sound('snd-brook', 'm-meriam-corner'),
      say('d-meriam'),
      startTimer('t-meriam-fire', 25),
    ],
  },
  // --- Stage 2: Meriam's Corner and the road back ---
  // The stage 1 optionals cannot be done from the 23rd Foot's side of the day; they were left on the
  // tracker through the whole road back. Close whichever is still open when the new stage starts.
  ...(['o-column', 'o-blanchard', 'o-davis'] as const).map((id) => ({
    id: `tr-close-${id}`,
    when: all(objective('o-brook', 'active'), objective(id, 'active')),
    do: [{ do: 'setObjective', objective: id, state: 'failed' } as Action],
  })),
  {
    id: 'tr-meriam-fire',
    when: timer('t-meriam-fire'),
    do: [
      sound('snd-volley-meriam-militia', 'z-meriam-barns'),
      casualty('g-light-column', 'dead', 2),
      casualty('pte-roberts', 'wounded'),
      casualty('lister', 'wounded'),
      { do: 'setAlertness', level: 3 },
    ],
  },
  {
    id: 'tr-rounds',
    when: objective('o-brook', 'complete'),
    do: [checkpoint('cp-brook'), say('d-rounds')],
  },
  { id: 'tr-n4', when: done('d-rounds'), do: [{ do: 'startChoice', node: 'n-rounds' }] },
  {
    id: 'tr-brooks',
    when: flag('n4-done'),
    do: [
      hour(13.2, 30),
      say('d-brooks'),
      behave('g-light-flank', 'open-order-advance:m-brooks-hill'),
      behave('g-militia-meriam', 'skirmish:z-brooks-hill'),
      behave('smith', 'ride:p-battle-road'),
      startTimer('t-recall', 25),
    ],
  },
  {
    id: 'tr-recall',
    when: timer('t-recall'),
    do: [
      behave('g-light-flank', 'retreat:p-battle-road'),
      behave('g-militia-brooks', 'skirmish:z-run-trigger'),
    ],
  },
  { id: 'tr-road', when: inZone('z-road-1'), do: [hour(14.4, 45), say('d-road')] },
  {
    // An empty box is a state, not a fail (S-27).
    id: 'tr-empty',
    when: all(ammoAtMost(0), objective('o-neck', 'active')),
    do: [say('d-empty')],
  },
  { id: 'tr-run', when: inZone('z-run-trigger'), do: [say('d-run')] },
  { id: 'tr-n5', when: done('d-run'), do: [{ do: 'startChoice', node: 'n-run' }] },
  {
    // The card first, then the cutscene, then the halt (one list; the cues carry the guns).
    id: 'tr-percy',
    when: all(flag('n5-done'), inZone('z-percy')),
    do: [
      PERCY_CARD,
      despawn('g-militia-meriam'),
      despawn('g-militia-brooks'),
      spawn('g-percy'),
      spawn('g-percy-guns'),
      hour(15, 10),
      cutscene('c-percy'),
      checkpoint('cp-percy'),
      hour(15.7, 20),
      behave('g-light-flank', 'column-march:p-battle-road'),
      behave('g-percy', 'column-march:p-battle-road'),
    ],
  },
  {
    id: 'tr-menotomy',
    when: inZone('z-menotomy-trigger'),
    do: [
      MENOTOMY_CARD,
      hour(17, 20),
      cutscene('c-menotomy'),
      checkpoint('cp-last'),
      say('d-last'),
      hour(18.4, 40),
      startTimer('t-dusk', 110),
      show('m-neck'),
    ],
  },
  {
    id: 'tr-neck',
    when: objective('o-neck', 'complete'),
    do: [
      { do: 'cancelTimer', timer: 't-dusk' },
      NECK_CARD,
      hour(18.9, 10),
      cutscene('c-neck'),
      setFlag('neck-done'),
    ],
  },
  {
    id: 'tr-neck-mate',
    when: all(flag('neck-done'), not(dead('pte-roberts'))),
    // Roberts stops at the Neck: a wounded man still told to follow caps the player's pace.
    do: [say('d-neck-mate'), behave('pte-roberts', 'idle')],
  },
  {
    id: 'tr-end-shaken',
    when: all(flag('neck-done'), mateSettled, flag('broke-cover')),
    do: [end('o-pass-shaken')],
  },
  {
    id: 'tr-end-full',
    when: all(flag('neck-done'), mateSettled, not(flag('broke-cover'))),
    do: [end('o-pass-full')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const stages: StageDef[] = [
  {
    id: 'st-meriam',
    map: {
      pack: 'set-05-lexington',
      terrain: 'set-05-lexington-m4',
      sizeMeters: [990, 780],
      spawn: at(-250, -90, 100),
      zones: stage2Zones,
      markers: stage2Markers,
      paths: stage2Paths,
    },
    environment: { startHour: 12.5 },
  },
];

export const M12: MissionDef = {
  schemaVersion: 3,
  id: 'a4-north-bridge',
  act: 4,
  order: 12,
  title: 'The Bridge and the Road Back',
  date: { start: DAY, label: 'April 19, 1775, about nine in the morning' },
  place: {
    name: 'Old North Bridge, Concord',
    region: REGION,
    lat: 42.469,
    lon: -71.3506,
  },
  role: ACTON_MAN,
  targetMinutes: [13, 14],
  map: {
    pack: 'set-05-lexington',
    terrain: 'set-05-lexington-m3',
    sizeMeters: [1000, 800],
    spawn: at(-135, 35, 90),
    zones: stage1Zones,
    markers: stage1Markers,
    paths: stage1Paths,
  },
  stages,
  segments,
  environment: { startHour: 9, weather: 'clear', season: 'spring' },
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
      message:
        'You fell in the fight. On 19 April 1775 about 93 to 95 Americans and 273 British were killed, wounded or missing.',
    },
    {
      id: 'fc-left',
      when: all(timer('t-dusk'), not(objective('o-neck', 'complete'))),
      outcome: 'o-fail-left',
      message:
        'The column went on to Charlestown without you. Twenty-six or twenty-seven British were missing or taken that day.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: "The ridge, at Davis's file" },
    { id: 'cp-ridge', label: 'The lane, column forming' },
    { id: 'cp-causeway', label: 'The causeway, before the shots' },
    { id: 'cp-bridge', label: 'The west bank' },
    { id: 'cp-standoff', label: 'The end of the day at the bridge' },
    { id: 'cp-meriam', label: 'Meriam Hill' },
    { id: 'cp-brook', label: 'East of Elm Brook' },
    { id: 'cp-percy', label: 'The head of the column' },
    { id: 'cp-last', label: 'The last stretch' },
  ],
  outcomes: [
    {
      id: 'o-pass-full',
      kind: 'pass',
      title: 'The Bridge and the Road Back',
      summary:
        "You stood with Davis's company at the North Bridge, then marched with the 23rd Foot from Meriam's Corner to Charlestown Neck.",
    },
    {
      id: 'o-pass-shaken',
      kind: 'pass',
      title: 'Behind the Wall',
      summary: 'You left the column on the causeway and rejoined it after the volley.',
      gradeCap: 'B',
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed in the Fight',
      summary:
        'You fell. About 93 to 95 Americans and 273 British were killed, wounded or missing that day.',
    },
    {
      id: 'o-fail-left',
      kind: 'fail',
      title: 'Left on the Road',
      summary: 'The column reached Charlestown without you.',
    },
    {
      id: 'o-wi-ridge',
      kind: 'whatif',
      title: 'The Ridge',
      summary: "You walked off the hill. No man of Davis's company is known to have.",
    },
    {
      id: 'o-wi-firstshot',
      kind: 'whatif',
      title: 'Who Fired First',
      summary:
        'You fired before the order. At the real bridge each side said the other shot first.',
    },
    {
      id: 'o-wi-house',
      kind: 'whatif',
      title: 'Left in the House',
      summary:
        'You hid in a house while the column went on. The British counted 26 or 27 missing that day.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 25 },
      { metric: 'time', weight: 10, parSeconds: 560, maxSeconds: 840 },
      { metric: 'casualties', weight: 15, maxLosses: 2 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened:
      "On 19 April 1775 about 400 militia marched to the North Bridge. About 96 British light infantry under Captain Walter Laurie guarded it. Three shots splashed into the river. The regulars then fired into the column and killed Captain Isaac Davis and Abner Hosmer of Acton. Major John Buttrick ordered the militia to fire, and the British fell back. At noon Lieutenant Colonel Smith began the march to Boston, and militia fired on the column all the way. Lord Percy's brigade met it near Lexington. The British lost 273 of about 1,700 men. The colonists lost about 95.",
    dramatized: [
      "The Acton minuteman, the 23rd Foot private and his file-mates are invented. Real people's lines are written for the game, except a few quoted from their letters and diaries.",
      'Both sides said the other fired first at the bridge. The National Park Service says the British did.',
      "Davis's and Buttrick's words were recorded later and vary.",
      'How a wounded soldier at the bridge died is unclear. The British said militia scalped him. That is unconfirmed and is not shown.',
      'The game shows far fewer men, moves Brooks Hill closer and shortens the road. Tasks such as helping Luther Blanchard are invented.',
    ],
    limits: [
      "The British loss of 273 is the National Park Service count. Gage's official return gives 272, and Mackenzie's own return gives different numbers again.",
      'The National Park Service has three British companies at the bridge. American Battlefield Trust has one at the bridge end and two on the road.',
      "Percy's brigade is placed at Lexington at about 2:30 (Mackenzie) or about 3:00 (the National Park Service), so the hour of its meeting with Smith's column is uncertain.",
      'What "historical" means at the wounded man. No source records what a militiaman did for the wounded British soldier at the bridge, so the option marked historical there, calling a comrade to carry him toward the village, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: [
      {
        title: 'National Park Service, Minute Man NHP, North Bridge FAQ',
        url: 'https://www.nps.gov/mima/north-bridge-questions.htm',
      },
      {
        title: 'National Park Service, Minute Man NHP, April 19, 1775',
        url: 'https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm',
      },
      {
        title: "National Park Service, Meriam's Corner",
        url: 'https://www.nps.gov/mima/learn/historyculture/meriam-s-corner.htm',
      },
      NPS_HOLLISTER,
      ABT_RETREAT,
      {
        title: 'National Park Service, The Militia and Minute Men of 1775',
        url: 'https://www.nps.gov/mima/learn/historyculture/the-militia-and-minute-men-of-1775.htm',
      },
      {
        title: 'American Battlefield Trust, Three Men of Acton',
        url: 'https://www.battlefields.org/learn/articles/three-men-acton',
      },
      {
        title:
          'American Battlefield Trust, North Bridge: First Forcible Resistance to the British Advance',
        url: 'https://www.battlefields.org/learn/articles/north-bridge-first-forcible-resistance-british-advance',
      },
      {
        title: "American Battlefield Trust, Rev. William Emerson's account of 19 April 1775",
        url: 'https://www.battlefields.org/learn/primary-sources/concord-north-bridge',
      },
      AMHERITAGE,
      WHEELER,
      PERCY_HARVEY,
      MACKENZIE,
      {
        title: 'Frank Warren Coburn, The Battle of April 19, 1775 (1912)',
        url: 'https://archive.org/details/battleofapril00cobu',
      },
      {
        title: 'Arlington Historical Society, The Battle of Menotomy',
        url: 'https://arlingtonhistorical.org/learn/articles/the-battle-of-menotomy/',
      },
    ],
  },
};
