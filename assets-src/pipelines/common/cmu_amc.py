"""CMU Graphics Lab motion-capture reader (ASF skeleton + AMC motion), pure Python.

Used by 30_retarget_anim.py for sources of kind "cmu-amc" (mocap.cs.cmu.edu, per-trial files
fetched by 00_fetch_sources.mjs). No Blender import here, so it also runs in plain Python for
clip scouting.

ASF/AMC semantics (Acclaim): each bone has a direction and length in the global rest frame,
an `axis` (Euler XYZ, degrees) giving its local frame C, and dof rotations M per frame.
World rotation relative to rest: R_b = R_parent * C_b * M_b * C_b^-1, with Euler XYZ meaning
R = Rz * Ry * Rx (X applied first). A bone starts where its parent ends; the root starts at
the root translation. Units: ASF `length 0.45` means 1 unit = 1/0.45 inch.

Axes: CMU is Y-up and the rest pose faces +Z with the subject's left on +X. `to_blender`
maps (x, y, z) -> (x, -z, y): Z-up, facing -Y, left on +X (the hero rig's convention).
"""

import math

INCH = 0.0254


def _rx(a):
    c, s = math.cos(a), math.sin(a)
    return [[1, 0, 0], [0, c, -s], [0, s, c]]


def _ry(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, 0, s], [0, 1, 0], [-s, 0, c]]


def _rz(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def tr(a):
    return [[a[j][i] for j in range(3)] for i in range(3)]


def mv(a, v):
    return [a[i][0] * v[0] + a[i][1] * v[1] + a[i][2] * v[2] for i in range(3)]


def euler_xyz(x, y, z):
    """Degrees -> R = Rz * Ry * Rx."""
    return mul(_rz(math.radians(z)), mul(_ry(math.radians(y)), _rx(math.radians(x))))


IDENT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]


def parse_asf(path):
    lines = [ln.strip() for ln in open(path, encoding="latin-1")]
    bones = {}
    hier = {}
    scale = INCH / 0.45
    root_order = ["TX", "TY", "TZ", "RX", "RY", "RZ"]
    root_axis = [0.0, 0.0, 0.0]
    section = None
    cur = None
    for ln in lines:
        if not ln or ln.startswith("#"):
            continue
        if ln.startswith(":"):
            section = ln.split()[0]
            if section == ":units":
                pass
            continue
        tok = ln.split()
        if section == ":units" and tok[0] == "length":
            scale = INCH / float(tok[1])
        elif section == ":root":
            if tok[0] == "order":
                root_order = [t.upper() for t in tok[1:]]
            elif tok[0] == "orientation":
                root_axis = [float(t) for t in tok[1:4]]
        elif section == ":bonedata":
            if tok[0] == "begin":
                cur = {"dof": [], "axis": [0.0, 0.0, 0.0], "dir": [0.0, 0.0, 0.0], "length": 0.0}
            elif tok[0] == "end":
                bones[cur["name"]] = cur
                cur = None
            elif cur is not None:
                if tok[0] == "name":
                    cur["name"] = tok[1]
                elif tok[0] == "direction":
                    cur["dir"] = [float(t) for t in tok[1:4]]
                elif tok[0] == "length":
                    cur["length"] = float(tok[1])
                elif tok[0] == "axis":
                    cur["axis"] = [float(t) for t in tok[1:4]]
                elif tok[0] == "dof":
                    cur["dof"] = [t.lower() for t in tok[1:]]
        elif section == ":hierarchy":
            if tok[0] in ("begin", "end"):
                continue
            hier[tok[0]] = tok[1:]
    parent = {}
    for p, kids in hier.items():
        for k in kids:
            parent[k] = p
    for name, b in bones.items():
        b["parent"] = parent.get(name, "root")
        b["C"] = euler_xyz(*b["axis"])
        b["Cinv"] = tr(b["C"])
    order = []

    def walk(n):
        for k in hier.get(n, []):
            order.append(k)
            walk(k)
    walk("root")
    rootC = euler_xyz(*root_axis)
    return {"bones": bones, "order": order, "scale": scale, "rootOrder": root_order,
            "rootC": rootC, "rootCinv": tr(rootC), "children": hier}


def parse_amc(path):
    frames = []
    cur = None
    for ln in open(path, encoding="latin-1"):
        ln = ln.strip()
        if not ln or ln.startswith("#") or ln.startswith(":"):
            continue
        tok = ln.split()
        if len(tok) == 1 and tok[0].isdigit():
            cur = {}
            frames.append(cur)
            continue
        if cur is not None:
            cur[tok[0]] = [float(t) for t in tok[1:]]
    return frames


def pose(asf, fr):
    """One AMC frame -> {bone: (R world-from-rest 3x3, start, end)} in CMU axes, metres.
    'root' gets (R, pos, pos)."""
    s = asf["scale"]
    rv = fr.get("root", [0.0] * 6)
    t = [0.0, 0.0, 0.0]
    r = [0.0, 0.0, 0.0]
    for i, ch in enumerate(asf["rootOrder"]):
        v = rv[i] if i < len(rv) else 0.0
        if ch[0] == "T":
            t["XYZ".index(ch[1])] = v * s
        else:
            r["XYZ".index(ch[1])] = v
    R0 = mul(asf["rootC"], mul(euler_xyz(*r), asf["rootCinv"]))
    out = {"root": (R0, t, t)}
    for name in asf["order"]:
        b = asf["bones"][name]
        Rp, _, pend = out[b["parent"]]
        rot = [0.0, 0.0, 0.0]
        vals = fr.get(name, [])
        for i, d in enumerate(b["dof"]):
            if i < len(vals) and d in ("rx", "ry", "rz"):
                rot["xyz".index(d[1])] = vals[i]
        R = mul(Rp, mul(b["C"], mul(euler_xyz(*rot), b["Cinv"])))
        d = mv(R, b["dir"])
        L = b["length"] * s
        end = [pend[k] + L * d[k] for k in range(3)]
        out[name] = (R, pend, end)
    return out


def rest(asf):
    return pose(asf, {})


# Y-up (CMU) -> Z-up (Blender): (x, y, z) -> (x, -z, y)
P = [[1, 0, 0], [0, 0, -1], [0, 1, 0]]
PT = tr(P)


def to_blender_vec(v):
    return [v[0], -v[2], v[1]]


def to_blender_rot(R):
    return mul(P, mul(R, PT))
