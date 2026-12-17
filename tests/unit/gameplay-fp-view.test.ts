/**
 * E-23: the first-person view with synthetic scenes (no renderer, no packs): arms on the
 * camera, gun parts on the prop bones, skin hook, own depth range, clips through the mixer,
 * the dip, the swap and the flash hand-over.
 */
import { describe, expect, it } from 'vitest';
import {
  AnimationClip,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  Object3D,
  PerspectiveCamera, Vector3,
  Sprite,
  SpriteMaterial,
  Texture,
  VectorKeyframeTrack,
} from 'three/webgpu';
import { FP_CLIP_SECONDS } from '../../src/gameplay/weapons/fp/fp-contract';
import type { FpFrameInput } from '../../src/gameplay/weapons/fp/fp-driver';
import {
  FP_DEPTH_SCALE,
  FP_SKIN_TONE,
  FpView,
  dipRadians,
  toNodeMaterial,
  type FpAssets,
} from '../../src/gameplay/weapons/fp/fp-view';

function inp(patch: Partial<FpFrameInput> = {}): FpFrameInput {
  return {
    phase: 'idle',
    stage: null,
    stageSeconds: 1,
    stageFraction: 0,
    aim: 0,
    makeReadySeconds: 0.9,
    raiseSeconds: 0.25,
    lockSeconds: 0.07,
    meleeProgress: 0,
    meleeSeconds: 0.8,
    stowed: false,
    ...patch,
  };
}

function armsScene(textured = false): Group {
  const scene = new Group();
  const mount = new Object3D();
  mount.name = 'fp_mount';
  const rig = new Object3D();
  rig.name = 'hero_m_rig';
  const gun = new Object3D();
  gun.name = 'prop_gun';
  for (const n of ['prop_cock', 'prop_frizzen', 'prop_rammer']) {
    const b = new Object3D();
    b.name = n;
    gun.add(b);
  }
  rig.add(gun);
  const hand = new Object3D();
  hand.name = 'RightHand';
  rig.add(hand);
  mount.add(rig);
  const skinMat = new MeshStandardMaterial({ color: 0xc58f72 });
  skinMat.name = 'hero_m_skin';
  if (textured) skinMat.map = new Texture();
  const body = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), skinMat);
  body.name = 'hero_m_LOD0_body';
  const coat = new Mesh(
    new BoxGeometry(0.1, 0.1, 0.1),
    new MeshStandardMaterial({ color: 0xaa2222 }),
  );
  coat.name = 'british-line-infantry_LOD0_coat';
  mount.add(body, coat);
  scene.add(mount);
  return scene;
}

function gunScene(variant: string, bayonet = true): Group {
  const g = new Group();
  const parts = ['body', 'cock', 'frizzen', 'rammer', ...(bayonet ? ['bayonet'] : [])];
  for (const lod of [0, 1, 2])
    for (const p of parts) {
      if (lod === 2 && p !== 'body' && p !== 'bayonet') continue;
      const m = new Mesh(new BoxGeometry(0.02, 0.02, 0.5), new MeshStandardMaterial());
      m.name = `${variant}_LOD${lod}_${p}`;
      g.add(m);
    }
  return g;
}

function clips(): AnimationClip[] {
  const out: AnimationClip[] = [];
  const mk = (name: string, seconds: number): AnimationClip =>
    new AnimationClip(name, seconds, [
      new VectorKeyframeTrack('prop_gun.position', [0, seconds], [0, 0, 0, 0, 0.1, 0]),
      new NumberKeyframeTrack('RightHand.position[x]', [0, seconds], [0, 1]),
    ]);
  for (const [name, s] of Object.entries(FP_CLIP_SECONDS)) out.push(mk(name, s));
  for (const c of ['charge', 'draw_rammer', 'ram', 'return_rammer'])
    for (const v of ['brown-bess-long', 'charleville', 'long-rifle'])
      out.push(mk(`fp_load_${c}@${v}`, FP_CLIP_SECONDS[`fp_load_${c}`]!));
  return out;
}

function assets(log: string[] = [], textured = false): FpAssets {
  return {
    manifest: () =>
      Promise.resolve({
        version: 1,
        mount: { node: 'fp_mount', fovDeg: 70 },
        clips: Object.entries(FP_CLIP_SECONDS).map(([name, durationS]) => ({
          name,
          durationS,
          loop: false,
          variantClips: [],
        })),
        guns: {
          charleville: {
            glb: 'x',
            itemId: 'continental-musket',
            bayonet: true,
            barrelM: 1.13,
            anchors: { muzzle: [0, 0, 1.04], pan: [-0.022, 0.012, 0.012] },
          },
          'militia-musket': {
            glb: 'x',
            itemId: 'militia-musket',
            bayonet: false,
            barrelM: 1.12,
            anchors: { muzzle: [0, 0, 1.03], pan: [-0.022, 0.012, 0.012] },
          },
        },
        items: {},
        outfitArms: {},
      }),
    clips: () => Promise.resolve(clips()),
    arms: (outfit) => {
      log.push(`arms:${outfit}`);
      return Promise.resolve(armsScene(textured));
    },
    gun: (variant) => {
      log.push(`gun:${variant}`);
      return Promise.resolve(
        gunScene(variant, variant !== 'militia-musket' && variant !== 'long-rifle'),
      );
    },
  };
}

async function make(
  extra: {
    variant?: string;
    log?: string[];
    skin?: Parameters<typeof FpView.create>[0]['skin'];
    textured?: boolean;
  } = {},
): Promise<{ view: FpView; camera: PerspectiveCamera }> {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 600);
  const view = await FpView.create({
    camera,
    assets: assets(extra.log, extra.textured),
    outfit: 'male-civilian-farmer',
    variant: extra.variant ?? 'militia-musket',
    skin: extra.skin ?? null,
  });
  return { view, camera };
}

describe('FpView binding', () => {
  it('adds the arms to the camera as is and parents gun LOD0 parts to their bones', async () => {
    const { view, camera } = await make({ variant: 'charleville' });
    expect(view.root.parent).toBe(camera);
    const mount = view.root.getObjectByName('fp_mount');
    expect(mount).toBeTruthy();
    // camera > view root > dip group > arms scene > fp_mount (the scene is added as it is).
    expect(mount?.parent?.parent?.parent).toBe(view.root);
    const gunBone = view.root.getObjectByName('prop_gun');
    const names = (o: Object3D | undefined): string[] => (o?.children ?? []).map((c) => c.name);
    expect(names(gunBone)).toContain('charleville_LOD0_body');
    expect(names(gunBone)).toContain('charleville_LOD0_bayonet');
    expect(names(view.root.getObjectByName('prop_cock'))).toEqual(['charleville_LOD0_cock']);
    expect(names(view.root.getObjectByName('prop_frizzen'))).toEqual(['charleville_LOD0_frizzen']);
    expect(names(view.root.getObjectByName('prop_rammer'))).toEqual(['charleville_LOD0_rammer']);
    // Only LOD0 is used.
    let lods = 0;
    view.root.traverse((o) => {
      if (/_LOD[12]_/.test(o.name)) lods++;
    });
    expect(lods).toBe(0);
    expect(view.state()['attached']).toHaveLength(5);
  });

  it('never culls its meshes and casts no shadow', async () => {
    const { view } = await make({ variant: 'charleville' });
    let meshes = 0;
    view.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      meshes++;
      expect(m.frustumCulled).toBe(false);
      expect(m.castShadow).toBe(false);
    });
    expect(meshes).toBeGreaterThan(5);
  });

  it('hangs the flash mounts on the gun at the variant muzzle and pan anchors', async () => {
    const { view } = await make({ variant: 'charleville' });
    expect(view.muzzleMount.parent?.name).toBe('prop_gun');
    expect(view.muzzleMount.position.z).toBeCloseTo(1.04, 5);
    expect(view.panMount.position.x).toBeCloseTo(-0.022, 5);
  });

  it('puts one flat skin tone on arms whose skin has no texture, and never calls the skin hook', async () => {
    let calls = 0;
    const { view } = await make({
      skin: {
        track() {
          calls++;
          return () => undefined;
        },
      },
    });
    expect(calls).toBe(0);
    const body = view.root.getObjectByName('hero_m_LOD0_body') as Mesh;
    const mat = body.material as MeshStandardMaterial;
    expect(mat.name).toBe('hero_m_skin_flat');
    expect(mat.color.getHex()).toBe(FP_SKIN_TONE);
    expect(mat.transparent).toBe(false);
    const coat = view.root.getObjectByName('british-line-infantry_LOD0_coat') as Mesh;
    expect((coat.material as MeshStandardMaterial).color.getHex()).not.toBe(FP_SKIN_TONE);
  });

  it('hands the skin material hook the arms scene and re-ranges after a restyle', async () => {
    let tracked: { root?: Object3D; restyle(apply: (r: Object3D) => void): void } | null = null;
    const { view } = await make({
      textured: true,
      skin: {
        track(t) {
          tracked = t;
          return () => undefined;
        },
      },
    });
    expect(tracked).not.toBeNull();
    const t = tracked as unknown as {
      root?: Object3D;
      restyle(apply: (r: Object3D) => void): void;
    };
    expect(t.root?.getObjectByName('hero_m_LOD0_body')).toBeTruthy();
    // A restyle swaps a material for a plain one; the view puts the depth range on it again.
    t.restyle((root) => {
      root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && m.name === 'hero_m_LOD0_body') m.material = new MeshStandardMaterial();
      });
    });
    const body = view.root.getObjectByName('hero_m_LOD0_body') as Mesh;
    expect((body.material as { vertexNode?: unknown }).vertexNode).toBeTruthy();
  });

  it('is not loaded twice for the same file and reports a clean state', async () => {
    const log: string[] = [];
    const { view } = await make({ log });
    expect(log).toEqual(['arms:male-civilian-farmer', 'gun:militia-musket']);
    const s = view.state();
    expect(s['unboundTracks']).toBe(0);
    expect(s['clips']).toBeGreaterThan(20);
    expect(s['outfit']).toBe('male-civilian-farmer');
  });
});

describe('FpView depth range', () => {
  it('every material gets the clip-space depth squash, switchable without a rebuild', async () => {
    const { view } = await make({ variant: 'charleville' });
    let n = 0;
    view.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      n++;
      expect((m.material as { isNodeMaterial?: boolean }).isNodeMaterial).toBe(true);
      expect((m.material as { vertexNode?: unknown }).vertexNode).toBeTruthy();
    });
    expect(n).toBeGreaterThan(5);
    expect(view.depth.value).toBeCloseTo(FP_DEPTH_SCALE, 6);
    view.setOwnDepth(false);
    expect(view.depth.value).toBe(1);
    expect(view.ownDepth).toBe(false);
    view.setOwnDepth(true);
    expect(view.depth.value).toBeCloseTo(FP_DEPTH_SCALE, 6);
  });

  it('keeps a node material as it is and converts standard materials', () => {
    const m = new MeshStandardMaterial({ color: 0x123456, roughness: 0.3 });
    m.name = 'x';
    const n = toNodeMaterial(m) as MeshStandardMaterial | null;
    expect(n?.color.getHex()).toBe(0x123456);
    expect(n?.roughness).toBe(0.3);
    expect(n?.name).toBe('x');
    expect(toNodeMaterial(new SpriteMaterial())).toBeNull();
  });
});

describe('FpView playback', () => {
  it('plays the stage clip at the scaled speed and dips the tilt', async () => {
    const { view } = await make({ variant: 'militia-musket' });
    const stage = inp({ phase: 'reload', stage: 'ram', stageSeconds: 3.8, stageFraction: 0 });
    view.update(stage, 1 / 60, dipRadians(14));
    const pb = view.driver.playback;
    expect(pb.clip).toBe('fp_load_ram');
    expect(pb.timeScale).toBeCloseTo(0.5, 6);
    const mixerActions = (
      view as unknown as { actions: Map<string, { timeScale: number; isRunning(): boolean }> }
    ).actions;
    expect(mixerActions.get('fp_load_ram')?.timeScale).toBeCloseTo(0.5, 6);
    expect(mixerActions.get('fp_load_ram')?.isRunning()).toBe(true);
    expect(view.state()['dipDeg']).toBeCloseTo(14, 0);
    expect((view as unknown as { tilt: Group }).tilt.rotation.x).toBeCloseTo(dipRadians(14), 6);
  });

  it('crossfades into the next clip and keeps the old one only for the fade', async () => {
    const { view } = await make();
    view.update(inp({ phase: 'reload', stage: 'half-cock', stageSeconds: 1 }), 1 / 60, 0);
    view.update(inp({ phase: 'reload', stage: 'handle-cartridge', stageSeconds: 1.4 }), 1 / 60, 0);
    const a = (view as unknown as { actions: Map<string, { getEffectiveWeight(): number }> })
      .actions;
    expect(a.get('fp_load_cartridge')?.getEffectiveWeight()).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++)
      view.update(
        inp({ phase: 'reload', stage: 'handle-cartridge', stageSeconds: 1.4 }),
        1 / 60,
        0,
      );
    expect(a.get('fp_load_half_cock')?.getEffectiveWeight()).toBe(0);
  });

  it('holds the fire clip at the scrubbed time', async () => {
    const { view } = await make();
    view.driver.onTrigger();
    view.update(inp({ phase: 'lock', aim: 1 }), 0.035, 0);
    view.driver.onShot();
    view.update(inp({ phase: 'idle', aim: 1 }), 0, 0);
    const act = (view as unknown as { actions: Map<string, { time: number }> }).actions.get(
      'fp_fire',
    );
    expect(act?.time).toBeCloseTo(0.03, 6);
  });

  it('hides while the piece is laid down', async () => {
    const { view } = await make();
    view.update(inp({ stowed: true }), 1 / 60, 0);
    expect(view.root.visible).toBe(false);
    view.update(inp({ stowed: false }), 1 / 60, 0);
    expect(view.root.visible).toBe(true);
  });

  it('shows the bayonet node only while fixed', async () => {
    const { view } = await make({ variant: 'charleville' });
    const node = view.root.getObjectByName('charleville_LOD0_bayonet') as Object3D;
    view.update(inp(), 1 / 60, 0);
    expect(node.visible).toBe(false);
    view.driver.setBayonet(true);
    view.update(inp(), 1 / 60, 0);
    expect(node.visible).toBe(true);
  });
});

describe('FpView swap and outfit', () => {
  it('swaps the gun nodes to the Continental musket at the end of the stow', async () => {
    const log: string[] = [];
    const { view } = await make({ variant: 'brown-bess-long', log });
    view.setItem('continental-musket');
    let seen = '';
    for (let i = 0; i < 120; i++) {
      view.update(inp(), 1 / 60, 0);
      await Promise.resolve();
      await Promise.resolve();
      const body = view.root.getObjectByName('prop_gun')?.children.map((c) => c.name) ?? [];
      if (body.some((n) => n.startsWith('charleville_'))) {
        seen = body.join(',');
        break;
      }
    }
    expect(seen).toContain('charleville_LOD0_body');
    expect(seen).not.toContain('brown-bess-long');
    expect(log).toContain('gun:charleville');
    expect(view.driver.variant).toBe('charleville');
    expect(view.state()['gunLoads']).toBe(2);
  });

  it('changes the arms for a new outfit and keeps only the latest request', async () => {
    const log: string[] = [];
    const { view } = await make({ log });
    const a = view.setOutfit('british-light-infantry');
    const b = view.setOutfit('british-gunner');
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra).toBe(false);
    expect(rb).toBe(true);
    expect(view.outfit).toBe('british-gunner');
    expect(await view.setOutfit('british-gunner')).toBe(false);
    // The minuteman has his own arms; an outfit with none (a civilian gentleman) maps to the farmer's.
    expect(await view.setOutfit('militia-minuteman')).toBe(true);
    expect(view.outfit).toBe('militia-minuteman');
    expect(await view.setOutfit('civilian-gentleman')).toBe(true);
    expect(view.outfit).toBe('male-civilian-farmer');
    expect(view.root.getObjectsByProperty('name', 'fp_mount')).toHaveLength(1);
  });

  it('keeps the flash sprites on the gun mounts after an outfit change', async () => {
    const { view } = await make();
    const flash = new Sprite(new SpriteMaterial());
    view.muzzleMount.add(flash);
    await view.setOutfit('british-gunner');
    // The mounts are re-hung on the new gun bone.
    expect(view.muzzleMount.parent?.name).toBe('prop_gun');
    expect(flash.parent).toBe(view.muzzleMount);
  });

  it('disposes and leaves the camera', async () => {
    const { view, camera } = await make();
    view.dispose();
    expect(view.root.parent).toBeNull();
    expect(camera.children).toHaveLength(0);
    expect(view.ready).toBe(false);
  });
});

describe('PlayerMusketVisuals with the first-person view', () => {
  it('hands the flashes to the gun mounts, hides the placeholder and feeds the driver', async () => {
    const { MusketView, PlayerMusketVisuals } =
      await import('../../src/gameplay/weapons/musket-view');
    const { SmokeField } = await import('../../src/gameplay/weapons/smoke');
    const { createRng } = await import('../../src/core/rng');
    const { Scene } = await import('three/webgpu');
    const scene = new Scene();
    const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 600);
    const visuals = new PlayerMusketVisuals(camera, scene, new SmokeField(createRng(1)), {
      barrel: 1.1,
      light: true,
    });
    expect(visuals.view).toBeInstanceOf(MusketView);
    const { view } = await make({ variant: 'militia-musket' });
    visuals.setFp(view);
    expect(view.muzzleMount.children.length).toBe(1); // the flash sprite
    // The flash light stays on the camera whatever the gun does: the light list never changes.
    expect(visuals.view.light.parent).toBe(camera);
    expect(visuals.view.light.visible).toBe(true);
    expect(view.panMount.children.length).toBe(1);
    const flash = view.muzzleMount.children.find((c) => (c as Sprite).isSprite) as Sprite;
    expect(flash.material.depthTest).toBe(false);

    const musket = {
      aim: 1,
      stage: null,
      cock: 'full' as const,
      stageFraction: 0,
      context: { speed: 0 },
      phase: 'idle' as const,
      currentStageSeconds: 0,
      makeReadyDuration: () => 0.9,
      tuning: { raiseSeconds: 0.25, lockTime: 0.07 },
    };
    const m = { musket, item: { id: 'militia-musket' }, viewDipRad: 0 };
    visuals.frame(m, 1 / 60, 1 / 60);
    expect(visuals.view.root.visible).toBe(false);
    expect(visuals.viewDipDeg).toBe(0);
    // The trigger falls (pan flash), the ball leaves (muzzle flash): the clip is at 0.03 s.
    visuals.panFlashNow();
    visuals.fireFlash();
    expect(view.driver.fireClipTime).toBeCloseTo(0.03, 6);
    // Flashing, the light sits at the muzzle mount (in camera space) while the placeholder is hidden.
    visuals.frame(m, 1 / 60, 1 / 60);
    expect(visuals.view.light.intensity).toBeGreaterThan(0);
    view.muzzleMount.updateWorldMatrix(true, false);
    const at = camera.worldToLocal(view.muzzleMount.localToWorld(new Vector3(0, 0.02, 0.1)));
    expect(visuals.view.light.position.distanceTo(at)).toBeLessThan(0.05);
    // A reload stage asks for a view dip (once the recoil clip has settled).
    visuals.frame(
      { ...m, musket: { ...musket, phase: 'reload' as const, stage: 'prime' as const } },
      0.4,
      0.4,
    );
    visuals.frame(
      {
        ...m,
        musket: {
          ...musket,
          phase: 'reload' as const,
          stage: 'prime' as const,
          currentStageSeconds: 1,
        },
      },
      1 / 60,
      1 / 60,
    );
    expect(visuals.viewDipDeg).toBe(16);
    // Back to the placeholder: the flashes return to the gun group.
    visuals.setFp(null);
    expect(view.muzzleMount.children.length).toBe(0);
    expect(visuals.viewDipDeg).toBe(0);
    visuals.frame(m, 1 / 60, 1 / 60);
    expect(visuals.view.root.visible).toBe(true);
  });
});
