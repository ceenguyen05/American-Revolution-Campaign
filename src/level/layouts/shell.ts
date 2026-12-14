import type { Block, Point, PropPlacement } from '../layout';

/**
 * A roofed shell of placeholder pieces (props.ts: brick walls with plaster inside, a plank floor,
 * a ceiling and a gable roof) plus invisible collider blocks on the same lines. Walls are 3.2 m
 * high; a door is a gap in a wall. Used for the walkable rooms of M8 (the spinning bee's house, the
 * Town House and its courtroom). Replace with modelled interiors when the art pass has them.
 */
export interface Door {
  /** Centre along the wall (x for the south and north walls, z for the east and west walls). */
  at: number;
  half: number;
}

export interface ShellSpec {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Window panes in the walls. */
  windows: boolean;
  doors?: { south?: Door[]; north?: Door[]; east?: Door[]; west?: Door[] };
  /** Run the roof ridge along z (long north-south halls); default along x. */
  ridgeAlongZ?: boolean;
  /** Plank floor and ceiling slabs (default true). */
  slabs?: boolean;
  /** Wall height, metres (default `WALL_HEIGHT`): a large hall wants a higher ceiling. */
  height?: number;
}

export const WALL_HEIGHT = 3.2;

const v = (x: number, z: number): Point => ({ x, z });

/** The spans of [a, b] left after cutting the doors out. */
function spans(a: number, b: number, doors: readonly Door[] = []): Array<[number, number]> {
  const cuts = [...doors].sort((p, q) => p.at - q.at);
  const out: Array<[number, number]> = [];
  let at = a;
  for (const d of cuts) {
    const lo = d.at - d.half;
    if (lo - at > 0.3) out.push([at, lo]);
    at = Math.max(at, d.at + d.half);
  }
  if (b - at > 0.3) out.push([at, b]);
  return out;
}

export function shell(spec: ShellSpec): { props: PropPlacement[]; blocks: Block[] } {
  const { x0, x1, z0, z1 } = spec;
  const h = spec.height ?? WALL_HEIGHT;
  const kind = spec.windows ? 'wall_window' : 'wall';
  const props: PropPlacement[] = [];
  const blocks: Block[] = [];
  const block = (points: readonly Point[]): void => {
    blocks.push({ points, half: 0.2, height: h + 1 });
  };
  // South (z1) and north (z0) walls run along x; west (x0) and east (x1) along z.
  for (const [a, b] of spans(x0, x1, spec.doors?.south)) {
    props.push({
      kind,
      x: (a + b) / 2,
      z: z1,
      rotY: Math.PI,
      len: b - a,
      ...(h !== WALL_HEIGHT ? { hgt: h } : {}),
    });
    block([v(a, z1), v(b, z1)]);
  }
  for (const [a, b] of spans(x0, x1, spec.doors?.north)) {
    props.push({
      kind,
      x: (a + b) / 2,
      z: z0,
      rotY: 0,
      len: b - a,
      ...(h !== WALL_HEIGHT ? { hgt: h } : {}),
    });
    block([v(a, z0), v(b, z0)]);
  }
  for (const [a, b] of spans(z0, z1, spec.doors?.west)) {
    props.push({
      kind,
      x: x0,
      z: (a + b) / 2,
      rotY: Math.PI / 2,
      len: b - a,
      ...(h !== WALL_HEIGHT ? { hgt: h } : {}),
    });
    block([v(x0, a), v(x0, b)]);
  }
  for (const [a, b] of spans(z0, z1, spec.doors?.east)) {
    props.push({
      kind,
      x: x1,
      z: (a + b) / 2,
      rotY: -Math.PI / 2,
      len: b - a,
      ...(h !== WALL_HEIGHT ? { hgt: h } : {}),
    });
    block([v(x1, a), v(x1, b)]);
  }
  // A tall hall keeps ordinary doors: a lintel closes each doorway above 3 m.
  if (h > WALL_HEIGHT) {
    const lintel = (x: number, z: number, rotY: number, len: number): void => {
      props.push({
        kind: 'wall',
        x,
        z,
        rotY,
        len,
        y: WALL_HEIGHT - 0.2,
        hgt: h - WALL_HEIGHT + 0.2,
      });
    };
    for (const dr of spec.doors?.south ?? []) lintel(dr.at, z1, Math.PI, dr.half * 2);
    for (const dr of spec.doors?.north ?? []) lintel(dr.at, z0, 0, dr.half * 2);
    for (const dr of spec.doors?.west ?? []) lintel(x0, dr.at, Math.PI / 2, dr.half * 2);
    for (const dr of spec.doors?.east ?? []) lintel(x1, dr.at, -Math.PI / 2, dr.half * 2);
  }
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  if (spec.slabs !== false) {
    props.push({ kind: 'slab', x: cx, z: cz, y: -0.1, len: w, wid: d });
    props.push({ kind: 'slab', x: cx, z: cz, y: h, len: w + 0.4, wid: d + 0.4 });
  }
  props.push(
    spec.ridgeAlongZ
      ? {
          kind: 'roof',
          x: cx,
          z: cz,
          y: h + 0.12,
          rotY: Math.PI / 2,
          len: d + 0.4,
          wid: w + 0.4,
        }
      : { kind: 'roof', x: cx, z: cz, y: h + 0.12, len: w + 0.4, wid: d + 0.4 },
  );
  return { props, blocks };
}
