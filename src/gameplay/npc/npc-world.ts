/**
 * NPC world (E-11a): the fixed-step simulation of a mission's actors and group members on
 * placeholder bodies. Pure: no engine, renderer or physics. The system (npc-system.ts)
 * feeds it the player each step and turns its events into mission events and bus events.
 *
 * Data-driven from `MissionDef.actors` and `groups` and the behavior names in BEHAVIORS_V1:
 * - `idle`, `scripted`: stand (scripted is driven by the script and never senses).
 * - `patrol:<path>`: walk the route at the pace, standing `pause` s at each point; a loop
 *   goes round, an open route turns back at its ends. A group walks it in file.
 * - `ride:<path>`: the same at a mounted pace, no pauses; an open route ends at its end.
 * - `goto:<place>`: walk straight to a marker or zone and stand there.
 * - `guard:<zone>`: stand watch at the spawn.
 * - `stop-travellers:<zone>`: stand watch; while challenging a player inside (or near) the
 *   zone, walk up to them.
 * - E-11b: `follow`, `escort`, `flee`, `crowd`, `panic`, `line-hold`, `line-advance`,
 *   `column-march`, `retreat`, `skirmish`, `volley-by-subdivision`, `charge-bayonet`,
 *   `open-order-advance`, `ambush-from-cover` (npc-tactics.ts moves them, npc-combat.ts
 *   fires the muskets, morale.ts keeps each group's morale).
 * - any other name stands idle (logged once).
 *
 * Senses (patrol, guard, stop-travellers on a side hostile to the player): a vision cone
 * (range and half angle per actor or group `npc` tuning), a sight range that shrinks in the
 * dark, for a crouching or still player and in fog, grows when the player is lit (a
 * lantern) or running; hearing by gait and shots. They fill a detection meter (perception
 * .ts); at SUSPICIOUS the NPC stops and looks, at 1 it spots the player and challenges for
 * CHALLENGE_SECONDS (a patrol halts as one), then lets them go and cannot spot them again
 * for COOLDOWN_SECONDS. While any NPC of an actor id or group id challenges, that id is
 * "spotting" (`spotted` events, the `spotted` condition).
 *
 * Zones: the world reports who stands in which zone of the loaded stage (the player, each
 * actor, each group while any living member is inside) as `zone` events when it changes.
 *
 * Combat (E-11b): groups are units (`units`: anchor, morale, volley turn); hits and
 * scripted casualties take men out (`died`, `downed`, `strength` events), the player's
 * wounds come back as `playerHit` / `playerDied`. Checkpoints carry all of it, the muskets
 * and the balls in flight included.
 *
 * E-11c seams: group members are made by `memberSlots` (formation slots from a seed per
 * group); crowds, pools and update-rate tiers replace it.
 */
import {
  START_STAGE,
  parseBehavior,
  parseMemberSelector,
  type NpcTroop,
  type ActorDef,
  type GroupDef,
  type MapDef,
  type MissionDef,
  type NativeCamp,
  type NpcTuningDef,
  type RoleDef,
  type Side,
  type Weather,
  type ZoneDef,
} from '../../missions/schema';
import {
  closestS,
  distanceToZone,
  inZoneShape,
  makeRoute,
  nextPointS,
  normalizeS,
  pointAt,
  zoneCenter,
  type Route,
  type RoutePoint,
} from './geometry';
import {
  CHALLENGE_SECONDS,
  COOLDOWN_SECONDS,
  DEFAULT_PATROL_PAUSE,
  DEFAULT_SENSES,
  FILE_SPACING,
  METER,
  COLLAPSE_HEAT,
  MODE_OF,
  MOUNT_SPREAD,
  NOISE,
  CARRIED_BODY_LIFT,
  CATCH_UP,
  NPC_PAIR_KINDS,
  PACE_SPEED,
  PAIR_WITH_PLAYER,
  SENTRY_MODES,
  STOP_DISTANCE,
  STOP_ZONE_MARGIN,
  TURN_RATE_FOOT,
  TURN_RATE_MOUNTED,
  defaultPace,
  hostile,
  type NpcMode,
  type NpcPairKind,
} from './npc-tuning';
import {
  ambientAt,
  angleDiff,
  gaitOf,
  headingTo,
  hearRate,
  inCone,
  lanternLight,
  noiseRadius,
  sightRange,
  sightRate,
  stepMeter,
  type ConeHit,
  type Gait,
  type PlayerCues,
} from './perception';
import {
  NpcCombat,
  aimHeading,
  type CombatHost,
  type NpcCombatSave,
  type SmokeLike,
} from './npc-combat';
import {
  CHARGE,
  MORALE,
  RING,
  TROOP,
  FLINCH_RADIUS,
  enemies,
  fightingSide,
  roleFightingSide,
  isOfficer,
  npcFirearm,
  troopOf,
  type Troop,
} from './npc-combat-tuning';
import {
  freshMorale,
  moraleLoss,
  moraleOfficer,
  moraleOrder,
  moraleShock,
  stepMorale,
  type Morale,
} from './morale';
import {
  freshUnit,
  keepPairSlot,
  moveTactic,
  orderUnit,
  ringRadius,
  ringSlot,
  slotKindFor,
  slotOffset,
  slotPoint,
  stepUnit,
  type Near,
  type NpcUnit,
  type NpcUnitState,
  type TacticsHost,
} from './npc-tactics';
import type { RayCaster } from '../weapons/projectiles';
import type { FirearmItem } from '../weapons/musket-tuning';
import { memberCharacter, seedOf, seeded } from './member-character';

const DEG = Math.PI / 180;
/** Modes moved by npc-tactics.ts. */
const TACTIC_MODES: ReadonlySet<NpcMode> = new Set<NpcMode>([
  'follow',
  'escort',
  'flee',
  'crowd',
  'panic',
  'line',
  'advance',
  'column',
  'retreat',
  'skirmish',
  'volley',
  'charge',
  'open-order',
  'ambush',
  'present',
]);
/** Units look for the nearest enemy every this many steps (4 Hz). */
const UNIT_LOOK_EVERY = 15;
/** Seconds a man takes to fall when killed or put down. */
const FALL_SECONDS = 0.6;
/** E-27: seconds a riderless horse gallops before it stands (G). */
export const HORSE_RUN_SECONDS = 6;
/** Senses run every SENSE_EVERY steps per NPC, staggered (20 Hz at the 60 Hz step). */
export const SENSE_EVERY = 3;
/** Player eye and chest heights over the feet, m. */
const CHEST = 1.25;
const CHEST_CROUCHED = 0.75;
const NPC_EYE = 1.6;
const NPC_EYE_MOUNTED = 2.5;

export type AlertState = 'calm' | 'suspicious' | 'challenge';

/** One NPC's simulation state (everything a checkpoint needs; JSON-safe). */
export interface NpcAgentState {
  x: number;
  y: number;
  z: number;
  /** Radians, 0 = north (-z), clockwise. */
  heading: number;
  /** Arc length on the route (path modes). */
  s: number;
  dir: 1 | -1;
  /** Seconds left standing at a route point. */
  wait: number;
  /** Walking to the route (path modes after a behavior change). */
  joining: boolean;
  /** Reached the place (goto) or the end of an open ride. */
  arrived: boolean;
  meter: number;
  /** Seconds since anything was noticed. */
  since: number;
  alert: AlertState;
  /** Seconds left of the challenge. */
  alertLeft: number;
  /** Seconds left before this NPC can spot the player again. */
  cool: number;
  lookX: number;
  lookZ: number;
  dead: boolean;
  wounded: boolean;
  // E-11b ----------------------------------------------------------------
  /** Wounded in play and out of the fight (lies where he fell). */
  down: boolean;
  /** 0 standing .. 1 lying (falls over FALL_SECONDS). */
  fall: number;
  /** Kneeling or crouched (skirmish and ambush spots, flight ended). */
  crouch: boolean;
  /**
   * Musket drill: none | ready | present | fire | reload | out | thrust; E-19: butt (a blow
   * with the musket butt) | E-33: sabre (a rider's cut) | stagger (reeling from one; `drillT` is the time left).
   */
  drill: string;
  drillT: number;
  /** E-19: seconds before this man may swing the butt again. */
  melee: number;
  /** Mark: 'player', an NPC id, or null. */
  target: string | null;
  /** Seconds before presenting at will. */
  hes: number;
  /** This shot: 0 at will, 1 aimed volley, 2 later volley, 3 salute (9: thrust landed). */
  volley: number;
  shots: number;
  /** Hits taken while staying on his feet (an essential man, a wound); the view flinches on a change. */
  hits?: number;
  /** E-15: comrades struck beside him (the view flinches on a change). */
  flinch?: number;
  /**
   * E-20: seconds left crouched after a ball went by, seconds before he heeds another, and
   * how many have gone by him. Absent until the first.
   */
  duck?: number;
  duckRest?: number;
  ducks?: number;
  /** Skirmish, ambush and crowd spot. */
  spot: boolean;
  spotX: number;
  spotZ: number;
  visits: number;
  /**
   * E-21a: has given up (`surrender`): the piece is down, he is nobody's target and fires at
   * nobody, and he no longer counts toward his unit's strength. Absent in older saves.
   */
  yielded: boolean;
  /**
   * E-27: the horse a rider lost (a mounted casualty, or a rider shot down): `run` gallops
   * off riderless and then stands, `stand` stays put, `dead` lies. Absent = the man is still
   * up, or never rode. The rest are the horse's own pose (`hfall` 0 standing .. 1 lying,
   * `ht` seconds spent running).
   */
  horse?: 'run' | 'stand' | 'dead';
  hx?: number;
  hy?: number;
  hz?: number;
  hheading?: number;
  hfall?: number;
  ht?: number;
}

export interface NpcAgent {
  /** Actor id, or `<group>#<n>` for a group member. */
  readonly id: string;
  readonly actor: string | null;
  readonly group: string | null;
  readonly member: number;
  /** The id `spotted` events name: the actor id or the group id. */
  readonly by: string;
  readonly side: Side;
  /** Side in a fight: `side`, or a Native's camp as a side (`fightingSide`, ADR 0020 D10). */
  readonly fights: Side;
  readonly character: string;
  /** In the saddle now (E-27: false once a casualty or a wound has unhorsed him). */
  mounted: boolean;
  /** E-27: the riderless horse's previous x and z, for render interpolation. */
  hpx: number;
  hpz: number;
  readonly lantern: boolean;
  /** The actor's or group's `npc` tuning from the data. */
  readonly tuning: NpcTuningDef | undefined;
  /** Creation order (sense stagger). */
  readonly index: number;
  // E-11b
  readonly armed: boolean;
  /** Debug: a drill pose the view shows instead of `st.drill` (`npc drill`), null off. */
  pose?: string | null;
  readonly firearm: FirearmItem | null;
  readonly troop: Troop;
  /** Opens fire at, m (troop default or `npc.fireAt`). */
  readonly fireRange: number;
  /** Kept alive in play (ADR 0012 S-38). */
  readonly essential: boolean;
  readonly officer: boolean;
  /** Follow or escort target ('player', an actor or a group id). */
  follow: string | null;
  behavior: string;
  mode: NpcMode;
  route: Route | null;
  place: { x: number; z: number } | null;
  zone: ZoneDef | null;
  /** Formation slot for standing modes, and the spawn heading. */
  homeX: number;
  homeZ: number;
  homeHeading: number;
  /** Place in file behind the leader (path modes, group members). */
  slot: number;
  leader: NpcAgent | null;
  sight: number;
  fov: number;
  speed: number;
  pause: number;
  st: NpcAgentState;
  /** Previous step's pose, for render interpolation. */
  px: number;
  py: number;
  pz: number;
  pheading: number;
  /** Last sense tick (debug). */
  range: number;
  seen: boolean;
  heard: boolean;
}

export type NpcEvent =
  | { type: 'zone'; zone: string; who: string; inside: boolean }
  | { type: 'spotted'; by: string; on: boolean }
  | { type: 'challenge'; npc: string; by: string; x: number; z: number }
  | { type: 'suspicious'; npc: string; by: string }
  // E-11b
  /** Killed in play (`by` the shooter: 'player' or an NPC id). Scripted deaths send none. */
  | {
      type: 'died';
      npc: string;
      actor: string | null;
      group: string | null;
      by: string;
      x?: number;
      z?: number;
    }
  /** Wounded in play and down (out of the fight). */
  | { type: 'downed'; npc: string; actor: string | null; group: string | null; by: string }
  /** A group's share still standing changed (in play or by script). */
  | { type: 'strength'; group: string; fraction: number }
  | { type: 'morale'; group: string; morale: Morale }
  /** E-15: an enemy ball passed close by the player, at its closest point. */
  | { type: 'nearMiss'; x: number; y: number; z: number; distance: number }
  /** E-15: an NPC's ball struck the ground, a wall or timber. */
  | { type: 'strike'; x: number; y: number; z: number }
  /** A man's musket work (a reload stage begun, the cock, a misfire): for the sound of it. */
  | { type: 'handling'; npc: string; what: string; x: number; y: number; z: number }
  | {
      type: 'fired';
      npc: string;
      by: string;
      x: number;
      y: number;
      z: number;
      volley: boolean;
      salute: boolean;
    }
  | { type: 'playerHit'; damage: number; health: number; by: string; x: number; z: number }
  /** Story difficulty: the player fell and gets up again. */
  | { type: 'playerDown' }
  | { type: 'playerDied' };

/** A light a level puts in the world (a doorway lantern, a fire). */
export interface NpcLight {
  x: number;
  z: number;
  /** Full light inside, m (default 2). */
  inner?: number;
  /** No light past, m (default 7). */
  outer?: number;
}

export interface NpcWorldOptions {
  /** Ground height; default 0. */
  groundAt?: (x: number, z: number) => number;
  /** Line of sight from the NPC's eye to the player's chest, 0 blocked to 1 clear; default clear. */
  sightLine?: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number;
  /** Stage the world has loaded (default the first). */
  stage?: string;
  /** Called once per behavior name this build does not run. */
  onUnsupported?: (name: string) => void;
  /** E-11b: the smoke field NPC shots puff into (the player's, so sight lines see it). */
  smoke?: SmokeLike | null;
  /** E-11b: walls, buildings and terrain for NPC balls; default the ground height. */
  ballCast?: RayCaster | null;
}

/** E-20: where a rider sits in the world now (a boat writes it every step). */
export interface RideSeat {
  x: number;
  y: number;
  z: number;
  heading: number;
  rowing: boolean;
}

/** E-20: a moving thing with seats (a boat). Returns false when it has no such seat. */
export interface RidePlatform {
  seat(kind: 'crew' | 'passenger', index: number, out: RideSeat): boolean;
}

/** E-20: who rides: actor ids (crew) and actor or group ids (passengers), in seat order. */
export interface RideSpec {
  crew: readonly string[];
  passengers: readonly string[];
}

/** E-20: NPCs set aside while a role segment plays (out of the world, exactly as they stood). */
interface FrozenLayer {
  agents: NpcAgent[];
  units: Map<string, NpcUnit>;
  muskets: Map<string, NpcCombat['muskets'] extends Map<string, infer M> ? M : never>;
}

/** What `capture` returns and `restore` takes (`WorldSnapshot.systems.npc`). */
export interface NpcSave {
  v: 1;
  stage: string;
  steps: number;
  hour: number;
  hourTo: number;
  hourLeft: number;
  weather: Weather;
  alertness: number;
  playerSide: Side;
  spawned: string[];
  behaviors: Record<string, string>;
  agents: Record<string, NpcAgentState>;
  zones: Record<string, string[]>;
  spotted: string[];
  /** E-11b: each group's anchor, morale and volley turn. */
  units?: Record<string, NpcUnitState>;
  /** E-11b: muskets in use, balls in flight, the player's wounds, the wound stream. */
  combat?: NpcCombatSave;
  /** E-08c: pairs made by mission data (absent in checkpoints made before E-08c). */
  pairs?: NpcPair[];
  /**
   * E-21b: actor ids in the world, saved only for a mission with a hidden actor
   * (`ActorDef.initial: false`); absent = the actors that start spawned.
   */
  spawnedActors?: string[];
  /** E-21b: ids (actor, group or `group#n`) held from firing; absent = none. */
  holdFire?: string[];
  /** E-20: agent ids set aside while a role segment plays; absent = none. */
  frozen?: string[];
}

/**
 * E-08c: a pair from mission data (ADR 0020 D11), as the `pair` action gave it: `actor` is
 * the wounded man (assist) or the body (carry); `with` holds the helper, or the bearers with
 * the man at the shoulders first. Members of `with` are actor ids or `'player'`.
 */
export interface NpcPair {
  kind: NpcPairKind;
  actor: string;
  with: string[];
}

/** What `playerPair` reports: `data` for a pair from mission data, false for the S-20 rule. */
export interface PlayerPairView {
  id: string;
  kind: NpcPairKind;
  data: boolean;
  formed: boolean;
}

/**
 * The member a pair's others keep station on: the player when in it (the player moves
 * on their own), else the helper (assist) or the man at the shoulders (carry).
 */
export function pairAnchor(p: NpcPair): string {
  return p.with.includes('player') ? 'player' : (p.with[0] ?? p.actor);
}

/**
 * Where member `id` stands in the anchor's frame (m right, m forward), or null for the anchor
 * itself and for non-members. Assist: the wounded man 0.45 m on the helper's right. Carry: the
 * feet 1.7 m ahead of the shoulders, the body half-way between (the anchor may be either end).
 */
export function pairOffset(p: NpcPair, id: string): { right: number; forward: number } | null {
  const anchor = pairAnchor(p);
  if (id === anchor) return null;
  if (p.kind === 'assist') {
    if (id !== p.actor) return null;
    const o = PAIR_WITH_PLAYER.assist;
    return { right: o.right, forward: o.forward };
  }
  if (id !== p.actor && !p.with.includes(id)) return null;
  // From the shoulders the feet are ahead; from the feet the shoulders are behind.
  const sign = p.with.indexOf(anchor) === 1 ? -1 : 1;
  const full = PAIR_WITH_PLAYER.carry.forward * sign;
  return { right: 0, forward: id === p.actor ? full / 2 : full };
}

const LANTERN_ITEM = 'hand-lantern';

function freshState(x: number, y: number, z: number, heading: number): NpcAgentState {
  return {
    x,
    y,
    z,
    heading,
    s: 0,
    dir: 1,
    wait: 0,
    joining: false,
    arrived: false,
    meter: 0,
    since: 0,
    alert: 'calm',
    alertLeft: 0,
    cool: 0,
    lookX: x,
    lookZ: z,
    dead: false,
    wounded: false,
    down: false,
    fall: 0,
    crouch: false,
    drill: 'none',
    drillT: 0,
    melee: 0,
    target: null,
    hes: 0,
    volley: 0,
    shots: 0,
    spot: false,
    spotX: x,
    spotZ: z,
    visits: 0,
    yielded: false,
  };
}

/**
 * An NPC's firearm: from a group loadout, else by character; a troop class set in the data
 * arms an unarmed man (`unarmed` disarms).
 */
function armsFor(
  character: string,
  loadout: readonly string[] | null,
  troop: NpcTroop | undefined,
): FirearmItem | null {
  if (troop === 'unarmed') return null;
  const f = npcFirearm(character, loadout ?? undefined);
  if (f || !troop) return f;
  return npcFirearm(troop === 'militia' ? 'militia-man' : 'redcoat-line-infantry', undefined);
}

/** Small string hash for per-group seeds (formation scatter). */
export { seedOf };

/**
 * Formation slots for a group's members around its spawn (slots stay fixed; faces and garments come from the pools in looks.ts).
 * Offsets in metres, from the spawn heading: line abreast, column two abreast, skirmish
 * 4 m apart, crowd scattered (seeded by the group id), patrol in file.
 */
export function memberSlots(g: GroupDef): Array<{ x: number; z: number; heading?: number }> {
  const h = (g.spawn.headingDeg ?? 0) * DEG;
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const rx = Math.cos(h);
  const rz = Math.sin(h);
  const cx = g.spawn.position.x;
  const cz = g.spawn.position.z;
  const n = Math.max(1, Math.floor(g.count));
  const seed = seedOf(g.id);
  // E-21b: horsemen keep wider order.
  const sp = g.mount !== undefined ? MOUNT_SPREAD : 1;
  const out: Array<{ x: number; z: number; heading?: number }> = [];
  for (let i = 0; i < n; i++) {
    let f = 0;
    let r = 0;
    switch (g.formation) {
      case 'line':
        r = (i - (n - 1) / 2) * 0.9 * sp;
        break;
      case 'ring': {
        // E-21b: evenly round the spawn point, each man facing outward.
        const slot = ringSlot(i, n, sp);
        f = slot.f;
        r = slot.r;
        out.push({
          x: cx + fx * f + rx * r,
          z: cz + fz * f + rz * r,
          heading: h + slot.facing,
        });
        continue;
      }
      case 'column':
        f = -Math.floor(i / 2) * 1.2 * sp;
        r = ((i % 2) - 0.5) * 0.9 * sp;
        break;
      case 'skirmish':
        r = (i - (n - 1) / 2) * 4;
        f = (seeded(seed, i) - 0.5) * 2;
        break;
      case 'crowd': {
        const radius = 1.2 * Math.sqrt(n) * Math.sqrt(seeded(seed, i));
        const a = seeded(seed, i + 101) * Math.PI * 2;
        r = Math.cos(a) * radius;
        f = Math.sin(a) * radius;
        break;
      }
      case 'patrol':
        f = -i * FILE_SPACING * sp;
        break;
    }
    out.push({ x: cx + fx * f + rx * r, z: cz + fz * f + rz * r });
  }
  return out;
}

export class NpcWorld implements CombatHost, TacticsHost {
  readonly agents: NpcAgent[] = [];
  /** E-11b: one unit per spawned group of the stage (anchor, morale, volley turn). */
  readonly units = new Map<string, NpcUnit>();
  /** E-33: some unit is a ring (the combat step skips the ring reload check when none is). */
  hasRings = false;
  /** E-11b: muskets, balls and wounds. */
  readonly combat: NpcCombat;
  /** Stage whose NPCs are in the world. */
  stage: string;
  /** Mission alertness 0 calm .. 3 combat (raises sight and fill rates). */
  alertness = 0;
  /** The player's side in a fight: the role's side, or a Native role's camp (`setRole`). */
  playerSide: Side;
  /** Local solar hour now and the blend toward `hourTo` over `hourLeft` s. */
  hour: number;
  hourTo: number;
  hourLeft = 0;
  weather: Weather;
  /** Ambient light at the player's place, and the light there including lanterns (last step). */
  ambient = 1;
  playerLight = 1;
  playerGait: Gait = 'still';
  /** Steps run (sense stagger; saved). */
  steps = 0;
  /** Senses on (the debug panel can turn them off). */
  sensesOn = true;
  /** Behavior names seen that this build does not run. */
  readonly unsupported = new Set<string>();
  readonly lights: NpcLight[] = [];
  readonly groundAt: (x: number, z: number) => number;
  readonly sightLine: NonNullable<NpcWorldOptions['sightLine']>;
  private readonly onUnsupported: (name: string) => void;
  private readonly spawned = new Set<string>();
  /** E-21b: actors in the world (those with `initial: false` join by `spawnActor`). */
  private spawnedActors = new Set<string>();
  private readonly overrides = new Map<string, string>();
  private readonly routes = new Map<string, Route>();
  private readonly actorDefs = new Map<string, ActorDef>();
  private readonly groupDefs = new Map<string, GroupDef>();
  /** zone id -> who is inside (player, actor ids, group ids), as last reported. */
  private zoneState = new Map<string, Set<string>>();
  private spottedState = new Set<string>();
  private zonesOfStage: readonly ZoneDef[] = [];
  private readonly noises: Array<{ x: number; z: number; radius: number }> = [];
  private ambientKey = NaN;
  private readonly events: NpcEvent[] = [];
  /** Events made between steps (despawns, stage changes), sent with the next step's. */
  private readonly pending: NpcEvent[] = [];
  /** Groups with a member not calm this step (their walkers halt). */
  private readonly haltedGroups = new Set<string>();
  private readonly cone: ConeHit = { inside: false, dist: 0, angle: 0 };
  private readonly rp: RoutePoint = { x: 0, z: 0, heading: 0 };
  private seenNow = new Set<string>();
  /** Living, standing members of each group in member order (rebuilt each step). */
  private readonly living = new Map<string, NpcAgent[]>();
  private readonly byId = new Map<string, NpcAgent>();
  /** Groups whose strength changed since the last report. */
  private readonly strengthDirty = new Set<string>();
  private inStep = false;
  private lastPlayer: PlayerCues | null = null;
  /**
   * E-08b: pair kinds set by the `npc pair` command, by agent id (null = never paired). Not
   * saved; mission data pairs through the derived rule in `pairOf`.
   */
  readonly pairOverrides = new Map<string, NpcPairKind | null>();
  /** Agents standing in their pair slot this step and last step. */
  private pairLocked = new Set<string>();
  private pairLockedPrev = new Set<string>();
  private readonly slotTmp = { x: 0, z: 0, heading: 0, locked: false };
  /** E-08c: pairs from mission data, oldest first (saved). */
  private dataPairs: NpcPair[] = [];
  /** E-20: who rides which platform, and who rode last step. */
  private rideSpec: RideSpec | null = null;
  private ridePlatform: RidePlatform | null = null;
  private readonly riding = new Map<NpcAgent, { kind: 'crew' | 'passenger'; index: number }>();
  private rodeLast = new Set<string>();
  private readonly seatTmp: RideSeat = { x: 0, y: 0, z: 0, heading: 0, rowing: false };
  /** E-20: step count at which each actor or group id was last spawned by script. */
  private readonly spawnStamps = new Map<string, number>();
  /** E-20: the world set aside by a segment's freeze (null = nothing frozen). */
  private frozen: FrozenLayer | null = null;

  constructor(
    readonly def: MissionDef,
    options: NpcWorldOptions = {},
  ) {
    this.groundAt = options.groundAt ?? (() => 0);
    this.sightLine = options.sightLine ?? (() => 1);
    this.onUnsupported = options.onUnsupported ?? (() => undefined);
    this.combat = new NpcCombat(this, {
      key: def.id,
      smoke: options.smoke ?? null,
      ballCast: options.ballCast ?? null,
    });
    this.playerSide = roleFightingSide(def.role);
    this.hour = def.environment.startHour;
    this.hourTo = this.hour;
    this.weather = def.environment.weather;
    for (const a of def.actors) {
      this.actorDefs.set(a.id, a);
      if (a.initial !== false) this.spawnedActors.add(a.id);
    }
    for (const g of def.groups) {
      this.groupDefs.set(g.id, g);
      if (g.initial !== false) this.spawned.add(g.id);
    }
    for (const mp of this.maps()) for (const p of mp.paths) this.routes.set(p.id, makeRoute(p));
    this.stage = options.stage ?? START_STAGE;
    this.build();
  }

  // -------------------------------------------------------------------------
  // Script and stage
  // -------------------------------------------------------------------------

  /** A stage is loaded: its NPCs replace the old ones (zone exits are reported for the old). */
  enterStage(stage: string): void {
    this.frozen = null;
    this.exitAllZones();
    this.clearSpotted();
    this.stage = stage;
    const st = this.def.stages?.find((s) => s.id === stage);
    if (st?.environment?.startHour !== undefined) this.setHour(st.environment.startHour, 0);
    if (st?.environment?.weather !== undefined) this.weather = st.environment.weather;
    this.build();
    this.prunePairs();
  }

  /** `setBehavior`: an actor or every member of a group takes a new behavior. */
  setBehavior(target: string, behavior: string): void {
    // E-21b: part of a group (`g#2`, `g#0-3`): each named man takes the order on his own.
    const sel = parseMemberSelector(target);
    const part = sel !== null && this.groupDefs.has(sel.group) ? sel : null;
    if (part) {
      const men: NpcAgent[] = [];
      for (let i = part.from; i <= part.to; i++) this.overrides.set(`${part.group}#${i}`, behavior);
      for (const a of this.agents)
        if (a.group === part.group && a.member >= part.from && a.member <= part.to) {
          this.applyBehavior(a, behavior, true);
          if (!a.st.dead && !a.st.down) men.push(a);
        }
      this.spreadAtPlace(men, part.group);
      return;
    }
    // A whole-group order replaces any order given to part of it earlier.
    if (this.groupDefs.has(target))
      for (const k of [...this.overrides.keys()])
        if (k.startsWith(`${target}#`)) this.overrides.delete(k);
    this.overrides.set(target, behavior);
    for (const a of this.agents) {
      if (a.actor === target || a.group === target) this.applyBehavior(a, behavior, true);
    }
    const unit = this.units.get(target);
    if (unit) {
      // A new order steadies the men (officers restoring order) and re-forms them.
      moraleOrder(unit.st);
      this.refreshLiving();
      orderUnit(this, unit, this.membersOf(target), true);
    }
  }

  spawnGroup(id: string): void {
    this.spawnStamps.set(id, this.steps);
    if (this.spawned.has(id)) return;
    this.spawned.add(id);
    const g = this.groupDefs.get(id);
    if (g && (g.stage ?? START_STAGE) === this.stage) this.addGroup(g);
  }

  /**
   * E-21b: a part of a group sent to a place spreads there by the group's formation, as a
   * whole group would (`orderUnit` does it for a whole group and would take the unit's
   * anchor, which stays with the rest).
   */
  private spreadAtPlace(men: readonly NpcAgent[], group: string): void {
    const first = men[0];
    const place = first?.place;
    if (!first || !place || men.length === 0) return;
    const mode = first.mode;
    if (mode !== 'goto' && mode !== 'flee' && mode !== 'surrender') return;
    const def = this.groupDefs.get(group);
    if (!def) return;
    let cx = 0;
    let cz = 0;
    for (const m of men) {
      cx += m.st.x;
      cz += m.st.z;
    }
    cx /= men.length;
    cz /= men.length;
    const h = headingTo(cx, cz, place.x, place.z);
    const kind = mode === 'flee' ? 'crowd' : slotKindFor(mode, def.formation);
    const seed = seedOf(group) + men.length;
    men.forEach((m, rank) => {
      m.place = slotPoint(
        place.x,
        place.z,
        h,
        slotOffset(kind, rank, men.length, seed, m.mounted ? MOUNT_SPREAD : 1),
      );
    });
  }

  /** E-21b: a hidden actor joins the world (a no-op for one already here or on another stage). */
  spawnActor(id: string): void {
    this.spawnStamps.set(id, this.steps);
    this.spawnedActors.add(id);
    const d = this.actorDefs.get(id);
    if (!d || (d.stage ?? START_STAGE) !== this.stage || this.byId.has(id)) return;
    this.addActor(d);
    this.refreshLiving();
  }

  /** E-21b: an actor leaves the world (no death, no event but its zone exits, next step). */
  despawnActor(id: string): void {
    this.spawnedActors.delete(id);
    if (this.frozen) this.frozen.agents = this.frozen.agents.filter((a) => a.actor !== id);
    const i = this.agents.findIndex((a) => a.actor === id);
    if (i < 0) return;
    const a = this.agents[i]!;
    this.agents.splice(i, 1);
    this.byId.delete(a.id);
    this.combat.muskets.delete(a.id);
    this.refreshLiving();
    for (const [zone, who] of this.zoneState) {
      if (who.delete(id)) this.pending.push({ type: 'zone', zone, who: id, inside: false });
    }
    if (this.spottedState.delete(id)) this.pending.push({ type: 'spotted', by: id, on: false });
    this.prunePairs();
  }

  /**
   * E-21b: per-group hold fire. `target` is an actor, a group or `group#n` / `group#a-b`;
   * a held man never presents or fires a musket (marches, charges and thrusts go on). Turning
   * a whole group or actor off also clears any hold given to parts of it.
   */
  holdFire(target: string, on: boolean): void {
    const held = this.combat.held;
    const sel = parseMemberSelector(target);
    if (sel && this.groupDefs.has(sel.group)) {
      for (let i = sel.from; i <= sel.to; i++) {
        if (on) held.add(`${sel.group}#${i}`);
        else held.delete(`${sel.group}#${i}`);
      }
      return;
    }
    if (on) {
      held.add(target);
      return;
    }
    held.delete(target);
    for (const k of [...held]) if (k.startsWith(`${target}#`)) held.delete(k);
  }

  /** Takes a group away; its zone exits are reported by the next `step` (or `drainEvents`). */
  despawnGroup(id: string): void {
    this.spawned.delete(id);
    if (this.frozen) {
      this.frozen.agents = this.frozen.agents.filter((a) => a.group !== id);
      this.frozen.units.delete(id);
    }
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i]!;
      if (a.group !== id) continue;
      this.agents.splice(i, 1);
      this.byId.delete(a.id);
      this.combat.muskets.delete(a.id);
    }
    this.units.delete(id);
    this.living.delete(id);
    for (const [zone, who] of this.zoneState) {
      if (who.delete(id)) this.pending.push({ type: 'zone', zone, who: id, inside: false });
    }
    if (this.spottedState.delete(id)) this.pending.push({ type: 'spotted', by: id, on: false });
  }

  /**
   * A scripted casualty: the actor, or the first `count` living members of a group (a man
   * already down counts for a death; a wound picks men still standing). The runtime counts
   * scripted deaths itself, so no `died` event is sent; group strength and morale follow.
   */
  casualty(
    target: string,
    state: 'wounded' | 'dead',
    count = 1,
    horse: 'runs' | 'stays' | 'killed' = 'runs',
  ): void {
    let left = Math.max(1, Math.floor(count));
    for (const a of this.agents) {
      if (left <= 0) break;
      if (a.st.dead || (a.actor !== target && a.group !== target)) continue;
      if (state === 'dead') {
        // A man who yielded already left the unit's strength (E-21a).
        if (!a.st.down && !a.st.yielded) this.lose(a);
        a.st.dead = true;
        a.st.alert = 'calm';
        a.st.meter = 0;
        a.st.drill = 'none';
        a.st.target = null;
      } else {
        if (a.st.down || (a.group !== null && a.st.wounded)) continue;
        a.st.wounded = true;
        a.st.hits = (a.st.hits ?? 0) + 1;
      }
      // E-27: a mounted man is thrown; his horse goes its own way.
      if (a.mounted) this.unhorse(a, horse);
      left--;
      if (a.actor !== null) break;
    }
    if (!this.inStep) this.flushStrength(this.pending);
  }

  /**
   * E-27: throw a rider. He is on foot from now on (paces, seat and eye height follow) and
   * the horse stays behind as its own body: `runs` gallops off along its heading and then
   * stands, `stays` stands, `killed` falls and lies. A man on foot is left alone.
   */
  unhorse(a: NpcAgent, horse: 'runs' | 'stays' | 'killed' = 'runs'): boolean {
    if (!a.mounted) return false;
    const st = a.st;
    a.mounted = false;
    st.horse = horse === 'runs' ? 'run' : horse === 'stays' ? 'stand' : 'dead';
    st.hx = a.hpx = st.x;
    st.hy = st.y;
    st.hz = a.hpz = st.z;
    st.hheading = st.heading;
    st.hfall = 0;
    st.ht = 0;
    return true;
  }

  /** E-27: one step of a riderless horse. */
  private stepHorse(a: NpcAgent, dt: number): void {
    const st = a.st;
    if (st.horse === 'dead') {
      if ((st.hfall ?? 0) < 1) st.hfall = Math.min(1, (st.hfall ?? 0) + dt / FALL_SECONDS);
      return;
    }
    if (st.horse !== 'run') return;
    const t = (st.ht ?? 0) + dt;
    st.ht = t;
    if (t >= HORSE_RUN_SECONDS) {
      st.horse = 'stand';
      return;
    }
    // Gallop, slowing as the fright wears off.
    const speed = PACE_SPEED.gallop * (1 - 0.7 * (t / HORSE_RUN_SECONDS));
    const h = st.hheading ?? 0;
    st.hx = (st.hx ?? st.x) + Math.sin(h) * speed * dt;
    st.hz = (st.hz ?? st.z) - Math.cos(h) * speed * dt;
    st.hy = this.groundAt(st.hx, st.hz);
  }

  /**
   * A ball or a bayonet struck `a` (E-11b). One hit in four kills (row 28), the rest wound
   * and put the man down; a wounded man hit again dies; an essential actor is only wounded.
   * `fatal` forces the outcome (tests, the debug panel).
   */
  hitAgent(a: NpcAgent, by: string, fatal?: boolean): void {
    const st = a.st;
    if (st.dead || st.down || st.yielded) return;
    if (a.essential) {
      st.wounded = true;
      st.hits = (st.hits ?? 0) + 1;
      return;
    }
    const dies = fatal ?? (st.wounded || this.combat.rollFatal());
    if (a.mounted) this.unhorse(a, 'runs');
    this.lose(a);
    st.alert = 'calm';
    st.meter = 0;
    st.drill = 'none';
    st.target = null;
    st.wounded = true;
    if (dies) st.dead = true;
    else st.down = true;
    // E-15: the men beside him see it.
    for (const b of this.agents) {
      if (b === a || b.st.dead || b.st.down || b.st.yielded || enemies(b.fights, a.fights))
        continue;
      if (Math.hypot(b.st.x - st.x, b.st.z - st.z) <= FLINCH_RADIUS)
        b.st.flinch = (b.st.flinch ?? 0) + 1;
    }
    this.emit({
      type: dies ? 'died' : 'downed',
      npc: a.id,
      actor: a.actor,
      group: a.group,
      by,
      ...(dies ? { x: st.x, z: st.z } : {}),
    } as NpcEvent);
    if (!this.inStep) this.flushStrength(this.pending);
  }

  /** Events from combat: this step's list during a step, else sent with the next. */
  emit(e: NpcEvent): void {
    (this.inStep ? this.events : this.pending).push(e);
  }

  /** A man is lost to his unit: strength, morale, and an officer's fall nearby. */
  private lose(a: NpcAgent): void {
    const unit = a.group !== null ? this.units.get(a.group) : undefined;
    if (unit) {
      unit.st.lost++;
      // E-33: a ring that holds its circle takes a loss lighter (nobody comes round a flank).
      moraleLoss(
        unit.st,
        unit.st.initial,
        this.ringHeld(a) ? unit.breakAt / RING.stress : unit.breakAt,
      );
      this.strengthDirty.add(unit.id);
    }
    if (a.officer) {
      for (const u of this.units.values()) {
        if (u.def.side !== a.side) continue;
        const near = (this.living.get(u.id) ?? []).some(
          (m) => Math.hypot(m.st.x - a.st.x, m.st.z - a.st.z) <= MORALE.officerRange,
        );
        if (near) moraleOfficer(u.st, u.breakAt);
      }
    }
  }

  private flushStrength(into: NpcEvent[]): void {
    for (const id of this.strengthDirty) {
      const u = this.units.get(id);
      if (!u) continue;
      const fraction = Math.max(0, 1 - u.st.lost / Math.max(1, u.st.initial));
      into.push({ type: 'strength', group: id, fraction: Math.round(fraction * 1000) / 1000 });
    }
    this.strengthDirty.clear();
  }

  setAlertness(level: number): void {
    this.alertness = Math.min(3, Math.max(0, Math.floor(level)));
  }

  /** Time of day: jump (seconds 0) or blend over `seconds` of sim time. */
  setHour(hour: number, seconds: number): void {
    if (seconds <= 0) {
      this.hour = hour;
      this.hourTo = hour;
      this.hourLeft = 0;
    } else {
      this.hourTo = hour;
      this.hourLeft = seconds;
    }
  }

  /** A shot (or any loud noise) at a place; NPCs inside `radius` turn toward it. */
  noise(x: number, z: number, radius: number = NOISE.shot): void {
    this.noises.push({ x, z, radius });
  }

  // -------------------------------------------------------------------------
  // Step
  // -------------------------------------------------------------------------

  /** One fixed step. Returns the events of this step (the array is reused). */
  step(dt: number, player: PlayerCues): readonly NpcEvent[] {
    this.events.length = 0;
    this.inStep = true;
    this.lastPlayer = player;
    const was = this.pairLockedPrev;
    this.pairLockedPrev = this.pairLocked;
    this.pairLocked = was;
    was.clear();
    if (this.pending.length > 0) this.events.push(...this.pending.splice(0));
    this.advanceHour(dt);
    this.playerGait = gaitOf(player);
    this.updateLight(player);
    const noises = this.noises.splice(0);
    const senseDt = dt * SENSE_EVERY;
    const phase = this.steps % SENSE_EVERY;
    for (const a of this.agents) {
      a.px = a.st.x;
      a.py = a.st.y;
      a.pz = a.st.z;
      a.pheading = a.st.heading;
      if (a.st.horse !== undefined) {
        a.hpx = a.st.hx ?? a.st.x;
        a.hpz = a.st.hz ?? a.st.z;
        this.stepHorse(a, dt);
      }
    }
    this.refreshLiving();
    const riders = this.rideSpec !== null;
    if (riders) this.collectRiders();
    for (const a of this.agents) {
      if (a.st.dead || a.st.down) {
        if (a.st.fall < 1) a.st.fall = Math.min(1, a.st.fall + dt / FALL_SECONDS);
        continue;
      }
      if (riders && this.riding.has(a)) continue;
      for (const n of noises) this.hearShot(a, n.x, n.z, n.radius);
      if (a.index % SENSE_EVERY === phase) this.sense(a, player, senseDt);
      if (a.mode === 'panic' && a.index % SENSE_EVERY === phase) {
        const foe = this.nearestEnemy(a.fights, a.st.x, a.st.z, 200);
        if (foe) {
          a.st.lookX = foe.x;
          a.st.lookZ = foe.z;
        }
      }
    }
    this.haltedGroups.clear();
    for (const a of this.agents)
      if (a.group !== null && !a.st.dead && a.st.alert !== 'calm') this.haltedGroups.add(a.group);
    this.stepUnits(dt);
    if (this.dataPairs.length === 0) {
      for (const a of this.agents)
        if (!a.st.dead && !a.st.down && !(riders && this.riding.has(a))) this.move(a, dt, player);
    } else {
      // E-08c: pairs from data. Everyone else moves first (anchors included), then the
      // partners keep station on their anchors, then the carried bodies follow the bearers.
      this.prunePairs();
      for (const a of this.agents)
        if (!a.st.dead && !a.st.down && !this.keepsStation(a.id) && !(riders && this.riding.has(a)))
          this.move(a, dt, player);
      for (const p of this.dataPairs) this.stepPair(p, dt);
    }
    if (riders) this.placeRiders();
    this.combat.step(dt, player, this.steps);
    this.flushStrength(this.events);
    this.updateSpotted();
    this.updateZones(player);
    this.steps++;
    this.inStep = false;
    return this.events;
  }

  /** Morale clocks, nearest enemies, advancing anchors and charge shocks for every unit. */
  private stepUnits(dt: number): void {
    const look = this.steps % UNIT_LOOK_EVERY === 0;
    const free = this.alertness >= 3;
    const shake = (target: NpcUnit, by: NpcUnit): void => {
      target.st.shocked.push(by.id);
      moraleShock(target.st, target.standsCharge ? CHARGE.shockSteady : MORALE.break);
    };
    for (const unit of this.units.values()) {
      const u = unit.st;
      stepUnit(this, unit, dt, look, free, shake, this.units.values());
      const was = u.morale;
      if (stepMorale(u, dt, u.threatD <= MORALE.clearRange)) {
        this.events.push({ type: 'morale', group: unit.id, morale: u.morale });
        // Rallied: re-form where they stand and take up their order again.
        if (was === 'broken') orderUnit(this, unit, this.membersOf(unit.id), true);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Checkpoints
  // -------------------------------------------------------------------------

  capture(): NpcSave {
    // E-20: frozen men are put back for a moment so the save holds them like everyone else.
    const layer = this.frozen;
    if (!layer) return this.captureLive();
    this.putLayer(layer);
    const ids = layer.agents.map((a) => a.id);
    this.frozen = null;
    const save = this.captureLive();
    this.freezeIds(new Set(ids));
    save.frozen = ids;
    return save;
  }

  private captureLive(): NpcSave {
    const agents: Record<string, NpcAgentState> = {};
    for (const a of this.agents) agents[a.id] = { ...a.st };
    const zones: Record<string, string[]> = {};
    for (const [z, who] of this.zoneState) if (who.size > 0) zones[z] = [...who].sort();
    return {
      v: 1,
      stage: this.stage,
      steps: this.steps,
      hour: this.hour,
      hourTo: this.hourTo,
      hourLeft: this.hourLeft,
      weather: this.weather,
      alertness: this.alertness,
      playerSide: this.playerSide,
      spawned: [...this.spawned].sort(),
      behaviors: Object.fromEntries(this.overrides),
      agents,
      zones,
      spotted: [...this.spottedState].sort(),
      units: Object.fromEntries(
        [...this.units].map(([id, u]) => [id, { ...u.st, shocked: [...u.st.shocked] }]),
      ),
      combat: this.combat.capture(),
      pairs: this.dataPairs.map((p) => ({ ...p, with: [...p.with] })),
      // E-21b: only for a mission that uses them, so older snapshots compare equal.
      ...(this.def.actors.some((a) => a.initial === false)
        ? { spawnedActors: [...this.spawnedActors].sort() }
        : {}),
      ...(this.combat.held.size > 0 ? { holdFire: [...this.combat.held].sort() } : {}),
    };
  }

  /** Puts the world back exactly as captured (no events: the runtime restores its own facts). */
  restore(save: NpcSave): void {
    this.frozen = null;
    this.stage = save.stage;
    this.steps = save.steps;
    this.hour = save.hour;
    this.hourTo = save.hourTo;
    this.hourLeft = save.hourLeft;
    this.weather = save.weather;
    this.alertness = save.alertness;
    this.playerSide = save.playerSide;
    this.spawned.clear();
    for (const id of save.spawned) this.spawned.add(id);
    this.spawnedActors = new Set(
      save.spawnedActors ?? this.def.actors.filter((a) => a.initial !== false).map((a) => a.id),
    );
    this.combat.held.clear();
    for (const id of save.holdFire ?? []) this.combat.held.add(id);
    this.overrides.clear();
    for (const [k, v] of Object.entries(save.behaviors)) this.overrides.set(k, v);
    this.noises.length = 0;
    this.pending.length = 0;
    this.strengthDirty.clear();
    this.build();
    for (const a of this.agents) {
      const s = save.agents[a.id];
      if (s) Object.assign(a.st, s);
      // E-27: a rider already thrown stays on foot.
      if (a.st.horse !== undefined) {
        a.mounted = false;
        a.hpx = a.st.hx ?? a.st.x;
        a.hpz = a.st.hz ?? a.st.z;
      }
      a.px = a.st.x;
      a.py = a.st.y;
      a.pz = a.st.z;
      a.pheading = a.st.heading;
    }
    for (const [id, u] of Object.entries(save.units ?? {})) {
      const unit = this.units.get(id);
      if (unit) unit.st = { ...u, shocked: [...u.shocked] };
    }
    // The units were rebuilt before their saved state went back: drop strength reports made
    // against the fresh ones (the runtime restores its own facts).
    this.strengthDirty.clear();
    this.pending.length = 0;
    this.combat.restore(save.combat);
    this.dataPairs = (save.pairs ?? []).map((p) => ({ ...p, with: [...p.with] }));
    this.pairLocked.clear();
    this.pairLockedPrev.clear();
    this.refreshLiving();
    this.zoneState = new Map(Object.entries(save.zones).map(([z, w]) => [z, new Set(w)]));
    this.spottedState = new Set(save.spotted);
    if (save.frozen && save.frozen.length > 0) this.freezeIds(new Set(save.frozen));
  }

  /** Who is in which zone now, as reported (debug, the link's resync after a restore). */
  zoneMembers(): ReadonlyMap<string, ReadonlySet<string>> {
    return this.zoneState;
  }

  /** Actor and group ids spotting the player now. */
  spotting(): ReadonlySet<string> {
    return this.spottedState;
  }

  /** Every route in the mission by path id (debug drawing). */
  routeOf(id: string): Route | undefined {
    return this.routes.get(id);
  }

  /** The agent with this id (actor id or `<group>#<n>`). */
  agent(id: string): NpcAgent | undefined {
    return this.byId.get(id) ?? this.agents.find((a) => a.id === id);
  }

  // -------------------------------------------------------------------------
  // Combat and tactics host (E-11b)
  // -------------------------------------------------------------------------

  agentById(id: string): NpcAgent | undefined {
    return this.agent(id);
  }

  unitOf(a: { group: string | null }): NpcUnit | null {
    return a.group !== null ? (this.units.get(a.group) ?? null) : null;
  }

  /** E-33: the man stands in a ring that keeps its circle (not broken, holding or presenting). */
  ringHeld(a: NpcAgent): boolean {
    const u = this.unitOf(a);
    return (
      u !== null &&
      u.def.formation === 'ring' &&
      u.st.morale !== 'broken' &&
      (a.mode === 'line' || a.mode === 'present')
    );
  }

  /**
   * E-33: damage scale for the player at (x, z): RING.playerCover while he stands inside a
   * ring of his own side that keeps its circle, else 1. Rings are few, so a plain scan.
   */
  ringCover(x: number, z: number): number {
    for (const u of this.units.values()) {
      if (u.def.formation !== 'ring' || u.st.morale === 'broken') continue;
      const men = this.living.get(u.id);
      if (!men || men.length === 0 || enemies(men[0]!.fights, this.playerSide)) continue;
      if (men[0]!.mode !== 'line' && men[0]!.mode !== 'present') continue;
      if (Math.hypot(x - u.st.ax, z - u.st.az) <= ringRadius(men.length, men[0]!.mounted ? 2 : 1))
        return RING.playerCover;
    }
    return 1;
  }

  livingOf(group: string): readonly NpcAgent[] {
    return this.living.get(group) ?? [];
  }

  /** Where a follow target stands: the player, an actor id or a group id (its lead). */
  positionOf(id: string): { x: number; z: number } | null {
    if (id === 'player') return this.lastPlayer;
    const a = this.byId.get(id);
    if (a) return a.st;
    const lead = this.living.get(id)?.[0];
    return lead ? lead.st : null;
  }

  /**
   * E-08b: the pair an agent walks in with the player, or null. ADR 0012 S-20: a wounded
   * actor told `follow:player` is helped along (the assisted walk). The `npc pair` command
   * sets any kind on a player follower (the M12 carry until its data names it).
   */
  pairOf(a: NpcAgent): NpcPairKind | null {
    const st = a.st;
    if (st.dead || st.down || a.mounted || a.mode !== 'follow' || a.follow !== 'player')
      return null;
    // E-08c: an explicit pair wins, for its own members and for the player (ADR 0020 D12).
    if (this.dataPairs.length > 0 && (this.dataPairOf(a.id) || this.dataPairOf('player')))
      return null;
    const set = this.pairOverrides.get(a.id);
    if (set !== undefined) return set;
    return st.wounded && a.actor !== null ? 'assist' : null;
  }

  /** Where a paired agent walks: the player's position plus the kind's offset. */
  pairSlot(t: { id: string }): { x: number; z: number; heading: number; locked: boolean } | null {
    const a = this.byId.get(t.id);
    const p = this.lastPlayer;
    if (!a || !p) return null;
    const kind = this.pairOf(a);
    if (!kind) return null;
    const off = PAIR_WITH_PLAYER[kind];
    const h = p.heading ?? 0;
    const s = Math.sin(h);
    const c = Math.cos(h);
    // right = (cos h, sin h), forward = (sin h, -cos h) in map x / z.
    const o = this.slotTmp;
    o.x = p.x + c * off.right + s * off.forward;
    o.z = p.z + s * off.right - c * off.forward;
    o.heading = h;
    o.locked = this.pairLockedPrev.has(a.id);
    return o;
  }

  lockPair(t: { id: string }): void {
    this.pairLocked.add(t.id);
  }

  /**
   * The player's pair, if any: a pair from data that names the player (from the action on,
   * so the partner can catch up under the cap; `formed` once every partner stands in its
   * slot), else the S-20 follower locked beside the player this step. `id` is the wounded
   * man or the body (data) or the follower (S-20).
   */
  playerPair(): PlayerPairView | null {
    const dp = this.dataPairOf('player');
    if (dp) return { id: dp.actor, kind: dp.kind, data: true, formed: this.pairFormed(dp) };
    for (const id of this.pairLocked) {
      const a = this.byId.get(id);
      const kind = a ? this.pairOf(a) : null;
      if (kind) return { id, kind, data: false, formed: true };
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // E-08c: pairs from mission data (ADR 0020 decisions 11 to 13)
  // -------------------------------------------------------------------------

  /** Pairs from data, oldest first (debug, tests). */
  get pairs(): readonly NpcPair[] {
    return this.dataPairs;
  }

  /**
   * A script `pair`. Ends any older pair that shares a member. A wounded man who is down is
   * helped to his feet for an assisted walk. Unknown kinds are ignored (the validator
   * rejects them); members not in this stage end the pair at the next step.
   */
  pair(order: { kind: string; actor: string; with: readonly string[] }): void {
    if (!(NPC_PAIR_KINDS as readonly string[]).includes(order.kind)) return;
    const p: NpcPair = {
      kind: order.kind as NpcPairKind,
      actor: order.actor,
      with: [...order.with],
    };
    for (const id of [p.actor, ...p.with]) this.unpair(id);
    this.dataPairs.push(p);
    const w = this.byId.get(p.actor);
    if (p.kind === 'assist' && w && w.st.down && !w.st.dead) {
      w.st.down = false;
      w.st.fall = 0;
      w.st.wounded = true;
    }
  }

  /** A script `unpair`: ends the pair `id` is in (any member, or `'player'`). A body is set down. */
  unpair(id: string): void {
    for (let i = this.dataPairs.length - 1; i >= 0; i--) {
      const p = this.dataPairs[i]!;
      if (p.actor !== id && !p.with.includes(id)) continue;
      this.dataPairs.splice(i, 1);
      this.setDown(p);
    }
  }

  /** The pair from data that `id` (an agent id or `'player'`) is in. */
  dataPairOf(id: string): NpcPair | undefined {
    for (const p of this.dataPairs) if (p.actor === id || p.with.includes(id)) return p;
    return undefined;
  }

  /** True once every member that walks to a slot stands in it (a carried body rides then). */
  pairFormed(p: NpcPair): boolean {
    const anchor = pairAnchor(p);
    for (const id of p.with) if (id !== anchor && !this.pairLockedNow(id)) return false;
    return p.kind === 'carry' || this.pairLockedNow(p.actor);
  }

  /** Is `id` moved by its pair this step (a partner or a body), not by its behaviour? */
  private keepsStation(id: string): boolean {
    const p = this.dataPairOf(id);
    return p !== undefined && pairAnchor(p) !== id;
  }

  /** Where member `id` of `p` belongs this step (null for the anchor or with no anchor). */
  private dataSlot(
    p: NpcPair,
    id: string,
  ): { x: number; z: number; heading: number; locked: boolean } | null {
    const off = pairOffset(p, id);
    if (!off) return null;
    const anchor = pairAnchor(p);
    let x: number;
    let z: number;
    let h: number;
    if (anchor === 'player') {
      const pl = this.lastPlayer;
      if (!pl) return null;
      x = pl.x;
      z = pl.z;
      h = pl.heading ?? 0;
    } else {
      const a = this.byId.get(anchor);
      if (!a) return null;
      x = a.st.x;
      z = a.st.z;
      h = a.st.heading;
    }
    const s = Math.sin(h);
    const c = Math.cos(h);
    // right = (cos h, sin h), forward = (sin h, -cos h) in map x / z.
    const o = this.slotTmp;
    o.x = x + c * off.right + s * off.forward;
    o.z = z + s * off.right - c * off.forward;
    o.heading = h;
    o.locked = this.pairLockedPrev.has(id);
    return o;
  }

  /** One step of a data pair: hold an NPC anchor to the cap, bring the partners, lift the body. */
  private stepPair(p: NpcPair, dt: number): void {
    const anchor = pairAnchor(p);
    if (anchor !== 'player') {
      const a = this.byId.get(anchor);
      if (a) {
        const dx = a.st.x - a.px;
        const dz = a.st.z - a.pz;
        const d = Math.hypot(dx, dz);
        const max = PAIR_WITH_PLAYER[p.kind].cap * dt;
        if (d > max) {
          a.st.x = a.px + (dx / d) * max;
          a.st.z = a.pz + (dz / d) * max;
          a.st.y = this.groundAt(a.st.x, a.st.z);
        }
      }
    }
    const walkers = p.kind === 'assist' ? [p.actor] : p.with;
    for (const id of walkers) {
      if (id === anchor || id === 'player') continue;
      const a = this.byId.get(id);
      const slot = a ? this.dataSlot(p, id) : null;
      if (!a || !slot) continue;
      const far = Math.hypot(slot.x - a.st.x, slot.z - a.st.z) > CATCH_UP;
      const want = keepPairSlot(this, a, slot, far ? PACE_SPEED.run : a.speed, dt);
      if (this.pairLocked.has(id)) a.st.heading = want;
      else {
        const rate = TURN_RATE_FOOT * dt;
        const turn = Math.max(-rate, Math.min(rate, angleDiff(want, a.st.heading)));
        a.st.heading = angleDiff(a.st.heading + turn, 0);
      }
      a.st.y = this.groundAt(a.st.x, a.st.z);
    }
    if (p.kind !== 'carry' || !this.pairFormed(p)) return;
    const b = this.byId.get(p.actor);
    const slot = b ? this.dataSlot(p, p.actor) : null;
    if (!b || !slot) return;
    // Carried: lying at the load socket between the bearers, out of the fight.
    b.st.x = slot.x;
    b.st.z = slot.z;
    b.st.heading = slot.heading;
    b.st.y = this.groundAt(slot.x, slot.z) + CARRIED_BODY_LIFT;
    if (!b.st.dead) b.st.down = true;
    b.st.fall = 1;
  }

  /** A carried body is laid on the ground where it is. */
  private setDown(p: NpcPair): void {
    if (p.kind !== 'carry') return;
    const b = this.byId.get(p.actor);
    if (b) b.st.y = this.groundAt(b.st.x, b.st.z);
  }

  /**
   * Ends pairs that can no longer walk: a member gone from the stage, or a helper, a bearer
   * or the wounded man of an assist killed or put down in play. A carried body may be dead.
   */
  private prunePairs(): void {
    for (let i = this.dataPairs.length - 1; i >= 0; i--) {
      const p = this.dataPairs[i]!;
      const broken = [p.actor, ...p.with].some((id) => {
        if (id === 'player') return false;
        const a = this.byId.get(id);
        if (!a) return true;
        if (id === p.actor && p.kind === 'carry') return false;
        return a.st.dead || a.st.down;
      });
      if (broken) {
        this.dataPairs.splice(i, 1);
        this.setDown(p);
      }
    }
  }

  /**
   * E-21a (the E-08c follow-on): a member of a pair never presents or fires: the bearers of a
   * carry, a helper, the wounded man helped along and the body carried. Covers pairs from
   * data and the S-20 assisted walk.
   */
  handsFull(a: NpcAgent): boolean {
    if (this.riding.size > 0 && this.riding.has(a)) return true;
    if (this.dataPairs.length > 0 && this.dataPairOf(a.id) !== undefined) return true;
    return a.mode === 'follow' && this.pairOf(a) !== null;
  }

  /** True when the agent stood in its pair slot last step. */
  pairLockedNow(id: string): boolean {
    return this.pairLocked.has(id) || this.pairLockedPrev.has(id);
  }

  // -------------------------------------------------------------------------
  // E-20: riders and the segment freeze
  // -------------------------------------------------------------------------

  /**
   * Seats `spec`'s men on a moving platform (a boat): crew take the oar seats in order, passengers
   * the floor seats in order. Targets resolve each step, so a group that spawns after the call
   * joins as it appears. Men on a platform do not sense, walk or fire; they sit where the
   * platform puts them (crouched) until `alight`.
   */
  board(spec: RideSpec, platform: RidePlatform): void {
    this.rideSpec = { crew: [...spec.crew], passengers: [...spec.passengers] };
    this.ridePlatform = platform;
  }

  /**
   * Everyone aboard steps off: spread in rows at `at` (facing `heading`), standing, and takes
   * up his order again (the script's `setBehavior`, else his definition's). `null` leaves them
   * where they sit.
   */
  alight(at: { x: number; z: number; heading?: number } | null): void {
    if (this.rideSpec) this.collectRiders();
    const men = [...this.riding.keys()];
    this.rideSpec = null;
    this.ridePlatform = null;
    this.riding.clear();
    this.rodeLast.clear();
    men.forEach((a, i) => {
      a.st.crouch = false;
      if (at) {
        const h = at.heading ?? 0;
        const right = ((i % 4) - 1.5) * 0.9;
        const fwd = 0.6 + Math.floor(i / 4) * 0.9;
        a.st.x = at.x + Math.cos(h) * right + Math.sin(h) * fwd;
        a.st.z = at.z + Math.sin(h) * right - Math.cos(h) * fwd;
        a.st.y = this.groundAt(a.st.x, a.st.z);
        a.st.heading = h;
        a.px = a.st.x;
        a.py = a.st.y;
        a.pz = a.st.z;
        a.pheading = h;
        a.homeX = a.st.x;
        a.homeZ = a.st.z;
        a.homeHeading = h;
      }
      this.applyBehavior(a, this.behaviorWanted(a), true);
    });
  }

  /** Men seated on the platform now, by kind (the boat's load follows the passengers). */
  ridersAboard(): { crew: number; passengers: number } {
    if (this.rideSpec === null) return { crew: 0, passengers: 0 };
    if (!this.inStep) this.collectRiders();
    let crew = 0;
    let passengers = 0;
    for (const r of this.riding.values()) {
      if (r.kind === 'crew') crew++;
      else passengers++;
    }
    return { crew, passengers };
  }

  /** True when `id` (an agent id) sits on a platform (tests, debug). */
  isRiding(id: string): boolean {
    const a = this.byId.get(id);
    return a !== undefined && this.riding.has(a);
  }

  /** Who sits where this step: targets in order, each man once, the fallen not at all. */
  private collectRiders(): void {
    this.riding.clear();
    const spec = this.rideSpec;
    if (!spec) return;
    for (const kind of ['crew', 'passenger'] as const) {
      let index = 0;
      for (const target of kind === 'crew' ? spec.crew : spec.passengers) {
        for (const a of this.agents) {
          if (a.actor !== target && a.group !== target) continue;
          if (a.st.dead || a.st.down || this.riding.has(a)) continue;
          this.riding.set(a, { kind, index: index++ });
        }
      }
    }
  }

  /** Puts every rider in his seat (after the others have moved). */
  private placeRiders(): void {
    const platform = this.ridePlatform;
    if (!platform) return;
    const now = new Set<string>();
    const t = this.seatTmp;
    for (const [a, r] of this.riding) {
      now.add(a.id);
      if (!platform.seat(r.kind, r.index, t)) continue;
      const st = a.st;
      st.x = t.x;
      st.y = t.y;
      st.z = t.z;
      st.heading = t.heading;
      st.crouch = true;
      st.drill = 'none';
      st.alert = 'calm';
      st.meter = 0;
      st.target = null;
      // A man who has just sat down appears in the seat; he does not slide to it.
      if (!this.rodeLast.has(a.id)) {
        a.px = t.x;
        a.py = t.y;
        a.pz = t.z;
        a.pheading = t.heading;
      }
    }
    this.rodeLast = now;
  }

  /** The order an agent should hold now: the script's last, else his definition's. */
  private behaviorWanted(a: NpcAgent): string {
    const over =
      this.overrides.get(a.id) ?? (a.group !== null ? this.overrides.get(a.group) : undefined);
    if (over !== undefined) return over;
    if (a.actor !== null) return this.actorDefs.get(a.actor)?.behavior ?? 'idle';
    return a.group !== null ? (this.groupDefs.get(a.group)?.behavior ?? 'idle') : 'idle';
  }

  /**
   * A role segment begins in this stage: every man in the world now, except those the script
   * spawned in this same step (the segment's own cast), is set aside exactly as he stands (no
   * walking, sensing, firing or morale; no body in the world, nobody's target) until `thaw`.
   * Returns how many were frozen. Freezing twice adds to what is already frozen.
   */
  freeze(): number {
    const keep = (a: NpcAgent): boolean => {
      const key = a.actor ?? a.group;
      return key !== null && this.spawnStamps.get(key) === this.steps;
    };
    const ids = new Set<string>();
    for (const a of this.agents) if (!keep(a)) ids.add(a.id);
    return this.freezeIds(ids);
  }

  /** The segment is over: the frozen men come back where they were, with the script's orders given since. */
  thaw(): number {
    const layer = this.frozen;
    if (!layer) return 0;
    this.frozen = null;
    this.putLayer(layer);
    for (const a of layer.agents) {
      a.px = a.st.x;
      a.py = a.st.y;
      a.pz = a.st.z;
      a.pheading = a.st.heading;
      const want = this.behaviorWanted(a);
      if (want !== a.behavior) this.applyBehavior(a, want, true);
    }
    return layer.agents.length;
  }

  /** Men set aside now (debug, tests). */
  get frozenCount(): number {
    return this.frozen?.agents.length ?? 0;
  }

  private freezeIds(ids: ReadonlySet<string>): number {
    if (ids.size === 0) return 0;
    const layer: FrozenLayer = this.frozen ?? { agents: [], units: new Map(), muskets: new Map() };
    const kept: NpcAgent[] = [];
    for (const a of this.agents) {
      if (!ids.has(a.id)) {
        kept.push(a);
        continue;
      }
      layer.agents.push(a);
      this.byId.delete(a.id);
      this.riding.delete(a);
      const m = this.combat.muskets.get(a.id);
      if (m) {
        layer.muskets.set(a.id, m);
        this.combat.muskets.delete(a.id);
      }
    }
    const left = new Set(kept.map((a) => a.group).filter((g): g is string => g !== null));
    for (const [id, u] of [...this.units]) {
      if (left.has(id)) continue;
      layer.units.set(id, u);
      this.units.delete(id);
      this.living.delete(id);
    }
    this.agents.length = 0;
    this.agents.push(...kept);
    this.frozen = layer;
    this.refreshLiving();
    this.prunePairs();
    return layer.agents.length;
  }

  /** Puts a frozen layer's men, units and muskets back in the world. */
  private putLayer(layer: FrozenLayer): void {
    for (const a of layer.agents) {
      this.agents.push(a);
      this.byId.set(a.id, a);
    }
    for (const [id, u] of layer.units) {
      this.units.set(id, u);
      if (u.def.formation === 'ring') this.hasRings = true;
    }
    for (const [id, m] of layer.muskets) this.combat.muskets.set(id, m);
    this.refreshLiving();
  }

  /** A role switch: friend and foe are judged against the new role (its camp included). */
  setRole(role: Pick<RoleDef, 'side' | 'camp' | 'fights'>): void {
    this.playerSide = roleFightingSide(role);
  }

  /** Nearest enemy of fighting side `side` to (x, z) within `max`: a standing NPC or the player. */
  nearestEnemy(side: Side, x: number, z: number, max: number): Near | null {
    let best: Near | null = null;
    let bd = max;
    const p = this.lastPlayer;
    if (p && p.active && enemies(side, this.playerSide)) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= bd) {
        bd = d;
        best = { id: 'player', x: p.x, z: p.z, d };
      }
    }
    for (const b of this.agents) {
      const st = b.st;
      if (st.dead || st.down || st.yielded || !enemies(side, b.fights)) continue;
      const dx = st.x - x;
      const dz = st.z - z;
      if (Math.abs(dx) > bd || Math.abs(dz) > bd) continue;
      const d = Math.hypot(dx, dz);
      if (d <= bd) {
        bd = d;
        best = { id: b.id, x: st.x, z: st.z, d };
      }
    }
    return best;
  }

  /** Every member of a group (the fallen too), in member order. */
  membersOf(group: string): NpcAgent[] {
    return this.agents.filter((a) => a.group === group);
  }

  /**
   * Adds groups to the running world (the debug panel's battle bench): they are spawned on
   * the stage now and carried in checkpoints like the mission's own.
   */
  adoptGroups(groups: readonly GroupDef[]): void {
    for (const g of groups) {
      if (this.groupDefs.has(g.id)) continue;
      const def = { ...g, stage: this.stage };
      this.groupDefs.set(g.id, def);
      this.spawned.add(g.id);
      this.addGroup(def);
    }
    this.refreshLiving();
  }

  private refreshLiving(): void {
    for (const list of this.living.values()) list.length = 0;
    for (const a of this.agents) {
      if (a.group === null || a.st.dead || a.st.down || a.st.yielded) continue;
      let list = this.living.get(a.group);
      if (!list) this.living.set(a.group, (list = []));
      list.push(a);
    }
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  private maps(): MapDef[] {
    return [this.def.map, ...(this.def.stages ?? []).map((s) => s.map)];
  }

  private stageMap(stage: string): MapDef {
    if (stage === START_STAGE) return this.def.map;
    return this.def.stages?.find((s) => s.id === stage)?.map ?? this.def.map;
  }

  private build(): void {
    this.agents.length = 0;
    this.units.clear();
    this.hasRings = false;
    this.living.clear();
    this.byId.clear();
    this.combat.clear();
    this.strengthDirty.clear();
    this.zonesOfStage = this.stageMap(this.stage).zones;
    for (const a of this.def.actors)
      if ((a.stage ?? START_STAGE) === this.stage && this.spawnedActors.has(a.id)) this.addActor(a);
    for (const g of this.def.groups)
      if ((g.stage ?? START_STAGE) === this.stage && this.spawned.has(g.id)) this.addGroup(g);
  }

  private nextIndex(): number {
    const last = this.agents[this.agents.length - 1];
    return last ? last.index + 1 : 0;
  }

  private addActor(d: ActorDef): void {
    const h = (d.spawn.headingDeg ?? 0) * DEG;
    const x = d.spawn.position.x;
    const z = d.spawn.position.z;
    const a = this.makeAgent({
      id: d.id,
      actor: d.id,
      group: null,
      member: 0,
      by: d.id,
      side: d.side,
      camp: d.camp,
      character: d.character,
      mounted: d.mount !== undefined,
      lantern: d.npc?.lantern === true,
      x,
      z,
      heading: h,
      tuning: d.npc,
      loadout: undefined,
      essential: d.essential === true,
    });
    a.slot = 0;
    this.applyBehavior(a, this.overrides.get(d.id) ?? d.behavior, false);
    this.combat.arm(a);
  }

  private addGroup(g: GroupDef): void {
    const slots = memberSlots(g);
    const h = (g.spawn.headingDeg ?? 0) * DEG;
    const carriesLantern = g.npc?.lantern ?? (g.loadout ?? []).includes(LANTERN_ITEM);
    let leader: NpcAgent | null = null;
    const members: NpcAgent[] = [];
    const armed = armsFor(g.character, g.loadout ?? null, g.npc?.troop) !== null;
    const troop = troopOf(g.side, g.character, armed, g.npc?.troop);
    const t = TROOP[troop];
    const unit: NpcUnit = {
      id: g.id,
      def: g,
      st: { ...freshUnit(g, slots.length), ...freshMorale() },
      breakAt: g.npc?.breakAt ?? t.breakAt,
      standsCharge: t.standsCharge,
      fireRange: g.npc?.fireAt ?? t.openRange,
    };
    this.units.set(g.id, unit);
    if (g.formation === 'ring') this.hasRings = true;
    slots.forEach((p, i) => {
      const a = this.makeAgent({
        id: `${g.id}#${i}`,
        actor: null,
        group: g.id,
        member: i,
        by: g.id,
        side: g.side,
        camp: g.camp,
        // E-21b: a mixed group gives each man one character from a seeded draw.
        character: memberCharacter(g, i),
        mounted: g.mount !== undefined,
        lantern: carriesLantern && i === 0,
        x: p.x,
        z: p.z,
        heading: p.heading ?? h,
        tuning: g.npc,
        loadout: g.loadout ?? null,
        essential: false,
      });
      a.slot = i;
      a.leader = leader;
      leader ??= a;
      members.push(a);
      this.applyBehavior(
        a,
        this.overrides.get(a.id) ?? this.overrides.get(g.id) ?? g.behavior,
        false,
      );
      this.combat.arm(a);
    });
    this.refreshLiving();
    orderUnit(this, unit, members, false);
  }

  private makeAgent(o: {
    id: string;
    actor: string | null;
    group: string | null;
    member: number;
    by: string;
    side: Side;
    camp: NativeCamp | undefined;
    character: string;
    mounted: boolean;
    lantern: boolean;
    x: number;
    z: number;
    heading: number;
    tuning: NpcTuningDef | undefined;
    /** Group loadout (null: none given, armed by character); undefined for actors. */
    loadout: readonly string[] | null | undefined;
    essential: boolean;
  }): NpcAgent {
    const y = this.groundAt(o.x, o.z);
    const st = freshState(o.x, y, o.z, o.heading);
    const arms = armsFor(o.character, o.loadout ?? null, o.tuning?.troop);
    const troop = troopOf(o.side, o.character, arms !== null, o.tuning?.troop);
    const a: NpcAgent = {
      id: o.id,
      actor: o.actor,
      group: o.group,
      member: o.member,
      by: o.by,
      side: o.side,
      fights: fightingSide(o.side, o.camp),
      character: o.character,
      mounted: o.mounted,
      hpx: 0,
      hpz: 0,
      lantern: o.lantern,
      tuning: o.tuning,
      index: this.nextIndex(),
      armed: arms !== null,
      firearm: arms,
      troop,
      fireRange: o.tuning?.fireAt ?? TROOP[troop].openRange,
      essential: o.essential,
      officer: isOfficer(o.character),
      follow: null,
      behavior: '',
      mode: 'idle',
      route: null,
      place: null,
      zone: null,
      homeX: o.x,
      homeZ: o.z,
      homeHeading: o.heading,
      slot: 0,
      leader: null,
      sight: o.tuning?.sight ?? DEFAULT_SENSES.sight,
      fov: o.tuning?.fovDeg !== undefined ? o.tuning.fovDeg * DEG : DEFAULT_SENSES.fov,
      speed: 0,
      pause: 0,
      st,
      px: o.x,
      py: y,
      pz: o.z,
      pheading: o.heading,
      range: 0,
      seen: false,
      heard: false,
    };
    this.agents.push(a);
    this.byId.set(a.id, a);
    return a;
  }

  /** Sets an agent's behavior. `live`: a change mid-mission (path modes walk to the route). */
  private applyBehavior(a: NpcAgent, behavior: string, live: boolean): void {
    const { name, arg } = parseBehavior(behavior);
    const mode = MODE_OF[name] ?? 'none';
    if (mode === 'none' && !this.unsupported.has(name)) {
      this.unsupported.add(name);
      this.onUnsupported(name);
    }
    const tuning = a.tuning;
    const wasYielded = a.st.yielded;
    a.behavior = behavior;
    a.mode = mode;
    a.route = null;
    a.place = null;
    a.zone = null;
    a.speed = PACE_SPEED[tuning?.pace ?? defaultPace(mode, a.mounted)];
    a.pause = mode === 'patrol' ? (tuning?.pause ?? DEFAULT_PATROL_PAUSE) : 0;
    const st = a.st;
    st.arrived = false;
    st.joining = false;
    st.wait = 0;
    st.dir = 1;
    st.crouch = false;
    st.spot = false;
    a.follow = null;
    if (st.drill === 'present' || st.drill === 'thrust') st.drill = 'ready';
    st.target = null;
    if ((mode === 'column' || mode === 'retreat') && arg) {
      // E-11b: a column walks its route behind its lead (npc-tactics.ts); every man knows
      // where the route is, the lead walks to it first.
      const route = this.routes.get(arg) ?? null;
      a.route = route;
      if (route) {
        st.s = closestS(route, st.x, st.z);
        pointAt(route, st.s, this.rp);
        st.joining = Math.hypot(this.rp.x - st.x, this.rp.z - st.z) > 1;
      } else a.mode = 'idle';
    } else if ((mode === 'patrol' || mode === 'ride') && arg) {
      const route = this.routes.get(arg) ?? null;
      a.route = route;
      if (route) {
        const s = closestS(route, st.x, st.z);
        if (a.leader) {
          // In file behind the leader; at spawn it stands in its place at once.
          const lead = a.leader.st;
          st.s = normalizeS(
            route,
            lead.s - lead.dir * a.slot * FILE_SPACING * (a.mounted ? MOUNT_SPREAD : 1),
          );
          if (!live) {
            pointAt(route, st.s, this.rp);
            st.x = this.rp.x;
            st.z = this.rp.z;
            st.heading = lead.heading;
          }
        } else if (live) {
          pointAt(route, s, this.rp);
          st.s = s;
          st.joining = Math.hypot(this.rp.x - st.x, this.rp.z - st.z) > 1;
        } else {
          // At spawn a route walker stands on its route.
          st.s = s;
          pointAt(route, s, this.rp);
          st.x = this.rp.x;
          st.z = this.rp.z;
          st.heading = this.rp.heading;
        }
      } else a.mode = 'idle';
    } else if ((mode === 'goto' || mode === 'flee') && arg) {
      a.place = this.placeOf(arg);
      if (!a.place) a.mode = 'idle';
    } else if (mode === 'surrender' && arg) {
      // E-21a: march to the place with the arms down; a place that is not on the map means
      // he gives up where he stands.
      a.place = this.placeOf(arg);
    } else if ((mode === 'guard' || mode === 'stop') && arg) {
      a.zone = this.zoneOf(arg);
    } else if ((mode === 'follow' || mode === 'escort') && arg) {
      a.follow = arg;
    } else if ((mode === 'crowd' || mode === 'skirmish' || mode === 'ambush') && arg) {
      a.zone = this.zoneOf(arg);
    }
    if (a.group === null && (mode === 'line' || mode === 'volley' || mode === 'present')) {
      // An actor holding a line stands where the order finds him.
      a.homeX = st.x;
      a.homeZ = st.z;
      if (live) a.homeHeading = st.heading;
    }
    if (live && SENTRY_MODES.has(a.mode) === false) {
      st.alert = 'calm';
      st.meter = 0;
    }
    if (mode === 'surrender' || name === COLLAPSE_HEAT) {
      // A collapsed man is out of the fight like a man who gave up (nobody's target).
      if (!st.dead && !st.down) this.yieldMan(a);
    } else if (wasYielded) this.takeUpArms(a);
  }

  /**
   * E-21a: `a` gives up. The piece is dropped (no more shots, no butt stroke), his mark is
   * forgotten, he is no longer a target for balls, blows or aim (S-34), and he leaves his
   * unit's strength (so `groupDefeated` reads true once a whole group yields) without a
   * `died` event, so he is never a loss or a kill. Idempotent.
   */
  private yieldMan(a: NpcAgent): void {
    const st = a.st;
    if (st.yielded) return;
    st.yielded = true;
    st.drill = 'none';
    st.volley = 0;
    st.target = null;
    st.alert = 'calm';
    st.meter = 0;
    st.crouch = false;
    st.spot = false;
    this.combat.muskets.delete(a.id);
    const unit = a.group !== null ? this.units.get(a.group) : undefined;
    if (unit) {
      unit.st.lost++;
      this.strengthDirty.add(unit.id);
      if (!this.inStep) this.flushStrength(this.pending);
    }
  }

  /** E-21a: a yielded man given another behaviour picks his piece up again and rejoins the unit. */
  private takeUpArms(a: NpcAgent): void {
    const st = a.st;
    st.yielded = false;
    const unit = a.group !== null ? this.units.get(a.group) : undefined;
    if (unit && !st.dead && !st.down) {
      unit.st.lost = Math.max(0, unit.st.lost - 1);
      this.strengthDirty.add(unit.id);
      if (!this.inStep) this.flushStrength(this.pending);
    }
    this.combat.arm(a);
  }

  /** E-21a: hands raised: yielded and standing still (no march left to make). */
  handsUp(a: NpcAgent): boolean {
    return (
      a.st.yielded &&
      a.mode === 'surrender' &&
      !a.st.dead &&
      !a.st.down &&
      (a.place === null || a.st.arrived)
    );
  }

  placeOf(id: string): { x: number; z: number } | null {
    for (const mp of this.maps()) {
      const marker = mp.markers.find((k) => k.id === id);
      if (marker) {
        if (typeof marker.at !== 'string') return { x: marker.at.x, z: marker.at.z };
        const zone = this.zoneOf(marker.at);
        return zone ? zoneCenter(zone) : null;
      }
      const zone = mp.zones.find((z) => z.id === id);
      if (zone) return zoneCenter(zone);
    }
    return null;
  }

  zoneOf(id: string): ZoneDef | null {
    for (const mp of this.maps()) {
      const zone = mp.zones.find((z) => z.id === id);
      if (zone) return zone;
    }
    return null;
  }

  private advanceHour(dt: number): void {
    if (this.hourLeft <= 0) return;
    const step = Math.min(1, dt / this.hourLeft);
    let d = this.hourTo - this.hour;
    if (d > 12) d -= 24;
    if (d < -12) d += 24;
    this.hour = (((this.hour + d * step) % 24) + 24) % 24;
    this.hourLeft = Math.max(0, this.hourLeft - dt);
    if (this.hourLeft === 0) this.hour = this.hourTo;
  }

  private updateLight(p: PlayerCues): void {
    const key = Math.round(this.hour * 120) + (this.weather.length << 16);
    if (key !== this.ambientKey) {
      this.ambientKey = key;
      this.ambient = ambientAt(
        this.def.date.start,
        this.def.place.lat ?? 42.36,
        this.hour,
        this.weather,
      );
    }
    let light = this.ambient;
    for (const a of this.agents) {
      if (!a.lantern || a.st.dead || light >= 1) continue;
      light = Math.max(light, lanternLight(Math.hypot(a.st.x - p.x, a.st.z - p.z)));
    }
    for (const l of this.lights) {
      if (light >= 1) break;
      light = Math.max(light, lanternLight(Math.hypot(l.x - p.x, l.z - p.z), l.inner, l.outer));
    }
    this.playerLight = Math.min(1, light);
  }

  private senses(a: NpcAgent): boolean {
    return (
      this.sensesOn &&
      !a.st.down &&
      SENTRY_MODES.has(a.mode) &&
      hostile(a.fights, this.playerSide) &&
      this.unitOf(a)?.st.morale !== 'broken'
    );
  }

  private hearShot(a: NpcAgent, x: number, z: number, radius: number): void {
    if (!this.senses(a)) return;
    const d = Math.hypot(a.st.x - x, a.st.z - z);
    if (d > radius) return;
    const st = a.st;
    const level = d <= NOISE.shotClose ? 0.9 : METER.suspicious + 0.1;
    st.meter = Math.max(st.meter, Math.min(st.cool > 0 ? METER.hearCap : 1, level));
    st.since = 0;
    if (st.alert !== 'challenge') {
      st.lookX = x;
      st.lookZ = z;
    }
  }

  private sense(a: NpcAgent, p: PlayerCues, dt: number): void {
    const st = a.st;
    a.seen = false;
    a.heard = false;
    let seenRate = 0;
    let heardRate = 0;
    if (p.active && this.senses(a)) {
      a.range = sightRange(
        a.sight,
        this.playerLight,
        this.playerGait,
        this.weather,
        this.alertness,
      );
      const c = inCone(st.x, st.z, st.heading, a.range, a.fov, p.x, p.z, this.cone);
      if (c.inside) {
        const eye = a.mounted ? NPC_EYE_MOUNTED : NPC_EYE;
        const chest = p.crouched ? CHEST_CROUCHED : CHEST;
        const clear = this.sightLine(st.x, st.y + eye, st.z, p.x, p.y + chest, p.z);
        if (clear >= 0.5) {
          seenRate = sightRate(c.dist, a.range, c.angle, a.fov) * clear;
          a.seen = true;
        }
      }
      const radius = noiseRadius(this.playerGait, p.speed);
      heardRate = hearRate(c.dist, radius);
      a.heard = heardRate > 0;
      if (a.seen || a.heard) {
        st.lookX = p.x;
        st.lookZ = p.z;
      }
    } else a.range = 0;
    const m = stepMeter(
      st.meter,
      st.since,
      seenRate,
      heardRate,
      this.alertness,
      dt,
      st.cool > 0 ? METER.hearCap : 1,
    );
    st.meter = m.meter;
    st.since = m.since;
    st.cool = Math.max(0, st.cool - dt);
    if (st.alert === 'challenge') {
      st.lookX = p.x;
      st.lookZ = p.z;
      st.alertLeft -= dt;
      if (st.alertLeft <= 0) {
        st.alert = 'calm';
        st.meter = 0;
        st.cool = COOLDOWN_SECONDS;
      }
    } else if (st.meter >= 1) {
      st.alert = 'challenge';
      st.alertLeft = CHALLENGE_SECONDS;
      st.lookX = p.x;
      st.lookZ = p.z;
      this.events.push({ type: 'challenge', npc: a.id, by: a.by, x: p.x, z: p.z });
    } else if (st.meter >= METER.suspicious) {
      if (st.alert === 'calm') this.events.push({ type: 'suspicious', npc: a.id, by: a.by });
      st.alert = 'suspicious';
    } else if (st.alert === 'suspicious' && st.meter < METER.calm) {
      st.alert = 'calm';
    }
  }

  /** True when this agent or (for a group) any member is not calm: the walkers halt. */
  private halted(a: NpcAgent): boolean {
    return a.st.alert !== 'calm' || (a.group !== null && this.haltedGroups.has(a.group));
  }

  private move(a: NpcAgent, dt: number, p: PlayerCues): void {
    const st = a.st;
    const speed = st.wounded ? a.speed * 0.5 : a.speed;
    let want = st.heading;
    const alerted = st.alert !== 'calm';
    if (alerted) want = headingTo(st.x, st.z, st.lookX, st.lookZ);
    // E-11b: the combat and crowd behaviours, and any man of a broken unit.
    const tactic = TACTIC_MODES.has(a.mode) || this.unitOf(a)?.st.morale === 'broken';
    // E-19: a man swinging the butt or reeling from a blow stands where he is.
    const planted = st.drill === 'butt' || st.drill === 'stagger';
    switch (planted ? 'planted' : tactic ? 'tactic' : a.mode) {
      case 'tactic': {
        const h = moveTactic(this, a, dt, speed);
        if (!Number.isNaN(h) && !alerted) want = h;
        break;
      }
      case 'patrol':
      case 'ride': {
        const route = a.route;
        if (!route) break;
        if (a.leader) {
          // In file behind the leader on its route; a member out of place catches up.
          const lead = a.leader.st;
          st.s = normalizeS(
            route,
            lead.s - lead.dir * a.slot * FILE_SPACING * (a.mounted ? MOUNT_SPREAD : 1),
          );
          st.dir = lead.dir;
          pointAt(route, st.s, this.rp);
          const d = Math.hypot(this.rp.x - st.x, this.rp.z - st.z);
          const catchUp = speed * 1.5 * dt;
          if (d <= Math.max(catchUp, 0.05)) {
            st.x = this.rp.x;
            st.z = this.rp.z;
          } else {
            st.x += ((this.rp.x - st.x) / d) * catchUp;
            st.z += ((this.rp.z - st.z) / d) * catchUp;
          }
          if (!alerted && Math.hypot(st.x - a.px, st.z - a.pz) > 1e-4)
            want = headingTo(a.px, a.pz, st.x, st.z);
          break;
        }
        if (a.mode === 'patrol' && this.halted(a)) break;
        if (st.joining) {
          pointAt(route, st.s, this.rp);
          const d = Math.hypot(this.rp.x - st.x, this.rp.z - st.z);
          const stepLen = speed * dt;
          if (d <= stepLen) {
            st.x = this.rp.x;
            st.z = this.rp.z;
            st.joining = false;
          } else {
            st.x += ((this.rp.x - st.x) / d) * stepLen;
            st.z += ((this.rp.z - st.z) / d) * stepLen;
            if (!alerted) want = headingTo(a.px, a.pz, this.rp.x, this.rp.z);
          }
          break;
        }
        if (st.arrived) break;
        if (st.wait > 0) {
          st.wait = Math.max(0, st.wait - dt);
          break;
        }
        this.advance(a, route, speed * dt);
        pointAt(route, st.s, this.rp);
        st.x = this.rp.x;
        st.z = this.rp.z;
        if (!alerted) want = st.dir > 0 ? this.rp.heading : this.rp.heading + Math.PI;
        break;
      }
      case 'goto':
      case 'surrender': {
        const t = a.place;
        if (!t || st.arrived) break;
        const d = Math.hypot(t.x - st.x, t.z - st.z);
        const stepLen = speed * dt;
        if (d <= Math.max(0.3, stepLen)) {
          st.x = t.x;
          st.z = t.z;
          st.arrived = true;
        } else {
          st.x += ((t.x - st.x) / d) * stepLen;
          st.z += ((t.z - st.z) / d) * stepLen;
          if (!alerted) want = headingTo(a.px, a.pz, t.x, t.z);
        }
        break;
      }
      case 'stop': {
        // Walk up to a challenged traveller inside (or near) the zone; else back to the post.
        const chasing =
          st.alert === 'challenge' &&
          (!a.zone || distanceToZone(a.zone, p.x, p.z) <= STOP_ZONE_MARGIN);
        const tx = chasing ? p.x : a.homeX;
        const tz = chasing ? p.z : a.homeZ;
        const keep = chasing ? STOP_DISTANCE : 0.05;
        const d = Math.hypot(tx - st.x, tz - st.z);
        if (d > keep) {
          const stepLen = Math.min(speed * dt, d - keep);
          st.x += ((tx - st.x) / d) * stepLen;
          st.z += ((tz - st.z) / d) * stepLen;
          if (!alerted) want = headingTo(a.px, a.pz, tx, tz);
        } else if (!alerted && !chasing) want = a.homeHeading;
        break;
      }
      case 'guard':
        if (!alerted) want = a.homeHeading;
        break;
      default:
        break;
    }
    // Presenting, firing or thrusting: face the mark.
    const aimH = aimHeading(a, this, p);
    if (!Number.isNaN(aimH)) want = aimH;
    const rate = a.mounted ? TURN_RATE_MOUNTED : TURN_RATE_FOOT;
    const diff = angleDiff(want, st.heading);
    const turn = Math.max(-rate * dt, Math.min(rate * dt, diff));
    st.heading = angleDiff(st.heading + turn, 0);
    st.y = this.groundAt(st.x, st.z);
  }

  /** Moves a route leader `len` m along its route, stopping at points (patrol pauses) and ends. */
  private advance(a: NpcAgent, route: Route, len: number): void {
    const st = a.st;
    if (route.total <= 0) return;
    const next = nextPointS(route, st.s, st.dir);
    const toNext = Math.abs(next - st.s);
    if (len < toNext - 1e-6) {
      st.s += st.dir * len;
      return;
    }
    st.s = next;
    const atEnd = !route.loop && (next >= route.total || next <= 0);
    if (route.loop && st.s >= route.total) st.s = 0;
    if (atEnd) {
      if (a.mode === 'ride') {
        st.arrived = true;
        return;
      }
      st.dir = st.dir > 0 ? -1 : 1;
    }
    if (a.pause > 0) st.wait = a.pause;
  }

  private updateSpotted(): void {
    const now = this.seenNow;
    now.clear();
    for (const a of this.agents) if (!a.st.dead && a.st.alert === 'challenge') now.add(a.by);
    for (const by of now)
      if (!this.spottedState.has(by)) this.events.push({ type: 'spotted', by, on: true });
    for (const by of this.spottedState)
      if (!now.has(by)) this.events.push({ type: 'spotted', by, on: false });
    const swap = this.spottedState;
    this.spottedState = now;
    this.seenNow = swap;
  }

  private clearSpotted(): void {
    for (const by of this.spottedState) this.pending.push({ type: 'spotted', by, on: false });
    this.spottedState.clear();
  }

  private updateZones(p: PlayerCues): void {
    for (const zone of this.zonesOfStage) {
      this.mark(zone.id, 'player', inZoneShape(zone, p.x, p.y, p.z));
      // Group members are contiguous in `agents` (made together).
      let groupId: string | null = null;
      let groupIn = false;
      for (const a of this.agents) {
        if (a.group !== groupId) {
          if (groupId !== null) this.mark(zone.id, groupId, groupIn);
          groupId = a.group;
          groupIn = false;
        }
        const yes = !a.st.dead && inZoneShape(zone, a.st.x, a.st.y, a.st.z);
        if (a.actor !== null) this.mark(zone.id, a.actor, yes);
        else if (yes) groupIn = true;
      }
      if (groupId !== null) this.mark(zone.id, groupId, groupIn);
    }
  }

  /** Records who is (not) in a zone and reports a change. */
  private mark(zone: string, who: string, yes: boolean): void {
    let set = this.zoneState.get(zone);
    const was = set?.has(who) ?? false;
    if (yes === was) return;
    if (!set) this.zoneState.set(zone, (set = new Set()));
    if (yes) set.add(who);
    else set.delete(who);
    this.events.push({ type: 'zone', zone, who, inside: yes });
  }

  private exitAllZones(): void {
    for (const [zone, who] of this.zoneState)
      for (const w of who) this.pending.push({ type: 'zone', zone, who: w, inside: false });
    this.zoneState.clear();
  }

  /** Events made between steps (a stage change, a despawn), taken now instead of with the next step. */
  drainEvents(): NpcEvent[] {
    return this.pending.splice(0);
  }
}
