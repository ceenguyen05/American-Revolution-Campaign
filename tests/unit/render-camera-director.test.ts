/**
 * E-25: the camera override (src/render/camera-director.ts) without a GPU: poses, blends, stacking,
 * hidden objects, and that the rig's own pose always comes back after the draw.
 */
import { describe, expect, it } from 'vitest';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { CameraDirector, OUT_OF_SHOT_LAYER } from '../../src/render/camera-director';

function rig(): PerspectiveCamera {
  const c = new PerspectiveCamera(70, 16 / 9, 0.1, 500);
  c.position.set(1, 2, 3);
  c.rotation.set(0.1, 0.2, 0, 'YXZ');
  c.updateMatrixWorld(true);
  return c;
}

const forward = (c: PerspectiveCamera): Vector3 => c.getWorldDirection(new Vector3());

const shot = (x: number, lookX = 0) => ({ x, y: 10, z: 0, lx: lookX, ly: 10, lz: -10 });

describe('CameraDirector', () => {
  it('does nothing without claims', () => {
    const d = new CameraDirector();
    const c = rig();
    expect(d.apply(c, 0.016)).toBe(false);
    expect(c.position.toArray()).toEqual([1, 2, 3]);
    expect(d.active).toBe(false);
    d.restore(c);
    expect(c.position.toArray()).toEqual([1, 2, 3]);
  });

  it('cuts to a shot, looks at the target, and restores the rig after the draw', () => {
    const d = new CameraDirector();
    const c = rig();
    const q0 = c.quaternion.clone();
    d.claim(() => ({ x: 50, y: 10, z: 0, lx: 50, ly: 10, lz: -20, fov: 40 }), { name: 'cut' });
    expect(d.apply(c, 0.016)).toBe(true);
    expect(c.position.toArray()).toEqual([50, 10, 0]);
    const f = forward(c);
    expect(f.x).toBeCloseTo(0, 5);
    expect(f.z).toBeCloseTo(-1, 5);
    expect(c.fov).toBe(40);
    expect(d.active).toBe(true);
    d.restore(c);
    expect(c.position.toArray()).toEqual([1, 2, 3]);
    expect(c.quaternion.angleTo(q0)).toBeLessThan(1e-5);
    expect(c.fov).toBe(70);
    expect(d.state().framesApplied).toBe(1);
  });

  it('applies before anything else reads the camera, and the world matrix is current', () => {
    const d = new CameraDirector();
    const c = rig();
    d.claim(() => shot(7), { name: 'cut' });
    d.apply(c, 0.016);
    // What a pre-render hook (terrain LOD, dome follow) would read.
    expect(c.matrixWorld.elements[12]).toBeCloseTo(7, 6);
    expect(c.matrixWorld.elements[13]).toBeCloseTo(10, 6);
  });

  it('eases in over blendIn seconds (smoothstep) and starts from the rig pose', () => {
    const d = new CameraDirector();
    const c = rig();
    c.position.set(0, 0, 0);
    c.updateMatrixWorld(true);
    const claim = d.claim(() => shot(100), { blendIn: 1 });
    d.apply(c, 0.5);
    expect(claim.weight).toBeCloseTo(0.5, 6);
    expect(c.position.x).toBeCloseTo(50, 4); // smooth(0.5) = 0.5
    d.restore(c);
    d.apply(c, 0.5);
    expect(claim.weight).toBe(1);
    expect(c.position.x).toBeCloseTo(100, 6);
  });

  it('holds its last pose while the provider has no shot, then eases out and drops the claim', () => {
    const d = new CameraDirector();
    const c = rig();
    let on = true;
    const claim = d.claim(() => (on ? shot(40) : null), { blendOut: 1 });
    d.apply(c, 0.016);
    d.restore(c);
    on = false;
    d.apply(c, 0.5);
    expect(claim.weight).toBeCloseTo(0.5, 6);
    expect(c.position.x).toBeGreaterThan(1);
    expect(c.position.x).toBeLessThan(40);
    d.restore(c);
    d.apply(c, 0.6);
    expect(claim.weight).toBe(0);
    d.restore(c);
    expect(c.position.toArray()).toEqual([1, 2, 3]);
    expect(d.claimCount).toBe(1); // not released, so it is kept for the next shot
    on = true;
    d.apply(c, 0.016);
    expect(c.position.x).toBe(40);
  });

  it('release eases out over blendOut and then the claim is gone', () => {
    const d = new CameraDirector();
    const c = rig();
    const claim = d.claim(() => shot(40), { blendOut: 0.4 });
    d.apply(c, 0.016);
    d.restore(c);
    claim.release();
    d.apply(c, 0.2);
    expect(claim.live).toBe(true);
    expect(claim.weight).toBeCloseTo(0.5, 6);
    d.restore(c);
    d.apply(c, 0.3);
    expect(claim.live).toBe(false);
    expect(d.claimCount).toBe(0);
    expect(d.active).toBe(false);
  });

  it('a release with no blend is a cut back', () => {
    const d = new CameraDirector();
    const c = rig();
    const claim = d.claim(() => shot(40));
    d.apply(c, 0.016);
    d.restore(c);
    claim.release();
    expect(d.apply(c, 0.016)).toBe(false);
    expect(c.position.toArray()).toEqual([1, 2, 3]);
    expect(d.claimCount).toBe(0);
  });

  it('stacks: the last claim wins, the lower one shows again when it ends', () => {
    const d = new CameraDirector();
    const c = rig();
    d.claim(() => shot(10), { name: 'a' });
    const top = d.claim(() => shot(90), { name: 'b' });
    d.apply(c, 0.016);
    expect(c.position.x).toBe(90);
    d.restore(c);
    top.release();
    d.apply(c, 0.016);
    expect(c.position.x).toBe(10);
    d.restore(c);
    expect(d.state().claims.map((x) => x.name)).toEqual(['a']);
  });

  it('applies roll', () => {
    const d = new CameraDirector();
    const c = rig();
    d.claim(() => ({ ...shot(0), roll: Math.PI / 2 }));
    d.apply(c, 0.016);
    const up = new Vector3(0, 1, 0).applyQuaternion(c.quaternion);
    expect(up.y).toBeCloseTo(0, 5);
    expect(Math.abs(up.x)).toBeCloseTo(1, 5);
  });

  it('keeps the first-person arms and listed bodies out of the shot, and gives them back', () => {
    const d = new CameraDirector();
    const c = rig();
    const mk = (): Mesh => new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const arm = mk();
    c.add(arm);
    const body = mk();
    body.layers.enable(3);
    const bodyMask = body.layers.mask;
    const bystander = mk();
    const claim = d.claim(() => shot(5), { hide: () => [body] });
    d.apply(c, 0.016);
    expect(arm.layers.mask).toBe(OUT_OF_SHOT_LAYER);
    expect(body.layers.mask).toBe(OUT_OF_SHOT_LAYER);
    expect(bystander.layers.mask).toBe(1);
    expect(d.state().hidden).toBe(2);
    d.restore(c);
    // A mesh that loads mid-shot (the arms arrive late) is picked up on the next frame.
    const late = mk();
    c.add(late);
    d.apply(c, 0.016);
    expect(late.layers.mask).toBe(OUT_OF_SHOT_LAYER);
    d.restore(c);
    claim.release();
    d.apply(c, 0.016);
    expect(arm.layers.mask).toBe(1);
    expect(late.layers.mask).toBe(1);
    expect(body.layers.mask).toBe(bodyMask);
  });

  it('hideViewModel: false leaves the arms in', () => {
    const d = new CameraDirector();
    const c = rig();
    const arm = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    c.add(arm);
    d.claim(() => shot(5), { hideViewModel: false });
    d.apply(c, 0.016);
    expect(arm.layers.mask).toBe(1);
  });

  it('clear drops every claim at once and returns hidden objects', () => {
    const d = new CameraDirector();
    const c = rig();
    const arm = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    c.add(arm);
    d.claim(() => shot(5));
    d.apply(c, 0.016);
    d.restore(c);
    d.clear();
    expect(arm.layers.mask).toBe(1);
    expect(d.apply(c, 0.016)).toBe(false);
    expect(d.claimCount).toBe(0);
  });

  it('orbit circles the rig for its seconds and then ends by itself', () => {
    const d = new CameraDirector();
    const c = rig();
    const claim = d.orbit(2, 8, { blendIn: 0, blendOut: 0 });
    d.apply(c, 0.5);
    const centre = new Vector3(1, 2, 3);
    const dist = Math.hypot(c.position.x - centre.x, c.position.z - centre.z);
    expect(dist).toBeCloseTo(8, 5);
    d.restore(c);
    d.apply(c, 0.5);
    d.restore(c);
    d.apply(c, 1.5); // past the end: released, no blend, gone
    d.restore(c);
    expect(claim.live).toBe(false);
    expect(c.position.toArray()).toEqual([1, 2, 3]);
  });

  it('state reports claims for the debug panel', () => {
    const d = new CameraDirector();
    const c = rig();
    d.claim(() => shot(5), { name: 'cutscene' });
    d.apply(c, 0.016);
    const s = d.state();
    expect(s.active).toBe(true);
    expect(s.claims[0]).toMatchObject({ name: 'cutscene', weight: 1, released: false });
    expect(s.lastShot?.x).toBeCloseTo(5, 6);
  });
});
