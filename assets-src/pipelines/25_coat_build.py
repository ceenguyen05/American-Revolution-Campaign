"""25_coat_build.py: 20_garment_build.py plus the extras the 1768 regimental coat needs (ART-07).

A fork on purpose: 20_garment_build.py and common/garment.py are inputs of every garment drape (about 40 minutes
for the farmer's four), so a change there would re-run finished work. Differences from 20:
  - place.skirt {fromV, flare, drop?}: rows below fromV are the row at fromV carried down (1 cm of pattern = drop
    m of height, default 0.93 like the waistcoat's station map) and flared radially round the torso axis
    (radius * (1 + flare * length in m)), so a coat skirt starts outside the thighs instead of casting rays
    between the legs. Rays from the torso axis at thigh height miss the gap between the legs.
  - spec.gridButtons: button anchors taken straight from a piece's grid (lapels have no open seam).
Everything else is unchanged; see 20_garment_build.py for the method.

Original docstring follows.

20_garment_build.py: pattern pieces (cm) -> sewn and draped garment -> MHCLO.

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/20_garment_build.py -- --id shirt_linen [--no-render]

Input:  specs/garments/<id>.json   pattern pieces (rect or four side polylines, in cm), a quad grid per
                                    piece, placement on the drape body, seams, pins, sim settings
        specs/characters/<drape.character>.json   the MPFB body the garment is draped on
        work/garments/<other>/<other>.obj          lower layers named in drape.collideWith
Output: work/garments/<id>/<id>.mhclo + .obj + .mhmat   MPFB MakeClothes asset (refits to any MPFB body)
        work/garments/<id>/<id>.blend                  drape result + body, for review
        work/garments/<id>/<id>.build.json             stats (sim time, penetration, delete verts)
        work/garments/<id>/preview.png                 front / side / back on the drape body

Method (docs/research/art-pipeline.md §2.2):
1. Each piece is a Coons patch over its four sides, sampled as an (s x t) quad grid. Pattern
   coordinates in cm become the UVs (cm / fabric tile size), so the grain is the pattern's grain.
2. Placement: every grid vertex is cast from a body axis (torso, arm_L/R, leg_L/R) at the angle its u
   coordinate maps to, at the station its v coordinate maps to, onto the MPFB helper-tights shell, then
   pushed out by the clearance. Rows are spread by arc length around the shell, so a wide pattern is
   compressed onto the body and the cloth sim lets the extra width fall into folds (fullness).
   Optional "cap" rows tilt the rays upward to carry the top rows over the shoulders.
3. Seams are sewing springs (loose edges) between matching vertices; after the sim every seam is
   welded to the midpoint, so the garment is one connected mesh with UV seams at the pattern seams.
4. Blender cloth on the CPU against the body (and lower layers), pins hold tucked or banded rows.
5. Post: weld, push any vertex that ended inside the body back out, recompute normals outward.
6. MHCLO: every vertex in the basemesh "body" group, ClothesService.create_mhclo_from_clothes_matching
   with a delete group of the body vertices this garment hides (covered by the garment, farther than
   deleteBody.marginCm from any garment opening). MPFB fits the .mhclo to any body shape.
"""

import json
import math
import os
import re
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import garment as G  # noqa: E402
from common import state  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

STEP = "25_coat_build"
WORK = os.path.join(state.ASSETS_SRC, "work", "garments")


# ---------- pattern geometry ----------

def polyline_at(poly, s):
    """Point at arc-length fraction s (0..1) of a 2D polyline."""
    p = np.asarray(poly, dtype=np.float64)
    seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    a = s * cum[-1]
    i = int(np.clip(np.searchsorted(cum, a) - 1, 0, len(p) - 2))
    t = (a - cum[i]) / max(seg[i], 1e-12)
    return p[i] + (p[i + 1] - p[i]) * t


def sample_side(side, n):
    """n+1 points along a side: a polyline sampled by arc length, or {pts, n: [segments per polyline
    segment]} so that chosen break points (crotch, underarm) land exactly on grid vertices."""
    if isinstance(side, dict):
        pts = np.asarray(side["pts"], dtype=np.float64)
        counts = side["n"]
        if len(counts) != len(pts) - 1 or sum(counts) != n:
            raise RuntimeError(f"side {side}: n must list one count per segment, summing to {n}")
        out = [pts[0]]
        for k, c in enumerate(counts):
            for i in range(1, c + 1):
                out.append(pts[k] + (pts[k + 1] - pts[k]) * (i / c))
        return np.array(out)
    return np.array([polyline_at(side, i / n) for i in range(n + 1)])


def side_pts(side):
    return side["pts"] if isinstance(side, dict) else side


def piece_sides(piece):
    if "rect" in piece:
        w, h = piece["rect"]
        return {"bottom": [[0, 0], [w, 0]], "top": [[0, h], [w, h]], "left": [[0, 0], [0, h]], "right": [[w, 0], [w, h]]}
    sides = piece["sides"]
    for a, b in (("bottom", "left"), ("bottom", "right"), ("top", "left"), ("top", "right")):
        pa = side_pts(sides[a])[0] if b == "left" else side_pts(sides[a])[-1]
        pb = side_pts(sides[b])[0] if a == "bottom" else side_pts(sides[b])[-1]
        if np.linalg.norm(np.subtract(pa, pb)) > 1e-6:
            raise RuntimeError(f"piece sides {a}/{b} do not share a corner: {pa} vs {pb}")
    return sides


def coons_grid(piece):
    """(nt+1, ns+1, 2) pattern coordinates in cm."""
    ns, nt = piece["grid"]
    sd = piece_sides(piece)
    B = sample_side(sd["bottom"], ns)
    T = sample_side(sd["top"], ns)
    L = sample_side(sd["left"], nt)
    R = sample_side(sd["right"], nt)
    P00, P10, P01, P11 = B[0], B[-1], T[0], T[-1]
    g = np.zeros((nt + 1, ns + 1, 2))
    for j in range(nt + 1):
        t = j / nt
        for i in range(ns + 1):
            s = i / ns
            g[j, i] = ((1 - t) * B[i] + t * T[i] + (1 - s) * L[j] + s * R[j]
                       - ((1 - s) * (1 - t) * P00 + s * (1 - t) * P10 + (1 - s) * t * P01 + s * t * P11))
    return g


def interp_map(pairs, x, extrapolate=False):
    xs = [p[0] for p in pairs]
    ys = [p[1] for p in pairs]
    if extrapolate and len(xs) >= 2 and (x < xs[0] or x > xs[-1]):
        i = 0 if x < xs[0] else len(xs) - 2
        return float(ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]))
    return float(np.interp(x, xs, ys))


# ---------- placement ----------

class Placer:
    def __init__(self, axes, lm, shell_bvh, body_bvh, clearance, layer_bvhs=()):
        self.axes = axes
        self.lm = lm
        self.shell = shell_bvh
        self.body = body_bvh
        self.clearance = clearance
        self.layers = list(layer_bvhs)

    def stations(self, place):
        return [(v, G.station_value(val, self.lm)) for v, val in place["station"]]

    def landmark(self, name):
        """Named points on the tights shell for yoke tops: throat, nape, neck_L/R (neck base), ridge_L/R
        (shoulder top at 13 cm from the midline), shoulder_L/R (top of the shoulder joint), tip_L/R
        (top of the upper arm 7 cm below the joint: where a dropped shoulder seam ends)."""
        if not hasattr(self, "_lm_cache"):
            self._lm_cache = {}
        if name in self._lm_cache:
            return self._lm_cache[name]
        if ">" in name:
            # "a>b:t": the point a fraction t from landmark a toward b, projected back onto the outer surface
            # (a waistcoat shoulder seam that ends inside the shoulder point: "ridge_L>shoulder_L:0.5").
            a, rest = name.split(">", 1)
            b, t = rest.split(":")
            p = self.landmark(a) * (1 - float(t)) + self.landmark(b) * float(t)
            pt = self.project(p)
            self._lm_cache[name] = pt
            return pt
        torso = self.axes["torso"]
        lm = self.lm

        def down(x, z_from):
            p, _ = torso.point(lm["shoulderZ"])
            o = Vector((x, p[1], z_from))
            hit = self.shell.ray_cast(o, Vector((0, 0, -1)), 1.0)
            return np.array(hit[0]) if hit[0] is not None else np.array([x, p[1], lm["shoulderZ"]])

        base, sgn = name[:-2], (1 if name.endswith("_L") else -1)
        if name == "throat":
            o, d, _ = torso.direction(lm["neckZ"] - 0.035, 0.0)
            pt = self.cast(o, d)[0]
        elif name == "nape":
            o, d, _ = torso.direction(lm["neckZ"] - 0.01, 180.0)
            pt = self.cast(o, d)[0]
        elif base == "neck":
            o, d, _ = torso.direction(lm["neckZ"], 90.0 * sgn)
            side = self.cast(o, d)[0]
            pt = down(side[0] + 0.012 * sgn, lm["neckZ"] + 0.15)
        elif base == "ridge":
            pt = down(0.13 * sgn, lm["neckZ"] + 0.3)
        elif base == "shoulder":
            arm = self.axes[f"arm_{name[-1]}"]
            pt = down(float(arm.pts[0][0]), lm["neckZ"] + 0.3)
        elif base == "tip":
            arm = self.axes[f"arm_{name[-1]}"]
            o, d, _ = arm.direction(0.07, 90.0)
            pt = self.cast(o, d)[0]
        else:
            raise RuntimeError(f"unknown landmark {name}")
        self._lm_cache[name] = pt
        return pt

    def project(self, p):
        """Outermost surface point (shell or lower layer) on the ray from the torso axis through p."""
        torso = self.axes["torso"]
        o, _ = torso.point(float(p[2]))
        d = p - o
        if np.linalg.norm(d) < 1e-6:
            d = np.array([0.0, -1.0, 0.0])
        hit, n = self.cast(o, d / np.linalg.norm(d))
        return hit + n * self.clearance

    def yoke_row(self, place, us, v):
        """Rows of a yoke: interpolate between the ray placement at cap.fromV and the top polyline over
        landmarks (cap.top: [[u, landmark], ...]) at cap.toV, then project onto the outer surface."""
        cap = place["cap"]
        k = (v - cap["fromV"]) / max(cap["toV"] - cap["fromV"], 1e-6)
        k = min(max(k, 0.0), 1.0)
        bottom = self.place_row({**place, "cap": None}, us, cap["fromV"])
        keys = cap["top"]
        ku = [kk[0] for kk in keys]
        kp = np.array([self.landmark(kk[1]) for kk in keys])
        out = []
        for u, pb in zip(us, bottom):
            top = np.array([np.interp(u, ku, kp[:, c]) for c in range(3)])
            out.append(self.project(pb * (1 - k) + top * k) if k > 0 else pb)
        return np.array(out)

    def _keys(self, place, v):
        """[(weight, axis name, u map)]: one key, or the two keys bracketing v (linear blend)."""
        if "keys" not in place:
            return [(1.0, place["axis"], place["u"])]
        keys = place["keys"]
        if v <= keys[0]["v"]:
            return [(1.0, keys[0]["axis"], keys[0]["u"])]
        if v >= keys[-1]["v"]:
            return [(1.0, keys[-1]["axis"], keys[-1]["u"])]
        for a, b in zip(keys, keys[1:]):
            if a["v"] <= v <= b["v"]:
                w = (v - a["v"]) / max(b["v"] - a["v"], 1e-9)
                w = w * w * (3 - 2 * w)
                return [(1 - w, a["axis"], a["u"]), (w, b["axis"], b["u"])]
        return [(1.0, keys[-1]["axis"], keys[-1]["u"])]

    def u_range(self, place):
        maps = [place["u"]] if "keys" not in place else [k["u"] for k in place["keys"]]
        return min(m[0][0] for m in maps), max(m[-1][0] for m in maps)

    def ray(self, place, u, v):
        st = interp_map(self.stations(place), v)
        elev = 0.0
        cap = place.get("cap")
        if cap and "elevDeg" in cap and v >= cap["fromV"]:
            k = min(1.0, (v - cap["fromV"]) / max(cap["toV"] - cap["fromV"], 1e-6))
            elev = cap["elevDeg"][0] + k * (cap["elevDeg"][1] - cap["elevDeg"][0])
            st = G.station_value(cap["origin"], self.lm)
        origin = np.zeros(3)
        direction = np.zeros(3)
        for w, axis_name, umap in self._keys(place, v):
            theta = interp_map(umap, u, extrapolate=True)
            o, d, _ = self.axes[axis_name].direction(st, theta, elev)
            origin += w * o
            direction += w * d
        return origin, direction / max(np.linalg.norm(direction), 1e-9)

    def cast(self, origin, direction):
        """Outermost surface along the ray: the tights shell or any lower garment layer."""
        o = Vector(origin)
        d = Vector(direction)
        best = None
        for tree in [self.shell] + self.layers:
            loc, nrm, _, dist = tree.ray_cast(o, d, 2.0)
            if loc is not None and (best is None or dist > best[3]):
                best = (loc, nrm, None, dist)
        if best is None:
            best = self.body.ray_cast(o, d, 2.0)
        loc, nrm = best[0], best[1]
        if loc is None:
            return np.array(origin) + np.array(direction) * 0.15, np.array(direction)
        n = np.array(nrm)
        if n @ np.array(direction) < 0:
            n = -n
        return np.array(loc), n

    def diag_grid(self, place, g):
        """Overlay strips that run diagonally (cross belts): place.diag = {"path": [[theta deg, z], ...]} is the
        centre line in (angle round the torso axis, height) space, z as a number or a station like
        ["hipZ", -0.03]. A grid vertex at pattern (u across, v along) goes to the fraction (v - vmin) / (vmax -
        vmin) of the path's length on the outer surface, then (u - width / 2) cm sideways (perpendicular to the
        path along the surface), and is projected back onto the outer surface (+ clearance)."""
        torso = self.axes["torso"]
        ctrl = [(float(t), float(G.station_value(z, self.lm))) for t, z in place["diag"]["path"]]
        lam = np.linspace(0.0, 1.0, 400)
        seg = np.linspace(0, len(ctrl) - 1, 400)
        th = np.interp(seg, range(len(ctrl)), [c[0] for c in ctrl])
        zz = np.interp(seg, range(len(ctrl)), [c[1] for c in ctrl])
        centre = []
        for t, z in zip(th, zz):
            o, d, _ = torso.direction(float(z), float(t))
            centre.append(self.cast(o, d)[0])
        centre = np.array(centre)
        step = np.linalg.norm(np.diff(centre, axis=0), axis=1)
        cum = np.concatenate([[0.0], np.cumsum(step)])
        vmin, vmax = float(g[:, :, 1].min()), float(g[:, :, 1].max())
        wmid = 0.5 * (float(g[:, :, 0].min()) + float(g[:, :, 0].max()))
        out = np.zeros(g.shape[:2] + (3,))
        for j in range(g.shape[0]):
            for i in range(g.shape[1]):
                s = (g[j, i, 1] - vmin) / max(vmax - vmin, 1e-9)
                k = int(np.clip(np.searchsorted(cum, s * cum[-1]) - 1, 0, len(cum) - 2))
                f = (s * cum[-1] - cum[k]) / max(step[k], 1e-9)
                p0 = centre[k] * (1 - f) + centre[k + 1] * f
                k0, k1 = max(k - 3, 0), min(k + 4, len(centre) - 1)
                tan = centre[k1] - centre[k0]
                tan = tan / max(np.linalg.norm(tan), 1e-9)
                o, _ = torso.point(float(p0[2]))
                rad = np.array([p0[0] - o[0], p0[1] - o[1], 0.0])
                nrm = np.cross(tan, rad)
                nrm = nrm / max(np.linalg.norm(nrm), 1e-9)
                out[j, i] = self.project(p0 + nrm * (g[j, i, 0] - wmid) / 100.0)
        return out

    def place_row(self, place, us, v, row2d=None):
        """3D points for one grid row: arc-length spread of the row's u range around the shell. With
        place.inflateMax > 1, a row whose pattern width exceeds its arc on the shell is scaled out radially
        from the axis (up to inflateMax), so full pieces start less compressed and drape into large folds."""
        sk = place.get("skirt")
        if sk and v < sk["fromV"]:
            # Skirt rows: the row at fromV carried straight down and flared round the torso axis.
            base = self.place_row({**place, "skirt": None}, us, float(sk["fromV"]), row2d)
            length = (float(sk["fromV"]) - v) / 100.0
            drop = length * float(sk.get("drop", 0.93))
            out = []
            for p in base:
                o, _ = self.axes["torso"].point(float(p[2]))
                r = np.array([p[0] - o[0], p[1] - o[1], 0.0])
                q = np.array([o[0], o[1], p[2] - drop]) + r * (1.0 + float(sk["flare"]) * length)
                out.append(q)
            return np.array(out)
        cap = place.get("cap")
        if cap and "top" in cap and v > cap["fromV"]:
            return self.yoke_row(place, us, v)
        if place.get("rowNormalize"):
            # place.u is [[0, theta0], [1, theta1]]: every row, whatever its width, spans the whole range (a
            # tapered sleeve: the wrist row is narrower than the top row but still goes all the way round).
            lo, hi = float(np.min(us)), float(np.max(us))
            us = (np.asarray(us, dtype=np.float64) - lo) / max(hi - lo, 1e-9)
        u0, u1 = self.u_range(place)
        u0, u1 = min(u0, float(np.min(us))), max(u1, float(np.max(us)))
        samples = np.linspace(u0, u1, 97)
        pts = []
        for u in samples:
            o, d = self.ray(place, u, v)
            p, _ = self.cast(o, d)
            pts.append(p)
        pts = np.array(pts)
        seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
        cum = np.concatenate([[0.0], np.cumsum(seg)])
        out = []
        origins = []
        for u in us:
            frac = (u - u0) / max(u1 - u0, 1e-9)
            u_eff = float(np.interp(frac * cum[-1], cum, samples))
            o, d = self.ray(place, u_eff, v)
            p, n = self.cast(o, d)
            out.append(p + n * self.clearance)
            origins.append(o)
        out = np.array(out)
        inflate = float(place.get("inflateMax", 1.0))
        if inflate > 1.0 and row2d is not None and len(out) > 1:
            pattern = float(np.linalg.norm(np.diff(row2d, axis=0), axis=1).sum()) / 100.0
            arc = float(np.linalg.norm(np.diff(out, axis=0), axis=1).sum())
            if pattern > arc * 1.02:
                s = min(pattern / max(arc, 1e-6), inflate)
                origins = np.array(origins)
                out = origins + (out - origins) * s
        return out


# ---------- seams ----------

REF = re.compile(r"^(\w+)\.(bottom|top|left|right)\[(\d+):(\d+)\]$")


def side_ids(grid_ids, side, a, b):
    nt, ns = grid_ids.shape[0] - 1, grid_ids.shape[1] - 1
    line = {"bottom": grid_ids[0, :], "top": grid_ids[nt, :], "left": grid_ids[:, 0], "right": grid_ids[:, ns]}[side]
    if max(a, b) >= len(line):
        raise RuntimeError(f"side {side} has {len(line)} vertices; index {max(a, b)} out of range")
    return list(line[a:b + 1]) if a <= b else list(line[b:a + 1][::-1])


def resolve_ref(ref, ids):
    return [v for v, _, _ in resolve_ref_sides(ref, ids)]


def resolve_ref_sides(ref, ids):
    """[(vertex id, piece, side)] for a seam reference (one side or a list of sides)."""
    refs = ref if isinstance(ref, list) else [ref]
    out = []
    for r in refs:
        m = REF.match(r)
        if not m:
            raise RuntimeError(f"bad seam reference: {r}")
        piece, side = m.group(1), m.group(2)
        out.extend((v, piece, side) for v in side_ids(ids[piece], side, int(m.group(3)), int(m.group(4))))
    return out


def grid_where(ids):
    """vertex id -> (piece, row j, column i)."""
    where = {}
    for piece, grid in ids.items():
        for j in range(grid.shape[0]):
            for i in range(grid.shape[1]):
                where[int(grid[j, i])] = (piece, j, i)
    return where


INTO = {"top": (-1, 0), "bottom": (1, 0), "left": (0, 1), "right": (0, -1)}


def move_with_falloff(bm, ids, where, vid, side, delta, rows):
    """Move a border vertex by delta and the grid vertices behind it (into its piece) by a fading share."""
    piece, j, i = where[int(vid)]
    grid = ids[piece]
    nt, ns = grid.shape[0] - 1, grid.shape[1] - 1
    dj, di = INTO[side]
    for d in range(rows + 1):
        w = (1 - d / (rows + 1)) ** 2
        jj, ii = j + dj * d, i + di * d
        if 0 <= jj <= nt and 0 <= ii <= ns:
            bm.verts[int(grid[jj, ii])].co += delta * w


# ---------- build ----------

PATTERN_V = {}  # piece -> (nt+1, ns+1) pattern v in cm (anchors use it for their station)


def arm_root_columns(P, placer, cfg):
    """Yoke points that a torso ray carried across the arm root (ART-05h). At the height of the armpit and above,
    a ray from the torso axis toward the side passes through the deltoid and lands on the far side of the upper
    arm (x 0.31 where the torso side is at 0.19), so one row of faces spanned 9-13 cm from the side of the chest
    to the outside of the arm, and Blender cloth keeps that placed shape as its rest shape: the stretched,
    shard-prone faces under both arms. Per grid column, from the first row whose distance from the torso axis
    jumps more than jumpCm past the last row below it, every row up to (not including) the top row (the cap's
    landmark polyline, which stays) is put on the straight line between the last good row and the top row, then
    on the nearest point of the outer surface (+ clearance). The armhole edge then runs from the armpit up the
    arm root to the shoulder tip instead of jumping. Returns the number of points moved."""
    jump = float(cfg.get("jumpCm", 3.0)) / 100.0
    torso = placer.axes["torso"]
    nt, ns = P.shape[0] - 1, P.shape[1] - 1

    def radial(p):
        o, _ = torso.point(float(p[2]))
        return float(np.linalg.norm((p - o)[:2]))

    moved = 0
    for i in range(ns + 1):
        good = 0
        first = None
        for j in range(1, nt):
            if radial(P[j, i]) - radial(P[good, i]) > jump:
                first = j
                break
            good = j
        if first is None:
            continue
        a, b = P[good, i].copy(), P[nt, i].copy()
        for j in range(first, nt):
            t = (j - good) / (nt - good)
            q = a * (1 - t) + b * t
            best = None
            for tree in [placer.shell] + placer.layers:
                loc, nrm, _, dist = tree.find_nearest(Vector(q))
                if loc is not None and (best is None or dist < best[2]):
                    best = (np.array(loc), np.array(nrm), dist)
            if best is None:
                continue
            loc, nrm = best[0], best[1]
            o, _ = torso.point(float(loc[2]))
            out = loc - o
            out[2] = 0.0
            if nrm @ out < 0:
                nrm = -nrm
            P[j, i] = loc + nrm * placer.clearance
            moved += 1
    return moved


def build_panels(spec, placer, tile_cm):
    """bmesh with all pieces placed; returns (bm, ids per piece, pattern uv per vertex)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    # Face attribute piece_id (index in spec["pieces"]) survives the sim and the weld; open seams use it to
    # tell the two sides of a seam apart after welding.
    pid_layer = bm.faces.layers.int.new("piece_id")
    gi_layer = bm.faces.layers.int.new("grid_i")  # cell column / row in its piece's grid (25: regions, button anchors)
    gj_layer = bm.faces.layers.int.new("grid_j")
    ids = {}
    vcount = 0
    piece_of = []
    rows_of = []
    for pidx, (name, piece) in enumerate(spec["pieces"].items()):
        g = coons_grid(piece)
        PATTERN_V[name] = g[:, :, 1].copy()
        nt, ns = g.shape[0] - 1, g.shape[1] - 1
        grid_ids = np.zeros((nt + 1, ns + 1), dtype=np.int64)
        verts = []
        if "diag" in piece["place"]:
            P = placer.diag_grid(piece["place"], g)
        else:
            P = np.array([placer.place_row(piece["place"], g[j, :, 0], g[j, :, 1].mean(), g[j]) for j in range(nt + 1)])
        fix = (piece["place"].get("cap") or {}).get("armRoot")
        if fix:
            n_fixed = arm_root_columns(P, placer, fix)
            if n_fixed:
                state.log(f"  {name}: {n_fixed} yoke points under the arm root re-placed down their columns")
        if os.environ.get("DEBUG_PLACE"):
            for j in sorted({0, 11, 13, 14, 16, nt}):
                state.log(f"  [place] {name} row {j} v {g[j, :, 1].mean():.1f}: " + " ".join(str(tuple(round(float(c), 3) for c in P[j][i])) for i in (0, ns // 2, ns)))
        for j in range(nt + 1):
            pts = P[j]
            for i in range(ns + 1):
                verts.append(bm.verts.new(tuple(pts[i])))
                grid_ids[j, i] = vcount
                vcount += 1
                piece_of.append(name)
                rows_of.append((j, i))
        bm.verts.ensure_lookup_table()
        for j in range(nt):
            for i in range(ns):
                quad = [bm.verts[grid_ids[j, i]], bm.verts[grid_ids[j, i + 1]], bm.verts[grid_ids[j + 1, i + 1]], bm.verts[grid_ids[j + 1, i]]]
                f = bm.faces.new(quad)
                f[pid_layer] = pidx
                f[gi_layer] = i
                f[gj_layer] = j
                for loop, (jj, ii) in zip(f.loops, ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))):
                    loop[uv_layer].uv = (g[jj, ii, 0] / tile_cm, g[jj, ii, 1] / tile_cm)
        ids[name] = grid_ids
    bm.verts.ensure_lookup_table()
    return bm, ids, piece_of, rows_of


def snap_seams(bm, spec, ids):
    """Close seams before the sim, so pieces start sewn instead of being pulled together by long springs
    (long springs end in gaps that the weld turns into stretched, torn-looking triangles).
    - "snap": {"rows": N} on a seam moves side a onto side b, fading over N grid rows into a's piece
      (a sleeve top onto the armhole on the body).
    - "snap": {"rows": N, "mode": "mid"} moves both sides to their midpoint, each fading into its piece.
    - spec "seamSnap": {"rows": N, "minGapCm": g} applies "mid" to every other seam whose largest pre-sim
      gap is above g ("snap": false on a seam opts out)."""
    moved = []
    where = grid_where(ids)
    default = spec.get("seamSnap")
    for seam in spec.get("seams", []):
        snap = seam.get("snap")
        a = resolve_ref_sides(seam["a"], ids)
        b = resolve_ref_sides(seam["b"], ids)
        if snap is None and default:
            gap = max(float((bm.verts[va].co - bm.verts[vb].co).length) for (va, _, _), (vb, _, _) in zip(a, b))
            if gap * 100.0 < float(default.get("minGapCm", 1.0)):
                continue
            snap = {"rows": int(default.get("rows", 3)), "mode": "mid"}
        if not snap:
            continue
        rows = int(snap.get("rows", 4))
        mid = snap.get("mode") == "mid"
        deltas = [(bm.verts[vb].co - bm.verts[va].co).copy() for (va, _, _), (vb, _, _) in zip(a, b)]
        for (va, _, sa), (vb, _, sb), delta in zip(a, b, deltas):
            if va == vb:
                continue
            if mid:
                move_with_falloff(bm, ids, where, va, sa, delta * 0.5, rows)
                move_with_falloff(bm, ids, where, vb, sb, -delta * 0.5, rows)
            else:
                move_with_falloff(bm, ids, where, va, sa, delta, rows)
        moved.append(seam.get("name"))
    return moved


def place_anchors(bm, spec, ids, placer):
    """Anchors hold chosen seam vertices on the body during the sim (soft pins with a target), e.g. the
    breeches crotch junction and the lower centre seams, which otherwise hang as a flap between the legs.
    {"ref": "<piece>.<side>[a:b]", "theta": deg (ray from the torso axis at the vertex's station) or
     "point": "crotch" (ray down the midline from the hips), "pin": weight, "rows": falloff rows}
    Returns {vertex id: pin weight}."""
    weights = {}
    where = grid_where(ids)
    for anc in spec.get("anchors", []):
        verts = resolve_ref_sides(anc["ref"], ids)
        rows = int(anc.get("rows", 2))
        for vid, piece, side in verts:
            _, j, i = where[int(vid)]
            place = spec["pieces"][piece]["place"]
            v_cm = float(PATTERN_V[piece][j, i])
            if anc.get("point") == "crotch":
                o = np.array([0.0, placer.axes["torso"].point(placer.lm["hipZ"])[0][1], placer.lm["hipZ"]])
                hit, n = placer.cast(o, np.array([0.0, 0.0, -1.0]))
                target = hit + n * placer.clearance
            else:
                st = interp_map(placer.stations(place), v_cm)
                o, d, _ = placer.axes["torso"].direction(st, float(anc["theta"]))
                hit, n = placer.cast(o, d)
                target = hit + n * placer.clearance
            delta = Vector(target) - bm.verts[int(vid)].co
            move_with_falloff(bm, ids, where, vid, side, delta, rows)
            weights[int(vid)] = max(weights.get(int(vid), 0.0), float(anc.get("pin", 0.6)))
    return weights


def seam_pairs(spec, ids):
    pairs = []
    report = []
    for seam in spec.get("seams", []):
        a = resolve_ref(seam["a"], ids)
        b = resolve_ref(seam["b"], ids)
        if len(a) != len(b):
            raise RuntimeError(f"seam '{seam.get('name')}': {len(a)} vs {len(b)} vertices")
        pairs.extend(zip(a, b))
        report.append({"name": seam.get("name"), "vertices": len(a), "gather": bool(seam.get("gather"))})
    return pairs, report


def preweld_pairs(spec, ids):
    """Seam pairs to merge before the sim. A seam that is only sewn (springs between two loose edges) can be
    pulled open again by the colliders: in an armpit the arm and the side of the chest push the two sides
    apart (ART-05d: the shirt's left armhole opened to 24 mm and the post-sim weld left a torn notch and
    jagged folds there). A pre-welded seam is one connected mesh from the first frame, so it cannot gap.
    Spec "preWeld": true pre-welds every seam (open seams excepted, they are split after the sim); a seam's
    own "preWeld": true / false overrides the default."""
    default = bool(spec.get("preWeld", False))
    out = []
    names = []
    for seam in spec.get("seams", []):
        if seam.get("open"):
            continue
        if not seam.get("preWeld", default):
            continue
        a = resolve_ref(seam["a"], ids)
        b = resolve_ref(seam["b"], ids)
        if len(a) != len(b):
            raise RuntimeError(f"seam '{seam.get('name')}': {len(a)} vs {len(b)} vertices")
        out.extend((int(x), int(y)) for x, y in zip(a, b) if x != y)
        names.append(seam.get("name"))
    return out, names


def preweld(bm, pairs):
    """Merge the seam pairs (transitively, at their centroid) in the panel bmesh before the sim. Returns
    (remap old vertex index -> new index, max gap closed in m)."""
    n_old = len(bm.verts)
    bm.verts.ensure_lookup_table()
    lay = bm.verts.layers.int.new("pre_id")
    for i in range(n_old):
        bm.verts[i][lay] = i  # BMVert.index is not maintained while panels are built: use the lookup order
    roots = union_find(n_old, pairs)
    groups = {}
    for i, r in enumerate(roots):
        if r != i:
            groups.setdefault(r, [r]).append(i)
    targetmap = {}
    worst = 0.0
    for r, members in groups.items():
        pts = [bm.verts[i].co.copy() for i in members]
        c = sum(pts, Vector()) / len(pts)
        worst = max(worst, max((p - c).length for p in pts))
        bm.verts[r].co = c
        for i in members:
            if i != r:
                targetmap[bm.verts[i]] = bm.verts[r]
    bmesh.ops.weld_verts(bm, targetmap=targetmap)
    bm.verts.index_update()
    bm.verts.ensure_lookup_table()
    new_of = {}
    for v in bm.verts:
        new_of[v[lay]] = v.index
    remap = np.array([new_of[roots[i]] for i in range(n_old)], dtype=np.int64)
    bm.verts.layers.int.remove(lay)
    return remap, worst


def union_find(n, pairs):
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for a, b in pairs:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)
    return [find(i) for i in range(n)]


def make_object(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def setup_cloth(obj, sim, frames, has_pins):
    mod = obj.modifiers.new("Cloth", "CLOTH")
    cs = mod.settings
    cs.quality = int(sim.get("quality", 8))
    cs.mass = float(sim.get("mass", 0.3))
    cs.air_damping = float(sim.get("air", 1.0))
    cs.tension_stiffness = float(sim.get("tension", 15))
    cs.compression_stiffness = float(sim.get("compression", 15))
    cs.shear_stiffness = float(sim.get("shear", 5))
    cs.bending_stiffness = float(sim.get("bending", 0.5))
    cs.tension_damping = cs.compression_damping = cs.shear_damping = 5.0
    cs.bending_damping = 0.5
    cs.use_sewing_springs = True
    cs.sewing_force_max = float(sim.get("sewingForceMax", 3.0))
    cs.shrink_min = float(sim.get("shrink", 0.0))
    if hasattr(cs, "effector_weights"):
        cs.effector_weights.gravity = float(sim.get("gravity", 1.0))
    if has_pins:
        cs.vertex_group_mass = "pin"
        cs.pin_stiffness = 1.0
    if "shrink" in obj.vertex_groups and sim.get("patternShrink"):
        cs.vertex_group_shrink = "shrink"
        cs.shrink_min = 0.0
        cs.shrink_max = float(sim["patternShrink"].get("max", 0.45))
    col = mod.collision_settings
    col.use_collision = True
    col.collision_quality = int(sim.get("collisionQuality", 4))
    col.distance_min = float(sim.get("collisionDistance", 0.004))
    col.use_self_collision = bool(sim.get("selfCollision", False))
    col.self_distance_min = 0.003
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = frames
    return mod


def pattern_shrink_group(obj, cfg, tile_cm, pits=None):
    """sim.patternShrink (ART-05h): Blender cloth takes the placed mesh as its rest shape, so faces the placement
    stretched past their pattern size (the rows that bridge the side of the chest and the arm root under each
    arm were 4-7x their cut length) stay stretched through the sim. Per vertex, the largest pattern-to-3D stretch
    of its faces (UVs are pattern cm / tile) gives a shrink weight: rest lengths shrink by
    min(max, 1 - target / stretch) where stretch > above, so those faces pull in toward their cut size while the
    cloth collides with the body. armpitCm limits it to the underarms: full weight within that distance of the
    point under each shoulder joint (a quarter of the way to Spine2, 7 cm down), fading out by 1.5x. Applied to
    the whole shirt it took the fullness out too (sleeves 5.9 -> 1.2 cm off the arm), and R-08 wants the
    shirt very loose. Returns (vertices weighted, largest stretch)."""
    above = float(cfg.get("above", 1.3))
    target = float(cfg.get("target", 1.15))
    smax = float(cfg.get("max", 0.45))
    me = obj.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    uvl = me.uv_layers.active.data
    tile = tile_cm / 100.0
    vs = np.zeros(n)
    worst = 0.0
    for f in me.polygons:
        idx = list(f.vertices)
        P = co[idx]
        U = np.array([uvl[li].uv[:] for li in f.loop_indices]) * tile
        best = 0.0
        tris = ((0, 1, 2), (0, 2, 3)) if len(idx) == 4 else ((0, 1, 2),)
        for t in tris:
            D = np.stack([U[t[1]] - U[t[0]], U[t[2]] - U[t[0]]], -1)
            if abs(np.linalg.det(D)) < 1e-10:
                continue
            E = np.stack([P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]], -1)
            best = max(best, float(np.linalg.svd(E @ np.linalg.inv(D), compute_uv=False)[0]))
        worst = max(worst, best)
        for v in idx:
            vs[v] = max(vs[v], best)
    shrink = np.where(vs > above, np.minimum(smax, 1.0 - target / np.maximum(vs, 1e-6)), 0.0)
    if cfg.get("armpitCm") and pits:
        r = float(cfg["armpitCm"]) / 100.0
        d = np.min([np.linalg.norm(co - p, axis=1) for p in pits], axis=0)
        shrink *= np.clip((1.5 * r - d) / (0.5 * r), 0.0, 1.0)
    vg = obj.vertex_groups.new(name="shrink")
    count = 0
    for i in np.nonzero(shrink > 0)[0]:
        vg.add([int(i)], float(shrink[i] / smax), "REPLACE")
        count += 1
    return count, worst


def add_collider(obj, thickness=0.003):
    if not any(m.type == "COLLISION" for m in obj.modifiers):
        obj.modifiers.new("Collision", "COLLISION")
    obj.collision.thickness_outer = thickness
    obj.collision.thickness_inner = 0.02
    obj.collision.cloth_friction = 8.0
    obj.collision.damping = 0.6


def run_sim(obj, frames):
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = frames
    t0 = time.time()
    for f in range(1, frames + 1):
        scene.frame_set(f)
        if f % 10 == 0:
            state.log(f"    sim frame {f}/{frames} ({time.time() - t0:.0f} s)")
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = obj.data
    for m in list(obj.modifiers):
        obj.modifiers.remove(m)
    obj.data = me
    bpy.data.meshes.remove(old)
    return time.time() - t0


def weld_seams(obj, pairs):
    """Merge every seam pair (transitively) at the centroid; drop sewing edges."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    roots = union_find(len(bm.verts), pairs)
    groups = {}
    for i, r in enumerate(roots):
        groups.setdefault(r, []).append(i)
    gaps = []
    centroids = []
    targetmap = {}
    for r, members in groups.items():
        if len(members) < 2:
            continue
        pts = np.array([bm.verts[i].co[:] for i in members])
        c = pts.mean(0)
        gaps.append(float(np.linalg.norm(pts - c, axis=1).max()))
        bm.verts[r].co = Vector(c)
        centroids.append(Vector(c))
        for i in members:
            if i != r:
                targetmap[bm.verts[i]] = bm.verts[r]
    bmesh.ops.weld_verts(bm, targetmap=targetmap)
    loose = [e for e in bm.edges if not e.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="EDGES")
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges[:])
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return ({"groups": len(targetmap), "maxGapM": max(gaps) if gaps else 0.0,
             "p95GapM": float(np.percentile(gaps, 95)) if gaps else 0.0}, centroids)


def compress_layer(obj, body_bvh, cap):
    """A lower layer as the next layer will press it: every vertex farther than cap from the body moves
    in to cap (a waistcoat flattens the full shirt under it). Used for colliders and placement surfaces;
    21_fit_outfit pulls the real inner layer under the outer one the same way."""
    if cap <= 0:
        return 0
    mw = obj.matrix_world
    inv = mw.inverted()
    moved = 0
    for v in obj.data.vertices:
        co = mw @ v.co
        loc, nrm, _, dist = body_bvh.find_nearest(co)
        if loc is None or dist <= cap:
            continue
        side = (co - loc).dot(nrm)
        if side <= 0:
            continue
        v.co = inv @ (loc + (co - loc).normalized() * cap)
        moved += 1
    obj.data.update()
    return moved


def vertex_rings(bm, seeds, rings):
    """Vertices within `rings` edge steps of the seed vertices."""
    out = set(seeds)
    front = set(seeds)
    for _ in range(rings):
        nxt = set()
        for v in front:
            for e in v.link_edges:
                o = e.other_vert(v)
                if o not in out:
                    nxt.add(o)
        out |= nxt
        front = nxt
    return out


def relax_seams(obj, seam_co, rings, iterations, factor=0.5):
    """Laplacian relax of the vertices near the welded seams (not the open edges), so a weld that closed
    a gap spreads its jump over a few rows instead of leaving a crease or a stretched band."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    from mathutils.kdtree import KDTree
    kd = KDTree(len(seam_co))
    for k, p in enumerate(seam_co):
        kd.insert(p, k)
    kd.balance()
    seeds = [v for v in bm.verts if kd.find(v.co)[2] is not None and kd.find(v.co)[2] < 1e-5]
    verts = [v for v in vertex_rings(bm, seeds, rings) if not v.is_boundary]
    for _ in range(iterations):
        bmesh.ops.smooth_vert(bm, verts=verts, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(verts)


def open_seam_specs(spec):
    return [s for s in spec.get("seams", []) if s.get("open")]


def mark_open_seams(bm, spec, ids):
    """Vertex attribute seam_open = k + 1 on both sides of the k-th open seam (a buttoned front). Open seams
    are sewn and welded like any other seam during the sim and the settle, so the fronts hang closed; they are
    split again afterwards by open_seams()."""
    specs = open_seam_specs(spec)
    if not specs:
        return 0
    lay = bm.verts.layers.int.new("seam_open")
    n = 0
    for k, seam in enumerate(specs):
        for v in resolve_ref(seam["a"], ids) + resolve_ref(seam["b"], ids):
            bm.verts[int(v)][lay] = k + 1
            n += 1
    return n


def open_seams(obj, spec, body_bvh):
    """Split every open seam (a waistcoat's centre front) and lap one side over the other, so the garment
    reads as two fronts buttoned edge over edge instead of a pullover:
      "open": {"over": "a" | "b", "overlapMm": 16, "liftMm": 3, "sinkMm": 1, "rows": 3}
    The over side's edge moves half the overlap across the seam line and lifts liftMm off the under side;
    the under side's edge moves half the overlap the other way and sinks sinkMm. Both moves fade over `rows`
    vertex rings into their own piece (and along the open edges past the ends of the seam). The over side's
    seam vertices get the float attribute front_edge = 1 (trims such as buttons are placed along it).
    Returns a report per seam."""
    specs = open_seam_specs(spec)
    me = obj.data
    if not specs or "seam_open" not in me.attributes or "piece_id" not in me.attributes:
        if specs:
            raise RuntimeError("open seams: seam_open / piece_id attributes did not survive the sim")
        return []
    names = list(spec["pieces"].keys())
    bm = bmesh.new()
    bm.from_mesh(me)
    so = bm.verts.layers.int.get("seam_open")
    pid = bm.faces.layers.int.get("piece_id")
    fe = bm.verts.layers.float.get("front_edge") or bm.verts.layers.float.new("front_edge")
    reports = []
    for k, seam in enumerate(specs):
        cfg = seam["open"]
        over_ref = seam["a"] if cfg.get("over", "a") == "a" else seam["b"]
        over_piece = names.index(REF.match(over_ref[0] if isinstance(over_ref, list) else over_ref).group(1))
        chain = [e for e in bm.edges if e.verts[0][so] == k + 1 and e.verts[1][so] == k + 1
                 and len(e.link_faces) == 2 and e.link_faces[0][pid] != e.link_faces[1][pid]]
        bmesh.ops.split_edges(bm, edges=chain)
        bm.verts.ensure_lookup_table()
        seam_verts = [v for v in bm.verts if v[so] == k + 1 and v.is_boundary and v.link_faces]
        half = float(cfg.get("overlapMm", 16)) / 2000.0
        lift = float(cfg.get("liftMm", 3)) / 1000.0
        sink = float(cfg.get("sinkMm", 1)) / 1000.0
        rows = int(cfg.get("rows", 3))
        shift, normal = {}, {}
        side_of = {}
        for v in seam_verts:
            over = all(f[pid] == over_piece for f in v.link_faces)
            side_of[v] = over
            inner = [e.other_vert(v) for e in v.link_edges if not e.is_boundary]
            if not inner:
                inner = [e.other_vert(v) for e in v.link_edges]
            loc, n, _, _ = body_bvh.find_nearest(v.co)
            n = Vector(n) if loc is None or (v.co - loc).dot(n) >= 0 else -Vector(n)
            t = sum((o.co - v.co for o in inner), Vector()) / len(inner)
            t = t - n * t.dot(n)
            t = t.normalized() if t.length > 1e-9 else Vector()
            shift[v] = -t * half
            normal[v] = n * (lift if over else -sink)
            if over:
                v[fe] = 1.0
        # Fade both moves into each side (the split keeps the sides apart), ring by ring.
        done = set(seam_verts)
        front = list(seam_verts)
        for r in range(1, rows + 1):
            nxt = {}
            for v in front:
                for e in v.link_edges:
                    o = e.other_vert(v)
                    if o not in done:
                        nxt.setdefault(o, []).append(v)
            # Each ring keeps half the shift and 70 % of the lift of the ring before it.
            for o, srcs in nxt.items():
                shift[o] = sum((shift[s_] for s_ in srcs), Vector()) / len(srcs) * 0.5
                normal[o] = sum((normal[s_] for s_ in srcs), Vector()) / len(srcs) * 0.7
            done |= set(nxt)
            front = list(nxt)
        for v in shift:
            v.co += shift[v] + normal[v]
        reports.append({"name": seam.get("name"), "splitEdges": len(chain), "overVerts": sum(1 for v in side_of.values() if v),
                        "overlapMm": half * 2000.0, "liftMm": lift * 1000.0, "moved": len(shift)})
    bm.to_mesh(me)
    bm.free()
    me.update()
    return reports


def button_anchors(obj, cfg, n_orig):
    """Button anchors along the over side's front edge (vertex attribute front_edge, open_seams): each button
    is a point between two edge vertices (a0, a1 at parameter s) moved insetMm into the garment toward the
    matching inner vertices (b0, b1, fraction t). Stored as vertex indices, so 21_fit_outfit can rebuild the
    buttons on the fitted garment of any body (MHCLO keeps the vertex order).
    cfg: {"count", "topCm", "bottomCm", "insetMm", ...}. Returns a list of anchors, top to bottom."""
    me = obj.data
    if "front_edge" not in me.attributes:
        return []
    fe = np.zeros(len(me.vertices))
    me.attributes["front_edge"].data.foreach_get("value", fe)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    edge = [v for v in bm.verts if fe[v.index] > 0.99 and v.index < n_orig]
    if len(edge) < 2:
        bm.free()
        return []
    edge.sort(key=lambda v: -v.co.z)
    pts = np.array([v.co[:] for v in edge])
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    top, bottom = float(cfg.get("topCm", 1.5)) / 100.0, float(cfg.get("bottomCm", 1.0)) / 100.0
    count = int(cfg.get("count", 8))
    inset = float(cfg.get("insetMm", 9)) / 1000.0

    def inner_of(v):
        cands = [e.other_vert(v) for e in v.link_edges if e.other_vert(v).index < n_orig and fe[e.other_vert(v).index] < 0.99]
        if not cands:
            return v
        # The neighbour most across the edge line (away from both chain neighbours).
        return max(cands, key=lambda o: (o.co - v.co).length)
    out = []
    for i in range(count):
        a = top + (cum[-1] - top - bottom) * (i / max(count - 1, 1))
        k = int(np.clip(np.searchsorted(cum, a) - 1, 0, len(edge) - 2))
        s = float((a - cum[k]) / max(seg[k], 1e-9))
        a0, a1 = edge[k], edge[k + 1]
        b0, b1 = inner_of(a0), inner_of(a1)
        pa = a0.co.lerp(a1.co, s)
        pb = b0.co.lerp(b1.co, s)
        t = float(min(inset / max((pb - pa).length, 1e-6), 0.95))
        out.append({"a": [a0.index, a1.index], "b": [b0.index, b1.index], "s": round(s, 5), "t": round(t, 5)})
    bm.free()
    return out


def finish_edges(obj, cfg, tile_cm):
    """Clean, slightly thick fabric edges on every opening (hems, cuffs, necklines, welts):
    1. Taubin smoothing along each boundary loop (no shrink), so a hem is a smooth line, not sim noise.
    2. A turned hem: two new rings per boundary vertex, one rolling round the edge (radius thickMm / 2)
       and one lying hemMm back inside the garment. Smooth shading across the roll reads as cloth thickness.
    cfg: {"smoothIterations": 8, "thickMm": 3, "hemMm": 10}. Returns (boundary verts, new tris)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.active
    bnd = [v for v in bm.verts if v.is_boundary]
    nbrs = {}
    for v in bnd:
        be = [e for e in v.link_edges if e.is_boundary]
        if len(be) == 2:
            nbrs[v] = [e.other_vert(v) for e in be]
    for it in range(int(cfg.get("smoothIterations", 8))):
        for lam in (0.5, -0.53):
            new = {v: v.co + (0.5 * (a.co + b.co) - v.co) * lam for v, (a, b) in nbrs.items()}
            for v, c in new.items():
                v.co = c
    # Ease the first inner ring toward the smoothed edge so the edge row has no kink.
    ring1 = {e.other_vert(v) for v in nbrs for e in v.link_edges} - set(bnd)
    bmesh.ops.smooth_vert(bm, verts=list(ring1), factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    thick = float(cfg.get("thickMm", 3.0)) / 1000.0
    hem = float(cfg.get("hemMm", 10.0)) / 1000.0
    r = thick * 0.5
    edges = [e for e in bm.edges if e.is_boundary]
    if not edges or thick <= 0:
        bm.to_mesh(obj.data)
        bm.free()
        return len(bnd), 0, 0
    uv_of = {}
    for v in bnd:
        for lp in v.link_loops:
            uv_of[v] = lp[uv_layer].uv.copy() if uv_layer else None
            break
    frame = {}
    for v in bnd:
        n = v.normal.copy()
        inner = [e.other_vert(v) for e in v.link_edges if not e.is_boundary]
        if inner:
            t = sum((o.co - v.co for o in inner), Vector()) / len(inner)
        else:
            t = -n
        t = t - n * t.dot(n)
        if t.length < 1e-9:
            t = Vector((0, 0, 1))
        frame[v] = (n, t.normalized())
    # Ring 1: the roll (just past the edge, half way to the inside face); ring 2: the hem inside. Ring 2 is
    # put `thick` under the garment surface at its own spot (not offset along the edge normal), so on a
    # curved opening (an armhole) the strip cannot come out through the outside.
    surf = BVHTree.FromBMesh(bm)
    r1 = {v: bm.verts.new(v.co - frame[v][1] * r - frame[v][0] * r) for v in bnd}
    # The surface point hemMm in from the edge is taken on the vertex's own faces (toward its inner
    # neighbours), not the nearest point of the whole garment: where one front laps over the other, the
    # nearest surface is the other front and the strip would cut through it.
    r2 = {}
    for v in bnd:
        inner = [e.other_vert(v) for e in v.link_edges if not e.is_boundary]
        if inner:
            q = sum((o.co for o in inner), Vector()) / len(inner)
            qn = sum((o.normal for o in inner), Vector()) / len(inner)
            k = min(hem / max((q - v.co).length, 1e-6), 1.0)
            loc = v.co.lerp(q, k)
            nrm = v.normal.lerp(qn, k)
            nrm = (nrm if nrm.dot(frame[v][0]) >= 0 else -nrm).normalized()
            p = loc - nrm * thick
        else:
            p = v.co - frame[v][0] * thick + frame[v][1] * hem
            loc, nrm, _, _ = surf.find_nearest(p)
            if loc is not None:
                nrm = nrm if nrm.dot(frame[v][0]) >= 0 else -nrm
                p = loc - nrm * thick
        r2[v] = bm.verts.new(p)
    new_faces = []
    for e in edges:
        a, b = e.verts
        # Wind the strip opposite to the garment face on this edge, so normals stay consistent.
        f0 = e.link_faces[0]
        loop = next(lp for lp in f0.loops if lp.edge == e)
        if loop.vert is a:
            a, b = b, a
        for ring_a, ring_b, prev_a, prev_b in ((r1[a], r1[b], a, b), (r2[a], r2[b], r1[a], r1[b])):
            try:
                f = bm.faces.new((prev_a, prev_b, ring_b, ring_a))
            except ValueError:
                continue
            f.smooth = True
            new_faces.append((f, (prev_a, prev_b, ring_b, ring_a)))
    # Repair: where the turned strip cuts through the garment (a tight curve or a fold near the opening) the
    # inside shows through the outside in saw-tooth patches, which reads as a torn edge. Triangle-level test
    # (BVH overlap of the garment with itself; faces sharing a vertex are skipped); every strip face that
    # intersects anything gets its inner ring pulled back toward the roll, until nothing intersects.
    strip = {f for f, _ in new_faces}
    r2_src = {r2[v]: v for v in bnd}
    repaired = 0
    for _ in range(int(cfg.get("repairPasses", 8))):
        bm.faces.index_update()
        bm.faces.ensure_lookup_table()
        tree = BVHTree.FromBMesh(bm)
        bad = set()
        for i, j in tree.overlap(tree):
            for f in (bm.faces[i], bm.faces[j]):
                if f in strip:
                    bad.update(v for v in f.verts if v in r2_src)
        if not bad:
            break
        for v in bad:
            v.co = r1[r2_src[v]].co.lerp(v.co, 0.55)
        repaired += len(bad)
    if uv_layer:
        src = {**{r1[v]: v for v in bnd}, **{r2[v]: v for v in bnd}}
        du = hem * 100.0 / tile_cm
        r2set = set(r2.values())
        for f, vs in new_faces:
            for lp, vv in zip(f.loops, vs):
                base = uv_of.get(src.get(vv, vv))
                if base is None:
                    continue
                lp[uv_layer].uv = base + Vector((0.0, du if vv in r2set else 0.0))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(bnd), 2 * len(new_faces), repaired


def untangle(obj, body_bvh, cfg, min_off):
    """Smooth out folds that pass through the garment itself. A fold that crosses itself (a sleeve root buckled
    in the armpit, a seat crumpled under the centre back) renders as jagged shards; a fold that does not is
    just cloth. Each pass finds self-intersecting triangle pairs (BVH overlap, neighbours skipped), takes their
    vertices plus `rings` vertex rings, Laplacian-smooths them `iterations` times (open edges stay; the turned
    hem smooths them later) and keeps them outside the body. Stops when nothing intersects or after `passes`.
    cfg: {"passes": 12, "rings": 2, "iterations": 3, "factor": 0.5}. Returns (pairs before, pairs after, verts moved)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    passes = int(cfg.get("passes", 12))
    rings = int(cfg.get("rings", 2))
    iters = int(cfg.get("iterations", 3))
    factor = float(cfg.get("factor", 0.5))
    first = None
    count = 0
    touched = set()
    for _ in range(passes + 1):
        tree = BVHTree.FromBMesh(bm)
        pairs = tree.overlap(tree)
        count = len(pairs)
        if first is None:
            first = count
        if not pairs or _ == passes:
            break
        seeds = set()
        for i, j in pairs:
            seeds.update(bm.faces[i].verts)
            seeds.update(bm.faces[j].verts)
        verts = [v for v in vertex_rings(bm, seeds, rings) if not v.is_boundary]
        touched.update(v.index for v in verts)
        for _k in range(iters):
            bmesh.ops.smooth_vert(bm, verts=verts, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for v in verts:
            loc, nrm, _i, _d = body_bvh.find_nearest(v.co)
            if loc is not None and (v.co - loc).dot(nrm) < min_off:
                v.co = loc + nrm * min_off
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return first or 0, count, len(touched)


def fix_penetration(obj, body_bvh, min_off):
    """Vertices inside (or nearer than min_off to) the body are pushed out along the body normal."""
    me = obj.data
    moved = 0
    worst = 0.0
    for v in me.vertices:
        loc, nrm, _, dist = body_bvh.find_nearest(v.co)
        if loc is None:
            continue
        side = (v.co - loc).dot(nrm)
        if side < min_off:
            worst = max(worst, min_off - side)
            v.co = loc + nrm * min_off
            moved += 1
    me.update()
    return moved, worst


def outward_normals(obj, axes):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # recalc makes them consistent; flip all if most point toward the nearest axis.
    torso = axes["torso"]
    score = 0.0
    for f in bm.faces:
        c = np.array(f.calc_center_median())
        p, _ = torso.point(c[2])
        score += float(np.dot(np.array(f.normal), c - p))
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()


def open_boundary_points(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    pts = [v.co[:] for v in bm.verts if v.is_boundary]
    bm.free()
    return np.array(pts) if pts else np.zeros((0, 3))


def covered_body_verts(basemesh, body_ids, garment, margin, max_gap):
    """Body vertices hidden by the garment: a ray along the body normal hits the garment within max_gap,
    and the vertex is farther than margin from every garment opening (boundary)."""
    gco = G.mesh_coords(garment)
    gbvh = BVHTree.FromPolygons([tuple(x) for x in gco], [tuple(p.vertices) for p in garment.data.polygons])
    bnd = open_boundary_points(garment)
    from mathutils.kdtree import KDTree
    kd = KDTree(len(bnd))
    for i, p in enumerate(bnd):
        kd.insert(p, i)
    kd.balance()
    me = basemesh.data
    mw = basemesh.matrix_world
    covered = []
    for i in body_ids:
        v = me.vertices[int(i)]
        co = mw @ v.co
        n = (mw.to_3x3() @ v.normal).normalized()
        hit = gbvh.ray_cast(co + n * 0.0005, n, max_gap)
        if hit[0] is None:
            continue
        if len(bnd) and kd.find(co)[2] < margin:
            continue
        covered.append(int(i))
    return covered


def build_fit(spec, basemesh, axes, lm, body_bvh, over_objs, tile_cm):
    """Method 'fit' (knit garments): copy the body's lower-leg and foot surface, close the toes, offset it,
    and lift it over the knee band of the 'over' layers. UVs: cylindrical around the leg axis with the
    seam at fit.seamAngleDeg (the back of the leg), u and v in cm / tile."""
    fit = spec["fit"]
    top = G.station_value(fit["top"], lm)
    off = fit.get("offsetMm", 2.0) / 1000.0
    me = basemesh.data
    co = G.mesh_coords(basemesh)
    nrm = np.array([basemesh.matrix_world.to_3x3() @ v.normal for v in me.vertices])
    inside = np.zeros(len(me.vertices), dtype=bool)
    inside[:G.BODY_VERTS] = co[:G.BODY_VERTS, 2] < top + 0.04  # cut cleanly at `top` below
    faces = [tuple(p.vertices) for p in me.polygons if all(inside[v] for v in p.vertices)]
    used = sorted({v for f in faces for v in f})
    remap = {v: i for i, v in enumerate(used)}
    pos = co[used] + nrm[used] * off
    side = np.sign(co[used, 0])
    # Close the toes: Laplacian smoothing of the low foot vertices, then keep them outside the body.
    low = co[used, 2] < lm["groundZ"] + fit.get("toeSmoothBelowM", 0.06)
    nb = [set() for _ in used]
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            nb[remap[a]].add(remap[b])
            nb[remap[b]].add(remap[a])
    for _ in range(int(fit.get("toeSmoothIterations", 10))):
        new = pos.copy()
        for i in np.nonzero(low)[0]:
            if nb[i]:
                new[i] = 0.5 * pos[i] + 0.5 * pos[list(nb[i])].mean(0)
        pos = new
    for i in range(len(pos)):
        loc, n, _, _ = body_bvh.find_nearest(Vector(pos[i]))
        if loc is not None and (Vector(pos[i]) - loc).dot(n) < off:
            pos[i] = np.array(loc + n * off)
    # Over the knee band: vertices behind an 'over' layer go to its outside.
    lifted = 0
    over_off = fit.get("overOffsetMm", 2.5) / 1000.0
    for o in over_objs:
        oco = G.mesh_coords(o)
        tree = BVHTree.FromPolygons([tuple(x) for x in oco], [tuple(p.vertices) for p in o.data.polygons])
        for i in range(len(pos)):
            loc, n, _, dist = tree.find_nearest(Vector(pos[i]))
            if loc is None or dist > 0.04:
                continue
            axis = axes["leg_L" if side[i] > 0 else "leg_R"]
            p_ax, _ = axis.point(float(pos[i][2]))
            outward = np.array(loc) - p_ax
            n = np.array(n)
            if n @ outward < 0:
                n = -n
            if (pos[i] - np.array(loc)) @ n < over_off:
                pos[i] = np.array(loc) + n * over_off
                lifted += 1
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    bv = [bm.verts.new(tuple(p)) for p in pos]
    seam = fit.get("seamAngleDeg", 180.0)
    theta = np.zeros(len(pos))
    radius = np.zeros(len(pos))
    along = np.zeros(len(pos))
    for i, p in enumerate(pos):
        axis = axes["leg_L" if side[i] > 0 else "leg_R"]
        o, d, f, lat = axis.frame(float(p[2]))
        r = p - o
        theta[i] = (math.degrees(math.atan2(r @ lat, r @ f)) - seam) % 360.0
        radius[i] = np.linalg.norm(r - d * (r @ d))
        along[i] = float(p[2])
    for fverts in faces:
        ids = [remap[v] for v in fverts]
        face = bm.faces.new([bv[i] for i in ids])
        th = theta[ids].copy()
        if th.max() - th.min() > 180:
            th[th < 180] += 360.0
        for loop, i, t in zip(face.loops, ids, th):
            u_cm = math.radians(t) * radius[i] * 100.0
            v_cm = (along[i] - lm["groundZ"]) * 100.0
            loop[uv].uv = (u_cm / tile_cm, v_cm / tile_cm)
    # Clean welt: cut each leg with a plane across the leg axis at `top` (the body's face loops would give
    # a jagged crown), so the knitted top is one smooth ring; finish_edges then rolls it into a welt.
    bm.verts.ensure_lookup_table()
    cut = 0
    for sgn, leg in ((1, "leg_L"), (-1, "leg_R")):
        p_ax, d_ax = axes[leg].point(top)
        d_ax = Vector(d_ax)
        if d_ax.z < 0:
            d_ax = -d_ax
        geom = ([v for v in bm.verts if v.co.x * sgn > 0] + [e for e in bm.edges if all(v.co.x * sgn > 0 for v in e.verts)]
                + [f for f in bm.faces if all(v.co.x * sgn > 0 for v in f.verts)])
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(p_ax), plane_no=d_ax, clear_outer=True, dist=1e-5)
        cut += len([g for g in res["geom_cut"] if isinstance(g, bmesh.types.BMVert)])
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    obj = make_object(spec["id"], bm)
    bm.free()
    return obj, {"lifted": lifted, "topZ": top, "weltCutVerts": cut}



# ---------- regions and extracted facings (25 only) ----------

def tag_regions(obj, spec):
    """spec.regions {name: {"piece", "cols": [c0, c1], "rows": [r0, r1]}}: faces of that piece's grid cells (columns
    c0..c1, rows r0..r1, inclusive) get the int face attribute `region` = 1 + the region's index in the spec (0 =
    none). The attribute survives the edge pass and goes into <id>.blend, where an 'extract' garment (facings
    cut from this coat's own faces) finds it. Cuts along grid lines give exact straight edges."""
    regions = spec.get("regions")
    if not regions:
        return {}
    names = list(spec["pieces"].keys())
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    pid = bm.faces.layers.int.get("piece_id")
    gi = bm.faces.layers.int.get("grid_i")
    gj = bm.faces.layers.int.get("grid_j")
    reg = bm.faces.layers.int.get("region") or bm.faces.layers.int.new("region")
    counts = {}
    for f in bm.faces:
        f[reg] = 0
        for k, (rname, rc) in enumerate(regions.items()):
            if names[f[pid]] == rc["piece"] and rc["cols"][0] <= f[gi] <= rc["cols"][1] and rc["rows"][0] <= f[gj] <= rc["rows"][1]:
                f[reg] = k + 1
                counts[rname] = counts.get(rname, 0) + 1
                break
    bm.to_mesh(obj.data)
    bm.free()
    return counts


def build_extract(spec, tile_cm):
    """Method 'extract': a facing garment cut from another garment's tagged region faces (lapels and cuffs of the
    coat): the faces are copied, offset offsetMm along the vertex normals, so they lie exactly on the coat and
    their edges are the coat's grid lines. gridButtons anchors (vertex indices of this mesh) are returned."""
    ex = spec["extract"]
    src_id = ex["from"]
    src_spec = state.read_json(os.path.join(state.SPECS_DIR, "garments", f"{src_id}.json"))
    reg_names = list(src_spec["regions"].keys())
    wanted = {reg_names.index(r) + 1 for r in ex["regions"]}
    with bpy.data.libraries.load(os.path.join(WORK, src_id, f"{src_id}.blend"), link=False) as (src_lib, dst_lib):
        dst_lib.objects = [src_id]
    src = dst_lib.objects[0]
    bpy.context.scene.collection.objects.link(src)
    me = src.data
    for name in ("region", "piece_id", "grid_i", "grid_j"):
        if name not in me.attributes:
            raise RuntimeError(f"{src_id}: face attribute {name} missing in its .blend (rebuild it with 25)")
    n = len(me.polygons)
    arr = {}
    for name in ("region", "piece_id", "grid_i", "grid_j"):
        a = np.zeros(n, dtype=np.int32)
        me.attributes[name].data.foreach_get("value", a)
        arr[name] = a
    names = list(src_spec["pieces"].keys())
    faces = [p for p in me.polygons if int(arr["region"][p.index]) in wanted]
    if not faces:
        raise RuntimeError(f"{spec['id']}: no faces in regions {sorted(wanted)} of {src_id}")
    used = sorted({v for p in faces for v in p.vertices})
    remap = {v: i for i, v in enumerate(used)}
    off = float(ex.get("offsetMm", 2.5)) / 1000.0
    uvl = me.uv_layers.active
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    verts = [bm.verts.new(tuple(np.array(me.vertices[v].co[:]) + np.array(me.vertices[v].normal[:]) * off)) for v in used]
    grid_vert = {}
    for p in faces:
        f = bm.faces.new([verts[remap[v]] for v in p.vertices])
        for loop, lsrc in zip(f.loops, p.loop_indices):
            loop[uv].uv = uvl.data[lsrc].uv
        if len(p.vertices) == 4:
            pc = names[int(arr["piece_id"][p.index])]
            i0, j0 = int(arr["grid_i"][p.index]), int(arr["grid_j"][p.index])
            for (di, dj), v in zip(((0, 0), (1, 0), (1, 1), (0, 1)), p.vertices):
                grid_vert[(pc, i0 + di, j0 + dj)] = remap[v]
    bm.verts.ensure_lookup_table()
    obj = make_object(spec["id"], bm)
    bm.free()
    bpy.data.objects.remove(src, do_unlink=True)
    buttons = []
    gb = spec.get("gridButtons") or []
    for cfg in (gb if isinstance(gb, list) else [gb]):
        piece, cols, (r_top, r_bot), count = cfg["piece"], cfg["cols"], cfg["rows"], int(cfg["count"])
        for k in range(count):
            jf = r_top + (r_bot - r_top) * (k / max(count - 1, 1))
            lo, hi = min(r_top, r_bot), max(r_top, r_bot)
            j0 = int(np.clip(math.floor(jf), lo, hi - 1))
            s_ = float(jf - j0)
            for c in cols:
                c0 = int(math.floor(c))
                t_ = float(c - c0)
                try:
                    a0, a1 = grid_vert[(piece, c0, j0)], grid_vert[(piece, c0, j0 + 1)]
                    b0, b1 = (grid_vert[(piece, c0 + 1, j0)], grid_vert[(piece, c0 + 1, j0 + 1)]) if t_ > 0 else (a0, a1)
                except KeyError:
                    raise RuntimeError(f"gridButtons: no grid vertex at {piece} col {c0}..{c0 + 1} rows {j0}..{j0 + 1}")
                buttons.append({"a": [a0, a1], "b": [b0, b1], "s": round(s_, 5), "t": round(t_, 5)})
    return obj, {"extractedFaces": len(faces), "extractedVerts": len(used), "from": src_id, "buttons": buttons}


# ---------- procedural headwear (25 only) ----------

def build_procedural(spec, co, lm, tile_cm):
    """Method 'procedural': rigid headwear built from the character's head size (ART-07). spec.procedural:
      {"kind": "cocked_hat", "part": "body" | "tape", ...}  three-cornered hat, black felt (body) or its white
          worsted binding (tape: the outer ring of the brim, offset 1.2 mm), crown + brim as one shell, 2.5 mm thick
      {"kind": "light_cap", ...}  light-company leather cap: skull dome, short peak, raised front
    Dimensions come from the head (vertices above the neck): ellipse a x b at the hat line, top of head z_top.
    Coordinates are Blender world: front is -Y, up is +Z, the wearer's left is +X. Quads only (MPFB clothes)."""
    pr = spec["procedural"]
    head = co[:G.BODY_VERTS]
    head = head[head[:, 2] > lm["neckZ"] + 0.03]
    z_top = float(head[:, 2].max())
    kind = pr["kind"]
    NP = int(pr.get("around", 48))
    z0 = z_top - float(pr.get("lineBelowTopM", 0.095))
    slab = head[(head[:, 2] > z0 - 0.02) & (head[:, 2] < z0 + 0.02)]
    cx, cy = 0.5 * (slab[:, 0].min() + slab[:, 0].max()), 0.5 * (slab[:, 1].min() + slab[:, 1].max())
    a = 0.5 * (slab[:, 0].max() - slab[:, 0].min()) + float(pr.get("clearanceM", 0.014))
    b = 0.5 * (slab[:, 1].max() - slab[:, 1].min()) + float(pr.get("clearanceM", 0.014))
    state.log(f"  head: top z {z_top:.3f}, hat line z {z0:.3f}, ellipse {a * 100:.1f} x {b * 100:.1f} cm at ({cx:.3f}, {cy:.3f})")
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    phis = [2 * math.pi * i / NP for i in range(NP)]
    # phi = 0 at the front (-Y), increasing toward +X (the wearer's left)
    ring_pos = lambda ph, ra, rb: (cx + ra * math.sin(ph), cy - rb * math.cos(ph))  # noqa: E731
    rings = []   # (list of verts, list of (u, v) per vertex) from the crown top down to the brim edge
    uvs = []

    def add_ring(points, v_cm):
        vs = [bm.verts.new(p_) for p_ in points]
        rings.append(vs)
        uvs.append(v_cm)

    if kind == "cocked_hat":
        hc = float(pr.get("crownM", 0.105))
        taper = float(pr.get("crownTaper", 0.90))
        # crown: from the dome centre outward and down to the hat line
        top_r = [0.0, 0.35, 0.7]
        add_ring([(cx, cy, z0 + hc + 0.012)] * NP, 0.0)
        for f in top_r[1:]:
            ra, rb = a * taper * f, b * taper * f
            add_ring([(*ring_pos(ph, ra, rb), z0 + hc + 0.012 * (1 - f * f)) for ph in phis], 1.0 + f * 3)
        for k in range(0, 5):
            t = k / 4.0
            sc = taper + (1 - taper) * t
            add_ring([(*ring_pos(ph, a * sc, b * sc), z0 + hc * (1 - t)) for ph in phis], 5.0 + hc * 100 * t)
        # brim: corners at phi = 0, 120, 240 degrees; mid-edges folded up
        corner_r, mid_r = float(pr.get("cornerRadiusM", 0.170)), float(pr.get("midRadiusM", 0.100))
        lift = float(pr.get("liftM", 0.070))
        nb = int(pr.get("brimRings", 7))
        for k in range(1, nb + 1):
            rho = k / nb
            pts = []
            for ph in phis:
                m = (1 + math.cos(3 * ph)) / 2   # 1 at the corners, 0 at the mid-edges
                R = mid_r + (corner_r - mid_r) * m ** 1.4
                ra = a + rho * (R - a)
                rb = b + rho * (R - b)
                up = lift * (1 - m ** 0.8) * rho ** 2.2
                pts.append((*ring_pos(ph, ra, rb), z0 + up))
            add_ring(pts, 5.0 + hc * 100 + rho * 9)
    elif kind == "light_cap":
        hc = float(pr.get("heightM", 0.125))
        z0c = z_top - float(pr.get("lineBelowTopM", 0.085))
        add_ring([(cx, cy, z0c + hc)] * NP, 0.0)
        steps = [(0.30, 0.975), (0.60, 0.90), (0.82, 0.78), (0.95, 0.60), (1.0, 0.45)]
        # dome rings top-down, then vertical sides
        for f, hh in steps:
            add_ring([(*ring_pos(ph, a * f * 1.02, b * f * 1.02), z0c + hc * hh) for ph in phis], 1.0 + f * 4)
        for k in range(1, 5):
            t = k / 4.0
            pts = []
            for ph in phis:
                front = max(0.0, math.cos(ph)) ** 6 if abs(ph) < math.pi / 2 or abs(ph - 2 * math.pi) < math.pi / 2 else 0.0
                bump = float(pr.get("frontRiseM", 0.018)) * front * (1 - t * 0.5)
                pts.append((*ring_pos(ph, a * 1.02 + bump, b * 1.02 + bump), z0c + hc * 0.45 * (1 - t)))
            add_ring(pts, 5.0 + t * 4)
        # peak: a short visor at the front, sloping down
        nb = 4
        for k in range(1, nb + 1):
            rho = k / nb
            pts = []
            for ph in phis:
                front = max(0.0, math.cos(ph)) if (ph < math.pi / 2 or ph > 3 * math.pi / 2) else 0.0
                ext = float(pr.get("peakM", 0.055)) * front ** 1.5 * rho
                pts.append((*ring_pos(ph, a * 1.02 + ext, b * 1.02 + ext), z0c - 0.012 * rho * front))
            add_ring(pts, 9.0 + rho * 5)
    else:
        raise RuntimeError(f"procedural kind {kind}")
    bm.verts.ensure_lookup_table()
    urad = a * 100.0
    for r0, r1, v0, v1 in zip(rings[:-1], rings[1:], uvs[:-1], uvs[1:]):
        for i in range(NP):
            j = (i + 1) % NP
            quad = [r0[i], r0[j], r1[j], r1[i]]
            if len({id(q) for q in quad}) < 3:
                continue
            try:
                f = bm.faces.new([q for k_, q in enumerate(quad) if k_ == 0 or quad[k_] is not quad[k_ - 1]] if len({id(q) for q in quad}) < 4 else quad)
            except ValueError:
                continue
            us = [i, i + 1, i + 1, i]
            vs = [v0, v0, v1, v1]
            uvs_f = [(us[k_] / NP * 2 * math.pi * urad / tile_cm, vs[k_] / tile_cm * 1.0) for k_ in range(4)]
            if len(f.loops) == 4:
                for loop, uv_ in zip(f.loops, uvs_f):
                    loop[uvl].uv = uv_
            else:
                for loop, uv_ in zip(f.loops, uvs_f[:len(f.loops)]):
                    loop[uvl].uv = uv_
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    # the rings run top to bottom with phi increasing toward +X: make the top face of the shell point up
    bm.faces.ensure_lookup_table()
    top_f = max(bm.faces, key=lambda f_: f_.calc_center_median().z)
    if top_f.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    part = pr.get("part", "body")
    if part == "tape":
        # the outer binding: faces of the last brim rings only, copied 1.2 mm out
        keep = []
        zmid = z0 + 0.0
        outer = {v for r in rings[-2:] for v in r}
        for f in list(bm.faces):
            if not all(v in outer for v in f.verts):
                keep.append(f)
        bmesh.ops.delete(bm, geom=keep, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    me_bm = bm
    obj = make_object(spec["id"], me_bm)
    me_bm.free()
    # shell thickness (closed solid, outward normals)
    thick = float(pr.get("thicknessM", 0.0025)) if part != "tape" else float(pr.get("tapeThicknessM", 0.0055))
    if thick > 0:  # 0: a single sheet (the double-sided material shows both faces; half the triangles)
        mod = obj.modifiers.new("Solidify", "SOLIDIFY")
        mod.thickness = thick
        mod.offset = -1.0 if part != "tape" else 0.0
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    tilt = math.radians(float(pr.get("tiltForwardDeg", 4.0)))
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


def render_preview(obj, others, basemesh, fabric, path, headwear=False):
    """Review render: body grey, garment in its preview colour, lower layers hidden; front, side, back, 3/4
    and a close-up of the upper front (openings and edges)."""
    cam = G.setup_preview_scene()
    obj.data.materials.append(G.simple_material(f"{obj.name}_preview", fabric["previewRgb"], 0.85, 0.5 if fabric.get("sheen") else 0.0))
    for o in others:
        o.hide_render = True
    skin = G.simple_material("body_preview", (0.55, 0.45, 0.4), 0.6)
    basemesh.data.materials.clear()
    basemesh.data.materials.append(skin)
    for m in list(basemesh.modifiers):
        if m.type == "COLLISION":
            basemesh.modifiers.remove(m)
    if headwear:
        hd = (0.0, -0.04, 1.62)
        G.render_views(cam, path, [("front", 0, hd, 1.0), ("side", 90, hd, 1.0), ("back", 180, hd, 1.0), ("three_q", 35, hd, 1.0), ("top", 12, (0.0, -0.04, 1.66), 0.8)], res=(420, 520))
        return
    G.render_views(cam, path, [("front", 0), ("side", 90), ("back", 180), ("three_q", 35), ("close", 20, (0.03, 0, 1.18), 1.1)])


def write_mhmat(path, name, rgb):
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(f"# Material for {name} (American Revolution: Campaign garment pipeline)\n")
        fh.write(f"name {name}\n")
        fh.write("diffuseColor {:.4f} {:.4f} {:.4f}\n".format(*rgb))
        fh.write("shininess 0.1\n")


def main():
    args = state.script_args()
    gid = args.get("id") or "shirt_linen"
    spec_path = os.path.join(state.SPECS_DIR, "garments", f"{gid}.json")
    spec = state.read_json(spec_path)
    for key in ("sim", "drape"):  # experiments: --sim '{"bending": 40, "patternShrink": null}' (null deletes a key); not for the pipeline run
        if args.get(key):
            for k, v in json.loads(args[key]).items():
                if v is None:
                    spec[key].pop(k, None)
                else:
                    spec[key][k] = v
    fabrics = state.read_json(os.path.join(state.SPECS_DIR, "fabrics.json"))
    fabric = fabrics["fabrics"][spec["fabric"]]
    char_spec = state.read_json(os.path.join(state.SPECS_DIR, "characters", f"{spec['drape']['character']}.json"))
    out_dir = os.path.join(WORK, gid)
    os.makedirs(out_dir, exist_ok=True)
    t_start = time.time()

    G.clear_scene()
    HumanService, TargetService, ClothesService, Mhclo = G.mpfb()
    basemesh, rig = G.build_human(char_spec)
    co = G.mesh_coords(basemesh)
    lm, bp = G.landmarks(rig, co)
    axes = G.build_axes(bp, lm)
    tights_ids = G.group_members(basemesh, "helper-tights")
    body_ids = np.arange(G.BODY_VERTS)
    shell_bvh, shell_faces = G.bvh_for_group(basemesh, tights_ids, co)
    body_bvh, _ = G.bvh_for_group(basemesh, body_ids, co)
    state.log(f"  body {char_spec['id']}: landmarks " + ", ".join(f"{k} {v:.3f}" for k, v in lm.items()))

    # Lower layers (already built): colliders for the sim and outer surfaces for the placement rays.
    others = []
    for other in spec["drape"].get("collideWith", []) + spec["drape"].get("over", []):
        path = os.path.join(WORK, other, f"{other}.obj")
        if not os.path.exists(path):
            raise RuntimeError(f"lower layer {other}: {path} missing (build it first)")
        bpy.ops.wm.obj_import(filepath=path, forward_axis="NEGATIVE_Z", up_axis="Y")
        o = bpy.context.selected_objects[0]
        o.name = f"layer_{other}"
        others.append(o)
    cap = float(spec["drape"].get("compressLowerMm", 0)) / 1000.0
    if cap > 0:
        for o in others:
            if o.name[len("layer_"):] in spec["drape"].get("collideWith", []):
                state.log(f"  {o.name}: {compress_layer(o, body_bvh, cap)} verts pressed to {cap * 1000:.0f} mm from the body")
    layer_bvhs = [BVHTree.FromPolygons([tuple(x) for x in G.mesh_coords(o)], [tuple(p.vertices) for p in o.data.polygons])
                  for o in others]

    tile_cm = float(fabric["tileCm"])
    pairs, seam_report, pin_ids, sim_s, weld, fit_info = [], [], [], 0.0, {}, None
    method = spec.get("method")
    overlay = method == "overlay"  # placed on the outer layers (collar, belts, stock): no sewing, no cloth sim
    if method == "extract":
        obj, fit_info = build_extract(spec, tile_cm)
        state.log(f"  extract: {fit_info['extractedFaces']} faces from {fit_info['from']} regions {spec['extract']['regions']}, "
                  f"{len(fit_info['buttons'])} button anchors")
    elif method == "procedural":
        obj, fit_info = build_procedural(spec, co, lm, tile_cm)
        state.log(f"  procedural {fit_info['kind']}: {len(obj.data.vertices)} verts, {len(obj.data.polygons)} faces")
    elif method == "fit":
        obj, fit_info = build_fit(spec, basemesh, axes, lm, body_bvh, others, tile_cm)
        state.log(f"  fit: {len(obj.data.vertices)} verts, {len(obj.data.polygons)} quads, top z {fit_info['topZ']:.3f}, {fit_info['lifted']} verts lifted over {', '.join(o.name for o in others) or 'nothing'}")
    else:
        clearance = float(spec["drape"].get("clearanceM", 0.01))
        # With compressLowerMm the lower layers lie within cap of the body: place on the body shell pushed out
        # by cap instead of on the layers' own (sim-noisy) surfaces, which carried the shirt's armpit folds
        # into the waistcoat armhole.
        if cap > 0:
            placer = Placer(axes, lm, shell_bvh, body_bvh, clearance + cap, [])
        else:
            placer = Placer(axes, lm, shell_bvh, body_bvh, clearance, layer_bvhs)
        bm, ids, piece_of, rows_of = build_panels(spec, placer, tile_cm)
        n_open = mark_open_seams(bm, spec, ids)
        snapped = snap_seams(bm, spec, ids)
        if n_open:
            state.log(f"  open seams: {n_open} seam verts tagged (sewn and welded for the sim, split afterwards)")
        if snapped:
            state.log(f"  snapped before the sim: {', '.join(snapped)}")
        anchor_w = place_anchors(bm, spec, ids, placer)
        if anchor_w:
            state.log(f"  anchors: {len(anchor_w)} verts held on the body")
        # Snapping and anchors can push vertices into the body (a sleeve top snapped into the armpit); the
        # collider then ejects them on the wrong side and tears the seam open. Start everything outside.
        pre = 0
        for v in bm.verts:
            loc, nrm, _, _ = body_bvh.find_nearest(v.co)
            if loc is not None and (v.co - loc).dot(nrm) < clearance * 0.5:
                v.co = loc + nrm * clearance
                pre += 1
        if pre:
            state.log(f"  pre-sim: {pre} verts moved out of the body")
        pairs, seam_report = seam_pairs(spec, ids)
        # pins: {"piece", "rows": [r0, r1], "cols": [c0, c1] (optional)}: grid rows (and columns) held in place.
        pin_rows = {}
        for pin in spec.get("pins", []):
            pin_rows.setdefault(pin["piece"], []).append((tuple(pin["rows"]), tuple(pin.get("cols", (0, 10 ** 6)))))
        pin_ids = [i for i in range(len(bm.verts)) if any(r0 <= rows_of[i][0] <= r1 and c0 <= rows_of[i][1] <= c1
                                                          for (r0, r1), (c0, c1) in pin_rows.get(piece_of[i], []))]
        pre_pairs, pre_names = preweld_pairs(spec, ids)
        if pre_pairs:
            remap, pre_gap = preweld(bm, pre_pairs)
            pairs = [(int(remap[a]), int(remap[b])) for a, b in pairs]
            ids = {k: remap[g] for k, g in ids.items()}
            pin_ids = sorted({int(remap[i]) for i in pin_ids})
            anchor_w = {int(remap[k]): w for k, w in anchor_w.items()}
            state.log(f"  pre-welded before the sim: {len(pre_names)} seams, {len(pre_pairs)} pairs (max move {pre_gap * 1000:.1f} mm)")
        # Sewing springs: loose edges between seam partners (skip pairs that are already the same vertex).
        for a, b in pairs:
            if a != b:
                va, vb = bm.verts[a], bm.verts[b]
                if bm.edges.get((va, vb)) is None:
                    bm.edges.new((va, vb))
        obj = make_object(gid, bm)
        bm.free()
        nverts = len(obj.data.vertices)
        state.log(f"  panels: {len(spec['pieces'])} pieces, {nverts} verts, {len(obj.data.polygons)} quads, {len(pairs)} seam pairs")
        if args.get("panels-only"):
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"{gid}.panels.blend"), compress=True)
            if args.get("no-render"):
                state.log("  panels-only: saved panels.blend (no render)")
                return
            cam = G.setup_preview_scene()
            obj.data.materials.append(G.simple_material(f"{gid}_preview", fabric["previewRgb"], 0.85))
            for o in others:
                o.hide_render = True
            G.render_views(cam, os.path.join(out_dir, "panels.png"), [("front", 0), ("side", 90), ("back", 180), ("three_q", 35), ("top", 20, (0.15, 0, 1.35), 1.2)])
            state.log("  panels-only: saved panels.blend")
            return

        if not overlay:
            if pin_ids or anchor_w:
                vg = obj.vertex_groups.new(name="pin")
                if pin_ids:
                    vg.add(pin_ids, 1.0, "REPLACE")
                for vid, w in anchor_w.items():
                    if vid not in set(pin_ids):
                        vg.add([vid], w, "REPLACE")
                pin_ids = sorted(set(pin_ids) | set(anchor_w))

            # Colliders: the body (helpers masked by MPFB's modifier) and the lower layers.
            # With compressLowerMm the lower layers lie within cap of the body, so the body collider is thickened
            # to cap + 2 mm and the layers are not colliders themselves: coplanar layers and their open edges
            # (a breeches waistband) snag the cloth into a crease (the ART-05c/d waist line).
            # The tights helper (it bridges the seat cleft and the crotch, as breeches do) is a second collider of
            # the same thickness, so a skirt hem hangs over the seat instead of falling into the cleft.
            # drape.tightsCollider (ART-05f): the tights helper as a collider without pressed layers too. Breeches
            # draped on the bare body fell into the seat cleft, and the fullness of the seat crumpled into a knot
            # under the seat where the centre back meets the inseams.
            def tights_collider(thickness):
                used = sorted({v for f in shell_faces for v in f})
                remap = {v: i for i, v in enumerate(used)}
                tme = bpy.data.meshes.new("tights_collider")
                tme.from_pydata([tuple(co[v]) for v in used], [], [tuple(remap[v] for v in f) for f in shell_faces])
                tobj = bpy.data.objects.new("tights_collider", tme)
                bpy.context.scene.collection.objects.link(tobj)
                tobj.hide_render = True
                add_collider(tobj, thickness)
            if cap > 0:
                add_collider(basemesh, cap + 0.002)
                tights_collider(cap + 0.002)
            else:
                add_collider(basemesh)
                if spec["drape"].get("tightsCollider"):
                    tights_collider(0.003)
                for o in others:
                    add_collider(o, 0.002)
            frames = int(spec["drape"].get("frames", 60))
            if spec["sim"].get("patternShrink"):
                pits = [bp[f"{sd}Arm"][0] * 0.75 + bp["Spine2"][0] * 0.25 + np.array([0.0, 0.0, -0.07]) for sd in ("Left", "Right")]
                n_sh, worst_st = pattern_shrink_group(obj, spec["sim"]["patternShrink"], tile_cm, pits)
                state.log(f"  pattern shrink: {n_sh} verts weighted (largest placed stretch {worst_st:.2f}x)")
            setup_cloth(obj, spec["sim"], frames, bool(pin_ids))
            state.log(f"  sim: {frames} frames, quality {spec['sim'].get('quality', 8)}, {len(pin_ids)} pinned verts, colliders: "
                      + (f"body and tights helper + {(cap + 0.002) * 1000:.0f} mm (lower layers pressed inside it)" if cap > 0
                         else f"body{', tights helper' if spec['drape'].get('tightsCollider') else ''}{''.join(', ' + o.name for o in others)}"))
            sim_s = run_sim(obj, frames)
            co_sim = G.mesh_coords(obj, world=False)
            k = 0
            for rep in seam_report:
                seg = pairs[k:k + rep["vertices"]]
                d = [float(np.linalg.norm(co_sim[pa] - co_sim[pb])) for pa, pb in seg]
                rep["maxGapMm"] = round(max(d) * 1000, 1)
                if rep["maxGapMm"] > 10:
                    pa = seg[int(np.argmax(d))][0]
                    pw, jw, iw = grid_where(ids)[int(pa)]
                    rep["worstAt"] = f"{pw} row {jw} col {iw}"
                k += rep["vertices"]
            state.log("  seam gaps after sim (mm): " + ", ".join(f"{r['name']} {r['maxGapMm']}{' at ' + str(r['worstAt']) if 'worstAt' in r else ''}" for r in seam_report if r["maxGapMm"] > 3))
            # Pre-welded seams are relaxed like welded ones: a seam that joins a full piece to a narrower ring (a
            # gathered sleeve top on a dropped-shoulder armhole) pinches in under the cloth on both sides of it.
            pre_co = [Vector(co_sim[a]) for a in sorted({a for a, b in pairs if a == b})]
            weld, seam_co = weld_seams(obj, pairs)
            seam_co = list(seam_co) + pre_co
            state.log(f"  sim {sim_s:.0f} s; welded {weld['groups']} seam verts (max gap {weld['maxGapM'] * 1000:.1f} mm, p95 {weld['p95GapM'] * 1000:.1f} mm)")
            rel = spec.get("seamRelax", {"rings": 3, "iterations": 4})
            if rel and seam_co:
                n = relax_seams(obj, seam_co, int(rel.get("rings", 3)), int(rel.get("iterations", 4)))
                state.log(f"  seam relax: {n} verts near welded seams")
            settle = int(spec["drape"].get("settleFrames", 0))
            if settle:
                # Second short sim on the welded mesh: the seams are closed now and the cloth relaxes round them.
                if "shrink" in obj.vertex_groups:
                    obj.vertex_groups.remove(obj.vertex_groups["shrink"])  # the settle's rest shape is the shrunk drape
                setup_cloth(obj, {**spec["sim"], "sewingForceMax": 0.0}, settle, "pin" in obj.vertex_groups)
                sim_s += run_sim(obj, settle)
                state.log(f"  settle: {settle} frames on the welded mesh")
    post = spec.get("postSmooth")
    if post:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        inner = [v for v in bm.verts if not v.is_boundary]
        for _ in range(int(post.get("iterations", 2))):
            bmesh.ops.smooth_vert(bm, verts=inner, factor=float(post.get("factor", 0.5)), use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(obj.data)
        bm.free()
    dec = spec.get("decimate")
    if dec:
        # triangle budget (ART-07): collapse the dense knit-style copy of the leg before the untangle and the hem roll
        n_before = len(obj.data.polygons)
        mod = obj.modifiers.new("Decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = float(dec["ratio"])
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        state.log(f"  decimate x{dec['ratio']}: {n_before} -> {len(obj.data.polygons)} faces")
    ut = spec.get("untangle")
    if ut:
        u0, u1, un = untangle(obj, body_bvh, ut, float(ut.get("minOffMm", 3.0)) / 1000.0)
        state.log(f"  untangle: self-intersecting pairs {u0} -> {u1} ({un} verts smoothed)")
    open_report = open_seams(obj, spec, body_bvh) if method not in ("fit", "extract", "procedural") else []
    for rep in open_report:
        state.log(f"  open seam '{rep['name']}': {rep['splitEdges']} edges split, over side lapped {rep['overlapMm']:.0f} mm "
                  f"and lifted {rep['liftMm']:.1f} mm ({rep['moved']} verts moved)")
    region_counts = tag_regions(obj, spec) if method not in ("fit", "extract", "procedural") else {}
    if region_counts:
        state.log(f"  regions tagged: {region_counts}")
    n_orig = len(obj.data.vertices)
    edge_cfg = spec.get("edges", {"smoothIterations": 8, "thickMm": 3.0, "hemMm": 10.0})
    edge_info = {}
    if edge_cfg:
        nb, nt, nrep = finish_edges(obj, edge_cfg, tile_cm)
        edge_info = {"boundaryVerts": nb, "hemTris": nt, "hemVertsRepaired": nrep}
        state.log(f"  edges: {nb} boundary verts smoothed, turned hem +{nt} tris, {nrep} hem verts pulled back out of the garment")
    if len({len(p.vertices) for p in obj.data.polygons}) > 1:
        # MPFB clothes need one face type; a plane cut (stocking welt) leaves tris and n-gons among quads.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
        bm.to_mesh(obj.data)
        bm.free()
    moved, worst = fix_penetration(obj, body_bvh, 0.002)
    outward_normals(obj, axes)
    for p in obj.data.polygons:
        p.use_smooth = True
    state.log(f"  penetration fix: {moved} verts pushed out (worst {worst * 1000:.1f} mm)")
    gco = G.mesh_coords(obj)
    gtree = BVHTree.FromPolygons([tuple(x) for x in gco], [tuple(p.vertices) for p in obj.data.polygons])
    self_isect = len(gtree.overlap(gtree))
    state.log(f"  self-intersections (triangle pairs, neighbours skipped): {self_isect}")
    trims = {"verts": len(obj.data.vertices)}
    if spec.get("buttons"):
        trims["buttons"] = fit_info["buttons"] if method == "extract" else button_anchors(obj, spec["buttons"], n_orig)
        state.log(f"  buttons: {len(trims['buttons'])} anchors along the front edge")
        if len(trims["buttons"]) != int(spec["buttons"].get("count", 0)):
            raise RuntimeError(f"buttons: {len(trims['buttons'])} anchors, expected {spec['buttons'].get('count')}")

    # MHCLO: one vertex group shared with the basemesh, delete group of hidden body vertices.
    for v in list(obj.vertex_groups):
        obj.vertex_groups.remove(v)
    obj.vertex_groups.new(name="body").add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    del_cfg = spec.get("deleteBody", {})
    covered = covered_body_verts(basemesh, body_ids, obj, del_cfg.get("marginCm", 4) / 100.0, del_cfg.get("maxGapCm", 8) / 100.0)
    del_name = f"Delete_{gid}"
    if del_name in basemesh.vertex_groups:
        basemesh.vertex_groups.remove(basemesh.vertex_groups[del_name])
    basemesh.vertex_groups.new(name=del_name).add(covered, 1.0, "REPLACE")
    state.log(f"  delete group: {len(covered)} body verts hidden")

    if args.get("draft"):
        # Diagnostic: the finished drape without the MHCLO (the slow part); nothing in work/ is replaced.
        if not args.get("no-render"):
            render_preview(obj, others, basemesh, fabric, os.path.join(out_dir, "draft.png"), method == "procedural")
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"{gid}.draft.blend"), compress=True)
        state.log(f"  draft: saved {gid}.draft.blend (no MHCLO written)")
        return

    from bl_ext.blender_org.mpfb.entities.objectproperties import GeneralObjectProperties
    GeneralObjectProperties.set_value("object_type", "Clothes", entity_reference=obj)
    obj.parent = None
    props = {"name": gid, "description": spec["name"], "author": "American Revolution: Campaign art pipeline",
             "license": "Project-original (pattern after uniforms-and-clothing.md R-08)", "homepage": ""}
    report = ClothesService.mesh_is_valid_as_clothes(obj, basemesh)
    if not report["all_checks_ok"]:
        raise RuntimeError(f"not valid as MPFB clothes: {report}")
    t0 = time.time()
    mhclo = ClothesService.create_mhclo_from_clothes_matching(basemesh, obj, properties_dict=props, delete_group=del_name)
    mhclo.material = f"{gid}.mhmat"
    mhclo_path = os.path.join(out_dir, f"{gid}.mhclo")
    write_mhmat(os.path.join(out_dir, f"{gid}.mhmat"), gid, fabric["previewRgb"])
    ref_scale = ClothesService.get_reference_scale(basemesh)
    mhclo.write_mhclo(mhclo_path, reference_scale=ref_scale, also_export_mhmat=False)
    state.log(f"  MHCLO written ({time.time() - t0:.0f} s): {state.rel(mhclo_path)}")

    # Refit check: load the .mhclo back onto the same body; vertices must land where the drape put them.
    fitted = HumanService.add_mhclo_asset(mhclo_path, basemesh, asset_type="Clothes", subdiv_levels=0,
                                          material_type="NONE", set_up_rigging=False)
    a = G.mesh_coords(obj)
    b = G.evaluated_coords(fitted)
    refit_err = float(np.linalg.norm(a - b, axis=1).max()) if len(a) == len(b) else None
    bpy.data.objects.remove(fitted, do_unlink=True)
    state.log(f"  refit on the drape body: max error {refit_err * 1000 if refit_err is not None else -1:.2f} mm")

    info = {
        "id": gid,
        "fabric": spec["fabric"],
        "drapeCharacter": char_spec["id"],
        "verts": len(obj.data.vertices),
        "quads": len(obj.data.polygons),
        "tris": G.triangles(obj),
        "seams": seam_report,
        "weld": weld,
        "pinned": len(pin_ids),
        "simSeconds": round(sim_s, 1),
        "penetrationFixed": moved,
        "penetrationWorstMm": round(worst * 1000, 2),
        "deleteVerts": len(covered),
        "refitMaxErrorMm": round(refit_err * 1000, 3) if refit_err is not None else None,
        "fit": fit_info,
        "edges": edge_info,
        "openSeams": open_report,
        "selfIntersections": self_isect,
        "buttons": len(trims.get("buttons", [])),
        "landmarks": lm,
        "seconds": round(time.time() - t_start, 1),
    }

    if not args.get("no-render"):
        render_preview(obj, others, basemesh, fabric, os.path.join(out_dir, "preview.png"), method == "procedural")

    blend = os.path.join(out_dir, f"{gid}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
    build_json = os.path.join(out_dir, f"{gid}.build.json")
    state.write_json(build_json, info)
    # Trims sidecar (vertex anchors on this garment's MHCLO mesh) for 21_fit_outfit; always written.
    trims_json = os.path.join(out_dir, f"{gid}.trims.json")
    state.write_json(trims_json, trims)
    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        outs = [mhclo_path, os.path.join(out_dir, f"{gid}.obj"), build_json, trims_json]
        state.mark_done(step_key, step_hash, outputs={state.rel(p): state.describe_output(p) for p in outs},
                        info={"verts": info["verts"], "simSeconds": info["simSeconds"], "deleteVerts": len(covered)})
    state.log(f"{STEP}: {gid} OK ({info['verts']} verts, {info['seconds']} s)")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
