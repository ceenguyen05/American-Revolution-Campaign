/**
 * TSL water (E-12c, ADR 0005 §5): one flat plane per body, unlit material that builds its own
 * colour from depth, sky reflection and wave normals. The swell is the sum of four sines
 * (water-math.ts), the depth is the water level minus the terrain's own height texture, so the
 * shore, the soft edge and the foam follow the real ground. With `ripples` (above Low) two
 * moving reads of the ground's slope map add small waves that break up the reflection.
 *
 * Per pixel: 4 sines and their slopes, 4 height-texture reads, a Fresnel mix, one sun glint.
 * Alpha only matters in a thin band at the waterline; everywhere else the surface is opaque
 * to the eye (blended, but depth-writing off so it never fights the terrain).
 *
 * Use: `const w = new Water(terrain.map, terrain.heightTexture, { level: -4.5 });
 * scene.add(w.mesh);` then `w.update(camera, simSeconds, sky)` each frame (`attachWater`).
 */
import {
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Vector3,
  type DataTexture,
  type Node,
  type PerspectiveCamera,
} from 'three/webgpu';
import {
  cameraPosition,
  color,
  exp,
  float,
  length,
  max,
  mix,
  normalize,
  positionWorld,
  pow,
  reflect,
  sin,
  cos,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { Engine } from '../../core/engine';
import type { Heightmap } from '../../core/terrain/heightmap';
import type { RenderSystem } from '../render-system';
import type { SkyRig } from '../sky';
import { groundMaps } from '../terrain/ground-shade';
import { makeHeightAt } from '../terrain/height-node';
import { NORMAL_FADE_END, NORMAL_FADE_START, WAVES } from './water-math';

export interface WaterOptions {
  /** Water surface height, metres. */
  level: number;
  /** Extent in world XZ (default: the whole map). */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Colour in shallows and in deep water. */
  shallow?: number;
  deep?: number;
  /** Light absorption per metre of depth. */
  absorption?: number;
  /** Small moving ripples (two texture reads a pixel). */
  ripples?: boolean;
}

export class Water {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicNodeMaterial>;
  /** Water surface height now, metres (`setLevel` moves it: a trench filling, a tide). */
  get level(): number {
    return this.uLevel.value;
  }
  /** Drawn only while true (debug). */
  enabled = true;

  private readonly uLevel = uniform(0);
  private readonly uTime = uniform(0);
  private readonly uSunDir = uniform(new Vector3(0, 1, 0), 'vec3');
  private readonly uSunColor = uniform(new Vector3(1, 1, 1), 'vec3');
  private readonly uSky = uniform(new Vector3(0.7, 0.76, 0.84), 'vec3');
  private readonly uDay = uniform(1);
  private readonly uChop = uniform(1);
  private readonly uFoam = uniform(1);
  private readonly uAbsorb = uniform(0.55);

  constructor(
    readonly map: Heightmap,
    heightTex: DataTexture,
    options: WaterOptions,
  ) {
    this.uLevel.value = options.level;
    this.uAbsorb.value = options.absorption ?? 0.55;
    const b = options.bounds ?? {
      minX: map.originX,
      maxX: map.originX + map.sizeX,
      minZ: map.originZ,
      maxZ: map.originZ + map.sizeZ,
    };
    const geometry = new PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ, 1, 1);
    geometry.rotateX(-Math.PI / 2);
    this.mesh = new Mesh(geometry, this.buildMaterial(heightTex, options));
    this.mesh.name = 'water';
    this.mesh.position.set((b.minX + b.maxX) / 2, options.level, (b.minZ + b.maxZ) / 2);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = true;
    this.mesh.renderOrder = 1; // after the opaque pass
  }

  get chop(): number {
    return this.uChop.value;
  }

  set chop(v: number) {
    this.uChop.value = Math.max(0, v);
  }

  get foam(): number {
    return this.uFoam.value;
  }

  set foam(v: number) {
    this.uFoam.value = Math.max(0, v);
  }

  /** Tracks time, the sun and the sky colour. Cheap: six uniform writes. */
  update(_camera: PerspectiveCamera, seconds: number, sky: SkyRig): void {
    this.uTime.value = seconds;
    const s = sky.sun;
    this.uSunDir.value.copy(s.position).sub(s.target.position).normalize();
    const lit = Math.min(1, s.intensity / 3.2);
    this.uSunColor.value.set(s.color.r * lit, s.color.g * lit, s.color.b * lit);
    const fc = sky.fogColor.value;
    this.uSky.value.set(fc.r, fc.g, fc.b);
    // Unlit material: the water's own colour follows the light, falling off fast at night (the
    // night exposure lifts it again). The reflected sky is already the right brightness.
    this.uDay.value = 0.05 + 0.95 * Math.min(1, s.intensity / 3.2) ** 1.4;
    this.mesh.visible = this.enabled;
  }

  /** Moves the surface (the depth, the foam line and the plane follow). */
  setLevel(level: number): void {
    this.uLevel.value = level;
    this.mesh.position.y = level;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private buildMaterial(heightTex: DataTexture, options: WaterOptions): MeshBasicNodeMaterial {
    const heightAt = makeHeightAt(this.map, heightTex);
    const level = this.uLevel;
    const world = positionWorld;
    const xz = vec2(world.x, world.z);
    const t = this.uTime;

    // Wave slope: sum over the table, same formulas as water-math.ts.
    let dhdx: Node<'float'> = float(0);
    let dhdz: Node<'float'> = float(0);
    for (const w of WAVES) {
      const k = (2 * Math.PI) / w.length;
      const phase = xz.x
        .mul(w.dx * k)
        .add(xz.y.mul(w.dz * k))
        .sub(t.mul(k * w.speed));
      const c = cos(phase).mul(w.amp * k);
      dhdx = dhdx.add(c.mul(w.dx));
      dhdz = dhdz.add(c.mul(w.dz));
    }
    const toEye = cameraPosition.sub(world);
    const dist = length(toEye);
    const fade = float(1).sub(smoothstep(float(NORMAL_FADE_START), float(NORMAL_FADE_END), dist));
    let slope = vec2(dhdx, dhdz).mul(this.uChop).mul(fade) as unknown as Node<'vec2'>;
    if (options.ripples) {
      const map = groundMaps().detail;
      const read = (tile: number, vx: number, vz: number): Node<'vec2'> => {
        const at = xz.mul(1 / tile).add(vec2(t.mul(vx), t.mul(vz)));
        return texture(map, at).xy.mul(2).sub(1) as unknown as Node<'vec2'>;
      };
      const near = float(1).sub(smoothstep(float(30), float(140), dist));
      const ripple = read(7.3, 0.031, 0.017).add(read(2.9, -0.047, 0.059).mul(0.6));
      slope = slope.add(ripple.mul(0.11).mul(this.uChop.min(1.5)).mul(near));
    }
    const normal = normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
    const view = normalize(toEye);

    const depth = level.sub(heightAt(xz));
    const alpha = smoothstep(float(0), float(0.18), depth);

    // Body colour: absorbed light, shallow to deep.
    const absorbed = float(1).sub(exp(depth.max(0).mul(this.uAbsorb).negate()));
    const body = mix(color(options.shallow ?? 0x4f7a6a), color(options.deep ?? 0x1c3a46), absorbed);

    // Reflection: the sky at the horizon colour, Fresnel-weighted, plus one sun glint.
    const cosTheta = max(normal.dot(view), 0);
    const oneMinus = float(1).sub(cosTheta);
    const fresnel = float(0.02).add(float(0.98).mul(pow(oneMinus, 5)));
    const refl = reflect(view.negate(), normal);
    // A tight glint and a wider sheen under it: the path of the sun or the moon on the water.
    const toSun = max(refl.dot(this.uSunDir), 0);
    const glint = pow(toSun, 260).mul(1.8).add(pow(toSun, 24).mul(0.14));
    // The reflected sky is the haze at the horizon and darker, bluer higher up.
    const skyColor = mix(this.uSky, this.uSky.mul(vec3(0.42, 0.52, 0.72)), refl.y.max(0).sqrt());
    let surface = mix(body.mul(this.uDay), skyColor, fresnel).add(this.uSunColor.mul(glint));

    // Foam on the waterline: a band broken up by two crossing sines.
    const breakup = sin(xz.x.mul(1.9).add(t.mul(0.8)))
      .mul(sin(xz.y.mul(2.3).sub(t.mul(0.6))))
      .mul(0.5)
      .add(0.5);
    const band = float(1).sub(smoothstep(float(0), float(0.3), depth));
    const foam = smoothstep(float(0.35), float(0.7), breakup.add(band.mul(0.6)))
      .mul(band)
      .mul(this.uFoam);
    surface = mix(surface, vec3(0.92, 0.94, 0.95).mul(this.uDay), foam.mul(0.6));

    const material = new MeshBasicNodeMaterial();
    material.name = 'water';
    material.transparent = true;
    material.depthWrite = false;
    material.colorNode = surface;
    material.opacityNode = alpha;
    return material;
  }
}

/**
 * Adds the water to a render system and, when given, tells the grass where the waterline is.
 * Stats under `state().sections.render.water`, the Water debug panel. Returns the detach function.
 */
export function attachWater(
  engine: Engine,
  render: RenderSystem,
  water: Water,
  onLevel?: (level: number) => void,
): () => void {
  render.scene.add(water.mesh);
  onLevel?.(water.level);
  const disposers = [
    render.addPreRender('water', (camera) =>
      water.update(camera, engine.loop.totalSteps / 60, render.sky),
    ),
    render.addStats('water', () => ({
      level: water.level,
      chop: water.chop,
      foam: water.foam,
      on: water.mesh.visible,
    })),
    // water                 the stats
    // water, 'enabled', bool | 'chop', n | 'foam', 0..1   (tests, tuning)
    engine.addCommand('water', (op, value) => {
      switch (op) {
        case undefined:
        case 'state':
          break;
        case 'enabled':
          water.enabled = Boolean(value);
          break;
        case 'chop':
          water.chop = Number(value);
          break;
        case 'foam':
          water.foam = Number(value);
          break;
        default:
          throw new Error(`water: unknown op ${String(op)}`);
      }
      return { enabled: water.enabled, level: water.level, chop: water.chop, foam: water.foam };
    }),
    engine.debug.register('Water', (ui) => {
      ui.number('level m', () => water.level);
      ui.toggle(
        'enabled',
        () => water.enabled,
        (v) => (water.enabled = v),
      );
      ui.number(
        'chop',
        () => water.chop,
        (v) => (water.chop = v),
        { min: 0, max: 4, step: 0.1 },
      );
      ui.number(
        'foam',
        () => water.foam,
        (v) => (water.foam = v),
        { min: 0, max: 1, step: 0.05 },
      );
    }),
  ];
  return () => {
    for (const d of disposers) d();
    render.scene.remove(water.mesh);
  };
}
