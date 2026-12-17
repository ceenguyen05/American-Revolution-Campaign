import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M2 } from '../../src/missions/data';
import { layoutFor } from '../../src/level/layouts';
import {
  ANCHORAGE_TERRAIN,
  ANCHOR_DECK,
  BELOW_DECK_ANCHORAGE,
  BELOW_DECK_ID,
  BELOW_DECK_SHIP,
  HOLD_HEIGHT,
  SEA_LEVEL,
  SHIP,
  SHIP_DECK,
  SHIP_FLOOR,
  SHIP_TERRAIN,
  VESSELS,
} from '../../src/level/layouts/below-deck-m2';
import { distance, type Point, type SolidBox } from '../../src/level/layout';
import { LAND_ABOVE_WATER, levelHeightmap } from '../../src/level/terrain';
import { isWalkable, WalkSurfaces } from '../../src/gameplay/player/walk-surfaces';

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
const STAGE = M2.stages![0]!.map;
const inBox = (p: Point, b: SolidBox): boolean =>
  Math.abs(p.x - b.x) < b.hx && Math.abs(p.z - b.z) < b.hz;
const markerAt = (map: typeof M2.map, id: string): Point =>
  map.markers.find((m) => m.id === id)!.at as Point;

describe('M2 registry', () => {
  it('has a layout for the ship and for the anchorage', () => {
    expect(M2.id).toBe(BELOW_DECK_ID);
    expect(M2.map.terrain).toBe(SHIP_TERRAIN);
    expect(STAGE.terrain).toBe(ANCHORAGE_TERRAIN);
    expect(layoutFor(SHIP_TERRAIN, M2.id)).toBe(BELOW_DECK_SHIP);
    expect(layoutFor(ANCHORAGE_TERRAIN, M2.id, 'st-anchor')).toBe(BELOW_DECK_ANCHORAGE);
  });

  it('uses only kit ids the shipped packs list', () => {
    for (const l of [BELOW_DECK_SHIP, BELOW_DECK_ANCHORAGE]) {
      const used = [...l.landmarks.map((p) => p.id), ...l.trees.flatMap((t) => t.species)];
      expect(used.filter((id) => !KITS.has(id))).toEqual([]);
    }
  });
});

describe('M2 ship (map 1)', () => {
  const g = levelHeightmap(BELOW_DECK_SHIP, M2.map.sizeMeters);
  const boxes = BELOW_DECK_SHIP.boxes!;

  it('is flat at the hold floor inside the hull and open sea outside it', () => {
    expect(SHIP_FLOOR).toBeCloseTo(SEA_LEVEL + LAND_ABOVE_WATER, 5);
    for (const [x, z] of [
      [-18, 2],
      [-12, -5],
      [0, 0],
      [20, 3],
    ] as const)
      expect(g.sampleSurface(x, z), `floor at ${x},${z}`).toBeCloseTo(SHIP_FLOOR, 1);
    for (const [x, z] of [
      [0, -9.5],
      [0, 9.5],
      [-29, 0],
      [31 - 0.5, 0],
    ] as const)
      expect(g.sampleSurface(x, z), `sea at ${x},${z}`).toBeLessThan(SEA_LEVEL);
  });

  it('gives the hold headroom and a stair of steps the character can climb', () => {
    expect(HOLD_HEIGHT).toBeGreaterThanOrEqual(2.2);
    const deckOverHold = boxes.find(
      (b) => b.x === (SHIP.x0 + SHIP.hatch0) / 2 && b.y1 === SHIP_DECK && b.y0 > SHIP_FLOOR,
    )!;
    expect(deckOverHold.y0 - SHIP_FLOOR).toBeGreaterThanOrEqual(2.2);
    const stairs = boxes
      .filter((b) => b.x > SHIP.hatch0 && b.x < SHIP.hatch1 && b.hz === SHIP.hatchHalf)
      .sort((a, b) => a.x - b.x);
    expect(stairs.length).toBe(8);
    let prev = SHIP_FLOOR;
    for (const s of stairs) {
      expect(s.y1 - prev, `step at ${s.x}`).toBeLessThanOrEqual(0.35);
      expect(s.y1 - prev).toBeGreaterThan(0.1);
      prev = s.y1;
    }
    expect(prev).toBeCloseTo(SHIP_DECK, 5);
    // The deck beyond the stair is at the same height.
    const east = boxes.find((b) => b.x > SHIP.hatch1 && b.hx > 8 && b.y1 === SHIP_DECK)!;
    expect(east.y1).toBeCloseTo(prev, 5);
  });

  it('leaves the cast in the hold on the hold floor, not on the deck over their heads', () => {
    const walk = new WalkSurfaces();
    for (const b of boxes)
      if (isWalkable(b))
        walk.add({ x: b.x, z: b.z, hx: b.hx, hz: b.hz, rotY: b.rotY ?? 0, top: b.y1 });
    const floorAt = (x: number, z: number): number => walk.height(x, z, g.sampleSurface(x, z));
    const aboard = (M2.actors ?? []).filter((q) => q.spawn.position.x < SHIP.hatch0);
    expect(aboard.length).toBeGreaterThan(0);
    for (const a of aboard)
      expect(floorAt(a.spawn.position.x, a.spawn.position.z), a.id).toBeCloseTo(SHIP_FLOOR, 1);
    for (const [x, z] of [
      [-22, 0],
      [-14, 6.2],
      [-4, -6.2],
    ] as const)
      expect(floorAt(x, z), `floor at ${x},${z}`).toBeLessThan(SHIP_FLOOR + 0.1);
    // The deck aft of the hatch still carries the crew.
    expect(floorAt(18, 2)).toBeCloseTo(SHIP_DECK, 5);
  });

  it('closes the ship in: sides, ends and no gap a person could walk through', () => {
    const tall = boxes.filter((b) => b.y1 >= SHIP_DECK + 3 && Math.max(b.hx, b.hz) > 5);
    expect(tall.length).toBe(4);
    for (const [x, z] of [
      [SHIP.x0 - 0.2, 0],
      [SHIP.x1 + 0.2, 0],
      [0, SHIP.half + 0.2],
      [0, -SHIP.half - 0.2],
    ] as const)
      expect(
        tall.some((b) => inBox({ x, z }, b)),
        `wall at ${x},${z}`,
      ).toBe(true);
  });

  it('keeps the cast in the hold or on the deck, clear of masts and stair', () => {
    const solid = boxes.filter((b) => b.y1 - b.y0 < 4 && b.hx < 2 && b.hz < 2);
    for (const a of [...(M2.actors ?? [])].filter((q) => q.spawn.position.x < 40)) {
      const p = a.spawn.position;
      expect(p.x, a.id).toBeGreaterThan(SHIP.x0);
      expect(p.x, a.id).toBeLessThan(SHIP.x1);
      expect(Math.abs(p.z), a.id).toBeLessThan(SHIP.half - 0.2);
      for (const b of solid) expect(inBox(p, b), `${a.id} in a post`).toBe(false);
    }
    expect(M2.map.spawn.position.x).toBeLessThan(SHIP.hatch0);
  });

  it('puts the interact prompts at their markers', () => {
    for (const id of ['m-pump', 'm-child', 'm-cask']) {
      const prop = BELOW_DECK_SHIP.props.find((p) => p.marker === id)!;
      expect(prop, id).toBeDefined();
      expect(prop.prompt).toBeTruthy();
      expect(distance(prop, markerAt(M2.map, id)), id).toBeLessThan(1.5);
    }
    const pump = BELOW_DECK_SHIP.props.find((p) => p.kind === 'pump')!;
    expect(distance(pump, markerAt(M2.map, 'm-pump'))).toBeLessThan(1);
  });

  it('stays inside the Low preset budget', () => {
    expect(BELOW_DECK_SHIP.props.length).toBeLessThanOrEqual(80);
    expect(BELOW_DECK_SHIP.boxes!.length).toBeLessThanOrEqual(30);
  });
});

describe('M2 anchorage (stage st-anchor)', () => {
  const g = levelHeightmap(BELOW_DECK_ANCHORAGE, STAGE.sizeMeters);
  const [ulster] = VESSELS;
  const boxes = BELOW_DECK_ANCHORAGE.boxes!;

  it('floats the four vessels over the river, apart', () => {
    for (const s of VESSELS) {
      for (const dx of [-s.len / 2, 0, s.len / 2])
        expect(g.sampleSurface(s.x + dx, s.z), `${s.id} keel`).toBeLessThan(SEA_LEVEL - 1);
    }
    for (let i = 0; i < VESSELS.length; i++)
      for (let j = i + 1; j < VESSELS.length; j++) {
        const a = VESSELS[i]!;
        const b = VESSELS[j]!;
        expect(Math.abs(a.z - b.z) - (a.wid + b.wid) / 2, `${a.id} / ${b.id}`).toBeGreaterThan(8);
      }
  });

  it('has the deck at the spawn, the table, the buyers and the family', () => {
    const deck = boxes.find((b) => b.y1 === ANCHOR_DECK)!;
    expect(deck.x).toBe(ulster!.x);
    const onDeck = (p: Point): boolean =>
      Math.abs(p.x - deck.x) < deck.hx - 1 && Math.abs(p.z - deck.z) < deck.hz - 0.8;
    expect(onDeck(STAGE.spawn.position)).toBe(true);
    expect(onDeck(markerAt(STAGE, 'm-table'))).toBe(true);
    for (const id of ['mother-2', 'brother-2', 'master', 'buyer-a'])
      expect(onDeck(M2.actors!.find((a) => a.id === id)!.spawn.position), id).toBe(true);
    const rail = STAGE.zones.find((z) => z.id === 'z-rail-n')!;
    expect(rail.shape).toBe('circle');
    expect(Math.abs((rail as { center: Point }).center.z)).toBeLessThan(ulster!.wid / 2);
    const prop = BELOW_DECK_ANCHORAGE.props.find((p) => p.marker === 'm-table')!;
    expect(distance(prop, markerAt(STAGE, 'm-table'))).toBeLessThan(0.5);
  });

  it('rails the deck on all four sides, and marks the other vessels without a deck', () => {
    expect(boxes.filter((b) => b.y0 === ANCHOR_DECK).length).toBe(4);
    expect(boxes.some((b) => Math.abs(b.z - VESSELS[2]!.z) < 5)).toBe(false);
    expect(boxes.some((b) => Math.abs(b.z - VESSELS[1]!.z) < 5)).toBe(false);
  });

  it('keeps the backdrop on dry ground and nobody staged on the convict ship', () => {
    for (const l of BELOW_DECK_ANCHORAGE.landmarks) {
      if (l.y !== undefined) continue;
      expect(g.sampleSurface(l.x, l.z), `${l.id} at ${l.x},${l.z}`).toBeGreaterThan(
        SEA_LEVEL + 0.3,
      );
    }
    const convict = VESSELS[2]!;
    for (const a of M2.actors ?? [])
      expect(
        Math.abs(a.spawn.position.z - convict.z) < convict.wid / 2 &&
          Math.abs(a.spawn.position.x - convict.x) < convict.len / 2,
        a.id,
      ).toBe(false);
    expect(BELOW_DECK_ANCHORAGE.landmarks.length).toBeLessThanOrEqual(30);
  });
});
