/**
 * The gun drill in a running mission (E-19). Lazy: mission-npc.ts imports this only for a mission
 * whose data names the `gun-drill` behavior, so it stays out of the main and NPC chunks.
 *
 * It joins the two halves: the level's gun props (the `level.guns` command) and the NPC world's
 * crews (gun-crew.ts), then on each shot sends `gun.fired` (the report, src/audio), raises a smoke
 * bank in the musket's smoke field and kicks the camera of a player standing near.
 *
 * Debug: state section `gun-drill`, the "Gun drill" panel and
 * `__game.command('gun', op, id?, value?)`: `jump <id> <stage>`, `hold <id> <on>`,
 * `variant <id> <round>`, `flash <on>` (muzzle flashes stay lit).
 */
import type { Object3D } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import type { NpcWorld } from '../npc/npc-world';
import type { Puff, SmokeField } from '../weapons/smoke';
import { GunBattery, type GunPiece } from './gun-crew';
import { GunKit, GunPieceView } from './gun-view';
import { GUN_POINTS, KICK, type DrillStage, type DrillVariant } from './gun-tuning';

declare module '../../core/game-events' {
  interface GameEvents {
    /** A field piece fired (E-19), at its muzzle. */
    'gun.fired': { gun: string; x: number; y: number; z: number; variant?: string };
  }
}

/** A gun prop the level has placed (`level.guns`). `rotY` is the prop's (muzzle toward +Z at 0). */
export interface LevelGun {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  object: Object3D;
}

export interface GunDrillOptions {
  presetId: string;
  /** Where the picture is taken from (the camera: cutscenes move it). */
  viewer: () => { x: number; z: number };
  /** Where the player stands, for the kick. */
  player?: () => { x: number; z: number };
  kick?: (pitchDeg: number, rollDeg: number) => void;
  /** The smoke the muskets draw (the report's bank goes into it). */
  smoke?: Pick<SmokeField, 'spawn' | 'drop'> | null;
}

/** Cannon banks one gun keeps in the air (spec section 6); the oldest goes first. */
const BANKS_PER_GUN = 2;
/** A camera farther than this from the player is a scene's: no kick, m. */
const OWN_EYES = 2.5;
const NO_GUNS: readonly LevelGun[] = [];

export function attachGunDrill(
  engine: Engine,
  world: NpcWorld,
  options: GunDrillOptions,
): () => void {
  const kit = new GunKit();
  const views: GunPieceView[] = [];
  const banks = new Map<string, Puff[]>();
  let battery: GunBattery | null = null;
  let source: readonly LevelGun[] = NO_GUNS;
  let count = 0;
  let flashHeld = false;

  /** A gun-frame point `(0, y, z)` of the piece in the world. */
  const at = (p: GunPiece, y: number, z: number): { x: number; y: number; z: number } => ({
    x: p.site.x + z * Math.sin(p.site.rotY),
    y: p.site.y + y,
    z: p.site.z + z * Math.cos(p.site.rotY),
  });

  const onFire = (p: GunPiece): void => {
    const muzzle = at(p, GUN_POINTS.muzzle.y, GUN_POINTS.muzzle.z);
    engine.bus.emit('gun.fired', { gun: p.site.id, ...muzzle, variant: p.drill.variant });
    // Beyond the middle range there is only the report.
    const smoke = options.smoke;
    if (smoke && p.lod !== 'audio') {
      const dir = { x: -Math.sin(p.site.rotY), y: 0, z: -Math.cos(p.site.rotY) };
      const list = banks.get(p.site.id) ?? [];
      banks.set(p.site.id, list);
      while (list.length >= BANKS_PER_GUN) smoke.drop(list.shift() as Puff);
      list.push(smoke.spawn('cannon', at(p, GUN_POINTS.muzzle.y, GUN_POINTS.muzzle.z - 0.8), dir));
      smoke.spawn('pan', at(p, GUN_POINTS.vent.y + 0.1, GUN_POINTS.vent.z));
    }
    const me = options.player?.();
    if (!me || !options.kick) return;
    const eye = options.viewer();
    if (Math.hypot(eye.x - me.x, eye.z - me.z) > OWN_EYES) return;
    const near = 1 - Math.hypot(p.site.x - me.x, p.site.z - me.z) / KICK.range;
    if (near <= 0) return;
    options.kick(KICK.pitchDeg * near, KICK.rollDeg * near * (p.drill.rounds % 2 === 0 ? 1 : -1));
  };

  const clear = (): void => {
    battery?.release();
    battery = null;
    for (const v of views.splice(0)) v.dispose();
  };

  /** Follows the level: a stage swap or a late model load brings another list. */
  const sync = (): void => {
    const list = engine.hasCommand('level.guns')
      ? (engine.command('level.guns') as readonly LevelGun[])
      : NO_GUNS;
    if (list === source && list.length === count) return;
    clear();
    source = list;
    count = list.length;
    if (count === 0) return;
    // The drill's frame has the muzzle toward -Z: the prop's, turned half round.
    battery = new GunBattery(
      world,
      list.map((g) => ({ id: g.id, x: g.x, y: g.y, z: g.z, rotY: g.rotY + Math.PI })),
      { presetId: options.presetId, onFire },
    );
    list.forEach((g, i) => {
      const view = new GunPieceView((battery as GunBattery).pieces[i] as GunPiece, g.object, kit);
      view.holdFlash = flashHeld;
      view.mount(g.object.parent ?? g.object);
      views.push(view);
    });
  };

  const state = (): Record<string, unknown> => ({
    fires: battery?.fires ?? 0,
    pieces: (battery?.pieces ?? []).map((p) => ({
      id: p.site.id,
      group: p.group,
      lod: p.lod,
      crew: p.crewCount,
      variant: p.drill.variant,
      stage: p.drill.stage,
      t: Math.round(p.drill.stageT * 100) / 100,
      rounds: p.drill.rounds,
      recoil: Math.round(p.drill.recoil01 * 100) / 100,
      men: p.men.map((m) =>
        m ? [Math.round(m.st.x * 10) / 10, Math.round(m.st.z * 10) / 10, m.st.drill] : null,
      ),
    })),
  });

  const hold = (p: GunPiece, on: boolean): void => {
    p.held = on;
  };
  const holdFlash = (on: boolean): void => {
    flashHeld = on;
    for (const v of views) v.holdFlash = on;
  };

  const removers = [
    engine.addStepSystem('gun-drill', (_w, dt) => {
      sync();
      const eye = options.viewer();
      battery?.step(dt, eye.x, eye.z);
    }),
    engine.addFrameSystem('gun-view', () => {
      for (const v of views) v.update();
    }),
    engine.addStateSection('gun-drill', state),
    engine.addCommand('gun', (op, id, value) => {
      const piece = typeof id === 'string' ? battery?.piece(id) : undefined;
      if (op === 'flash') holdFlash(id !== false);
      else if (op === 'jump') piece?.drill.jumpTo(value as DrillStage);
      else if (op === 'hold') {
        if (piece) hold(piece, value !== false);
      } else if (op === 'variant') piece?.drill.setVariant(value as DrillVariant);
      else if (op !== undefined && op !== 'state') throw new Error(`gun: unknown op ${String(op)}`);
      return state();
    }),
    engine.debug.register('Gun drill', (ui) => {
      ui.text('pieces', () =>
        (battery?.pieces ?? [])
          .map((p) => `${p.group ?? '-'} ${p.lod} ${p.drill.stage} ${p.drill.rounds}`)
          .join(' | '),
      );
      ui.text('shots', () => String(battery?.fires ?? 0));
      ui.toggle(
        'hold fire',
        () => battery?.pieces.every((p) => p.held) ?? false,
        (on) => battery?.pieces.forEach((p) => hold(p, on)),
      );
      ui.toggle('hold the flash', () => flashHeld, holdFlash);
      ui.button('jump to fire', () => battery?.pieces.forEach((p) => p.drill.jumpTo('fire')));
    }),
  ];

  return () => {
    for (const r of removers.splice(0)) r();
    clear();
    kit.dispose();
  };
}
