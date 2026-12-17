/**
 * Placeholder props (L-01): a few made shapes for the things the scripts put on the ground until
 * the mission-unique packs carry real models. Plain boxes and cylinders in period-plausible
 * materials (weathered boards, iron, linen paper). Everything here is replaced by pack art later
 * with no change to the layout data.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  SphereGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
  type Material,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PropKind } from './layout';

const mats = new Map<string, MeshStandardNodeMaterial>();
function mat(
  key: string,
  color: number,
  roughness = 0.9,
  emissive?: { color: number; intensity: number },
): MeshStandardNodeMaterial {
  let m = mats.get(key);
  if (!m) {
    m = new MeshStandardNodeMaterial({ color, roughness, metalness: 0 });
    if (emissive) {
      m.emissive.setHex(emissive.color);
      m.emissiveIntensity = emissive.intensity;
    }
    mats.set(key, m);
  }
  return m;
}

function part(geo: BufferGeometry, material: Material, x: number, y: number, z: number): Mesh {
  const m = new Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** x, z and radius of the coals in a brazier bowl. */
const EMBER_LUMPS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0.09],
  [0.17, 0.08, 0.07],
  [-0.15, 0.12, 0.08],
  [-0.11, -0.16, 0.07],
  [0.14, -0.14, 0.06],
];

/** The outline of one flame tongue, base at y = 0, about 0.26 m wide and 0.42 m high. */
const FLAME_OUTLINE: ReadonlyArray<readonly [number, number]> = [
  [-0.11, 0],
  [-0.13, 0.1],
  [-0.07, 0.17],
  [-0.085, 0.29],
  [-0.02, 0.21],
  [0.015, 0.42],
  [0.055, 0.23],
  [0.11, 0.3],
  [0.085, 0.16],
  [0.13, 0.09],
  [0.1, 0],
];

/**
 * A fire's flames at height `y`: flat tongues crossed through each other, a smaller and paler
 * set inside, so the outline is ragged from every side and never a solid shape.
 */
function flames(g: Group, y: number, scale: number): void {
  const flame = mat('flame', 0x2a0c02, 0.9, { color: 0xff5204, intensity: 1.1 });
  const core = mat('flame-core', 0x3a2004, 0.9, { color: 0xff9a14, intensity: 1.2 });
  for (const [material, turn, size] of [
    [flame, 0, scale],
    [core, Math.PI / 6, scale * 0.6],
  ] as const) {
    material.side = DoubleSide;
    const shape = new Shape(FLAME_OUTLINE.map(([x, h]) => new Vector2(x * size, h * size)));
    for (let i = 0; i < 3; i++) {
      const card = part(new ShapeGeometry(shape), material, 0, y, 0);
      card.rotation.y = turn + (i / 3) * Math.PI;
      card.castShadow = false;
      card.receiveShadow = false;
      g.add(card);
    }
  }
}

/** House and furniture shapes (M7's house and its interior). */
const WALL_H = 3.2;

function plaster(): MeshStandardNodeMaterial {
  // A little self-light: a roofed room has no sky fill, and an unlit plaster room reads black.
  return mat('plaster', 0xb8ad94, 0.95, { color: 0xb8ad94, intensity: 0.32 });
}

/** A wall box with its plaster face on +Z (or on both faces), `len` long. */
function wallParts(g: Group, len: number, both: boolean, h = WALL_H): void {
  const brick = mat('brick', 0x7d4a38, 0.95);
  const thick = both ? 0.3 : 0.4;
  g.add(part(new BoxGeometry(len, h, thick), both ? plaster() : brick, 0, h / 2, 0));
  if (!both) g.add(part(new BoxGeometry(len, h, 0.05), plaster(), 0, h / 2, 0.2 + 0.025));
}

/** A window pane with a cross of bars at `x` on both faces of a wall of thickness `t`. */
function windowAt(g: Group, x: number, t: number, lift = 0): void {
  const glass = mat('glass', 0x1b232b, 0.2, { color: 0xffa23c, intensity: 0.22 });
  const bar = mat('sash', 0xd9d2c0, 0.8);
  for (const side of [-1, 1]) {
    const z = side * (t / 2 + 0.03);
    g.add(part(new BoxGeometry(0.95, 1.35, 0.04), glass, x, 1.75 + lift, z));
    g.add(part(new BoxGeometry(0.05, 1.4, 0.05), bar, x, 1.75 + lift, z + side * 0.02));
    g.add(part(new BoxGeometry(1.0, 0.05, 0.05), bar, x, 1.75 + lift, z + side * 0.02));
    g.add(part(new BoxGeometry(1.1, 0.06, 0.07), bar, x, 1.03 + lift, z + side * 0.03));
  }
}

/** A gable roof over a `len` x `wid` footprint, ridge along x, rising `rise` m. */
function roofParts(g: Group, len: number, wid: number): void {
  const slate = mat('slate', 0x3a3d42, 0.9);
  const rise = Math.min(3.4, wid * 0.26);
  const run = wid / 2 + 0.5;
  const slope = Math.hypot(run, rise);
  const tilt = Math.atan2(rise, run);
  for (const side of [-1, 1]) {
    const pane = part(
      new BoxGeometry(len + 0.8, 0.14, slope),
      slate,
      0,
      rise / 2 + 0.07,
      (side * run) / 2,
    );
    pane.rotation.x = side * tilt;
    g.add(pane);
  }
  // The gable ends: brick triangles that close the roof.
  const tri = new BufferGeometry();
  tri.setAttribute(
    'position',
    new Float32BufferAttribute([-wid / 2, 0, 0, wid / 2, 0, 0, 0, rise, 0], 3),
  );
  tri.computeVertexNormals();
  const brickEnd = mat('brick-end', 0x7d4a38, 0.95);
  brickEnd.side = DoubleSide;
  for (const x of [-len / 2, len / 2]) {
    const end = new Mesh(tri, brickEnd);
    end.position.set(x, 0, 0);
    end.rotation.y = Math.PI / 2;
    end.castShadow = true;
    g.add(end);
  }
  g.add(
    part(
      new BoxGeometry(1.1, rise + 1.6, 1.1),
      mat('brick', 0x7d4a38, 0.95),
      len / 4,
      rise / 2 + 0.8, // sits on the eaves line: it used to hang 0.3 m into the room below
      0,
    ),
  );
}

function buildProp(kind: PropKind, len: number, wid: number, gap?: number, hgt = WALL_H): Group {
  const g = new Group();
  g.name = `prop-${kind}`;
  const wood = mat('wood', 0x5b4631);
  const iron = mat('iron', 0x2c2b2a, 0.7);
  switch (kind) {
    case 'bench': {
      g.add(part(new BoxGeometry(1.9, 0.07, 0.42), wood, 0, 0.46, 0));
      g.add(part(new BoxGeometry(0.08, 0.44, 0.36), wood, -0.8, 0.22, 0));
      g.add(part(new BoxGeometry(0.08, 0.44, 0.36), wood, 0.8, 0.22, 0));
      break;
    }
    case 'trough': {
      g.add(part(new BoxGeometry(2.2, 0.55, 0.62), wood, 0, 0.275, 0));
      g.add(part(new BoxGeometry(2.0, 0.04, 0.44), mat('water', 0x1d2a2e, 0.15), 0, 0.5, 0));
      break;
    }
    case 'barrel': {
      g.add(part(new CylinderGeometry(0.3, 0.3, 0.85, 14), wood, 0, 0.425, 0));
      g.add(part(new CylinderGeometry(0.31, 0.31, 0.05, 14), iron, 0, 0.25, 0));
      g.add(part(new CylinderGeometry(0.31, 0.31, 0.05, 14), iron, 0, 0.62, 0));
      break;
    }
    case 'brazier': {
      // Three legs, an iron bowl, embers and a low flame. The glow is the emissive; no light.
      const bowl = new CylinderGeometry(0.42, 0.26, 0.28, 14, 1, true);
      g.add(part(bowl, iron, 0, 0.78, 0));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = part(
          new CylinderGeometry(0.025, 0.03, 0.7, 6),
          iron,
          Math.cos(a) * 0.24,
          0.35,
          Math.sin(a) * 0.24,
        );
        g.add(leg);
      }
      const ember = mat('ember', 0x1c0a04, 0.9, { color: 0xc23606, intensity: 0.9 });
      // Narrower than the bowl at this height, so no coals show through its side.
      g.add(part(new CylinderGeometry(0.33, 0.33, 0.05, 14), ember, 0, 0.8, 0));
      // Coals heaped in the bowl, so the glow has a broken top.
      for (const [x, z, r] of EMBER_LUMPS)
        g.add(part(new SphereGeometry(r, 5, 3), ember, x, 0.83, z));
      flames(g, 0.82, 1);
      break;
    }
    case 'rail': {
      g.add(part(new BoxGeometry(0.08, 1.2, 0.08), wood, -1.4, 0.6, 0));
      g.add(part(new BoxGeometry(0.08, 1.2, 0.08), wood, 1.4, 0.6, 0));
      g.add(part(new BoxGeometry(3.0, 0.07, 0.07), wood, 0, 1.05, 0));
      break;
    }
    case 'roll': {
      // The company roll: a folded sheet on the bench top, linen paper. The bench top is at 0.5.
      g.add(part(new BoxGeometry(0.3, 0.025, 0.22), mat('paper', 0xcfc4a6, 0.95), 0, 0.5, 0));
      g.add(part(new BoxGeometry(0.22, 0.012, 0.15), mat('ink', 0x6b6049, 0.95), 0.01, 0.52, 0.01));
      break;
    }
    case 'bundle': {
      // A bundle in linen, tied: a squat sack with a cord round it and a knot on top.
      const linen = mat('linen', 0xb3a587, 0.95);
      const cord = mat('cord', 0x4f4333, 0.9);
      const sack = part(new SphereGeometry(0.28, 9, 6), linen, 0, 0.16, 0);
      sack.scale.set(1.1, 0.6, 0.82);
      g.add(sack);
      // The cord: an open band, its axis along the sack, pressed to the sack's oval.
      const band = part(new CylinderGeometry(1, 1, 0.045, 10, 1, true), cord, 0, 0.16, 0);
      band.rotation.z = Math.PI / 2;
      band.scale.set(0.174, 1, 0.236);
      g.add(band);
      g.add(part(new BoxGeometry(0.09, 0.05, 0.07), cord, 0, 0.335, 0));
      break;
    }
    case 'trunk': {
      // A travelling trunk: boards, iron straps.
      g.add(part(new BoxGeometry(0.95, 0.5, 0.5), mat('trunk', 0x4b3322, 0.85), 0, 0.25, 0));
      g.add(part(new BoxGeometry(0.97, 0.06, 0.52), mat('trunk-lid', 0x3d2a1b, 0.85), 0, 0.53, 0));
      g.add(part(new BoxGeometry(0.06, 0.52, 0.54), iron, -0.3, 0.26, 0));
      g.add(part(new BoxGeometry(0.06, 0.52, 0.54), iron, 0.3, 0.26, 0));
      break;
    }
    case 'cart': {
      // A farm cart: bed, two wheels, shafts.
      g.add(part(new BoxGeometry(2.2, 0.12, 1.2), wood, 0, 0.8, 0));
      g.add(part(new BoxGeometry(2.2, 0.35, 0.06), wood, 0, 1.0, 0.6));
      g.add(part(new BoxGeometry(2.2, 0.35, 0.06), wood, 0, 1.0, -0.6));
      for (const z of [-0.72, 0.72]) {
        const wheel = part(new CylinderGeometry(0.46, 0.46, 0.07, 14), iron, 0, 0.46, z);
        wheel.rotation.x = Math.PI / 2;
        g.add(wheel);
      }
      g.add(part(new BoxGeometry(1.6, 0.06, 0.06), wood, 1.8, 0.7, 0.35));
      g.add(part(new BoxGeometry(1.6, 0.06, 0.06), wood, 1.8, 0.7, -0.35));
      break;
    }
    case 'gun': {
      // A field gun: bronze barrel (about 1.9 m) on a wooden carriage, two 1.3 m wheels, a trail
      // that rests on the ground behind (+Z). The muzzle points to -Z.
      const bronze = mat('gun-bronze', 0x5e5030, 0.55);
      const barrel = part(new CylinderGeometry(0.1, 0.15, 1.9, 12), bronze, 0, 0.92, -0.4);
      barrel.rotation.x = Math.PI / 2;
      g.add(barrel);
      const muzzle = part(new CylinderGeometry(0.13, 0.11, 0.12, 12), bronze, 0, 0.92, -1.36);
      muzzle.rotation.x = Math.PI / 2;
      g.add(muzzle);
      for (const x of [-0.3, 0.3]) g.add(part(new BoxGeometry(0.1, 0.3, 2.0), wood, x, 0.74, 0.2));
      g.add(part(new BoxGeometry(1.7, 0.12, 0.14), iron, 0, 0.65, 0));
      for (const x of [-0.78, 0.78]) {
        const wheel = part(new CylinderGeometry(0.65, 0.65, 0.1, 18), wood, x, 0.65, 0);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
        const hub = part(new CylinderGeometry(0.1, 0.1, 0.16, 8), iron, x, 0.65, 0);
        hub.rotation.z = Math.PI / 2;
        g.add(hub);
      }
      const trail = part(new BoxGeometry(0.14, 0.14, 1.5), wood, 0, 0.3, 1.7);
      trail.rotation.x = -0.28;
      g.add(trail);
      break;
    }
    case 'lantern': {
      // A hand lantern on a post: iron cage and one warm pane (no light source).
      g.add(part(new CylinderGeometry(0.03, 0.04, 1.4, 6), wood, 0, 0.7, 0));
      g.add(part(new BoxGeometry(0.22, 0.3, 0.22), iron, 0, 1.55, 0));
      const pane = mat('lantern-pane', 0xffc873, 0.4, { color: 0xffa640, intensity: 1.2 });
      g.add(part(new BoxGeometry(0.14, 0.2, 0.14), pane, 0, 1.55, 0));
      break;
    }
    case 'flagstaff': {
      // A bare staff on a stone footing: a tall tapering pole, a yard near the top, a halyard
      // block. No flag and no cleats (the script has the staff greased and the flag gone).
      g.add(
        part(new CylinderGeometry(0.34, 0.34, 0.5, 8), mat('footing', 0x6b675f, 0.95), 0, 0.25, 0),
      );
      g.add(part(new CylinderGeometry(0.1, 0.17, 17, 8), wood, 0, 9, 0));
      const yard = part(new BoxGeometry(0.07, 0.07, 3.2), wood, 0, 16.2, 0);
      g.add(yard);
      g.add(part(new BoxGeometry(0.12, 0.2, 0.12), iron, 0, 17.4, 0));
      break;
    }
    case 'ladder': {
      // Two rails and nine rungs, leaning against the staff (tilted toward +Z by 14 degrees).
      const lean = new Group();
      for (const x of [-0.24, 0.24])
        lean.add(part(new BoxGeometry(0.06, 5.2, 0.05), wood, x, 2.6, 0));
      for (let i = 0; i < 9; i++) {
        lean.add(part(new BoxGeometry(0.5, 0.04, 0.05), wood, 0, 0.5 + i * 0.55, 0));
      }
      lean.rotation.x = -0.24;
      g.add(lean);
      break;
    }
    case 'wall':
      wallParts(g, len, false, hgt);
      break;
    case 'wall_inner':
      wallParts(g, len, true, hgt);
      break;
    case 'wall_window': {
      wallParts(g, len, false, hgt);
      const n = Math.max(1, Math.floor(len / 3.4));
      for (let i = 0; i < n; i++)
        windowAt(g, -len / 2 + ((i + 0.5) * len) / n, 0.4, (hgt - WALL_H) / 2);
      break;
    }
    case 'slab':
      g.add(
        part(
          new BoxGeometry(len, 0.12, wid),
          mat('boards', 0x6b5238, 0.92, { color: 0x6b5238, intensity: 0.3 }),
          0,
          0.06,
          0,
        ),
      );
      break;
    case 'roof':
      roofParts(g, len, wid);
      break;
    case 'desk': {
      // A slant-top writing desk (1.2 x 0.6 m) with a paper, and a plain chair on the +Z side.
      const oak = mat('desk-oak', 0x4a3524, 0.8, { color: 0x4a3524, intensity: 0.25 });
      g.add(part(new BoxGeometry(1.2, 0.06, 0.62), oak, 0, 0.76, 0));
      for (const x of [-0.55, 0.55])
        for (const z of [-0.26, 0.26])
          g.add(part(new BoxGeometry(0.06, 0.74, 0.06), oak, x, 0.37, z));
      g.add(part(new BoxGeometry(1.1, 0.3, 0.04), oak, 0, 0.93, -0.28));
      g.add(
        part(new BoxGeometry(0.32, 0.01, 0.24), mat('paper', 0xcfc4a6, 0.95), -0.15, 0.8, 0.02),
      );
      g.add(part(new BoxGeometry(0.42, 0.05, 0.42), oak, 0, 0.47, 0.82));
      g.add(part(new BoxGeometry(0.42, 0.5, 0.05), oak, 0, 0.74, 1.01));
      for (const x of [-0.18, 0.18])
        for (const z of [0.64, 1.0])
          g.add(part(new BoxGeometry(0.05, 0.45, 0.05), oak, x, 0.22, z));
      break;
    }
    case 'table': {
      const oak = mat('desk-oak', 0x4a3524, 0.8, { color: 0x4a3524, intensity: 0.25 });
      g.add(part(new BoxGeometry(1.6, 0.06, 0.8), oak, 0, 0.76, 0));
      for (const x of [-0.72, 0.72])
        for (const z of [-0.32, 0.32])
          g.add(part(new BoxGeometry(0.07, 0.74, 0.07), oak, x, 0.37, z));
      for (const x of [-0.45, 0.45])
        g.add(part(new CylinderGeometry(0.19, 0.17, 0.46, 8), oak, x, 0.23, 0.75));
      break;
    }
    case 'effigy': {
      // A bough out from the trunk at +X (the tree stands on the prop's origin), a rope, a stuffed
      // figure in a dark coat with a straw head, and a jackboot on its own cord beside it.
      const bark = mat('bough', 0x4b3b2b, 0.95);
      const rope = mat('rope', 0x7a6a4c, 0.95);
      const bough = part(new CylinderGeometry(0.1, 0.16, 3.4, 7), bark, 1.4, 5.9, 0);
      bough.rotation.z = Math.PI / 2 - 0.08;
      g.add(bough);
      g.add(part(new CylinderGeometry(0.02, 0.02, 3.2, 5), rope, 2.6, 4.25, 0));
      const coat = mat('coat', 0x2d3037, 0.9);
      g.add(part(new BoxGeometry(0.46, 0.62, 0.24), coat, 2.6, 2.95, 0));
      g.add(part(new BoxGeometry(0.16, 0.7, 0.16), coat, 2.38, 2.85, 0));
      g.add(part(new BoxGeometry(0.16, 0.7, 0.16), coat, 2.82, 2.85, 0));
      g.add(part(new BoxGeometry(0.2, 0.6, 0.18), coat, 2.5, 2.3, 0));
      g.add(part(new BoxGeometry(0.2, 0.6, 0.18), coat, 2.7, 2.3, 0));
      g.add(
        part(new CylinderGeometry(0.13, 0.13, 0.26, 8), mat('straw', 0xb59a62, 0.95), 2.6, 3.4, 0),
      );
      g.add(part(new CylinderGeometry(0.02, 0.02, 1.4, 5), rope, 3.3, 5.05, 0));
      const boot = mat('boot', 0x1f1b18, 0.8);
      g.add(part(new BoxGeometry(0.2, 0.52, 0.2), boot, 3.3, 4.15, 0));
      g.add(part(new BoxGeometry(0.3, 0.14, 0.2), boot, 3.4, 3.92, 0));
      break;
    }
    case 'wheel': {
      // A great spinning wheel in pale ash: a 1.1 m wheel with spokes on a trestle frame, the
      // spindle head and a distaff dressed with flax, and a stool. Light wood so it reads in a dim room.
      const ash = mat('ash', 0xb59a6b, 0.8, { color: 0xb59a6b, intensity: 0.3 });
      const flax = mat('flax', 0xe3d6b0, 0.95, { color: 0xe3d6b0, intensity: 0.25 });
      const rim = part(new CylinderGeometry(0.55, 0.55, 0.05, 18, 1, true), ash, 0, 0.85, 0);
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      const hub = part(new CylinderGeometry(0.06, 0.06, 0.12, 8), ash, 0, 0.85, 0);
      hub.rotation.x = Math.PI / 2;
      g.add(hub);
      for (let i = 0; i < 4; i++) {
        const spoke = part(new BoxGeometry(1.08, 0.04, 0.04), ash, 0, 0.85, 0);
        spoke.rotation.z = (i * Math.PI) / 4;
        g.add(spoke);
      }
      g.add(part(new BoxGeometry(0.12, 0.9, 0.7), ash, 0, 0.45, 0));
      g.add(part(new BoxGeometry(1.3, 0.07, 0.16), ash, 0.25, 0.5, 0));
      g.add(part(new BoxGeometry(0.1, 0.5, 0.1), ash, 0.85, 0.75, 0));
      g.add(part(new CylinderGeometry(0.1, 0.06, 0.32, 8), flax, 0.85, 1.12, 0));
      g.add(part(new CylinderGeometry(0.19, 0.16, 0.44, 8), ash, -0.9, 0.22, 0.35));
      break;
    }
    case 'fire': {
      const stone = mat('hearth-stone', 0x6d6a63, 0.95);
      const char = mat('charred-log', 0x2a1f17, 0.95);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const rock = part(
          new BoxGeometry(0.3, 0.2, 0.24),
          stone,
          Math.cos(a) * 0.62,
          0.1,
          Math.sin(a) * 0.62,
        );
        rock.rotation.y = -a;
        g.add(rock);
      }
      for (const a of [0.3, 1.9, 3.5]) {
        const log = part(new CylinderGeometry(0.06, 0.07, 0.95, 6), char, 0, 0.16, 0);
        log.rotation.z = Math.PI / 2;
        log.rotation.y = a;
        g.add(log);
      }
      const ember = mat('ember', 0x1c0a04, 0.9, { color: 0xc23606, intensity: 0.9 });
      g.add(part(new CylinderGeometry(0.36, 0.36, 0.04, 12), ember, 0, 0.2, 0));
      flames(g, 0.2, 1.3);
      break;
    }
    case 'log': {
      const bark = mat('log-bark', 0x4f4030, 0.95);
      const log = part(new CylinderGeometry(0.19, 0.2, 2.2, 8), bark, 0, 0.19, 0);
      log.rotation.z = Math.PI / 2;
      g.add(log);
      break;
    }
    case 'flour': {
      const sack = mat('flour-sack', 0xb9ae93, 0.97);
      const tie = mat('sack-tie', 0x5a4a35, 0.9);
      for (let row = 0; row < 3; row++) {
        const n = 3 - (row === 2 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * 0.55 + (row === 1 ? 0.12 : 0);
          g.add(part(new BoxGeometry(0.5, 0.26, 0.8), sack, x, 0.13 + row * 0.27, 0));
          g.add(part(new BoxGeometry(0.1, 0.04, 0.1), tie, x + 0.2, 0.27 + row * 0.27, 0.34));
        }
      }
      break;
    }
    case 'litter': {
      const pole = mat('litter-pole', 0x5b4631, 0.9);
      const canvas = mat('canvas', 0xc9bfa3, 0.95);
      for (const z of [-0.38, 0.38])
        g.add(part(new BoxGeometry(2.3, 0.05, 0.05), pole, 0, 0.12, z));
      g.add(part(new BoxGeometry(1.9, 0.03, 0.72), canvas, 0, 0.1, 0));
      for (const x of [-0.9, 0.9])
        for (const z of [-0.38, 0.38])
          g.add(part(new BoxGeometry(0.05, 0.1, 0.05), pole, x, 0.05, z));
      break;
    }
    case 'packhorse': {
      const hide = mat('horse-hide', 0x4a3524, 0.85);
      const sack = mat('flour-sack', 0xb9ae93, 0.97);
      const leather = mat('harness', 0x2a2018, 0.8);
      g.add(part(new BoxGeometry(0.62, 0.62, 1.9), hide, 0, 1.05, 0));
      const neck = part(new BoxGeometry(0.26, 0.7, 0.3), hide, 0, 1.45, -1.0);
      neck.rotation.x = 0.5;
      g.add(neck);
      g.add(part(new BoxGeometry(0.22, 0.28, 0.55), hide, 0, 1.72, -1.4));
      for (const x of [-0.2, 0.2])
        for (const z of [-0.75, 0.75])
          g.add(part(new BoxGeometry(0.12, 0.75, 0.12), hide, x, 0.38, z));
      g.add(part(new BoxGeometry(0.7, 0.08, 0.9), leather, 0, 1.4, 0));
      for (const x of [-0.42, 0.42]) g.add(part(new BoxGeometry(0.34, 0.5, 0.8), sack, x, 1.3, 0));
      g.add(part(new BoxGeometry(0.06, 0.55, 0.06), hide, 0, 1.2, 0.95));
      break;
    }
    case 'stump': {
      g.add(
        part(new CylinderGeometry(0.26, 0.32, 0.6, 8), mat('log-bark', 0x4f4030, 0.95), 0, 0.3, 0),
      );
      break;
    }
    case 'tent': {
      const canvas = mat('canvas', 0xc9bfa3, 0.95);
      for (const side of [-1, 1]) {
        const pane = part(new BoxGeometry(3, 0.04, 1.55), canvas, 0, 0.75, (side * 0.62) / 1);
        pane.rotation.x = side * 0.88;
        g.add(pane);
      }
      g.add(part(new BoxGeometry(0.04, 1.65, 0.04), wood, -1.5, 0.82, 0));
      g.add(part(new BoxGeometry(0.04, 1.65, 0.04), wood, 1.5, 0.82, 0));
      break;
    }
    case 'wagon': {
      const canvas = mat('canvas', 0xc9bfa3, 0.95);
      const bed = mat('wagon-bed', 0x5a4a35, 0.9);
      const hoop = mat('wagon-red', 0x6a2e22, 0.9);
      g.add(part(new BoxGeometry(5, 0.14, 1.5), bed, 0, 1.0, 0));
      for (const z of [-0.75, 0.75]) g.add(part(new BoxGeometry(5.2, 0.55, 0.08), hoop, 0, 1.3, z));
      for (const [x, r] of [
        [-1.5, 0.5],
        [1.5, 0.62],
      ] as const)
        for (const z of [-0.85, 0.85]) {
          const wheel = part(new CylinderGeometry(r, r, 0.09, 14), iron, x, r, z);
          wheel.rotation.x = Math.PI / 2;
          g.add(wheel);
        }
      for (const [x, y] of [
        [-1.5, 0.5],
        [1.5, 0.62],
      ] as const) {
        const axle = part(new CylinderGeometry(0.05, 0.05, 1.9, 6), iron, x, y, 0);
        axle.rotation.x = Math.PI / 2;
        g.add(axle);
      }
      // The tongue and the cover's bows.
      g.add(part(new BoxGeometry(2.6, 0.09, 0.09), bed, 3.6, 0.8, 0));
      // The canvas cover: a box with a shallower roof over it, open at the ends.
      g.add(part(new BoxGeometry(4.2, 1.0, 1.44), canvas, 0, 1.75, 0));
      g.add(part(new BoxGeometry(4.2, 0.4, 1.0), canvas, 0, 2.4, 0));
      break;
    }
    case 'timber': {
      const tar = mat('tar', 0x211d19, 0.9);
      const strake = mat('hull-strake', 0x6b5a2e, 0.85);
      g.add(part(new BoxGeometry(len, wid, 0.3), tar, 0, wid / 2, 0));
      for (let y = 0.6; y < wid - 0.2; y += 0.9)
        g.add(part(new BoxGeometry(len, 0.07, 0.34), strake, 0, y, 0));
      break;
    }
    case 'mast': {
      const spar = mat('spar', 0x4b3d2a, 0.9);
      g.add(part(new CylinderGeometry(0.28, 0.4, len, 10), spar, 0, len / 2, 0));
      const yard = part(new CylinderGeometry(0.1, 0.13, 9, 6), spar, 0, len * 0.75, 0);
      yard.rotation.x = Math.PI / 2;
      g.add(yard);
      break;
    }
    case 'bunk': {
      const oak = mat('desk-oak', 0x4a3524, 0.8, { color: 0x4a3524, intensity: 0.25 });
      const straw = mat('straw', 0xb59a62, 0.95);
      for (const y of [0.25, 1.15]) {
        g.add(part(new BoxGeometry(len, 0.06, wid), oak, 0, y, 0));
        g.add(part(new BoxGeometry(len - 0.2, 0.12, wid - 0.15), straw, 0, y + 0.09, 0));
      }
      for (const x of [-len / 2, len / 2])
        for (const z of [-wid / 2, wid / 2])
          g.add(part(new BoxGeometry(0.08, 1.9, 0.08), oak, x, 0.95, z));
      break;
    }
    case 'pump': {
      const oak = mat('desk-oak', 0x4a3524, 0.8, { color: 0x4a3524, intensity: 0.25 });
      g.add(part(new BoxGeometry(0.3, 1.3, 0.3), oak, 0, 0.65, 0));
      const brake = part(new BoxGeometry(2, 0.08, 0.1), oak, 0, 1.25, 0);
      brake.rotation.z = 0.25;
      g.add(brake);
      g.add(part(new BoxGeometry(0.2, 0.2, 0.7), mat('tar', 0x211d19, 0.9), 0, 0.3, 0.45));
      break;
    }
    case 'quay': {
      // Plank top, a dark skirt and piles below the waterline.
      const deckBoards = mat('quay-boards', 0x5d4b36, 0.95, { color: 0x5d4b36, intensity: 0.2 });
      const tar = mat('tar', 0x211d19, 0.9);
      g.add(part(new BoxGeometry(len, 0.16, wid), deckBoards, 0, -0.08, 0));
      g.add(part(new BoxGeometry(len - 0.4, 3.5, wid - 0.4), tar, 0, -1.95, 0));
      const n = Math.max(2, Math.floor(len / 6));
      for (let i = 0; i <= n; i++) {
        const x = -len / 2 + (i * len) / n;
        for (const z of [-wid / 2 + 0.15, wid / 2 - 0.15])
          g.add(part(new CylinderGeometry(0.2, 0.2, 1.1, 7), tar, x, 0.55, z));
      }
      break;
    }
    case 'plank': {
      g.add(
        part(
          new BoxGeometry(len, 0.1, wid),
          mat('quay-boards', 0x5d4b36, 0.95, { color: 0x5d4b36, intensity: 0.2 }),
          0,
          -0.05,
          0,
        ),
      );
      break;
    }
    case 'chests': {
      // Tea chests: 0.62 x 0.5 x 0.5 m, three below, two above, one on top.
      const ply = mat('chest', 0x6e5a3c, 0.9);
      const band = mat('chest-band', 0x2f2b27, 0.7);
      const at: Array<[number, number, number]> = [
        [-0.66, 0.25, 0],
        [0, 0.25, 0],
        [0.66, 0.25, 0],
        [-0.33, 0.75, 0],
        [0.33, 0.75, 0],
        [0, 1.25, 0],
      ];
      for (const [x, y, z] of at) {
        g.add(part(new BoxGeometry(0.62, 0.5, 0.5), ply, x, y, z));
        g.add(part(new BoxGeometry(0.64, 0.05, 0.52), band, x, y + 0.12, z));
      }
      break;
    }
    case 'hull': {
      // Origin at the deck top, bow at +x. Below the deck a tarred hull; above it bulwarks 1.1 m.
      const tar = mat('tar', 0x211d19, 0.9);
      const strake = mat('hull-strake', 0x6b5a2e, 0.85);
      const deckBoards = mat('deck-boards', 0x5b4a35, 0.95, { color: 0x5b4a35, intensity: 0.22 });
      g.add(part(new BoxGeometry(len, 3.4, wid), tar, 0, -1.7 - 0.05, 0));
      g.add(part(new BoxGeometry(len * 0.14, 3.4, wid * 0.6), tar, len / 2 + len * 0.06, -1.75, 0));
      g.add(part(new BoxGeometry(len + 0.1, 0.12, wid + 0.1), strake, 0, -0.2, 0));
      g.add(part(new BoxGeometry(len, 0.1, wid), deckBoards, 0, -0.05, 0));
      const rail = (x0: number, x1: number, z: number): void => {
        if (x1 - x0 > 0.1)
          g.add(part(new BoxGeometry(x1 - x0, 1.1, 0.25), tar, (x0 + x1) / 2, 0.55, z));
      };
      const hl = len / 2;
      const hw = wid / 2;
      rail(-hl, hl, -hw + 0.12);
      if (gap === undefined) rail(-hl, hl, hw - 0.12);
      else {
        rail(-hl, gap - 1.5, hw - 0.12);
        rail(gap + 1.5, hl, hw - 0.12);
      }
      for (const x of [-hl + 0.12, hl - 0.12])
        g.add(part(new BoxGeometry(0.25, 1.1, wid), tar, x, 0.55, 0));
      // A raised quarterdeck aft, a hatch amidships, three masts with a yard each.
      g.add(part(new BoxGeometry(len * 0.22, 1.0, wid - 0.5), tar, -hl + len * 0.13, 0.5, 0));
      g.add(part(new BoxGeometry(2.4, 0.3, 1.8), tar, len * 0.05, 0.15, 0));
      const spar = mat('spar', 0x4b3d2a, 0.9);
      for (const [x, h] of [
        [len * 0.3, 24],
        [len * 0.02, 28],
        [-len * 0.24, 20],
      ] as const) {
        g.add(part(new CylinderGeometry(0.22, 0.32, h, 8), spar, x, h / 2, 0));
        const yard = part(new CylinderGeometry(0.1, 0.12, wid * 1.1, 6), spar, x, h * 0.62, 0);
        yard.rotation.x = Math.PI / 2;
        g.add(yard);
      }
      break;
    }
    case 'spot':
      break;
    case 'musket': {
      // A dropped musket: barrel and stock, lying on the grass.
      g.add(part(new BoxGeometry(1.15, 0.03, 0.03), iron, 0, 0.03, 0));
      g.add(part(new BoxGeometry(0.55, 0.06, 0.07), mat('stock', 0x4a2f1c, 0.8), -0.7, 0.04, 0));
      break;
    }
  }
  return g;
}

/**
 * Collapses a prop's parts into one mesh per material and shadow setting (L-33). The parts are
 * static, so the prop costs a draw per material instead of a draw per box: a field gun was twelve
 * draws, a packhorse string's flour sacks nineteen props of several each. Parts whose geometry
 * layouts differ (indexed against not, different attributes) merge only with their own kind.
 */
export function mergePropParts(g: Group): Group {
  g.updateMatrixWorld(true);
  const buckets = new Map<string, { mesh: Mesh; parts: Mesh[] }>();
  g.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const geo = m.geometry;
    const key = [
      m.material.uuid,
      m.castShadow ? 1 : 0,
      m.receiveShadow ? 1 : 0,
      geo.index ? 1 : 0,
      Object.keys(geo.attributes).sort().join(','),
    ].join('|');
    const bucket = buckets.get(key);
    if (bucket) bucket.parts.push(m);
    else buckets.set(key, { mesh: m, parts: [m] });
  });
  const merged: Mesh[] = [];
  for (const { mesh, parts } of buckets.values()) {
    const geos = parts.map((p) => {
      const c = p.geometry.clone();
      c.applyMatrix4(p.matrixWorld);
      return c;
    });
    const geometry = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
    if (!geometry) {
      for (const c of geos) c.dispose();
      return g;
    }
    if (geos.length > 1) for (const c of geos) c.dispose();
    const out = new Mesh(geometry, mesh.material);
    out.castShadow = mesh.castShadow;
    out.receiveShadow = mesh.receiveShadow;
    merged.push(out);
  }
  for (const child of [...g.children]) g.remove(child);
  for (const m of buckets.values()) for (const p of m.parts) p.geometry.dispose();
  if (merged.length > 0) g.add(...merged);
  return g;
}

/** A prop of the given kind, its base at y 0 and its centre at x 0, z 0. */
export function makeProp(kind: PropKind, len = 4, wid = 4, gap?: number, hgt?: number): Group {
  return mergePropParts(buildProp(kind, len, wid, gap, hgt));
}
