import { captionDurationMs } from '../captions';
import type {
  Action,
  ActorDef,
  CaptionLine,
  CardDef,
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
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M10, The Midnight Ride (18 to 19 April 1775). Source of truth for the beats, numbers and
 * wording is docs/missions/m10-midnight-ride.md; every caption id below (i01, a01 ...) is
 * the script's id. Rulings: docs/decisions/0012-slice-script-rulings.md, S-1 to S-14.
 *
 * Coordinates are map-local metres, origin at the map centre, +x east, -z north. The script
 * gives offsets from each crop's south-west corner (east, north); `s1` and `s2` convert them.
 *   Stage 1 (crop M1, 820 x 1170 m):  x = east - 410,  z = 585 - north
 *   Stage 2 (crop M2 plus the tile strip, 1030 x 1206 m): the M2 crop fills the north part,
 *   x = east - 515, z = 287 - north. The three road tiles (R1 Neck, R2 Medford, R3 Menotomy,
 *   300 x 300 m each) lie in a strip along the south edge, z 295 to 595, R1 east, R3 west.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const s1 = (east: number, north: number): Vec3 => v(east - 410, 585 - north);
const s2 = (east: number, north: number): Vec3 => v(east - 515, 287 - north);
const s1t = (east: number, north: number, heading?: number): Transform => {
  const p = s1(east, north);
  return at(p.x, p.z, heading);
};
const s2t = (east: number, north: number, heading?: number): Transform => {
  const p = s2(east, north);
  return at(p.x, p.z, heading);
};
const path = (id: string, points: Vec3[], loop?: boolean): PathDef =>
  loop === undefined ? { id, points } : { id, points, loop };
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
const atLeast = (name: string, value: number): Condition => ({
  kind: 'flagAtLeast',
  flag: name,
  value,
});
const timer = (name: string): Condition => ({ kind: 'timerElapsed', timer: name });
const interact = (target: string): Condition => ({ kind: 'interact', target });
const picked = (node: string, option: string): Condition => ({ kind: 'choice', node, option });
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
const addFlag = (name: string, by: number): Action => ({ do: 'addFlag', flag: name, by });
const detect: Action = { do: 'addDetection' };
const end = (outcome: string): Action => ({ do: 'endMission', outcome });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };

// ---------------------------------------------------------------------------
// Sources named on caption lines
// ---------------------------------------------------------------------------

const MHS: SourceRef = {
  title: 'Massachusetts Historical Society, Paul Revere to Jeremy Belknap, c. 1798',
  url: 'https://www.masshist.org/objects/cabinet/april2002/reveretranscription.htm',
};
const ABT: SourceRef = {
  title: "American Battlefield Trust, Paul Revere's Deposition, 1775",
  url: 'https://www.battlefields.org/learn/primary-sources/paul-reveres-deposition-1775',
};

// ---------------------------------------------------------------------------
// Captions. One entry per script id; `attested` marks wording a source carries.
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

const C = {
  // 0 Intro
  i01: l(
    'narrator',
    'For three days the army has drilled its flank companies in new maneuvers.',
    'neutral',
  ),
  i02: l(
    'narrator',
    "Tonight they are ordered to the beach below the Common, with a day's food and no knapsacks.",
    'neutral',
  ),
  i03: l(
    'warren',
    'They go tonight, Paul. Grenadiers and light infantry, marching to the foot of the Common.',
    'determined',
  ),
  i04: l('warren', 'The boats are waiting for them there.', 'determined'),
  i05: l(
    'warren',
    'Hancock and Adams are at Lexington. They must hear it from a friend, and tonight.',
    'determined',
  ),
  i06: l('warren', 'Dawes has gone by the Neck. I want you on the water.', 'determined'),
  i07: l(
    'player',
    'If they stop me, the lanterns will tell Charlestown. Two, if they go by water.',
    'determined',
  ),
  i08: l('warren', 'Then go. Quickly, and quietly.', 'warm'),
  // 1a North End on foot
  a01: l('player', 'Show the signals.', 'determined', { ...whisper, attested: MHS }),
  a02: l('friend', 'Two lanterns, for the water. I will see to it.', 'determined', whisper),
  a03: l('player', 'Be careful. They are everywhere tonight.', 'afraid', whisper),
  a04: l('player', 'Boots and surtout. Then the boat.', 'determined', whisper),
  a05: l('sailor-1', 'Boats for the Common tonight, so they say.', 'neutral'),
  a06: l('sailor-2', 'Not our affair. Walk on.', 'neutral'),
  a07: l('sergeant', 'You there. Stand where you are. What is your business?', 'neutral'),
  a08: l('player', 'A tradesman, sergeant, going home.', 'neutral'),
  a09: l('sergeant', 'Then go home, and quickly. This is no night to be about.', 'contempt'),
  a10: l('sergeant', 'That is twice. You will come with me to the guard.', 'angry'),
  a11: l('rower-1', 'She is ready, Paul. The tide has just turned.', 'determined', whisper),
  a12: l('rower-2', 'The Somerset lies square in the ferry way.', 'afraid', whisper),
  a13: l('player', 'Then we pass to the eastward of her.', 'determined', {
    ...whisper,
    attested: MHS,
  }),
  // 1b The crossing and N1
  b01: l('rower-1', 'Easy pulls. Keep the splash down.', 'neutral', whisper),
  b02: l('player', 'The moon is rising behind us. Keep to the dark water.', 'neutral', whisper),
  b03: l('rower-2', 'Her boat. A lantern, off the bow.', 'afraid', whisper),
  b04: l('player', 'Slow and even. Keep her to the eastward.', 'determined', {
    ...whisper,
    attested: MHS,
  }),
  b05: l('rower-1', 'That is it. They have not seen us.', 'neutral', whisper),
  b06: l('player', 'Pull hard! Straight across!', 'determined'),
  b07: l('somerset-watch', 'Boat ahoy! Who goes there?', 'angry', shout),
  b08: l('rower-2', 'Down, Paul. Get down.', 'afraid', whisper),
  b09: l('player', 'Back off. We wait until they settle.', 'neutral', whisper),
  b10: l('rower-1', 'Every minute we lose, they gain.', 'exhausted', whisper),
  b11: l('player', 'Boat ahoy! I need a pass to the Charlestown shore!', 'afraid', shout),
  b12: l('somerset-watch', 'Stand by. We are sending a boat.', 'contempt'),
  b13: l('somerset-watch', 'Boat ahoy! Show yourselves!', 'angry', shout),
  b14: l('somerset-watch', 'Heave to, or we fire!', 'angry', shout),
  b15: l('rower-1', 'Charlestown. Go, Paul. We have you ashore.', 'determined', whisper),
  b16: l('player', 'My thanks, both of you.', 'warm'),
  // 1c Charlestown
  c01: l('conant', 'Paul! We saw the lights. They go by water, then.', 'surprised'),
  c01x: l(
    'larkin',
    'Colonel Conant has gone home. He took the lights for a rumor. Here is your horse.',
    'neutral',
  ),
  c02: l('player', 'By water, to the Cambridge shore, tonight. I need a horse.', 'determined'),
  c03: l('larkin', 'Take mine. A good horse, and sound. Do not spare him.', 'determined'),
  c04: l(
    'devens',
    'Revere, I passed nine or ten officers on the Lexington road after sunset. Mounted, armed, in no hurry.',
    'afraid',
  ),
  c05: l('player', 'Then I will watch for them. God keep you, gentlemen.', 'determined'),
  // 2a R1 Charlestown Neck and N2
  d01: l('player', 'Two horsemen, under a tree.', 'afraid', { attested: MHS }),
  d02: l('officer-neck-1', 'Halt there!', 'angry', shout),
  d03: l('player', 'Mystic road! Hup!', 'determined', shout),
  d04: l('officer-neck-2', 'After him! Cut him off at the road!', 'angry', shout),
  d05: l('officer-neck-1', 'Damn it, the horse is stuck fast!', 'angry', shout),
  d06: l('player', 'Medford, and every door on the way.', 'determined'),
  d07: l('player', 'Not yet. Back into the shadow.', 'afraid', whisper),
  d08: l('officer-neck-2', 'He is turning off! Ride him down!', 'angry', shout),
  d09: l('player', 'I cannot go that way. Back to the town.', 'sad'),
  d10: l('player', 'Officer! I can tell you where Adams and Hancock are.', 'afraid'),
  d11: l('officer-neck-1', 'Can you, now?', 'contempt'),
  d12: l('officer-neck-2', 'You there! Stop where you are!', 'angry', shout),
  // 2b R2 Medford and the road, N3
  e01: l('player', 'Captain! The Regulars are coming out!', 'determined'),
  e02: l('hall', 'How many, and by what road?', 'surprised'),
  e03: l(
    'player',
    'Their best companies, by water to Cambridge. They will march before dawn.',
    'determined',
  ),
  e04: l('hall', 'Then Medford will be on the road. Ride on, Revere.', 'determined'),
  e05: l('householder', 'Who knocks at this hour?', 'afraid'),
  e06: l('player', 'The Regulars are coming out! Light your lamp and pass it on.', 'determined'),
  e07: l('householder', 'I will pass it on. God speed you.', 'warm'),
  e08: l(
    'householder-loyalist',
    'Rest easy, sir. I will see that word goes where it should.',
    'contempt',
  ),
  e09: l('player', 'Take the side lanes, lad. Tell every door the Regulars are out.', 'determined'),
  e10: l('boy', 'Yes, sir!', 'surprised'),
  e11: l('player', 'Not a light on the road. They will learn it soon enough.', 'neutral'),
  e12: l('woman-farm', 'My husband is with the company. Is it the troops?', 'afraid'),
  e13: l('player', 'Yes. Send word to the next house.', 'determined'),
  // 2d Lexington arrival and N4
  g01: l(
    'munroe',
    'Halt! Who goes there? The family has gone to bed. You must not make a noise.',
    'determined',
  ),
  g02: l(
    'player',
    'Noise! You will have noise enough before long. The Regulars are coming out!',
    'angry',
    shout,
  ),
  g03: l('hancock', 'Is that Revere? Let him in.', 'surprised'),
  g04: l(
    'player',
    'Dr. Warren sent me. The troops go out by water tonight. I think they want you, gentlemen, or the stores at Concord.',
    'determined',
  ),
  g05: l('adams', 'Then we must not be taken, and the stores must be moved.', 'determined'),
  g06: l('hancock', "My papers are at Buckman's. Lowell will see to them.", 'determined'),
  g07: l('player', 'Where is Dawes?', 'neutral'),
  g08: l('adams', 'Not yet come. Rest a little, Mr. Revere.', 'warm'),
  g09: l('player', 'I will wait for Dawes. Two riders are safer than one.', 'determined'),
  g10: l('player', 'I cannot wait. Concord must hear of this.', 'determined'),
  g11: l('munroe', 'Take care on the road, sir.', 'neutral'),
  g12: l('player', 'I will stay and see you safely away.', 'warm'),
  g13: l('hancock', 'Then go with Lowell for the trunk when the light comes.', 'neutral'),
  g14: l('player', 'Is this how you guard Mr. Hancock? Snoring in the yard?', 'angry'),
  g15: l('munroe', 'Keep your voice down, sir!', 'angry'),
  g16: l('quincy', 'Mr. Revere, please help us carry what we can down to the cart.', 'afraid'),
  g17: l('lydia-hancock', 'The silver first, and the linen.', 'determined'),
  g18: l('player', 'At once, madam.', 'neutral'),
  h01: l(
    'dawes',
    'Paul. A long way round by the Neck and Cambridge. Have you told them?',
    'exhausted',
  ),
  h02: l('player', 'They know. We ride on to Concord, then.', 'determined'),
  // 3 Coda
  j01: l('prescott', 'Gentlemen, I am for Concord, and I know every house on this road.', 'warm'),
  j02: l('player', 'Dr. Prescott is a high Son of Liberty.', 'neutral', { attested: MHS }),
  j03: l('dawes', 'Then we ride three. Let us rouse the houses.', 'determined'),
  j04: l('officer-1', 'Stop! One more step and you are a dead man.', 'angry', {
    ...shout,
    attested: ABT,
  }),
  j05: l('mitchell', 'Paul Revere?', 'neutral', { attested: ABT }),
  j06: l('mitchell', 'Where have you come from, and at what hour did you leave Boston?', 'neutral'),
  j07: l(
    'player',
    'I am a man of truth. I left Boston at ten. Your boats ran aground, and five hundred of ours will be there soon.',
    'determined',
    { attested: ABT },
  ),
  j08: l('officer-2', 'Major, if the country is already roused...', 'afraid'),
  j09: l(
    'mitchell',
    'We are going toward your friends. Run, or let us be insulted, and we shall blow your brains out.',
    'angry',
    { ...shout, attested: ABT },
  ),
  j10: l(
    'mitchell',
    'Then we shall carry you along and see if your friends are as silent.',
    'angry',
  ),
  j11: l('player', 'The stores are at Worcester. Concord has nothing.', 'afraid'),
  j12: l('mitchell', 'We shall see. And if you lie, sir, it is your brains.', 'contempt'),
  j13: l('player', 'The stores are at Concord, in the town, in barns and the courthouse.', 'sad'),
  j14: l('mitchell', 'Speak, or I will blow your brains out.', 'angry'),
  j15: l('mitchell', 'You will not ride with reins, sir.', 'neutral', { attested: ABT }),
  j16: l('officer-2', 'Guns, from the meetinghouse. Those are alarm guns, Major.', 'afraid'),
  j17: l('mitchell', "Sergeant, take that man's horse.", 'angry', { attested: ABT }),
  j18: l('mitchell', 'Let him go. We have no more use for him.', 'neutral'),
  j19: l('player', 'Then I walk. Hancock and Adams must be moved.', 'exhausted'),
  k01: l(
    'lowell',
    "Mr. Revere, Mr. Hancock's papers are in the tavern chamber. Will you come with me?",
    'determined',
  ),
  k02: l('player', 'Aye. Quickly.', 'determined'),
  k03: l('player', 'The Regulars. Upon a full march.', 'afraid', { attested: MHS }),
  k04: l('lowell', 'Take the trunk. Mind the militia on the Green.', 'determined'),
  // Road lines (added 2026-12-17, mission-feel pass): short narrator beats on the long ride legs.
  // They are not script ids; each plays once, from a zone on the leg (tr-road-*).
  v01: l('narrator', 'Medford sleeps behind its shutters. Only the horse is loud.', 'neutral'),
  v02: l(
    'narrator',
    'Menotomy. He wrote later that he alarmed almost every house on the road.',
    'neutral',
  ),
  v03: l('narrator', 'Dark farms, stone walls, a dog somewhere behind. Lexington is close.', 'neutral'),
  v04: l('narrator', 'Lexington. A guard of militia stands at the Clarke house.', 'neutral'),
  v05: l('narrator', 'Past one in the morning. Concord is six miles on.', 'neutral'),
  v06: l('narrator', 'Wet fields on both sides, and not a light in any window.', 'neutral'),
} as const satisfies Record<string, CaptionLine>;

type CaptionId = keyof typeof C;
const lines = (...ids: CaptionId[]): CaptionLine[] => ids.map((id) => C[id]);

/** Seconds a line is on screen at normal speed, from the engine's own rule. */
const sec = (id: CaptionId): number => Math.round(captionDurationMs(C[id]) / 100) / 10;
const secs = (...ids: CaptionId[]): number =>
  Math.round(ids.reduce((sum, id) => sum + captionDurationMs(C[id]), 0) / 100) / 10;

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': lines('i01', 'i02', 'i03', 'i04', 'i05', 'i06', 'i07', 'i08'),
  'a-signal': lines('a01', 'a02', 'a03'),
  'a-boots': lines('a04'),
  'a-sailors': lines('a05', 'a06'),
  'a-challenge': lines('a07', 'a08', 'a09'),
  'a-held': lines('a10'),
  'a-rowers': lines('a11', 'a12', 'a13'),
  'b-start': lines('b01', 'b02'),
  'b-lantern': lines('b03'),
  'b-slow': lines('b04', 'b05'),
  'b-hard': lines('b06', 'b07', 'b08'),
  'b-turnback': lines('b09', 'b10'),
  'b-irons': lines('b11', 'b12'),
  'b-hesitate': lines('b13'),
  'b-second-hail': lines('b14'),
  'b-landing': lines('b15', 'b16'),
  'c-conant': lines('c01', 'c02'),
  'c-larkin': lines('c03', 'c04', 'c05'),
  'c-larkin-gone': lines('c01x', 'c04', 'c05'),
  'd-sight': lines('d01', 'd02'),
  'd-wheel': lines('d03', 'd04'),
  'd-stuck': lines('d05'),
  'd-clear': lines('d06'),
  'd-wait': lines('d07', 'd08'),
  'd-turnback': lines('d09'),
  'd-inform': lines('d10', 'd11'),
  'd-stop': lines('d12'),
  'e-hall': lines('e01', 'e02', 'e03', 'e04'),
  'e-householder': lines('e05', 'e06', 'e07'),
  'e-loyalist': lines('e08'),
  'e-boy': lines('e09', 'e10'),
  'e-silent': lines('e11'),
  'e-woman': lines('e12', 'e13'),
  'g-arrival': lines('g01', 'g02', 'g03', 'g04', 'g05', 'g06', 'g07', 'g08'),
  // Revere's answer, then Dorothy Quincy and Lydia Hancock: one dialogue, so the lines follow each
  // other instead of showing together.
  'g-wait': lines('g09', 'g16', 'g17', 'g18'),
  'g-alone': lines('g10', 'g11'),
  'g-stay': lines('g12', 'g13'),
  'g-argue': lines('g14', 'g15'),
  'h-dawes': lines('h01', 'h02'),
  'j-prescott': lines('j01', 'j02', 'j03'),
  'j-capture': lines('j04', 'j05', 'j06'),
  'j-bluff': lines('j07', 'j08', 'j09'),
  'j-silent': lines('j10'),
  'j-lie': lines('j11', 'j12'),
  'j-stores': lines('j13'),
  'j-pistol': lines('j14'),
  'j-release': lines('j15', 'j16', 'j17', 'j18', 'j19'),
  'k-lowell': lines('k01', 'k02'),
  'k-chamber': lines('k03'),
  'k-trunk': lines('k04'),
  'v-medford': lines('v01'),
  'v-menotomy-a': lines('v02'),
  'v-menotomy-b': lines('v03'),
  'v-lexington': lines('v04'),
  'v-coda-a': lines('v05'),
  'v-coda-b': lines('v06'),
};

// ---------------------------------------------------------------------------
// Roles, segments and cards
// ---------------------------------------------------------------------------

/** Paul Revere on foot. No weapon is fired in this mission; the pistol is a prop (0 rounds). */
const REVERE: RoleDef = {
  title: 'Paul Revere, silversmith and express rider',
  historicalFigure: 'revere-paul',
  sex: 'male',
  side: 'patriot',
  outfit: 'civilian-surtout',
  loadout: ['horse-pistol'],
  rounds: 0,
};
const REVERE_MOUNTED: RoleDef = { ...REVERE, mount: 'horse-bay' };

const REGION = 'Province of Massachusetts Bay';
const card = (start: string, label: string, place: string): CardDef => ({
  date: { start, label },
  place: { name: place, region: REGION },
});

/**
 * Tile handoffs. The schema has no teleport action, so each handoff is a segment with the
 * same man in the same clothes: `switchRole` moves the player to the segment spawn and
 * shows the segment's date and place card (the fade-and-card pattern of the script).
 */
const segments: SegmentDef[] = [
  {
    id: 'seg-neck',
    role: REVERE_MOUNTED,
    card: card('1775-04-18', 'April 18, 1775, about eleven at night', 'Charlestown Neck'),
    spawn: at(460, 445, 270),
  },
  {
    id: 'seg-medford',
    role: REVERE_MOUNTED,
    card: card('1775-04-18', 'April 18, 1775, near midnight', 'Medford'),
    spawn: at(140, 445, 270),
  },
  {
    id: 'seg-menotomy',
    role: REVERE_MOUNTED,
    card: card('1775-04-19', 'April 19, 1775, after midnight', 'Menotomy'),
    spawn: at(-200, 445, 270),
  },
  {
    id: 'seg-lexington',
    role: REVERE_MOUNTED,
    card: card('1775-04-19', 'April 19, 1775, around midnight', 'Lexington'),
    spawn: s2t(1015, 420, 270),
  },
  {
    id: 'seg-coda',
    role: REVERE_MOUNTED,
    card: card(
      '1775-04-19',
      'April 19, 1775, between one and two in the morning',
      'The Road to Concord',
    ),
    // On the Bay Road (z about -122 at x 20): the old (20, -135) put the rider on the meetinghouse
    // roof, 5 m from its centre (layout lm_lexington_meetinghouse at 28, -140), and stuck.
    spawn: at(20, -122, 270),
  },
  {
    id: 'seg-trunk',
    role: REVERE,
    card: card('1775-04-19', 'April 19, 1775, about half past four', 'Lexington'),
    spawn: at(60, -55, 0),
  },
];

const MARK_TEXT =
  'Near here, on Charlestown Common, an enslaved man named Mark was hung in chains in 1755. Revere used the place as a landmark.';

// ---------------------------------------------------------------------------
// Intro and cutscenes. Shot lengths come from the caption helper, not from the script's
// round numbers; the title card (4 s) and the roof pan (6 s) and the door cut (2 s) are fixed.
// ---------------------------------------------------------------------------

const INTRO_SHOTS = [
  { from: { x: 183, y: 55, z: 63 }, lookAt: 'm-common-lights', seconds: 4 },
  {
    from: { x: 183, y: 55, z: 63 },
    lookAt: 'm-common-lights',
    to: { x: 150, y: 52, z: 80 },
    seconds: secs('i01', 'i02'),
  },
  {
    from: { x: 200, y: 35, z: 200 },
    lookAt: 'm-steeple',
    to: { x: 260, y: 30, z: 210 },
    seconds: 6,
  },
  {
    from: { x: 243, y: 1.7, z: 388 },
    lookAt: 'm-warren',
    seconds: secs('i03', 'i04', 'i05', 'i06', 'i07', 'i08'),
  },
  { from: { x: 240, y: 1.7, z: 396 }, lookAt: 'm-friend', seconds: 2 },
];
const INTRO_SECONDS = Math.ceil(INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0));

// ---------------------------------------------------------------------------
// Stage 1 map: Boston North End and Charlestown (location set #4, crop M1)
// ---------------------------------------------------------------------------

const stage1Zones: ZoneDef[] = [
  circle('z-north-end', s1(700, 300), 160, 'North End streets'),
  circle('z-wharf', s1(630, 520), 45, 'The wharf'),
  circle('z-boat', s1(640, 560), 15, "Revere's boat"),
  circle('z-street-a', s1(720, 340), 70),
  circle('z-street-b', s1(650, 480), 60),
  circle('z-somerset-deck', s1(400, 730), 20),
  circle('z-n1-trigger', s1(570, 690), 25),
  circle('z-sweep-2', s1(400, 880), 40),
  circle('z-charlestown-landing', s1(280, 930), 25, 'Charlestown landing'),
  circle('z-landing', s1(285, 950), 40),
  circle('z-larkin', s1(150, 1000), 18, "Deacon Larkin's house"),
  circle('z-charlestown-road', s1(60, 1100), 25, 'The road out of Charlestown'),
];

const stage1Markers: MarkerDef[] = [
  { ...marker('m-friend', 'A friend near Old North', s1(690, 340)), side: 'friend' },
  marker('m-revere-door', 'Your house, for boots and surtout', s1(774, 78)),
  marker('m-boat', 'Your boat', 'z-boat'),
  marker('m-landing', 'Charlestown landing', 'z-charlestown-landing'),
  marker('m-larkin', "Deacon Larkin's horse", 'z-larkin'),
  marker('m-steeple', 'Old North Church', s1(708, 366), false),
  { ...marker('m-warren', 'Dr. Warren', s1(656, 196), false), side: 'friend' },
  marker('m-common-lights', 'The beach below the Common', s1(20, 60), false),
];

const stage1Paths: PathDef[] = [
  path('p-patrol-1', [s1(680, 300), s1(760, 300), s1(760, 380), s1(680, 380)], true),
  path('p-patrol-2', [s1(640, 430), s1(700, 470), s1(660, 520), s1(600, 490)], true),
  path('p-boat-route', [
    s1(640, 560),
    s1(600, 650),
    s1(520, 750),
    s1(430, 850),
    s1(330, 910),
    s1(280, 930),
  ]),
  path('p-somerset-boat', [s1(460, 860), s1(540, 800), s1(500, 720), s1(430, 790)], true),
  path('p-transport-lights', [s1(20, 60), s1(50, 90), s1(90, 120)]),
];

// ---------------------------------------------------------------------------
// Stage 2 map: Lexington (location set #5, crop M2) plus the three road tiles
// ---------------------------------------------------------------------------

const stage2Zones: ZoneDef[] = [
  // R1 Charlestown Neck (free movement, east tile)
  circle('z-neck-trigger', v(400, 445), 15),
  circle('z-neck', v(320, 430), 45),
  // Soft clay beside the causeway, not on it: the pursuer's horse bogs here, and so can a rider
  // who cuts the corner (script N2). Footing 0.7 (MHS: the pond; the depth is a game choice).
  { ...circle('z-clay-pond', v(270, 462), 13), footing: 0.7 },
  circle('z-r1-exit', v(215, 445), 18, 'Mystic road fork'),
  // R2 Medford
  circle('z-r2-fork', v(60, 445), 25, 'Medford bridge'),
  circle('z-r2-exit', v(-135, 445), 15),
  // R3 Menotomy
  circle('z-r3-exit', v(-475, 445), 15),
  // M2 Lexington
  circle('z-clarke-door', s2(850, 700), 20, 'Hancock-Clarke house'),
  circle('z-prescott-trigger', v(-110, -130), 30),
  circle('z-pasture-approach', v(-300, -125), 35),
  circle('z-pasture', v(-355, -123), 55),
  circle('z-green-edge', s2(585, 407), 12, 'The Green'),
  // Road-line triggers on the long ride legs (one caption each, once).
  circle('z-road-medford', v(-80, 445), 30),
  circle('z-road-menotomy-a', v(-290, 445), 30),
  circle('z-road-menotomy-b', v(-410, 445), 30),
  circle('z-road-lexington', s2(930, 540), 40),
  circle('z-road-coda-a', v(-30, -122), 22),
  circle('z-road-coda-b', v(-205, -125), 20),
];

const stage2Markers: MarkerDef[] = [
  marker('m-r1-exit', 'The Mystic road', 'z-r1-exit'),
  marker('m-r2-exit', 'The road to Menotomy', 'z-r2-exit'),
  marker('m-r3-exit', 'The Bay Road to Lexington', 'z-r3-exit'),
  marker('m-concord-road', 'The road to Concord', 'z-pasture-approach'),
  marker('m-hall-door', "Captain Hall's door", v(35, 420)),
  marker('m-farm-r2', 'A farmhouse door', v(-60, 470)),
  marker('m-farm-r3', 'A farmhouse door', v(-300, 465)),
  marker('m-r2-lane', 'The side lanes', v(-100, 480), false),
  marker('m-clarke', 'The Hancock-Clarke house', 'z-clarke-door'),
  marker('m-cart', 'The cart', s2(840, 700)),
  marker('m-bundle-1', 'Bundle of linen', s2(855, 695), false),
  marker('m-bundle-2', 'Bundle of silver', s2(857, 700), false),
  marker('m-bundle-3', 'Bundle of papers', s2(853, 703), false),
  // On the Green side of the tavern, 1.5 m off its collider (the kit box reaches 9.5 m north of the tavern's centre at (85, -93) with the forecourt and ell; interact reach is 2.6 m).
  marker('m-chamber', 'Buckman Tavern, upstairs chamber', s2(598, 391)),
  marker('m-trunk', "Hancock's trunk", s2(603.5, 391)),
  marker('m-green-edge', 'The edge of the Green', 'z-green-edge'),
  marker('m-pasture', 'The pasture road', v(-340, -125), false),
  marker('m-bay-road', 'The Bay Road, east', s2(1000, 420), false),
];

const stage2Paths: PathDef[] = [
  path('p-ride-r1', [v(460, 445), v(215, 445)]),
  path('p-ride-r2', [v(140, 445), v(-135, 445)]),
  path('p-ride-r3', [v(-200, 445), v(-475, 445)]),
  path('p-neck-chase-1', [v(325, 445), v(285, 448), v(262, 455)]),
  path('p-neck-chase-2', [v(315, 410), v(260, 430), v(225, 442)]),
  path('p-neck-cut', [v(315, 410), v(250, 440), v(220, 445)]),
  path('p-bay-east', [s2(1010, 400), s2(900, 400)], true),
  path('p-dawes-arrival', [s2(1020, 600), s2(960, 560), s2(890, 470), s2(855, 705)]),
  path('p-prescott', [s2(670, 450), s2(430, 415), s2(300, 410), s2(260, 405)]),
];

// ---------------------------------------------------------------------------
// Cast
// ---------------------------------------------------------------------------

function actor(
  id: string,
  name: string,
  character: string,
  side: ActorDef['side'],
  spawn: Transform,
  behavior: string,
  extra: Partial<ActorDef> = {},
): ActorDef {
  return { id, name, character, side, spawn, behavior, ...extra };
}
const onRoad = { stage: 's-ride' } as const;

const actors: ActorDef[] = [
  // Stage 1: Boston, the river and Charlestown
  actor(
    'warren',
    'Dr. Joseph Warren',
    'civilian-gentleman',
    'patriot',
    s1t(656, 196, 90),
    'scripted',
    { historicalFigure: 'warren-joseph' },
  ),
  actor('friend', 'A friend', 'civilian-artisan', 'patriot', s1t(690, 340, 270), 'idle'),
  actor(
    'rower-1',
    'A friend at the oars',
    'civilian-artisan',
    'patriot',
    s1t(642, 556, 0),
    'scripted',
  ),
  actor(
    'rower-2',
    'A friend at the oars',
    'civilian-artisan',
    'patriot',
    s1t(638, 556, 0),
    'scripted',
  ),
  actor(
    'sergeant',
    'A sergeant of the guard',
    'redcoat-sergeant',
    'british',
    // Leads patrol 1: on the same loop, two file slots (3.2 m) ahead of the privates, so he is
    // not standing in their place (script 8.2: one sergeant and three privates).
    s1t(683.2, 300, 90),
    'patrol:p-patrol-1',
  ),
  actor('sailor-1', 'A seaman ashore', 'sailor', 'british', s1t(625, 515, 180), 'crowd:z-wharf'),
  actor('sailor-2', 'A seaman ashore', 'sailor', 'british', s1t(635, 525, 180), 'crowd:z-wharf'),
  actor(
    'somerset-watch',
    'The lookout',
    'naval-watch',
    'british',
    s1t(400, 730, 90),
    'guard:z-somerset-deck',
  ),
  actor(
    'conant',
    'Col. William Conant',
    'civilian-gentleman',
    'patriot',
    s1t(290, 960, 180),
    'idle',
    { historicalFigure: 'conant-william' },
  ),
  actor(
    'larkin',
    'Deacon John Larkin',
    'civilian-artisan',
    'patriot',
    s1t(150, 1000, 180),
    'idle',
    { historicalFigure: 'larkin-john' },
  ),
  actor('devens', 'Richard Devens', 'civilian-gentleman', 'patriot', s1t(160, 1005, 180), 'idle', {
    historicalFigure: 'devens-richard',
  }),
  // Stage 2, R1: the Neck
  actor(
    'officer-neck-1',
    'A British officer',
    'redcoat-officer',
    'british',
    at(325, 445, 90),
    'stop-travellers:z-neck',
    { stage: 's-ride', mount: 'horse-officer' },
  ),
  actor(
    'officer-neck-2',
    'A British officer',
    'redcoat-officer',
    'british',
    at(315, 410, 90),
    'stop-travellers:z-neck',
    { stage: 's-ride', mount: 'horse-officer' },
  ),
  // Stage 2, R2 and R3: the road
  actor('hall', 'Capt. Isaac Hall', 'militia-man', 'patriot', at(35, 420, 180), 'idle', {
    ...onRoad,
    historicalFigure: 'hall-isaac',
  }),
  actor(
    'householder',
    'A householder',
    'civilian-farmer',
    'patriot',
    at(-60, 470, 180),
    'idle',
    onRoad,
  ),
  actor(
    'householder-loyalist',
    'A householder',
    'civilian-farmer',
    'loyalist',
    at(-110, 410, 0),
    'idle',
    onRoad,
  ),
  actor(
    'woman-farm',
    'A farm wife',
    'civilian-woman-working',
    'patriot',
    at(-300, 465, 180),
    'idle',
    onRoad,
  ),
  actor('boy', 'A boy', 'civilian-boy', 'patriot', at(55, 470, 270), 'idle', onRoad),
  // Stage 2, M2: Lexington
  actor(
    'munroe',
    'Sgt. William Munroe',
    'militia-man',
    'patriot',
    s2t(853, 692, 180),
    'guard:z-clarke-door',
    { ...onRoad, historicalFigure: 'munroe-william' },
  ),
  actor(
    'hancock',
    'John Hancock',
    'civilian-gentleman',
    'patriot',
    s2t(860, 745, 180),
    'scripted',
    { ...onRoad, historicalFigure: 'hancock-john' },
  ),
  actor('adams', 'Samuel Adams', 'civilian-gentleman', 'patriot', s2t(845, 738, 180), 'scripted', {
    ...onRoad,
    historicalFigure: 'adams-samuel',
  }),
  actor(
    'quincy',
    'Dorothy Quincy',
    'civilian-woman-middling',
    'patriot',
    s2t(840, 722, 180),
    'idle',
    { ...onRoad, historicalFigure: 'quincy-dorothy' },
  ),
  actor(
    'lydia-hancock',
    'Lydia Hancock',
    'civilian-woman-middling',
    'patriot',
    s2t(865, 715, 180),
    'idle',
    { ...onRoad, historicalFigure: 'hancock-lydia' },
  ),
  actor('dawes', 'William Dawes', 'civilian-artisan', 'patriot', s2t(1022, 610, 200), 'idle', {
    ...onRoad,
    historicalFigure: 'dawes-william',
    mount: 'horse-saddle',
  }),
  actor(
    'prescott',
    'Dr. Samuel Prescott',
    'civilian-gentleman',
    'patriot',
    s2t(670, 450, 270),
    'idle',
    { ...onRoad, historicalFigure: 'prescott-samuel', mount: 'horse-saddle' },
  ),
  actor('lowell', 'John Lowell', 'civilian-gentleman', 'patriot', s2t(610, 372, 270), 'idle', {
    ...onRoad,
    historicalFigure: 'lowell-john',
  }),
  actor(
    'mitchell',
    'Maj. Edward Mitchell',
    'redcoat-officer',
    'british',
    at(-330, -120, 90),
    'stop-travellers:z-pasture',
    { ...onRoad, historicalFigure: 'mitchell-edward', mount: 'horse-officer' },
  ),
  actor(
    'officer-1',
    'A British officer',
    'redcoat-officer',
    'british',
    at(-335, -135, 90),
    'stop-travellers:z-pasture',
    { ...onRoad, mount: 'horse-officer' },
  ),
  actor(
    'officer-2',
    'A British officer',
    'redcoat-officer',
    'british',
    at(-335, -108, 90),
    'stop-travellers:z-pasture',
    { ...onRoad, mount: 'horse-officer' },
  ),
  actor(
    'officer-3',
    'A British officer',
    'redcoat-officer',
    'british',
    at(-350, -140, 90),
    'stop-travellers:z-pasture',
    { ...onRoad, mount: 'horse-officer' },
  ),
  actor(
    'officer-4',
    'A British officer',
    'redcoat-officer',
    'british',
    at(-350, -105, 90),
    'stop-travellers:z-pasture',
    { ...onRoad, mount: 'horse-officer' },
  ),
  actor(
    'officer-5',
    'A British officer',
    'redcoat-officer',
    'british',
    at(-365, -122, 90),
    'stop-travellers:z-pasture',
    { ...onRoad, mount: 'horse-officer' },
  ),
  actor(
    'officer-bay-1',
    'A British officer',
    'redcoat-officer',
    'british',
    s2t(1012, 380, 270),
    'idle',
    { ...onRoad, mount: 'horse-officer' },
  ),
  actor(
    'officer-bay-2',
    'A British officer',
    'redcoat-officer',
    'british',
    s2t(1012, 372, 270),
    'idle',
    { ...onRoad, mount: 'horse-officer' },
  ),
];

const groups: GroupDef[] = [
  {
    id: 'g-north-end',
    side: 'civilian',
    unit: 'Townspeople of the North End',
    character: 'civilian-artisan',
    count: 6,
    formation: 'crowd',
    spawn: s1t(700, 300),
    behavior: 'crowd:z-north-end',
  },
  {
    id: 'g-patrol-1',
    side: 'british',
    unit: 'Army foot patrol',
    character: 'redcoat-line-infantry',
    loadout: ['brown-bess-long', 'bayonet'],
    count: 3,
    formation: 'patrol',
    spawn: s1t(680, 300, 90),
    behavior: 'patrol:p-patrol-1',
  },
  {
    id: 'g-patrol-2',
    side: 'british',
    unit: 'Army foot patrol',
    character: 'redcoat-line-infantry',
    loadout: ['brown-bess-long', 'bayonet'],
    count: 4,
    formation: 'patrol',
    spawn: s1t(640, 430, 90),
    behavior: 'patrol:p-patrol-2',
  },
  {
    id: 'g-wharf-sailors',
    side: 'british',
    unit: 'Seamen ashore at the wharf',
    character: 'sailor',
    count: 3,
    formation: 'crowd',
    spawn: s1t(630, 520),
    behavior: 'crowd:z-wharf',
  },
  {
    id: 'g-transport-lights',
    side: 'british',
    unit: 'Flank companies at the beach below the Common (far off)',
    character: 'redcoat-light-infantry',
    count: 6,
    formation: 'column',
    spawn: s1t(20, 60),
    behavior: 'scripted',
  },
  {
    id: 'g-somerset-boat',
    side: 'british',
    unit: 'HMS Somerset, watch boat',
    character: 'sailor',
    count: 6,
    formation: 'patrol',
    spawn: s1t(460, 860),
    behavior: 'patrol:p-somerset-boat',
  },
  {
    id: 'g-charlestown',
    side: 'civilian',
    unit: 'Townspeople at the landing',
    character: 'civilian-artisan',
    count: 4,
    formation: 'crowd',
    spawn: s1t(285, 950),
    behavior: 'crowd:z-landing',
  },
  {
    id: 'g-medford',
    side: 'patriot',
    unit: "Medford militiamen waking at Hall's yard",
    character: 'militia-man',
    loadout: ['militia-musket', 'powder-horn'],
    count: 2,
    formation: 'crowd',
    spawn: at(45, 415),
    behavior: 'idle',
    stage: 's-ride',
  },
  {
    id: 'g-clarke-guard',
    side: 'patriot',
    unit: "Munroe's guard at the Clarke house",
    character: 'militia-man',
    loadout: ['militia-musket', 'powder-horn'],
    count: 3,
    formation: 'skirmish',
    spawn: s2t(850, 690, 180),
    behavior: 'guard:z-clarke-door',
    stage: 's-ride',
  },
  {
    id: 'g-lexington-green',
    side: 'patriot',
    unit: "Capt. Parker's company on the Green",
    character: 'militia-man',
    loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
    count: 12,
    formation: 'line',
    spawn: s2t(576, 444, 90),
    behavior: 'line-hold',
    initial: false,
    stage: 's-ride',
  },
];

// ---------------------------------------------------------------------------
// Choices
// ---------------------------------------------------------------------------

/** N4 option 1 and its hesitation play the same wait for Dawes. */
const waitForDawes = (): Action[] => [
  setFlag('with-dawes'),
  say('g-wait'),
  // The bundles are hidden props until their markers are shown; nothing showed them, so O-O4 could
  // not be done.
  { do: 'showMarker', marker: 'm-bundle-1' },
  { do: 'showMarker', marker: 'm-bundle-2' },
  { do: 'showMarker', marker: 'm-bundle-3' },
  behave('dawes', 'ride:p-dawes-arrival'),
  objectiveOn('O-O4'),
  { do: 'startTimer', timer: 't-dawes', seconds: 40 },
];

const choices: MissionDef['choices'] = [
  {
    id: 'n1-somerset',
    prompt: "The Somerset's watch boat swings a lantern across the water ahead.",
    speaker: 'rower-2',
    options: [
      {
        id: 'east-slow',
        label: 'Keep to the east side, slow and even',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'Slow strokes to the east of the ship got you across unseen.',
        do: [say('b-slow'), { do: 'boat', gear: 'slow' }],
      },
      {
        id: 'row-hard',
        label: 'Row hard and straight across',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'The hard pull drew a hail from the Somerset.',
        do: [say('b-hard'), addFlag('somerset-hails', 1), detect, { do: 'boat', gear: 'hard' }],
      },
      {
        id: 'turn-back',
        label: 'Turn back and wait for the watch to settle',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: 'Waiting cost a minute you did not have, and the colonel had gone home.',
        do: [say('b-turnback'), setFlag('conant-gone')],
      },
      {
        id: 'ask-pass',
        label: 'Hail the ship and ask for a pass',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'Asking the ship for a pass ended the ride.',
        do: [say('b-irons')],
      },
    ],
    hesitate: {
      summary: 'You drifted toward the ship and drew a hail.',
      gradeWeight: -0.25,
      do: [say('b-hesitate'), addFlag('somerset-hails', 1), detect],
    },
  },
  {
    id: 'n2-neck',
    prompt: 'Two horsemen wait under a tree on the road ahead. One has seen you.',
    options: [
      {
        id: 'wheel',
        label: 'Wheel and ride hard for the Mystic road',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You turned and ran for the Mystic road; the pursuer's horse stuck in the clay.",
        do: [
          say('d-wheel'),
          behave('officer-neck-1', 'ride:p-neck-chase-1'),
          behave('officer-neck-2', 'ride:p-neck-chase-2'),
          { do: 'startTimer', timer: 't-neck-limit', seconds: 75 },
        ],
      },
      {
        id: 'wait',
        label: 'Ease back into the shadow and wait',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'Waiting in the shadow let the second officer cut the road.',
        do: [
          say('d-wait'),
          { do: 'startTimer', timer: 't-neck-cut', seconds: 8 },
          { do: 'startTimer', timer: 't-neck-limit', seconds: 90 },
        ],
      },
      {
        id: 'turn-back',
        label: 'Turn back to Charlestown and warn no one',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You turned back, and no one warned Lexington.',
        do: [say('d-turnback')],
      },
      {
        id: 'inform',
        label: 'Ride up and inform on the Patriots',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You offered the officers what you knew.',
        do: [say('d-inform')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the second officer closed the road.',
      gradeWeight: -1,
      do: [say('d-stop')],
    },
  },
  {
    id: 'n3-doors',
    prompt:
      "The Mystic road meets the Medford road at the bridge. Hall's house stands on the left.",
    options: [
      {
        id: 'doors',
        label: 'Wake Captain Hall, then knock at the farmhouses',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You woke the Medford captain and every house you could.',
        do: [
          setFlag('doors-on'),
          { do: 'showMarker', marker: 'm-hall-door' },
          { do: 'showMarker', marker: 'm-farm-r2' },
          { do: 'showMarker', marker: 'm-farm-r3' },
          objectiveOn('O-O2'),
          objectiveOn('O-O3'),
        ],
      },
      {
        id: 'straight',
        label: 'Ride straight on for Lexington',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You rode straight through; the road stayed dark.',
        do: [say('e-silent')],
      },
      {
        id: 'stranger',
        label: 'Knock at a house you do not know',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: "A stranger's door sent word east to the officers.",
        do: [
          say('e-loyalist'),
          setFlag('warned-officers'),
          addFlag('doors-knocked', 1),
          detect,
          behave('officer-bay-1', 'patrol:p-bay-east'),
          behave('officer-bay-2', 'patrol:p-bay-east'),
        ],
      },
      {
        id: 'boy',
        label: 'Send a boy ahead along the side roads',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'A boy ran the side lanes while you rode the main road.',
        do: [say('e-boy'), behave('boy', 'goto:m-r2-lane'), addFlag('doors-knocked', 2)],
      },
    ],
    hesitate: {
      summary: 'You rode straight through; the road stayed dark.',
      gradeWeight: 0,
      do: [say('e-silent')],
    },
  },
  {
    id: 'n4-lexington',
    prompt: 'Hancock and Adams know. Dawes has not come.',
    options: [
      {
        id: 'wait',
        label: 'Wait for Dawes, then ride on together',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You waited for Dawes and rode on together.',
        do: waitForDawes(),
      },
      {
        id: 'alone',
        label: 'Press on to Concord alone, at once',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You went on alone; the patrol took you anyway.',
        do: [setFlag('went-alone'), say('g-alone')],
      },
      {
        id: 'stay',
        label: 'Stay in Lexington and guard Hancock',
        tone: 'neutral',
        gradeWeight: 0,
        summary: "You stayed to guard Hancock's household.",
        do: [setFlag('stayed'), say('g-stay')],
      },
      {
        id: 'argue',
        label: 'Argue with Munroe and make a scene',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: 'You argued with the sergeant and lost minutes.',
        do: [say('g-argue'), { do: 'startChoice', node: 'n4-lexington' }],
      },
    ],
    hesitate: {
      summary: 'Munroe nudged you inside to wait for Dawes.',
      gradeWeight: -0.25,
      do: waitForDawes(),
    },
  },
  {
    id: 'n5-mitchell',
    prompt: 'Major Mitchell wants your answer. A pistol is at your head.',
    speaker: 'mitchell',
    options: [
      {
        id: 'bluff',
        label: 'Give your name, admit you are an express, and bluff',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You gave your name and bluffed with five hundred militia.',
        do: [say('j-bluff')],
      },
      {
        id: 'silent',
        label: 'Say nothing',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You said nothing and the pistol stayed at your head.',
        do: [say('j-silent')],
      },
      {
        id: 'lie',
        label: 'Lie about where the stores are',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: "A false answer about the stores cost you the officers' trust.",
        do: [say('j-lie'), detect],
      },
      {
        id: 'stores',
        label: 'Tell them about the stores at Concord',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You gave up the stores at Concord.',
        do: [say('j-stores')],
      },
    ],
    hesitate: {
      summary: 'You hesitated, and the pistol came up.',
      gradeWeight: -0.25,
      do: [say('j-pistol')],
    },
  },
];

// ---------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'O-P1',
    text: 'Reach the boat',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-boat',
    completeWhen: all(flag('friend-told'), flag('boots-fetched'), inZone('z-boat')),
    onComplete: [
      { do: 'checkpoint', checkpoint: 'cp-boat' },
      { do: 'boat', route: 'p-boat-route' },
      objectiveOn('O-P2'),
      hour(22.3, 30),
      sound('snd-oars-water'),
      say('a-rowers'),
    ],
  },
  {
    id: 'O-P2',
    text: 'Cross the Charles unhailed',
    kind: 'primary',
    marker: 'm-landing',
    completeWhen: inZone('z-charlestown-landing'),
    failWhen: atLeast('somerset-hails', 2),
    onComplete: [
      { do: 'boat', leave: true },
      // Deacon Larkin's bay horse waits at his house; E mounts it (ADR 0018). Placed before the
      // checkpoint so a restore from cp-landing brings it back.
      { do: 'horse', mount: 'horse-bay', at: 'm-larkin' },
      { do: 'checkpoint', checkpoint: 'cp-landing' },
      objectiveOn('O-P3'),
      hour(22.75, 20),
      say('b-landing'),
    ],
  },
  {
    id: 'O-P3',
    text: "Get Larkin's horse, and ride out of Charlestown",
    kind: 'primary',
    marker: 'm-larkin',
    completeWhen: all(
      flag('horse-taken'),
      { kind: 'playerMounted', mounted: true },
      inZone('z-charlestown-road'),
    ),
    onComplete: [
      objectiveOn('O-P4'),
      hour(23.0, 4),
      { do: 'enterStage', stage: 's-ride' },
      { do: 'switchRole', segment: 'seg-neck' },
      { do: 'checkpoint', checkpoint: 'cp-ride' },
      { do: 'showMarker', marker: 'm-r1-exit' },
    ],
  },
  {
    id: 'O-P4',
    text: 'Get through the Neck to the Mystic road',
    kind: 'primary',
    marker: 'm-r1-exit',
    completeWhen: all(
      inZone('z-r1-exit'),
      { kind: 'playerMounted', mounted: true },
      not(flag('taken')),
    ),
    failWhen: flag('taken'),
    onComplete: [
      say('d-clear'),
      {
        do: 'showCard',
        card: card('1775-04-18', 'April 18, 1775', 'Charlestown Common'),
        text: MARK_TEXT,
        seconds: 5,
      },
      objectiveOn('O-R2'),
      { do: 'checkpoint', checkpoint: 'cp-neck' },
      hour(23.5, 4),
      { do: 'switchRole', segment: 'seg-medford' },
      sound('snd-hooves-road'),
    ],
  },
  {
    // The two road tiles had no objective: the tracker and the compass were empty from the Mystic
    // road to the Bay Road. These two keep a goal up until Lexington.
    id: 'O-R2',
    text: 'Ride on through Medford',
    kind: 'primary',
    marker: 'm-r2-exit',
    completeWhen: inZone('z-r2-exit'),
    onComplete: [objectiveOn('O-R3')],
  },
  {
    id: 'O-R3',
    text: 'Ride the Bay Road to Lexington',
    kind: 'primary',
    marker: 'm-r3-exit',
    completeWhen: inZone('z-r3-exit'),
  },
  {
    // The coda had no goal either: the tracker was empty from Lexington to the patrol.
    id: 'O-R4',
    text: 'Ride west on the Concord road',
    kind: 'primary',
    marker: 'm-concord-road',
    completeWhen: inZone('z-pasture-approach'),
  },
  {
    id: 'O-P5',
    text: 'Warn Hancock and Adams',
    kind: 'primary',
    marker: 'm-clarke',
    completeWhen: flag('told-hancock'),
    onComplete: [
      { do: 'checkpoint', checkpoint: 'cp-lex' },
      { do: 'startChoice', node: 'n4-lexington' },
    ],
  },
  {
    id: 'O-O1',
    text: 'Confirm the signal with Conant',
    kind: 'optional',
    completeWhen: done('c-conant'),
  },
  {
    id: 'O-O2',
    text: 'Rouse the Medford captain',
    kind: 'optional',
    marker: 'm-hall-door',
    completeWhen: done('e-hall'),
  },
  {
    id: 'O-O3',
    text: 'Alert three houses on the road',
    kind: 'optional',
    completeWhen: atLeast('doors-knocked', 3),
  },
  {
    id: 'O-O4',
    text: 'Help the Clarke household move valuables',
    kind: 'optional',
    marker: 'm-cart',
    completeWhen: all(interact('m-bundle-1'), interact('m-bundle-2'), interact('m-bundle-3')),
    failWhen: timer('t-dawes'),
  },
  {
    id: 'O-O5',
    text: "Carry Hancock's trunk",
    kind: 'optional',
    marker: 'm-trunk',
    completeWhen: all(interact('m-trunk'), inZone('z-green-edge')),
  },
];

// ---------------------------------------------------------------------------
// Triggers
// ---------------------------------------------------------------------------

const spottedBy = (who: string): Condition => ({ kind: 'spotted', by: who });
// A challenge needs the patrol to see you (ADR 0020): sharing its street is not enough, so a
// crouching player can visit the friend at Old North and slip past. The sergeant leads patrol 1
// in file and is the one who speaks (a07 to a10), so his sighting counts as the patrol's.
const contactA = any(spottedBy('g-patrol-1'), spottedBy('sergeant'));
const contactB = spottedBy('g-patrol-2');
const afterCapture = any(flag('with-dawes'), flag('went-alone'));
const afterN5 = any(done('j-bluff'), done('j-silent'), done('j-lie'), done('j-pistol'));

const triggers: MissionDef['triggers'] = [
  // --- North End on foot -------------------------------------------------------
  {
    id: 'tr-start',
    when: objective('O-P1', 'active'),
    do: [
      { do: 'checkpoint', checkpoint: 'cp-start' },
      { do: 'showMarker', marker: 'm-friend' },
      { do: 'showMarker', marker: 'm-revere-door' },
      sound('snd-bell-distant'),
    ],
  },
  {
    id: 'tr-friend',
    when: interact('friend'),
    do: [say('a-signal'), setFlag('friend-told'), { do: 'hideMarker', marker: 'm-friend' }],
  },
  {
    // The belfry lights are a level hook: the flag drives the two emissive lanterns.
    id: 'tr-lanterns',
    when: done('a-signal'),
    do: [setFlag('lanterns-lit'), sound('snd-lantern-clink', 'm-steeple')],
  },
  {
    id: 'tr-boots',
    when: interact('m-revere-door'),
    do: [say('a-boots'), setFlag('boots-fetched'), { do: 'hideMarker', marker: 'm-revere-door' }],
  },
  { id: 'tr-wharf', when: inZone('z-wharf'), do: [say('a-sailors')] },
  // Street challenges. A patrol that sees you is a challenge; a second patrol seeing you within
  // 90 seconds of the first holds you (fail F2). Unseen, you can cross both streets freely.
  {
    id: 'tr-ch-a-first',
    when: all(contactA, not(flag('ch-b'))),
    do: [
      setFlag('ch-a'),
      detect,
      { do: 'startTimer', timer: 't-ch-a', seconds: 90 },
      say('a-challenge'),
    ],
  },
  { id: 'tr-ch-a-second', when: all(contactA, flag('ch-b')), do: [detect, say('a-held')] },
  {
    id: 'tr-ch-b-first',
    when: all(contactB, not(flag('ch-a'))),
    do: [
      setFlag('ch-b'),
      detect,
      { do: 'startTimer', timer: 't-ch-b', seconds: 90 },
      say('a-challenge'),
    ],
  },
  { id: 'tr-ch-b-second', when: all(contactB, flag('ch-a')), do: [detect, say('a-held')] },
  { id: 'tr-ch-a-cool', when: timer('t-ch-a'), do: [setFlag('ch-a', false)] },
  { id: 'tr-ch-b-cool', when: timer('t-ch-b'), do: [setFlag('ch-b', false)] },
  // --- The crossing ----------------------------------------------------------------
  { id: 'tr-crossing-talk', when: done('a-rowers'), do: [say('b-start')] },
  { id: 'tr-n1-sight', when: inZone('z-n1-trigger'), do: [say('b-lantern')] },
  { id: 'tr-n1-ask', when: done('b-lantern'), do: [{ do: 'startChoice', node: 'n1-somerset' }] },
  { id: 'tr-end-irons', when: done('b-irons'), do: [end('o-wi-irons')] },
  {
    id: 'tr-hail-2',
    when: all(
      atLeast('somerset-hails', 1),
      inZone('z-sweep-2'),
      inZone('z-sweep-2', 'g-somerset-boat'),
      not({ kind: 'boatLow' }),
    ),
    do: [addFlag('somerset-hails', 1), detect, say('b-second-hail')],
  },
  // --- Charlestown ------------------------------------------------------------------
  {
    id: 'tr-landing-conant',
    when: all(objective('O-P2', 'complete'), not(flag('conant-gone'))),
    do: [objectiveOn('O-O1'), say('c-conant')],
  },
  {
    id: 'tr-larkin',
    when: all(inZone('z-larkin'), objective('O-P3', 'active'), not(flag('conant-gone'))),
    do: [say('c-larkin'), setFlag('horse-taken')],
  },
  {
    id: 'tr-larkin-gone',
    when: all(inZone('z-larkin'), objective('O-P3', 'active'), flag('conant-gone')),
    do: [say('c-larkin-gone'), setFlag('horse-taken')],
  },
  // --- R1, the Neck ---------------------------------------------------------------------
  {
    id: 'tr-neck-sight',
    when: inZone('z-neck-trigger'),
    do: [say('d-sight'), sound('snd-hooves-causeway')],
  },
  { id: 'tr-neck-ask', when: done('d-sight'), do: [{ do: 'startChoice', node: 'n2-neck' }] },
  {
    id: 'tr-pond',
    when: all(picked('n2-neck', 'wheel'), inZone('z-clay-pond', 'officer-neck-1')),
    do: [say('d-stuck'), behave('officer-neck-1', 'idle')],
  },
  {
    id: 'tr-neck-cut',
    when: timer('t-neck-cut'),
    do: [behave('officer-neck-2', 'ride:p-neck-cut')],
  },
  { id: 'tr-taken', when: done('d-stop'), do: [setFlag('taken')] },
  { id: 'tr-end-nowarning', when: done('d-turnback'), do: [end('o-wi-nowarning')] },
  { id: 'tr-end-informer', when: done('d-inform'), do: [end('o-wi-informer')] },
  // --- R2 Medford, R3 Menotomy -----------------------------------------------------------
  {
    id: 'tr-fork',
    when: inZone('z-r2-fork'),
    do: [sound('snd-dog-bark'), { do: 'startChoice', node: 'n3-doors' }],
  },
  {
    id: 'tr-door-hall',
    when: all(picked('n3-doors', 'doors'), interact('hall')),
    do: [sound('snd-door-knock', 'm-hall-door'), addFlag('doors-knocked', 1), say('e-hall')],
  },
  {
    id: 'tr-door-householder',
    when: all(picked('n3-doors', 'doors'), interact('householder')),
    do: [sound('snd-door-knock', 'm-farm-r2'), addFlag('doors-knocked', 1), say('e-householder')],
  },
  {
    id: 'tr-door-woman',
    when: all(picked('n3-doors', 'doors'), interact('woman-farm')),
    do: [sound('snd-door-knock', 'm-farm-r3'), addFlag('doors-knocked', 1), say('e-woman')],
  },
  {
    id: 'tr-r2-exit',
    when: inZone('z-r2-exit'),
    do: [hour(23.9, 4), { do: 'switchRole', segment: 'seg-menotomy' }, sound('snd-hooves-road')],
  },
  {
    id: 'tr-r3-exit',
    when: inZone('z-r3-exit'),
    do: [
      hour(0.2, 4),
      { do: 'switchRole', segment: 'seg-lexington' },
      objectiveOn('O-P5'),
      { do: 'showMarker', marker: 'm-clarke' },
    ],
  },
  // Road lines: a narrator beat on each long ride leg, once, so no leg runs silent.
  { id: 'tr-road-medford', when: inZone('z-road-medford'), do: [say('v-medford')] },
  { id: 'tr-road-menotomy-a', when: inZone('z-road-menotomy-a'), do: [say('v-menotomy-a')] },
  { id: 'tr-road-menotomy-b', when: inZone('z-road-menotomy-b'), do: [say('v-menotomy-b')] },
  // --- Lexington -----------------------------------------------------------------------------
  { id: 'tr-road-lexington', when: inZone('z-road-lexington'), do: [say('v-lexington')] },
  {
    id: 'tr-clarke',
    when: all(objective('O-P5', 'active'), inZone('z-clarke-door')),
    do: [say('g-arrival')],
  },
  { id: 'tr-told', when: done('g-arrival'), do: [setFlag('told-hancock')] },
  {
    id: 'tr-bundle-1',
    when: interact('m-bundle-1'),
    do: [{ do: 'hideMarker', marker: 'm-bundle-1' }],
  },
  {
    id: 'tr-bundle-2',
    when: interact('m-bundle-2'),
    do: [{ do: 'hideMarker', marker: 'm-bundle-2' }],
  },
  {
    id: 'tr-bundle-3',
    when: interact('m-bundle-3'),
    do: [{ do: 'hideMarker', marker: 'm-bundle-3' }],
  },
  { id: 'tr-dawes-here', when: timer('t-dawes'), do: [say('h-dawes')] },
  {
    id: 'tr-coda-start',
    when: all(flag('with-dawes'), done('h-dawes')),
    do: [
      hour(1.3, 5),
      { do: 'switchRole', segment: 'seg-coda' },
      behave('dawes', 'follow:player'),
      objectiveOn('O-R4'),
    ],
  },
  {
    id: 'tr-alone-go',
    when: done('g-alone'),
    do: [hour(1.3, 5), { do: 'switchRole', segment: 'seg-coda' }, objectiveOn('O-R4')],
  },
  {
    id: 'tr-stay-go',
    when: done('g-stay'),
    do: [hour(4.5, 6), { do: 'switchRole', segment: 'seg-trunk' }, setFlag('trunk-beat')],
  },
  // --- The coda: Prescott, Mitchell, N5 -----------------------------------------------------------
  {
    id: 'tr-prescott',
    when: all(flag('with-dawes'), inZone('z-prescott-trigger')),
    do: [behave('prescott', 'ride:p-prescott'), say('j-prescott'), sound('snd-hooves-road')],
  },
  { id: 'tr-prescott-follow', when: done('j-prescott'), do: [behave('prescott', 'follow:player')] },
  { id: 'tr-road-coda-a', when: inZone('z-road-coda-a'), do: [say('v-coda-a')] },
  { id: 'tr-road-coda-b', when: inZone('z-road-coda-b'), do: [say('v-coda-b')] },
  {
    id: 'tr-pasture',
    when: all(afterCapture, inZone('z-pasture-approach')),
    do: [
      { do: 'cutscene', cutscene: 'c-capture' },
      { do: 'checkpoint', checkpoint: 'cp-patrol' },
      { do: 'startChoice', node: 'n5-mitchell' },
    ],
  },
  { id: 'tr-end-stores', when: done('j-stores'), do: [end('o-wi-stores')] },
  { id: 'tr-release', when: afterN5, do: [sound('snd-alarm-gun'), say('j-release')] },
  {
    id: 'tr-release-done',
    when: done('j-release'),
    do: [hour(4.5, 6), { do: 'switchRole', segment: 'seg-trunk' }, setFlag('trunk-beat')],
  },
  // --- The trunk beat and the ending ---------------------------------------------------------------------
  {
    id: 'tr-trunk-start',
    when: flag('trunk-beat'),
    do: [
      { do: 'spawnGroup', group: 'g-lexington-green' },
      objectiveOn('O-O5'),
      say('k-lowell'),
      { do: 'showMarker', marker: 'm-chamber' },
    ],
  },
  {
    id: 'tr-chamber',
    when: all(flag('trunk-beat'), interact('m-chamber')),
    do: [
      { do: 'cutscene', cutscene: 'c-chamber' },
      say('k-trunk'),
      { do: 'showMarker', marker: 'm-trunk' },
      { do: 'showMarker', marker: 'm-green-edge' },
    ],
  },
  {
    id: 'tr-trunk-arrive',
    when: all(flag('trunk-beat'), done('k-trunk'), inZone('z-green-edge')),
    do: [{ do: 'startTimer', timer: 't-end', seconds: 2 }],
  },
  { id: 'tr-end-full', when: all(timer('t-end'), flag('with-dawes')), do: [end('o-pass-full')] },
  { id: 'tr-end-alone', when: all(timer('t-end'), flag('went-alone')), do: [end('o-pass-alone')] },
  { id: 'tr-end-stayed', when: all(timer('t-end'), flag('stayed')), do: [end('o-pass-stayed')] },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

export const M10: MissionDef = {
  schemaVersion: 3,
  id: 'a4-midnight-ride',
  act: 4,
  order: 10,
  title: 'The Midnight Ride',
  date: { start: '1775-04-18', end: '1775-04-19', label: 'April 18, 1775, about ten at night' },
  place: { name: 'Boston', region: REGION, lat: 42.3683, lon: -71.058 },
  role: REVERE,
  targetMinutes: [12, 13],
  map: {
    pack: 'set-04-boston',
    terrain: 'set-04-boston-m1',
    sizeMeters: [820, 1170],
    spawn: s1t(650, 200, 90),
    zones: stage1Zones,
    markers: stage1Markers,
    paths: stage1Paths,
  },
  stages: [
    {
      id: 's-ride',
      map: {
        pack: 'set-05-lexington',
        terrain: 'set-05-lexington-m2',
        sizeMeters: [1030, 1206],
        spawn: at(460, 445, 270),
        zones: stage2Zones,
        markers: stage2Markers,
        paths: stage2Paths,
      },
      environment: { startHour: 23 },
    },
  ],
  segments,
  environment: { startHour: 22, weather: 'clear', season: 'spring' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  actors,
  groups,
  dialogue: splitCaptions(dialogue),
  cutscenes: [
    {
      id: 'c-intro',
      shots: INTRO_SHOTS,
      dialogue: 'd-intro',
      // Church bells over the harbor during the Copp's Hill shot (script 3.1, shot 1).
      cues: [{ at: 6, sound: 'snd-bell-distant' }],
    },
    {
      id: 'c-capture',
      dialogue: 'j-capture',
      shots: [
        { from: { x: -250, y: 2.2, z: -120 }, lookAt: 'm-pasture', seconds: sec('j04') },
        {
          from: { x: -322, y: 2.4, z: -114 },
          lookAt: { x: -330, y: 2.6, z: -120 },
          seconds: sec('j05'),
        },
        {
          from: { x: -322, y: 2.4, z: -114 },
          lookAt: { x: -330, y: 2.6, z: -120 },
          seconds: sec('j06'),
        },
      ],
    },
    {
      id: 'c-chamber',
      dialogue: 'k-chamber',
      shots: [
        {
          // Outside the tavern (the kit has no interior): from the Green side, below the lit upper
          // window of Hancock's chamber, looking up at it. The caption carries the scene.
          from: { x: s2(595, 399).x, y: 2.0, z: s2(595, 399).z },
          lookAt: { x: s2(600, 380).x, y: 5.4, z: s2(600, 380).z },
          seconds: Math.round((sec('k03') + 3) * 10) / 10,
        },
      ],
    },
  ],
  objectives,
  choices,
  triggers,
  failConditions: [
    {
      id: 'f1-hailed',
      when: done('b-second-hail'),
      outcome: 'o-fail-hailed',
      message: "The Somerset's boat closed on you in the ferry way.",
    },
    {
      id: 'f2-street',
      when: done('a-held'),
      outcome: 'o-fail-street',
      message: 'A second patrol stopped you within minutes of the first.',
    },
    {
      id: 'f3-neck',
      when: any(
        flag('taken'),
        all(timer('t-neck-limit'), not(objective('O-P4', 'complete'))),
        // Two horse falls (each one `losses` +1, ADR 0012 S-3) while the Neck is still ahead.
        all({ kind: 'stat', stat: 'losses', atLeast: 2 }, objective('O-P4', 'active')),
      ),
      outcome: 'o-fail-neck',
      message: 'The officers at the Neck caught you before the Mystic road.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: "Warren's door" },
    { id: 'cp-boat', label: 'The boat on the north shore' },
    { id: 'cp-landing', label: 'Charlestown landing' },
    { id: 'cp-ride', label: 'Charlestown Neck' },
    { id: 'cp-neck', label: 'The Mystic road' },
    { id: 'cp-lex', label: 'The Clarke house' },
    { id: 'cp-patrol', label: 'The pasture road' },
  ],
  outcomes: [
    {
      id: 'o-pass-full',
      kind: 'pass',
      title: 'The Warning Delivered',
      summary:
        "You crossed the river, rode the road, woke Lexington, and were stopped by Major Mitchell's patrol on the way to Concord. This is how it went.",
    },
    {
      id: 'o-pass-alone',
      kind: 'pass',
      title: 'Alone on the Concord Road',
      summary:
        'You rode on without Dawes and Prescott. The patrol took you anyway. Samuel Prescott, not Revere, reached Concord.',
      gradeCap: 'A',
    },
    {
      id: 'o-pass-stayed',
      kind: 'pass',
      title: 'The Guard at Lexington',
      summary:
        "You stayed with Hancock's household and helped carry his trunk as the column came up the road.",
      gradeCap: 'B',
    },
    {
      id: 'o-fail-hailed',
      kind: 'fail',
      title: 'Taken off the River',
      summary:
        "The Somerset's boat caught you in the ferry way. Warren's second rider never reached Lexington.",
    },
    {
      id: 'o-fail-street',
      kind: 'fail',
      title: 'Held in the North End',
      summary: 'A patrol held you at the guard until the boats had gone.',
    },
    {
      id: 'o-fail-neck',
      kind: 'fail',
      title: 'Taken at the Neck',
      summary:
        'The officers at Charlestown Neck had the road. The real Revere turned and got away.',
    },
    {
      id: 'o-wi-irons',
      kind: 'whatif',
      title: 'Revere in Irons',
      summary: 'You asked the ship for a pass. Revere never did.',
    },
    {
      id: 'o-wi-nowarning',
      kind: 'whatif',
      title: 'No Warning',
      summary: 'You turned back. Nobody tells Lexington until the column is on the road.',
    },
    {
      id: 'o-wi-informer',
      kind: 'whatif',
      title: 'The Informer',
      summary: 'You offered what you knew. Revere did not, and no Whig is known to have.',
    },
    {
      id: 'o-wi-stores',
      kind: 'whatif',
      title: 'The Stores Given Up',
      summary: 'You told Mitchell about Concord. He had asked only your name.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 15 },
      { metric: 'choices', weight: 20 },
      { metric: 'time', weight: 10, parSeconds: 600, maxSeconds: 900 },
      { metric: 'stealth', weight: 20, maxDetections: 4 },
      { metric: 'casualties', weight: 5, maxLosses: 2 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened:
      "On 18 April 1775 Joseph Warren learned that British troops would leave Boston. He sent William Dawes by land and Paul Revere by water to warn John Hancock and Samuel Adams at Lexington. Revere was rowed past HMS Somerset, borrowed Deacon John Larkin's horse, escaped two officers near Charlestown Neck and woke houses on the road. At Lexington he gave the warning. Riding on, he met Samuel Prescott. Major Edward Mitchell's patrol stopped them. Prescott reached Concord and Dawes got away. Revere was held about an hour and let go on foot.",
    dramatized: [
      "Conversations are invented. The events come from Revere's accounts.",
      'The real ride was about 12 miles. The game compresses it.',
      "You steer the boat. Revere was rowed. The rowers' names are tradition.",
      'He did not cry "The British are coming." The likeliest words were "The Regulars are coming out."',
      '"One if by land, two if by sea" is Longfellow\'s, from 1860. Revere was one of many riders.',
      "Munroe's reply is known only from 1825. His words here are invented.",
      'Street patrols and the Loyalist house are invented.',
      'Revere named the gibbet of Mark, an enslaved man executed in 1755, as a landmark. The game shows a card.',
    ],
    limits: [
      'Revere gave only two clock times that night, about 10 and about 11. Every other time is an estimate, and published timelines differ by up to an hour.',
      "Revere's accounts disagree on how many British officers Richard Devens saw on the Lexington road: nine in 1775, ten in 1798.",
      'Historians disagree on how Warren learned of the march. Some credit an informant close to General Gage. Others argue he read the signs in Boston himself.',
    ],
    sources: [
      {
        title:
          'Massachusetts Historical Society, Paul Revere to Jeremy Belknap, c. 1798 (transcription)',
        url: 'https://www.masshist.org/objects/cabinet/april2002/reveretranscription.htm',
      },
      {
        title: "Massachusetts Historical Society, Paul Revere's deposition (fair copy)",
        url: 'https://www.masshist.org/database/98',
      },
      {
        title: "American Battlefield Trust, Paul Revere's Deposition, 1775",
        url: 'https://www.battlefields.org/learn/primary-sources/paul-reveres-deposition-1775',
      },
      {
        title: 'National Park Service, Minute Man National Historical Park, April 19, 1775',
        url: 'https://www.nps.gov/mima/learn/historyculture/april-19-1775.htm',
      },
      {
        title: 'National Park Service, Paul Revere Capture Site',
        url: 'https://www.nps.gov/places/paul-revere-capture-site.htm',
      },
      {
        title: "Paul Revere Memorial Association, Paul Revere's Ride: The Real Story",
        url: 'https://paulreverehouse.org/wp-content/uploads/2016/08/PRMA-Paul-Reveres-Ride-r032019.pdf',
      },
      {
        title: 'Paul Revere House, What Did Paul Revere Actually Say?',
        url: 'https://www.paulreverehouse.org/revisit-the-ride-what-did-paul-revere-actually-say/',
      },
      {
        title: 'Paul Revere House, Mark Hung in Chains',
        url: 'https://www.paulreverehouse.org/?p=4619',
      },
      {
        title: "Journal of the American Revolution, Dissecting the Timeline of Paul Revere's Ride",
        url: 'https://allthingsliberty.com/2014/04/dissecting-the-timeline-of-paul-reveres-ride/',
      },
      {
        title: "Journal of the American Revolution, Dr. Joseph Warren's Informant",
        url: 'https://allthingsliberty.com/2014/04/dr-joseph-warrens-informant/',
      },
      {
        title: 'Frederick Mackenzie, A British Fusilier in Revolutionary Boston (1926)',
        url: 'https://archive.org/details/ABritishFusilierInRevolutionaryBoston_392',
      },
    ],
  },
};
