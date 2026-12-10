/**
 * Thin typed layer over bitecs 0.4 (MPL-2.0, used unmodified; see CREDITS.md).
 * Components are structure-of-arrays stores: one typed array per field, indexed by
 * entity id. Systems are plain functions run in a fixed order each step.
 */
import {
  addComponent,
  addEntity,
  createWorld,
  entityExists,
  getAllEntities,
  hasComponent,
  query,
  removeComponent,
  removeEntity,
} from 'bitecs';

export type Eid = number;

/** Upper bound on live entity ids (NPCs, props, projectiles, effects). */
export const MAX_ENTITIES = 16384;

export type FieldType = 'f32' | 'f64' | 'i8' | 'u8' | 'i16' | 'u16' | 'i32' | 'u32';

type ArrayFor<T extends FieldType> = T extends 'f32'
  ? Float32Array
  : T extends 'f64'
    ? Float64Array
    : T extends 'i8'
      ? Int8Array
      : T extends 'u8'
        ? Uint8Array
        : T extends 'i16'
          ? Int16Array
          : T extends 'u16'
            ? Uint16Array
            : T extends 'i32'
              ? Int32Array
              : Uint32Array;

export type Schema = Record<string, FieldType>;
export type Store<S extends Schema> = { readonly [K in keyof S]: ArrayFor<S[K]> };
/** Anything bitecs accepts as a component: a store or a tag object. */
export type ComponentRef = object;

const ARRAYS = {
  f32: Float32Array,
  f64: Float64Array,
  i8: Int8Array,
  u8: Uint8Array,
  i16: Int16Array,
  u16: Uint16Array,
  i32: Int32Array,
  u32: Uint32Array,
} as const;

const names = new WeakMap<ComponentRef, string>();

/** Creates a SoA component store with one typed array per field. */
export function defineComponent<S extends Schema>(
  name: string,
  schema: S,
  capacity = MAX_ENTITIES,
): Store<S> {
  const store: Record<string, unknown> = {};
  for (const [field, type] of Object.entries(schema)) store[field] = new ARRAYS[type](capacity);
  names.set(store, name);
  return store as Store<S>;
}

/** A data-less marker component. */
export function defineTag(name: string): ComponentRef {
  const tag = {};
  names.set(tag, name);
  return tag;
}

export function componentName(component: ComponentRef): string {
  return names.get(component) ?? 'anonymous';
}

export interface WorldContext {
  readonly label: string;
}

export type EngineWorld = ReturnType<typeof createEngineWorld>;

export function createEngineWorld(label = 'main') {
  return createWorld<WorldContext>({ label });
}

export function spawn(world: EngineWorld, ...components: ComponentRef[]): Eid {
  const eid = addEntity(world);
  if (eid >= MAX_ENTITIES) {
    removeEntity(world, eid);
    throw new RangeError(`entity limit ${MAX_ENTITIES} reached`);
  }
  for (const c of components) addComponent(world, eid, c);
  return eid;
}

export function despawn(world: EngineWorld, eid: Eid): void {
  if (entityExists(world, eid)) removeEntity(world, eid);
}

/** Adds a component and optionally sets field values. */
export function attach<S extends Schema>(
  world: EngineWorld,
  eid: Eid,
  component: Store<S>,
  values?: Partial<Record<keyof S, number>>,
): void {
  addComponent(world, eid, component);
  if (!values) return;
  for (const key in values) {
    const v = values[key];
    if (v !== undefined) component[key][eid] = v;
  }
}

export function attachTag(world: EngineWorld, eid: Eid, tag: ComponentRef): void {
  addComponent(world, eid, tag);
}

export function detach(world: EngineWorld, eid: Eid, component: ComponentRef): void {
  removeComponent(world, eid, component);
}

export function has(world: EngineWorld, eid: Eid, component: ComponentRef): boolean {
  return hasComponent(world, eid, component);
}

export function exists(world: EngineWorld, eid: Eid): boolean {
  return entityExists(world, eid);
}

/** Entity ids that have every listed component. Don't hold on to the result across frames. */
export function entitiesWith(world: EngineWorld, components: ComponentRef[]): ArrayLike<Eid> {
  return query(world, components);
}

export function entityCount(world: EngineWorld): number {
  return getAllEntities(world).length;
}

export type StepSystem = (world: EngineWorld, dt: number) => void;
