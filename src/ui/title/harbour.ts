/**
 * Placeholder night harbour for the title screen (UI-02a, ADR 0013 D-27): dark water, a night
 * sky with a moon and its path on the water, a church steeple with two lanterns, a warship at
 * anchor with a stern light, a few distant shore lights, light fog and a slow camera drift.
 *
 * It is a 2D canvas, drawn at a small fixed resolution and scaled up by the browser, so it costs
 * almost nothing on Low (no WebGL context, no shaders; one 360p repaint at 30 fps, paused while
 * the tab is hidden). The scene is a plain `HarbourScene` description: the real `set-04-boston`,
 * water and HMS Somerset scene replaces `startHarbour` with a renderer that reads the same
 * description (moon, lanterns, ships, fog, drift), so the title screen code does not change.
 * src/ui must not import three (ADR 0005 s7).
 */
export interface Lantern {
  /** Horizontal position, 0 (left) to 1 (right), in scene space (the drift pans the view over it). */
  x: number;
  /** Height above the horizon, as a fraction of the screen height. */
  y: number;
  /** Warm light radius, as a fraction of the screen height. */
  radius: number;
  /** Candle flicker strength, 0..1. */
  flicker: number;
  /** Belongs to the drawn ship; hidden when a 3D ship takes her place. */
  ship?: boolean;
}

export interface Silhouette {
  kind: 'steeple' | 'ship' | 'shore';
  x: number;
  /** Width and height as fractions of the screen height. */
  width: number;
  height: number;
}

export interface HarbourScene {
  /** Moon position (x 0..1, height above the horizon in screen-height fractions). */
  moon: { x: number; y: number; radius: number };
  /** Horizon line as a fraction of the screen height from the top. */
  horizon: number;
  /** Drift: how far the view pans (scene widths) and one full cycle in seconds. */
  drift: { amplitude: number; periodSeconds: number };
  /** Fog density 0..1 (bands over the water and the shore). */
  fog: number;
  silhouettes: readonly Silhouette[];
  lanterns: readonly Lantern[];
}

/** Charles River off Boston: Old North Church (two lanterns), HMS Somerset at anchor, the town lights. */
export const BOSTON_HARBOUR: HarbourScene = {
  moon: { x: 0.74, y: 0.34, radius: 0.045 },
  horizon: 0.58,
  drift: { amplitude: 0.035, periodSeconds: 90 },
  fog: 0.5,
  silhouettes: [
    { kind: 'shore', x: 0.5, width: 1.3, height: 0.05 },
    { kind: 'steeple', x: 0.27, width: 0.045, height: 0.3 },
    { kind: 'ship', x: 0.62, width: 0.34, height: 0.22 },
  ],
  lanterns: [
    // The two church lanterns, high in the steeple.
    { x: 0.265, y: 0.2, radius: 0.05, flicker: 0.5 },
    { x: 0.275, y: 0.2, radius: 0.05, flicker: 0.5 },
    // Stern light of the ship at anchor, then the town.
    { x: 0.56, y: 0.065, radius: 0.04, flicker: 0.2, ship: true },
    { x: 0.1, y: 0.015, radius: 0.025, flicker: 0.3 },
    { x: 0.15, y: 0.02, radius: 0.02, flicker: 0.3 },
    { x: 0.2, y: 0.012, radius: 0.025, flicker: 0.3 },
    { x: 0.36, y: 0.018, radius: 0.02, flicker: 0.3 },
    { x: 0.4, y: 0.012, radius: 0.025, flicker: 0.3 },
    { x: 0.88, y: 0.015, radius: 0.02, flicker: 0.3 },
    { x: 0.94, y: 0.02, radius: 0.025, flicker: 0.3 },
  ],
};

export interface HarbourOptions {
  canvas: HTMLCanvasElement;
  scene?: HarbourScene;
  /** Internal height in pixels (width follows the aspect). Default 360. */
  height?: number;
  /** Frames per second to draw. Default 30. */
  fps?: number;
}

export interface HarbourHandle {
  /** Draws one frame at `seconds` (tests and the first paint). */
  draw(seconds: number): void;
  /** Seconds since the scene started (the clock the drift follows). */
  seconds(): number;
  /** Shows or hides the drawn ship and her stern light, for a 3D ship drawn over the scene. */
  setShip(visible: boolean): void;
  /** Frames drawn so far. */
  frames(): number;
  dispose(): void;
}

/** Slow sway of the camera, -amplitude..amplitude (scene widths). */
export function driftAt(scene: HarbourScene, seconds: number): number {
  const { amplitude, periodSeconds } = scene.drift;
  return Math.sin((seconds / periodSeconds) * Math.PI * 2) * amplitude;
}

/** Flicker factor around 1 for a lantern, deterministic in time (no random source). */
export function flickerAt(lantern: Lantern, index: number, seconds: number): number {
  const t = seconds * 7 + index * 1.7;
  const wobble = Math.sin(t) * 0.5 + Math.sin(t * 2.3 + 1.1) * 0.3 + Math.sin(t * 5.1) * 0.2;
  return 1 + wobble * 0.25 * lantern.flicker;
}

/** A fixed star field: positions are a pure function of the index. */
function stars(count: number): Array<{ x: number; y: number; a: number }> {
  const out: Array<{ x: number; y: number; a: number }> = [];
  let s = 12345;
  const next = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) out.push({ x: next(), y: next() * 0.9, a: 0.25 + next() * 0.6 });
  return out;
}

/** Reduced motion, from Settings or the system (`a11y-apply.ts` keeps the attribute). */
export const sceneHeldStill = (doc: Document = document): boolean =>
  doc.documentElement.getAttribute('data-arc-reduce-motion') === 'true';

export function startHarbour(options: HarbourOptions): HarbourHandle | null {
  const canvas = options.canvas;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const scene = options.scene ?? BOSTON_HARBOUR;
  const H = options.height ?? 360;
  const frameMs = 1000 / (options.fps ?? 30);
  const field = stars(90);
  let W = Math.round(H * (16 / 9));
  let frames = 0;
  let raf = 0;
  let last = -Infinity;
  let disposed = false;
  let shipOn = true;
  /** The still frame on the canvas is up to date (reduced motion). */
  let resting = false;
  const start = performance.now();

  const fit = (): void => {
    const aspect =
      canvas.clientWidth > 0 && canvas.clientHeight > 0
        ? canvas.clientWidth / canvas.clientHeight
        : 16 / 9;
    W = Math.max(2, Math.round(H * Math.min(2.4, Math.max(1.2, aspect))));
    canvas.width = W;
    canvas.height = H;
    resting = false;
  };
  fit();
  const onResize = (): void => fit();
  window.addEventListener('resize', onResize);

  const draw = (seconds: number): void => {
    const hz = scene.horizon * H;
    const pan = driftAt(scene, seconds);
    // Scene x (0..1) to pixels, panned: the scene is a little wider than the view.
    const sx = (x: number): number => (x - 0.5 - pan * 2) * W * 1.08 + W / 2;
    // Height above the horizon (screen-height fractions) to y.
    const sy = (y: number): number => hz - y * H;

    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#04070e');
    sky.addColorStop(0.7, '#0b1424');
    sky.addColorStop(1, '#1a2538');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, hz + 1);
    for (const st of field) {
      const a = st.a * (0.8 + 0.2 * Math.sin(seconds * 2 + st.x * 40));
      ctx.fillStyle = `rgba(210,220,245,${a.toFixed(3)})`;
      ctx.fillRect(Math.round(sx(st.x)), Math.round(st.y * hz), 1, 1);
    }

    // Moon with a halo.
    const mx = sx(scene.moon.x);
    const my = sy(scene.moon.y);
    const mr = scene.moon.radius * H;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 7);
    halo.addColorStop(0, 'rgba(200,215,245,0.35)');
    halo.addColorStop(1, 'rgba(200,215,245,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - mr * 7, my - mr * 7, mr * 14, mr * 14);
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    // Water: lighter at the horizon, dark below.
    const water = ctx.createLinearGradient(0, hz, 0, H);
    water.addColorStop(0, '#16202f');
    water.addColorStop(0.15, '#0a111c');
    water.addColorStop(1, '#03060b');
    ctx.fillStyle = water;
    ctx.fillRect(0, hz, W, H - hz);

    // Silhouettes: far shore, steeple, ship.
    ctx.fillStyle = '#05080f';
    for (const s of scene.silhouettes) {
      if (s.kind === 'ship' && !shipOn) continue;
      const cx = sx(s.x);
      const w = s.width * H;
      const h = s.height * H;
      if (s.kind === 'shore') {
        ctx.fillRect(cx - w / 2, hz - h, w, h + 1);
        for (let i = 0; i < 14; i++) {
          const bx = cx - w / 2 + ((i * 97) % 100) * (w / 100);
          const bh = ((i * 37) % 9) + 1;
          ctx.fillRect(bx, hz - h - bh + 1, 5 + (i % 3) * 3, bh);
        }
      } else if (s.kind === 'steeple') {
        ctx.fillRect(cx - w * 0.5, hz - h * 0.55, w, h * 0.55 + 1);
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.38, hz - h * 0.55);
        ctx.lineTo(cx, hz - h);
        ctx.lineTo(cx + w * 0.38, hz - h * 0.55);
        ctx.fill();
        ctx.fillRect(cx - w * 0.9, hz - h * 0.2, w * 1.8, h * 0.2 + 1);
      } else {
        // Hull, then three masts with yards.
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, hz - h * 0.2);
        ctx.lineTo(cx + w / 2, hz - h * 0.28);
        ctx.lineTo(cx + w * 0.42, hz + 1);
        ctx.lineTo(cx - w * 0.46, hz + 1);
        ctx.closePath();
        ctx.fill();
        for (const f of [-0.28, 0.02, 0.3]) {
          const mxp = cx + f * w;
          ctx.fillRect(mxp - 0.8, hz - h, 1.6, h * 0.82);
          ctx.fillRect(mxp - w * 0.1, hz - h * 0.85, w * 0.2, 1.4);
          ctx.fillRect(mxp - w * 0.075, hz - h * 0.6, w * 0.15, 1.4);
        }
      }
    }

    // Moon path on the water: a column of short glints.
    for (let i = 0; i < 26; i++) {
      const yy = hz + 2 + i * ((H - hz) / 28);
      const wob = Math.sin(seconds * 1.4 + i * 1.3) * (2 + i * 0.5);
      const half = 3 + i * 1.6;
      ctx.fillStyle = `rgba(190,205,235,${(0.34 * (1 - i / 30)).toFixed(3)})`;
      ctx.fillRect(mx + wob - half / 2, yy, half, 1.2);
    }

    // Lantern light on sky and water: additive warm discs.
    ctx.globalCompositeOperation = 'lighter';
    scene.lanterns.forEach((l, i) => {
      if (l.ship && !shipOn) return;
      const f = flickerAt(l, i, seconds);
      const lx = sx(l.x);
      const ly = sy(l.y);
      const r = l.radius * H * f;
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
      g.addColorStop(0, 'rgba(255,196,110,0.95)');
      g.addColorStop(0.18, 'rgba(255,160,70,0.5)');
      g.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
      // Reflection, stretched down and broken by the ripple.
      for (let k = 1; k <= 5; k++) {
        const ry = hz + (hz - ly) * 0.9 + k * 4;
        if (ry > H) break;
        ctx.fillStyle = `rgba(255,170,80,${(0.22 / k).toFixed(3)})`;
        ctx.fillRect(lx - r * 0.25 + Math.sin(seconds * 2.1 + k + i) * 1.6, ry, r * 0.5, 1.6);
      }
    });
    ctx.globalCompositeOperation = 'source-over';

    // Fog: soft bands over the water, drifting both ways.
    for (let b = 0; b < 4; b++) {
      const fy = hz - 6 + b * 0.07 * H;
      const fx = ((seconds * (4 + b * 2) * (b % 2 ? -1 : 1)) % W) - W * 0.1;
      const fg = ctx.createLinearGradient(0, fy - 20, 0, fy + 20);
      const a = (0.1 * scene.fog * (1 - b * 0.18)).toFixed(3);
      fg.addColorStop(0, 'rgba(120,135,160,0)');
      fg.addColorStop(0.5, `rgba(120,135,160,${a})`);
      fg.addColorStop(1, 'rgba(120,135,160,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx, fy - 20, W * 1.2, 40);
    }
    // Vignette keeps the corners dark under the menu.
    const vg = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.3, W / 2, H * 0.55, H * 1.1);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    frames++;
  };

  const loop = (now: number): void => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    if (document.hidden || now - last < frameMs - 1) return;
    last = now;
    if (sceneHeldStill()) {
      // One still picture, redrawn only after a resize or a change of the ship.
      if (!resting) draw(0);
      resting = true;
      return;
    }
    resting = false;
    draw((now - start) / 1000);
  };
  draw(0);
  raf = requestAnimationFrame(loop);

  return {
    draw,
    seconds: () => (sceneHeldStill() ? 0 : (performance.now() - start) / 1000),
    setShip(visible) {
      shipOn = visible;
      resting = false;
    },
    frames: () => frames,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    },
  };
}
