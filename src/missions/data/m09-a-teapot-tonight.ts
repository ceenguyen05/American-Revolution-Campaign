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
  Weather,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M9, A Teapot Tonight (spring and 16 December 1773, Boston). Source of truth for the beats,
 * numbers and wording is docs/missions/m09-a-teapot-tonight.md; the dialogue ids below (d-intro,
 * d-seg-start ...) are the script's ids. Rulings: docs/decisions/0022-act-iii-outline-decisions.md
 * (D-49: the player carries the printed letter to a representative's house and never plays an
 * enslaved person; no real person gets an invented inner life; the player's trade is a game
 * invention) and the Boston research doc docs/research/battles/boston-1765-1773.md.
 *
 * Two chunks, in order:
 *   1. `seg-messenger`, a free Black Bostonian (composite, free by construction), spring 1773, on
 *      the S6b crop of location set #4 (the mission's own map, 900 x 600 m, 0.54 km2): carry the
 *      printed letter of 20 April 1773 to a representative's door. The mission opens with this
 *      segment (the intro cutscene plays first, then `switchRole`).
 *   2. `main`, a Boston tradesman, a shipwright (composite, the trade is the game's), 16 December
 *      1773, in the second stage `st-wharf` (S6c, Griffin's Wharf, 700 x 700 m, 0.49 km2).
 * Nobody is armed. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise. Every position is a blockout value: the wharf's exact
 * site is disputed, Old South is a card and a cutscene (about 0.8 km from the wharf by estimate,
 * folded to a 280 m street), and the three ships are placed by design.
 *
 * Native content (Tier B closing card, native-nations.md 2.1 rule 4, ADR 0022): no actor, group or
 * role is Native. The disguise is soot, red ochre and cloaks worn by colonists; the `tea-party-man`
 * character and the `tea-party-disguise` outfit are never a Native costume (no feathers, no beadwork,
 * no headdress). The last two cutscenes name nations as they appear in their own pages and the
 * Park Service, and say no source opened puts a Native person at Old South or the wharf.
 *
 * Wording: the narrator never gives an invented slogan. The cries are the sources' (the Park
 * Service's "Boston Harbor, a teapot tonight!"). Samuel Adams's line is labelled as the Trust has
 * it, with no contemporary record cited. Every spoken line of the player, the representative, the
 * printer, the boy and the party's leader is invented and said so in the History Notes; the
 * petitioners speak no invented words and appear in captions only.
 *
 * Not exported from data/index.ts on purpose (ADR 0014: an export would unlock it after M12). It
 * is listed in ./unreleased.ts and covered by tests/unit/mission-data-m09.test.ts.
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
const env = (h: number, transitionSeconds: number, weather?: Weather): Action =>
  weather === undefined
    ? { do: 'setEnvironment', hour: h, transitionSeconds }
    : { do: 'setEnvironment', hour: h, weather, transitionSeconds };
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
const addFlag = (name: string, by = 1): Action => ({ do: 'addFlag', flag: name, by });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10)
// ---------------------------------------------------------------------------

const NPS_TEA: SourceRef = {
  title: 'National Park Service, Boston Tea Party in Real Time',
  url: 'https://home.nps.gov/articles/000/boston-tea-party-in-real-time.htm',
};
const ABT_TEA: SourceRef = {
  title: 'American Battlefield Trust, "Boston a Teapot Tonight!"',
  url: 'https://www.battlefields.org/learn/articles/boston-teapot-tonight',
};
const BOCHUM: SourceRef = {
  title: 'Ruhr-Universitaet Bochum, Petition by four Slaves, 1773 (letter of 20 April 1773)',
  url: 'https://www.ruhr-uni-bochum.de/gna/Quellensammlung/02/02_petitionbyfourslaves_1773.htm',
};
const HEWITT: SourceRef = {
  title:
    'Peter Bestes and Massachusetts Slaves, Letter to Local Representatives (1773), in a Macmillan sourcebook',
  url: 'https://digfir-published.macmillanusa.com/hewittsources/hewittsources_ch5_6.html',
};
const BELL_PRINCE: SourceRef = {
  title:
    'J. L. Bell, Newton Prince and the Struggle for Liberty, Journal of the American Revolution (2 December 2014)',
  url: 'https://allthingsliberty.com/2014/12/newton-prince-and-the-struggle-for-liberty/',
};
const NPS_STANWIX: SourceRef = {
  title: 'National Park Service, 1768 Boundary Line Treaty of Fort Stanwix',
  url: 'https://www.nps.gov/articles/000/1768-boundary-line-treaty-of-fort-stanwix.htm',
};
const ONONDAGA: SourceRef = {
  title:
    'Onondaga Nation, A chronology of major events affecting the Onondagas before and after the American Revolution, 1763 to 1832',
  url: 'https://www.onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832',
};
const ONEIDA: SourceRef = {
  title: 'Oneida Indian Nation, Hanyery: Beyond Oriskany',
  url: 'https://www.oneidaindiannation.com/stories-and-heritage-hanyery-beyond-oriskany',
};
const ENCYC_VA: SourceRef = {
  title: "Encyclopedia Virginia, Lord Dunmore's War",
  url: 'https://encyclopediavirginia.org/entries/lord-dunmores-war/',
};
const ABSENTEE: SourceRef = {
  title: 'Absentee-Shawnee Tribe of Indians of Oklahoma, About Us',
  url: 'https://www.astribe.com/about-us',
};
const SRMT: SourceRef = {
  title: 'Saint Regis Mohawk Tribe, official website',
  url: 'https://www.srmt-nsn.gov',
};
const MCK: SourceRef = {
  title: 'Mohawk Council of Kahnawà:ke, official website',
  url: 'https://www.kahnawake.com',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula (captionDurationMs). The petitioners'
// words appear only in narrator lines, as the sources print them; every other spoken line
// is invented except the one cry the Park Service gives.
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
      "Boston, 1773. Three ships, the Dartmouth, the Eleanor and the Beaver, lie at Griffin's Wharf with 342 chests of East India Company tea aboard.",
      'neutral',
    ),
    l(
      'narrator',
      "In the spring a letter goes round the town that has nothing to do with tea. In December the tea is the whole town's business.",
      'neutral',
    ),
    l(
      'narrator',
      'You will be two people: a free Black Bostonian carrying a printed letter in April, and a tradesman in the crowd on the night of 16 December.',
      'neutral',
    ),
  ],

  // --- Segment 1: the letter (April 1773) ---
  'd-seg-start': [
    l(
      'narrator',
      'The Ruhr-Universität Bochum prints a letter dated 20 April 1773 and signed by Peter Bestes, Sambo Freeman, Felix Holbrook and Chester Joie, who say they write for the enslaved people of the province.',
      'neutral',
      { attested: BOCHUM },
    ),
    l(
      'narrator',
      'It reads in part, "The divine spirit of freedom, seems to fire every humane breast on this continent, except such as are bribed to assist in executing the execrable plan."',
      'neutral',
      { attested: HEWITT },
    ),
    l(
      'narrator',
      'The letter is printed for the legislators. You are free, and you have a bundle of copies under your arm. The signers speak for themselves; the game gives them no words they did not print.',
      'neutral',
    ),
  ],
  'd-n1-deliver': [
    l(
      'narrator',
      "You take the letter to a representative's door. The house and the man are the game's.",
      'neutral',
    ),
  ],
  'd-n1-printer': [
    l(
      'narrator',
      "You take the bundle to a printer's shop to be handed out. The shop is the game's.",
      'neutral',
    ),
  ],
  'd-n1-hold': [
    l(
      'narrator',
      'You put the bundle in the bottom of a cupboard, for fear of who might see it. No source says that anyone did.',
      'neutral',
    ),
  ],
  'd-n1-hesitate': [
    l(
      'narrator',
      'You stand in the street until the bundle is all you are thinking about. Then you walk.',
      'neutral',
    ),
  ],
  'd-delivered': [
    l('rep', 'Leave it with me. I will read it tonight.', 'neutral', { to: 'player' }),
    l(
      'narrator',
      'Bell writes that Samuel Dexter later recalled being "called out of the Council Chamber, and very politely presented with the pamphlet by Newton" Prince, a free man, who had copies for other House members.',
      'neutral',
      { attested: BELL_PRINCE },
    ),
    l(
      'narrator',
      "You are not Prince. No source says what the man at this door did with the letter, and Bell's article describes no answer from the legislature to it.",
      'neutral',
    ),
  ],
  'd-printed': [
    l('printer', 'I will see that every member has one by Monday.', 'neutral', { to: 'player' }),
    l(
      'narrator',
      "The letter was printed to be handed out, and the printer's shop is a fair place for it to go.",
      'neutral',
    ),
  ],
  'd-held': [
    l(
      'narrator',
      'The letter does not reach the door you meant for it. Others carried theirs.',
      'neutral',
    ),
  ],

  // --- Main: 16 December 1773 ---
  'd-street': [
    l(
      'narrator',
      'You stand in the freezing rain outside Old South. Men black their faces with soot and wrap themselves in cloaks.',
      'neutral',
    ),
    l(
      'narrator',
      'The Park Service counts about 150 men "concealing their identities with cloaks and soot for their faces."',
      'neutral',
      { attested: NPS_TEA },
    ),
  ],
  'd-n2-wait': [l('narrator', 'You wait among the others and say nothing.', 'neutral')],
  'd-n2-cry': [
    l('player', 'Boston Harbor, a teapot tonight!', 'determined', {
      delivery: 'shout',
      attested: NPS_TEA,
    }),
    l('narrator', 'Others take it up, and the crowd moves toward the wharf.', 'neutral'),
  ],
  'd-wi-warn': [
    l(
      'narrator',
      "You slip away to warn a ship's master. No source in hand says that anyone did, or what a warning would have changed.",
      'neutral',
    ),
  ],
  'd-n2-hesitate': [
    l(
      'narrator',
      'You stand in the rain while the crowd moves off without you. You hurry after it.',
      'neutral',
    ),
  ],
  'd-march': [
    l(
      'narrator',
      "The men walk to Griffin's Wharf. The Park Service says the walk took ten minutes. The wharf's exact site is disputed, and the game places it by design.",
      'neutral',
      { attested: NPS_TEA },
    ),
  ],
  'd-split': [
    l(
      'narrator',
      'At the wharf the men split into three groups, one for each ship. The Park Service says they meet "no resistance from the ships\' crews."',
      'neutral',
      { attested: NPS_TEA },
    ),
  ],
  'd-aboard': [
    l(
      'narrator',
      'Your group goes up the gangway of the Dartmouth. A boy is on deck among the crew, and a mate is watching your hands.',
      'neutral',
    ),
    l('narrator', "No source places a boy on the ships. The boy is the game's.", 'neutral'),
  ],
  'd-n3-tell': [
    l('player', 'No harm to you or your ship. Open the hatches, and stand aside.', 'determined', {
      to: 'mate',
    }),
    l('mate', 'You will have no trouble from us.', 'afraid', { to: 'player' }),
  ],
  'd-n3-smash': [
    l(
      'narrator',
      'You break open a crate that is not tea. In this game, that ends the night.',
      'neutral',
    ),
  ],
  'd-n3-pocket': [
    l(
      'narrator',
      'You slip a handful of tea into your coat. A common story says some did; no page opened for this game has it.',
      'neutral',
    ),
  ],
  'd-n3-boy': [
    l(
      'player',
      'Come on, lad. Down the gangway and home, before the chests come up.',
      'determined',
      { to: 'boy' },
    ),
    l('boy', 'Yes, sir.', 'afraid', { to: 'player' }),
  ],
  'd-n3-hesitate': [
    l('narrator', 'You stand on the deck until the work begins around you.', 'neutral'),
  ],
  'd-tea': [
    l(
      'narrator',
      'The hatches are open. Chests come up and are split open, and the tea goes over the side. The party means to destroy the tea and nothing else.',
      'neutral',
    ),
  ],
  'd-lock': [
    l(
      'narrator',
      'The Park Service says that "A single lock has been accidentally broken during the action," and that the Sons of Liberty would replace it.',
      'neutral',
      { attested: NPS_TEA },
    ),
  ],
  'd-n4-report': [
    l('player', 'A lock has gone. We should say so, and make it good.', 'determined', {
      to: 'leader',
    }),
    l('leader', 'We will see it mended. Back to the chests.', 'neutral', { to: 'player' }),
  ],
  'd-n4-replace': [
    l(
      'narrator',
      'You wedge the lock shut with a nail and say nothing. No source says that anyone did.',
      'neutral',
    ),
  ],
  'd-n4-silent': [l('narrator', 'You say nothing and go back to the chests.', 'neutral')],
  'd-n4-hesitate': [l('narrator', 'You look at the lock and leave it where it lies.', 'neutral')],
  'd-oldsouth': [
    l(
      'narrator',
      '16 December. At ten in the morning, "Nearly 5,000 people, a third of Boston\'s entire population," crowd into Old South Meeting House. The meeting adjourns until three while Francis Rotch rides ten miles to Governor Hutchinson\'s house in Milton.',
      'neutral',
      { attested: NPS_TEA },
    ),
    l(
      'narrator',
      'By four the meeting is restless. At about a quarter to six Rotch returns "through the freezing December rain."',
      'neutral',
      { attested: NPS_TEA },
    ),
    l(
      'narrator',
      'The American Battlefield Trust has Samuel Adams tell the hall, "This meeting can do nothing further to save the country." The page cites no contemporary record, so the game takes it as tradition.',
      'neutral',
      { attested: ABT_TEA },
    ),
  ],
  'd-end': [
    l(
      'narrator',
      "By about nine o'clock the party had destroyed all 342 chests of East India Company tea aboard the three ships.",
      'neutral',
      { attested: NPS_TEA },
    ),
    l(
      'narrator',
      'George Hewes remembered that "the stillest night ensued that Boston had enjoyed for many months."',
      'neutral',
      { attested: NPS_TEA },
    ),
  ],
  'd-nations': [
    l(
      'narrator',
      'No source opened puts a Native person at Old South or at the wharf. The men wore soot and cloaks, and the costume took its name from the Mohawk. The Park Service says they wore Mohawk motifs as a symbol of their cause.',
      'neutral',
      { attested: NPS_TEA },
    ),
    l(
      'narrator',
      "The Kanien'kehá:ka, the Mohawk, are here today, among them the Saint Regis Mohawk Tribe at Akwesasne and the Mohawk Council of Kahnawà:ke.",
      'neutral',
      { attested: SRMT },
    ),
    l(
      'narrator',
      'The Proclamation of 1763 did not hold. At Fort Stanwix in 1768 the Haudenosaunee and Sir William Johnson drew a new line west. The Park Service says the Mohawk, Oneida, Tuscarora, Onondaga, Cayuga and Seneca signed.',
      'neutral',
      { attested: NPS_STANWIX },
    ),
    l(
      'narrator',
      'The Oneida Indian Nation says the British "coerced the Oneidas into ceding a section of their territory, including lands encompassing Oriska."',
      'neutral',
      { attested: ONEIDA },
    ),
    l(
      'narrator',
      'The Onondaga Nation calls it "a line the Haudenosaunee assert is the final line," and says the 1774 treaty at Camp Charlotte "violates the 1768 Treaty of Fort Stanwix."',
      'neutral',
      { attested: ONONDAGA },
    ),
    l(
      'narrator',
      'Encyclopedia Virginia says the Shawnee "did not recognize the authority of the Six Nations to cede the territory."',
      'neutral',
      { attested: ENCYC_VA },
    ),
    l(
      'narrator',
      'The Absentee-Shawnee Tribe says "there are three federally-recognized tribes of the Shawnee People." They, the Oneida Indian Nation and the Onondaga Nation are present today.',
      'neutral',
      { attested: ABSENTEE },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles, segments and cards
// ---------------------------------------------------------------------------

const REGION = 'Province of Massachusetts Bay';
const PLACE_NAME = 'Boston';

/** The messenger: a composite, free by construction (D-49), unarmed. Never Newton Prince and never a signer. */
const MESSENGER: RoleDef = {
  title: 'A free Black Bostonian carrying the printed letter (composite)',
  sex: 'choice',
  side: 'civilian',
  outfit: 'civilian-artisan',
  loadout: [],
};

/** The player on 16 December: a composite tradesman; the trade (shipwright) is the game's. */
const TRADESMAN: RoleDef = {
  title: 'A Boston tradesman, a shipwright (composite)',
  sex: 'male',
  side: 'civilian',
  outfit: 'tea-party-disguise',
  loadout: [],
};

const segments: SegmentDef[] = [
  {
    id: 'seg-messenger',
    role: MESSENGER,
    card: {
      date: { start: '1773-04-20', label: 'April 1773' },
      place: { name: 'A street in Boston', region: REGION },
    },
    spawn: at(-150, 90, 90),
  },
];

// ---------------------------------------------------------------------------
// Map 1: set #4, the S6b crop (King Street and Dock Square), 900 x 600 m (0.54 km2), for the
// letter. Map 2 (stage `st-wharf`): the S6c crop, Griffin's Wharf, 700 x 700 m (0.49 km2). On
// stage 2 the street from Old South runs along z = -40 from the west edge to the wharf head at
// (20, 0); the wharf runs east to (170, 0); the Beaver lies on the north side nearest the head, the
// Dartmouth on the north side at the end, the Eleanor on the south side. All G.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-street', -110, 70, 40, 'A Boston street'),
  circle('z-rep-door', 80, -60, 4),
  circle('z-printer', -120, 82, 4),
];

const markers: MarkerDef[] = [
  marker('m-rep-door', "A representative's door", v(80, -60)),
  marker('m-printer', "A printer's shop", v(-120, 82)),
];

const stageZones: ZoneDef[] = [
  circle('z-oldsouth', -285, -40, 18, 'Outside Old South'),
  circle('z-wharf-head', 20, 0, 14, "The head of Griffin's Wharf"),
  box('z-deck', 140, -22, 34, 10, 12),
  circle('z-ship-b', 60, -22, 10),
  circle('z-ship-e', 100, 24, 10),
  circle('z-customs', 10, 70, 22, 'The customs watcher'),
  circle('z-shore', -20, 50, 30),
  circle('z-gangway', 130, -10, 4),
];
const stageMarkers: MarkerDef[] = [
  marker('m-oldsouth', 'Outside Old South', v(-285, -40)),
  marker('m-wharf-head', 'The wharf', v(20, 0)),
  marker('m-ship-a', 'The Dartmouth', v(140, -22)),
  marker('m-ship-b', 'The Beaver', v(60, -22), false),
  marker('m-ship-e', 'The Eleanor', v(100, 24), false),
  marker('m-chest-1', 'The first stack of chests', v(132, -22)),
  marker('m-chest-2', 'The second stack of chests', v(146, -22)),
  marker('m-chest-3', 'The third stack of chests', v(140, -27)),
  { ...marker('m-leader', "The party's leaders", v(120, -14)), side: 'friend' },
  { ...marker('m-boy', 'The boy', v(150, -18)), side: 'friend' },
  marker('m-boy-out', 'The gangway', v(170, -8), false),
];
const stagePaths: PathDef[] = [
  path('p-march', [v(-285, -40), v(-160, -40), v(-60, -30), v(0, -8), v(20, 0)]),
];

const stages: StageDef[] = [
  {
    id: 'st-wharf',
    map: {
      pack: 'set-04-boston',
      terrain: 'set-04-boston-m3',
      sizeMeters: [700, 700],
      spawn: at(-285, -40, 90),
      zones: stageZones,
      markers: stageMarkers,
      paths: stagePaths,
    },
    card: {
      date: { start: '1773-12-16', label: 'December 16, 1773, a quarter to six' },
      place: { name: 'Old South Meeting House, Boston', region: REGION },
    },
    // Freezing rain at 5:45 (NPS); the sun set at about 16:29 (computed), so it is full dark.
    environment: { startHour: 17.75, weather: 'rain', season: 'winter' },
  },
];

// ---------------------------------------------------------------------------
// Cast (script 8). Nobody is Native. The representative, the printer, the mate, the boy, the
// party's leader and the customs watcher are composites, said so in the History Notes.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'rep',
    name: 'A representative',
    character: 'civilian-gentleman',
    side: 'civilian',
    spawn: at(78.5, -60.5, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'printer',
    name: 'A printer',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(-120, 84, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate',
    name: "The Dartmouth's mate",
    character: 'sailor',
    side: 'civilian',
    spawn: at(142, -18, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-wharf',
  },
  {
    id: 'boy',
    name: 'A boy of the crew',
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(150, -18, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-wharf',
  },
  {
    id: 'leader',
    name: "One of the party's leaders",
    character: 'tea-party-man',
    side: 'civilian',
    spawn: at(120, -14, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-wharf',
  },
  {
    // A loyalist or customs man who might name a masked man. A game rule (G): no source says that
    // anyone was named. He watches the shore end of the wharf and never reaches the deck.
    id: 'customs-man',
    name: 'A customs watcher',
    character: 'civilian-gentleman',
    side: 'loyalist',
    spawn: at(10, 70, 270),
    behavior: 'guard:z-customs',
    essential: true,
    npc: { sight: 16, fovDeg: 40, lantern: true },
    initial: false,
    stage: 'st-wharf',
  },
];

/** Crowds are unarmed: no firearm, nobody is anybody's target. */
const CROWD_NPC = { troop: 'unarmed' } as const;

const party = (id: string, unit: string): GroupDef => ({
  id,
  side: 'civilian',
  unit,
  character: 'tea-party-man',
  count: 12,
  formation: 'column',
  spawn: at(-285, -40, 90),
  behavior: 'idle',
  initial: false,
  stage: 'st-wharf',
  npc: { ...CROWD_NPC },
});

const groups: GroupDef[] = [
  {
    id: 'g-street',
    side: 'civilian',
    unit: 'People in the street (8 shown)',
    character: 'civilian-artisan',
    characters: ['civilian-artisan', 'civilian-woman-working', 'civilian-gentleman', 'sailor'],
    count: 8,
    formation: 'crowd',
    spawn: at(-110, 70, 0),
    behavior: 'crowd:z-street',
    npc: { ...CROWD_NPC },
  },
  party(
    'g-party-a',
    'The Dartmouth party (12 shown; the Park Service says about 150 in three groups)',
  ),
  party('g-party-b', 'The Beaver party (12 shown)'),
  party('g-party-e', 'The Eleanor party (12 shown)'),
  {
    id: 'g-crews',
    side: 'civilian',
    unit: "The ships' crews (12 shown)",
    character: 'sailor',
    count: 12,
    formation: 'crowd',
    spawn: at(100, 0, 0),
    behavior: 'idle',
    initial: false,
    stage: 'st-wharf',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-shore',
    side: 'civilian',
    unit: 'People watching from the shore (20 shown)',
    character: 'civilian-artisan',
    characters: [
      'civilian-artisan',
      'civilian-woman-working',
      'civilian-boy',
      'civilian-gentleman',
    ],
    count: 20,
    formation: 'crowd',
    spawn: at(-20, 50, 0),
    behavior: 'crowd:z-shore',
    initial: false,
    stage: 'st-wharf',
    npc: { ...CROWD_NPC },
  },
];

const PARTY_GROUPS = ['g-party-a', 'g-party-b', 'g-party-e'] as const;

// ---------------------------------------------------------------------------
// Cutscenes (script 12). Shots are blockout positions.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: 180, y: 6, z: 40 }, lookAt: { x: 120, y: 5, z: -10 }, seconds: 12 },
  { from: { x: -150, y: 4, z: 120 }, lookAt: { x: -120, y: 3, z: 82 }, seconds: 12 },
  { from: { x: 60, y: 20, z: 100 }, lookAt: { x: 120, y: 5, z: -20 }, seconds: 12 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-oldsouth',
    dialogue: 'd-oldsouth',
    shots: [
      { from: { x: -270, y: 4, z: -10 }, lookAt: { x: -285, y: 6, z: -40 }, seconds: 14 },
      { from: { x: -240, y: 3, z: -60 }, lookAt: { x: -285, y: 3, z: -40 }, seconds: 14 },
      { from: { x: -300, y: 8, z: -20 }, lookAt: { x: -285, y: 8, z: -50 }, seconds: 14 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    cues: [{ at: 6, sound: 'snd-tea-splash' }],
    shots: [
      { from: { x: 60, y: 10, z: 50 }, lookAt: { x: 130, y: 3, z: -20 }, seconds: 10 },
      { from: { x: 120, y: 6, z: 20 }, lookAt: { x: 140, y: 2, z: -22 }, seconds: 10 },
    ],
  },
  {
    id: 'c-nations',
    dialogue: 'd-nations',
    shots: [
      { from: { x: 20, y: 6, z: 40 }, lookAt: { x: 100, y: 3, z: -10 }, seconds: 14 },
      { from: { x: 90, y: 12, z: 60 }, lookAt: { x: 140, y: 2, z: -20 }, seconds: 14 },
      { from: { x: -60, y: 8, z: 30 }, lookAt: { x: 20, y: 2, z: 0 }, seconds: 14 },
      { from: { x: 30, y: 30, z: 120 }, lookAt: { x: 90, y: 0, z: 0 }, seconds: 14 },
      { from: { x: 150, y: 8, z: 40 }, lookAt: { x: 100, y: 3, z: 0 }, seconds: 14 },
      { from: { x: 60, y: 20, z: 100 }, lookAt: { x: 100, y: 3, z: -20 }, seconds: 14 },
      { from: { x: 120, y: 5, z: 60 }, lookAt: { x: 130, y: 3, z: -20 }, seconds: 14 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): three primary, four optional
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-letter',
    text: 'Carry the printed letter to a representative.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-rep-door',
    completeWhen: flag('delivered'),
    failWhen: flag('held'),
  },
  {
    id: 'o-board',
    text: 'Walk to the wharf with your group and go aboard.',
    kind: 'primary',
    marker: 'm-ship-a',
    completeWhen: flag('aboard'),
  },
  {
    id: 'o-tea',
    text: 'Destroy the tea, and only the tea.',
    kind: 'primary',
    marker: 'm-chest-1',
    completeWhen: flag('tea-done'),
  },
  {
    id: 'o-printer',
    text: "Leave a copy at the printer's shop.",
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-printer',
    completeWhen: flag('printer-visit'),
  },
  {
    id: 'o-crew',
    text: 'Tell the crew no harm is meant.',
    kind: 'optional',
    completeWhen: flag('told'),
  },
  {
    id: 'o-boy',
    text: 'Help the boy off the deck.',
    kind: 'optional',
    marker: 'm-boy',
    completeWhen: flag('boy-safe'),
  },
  {
    id: 'o-report',
    text: "Report the broken lock to your party's leaders.",
    kind: 'optional',
    completeWhen: flag('reported'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. N1 has the documented course (copies for the legislators). N3 `tell` follows Wyeth's own
// account (not re-read here); `pocket` and `boy` are design frames. Nothing here changes anything
// outside M9 (the choices never change M10).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-letter',
    prompt: 'You have a bundle of the printed letter. Where does it go?',
    speaker: 'narrator',
    options: [
      {
        id: 'deliver',
        label: "Deliver it to a representative's house",
        detail: 'The letter was printed for the legislators.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You carried the letter to a representative's door.",
        do: [say('d-n1-deliver'), setFlag('route-door'), show('m-rep-door'), setFlag('n1-done')],
      },
      {
        id: 'printer',
        label: "Take the bundle to a printer's shop to hand out",
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: "You left the bundle at a printer's shop to be handed out.",
        do: [say('d-n1-printer'), setFlag('route-printer'), setFlag('n1-done')],
      },
      {
        id: 'hold',
        label: 'Hold it back for fear',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You held the letter back for fear.',
        do: [say('d-n1-hold'), setFlag('held'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You stood in the street and then carried it to a door.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('route-door'), show('m-rep-door'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-recess',
    prompt: 'The shout is going up for the wharf. Rotch is back, and there is no pass.',
    speaker: 'narrator',
    options: [
      {
        id: 'wait',
        label: 'Wait quietly with the others',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You waited quietly with the others.',
        do: [say('d-n2-wait'), setFlag('n2-done')],
      },
      {
        id: 'cry',
        label: 'Shout the cry for the wharf',
        detail: 'The Park Service has the cry "Boston Harbor, a teapot tonight!"',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.25,
        summary: 'You took up the cry for the wharf.',
        do: [say('d-n2-cry'), setFlag('n2-done')],
      },
      {
        id: 'warn',
        label: "Slip away to warn a ship's master",
        detail: 'Ends the mission: a what-if.',
        tone: 'dark',
        gradeWeight: -1,
        summary: "You slipped away to warn a ship's master.",
        do: [say('d-wi-warn'), end('o-wi-warn')],
      },
    ],
    hesitate: {
      summary: 'You stood in the rain until the crowd moved off, then hurried after it.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-aboard',
    prompt:
      "You are on the Dartmouth's deck. The mate is watching your hands, and a boy is by the rail.",
    speaker: 'narrator',
    options: [
      {
        id: 'tell',
        label: 'Tell the crew no harm is meant',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You told the crew that no harm was meant.',
        do: [say('d-n3-tell'), setFlag('told'), setFlag('n3-done')],
      },
      {
        id: 'smash',
        label: 'Smash the other cargo',
        detail: 'Ends the night: only the tea was to be destroyed.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You broke open cargo that was not tea.',
        do: [say('d-n3-smash'), setFlag('damaged')],
      },
      {
        id: 'pocket',
        label: 'Pocket some tea',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You pocketed some tea.',
        do: [say('d-n3-pocket'), setFlag('pocketed'), setFlag('n3-done')],
      },
      {
        id: 'boy',
        label: 'Help the boy off the deck',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You helped the boy off the deck.',
        do: [
          say('d-n3-boy'),
          behave('boy', 'goto:m-boy-out'),
          setFlag('boy-safe'),
          setFlag('n3-done'),
        ],
      },
    ],
    hesitate: {
      summary: 'You stood on the deck until the work began around you.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-lock',
    prompt: 'A lock on the hold has broken. Nobody meant it.',
    speaker: 'narrator',
    options: [
      {
        id: 'report',
        label: "Report it to the party's leaders",
        detail: 'The Sons of Liberty replaced it, the Park Service says.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You reported the broken lock to the party's leaders.",
        do: [say('d-n4-report'), setFlag('reported'), setFlag('n4-done')],
      },
      {
        id: 'replace',
        label: 'Mend it yourself',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You mended the lock yourself.',
        do: [say('d-n4-replace'), setFlag('n4-done')],
      },
      {
        id: 'silent',
        label: 'Say nothing',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You said nothing about the lock.',
        do: [say('d-n4-silent'), setFlag('n4-done')],
      },
    ],
    hesitate: {
      summary: 'You looked at the lock and left it where it lay.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('n4-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene or card is a hold. Nobody carries a weapon.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- Segment 1: the letter, April 1773 ---
  {
    id: 'tr-start',
    when: objective('o-letter', 'active'),
    do: [
      switchRole('seg-messenger'),
      checkpoint('cp-letter'),
      sound('snd-crowd-murmur', 'm-printer'),
      say('d-seg-start'),
    ],
  },
  { id: 'tr-n1', when: done('d-seg-start'), do: [startChoice('n-letter')] },
  {
    id: 'tr-printer-visit',
    when: interact('m-printer'),
    do: [setFlag('printer-visit')],
  },
  {
    id: 'tr-door',
    when: all(flag('route-door'), interact('m-rep-door')),
    do: [hide('m-rep-door'), setFlag('delivered'), say('d-delivered')],
  },
  {
    id: 'tr-printer-route',
    when: all(flag('route-printer'), flag('printer-visit')),
    do: [setFlag('delivered'), setFlag('via-printer'), say('d-printed')],
  },
  {
    id: 'tr-held',
    when: flag('held'),
    do: [say('d-held')],
  },
  {
    id: 'tr-seg-after',
    when: any(done('d-delivered'), done('d-printed'), done('d-held')),
    do: [startTimer('t-seg-end', 6)],
  },
  // --- Main: 16 December. One list: stage, role, cutscene, then the street. ---
  {
    id: 'tr-wharf',
    when: timer('t-seg-end'),
    do: [
      despawn('g-street'),
      despawnActor('rep'),
      despawnActor('printer'),
      { do: 'enterStage', stage: 'st-wharf' },
      switchRole('main'),
      cutscene('c-oldsouth'),
      spawn('g-party-a'),
      spawn('g-party-b'),
      spawn('g-party-e'),
      spawn('g-shore'),
      objectiveOn('o-board'),
      checkpoint('cp-oldsouth'),
      sound('snd-rain-street', 'm-oldsouth'),
      say('d-street'),
    ],
  },
  { id: 'tr-n2', when: done('d-street'), do: [startChoice('n-recess')] },
  {
    id: 'tr-march',
    when: flag('n2-done'),
    do: [
      ...PARTY_GROUPS.map((g) => behave(g, 'column-march:p-march')),
      env(18.2, 40),
      sound('snd-crowd-murmur', 'm-oldsouth'),
      say('d-march'),
    ],
  },
  {
    id: 'tr-wharf-head',
    when: inZone('z-wharf-head'),
    do: [
      checkpoint('cp-wharf'),
      spawn('g-crews'),
      spawnActor('customs-man'),
      spawnActor('mate'),
      spawnActor('boy'),
      spawnActor('leader'),
      behave('g-party-a', 'goto:m-ship-a'),
      behave('g-party-b', 'goto:m-ship-b'),
      behave('g-party-e', 'goto:m-ship-e'),
      sound('snd-ship-creak', 'm-ship-a'),
      say('d-split'),
    ],
  },
  {
    id: 'tr-aboard',
    when: inZone('z-deck'),
    do: [setFlag('aboard'), checkpoint('cp-deck'), say('d-aboard')],
  },
  { id: 'tr-n3', when: done('d-aboard'), do: [startChoice('n-aboard')] },
  {
    id: 'tr-tea',
    when: flag('n3-done'),
    do: [
      objectiveOn('o-tea'),
      objectiveOn('o-crew'),
      objectiveOn('o-boy'),
      show('m-chest-1'),
      show('m-chest-2'),
      show('m-chest-3'),
      say('d-tea'),
    ],
  },
  {
    id: 'tr-chest-1',
    when: interact('m-chest-1'),
    do: [
      hide('m-chest-1'),
      sound('snd-chest-break', 'm-chest-1'),
      sound('snd-tea-splash', 'm-chest-1'),
      addFlag('chests'),
    ],
  },
  {
    id: 'tr-chest-2',
    when: interact('m-chest-2'),
    do: [
      hide('m-chest-2'),
      sound('snd-chest-break', 'm-chest-2'),
      sound('snd-tea-splash', 'm-chest-2'),
      addFlag('chests'),
    ],
  },
  {
    id: 'tr-chest-3',
    when: interact('m-chest-3'),
    do: [
      hide('m-chest-3'),
      sound('snd-chest-break', 'm-chest-3'),
      sound('snd-tea-splash', 'm-chest-3'),
      addFlag('chests'),
    ],
  },
  {
    id: 'tr-lock',
    when: atLeast('chests', 1),
    do: [sound('snd-lock-break', 'm-ship-a'), objectiveOn('o-report'), say('d-lock')],
  },
  { id: 'tr-n4', when: done('d-lock'), do: [startChoice('n-lock')] },
  { id: 'tr-tea-done', when: atLeast('chests', 3), do: [setFlag('tea-done')] },
  // --- The close: three endings by how the letter went ---
  {
    id: 'tr-end-held',
    when: all(flag('tea-done'), flag('n4-done'), flag('held')),
    do: [env(21, 20, 'overcast'), cutscene('c-end'), cutscene('c-nations'), end('o-pass-held')],
  },
  {
    id: 'tr-end-printer',
    when: all(flag('tea-done'), flag('n4-done'), not(flag('held')), flag('via-printer')),
    do: [env(21, 20, 'overcast'), cutscene('c-end'), cutscene('c-nations'), end('o-pass-printer')],
  },
  {
    id: 'tr-end-tea',
    when: all(flag('tea-done'), flag('n4-done'), not(flag('held')), not(flag('via-printer'))),
    do: [env(21, 20, 'overcast'), cutscene('c-end'), cutscene('c-nations'), end('o-pass-tea')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 20 April 1773 four enslaved men, Peter Bestes, Sambo Freeman, Felix Holbrook and Chester Joie, signed a printed letter asking the province's representatives for relief. On 16 December about 5,000 people filled Old South Meeting House while Francis Rotch rode to Governor Hutchinson in Milton and back. He returned at about a quarter to six in freezing rain. About 150 men with soot and cloaks walked to Griffin's Wharf, split into three groups, boarded the Dartmouth, Eleanor and Beaver, met no resistance, and by about nine had destroyed all 342 chests of tea. One lock was broken by accident and the Sons of Liberty said they would replace it.";

const DRAMATIZED: string[] = [
  'The messenger, the shipwright, the boy, the customs watcher and every line they and the representative, the printer and the mate speak are invented.',
  'No source places a Black Bostonian at Old South or the wharf, and none places a Native person there.',
];

const LIMITS: string[] = [
  "The player's trade. No source opened says who the men in the party were by trade; a shipwright is the game's choice, and the game says so.",
  'The letter. The Ruhr-Universität Bochum page prints it dated 20 April 1773 with the citation "Boston Committee of Correspondence, April 20th, 1773, (Boston, 1773)," which could not be checked; the Bochum headnote is in German and was read through a reading-tool paraphrase, which says the signers write for the enslaved people of the province. The line quoted comes from a Macmillan sourcebook page that did not open; a search result gave the sentence. The letter also says the signers would leave for a settlement in Africa when they could pay their passage, in their own words and not the game\'s view. A separate petition of 6 January 1773 signed "Felix" is not used.',
  'Newton Prince and the door. Bell writes that Dexter recalled being "called out of the Council Chamber" and presented with the pamphlet by Prince, and that Prince had copies for other House members. That scene was at the Council Chamber, not a house. D-49 sends the player to a representative\'s house, so the door is the game\'s. Dexter is named only in this caption and the representative at the door is unnamed. Bell describes no answer from the legislature.',
  'The size of the party. The Park Service gives about 150 men; the Trust says approximately 150; other pages give between 30 and 130, which were not opened here. The game shows 36 and the crews and the shore.',
  'Samuel Adams. The Trust has him say, "This meeting can do nothing further to save the country," with no contemporary record cited. The game labels it tradition. Whether Adams, Revere or any leader took part is not settled in the pages opened; none appears as a participant.',
  'The wharf. Its exact site is disputed: one account places it under part of the 510 Atlantic Avenue footprint, another puts the museum marker about 500 feet east of it, a third guesses the foot of Pearl Street. The game places the wharf, the three ships and the street from Old South by design, and folds the real 0.8 km walk to 280 m. Old South is a cutscene.',
  'The tide. No source opened gives the tide at the wharf on 16 December and none is computed. The game shows no Navy boat; no source puts one at the wharf.',
  'The costume. The Park Service says the men wore "Mohawk motifs as a symbol for their cause" and concealed themselves with cloaks and soot; the Trust says soot and red ochre, and that they were disguised as Indians, "later described as Mohawks." Both are quoted. It was a costume worn by colonists, and the game never makes it a Native role: the costume of the Boston tradesmen has no feathers, headdress or beadwork.',
  'The customs watcher. A game rule: the game fails a player seen by a loyalist or customs man on the wharf, because the disguises were meant to hide identity. No source says that anyone was recognised or named.',
  'The boy and the pocketed tea. No source places a boy on the ships; "pocket tea" is a common story that no page opened for this game has. Both options are the game\'s.',
  'The lock. One lock was broken by accident and the Sons of Liberty said they would replace it (Park Service). Who found it, and whether anyone mended it that night, is not recorded.',
  'The land line (Tier B). The Park Service gives the Fort Stanwix signing as 2 or 5 November, the Onondaga Nation 24 October to 6 November; the Park Service says it was signed for the Six Nations, "Shawnee, Delaware, Mingo and other dependent tribes," and Encyclopedia Virginia says the Shawnee "did not recognize the authority of the Six Nations to cede the territory." The two disagree, and the game does not choose. The Onondaga date for Camp Charlotte is 17 October; Encyclopedia Virginia has the Shawnee accepting terms on 19 October. The Oneida line is the Nation\'s own and a member\'s essay on Point Pleasant is not used. The Park Service page does not say Johnson acted beyond his authority; it says the Board of Trade told him to change the line and he refused.',
  'The nations\' names. Kanien\'kehá:ka is spelled as the Council of Kahnawà:ke\'s own registry page spells it; its welcome page uses "Kanienkehaka." The Tribe\'s page names "Saint Regis Mohawk Tribe" and "Akwesasne." No nation was contacted and none reviewed this card.',
  'What "historical" means in the choices. No source records what any one man in the party did with the letter, at the wharf, aboard the ship or at the broken lock. The marked option at each choice is the likeliest reading, not an act on record: taking the letter to a representative, joining the shout for the wharf, telling the crew that no harm is meant, and reporting the broken lock to the leaders. The last two follow the Park Service\'s record that only the tea was to be destroyed and that the lock would be replaced. The game does not say any of these things happened to the player.',
];

const SOURCES: SourceRef[] = [
  NPS_TEA,
  ABT_TEA,
  BOCHUM,
  HEWITT,
  BELL_PRINCE,
  NPS_STANWIX,
  ONONDAGA,
  ONEIDA,
  ENCYC_VA,
  ABSENTEE,
  SRMT,
  MCK,
];

export const M9: MissionDef = {
  schemaVersion: 3,
  id: 'a3-teapot',
  act: 3,
  order: 9,
  title: 'A Teapot Tonight',
  date: { start: '1773-04-20', end: '1773-12-16', label: 'December 16, 1773' },
  place: {
    name: PLACE_NAME,
    region: REGION,
    // A reference-site coordinate for the town, not a survey point.
    lat: 42.3601,
    lon: -71.0589,
  },
  role: TRADESMAN,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-04-boston',
    terrain: 'set-04-boston-m2',
    sizeMeters: [900, 600],
    spawn: at(-150, 90, 90),
    zones,
    markers,
    paths: [],
  },
  stages,
  segments,
  // The letter is the first segment: late-morning light in April.
  environment: { startHour: 10.5, weather: 'clear', season: 'spring' },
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
      id: 'fc-cargo',
      when: flag('damaged'),
      outcome: 'o-fail-cargo',
      message:
        'You broke open cargo that was not tea. The party meant to destroy the tea and nothing else; in this game, damage to anything else ends the night.',
    },
    {
      // A game rule (G): the customs watcher sees a masked man on the shore. No source says anyone
      // was named; the disguises were meant to hide identity.
      id: 'fc-named',
      when: all({ kind: 'spotted', by: 'customs-man' }, not(flag('tea-done'))),
      outcome: 'o-fail-named',
      message:
        'A customs watcher saw you and put a name to you. No source says that anyone was named that night; in this game, it ends the run.',
    },
  ],
  checkpoints: [
    { id: 'cp-letter', label: 'The street, spring 1773' },
    { id: 'cp-oldsouth', label: 'Outside Old South, the evening' },
    { id: 'cp-wharf', label: "The head of Griffin's Wharf" },
    { id: 'cp-deck', label: "The Dartmouth's deck" },
  ],
  outcomes: [
    {
      id: 'o-pass-tea',
      kind: 'pass',
      title: 'Only the Tea',
      summary:
        "You carried the letter to a representative's door, and on the night of 16 December you destroyed the tea and nothing else.",
    },
    {
      id: 'o-pass-printer',
      kind: 'pass',
      title: 'By the Printer',
      summary:
        "You left the letter at a printer's shop to be handed out, and on the night of 16 December you destroyed the tea and nothing else.",
      gradeCap: 'B',
    },
    {
      id: 'o-pass-held',
      kind: 'pass',
      title: 'Held Back',
      summary:
        'You kept the letter back for fear, and on the night of 16 December you destroyed the tea and nothing else.',
      gradeCap: 'C',
    },
    {
      id: 'o-fail-cargo',
      kind: 'fail',
      title: 'More Than the Tea',
      summary: 'You broke open cargo that was not tea. The party came for the tea alone.',
    },
    {
      id: 'o-fail-named',
      kind: 'fail',
      title: 'A Name on the Wharf',
      summary:
        'A customs watcher put a name to you. No source records that anyone was named that night.',
    },
    {
      id: 'o-wi-warn',
      kind: 'whatif',
      title: 'A Warning',
      summary:
        "You slipped away to warn a ship's master. No source in hand says that anyone did, or what a warning would have changed.",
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
