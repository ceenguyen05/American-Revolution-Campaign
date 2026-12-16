/**
 * CDLOD terrain renderer (ADR 0005 §5): one shared grid mesh drawn once, instanced over
 * the quadtree selection. Heights come from a Float32 texture read with `textureLoad`
 * (exact texels, both backends, no float filtering needed); normals from the baked RG8
 * map. The ground's look is made from tiling noise and the level's ground mask
 * (ground-shade.ts): grass, earth, rock, roads, snow, with close-up bumps above Low.
 *
 * Use: `const t = new Terrain(map, preset); scene.add(t.mesh);` and call
 * `t.update(camera)` once per frame before rendering (RenderSystem.addPreRender does it).
 */
import {
  BufferAttribute,
  Color,
  DataTexture,
  DynamicDrawUsage,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardNodeMaterial,
  NearestFilter,
  RedFormat,
  RGFormat,
  UnsignedByteType,
  Vector3,
  type PerspectiveCamera,
} from 'three/webgpu';
import {
  Fn,
  attribute,
  clamp,
  color,
  float,
  fract,
  max,
  mix,
  positionGeometry,
  positionWorld,
  smoothstep,
  sqrt,
  texture,
  transformNormalToView,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { QualityPreset } from '../../core/presets';
import type { ShadowFootprint } from '../sky';
import { bakeNormalsRG8, type Heightmap } from '../../core/terrain/heightmap';
import {
  GroundState,
  bareness,
  grassColour,
  groundMaps,
  groundSamples,
  snowAt,
  FINE_TILE,
} from './ground-shade';
import { makeHeightAt } from './height-node';
import {
  MAX_NODES,
  TerrainQuadtree,
  createSelection,
  frustumPlanes,
  type Selection,
} from './quadtree';

export interface TerrainStats {
  nodes: number;
  /** Nodes per detail level, finest first. */
  perLevel: number[];
  /** Draw calls this frame: main pass plus the shadow pass when the terrain casts. */
  draws: number;
  /** Triangles in the main pass. */
  triangles: number;
  gridQuads: number;
  pixelError: number;
  /** CPU time of the last selection, ms. */
  selectMs: number;
}

/** Grid density per preset: 33x33 vertices on Low/Medium, 65x65 on High/Ultra. */
export function gridQuadsFor(preset: QualityPreset): number {
  return preset.id === 'high' || preset.id === 'ultra' ? 64 : 32;
}

export class Terrain {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardNodeMaterial>;
  readonly quadtree: TerrainQuadtree;
  readonly selection: Selection = createSelection();
  /** Keep the last selection (debug: fly out and look at what was chosen). */
  frozen = false;
  pixelError: number;
  /** Season, shore and level mask; the grass on this terrain reads the same. */
  readonly ground = new GroundState();

  private readonly nodeAttr: InstancedBufferAttribute;
  private readonly morphAttr: InstancedBufferAttribute;
  private readonly heightTex: DataTexture;
  private readonly normalTex: DataTexture;
  private readonly planes = new Float32Array(24);
  private readonly showLevels = uniform(0);
  private readonly cameraPos = uniform(new Vector3(), 'vec3');
  private readonly shadowBounds = new Float64Array(6);
  private selectMs = 0;
  private fovY: number;
  /** Nodes (the first n of the selection) the shadow pass draws; -1 = all of them. */
  private shadowNodes = -1;
  /** Skip nodes outside the sun's shadow box in the shadow pass (one cascade, Low). */
  private readonly shadowCull: boolean;
  /** Triangles the last shadow redraw drew, for the stats. */
  shadowTriangles = 0;

  constructor(
    readonly map: Heightmap,
    private readonly preset: QualityPreset,
    options: { fovY?: number; shadowCull?: boolean } = {},
  ) {
    this.shadowCull =
      options.shadowCull ?? (preset.shadows.mapSize > 0 && preset.shadows.cascades === 1);
    const q = gridQuadsFor(preset);
    this.quadtree = new TerrainQuadtree(map, q);
    this.pixelError = preset.terrainErrorPx;
    this.fovY = options.fovY ?? (70 * Math.PI) / 180;
    this.quadtree.setLod(this.lodSettings());

    this.heightTex = new DataTexture(map.heights, map.width, map.depth, RedFormat, FloatType);
    this.heightTex.magFilter = NearestFilter;
    this.heightTex.minFilter = NearestFilter;
    this.heightTex.generateMipmaps = false;
    this.heightTex.needsUpdate = true;

    this.normalTex = new DataTexture(
      bakeNormalsRG8(map),
      map.width,
      map.depth,
      RGFormat,
      UnsignedByteType,
    );
    this.normalTex.magFilter = LinearFilter;
    this.normalTex.minFilter = LinearMipmapLinearFilter;
    this.normalTex.generateMipmaps = true;
    this.normalTex.anisotropy = preset.anisotropy;
    this.normalTex.needsUpdate = true;

    const geometry = gridGeometry(q);
    this.nodeAttr = new InstancedBufferAttribute(this.selection.nodes, 4);
    this.nodeAttr.setUsage(DynamicDrawUsage);
    this.morphAttr = new InstancedBufferAttribute(this.selection.morph, 2);
    this.morphAttr.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aNode', this.nodeAttr);
    geometry.setAttribute('aMorph', this.morphAttr);
    geometry.instanceCount = 0;

    this.mesh = new Mesh(geometry, this.buildMaterial(q));
    this.mesh.name = 'terrain';
    this.mesh.frustumCulled = false; // the quadtree culls per node
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    // The shadow pass redraws the same instanced mesh: with the selection ordered so the nodes that
    // reach the shadow box come first, it draws only those (the rest would be clipped anyway).
    this.mesh.onBeforeShadow = () => {
      if (this.shadowNodes >= 0) {
        geometry.instanceCount = this.shadowNodes;
        this.shadowTriangles = this.shadowNodes * q * q * 2;
      }
    };
    this.mesh.onAfterShadow = () => {
      geometry.instanceCount = this.selection.count;
    };
  }

  /** Selects nodes for this camera and uploads them. Call once per frame before rendering. */
  update(camera: PerspectiveCamera, footprint?: Readonly<ShadowFootprint> | null): void {
    if (this.frozen) return;
    const t0 = performance.now();
    const fov = (camera.fov * Math.PI) / 180;
    if (Math.abs(fov - this.fovY) > 1e-4) {
      this.fovY = fov;
      this.quadtree.setLod(this.lodSettings());
    }
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    const pos: [number, number, number] = [e[12]!, e[13]!, e[14]!];
    frustumPlanes(
      pos,
      [-e[8]!, -e[9]!, -e[10]!],
      [e[4]!, e[5]!, e[6]!],
      fov,
      camera.aspect,
      camera.near,
      camera.far,
      this.planes,
    );
    this.cameraPos.value.set(pos[0], pos[1], pos[2]);
    const sel = this.quadtree.select(pos[0], pos[1], pos[2], this.planes, this.selection);
    this.mesh.geometry.instanceCount = sel.count;
    this.nodeAttr.clearUpdateRanges();
    this.nodeAttr.addUpdateRange(0, sel.count * 4);
    this.nodeAttr.needsUpdate = true;
    this.morphAttr.clearUpdateRanges();
    this.morphAttr.addUpdateRange(0, sel.count * 2);
    this.morphAttr.needsUpdate = true;
    this.shadowNodes =
      this.shadowCull && footprint && footprint.half > 0 ? this.orderForShadow(footprint) : -1;
    this.selectMs = performance.now() - t0;
  }

  /**
   * Moves the nodes whose box can fall inside the shadow square (in the light's axes) to the front
   * of the selection, keeping their morph values with them; returns how many there are. The test
   * is exact for a box, so nothing a shadow map could show is dropped (3 m of slack for the
   * vertex displacement at the seams).
   */
  private orderForShadow(fp: Readonly<ShadowFootprint>): number {
    const sel = this.selection;
    const nodes = sel.nodes;
    const morph = sel.morph;
    const map = this.map;
    const slack = 3;
    const lo = this.quadtree;
    const bounds = this.shadowBounds;
    let w = 0;
    for (let i = 0; i < sel.count; i++) {
      const n = i * 4;
      const x0 = nodes[n]!;
      const z0 = nodes[n + 1]!;
      const size = nodes[n + 2]!;
      const level = nodes[n + 3]!;
      const ix = Math.round((x0 - map.originX) / size);
      const iz = Math.round((z0 - map.originZ) / size);
      // A node that is not a real quadtree node (a child drawn at its parent's detail) still has
      // bounds at its own level.
      const b = lo.nodeBounds(level, ix, iz, bounds);
      let rMin = Infinity;
      let rMax = -Infinity;
      let uMin = Infinity;
      let uMax = -Infinity;
      for (let c = 0; c < 8; c++) {
        const x = c & 1 ? b[3]! : b[0]!;
        const y = c & 2 ? b[4]! : b[1]!;
        const z = c & 4 ? b[5]! : b[2]!;
        const r = fp.rx * x + fp.rz * z;
        const u = fp.ux * x + fp.uy * y + fp.uz * z;
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
      }
      const h = fp.half + slack;
      const inside =
        rMax >= fp.cr - h && rMin <= fp.cr + h && uMax >= fp.cu - h && uMin <= fp.cu + h;
      if (!inside) continue;
      if (w !== i) {
        const m = w * 4;
        for (let k = 0; k < 4; k++) {
          const t = nodes[m + k]!;
          nodes[m + k] = nodes[n + k]!;
          nodes[n + k] = t;
        }
        const t0 = morph[w * 2]!;
        const t1 = morph[w * 2 + 1]!;
        morph[w * 2] = morph[i * 2]!;
        morph[w * 2 + 1] = morph[i * 2 + 1]!;
        morph[i * 2] = t0;
        morph[i * 2 + 1] = t1;
      }
      w++;
    }
    return w;
  }

  /** The Float32 height texture (metres), for the grass and the water. */
  get heightTexture(): DataTexture {
    return this.heightTex;
  }

  setPixelError(px: number): void {
    this.pixelError = px;
    this.quadtree.setLod(this.lodSettings());
  }

  set levelColors(on: boolean) {
    this.showLevels.value = on ? 1 : 0;
  }

  get levelColors(): boolean {
    return this.showLevels.value === 1;
  }

  /**
   * The ground in winter: `dormant` fades the green to dead tan grass, `snow` lays snow on the
   * flat ground (steep slopes and the valley floor keep showing earth). Both 0 = the summer look.
   */
  setWinter(dormant: number, snow: number): void {
    this.ground.dormant.value = Math.min(1, Math.max(0, dormant));
    this.ground.snow.value = Math.min(1, Math.max(0, snow));
  }

  stats(): TerrainStats {
    const n = this.selection.count;
    const q = this.quadtree.gridQuads;
    return {
      nodes: n,
      perLevel: [...this.selection.perLevel],
      draws: n > 0 ? 1 + (this.mesh.castShadow ? 1 : 0) : 0,
      triangles: n * q * q * 2,
      gridQuads: q,
      pixelError: this.pixelError,
      selectMs: Math.round(this.selectMs * 1000) / 1000,
    };
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.heightTex.dispose();
    this.normalTex.dispose();
    this.ground.dispose();
  }

  private lodSettings(): { pixelError: number; screenHeight: number; fovY: number } {
    return {
      pixelError: this.pixelError,
      screenHeight: this.preset.outputHeight,
      fovY: this.fovY,
    };
  }

  private buildMaterial(gridQuads: number): MeshStandardNodeMaterial {
    const map = this.map;
    const heightTex = this.heightTex;
    const origin = vec2(map.originX, map.originZ);
    const invSpacing = float(1 / map.spacing);

    const heightAt = makeHeightAt(map, heightTex);

    const node = attribute('aNode', 'vec4');
    const morph = attribute('aMorph', 'vec2');
    const halfGrid = float(gridQuads / 2);
    const gridPos = positionGeometry.xz;
    const size = node.z;
    const world0 = node.xy.add(gridPos.mul(size));
    // Morph by distance to the main camera (a uniform, so the shadow pass, which renders
    // from the light, builds exactly the same surface).
    const dist = this.cameraPos.distance(vec3(world0.x, heightAt(world0), world0.y));
    const k = clamp(dist.sub(morph.x).div(max(morph.y.sub(morph.x), 0.001)), 0, 1);
    // Odd grid vertices slide onto the coarser grid as k goes 0 -> 1.
    const frac = fract(gridPos.mul(halfGrid)).div(halfGrid);
    const xz = world0.sub(frac.mul(size).mul(k));
    const position = vec3(xz.x, heightAt(xz), xz.y);
    const vMorph = varying(k, 'vTerrainMorph');
    const vLevel = varying(node.w, 'vTerrainLevel');

    // World normal from the baked RG8 map (texel centres at (i + 0.5) / width).
    const normalUv = positionWorld.xz
      .sub(origin)
      .mul(invSpacing)
      .add(0.5)
      .div(vec2(map.width, map.depth));
    const rg = texture(this.normalTex, normalUv).xy.mul(2).sub(1);
    const nWorld = vec3(rg.x, sqrt(max(float(1).sub(rg.dot(rg)), 0.0001)), rg.y).normalize();

    const g = this.ground;
    const detailed = this.preset.id !== 'low';
    const xzWorld = positionWorld.xz as unknown as Node<'vec2'>;
    const samples = groundSamples(xzWorld, detailed);
    const slope = float(1).sub(nWorld.y); // 0 flat .. 1 vertical
    const mask = g.maskAt(xzWorld);
    const { broad, patch, fine } = samples;
    // Ragged edges: the mask is a metre to a texel, the noise breaks its outline up.
    const ragged = fine.g.sub(0.5).mul(0.7).add(fine.b.sub(0.5).mul(0.35));
    const road = smoothstep(0.3, 0.7, mask.r.add(ragged));
    const trodden = smoothstep(0.2, 0.8, mask.g.add(ragged.mul(1.2)));
    const snowW = snowAt(samples, g.snow as unknown as Node<'float'>, road, slope);
    const wet = smoothstep(0.75, 0.05, positionWorld.y.sub(g.waterLevel));

    const albedo = Fn(() => {
      const h = positionWorld.y;
      const grain = fine.b;
      const speck = grain.mul(0.45).add(0.775);
      const grass = grassColour(samples, g.dormant as unknown as Node<'float'>);
      // Higher ground is drier and paler; the valley floor darker and wetter.
      const dry = mix(grass, color(0x8a7f4e), smoothstep(6, 18, h).mul(0.4));
      const damp = mix(dry, color(0x3f4a2a), smoothstep(-4, -9, h).mul(0.7));
      const soil = mix(color(0x55432f), color(0x75604a), fine.g);
      const pebbled = mix(soil, color(0x7b7264), smoothstep(0.82, 0.97, grain).mul(0.7));
      const green = mix(
        damp,
        mix(color(0x4f612e), color(0x687538), fine.g),
        mask.b.mul(0.6).mul(float(1).sub(g.dormant.mul(0.7))),
      );
      const earth = max(bareness(samples).mul(0.7).mul(float(1).sub(mask.b)), trodden.mul(0.85));
      const turf = mix(green.mul(speck), pebbled.mul(speck), earth);
      // Packed road: paler than the fields' soil, darker where water stands.
      const metalled = mix(color(0x6a563e), color(0x8a7556), patch.g.mul(0.6).add(fine.g.mul(0.4)));
      const roadCol = mix(metalled, color(0x3f3326), smoothstep(0.62, 0.8, patch.r).mul(0.7));
      const paved = mix(
        turf,
        mix(roadCol, color(0x8a806f), smoothstep(0.84, 0.98, grain).mul(0.6)).mul(speck),
        road,
      );
      const dirtW = smoothstep(0.08, 0.16, slope.add(fine.g.sub(0.5).mul(0.08)));
      const dirt = mix(paved, pebbled.mul(speck), dirtW);
      const rock = mix(
        dirt,
        mix(color(0x645f56), color(0x8a867c), fine.g).mul(speck),
        smoothstep(0.22, 0.32, slope.add(grain.sub(0.5).mul(0.14))),
      );
      const shore = rock.mul(float(1).sub(wet.mul(0.45)));
      // Snow lies brighter on the drifts and bluer in the hollows.
      const snowColour = mix(
        color(0xc6d2e0),
        color(0xf0f3f5),
        smoothstep(0.25, 0.7, patch.g.mul(0.6).add(broad.r.mul(0.4))),
      ).mul(grain.mul(0.1).add(0.95));
      const snowy = mix(shore, snowColour, snowW);
      const levels = [0xd04040, 0xd0a040, 0x50c050, 0x4090d0, 0xa060d0, 0xe0e0e0].map((c) => {
        const { r, g, b } = new Color(c);
        return vec3(r, g, b);
      });
      let debug: Node<'vec3'> = levels[levels.length - 1]!;
      for (let l = levels.length - 2; l >= 0; l--) {
        debug = mix(levels[l]!, debug, smoothstep(l + 0.5, l + 0.5001, vLevel));
      }
      const tinted = mix(debug, color(0x101010), vMorph.mul(0.5));
      return mix(snowy, tinted, this.showLevels);
    })();

    // Close-up bumps from the noise slope, gone by 45 m (mip levels flatten them anyway).
    let normal: Node<'vec3'> = nWorld;
    if (detailed) {
      const bump = texture(groundMaps().detail, xzWorld.mul(1 / FINE_TILE))
        .xy.mul(2)
        .sub(1);
      const strength = mix(float(0.75), float(0.25), snowW)
        .mul(float(1).sub(wet.mul(0.6)))
        .mul(float(1).sub(smoothstep(18, 45, this.cameraPos.distance(positionWorld))));
      normal = vec3(
        nWorld.x.add(bump.x.mul(strength)),
        nWorld.y,
        nWorld.z.add(bump.y.mul(strength)),
      ).normalize();
    }

    const material = new MeshStandardNodeMaterial({ metalness: 0 });
    material.name = 'terrain';
    material.positionNode = position;
    material.normalNode = transformNormalToView(normal);
    material.colorNode = albedo;
    material.roughnessNode = mix(mix(float(0.95), float(0.72), snowW), float(0.45), wet);
    return material;
  }
}

/** Grid of (q + 1)^2 vertices over [0, 1]^2 in XZ, split like Rapier's heightfield cells. */
function gridGeometry(q: number): InstancedBufferGeometry {
  const n = q + 1;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3;
      pos[k] = i / q;
      pos[k + 2] = j / q;
    }
  }
  const index = new Uint16Array(q * q * 6);
  let t = 0;
  for (let j = 0; j < q; j++) {
    for (let i = 0; i < q; i++) {
      const v00 = j * n + i;
      const v10 = v00 + 1;
      const v01 = v00 + n;
      const v11 = v01 + 1;
      // Diagonal v10-v01, counter-clockwise seen from above.
      index.set([v00, v01, v10, v10, v01, v11], t);
      t += 6;
    }
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export { MAX_NODES };
