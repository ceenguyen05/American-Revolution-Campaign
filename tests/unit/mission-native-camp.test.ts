/**
 * E-18: a camp for Native actors, groups and roles (ADR 0020 decision 10) and the caption
 * listener `CaptionLine.to` (ADR 0023 decision 2). Validator checks (old data unchanged, new
 * fields valid and invalid) and NPC friend and foe with a Native group allied, an enemy,
 * neutral or with no camp, including the Oriskany split and a role switch.
 */
import { describe, expect, it } from 'vitest';
import { enemies, fightingSide } from '../../src/gameplay/npc/npc-combat-tuning';
import { hostile } from '../../src/gameplay/npc/npc-tuning';
import { NpcSystem } from '../../src/gameplay/npc/npc-system';
import { NpcWorld, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { SpeechCore } from '../../src/gameplay/speech/speech-core';
import { M10, M11, M12 } from '../../src/missions/data';
import {
  NATIVE_CAMPS,
  type CaptionLine,
  type GroupDef,
  type MissionDef,
  type NativeCamp,
} from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

function cues(over: Partial<PlayerCues> = {}): PlayerCues {
  return { x: 0, y: 0, z: -500, speed: 0, crouched: false, seat: null, active: true, ...over };
}

function run(w: NpcWorld, seconds: number, p: PlayerCues = cues()): NpcEvent[] {
  const out: NpcEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) out.push(...w.step(DT, p));
  return out;
}

function group(over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'side'>): GroupDef {
  const crown = over.side === 'british';
  return {
    unit: 'Test',
    character: crown ? 'redcoat-line-infantry' : 'militia-man',
    loadout: crown ? ['brown-bess-long'] : ['militia-musket'],
    count: 6,
    formation: 'line',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 270 },
    behavior: 'line-hold',
    ...over,
  };
}

/** A Native group of `count` with musket and camp (or none). */
function native(id: string, camp: NativeCamp | undefined, over: Partial<GroupDef> = {}): GroupDef {
  return group({
    id,
    side: 'native',
    character: 'militia-man',
    loadout: ['militia-musket'],
    ...(camp ? { camp } : {}),
    ...over,
  });
}

function fight(groups: GroupDef[], edit: (m: MissionDef) => void = () => undefined): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.id = 'camp-test';
  m.environment = { startHour: 12, weather: 'clear', season: 'summer' };
  m.actors = [];
  m.groups = groups;
  edit(m);
  return m;
}

const at = (x: number): GroupDef['spawn'] => ({ position: { x, y: 0, z: 0 }, headingDeg: 270 });

/** Shots fired by group `by` in `seconds` of live fire. */
function shotsBy(m: MissionDef, by: string, seconds = 8, p: PlayerCues = cues()): number {
  const w = new NpcWorld(m);
  w.setAlertness(3);
  return run(w, seconds, p).filter((e) => e.type === 'fired' && e.by === by).length;
}

const paths = (issues: Array<{ path: string }>) => issues.map((i) => i.path);

describe('validator: Native camp', () => {
  it('the shipped missions validate as before (no camp, no listener, no new issues)', () => {
    for (const m of [M10, M11, M12]) {
      const r = validateMission(m);
      expect(r.errors).toEqual([]);
      expect(r.warnings.filter((w) => /camp|listener/.test(w.message))).toEqual([]);
    }
  });

  it('accepts every camp on a Native group, actor and role', () => {
    for (const camp of NATIVE_CAMPS) {
      const m = fight([native('g-n', camp)], (d) => {
        d.actors.push({
          id: 'scout',
          name: 'A scout',
          character: 'militia-man',
          side: 'native',
          camp,
          spawn: { position: { x: 4, y: 0, z: 4 } },
          behavior: 'idle',
        });
        d.role = { ...d.role, side: 'native', camp };
      });
      const r = validateMission(m);
      expect(r.errors.filter((e) => e.path.endsWith('.camp'))).toEqual([]);
      expect(r.warnings.filter((w) => /camp/.test(w.message))).toEqual([]);
    }
  });

  it('rejects an unknown camp, and a camp on a side that is not native', () => {
    const m = fight([
      native('g-n', 'crown'),
      group({ id: 'g-b', side: 'british', camp: 'crown' }),
      native('g-x', 'tory' as NativeCamp),
    ]);
    m.role = { ...m.role, camp: 'against-crown' };
    const r = validateMission(m);
    expect(paths(r.errors)).toEqual(
      expect.arrayContaining(['groups[1].camp', 'groups[2].camp', 'role.camp']),
    );
    expect(paths(r.errors)).not.toContain('groups[0].camp');
    expect(r.errors.find((e) => e.path === 'groups[2].camp')?.message).toMatch(/unknown camp/);
  });

  it('checks a segment role camp too', () => {
    const m = fight([], (d) => {
      d.segments = [
        {
          id: 'seg-scout',
          role: { ...d.role, side: 'patriot', camp: 'crown' },
          card: { date: d.date, place: d.place },
          spawn: { position: { x: 0, y: 0, z: 0 } },
        },
      ];
    });
    expect(paths(validateMission(m).errors)).toContain('segments[0].role.camp');
  });

  it('warns for a Native fighter with no camp (behaviour or a setBehavior), not for others', () => {
    const m = fight([
      native('g-fights', undefined),
      native('g-calm', undefined, { behavior: 'idle' }),
      native('g-later', undefined, { behavior: 'idle' }),
      native('g-camped', 'crown'),
      native('g-neutral', 'neutral'),
    ]);
    m.triggers.push({
      id: 't-later',
      when: { kind: 'elapsed', seconds: 5 } as never,
      do: [{ do: 'setBehavior', target: 'g-later', behavior: 'ambush-from-cover:z-road' }],
    } as never);
    const warned = validateMission(m).warnings.filter((w) => /no camp/.test(w.message));
    expect(paths(warned).sort()).toEqual(['groups[0]', 'groups[2]']);
    expect(warned[0]!.message).toMatch(/line-hold/);
  });
});

describe('validator: CaptionLine.to', () => {
  function withLine(line: Partial<CaptionLine>): MissionDef {
    const m = sampleMission();
    m.dialogue['d-to'] = [{ speaker: 'friend', text: 'Go now.', ...line }];
    return m;
  }
  const toIssues = (m: MissionDef) => {
    const r = validateMission(m);
    return {
      errors: r.errors.filter((e) => e.path.endsWith('.to')),
      warnings: r.warnings.filter((e) => e.path.endsWith('.to')),
    };
  };

  it('accepts an actor id or player, and a line without it', () => {
    expect(toIssues(withLine({}))).toEqual({ errors: [], warnings: [] });
    expect(toIssues(withLine({ to: 'player' }))).toEqual({ errors: [], warnings: [] });
    expect(toIssues(withLine({ speaker: 'player', to: 'friend' }))).toEqual({
      errors: [],
      warnings: [],
    });
  });

  it('rejects an unknown listener, narrator and a group id', () => {
    for (const to of ['nobody', 'narrator', 'g-patrol']) {
      const { errors } = toIssues(withLine({ to }));
      expect(paths(errors)).toEqual(['dialogue.d-to[0].to']);
      expect(errors[0]!.message).toMatch(/unknown listener/);
    }
  });

  it('warns when the speaker is the listener', () => {
    const { errors, warnings } = toIssues(withLine({ to: 'friend' }));
    expect(errors).toEqual([]);
    expect(paths(warnings)).toEqual(['dialogue.d-to[0].to']);
  });

  it('speech reads the listener from the typed field', () => {
    const core = new SpeechCore();
    const friend = core.addFace('friend');
    const sergeant = core.addFace('sergeant');
    for (const f of [friend, sergeant]) {
      f.inputs.live = true;
      f.inputs.playerDistance = 20;
    }
    // A caption line straight from mission data, through the caption feed's line type.
    const line: CaptionLine = { speaker: 'friend', text: 'Go now.', to: 'sergeant' };
    core.feed = () => [{ key: 'c1:0', line, elapsedMs: 100, durationMs: 1500 }];
    core.step(16.7);
    expect(friend.gaze).toEqual({ kind: 'listener', id: 'sergeant' });
    expect(sergeant.gaze).toEqual({ kind: 'speaker', id: 'friend' });
  });
});

describe('fighting side', () => {
  it('maps a Native camp to a side; other sides and no camp are unchanged', () => {
    expect(fightingSide('native', 'crown')).toBe('british');
    expect(fightingSide('native', 'against-crown')).toBe('patriot');
    expect(fightingSide('native', 'neutral')).toBe('neutral');
    expect(fightingSide('native', undefined)).toBe('native');
    expect(fightingSide('british', undefined)).toBe('british');
    expect(fightingSide('patriot', 'crown')).toBe('patriot');
  });

  it('friend and foe from fighting sides (Oriskany: Oneida against Seneca and Mohawk)', () => {
    const oneida = fightingSide('native', 'against-crown');
    const seneca = fightingSide('native', 'crown');
    expect(enemies(oneida, seneca)).toBe(true);
    expect(enemies(oneida, 'loyalist')).toBe(true);
    expect(enemies(oneida, 'patriot')).toBe(false);
    expect(enemies(seneca, 'patriot')).toBe(true);
    expect(enemies(seneca, 'british')).toBe(false);
    // Act II: Native allies of the French against the British; Edge Hill on its own account.
    expect(enemies(oneida, 'british')).toBe(true);
    expect(enemies('french', seneca)).toBe(true);
    for (const s of ['neutral', 'native'] as const) {
      expect(enemies('british', s)).toBe(false);
      expect(enemies(s, 'patriot')).toBe(false);
      expect(hostile(s, 'patriot')).toBe(false);
    }
    expect(hostile(seneca, 'patriot')).toBe(true);
    expect(hostile(oneida, 'british')).toBe(true);
  });
});

describe('NPC targeting with Native camps', () => {
  /** `shooter` line at x 0; `mark` single man at x -40. Shots by the shooter. */
  const duel = (shooter: GroupDef, mark: GroupDef) =>
    shotsBy(fight([shooter, { ...mark, count: 1, behavior: 'idle', spawn: at(-40) }]), shooter.id);

  it('a Native group allied to the Crown fires on patriots and is fired on by them', () => {
    expect(
      duel(native('g-mohawk', 'crown'), group({ id: 'g-m', side: 'patriot' })),
    ).toBeGreaterThan(0);
    expect(
      duel(group({ id: 'g-m', side: 'patriot' }), native('g-mohawk', 'crown')),
    ).toBeGreaterThan(0);
    expect(duel(native('g-mohawk', 'crown'), group({ id: 'g-r', side: 'british' }))).toBe(0);
  });

  it('a Native group against the Crown fires on the British, not on patriots', () => {
    expect(
      duel(native('g-oneida', 'against-crown'), group({ id: 'g-r', side: 'british' })),
    ).toBeGreaterThan(0);
    expect(
      duel(group({ id: 'g-r', side: 'british' }), native('g-oneida', 'against-crown')),
    ).toBeGreaterThan(0);
    expect(duel(native('g-oneida', 'against-crown'), group({ id: 'g-m', side: 'patriot' }))).toBe(
      0,
    );
  });

  it('Oriskany: Oneida and Seneca fight each other', () => {
    expect(duel(native('g-oneida', 'against-crown'), native('g-seneca', 'crown'))).toBeGreaterThan(
      0,
    );
    expect(duel(native('g-seneca', 'crown'), native('g-oneida', 'against-crown'))).toBeGreaterThan(
      0,
    );
  });

  it("a neutral Native group and one with no camp are nobody's target and fire at nobody", () => {
    for (const camp of ['neutral', undefined] as const) {
      expect(duel(group({ id: 'g-r', side: 'british' }), native('g-n', camp))).toBe(0);
      expect(duel(group({ id: 'g-m', side: 'patriot' }), native('g-n', camp))).toBe(0);
      expect(duel(native('g-n', camp), group({ id: 'g-r', side: 'british' }))).toBe(0);
      expect(duel(native('g-n', camp), group({ id: 'g-m', side: 'patriot' }))).toBe(0);
    }
  });

  it('a Crown-camp Native group fires on a patriot player; a neutral one does not', () => {
    const near = cues({ x: -40, z: 0 });
    expect(shotsBy(fight([native('g-n', 'crown')]), 'g-n', 8, near)).toBeGreaterThan(0);
    expect(shotsBy(fight([native('g-n', 'neutral')]), 'g-n', 8, near)).toBe(0);
    expect(shotsBy(fight([native('g-n', undefined)]), 'g-n', 8, near)).toBe(0);
  });

  it('a Native player role fights as its camp; a role switch changes it', () => {
    const near = cues({ x: -40, z: 0 });
    const redcoats = () => [group({ id: 'g-r', side: 'british' })];
    const role = (camp?: NativeCamp) => (d: MissionDef) => {
      d.role = { ...d.role, side: 'native', ...(camp ? { camp } : {}) };
    };
    expect(shotsBy(fight(redcoats(), role('against-crown')), 'g-r', 8, near)).toBeGreaterThan(0);
    expect(shotsBy(fight(redcoats(), role()), 'g-r', 8, near)).toBe(0);
    const w = new NpcWorld(fight(redcoats(), role()));
    expect(w.playerSide).toBe('native');
    w.setRole({ side: 'native', camp: 'against-crown' });
    expect(w.playerSide).toBe('patriot');
    w.setAlertness(3);
    expect(run(w, 8, near).some((e) => e.type === 'fired' && e.by === 'g-r')).toBe(true);
    // The fighting side is saved and restored with the world.
    const save = w.capture();
    const back = new NpcWorld(fight(redcoats(), role()));
    back.restore(save);
    expect(back.playerSide).toBe('patriot');
  });

  it('keeps the data side for colour and troop class; the state view shows the camps', () => {
    const s = new NpcSystem(fight([native('g-oneida', 'against-crown'), native('g-x', undefined)]));
    const a = s.world.agents.find((x) => x.group === 'g-oneida')!;
    expect(a.side).toBe('native');
    expect(a.fights).toBe('patriot');
    expect(a.troop).toBe('militia');
    expect(s.agentView(a).fights).toBe('patriot');
    const view = (s as unknown as { view_(): { camps: Record<string, string> } }).view_();
    expect(view.camps).toEqual({ 'g-oneida': 'patriot', 'g-x': 'native' });
  });
});
