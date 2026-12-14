/** L-37: the merchant transport in M24 (kit constants, LOD rules and where she lies). */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SOMERSET_ID,
  SOMERSET_KIT,
  TRANSPORT_HIDE_M,
  TRANSPORT_ID,
  TRANSPORT_KIT,
  TRANSPORT_LOD_DISTANCES,
  parseShipKit,
  shipColliders,
  shipKitFile,
  shipLodFor,
} from '../../src/level/ship';
import { EVACUATION_DAY_M24 } from '../../src/level/layouts/evacuation-day-m24';
import { insidePolygon } from '../../src/level/layout';

/** The pack's own kit file, whichever hash dir is current (art repacks change the hash). */
function packKit(): unknown | null {
  const root = 'public/packs/set-06-new-york';
  if (!existsSync(root)) return null;
  for (const h of readdirSync(root)) {
    const f = join(root, h, TRANSPORT_KIT);
    if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  }
  return null;
}

describe('transport kit', () => {
  it('paths and LOD rules', () => {
    expect(TRANSPORT_KIT).toBe('ships/transport/ship.kit.json');
    expect(TRANSPORT_ID).toBe('ship_merchant_transport');
    expect(shipKitFile(TRANSPORT_ID)).toBe(TRANSPORT_KIT);
    expect(shipKitFile(SOMERSET_ID)).toBe(SOMERSET_KIT);
    expect(shipKitFile()).toBe(SOMERSET_KIT);
    expect(TRANSPORT_LOD_DISTANCES).toEqual([0, 100, 260]);
    expect(shipLodFor(TRANSPORT_ID)).toEqual({
      distances: TRANSPORT_LOD_DISTANCES,
      hideBeyond: TRANSPORT_HIDE_M,
    });
    expect(TRANSPORT_HIDE_M).toBeGreaterThanOrEqual(500);
    expect(shipLodFor(SOMERSET_ID).hideBeyond).toBeNull();
  });

  it('the pack file parses: three levels of glb, no impostor, colliders on the hull', () => {
    const raw = packKit();
    if (!raw) return; // packs not built on this machine
    const kit = parseShipKit(raw, TRANSPORT_ID);
    expect(kit).not.toBeNull();
    expect(kit!.glb).toBe('ships/transport/ship_merchant_transport.glb');
    expect(kit!.impostor).toBeNull();
    expect(kit!.colliders.length).toBeGreaterThanOrEqual(1);
    const length = kit!.bbox.max[0] - kit!.bbox.min[0];
    expect(length).toBeGreaterThan(30);
    expect(length).toBeLessThan(60);
    expect(kit!.bbox.min[1]).toBeLessThan(0);
  });
});

describe('M24 transport placement', () => {
  const placement = EVACUATION_DAY_M24.ships?.find((s) => s.id === TRANSPORT_ID);
  const harbour = EVACUATION_DAY_M24.basins![0]!.polygon;

  it('is in the layout and the layout names its pack', () => {
    expect(placement).toBeDefined();
    expect(EVACUATION_DAY_M24.packs).toContain('set-06-new-york');
  });

  it('floats on the water: waterline at the water level, hull inside the harbour basin', () => {
    expect(placement!.y).toBe(EVACUATION_DAY_M24.water!.level);
    // the gundeck is 34 m: its bow and stern ends are in the water polygon
    const half = 17;
    for (const sign of [-1, 1]) {
      const bx = placement!.x + sign * half * Math.cos(placement!.rotY);
      const bz = placement!.z - sign * half * Math.sin(placement!.rotY);
      expect(insidePolygon({ x: bx, z: bz }, harbour)).toBe(true);
    }
  });

  it('lies clear of the quay deck and clear of the gangway zone', () => {
    const quay = EVACUATION_DAY_M24.landmarks.find((l) => l.id === 'ny_quay')!;
    // the deck: model box c [11, -0.1, 0] h [11, 0.15, 2.7], turned by pi at the quay origin
    const deck = { x0: quay.x - 22, x1: quay.x, z0: quay.z - 2.7, z1: quay.z + 2.7 };
    const kit = parseShipKit(
      {
        assets: {
          [TRANSPORT_ID]: {
            glb: 'x',
            bbox: { min: [-19.5, -2.3, -9.5], max: [30, 29.7, 9.5] },
            colliders: [{ c: [0, 0.66, 0], h: [15.4, 2.97, 4.515], rotY: 0 }],
          },
        },
      },
      TRANSPORT_ID,
    )!;
    const boxes = shipColliders(
      kit,
      placement!.x,
      placement!.y ?? 0,
      placement!.z,
      placement!.rotY,
    );
    for (const b of boxes) {
      // axis-aligned at rotY 0 or pi
      const x0 = b.x - b.hx;
      const x1 = b.x + b.hx;
      const z0 = b.z - b.hz;
      const z1 = b.z + b.hz;
      const overlap = x0 < deck.x1 && x1 > deck.x0 && z0 < deck.z1 && z1 > deck.z0;
      expect(overlap).toBe(false);
      // at least a metre of water between hull and deck edge
      const gap = Math.max(deck.z0 - z1, z0 - deck.z1);
      expect(gap).toBeGreaterThan(0.9);
    }
  });
});

describe('M2 anchorage fleet (L-38)', () => {
  it('has transports riding on the river, clear of the berths the script uses', async () => {
    const { BELOW_DECK_ANCHORAGE, VESSELS, SEA_LEVEL } =
      await import('../../src/level/layouts/below-deck-m2');
    const fleet = BELOW_DECK_ANCHORAGE.ships ?? [];
    expect(fleet.length).toBeGreaterThanOrEqual(3);
    expect(BELOW_DECK_ANCHORAGE.packs).toContain('set-06-new-york');
    const river = BELOW_DECK_ANCHORAGE.basins![0]!.polygon;
    for (const s of fleet) {
      expect(s.id).toBe(TRANSPORT_ID);
      expect(s.y).toBe(SEA_LEVEL);
      expect(insidePolygon({ x: s.x, z: s.z }, river)).toBe(true);
      // the near vessels carry the script's people; a fleet ship is 60 m or more from each
      for (const v of VESSELS) expect(Math.hypot(s.x - v.x, s.z - v.z)).toBeGreaterThan(60);
    }
  });
});
