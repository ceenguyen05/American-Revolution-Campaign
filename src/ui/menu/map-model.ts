/**
 * The campaign map's model (ADR 0014 D-28, Polish): where each of the 24 missions sits and how
 * its pin reads, over the same `SelectModel` the timeline uses. Pure: no DOM, no storage. The
 * map replaces nothing in the rules (what is playable, what is "In production" comes from the
 * select model); it only places and describes.
 */
import { MAP_HEIGHT, MAP_WIDTH, project, type LonLat, type Point } from './map-geo';
import type { MissionRow, SelectModel } from './select-model';

/** Where a mission happened, and where its pin is drawn when that spot is crowded. */
interface Site {
  at: LonLat;
  /** Pin position in map units when the true spot is shared or tight; omitted = on the spot. */
  pin?: Point;
}

/** Pin radius in map units. Pins are at least twice this apart. */
export const PIN_RADIUS = 22;

/** Keyed by outline mission id. M2 sits at its landing, Philadelphia. */
export const SITES: Readonly<Record<string, Site>> = {
  'a1-the-walk': { at: [-75.5, 40.62], pin: { x: 440, y: 330 } },
  'a1-below-deck': { at: [-75.15, 39.95], pin: { x: 470, y: 500 } },
  'a1-road-south': { at: [-78.2, 39.2] },
  'a2-great-meadows': { at: [-79.6, 39.8], pin: { x: 215, y: 460 } },
  'a2-monongahela': { at: [-79.75, 40.38], pin: { x: 165, y: 345 } },
  'a2-edge-hill': { at: [-79.62, 40.32], pin: { x: 255, y: 380 } },
  'a3-distributor': { at: [-71.06, 42.36], pin: { x: 800, y: 170 } },
  'a3-king-street': { at: [-71.06, 42.36], pin: { x: 800, y: 222 } },
  'a3-teapot': { at: [-71.05, 42.35], pin: { x: 800, y: 274 } },
  'a4-midnight-ride': { at: [-71.06, 42.37], pin: { x: 855, y: 196 } },
  'a4-lexington-green': { at: [-71.23, 42.45], pin: { x: 690, y: 170 } },
  'a4-north-bridge': { at: [-71.35, 42.46], pin: { x: 640, y: 215 } },
  'a4-breeds-hill': { at: [-71.06, 42.38], pin: { x: 855, y: 248 } },
  'a4-night-crossing': { at: [-73.99, 40.69], pin: { x: 600, y: 330 } },
  'a5-trenton': { at: [-74.85, 40.22], pin: { x: 545, y: 470 } },
  'a5-oriskany': { at: [-75.33, 43.16] },
  'a5-bemis-heights': { at: [-73.64, 43.0] },
  'a5-valley-forge': { at: [-75.44, 40.1], pin: { x: 395, y: 440 } },
  'a5-monmouth': { at: [-74.27, 40.26], pin: { x: 610, y: 440 } },
  'a6-camden': { at: [-80.6, 34.25] },
  'a6-kings-mountain': { at: [-81.38, 35.14], pin: { x: 130, y: 790 } },
  'a6-cowpens': { at: [-81.81, 35.14], pin: { x: 50, y: 780 } },
  'a6-redoubts': { at: [-76.51, 37.24] },
  'a6-evacuation': { at: [-74.0, 40.7], pin: { x: 640, y: 385 } },
};

export interface MapPin {
  id: string;
  order: number;
  /** Where the pin is drawn, in map units. */
  pin: Point;
  /** The true spot, in map units (a leader line joins it to the pin when they differ). */
  spot: Point;
  /** The pin sits away from its spot. */
  led: boolean;
  /** Pin position as percentages of the map box, for placing a button over the drawing. */
  leftPct: number;
  topPct: number;
  state: MissionRow['state'];
  /** What a screen reader says: number, title, place and state. */
  label: string;
  row: MissionRow;
}

const pct = (v: number, of: number): number => Math.round((v / of) * 10000) / 100;

const STATE_WORDS: Record<MissionRow['state'], string> = {
  available: 'open',
  finished: 'finished',
  locked: 'locked',
  'in-production': 'in production',
};

/** One pin per mission row (rows without a site are left off, which a test forbids). */
export function buildMapPins(model: SelectModel): MapPin[] {
  const pins: MapPin[] = [];
  for (const row of model.rows) {
    const site = SITES[row.id];
    if (!site) continue;
    const spot = project(site.at);
    const pin = site.pin ?? spot;
    pins.push({
      id: row.id,
      order: row.order,
      pin,
      spot,
      led: pin.x !== spot.x || pin.y !== spot.y,
      leftPct: pct(pin.x, MAP_WIDTH),
      topPct: pct(pin.y, MAP_HEIGHT),
      state: row.state,
      label: `Mission ${row.order}, ${row.title}, ${row.place}, ${STATE_WORDS[row.state]}`,
      row,
    });
  }
  return pins;
}

export type MapKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

/**
 * The mission order the arrow keys move to from `order`: left and up go back one, right and down
 * go forward one (campaign order, which is how a player thinks of the map), Home and End jump to
 * the first and last. It stops at the ends.
 */
export function neighbourOrder(order: number, key: MapKey, count: number): number {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return Math.max(1, order - 1);
    case 'ArrowRight':
    case 'ArrowDown':
      return Math.min(count, order + 1);
    case 'Home':
      return 1;
    case 'End':
      return count;
  }
}

/** The mission shown first: the one Continue would start, else the first. */
export const initialSelection = (model: SelectModel): string | null =>
  model.next?.id ?? model.rows[0]?.id ?? null;
