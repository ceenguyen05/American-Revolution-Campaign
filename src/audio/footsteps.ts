/**
 * When a foot lands, from nothing but where the player stands each fixed step: stride length
 * grows with pace, a teleport or a fall is not a walk. Pure; ./world-audio plays the result.
 */
import type { MissionDef } from '../missions/schema';

export type Surface = 'dirt' | 'grass' | 'snow' | 'wood' | 'mud' | 'stone';

export const SURFACES: readonly Surface[] = ['dirt', 'grass', 'snow', 'wood', 'mud', 'stone'];

export const stepSound = (surface: Surface): string => `snd-step-${surface}`;

/** The ground a mission is mostly walked on: season, weather and place (no per-metre map yet). */
export function surfaceFor(
  def: Pick<MissionDef, 'id' | 'environment'>,
  weather = def.environment.weather,
): Surface {
  if (def.id.includes('below-deck')) return 'wood';
  if (weather === 'snow' || def.environment.season === 'winter') return 'snow';
  if (weather === 'rain' || weather === 'storm') return 'mud';
  // The Boston streets.
  if (def.id.startsWith('a3-')) return 'stone';
  return def.environment.season === 'autumn' ? 'dirt' : 'grass';
}

export interface Footfall {
  /** Level multiplier. */
  gain: number;
  /** Playback-rate multiplier: left and right differ a little. */
  rate: number;
  running: boolean;
}

export class Footsteps {
  private x = 0;
  private y = 0;
  private z = 0;
  private placed = false;
  private travelled = 0;
  private speed = 0;
  private foot = 0;

  /** Forgets the last position (seated, in a cutscene, paused elsewhere). */
  reset(): void {
    this.placed = false;
    this.travelled = 0;
    this.speed = 0;
  }

  /** `eye` is the camera height over the feet (crouching lowers it). */
  update(x: number, y: number, z: number, eye: number, dt: number): Footfall | null {
    const had = this.placed;
    const moved = had ? Math.hypot(x - this.x, z - this.z) : 0;
    const climb = had ? Math.abs(y - this.y) : 0;
    this.x = x;
    this.y = y;
    this.z = z;
    this.placed = true;
    if (!had || !(dt > 0)) return null;
    // Faster than any man: a teleport, a checkpoint, a fall.
    if (moved / dt > 9 || climb / dt > 4) {
      this.travelled = 0;
      this.speed = 0;
      return null;
    }
    this.speed += (moved / dt - this.speed) * Math.min(1, dt * 12);
    const stride = Math.min(1.25, Math.max(0.55, 0.55 + 0.17 * this.speed));
    if (this.speed < 0.35) {
      // Standing: the next foot comes down soon after setting off.
      this.travelled = Math.min(this.travelled, stride * 0.5);
      return null;
    }
    this.travelled += moved;
    if (this.travelled < stride) return null;
    this.travelled -= stride;
    this.foot ^= 1;
    const crouched = eye > 0.2 && eye < 1.3;
    return {
      gain: Math.min(1.25, 0.35 + this.speed * 0.22) * (crouched ? 0.45 : 1),
      rate: this.foot ? 1.04 : 0.96,
      running: this.speed > 3,
    };
  }
}
