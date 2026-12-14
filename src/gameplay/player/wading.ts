/**
 * Wading (M1's ford, M3, M5, M6): standing in water above the ankle slows the walk and wets the
 * feet. A pure model (`WadeState`) fed the depth under the player's feet every fixed step; the
 * level layer knows the water surface and calls it. The controller takes the scale
 * (`CharacterController.wadeScale`); the audio takes the strides (`player.wadeStep`).
 *
 * Numbers (G): ankle depth 0.08 m is free; the pace falls 55 percent a metre of depth to a floor
 * of 0.55 of the walk (a 0.4 m ford is 0.78); stride 1.4 m, one splash per stride. The wet feet
 * stay wet for 30 s on dry ground (nothing else changes: a light effect, no stamina cost).
 */
import type { Engine } from '../../core/engine';

declare module '../../core/game-events' {
  interface GameEvents {
    /** The player entered (`depth` m) or left (0) water above the ankle. */
    'player.wade': { depth: number };
    /** One stride through water, for the splash. */
    'player.wadeStep': { depth: number };
  }
}

export const WADE = {
  ankle: 0.08,
  slowPerMetre: 0.55,
  floor: 0.55,
  stride: 1.4,
  wetSeconds: 30,
} as const;

/** Pace multiplier at `depth` metres of water over the feet. */
export function wadeScale(depth: number): number {
  if (depth <= WADE.ankle) return 1;
  return Math.max(WADE.floor, 1 - WADE.slowPerMetre * depth);
}

export interface WadeResult {
  scale: number;
  /** Feet wetness 0 to 1 (1 while in the water, then draining). */
  wet: number;
  /** A stride landed this step. */
  stepped: boolean;
  /** Entered (true) or left (false) the water this step; null when unchanged. */
  changed: boolean | null;
}

export class WadeState {
  wet = 0;
  depth = 0;
  private inWater = false;
  private travelled = 0;
  strides = 0;
  /** One result object, reused every step (this runs at 60 Hz: no allocation). */
  private readonly result: WadeResult = { scale: 1, wet: 0, stepped: false, changed: null };

  /** The returned object is reused: read it before the next call. */
  update(depth: number, speed: number, dt: number): WadeResult {
    const wading = depth > WADE.ankle;
    let changed: boolean | null = null;
    if (wading !== this.inWater) {
      this.inWater = wading;
      changed = wading;
    }
    this.depth = wading ? depth : 0;
    if (wading) this.wet = 1;
    else this.wet = Math.max(0, this.wet - dt / WADE.wetSeconds);
    let stepped = false;
    if (wading && speed > 0.3) {
      this.travelled += speed * dt;
      if (this.travelled >= WADE.stride) {
        this.travelled -= WADE.stride;
        this.strides++;
        stepped = true;
      }
    } else if (!wading) this.travelled = 0;
    const r = this.result;
    r.scale = wading ? wadeScale(depth) : 1;
    r.wet = this.wet;
    r.stepped = stepped;
    r.changed = changed;
    return r;
  }
}

/** The surface height over a point, or null for dry land (the level's water and its local bodies). */
export type WaterLevelAt = (x: number, z: number) => number | null;

export interface WadingOptions {
  /** The player's feet and speed, and whether they sit in a boat or on a horse. */
  player: {
    controller: {
      state: { feet: { x: number; y: number; z: number }; speed: number; grounded: boolean };
      wadeScale: number;
      waterDepth: number;
    };
    seat: unknown;
  };
  waterAt: WaterLevelAt;
}

/** Steps the model every fixed step and drives the controller and the bus. Returns the remover. */
export function attachWading(
  engine: Engine,
  o: WadingOptions,
): { state: WadeState; off: () => void } {
  const state = new WadeState();
  const off = engine.addStepSystem('wading', (_w, dt) => {
    const c = o.player.controller;
    let depth = 0;
    if (o.player.seat === null && c.state.grounded) {
      const f = c.state.feet;
      const level = o.waterAt(f.x, f.z);
      if (level !== null) depth = Math.max(0, level - f.y);
    }
    const r = state.update(depth, c.state.speed, dt);
    c.wadeScale = r.scale;
    c.waterDepth = depth;
    if (r.changed !== null) engine.bus.emit('player.wade', { depth: r.changed ? depth : 0 });
    if (r.stepped) engine.bus.emit('player.wadeStep', { depth });
  });
  return {
    state,
    off: () => {
      off();
      o.player.controller.wadeScale = 1;
      o.player.controller.waterDepth = 0;
    },
  };
}
