"""facepaint.py: painted face variation for the pool heads' colour maps (ART-15). Own work.

Used by 60_export_gltf.py (spec skinTextureFixes entry {"type": "faceDetail", ...}); needs bpy and numpy.
"""

import bpy
import numpy as np

def _bary_attr_image(tri_uv, tri_vals, w, h):
    """Rasterize UV triangles into a top-down image of interpolated per-vertex values.

    tri_uv (N, 3, 2) glTF-style uv; tri_vals (N, 3, K) values at the corners. Returns (img (h, w, K), cover (h, w) bool)."""
    k = tri_vals.shape[2]
    img = np.zeros((h, w, k), dtype=np.float32)
    cover = np.zeros((h, w), dtype=bool)
    for tri, val in zip(tri_uv, tri_vals):
        p = np.stack([tri[:, 0] * w, (1.0 - tri[:, 1]) * h], 1)
        x0, y0 = np.floor(p.min(0)).astype(int)
        x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w), min(y1, h)
        if x1 <= x0 or y1 <= y0:
            continue
        ys, xs = np.mgrid[y0:y1, x0:x1] + 0.5
        (ax, ay), (bx, by), (cx, cy) = p
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-12:
            continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
        l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
        l3 = 1.0 - l1 - l2
        inside = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        v = l1[..., None] * val[0] + l2[..., None] * val[1] + l3[..., None] * val[2]
        sub = img[y0:y1, x0:x1]
        sub[inside] = v[inside]
        cover[y0:y1, x0:x1] |= inside
    return img, cover


def face_attr(cid, w, h, morphs):
    """Per texel x, y, z (metres, head-local Blender axes) and the strongest move of the named mouth morphs."""
    obj = bpy.data.objects[f"{cid}_LOD0_body"]
    me = obj.data
    n = len(me.vertices)
    kb = me.shape_keys.key_blocks
    basis = np.empty(n * 3)
    kb[0].data.foreach_get("co", basis)
    basis = basis.reshape(-1, 3)
    move = np.zeros(n)
    for name in morphs:
        if name in kb:
            co = np.empty(n * 3)
            kb[name].data.foreach_get("co", co)
            move = np.maximum(move, np.linalg.norm(co.reshape(-1, 3) - basis, axis=1))
    me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    lt = np.array([tuple(t.loops) for t in me.loop_triangles], dtype=np.int64)
    vt = np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=np.int64)
    sel = basis[vt][..., 2].max(1) > 1.45  # head and neck triangles only
    vals = np.concatenate([basis, move[:, None]], axis=1)[vt[sel]]
    return _bary_attr_image(uv[lt[sel]], vals, w, h)


def _smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _noise(h, w, cell, seed):
    """Smooth value noise 0..1 (bilinear over a coarse random grid)."""
    rng = np.random.default_rng(seed)
    gh, gw = h // cell + 3, w // cell + 3
    g = rng.random((gh, gw)).astype(np.float32)
    ys = np.arange(h) / float(cell)
    xs = np.arange(w) / float(cell)
    y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
    fy, fx = (ys - y0)[:, None], (xs - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0]
    b = g[y0][:, x0 + 1]
    c = g[y0 + 1][:, x0]
    d = g[y0 + 1][:, x0 + 1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def apply_face_detail(arr, fix, attr, cover, cid):
    """faceDetail (ART-15): painted skin variation on the face, colour map only (the head's own diffuse, sRGB).

    Regions come from the head mesh interpolated into UV space (x, y, z, mouth-morph move per texel), so the same
    numbers work on every head. All amounts 0..1:
      stubble {amount, colour}     jaw, chin, upper lip and the sideburn: tone shift plus a fine dot field, kept off the
                                   lips by the mouth morphs' travel
      flush {amount}               windburn on cheeks, nose and ears (red, patchy)
      eyeBags {amount}             shadow under the eyes and the nasolabial fold (age)
      spots {amount}               small darker blotches on forehead, temples and cheeks (age)
      tanLine {amount}             forehead above the hat brim stays pale
      scalpTint {amount, colour}   the scalp above the hairline takes the hair colour, so no pale skin shows through the
                                   thin hair rim; hairline: [[theta, phi], ...] like specs/hair/styles.json
    Texel noise is seeded from the head id, so a rebuild is identical."""
    x, y, z, mv = attr[..., 0], attr[..., 1], attr[..., 2], attr[..., 3]
    h, w = z.shape
    rgb = arr[..., :3]
    seed = int.from_bytes(cid.encode()[-4:].ljust(4, b"0"), "little") & 0xFFFF
    front = _smooth(-0.045, -0.095, y)
    ax = np.abs(x)
    lips = 1.0 - _smooth(0.0015, 0.0055, mv)
    n_lo = _noise(h, w, 24, seed + 1)
    n_mid = _noise(h, w, 9, seed + 2)
    n_hi = np.random.default_rng(seed + 3).random((h, w)).astype(np.float32)

    def mix_to(weight, colour, amount):
        wgt = np.clip(weight * amount, 0.0, 1.0)[..., None]
        rgb[:] = rgb * (1.0 - wgt) + np.array(colour, dtype=np.float32) * wgt

    st = fix.get("stubble")
    if st and st["amount"] > 0:
        zone = _smooth(1.502, 1.516, z) * (1.0 - _smooth(1.592, 1.610, z)) * front
        zone *= 1.0 - _smooth(0.062, 0.082, ax) * 0.8
        zone *= 1.0 - _smooth(1.555, 1.58, z) * _smooth(0.025, 0.045, ax) * 0.85  # no beard up the cheek
        zone *= 0.55 + 0.45 * _smooth(0.55, 0.8, n_lo)  # patchy: thin over the cheek bone, thick on the chin
        chin = _smooth(1.56, 1.525, z)
        zone *= 0.7 + 0.3 * chin
        zone *= lips * cover
        col = np.array(st["colour"], dtype=np.float32)
        # tone: darkened toward the stubble colour; dots: single texels at the full map size
        mix_to(zone * (0.35 + 0.4 * n_mid), col, st["amount"] * 0.45)
        dots = (n_hi < zone * 0.55 * st["amount"]).astype(np.float32)
        mix_to(dots, col * 0.8, 0.8)
    fl = fix.get("flush")
    if fl and fl["amount"] > 0:
        cheek = _smooth(0.02, 0.04, ax) * (1.0 - _smooth(0.07, 0.085, ax)) * _smooth(1.575, 1.592, z) * (1.0 - _smooth(1.62, 1.635, z))
        nose = (1.0 - _smooth(0.012, 0.024, ax)) * _smooth(1.575, 1.585, z) * (1.0 - _smooth(1.598, 1.608, z)) * _smooth(-0.13, -0.165, y)
        zone = np.maximum(cheek, nose) * front * lips * (0.5 + 0.9 * n_lo) * cover
        mix_to(zone, (0.78, 0.36, 0.32), fl["amount"] * 0.55)
    eb = fix.get("eyeBags")
    if eb and eb["amount"] > 0:
        eye = np.exp(-(((ax - 0.034) / 0.022) ** 2 + ((z - 1.607) / 0.009) ** 2))
        fold = np.exp(-(((ax - 0.028) / 0.007) ** 2)) * _smooth(1.545, 1.57, z) * (1.0 - _smooth(1.585, 1.60, z))
        mix_to((eye * 0.9 + fold * 0.5) * front * cover, (0.45, 0.34, 0.34), eb["amount"] * 0.5)
    sp = fix.get("spots")
    if sp and sp["amount"] > 0:
        zone = (_smooth(1.60, 1.625, z) * front + _smooth(0.05, 0.08, ax) * 0.6) * cover * lips
        blot = _smooth(0.62, 0.78, _noise(h, w, 7, seed + 4)) * _smooth(0.45, 0.7, n_mid)
        mix_to(zone * blot, (0.5, 0.38, 0.29), sp["amount"] * 0.5)
    tl = fix.get("tanLine")
    if tl and tl["amount"] > 0:
        pale = _smooth(1.664, 1.676, z) * front * cover
        mix_to(pale, (0.93, 0.83, 0.76), tl["amount"])
    sc = fix.get("scalpTint")
    if sc and sc["amount"] > 0:
        dx, dy, dz = x - 0.0, y + 0.052, z - 1.658
        ln = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
        theta = np.degrees(np.arctan2(dx, -dy))
        phi = np.degrees(np.arcsin(np.clip(dz / ln, -1, 1)))
        keys = np.array(sc["hairline"], dtype=np.float32)
        low = np.interp(np.abs(theta), keys[:, 0], keys[:, 1]) - 3.0
        zone = _smooth(low - 3.0, low + 5.0, phi) * (z > 1.60) * cover
        mix_to(zone * (0.75 + 0.25 * n_mid), sc["colour"], sc["amount"])
    arr[..., :3] = np.clip(rgb, 0.0, 1.0)

