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
 * M24, Evacuation Day (25 November 1783, afternoon; a late-November segment at the North River
 * wharves; an epilogue of six dated cards and a land card). Source of truth for the beats,
 * numbers and wording is docs/missions/m24-evacuation-day.md; the dialogue ids below (d-halt,
 * d-fort ...) are the script's ids. Rulings: docs/decisions/0017-m24-evacuation-day-content.md,
 * 0022 (Native source handling), 0027-m24-script-rulings.md.
 *
 * One map (set #6, a lower Manhattan crop of 0.55 km2, no second stage) and one role segment,
 * a free Black Loyalist boatman (composite). Coordinates are map-local metres, origin at the crop
 * centre, +x east, +z south (-z north), heading 0 = north, clockwise. Every position is a
 * blockout value until the art director has opened a copy of the Ratzer plan (ADR 0017).
 *
 * No Native person is an actor, a group or a role in this mission, so no `camp` is set. The
 * three Tier A cards (c-gnaden, the Treaty line in c-paris, c-land) are narrator-only
 * cutscenes whose sentences are each nation's own or the Park Service's, attributed in the
 * caption. No nation was contacted and none has reviewed this mission (ADR 0011 D-14).
 *
 * Not exported from data/index.ts on purpose: mission select reads every MissionDef that file
 * exports, and an exported M24 would unlock after M12 (ADR 0014). It is listed in
 * ./unreleased.ts and covered by tests/unit/mission-data-m24.test.ts.
 */

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const at = (x: number, z: number, headingDeg?: number): Transform =>
  headingDeg === undefined ? { position: v(x, z) } : { position: v(x, z), headingDeg };
const path = (id: string, points: Vec3[]): PathDef => ({ id, points });
const circle = (id: string, center: Vec3, radius: number, label?: string): ZoneDef =>
  label ? { id, label, shape: 'circle', center, radius } : { id, shape: 'circle', center, radius };
const polygon = (id: string, points: Array<[number, number]>): ZoneDef => ({
  id,
  shape: 'polygon',
  points: points.map(([x, z]) => ({ x, z })),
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
const sound = (id: string, where?: string): Action =>
  where === undefined ? { do: 'playSound', sound: id } : { do: 'playSound', sound: id, at: where };

// ---------------------------------------------------------------------------
// Sources named on caption lines (wording attested on the page opened for the script)
// ---------------------------------------------------------------------------

const RIKER: SourceRef = {
  title:
    'James Riker, "Evacuation Day," 1783: Its Many Stirring Events, with Recollections of Capt. John Van Arsdale (New York, 1883)',
  url: 'https://www.gutenberg.org/ebooks/33419',
};
const FRAUNCES: SourceRef = {
  title:
    'Fraunces Tavern Museum, "Evacuation, Occupation, and Farewell: The Last Chapter of the Revolutionary War in New York City"',
  url: 'https://www.frauncestavernmuseum.org/evacuation-day-washingtons-farewell',
};
const KING: SourceRef = {
  title:
    'Boston King, Memoirs of the Life of Boston King, a Black Preacher (1798), "Experiences of a Black Loyalist"',
  url: 'https://teachingamericanhistory.org/document/experiences-of-a-black-loyalist/',
};
const NS_SETTLEMENT: SourceRef = {
  title: 'Nova Scotia Archives, "Settlement"',
  url: 'https://archives.novascotia.ca/african-heritage/settlement/',
};
const DELAWARE_NATION: SourceRef = {
  title: 'Delaware Nation (Oklahoma), "History"',
  url: 'https://www.delawarenation-nsn.gov/history/',
};
const SHAW: SourceRef = {
  title: 'Captain Samuel Shaw, "An Officer\'s Account of Washington\'s Remarks" (April 1783)',
  url: 'https://teachingamericanhistory.org/document/an-officers-account-of-washingtons-remarks/',
};
const NPS_SIX_NATIONS: SourceRef = {
  title: 'National Park Service, "The Six Nations Confederacy during the American Revolution"',
  url: 'https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm',
};
const MSA: SourceRef = {
  title: 'Maryland State Archives, "Address to Congress on Resigning His Commission"',
  url: 'https://msa.maryland.gov/msa/stagser/s1259/131/html/gwresign.html',
};
const NPS_ONEIDA: SourceRef = {
  title: 'National Park Service, "The Oneida Nation in the American Revolution"',
  url: 'https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm',
};
const ONEIDA_WI: SourceRef = {
  title:
    'Oneida Nation of Wisconsin, Cultural Heritage Department, "Oneida Land Claims Time Line of New York State"',
  url: 'https://oneida-nsn.gov/wp-content/uploads/2016/04/ONEIDA-LAND-CLAIMS-TIME-LINE-OF-NEW-YORK-STATE-9.13.pdf',
};
const DELAWARE_TRIBE: SourceRef = {
  title: 'Delaware Tribe of Indians, "The Walking Purchase"',
  url: 'https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf',
};

// ---------------------------------------------------------------------------
// Captions. Tone on every line; shouted lines carry `delivery`; `to` names the listener
// (ADR 0023). Durations are the engine's own formula (captionDurationMs), so no line sets
// durationMs. No real person speaks: Washington, Knox, Clinton, Van Arsdale, Carleton and Birch
// are named only in the narrator's lines, with the source on them.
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
      'On 25 November 1783 the last British troops left New York, which they had held for seven years. Henry Knox led about 800 American soldiers in from the north, and George Washington and Governor George Clinton rode in behind.',
      'neutral',
    ),
    l(
      'narrator',
      'James Riker wrote in 1883 that it was a "cold, but radiant morning," with "a keen nor\'wester" blowing.',
      'neutral',
      { attested: RIKER },
    ),
    l(
      'narrator',
      'The city was a wreck after seven years and two great fires. The Fraunces Tavern Museum says Washington saw "a desolate city of empty lots, burned-out buildings, and churches despoiled of pews."',
      'neutral',
      { attested: FRAUNCES },
    ),
    l(
      'narrator',
      'You are a private in a Continental light infantry company. The orders of 24 November send one company of the light infantry to Fort George as the main guard.',
      'neutral',
    ),
  ],
  'd-halt': [
    l(
      'narrator',
      'Knox\'s column has halted on Broadway, opposite Cape\'s Tavern. Riker says crowds lined the streets and women leaned from the windows, drawn "by the beat of the American drums."',
      'neutral',
      { attested: RIKER },
    ),
    l(
      'sgt-lt',
      'Light company, fall in on me. We are the main guard. We march to Fort George, take it over and hold it until the colors are up. Pieces on your shoulders and eyes front.',
      'determined',
      { to: 'player' },
    ),
    l(
      'mate-lt',
      'Seven years I have waited to walk down this street. Now I am afraid I will spend it looking at my feet.',
      'warm',
      { to: 'player' },
    ),
  ],
  'd-n1-step': [
    l(
      'sgt-lt',
      'Good. Keep your dress and your interval. Half this city is looking at us.',
      'determined',
      { to: 'player' },
    ),
    l(
      'narrator',
      'Riker writes that for all the joy of the day "not the slightest outbreak or disturbance occurred."',
      'neutral',
      { attested: RIKER },
    ),
  ],
  'd-n1-crowd': [
    l(
      'crowd-w',
      'Come here, soldier, you have earned a cup! They say it is over, they say it is truly over!',
      'happy',
      { to: 'player' },
    ),
    l('sgt-lt', 'Main guard! Back in the file, or you will march behind the rear guard!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-n1-kin': [
    l(
      'mate-lt',
      'Your brother? In this crush? He could be anywhere on Broadway. Go and look, and be quick.',
      'afraid',
      { to: 'player' },
    ),
    l(
      'sgt-lt',
      'You there, back in the file! The rear guard takes up any man who falls out!',
      'angry',
      { delivery: 'shout', to: 'player' },
    ),
  ],
  'd-kin-found': [
    l(
      'narrator',
      "The crowd gives you a hundred faces and none of them is your brother's. The drums are already moving down Broadway.",
      'neutral',
    ),
  ],
  'd-n1-hesitate': [
    l('sgt-lt', 'Step off, I said! Left foot first, and eyes front!', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-march-1': [
    l(
      'narrator',
      'Riker says the citizens who rode out to meet Washington each wore a sprig of laurel in the hat and, on the left breast, a Union cockade of black and white ribbon.',
      'neutral',
    ),
    l(
      'mate-lt',
      'Look at the lots. Chimneys and cellar holes all the way down to the river, and canvas strung between the walls where somebody had to sleep.',
      'sad',
      { to: 'player' },
    ),
  ],
  'd-march-2': [
    l(
      'narrator',
      'The Great Fire of September 1776 destroyed hundreds of buildings. Sources count from 493 houses to 1,500, and they still argue whether it was set or an accident.',
      'neutral',
    ),
    l(
      'narrator',
      'Riker writes that refugees "occupied huts made by stretching canvass from the ruined walls of the burnt districts."',
      'neutral',
      { attested: RIKER },
    ),
  ],
  'd-march-3': [
    l(
      'narrator',
      'At Bowling Green the pedestal is empty. The Park Service says the statue of George III was toppled on 9 July 1776.',
      'neutral',
    ),
    l(
      'mate-lt',
      'There is the fort, and not a gun on the wall. They have left us nothing to take but the ground.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-fort': [
    l(
      'narrator',
      'Fort George is dismantled. Riker says the British took the stores and the heavy guns on board and left other cannon dismounted under the walls.',
      'neutral',
    ),
    l(
      'narrator',
      'The British left their flag on the staff. A letter written the next day says, "they cut away the halyards from the flagstaff in the fort, and likewise greased the post; so that we were obliged to have a ladder to fix a new rope."',
      'neutral',
      { attested: RIKER },
    ),
    l(
      'sgt-lt',
      'Main guard, to the staff, and stand your ground. Nobody leaves until the colors are up. Whatever you see, you keep your post.',
      'determined',
      { to: 'player' },
    ),
    l(
      'narrator',
      'The usual story, as Riker tells it, is that a sergeant named John Van Arsdale climbed the pole on cleats and took the flag down. Captain John Van Dyck wrote in 1831 that "there was no British flag on the staff to pull down." Both are reported long after.',
      'neutral',
    ),
    l(
      'narrator',
      'Impatient men fired three or four guns with the colors on a pole before they were raised on the staff. Riker calls this "premature and humiliating."',
      'neutral',
      { attested: RIKER },
    ),
    l(
      'narrator',
      'Out on the water, boats full of British soldiers rest on their oars. In one account they "kept silence" and watched the Americans try to hoist the colors.',
      'neutral',
      { attested: RIKER },
    ),
  ],
  'd-ladder': [
    l(
      'ladder-man',
      'You, soldier, take the foot of this ladder and hold her steady. The pole is slick as a wet eel, and I would like the lad to come down the same way he went up.',
      'determined',
      { to: 'player' },
    ),
    l('player', 'I have her. Go on.', 'determined', { to: 'ladder-man' }),
  ],
  'd-trunk': [
    l(
      'loy-woman',
      'Please, soldier. Only the trunk, down to the steps. The boat will not wait, and I cannot lift it and the child.',
      'afraid',
      { to: 'player' },
    ),
    l('loy-man', 'We sold what we could. The rest is in that trunk.', 'sad', { to: 'player' }),
    l('player', 'Mind the stones. I have it.', 'warm', { to: 'loy-woman' }),
    l(
      'narrator',
      'The Dictionary of Canadian Biography says about 30,000 troops and up to 27,000 refugees left New York between May 1782 and November 1783. The Gotham Center calls the refugees Black and white British subjects.',
      'neutral',
    ),
  ],
  'd-wash': [
    l(
      'narrator',
      "Washington and Governor Clinton ride up from Cape's Tavern with their suites. By the orders, the officers salute, the troops present arms and the drums beat a march.",
      'neutral',
    ),
    l('sgt-lt', 'Present arms!', 'determined', { delivery: 'shout', to: 'player' }),
  ],
  'd-colors': [
    l(
      'narrator',
      'The American flag goes up and the artillery fires thirteen guns. The British boats row out to their ships, which weigh anchor and go down the bay.',
      'neutral',
    ),
    l('mate-lt', 'Thirteen. I counted every one, and I would count them again.', 'happy', {
      to: 'player',
    }),
    l('sgt-lt', 'Stand easy. That is the post done, and well done.', 'warm', { to: 'player' }),
  ],
  'd-seg-card': [
    l(
      'narrator',
      'Between April and November 1783 clerks wrote down Black men, women and children as they boarded British ships, in the Book of Negroes. The Nova Scotia Museum says over 3,000 Black Loyalists were enrolled. The Book lists people who were free and people still listed as the property of Loyalists.',
      'neutral',
    ),
    l(
      'narrator',
      'You are free. You came into the British lines in 1776 and have worked the North River boats since. The paper in your coat ends, "By Order of Brigadier General Birch."',
      'neutral',
    ),
    l(
      'narrator',
      'Boston King, who sailed in July, wrote that a report went round New York that those who had come into the lines would be given up to their owners. Then, he wrote, "each of us received a certificate from the commanding officer at New-York, which dispelled all our fears."',
      'neutral',
      { attested: KING },
    ),
  ],
  'd-neighbor': [
    l(
      'neighbor',
      'I never got a paper. I have my name and the men who know it. Would you speak for me, if the clerk asks?',
      'afraid',
      { to: 'player' },
    ),
    l('player', "We worked the same landing in the summer of '78. I will say so.", 'determined', {
      to: 'neighbor',
    }),
    l(
      'narrator',
      'The Gotham Center writes that the commission at Fraunces Tavern settled disputed claims by testimony and documents. A certificate was not always enough.',
      'neutral',
    ),
  ],
  'd-quay': [
    l(
      'narrator',
      "The line runs along the quay to the clerk's table, families together, with bundles and trunks. The register stays open until 30 November.",
      'neutral',
    ),
    l(
      'woman-bundle',
      'Would you take the other end? It is only bedding and a kettle, but my arms are finished and I will not set it down in this mud.',
      'exhausted',
      { to: 'player' },
    ),
  ],
  'd-n2-help': [
    l('player', 'Give it here. We go to the table together.', 'warm', { to: 'woman-bundle' }),
    l('woman-bundle', 'Thank you. I will remember this, whoever you are.', 'warm', {
      to: 'player',
    }),
  ],
  'd-n2-ignore': [
    l(
      'narrator',
      'The line shuffles forward. She sets the bundle down in the mud, lifts it again, and says nothing.',
      'neutral',
    ),
  ],
  'd-n2-hesitate': [
    l('woman-bundle', 'Never mind. Never mind, I will manage.', 'sad', { to: 'player' }),
  ],
  'd-place': [
    l(
      'narrator',
      'You step into her place. The line moves up, and she is left behind with her bundle.',
      'neutral',
    ),
    l(
      'narrator',
      'No source records a scene like this, and this game does not score it.',
      'neutral',
    ),
  ],
  'd-clerk': [
    l(
      'clerk',
      'Name. Age. When did you come in, and by whose proclamation? And what paper have you?',
      'neutral',
      { to: 'player' },
    ),
    l(
      'narrator',
      'Ships were inspected one by one. In May Washington named Egbert Benson, William Stephens Smith and Daniel Parker his commissioners of embarkation.',
      'neutral',
    ),
  ],
  'd-n3-record': [
    l(
      'player',
      'I came into the lines in 1776, and I have worked the North River boats ever since. Here is my paper.',
      'determined',
      { to: 'clerk' },
    ),
    l('clerk', "Birch's name. That will do. Stand there.", 'neutral', { to: 'player' }),
  ],
  'd-n3-witness': [
    l(
      'witness-pio',
      "I knew him on the boats in the summer of '78. He is what he says he is.",
      'determined',
      { to: 'clerk' },
    ),
    l(
      'clerk',
      'A paper and a witness both. That is more than most bring. Stand there.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-n3-other': [
    l(
      'clerk-2',
      'This table is for the other ship. You want the first table, and the line has moved up since you left it.',
      'neutral',
      { to: 'player' },
    ),
    l('player', 'Then I will go back.', 'exhausted', { to: 'clerk-2' }),
  ],
  'd-n3-hesitate': [
    l('clerk', 'Next! If you cannot say it, stand aside and let the line go by.', 'angry', {
      delivery: 'shout',
      to: 'player',
    }),
  ],
  'd-vouch': [
    l('clerk', 'No paper? Who speaks for this man?', 'neutral', { to: 'neighbor' }),
    l(
      'player',
      "I do. We worked the same landing, and I have known him since the winter of '77.",
      'determined',
      { to: 'clerk' },
    ),
    l('clerk', 'Then I write that down, and your name beside it.', 'neutral', { to: 'player' }),
  ],
  'd-entered': [
    l(
      'narrator',
      'The clerk writes: name, age. Left his owner in 1776. Certificate of General Birch. Bound for Nova Scotia.',
      'neutral',
    ),
    l(
      'clerk',
      'The master will call your name when the boat is ready. Mind the gangway.',
      'neutral',
      { to: 'player' },
    ),
  ],
  'd-nova': [
    l(
      'narrator',
      'You are entered in the Book, and you go aboard. The island is behind you.',
      'neutral',
    ),
    l(
      'narrator',
      'The Nova Scotia Archives says Black Loyalists received "indifferent and inferior treatment compared to white Loyalists" when land and supplies were granted.',
      'neutral',
      { attested: NS_SETTLEMENT },
    ),
    l(
      'narrator',
      'Birchtown, Nova Scotia, took its name from the general whose name was on many of the certificates. In 1792 some 1,200 Black Loyalists left Nova Scotia for Sierra Leone.',
      'neutral',
    ),
  ],
  'd-gnaden': [
    l(
      'narrator',
      'The Delaware Nation\'s history page says: "On March 8th 1782, American militiamen slaughtered 96 Lenape elders, men, women, children, and infants at Gnadenhutten, Ohio."',
      'neutral',
      { attested: DELAWARE_NATION },
    ),
    l(
      'narrator',
      'The page calls them Christianized Moravian Lenape "known for their neutrality and pacifism, murdered in cold blood." This is the Delaware Nation\'s account.',
      'neutral',
      { attested: DELAWARE_NATION },
    ),
    l(
      'narrator',
      'The Delaware Nation (Oklahoma), the Delaware Tribe of Indians (Oklahoma) and the Delaware Nation at Moraviantown (Ontario) are among the descendants of the Lenape.',
      'neutral',
    ),
  ],
  'd-newburgh': [
    l(
      'narrator',
      'At Newburgh, New York, officers angry about unpaid wages were urged to confront Congress. On 15 March Washington asked them to trust it, and on 19 March Congress voted full pay for five years.',
      'neutral',
    ),
    l(
      'narrator',
      'Captain Samuel Shaw reported that Washington put on his spectacles and said he had "grown gray in their service, and now found himself growing blind."',
      'neutral',
      { attested: SHAW },
    ),
  ],
  'd-paris': [
    l(
      'narrator',
      'Four men signed the Treaty of Paris: David Hartley for Britain, and John Adams, Benjamin Franklin and John Jay for the United States.',
      'neutral',
    ),
    l(
      'narrator',
      'No Native nation signed it. The Park Service writes that "neither the English nor the Americans had made provisions for their Six Nations allies."',
      'neutral',
      { attested: NPS_SIX_NATIONS },
    ),
  ],
  'd-fraunces': [
    l(
      'narrator',
      'At Fraunces Tavern Washington told his officers, in Tallmadge\'s memoir, "With a heart full of love and gratitude I now take leave of you." Knox was the first to embrace him.',
      'neutral',
      { attested: FRAUNCES },
    ),
  ],
  'd-annapolis': [
    l(
      'narrator',
      'In the Maryland State House at Annapolis, Washington gave his commission back to Congress.',
      'neutral',
    ),
    l(
      'narrator',
      '"I here offer my Commission, and take my leave of all the employments of public life."',
      'neutral',
      { attested: MSA },
    ),
    l('narrator', 'Then he went home.', 'neutral'),
  ],
  'd-land': [
    l(
      'narrator',
      'The Park Service writes that a provision of the 1784 Treaty of Fort Stanwix "secured the Oneida and Tuscarora their traditional lands," but "the new government never enforced this part of the treaty." New York\'s negotiations from 1785 left the Oneida "a small reservation of 32 acres near the modern City of Sherrill, NY."',
      'neutral',
      { attested: NPS_ONEIDA },
    ),
    l(
      'narrator',
      'The Oneida Nation of Wisconsin\'s timeline counts "26 transactions" between 1795 and 1846 by which New York acquired the remaining land, and says the Supreme Court ruled for the Oneida in a test case in 1985.',
      'neutral',
      { attested: ONEIDA_WI },
    ),
    l(
      'narrator',
      'The Delaware Nation\'s history page says that between 1778 and 1830 the Lenape governing bodies that became the Delaware Nation and the Delaware Tribe of Indians were "party to over 15 treaties with the United States," each "eventually broken or forced into renegotiation."',
      'neutral',
      { attested: DELAWARE_NATION },
    ),
    l(
      'narrator',
      'The Delaware Tribe of Indians writes that after the Walking Purchase of 1737 the Lenape trek west "lasted 130 years" and ended in what is now Oklahoma.',
      'neutral',
      { attested: DELAWARE_TRIBE },
    ),
    l(
      'narrator',
      'The Oneida Indian Nation, the Oneida Nation of Wisconsin and the Haudenosaunee Confederacy, and the Delaware Nation, the Delaware Tribe of Indians and the Delaware Nation at Moraviantown, carry these histories today.',
      'neutral',
    ),
  ],
};

// ---------------------------------------------------------------------------
// Roles and cards
// ---------------------------------------------------------------------------

const REGION = 'New York';

/**
 * A light infantry private of Knox's column: a composite, fixed male. The musket is carried,
 * not fired: no rounds (script 1; Changes, item 4), so nothing here can be fired early.
 */
const LIGHT_PRIVATE: RoleDef = {
  title: "A private of the light infantry in Knox's column (composite)",
  sex: 'male',
  side: 'patriot',
  outfit: 'continental-light-infantry',
  loadout: ['continental-musket', 'bayonet'],
  rounds: 0,
};

/** A free Black Loyalist boatman who holds a certificate signed under Brig. Gen. Birch (D-35). */
const LOYALIST_BOATMAN: RoleDef = {
  title: 'A free Black Loyalist, a boatman (composite)',
  sex: 'male',
  side: 'loyalist',
  outfit: 'civilian-boatman',
  loadout: [],
  rounds: 0,
};

const segments: SegmentDef[] = [
  {
    id: 'seg-loyalist',
    role: LOYALIST_BOATMAN,
    card: {
      date: { start: '1783-11-26', end: '1783-11-30', label: 'Late November 1783' },
      place: { name: 'The North River wharves, New York', region: REGION },
    },
    spawn: at(-170, 20, 270),
  },
];

const epilogueCard = (iso: string, label: string, place: string, region: string): Action => ({
  do: 'showCard',
  card: { date: { start: iso, label }, place: { name: place, region } },
  seconds: 4,
});
const GNADEN_CARD = epilogueCard('1782-03-08', 'March 8, 1782', 'Gnadenhutten, Ohio', 'Ohio');
const NEWBURGH_CARD = epilogueCard(
  '1783-03-15',
  'March 15, 1783',
  'Newburgh, New York',
  'New York',
);
const PARIS_CARD = epilogueCard('1783-09-03', 'September 3, 1783', 'Paris, France', 'France');
const FRAUNCES_CARD = epilogueCard(
  '1783-12-04',
  'December 4, 1783',
  'Fraunces Tavern, New York',
  'New York',
);
const ANNAPOLIS_CARD = epilogueCard(
  '1783-12-23',
  'December 23, 1783, noon',
  'The State House, Annapolis, Maryland',
  'Maryland',
);

// ---------------------------------------------------------------------------
// Map: set #6, the lower Manhattan crop, 550 x 1000 m (0.55 km2). Broadway is folded to about
// 0.6 of its real length (script 1.1). All positions are blockout values (ADR 0017).
// ---------------------------------------------------------------------------

const zones: ZoneDef[] = [
  circle('z-halt', v(20, -160), 18),
  circle('z-file', v(10, -150), 8, "The light company's file"),
  // A lane about 36 m wide along p-broadway (the march keeps to it).
  polygon('z-lane', [
    [2, -164],
    [-13, -112],
    [-28, -92],
    [-28, 0],
    [-28, 95],
    [-38, 190],
    [-38, 216],
    [-2, 216],
    [8, 190],
    [8, 95],
    [8, 0],
    [8, -88],
    [23, -108],
    [38, -158],
  ]),
  circle('z-wall', v(-10, -90), 25, 'Wall Street'),
  circle('z-burned', v(-10, -30), 25),
  circle('z-green', v(-10, 95), 25, 'Bowling Green'),
  { id: 'z-crowd', shape: 'box', center: v(50, -140), size: { x: 30, y: 4, z: 40 } },
  circle('z-kin', v(70, -150), 10),
  circle('z-crowd-s', v(-55, 0), 30),
  circle('z-crowd-fort', v(-90, 140), 25),
  circle('z-post', v(-20, 210), 38, 'Fort George flagstaff'),
  circle('z-post-wide', v(-20, 210), 75),
  circle('z-steps', v(-70, 245), 10, 'Water stairs'),
  circle('z-approach', v(-15, 170), 15),
  // The segment (a different day, on the Hudson shore).
  circle('z-seg-start', v(-170, 20), 14),
  circle('z-queue', v(-215, 5), 20, 'The line at the quay'),
  circle('z-neighbor', v(-195, 14), 10),
  circle('z-clerk', v(-235, -25), 14, "Clerk's table"),
  circle('z-other', v(-235, 40), 12, 'The other table'),
  circle('z-witness', v(-165, -60), 12),
  circle('z-gang', v(-262, -27), 10, 'Gangway'),
  circle('z-quay-crowd', v(-245, 10), 45),
];

const markers: MarkerDef[] = [
  marker('m-file', 'The light company', 'z-file'),
  marker('m-crowd', 'The cheering crowd', 'z-crowd'),
  marker('m-kin', 'The crowd on Broadway', 'z-kin'),
  marker('m-post', 'Fort George flagstaff', 'z-post'),
  marker('m-ladder', 'The ladder at the staff', v(-16, 205)),
  marker('m-trunk', 'A Loyalist family', v(-55, 225)),
  marker('m-steps', 'The water stairs', 'z-steps'),
  marker('m-queue', 'The line at the quay', 'z-queue'),
  { ...marker('m-neighbor', 'A neighbor with no paper', 'z-neighbor'), side: 'friend' },
  marker('m-clerk', "The clerk's table", 'z-clerk'),
  { ...marker('m-witness', 'A man who knows your record', 'z-witness'), side: 'friend' },
  marker('m-other', 'The other table', 'z-other'),
  marker('m-gang', 'The gangway', 'z-gang'),
  marker('m-boats', 'British boats off the Battery', v(-90, 290), false),
  marker('m-boats-away', 'The ships in the bay', v(-170, 410), false),
  marker('m-offstage', 'Out of the scene', v(240, -420), false),
];

const paths: PathDef[] = [
  // The column's route and the player's lane.
  path('p-broadway', [
    v(20, -160),
    v(5, -110),
    v(-10, -90),
    v(-10, 0),
    v(-10, 95),
    v(-20, 190),
    v(-20, 210),
  ]),
  // Washington and Clinton riding up to the staff from behind the houses east of the fort.
  path('p-procession', [v(62, 176), v(20, 176), v(-18, 175)]),
];

// ---------------------------------------------------------------------------
// Cast (script 8.1). Nobody here is Native, so no `camp` is set anywhere.
// ---------------------------------------------------------------------------

const actors: ActorDef[] = [
  {
    id: 'sgt-lt',
    name: 'A sergeant of the light company',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(14, -152, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'mate-lt',
    name: 'A young man of your file',
    character: 'continental-private',
    side: 'patriot',
    spawn: at(6, -150, 180),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'knox',
    name: 'Maj. Gen. Henry Knox',
    character: 'continental-officer',
    mount: 'horse-officer',
    side: 'patriot',
    spawn: at(42.5, -167, 180),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'knox-henry',
  },
  {
    id: 'washington',
    name: 'Gen. George Washington',
    character: 'continental-officer',
    mount: 'horse-bay',
    side: 'patriot',
    spawn: at(62, 176, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'washington-george',
  },
  {
    id: 'clinton',
    name: 'Gov. George Clinton',
    character: 'civilian-gentleman',
    mount: 'horse-bay',
    side: 'patriot',
    spawn: at(66, 180, 270),
    behavior: 'idle',
    essential: true,
    historicalFigure: 'clinton-george',
  },
  {
    id: 'suite-1',
    name: 'An officer of the suite',
    character: 'continental-officer',
    mount: 'horse-bay',
    side: 'patriot',
    spawn: at(70, 178, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'suite-2',
    name: 'An officer of the suite',
    character: 'continental-officer',
    mount: 'horse-bay',
    side: 'patriot',
    spawn: at(74, 182, 270),
    behavior: 'idle',
    essential: true,
  },
  {
    id: 'crowd-w',
    name: 'A woman in the crowd',
    character: 'civilian-woman-middling',
    side: 'civilian',
    spawn: at(52, -138, 270),
    behavior: 'idle',
  },
  {
    id: 'ladder-man',
    name: 'A man at the staff',
    character: 'continental-artillery',
    side: 'patriot',
    spawn: at(-16, 205, 180),
    behavior: 'idle',
  },
  {
    id: 'loy-woman',
    name: 'A Loyalist woman',
    character: 'civilian-woman-middling',
    side: 'loyalist',
    spawn: at(-55, 225, 225),
    behavior: 'idle',
  },
  {
    id: 'loy-man',
    name: 'A Loyalist man',
    character: 'civilian-artisan',
    side: 'loyalist',
    spawn: at(-58, 228, 225),
    behavior: 'idle',
  },
  {
    id: 'loy-child',
    name: 'A Loyalist child',
    character: 'civilian-boy',
    side: 'loyalist',
    spawn: at(-53, 228, 225),
    behavior: 'idle',
  },
  {
    id: 'woman-bundle',
    name: 'A woman in the line',
    character: 'civilian-woman-working',
    side: 'loyalist',
    spawn: at(-212, 2, 270),
    behavior: 'idle',
  },
  {
    id: 'neighbor',
    name: 'A neighbor with no paper',
    character: 'civilian-artisan',
    side: 'loyalist',
    spawn: at(-195, 14, 270),
    behavior: 'idle',
  },
  {
    id: 'clerk',
    name: 'A clerk at the table',
    character: 'civilian-gentleman',
    side: 'british',
    spawn: at(-238, -27, 90),
    behavior: 'idle',
  },
  {
    id: 'clerk-2',
    name: 'A clerk at the other table',
    character: 'civilian-gentleman',
    side: 'british',
    spawn: at(-238, 38, 90),
    behavior: 'idle',
  },
  {
    id: 'witness-pio',
    name: 'A man of the Black Pioneers (composite)',
    character: 'civilian-artisan',
    side: 'loyalist',
    spawn: at(-165, -60, 270),
    behavior: 'idle',
  },
];

const FOOT_KIT = ['continental-musket', 'bayonet'];

const groups: GroupDef[] = [
  {
    id: 'g-light',
    side: 'patriot',
    unit: 'Light company, the main guard (12 shown)',
    character: 'continental-private',
    loadout: FOOT_KIT,
    count: 12,
    formation: 'column',
    spawn: at(10, -150, 180),
    behavior: 'idle',
    npc: { troop: 'continental' },
  },
  {
    id: 'g-column',
    side: 'patriot',
    unit: "Knox's column behind the main guard (24 shown of about 800)",
    character: 'continental-private',
    loadout: FOOT_KIT,
    count: 24,
    formation: 'column',
    spawn: at(30, -195, 180),
    behavior: 'idle',
    npc: { troop: 'continental' },
  },
  {
    id: 'g-crowd-n',
    side: 'civilian',
    unit: "Spectators at Cape's Tavern and the Wall Street end (14)",
    character: 'civilian-artisan',
    count: 14,
    formation: 'crowd',
    spawn: at(50, -140, 270),
    behavior: 'crowd:z-crowd',
  },
  {
    id: 'g-crowd-s',
    side: 'civilian',
    unit: 'Spectators in the burned district and at Bowling Green (12)',
    character: 'civilian-woman-working',
    count: 12,
    formation: 'crowd',
    spawn: at(-55, 0, 90),
    behavior: 'crowd:z-crowd-s',
  },
  {
    id: 'g-crowd-fort',
    side: 'civilian',
    unit: 'Spectators at the Battery (14)',
    character: 'civilian-gentleman',
    count: 14,
    formation: 'crowd',
    spawn: at(-90, 140, 135),
    behavior: 'crowd:z-crowd-fort',
    initial: false,
  },
  {
    id: 'g-gunners',
    side: 'patriot',
    unit: 'American gunners at the Battery (4 shown)',
    character: 'continental-artillery',
    loadout: ['six-pounder'],
    count: 4,
    formation: 'line',
    spawn: at(-45, 240, 180),
    behavior: 'idle',
    initial: false,
    npc: { troop: 'regular' },
  },
  {
    id: 'g-boat-crew-1',
    side: 'british',
    unit: 'British soldiers resting on their oars (4)',
    character: 'redcoat-line-infantry',
    count: 4,
    formation: 'line',
    spawn: at(-90, 290, 180),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-boat-crew-2',
    side: 'british',
    unit: 'British soldiers resting on their oars (4)',
    character: 'redcoat-line-infantry',
    count: 4,
    formation: 'line',
    spawn: at(-100, 300, 180),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-queue',
    side: 'loyalist',
    unit: 'The line at the quay, families together (16 shown)',
    character: 'civilian-artisan',
    count: 16,
    formation: 'crowd',
    spawn: at(-220, -5, 270),
    behavior: 'idle',
    initial: false,
  },
  {
    id: 'g-quay-crowd',
    side: 'civilian',
    unit: 'Porters, carters and sailors on the wharf (8)',
    character: 'sailor',
    count: 8,
    formation: 'crowd',
    spawn: at(-250, 30, 270),
    behavior: 'crowd:z-quay-crowd',
    initial: false,
  },
  {
    id: 'g-quay-guard',
    side: 'british',
    unit: 'British soldiers at the gangway (4)',
    character: 'redcoat-line-infantry',
    count: 4,
    formation: 'line',
    spawn: at(-258, -22, 90),
    behavior: 'line-hold',
    initial: false,
  },
];

// ---------------------------------------------------------------------------
// Cutscenes (script 12.3). Shots are blockout positions; every Tier A cutscene is landscape
// only, with no figure held on any shot. Sounds are `cues` (S-52), timed from the cutscene's
// start, so none plays before its cutscene.
// ---------------------------------------------------------------------------

const INTRO_SHOTS: CameraShot[] = [
  { from: { x: 25, y: 2.5, z: -205 }, lookAt: { x: 20, y: 2, z: -150 }, seconds: 5 },
  {
    from: { x: 10, y: 30, z: -380 },
    lookAt: { x: -5, y: 2, z: -120 },
    to: { x: 10, y: 24, z: -300 },
    seconds: 12,
  },
  {
    from: { x: -160, y: 6, z: -80 },
    lookAt: { x: -190, y: 3, z: -20 },
    to: { x: -130, y: 5, z: -70 },
    seconds: 15,
  },
  { from: { x: 45, y: 2.4, z: -190 }, lookAt: { x: 20, y: 1.8, z: -155 }, seconds: 14 },
];
const INTRO_SECONDS = INTRO_SHOTS.reduce((sum, s) => sum + s.seconds, 0);

const cutscenes: MissionDef['cutscenes'] = [
  {
    id: 'c-intro',
    shots: INTRO_SHOTS,
    dialogue: 'd-intro',
    cues: [
      { at: 6, sound: 'snd-crowd-cheer' },
      { at: 20, sound: 'snd-wind-harbour' },
    ],
  },
  {
    id: 'c-colors',
    dialogue: 'd-colors',
    // The thirteen guns as line 1 begins; the boats' oars a few seconds later.
    cues: [
      { at: 1, sound: 'snd-guns-thirteen' },
      { at: 8, sound: 'snd-oars-water' },
    ],
    shots: [
      { from: { x: -45, y: 4, z: 180 }, lookAt: { x: -20, y: 14, z: 210 }, seconds: 8 },
      { from: { x: -60, y: 3, z: 250 }, lookAt: { x: -90, y: 1, z: 290 }, seconds: 6 },
      { from: { x: -100, y: 25, z: 300 }, lookAt: { x: -170, y: 2, z: 410 }, seconds: 4 },
    ],
  },
  {
    id: 'c-place',
    dialogue: 'd-place',
    shots: [
      { from: { x: -205, y: 2, z: 0 }, lookAt: { x: -215, y: 1.5, z: 5 }, seconds: 8 },
      { from: { x: -225, y: 2, z: -10 }, lookAt: { x: -250, y: 1.5, z: -40 }, seconds: 7 },
      { from: { x: -200, y: 10, z: 40 }, lookAt: { x: -262, y: 3, z: -27 }, seconds: 5 },
    ],
  },
  {
    id: 'c-nova',
    dialogue: 'd-nova',
    cues: [{ at: 2, sound: 'snd-oars-water' }],
    shots: [
      { from: { x: -235, y: 3, z: -10 }, lookAt: { x: -272, y: 4, z: -30 }, seconds: 12 },
      { from: { x: -250, y: 8, z: -20 }, lookAt: { x: -270, y: 2, z: -60 }, seconds: 10 },
      { from: { x: -260, y: 15, z: 0 }, lookAt: { x: -275, y: 0, z: -90 }, seconds: 8 },
    ],
  },
  {
    id: 'c-gnaden',
    dialogue: 'd-gnaden',
    shots: [
      { from: { x: -95, y: 3, z: 262 }, lookAt: { x: -170, y: 1, z: 330 }, seconds: 14 },
      { from: { x: -110, y: 2.5, z: 270 }, lookAt: { x: -160, y: 1.8, z: 262 }, seconds: 10 },
      { from: { x: 10, y: 2, z: 100 }, lookAt: { x: -10, y: 6, z: 95 }, seconds: 10 },
    ],
  },
  {
    id: 'c-newburgh',
    dialogue: 'd-newburgh',
    shots: [
      { from: { x: -250, y: 3, z: -90 }, lookAt: { x: -270, y: 2, z: -140 }, seconds: 13 },
      { from: { x: -100, y: 3, z: 50 }, lookAt: { x: -120, y: 5, z: 40 }, seconds: 12 },
    ],
  },
  {
    id: 'c-paris',
    dialogue: 'd-paris',
    shots: [
      { from: { x: -95, y: 3, z: 258 }, lookAt: { x: -140, y: 0, z: 300 }, seconds: 11 },
      { from: { x: -110, y: 3, z: 275 }, lookAt: { x: -170, y: 0, z: 330 }, seconds: 10 },
    ],
  },
  {
    id: 'c-fraunces',
    dialogue: 'd-fraunces',
    shots: [
      { from: { x: 90, y: 2, z: 118 }, lookAt: { x: 110, y: 4, z: 135 }, seconds: 7 },
      { from: { x: 130, y: 2, z: 150 }, lookAt: { x: 110, y: 4, z: 135 }, seconds: 7 },
    ],
  },
  {
    id: 'c-annapolis',
    dialogue: 'd-annapolis',
    shots: [
      { from: { x: -100, y: 6, z: 262 }, lookAt: { x: -190, y: 2, z: 360 }, seconds: 9 },
      { from: { x: -110, y: 3, z: 275 }, lookAt: { x: -170, y: 2, z: 300 }, seconds: 8 },
    ],
  },
  {
    id: 'c-land',
    dialogue: 'd-land',
    shots: [
      { from: { x: -100, y: 5, z: 262 }, lookAt: { x: -200, y: 3, z: 360 }, seconds: 16 },
      { from: { x: -5, y: 2, z: 60 }, lookAt: { x: -12, y: 8, z: 95 }, seconds: 16 },
      { from: { x: -130, y: 5, z: -10 }, lookAt: { x: -190, y: 2, z: -60 }, seconds: 15 },
      { from: { x: -200, y: 8, z: 150 }, lookAt: { x: -275, y: 0, z: 260 }, seconds: 15 },
      { from: { x: -110, y: 4, z: 272 }, lookAt: { x: -170, y: 2, z: 380 }, seconds: 15 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Objectives (script 3.2): five primary, three optional
// ---------------------------------------------------------------------------

const objectives: MissionDef['objectives'] = [
  {
    id: 'o-fall-in',
    text: 'Fall in with the light company.',
    kind: 'primary',
    initiallyActive: true,
    marker: 'm-file',
    completeWhen: inZone('z-file'),
  },
  {
    id: 'o-column',
    text: 'Keep your place in the column to Fort George.',
    kind: 'primary',
    marker: 'm-post',
    completeWhen: all(inZone('z-post'), not(flag('left-column'))),
    failWhen: flag('left-column'),
  },
  {
    id: 'o-post',
    text: 'Stand your post until the colors are up.',
    kind: 'primary',
    marker: 'm-post',
    completeWhen: all(flag('colors-up'), not(flag('left-post'))),
    failWhen: flag('left-post'),
  },
  {
    id: 'o-wharf',
    text: "Reach the clerk's table.",
    kind: 'primary',
    marker: 'm-clerk',
    completeWhen: inZone('z-clerk'),
  },
  {
    id: 'o-book',
    text: 'Be entered in the Book.',
    kind: 'primary',
    marker: 'm-clerk',
    completeWhen: flag('entered'),
  },
  {
    id: 'o-gang',
    text: 'Go down to the gangway.',
    kind: 'optional',
    marker: 'm-gang',
    completeWhen: inZone('z-gang'),
  },
  {
    id: 'o-fort',
    text: 'Make your way to Fort George.',
    kind: 'optional',
    marker: 'm-post',
    completeWhen: inZone('z-post'),
  },
  {
    id: 'o-ladder',
    text: 'Hold the ladder at the staff.',
    kind: 'optional',
    marker: 'm-ladder',
    completeWhen: flag('ladder-held'),
  },
  {
    id: 'o-trunk',
    text: "Carry a Loyalist family's trunk to the steps.",
    kind: 'optional',
    marker: 'm-trunk',
    completeWhen: flag('trunk-done'),
  },
  {
    id: 'o-vouch',
    text: 'Speak for a neighbor with no paper.',
    kind: 'optional',
    marker: 'm-neighbor',
    completeWhen: flag('vouched'),
  },
];

// ---------------------------------------------------------------------------
// Choice nodes (script 4). Every node is a design frame: no source records one private, one
// boatman or one woman choosing. Nothing here changes anything outside M24.
// ---------------------------------------------------------------------------

/** What every N1 option does: the column steps off and the file goes with it. */
const STEP_OFF: Action[] = [
  setFlag('march-on'),
  behave('g-light', 'column-march:p-broadway'),
  behave('g-column', 'column-march:p-broadway'),
  behave('sgt-lt', 'column-march:p-broadway'),
  behave('mate-lt', 'follow:player'),
  objectiveOn('o-column'),
  checkpoint('cp-march'),
];

const choices: MissionDef['choices'] = [
  {
    id: 'n-column',
    prompt:
      'The main guard is falling in to march to Fort George. The crowd presses at the edge of the street.',
    speaker: 'sgt-lt',
    options: [
      {
        id: 'step',
        label: 'Step off and keep your place in the file',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You stepped off with the main guard and kept your place in the file.',
        do: [say('d-n1-step'), ...STEP_OFF],
      },
      {
        id: 'crowd',
        label: 'Step into the cheering crowd for a moment',
        tone: 'neutral',
        gradeWeight: 0,
        summary: 'You stepped into the cheering crowd, and the sergeant sent you back to the file.',
        do: [say('d-n1-crowd'), ...STEP_OFF, setFlag('crowd-step'), show('m-crowd')],
      },
      {
        id: 'kin',
        label: 'Break away to look for your brother in the crowd',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You left the ranks to look for your brother in the crowd.',
        do: [
          say('d-n1-kin'),
          ...STEP_OFF,
          setFlag('kin-step'),
          setFlag('left-column'),
          show('m-kin'),
        ],
      },
    ],
    hesitate: {
      summary: 'You froze, and the sergeant drove you into the file.',
      gradeWeight: -0.25,
      do: [say('d-n1-hesitate'), ...STEP_OFF],
    },
  },
  {
    id: 'n-quay',
    prompt: 'A woman in the line is losing her grip on a bundle of bedding and a kettle.',
    speaker: 'woman-bundle',
    options: [
      {
        id: 'help',
        label: 'Carry the bundle to the table with her',
        tone: 'heroic',
        gradeWeight: 1,
        summary: "You carried the woman's bundle to the clerk's table with her.",
        do: [
          say('d-n2-help'),
          { do: 'pair', kind: 'assist', actor: 'woman-bundle', with: ['player'] },
          setFlag('n2-done'),
        ],
      },
      {
        id: 'ignore',
        label: 'Keep your place and say nothing',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You kept your place in the line and said nothing.',
        do: [say('d-n2-ignore'), setFlag('n2-done')],
      },
      {
        id: 'place',
        label: 'Take her place in the line ahead',
        tone: 'dark',
        gradeWeight: -1,
        summary: "You took the woman's place in the line.",
        do: [cutscene('c-place'), end('o-wi-place')],
      },
    ],
    hesitate: {
      summary: 'You froze, and she said she would manage.',
      gradeWeight: -0.25,
      do: [say('d-n2-hesitate'), setFlag('n2-done')],
    },
  },
  {
    id: 'n-claim',
    prompt: 'The clerk waits with his pen over the ledger. Your paper is in your coat.',
    speaker: 'clerk',
    options: [
      {
        id: 'record',
        label: 'State your own record plainly',
        tone: 'heroic',
        historical: true,
        gradeWeight: 1,
        summary: 'You told the clerk your own record and showed your paper.',
        do: [say('d-n3-record')],
      },
      {
        id: 'witness',
        label: 'Fetch a man who knows your record',
        tone: 'neutral',
        historical: true,
        gradeWeight: 0,
        summary: 'You fetched a man who knew your record, and he spoke for you.',
        do: [setFlag('witness-sent'), show('m-witness')],
      },
      {
        id: 'other',
        label: 'Try the shorter line at the next table',
        tone: 'neutral',
        gradeWeight: -0.25,
        summary: 'You tried the other table, and it sent you back.',
        do: [setFlag('other-sent'), show('m-other')],
      },
    ],
    hesitate: {
      summary: 'You froze, and the clerk sent you to stand aside.',
      gradeWeight: -0.25,
      do: [say('d-n3-hesitate'), setFlag('other-sent'), show('m-other')],
    },
  },
];

// ---------------------------------------------------------------------------
// Triggers (script 13), in firing order. Alertness is 0 for the whole mission (ADR 0020
// decision 7). One list carries each long chain: a cutscene or card is a hold, so the actions
// after it wait for it to end, and the dialogue of a cutscene counts as done when it ends.
// ---------------------------------------------------------------------------

const SOLDIER_PHASE_CAST = [
  'sgt-lt',
  'mate-lt',
  'ladder-man',
  'loy-woman',
  'loy-man',
  'loy-child',
  'knox',
  'washington',
  'clinton',
  'suite-1',
  'suite-2',
];

/** The three N3 results, any of which brings the player to the entry (or to the vouching line). */
const CLAIM_SETTLED = any(done('d-n3-record'), done('d-n3-witness'), flag('other-back'));

const triggers: MissionDef['triggers'] = [
  // --- Beat 1: the halt at Cape's Tavern ---
  {
    id: 'tr-start',
    when: objective('o-fall-in', 'active'),
    do: [
      checkpoint('cp-start'),
      { do: 'setAlertness', level: 0 },
      show('m-file'),
      sound('snd-wind-harbour'),
      sound('snd-drum-muster'),
      say('d-halt'),
    ],
  },
  {
    id: 'tr-n1',
    when: all(inZone('z-file'), done('d-halt')),
    do: [hide('m-file'), { do: 'startChoice', node: 'n-column' }],
  },
  // --- Beat 2: the march down Broadway. The lane rule: outside z-lane for 8 s on the march
  // without having picked `crowd` or `kin` costs the column place (o-column).
  {
    id: 'tr-lane-start',
    repeat: true,
    when: all(
      flag('march-on'),
      not(inZone('z-lane')),
      not(flag('crowd-step')),
      not(flag('kin-step')),
      not(flag('at-post')),
    ),
    do: [startTimer('t-lane', 8)],
  },
  {
    id: 'tr-lane-back',
    repeat: true,
    when: all(flag('march-on'), inZone('z-lane')),
    do: [cancelTimer('t-lane')],
  },
  {
    id: 'tr-lane-out',
    when: timer('t-lane'),
    do: [setFlag('left-column'), objectiveOn('o-fort')],
  },
  {
    id: 'tr-crowd-out',
    repeat: true,
    when: all(flag('crowd-step'), not(inZone('z-lane')), not(flag('at-post'))),
    do: [startTimer('t-crowd', 45)],
  },
  {
    id: 'tr-crowd-back',
    repeat: true,
    when: all(flag('crowd-step'), inZone('z-lane')),
    do: [cancelTimer('t-crowd')],
  },
  {
    id: 'tr-kin-out',
    repeat: true,
    when: all(flag('kin-step'), not(inZone('z-lane')), not(flag('at-post'))),
    do: [startTimer('t-kin', 50)],
  },
  {
    id: 'tr-kin-back',
    repeat: true,
    when: all(flag('kin-step'), inZone('z-lane')),
    do: [cancelTimer('t-kin')],
  },
  {
    // Flavour only: N1 `kin` has already failed o-column, and the timer is the rule.
    id: 'tr-kin-found',
    when: all(flag('kin-step'), inZone('z-kin')),
    do: [hide('m-kin'), say('d-kin-found')],
  },
  {
    id: 'tr-wall',
    when: all(flag('march-on'), inZone('z-wall')),
    do: [sound('snd-crowd-cheer'), say('d-march-1')],
  },
  {
    id: 'tr-burned',
    when: all(flag('march-on'), inZone('z-burned')),
    do: [say('d-march-2')],
  },
  {
    id: 'tr-green',
    when: all(flag('march-on'), inZone('z-green')),
    do: [say('d-march-3')],
  },
  // --- Beat 3: the staff at Fort George ---
  {
    id: 'tr-fort',
    when: all(flag('march-on'), inZone('z-post')),
    do: [
      checkpoint('cp-fort'),
      setFlag('at-post'),
      cancelTimer('t-lane'),
      objectiveOn('o-post'),
      objectiveOn('o-ladder'),
      objectiveOn('o-trunk'),
      show('m-ladder'),
      show('m-trunk'),
      despawn('g-column'),
      spawn('g-crowd-fort'),
      spawn('g-gunners'),
      spawn('g-boat-crew-1'),
      spawn('g-boat-crew-2'),
      behave('g-light', 'line-hold'),
      behave('sgt-lt', 'goto:z-post'),
      behave('mate-lt', 'idle'),
      hour(14.8, 6),
      startTimer('t-procession', 90),
      sound('snd-hammer-nails'),
      say('d-fort'),
    ],
  },
  {
    id: 'tr-left-post',
    when: all(objective('o-post', 'active'), not(inZone('z-post-wide')), not(flag('seg-on'))),
    do: [setFlag('left-post')],
  },
  {
    id: 'tr-ladder',
    when: interact('ladder-man'),
    do: [hide('m-ladder'), setFlag('ladder-held'), sound('snd-hammer-nails'), say('d-ladder')],
  },
  {
    id: 'tr-trunk',
    when: interact('loy-woman'),
    do: [
      hide('m-trunk'),
      show('m-steps'),
      setFlag('trunk-taken'),
      behave('loy-woman', 'follow:player'),
      behave('loy-man', 'follow:player'),
      behave('loy-child', 'follow:player'),
      say('d-trunk'),
    ],
  },
  {
    id: 'tr-steps',
    when: all(flag('trunk-taken'), inZone('z-steps')),
    do: [
      hide('m-steps'),
      setFlag('trunk-done'),
      behave('loy-woman', 'idle'),
      behave('loy-man', 'idle'),
      behave('loy-child', 'idle'),
    ],
  },
  {
    id: 'tr-wash',
    when: timer('t-procession'),
    do: [
      behave('washington', 'ride:p-procession'),
      behave('clinton', 'ride:p-procession'),
      behave('suite-1', 'ride:p-procession'),
      behave('suite-2', 'ride:p-procession'),
      sound('snd-hooves-road'),
      sound('snd-drum-muster'),
      say('d-wash'),
    ],
  },
  {
    // Washington arrives at the approach: the guard presents arms (a stance the engine does
    // not have yet: the sergeant's caption carries it), and eight seconds later the colors go up.
    id: 'tr-present',
    when: inZone('z-approach', 'washington'),
    do: [startTimer('t-present', 8)],
  },
  {
    // One list from the colors to the segment's opening: the cutscene holds it, then the role
    // switch shows the segment's card. The guns and oars are cues inside c-colors.
    id: 'tr-colors',
    when: timer('t-present'),
    do: [
      setFlag('colors-up'),
      hour(15.3, 4),
      hide('m-ladder'),
      hide('m-trunk'),
      behave('g-gunners', 'line-hold'),
      behave('g-boat-crew-1', 'goto:m-boats-away'),
      behave('g-boat-crew-2', 'goto:m-boats-away'),
      cutscene('c-colors'),
      despawn('g-light'),
      despawn('g-gunners'),
      despawn('g-crowd-n'),
      despawn('g-crowd-s'),
      despawn('g-crowd-fort'),
      despawn('g-boat-crew-1'),
      despawn('g-boat-crew-2'),
      ...SOLDIER_PHASE_CAST.map((id) => behave(id, 'goto:m-offstage')),
      setFlag('seg-on'),
      { do: 'switchRole', segment: 'seg-loyalist' },
      // --- Beat 4: the segment at the wharf ---
      checkpoint('cp-seg'),
      { do: 'setEnvironment', weather: 'clear', hour: 9.5, transitionSeconds: 2 },
      objectiveOn('o-wharf'),
      objectiveOn('o-book'),
      objectiveOn('o-vouch'),
      show('m-queue'),
      show('m-neighbor'),
      spawn('g-queue'),
      spawn('g-quay-crowd'),
      spawn('g-quay-guard'),
      startTimer('t-ship', 240),
      sound('snd-wind-harbour'),
      say('d-seg-card'),
    ],
  },
  {
    id: 'tr-neighbor',
    when: interact('neighbor'),
    do: [
      hide('m-neighbor'),
      setFlag('vouching'),
      behave('neighbor', 'follow:player'),
      say('d-neighbor'),
    ],
  },
  {
    id: 'tr-quay',
    when: all(flag('seg-on'), inZone('z-queue')),
    do: [hide('m-queue'), say('d-quay')],
  },
  { id: 'tr-n2', when: done('d-quay'), do: [{ do: 'startChoice', node: 'n-quay' }] },
  { id: 'tr-clerk-go', when: flag('n2-done'), do: [show('m-clerk')] },
  {
    id: 'tr-clerk',
    when: all(inZone('z-clerk'), flag('n2-done')),
    do: [
      hide('m-clerk'),
      { do: 'unpair', actor: 'woman-bundle' },
      checkpoint('cp-clerk'),
      sound('snd-ledger-pen'),
      say('d-clerk'),
    ],
  },
  { id: 'tr-n3', when: done('d-clerk'), do: [{ do: 'startChoice', node: 'n-claim' }] },
  {
    id: 'tr-witness-there',
    when: all(flag('witness-sent'), inZone('z-witness')),
    do: [
      hide('m-witness'),
      show('m-clerk'),
      setFlag('witness-fetched'),
      behave('witness-pio', 'follow:player'),
    ],
  },
  {
    id: 'tr-witness-back',
    when: all(flag('witness-fetched'), inZone('z-clerk')),
    do: [hide('m-clerk'), say('d-n3-witness')],
  },
  {
    id: 'tr-other-there',
    when: all(flag('other-sent'), inZone('z-other')),
    do: [hide('m-other'), show('m-clerk'), setFlag('other-seen'), say('d-n3-other')],
  },
  {
    id: 'tr-other-back',
    when: all(flag('other-seen'), inZone('z-clerk')),
    do: [hide('m-clerk'), setFlag('other-back')],
  },
  {
    id: 'tr-vouch',
    when: all(flag('vouching'), CLAIM_SETTLED),
    do: [setFlag('vouched'), say('d-vouch')],
  },
  {
    id: 'tr-entered',
    when: any(all(not(flag('vouching')), CLAIM_SETTLED), done('d-vouch')),
    do: [
      setFlag('entered'),
      cancelTimer('t-ship'),
      show('m-gang'),
      objectiveOn('o-gang'),
      sound('snd-ledger-pen'),
      say('d-entered'),
    ],
  },
  // --- Beat 5: the close. One list: Nova Scotia, five date cards, and the land card last, so
  // the mission ends on the nations' own words (ADR 0027 Q1). ---
  {
    id: 'tr-epilogue',
    when: all(done('d-entered'), inZone('z-gang')),
    do: [
      hide('m-gang'),
      hour(9.0, 3),
      cutscene('c-nova'),
      despawn('g-queue'),
      despawn('g-quay-crowd'),
      despawn('g-quay-guard'),
      GNADEN_CARD,
      hour(11.0, 3),
      cutscene('c-gnaden'),
      NEWBURGH_CARD,
      cutscene('c-newburgh'),
      PARIS_CARD,
      cutscene('c-paris'),
      FRAUNCES_CARD,
      cutscene('c-fraunces'),
      ANNAPOLIS_CARD,
      hour(12.0, 3),
      cutscene('c-annapolis'),
      hour(15.5, 3),
      cutscene('c-land'),
      end('o-pass-book'),
    ],
  },
];

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

const WHAT_HAPPENED =
  'On 25 November 1783 the last British troops left New York after seven years. Henry Knox led about 800 American soldiers in from the north, and George Washington and Governor George Clinton followed. By one account the British left their flag nailed to the staff at Fort George, the halyards cut and the pole greased. Over that year clerks entered about 3,000 Black men, women and children in the Book of Negroes. Washington took leave of his officers on 4 December and resigned his commission at Annapolis on 23 December.';

const DRAMATIZED: string[] = [
  'The private, his sergeant, the crowd woman, the Loyalist family and every line they speak are invented, as are the boatman, the woman with a bundle, the neighbor and the clerks.',
  'The woman with a bundle, the neighbor and the claim line are staged. No source records one boatman choosing among them.',
  'Broadway is shortened by about 40 percent, the map shows dozens where there were thousands, and the segment is set in late November.',
  'No real person speaks. Every quotation carries its source.',
  "The flagstaff scene is reported scenery, not a choice, and the player's musket has no rounds.",
];

const LIMITS: string[] = [
  'James Riker\'s "Evacuation Day," 1783 (1883) is the fullest text for the day. It is a centennial compilation of statements he gathered in 1844 to 1848, a few documents and the orders of 24 November, which reach the game only through his notes. No diary of the day by Washington, Heath, Tallmadge or Clinton was found. The game gives Riker\'s words with his name on them.',
  'The flagstaff. Riker credits Sergeant John Van Arsdale, who climbed on cleats nailed to the pole, and prints witnesses of 1844 to 1848 and a letter of the next day that the British "cut away the halyards ... and likewise greased the post". Captain John Van Dyck wrote in 1831 that "there was no British flag on the staff to pull down", with no ladder. Some modern summaries credit Knox with raising the flag; no source opened for this mission says so. The game says "by one account" and gives both names. The guns fired early were "premature and humiliating" in Riker\'s words, and the order of events (colors, thirteen guns, Governor Clinton received) was delayed by the staff.',
  'The hour, the day and the route. The day was fixed for 22 November and moved to the 25th by rain (EBSCO). The British were to leave at noon and Knox waited until about one o\'clock (Riker; the Gotham Center says one). Riker\'s route is the Bowery, Chatham Street, Pearl, Wall and Broadway; the Fraunces Tavern Museum says "Queen Street (now Pearl) and Broadway". The procession ended at Cape\'s Tavern and then the Battery (Riker), or "ended here" at Bowling Green (the Park Service). The game follows Riker and puts Bowling Green on the way.',
  'Numbers. Knox\'s column was about 800 (the Fraunces Tavern Museum and the Maryland State Archives). The Dictionary of Canadian Biography says Carleton had "some 30,000 troops and up to 27,000 refugees" to move between May 1782 and November 1783; the Fraunces Tavern Museum says "more than 30,000" troops and "an estimated 27,000" refugees; the Gotham Center says "over 30,000" troops and "27,000 Black and white British subjects"; EBSCO gives Brook Watson\'s count of 29,244 gone between January and November and "just over 6,000" in November. The game prints the Biography\'s figures with its name.',
  'The fires. The Great Fire of September 1776 is counted at 493 houses (David Grim, the figure the Gotham Center author finds most credible), 1,000 (a British chaplain) and 1,500 (a Loyalist letter); the same center\'s count from Ratzer\'s plan is about 600; whether it was set or an accident is still argued. The 1778 fire burned 54 houses (Gotham Center) or about 60 (the city archaeology page). The caption gives the range, "493 houses to 1,500", and the argument.',
  'The Book of Negroes. The Nova Scotia Museum says over 3,000 Black Loyalists were enrolled; the Nova Scotia Archives\' search lists 3,009 entries; 114 ships were inspected (the Museum). The first entry is 23 April (the National Archives) or 26 April (the Gotham Center), and the last 30 November. The Book lists people who were free and people listed as the property of Loyalists, so it records people still enslaved. The Museum says the Americans were paid money for them and DocsTeach says no record of a payment has been found; the game states neither. The game says "over 3,000".',
  'The Book\'s words. Entries use the period\'s labels ("fellow", "wench", "likely", "stout"); the game\'s entry uses plain fields (name, age, left his owner in 1776, certificate of General Birch, destination) and none of the labels. That ledger line is the one place the enslaved past appears, as a field, and it is written for the game.',
  'Boston King. King\'s Memoirs (1798) are the one first-person account the game uses. The narrator paraphrases his report that "a report prevailed" in New York of delivery to owners, and quotes one sentence: "each of us received a certificate from the commanding officer at New-York, which dispelled all our fears". King sailed on L\'Abondance on 31 July and reached Birchtown in August; he was not at the quay on 25 November, and neither were Harry Washington (31 July) or Thomas Peters (sailing date not given). They are named only in these notes, not placed.',
  'Carleton, Birch and the certificate. Carleton held that anyone who came into the British lines before 30 November 1782 was free; Washington demanded return under Article 7 of the preliminary articles (Eno; the Gotham Center). Birch signed most of the certificates ("By Order of Brigadier General Birch", the National Archives\' template); his dates are in no page opened. Birchtown is named for him (the Black Loyalist site). Neither man speaks in the game. The certificate came ashore before boarding (Eno; the Gotham Center); one museum page says names were recorded "aboard a vessel". The game shows the certificate first and the entry as you board.',
  'The commission and the claim line. A joint commission met at Fraunces Tavern, eight times from 30 May to 7 August (the Gotham Center) or on Wednesdays from May to November (Eno). Disputed claims were settled by testimony and documents; in the Doron case a certificate dated 14 May 1782 could not be validated, and in the Taulbert case a woman was returned. The game\'s clerk, the witness and the neighbor are staged on that method, with no claimant on screen, and a poor choice costs time or a ship, never bondage. The Black Pioneers were "among the last regiments to leave Manhattan Island" (the Gotham Center, with no document cited).',
  'Nova Scotia. The Nova Scotia Archives writes of "indifferent and inferior treatment compared to white Loyalists" in grants of land and supplies and says some 1,200 Black Loyalists left for Sierra Leone in 1792. Figures for Birchtown\'s population are given differently in different places, and the game prints none.',
  'Gnadenhutten. The Delaware Nation\'s history page gives 96 Lenape "elders, men, women, children, and infants" killed on 8 March 1782 and calls them "known for their neutrality and pacifism, murdered in cold blood"; the card quotes the Nation and credits it. The Park Service says the militiamen attacked "March 8-9, 1782 ... in retaliation for the killing of White Pennsylvanians, allegedly by Lenape", that "these pacifists had nothing to do with those killings", and that the massacre "results in the murder of more than 90, a third of whom were children". Other dates given for the attack are 7, 8 and 9 March. The card does not use the Park Service\'s "allegedly" for the earlier killings, because it would be a claim about what Lenape people did.',
  'Newburgh. The meeting was 15 March 1783 (the American Battlefield Trust) and Congress voted on 19 March for five years of full pay, called commutation (the Trust). Captain Samuel Shaw\'s April account gives Washington\'s spectacles in indirect speech ("grown gray in their service, and now found himself growing blind", which the card quotes as Shaw\'s words) and the Trust prints a direct form; where the moment fell in the speech differs between them. The game says "reported".',
  'The Oneida land. The Park Service says New York\'s negotiations "eventually reduced" the land to 32 acres near Sherrill and gives no year for the 32 acres; the Oneida Nation of Wisconsin\'s timeline counts 26 transactions from 1795 to 1846 and records the Supreme Court\'s decision for the Oneida in the test case in 1985. The Nation\'s timeline uses the word "illegal" only of what a court said in the 2000s, so the card does not call the transactions illegal. A Park Service sentence says the 1784 treaty "secured the Oneida and Tuscarora their traditional lands as Americas allies"; the card quotes the first part only.',
  'The Treaty of Paris. The signers were David Hartley, John Adams, Benjamin Franklin and John Jay (the National Archives), and no Native nation signed. The game does not say that no Native nation was invited, or that the Haudenosaunee fought on both sides: no page opened says the first, and the second is a claim about what men did in the war. The card says "No Native nation signed it" and quotes the Park Service ("neither the English nor the Americans had made provisions for their Six Nations allies"). The Park Service adds that the Confederacy "was forced to sign a separate treaty with the United States in 1784"; the card does not use that sentence. The treaty was signed on 3 September 1783 and ratified by Congress on 14 January 1784.',
  "Fraunces Tavern and Annapolis. Washington's farewell words are Tallmadge's, from his memoir, as the Fraunces Tavern Museum prints them, and the card says so; the farewell was on 4 December and Knox was the first to embrace him. The Annapolis words are Washington's own address of 23 December (the Maryland State Archives); the reports that his hands trembled are McHenry's and are not used.",
  'What the game leaves out on purpose. No tune: "The World Turned Upside Down" is not attested at the evacuation. "The Sheep-Stealers" song is printed by Riker as composed "for that day", with no source for its date or tune, and is not sung. James Duane is not seated: no page opened places him at the evacuation. The silver "poured into her lap" is a family tradition. Knox climbing the pole is in no page opened. No Black Loyalist is placed at the dock. A temperature for the day is in no source: "cold, but radiant" and "a keen nor\'wester" are Riker\'s, and "cold and clear" is the Fraunces Tavern Museum\'s.',
  "The map. It is a reconstruction. Positions are approximate, the 1783 shoreline and street widths are not known, and the march along Broadway is shortened to about 40 percent of its real length. Ratzer's plan of 1766 to 1767 shows the city before the fires and is the base for the street grid. The sun and moon are computed, not recorded.",
  "The Native content. (a) The Gnadenhutten card quotes the Delaware Nation's own words and names the Nation, the Delaware Tribe of Indians and the Delaware Nation at Moraviantown as among the descendants of the Lenape, from each Nation's own page; \"Lenape\" is the English name those pages use and no Lenape-language word is printed. The Moraviantown page names Thamesville and the Thames River and puts the community about three hours west of Toronto; it does not print the province, so \"Ontario\" is a geographic note. (b) The land card quotes the Park Service on the Oneida and Tuscarora, the Oneida Nation of Wisconsin's own timeline, the Delaware Nation's and the Delaware Tribe's own pages, and names the Oneida Indian Nation, the Oneida Nation of Wisconsin and the Haudenosaunee Confederacy and the three Lenape nations as carrying these histories today. (c) No card says what Native men did at a battle, no Native person speaks or is shown, and none of the nations was contacted or reviewed the cards; the Nations' own histories of these events are theirs to tell, and the game quotes only the sentences named here.",
];

const SOURCES: SourceRef[] = [
  {
    title:
      'Fraunces Tavern Museum, "Evacuation, Occupation, and Farewell: The Last Chapter of the Revolutionary War in New York City"',
    url: 'https://www.frauncestavernmuseum.org/evacuation-day-washingtons-farewell',
  },
  {
    title:
      'James Riker, "Evacuation Day," 1783: Its Many Stirring Events, with Recollections of Capt. John Van Arsdale (New York, 1883), Project Gutenberg ebook 33419',
    url: 'https://www.gutenberg.org/ebooks/33419',
  },
  {
    title: 'Maryland State Archives, "Address to Congress on Resigning His Commission"',
    url: 'https://msa.maryland.gov/msa/stagser/s1259/131/html/gwresign.html',
  },
  {
    title: 'National Park Service, "Bowling Green"',
    url: 'https://www.nps.gov/places/bowling-green.htm',
  },
  {
    title:
      'Gotham Center for New York City History, "Black Loyalists in the Evacuation of New York City, 1783"',
    url: 'https://www.gothamcenter.org/blog/black-loyalists-evaculation-zy4la',
  },
  {
    title:
      'Gotham Center for New York City History, "The Meaning of Evacuation Day Escapes Most New Yorkers Today"',
    url: 'https://www.gothamcenter.org/blog/the-meaning-of-evacuation-day-escapes-most-new-yorkers-today',
  },
  {
    title:
      'Gotham Center for New York City History, "Notes on the Great Fires of 1776 and 1778" and "David Grim\'s Fairy Tale"',
    url: 'https://www.gothamcenter.org/blog/notes-on-the-great-fires-of-1776-and-1778',
  },
  {
    title: 'Dictionary of Canadian Biography, "Carleton, Guy"',
    url: 'https://www.biographi.ca/en/bio/carleton_guy_5E.html',
  },
  {
    title: 'Nova Scotia Museum, "Who Were the Black Loyalists?"',
    url: 'https://museum.novascotia.ca/stories/who-were-black-loyalists',
  },
  {
    title: 'Nova Scotia Archives, "Book of Negroes"',
    url: 'https://archives.novascotia.ca/africanns/archives/?ID=26',
  },
  {
    title: 'Nova Scotia Archives, "Settlement"',
    url: 'https://archives.novascotia.ca/african-heritage/settlement/',
  },
  {
    title:
      'National Archives, Prologue, "Forgotten Soldier at American Revolution Museum at Yorktown"',
    url: 'https://prologue.blogs.archives.gov/2019/07/15/forgotten-soldier-at-american-revolution-museum-yorktown',
  },
  {
    title:
      'Boston King, Memoirs of the Life of Boston King, a Black Preacher (1798), "Experiences of a Black Loyalist", Teaching American History',
    url: 'https://teachingamericanhistory.org/document/experiences-of-a-black-loyalist/',
  },
  {
    title: 'Black Loyalists: Our Story, Our People, "Birch"',
    url: 'https://www.blackloyalist.com/cdc/people/influential/birch.htm',
  },
  {
    title: 'DocsTeach, "Inspection Roll of Negroes, Book No. 1"',
    url: 'https://www.docsteach.org/documents/document/inspection-roll-book-1',
  },
  {
    title: 'EBSCO Research Starter, "Evacuation of the British Troops from New York"',
    url: 'https://www.ebsco.com/research-starters/history/evacuation-british-troops-new-york',
  },
  {
    title:
      'R. D. Eno, "The Strange Fate of the Black Loyalists," American Heritage 34, no. 4 (1983)',
    url: 'https://www.americanheritage.com/strange-fate-black-loyalists?issue=54726',
  },
  {
    title: 'American Battlefield Trust, "The Newburgh Conspiracy"',
    url: 'https://www.battlefields.org/learn/articles/newburgh-conspiracy',
  },
  {
    title:
      'Captain Samuel Shaw, "An Officer\'s Account of Washington\'s Remarks" (April 1783), Teaching American History',
    url: 'https://teachingamericanhistory.org/document/an-officers-account-of-washingtons-remarks/',
  },
  {
    title: 'National Archives, "Treaty of Paris (1783)"',
    url: 'https://www.archives.gov/milestone-documents/treaty-of-paris',
  },
  {
    title: 'National Park Service, "The Six Nations Confederacy during the American Revolution"',
    url: 'https://www.nps.gov/articles/000/the-six-nations-confederacy-during-the-american-revolution.htm',
  },
  {
    title: 'National Park Service, "The Oneida Nation in the American Revolution"',
    url: 'https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm',
  },
  {
    title: 'National Park Service, "Timeline: Moravian Lenape at Pilgerruh"',
    url: 'https://home.nps.gov/articles/000/timeline-moravian-lenape-at-pilgerruh.htm',
  },
  {
    title: 'Delaware Nation (Oklahoma), "History"',
    url: 'https://www.delawarenation-nsn.gov/history/',
  },
  {
    title: 'Delaware Tribe of Indians, "The Walking Purchase"',
    url: 'https://delawaretribe.org/wp-content/uploads/2026/04/The-Walking-Purchase-1.pdf',
  },
  { title: 'Delaware Tribe of Indians, "About Us"', url: 'https://delawaretribe.org/about-us/' },
  { title: 'Delaware Nation at Moraviantown, home page', url: 'https://delawarenation.on.ca/' },
  {
    title:
      'Oneida Nation of Wisconsin, Cultural Heritage Department, "Oneida Land Claims Time Line of New York State"',
    url: 'https://oneida-nsn.gov/wp-content/uploads/2016/04/ONEIDA-LAND-CLAIMS-TIME-LINE-OF-NEW-YORK-STATE-9.13.pdf',
  },
  { title: 'Oneida Nation of Wisconsin, home page', url: 'https://oneida-nsn.gov/' },
  {
    title: 'Oneida Indian Nation, "Oneidas and the Birth of the U.S."',
    url: 'https://www.oneidaindiannation.org/oneidas-and-the-birth-of-the-u-s',
  },
  {
    title: 'Haudenosaunee Confederacy, home page',
    url: 'https://www.haudenosauneeconfederacy.com/',
  },
];

export const M24: MissionDef = {
  schemaVersion: 3,
  id: 'a6-evacuation',
  act: 6,
  order: 24,
  title: 'Evacuation Day',
  date: { start: '1783-11-25', label: 'November 25, 1783, afternoon' },
  place: {
    name: 'Broadway and Fort George, New York',
    region: REGION,
    lat: 40.7053,
    lon: -74.0118,
  },
  role: LIGHT_PRIVATE,
  targetMinutes: [10, 14],
  map: {
    pack: 'set-06-new-york',
    terrain: 'set-06-new-york-m2',
    sizeMeters: [550, 1000],
    spawn: at(20, -160, 180),
    zones,
    markers,
    paths,
  },
  segments,
  environment: { startHour: 14, weather: 'clear', season: 'autumn' },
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
      id: 'fc-crush',
      when: all(timer('t-crowd'), not(inZone('z-lane')), not(flag('at-post'))),
      outcome: 'o-fail-crush',
      message:
        'You were swept off your feet in the press of the crowd and lost your place. Riker records "not the slightest outbreak or disturbance" that day, so this is the game\'s own rule.',
    },
    {
      id: 'fc-arrest',
      when: all(timer('t-kin'), not(inZone('z-lane')), not(flag('at-post'))),
      outcome: 'o-fail-arrest',
      message:
        "The rear guard took you up for leaving the ranks. No source records an arrest that day; this is the game's own rule.",
    },
    {
      id: 'fc-missed',
      when: all(timer('t-ship'), not(flag('entered'))),
      outcome: 'o-fail-missed',
      message:
        'The boat pulled off before your name was written. The register stayed open until 30 November, so a later sailing was possible, but this game ends the segment here. Nobody in it is claimed as property.',
    },
  ],
  checkpoints: [
    { id: 'cp-start', label: "Cape's Tavern, before the file" },
    { id: 'cp-march', label: 'The head of the march' },
    { id: 'cp-fort', label: 'The staff at Fort George' },
    { id: 'cp-seg', label: 'The North River quay' },
    { id: 'cp-clerk', label: "The clerk's table" },
  ],
  outcomes: [
    {
      id: 'o-pass-book',
      kind: 'pass',
      title: 'Entered in the Book',
      summary:
        'You kept your place in the column to the Battery. In the segment you were entered in the Book of Negroes with your certificate: the Nova Scotia Museum says over 3,000 Black Loyalists were enrolled.',
    },
    {
      id: 'o-fail-crush',
      kind: 'fail',
      title: 'Lost in the Crowd',
      summary:
        'You lost your place in the press of the crowd on Broadway. Riker records "not the slightest outbreak or disturbance" that day.',
    },
    {
      id: 'o-fail-arrest',
      kind: 'fail',
      title: 'Taken Up',
      summary:
        'The rear guard took you up for leaving the ranks to look for your brother. No source records an arrest that day.',
    },
    {
      id: 'o-fail-missed',
      kind: 'fail',
      title: 'A Missed Ship',
      summary:
        'The boat pulled off before your name was written. The register stayed open until 30 November.',
    },
    {
      id: 'o-wi-place',
      kind: 'whatif',
      title: 'Her Place',
      summary:
        "You took the woman's place in the line. No source records a scene like this, and this game does not score it.",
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
    limits: [
      ...LIMITS,
      'What "historical" means at the quay. No source records what any one soldier in the file did about a woman at the table, so the option marked historical there, keeping your place and saying nothing, is the likeliest reading and not an act on record. The game does not say it happened to you.',
    ],
    sources: SOURCES,
  },
};
