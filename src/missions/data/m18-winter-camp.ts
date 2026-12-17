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
 * M18, The Winter Camp (23 to 28 February 1778, Valley Forge, Pennsylvania). Source of truth for
 * the beats, numbers and wording is docs/missions/m18-winter-camp.md; the dialogue ids below
 * (d-hut, d-ration ...) are the script's ids, and the data notes and deviations are in its
 * section 17. Rulings: docs/decisions/0019 (the foraging captions say "paper"; the Oneida appear
 * as an end card only), 0020 (decisions 7 to 10), 0021 and 0022 (neutral wording; Native content
 * from published sources only), 0023 (captions with `to`), 0012 (S-42 segment, S-50 crop ids).
 *
 * One map (set #7, crop m3, 900 x 1000 m = 0.9 km2) and one same-stage segment, `seg-laundress`
 * (a woman with the army at the creek and the sick hut), entered and left with `switchRole`. The
 * player is a private in a Continental regiment with no cartridges (`rounds: 0`): nobody fires a
 * shot, alertness stays 0, no enemy is placed and no scripted event can kill the player. The
 * week is folded into four moments (the hut street and the farm, the drill, the wash, the hungry
 * night of 27 February) and a close. Coordinates are map-local metres, origin at the crop centre,
 * +x east, +z south (-z north), heading 0 = north, clockwise; every position is a blockout value
 * until the park's unigrid and the Duportail plan are read.
 *
 * Native people (Tier A end card only). No Native actor, group or role exists, so no `camp` is
 * set: the Oneida end card (`c-oneida`) is a narrator-only cutscene over landscape shots, every
 * sentence is attributed to a named source, the Oneida Indian Nation's own account comes first
 * and a source that differs is said to differ. No Native person speaks, no Native word is
 * printed, no self-name is on a card and no text says a nation reviewed anything.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M18 would unlock after M17 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m18.test.ts.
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
const addFlag = (name: string, by: number): Action => ({ do: 'addFlag', flag: name, by });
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
const env = (
  transitionSeconds: number,
  hourValue: number,
  weather: Weather = 'overcast',
): Action => ({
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
const switchRole = (segment: string, freeze?: boolean): Action => ({
  do: 'switchRole',
  segment,
  ...(freeze ? { freeze } : {}),
});
const card = (dateStart: string, label: string, name: string, region: string): CardDef => ({
  date: { start: dateStart, label },
  place: { name, region },
});

// ---------------------------------------------------------------------------
// Sources named on caption lines. The wording of each quotation was checked on the page itself
// (MD-18b, 2026-12-08, from the raw page text); the History Notes name the pages not re-read.
// ---------------------------------------------------------------------------

const NPS_HISTORY: SourceRef = {
  title:
    'National Park Service, Valley Forge NHP, What Happened at Valley Forge (institutional, not nation-run)',
  url: 'https://www.nps.gov/vafo/learn/historyculture/valley-forge-history-and-significance.htm',
};
const ABT_ENCAMPMENT: SourceRef = {
  title: 'American Battlefield Trust, Valley Forge Encampment',
  url: 'https://www.battlefields.org/learn/articles/valley-forge-encampment',
};
const ABT_WINTER: SourceRef = {
  title: 'American Battlefield Trust, Winter at Valley Forge',
  url: 'https://www.battlefields.org/learn/articles/winter-valley-forge',
};
const ABT_WALDO: SourceRef = {
  title:
    'American Battlefield Trust, Albigence Waldo, "Why are we sent here to starve and Freeze?" (primary source)',
  url: 'https://www.battlefields.org/learn/primary-sources/valley-forge-why-are-we-sent-here-starve-and-freeze',
};
const NPS_DEC: SourceRef = {
  title: 'National Park Service, Journals of Valley Forge, December',
  url: 'https://www.nps.gov/articles/000/journals-of-valley-forge-dec.htm',
};
const NPS_JAN: SourceRef = {
  title: 'National Park Service, Journals of Valley Forge, January (institutional, not nation-run)',
  url: 'https://www.nps.gov/articles/000/journals-of-valley-forge-jan.htm',
};
const NPS_FEB: SourceRef = {
  title: 'National Park Service, Journals of Valley Forge, February',
  url: 'https://www.nps.gov/articles/000/journals-of-valley-forge-feb.htm',
};
const NPS_FOOTWEAR: SourceRef = {
  title: 'National Park Service, Valley Forge Footwear',
  url: 'https://www.nps.gov/articles/000/valley-forge-footwear-3.htm',
};
const NPS_STEUBEN: SourceRef = {
  title: 'National Park Service, General von Steuben',
  url: 'https://www.nps.gov/vafo/learn/historyculture/vonsteuben.htm',
};
const NPS_WOMEN: SourceRef = {
  title: 'National Park Service, The Women Present at Valley Forge',
  url: 'https://www.nps.gov/vafo/learn/historyculture/valleyforgewomen.htm',
};
const NPS_PATRIOTS: SourceRef = {
  title: 'National Park Service, Patriots of Color at Valley Forge (institutional, not nation-run)',
  url: 'https://www.nps.gov/vafo/learn/historyculture/patriotsofcoloratvalleyforge.htm',
};
const NPS_INDIANS: SourceRef = {
  title: 'National Park Service, American Indian Allies at Valley Forge',
  url: 'https://www.nps.gov/vafo/learn/historyculture/americanindians.htm',
};
const NPS_ONEIDA: SourceRef = {
  title: 'National Park Service, The Oneida Nation in the American Revolution',
  url: 'https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm',
};
const OIN_POLLY: SourceRef = {
  title: "Oneida Indian Nation, Polly Cooper: Oneida Heroine (the Nation's own page)",
  url: 'https://www.oneidaindiannation.org/polly-cooper-oneida-heroine/',
};
const ABT_POLLY: SourceRef = {
  title: 'American Battlefield Trust, Polly Cooper',
  url: 'https://www.battlefields.org/learn/biographies/polly-cooper',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula, so no line sets durationMs. Every line a
// composite speaks (the sergeant, the mess, the clerk, the farmer, the neighbour, the drill
// sergeant and the laundress) is invented, and the History Notes say so. Steuben, Washington,
// Waldo, Wayne, Angell, Greene, the committee and every named woman speak nowhere: their words are
// the narrator's attributed quotations. The number of Native speakers is zero.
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
      'It is 23 February 1778. The army has been at Valley Forge, Pennsylvania, for two months, eighteen miles from Philadelphia, which the British hold.',
    ),
    nar(
      'In the autumn the army lost at Brandywine, was surprised at Paoli and was turned back at Germantown.',
    ),
    nar(
      'On 19 December more than 12,000 men marched in and built about 2,000 log huts, twelve men to a hut. It was not the coldest winter of the war. Snow, thaw, mud, bare feet and too few blankets did the harm.',
      NPS_HISTORY,
    ),
    nar(
      'On 21 December the surgeon Albigence Waldo heard the cry "No Meat!" go through the camp. Asked what was for dinner, a man answered, "Nothing but Fire Cake & Water, Sir."',
      ABT_WALDO,
    ),
    nar(
      'By 13 February a committee of Congress wrote that "Some Brigades have not tasted Flesh for four days." On 16 February Washington called the camp "little less, than a famine."',
      NPS_FEB,
    ),
    nar(
      'Baron von Steuben reaches the camp today. You are a private in a Continental regiment, and your mess is hungry.',
    ),
  ],
  'd-hut': [
    nar('The hut is fourteen feet by sixteen, and about twelve men sleep in it.'),
    l('mate-1', 'Six of us under one blanket again. I dreamed I had a whole one.', 'exhausted', {
      to: 'player',
    }),
    l('mate-3', 'Wet rawhide round the foot. It stinks, but it keeps the ice out.', 'determined', {
      to: 'player',
    }),
    nar(
      'On 3 February two captains wrote that their men were "Barefooted, naked and miserable," with one blanket to six or eight men.',
      NPS_FEB,
    ),
    l(
      'sgt-co',
      "Up. The issue is open at the clerk's hut. Draw our share and bring it to the fire.",
      'determined',
      {
        to: 'player',
      },
    ),
  ],
  'd-ration': [
    l('issue-clerk', 'Flour. That is all there is today. The beef has not come.', 'neutral', {
      to: 'player',
    }),
    l('player', 'Flour for twelve men?', 'afraid', { to: 'issue-clerk' }),
    l('issue-clerk', 'Flour for twelve men. Make fire cake of it.', 'exhausted', { to: 'player' }),
    l(
      'sgt-co',
      'That will not fill a hut. There is a farm past the line. Take this paper and see what the man will sell.',
      'neutral',
      { to: 'player' },
    ),
    nar(
      'The army pays farmers in paper. On 26 December General Wayne wrote that local people were unwilling to supply the army, because they were often not paid for what was taken.',
      NPS_DEC,
    ),
  ],
  'd-farm': [
    l('farmer', 'Soldiers again. Say what you want.', 'neutral', { to: 'player' }),
    nar(
      'The Park Service says the people of the neighbourhood were pro-British, pro-American and religious pacifist. Some sold to the army, and some did not.',
      NPS_HISTORY,
    ),
  ],
  'd-fa-pay': [
    l('player', "I have the army's paper. What will you sell for it?", 'neutral', { to: 'farmer' }),
    l(
      'farmer',
      'I have a drawer of that paper already. A sack of meal and a few turnips. No more.',
      'neutral',
      { to: 'player' },
    ),
    l('player', 'It will feed the hut today. Thank you.', 'warm', { to: 'farmer' }),
  ],
  'd-fa-take': [
    nar('You take a sack from the barn and leave the paper in your coat. Nobody stops you.'),
    nar(
      'The sources do not say how often soldiers took food without paying. They do say farmers complained of going unpaid, and that from 12 January the commissary could compel purchases in the counties.',
    ),
  ],
  'd-fa-hungry': [
    l('player', 'Never mind. We will manage.', 'exhausted', { to: 'farmer' }),
    l('farmer', 'Then good day to you.', 'neutral', { to: 'player' }),
  ],
  'd-n1-hesitate': [l('farmer', 'Well? I have work to do.', 'neutral', { to: 'player' })],
  'd-home-fed': [
    l('mate-1', 'Meal and turnips? Then tonight we eat something that is not fire cake.', 'happy', {
      to: 'player',
    }),
    l('sgt-co', 'Good. Fall in on the parade. The Baron wants every state on it.', 'determined', {
      to: 'player',
    }),
  ],
  'd-home-empty': [
    l('mate-1', 'Fire cake again, then. It fills the belly for an hour.', 'exhausted', {
      to: 'player',
    }),
    l('sgt-co', 'Eat and fall in. The Baron wants every state on the parade.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-share': [
    l('neighbour-b', 'We have had nothing but water since yesterday.', 'exhausted', {
      to: 'player',
    }),
    l('player', 'Take half of this. It is not much.', 'warm', { to: 'neighbour-b' }),
    l('neighbour-b', 'It is more than we had. I will not forget it.', 'warm', { to: 'player' }),
  ],
  'd-parade': [
    nar(
      'Steuben was a Prussian-trained volunteer. He wrote his drills in French at night, and his aides put them into English before morning.',
      NPS_STEUBEN,
    ),
    l(
      'sgt-co',
      'A hundred men or so from every state, and the Baron will teach them himself. They will teach the rest.',
      'neutral',
      { to: 'player' },
    ),
    l('mate-3', 'They say he curses in German, and when that fails, in French.', 'happy', {
      to: 'player',
    }),
  ],
  'd-steuben': [
    nar(
      "The model company has about 100 to 120 men, from every state and the Commander in Chief's Guard. The Park Service says Steuben drilled them himself.",
      NPS_STEUBEN,
    ),
    nar(
      'He swore at them in several languages, the Park Service writes, and the men liked him for it.',
      NPS_STEUBEN,
    ),
    l(
      'drill-sgt',
      'You there. The Baron wants a file of fresh men. Will you stand?',
      'determined',
      {
        to: 'player',
      },
    ),
  ],
  'd-dr-join': [
    l('drill-sgt', 'Front file. Keep your dress and keep your step.', 'determined', {
      to: 'player',
    }),
    l('player', 'I will.', 'determined', { to: 'drill-sgt' }),
  ],
  'd-dr-motions': [
    l('drill-sgt', 'Rear rank, then. Eyes front, and do not fall asleep.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-dr-skip': [
    l('sgt-co', 'Where are you going? The Baron will want every man.', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
    nar(
      'You go back to the hut while the company drills. Nobody is punished in this game for it, and the Park Service does not say what came of men who missed a drill.',
    ),
  ],
  'd-n2-hesitate': [l('drill-sgt', 'Rear rank. Move.', 'angry', { to: 'player' })],
  'd-cmd-1': [
    l('drill-sgt', 'Company, attention! Shoulder your firelocks!', 'determined', {
      delivery: 'shout',
    }),
  ],
  'd-cmd-2': [
    l('drill-sgt', 'Ordinary step, march! Keep your files closed!', 'determined', {
      delivery: 'shout',
    }),
  ],
  'd-cmd-3': [l('drill-sgt', 'Quick step, march!', 'determined', { delivery: 'shout' })],
  'd-cmd-4': [l('drill-sgt', 'Halt! Front! Stand easy.', 'determined', { delivery: 'shout' })],
  'd-dr-end': [
    nar(
      'Steuben later wrote that the army he found was "literally naked." The Park Service says it usually took two years to train a soldier, so one morning is only a start.',
      NPS_STEUBEN,
    ),
    l(
      'sgt-co',
      'Back to the hut. Not a bad morning for a man who swears in several languages.',
      'happy',
      { to: 'player' },
    ),
  ],
  'd-wash': [
    nar(
      'About 250 to 400 women work in the camp as laundresses, nurses, bakers and sutlers. Many draw half rations. The Park Service writes that they "filled roles deemed essential to the survival of the army."',
      NPS_WOMEN,
    ),
    l('woman-1', 'Forty shirts, and the creek is half ice again.', 'exhausted', { to: 'player' }),
    l('player', 'Then we break the ice and begin.', 'determined', { to: 'woman-1' }),
    nar(
      'On 10 February General Wayne wrote that hundreds of his men were without shirts, with vermin and sickness among them.',
      NPS_FEB,
    ),
    l(
      'woman-1',
      'Take the dry ones up the street. The sick hut wants its pile before dark.',
      'neutral',
      {
        to: 'player',
      },
    ),
  ],
  'd-wash-names': [
    nar(
      'The Park Service names two of the women who worked here: Jane Norton, a nurse, and Mary Geyer, a laundress of the 13th Pennsylvania.',
      NPS_WOMEN,
    ),
    nar(
      'Martha Washington reached camp on the evening of 5 February. General Greene wrote, "Mrs Washington arrivd in Camp this evening."',
      NPS_FEB,
    ),
  ],
  'd-wash-end': [
    l('woman-1', "That is the sick hut done. Now the next brigade's mending.", 'neutral', {
      to: 'player',
    }),
  ],
  'd-night': [
    nar(
      'It is the night of 27 February. The storm cleared at sunset, and Colonel Angell wrote that his hut leaked.',
      NPS_FEB,
    ),
    l(
      'mate-1',
      'Water through the roof and nothing in the pot. This is the worst night yet.',
      'exhausted',
      {
        to: 'player',
      },
    ),
    l('mate-2', 'Leave me be. It is only the damp.', 'exhausted', { to: 'player' }),
    nar(
      'In January Washington wrote that more than 2,000 men in camp needed inoculation against smallpox. A notice about it is nailed to a hut door on the street.',
      NPS_JAN,
    ),
  ],
  'd-ni-stay': [
    l('mate-1', 'Then sit by me. We split what fire cake is left, a mouthful each.', 'warm', {
      to: 'player',
    }),
    l('player', 'A mouthful each.', 'warm', { to: 'mate-1' }),
  ],
  'd-ni-trade': [
    l('mate-3', 'A loaf for a blanket? We will be cold, and we will eat.', 'neutral', {
      to: 'player',
    }),
    nar(
      'No source names a soldier who traded a blanket for food. The game offers it as a hard choice, not as a record.',
    ),
  ],
  'd-ni-hesitate': [l('mate-1', 'Sit down before you fall down.', 'neutral', { to: 'player' })],
  'd-sick': [
    l('mate-2', 'My chest is bad tonight. Do not tell the sergeant.', 'pain', { to: 'player' }),
    l('player', 'Come to the fire. You can have my place.', 'warm', { to: 'mate-2' }),
  ],
  'd-dawn': [
    l('sgt-co', 'Up. The storm is past, and the drill is at nine.', 'neutral', { to: 'player' }),
    l('mate-1', 'Still twelve of us. I counted twice.', 'warm', { to: 'player' }),
  ],
  'd-desert': [
    nar(
      'You left the camp in the night. Desertion is recorded in both directions: eleven deserters came in from the British side on 30 December, and a British officer in Philadelphia wrote on 2 February that many came in that day.',
    ),
    nar(
      'The sources used for this game give no count of American deserters, and nothing here says what became of you.',
    ),
  ],
  'd-end': [
    nar(
      'Nearly 2,000 men died at Valley Forge, about two thirds of them in March, April and May, mostly of disease. The Park Service credits smallpox inoculation and sanitation rules with limiting the toll. This week came before the worst.',
      NPS_HISTORY,
    ),
    nar(
      "Steuben's model company taught the army, company by company. By spring whole brigades drilled together.",
    ),
    nar(
      "About 700 to 720 Patriots of African descent were at Valley Forge, the Park Service says. In February, Rhode Island's Black and Native soldiers were consolidated into one company under Captain Thomas Arnold. The Muster Roll Project counts at least 115 Black soldiers from Rhode Island.",
      NPS_PATRIOTS,
    ),
    nar('On 19 June the army marched out. Nine days later it fought at Monmouth.'),
  ],
  'd-oneida': [
    nar(
      'The sources tell one part of this winter differently. The Oneida Indian Nation says that, through the bitter cold winter, Polly Cooper walked hundreds of miles from Central New York to Valley Forge, on a relief mission organized by Chief Shenendoah.',
      OIN_POLLY,
    ),
    nar(
      'The Nation says the Oneida brought hundreds of bushels of white corn. It calls the walk oral tradition and gives no year. It says she refused payment, saying helping friends in "their time of need" was her duty.',
      OIN_POLLY,
    ),
    nar(
      "The Park Service dates the arrival of close to fifty Oneida and Tuscarora men to 15 May 1778, after Washington asked for them that spring. The American Battlefield Trust has Cooper's party leaving New York in April.",
      NPS_INDIANS,
    ),
    nar(
      'A Park Service article on the Oneida says fifty men served here in the winter of 1777 to 1778. The sources do not agree, so this game shows no Oneida in the February camp.',
      NPS_ONEIDA,
    ),
    nar(
      'At Barren Hill, on 18 to 20 May, Oneida men with Lafayette delayed the British, and it is thought that six were killed. In mid-June thirty-four of the fifty went home, after threats against their families.',
      NPS_INDIANS,
    ),
    nar(
      'The Oneida Indian Nation, the Oneida Nation of Wisconsin and the Tuscarora Nation are present today.',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles, segments and cards
// ---------------------------------------------------------------------------

const REGION = 'Pennsylvania';
const PLACE = 'Valley Forge';

/**
 * The player: a composite private of a Continental regiment (left unnamed), fixed male (enlisted men
 * were men; the woman's segment is separate). `rounds: 0` is deliberate: the drill is dry and the
 * mission has no enemy, so nobody can be hurt by a player's shot.
 */
const PRIVATE: RoleDef = {
  title: 'A private in a Continental regiment (composite)',
  sex: 'male',
  side: 'patriot',
  outfit: 'continental-worn',
  loadout: ['continental-musket', 'cartridge-box'],
  rounds: 0,
};

/** The segment role: a woman with the army (composite), a laundress. No weapon. */
const LAUNDRESS: RoleDef = {
  title: 'A woman with the army (composite)',
  sex: 'female',
  side: 'patriot',
  outfit: 'woman-with-army',
  loadout: [],
  rounds: 0,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-laundress',
    role: LAUNDRESS,
    // The ISO date is a placeholder inside the week: no source dates the wash. The label is what
    // the player sees.
    card: card('1778-02-25', 'Late February 1778', 'Valley Creek, Valley Forge', REGION),
    spawn: at(-150, 128, 180),
  },
];

// ---------------------------------------------------------------------------
// Map: set #7 Delaware Valley winter, one window of 900 x 1000 m (0.9 km2) on the Outer Line
// near the Grand Parade. The content sits in a cluster about 300 m across, with distances folded
// so no leg takes more than about 65 s at 1.5 m/s. Every number is a blockout value.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-start', -190, 35, 14),
  circle('z-hut', -190, 38, 14),
  circle('z-hut-fire', -182, 46, 5),
  circle('z-fire-place', -182, 46, 5),
  circle('z-issue', -140, 52, 8),
  circle('z-farm', -228, 112, 14),
  box('z-street', -160, 40, 200, 20),
  box('z-parade', -130, -70, 220, 90),
  box('z-front-file', -150, -62, 8, 8),
  box('z-back-rank', -150, -48, 24, 6),
  box('z-wash', -150, 140, 40, 14),
  circle('z-sick-hut', -120, 80, 8),
];

const markers: MarkerDef[] = [
  { ...marker('m-sgt', 'Your sergeant', v(-195, 40)), side: 'friend' },
  marker('m-hut', 'Your hut', 'z-hut'),
  marker('m-issue', 'The issue', 'z-issue'),
  marker('m-farm', 'The farm', 'z-farm'),
  marker('m-neighbour-b', 'The next hut', v(-106, 36)),
  marker('m-parade', 'The Grand Parade', 'z-parade', false),
  marker('m-front-file', 'The front file', 'z-front-file'),
  { ...marker('m-steuben', 'Baron von Steuben', v(-125, -78), false), side: 'friend' },
  marker('m-wash', 'The wash', 'z-wash'),
  marker('m-sick-hut', 'The sick hut', 'z-sick-hut'),
  { ...marker('m-mate-2', 'The coughing man', v(-196, 30)), side: 'friend' },
  marker('m-fire-place', 'The fire', 'z-fire-place'),
];

const paths: PathDef[] = [
  // The company marches to the parade, about 110 m.
  path('p-company-parade', [v(-190, 38), v(-170, -10), v(-150, -55)]),
  // The model company marches out and back during the ordinary and quick steps.
  path('p-drill', [v(-150, -62), v(-150, -80), v(-150, -62)]),
  // A laundress carries a basket from the creek toward the sick hut.
  path('p-women', [v(-150, 140), v(-120, 100)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Nobody here is Native, so no `camp`
// is set. Actors who are only needed in one beat start hidden and come in with `spawnActor`
// (E-21b). Everyone is essential: no scripted death exists and none can happen.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'sgt-co',
    name: 'A sergeant of your company',
    character: 'continental-private', // stand-in pool: continental-sergeant has none yet
    side: 'patriot',
    spawn: at(-195, 40, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate-1',
    name: 'An older soldier of your mess',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-183, 44, 0),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate-2',
    name: 'A young soldier of your mess',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-196, 30, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate-3',
    name: 'A soldier of your mess',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-178, 36, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'issue-clerk',
    name: 'A commissary clerk',
    character: 'civilian-artisan',
    side: 'patriot',
    spawn: at(-140, 47, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    // A civilian of the neighbourhood: his views are not stated (the Park Service says the
    // neighbourhood was mixed), so no side is drawn.
    id: 'farmer',
    name: 'A farmer of the neighbourhood',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(-226, 110, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'neighbour-b',
    name: 'A soldier of the next hut',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-106, 36, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    // Seen at 25 m or more, with no lines. His oaths are the narrator's, from the Park Service.
    id: 'steuben',
    name: 'Baron von Steuben',
    character: 'continental-private', // stand-in pool: continental-officer has none yet
    side: 'patriot',
    spawn: at(-125, -78, 180),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'steuben-friedrich',
    initial: false,
  },
  {
    id: 'drill-sgt',
    name: 'A sergeant of the model company',
    character: 'continental-private', // stand-in pool: continental-sergeant has none yet
    side: 'patriot',
    spawn: at(-150, -75, 180),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'woman-1',
    name: 'A laundress at the creek',
    character: 'civilian-woman-working',
    side: 'patriot',
    spawn: at(-146, 138, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    // No lines. Jane Norton is named in a narrator line (Park Service) and is not placed.
    id: 'nurse',
    name: 'A nurse at the sick hut',
    character: 'civilian-woman-working',
    side: 'patriot',
    spawn: at(-122, 78, 0),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 5 for the model company and about 1 in 40 for the
// camp; the History Notes say so. Nobody carries a loaded musket into a fight: alertness is 0.
// ---------------------------------------------------------------------------

const groups: GroupDef[] = [
  {
    id: 'g-hut-street',
    side: 'patriot',
    unit: 'Soldiers at their huts (14 shown)',
    character: 'continental-private',
    count: 14,
    formation: 'crowd',
    spawn: at(-160, 40, 0),
    behavior: 'crowd:z-street',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-company',
    side: 'patriot',
    unit: 'Your company on the march (14 shown)',
    character: 'continental-private',
    loadout: ['continental-musket'],
    count: 14,
    formation: 'column',
    spawn: at(-190, 40, 0),
    behavior: 'column-march:p-company-parade',
    initial: false,
    npc: { troop: 'continental' },
  },
  {
    id: 'g-model',
    side: 'patriot',
    unit: "Steuben's model company (20 shown of about 100 to 120)",
    character: 'continental-private',
    loadout: ['continental-musket'],
    count: 20,
    formation: 'line',
    spawn: at(-150, -62, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'continental' },
  },
  {
    // Silent. The same army clothes as everyone; the Park Service names no nation (limit 6).
    id: 'g-ri-company',
    side: 'patriot',
    unit: 'The Rhode Island company (8 shown, background)',
    character: 'continental-private',
    loadout: ['continental-musket'],
    count: 8,
    formation: 'line',
    spawn: at(-40, -70, 180),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'continental' },
  },
  {
    id: 'g-aides',
    side: 'patriot',
    unit: "Steuben's aides and interpreter (2)",
    character: 'continental-private', // stand-in pool: continental-officer has none yet
    count: 2,
    formation: 'crowd',
    spawn: at(-120, -80, 180),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-women',
    side: 'patriot',
    unit: 'Women at the wash (4 shown, with the laundress)',
    character: 'civilian-woman-working',
    count: 4,
    formation: 'crowd',
    spawn: at(-150, 140, 0),
    behavior: 'crowd:z-wash',
    initial: false,
    npc: { troop: 'unarmed' },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Dialogue for each cutscene runs inside
// its shots (tested). No figure is held on any shot of the end cards.
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(-240, 3, 60), p3(-190, 2, 38), 5),
  shot(p3(-60, 40, 140), p3(-160, 4, 40), 12, p3(-20, 44, 120)),
  shot(p3(-215, 3, 55), p3(-150, 2, 40), 11),
  shot(p3(-200, 2, 30), p3(-190, 2, 38), 11),
  shot(p3(300, 12, 300), p3(380, 4, 330), 11),
  shot(p3(-210, 2, 52), p3(-195, 2, 40), 10),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 0, sound: 'snd-axe-chop' }],
  },
  {
    // The leaving: a silhouette going along a hedgerow, the camp's fires behind. No face is
    // held, no pursuit and no punishment.
    id: 'c-desert',
    dialogue: 'd-desert',
    shots: [
      shot(p3(-180, 3, 50), p3(-230, 1, 120), 11),
      shot(p3(-260, 4, 150), p3(-190, 1, 40), 12),
    ],
  },
  {
    // No figure is held and no grave, hospital or burial is shown.
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      shot(p3(-60, 40, 140), p3(-160, 4, 40), 12, p3(-20, 44, 120)),
      shot(p3(-130, 8, -10), p3(-130, 1, -70), 12),
      shot(p3(-200, 6, 90), p3(-150, 2, 130), 12),
      shot(p3(-260, 6, 60), p3(-380, 4, -40), 12),
    ],
  },
  {
    // Landscape only: no figure held, no image of Polly Cooper, no costume, ornament or sound for
    // any Native person, no church, graveyard or grave.
    id: 'c-oneida',
    dialogue: 'd-oneida',
    shots: [
      shot(p3(-330, 14, 260), p3(-330, 2, 200), 15),
      shot(p3(280, 8, 60), p3(300, 2, 100), 15),
      shot(p3(-150, 10, 190), p3(-150, 0, 140), 15),
      shot(p3(-200, 3, 60), p3(-120, 2, 40), 15),
      shot(p3(300, 20, -60), p3(380, 0, -120), 17),
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): five primary, four optional. Objectives are read only while active.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-ration',
    text: "Draw the mess's ration",
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-issue',
    completeWhen: flag('ration-drawn'),
  },
  {
    id: 'o-farm',
    text: 'Go to the farm and bring back what you can',
    kind: 'primary',
    marker: 'm-farm',
    completeWhen: all(flag('n1-done'), inZone('z-hut')),
  },
  {
    id: 'o-drill',
    text: "Take your place in Steuben's drill",
    kind: 'primary',
    marker: 'm-parade',
    completeWhen: all(flag('drill-over'), not(flag('skipped'))),
  },
  {
    id: 'o-wash',
    text: 'Take the dry shirts to the sick hut',
    kind: 'primary',
    marker: 'm-wash',
    completeWhen: flag('wash-done'),
  },
  {
    id: 'o-night',
    text: 'Get through the night with your mess',
    kind: 'primary',
    marker: 'm-hut',
    completeWhen: flag('dawn'),
  },
  {
    id: 'o-forage',
    text: 'Bring food home from the farm',
    kind: 'optional',
    marker: 'm-hut',
    completeWhen: all(flag('has-food'), flag('n1-done'), inZone('z-hut')),
  },
  {
    id: 'o-share',
    text: 'Share your food with the next hut',
    kind: 'optional',
    marker: 'm-neighbour-b',
    completeWhen: flag('shared'),
  },
  {
    id: 'o-sick',
    text: 'Help the coughing man to the fire',
    kind: 'optional',
    marker: 'm-mate-2',
    completeWhen: all(flag('sick-carry'), inZone('z-fire-place', 'mate-2')),
    onComplete: [{ do: 'unpair', actor: 'mate-2' }, setFlag('sick-helped')],
  },
  {
    id: 'o-learn',
    text: 'Keep your place through every command',
    kind: 'optional',
    marker: 'm-front-file',
    completeWhen: flag('learned'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. Leaving in the night is the historical option: it ends the mission in a cutscene as a
// pass capped at C, with no verdict. Nothing here changes M19. Every other option and hesitate
// result ends with the node's `done` flag; the leaving option sets none, because it ends the mission.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-farm',
    prompt: 'The farmer stands in his door. What do you do?',
    speaker: 'farmer',
    options: [
      {
        id: 'pay',
        label: "Offer the army's paper and ask what he will sell",
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You offered the army's paper, and the farmer sold you meal and turnips.",
        do: [say('d-fa-pay'), setFlag('has-food'), setFlag('paid'), setFlag('n1-done')],
      },
      {
        id: 'take',
        label: 'Take food from the barn and leave',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You took food from the barn and left without paying.',
        do: [say('d-fa-take'), setFlag('has-food'), setFlag('took'), setFlag('n1-done')],
      },
      {
        id: 'hungry',
        label: 'Turn back and go hungry',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You turned back and the mess went on with fire cake.',
        do: [say('d-fa-hungry'), setFlag('n1-done')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the farmer shut his door.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-drill',
    prompt:
      "The sergeant asks for a file of fresh men for Steuben's model company. What do you do?",
    speaker: 'drill-sgt',
    options: [
      {
        id: 'join',
        label: 'Step into the front file of the model company',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You stood in the front file of Steuben's model company.",
        do: [
          say('d-dr-join'),
          setFlag('in-front'),
          objectiveOn('o-learn'),
          behave('g-model', 'line-hold'),
          show('m-front-file'),
          setFlag('n2-done'),
          startTimer('t-cmd-1', 5),
        ],
      },
      {
        id: 'motions',
        label: 'Stand in the rear rank and go through the motions',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You drilled in the rear rank.',
        do: [say('d-dr-motions'), setFlag('n2-done'), startTimer('t-cmd-1', 5)],
      },
      {
        id: 'skip',
        label: 'Slip away to the hut',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You slipped away to the hut while the company drilled.',
        do: [
          say('d-dr-skip'),
          setFlag('skipped'),
          { do: 'setObjective', objective: 'o-drill', state: 'failed' },
          setFlag('n2-done'),
          startTimer('t-cmd-1', 15),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant put you in the rear rank.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done'), startTimer('t-cmd-1', 5)],
    },
  },
  {
    id: 'n-night',
    prompt: 'The roof leaks, the pot is empty and the camp is dark. What do you do?',
    speaker: 'mate-1',
    options: [
      {
        id: 'stay',
        label: 'Stay with the mess and share what is left',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You stayed with the mess and split what was left.',
        do: [
          say('d-ni-stay'),
          setFlag('stayed'),
          setFlag('n3-done'),
          startTimer('t-night-end', 50),
        ],
      },
      {
        id: 'trade',
        label: "Trade the mess's spare blanket for a loaf",
        tone: 'neutral',
        gradeWeight: 0,
        summary: "You traded the mess's spare blanket for a loaf.",
        do: [
          say('d-ni-trade'),
          setFlag('traded'),
          setFlag('n3-done'),
          startTimer('t-night-end', 50),
        ],
      },
      {
        // Desertion is recorded in both directions (historical marks the kind of act
        // the record shows, never a verdict); no source says what became of a man who left.
        id: 'slip',
        label: 'Slip away toward the road',
        tone: 'dark',
        historical: true,
        gradeWeight: 0,
        summary: 'You left the camp in the night.',
        do: [cutscene('c-desert'), end('o-pass-desert')],
      },
    ],
    hesitate: {
      summary: 'You stood in the leak until the mess pulled you down by the fire.',
      gradeWeight: -0.25,
      do: [
        say('d-ni-hesitate'),
        setFlag('stayed'),
        setFlag('n3-done'),
        startTimer('t-night-end', 50),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card or role switch is a hold, so the actions
// after it wait for it to end. Alertness is 0 throughout (ADR 0020 decision 7): nothing fires and
// no group reacts to the player.
// ---------------------------------------------------------------------------

/**
 * The drill check: the player stands in the front file he chose. The rear rank has no check, so
 * `o-drill` completes from `drill-over` but only the front file can learn the drill (script 3.2:
 * `o-learn` is reachable only from N2 `join`).
 */
const IN_PLACE: Condition = all(flag('in-front'), inZone('z-front-file'));

const PARADE_CARD: Action = {
  do: 'showCard',
  card: card('1778-02-25', 'Late February 1778', 'The Grand Parade, Valley Forge', REGION),
  text: "Steuben's drills began in late February or March, by the Park Service's dating. The game puts them in this week.",
  seconds: 4,
};
const NIGHT_CARD: Action = {
  do: 'showCard',
  card: card('1778-02-27', 'February 27, 1778, night', PLACE, REGION),
  text: 'Colonel Angell wrote on 27 February that eight wagons, with their horses and drivers, had drowned crossing the Schuylkill the night before last.',
  seconds: 4,
};

const cmdTriggers = (n: 1 | 2 | 3 | 4): MissionDef['triggers'] => [
  {
    id: `tr-cmd-${n}`,
    when: timer(`t-cmd-${n}`),
    do: [
      say(`d-cmd-${n}`),
      sound('snd-drum-muster'),
      behave('g-model', 'column-march:p-drill'),
      startTimer(`t-chk-${n}`, 6),
      n < 4 ? startTimer(`t-cmd-${n + 1}`, 12) : startTimer('t-drill-end', 12),
    ],
  },
  {
    id: `tr-chk-${n}-ok`,
    when: all(timer(`t-chk-${n}`), not(flag(`chk-${n}-closed`)), IN_PLACE),
    do: [addFlag('drill-ok', 1), setFlag(`chk-${n}-closed`)],
  },
  {
    // A missed check is closed, so stepping into the file later cannot earn it.
    id: `tr-chk-${n}-miss`,
    when: all(timer(`t-chk-${n}`), not(flag(`chk-${n}-closed`)), not(IN_PLACE)),
    do: [setFlag(`chk-${n}-closed`)],
  },
];

const triggers: MissionDef['triggers'] = [
  // --- Beat 1: the hut street, the issue and the farm ---
  {
    id: 'tr-start',
    when: objective('o-ration', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(0),
      env(1, 7.5),
      show('m-sgt'),
      sound('snd-axe-chop'),
      say('d-hut'),
    ],
  },
  {
    id: 'tr-ration',
    when: interact('issue-clerk'),
    do: [
      setFlag('ration-drawn'),
      hide('m-sgt'),
      objectiveOn('o-farm'),
      objectiveOn('o-forage'),
      objectiveOn('o-share'),
      spawnActor('farmer'),
      show('m-farm'),
      show('m-neighbour-b'),
      say('d-ration'),
    ],
  },
  {
    id: 'tr-share',
    when: all(interact('neighbour-b'), flag('ration-drawn')),
    do: [setFlag('shared'), hide('m-neighbour-b'), say('d-share')],
  },
  {
    id: 'tr-farm',
    when: all(flag('ration-drawn'), inZone('z-farm')),
    do: [checkpoint('cp-farm'), say('d-farm')],
  },
  { id: 'tr-n1', when: done('d-farm'), do: [startChoice('n-farm')] },
  {
    id: 'tr-home-fed',
    when: all(flag('n1-done'), flag('has-food'), inZone('z-hut')),
    do: [show('m-hut'), say('d-home-fed')],
  },
  {
    id: 'tr-home-empty',
    when: all(flag('n1-done'), not(flag('has-food')), inZone('z-hut')),
    do: [say('d-home-empty')],
  },
  // --- Beat 2: the parade ---
  {
    id: 'tr-parade-call',
    when: any(done('d-home-fed'), done('d-home-empty')),
    do: [
      despawn('g-hut-street'),
      despawnActor('farmer'),
      spawn('g-company'),
      spawn('g-model'),
      spawn('g-ri-company'),
      spawn('g-aides'),
      spawnActor('steuben'),
      spawnActor('drill-sgt'),
      env(3, 10),
      checkpoint('cp-parade'),
      objectiveOn('o-drill'),
      PARADE_CARD,
      say('d-parade'),
    ],
  },
  {
    id: 'tr-steuben',
    when: inZone('z-parade'),
    do: [behave('g-company', 'line-hold'), show('m-front-file'), say('d-steuben')],
  },
  { id: 'tr-n2', when: done('d-steuben'), do: [startChoice('n-drill')] },
  ...cmdTriggers(1),
  ...cmdTriggers(2),
  ...cmdTriggers(3),
  ...cmdTriggers(4),
  {
    id: 'tr-learned',
    when: { kind: 'flagAtLeast', flag: 'drill-ok', value: 4 },
    do: [setFlag('learned')],
  },
  {
    id: 'tr-drill-end',
    when: timer('t-drill-end'),
    do: [
      setFlag('drill-over'),
      behave('g-model', 'idle'),
      say('d-dr-end'),
      hide('m-front-file'),
      show('m-hut'),
    ],
  },
  // --- Beat 3: the wash (a same-stage segment) ---
  {
    id: 'tr-wash-seg',
    when: all(done('d-dr-end'), inZone('z-hut')),
    do: [
      despawn('g-company'),
      despawn('g-model'),
      despawn('g-ri-company'),
      despawn('g-aides'),
      despawnActor('steuben'),
      despawnActor('drill-sgt'),
      spawn('g-women'),
      spawnActor('woman-1'),
      spawnActor('nurse'),
      env(3, 13),
      checkpoint('cp-wash'),
      switchRole('seg-laundress', true),
      objectiveOn('o-wash'),
      show('m-wash'),
      startTimer('t-wash-start', 1),
    ],
  },
  {
    id: 'tr-wash-start',
    when: timer('t-wash-start'),
    do: [say('d-wash'), sound('snd-creek-ice', 'z-wash')],
  },
  {
    id: 'tr-wash-pick',
    when: interact('m-wash'),
    do: [setFlag('shirts-gathered'), hide('m-wash'), show('m-sick-hut'), say('d-wash-names')],
  },
  {
    id: 'tr-wash-done',
    when: all(flag('shirts-gathered'), inZone('z-sick-hut')),
    do: [setFlag('wash-done'), hide('m-sick-hut'), say('d-wash-end'), startTimer('t-night', 5)],
  },
  // --- Beat 4: the hungry night ---
  {
    id: 'tr-night',
    when: all(timer('t-night'), done('d-wash-end')),
    do: [
      despawn('g-women'),
      despawnActor('woman-1'),
      despawnActor('nurse'),
      switchRole('main'),
      NIGHT_CARD,
      env(4, 21, 'clear'),
      checkpoint('cp-night'),
      objectiveOn('o-night'),
      sound('snd-roof-drip', 'z-hut'),
      say('d-night'),
    ],
  },
  { id: 'tr-n3', when: done('d-night'), do: [startChoice('n-night')] },
  {
    id: 'tr-sick-on',
    when: flag('n3-done'),
    do: [
      objectiveOn('o-sick'),
      show('m-mate-2'),
      show('m-fire-place'),
      sound('snd-cough', 'm-mate-2'),
    ],
  },
  {
    id: 'tr-sick',
    when: all(interact('mate-2'), flag('n3-done')),
    do: [
      setFlag('sick-carry'),
      { do: 'pair', kind: 'assist', actor: 'mate-2', with: ['player'] },
      hide('m-mate-2'),
      say('d-sick'),
    ],
  },
  {
    id: 'tr-dawn',
    when: timer('t-night-end'),
    do: [setFlag('dawn'), env(6, 6.7), say('d-dawn')],
  },
  // --- The close and the Oneida end card ---
  {
    id: 'tr-end',
    when: all(flag('dawn'), done('d-dawn')),
    do: [
      env(3, 16),
      cutscene('c-end'),
      env(3, 9, 'clear'),
      cutscene('c-oneida'),
      end('o-pass-week'),
    ],
  },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` stay within the 200-word card
// cap, with the honest limits in their own block. Every figure is given with the source that
// gives it. No nation reviewed this mission, and no text here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'The Continental Army, more than 12,000 men, marched into Valley Forge on 19 December 1777 and built about 2,000 log huts. It was not the coldest winter of the war. Snow, thaw, mud, hunger and bare feet did the harm, and on 13 February a committee of Congress wrote that some brigades had not tasted meat for four days. Baron von Steuben reached camp on 23 February and taught a model company, which taught others. Nearly 2,000 men died, most in March to May. The army marched out on 19 June 1778 and fought at Monmouth nine days later.';

const DRAMATIZED: string[] = [
  'The private, his mess, the clerk, the farmer, the drill sergeant, the laundress and every line they speak are invented.',
  'The week is folded: the drill began in late February or March, and the storm was on 27 February.',
  "The paper, the farm and the choices are game frames. No source describes a private's payment or a blanket traded for food.",
  "The drill commands are the game's words, not Steuben's.",
  'Waldo\'s "No Meat!" and "Fire Cake" are from 21 December.',
];

const LIMITS: string[] = [
  'The number of huts is "more than 1,500", "2,000-odd" and "about 2,000" in different pages, and each held about twelve men by the orders of 18 December (14 by 16 feet). One online summary gives 12 by 12 feet, which the orders contradict. The game says about 2,000 and prints no hut count in a caption.',
  'Nearly 2,000 men died (the Park Service), "1,700 to 2,000" (its teachers\' page) or "more than 2,000" (the American Battlefield Trust). About two thirds died in March, April and May, so this week came before the worst.',
  'Washington reported 2,898 men unfit for lack of shoes and clothing. The Park Service\'s footwear page dates the figure to 23 December and its history page to early March. The game says "in December" or says nothing.',
  'The Park Service dates the start of Steuben\'s drill to "late February to March". "I should have been pelted" is from his letters of the 1780s, and that his oaths, in several languages, made him liked is the Park Service\'s paraphrase. The model company was about 100 to 120 men.',
  'No opened source names the instrument the army paid farmers with, how often soldiers took food without paying, or any soldier who traded a blanket for food. The captions say "paper" and the choices are marked as game frames.',
  'About 700 to 720 Patriots of African descent were at Valley Forge (the Park Service, from a 2021 presentation by John U. Rees). In February the army consolidated Rhode Island\'s Black and Native soldiers into one company under Captain Thomas Arnold (the page\'s own words are "consolidated (or segregated)"), and the Valley Forge Muster Roll Project counts at least 115 Black soldiers from Rhode Island. The page gives no count for the Native men. The Park Service names Agrippa Hull (18, from Massachusetts, at camp in December and January) and others; none speaks here.',
  'Polly Cooper comes to the game as the Oneida Indian Nation tells her. The Nation\'s page opens the walk with "According to oral tradition" and gives no year. It says hundreds of bushels of white corn, and that after the war she refused payment, "stating that it was her duty to help friends in their time of need"; it also says she accepted a shawl and bonnet from Martha Washington. The American Battlefield Trust writes that "Historians have uncovered few details about her life in the archival record", says hundreds of baskets, and says that, according to oral tradition, some soldiers\' wives or even Martha Washington herself gave her a black shawl. The Nation says she walked hundreds of miles, and the Park Service\'s Oneida article says she "became a cook for Gen. Washington for the winter". The Nation\'s page names Chief Shenendoah; the Park Service and the Trust write Skenandoah.',
  'When the Oneida came is told four ways: the Nation\'s page says a bitter cold winter and gives no year; the Park Service\'s Valley Forge page says 15 May 1778 for a delegation of "close to fifty" (47 in one caption sentence); the Trust says Cooper\'s party left New York in April; the Park Service\'s Oneida article says the winter of 1777 to 1778. The Park Service quotes Washington: "The Oneidas and Tuscaroras have a particular claim to attention and kindness, for their perseverance and fidelity." About six Oneida are thought to have died at Barren Hill, and thirty-four of the fifty went home in mid-June because of "threats from the British and British American Indian Allies on their families and homes", as the page words it. This game shows no Oneida in the February camp.',
  'Native men also served in the army\'s own ranks. On 4 January Waldo was called to a soldier thought to be dying, who died before he arrived, and wrote "He was an Indian" and "an excellent Soldier". The Park Service names Black, Pequot and mixed-heritage men in Connecticut regiments. No source opened names the nation of the man Waldo wrote about.',
  'The wash and the nurse are composites. The Park Service names Jane Norton, a nurse, and Mary Geyer, a laundress of the 13th Pennsylvania, and says 250 to 400 women worked in the camp (the Trust: more than 400 women and children). The local people were mixed, and the Park Service names none.',
  'The weather on 23 and 25 February is in no opened source; the grey, damp morning is a guess. The storm of 27 February is in the Park Service February journal (rain, then snow, a clear sunset); the clear, dark night that follows is the game\'s. Colonel Angell calls the drowned wagons an accident of "the night before last", so they are not of the 27th, and nothing of them is shown.',
  'The ground. The Park Service landscape page and the Duportail plan were not read; the street plan, the farm, the creek, the sick hut and the distances are the game\'s. The card dates "Late February 1778" carry a placeholder date inside the week: no source dates the drill or the wash to a day.',
];

const NATION_SITES: SourceRef[] = [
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
];

const SOURCES: SourceRef[] = [
  NPS_HISTORY,
  ABT_ENCAMPMENT,
  ABT_WINTER,
  ABT_WALDO,
  NPS_DEC,
  NPS_JAN,
  NPS_FEB,
  NPS_FOOTWEAR,
  NPS_STEUBEN,
  NPS_WOMEN,
  NPS_PATRIOTS,
  NPS_INDIANS,
  NPS_ONEIDA,
  OIN_POLLY,
  ABT_POLLY,
  ...NATION_SITES,
];

export const M18: MissionDef = {
  schemaVersion: 3,
  id: 'a5-valley-forge',
  act: 5,
  order: 18,
  title: 'The Winter Camp',
  date: { start: '1778-02-23', end: '1778-02-28', label: 'February 23, 1778' },
  place: { name: PLACE, region: REGION, lat: 40.097, lon: -75.438 },
  role: PRIVATE,
  targetMinutes: [10, 13],
  map: {
    pack: 'set-07-delaware',
    terrain: 'set-07-delaware-m3',
    sizeMeters: [900, 1000],
    spawn: at(-190, 35, 90),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 7.5, weather: 'overcast', season: 'winter' },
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
      // No scripted event can cause this: alertness is 0, no enemy or hazard is placed and the
      // mission has no cold or hunger clock. The schema wants a fail and the outline lists death.
      id: 'fc-killed',
      when: { kind: 'playerDead' },
      outcome: 'o-fail-killed',
      message:
        'You died at Valley Forge. Nearly 2,000 men did that winter, most of them of disease and most in March to May.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The hut street, before the issue' },
    { id: 'cp-farm', label: 'The farm yard, before the choice' },
    { id: 'cp-parade', label: 'The march to the Grand Parade' },
    { id: 'cp-wash', label: 'The creek, before the wash' },
    { id: 'cp-night', label: 'The hut, before the night' },
  ],
  outcomes: [
    {
      id: 'o-pass-week',
      kind: 'pass',
      title: 'Through the Week',
      summary:
        'You got your mess through a week at Valley Forge. Nearly 2,000 men died in the camp that winter, most of them after this week, and the army marched out on 19 June.',
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Died at Valley Forge',
      summary:
        'You died at Valley Forge. Nearly 2,000 men did that winter, most of them of disease.',
    },
    {
      id: 'o-pass-desert',
      kind: 'pass',
      title: 'The Road Away',
      summary:
        'You left the camp in the night. Desertion is recorded in both directions, and no source used here says what became of you.',
      gradeCap: 'C',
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
      'What "historical" means at the farm and the drill. No source records what any one soldier offered a farmer for food or how he stood in the model company, so the option marked historical there, offering the army\'s paper and stepping into the front file, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
