/**
 * Sky, sun and atmosphere. The analytic sky (Preetham) and the sun light share one sun
 * direction from `sun.ts`; height fog is the main atmosphere on every preset. Above Low the
 * fog brightens toward the sun (or moon) and the shadow box sits ahead of the camera.
 */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Node,
  type Scene,
} from 'three/webgpu';
import {
  cameraPosition,
  color,
  float,
  fog,
  max,
  min,
  mix,
  positionView,
  positionWorld,
  pow,
  smoothstep,
  uniform,
  vec4,
} from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import type { QualityPreset } from '../core/presets';
import type { SunPosition } from './sun';

/** Distance from the shadow-box centre to the light, metres. */
const SUN_DISTANCE = 150;
/**
 * The shadow box is this share of the preset's shadow distance to each side and is
 * pushed ahead of the camera by `SHADOW_AHEAD` of that half width: about the same reach forward
 * with much finer texels, and fewer casters behind the player.
 */
const SHADOW_FIT = 0.6;
/** The last metres of the map fade into the haze (above Low). */
const EDGE_HAZE_M = 160;
/** The edge haze starts this far from the camera and is whole at the second distance, m. */
const EDGE_HAZE_NEAR_M = 25;
const EDGE_HAZE_FULL_M = 90;
const SHADOW_AHEAD = 0.7;
/** Longest a Low or Medium shadow map is reused: every second frame at 60 fps, every frame at 30. */
const SHADOW_MIN_INTERVAL_MS = 24;

export interface FogSettings {
  /** Density of the height fog (the formula grows with distance squared; keep it small). */
  density: number;
  /** Fog fills everything below this height, metres. */
  height: number;
}

/**
 * What a mood sky (E-22, `render/env`) drives: the light, the hemisphere and the fog. Colours
 * are sRGB 0..1. While one is set the analytic sky is hidden and `setSun` is ignored.
 */
export interface SkyLook {
  direction: { x: number; y: number; z: number };
  elevationDeg: number;
  lightColor: readonly [number, number, number];
  lightIntensity: number;
  hemiSky: readonly [number, number, number];
  hemiGround: readonly [number, number, number];
  hemiIntensity: number;
  /** Neutral fill light standing in for the mood's environment-map ambient (`envIntensity`). */
  fillColor: readonly [number, number, number];
  fillIntensity: number;
  fogColor: readonly [number, number, number];
  fogDensity: number;
  fogHeight: number;
}

/**
 * What the analytic sky takes from a weather (E-25; the mood sky gets the same numbers through its
 * look, see render/env/weather.ts, which this is a subset of).
 */
export interface SkyWeather {
  cover: number;
  sunMul: number;
  hemiMul: number;
  fogMul: number;
  fogHeightMul: number;
  fogGrey: number;
  brightness: number;
}

const CLEAR_WEATHER: SkyWeather = {
  cover: 0,
  sunMul: 1,
  hemiMul: 1,
  fogMul: 1,
  fogHeightMul: 1,
  fogGrey: 0,
  brightness: 1,
};

export class SkyRig {
  readonly sky = new SkyMesh();
  readonly sun = new DirectionalLight(0xffffff, 3);
  readonly ambient = new HemisphereLight(0xbfd4ff, 0x4a3f30, 0.6);
  /** Mood fill (E-22); 0 on the analytic sky. */
  readonly fill = new AmbientLight(0xffffff, 0);
  readonly fogColor = uniform(new Color(0.7, 0.75, 0.82));
  readonly fogDensity = uniform(0.00025);
  /** The map-edge haze above Low (metres, and its share); live for `render diag edgehaze`. */
  readonly edgeHaze = {
    width: uniform(EDGE_HAZE_M),
    near: uniform(EDGE_HAZE_NEAR_M),
    full: uniform(EDGE_HAZE_FULL_M),
    strength: uniform(0.97),
  };
  readonly fogHeight = uniform(25);
  /** How far the analytic sky is washed toward the fog grey (cloud cover, E-25). */
  private readonly skyWash = uniform(0);
  /** The fog colour looking into the sun or moon, and the direction to it (above Low). */
  private readonly fogGlow = uniform(new Color(0.7, 0.75, 0.82));
  /** Where the map ends (world XZ); far away until a level sets it. */
  private readonly mapMin = uniform(new Vector2(-1e7, -1e7), 'vec2');
  private readonly mapMax = uniform(new Vector2(1e7, 1e7), 'vec2');
  private readonly glowDir = uniform(new Vector3(0, 1, 0), 'vec3');
  private readonly shadowHalfExtent: number;
  private readonly shadowAhead: number;
  private readonly shadowInterval: number;
  private lastShadowAt = Number.NEGATIVE_INFINITY;
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly centre = new Vector3();
  private readonly toLight = new Vector3();
  /** Where the sun's shadow box lies as of the last redraw (see `shadowFootprint`). */
  private readonly footprint: ShadowFootprint = {
    rx: 1,
    rz: 0,
    ux: 0,
    uy: 1,
    uz: 0,
    cr: 0,
    cu: 0,
    half: 0,
  };
  private readonly forward = new Vector3();
  private dir = { x: 0, y: 1, z: 0 };
  private elevationDeg = 90;
  private moodDriven = false;
  private weather: SkyWeather = CLEAR_WEATHER;
  private lastSun: SunPosition | null = null;
  private fogDensityBase = 0.00025;
  private fogHeightBase = 25;

  constructor(scene: Scene, preset: QualityPreset) {
    this.sky.scale.setScalar(1000);
    this.sky.material.fog = false;
    // E-25: overcast washes the whole analytic sky toward the fog grey (one mix, nothing when 0).
    const base = this.sky.material.colorNode as Node<'vec4'>;
    const grey = (this.fogColor as unknown as Node<'vec3'>).mul(1.2);
    this.sky.material.colorNode = vec4(mix(base.rgb, grey, this.skyWash), 1);
    scene.add(this.sky);

    // The box follows the camera on every preset: Low gave it the whole 100 m square centred on
    // the player (half of it behind), which was a third of the frame on the Jetson.
    this.shadowHalfExtent = preset.shadows.distance * SHADOW_FIT;
    this.shadowAhead = this.shadowHalfExtent * SHADOW_AHEAD;
    const fitted = preset.id !== 'low'; // sun glow in the haze and the edge fade stay above Low
    const s = this.sun.shadow;
    this.sun.castShadow = preset.shadows.mapSize > 0;
    s.mapSize.set(preset.shadows.mapSize, preset.shadows.mapSize);
    s.camera.left = -this.shadowHalfExtent;
    s.camera.right = this.shadowHalfExtent;
    s.camera.top = this.shadowHalfExtent;
    s.camera.bottom = -this.shadowHalfExtent;
    s.camera.near = 1;
    s.camera.far = SUN_DISTANCE * 2;
    // Below High the map is redrawn at most every SHADOW_MIN_INTERVAL_MS: casters are static or
    // slow, and the shadow pass was a third of the CPU and half the GPU time of a Low frame.
    this.shadowInterval =
      preset.id === 'low' || preset.id === 'medium' ? SHADOW_MIN_INTERVAL_MS : 0;
    s.autoUpdate = this.shadowInterval === 0;
    s.bias = -0.0005;
    s.normalBias = 0.02;
    scene.add(this.sun, this.sun.target, this.ambient, this.fill);

    let haze = color(this.fogColor) as unknown as Node<'vec3'>;
    if (fitted) {
      const toPoint = positionWorld.sub(cameraPosition).normalize();
      const facing = pow(toPoint.dot(this.glowDir).max(0), 5);
      haze = mix(haze, color(this.fogGlow), facing) as unknown as Node<'vec3'>;
    }
    // Height fog: three's formula, except that a camera above the fog layer sees it only along
    // the share of the ray that runs inside it. At eye level nothing changes; an aerial shot
    // keeps its town instead of a flat sheet of fog colour.
    const viewZ = positionView.z.negate();
    const below = this.fogHeight.sub(positionWorld.y).max(0);
    const share = below.div(max(cameraPosition.y.sub(positionWorld.y), below).max(0.001));
    const path = below.mul(viewZ).mul(share).mul(this.fogDensity);
    let factor = float(1).sub(path.mul(path).negate().exp()) as unknown as Node<'float'>;
    // Above Low the far end of the map also melts into the haze, so its edge does not show.
    if (fitted) {
      const far = preset.viewDistance;
      factor = max(factor, smoothstep(far * 0.35, far * 0.95, viewZ).mul(0.85));
      // The map is smaller than the view: its last 150 m melt into the haze, so the horizon is
      // haze and not a cut edge with sky showing behind it.
      const inset = min(
        min(positionWorld.x.sub(this.mapMin.x), this.mapMax.x.sub(positionWorld.x)),
        min(positionWorld.z.sub(this.mapMin.y), this.mapMax.y.sub(positionWorld.z)),
      );
      // Only what is far from the camera: a man 3 m away on the last stretch of the map (the M15
      // landing) is not part of the horizon, and used to be 97 % haze.
      factor = max(
        factor,
        float(1)
          .sub(smoothstep(0, this.edgeHaze.width, inset))
          .mul(smoothstep(this.edgeHaze.near, this.edgeHaze.full, viewZ))
          .mul(this.edgeHaze.strength),
      );
    }
    scene.fogNode = fog(haze, factor);
  }

  /**
   * The haze toward the light: the fog colour tinted by the light and brightened a little. A
   * multiple of the fog colour, so a bright overcast haze does not burn out.
   */
  private updateGlow(): void {
    const sun = this.sun;
    // Strong for a low sun, barely there under the moon.
    const k = 0.04 + 0.45 * smooth(0.6, 2.4, sun.intensity);
    const f = this.fogColor.value;
    this.fogGlow.value.setRGB(
      f.r * (1 + k * (sun.color.r * 1.45 - 1)),
      f.g * (1 + k * (sun.color.g * 1.3 - 1)),
      f.b * (1 + k * (sun.color.b * 1.1 - 1)),
    );
    this.glowDir.value.set(this.dir.x, this.dir.y, this.dir.z).normalize();
  }

  /** The ground's extent, so its far edge hazes out (above Low); `null` clears it. */
  setMapBounds(b: { minX: number; maxX: number; minZ: number; maxZ: number } | null): void {
    if (b) {
      this.mapMin.value.set(b.minX, b.minZ);
      this.mapMax.value.set(b.maxX, b.maxZ);
    } else {
      this.mapMin.value.set(-1e7, -1e7);
      this.mapMax.value.set(1e7, 1e7);
    }
  }

  get elevation(): number {
    return this.elevationDeg;
  }

  /** True while a mood sky drives the light (the analytic sky is hidden). */
  get moodActive(): boolean {
    return this.moodDriven;
  }

  /**
   * Hands the light, hemisphere and fog to a mood (`null` hands them back; call `setSun`
   * again afterwards, `RenderSystem.setSun({})` does).
   */
  setLook(look: SkyLook | null): void {
    this.moodDriven = look !== null;
    this.sky.visible = look === null;
    if (!look) {
      this.fill.intensity = 0;
      return;
    }
    this.fill.color.setRGB(...look.fillColor, SRGBColorSpace);
    this.fill.intensity = look.fillIntensity;
    this.dir = { ...look.direction };
    this.elevationDeg = look.elevationDeg;
    this.sky.sunPosition.value.set(look.direction.x, look.direction.y, look.direction.z);
    this.sun.intensity = look.lightIntensity;
    this.sun.color.setRGB(...look.lightColor, SRGBColorSpace);
    this.ambient.color.setRGB(...look.hemiSky, SRGBColorSpace);
    this.ambient.groundColor.setRGB(...look.hemiGround, SRGBColorSpace);
    this.ambient.intensity = look.hemiIntensity;
    this.fogColor.value.setRGB(...look.fogColor, SRGBColorSpace);
    this.fogDensity.value = look.fogDensity;
    this.fogHeight.value = look.fogHeight;
    this.updateGlow();
  }

  /** Points sky, light and fog at a new sun position. */
  setSun(sun: SunPosition): void {
    this.lastSun = sun;
    if (this.moodDriven) return;
    this.dir = { ...sun.direction };
    this.elevationDeg = sun.elevationDeg;
    this.sky.sunPosition.value.set(sun.direction.x, sun.direction.y, sun.direction.z);

    // Light fades in from 2 degrees below the horizon to 12 above, warmer when low.
    const day = smooth(-2, 12, sun.elevationDeg);
    const warm = 1 - smooth(2, 25, sun.elevationDeg);
    const wx = this.weather;
    this.sun.intensity = 3.2 * day * wx.sunMul;
    this.sun.color.setRGB(1, 0.93 - 0.2 * warm, 0.85 - 0.4 * warm);
    this.ambient.intensity = (0.15 + 0.5 * smooth(-8, 20, sun.elevationDeg)) * wx.hemiMul;
    // Dawn mist reads grey-rose; full day reads pale blue haze; night is dark blue.
    const night = new Color(0.05, 0.06, 0.1);
    const dawn = new Color(0.62, 0.6, 0.62);
    const noon = new Color(0.7, 0.76, 0.84);
    const c = night.clone().lerp(dawn, smooth(-10, 2, sun.elevationDeg));
    c.lerp(noon, smooth(4, 30, sun.elevationDeg));
    if (wx.fogGrey > 0) {
      const l = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * wx.brightness;
      c.lerp(new Color(l * 0.94, l * 0.97, l), wx.fogGrey);
    }
    this.fogColor.value.copy(c);
    this.applyFog();
    this.updateGlow();
    // Cloud cover on the analytic sky: more and denser cloud, hazier air, the sun disc washed out.
    const sky = this.sky;
    sky.cloudCoverage.value = 0.4 + 0.6 * wx.cover;
    sky.cloudDensity.value = 0.4 + 0.5 * wx.cover;
    sky.turbidity.value = 2 + 16 * wx.cover;
    sky.mieCoefficient.value = 0.005 + 0.02 * wx.cover;
    sky.showSunDisc.value = wx.cover > 0.5 ? 0 : 1;
    this.skyWash.value = Math.min(1, wx.cover * 1.05);
  }

  /**
   * A weather for the analytic sky (E-25): light, haze, fog and cloud follow it. A mood sky takes
   * the weather through its look instead and ignores this until it hands the sky back.
   */
  setWeather(weather: SkyWeather | null): void {
    this.weather = weather ?? CLEAR_WEATHER;
    if (!this.moodDriven && this.lastSun) this.setSun(this.lastSun);
  }

  setFog(settings: Partial<FogSettings>): void {
    if (settings.density !== undefined) this.fogDensityBase = Math.max(0, settings.density);
    if (settings.height !== undefined) this.fogHeightBase = settings.height;
    if (this.moodDriven) {
      if (settings.density !== undefined) this.fogDensity.value = this.fogDensityBase;
      if (settings.height !== undefined) this.fogHeight.value = this.fogHeightBase;
    } else this.applyFog();
  }

  /** Analytic fog: the base settings under the weather's multipliers. */
  private applyFog(): void {
    this.fogDensity.value = this.fogDensityBase * this.weather.fogMul;
    this.fogHeight.value = this.fogHeightBase * this.weather.fogHeightMul;
  }

  /**
   * Keeps the sky centred on the camera and moves the shadow box with it. The box centre
   * snaps to whole shadow-map texels, measured across the light, so shadow edges don't
   * shimmer as the camera moves or turns.
   */
  follow(camera: PerspectiveCamera): void {
    this.sky.position.copy(camera.position);
    if (this.shadowInterval > 0) {
      // Between redraws the light stays where the map was drawn, so map and lookup agree.
      const now = performance.now();
      if (now - this.lastShadowAt < this.shadowInterval) return;
      this.lastShadowAt = now;
      this.sun.shadow.needsUpdate = true;
    }
    const centre = this.centre.set(camera.position.x, 0, camera.position.z);
    if (this.shadowAhead > 0) {
      const f = this.forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      f.y = 0;
      if (f.lengthSq() > 0.01) centre.addScaledVector(f.normalize(), this.shadowAhead);
    }
    const toLight = this.toLight.set(this.dir.x, Math.max(this.dir.y, 0.05), this.dir.z);
    toLight.normalize();
    const right = this.right.set(toLight.z, 0, -toLight.x);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = this.up.crossVectors(toLight, right);
    const texel = (this.shadowHalfExtent * 2) / this.sun.shadow.mapSize.x;
    const u = centre.dot(right);
    const v = centre.dot(up);
    centre.addScaledVector(right, Math.round(u / texel) * texel - u);
    centre.addScaledVector(up, Math.round(v / texel) * texel - v);
    this.sun.target.position.copy(centre);
    this.sun.position.copy(centre).addScaledVector(toLight, SUN_DISTANCE);
    const fp = this.footprint;
    fp.rx = right.x;
    fp.rz = right.z;
    fp.ux = up.x;
    fp.uy = up.y;
    fp.uz = up.z;
    fp.cr = centre.dot(right);
    fp.cu = centre.dot(up);
    fp.half = this.shadowHalfExtent;
  }

  /**
   * The square the sun's shadow map covers, in the light's own axes (`right` is horizontal,
   * `up` across the light): a caster whose projection misses it cannot leave a mark in the map,
   * so a pass may skip it. It is the box of the last redraw, which is the one the map holds.
   */
  shadowFootprint(): Readonly<ShadowFootprint> {
    return this.footprint;
  }
}

/** The sun's shadow box in light axes: centre and half-size along `right` and `up`. */
export interface ShadowFootprint {
  rx: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  cr: number;
  cu: number;
  half: number;
}

/** Smoothstep from a to b. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
