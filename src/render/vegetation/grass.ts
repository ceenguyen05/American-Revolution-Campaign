/**
 * Scrolling TSL grass (E-12c, ADR 0005 §5): one instanced draw, no per-frame uploads.
 *
 * `count` blades sit on a fixed lattice that the vertex shader slides into a square window
 * around the camera (grass-math.ts has the same formulas). Blade look comes from a hash of
 * the world cell, so grass does not swim when the window scrolls. In the vertex stage a
 * blade is thinned with distance and by the density setting, and collapsed (a degenerate
 * triangle the rasteriser drops) when it is outside the view cone, on a steep slope or under
 * water. Height comes from the terrain's own height texture, so blades stand on the same
 * surface the player does. Lambert shading, no shadows cast or received on Low.
 *
 * Use: `const g = new Grass(terrain.map, terrain.heightTexture, preset); scene.add(g.mesh);`
 * and `g.update(camera, simSeconds)` once per frame (`attachGrass` wires that).
 */
import {
  BufferAttribute,
  DoubleSide,
  InstancedBufferGeometry,
  MeshLambertNodeMaterial,
  Mesh,
  Vector2,
  type DataTexture,
  type Node,
  type PerspectiveCamera,
} from 'three/webgpu';
import {
  Fn,
  clamp,
  color,
  cos,
  float,
  floor,
  ceil,
  hash,
  If,
  instanceIndex,
  length,
  max,
  mix,
  positionGeometry,
  dot,
  sin,
  smoothstep,
  step,
  transformNormalToView,
  uint,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { Engine } from '../../core/engine';
import type { QualityPreset } from '../../core/presets';
import type { Heightmap } from '../../core/terrain/heightmap';
import type { RenderSystem } from '../render-system';
import { GroundState, bareness, grassColour, groundSamples, snowAt } from '../terrain/ground-shade';
import { makeHeightAt } from '../terrain/height-node';
import {
  CULL_NEAR,
  HASH_SALTS,
  bladeCounts,
  grassLayout,
  viewCullCos,
  type GrassLayout,
} from './grass-math';

export interface GrassOptions {
  /** Blades in the lattice (default: the preset's `grass.count`). */
  count?: number;
  /** Radius, metres (default: the preset's `grass.radius`). */
  radius?: number;
  /** Blade height before the per-blade variation, metres. */
  bladeHeight?: number;
  /** Blade base width, metres. */
  bladeWidth?: number;
  /** Segments per blade (default 2 on Low, 3 elsewhere). */
  segments?: number;
  /** Blades in one tuft (default 1); `count` is then the number of tufts. */
  tuft?: number;
  /** The terrain's ground state (`Terrain.ground`): blades take its colour, snow and mask. */
  ground?: GroundState;
}

/** Steepest ground (rise over run) that grows grass. */
const MAX_SLOPE = 0.7;

export class Grass {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshLambertNodeMaterial>;
  readonly layout: GrassLayout;
  readonly segments: number;
  readonly tuft: number;
  /** Blades are drawn only while this is true (debug). */
  enabled = true;

  private readonly uCam = uniform(new Vector2(), 'vec2');
  private readonly uForward = uniform(new Vector2(0, -1), 'vec2');
  private readonly uCullCos = uniform(-1);
  private readonly uTime = uniform(0);
  private readonly uDensity = uniform(1);
  private readonly uWind = uniform(0.22);
  private readonly uWaterLevel = uniform(-1e9);
  private readonly bladeHeight: number;
  private readonly bladeWidth: number;
  private readonly ground: GroundState;
  private radiusM: number;

  constructor(
    readonly map: Heightmap,
    heightTex: DataTexture,
    preset: Pick<QualityPreset, 'id' | 'grass'>,
    options: GrassOptions = {},
  ) {
    this.radiusM = options.radius ?? preset.grass.radius;
    this.layout = grassLayout(options.count ?? preset.grass.count, this.radiusM);
    this.segments = options.segments ?? (preset.id === 'low' ? 2 : 3);
    this.bladeHeight = options.bladeHeight ?? 0.55;
    this.bladeWidth = options.bladeWidth ?? 0.07;
    this.ground = options.ground ?? new GroundState();
    this.tuft = Math.max(1, Math.floor(options.tuft ?? 1));
    const geometry = bladeGeometry(this.segments, this.tuft);
    geometry.instanceCount = this.layout.count;
    this.mesh = new Mesh(geometry, this.buildMaterial(heightTex));
    this.mesh.name = 'grass';
    this.mesh.frustumCulled = false; // the shader culls per blade
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
  }

  /** 0..1 share of blades kept (the "vegetation density" setting). */
  get density(): number {
    return this.uDensity.value;
  }

  set density(v: number) {
    this.uDensity.value = Math.max(0, Math.min(1, v));
  }

  /** Wind sway at the blade tip, metres. */
  get wind(): number {
    return this.uWind.value;
  }

  set wind(v: number) {
    this.uWind.value = Math.max(0, v);
  }

  /** Blades under this world height are not drawn (set by the water). */
  set waterLevel(v: number | null) {
    this.uWaterLevel.value = v === null ? -1e9 : v;
  }

  get radius(): number {
    return this.radiusM;
  }

  /** Per-frame uniforms: the window follows the camera, the cone follows its view. */
  update(camera: PerspectiveCamera, seconds: number): void {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    this.uCam.value.set(e[12]!, e[14]!);
    const fx = -e[8]!;
    const fz = -e[10]!;
    const len = Math.hypot(fx, fz);
    // Looking straight up or down: no horizontal direction, so nothing is view-culled.
    if (len < 0.2) {
      this.uCullCos.value = -1;
    } else {
      this.uForward.value.set(fx / len, fz / len);
      this.uCullCos.value = viewCullCos(camera.fov, camera.aspect);
    }
    this.uTime.value = seconds;
    this.mesh.visible = this.enabled && this.uDensity.value > 0;
  }

  /** Upper bound on the triangles one frame draws if no blade were culled. */
  get triangleBound(): number {
    return this.layout.count * this.tuft * bladeCounts(this.segments).triangles;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private buildMaterial(heightTex: DataTexture): MeshLambertNodeMaterial {
    const heightAt = makeHeightAt(this.map, heightTex);
    const L = this.layout;
    const cols = float(L.cols);
    const cell = float(L.cell);
    const size = float(L.size);
    const radius = float(L.radius);
    const cam = this.uCam;

    const i = instanceIndex.toFloat();
    const ix = i.mod(cols);
    const iz = floor(i.div(cols));
    const lattice = vec2(ix.add(0.5), iz.add(0.5)).mul(cell);
    const lo = cam.sub(size.mul(0.5));
    const wrapped = lattice.add(ceil(lo.sub(lattice).div(size)).mul(size));
    const cellIdx = floor(wrapped.div(cell));
    const seed = cellIdx.x
      .add(32768)
      .toUint()
      .bitAnd(uint(0xffff))
      .shiftLeft(uint(16))
      .bitOr(cellIdx.y.add(32768).toUint().bitAnd(uint(0xffff)));
    const h1 = hash(seed);
    const h2 = hash(seed.bitXor(uint(HASH_SALTS[0])));
    const h3 = hash(seed.bitXor(uint(HASH_SALTS[1])));
    const h4 = hash(seed.bitXor(uint(HASH_SALTS[2])));
    const h5 = hash(seed.bitXor(uint(HASH_SALTS[3])));

    const base = wrapped.add(vec2(h1, h2).sub(0.5).mul(cell));
    const toCam = base.sub(cam);
    const dist = length(toCam);
    const keep = step(
      h3,
      this.uDensity.mul(float(1).sub(smoothstep(radius.mul(0.5), radius, dist))),
    );
    const dirDot = dot(toCam, this.uForward).div(max(dist, 0.001));
    const inView = max(step(dist, float(CULL_NEAR)), step(this.uCullCos, dirDot));

    // The ground reads (12 texture loads) only run for blades that survived the cheap tests
    // above: thinned, out-of-cone and distant blades are most of the lattice.
    const surface = Fn(() => {
      const g = float(0).toVar();
      const f = float(0).toVar();
      const d = float(0).toVar();
      If(keep.mul(inView).greaterThan(0.5), () => {
        g.assign(heightAt(base));
        const dx = heightAt(base.add(vec2(1, 0))).sub(heightAt(base.sub(vec2(1, 0))));
        const dz = heightAt(base.add(vec2(0, 1))).sub(heightAt(base.sub(vec2(0, 1))));
        f.assign(step(length(vec2(dx, dz)).mul(0.5), float(MAX_SLOPE)));
        d.assign(step(this.uWaterLevel.add(0.12), g));
      });
      return vec3(g, f, d);
    })();
    const ground = surface.x;
    // What grows here comes from the same noise and mask as the terrain under the blade.
    const g = this.ground;
    const root = base as unknown as Node<'vec2'>;
    const samples = groundSamples(root, true, 0);
    const mask = g.maskAt(root);
    const snow = snowAt(
      samples,
      g.snow as unknown as Node<'float'>,
      mask.r,
      float(0) as unknown as Node<'float'>,
    );
    // Tufts and thin places; short on the mown green, none on roads, floors and bare earth.
    const tuft = smoothstep(0.25, 0.7, samples.fine.r);
    const cover = float(1)
      .sub(smoothstep(0.2, 0.6, mask.a))
      .mul(float(1).sub(bareness(samples).mul(0.85).mul(float(1).sub(mask.b))))
      .mul(step(mask.g.mul(0.8), h3.mul(0.6).add(0.3)));
    const short = float(1)
      .sub(mask.b.mul(0.62))
      .mul(float(1).sub(mask.g.mul(0.5)))
      .mul(float(1).sub(snow.mul(0.72)))
      .mul(float(1).sub(g.dormant.mul(0.3)));
    const alive = keep
      .mul(inView)
      .mul(surface.y)
      .mul(surface.z)
      .mul(step(float(0.35), cover));

    const heightScale = mix(float(0.45), float(1.45), h5)
      .mul(mix(float(0.6), float(1.25), tuft))
      .mul(this.bladeHeight)
      .mul(short)
      .mul(alive);
    const widthScale = float(this.bladeWidth)
      .mul(mix(float(0.8), float(1.25), h4))
      .mul(alive);
    const yaw = h4.mul(6.2831853);
    const lp = positionGeometry;
    const t = lp.y;
    // Wind: two slow travelling waves, strongest at the tip, gusting over tens of metres.
    const gust = float(0.6).add(
      sin(this.uTime.mul(0.37).add(base.x.mul(0.021)).sub(base.y.mul(0.017))).mul(0.4),
    );
    const sway = vec2(
      sin(this.uTime.mul(1.7).add(base.x.mul(0.35)).add(base.y.mul(0.21))),
      sin(this.uTime.mul(1.3).add(base.y.mul(0.4)).sub(base.x.mul(0.17))).mul(0.6),
    )
      .mul(this.uWind.mul(gust))
      .mul(t.mul(t));
    const side = lp.x.mul(widthScale);
    // In a tuft (blade number in z) the blades stand a little apart, turn and lean outward.
    const turn = yaw.add(lp.z.mul(2.2));
    const spread = step(float(1.5), float(this.tuft));
    const out = vec2(sin(turn), cos(turn))
      .mul(spread)
      .mul(t.mul(t).mul(0.55).mul(heightScale).add(alive.mul(0.035)));
    const stature = float(1).sub(lp.z.mul(0.17));
    const position = vec3(
      base.x.add(cos(turn).mul(side)).add(sway.x).add(out.x),
      ground
        .add(t.mul(heightScale).mul(stature))
        .sub(t.mul(t).mul(sway.x.abs().add(sway.y.abs()).mul(0.15))),
      base.y.sub(sin(turn).mul(side)).add(sway.y).add(out.y),
    );

    // The terrain's grass colour at the root: darker down among the stems, sunlit at the tip.
    const under = grassColour(samples, g.dormant as unknown as Node<'float'>);
    const tip = under.mul(1.55).add(color(0x17140a));
    const stem = mix(under.mul(0.7), under.mul(1.1), smoothstep(0, 0.5, t));
    const living = mix(stem, tip, smoothstep(0.45, 1, t));
    // Snow clings to what sticks out of it.
    const blade = mix(living, color(0xb9bfc4), clamp(snow.mul(float(1).sub(t).add(0.25)), 0, 1));
    const tint = mix(float(0.82), float(1.18), h5);

    const material = new MeshLambertNodeMaterial();
    material.name = 'grass';
    material.side = DoubleSide;
    material.positionNode = position;
    material.colorNode = blade.mul(tint);
    // Lit like the ground under it, from either side of the ribbon.
    material.normalNode = transformNormalToView(vec3(0, 1, 0)) as Node<'vec3'>;
    return material;
  }
}

/**
 * One blade: a tapering ribbon in the XY plane, `segments` bands high, 1 m tall and 1 m wide
 * at the base (the shader scales it). Bands narrow linearly to a single tip vertex. With
 * `blades` above 1 the ribbon is repeated, the blade number in z (the shader fans them out).
 */
export function bladeGeometry(segments: number, blades = 1): InstancedBufferGeometry {
  const s = Math.max(1, Math.floor(segments));
  const pos: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const first = pos.length / 3;
    for (let r = 0; r < s; r++) {
      const y = r / s;
      const w = 1 - 0.75 * y;
      pos.push(-w / 2, y, b, w / 2, y, b);
    }
    pos.push(0, 1, b); // tip
    for (let r = 0; r < s - 1; r++) {
      const a = first + r * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const top = first + (s - 1) * 2;
    index.push(top, top + 1, first + s * 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  return g;
}

/**
 * Adds the grass to a render system: mesh, per-frame update from sim time, stats under
 * `state().sections.render.grass`, the Grass debug panel. Returns the detach function.
 */
export function attachGrass(engine: Engine, render: RenderSystem, grass: Grass): () => void {
  render.scene.add(grass.mesh);
  const disposers = [
    render.addPreRender('grass', (camera) => grass.update(camera, engine.loop.totalSteps / 60)),
    render.addStats('grass', () => ({
      blades: grass.layout.count,
      radius: grass.radius,
      segments: grass.segments,
      density: grass.density,
      triangleBound: grass.triangleBound,
      on: grass.mesh.visible,
    })),
    // grass                 the stats
    // grass, 'enabled', bool | 'density', 0..1 | 'wind', metres   (tests, tuning)
    engine.addCommand('grass', (op, value) => {
      switch (op) {
        case undefined:
        case 'state':
          break;
        case 'enabled':
          grass.enabled = Boolean(value);
          break;
        case 'density':
          grass.density = Number(value);
          break;
        case 'wind':
          grass.wind = Number(value);
          break;
        default:
          throw new Error(`grass: unknown op ${String(op)}`);
      }
      return {
        enabled: grass.enabled,
        density: grass.density,
        wind: grass.wind,
        blades: grass.layout.count,
      };
    }),
    engine.debug.register('Grass', (ui) => {
      ui.text(
        'lattice',
        () =>
          `${grass.layout.cols}x${grass.layout.cols} blades, cell ${grass.layout.cell.toFixed(2)} m`,
      );
      ui.number('blades', () => grass.layout.count);
      ui.number('radius m', () => grass.radius);
      ui.number('triangles (upper bound)', () => grass.triangleBound);
      ui.toggle(
        'enabled',
        () => grass.enabled,
        (v) => (grass.enabled = v),
      );
      ui.number(
        'density',
        () => grass.density,
        (v) => (grass.density = v),
        { min: 0, max: 1, step: 0.05 },
      );
      ui.number(
        'wind m',
        () => grass.wind,
        (v) => (grass.wind = v),
        { min: 0, max: 1, step: 0.02 },
      );
    }),
  ];
  return () => {
    for (const d of disposers) d();
    render.scene.remove(grass.mesh);
  };
}
