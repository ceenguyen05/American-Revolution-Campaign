# femalegen.py: procedural women's garments (ART-08, docs/research/uniforms-and-clothing.md section 4).
#
# This file is not imported. 26_female_build.py splices its text into 25_coat_build.py (before render_preview) and
# runs the result, so these functions see 25's globals (bpy, bmesh, np, math, Vector, BVHTree, G, state, make_object)
# and replace build_procedural with one that knows the new kinds and falls back to 25's own for the rest.
#
# Kinds (spec.procedural.kind), all in Blender world coordinates, front = -Y, up = +Z, wearer's left = +X:
#   skirt       a petticoat or gown skirt lofted round the pelvis: waist ring to hem ring, flare from the hip, pleats,
#               never inside the body. mode "open" leaves a front opening of +-deg (an open-front gown), mode "only" keeps
#               just a front sector of +-deg (an apron), layerOffsetM stacks one skirt over another.
#   body_region a close-fitting garment cut from the body surface (bodice, shift, fichu): torso faces between a waist line
#               and a neckline, plus sleeves to a point on the forearm, offset along the normals.
#   lappet_cap  a linen cap: shallow dome on the skull, a gathered frill at the front.
#
# 25's `main` passes basemesh, bp (bone head/tail points) and body_bvh as keywords.

_BODY_N = 13380


def _fg_outer(bvh, cx, cy, z, phi, maxd, cap=0.27):
    """Furthest body surface along the ray from the axis at height z, angle phi (0 = front, + toward +X) within maxd."""
    d = Vector((math.sin(phi), -math.cos(phi), 0.0))
    o = Vector((cx, cy, z))
    pos, r = o, 0.0
    for _ in range(6):
        loc, _n, _i, _d = bvh.ray_cast(pos, d, maxd)
        if loc is None:
            break
        h = (loc - o).dot(d)
        if h > cap:
            break  # the A-pose hands and forearms lie beyond the pelvis; they must not flare a skirt
        r = max(r, h)
        pos = loc + d * 0.002
    return r


def _fg_blur_ring(vals, iters=2):
    v = np.asarray(vals, dtype=np.float64)
    for _ in range(iters):
        v = 0.25 * np.roll(v, 1) + 0.5 * v + 0.25 * np.roll(v, -1)
    return v


def _fg_smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _fg_skirt(spec, co, lm, tile_cm, body_bvh):
    pr = spec["procedural"]
    hem_z = float(pr["hemZ"])
    top_z = lm["waistZ"] + float(pr.get("topFromWaist", 0.02))
    hip_z = lm["hipZ"] - float(pr.get("flareFromBelowHipM", 0.06))
    layer = float(pr.get("layerOffsetM", 0.0))
    clear = float(pr.get("clearanceM", 0.012))
    ha, hb = (float(x) for x in pr["hemRadiusM"])
    rings = int(pr.get("rings", 22))
    around = int(pr.get("around", 64))
    pleats = int(pr.get("pleats", 18))
    amp = float(pr.get("pleatAmp", 0.045))
    flare_pow = float(pr.get("flarePow", 1.3))
    maxd = float(pr.get("maxRayM", 0.30))
    sector = pr.get("sector") or {"mode": "closed", "deg": 0}
    slab = co[:_BODY_N][(np.abs(co[:_BODY_N, 2] - lm["hipZ"]) < 0.03)]
    cx, cy = 0.0, 0.5 * (slab[:, 1].min() + slab[:, 1].max())
    mode, sdeg = sector["mode"], float(sector["deg"])
    if mode == "closed":
        phis = [2 * math.pi * i / around for i in range(around)]
    elif mode == "open":
        lo, hi = math.radians(sdeg), 2 * math.pi - math.radians(sdeg)
        phis = [lo + (hi - lo) * i / (around - 1) for i in range(around)]
    else:  # only
        half = math.radians(sdeg)
        phis = [-half + 2 * half * i / (around - 1) for i in range(around)]
    full = mode == "closed"
    nphi = len(phis)
    # polar radius of the hem ellipse at each angle
    rh = np.array([1.0 / math.sqrt((math.sin(p) / ha) ** 2 + (math.cos(p) / hb) ** 2) for p in phis]) + layer
    hip_r = np.array([_fg_outer(body_bvh, cx, cy, hip_z, p, maxd) for p in phis]) + clear + layer + float(pr.get("hipEaseM", 0.025))
    hip_r = _fg_blur_ring(hip_r, 3) if full else hip_r
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    ring_verts, ring_v = [], []
    for k in range(rings):
        t = k / (rings - 1)
        z = top_z + (hem_z - top_z) * t
        body_r = np.array([_fg_outer(body_bvh, cx, cy, z, p, maxd) for p in phis]) + clear + layer
        s = max(0.0, (hip_z - z) / max(hip_z - hem_z, 1e-6))
        if z >= hip_z:
            # waist to hip: the body's own radius plus an ease that grows toward the hip (a gathered, pleated waist)
            u = _fg_smooth(0.0, 1.0, (top_z - z) / max(top_z - hip_z, 1e-6))
            flare = body_r + float(pr.get("hipEaseM", 0.025)) * u
        else:
            flare = hip_r + (rh - hip_r) * (s ** flare_pow)
        r = np.maximum(body_r, flare)
        if full:
            r = _fg_blur_ring(r, 2)
        pf = 1.0 + amp * _fg_smooth(0.0, 1.0, s) * np.sin(pleats * np.array(phis) + 0.6 * math.sin(3 * z))
        r = np.maximum(r * pf, body_r)
        pts = [(cx + r[i] * math.sin(phis[i]), cy - r[i] * math.cos(phis[i]), z) for i in range(nphi)]
        ring_verts.append([bm.verts.new(p_) for p_ in pts])
        ring_v.append(z * 100.0)
    ravg = float(np.mean(rh)) * 0.6
    for r0, r1, v0, v1 in zip(ring_verts[:-1], ring_verts[1:], ring_v[:-1], ring_v[1:]):
        for i in range(nphi if full else nphi - 1):
            j = (i + 1) % nphi
            f = bm.faces.new([r0[i], r0[j], r1[j], r1[i]])
            us = [i, i + 1, i + 1, i]
            vs = [v0, v0, v1, v1]
            for loop, u_, v_ in zip(f.loops, us, vs):
                loop[uvl].uv = (phis[min(u_, nphi - 1)] * ravg * 100.0 / tile_cm, v_ / tile_cm)
    bm.verts.ensure_lookup_table()
    obj = make_object(spec["id"], bm)
    bm.free()
    return obj, {"kind": "skirt", "topZ": top_z, "hemZ": hem_z, "mode": mode}


def _fg_region(spec, co, lm, tile_cm, basemesh, bp):
    pr = spec["procedural"]
    off = float(pr.get("offsetMm", 5.0)) / 1000.0
    z_min = G.station_value(pr["zMin"], lm)
    neck = pr.get("neckline", {})
    neck_z = G.station_value(neck.get("z", ["neckZ", -0.015]), lm)
    depth, half_w = float(neck.get("frontDepthM", 0.0)), float(neck.get("halfWidthM", 0.1))
    back_drop = float(neck.get("backDropM", 0.0))
    ext = pr.get("sleeveToElbowPlusM")
    fichu = pr.get("fichu")
    names = {g.index: g.name.replace("mixamorig:", "") for g in basemesh.vertex_groups}
    nv = _BODY_N
    arm_w = np.zeros((2, nv))
    torso_w = np.zeros(nv)
    neck_w = np.zeros(nv)
    torso_names = {"Spine", "Spine1", "Spine2", "LeftShoulder", "RightShoulder", "Hips"}
    for v in basemesh.data.vertices[:nv]:
        for g in v.groups:
            n = names.get(g.group, "")
            if n.startswith("LeftArm") or n.startswith("LeftForeArm") or n.startswith("LeftHand"):
                arm_w[0, v.index] += g.weight
            elif n.startswith("RightArm") or n.startswith("RightForeArm") or n.startswith("RightHand"):
                arm_w[1, v.index] += g.weight
            elif n in torso_names:
                torso_w[v.index] += g.weight
            elif n == "Neck" or n == "Head":
                neck_w[v.index] += g.weight
    state.log(f"  region weights: arm L/R max {arm_w[0].max():.2f}/{arm_w[1].max():.2f}, torso max {torso_w.max():.2f} "
              f"({int((torso_w > 0.5).sum())} verts over 0.5), neck/head {int((neck_w > 0.5).sum())} verts; groups {len(names)}")
    polys = [tuple(p.vertices) for p in basemesh.data.polygons if all(i < nv for i in p.vertices)]
    bm = bmesh.new()
    for i in range(nv):
        bm.verts.new(co[i])
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    for p in polys:
        try:
            bm.faces.new([bm.verts[i] for i in p])
        except ValueError:
            pass
    bm.normal_update()
    segs = {}
    for side, s in (("Left", 0), ("Right", 1)):
        sh, el, wr = bp[f"{side}Arm"][0], bp[f"{side}ForeArm"][0], bp[f"{side}Hand"][0]
        segs[s] = (sh, el, wr)
    keep = []
    cy = float(co[:nv][np.abs(co[:nv, 2] - lm["chestZ"]) < 0.02][:, 1].mean())
    for f in bm.faces:
        ids = [v.index for v in f.verts]
        c = np.array(f.calc_center_median())
        a = [arm_w[s][ids].mean() for s in (0, 1)]
        side = int(np.argmax(a))
        if a[side] >= 0.35:
            if ext is None:
                continue
            sh, el, wr = segs[side]
            u1, u2 = el - sh, wr - el
            if np.dot(c - el, u1 / np.linalg.norm(u1)) < 0:  # upper arm: along the shoulder to elbow segment
                keep.append(f)
            else:
                t = float(np.dot(c - el, u2 / np.linalg.norm(u2)))
                if t <= float(ext):
                    keep.append(f)
            continue
        if neck_w[ids].mean() > 0.5 or torso_w[ids].mean() < 0.3:
            continue
        if c[2] < z_min or c[2] > neck_z:
            continue
        x, y = c[0], c[1]
        if fichu:
            ap = G.station_value(fichu["apexZ"], lm)
            slope = float(fichu.get("slope", 1.4))
            if y < cy - 0.01 and c[2] < ap + abs(x) * slope:
                continue
            if y >= cy - 0.01 and c[2] < G.station_value(fichu["backZMin"], lm):
                continue
        elif y < cy - 0.01 and depth > 0 and abs(x) < half_w:
            zt = neck_z - depth * (1.0 - (x / half_w) ** 2) ** 0.7
            if c[2] > zt:
                continue
        elif y >= cy - 0.01 and back_drop > 0 and abs(x) < half_w and c[2] > neck_z - back_drop:
            continue
        keep.append(f)
    state.log(f"  region: {len(bm.faces)} body faces, {len(keep)} selected (z {z_min:.3f} to {neck_z:.3f})")
    keep_set = set(keep)
    rest = [f for f in bm.faces if f not in keep_set]
    bmesh.ops.delete(bm, geom=rest, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    # keep the largest connected piece (an armpit hole or a stray face would leave islands)
    seen, comps = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        stack, comp = [f], []
        seen.add(f)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for e in cur.edges:
                for nf in e.link_faces:
                    if nf not in seen:
                        seen.add(nf)
                        stack.append(nf)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    drop = [f for comp in comps[1:] for f in comp]
    if drop:
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.normal_update()
    for v in bm.verts:
        v.co = v.co + v.normal * off
    # a straight lower edge: cut the (jagged, face-level) selection with the z plane
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0.0, 0.0, z_min), plane_no=(0.0, 0.0, 1.0), clear_inner=True, dist=1e-5)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    # triplanar-ish UVs (dominant normal axis), in tile units
    uvl = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda k: abs(n[k]))
        for loop in f.loops:
            p = loop.vert.co
            u, v = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[ax]
            loop[uvl].uv = (u * 100.0 / tile_cm, v * 100.0 / tile_cm)
    obj = make_object(spec["id"], bm)
    n_faces = len(bm.faces)
    bm.free()
    return obj, {"kind": "body_region", "faces": n_faces, "zMin": z_min, "neckZ": neck_z}


def _fg_cap(spec, co, lm, tile_cm):
    pr = spec["procedural"]
    head = co[:_BODY_N]
    head = head[head[:, 2] > lm["neckZ"] + 0.03]
    z_top = float(head[:, 2].max())
    z0 = z_top - float(pr.get("lineBelowTopM", 0.075))
    slab = head[(head[:, 2] > z0 - 0.02) & (head[:, 2] < z0 + 0.02)]
    cx, cy = 0.5 * (slab[:, 0].min() + slab[:, 0].max()), 0.5 * (slab[:, 1].min() + slab[:, 1].max())
    a = 0.5 * (slab[:, 0].max() - slab[:, 0].min()) + float(pr.get("clearanceM", 0.012))
    b = 0.5 * (slab[:, 1].max() - slab[:, 1].min()) + float(pr.get("clearanceM", 0.012))
    NP = int(pr.get("around", 40))
    hc = float(pr.get("heightM", 0.085))
    frill = float(pr.get("frillM", 0.03))
    state.log(f"  head: top z {z_top:.3f}, cap line z {z0:.3f}, ellipse {a * 100:.1f} x {b * 100:.1f} cm")
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    phis = [2 * math.pi * i / NP for i in range(NP)]
    pos = lambda ph, ra, rb: (cx + ra * math.sin(ph), cy - rb * math.cos(ph))  # noqa: E731
    rings, vs = [], []

    def add(points, v):
        rings.append([bm.verts.new(p) for p in points])
        vs.append(v)

    add([(cx, cy, z0 + hc)] * NP, 0.0)
    for f_, hh in ((0.35, 0.98), (0.65, 0.9), (0.85, 0.76), (0.96, 0.55), (1.0, 0.32)):
        add([(*pos(ph, a * f_ * 1.03, b * f_ * 1.03), z0 + hc * hh) for ph in phis], 1.0 + f_ * 4)
    for k in range(1, 4):
        t = k / 3.0
        add([(*pos(ph, a * 1.03, b * 1.03), z0 + hc * 0.32 * (1 - t)) for ph in phis], 5.0 + t * 3)
    # frill: a gathered border that stands out at the front and sides, short at the nape
    for k in range(1, 4):
        rho = k / 3.0
        pts = []
        for i, ph in enumerate(phis):
            front = 0.35 + 0.65 * max(0.0, math.cos(ph)) ** 1.2
            wave = 0.006 * math.sin(14 * ph) * rho
            ext = frill * front * rho
            pts.append((*pos(ph, a * 1.03 + ext, b * 1.03 + ext), z0 - 0.004 * rho - 0.01 * rho * (1 - front) + wave))
        add(pts, 8.0 + rho * 4)
    bm.verts.ensure_lookup_table()
    urad = a * 100.0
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
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bm.faces.ensure_lookup_table()
    top_f = max(bm.faces, key=lambda f_: f_.calc_center_median().z)
    if top_f.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    obj = make_object(spec["id"], bm)
    bm.free()
    tilt = math.radians(float(pr.get("tiltForwardDeg", 3.0)))
    if abs(tilt) > 1e-6:
        bm2 = bmesh.new()
        bm2.from_mesh(obj.data)
        pivot = Vector((cx, cy, z_top))
        rot = __import__("mathutils").Matrix.Rotation(tilt, 4, "X")
        for v in bm2.verts:
            v.co = pivot + rot @ (v.co - pivot)
        bm2.to_mesh(obj.data)
        bm2.free()
    return obj, {"zTop": z_top, "ellipseCm": [a * 100, b * 100], "kind": "lappet_cap"}


def build_procedural(spec, co, lm, tile_cm, basemesh=None, bp=None, body_bvh=None):
    kind = spec["procedural"]["kind"]
    if kind == "skirt":
        return _fg_skirt(spec, co, lm, tile_cm, body_bvh)
    if kind == "body_region":
        return _fg_region(spec, co, lm, tile_cm, basemesh, bp)
    if kind == "lappet_cap":
        return _fg_cap(spec, co, lm, tile_cm)
    return _build_procedural_25(spec, co, lm, tile_cm)
