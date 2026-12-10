/**
 * The mood sky (ART-12 look, E-22 engine): a gradient dome, the 2400-star catalogue, the
 * Milky Way haze, the moon at its display scale and a sun glow. Everything lives in one group
 * that follows the camera and scales with the far plane, so it needs no far-plane care.
 *
 * Draw order and depth. The dome is opaque, drawn first, depth test and write off. Stars, haze,
 * moon and sun glow are additive, depth tested against the scene (they sit just inside the far
 * plane, so terrain always hides them) and never write depth.
 *
 * Stars. THREE.Points cannot be larger than one pixel on the WebGPU backend, so the catalogue
 * is one instanced `Sprite` with `PointsNodeMaterial` (a screen-size quad per star, 1.2 to
 * 2.6 render pixels, additive): one draw on both backends.
 *
 * Colour path. Everything here is scene-referred like the terrain and fog: it goes through
 * the same exposure, AgX tone mapping and grade, so the horizon blends into the fog colour
 * the same way at every mood.
 */
import {
  AdditiveBlending,
  BackSide,
  Color,
  Group,
  InstancedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointsNodeMaterial,
  SRGBColorSpace,
  SphereGeometry,
  Sprite,
  Texture,
  Vector3,
  type Node,
} from 'three/webgpu';
import {
  clamp,
  float,
  instancedBufferAttribute,
  length,
  mix,
  positionLocal,
  pow,
  screenDPR,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { azElToDir, type Look, type StarCatalogue } from './sky-data';

/** Sky objects sit at this share of the far plane (terrain is never farther). */
const SKY_RADIUS = 0.985;
/** The unit-sphere distance of the sun and moon planes (the art sheet's 0.95). */
const BODY_DISTANCE = 0.95;
const MOON_GAIN = 1;
const SUN_GLOW_GAIN = 1;
const STAR_GAIN = 0.95;

export interface SkyDomeOptions {
  stars: StarCatalogue | null;
  /** Moon atlas display scale (`textures.moon.recommendedDisplayScale`). */
  moonScale: number;
  moonAngularDiameterDeg: number;
}

export interface SkyDomeStats {
  stars: number;
  starOpacity: number;
  hazeOpacity: number;
  moon: boolean;
  moonCell: number;
  sunGlow: boolean;
  radius: number;
}

export class SkyDome {
  readonly group = new Group();
  private readonly zenith = uniform(new Color());
  private readonly horizon = uniform(new Color());
  private readonly starOpacity = uniform(0);
  private readonly hazeUniform = uniform(0);
  private readonly moonStrength = uniform(0);
  private readonly moonCell = uniform(0);
  private readonly moonCols = uniform(2);
  private readonly glowStrength = uniform(0);
  private readonly glowColor = uniform(new Color(1, 0.9, 0.7));
  private readonly dome: Mesh;
  private readonly starSprite: Sprite | null;
  private haze: Mesh | null = null;
  private readonly moon: Mesh;
  private readonly glow: Mesh;
  private hazeOpacityValue = 0;
  private starsOn = true;
  private hazeOn = true;
  private moonOn = true;
  private lastCell = -1;
  private readonly moonSize: number;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(private readonly options: SkyDomeOptions) {
    this.group.name = 'mood-sky';
    this.group.matrixAutoUpdate = true;

    // Gradient dome: horizon colour at and below the horizon, zenith overhead (sqrt ramp).
    const domeMaterial = new MeshBasicNodeMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const up = clamp(positionLocal.normalize().y, 0, 1);
    domeMaterial.colorNode = mix(this.horizon, this.zenith, pow(up, float(0.5)));
    this.dome = new Mesh(new SphereGeometry(SKY_RADIUS, 32, 16), domeMaterial);
    this.dome.renderOrder = -100;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);
    this.disposables.push(domeMaterial, this.dome.geometry);

    this.starSprite =
      options.stars && options.stars.count > 0 ? this.makeStars(options.stars) : null;
    if (this.starSprite) this.group.add(this.starSprite);

    // Moon: a plane on the sky sphere, two atlas cells (waning phases). The sprite is twice
    // the lit disc in angular size so a glow ring fits (the atlas note).
    const angle = options.moonAngularDiameterDeg * options.moonScale * 2;
    this.moonSize = 2 * BODY_DISTANCE * SKY_RADIUS * Math.tan((angle * Math.PI) / 360);
    this.moon = new Mesh(new PlaneGeometry(1, 1), this.makeFlatMaterial());
    this.moon.visible = false;
    this.moon.renderOrder = -80;
    this.moon.frustumCulled = false;
    this.moon.scale.setScalar(this.moonSize);
    this.group.add(this.moon);
    this.disposables.push(this.moon.geometry);

    this.glow = new Mesh(new PlaneGeometry(1, 1), this.makeGlowMaterial());
    this.glow.visible = false;
    this.glow.renderOrder = -79;
    this.glow.frustumCulled = false;
    this.group.add(this.glow);
    this.disposables.push(this.glow.geometry);
  }

  private makeStars(cat: StarCatalogue): Sprite {
    const material = new PointsNodeMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    material.sizeAttenuation = false;
    const pos = new InstancedBufferAttribute(
      cat.dirs.map((v) => v * SKY_RADIUS),
      3,
    );
    const size = new InstancedBufferAttribute(cat.sizes, 1);
    const col = new InstancedBufferAttribute(cat.colors, 3);
    material.positionNode = instancedBufferAttribute(pos);
    // The size is in render pixels; PointsNodeMaterial multiplies by the pixel ratio.
    material.sizeNode = (instancedBufferAttribute(size, 'float') as unknown as Node<'float'>).div(
      screenDPR,
    );
    const d = length(uv().sub(0.5)).mul(2);
    const falloff = smoothstep(1.0, 0.15, d);
    const colour = instancedBufferAttribute(col, 'vec3') as unknown as Node<'vec3'>;
    material.colorNode = vec4(colour.mul(this.starOpacity), falloff);
    const sprite = new Sprite(material);
    sprite.count = cat.count;
    sprite.frustumCulled = false;
    sprite.renderOrder = -90;
    sprite.name = 'stars';
    this.disposables.push(material);
    return sprite;
  }

  private makeFlatMaterial(): MeshBasicNodeMaterial {
    // The map is attached by `setTextures`; until then the plane is invisible (strength 0).
    const m = new MeshBasicNodeMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    m.colorNode = vec4(0, 0, 0, 0);
    this.disposables.push(m);
    return m;
  }

  private makeGlowMaterial(): MeshBasicNodeMaterial {
    const m = new MeshBasicNodeMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const r = length(uv().sub(0.5)).mul(2);
    const halo = pow(clamp(float(1).sub(r), 0, 1), float(3.2));
    const core = smoothstep(0.12, 0.0, r);
    const a = clamp(halo.mul(0.8).add(core.mul(0.6)), 0, 1);
    const tint = mix(
      vec3(1, 0.98, 0.92),
      this.glowColor as unknown as Node<'vec3'>,
      smoothstep(0.05, 0.45, r),
    );
    m.colorNode = vec4(tint, a.mul(this.glowStrength));
    this.disposables.push(m);
    return m;
  }

  /** Attaches the KTX2 textures once they are loaded (either may be missing). */
  setTextures(textures: { milkyway?: Texture | null; moon?: Texture | null }): void {
    if (textures.milkyway) {
      const tex = textures.milkyway;
      tex.colorSpace = SRGBColorSpace;
      const material = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: BackSide,
        fog: false,
      });
      material.colorNode = vec4(texture(tex).rgb, this.hazeUniform);
      const haze = new Mesh(new SphereGeometry(SKY_RADIUS * 0.99, 32, 16), material);
      haze.scale.x = -1; // equirect seen from inside, same orientation as the art sheets
      haze.renderOrder = -95;
      haze.frustumCulled = false;
      haze.name = 'milky-way';
      this.haze?.removeFromParent();
      this.haze = haze;
      this.group.add(haze);
      this.disposables.push(material, haze.geometry, tex);
      this.applyHaze();
    }
    if (textures.moon) {
      const tex = textures.moon;
      tex.colorSpace = SRGBColorSpace;
      const m = this.moon.material as MeshBasicNodeMaterial;
      const u = uv().x.add(this.moonCell).div(this.moonCols);
      const v = float(1).sub(uv().y);
      const s = texture(tex, vec2(u, v));
      m.colorNode = vec4(s.rgb.mul(this.moonStrength), s.a);
      m.needsUpdate = true;
      this.disposables.push(tex);
    }
  }

  private applyHaze(): void {
    this.hazeUniform.value = this.hazeOn ? this.hazeOpacityValue : 0;
  }

  /** Switches (debug panel, tests). */
  setLayers(layers: { stars?: boolean; haze?: boolean; moon?: boolean }): void {
    if (layers.stars !== undefined) this.starsOn = layers.stars;
    if (layers.haze !== undefined) this.hazeOn = layers.haze;
    if (layers.moon !== undefined) this.moonOn = layers.moon;
    if (this.lastLook) this.apply(this.lastLook);
  }

  get layers(): { stars: boolean; haze: boolean; moon: boolean } {
    return { stars: this.starsOn, haze: this.hazeOn, moon: this.moonOn };
  }

  private lastLook: Look | null = null;

  /** Applies a look: gradient, star and haze opacity, the sun or the moon in its place. */
  apply(look: Look): void {
    this.lastLook = look;
    this.zenith.value.setRGB(...look.zenith, SRGBColorSpace);
    this.horizon.value.setRGB(...look.horizon, SRGBColorSpace);
    const stars = Math.max(0, look.stars);
    this.starOpacity.value = this.starsOn ? Math.min(1, stars * 1.3) * STAR_GAIN : 0;
    if (this.starSprite) this.starSprite.visible = this.starsOn && stars > 0.002;
    this.hazeOpacityValue = Math.min(1, stars);
    if (this.haze) this.haze.visible = this.hazeOn && stars > 0.002;
    this.applyHaze();

    const [x, y, z] = azElToDir(look.azimuthDeg, look.elevationDeg);
    const dist = SKY_RADIUS * BODY_DISTANCE;
    if (look.body === 'moon') {
      this.glow.visible = false;
      this.moon.visible = this.moonOn;
      this.moon.position.set(x * dist, y * dist, z * dist);
      this.moon.lookAt(0, 0, 0);
      this.moonStrength.value = MOON_GAIN * look.bodyStrength;
      if (look.moonCell !== this.lastCell) {
        this.lastCell = look.moonCell;
        this.moonCell.value = Math.max(0, look.moonCell);
        this.moonCols.value = look.moonCols;
      }
    } else {
      this.moon.visible = false;
      const low = 1 - smoothstep01(8, 16, look.elevationDeg);
      const size = SKY_RADIUS * (0.3 + 0.25 * low);
      this.glow.scale.setScalar(size);
      this.glow.position.set(x * dist, y * dist, z * dist);
      this.glow.lookAt(0, 0, 0);
      this.glowColor.value.setRGB(...look.lightColor, SRGBColorSpace);
      this.glowStrength.value =
        SUN_GLOW_GAIN *
        (0.55 + 0.35 * low) *
        smoothstep01(-4, 1, look.elevationDeg) *
        look.bodyStrength;
      this.glow.visible = this.glowStrength.value > 0.01;
    }
  }

  /** Centres the sky on the camera and scales it to the far plane (called every frame). */
  follow(camera: PerspectiveCamera): void {
    this.group.position.copy(camera.position);
    this.group.scale.setScalar(camera.far);
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }

  get visible(): boolean {
    return this.group.visible;
  }

  stats(): SkyDomeStats {
    return {
      stars: this.starSprite?.visible ? (this.options.stars?.count ?? 0) : 0,
      starOpacity: Math.round(this.starOpacity.value * 100) / 100,
      hazeOpacity: this.haze?.visible ? Math.round(this.hazeOpacityValue * 100) / 100 : 0,
      moon: this.moon.visible,
      moonCell: this.lastCell,
      sunGlow: this.glow.visible,
      radius: this.group.scale.x,
    };
  }

  /** Where the sun or moon is on screen's unit sphere (tests, debug). */
  bodyDirection(): Vector3 | null {
    const body = this.moon.visible ? this.moon : this.glow.visible ? this.glow : null;
    return body ? body.position.clone().normalize() : null;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const d of this.disposables.splice(0)) d.dispose();
  }
}

function smoothstep01(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
