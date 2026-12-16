/**
 * What the ground looks like, shared by the terrain and the grass standing on it, so a blade has
 * the colour of the earth under it. Everything comes from two small tiling noise maps made at
 * load time (ground-noise.ts) and one optional mask of the level (roads, trodden yards, the
 * green), so the look costs two or three texture reads a pixel.
 *
 * Ground mask channels (level/ground-mask.ts): R road, G trodden earth, B mown green,
 * A no blades (roads, yards, under buildings and walls).
 */
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  type Node,
} from 'three/webgpu';
import { clamp, color, float, mix, smoothstep, texture, uniform, vec2 } from 'three/tsl';
import { makeGroundNoise } from './ground-noise';

/** Metres one tile of the noise covers at each of the three scales. */
export const BROAD_TILE = 197;
export const PATCH_TILE = 29;
export const FINE_TILE = 3.7;

let maps: { noise: DataTexture; detail: DataTexture } | null = null;

function tiling(data: Uint8Array<ArrayBuffer>, size: number): DataTexture {
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The two noise maps (built once; a few hundred kB). */
export function groundMaps(): { noise: DataTexture; detail: DataTexture } {
  if (!maps) {
    const n = makeGroundNoise();
    maps = { noise: tiling(n.noise, n.size), detail: tiling(n.detail, n.size) };
  }
  return maps;
}

function emptyMask(): DataTexture {
  const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType);
  t.needsUpdate = true;
  return t;
}

/** A level's ground mask: `width * depth` RGBA8 texels of `cell` metres from the origin. */
export interface GroundMaskData {
  data: Uint8Array<ArrayBuffer>;
  width: number;
  depth: number;
  originX: number;
  originZ: number;
  cell: number;
}

/** The uniforms one terrain and its grass share. */
export class GroundState {
  /** Share of dead grass, 0..1, and snow cover, 0..1. */
  readonly dormant = uniform(0);
  readonly snow = uniform(0);
  /** Water surface for the damp shore; far below the map when there is none. */
  readonly waterLevel = uniform(-1e6);
  private readonly maskOrigin = uniform(new Vector2(0, 0), 'vec2');
  private readonly maskScale = uniform(new Vector2(0, 0), 'vec2');
  /** Stands in until a level paints a mask; owned here so it is freed with the terrain. */
  private readonly blank = emptyMask();
  private readonly maskNode = texture(this.blank);
  private mask: DataTexture | null = null;

  setMask(m: GroundMaskData | null): void {
    this.mask?.dispose();
    this.mask = null;
    if (!m) {
      this.maskNode.value = this.blank;
      this.maskScale.value.set(0, 0);
      return;
    }
    const t = new DataTexture(m.data, m.width, m.depth, RGBAFormat, UnsignedByteType);
    t.magFilter = LinearFilter;
    t.minFilter = LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    this.mask = t;
    this.maskNode.value = t;
    this.maskOrigin.value.set(m.originX, m.originZ);
    this.maskScale.value.set(1 / (m.width * m.cell), 1 / (m.depth * m.cell));
  }

  /** The mask at world XZ (zeros without one: a 1x1 empty map at scale 0). */
  maskAt(xz: Node<'vec2'>): Node<'vec4'> {
    const at = xz.sub(this.maskOrigin).mul(this.maskScale);
    return texture(this.maskNode, at).level(float(0)) as unknown as Node<'vec4'>;
  }

  dispose(): void {
    this.mask?.dispose();
    this.mask = null;
    this.blank.dispose();
  }
}

export interface GroundSamples {
  broad: Node<'vec4'>;
  patch: Node<'vec4'>;
  fine: Node<'vec4'>;
}

/**
 * The noise reads for world XZ. `patches` adds the middle scale (not on Low). `level` fixes the
 * mip level (the grass reads in the vertex stage, where there are no derivatives).
 */
export function groundSamples(xz: Node<'vec2'>, patches: boolean, level?: number): GroundSamples {
  const { noise } = groundMaps();
  const read = (at: Node<'vec2'>): Node<'vec4'> => {
    const t = texture(noise, at);
    return (level === undefined ? t : t.level(float(level))) as unknown as Node<'vec4'>;
  };
  const broad = read(xz.mul(1 / BROAD_TILE));
  // The middle scale is turned, so its repeat does not line up with the other two.
  const turned = vec2(
    xz.x.mul(0.8).sub(xz.y.mul(0.6)),
    xz.x.mul(0.6).add(xz.y.mul(0.8)),
  ) as unknown as Node<'vec2'>;
  const patch = patches ? read(turned.mul(1 / PATCH_TILE)) : broad.gbar;
  return { broad, patch, fine: read(xz.mul(1 / FINE_TILE)) };
}

/** The colour of standing and lying grass: live to dead by season, with straw patches. */
export function grassColour(s: GroundSamples, dormant: Node<'float'>): Node<'vec3'> {
  const t = smoothstep(0.3, 0.7, s.patch.g.mul(0.65).add(s.fine.g.mul(0.35)));
  const live = mix(color(0x4a5a2c), color(0x6e7a3a), t);
  const dead = mix(color(0x6d6243), color(0x9a8b60), t);
  const straw = smoothstep(0.52, 0.76, s.broad.r.mul(0.5).add(s.patch.a.mul(0.5)));
  return mix(mix(live, dead, dormant), color(0x90814f), straw.mul(0.55)) as unknown as Node<'vec3'>;
}

/** How much bare earth shows between the grass, 0..1. */
export function bareness(s: GroundSamples): Node<'float'> {
  return smoothstep(
    0.66,
    0.76,
    s.broad.a.mul(0.5).add(s.patch.r.mul(0.3)).add(s.fine.g.mul(0.2)),
  ) as unknown as Node<'float'>;
}

/** Snow lying at a spot, 0..1: ragged drifts that close as the cover grows. */
export function snowAt(
  s: GroundSamples,
  snow: Node<'float'>,
  road: Node<'float'>,
  slope: Node<'float'>,
): Node<'float'> {
  // Drifts are metres across (the two wider scales); the fine noise only frays their edges.
  const amount = snow
    .mul(1.75)
    .add(0.12)
    .sub(s.broad.r.mul(0.4))
    .sub(s.patch.r.mul(0.6))
    .add(s.fine.g.sub(0.5).mul(0.35))
    .add(s.fine.b.sub(0.5).mul(0.15))
    .sub(road.mul(0.45));
  return smoothstep(0.02, 0.3, amount)
    .mul(float(1).sub(smoothstep(0.1, 0.3, slope)))
    .mul(clamp(snow.mul(6), 0, 1)) as unknown as Node<'float'>;
}
