import { describe, expect, it } from 'vitest';
import {
  PrevTransform,
  Transform,
  interpolatePosition,
  interpolateRotation,
  placeAt,
  storePreviousTransforms,
} from '../../src/core/ecs/transform';
import {
  MAX_ENTITIES,
  attach,
  attachTag,
  componentName,
  createEngineWorld,
  defineComponent,
  defineTag,
  despawn,
  detach,
  entitiesWith,
  entityCount,
  exists,
  has,
  spawn,
} from '../../src/core/ecs/world';

describe('ECS wrapper (bitecs)', () => {
  it('defines typed SoA stores', () => {
    const Health = defineComponent('Health', { hp: 'f32', max: 'u16' });
    expect(Health.hp).toBeInstanceOf(Float32Array);
    expect(Health.max).toBeInstanceOf(Uint16Array);
    expect(Health.hp.length).toBe(MAX_ENTITIES);
    expect(componentName(Health)).toBe('Health');
  });

  it('spawns, attaches with values, queries, detaches and despawns', () => {
    const world = createEngineWorld('test');
    const Health = defineComponent('Health', { hp: 'f32' });
    const Enemy = defineTag('Enemy');
    const a = spawn(world);
    const b = spawn(world);
    attach(world, a, Health, { hp: 80 });
    attach(world, b, Health, { hp: 50 });
    attachTag(world, b, Enemy);
    expect(Health.hp[a]).toBe(80);
    expect(has(world, b, Enemy)).toBe(true);
    expect(Array.from(entitiesWith(world, [Health]))).toEqual([a, b]);
    expect(Array.from(entitiesWith(world, [Health, Enemy]))).toEqual([b]);
    detach(world, b, Enemy);
    expect(Array.from(entitiesWith(world, [Health, Enemy]))).toEqual([]);
    expect(entityCount(world)).toBe(2);
    despawn(world, a);
    expect(exists(world, a)).toBe(false);
    expect(entityCount(world)).toBe(1);
    despawn(world, a); // despawning twice is harmless
    expect(world.label).toBe('test');
  });

  it('interpolates position and rotation between steps', () => {
    const world = createEngineWorld();
    const e = spawn(world, Transform, PrevTransform);
    placeAt(e, 0, 0, 0);
    storePreviousTransforms(world);
    Transform.x[e] = 10;
    // 90 degrees about y.
    Transform.qy[e] = Math.SQRT1_2;
    Transform.qw[e] = Math.SQRT1_2;
    const p = interpolatePosition(e, 0.25, { x: 0, y: 0, z: 0 });
    expect(p.x).toBeCloseTo(2.5, 6);
    const q = interpolateRotation(e, 0.5, { x: 0, y: 0, z: 0, w: 1 });
    expect(Math.hypot(q.x, q.y, q.z, q.w)).toBeCloseTo(1, 6);
    // Halfway between identity and 90 degrees is about 45 degrees: qy = sin(22.5 deg).
    expect(q.y).toBeCloseTo(Math.sin(Math.PI / 8), 2);

    storePreviousTransforms(world);
    expect(PrevTransform.x[e]).toBe(10);
    expect(interpolatePosition(e, 0.7, { x: 0, y: 0, z: 0 }).x).toBeCloseTo(10, 6);
  });

  it('takes the short way round when quaternions are in opposite hemispheres', () => {
    const world = createEngineWorld();
    const e = spawn(world, Transform, PrevTransform);
    placeAt(e, 0, 0, 0);
    // The same rotation as identity, written with a negated quaternion.
    Transform.qw[e] = -1;
    const q = interpolateRotation(e, 0.5, { x: 0, y: 0, z: 0, w: 1 });
    expect(Math.abs(q.w)).toBeCloseTo(1, 6);
  });
});
