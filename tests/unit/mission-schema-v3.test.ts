import { describe, expect, it } from 'vitest';
import { validateMission } from '../../src/missions/validate';
import { MAIN_ROLE, type MissionDef, type StageDef } from '../../src/missions/schema';
import { BEHAVIORS_V1 } from '../../src/missions/registries';
import { sampleMission } from './fixtures/sample-mission';

const messages = (m: MissionDef) => validateMission(m).errors.map((e) => `${e.path}: ${e.message}`);
const warnings = (m: MissionDef) =>
  validateMission(m).warnings.map((e) => `${e.path}: ${e.message}`);

function lexingtonStage(): StageDef {
  return {
    id: 'lexington',
    map: {
      pack: 'set-lexington',
      terrain: 'lexington-green',
      sizeMeters: [1000, 910],
      spawn: { position: { x: 0, y: 0, z: 0 } },
      zones: [{ id: 'z-green', shape: 'circle', center: { x: 10, y: 0, z: 10 }, radius: 30 }],
      markers: [{ id: 'm-green', label: 'Lexington Green', at: 'z-green' }],
      paths: [],
    },
    card: {
      date: { start: '1775-04-19', label: 'April 19, 1775' },
      place: { name: 'Lexington', region: 'Massachusetts' },
    },
    environment: { startHour: 0.5 },
  };
}

describe('schema v3: stages', () => {
  it('accepts a second stage entered by an action, with ids shared across stages', () => {
    const m = sampleMission();
    m.stages = [lexingtonStage()];
    m.triggers[0]!.do.push({ do: 'enterStage', stage: 'lexington' });
    m.actors.push({
      id: 'clarke',
      name: 'Jonas Clarke',
      character: 'civilian-m',
      side: 'patriot',
      spawn: { position: { x: 5, y: 0, z: 5 } },
      behavior: 'goto:m-green',
      stage: 'lexington',
    });
    expect(messages(m)).toEqual([]);
  });

  it('rejects a never-entered stage, an unknown stage, a third map and duplicate zone ids', () => {
    const m = sampleMission();
    const second = lexingtonStage();
    second.id = 'extra';
    second.map.zones[0]!.id = m.map.zones[0]!.id;
    m.stages = [lexingtonStage(), second];
    m.triggers[0]!.do.push({ do: 'enterStage', stage: 'nowhere' });
    const errs = messages(m);
    expect(errs).toContain('stages: at most one extra stage (two maps per mission)');
    expect(errs).toContain('stages[0]: stage "lexington" is never entered');
    expect(errs).toContain(
      'triggers[0].do[' + (m.triggers[0]!.do.length - 1) + ']: unknown stage "nowhere"',
    );
    expect(errs.some((e) => e.includes(`duplicate id "${m.map.zones[0]!.id}"`))).toBe(true);
  });

  it('checks actor spawns against their own stage map', () => {
    const m = sampleMission();
    const st = lexingtonStage();
    st.map.sizeMeters = [100, 100];
    m.stages = [st];
    m.triggers[0]!.do.push({ do: 'enterStage', stage: 'lexington' });
    m.actors[0]!.stage = 'lexington';
    m.actors[0]!.spawn.position = { x: 400, y: 0, z: 0 };
    expect(warnings(m)).toContain('actors[0].spawn: outside the map');
  });

  it('exempts bounded stages from the lower size warning only', () => {
    const m = sampleMission();
    const st = lexingtonStage();
    st.map.sizeMeters = [60, 20];
    m.stages = [st];
    m.triggers[0]!.do.push({ do: 'enterStage', stage: 'lexington' });
    expect(warnings(m).some((w) => w.startsWith('stages[0].map.sizeMeters'))).toBe(true);
    st.map.bounded = true;
    expect(warnings(m).some((w) => w.startsWith('stages[0].map.sizeMeters'))).toBe(false);
    st.map.sizeMeters = [2000, 2000];
    expect(warnings(m).some((w) => w.startsWith('stages[0].map.sizeMeters'))).toBe(true);
  });
});

describe('schema v3: role segments', () => {
  function withSegment(): MissionDef {
    const m = sampleMission();
    m.segments = [
      {
        id: 'seg-petitioner',
        role: {
          title: 'A free Black Bostonian',
          sex: 'male',
          side: 'civilian',
          outfit: 'm1-civilian',
          loadout: [],
        },
        card: {
          date: { start: '1773-04-20', label: 'April 20, 1773' },
          place: { name: 'Boston', region: 'Massachusetts' },
        },
        spawn: { position: { x: 0, y: 0, z: 0 } },
      },
    ];
    m.triggers[0]!.do.push(
      { do: 'switchRole', segment: 'seg-petitioner' },
      { do: 'switchRole', segment: MAIN_ROLE },
    );
    return m;
  }

  it('accepts a segment that is started and returned from', () => {
    expect(messages(withSegment())).toEqual([]);
  });

  it('rejects unknown and unused segments and a bad card date', () => {
    const m = withSegment();
    m.triggers[0]!.do = m.triggers[0]!.do.filter((a) => a.do !== 'switchRole');
    m.triggers[0]!.do.push({ do: 'switchRole', segment: 'ghost' });
    m.segments![0]!.card.date.start = '1773-13-40';
    const errs = messages(m);
    expect(errs).toContain('segments[0]: segment "seg-petitioner" is never started');
    expect(errs.some((e) => e.endsWith('unknown segment "ghost"'))).toBe(true);
    expect(errs).toContain('segments[0].card.date.start: "1773-13-40" is not yyyy-mm-dd');
  });

  it('lints segment titles and cards as player-visible prose', () => {
    const m = withSegment();
    m.segments![0]!.role.title = 'A bustling dockhand';
    expect(messages(m)).toContain('segments[0].role.title: banned phrase "bustling"');
  });
});

describe('schema v3: behaviors from R-09', () => {
  it('registers the four tactical behaviors with their argument kinds', () => {
    expect(BEHAVIORS_V1['volley-by-subdivision']).toBe('none');
    expect(BEHAVIORS_V1['charge-bayonet']).toBe('place');
    expect(BEHAVIORS_V1['open-order-advance']).toBe('place');
    expect(BEHAVIORS_V1['ambush-from-cover']).toBe('zone');
  });
});

describe('schema v3: M11 additions (ADR 0012 S-15 to S-19)', () => {
  it('accepts playerFired, playSound, casualty, countsAsLoss and a mounted actor', () => {
    const m = sampleMission();
    m.actors[0]!.countsAsLoss = true;
    m.actors[0]!.mount = 'horse-bay';
    m.groups[0]!.countsAsLoss = false;
    m.triggers.push({
      id: 'tr-first-shot',
      when: { kind: 'not', of: { kind: 'playerFired' } },
      do: [
        { do: 'playSound', sound: 'shot-distant', at: 'z-road' },
        { do: 'playSound', sound: 'drum-cease' },
        { do: 'casualty', target: 'g-patrol', state: 'dead', count: 2 },
        { do: 'casualty', target: 'friend', state: 'wounded' },
      ],
    });
    expect(
      validateMission(m, { mounts: ['horse-bay'], sounds: ['shot-distant', 'drum-cease'] }).errors,
    ).toEqual([]);
  });

  it('rejects unknown sounds, places and targets and a bad casualty count', () => {
    const m = sampleMission();
    m.actors[0]!.mount = 'unicorn';
    m.triggers.push({
      id: 'tr-bad',
      when: { kind: 'playerFired' },
      do: [
        { do: 'playSound', sound: 'nope', at: 'z-nowhere' },
        { do: 'casualty', target: 'friend', state: 'dead', count: 2 },
        { do: 'casualty', target: 'g-patrol', state: 'dead', count: 0 },
        { do: 'casualty', target: 'ghost', state: 'dead' },
      ],
    });
    const errs = validateMission(m, { mounts: ['horse-bay'], sounds: ['shot-distant'] }).errors.map(
      (e) => e.message,
    );
    expect(errs).toEqual(
      expect.arrayContaining([
        'unknown mount "unicorn"',
        'unknown sound "nope"',
        'unknown marker or zone "z-nowhere"',
        'count applies to groups only',
        'count must be a positive integer',
        'unknown actor or group "ghost"',
      ]),
    );
  });
});

describe('schema v3: M11 data follow-ups (ADR 0012 S-49, S-52)', () => {
  it('accepts casualty asLoss on a death and timed cutscene cues', () => {
    const m = sampleMission();
    const length = m.cutscenes[0]!.shots.reduce((n, s) => n + s.seconds, 0);
    m.cutscenes[0]!.cues = [
      { at: 0, sound: 'bell' },
      { at: length - 0.5, sound: 'shot-distant' },
    ];
    m.triggers.push({
      id: 'tr-loss',
      when: { kind: 'playerFired' },
      do: [{ do: 'casualty', target: 'friend', state: 'dead', asLoss: true }],
    });
    expect(validateMission(m, { sounds: ['bell', 'shot-distant'] }).errors).toEqual([]);
  });

  it('rejects asLoss on a wound and cues outside the cutscene or not in the registry', () => {
    const m = sampleMission();
    const length = m.cutscenes[0]!.shots.reduce((n, s) => n + s.seconds, 0);
    m.cutscenes[0]!.cues = [
      { at: length, sound: 'bell' },
      { at: -1, sound: 'bell' },
      { at: 1, sound: 'nope' },
    ];
    m.triggers.push({
      id: 'tr-loss',
      when: { kind: 'playerFired' },
      do: [{ do: 'casualty', target: 'friend', state: 'wounded', asLoss: true }],
    });
    const errs = messages(m);
    expect(errs.filter((e) => e.includes('is outside the cutscene'))).toHaveLength(2);
    expect(validateMission(m, { sounds: ['bell'] }).errors.map((e) => e.message)).toEqual(
      expect.arrayContaining(['unknown sound "nope"', "asLoss needs state 'dead'"]),
    );
  });
});

describe('schema v3: M12 additions (ADR 0012 S-27, S-32)', () => {
  const card = {
    date: { start: '1775-04-19', label: 'About 2:30 in the afternoon' },
    place: { name: 'Lexington', region: 'Massachusetts' },
  };

  it('accepts ammoAtMost, role rounds and a mid-mission card', () => {
    const m = sampleMission();
    m.role.rounds = 17;
    m.triggers.push({
      id: 'tr-low',
      when: { kind: 'not', of: { kind: 'ammoAtMost', rounds: 9 } },
      do: [{ do: 'showCard', card, text: 'Percy halts the column.', seconds: 4 }],
    });
    expect(validateMission(m).errors).toEqual([]);
  });

  it('rejects bad rounds, a bad card date, card length and banned card text', () => {
    const m = sampleMission();
    m.role.rounds = -1;
    m.triggers.push({
      id: 'tr-bad-card',
      when: { kind: 'ammoAtMost', rounds: 1.5 },
      do: [
        {
          do: 'showCard',
          card: { ...card, date: { start: '1775-4-19', label: 'x' } },
          text: 'A rich tapestry of smoke.',
          seconds: 30,
        },
      ],
    });
    const errs = messages(m);
    expect(errs).toEqual(
      expect.arrayContaining([
        'role.rounds: must be a whole number ≥ 0',
        'triggers[1].when: rounds must be a whole number ≥ 0',
        'triggers[1].do[0].card.date.start: "1775-4-19" is not yyyy-mm-dd',
        'triggers[1].do[0]: card seconds must be > 0 and ≤ 10',
        'triggers[1].do[0].text: banned phrase "tapestry"',
      ]),
    );
  });
});
