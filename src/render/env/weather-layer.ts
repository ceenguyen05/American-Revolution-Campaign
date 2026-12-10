/**
 * Rain and snow as one screen-space layer (E-25). Each is a single full-screen quad drawn at the
 * end of the scene pass with a procedural pattern: slanted streaks for rain, soft round flakes for
 * snow, three parallax layers each (near and large, far and fine). No particles, no textures, no
 * depth reads: the cost is the fill of one translucent quad (measured in docs/qa/perf-baseline-low.md),
 * and nothing is drawn at all while the amount is zero (the mesh is hidden, not faded).
 *
 * It sits in front of the whole picture, so a wall in front of the camera does not stop it; that is
 * the usual price of the cheap version and reads fine at first-person speeds.
 */
import {
  AddEquation,
  CustomBlending,
  Mesh,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  SrcAlphaFactor,
  Vector3,
  type Node,
  type Scene,
} from 'three/webgpu';
import {
  abs,
  clamp,
  dot,
  float,
  floor,
  fract,
  length,
  max,
  positionGeometry,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

type F = Node<'float'>;
type V2 = Node<'vec2'>;

const hash = (p: V2, seed: number): F =>
  fract(sin(dot(p.add(seed), vec2(127.1, 311.7))).mul(43758.5453));

export interface PrecipStats {
  rain: number;
  snow: number;
  drawn: number;
}

export class PrecipLayer {
  private readonly time = uniform(0);
  private readonly aspect = uniform(16 / 9);
  private readonly rainAmount = uniform(0);
  private readonly snowAmount = uniform(0);
  private readonly tint = uniform(new Vector3(0.5, 0.52, 0.56));
  private readonly rainMesh: Mesh;
  private readonly snowMesh: Mesh;
  private rainValue = 0;
  private snowValue = 0;
  private readonly disposables: Array<{ dispose(): void }> = [];

  /**
   * `particleLayer`: the quads go into the reduced-resolution particle scene (Low), which composites
   * as `scene * (1 - a) + rgb`, so they blend the same way the smoke does; they cost a quarter of
   * the fill there. Otherwise they draw in the scene pass with ordinary alpha blending.
   */
  constructor(private readonly options: { particleLayer?: boolean } = {}) {
    const geometry = new PlaneGeometry(2, 2);
    this.disposables.push(geometry);
    this.rainMesh = this.makeMesh(geometry, 'rain', this.rainNode());
    this.snowMesh = this.makeMesh(geometry, 'snow', this.snowNode());
  }

  private makeMesh(geometry: PlaneGeometry, name: string, colour: Node<'vec4'>): Mesh {
    const material = new MeshBasicNodeMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    // Clip space straight through: the quad covers the screen whatever the camera does.
    if (this.options.particleLayer) {
      material.blending = CustomBlending;
      material.blendEquation = AddEquation;
      material.blendSrc = SrcAlphaFactor;
      material.blendDst = OneMinusSrcAlphaFactor;
      material.blendSrcAlpha = OneFactor;
      material.blendDstAlpha = OneMinusSrcAlphaFactor;
    }
    material.vertexNode = vec4(positionGeometry.x, positionGeometry.y, 0, 1);
    material.colorNode = colour;
    const mesh = new Mesh(geometry, material);
    mesh.name = `weather-${name}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1000;
    mesh.visible = false;
    this.disposables.push(material);
    return mesh;
  }

  private rainNode(): Node<'vec4'> {
    const u = uv();
    const layer = (
      cols: number,
      rows: number,
      speed: number,
      slant: number,
      len: number,
      width: number,
      alpha: number,
      seed: number,
    ): F => {
      const p = vec2(
        u.x
          .mul(this.aspect)
          .mul(cols)
          .add(u.y.mul(rows * slant)),
        u.y.mul(rows).add(this.time.mul(speed)),
      );
      const cell = floor(p);
      const f = fract(p);
      const h1 = hash(cell, seed);
      const h2 = fract(h1.mul(37.719).add(0.31));
      const h3 = fract(h1.mul(91.413).add(0.77));
      // A share of the cells carry a streak; the share grows with the amount.
      const present = step(float(1).sub(this.rainAmount.mul(0.4).add(0.08)), h1);
      const dx = abs(f.x.sub(h2.mul(0.5).add(0.25)));
      const body = smoothstep(width, 0, dx);
      const l = h3.mul(0.4).add(0.6).mul(len);
      const tail = clamp(float(1).sub(f.y.div(l)), 0, 1).mul(step(f.y, l));
      return present.mul(body).mul(tail).mul(alpha);
    };
    const a = layer(140, 18, 24, 0.12, 0.8, 0.12, 0.5, 0)
      .add(layer(80, 10, 18, 0.12, 0.85, 0.1, 0.75, 7))
      .add(layer(38, 5, 13, 0.12, 0.9, 0.09, 1, 13));
    return vec4(
      vec3(this.tint.x, this.tint.y, this.tint.z),
      clamp(a.mul(this.rainAmount.mul(0.6).add(0.4)), 0, 0.85),
    );
  }

  private snowNode(): Node<'vec4'> {
    const u = uv();
    const layer = (cols: number, speed: number, size: number, alpha: number, seed: number): F => {
      const rows = float(cols).div(this.aspect);
      const drift = sin(this.time.mul(0.6).add(u.y.mul(3)).add(seed)).mul(0.8);
      const p = vec2(
        u.x.mul(this.aspect).mul(cols).add(drift),
        u.y.mul(rows).add(this.time.mul(speed)),
      );
      const cell = floor(p);
      const f = fract(p);
      const h1 = hash(cell, seed);
      const h2 = fract(h1.mul(37.719).add(0.31));
      const h3 = fract(h1.mul(91.413).add(0.77));
      const present = step(float(1).sub(this.snowAmount.mul(0.35).add(0.05)), h1);
      const r = h3.mul(0.12).add(0.1).mul(size);
      const d = length(f.sub(vec2(h2.mul(0.6).add(0.2), h3.mul(0.6).add(0.2))));
      return present.mul(smoothstep(r, r.mul(0.35), d)).mul(alpha);
    };
    const a = layer(110, 1.2, 1, 0.6, 3)
      .add(layer(60, 2.2, 1.1, 0.8, 9))
      .add(layer(28, 3.4, 1.2, 1, 21));
    return vec4(
      vec3(max(this.tint.x, 0.0), max(this.tint.y, 0.0), max(this.tint.z, 0.0)),
      clamp(a.mul(this.snowAmount), 0, 0.9),
    );
  }

  /** Adds the two quads to a scene (hidden until an amount is set): the particle scene or the main one. */
  addTo(scene: Scene): void {
    scene.add(this.rainMesh, this.snowMesh);
  }

  /** `rain` and `snow` 0..1; `tint` the streak colour (scene-referred, follows the light). */
  set(rain: number, snow: number, tint: readonly [number, number, number]): void {
    this.rainValue = rain;
    this.snowValue = snow;
    this.rainAmount.value = rain;
    this.snowAmount.value = snow;
    this.tint.value.set(tint[0], tint[1], tint[2]);
    this.rainMesh.visible = rain > 0.01;
    this.snowMesh.visible = snow > 0.01;
  }

  /** Per frame: the pattern clock (real seconds) and the camera aspect. */
  update(seconds: number, aspect: number): void {
    if (!this.rainMesh.visible && !this.snowMesh.visible) return;
    this.time.value = seconds;
    this.aspect.value = aspect;
  }

  stats(): PrecipStats {
    return {
      rain: Math.round(this.rainValue * 100) / 100,
      snow: Math.round(this.snowValue * 100) / 100,
      drawn: (this.rainMesh.visible ? 1 : 0) + (this.snowMesh.visible ? 1 : 0),
    };
  }

  dispose(): void {
    this.rainMesh.removeFromParent();
    this.snowMesh.removeFromParent();
    for (const d of this.disposables.splice(0)) d.dispose();
  }
}
