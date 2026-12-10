"""60_export_gltf.py: export a built character to glTF (GLB, textures embedded) for 70_optimize.

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/60_export_gltf.py -- --id hero_m

Input:  assets-src/work/characters/<id>.blend + <id>.build.json, specs/characters/<id>.json
Output: assets-src/work/characters/<id>.export.glb
        assets-src/work/characters/<id>_tex/<id>_skin_orm.png (generated ORM: R=1, G=roughness, B=0)

Materials are rebuilt into shapes the glTF exporter maps one-to-one:
  skin  -> base color (no alpha), normal map, ORM from the skin's spec map (roughness range in spec)
  parts -> base color (+ alpha for MASK roles), constant roughness, metallic 0
70_optimize.mjs then sets alpha modes from the spec, writes texture tiers and compresses geometry.
"""

import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import spec as specs  # noqa: E402
from common import state  # noqa: E402
from common import facepaint  # noqa: E402

import bpy  # noqa: E402
import numpy as np  # noqa: E402

STEP = "60_export_gltf"
WORK_DIR = os.path.join(state.ASSETS_SRC, "work", "characters")


def first_image(mat):
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            return node.image
    return None


def reset_tree(mat):
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    out.location = (400, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return nt, bsdf


def make_orm_from_spec(spec_path, cfg, out_path):
    img = bpy.data.images.load(spec_path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    spec = px.reshape(-1, 4)[:, 0] * 255.0
    t = np.clip(spec / float(cfg["specMax"]), 0.0, 1.0)
    rough = cfg["roughAtZero"] + (cfg["roughAtMax"] - cfg["roughAtZero"]) * t
    orm = np.empty((w * h, 4), dtype=np.float32)
    orm[:, 0] = 1.0
    orm[:, 1] = rough
    orm[:, 2] = 0.0
    orm[:, 3] = 1.0
    out = bpy.data.images.new(os.path.splitext(os.path.basename(out_path))[0], w, h, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels.foreach_set(orm.ravel())
    out.filepath_raw = out_path
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(img)
    return out, float(rough.mean())


def _raster_tris(uv_tris, w, h):
    """Rasterize UV triangles (N, 3, 2; glTF-style v up) into a top-down boolean mask of size h x w."""
    mask = np.zeros((h, w), dtype=bool)
    for tri in uv_tris:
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
        inside = (l1 >= -0.02) & (l2 >= -0.02) & (1.0 - l1 - l2 >= -0.02)
        mask[y0:y1, x0:x1] |= inside
    return mask


def _dilate(mask, r):
    out = mask.copy()
    for _ in range(int(r)):
        m = out.copy()
        m[1:] |= out[:-1]
        m[:-1] |= out[1:]
        m[:, 1:] |= out[:, :-1]
        m[:, :-1] |= out[:, 1:]
        out = m
    return out


def _fill_holes(mask):
    """Set pixels that are enclosed by the mask (not 4-connected to the border through unmasked pixels)."""
    h, w = mask.shape
    outside = np.zeros_like(mask)
    outside[0, :], outside[-1, :], outside[:, 0], outside[:, -1] = ~mask[0, :], ~mask[-1, :], ~mask[:, 0], ~mask[:, -1]
    while True:
        grown = _dilate(outside, 1) & ~mask
        if (grown == outside).all():
            break
        outside = grown
    return ~outside


def _blur(a, r):
    """Box blur (separable, edge-clamped) with radius r, repeated twice (close to a Gaussian)."""
    r = int(r)
    if r < 1:
        return a
    for _ in range(2):
        for axis in (0, 1):
            pad = [(0, 0)] * a.ndim
            pad[axis] = (r + 1, r)
            c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
            n = a.shape[axis]
            a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, range(0, n), axis=axis)) / (2 * r + 1)
    return a


def _membrane(img, mask, iters=300):
    """Harmonic (Laplace) fill of img inside mask from the surrounding values, coarse to fine."""
    img = img.copy()
    h, w = mask.shape
    if mask.any() and min(h, w) >= 16:
        h2, w2 = (h + 1) // 2, (w + 1) // 2
        known = np.pad(~mask, ((0, h2 * 2 - h), (0, w2 * 2 - w))).astype(np.float64)
        vals = np.pad(img, ((0, h2 * 2 - h), (0, w2 * 2 - w), (0, 0)), mode="edge") * known[..., None]
        k = known.reshape(h2, 2, w2, 2).sum((1, 3))
        v = vals.reshape(h2, 2, w2, 2, -1).sum((1, 3)) / np.maximum(k, 1)[..., None]
        small = _membrane(v, k == 0, iters)
        up = np.repeat(np.repeat(small, 2, 0), 2, 1)[:h, :w]
        img[mask] = up[mask]
    for _ in range(iters):
        p = np.pad(img, ((1, 1), (1, 1), (0, 0)), mode="edge")
        avg = 0.25 * (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:])
        img[mask] = avg[mask]
    return img


def eyelid_masks(cid, fixes, w, h):
    """Per lidFill fix: top-down texel mask (bool) + soft weight of the skin the named morphs move.

    The mask is every triangle of <id>_LOD0_body that a morph moves more than minMoveM, plus the
    enclosed eye opening (painted in photo skins), dilated by dilatePx; the weight is feathered."""
    out = {}
    for i, fix in enumerate(fixes):
        if fix.get("type") != "lidFill":
            continue
        obj = bpy.data.objects[f"{cid}_LOD0_body"]
        me = obj.data
        kb = me.shape_keys.key_blocks
        n = len(me.vertices)
        basis = np.empty(n * 3)
        kb[0].data.foreach_get("co", basis)
        move = np.zeros(n)
        for name in fix["morphs"]:
            co = np.empty(n * 3)
            kb[name].data.foreach_get("co", co)
            move = np.maximum(move, np.linalg.norm((co - basis).reshape(-1, 3), axis=1))
        move *= max(obj.matrix_world.to_scale())
        me.calc_loop_triangles()
        uv = np.empty(len(me.loops) * 2)
        me.uv_layers.active.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        lt = np.array([tuple(t.loops) for t in me.loop_triangles], dtype=np.int64)
        vt = np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=np.int64)
        tri_uv = uv[lt]
        scale = w / float(fix.get("texSize", w))
        # Work window: uvBox ([x0, y0, x1, y1], top-down texels at texSize) keeps other UV islands out
        # (MakeHuman maps the eye sockets to their own island) and keeps the image operations small.
        bx0, by0, bx1, by1 = (int(round(v * scale)) for v in fix.get("uvBox", [0, 0, w, h]))
        cx, cy = tri_uv[..., 0].mean(1) * w, (1.0 - tri_uv[..., 1].mean(1)) * h
        inbox = (cx >= bx0) & (cx < bx1) & (cy >= by0) & (cy < by1)
        sel = inbox & (move[vt].max(1) > float(fix.get("minMoveM", 0.002)))
        win = (slice(by0, by1), slice(bx0, bx1))
        lid = _raster_tris(tri_uv[sel], w, h)[win]
        # Eye openings: texels no triangle covers, enclosed by the face island, that touch the lid
        # mask. Photo skins paint an eye there, and texture filtering pulls it onto the lid rim.
        covered = _dilate(_raster_tris(tri_uv[inbox], w, h)[win], 1)
        holes = _fill_holes(covered) & ~covered
        opening = holes & _dilate(lid, 2)
        while True:
            grown = _dilate(opening, 1) & holes
            if (grown == opening).all():
                break
            opening = grown
        m = _dilate(lid, 1) | _dilate(opening, round(float(fix.get("openingRimPx", 3)) * scale))
        m = _dilate(_fill_holes(m), round(float(fix.get("dilatePx", 2)) * scale))
        mask = np.zeros((h, w), dtype=bool)
        mask[win] = m
        feather = max(1, round(float(fix.get("featherPx", 3)) * scale))
        weight = np.clip(_blur(_dilate(mask, feather).astype(np.float64), feather), 0.0, 1.0)
        weight[mask] = 1.0
        out[i] = (mask, weight, int(sel.sum()), int(opening.sum()))
    return out


def apply_lid_fill(arr, kind, fix, mask, weight):
    """lidFill: replace the skin under the eyelids with a smooth harmonic fill from the surrounding
    skin plus fine detail cloned (high-pass only) from a clean area at detailOffset texels."""
    h, w = mask.shape
    s = w / float(fix.get("texSize", w))
    ys, xs = np.nonzero(weight > 0)
    pad = int(round(40 * s))
    y0, y1 = max(0, ys.min() - pad), min(h, ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(w, xs.max() + pad + 1)
    sub = arr[y0:y1, x0:x1, :3].astype(np.float64)
    m = mask[y0:y1, x0:x1]
    wt = weight[y0:y1, x0:x1][..., None]
    filled = _membrane(sub, m)
    amount = float(fix.get("detailAmount", {}).get(kind, 0.0))
    if amount > 0:
        dx, dy = (int(round(v * s)) for v in fix["detailOffset"])
        sy = np.clip(np.arange(y0, y1) + dy, 0, h - 1)
        sx = np.clip(np.arange(x0, x1) + dx, 0, w - 1)
        src = arr[np.ix_(sy, sx)][..., :3].astype(np.float64)
        filled += (src - _blur(src, max(1, round(float(fix.get("detailBlurPx", 4)) * s)))) * amount
    if kind == "diffuse":
        filled *= float(fix.get("diffuseGain", 1.0))  # stretched lids catch more light; tone them down a touch
    if kind == "normal":
        n = filled * 2.0 - 1.0
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        filled = n * 0.5 + 0.5
    arr[y0:y1, x0:x1, :3] = sub * (1 - wt) + np.clip(filled, 0.0, 1.0) * wt


def apply_soften_patch(arr, kind, fix):
    """ART-05e softenPatch: calm a crisp painted crease. Inside the feathered ellipse the map moves toward its own
    blur: normal maps scale the XY deviation from flat (normalAmount keeps that share) and blur the rest, diffuse and
    spec blend to the blurred colour by amount. Coordinates in top-left texel space at fix["texSize"]."""
    h, w = arr.shape[:2]
    s = w / float(fix.get("texSize", w))
    cx, cy = fix["center"][0] * s, fix["center"][1] * s
    rx, ry = fix["radius"][0] * s, fix["radius"][1] * s
    y0, y1 = int(max(0, cy - ry)), int(min(h, cy + ry + 1))
    x0, x1 = int(max(0, cx - rx)), int(min(w, cx + rx + 1))
    ys, xs = np.mgrid[y0:y1, x0:x1]
    d = np.sqrt(((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2)
    t = np.clip((1.0 - d) / float(fix.get("feather", 0.5)), 0.0, 1.0)
    wt = (t * t * (3 - 2 * t))[..., None]
    pad = int(fix.get("blurPx", 6) * s) + 2
    by0, by1, bx0, bx1 = max(0, y0 - pad), min(h, y1 + pad), max(0, x0 - pad), min(w, x1 + pad)
    big = arr[by0:by1, bx0:bx1, :3].astype(np.float64)
    blur = _blur(big, max(1, round(float(fix.get("blurPx", 6)) * s)))[y0 - by0:y1 - by0, x0 - bx0:x1 - bx0]
    sub = arr[y0:y1, x0:x1, :3].astype(np.float64)
    if kind == "normal":
        keep = float(fix.get("normalAmount", 0.4))
        out = np.empty_like(sub)
        out[..., :2] = 0.5 + ((sub[..., :2] - 0.5) * keep + (blur[..., :2] - 0.5) * (1 - keep))
        out[..., 2] = sub[..., 2]
        n = out * 2.0 - 1.0
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        out = n * 0.5 + 0.5
        arr[y0:y1, x0:x1, :3] = sub * (1 - wt) + out * wt
    else:
        amt = float(fix.get("amount", {}).get(kind, 0.0)) if isinstance(fix.get("amount"), dict) else float(fix.get("amount", 0.5))
        arr[y0:y1, x0:x1, :3] = sub * (1 - wt * amt) + blur * (wt * amt)


def apply_texture_fixes(src_path, kind, fixes, out_path, non_color, lid_masks=None, face_attrs=None, cid=None):
    """Scripted texture repairs from the spec. Returns the path to use (src_path if nothing applies).

    mirrorPatch: copy a mirrored region across a UV symmetry line into an elliptical, feathered
    target area (coordinates in top-left texel space at fix["texSize"], scaled to the image).
    For normal maps, the channel along the mirrored axis is inverted (the tangent frame flips).
    lidFill: see apply_lid_fill / eyelid_masks (runs after the mirror patches).
    """
    todo = [f for f in fixes if f.get("type") == "mirrorPatch" and kind in f.get("maps", [])]
    lids = [(i, f) for i, f in enumerate(fixes) if f.get("type") == "lidFill" and kind in f.get("maps", [])]
    faces = [f for f in fixes if f.get("type") == "faceDetail" and kind in f.get("maps", [])]
    softs = [f for f in fixes if f.get("type") == "softenPatch" and kind in f.get("maps", [])]
    tones = [f for f in fixes if f.get("type") == "toneShift" and kind in f.get("maps", [])]
    if not todo and not lids and not faces and not softs and not tones:
        return src_path
    img = bpy.data.images.load(src_path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    arr = px.reshape(h, w, 4)[::-1].copy()  # top-down rows
    masks = lid_masks(w, h) if lids else {}
    for fix in todo:
        s = w / float(fix.get("texSize", w))
        cx, cy = fix["center"][0] * s, fix["center"][1] * s
        rx, ry = fix["radius"][0] * s, fix["radius"][1] * s
        axis_at = fix["axisAt"] * s
        feather = float(fix.get("feather", 0.3))
        y0, y1 = int(max(0, cy - ry)), int(min(h, cy + ry + 1))
        x0, x1 = int(max(0, cx - rx)), int(min(w, cx + rx + 1))
        ys, xs = np.mgrid[y0:y1, x0:x1]
        d = np.sqrt(((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2)
        t = np.clip((1.0 - d) / feather, 0.0, 1.0)
        weight = (t * t * (3 - 2 * t))[..., None]
        if fix.get("axis", "y") == "y":
            src = arr[np.clip(np.round(2 * axis_at - ys).astype(int), 0, h - 1), xs].copy()
        else:
            src = arr[ys, np.clip(np.round(2 * axis_at - xs).astype(int), 0, w - 1)].copy()
        if kind == "normal" and fix.get("normalFlipChannel"):
            ch = "rgb".index(fix["normalFlipChannel"])
            src[..., ch] = 1.0 - src[..., ch]
        arr[y0:y1, x0:x1] = arr[y0:y1, x0:x1] * (1 - weight) + src * weight
    for i, fix in lids:
        apply_lid_fill(arr, kind, fix, masks[i][0], masks[i][1])
    for fix in softs:
        apply_soften_patch(arr, kind, fix)
    for fix in tones:
        # ART-17 toneShift: a per-channel gain on the whole colour map (linear values), so one library skin serves a
        # deeper complexion without a second texture source. Runs before faceDetail, so stubble and paint sit on top.
        gain = np.asarray(fix["gain"], dtype=np.float32)
        arr[..., :3] = np.clip(arr[..., :3] * gain, 0.0, 1.0)
    for fix in faces:
        attr, cover = face_attrs(w, h, fix.get("mouthMorphs", ["vis_PP", "vis_aa", "vis_O", "vis_U"]))
        facepaint.apply_face_detail(arr, fix, attr, cover, cid)
    out = bpy.data.images.new(os.path.splitext(os.path.basename(out_path))[0], w, h, alpha=True)
    if non_color:
        out.colorspace_settings.name = "Non-Color"
    out.pixels.foreach_set(arr[::-1].ravel())
    out.filepath_raw = out_path
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)
    return out_path


def build_skin(mat, build, spec, tex_dir, cid):
    textures = dict(build["skinTextures"])
    if spec.get("skinMaps") == "diffuseOnly":
        # ART-06 pool heads: ship the colour map only, even when the skin has normal and spec maps (budget).
        textures = {k: v for k, v in textures.items() if k == "diffuseTexture"}
    src = spec.get("skinMapsFrom")
    if src:
        # ART-06 pool heads: the base character's repaired normal and spec maps (same UV layout), so 70 can
        # point the glb at the base's KTX2 files instead of shipping copies. Only the diffuse is this skin's.
        src_dir = os.path.join(WORK_DIR, f"{src}_tex")
        for key, fname in (("normalmapTexture", f"{src}_skin_normal_fixed.png"), ("specularTexture", f"{src}_skin_spec_fixed.png")):
            path = os.path.join(src_dir, fname)
            if not os.path.exists(path):
                raise RuntimeError(f"skinMapsFrom: {state.rel(path)} missing (export {src} first)")
            textures[key] = path
    fixes = spec.get("skinTextureFixes", [])
    cache = {}
    info = {}

    def lid_masks(w, h):
        if (w, h) not in cache:
            cache[(w, h)] = eyelid_masks(cid, fixes, w, h)
            info["lidFill"] = {f"{w}": [{"tris": t, "openingTexels": o, "texels": int(m.sum())}
                                         for m, _, t, o in cache[(w, h)].values()]}
        return cache[(w, h)]

    attr_cache = {}

    def face_attrs(w, h, morphs):
        if (w, h) not in attr_cache:
            attr_cache[(w, h)] = facepaint.face_attr(cid, w, h, morphs)
        return attr_cache[(w, h)]

    for key, kind, non_color in (("diffuseTexture", "diffuse", False), ("normalmapTexture", "normal", True),
                                 ("specularTexture", "spec", True)):
        if key in textures:
            textures[key] = apply_texture_fixes(textures[key], kind, fixes,
                                                os.path.join(tex_dir, f"{cid}_skin_{kind}_fixed.png"), non_color,
                                                lid_masks, face_attrs, cid)
    nt, bsdf = reset_tree(mat)
    base = nt.nodes.new("ShaderNodeTexImage")
    base.image = bpy.data.images.load(textures["diffuseTexture"], check_existing=True)
    base.location = (-600, 300)
    nt.links.new(base.outputs["Color"], bsdf.inputs["Base Color"])
    if "normalmapTexture" in textures:
        nimg = bpy.data.images.load(textures["normalmapTexture"], check_existing=True)
        nimg.colorspace_settings.name = "Non-Color"
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = nimg
        ntex.location = (-600, -300)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-250, -300)
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    cfg = spec["materials"].get("skin", {}).get("roughnessFromSpec")
    if cfg and "specularTexture" in textures:
        orm_img, mean = make_orm_from_spec(textures["specularTexture"], cfg,
                                           os.path.join(tex_dir, f"{cid}_skin_orm.png"))
        otex = nt.nodes.new("ShaderNodeTexImage")
        otex.image = orm_img
        otex.location = (-600, 0)
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-250, 0)
        nt.links.new(otex.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
        info["meanRoughness"] = round(mean, 3)
    else:
        bsdf.inputs["Roughness"].default_value = 0.55
        bsdf.inputs["Metallic"].default_value = 0.0
    mat.use_backface_culling = True
    return info


def build_part(mat, cfg, eye_color=None):
    img = first_image(mat)
    if img and eye_color:
        # MPFB eye materials live side by side as <color>_eye.png.
        alt = os.path.join(os.path.dirname(bpy.path.abspath(img.filepath)), f"{eye_color}_eye.png")
        if not os.path.exists(alt):
            raise RuntimeError(f"eye color '{eye_color}' not found: {alt}")
        img = bpy.data.images.load(alt, check_existing=True)
    nt, bsdf = reset_tree(mat)
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.location = (-500, 0)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if cfg.get("alphaMode") in ("MASK", "BLEND"):
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = float(cfg.get("roughness", 0.5))
    bsdf.inputs["Metallic"].default_value = 0.0
    mat.use_backface_culling = not cfg.get("doubleSided", False)
    return {"image": img.name if img else None}


def main():
    args = state.script_args()
    cid = args.get("id") or "hero_m"
    spec = specs.read_character_spec(cid)
    blend = os.path.join(WORK_DIR, f"{cid}.blend")
    build = state.read_json(os.path.join(WORK_DIR, f"{cid}.build.json"))
    tex_dir = os.path.join(WORK_DIR, f"{cid}_tex")
    os.makedirs(tex_dir, exist_ok=True)
    out_glb = os.path.join(WORK_DIR, f"{cid}.export.glb")

    bpy.ops.wm.open_mainfile(filepath=blend)
    mat_info = {}
    for mat in bpy.data.materials:
        if not mat.name.startswith(cid + "_") or not mat.use_nodes:
            continue
        role = mat.name[len(cid) + 1:]
        if role == "skin":
            mat_info[role] = build_skin(mat, build, spec, tex_dir, cid)
        else:
            mat_info[role] = build_part(mat, spec["materials"].get(role, {}),
                                        spec.get("eyeColor") if role == "eyes" else None)

    rig = bpy.data.objects[f"{cid}_rig"]
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj == rig or (obj.type == "MESH" and obj.name.startswith(f"{cid}_LOD")))
    bpy.context.view_layer.objects.active = rig
    if rig.pose:
        for pb in rig.pose.bones:  # export the rest pose
            pb.location = (0, 0, 0)
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.rotation_euler = (0, 0, 0)
            pb.scale = (1, 1, 1)

    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,  # MikkTSpace for normal-mapped skin; 70 strips them elsewhere
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_skins=True,
        export_morph=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    if not os.path.exists(out_glb):
        raise RuntimeError("glTF exporter wrote no file")
    # Keep the material-normalized scene for 90_preview_render (renders match the runtime materials).
    export_blend = os.path.join(WORK_DIR, f"{cid}.export.blend")
    bpy.ops.wm.save_as_mainfile(filepath=export_blend, copy=True, compress=True)
    size = os.path.getsize(out_glb)
    state.log(f"  exported {state.rel(out_glb)} ({size / 1048576:.1f} MB); materials: {mat_info}")

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        outputs = {state.rel(out_glb): state.describe_output(out_glb),
                   state.rel(export_blend): state.describe_output(export_blend)}
        orm = os.path.join(tex_dir, f"{cid}_skin_orm.png")
        if os.path.exists(orm):
            outputs[state.rel(orm)] = state.describe_output(orm)
        state.mark_done(step_key, step_hash, outputs=outputs, info={"materials": mat_info})
    state.log(f"{STEP}: {cid} OK")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
