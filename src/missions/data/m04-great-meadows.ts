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
 * M4, Rain on the Great Meadows (28 May and 3 to 4 July 1754, the Laurel Highlands of Pennsylvania).
 * Source of truth for the beats, numbers and wording is docs/missions/m04-great-meadows.md; the
 * dialogue ids below (d-intro, d-march ...) are the script's ids. Rulings: ADR 0021 (no playable
 * Native segment; the Half King, Monacatoocha and Silverheels are named NPCs, sourced words only;
 * the player is never placed where Jumonville or the wounded died; neutral wording for the contested
 * deaths), ADR 0022, `docs/research/native-nations.md` 2.1 to 2.5 and the Tier A extra check, with
 * no outreach and no claim that any nation reviewed it.
 *
 * Two stages, one role. Stage `start` is the Glen (location set 3, 630 x 630 m, 0.40 km2): a night
 * march behind a messenger, the Half King's camp, the ledge above the ravine, the volley, and the
 * prisoners sent east. Stage `st-meadows` is the Great Meadows (775 x 775 m, 0.60 km2): the
 * trenches, the rain, the parley, the table and the march out. They are seven or eight miles and five
 * weeks apart in the record; the game joins them with a card. The role is an invented private in
 * Captain Adam Stephen's company of the Virginia Regiment (Stephen is placed on the left at the Glen
 * by one source), male because the regiment was. Coordinates are map-local metres, origin at the
 * crop centre, +x east, +z south (-z north), heading 0 = north, clockwise. Every position is a
 * blockout value (G): the ravine's length and bearing are in no source opened.
 *
 * Words. Only the lines marked `attested` are quoted: Washington's journal as printed in 1756 and
 * edited by Toner (1893), the Half King's letter of April 1754 and Monacatoocha's words to the
 * governor of Pennsylvania as Dixon (2007) prints them, and the Park Service pages. Every spoken
 * line of the player's company, the sergeant and the French voice is invented. Washington, Stephen,
 * Mackay and Van Braam speak no line. The Half King speaks only a sentence of his own letter, set
 * at the camp by the game. Monacatoocha and Silverheels speak no line. No Native person speaks a
 * word of the contested killing, and no one is shown hitting anyone.
 *
 * `historical` marks the likeliest reading where no source records what a private did (the
 * coordinator's rule, 2026-12-10), never a recorded act; each node's note is in the History Notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014). Listed in ./unreleased.ts and covered by
 * tests/unit/mission-data-m04.test.ts.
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
const not = (of: Condition): Condition => ({ kind: 'not', of });
const inZone = (zone: string, who?: string): Condition =>
  who === undefined ? { kind: 'inZone', zone } : { kind: 'inZone', zone, who };
const done = (dialogue: string): Condition => ({ kind: 'dialogueDone', dialogue });
const timer = (name: string): Condition => ({ kind: 'timerElapsed', timer: name });
const interact = (target: string): Condition => ({ kind: 'interact', target });
const ammoAtMost = (rounds: number): Condition => ({ kind: 'ammoAtMost', rounds });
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
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const fireLock = (on: boolean): Action => ({ do: 'weaponLock', fire: on });
/** The trench water surface, metres (absolute; the trench floor is -0.75): 0.2 m deep is -0.55, 0.5 m deep is -0.25. */
const trench = (level: number, seconds: number): Action => ({
  do: 'setWater',
  level,
  transitionSeconds: seconds,
});
const powder = (dry: boolean): Action => ({ do: 'powderDry', dry });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10;
// the History Notes limits say what was re-read and what was carried from the earlier research)
// ---------------------------------------------------------------------------

const TONER: SourceRef = {
  title:
    'J. M. Toner, ed., Journal of Colonel George Washington commanding a detachment of Virginia troops in 1754 (1893), the English of the French printing of 1756',
  url: 'https://archive.org/details/journalofcolonel00wash',
};
const DIXON: SourceRef = {
  title:
    'David Dixon, "A High Wind Rising: George Washington, Fort Necessity, and the Ohio Country Indians," Pennsylvania History 74:3 (2007), hosted by the National Park Service',
  url: 'https://www.npshistory.com/publications/fone/ph-v74n3-2007.pdf',
};
const NPS_GLEN: SourceRef = {
  title: 'National Park Service, Fort Necessity, Jumonville Glen',
  url: 'https://www.nps.gov/fone/learn/historyculture/jumonville-glen.htm',
};
const NPS_CAPIT: SourceRef = {
  title: 'National Park Service, Fort Necessity, Articles of Capitulation',
  url: 'https://home.nps.gov/fone/learn/historyculture/capitulation.htm',
};
const NPS_HALFKING: SourceRef = {
  title: 'National Park Service, Tanaghrisson, the Half King',
  url: 'https://www.nps.gov/people/tanaghrisson-the-half-king.htm',
};
const ALBERTS: SourceRef = {
  title:
    "Robert C. Alberts, A Charming Field for an Encounter: The Story of George Washington's Fort Necessity (National Park Service, 1975)",
  url: 'https://www.npshistory.com/handbooks/historical/fone/handbook-1975.pdf',
};
const HANDBOOK19: SourceRef = {
  title:
    'Frederick Tilberg, Fort Necessity National Battlefield, NPS Historical Handbook 19 (1956)',
  url: 'https://www.npshistory.com/handbooks/historical/19-1956.pdf',
};
const NPS_JUMONVILLE: SourceRef = {
  title: 'National Park Service, Joseph Coulon de Jumonville',
  url: 'https://www.nps.gov/people/joseph-coulon-de-jumonville.htm',
};
const DCB: SourceRef = {
  title: 'Dictionary of Canadian Biography, Tanaghrisson (W. A. Hunter, 1974)',
  url: 'https://www.biographi.ca/en/bio/tanaghrisson_3E.html',
};
const SENECA: SourceRef = {
  title: 'Seneca Nation of Indians, official website',
  url: 'https://sni.org/',
};
const SENECA_CAYUGA: SourceRef = {
  title: 'Seneca-Cayuga Nation, History',
  url: 'https://dev.sctribe.com/heritage/history.php',
};
const ONEIDA: SourceRef = {
  title: 'Oneida Indian Nation, official website',
  url: 'https://www.oneidaindiannation.org/',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener (ADR 0023).
// Durations are the engine's own formula (captionDurationMs).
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
  // --- Intro (cutscene c-intro) ---
  'd-intro': [
    l(
      'narrator',
      'Spring 1754, the Laurel Highlands of Pennsylvania. Britain and France both claim the Ohio country, and the nations who live there have aims of their own.',
      'neutral',
    ),
    l(
      'narrator',
      'The Half King, a Seneca leader of the Ohio nations, went with Washington to the French at Fort Le Boeuf in the winter. The French would not withdraw.',
      'neutral',
      { attested: NPS_HALFKING },
    ),
    l(
      'narrator',
      "You are a private in Captain Adam Stephen's company of the Virginia Regiment. You and your company are made up, and so is every line you hear except those marked as recorded.",
      'neutral',
    ),
  ],

  // --- The night march ---
  'd-march': [
    l(
      'narrator',
      'Night of 27 May. A messenger from the Half King has brought word of French tracks, and Washington takes about forty men. They marched "in a heavy rain, and in a night as dark as pitch, along a path scarce broad enough for one man."',
      'neutral',
      { attested: TONER },
    ),
    l(
      'narrator',
      'The Park Service handbook calls the messenger Silverheels. No document opened gives his name, his nation or any word of his.',
      'neutral',
    ),
    l('sergeant', 'Keep a hand on the man in front. Not a word.', 'determined', {
      delivery: 'whisper',
      to: 'player',
    }),
  ],
  'd-n1-follow': [
    l(
      'narrator',
      'You keep close behind the man in front, and the messenger leads on through the wet.',
      'neutral',
    ),
  ],
  'd-n1-lag': [
    l(
      'narrator',
      'You fall behind and lose the file in the dark. They were "sometimes fifteen or twenty minutes out of the path," Washington wrote, and by one account seven men lost the trail altogether. You find it again, late.',
      'neutral',
      { attested: TONER },
    ),
  ],
  'd-n1-fire': [
    l(
      'narrator',
      'You strike a light to see the path, and the sergeant stamps it out. No fire is recorded on this march, and the French set no sentries. The game counts it against you and goes on.',
      'neutral',
    ),
  ],
  'd-n1-hesitate': [
    l('narrator', 'You stand in the wet until a hand on your shoulder moves you on.', 'neutral'),
  ],

  // --- The Half King's camp ---
  'd-camp': [
    l(
      'narrator',
      'Just before dawn on 28 May the Virginians reach the Half King\'s camp. Washington wrote: "we concluded to attack them together."',
      'neutral',
      { attested: TONER },
    ),
    l(
      'narrator',
      'The Half King, a Seneca leader of the Ohio nations, had about ten fighters with him: the Park Service handbook says ten or eleven, and one historian says "less than a dozen." The Oneida leader Monacatoocha was with him.',
      'neutral',
      { attested: DIXON },
    ),
    l(
      'narrator',
      "What the Half King says next is a sentence from his own letter to Washington of April 1754. Putting it in his mouth at the camp is the game's.",
      'neutral',
    ),
    l(
      'half-king',
      'We have been waiting this long time for the French to Strike Us, now we see what they design to do with Us; we are ready to strike them now, and wait your Assistance. Be strong, and come as soon as possible.',
      'determined',
      { attested: DIXON, to: 'player' },
    ),
  ],
  'd-band': [
    l(
      'narrator',
      'The Seneca Nation of Indians, the Seneca-Cayuga Nation and the Oneida Indian Nation are here today. No nation was asked to review this mission, and it speaks for none.',
      'neutral',
    ),
  ],

  // --- The ledge and the volley ---
  'd-ledge': [
    l(
      'narrator',
      'About seven in the morning the party looks down into a narrow ravine. More than thirty French lie in camp at the bottom, some half dressed, breakfast on. No sentry is out.',
      'neutral',
    ),
    l('sergeant', 'Steady. Nobody fires till the word.', 'determined', {
      delivery: 'whisper',
      to: 'player',
    }),
  ],
  'd-n2-hold': [
    l('narrator', 'You hold your piece level on the ledge and wait for the word.', 'neutral'),
  ],
  'd-n2-early': [
    l(
      'narrator',
      "You fire before the word, and the line breaks into fire after you. Stephen's men on the left do the same.",
      'neutral',
    ),
  ],
  'd-n2-keep': [
    l(
      'narrator',
      'You fire at the word and go on loading and firing into the ravine. The game shows no one hit.',
      'neutral',
    ),
  ],
  'd-n2-hesitate': [
    l('narrator', 'You stay with your finger off the lock until the sergeant growls.', 'neutral'),
  ],
  'd-order': [
    l(
      'narrator',
      'A French soldier looks up and sees the Virginians. Washington wrote: "I then ordered my company to fire." Who fired first is not known: the Park Service says "A shot was fired, no one really knows by whom."',
      'neutral',
      { attested: TONER },
    ),
    l(
      'narrator',
      "The French run for the far end of the ravine, and the Half King's men hold it. The fight lasts less than fifteen minutes.",
      'neutral',
      { attested: NPS_GLEN },
    ),
  ],
  // --- The card: no scene, neutral ---
  'd-glen-card': [
    l(
      'narrator',
      'The Park Service counts 13 French dead and 21 prisoners; Washington counted Jumonville and nine others killed, one wounded and 21 taken.',
      'neutral',
      { attested: NPS_GLEN },
    ),
    l(
      'narrator',
      'How Jumonville died is disputed. The French said an envoy was shot while his summons was read. Washington\'s journal says the French were killed in a skirmish. Monacatoocha told Pennsylvania\'s governor that the Half King "had blooded the Edge of his Hatchet a little."',
      'neutral',
      { attested: DIXON },
    ),
    l(
      'narrator',
      'Historians do not agree. The game shows none of it, and you are not where it happened.',
      'neutral',
    ),
  ],

  // --- The prisoners ---
  'd-prisoners': [
    l(
      'narrator',
      "The prisoners sit together on the ledge. The Half King's party asks for them, and Washington refuses.",
      'neutral',
    ),
    l(
      'sergeant',
      'You, there. Stand by these men. They go east under Lieutenant Spiltdorph.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-n3-keep': [
    l('player', 'They stay together. Nobody takes them.', 'determined', { to: 'sergeant' }),
    l(
      'narrator',
      "You stand with the prisoners until the escort comes.",
      'neutral',
    ),
  ],
  'd-n3-look': [
    l(
      'narrator',
      'You look away while the officers settle it. The prisoners stay where they are, as Washington ordered.',
      'neutral',
    ),
  ],
  'd-n3-aside': [
    l(
      'narrator',
      'You step aside, and the prisoners are claimed. No source says anyone was handed over at the Glen. The game ends the stage here.',
      'sad',
    ),
  ],
  'd-n3-hesitate': [l('narrator', 'You are still deciding when the escort comes up.', 'neutral')],
  'd-east': [
    l(
      'narrator',
      "The prisoners go east to Wills Creek under Lieutenant Spiltdorph. You are not the escort. The Half King's people go to the Meadows, and you go with the regiment.",
      'neutral',
    ),
  ],

  // --- The five weeks (cutscene c-weeks) ---
  'd-weeks': [
    l(
      'narrator',
      'Five weeks later. The Virginians have built a small fort at the Great Meadows, seven or eight miles from the Glen. The French took the fort at the Forks in April, Colonel Fry has died, and Washington commands the regiment.',
      'neutral',
    ),
    l(
      'narrator',
      "On 3 July Captain Louis Coulon de Villiers, Jumonville's elder half-brother, comes against the fort with about 600 French and Canadians and about 100 Native fighters. Washington has fewer than 400 men, 284 of them fit.",
      'neutral',
      { attested: ALBERTS },
    ),
  ],

  // --- The Meadows: before the attack ---
  'd-trench': [
    l(
      'narrator',
      'July 2. The regiment came back to the Meadows in the evening, "eight days without bread." The Half King advised retreat to Wills Creek and left with his people.',
      'neutral',
      { attested: ALBERTS },
    ),
    l('sergeant', 'The French know where we are. What do we do with the day?', 'neutral', {
      to: 'player',
    }),
  ],
  'd-n4-dig': [
    l('player', 'Give me a spade. The trench is not deep enough.', 'determined', {
      to: 'sergeant',
    }),
    l(
      'narrator',
      'You dig the outer trench until dark. It will fill with water, but it is something to stand in.',
      'neutral',
    ),
  ],
  'd-n4-forage': [
    l(
      'narrator',
      'You go out with a few men to look for food. They come back with a little corn and no bread.',
      'neutral',
    ),
  ],
  'd-n4-cut': [
    l(
      'narrator',
      'You take an axe to the trees on the southeast. The trunks are too big for hand tools, and the woods still stand about sixty yards from the stockade.',
      'neutral',
      { attested: HANDBOOK19 },
    ),
  ],
  'd-n4-hesitate': [
    l('narrator', 'You stand about until the sergeant sets you to the trench.', 'neutral'),
  ],

  // --- The Meadows: 3 July ---
  'd-attack': [
    l('narrator', 'Fort Necessity. 3 July, about eleven in the morning. Rain.', 'neutral'),
    l(
      'narrator',
      'The French come out of the wooded hillside to the southwest, then move into the woods on the southeast, about sixty yards from the stockade. The trenches fill with water.',
      'neutral',
      { attested: ALBERTS },
    ),
  ],
  'd-rain': [
    l(
      'narrator',
      'The rain does not stop. The trenches are knee-deep, the powder is wet, and there are only two worms in the camp to draw a wet charge.',
      'neutral',
      { attested: ALBERTS },
    ),
    l(
      'sergeant',
      'Your cartridges. Keep them under your coat, or they are paper and mud.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-n5-dry': [
    l(
      'narrator',
      'You keep your cartridge box under your coat, and fire only at what you can see.',
      'neutral',
    ),
  ],
  'd-n5-long': [
    l(
      'narrator',
      'You fire at the tree line at long range. The first French fire from about six hundred yards did no harm, and neither does yours.',
      'neutral',
    ),
  ],
  'd-n5-rum': [
    l(
      'narrator',
      "You take a drink from the rum kegs in the storehouse. By evening about half the regiment is drunk, by Alberts's count.",
      'neutral',
      { attested: ALBERTS },
    ),
  ],
  'd-n5-hesitate': [
    l('narrator', 'You crouch in the water and do nothing for a long while.', 'neutral'),
  ],
  'd-evening': [
    l(
      'narrator',
      'Toward evening Washington wrote of "the most tremendous rain that can be conceived." The French do not charge, and the swivel guns are silent.',
      'neutral',
      { attested: ALBERTS },
    ),
  ],
  'd-parley': [
    l(
      'narrator',
      'About eight o\'clock, half an hour after sunset, a voice calls from the French lines, "Voulez-vous parler?" Washington suspects a trick, and then lets an officer cross on Villiers\'s word of honor.',
      'neutral',
      { attested: DIXON },
    ),
    l('sergeant', 'Stay where you are. It is not for a private to answer them.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-n6-hold': [
    l(
      'narrator',
      'You hold your place in the water and watch the officers go out and come back.',
      'neutral',
    ),
  ],
  'd-n6-wounded': [
    l(
      'narrator',
      'You help a wounded man to the storehouse, where the surgeon is working by the light of one candle.',
      'neutral',
    ),
  ],
  'd-n6-rum': [
    l(
      'narrator',
      'You take another drink from the rum cask in the storehouse. Your hands are steadier and your head is not.',
      'neutral',
    ),
  ],
  'd-n6-hesitate': [
    l('narrator', 'You stand where you are until the officers come back.', 'neutral'),
  ],

  // --- The table (cutscene c-table; two cards) ---
  'd-table': [
    l(
      'narrator',
      'Van Braam goes out three times. The text is read to the officers by mouth, by one candle, in the rain. The French text calls Jumonville\'s death an "assassinat."',
      'neutral',
      { attested: NPS_CAPIT },
    ),
    l(
      'narrator',
      'The officers hear it translated as "loss" or "death." Mackay signs first, then Washington. It is dated eight o\'clock at night, and the signing came later.',
      'neutral',
      { attested: NPS_CAPIT },
    ),
  ],
  'd-terms': [
    l(
      'narrator',
      'The terms come back through the line. You stood in the fort, and you were there when they came.',
      'neutral',
    ),
  ],

  // --- Close (cutscene c-end) ---
  'd-end': [
    l(
      'narrator',
      'On 4 July the garrison marched out behind the French drums, carrying its wounded. Of 293 Virginians, 165 were fit at Wills Creek on the 9th.',
      'neutral',
      { attested: ALBERTS },
    ),
    l(
      'narrator',
      "Many of the Native men who came with the French had been allies of the Virginians a month earlier. Huron, Abenaki, Nipissing, Ottawa, Algonquin and Canadian Iroquois men, by Dixon's list, were with Villiers.",
      'neutral',
      { attested: DIXON },
    ),
    l(
      'narrator',
      'Washington later wrote that he was "wilfully, or ignorantly, deceived by our interpreter." The game does not say which.',
      'neutral',
      { attested: TONER },
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

/**
 * The player: an invented private in Adam Stephen's company, male because the regiment was, with a
 * flintlock and a short count of cartridges (12). The side is the Crown's camp for the engine
 * (Virginia provincial troops), against the French.
 */
const PRIVATE: RoleDef = {
  title: "A private in Adam Stephen's company, Virginia Regiment (invented)",
  sex: 'male',
  side: 'british',
  outfit: 'virginia-provincial',
  loadout: ['militia-musket', 'cartridge-box', 'powder-horn'],
  rounds: 12,
};

// ---------------------------------------------------------------------------
// Map 1: the Glen, 630 x 630 m (0.40 km2). A wet trail from the south-west edge runs to the Half
// King's camp, then to a ledge on the north side above a ravine whose camp lies below and whose far
// end is the east. All G: the ravine's length and bearing are in no source. Map 2 (stage
// `st-meadows`): the Great Meadows, 775 x 775 m (0.60 km2), the stockade at the centre with the
// run beside it, the open meadow along the long axis, forest on both sides, the southeast woods
// about 55 m from the stockade, the hillside to the southwest at 300 to 380 m. All G.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-indian-camp', -20, 70, 26, "The Half King's camp"),
  circle('z-ledge', 60, -70, 16, 'The ledge above the ravine'),
  circle('z-ravine-end', 250, -110, 24, 'The far end of the ravine'),
  circle('z-prisoners', 70, -60, 14),
];

const markers: MarkerDef[] = [
  marker('m-indian-camp', "The Half King's camp", v(-20, 70)),
  marker('m-ledge', 'The ledge', v(60, -70)),
  marker('m-ravine-end', 'The far end of the ravine', v(250, -110), false),
  marker('m-prisoners', 'The prisoners', v(70, -60), false),
  marker('m-east', 'The road east', v(300, 0), false),
];

const paths: PathDef[] = [
  path('p-march', [v(-290, 250), v(-200, 200), v(-120, 150), v(-60, 100), v(-20, 70)]),
  path('p-east', [v(70, -60), v(180, -20), v(300, 0), v(310, 20)]),
];

const stageZones: ZoneDef[] = [
  circle('z-fort', 0, 0, 44, 'Fort Necessity'),
  circle('z-store', 4, -3, 6, 'The storehouse'),
  circle('z-trench', -24, 10, 8, 'Your place in the trench'),
  circle('z-sw-woods', -250, 140, 80, 'The hillside to the southwest'),
  circle('z-se-woods', 58, 52, 30, 'The woods to the southeast'),
];
const stageMarkers: MarkerDef[] = [
  marker('m-trench', 'The trench', v(-24, 10)),
  marker('m-store', 'The storehouse', v(4, -3)),
  marker('m-wounded', 'A wounded man', v(-12, 18)),
  marker('m-cask', 'The rum', v(2, 2), false),
  marker('m-table', 'The table', v(6, -6), false),
];
const stagePaths: PathDef[] = [
  path('p-french-sw', [v(-340, 170), v(-250, 140), v(-150, 80)]),
  path('p-french-se', [v(150, 200), v(100, 100), v(58, 52)]),
];

const stages: StageDef[] = [
  {
    id: 'st-meadows',
    map: {
      pack: 'set-03-frontier',
      terrain: 'set-03-frontier-m5',
      sizeMeters: [775, 775],
      spawn: at(-20, 10, 90),
      zones: stageZones,
      markers: stageMarkers,
      paths: stagePaths,
    },
    card: {
      date: { start: '1754-07-02', label: 'July 2, 1754' },
      place: { name: 'The Great Meadows', region: "Colony of Virginia, by Virginia's claim" },
    },
    environment: { startHour: 17, weather: 'overcast', season: 'summer' },
  },
];

// ---------------------------------------------------------------------------
// Cast. Washington, Stephen, Mackay and Van Braam are named by caption only and speak no line.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'sergeant',
    name: 'A sergeant of your company',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-282, 244, 45),
    behavior: 'idle',
    essential: true,
  },
  {
    // The messenger the Park Service handbook calls Silverheels: no nation, no line.
    id: 'silverheels',
    name: 'Silverheels',
    character: 'trade-cloth-man',
    side: 'native',
    camp: 'crown',
    spawn: at(-272, 238, 45),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'silverheels',
  },
  {
    id: 'half-king',
    name: 'The Half King (Tanaghrisson)',
    character: 'seneca-man',
    side: 'native',
    camp: 'crown',
    spawn: at(-26, 70, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'tanaghrisson',
    initial: false,
  },
  {
    id: 'monacatoocha',
    name: 'Monacatoocha',
    character: 'oneida-man',
    side: 'native',
    camp: 'crown',
    spawn: at(-14, 76, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'monacatoocha',
    initial: false,
  },
  {
    id: 'washington',
    name: 'George Washington',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-18, 66, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'washington-george',
    initial: false,
  },
  {
    id: 'sergeant-2',
    name: 'A sergeant of your company',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-26, 12, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-meadows',
  },
  {
    id: 'washington-2',
    name: 'George Washington',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(0, -10, 180),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'washington-george',
    initial: false,
    stage: 'st-meadows',
  },
  {
    id: 'mackay',
    name: 'Captain James Mackay',
    character: 'redcoat-line-infantry',
    side: 'british',
    spawn: at(-8, -14, 180),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'mackay-james',
    initial: false,
    stage: 'st-meadows',
  },
  {
    id: 'van-braam',
    name: 'Captain Jacob Van Braam',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(14, -8, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'van-braam-jacob',
    initial: false,
    stage: 'st-meadows',
  },
  {
    id: 'wounded-1',
    name: 'A wounded private',
    character: 'virginia-provincial',
    side: 'british',
    spawn: at(-12, 18, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-meadows',
  },
];

const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-virginians-glen',
    side: 'british',
    unit: 'Virginians on the ledge (14 shown; Washington took about 40, Stephen on the left)',
    character: 'virginia-provincial',
    loadout: ['militia-musket'],
    count: 14,
    formation: 'line',
    spawn: at(40, -60, 90),
    behavior: 'idle',
    npc: { troop: 'militia', fireAt: 60 },
  },
  {
    id: 'g-band',
    side: 'native',
    camp: 'crown',
    unit: "The Half King's fighters (6 shown; the Park Service handbook says ten or eleven)",
    character: 'trade-cloth-man',
    loadout: ['trade-gun'],
    count: 6,
    formation: 'skirmish',
    spawn: at(-10, 72, 90),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'militia', fireAt: 40 },
  },
  {
    id: 'g-french-glen',
    side: 'french',
    unit: 'French party at the bottom of the ravine (14 shown; the sources run from 32 to about 35)',
    character: 'french-marine',
    count: 14,
    formation: 'crowd',
    spawn: at(150, -40, 270),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-prisoners',
    side: 'french',
    unit: 'French prisoners (8 shown; 21 were taken)',
    character: 'french-marine',
    count: 8,
    formation: 'crowd',
    spawn: at(70, -60, 0),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-escort',
    side: 'british',
    unit: 'The escort under Lieutenant Spiltdorph (4 shown)',
    character: 'virginia-provincial',
    count: 4,
    formation: 'column',
    spawn: at(40, -52, 90),
    behavior: 'idle',
    initial: false,
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-garrison',
    side: 'british',
    unit: 'The garrison in the trenches (16 shown; about 284 were fit)',
    character: 'virginia-provincial',
    loadout: ['militia-musket'],
    count: 16,
    formation: 'line',
    spawn: at(-10, 4, 270),
    behavior: 'line-hold',
    initial: false,
    stage: 'st-meadows',
    npc: { troop: 'militia', fireAt: 80, breakAt: 0.9 },
  },
  {
    id: 'g-mackay',
    side: 'british',
    unit: 'South Carolina Independent Company (6 shown; about 100)',
    character: 'redcoat-line-infantry',
    loadout: ['militia-musket'],
    count: 6,
    formation: 'line',
    spawn: at(20, 10, 90),
    behavior: 'line-hold',
    initial: false,
    stage: 'st-meadows',
    npc: { troop: 'regular', fireAt: 80, breakAt: 0.9 },
  },
  {
    id: 'g-french-sw',
    side: 'french',
    unit: 'French and Canadians, southwest hillside (10 shown; about 600 in all)',
    character: 'french-marine',
    loadout: ['militia-musket'],
    count: 10,
    formation: 'skirmish',
    spawn: at(-340, 170, 90),
    behavior: 'idle',
    initial: false,
    stage: 'st-meadows',
    npc: { troop: 'regular', fireAt: 130, breakAt: 0.9 },
  },
  {
    id: 'g-french-se',
    side: 'french',
    unit: 'French and Canadian militia, southeast woods (10 shown)',
    character: 'canadian-militia',
    loadout: ['militia-musket'],
    count: 10,
    formation: 'skirmish',
    spawn: at(150, 200, 270),
    behavior: 'idle',
    initial: false,
    stage: 'st-meadows',
    npc: { troop: 'militia', fireAt: 55, breakAt: 0.9 },
  },
  {
    // Native men who came with Villiers: Huron, Abenaki, Nipissing, Ottawa, Algonquin and Canadian
    // Iroquois by Dixon's list. One plain kit for the group, nation named in the notes, never paint
    // as a villain marker; they fire from the tree line like everyone else.
    id: 'g-french-nat',
    side: 'native',
    camp: 'against-crown',
    unit: 'Native men with Villiers (6 shown; about 100)',
    character: 'trade-cloth-man',
    loadout: ['trade-gun'],
    count: 6,
    formation: 'skirmish',
    spawn: at(120, 190, 270),
    behavior: 'idle',
    initial: false,
    stage: 'st-meadows',
    npc: { troop: 'militia', fireAt: 55, breakAt: 0.9 },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shots are blockout positions. No drum, whoop, flute or music cue for a Native person.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -300, y: 12, z: 280 }, lookAt: { x: -200, y: 2, z: 200 }, seconds: 14 },
  { from: { x: -80, y: 14, z: 120 }, lookAt: { x: -20, y: 2, z: 70 }, seconds: 14 },
  { from: { x: 20, y: 30, z: -10 }, lookAt: { x: 70, y: 0, z: -60 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    // The neutral card of the Glen: the camera is on the sky and the trees, never the ravine floor.
    id: 'c-glen-card',
    dialogue: 'd-glen-card',
    shots: [
      { from: { x: 30, y: 60, z: -20 }, lookAt: { x: 90, y: 30, z: -140 }, seconds: 14 },
      { from: { x: 90, y: 50, z: 0 }, lookAt: { x: 150, y: 30, z: -90 }, seconds: 14 },
      { from: { x: 0, y: 80, z: 40 }, lookAt: { x: 100, y: 40, z: -100 }, seconds: 14 },
    ],
  },
  {
    id: 'c-weeks',
    dialogue: 'd-weeks',
    cues: [{ at: 1, sound: 'snd-rain-forest' }],
    shots: [
      { from: { x: 290, y: 10, z: -10 }, lookAt: { x: 310, y: 2, z: 20 }, seconds: 12 },
      { from: { x: 120, y: 80, z: 60 }, lookAt: { x: 0, y: 0, z: 0 }, seconds: 12 },
      { from: { x: -300, y: 40, z: 160 }, lookAt: { x: 0, y: 0, z: 0 }, seconds: 12 },
    ],
  },
  {
    id: 'c-table',
    dialogue: 'd-table',
    cues: [{ at: 1, sound: 'snd-rain-heavy' }],
    shots: [
      { from: { x: 20, y: 2, z: -2 }, lookAt: { x: 6, y: 1, z: -6 }, seconds: 14 },
      { from: { x: 0, y: 3, z: -14 }, lookAt: { x: 8, y: 1, z: -6 }, seconds: 14 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: 60, y: 8, z: 40 }, lookAt: { x: 0, y: 2, z: 0 }, seconds: 14 },
      { from: { x: -100, y: 40, z: 100 }, lookAt: { x: 0, y: 0, z: 0 }, seconds: 14 },
      { from: { x: 0, y: 90, z: 0 }, lookAt: { x: 0, y: 0, z: 40 }, seconds: 14 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives: five primary, three optional. No kill score.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-follow',
    text: "Follow the messenger through the night to the Half King's camp.",
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-indian-camp',
    completeWhen: flag('at-camp'),
  },
  {
    id: 'o-volley',
    text: 'Take your place on the ledge and wait for the word.',
    kind: 'primary',
    marker: 'm-ledge',
    completeWhen: flag('volley-done'),
  },
  {
    id: 'o-prisoners',
    text: 'Keep the prisoners together until they are sent east.',
    kind: 'primary',
    marker: 'm-prisoners',
    completeWhen: flag('prisoners-gone'),
    failWhen: flag('prisoners-lost'),
  },
  {
    id: 'o-line',
    text: 'Hold your place in the line in the rain.',
    kind: 'primary',
    marker: 'm-trench',
    completeWhen: flag('parley'),
    failWhen: all(flag('fighting'), ammoAtMost(0), not(flag('parley'))),
  },
  {
    id: 'o-terms',
    text: 'Stay in the fort with the wounded until the terms come back.',
    kind: 'primary',
    marker: 'm-store',
    completeWhen: flag('terms-back'),
  },
  {
    id: 'o-carry',
    text: 'Help a wounded man to the storehouse.',
    kind: 'optional',
    marker: 'm-wounded',
    completeWhen: flag('carried'),
  },
  {
    id: 'o-dry',
    text: 'Keep your cartridges dry.',
    kind: 'optional',
    completeWhen: flag('dry'),
  },
  {
    id: 'o-table',
    text: 'Be there when the text is read at the table.',
    kind: 'optional',
    completeWhen: flag('table-seen'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes. `historical` marks the likeliest reading or the nearest documented act, never an act
// on record for a private: the History Notes say which, node by node. Choices change nothing outside
// M4 (the next mission, M5, starts from its own role).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-march',
    prompt: 'The path is one man wide, the night is black, and the messenger is ahead.',
    speaker: 'narrator',
    options: [
      {
        id: 'follow',
        label: 'Stay silent behind the messenger',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You kept silent and close behind the messenger.',
        do: [
          say('d-n1-follow'),
          sound('snd-rain-forest'),
          behave('silverheels', 'goto:m-indian-camp'),
          setFlag('n1-done'),
        ],
      },
      {
        id: 'lag',
        label: 'Fall behind and find the path again',
        detail: 'Seven men lost the trail, by one account.',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You lagged behind and found the trail late.',
        do: [say('d-n1-lag'), behave('silverheels', 'goto:m-indian-camp'), setFlag('n1-done')],
      },
      {
        id: 'fire',
        label: 'Strike a light to find the path',
        detail: 'No fire is recorded on this march.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You struck a light and the sergeant stamped it out.',
        do: [say('d-n1-fire'), behave('silverheels', 'goto:m-indian-camp'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You stood in the wet until a hand moved you on.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), behave('silverheels', 'goto:m-indian-camp'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-volley',
    prompt: 'The French are in the ravine below you, and the line is waiting for the word.',
    speaker: 'narrator',
    options: [
      {
        id: 'hold',
        label: 'Hold your fire until the word',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You held your fire until the word.',
        do: [say('d-n2-hold'), startTimer('t-order', 9), setFlag('n2-done')],
      },
      {
        id: 'early',
        label: 'Fire at once',
        detail: 'A grade penalty.',
        tone: 'neutral',
        gradeWeight: -0.5,
        summary: 'You fired before the word.',
        do: [
          say('d-n2-early'),
          fireLock(false),
          setFlag('early'),
          startTimer('t-order', 8),
          setFlag('n2-done'),
        ],
      },
      {
        id: 'keep',
        label: 'Keep firing into the ravine after the French run',
        detail: 'No one is shown hit.',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You went on firing after the French had run.',
        do: [say('d-n2-keep'), setFlag('overfire'), startTimer('t-order', 9), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'You waited with your finger off the lock.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), startTimer('t-order', 9), setFlag('n2-done')],
    },
  },
  {
    id: 'n-prisoners',
    prompt: "The Half King's party asks for the prisoners. Washington has refused.",
    speaker: 'narrator',
    options: [
      {
        id: 'keep',
        label: 'Keep the prisoners together',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stood by the prisoners until the escort came.',
        do: [say('d-n3-keep'), setFlag('n3-done')],
      },
      {
        id: 'look',
        label: 'Look away while the officers settle it',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You looked away, and the prisoners stayed where they were.',
        do: [say('d-n3-look'), setFlag('n3-done')],
      },
      {
        id: 'aside',
        label: 'Stand aside while they are claimed',
        detail: 'Ends the stage: no source records it.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You stood aside while the prisoners were claimed.',
        do: [say('d-n3-aside'), setFlag('prisoners-lost')],
      },
    ],
    hesitate: {
      summary: 'You were still deciding when the escort came up.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-before',
    prompt: 'The regiment is back at the Meadows. There are hours before the French come.',
    speaker: 'narrator',
    options: [
      {
        id: 'dig',
        label: 'Dig the trench',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You dug the trench until dark.',
        do: [say('d-n4-dig'), setFlag('dug'), setFlag('n4-done')],
      },
      {
        id: 'forage',
        label: 'Go out to forage',
        detail: 'The men had been eight days without bread.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You foraged and brought back a little corn.',
        do: [say('d-n4-forage'), setFlag('n4-done')],
      },
      {
        id: 'cut',
        label: 'Cut back the trees on the southeast',
        detail: 'The trunks are too big for hand tools.',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You took an axe to the southeast trees.',
        do: [say('d-n4-cut'), setFlag('n4-done')],
      },
    ],
    hesitate: {
      summary: 'You stood about until the sergeant set you to the trench.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('dug'), setFlag('n4-done')],
    },
  },
  {
    id: 'n-rain',
    prompt: 'The rain has not stopped, the trench is knee-deep, and the powder is wet.',
    speaker: 'narrator',
    options: [
      {
        id: 'dry',
        label: 'Keep your cartridges dry',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You kept your cartridges dry under your coat.',
        do: [say('d-n5-dry'), powder(true), setFlag('dry'), setFlag('n5-done')],
      },
      {
        id: 'long',
        label: 'Fire at the tree line at long range',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You fired at long range with little effect.',
        do: [say('d-n5-long'), powder(false), setFlag('n5-done')],
      },
      {
        id: 'rum',
        label: 'Drink from the rum in the storehouse',
        detail: 'About half the regiment was drunk by evening.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You drank from the rum kegs.',
        do: [say('d-n5-rum'), powder(false), setFlag('drank'), setFlag('n5-done')],
      },
    ],
    hesitate: {
      summary: 'You crouched in the water and did nothing for a long while.',
      gradeWeight: -0.25,
      do: [say('d-n5-hesitate'), powder(false), setFlag('n5-done')],
    },
  },
  {
    id: 'n-hour',
    prompt: 'The French are calling a parley. It is not for a private to answer.',
    speaker: 'narrator',
    options: [
      {
        id: 'hold',
        label: 'Hold your place in the line',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You held your place in the line.',
        do: [say('d-n6-hold'), setFlag('n6-done')],
      },
      {
        id: 'wounded',
        label: 'Help a wounded man to the storehouse',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You helped a wounded man to the surgeon.',
        do: [say('d-n6-wounded'), setFlag('carried'), setFlag('n6-done')],
      },
      {
        id: 'rum',
        label: 'Take a drink from the rum cask',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You took another drink from the rum cask.',
        do: [say('d-n6-rum'), setFlag('drank'), setFlag('n6-done')],
      },
    ],
    hesitate: {
      summary: 'You stood where you were until the officers came back.',
      gradeWeight: -0.25,
      do: [say('d-n6-hesitate'), setFlag('n6-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order. A cutscene or card is a hold: the mission clock stops and the rest of
// the list waits, so timers that follow a cutscene start after it.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- The Glen: the night march ---
  {
    id: 'tr-start',
    when: objective('o-follow', 'active'),
    do: [
      checkpoint('cp-march'),
      fireLock(true),
      env(22.5, 1, 'storm'),
      sound('snd-rain-forest'),
      say('d-march'),
    ],
  },
  { id: 'tr-n1', when: done('d-march'), do: [startChoice('n-march')] },
  {
    id: 'tr-camp',
    when: all(flag('n1-done'), inZone('z-indian-camp')),
    do: [
      setFlag('at-camp'),
      checkpoint('cp-camp'),
      env(4.6, 20, 'overcast'),
      spawnActor('half-king'),
      spawnActor('monacatoocha'),
      spawnActor('washington'),
      spawn('g-band'),
      say('d-camp'),
    ],
  },
  {
    id: 'tr-band',
    when: done('d-camp'),
    do: [say('d-band'), objectiveOn('o-volley'), show('m-ledge')],
  },
  // --- The ledge ---
  {
    id: 'tr-ledge',
    when: all(done('d-band'), inZone('z-ledge')),
    do: [checkpoint('cp-ledge'), env(7, 20, 'overcast'), spawn('g-french-glen'), say('d-ledge')],
  },
  { id: 'tr-n2', when: done('d-ledge'), do: [startChoice('n-volley')] },
  {
    id: 'tr-order',
    when: timer('t-order'),
    do: [
      fireLock(false),
      sound('snd-volley-small', 'z-ledge'),
      behave('g-french-glen', 'flee:m-ravine-end'),
      behave('g-band', 'idle'),
      say('d-order'),
      startTimer('t-after', 22),
    ],
  },
  {
    id: 'tr-after',
    when: timer('t-after'),
    do: [
      setFlag('volley-done'),
      fireLock(true),
      cutscene('c-glen-card'),
      despawn('g-french-glen'),
      spawn('g-prisoners'),
      objectiveOn('o-prisoners'),
      show('m-prisoners'),
      behave('g-band', 'goto:m-prisoners'),
      say('d-prisoners'),
    ],
  },
  { id: 'tr-n3', when: done('d-prisoners'), do: [startChoice('n-prisoners')] },
  {
    id: 'tr-send',
    when: flag('n3-done'),
    do: [
      spawn('g-escort'),
      behave('g-prisoners', 'column-march:p-east'),
      behave('g-escort', 'column-march:p-east'),
      behave('g-band', 'idle'),
      startTimer('t-east', 14),
    ],
  },
  {
    id: 'tr-east',
    when: timer('t-east'),
    do: [setFlag('prisoners-gone'), despawn('g-prisoners'), despawn('g-escort'), say('d-east')],
  },
  // --- To the Meadows ---
  {
    id: 'tr-meadows',
    when: done('d-east'),
    do: [
      despawn('g-band'),
      despawn('g-virginians-glen'),
      despawnActor('sergeant'),
      despawnActor('silverheels'),
      despawnActor('half-king'),
      despawnActor('monacatoocha'),
      despawnActor('washington'),
      cutscene('c-weeks'),
      { do: 'enterStage', stage: 'st-meadows' },
      spawn('g-garrison'),
      spawn('g-mackay'),
      spawnActor('sergeant-2'),
      spawnActor('washington-2'),
      spawnActor('mackay'),
      spawnActor('van-braam'),
      objectiveOn('o-line'),
      checkpoint('cp-meadows'),
      say('d-trench'),
    ],
  },
  { id: 'tr-n4', when: done('d-trench'), do: [startChoice('n-before')] },
  // --- 3 July: the attack ---
  {
    id: 'tr-attack',
    when: flag('n4-done'),
    do: [
      env(11, 6, 'rain'),
      fireLock(false),
      powder(false),
      trench(-0.55, 1),
      sound('snd-rain-heavy'),
      sound('snd-swivel-gun', 'z-fort'),
      spawn('g-french-sw'),
      spawn('g-french-se'),
      spawn('g-french-nat'),
      behave('g-french-sw', 'skirmish:z-sw-woods'),
      behave('g-french-se', 'skirmish:z-se-woods'),
      behave('g-french-nat', 'skirmish:z-se-woods'),
      spawnActor('wounded-1'),
      show('m-wounded'),
      objectiveOn('o-carry'),
      objectiveOn('o-dry'),
      setFlag('fighting'),
      checkpoint('cp-attack'),
      say('d-attack'),
      startTimer('t-rain', 40),
    ],
  },
  {
    id: 'tr-rain',
    when: timer('t-rain'),
    do: [env(15, 20, 'rain'), trench(-0.4, 120), say('d-rain')],
  },
  { id: 'tr-n5', when: done('d-rain'), do: [startChoice('n-rain')] },
  {
    id: 'tr-evening',
    when: flag('n5-done'),
    do: [
      env(19.6, 25, 'storm'),
      trench(-0.25, 90),
      sound('snd-trench-water'),
      checkpoint('cp-evening'),
      say('d-evening'),
    ],
  },
  {
    id: 'tr-parley',
    when: done('d-evening'),
    do: [
      env(20.3, 10, 'storm'),
      behave('g-french-sw', 'idle'),
      behave('g-french-se', 'idle'),
      behave('g-french-nat', 'idle'),
      sound('snd-drum-french', 'z-sw-woods'),
      setFlag('parley'),
      objectiveOn('o-terms'),
      objectiveOn('o-table'),
      say('d-parley'),
    ],
  },
  { id: 'tr-n6', when: done('d-parley'), do: [startChoice('n-hour')] },
  {
    id: 'tr-wounded-pair',
    when: interact('m-wounded'),
    do: [
      { do: 'pair', kind: 'assist', actor: 'wounded-1', with: ['player'] },
      hide('m-wounded'),
      setFlag('paired'),
    ],
  },
  {
    id: 'tr-wounded-home',
    when: all(interact('m-store'), flag('paired')),
    do: [{ do: 'unpair', actor: 'wounded-1' }, setFlag('carried'), hide('m-store')],
  },
  {
    id: 'tr-table',
    when: flag('n6-done'),
    do: [
      setFlag('fighting', false),
      checkpoint('cp-table'),
      cutscene('c-table'),
      setFlag('table-seen'),
      say('d-terms'),
      setFlag('terms-back'),
    ],
  },
  // --- Endings ---
  {
    id: 'tr-end-clean',
    when: all(flag('terms-back'), not(flag('drank'))),
    do: [env(6, 20, 'rain'), cutscene('c-end'), end('o-pass-line')],
  },
  {
    id: 'tr-end-rum',
    when: all(flag('terms-back'), flag('drank')),
    do: [env(6, 20, 'rain'), cutscene('c-end'), end('o-pass-rum')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'On 28 May 1754 about forty Virginians under Washington and a small party led by the Half King, a Seneca leader of the Ohio nations, came on a French party at the bottom of a ravine and fought it for under fifteen minutes. The Park Service counts 13 French dead and 21 taken. On 3 July Captain Louis Coulon de Villiers came against the small fort at the Great Meadows with about 600 French and Canadians and about 100 Native fighters. After a day of rain Washington signed articles of capitulation that night, and the garrison marched out on 4 July.';

const DRAMATIZED: string[] = [
  "You, your company, the sergeant and every line you hear except those marked as recorded are invented. The Half King's sentence is from his own letter, set at the camp by the game. No one is shown killing or being killed.",
];

const LIMITS: string[] = [
  'Jumonville. The sources give three accounts and the game gives all of them without a scene: killed in the skirmish (Washington\'s journal, as the French printed it), killed after the surrender (Shaw\'s hearsay deposition, Davison, Monacatoocha, the Pennsylvania Gazette), and shot while his summons was read (the French survivors). The Dictionary of Canadian Biography says he was killed "reputedly" by Tanaghrisson himself and does not settle it. The Park Service says the Half King, as a boy, saw the French "killed, boiled and eaten his father" without citing a source; the game does not use it as his reason. The graphic details in Shaw\'s deposition are left out. The narrator says "died" or "killed" and says "assassination" only inside a quotation.',
  'The Half King and the nations. The Park Service says Tanaghrisson "was a Seneca who was chosen by the Haudenosaunee" to lead the Ohio nations; the French wrote that he was born Catawba and adopted. His fighters numbered "ten or eleven" by the Park Service handbook and "less than a dozen" by Dixon; John Davison said eight did most of the work. Dixon reads his acts as the Ohio nations\' own policy to keep both powers out. Monacatoocha was an Oneida leader. Silverheels is named once, in the Park Service handbook, as the man who led the party; no document opened gives his nation or any word of his, so he has none. The Seneca-Cayuga Nation\'s own history page mentions the Mingo and the Seneca of Sandusky and says nothing about 1754. No page published by a nation covers the Half King, Monacatoocha or the Ohio nations in 1754, so the card rests on the Park Service, Alberts, Dixon and the Dictionary of Canadian Biography. No nation was contacted and none reviewed this mission.',
  'The Native men with Villiers. Dixon lists Huron, Abenaki, Nipissing, Ottawa, Algonquin and Canadian Iroquois nations and says a handful of Ohio country men travelled with the French; Alberts lists Hurons, Abenakis, Nipissings, Algonquins, Ottawas, French Iroquois and some Delawares. The two accounts differ on a few. The figures in the game wear one plain trade-cloth kit and are not tied to any nation; no source says what any named man wore on 28 May or 3 July. Many had been allies of the Virginians a month before, and the Delaware leader Shingas had given Washington assurances of help.',
  'The Glen. The ravine\'s length and bearing are in no source opened, so the ledge, the camp and the far end are placed by design. Washington\'s party is "about forty" men by his journal, and 20 are shown. The French party is 32, 33, 34 or about 35 by source, and the game shows 14. Whether the Half King\'s fighters held the far end is from Alberts and the Park Service and is carried, not re-read. The Park Service says "A shot was fired, no one really knows by whom"; Washington\'s journal says he "ordered my company to fire"; Stephen\'s men on the left were nearly simultaneous (Alberts, carried).',
  'The march and the weather. The journal has the party march "in a heavy rain, and in a night as dark as pitch, along a path scarce broad enough for one man," and "sometimes fifteen or twenty minutes out of the path"; the Park Service says the march was "all-night," that men sometimes spent nearly half an hour finding the trail, and that the night of 27 May was "stormy." Seven men losing the trail is from Alberts (carried). The ledge at dawn is damp and overcast: no source gives the weather at the Glen after the night. The first outline gave the march as seven miles; the Park Service page re-read for this mission gives no mileage.',
  "The Meadows. Villiers's numbers, Washington's 284 fit of fewer than 400, the trench \"knee-deep,\" the two worms, the half of the regiment drunk, the call \"Voulez-vous parler?\" and the march out behind French drums are Alberts's and Dixon's; the call and Villiers's force were re-read in Dixon, the rest in Alberts were carried and not re-read (the pdf is over the size the reading tool takes). The woods stood about 60 yards from the stockade on the southeast, and the Park Service handbook says the trees were too large for hand tools. The ground, the placing of the trench, the French first fire at about 550 m (a card, not a range) and the wounded man are the game's.",
  'The table and the word. The Park Service has the French text calling Jumonville\'s death "assassination" in the second paragraph and article seven, and Washington denying it was an assassination because his translator rendered it "loss" or "death of." The candle, the rain, the reading by mouth and Van Braam\'s three crossings come from Stephen\'s letter as Alberts quotes it and were carried, not re-read. Washington wrote in 1757 that he was "wilfully, or ignorantly, deceived by our interpreter." Dinwiddie blamed Van Braam, and the Burgesses later paid him. The game does not say the translation was a lie or an honest error. The signing was after midnight; the text is dated eight at night.',
  "What \"historical\" means in the choices. No source records what a private did, so the marked option is the likeliest reading or the nearest documented act, not an act on record. At the march: the party kept the path in single file and a few lost it. At the volley: Washington ordered it and the line fired together. At the prisoners: Washington refused the Half King's party's demand (Alberts, carried). At the trench: the regiment dug the outer trench on 1 and 2 July. In the rain: the powder was wet, and keeping it dry was the work of the day. At the parley: a private held his place, and decisions were Washington's and Mackay's. The game does not say any of these things happened to you.",
  "The game's rules and the cut what-if. The outline's what-if, a call for a messenger on the ledge, is cut: no source has a private or anyone on the ledge doing it. Contrecoeur's own orders to Jumonville, as the journal prints them, told him to keep a messenger running to him before the summons was read, but that is the French officer's order, not a Virginian's act. A fire on the march, firing on after the French have run, and standing aside while prisoners are claimed are the game's bad options; no source records any of them. The old \"misfire in the wet\" at the Glen is cut because the men dried and primed their locks at the Half King's camp. Damp powder at the Meadows is an engine rule, and running out of rounds there lowers the grade (it fails the objective to hold the line) but does not end the mission.",
  "Who is invented. You, your company, the sergeant, the wounded man and the voice from the French lines are invented, and so is every line they speak. Washington, Stephen, Mackay, Van Braam, Monacatoocha and Silverheels speak none. The Virginia Regiment's and the French marines' dress in 1754 are in no source opened; the Virginians use the plain provincial kit and the note says so.",
  'Present-day nations. The Seneca Nation of Indians, the Seneca-Cayuga Nation and the Oneida Indian Nation are named because their own sites loaded on 10 December 2026 and name them; the line says they are here today and nothing more. No nation is credited with the French-allied fighters, and the card does not name the Huron-Wendat Nation, the Abenaki, the Odawa or the others, because no page of theirs was opened.',
  "What was re-read at data lock (10 December 2026). Toner's journal (the night march, the council, the order to fire), Dixon (the letter, Monacatoocha's words, the Half King's count, the Villiers force and the French call), the Park Service pages on the Glen, the capitulation and Tanaghrisson, and the three nations' home pages. Carried from the earlier research and not re-read: Alberts, the Tilberg handbook, the Jumonville page and the Dictionary of Canadian Biography entry.",
];

const SOURCES: SourceRef[] = [
  TONER,
  DIXON,
  NPS_GLEN,
  NPS_CAPIT,
  NPS_HALFKING,
  NPS_JUMONVILLE,
  ALBERTS,
  HANDBOOK19,
  DCB,
  SENECA,
  SENECA_CAYUGA,
  ONEIDA,
];

export const M4: MissionDef = {
  schemaVersion: 3,
  id: 'a2-great-meadows',
  act: 2,
  order: 4,
  title: 'Rain on the Great Meadows',
  date: { start: '1754-05-28', end: '1754-07-04', label: 'May 28 and July 3, 1754' },
  place: {
    name: 'Jumonville Glen and the Great Meadows',
    region: 'The Laurel Highlands, Pennsylvania',
    // A reference coordinate near the Meadows, not a survey point.
    lat: 39.81,
    lon: -79.59,
  },
  role: PRIVATE,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-03-frontier',
    terrain: 'set-03-frontier-m4',
    sizeMeters: [630, 630],
    spawn: at(-282, 248, 45),
    zones,
    markers,
    paths,
  },
  stages,
  environment: { startHour: 22.5, weather: 'storm', season: 'summer' },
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
      id: 'fc-prisoners',
      when: flag('prisoners-lost'),
      outcome: 'o-fail-prisoners',
      message:
        'You stood aside while the prisoners were claimed. No source records anyone being handed over at the Glen; Washington refused the demand. In this game, it ends the stage.',
    },
    {
      id: 'fc-line',
      when: all(flag('fighting'), not(inZone('z-fort'))),
      outcome: 'o-fail-line',
      message:
        'You left the fort while the French were on the hill. No source records a private doing so. In this game, a broken line ends the day.',
    },
  ],
  checkpoints: [
    { id: 'cp-march', label: 'The night march' },
    { id: 'cp-camp', label: "The Half King's camp" },
    { id: 'cp-ledge', label: 'The ledge' },
    { id: 'cp-meadows', label: 'The Great Meadows, 2 July' },
    { id: 'cp-attack', label: 'Fort Necessity, 3 July, eleven in the morning' },
    { id: 'cp-evening', label: 'The rain, toward evening' },
    { id: 'cp-table', label: 'The table, that night' },
  ],
  outcomes: [
    {
      id: 'o-pass-line',
      kind: 'pass',
      title: 'In the Line',
      summary:
        'You followed the messenger, held your fire for the word, kept the prisoners together, and stood in the trench through the rain and the parley.',
    },
    {
      id: 'o-pass-rum',
      kind: 'pass',
      title: 'The Rum Cask',
      summary:
        'You held your place at the Meadows, but you drank from the rum kegs, as about half the regiment did.',
      gradeCap: 'B',
    },
    {
      id: 'o-fail-prisoners',
      kind: 'fail',
      title: 'The Prisoners Claimed',
      summary:
        'You stood aside while the prisoners were claimed. Washington refused the demand, and no source records a handover.',
    },
    {
      id: 'o-fail-line',
      kind: 'fail',
      title: 'The Line Broken',
      summary: 'You left the fort while the French were on the hill. The rain went on.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 35 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 45 },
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
