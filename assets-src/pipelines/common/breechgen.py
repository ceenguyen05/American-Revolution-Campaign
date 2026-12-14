# breechgen.py: the `flap` garment kind (ART-25), a narrow hanging cloth in front of or behind the body (a breechcloth).
#
# Not imported. 27_breech_build.py splices femalegen.py and then this file into 25_coat_build.py, so these functions see 25's
# globals and femalegen's helpers (_fg_outer, _fg_blur_ring, _fg_smooth, _BODY_N). `build_procedural` is wrapped: kind "flap" is
# built here, every other kind goes to the previous definition.
#
#   flap   a sector of the skirt kind centred on `centerDeg` (0 = front, 180 = back, + toward the wearer's left) and `halfDeg`
#          wide each way, from `topFromWaist` above the waist line down to `hemZ`, hanging straight (hem radius `hemRadiusM`)
#          and never inside the body or the layer under it (`layerOffsetM` + `clearanceM` outside the bare body).

_prev_build_procedural = build_procedural


def _bg_flap(spec, co, lm, tile_cm, body_bvh):
    pr = spec["procedural"]
    hem_z = float(pr["hemZ"])
    top_z = lm["waistZ"] + float(pr.get("topFromWaist", 0.02))
    clear = float(pr.get("clearanceM", 0.012)) + float(pr.get("layerOffsetM", 0.0))
    hem_r = float(pr.get("hemRadiusM", 0.2))
    rings = int(pr.get("rings", 16))
    around = int(pr.get("around", 18))
    c = math.radians(float(pr.get("centerDeg", 0.0)))
    half = math.radians(float(pr.get("halfDeg", 25.0)))
    maxd = float(pr.get("maxRayM", 0.30))
    slab = co[:_BODY_N][(np.abs(co[:_BODY_N, 2] - lm["hipZ"]) < 0.03)]
    cx, cy = 0.0, 0.5 * (slab[:, 1].min() + slab[:, 1].max())
    phis = [c - half + 2 * half * i / (around - 1) for i in range(around)]
    hip_z = lm["hipZ"]
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    ring_verts, ring_v = [], []
    # the hanging radius: the body's radius at the hip (plus the layers under), a little more at the hem so the cloth swings off the thighs
    hip_r = np.array([_fg_outer(body_bvh, cx, cy, hip_z, p, maxd) for p in phis]) + clear
    hip_r = _fg_blur_ring(hip_r, 2) if False else hip_r
    for k in range(rings):
        t = k / (rings - 1)
        z = top_z + (hem_z - top_z) * t
        body_r = np.array([_fg_outer(body_bvh, cx, cy, z, p, maxd) for p in phis]) + clear
        s = max(0.0, (hip_z - z) / max(hip_z - hem_z, 1e-6))
        hang = hip_r + (np.maximum(hip_r, hem_r) - hip_r) * (s ** 1.2)
        r = np.maximum(body_r, hang)
        # keep the cloth one smooth curve across its width (a flap is one piece)
        r = np.convolve(np.pad(r, 1, mode="edge"), [0.25, 0.5, 0.25], mode="valid")
        r = np.maximum(r, body_r)
        ring_verts.append([bm.verts.new((cx + r[i] * math.sin(phis[i]), cy - r[i] * math.cos(phis[i]), z)) for i in range(around)])
        ring_v.append(z * 100.0)
    ravg = hem_r
    for r0, r1, v0, v1 in zip(ring_verts[:-1], ring_verts[1:], ring_v[:-1], ring_v[1:]):
        for i in range(around - 1):
            f = bm.faces.new([r0[i], r0[i + 1], r1[i + 1], r1[i]])
            for loop, u_, v_ in zip(f.loops, [i, i + 1, i + 1, i], [v0, v0, v1, v1]):
                loop[uvl].uv = ((phis[u_] - phis[0]) * ravg * 100.0 / tile_cm, v_ / tile_cm)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    # normals out: the face normal should point away from the axis
    out = 0
    for f in bm.faces:
        ctr = f.calc_center_median()
        if f.normal.dot(Vector((ctr.x - cx, ctr.y - cy, 0.0))) < 0:
            out -= 1
        else:
            out += 1
    if out < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    obj = make_object(spec["id"], bm)
    bm.free()
    return obj, {"kind": "flap", "topZ": top_z, "hemZ": hem_z, "centerDeg": math.degrees(c)}


def build_procedural(spec, co, lm, tile_cm, basemesh=None, bp=None, body_bvh=None):
    if spec["procedural"]["kind"] == "flap":
        return _bg_flap(spec, co, lm, tile_cm, body_bvh)
    return _prev_build_procedural(spec, co, lm, tile_cm, basemesh=basemesh, bp=bp, body_bvh=body_bvh)
