"""90_preview_render.py: review renders of a character (turntable, head close-ups, LOD lineup).

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/90_preview_render.py -- --id hero_m [--engine eevee|cycles]

Input:  assets-src/work/characters/<id>.export.blend (materials as exported, from 60_export_gltf)
Output: assets-src/out/characters/<id>/preview/
          turntable.png  8 views, 45 degrees apart, LOD0
          head.png       front and three-quarter close-ups, LOD0
          lods.png       LOD0..LOD3 side by side (front)
          frames/*.png   the individual renders
EEVEE is tried first; if it cannot render headless, Cycles on the CPU is used.
Neutral studio light, AgX view transform (ADR 0002 grounded naturalism).
"""

import math
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import spec as specs  # noqa: E402
from common import state  # noqa: E402

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

STEP = "90_preview_render"
WORK_DIR = os.path.join(state.ASSETS_SRC, "work", "characters")


def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area(name, loc, power, size, color=(1, 1, 1)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    look_at(obj, (0, 0, 1.0))
    return obj


def setup_scene(engine):
    scene = bpy.context.scene
    if engine == "cycles":
        bpy.ops.preferences.addon_enable(module="cycles")
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
    else:
        scene.render.engine = "BLENDER_EEVEE"
        try:
            scene.eevee.taa_render_samples = 32
        except AttributeError:
            pass
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "None"
    except TypeError:
        state.log("  AgX view transform unavailable; using default")
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("preview_world")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.23, 0.23, 0.24, 1.0)
    bg.inputs["Strength"].default_value = 0.5
    scene.world = world
    add_area("key", (2.2, -2.6, 2.6), 600, 1.6, (1.0, 0.96, 0.9))
    add_area("fill", (-2.6, -1.8, 1.6), 180, 2.5, (0.9, 0.95, 1.0))
    add_area("rim", (0.5, 3.0, 2.4), 450, 1.0)
    floor_mesh = bpy.data.meshes.new("floor")
    floor_mesh.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new("floor", floor_mesh)
    mat = bpy.data.materials.new("floor")
    mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (0.16, 0.16, 0.16, 1)
    p.inputs["Roughness"].default_value = 0.9
    floor_mesh.materials.append(mat)
    scene.collection.objects.link(floor)
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def show_lod(cid, lod):
    for obj in bpy.data.objects:
        if obj.type == "MESH" and obj.name.startswith(f"{cid}_LOD"):
            visible = obj.name.startswith(f"{cid}_LOD{lod}_")
            obj.hide_render = not visible
            obj.hide_viewport = not visible


def render(path, res_x, res_y):
    scene = bpy.context.scene
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if not os.path.exists(path):
        raise RuntimeError(f"render produced no file: {path}")


def load_pixels(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def contact_sheet(paths, cols, out_path):
    tiles = [load_pixels(p) for p in paths]
    h, w = tiles[0].shape[:2]
    rows = math.ceil(len(tiles) / cols)
    sheet = np.ones((rows * h, cols * w, 4), dtype=np.float32)
    for i, t in enumerate(tiles):
        r, c = divmod(i, cols)
        # Blender pixel rows start at the bottom; place row 0 at the top of the sheet.
        y0 = (rows - 1 - r) * h
        sheet[y0:y0 + h, c * w:(c + 1) * w] = t
    img = bpy.data.images.new(os.path.basename(out_path), cols * w, rows * h, alpha=True)
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = out_path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def head_sheet_only(cid, engine, blend, out_dir, frames, args):
    """Pool head: front, three-quarter and profile close-ups of LOD0 (head.png) and LOD1 (head_lod1.png)."""
    bpy.ops.wm.open_mainfile(filepath=blend)
    rig = bpy.data.objects[f"{cid}_rig"]
    cam = setup_scene(engine)
    head_z = 1.6 if args.get("headZ") is None else float(args["headZ"])
    cam.data.lens = 85
    sheets = {}
    for lod, name in ((0, "head"), (1, "head_lod1")):
        show_lod(cid, lod)
        tiles = []
        for view, angle in (("front", 0), ("threequarter", 35), ("profile", 90)):
            rig.rotation_euler = (0, 0, math.radians(angle))
            cam.location = (0, -0.95, head_z)
            look_at(cam, (0, 0, head_z - 0.02))
            p = os.path.join(frames, f"{name}_{view}.png")
            render(p, 560, 560)
            tiles.append(p)
        sheets[name] = os.path.join(out_dir, f"{name}.png")
        contact_sheet(tiles, 3, sheets[name])
    rig.rotation_euler = (0, 0, 0)
    for k, v in sheets.items():
        state.log(f"  {k}: {state.rel(v)}")
    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        state.mark_done(step_key, step_hash,
                        outputs={state.rel(v): state.describe_output(v) for v in sheets.values()},
                        info={"engine": bpy.context.scene.render.engine, "headOnly": True})
    state.log(f"{STEP}: {cid} OK (head sheets only)")


def main():
    args = state.script_args()
    cid = args.get("id") or "hero_m"
    engine = args.get("engine") or "eevee"
    blend = os.path.join(WORK_DIR, f"{cid}.export.blend")
    out_dir = os.path.join(state.ASSETS_SRC, "out", "characters", cid, "preview")
    frames = os.path.join(out_dir, "frames")
    os.makedirs(frames, exist_ok=True)
    # ART-06 pool heads (spec pool.headOnly) keep the base body: only the head sheet is worth rendering.
    head_only = bool(specs.read_character_spec(cid).get("pool", {}).get("headOnly"))
    if head_only:
        return head_sheet_only(cid, engine, blend, out_dir, frames, args)
    bpy.ops.wm.open_mainfile(filepath=blend)
    rig = bpy.data.objects[f"{cid}_rig"]
    cam = setup_scene(engine)
    try:
        show_lod(cid, 0)
        cam.data.lens = 50
        cam.location = (0, -4.6, 1.05)
        look_at(cam, (0, 0, 0.9))
        probe_path = os.path.join(frames, "turn_000.png")
        rig.rotation_euler = (0, 0, 0)
        render(probe_path, 520, 900)
    except Exception as err:
        if engine == "cycles":
            raise
        state.log(f"  EEVEE render failed headless ({err}); falling back to Cycles CPU")
        engine = "cycles"
        bpy.ops.wm.open_mainfile(filepath=blend)
        rig = bpy.data.objects[f"{cid}_rig"]
        cam = setup_scene(engine)
        show_lod(cid, 0)
        cam.data.lens = 50
        cam.location = (0, -4.6, 1.05)
        look_at(cam, (0, 0, 0.9))
        render(os.path.join(frames, "turn_000.png"), 520, 900)
    state.log(f"  engine: {bpy.context.scene.render.engine}")

    turn = [os.path.join(frames, "turn_000.png")]
    for i in range(1, 8):
        rig.rotation_euler = (0, 0, math.radians(45 * i))
        p = os.path.join(frames, f"turn_{45 * i:03d}.png")
        render(p, 520, 900)
        turn.append(p)
    rig.rotation_euler = (0, 0, 0)

    head_z = 1.6 if args.get("headZ") is None else float(args["headZ"])
    cam.data.lens = 85
    heads = []
    for name, angle in (("front", 0), ("threequarter", 35)):
        rig.rotation_euler = (0, 0, math.radians(angle))
        cam.location = (0, -0.95, head_z)
        look_at(cam, (0, 0, head_z - 0.02))
        p = os.path.join(frames, f"head_{name}.png")
        render(p, 640, 640)
        heads.append(p)
    rig.rotation_euler = (0, 0, 0)

    cam.data.lens = 50
    cam.location = (0, -4.6, 1.05)
    look_at(cam, (0, 0, 0.9))
    lods = []
    for lod in range(4):
        if not any(o.name.startswith(f"{cid}_LOD{lod}_") for o in bpy.data.objects):
            continue
        show_lod(cid, lod)
        p = os.path.join(frames, f"lod{lod}.png")
        render(p, 520, 900)
        lods.append(p)
    show_lod(cid, 0)

    sheets = {
        "turntable": os.path.join(out_dir, "turntable.png"),
        "head": os.path.join(out_dir, "head.png"),
        "lods": os.path.join(out_dir, "lods.png"),
    }
    contact_sheet(turn, 4, sheets["turntable"])
    contact_sheet(heads, 2, sheets["head"])
    contact_sheet(lods, len(lods), sheets["lods"])
    for k, v in sheets.items():
        state.log(f"  {k}: {state.rel(v)}")

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        state.mark_done(step_key, step_hash,
                        outputs={state.rel(v): state.describe_output(v) for v in sheets.values()},
                        info={"engine": bpy.context.scene.render.engine})
    state.log(f"{STEP}: {cid} OK")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
