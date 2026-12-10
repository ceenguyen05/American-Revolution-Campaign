/**
 * Placeholder props (L-01): a few made shapes for the things the scripts put on the ground until
 * the mission-unique packs carry real models. Plain boxes and cylinders in period-plausible
 * materials (weathered boards, iron, linen paper). Everything here is replaced by pack art later
 * with no change to the layout data.
 */
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  type BufferGeometry,
  type Material,
} from 'three/webgpu';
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

/** Disposes the shared materials (a level teardown). */
export function disposePropMaterials(): void {
  for (const m of mats.values()) m.dispose();
  mats.clear();
}

/** A prop of the given kind, its base at y 0 and its centre at x 0, z 0. */
export function makeProp(kind: PropKind): Group {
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
      const ember = mat('ember', 0x3a1204, 0.6, { color: 0xff5a12, intensity: 1.3 });
      g.add(part(new CylinderGeometry(0.38, 0.38, 0.05, 14), ember, 0, 0.8, 0));
      const flame = mat('flame', 0xff7a22, 0.5, { color: 0xff6a18, intensity: 1.4 });
      const f = part(new ConeGeometry(0.18, 0.5, 8), flame, 0, 1.08, 0);
      f.castShadow = false;
      g.add(f);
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
      // A bundle in linen, tied: a squat bale.
      g.add(part(new BoxGeometry(0.55, 0.32, 0.4), mat('linen', 0xb9ad92, 0.95), 0, 0.16, 0));
      g.add(part(new BoxGeometry(0.58, 0.04, 0.06), mat('cord', 0x4f4333, 0.9), 0, 0.2, 0));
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
