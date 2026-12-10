/**
 * The approved 24 missions as the mission select lists them (docs/missions/campaign-outline.md,
 * ADR 0011). This is only the skeleton: act, order, id and a short label for each row. When a
 * mission's data exists, its own title, date, place and role replace these labels (see
 * `select-model.ts`), so nothing here needs editing as missions are built.
 */
import type { Grade } from '../../missions/schema';

export type ActNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface OutlineMission {
  /** Mission id, as exported by src/missions/data. */
  id: string;
  act: ActNumber;
  /** 1 to 24, the campaign order. */
  order: number;
  title: string;
  dateLabel: string;
  place: string;
  roleTitle: string;
}

export interface ActInfo {
  act: ActNumber;
  title: string;
  /** Years the Act covers. */
  span: string;
}

export const ACTS: readonly ActInfo[] = [
  { act: 1, title: 'The New World', span: '1737 to 1753' },
  { act: 2, title: 'The French and Indian War', span: '1754 to 1763' },
  { act: 3, title: 'Taxation and Resistance', span: '1765 to 1773' },
  { act: 4, title: "The Shot Heard 'Round the World", span: '1775 to 1776' },
  { act: 5, title: 'The Long War', span: '1776 to 1778' },
  { act: 6, title: 'The Southern Campaign and Victory', span: '1780 to 1783' },
];

const m = (
  order: number,
  act: ActNumber,
  id: string,
  title: string,
  dateLabel: string,
  place: string,
  roleTitle: string,
): OutlineMission => ({ id, act, order, title, dateLabel, place, roleTitle });

export const OUTLINE: readonly OutlineMission[] = [
  m(
    1,
    1,
    'a1-the-walk',
    'The Walk',
    'September 1737',
    'Forks of the Delaware, Pennsylvania',
    'A young Lenape person',
  ),
  m(
    2,
    1,
    'a1-below-deck',
    'Eight Weeks Below Deck',
    'August to October 1750',
    'Belfast Lough to Philadelphia',
    'An Ulster Scots-Irish emigrant',
  ),
  m(
    3,
    1,
    'a1-road-south',
    'The Road South',
    'October to November 1753',
    'The Great Wagon Road, Virginia',
    'An emigrant, free of the contract',
  ),
  m(
    4,
    2,
    'a2-great-meadows',
    'Rain on the Great Meadows',
    'May and July 1754',
    'Jumonville Glen and Great Meadows',
    'A Virginia Regiment soldier',
  ),
  m(
    5,
    2,
    'a2-monongahela',
    'The Flying Column',
    'July 9, 1755',
    'The Monongahela, near Fort Duquesne',
    'A Virginia provincial',
  ),
  m(
    6,
    2,
    'a2-edge-hill',
    'Edge Hill',
    'August 5 to 6, 1763',
    'Bushy Run, Pennsylvania',
    'A packhorse driver',
  ),
  m(
    7,
    3,
    'a3-distributor',
    'The Distributor',
    'August 14, 1765',
    'Boston',
    'Andrew Oliver, stamp distributor',
  ),
  m(
    8,
    3,
    'a3-king-street',
    'King Street',
    'March 5, 1770',
    'Boston',
    'A Boston sailor or ropewalk worker',
  ),
  m(
    9,
    3,
    'a3-teapot',
    'A Teapot Tonight',
    'December 16, 1773',
    'Boston',
    'A shipwright in the party',
  ),
  m(
    10,
    4,
    'a4-midnight-ride',
    'The Midnight Ride',
    'April 18 to 19, 1775',
    'Boston, Charlestown and Lexington',
    'Paul Revere',
  ),
  m(
    11,
    4,
    'a4-lexington-green',
    'The Green',
    'April 19, 1775',
    'Lexington, Massachusetts',
    'A Lexington militiaman',
  ),
  m(
    12,
    4,
    'a4-north-bridge',
    'The Bridge and the Road Back',
    'April 19, 1775',
    'Concord to Meriam’s Corner',
    'An Acton minuteman',
  ),
  m(
    13,
    4,
    'a4-breeds-hill',
    'Breed’s Hill',
    'June 17, 1775',
    'Charlestown, Massachusetts',
    'A Massachusetts militiaman',
  ),
  m(
    14,
    4,
    'a4-night-crossing',
    'The Night Crossing',
    'August 29 to 30, 1776',
    'Brooklyn Heights ferry',
    'A Marblehead boatman',
  ),
  m(
    15,
    5,
    'a5-trenton',
    'Crossing the Ice',
    'December 25 to 26, 1776',
    'McConkey’s Ferry and Trenton',
    'A Continental soldier',
  ),
  m(
    16,
    5,
    'a5-oriskany',
    'Oriskany',
    'August 6, 1777',
    'Oriskany ravine, New York',
    'A Tryon County militiaman',
  ),
  m(
    17,
    5,
    'a5-bemis-heights',
    'Bemis Heights',
    'October 7, 1777',
    'Saratoga, New York',
    'A rifleman in Morgan’s corps',
  ),
  m(
    18,
    5,
    'a5-valley-forge',
    'The Winter Camp',
    'February 1778',
    'Valley Forge, Pennsylvania',
    'A Continental private',
  ),
  m(
    19,
    5,
    'a5-monmouth',
    'The Hottest Day',
    'June 28, 1778',
    'Freehold, New Jersey',
    'A water carrier at the guns',
  ),
  m(
    20,
    6,
    'a6-camden',
    'Camden',
    'August 16, 1780',
    'South Carolina',
    'A Virginia militiaman or Maryland Continental',
  ),
  m(
    21,
    6,
    'a6-kings-mountain',
    'The Ridge',
    'October 7, 1780',
    'Kings Mountain, South Carolina',
    'An Overmountain man or Loyalist militiaman',
  ),
  m(
    22,
    6,
    'a6-cowpens',
    'Cowpens',
    'January 17, 1781',
    'South Carolina',
    'A militiaman under Morgan',
  ),
  m(
    23,
    6,
    'a6-redoubts',
    'Redoubt 10',
    'October 14, 1781',
    'Yorktown, Virginia',
    'A light infantryman',
  ),
  m(
    24,
    6,
    'a6-evacuation',
    'Evacuation Day',
    'November 25, 1783',
    'New York',
    'A Continental soldier in the entering column',
  ),
];

/** Grades from best to worst, for "best grade" comparisons. */
export const GRADE_ORDER: readonly Grade[] = ['S', 'A', 'B', 'C', 'D'];
