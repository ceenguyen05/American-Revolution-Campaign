/**
 * Sky, sun and atmosphere. The analytic sky (Preetham) and the sun light share one sun
 * direction from `sun.ts`; height fog is the main atmosphere on every preset.
 */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  SRGBColorSpace,
  type PerspectiveCamera,
  type Node,
  type Scene,
} from 'three/webgpu';
import { color, exponentialHeightFogFactor, fog, mix, uniform, vec4 } from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import type { QualityPreset } from '../core/presets';
import type { SunPosition } from './sun';

/** Distance from the shadow-box centre to the light, metres. */
const SUN_DISTANCE = 150;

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
  readonly fogHeight = uniform(25);
  /** How far the analytic sky is washed toward the fog grey (cloud cover, E-25). */
  private readonly skyWash = uniform(0);
  private readonly shadowHalfExtent: number;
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

    this.shadowHalfExtent = preset.shadows.distance;
    const s = this.sun.shadow;
    this.sun.castShadow = preset.shadows.mapSize > 0;
    s.mapSize.set(preset.shadows.mapSize, preset.shadows.mapSize);
    s.camera.left = -this.shadowHalfExtent;
    s.camera.right = this.shadowHalfExtent;
    s.camera.top = this.shadowHalfExtent;
    s.camera.bottom = -this.shadowHalfExtent;
    s.camera.near = 1;
    s.camera.far = SUN_DISTANCE * 2;
    s.bias = -0.0005;
    s.normalBias = 0.02;
    scene.add(this.sun, this.sun.target, this.ambient, this.fill);

    scene.fogNode = fog(
      color(this.fogColor),
      exponentialHeightFogFactor(this.fogDensity, this.fogHeight),
    );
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
   * snaps to whole shadow-map texels so shadow edges don't shimmer as the camera moves.
   */
  follow(camera: PerspectiveCamera): void {
    this.sky.position.copy(camera.position);
    const texel = (this.shadowHalfExtent * 2) / this.sun.shadow.mapSize.x;
    const cx = Math.round(camera.position.x / texel) * texel;
    const cz = Math.round(camera.position.z / texel) * texel;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(
      cx + this.dir.x * SUN_DISTANCE,
      Math.max(this.dir.y, 0.05) * SUN_DISTANCE,
      cz + this.dir.z * SUN_DISTANCE,
    );
  }
}

/** Smoothstep from a to b. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
