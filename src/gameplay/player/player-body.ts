/**
 * True-first-person body (ADR 0005 §9): the player's own hero body, driven by the
 * animation runtime from the controller's speed, velocity and stance, seen from the
 * first-person camera. Head parts sit on the FP-hidden layer (the sun's shadow camera
 * still draws them, so the shadow has a head). The body is shifted under the camera so
 * the animated eyes sit just behind the view (a low-passed offset: lean is compensated,
 * the gait's head sway is not, so the feet stay planted). The musket view model stays on
 * the camera (E-07) until the upper-body layer holds it.
 */
import { Vector3, type Object3D } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import {
  AnimatedCharacter,
  type AnimSystem,
  type CharacterAsset,
  type GroundQuery,
  type Placement,
} from '../../render/anim';
import type { Player } from './player';

export interface PlayerBodyOptions {
  ground: GroundQuery;
  /** Camera this far in front of the animated eyes, m. */
  eyeMargin?: number;
  /** Follow rate of the alignment offset, 1/s. */
  alignRate?: number;
}

export class PlayerBody {
  readonly character: AnimatedCharacter;
  eyeMargin: number;
  alignRate: number;
  private readonly eyes: [Object3D, Object3D];
  private readonly eye = new Vector3();
  private readonly place: Placement = { x: 0, y: 0, z: 0 };
  private readonly last = { x: NaN, z: NaN };

  constructor(
    private readonly engine: Engine,
    private readonly player: Player,
    asset: CharacterAsset,
    options: PlayerBodyOptions,
  ) {
    this.eyeMargin = options.eyeMargin ?? 0.06;
    this.alignRate = options.alignRate ?? 4;
    const ch = new AnimatedCharacter(asset, {
      ground: options.ground,
      heading: player.heading,
      lod: 0,
    });
    ch.setFirstPerson(true);
    ch.snap(player.heading, player.controller.state.crouched ? 'crouch' : 'stand');
    const l = ch.model.getObjectByName('LeftEye');
    const r = ch.model.getObjectByName('RightEye');
    if (!l || !r) throw new Error('hero rig has no eye bones');
    this.eyes = [l, r];
    this.character = ch;
    // The crouch clip is a deep sneak: bring the crouched camera down to its eyes, or the
    // view floats above the body's head.
    const crouchIdle = asset.set.manifest.clips.find(
      (c) => c.stance === 'crouch' && c.rootSpeedMps === 0,
    );
    const t = player.rig.tuning;
    if (crouchIdle?.eyeHeight !== undefined)
      t.crouchEye = Math.min(t.crouchEye, crouchIdle.eyeHeight + this.cameraAboveEyes);
  }

  /** Crouched camera this far above the clip's eyes when the body lowers it, m. */
  readonly cameraAboveEyes = 0.06;

  /** Registers with the animation system as its focus character. */
  attach(anim: AnimSystem): () => void {
    return anim.add(this.character, (ch, dt) => this.drive(ch, dt), { focus: true });
  }

  private drive(ch: AnimatedCharacter, dt: number): Placement {
    const e = this.engine;
    const s = this.player.controller.state;
    // E-14: the body hides while the player sits (boat, horse). The seated hold (E-08b,
    // render/anim/seat.ts) serves NPC riders; a first-person seated body comes later.
    ch.root.visible = this.player.seat === null;
    const a = e.flags.test ? 1 : Math.min(1, Math.max(0, e.loop.alpha));
    const p = ch.params;
    p.speed = s.grounded ? s.speed : 0;
    p.vx = s.grounded ? s.velocity.x : 0;
    p.vz = s.grounded ? s.velocity.z : 0;
    p.stance = s.crouched ? 'crouch' : 'stand';
    p.heading = this.player.heading;
    p.grounded = s.grounded && !s.mantle;
    const pl = this.place;
    pl.x = s.prevFeet.x + (s.feet.x - s.prevFeet.x) * a;
    pl.y = s.prevFeet.y + (s.feet.y - s.prevFeet.y) * a;
    pl.z = s.prevFeet.z + (s.feet.z - s.prevFeet.z) * a;

    // Align the animated eyes under the camera (from the last posed frame).
    const pose = this.player.pose;
    // Last frame's matrices (the renderer refreshed them); no parent-chain walk.
    this.eye.setFromMatrixPosition(this.eyes[0].matrixWorld);
    const ex = this.eye.x;
    const ez = this.eye.z;
    this.eye.setFromMatrixPosition(this.eyes[1].matrixWorld);
    const eyeX = (ex + this.eye.x) / 2 - ch.root.position.x;
    const eyeZ = (ez + this.eye.z) / 2 - ch.root.position.z;
    const fx = Math.sin(pose.heading);
    const fz = -Math.cos(pose.heading);
    const wantX = pose.x - pl.x - eyeX - fx * this.eyeMargin;
    const wantZ = pose.z - pl.z - eyeZ - fz * this.eyeMargin;
    // A teleport (or the first frame) snaps; otherwise follow smoothly.
    const jump = Math.hypot(pl.x - this.last.x, pl.z - this.last.z);
    const snap = !(jump < 2);
    this.last.x = pl.x;
    this.last.z = pl.z;
    if (snap) ch.snap(this.player.heading, p.stance);
    const k = snap ? 1 : 1 - Math.exp(-this.alignRate * dt);
    ch.bodyOffset.x += (wantX - ch.bodyOffset.x) * k;
    ch.bodyOffset.z += (wantZ - ch.bodyOffset.z) * k;
    return pl;
  }
}
