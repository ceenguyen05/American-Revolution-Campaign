"""40_skin_mask.py: shared skin mask for the skin shader (detail strength, thinness, closed-lid weight).

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 --python assets-src/pipelines/40_skin_mask.py

Input:  specs/skin-shader.json (mask block), assets-src/work/characters/<maskSource.character>.blend
        (the base mesh with its face morphs and the eye mesh)
Output: assets-src/work/shared/skin/skin_mask.png   (workSize, RGB, top-down, linear)
        assets-src/work/shared/skin/skin_mask.json  (UV density, uvRepeat basis, region stats)
        assets-src/work/shared/skin/mask_preview.png (face island: R, G, B over the skin, for review)

Every MPFB character uses the base-mesh UV layout, so this one mask serves all of them.
Channels (per vertex on the base mesh, then rasterized into the skin UV atlas):
  R detail strength: 1 on facial skin, lower below the neck (coarser texel density there), faded on
    the lid rims that touch the eyeball and on the lips, low inside the mouth and eye sockets.
  G thinness: 1 - smoothstep(thinM, thickM, thickness), thickness = inward ray to the opposite skin
    wall (ears, nose wings, fingers); lids are raised to lidBoost; rays that end in the mouth cavity or
    eye socket are capped so cheeks do not glow.
  B closed-lid weight: lid skin that blink_L/R moves (the shader adds a finer detail sample there,
    because a blink stretches the lid UVs about 3x).
"""

import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import state  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

STEP = "40_skin_mask"
SPEC = os.path.join(state.SPECS_DIR, "skin-shader.json")
OUT_DIR = os.path.join(state.ASSETS_SRC, "work", "shared", "skin")


def smoothstep(a, b, x):
    t = np.clip((x - a) / max(b - a, 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def laplacian(values, edges, iters):
    """Average each vertex with its neighbours, iters times (values: (n,) or (n, c))."""
    if iters <= 0 or len(edges) == 0:
        return values
    n = values.shape[0]
    deg = np.bincount(edges.ravel(), minlength=n).astype(np.float64)
    v = values.astype(np.float64)
    for _ in range(iters):
        acc = np.zeros_like(v)
        np.add.at(acc, edges[:, 0], v[edges[:, 1]])
        np.add.at(acc, edges[:, 1], v[edges[:, 0]])
        nb = acc / np.maximum(deg, 1)[(...,) + (None,) * (v.ndim - 1)]
        v = 0.5 * v + 0.5 * nb
    return v


def raster_values(uv_tris, val_tris, w, h):
    """Rasterize UV triangles (N,3,2; Blender UVs, v up) with per-corner values (N,3,C) into a top-down
    (h, w, C) image by barycentric interpolation. Returns (image, covered mask)."""
    c = val_tris.shape[2]
    img = np.zeros((h, w, c), dtype=np.float64)
    cov = np.zeros((h, w), dtype=bool)
    for tri, val in zip(uv_tris, val_tris):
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
        inside = (l1 >= -0.01) & (l2 >= -0.01) & (l3 >= -0.01)
        if not inside.any():
            continue
        vals = l1[..., None] * val[0] + l2[..., None] * val[1] + l3[..., None] * val[2]
        sub = img[y0:y1, x0:x1]
        sub[inside] = vals[inside]
        cov[y0:y1, x0:x1] |= inside
    return img, cov


def fill_gutters(img, cov, max_iters):
    """Grow covered texels outward (mean of covered 4-neighbours) so mip levels do not pull in black."""
    img = img.copy()
    cov = cov.copy()
    for _ in range(max_iters):
        if cov.all():
            break
        p = np.pad(img * cov[..., None], ((1, 1), (1, 1), (0, 0)))
        k = np.pad(cov.astype(np.float64), 1)
        s = p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]
        n = k[:-2, 1:-1] + k[2:, 1:-1] + k[1:-1, :-2] + k[1:-1, 2:]
        grow = (~cov) & (n > 0)
        img[grow] = s[grow] / n[grow][:, None]
        cov = cov | grow
    if not cov.all():
        img[~cov] = img[cov].mean(0)
    return img


def save_png(arr_topdown, path, name):
    """Write an (h, w, 3) float array in [0,1] as an 8-bit linear PNG (Blender images are bottom-up)."""
    h, w, _ = arr_topdown.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(arr_topdown[::-1], 0.0, 1.0)
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def load_png(path, size):
    img = bpy.data.images.load(path, check_existing=False)
    if img.size[0] != size:
        img.scale(size, size)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3]


def main():
    spec = state.read_json(SPEC)
    mcfg = spec["mask"]
    src = spec["maskSource"]
    cid = src["character"]
    work = os.path.join(state.ASSETS_SRC, "work", "characters")
    bpy.ops.wm.open_mainfile(filepath=os.path.join(work, f"{cid}.blend"))
    obj = bpy.data.objects[f"{cid}_{src['mesh']}"]
    eyes = bpy.data.objects[f"{cid}_{src['eyes']}"]
    me = obj.data
    mw = obj.matrix_world
    n = len(me.vertices)

    # Rest positions (world, Blender z-up), normals, edges, morph moves.
    kb = me.shape_keys.key_blocks
    basis = np.empty(n * 3)
    kb[0].data.foreach_get("co", basis)
    basis = basis.reshape(-1, 3)
    co = np.array([(mw @ Vector(p))[:] for p in basis])
    nrm_local = np.empty(n * 3)
    me.vertex_normals.foreach_get("vector", nrm_local)
    rot = mw.to_3x3().inverted().transposed()
    nrm = np.array([(rot @ Vector(v)).normalized()[:] for v in nrm_local.reshape(-1, 3)])
    edges = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", edges)
    edges = edges.reshape(-1, 2)
    scale = max(mw.to_scale())

    def move(name):
        k = np.empty(n * 3)
        kb[name].data.foreach_get("co", k)
        return np.linalg.norm((k.reshape(-1, 3) - basis), axis=1) * scale

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(mw)
    bm.faces.ensure_lookup_table()
    bvh = BVHTree.FromBMesh(bm)
    face_verts = [tuple(v.index for v in f.verts) for f in bm.faces]

    head = co[:, 2] > float(mcfg["detail"]["neckZ"])

    # Cavity vertices (mouth interior, eye sockets, nostrils): almost every ray of a hemisphere around
    # the normal hits the skin again within cavityRayM (ear backs and the chin-neck fold stay below).
    ccfg = mcfg["cavity"]
    rng = np.random.default_rng(7)
    dirs = rng.normal(size=(int(ccfg["rays"]), 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    cavity = np.zeros(n, dtype=bool)
    occlusion = np.zeros(n)
    for i in np.nonzero(head)[0]:
        nv = nrm[i]
        hits = 0
        for d in dirs:
            d = d if d @ nv > 0 else -d
            d = 0.5 * d + 0.5 * nv
            if bvh.ray_cast(Vector(co[i] + nv * 0.0005), Vector(d / np.linalg.norm(d)), float(ccfg["rayM"]))[0] is not None:
                hits += 1
        occlusion[i] = hits / len(dirs)
    cavity = occlusion >= float(ccfg["minOcclusion"])

    # Thickness: inward ray to the opposite skin wall.
    thickness = np.full(n, 0.2)
    hit_occ = np.zeros(n)
    for i in range(n):
        hit = bvh.ray_cast(Vector(co[i] - nrm[i] * 0.0005), Vector(-nrm[i]), 0.2)
        if hit[0] is not None:
            thickness[i] = hit[3]
            hit_occ[i] = max(occlusion[v] for v in face_verts[hit[2]])
    tcfg = mcfg["thin"]
    thin = 1.0 - smoothstep(float(tcfg["thinM"]), float(tcfg["thickM"]), thickness)
    capped = head & (hit_occ >= float(ccfg["hitOcclusion"])) & ~cavity
    thin[capped] = np.minimum(thin[capped], float(tcfg["maxFaceCavity"]))
    thin[cavity] = 0.5

    # Closed-lid weight from the blink morphs.
    lcfg = mcfg["lid"]
    lid_move = np.max([move(k) for k in lcfg["morphs"]], axis=0)
    lid = smoothstep(float(lcfg["minMoveM"]), float(lcfg["fullMoveM"]), lid_move)
    lid[~head] = 0.0
    thin = np.maximum(thin, lid * float(tcfg["lidBoost"]))

    # Detail strength.
    dcfg = mcfg["detail"]
    detail = np.where(head, float(dcfg["base"]), float(dcfg["belowNeck"]))
    eyes_bm = bmesh.new()
    eyes_bm.from_mesh(eyes.data)
    eyes_bm.transform(eyes.matrix_world)
    eye_bvh = BVHTree.FromBMesh(eyes_bm)
    eye_dist = np.full(n, 1.0)
    for i in np.nonzero(head)[0]:
        loc = eye_bvh.find_nearest(Vector(co[i]), 0.05)
        if loc[0] is not None:
            eye_dist[i] = loc[3]
    em = mcfg["detail"]["eyeMargin"]
    # Only rims that curl toward the eyeball (normal facing the eye centre): the outer lid skin, which a
    # blink pulls over the eye, keeps its detail.
    ev = np.array([(eyes.matrix_world @ v.co)[:] for v in eyes.data.vertices])
    centres = [ev[ev[:, 0] >= 0].mean(0), ev[ev[:, 0] < 0].mean(0)]
    centre = np.where((co[:, 0] >= 0)[:, None], centres[0], centres[1])
    to_eye = centre - co
    to_eye /= np.maximum(np.linalg.norm(to_eye, axis=1, keepdims=True), 1e-9)
    facing = smoothstep(float(em["facingLo"]), float(em["facingHi"]), (nrm * to_eye).sum(1))
    margin = (1.0 - smoothstep(float(em["nearM"]), float(em["farM"]), eye_dist)) * facing
    detail *= 1.0 - (1.0 - float(em["keep"])) * margin
    lc = dcfg["lips"]
    lip_move = move(lc["morph"])
    lip_move[~head] = 0.0
    top = np.argsort(lip_move)[-max(8, n // 1000):]
    center = co[top].mean(0)
    near_mouth = np.linalg.norm(co - center, axis=1) < float(lc["radiusM"])
    rel_move = lip_move / max(lip_move.max(), 1e-9)
    lips = smoothstep(float(lc["lo"]), float(lc["hi"]), rel_move) * near_mouth
    detail *= 1.0 - (1.0 - float(lc["keep"])) * lips
    # The base mesh's mouth bag sits a few mm behind the lips and the skin around them, so the ray
    # thickness calls the whole mouth area thin. Cap it: vermilion to lipThin, the rest to mouthThin.
    mz = tcfg["mouthZone"]
    mouth_dist = np.linalg.norm(co - center, axis=1)
    zone = 1.0 - smoothstep(float(lc["radiusM"]), float(lc["radiusM"]) * float(mz["fadeScale"]), mouth_dist)
    cap = float(mz["mouthThin"]) + (float(mz["lipThin"]) - float(mz["mouthThin"])) * lips
    thin = np.minimum(thin, cap * zone + (1.0 - zone))
    detail[cavity] = np.minimum(detail[cavity], 0.3)
    # The lid skin a blink pulls over the eye sits folded against the eyeball while the eye is open,
    # so the rim rule above fades it; give it back its detail (closed lids are the point of the mask).
    detail = np.maximum(detail, lid * float(lcfg["detail"]))

    detail = laplacian(detail, edges, int(dcfg.get("smoothIters", 0)))
    thin = laplacian(thin, edges, int(tcfg.get("smoothIters", 0)))
    lid = laplacian(lid, edges, 1)
    values = np.clip(np.stack([detail, thin, lid], 1), 0.0, 1.0)

    # Rasterize into the skin UV atlas.
    size = int(mcfg["workSize"])
    me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    lt = np.array([tuple(t.loops) for t in me.loop_triangles], dtype=np.int64)
    vt = np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=np.int64)
    img, cov = raster_values(uv[lt], values[vt], size, size)
    img = fill_gutters(img, cov, int(mcfg.get("gutterPx", 32)) * 8)

    # UV density: metres of skin per UV unit, facial skin vs hands (sets the detail repeat).
    p3 = co[vt]
    a3 = 0.5 * np.linalg.norm(np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]), axis=1)
    u2 = uv[lt]
    a2 = 0.5 * np.abs((u2[:, 1, 0] - u2[:, 0, 0]) * (u2[:, 2, 1] - u2[:, 0, 1])
                      - (u2[:, 2, 0] - u2[:, 0, 0]) * (u2[:, 1, 1] - u2[:, 0, 1]))
    tri_head = head[vt].all(1) & ~cavity[vt].any(1)
    tri_hand = (np.abs(co[vt][..., 0]) > 0.45).all(1)
    density = {
        "faceMetresPerUv": round(float(np.sqrt(a3[tri_head].sum() / a2[tri_head].sum())), 4),
        "handMetresPerUv": round(float(np.sqrt(a3[tri_hand].sum() / max(a2[tri_hand].sum(), 1e-12))), 4),
        "bodyMetresPerUv": round(float(np.sqrt(a3[~head[vt].any(1)].sum() / a2[~head[vt].any(1)].sum())), 4),
    }

    os.makedirs(OUT_DIR, exist_ok=True)
    out_png = os.path.join(OUT_DIR, "skin_mask.png")
    save_png(img, out_png, "skin_mask")

    # Review image: face island crop, channels as red heat over the grey skin.
    diffuse = os.path.join(work, f"{cid}_tex", f"{cid}_skin_diffuse_fixed.png")
    preview = os.path.join(OUT_DIR, "mask_preview.png")
    if os.path.exists(diffuse):
        skin = load_png(diffuse, size).mean(2, keepdims=True).repeat(3, 2) * 0.8
        y0, y1, x0, x1 = int(size * 0.37), int(size * 0.66), int(size * 0.74), int(size * 0.97)
        panels = []
        for ch in range(3):
            v = img[y0:y1, x0:x1, ch:ch + 1]
            heat = np.concatenate([v, v * 0.25, 1.0 - v], 2)
            panels.append(skin[y0:y1, x0:x1] * 0.45 + heat * 0.55)
        save_png(np.concatenate(panels, 1), preview, "mask_preview")

    stats = {
        "workSize": size,
        "vertices": n,
        "density": density,
        "headVertices": int(head.sum()),
        "cavityVertices": int(cavity.sum()),
        "thinFace": {"count": int((head & ~cavity & (thin > 0.5)).sum()),
                     "hitOccPct": [round(float(np.percentile(hit_occ[head & ~cavity & (thin > 0.5)], q)), 3) for q in (10, 50, 90)],
                     "occPct": [round(float(np.percentile(occlusion[head], q)), 3) for q in (50, 90, 95, 99)],
                     "capped": int(capped.sum())},
        "lidEyeDistPct": {str(p): round(float(np.percentile(eye_dist[lid > 0.5], p)), 4) for p in (10, 50, 90)},
        "lidVertices": int((lid > 0.5).sum()),
        "lipVertices": int((lips > 0.5).sum()),
        "eyeMarginVertices": int((margin > 0.5).sum()),
        "thinVertices": int((thin > 0.5).sum()),
        "thicknessPct": {str(p): round(float(np.percentile(thickness[head & ~cavity], p)), 4) for p in (5, 25, 50)},
        "meanChannels": [round(float(x), 3) for x in img.reshape(-1, 3).mean(0)],
    }
    out_json = os.path.join(OUT_DIR, "skin_mask.json")
    state.write_json(out_json, {"generatedBy": STEP, "source": f"{cid}_{src['mesh']}", **stats})
    state.log(f"  mask {state.rel(out_png)} {size}px; density {density}; lid {stats['lidVertices']} lips "
              f"{stats['lipVertices']} margin {stats['eyeMarginVertices']} thin {stats['thinVertices']} "
              f"cavity {stats['cavityVertices']}; mean RGB {stats['meanChannels']}")

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        outputs = {state.rel(p): state.describe_output(p) for p in (out_png, out_json) if os.path.exists(p)}
        state.mark_done(step_key, step_hash, outputs=outputs, info={"density": density})
    state.log(f"{STEP}: OK")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
