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
  Weather,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M23, Redoubt 10 (14 to 19 October 1781, Yorktown, Virginia). Source of truth for the beats,
 * numbers and wording is docs/missions/m23-redoubt-10.md; the dialogue ids below (d-trench,
 * d-signal ...) are the script's ids, and the data notes and deviations are in its section 17.
 * Rulings: docs/decisions/0011 (approved list), 0017 (no playable atrocity, enslaved people as
 * witnesses, no invented lines for real people), 0019 and 0020 (decisions 7 to 13), 0021 (neutral
 * wording), 0022 (Native content from published sources only), 0023 (captions with `to`) and 0026
 * (the rulings on this script: N3's third option is `leave` with no invented cry, no Native content,
 * no woman at the trench, fog after dark, the Rhode Island light company at Rees's count).
 *
 * Two maps and one segment. Stage one is the Redoubts crop (set #10, crop m1, 1000 x 800 m =
 * 0.80 km2); the stage `st-field` is a bounded Surrender Field cutscene stage (crop m2, 800 x 625 m
 * = 0.50 km2) entered by `enterStage`; the segment `seg-french` puts the player in the boots of a
 * Gâtinais grenadier at Redoubt 9 on the same evening. The player is a private in a light company
 * of Gimat's battalion (composite, male) with a musket he starts the mission without a charge in
 * (Hamilton's "unloaded arms": `RoleDef.loaded: false` plus a `weaponLock` on reloading) and a
 * bayonet. Coordinates are map-local metres, origin at the crop centre, +x east, +z south (-z
 * north), heading 0 = north, clockwise; the York River is the north edge, the British main line
 * lies about 380 m to the west, and every position is a blockout value until the park's plans are
 * read. The American approach is folded from about 400 m to about 180 m.
 *
 * Native people: none (ADR 0026 item 5). No Native actor, group, role, card or word exists, so no
 * `camp` is set. The enslaved and the free Black people at Yorktown sit on narrator-only cards
 * (`c-cards`) with every source named; none speaks. No line puts invented words in the mouth of a
 * real person: Count de Deux-Ponts's "Vive le Roi!" and the Hessian sentry's "Werda?" are words his
 * own narrative gives.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M23 would unlock after M22 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m23.test.ts.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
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
const objective = (id: string, state: 'active' | 'complete' | 'failed'): Condition => ({
  kind: 'objective',
  objective: id,
  state,
});
const fired: Condition = { kind: 'playerFired' };
const spotted = (by: string): Condition => ({ kind: 'spotted', by });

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
const env = (weather: Weather, hourValue: number, transitionSeconds: number): Action => ({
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
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };
const startChoice = (node: string): Action => ({ do: 'startChoice', node });
const wound = (target: string): Action => ({ do: 'casualty', target, state: 'wounded' });
const lockReload = (on: boolean): Action => ({ do: 'weaponLock', reload: on });

// ---------------------------------------------------------------------------
// Sources named on caption lines. Wording was checked against the raw text of the page, handbook
// or transcription named here on 2026-12-08 (MD-23a), and the History Notes name what was not
// re-read (the Redoubt 10 marker's caption on HMDB, which refused a fetch).
// ---------------------------------------------------------------------------

const HATCH: SourceRef = {
  title:
    'Charles E. Hatch Jr., Yorktown and the Siege of 1781, National Park Service Historical Handbook 14 (1954, revised 1957), Project Gutenberg eBook 54080',
  url: 'https://www.gutenberg.org/ebooks/54080',
};
const SB_H: SourceRef = {
  title:
    'Charles E. Hatch Jr. and Thor Borresen, Yorktown: Climax of the Revolution, National Park Service Source Book 1, chapter 7 (Thacher on the bombardment)',
  url: 'https://npshistory.com/series/source/1/sb1h.htm',
};
const SB_I: SourceRef = {
  title:
    "National Park Service Source Book 1, chapter 8 (the assault on Redoubts 9 and 10: Deux-Ponts, Hamilton's report)",
  url: 'https://npshistory.com/series/source/1/sb1i.htm',
};
const SB_N: SourceRef = {
  title: 'National Park Service Source Book 1, chapter 13 (Thacher on the surrender)',
  url: 'https://npshistory.com/series/source/1/sb1n.htm',
};
const SB_O: SourceRef = {
  title: 'National Park Service Source Book 1, chapter 14 (Lafayette, 20 October)',
  url: 'https://npshistory.com/series/source/1/sb1o.htm',
};
const SB_P: SourceRef = {
  title: "National Park Service Source Book 1, chapter 15 (Washington's General Order)",
  url: 'https://npshistory.com/series/source/1/sb1p.htm',
};
const ABT_FIX: SourceRef = {
  title: "American Battlefield Trust, Fix Bayonets: The Revolution's Climactic Assault at Yorktown",
  url: 'https://www.battlefields.org/learn/articles/fix-bayonets-revolutions-climactic-assault-yorktown',
};
const ABT_BATTLE: SourceRef = {
  title: 'American Battlefield Trust, Yorktown Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/yorktown',
};
const JAR_REDOUBTS: SourceRef = {
  title:
    "Journal of the American Revolution, Kim Burdick, What They Saw and Did at Yorktown's Redoubts 9 and 10 (7 April 2020)",
  url: 'https://allthingsliberty.com/2020/04/what-they-saw-and-did-at-yorktowns-redoubts-9-and-10/',
};
const NPS_SIEGE: SourceRef = {
  title: 'National Park Service, Colonial National Historical Park, History of the Siege',
  url: 'https://home.nps.gov/york/learn/historyculture/history-of-the-siege.htm',
};
const NPS_JAMES: SourceRef = {
  title: 'National Park Service, James Lafayette: A Legacy of Courage and Espionage',
  url: 'https://www.nps.gov/articles/000/james-lafayette-a-legacy-of-courage-and-espionage.htm',
};
const ABT_ARMISTEAD: SourceRef = {
  title: 'American Battlefield Trust, James Armistead Lafayette',
  url: 'https://www.battlefields.org/learn/biographies/james-armistead-lafayette',
};
const ABT_LINCOLN: SourceRef = {
  title: 'American Battlefield Trust, Benjamin Lincoln',
  url: 'https://www.battlefields.org/learn/biographies/benjamin-lincoln',
};
const ABT_REES: SourceRef = {
  title:
    'American Battlefield Trust, John U. Rees, "Negro, Mulatto, or Indian man slave[s]": African Americans in the Rhode Island Regiments, 1775-1783',
  url: 'https://www.battlefields.org/learn/articles/negro-mulatto-or-indian-man-slaves-african-americans-rhode-island-regiments-1775-1783',
};
const HMDB: SourceRef = {
  title:
    'Historical Marker Database, Redoubt 10, 1781 Siege of Yorktown (transcription of the National Park Service marker, Colonial National Historical Park)',
  url: 'https://www.hmdb.org/m.asp?m=10838',
};
const WAYMARK: SourceRef = {
  title:
    'Waymarking, Redoubt 10 - 1781 Siege of Yorktown (WM133EH), a second transcription of the marker',
  url: 'https://www.waymarking.com/waymarks/WM133EH_Redoubt_10_1781_Siege_of_Yorktown_Yorktown_VA',
};
const ARI: SourceRef = {
  title: 'American Revolution Institute, African American Soldiers',
  url: 'https://www.americanrevolutioninstitute.org/african-american-soldier/',
};
const URWIN: SourceRef = {
  title:
    "Journal of the American Revolution, Gregory J. W. Urwin, The Yorktown Tragedy: Washington's Slave Roundup (19 October 2021)",
  url: 'https://allthingsliberty.com/2021/10/the-yorktown-tragedy-washingtons-slave-roundup/',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted and whispered lines carry `delivery`; `to` names
// the listener (ADR 0023, a group-addressed line names the group's lead actor). Durations are the
// engine's own formula, so no line sets durationMs. Every line a composite speaks (the sergeants,
// the mates, the wounded man, the surrendering soldier, the French mate) is invented and the History
// Notes say so. The two real-person lines are attested words: Deux-Ponts's "Vive le Roi!" and the
// Hessian sentry's "Werda?" (the sentry is a composite; the word is Deux-Ponts's report of it).
// Hamilton, Laurens, Gimat, Campbell, Washington, Rochambeau, O'Hara and Lincoln speak nowhere.
// The number of Native speakers is zero, and no enslaved or Black soldier speaks.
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
const whisper = { delivery: 'whisper' as const };

const dialogue: Record<string, CaptionLine[]> = {
  'd-intro': [
    nar(
      'On 5 September a French fleet met a British fleet off the Virginia Capes. The Park Service says the damaged British ships sailed back to New York, and the French stayed and blockaded the bay.',
      NPS_SIEGE,
    ),
    nar(
      "Lord Cornwallis's army sat in Yorktown and across the river at Gloucester Point. The allies marched from Williamsburg on 28 September and began to dig.",
      NPS_SIEGE,
    ),
    nar(
      "By 11 October the allied guns had nearly silenced the British guns. That night the allies began a second trench, about 400 yards from the British line by the Park Service's figure.",
      NPS_SIEGE,
    ),
    nar(
      'The new trench could not reach the river while two small forts stood in the way, Redoubts 9 and 10. They had to be taken by force.',
      NPS_SIEGE,
    ),
    nar(
      "You are a private in the light infantry of Lafayette's division. It is the evening of 14 October 1781, and you are in the trench.",
    ),
  ],
  'd-trench': [
    l(
      'sgt-lt',
      'Fall in by files. Colonel Hamilton has the column. We take the redoubt by the river, and we take it with the bayonet.',
      'determined',
      { to: 'player' },
    ),
    l(
      'sgt-lt',
      'Fix bayonets. Draw your charges. Nothing in the barrel and nothing in the pan. A shot gives us away.',
      'determined',
      { to: 'mate-1' },
    ),
    l(
      'mate-1',
      'They will hear us before they see us. Walk soft and keep your mouth shut.',
      'neutral',
      { to: 'player' },
    ),
    nar(
      "Hamilton's report says the right column was Gimat's battalion and his own, under Major Fish, with a van guard of twenty men and a party of sappers and miners ahead of it.",
      SB_I,
    ),
    nar(
      'Sergeant Joseph Plumb Martin wrote that the watchword was "Rochambeau", which said quickly sounded like "rush-on-boys."',
      JAR_REDOUBTS,
    ),
    l(
      'mate-2',
      'Rochambeau. Rush on, boys. I will say it a hundred times and still lose it in the ditch.',
      'afraid',
      { to: 'player' },
    ),
    nar(
      'Captain Stephen Olney of Rhode Island remembered that Washington spoke to the light infantry, "admonishing us to act the part of firm and brave soldiers."',
      JAR_REDOUBTS,
    ),
  ],
  'd-n1-silent': [l('sgt-lt', 'Good. Empty is empty. Keep it quiet.', 'neutral', { to: 'player' })],
  'd-n1-ditch': [
    l('sgt-lt', 'Empty until the ditch, then. Not a click before.', 'neutral', { to: 'player' }),
    nar(
      'Olney wrote that two of his men, John Strange and Benjamin Bennett, loaded their guns in the ditch and fired on the garrison, "who part ran away and some surrendered."',
      JAR_REDOUBTS,
    ),
  ],
  'd-n1-lag': [
    l(
      'sgt-lt',
      'Second rank, then. The van goes first, and the van eats the first fire.',
      'contempt',
      { to: 'player' },
    ),
  ],
  'd-n1-hesitate': [l('sgt-lt', 'Empty, I said. Do it now.', 'angry', { to: 'player' })],
  'd-shot': [
    nar(
      'The American Battlefield Trust writes that secrecy was paramount, and that "a single accidental musket shot could sink the whole operation."',
      ABT_FIX,
    ),
    nar(
      'In this ending a shot goes off at two hundred yards, the garrison wakes and the column is stopped in the open. No source says this happened. It is a game frame.',
    ),
  ],
  'd-signal': [
    nar(
      'Count de Deux-Ponts wrote that "the six shells were fired at last." Martin remembered three shells "with their fiery trains mounting the air." The two accounts differ.',
      JAR_REDOUBTS,
    ),
    l('sgt-lt', 'Up. Up.', 'determined', { ...whisper, to: 'mate-1', attested: JAR_REDOUBTS }),
  ],
  'd-approach': [
    nar('Hamilton\'s report says: "we advanced in two columns with unloaded arms."', SB_I),
    nar(
      'Olney wrote that many men were "no doubt, thinking, that less than one quarter of a mile would finish the journey of life with them."',
      JAR_REDOUBTS,
    ),
    l('mate-1', 'Mind the holes. The shells have torn the ground up.', 'neutral', {
      ...whisper,
      to: 'player',
    }),
    nar(
      'Martin wrote that men fell into the holes the big shells had made, "sufficient to bury an ox in."',
      JAR_REDOUBTS,
    ),
    nar(
      "Lieutenant Colonel John Laurens takes about eighty men around to the rear of the work, the Trust says, to cut off the garrison's retreat.",
      ABT_FIX,
    ),
    l('sgt-lt', 'Close up. No talking.', 'determined', { ...whisper, to: 'mate-1' }),
  ],
  'd-discovered': [
    nar(
      'Martin wrote: "Just as we arrived at the abatis, the enemy discovered us and directly opened a sharp fire upon us."',
      JAR_REDOUBTS,
    ),
    nar(
      'Olney wrote that when the enemy fired, "our men broke silence and huzzaed."',
      JAR_REDOUBTS,
    ),
    l('sgt-lt', 'Rush on, boys!', 'determined', { ...shout, to: 'mate-1', attested: JAR_REDOUBTS }),
  ],
  'd-n2-over': [
    l('sgt-lt', 'Over it! Do not wait for the axes!', 'determined', { ...shout, to: 'player' }),
    nar(
      'Hamilton wrote that waiting for the abatis and palisades to be removed "would have been attended with delay and loss," so "the ardour of the troops was indulged in passing over them."',
      SB_I,
    ),
  ],
  'd-n2-gap': [
    l('mate-1', 'This way, where the sappers have broken through!', 'determined', {
      ...shout,
      to: 'player',
    }),
    nar(
      'The sappers and miners cut a passage. Martin wrote that the entrance was so crowded he forced his way where shot had cut away the abatis.',
      JAR_REDOUBTS,
    ),
  ],
  'd-n2-wait': [
    nar(
      'At Redoubt 9 the French waited at the abatis under fire. The Trust says the French lost 15 killed and 77 wounded, and the whole fight there took about thirty minutes.',
      ABT_FIX,
    ),
    l('sgt-lt', 'Not here! Lie here and they will cut us to pieces. Move!', 'angry', {
      ...shout,
      to: 'player',
    }),
  ],
  'd-n2-hesitate': [l('sgt-lt', 'Move! The gap, there!', 'angry', { ...shout, to: 'player' })],
  'd-cross': [
    nar(
      'The Trust says men climbed the parapet on one another\'s shoulders, and Martin wrote that the enemy "threw hand grenades" into the trench.',
      ABT_FIX,
    ),
    l('mate-2', 'Up! Give me your hand!', 'afraid', { ...shout, to: 'player' }),
  ],
  'd-inside': [
    nar(
      'Olney reached the parapet and called out for his company to form there. Six or eight bayonets were pushed at him, and he took two wounds.',
      JAR_REDOUBTS,
    ),
    nar(
      'The Trust says the fight on the parapet was hand to hand, with "musket butts, bayonets, pistol shots and musket fire."',
      ABT_FIX,
    ),
    nar(
      'Hamilton\'s report says Laurens entered the work "among the foremost, and making prisoner of the commanding officer of the redoubt."',
      SB_I,
    ),
    l('sgt-lt', 'They are throwing down their arms! Hold where you are!', 'surprised', {
      ...shout,
      to: 'mate-1',
    }),
  ],
  'd-n3-spare': [
    l('player', 'Put it down. Nobody will touch you.', 'neutral', { to: 'surr-1' }),
    l('surr-1', 'Quarter. I ask quarter.', 'afraid', { to: 'player' }),
    nar(
      'Hamilton wrote that the defenders were given quarter, "incapable of imitating examples of barbarity, and forgetting recent provocations," as the Trust quotes his report.',
      ABT_FIX,
    ),
  ],
  'd-n3-press': [
    l('sgt-lt', "On to the far parapet! Laurens's men will see to the prisoners!", 'determined', {
      ...shout,
      to: 'mate-1',
    }),
  ],
  'd-n3-leave': [
    l('sgt-lt', 'Hold, I said! Those men are yours to watch!', 'angry', {
      ...shout,
      to: 'player',
    }),
    nar(
      "Hamilton's report says quarter was given. No page opened says who guarded the prisoners at Redoubt 10, so this is a game frame: the sergeant sees to them himself, and you have left your post.",
    ),
  ],
  'd-n3-hesitate': [
    l('sgt-lt', "You, there! Take that man's musket and mind him!", 'angry', {
      ...shout,
      to: 'player',
    }),
  ],
  'd-wounded': [
    l('wounded-lt', 'My leg. Do not leave me in the ditch.', 'pain', { to: 'player' }),
    l('player', 'Lean on me. The surgeons are behind the line.', 'determined', {
      to: 'wounded-lt',
    }),
    nar('The Park Service counts 31 Americans wounded at Redoubt 10, and the Trust 25.', HATCH),
  ],
  'd-after': [
    nar(
      'The Park Service says the position was in American hands within 10 minutes, with 9 killed and 31 wounded "according to Hamilton\'s own report."',
      HATCH,
    ),
    nar(
      'Hamilton wrote: "The enemy are entitled to the acknowledgment of an honourable defence."',
      SB_I,
    ),
    nar(
      'The Trust says Lafayette sent word to the French general Viomesnil, asking, "Where are you?"',
      ABT_FIX,
    ),
    nar(
      'Across the ground to the south-west the French cheered. Deux-Ponts says all the troops in the trenches took up the cry, and the enemy answered with a general discharge of artillery and musketry.',
      SB_I,
    ),
  ],
  'd-fr-start': [
    nar(
      "Count de Deux-Ponts led about 400 grenadiers and chasseurs of the Gâtinais and Royal Deux-Ponts regiments against Redoubt 9, with the Baron de l'Estrade second.",
      ABT_FIX,
    ),
    nar(
      'Deux-Ponts wrote that he had ordered "that no one should fire before reaching the crest of the parapet," and none should jump into the works before the order.',
      JAR_REDOUBTS,
    ),
    l('sgt-fr', 'Steady, grenadiers. Not a shot until we stand on the parapet.', 'determined', {
      to: 'player',
    }),
    l(
      'fr-mate',
      'Keep your head down and your feet moving. They will see us soon enough.',
      'neutral',
      { ...whisper, to: 'player' },
    ),
  ],
  // One whispered line on the quiet walk to the abatis (silence is ordered here). Invented, like
  // every line the French mate speaks.
  'd-fr-quiet': [
    l('fr-mate', 'Soft feet. The fog is on our side.', 'neutral', { ...whisper, to: 'player' }),
  ],
  'd-fr-challenge': [
    l('sentry-9', 'Werda?', 'afraid', { ...shout, to: 'player', attested: JAR_REDOUBTS }),
    nar(
      'Werda means who comes there. Deux-Ponts wrote that at 120 or 130 paces a Hessian sentry on the parapet cried "Werda?" and the French "did not reply, but hastened our steps."',
      JAR_REDOUBTS,
    ),
    nar('He wrote: "The enemy opened fire the instant after the \'Werda.\'"', JAR_REDOUBTS),
    l('sgt-fr', 'Close up! Close up!', 'determined', { ...shout, to: 'fr-mate' }),
  ],
  'd-n4-hold': [
    l('sgt-fr', 'Hold your fire! Wait for the carpenters!', 'determined', {
      ...shout,
      to: 'player',
    }),
    nar(
      'Deux-Ponts wrote that the abatis, "strong and well preserved," stood about twenty-five paces from the redoubt and "cost us many men, and stopped us for some minutes."',
      JAR_REDOUBTS,
    ),
  ],
  'd-n4-fire': [
    l('sgt-fr', 'Not yet! You will bring the whole garrison down on us!', 'angry', {
      ...shout,
      to: 'player',
    }),
    nar(
      "The Trust says the French were forbidden to fire until they were inside the work. Deux-Ponts's own order was to wait for the parapet.",
      ABT_FIX,
    ),
  ],
  'd-n4-down': [
    l('sgt-fr', 'Up, grenadier! Down here we are only targets!', 'angry', {
      ...shout,
      to: 'player',
    }),
  ],
  'd-n4-hesitate': [
    l('sgt-fr', 'Hold your fire, I said! Hold!', 'angry', { ...shout, to: 'player' }),
  ],
  'd-fr-parapet': [
    nar(
      'Deux-Ponts wrote: "We reached there at first in small numbers, and I gave the order to fire." The garrison stood behind "a kind of intrenchment of barrels."',
      JAR_REDOUBTS,
    ),
    nar(
      'He wrote that the garrison then "laid down their arms, and we leaped in with more tranquillity and less risk."',
      JAR_REDOUBTS,
    ),
    l('deux-ponts', 'Vive le Roi!', 'happy', { ...shout, to: 'sgt-fr', attested: JAR_REDOUBTS }),
    nar(
      'The cry is French for long live the King. Deux-Ponts wrote of the answering cheer and fire: "I never saw a sight more beautiful or more majestic."',
      JAR_REDOUBTS,
    ),
    nar(
      'Private Georg Daniel Flohr of the Royal Deux-Ponts wrote that inside the work French soldiers struck down men in blue coats, and the Deux-Ponts wore blue.',
      JAR_REDOUBTS,
    ),
    nar(
      'The Trust counts 15 French killed and 77 wounded, and 18 British and Hessians killed and 50 taken.',
      ABT_FIX,
    ),
  ],
  'd-dig': [
    nar(
      'Ebenezer Wild wrote on 15 October: "The works were carried on last night with such spirit that at daylight we found the parallel [line] extended quite to the river on our right and nearly completed."',
      HATCH,
    ),
    nar(
      'Hatch writes that before morning the line ran all the way to the York River and took in both redoubts.',
      HATCH,
    ),
    nar(
      'Cornwallis wrote to Clinton the same day, as the Journal of the American Revolution prints it: "My situation now becomes very critical; we dare not shew a gun to their old batteries."',
      JAR_REDOUBTS,
    ),
  ],
  'd-surrender': [
    nar(
      'On the morning of 17 October a drummer in red and an officer beat a parley on the parapet at Yorktown. Commissioners drafted the articles at the Moore House on 18 October.',
      NPS_SIEGE,
    ),
    nar(
      'Washington wrote that the surrendering army would get "The same Honors" as the British gave the American garrison at Charles Town. The Trust says Lincoln\'s army there was denied the honors of war.',
      HATCH,
    ),
    nar(
      'On 19 October at about two in the afternoon, Dr. James Thacher wrote, the captive army advanced "with shouldered arms, colors cased and drums beating a British march."',
      SB_N,
    ),
    nar(
      'Cornwallis did not come. The Park Service says he was ill, Thacher that he was "pretending indisposition," and the Trust that he feigned illness.',
      SB_N,
    ),
    nar(
      "Brigadier General Charles O'Hara led the army. Thacher wrote that he took off his hat and apologized for Cornwallis, and that Washington pointed him to Major General Lincoln.",
      SB_N,
    ),
    nar(
      'Thacher saw the French "in complete uniform," and the Americans "not all in uniform nor their dress so neat." The crowd of country people was as large as the army, and "universal silence and order prevailed."',
      SB_N,
    ),
    nar(
      'At the field the soldiers grounded their arms. Thacher wrote that some threw their muskets on the pile with violence until Lincoln checked it.',
      SB_N,
    ),
    nar(
      'The Park Service handbook says the army marched out to "The World Turned Upside Down." The Trust calls that story apocryphal. No tune plays here, only a drum.',
      HATCH,
    ),
    nar(
      'On 20 October Washington\'s order gave the two captured brass guns to the Gâtinais and Royal Deux-Ponts regiments, "as a testimony of their Gallantry in storming the Enemy\'s Redoubt on the Night of the 14th. instant."',
      SB_P,
    ),
  ],
  'd-cards': [
    nar(
      "James Armistead was enslaved in Virginia. The Park Service says that in spring 1781, with his owner's permission, he volunteered to Lafayette, posed as a runaway, served British officers and reported to Lafayette. The Park Service and the Trust call him a double agent.",
      NPS_JAMES,
    ),
    nar(
      'Virginia at first refused to free him, the Park Service says, because he had served as a spy and not as a soldier. After Lafayette wrote a testimonial dated 21 November 1784, the legislature freed him, effective January 1787.',
      NPS_JAMES,
    ),
    nar(
      'At Redoubt 10, a caption on the Park Service marker, as the Historical Marker Database prints it, says the light infantry company of the 1st Rhode Island Regiment, "a predominantly African-American unit," took part in the assault. John Rees counts seven Black soldiers among nineteen privates the Rhode Island Regiment sent to Colonel Scammel\'s light infantry battalion. No page opened puts those seven at Redoubt 10 or names one.',
      HMDB,
    ),
    nar(
      'Hatch writes that Cornwallis had acquired "the large force of Negro labor" for his works, and that smallpox was taking its toll.',
      HATCH,
    ),
    nar(
      'On 25 October Washington ordered the runaways, whom he called "Negroes or Molattoes," rounded up and held until they could be returned to the people who claimed them, Gregory Urwin writes.',
      URWIN,
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role, segment, stage and map. All coordinates are blockout values (script 1.1).
// ---------------------------------------------------------------------------

/**
 * The player: a composite private in a light company of Gimat's battalion, male (the detachment
 * was a body of men), bayonet fixed, 20 rounds (a guess), and the musket empty: Hamilton's report
 * says the columns went in "with unloaded arms". `loaded: false` starts the role without a charge
 * and `tr-start` locks reloading until the ditch (N1 `ditch`) or the fall of the work.
 */
const PRIVATE: RoleDef = {
  title: "A private in a light company of Gimat's battalion (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'continental-light-infantry',
  loadout: ['continental-musket', 'bayonet', 'cartridge-box'],
  rounds: 20,
  loaded: false,
};

/** The French segment: a grenadier of the Gâtinais regiment (composite). The French load. */
const GRENADIER: RoleDef = {
  title: 'A grenadier of the Gâtinais regiment (composite)',
  sex: 'male',
  side: 'french',
  outfit: 'french-grenadier',
  loadout: ['charleville-musket', 'bayonet', 'cartridge-box'],
  rounds: 20,
};

// Set #10 Yorktown, the Redoubts crop `m1`, 1000 x 800 m (0.80 km2). The York River is the north
// edge; Redoubt 10 stands on the bluff at (0, -260) with Redoubt 9 about 280 m to the south-west;
// the allied first line is to the east and the British main line 380 m to the west. The American
// approach is folded from Olney's quarter mile to about 180 m, and the French approach the same way.
const zones: ZoneDef[] = [
  circle('z-start', 220, -145, 14),
  circle('z-form', 200, -165, 12),
  circle('z-abatis', 45, -252, 14),
  circle('z-ditch', 28, -258, 7),
  circle('z-parapet', 14, -260, 9),
  circle('z-work', 0, -260, 13),
  circle('z-wounded', 45, -245, 10),
  circle('z-ambulance', 110, -205, 14),
  circle('z-fr-start', -135, 90, 14),
  circle('z-fr-challenge', -173, 11, 10),
  circle('z-fr-mid', -154, 50, 10),
  circle('z-r9-abatis', -193, -47, 12),
  circle('z-r9-parapet', -206, -64, 9),
  circle('z-r9-work', -215, -75, 15),
];

const markers: MarkerDef[] = [
  marker('m-form', "Your company's forming point", 'z-form'),
  marker('m-abatis', 'The abatis of Redoubt 10', 'z-abatis'),
  marker('m-parapet', 'The parapet', 'z-parapet'),
  marker('m-work', 'Redoubt 10', 'z-work'),
  marker('m-rear', "The work's rear gate", v(-18, -270), false),
  { ...marker('m-wounded', 'The wounded man', v(45, -245)), side: 'friend' },
  marker('m-ambulance', 'The ambulance', 'z-ambulance'),
  marker('m-r9', 'Redoubt 9', v(-215, -75)),
  marker('m-r9-abatis', 'The abatis of Redoubt 9', 'z-r9-abatis'),
  marker('m-r9-parapet', 'The parapet of Redoubt 9', 'z-r9-parapet'),
  marker('m-r9-work', 'Inside Redoubt 9', 'z-r9-work', false),
  marker('m-brit-line', 'The British main line', v(-380, -150), false),
];

const paths: PathDef[] = [
  // The American column's approach, from the forming point to the abatis.
  path('p-r10', [v(200, -165), v(120, -205), v(45, -252)]),
  // Laurens's party round the river side to the rear gate.
  path('p-laurens', [v(205, -155), v(130, -290), v(40, -320), v(-25, -295), v(-18, -270)]),
  // The French column's approach to the abatis of Redoubt 9.
  path('p-r9-fr', [v(-135, 90), v(-173, 11), v(-193, -47)]),
];

// Stage two: Surrender Field, a bounded cutscene stage (0.50 km2) with Surrender Road running
// north to south. The British column comes down it from the north; the Americans stand on its
// east side (the British left) and the French on its west, as Hatch and Thacher both put them.
const FIELD_PATH: PathDef = path('p-field-brit', [v(0, -290), v(0, -60), v(0, 120)]);

const FIELD_STAGE: StageDef = {
  id: 'st-field',
  map: {
    pack: 'set-10-yorktown',
    terrain: 'set-10-yorktown-m2',
    sizeMeters: [800, 625],
    spawn: at(0, 120, 0),
    zones: [],
    markers: [],
    paths: [FIELD_PATH],
    bounded: true,
  },
  card: card(
    '1781-10-19',
    'October 19, 1781, about two in the afternoon',
    'Surrender Field, Yorktown',
    'Virginia',
  ),
  environment: { startHour: 14, weather: 'clear' },
};

const FRENCH_SEGMENT: SegmentDef = {
  id: 'seg-french',
  role: GRENADIER,
  card: card('1781-10-14', 'October 14, 1781, the same evening', 'Redoubt 9, Yorktown', 'Virginia'),
  spawn: at(-135, 90, 334),
};

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Nobody here is Native, so no `camp` is
// set. Everyone is essential: the wounded man, Gimat and the yielding garrison are scripted
// `casualty` and `surrender` actions, never a player branch. The four mounted riders of the surrender
// are actors on the stage, because a group cannot be mounted in the script's first build.
// ---------------------------------------------------------------------------

const american = (id: string, name: string, x: number, z: number, behavior = 'idle'): ActorDef => ({
  id,
  name,
  character: 'continental-private',
  side: 'patriot',
  spawn: at(x, z, 298),
  behavior,
  essential: true,
});

const actors: ActorDef[] = [
  american('sgt-lt', 'A sergeant of your company', 215, -148),
  american('mate-1', 'A veteran of your platoon', 212, -142),
  american('mate-2', 'A young man of your platoon', 218, -140),
  american('wounded-lt', 'A wounded soldier of your company', 45, -245),
  {
    id: 'surr-1',
    name: 'A British soldier of the garrison',
    character: 'redcoat-line-infantry',
    side: 'british',
    spawn: at(-4, -255, 100),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'hamilton',
    name: 'Lt. Col. Alexander Hamilton',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(205, -160, 298),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'hamilton-alexander',
  },
  {
    id: 'gimat',
    name: 'Lt. Col. Jean-Joseph Sourbader de Gimat',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(205, -152, 298),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'gimat-jean-joseph',
  },
  {
    id: 'laurens',
    name: 'Lt. Col. John Laurens',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(205, -140, 298),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'laurens-john',
  },
  {
    // People.md gives Campbell no entry of his own, so no historicalFigure key.
    id: 'campbell',
    name: 'Maj. James Campbell',
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(2, -262, 100),
    behavior: 'idle',
    essential: true,
  },
  {
    // Gives `tr-spot` its source. Hamilton's report and Martin give no challenge at Redoubt 10.
    id: 'sentry-10',
    name: 'A sentry on the parapet',
    character: 'redcoat-line-infantry',
    side: 'british',
    spawn: at(14, -250, 100),
    behavior: 'guard:z-work',
    essential: true,
    npc: { sight: 40, fovDeg: 60 },
  },
  {
    id: 'deux-ponts',
    name: 'Count William de Deux-Ponts',
    character: 'french-officer',
    side: 'french',
    spawn: at(-130, 82, 334),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'deux-ponts-william',
  },
  {
    id: 'sgt-fr',
    name: 'A sergeant of the Gâtinais',
    character: 'french-grenadier',
    side: 'french',
    spawn: at(-132, 88, 334),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'fr-mate',
    name: 'A grenadier beside you',
    character: 'french-grenadier',
    side: 'french',
    spawn: at(-138, 88, 334),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'sentry-9',
    name: 'A Hessian sentry on the parapet',
    character: 'hessian-musketeer',
    side: 'hessian',
    spawn: at(-206, -66, 45),
    behavior: 'guard:z-r9-work',
    essential: true,
  },
  // Surrender Field (stage st-field). Nobody speaks.
  {
    id: 'washington',
    name: 'General George Washington',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(30, 80, 270),
    behavior: 'idle',
    mount: 'horse-bay',
    essential: true,
    historicalFigure: 'washington-george',
    stage: 'st-field',
  },
  {
    id: 'rochambeau',
    name: 'Comte de Rochambeau',
    character: 'french-officer',
    side: 'french',
    spawn: at(-30, 80, 90),
    behavior: 'idle',
    mount: 'horse-saddle',
    essential: true,
    historicalFigure: 'rochambeau-comte-de',
    stage: 'st-field',
  },
  {
    id: 'ohara',
    name: "Brig. Gen. Charles O'Hara",
    character: 'redcoat-officer',
    side: 'british',
    spawn: at(0, -290, 180),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'ohara-charles',
    stage: 'st-field',
  },
  {
    id: 'lincoln',
    name: 'Maj. Gen. Benjamin Lincoln',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(25, 100, 270),
    behavior: 'idle',
    mount: 'horse-saddle',
    essential: true,
    historicalFigure: 'lincoln-benjamin',
    stage: 'st-field',
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 8 for the American column and 1 in 7 for the garrison;
// the History Notes say so. The garrison are professionals, British and German, not villains. The
// Rhode Island light company is meant to carry 2 of its 6 men as Black soldiers (Rees's count of
// seven among nineteen); `GroupDef` has no art-pool field yet, so that is an art-manifest request in
// the script's section 14. The defenders yield with the engine's `surrender` behaviour.
// ---------------------------------------------------------------------------

const americanGroup = (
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
  character: 'continental-private',
  loadout: ['continental-musket', 'bayonet'],
  count,
  formation: 'column',
  spawn: at(x, z, 298),
  behavior: 'idle',
  npc: { troop: 'continental', fireAt: 5, breakAt: 0.7 },
  ...extra,
});

const GARRISON_ARMS = ['brown-bess-short', 'bayonet', 'cartridge-box-36'];

const groups: GroupDef[] = [
  americanGroup('g-mess', 'Three men of your company (3 shown)', 3, 215, -152, {
    formation: 'crowd',
    countsAsLoss: true,
    npc: { troop: 'continental', fireAt: 5 },
  }),
  americanGroup('g-lt', "Your company, Gimat's battalion (10 shown of about 40)", 10, 210, -150),
  americanGroup('g-ri-light', 'A Rhode Island light company in the column (6 shown)', 6, 205, -158),
  americanGroup('g-van', 'The van guard (8 shown of 20)', 8, 200, -165),
  americanGroup('g-sappers', 'Sappers and miners (4 shown)', 4, 195, -168, {
    character: 'continental-sapper',
    loadout: ['camp-axe'],
    npc: { troop: 'unarmed' },
  }),
  americanGroup('g-laurens', "Laurens's party (6 shown of about 80)", 6, 205, -150),
  {
    id: 'g-gar-10',
    side: 'british',
    unit: 'The garrison of Redoubt 10 (10 shown of about 70, British and German)',
    character: 'redcoat-line-infantry',
    characters: ['redcoat-line-infantry', 'hessian-musketeer'],
    loadout: GARRISON_ARMS,
    count: 10,
    formation: 'line',
    spawn: at(0, -262, 90),
    behavior: 'guard:z-work',
    npc: { troop: 'regular', fireAt: 40 },
  },
  {
    id: 'g-fr',
    side: 'french',
    unit: 'Grenadiers and chasseurs of the Gâtinais and Royal Deux-Ponts (12 shown of about 400)',
    character: 'french-grenadier',
    loadout: ['charleville-musket', 'bayonet'],
    count: 12,
    formation: 'column',
    spawn: at(-135, 90, 334),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'regular', fireAt: 12, breakAt: 0.8 },
  },
  {
    id: 'g-fr-pioneers',
    side: 'french',
    unit: 'French pioneers, the carpenters (4 shown)',
    character: 'french-pioneer',
    loadout: ['camp-axe'],
    count: 4,
    formation: 'column',
    spawn: at(-132, 92, 334),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-gar-9',
    side: 'british',
    unit: 'The garrison of Redoubt 9 (10 shown of about 120, British and Hessian)',
    character: 'redcoat-line-infantry',
    characters: ['redcoat-line-infantry', 'hessian-musketeer'],
    loadout: ['brown-bess-short', 'bayonet'],
    count: 10,
    formation: 'line',
    spawn: at(-215, -77, 45),
    behavior: 'guard:z-r9-work',
    initial: false,
    npc: { troop: 'regular', fireAt: 50 },
  },
  // Surrender Field (stage st-field).
  {
    id: 'g-am-line',
    side: 'patriot',
    unit: 'American troops lining the road (14 shown)',
    character: 'continental-line',
    loadout: ['continental-musket'],
    count: 14,
    formation: 'line',
    spawn: at(28, 40, 270),
    behavior: 'line-hold',
    stage: 'st-field',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-fr-line',
    side: 'french',
    unit: 'French troops lining the road (14 shown)',
    character: 'french-grenadier',
    loadout: ['charleville-musket'],
    count: 14,
    formation: 'line',
    spawn: at(-28, 40, 90),
    behavior: 'line-hold',
    stage: 'st-field',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-brit-col',
    side: 'british',
    unit: 'The British army, marching out (16 shown)',
    character: 'redcoat-line-infantry',
    characters: ['redcoat-line-infantry', 'hessian-musketeer'],
    loadout: ['brown-bess-short'],
    count: 16,
    formation: 'column',
    spawn: at(0, -300, 180),
    behavior: 'idle',
    stage: 'st-field',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-crowd',
    side: 'civilian',
    unit: 'Country people watching (10 shown)',
    character: 'civilian-farmer',
    characters: ['civilian-farmer', 'civilian-artisan', 'civilian-woman-working'],
    count: 10,
    formation: 'crowd',
    spawn: at(60, 60),
    behavior: 'idle',
    stage: 'st-field',
    npc: { troop: 'unarmed' },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions; dialogue runs inside its shots (tested).
// No face is held and no body, wound or grave is shown in any of them; c-cards holds no figure at
// all, and no image of Armistead, a Black soldier or an enslaved person appears.
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(230, 3, -150), p3(200, 2, -165), 5),
  shot(p3(60, 8, -330), p3(0, 2, -390), 14, p3(100, 8, -330)),
  shot(p3(225, 2, -140), p3(215, 1, -150), 20),
  shot(p3(240, 3, -120), p3(210, 2, -150), 21, p3(235, 3, -125)),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  { id: 'c-intro', shots: INTRO_SHOTS, dialogue: 'd-intro' },
  {
    // A column of dark figures in a field under fog, a flash, a drum, then the abatis ringed with
    // fire and the same figures lying down in the open, then black. No face, no body.
    id: 'c-shot',
    dialogue: 'd-shot',
    shots: [
      shot(p3(200, 3, -165), p3(100, 2, -220), 8),
      shot(p3(120, 3, -215), p3(45, 2, -252), 8),
      shot(p3(60, 6, -200), p3(30, 1, -240), 8),
    ],
  },
  {
    // The new line in grey light, spoil banks, tools stacked, two redoubts in the new trench line,
    // the river beyond. No figure is held.
    id: 'c-dig',
    dialogue: 'd-dig',
    shots: [
      shot(p3(-120, 6, -110), p3(-215, 2, -75), 12),
      shot(p3(-60, 4, -170), p3(0, 2, -260), 11),
      shot(p3(0, 8, -300), p3(-100, 2, -330), 11),
    ],
  },
  {
    // Stage st-field: the lines along Surrender Road, the column coming down it in new coats with
    // cased colours, O'Hara with his hat off before the commanders, a slow drum, piled arms. No
    // Cornwallis, no Armistead.
    id: 'c-surrender',
    dialogue: 'd-surrender',
    shots: [
      shot(p3(60, 4, -200), p3(0, 2, -120), 25, p3(50, 4, -150)),
      shot(p3(70, 4, 20), p3(0, 2, 60), 25),
      shot(p3(35, 3, 90), p3(25, 2, 80), 25),
      shot(p3(0, 9, 170), p3(0, 2, 100), 30),
    ],
  },
  {
    // The people the surrender leaves out: a river bank, a trench in rain-dark earth, a road with a
    // wagon track, a meadow edge in afternoon light, empty. No figure is held on any shot.
    id: 'c-cards',
    dialogue: 'd-cards',
    shots: [
      shot(p3(-100, 6, -250), p3(-200, 2, -300), 20),
      shot(p3(150, 3, -100), p3(100, 1, -60), 20),
      shot(p3(-20, 2, 20), p3(-20, 1, 120), 19),
      shot(p3(250, 4, 150), p3(150, 2, 200), 22),
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): five primary, four optional. A failed objective is closed by a `failWhen`
// flag, never by `setObjective failed` inside an option, so a later `setObjective active` cannot
// bring it back to life.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-form',
    text: 'Fall in with your company',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-form',
    completeWhen: inZone('z-form'),
  },
  {
    id: 'o-advance',
    text: 'Go to the abatis in silence',
    kind: 'primary',
    marker: 'm-abatis',
    completeWhen: inZone('z-abatis'),
    failWhen: flag('noise'),
  },
  {
    id: 'o-take',
    text: 'Take Redoubt 10',
    kind: 'primary',
    marker: 'm-work',
    completeWhen: all(inZone('z-work'), flag('r10-falling')),
  },
  {
    id: 'o-r9',
    text: 'Reach the parapet of Redoubt 9 with the French',
    kind: 'primary',
    marker: 'm-r9-parapet',
    completeWhen: inZone('z-r9-parapet'),
    failWhen: flag('fr-down'),
  },
  {
    id: 'o-secure',
    text: 'Secure the work and its prisoners',
    kind: 'primary',
    marker: 'm-work',
    completeWhen: all(
      flag('n3-done'),
      not(flag('left-prisoners')),
      timer('t-secure'),
      inZone('z-work'),
    ),
    failWhen: flag('left-prisoners'),
  },
  {
    id: 'o-fast',
    text: 'Be on the parapet within two minutes',
    kind: 'optional',
    marker: 'm-parapet',
    completeWhen: all(inZone('z-parapet'), not(timer('t-fast'))),
    failWhen: any(flag('lagged'), flag('waited')),
  },
  {
    id: 'o-carry',
    text: 'Walk the wounded man to the ambulance',
    kind: 'optional',
    marker: 'm-wounded',
    completeWhen: all(flag('carrying'), inZone('z-ambulance', 'wounded-lt')),
    failWhen: any(all(timer('t-carry'), not(flag('carrying'))), timer('t-carry2')),
  },
  {
    id: 'o-spare',
    text: "Take a surrendering soldier's arms",
    kind: 'optional',
    marker: 'm-work',
    completeWhen: flag('spared'),
    failWhen: flag('left-prisoners'),
  },
  {
    id: 'o-hold9',
    text: 'Hold your fire to the parapet',
    kind: 'optional',
    marker: 'm-r9-abatis',
    completeWhen: flag('fr-held'),
    failWhen: any(flag('fr-fired'), flag('fr-down')),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. N1 `shot` is the what-if: tone dark, no grade, ending in a cutscene. Nothing here changes
// M24. Every other option and hesitate result ends with the node's `done` flag. All four nodes are
// design frames: no source records one soldier choosing among them. N3 `leave` shows nothing and
// puts no cry in anyone's mouth (ADR 0026 item 1).
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-approach',
    prompt: 'The order is to go in with an empty musket. What do you do?',
    speaker: 'sgt-lt',
    options: [
      {
        id: 'silent',
        label: 'Keep your musket empty, as ordered',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: "You went in with an empty musket, as Hamilton's report says the columns did.",
        do: [say('d-n1-silent'), setFlag('silent'), setFlag('n1-done')],
      },
      {
        id: 'ditch',
        label: 'Go in empty and load in the ditch',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: "You went in empty and loaded in the ditch, as two of Olney's men did.",
        do: [say('d-n1-ditch'), setFlag('load-ditch'), setFlag('n1-done')],
      },
      {
        id: 'lag',
        label: 'Fall in with the second rank behind the van',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You fell in behind the van and let others take the first fire.',
        do: [say('d-n1-lag'), setFlag('lagged'), setFlag('n1-done')],
      },
      {
        // The what-if: the sheet's "load and fire at the first challenge". It is never scored.
        id: 'shot',
        label: 'Load now and fire at the first challenge',
        tone: 'dark',
        gradeWeight: 0,
        summary: 'You fired at two hundred yards and woke the garrison.',
        do: [cutscene('c-shot'), end('o-wi-shot')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant made you draw your charge.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('silent'), setFlag('n1-done')],
    },
  },
  {
    id: 'n-abatis',
    prompt: 'The garrison is firing and the abatis is in front of you. How do you cross it?',
    speaker: 'sgt-lt',
    options: [
      {
        id: 'over',
        label: 'Go over the abatis without waiting',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary:
          "You went over the abatis without waiting, as Hamilton's report says the troops did.",
        do: [say('d-n2-over'), setFlag('over'), setFlag('n2-done')],
      },
      {
        id: 'gap',
        label: 'Go through the gap the sappers have cut',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You went through the gap the sappers cut.',
        do: [say('d-n2-gap'), setFlag('gap'), setFlag('n2-done')],
      },
      {
        id: 'wait',
        label: 'Wait at the abatis until the axes are done',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You waited at the abatis, as the French did at Redoubt 9, under fire.',
        do: [say('d-n2-wait'), setFlag('waited'), startTimer('t-wait', 20), setFlag('n2-done')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant pointed you to the gap.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('gap'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-inside',
    prompt: 'The defenders are throwing down their arms. What do you do?',
    speaker: 'sgt-lt',
    options: [
      {
        id: 'spare',
        label: 'Take their arms and keep them safe',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary:
          "You took the defenders' arms and kept them safe, as Hamilton wrote that quarter was given.",
        do: [say('d-n3-spare'), setFlag('spared'), setFlag('n3-done')],
      },
      {
        id: 'press',
        label: 'Obey the sergeant and press on to the far parapet',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You obeyed the sergeant and pressed on, leaving the prisoners to others.',
        do: [say('d-n3-press'), setFlag('n3-done')],
      },
      {
        id: 'leave',
        label: 'Leave the prisoners and go on',
        tone: 'dark',
        gradeWeight: -0.75,
        summary:
          "You left the prisoners and went on, against your sergeant's word. Hamilton's report says quarter was given.",
        do: [say('d-n3-leave'), setFlag('left-prisoners'), setFlag('n3-done')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant put a prisoner in your charge.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('n3-done')],
    },
  },
  {
    id: 'n-fr',
    prompt:
      'The abatis of Redoubt 9 is in front of you and the garrison is firing. What do you do?',
    speaker: 'sgt-fr',
    options: [
      {
        id: 'hold',
        label: 'Hold your fire and wait for the opening',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You held your fire at the abatis until the parapet, as Deux-Ponts had ordered.',
        do: [say('d-n4-hold'), setFlag('fr-held'), setFlag('n4-done')],
      },
      {
        id: 'fire',
        label: 'Fire at the parapet from the abatis',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You fired from the abatis against the order.',
        do: [say('d-n4-fire'), setFlag('fr-fired'), setFlag('n4-done')],
      },
      {
        id: 'down',
        label: 'Drop into a shell hole until it eases',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You went to ground in a shell hole and missed the parapet.',
        do: [say('d-n4-down'), setFlag('fr-down'), setFlag('n4-done')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant steadied you.',
      gradeWeight: -0.25,
      do: [say('d-n4-hesitate'), setFlag('n4-done')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. A cutscene, card, stage change or role change is a hold, so
// the actions after it wait for it to end. Alertness (ADR 0020 decision 7): 0 at the trench, 1 from
// the signal, 3 from the discovery (live fire), 1 once the work falls, 0 when it is taken, then 1,
// 3 and 0 again in the French segment. Scripted wounds are `casualty` actions and never count
// toward `losses`. `tr-noise` is the data fallback for a shot before the ditch (ADR 0026 item 2):
// the engine's reload lock normally stops it, and a shot that gets through still costs the player.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  {
    id: 'tr-start',
    when: objective('o-form', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(0),
      env('clear', 17.6, 1),
      lockReload(true),
      show('m-form'),
      sound('snd-bombard-distant'),
      say('d-trench'),
    ],
  },
  {
    id: 'tr-n1',
    when: all(inZone('z-form'), done('d-trench')),
    do: [hide('m-form'), startChoice('n-approach')],
  },
  {
    id: 'tr-dark',
    when: flag('n1-done'),
    do: [env('fog', 19.4, 20), show('m-abatis'), startTimer('t-dark', 20)],
  },
  {
    id: 'tr-signal',
    when: timer('t-dark'),
    do: [
      checkpoint('cp-signal'),
      alertness(1),
      objectiveOn('o-advance'),
      objectiveOn('o-fast'),
      show('m-abatis'),
      startTimer('t-fast', 120),
      sound('snd-shells-signal'),
      behave('g-van', 'column-march:p-r10'),
      behave('g-lt', 'column-march:p-r10'),
      behave('g-ri-light', 'column-march:p-r10'),
      behave('g-sappers', 'goto:m-abatis'),
      behave('g-laurens', 'column-march:p-laurens'),
      behave('g-mess', 'follow:player'),
      behave('mate-1', 'follow:player'),
      behave('mate-2', 'follow:player'),
      behave('sgt-lt', 'column-march:p-r10'),
      behave('hamilton', 'goto:m-abatis'),
      behave('gimat', 'goto:m-abatis'),
      behave('laurens', 'goto:m-rear'),
      say('d-signal'),
    ],
  },
  { id: 'tr-approach', when: done('d-signal'), do: [say('d-approach')] },
  {
    // The player loaded and fired before the ditch: a detection, a failed `o-advance` (by its
    // failWhen) and an early alarm. A shot after the ditch is not noise.
    id: 'tr-noise',
    when: all(fired, not(flag('in-ditch')), not(flag('discovered'))),
    do: [{ do: 'addDetection' }, setFlag('noise'), setFlag('discovered')],
  },
  {
    // The sentry sees a running or standing player before the van reaches the abatis (E-11a).
    id: 'tr-spot',
    when: all(spotted('sentry-10'), not(flag('discovered')), not(flag('spotted'))),
    do: [{ do: 'addDetection' }, setFlag('spotted')],
  },
  {
    // The scripted alarm: the garrison discovers the van at the abatis. It is the record, so it adds
    // no detection.
    id: 'tr-van',
    when: all(inZone('z-abatis', 'g-van'), not(flag('discovered'))),
    do: [setFlag('discovered')],
  },
  {
    id: 'tr-discovered',
    when: flag('discovered'),
    do: [
      alertness(3),
      checkpoint('cp-abatis'),
      objectiveOn('o-take'),
      show('m-parapet'),
      startTimer('t-ten', 200),
      behave('g-gar-10', 'line-hold'),
      behave('sentry-10', 'line-hold'),
      behave('g-van', 'charge-bayonet:m-work'),
      behave('g-lt', 'charge-bayonet:m-work'),
      behave('g-ri-light', 'charge-bayonet:m-work'),
      wound('wounded-lt'),
      wound('gimat'),
      sound('snd-volley-regulars'),
      say('d-discovered'),
    ],
  },
  {
    id: 'tr-n2',
    when: all(flag('discovered'), inZone('z-abatis'), done('d-discovered')),
    do: [startChoice('n-abatis')],
  },
  {
    // The abatis is cut for the player who waited: a prop swap on the sappers' work.
    id: 'tr-gap-open',
    when: timer('t-wait'),
    do: [behave('g-sappers', 'scripted')],
  },
  {
    id: 'tr-ditch-load',
    when: all(inZone('z-ditch'), flag('load-ditch')),
    do: [lockReload(false)],
  },
  {
    id: 'tr-ditch',
    when: inZone('z-ditch'),
    do: [setFlag('in-ditch'), sound('snd-grenade-crack'), say('d-cross')],
  },
  {
    id: 'tr-parapet',
    when: inZone('z-parapet'),
    do: [
      setFlag('on-parapet'),
      behave('laurens', 'goto:m-work'),
      behave('g-laurens', 'goto:m-work'),
      say('d-inside'),
    ],
  },
  {
    // The defenders yield with the engine's `surrender` behaviour: they stop firing, put the arms
    // down and are nobody's target. No branch lets the player harm a man who has given up.
    id: 'tr-fall',
    when: done('d-inside'),
    do: [
      cancelTimer('t-ten'),
      behave('g-gar-10', 'surrender'),
      behave('sentry-10', 'surrender'),
      behave('surr-1', 'surrender'),
      behave('campbell', 'surrender'),
      alertness(1),
      lockReload(false),
      setFlag('r10-falling'),
      objectiveOn('o-secure'),
      objectiveOn('o-spare'),
      startChoice('n-inside'),
    ],
  },
  { id: 'tr-secure', when: flag('n3-done'), do: [startTimer('t-secure', 15)] },
  {
    id: 'tr-after',
    when: timer('t-secure'),
    do: [
      alertness(0),
      checkpoint('cp-work'),
      objectiveOn('o-carry'),
      show('m-wounded'),
      startTimer('t-carry', 45),
      sound('snd-cheer-french'),
      say('d-after'),
    ],
  },
  {
    id: 'tr-wounded',
    when: interact('wounded-lt'),
    do: [
      hide('m-wounded'),
      { do: 'pair', kind: 'assist', actor: 'wounded-lt', with: ['player'] },
      setFlag('carrying'),
      startTimer('t-carry2', 90),
      show('m-ambulance'),
      say('d-wounded'),
    ],
  },
  {
    // The pair would otherwise cap the player's pace on the way to the segment; it ends at the
    // ambulance.
    id: 'tr-wounded-safe',
    when: all(flag('carrying'), inZone('z-ambulance', 'wounded-lt')),
    do: [{ do: 'unpair', actor: 'wounded-lt' }, hide('m-ambulance')],
  },
  {
    // The French segment follows the capture as a rewind to the same evening. `seg-fr` is set after
    // the role change so the segment's own trigger starts in the new role.
    id: 'tr-segment',
    when: all(
      done('d-after'),
      any(objective('o-carry', 'complete'), objective('o-carry', 'failed')),
    ),
    do: [
      { do: 'unpair', actor: 'wounded-lt' },
      despawn('g-mess'),
      despawn('g-lt'),
      despawn('g-ri-light'),
      despawn('g-van'),
      despawn('g-sappers'),
      despawn('g-laurens'),
      { do: 'switchRole', segment: 'seg-french' },
      setFlag('seg-fr'),
    ],
  },
  {
    id: 'tr-fr-start',
    when: flag('seg-fr'),
    do: [
      checkpoint('cp-fr'),
      env('fog', 19.4, 2),
      alertness(1),
      lockReload(false),
      objectiveOn('o-r9'),
      objectiveOn('o-hold9'),
      show('m-r9'),
      spawn('g-fr'),
      spawn('g-fr-pioneers'),
      spawn('g-gar-9'),
      behave('g-fr', 'column-march:p-r9-fr'),
      behave('g-fr-pioneers', 'goto:m-r9-abatis'),
      behave('sgt-fr', 'column-march:p-r9-fr'),
      behave('fr-mate', 'follow:player'),
      behave('deux-ponts', 'goto:m-r9-abatis'),
      startTimer('t-fr-ten', 170),
      say('d-fr-start'),
    ],
  },
  { id: 'tr-fr-quiet', when: all(flag('seg-fr'), inZone('z-fr-mid')), do: [say('d-fr-quiet')] },
  {
    id: 'tr-fr-challenge',
    when: inZone('z-fr-challenge'),
    do: [
      alertness(3),
      behave('g-gar-9', 'line-hold'),
      behave('sentry-9', 'line-hold'),
      sound('snd-volley-regulars'),
      say('d-fr-challenge'),
    ],
  },
  {
    id: 'tr-n4',
    when: all(inZone('z-r9-abatis'), done('d-fr-challenge')),
    do: [startChoice('n-fr')],
  },
  { id: 'tr-fr-open', when: flag('n4-done'), do: [startTimer('t-fr-open', 25)] },
  {
    // A player who went to ground (`down`) does not hold the cutscene: the carpenters' breach opens
    // on the clock and the column goes in without him.
    id: 'tr-fr-parapet',
    when: all(timer('t-fr-open'), any(inZone('z-r9-parapet'), flag('fr-down'))),
    do: [
      cancelTimer('t-fr-ten'),
      behave('g-fr', 'charge-bayonet:m-r9-work'),
      behave('g-fr-pioneers', 'idle'),
      say('d-fr-parapet'),
    ],
  },
  {
    id: 'tr-fr-end',
    when: done('d-fr-parapet'),
    do: [
      behave('g-gar-9', 'surrender'),
      behave('sentry-9', 'surrender'),
      alertness(0),
      env('fog', 3, 3),
      sound('snd-cheer-french'),
      cutscene('c-dig'),
    ],
  },
  {
    id: 'tr-field',
    when: done('d-dig'),
    do: [
      { do: 'enterStage', stage: 'st-field' },
      behave('ohara', 'ride:p-field-brit'),
      behave('g-brit-col', 'column-march:p-field-brit'),
      sound('snd-drum-march-slow'),
      cutscene('c-surrender'),
    ],
  },
  { id: 'tr-cards', when: done('d-surrender'), do: [cutscene('c-cards')] },
  { id: 'tr-finish', when: done('d-cards'), do: [end('o-pass-redoubt')] },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` stay within the 200-word card cap,
// with the honest limits in their own block. Every figure is given with the source that gives it.
// Nobody on the field is a Native person and no nation reviewed this mission.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On the night of 14 October 1781 allied troops stormed Redoubts 9 and 10, two small British forts that blocked the second siege trench. About 400 Americans of Lafayette's light infantry under Lieutenant Colonel Alexander Hamilton took Redoubt 10 with bayonets and unloaded muskets in about ten minutes. About 400 French under Count de Deux-Ponts took Redoubt 9 in under half an hour. The Park Service counts 9 Americans and 15 French killed. On 19 October the British army marched out, led by Brigadier General Charles O'Hara, because Cornwallis stayed in Yorktown.";

const DRAMATIZED: string[] = [
  'The private, his sergeant, his mates, the wounded man, the surrendering soldier, the French grenadier and his sergeant are invented, and so is every line they speak.',
  'The approach is folded from a quarter of a mile to about 180 metres, and the map shows dozens of men where there were hundreds.',
  'The four choices are game frames. No source records one soldier choosing among them.',
  'Deux-Ponts\'s "Vive le Roi" and the sentry\'s "Werda?" are words his narrative gives.',
  'The sentry who notices a running soldier, the carry and the fog are staged.',
];

const LIMITS: string[] = [
  'Hamilton\'s report and the casualty figures. The excerpt of Hamilton\'s report in the Park Service\'s Source Book has no casualty line and no hour. Hatch\'s "9 killed and 31 wounded" is his reading, "according to Hamilton\'s own report"; the Trust says 9 killed and 25 wounded, and its battle page says 34 Americans in all. The phrase "incapable of imitating examples of barbarity, and forgetting recent provocations" is in the Trust\'s article and not in the Source Book\'s excerpt, and no page opened says what the "recent provocations" were.',
  'The hour and the signal. The Trust\'s article gives 7 p.m. and six signal guns. Hatch gives "8 o\'clock, after dark". Schwerin, as the Journal of the American Revolution prints him, gives "At 8 o\'clock at night we approached", and orders forward at "8 1/4". The Trust\'s battle page adds a diversion at 6:30 p.m. Deux-Ponts and Hatch have six shells; Martin has "three shells". The captions give none of the hours.',
  'The weather. The Trust\'s article says "dense fog". Martin has Jupiter and Venus "in close contact in the western hemisphere", which needs a clear western sky. Sarah Osborn, in her pension deposition, has "a misty, foggy night, rather wet but not rainy" for a night of digging that the page does not date to the 14th. Hatch gives none. The Trust\'s battle page says "a moonless night". The game uses fog after dark, as the Trust does, and says the sources differ.',
  'Whether the Americans fired. Hamilton: "unloaded arms". The Trust, quoting Washington: they advanced "without returning a shot, and effected the business with the bayonet only". St. George Tucker, as the Journal prints him: "Not a single Gun was fired either by the French or Americans". Olney: Strange and Bennett "had loaded their guns while they were in the ditch" and fired. The captions give Washington\'s sentence and Olney\'s, each named.',
  "Garrison sizes and prisoners. Redoubt 10 held about 70 men (Hatch, the Trust) or about 45 (Washington's diary, as the Journal prints it). Prisoners there: 20 (the Trust), 17 men and 2 officers (the diary), Campbell, five other officers and 64 privates (Tucker). Redoubt 9 held about 120 (the Trust, the diary), about 125 (Hatch) or 160 (Schwerin). Its losses were almost 25 percent including 15 killed (Hatch), or 15 killed and 77 wounded (the Trust). The game gives the Trust's figures and no garrison count.",
  'How long the fights lasted. Redoubt 10: "within 10 minutes" (Hatch), "less than 10 minutes" (the Trust). Redoubt 9: "less than half an hour" (Hatch), "about 30 minutes" (the Trust), about a quarter of an hour of lively fire (Schwerin), and a short fight in Deux-Ponts\'s own account.',
  'Whether the defenders challenged or fired first. Martin: "Just as we arrived at the abatis, the enemy discovered us and directly opened a sharp fire upon us." Olney: "When we came near the front of the abatis, the enemy fired a full body of musketry." The Trust\'s battle page: a sentry fired when the sappers hacked at the abatis. Hamilton\'s report is silent. The Trust\'s article: the defenders "discovered the movement and quickly ran to the parapet". At Redoubt 9 a Hessian sentry challenged at 120 or 130 paces (Deux-Ponts).',
  'The Rhode Island link. Hamilton\'s report puts Olney\'s platoon in Gimat\'s battalion, and Olney writes that "Our regiment of light infantry, commanded by Colonel Gimat" was selected. The Park Service marker names Olney as of the 1st Rhode Island Regiment; the Journal\'s footnote files his company under the 2nd Rhode Island. The words "a predominantly African-American unit" are the caption of the marker\'s picture of a 1st Rhode Island light infantryman, as the Historical Marker Database transcribes it; that page could not be opened, so the wording rests on excerpts. A second transcription of the main inscription lacks the sentence, so the card calls it a marker caption. The caption\'s grammar leaves open whether "a predominantly African-American unit" describes the company or the 1st Rhode Island as a whole. The American Revolution Institute says men of the 1st Rhode Island "were part of the assault force that captured British redoubts 9 and 10". Rees counts "one lieutenant, two non-commissioned officers, and nineteen privates (including seven black soldiers)" sent to Scammel\'s Light Infantry Battalion and does not name Redoubt 10, Olney or Gimat. No source names a Black soldier at Redoubt 10; the game follows Rees\'s count.',
  "The command dispute. Hamilton claimed the assault as officer of the day over Gimat, and Washington decided for him on seniority (Hatch, the Trust). Washington's diary and the Founders Online annotation were not read, and the dispute is not in a caption.",
  'Redoubt 10 itself. Hatch (1957): "the rest of the position has been destroyed by erosion of the cliffs". Its size, its bluff line and the distance between the two redoubts are in no page opened, so the game\'s plan is a blockout. The approach distance is Olney\'s "less than one quarter of a mile" and Deux-Ponts\'s paces, folded.',
  '"The World Turned Upside Down". Hatch says the army marched out "to the tune of an old British march titled \'The World Turned Upside Down\'". The Trust says the story first appears in 1828 and "historians have said it cannot be true". Thacher says "a British march", and the Articles say "a British or German march". No tune plays.',
  'Why Cornwallis stayed away. The Park Service: ill. Thacher: "pretending indisposition". The Trust: "feigned illness", and Washington "insulted" had Lincoln take the sword.',
  'Armistead. The Park Service calls him "the first double spy in American history", which its page does not source, and the Trust calls him a double agent. The Park Service tells the embrace of 1824 as fact; it is a tradition. The Trust\'s Armistead page gives 17 October for the surrender, which was 19 October. His death is 9 August 1830 (Park Service) or 1832 (the Trust) and is not printed. The Park Service says he volunteered with his owner\'s permission, and his freedom came in 1787.',
  'Enslaved people with the British. Hatch: "the large force of Negro labor". Urwin: Jefferson\'s figure of 30,000 is "a gross exaggeration", a partial database of affidavits lists 1,119 runaways, smallpox "marched in the earl\'s ranks", and on 25 October Washington ordered the runaways rounded up. Two remarks about Black refugees, one of Hand\'s and one a reader\'s quotation of Ewald\'s diary, are not used: the first is graphic and the second rests on a reader\'s comment.',
  "Strengths and totals. The Park Service's siege page: 17,600 American and French soldiers and 8,300 British. Hatch: about 7,500 British. The Trust: 9,000 British. Siege casualties: Hatch 552 British, 275 French and 260 American; the Trust 389 and 8,589. The game prints none of them.",
  'Where the allied commanders signed. Hatch says in one passage that they "appear to have signed the document in captured British Redoubt No. 10" and in another that they "met in Redoubt No. 10 and affixed their signatures". The game does not stage it.',
  'No Native participant. No page opened places a Native fighter at Yorktown. One page names a Mashpee Wampanoag veteran, Isaac Wickham, as having fought at Yorktown, and no source places him at the redoubts, so the game does not use it.',
  "Hamilton's age is given as 1755 or 1757 by source and is not printed.",
];

const SOURCES: SourceRef[] = [
  HATCH,
  SB_H,
  SB_I,
  SB_N,
  SB_O,
  SB_P,
  ABT_FIX,
  ABT_BATTLE,
  JAR_REDOUBTS,
  NPS_SIEGE,
  NPS_JAMES,
  ABT_ARMISTEAD,
  ABT_LINCOLN,
  ABT_REES,
  HMDB,
  WAYMARK,
  ARI,
  URWIN,
];

export const M23: MissionDef = {
  schemaVersion: 3,
  id: 'a6-redoubts',
  act: 6,
  order: 23,
  title: 'Redoubt 10',
  date: { start: '1781-10-14', end: '1781-10-19', label: 'October 14, 1781, evening' },
  place: { name: 'Redoubt 10, Yorktown', region: 'Virginia', lat: 37.2292, lon: -76.4975 },
  role: PRIVATE,
  targetMinutes: [12, 15],
  map: {
    pack: 'set-10-yorktown',
    terrain: 'set-10-yorktown-m1',
    sizeMeters: [1000, 800],
    spawn: at(220, -145, 298),
    zones,
    markers,
    paths,
  },
  stages: [FIELD_STAGE],
  segments: [FRENCH_SEGMENT],
  environment: { startHour: 17.6, weather: 'clear', season: 'autumn' },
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
        'You died at Yorktown. The Park Service counts 9 Americans and 15 French killed in the two assaults, and the Trust adds 25 American and 77 French wounded.',
    },
    {
      id: 'fc-left',
      when: all(timer('t-ten'), not(inZone('z-work')), not(flag('n3-done'))),
      outcome: 'o-fail-left',
      message:
        "You were still outside when the work fell. Hamilton's column took Redoubt 10 without you; the Park Service says it was in American hands within 10 minutes.",
    },
    {
      id: 'fc-left-fr',
      when: all(timer('t-fr-ten'), not(objective('o-r9', 'complete')), not(flag('fr-down'))),
      outcome: 'o-fail-left',
      message:
        'You were still outside when Redoubt 9 fell. The Trust says the French took it in about thirty minutes.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The trench at dusk, before the order' },
    { id: 'cp-signal', label: 'The forming point in the dark, before the walk' },
    { id: 'cp-abatis', label: 'The abatis as the garrison fires, before the choice' },
    { id: 'cp-work', label: 'Inside the taken work, before the carry' },
    { id: 'cp-fr', label: 'The French start, before the walk' },
  ],
  outcomes: [
    {
      id: 'o-pass-redoubt',
      kind: 'pass',
      title: 'The Work Taken',
      summary:
        "You took Redoubt 10 with Hamilton's column and saw Redoubt 9 fall to the French. The Park Service counts 9 Americans and 15 French killed; the army marched out on 19 October.",
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed at Yorktown',
      summary:
        'You died at Yorktown. The Park Service counts 9 Americans and 15 French killed in the two assaults.',
    },
    {
      id: 'o-fail-left',
      kind: 'fail',
      title: 'Left at the Abatis',
      summary:
        "You were left outside while the work fell to others. The record has no repulse: Hamilton's column took Redoubt 10 within about ten minutes, and the French took Redoubt 9 in under half an hour.",
    },
    {
      id: 'o-wi-shot',
      kind: 'whatif',
      title: 'The Shot',
      summary:
        'A shot went off at two hundred yards and the garrison woke. No source says this happened. The Trust writes that a single accidental shot "could sink the whole operation", and Hamilton\'s column went in empty to prevent it.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 25 },
      { metric: 'optional', weight: 15 },
      { metric: 'choices', weight: 30 },
      { metric: 'stealth', weight: 15, maxDetections: 2 },
      { metric: 'casualties', weight: 15, maxLosses: 3 },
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
