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
  Tone,
  Transform,
  Vec3,
  ZoneDef,
} from '../schema';
import { splitCaptions } from './split-captions';

/**
 * M19, The Hottest Day (28 June 1778, Perrine's ridge, Monmouth Court House, New Jersey). Source of
 * truth for the beats, numbers and wording is docs/missions/m19-the-hottest-day.md; the dialogue ids
 * below (d-spring, d-cannon ...) are the script's ids, and the data notes and deviations are in its
 * section 17. Rulings: docs/decisions/0019 (Act V outline decisions; Mary Hays is a silent figure and
 * the Molly Pitcher scene is the what-if, never scored), 0020 (decisions 7 to 10), 0021 and 0022
 * (neutral wording; Native content from published sources only), 0023 (captions with `to`), 0012
 * (S-50 crop ids).
 *
 * One map (set #7, crop m4, 900 x 900 m = 0.81 km2), no stages and no segments. The player is a
 * water carrier with a gun crew of Knox's artillery on Perrine's ridge (composite, `sex: 'choice'`)
 * and carries no weapon (`rounds: 0`). The loop is data: the bucket fills when the player stands in
 * the spring zone with an empty bucket and pours when the player stands in a crew, aid or shade zone
 * with a full one. The cannonade is a fixed 280 s window run by timers, not by the player's route.
 * Heat is the `thirst` meter (E-21b): it rises while the mission clock runs, the spring resets it, a
 * warning plays at about 180 s without a drink, and at 1 the player goes down (`fc-heat`). It never
 * enters the grade. Coordinates are map-local metres, origin at the crop centre, +x east, +z south
 * (-z north), heading 0 = north, clockwise; every position is a blockout value until the park's
 * contour maps are in.
 *
 * Native people (Tier B caption only). No Native actor, group or role exists, so no `camp` is set:
 * no source this mission used says what the Stockbridge Company did at Monmouth, and none describes
 * its dress. The caption is a narrator-only cutscene (`c-company`) that gives the Stockbridge-Munsee
 * Community's own timeline first (it does not name Monmouth), then the American Battlefield Trust's
 * one sentence, then the limit, then the Community as it writes its own name. No Native person
 * speaks, no Native word is printed and no text says a nation reviewed anything.
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M19 would unlock after M18 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m19.test.ts.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const path = (id: string, points: Vec3[], loop = false): PathDef =>
  loop ? { id, points, loop } : { id, points };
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
const trips = (n: number): Condition => ({ kind: 'flagAtLeast', flag: 'water-trips', value: n });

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
const casualty = (target: string, state: 'wounded' | 'dead', count?: number): Action =>
  count === undefined
    ? { do: 'casualty', target, state }
    : { do: 'casualty', target, state, count };

// ---------------------------------------------------------------------------
// Sources named on caption lines. Wording was checked on the pages opened at data lock and in
// the script's own re-reads (MD-19b, 2026-12-08); the History Notes name what was not re-read.
// ---------------------------------------------------------------------------

const ABT_BATTLE: SourceRef = {
  title: 'American Battlefield Trust, Monmouth Battle Facts and Summary',
  url: 'https://www.battlefields.org/learn/revolutionary-war/battles/monmouth',
};
const ABT_HEAT: SourceRef = {
  title: 'American Battlefield Trust, In the Heat of the Moment at Monmouth',
  url: 'https://www.battlefields.org/learn/articles/heat-moment-monmouth',
};
const ABT_PITCHER: SourceRef = {
  title: 'American Battlefield Trust, Molly Pitcher and the Battle of Monmouth',
  url: 'https://www.battlefields.org/learn/articles/molly-pitcher-and-battle-monmouth',
};
const ABT_LEE: SourceRef = {
  title: 'American Battlefield Trust, Major General Charles Lee and the Battle of Monmouth',
  url: 'https://www.battlefields.org/learn/articles/major-general-charles-lee-and-battle-monmouth',
};
const DEARBORN: SourceRef = {
  title:
    'Henry Dearborn, journal, The Plains Near Monmouth Court House (American Battlefield Trust primary source)',
  url: 'https://battlefields.org/learn/primary-sources/henry-dearborn-plains-near-monmouth-court-house',
};
const JAR_LEE: SourceRef = {
  title:
    'Journal of the American Revolution, George Washington Confronts Charles Lee (October 2024)',
  url: 'https://allthingsliberty.com/2024/10/george-washington-confronts-charles-lee-fresh-insights-into-the-mammoth-moment-at-monmouth/',
};
const JAR_SWEAR: SourceRef = {
  title:
    'Journal of the American Revolution, Did George Washington Swear at Charles Lee During the Battle of Monmouth? (March 2022)',
  url: 'https://allthingsliberty.com/2022/03/did-george-washington-swear-at-charles-lee-during-the-battle-of-monmouth/',
};
const JAR_HAYS: SourceRef = {
  title: "Journal of the American Revolution, Mary Hays McCauley's Claim to Fame (May 2013)",
  url: 'https://allthingsliberty.com/2013/05/mary-hays-mccauleys-claim-to-fame/',
};
const PROLOGUE: SourceRef = {
  title:
    'National Archives, Prologue, Emily Teipe, Will the Real Molly Pitcher Please Stand Up? (Summer 1999)',
  url: 'https://www.archives.gov/publications/prologue/1999/summer/pitcher.html',
};
const LOC_PITCHER: SourceRef = {
  title: 'Library of Congress, American Folklife Center blog, Molly Pitcher (June 2015)',
  url: 'https://blogs.loc.gov/folklife/2015/06/molly-pitcher/',
};
const NWHM: SourceRef = {
  title: "National Women's History Museum, Mary Ludwig Hays",
  url: 'https://www.womenshistory.org/education-resources/biographies/mary-ludwig-hays',
};
const WASHINGTON_REPORT: SourceRef = {
  title:
    'George Washington to the President of Congress, 1 July 1778 (HistoryCentral transcript, with OCR slips)',
  url: 'https://historycentral.com/Revolt/washreports/070178.html',
};
const HALE: SourceRef = {
  title: 'Lt. Hale, letter of 4 July 1778 (Teaching American History)',
  url: 'https://teachingamericanhistory.org/document/british-account-of-the-battle-of-monmouth-court-house/',
};
const ENCYCLOPEDIA: SourceRef = {
  title:
    'Encyclopedia of the American Revolution: Library of Military History, Monmouth, New Jersey (revised by Wayne K. Bodle), Encyclopedia.com',
  url: 'https://encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/monmouth-new-jersey',
};
const CONTINENTAL_LINE: SourceRef = {
  title:
    'The Continental Line, What Really Happened At: The Battle of Monmouth (a reenactment society page)',
  url: 'https://www.continentalline.org/CL/?p=1113',
};
const WARFARE_HISTORY: SourceRef = {
  title:
    'Warfare History Network, Eric Niderost, Monmouth: Longest Battle of the American Revolution (popular; several claims have no source named)',
  url: 'https://warfarehistorynetwork.com/article/monmouth-longest-battle-of-the-american-revolution/',
};
const HISTORYNET: SourceRef = {
  title: 'HistoryNet, Hallowed Ground: Monmouth, New Jersey (popular; no sources named)',
  url: 'https://historynet.com/hallowed-ground-monmouth-new-jersey/',
};
const AMERICAN_HERITAGE: SourceRef = {
  title: 'American Heritage, Monmouth (August 1976)',
  url: 'https://www.americanheritage.com/monmouth?issue=53435',
};
const GLOUCESTER: SourceRef = {
  title: 'Gloucester City Historical Society, 1778 British Evacuation of Philadelphia',
  url: 'https://www.gloucestercityhistoricalsociety.org/revolution/1778-british-evacuation-of-philadelphia',
};
const NPS_BLACK: SourceRef = {
  title: 'National Park Service, Black Patriots: An Untold Story of the American Revolution',
  url: 'https://www.nps.gov/articles/000/black-patriots-an-untold-story-of-the-american-revolution.htm',
};
const NPS_PATRIOTS: SourceRef = {
  title: 'National Park Service, Valley Forge, Patriots of Color at Valley Forge',
  url: 'https://www.nps.gov/vafo/learn/historyculture/patriotsofcoloratvalleyforge.htm',
};
const ABT_INTEGRATED: SourceRef = {
  title: "American Battlefield Trust, George Washington's Integrated Army",
  url: 'https://www.battlefields.org/learn/articles/george-washingtons-integrated-army',
};
const ABT_STOCKBRIDGE: SourceRef = {
  title: 'American Battlefield Trust, The Stockbridge Company (institutional, not nation-run)',
  url: 'https://www.battlefields.org/learn/articles/stockbridge-company',
};
const TIMELINE: SourceRef = {
  title:
    "Stockbridge-Munsee Community, tribal history timeline (the Community's own publication; its title and copyright line are the source of the name in the closing line)",
  url: 'https://mohican-nsn.gov/tribal-history-timeline/',
};
const NPS_ALLIES: SourceRef = {
  title:
    'National Park Service, Valley Forge, American Indian Allies at Valley Forge (institutional, not nation-run)',
  url: 'https://www.nps.gov/vafo/learn/historyculture/americanindians.htm',
};

// ---------------------------------------------------------------------------
// Captions (script 6). Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula, so no line sets durationMs. Every line a
// composite speaks (the lieutenant, the three gunners, the man down with the heat, the surgeon's
// mate and the teamster) is invented, and the History Notes say so. The player's lines carry no sex
// marker, so one text serves both choices of the role. Washington, Lee, Knox, Greene, Wayne,
// Dearborn and Mary Hays speak nowhere: the only words of Washington and Lee are the two attested
// accounts in `d-meeting`, in the narrator's voice. The number of Native speakers is zero.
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
      "On 18 June 1778 the British army marched out of Philadelphia for New York, with a baggage train miles long. Washington's army left Valley Forge the next day and followed.",
    ),
    nar(
      'It had spent the winter at Valley Forge, where Baron von Steuben drilled it. Ten days after the British left, it meets their rear guard near Monmouth Court House.',
    ),
    nar(
      'Thunderstorms in the night have left the air thick. The American Battlefield Trust puts the afternoon heat at 96 degrees.',
      ABT_HEAT,
    ),
    nar(
      "General Charles Lee commands the advance, about 5,000 men by Washington's own report. He has no settled plan, and when the British turn on him his line falls back.",
      WASHINGTON_REPORT,
    ),
    nar(
      'The Trust writes that Brigadier General Scott began the withdrawal without orders. Washington rides forward to meet the men coming back.',
      ABT_LEE,
    ),
    nar(
      "Behind a marsh, on Perrine's ridge, Knox's guns are going into line. You carry water for one of the crews.",
    ),
  ],
  'd-spring': [
    l(
      'gunner-b',
      'Drink first, then fill the bucket. The lieutenant has no use for a water carrier who faints.',
      'exhausted',
      { to: 'player' },
    ),
    l('player', 'How far to the guns?', 'neutral', { to: 'gunner-b' }),
    l(
      'gunner-b',
      'Up the ridge, sixty steps. Look at the road. That is our army coming back.',
      'neutral',
      {
        to: 'player',
      },
    ),
    nar(
      "Across the marsh the road is full of men walking west in the heat. They are the men of Lee's advance.",
    ),
  ],
  'd-meeting': [
    nar("At about one o'clock Washington meets the retreating men on a rise east of the marsh."),
    nar(
      'Lee wrote in his own defence that Washington asked: "I desire to know, sir, what is the reason, whence arises this disorder and confusion?"',
      ABT_LEE,
    ),
    nar(
      'Washington\'s aide Tench Tilghman testified at the court-martial that Lee answered only, "Sir? Sir?"',
      JAR_LEE,
    ),
    nar(
      'No sworn account records an oath. The story that Washington cursed Lee first appears in 1824.',
      JAR_SWEAR,
    ),
    nar("Washington orders the line formed behind the marsh, and Knox's guns open."),
  ],
  'd-n1-crew': [
    l(
      'lt-art',
      'Good. Wet the sponge first, then pass the dipper. A dry bore is a dangerous bore.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-n1-wounded': [
    l('lt-art', 'The wounded first? Be quick about it. The guns will want you next.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-n1-shelter': [
    l(
      'gunner-a',
      'Wait behind the ridge, then. But a full bucket does nobody any good.',
      'neutral',
      {
        to: 'player',
      },
    ),
  ],
  'd-n1-hoard': [
    l(
      'lt-art',
      'That bucket was for the crew, not for you. Fill another and bring it here.',
      'angry',
      { to: 'player' },
    ),
  ],
  'd-n1-hesitate': [
    l('lt-art', 'Do not stand there with a full bucket. To the guns.', 'angry', { to: 'player' }),
  ],
  'd-cannon': [
    nar("Knox's guns open, and the British answer. The duel will run about two and a half hours."),
    nar(
      'Henry Dearborn, an officer of light infantry, wrote in his journal that it was "the finest musick" he ever heard, and added that the balls came "too near".',
      DEARBORN,
    ),
    nar(
      'The British fuses are cut too long, so many shells burst on the ground. They still wound men with splinters.',
      ABT_HEAT,
    ),
    l('gunner-a', "Here! The sponge man's mouth is dust. The bucket!", 'afraid', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-gunner': [
    l('gunner-c', 'A splinter from the trail. My leg. I cannot stand.', 'pain', { to: 'player' }),
    l(
      'lt-art',
      "Get him behind the ridge to the surgeon's mate. I cannot spare a man.",
      'determined',
      { to: 'player' },
    ),
    l('player', 'Lean on me. It is not far.', 'warm', { to: 'gunner-c' }),
  ],
  'd-aid': [
    l(
      'surgeon',
      'Set him down in the shade. Anyone who can walk goes on to the meeting house. The rest wait here.',
      'exhausted',
      { to: 'player' },
    ),
    l('gunner-c', 'Thank you. Go back to your bucket.', 'warm', { to: 'player' }),
  ],
  'd-heat': [
    nar(
      'A soldier has dropped on the road behind the ridge. Men on both sides are falling in the heat.',
    ),
    l('heat-man', 'No wound. My head is going. I could not take another step.', 'exhausted', {
      to: 'player',
    }),
    l(
      'gunner-a',
      'Take him to the pines and give him water. They are laying them in the shade all along the road.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-heat-safe': [
    nar(
      'The Encyclopedia of the American Revolution says stragglers were taken into the woods to cool, and that some of the missing Americans likely died of heat and were buried there.',
      ENCYCLOPEDIA,
    ),
    l('heat-man', 'Thank you. I will be on my feet soon.', 'warm', { to: 'player' }),
  ],
  'd-hays': [
    nar(
      "A woman from the artillery's camp carries water to the next gun. Tradition says she is Mary Hays. The record puts a woman at a gun at Monmouth, but gives no name.",
      ABT_PITCHER,
    ),
  ],
  'd-word': [
    l(
      'lt-art',
      'The cartridges are running low. Go to the wagons behind the ridge and tell the sergeant to send more. Then come straight back.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-word-wagon': [
    l('teamster', 'More boxes for the lieutenant? Tell him they are coming up now.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-word-back': [l('lt-art', 'Good. Now back to your bucket.', 'warm', { to: 'player' })],
  'd-crew3': [
    l(
      'lt-art',
      'The third crew, down at the south end of the line, is dry. Take them the next bucket. Stay behind the guns on the way.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-crew3-fed': [
    nar('The third crew takes the bucket without a word. The sponge man drinks last.'),
  ],
  'd-boxes': [
    l(
      'lt-art',
      'The crew next to us is down to its last cartridges. Fetch a box from the wagons and put it in their hands. Then back to your bucket.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-boxes-wagon': [
    l('teamster', 'Another box. Take it by the rope handles and do not drop it.', 'neutral', {
      to: 'player',
    }),
  ],
  'd-boxes-done': [
    l('lt-art', 'Good. They have it. Back to the bucket, and drink yourself.', 'warm', {
      to: 'player',
    }),
  ],
  'd-greene': [
    nar(
      "About three o'clock General Greene puts Virginia troops and four guns on Comb's Hill, to the south. Their fire rakes the British line.",
    ),
  ],
  'd-thirst': [
    l('gunner-a', 'You are swaying. Go and drink at the spring before you drop.', 'afraid', {
      to: 'player',
    }),
  ],
  'd-fall': [
    nar(
      "Late in the afternoon the Hedgerow gives way. Varnum's brigade and Livingston's battalion have held it while British shot splintered the rail fences. Now they fall back across the bridge.",
    ),
    l(
      'lt-art',
      'The infantry are coming back over the bridge. The guns stay where they are.',
      'determined',
      { to: 'gunner-a' },
    ),
  ],
  'd-n2-stay': [
    l(
      'lt-art',
      'Then fill and bring. They will come for the bridge, and we will give them canister.',
      'determined',
      { to: 'player' },
    ),
  ],
  'd-n2-fallback': [
    l(
      'lt-art',
      'Behind the ridge, then, but keep the bucket full. I will call when I need you.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n2-leave': [
    l(
      'lt-art',
      'Where are you going? The woods are full of men who did the same. Come back here.',
      'angry',
      { delivery: 'shout', to: 'player' },
    ),
  ],
  'd-n2-hesitate': [l('lt-art', 'They are past us. Make up your mind.', 'angry', { to: 'player' })],
  'd-charge': [
    nar(
      'The British Guards and Grenadiers come on toward the bridge. Lieutenant Hale of a grenadier battalion wrote on 4 July that his men marched five miles over sand in heat with no water.',
      HALE,
    ),
    l('lt-art', 'Canister! Load canister!', 'determined', { delivery: 'shout', to: 'gunner-a' }),
  ],
  'd-canister': [
    nar('At the bridge the British meet American guns, and the charge breaks.'),
    l('gunner-a', 'They are going back. Look at them. Look at the state of them.', 'exhausted', {
      to: 'player',
    }),
    l('lt-art', 'Gunner down! Water here, quickly!', 'afraid', { delivery: 'shout', to: 'player' }),
  ],
  'd-n3-water': [
    l('lt-art', 'Pour for him, then the rest. Small sips, all of you.', 'determined', {
      to: 'player',
    }),
  ],
  'd-n3-vent': [
    l(
      'lt-art',
      'Keep the pail by the wheel and stay clear of the muzzle. Pass what the vent man asks for.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n3-shade': [
    l('gunner-a', 'Rest, then. We will manage without you.', 'contempt', { to: 'player' }),
  ],
  'd-n3-hesitate': [l('lt-art', 'Pour for him or step aside.', 'angry', { to: 'player' })],
  'd-break': [
    nar(
      "By five or six the British assault is spent. To the north, Wayne's Pennsylvanians push them back to the Parsonage.",
    ),
    nar(
      'Wayne wants to press on. Washington, the Trust writes, believes his men are "beat out and with heat and fatigue".',
      ABT_BATTLE,
    ),
    l(
      'lt-art',
      'Stand easy. They have stopped. Water for the crews, and last for you.',
      'exhausted',
      {
        to: 'player',
      },
    ),
  ],
  'd-end': [
    nar(
      'That night the British slip away toward Sandy Hook. Washington had wanted to fight again in the morning.',
    ),
    nar(
      "Nobody counted all the men the heat killed. Clinton's report counts 59 British dead of fatigue. Washington buried 249 British dead, and the sources do not say how many of them died of heat.",
      ABT_HEAT,
    ),
    nar('Solomon Parsons, left for dead in the heat, was found alive by American pickets at dusk.'),
    nar(
      'Lee asked for a court-martial. He was found guilty on all three charges and suspended for a year, and never led troops in battle again.',
      ABT_LEE,
    ),
    nar(
      'Private Joseph Plumb Martin wrote fifty years later of a woman at a gun. He did not name her.',
      PROLOGUE,
    ),
    nar(
      'Pennsylvania granted Mary Hays McCauley $40 a year in 1822 for services. The name Molly Pitcher was tied to her about 1856. What she did at Monmouth is tradition.',
      JAR_HAYS,
    ),
    nar(
      'The National Park Service says more than 700 Black soldiers were reported in the brigades that fought here. No source this game opened names one at Monmouth, so none is named.',
      NPS_BLACK,
    ),
  ],
  'd-company': [
    nar(
      'The Stockbridge-Munsee Community\'s own history timeline lists "Stockbridge Indian companies" serving in the Siege of Boston, the Saratoga campaign and the Battle of Kingsbridge. It does not mention Monmouth.',
      TIMELINE,
    ),
    nar(
      'The American Battlefield Trust writes that the Stockbridge Company "joined Washington\'s army at Valley Forge" and "fought at the Battle of Monmouth".',
      ABT_STOCKBRIDGE,
    ),
    nar(
      'The Trust gives no date, role, number or name for Monmouth, and no other source this game opened says more. So no Stockbridge soldier appears on the field.',
    ),
    nar('The Stockbridge-Munsee Community, Band of Mohican Indians, is present today.'),
  ],
  'd-legend': [
    nar(
      'You take the sponge. No source puts a water carrier at a gun at Monmouth, and none names one.',
    ),
    nar(
      "The Molly Pitcher tradition says a woman took her husband's place at his gun. It is a tradition: the earliest printed link to Mary Hays is about 1856. The game does not score it.",
      JAR_HAYS,
    ),
  ],
};

// ---------------------------------------------------------------------------
// Role and map
// ---------------------------------------------------------------------------

/**
 * The player: a composite water carrier with Knox's guns. `sex: 'choice'` (the sheet opens the role
 * to both; one outfit id, a man's and a woman's version). No weapon: `rounds: 0` and no firearm in
 * the loadout keep the role weaponless.
 */
const WATER_CARRIER: RoleDef = {
  title: 'A water carrier with the guns (composite)',
  sex: 'choice',
  side: 'patriot',
  outfit: 'camp-water-carrier',
  loadout: ['water-bucket', 'dipper'],
  rounds: 0,
};

// Set #7 Delaware Valley, a new Monmouth summer window `m4`, 900 x 900 m (0.81 km2). West to east:
// the pines and the ammunition wagons, the spring, Perrine's ridge with the gun line, the West
// Morass with its wooden bridge, the rise where Washington met Lee, the Hedgerow and its rail fences.
// Comb's Hill is south, the Parsonage and meeting house north, the British lines beyond the east
// edge. Every distance is folded and is the game's.
const zones: ZoneDef[] = [
  circle('z-start', -266, -10, 6),
  circle('z-spring', -266, -10, 6),
  box('z-ridge', -225, 10, 60, 200),
  circle('z-crew', -226, 15, 9),
  circle('z-crew2', -225, -45, 9),
  circle('z-wounded-lay', -262, 25, 8),
  circle('z-aid', -275, -40, 9),
  circle('z-wagons', -262, 62, 10),
  circle('z-shade', -345, 15, 14),
  box('z-morass', -110, 0, 80, 420),
  box('z-bridge', -110, -10, 30, 8),
  circle('z-knoll', -10, -30, 22),
  box('z-hedgerow', 105, -30, 14, 200),
  circle('z-combs', -70, 320, 35),
  // A no-go line: the player turns back at the guns (a level-side limit, not a zone effect).
  box('z-front-of-guns', -190, 10, 20, 200),
  circle('z-road-behind', -300, -10, 10),
  // Added beats (2026-12-17). Blockout values (G).
  circle('z-crew3', -220, 70, 9),
];

const markers: MarkerDef[] = [
  marker('m-spring', 'The spring', 'z-spring'),
  marker('m-crew', 'Your gun crew', 'z-crew'),
  marker('m-crew2', 'The next crew', 'z-crew2', false),
  marker('m-wounded', 'The wounded', 'z-wounded-lay'),
  { ...marker('m-gunner', 'The wounded gunner', v(-222, -38)), side: 'friend' },
  marker('m-aid', 'The aid station', 'z-aid'),
  marker('m-crew3', 'The third crew', 'z-crew3'),
  marker('m-boxes-crew', 'The next crew', 'z-crew2'),
  { ...marker('m-heat', 'The man down with the heat', v(-300, -10)), side: 'friend' },
  marker('m-shade', 'The pines', 'z-shade'),
  marker('m-wagons', 'The ammunition wagons', 'z-wagons'),
  marker('m-knoll', 'The rise', 'z-knoll', false),
  marker('m-bridge', 'The bridge', v(-85, -10), false),
  marker('m-combs', "Comb's Hill", 'z-combs', false),
  { ...marker('m-hays', 'A woman of the artillery camp', v(-245, -25), false), side: 'friend' },
];

const paths: PathDef[] = [
  // Lee's men cross the bridge going west.
  path('p-retreat', [
    v(160, -50),
    v(60, -35),
    v(-10, -30),
    v(-80, -15),
    v(-110, -10),
    v(-150, -5),
    v(-200, -10),
    v(-300, -12),
    v(-390, -25),
  ]),
  // The Hedgerow men fall back over the bridge past the ridge.
  path('p-fall-back', [
    v(95, -40),
    v(30, -25),
    v(-80, -12),
    v(-110, -10),
    v(-160, -8),
    v(-205, -12),
    v(-320, -20),
  ]),
  // The broken charge.
  path('p-brit-withdraw', [v(-60, -12), v(40, -20), v(140, -20), v(240, -20)]),
  // A woman with a pail walks from the spring to the next gun.
  path('p-hays', [v(-266, -5), v(-240, -25), v(-226, -42)], true),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Behavior names are all in BEHAVIORS_V1. Nobody here is Native, so no `camp` is
// set. Washington and Lee come in for the meeting and go out when the guns open. Everyone is
// essential: the wounded and the fallen are scripted `casualty` actions, never player branches.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'lt-art',
    name: 'A lieutenant of artillery',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-229, 22, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'gunner-a',
    name: 'An older gunner',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-224, 8, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'gunner-b',
    name: 'A young gunner',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-264, -13, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'gunner-c',
    name: 'A gunner of the next crew',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-222, -38, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'heat-man',
    name: 'A soldier down with the heat',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(-300, -10, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'surgeon',
    name: "A surgeon's mate",
    character: 'civilian-artisan',
    side: 'patriot',
    spawn: at(-275, -42, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'teamster',
    name: 'A teamster',
    character: 'civilian-farmer',
    side: 'civilian',
    spawn: at(-262, 64, 90),
    behavior: 'idle',
    essential: true,
  },
  {
    // Silent, shown on the HUD as a woman of the artillery camp. The narrator names her only as
    // tradition, and she does nothing the sources do not attribute to a woman at Monmouth.
    id: 'hays',
    name: 'A woman of the artillery camp',
    character: 'civilian-woman-working',
    side: 'patriot',
    spawn: at(-266, -5, 90),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'hays-mary',
  },
  {
    // A horse and a rider about 215 m off; no speaking part.
    id: 'washington',
    name: 'General George Washington',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-14, -34, 270),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'washington-george',
    initial: false,
  },
  {
    id: 'lee',
    name: 'Maj. Gen. Charles Lee',
    character: 'continental-officer',
    side: 'patriot',
    spawn: at(-6, -24, 90),
    behavior: 'idle',
    mount: 'horse-officer',
    essential: true,
    historicalFigure: 'lee-charles',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Groups (script 8.2). The scale is about 1 in 100 for the infantry and about 1 in 8 for the gun
// crews; the History Notes say so. The British are shown tired, not villainous.
// ---------------------------------------------------------------------------

const crew = (id: string, unit: string, count: number, x: number, z: number): GroupDef => ({
  id,
  side: 'patriot',
  unit,
  character: 'continental-private',
  loadout: ['six-pounder'],
  count,
  formation: 'crowd',
  spawn: at(x, z, 90),
  behavior: 'idle',
  npc: { troop: 'unarmed' },
});

const groups: GroupDef[] = [
  crew('g-crew1', "The player's gun crew (6 shown)", 6, -224, 15),
  crew('g-crew2', 'The next crew (6 shown)', 6, -223, -45),
  crew('g-crew3', 'A third crew (4 shown)', 4, -220, 75),
  {
    id: 'g-retreat',
    side: 'patriot',
    unit: "Lee's retreating men (16 shown of thousands)",
    character: 'continental-private',
    loadout: ['continental-musket', 'cartridge-box'],
    count: 16,
    formation: 'column',
    spawn: at(160, -50, 270),
    behavior: 'column-march:p-retreat',
    npc: { troop: 'continental' },
  },
  {
    id: 'g-hedgerow',
    side: 'patriot',
    unit: "Varnum's brigade and Livingston's battalion (14 shown)",
    character: 'continental-private',
    loadout: ['continental-musket', 'bayonet', 'cartridge-box'],
    count: 14,
    formation: 'line',
    spawn: at(105, -30, 270),
    behavior: 'line-hold',
    npc: { troop: 'continental', fireAt: 40, breakAt: 0.7 },
  },
  {
    id: 'g-reserve',
    side: 'patriot',
    unit: 'Troops behind the ridge (10 shown)',
    character: 'continental-private',
    loadout: ['continental-musket'],
    count: 10,
    formation: 'line',
    spawn: at(-245, 120, 90),
    behavior: 'line-hold',
    npc: { troop: 'continental' },
  },
  {
    id: 'g-brit-charge',
    side: 'british',
    unit: 'The British Guards and Grenadiers (18 shown)',
    character: 'redcoat-grenadier',
    loadout: ['brown-bess-short', 'bayonet', 'cartridge-box-36'],
    count: 18,
    formation: 'line',
    spawn: at(210, -20, 270),
    behavior: 'line-hold',
    initial: false,
    npc: { troop: 'regular', fireAt: 75, breakAt: 0.35 },
  },
  {
    id: 'g-combs',
    side: 'patriot',
    unit: "Greene's four guns and Virginians (8 shown)",
    character: 'continental-private',
    loadout: ['six-pounder'],
    count: 8,
    formation: 'crowd',
    spawn: at(-70, 320, 0),
    behavior: 'idle',
    npc: { troop: 'unarmed' },
  },
  {
    id: 'g-wounded',
    side: 'patriot',
    unit: 'Wounded and heat-stricken men in the shade (4 shown)',
    character: 'continental-private',
    count: 4,
    formation: 'crowd',
    spawn: at(-262, 25, 90),
    behavior: 'idle',
    npc: { troop: 'unarmed' },
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions; dialogue runs inside its shots (tested).
// ---------------------------------------------------------------------------

const shot = (from: Vec3, lookAt: Vec3, seconds: number, to?: Vec3): CameraShot =>
  to ? { from, lookAt, to, seconds } : { from, lookAt, seconds };
const p3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

const INTRO_SHOTS: CameraShot[] = [
  shot(p3(-285, 3, -2), p3(-266, 2, -10), 4),
  shot(p3(250, 40, -150), p3(60, 2, -35), 21, p3(220, 44, -120)),
  shot(p3(-250, 6, 10), p3(-10, 2, -30), 19),
  shot(p3(100, 3, -30), p3(-80, 2, -15), 9),
  shot(p3(-285, 3, 20), p3(-225, 3, 15), 7),
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
  },
  {
    // A silent two-shot from the ridge: the retreat, the rise, the first gun. Nobody on the rise
    // speaks in a caption.
    id: 'c-meeting',
    dialogue: 'd-meeting',
    cues: [{ at: 28, sound: 'snd-guns-percy' }],
    shots: [
      shot(p3(-215, 5, -10), p3(-110, 1, -10), 7),
      shot(p3(-215, 5, -20), p3(-10, 2, -30), 10),
      shot(p3(-215, 5, -20), p3(-10, 2, -30), 9),
      shot(p3(-228, 4, 10), p3(-190, 2, 10), 8),
    ],
  },
  {
    // The field at evening: no face is held and no grave or burial is in the foreground.
    id: 'c-end',
    dialogue: 'd-end',
    shots: [
      shot(p3(-300, 8, 20), p3(-345, 1, 15), 16),
      shot(p3(-260, 6, -10), p3(-200, 2, -10), 16),
      shot(p3(-215, 4, 10), p3(-222, 1, 15), 16),
      shot(p3(-120, 8, -30), p3(300, 2, -30), 15),
    ],
  },
  {
    // Landscape only: no figure held and no costume or ornament for any Native person.
    id: 'c-company',
    dialogue: 'd-company',
    shots: [
      shot(p3(-250, 6, 30), p3(-225, 2, 10), 14),
      shot(p3(-130, 4, -10), p3(-90, 1, -10), 13),
      shot(p3(-20, 6, -30), p3(300, 1, -30), 13),
    ],
  },
  {
    id: 'c-legend',
    dialogue: 'd-legend',
    shots: [shot(p3(-228, 2, 14), p3(-222, 1, 15), 11), shot(p3(-235, 5, 10), p3(-224, 2, 15), 11)],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): four primary, three optional.
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-reach',
    text: "Reach the guns on Perrine's ridge",
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-crew',
    completeWhen: inZone('z-ridge'),
  },
  {
    id: 'o-water-a',
    text: 'Water the crew: first round',
    kind: 'primary',
    marker: 'm-crew',
    completeWhen: trips(2),
  },
  {
    id: 'o-water-b',
    text: 'Keep the crews supplied',
    kind: 'primary',
    marker: 'm-crew',
    completeWhen: trips(6),
  },
  {
    id: 'o-guns',
    text: 'Stay with the crew until the British break off',
    kind: 'primary',
    marker: 'm-crew',
    completeWhen: flag('british-break'),
  },
  {
    id: 'o-crew3',
    text: 'Water the third crew at the south end of the line',
    kind: 'primary',
    marker: 'm-crew3',
    completeWhen: flag('crew3-fed'),
  },
  {
    id: 'o-gunner',
    text: 'Help the wounded gunner to the aid station',
    kind: 'optional',
    marker: 'm-gunner',
    completeWhen: flag('gunner-helped'),
  },
  {
    id: 'o-heat',
    text: 'Get the man down with the heat into the shade',
    kind: 'optional',
    marker: 'm-heat',
    completeWhen: flag('heat-helped'),
  },
  {
    id: 'o-word',
    text: 'Take word to the wagons and back',
    kind: 'optional',
    marker: 'm-wagons',
    completeWhen: all(flag('word-given'), inZone('z-crew')),
  },
  {
    id: 'o-boxes',
    text: 'Carry a cartridge box from the wagons to the next crew',
    kind: 'optional',
    marker: 'm-wagons',
    completeWhen: flag('boxes-done'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). `historical` marks what the record shows happening, not what scores
// best. The what-if is the Molly Pitcher scene: tone dark, no grade, ending in a cutscene. Nothing
// here changes M20. Every other option and hesitate result ends with the node's `done` flag; the
// what-if sets none, because it ends the mission. N1 and N3 have no historical option: no source
// says who watered whom or who served the gun.
// ---------------------------------------------------------------------------

const choices: MissionDef['choices'] = [
  {
    id: 'n-water',
    prompt: 'The guns are about to open, and you hold a full bucket. Where does it go first?',
    speaker: 'lt-art',
    options: [
      {
        id: 'crew',
        label: 'Carry the bucket to the gun crew first',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You carried the first bucket to the gun crew.',
        do: [say('d-n1-crew'), show('m-crew'), setFlag('n1-done'), startTimer('t-cannon', 6)],
      },
      {
        id: 'wounded',
        label: 'Carry the bucket to the wounded first',
        tone: 'heroic',
        gradeWeight: 1,
        summary: 'You carried the first bucket to the wounded.',
        do: [say('d-n1-wounded'), show('m-wounded'), setFlag('n1-done'), startTimer('t-cannon', 5)],
      },
      {
        id: 'shelter',
        label: 'Take cover behind the ridge until the fire eases',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You took cover behind the ridge while the guns opened.',
        do: [say('d-n1-shelter'), setFlag('n1-done'), startTimer('t-cannon', 9)],
      },
      {
        id: 'hoard',
        label: 'Drink your fill and wait in the shade',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You drank your fill first and were sent back to fill another bucket.',
        do: [
          say('d-n1-hoard'),
          setFlag('bucket-full', false),
          show('m-spring'),
          setFlag('n1-done'),
          startTimer('t-cannon', 9),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze with a full bucket, and the lieutenant sent you to the guns.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), setFlag('n1-done'), startTimer('t-cannon', 4)],
    },
  },
  {
    id: 'n-line',
    prompt: 'The infantry are falling back over the bridge. What do you do?',
    speaker: 'lt-art',
    options: [
      {
        id: 'stay',
        label: 'Stay at the guns with the crew',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stayed with the crew while the infantry fell back over the bridge.',
        do: [say('d-n2-stay'), setFlag('stayed'), setFlag('n2-done'), startTimer('t-charge', 12)],
      },
      {
        id: 'fallback',
        label: 'Step back behind the ridge with the infantry',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stepped back behind the ridge with the infantry.',
        do: [say('d-n2-fallback'), setFlag('n2-done'), startTimer('t-charge', 14)],
      },
      {
        id: 'leave',
        label: 'Leave the field with the stragglers',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You tried to leave with the stragglers and were turned back.',
        do: [say('d-n2-leave'), setFlag('n2-done'), startTimer('t-charge', 16)],
      },
    ],
    hesitate: {
      summary: 'You stood still while the infantry went past.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done'), startTimer('t-charge', 14)],
    },
  },
  {
    id: 'n-sponge',
    prompt: 'The charge has broken and a gunner has gone down with the heat. What do you do?',
    speaker: 'lt-art',
    options: [
      {
        id: 'water',
        label: 'Keep to the water: pour for him and the crew',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You poured for the gunner who went down, and for the crew.',
        do: [
          say('d-n3-water'),
          setFlag('n3-done'),
          checkpoint('cp-evening'),
          startTimer('t-break', 25),
        ],
      },
      {
        id: 'vent',
        label: 'Hand the vent man his pick and pail while the crew loads',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You handed the vent man what he needed while the crew loaded.',
        do: [
          say('d-n3-vent'),
          setFlag('n3-done'),
          checkpoint('cp-evening'),
          startTimer('t-break', 25),
        ],
      },
      {
        id: 'shade',
        label: 'Take a long drink in the shade and let them manage',
        tone: 'dark',
        gradeWeight: -0.75,
        summary: 'You rested in the shade while the crew worked.',
        do: [
          say('d-n3-shade'),
          setFlag('n3-done'),
          checkpoint('cp-evening'),
          startTimer('t-break', 25),
        ],
      },
      {
        // The what-if: the tradition's scene. It is never scored, and the cutscene says so.
        id: 'place',
        label: "Take the fallen man's place at the sponge",
        tone: 'dark',
        gradeWeight: 0,
        summary: "You took the fallen man's place at the sponge.",
        do: [cutscene('c-legend'), end('o-wi-sponge')],
      },
    ],
    hesitate: {
      summary: 'You froze until the lieutenant told you to pour or step aside.',
      gradeWeight: -0.25,
      do: [
        say('d-n3-hesitate'),
        setFlag('n3-done'),
        checkpoint('cp-evening'),
        startTimer('t-break', 25),
      ],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. The cannonade is a fixed window of timers: `t-hedgerow` is
// 280 s after the guns open, so the mission clock reads the same for every first play. A cutscene
// is a hold, so the actions after it wait for it to end. Alertness (ADR 0020 decision 7): 2 at the
// start, 3 from the first gun, 1 at the break. Scripted wounds are `casualty` actions and never
// count toward `losses`.
//
// The bucket loop is data. `tr-fill` fires when the player stands at the spring with an empty
// bucket (an unset flag matches `equals: false`), so the spawn is inside `z-spring` and `tr-start`
// stays first. `tr-deliver-*` are `repeat` triggers that count a trip whenever the player stands in
// a crew, aid or shade zone with a full bucket. Deliveries wait for the guns (`guns-open`) so the
// first trip is never counted before the cannonade begins.
// ---------------------------------------------------------------------------

const triggers: MissionDef['triggers'] = [
  {
    id: 'tr-start',
    when: objective('o-reach', 'active'),
    do: [
      checkpoint('cp-start'),
      alertness(2),
      env(1, 13.25),
      setFlag('bucket-full', false),
      setFlag('water-trips', 0),
      show('m-spring'),
      say('d-spring'),
    ],
  },
  {
    id: 'tr-fill',
    when: all(inZone('z-spring'), flag('bucket-full', false)),
    repeat: true,
    do: [
      setFlag('bucket-full', true),
      sound('snd-water-fill', 'm-spring'),
      { do: 'meter', meter: 'thirst', set: 0 },
      hide('m-spring'),
      show('m-crew'),
    ],
  },
  { id: 'tr-gunner-b-go', when: flag('bucket-full'), do: [behave('gunner-b', 'goto:m-crew')] },
  {
    id: 'tr-meeting',
    when: objective('o-reach', 'complete'),
    do: [spawnActor('washington'), spawnActor('lee'), cutscene('c-meeting')],
  },
  {
    id: 'tr-n1',
    when: done('d-meeting'),
    do: [env(1, 13.5), alertness(3), startChoice('n-water')],
  },
  {
    id: 'tr-cannon',
    when: timer('t-cannon'),
    do: [
      despawn('g-retreat'),
      despawnActor('washington'),
      despawnActor('lee'),
      setFlag('guns-open'),
      checkpoint('cp-guns'),
      env(3, 14),
      sound('snd-cannon-duel'),
      // E-19: the three crews serve their guns for the rest of the day.
      behave('g-crew1', 'gun-drill'),
      behave('g-crew2', 'gun-drill'),
      behave('g-crew3', 'gun-drill'),
      say('d-cannon'),
      objectiveOn('o-water-a'),
      objectiveOn('o-water-b'),
      objectiveOn('o-guns'),
      startTimer('t-wound', 35),
      startTimer('t-hays', 55),
      startTimer('t-heat', 80),
      startTimer('t-word', 105),
      startTimer('t-greene', 135),
      startTimer('t-crew3', 150),
      startTimer('t-boxes', 235),
      startTimer('t-hedgerow', 430),
    ],
  },
  {
    id: 'tr-deliver-crew',
    when: all(any(inZone('z-crew'), inZone('z-crew2')), flag('bucket-full'), flag('guns-open')),
    repeat: true,
    do: [
      addFlag('water-trips', 1),
      setFlag('bucket-full', false),
      sound('snd-water-pour', 'z-crew'),
      hide('m-crew'),
      show('m-spring'),
    ],
  },
  {
    id: 'tr-deliver-care',
    when: all(
      any(inZone('z-wounded-lay'), inZone('z-aid'), all(inZone('z-shade'), flag('heat-helped'))),
      flag('bucket-full'),
      flag('guns-open'),
    ),
    repeat: true,
    do: [
      addFlag('water-trips', 1),
      setFlag('bucket-full', false),
      sound('snd-water-pour'),
      hide('m-crew'),
      show('m-spring'),
    ],
  },
  {
    // The heat warning. The meter climbs while the mission clock runs and the spring resets it:
    // about 180 s without a drink, then the lieutenant's gunner tells the player to go and drink.
    id: 'tr-thirst',
    when: { kind: 'meter', meter: 'thirst', atLeast: 0.78 },
    repeat: true,
    do: [say('d-thirst'), show('m-spring')],
  },
  {
    id: 'tr-wound',
    when: timer('t-wound'),
    do: [
      casualty('gunner-c', 'wounded'),
      objectiveOn('o-gunner'),
      show('m-gunner'),
      sound('snd-rail-splinter', 'z-crew2'),
      say('d-gunner'),
    ],
  },
  {
    id: 'tr-gunner-carry',
    when: interact('gunner-c'),
    do: [
      setFlag('gunner-carry'),
      { do: 'pair', kind: 'assist', actor: 'gunner-c', with: ['player'] },
      hide('m-gunner'),
      show('m-aid'),
    ],
  },
  {
    id: 'tr-gunner-safe',
    when: all(flag('gunner-carry'), inZone('z-aid', 'gunner-c')),
    do: [
      { do: 'unpair', actor: 'gunner-c' },
      setFlag('gunner-helped'),
      hide('m-aid'),
      say('d-aid'),
    ],
  },
  {
    id: 'tr-hays',
    when: timer('t-hays'),
    do: [behave('hays', 'patrol:p-hays'), say('d-hays')],
  },
  {
    id: 'tr-heat',
    when: timer('t-heat'),
    do: [casualty('heat-man', 'wounded'), objectiveOn('o-heat'), show('m-heat'), say('d-heat')],
  },
  {
    id: 'tr-heat-carry',
    when: interact('heat-man'),
    do: [
      setFlag('heat-carry'),
      { do: 'pair', kind: 'assist', actor: 'heat-man', with: ['player'] },
      hide('m-heat'),
      show('m-shade'),
    ],
  },
  {
    id: 'tr-heat-safe',
    when: all(flag('heat-carry'), inZone('z-shade', 'heat-man')),
    do: [
      { do: 'unpair', actor: 'heat-man' },
      setFlag('heat-helped'),
      hide('m-shade'),
      say('d-heat-safe'),
    ],
  },
  {
    id: 'tr-word',
    when: timer('t-word'),
    do: [objectiveOn('o-word'), show('m-wagons'), say('d-word')],
  },
  {
    id: 'tr-word-wagon',
    when: all(objective('o-word', 'active'), inZone('z-wagons')),
    do: [setFlag('word-given'), hide('m-wagons'), say('d-word-wagon'), show('m-crew')],
  },
  { id: 'tr-word-back', when: objective('o-word', 'complete'), do: [say('d-word-back')] },
  // Added beats (2026-12-17): the third crew and a second ammunition run.
  {
    id: 'tr-crew3',
    when: timer('t-crew3'),
    do: [objectiveOn('o-crew3'), show('m-crew3'), say('d-crew3')],
  },
  {
    id: 'tr-crew3-fed',
    when: all(objective('o-crew3', 'active'), inZone('z-crew3'), flag('bucket-full')),
    do: [
      addFlag('water-trips', 1),
      setFlag('bucket-full', false),
      setFlag('crew3-fed'),
      sound('snd-water-pour', 'z-crew3'),
      hide('m-crew3'),
      hide('m-crew'),
      show('m-spring'),
      say('d-crew3-fed'),
    ],
  },
  {
    id: 'tr-boxes',
    when: timer('t-boxes'),
    do: [objectiveOn('o-boxes'), show('m-wagons'), say('d-boxes')],
  },
  {
    id: 'tr-boxes-wagon',
    when: all(objective('o-boxes', 'active'), inZone('z-wagons')),
    do: [setFlag('boxes-taken'), hide('m-wagons'), show('m-boxes-crew'), say('d-boxes-wagon')],
  },
  {
    id: 'tr-boxes-done',
    when: all(flag('boxes-taken'), inZone('z-crew2')),
    do: [setFlag('boxes-done'), hide('m-boxes-crew'), say('d-boxes-done')],
  },
  {
    id: 'tr-greene',
    when: timer('t-greene'),
    do: [env(3, 15), sound('snd-guns-percy', 'z-combs'), say('d-greene')],
  },
  {
    id: 'tr-hedgerow',
    when: timer('t-hedgerow'),
    do: [
      env(3, 16.3),
      behave('g-hedgerow', 'retreat:p-fall-back'),
      sound('snd-rail-splinter'),
      say('d-fall'),
    ],
  },
  { id: 'tr-n2', when: done('d-fall'), do: [startChoice('n-line')] },
  {
    id: 'tr-charge',
    when: timer('t-charge'),
    do: [
      checkpoint('cp-line'),
      env(2, 16.6),
      spawn('g-brit-charge'),
      behave('g-brit-charge', 'line-advance:m-bridge'),
      sound('snd-shot-distant'),
      say('d-charge'),
      startTimer('t-canister', 22),
    ],
  },
  {
    id: 'tr-canister',
    when: timer('t-canister'),
    do: [
      sound('snd-canister', 'z-bridge'),
      casualty('g-brit-charge', 'dead', 4),
      casualty('g-brit-charge', 'wounded', 6),
      behave('g-brit-charge', 'retreat:p-brit-withdraw'),
      casualty('gunner-b', 'wounded'),
      say('d-canister'),
    ],
  },
  { id: 'tr-n3', when: done('d-canister'), do: [startChoice('n-sponge')] },
  {
    id: 'tr-break',
    when: timer('t-break'),
    do: [
      env(3, 17.6),
      setFlag('british-break'),
      despawn('g-brit-charge'),
      alertness(1),
      say('d-break'),
    ],
  },
  {
    id: 'tr-end',
    when: all(flag('british-break'), done('d-break')),
    do: [env(4, 19.3), cutscene('c-end'), cutscene('c-company'), end('o-pass-guns')],
  },
];

// ---------------------------------------------------------------------------
// History Notes (script 10.1). `whatHappened` plus `dramatized` stay within the 200-word card cap,
// with the honest limits in their own block. Every figure is given with the source that gives it.
// No nation reviewed this mission, and no text here says or implies that one did.
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  "On 28 June 1778 Washington's army, which had spent the winter at Valley Forge, met the British rear guard near Monmouth Court House, New Jersey, in about 96 degrees of heat. General Lee's advance fell back. Washington rallied the line behind a marsh, where Knox's guns fought the British guns for about two and a half hours. Late in the day the British charge at the bridge broke on American guns, and the British marched away that night. Men on both sides collapsed in the heat, and no one counted them all. Lee was court-martialed and suspended. The Stockbridge-Munsee Community, Band of Mohican Indians, whose Stockbridge Company the American Battlefield Trust says fought here, is present today.";

const DRAMATIZED: string[] = [
  "The water carrier, the gun crew, the lieutenant, the wounded gunner, the man down with the heat and the surgeon's mate are invented, and so are their lines.",
  "Washington and Lee say nothing in play: the narrator gives Lee's own account and Tilghman's testimony, both labelled. Mary Hays carries a pail, and the game does not say what she did.",
  'No Native person appears on the field or speaks. Where the game put the guns, the bridge and the Hedgerow is a guess.',
];

const LIMITS: string[] = [
  'Temperature. The game says "about 96 degrees". The Trust ("scorching 96-degree heat") and the Continental Line ("reached 96") give 96; American Heritage (1976) says "the hundred-degree heat"; HistoryNet says "exceeded 100 degrees"; the Warfare History Network says "well into the 90s". None cites an instrument reading.',
  'Heat deaths. No American count exists and the card prints none. Clinton\'s report lists 59 British dead "with fatigue" (the Trust), and the Warfare History Network gives the same 59 as the official British count. Dearborn wrote that many of the enemy died of heat "and some of my own men". Encyclopedia.com says some of the American missing likely died of heat and were buried in nearby woods. The Continental Line says almost half of the casualties on both sides came from heat exhaustion and names no source. A summary of a West Point paper has Dr. Samuel Forman writing that Hessians refused to fight in the heat; it could not be opened and is not used. The game does not say most deaths were from the heat.',
  'Casualty totals. The fail message says "most counts put American losses between about 280 and 370". The Trust\'s sidebar gives 706 (325 American, 381 British); its text gives American 69 dead, 161 wounded and 140 missing (370), British 65 killed, 140 wounded and 64 missing, plus 59 dead of fatigue. Washington\'s report: 4 British officers and 245 privates buried. Dearborn\'s journal: Americans 63 killed and 219 wounded (282). Encyclopedia.com: American 106 killed, 161 wounded, 95 missing (362). HistoryNet\'s "350 dead and 160 wounded" is outside the range. These cannot be reconciled.',
  "Strengths. The only figure in a caption is Lee's \"about 5,000\", from Washington's report, which also gives detachments of about 600, 1,500 and 1,000 and militia of 700 to 800. The Trust's text says about 4,500 or 5,000. Whole armies: 5,400 (the Trust's box), about 11,000 (HistoryNet), about 8,500 (the Continental Line); British 10,000 (the Trust), about 11,000 (HistoryNet), about 20,000 people with the train (the Journal of the American Revolution).",
  'Lee\'s retreat and command. The game says only that the Trust writes Scott began the withdrawal without orders. Dearborn\'s journal has Lee\'s troops on the right making "Tracks Quick Step twoards English Town" about 11 a.m.; Encyclopedia.com has Lee\'s line breaking between the courthouse and the East Ravine. The Trust\'s battle page says Washington "removed Lee from command"; its Lee article says he was not relieved on the field and held a rear-guard sector; Encyclopedia.com says he was "given command of the rear guard".',
  'The meeting: hour, place and words. The caption says "about one o\'clock" and "a rise east of the marsh". Hour: 12:45 (published histories, per the Journal of the American Revolution), about 1:15 (the Journal, on the evidence), about 1:00 (the Trust), "around noon" (American Heritage). Place: Oswald\'s Knoll, near the West Ravine, or the West Morass bridge. Words: Lee\'s own account, Tilghman\'s testimony ("Sir? Sir?", which the Journal calls the most credible account), and "What is all this?" as Lee testified. The "damned poltroon" is Lafayette\'s, told in 1824, and the Journal says he was not at the meeting; "swore like an angel from heaven" is Scott\'s, in Custis (1860); "d--n him" is a soldier\'s, told to Martin, who was about half a mile off. The only sworn accounts, from the July 1778 court-martial, record no profanity. None is printed as fact.',
  'The 1 July report. No caption quotes it. It was read from a HistoryCentral transcript with OCR slips, and the Founders Online copy returned blank. The figures used from it are the ones with context.',
  'Lafayette and Steuben are not on the field. The Journal says Lafayette was not at the meeting. The Trust\'s Lee article says Steuben was sent to take command of Lee\'s troops in the afternoon; no other opened page says so. The intro says only that he drilled the army, and whether the drill decided the day is argued (Encyclopedia.com asks if Monmouth was "the proof of the forge").',
  'Guns. "A dozen" is not printed. American: about 16 on Perrine\'s ridge (the Trust), ten (the Continental Line), twelve (the Warfare History Network and Dearborn). British: 14 Royal Artillery pieces and two howitzers (the Trust) or ten (the Continental Line). Range: about 600 yards (Hale) or about 1,000 (the Warfare History Network); neither is used. The duel ran about two and a half hours (Dearborn) or "above two hours" (Hale).',
  "No named gun on a named hill. HistoryNet's tradition puts Hays's gun on Comb's Hill; the Trust puts Knox's guns on Perrine's ridge; where Capt. Francis Proctor's battery stood is in no page opened. The game's lieutenant and crew belong to no named unit.",
  "The ground. Every distance, height and position is the game's. The New Jersey park pages returned only a department name and the walking-tour leaflets were not found. The sources give an order (Court House, Hedgerow, Oswald's Knoll, West Morass and bridge, Perrine's ridge, with Comb's Hill south and the Parsonage north), not metres. The real fight covered miles; the game's crop is 900 m.",
  "The Hedgerow and the bridge. Varnum's brigade with Livingston's battalion (the Trust, the Continental Line) or Wayne's merged regiments (Encyclopedia.com) held the Hedgerow. The British Guards and Grenadiers charged the Hedgerow and the bridge; whether Hessian grenadiers joined is in no page opened. \"About 4:30\" for the fall-back is the game's compression. Wayne's fight at the Parsonage is told, not shown.",
  'When it ended. The caption says "five or six" and "that night". The Trust has the British feeling by 6 p.m. that they "had enough"; Encyclopedia.com has Washington declining to counterattack after about 5 p.m. The British left about 11 p.m. (the Continental Line), about midnight (HistoryNet) or "before dawn" (Encyclopedia.com). Greene\'s guns on Comb\'s Hill opened about 3:00 p.m.',
  '"Washington buried 249 British dead." Washington\'s report gives 4 officers and 245 privates; the Trust says 249 officers and men were found dead on the field. Whether the 59 Clinton counted as dead of fatigue are among them is not stated.',
  'The Molly Pitcher tradition and Mary Hays. The game says what the record has and labels the rest. Joseph Plumb Martin (8th Connecticut, published 1830, about 52 years later) wrote that a woman whose husband was in the artillery stayed at the piece and a shot tore away the lower part of her petticoat; he does not name her or say she carried water. Pennsylvania granted Mary McCauley $40 a year in 1822 "for services rendered". Her 1832 obituary says she "shared its hardships" and was "an efficient aid" to the sick and wounded. The first printed link to the name that the Journal cites is her son\'s obituary, about 1856. Tradition: the cannonball and petticoat; water from a spring behind the ridge (the Trust: "the possible origin"); taking her husband\'s place; "Sergeant Molly"; joining Proctor\'s company. The Journal says no evidence from the time exists for any of it. Her husband\'s first name, her second husband\'s, and her death year differ by source, so none is printed. Margaret Corbin (Congress, 6 July 1779) is a different woman.',
  'Hale\'s letter. One British officer\'s account, in an excerpt with ellipses and no recipient or original named. Hale wrote of "five miles in a road composed of nothing but sand", "not a drop of water to assuage our parching thirst" and that "a number of soldiers were unable to support the fatigue, and died on the spot". The page does not say in so many words that his battalion was a grenadier battalion, so "of a grenadier battalion" is a reading. The corporal who drank until he "burst" and Hale\'s figures are not used.',
  'Black soldiers. "More than 700" is not a casualty or muster count. The Park Service says more than 700 Black Patriots were reported in the participating brigades after the battle, and its Valley Forge page says a company of Black soldiers from Rhode Island "later fought at the Battle of Monmouth Courthouse while attached to the 2d Rhode Island Regiment". The Trust\'s article does not link the 1st Rhode Island to Monmouth and counts at least 755 Black soldiers in the August 1778 muster rolls at White Plains. No page names a Black soldier at Monmouth.',
  'The Stockbridge Company. Three sources, none a full account. The Stockbridge-Munsee Community\'s own timeline names the Siege of Boston, the Saratoga campaign and Kingsbridge and does not mention Monmouth. The American Battlefield Trust says the company "joined Washington\'s army at Valley Forge, fought at the Battle of Monmouth and joined Sullivan\'s Expedition"; it gives no date within 1778, role, number or name, and shows two dates ("Updated November 13, 2026" and "November 17, 2024") with no author. The Park Service Valley Forge page names "Mohicans, and the Stockbridge-Munsee Nations" among the allies at Valley Forge and does not mention Monmouth. The pages word the company\'s makeup differently and none is printed: the Trust names "the Mahican, Housatonic, Wappinger, Tunxis and Shawnee tribes" as the people of Stockbridge; the Park Service\'s Van Cortlandt\'s Woods page says "Mohican, Wappinger, and Munsee men from Stockbridge", and its Kingsbridge article says "Mohican and Munsee families". The Kingsbridge figure of about 60 belongs to 31 August 1778, a later battle, and is not applied to Monmouth. The game places no Stockbridge soldier on the field.',
  'Dress. No opened source describes Continental dress at Monmouth, or camp women\'s dress there. British grenadier dress and the 60-pound pack come from the Warfare History Network. The "Monmouth cap" is a cap style. The game\'s dress is a guess.',
  "Scale and compression. The game shows about 80 people, not thousands, fits about four hours into about seven minutes of play, moves the bridge, the rise and the Hedgerow within 330 m, and tells the Parsonage fight and Greene's guns rather than showing them. The thirst meter and the bucket loop are game devices, and no source describes a water carrier's duties.",
  "The added errands. The third crew at the south end of the line and the second box of cartridges for the next crew are the game's own tasks. No source says which crew was short of water or of cartridges, or who carried either. The third crew is the same unshown crew as the others (limit on guns): the sources give an order of ground and no named company, and the south end of the ridge is a blockout position. The lieutenant, the teamster and the sponge man in these lines are invented, as are their words.",
  'Not used as fact. "The first American victory in the open field" (the Trust calls the day inconclusive; HistoryNet says a draw to most historians); Washington\'s horse dying of the heat; "By God, they shall do it!" and "They are flying from a shadow!" (popular accounts, no source named); Hays promoted to sergeant; and "most of the dead died of heat".',
];

const NATION_SITES: SourceRef[] = [TIMELINE];

const SOURCES: SourceRef[] = [
  ABT_BATTLE,
  ABT_HEAT,
  ABT_PITCHER,
  ABT_LEE,
  DEARBORN,
  JAR_LEE,
  JAR_SWEAR,
  JAR_HAYS,
  PROLOGUE,
  LOC_PITCHER,
  NWHM,
  WASHINGTON_REPORT,
  HALE,
  ENCYCLOPEDIA,
  CONTINENTAL_LINE,
  WARFARE_HISTORY,
  HISTORYNET,
  AMERICAN_HERITAGE,
  GLOUCESTER,
  NPS_BLACK,
  NPS_PATRIOTS,
  ABT_INTEGRATED,
  ABT_STOCKBRIDGE,
  ...NATION_SITES,
  NPS_ALLIES,
];

export const M19: MissionDef = {
  schemaVersion: 3,
  id: 'a5-monmouth',
  act: 5,
  order: 19,
  title: 'The Hottest Day',
  date: { start: '1778-06-28', label: 'June 28, 1778, about a quarter past one' },
  place: { name: "Perrine's ridge, Monmouth Court House", region: 'New Jersey' },
  role: WATER_CARRIER,
  targetMinutes: [10, 13],
  map: {
    pack: 'set-07-delaware',
    terrain: 'set-07-delaware-m4',
    sizeMeters: [900, 900],
    spawn: at(-266, -10, 90),
    zones,
    markers,
    paths,
  },
  environment: { startHour: 13.25, weather: 'clear', season: 'summer' },
  intro: { cutscene: 'c-intro', seconds: INTRO_SECONDS },
  actors,
  groups,
  // E-21b: heat as a meter. It climbs while the mission clock runs (about 227 s from a drink to
  // collapse), the spring resets it, and it never enters the grade.
  meters: [{ id: 'thirst', label: 'Thirst', start: 0, rate: 0.0044 }],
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
      message: 'You fell at Monmouth. Most counts put American losses between about 280 and 370.',
    },
    {
      id: 'fc-heat',
      when: { kind: 'meter', meter: 'thirst', atLeast: 1 },
      outcome: 'o-fail-heat',
      message:
        'You went down with the heat. Men on both sides did, and no one counted them all. Solomon Parsons was left for dead on this field and found alive at dusk.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: 'The spring, the bucket empty' },
    { id: 'cp-guns', label: 'The ridge, the crew at the gun, two in the afternoon' },
    { id: 'cp-line', label: 'The ridge, the infantry falling back' },
    { id: 'cp-evening', label: 'The ridge, the British falling back' },
  ],
  outcomes: [
    {
      id: 'o-pass-guns',
      kind: 'pass',
      title: 'The Guns Served',
      summary:
        "You carried water to the guns on Perrine's ridge from the first fire until the British broke off. It was about 96 degrees by the Trust's account, and the heat felled men on both sides. Nobody counted them all.",
    },
    {
      id: 'o-fail-killed',
      kind: 'fail',
      title: 'Killed at Monmouth',
      summary: 'You fell at Monmouth. Most counts put American losses between about 280 and 370.',
    },
    {
      id: 'o-fail-heat',
      kind: 'fail',
      title: 'Down With the Heat',
      summary:
        'You went down with the heat. Men on both sides did, and no one counted them all. Solomon Parsons was left for dead on this field and found alive at dusk.',
    },
    {
      id: 'o-wi-sponge',
      kind: 'whatif',
      title: 'At the Sponge',
      summary:
        'You took the sponge. No source puts a water carrier at a gun at Monmouth. The Molly Pitcher story is a tradition, and its evidence comes decades later.',
    },
  ],
  grading: {
    metrics: [
      { metric: 'objectives', weight: 35 },
      { metric: 'optional', weight: 30 },
      { metric: 'choices', weight: 35 },
    ],
    thresholds: { S: 90, A: 75, B: 58, C: 40 },
  },
  historyNotes: {
    whatHappened: WHAT_HAPPENED,
    dramatized: DRAMATIZED,
    limits: [
      ...LIMITS,
      'What "historical" means at the bucket and the sponge. No source records who watered the gun crew or who served the gun, so the option marked historical there, carrying the bucket to the crew first, and keeping to the water,, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
