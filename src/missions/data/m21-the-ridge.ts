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
 * M21, The Ridge (7 October 1780, Kings Mountain, South Carolina). Source of truth for the beats,
 * numbers and wording is docs/missions/m21-the-ridge.md; the dialogue ids below (d-form, d-climb ...)
 * are the script's ids, and the data notes and deviations are in its section 17. Rulings:
 * docs/decisions/0022 (the MD-21a rulings: the stricter Catawba note, WFAE's photo caption in the
 * History Notes only, the Loyalist segment as a same-stage rewind, four nodes, the what-if with no
 * grade, scripted casualties at 35 m or more and never counted as losses), 0020 (decisions 7 to 13),
 * 0021 (neutral wording where sources differ), 0023 (captions with `to`), 0012 (S-42, S-50).
 *
 * One map (set #9, the Kings Mountain crop, 880 x 680 m = 0.60 km2) and one same-stage segment,
 * `seg-crest` (a Loyalist militiaman on the crest from the wagons to the surrender), entered and left
 * with `switchRole`. The player is a Virginia militiaman of Campbell's column with a rifle and no
 * bayonet. Nobody here is a stage villain: the Loyalists are neighbours (the narrator never says
 * "Tories" in its own voice). No branch lets the player fire at a man who is giving up: from the
 * segment on the player's fire is locked, the firing at the surrender is an NPC act the player can
 * stop or witness, and the scripted harm to the crowd is at 35 m or more and never counts as
 * `losses`.
 *
 * Native people (Tier B, the Catawba note only). No Native actor, group or role exists, so no `camp`
 * is set: the note (`c-catawba`) is a narrator-only cutscene over landscape shots with two lines,
 * each carried by the Catawba Indian Nation's own page and attributed to it. No Native person
 * speaks, no Native word or self-name is printed, no line says what Catawba men did on the ridge,
 * and no text says that a nation reviewed anything. WFAE's photo caption is in the History Notes
 * limits only, quoted and labelled.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M21 would unlock after M20 (ADR 0014). It is listed in ./unreleased.ts
 * and covered by tests/unit/mission-data-m21.test.ts.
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
const cancelTimer = (name: string): Action => ({ do: 'cancelTimer', timer: name });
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
const wound = (target: string, count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state: 'wounded' }
    : { do: 'casualty', target, state: 'wounded', count };
const fall = (target: string, count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state: 'dead' }
    : { do: 'casualty', target, state: 'dead', count };
const assist = (actor: string): Action => ({ do: 'pair', kind: 'assist', actor, with: ['player'] });
const unpair = (actor: string): Action => ({ do: 'unpair', actor });
const card = (dateStart: string, label: string, name: string, region: string): CardDef => ({
  date: { start: dateStart, label },
  place: { name, region },
});

// ---------------------------------------------------------------------------
// Sources named on caption lines. The wording of each quotation was read on its page (MD-21a on
// 2026-12-08, and again at data lock on 2026-12-09 for the Trust's battle page, the Royalist letter,
// Encyclopedia.com, Campbell's narrative and Queen City News); the History Notes name what was not
// re-read.
// ---------------------------------------------------------------------------

const NPS_HANDBOOK: SourceRef = {
  title:
    'National Park Service, Kings Mountain National Military Park, South Carolina (Historical Handbook No. 22, 1955)',
  url: 'https://irma.nps.gov/DataStore/DownloadFile/466603',
};
const ABT_KM: SourceRef = {
  title: 'American Battlefield Trust, Kings Mountain Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/kings-mountain',
};
const ABT_HUNTING: SourceRef = {
  title: 'American Battlefield Trust, Hunting for Loyalists',
  url: 'https://www.battlefields.org/learn/articles/hunting-loyalists',
};
const ALLAIRE: SourceRef = {
  title: "Diary of Lt. Anthony Allaire, King's American Rangers (transcription)",
  url: 'https://tngenweb.org/revwar/kingsmountain/allaire1.html',
};
const CAMPBELL: SourceRef = {
  title: "Robert Campbell, Narrative of the Battle of King's Mountain (Teaching American History)",
  url: 'https://teachingamericanhistory.org/library/document/narrative-of-the-battle-of-kings-mountain/',
};
const ROYALIST: SourceRef = {
  title:
    "We were attacked (a Royalist officer's letter, January 1781; American Battlefield Trust primary source)",
  url: 'https://www.battlefields.org/learn/primary-sources/we-were-attacked',
};
const ENCYCLOPEDIA: SourceRef = {
  title:
    'Encyclopedia of the American Revolution: Library of Military History, Kings Mountain, South Carolina (Encyclopedia.com)',
  url: 'https://www.encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/kings-mountain-south-carolina',
};
const JAR_PRISONERS: SourceRef = {
  title:
    'Journal of the American Revolution, The Fruits of Victory: Loyalist Prisoners in the Aftermath of Kings Mountain (December 2021)',
  url: 'https://allthingsliberty.com/2021/12/the-fruits-of-victory-loyalist-prisoners-in-the-aftermath-of-kings-mountain/',
};
const QCN: SourceRef = {
  title:
    'Queen City News (FOX8), America 250: The African Americans who fought in the Battle of Kings Mountain',
  url: 'https://myfox8.com/news/south-carolina/america-250-the-african-americans-who-fought-in-the-battle-of-kings-mountain/amp/',
};
const CATAWBA: SourceRef = {
  title: "Catawba Indian Nation, About The Nation (the Nation's own page)",
  url: 'https://catawba.com/about-the-nation',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's formula, so no line sets durationMs. Every line a composite
// speaks (the sergeants, the neighbours, the Patriot rifleman and the prisoner) is invented, and the
// History Notes say so. Ferguson, de Peyster, Campbell, Shelby and Dr. Johnson speak nowhere: their
// words are the narrator's attributed quotations. The number of Native speakers is zero.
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
const toPlayer = (
  speaker: string,
  text: string,
  tone: Tone,
  extra: { delivery?: Delivery; attested?: SourceRef } = {},
): CaptionLine => l(speaker, text, tone, { ...extra, to: 'player' });

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    nar(
      'In September 1780 Major Patrick Ferguson sent word over the mountains. By a well-known account that the Park Service repeats, he would hang their leaders and lay their country waste if they did not stop opposing the Crown.',
      NPS_HANDBOOK,
    ),
    nar(
      'Volunteers gathered at Sycamore Shoals, crossed the Blue Ridge in snow and joined Carolina militia. By 6 October about 1,790 men were at the Cowpens.',
      NPS_HANDBOOK,
    ),
    nar(
      'More than 900 picked men rode on that night in a drizzling rain, with their gun locks wrapped in bags, blankets and hunting shirts.',
      NPS_HANDBOOK,
    ),
    nar(
      'The Park Service counts 1,104 men with Ferguson on Kings Mountain: about 100 Provincial soldiers and about 1,000 militia. Apart from Ferguson, it writes, every one of them was an American.',
      NPS_HANDBOOK,
    ),
    nar(
      "It is mid-afternoon on 7 October. You carry a rifle in Campbell's column of Virginians. You have no bayonet.",
    ),
  ],
  'd-form': [
    nar(
      "A mile from the ridge the horses are hitched and the men go in on foot, in two lines of two columns. Campbell's men take the south-east slope.",
      NPS_HANDBOOK,
    ),
    toPlayer('sgt', 'Strip the wrapping off your lock. It has rained since last night.', 'neutral'),
    toPlayer(
      'sgt',
      "Don't wait for the word of command. Let each one of you be your own officer and do the very best you can.",
      'determined',
      { attested: ABT_KM },
    ),
    toPlayer(
      'sgt',
      'Walk the line before we go up. The rear of the column first, then the head of our men. Then take your file at the foot of the slope.',
      'neutral',
    ),
  ],
  'd-line-w': [
    toPlayer(
      'mate-a',
      'All night on a horse and my knees are gone. My lock is still wrapped in my shirt, and I am afraid to unwrap it.',
      'exhausted',
    ),
    nar(
      'Some of the picked men lost their way in the dark and were rounded up by morning. The rest rode on to the ridge.',
    ),
  ],
  'd-line-e': [
    nar(
      "Campbell's Virginians are the right-centre column, on the south-east slope. The Park Service has Shelby on the left of centre, Winston, Sevier and McDowell on the right, and Chronicle, Cleveland and Williams on the left.",
      NPS_HANDBOOK,
    ),
    toPlayer(
      'sgt',
      'Good. Now to the foot of the slope, and take your file. When the first shot comes, you are your own officer.',
      'determined',
    ),
  ],
  'd-n1-climb': [
    toPlayer(
      'sgt',
      'Keep to the trees and the rocks. Pick your man before you fire.',
      'determined',
    ),
  ],
  'd-n1-hold': [
    toPlayer(
      'sgt',
      'Hold here, then. The column goes first. When the firing starts, come up behind it.',
      'neutral',
    ),
  ],
  'd-n1-hide': [
    toPlayer('sgt', 'Up! No man lies behind a rock while the others climb.', 'angry', {
      delivery: 'shout',
    }),
  ],
  'd-n1-hesitate': [toPlayer('sgt', 'Move, or I will move you.', 'angry')],
  'd-climb': [
    nar(
      "The Park Service says that about three o'clock Ferguson's pickets sound the alarm, and the first shot is the signal. Allaire, a Loyalist officer, puts the hour at about two.",
      ALLAIRE,
    ),
    toPlayer('sgt', 'Tree to rock! Keep out of the open!', 'determined', { delivery: 'shout' }),
    nar(
      "The Park Service says the Loyalists fired downhill and much of it flew over the climbers' heads.",
      NPS_HANDBOOK,
    ),
  ],
  'd-volley': [
    toPlayer('mate-a', 'They are shooting high. Keep climbing.', 'neutral'),
    toPlayer(
      'sgt',
      'Fire from behind a rock, then load there. A rifle takes a minute.',
      'determined',
    ),
  ],
  'd-charge': [
    nar(
      'Then the Provincials and the best of the Loyalist militia come down the slope with the bayonet. The riflemen have none.',
      NPS_HANDBOOK,
    ),
    toPlayer('sgt', 'Bayonets! Back to the trees!', 'afraid', { delivery: 'shout' }),
  ],
  'd-n2-fall': [
    nar(
      'The riflemen fall back, take cover behind trees and rocks and fire on the men who followed them. The Park Service handbook says they "rallied at the foot".',
      NPS_HANDBOOK,
    ),
    toPlayer('sgt', 'Now! Back up, from behind the rocks!', 'determined', { delivery: 'shout' }),
  ],
  'd-n2-stand': [
    nar(
      'Some men did stand. Robert Campbell\'s narrative says they "obstinately stood until some of them were thrust through the body" and were forced to retreat.',
      CAMPBELL,
    ),
    toPlayer('sgt', 'Back, all of you! They have steel and you have none!', 'afraid', {
      delivery: 'shout',
    }),
  ],
  'd-n2-press': [
    nar(
      'The handbook says the riflemen rallied at the foot of the slope. It does not say that any went forward into the bayonets.',
      NPS_HANDBOOK,
    ),
    toPlayer('sgt', 'Down, you fool! Back to the rocks!', 'angry', { delivery: 'shout' }),
  ],
  'd-n2-hesitate': [toPlayer('sgt', 'Down the slope! Now!', 'afraid', { delivery: 'shout' })],
  'd-rally': [
    nar(
      'Several times the Loyalists drive the climbers down with the bayonet, the Trust writes, and each time the riflemen return up the slope.',
      ABT_HUNTING,
    ),
    toPlayer('mate-a', 'They are running short of ridge. Keep low.', 'neutral'),
  ],
  'd-wounded': [
    toPlayer('mate-b', 'My leg! I cannot put weight on it.', 'pain'),
    l('player', 'Lean on me. We will find water for you.', 'determined', { to: 'mate-b' }),
  ],
  'd-wounded-safe': [
    toPlayer('mate-b', 'Leave me here and go back up. Tell them where I am.', 'exhausted'),
  ],
  'd-ring': [
    nar(
      'While Campbell and Shelby hold the south-western summit, the other columns close in along the northern and eastern slopes. The ring is shut.',
      NPS_HANDBOOK,
    ),
    nar(
      "The Loyalists are pushed along the crest toward their camp. The Park Service hears Ferguson's silver whistle above the shooting.",
      NPS_HANDBOOK,
    ),
  ],
  'd-loy-card': [
    nar(
      'You are a Loyalist militiaman. The Park Service writes that the Loyalists were American colonists who wanted to remain part of the British Empire, most of them from the Carolinas.',
      NPS_HANDBOOK,
    ),
    nar(
      'The day before, Ferguson wrote to Cornwallis that he had "taken a post where I do not think I can be forced by a stronger enemy than that against us."',
      NPS_HANDBOOK,
    ),
    toPlayer('loy-sgt', 'Keep your place by the wagons. They are all round us now.', 'afraid'),
    toPlayer(
      'loy-mate',
      'We have been firing downhill all afternoon. Too much of our shot goes over them.',
      'exhausted',
    ),
  ],
  'd-loy-wounded': [
    toPlayer('loy-mate', 'My arm. Help me to the spring on the north side.', 'pain'),
  ],
  'd-loy-spring': [
    toPlayer('loy-mate', 'Water. Thank you. There are others here.', 'exhausted'),
    nar(
      'The Park Service writes that the wounded of both sides are believed to have made their way to the two springs on the ridge.',
      NPS_HANDBOOK,
    ),
  ],
  'd-loy-fall': [
    nar(
      'Ferguson tries to break through the Patriot line near the north-east crest and is struck from his horse. The Park Service says by at least eight balls. Accounts differ on how he died.',
      NPS_HANDBOOK,
    ),
    nar(
      'Captain Abraham de Peyster takes command. A Loyalist officer\'s letter says he saw it was "impossible to form six men together" and thought it necessary to surrender "to save the lives of the brave men who were left".',
      ROYALIST,
    ),
  ],
  'd-n3-ground': [
    toPlayer('loy-sgt', 'Good. Keep your hands where they can be seen.', 'neutral'),
    nar(
      'Encyclopedia.com says the official report has the Loyalists laying down their arms, most of them loaded.',
      ENCYCLOPEDIA,
    ),
  ],
  'd-n3-wait': [
    toPlayer('loy-sgt', 'Ground your musket and stand still. Wait for the colonels.', 'neutral'),
  ],
  'd-n3-resist': [
    nar(
      'Encyclopedia.com writes that shots came from men who tried to fight on and white flags from men who tried to surrender.',
      ENCYCLOPEDIA,
    ),
    toPlayer('loy-sgt', 'Put it down! The flag is up! They will cut us all down!', 'afraid', {
      delivery: 'shout',
    }),
  ],
  'd-n3-hesitate': [
    toPlayer('loy-sgt', 'Put it down or stand clear!', 'afraid', { delivery: 'shout' }),
  ],
  'd-loy-fire': [
    nar(
      'Shots still come from the slope. The Park Service says order and quiet "were not immediately restored". Campbell\'s narrative says the firing "immediately ceased". The two do not agree.',
      NPS_HANDBOOK,
    ),
    toPlayer('loy-sgt', 'Stay together. Hold up your hands and keep them up.', 'afraid'),
  ],
  'd-back': [
    nar(
      'Ferguson is dead and the Loyalists are huddled round their wagons. A flag is up, but shots are still being fired into the crowd.',
      NPS_HANDBOOK,
    ),
    nar(
      "The Park Service gives two reasons: some men did not know a surrender had begun, and others fired to avenge Colonel Buford's men, killed at the Waxhaws on 29 May.",
      NPS_HANDBOOK,
    ),
  ],
  'd-n4-shield': [
    l('player', 'Stop firing! They have given up!', 'angry', { to: 'fire-pat', delivery: 'shout' }),
    toPlayer('sgt-cl', 'Back him up! Hold your fire! Hold your fire!', 'determined', {
      delivery: 'shout',
    }),
  ],
  'd-n4-watch': [toPlayer('sgt-cl', 'Hold, all of you. Hold! The colonels are coming.', 'neutral')],
  'd-n4-hesitate': [
    toPlayer('sgt-cl', 'Do something, or stand clear of the line of fire!', 'angry', {
      delivery: 'shout',
    }),
  ],
  'd-cease': [
    nar(
      'Encyclopedia.com writes that Shelby and Campbell stopped the firing only with great difficulty.',
      ENCYCLOPEDIA,
    ),
    nar('No page this game opened gives an agreed count of the men shot after the surrender.'),
  ],
  'd-protect': [
    toPlayer('prisoner', 'I have no musket. I yielded when the flag went up.', 'afraid'),
    l('player', 'Walk beside me and keep your hands up.', 'determined', { to: 'prisoner' }),
  ],
  'd-protect-safe': [
    toPlayer('sgt-cl', 'Put him with the rest. Well done.', 'neutral'),
    toPlayer('prisoner', 'I will remember this.', 'sad'),
  ],
  'd-field-open': [
    nar(
      'The firing is over. The Patriots stay on the battlefield that night, and Dr. Uzal Johnson, a Loyalist surgeon, tends the wounded of both sides.',
      NPS_HANDBOOK,
    ),
    toPlayer(
      'sgt-cl',
      'The prisoners grounded their arms in the clearing. Gather them up before dark, and mind the loads. Three piles.',
      'neutral',
    ),
  ],
  'd-arms-a': [
    nar(
      'The official report has the Loyalists laying down their arms, most of them loaded, Encyclopedia.com says. You unprime each piece before you lay it on the pile.',
      ENCYCLOPEDIA,
    ),
  ],
  'd-arms-b': [
    toPlayer(
      'sgt-cl',
      'Leave nothing in the grass. A stray musket makes trouble in the dark.',
      'neutral',
    ),
  ],
  'd-arms-c': [
    nar(
      "Robert Campbell's narrative counts 1,500 stands of arms taken on the field. The game shows a few piles, not that many.",
      CAMPBELL,
    ),
    toPlayer(
      'sgt-cl',
      'Dr. Johnson has more wounded than he has water. There is a spring on the north side. Take a kettle from the wagons and bring it to him.',
      'neutral',
    ),
  ],
  'd-water-spring': [
    nar(
      'You fill the kettle at the spring. The Park Service writes that the wounded of both sides are believed to have gone to the springs on the ridge.',
      NPS_HANDBOOK,
    ),
  ],
  'd-water-johnson': [
    nar(
      'Dr. Johnson takes the water and goes back to work. The Park Service has him tending Patriots and Loyalists alike. The game gives him no line.',
      NPS_HANDBOOK,
    ),
  ],
  'd-grave': [
    nar(
      "Ferguson was buried on the field. The Park Service marks the traditional place where he fell with a small marker, and the game's spot for it is a guess.",
      NPS_HANDBOOK,
    ),
  ],
  'd-end': [
    nar(
      'The fight lasted about an hour. The Park Service counts 28 Patriots killed and 62 wounded. The Trust counts 157 Loyalists killed, 163 wounded and 698 taken. Other sources differ.',
      ABT_KM,
    ),
    nar(
      'Dr. Uzal Johnson, a Loyalist surgeon, tended Patriots and Loyalists alike, and Ferguson was buried on the field.',
      NPS_HANDBOOK,
    ),
    nar(
      "The prisoners were marched north in the rain. At Bickerstaff's plantation a court of Patriot officers condemned some of them, and on 14 and 15 October nine were hanged.",
      JAR_PRISONERS,
    ),
    nar(
      "Sources count the condemned differently: 30 in the Park Service handbook, 32 in Campbell's narrative, 36 in the Journal of the American Revolution and 12 in Encyclopedia.com. The reasons are disputed too.",
      JAR_PRISONERS,
    ),
    nar(
      'Cornwallis fell back from Charlotte to Winnsboro. The Park Service says the defeat delayed his march north by almost three months.',
      NPS_HANDBOOK,
    ),
    nar(
      'A park ranger told Queen City News that as many as a dozen Black men may have fought here. The report says five have been identified, free men and enslaved men among them.',
      QCN,
    ),
  ],
  'd-catawba': [
    nar(
      'The Catawba Indian Nation says on its own website: "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence." The page does not name Kings Mountain.',
      CATAWBA,
    ),
    nar('The Catawba Indian Nation has its lands in York County, South Carolina, today.', CATAWBA),
  ],
  'd-stand': [
    l('fire-pat', "That is for Buford's men!", 'angry', { delivery: 'shout' }),
    nar(
      "You stand by. One researcher's web page prints a cry, \"Give them Buford's play\", and names no source for it. The cry you heard is the game's.",
    ),
    nar(
      "The Park Service says some men did not know a surrender had begun and others fired to avenge Buford's men. Whether it was confusion or revenge, the sources do not agree. The game does not show what followed.",
      NPS_HANDBOOK,
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles, segment, cards. Both roles are composite men (the column and the crest were bodies of
// men). 20 balls is a blockout value; the segment has `rounds: 0` so it is a scripted walk.
// ---------------------------------------------------------------------------

const REGION = 'South Carolina';
const HOUR_LABEL = 'October 7, 1780, mid-afternoon';

const RIFLEMAN: RoleDef = {
  title: "A Virginia militiaman of Campbell's column (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'hunting-shirt',
  loadout: ['long-rifle', 'powder-horn'],
  rounds: 20,
};

const LOYALIST: RoleDef = {
  title: 'A Loyalist militiaman (composite)',
  sex: 'male',
  side: 'loyalist',
  outfit: 'loyalist-militia',
  loadout: ['militia-musket', 'cartridge-box'],
  rounds: 0,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-crest',
    role: LOYALIST,
    card: card('1780-10-07', HOUR_LABEL, 'Kings Mountain ridge, the crest', REGION),
    spawn: at(138, -108, 234),
  },
];

// ---------------------------------------------------------------------------
// Map: set #9 Carolinas, one window of 880 x 680 m (0.598 km2). The ridge is 550 m long on a bearing
// of 54 degrees and is not folded. Every number is a blockout value.
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-start', 46, 72, 8),
  circle('z-foot', 32, 53, 12),
  circle('z-slope-low', 22, 39, 12),
  circle('z-slope-high', 12, 26, 12),
  { id: 'z-crest', shape: 'box', center: v(-4, 3), size: { x: 18, y: 4, z: 80 }, headingDeg: 54 },
  circle('z-spring-2', 45, 19, 8),
  circle('z-ne-view', 113, -32, 12),
  circle('z-clearing-edge', 178, -86, 18),
  circle('z-guard', 188, -73, 12),
  circle('z-camp', 174, -126, 40),
  circle('z-clearing', 182, -132, 32),
  circle('z-spring-1', 117, -120, 8),
  // Added beats (2026-12-17). Blockout values (G).
  circle('z-line-w', -4, 121, 12),
  circle('z-line-e', 101, 45, 12),
  circle('z-arms-a', 170, -118, 8),
  circle('z-arms-b', 196, -142, 8),
  circle('z-arms-c', 158, -152, 8),
  circle('z-johnson', 190, -90, 8),
  circle('z-fall', 158, -132, 8),
];

const markers: MarkerDef[] = [
  marker('m-foot', 'The foot of the slope', 'z-foot'),
  marker('m-rocks', 'The rock band', v(12, 26)),
  marker('m-charge-stop', 'Where the bayonets stop', v(19, 35), false),
  { ...marker('m-mate-b', 'The wounded neighbour', v(30, 25)), side: 'friend' },
  marker('m-spring-2', 'The spring', 'z-spring-2'),
  marker('m-ne-view', 'The view of the camp', 'z-ne-view'),
  marker('m-edge', 'The edge of the clearing', 'z-clearing-edge'),
  { ...marker('m-prisoner', 'A man who has given himself up', v(183, -96)), side: 'foe' },
  { ...marker('m-guard', 'The guard', 'z-guard'), side: 'foe' },
  marker('m-clearing', 'The clearing', 'z-clearing', false),
  marker('m-spring-1', 'The spring on the north side', 'z-spring-1'),
  { ...marker('m-loy-mate', 'The wounded neighbour', v(141, -112)), side: 'foe' },
  marker('m-ferguson-fall', 'Where Ferguson fell', v(158, -132), false),
  marker('m-flag', 'The flag', v(178, -124)),
  // Added beats (2026-12-17).
  marker('m-line-w', 'The rear of the column', 'z-line-w'),
  marker('m-line-e', "The head of Campbell's men", 'z-line-e'),
  marker('m-arms-a', 'The grounded arms', 'z-arms-a'),
  marker('m-arms-b', 'More grounded arms', 'z-arms-b'),
  marker('m-arms-c', 'The last pile of arms', 'z-arms-c'),
  marker('m-surgeon', 'Dr. Johnson, the surgeon', 'z-johnson'),
  marker('m-grave', 'Where Ferguson fell', 'z-fall'),
];

const paths: PathDef[] = [
  // The column falls back from the bayonets.
  path('p-fall', [v(12, 26), v(22, 39), v(32, 53), v(36, 62)]),
  // The Provincials go back up.
  path('p-prov-back', [v(19, 35), v(8, 18), v(-4, 3)]),
  // The Loyalists are pushed along the crest toward their camp.
  path('p-loy-ne', [v(-4, 3), v(60, -35), v(120, -85), v(166, -120)]),
  // Ferguson's break-out.
  path('p-ferguson', [v(179, -128), v(168, -140), v(158, -132)]),
  // Patriots climbing in the segment.
  path('p-seg-climb', [v(146, -63), v(155, -90), v(168, -118)]),
  // The colonels come to stop the firing.
  path('p-campbell', [v(206, -82), v(194, -102), v(186, -112)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Nobody here is Native, so no `camp` is
// set. Everyone named is essential: only a scripted `casualty` can wound or kill them, and none of
// those count toward `losses`. Actors that belong to a later beat start hidden and come in with
// `spawnActor` (E-21b); `sgt-cl` is the sergeant again at the clearing, since an actor spawns at
// one fixed place and the two places are 150 m apart.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'sgt',
    name: "A sergeant of Campbell's column",
    character: 'militia-man',
    side: 'patriot',
    spawn: at(48, 61, 324),
    behavior: 'idle',
    essential: true,
    npc: { troop: 'rifle' },
  },
  {
    id: 'mate-a',
    name: 'A neighbour of your company',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(31, 64, 324),
    behavior: 'skirmish:z-slope-low',
    essential: true,
  },
  {
    // A neighbour hit by a ball from the crest; not a real man.
    id: 'mate-b',
    name: 'A wounded neighbour',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(30, 25, 324),
    behavior: 'skirmish:z-slope-high',
    essential: true,
  },
  {
    id: 'sgt-cl',
    name: "A sergeant of Campbell's column",
    character: 'militia-man',
    side: 'patriot',
    spawn: at(150, -60, 54),
    behavior: 'idle',
    essential: true,
    initial: false,
    npc: { troop: 'rifle' },
  },
  {
    id: 'loy-sgt',
    name: 'A sergeant of the Loyalist militia',
    character: 'loyalist-militia',
    side: 'loyalist',
    spawn: at(135, -103, 234),
    behavior: 'idle',
    essential: true,
    initial: false,
    npc: { troop: 'militia' },
  },
  {
    id: 'loy-mate',
    name: 'A Loyalist neighbour',
    character: 'loyalist-militia',
    side: 'loyalist',
    spawn: at(141, -112, 234),
    behavior: 'line-hold',
    essential: true,
    initial: false,
  },
  {
    // Composite and invented: the man who calls for revenge in the what-if, and the man the player
    // calls to in `shield`. The cry is the game's.
    id: 'fire-pat',
    name: 'A Patriot rifleman at the edge of the crowd',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(175, -65, 54),
    behavior: 'idle',
    essential: true,
    initial: false,
  },
  {
    id: 'prisoner',
    name: 'A Loyalist who has given himself up',
    character: 'loyalist-militia',
    side: 'loyalist',
    spawn: at(183, -96, 90),
    behavior: 'idle',
    essential: true,
    initial: false,
    npc: { troop: 'unarmed' },
  },
  {
    // The only non-American on the field (Park Service). No speaking part. A silver whistle and a
    // white charger. He is not shown shooting anyone and no shooter is named.
    id: 'ferguson',
    name: 'Maj. Patrick Ferguson',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(179, -128, 234),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'ferguson-patrick',
    mount: 'horse-officer',
    initial: false,
  },
  {
    id: 'de-peyster',
    name: 'Capt. Abraham de Peyster',
    character: 'redcoat-officer',
    side: 'loyalist',
    spawn: at(178, -124, 234),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'de-peyster-abraham',
    initial: false,
  },
  {
    // No likeness survives; no face is claimed. No speaking part.
    id: 'campbell',
    name: 'Col. William Campbell',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(206, -82, 234),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'campbell-william',
    initial: false,
  },
  {
    id: 'shelby',
    name: 'Col. Isaac Shelby',
    character: 'militia-man',
    side: 'patriot',
    spawn: at(210, -93, 234),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'shelby-isaac',
    initial: false,
  },
  {
    // The Park Service says he tended Patriots and Loyalists alike; the place and hour are the
    // game's. No speaking part.
    id: 'johnson',
    name: 'Dr. Uzal Johnson, a Loyalist surgeon',
    character: 'civilian-artisan',
    side: 'loyalist',
    spawn: at(188, -87, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'johnson-uzal',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 45 for the Loyalist militia, 1 in 10 for the
// Provincials and 1 in 30 for the Patriots; the History Notes say so. Dress at Kings Mountain is not
// in any page opened, so the first art pass is plain.
// ---------------------------------------------------------------------------

const groups: GroupDef[] = [
  {
    id: 'g-va-col',
    side: 'patriot',
    unit: "Campbell's Virginians (14 shown of about 400)",
    character: 'militia-man',
    loadout: ['long-rifle', 'powder-horn'],
    count: 14,
    formation: 'skirmish',
    spawn: at(34, 81, 324),
    behavior: 'skirmish:z-slope-low',
    npc: { troop: 'rifle', fireAt: 110, breakAt: 0.6 },
  },
  {
    id: 'g-loy-crest',
    side: 'loyalist',
    unit: 'The Loyalist militia on the crest (20 shown of about 800 to 1,000)',
    character: 'loyalist-militia',
    loadout: ['militia-musket', 'cartridge-box'],
    count: 20,
    formation: 'line',
    spawn: at(-4, 3, 144),
    behavior: 'line-hold',
    npc: { troop: 'militia', fireAt: 90, breakAt: 0.35 },
  },
  {
    id: 'g-provincials',
    side: 'loyalist',
    unit: 'The Provincials (10 shown of about 100)',
    character: 'loyalist-provincial',
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
    count: 10,
    formation: 'line',
    spawn: at(1, 9, 144),
    behavior: 'line-hold',
    npc: { troop: 'regular', fireAt: 60, breakAt: 0.4 },
  },
  {
    id: 'g-pat-ring',
    side: 'patriot',
    unit: 'The other Patriot columns (16 shown)',
    character: 'militia-man',
    loadout: ['long-rifle'],
    count: 16,
    formation: 'skirmish',
    spawn: at(169, -48, 324),
    behavior: 'skirmish:z-camp',
    initial: false,
    npc: { troop: 'rifle', fireAt: 110 },
  },
  {
    id: 'g-seg-loy',
    side: 'loyalist',
    unit: 'Your company in the segment (14 shown)',
    character: 'loyalist-militia',
    loadout: ['militia-musket', 'cartridge-box'],
    count: 14,
    formation: 'line',
    spawn: at(138, -108, 234),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'militia', fireAt: 90 },
  },
  {
    id: 'g-seg-pat',
    side: 'patriot',
    unit: 'The Patriots climbing in the segment (16 shown)',
    character: 'militia-man',
    loadout: ['long-rifle'],
    count: 16,
    formation: 'skirmish',
    spawn: at(146, -63, 54),
    behavior: 'column-march:p-seg-climb',
    initial: false,
  },
  {
    id: 'g-prisoners',
    side: 'loyalist',
    unit: 'Loyalists who have given themselves up (14 shown)',
    character: 'loyalist-militia',
    characters: ['loyalist-militia', 'loyalist-militia', 'loyalist-provincial'],
    count: 14,
    formation: 'crowd',
    spawn: at(180, -112, 90),
    behavior: 'crowd:z-clearing',
    initial: false,
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-pat-ne',
    side: 'patriot',
    unit: "Patriot men at the clearing's south edge (6 shown)",
    character: 'militia-man',
    loadout: ['long-rifle'],
    count: 6,
    formation: 'crowd',
    spawn: at(160, -60, 54),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'rifle' },
  },
  {
    id: 'g-guard',
    side: 'patriot',
    unit: 'The guard (4 shown)',
    character: 'militia-man',
    loadout: ['long-rifle'],
    count: 4,
    formation: 'line',
    spawn: at(188, -73, 54),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'rifle' },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions. Dialogue for each cutscene runs inside its
// shots (tested). No figure is held on any shot of `c-end`, `c-catawba` or `c-stand`.
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(60, 4, 110), p3(40, 2, 70), 4),
  shot(p3(70, 5, 130), p3(30, 3, 60), 24, p3(55, 5, 95)),
  shot(p3(36, 2, 60), p3(32, 1.5, 54), 9),
  shot(p3(-220, 30, 120), p3(180, 10, -120), 13),
  shot(p3(70, 3, 100), p3(50, 2, 78), 10),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [{ at: 0, sound: 'snd-woods-drip' }],
  },
  {
    // The ridge at dusk under cloud: prisoners under guard far off, a surgeon bending over a seated
    // man, wagons, a white cloth on the ground, the march north in rain. No face is held.
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      shot(p3(110, 8, -40), p3(180, 2, -110), 16, p3(140, 10, -60)),
      shot(p3(200, 3, -70), p3(188, 1, -87), 16),
      shot(p3(160, 5, -150), p3(176, 1, -128), 16),
      shot(p3(260, 6, -140), p3(400, 2, -300), 16),
    ],
  },
  {
    // Landscape only: no figure held, no mural or photograph reproduced, no costume or ornament for
    // any Native person.
    id: 'c-catawba',
    dialogue: 'd-catawba',
    shots: [shot(p3(-60, 8, 60), p3(-4, 3, 3), 17), shot(p3(60, 2, 20), p3(80, 1, -10), 7)],
  },
  {
    // The what-if: a long view across the clearing at 40 m or more, smoke on the ground, small
    // figures with their backs turned. Never a close view, no wound shown.
    id: 'c-stand',
    dialogue: 'd-stand',
    shots: [
      shot(p3(130, 6, -50), p3(182, 1, -130), 14),
      shot(p3(120, 8, -60), p3(185, 1, -120), 14),
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): five primary, three optional. Objectives are read only while active.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-line',
    text: "Walk the column's line: the rear first, then the head of Campbell's men",
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-line-w',
    completeWhen: flag('line-done'),
  },
  {
    id: 'o-place',
    text: 'Take your place on the slope',
    kind: 'primary',
    marker: 'm-rocks',
    completeWhen: inZone('z-slope-high'),
  },
  {
    id: 'o-assault',
    text: 'Rally and go back up the slope',
    kind: 'primary',
    marker: 'm-rocks',
    completeWhen: all(flag('rally-called'), inZone('z-slope-high')),
  },
  {
    id: 'o-ring',
    text: 'Follow the line along the slope',
    kind: 'primary',
    marker: 'm-ne-view',
    completeWhen: inZone('z-ne-view'),
  },
  {
    id: 'o-crest',
    text: 'Keep your place on the crest',
    kind: 'primary',
    marker: 'm-flag',
    completeWhen: flag('flag-up'),
  },
  {
    id: 'o-surrender',
    text: 'Reach the surrender at the clearing',
    kind: 'primary',
    marker: 'm-edge',
    completeWhen: flag('ceased'),
  },
  {
    id: 'o-arms',
    text: "Gather the Loyalists' grounded arms in the clearing",
    kind: 'primary',
    marker: 'm-arms-a',
    completeWhen: flag('arms-done'),
  },
  {
    id: 'o-water',
    text: "Bring water from the spring to the surgeon's wounded",
    kind: 'primary',
    marker: 'm-spring-1',
    completeWhen: flag('water-done'),
  },
  {
    id: 'o-grave',
    text: 'Walk to the place where Ferguson fell',
    kind: 'primary',
    marker: 'm-grave',
    completeWhen: flag('field-done'),
  },
  {
    id: 'o-neighbour',
    text: 'Help a wounded neighbour to the spring',
    kind: 'optional',
    marker: 'm-mate-b',
    completeWhen: flag('neighbour-helped'),
  },
  {
    id: 'o-loy-neighbour',
    text: 'Help a wounded neighbour to the spring',
    kind: 'optional',
    marker: 'm-loy-mate',
    completeWhen: flag('loy-neighbour-helped'),
  },
  {
    id: 'o-protect',
    text: 'Take a man who has given himself up to the guard',
    kind: 'optional',
    marker: 'm-prisoner',
    completeWhen: flag('protect-helped'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. Every node is a game frame: no source records one man choosing. The what-if option ends the
// mission in a cutscene and carries no grade. Nothing here changes M22. Every other option and
// hesitate result ends with the node's `done` flag; N1 to N3 also start the timer that moves the
// beat on after the card closes.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-approach',
    prompt: 'The column forms at the foot of the slope. What do you do?',
    speaker: 'sgt',
    options: [
      {
        id: 'climb',
        label: "Climb with Campbell's column",
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You climbed with Campbell's column.",
        do: [
          say('d-n1-climb'),
          setFlag('climbed'),
          setFlag('n1-done'),
          show('m-rocks'),
          startTimer('t-first', 5),
        ],
      },
      {
        id: 'hold',
        label: 'Hold at the foot until the column is up',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You held at the foot until the column was up.',
        do: [
          say('d-n1-hold'),
          setFlag('held'),
          setFlag('n1-done'),
          show('m-rocks'),
          startTimer('t-first', 12),
        ],
      },
      {
        id: 'hide',
        label: 'Take cover behind a rock and stay there',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You took cover behind a rock and were sent up the slope.',
        do: [say('d-n1-hide'), setFlag('n1-done'), show('m-rocks'), startTimer('t-first', 8)],
      },
    ],
    hesitate: {
      summary: 'You froze at the foot, and the sergeant sent you up.',
      gradeWeight: -0.25,
      do: [
        say('d-n1-hesitate'),
        setFlag('held'),
        setFlag('n1-done'),
        show('m-rocks'),
        startTimer('t-first', 12),
      ],
    },
  },
  {
    id: 'n-charge',
    prompt: 'The Provincials are coming down the slope with the bayonet. What do you do?',
    speaker: 'sgt',
    options: [
      {
        id: 'fall',
        label: 'Fall back with the charge, then return from cover',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You fell back with the charge and returned from cover.',
        do: [
          say('d-n2-fall'),
          setFlag('fell-back'),
          setFlag('n2-done'),
          behave('g-va-col', 'retreat:p-fall'),
          show('m-foot'),
          startTimer('t-prov-back', 13),
        ],
      },
      {
        id: 'stand',
        label: 'Fire from where you stand',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You fired from where you stood and were called back.',
        do: [
          say('d-n2-stand'),
          setFlag('stood'),
          setFlag('n2-done'),
          startTimer('t-prov-back', 14),
        ],
      },
      {
        id: 'press',
        label: 'Press forward into the bayonets',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You pressed forward into the bayonets and were called back.',
        do: [say('d-n2-press'), setFlag('n2-done'), startTimer('t-prov-back', 11)],
      },
    ],
    hesitate: {
      summary: 'You froze while the bayonets came down the slope.',
      gradeWeight: -0.25,
      do: [
        say('d-n2-hesitate'),
        setFlag('stood'),
        setFlag('n2-done'),
        startTimer('t-prov-back', 10),
      ],
    },
  },
  {
    id: 'n-surrender-l',
    prompt: 'Ferguson is down and de Peyster has called for quarters. What do you do?',
    speaker: 'loy-sgt',
    options: [
      {
        id: 'ground',
        label: 'Lay your musket down and raise your hands',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You laid down your musket and raised your hands.',
        do: [
          say('d-n3-ground'),
          setFlag('grounded'),
          setFlag('n3-done'),
          setFlag('flag-up'),
          startTimer('t-loy-fire', 11),
        ],
      },
      {
        id: 'wait',
        label: 'Keep your place by the wagons and wait for the colonels',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You kept your place by the wagons and waited for the colonels.',
        do: [say('d-n3-wait'), setFlag('n3-done'), setFlag('flag-up'), startTimer('t-loy-fire', 4)],
      },
      {
        id: 'resist',
        label: 'Stay with the men who are still firing',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You stayed with the men who were still firing, and were told to put it down.',
        do: [
          say('d-n3-resist'),
          setFlag('n3-done'),
          setFlag('flag-up'),
          startTimer('t-loy-fire', 12),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze until the sergeant told you to put it down or stand clear.',
      gradeWeight: -0.25,
      do: [
        say('d-n3-hesitate'),
        setFlag('n3-done'),
        setFlag('flag-up'),
        startTimer('t-loy-fire', 4),
      ],
    },
  },
  {
    id: 'n-prisoners',
    prompt:
      'Shots are still coming from the slope into the crowd round the wagons. What do you do?',
    speaker: 'sgt-cl',
    options: [
      {
        // Scripted harm at 35 m or more, never counted as losses. That the firing ends six seconds
        // after the player steps in is a design consequence, not a sourced one.
        id: 'shield',
        label: 'Step between the prisoners and the fire',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You stepped between the prisoners and the fire.',
        do: [
          say('d-n4-shield'),
          setFlag('shielded'),
          setFlag('n4-done'),
          wound('g-prisoners', 2),
          startTimer('t-cease', 6),
        ],
      },
      {
        id: 'watch',
        label: 'Hold your fire and stand by',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You held your fire and stood by.',
        do: [
          say('d-n4-watch'),
          setFlag('watched'),
          setFlag('n4-done'),
          fall('g-prisoners', 2),
          wound('g-prisoners', 4),
          startTimer('t-cease', 12),
        ],
      },
      {
        // The what-if: the sources do not say which it was, confusion or revenge, and the game does
        // not show what followed. No grade.
        id: 'stand',
        label: 'Stand by while a comrade calls for revenge',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You stood by while a comrade called for revenge.',
        do: [cutscene('c-stand'), end('o-wi-stand')],
      },
    ],
    hesitate: {
      summary: 'You froze until the sergeant told you to do something or stand clear.',
      gradeWeight: -0.25,
      do: [
        say('d-n4-hesitate'),
        setFlag('watched'),
        setFlag('n4-done'),
        fall('g-prisoners', 2),
        wound('g-prisoners', 4),
        startTimer('t-cease', 12),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card or role switch is a hold, so the actions
// after it wait for it to end. Alertness (ADR 0020 decision 7): 2 at the start, 3 from the first
// shot to the segment, 2 from the segment to the end of the firing (no ball is live in the segment
// or at the surrender), 1 after. The player's fire is locked from the segment on and stays locked
// at the clearing, so no branch can put a shot into a man who is giving up.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  // --- Beat 1: the foot of the slope and the climb ---
  {
    id: 'tr-start',
    when: objective('o-line', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(2),
      env(1, 14.5),
      sound('snd-woods-drip'),
      say('d-form'),
    ],
  },
  {
    id: 'tr-line-w',
    when: all(objective('o-line', 'active'), inZone('z-line-w')),
    do: [say('d-line-w'), hide('m-line-w'), show('m-line-e'), setFlag('line-w')],
  },
  {
    id: 'tr-line-e',
    when: all(flag('line-w'), inZone('z-line-e')),
    do: [
      say('d-line-e'),
      hide('m-line-e'),
      setFlag('line-done'),
      objectiveOn('o-place'),
      show('m-foot'),
    ],
  },
  {
    id: 'tr-n1',
    when: all(done('d-form'), flag('line-done'), inZone('z-foot')),
    do: [startChoice('n-approach')],
  },
  {
    id: 'tr-first',
    when: timer('t-first'),
    do: [
      checkpoint('cp-first'),
      env(3, 15),
      alertness(3),
      sound('snd-rifle-crack'),
      sound('snd-volley-ragged', 'z-crest'),
      show('m-rocks'),
      say('d-climb'),
      startTimer('t-volley', 21),
      startTimer('t-charge-fb', 75),
    ],
  },
  { id: 'tr-volley', when: timer('t-volley'), do: [say('d-volley')] },
  // --- Beat 2: the bayonet charge, the rally and the ring ---
  {
    // The charge comes when the player reaches the rock band or 75 s after the first shot, so a
    // fast player never waits long and a slow one is carried along.
    id: 'tr-charge',
    when: all(timer('t-first'), any(objective('o-place', 'complete'), timer('t-charge-fb'))),
    do: [
      behave('g-provincials', 'charge-bayonet:m-charge-stop'),
      sound('snd-bayonet-rock'),
      sound('snd-yell-climb'),
      cancelTimer('t-charge-fb'),
      say('d-charge'),
    ],
  },
  { id: 'tr-n2', when: done('d-charge'), do: [startChoice('n-charge')] },
  {
    id: 'tr-rally',
    when: timer('t-prov-back'),
    do: [
      checkpoint('cp-rally'),
      setFlag('rally-called'),
      env(3, 15.3),
      behave('g-provincials', 'retreat:p-prov-back'),
      behave('g-va-col', 'skirmish:z-slope-high'),
      sound('snd-whistle-silver'),
      objectiveOn('o-assault'),
      show('m-rocks'),
      say('d-rally'),
      startTimer('t-wound', 20),
      startTimer('t-ring', 60),
    ],
  },
  {
    id: 'tr-wound',
    when: timer('t-wound'),
    do: [wound('mate-b'), objectiveOn('o-neighbour'), show('m-mate-b'), say('d-wounded')],
  },
  {
    id: 'tr-neighbour-carry',
    when: interact('mate-b'),
    do: [
      setFlag('neighbour-carry'),
      assist('mate-b'),
      { do: 'hideMarker', marker: 'm-mate-b' },
      show('m-spring-2'),
    ],
  },
  {
    id: 'tr-wound-safe',
    when: all(flag('neighbour-carry'), inZone('z-spring-2', 'mate-b')),
    do: [unpair('mate-b'), setFlag('neighbour-helped'), say('d-wounded-safe')],
  },
  {
    id: 'tr-ring',
    when: all(timer('t-ring'), any(not(flag('neighbour-carry')), flag('neighbour-helped'))),
    do: [
      objectiveOn('o-ring'),
      spawn('g-pat-ring'),
      behave('g-loy-crest', 'retreat:p-loy-ne'),
      behave('g-va-col', 'skirmish:z-ne-view'),
      sound('snd-whistle-silver'),
      show('m-ne-view'),
      say('d-ring'),
    ],
  },
  // --- The Loyalist crest (a same-stage segment) ---
  {
    id: 'tr-seg',
    when: all(objective('o-ring', 'complete'), done('d-ring')),
    do: [
      despawn('g-va-col'),
      despawn('g-loy-crest'),
      despawn('g-provincials'),
      despawn('g-pat-ring'),
      despawnActor('sgt'),
      despawnActor('mate-a'),
      despawnActor('mate-b'),
      spawn('g-seg-loy'),
      spawn('g-seg-pat'),
      spawnActor('loy-sgt'),
      spawnActor('loy-mate'),
      spawnActor('ferguson'),
      spawnActor('de-peyster'),
      alertness(2),
      { do: 'weaponLock', fire: true },
      env(2, 15.4),
      checkpoint('cp-seg'),
      objectiveOn('o-crest'),
      startTimer('t-loy-wound', 31),
      startTimer('t-loy-fall', 38),
      { do: 'switchRole', segment: 'seg-crest', freeze: true },
      say('d-loy-card'),
    ],
  },
  {
    id: 'tr-loy-wound',
    when: timer('t-loy-wound'),
    do: [
      wound('loy-mate'),
      objectiveOn('o-loy-neighbour'),
      show('m-loy-mate'),
      say('d-loy-wounded'),
    ],
  },
  {
    id: 'tr-loy-carry',
    when: interact('loy-mate'),
    do: [
      setFlag('loy-carry'),
      assist('loy-mate'),
      { do: 'hideMarker', marker: 'm-loy-mate' },
      show('m-spring-1'),
    ],
  },
  {
    id: 'tr-loy-spring-ok',
    when: all(flag('loy-carry'), inZone('z-spring-1', 'loy-mate')),
    do: [unpair('loy-mate'), setFlag('loy-neighbour-helped'), say('d-loy-spring')],
  },
  {
    id: 'tr-loy-fall',
    when: all(
      timer('t-loy-fall'),
      done('d-loy-card'),
      any(not(flag('loy-carry')), flag('loy-neighbour-helped')),
    ),
    do: [
      env(3, 15.6),
      sound('snd-whistle-silver'),
      behave('ferguson', 'ride:p-ferguson'),
      fall('ferguson'),
      show('m-ferguson-fall'),
      say('d-loy-fall'),
    ],
  },
  {
    id: 'tr-n3',
    when: done('d-loy-fall'),
    do: [show('m-flag'), startChoice('n-surrender-l')],
  },
  {
    id: 'tr-loy-fire',
    when: timer('t-loy-fire'),
    do: [
      fall('g-seg-loy', 1),
      wound('g-seg-loy', 3),
      sound('snd-volley-ragged'),
      sound('snd-shot-distant'),
      say('d-loy-fire'),
    ],
  },
  // --- Beat 3: the clearing ---
  {
    id: 'tr-back',
    when: done('d-loy-fire'),
    do: [
      despawn('g-seg-loy'),
      despawn('g-seg-pat'),
      despawnActor('loy-sgt'),
      despawnActor('loy-mate'),
      despawnActor('ferguson'),
      despawnActor('de-peyster'),
      spawn('g-prisoners'),
      spawn('g-pat-ne'),
      spawn('g-guard'),
      spawnActor('sgt-cl'),
      spawnActor('fire-pat'),
      spawnActor('prisoner'),
      spawnActor('campbell'),
      spawnActor('shelby'),
      spawnActor('johnson'),
      env(3, 15.8),
      checkpoint('cp-back'),
      behave('fire-pat', 'scripted'),
      objectiveOn('o-surrender'),
      { do: 'switchRole', segment: 'main' },
      sound('snd-shot-distant', 'z-clearing'),
      say('d-back'),
    ],
  },
  {
    id: 'tr-back-done',
    when: done('d-back'),
    do: [setFlag('back-done'), show('m-edge')],
  },
  {
    id: 'tr-n4',
    when: all(flag('back-done'), inZone('z-clearing-edge')),
    do: [startChoice('n-prisoners')],
  },
  {
    id: 'tr-cease',
    when: timer('t-cease'),
    do: [
      setFlag('ceased'),
      alertness(1),
      behave('campbell', 'goto:m-clearing'),
      behave('shelby', 'goto:m-clearing'),
      say('d-cease'),
    ],
  },
  {
    id: 'tr-protect',
    when: done('d-cease'),
    do: [
      wound('prisoner'),
      objectiveOn('o-protect'),
      show('m-prisoner'),
      say('d-protect'),
      startTimer('t-end', 45),
    ],
  },
  {
    id: 'tr-protect-carry',
    when: all(done('d-protect'), interact('prisoner')),
    do: [
      setFlag('protect-carry'),
      assist('prisoner'),
      { do: 'hideMarker', marker: 'm-prisoner' },
      show('m-guard'),
    ],
  },
  {
    id: 'tr-protect-safe',
    when: all(flag('protect-carry'), inZone('z-guard', 'prisoner')),
    do: [unpair('prisoner'), setFlag('protect-helped'), say('d-protect-safe')],
  },
  // --- The close and the Catawba note ---
  // --- The evening on the field (added 2026-12-17): the arms, the water, the place Ferguson fell ---
  {
    id: 'tr-field',
    when: all(done('d-protect'), any(timer('t-end'), done('d-protect-safe'))),
    do: [setFlag('protect-over'), objectiveOn('o-arms'), say('d-field-open')],
  },
  {
    id: 'tr-arms-a',
    when: all(objective('o-arms', 'active'), inZone('z-arms-a')),
    do: [say('d-arms-a'), hide('m-arms-a'), show('m-arms-b'), setFlag('arms-a')],
  },
  {
    id: 'tr-arms-b',
    when: all(flag('arms-a'), inZone('z-arms-b')),
    do: [say('d-arms-b'), hide('m-arms-b'), show('m-arms-c'), setFlag('arms-b')],
  },
  {
    id: 'tr-arms-c',
    when: all(flag('arms-b'), inZone('z-arms-c')),
    do: [say('d-arms-c'), hide('m-arms-c'), setFlag('arms-done'), objectiveOn('o-water')],
  },
  {
    id: 'tr-water-spring',
    when: all(objective('o-water', 'active'), inZone('z-spring-1')),
    do: [say('d-water-spring'), hide('m-spring-1'), show('m-surgeon'), setFlag('water-spring')],
  },
  {
    id: 'tr-water-johnson',
    when: all(flag('water-spring'), inZone('z-johnson')),
    do: [say('d-water-johnson'), hide('m-surgeon'), setFlag('water-done'), objectiveOn('o-grave')],
  },
  {
    id: 'tr-grave',
    when: all(objective('o-grave', 'active'), inZone('z-fall')),
    do: [say('d-grave'), setFlag('field-done')],
  },
  {
    id: 'tr-end',
    when: flag('field-done'),
    do: [env(4, 17.3), cutscene('c-end')],
  },
  { id: 'tr-catawba', when: done('d-end'), do: [cutscene('c-catawba')] },
  { id: 'tr-finish', when: done('d-catawba'), do: [end('o-pass-ridge')] },
];

// ---------------------------------------------------------------------------
// History Notes (script 10). `whatHappened` plus `dramatized` stay within the 200-word card cap,
// with the honest limits in their own block. Every figure is given with the source that gives it, and
// none of the contested figures is printed as a single fact. No nation reviewed this mission, and no
// text here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'On 7 October 1780 more than 900 Patriot militiamen from Virginia, the Carolinas and the mountain settlements climbed Kings Mountain in South Carolina. Major Patrick Ferguson held the ridge with about 1,100 Loyalists, and apart from him every man on it was an American. The Loyalists drove the climbers down with the bayonet more than once, and each time the riflemen came back from behind trees and rocks. Ferguson was killed trying to break out, and Captain Abraham de Peyster surrendered. Some Patriots kept firing on the surrendering men. About 700 Loyalists were taken, and Patriot officers hanged nine of them. The Catawba Indian Nation, whose own page says the Catawba fought with the Patriots, has its lands in York County, South Carolina, today.';

const DRAMATIZED: string[] = [
  'The rifleman, the sergeant, his neighbours, the Loyalist militiaman and the hurt and surrendering men are invented, and so are their lines.',
  "Ferguson, de Peyster, Campbell and Shelby say nothing in play. The cry in the what-if is the game's, and no source says anyone stepped between the prisoners and the fire.",
  "No Native person appears on the ridge. The map's distances and the springs' places are guesses.",
];

const LIMITS: string[] = [
  `Patriot strength. The game says "more than 900". The Park Service handbook has about 1,790 at the Cowpens on 6 October and a picked party "certain to have exceeded 900". The Trust's box has 910 Americans against 1,125 British. Encyclopedia.com has some 900 men, with 500 to 800 more left at the Cowpens. Campbell's narrative has volunteers "near one thousand men" and "About seven hundred choice riflemen" mounted. Journal of the American Revolution (2024), counting 439 sworn pension claims, has "at least 1,300 Americans and as many as 1,750". Allaire and the Royalist letter say "twenty-five hundred Rebels".`,
  `Loyalist strength and make-up. The game says "1,104 ... by the Park Service count" and "about 1,100". The handbook has 1,104, about 100 Provincials and about 1,000 militia. The Park Service teachers' reading has about 1,100, with about 200 militia out foraging. The Trust has 1,125. Allaire says "eight hundred men". Campbell's 810 surrendered, "of whom one hundred were British regulars", is contradicted by the Park Service: Ferguson was the only Briton.`,
  `The ridge, its crest and its trees. Every dimension on the map is the game's. The handbook has a ridge 600 yards long and about 60 feet above the country, "60 to 120 feet wide", with the tree line "almost to its top"; the Park Service's Forest page has a bare top, widely spaced trees on the slopes and "little or no underbrush"; neither page gives the age or kind of the trees. Leaf colour on 7 October is in no page opened.`,
  `The hour and the pickets. The game says "about three o'clock" and names Allaire's "about two". The handbook has "About 3 p. m." and a brief skirmish with the pickets; Allaire and the Royalist letter have about two; Campbell has "in the afternoon", with the volunteers coming up "undiscovered"; the Trust has "early afternoon".`,
  `Length and the number of charges. The handbook has "the bloody 1-hour engagement" and three bayonet charges; Allaire has "an hour and five minutes"; the Trust has "little more than an hour" and "Several times". The game plays one charge and tells the rest in the captions.`,
  `Column positions. The handbook puts Winston, Sevier and McDowell on the right flank, Campbell right of centre, Shelby left of centre, and Chronicle, Cleveland and Williams on the left, with Campbell and McDowell on the south-eastern and eastern slopes. Campbell's narrative groups the regiments differently. The game follows the Park Service and names only Campbell's and Shelby's men.`,
  `Ferguson's death. The game says "struck from his horse" and "at least eight balls", and that accounts differ. The handbook has "at least eight balls". The Trust's biography has him shot from his horse, shooting a Patriot who approached him, and shot eight times; its other article says "nine shots". Encyclopedia.com gives Robert Young's claim and at least seven other bullets. Queen City News quotes "one of the seven bullets" and a shot that "may have come from" Esaias Bowman, in the ranger's words. The game names no shooter and shows him shooting no one.`,
  `Words not used. "I'm king of the mountain" and "such damned banditti" rest on one unsourced page. Shelby's "I will not stop until night" is only "reported" in the handbook. Campbell's "Shout like hell and fight like devils" is printed by the Trust and Encyclopedia.com with no source. Ferguson's message through Samuel Phillips is "a well-known account", not an original text.`,
  `The surrender and the firing, by name. The game does not choose. The handbook: some Patriots "continued to fire into the group of defenseless Tories, because it was not known that a surrender had begun" and others fired "to avenge the merciless slaughter of Col. Abraham Buford's patriot force". Encyclopedia.com: "shots from those who tried to fight back and white flags from those who tried to surrender", and "only with great difficulty did Shelby and Campbell finally stop the rebel firing"; the official report "says benignly" that the Loyalists laid down their arms, most of them loaded; another account has Campbell order riflemen to shoot into the prisoners; Shelby's, which the page calls "the most balanced version", is that men kept firing "without comprehending in the heat of the moment what had happened". Campbell's narrative: the flag was taken from de Peyster's hand and "the firing immediately ceased". The Trust's "Hunting for Loyalists" article has "surrendering men became targets for revenge". The sources do not agree on confusion versus revenge or on how long it lasted.`,
  `"Buford's play" and "Tarleton's quarter". No page opened records Patriots shouting "Tarleton's quarter" at Kings Mountain. One researcher's web page prints "Give them Buford's play" and names no source. The handbook says only that some fired to avenge Buford's men, killed by Tarleton's raiders at the Waxhaws on 29 May 1780; whether those killings were policy or a loss of control is argued by historians. The one cry heard in the what-if, "That is for Buford's men!", is the game's.`,
  `Casualties. The game prints the Park Service and Trust figures and says other sources differ. Patriots: 28 killed and 62 wounded (handbook and Trust); 28 and 64 (Encyclopedia.com); Campbell's "thirty killed, and something over fifty wounded". Loyalists: 157 killed, 163 wounded and 698 taken (Trust and Encyclopedia.com); Campbell's 150 killed and 810 prisoners; 716 prisoners from Campbell's returns (Journal of the American Revolution, 2021). The Journal (2024) says no accurate accounting was made. Most prisoners escaped on the march. The explanation that Patriot losses were light because the Loyalists "aimed too high" (handbook) is disputed by that Journal article.`,
  `The prisoners, the court at Bickerstaff's and the march. The game says "dozens" and nine hanged. Condemned: 30 (handbook, Allaire, the Royalist letter), 32 (Campbell), 36 (Journal of the American Revolution, 2021, from Draper), and Encyclopedia.com's "thirty prisoners were tried and convicted ... twelve were condemned to death and nine were actually hanged". Nine were hanged in every account. The nine, by the Journal: Ambrose Mills, Mr. Lafferty, Walter Gilkey, James Chitwood, Mr. Grimes, Robert Wilson, John McFall, John Bibby and Augustine Hobbs. Why: the handbook says the nine "had robbed, pillaged, and committed more serious crimes" and that the Patriots "also wished to retaliate for similar types of rude justice rendered so often in the past by the British"; Campbell says Carolina officers complained of "cool and deliberate murder"; Loyalist accounts say the men were hanged for their loyalty and call the court an "infamous mock jury". One side's claims, unconfirmed: the Royalist letter says Campbell ordered the prisoners fired on if the column were attacked. Campbell issued an order against "disorderly manner of slaughtering and disturbing the prisoners". Mrs. Mills walked all night in the rain with her husband's body (Dr. Johnson, in the Journal).`,
  `Weather and the night ride. The handbook, Encyclopedia.com and Campbell have rain on the night of 6 to 7 October and a wet forenoon; the Trust has the rain relenting in the afternoon; Allaire and the Royalist letter do not mention it. The game gives no distance and no hour for the ride.`,
  `Dress and equipment. The handbook's description of the Patriots at Sycamore Shoals (hunting shirts of buckskin, breeches and gaiters of tan home-dyed cloth, wide-brimmed hats over hair tied in a queue, a knapsack, a blanket and a long rifle) is the only Patriot dress in a page opened. No page gives the Provincials' dress or the Loyalist militia's on 7 October. The Park Service teachers' reading says some Loyalist militiamen fixed whittled butcher knives to their muskets. The game's dress is plain and a guess.`,
  `Scale and compression. The game shows about 66 people at most, not about 2,000, folds about an hour of fighting into about seven minutes of play and one rewind, and does not fold the ridge. Every distance on the map, the two springs' places and the rock band are the game's.`,
  `Black soldiers: accounts say, and are not records read here. Queen City News quotes a park ranger, Robert Holmes: "It is believed that there were as many as a dozen African Americans who participated in the Battle of Kings Mountain", and the report says five have been identified: John Brody (enslaved by Colonel Campbell), Andrew Ferguson and Esaias Bowman (free men) and Ishmael Titus (enslaved, serving in place of his master). The sources are family accounts and pension papers. The Trust says some Loyalists were "servants and slaves". No Black man is named on screen and enslaved life is not played.`,
  `Wagons and breastworks. Campbell says the Loyalists drew their wagons across the end of the mountain "by which they made a strong breast-work". The Park Service teachers' reading says Ferguson prepared no breastworks. The game shows a few wagons and no works.`,
  `The Catawba note and what it leaves out. The Catawba Indian Nation's own page says "During the Revolutionary War, the Catawba aligned with the patriots and fought with them against England to help them gain their independence"; it names no battle and no Catawba person in the war, and the note uses that sentence only. The page also says "one of only three tribes to do so" and that Washington's journals "mention the fierceness of the Catawba Warriors many times"; no journal was checked and neither is used. A news photo caption, quoted here and not on the note: WFAE, a Charlotte radio station, prints under a photo of a mural in downtown Kings Mountain "Catawba warriors supported the patriots during the nearby Battle of Kings Mountain in 1780." It is the station's own photo caption, not the Nation's and not a museum's, and it names no source. No other source this game opened places Catawba men on the ridge, so none appears in the mission. The station's report also quotes the Nation's archivist that Catawba men "served as scouts, as skirmishers, as backcountry guides", and the reporter's line that the Catawba "supported the patriots at almost every major battle and skirmish that took place in the South"; none of that names Kings Mountain. No population figure is printed: the Nation's page has "less than 1,000" in 1760 and the archivist "from 1,000 to about 300". The Nation's self-name is on its page and not on the note. The game does not say what Catawba men did on the ridge.`,
  `Native people near the ridge, as the sources give them. The Park Service teachers' reading: before settlement the area "was considered a buffer zone between the Catawba and Cherokee Indian nations". The Park Service's Forest page: the Carolina piedmont "was first occupied by Native Americans who shaped the landscape through burnings and agriculture", and "perhaps earlier Native American inhabitants of the region had cleared the top of the mountain"; the page names no nation. The handbook: the march "followed old hunting and Indian trails" and some volunteers stayed home "to protect the settlements from the Indians", with no nation named. The Trust: the backcountry settlements "had fraught relationships with the neighboring Cherokee and Shawnee Nations". No page opened places Cherokee or Shawnee men on the ridge, on either side. The Cherokee Nation and the United Keetoowah Band of Cherokee Indians are present today, and so is the Absentee-Shawnee Tribe of Indians of Oklahoma, whose own page says there are three federally recognized Shawnee tribes.`,
  `Period words and the climbers' shout. The handbook has the climbers moving "Indian fashion, from tree to rock" and "the shrill whoops of the mountaineers"; Campbell's narrative has the order given "to raise the Indian war-whoop and charge". These are the authors' words for how Patriot militiamen fought and are not used in a caption. The game plays a men's shout and no Native sound.`,
  `The walked beats added to lengthen the mission. None is a recorded act of a rifleman. Walking the column's line before the climb uses the Park Service's column positions (limit 6) and an invented neighbour's line; the Shelby remark is not used (see "Words not used"). After the surrender the evening follows the handbook (the Patriots rested on the field; Dr. Johnson tended the wounded of both sides; Ferguson was buried on the field), Encyclopedia.com's report that the Loyalists laid down their arms, most of them loaded, and Campbell's narrative for the count of 1,500 stands of arms (that number was read in the earlier research from a transcription with OCR errors and not re-read when these lines were added). Gathering the arms, carrying water from the spring to the surgeon and visiting the place Ferguson fell are the game's tasks. No source records water being carried, who gathered the arms or who stood at Ferguson's grave. Dr. Johnson has no line. The places of the piles, the spring and the marker are guesses.`,
  `Women and families. No woman is on the field in any page opened. Allaire writes that Loyalist women brought butter, milk and honey to the prisoners at Bethabara on 21 October. None is on the map.`,
  `The weaker sources. One researcher's web page (updated 31 December 2024, no sources named) is used only for what it says its own way and always labelled. The 1955 handbook is dated and writes "Tories". The Royalist letter is by an unnamed Loyalist officer. Campbell's narrative is dated "October 1780" by the page and its transcription has scanning errors. Draper, Shelby's pamphlet and Chesney's diary were not opened. At data lock the Trust's battle page, the Royalist letter, Encyclopedia.com, Campbell's narrative, Queen City News and the Catawba page were read again; the Park Service handbook and teachers' reading, the Allaire transcription and the Journal articles were not.`,
];

const SOURCES: SourceRef[] = [
  NPS_HANDBOOK,
  {
    title: 'National Park Service, Kings Mountain National Military Park, Patriots and Loyalists',
    url: 'https://www.nps.gov/kimo/learn/patriots-and-loyalists.htm',
  },
  {
    title: 'National Park Service, Kings Mountain National Military Park, The Forest',
    url: 'https://www.nps.gov/kimo/learn/nature/the-forest.htm',
  },
  {
    title: "National Park Service, Tactics in the Battle of Kings Mountain (teachers' reading)",
    url: 'https://www.nps.gov/common/uploads/teachers/lessonplans/Reading%20-%20Tactices%20in%20the%20Battle%20of%20Kings%20Mountain.pdf',
  },
  ABT_KM,
  ABT_HUNTING,
  {
    title: 'American Battlefield Trust, Patrick Ferguson (biography)',
    url: 'https://www.battlefields.org/learn/biographies/patrick-ferguson',
  },
  {
    title: 'American Battlefield Trust, William Campbell (biography)',
    url: 'https://www.battlefields.org/learn/biographies/william-campbell',
  },
  ENCYCLOPEDIA,
  CAMPBELL,
  ROYALIST,
  ALLAIRE,
  JAR_PRISONERS,
  {
    title:
      'Journal of the American Revolution, The Battle of Kings Mountain: New Insights from Forgotten Documents (September 2024)',
    url: 'https://allthingsliberty.com/2024/09/the-battle-of-kings-mountain-new-insights-from-forgotten-documents/',
  },
  {
    title:
      'Bob Sweeny, The First Link: The Overmountain Victory (a private web page, updated 31 December 2024; names no sources)',
    url: 'https://overmountainvictory.org/km-one.html',
  },
  QCN,
  CATAWBA,
  {
    title:
      "WFAE, Exhibit highlights Catawba Nation contributions to American Independence (a radio station's report, 17 July 2026)",
    url: 'https://www.wfae.org/arts-culture/2026-07-17/exhibit-highlights-catawba-nation-contributions-to-american-independence',
  },
  {
    title:
      "Cherokee Nation (the Nation's own site; named in the limits for the present-day line, no history taken from it)",
    url: 'https://www.cherokee.gov/',
  },
  {
    title:
      "United Keetoowah Band of Cherokee Indians in Oklahoma (the Band's own site; named in the limits for the present-day line, no history taken from it)",
    url: 'https://www.ukb-nsn.gov/',
  },
  {
    title:
      "Absentee-Shawnee Tribe, About Us (the Tribe's own page; named in the limits for the present-day line)",
    url: 'https://www.astribe.com/about-us',
  },
];

export const M21: MissionDef = {
  schemaVersion: 3,
  id: 'a6-kings-mountain',
  act: 6,
  order: 21,
  title: 'The Ridge',
  date: { start: '1780-10-07', label: HOUR_LABEL },
  place: { name: 'Kings Mountain ridge', region: REGION, lat: 35.142, lon: -81.38 },
  role: RIFLEMAN,
  targetMinutes: [10, 12],
  map: {
    pack: 'set-09-carolinas',
    terrain: 'set-09-carolinas-m1',
    sizeMeters: [880, 680],
    spawn: at(46, 72, 324),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 14.5, weather: 'overcast', season: 'autumn' },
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
        'You fell on Kings Mountain. The Park Service counts 28 Patriots killed and 62 wounded and the Trust counts 157 Loyalists killed. Other sources differ.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The foot of the slope, the column forming' },
    { id: 'cp-first', label: 'The slope at the first shots' },
    { id: 'cp-rally', label: 'The foot of the slope, the Provincials falling back' },
    { id: 'cp-seg', label: 'The Loyalist crest' },
    { id: 'cp-back', label: 'The view point above the clearing' },
  ],
  outcomes: [
    {
      id: 'o-pass-ridge',
      kind: 'pass',
      title: 'The Ridge',
      summary:
        "You climbed Kings Mountain with Campbell's column, saw the surrender from both sides and reached the clearing. The Park Service counts 28 Patriots killed and 62 wounded and the Trust 157 Loyalists killed and 698 taken. Other sources differ.",
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed on the Ridge',
      summary:
        'You fell on Kings Mountain. The Park Service counts 28 Patriots killed and 62 wounded and the Trust counts 157 Loyalists killed. Other sources differ.',
    },
    {
      id: 'o-wi-stand',
      kind: 'whatif',
      title: 'Standing By',
      summary:
        "You stood by while a comrade called for revenge. The Park Service says some men did not know a surrender had begun and others fired to avenge Buford's men. The sources do not agree which it was, and the game does not show what followed.",
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 20 },
      { metric: 'optional', weight: 35 },
      { metric: 'choices', weight: 45 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened: WHAT_HAPPENED,
    dramatized: DRAMATIZED,
    limits: [
      ...LIMITS,
      'What "historical" means at the prisoners. No source records what any one man did when the loyalists had surrendered, so the option marked historical there, holding your fire and standing by, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
