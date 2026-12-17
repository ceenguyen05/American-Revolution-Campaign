"""The closed shirt front under a neck stock.

The shirt pattern has an open V neck, which left a soldier's chest bare between his lapels; a man in a military stock
wears his shirt closed beneath it (docs/research/uniforms-and-clothing.md, "Stock" and the British regular's layers).
The skin still showing there after the body cull is handed to the shirt: same vertices and weights, so nothing gapes
or pokes through when he moves.
"""
import bmesh
import bpy


def uv_per_metre(obj):
    """How many UV units the garment's cloth takes per metre, from the edges of its own unwrap."""
    me = obj.data
    uv = me.uv_layers.active.data
    ratios = []
    for poly in me.polygons:
        loops = list(poly.loop_indices)
        for a, b in zip(loops, loops[1:]):
            length = (me.vertices[me.loops[a].vertex_index].co - me.vertices[me.loops[b].vertex_index].co).length
            if length > 1e-4:
                ratios.append((uv[a].uv - uv[b].uv).length / length)
    ratios.sort()
    return ratios[len(ratios) // 2] if ratios else 1.0


def close_front(rig, body, shirt):
    """Move the bare chest faces of `body` into `shirt`. Returns the number of faces moved."""
    neck = rig.data.bones["Neck"].head_local
    me = body.data

    def bare_chest(poly):
        c = poly.center
        return (abs(c.x) < 0.10 and neck.z - 0.20 < c.z < neck.z + 0.015 and c.y < neck.y + 0.02
                and poly.normal.y < -0.2)

    chosen = {p.index for p in me.polygons if bare_chest(p)}
    if not chosen:
        return 0

    patch = body.copy()
    patch.data = me.copy()
    patch.name = patch.data.name = f"{shirt.name}.front"
    bpy.context.scene.collection.objects.link(patch)
    if patch.data.shape_keys:
        patch.shape_key_clear()
    scale = uv_per_metre(shirt)
    bm = bmesh.new()
    bm.from_mesh(patch.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in chosen], context="FACES")
    layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        f.material_index = 0
        for loop in f.loops:
            loop[layer].uv = (loop.vert.co.x * scale, loop.vert.co.z * scale)
    bm.to_mesh(patch.data)
    bm.free()
    patch.data.materials.clear()
    patch.data.materials.append(shirt.data.materials[0])
    patch.data.uv_layers.active.name = shirt.data.uv_layers.active.name
    for extra in [u.name for u in patch.data.uv_layers if u.name != shirt.data.uv_layers.active.name]:
        patch.data.uv_layers.remove(patch.data.uv_layers[extra])

    bpy.ops.object.select_all(action="DESELECT")
    patch.select_set(True)
    shirt.select_set(True)
    bpy.context.view_layer.objects.active = shirt
    bpy.ops.object.join()

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in sorted(chosen)], context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    return len(chosen)
