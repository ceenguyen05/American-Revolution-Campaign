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
 * M2, Eight Weeks Below Deck (August to October 1750, Belfast Lough to the Delaware). Source of
 * truth for the beats, numbers and wording is docs/missions/m02-below-deck.md; the dialogue ids
 * below (d-intro, d-wait ...) are the script's ids. Rulings: ADR 0011 (D-06 the hero, D-18 Act I
 * only, D-24 the name list), ADR 0022 and ADR 0024 (D-53 the slave-trade witness beat is a small
 * West Indian vessel unloading a few people, sound and caption only; D-54 Conrad Weiser is a short
 * caption-only NPC and his presence in October 1750 is a design choice; the German redemptioner
 * ship and the convict ship sit at the neighbouring berths because no source puts Germans or
 * convicts on a Belfast sailing; the sale takes place aboard at anchor, not on the wharf).
 *
 * Two small maps, one role. Stage `start` is the ship, a bounded set piece (60 x 24 m, location
 * set 1, the hold and ladder on the west half, the deck on the east half). Stage `st-anchor` is
 * the Philadelphia waterfront crop (location set 2) with the ship at anchor in the river; the
 * player stays on her deck. The role is an invented young Ulster Scots-Irish person of either sex,
 * unarmed. Coordinates are map-local metres, origin at the crop centre, +x east, +z south (-z
 * north), heading 0 = north, clockwise. Every position is a blockout value (G).
 *
 * Words. Only the sentences the captions mark `attested` are real: Gottlieb Mittelberger's (one
 * German witness, one German ship, written to warn his countrymen) and Robert Witherspoon's
 * "windbound" line (an Ulster family of 1734, South Carolina). Every spoken line of the player, the
 * hero's mother and brother, the neighbour, the mate, the master and the buyers is invented, plain,
 * and said so in the History Notes. Nothing here is Native content: no Native person, group or
 * role appears, and Weiser's Six Nations work goes in the notes only.
 *
 * Sensitive beats (outline +E): no child is thrown overboard on screen (a caption and a bell), no
 * passenger is inspected, the sick are shown waiting aboard, the witness beat is oars, a hatch and
 * a buyer's voice across the water with nothing staged, and the convict ship is a hull and the
 * sound of chains, never its people.
 *
 * `historical` marks the likeliest reading where no source records what a passenger did (the
 * coordinator's rule, 2026-12-10), never a recorded act; each node's note is in the History Notes.
 *
 * Not exported from data/index.ts on purpose (ADR 0014: an export would unlock it by order). It is
 * listed in ./unreleased.ts and covered by tests/unit/mission-data-m02.test.ts.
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
const boxZone = (
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  label: string,
): ZoneDef => ({
  id,
  label,
  shape: 'box',
  center: v(x, z),
  size: { x: w, y: 6, z: d },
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
const atLeast = (name: string, value: number): Condition => ({
  kind: 'flagAtLeast',
  flag: name,
  value,
});
const fever = (value: number): Condition => ({ kind: 'meter', meter: 'fever', atLeast: value });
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
const addFlag = (name: string, by = 1): Action => ({ do: 'addFlag', flag: name, by });
const say = (dialogue: string): Action => ({ do: 'playDialogue', dialogue });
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
const feverUp = (add: number): Action => ({ do: 'meter', meter: 'fever', add });
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const card = (label: string, place: string, text: string, seconds = 6): Action => ({
  do: 'showCard',
  card: {
    date: { start: '1750-09-01', label },
    place: { name: place, region: 'The Atlantic' },
  },
  text,
  seconds,
});

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording checked on the pages opened at data lock, 2026-12-10;
// the History Notes limits say what was re-read and what was carried from the earlier research)
// ---------------------------------------------------------------------------

const MITTELBERGER: SourceRef = {
  title:
    'Gottlieb Mittelberger, Journey to Pennsylvania in the year 1750 and return to Germany in the year 1754 (transl. Carl Theo Eben, 1898)',
  url: 'https://archive.org/details/gottliebmittelbe00gott',
};
const FORD: SourceRef = {
  title: 'Henry Jones Ford, The Scotch-Irish in America (1915), chapter V, part 4',
  url: 'https://libraryireland.com/ScotchIrishAmerica/V-4.php',
};
const WEISER_HS: SourceRef = {
  title: 'Conrad Weiser Homestead, timeline',
  url: 'https://conradweiserhomestead.org/timeline/',
};
const FERRIS: SourceRef = {
  title:
    'Paul Ferris, "A Weaver by Trade": Irish Indentured Servants in Eighteenth-Century New Jersey, New York Irish History 28 (2014)',
  url: 'https://nyirishhistory.us/wp-content/uploads/NYIHR_V28_02-A-Weaver-by-Trade-Irish-Indentured-Servants-in-Eighteenth-Century-New-Jersey.pdf',
};
const TURNER: SourceRef = {
  title: 'Edward Raymond Turner, Slavery in Pennsylvania (1911), Project Gutenberg',
  url: 'https://www.gutenberg.org/cache/epub/44579/pg44579.txt',
};
const EGP_SLAVERY: SourceRef = {
  title:
    'James Gigantino, Slavery and the Slave Trade, Encyclopedia of Greater Philadelphia (Rutgers, 2012)',
  url: 'https://philadelphiaencyclopedia.org/essays/slavery-and-the-slave-trade/',
};
const EV_CONVICT: SourceRef = {
  title: 'Emily Jones Salmon, Convict Labor during the Colonial Period, Encyclopedia Virginia',
  url: 'https://encyclopediavirginia.org/entries/convict-labor-during-the-colonial-period/',
};
const CONFEDERACY: SourceRef = {
  title: 'Haudenosaunee Confederacy, official website',
  url: 'https://www.haudenosauneeconfederacy.com/',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; `to` names the listener (ADR 0023). Durations are the engine's
// own formula (captionDurationMs). Only the lines marked `attested` are quoted; the rest are the
// game's and the History Notes say so.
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
      'Belfast Lough, August 1750. A merchant ship lies at anchor with Ulster families and servants aboard, bound for Philadelphia. The ship is made up. No record names an Ulster ship that sailed from the Lough that year.',
      'neutral',
    ),
    l(
      'narrator',
      'The voyage is told from an Ulster family of 1734 and from one German passenger who crossed in 1750. Where they stop, the game says so.',
      'neutral',
    ),
    l(
      'narrator',
      'You are a young Ulster Scots-Irish person, with your mother and a younger brother. You, your kin and your neighbours are made up.',
      'neutral',
    ),
  ],

  // --- The Lough: waiting for the wind ---
  'd-wait': [
    l(
      'narrator',
      'The ship has lain in the Lough for days, waiting on the wind. One Ulster family in 1734 wrote that they "lay windbound in the Lough at Belfast fourteen days."',
      'neutral',
      { attested: FORD },
    ),
    l(
      'mother',
      'Every day we lie here, the coin goes on bread and water. We have little, and the sea is long.',
      'sad',
      { to: 'player' },
    ),
    l(
      'neighbour',
      'The boats come alongside with water and meal. Buy what you can, or you will be hungry before the end of it.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'mother',
      'Go up and take the air, and look at the sky for me. Then come back and sit by us.',
      'neutral',
      { to: 'player' },
    ),
  ],
  // --- Added beats (2026-12-17): the daily rounds on the ship ---
  'd-air-stern': [
    l(
      'narrator',
      'From the stern you can see the shore of the Lough and the other ships waiting for the same wind. Nobody on deck can say when it will turn.',
      'neutral',
    ),
    l('brother', 'Mam says the wind will turn tomorrow. She said that yesterday.', 'sad', {
      to: 'player',
    }),
  ],
  'd-air-back': [
    l('mother', 'Sit by me. It is damp down here, so keep your coat on.', 'warm', { to: 'player' }),
  ],
  'd-meal-go': [
    l(
      'neighbour',
      'It is a cook day. Take your pot to the fire at the foot of the stair, and mind your turn.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-meal-cook': [
    l(
      'narrator',
      'Gottlieb Mittelberger, on the German ship he crossed in, wrote that "warm food is served only three times a week, the rations being very poor and very little." How an Ulster ship fed its people in 1750 is not recorded.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-meal-back': [
    l('mother', 'Eat while it is warm. Give your brother the bottom of the pot.', 'warm', {
      to: 'player',
    }),
  ],
  'd-chores': [
    l(
      'mother',
      'Draw the water, and look at it before you pour. Then shake out the bedding. The lice are bad again.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-chores-cask': [
    l(
      'narrator',
      'Mittelberger wrote that the water on his ship was "very black, thick and full of worms." Yours is only dark and sour, and you strain it through a cloth.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-chores-berth': [
    l(
      'narrator',
      'You shake the blanket out over the edge of the berth. Mittelberger counts lice among the miseries below deck on his ship, and the game does not claim them for yours.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-prayers-call': [
    l(
      'neighbour',
      'They are holding prayers on deck while the weather lasts. Come up. It will do you good.',
      'warm',
      { to: 'player' },
    ),
  ],
  'd-prayers': [
    l(
      'narrator',
      'Mittelberger held prayers on deck every day that the weather allowed. A company of Ulster Presbyterians would have sung psalms, and the game gives you the sound and no words.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-shore-go': [
    l('mate', 'Land, they say, off the bow. Go to the stern rail and see.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-shore': [
    l(
      'narrator',
      'A low shore, and the mouth of a river. After the gale, nobody aboard can tell how far the ship was blown. Mittelberger wrote that the people on deck "weep for joy" at the sight of land.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-gear-go': [
    l(
      'mother-2',
      'The buyers will want us ready to go. Fetch our bundle from the bow and the chest from the stern, and bring them to the table.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-gear-bundle': [
    l('brother-2', 'That is the last of the bread in it. Take the chest next.', 'sad', {
      to: 'player',
    }),
  ],
  'd-gear-table': [
    l('mother-2', 'Good. Set them down here and stand by us.', 'warm', { to: 'player' }),
  ],
  'd-n1-spend': [
    l('player', 'Water and meal, as much as the coin will bear.', 'determined', { to: 'mother' }),
    l(
      'narrator',
      'You spend most of the coin on a cask of water and a bag of meal from the boats alongside. That leaves little to bargain with.',
      'neutral',
    ),
  ],
  'd-n1-little': [
    l('narrator', 'You buy a little water and meal and keep the rest of the coin back.', 'neutral'),
  ],
  'd-n1-save': [
    l(
      'narrator',
      "You keep the coin and trust the ship's own allowance. The boats pull away.",
      'neutral',
    ),
  ],
  'd-n1-hesitate': [
    l(
      'narrator',
      'The boats go back along the side before you have made up your mind, and you are left with what the ship gives.',
      'neutral',
    ),
  ],

  // --- At sea: rations and the sick ---
  'd-sea': [
    l(
      'narrator',
      'The wind comes at last and the ship goes out of the Lough. The weeks run together below deck.',
      'neutral',
    ),
    l(
      'narrator',
      'Gottlieb Mittelberger, a German passenger who crossed in 1750 and wrote to warn his countrymen, says "warm food is served only three times a week," and the water was "very black, thick and full of worms." He is one witness on one German ship.',
      'neutral',
      { attested: MITTELBERGER },
    ),
    l(
      'neighbour',
      'The little one will not take the meal. I have nothing else to give. Could you spare a bit of yours?',
      'sad',
      { to: 'player' },
    ),
  ],
  'd-n2-share': [
    l('player', 'Take half of mine.', 'warm', { to: 'neighbour' }),
    l('neighbour', 'God keep you for it.', 'warm', { to: 'player' }),
  ],
  'd-n2-keep': [
    l(
      'narrator',
      'You keep your ration. Your mother and brother need it, and the neighbour does not ask again.',
      'neutral',
    ),
  ],
  'd-n2-deck': [
    l(
      'narrator',
      'The berths are foul, and the sick lie beside the well. You take your blanket up on deck and sleep out in the wet.',
      'neutral',
    ),
    l('narrator', 'The damp gets into your chest.', 'neutral'),
  ],
  'd-n2-hesitate': [
    l(
      'narrator',
      'You turn it over while the child cries. The bell rings for the watch and you have not answered.',
      'neutral',
    ),
  ],

  // --- The gale ---
  'd-storm': [
    l(
      'narrator',
      'Mittelberger says the misery is worst when "a gale rages for 2 or 3 nights and days," and "the people cry and pray most piteously."',
      'neutral',
      { attested: MITTELBERGER },
    ),
    l(
      'narrator',
      'An Ulster family of 1734 wrote of a leak that kept the pumps working "day and night."',
      'neutral',
      { attested: FORD },
    ),
    l('mate', 'Down hatches! Hands to the pumps!', 'angry', { delivery: 'shout' }),
  ],
  'd-n3-pumps': [
    l('player', 'Give me the handle.', 'determined', { to: 'mate' }),
    l(
      'narrator',
      'You take a turn at the pump with the crew. Your arms burn, and the water in the hold goes down.',
      'neutral',
    ),
  ],
  'd-pump-1': [l('mate', 'Again. Keep it moving.', 'angry', { delivery: 'shout' })],
  'd-pump-2': [
    l(
      'narrator',
      'The water in the well sinks a hand. The hull groans and the pump goes on.',
      'neutral',
    ),
  ],
  'd-pump-done': [l('narrator', 'The wind drops at last. The pump handle falls still.', 'neutral')],
  'd-n3-hold': [
    l(
      'narrator',
      'You hold the hatch shut over your mother and brother and pray with the rest below.',
      'neutral',
    ),
  ],
  'd-n3-rush': [
    l('player', 'Let me up!', 'afraid', { delivery: 'shout' }),
    l(
      'narrator',
      'You push for the ladder in the dark, and the mate drives you back. No source says that anyone went up a ladder in a gale. The game ends the night here.',
      'neutral',
    ),
  ],
  'd-n3-hesitate': [
    l(
      'narrator',
      'You freeze at the foot of the ladder until the ship lifts and drops you in the dark.',
      'afraid',
    ),
  ],
  'd-calm': [
    l('narrator', 'Somewhere forward a bell rings for the dead.', 'sad'),
    l(
      'narrator',
      'Mittelberger counts 32 children of his own ship "thrown into the sea." This game shows none of it and keeps no count. One ship\'s tally is not an average.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-land': [
    l(
      'narrator',
      'Land is sighted. On deck, as Mittelberger tells it, the people "weep for joy, and pray and sing."',
      'neutral',
      { attested: MITTELBERGER },
    ),
    l('mother', 'The river. We are across.', 'warm', { to: 'player' }),
  ],

  // --- Arrival (cutscene c-arrival) ---
  'd-arrive': [
    l(
      'narrator',
      "Early October 1750, by our calendar. The ship comes to anchor in the river before Philadelphia. Pennsylvania's own record dates the German ship's landing 29 September, by the old calendar.",
      'neutral',
    ),
    l(
      'narrator',
      'Buyers "go on board the newly arrived ship," Mittelberger writes, and bargain over years of service. The sale is aboard at anchor, not on the wharf.',
      'neutral',
      { attested: MITTELBERGER },
    ),
    l(
      'narrator',
      "Other vessels ride close by: a German ship from Rotterdam, a convict ship, and a small vessel from the West Indies. Their people are made up, and a convict ship at Philadelphia in 1750 is the game's placement.",
      'neutral',
    ),
  ],
  'd-anchor': [
    l(
      'mother-2',
      'We are not ashore yet. They will bargain first, and we must hold together.',
      'neutral',
      { to: 'player' },
    ),
    l('brother-2', 'Why do the gentlemen look at us so?', 'afraid', { to: 'player' }),
    l(
      'narrator',
      'The sick wait on the ship. Mittelberger says they "must often remain on board in front of the city for 2 or 3 weeks."',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-witness': [
    l(
      'narrator',
      "Across the water you hear oars, a hatch, and a buyer's voice. At the next berth a small vessel from the West Indies has put a few enslaved people ashore to be sold. No one on it had a say.",
      'sad',
    ),
  ],
  'd-convict': [
    l(
      'narrator',
      'At another berth lies a ship that carries convicts. You hear chains from her hold and see only her hull. The game shows none of the people on her.',
      'neutral',
    ),
  ],
  'd-weiser': [
    l(
      'narrator',
      "At the German ship's gangway stands Conrad Weiser, a farmer of Tulpehocken whom the Germans of the province look to. No source puts him at Philadelphia in October 1750; the game does.",
      'neutral',
    ),
  ],
  'd-master': [
    l(
      'master',
      'Come to the table. The gentlemen have come a long way and will not wait on the tide.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'buyer-a',
      'The young and strong first. We will settle the terms and the papers here.',
      'neutral',
      { to: 'player' },
    ),
  ],

  // --- The bargain ---
  'd-n4-shop': [
    l('player', 'I will take the longer term, if I may learn the trade.', 'determined', {
      to: 'buyer-a',
    }),
    l(
      'buyer-a',
      'Five years in my shop, then. You will sweep and carry at first, and I will teach you the work.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'You sign for five years in a town shop. That is longer than the four most common, but at the end of it you will have a trade. Your brother is taken into the same house.',
      'neutral',
    ),
  ],
  'd-n4-farm': [
    l(
      'buyer-b',
      'Four years, and my farm lies a long way up the country. The boy goes to a neighbour of mine.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'You sign for four years on a distant farm. Buyers come from "20, 30, or 40 hours away," Mittelberger says. Your brother is bought by another household, and the family is parted, which he names as the worst of the sale.',
      'sad',
      { attested: MITTELBERGER },
    ),
  ],
  'd-n4-countryman': [
    l('player', 'Will you stand surety for the fare? I will serve you for it.', 'determined', {
      to: 'countryman',
    }),
    l(
      'narrator',
      "A countryman at the rail pays your passage and your brother's, and you go ashore in his debt on a longer term. Germans are recorded redeeming Germans; no page opened for this game says an Ulster passenger did.",
      'neutral',
    ),
  ],
  'd-n4-together': [
    l('player', 'We go together or not at all.', 'determined', { to: 'buyer-b' }),
    l(
      'buyer-b',
      'Then it is five years for you, and the boy serves until he is of age.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'Mittelberger gives "till they are 21 years old" for a child. You and your brother go to one household.',
      'neutral',
      { attested: MITTELBERGER },
    ),
  ],
  'd-n4-hesitate': [
    l(
      'master',
      'The gentlemen will not wait. It is four years on the farm, and the boy goes with the next buyer.',
      'angry',
      { to: 'player' },
    ),
  ],

  // --- Close ---
  'd-end': [
    l(
      'narrator',
      'A written term of three to six years was usual for an adult, and four to seven by another count. A child of ten to fifteen served until twenty-one.',
      'neutral',
      { attested: MITTELBERGER },
    ),
    l(
      'narrator',
      'Mittelberger writes: "Many parents must sell and trade away their children like so many head of cattle."',
      'neutral',
      { attested: MITTELBERGER },
    ),
    l(
      'narrator',
      "No ship's record names this ship, and none names you. The conditions come from the accounts of those who made the crossing.",
      'neutral',
    ),
    l('narrator', 'Your term will end. The people sold at the next berth were given none.', 'sad'),
  ],
};

// ---------------------------------------------------------------------------
// Role
// ---------------------------------------------------------------------------

/**
 * The player: an invented young Ulster Scots-Irish person, of either sex (the player's choice,
 * ADR 0008 D-06), unarmed. The hero's name comes from the period list in colonial-life.md (D-24)
 * and is set by the app, never written into a caption here: captions say "you". The outfit is
 * plain wool and linen (registries-a1.ts).
 */
const HERO: RoleDef = {
  title: 'A young Ulster Scots-Irish emigrant (invented)',
  sex: 'choice',
  side: 'civilian',
  outfit: 'ulster-emigrant',
  loadout: [],
};

// ---------------------------------------------------------------------------
// Map 1: the ship, a bounded set piece of location set 1 (60 x 24 m, 0.0014 km2; ADR 0011 R-C, the
// ship is exempt from the lower size warning). The hold, cook area and ladder on the west half and
// the deck on the east half are placed by design (G): no source gives a deck height, a berth size
// or a layout. Map 2 (stage `st-anchor`): the Philadelphia waterfront crop of location set 2 with the
// ship at anchor in the river; the player stays on her deck. All G.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  // The crowd boxes stay inside the hull: half beam 6.5 m, so |z| <= 5.5 here.
  boxZone('z-hold', -14.5, 0, 22, 11, 'Between decks'),
  boxZone('z-deck', 18, 0, 20, 11, 'The deck'),
  circle('z-ladder', 2, 0, 3, 'The ladder'),
  circle('z-pump', 23, -4, 3, 'The pump'),
  // Added beats (2026-12-17). Blockout values (G).
  circle('z-cask', -19, -5, 3, 'The water cask'),
  circle('z-cook', 0.5, -3.5, 3.5, 'The cook area'),
  circle('z-table-hold', -14, -0.5, 3, "Your family's table"),
  circle('z-berth', -23.5, 1.5, 3, 'Your berth'),
  circle('z-stern', 26, 0, 3.5, 'The stern rail'),
];

const markers: MarkerDef[] = [
  { ...marker('m-child', "The neighbour's child", v(-12, -5)), side: 'friend' },
  marker('m-pump', 'The pump', v(23, -4)),
  marker('m-cask', 'The water cask', v(-19, -6), false),
  marker('m-stern', 'The stern rail', 'z-stern'),
  marker('m-family', "Your family's table", 'z-table-hold'),
  marker('m-cook', 'The cook area', 'z-cook'),
  marker('m-water', 'The water cask', 'z-cask'),
  marker('m-berth', 'Your berth', 'z-berth'),
  marker('m-prayers', 'The deck', 'z-deck'),
];

const stageZones: ZoneDef[] = [
  circle('z-anchor-deck', 150, 0, 6, 'The ship at anchor'),
  circle('z-table', 146, 2, 3, "The buyers' table"),
  circle('z-rail-n', 148, -3, 3, "The ship's rail"),
  circle('z-bundle', 141, 4, 2.5, "Your family's bundle"),
  circle('z-chest', 160, 3, 2.5, "Your family's chest"),
];
const stageMarkers: MarkerDef[] = [
  marker('m-table', "The buyers' table", v(146, 2)),
  marker('m-weiser', 'The German ship', v(150, -42)),
  marker('m-convict-ship', 'A convict ship', v(150, 46), false),
  marker('m-wi-vessel', 'A small vessel from the West Indies', v(150, 112), false),
  marker('m-wharf', 'The Market Street wharf', v(-300, 0), false),
  marker('m-bundle', "Your family's bundle", 'z-bundle'),
  marker('m-chest', "Your family's chest", 'z-chest'),
];
const stagePaths: PathDef[] = [];

const stages: StageDef[] = [
  {
    id: 'st-anchor',
    map: {
      pack: 'set-02-philadelphia',
      terrain: 'set-02-philadelphia-m1',
      sizeMeters: [700, 1000],
      spawn: at(142, 2, 90),
      zones: stageZones,
      markers: stageMarkers,
      paths: stagePaths,
    },
    card: {
      date: { start: '1750-10-10', label: 'Early October 1750, by our calendar' },
      place: { name: 'At anchor before Philadelphia', region: 'Province of Pennsylvania' },
    },
    // Sunrise about 06:15 (computed); the arrival is a cool morning. Weather is not recorded.
    environment: { startHour: 7.2, weather: 'clear', season: 'autumn' },
  },
];

// ---------------------------------------------------------------------------
// Cast. Everyone aboard is invented and plain. Weiser is the one named person, caption-only.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'mother',
    name: 'Your mother',
    character: 'civilian-woman-working',
    side: 'civilian',
    spawn: at(-17, 5, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'brother',
    name: 'Your younger brother',
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(-16, 3, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'neighbour',
    name: 'A neighbour',
    character: 'civilian-woman-working',
    side: 'civilian',
    spawn: at(-11, -6, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'sick-child',
    name: "The neighbour's child",
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(-12, -4, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate',
    name: "The ship's mate",
    character: 'sailor',
    side: 'civilian',
    spawn: at(20, 3, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mother-2',
    name: 'Your mother',
    character: 'civilian-woman-working',
    side: 'civilian',
    spawn: at(144, 3, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-anchor',
  },
  {
    id: 'brother-2',
    name: 'Your younger brother',
    character: 'civilian-boy',
    side: 'civilian',
    spawn: at(145, -3, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-anchor',
  },
  {
    id: 'master',
    name: "The ship's master",
    character: 'civilian-gentleman',
    side: 'civilian',
    spawn: at(148, 1, 270),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-anchor',
  },
  {
    id: 'buyer-a',
    name: 'A town buyer',
    character: 'civilian-artisan',
    side: 'civilian',
    spawn: at(143, 1, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-anchor',
  },
  {
    id: 'buyer-b',
    name: 'A country buyer',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(143, 3, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-anchor',
  },
  {
    id: 'countryman',
    name: 'A countryman at the rail',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(150, -4, 180),
    behavior: 'idle',
    essential: true,
    initial: false,
    stage: 'st-anchor',
  },
  {
    // Caption-only (D-54): no line is invented for him. His presence here is a design choice.
    id: 'weiser',
    name: 'Conrad Weiser, farmer of Tulpehocken',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(143, -40, 0),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'weiser-conrad',
    initial: false,
    stage: 'st-anchor',
  },
];

const CROWD_NPC = { troop: 'unarmed' } as const;

const groups: GroupDef[] = [
  {
    id: 'g-passengers',
    side: 'civilian',
    unit: 'Passengers between decks (10 shown)',
    character: 'civilian-farmer',
    characters: [
      'civilian-farmer',
      'civilian-woman-working',
      'civilian-boy',
      'civilian-woman-working',
      'civilian-artisan',
    ],
    count: 10,
    formation: 'crowd',
    spawn: at(-14, 0, 0),
    behavior: 'crowd:z-hold',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-crew',
    side: 'civilian',
    unit: 'The crew on deck (4 shown)',
    character: 'sailor',
    count: 4,
    formation: 'crowd',
    spawn: at(19, 2, 0),
    behavior: 'crowd:z-deck',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-buyers',
    side: 'civilian',
    unit: 'Buyers and a clerk, come aboard (5 shown)',
    character: 'civilian-gentleman',
    characters: ['civilian-gentleman', 'civilian-farmer', 'civilian-artisan'],
    count: 5,
    formation: 'crowd',
    spawn: at(142, 3, 90),
    behavior: 'crowd:z-table',
    initial: false,
    stage: 'st-anchor',
    npc: { ...CROWD_NPC },
  },
  {
    // The sick wait aboard (Mittelberger). They are shown lying, never examined.
    id: 'g-sick',
    side: 'civilian',
    unit: 'The sick, waiting aboard (4 shown)',
    character: 'civilian-farmer',
    characters: ['civilian-farmer', 'civilian-woman-working', 'civilian-boy'],
    count: 4,
    formation: 'crowd',
    spawn: at(156, -2, 0),
    behavior: 'idle',
    initial: false,
    stage: 'st-anchor',
    npc: { ...CROWD_NPC },
  },
  {
    id: 'g-german',
    side: 'civilian',
    unit: 'Families on the German ship at the next berth (10 shown)',
    character: 'civilian-farmer',
    characters: ['civilian-farmer', 'civilian-woman-working', 'civilian-boy', 'civilian-farmer'],
    count: 10,
    formation: 'crowd',
    spawn: at(150, -44, 0),
    behavior: 'idle',
    initial: false,
    stage: 'st-anchor',
    npc: { ...CROWD_NPC },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes. Shots are blockout positions.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: -26, y: 8, z: 10 }, lookAt: { x: 0, y: 3, z: 0 }, seconds: 14 },
  { from: { x: 26, y: 4, z: -8 }, lookAt: { x: 8, y: 2, z: 0 }, seconds: 14 },
  { from: { x: -22, y: 2, z: 4 }, lookAt: { x: -14, y: 1, z: 0 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    id: 'c-arrival',
    dialogue: 'd-arrive',
    cues: [{ at: 1, sound: 'snd-gulls-river' }],
    shots: [
      { from: { x: -250, y: 8, z: 40 }, lookAt: { x: 150, y: 3, z: 0 }, seconds: 14 },
      { from: { x: 100, y: 10, z: 60 }, lookAt: { x: 150, y: 4, z: -10 }, seconds: 14 },
      { from: { x: 120, y: 6, z: 130 }, lookAt: { x: 150, y: 2, z: 112 }, seconds: 14 },
    ],
  },
  {
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      { from: { x: 120, y: 8, z: 20 }, lookAt: { x: 150, y: 3, z: 0 }, seconds: 12 },
      { from: { x: 60, y: 14, z: 60 }, lookAt: { x: 150, y: 3, z: -20 }, seconds: 12 },
      { from: { x: -200, y: 8, z: 20 }, lookAt: { x: -300, y: 2, z: 0 }, seconds: 12 },
      { from: { x: 150, y: 20, z: 140 }, lookAt: { x: 150, y: 0, z: 100 }, seconds: 12 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives: three primary, three optional. No distance, timer or acreage, and no count of the dead.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-sail',
    text: 'Get across with your family.',
    kind: 'primary',
    initiallyActive: true,
    completeWhen: flag('landed'),
    failWhen: fever(0.59),
  },
  {
    id: 'o-kin',
    text: 'Keep your mother and brother with you to the end.',
    kind: 'primary',
    initiallyActive: true,
    completeWhen: all(flag('signed'), not(flag('apart'))),
    failWhen: flag('apart'),
  },
  {
    id: 'o-air',
    text: 'Go up to the stern for air, then come back to your family.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-stern',
    completeWhen: all(flag('aired'), inZone('z-table-hold')),
  },
  {
    id: 'o-meal',
    text: "Take the family's pot to the cook area and bring it back.",
    kind: 'primary',
    marker: 'm-cook',
    completeWhen: all(flag('cooked'), inZone('z-table-hold')),
  },
  {
    id: 'o-chores',
    text: 'Draw the water and shake out the bedding.',
    kind: 'primary',
    marker: 'm-water',
    completeWhen: flag('chores-done'),
  },
  {
    id: 'o-prayers',
    text: 'Go up on deck for the prayers.',
    kind: 'primary',
    marker: 'm-prayers',
    completeWhen: flag('prayers-done'),
  },
  {
    id: 'o-shore',
    text: 'Go to the stern rail and look for land.',
    kind: 'primary',
    marker: 'm-stern',
    completeWhen: flag('shore-seen'),
  },
  {
    id: 'o-gear',
    text: "Fetch your family's bundle and chest and bring them to the table.",
    kind: 'primary',
    marker: 'm-bundle',
    completeWhen: flag('gear-done'),
  },
  {
    id: 'o-sign',
    text: "Sign your term of service at the buyers' table.",
    kind: 'primary',
    marker: 'm-table',
    completeWhen: flag('signed'),
  },
  {
    id: 'o-pump',
    text: 'Work the pump.',
    kind: 'optional',
    marker: 'm-pump',
    completeWhen: atLeast('pumped', 3),
  },
  {
    id: 'o-child',
    text: "Keep the neighbour's child fed.",
    kind: 'optional',
    initiallyActive: true,
    marker: 'm-child',
    completeWhen: flag('child-fed'),
  },
  {
    id: 'o-trade',
    text: 'Bargain for a trade to learn.',
    kind: 'optional',
    completeWhen: flag('trade'),
  },
  {
    id: 'o-weiser',
    text: "Notice the farmer at the German ship's gangway.",
    kind: 'optional',
    marker: 'm-weiser',
    completeWhen: flag('weiser-seen'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes. `historical` marks the likeliest reading or the documented act, never a recorded
// act of a passenger: the History Notes say which, node by node. Choices change nothing outside
// M2 (never M3: the hero's term in M3 is four years whatever is chosen here).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-provisions',
    prompt: 'The ship is waiting on the wind. Boats are alongside with water and meal.',
    speaker: 'narrator',
    options: [
      {
        id: 'spend',
        label: 'Spend most of the coin on water and food',
        detail: 'Good for the voyage, and little left to bargain with.',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You spent most of the coin on water and food.',
        do: [say('d-n1-spend'), setFlag('spent'), setFlag('n1-done')],
      },
      {
        id: 'little',
        label: 'Buy a little',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You bought a little water and meal and kept some coin.',
        do: [say('d-n1-little'), feverUp(0.05), setFlag('n1-done')],
      },
      {
        id: 'save',
        label: 'Save the coin',
        detail: 'Better at the bargaining table, worse for your health.',
        tone: 'dark',
        gradeWeight: -0.5,
        summary: "You saved the coin and trusted the ship's allowance.",
        do: [say('d-n1-save'), feverUp(0.15), setFlag('saved'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'The boats went back before you decided.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), feverUp(0.1), setFlag('n1-done')],
    },
  },
  {
    id: 'n-rations',
    prompt:
      'The neighbour asks for a share of your ration. The berths are foul and the sick lie beside the well.',
    speaker: 'narrator',
    options: [
      {
        id: 'share',
        label: 'Share rations with the sick child',
        detail: 'It costs you.',
        tone: 'heroic',
        gradeWeight: 1,
        summary: "You shared your ration with the neighbour's child.",
        do: [say('d-n2-share'), feverUp(0.05), setFlag('child-fed'), setFlag('n2-done')],
      },
      {
        id: 'keep',
        label: 'Keep your ration for your own',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You kept your ration for your own family.',
        do: [say('d-n2-keep'), setFlag('n2-done')],
      },
      {
        id: 'deck',
        label: 'Sleep on deck in the wet',
        detail: 'Away from the sick, and into the weather.',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You slept on deck in the wet.',
        do: [say('d-n2-deck'), feverUp(0.35), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'You had not answered when the watch bell rang.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), feverUp(0.1), setFlag('n2-done')],
    },
  },
  {
    id: 'n-storm',
    prompt: 'The gale is on the ship. The hatches are coming down and the pumps are going.',
    speaker: 'narrator',
    options: [
      {
        id: 'pumps',
        label: 'Help at the pumps',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You worked the pumps with the crew.',
        do: [
          say('d-n3-pumps'),
          show('m-pump'),
          objectiveOn('o-pump'),
          setFlag('pump-route'),
          startTimer('t-storm', 120),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'hold',
        label: 'Hold the hatch for your family',
        tone: 'neutral',
        gradeWeight: 0.25,
        summary: 'You held the hatch for your mother and brother.',
        do: [say('d-n3-hold'), startTimer('t-storm', 22), setFlag('n3-done')],
      },
      {
        id: 'rush',
        label: 'Rush the ladder',
        detail: 'Ends the night: a what-if.',
        tone: 'dark',
        gradeWeight: -1,
        summary: 'You rushed the ladder in the dark.',
        do: [say('d-n3-rush'), end('o-wi-ladder')],
      },
    ],
    hesitate: {
      summary: 'You froze at the foot of the ladder.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), feverUp(0.1), startTimer('t-storm', 22), setFlag('n3-done')],
    },
  },
  {
    id: 'n-bargain',
    prompt:
      'The master and the buyers are at the table. Your coin, your brother and your years are all on it.',
    speaker: 'narrator',
    options: [
      {
        id: 'shop',
        label: 'Take a longer term in a town shop to learn a trade',
        detail: 'Five years, less pay, and a trade at the end.',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You signed for five years in a town shop.',
        do: [
          say('d-n4-shop'),
          objectiveOn('o-trade'),
          setFlag('trade'),
          setFlag('route-shop'),
          setFlag('signed'),
        ],
      },
      {
        id: 'farm',
        label: 'Take four years on a distant farm',
        detail: 'The usual term. Your brother goes to another house.',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0.25,
        summary:
          'You signed for four years on a distant farm, and your brother was bought elsewhere.',
        do: [say('d-n4-farm'), setFlag('apart'), setFlag('route-contract'), setFlag('signed')],
      },
      {
        id: 'countryman',
        label: 'Ask a countryman to stand surety',
        detail: 'A longer term, in his debt. The grade is capped at B.',
        tone: 'heroic',
        gradeWeight: 0.5,
        summary: 'You asked a countryman to stand surety for your passage.',
        do: [
          say('d-n4-countryman'),
          spawnActor('countryman'),
          setFlag('route-redeemed'),
          setFlag('signed'),
        ],
      },
      {
        id: 'together',
        label: 'Sign with your brother for one household',
        detail: 'Five years for you, and his term runs until he is of age.',
        tone: 'neutral',
        gradeWeight: 0.5,
        summary: 'You and your brother signed for one household.',
        do: [say('d-n4-together'), setFlag('route-contract'), setFlag('signed')],
      },
    ],
    hesitate: {
      summary: 'The master chose for you: four years on the farm, and your brother sold apart.',
      gradeWeight: -0.5,
      do: [say('d-n4-hesitate'), setFlag('apart'), setFlag('route-contract'), setFlag('signed')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers, in firing order. A cutscene or card is a hold: the mission clock stops and the rest
// of the list waits.
// ---------------------------------------------------------------------------

const END_CARDS = (): Action[] => [env(11, 20, 'overcast'), cutscene('c-end')];

const triggers: MissionDef['triggers'] = [
  // --- The Lough ---
  {
    id: 'tr-start',
    when: objective('o-sail', 'active'),
    do: [
      checkpoint('cp-lough'),
      sound('snd-ship-timbers'),
      hide('m-pump'),
      show('m-child'),
      say('d-wait'),
    ],
  },
  // The air: up to the stern and back to the family table before the first choice.
  {
    id: 'tr-air-stern',
    when: all(objective('o-air', 'active'), inZone('z-stern')),
    do: [say('d-air-stern'), hide('m-stern'), show('m-family'), setFlag('aired')],
  },
  {
    id: 'tr-air-back',
    when: objective('o-air', 'complete'),
    do: [hide('m-family'), say('d-air-back')],
  },
  {
    id: 'tr-n1',
    when: all(done('d-wait'), objective('o-air', 'complete')),
    do: [startChoice('n-provisions')],
  },
  // --- At sea ---
  {
    id: 'tr-sea',
    when: flag('n1-done'),
    do: [
      card('Mid-September 1750', 'At sea', 'The wind came, and the ship went out of the Lough.', 6),
      env(14, 30, 'overcast'),
      checkpoint('cp-sea'),
      sound('snd-ship-bell'),
      say('d-sea'),
    ],
  },
  {
    id: 'tr-meal-go',
    when: done('d-sea'),
    do: [objectiveOn('o-meal'), say('d-meal-go')],
  },
  {
    id: 'tr-meal-cook',
    when: all(objective('o-meal', 'active'), inZone('z-cook')),
    do: [say('d-meal-cook'), hide('m-cook'), show('m-family'), setFlag('cooked')],
  },
  {
    id: 'tr-meal-back',
    when: objective('o-meal', 'complete'),
    do: [hide('m-family'), say('d-meal-back')],
  },
  {
    id: 'tr-n2',
    when: all(done('d-sea'), objective('o-meal', 'complete')),
    do: [startChoice('n-rations')],
  },
  // The chores and the prayers, between the rations and the gale.
  {
    id: 'tr-chores',
    when: flag('n2-done'),
    do: [objectiveOn('o-chores'), say('d-chores')],
  },
  {
    id: 'tr-chores-cask',
    when: all(objective('o-chores', 'active'), inZone('z-cask')),
    do: [say('d-chores-cask'), hide('m-water'), show('m-berth'), setFlag('cask-done')],
  },
  {
    id: 'tr-chores-berth',
    when: all(flag('cask-done'), inZone('z-berth')),
    do: [say('d-chores-berth'), hide('m-berth'), setFlag('chores-done'), objectiveOn('o-prayers')],
  },
  {
    id: 'tr-prayers-call',
    when: objective('o-prayers', 'active'),
    do: [say('d-prayers-call')],
  },
  {
    id: 'tr-prayers',
    when: all(objective('o-prayers', 'active'), inZone('z-deck')),
    do: [say('d-prayers'), setFlag('prayers-done')],
  },
  // --- The gale ---
  {
    id: 'tr-storm',
    when: all(flag('n2-done'), flag('prayers-done')),
    do: [
      env(22, 8, 'storm'),
      checkpoint('cp-storm'),
      sound('snd-gale-rigging'),
      sound('snd-hatch-battened', 'z-ladder'),
      say('d-storm'),
    ],
  },
  { id: 'tr-n3', when: done('d-storm'), do: [startChoice('n-storm')] },
  {
    id: 'tr-pump',
    when: all(flag('pump-route'), interact('m-pump')),
    do: [sound('snd-pump-handle', 'm-pump'), addFlag('pumped')],
  },
  {
    id: 'tr-pump-1',
    when: all(atLeast('pumped', 1), not(atLeast('pumped', 2))),
    do: [say('d-pump-1')],
  },
  {
    id: 'tr-pump-2',
    when: all(atLeast('pumped', 2), not(atLeast('pumped', 3))),
    do: [say('d-pump-2')],
  },
  {
    id: 'tr-pump-done',
    when: atLeast('pumped', 3),
    do: [hide('m-pump'), say('d-pump-done'), setFlag('storm-over')],
  },
  { id: 'tr-storm-timer', when: timer('t-storm'), do: [setFlag('storm-over')] },
  {
    id: 'tr-calm',
    when: flag('storm-over'),
    do: [env(6.5, 40, 'clear'), hide('m-pump'), sound('snd-ship-bell'), say('d-calm')],
  },
  {
    id: 'tr-land',
    when: done('d-calm'),
    do: [
      card('Early October 1750', 'The Delaware', 'After about eight weeks, the river.', 5),
      say('d-land'),
    ],
  },
  {
    id: 'tr-shore-go',
    when: done('d-land'),
    do: [objectiveOn('o-shore'), show('m-stern'), say('d-shore-go')],
  },
  {
    id: 'tr-shore',
    when: all(objective('o-shore', 'active'), inZone('z-stern')),
    do: [say('d-shore'), hide('m-stern'), setFlag('shore-seen')],
  },
  // --- The stage change: the ship at anchor off Philadelphia ---
  {
    id: 'tr-anchor',
    when: all(done('d-land'), flag('shore-seen'), done('d-shore')),
    do: [
      despawn('g-passengers'),
      despawn('g-crew'),
      despawnActor('mother'),
      despawnActor('brother'),
      despawnActor('neighbour'),
      despawnActor('sick-child'),
      despawnActor('mate'),
      hide('m-child'),
      { do: 'enterStage', stage: 'st-anchor' },
      cutscene('c-arrival'),
      spawn('g-buyers'),
      spawn('g-sick'),
      spawn('g-german'),
      spawnActor('mother-2'),
      spawnActor('brother-2'),
      spawnActor('master'),
      spawnActor('buyer-a'),
      spawnActor('buyer-b'),
      spawnActor('weiser'),
      checkpoint('cp-anchor'),
      sound('snd-gulls-river'),
      sound('snd-buyers-murmur', 'z-table'),
      say('d-anchor'),
    ],
  },
  {
    id: 'tr-witness',
    when: done('d-anchor'),
    do: [
      sound('snd-oars-water', 'm-wi-vessel'),
      sound('snd-hatch-battened', 'm-wi-vessel'),
      say('d-witness'),
    ],
  },
  {
    id: 'tr-convict',
    when: done('d-witness'),
    do: [sound('snd-chains-hull', 'm-convict-ship'), say('d-convict')],
  },
  {
    id: 'tr-ready',
    when: done('d-convict'),
    do: [setFlag('ready'), objectiveOn('o-weiser'), show('m-weiser'), say('d-master')],
  },
  {
    id: 'tr-gear-go',
    when: done('d-master'),
    do: [objectiveOn('o-gear'), say('d-gear-go')],
  },
  {
    id: 'tr-gear-bundle',
    when: all(objective('o-gear', 'active'), inZone('z-bundle')),
    do: [say('d-gear-bundle'), hide('m-bundle'), show('m-chest'), setFlag('bundle-taken')],
  },
  {
    id: 'tr-gear-chest',
    when: all(flag('bundle-taken'), inZone('z-chest')),
    do: [hide('m-chest'), show('m-table'), setFlag('chest-taken')],
  },
  {
    id: 'tr-gear-table',
    when: all(flag('chest-taken'), inZone('z-table')),
    do: [say('d-gear-table'), setFlag('gear-done'), objectiveOn('o-sign')],
  },
  {
    id: 'tr-weiser',
    when: all(flag('ready'), inZone('z-rail-n')),
    do: [say('d-weiser'), setFlag('weiser-seen')],
  },
  {
    id: 'tr-bargain',
    when: all(flag('ready'), flag('gear-done'), interact('m-table')),
    do: [hide('m-table'), startChoice('n-bargain')],
  },
  // --- Endings ---
  {
    id: 'tr-end-shop',
    when: all(flag('signed'), flag('route-shop')),
    do: [setFlag('landed'), ...END_CARDS(), end('o-pass-trade')],
  },
  {
    id: 'tr-end-contract',
    when: all(flag('signed'), flag('route-contract')),
    do: [setFlag('landed'), ...END_CARDS(), end('o-pass-contract')],
  },
  {
    id: 'tr-end-redeemed',
    when: all(flag('signed'), flag('route-redeemed')),
    do: [setFlag('landed'), ...END_CARDS(), end('o-pass-redeemed')],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'In 1750 thousands of people from the north of Ireland crossed to Philadelphia in merchant ships, most of them from Belfast or Derry. The crossing took six to ten weeks, longer in bad winds. Passengers who could not pay their fare bound themselves for years of service, usually three to seven, and buyers came aboard the ships at anchor to bargain over terms. The sick waited on board. Families were sometimes parted.';

const DRAMATIZED: string[] = [
  'The ship, you, your mother, your brother, the neighbour, the crew, the master, the buyers and the countryman, and every line they speak, are invented.',
  "The German ship, the convict ship and the small vessel from the West Indies are the game's placements.",
];

const LIMITS: string[] = [
  'The ship and the dates. No source opened names an Ulster ship that sailed from Belfast Lough for Philadelphia in 1750, so the ship is made up. The Ulster records are one family windbound in the Lough for fourteen days in 1734 (bound for South Carolina) and the Seaflower of 1741, which took eighteen weeks to reach Boston and lost, by different counts, about 30 to 46 of 106 or 108 people (the Seaflower was seen only in search results). Six to ten weeks is the usual Ulster range from one page that cites no source; "about eight weeks" sits inside it. Pennsylvania\'s record dates the German ship Osgood\'s passengers\' oath 29 September 1750 by the old calendar, which is 10 October by ours; the game says "early October."',
  'Mittelberger. Gottlieb Mittelberger was a German organist who crossed in 1750 in a German ship from Rotterdam by Cowes, took about fifteen weeks by his count, and wrote after returning home to warn his countrymen. He is one witness and one ship, and his hardships follow him in the captions. The sentences quoted (warm food three times a week, the water, the gale, the 32 children, land sighted, buyers going aboard, the sick waiting, the terms and "till they are 21 years old") were re-read in the 1898 translation at data lock. No average is claimed: one German ship\'s tally of children does not describe an Ulster ship.',
  "The mixed company. No source puts German redemptioners or a convict on a Belfast sailing, so the German ship and the convict ship sit at the neighbouring berths as the game's placement. A convict ship at Philadelphia in 1750 is also the game's placement: convicts went mostly to Maryland and Virginia, and no source opened places one at Philadelphia that year. The convict ship is a hull and the sound of chains.",
  "Who is invented. You, your mother and brother, the neighbour and her child, the mate, the master, the buyers, the countryman and the crew are invented, as is every line they speak. The speeches are plain on purpose: no source gives the words of an Ulster passenger of 1750. The hero's name, picked by the player from a period list, is not in any caption.",
  "The sale. Buyers went on board ships anchored in the river, and the sick waited aboard, so the game puts the bargain at a table on deck, not on the wharf. The table, the clerk and the order of the buyers are the game's. No passenger is examined, and the Province Island quarantine station (said to date to 1743, from search results) is not shown.",
  "Terms and money. Mittelberger gives three, four, five or six years for an adult, with a child of ten to fifteen serving until 21; a secondary article says terms were usually four to seven years and under four were rare. The game takes four as the usual term, and the shop and togetherness terms of five years are the game's numbers inside the range. The coin and the fare are not shown: fares of three to nine pounds come from one page that cites no source. Whether the master or the passengers supplied food on Ulster ships was not found.",
  'What "historical" means in the choices. No source records what any Ulster passenger did, so the marked option is the likeliest reading or the nearest documented act, not an act on record. Spending on provisions while windbound is documented for passengers waiting in German ports and implied for the Lough; keeping a ration for one\'s own is the likeliest conduct of a hungry family, and the game does not say it is better; the pumps are documented on one Ulster ship in 1734; a four-year farm term is the commonest term in the secondary count. The game does not say any of these things happened to you.',
  'The witness beat. A small West Indian vessel unloading a few people is the game\'s placement. The record is of small lots, mostly from the West Indies: a 1911 dissertation says importation "had nearly ceased" by 1750, and an encyclopedia essay of 2012 gives almost 1,300 in a nine-year span around the Seven Years\' War; the two cannot be reconciled and the game gives no number. A ship unloading at Philadelphia in October 1750 is possible and not documented. Nothing is staged. Enslaved life is never a playable role.',
  'Conrad Weiser. He is a caption-only figure at the German ship\'s gangway and speaks no line. The Conrad Weiser Homestead timeline has him at a conference in Philadelphia in August 1749 and at Onondaga in August and September 1750, and no source opened places him at Philadelphia in October 1750, so his presence is a design choice. "Farmer of Tulpehocken" and his work as the province\'s interpreter come from the earlier research and were not re-read; he interpreted Canassatego\'s words at Philadelphia in July 1742 (see The Walk). The Haudenosaunee Confederacy, whose nations Weiser dealt with, is here today (its own site calls itself "the official website of the Haudenosaunee Confederacy"). No Haudenosaunee person is shown in this mission, no nation was contacted and none reviewed it.',
  'The calendar. The Pennsylvania records and Mittelberger use different calendars for the same landing. The game uses our calendar for the arrival card and names the difference once.',
  'Scale and compression. About 40 people are shown on a ship that would have carried many more, the hold and the deck are one 60 m set piece, and eight weeks are told in three cards and a handful of captions. Mittelberger counts about 400 on his ship; Ulster ships carried tens (52 in 1717, 90 in 1720, 106 to 108 on the Seaflower), by search results and secondary counts.',
  "The daily rounds added to lengthen the mission. The walk to the stern for air, the pot taken to the cook area, the water and the bedding, the prayers on deck, the look for land and the fetching of the family's bundle and chest are the game's own tasks; no source records what any Ulster passenger did on a given day. What they rest on is Mittelberger's account of his own German ship (warm food three times a week, black and wormy water, lice, daily prayers on deck when the weather allowed, people on deck weeping for joy at land), and the game says each time that it is his ship and not this one. How an Ulster ship fed its passengers in 1750 is not in anything opened. Where the cask, the cook fire, the berth and the stern lie is the game's placement, and so are the psalms (an Ulster Presbyterian company would have sung them; no words are given). The mate, the neighbour and the family say invented lines.",
  "The Louisbourg detail in the outline (the 1745 siege and the 1748 return to France) is not used: no source was opened for it. What was re-read at data lock (10 December 2026): Mittelberger's text (the passages quoted), Ford's chapter (the windbound sentence and the pumps), the Haudenosaunee Confederacy home page, and the Conrad Weiser Homestead timeline. Carried from the earlier research and not re-read: Ferris, Turner, the Encyclopedia of Greater Philadelphia essay and the Encyclopedia Virginia essay on convicts.",
];

const SOURCES: SourceRef[] = [
  MITTELBERGER,
  FORD,
  WEISER_HS,
  FERRIS,
  TURNER,
  EGP_SLAVERY,
  EV_CONVICT,
  CONFEDERACY,
];

export const M2: MissionDef = {
  schemaVersion: 3,
  id: 'a1-below-deck',
  act: 1,
  order: 2,
  title: 'Eight Weeks Below Deck',
  date: { start: '1750-08-15', end: '1750-10-10', label: 'August to October 1750' },
  place: {
    name: 'Belfast Lough to the Delaware',
    region: 'The Atlantic',
    // The Lough, a reference coordinate, not a survey point.
    lat: 54.67,
    lon: -5.8,
  },
  role: HERO,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-01-atlantic',
    terrain: 'set-01-atlantic-m1',
    sizeMeters: [60, 24],
    spawn: at(-18, 2, 90),
    zones,
    markers,
    paths: [path('p-ship', [v(-25, 0), v(25, 0)])],
    bounded: true,
  },
  stages,
  environment: { startHour: 17, weather: 'overcast', season: 'summer' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  meters: [{ id: 'fever', label: 'Fever in the family', start: 0, rate: 0 }],
  actors,
  groups,
  dialogue: splitCaptions(dialogue),
  cutscenes,
  objectives,
  choices,
  triggers,
  failConditions: [
    {
      id: 'fc-fever',
      when: fever(0.59),
      outcome: 'o-fail-fever',
      message:
        "The fever took hold of your family aboard. One German ship's tally of the dead is not an average, and no source gives one for an Ulster ship in 1750; in this game, too many hard choices end the voyage here.",
    },
  ],
  checkpoints: [
    { id: 'cp-lough', label: 'Belfast Lough' },
    { id: 'cp-sea', label: 'At sea' },
    { id: 'cp-storm', label: 'The gale' },
    { id: 'cp-anchor', label: 'At anchor off Philadelphia' },
  ],
  outcomes: [
    {
      id: 'o-pass-trade',
      kind: 'pass',
      title: 'A Trade to Learn',
      summary:
        'You reached Philadelphia with your family and signed for five years in a town shop, with a trade to learn at the end of it.',
    },
    {
      id: 'o-pass-contract',
      kind: 'pass',
      title: 'Signed',
      summary:
        'You reached Philadelphia and signed your term of service. Whether your family stayed together depended on what you chose at the table.',
    },
    {
      id: 'o-pass-redeemed',
      kind: 'pass',
      title: "In a Countryman's Debt",
      summary:
        'A countryman stood surety for your passage, and you went ashore in his debt on a longer term.',
      gradeCap: 'B',
    },
    {
      id: 'o-fail-fever',
      kind: 'fail',
      title: 'Fever Aboard',
      summary:
        "The fever took hold of your family before the river. One ship's tally is not an average.",
    },
    {
      id: 'o-wi-ladder',
      kind: 'whatif',
      title: 'The Ladder',
      summary:
        'You rushed the ladder in the gale and the mate drove you back. No source says that anyone went up.',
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
