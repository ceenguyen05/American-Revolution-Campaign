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
 * M8, King Street (February to 30 October 1770, Boston). Source of truth for the beats, numbers
 * and wording is docs/missions/m08-king-street.md; the dialogue ids below (d-intro, d-bee-start
 * ...) are the script's ids. Rulings: docs/decisions/0022-act-iii-outline-decisions.md (D-50: the
 * woman's segment stays a small indoor scene; D-51: Newton Prince speaks only his recorded words;
 * neutral wording about the order to fire) and the Boston research doc
 * docs/research/battles/boston-1765-1773.md.
 *
 * Three role chunks on the S6b crop of location set #4 (King Street and Dock Square, 900 x 600 m,
 * 0.54 km2), in this order:
 *   1. `seg-woman`, a woman of a Boston household at a spinning bee, February 1770 (composite);
 *      the mission opens with this segment (the intro cutscene plays first, then `switchRole`).
 *   2. `main`, a Boston sailor in the crowd on King Street on the night of 5 March (composite).
 *   3. `seg-prince`, Newton Prince, a free Black Bostonian and a defense witness, on the stand in
 *      October 1770, in the second stage `st-trial` (the same crop, autumn).
 * Nobody is armed. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise. Every position is a blockout value: no source places
 * the bee, the courtroom or the Main Guard on this crop, and the Custom House, the Main Guard and
 * the Town House are spaced by estimate.
 *
 * Native content: none. Crispus Attucks is an NPC; the Park Service says "of mixed African and
 * Indigenous ancestry" and no source opened names a nation, so none is named and no actor, group
 * or role is `native`.
 *
 * Neutral wording (ADR 0022): the narrator never says who gave the order to fire. The word is
 * heard once ("A voice called 'fire'"). Other witnesses' words appear only as attributed
 * testimony, in narrator lines. Attucks, Preston and White speak no line. Newton Prince's lines
 * are the words the record has him say, each with its source; every other spoken line of the
 * player, the host, the shopkeeper and the shipmate is invented and said so in the History Notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014: an export would unlock it after M12). It
 * is listed in ./unreleased.ts and covered by tests/unit/mission-data-m08.test.ts.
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
const spawnActor = (actor: string): Action => ({ do: 'spawnActor', actor });
const despawnActor = (actor: string): Action => ({ do: 'despawnActor', actor });
const switchRole = (segment: string): Action => ({ do: 'switchRole', segment });
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10)
// ---------------------------------------------------------------------------

const NPS_MASSACRE: SourceRef = {
  title: 'National Park Service, Boston Massacre',
  url: 'https://www.nps.gov/articles/000/boston-massacre.htm',
};
const NPS_TRIAL: SourceRef = {
  title: 'National Park Service, Boston Massacre Trial',
  url: 'https://www.nps.gov/articles/000/boston-massacre-trial.htm',
};
const NPS_ATTUCKS: SourceRef = {
  title: 'National Park Service, Crispus Attucks',
  url: 'https://www.nps.gov/people/crispus-attucks.htm',
};
const FT_EVIDENCE: SourceRef = {
  title: 'Famous Trials, The Boston Massacre Trials: evidence',
  url: 'https://famous-trials.com/massacre/210-evidence',
};
const TUDOR: SourceRef = {
  title:
    "John Tudor's diary, 5 March 1770, in Teaching American History, Account of the Boston Massacre",
  url: 'https://teachingamericanhistory.org/document/account-of-the-boston-massacre/',
};
const BELL_PRINCE: SourceRef = {
  title:
    'J. L. Bell, Newton Prince and the Struggle for Liberty, Journal of the American Revolution (2 December 2014)',
  url: 'https://allthingsliberty.com/2014/12/newton-prince-and-the-struggle-for-liberty/',
};
const ABT_DAUGHTERS: SourceRef = {
  title: 'American Battlefield Trust, The Daughters of Liberty',
  url: 'https://www.battlefields.org/learn/articles/daughters-liberty',
};
const MHS_TRIALS: SourceRef = {
  title: 'Massachusetts Historical Society, The Boston Massacre trials',
  url: 'https://www.masshist.org/features/massacre/trials',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula (captionDurationMs). The words of other
// witnesses appear only in narrator lines with a source; Newton Prince's own lines are the
// recorded words only, each attested.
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
      'Boston, winter 1770. Parliament has taxed goods that come from Britain, and many Bostonians have pledged not to buy them.',
      'neutral',
    ),
    l(
      'narrator',
      'British soldiers stand guard in the town, and neither side is easy with the other.',
      'neutral',
    ),
    l(
      'narrator',
      "You will be three people: a woman in a neighbour's front room in February, a sailor in King Street on the night of 5 March, and a witness in a courtroom in October.",
      'neutral',
    ),
  ],

  // --- Segment 1: the spinning bee (February 1770) ---
  'd-bee-start': [
    l(
      'narrator',
      "No source opened places a spinning bee in Boston this winter. The room and the women in it are the game's.",
      'neutral',
    ),
    l(
      'narrator',
      'The American Battlefield Trust quotes a 1767 newspaper report that Massachusetts women "have made spinning their only employment."',
      'neutral',
      { attested: ABT_DAUGHTERS },
    ),
    l(
      'host',
      'Come in out of the cold. There is a wheel free by the window, and the flax is ready.',
      'warm',
      {
        to: 'player',
      },
    ),
    l('player', 'I will come and sit by the fire first. My hands are numb.', 'neutral', {
      to: 'host',
    }),
  ],
  'd-shop': [
    l(
      'shopkeeper',
      'Good afternoon, all. I have a bolt of English wool, a fair price, and not a stitch of it dear.',
      'warm',
    ),
    l(
      'neighbour-w',
      'Not in this house. We have all given our word to buy nothing from Britain that we can make ourselves.',
      'angry',
      { to: 'shopkeeper' },
    ),
    l(
      'shopkeeper',
      'And what am I to eat? I paid for this cloth before any of you made your pledge.',
      'afraid',
      {
        to: 'neighbour-w',
      },
    ),
    l('host', 'Well? The wheels are waiting on you, and so is she.', 'neutral', { to: 'player' }),
  ],
  'd-n1-pledge': [
    l(
      'narrator',
      'The American Battlefield Trust says that Massachusetts women "cheerfully agreed to omit tea." Its page does not date the report or say where it was printed.',
      'neutral',
      { attested: ABT_DAUGHTERS },
    ),
    l('player', 'I will wear homespun, and I will drink no tea. Give me the flax.', 'determined', {
      to: 'host',
    }),
    l('host', 'Then you are one of us. Sit, and mind the treadle.', 'happy', { to: 'player' }),
  ],
  'd-n1-press': [
    l('player', 'Take that cloth to the other end of the town. Nobody here will buy it.', 'angry', {
      to: 'shopkeeper',
    }),
    l('shopkeeper', 'I will remember who said that.', 'contempt', { to: 'player' }),
  ],
  'd-n1-stay': [l('narrator', 'You study your hands. The talk goes on without you.', 'neutral')],
  'd-n1-hesitate': [
    l(
      'narrator',
      'You say nothing, and the silence says it for you. The shopkeeper picks up her bolt.',
      'neutral',
    ),
  ],
  // Added 2026-12-17 (mission-feel pass): a nudge for the player who lingers in the room, and one
  // line on the walk to King Street. Composite speakers, invented like the rest of their lines.
  'd-bee-nudge': [
    l('host', 'The flax will not spin itself. Come and take the wheel by the window.', 'warm', {
      to: 'player',
    }),
  ],
  'd-street-walk': [
    l('shipmate', 'This way. You can hear them from here.', 'neutral', { to: 'player' }),
  ],
  'd-bee-end': [
    l('narrator', 'The shopkeeper goes out into the cold, and the wheels start again.', 'neutral'),
  ],

  // --- Main: King Street, 5 March 1770 ---
  'd-street': [
    l(
      'narrator',
      '5 March 1770, an hour before nine. The Park Service writes that "A light snow covered the streets and walkways." The moon is well up.',
      'neutral',
      { attested: NPS_MASSACRE },
    ),
    l(
      'narrator',
      'Three days ago, soldiers and ropewalk workers fought at a ropewalk near Fort Hill. Nobody has forgotten it.',
      'neutral',
    ),
    l(
      'shipmate',
      'There is a crowd at the Custom House door. Come on, before it is over.',
      'neutral',
      {
        to: 'player',
      },
    ),
  ],
  'd-sentry': [
    l(
      'narrator',
      'Deacon John Tudor wrote that it "began by some boys and young fellows throwing snowballs at the sentry" at the Custom House door.',
      'neutral',
      { attested: TUDOR },
    ),
    l(
      'narrator',
      'The Park Service says the crowd pelted the soldiers with snowballs, ice and insults. Private Hugh White, on sentry, calls for help.',
      'neutral',
      { attested: NPS_ATTUCKS },
    ),
  ],
  'd-attucks': [
    l(
      'narrator',
      'Sailors come up from Dock Square with clubs. The Park Service puts Crispus Attucks, "a sailor of mixed African and Indigenous ancestry," at their head.',
      'neutral',
      { attested: NPS_ATTUCKS },
    ),
    l('narrator', 'No source gives him a word of his own, so the game gives him none.', 'neutral'),
  ],
  'd-n2-walk': [
    l(
      'narrator',
      'You turn your back on the sentry and keep to the edge of the street.',
      'neutral',
    ),
  ],
  'd-n2-shout': [
    l('player', 'You have no business here, soldier! Go back to your barracks!', 'angry', {
      delivery: 'shout',
    }),
    l('narrator', 'Others take it up. The street is loud.', 'neutral'),
  ],
  'd-n2-snowball': [
    l(
      'narrator',
      'You pack a snowball and throw it at the Custom House door. Others are throwing too.',
      'neutral',
    ),
  ],
  'd-n2-between': [
    l(
      'narrator',
      'A youth at the front has a snowball in his fist. You step between him and the sentry.',
      'neutral',
    ),
    l('player', 'Put it down, lad. Nobody needs this.', 'determined', { to: 'youth' }),
    l('youth', 'Get out of my way.', 'angry', { to: 'player' }),
  ],
  'd-n2-hesitate': [
    l('narrator', 'You stand and stare while the crowd decides for you.', 'neutral'),
  ],
  'd-preston': [
    l(
      'narrator',
      'The Park Service says Captain Thomas Preston "led a small cadre of soldiers to rescue Private White." Tudor counts eight or nine.',
      'neutral',
      { attested: NPS_MASSACRE },
    ),
    l(
      'narrator',
      'The soldiers come out of the Main Guard and the crowd closes around them.',
      'neutral',
    ),
  ],
  'd-line': [
    l(
      'narrator',
      'The soldiers form a half circle before the Custom House. A witness later reported people in the crowd shouting, "damn you why don\'t you fire."',
      'neutral',
      { attested: FT_EVIDENCE },
    ),
    l('narrator', 'Where do you stand?', 'neutral'),
  ],
  'd-n3-stay': [
    l('narrator', 'You stay where you are, packed in among strangers, and watch.', 'neutral'),
  ],
  'd-n3-push': [
    l(
      'narrator',
      'You push forward after the sailors with clubs. The soldiers are a few feet away.',
      'neutral',
    ),
  ],
  'd-n3-leave': [
    l(
      'narrator',
      'You turn from the crowd and go for the town watch. It is a hundred yards across the snow. Go now.',
      'neutral',
    ),
  ],
  'd-wi-strike': [
    l(
      'narrator',
      'You swing at the nearest soldier. In the game, the volley follows at once. In the record, witnesses disagreed about what struck the soldier who fired first, and no source says who threw or swung what.',
      'neutral',
    ),
  ],
  'd-n3-hesitate': [l('narrator', 'You are still deciding when the street goes quiet.', 'neutral')],
  'd-n4-duck': [l('narrator', 'You drop to the snow and put your arms over your head.', 'neutral')],
  'd-n4-shield': [
    l('player', 'Down! Get down!', 'afraid', { delivery: 'shout', to: 'neighbour' }),
    l('narrator', 'You pull your neighbour down into the snow beside you.', 'neutral'),
  ],
  'd-n4-run': [
    l('narrator', 'You run for the lane at the side of the Custom House. Go!', 'neutral'),
  ],
  'd-n4-hesitate': [
    l('narrator', 'You freeze, then drop into the snow at the first shot.', 'neutral'),
  ],
  'd-volley': [
    l('narrator', 'A voice called "fire." Witnesses later disagreed about whose.', 'neutral'),
    l('narrator', 'The Park Service writes that "one shot rang out in the night."', 'neutral', {
      attested: NPS_MASSACRE,
    }),
  ],
  'd-after': [
    l(
      'narrator',
      'Three men lay dead in the street, Tudor wrote, and others were mortally wounded. The Park Service puts the toll at five dead and six wounded.',
      'neutral',
      { attested: NPS_MASSACRE },
    ),
    l(
      'narrator',
      'Crispus Attucks is one of the dead: "Two musket balls ripped through Attucks\' chest," the Park Service says.',
      'neutral',
      { attested: NPS_ATTUCKS },
    ),
    l(
      'narrator',
      'The bells ring as if for a fire, and more people come into the street.',
      'neutral',
    ),
  ],
  'd-wounded': [
    l(
      'narrator',
      'A man lies at the edge of the street, alive. No source places a doctor at the Main Guard. A door has opened in the lane to the north.',
      'neutral',
    ),
    l('player', 'Put your arm over my shoulder. The lane, quickly.', 'determined', {
      to: 'wounded',
    }),
  ],
  'd-carried': [l('narrator', 'A neighbour in the doorway takes him in.', 'neutral')],
  'd-end-street': [
    l(
      'narrator',
      'Preston marches his men back to the Main Guard. Lieutenant Governor Hutchinson asks the crowd to go home, and by about one in the morning it does.',
      'neutral',
      { attested: TUDOR },
    ),
    l('narrator', 'Preston is taken to jail a little after three.', 'neutral', { attested: TUDOR }),
  ],

  // --- Segment 3: the trial (October 1770) ---
  'd-prince-card': [
    l(
      'narrator',
      'Captain Preston is on trial for murder. The trial opens on 24 October. The Park Service calls Newton Prince "a free Black man."',
      'neutral',
      { attested: NPS_TRIAL },
    ),
    l(
      'narrator',
      'The game gives him no private thoughts. In court you say only what the record has him say.',
      'neutral',
    ),
  ],
  'd-bench': [
    l(
      'narrator',
      'You sit among the witnesses. William Wyatt says the officer stamped and shouted, "Damn your bloods fire be the consequences what it will," and that he could not see the officer\'s face.',
      'neutral',
      { attested: FT_EVIDENCE },
    ),
    l(
      'narrator',
      'Richard Palmes says he does not "know who gave the word fire." Preston\'s own statement says he told the men "don\'t fire, stop your firing."',
      'neutral',
      { attested: FT_EVIDENCE },
    ),
    l(
      'narrator',
      'The witnesses disagree. Several say they heard the word from Preston, and others heard it and cannot say from whom.',
      'neutral',
    ),
  ],
  'd-n5-heard': [
    l(
      'narrator',
      'The Park Service says Prince saw Captain Preston "standing in front of the soldiers." Famous Trials prints his words:',
      'neutral',
      { attested: NPS_TRIAL },
    ),
    l(
      'player',
      'I have heard no Orders given to fire, only the people in general cried fire.',
      'neutral',
      { attested: FT_EVIDENCE },
    ),
    l(
      'narrator',
      'J. L. Bell quotes the record for what else he saw and heard. First, people with sticks:',
      'neutral',
      { attested: BELL_PRINCE },
    ),
    l('player', 'People with sticks striking on their guns at the right wing.', 'neutral', {
      attested: BELL_PRINCE,
    }),
    l('narrator', 'And what was thrown at the soldiers:', 'neutral'),
    l('player', 'Snow balls, flung by some youngsters.', 'neutral', { attested: BELL_PRINCE }),
  ],
  'd-n5-more': [
    l(
      'narrator',
      'You begin to say what you think of the crowd and the soldiers. The court wants only what you heard and saw, and the game does not give Newton Prince words that nobody recorded.',
      'neutral',
    ),
    l('narrator', 'You say what you heard, and stop there.', 'neutral'),
  ],
  'd-n5-decline': [
    l(
      'narrator',
      "You decline to speak. The record shows that Newton Prince testified, at this trial and at the soldiers' trial that followed.",
      'neutral',
      { attested: BELL_PRINCE },
    ),
  ],
  'd-end': [
    l(
      'narrator',
      'Captain Preston was found not guilty on 30 October 1770. The evidence did not show that he gave the order to fire.',
      'neutral',
      { attested: NPS_TRIAL },
    ),
    l(
      'narrator',
      "The soldiers' trial began on 27 November. Six of the eight were acquitted. Hugh Montgomery and Matthew Kilroy were found guilty of manslaughter and had their right thumbs branded.",
      'neutral',
      { attested: NPS_TRIAL },
    ),
    l(
      'narrator',
      'Samuel Gray, James Caldwell, Crispus Attucks, Samuel Maverick and Patrick Carr died of their wounds. Newton Prince left Boston with the Loyalists in March 1776 and later drew a pension of ten pounds a year in London.',
      'neutral',
      { attested: BELL_PRINCE },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles, segments and cards
// ---------------------------------------------------------------------------

const REGION = 'Province of Massachusetts Bay';
const PLACE_NAME = 'Boston';

/** The player on the night of 5 March: a composite sailor, fixed male (NPS: the sailors at the head of the crowd). */
const SAILOR: RoleDef = {
  title: 'A Boston sailor (composite)',
  sex: 'male',
  side: 'civilian',
  outfit: 'sailor',
  loadout: [],
};

/** The woman at the bee: a composite, fixed female. No real woman is named. */
const WOMAN: RoleDef = {
  title: 'A woman of a Boston household (composite)',
  sex: 'female',
  side: 'civilian',
  outfit: 'civilian-gown',
  loadout: [],
};

/** Newton Prince: a fixed real man, free by March 1767 (Bell), a defense witness. Unarmed. */
const PRINCE: RoleDef = {
  title: 'Newton Prince, a free Black Bostonian and a witness for the defense',
  historicalFigure: 'prince-newton',
  sex: 'male',
  side: 'civilian',
  outfit: 'civilian-artisan',
  loadout: [],
};

const cardAction = (iso: string, label: string, seconds: number, text?: string): Action => ({
  do: 'showCard',
  card: { date: { start: iso, label }, place: { name: PLACE_NAME, region: REGION } },
  ...(text === undefined ? {} : { text }),
  seconds,
});
const SEIDER_CARD = cardAction(
  '1770-02-22',
  'February 22, 1770',
  6,
  "On 22 February a customs man, Ebenezer Richardson, fired birdshot into a crowd outside an importer's shop. Christopher Seider, eleven, died.",
);
const STREET_CARD = cardAction('1770-03-05', 'March 5, 1770, evening', 4);

const segments: SegmentDef[] = [
  {
    id: 'seg-woman',
    role: WOMAN,
    card: {
      date: { start: '1770-02-01', label: 'February 1770, afternoon' },
      place: { name: 'A front room in Boston', region: REGION },
    },
    spawn: at(-262, -128, 0),
  },
  {
    id: 'seg-prince',
    role: PRINCE,
    card: {
      date: { start: '1770-10-24', label: 'October 24 to 30, 1770' },
      place: { name: 'The court, Boston', region: REGION },
    },
    spawn: at(-118, 24, 0),
  },
];

// ---------------------------------------------------------------------------
// Map: set #4, the S6b crop (King Street and Dock Square), 900 x 600 m (0.54 km2). King Street
// runs east to west along z = 0; the Town House stands at its head (west), the Main Guard in front
// of it, the Custom House on the north side about 100 m east of the Main Guard (estimates, G).
// The bee is in a house to the north-west; the courtroom is the Town House (the game's choice: no
// page opened places the trials there).
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-circle', -262, -150, 8, 'The spinning circle'),
  circle('z-door', -250, -138, 3),
  circle('z-ring', 50, 0, 30, 'King Street before the Custom House'),
  circle('z-fire', 48, -4, 14),
  circle('z-sentry', 60, -10, 6),
  circle('z-lane', 62, -48, 8, 'The lane by the Custom House'),
  circle('z-watch', 150, 60, 8, 'The watch house'),
  circle('z-houses', 20, -40, 6),
  circle('z-street-walk', 125, -36, 20),
];

const markers: MarkerDef[] = [
  marker('m-circle', 'The spinning circle', v(-262, -150)),
  marker('m-door', 'The door', v(-250, -138), false),
  marker('m-ring', 'King Street', v(50, 0)),
  marker('m-sentry', 'The Custom House door', v(60, -10), false),
  marker('m-line', 'The line of soldiers', v(52, 0), false),
  marker('m-ring-east', 'Dock Square end', v(92, -4), false),
  marker('m-lane', 'The lane', v(62, -48)),
  marker('m-watch', 'The watch house', v(150, 60)),
  { ...marker('m-wounded', 'A wounded man', v(36, 6)), side: 'friend' },
  marker('m-lane-door', 'An open door', v(20, -40)),
  marker('m-mainguard', 'The Main Guard', v(-40, 14), false),
];

const paths: PathDef[] = [
  path('p-guard-back', [v(48, -4), v(0, 10), v(-40, 14)]),
  path('p-shop-out', [v(-250, -138), v(-240, -110), v(-220, -80)]),
];

const stageZones: ZoneDef[] = [
  circle('z-stand', -100, -18, 3, 'The witness stand'),
  circle('z-bench', -122, -8, 4),
  circle('z-gallery', -112, 4, 12),
];
const stageMarkers: MarkerDef[] = [
  marker('m-bench', "The witnesses' bench", v(-122, -8)),
  marker('m-stand', 'The witness stand', v(-100, -18)),
];

const stages: StageDef[] = [
  {
    id: 'st-trial',
    map: {
      pack: 'set-04-boston',
      terrain: 'set-04-boston-m2',
      sizeMeters: [900, 600],
      spawn: at(-118, 24, 0),
      zones: stageZones,
      markers: stageMarkers,
      paths: [],
    },
    // The segment card carries the date and place; the stage has no card of its own, so only one
    // card shows. Hour and weather in the courtroom are not recorded: the game's choice.
    environment: { startHour: 10, weather: 'overcast', season: 'autumn' },
  },
];

// ---------------------------------------------------------------------------
// Cast (script 8). Nobody is Native, so no `camp` is set anywhere. The household, the shopkeeper,
// the shipmate, the youth, the neighbour and the wounded man are composites, said so in the
// History Notes. Preston, White and Attucks are the three named people on King Street.
// ---------------------------------------------------------------------------

const MAIN_CAST = ['white', 'youth', 'neighbour', 'wounded', 'shipmate'] as const;

const actors: ActorDef[] = [
  // The bee (the first segment)
  {
    id: 'host',
    name: 'The woman of the house',
    character: 'civilian-woman-middling',
    side: 'civilian',
    spawn: at(-266, -150, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'neighbour-w',
    name: 'A neighbour',
    character: 'civilian-woman-working',
    side: 'civilian',
    spawn: at(-260, -153, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'shopkeeper',
    name: 'A shopkeeper',
    character: 'civilian-woman-middling',
    side: 'civilian',
    spawn: at(-240, -120, 330),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  // King Street
  {
    id: 'shipmate',
    name: 'A shipmate',
    character: 'sailor',
    side: 'civilian',
    spawn: at(196, -71.5, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'white',
    name: 'Private Hugh White',
    character: 'redcoat-line-infantry',
    side: 'british',
    spawn: at(60, -10, 180),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'white-hugh',
    initial: false,
  },
  {
    id: 'preston',
    name: 'Captain Thomas Preston',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(-40, 14, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'preston-thomas',
    initial: false,
  },
  {
    id: 'attucks',
    name: 'Crispus Attucks',
    character: 'sailor',
    side: 'civilian',
    spawn: at(230, -110, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'attucks-crispus',
    initial: false,
  },
  {
    id: 'youth',
    name: 'A youth',
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(52, 6, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'neighbour',
    name: 'A neighbour in the crowd',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(38, 12, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'wounded',
    name: 'A wounded man',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(36, 6, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  // The trial
  {
    id: 'preston-dock',
    name: 'Captain Thomas Preston',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(-108, -20, 180),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'preston-thomas',
    initial: false,
    stage: 'st-trial',
  },
];

/** Crowds are unarmed: no firearm, nobody is anybody's target. */
const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-bee',
    side: 'civilian',
    unit: 'Women at the spinning wheels (3 shown)',
    character: 'civilian-woman-working',
    characters: ['civilian-woman-working', 'civilian-woman-middling'],
    count: 3,
    formation: 'crowd',
    spawn: at(-264, -148, 0),
    behavior: 'idle',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-crowd',
    side: 'civilian',
    unit: 'The crowd on King Street (34 shown; no source gives the size)',
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'sailor', 'civilian-boy', 'civilian-gentleman'],
    count: 34,
    formation: 'crowd',
    spawn: at(40, 10, 0),
    behavior: 'crowd:z-ring',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-sailors',
    side: 'civilian',
    unit: 'Sailors from Dock Square (6 shown)',
    character: 'sailor',
    count: 6,
    formation: 'crowd',
    spawn: at(230, -110, 270),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-guard',
    side: 'british',
    unit: "Preston's party, 29th Regiment (7 shown; with Preston and White, nine)",
    character: 'redcoat-line-infantry',
    count: 7,
    formation: 'line',
    spawn: at(-40, 14, 90),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'regular' },
  },
  {
    id: 'g-witnesses',
    side: 'civilian',
    unit: 'Witnesses on the bench (5 shown)',
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'civilian-gentleman', 'civilian-farmer'],
    count: 5,
    formation: 'line',
    spawn: at(-124, -10, 90),
    behavior: 'idle',
    initial: false,
    stage: 'st-trial',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-court',
    side: 'civilian',
    unit: 'The bench and the jury (6 shown)',
    character: 'civilian-gentleman',
    count: 6,
    formation: 'line',
    spawn: at(-104, -24, 180),
    behavior: 'idle',
    initial: false,
    stage: 'st-trial',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-gallery',
    side: 'civilian',
    unit: 'People in the gallery (14 shown)',
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'civilian-gentleman', 'civilian-woman-working', 'sailor'],
    count: 14,
    formation: 'crowd',
    spawn: at(-112, 4, 0),
    behavior: 'crowd:z-gallery',
    initial: false,
    stage: 'st-trial',
    npc: { ...CROWD_NPC },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12). Shots are blockout positions.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: 150, y: 5, z: -20 }, lookAt: { x: 60, y: 4, z: -10 }, seconds: 12 },
  { from: { x: -60, y: 4, z: 30 }, lookAt: { x: -40, y: 3, z: 14 }, seconds: 12 },
  { from: { x: -240, y: 3, z: -120 }, lookAt: { x: -262, y: 2, z: -150 }, seconds: 12 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: -120, y: 3, z: 40 }, lookAt: { x: -110, y: 6, z: 0 }, seconds: 14 },
      { from: { x: 120, y: 5, z: -20 }, lookAt: { x: 60, y: 4, z: -10 }, seconds: 14 },
      { from: { x: -60, y: 30, z: 80 }, lookAt: { x: 40, y: 0, z: 0 }, seconds: 14 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): three primary, four optional
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-bee',
    text: 'Join the circle and decide where you stand.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-circle',
    completeWhen: flag('n1-done'),
  },
  {
    id: 'o-survive',
    text: 'Stay alive through the shots on King Street.',
    kind: 'primary',
    marker: 'm-ring',
    completeWhen: flag('survived'),
  },
  {
    id: 'o-testify',
    text: 'Give your account at the trial, in the words of the record.',
    kind: 'primary',
    marker: 'm-stand',
    completeWhen: all(flag('testified'), not(flag('declined'))),
    failWhen: flag('declined'),
  },
  {
    id: 'o-circle',
    text: 'Keep the spinning circle together.',
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-circle',
    completeWhen: all(flag('n1-done'), not(flag('pressed'))),
    failWhen: flag('pressed'),
  },
  {
    id: 'o-neighbour',
    text: 'Shield a neighbour when the shots come.',
    kind: 'optional',
    completeWhen: flag('shielded'),
  },
  {
    id: 'o-carry',
    text: 'Carry a wounded man out of the street.',
    kind: 'optional',
    marker: 'm-wounded',
    completeWhen: flag('carried'),
  },
  {
    id: 'o-hear',
    text: 'Hear what the other witnesses say.',
    kind: 'optional',
    marker: 'm-bench',
    completeWhen: flag('heard'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best: snowballs and insults at the sentry and sailors pushing forward are documented acts of the
// crowd, and Prince's words are the record. N1 and N4 have no historical option on purpose: no
// source places the bee in Boston and no source says what any one man did when the shots came
// (the validator's two accepted warnings). Nothing here changes anything outside M8 (the choices
// never change M9).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-bee',
    prompt:
      'The shopkeeper is at the door with English cloth, and the circle has turned to look at you.',
    speaker: 'narrator',
    options: [
      {
        id: 'pledge',
        label: 'Join the circle and pledge to wear homespun',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You joined the circle and pledged to wear homespun.',
        do: [say('d-n1-pledge'), setFlag('pledged'), setFlag('n1-done')],
      },
      {
        id: 'press',
        label: 'Press the shopkeeper to stop selling English goods',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You pressed the shopkeeper to stop selling English goods.',
        do: [say('d-n1-press'), setFlag('pressed'), setFlag('n1-done')],
      },
      {
        id: 'stay',
        label: 'Stay out of it',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stayed out of it.',
        do: [say('d-n1-stay'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You said nothing, and the shopkeeper took her cloth away.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-sentry',
    prompt: 'Snowballs are flying at the sentry. A youth in front has one in his hand.',
    speaker: 'narrator',
    options: [
      {
        id: 'walk',
        label: 'Turn away and keep to the edge of the street',
        tone: 'heroic',
        gradeWeight: 0.75,
        summary: 'You turned away and kept to the edge of the street.',
        do: [say('d-n2-walk'), setFlag('n2-done')],
      },
      {
        id: 'shout',
        label: 'Shout with the crowd',
        detail: 'Insults were shouted at the soldiers, the Park Service says.',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You shouted at the soldiers with the crowd.',
        do: [say('d-n2-shout'), setFlag('shouted'), setFlag('n2-done')],
      },
      {
        id: 'snowball',
        label: 'Throw a snowball',
        detail: 'Snowballs were thrown, Tudor wrote.',
        tone: 'dark',
        historical: true,
        gradeWeight: -0.75,
        summary: 'You threw a snowball at the Custom House door.',
        do: [say('d-n2-snowball'), setFlag('thrown'), setFlag('n2-done')],
      },
      {
        id: 'between',
        label: 'Stand between the youth and the sentry',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You stood between a youth and the sentry.',
        do: [say('d-n2-between'), setFlag('between'), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'You stood and stared while the crowd decided for you.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-line',
    prompt: 'The soldiers have formed a line before the Custom House. Where do you stand?',
    speaker: 'narrator',
    options: [
      {
        id: 'stay',
        label: 'Stay where you are in the crowd',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stayed where you were in the crowd.',
        do: [say('d-n3-stay'), setFlag('n3-done')],
      },
      {
        id: 'push',
        label: 'Push forward with the sailors',
        detail: 'Sailors with clubs came up to King Street, the Park Service says.',
        tone: 'dark',
        historical: true,
        gradeWeight: -1,
        summary: 'You pushed forward with the sailors.',
        do: [say('d-n3-push'), setFlag('pushed'), setFlag('n3-done')],
      },
      {
        id: 'leave',
        label: 'Go for the town watch',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You left the crowd and went for the town watch.',
        do: [
          say('d-n3-leave'),
          setFlag('left'),
          setFlag('n3-done'),
          show('m-watch'),
          startTimer('t-volley', 45),
        ],
      },
      {
        id: 'strike',
        label: 'Strike at a soldier',
        detail: 'Ends the mission: a what-if.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You struck at a soldier, and the volley followed at once.',
        do: [say('d-wi-strike'), end('o-wi-strike')],
      },
    ],
    hesitate: {
      summary: 'You were still deciding when the street went quiet.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-shot',
    prompt: 'The soldiers are bringing their guns up. You have seconds.',
    speaker: 'narrator',
    options: [
      {
        id: 'duck',
        label: 'Drop to the snow',
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You dropped to the snow.',
        do: [say('d-n4-duck'), setFlag('ducked'), setFlag('n4-done'), startTimer('t-volley', 6)],
      },
      {
        id: 'shield',
        label: 'Pull your neighbour down beside you',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You pulled your neighbour down into the snow.',
        do: [
          say('d-n4-shield'),
          setFlag('shielded'),
          setFlag('n4-done'),
          startTimer('t-volley', 6),
        ],
      },
      {
        id: 'run',
        label: 'Run for the lane',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.25,
        summary: 'You ran for the lane.',
        do: [
          say('d-n4-run'),
          setFlag('ran'),
          show('m-lane'),
          setFlag('n4-done'),
          startTimer('t-volley', 11),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and dropped into the snow at the first shot.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('ducked'), setFlag('n4-done'), startTimer('t-volley', 6)],
    },
  },
  {
    id: 'n-testify',
    prompt:
      'You are called to the stand. The court asks what you saw and heard on the night of 5 March.',
    speaker: 'narrator',
    options: [
      {
        id: 'heard',
        label: 'Say only what you heard and saw',
        detail: 'The record has Prince say that he heard no orders given to fire.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You said only what you heard and saw, as the record has Newton Prince say.',
        do: [say('d-n5-heard'), setFlag('testified'), setFlag('n5-done')],
      },
      {
        id: 'more',
        label: 'Add what you think of it',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You began to add what you thought, and the court cut you short.',
        do: [say('d-n5-more'), setFlag('testified'), setFlag('added'), setFlag('n5-done')],
      },
      {
        id: 'decline',
        label: 'Decline to speak',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You declined to speak. The record shows that Newton Prince testified.',
        do: [say('d-n5-decline'), setFlag('declined'), setFlag('n5-done')],
      },
    ],
    hesitate: {
      summary: 'You waited at the stand until the clerk called you again, then spoke.',
      gradeWeight: -0.25,
      do: [say('d-n5-heard'), setFlag('testified'), setFlag('n5-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene or card is a hold, so the actions after it
// wait for it to end. Nobody carries a weapon.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- Segment 1: the bee, February 1770 ---
  {
    id: 'tr-start',
    when: objective('o-bee', 'active'),
    do: [
      switchRole('seg-woman'),
      checkpoint('cp-bee'),
      sound('snd-spinning-wheel', 'm-circle'),
      say('d-bee-start'),
      startTimer('t-shop', 26),
    ],
  },
  {
    id: 'tr-shop',
    when: all(timer('t-shop'), done('d-bee-start')),
    do: [
      spawnActor('shopkeeper'),
      behave('shopkeeper', 'goto:m-door'),
      sound('snd-door-knock', 'm-door'),
      say('d-shop'),
    ],
  },
  {
    id: 'tr-n1',
    when: all(done('d-shop'), inZone('z-circle')),
    do: [startChoice('n-bee')],
  },
  { id: 'tr-bee-wait', when: done('d-shop'), do: [startTimer('t-bee-nudge', 25)] },
  {
    // A player who has not gone to the circle yet hears the host once; one in the circle has the
    // choice card, so no line is added then.
    id: 'tr-bee-nudge',
    when: all(timer('t-bee-nudge'), not(inZone('z-circle')), not(flag('n1-done'))),
    do: [say('d-bee-nudge')],
  },
  {
    id: 'tr-bee-after',
    when: flag('n1-done'),
    do: [behave('shopkeeper', 'retreat:p-shop-out'), say('d-bee-end'), startTimer('t-bee-end', 6)],
  },
  // --- Main: King Street, 5 March ---
  {
    id: 'tr-street',
    when: all(timer('t-bee-end'), done('d-bee-end')),
    do: [
      SEIDER_CARD,
      despawn('g-bee'),
      despawnActor('host'),
      despawnActor('neighbour-w'),
      despawnActor('shopkeeper'),
      switchRole('main'),
      STREET_CARD,
      hour(20.2, 1),
      ...MAIN_CAST.map(spawnActor),
      spawn('g-crowd'),
      behave('shipmate', 'goto:m-ring'),
      objectiveOn('o-survive'),
      objectiveOn('o-neighbour'),
      objectiveOn('o-carry'),
      checkpoint('cp-street'),
      sound('snd-crowd-murmur', 'm-ring'),
      say('d-street'),
    ],
  },
  {
    id: 'tr-street-walk',
    when: all(inZone('z-street-walk'), done('d-street'), not(flag('n2-done'))),
    do: [say('d-street-walk')],
  },
  {
    id: 'tr-sentry',
    when: inZone('z-ring'),
    do: [sound('snd-snowball-thud', 'm-sentry'), say('d-sentry'), startTimer('t-attucks', 18)],
  },
  {
    id: 'tr-attucks',
    when: all(timer('t-attucks'), done('d-sentry')),
    do: [
      spawn('g-sailors'),
      spawnActor('attucks'),
      behave('g-sailors', 'goto:m-ring-east'),
      behave('attucks', 'goto:m-ring-east'),
      sound('snd-crowd-roar', 'm-ring-east'),
      say('d-attucks'),
    ],
  },
  { id: 'tr-n2', when: done('d-attucks'), do: [startChoice('n-sentry')] },
  {
    id: 'tr-preston',
    when: flag('n2-done'),
    do: [
      checkpoint('cp-sentry'),
      spawnActor('preston'),
      spawn('g-guard'),
      behave('preston', 'goto:m-line'),
      behave('g-guard', 'line-advance:m-line'),
      sound('snd-bells-alarm', 'm-mainguard'),
      hour(20.7, 20),
      say('d-preston'),
      startTimer('t-line', 16),
    ],
  },
  {
    id: 'tr-line',
    when: all(timer('t-line'), done('d-preston')),
    do: [behave('g-guard', 'line-hold'), say('d-line')],
  },
  { id: 'tr-n3', when: done('d-line'), do: [startChoice('n-line')] },
  {
    // Everyone who stayed gets the second card; the one who left is already walking to the watch.
    id: 'tr-n4',
    when: all(flag('n3-done'), not(flag('left'))),
    do: [checkpoint('cp-line'), startChoice('n-shot')],
  },
  // --- The shots. The volley is scripted: no soldier targets anyone; the cue and the casualties
  // are the data. The struck test reads live zones at the moment the flag turns on. ---
  {
    id: 'tr-volley',
    when: timer('t-volley'),
    do: [
      setFlag('volley'),
      startTimer('t-safe', 2),
      hour(21.05, 1),
      sound('snd-shots-ragged', 'm-line'),
      say('d-volley'),
      casualty('attucks', 'dead'),
      casualty('g-crowd', 'dead', 2),
      casualty('g-crowd', 'wounded', 3),
      casualty('wounded', 'wounded'),
    ],
  },
  { id: 'tr-safe', when: timer('t-safe'), do: [setFlag('aftermath')] },
  {
    id: 'tr-after',
    when: all(flag('aftermath'), done('d-volley')),
    do: [
      setFlag('survived'),
      checkpoint('cp-after'),
      hide('m-watch'),
      hide('m-lane'),
      show('m-wounded'),
      sound('snd-bells-alarm', 'm-ring'),
      behave('preston', 'retreat:p-guard-back'),
      behave('g-guard', 'retreat:p-guard-back'),
      say('d-after'),
      startTimer('t-after-wounded', 22),
    ],
  },
  {
    id: 'tr-wounded',
    when: all(timer('t-after-wounded'), done('d-after')),
    do: [say('d-wounded'), startTimer('t-street', 40)],
  },
  {
    id: 'tr-carry',
    when: interact('wounded'),
    do: [
      setFlag('carrying'),
      { do: 'pair', kind: 'assist', actor: 'wounded', with: ['player'] },
      hide('m-wounded'),
      show('m-lane-door'),
    ],
  },
  {
    id: 'tr-carry-done',
    when: all(flag('carrying'), inZone('z-houses', 'wounded')),
    do: [
      { do: 'unpair', actor: 'wounded' },
      hide('m-lane-door'),
      setFlag('carried'),
      say('d-carried'),
    ],
  },
  {
    id: 'tr-end-street',
    when: all(timer('t-street'), done('d-wounded')),
    do: [say('d-end-street'), startTimer('t-trial', 14)],
  },
  // --- Segment 3: the court, October 1770. One list: cutscene-free stage handoff, then the role. ---
  {
    id: 'tr-trial',
    when: all(timer('t-trial'), done('d-end-street')),
    do: [
      despawn('g-crowd'),
      despawn('g-sailors'),
      despawn('g-guard'),
      ...[...MAIN_CAST, 'preston', 'attucks'].map(despawnActor),
      { do: 'enterStage', stage: 'st-trial' },
      switchRole('seg-prince'),
      spawn('g-witnesses'),
      spawn('g-court'),
      spawn('g-gallery'),
      spawnActor('preston-dock'),
      objectiveOn('o-testify'),
      objectiveOn('o-hear'),
      show('m-bench'),
      show('m-stand'),
      checkpoint('cp-trial'),
      sound('snd-courtroom-murmur'),
      say('d-prince-card'),
    ],
  },
  {
    id: 'tr-bench',
    when: interact('m-bench'),
    do: [setFlag('heard'), hide('m-bench'), say('d-bench')],
  },
  {
    id: 'tr-n5',
    when: all(inZone('z-stand'), done('d-prince-card')),
    do: [{ do: 'startChoice', node: 'n-testify' }],
  },
  // --- The close ---
  {
    id: 'tr-end-heard',
    when: all(flag('n5-done'), not(flag('declined')), not(flag('added'))),
    do: [cutscene('c-end'), end('o-pass-testified')],
  },
  {
    id: 'tr-end-added',
    when: all(flag('n5-done'), flag('added')),
    do: [cutscene('c-end'), end('o-pass-added')],
  },
  {
    id: 'tr-end-silent',
    when: all(flag('n5-done'), flag('declined')),
    do: [cutscene('c-end'), end('o-pass-silent')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 22 February 1770 a customs man, Ebenezer Richardson, fired into a crowd outside an importer's shop, and Christopher Seider, eleven, died. On the night of 5 March, boys threw snowballs at the sentry at the Custom House on King Street. Captain Thomas Preston came with soldiers; a shot rang out, then a volley. Five men died: Samuel Gray, James Caldwell, Crispus Attucks, Samuel Maverick and Patrick Carr. Preston was tried from 24 October and found not guilty on 30 October. Six of the eight soldiers were acquitted; Hugh Montgomery and Matthew Kilroy were convicted of manslaughter and branded on the thumb. Newton Prince, a free Black man, testified for the defense that he heard no orders given to fire.";

const DRAMATIZED: string[] = [
  'The woman, her household, the shopkeeper, the sailor, the shipmate, the youth, the neighbour and the wounded man are invented, and no source places a spinning bee in Boston.',
  "Who called 'fire' is not known: witnesses disagreed, and the game never says whose voice it was.",
  'Prince says only what the record has him say; his thoughts are not recorded.',
];

const LIMITS: string[] = [
  'Who gave the order to fire. Six witnesses at Preston\'s trial put the word in his mouth; others heard "fire" and could not say whose it was; Preston said he told the men "don\'t fire, stop your firing." Tudor wrote that "the captain commanded the soldiers to fire," and the jury found that the evidence did not show Preston gave the order. The count of six comes from the research notes, not from a page re-read for this game; the Famous Trials page was read for Wyatt, Palmes, Bliss, Preston\'s deposition and Prince.',
  'What Attucks did. The Park Service puts him at the head of sailors with clubs and says onlookers saw him lean on a cordwood club. Witnesses at the soldiers\' trial disagreed, and some said he grabbed at a bayonet; that testimony was not re-read here. The Park Service says "mixed African and Indigenous ancestry"; no source opened names a nation, so none is named. He speaks no line because none is recorded.',
  "The courtroom. No page opened says where the trials were held: the Park Service, the Massachusetts Historical Society and Famous Trials are all silent, and a search listing of the Adams Papers names Suffolk Superior Court, Boston. The game builds the room at the Town House because that building is on the crop. The Town House is the game's choice.",
  'Newton Prince\'s words. The Park Service has him say he "heard no orders given to fire." Famous Trials prints "I have heard no Orders given to fire, only the people in general cried fire." Bell quotes the record for the sticks and the snowballs and does not say which of the two trials each remark belongs to, so the game does not either. A search result says Hodgson\'s shorthand of the Preston trial did not survive; it was not checked on that page.',
  "Prince's life. Bell says he was enslaved when he married in 1761, free by March 1767, a member of Old South Meeting, a defense witness at both trials, and left for Halifax in March 1776 and then London, where he drew a pension of ten pounds a year until 1819. No portrait was opened, so the segment shows no face.",
  'The spinning bee. No page opened places a bee in Boston this winter. The Trust quotes a 1767 Massachusetts report and an undated line about omitting tea; a search found the Lexington meeting of 31 August 1769. The figure of 300 Boston women found on a secondary page is not used. The option marked historical at the bee, pledging to wear homespun, is the likeliest reading of what a woman of the town might do; no source records a Boston bee or what any woman did at one.',
  'The Seider shooting. The Park Service page gives the shooting and the boy\'s age but only "February 1770" for the date. The date of 22 February, "customs man" and the shop of Theophilus Lillie rest on that page plus search results, which also call Richardson an informer and give Seider\'s age as 10, 11 and 12. The game says eleven, as the Park Service does, and names Lillie nowhere. No scene is shown.',
  'The size of the crowd and of the guard. No source gives the crowd. Tudor counts eight or nine soldiers; the Park Service names Preston and eight others and says seven fired in one place and eight in another. The game says "the soldiers" and shows nine with Preston and White. The option marked historical when the guns come up, running for the lane, is the likeliest reading for a person in front of a volley; no source in hand records what any one person in the crowd did. The options marked historical at the sentry and at the line (shouting, throwing snowballs, pushing forward) follow what witnesses say the crowd did as a group; none says that any one person did them.',
  "The weather and the moon. The Park Service says a light snow covered the streets; Calef, in the Famous Trials evidence, says the moon shone. The sky is the game's choice, and the moon about 60 percent lit is computed, not recorded.",
  "The street. The Custom House, the Main Guard and the Town House are placed about 100 m apart by estimate and the lane, the watch house and the sailors' route are the game's. Each is folded into a 0.54 km2 crop.",
  "What the game leaves out because no page opened has it. The barber's apprentice of later tellings, doctors at the Main Guard, Revere's engraving (a piece of propaganda, not staged), the ropewalk fight of 2 March (stated in one line, taken from the research notes and not re-read), and the funeral procession of 8 March, which the Park Service puts at 10,000.",
  "Words not re-read for this game. Carr's dying words, the names of the five dead, Preston's arrest after three, Tudor's account of Hutchinson at ten and the crowd's dispersal about one, and the verdict dates come from the research notes or from a reading tool's summary of the Tudor page. The phrase attributed to John Adams, \"a motley rabble of saucy boys, Negroes, and mulattos,\" is not on the Park Service trial page read for this game and is not used.",
  "The shipmate's and the host's lines, the shopkeeper's, the youth's and every line of the player outside the Prince segment are invented. Lillie and the Seider scene are cards only.",
];

const SOURCES: SourceRef[] = [
  NPS_MASSACRE,
  NPS_TRIAL,
  NPS_ATTUCKS,
  FT_EVIDENCE,
  TUDOR,
  BELL_PRINCE,
  ABT_DAUGHTERS,
  MHS_TRIALS,
];

export const M8: MissionDef = {
  schemaVersion: 3,
  id: 'a3-king-street',
  act: 3,
  order: 8,
  title: 'King Street',
  date: { start: '1770-02-01', end: '1770-10-30', label: 'March 5, 1770' },
  place: {
    name: PLACE_NAME,
    region: REGION,
    // A reference-site coordinate for the town, not a survey point.
    lat: 42.3601,
    lon: -71.0589,
  },
  role: SAILOR,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-04-boston',
    terrain: 'set-04-boston-m2',
    sizeMeters: [900, 600],
    spawn: at(210, -70, 270),
    zones,
    markers,
    paths,
  },
  stages,
  segments,
  // The bee is the first segment: the mission opens on winter afternoon light.
  environment: { startHour: 14.5, weather: 'clear', season: 'winter' },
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
      // The struck test reads the live zone at the moment the flag turns on, so there is no race:
      // anyone in the line of fire who has not dropped or shielded is hit. `aftermath` closes
      // the window two seconds after the volley.
      id: 'fc-struck',
      when: all(
        flag('volley'),
        not(flag('aftermath')),
        inZone('z-fire'),
        not(any(flag('ducked'), flag('shielded'))),
      ),
      outcome: 'o-fail-struck',
      message:
        'You were still in front of the soldiers when they fired. The five men who died that night are named people, and you are none of them; in this game, being struck ends the run.',
    },
  ],
  checkpoints: [
    { id: 'cp-bee', label: 'The front room, February' },
    { id: 'cp-street', label: 'King Street, the night of 5 March' },
    { id: 'cp-sentry', label: 'The Custom House, the soldiers coming' },
    { id: 'cp-line', label: 'In front of the line' },
    { id: 'cp-after', label: 'King Street, after the shots' },
    { id: 'cp-trial', label: 'The courtroom, October' },
  ],
  outcomes: [
    {
      id: 'o-pass-testified',
      kind: 'pass',
      title: 'What the Record Says',
      summary:
        'You lived through the night on King Street and, as Newton Prince, said only what he is recorded to have said: that no orders to fire were heard.',
    },
    {
      id: 'o-pass-added',
      kind: 'pass',
      title: 'More Than He Said',
      summary:
        'You lived through the night, but at the stand you began to add what you thought. The record has Newton Prince give only what he heard and saw.',
      gradeCap: 'B',
    },
    {
      id: 'o-pass-silent',
      kind: 'pass',
      title: 'No Word',
      summary:
        "You lived through the night but declined to testify. The record shows that Newton Prince testified, at Preston's trial and at the soldiers'.",
      gradeCap: 'C',
    },
    {
      id: 'o-fail-struck',
      kind: 'fail',
      title: 'In Front of the Line',
      summary:
        'You were in front of the soldiers when they fired. The five who died were named people, and you were not one of them.',
    },
    {
      id: 'o-wi-strike',
      kind: 'whatif',
      title: 'The First Blow',
      summary:
        'You struck at a soldier. Witnesses disagreed about what struck the soldier who fired first, and no source says who threw or swung what.',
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
