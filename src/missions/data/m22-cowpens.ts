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
  SourceRef,
  Tone,
  Transform,
  Vec3,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M22, Cowpens (16 to 17 January 1781, the Cowpens, South Carolina). Source of truth for the beats,
 * numbers and wording is docs/missions/m22-cowpens.md; the dialogue ids below (d-camp, d-alarm ...)
 * are the script's ids, and the data notes and deviations are in its section 17. Rulings:
 * docs/decisions/0011 (approved list), 0019 and 0020 (decisions 7 to 13), 0021 (neutral wording),
 * 0022 (Native content from published sources only; the MD-22a rulings keep the Cherokee card, the
 * three attributed lines of real people and the bagpipes as field sound), 0023 (captions with `to`),
 * 0012 (S-50 crop ids).
 *
 * One map (set #9, crop m2, 950 x 950 m = 0.90 km2), no stages and no segments. The player is a
 * South Carolina militiaman of Pickens's regiment (composite, male) with a musket and 20 rounds and
 * no bayonet. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise; the fight runs along the south-west to north-east
 * diagonal and every position is a blockout value until the park's lidar is read. The British
 * approach is folded from about 400 yards to 250 m.
 *
 * Native people (Tier B caption only). No Native actor, group or role exists, so no `camp` is set:
 * no opened page places a Native fighter at Cowpens. The card is a narrator-only cutscene
 * (`c-cherokee`) with four lines: the Cherokee Nation's own sentence on land loss, the American
 * Battlefield Trust on Pickens's 1776 expedition with the statement that the Nation's page does not
 * describe it, the Nation's present-tense sentence, and the United Keetoowah Band in its own words.
 * No Native person speaks, no Native word or self-name is printed, and no text says a nation
 * reviewed anything.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M22 would unlock after M21 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m22.test.ts.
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
const card = (dateStart: string, label: string, name: string, region: string): CardDef => ({
  date: { start: dateStart, label },
  place: { name, region },
});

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
const shots = (n: number): Condition => ({ kind: 'stat', stat: 'shotsFired', atLeast: n });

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
const objectiveFailed = (id: string): Action => ({
  do: 'setObjective',
  objective: id,
  state: 'failed',
});
const show = (id: string): Action => ({ do: 'showMarker', marker: id });
const hide = (id: string): Action => ({ do: 'hideMarker', marker: id });
const env = (transitionSeconds: number, hourValue: number): Action => ({
  do: 'setEnvironment',
  weather: 'clear',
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
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const startChoice = (node: string): Action => ({ do: 'startChoice', node });

// ---------------------------------------------------------------------------
// Sources named on caption lines. Wording was checked on the pages and transcriptions opened for
// the script (MD-22a, 2026-12-08); the History Notes name what was not re-read.
// ---------------------------------------------------------------------------

const FLEMING: SourceRef = {
  title:
    'Thomas J. Fleming, "Downright Fighting": The Story of Cowpens, National Park Service Handbook 135 (1988), Project Gutenberg eBook 62413',
  url: 'https://www.gutenberg.org/ebooks/62413',
};
const NPS_PARK: SourceRef = {
  title: 'National Park Service, Cowpens National Battlefield, The Battle of Cowpens',
  url: 'https://www.nps.gov/cowp/learn/historyculture/the-battle-of-cowpens.htm',
};
const NPS_ARTICLE: SourceRef = {
  title: 'National Park Service, Battle of Cowpens',
  url: 'https://www.nps.gov/articles/000/battle-of-cowpens.htm',
};
const NPS_48: SourceRef = {
  title:
    'National Park Service, Cowpens National Battlefield, Forty-eight Hours Following the Battle of Cowpens',
  url: 'https://www.nps.gov/cowp/learn/historyculture/forty-eight-hours-following-the-battle-of-cowpens.htm',
};
const NPS_MINORITIES: SourceRef = {
  title: 'National Park Service, Patriot Minorities at the Battle of Cowpens',
  url: 'https://www.nps.gov/articles/000/patriot-minorities-at-the-battle-of-cowpens.htm',
};
const ABT_BATTLE: SourceRef = {
  title: 'American Battlefield Trust, Cowpens Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/cowpens',
};
const ABT_MORGAN: SourceRef = {
  title:
    'American Battlefield Trust, "To obtain a compleat Victory": Daniel Morgan\'s Letter after the Battle of Cowpens (transcription)',
  url: 'https://www.battlefields.org/learn/primary-sources/obtain-compleat-victory-daniel-morgans-letter-after-battle-cowpens',
};
const ABT_PICKENS: SourceRef = {
  title: 'American Battlefield Trust, Andrew Pickens (institutional, not nation-run)',
  url: 'https://www.battlefields.org/learn/biographies/andrew-pickens',
};
const JAR_COWPENS: SourceRef = {
  title:
    "Journal of the American Revolution, Conner Runyan and C. Leon Harris, Morgan's Victory at the Cowpens: Brilliant Tactics or Fortunate Volley? (January 2025)",
  url: 'https://allthingsliberty.com/2025/01/morgans-victory-at-the-cowpens-brilliant-tactics-or-fortunate-volley/',
};
const CHEROKEE: SourceRef = {
  title: "Cherokee Nation, History (the Nation's own page)",
  url: 'https://www.cherokee.gov/about-the-nation/history/',
};
const UKB: SourceRef = {
  title: "United Keetoowah Band of Cherokee Indians, home page (the Band's own page)",
  url: 'https://www.ukb-nsn.gov/',
};
const EBCI: SourceRef = {
  title:
    "Eastern Band of Cherokee Indians, About Us on Visit Cherokee NC (the Band's tourism site, copyright 2026 Eastern Band of Cherokee Indians)",
  url: 'https://visitcherokeenc.com/about-us/',
};
const CATAWBA: SourceRef = {
  title: "Catawba Indian Nation, About The Nation (the Nation's own page)",
  url: 'https://catawba.com/about-the-nation',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula, so no line sets durationMs. Every line a
// composite speaks (the captain, the sergeant, the two messmates, the wounded man and the runner)
// is invented, and the History Notes say so. Three real-person lines are attributed words: Morgan's
// "Boys, get up! Benny's coming!" and "Form, form, my brave fellows! Old Morgan was never beaten!"
// (the Park Service's wording) and Pickens's "Fire." (Fleming's narration, no source named there).
// Howard, Washington and Tarleton speak nowhere. The number of Native speakers is zero.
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
const shout = { delivery: 'shout' as const };

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    nar(
      'In December 1780 Nathanael Greene split his army. The Park Service says he sent Daniel Morgan southwest of the Catawba River to hamper British operations in the backcountry.',
      NPS_ARTICLE,
    ),
    nar(
      'Lord Cornwallis sent Banastre Tarleton, aged 26, to stop him. Heavy rain had flooded the Pacolet and the Broad, and on 16 January Morgan marched all day with Tarleton close behind.',
      NPS_ARTICLE,
    ),
    nar(
      'Morgan stopped at the Cowpens, a cattle pasture with the flooded Broad River six miles at his back. He wrote that he took the post "at the Risque of its wearing the face of a Retreat."',
      ABT_MORGAN,
    ),
    nar(
      'Pickens\'s militia drifted into camp through the evening. Fleming writes that the men who turned out for Pickens were "liable to instant execution if captured."',
      FLEMING,
    ),
    nar(
      "You are a South Carolina militiaman in Andrew Pickens's regiment. It is dusk on 16 January 1781.",
    ),
  ],
  'd-camp': [
    nar(
      'Thomas Young, a young cavalry volunteer, recalled years later that Morgan went among the fires telling the men, "Just hold up your heads, boys, give them three fires, and you will be free."',
      FLEMING,
    ),
    l(
      'sgt-sc',
      'Listen close. You hold your fire until they are near enough to count their buttons. Fire, load, fire again, then go round the flank to the hollow behind the hill. That is the order, and it is not running.',
      'determined',
      { to: 'player' },
    ),
    l(
      'mate-1',
      'Two shots and out. I have heard it said one and I have heard it said three. I mean to give them two.',
      'neutral',
      { to: 'player' },
    ),
    l(
      'mate-2',
      'My horse is tied back there with the rest. I can see it from here, if I keep my eye on the trees.',
      'afraid',
      { to: 'player' },
    ),
    nar(
      'The number of shots is not settled. The Park Service and the Trust say two volleys, Fleming says two or three shots, and Young remembered three fires.',
    ),
  ],
  'd-alarm': [
    nar(
      "An hour before daylight one of Morgan's scouts rode in. Tarleton had marched from his camp in the small hours, at about two by the Park Service and about three by Fleming, and was five miles off.",
      NPS_PARK,
    ),
    l('morgan', "Boys, get up! Benny's coming!", 'determined', {
      ...shout,
      attested: NPS_PARK,
    }),
    l(
      'mate-1',
      'Cold hominy and a dry flint. Come on, we are wanted on the right of the road.',
      'determined',
      { to: 'player' },
    ),
    l(
      'capt-sc',
      "Pickens's regiment, to the line! Keep your files and keep your mouths shut!",
      'determined',
      { ...shout, to: 'player' },
    ),
  ],
  'd-dawn': [
    nar(
      'Fleming has Morgan tell the picked riflemen, Georgians on the left of the road and Carolinians on the right, "Let me see which are most entitled to the credit of brave men, the boys of Carolina or those of Georgia."',
      FLEMING,
    ),
    l(
      'capt-sc',
      'There, out of the trees. Green coats first. Nobody fires. The riflemen have the first word.',
      'determined',
      { to: 'player' },
    ),
    nar(
      'Tarleton halted at the head of his column and sent about fifty Legion dragoons forward to "drive in" the riflemen.',
      FLEMING,
    ),
    nar(
      "The riflemen shot from behind trees and fell back into Pickens's line. Fleming says the dragoons lost 15 of 50 men. The Park Service says Lawrence Babits thinks that figure is wrong.",
      NPS_ARTICLE,
    ),
    l(
      'capt-sc',
      'They are forming a line. Four hundred yards, no more. Look to your priming and wait for the word.',
      'afraid',
      { to: 'player' },
    ),
  ],
  'd-rush': [
    nar(
      'The British dropped their packs, brought up two small guns and came on with drums and fifes. Fleming says the militia were to wait for "killing distance."',
      FLEMING,
    ),
    l(
      'capt-sc',
      'Steady. They are marching to a drum, and they will fire high. Make ready!',
      'determined',
      { ...shout, to: 'player' },
    ),
  ],
  'd-n1-hold': [
    l('player', 'Not yet. Wait for the word.', 'determined', { to: 'capt-sc' }),
    l('capt-sc', 'Good man. Aim low, for the belts and the breastplates.', 'determined', {
      to: 'player',
    }),
  ],
  'd-n1-early': [
    l('player', 'Too far, too far. I cannot wait.', 'afraid', { to: 'mate-1' }),
    nar(
      'Colonel Christopher Brandon wrote that the order was for one third of the men to fire at a time, "but the anxiety of the men was so great, that many of them broke ranks, and rushing forward, jumped behind trees, and commenced the fight on their own responsibility."',
      JAR_COWPENS,
    ),
  ],
  'd-n1-break': [
    l('player', 'The horses! Get to the horses!', 'afraid', { ...shout, to: 'mate-2' }),
    nar(
      'Fleming says Morgan had told the men that after two or three rounds the militia would retreat under orders, and that they would not be running away.',
      FLEMING,
    ),
  ],
  'd-n1-hesitate': [
    l(
      'capt-sc',
      'Well, man? Fire or stand, but do not stand there with your mouth open!',
      'angry',
      { ...shout, to: 'player' },
    ),
  ],
  'd-volleys': [
    l('pickens', 'Fire.', 'determined', { ...shout, attested: FLEMING }),
    nar(
      'Fleming has Pickens say "Fire" and his colonels echo it. Morgan wrote that Pickens\'s command "kept up a Fire by Regiments retreating agreable to their Orders."',
      ABT_MORGAN,
    ),
    l('capt-sc', 'Load! Give them one more, and then to the hollow!', 'determined', {
      ...shout,
      to: 'player',
    }),
    nar(
      'Fleming says the British volleys flew high. Collins says his company gave one fire. Brandon\'s men were driven back "a hundred yards."',
      JAR_COWPENS,
    ),
  ],
  'd-charge': [
    nar(
      'The British line surged forward with bayonets. Sergeant William Seymour of the Delaware line, watching from the first crest, thought the militia fell back "in very good order, not seeming to be in the least confused."',
      FLEMING,
    ),
    l('sgt-sc', 'That is the word! Fall back, now, while we can still run in order!', 'afraid', {
      ...shout,
      to: 'player',
    }),
  ],
  'd-n2-left': [
    l('player', 'Round the left, with Pickens! Keep together!', 'determined', {
      ...shout,
      to: 'mate-1',
    }),
    nar(
      "Fleming writes that most of the militia hurried around Morgan's left flank, following Pickens.",
      FLEMING,
    ),
  ],
  'd-n2-right': [
    l('player', 'The right is nearer! Round the right!', 'afraid', { ...shout, to: 'mate-1' }),
    nar('Fleming says a lesser number "may have found the right flank more convenient."', FLEMING),
  ],
  'd-n2-horses': [
    l('player', 'Our horses! Go!', 'afraid', { ...shout, to: 'mate-2' }),
    nar(
      'James Collins, a 17-year-old rifleman, wrote of the bayonets that "we gave way and retreated for our horses." Fleming says many militiamen decided the Cowpens was unsafe and rode off.',
      FLEMING,
    ),
  ],
  'd-n2-hesitate': [
    l('sgt-sc', 'Left, man, left! Round the left!', 'angry', { ...shout, to: 'player' }),
  ],
  'd-dragoons': [
    nar(
      'Tarleton sent about fifty dragoons after the militia. Collins thought, "my hide is in the loft."',
      JAR_COWPENS,
    ),
    l('mate-1', 'Green coats behind us! Run for the hollow!', 'afraid', { ...shout, to: 'player' }),
    nar(
      'Washington\'s cavalry, behind the second crest, rode out and struck them. Collins said the dragoons "immediately betook themselves to flight."',
      FLEMING,
    ),
  ],
  'd-wounded': [
    l(
      'wounded-mil',
      'My arm. A green coat caught me as I went by. Can you walk me to the hill?',
      'pain',
      { to: 'player' },
    ),
    l('player', 'Put your good arm over my neck. We go together.', 'determined', {
      to: 'wounded-mil',
    }),
    nar(
      'Fleming says 62 Americans needed care after the battle. The Park Service says the wounded were taken to the house of Dr. Robert Nelson, about five miles off.',
      NPS_48,
    ),
  ],
  'd-runner': [
    l('player', 'Not that way! Morgan is forming us behind the hill!', 'determined', {
      ...shout,
      to: 'runner',
    }),
    l('runner', 'They will cut us to pieces out here, and my horse is right there.', 'afraid', {
      to: 'player',
    }),
    l('player', 'Not if we stand together. The cavalry is on them. Come on!', 'determined', {
      to: 'runner',
    }),
    nar(
      'Fleming says Pickens rode among men who ran and called, "Are you going to leave your mothers, sisters, sweethearts and wives to such unmerciful scoundrels, such a horde of thieves?"',
      FLEMING,
    ),
  ],
  'd-hollow': [
    l('morgan', 'Form, form, my brave fellows! Old Morgan was never beaten!', 'determined', {
      ...shout,
      attested: NPS_ARTICLE,
    }),
    nar(
      'Fleming\'s fuller version has Morgan add, "Give them one more fire and the day is ours." On the crest ahead, the Continentals were falling back.',
      FLEMING,
    ),
    nar(
      'Howard wrote that he told the company on his right "to change its front," and that the rest of the line, expecting a retreat, "faced about and retreated but in perfect order."',
      JAR_COWPENS,
    ),
    nar(
      'Fleming says a Virginia captain\'s wheel to the rear looked like an order to fall back. The Park Service says Howard\'s order to face slightly right was misunderstood. Morgan wrote only that "We retired in good Order about 50 Paces."',
      ABT_MORGAN,
    ),
    nar(
      'Fleming has Morgan ask Howard, "Are you beaten?" Howard\'s own account says Morgan rode up and ordered the retreat. The accounts do not agree on who ordered what.',
      FLEMING,
    ),
  ],
  'd-n3-reform': [
    l('player', 'Re-form on Pickens! We go back in together!', 'determined', {
      ...shout,
      to: 'mate-1',
    }),
    l('sgt-sc', 'Load, and keep your dressing. Wait for the word to go back.', 'determined', {
      to: 'player',
    }),
  ],
  'd-n3-flank': [
    l(
      'player',
      'The Highlanders are open on the right. Round the back and hit them there!',
      'determined',
      { ...shout, to: 'mate-1' },
    ),
    l(
      'mate-1',
      'Alone? Pickens has not given the word. Well, I will not let you go by yourself.',
      'afraid',
      { to: 'player' },
    ),
  ],
  'd-n3-out': [
    l('player', 'I have fired my two. I am done.', 'exhausted', { to: 'mate-1' }),
    nar(
      'Fleming says many militiamen decided the Cowpens was unsafe, mounted their horses and left.',
      FLEMING,
    ),
  ],
  'd-n3-hesitate': [
    l('sgt-sc', 'On your feet, man. We are going back, and you with us!', 'angry', {
      ...shout,
      to: 'player',
    }),
  ],
  'd-turn': [
    nar(
      'Howard wrote that the British came within 30 yards of the line with two field pieces, and his men gave them "an unexpected and deadly fire." Thomas Anderson of the Delaware line says ten or fifteen yards.',
      JAR_COWPENS,
    ),
    nar(
      'Tarleton wrote that "an unexpected fire at this instant from the Americans, who came about as they were retreating, stopped the British, and threw them into confusion."',
      JAR_COWPENS,
    ),
    nar(
      'In Fleming\'s telling Howard called, "Give them the bayonet," and the Continentals charged. Morgan\'s report says only "a fortunate Volley."',
      FLEMING,
    ),
    l(
      'capt-sc',
      'There are the Highlanders, and their right is open! Fire into them and keep firing!',
      'determined',
      { ...shout, to: 'player' },
    ),
    nar(
      "Fleming says Washington's cavalry came into the British rear, and that Pickens's militia struck the Highlanders on their flank.",
      FLEMING,
    ),
  ],
  'd-surrender': [
    nar(
      'Fleming says the British line broke, and a cry went up along the American line: "Give them Tarleton\'s quarter." It recalled the Waxhaws, where the Park Service says Tarleton was said to have fought on against men trying to surrender.',
      FLEMING,
    ),
    nar(
      'Fleming says Morgan rode in and ordered the men to let the enemy live. Morgan wrote that "not a man was killed, wounded or even insulted after he surrendered."',
      ABT_MORGAN,
    ),
    l(
      'capt-sc',
      'Hold your fire! They have thrown down their arms! Hold your fire, all of you!',
      'determined',
      { ...shout, to: 'player' },
    ),
  ],
  'd-end': [
    nar(
      'The Park Service says the battle was over in less than an hour. It counts 110 British dead and over 200 wounded, with 500 captured on one page and about 600 on another, and says Morgan lost 12 killed and 60 wounded, a count he had from those reporting to him.',
      NPS_PARK,
    ),
    nar(
      'The Trust counts 25 Americans killed and 124 wounded. Morgan crossed the Broad at Island Ford that afternoon with the prisoners, ahead of Cornwallis.',
      ABT_BATTLE,
    ),
    nar(
      'The Park Service says William Washington fought Tarleton and two of his officers hand to hand, and that his life was saved when his young bugler fired a pistol. Tarleton escaped with 54 horsemen.',
      NPS_ARTICLE,
    ),
    nar(
      "Fleming writes that on the night of 16 January Cornwallis ordered Pickens's houses burned, and that Rebecca Pickens and her children were turned out to watch.",
      FLEMING,
    ),
    nar(
      "The Park Service can document 15 Black men with the Americans at Cowpens, among them Edward Harris, who said he and his parents were free, and Andrew Ferguson, who was about 15. Dick Pickens, Andrew Pickens's servant, stayed in the rear.",
      NPS_MINORITIES,
    ),
    nar(
      'Cornwallis marched after Morgan. The chase led to Guilford Courthouse on 15 March and, later, to Yorktown.',
    ),
  ],
  'd-cherokee': [
    nar(
      'The Cherokee Nation\'s history page says that "[s]uccessive treaties with the British Crown and the United States reduced the Cherokee Nation\'s original territory".',
      CHEROKEE,
    ),
    nar(
      "The American Battlefield Trust writes that in the autumn of 1776 Andrew Pickens served in an expedition that destroyed dozens of Cherokee towns. The Nation's page does not describe that campaign.",
      ABT_PICKENS,
    ),
    nar(
      'The same page says that today the Cherokee Nation "continues to exercise its treaty rights, sovereign authority, and jurisdiction over the Cherokee Nation Reservation".',
      CHEROKEE,
    ),
    nar(
      'The Eastern Band of Cherokee Indians\' tourism site says the Band "is a sovereign nation with over 14,000 members" and "makes their home on the 56,600-acre Qualla Boundary" in western North Carolina.',
      EBCI,
    ),
    nar(
      'The United Keetoowah Band of Cherokee Indians in Oklahoma calls itself "a sovereign nation headquartered in Tahlequah, Oklahoma".',
      UKB,
    ),
  ],
  'd-stayed': [
    nar(
      'You stay in the line as the British reach it. Brandon wrote that the shock of the British "drove us back a hundred yards."',
      JAR_COWPENS,
    ),
    nar(
      "Morgan's plan needed the militia alive and behind the Continentals. This game does not score this ending.",
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role and map
// ---------------------------------------------------------------------------

/**
 * The player: a composite South Carolina militiaman of Pickens's regiment, male (a body of men),
 * with a musket and 20 rounds (a guess) and no bayonet, as most militia had none. The musket stands
 * in for the rifles and muskets Fleming says the militia carried.
 */
const MILITIAMAN: RoleDef = {
  title: "A South Carolina militiaman of Pickens's regiment (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'militia-winter',
  loadout: ['militia-musket', 'powder-horn', 'cartridge-box'],
  rounds: 20,
};

// Set #9 Carolinas, the Cowpens window `m2`, 950 x 950 m (0.90 km2), rotated so the fight axis
// runs along the south-west to north-east diagonal. From the camp in the swale (south-west) the
// ground rises past the horse line to the hollow behind the second crest, then the Continental
// line on the first crest, the militia line about 137 m ahead, the skirmish screen, and the
// British to the south-east; the Highlanders' flank is on the American right. The British approach
// is folded from about 400 yards to 250 m. Every number is a blockout value (script 1.1).
const zones: ZoneDef[] = [
  circle('z-start', -200, -155, 14),
  circle('z-fire', -210, -175, 12),
  circle('z-line', -40, 25, 50),
  circle('z-wounded', -65, -135, 15),
  circle('z-hollow', -125, -165, 28),
  circle('z-flank', -190, 20, 30),
];

const markers: MarkerDef[] = [
  marker('m-fire', 'Your mess at the fire', 'z-fire'),
  marker('m-line', "Pickens's line", 'z-line'),
  marker('m-close', 'Fifty yards', v(10, 35), false),
  marker('m-brit-line', 'The British line', v(145, 190), false),
  marker('m-hollow', 'The hollow', 'z-hollow'),
  marker('m-return', "The Highlanders' flank", 'z-flank'),
  marker('m-horses', 'The horse line', v(-220, -120), false),
  marker('m-wounded', 'The wounded man', v(-65, -135)),
  marker('m-runner', 'A man running for the horses', v(-185, -115)),
];

const paths: PathDef[] = [
  // The Legion dragoons ride at the skirmishers and come back.
  path('p-drive-in', [v(175, 175), v(55, 55), v(175, 175)]),
  // Pickens's men fall back around the American left, to the hollow.
  path('p-fall-left', [v(-40, 25), v(-5, -90), v(-125, -165)]),
  // The Continentals' retreat of about 50 paces.
  path('p-cont-back', [v(-105, -105), v(-140, -140)]),
  // The British dragoons after the militia, and Washington's cavalry on them.
  path('p-dragoons', [v(205, 50), v(-35, -120)]),
  path('p-wash', [v(-115, -190), v(-35, -120)]),
  // Morgan rides to the hollow to form the militia.
  path('p-morgan', [v(-85, -85), v(-120, -150)]),
  // Washington's cavalry charges the British rear.
  path('p-wash-charge', [v(-35, -120), v(60, 40), v(145, 190)]),
  path('p-tarleton', [v(225, 225), v(390, 390)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Nobody here is Native, so no `camp` is
// set. Everyone is essential: the wounded man is a scripted `casualty` action, never a player
// branch. The nine mounted riders are actors because a group cannot be mounted in the script's
// first build; the British riders start hidden and the Americans stand in the hollow.
// ---------------------------------------------------------------------------

const militiaActor = (
  id: string,
  name: string,
  x: number,
  z: number,
  behavior = 'idle',
): ActorDef => ({
  id,
  name,
  character: 'militia-man',
  side: 'patriot',
  spawn: at(x, z, 135),
  behavior,
  essential: true,
});

const actors: ActorDef[] = [
  militiaActor('capt-sc', 'A captain of your regiment', -195, -165),
  militiaActor('sgt-sc', 'A sergeant of your company', -205, -160),
  militiaActor('mate-1', 'An older man of your mess', -205, -165),
  militiaActor('mate-2', 'A young man of your mess', -210, -150),
  militiaActor('wounded-mil', 'A wounded militiaman', -35, 15, 'line-hold'),
  militiaActor('runner', 'A militiaman at the horses', -185, -115),
  {
    id: 'morgan',
    name: 'Brigadier General Daniel Morgan',
    character: 'civilian-gentleman',
    side: 'patriot',
    spawn: at(-85, -85, 135),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'morgan-daniel',
  },
  {
    id: 'pickens',
    name: 'Brigadier General Andrew Pickens',
    character: 'civilian-gentleman',
    side: 'patriot',
    spawn: at(-35, -20, 135),
    behavior: 'idle',
    mount: 'horse-bay',
    essential: true,
    historicalFigure: 'pickens-andrew',
  },
  {
    id: 'howard',
    name: 'Lt. Col. John Eager Howard',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-105, -105, 135),
    behavior: 'line-hold',
    essential: true,
    historicalFigure: 'howard-john-eager',
  },
  {
    id: 'washington',
    name: 'Lt. Col. William Washington',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-115, -190, 135),
    behavior: 'idle',
    mount: 'horse-bay',
    essential: true,
    historicalFigure: 'washington-william',
  },
  {
    id: 'wash-1',
    name: 'A rider of the 3rd Continental Dragoons',
    character: 'continental-dragoon',
    side: 'patriot',
    spawn: at(-115, -200, 135),
    behavior: 'idle',
    mount: 'horse-bay',
    essential: true,
  },
  {
    id: 'wash-2',
    name: 'A rider of the 3rd Continental Dragoons',
    character: 'continental-dragoon',
    side: 'patriot',
    spawn: at(-105, -195, 135),
    behavior: 'idle',
    mount: 'horse-bay',
    essential: true,
  },
  {
    id: 'tarleton',
    name: 'Lt. Col. Banastre Tarleton',
    character: 'british-dragoon-officer',
    side: 'british',
    spawn: at(225, 225, 315),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'tarleton-banastre',
    initial: false,
  },
  ...[
    ['legion-1', 200, 205],
    ['legion-2', 210, 195],
    ['legion-3', 190, 210],
  ].map(([id, x, z]): ActorDef => ({
    id: id as string,
    name: 'A dragoon of the British Legion',
    character: 'british-dragoon',
    side: 'british',
    spawn: at(x as number, z as number, 315),
    behavior: 'idle',
    mount: 'horse-bay',
    essential: true,
    initial: false,
  })),
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 25 for the militia, about 1 in 20 for the
// Continentals and about 1 in 40 for the British; the History Notes say so. The British are
// professionals who fight to the end, not villains.
// ---------------------------------------------------------------------------

const militiaGroup = (
  id: string,
  unit: string,
  count: number,
  x: number,
  z: number,
  extra: Partial<GroupDef> = {},
): GroupDef => ({
  id,
  side: 'patriot',
  unit,
  character: 'militia-man',
  loadout: ['militia-musket'],
  count,
  formation: 'line',
  spawn: at(x, z, 135),
  behavior: 'line-hold',
  npc: { troop: 'militia', fireAt: 50 },
  ...extra,
});

const britishGroup = (
  id: string,
  unit: string,
  character: string,
  count: number,
  x: number,
  z: number,
  extra: Partial<GroupDef> = {},
): GroupDef => ({
  id,
  side: 'british',
  unit,
  character,
  loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
  count,
  formation: 'line',
  spawn: at(x, z, 315),
  behavior: 'line-hold',
  initial: false,
  npc: { troop: 'regular', fireAt: 75 },
  ...extra,
});

const groups: GroupDef[] = [
  militiaGroup('g-mess', 'Your mess (3 shown)', 3, -205, -160, {
    formation: 'crowd',
    behavior: 'idle',
    countsAsLoss: true,
  }),
  militiaGroup(
    'g-sc',
    "Pickens's South Carolina militia (10 shown of several hundred)",
    10,
    -50,
    35,
    {
      loadout: ['militia-musket', 'powder-horn'],
      initial: false,
      npc: { troop: 'militia', fireAt: 50, breakAt: 0.5 },
    },
  ),
  militiaGroup('g-ga', 'Georgia volunteers on the left (4 shown)', 4, 20, -35, {
    initial: false,
    npc: { troop: 'militia', fireAt: 50, breakAt: 0.5 },
  }),
  militiaGroup('g-skirm', 'The picked riflemen (6 shown of some 60 or 70)', 6, 55, 55, {
    formation: 'skirmish',
    initial: false,
    npc: { troop: 'rifle', fireAt: 120 },
  }),
  {
    id: 'g-cont',
    side: 'patriot',
    unit: "Howard's Maryland and Delaware light infantry and Virginia riflemen (12 shown of about 320)",
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet'],
    count: 12,
    formation: 'line',
    spawn: at(-105, -105, 135),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'continental', fireAt: 50, breakAt: 0.6 },
  },
  militiaGroup(
    'g-va',
    "Virginia militia riflemen on the Continentals' flank (4 shown)",
    4,
    -160,
    -55,
    {
      loadout: ['militia-musket', 'bayonet'],
      initial: false,
    },
  ),
  militiaGroup('g-runners', 'Two militiamen beside the runner', 2, -190, -115, {
    loadout: [],
    formation: 'crowd',
    behavior: 'idle',
    npc: { troop: 'unarmed' },
  }),
  britishGroup(
    'g-center',
    'The British centre: light infantry and Legion infantry (10 shown)',
    'redcoat-light-infantry',
    10,
    145,
    190,
  ),
  britishGroup(
    'g-fus',
    'The 7th Royal Fusiliers, on the American left (6 shown)',
    'redcoat-line-infantry',
    6,
    220,
    115,
  ),
  britishGroup(
    'g-bguns',
    'The two grasshopper guns (6 gunners shown)',
    'redcoat-gunner',
    6,
    150,
    150,
    {
      loadout: ['grasshopper-3pdr'],
      npc: { troop: 'regular' },
    },
  ),
  britishGroup(
    'g-71',
    'The 71st Highlanders (8 shown of about 200), held in reserve',
    'british-highlander',
    8,
    205,
    320,
    {
      loadout: ['brown-bess-short', 'bayonet'],
    },
  ),
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions; dialogue runs inside its shots (tested).
// No figure is held in c-end, c-cherokee or c-stayed, and no body, wound or grave is shown.
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(-215, 3, -150), p3(-200, 2, -155), 5),
  shot(p3(-120, 6, -40), p3(-60, 2, 20), 14, p3(-100, 6, -20)),
  shot(p3(-190, 3, -140), p3(-210, 1, -175), 14),
  shot(p3(-250, 4, -205), p3(-200, 2, -155), 27, p3(-235, 4, -190)),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    // A lone figure standing in a thinning line as bayonets glint beyond the smoke. No blow, no body.
    id: 'c-stayed',
    dialogue: 'd-stayed',
    shots: [
      shot(p3(-60, 2, 40), p3(30, 2, 100), 8),
      shot(p3(-30, 3, 70), p3(40, 3, 120), 8),
      shot(p3(-60, 10, -20), p3(-40, 4, 30), 6),
    ],
  },
  {
    // The meadow in clear cold light after the fight: no figure is held and no body, wound or grave
    // is shown.
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      shot(p3(-60, 6, 40), p3(60, 2, 100), 18),
      shot(p3(0, 5, 0), p3(150, 3, 150), 18),
      shot(p3(-190, 3, -100), p3(-220, 1, -120), 18),
      shot(p3(-250, 8, -250), p3(-400, 2, -400), 18),
    ],
  },
  {
    // Landscape only: no figure held and no costume, ornament, building or grave for any Native
    // person, and no image of a Cherokee or Catawba person.
    id: 'c-cherokee',
    dialogue: 'd-cherokee',
    shots: [
      shot(p3(-100, 6, -20), p3(-40, 2, 30), 15),
      shot(p3(-300, 4, -300), p3(-420, 1, -420), 15),
      shot(p3(60, 5, 60), p3(180, 2, 180), 25),
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): five primary, three optional.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-camp',
    text: 'Join your mess at the fire',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-fire',
    completeWhen: inZone('z-fire'),
  },
  {
    id: 'o-take',
    text: "Take your place in Pickens's line",
    kind: 'primary',
    marker: 'm-line',
    completeWhen: inZone('z-line'),
  },
  {
    id: 'o-fire',
    text: 'Fire from the line as ordered',
    kind: 'primary',
    completeWhen: shots(2),
    failWhen: flag('ran-early'),
  },
  {
    id: 'o-hollow',
    text: 'Fall back to the hollow behind the second crest',
    kind: 'primary',
    marker: 'm-hollow',
    completeWhen: all(flag('n2-done'), not(flag('ran-horses')), inZone('z-hollow')),
    failWhen: flag('ran-horses'),
  },
  {
    id: 'o-return',
    text: "Go back in on the Highlanders' flank",
    kind: 'primary',
    marker: 'm-return',
    completeWhen: all(flag('n3-done'), not(flag('stayed-out')), inZone('z-flank')),
    failWhen: flag('stayed-out'),
  },
  {
    id: 'o-hold',
    text: 'Hold fire until they are close',
    kind: 'optional',
    marker: 'm-line',
    completeWhen: flag('held-fire'),
  },
  {
    id: 'o-runner',
    text: 'Turn a runner back to the hollow',
    kind: 'optional',
    marker: 'm-runner',
    completeWhen: all(flag('runner-turned'), inZone('z-hollow', 'runner')),
  },
  {
    id: 'o-wounded',
    text: 'Walk the wounded man to the hollow',
    kind: 'optional',
    marker: 'm-wounded',
    completeWhen: all(flag('carrying'), inZone('z-hollow', 'wounded-mil')),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. N2 `stay` is the what-if: tone dark, no grade, ending in a cutscene. Nothing here changes
// M23. Every other option and hesitate result ends with the node's `done` flag; the what-if sets
// none, because it ends the mission. All three nodes are design frames: no source records one
// militiaman choosing.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-line',
    prompt: 'The British are coming on with bayonets and drums. When do you fire?',
    speaker: 'capt-sc',
    options: [
      {
        id: 'hold',
        label: 'Hold fire until they are close',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary:
          'You held your fire until the British were close, as Pickens and Morgan had asked.',
        do: [say('d-n1-hold'), setFlag('held'), startTimer('t-close', 35), setFlag('n1-done')],
      },
      {
        id: 'early',
        label: 'Fire now, at long range',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: "You fired at long range, as many of Pickens's men did when they could not wait.",
        do: [
          say('d-n1-early'),
          setFlag('fired-early'),
          objectiveFailed('o-hold'),
          startTimer('t-close', 35),
          setFlag('n1-done'),
        ],
      },
      {
        id: 'break',
        label: 'Run for the horses before they reach you',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You ran for the horses before the British reached the line.',
        do: [
          say('d-n1-break'),
          setFlag('ran-early'),
          objectiveFailed('o-fire'),
          objectiveFailed('o-hold'),
          startTimer('t-close', 35),
          setFlag('n1-done'),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the man beside you fired, and you with him.',
      gradeWeight: -0.25,
      do: [
        say('d-n1-hesitate'),
        setFlag('fired-early'),
        objectiveFailed('o-hold'),
        startTimer('t-close', 35),
        setFlag('n1-done'),
      ],
    },
  },
  {
    id: 'n-fall',
    prompt: 'The British line is surging forward. The militia are to fall back. Which way?',
    speaker: 'sgt-sc',
    options: [
      {
        id: 'left',
        label: 'Fall back around the left with Pickens',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You fell back around the left with Pickens, as most of the militia did.',
        do: [
          say('d-n2-left'),
          setFlag('fell-left'),
          show('m-hollow'),
          behave('g-mess', 'follow:player'),
          setFlag('n2-done'),
        ],
      },
      {
        id: 'right',
        label: 'Fall back around the right flank',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You fell back around the right flank, as a lesser number did.',
        do: [
          say('d-n2-right'),
          setFlag('fell-right'),
          show('m-hollow'),
          behave('g-mess', 'follow:player'),
          setFlag('n2-done'),
        ],
      },
      {
        id: 'horses',
        label: 'Run for your horse',
        tone: 'dark',
        historical: true,
        gradeWeight: -0.75,
        summary: 'You ran for your horse, as many of the militia did.',
        do: [
          say('d-n2-horses'),
          setFlag('ran-horses'),
          objectiveFailed('o-hollow'),
          show('m-horses'),
          setFlag('n2-done'),
        ],
      },
      {
        // The what-if: the sheet's "stay and fight". It is never scored.
        id: 'stay',
        label: 'Stay in the line and fight it out',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You stayed in the line as the British reached it.',
        do: [cutscene('c-stayed'), end('o-wi-stayed')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant drove you left.',
      gradeWeight: -0.25,
      do: [
        say('d-n2-hesitate'),
        setFlag('fell-left'),
        show('m-hollow'),
        behave('g-mess', 'follow:player'),
        setFlag('n2-done'),
      ],
    },
  },
  {
    id: 'n-turn',
    prompt: 'Morgan is forming the militia behind the hill. What do you do?',
    speaker: 'sgt-sc',
    options: [
      {
        id: 'reform',
        label: 'Re-form behind the Continentals and go back with Pickens',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You re-formed behind the Continentals and went back in with Pickens's men.",
        do: [
          say('d-n3-reform'),
          setFlag('reformed'),
          show('m-return'),
          startTimer('t-turn', 20),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'flank',
        label: "Go back alone, round the right, at the Highlanders' flank",
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: "You went back round the right on your own, at the Highlanders' flank.",
        do: [
          say('d-n3-flank'),
          setFlag('flank-alone'),
          show('m-return'),
          startTimer('t-turn', 20),
          setFlag('n3-done'),
        ],
      },
      {
        id: 'out',
        label: 'Stay out of the line',
        tone: 'dark',
        historical: true,
        gradeWeight: -0.75,
        summary: 'You stayed out of the line after the turn.',
        do: [
          say('d-n3-out'),
          setFlag('stayed-out'),
          objectiveFailed('o-return'),
          startTimer('t-turn', 20),
          setFlag('n3-done'),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant drove you back in.',
      gradeWeight: -0.25,
      do: [
        say('d-n3-hesitate'),
        setFlag('reformed'),
        show('m-return'),
        startTimer('t-turn', 20),
        setFlag('n3-done'),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene or card is a hold, so the actions after it wait
// for it to end. Alertness (ADR 0020 decision 7): 0 at the camp, 2 from the dawn card, 3 from the
// British rush (live fire), 0 at the surrender. Scripted wounds are `casualty` actions and never
// count toward `losses`. `o-fire` is switched on by its own trigger so a player who ran in N1 does
// not bring a failed objective back to life.
// ---------------------------------------------------------------------------

const DAWN_CARD: Action = {
  do: 'showCard',
  card: card('1781-01-17', 'January 17, 1781', 'The Cowpens', 'South Carolina'),
  text: 'Clear and bitterly cold.',
  seconds: 4,
};

const triggers: MissionDef['triggers'] = [
  {
    id: 'tr-start',
    when: objective('o-camp', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(0),
      env(1, 17),
      show('m-fire'),
      sound('snd-camp-night'),
      say('d-camp'),
    ],
  },
  {
    id: 'tr-fire',
    when: all(inZone('z-fire'), done('d-camp')),
    do: [hide('m-fire'), env(8, 3), startTimer('t-night', 10)],
  },
  {
    id: 'tr-alarm',
    when: timer('t-night'),
    do: [
      env(4, 5.7),
      checkpoint('cp-fire'),
      spawn('g-sc'),
      spawn('g-ga'),
      spawn('g-skirm'),
      spawn('g-cont'),
      spawn('g-va'),
      objectiveOn('o-take'),
      show('m-line'),
      behave('mate-1', 'follow:player'),
      behave('mate-2', 'follow:player'),
      behave('g-mess', 'follow:player'),
      behave('capt-sc', 'goto:m-line'),
      behave('sgt-sc', 'goto:m-line'),
      sound('snd-hooves-road'),
      say('d-alarm'),
    ],
  },
  {
    id: 'tr-dawn',
    when: all(done('d-alarm'), inZone('z-line')),
    do: [
      DAWN_CARD,
      env(6, 6.7),
      checkpoint('cp-dawn'),
      hide('m-line'),
      alertness(2),
      spawn('g-center'),
      spawn('g-fus'),
      spawn('g-bguns'),
      spawnActor('tarleton'),
      spawnActor('legion-1'),
      spawnActor('legion-2'),
      spawnActor('legion-3'),
      objectiveOn('o-hold'),
      behave('g-skirm', 'skirmish'),
      behave('legion-1', 'ride:p-drive-in'),
      behave('legion-2', 'ride:p-drive-in'),
      behave('legion-3', 'ride:p-drive-in'),
      sound('snd-rifle-crack'),
      sound('snd-hooves-road'),
      say('d-dawn'),
    ],
  },
  {
    id: 'tr-rush',
    when: done('d-dawn'),
    do: [
      alertness(3),
      env(3, 7.1),
      show('m-brit-line'),
      behave('g-center', 'line-advance:m-close'),
      behave('g-fus', 'line-advance:m-close'),
      sound('snd-drum-muster'),
      sound('snd-grasshopper-gun'),
      sound('snd-huzza-regulars'),
      // E-19: the two guns open on the militia (canister once the line is close).
      behave('g-bguns', 'gun-drill'),
      say('d-rush'),
    ],
  },
  { id: 'tr-n1', when: done('d-rush'), do: [startChoice('n-line')] },
  {
    id: 'tr-held',
    when: all(timer('t-close'), not(shots(1)), not(flag('ran-early'))),
    do: [setFlag('held-fire')],
  },
  {
    // Any shot before the close zone fails the hold: the captain says "Nobody fires" at dawn.
    id: 'tr-early-shot',
    when: all(objective('o-hold', 'active'), shots(1), not(timer('t-close'))),
    do: [setFlag('fired-early'), objectiveFailed('o-hold')],
  },
  {
    id: 'tr-volleys',
    when: timer('t-close'),
    do: [
      behave('g-center', 'line-hold'),
      behave('g-fus', 'line-hold'),
      behave('g-sc', 'volley-by-subdivision'),
      behave('g-ga', 'volley-by-subdivision'),
      despawn('g-skirm'),
      sound('snd-volley-bridge-militia'),
      sound('snd-volley-regulars'),
      startTimer('t-volleys', 25),
      say('d-volleys'),
    ],
  },
  {
    id: 'tr-fire-on',
    when: all(timer('t-close'), not(flag('ran-early'))),
    do: [objectiveOn('o-fire')],
  },
  {
    id: 'tr-charge',
    when: timer('t-volleys'),
    do: [
      checkpoint('cp-line'),
      objectiveOn('o-hollow'),
      behave('g-center', 'charge-bayonet:m-line'),
      behave('g-fus', 'charge-bayonet:m-line'),
      spawn('g-71'),
      behave('g-71', 'line-advance:m-return'),
      behave('g-sc', 'retreat:p-fall-left'),
      behave('g-ga', 'retreat:p-fall-left'),
      behave('wounded-mil', 'retreat:p-fall-left'),
      behave('pickens', 'ride:p-fall-left'),
      sound('snd-huzza-regulars'),
      sound('snd-bagpipes-distant'),
      say('d-charge'),
    ],
  },
  { id: 'tr-n2', when: done('d-charge'), do: [startChoice('n-fall')] },
  {
    id: 'tr-dragoons',
    when: any(done('d-n2-left'), done('d-n2-right'), done('d-n2-horses'), done('d-n2-hesitate')),
    do: [
      startTimer('t-dragoons', 180),
      startTimer('t-wash', 12),
      objectiveOn('o-runner'),
      objectiveOn('o-wounded'),
      show('m-runner'),
      behave('legion-1', 'ride:p-dragoons'),
      behave('legion-2', 'ride:p-dragoons'),
      behave('legion-3', 'ride:p-dragoons'),
      sound('snd-hooves-road'),
      say('d-dragoons'),
    ],
  },
  {
    id: 'tr-wound',
    when: inZone('z-wounded', 'wounded-mil'),
    do: [{ do: 'casualty', target: 'wounded-mil', state: 'wounded' }, show('m-wounded')],
  },
  {
    id: 'tr-wash',
    when: timer('t-wash'),
    do: [
      behave('washington', 'ride:p-wash'),
      behave('wash-1', 'ride:p-wash'),
      behave('wash-2', 'ride:p-wash'),
      behave('legion-1', 'flee:m-brit-line'),
      behave('legion-2', 'flee:m-brit-line'),
      behave('legion-3', 'flee:m-brit-line'),
      sound('snd-bugle-charge'),
    ],
  },
  {
    id: 'tr-wounded',
    when: interact('wounded-mil'),
    do: [
      hide('m-wounded'),
      { do: 'pair', kind: 'assist', actor: 'wounded-mil', with: ['player'] },
      setFlag('carrying'),
      say('d-wounded'),
    ],
  },
  {
    id: 'tr-runner',
    when: interact('runner'),
    do: [
      hide('m-runner'),
      setFlag('runner-turned'),
      behave('runner', 'follow:player'),
      behave('g-runners', 'follow:player'),
      say('d-runner'),
    ],
  },
  {
    // The pair would otherwise cap the player's pace through the turn; it ends in the hollow.
    id: 'tr-wounded-safe',
    when: all(flag('carrying'), inZone('z-hollow', 'wounded-mil')),
    do: [{ do: 'unpair', actor: 'wounded-mil' }],
  },
  {
    id: 'tr-hollow',
    when: all(flag('n2-done'), inZone('z-hollow')),
    do: [
      cancelTimer('t-dragoons'),
      checkpoint('cp-hollow'),
      objectiveOn('o-return'),
      behave('g-cont', 'retreat:p-cont-back'),
      behave('g-va', 'retreat:p-cont-back'),
      behave('morgan', 'ride:p-morgan'),
      say('d-hollow'),
    ],
  },
  { id: 'tr-n3', when: done('d-hollow'), do: [startChoice('n-turn')] },
  {
    id: 'tr-turn',
    when: timer('t-turn'),
    do: [
      behave('g-cont', 'charge-bayonet:m-brit-line'),
      behave('g-va', 'charge-bayonet:m-brit-line'),
      behave('g-sc', 'line-advance:m-return'),
      behave('g-ga', 'line-advance:m-return'),
      behave('washington', 'ride:p-wash-charge'),
      behave('wash-1', 'ride:p-wash-charge'),
      behave('wash-2', 'ride:p-wash-charge'),
      sound('snd-volley-regulars'),
      sound('snd-bugle-charge'),
      startTimer('t-turn-end', 48),
      say('d-turn'),
    ],
  },
  {
    // The British yield with the engine's `surrender` behaviour: they stop firing, put the arms
    // down and are nobody's target. No branch lets the player harm a man who has given up.
    id: 'tr-surrender',
    when: timer('t-turn-end'),
    do: [
      behave('g-center', 'surrender'),
      behave('g-fus', 'surrender'),
      behave('g-71', 'surrender'),
      behave('g-bguns', 'surrender'),
      behave('tarleton', 'ride:p-tarleton'),
      alertness(0),
      setFlag('surrendered'),
      say('d-surrender'),
    ],
  },
  { id: 'tr-end', when: done('d-surrender'), do: [env(3, 9), cutscene('c-end')] },
  { id: 'tr-cherokee', when: done('d-end'), do: [env(3, 12), cutscene('c-cherokee')] },
  { id: 'tr-finish', when: done('d-cherokee'), do: [end('o-pass-turn')] },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` stay within the 200-word card cap,
// with the honest limits in their own block. Every figure is given with the source that gives it.
// No nation reviewed this mission, and no text here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 17 January 1781 Brigadier General Daniel Morgan beat Lieutenant Colonel Banastre Tarleton at the Cowpens, a cattle pasture in upper South Carolina. Morgan put riflemen in front, Andrew Pickens's militia 150 yards behind them with orders to fire and fall back, and the Continentals on a crest behind. The fight began at about sunrise and ended in under an hour. The militia fell back, the Continentals turned and fired, and the British line broke. The Park Service counts 110 British dead and 12 Americans killed; the Trust counts 25.";

const DRAMATIZED: string[] = [
  'The militiaman, his captain, his sergeant, his mess, the wounded man and the runner, and every line they speak, are invented.',
  'The British approach is folded from about 400 yards to 250 metres, and the map shows dozens of men where there were hundreds.',
  'The three choices are game frames. No source records one militiaman choosing among them.',
  'Morgan\'s two lines and Pickens\'s "Fire" are the words the Park Service and Fleming print for them; Fleming names no source for "Fire". The words of Howard, Washington and Tarleton reach you through the narrator.',
  'The wounded man, the runner and the British pause for two volleys are staged.',
];

const LIMITS: string[] = [
  "Fleming's handbook (1988) is the main narrative. It is a public history with no notes, and it prints the words of Morgan, Pickens, Howard, Washington and the militiamen without naming where they come from. Young's and Collins's memoirs were written decades later. Morgan's, Howard's, Anderson's, Brandon's and Tarleton's own words reach the game through the Trust's transcription of Morgan's letter and the Journal of the American Revolution article.",
  'Casualties are not agreed. Americans: 12 killed and 60 wounded, a count Morgan "received from those reporting directly to him" (the Park Service); 25 killed and 124 wounded (the Trust); Fleming says 12 were killed, "though many more died later of wounds", and that 62 needed care. British: 110 dead, with 10 officers (the Park Service, Fleming); over 200 wounded; captured 500 (the Park Service\'s park page), "around 600" (its articles page), "some 530" (Fleming), 502 privates and 29 officers (Morgan\'s letter). The game gives the Park Service\'s and the Trust\'s counts side by side.',
  'The militia\'s order. Two volleys (the Park Service, the Trust); "two or three shots" (Fleming); "three fires" (Young, recalling Morgan); one fire (Collins); only one third to fire at a time (Brandon); "a Fire by Regiments retreating agreable to their Orders" (Morgan\'s letter). The number of lines also differs: three (the Park Service, the Trust), two (Tarleton and others), one (Morgan\'s letter). The game shows three groups and says the order was two volleys.',
  'Strength. The Trust: 1,065 Americans and 1,150 British. Fleming: about 830 Americans, 320 of them Continentals, and Tarleton thought he faced about 1,800. The Park Service says more than two thousand men fought. The game prints no strength.',
  'The order to face about. Howard wrote that he ordered the company on his right "to change its front", that the rest of the line "faced about and retreated but in perfect order", and that Morgan then ordered the retreat to Washington\'s horse, which he called "accidental". Fleming has a Virginia captain\'s wheel to the rear taken as a retreat, and Morgan, "thunderstruck", asking "Are you beaten?". The Park Service says Howard\'s order to face slightly right was misunderstood. Morgan wrote only that "We retired in good Order about 50 Paces". Howard\'s retreat was about 100 yards, Morgan\'s about 50 paces. The game gives each and picks none.',
  "The skirmish dragoons. Fleming: 15 of 50 were lost. The Park Service: Lawrence Babits thinks the traditional figure of 15 is wrong, and counts 18 dragoons lost in the clash with Washington's cavalry.",
  "Where the 71st stood. Morgan's letter has the first battalion opposed to the American right from the start; Fleming has the Highlanders in reserve about 150 yards behind the Fusiliers and committed late on the British left. The game follows Fleming.",
  'Pickens\'s parole. The Trust: he accepted a parole after Charleston and "returned to battle" after Loyalists burned his home. Fleming: he kept his parole until a British proclamation would have forced everyone to enlist, then called out his regiment (about 70 men came), and he also writes that the men who turned out for Pickens, "like their leader", were "violators of their paroles, liable to instant execution if captured". The two Fleming statements sit uneasily together. The game says only that the men were "liable to instant execution if captured", as Fleming writes.',
  'The ground. The field was "some 500 yards long and just as wide" (the Park Service) and the game folds the British approach from about 400 yards to 250 metres. The two crests (about 50 paces apart) and the hollow come from Fleming and the Trust. A query of the USGS 3D Elevation Program gives about 23 m of relief across a block 1.2 by 1.1 km and cannot resolve the crests. The park has restored the meadow to its 1781 look; it is restored, not preserved. Fleming\'s prologue says "marsh on one side" and his guide says there was no swamp nearby; the game has none.',
  'Time and light. Tarleton marched at about two in the morning (the Park Service) or about three (Fleming). The sunrise, first light and moon are computed, and no page opened gives them. "Clear and bitterly cold" is the Park Service\'s.',
  'The surrender. Morgan\'s letter says "not a man was killed, wounded or even insulted after he surrendered". Fleming says the American line cried "Give them Tarleton\'s quarter", remembering the Waxhaws, and that Morgan rode in and ordered the men to let the enemy live. The Park Service says Tarleton "was said to have continued the fight against remnants of the Continental Army trying to surrender" at the Waxhaws and that, "according to tradition", his refusal of quarter gave the cry its name. The Trust says he was "alleged" to have attacked men who were trying to surrender. Whether it was policy or a loss of control is argued; this game does not settle it.',
  'The Native content. (a) No page opened places a Native fighter at Cowpens: the Park Service\'s battle pages and its article on minorities name none. (b) Fleming has Morgan call, "They give us the British haloo, boys. Give them the Indian haloo," and the Park Service writes that he "said to give them the Indian halloo back"; the phrase is a settler\'s word for a yell, and it is in no caption. (c) Fleming also mentions an unnamed "Indian incursion on the western frontier" in December 1780, and a Cherokee name for Pickens with no Cherokee source; neither is used. (d) The Trust says Pickens served in the autumn of 1776 in an expedition that destroyed dozens of Cherokee towns, and later built Hopewell Plantation, "a frequent site of negotiations with Native American tribes". The Cherokee Nation\'s history page, read on 2026-12-08, names no event of 1776, and the card says so; a Cherokee account of that campaign is theirs to tell and none was found. (e) The Catawba Indian Nation\'s page names no battle and no person in the war, and has no text hit for Cowpens. (f) The Eastern Band of Cherokee Indians\' government site (ebci.com) returned an expired certificate on 2026-12-08, 2026-12-09 and 2026-12-10, so it was not read. The Band\'s tourism site (visitcherokeenc.com, footer "copyright 2026 Eastern Band of Cherokee Indians") was read on 2026-12-10, and its About Us page is the card\'s only source for the Band: the card quotes two fragments and gives no account of the war, and the page does not describe the 1776 campaign. Today the Cherokee Nation and the United Keetoowah Band of Cherokee Indians in Oklahoma are sovereign nations, as their own pages say, and the Catawba Indian Nation has its lands in York County, South Carolina.',
  "Black soldiers and enslaved people. The Park Service says it can document \"fifteen black males who fought with the Americans\" and lists fourteen names. Edward Harris filed a pension application on 19 November 1852 and said he and his parents were free; Andrew Ferguson was about 15 and was wounded at Guilford Courthouse; Dick Pickens was Andrew Pickens's servant and stayed in the rear; Record Primes, a free man of color, said he was wounded in the head at Camden, and his claim was denied for want of six months' proof. These are late statements and no muster roll was opened. The Park Service cannot document the boy of the painting who saved Washington. About 70 enslaved people were with the British baggage (Fleming), and Morgan's list of captured property includes \"ten negroes\" (the Park Service's extract). Cornwallis's order of 16 January treats Pickens's enslaved people as property to be seized (Fleming). None appears on screen.",
  'The wounded man and the runner are the game\'s. Fleming says 62 Americans needed care, the Park Service that the wounded were taken to the house of Dr. Robert Nelson, about five miles off, and Fleming that many militiamen "decided that Cowpens was unsafe and leaped on their horses and departed". No source names a man carried by a militiaman or a man turned back from the horses.',
];

const SOURCES: SourceRef[] = [
  NPS_PARK,
  NPS_ARTICLE,
  NPS_48,
  NPS_MINORITIES,
  ABT_BATTLE,
  ABT_MORGAN,
  ABT_PICKENS,
  FLEMING,
  JAR_COWPENS,
  CHEROKEE,
  EBCI,
  UKB,
  CATAWBA,
];

export const M22: MissionDef = {
  schemaVersion: 3,
  id: 'a6-cowpens',
  act: 6,
  order: 22,
  title: 'Cowpens',
  date: { start: '1781-01-16', end: '1781-01-17', label: 'January 16, 1781, dusk' },
  place: { name: 'The Cowpens', region: 'South Carolina', lat: 35.134, lon: -81.815 },
  role: MILITIAMAN,
  targetMinutes: [10, 12],
  map: {
    pack: 'set-09-carolinas',
    terrain: 'set-09-carolinas-m2',
    sizeMeters: [950, 950],
    // Faces the mess fire at z-fire (-210, -175), 21 m away: the swale and the fires are ahead at the start.
    spawn: at(-200, -155, 333),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 17, weather: 'clear', season: 'winter' },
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
        'You died at the Cowpens. Morgan reported about 12 Americans killed and the Trust gives 25; the sources do not agree.',
    },
    {
      id: 'fc-ridden',
      when: all(timer('t-dragoons'), not(inZone('z-hollow'))),
      outcome: 'o-fail-ridden',
      message:
        "The British dragoons overtook you in the open before you reached the hollow. Washington's cavalry struck them, too late for you.",
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The camp at dusk, before the fire' },
    { id: 'cp-fire', label: 'The camp in the dark before dawn, before the run' },
    { id: 'cp-dawn', label: 'The line at first light, before the British form' },
    { id: 'cp-line', label: 'The line as the British charge, before the choice' },
    { id: 'cp-hollow', label: 'The hollow, before the choice' },
  ],
  outcomes: [
    {
      id: 'o-pass-turn',
      kind: 'pass',
      title: 'The Turn',
      summary:
        "You fell back to the hollow and the line turned. By the Park Service's count over 100 British were killed and 500 to 600 captured, and Morgan reported about 12 Americans killed.",
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed at the Cowpens',
      summary:
        'You died at the Cowpens. Morgan reported about 12 Americans killed and 60 wounded; the Trust gives 25 and 124.',
    },
    {
      id: 'o-fail-ridden',
      kind: 'fail',
      title: 'Ridden Down',
      summary:
        'The British dragoons overtook you in the open before you reached the hollow. Fleming says Washington\'s cavalry struck them, and that Collins thought "my hide is in the loft."',
    },
    {
      id: 'o-wi-stayed',
      kind: 'whatif',
      title: 'The Line',
      summary:
        "You stayed in the line as the British reached it. Brandon wrote that the shock of the British drove his men back a hundred yards. Morgan's plan needed the militia alive and behind the Continentals.",
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 30 },
      { metric: 'optional', weight: 20 },
      { metric: 'choices', weight: 30 },
      { metric: 'casualties', weight: 20, maxLosses: 3 },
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
