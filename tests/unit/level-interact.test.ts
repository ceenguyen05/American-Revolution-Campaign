import { describe, expect, it } from 'vitest';
import { M10, M11, M12 } from '../../src/missions/data';
import {
  INTERACT_REACH,
  MOUNTED_INTERACT_REACH,
  interactIds,
  interactTargets,
  pickTarget,
  type InteractTarget,
} from '../../src/level/interact';

describe('interact targets of the slice missions', () => {
  it('M11 offers the company roll and the dropped musket, both markers', () => {
    expect(interactIds(M11).sort()).toEqual(['m-musket', 'm-roll']);
    const targets = interactTargets(M11);
    expect(targets.map((t) => [t.id, t.kind])).toEqual([
      ['m-roll', 'marker'],
      ['m-musket', 'marker'],
    ]);
    const roll = targets.find((t) => t.id === 'm-roll')!;
    expect([roll.x, roll.z]).toEqual([150, -60]);
  });

  it('every interact id in M10, M11 and M12 is a marker or an actor', () => {
    for (const def of [M10, M11, M12]) {
      const ids = new Set(interactTargets(def).map((t) => t.id));
      for (const id of interactIds(def)) expect(ids.has(id), `${def.id} ${id}`).toBe(true);
    }
  });

  it('uses the layout prompt for a marker', () => {
    const t = interactTargets(M11, (m) => (m === 'm-roll' ? 'Take the company roll' : undefined));
    expect(t.find((x) => x.id === 'm-roll')!.prompt).toBe('Take the company roll');
    expect(t.find((x) => x.id === 'm-musket')!.prompt).toBe('Use dropped musket');
  });
});

describe('pickTarget', () => {
  const t = (id: string, x: number, z: number): InteractTarget => ({
    id,
    kind: 'marker',
    x,
    z,
    prompt: id,
  });
  const at = (x: number, z: number) => (item: InteractTarget) =>
    item.x === x && item.z === z ? { x, z } : { x: item.x, z: item.z };

  it('needs the target in reach and ahead of the player', () => {
    const ahead = t('ahead', 0, -2); // north of the origin
    const behind = t('behind', 0, 2);
    const far = t('far', 0, -(INTERACT_REACH + 1));
    const pose = { x: 0, z: 0, heading: 0 }; // facing north (-z)
    expect(pickTarget([ahead, behind, far], pose, at(0, 0))?.id).toBe('ahead');
    expect(pickTarget([behind, far], pose, at(0, 0))).toBeNull();
    // Turned round, the one behind is ahead.
    expect(pickTarget([behind], { x: 0, z: 0, heading: Math.PI }, at(0, 0))?.id).toBe('behind');
  });

  it('takes the nearest, counts one underfoot, and drops a target that is not there', () => {
    const near = t('near', 0, -1);
    const further = t('further', 0, -2.4);
    const under = t('under', 0.2, 0.2);
    const pose = { x: 0, z: 0, heading: 0 };
    const where = (item: InteractTarget) => ({ x: item.x, z: item.z });
    expect(pickTarget([further, near], pose, where)?.id).toBe('near');
    expect(pickTarget([under], { x: 0, z: 0, heading: Math.PI / 2 }, where)?.id).toBe('under');
    expect(pickTarget([near], pose, () => null)).toBeNull();
  });
});

describe('interact reach from the saddle', () => {
  const door: InteractTarget = { id: 'hall', kind: 'actor', x: 0, z: 0, prompt: 'Speak to Hall' };
  const where = (): { x: number; z: number } => ({ x: 0, z: -5.5 });
  it('a man 5.5 m ahead is out of reach on foot and in reach from the saddle', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    expect(pickTarget([door], pose, where)).toBeNull();
    expect(pickTarget([door], pose, where, MOUNTED_INTERACT_REACH)?.id).toBe('hall');
    expect(MOUNTED_INTERACT_REACH).toBeGreaterThan(INTERACT_REACH);
  });
});
