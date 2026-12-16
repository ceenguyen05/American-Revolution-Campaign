"""ART-11 kit generators: houses (gable, saltbox, gambrel, hip), barns, stone walls, fences, bridge.
Every builder returns (MB, info) for one LOD; info carries anchors and colliders in Blender space (the build
script converts to glTF space). Specs: specs/env/assets.json."""
import math
import random

from mathutils import Matrix, Vector

from envgen import MB, mesh_solid, opening_unit, rock, wall_rect

DROP = 0.1  # walls stop this far below the roof's top surface line


def _mat(spec, key, default):
    return spec.get(key, default)


def _chain(spec):
    p = spec["profile"]
    D = spec["D"]
    k = p["kind"]
    if k == "gable":
        return [(-D / 2, p["zf"]), (p.get("ridgeY", 0.0), p["zr"]), (D / 2, p["zf"])]
    if k == "saltbox":
        return [(-D / 2, p["zf"]), (p["ridgeY"], p["zr"]), (D / 2, p["zrb"])]
    if k == "gambrel":
        kn = p["knee"]
        return [(-D / 2, p["zf"]), (-D / 2 + kn[0], p["zf"] + kn[1]), (p.get("ridgeY", 0.0), p["zr"]), (D / 2 - kn[0], p["zf"] + kn[1]), (D / 2, p["zf"])]
    raise ValueError(k)


def _zat(chain, y):
    for (y0, z0), (y1, z1) in zip(chain, chain[1:]):
        if y0 - 1e-6 <= y <= y1 + 1e-6:
            return z0 + (z1 - z0) * (y - y0) / max(1e-9, y1 - y0)
    return chain[-1][1]


def _openings(wspec, W, wall_h, storeys_default=None):
    """Opening list from a wall spec: `cols` (fractions of the width) x `storeys`, with `door` the column index
    that is a door on the ground storey, or `list` of explicit {t,u,w,h,z} (u = centre in metres)."""
    out = []
    if not wspec:
        return out
    for o in wspec.get("list", []):
        w, h, z = o["w"], o["h"], o.get("z", 0.0)
        out.append({"t": o.get("t", "win"), "u0": o["u"] - w / 2, "u1": o["u"] + w / 2, "v0": z, "v1": z + h, "sash": o.get("sash", wspec.get("sash", "6x6"))})
    for i, f in enumerate(wspec.get("cols", [])):
        for si, st in enumerate(wspec.get("storeys", [])):
            if wspec.get("door") == i and si == 0:
                w, h = wspec.get("doorW", 1.0), wspec.get("doorH", 2.05)
                out.append({"t": "door", "u0": f * W - w / 2, "u1": f * W + w / 2, "v0": 0.0, "v1": h, "sash": None})
            else:
                w, h = st.get("w", wspec.get("winW", 0.95)), st["h"]
                out.append({"t": "win", "u0": f * W - w / 2, "u1": f * W + w / 2, "v0": st["z"], "v1": st["z"] + h, "sash": st.get("sash", wspec.get("sash", "6x6"))})
    return [o for o in out if o["v1"] <= wall_h - 0.12 and o["u0"] > 0.15 and o["u1"] < W - 0.15]


def _wall(mb, name, P0, ud, vd, n, W_, H_, wspec, wall_mat, trim, lod, info, cut=True):
    ops = _openings(wspec, W_, H_)
    if lod >= 1 or not cut:
        cutlist = []
    else:
        cutlist = [(o["u0"], o["v0"], o["u1"], o["v1"]) for o in ops]
    wall_rect(mb, P0, ud, vd, n, W_, H_, cutlist, wall_mat)
    if lod >= 2:
        return
    for o in ops:
        kind = o["t"]
        door_mat = wspec.get("doorMat", "boards__door_green")
        opening_unit(mb, P0, ud, vd, n, o["u0"], o["v0"], o["u1"], o["v1"], kind, trim, sash=o["sash"] or "6x6", recess=wspec.get("recess", 0.14), cut=cut, door_mat=door_mat, lod=lod, shutter=wspec.get("shutters"))
        mid = (Vector(P0) + Vector(ud) * (o["u0"] + o["u1"]) / 2 + Vector(vd) * (o["v0"] + o["v1"]) / 2)
        info.setdefault("doors" if kind != "win" else "windows", []).append({"p": tuple(mid), "n": tuple(n), "w": o["u1"] - o["u0"], "h": o["v1"] - o["v0"]})


def _pediment(mb, P, ud, vd, n, w, hgt, mat):
    P, ud, vd, n = Vector(P), Vector(ud), Vector(vd), Vector(n)
    a, b, c = P - ud * w / 2, P + ud * w / 2, P + vd * hgt
    d = 0.12
    mb.face([a, b, c], n, mat)
    mb.face([a - n * 0.0, a + n * d, b + n * d, b], -vd, mat)
    mb.face([b, b + n * d, c + n * d, c], (ud + vd).normalized(), mat)
    mb.face([c, c + n * d, a + n * d, a], (-ud + vd).normalized(), mat)


def build_house(spec, tiles, lod, seed):
    id_ = spec["id"]
    mb = MB(f"{id_}_LOD{lod}", tiles, seed)
    info = {"doors": [], "windows": [], "colliders": []}
    _house_into(mb, spec, lod, info)
    for ell in spec.get("ells", []):
        e = dict(ell)
        n0 = len(mb.bm.verts)
        sub = {**spec, **e}
        sub.pop("ells", None)
        sub["chimney"] = e.get("chimney")
        sub["extras"] = []
        _house_into(mb, sub, lod, {"doors": [], "windows": [], "colliders": []})
        m = Matrix.Translation((e["at"][0], e["at"][1], 0)) @ Matrix.Rotation(math.radians(e.get("rot", 90)), 4, "Z")
        for v in list(mb.bm.verts)[n0:]:
            v.co = m @ v.co
        info["colliders"].append({"c": (e["at"][0], e["at"][1], e["zf"] / 2 if "zf" in e else 2), "h": (e["D"] / 2, e["W"] / 2, e["zf"] / 2 if "zf" in e else 2), "rotz": 0})
    for ex in spec.get("extras", []):
        if lod <= ex.get("maxLod", 0):
            _extra(mb, ex)
    info["tris"] = mb.tris()
    return mb, info


def _extra(mb, ex):
    t = ex["t"]
    if t == "sign":
        x, y = ex["at"]
        mb.box((x, y, 1.7), (0.16, 0.16, 3.4), "timber", mode="box")
        mb.box((x - 0.55, y, 3.05), (1.2, 0.1, 0.1), "timber", mode="box")
        mb.box((x - 0.9, y, 2.62), (0.95, 0.06, 0.75), "boards__lime_white")
    elif t == "box":
        mb.box(ex["c"], ex["s"], ex["mat"], rotz=math.radians(ex.get("rotz", 0)), mode="box")


def _house_into(mb, spec, lod, info):
    W, D, zb = spec["W"], spec["D"], spec.get("zb", 0.45)
    chain = _chain(spec) if spec["profile"]["kind"] != "hip" else []
    wall_mat = spec["wall"]
    trim = "boards__" + spec.get("trim", "lime_white")
    roof_mat = spec.get("roof", {}).get("mat", "shingle")
    thick = spec.get("roof", {}).get("thick", 0.09)
    eave = spec.get("roof", {}).get("eave", 0.38)
    rake = spec.get("roof", {}).get("rake", 0.3)
    hip = spec["profile"]["kind"] == "hip"
    zf = spec["profile"]["zf"]
    zrb = spec["profile"].get("zrb", zf)
    # foundation
    if lod <= 1 and spec.get("foundation", True):
        mb.box((0, 0, (zb - 0.25) / 2), (W + 0.1, D + 0.1, zb + 0.25), "stone", mode="box")
    hf = zf - DROP - zb
    hb = (zrb if not hip else zf) - DROP - zb
    # four walls (see build notes: outward normal, u direction right-handed with up)
    _wall(mb, "front", (-W / 2, -D / 2, zb), (1, 0, 0), (0, 0, 1), (0, -1, 0), W, hf, spec.get("front"), wall_mat, trim, lod, info)
    _wall_back = spec.get("back")
    _wall(mb, "back", (W / 2, D / 2, zb), (-1, 0, 0), (0, 0, 1), (0, 1, 0), W, hb, _wall_back, wall_mat, trim, lod, {"doors": [], "windows": []})
    if hip:
        _wall(mb, "left", (-W / 2, D / 2, zb), (0, -1, 0), (0, 0, 1), (-1, 0, 0), D, hf, spec.get("left"), wall_mat, trim, lod, info)
        _wall(mb, "right", (W / 2, -D / 2, zb), (0, 1, 0), (0, 0, 1), (1, 0, 0), D, hf, spec.get("right"), wall_mat, trim, lod, info)
    else:
        for sgn, key in ((-1, "left"), (1, "right")):
            poly = [(-D / 2, zb), (D / 2, zb)] + [(y, z - DROP) for (y, z) in reversed(chain)]
            pts = [(sgn * W / 2, y, z) for (y, z) in poly]
            mb.face(pts, (sgn, 0, 0), wall_mat)
            ws = spec.get(key)
            if ws and lod <= 1:
                L = D
                # applied windows on the gable: u runs front to back
                ops = _openings({**ws, "cols": ws.get("cols", [])}, D, 99.0)
                for o in ops:
                    ymid = -D / 2 + (o["u0"] + o["u1"]) / 2
                    if _zat(chain, ymid) - DROP < zb + o["v1"] + 0.25 or _zat(chain, -D / 2 + o["u0"]) - DROP < zb + o["v1"] + 0.25 or _zat(chain, -D / 2 + o["u1"]) - DROP < zb + o["v1"] + 0.25:
                        continue
                    P0 = (sgn * W / 2, -D / 2, zb)
                    opening_unit(mb, P0, (0, 1, 0), (0, 0, 1), (sgn, 0, 0), o["u0"], o["v0"], o["u1"], o["v1"], o["t"], trim, sash=o["sash"] or "6x6", cut=False, lod=lod)
                    info["windows"].append({"p": (sgn * W / 2, ymid, zb + (o["v0"] + o["v1"]) / 2), "n": (sgn, 0, 0), "w": o["u1"] - o["u0"], "h": o["v1"] - o["v0"]})
    # corner boards, cornice and belt course (LOD0)
    if lod == 0:
        if spec.get("cornerBoards", True):
            for sx in (-1, 1):
                for sy in (-1, 1):
                    mb.box((sx * (W / 2 + 0.02), sy * (D / 2 + 0.02), zb + hf / 2), (0.12, 0.12, hf), trim, mode="auto")
        for b in spec.get("belts", []):
            mb.box((0, -D / 2 - 0.035, zb + b["z"]), (W + 0.12, 0.07, b.get("h", 0.2)), "boards__" + b.get("paint", spec.get("trim", "lime_white")))
        mb.box((0, -D / 2 - 0.06, zb + hf - 0.06), (W + 0.12, 0.12, 0.14), trim)
        mb.box((0, D / 2 + 0.06, zb + (hb) - 0.06), (W + 0.12, 0.12, 0.14), trim)
        if spec.get("door") or True:
            for d in info.get("doors", []):
                if spec.get("pediment") and d["n"] == (0, -1, 0):
                    p = d["p"]
                    _pediment(mb, (p[0], p[1] - 0.0, p[2] + d["h"] / 2 + 0.3), (1, 0, 0), (0, 0, 1), (0, -1, 0), d["w"] + 0.8, 0.45, trim)
    # roof
    ro = spec.get("roof", {})
    if hip:
        _hip(mb, W, D, zf, spec["profile"]["zr"], eave, thick, roof_mat, trim, lod)
    else:
        for i, ((y0, z0), (y1, z1)) in enumerate(zip(chain, chain[1:])):
            lo = eave if i == 0 else 0.0
            hi = eave if i == len(chain) - 2 else 0.0
            if lod >= 2:
                lo, hi = (lo * 0.5, hi * 0.5)
            mb.slab(y0, z0, y1, z1, -W / 2 - rake, W / 2 + rake, thick, lo, hi, roof_mat, mat_edge=trim if lod == 0 else roof_mat, rot=False)
        ry = spec["profile"].get("ridgeY", 0.0)
        if lod == 0:
            mb.box((0, ry, spec["profile"]["zr"] + 0.03), (W + 2 * rake, 0.3, 0.07), trim)
    # chimneys
    for ch in ([spec["chimney"]] if isinstance(spec.get("chimney"), dict) else spec.get("chimneys", [])) or []:
        ztop = spec["profile"]["zr"] + ch.get("top", 0.9)
        mb.box((ch["x"], ch["y"], (zb + ztop) / 2), (ch["w"], ch["d"], ztop - zb), "brick", mode="box")
        if lod <= 1:
            mb.box((ch["x"], ch["y"], ztop + 0.06), (ch["w"] + 0.14, ch["d"] + 0.14, 0.12), "brick", mode="box")
        if lod == 0:
            # corbelled band under the cap, a thin top slab and flue pots
            mb.box((ch["x"], ch["y"], ztop - 0.12), (ch["w"] + 0.08, ch["d"] + 0.08, 0.14), "brick", mode="box")
            mb.box((ch["x"], ch["y"], ztop + 0.16), (ch["w"] + 0.2, ch["d"] + 0.2, 0.06), "stone", mode="box")
            npot = 2 if ch["w"] > 1.5 else 1
            for k in range(npot):
                fx = ch["x"] + (0 if npot == 1 else (-1 if k == 0 else 1) * ch["w"] * 0.24)
                mb.prism((fx, ch["y"], ztop + 0.19), (fx, ch["y"], ztop + 0.62), 0.14, sides=8, mat="brick", caps=True)
        info.setdefault("chimneys", []).append({"p": (ch["x"], ch["y"], ztop + 0.12)})
    if lod == 0 and spec.get("detail", True):
        _detail_pass(mb, spec, chain, W, D, zb, hf, hb, rake, eave, thick, trim, roof_mat, wall_mat, hip)
    info["colliders"].append({"c": (0, 0, (zb + zf) / 2), "h": (W / 2, D / 2, (zf - zb) / 2 + zb / 2 + 0.1), "rotz": 0})
    info["size"] = (W, D, spec["profile"]["zr"])


def _slope_frame(chain, i, eave, thick):
    """Frame of roof slab i: direction d (up the slope), normal n (out of the top surface), length and overhangs, as MB.slab builds it."""
    (y0, z0), (y1, z1) = chain[i], chain[i + 1]
    d = Vector((0, y1 - y0, z1 - z0))
    L = d.length
    d.normalize()
    n = Vector((0, -d.z, d.y))
    if n.z < 0:
        n = -n
    lo = eave if i == 0 else 0.0
    hi = eave if i == len(chain) - 2 else 0.0
    return Vector((0, y0, z0)), d, n, L, lo, hi


def _detail_pass(mb, spec, chain, W, D, zb, hf, hb, rake, eave, thick, trim, roof_mat, wall_mat, hip):
    """Art pass 2026-12-15 (audit 4a/4b, LOD0 only): shingle courses with a shadow edge, rake boards, exposed rafter tails and
    thatch ridge roll and eave lip, battens on board walls with braced doors and a gable louvre. Every part is a few triangles
    (boxes with only the visible faces); the wall and roof materials already in the asset are reused so no draw is added."""
    ry = spec["profile"].get("ridgeY", 0.0)
    if not hip and roof_mat == "shingle" and spec.get("shingleCourses", True):
        for i in range(len(chain) - 1):
            P0, d, n, L, lo, hi = _slope_frame(chain, i, eave, thick)
            a = math.atan2(d.z, d.y)
            butt = "-y" if i == 0 else "+y"
            s = -lo + 0.34
            while s < L + hi - 0.14:
                c = P0 + d * s + n * 0.012
                mb.box((0, c.y, c.z), (W + 2 * rake - 0.06, 0.05, 0.028), roof_mat, rotx=a, skip=tuple(k for k in ("+x", "-x", "-z", "+y", "-y") if k != butt), mode="box")
                s += 0.3
    if not hip:
        for i in range(len(chain) - 1):
            P0, d, n, L, lo, hi = _slope_frame(chain, i, eave, thick)
            a = math.atan2(d.z, d.y)
            mid = P0 + d * ((L + hi - lo) / 2) - n * (thick + 0.075)
            for sx in (-1, 1):
                mb.box((sx * (W / 2 + rake + 0.012), mid.y, mid.z), (0.03, L + lo + hi, 0.15), trim, rotx=a, skip=("+z", "-z"), mode="box")
    if spec.get("rafterTails"):
        for i in (0, len(chain) - 2):
            P0, d, n, L, lo, hi = _slope_frame(chain, i, eave, thick)
            a = math.atan2(d.z, d.y)
            end = P0 + (-d * lo if i == 0 else d * (L + hi))
            end = end - n * (thick + 0.04)
            k = 0
            while -W / 2 + 0.3 + 0.7 * k < W / 2:
                x = -W / 2 + 0.3 + 0.7 * k
                mb.box((x, end.y, end.z), (0.09, 0.5, 0.11), trim, rotx=a, skip=("+x", "-x", "-y" if i else "+y"), mode="box")
                k += 1
    if roof_mat == "thatch" and not hip:
        zr = spec["profile"]["zr"]
        mb.prism((-W / 2 - rake - 0.04, ry, zr + 0.02), (W / 2 + rake + 0.04, ry, zr + 0.02), 0.27, sides=8, mat="thatch", caps=True)
        for i in (0, len(chain) - 2):
            P0, d, n, L, lo, hi = _slope_frame(chain, i, eave, thick)
            a = math.atan2(d.z, d.y)
            end = P0 + (-d * (lo - 0.04) if i == 0 else d * (L + hi - 0.04)) - n * (thick * 0.55)
            mb.box((0, end.y, end.z), (W + 2 * rake + 0.1, 0.2, 0.2), "thatch", rotx=a, mode="box")
    bt = spec.get("battens")
    if bt:
        pitch, bw, bd = bt.get("pitch", 0.55), bt.get("w", 0.08), 0.022
        bm = "boards__" + spec.get("trim", "weathered_brown")
        sides = [("front", (-W / 2, -D / 2, zb), (1, 0, 0), (0, -1, 0), W, hf), ("back", (W / 2, D / 2, zb), (-1, 0, 0), (0, 1, 0), W, hb)]
        for name, P0, ud, nn, WL, HL in sides:
            holes = [(o["u0"] - 0.15, o["u1"] + 0.15, o["v1"]) for o in _openings(spec.get(name), WL, HL)]
            u = pitch / 2
            while u < WL:
                top = HL
                skipb = False
                for h0, h1, hv in holes:
                    if h0 < u < h1:
                        if hv >= HL - 0.45:
                            skipb = True
                        else:
                            top = HL  # above a window or door the batten resumes over the head
                            if u > h0 and u < h1:
                                skipb = True
                if not skipb:
                    mb.box((P0[0] + ud[0] * u + nn[0] * (bd / 2), P0[1] + ud[1] * u + nn[1] * (bd / 2), zb + (HL - 0.1) / 2 + 0.05), (bw, bd, HL - 0.1), bm, skip=("-z", "+z", "+x", "-x", "+y" if nn[1] < 0 else "-y"), mode="box")
                u += pitch
        for sgn in (-1, 1):
            y = -D / 2 + pitch / 2
            while y < D / 2:
                h = _zat(chain, y) - DROP - zb - 0.12
                if h > 0.3:
                    mb.box((sgn * (W / 2 + bd / 2), y, zb + h / 2 + 0.05), (bd, bw, h), bm, skip=("-z", "+z", "-y", "+y", "-x" if sgn > 0 else "+x"), mode="box")
                y += pitch
        # sill plate and a gable louvre (three slats) on each gable end
        mb.box((0, 0, zb + 0.06), (W + 0.12, D + 0.12, 0.12), bm, skip=("-z",), mode="box")
        zl = spec["profile"]["zr"] - 1.35
        for sgn in (-1, 1):
            for k in range(4):
                mb.box((sgn * (W / 2 + 0.03), ry, zl + 0.16 * k), (0.07, 0.62, 0.1), "boards__stain_brown", rotx=0.0, skip=("-z", "-y", "+y"), mode="box")


def _hip(mb, W, D, zf, zr, eave, thick, roof_mat, trim, lod):
    o = eave
    tanp = (zr - zf) / (D / 2)
    ze = zf - o * tanp
    A, B, C, Dd = (-W / 2 - o, -D / 2 - o, ze), (W / 2 + o, -D / 2 - o, ze), (W / 2 + o, D / 2 + o, ze), (-W / 2 - o, D / 2 + o, ze)
    rh = W / 2 - D / 2
    zr2 = zf + tanp * (D / 2)
    R1, R2 = (-rh, 0, zr2), (rh, 0, zr2)
    up = lambda p: p
    for pts in ([A, B, R2, R1], [C, Dd, R1, R2], [Dd, A, R1], [B, C, R2]):
        v = [Vector(p) for p in pts]
        n = (v[1] - v[0]).cross(v[2] - v[0])
        if n.z < 0:
            n = -n
        mb.face(v, n, roof_mat)
    if lod <= 1:
        mb.face([Vector(p) for p in (Dd, C, B, A)], (0, 0, -1), trim)
        for p, q in ((A, B), (B, C), (C, Dd), (Dd, A)):
            v0, v1 = Vector(p), Vector(q)
            e = (v1 - v0)
            n = Vector((e.y, -e.x, 0))
            n.normalize()
            cen = Vector((0, 0, 0))
            if n.dot(((v0 + v1) / 2) - cen) < 0:
                n = -n
            mb.face([v0, v1, v1 - Vector((0, 0, 0.12)), v0 - Vector((0, 0, 0.12))], n, trim)


def build_cupola(mb, c, s, zr, roof_mat, wall_mat, lod):
    x, y, z = c
    mb.box((x, y, z + s[2] / 2), s, wall_mat)
    for sx, sy, rz in ((0, -1, 0), (0, 1, math.pi), (1, 0, math.pi / 2), (-1, 0, -math.pi / 2)):
        w = s[0] * 0.5
        P = (x + sx * (s[0] / 2 + 0.01), y + sy * (s[1] / 2 + 0.01), z + s[2] * 0.55)
        ud = Vector((-sy, sx, 0)) if (sx or sy) else Vector((1, 0, 0))
        ud = Vector((math.cos(rz), math.sin(rz), 0)) if False else ud
        n = Vector((sx, sy, 0))
        a = Vector(P) - ud * w / 2 - Vector((0, 0, 0.55))
        mb.face([a, a + ud * w, a + ud * w + Vector((0, 0, 1.1)), a + Vector((0, 0, 1.1))], n, "boards__black")
    apex = (x, y, z + s[2] + 1.0)
    base = [(x - s[0] / 2 - 0.2, y - s[1] / 2 - 0.2, z + s[2]), (x + s[0] / 2 + 0.2, y - s[1] / 2 - 0.2, z + s[2]), (x + s[0] / 2 + 0.2, y + s[1] / 2 + 0.2, z + s[2]), (x - s[0] / 2 - 0.2, y + s[1] / 2 + 0.2, z + s[2])]
    for i in range(4):
        a, b = Vector(base[i]), Vector(base[(i + 1) % 4])
        v = [a, b, Vector(apex)]
        n = (v[1] - v[0]).cross(v[2] - v[0])
        if n.dot(((a + b) / 2) - Vector((x, y, z))) < 0:
            n = -n
        mb.face(v, n, roof_mat)
    mb.prism((x, y, z + s[2] + 1.0), (x, y, z + s[2] + 1.9), 0.05, 6, "timber", caps=True, taper=0.5)


def build_hall(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    info = {"doors": [], "windows": [], "colliders": []}
    _house_into(mb, spec, lod, info)
    if lod <= 1:
        cu = spec.get("cupola")
        if cu:
            build_cupola(mb, (cu["x"], cu["y"], cu["z"]), cu["s"], spec["profile"]["zr"], spec.get("roof", {}).get("mat", "shingle"), spec["wall"], lod)
    info["tris"] = mb.tris()
    return mb, info


# ---------- stone walls ----------
def build_wall(spec, tiles, lod, seed):
    id_ = spec["id"]
    mb = MB(f"{id_}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 1))
    L, Wd, Hh = spec["L"], spec["width"], spec["height"]
    info = {"colliders": [{"c": (L / 2, 0, Hh / 2), "h": (L / 2, Wd / 2, Hh / 2), "rotz": 0}], "tris": 0}
    if lod >= 2:
        # tapered ragged block
        t = Wd * 0.8
        pts = [(0, -Wd / 2, 0), (L, -Wd / 2, 0), (L, Wd / 2, 0), (0, Wd / 2, 0)]
        top = [(0.05, -t / 2, Hh), (L - 0.05, -t / 2, Hh), (L - 0.05, t / 2, Hh), (0.05, t / 2, Hh)]
        for i in range(4):
            j = (i + 1) % 4
            mb.face([pts[i], pts[j], top[j], top[i]], None, "stone", mode="box")
        mb.face(top, (0, 0, 1), "stone", mode="box")
        info["tris"] = mb.tris()
        return mb, info
    # core (hidden filler so no gaps show through)
    cw = Wd * 0.62
    gap = spec.get("gap")
    inside = lambda xc: bool(gap) and gap[0] - 0.05 < xc < gap[1] + 0.05
    if gap:
        mb.box(((gap[0]) / 2, 0, Hh * 0.4), (gap[0] - 0.06, cw, Hh * 0.8), "stone", mode="box")
        mb.box(((gap[1] + L) / 2, 0, Hh * 0.4), (L - gap[1] - 0.06, cw, Hh * 0.8), "stone", mode="box")
        for gx in (gap[0] - 0.15, gap[1] + 0.15):
            rock(mb, (gx, 0, 0.75), (0.62, 0.62, 1.55), rnd.random(), rnd, seg=7, rings=3, flat_top=0.8, tilt=0.04)
    else:
        mb.box((L / 2, 0, Hh * 0.4), (L - 0.12, cw, Hh * 0.8), "stone", mode="box")
    courses = spec.get("courses", [0.30, 0.28, 0.26]) if lod == 0 else spec.get("courses", [0.30, 0.28, 0.26])[:2]
    seg, rings = (spec.get("seg", 7), 3) if lod == 0 else (5, 3)
    z = 0.0
    for ci, ch in enumerate(courses):
        for side in (-1, 1):
            x = (rnd.random() - 0.5) * 0.2 + (0.3 if (ci + (side > 0)) % 2 else 0.0)
            while x < L - 0.1:
                w = spec["stoneW"][0] + rnd.random() * (spec["stoneW"][1] - spec["stoneW"][0])
                if lod >= 1:
                    w *= 1.9
                w = min(w, L - 0.02 - x) if x + w > L - 0.1 else w
                if w < 0.25:
                    break
                y = side * (Wd / 2 - Wd * 0.2) * (0.92 + 0.14 * rnd.random())
                h = ch * (0.85 + 0.3 * rnd.random())
                if inside(x + w / 2):
                    x += w * 0.86
                    continue
                rock(mb, (x + w / 2, y, z + h / 2 - 0.02), (w, Wd * 0.46 * (0.9 + 0.2 * rnd.random()), h), rnd.random() * 0.5 - 0.25, rnd, seg=seg, rings=rings, tilt=0.14)
                x += w * 0.86
        z += ch * 0.82
    # cap stones along the crest
    x = 0.0
    while x < L - 0.2:
        w = 0.5 + rnd.random() * 0.4
        if lod >= 1:
            w *= 1.8
        if inside(x + w / 2):
            x += w * 0.85
            continue
        rock(mb, (min(x + w / 2, L - 0.2), (rnd.random() - 0.5) * 0.12, z + 0.08), (w, cw * (0.9 + 0.3 * rnd.random()), 0.28), rnd.random() * 0.6 - 0.3, rnd, seg=seg, rings=rings, flat_top=0.55, tilt=0.1)
        x += w * 0.85
    info["tris"] = mb.tris()
    return mb, info


def build_wall_bars(spec, tiles, lod, seed):
    """Stone wall with a farm gap: gateposts and three removable bars (separate node <id>_bars)."""
    mb, info = build_wall({**spec, "L": spec["L"]}, tiles, lod, seed)
    return mb, info


def build_bars(spec, tiles):
    mb = MB(f"{spec['id']}_bars", tiles, 5)
    gap0, gap1 = spec["gap"]
    for z in (0.35, 0.7, 1.05):
        mb.prism((gap0 - 0.25, 0.0, z), (gap1 + 0.25, 0.0, z), 0.045, 8, "timber", True, 0.95)
    return mb


# ---------- fences ----------
def build_splitrail(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L, a = spec["L"], spec["amp"]
    m = -1 if spec.get("mirror") else 1
    rn = random.Random(7)
    sides = 8 if lod == 0 else 4
    nrail = spec.get("rails", 5)
    for k in range(nrail):
        z = 0.2 + k * 0.19 + (0.0 if k % 2 == 0 else 0.0)
        d = Vector((L, 2 * a * m, 0)).normalized()
        p0 = Vector((0, -a * m, z)) - d * 0.12
        p1 = Vector((L, a * m, z)) + d * 0.12
        if lod == 0:
            p0.z += (rn.random() - 0.5) * 0.02
            # art pass 2026-12-16: a split rail bows a little and is fatter at the butt end: two lengths with a mid bow
            rr = 0.048 + 0.008 * rn.random()
            pm = (p0 + p1) / 2
            pm.z += (rn.random() - 0.3) * 0.03
            mb.prism(p0, pm, rr, sides, "timber", True, 1.05)
            mb.prism(pm, p1, rr * 1.05, sides, "timber", True, 0.88)
        else:
            mb.box((p0 + p1) / 2, ((p1 - p0).length, 0.09, 0.09), "timber", rotz=math.atan2(d.y, d.x), mode="box")
    # stakes crossing at the joint, rider along the panel
    for sx in (-1, 1):
        y = -a * m
        (mb.prism((0.18 * sx, y, 0.0), (-0.07 * sx, y, 1.75), 0.034, sides, "timber", True, 0.9), mb.prism((-0.07 * sx, y, 1.75), (-0.075 * sx, y, 1.8), 0.03, sides, "timber", True, 0.3), mb.prism((0.03 * sx, y, 0.98), (0.0, y, 1.0), 0.05, sides, "timber", True, 1.0)) if lod == 0 else mb.box((0.04 * sx, y, 0.85), (0.07, 0.07, 1.75), "timber", mode="box")
    rd = Vector((L - 0.3, 2 * a * m - 0.0, 0)).normalized()
    if lod == 0:
        mb.prism((0.15, -a * m, 1.32), (L - 0.15, a * m, 1.32), 0.04, sides, "timber", True, 0.95)
    info = {"colliders": [{"c": (L / 2, 0, 0.6), "h": (L / 2, a + 0.12, 0.6), "rotz": 0}], "tris": mb.tris()}
    return mb, info


def build_postrail(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L = spec["L"]
    if lod == 0:
        # art pass 2026-12-15: a hewn eight-sided post with a weathered pointed cap and slightly lean rails with cut ends
        rn = random.Random(seed)
        mb.prism((0, 0, -0.12), (0, 0, 1.36), 0.075, 8, "timber", True, 0.94)
        mb.prism((0, 0, 1.36), (0, 0, 1.47), 0.07, 8, "timber", True, 0.3)
        for z in (0.38, 0.78, 1.18):
            if not spec.get("postOnly"):
                zz = z + (rn.random() - 0.5) * 0.02
                mb.prism((-0.05, 0.0, zz), (L + 0.05, 0.0, zz + (rn.random() - 0.5) * 0.02), 0.046, 6, "timber", True, 0.9)
            else:
                # the stubs of the two rails that ran into the post (mortised through it)
                mb.prism((-0.16, 0.0, z), (0.16, 0.0, z), 0.044, 6, "timber", True, 0.88)
    else:
        mb.box((0, 0, 0.575), (0.14, 0.14, 1.45), "timber", mode="box")
        if not spec.get("postOnly"):
            for z in (0.38, 0.78, 1.18):
                mb.box((L / 2, 0.0, z), (L, 0.05, 0.1), "timber", mode="box", skip=("-x", "+x"))
    info = {"colliders": [{"c": (L / 2, 0, 0.6), "h": (L / 2, 0.08, 0.6), "rotz": 0}], "tris": mb.tris()}
    return mb, info


# ---------- bridge ----------
def build_bridge(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 3))
    Lb, Wb = spec["L"], spec["W"]
    t = 0.075
    if lod == 0:
        x = -Lb / 2
        while x < Lb / 2 - 0.1:
            w = 0.22 + rnd.random() * 0.07
            w = min(w, Lb / 2 - x)
            gap = 0.004 + rnd.random() * 0.016
            lift = (rnd.random() - 0.4) * 0.018
            if rnd.random() < 0.08:
                lift += 0.02
            mb.box((x + w / 2, (rnd.random() - 0.5) * 0.04, -t / 2 + lift), (w, Wb + (rnd.random() - 0.5) * 0.06, t), "boards__weathered_brown", rotz=(rnd.random() - 0.5) * 0.03, skip=("-z",), rot=True)
            x += w + gap
    else:
        mb.box((0, 0, -t / 2), (Lb, Wb, t), "boards__weathered_brown", skip=("-z",), rot=True)
    for i in range(5):
        y = -Wb / 2 + 0.3 + i * (Wb - 0.6) / 4
        mb.box((0, y, -t - 0.15), (Lb, 0.22, 0.3), "timber", mode="box", skip=("+z",) if lod == 0 else ())
    bents = spec.get("bents", [-Lb / 3, 0, Lb / 3])
    for bx in bents:
        mb.box((bx, 0, -t - 0.3 - 0.15), (0.34, Wb + 0.4, 0.3), "timber", mode="box")
        for y in (-Wb / 2 + 0.3, -Wb / 6, Wb / 6, Wb / 2 - 0.3):
            mb.box((bx, y, -t - 0.6 - 1.2), (0.3, 0.3, 2.4 + 0.0), "timber", mode="box")
    if lod <= 1:
        for sy in (-1, 1):
            yy = sy * (Wb / 2 - 0.08)
            n = int(Lb / 2.0) + 1
            for i in range(n):
                px = -Lb / 2 + 0.1 + i * (Lb - 0.2) / (n - 1)
                mb.box((px, yy, 0.5), (0.13, 0.13, 1.0), "timber", mode="box")
            for z in (0.95, 0.5):
                mb.box((0, yy, z), (Lb, 0.09, 0.09), "timber", mode="box")
    info = {"colliders": [{"c": (0, 0, -0.1), "h": (Lb / 2, Wb / 2, 0.15), "rotz": 0}], "tris": mb.tris()}
    return mb, info
