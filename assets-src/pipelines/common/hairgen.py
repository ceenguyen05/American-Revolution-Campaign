"""hairgen.py: procedural 1775 hair for the pool heads (ART-15). Own work, no third-party data.

Runs inside Blender (bpy, bmesh, mathutils, numpy). Used by 58_hair_build.py.

A style is a data record in specs/hair/styles.json. build_style() returns one dict per LOD with flat arrays
(positions, normals, uvs, colors, joints, weights, indices, parts) that 79_hair_attach.mjs turns into glTF.

Method
- skull(): BVH of the head's own LOD0 body mesh (evaluated, so the head variant's shape is in).
- shell(): a grid over (theta, phi) around the head centre, rows from the crown ring down to the style's hairline
  (per column), every vertex ray-cast onto the skull, then pushed out along the grid normal by the thickness profile
  (crown / front / side / back keys, a soft rim, low-frequency noise, optional coily bump). The rim row fades its
  vertex alpha so the strand texture's alpha cut breaks the edge up.
- UV: polar coordinates around the tie pole (a point on the neck behind the nape): v runs along a strand from the
  forehead to the tie, u around the pole, so every strand converges on the queue like combed-back clubbed hair.
- queue(): a tapered flattened tube along the back profile of the coat and waistcoat, root at the nape; a ribbon band
  (vertex colour near black) and an optional fold ("club") or an upward plait.
- rolls(): one sausage curl above each ear (British clubbed hair).
- weights: shell and rolls on Head; the queue by height Head -> Neck -> Spine2.
"""

import math

import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

DEG = math.pi / 180.0


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smoothstep(a, b, x):
    if a == b:
        return 1.0 if x >= b else 0.0
    t = clamp((x - a) / (b - a))
    return t * t * (3.0 - 2.0 * t)


def fold_theta(th):
    """Fold any azimuth in degrees to 0..180 (the styles are symmetric)."""
    return abs(((th + 180.0) % 360.0) - 180.0)


def hairline_phi(style, th, recede=0.0):
    keys = style["hairline"]
    xs = [k[0] for k in keys]
    ys = [k[1] for k in keys]
    a = fold_theta(th)
    phi = float(np.interp(a, xs, ys))
    if recede:
        # Receding temples: a larger lift at the temples (|theta| about 40) than at the centre.
        phi += recede * (0.85 * smoothstep(85, 50, a) + 0.35 * math.exp(-((a - 42.0) / 14.0) ** 2))
    return phi


def hash3(ix, iy, seed):
    h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h ^= h >> 16
    return (h % 100000) / 100000.0


def vnoise(x, y, seed):
    """Smooth value noise, 0..1, periodic in x with period 64."""
    x0, y0 = math.floor(x), math.floor(y)
    fx, fy = x - x0, y - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    ix0, iy0 = x0 % 64, y0
    ix1 = (ix0 + 1) % 64
    a, b = hash3(ix0, iy0, seed), hash3(ix1, iy0, seed)
    c, d = hash3(ix0, iy0 + 1, seed), hash3(ix1, iy0 + 1, seed)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def direction(th, ph):
    t, p = th * DEG, ph * DEG
    return Vector((math.sin(t) * math.cos(p), -math.cos(t) * math.cos(p), math.sin(p)))


class Skull:
    def __init__(self, cid, center, dz=0.0):
        # dz: the head sits dz metres from where the style constants expect it (hero_m); the skull is moved by -dz here and
        # the finished hair by +dz (58_hair_build). Women are about 14 cm lower than hero_m (ART-08).
        obj = bpy.data.objects[f"{cid}_LOD0_body"]
        dg = bpy.context.evaluated_depsgraph_get()
        ev = obj.evaluated_get(dg)
        me = ev.to_mesh()
        verts = [obj.matrix_world @ v.co - Vector((0.0, 0.0, dz)) for v in me.vertices]
        polys = [tuple(p.vertices) for p in me.polygons]
        self.tree = BVHTree.FromPolygons(verts, polys)
        self.center = Vector(center)
        ev.to_mesh_clear()

    def hit(self, th, ph):
        d = direction(th, ph)
        loc, nor, idx, dist = self.tree.ray_cast(self.center, d, 0.5)
        if loc is None:
            return self.center + d * 0.1
        return loc


def grid_normals(P):
    """Outward vertex normals of an (R+1, C, 3) grid periodic in C, row 0 = crown ring."""
    R1, C, _ = P.shape
    dc = np.roll(P, -1, axis=1) - np.roll(P, 1, axis=1)
    dr = np.zeros_like(P)
    dr[1:-1] = P[2:] - P[:-2]
    dr[0] = P[1] - P[0]
    dr[-1] = P[-1] - P[-2]
    n = np.cross(dc, dr)
    ln = np.linalg.norm(n, axis=2, keepdims=True)
    n = n / np.maximum(ln, 1e-9)
    return n


def style_thickness(style, th, ph):
    """Thickness (m) at azimuth th, elevation ph before rim, lift and noise."""
    t = style["thickness"]
    a = fold_theta(th)
    front = smoothstep(60, 20, a)
    back = smoothstep(95, 140, a)
    side = 1.0 - front - back
    side = max(0.0, side)
    base = t["front"] * front + t["side"] * side + t["back"] * back
    # Crown: the thin cap on top, blending to the zone value lower down.
    crown_w = smoothstep(35, 75, ph)
    return t["crown"] * crown_w + base * (1.0 - crown_w)


def build_shell(skull, style, lod, head, seed):
    cfg = style["_lod"]
    C, R = cfg["cols"], cfg["rows"]
    recede = head.get("recede", 0.0)
    P0 = np.zeros((R + 1, C, 3))
    S = np.zeros((R + 1, C))  # row fraction 0 (crown) .. 1 (rim)
    TH = np.zeros(C)
    PH = np.zeros((R + 1, C))
    for c in range(C):
        th = -180.0 + 360.0 * c / C
        TH[c] = th
        low = hairline_phi(style, th, recede) + (vnoise(th / 7.0 + 20.0, 3.0, seed + 9) - 0.5) * 4.0
        for r in range(R + 1):
            f = r / R
            ph = 84.0 - (84.0 - low) * f
            PH[r, c] = ph
            S[r, c] = f
            P0[r, c] = np.array(skull.hit(th, ph))
    n0 = grid_normals(P0)
    # Orient to the radial direction.
    ctr = np.array(skull.center)
    rad = P0 - ctr
    flip = (np.sum(n0 * rad, axis=2) < 0)
    n0[flip] *= -1
    thick = np.zeros((R + 1, C))
    for c in range(C):
        for r in range(R + 1):
            th, ph, f = TH[c], PH[r, c], S[r, c]
            t = style_thickness(style, th, ph)
            t += style.get("lift", 0.0) * smoothstep(12, 40, ph) * smoothstep(55, 15, fold_theta(th)) * (1.0 - smoothstep(0.55, 1.0, f) * 0.3)
            nz = vnoise(th / 10.0 + 8.0, ph / 10.0 + 8.0, seed) - 0.5
            nz2 = vnoise(th / 4.0 + 3.0, ph / 4.0 + 5.0, seed + 5) - 0.5
            t *= 1.0 + style["noise"] * (nz * 1.0 + nz2 * 0.5)
            # rim: thin out the last rows
            t *= 1.0 - 0.8 * smoothstep(0.80, 1.0, f)
            if "bump" in style:
                b = vnoise(th * 1.9, ph * 1.9, seed + 11) - 0.5
                t += style["bump"] * b * 2.0 * (1.0 - smoothstep(0.85, 1.0, f))
            thick[r, c] = max(t, 0.0012)
    P = P0 + n0 * thick[..., None]
    nrm = grid_normals(P)
    flip = (np.sum(nrm * (P - ctr), axis=2) < 0)
    nrm[flip] *= -1

    # Vertex attributes.
    alpha = np.ones((R + 1, C))
    ao = np.ones((R + 1, C))
    thin = head.get("thin", 0.0)
    for c in range(C):
        for r in range(R + 1):
            f = S[r, c]
            alpha[r, c] = 1.0 - 0.9 * smoothstep(0.62, 1.0, f)
            ph = PH[r, c]
            if thin:
                crown = smoothstep(50, 85, ph)
                alpha[r, c] *= 1.0 - thin * crown * (0.55 + 0.45 * vnoise(TH[c] / 6.0 + 2.0, ph / 6.0, seed + 3))
            ao[r, c] = (1.0 - 0.38 * smoothstep(0.5, 1.0, f)) * (0.82 + 0.18 * smoothstep(-30, 50, ph))
    return {"P": P, "N": nrm, "S": S, "TH": TH, "PH": PH, "alpha": alpha, "ao": ao, "C": C, "R": R, "P0": P0}


def uv_polar(P, pole_dir, repeats_u, along_deg, ctr):
    """UV per point: v along the strand (angle from the pole), u around the pole."""
    pole = np.array(pole_dir)
    pole /= np.linalg.norm(pole)
    up = np.array([0.0, 0.0, 1.0])
    e1 = up - pole * np.dot(up, pole)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(pole, e1)
    w = P - ctr
    w /= np.linalg.norm(w, axis=-1, keepdims=True)
    a = np.arccos(np.clip(np.sum(w * pole, axis=-1), -1, 1))
    wp = w - np.sum(w * pole, axis=-1, keepdims=True) * pole
    beta = np.arctan2(np.sum(wp * e2, axis=-1), np.sum(wp * e1, axis=-1))
    u = beta / (2 * math.pi) * repeats_u
    v = (a / DEG) / along_deg
    return u, v


def unwrap_seam(verts, nrms, idx, u, v, period):
    """The polar u wraps by 'period' at the seam; a triangle across it would sample the whole tile at once (a flat,
    blurred patch). Copy the low-side vertices with u + period for those triangles. Returns the new arrays and, per
    vertex, the index of the vertex it was copied from."""
    verts, nrms = list(verts), list(nrms)
    u, v = list(u), list(v)
    src = list(range(len(verts)))
    cache = {}
    out = []
    for t in idx:
        us = [u[i] for i in t]
        if max(us) - min(us) > period / 2.0:
            t = list(t)
            for k in range(3):
                if us[k] < max(us) - period / 2.0:
                    key = t[k]
                    if key not in cache:
                        cache[key] = len(verts)
                        verts.append(verts[key])
                        nrms.append(nrms[key])
                        u.append(u[key] + period)
                        v.append(v[key])
                        src.append(src[key])
                    t[k] = cache[key]
        out.append(tuple(t))
    return np.array(verts), np.array(nrms), np.array(out, dtype=np.int64), np.array(u), np.array(v), src


def shell_mesh(g):
    """Flat arrays (positions, normals, uv, alpha, ao, indices) from a shell grid."""
    R1, C = g["R"] + 1, g["C"]
    verts = g["P"].reshape(-1, 3)
    idx = []
    for r in range(g["R"]):
        for c in range(C):
            c2 = (c + 1) % C
            a, b = r * C + c, r * C + c2
            a2, b2 = (r + 1) * C + c, (r + 1) * C + c2
            # winding so the front face looks outward (checked below)
            idx.append((a, a2, b2))
            idx.append((a, b2, b))
    return verts, g["N"].reshape(-1, 3), np.array(idx, dtype=np.int64)


def orient(verts, nrm, idx):
    """Flip triangles whose geometric normal disagrees with the vertex normals."""
    out = []
    for t in idx:
        a, b, c = verts[t[0]], verts[t[1]], verts[t[2]]
        gn = np.cross(b - a, c - a)
        vn = nrm[t[0]] + nrm[t[1]] + nrm[t[2]]
        out.append((t[0], t[2], t[1]) if np.dot(gn, vn) < 0 else tuple(t))
    return np.array(out, dtype=np.int64)


def profile_y(prof, z):
    zs = [p[0] for p in prof][::-1]
    ys = [p[1] for p in prof][::-1]
    return float(np.interp(z, zs, ys))


def tube(path, radii, flat, sides, color_fn=None, kind_uv=(2.0, 20.0)):
    """Tube along `path` (list of Vector), per-point radius (rx, ry), returns (verts, normals, uv, tris, ring_t)."""
    n = len(path)
    verts, nrms, uvs, ts = [], [], [], []
    up_ref = Vector((1.0, 0.0, 0.0))
    for i, p in enumerate(path):
        t = i / (n - 1)
        if i == 0:
            d = path[1] - path[0]
        elif i == n - 1:
            d = path[-1] - path[-2]
        else:
            d = path[i + 1] - path[i - 1]
        d.normalize()
        side = d.cross(Vector((0, 1, 0)))
        if side.length < 1e-4:
            side = up_ref
        side.normalize()
        depth = side.cross(d)
        depth.normalize()
        rx, ry = radii[i]
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            ca, sa = math.cos(ang), math.sin(ang)
            off = side * (rx * ca) + depth * (ry * sa)
            verts.append(p + off)
            nn = side * (ca / max(rx, 1e-5)) + depth * (sa / max(ry, 1e-5))
            nn.normalize()
            nrms.append(nn)
            uvs.append((k / sides * kind_uv[0], t * kind_uv[1]))
            ts.append(t)
    tris = []
    for i in range(n - 1):
        for k in range(sides):
            k2 = (k + 1) % sides
            a, b = i * sides + k, i * sides + k2
            a2, b2 = (i + 1) * sides + k, (i + 1) * sides + k2
            tris.append((a, b, b2))
            tris.append((a, b2, a2))
    # end caps (fans)
    for end, ci in ((0, 0), (n - 1, n - 1)):
        c = len(verts)
        verts.append(path[ci])
        d = path[1] - path[0] if end == 0 else path[-1] - path[-2]
        d.normalize()
        nrms.append(-d if end == 0 else d)
        uvs.append((0.0, 0.0 if end == 0 else kind_uv[1]))
        ts.append(0.0 if end == 0 else 1.0)
        for k in range(sides):
            k2 = (k + 1) % sides
            a, b = ci * sides + k, ci * sides + k2
            tris.append((c, b, a) if end == 0 else (c, a, b))
    tris = [(t[0], t[2], t[1]) for t in tris]  # outward winding (checked against the normals in the glTF viewer)
    return verts, nrms, uvs, tris, ts


def build_queue(skull, style, lod_cfg, prof, seed):
    q = style.get("queue")
    if not q or lod_cfg["tubeSides"] == 0:
        return None
    rings = lod_cfg["tubeRings"]
    sides = lod_cfg["tubeSides"]
    L = q["length"]
    z0 = 1.628  # tie root inside the shell rim (the queue funnels out of the shell)
    r0, r1, r2 = q["radius"]
    flat = q["flat"]
    path, radii = [], []
    for i in range(rings):
        s = i / (rings - 1)
        if q.get("up"):
            # plait folded up the back of the head: z rises from the nape, hugging the skull
            z = z0 - 0.018 + s * L
            y = 0.049 + 0.003 * math.sin(s * math.pi)
        else:
            z = z0 - s * L
            r_here = r0 + (r1 - r0) * smoothstep(0, 0.4, s)
            if s > 0.4:
                r_here = r1 + (r2 - r1) * smoothstep(0.4, 1.0, s)
            y = profile_y(prof, z) + r_here * flat + 0.002
            if q["kind"] == "club":
                # a short folded club: the middle bulges (the tail folded under the tie)
                y += 0.004 * math.sin(s * math.pi)
        r = r0 + (r1 - r0) * smoothstep(0, 0.4, s) if s <= 0.4 else r1 + (r2 - r1) * smoothstep(0.4, 1.0, s)
        if not q.get("up"):
            r *= 1.0 + 1.3 * (1.0 - smoothstep(0.0, 0.25, s))
        if q["kind"] == "club":
            r *= 1.0 + 0.12 * math.sin(s * math.pi)
        path.append(Vector((0.0, y, z)))
        radii.append((r, r * flat))
    verts, nrms, uvs, tris, ts = tube(path, radii, flat, sides, kind_uv=(2.0, max(1.0, L / 0.05)))
    out = {"verts": verts, "nrms": nrms, "uvs": uvs, "tris": tris, "ts": ts, "path": path, "radii": radii}
    # Ribbon band.
    if q.get("ribbon"):
        a0, a1 = q["ribbonAt"]
        i0 = max(0, int(round(a0 * (rings - 1))))
        i1 = min(rings - 1, max(i0 + 1, int(round(a1 * (rings - 1)))))
        sub = path[i0 : i1 + 1]
        sr = [(radii[i][0] * 1.16, radii[i][1] * 1.16) for i in range(i0, i1 + 1)]
        bv, bn, bu, bt, bts = tube(sub, sr, flat, max(sides, 6), kind_uv=(1.0, 1.0))
        out["ribbon"] = {"verts": bv, "nrms": bn, "uvs": bu, "tris": bt}
    return out


def build_rolls(skull, style, lod_cfg, seed):
    n = style.get("rolls", 0)
    if not n or lod_cfg["rollSides"] == 0:
        return []
    sides, rings = lod_cfg["rollSides"], lod_cfg["rollRings"]
    rolls = []
    for sgn in (-1, 1):
        # a horizontal roll above the ear, following the skull from in front of the ear to behind it
        path, radii = [], []
        th0, th1 = 62.0, 126.0
        for i in range(rings):
            s = i / (rings - 1)
            th = sgn * (th0 + (th1 - th0) * s)
            ph = -2.0 + 1.5 * math.sin(s * math.pi)
            p = skull.hit(th, ph)
            d = (p - skull.center).normalized()
            rad = 0.0092 * (0.45 + 0.55 * math.sin(math.pi * (0.08 + 0.84 * s)) ** 0.7)
            path.append(p + d * (rad * 0.6))
            radii.append((rad, rad))
        v, nn, uv, tris, ts = tube(path, radii, 1.0, sides, kind_uv=(1.5, 1.0))
        rolls.append({"verts": v, "nrms": nn, "uvs": uv, "tris": tris})
    return rolls


def joint_weights(z, queue=False):
    """(joints, weights) for a vertex at height z: Head above the nape, Neck, then Spine2 down the back."""
    if not queue:
        return (0, 0, 0, 0), (1.0, 0.0, 0.0, 0.0)
    wh = smoothstep(1.52, 1.575, z)
    ws = 1.0 - smoothstep(1.40, 1.50, z)
    wn = max(0.0, 1.0 - wh - ws)
    s = wh + wn + ws
    return (0, 1, 2, 0), (wh / s, wn / s, ws / s, 0.0)


JOINTS = ["Head", "Neck", "Spine2"]


class Mesh:
    def __init__(self):
        self.P, self.N, self.UV, self.COL, self.J, self.W, self.I = [], [], [], [], [], [], []
        self.parts = []

    def add(self, name, verts, nrms, uvs, cols, joints, weights, tris):
        base = len(self.P)
        for v, n, uv, c, j, w in zip(verts, nrms, uvs, cols, joints, weights):
            self.P.append(tuple(v))
            self.N.append(tuple(n))
            self.UV.append(tuple(uv))
            self.COL.append(tuple(c))
            self.J.append(tuple(j))
            self.W.append(tuple(w))
        first = len(self.I)
        for t in tris:
            self.I.append((int(t[0]) + base, int(t[1]) + base, int(t[2]) + base))
        self.parts.append({"name": name, "verts": len(verts), "tris": len(tris), "first": first})


def build_lod(skull, style, lod, head, seed, prof):
    cfg = style["_lod"]
    m = Mesh()
    pole_phi_th = style["_pole"]
    pole_dir = np.array(direction(pole_phi_th[0], pole_phi_th[1]))
    ctr = np.array(skull.center)
    # Shell.
    g = build_shell(skull, style, lod, head, seed)
    verts, nrms, idx = shell_mesh(g)
    idx = orient(verts, nrms, idx)
    repeats_u = 14.0 if style["texture"] == "strands" else 22.0
    along = 30.0 if style["texture"] == "strands" else 18.0
    # Strands run from the crown down the head: u is the azimuth (seam at the back, unwrapped below), v the elevation. A
    # polar map around the tie point put its singularity on the shell and blurred a patch of it.
    u = np.array([g["TH"][k % g["C"]] / 360.0 * repeats_u for k in range(len(verts))])
    v = np.array([(90.0 - g["PH"][k // g["C"], k % g["C"]]) / along for k in range(len(verts))])
    verts, nrms, idx, u, v, seam_src = unwrap_seam(verts, nrms, idx, u, v, repeats_u)
    cols = []
    for k in range(len(verts)):
        r, c = divmod(seam_src[k], g["C"])
        a = g["alpha"][r, c]
        ao = g["ao"][r, c]
        cols.append((ao, ao, ao, a))
    m.add("shell", verts, nrms, list(zip(u, v)), cols, [(0, 0, 0, 0)] * len(verts), [(1, 0, 0, 0)] * len(verts), idx)
    # Crown cap: close the top ring with a fan.
    top = g["P"][0]
    cen = np.array(skull.hit(0.0, 90.0)) + np.array([0.0, 0.0, style["thickness"]["crown"] * 0.95])
    cap_c = len(m.P)
    cn = np.array([0.0, 0.0, 1.0])
    cu, cv = uv_polar(np.array([cen]), pole_dir, repeats_u, along, ctr)
    m.P.append(tuple(cen))
    m.N.append(tuple(cn))
    m.UV.append((float(cu[0]), float(cv[0])))
    m.COL.append((1.0, 1.0, 1.0, 1.0))
    m.J.append((0, 0, 0, 0))
    m.W.append((1, 0, 0, 0))
    for c in range(g["C"]):
        c2 = (c + 1) % g["C"]
        m.I.append((cap_c, c, c2))
    m.parts[-1]["verts"] += 1
    m.parts[-1]["tris"] += g["C"]
    # Queue, ribbon, rolls.
    ex = cfg["extras"]
    if ex:
        q = build_queue(skull, style, cfg, prof, seed)
        if q:
            qv = [np.array(v) for v in q["verts"]]
            qu = list(q["uvs"])
            cols = []
            js, ws = [], []
            for v3, t in zip(qv, q["ts"] + [0.0] * (len(qv) - len(q["ts"]))):
                z = v3[2]
                j, w = joint_weights(z, True)
                js.append(j)
                ws.append(w)
                ao = 0.55 + 0.4 * smoothstep(0.0, 0.5, t) if style["queue"]["kind"] != "plait" else 0.75
                cols.append((ao, ao, ao, 1.0))
            m.add("queue", qv, [np.array(n) for n in q["nrms"]], qu, cols, js, ws, q["tris"])
            if "ribbon" in q:
                rb = q["ribbon"]
                rv = [np.array(v) for v in rb["verts"]]
                js, ws = [], []
                for v3 in rv:
                    j, w = joint_weights(v3[2], True)
                    js.append(j)
                    ws.append(w)
                m.add("ribbon", rv, [np.array(n) for n in rb["nrms"]], rb["uvs"], [(0.025, 0.022, 0.02, 1.0)] * len(rv), js, ws, rb["tris"])
        for i, rl in enumerate(build_rolls(skull, style, cfg, seed)):
            rv = [np.array(v) for v in rl["verts"]]
            cols = [(0.92, 0.92, 0.92, 1.0)] * len(rv)
            m.add(f"roll{i}", rv, [np.array(n) for n in rl["nrms"]], rl["uvs"], cols, [(0, 0, 0, 0)] * len(rv), [(1, 0, 0, 0)] * len(rv), rl["tris"])
    return m


def build_style(skull, style_id, styles_doc, head, lods=(0, 1, 2, 3)):
    style = dict(styles_doc["styles"][style_id])
    style["_pole"] = styles_doc["poleTie"]
    prof = styles_doc["backProfile"]
    seed = int(head.get("seed", 1))
    out = []
    for lod in lods:
        style["_lod"] = styles_doc["lods"][lod]
        m = build_lod(skull, style, lod, head, seed, prof)
        out.append(m)
    return out
