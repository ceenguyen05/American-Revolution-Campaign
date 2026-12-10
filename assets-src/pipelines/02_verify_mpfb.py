"""02_verify_mpfb.py: prove the MPFB packs are usable headless.

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/02_verify_mpfb.py

Checks (fails the run if any is false):
  - more than 0 skins, eyes, eyebrows, eyelashes and proxies are listed by MPFB
  - the faceunits01 (ARKit) and visemes02 (Oculus) packs are installed
  - on a fresh basemesh, FaceService loads all 15 visemes and all 52 ARKit units as shape keys
Writes assets-src/logs/mpfb-probe.json. run.mjs skips this step when its inputs (this script,
the installed-pack fingerprints, Blender and MPFB versions) are unchanged.
"""

import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import state  # noqa: E402

import bpy  # noqa: E402

STEP = "02_verify_mpfb"
MPFB_MODULE = "bl_ext.blender_org.mpfb"
PROBE_PATH = os.path.join(state.LOGS_DIR, "mpfb-probe.json")


def main():
    bpy.ops.preferences.addon_enable(module=MPFB_MODULE)
    from bl_ext.blender_org.mpfb.services.assetservice import AssetService
    from bl_ext.blender_org.mpfb.services.faceservice import (
        ARKIT_FACEUNITS, META_VISEMES, FaceService)
    from bl_ext.blender_org.mpfb.services.humanservice import HumanService
    from bl_ext.blender_org.mpfb.services.locationservice import LocationService
    from bl_ext.blender_org.mpfb.services.targetservice import TargetService

    AssetService.update_all_asset_lists()
    counts = {
        "skins": len(AssetService.list_mhmat_assets("skins")),
        "eyes": len(AssetService.list_mhclo_assets("eyes")),
        "eyebrows": len(AssetService.list_mhclo_assets("eyebrows")),
        "eyelashes": len(AssetService.list_mhclo_assets("eyelashes")),
        "teeth": len(AssetService.list_mhclo_assets("teeth")),
        "tongue": len(AssetService.list_mhclo_assets("tongue")),
        "hair": len(AssetService.list_mhclo_assets("hair")),
        "clothes": len(AssetService.list_mhclo_assets("clothes")),
        "proxies": len(AssetService.list_proxy_assets("proxymeshes")),
    }
    faceunits01 = FaceService.is_faceunits01_installed(force_recheck=True)
    visemes02 = TargetService.target_full_path("viseme_aa") is not None

    # Load both packs onto a throwaway basemesh and count the resulting shape keys.
    basemesh = HumanService.create_human()
    FaceService.load_targets(basemesh, load_microsoft_visemes=False, load_meta_visemes=visemes02,
                             load_arkit_faceunits=faceunits01)
    keys = [k.name for k in basemesh.data.shape_keys.key_blocks] if basemesh.data.shape_keys else []
    viseme_keys = sorted(n for n in keys if n in META_VISEMES)
    arkit_keys = sorted(n for n in keys if n in ARKIT_FACEUNITS)

    proxies = sorted(os.path.basename(str(p)) for p in AssetService.list_proxy_assets("proxymeshes"))
    probe = {
        "mpfbUserData": os.path.normpath(LocationService.get_user_data()),
        "counts": counts,
        "proxies": proxies,
        "faceunits01Installed": faceunits01,
        "visemes02Installed": visemes02,
        "visemeShapeKeys": len(viseme_keys),
        "arkitShapeKeys": len(arkit_keys),
        "missingVisemes": sorted(set(META_VISEMES) - set(viseme_keys)),
        "missingArkit": sorted(set(ARKIT_FACEUNITS) - set(arkit_keys)),
        "checkedAt": state.now_iso(),
    }

    failures = [f"{k} = 0" for k in ("skins", "eyes", "eyebrows", "eyelashes", "proxies") if counts[k] == 0]
    if not faceunits01:
        failures.append("faceunits01 not installed")
    if not visemes02:
        failures.append("visemes02 not installed")
    if len(viseme_keys) != len(META_VISEMES):
        failures.append(f"visemes loaded {len(viseme_keys)}/{len(META_VISEMES)}")
    if len(arkit_keys) != len(ARKIT_FACEUNITS):
        failures.append(f"ARKit units loaded {len(arkit_keys)}/{len(ARKIT_FACEUNITS)}")
    probe["ok"] = not failures
    probe["failures"] = failures
    state.write_json(PROBE_PATH, probe)

    for k, v in counts.items():
        state.log(f"  {k:<10} {v}")
    state.log(f"  proxies: {', '.join(proxies)}")
    state.log(f"  faceunits01 installed: {faceunits01}; visemes02 installed: {visemes02}")
    state.log(f"  shape keys loaded: {len(viseme_keys)}/15 visemes, {len(arkit_keys)}/52 ARKit units")
    if failures:
        raise RuntimeError("MPFB verification failed: " + "; ".join(failures))

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        state.mark_done(step_key, step_hash,
                        outputs={state.rel(PROBE_PATH): state.describe_output(PROBE_PATH)},
                        info={"counts": counts, "visemes": len(viseme_keys), "arkit": len(arkit_keys)})
    state.log(f"{STEP}: OK")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
