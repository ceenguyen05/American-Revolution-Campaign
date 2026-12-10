"""01_mpfb_install_packs.py: install the MPFB asset-pack zips fetched by 00_fetch_sources.mjs.

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/01_mpfb_install_packs.py -- [--force]

Idempotent: one state entry per pack ("01_mpfb_install_packs:<id>"), keyed on the zip's sha256
and this script's hash. Each install writes a file manifest (assets-src/logs/mpfb/<id>.files.json);
a pack is re-extracted if any manifest file is missing from the MPFB user data folder.
Does what MPFB's own "Load pack from zip file" operator does (validate, extract, refresh lists),
plus a guard against zip entries that would escape the data folder.
"""

import os
import sys
import zipfile

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import state  # noqa: E402

import bpy  # noqa: E402

STEP = "01_mpfb_install_packs"
MPFB_MODULE = "bl_ext.blender_org.mpfb"


def enable_mpfb():
    bpy.ops.preferences.addon_enable(module=MPFB_MODULE)
    from bl_ext.blender_org.mpfb.services.locationservice import LocationService  # noqa: E402
    from bl_ext.blender_org.mpfb.services.assetservice import AssetService  # noqa: E402
    return LocationService, AssetService


def safe_members(zf, data_dir):
    """All member names, refusing absolute paths and '..' traversal out of data_dir."""
    root = os.path.realpath(data_dir)
    names = []
    for info in zf.infolist():
        name = info.filename
        if name.startswith(("/", "\\")) or (len(name) > 1 and name[1] == ":"):
            raise RuntimeError(f"zip entry has an absolute path: {name}")
        target = os.path.realpath(os.path.join(root, name))
        if target != root and not target.startswith(root + os.sep):
            raise RuntimeError(f"zip entry escapes the data folder: {name}")
        names.append(name)
    return names


def install_pack(src, zip_path, data_dir, AssetService, script_sha, force):
    key = f"{STEP}:{src['id']}"
    manifest = os.path.join(state.LOGS_DIR, "mpfb", f"{src['id']}.files.json")
    zip_sha = state.sha256_file(zip_path)
    item_hash = state.inputs_hash([], {"zip": zip_sha, "script": script_sha, "dataDir": data_dir})
    entry = state.get_entry(key)
    if not force and state.entry_is_fresh(entry, item_hash):
        state.log(f"skip  {src['id']} (installed, {entry['manifests'][0]['files']} files)")
        return entry["manifests"][0]

    state.mark_running(key, item_hash)
    try:
        check = AssetService.check_asset_pack_zip(zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            names = safe_members(zf, data_dir)
            if check is None:
                zf.extractall(data_dir)
                files = [n for n in names if not n.endswith("/")]
            else:
                state.log(f"  zip layout note: {check}; using MPFB's fix-and-extract")
                files = None
        if files is None:
            result = AssetService.fix_and_extract_asset_pack_zip(zip_path, data_dir)
            if result is not None:
                raise RuntimeError(f"MPFB could not install the pack: {result}")
            # The fix strips one extra root folder from each entry.
            files = []
            for n in names:
                if n.endswith("/"):
                    continue
                parts = n.split("/", 1)
                if len(parts) == 2:
                    files.append(parts[1])

        state.write_json(manifest, {"pack": src["id"], "zipSha256": zip_sha, "root": data_dir,
                                    "files": sorted(files)})
        fp = state.manifest_fingerprint(state.rel(manifest), data_dir)
        if not fp or fp["files"] != len(files):
            raise RuntimeError(f"after extraction only {fp and fp['files']} of {len(files)} files exist")
        m = {"manifest": state.rel(manifest), "root": data_dir, "files": fp["files"], "bytes": fp["bytes"]}
        state.mark_done(key, item_hash, manifests=[m], info={"zipSha256": zip_sha})
        state.log(f"done  {src['id']}: {fp['files']} files, {fp['bytes'] / 1048576:.1f} MB")
        return m
    except Exception as err:
        state.mark_failed(key, err)
        raise


def main():
    args = state.script_args()
    force = bool(args.get("force"))
    LocationService, AssetService = enable_mpfb()
    data_dir = os.path.normpath(LocationService.get_user_data())
    os.makedirs(data_dir, exist_ok=True)
    state.log(f"MPFB user data: {data_dir}")

    spec = state.read_json(os.path.join(state.SPECS_DIR, "sources.json"))
    packs = [s for s in spec["sources"] if s.get("enabled") and s.get("kind") == "mpfb-pack"]
    script_sha = state.sha256_file(os.path.abspath(__file__))

    manifests = []
    for src in packs:
        zip_path = os.path.join(state.RAW_DIR, src["file"])
        if not os.path.exists(zip_path):
            raise RuntimeError(f"{src['id']}: {zip_path} is missing; run 00_fetch_sources first")
        manifests.append(install_pack(src, zip_path, data_dir, AssetService, script_sha, force))

    AssetService.update_all_asset_lists()

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        state.mark_done(step_key, step_hash, manifests=manifests,
                        info={"dataDir": data_dir, "packs": [p["id"] for p in packs]})
    total = sum(m["files"] for m in manifests)
    state.log(f"{STEP}: {len(manifests)} pack(s), {total} files installed")


try:
    main()
except Exception as exc:  # make the failure obvious in the log, then fail the Blender run
    state.log(f"{STEP} FAILED: {exc}")
    raise
