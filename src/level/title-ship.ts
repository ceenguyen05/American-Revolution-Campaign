/**
 * Title scene ship (ADR 0013 D-27, L-15): HMS Somerset at anchor in the ferry way, drawn in 3D on
 * a transparent canvas over the 2D night harbour (src/ui/title/harbour.ts). The ship comes from
 * the `set-04-boston` pack through `placeShip`; she rides a slow bob, roll and yaw on the cable
 * (the kit's `hawse` anchor is the pivot), her stern lanterns and riding lights glow and flicker,
 * and a few warm and cool lights give the hull its shape. A depth-only plane at the waterline
 * hides the keel, so the hull meets the 2D water cleanly.
 *
 * Cost: one canvas at 540 lines, one ship at LOD1 (about 12 draws), four lights, five sprites,
 * 30 fps, paused while the tab is hidden. Everything here is optional: any failure (no kit, no
 * glb, no GPU, slow load) resolves to null and the title keeps its 2D ship. This module is loaded
 * lazily by src/app/main-app.ts and never reaches the main chunk.
 */
import {
  AdditiveBlending,
  CanvasTexture,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  WebGPURenderer,
} from 'three/webgpu';
import type { PackLoader } from '../core/assets/pack-loader';
import type { TierId } from '../core/assets/pack-format';
import type { BackendChoice } from '../core/flags';
import { log } from '../core/log';
import { KitModels } from '../render/env/kits';
import { loadShipKit, placeShip, type ShipHandle } from './ship';

/** Camera: a low boat-height view across the water, ship about 240 m off. */
export const TITLE_SHIP = {
  fov: 35,
  cameraHeight: 3,
  distance: 240,
  /** Horizon as a fraction of the screen height from the top (matches the 2D harbour). */
  horizon: 0.58,
  /** Anchor (bow) position across the screen, 0 (left) to 1 (right). */
  screenX: 0.85,
  /** Heading: rotation about +Y; the bow (+X) points right and a little away from the camera. */
  heading: 0.45,
  /** Fog colour: the water at the horizon in the 2D scene. */
  fog: 0x16202f,
  fogDensity: 0.0016,
} as const;

export interface ShipPose {
  /** Heave in metres. */
  y: number;
  /** Roll about the long axis, pitch about the beam, yaw on the cable, all in radians. */
  roll: number;
  pitch: number;
  yaw: number;
}

/** Gentle swell at anchor. `calm` (reduced motion) holds the ship still. */
export function shipPose(seconds: number, calm = false): ShipPose {
  if (calm) return { y: 0, roll: 0, pitch: 0, yaw: 0 };
  return {
    y: 0.22 * Math.sin(seconds * 0.55) + 0.06 * Math.sin(seconds * 1.3 + 1),
    roll: 0.012 * Math.sin(seconds * 0.42 + 0.5),
    pitch: 0.006 * Math.sin(seconds * 0.5 + 2),
    yaw: 0.03 * Math.sin(seconds * 0.07),
  };
}

/** Lantern brightness around 1, deterministic in time. */
export function glowAt(index: number, seconds: number): number {
  const t = seconds * 6 + index * 2.3;
  return 1 + (Math.sin(t) * 0.5 + Math.sin(t * 2.1 + 0.7) * 0.3 + Math.sin(t * 4.7) * 0.2) * 0.12;
}

/** Camera pitch (radians, upward) that puts the horizon at `horizon` of the screen height. */
export function pitchForHorizon(horizon: number, fovDeg: number): number {
  const half = Math.tan((fovDeg * Math.PI) / 360);
  return Math.atan((0.5 - horizon) * -2 * half);
}

/** Sideways position of the ship so its centre lands at `screenX`, for the view's aspect. */
export function shipOffsetX(screenX: number, aspect: number): number {
  const half = Math.tan((TITLE_SHIP.fov * Math.PI) / 360);
  return (screenX - 0.5) * 2 * TITLE_SHIP.distance * half * aspect;
}

export interface TitleShipOptions {
  canvas: HTMLCanvasElement;
  packs: PackLoader;
  backend: BackendChoice;
  /** The 2D harbour's current pan as a fraction of the view width (positive moves the scene left). */
  pan?: () => number;
  tier?: TierId;
  /** Internal height in pixels. Default 540. */
  height?: number;
  fps?: number;
  /** Gives up (null) when the ship has not loaded in this many ms. Default 40000. */
  timeoutMs?: number;
  /** True for a calm sea (reduced motion). Asked every frame, so the setting takes at once. */
  calm?: () => boolean;
}

export interface TitleShipHandle {
  frames(): number;
  dispose(): void;
}

function glowTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,214,150,1)');
  grad.addColorStop(0.15, 'rgba(255,170,80,0.75)');
  grad.addColorStop(0.5, 'rgba(255,130,40,0.18)');
  grad.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Resolves null when anything fails; the caller keeps the 2D ship. */
export async function startTitleShip(options: TitleShipOptions): Promise<TitleShipHandle | null> {
  let renderer: WebGPURenderer | null = null;
  let disposed = false;
  let raf = 0;
  const cleanup: Array<() => void> = [];
  const dispose = (): void => {
    disposed = true;
    cancelAnimationFrame(raf);
    for (const fn of cleanup.splice(0)) {
      try {
        fn();
      } catch {
        /* a failed free must not stop the rest */
      }
    }
    try {
      renderer?.dispose();
    } catch {
      /* ignore */
    }
    renderer = null;
  };

  try {
    const work = (async (): Promise<TitleShipHandle | null> => {
      const kit = await loadShipKit(options.packs);
      if (!kit || disposed) return null;
      const r = new WebGPURenderer({
        canvas: options.canvas,
        alpha: true,
        antialias: false,
        forceWebGL: options.backend === 'webgl2',
        powerPreference: 'low-power',
      });
      renderer = r;
      await r.init();
      if (disposed) return null;
      r.setClearColor(0x000000, 0);
      r.setPixelRatio(1);

      const scene = new Scene();
      scene.fog = new FogExp2(TITLE_SHIP.fog, TITLE_SHIP.fogDensity);
      const camera = new PerspectiveCamera(TITLE_SHIP.fov, 16 / 9, 5, 4000);
      camera.position.set(0, TITLE_SHIP.cameraHeight, 0);
      camera.rotation.x = pitchForHorizon(TITLE_SHIP.horizon, TITLE_SHIP.fov);

      // Hides everything under the waterline (the keel) without drawing anything itself.
      const mask = new Mesh(
        new PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ colorWrite: false }),
      );
      mask.renderOrder = -1;
      scene.add(mask);
      cleanup.push(() => {
        mask.geometry.dispose();
        (mask.material as MeshBasicMaterial).dispose();
      });

      // The ship: pivot (cable, heading) > rig (heave, roll, pitch) > hull.
      const pivot = new Group();
      const rig = new Group();
      pivot.add(rig);
      scene.add(pivot);
      const hawse = kit.berths[0]?.p ?? [0, 0, 0];
      const models = new KitModels(r, options.packs, options.tier ?? '512');
      const ship: ShipHandle | null = await placeShip({
        kit,
        models,
        parent: rig,
        placement: { x: -hawse[0], z: -hawse[2], rotY: 0 },
        hour: 23,
      });

      if (!ship || disposed) {
        ship?.dispose();
        return null;
      }
      cleanup.push(() => ship.dispose());
      pivot.position.set(0, 0, -TITLE_SHIP.distance);

      // Light: a cool moon from behind and above, a dim sky, warm lanterns at the stern and bow.
      const moon = new DirectionalLight(0x9db4e0, 1.8);
      moon.position.set(160, 220, -420);
      const sky = new HemisphereLight(0x3d5280, 0x080a10, 1.8);
      scene.add(moon, sky);
      const warm = (id: string, intensity: number): PointLight | null => {
        const l = ship.lights.find((x) => x.id === id);
        if (!l) return null;
        const light = new PointLight(0xffa850, intensity, 60, 2);
        light.position.set(l.x, l.y, l.z);
        rig.add(light);
        return light;
      };
      const lamps = [warm('stern_lantern_c', 260), warm('riding_fore', 120)];

      // Glow of each lantern: an additive sprite that flickers.
      const tex = glowTexture();
      const sprites: Array<{ sprite: Sprite; size: number }> = [];
      if (tex) {
        cleanup.push(() => tex.dispose());
        for (const l of ship.lights) {
          const mat = new SpriteMaterial({
            map: tex,
            blending: AdditiveBlending,
            depthWrite: false,
            transparent: true,
            fog: false,
          });
          const sprite = new Sprite(mat);
          const size = l.kind === 'stern' ? 7 : 5;
          sprite.scale.set(size, size, 1);
          sprite.position.set(l.x, l.y, l.z);
          rig.add(sprite);
          sprites.push({ sprite, size });
          cleanup.push(() => mat.dispose());
        }
      }

      const H = options.height ?? 540;
      const frameMs = 1000 / (options.fps ?? 30);
      let frames = 0;
      let last = -Infinity;
      const start = performance.now();

      const fit = (): void => {
        const cw = options.canvas.clientWidth;
        const ch = options.canvas.clientHeight;
        const aspect = cw > 0 && ch > 0 ? Math.min(2.4, Math.max(1.2, cw / ch)) : 16 / 9;
        r.setSize(Math.round(H * aspect), H, false);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        pivot.position.x = shipOffsetX(TITLE_SHIP.screenX, aspect);
      };
      fit();
      window.addEventListener('resize', fit);
      cleanup.push(() => window.removeEventListener('resize', fit));

      const draw = (seconds: number): void => {
        const still = options.calm?.() === true;
        if (still) seconds = 0;
        const p = shipPose(seconds, still);
        pivot.rotation.y = TITLE_SHIP.heading + p.yaw;
        rig.position.y = p.y;
        rig.rotation.set(p.roll, 0, p.pitch);
        sprites.forEach((s, i) => {
          const k = glowAt(i, seconds);
          s.sprite.scale.set(s.size * k, s.size * k, 1);
        });
        lamps.forEach((l, i) => {
          if (l) l.intensity = (i === 0 ? 260 : 120) * glowAt(i + 7, seconds);
        });
        // The 2D harbour pans its scene; the ship's view follows so the layers stay together.
        const pan = options.pan?.() ?? 0;
        camera.setViewOffset(
          r.domElement.width,
          r.domElement.height,
          pan * r.domElement.width,
          0,
          r.domElement.width,
          r.domElement.height,
        );
        r.render(scene, camera);
        frames++;
      };

      // First frame draws before the canvas is shown, so a broken pipeline never flashes.
      draw(0);
      const loop = (now: number): void => {
        if (disposed) return;
        raf = requestAnimationFrame(loop);
        if (document.hidden || now - last < frameMs - 1) return;
        last = now;
        draw((now - start) / 1000);
      };
      raf = requestAnimationFrame(loop);
      options.canvas.dataset['live'] = 'true';
      return { frames: () => frames, dispose };
    })();

    const timeout = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), options.timeoutMs ?? 40000),
    );
    const result = await Promise.race([work, timeout]);
    if (!result) {
      dispose();
      // A late result is released, not shown.
      void work.then((late) => late?.dispose()).catch(() => undefined);
      return null;
    }
    return result;
  } catch (error) {
    log.warn('title ship did not start', error);
    dispose();
    return null;
  }
}
