/**
 * L-46: the campaign map's model and geography (ADR 0014, Polish). Pure: placement, spacing, state,
 * keys. The map in a browser (focus, click, Play) is tests/e2e/mission-map.spec.ts.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FRAME,
  LAND,
  MAP_HEIGHT,
  MAP_WIDTH,
  RIVERS,
  WATER,
  pathOf,
  project,
} from '../../src/ui/menu/map-geo';
import {
  PIN_RADIUS,
  SITES,
  actEntry,
  buildMapPins,
  initialSelection,
  neighbourOrder,
} from '../../src/ui/menu/map-model';
import * as released from '../../src/missions/data';
import type { MissionDef } from '../../src/missions/schema';
import { OUTLINE } from '../../src/ui/menu/outline';
import {
  buildSelectModel,
  catalogById,
  type CatalogInfo,
  type ProgressSnapshot,
} from '../../src/ui/menu/select-model';

const info = (id: string, title: string): CatalogInfo => ({
  id,
  title,
  dateLabel: 'a date',
  place: 'a place',
  roleTitle: 'a role',
  outcomeCount: 5,
});
const SLICE = catalogById([
  info('a4-midnight-ride', 'The Midnight Ride'),
  info('a4-lexington-green', 'The Green'),
  info('a4-north-bridge', 'The Bridge and the Road Back'),
]);
const model = (progress?: ProgressSnapshot) => buildSelectModel(OUTLINE, SLICE, progress);

describe('map geography', () => {
  it('draws in a frame of about 1000 by 936 units', () => {
    expect(MAP_WIDTH).toBeGreaterThan(950);
    expect(MAP_WIDTH).toBeLessThan(1050);
    expect(MAP_HEIGHT).toBe(936);
    expect(project([FRAME.west, FRAME.north])).toEqual({ x: 0, y: 0 });
    const far = project([FRAME.east, FRAME.south]);
    expect(Math.round(far.x)).toBe(MAP_WIDTH);
    expect(Math.round(far.y)).toBe(MAP_HEIGHT);
  });

  it('turns every outline into a closed or open SVG path of finite numbers', () => {
    const shapes = [LAND, ...WATER, ...RIVERS.map((r) => r.line)];
    for (const [i, pts] of shapes.entries()) {
      const d = pathOf(pts, i < 1 + WATER.length);
      expect(d.startsWith('M'), String(i)).toBe(true);
      expect(d).not.toMatch(/NaN|Infinity/);
    }
    expect(pathOf(LAND, true).endsWith('Z')).toBe(true);
    expect(pathOf(RIVERS[0]!.line, false).endsWith('Z')).toBe(false);
  });
});

describe('map sites', () => {
  it('place every one of the 24 outline missions, and nothing else', () => {
    expect(Object.keys(SITES).sort()).toEqual(OUTLINE.map((m) => m.id).sort());
  });

  it('keep each pin wholly inside the frame, and each true spot inside it', () => {
    for (const p of buildMapPins(model())) {
      expect(p.pin.x, p.id).toBeGreaterThanOrEqual(PIN_RADIUS);
      expect(p.pin.x, p.id).toBeLessThanOrEqual(MAP_WIDTH - PIN_RADIUS);
      expect(p.pin.y, p.id).toBeGreaterThanOrEqual(PIN_RADIUS);
      expect(p.pin.y, p.id).toBeLessThanOrEqual(MAP_HEIGHT - PIN_RADIUS);
      expect(p.spot.x).toBeGreaterThan(0);
      expect(p.spot.x).toBeLessThan(MAP_WIDTH);
      expect(p.spot.y).toBeGreaterThan(0);
      expect(p.spot.y).toBeLessThan(MAP_HEIGHT);
    }
  });

  it('never let two pins touch, so each stays its own click target', () => {
    const pins = buildMapPins(model());
    for (let i = 0; i < pins.length; i++) {
      for (let j = i + 1; j < pins.length; j++) {
        const a = pins[i]!;
        const b = pins[j]!;
        const gap = Math.hypot(a.pin.x - b.pin.x, a.pin.y - b.pin.y);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(PIN_RADIUS * 2 + 4);
      }
    }
  });

  it('fan a crowded spot out with a leader line that stays short', () => {
    const pins = buildMapPins(model());
    const led = pins.filter((p) => p.led);
    // Boston holds seven missions, so at least those are led.
    expect(led.length).toBeGreaterThanOrEqual(7);
    for (const p of led) {
      expect(Math.hypot(p.pin.x - p.spot.x, p.pin.y - p.spot.y), p.id).toBeLessThan(220);
    }
    for (const p of pins.filter((q) => !q.led)) expect(p.pin).toEqual(p.spot);
  });

  it('gives the percentages a button needs to sit over the drawing', () => {
    for (const p of buildMapPins(model())) {
      expect(p.leftPct).toBeCloseTo((p.pin.x / MAP_WIDTH) * 100, 1);
      expect(p.topPct).toBeCloseTo((p.pin.y / MAP_HEIGHT) * 100, 1);
    }
  });
});

describe('map positions come from the mission data', () => {
  const data = new Map(
    Object.values(released)
      .filter((v): v is MissionDef => typeof v === 'object' && v !== null && 'objectives' in v)
      .map((d) => [d.id, d]),
  );
  // Belfast Lough is outside the frame (M2 sits at its landing). The other three have no
  // coordinates in the data.
  const OWN_SPOT = ['a1-below-deck', 'a4-night-crossing', 'a5-bemis-heights', 'a5-monmouth'];

  it('has data for all 24', () => {
    expect([...data.keys()].sort()).toEqual(OUTLINE.map((m) => m.id).sort());
  });

  it('puts every other mission on its own place.lat and place.lon', () => {
    for (const [id, d] of data) {
      if (OWN_SPOT.includes(id)) continue;
      expect(SITES[id]!.at, id).toEqual([d.place.lon, d.place.lat]);
    }
  });

  it('keeps the exception list honest', () => {
    for (const id of OWN_SPOT.slice(1)) expect(data.get(id)!.place.lat, id).toBeUndefined();
    expect(data.get('a1-below-deck')!.place.lon!).toBeGreaterThan(FRAME.east);
  });
});

describe('acts on the map', () => {
  it('picks the mission to play next in its act, else the first of the act', () => {
    expect(actEntry(model(), 4)).toBe('a4-midnight-ride');
    expect(actEntry(model(), 1)).toBe('a1-the-walk');
    expect(actEntry(model(), 6)).toBe('a6-camden');
    const passed = model({
      missions: { 'a4-midnight-ride': { completed: true, outcomesDiscovered: ['p'] } },
    });
    expect(actEntry(passed, 4)).toBe('a4-lexington-green');
  });

  it('says the best grade of a finished mission', () => {
    const pins = buildMapPins(
      model({
        missions: {
          'a4-midnight-ride': { completed: true, outcomesDiscovered: ['p'], bestGrade: 'A' },
        },
      }),
    );
    expect(pins.find((p) => p.order === 10)!.label).toMatch(/finished, best grade A$/);
  });
});

describe('map pins follow the select model', () => {
  it('slice build: M10 open, M11 and M12 locked, the other 21 In production', () => {
    const pins = buildMapPins(model());
    expect(pins).toHaveLength(24);
    const state = (order: number) => pins.find((p) => p.order === order)!.state;
    expect(state(10)).toBe('available');
    expect(state(11)).toBe('locked');
    expect(state(12)).toBe('locked');
    expect(pins.filter((p) => p.state === 'in-production')).toHaveLength(21);
  });

  it('finishing M10 opens M11 and marks M10 finished', () => {
    const pins = buildMapPins(
      model({ missions: { 'a4-midnight-ride': { completed: true, outcomesDiscovered: ['p'] } } }),
    );
    const state = (order: number) => pins.find((p) => p.order === order)!.state;
    expect(state(10)).toBe('finished');
    expect(state(11)).toBe('available');
  });

  it('labels each pin with number, title, place and state in words', () => {
    const pins = buildMapPins(model());
    const m10 = pins.find((p) => p.order === 10)!;
    expect(m10.label).toBe('Mission 10, The Midnight Ride, a place, open');
    expect(pins.find((p) => p.order === 11)!.label).toMatch(/locked$/);
    expect(pins.find((p) => p.order === 1)!.label).toMatch(/in production$/);
    for (const p of pins) expect(p.label).toContain(`Mission ${p.order},`);
  });

  it('opens on the mission Continue would start', () => {
    expect(initialSelection(model())).toBe('a4-midnight-ride');
    const none = buildSelectModel(OUTLINE, catalogById([]));
    expect(initialSelection(none)).toBe('a1-the-walk');
  });
});

describe('arrow keys on the map', () => {
  it('go back and forward in campaign order and stop at the ends', () => {
    expect(neighbourOrder(10, 'ArrowRight', 24)).toBe(11);
    expect(neighbourOrder(10, 'ArrowDown', 24)).toBe(11);
    expect(neighbourOrder(10, 'ArrowLeft', 24)).toBe(9);
    expect(neighbourOrder(10, 'ArrowUp', 24)).toBe(9);
    expect(neighbourOrder(1, 'ArrowLeft', 24)).toBe(1);
    expect(neighbourOrder(24, 'ArrowRight', 24)).toBe(24);
    expect(neighbourOrder(10, 'Home', 24)).toBe(1);
    expect(neighbourOrder(10, 'End', 24)).toBe(24);
  });
});

describe('map files stay cheap', () => {
  const css = readFileSync('src/ui/menu/map.css', 'utf8');

  it('use no image, no animation and no transition', () => {
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/animation|transition|@keyframes/);
  });

  it('keep the map chunk small', () => {
    expect(readFileSync('src/ui/menu/map-geo.ts', 'utf8').length).toBeLessThan(9_000);
    expect(readFileSync('src/ui/menu/map-view.ts', 'utf8').length).toBeLessThan(18_000);
  });

  it('are loaded on demand: the select imports the map only when the view is opened', () => {
    const select = readFileSync('src/ui/menu/select-view.ts', 'utf8');
    expect(select).toContain("import('./map-view')");
    expect(select).not.toMatch(/^import (?!type )[^;]*'\.\/map[^']*';/m);
    // The header switch is on the screen before the map arrives, so its style is the menu's.
    expect(readFileSync('src/ui/menu/menu.css', 'utf8')).toContain('.arc-sel__view');
  });
});
