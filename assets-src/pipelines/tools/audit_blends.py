"""audit_blends.py: READ-ONLY census of every .blend under assets-src/work (ART audit, 2026-12-15).
Opens each file without saving, records mesh objects (triangles, UV layers, materials, shape keys, modifiers), armatures
and images (size, packed or path), and writes assets-src/out/audit/blends.json (resumable: files already in the json are skipped).
Usage: blender -b --python audit_blends.py -- <assets-src dir> [--limit N]
"""
import bpy, sys, os, json, time

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
root = argv[0]
limit = int(argv[argv.index('--limit') + 1]) if '--limit' in argv else 10**9
outp = os.path.join(root, 'out', 'audit', 'blends.json')
os.makedirs(os.path.dirname(outp), exist_ok=True)
data = json.load(open(outp)) if os.path.exists(outp) else {}

files = []
for dp, dn, fn in os.walk(os.path.join(root, 'work')):
    for f in fn:
        if f.endswith('.blend'):
            files.append(os.path.join(dp, f))
files.sort()
done = 0
for fp in files:
    rel = os.path.relpath(fp, root).replace('\\', '/')
    if rel in data:
        continue
    if done >= limit:
        break
    t0 = time.time()
    try:
        bpy.ops.wm.open_mainfile(filepath=fp, load_ui=False)
    except Exception as e:
        data[rel] = {'error': str(e)[:200]}
        continue
    meshes = []
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        me = ob.data
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        dims = [round(v, 3) for v in ob.dimensions]
        meshes.append({'n': ob.name, 'tris': tris, 'verts': len(me.vertices), 'uv': len(me.uv_layers), 'mats': len(me.materials),
                       'keys': len(me.shape_keys.key_blocks) if me.shape_keys else 0, 'mods': [m.type for m in ob.modifiers][:6],
                       'dims': dims, 'hidden': ob.hide_viewport or ob.hide_render})
    imgs = []
    for im in bpy.data.images:
        if im.type in ('RENDER_RESULT', 'COMPOSITING'):
            continue
        imgs.append({'n': im.name, 'size': [im.size[0], im.size[1]], 'packed': bool(im.packed_file), 'path': im.filepath[:120], 'src': im.source})
    data[rel] = {'meshes': meshes, 'images': imgs, 'armatures': sum(1 for o in bpy.data.objects if o.type == 'ARMATURE'),
                 'materials': len(bpy.data.materials), 'collections': len(bpy.data.collections), 'bytes': os.path.getsize(fp), 'sec': round(time.time() - t0, 2)}
    done += 1
    if done % 10 == 0:
        json.dump(data, open(outp, 'w'))
        print('audit_blends', done, rel, flush=True)
json.dump(data, open(outp, 'w'))
print('audit_blends done', len(data), 'of', len(files))
