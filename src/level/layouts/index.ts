/**
 * Layout registry (L-01, L-02): the level layout for a terrain crop id, or none. Lazy-loaded by the
 * mission boot, so the layout data stays out of the main chunk. A mission whose terrain has no
 * layout keeps the generic test scene.
 *
 * A crop can be dressed differently by two missions when their scripts frame it differently:
 * M10's ride stage uses the Lexington crop with the three ride tiles stitched to its south edge
 * (1030 x 1206 m), where M11 uses the crop alone (1030 x 890 m). A mission-keyed layout wins over
 * the crop's own. A stage that stands on the same crop in another season (M7's December scene) has a
 * layout of its own too, keyed `<mission id>/<terrain id>@<stage id>`; it wins over the mission's.
 */
import type { LevelLayout } from '../layout';
import { BATTLE_ROAD_M4 } from './battle-road-m4';
import { BEMIS_HEIGHTS_M17 } from './bemis-heights-m17';
import { BOSTON_M1 } from './boston-m1';
import { BREEDS_HILL_M6 } from './breeds-hill-m6';
import { CAMDEN_M20 } from './camden-m20';
import { CONCORD_M3 } from './concord-m3';
import { DELAWARE_M1, DELAWARE_M2 } from './delaware';
import { FRONTIER_M1 } from './frontier-m1';
import { LEXINGTON_M2 } from './lexington-m2';
import { MIDNIGHT_RIDE_S2, MIDNIGHT_RIDE_ID } from './midnight-ride-s2';
import { MONMOUTH_M19 } from './monmouth-m19';
import { NEW_YORK_M1 } from './new-york-m1';
import { VALLEY_FORGE_M18 } from './valley-forge-m18';
import { DISTRIBUTOR_SUMMER, DISTRIBUTOR_WINTER, DISTRIBUTOR_ID } from './distributor-m7';
import {
  KING_STREET_COURT,
  KING_STREET_ID,
  KING_STREET_NIGHT,
  KING_STREET_STAGE,
} from './king-street-m8';
import { BELOW_DECK_ANCHORAGE, BELOW_DECK_SHIP } from './below-deck-m2';
import { ROAD_SOUTH_M3 } from './road-south-m3';
import { GLEN_M4, MEADOWS_M5 } from './great-meadows-m4';
import { MONONGAHELA_M6 } from './monongahela-m5';
import { EDGE_HILL_M7 } from './edge-hill-m6';
import { WALK_M1 } from './walk-m1';
import { TEAPOT_ID, TEAPOT_LETTER, TEAPOT_WHARF } from './teapot-m9';
import { COWPENS_M22 } from './cowpens-m22';
import { EVACUATION_DAY_M24 } from './evacuation-day-m24';
import { KINGS_MOUNTAIN_M21 } from './kings-mountain-m21';
import { YORKTOWN_FIELD_M23 } from './yorktown-field-m23';
import { YORKTOWN_M23 } from './yorktown-m23';

const LAYOUTS: Record<string, LevelLayout> = {
  [LEXINGTON_M2.terrain]: LEXINGTON_M2,
  [BOSTON_M1.terrain]: BOSTON_M1,
  [CONCORD_M3.terrain]: CONCORD_M3,
  [BATTLE_ROAD_M4.terrain]: BATTLE_ROAD_M4,
  [BEMIS_HEIGHTS_M17.terrain]: BEMIS_HEIGHTS_M17,
  [VALLEY_FORGE_M18.terrain]: VALLEY_FORGE_M18,
  [MONMOUTH_M19.terrain]: MONMOUTH_M19,
  [CAMDEN_M20.terrain]: CAMDEN_M20,
  [BREEDS_HILL_M6.terrain]: BREEDS_HILL_M6,
  [NEW_YORK_M1.terrain]: NEW_YORK_M1,
  [DELAWARE_M2.terrain]: DELAWARE_M2,
  [DELAWARE_M1.terrain]: DELAWARE_M1,
  [FRONTIER_M1.terrain]: FRONTIER_M1,
  [KINGS_MOUNTAIN_M21.terrain]: KINGS_MOUNTAIN_M21,
  [COWPENS_M22.terrain]: COWPENS_M22,
  [YORKTOWN_M23.terrain]: YORKTOWN_M23,
  [YORKTOWN_FIELD_M23.terrain]: YORKTOWN_FIELD_M23,
  [EVACUATION_DAY_M24.terrain]: EVACUATION_DAY_M24,
  // S6c, Griffin's Wharf: only M9's second stage stands on it.
  [TEAPOT_WHARF.terrain]: TEAPOT_WHARF,
  // M1 The Walk, the Lehigh crop of set 3.
  [WALK_M1.terrain]: WALK_M1,
  // M3 The Road South; M4's two crops, the Glen and the Meadows.
  [ROAD_SOUTH_M3.terrain]: ROAD_SOUTH_M3,
  [GLEN_M4.terrain]: GLEN_M4,
  [MEADOWS_M5.terrain]: MEADOWS_M5,
  // M5 Braddock's field (m6) and M6 Edge Hill (m7).
  [MONONGAHELA_M6.terrain]: MONONGAHELA_M6,
  [EDGE_HILL_M7.terrain]: EDGE_HILL_M7,
  // M2 Below Deck: the ship set piece and the Delaware anchorage.
  [BELOW_DECK_SHIP.terrain]: BELOW_DECK_SHIP,
  [BELOW_DECK_ANCHORAGE.terrain]: BELOW_DECK_ANCHORAGE,
};

/** Layouts that only one mission uses, keyed `<mission id>/<terrain id>`. */
const MISSION_LAYOUTS: Record<string, LevelLayout> = {
  [`${MIDNIGHT_RIDE_ID}/${MIDNIGHT_RIDE_S2.terrain}`]: MIDNIGHT_RIDE_S2,
  [`${DISTRIBUTOR_ID}/${DISTRIBUTOR_SUMMER.terrain}`]: DISTRIBUTOR_SUMMER,
  [`${DISTRIBUTOR_ID}/${DISTRIBUTOR_WINTER.terrain}@st-tree`]: DISTRIBUTOR_WINTER,
  // M8 and M9 stand on the same crop as M7, each in its own frame.
  [`${KING_STREET_ID}/${KING_STREET_NIGHT.terrain}`]: KING_STREET_NIGHT,
  [`${KING_STREET_ID}/${KING_STREET_COURT.terrain}@${KING_STREET_STAGE}`]: KING_STREET_COURT,
  [`${TEAPOT_ID}/${TEAPOT_LETTER.terrain}`]: TEAPOT_LETTER,
};

export function layoutFor(
  terrain: string,
  missionId?: string,
  stageId?: string,
): LevelLayout | null {
  if (missionId !== undefined) {
    if (stageId !== undefined) {
      const staged = MISSION_LAYOUTS[`${missionId}/${terrain}@${stageId}`];
      if (staged) return staged;
    }
    const own = MISSION_LAYOUTS[`${missionId}/${terrain}`];
    if (own) return own;
  }
  return LAYOUTS[terrain] ?? null;
}

export function layoutIds(): string[] {
  return Object.keys(LAYOUTS);
}

/** Every layout, crop-keyed and mission-keyed, for the data checks. */
export function allLayouts(): Array<{ key: string; layout: LevelLayout }> {
  return [
    ...Object.entries(LAYOUTS).map(([key, layout]) => ({ key, layout })),
    ...Object.entries(MISSION_LAYOUTS).map(([key, layout]) => ({ key, layout })),
  ];
}
