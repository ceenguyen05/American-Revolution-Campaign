/**
 * The campaign map's geography (ADR 0014, Polish): a hand-simplified outline of the eastern
 * colonies as longitude and latitude points, drawn by `map-view.ts` as plain SVG paths. It is the
 * project's own drawing from public-domain geography (coast and river positions), no image file.
 * Pure data and projection; no DOM.
 */

/** The map frame: longitude and latitude edges, and the SVG size they project to. */
export const FRAME = { west: -83, east: -66.5, north: 45.5, south: 33.5 } as const;
/** SVG units per degree of latitude; longitude is squeezed by cos(39 degrees) for the same scale. */
const UNITS_PER_DEGREE = 78;
const LON_SCALE = Math.cos((39 * Math.PI) / 180);
export const MAP_WIDTH = Math.round((FRAME.east - FRAME.west) * LON_SCALE * UNITS_PER_DEGREE);
export const MAP_HEIGHT = Math.round((FRAME.north - FRAME.south) * UNITS_PER_DEGREE);

export type LonLat = readonly [lon: number, lat: number];
export interface Point {
  x: number;
  y: number;
}

export const project = ([lon, lat]: LonLat): Point => ({
  x: (lon - FRAME.west) * LON_SCALE * UNITS_PER_DEGREE,
  y: (FRAME.north - lat) * UNITS_PER_DEGREE,
});

/** The land, Maine to Georgia, closed far to the west and north (the frame clips it). */
export const LAND: readonly LonLat[] = [
  [-90, 50],
  [-66.5, 50],
  [-66.5, 45.3],
  [-67.0, 44.8],
  [-68.2, 44.3],
  [-69.2, 43.9],
  [-70.2, 43.65],
  [-70.7, 43.1],
  [-70.8, 42.7],
  [-70.6, 42.65],
  [-70.95, 42.45],
  [-71.0, 42.3],
  [-70.7, 42.2],
  [-70.65, 41.95],
  [-70.35, 41.8],
  [-70.05, 41.9],
  [-70.18, 42.06],
  [-69.95, 41.95],
  [-69.95, 41.68],
  [-70.3, 41.62],
  [-70.6, 41.52],
  [-70.9, 41.6],
  [-71.4, 41.45],
  [-71.5, 41.37],
  [-72.1, 41.3],
  [-72.9, 41.25],
  [-73.6, 41.0],
  [-74.0, 40.7],
  [-74.0, 40.45],
  [-74.05, 40.1],
  [-74.1, 39.75],
  [-74.4, 39.35],
  [-74.95, 38.93],
  [-75.1, 38.78],
  [-75.05, 38.4],
  [-75.35, 37.9],
  [-75.9, 37.15],
  [-76.0, 36.93],
  [-75.8, 36.5],
  [-75.5, 35.25],
  [-76.5, 34.6],
  [-77.9, 33.85],
  [-79.2, 33.2],
  [-79.9, 32.75],
  [-80.7, 32.2],
  [-81.1, 31.95],
  [-81.4, 31.0],
  [-81.4, 30.0],
  [-90, 30],
];

/** Water laid over the land: the long inlets and the lakes. */
export const WATER: readonly (readonly LonLat[])[] = [
  // Long Island is land; its sound is left out. The Chesapeake and the Delaware:
  [
    [-76.0, 37.0],
    [-75.95, 37.9],
    [-76.3, 38.5],
    [-76.1, 39.0],
    [-76.2, 39.5],
    [-76.55, 39.3],
    [-76.45, 38.4],
    [-76.35, 37.6],
    [-76.3, 37.0],
  ],
  [
    [-74.95, 38.93],
    [-75.1, 38.78],
    [-75.55, 39.2],
    [-75.55, 39.5],
    [-75.3, 39.4],
  ],
  // Lake Erie and Lake Ontario
  [
    [-83.0, 41.7],
    [-82.0, 41.45],
    [-81.0, 41.8],
    [-79.0, 42.8],
    [-79.9, 42.85],
    [-81.5, 42.65],
    [-82.5, 42.0],
    [-83.0, 41.9],
  ],
  [
    [-79.05, 43.25],
    [-76.5, 43.45],
    [-76.2, 43.9],
    [-76.5, 44.2],
    [-77.5, 44.0],
    [-79.4, 43.65],
    [-79.8, 43.3],
  ],
];

/** Long Island, drawn as its own piece of land. */
export const LONG_ISLAND: readonly LonLat[] = [
  [-73.9, 40.62],
  [-73.5, 40.9],
  [-72.5, 41.0],
  [-71.9, 41.08],
  [-72.3, 40.93],
  [-73.0, 40.72],
  [-73.6, 40.58],
];

/** Rivers, each a line of points; the names are drawn by the view. */
export const RIVERS: readonly { id: string; line: readonly LonLat[] }[] = [
  {
    id: 'hudson',
    line: [
      [-74.0, 40.7],
      [-73.95, 41.4],
      [-73.9, 42.0],
      [-73.75, 42.65],
      [-73.7, 43.3],
    ],
  },
  {
    id: 'mohawk',
    line: [
      [-73.75, 42.8],
      [-74.5, 42.9],
      [-75.3, 43.2],
    ],
  },
  {
    id: 'champlain',
    line: [
      [-73.4, 45.0],
      [-73.4, 44.4],
      [-73.3, 43.6],
      [-73.4, 43.3],
    ],
  },
  {
    id: 'delaware',
    line: [
      [-74.95, 39.0],
      [-75.1, 39.9],
      [-75.2, 40.4],
      [-75.1, 41.2],
      [-74.8, 41.5],
      [-74.7, 42.0],
    ],
  },
  {
    id: 'susquehanna',
    line: [
      [-76.1, 39.5],
      [-76.7, 40.2],
      [-76.9, 41.0],
      [-76.2, 41.8],
      [-75.9, 42.3],
    ],
  },
  {
    id: 'potomac',
    line: [
      [-76.3, 38.0],
      [-77.0, 38.8],
      [-77.8, 39.3],
      [-78.5, 39.6],
      [-79.2, 39.5],
    ],
  },
  {
    id: 'james',
    line: [
      [-76.4, 37.1],
      [-77.4, 37.5],
      [-78.5, 37.6],
      [-79.5, 37.7],
    ],
  },
  {
    id: 'ohio',
    line: [
      [-79.95, 40.45],
      [-80.5, 40.5],
      [-80.85, 40.0],
      [-81.7, 39.2],
      [-82.5, 38.4],
      [-83, 38.7],
    ],
  },
  {
    id: 'allegheny',
    line: [
      [-79.95, 40.45],
      [-79.3, 41.2],
      [-79.0, 42.0],
    ],
  },
  {
    id: 'monongahela',
    line: [
      [-79.95, 40.45],
      [-79.9, 39.6],
      [-80.2, 39.2],
    ],
  },
];

/** Names set in the land, in italic capitals, where their colony sat. */
export const REGION_LABELS: readonly { text: string; at: LonLat; size: number }[] = [
  { text: 'New York', at: [-75.4, 42.2], size: 1 },
  { text: 'Pennsylvania', at: [-77.5, 41.75], size: 0.9 },
  { text: 'Virginia', at: [-79.3, 37.6], size: 1 },
  { text: 'North Carolina', at: [-78.6, 35.75], size: 1 },
  { text: 'South Carolina', at: [-79.4, 33.72], size: 0.8 },
  { text: 'New England', at: [-72.2, 43.9], size: 0.9 },
];

/** Where the lakes and the sea are named. */
export const WATER_LABELS: readonly { text: string; at: LonLat; size: number }[] = [
  { text: 'Atlantic Ocean', at: [-69.2, 38.4], size: 1.2 },
  { text: 'L. Erie', at: [-81.6, 42.0], size: 0.6 },
  { text: 'L. Ontario', at: [-77.7, 43.75], size: 0.6 },
];

/** The points of a path as an SVG `d` string. */
export function pathOf(points: readonly LonLat[], close: boolean): string {
  const d = points
    .map((p, i) => {
      const { x, y } = project(p);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');
  return close ? `${d}Z` : d;
}
