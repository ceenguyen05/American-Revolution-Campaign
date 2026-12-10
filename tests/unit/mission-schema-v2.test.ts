import { describe, expect, it } from 'vitest';
import { collectScript, validateMission, zoneWatchList } from '../../src/missions/validate';
import { parseBehavior, type MissionDef } from '../../src/missions/schema';
import { captionDurationMs, MIN_CAPTION_MS } from '../../src/missions/captions';
import { sampleMission } from './fixtures/sample-mission';

const messages = (m: MissionDef, reg = {}) =>
  validateMission(m, reg).errors.map((e) => `${e.path}: ${e.message}`);

describe('schema v2: behaviors', () => {
  it('parses name and name:arg', () => {
    expect(parseBehavior('idle')).toEqual({ name: 'idle' });
    expect(parseBehavior('patrol:p-road')).toEqual({ name: 'patrol', arg: 'p-road' });
  });

  it('rejects unknown names, missing args, extra args and dangling args', () => {
    const m = sampleMission();
    m.actors[0]!.behavior = 'dance';
    m.groups[0]!.behavior = 'patrol';
    m.triggers[0]!.do.push(
      { do: 'setBehavior', target: 'friend', behavior: 'idle:z-road' },
      { do: 'setBehavior', target: 'g-patrol', behavior: 'guard:nowhere' },
    );
    const errs = messages(m);
    expect(errs).toContain('actors[0].behavior: unknown behavior "dance"');
    expect(errs).toContain('groups[0].behavior: behavior "patrol" needs an argument (path)');
    expect(errs).toContain('triggers[0].do[1].behavior: behavior "idle" takes no argument');
    expect(errs).toContain('triggers[0].do[2].behavior: behavior "guard": unknown zone "nowhere"');
  });

  it('resolves place, target and optional-zone args', () => {
    const m = sampleMission();
    m.triggers[0]!.do.push(
      { do: 'setBehavior', target: 'friend', behavior: 'goto:m-road' },
      { do: 'setBehavior', target: 'friend', behavior: 'follow:player' },
      { do: 'setBehavior', target: 'g-patrol', behavior: 'skirmish' },
    );
    expect(messages(m)).toEqual([]);
  });
});

describe('schema v2: paths, environment, registries', () => {
  it('checks paths', () => {
    const m = sampleMission();
    m.map.paths.push({ id: 'p-short', points: [{ x: 0, y: 0, z: 0 }] });
    m.map.paths.push({ id: 'p-road', points: [] });
    const errs = messages(m);
    expect(errs).toContain('map.paths[1]: a path needs at least 2 points');
    expect(errs).toContain('map.paths[2]: duplicate id "p-road"');
  });

  it('checks setEnvironment', () => {
    const m = sampleMission();
    m.triggers[0]!.do.push(
      { do: 'setEnvironment', transitionSeconds: 10 },
      { do: 'setEnvironment', hour: 25, transitionSeconds: -1 },
      { do: 'setEnvironment', weather: 'clear', hour: 6, transitionSeconds: 120 },
    );
    const errs = messages(m);
    expect(errs).toContain('triggers[0].do[1]: setEnvironment needs weather or hour');
    expect(errs).toContain('triggers[0].do[2]: hour must be 0–24');
    expect(errs).toContain('triggers[0].do[2]: transitionSeconds must be ≥ 0');
    expect(errs.filter((e) => e.startsWith('triggers[0].do[3]'))).toEqual([]);
  });

  it('checks ids against registries only when a list is given', () => {
    const m = sampleMission();
    m.groups[0]!.loadout = ['musket-brown-bess'];
    expect(messages(m)).toEqual([]);
    const errs = messages(m, {
      characters: ['civilian-m-01'],
      outfits: ['militia-1775'],
      items: [],
      mounts: ['horse-bay'],
    });
    expect(errs).toContain('groups[0].character: unknown character "regular-officer-mounted"');
    expect(errs).toContain('role.outfit: unknown outfit "civilian-1775"');
    expect(errs).toContain('groups[0].loadout[0]: unknown item "musket-brown-bess"');
    expect(errs.some((e) => e.startsWith('role.mount'))).toBe(false);
    expect(errs.some((e) => e.startsWith('actors[0].character'))).toBe(false);
  });
});

describe('schema v2: helpers', () => {
  it('builds the zone watch list (player default, actors, groups)', () => {
    const m = sampleMission();
    m.triggers.push({
      id: 'tr-watch',
      when: { kind: 'any', of: [{ kind: 'inZone', zone: 'z-road', who: 'g-patrol' }] },
      do: [],
    });
    const w = zoneWatchList(m);
    expect([...(w.get('z-road') ?? [])].sort()).toEqual(['g-patrol', 'player']);
    expect([...(w.get('z-town') ?? [])]).toEqual(['player']);
  });

  it('collects nested conditions with paths', () => {
    const { conditions, actions } = collectScript(sampleMission());
    expect(conditions.some(([, p]) => p === 'objectives[0].completeWhen')).toBe(true);
    expect(actions.some(([a]) => a.do === 'endMission')).toBe(true);
  });

  it('times captions from text and caption speed', () => {
    expect(captionDurationMs({ speaker: 'player', text: 'Go.' })).toBe(MIN_CAPTION_MS);
    const line = { speaker: 'player', text: 'x'.repeat(50) };
    expect(captionDurationMs(line)).toBe(3600);
    expect(captionDurationMs(line, 0.5)).toBe(7200);
    expect(captionDurationMs(line, 0)).toBe(3600);
    expect(captionDurationMs({ ...line, durationMs: 2000 }, 0.5)).toBe(2000);
  });
});
