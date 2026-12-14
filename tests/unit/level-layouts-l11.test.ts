import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M8, M9 } from '../../src/missions/data/unreleased';
import type { MapDef } from '../../src/missions/schema';
import { allLayouts, layoutFor } from '../../src/level/layouts';
import {
  BEE_HOUSE,
  KING_STREET_COURT,
  KING_STREET_ID,
  KING_STREET_NIGHT,
  KING_STREET_SPOTS,
  TOWN_HOUSE,
} from '../../src/level/layouts/king-street-m8';
import {
  DECK_TOP,
  QUAY,
  QUAY_TOP,
  SHIPS,
  TEAPOT_ID,
  TEAPOT_LETTER,
  TEAPOT_WHARF,
} from '../../src/level/layouts/teapot-m9';
import { shell } from '../../src/level/layouts/shell';
import { distance, distanceToPolyline, type LevelLayout, type Point } from '../../src/level/layout';
import { levelHeightmap } from '../../src/level/terrain';
import { stagePlans } from '../../src/level/staged';

function kitTable(): Set<string> {
  const out = new Set<string>();
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.kit.json')) {
        const kit = JSON.parse(readFileSync(p, 'utf8')) as { assets?: Record<string, unknown> };
        for (const id of Object.keys(kit.assets ?? {})) out.add(id);
      }
    }
  };
  walk(join(__dirname, '../../public/packs'));
  return out;
}
const KITS = kitTable();

const M8_STAGE: MapDef = M8.stages![0]!.map;
const M9_STAGE: MapDef = M9.stages![0]!.map;

interface Case {
  name: string;
  layout: LevelLayout;
  map: MapDef;
  /** Maps whose markers this layout may show (the mission's main map and the stage). */
  markers: MapDef[];
}
const CASES: Case[] = [
  { name: 'M8 night', layout: KING_STREET_NIGHT, map: M8.map, markers: [M8.map] },
  { name: 'M8 court', layout: KING_STREET_COURT, map: M8_STAGE, markers: [M8_STAGE] },
  { name: 'M9 letter', layout: TEAPOT_LETTER, map: M9.map, markers: [M9.map] },
  { name: 'M9 wharf', layout: TEAPOT_WHARF, map: M9_STAGE, markers: [M9_STAGE] },
];

const marker = (map: MapDef, id: string): Point => {
  const m = map.markers.find((q) => q.id === id)!;
  return m.at as Point;
};
const zoneCentre = (map: MapDef, id: string): Point => {
  const z = map.zones.find((q) => q.id === id)!;
  if (z.shape === 'polygon') throw new Error(`${id} is a polygon`);
  return { x: z.center.x, z: z.center.z };
};
const inRect = (p: Point, r: { x0: number; x1: number; z0: number; z1: number }): boolean =>
  p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

describe('M8 and M9 registry', () => {
  it('keys the layouts by mission and stage', () => {
    expect(layoutFor(M8.map.terrain, M8.id)).toBe(KING_STREET_NIGHT);
    expect(layoutFor(M8.map.terrain, M8.id, 'start')).toBe(KING_STREET_NIGHT);
    expect(layoutFor(M8_STAGE.terrain, M8.id, 'st-trial')).toBe(KING_STREET_COURT);
    expect(layoutFor(M9.map.terrain, M9.id)).toBe(TEAPOT_LETTER);
    expect(layoutFor(M9_STAGE.terrain, M9.id, 'st-wharf')).toBe(TEAPOT_WHARF);
    expect(M8.id).toBe(KING_STREET_ID);
    expect(M9.id).toBe(TEAPOT_ID);
    expect(stagePlans(M8).map((p) => p.layout)).toEqual([KING_STREET_NIGHT, KING_STREET_COURT]);
    expect(stagePlans(M9).map((p) => p.layout)).toEqual([TEAPOT_LETTER, TEAPOT_WHARF]);
  });

  it('does not touch M7 or the crop default', () => {
    expect(layoutFor('set-04-boston-m2')).toBeNull();
    expect(layoutFor('set-04-boston-m2', 'a3-distributor')).not.toBeNull();
    expect(layoutFor('set-04-boston-m2', 'a3-distributor')).not.toBe(KING_STREET_NIGHT);
  });

  it('keeps every layout seed and key distinct', () => {
    const all = allLayouts();
    expect(new Set(all.map((l) => l.layout.seed)).size).toBe(all.length);
    expect(new Set(all.map((l) => l.key)).size).toBe(all.length);
  });
});

describe.each(CASES)('$name layout', ({ layout, map, markers }) => {
  it('uses only kit ids the shipped packs list', () => {
    const used = new Set<string>();
    for (const l of layout.landmarks) used.add(l.id);
    for (const s of layout.trees) for (const id of s.species) used.add(id);
    expect([...used].filter((id) => !KITS.has(id))).toEqual([]);
  });

  it('keeps buildings inside the map and off the streets', () => {
    const [w, d] = map.sizeMeters;
    for (const l of layout.landmarks) {
      expect(Math.abs(l.x)).toBeLessThan(w / 2);
      expect(Math.abs(l.z)).toBeLessThan(d / 2);
      for (const r of layout.roads) {
        expect(
          distanceToPolyline(l, r.points as readonly Point[]),
          `${l.id} on a road`,
        ).toBeGreaterThan(5.5);
      }
    }
  });

  it('puts no two buildings on top of each other', () => {
    const solid = layout.landmarks.filter((l) => l.collide !== false && !l.walk);
    for (let i = 0; i < solid.length; i++)
      for (let j = i + 1; j < solid.length; j++)
        expect(distance(solid[i]!, solid[j]!), `${solid[i]!.id} / ${solid[j]!.id}`).toBeGreaterThan(
          7,
        );
  });

  it('only shows markers the mission has', () => {
    const ids = new Set(markers.flatMap((m) => m.markers.map((q) => q.id)));
    for (const p of layout.props) if (p.marker) expect(ids.has(p.marker)).toBe(true);
  });

  it('stays inside the Low preset budget', () => {
    const trees = layout.trees.reduce((n, s) => n + s.count, 0);
    expect(layout.landmarks.length).toBeLessThanOrEqual(120);
    expect(trees).toBeLessThanOrEqual(620);
    expect(layout.props.length).toBeLessThanOrEqual(80);
    expect((layout.blocks?.length ?? 0) + (layout.boxes?.length ?? 0)).toBeLessThanOrEqual(60);
  });

  it('puts the spawn and every actor on dry ground', () => {
    const g = levelHeightmap(layout, map.sizeMeters);
    const L = layout.water?.level ?? -Infinity;
    expect(g.sampleSurface(map.spawn.position.x, map.spawn.position.z)).toBeGreaterThan(L + 0.3);
    for (const z of map.zones) {
      if (z.shape !== 'circle' || z.id.startsWith('z-ship') || z.id === 'z-gangway') continue;
      expect(g.sampleSurface(z.center.x, z.center.z), `zone ${z.id}`).toBeGreaterThan(L + 0.2);
    }
  });
});

describe('shell helper', () => {
  it('cuts a door out of a wall and blocks the rest', () => {
    const s = shell({
      x0: 0,
      x1: 10,
      z0: 0,
      z1: 8,
      windows: false,
      doors: { south: [{ at: 5, half: 1.5 }] },
    });
    const south = s.props.filter((p) => p.kind === 'wall' && p.z === 8);
    expect(south.map((p) => p.len)).toEqual([3.5, 3.5]);
    expect(s.blocks.length).toBe(5);
    expect(s.props.some((p) => p.kind === 'roof')).toBe(true);
  });
});

describe('M8 rooms', () => {
  it('puts the bee circle and the shopkeeper inside the house, the door in the south wall', () => {
    const circle = M8.map.zones.find((z) => z.id === 'z-circle')!;
    expect(circle.shape).toBe('circle');
    const c = zoneCentre(M8.map, 'z-circle');
    const r = (circle as { radius: number }).radius;
    expect(c.x - r).toBeGreaterThan(BEE_HOUSE.x0);
    expect(c.x + r).toBeLessThan(BEE_HOUSE.x1);
    expect(c.z - r).toBeGreaterThan(BEE_HOUSE.z0);
    expect(c.z + r).toBeLessThan(BEE_HOUSE.z1);
    for (const id of ['host', 'neighbour-w']) {
      const a = M8.actors!.find((q) => q.id === id)!;
      expect(inRect(a.spawn.position, BEE_HOUSE), id).toBe(true);
    }
    // The door marker is a step outside the south wall, within reach of the gap.
    const door = zoneCentre(M8.map, 'z-door');
    expect(door.z).toBeGreaterThan(BEE_HOUSE.z1);
    expect(Math.abs(door.x - BEE_HOUSE.door)).toBeLessThan(1);
    // The woman's spawn is outside, on the street side.
    expect(inRect(M8.segments![0]!.spawn.position, BEE_HOUSE)).toBe(false);
  });

  it('holds the courtroom zones and cast inside the Town House', () => {
    for (const id of ['z-stand', 'z-bench', 'z-gallery']) {
      const z = M8_STAGE.zones.find((q) => q.id === id)!;
      const r = (z as { radius: number }).radius;
      const c = zoneCentre(M8_STAGE, id);
      expect(inRect({ x: c.x - r, z: c.z - r }, TOWN_HOUSE), `${id} low corner`).toBe(true);
      expect(inRect({ x: c.x + r, z: c.z + r }, TOWN_HOUSE), `${id} high corner`).toBe(true);
    }
    for (const id of ['preston-dock'])
      expect(inRect(M8.actors!.find((q) => q.id === id)!.spawn.position, TOWN_HOUSE)).toBe(true);
    for (const g of ['g-witnesses', 'g-court', 'g-gallery'])
      expect(inRect(M8.groups!.find((q) => q.id === g)!.spawn.position, TOWN_HOUSE), g).toBe(true);
    expect(inRect(M8.segments![1]!.spawn.position, TOWN_HOUSE)).toBe(true);
    expect(inRect(M8_STAGE.spawn.position, TOWN_HOUSE)).toBe(true);
  });

  it('opens the court door at the south and closes the street stage on the south', () => {
    const southWalls = (l: LevelLayout): number =>
      l.props.filter(
        (p) => (p.kind === 'wall' || p.kind === 'wall_window') && p.z === TOWN_HOUSE.z1 && !p.y,
      ).length;
    expect(southWalls(KING_STREET_COURT)).toBe(2);
    expect(southWalls(KING_STREET_NIGHT)).toBe(1);
  });

  it('puts the interact prompts on the courtroom markers', () => {
    const prompts = Object.fromEntries(
      KING_STREET_COURT.props.filter((p) => p.marker).map((p) => [p.marker, p.prompt]),
    );
    expect(Object.keys(prompts).sort()).toEqual(['m-bench', 'm-stand']);
    for (const id of ['m-bench', 'm-stand']) {
      const at = marker(M8_STAGE, id);
      const p = KING_STREET_COURT.props.find((q) => q.marker === id)!;
      expect(distance(p, at)).toBeLessThan(0.5);
    }
  });

  it('stands the Custom House at the sentry door and leaves the lane and the ring open', () => {
    const house = KING_STREET_NIGHT.landmarks.find(
      (l) => l.id === 'bos_townhouse_brick' && l.x === 58,
    )!;
    expect(distance(house, KING_STREET_SPOTS.customHouse)).toBeLessThan(0.1);
    // The door is a step in front of the front face (south, +z): front at z -12.
    const door = KING_STREET_SPOTS.sentryDoor;
    expect(door.z - (house.z + 4.9)).toBeGreaterThan(0);
    expect(door.z - (house.z + 4.9)).toBeLessThan(4);
    // Nothing else stands in the crowd ring except the Custom House, and nothing on the line.
    const ring = zoneCentre(M8.map, 'z-ring');
    for (const l of KING_STREET_NIGHT.landmarks)
      if (l !== house) expect(distance(l, ring), l.id).toBeGreaterThan(34);
    const fire = zoneCentre(M8.map, 'z-fire');
    expect(distance(house, fire)).toBeGreaterThan(14);
  });

  it('winter ground for the night, none for the court', () => {
    expect(KING_STREET_NIGHT.ground?.snow).toBeGreaterThan(0.5);
    expect(KING_STREET_COURT.ground).toBeUndefined();
    expect(
      KING_STREET_NIGHT.trees.flatMap((s) => s.species).every((id) => id.startsWith('tree_wi_')),
    ).toBe(true);
  });
});

describe('M9 wharf', () => {
  const g = levelHeightmap(TEAPOT_WHARF, M9_STAGE.sizeMeters);
  const L = TEAPOT_WHARF.water!.level;
  const boxes = TEAPOT_WHARF.boxes!;
  const quay = boxes[0]!;

  it('has the terrain id the mission names and a harbour to float in', () => {
    expect(TEAPOT_WHARF.terrain).toBe('set-04-boston-m3');
    expect(M9_STAGE.terrain).toBe(TEAPOT_WHARF.terrain);
    expect(TEAPOT_WHARF.basins!.length).toBe(1);
  });

  it('runs the quay from the shore to x 178 and meets the ground within a step at the head', () => {
    expect(quay.y1).toBe(QUAY_TOP);
    expect(quay.x - quay.hx).toBeCloseTo(QUAY.x0, 5);
    expect(quay.x + quay.hx).toBeCloseTo(QUAY.x1, 5);
    const head = zoneCentre(M9_STAGE, 'z-wharf-head');
    for (const x of [QUAY.x0 - 2, QUAY.x0, head.x]) {
      const h = g.sampleSurface(x, 0);
      expect(Math.abs(h - QUAY_TOP), `ground at ${x}`).toBeLessThan(0.35);
      expect(h).toBeGreaterThan(L);
    }
  });

  it('floats the ships over water, alongside the quay, decks one step above it', () => {
    for (const s of SHIPS) {
      for (const dx of [-s.len / 2, 0, s.len / 2]) {
        expect(g.sampleSurface(s.x + dx, s.z), `${s.id} keel at ${dx}`).toBeLessThan(L - 0.3);
      }
      const deck = boxes.find((b) => b.x === s.x && b.z === s.z && b.y1 === DECK_TOP)!;
      expect(deck, s.id).toBeDefined();
      expect(DECK_TOP - QUAY_TOP).toBeLessThanOrEqual(0.3);
      // The gangway reaches from the quay edge to the hull edge, a step from each.
      const gang = boxes.find(
        (b) => b.x === s.gangway && b.hx === 1.2 && Math.abs(b.z - s.z) < 14,
      )!;
      expect(gang.y1).toBeLessThanOrEqual(QUAY_TOP + 0.35);
      expect(gang.y1).toBeGreaterThanOrEqual(QUAY_TOP - 0.35);
      const quayEdge = s.z < 0 ? -QUAY.half : QUAY.half;
      const hullEdge = s.z + s.side * (s.wid / 2);
      expect(Math.abs(gang.z - gang.hz - Math.min(quayEdge, hullEdge))).toBeLessThan(1);
      expect(Math.abs(gang.z + gang.hz - Math.max(quayEdge, hullEdge))).toBeLessThan(1);
      // No ship overlaps the quay.
      expect(Math.abs(s.z) - s.wid / 2).toBeGreaterThanOrEqual(QUAY.half);
    }
  });

  it('puts the chests, the boy and the leaders on the decks and the quay they belong to', () => {
    const dart = SHIPS.find((s) => s.id === 'dartmouth')!;
    const onDeck = (p: Point, s: (typeof SHIPS)[number]): boolean =>
      Math.abs(p.x - s.x) < s.len / 2 - 1 && Math.abs(p.z - s.z) < s.wid / 2 - 0.5;
    for (const id of ['m-chest-1', 'm-chest-2', 'm-chest-3']) {
      const at = marker(M9_STAGE, id);
      expect(onDeck(at, dart), id).toBe(true);
      const prop = TEAPOT_WHARF.props.find((p) => p.marker === id)!;
      expect(prop.kind).toBe('chests');
      expect(distance(prop, at)).toBeLessThan(0.5);
      expect(prop.prompt).toBeTruthy();
    }
    expect(onDeck(marker(M9_STAGE, 'm-boy'), dart)).toBe(true);
    const leader = marker(M9_STAGE, 'm-leader');
    expect(Math.abs(leader.z)).toBeLessThan(QUAY.half);
    expect(leader.x).toBeGreaterThan(QUAY.x0);
    expect(leader.x).toBeLessThan(QUAY.x1);
    const out = marker(M9_STAGE, 'm-boy-out');
    expect(Math.abs(out.z)).toBeLessThan(QUAY.half);
  });

  it('walls every deck round except at its gangway', () => {
    for (const s of SHIPS) {
      const rails = boxes.filter(
        (b) =>
          b.y0 === DECK_TOP &&
          Math.abs(b.z - s.z) < s.wid / 2 + 0.1 &&
          Math.abs(b.x - s.x) < s.len / 2,
      );
      expect(rails.length, s.id).toBeGreaterThanOrEqual(5);
      const near = rails.filter((b) => Math.abs(b.z - (s.z + s.side * (s.wid / 2 - 0.25))) < 0.01);
      expect(near.length, `${s.id} near rail in two pieces`).toBe(2);
      const gapLo = Math.max(...near.filter((b) => b.x < s.gangway).map((b) => b.x + b.hx));
      const gapHi = Math.min(...near.filter((b) => b.x > s.gangway).map((b) => b.x - b.hx));
      expect(gapHi - gapLo).toBeCloseTo(3, 5);
      expect((gapLo + gapHi) / 2).toBeCloseTo(s.gangway, 5);
    }
  });

  it('keeps the customs watcher, the shore and Old South dry and free of buildings', () => {
    for (const id of ['z-customs', 'z-shore', 'z-oldsouth']) {
      const c = zoneCentre(M9_STAGE, id);
      expect(g.sampleSurface(c.x, c.z), id).toBeGreaterThan(L + 0.3);
      for (const l of TEAPOT_WHARF.landmarks) {
        const z = M9_STAGE.zones.find((q) => q.id === id)!;
        expect(distance(l, c), `${l.id} in ${id}`).toBeGreaterThan(
          (z as { radius: number }).radius * 0.7,
        );
      }
    }
    expect(TEAPOT_WHARF.ground?.snow).toBe(0);
    expect(TEAPOT_WHARF.ground?.dormant).toBe(1);
  });
});

describe('M9 letter', () => {
  it('stands the printer and the representative at their markers, fronts to the street', () => {
    const printer = TEAPOT_LETTER.props.find((p) => p.marker === 'm-printer')!;
    const rep = TEAPOT_LETTER.props.find((p) => p.marker === 'm-rep-door')!;
    expect(distance(printer, marker(M9.map, 'm-printer'))).toBeLessThan(0.5);
    expect(distance(rep, marker(M9.map, 'm-rep-door'))).toBeLessThan(0.5);
    const shop = TEAPOT_LETTER.landmarks.find((l) => l.x === -120 && l.z === 75.6)!;
    const house = TEAPOT_LETTER.landmarks.find((l) => l.x === 80 && l.z === -66)!;
    // The door marker is within 3 m in front (south) of the front face (+z at 4.9 m).
    for (const [b, m] of [
      [shop, printer],
      [house, rep],
    ] as const) {
      expect(m.z - (b.z + 4.9)).toBeGreaterThan(0);
      expect(m.z - (b.z + 4.9)).toBeLessThan(3);
      expect(Math.abs(m.x - b.x)).toBeLessThan(1);
    }
    expect(M9.map.spawn.position.z).toBeGreaterThan(80);
  });
});
