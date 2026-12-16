"""ART-11 environment generator helpers (Blender bmesh). Metres, Z up; the glTF export turns that into Y up
with the building front (-Y here) facing +Z in three.js.

MB is a mesh builder: faces carry a material name `<texture>` or `<texture>__<paint>` (paints in
specs/env/materials.json). UVs are world scale (metres / tileM) so every wall, roof and rail shows its texture
at the right density, whatever the part's size."""
import math
import random

import bmesh
import bpy
from mathutils import Vector

# Sash atlas cells (2x2): index -> pattern name; see 51_env_textures.mjs
ATLAS = {"6x6": 0, "9x6": 1, "12x12": 2, "4x4": 3}


def tex_of(mat):
    return mat.split("__")[0]


class MB:
    def __init__(self, name, tiles, seed=1):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.mats = []
        self.tiles = tiles
        self.rnd = random.Random(seed)
        self.off = (self.rnd.random(), self.rnd.random())

    def mi(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def face(self, pts, n=None, mat="boards", mode="auto", rot=False, off=None, uvs=None, smooth=False):
        pts = [Vector(p) for p in pts]
        key = lambda q: tuple(round(c, 5) for c in q)
        uvmap = {key(p): uv for p, uv in zip(pts, uvs)} if uvs is not None else None
        try:
            f = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
        except ValueError:
            return None
        if n is not None:
            n = Vector(n)
            f.normal_update()  # a freshly made bmesh face carries no normal until updated
            if f.normal.dot(n) < 0:
                f.normal_flip()
        else:
            f.normal_update()
            n = f.normal.copy()
        f.material_index = self.mi(mat)
        f.smooth = smooth
        tu, tv = self.tiles[tex_of(mat)]
        ox, oy = off if off is not None else self.off
        for loop in f.loops:
            p = loop.vert.co
            if uvs is not None:
                u, v = uvmap[key(p)]
            elif mode == "box":
                ax = max(range(3), key=lambda i: abs(n[i]))
                a, b = [(1, 2), (0, 2), (0, 1)][ax]
                u, v = p[a] / tu + ox, p[b] / tv + oy
            else:
                if abs(n.z) > 0.9:
                    ud, vd = Vector((1, 0, 0)), Vector((0, 1, 0))
                else:
                    vd = Vector((0, 0, 1)) - n * n.z
                    vd.normalize()
                    ud = vd.cross(n)
                u, v = p.dot(ud) / tu + ox, p.dot(vd) / tv + oy
                if rot:
                    u, v = v, u
            loop[self.uv].uv = (u, v)
        return f

    def box(self, c, s, mat="boards", rotz=0.0, rotx=0.0, sides=None, skip=(), mode="auto", rot=False):
        """Axis-aligned box centre c, size s, rotated about X then Z. sides maps '+x','-x','+y','-y','+z','-z' to a material."""
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        cz, sz = math.cos(rotz), math.sin(rotz)
        cx_, sx_ = math.cos(rotx), math.sin(rotx)

        def tr(p):
            x, y, z = p
            y, z = y * cx_ - z * sx_, y * sx_ + z * cx_
            x, y = x * cz - y * sz, x * sz + y * cz
            return (c[0] + x, c[1] + y, c[2] + z)

        quads = {
            "+x": ([(hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz), (hx, -hy, hz)], (1, 0, 0)),
            "-x": ([(-hx, hy, -hz), (-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz)], (-1, 0, 0)),
            "+y": ([(hx, hy, -hz), (-hx, hy, -hz), (-hx, hy, hz), (hx, hy, hz)], (0, 1, 0)),
            "-y": ([(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)], (0, -1, 0)),
            "+z": ([(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)], (0, 0, 1)),
            "-z": ([(-hx, hy, -hz), (hx, hy, -hz), (hx, -hy, -hz), (-hx, -hy, -hz)], (0, 0, -1)),
        }
        for k, (pts, n) in quads.items():
            if k in skip:
                continue
            m = (sides or {}).get(k, mat)
            nn = Vector(tr(n)) - Vector(c)
            self.face([tr(p) for p in pts], nn, m, mode=mode, rot=rot)

    def prism(self, p0, p1, r, sides=8, mat="timber", caps=True, taper=1.0):
        """Log from p0 to p1 with radius r (r*taper at p1). UV: u across (circumference), v along the length."""
        a, b = Vector(p0), Vector(p1)
        d = b - a
        L = d.length
        d.normalize()
        up = Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0))
        e1 = d.cross(up)
        e1.normalize()
        e2 = d.cross(e1)
        tu, tv = self.tiles[tex_of(mat)]
        ring = lambda base, rad: [base + (e1 * math.cos(2 * math.pi * i / sides) + e2 * math.sin(2 * math.pi * i / sides)) * rad for i in range(sides)]
        ra, rb = ring(a, r), ring(b, r * taper)
        for i in range(sides):
            j = (i + 1) % sides
            nrm = (e1 * math.cos(math.pi * (2 * i + 1) / sides) + e2 * math.sin(math.pi * (2 * i + 1) / sides))
            u0, u1 = i * 2 * math.pi * r / sides / tu, (i + 1) * 2 * math.pi * r / sides / tu
            vo = self.off[1]
            self.face([ra[i], ra[j], rb[j], rb[i]], nrm, mat, uvs=[(u0, vo), (u1, vo), (u1, vo + L / tv), (u0, vo + L / tv)])
        if caps:
            self.face(list(reversed(ra)), -d, mat, mode="box")
            self.face(rb, d, mat, mode="box")

    def slab(self, y0, z0, y1, z1, x0, x1, thick, over_lo, over_hi, mat_top, mat_edge=None, rot=False):
        """Roof slab between profile points (y0,z0) and (y1,z1) (the TOP surface line), extruded x0..x1."""
        d = Vector((0, y1 - y0, z1 - z0))
        L = d.length
        d.normalize()
        n = Vector((0, -d.z, d.y))
        if n.z < 0:
            n = -n
        lo = Vector((0, y0, z0)) - d * over_lo
        hi = Vector((0, y1, z1)) + d * over_hi
        t = n * thick
        X = lambda p, x: Vector((x, p.y, p.z))
        me = mat_edge or mat_top
        topq = [X(lo, x0), X(lo, x1), X(hi, x1), X(hi, x0)]
        self.face(topq, n, mat_top, rot=rot)
        self.face([p - t for p in reversed(topq)], -n, me)
        self.face([X(lo, x0), X(lo - t, x0), X(lo - t, x1), X(lo, x1)], -d, me)
        self.face([X(hi, x1), X(hi - t, x1), X(hi - t, x0), X(hi, x0)], d, me)
        self.face([X(lo, x1), X(lo - t, x1), X(hi - t, x1), X(hi, x1)], (1, 0, 0), me)
        self.face([X(hi, x0), X(hi - t, x0), X(lo - t, x0), X(lo, x0)], (-1, 0, 0), me)

    def sash(self, pts, n, pattern, depth_pts=None):
        """Window quad (4 pts bottom-left, bottom-right, top-right, top-left) textured from the sash atlas."""
        ci = ATLAS[pattern]
        c, r = ci % 2, ci // 2
        e = 0.006
        u0, u1 = c * 0.5 + e, c * 0.5 + 0.5 - e
        v0, v1 = 1 - (r + 1) * 0.5 + e, 1 - r * 0.5 - e
        return self.face(pts, n, "window", uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    def build(self, name=None):
        mesh = bpy.data.meshes.new(name or self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in self.mats:
            mesh.materials.append(material(m))
        obj = bpy.data.objects.new(name or self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj

    def tris(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)


_MATS = {}


def material(name):
    if name not in _MATS:
        m = bpy.data.materials.new(f"env_{name}")
        m.use_nodes = True
        _MATS[name] = m
    return _MATS[name]


def wall_rect(mb, P0, ud, vd, n, w, h, openings, mat, rot=False, off=None):
    """Wall plane from P0 along ud (width w) and vd (height h) with rectangular holes (u0,v0,u1,v1), outward normal n."""
    P0, ud, vd = Vector(P0), Vector(ud), Vector(vd)
    pt = lambda u, v: P0 + ud * u + vd * v
    us = sorted({0.0, w} | {o[0] for o in openings} | {o[2] for o in openings})
    vs = sorted({0.0, h} | {o[1] for o in openings} | {o[3] for o in openings})
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            if us[i + 1] - us[i] < 1e-4 or vs[j + 1] - vs[j] < 1e-4:
                continue
            cu, cv = (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2
            if any(o[0] < cu < o[2] and o[1] < cv < o[3] for o in openings):
                continue
            mb.face([pt(us[i], vs[j]), pt(us[i + 1], vs[j]), pt(us[i + 1], vs[j + 1]), pt(us[i], vs[j + 1])], n, mat, rot=rot, off=off)


def opening_unit(mb, P0, ud, vd, n, u0, v0, u1, v1, kind, trim, sash="6x6", recess=0.14, cut=True, door_mat=None, sill=True, lod=0, shutter=None):
    """Frame, reveals, sash or door for one opening. cut=False applies the unit on a solid wall (gable ends, LOD1)."""
    P0, ud, vd, n = Vector(P0), Vector(ud), Vector(vd), Vector(n)
    pt = lambda u, v, d=0.0: P0 + ud * u + vd * v - n * d
    w, h = u1 - u0, v1 - v0
    if lod >= 1:
        if kind == "win":
            mb.sash([pt(u0, v0, -0.02), pt(u1, v0, -0.02), pt(u1, v1, -0.02), pt(u0, v1, -0.02)], n, sash)
        else:
            mb.face([pt(u0, v0, -0.02), pt(u1, v0, -0.02), pt(u1, v1, -0.02), pt(u0, v1, -0.02)], n, door_mat or "boards__door_green", rot=False)
        return
    d = recess if cut else 0.0
    pro = 0.0 if cut else 0.03  # glass plane offset when applied
    if cut:
        # reveals (jambs and head) in trim; the sill is a sloped board below a window
        mb.face([pt(u0, v0, 0), pt(u0, v1, 0), pt(u0, v1, d), pt(u0, v0, d)], ud, trim)
        mb.face([pt(u1, v0, 0), pt(u1, v0, d), pt(u1, v1, d), pt(u1, v1, 0)], -ud, trim)
        mb.face([pt(u0, v1, 0), pt(u1, v1, 0), pt(u1, v1, d), pt(u0, v1, d)], -vd, trim)
        if kind == "win":
            mb.face([pt(u0, v0, 0), pt(u0, v0, d), pt(u1, v0, d), pt(u1, v0, 0)], vd, trim)
    if kind == "win":
        mb.sash([pt(u0, v0, d - pro), pt(u1, v0, d - pro), pt(u1, v1, d - pro), pt(u0, v1, d - pro)], n, sash)
    else:
        # plank door leaf, set back
        c = P0 + ud * (u0 + w / 2) + vd * (v0 + h / 2) - n * (d + 0.03)
        ang = math.atan2(ud.y, ud.x)
        mb.box(c, (w, 0.06, h), door_mat or "boards__door_green", rotz=ang, skip=())
    cw = 0.09 if kind == "win" else 0.11
    cp = 0.035
    # casing: two jambs and a head board around the opening, standing proud of the wall
    ang = math.atan2(ud.y, ud.x)
    cc = lambda u, v, d_=cp / 2: P0 + ud * u + vd * v + n * d_
    mb.box(cc(u0 - cw / 2, v0 + h / 2), (cw, cp, h + cw), trim, rotz=ang)
    mb.box(cc(u1 + cw / 2, v0 + h / 2), (cw, cp, h + cw), trim, rotz=ang)
    mb.box(cc(u0 + w / 2, v1 + cw / 2, cp / 2 + 0.01), (w + 2 * cw + 0.06, cp + 0.02, cw * 1.1), trim, rotz=ang)
    if kind == "win" and sill:
        mb.box(cc(u0 + w / 2, v0 - 0.025, 0.05), (w + 2 * cw + 0.04, 0.1, 0.05), trim, rotz=ang)
    if kind == "win" and shutter and lod == 0:
        # board shutters folded back against the wall beside the opening (one leaf each side, half the window wide)
        sw = max(0.3, w / 2 - 0.02)
        for u in (u0 - cw - sw / 2 - 0.02, u1 + cw + sw / 2 + 0.02):
            mb.box(cc(u, v0 + h / 2, 0.02), (sw, 0.03, h + 0.02), shutter, rotz=ang, skip=("+y", "+x", "-x", "+z", "-z"), mode="box")
    if kind == "barndoor":
        # Z brace on the leaf: two horizontal battens and a diagonal
        base = P0 + ud * (u0 + w / 2) + vd * (v0 + h / 2) - n * (d + 0.03) + n * 0.04
        for dz in (-h * 0.38, h * 0.38):
            mb.box(base + vd * dz, (w - 0.1, 0.03, 0.16), door_mat or "boards__weathered_brown", rotz=ang)
    if kind == "door":
        # stone step
        mb.box(P0 + ud * (u0 + w / 2) + n * 0.3 + vd * 0.1 - vd * 0.0, (w + 0.5, 0.6, 0.2), "stone", rotz=ang, mode="box")


def mesh_solid(mb, verts, faces, centre, mat, smooth=True, mode="box"):
    """Shared-vertex mesh (rocks, round logs): faces oriented away from `centre`, optional smooth shading."""
    bv = [mb.bm.verts.new(Vector(v)) for v in verts]
    tu, tv = mb.tiles[tex_of(mat)]
    for fi in faces:
        pts = [bv[i].co for i in fi]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        cen = sum(pts, Vector()) / len(pts)
        order = list(fi)
        if n.dot(cen - Vector(centre)) < 0:
            order.reverse()
            n = -n
        try:
            f = mb.bm.faces.new([bv[i] for i in order])
        except ValueError:
            continue
        f.material_index = mb.mi(mat)
        f.smooth = smooth
        nn = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        ax = max(range(3), key=lambda i: abs(nn[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        for loop in f.loops:
            p = loop.vert.co
            loop[mb.uv].uv = (p[a] / tu + mb.off[0], p[b] / tv + mb.off[1])


def rock(mb, c, size, yaw, rnd, seg=7, rings=3, mat="stone", flat_bottom=0.55, flat_top=None, tilt=0.12):
    """Low-poly fieldstone: noisy ellipsoid, flattened base (and top for cap stones), smooth shaded."""
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
    verts = []
    cz, sz_ = math.cos(yaw), math.sin(yaw)
    tx, ty = (rnd.random() - 0.5) * tilt, (rnd.random() - 0.5) * tilt
    def put(lx, ly, lz):
        lz2 = lz + ly * tx + lx * ty
        verts.append((c[0] + lx * cz - ly * sz_, c[1] + lx * sz_ + ly * cz, c[2] + lz2))
    put(0, 0, sz * (flat_top if flat_top else 1.0) * (0.9 + 0.2 * rnd.random()))
    for r in range(1, rings):
        phi = math.pi * r / rings
        for i in range(seg):
            th = 2 * math.pi * (i + 0.5 * (r % 2)) / seg
            k = 0.88 + 0.24 * rnd.random()
            # superellipsoid (exponent 0.55): squarer, blockier fieldstone than a plain ellipsoid
            sp = lambda v: math.copysign(abs(v) ** 0.55, v)
            x, y, z = sp(math.sin(phi) * math.cos(th)) * sx * k, sp(math.sin(phi) * math.sin(th)) * sy * k, sp(math.cos(phi)) * sz * (0.9 + 0.2 * rnd.random())
            if z < -sz * flat_bottom:
                z = -sz * flat_bottom
            if flat_top and z > sz * flat_top:
                z = sz * flat_top
            put(x, y, z)
    put(0, 0, -sz * flat_bottom)
    faces = []
    for i in range(seg):
        faces.append((0, 1 + i, 1 + (i + 1) % seg))
    for r in range(rings - 2):
        for i in range(seg):
            a, b = 1 + r * seg + i, 1 + r * seg + (i + 1) % seg
            faces.append((a, a + seg, b + seg, b))
    last = 1 + (rings - 2) * seg
    bot = len(verts) - 1
    for i in range(seg):
        faces.append((bot, last + (i + 1) % seg, last + i))
    mesh_solid(mb, verts, faces, c, mat, True)
