/**
 * Stockings and shoes for the placeholder bodies (a capsule until a man is dressed). The body
 * material paints the lowest part of the capsule near-black (shoes) and the calf off-white
 * (stockings) whatever side colour the instance has, from the fragment's height over the sole, so
 * a man standing in as a capsule does not read as bare legged. Materials only: no extra geometry
 * and no extra draw. Cheap on Low: two `step`s and one `mix` in the fragment colour.
 */
import { Color, type MeshStandardNodeMaterial } from 'three/webgpu';
import { instanceColor, max, mix, positionLocal, step, vec3, vertexColor } from 'three/tsl';

/** Stocking and shoe colours (sRGB hex): undyed linen-white stockings, blackened leather. */
export const STOCKING_COLOR = 0xd6cfbd;
export const SHOE_COLOR = 0x1d1712;
/** Heights above the sole, m: the foot (shoe) and where the stocking stops (below the knee). */
export const SHOE_TOP = 0.12;
export const STOCKING_TOP = 0.5;

/** What a point `h` metres above the sole wears: 2 shoe, 1 stocking, 0 the body colour. */
export function legMark(h: number): 0 | 1 | 2 {
  if (h <= SHOE_TOP) return 2;
  if (h <= STOCKING_TOP) return 1;
  return 0;
}

/**
 * Makes `material` paint the shoe and stocking zones of a body whose sole is at `soleY` in object
 * space. The material multiplies its colour node by the vertex colour and the instance colour; the
 * node divides that product out on the leg zones so the result there is the stocking or shoe colour.
 */
export function paintLegs(material: MeshStandardNodeMaterial, soleY: number): void {
  const stocking = new Color(STOCKING_COLOR);
  const shoe = new Color(SHOE_COLOR);
  const h = positionLocal.y.sub(soleY);
  const shoeZone = step(h, SHOE_TOP);
  const stockingZone = step(h, STOCKING_TOP);
  const legColor = mix(
    vec3(stocking.r, stocking.g, stocking.b),
    vec3(shoe.r, shoe.g, shoe.b),
    shoeZone,
  );
  const carried = max(vertexColor().rgb.mul(instanceColor), vec3(0.04));
  material.colorNode = mix(vec3(1), legColor.div(carried), stockingZone);
}
