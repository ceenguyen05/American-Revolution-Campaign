/**
 * Shader-side terrain height: the bilinear sample of the terrain's Float32 height texture,
 * shared by the terrain, the grass and the water so all three agree on the surface.
 */
import { Fn, clamp, float, floor, ivec2, min, mix, textureLoad, vec2 } from 'three/tsl';
import type { DataTexture, Node } from 'three/webgpu';
import type { Heightmap } from '../../core/terrain/heightmap';

/** `heightAt(xz)` in metres: four exact texel reads, bilinear (heights are 32-bit, unfiltered). */
export function makeHeightAt(map: Heightmap, heightTex: DataTexture) {
  const origin = vec2(map.originX, map.originZ);
  const invSpacing = float(1 / map.spacing);
  const maxCell = vec2(map.width - 2, map.depth - 2);
  return Fn(([xz]: [Node<'vec2'>]) => {
    const g = clamp(xz.sub(origin).mul(invSpacing), vec2(0, 0), maxCell.add(1)).toVar();
    const g0 = min(floor(g), maxCell);
    const f = g.sub(g0);
    const i00 = ivec2(g0);
    const i11 = ivec2(g0.add(1));
    const h00 = textureLoad(heightTex, i00).x;
    const h10 = textureLoad(heightTex, ivec2(i11.x, i00.y)).x;
    const h01 = textureLoad(heightTex, ivec2(i00.x, i11.y)).x;
    const h11 = textureLoad(heightTex, i11).x;
    return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
  });
}
