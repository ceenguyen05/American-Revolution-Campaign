# common/headwear.py: rigid period headwear kinds for the outfits (ART-07, 2026-12-15), injected by 28_headwear_build.py into
# the source of 25_coat_build.py (the same injection 26 and 27 use), so editing this file never re-runs a coat, women's or breech garment.
# Kinds: grenadier_cap (parts "body" and "plate"), dragoon_helmet (parts "body" and "crest"). Any other kind falls through to 25's build_procedural.
# Runs inside 25's namespace: bmesh, math, Vector, make_object, state are already imported there.
# Coordinates are Blender world: front is -Y, up is +Z, the wearer's left is +X. Quads only (MPFB clothes).


def _hw_head(spec, co, lm):
    pr = spec["procedural"]
    head = co[:G.BODY_VERTS]
    head = head[head[:, 2] > lm["neckZ"] + 0.03]
    z_top = float(head[:, 2].max())
    return pr, head, z_top


def _hw_ellipse(head, z0, clear):
    slab = head[(head[:, 2] > z0 - 0.02) & (head[:, 2] < z0 + 0.02)]
    cx, cy = 0.5 * (slab[:, 0].min() + slab[:, 0].max()), 0.5 * (slab[:, 1].min() + slab[:, 1].max())
    a = 0.5 * (slab[:, 0].max() - slab[:, 0].min()) + clear
    b = 0.5 * (slab[:, 1].max() - slab[:, 1].min()) + clear
    return cx, cy, a, b


def _hw_quads(bm, rings, vs, NP, urad, tile_cm):
    uvl = bm.loops.layers.uv.verify()
    bm.verts.ensure_lookup_table()
    for r0, r1, v0, v1 in zip(rings[:-1], rings[1:], vs[:-1], vs[1:]):
        for i in range(NP):
            j = (i + 1) % NP
            quad = [r0[i], r0[j], r1[j], r1[i]]
            if len({id(q) for q in quad}) < 3:
                continue
            quad = [q for k_, q in enumerate(quad) if k_ == 0 or quad[k_] is not quad[k_ - 1]] if len({id(q) for q in quad}) < 4 else quad
            try:
                f = bm.faces.new(quad)
            except ValueError:
                continue
            us, vv = [i, i + 1, i + 1, i], [v0, v0, v1, v1]
            for loop, u_, v_ in zip(f.loops, us, vv):
                loop[uvl].uv = (u_ / NP * 2 * math.pi * urad / tile_cm, v_ / tile_cm)


def _hw_finish(spec, bm, z_top, cx, cy, a, b, kind, thick, offset, tilt_deg):
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bm.faces.ensure_lookup_table()
    top_f = max(bm.faces, key=lambda f_: f_.calc_center_median().z)
    if top_f.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    obj = make_object(spec["id"], bm)
    bm.free()
    if thick > 0:
        mod = obj.modifiers.new("Solidify", "SOLIDIFY")
        mod.thickness = thick
        mod.offset = offset
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    tilt = math.radians(tilt_deg)
    if abs(tilt) > 1e-6:
        bm2 = bmesh.new()
        bm2.from_mesh(obj.data)
        pivot = Vector((cx, cy, z_top))
        rot = __import__("mathutils").Matrix.Rotation(tilt, 4, "X")
        for v in bm2.verts:
            v.co = pivot + rot @ (v.co - pivot)
        bm2.to_mesh(obj.data)
        bm2.free()
    return obj, {"zTop": z_top, "ellipseCm": [a * 100, b * 100], "kind": kind}


def _hw_grenadier(spec, co, lm, tile_cm):
    """The grenadier's bearskin cap (uniforms-and-clothing.md section 3.3: black bearskin, 12 in high not counting the fur, silver-plated
    front plate on a black ground [18]). A tall fur cylinder that flares toward the top, front taller than the back; part "plate" is a
    separate shell on the front face of it (the grenade and the regiment number are not modelled)."""
    pr, head, z_top = _hw_head(spec, co, lm)
    NP = int(pr.get("around", 40))
    H = float(pr.get("heightM", 0.27))
    flare = float(pr.get("flare", 1.14))
    z0 = z_top - float(pr.get("lineBelowTopM", 0.07))
    cx, cy, a, b = _hw_ellipse(head, z0, float(pr.get("clearanceM", 0.012)))
    state.log(f"  head: top z {z_top:.3f}, cap line z {z0:.3f}, ellipse {a * 100:.1f} x {b * 100:.1f} cm")
    phis = [2 * math.pi * i / NP for i in range(NP)]
    pos = lambda ph, ra, rb: (cx + ra * math.sin(ph), cy - rb * math.cos(ph))  # noqa: E731
    zb = lambda ph: z0 + H * (0.90 + 0.10 * math.cos(ph))  # noqa: E731  the fur's top edge: front taller than the back
    zc = z0 + H * 0.93
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")
    rings, vs = [], []

    def add(points, v):
        rings.append([bm.verts.new(p) for p in points])
        vs.append(v)

    add([(cx, cy, zc)] * NP, 0.0)
    for f_ in (0.35, 0.70, 0.95):
        add([(*pos(ph, a * flare * f_, b * flare * f_), zc + (zb(ph) - zc) * f_ * f_) for ph in phis], 2.0 + f_ * 6)
    nk = int(pr.get("sideRings", 7))
    for k in range(nk):
        t = k / (nk - 1)
        s = 1.0 + (flare - 1.0) * (1.0 - t) ** 0.8
        add([(*pos(ph, a * s, b * s), zb(ph) - (zb(ph) - z0) * t) for ph in phis], 8.0 + t * H * 100)
    _hw_quads(bm, rings, vs, NP, a * 100.0, tile_cm)
    part = pr.get("part", "body")
    if part == "plate":
        lo, hi = float(pr.get("plateFromBase", 0.20)), float(pr.get("plateToBase", 0.86))
        half = float(pr.get("plateHalfWidthRad", 0.60))
        drop = []
        for f in bm.faces:
            c = f.calc_center_median()
            ph = math.atan2(c.x - cx, -(c.y - cy))
            t = (c.z - z0) / H
            if not (abs(ph) <= half and lo <= t <= hi):
                drop.append(f)
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
        return _hw_finish(spec, bm, z_top, cx, cy, a, b, "grenadier_cap", float(pr.get("plateThicknessM", 0.006)), 1.0, float(pr.get("tiltForwardDeg", -3.0)))
    return _hw_finish(spec, bm, z_top, cx, cy, a, b, "grenadier_cap", float(pr.get("thicknessM", 0.0)), -1.0, float(pr.get("tiltForwardDeg", -3.0)))


def _hw_dragoon(spec, co, lm, tile_cm):
    """The Legion dragoon's helmet (Tarleton's helmet is well known, G; check, docs/research/people.md): a black leather skull with a peak at
    the front and a turban band bulging at the base. Part "crest" is the fur crest, a comb along the top from the front to the back with
    the tail hanging down the nape. The badge and front plate are not modelled."""
    pr, head, z_top = _hw_head(spec, co, lm)
    NP = int(pr.get("around", 36))
    hc = float(pr.get("heightM", 0.15))
    z0 = z_top - float(pr.get("lineBelowTopM", 0.085))
    cx, cy, a, b = _hw_ellipse(head, z0, float(pr.get("clearanceM", 0.012)))
    state.log(f"  head: top z {z_top:.3f}, helmet line z {z0:.3f}, ellipse {a * 100:.1f} x {b * 100:.1f} cm")
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    part = pr.get("part", "body")
    if part == "crest":
        ch = float(pr.get("crestM", 0.075))
        ns = int(pr.get("crestSteps", 14))
        top, bot = [], []
        for i in range(ns + 1):
            t = i / ns
            yy = cy - b * 1.05 * math.cos(math.pi * (0.08 + 0.84 * t))
            skull = z0 + hc * (1.0 - 0.52 * (2 * t - 1) ** 2)
            drop = 0.045 * max(0.0, (t - 0.82) / 0.18) ** 2  # the tail hangs down the back
            h = ch * (math.sin(math.pi * min(1.0, t * 1.05)) ** 0.55) + 0.004
            top.append(bm.verts.new((cx, yy, skull + h - drop)))
            bot.append(bm.verts.new((cx, yy, skull - 0.012 - drop * 0.4)))
        for i in range(ns):
            f = bm.faces.new([bot[i], bot[i + 1], top[i + 1], top[i]])
            for loop, uv_ in zip(f.loops, [(i * 0.05, 0.0), ((i + 1) * 0.05, 0.0), ((i + 1) * 0.05, 0.3), (i * 0.05, 0.3)]):
                loop[uvl].uv = uv_
        # a ribbon: solidify it into a comb (thickness is the comb's width, centred on the ribbon)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
        obj = make_object(spec["id"], bm)
        bm.free()
        mod = obj.modifiers.new("Solidify", "SOLIDIFY")
        mod.thickness = float(pr.get("crestWidthM", 0.018))
        mod.offset = 0.0
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        return obj, {"zTop": z_top, "ellipseCm": [a * 100, b * 100], "kind": "dragoon_helmet"}
    phis = [2 * math.pi * i / NP for i in range(NP)]
    pos = lambda ph, ra, rb: (cx + ra * math.sin(ph), cy - rb * math.cos(ph))  # noqa: E731
    rings, vs = [], []

    def add(points, v):
        rings.append([bm.verts.new(p) for p in points])
        vs.append(v)

    add([(cx, cy, z0 + hc)] * NP, 0.0)
    for f_, hh in ((0.30, 0.98), (0.62, 0.92), (0.84, 0.80), (0.96, 0.62), (1.0, 0.42)):
        add([(*pos(ph, a * f_ * 1.03, b * f_ * 1.03), z0 + hc * hh) for ph in phis], 1.0 + f_ * 4)
    turban = float(pr.get("turbanM", 0.010))
    for k in range(1, 6):
        t = k / 5.0
        bump = turban * math.sin(min(1.0, t * 1.15) * math.pi * 0.85)
        add([(*pos(ph, a * 1.03 + bump, b * 1.03 + bump), z0 + hc * 0.42 * (1 - t)) for ph in phis], 5.0 + t * 5)
    for k in range(1, 5):
        rho = k / 4.0
        pts = []
        for ph in phis:
            front = max(0.0, math.cos(ph)) if (ph < math.pi / 2 or ph > 3 * math.pi / 2) else 0.0
            ext = float(pr.get("peakM", 0.06)) * front ** 1.5 * rho
            pts.append((*pos(ph, a * 1.03 + turban + ext, b * 1.03 + turban + ext), z0 - 0.010 * rho * front))
        add(pts, 10.0 + rho * 5)
    _hw_quads(bm, rings, vs, NP, a * 100.0, tile_cm)
    return _hw_finish(spec, bm, z_top, cx, cy, a, b, "dragoon_helmet", float(pr.get("thicknessM", 0.0)), -1.0, float(pr.get("tiltForwardDeg", 2.0)))


def build_procedural(spec, co, lm, tile_cm, basemesh=None, bp=None, body_bvh=None):
    kind = spec["procedural"]["kind"]
    if kind == "grenadier_cap":
        return _hw_grenadier(spec, co, lm, tile_cm)
    if kind == "dragoon_helmet":
        return _hw_dragoon(spec, co, lm, tile_cm)
    return _build_procedural_25(spec, co, lm, tile_cm)
