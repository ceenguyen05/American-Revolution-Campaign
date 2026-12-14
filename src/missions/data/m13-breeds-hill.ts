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
  Tone,
  Transform,
  Vec3,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M13, Breed's Hill (night of 16 June and 17 June 1775; a late-afternoon segment as Salem Poor
 * for the retreat). Source of truth for the beats, numbers and wording is
 * docs/missions/m13-breeds-hill.md; the dialogue ids below (d-dig, d-a1-form ...) are the
 * script's ids. Rulings: docs/decisions/0019-act-v-outline-decisions.md (D-41 to D-44), 0022
 * (Native source handling) and the Lead's R-25 rulings (below).
 *
 * One map (set #4, the Breed's Hill crop of 1.0 km2, no second stage) and one role segment,
 * Salem Poor. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise. Every position is a blockout value until the 1775
 * plan and the lidar crop are in (script 1.1). Cambridge Common is not on the crop, so the
 * intro's night march is staged at the west edge of the map.
 *
 * R-25 rulings applied here: no caption or History Note names a regiment number or a wing for
 * the 5th Foot or the Marines; Pitcairn is a narrator and card name only; the optional facing
 * mask of the third assault (uniforms-and-clothing 3.7 D) is a design note for the art team and
 * is not data.
 *
 * Native content (ADR 0022, Tier A for the rail fence card only): no Native person is an actor,
 * a group or a role, so no `camp` is set. The rail fence card is a narrator-only cutscene with
 * no speech by any man at the fence; its names come from National Park Service and National
 * Museum of the American Indian pages. No nation was contacted and none has reviewed this
 * mission (ADR 0011 D-14).
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M13 would unlock after M12 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m13.test.ts.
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
const ammoAtMost = (rounds: number): Condition => ({ kind: 'ammoAtMost', rounds });
const chose = (node: string, option: string): Condition => ({ kind: 'choice', node, option });
const dead = (actor: string): Condition => ({ kind: 'actorDead', actor });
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
const alert = (level: 0 | 1 | 2 | 3): Action => ({ do: 'setAlertness', level });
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
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the page opened at data lock, 2026-12-09)
// ---------------------------------------------------------------------------

const PRESCOTT: SourceRef = {
  title: 'Massachusetts Historical Society, William Prescott to John Adams, 25 August 1775',
  url: 'https://www.masshist.org/publications/adams-papers/index.php/view/ADMS-06-03-02-0070',
};
const BROWN: SourceRef = {
  title: 'American Battlefield Trust, Peter Brown to Sarah Brown, 25 June 1775',
  url: 'https://www.battlefields.org/learn/primary-sources/bunker-hill-we-entrenchd-made-fort',
};
const POOR: SourceRef = {
  title: 'American Battlefield Trust, Salem Poor',
  url: 'https://www.battlefields.org/learn/biographies/salem-poor',
};
const ABIGAIL: SourceRef = {
  title: 'Massachusetts Historical Society, Abigail Adams to John Adams, 18 June 1775',
  url: 'https://www.masshist.org/publications/adams-papers/index.php/view/ADMS-04-01-02-0150',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula (captionDurationMs), so no line sets
// durationMs. Prescott never says an invented word: his spoken lines restate the content of
// his letter to John Adams. Peter Brown speaks only invented lines (his own words are in
// narrator lines, in quotation marks). No Native man speaks and no man at the rail fence speaks.
// Warren, Pitcairn, Howe, Stark, Putnam, Knowlton, Gridley and Durkee are named only in the
// narrator's lines and cards.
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
      'Night of 16 June 1775. About a thousand Massachusetts and Connecticut men leave Cambridge Common with picks and shovels.',
      'neutral',
    ),
    l(
      'narrator',
      "General Ward's orders named Bunker Hill. Colonel Prescott, General Putnam and the engineer Richard Gridley decide to fortify the lower hill nearer Boston.",
      'neutral',
    ),
    l(
      'narrator',
      'Prescott later wrote, "we began the Intrenchmant about 12, o Clock."',
      'neutral',
      {
        attested: PRESCOTT,
      },
    ),
    l('narrator', "The hill is Breed's Hill, and the ships in the harbor can see it.", 'neutral'),
  ],
  'd-dig': [
    l(
      'officer-company',
      'Take a spade and start on the south wall. We want the face done before it gets light.',
      'determined',
      { to: 'player' },
    ),
    l(
      'peter-brown',
      'Westford men are on the north side. Keep the earth coming this way.',
      'neutral',
      { to: 'player' },
    ),
    l('player', 'Where do I put it?', 'neutral', { to: 'peter-brown' }),
    l('peter-brown', 'Pack it behind the barrels and tamp it down hard.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-dawn': [
    l(
      'narrator',
      'At about five in the morning the guns of HMS Lively open fire on the new works.',
      'neutral',
    ),
    l(
      'narrator',
      'The men have had no sleep. Peter Brown, a Westford private, wrote of "very little to eat, no drink but rum."',
      'neutral',
      { attested: BROWN },
    ),
    l(
      'narrator',
      'Colonel Prescott walks the parapet to show his men that the shot cannot hurt them.',
      'neutral',
    ),
  ],
  'd-lively': [
    l('officer-company', 'Down behind the wall!', 'afraid', { delivery: 'shout', to: 'player' }),
    l('narrator', 'The first shots fall short, and the men go back to digging.', 'neutral'),
    l('prescott', 'The balls cannot reach us here. Back to your work.', 'determined', {
      to: 'officer-company',
    }),
  ],
  'd-wait': [
    l(
      'narrator',
      "Through the morning more men come up. Colonel Stark's New Hampshire men and Captain Knowlton's Connecticut company strengthen a rail fence to the north with posts, rails and hay.",
      'neutral',
    ),
    l(
      'narrator',
      'Dr. Joseph Warren comes to the hill as a volunteer and takes no command.',
      'neutral',
    ),
    l(
      'narrator',
      "Early afternoon. Boats land the British at Moulton's Point. They form at the foot of the hill, and some of them sit down to eat.",
      'neutral',
    ),
    l(
      'narrator',
      'Heated shot sets the wooden houses of Charlestown alight. The smoke drifts across the American right.',
      'neutral',
    ),
  ],
  'd-salem': [
    l(
      'narrator',
      "Peter Salem, a Framingham man freed to enlist, stands in Captain Drury's company in the redoubt. The story that he shot Major Pitcairn is often disputed.",
      'neutral',
    ),
  ],
  'd-a1-form': [
    l(
      'officer-company',
      'They are coming up in two lines, and it is a long, steep climb for them.',
      'neutral',
      { to: 'player' },
    ),
    l('prescott', 'Hold your fire. Not until they are within thirty yards.', 'determined', {
      to: 'officer-company',
    }),
    l(
      'narrator',
      'On the left, Colonel Stark sets a stake thirty-five yards out and orders no firing until the British pass it.',
      'neutral',
    ),
    l(
      'narrator',
      "It is said that an officer told the men to wait for the whites of the enemy's eyes. No writer of the time records it, and Prescott, Putnam and Stark have each been credited with the words.",
      'neutral',
    ),
  ],
  'd-a1-hold': [l('officer-company', 'Steady. Wait for the word.', 'determined', { to: 'player' })],
  'd-a1-early': [
    l('officer-company', 'Who fired? Save your powder, man. We have no more coming.', 'angry', {
      to: 'player',
    }),
  ],
  'd-a1-boxes': [
    l('narrator', 'You go through the nearest boxes. Nobody has powder to spare.', 'neutral'),
    l('officer-company', 'Back to your place!', 'angry', { delivery: 'shout', to: 'player' }),
  ],
  'd-a1-hesitate': [
    l(
      'narrator',
      'You stand at the parapet and do not move. The line comes on, and you hold only because you did not think to fire.',
      'neutral',
    ),
  ],
  'd-a1-volley': [
    l(
      'narrator',
      'Prescott wrote that the enemy "advanced within 30 yards when we gave them such a hot fire."',
      'neutral',
      { attested: PRESCOTT },
    ),
    l('officer-company', 'Now! Give it to them!', 'determined', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-a1-after': [
    l(
      'narrator',
      "The first line breaks and falls back down the slope. On the beach the light infantry meet Stark's stone wall, and they break there too.",
      'neutral',
    ),
    l('peter-brown', 'They are going back. They are going back!', 'surprised', { to: 'player' }),
  ],
  'd-a2-form': [
    l(
      'narrator',
      'About a quarter of an hour later the British come again, at the fence and the redoubt together.',
      'neutral',
    ),
    l('officer-company', 'Again. Hold, hold, and let them close.', 'determined', { to: 'player' }),
  ],
  'd-a2-volley': [
    l(
      'narrator',
      "Grenadiers of the 4th, 10th and 52nd Foot are cut down on the slope. Much of General Howe's staff is killed or wounded.",
      'neutral',
    ),
    l('neighbour-1', 'I am hit. It is only my leg.', 'pain', { to: 'player' }),
  ],
  'd-a2-after': [
    l('peter-brown', 'My horn is near empty. How many have you?', 'exhausted', { to: 'player' }),
    l('player', 'Not enough.', 'exhausted', { to: 'peter-brown' }),
  ],
  'd-wounded': [
    l('neighbour-1', 'Get me back behind the wall.', 'pain', { to: 'player' }),
    l('player', 'Put your arm over my shoulder.', 'determined', { to: 'neighbour-1' }),
  ],
  'd-check': [
    l(
      'officer-company',
      'Powder is going fast. Go along behind the breastwork to the rail fence and ask if anyone there can spare some.',
      'determined',
      { to: 'player' },
    ),
    l('player', 'I will ask.', 'neutral', { to: 'officer-company' }),
  ],
  // The rail fence card (Tier A, D-41 and D-43). Narrator only; no man at the fence speaks.
  'd-fence-card': [
    l(
      'narrator',
      "At the rail fence stood Captain John Durkee's company of Connecticut men, a mixed company of white, Black and Native men.",
      'neutral',
    ),
    l(
      'narrator',
      'Two Mohegan men were stationed there, Samuel Ashbow Jr. and Jonathan Occum.',
      'neutral',
    ),
    l(
      'narrator',
      'Joseph Paugenit, a Mashpee Wampanoag man, and Ebenezer Ephraim, a Nipmuc man of Hassanamisco, also fought on the hill, though the records do not say where.',
      'neutral',
    ),
    l(
      'narrator',
      'At least fifteen Native men fought that day. Samuel Ashbow Jr. is believed to have died in the last assault.',
      'neutral',
    ),
    l(
      'narrator',
      'The Mohegan Tribe, the Mashpee Wampanoag Tribe and the Hassanamisco Band of the Nipmuc are present today.',
      'neutral',
    ),
  ],
  'd-fence-back': [
    l('player', 'They have none to spare.', 'neutral', { to: 'officer-company' }),
    l('officer-company', 'Then we make what we have last.', 'determined', { to: 'player' }),
  ],
  'd-a3-form': [
    l(
      'narrator',
      'General Howe has the packs and some coats taken off, brings up fresh men and orders bayonets and no firing.',
      'neutral',
    ),
    l('narrator', 'Prescott wrote that his men had "very few Bayonets."', 'neutral', {
      attested: PRESCOTT,
    }),
    l('prescott', 'Our powder is nearly gone.', 'exhausted', { to: 'officer-company' }),
    l('officer-company', 'When the powder is gone, use the butt.', 'determined', { to: 'player' }),
  ],
  'd-a3-fight': [
    l(
      'officer-company',
      'Stand fast, then. Butts and stones when the powder is gone.',
      'determined',
      {
        to: 'player',
      },
    ),
  ],
  'd-a3-fall': [
    l('officer-company', 'Where are you going? The wall is not down yet!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
    l('narrator', 'No order to withdraw is recorded. You go on your own account.', 'neutral'),
  ],
  'd-a3-left': [
    l(
      'narrator',
      'Many militiamen had already gone by now. You go with them, and the hill behind you fills up with men who are not fighting.',
      'neutral',
    ),
  ],
  'd-a3-parapet': [
    l(
      'narrator',
      'You stay at the parapet to the end. The British come over the wall, and about thirty Americans are taken that day.',
      'neutral',
    ),
  ],
  'd-a3-hesitate': [
    l(
      'narrator',
      'You stand with your musket and do not move. The wall will decide for you.',
      'neutral',
    ),
  ],
  'd-a3-clash': [
    l(
      'narrator',
      'Prescott wrote that with "Our Amunition being nearly exausted" his men "could keep up only a scattering Fire."',
      'neutral',
      { attested: PRESCOTT },
    ),
    l(
      'narrator',
      'The British come over the wall. The Americans answer with musket butts and stones.',
      'neutral',
    ),
  ],
  'd-low': [
    l('officer-company', 'Count your rounds. Keep what you have for the wall.', 'determined', {
      to: 'player',
    }),
  ],
  'd-empty': [
    l('narrator', 'Your box is empty. Most of the men around you are in the same case.', 'neutral'),
  ],
  'd-breach': [
    l('officer-company', 'The wall is down! Out by the rear!', 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
    l('prescott', 'We must go back through them.', 'determined', { to: 'officer-company' }),
  ],
  'd-poor-start': [
    l(
      'narrator',
      'Salem Poor, of Andover, bought his freedom in 1769. He is in an Andover company on the hill.',
      'neutral',
    ),
    l('neighbour-poor', 'I cannot put my weight on it.', 'pain', { to: 'player' }),
  ],
  'd-poor-help': [
    l('player', 'Put your arm over my shoulder. We go west, over the hill.', 'determined', {
      to: 'neighbour-poor',
    }),
    l('neighbour-poor', 'Leave me. They will catch you.', 'pain', { to: 'player' }),
    l('player', 'No. Walk.', 'determined', { to: 'neighbour-poor' }),
  ],
  'd-poor-go': [
    l(
      'narrator',
      'You leave him for the men behind you. The slope is full of men going the same way.',
      'neutral',
    ),
  ],
  'd-poor-throw': [l('narrator', 'You throw down your musket and run light.', 'neutral')],
  'd-poor-hesitate': [
    l(
      'narrator',
      'You stand over him. Another soldier hauls him up and takes him along.',
      'neutral',
    ),
  ],
  'd-run': [
    l(
      'narrator',
      'Ahead lies Charlestown Neck, about thirty-five yards wide at its narrowest. The ships fire on it, and it is the only road out.',
      'neutral',
    ),
    l(
      'narrator',
      'Peter Brown wrote that he "Jump\'d over the wall and ran half a Mile," while "balls flew like hail stones."',
      'neutral',
      { attested: BROWN },
    ),
  ],
  'd-end': [
    l(
      'narrator',
      'In December 1775 his officers petitioned for a reward for Salem Poor. They wrote that he "behaved like an experienced officer, as well as an excellent soldier."',
      'neutral',
      { attested: POOR },
    ),
    l('narrator', 'The General Court never acted on the petition.', 'neutral'),
    l(
      'narrator',
      'Prescott wrote that the fort held about one hour and twenty minutes after the attack began.',
      'neutral',
      { attested: PRESCOTT },
    ),
    l(
      'narrator',
      'The British held the field. They had lost more than a thousand killed and wounded. The Americans lost about 450 killed, wounded or taken.',
      'neutral',
    ),
    l(
      'narrator',
      'Charlestown was in ashes. On 18 June Abigail Adams wrote that Dr. Warren "fell gloriously fighting for his Country."',
      'neutral',
      { attested: ABIGAIL },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles and cards
// ---------------------------------------------------------------------------

const REGION = 'Massachusetts Bay';
const PLACE_NAME = "Breed's Hill, Charlestown";

/**
 * The player: a composite Massachusetts militiaman of Prescott's regiment, fixed male (militia
 * service was by law for men 16 to 60). Fifteen rounds and no bayonet: few men had one.
 */
const MILITIAMAN: RoleDef = {
  title: "A Massachusetts militiaman of Prescott's regiment (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-minuteman',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
  rounds: 15,
};

/** Salem Poor, a free man of Andover (D-44): the run from the breach to the west edge. */
const POOR_ROLE: RoleDef = {
  title: 'Salem Poor, free man of Andover',
  historicalFigure: 'poor-salem',
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-minuteman',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
  rounds: 2,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-poor',
    role: POOR_ROLE,
    card: {
      date: { start: '1775-06-17', label: 'June 17, 1775, late afternoon' },
      place: { name: PLACE_NAME, region: REGION },
    },
    spawn: at(-120, 124, 270),
  },
];

const cardAction = (iso: string, label: string, seconds: number, text?: string): Action => ({
  do: 'showCard',
  card: { date: { start: iso, label }, place: { name: PLACE_NAME, region: REGION } },
  ...(text === undefined ? {} : { text }),
  seconds,
});
const MIDNIGHT_CARD = cardAction('1775-06-17', 'June 17, 1775, about midnight', 4);
const DAWN_CARD = cardAction('1775-06-17', 'June 17, 1775, dawn', 4);
const BREACH_CARD = cardAction(
  '1775-06-17',
  'June 17, 1775, late afternoon',
  5,
  'Dr. Joseph Warren was killed in the last fight. Major John Pitcairn of the Marines was mortally wounded at the redoubt.',
);

// ---------------------------------------------------------------------------
// Map: set #4, the Breed's Hill crop, 1000 x 1000 m (1.0 km2). Bunker Hill's rise is folded to
// about 330 m from the redoubt (the real distance is about 0.5 km); the Neck, the landing and
// the ships' berths are off the crop (script 1.1).
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-company', -90, 150, 14, "Your company's wall"),
  box('z-redoubt', -90, 120, 45, 6, 45),
  circle('z-rear-gate', -113, 120, 7),
  circle('z-rear-wall', -100, 128, 10),
  box('z-rear-out', -150, 125, 70, 6, 90),
  box('z-wall-east', -67, 120, 3, 4, 45),
  box('z-breastwork', -78, 54, 6, 3, 88),
  box('z-open-1', -30, 120, 75, 6, 110),
  box('z-band-1', -44.5, 120, 46, 6, 110),
  box('z-band-2', -55, 120, 25, 6, 110),
  box('z-open-3', -42, 120, 50, 6, 110),
  circle('z-fence', -250, 28, 20, 'The rail fence'),
  box('z-durkee', -260, 40, 14, 4, 60),
  box('z-beach-wall', -260, -318, 4, 3, 36),
  circle('z-neighbour', -175, 125, 9),
  circle('z-ship-miss', -300, 105, 10),
  circle('z-bunker-rise', -380, -40, 60),
  box('z-west-edge', -455, 60, 20, 6, 300),
  box('z-charlestown', 100, 375, 300, 10, 160),
  circle('z-dig-1', -100, 152, 8),
  circle('z-dig-2', -80, 154, 8),
];

const markers: MarkerDef[] = [
  marker('m-redoubt', 'The redoubt', v(-90, 120)),
  marker('m-dig-1', 'The south wall', v(-100, 152)),
  marker('m-dig-2', 'The south wall, east end', v(-80, 154)),
  marker('m-prescott', 'Colonel Prescott', v(-90, 104), false),
  marker('m-salem', 'Peter Salem', v(-75, 115)),
  marker('m-neighbour-1', 'A wounded man', v(-95, 112)),
  marker('m-redoubt-east', 'The east wall', v(-67, 120), false),
  marker('m-fence', 'The rail fence', v(-250, 28)),
  marker('m-beach-wall', 'The beach wall', v(-260, -316), false),
  marker('m-west-edge', 'West, over the hill', v(-455, 60)),
  marker('m-ships', 'The ships in the river', v(-300, 400), false),
  marker('m-landing', 'The landing', v(480, -150), false),
  marker('m-charlestown', 'Charlestown', v(100, 375), false),
];

const paths: PathDef[] = [
  // Behind the breastwork to the rail fence, about 193 m.
  path('p-fence-walk', [v(-90, 100), v(-100, 60), v(-150, 40), v(-250, 30)]),
  // Out by the rear gate and west over the hill, about 336 m.
  path('p-retreat', [v(-113, 120), v(-200, 122), v(-300, 105), v(-380, 80), v(-455, 60)]),
  path('p-british-fall-back', [v(20, 110), v(120, 110), v(300, 100)]),
  path('p-beach-back', [v(-250, -312), v(-120, -300), v(0, -310)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Nobody here is Native, so no `camp` is set anywhere.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'prescott',
    name: 'Col. William Prescott',
    character: 'militia-officer',
    side: 'patriot',
    spawn: at(-90, 104, 90),
    behavior: 'scripted',
    essential: true,
    historicalFigure: 'prescott-william',
  },
  {
    id: 'officer-company',
    name: 'An officer of your company',
    character: 'militia-officer',
    side: 'patriot',
    spawn: at(-95, 135, 90),
    behavior: 'line-hold',
    essential: true,
  },
  {
    id: 'peter-brown',
    name: 'Peter Brown',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-85, 148, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'brown-peter',
  },
  {
    id: 'peter-salem',
    name: 'Peter Salem',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-75, 115, 90),
    behavior: 'line-hold',
    essential: true,
    historicalFigure: 'salem-peter',
  },
  {
    id: 'neighbour-1',
    name: 'A wounded neighbour',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-95, 112, 90),
    behavior: 'line-hold',
    countsAsLoss: true,
  },
  {
    id: 'neighbour-poor',
    name: "A wounded neighbour (Poor's)",
    character: 'militia-man',
    side: 'patriot',
    spawn: at(-175, 125, 270),
    behavior: 'idle',
    countsAsLoss: true,
    initial: false,
  },
  // Unnamed British officers, one to each assault. Unarmed; his fall shakes the line.
  {
    id: 'bo-1',
    name: 'A British officer',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(15, 110, 270),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'bo-2',
    name: 'A British officer',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(35, 125, 270),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'bo-3',
    name: 'A British officer',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(55, 120, 270),
    behavior: 'idle',
    initial: false,
  },
];

const MILITIA_KIT = ['militia-musket', 'cartridge-box', 'powder-horn'];
/** Defenders hold to Prescott's 30 yards (30 m); `breakAt` raised so no group breaks before the script says. */
const DEFENDER_NPC = { troop: 'militia', fireAt: 30, breakAt: 0.5 } as const;
const BRITISH_NPC = { troop: 'regular', fireAt: 55, breakAt: 0.35 } as const;

const groups: GroupDef[] = [
  {
    id: 'g-dig',
    side: 'patriot',
    unit: "Prescott's diggers (14 shown of about 1,000)",
    character: 'militia-man',
    loadout: MILITIA_KIT,
    count: 14,
    formation: 'crowd',
    spawn: at(-95, 135, 90),
    behavior: 'crowd:z-company',
  },
  {
    id: 'g-redoubt',
    side: 'patriot',
    unit: 'Defenders in the redoubt (16 shown of about 150)',
    character: 'militia-man',
    loadout: MILITIA_KIT,
    count: 16,
    formation: 'line',
    spawn: at(-100, 120, 90),
    behavior: 'idle',
    npc: { ...DEFENDER_NPC },
  },
  {
    id: 'g-breastwork',
    side: 'patriot',
    unit: 'Defenders at the breastwork (12 shown of about 200)',
    character: 'militia-man',
    loadout: MILITIA_KIT,
    count: 12,
    formation: 'line',
    spawn: at(-78, 54, 90),
    behavior: 'idle',
    npc: { ...DEFENDER_NPC },
  },
  {
    // A mixed company of white, Black and Native men in plain militia kit. The mix is a pool-head
    // request to the art team, not data; no man here is labelled as any named man and none speaks.
    id: 'g-durkee',
    side: 'patriot',
    unit: "Capt. John Durkee's company at the rail fence (10 shown)",
    character: 'militia-man',
    loadout: MILITIA_KIT,
    count: 10,
    formation: 'line',
    spawn: at(-260, 40, 90),
    behavior: 'line-hold',
    npc: { troop: 'militia', fireAt: 30 },
  },
  {
    id: 'g-bunker',
    side: 'patriot',
    unit: 'Men on Bunker Hill who did not fight (10 shown)',
    character: 'militia-man',
    characters: ['militia-man', 'civilian-farmer'],
    count: 10,
    formation: 'crowd',
    spawn: at(-380, -40, 270),
    behavior: 'crowd:z-bunker-rise',
    initial: false,
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-assault-1',
    side: 'british',
    unit: 'First assault: grenadiers and line companies (20 shown)',
    character: 'redcoat-grenadier',
    loadout: ['brown-bess-long', 'bayonet', 'cartridge-box-36'],
    count: 20,
    formation: 'line',
    spawn: at(20, 110, 270),
    behavior: 'idle',
    initial: false,
    npc: { ...BRITISH_NPC },
  },
  {
    // Light infantry on the Mystic beach, stopped at Stark's stone wall; they fight Durkee's
    // company out of the player's reach, which is the sound of the left.
    id: 'g-light-beach',
    side: 'british',
    unit: 'Light infantry on the beach (8 shown)',
    character: 'redcoat-light-infantry',
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
    count: 8,
    formation: 'skirmish',
    spawn: at(-120, -300, 270),
    behavior: 'idle',
    initial: false,
    npc: { ...BRITISH_NPC },
  },
  {
    id: 'g-assault-2',
    side: 'british',
    unit: 'Second assault: grenadier companies (20 shown)',
    character: 'redcoat-grenadier',
    loadout: ['brown-bess-long', 'bayonet', 'cartridge-box-36'],
    count: 20,
    formation: 'line',
    spawn: at(40, 125, 270),
    behavior: 'idle',
    initial: false,
    npc: { ...BRITISH_NPC },
  },
  {
    // Packs off, and coats off on some (a look variant): Howe ordered bayonets and no firing.
    id: 'g-assault-3',
    side: 'british',
    unit: 'Third assault: line companies and Marines, packs off (24 shown)',
    character: 'redcoat-line-infantry',
    loadout: ['brown-bess-long', 'bayonet'],
    count: 24,
    formation: 'line',
    spawn: at(60, 120, 270),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'regular', fireAt: 5, breakAt: 0.6 },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. The rail fence cutscene shows a company
// in plain militia kit and holds no figure on any shot (Tier A). Sounds are `cues` (S-52), timed
// from the cutscene's start. Cambridge Common is off the crop, so the night march is staged at
// the west edge of the map.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -440, y: 3, z: 130 }, lookAt: { x: -400, y: 2, z: 120 }, seconds: 4 },
  {
    from: { x: -470, y: 2, z: 150 },
    lookAt: { x: -430, y: 1.5, z: 140 },
    to: { x: -400, y: 2, z: 135 },
    seconds: 14,
  },
  { from: { x: -395, y: 3, z: -20 }, lookAt: { x: -380, y: 2, z: -40 }, seconds: 14 },
  { from: { x: -200, y: 2.5, z: 150 }, lookAt: { x: -95, y: 3, z: 120 }, seconds: 14 },
  { from: { x: -104, y: 1.8, z: 160 }, lookAt: { x: -100, y: 0.8, z: 152 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-dawn',
    dialogue: 'd-dawn',
    cues: [{ at: 2, sound: 'snd-ship-gun' }],
    shots: [
      { from: { x: -140, y: 4, z: 150 }, lookAt: { x: -90, y: 3, z: 118 }, seconds: 12 },
      { from: { x: -250, y: 8, z: 300 }, lookAt: { x: -300, y: 0, z: 400 }, seconds: 10 },
      { from: { x: -100, y: 3, z: 92 }, lookAt: { x: -90, y: 3, z: 104 }, seconds: 8 },
    ],
  },
  {
    id: 'c-fence',
    dialogue: 'd-fence-card',
    shots: [
      { from: { x: -225, y: 2.2, z: 50 }, lookAt: { x: -255, y: 1.6, z: 20 }, seconds: 14 },
      {
        from: { x: -215, y: 2.4, z: 0 },
        lookAt: { x: -262, y: 1.6, z: -60 },
        to: { x: -230, y: 2.4, z: -30 },
        seconds: 13,
      },
      { from: { x: -245, y: 3, z: -250 }, lookAt: { x: -260, y: 1.5, z: -318 }, seconds: 12 },
    ],
  },
  {
    id: 'c-parapet',
    dialogue: 'd-a3-parapet',
    cues: [{ at: 1, sound: 'snd-wall-melee' }],
    shots: [
      { from: { x: -95, y: 2.2, z: 112 }, lookAt: { x: -67, y: 2.5, z: 120 }, seconds: 6 },
      { from: { x: -80, y: 2, z: 118 }, lookAt: { x: -60, y: 2, z: 120 }, seconds: 4 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: -440, y: 4, z: 70 }, lookAt: { x: -380, y: 3, z: -20 }, seconds: 14 },
      { from: { x: -440, y: 6, z: 80 }, lookAt: { x: 100, y: 10, z: 375 }, seconds: 13 },
      { from: { x: -455, y: 12, z: 60 }, lookAt: { x: -90, y: 10, z: 120 }, seconds: 13 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): six primary, five optional
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-dig',
    text: 'Dig in with your company.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-dig-1',
    completeWhen: all(flag('dug-1'), flag('dug-2')),
  },
  {
    id: 'o-hold1',
    text: 'Hold the works through the first assault.',
    kind: 'primary',
    marker: 'm-redoubt',
    completeWhen: flag('a1-done'),
  },
  {
    id: 'o-hold2',
    text: 'Hold the works through the second assault.',
    kind: 'primary',
    marker: 'm-redoubt',
    completeWhen: flag('a2-done'),
  },
  {
    id: 'o-fence',
    text: 'Ask at the rail fence for powder.',
    kind: 'primary',
    marker: 'm-fence',
    completeWhen: flag('fence-done'),
  },
  {
    id: 'o-stand',
    text: 'Stay at the wall in the third assault until it is breached.',
    kind: 'primary',
    marker: 'm-redoubt',
    completeWhen: all(flag('breached'), not(flag('fell-back')), not(flag('left-before'))),
    failWhen: any(flag('fell-back'), flag('left-before')),
  },
  {
    id: 'o-out',
    text: 'Get out by the rear and reach the west edge.',
    kind: 'primary',
    marker: 'm-west-edge',
    completeWhen: all(flag('switched'), inZone('z-west-edge')),
  },
  {
    // Script 3.2 completes this when `a3-live` is set and `left-line` is not, but that is true
    // the moment the third assault forms, before N2 can set `left-line`. It completes at the
    // breach instead, so a player who leaves at N2 never gets it.
    id: 'o-place',
    text: 'Keep your place in the line.',
    kind: 'optional',
    marker: 'm-redoubt',
    completeWhen: all(flag('breached'), not(flag('left-line'))),
    failWhen: flag('left-line'),
  },
  {
    id: 'o-wounded',
    text: 'Help a wounded neighbour behind the wall.',
    kind: 'optional',
    marker: 'm-neighbour-1',
    completeWhen: all(flag('n1-helped'), inZone('z-rear-wall', 'neighbour-1')),
  },
  {
    id: 'o-rounds',
    text: 'Keep six rounds for the third assault.',
    kind: 'optional',
    marker: 'm-redoubt',
    completeWhen: flag('kept-rounds'),
  },
  {
    id: 'o-brown',
    text: 'Bring Peter Brown out.',
    kind: 'optional',
    completeWhen: flag('brown-out'),
  },
  {
    id: 'o-neighbour',
    text: "Help Poor's neighbour to the west edge.",
    kind: 'optional',
    marker: 'm-west-edge',
    completeWhen: all(
      flag('poor-helped'),
      inZone('z-west-edge', 'neighbour-poor'),
      not(dead('neighbour-poor')),
    ),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. Nothing here changes anything outside M13 (the choices never change M14).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-first',
    prompt:
      'Two lines of British regulars are climbing the slope toward the wall. Your officer has told you to wait.',
    speaker: 'officer-company',
    options: [
      {
        id: 'hold',
        label: 'Hold your fire until the word',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You held your fire until the British were close.',
        do: [say('d-a1-hold'), setFlag('n1-done')],
      },
      {
        id: 'early',
        label: 'Fire at the first line coming up the slope',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You fired at the first line and wasted powder.',
        do: [say('d-a1-early'), setFlag('fired-early'), setFlag('n1-done')],
      },
      {
        id: 'boxes',
        label: 'Leave your place to look through the nearby boxes',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You left your place to look through the boxes and found nothing.',
        do: [say('d-a1-boxes'), setFlag('left-line'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You froze at the parapet and held by accident.',
      gradeWeight: 0,
      do: [say('d-a1-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-third',
    prompt:
      'The British come up a third time with bayonets and no firing. Your box is nearly empty and the wall is low.',
    speaker: 'officer-company',
    options: [
      {
        id: 'fight',
        label: 'Fight on with the butt until the wall is breached',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You fought on at the wall until it was breached.',
        do: [say('d-a3-fight'), setFlag('n2-done')],
      },
      {
        id: 'fall',
        label: 'Fall back at once toward Bunker Hill',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You fell back toward Bunker Hill before the wall was breached.',
        do: [
          say('d-a3-fall'),
          setFlag('fell-back'),
          setFlag('left-line'),
          behave('peter-brown', 'follow:player'),
          setFlag('n2-done'),
        ],
      },
      {
        id: 'left',
        label: 'Leave the redoubt before the assault, as many did',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You left the redoubt before the assault.',
        do: [say('d-a3-left'), setFlag('left-before'), setFlag('left-line'), setFlag('n2-done')],
      },
      {
        id: 'parapet',
        label: 'Stay at the parapet to the end',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You stayed at the parapet to the end.',
        do: [cutscene('c-parapet'), end('o-wi-parapet')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the wall decided for you.',
      gradeWeight: -0.25,
      do: [say('d-a3-hesitate'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-neighbour',
    prompt:
      'A wounded man lies on the slope outside the rear wall. The retreating men are passing him.',
    speaker: 'narrator',
    options: [
      {
        id: 'help',
        label: 'Stop and help the wounded man',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stopped and helped the wounded man.',
        do: [
          say('d-poor-help'),
          setFlag('poor-helped'),
          { do: 'pair', kind: 'assist', actor: 'neighbour-poor', with: ['player'] },
          setFlag('n3-done'),
        ],
      },
      {
        id: 'go',
        label: 'Keep going',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You kept going and left him to others.',
        do: [say('d-poor-go'), behave('neighbour-poor', 'idle'), setFlag('n3-done')],
      },
      {
        id: 'throw',
        label: 'Throw down your musket to run faster',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You threw down your musket and ran.',
        do: [say('d-poor-throw'), setFlag('threw-musket'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You stood over him until another soldier took him along.',
      gradeWeight: 0,
      do: [
        say('d-poor-hesitate'),
        behave('neighbour-poor', 'flee:m-west-edge'),
        setFlag('n3-done'),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. Alertness: 0 at the start, 1 at dawn (the ships' fire
// is scripted and live NPCs do not fire), 2 when an assault steps off (an advance holds its
// fire), 3 when the line enters the open-fire zone. A cutscene or card is a hold, so the
// actions after it wait for it to end, and the dialogue of a cutscene counts as done when it
// ends. The cartridge count is read only through `ammoAtMost`.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- Beat 1: the dig ---
  {
    id: 'tr-start',
    when: objective('o-dig', 'active'),
    do: [
      MIDNIGHT_CARD,
      checkpoint('cp-start'),
      alert(0),
      hour(0.5, 2),
      show('m-dig-1'),
      show('m-dig-2'),
      say('d-dig'),
    ],
  },
  {
    id: 'tr-dig-1',
    when: interact('m-dig-1'),
    do: [setFlag('dug-1'), hide('m-dig-1')],
  },
  {
    id: 'tr-dig-2',
    when: interact('m-dig-2'),
    do: [setFlag('dug-2'), hide('m-dig-2')],
  },
  // --- Beat 2: dawn and the long morning. One list: card, cutscene, then the first shots. ---
  {
    id: 'tr-dawn',
    when: objective('o-dig', 'complete'),
    do: [
      checkpoint('cp-dig'),
      DAWN_CARD,
      hour(4.5, 20),
      cutscene('c-dawn'),
      alert(1),
      sound('snd-ship-gun', 'm-ships'),
      say('d-lively'),
      startTimer('t-lively', 12),
    ],
  },
  {
    id: 'tr-wait',
    when: timer('t-lively'),
    do: [
      hour(13.5, 30),
      setFlag('charlestown-burning'),
      sound('snd-fire-town', 'm-charlestown'),
      sound('snd-drum-advance', 'm-landing'),
      behave('g-dig', 'line-hold'),
      show('m-salem'),
      say('d-wait'),
      startTimer('t-wait', 45),
    ],
  },
  { id: 'tr-salem', when: interact('peter-salem'), do: [say('d-salem')] },
  // --- Beat 3: the first assault ---
  {
    id: 'tr-a1-form',
    when: timer('t-wait'),
    do: [
      checkpoint('cp-a1'),
      objectiveOn('o-hold1'),
      objectiveOn('o-place'),
      objectiveOn('o-rounds'),
      spawn('g-assault-1'),
      spawn('g-light-beach'),
      spawnActor('bo-1'),
      behave('g-assault-1', 'line-advance:m-redoubt-east'),
      behave('g-light-beach', 'line-advance:m-beach-wall'),
      behave('bo-1', 'line-advance:m-redoubt-east'),
      behave('g-redoubt', 'line-hold'),
      behave('g-breastwork', 'line-hold'),
      behave('g-durkee', 'line-hold'),
      behave('peter-brown', 'line-hold'),
      alert(2),
      hour(15.0, 20),
      setFlag('a1-live'),
      sound('snd-drum-advance', 'm-landing'),
      say('d-a1-form'),
    ],
  },
  {
    id: 'tr-n1',
    when: done('d-a1-form'),
    do: [{ do: 'startChoice', node: 'n-first' }],
  },
  {
    // The first shot only: `playerFired` stays true once set, so only assault 1 is checked.
    id: 'tr-early-fire',
    when: all(
      flag('a1-live'),
      not(flag('fire-free-1')),
      { kind: 'playerFired' },
      not(chose('n-first', 'early')),
    ),
    do: [setFlag('fired-early'), say('d-a1-early')],
  },
  {
    id: 'tr-fire-free-1',
    when: inZone('z-band-1', 'g-assault-1'),
    do: [setFlag('fire-free-1')],
  },
  {
    id: 'tr-a1-open',
    when: inZone('z-open-1', 'g-assault-1'),
    do: [alert(3)],
  },
  {
    id: 'tr-a1-fire',
    when: inZone('z-band-1', 'g-assault-1'),
    do: [
      say('d-a1-volley'),
      sound('snd-volley-bridge-militia', 'm-redoubt'),
      casualty('g-assault-1', 'dead', 7),
      casualty('g-assault-1', 'wounded', 4),
      startTimer('t-a1-break', 12),
    ],
  },
  {
    id: 'tr-a1-break',
    when: timer('t-a1-break'),
    do: [
      checkpoint('cp-a1-done'),
      setFlag('a1-done'),
      behave('g-assault-1', 'retreat:p-british-fall-back'),
      behave('g-light-beach', 'retreat:p-beach-back'),
      behave('bo-1', 'retreat:p-british-fall-back'),
      alert(2),
      say('d-a1-after'),
      startTimer('t-a2', 13),
    ],
  },
  // --- Beat 4: the second assault ---
  {
    id: 'tr-a2-form',
    when: timer('t-a2'),
    do: [
      despawn('g-assault-1'),
      despawnActor('bo-1'),
      spawn('g-assault-2'),
      spawnActor('bo-2'),
      behave('g-assault-2', 'line-advance:m-redoubt-east'),
      behave('g-light-beach', 'line-advance:m-beach-wall'),
      behave('bo-2', 'line-advance:m-redoubt-east'),
      objectiveOn('o-hold2'),
      setFlag('a2-live'),
      alert(2),
      hour(15.4, 15),
      sound('snd-drum-advance', 'm-landing'),
      say('d-a2-form'),
    ],
  },
  {
    id: 'tr-a2-open',
    when: inZone('z-open-1', 'g-assault-2'),
    do: [alert(3)],
  },
  {
    id: 'tr-a2-fire',
    when: inZone('z-band-2', 'g-assault-2'),
    do: [
      say('d-a2-volley'),
      sound('snd-volley-bridge-militia', 'm-redoubt'),
      casualty('g-assault-2', 'dead', 8),
      casualty('g-assault-2', 'wounded', 4),
      casualty('neighbour-1', 'wounded'),
      startTimer('t-a2-break', 14),
    ],
  },
  {
    id: 'tr-a2-break',
    when: timer('t-a2-break'),
    do: [
      setFlag('a2-done'),
      behave('g-assault-2', 'retreat:p-british-fall-back'),
      behave('g-light-beach', 'retreat:p-beach-back'),
      behave('bo-2', 'retreat:p-british-fall-back'),
      alert(1),
      objectiveOn('o-wounded'),
      show('m-neighbour-1'),
      hour(15.9, 20),
      say('d-a2-after'),
      startTimer('t-check', 8),
    ],
  },
  {
    // The assisted walk: the wounded man and the player walk as a pair, which caps the player's pace.
    id: 'tr-wounded',
    when: interact('neighbour-1'),
    do: [
      setFlag('n1-helped'),
      { do: 'pair', kind: 'assist', actor: 'neighbour-1', with: ['player'] },
      hide('m-neighbour-1'),
      say('d-wounded'),
    ],
  },
  {
    id: 'tr-wounded-home',
    when: all(flag('n1-helped'), inZone('z-rear-wall', 'neighbour-1')),
    do: [{ do: 'unpair', actor: 'neighbour-1' }],
  },
  // --- Beat 5: the powder check and the rail fence ---
  {
    id: 'tr-check',
    when: timer('t-check'),
    do: [
      checkpoint('cp-check'),
      despawn('g-assault-2'),
      despawn('g-light-beach'),
      despawnActor('bo-2'),
      objectiveOn('o-fence'),
      show('m-fence'),
      say('d-check'),
      startTimer('t-nag', 60),
    ],
  },
  {
    id: 'tr-check-nag',
    when: all(timer('t-nag'), not(flag('fence-done'))),
    do: [say('d-check')],
  },
  {
    // The Tier A card: a cutscene with the narrator's lines only. The flag is set after it.
    id: 'tr-fence',
    when: inZone('z-fence'),
    do: [
      cancelTimer('t-nag'),
      hide('m-fence'),
      cutscene('c-fence'),
      setFlag('fence-done'),
      checkpoint('cp-fence'),
    ],
  },
  {
    id: 'tr-fence-back',
    when: all(flag('fence-done'), inZone('z-company')),
    do: [say('d-fence-back'), startTimer('t-a3', 6)],
  },
  // --- Beat 6: the third assault ---
  {
    id: 'tr-a3-form',
    when: timer('t-a3'),
    do: [
      checkpoint('cp-a3'),
      spawn('g-assault-3'),
      spawnActor('bo-3'),
      behave('g-assault-3', 'charge-bayonet:m-redoubt-east'),
      behave('bo-3', 'charge-bayonet:m-redoubt-east'),
      objectiveOn('o-stand'),
      setFlag('a3-live'),
      alert(2),
      hour(16.5, 20),
      sound('snd-drum-advance', 'm-landing'),
      say('d-a3-form'),
    ],
  },
  {
    // Records the count at the start of assault 3 (not later); six or more rounds earns o-rounds.
    id: 'tr-kept-rounds',
    when: all(flag('a3-live'), not(ammoAtMost(5)), not(flag('kept-set'))),
    do: [setFlag('kept-rounds'), setFlag('kept-set')],
  },
  {
    id: 'tr-n2',
    when: done('d-a3-form'),
    do: [{ do: 'startChoice', node: 'n-third' }],
  },
  {
    id: 'tr-a3-open',
    when: inZone('z-open-3', 'g-assault-3'),
    do: [alert(3)],
  },
  {
    id: 'tr-a3-clash',
    when: inZone('z-wall-east', 'g-assault-3'),
    do: [
      say('d-a3-clash'),
      sound('snd-wall-melee', 'm-redoubt-east'),
      setFlag('clash'),
      casualty('g-redoubt', 'dead', 3),
      casualty('g-redoubt', 'wounded', 4),
      casualty('g-breastwork', 'wounded', 3),
      startTimer('t-breach', 30),
    ],
  },
  {
    id: 'tr-low',
    when: all(flag('a3-live'), not(flag('switched')), ammoAtMost(3)),
    do: [say('d-low')],
  },
  {
    // An empty box is a state, not a fail: the butt stroke is what remains.
    id: 'tr-empty',
    when: all(flag('a3-live'), not(flag('switched')), ammoAtMost(0)),
    do: [say('d-empty')],
  },
  // --- Beat 7: the breach and the rear gate ---
  {
    id: 'tr-breach',
    when: timer('t-breach'),
    do: [
      setFlag('breached'),
      BREACH_CARD,
      say('d-breach'),
      behave('g-redoubt', 'retreat:p-retreat'),
      behave('g-breastwork', 'retreat:p-retreat'),
      behave('g-dig', 'retreat:p-retreat'),
      behave('g-assault-3', 'line-hold'),
      objectiveOn('o-out'),
      startTimer('t-gate', 45),
      alert(3),
    ],
  },
  {
    // Brown goes out with a player who stood at the wall; after N2 `left` he stays.
    id: 'tr-breach-brown',
    when: all(flag('breached'), not(flag('left-before'))),
    do: [behave('peter-brown', 'follow:player'), objectiveOn('o-brown')],
  },
  {
    id: 'tr-brown-out',
    when: all(
      flag('breached'),
      inZone('z-rear-out'),
      inZone('z-rear-out', 'peter-brown'),
      not(flag('left-before')),
    ),
    do: [setFlag('brown-out')],
  },
  {
    // Switches when the player is out of the rear gate and Brown is with him (or has been left
    // behind at N2 `left`). `t-gate` fails the mission if the player lingers in the works.
    id: 'tr-switch',
    when: all(
      flag('breached'),
      inZone('z-rear-out'),
      any(inZone('z-rear-out', 'peter-brown'), flag('left-before')),
    ),
    do: [
      setFlag('switched'),
      cancelTimer('t-gate'),
      { do: 'switchRole', segment: 'seg-poor' },
      spawn('g-bunker'),
      spawnActor('neighbour-poor'),
      behave('peter-brown', 'flee:m-west-edge'),
      objectiveOn('o-neighbour'),
      startTimer('t-run', 140),
      checkpoint('cp-poor'),
      hour(16.9, 20),
      say('d-poor-start'),
    ],
  },
  // --- Beat 8: Poor's run ---
  {
    id: 'tr-n3',
    when: all(flag('switched'), inZone('z-neighbour')),
    do: [{ do: 'startChoice', node: 'n-neighbour' }],
  },
  {
    // The one scripted near miss: a splash of earth, no damage.
    id: 'tr-ship-miss',
    when: all(flag('switched'), inZone('z-ship-miss')),
    do: [sound('snd-ship-impact', 'z-ship-miss')],
  },
  {
    id: 'tr-run',
    when: all(flag('switched'), inZone('z-bunker-rise')),
    do: [say('d-run')],
  },
  {
    id: 'tr-poor-home',
    when: all(flag('poor-helped'), inZone('z-west-edge', 'neighbour-poor')),
    do: [{ do: 'unpair', actor: 'neighbour-poor' }],
  },
  // --- Beat 9: the close ---
  {
    // A player who stopped to help waits for the wounded man to arrive (or die) before the card.
    id: 'tr-edge',
    when: all(
      flag('switched'),
      inZone('z-west-edge'),
      any(
        not(flag('poor-helped')),
        inZone('z-west-edge', 'neighbour-poor'),
        dead('neighbour-poor'),
      ),
    ),
    do: [cancelTimer('t-run'), hour(17.3, 20), cutscene('c-end'), setFlag('edge-done')],
  },
  {
    id: 'tr-end-gone',
    when: all(flag('edge-done'), flag('left-before')),
    do: [end('o-pass-gone')],
  },
  {
    id: 'tr-end-full',
    when: all(flag('edge-done'), not(flag('left-before'))),
    do: [end('o-pass-full')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On the night of 16 June 1775 about a thousand Massachusetts and Connecticut men fortified Breed's Hill, not Bunker Hill as ordered. That afternoon General Howe landed more than two thousand men and attacked three times. The third attack took the redoubt after the Americans ran short of powder. The British lost more than a thousand killed and wounded, the Americans about 450 killed, wounded or taken. Charlestown burned. Black and Native men fought on the American side, among them Salem Poor, Peter Salem and at least fifteen Native men.";

const DRAMATIZED: string[] = [
  "The militiaman, his company, the officer, the wounded neighbours and almost every spoken line are invented. Peter Brown's and Colonel Prescott's words come from their own letters.",
  "Salem Poor speaks only plain commands. His officers' petition of December 1775 is real; accounts differ on his unit.",
  "The rail fence card rests on National Park Service and National Museum of the American Indian pages. No nation's own account of the day was found.",
  '"Don\'t fire until you see the whites of their eyes" is a legend. No writer of the time records it.',
  'The game shows about seventy men, not thousands, and moves the landing and the Neck off the map.',
];

const LIMITS: string[] = [
  'The British loss: 226 killed and 828 wounded is the usual figure; the American Battlefield Trust narrative gives 282 and 800, and a National Park Service lesson gives 268 killed. The card says "more than a thousand" for that reason.',
  'The American loss: 115 or 140 killed, 271 or 305 wounded, 30 or 31 captured, about 450 in all.',
  "The height of Breed's Hill: 62 feet (National Park Service), 75 feet (Massachusetts Historical Society); some say the hilltops were scraped in the 1820s and 1830s. The level uses the 1775 plan. The game also folds Bunker Hill's rise to about 330 meters from the redoubt, where the real distance is about half a kilometer.",
  "The time of each stage: the landing between about 1:00 and 2:00 p.m., the first assault at about 3:00 or 3:30, the gap between assaults from a quarter hour to an hour. The unit layout, the wings under Howe and Pigot and the size of the redoubt are reconstructions. Prescott's letter is the only first-hand command account and does not say what he told the men at any moment, so the lines the game gives him restate its content.",
  'Where Warren died (in the third assault or in the retreat) and where Pitcairn was hit; who shot Pitcairn, if anyone, is disputed. The card says "in the last fight" and "at the redoubt" for that reason.',
  "The Stockbridge-Munsee Community's own timeline says \"Mohicans serve in Battle of Bunker Hill\" (1775). It names no one and gives no place, so the game names no Stockbridge man and shows no scene. The Mashpee Wampanoag Tribe's own post on its Revolutionary War service does not mention the battle. The Mohegan Tribe's own pages could not be read.",
  "Petition: a commonly given number is fourteen officers; the source pages opened do not say the number, so the card says \"his officers\". Poor's unit is disputed: the petition names Colonel Frye's regiment and Captain Ames's company, while the National Park Service places him in an Andover company of Colonel Nixon's regiment, with Peter Salem.",
  'No order to withdraw from the redoubt is recorded in any source opened. The third assault is told as a fight with musket butts and stones because Prescott wrote that his men had "very few Bayonets" and little powder; the order of the fight at the wall is a reconstruction.',
  "The rail fence card. The National Park Service and the National Museum of the American Indian name Mohegan men in Captain Durkee's company at the fence and name Joseph Paugenit and Ebenezer Ephraim without a post. Both pages rest on Quintal's Patriots of Color (2004). The Native content is built from published sources only: no nation was contacted, none has reviewed this mission, and the nations' own accounts of the day are theirs to tell.",
  "Where the player stands. Peter Brown is placed at the player's elbow, and Peter Salem in the redoubt in Captain Drury's company; where either stood is not recorded. Stark's, Knowlton's and Durkee's men all at the fence agree in kind across the sources opened, but the order of arrival is not.",
  'The weather is a warm, clear afternoon of about 80 F with a southwest wind. The old tradition of the hottest day is later, so the game has no heat. Sun angles, the moon and the tide are computed, not recorded.',
  'What "historical" means in the choices. No source records what any one man did at the wall, at the third assault or for a wounded neighbour. The marked option at each choice is the likeliest reading, not an act on record: holding fire until the word follows the order the sources give to the whole line, and fighting on with the butt follows Prescott\'s own account of the redoubt. Stopping to help the wounded man is the least certain of the three; no source records any man doing it. The game does not say any of these things happened to the player.',
];

const SOURCES: SourceRef[] = [
  {
    title: 'National Park Service, The Battle of Bunker Hill',
    url: 'https://www.nps.gov/articles/000/the-battle-of-bunker-hill.htm',
  },
  {
    title: "National Park Service, Breed's v. Bunker Hill",
    url: 'https://www.nps.gov/articles/000/breeds-v-bunker-hill.htm',
  },
  {
    title: 'National Park Service, Fields of Deception: The Bunker Hill Battlefield',
    url: 'https://home.nps.gov/articles/bunker-hill-battlefield.htm',
  },
  {
    title: 'National Park Service, Native Americans at Bunker Hill',
    url: 'https://www.nps.gov/bost/learn/historyculture/nativeamerican.htm',
  },
  {
    title: 'National Park Service, Samuel Ashbow: A Forgotten Casualty of Bunker Hill',
    url: 'https://home.nps.gov/articles/samuel-ashbow-a-forgotten-casualty-of-bunker-hill.htm',
  },
  { title: 'National Park Service, Salem Poor', url: 'https://www.nps.gov/people/salem-poor.htm' },
  {
    title: 'National Park Service, Peter Salem',
    url: 'https://www.nps.gov/people/peter-salem.htm',
  },
  {
    title: 'American Battlefield Trust, Bunker Hill',
    url: 'https://www.battlefields.org/learn/revolutionary-war/battles/bunker-hill',
  },
  POOR,
  BROWN,
  PRESCOTT,
  {
    title: 'Massachusetts Historical Society, The Decisive Day Is Come',
    url: 'https://www.masshist.org/features/bunker-hill/essay',
  },
  {
    title:
      "National Museum of the American Indian, From Boston's Streets to Bunker Hill (Hauptman)",
    url: 'https://www.americanindianmagazine.org/story/bostons-streets-to-bunker-hill',
  },
  {
    title: 'Stockbridge-Munsee Community, tribal history timeline',
    url: 'https://mohican-nsn.gov/tribal-history-timeline/',
  },
  ABIGAIL,
];

export const M13: MissionDef = {
  schemaVersion: 3,
  id: 'a4-breeds-hill',
  act: 4,
  order: 13,
  title: "Breed's Hill",
  date: { start: '1775-06-16', end: '1775-06-17', label: 'June 16, 1775, about nine at night' },
  place: {
    name: PLACE_NAME,
    region: REGION,
    // A reference-site coordinate for the hill, not a survey point.
    lat: 42.3763,
    lon: -71.0609,
  },
  role: MILITIAMAN,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-04-boston',
    terrain: 'set-04-boston-m6',
    sizeMeters: [1000, 1000],
    spawn: at(-95, 152, 90),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 21, weather: 'clear', season: 'summer' },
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
        'You fell on the hill. The Americans lost about 450 killed, wounded or taken that day.',
    },
    {
      id: 'fc-taken-redoubt',
      when: all(timer('t-gate'), not(flag('switched'))),
      outcome: 'o-fail-taken',
      message:
        'You were still in the works when the British took them. About thirty Americans were captured.',
    },
    {
      id: 'fc-taken-run',
      when: all(timer('t-run'), not(flag('edge-done'))),
      outcome: 'o-fail-taken',
      message: 'The British reached you on the slope. About thirty Americans were captured.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The dig, at the south wall' },
    { id: 'cp-dig', label: 'The redoubt at dawn' },
    { id: 'cp-a1', label: 'The parapet, before the first assault' },
    { id: 'cp-a1-done', label: 'The redoubt, between assaults' },
    { id: 'cp-check', label: 'The redoubt, before the walk to the fence' },
    { id: 'cp-fence', label: 'The rail fence' },
    { id: 'cp-a3', label: 'The parapet, before the third assault' },
    { id: 'cp-poor', label: 'The slope outside the rear wall' },
  ],
  outcomes: [
    {
      id: 'o-pass-full',
      kind: 'pass',
      title: 'Out by the Rear',
      summary:
        "You held the works through two assaults, fought at the wall in the third, and went out by the rear. Salem Poor's run took you to the west edge.",
    },
    {
      id: 'o-pass-gone',
      kind: 'pass',
      title: 'Gone Before the Third',
      summary:
        'You left before the third assault, as many militiamen did. The run took you to the west edge.',
      gradeCap: 'C',
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed on the Hill',
      summary: 'You fell on the hill. The Americans lost about 450 killed, wounded or taken.',
    },
    {
      id: 'o-fail-taken',
      kind: 'fail',
      title: 'Taken at the Redoubt',
      summary: 'You were taken. About thirty Americans were captured that day.',
    },
    {
      id: 'o-wi-parapet',
      kind: 'whatif',
      title: 'The Parapet',
      summary:
        'You stayed at the parapet after the wall was breached. About thirty Americans were captured that day.',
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
