# ADR 0006: Architect rulings on the engine and art plans

**Date:** 2026-12-02 · **Status:** accepted (architect) · **Resolves:** ADR 0005 §14, art-pipeline.md §7 and §1.4 cross-questions

ADR 0005 (engine technology, T-01) and `docs/research/art-pipeline.md` (T-02) are accepted, with the rulings below. ADR 0005 moves from proposed to accepted.

## Rulings

1. **Mission schema v2.** ADR 0005 §11 items 1–8 are accepted, and item 10 (`setEnvironment`) is pulled forward because the slice needs the dawn fog lifting on Lexington Green. Item 9 (cutscene cues) waits for E-08 and lands as an additive, optional v2.x field. Item 11 (per-group alertness) stays engine-internal. `MISSION_SCHEMA_VERSION` becomes 2. Task A-03 implements this (see ADR 0003 "v2 changes").
2. **Offline app shell.** A hand-rolled service worker generated from the Vite build manifest. No `vite-plugin-pwa`, to keep dependencies down. Owner: level-ui-qa-engineer (next to `vercel.json`). It ships with the vertical slice (task U-SW), because BRIEF §1 requires offline play. The service worker also owns stored mission packs (`arc-sw-packs-v1`), cached on first use; the engine never writes caches (amended by ADR 0010 §5).
3. **Animation split.** Accepted: art-director owns the rig, clips, retargeting and blendshapes; gameplay-engine-lead owns the runtime in `src/render/anim/`.
4. **bitecs (MPL-2.0).** Accepted. Used unmodified from npm, with a CREDITS row naming the license and linking the source. If we ever patch a bitecs file, that file's source must be published; koota (ISC) is the fallback.
5. **ESLint.** Accepted: per-folder `no-restricted-imports` for ADR 0005 §7's boundaries, and `Math.random` banned outside `src/ui` and `src/audio`. The architect adds both with E-01 (task A-04).
6. **`?debug` and `?test=1` in production.** Allowed. Both are lazy chunks. Chunk names, globals and console output stay neutral (no tool or vendor names), per the no-AI-tells rule.
7. **Face rig standard.** The 15 Oculus visemes from MPFB `visemes02` (lip sync), plus a whitelist from MPFB `faceunits01` (ARKit names: blink, brows, emotions). At most 35 morphs per head (art-pipeline.md §1.4). MPFB does ship the ARKit pack, so ADR 0005 §14.7's premise is outdated. The morph-name contract is produced in ART-03 and consumed by E-09.
8. **Calibration hardware.** The user has no second machine (answered 2026-12-02). High/Ultra thresholds ship extrapolated from the baseline, and players can override the preset in Settings.
9. **Asset format (both plans agree).** Each mission's geometry is a meshopt `.glb` that references external KTX2 textures in tier folders (`tex/512|1k|2k/`; no 4K tier per ADR 0007), rewritten at load by `LoadingManager.setURLModifier`. ETC1S for base color, roughness and AO. UASTC for normals, ORM and hero skin.
10. **Pack hosting** (superseded by ADR 0007: Vercel only, static deploy first, Blob for overflow up to 700 MB). One pack manifest with a configurable base URL, so moving to another host is a config change. The vertical slice serves its packs as static files from the Vercel deploy (`public/packs/`). ADR 0005 §8's "mission packs on Vercel Blob" line is superseded by this ruling.
11. **Placeholder art.** Engine tasks never wait on art. E-05 to E-11 use capsule proxies and the Quaternius CC0 placeholders until the matching ART-xx task lands.
