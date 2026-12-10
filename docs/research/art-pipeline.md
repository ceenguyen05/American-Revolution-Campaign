# Art pipeline and asset-sourcing plan

**Task:** T-02 · **Owner:** art-director · **Status:** complete (plan only, no assets produced) · **Date:** 2026-12-03

Scope: the vertical slice (Phase 3: "The Midnight Ride" + "Lexington & Concord") and the pipelines that make later missions cheap. Art direction is **grounded naturalism** (ADR 0002). Free/CC0 only. No local image-to-3D (no CUDA).

> **Current rules (ADR 0006, 0007, 0010, 0011):** hosting is Vercel only (static deploy + Blob). About 24 missions on 10 shared location sets, 0.5–1 km² maps. Texture tiers 512/1K/2K, no 4K (Ultra = 2K). The shared skin detail normal runs on every preset (ART-05b). Format: meshopt `.glb` + external tiered KTX2 (ruling 9). Face rig: ≤ 35 morphs under `assets-src/pipelines/specs/morph-contract.json` (32 used). Budgets in §6.5. Low packs live in git, High tiers on Blob with a Low fallback, no Git LFS.

License legend: **verified** = I read the license on the source page on the date given. **unverified** = I could not confirm it; do not use until someone does.

## 0. Summary

- **Humans:** MPFB 2.0.18 (installed) with CC0 MakeHuman packs. Rig `mixamo_unity` (64 bones, Mixamo names plus Root, Jaw and eye bones). Faces use MPFB's own `visemes02` (15 Oculus visemes, the same names TalkingHead drives) and `faceunits01` (52 ARKit) packs, both CC0. No packs are installed yet (~300 MB to fetch). GNM Head is Apache-2.0 and usable, but geometry-only with a different topology: Phase 4, for named-NPC identities.
- **Clothing:** no usable CC0/CC-BY 1775 garments exist. Build our own: pattern JSON, then cloth-sim drape in bpy, then pattern UVs, then MPFB MakeClothes `.mhclo`, so every garment refits to any body and LOD. Facings and regiments are material data.
- **Animation:** Quaternius UAL (CC0) first for generic motion, Mixamo (manual download, embed only, raw files never shipped) for the rest, and hand-keyed FP drill, riding and mount clips. Retargeting is constraints plus bake in bpy.
- **Horse:** Henry S "Horse" (CC BY 4.0, 30.7k faces, 28 clips), pending a vetting task; swap the western saddle for period tack.
- **Environment:** Poly Haven and ambientCG CC0 materials, Poly Haven "Pure Sky" HDRIs, procedural buildings, walls, fences and early-spring trees in bpy with impostors. Quaternius and Kenney props don't fit the realistic look.
- **Compression:** meshopt; UASTC for normals, ORM and hero skin; ETC1S for other base colors; tier folders 512/1K/2K. KTX-Software 4.4.2 is installed (`C:/Program Files/KTX-Software/bin/ktx.exe`).
- **Hosting:** Vercel only (ADR 0007, 0010). Low-tier packs ship from the static deploy (100 GB Fast Data Transfer a month); High texture tiers go to Vercel Blob (1 GB stored, 10 GB transfer a month), and the loader falls back to Low if Blob fails. Full limits: `docs/DEPLOY.md`.

## 1. Characters

### 1.1 What is installed (checked headless on this machine, 2026-12-03)

- **MPFB 2.0.18** (`bl_ext.blender_org.mpfb`, build 20261010) in Blender 5.3. Code is GPL-3.0-or-later (from its `blender_manifest.toml`). The code is a tool and never ships, so GPL does not touch the game.
- 145 `bpy.ops.mpfb.*` operators, all callable headless. The ones the pipeline needs: `create_human`, `human_from_mhm`, `human_from_presets`, `load_pack`, `load_library_skin`, `load_library_clothes`, `load_library_proxy`, `add_standard_rig`, `add_rigify_rig`, `generate_rigify_rig`, `load_face_shape_keys`, `configure_lip_sync`, `export_copy`, `delete_helpers`, `bake_shapekeys`, `map_mixamo`, `reduced_doll`, `make_cyclic`, `mark_makeclothes_clothes`, `write_makeclothes_clothes`, `auto_transfer_weights`, `add_corrective_smooth`, `setup_hair_operator`, `generate_hair_cards_operator`, `bake_hair_operator`, `write_maketarget_target`.
- Bundled data: `base.obj` (MakeHuman hm08 topology), ~1,000 modelling targets, 34 FACS-like expression "units" per ethnic set (`mouth-open`, `mouth-pursing`, `mouth-compression`, `eye-left-closure`, `eyebrows-left-inner-up`, ...), three skin node trees (`makeskin`, `enhanced_skin`, `procedural_eyes`), 10 detail textures, and the rigs in 1.3.
- **Base mesh counts** (from `HumanService.create_human()`): 19,158 verts / 18,486 faces with helper geometry; **body only 13,380 verts / 13,378 quads (26,756 tris)**, one `UVMap`. Helpers (eyes, lashes, teeth, tongue, tights, skirt, hair, joint cubes) are deleted on export.
- **No asset packs are installed.** Asset listing returned 0 skins, eyes, eyebrows, eyelashes, hair, clothes and proxies. The user data root is `C:\Users\caseyn\AppData\Roaming\Blender Foundation\Blender\5.3\extensions\.user\blender_org\mpfb\data\`.

### 1.2 MPFB asset packs: license and download

License basis: the MakeHuman license page says "All core assets are shared under Creative Commons, CC0" and "you are free to do as you see fit with the asset or derivates of the assets". It does not separately address exported characters, but a character built only from CC0 assets plus our own work carries no obligations. The asset-pack index groups every pack under a CC0 or CC-BY heading. Checked 2026-12-03: <http://static.makehumancommunity.org/about/license.html>, <http://static.makehumancommunity.org/assets/assetpacks.html>.

| Pack | Contents | License | Download (mirror 1; mirror 2 is `files2.`) | Use |
|---|---|---|---|---|
| `makehuman_system_assets` | Skins (young/middle/old, African/Asian/Caucasian, M/F), 11 eyes, eyebrow001-012, eyelashes01-04, teeth, tongue, 10 hair, **7 proxies** (`male1591`, `female1605`, `proxy741`, `male_generic`, `female_generic`, `male_muscle_13290`, `female_muscle_13442`), modern clothes and shoes | **CC0** (verified, pack page) | `https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip` (**267 MB**) | Required. Skins, eyes, teeth, proxies for LODs |
| `skins01` / `skins02` | Natural female / male skins | CC0 (index) | via `/assets/assetpacks/skins01.html`, `skins02.html` | Required, better skin bases |
| `eyebrows01` / `eyelashes01` | High-res brows and lashes by Mindfront | CC0 (index) | `/assets/assetpacks/eyebrows01.html`, `eyelashes01.html` | Required |
| `visemes02` | 15 Meta/Oculus visemes, by Mika Suominen | CC0 (index lists functional packs as CC0; the pack page itself states no license) | `https://files.makehumancommunity.org/functional/visemes02.zip` (0.1 MB) | Required: silent speech |
| `faceunits01` | 52 ARKit face units, by Mika Suominen | CC0 (index; pack page states none) | `https://files.makehumancommunity.org/functional/faceunits01.zip` (0.2 MB) | Required: blink + emotions |
| `visemes01` | 22 Microsoft/SSML visemes | CC0 (index) | `.../functional/visemes01.zip` | Not needed |
| `haireditor` | Fur/hair styles for the hair editor | CC0 (index) | `/assets/assetpacks/haireditor.html` | Useful for queue/club hair grooms |
| `bodyparts05` | Beards and moustaches | CC0 (index) | `/assets/assetpacks/bodyparts05.html` | Rarely needed: most men in 1775 were clean-shaven (historian to confirm) |
| `hair01` | Mostly low-poly, stylized hair | CC0 | `/assets/assetpacks/hair01.html` | Skip: wrong look |
| `hair02`, `hair03`, `dress02/03`, `shirts02`, `hats03`, ... | Various | **CC-BY** | index | Avoid; if one is ever used, it needs a CREDITS row |
| `dress01`, `suits01`, `hats01`, `shoes01` | Modern garments | CC0 | index | Skip: not period. No period clothing exists in any pack |

Install headless: `bpy.ops.mpfb.load_pack(filepath=<zip>)` into the user data root, then re-probe the asset counts. Download size for the required set is about 300 MB, so it needs the Lead Architect's OK (first task in section 10).

### 1.3 Rigs and Mixamo compatibility

Rigs shipped in `data/rigs/` (counted from the JSON files):

| Rig | Bones | Notes |
|---|---|---|
| `default` / `default_no_toes` | 163 | MakeHuman rig with face bones |
| `game_engine` / `_with_breast` | 53 | Unreal-style names (`pelvis`, `spine_01`, `upperarm_l`, ...). No twist bones |
| **`mixamo`** | 52 | Exact `mixamorig:` names (`mixamorig:Hips` ... `mixamorig:RightHandThumb3`) |
| **`mixamo_unity`** | 64 | The 52 Mixamo bones + `Root`, `Jaw`, `LeftEye`/`RightEye`, 4 eyelid bones, 4 breast/buttock helpers |
| `cmu_mb` | n/a | Matches the CMU mocap BVH skeleton |
| `openpose` | n/a | Pose tooling, not for games |
| `rigify` (`human`, `human_toes`) | n/a | Rigify meta-rig to generate a control rig for hand-keyed clips |

**Pick: `mixamo_unity`.** It is Mixamo-compatible by name, adds a `Root` bone for root-motion extraction and eye bones for cheap gaze, and keeps one skeleton for body, FP arms and NPCs. The pipeline renames `mixamorig:Foo` to `Foo` at export: three.js `PropertyBinding.sanitizeNodeName` strips the colon anyway, and bare names keep tracks and bones consistent. No rig has forearm twist bones. 1775 coat sleeves and cuffs hide most candy-wrapping, and MPFB's `add_corrective_smooth` covers the rest. Twist bones are a Phase 4 option.

**Mixamo workflow** (MPFB's own doc, <https://static.makehumancommunity.org/mpfb/docs/rigging_posing/mixamo.html>, checked 2026-12-03): build a "reduced doll" (assets removed, shape keys baked, helpers deleted), export FBX, upload to Mixamo, download clips "without skin", import FBX with automatic bone orientation, then select both rigs and run "snap to mixamo", which adds copy-location/rotation constraints. Bake with visual keying. All of it is scriptable except the Mixamo website step, which needs an Adobe login and is done by hand (section 3).

### 1.4 Face and silent-speech shapes

**MPFB 2.0.18 does support visemes and ARKit shapes**, through `FaceService` (read in `services/faceservice.py`):
- `visemes02`: the 15 Meta/Oculus visemes `viseme_sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, I, O, U`. These are exactly the names `met4citizen/TalkingHead` (MIT, verified via GitHub API) drives, so its English text-to-viseme rules can be adapted to caption text with no renaming.
- `faceunits01`: the 52 ARKit units (`eyeBlinkLeft/Right`, `browInnerUp`, `mouthSmileLeft`, `jawOpen`, `tongueOut`, ...).
- `visemes01`: 22 Microsoft visemes (not needed).
- `FaceService.load_targets(basemesh, load_meta_visemes=True, load_arkit_faceunits=True)` adds them as zero-weight shape keys. `FaceService.interpolate_targets(basemesh)` copies them onto MHCLO-fitted children (eyebrows, eyelashes, beards, proxies) through the MHCLO vertex binding. The export-copy panel has matching "load visemes / faceunits" switches and keeps those keys when it bakes the modelling keys.
- Both packs are installed (ART-01) and used by ART-03. `FaceService.is_faceunits01_installed()` probes for `cheekPuff`.

**Runtime whitelist** (keeps morph count and file size down; about 33 morphs):
- 15 visemes.
- Blink and gaze: `eyeBlinkLeft`, `eyeBlinkRight`, `eyeSquintLeft/Right`, `eyeWideLeft/Right`. Gaze itself uses the `LeftEye`/`RightEye` bones.
- Emotion: `browInnerUp`, `browDownLeft/Right`, `browOuterUpLeft/Right`, `mouthSmileLeft/Right`, `mouthFrownLeft/Right`, `mouthPressLeft/Right`, `cheekSquintLeft/Right`, `noseSneerLeft/Right`, `jawOpen`.
- The head and neck are split into their own primitive (about 4k verts), so morph textures stay small. Brows and lashes get the interpolated blink and brow morphs.
- Emotion presets are data (weights per unit), keyed by the caption tone tags in BRIEF §6: neutral, warm, happy, sad, angry, afraid, surprised, determined, contempt, pain, exhausted.

**Fallback if the packs look poor:** scripted bpy can bake visemes from MPFB's bundled expression units with `shape_key_add(from_mix=True)` after setting weighted recipes. For example, `PP` = mouth-compression 0.8; `FF` = mouth-depression-retraction 0.5 + mouth-eversion 0.3; `aa` = mouth-open 0.7; `O` = mouth-open 0.4 + mouth-pursing 0.6; `U` = mouth-pursing 0.9 + mouth-protusion 0.4; `E` = mouth-open 0.3 + mouth-retraction 0.5; `I` = mouth-retraction 0.6 + mouth-open 0.15; blink = eye-left/right-closure 1.0. Recipes live in JSON, and the script renders a contact sheet for review.

### 1.5 Google GNM Head

- **What it is:** Google's parametric 3D statistical head model, released July 2026 (tech report arXiv 2607.23687). It has identity and expression blendshapes, neck and eyeball joints, and skin, eye, teeth/gum and tongue regions in a UDIM UV layout. Backends are NumPy (primary), JAX, PyTorch and TensorFlow, and semantic samplers make identities by sex and ancestry and expressions such as "happy" and "surprise". It is geometry only: no per-identity albedo, no hair, no body.
- **License:** **Apache-2.0 for the code and the model weights.** Checked 2026-12-03 at <https://github.com/google/GNM> (README: "This project is licensed under the Apache License, Version 2.0"), via the GitHub API (`Apache-2.0`), and at <https://huggingface.co/google/gnm-v3> ("This project and model weights are licensed under the Apache License, Version 2.0"). Commercial use is fine. It needs the license text and attribution in Credits.
- **Usable?** Legally yes. Practically it is not drop-in: different topology from MPFB, no textures, and it needs a Python 3.13 venv with TensorFlow, which is not installed. It runs fine on CPU.
- **Plan:** not on the slice critical path. In Phase 4 it can become an **identity source for named NPCs** (Washington, Revere, Hancock and others need distinct faces): sample or hand-tune a GNM identity, export OBJ, align on landmarks, raycast-project MPFB head verts onto it, and save as an MPFB custom target (`write_maketarget_target`). That keeps MPFB topology, UVs, rig and visemes. The same transfer can improve emotion shapes.

### 1.6 Budgets per character

Triangles are for everything the character draws (body with hidden parts deleted, outfit, hair, eyes, brows, lashes, teeth).

| Tier | LOD0 | LOD1 | LOD2 | LOD3 / far | Bones | Morphs | Materials (draw calls) | Textures (High tier) |
|---|---|---|---|---|---|---|---|---|
| **Hero / player** (also cutscene close-ups) | ≤ 60k | 25k | 10k | 3k | 64 | ~33 (head only) | ≤ 6: skin, eyes, hair, outfit, accessories (metal/leather), teeth | Skin 2K plus the shared skin detail normal and mask (all presets, ART-05b), outfit atlas 2K, hair 1K, eyes 512 |
| **Named NPC** | ≤ 35k | 15k | 6k | 2k | 64 | ~33 | ≤ 4 | Skin 1K, outfit 1K, hair 1K |
| **Crowd / line soldier** | ≤ 15k | 6k | 2k | impostor or 800-tri proxy beyond ~60 m | 52 (no face bones) | 0 to 2 (blink) | 1 to 2 (merged atlas) | One 1K atlas (512 on Low) |

- LODs come from MPFB's own proxies (`male1591` / `female1605` ~1.6k quads, `proxy741`), with outfits refit to them through MHCLO and decimated in Blender, so UVs and weights survive.
- Body faces under clothing are deleted using MHCLO delete-groups. That alone removes 30-60% of body tris for a coated soldier.
- Texture set per material: base color (sRGB), normal, and ORM (R occlusion, G roughness, B metalness). Skin adds the shared detail-normal tile (pores and lines, cavity in alpha) and skin mask (R detail strength, G thinness, B blink lid), one set for every MPFB character, plus a wrap-lighting SSS tint. Per-preset settings are in `assets-src/pipelines/specs/skin-shader.json` and the pipeline README (ART-05b). Wool uses `sheen` and `sheenRoughness` on `MeshPhysicalMaterial`, which reads well on fulled broadcloth.
- Hair: MPFB particle grooms baked to cards (`generate_hair_cards_operator`), 1K albedo+alpha, alpha-to-coverage with TAA. Period styles: clubbed and queued hair, a few officer wigs, women's hair under caps.

## 2. Period clothing

**Gate:** every garment is checked against `docs/research/uniforms-and-clothing.md` (R-08). Where a garment spec below differs from R-08, R-08 wins: regiments at Lexington and Concord, militia dress (no hunting shirts there) and lace patterns come from it.

### 2.1 Slice outfits (one hero body, three variants, plus a female civilian)

| Variant | Garments (working list) | Accessories |
|---|---|---|
| **Regular** (British private, 1775) | Linen shirt, neck stock, red wool regimental coat (lapels, cuffs, collar in the facing color, regimental lace, turnbacks, shoulder straps; wings for flank companies), white or buff waistcoat, breeches, gaiters, cocked hat (battalion) or company cap | Crossbelts, cartridge box, bayonet and scabbard, haversack, canteen, knapsack |
| **Militia** (Massachusetts, April 1775) | Civilian dress: linen shirt, neckcloth, wool waistcoat, wool coat or short jacket, breeches, wool stockings, buckled shoes, round or cocked felt hat | Powder horn, shot pouch, haversack, blanket roll |
| **Civilian (male)** | Shirt, neckcloth, waistcoat, frock coat, breeches, stockings, shoes, cocked hat; better cloth for gentry | Cane, greatcoat (night ride) |
| **Civilian (female)** | Shift, stays (silhouette), petticoats, English gown or short gown and petticoat, apron, neck handkerchief, linen cap, straw hat or hood, cloak | Pocket, pattens |

### 2.2 Modelling and fitting method (scripted bpy)

1. **Patterns as data.** Each garment is a JSON file of 2D pattern pieces in centimetres (front, back, sleeve, skirt, lapel, cuff), seam pairs, grain lines and fabric type. Patterns are drafted from period diagrams the historian cites. Pieces are parametric (chest, waist, sleeve length), so sizes come from the MPFB body's measurements.
2. **Panels to cloth.** `20_garment_build.py` makes flat panels, places them around the MPFB body in its rest pose, joins seams with Blender cloth "sewing springs", and runs the cloth sim on CPU (pressure off, body as collision, about 60-120 frames). The script bakes, applies the result at the settle frame, then remeshes or cleans to quads.
3. **UVs from the pattern.** Pattern pieces are the UV islands, so the fabric grain is correct and texture density stays even.
4. **Thickness and detail.** Solidify (2-4 mm wool), a seam bevel, a cuff and lapel roll via shrinkwrap offset, and a normal-map bake of top-stitching, buttonholes and folds from a high-res sim copy.
5. **MHCLO conversion.** MPFB MakeClothes (`mark_makeclothes_clothes`, `write_makeclothes_clothes`) writes a `.mhclo` with vertex binding to the base mesh, delete-groups (hidden body parts) and weights. **This is what makes new characters cheap:** one garment refits to any MPFB body shape, age or sex macro and to the proxy LODs.
6. **Stiff vs. soft.** Coats, waistcoats and breeches are sim-draped once and then skinned. Coat skirts, petticoats and gown skirts get blended thigh/hip weights. Phase 4 can add 2-4 skirt bones with spring physics in the engine (secondary motion while running and riding).
7. **Rigid accessories** are procedural meshes: buttons (instanced), buckles, cartridge box, powder horn, canteen, crossbelts (curve along the torso surface). A cocked hat is a felt disc with a crown, three brim faces cocked up by a script and a cockade. Each is rigidly weighted to one bone.
8. **Variants by material, not mesh.** The coat has material slots or a mask for body cloth, facing, lace and buttons. Regiment variants are a data table (facing color, lace pattern, button metal) from the uniforms doc. One mesh serves many regiments.
9. **Fit tests** (automatic): raycast body-through-cloth penetration count in rest pose and in 6 test poses (crouch, aim, ram, run, sit, ride) must stay under a threshold. Front, side and back screenshots go in the report.

Fabric materials (ART-05): a shared tiling library from CC0 Poly Haven scans, `rough_linen` (shirts), `caban` (fulled wool: waistcoats, breeches, coats; with `KHR_materials_sheen`) and `jersey_melange` (knitted stockings), made neutral by `71_fabric_textures.mjs` and tinted per garment from the R-08 palette (`specs/fabrics.json`, sources pinned in `specs/sources.json`). Pipeline as built: `assets-src/pipelines/README.md`, "Garments and outfits".

Edges, seams and layers (ART-05c, built): thickness comes from a turned hem on every open edge (a roll of 2-4 mm and a strip 10-15 mm back inside, after Taubin smoothing of the edge line), not from a solidify modifier, which would double every garment's triangles. Seams start closed before the sim (`seamSnap`) and the welded mesh settles for a few frames, so no seam is welded across a gap. Anchors (soft pins with a body target) hold the breeches crotch junction. Lower layers are pressed to a few millimetres from the body when an outer layer drapes over them, and `21_fit_outfit` pulls the real inner layer under the outer one before culling; culled regions are eroded so cut edges stay under cover. Pattern rule learned the hard way: a hem must be at least as wide as the layers it passes over, or it rides up (waistcoat skirts flare to about 113 cm at the hem).

### 2.3 Existing CC0 / CC-BY 18th-century clothing worth reusing

Short answer: **almost nothing usable; build our own.**
- MakeHuman packs: no period garments (checked the full index).
- Sketchfab, CC-BY 4.0 (search API, 2026-12-03): LadyLionStudios "Cocked Hat" (13,417 faces, uid `5775a03ef4354643a3cbc5145c286ff9`), "Tricorne Hat" (8,278 faces, `72a078c241e846448cb9695a874da9df`) and "Two Cornered Hat" (7,886, `07cdce6ff7a64207b300c75e2c7de8db`). These are candidates for a hat reference or reuse after visual vetting. klosterliv "1710's men's dress" (26,952 faces, `6572722ee4e545f0b3e35d19938c9e1f`) has the wrong decade's cut and is reference only.
- Excluded: the "Coat/Breeches/Dress from a traditional engraving" series (CC BY-NC-ND), and pirate and costume hats.
- CC0 museum scans (for example Virtual Museums of Malopolska on Sketchfab) are useful for props, not garments.

## 3. Animation

### 3.1 Mixamo terms

- **Adobe's official FAQ** (<https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html>) returned HTTP 403 to my fetcher on 2026-12-03, so **I could not read the current official text.**
- The FAQ as mirrored on the Adobe Community forum (posted 2022-09-29, not by marked staff) says: characters and animations are royalty-free for personal, commercial and non-profit projects including video games; no credit to Adobe or Mixamo is required; "really the only thing you can't do is distribute the raw character and animation files", including "blueprints, templates, or asset packages for video game engines"; and training machine-learning models is excluded. <https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400>
- **Status: partly verified.** Before the slice ships, someone opens the official FAQ in a normal browser and confirms. Logged as a risk.
- **Rules we follow:** raw Mixamo FBX stay in `assets-src/raw/mixamo/` (gitignored, never in `public/`). Only clips retargeted to our skeleton, resampled and meshopt-compressed inside character or mission `.glb` files ship. No standalone "animation library" downloads, and no "mixamo" in shipped file or clip names. Downloads need an Adobe login, so **the user downloads them by hand** from the list in 3.4, into `assets-src/raw/mixamo/`.

### 3.2 Free, redistributable alternatives

- **Quaternius Universal Animation Library 1 and 2:** **CC0** ("Free to use in personal, educational and commercial projects"; <https://quaternius.com/packs/universalanimationlibrary.html>, <https://quaternius.com/packs/universalanimationlibrary2.html>, checked 2026-12-03). 120+ and 130+ clips on one humanoid rig; FBX, GLB and Blend; root-motion and in-place exports. UAL1 covers 8-way locomotion, jog, sprint, crawl, sit, death, combat and emotes; UAL2 adds melee combos and parkour. The free Standard tier is a portion of each kit (the pages do not say which clips). **First source for generic locomotion**, since it needs no account and no redistribution caveats. *Checked in ART-04 (UAL1 Standard, 15.2 MB zip from itch.io, no account, CC0 License.txt inside):* 43 clips on a 65-bone UE-mannequin rig (T-pose rest; `_RM` file has root motion on `root`). Locomotion is forward only: `Idle_Loop`, `Walk_Loop`, `Walk_Formal_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Crouch_Idle_Loop`, `Crouch_Fwd_Loop`; no strafes, backpedal or turn-in-place (those are in the paid Pro tier). Also useful later: `Idle_Talking_Loop`, `Sitting_*`, `Interact`, `PickUp_Table`, `Hit_Chest`, `Hit_Head`, `Death01`, `Push_Loop`, `Fixing_Kneeling`, `Idle_Torch_Loop` (lantern), `Pistol_*`, `Jump_*`, `Roll`, `Swim_*`. Jog and sprint are stylized (5.4 and 8.3 m/s, 0.5 m foot lift).
- **CMU Graphics Lab mocap:** the terms quoted on Papers with Code say the data is "free for all uses" and may be in commercially sold products but not resold raw. I could not load the official FAQ (TLS error), so this is **unverified**. MPFB ships a matching `cmu_mb` rig. Avoid the 4TU FBX conversion, which is labeled CC BY-NC.

### 3.3 Retargeting to our rig in Blender

- **Mixamo to `mixamo_unity`:** names match. Import the FBX (automatic bone orientation), run `mpfb.map_mixamo` constraints, `bpy.ops.nla.bake(visual_keying=True, clear_constraints=True)`, then `mpfb.make_cyclic` for loops. Extract root motion to `Root` and trim. Push each clip to its own NLA track so the glTF exporter writes one animation per clip.
- **Quaternius UAL to `mixamo_unity`:** a bone-map JSON (UAL name to our name) plus rest-pose-offset copy-rotation constraints, baked the same way. One script, `30_retarget_anim.py`, handles both through the map.
- **Hand-keyed clips** (musket drill, reins, mount): author on a Rigify control rig generated by MPFB (`generate_rigify_rig`), bake to the deform bones, same export path.
- **Checks:** foot-slide metric (planted foot drift under 2 cm), hand-to-musket distance for two-hand clips, and a contact-sheet render of key frames.

### 3.4 Slice clip list

Sources: Q = Quaternius UAL (CC0), M = Mixamo (manual download; names are **search terms**, since I could not browse Mixamo without a login), H = hand-keyed in Blender.

| Group | Clips | Source |
|---|---|---|
| Locomotion | idle (2 variants), walk F/B/L/R, jog, run/sprint, turn-in-place L/R, start/stop | Q first, M fallback ("Walking", "Jog Forward", "Running", "Left Turn") |
| Crouch | crouch idle, crouch walk 4-way, stand-to-crouch | Q / M ("Crouch Idle", "Crouched Walking") |
| Mantle / vault | low-wall vault (1 m stone wall), climb-up ledge | Q (UAL2 parkour) / M ("Jumping Over", "Climbing") |
| Musket (third person, NPC) | musket idle, aim, fire recoil, reload (full drill compressed to ~6-8 s), shoulder arms, march with musket | M rifle clips as a base ("Rifle Idle", "Firing Rifle", "Rifle Walk") + **H** for the period reload (prime, cast about, cartridge, ram, return rammer, present) |
| Bayonet / melee | bayonet thrust, parry, butt stroke, charge run | M ("Stabbing"), Q (UAL2 melee), H polish |
| Riding | seated idle, walk/trot/canter/gallop rider loops (hips bob from the horse gait), lean, rein pull | H (seated pose + procedural hip offset driven by horse gait), M ("Sitting" as a base) |
| Mount / dismount | mount from left, dismount to left | H |
| Talk gestures | 4-6 standing talk loops (calm, emphatic, pointing, shrug, arms crossed, listening) | M ("Talking", "Arguing", "Pointing") / Q emotes |
| Hit / death | hit react front/back/L/R, stagger, deaths (front, back, knees), wounded crawl | Q deaths + M ("Hit Reaction", "Dying") |
| Civilian | carry object, open door, row a boat (Midnight Ride crossing), lantern hold | H / M ("Carrying", "Opening") |
| **First-person** | FP idle sway, walk/run bob (procedural), musket load steps (bite, prime, close pan, cast about, ram, return), present, fire, bayonet thrust, rein hold, pistol, carry | **H** (all FP clips are hand-keyed for the FP camera framing) |

### 3.5 First-person arms approach

- **Full-body awareness** (BRIEF §0): the player is the real character mesh. In the FP view the head primitive is hidden from the main camera but still casts shadows, so the player sees their own torso, legs and feet, and their mount when riding.
- **A dedicated FP arms mesh** on the same skeleton: hands, forearms and the current outfit's sleeves and cuffs, exported as a separate primitive from the same MHCLO garment so the cuffs always match the outfit. It renders in an FP pass with its own FOV (about 55-60° vs. 75° world) and depth range, so the musket never clips into walls.
- Upper-body FP clips drive the arms; the full body runs locomotion. Hands use IK targets on the musket (left hand on the fore-stock, right hand at the wrist) and on the reins. Camera on the head bone with stabilization.
- Hands are the most-viewed asset in the game, so they get the hero texture budget: 2K hand/sleeve region; the shared skin detail normal covers the hands on every preset.

## 4. Horse

Searched the Sketchfab API (downloadable, animated/rigged, CC0 and CC-BY filters), Poly Pizza and the open web on 2026-12-03. Licenses and counts below are from each model's API record. I viewed each candidate's thumbnail; I have **not** downloaded any model, so clip lists and rig quality still need a vetting pass (task A10).

| # | Model | Author | License | Faces / verts | Clips | Look | Link |
|---|---|---|---|---|---|---|---|
| 1 | **Horse** | Henry S (`henry_7`) | **CC BY 4.0** | 30,750 / 17,634 | **28** (names not in metadata) | Realistic proportions and PBR coat (paint/pinto), mane geometry; carries a **western saddle (anachronistic)** | <https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9> (uid `a6f860e43e364619bccb174a1ac7d0c9`, published 2025-11-10) |
| 2 | Horse | MAXDESIGN-3D | CC BY 4.0 | 14,646 / 7,996 | 1 ("Horse animated, Ready for games") | Realistic chestnut, good silhouette, thin mane | uid `6d0f9c1ce82f41048a282b6c47a50684` |
| 3 | Horse | `victorberdugo1` | CC BY 4.0 | 62,536 / 32,537 | 0 (not rigged) | Most realistic of the three: bay, white socks, good textures | uid `2f4639623e684c44acb68922585d7a09` |
| 4 | Horse | Quaternius (Poly Pizza) | CC0 | low-poly | animated (tag) | Stylized low-poly | <https://poly.pizza/m/qvTrSG9pZF> |

Excluded: WildMesh_3D "HORSE - Realistic (DEMO FREE)" (**CC BY-NC**); creatureanimator "Horse Walk/Trot/Run" (**CC BY-ND**: retargeting or compressing is a derivative); vmmaniac "Caballo Hermés animado" (labeled CC-BY, but its description says it is the creatureanimator ND model, so the license chain is unclear); kenchoo "Horse" (stylized); abhayexe "Horse Rigged" (2.9k faces, too coarse).

**Recommendation: #1, Henry S "Horse" (CC BY 4.0)**, the only realistic candidate that is rigged and has a large clip set. Vetting in A10: list the 28 clips and confirm walk, trot, canter, gallop, jump, idle and turn; check skin weights at the shoulders and hocks and texture resolution. Then:
- Remove the western saddle. Model a period English hunting/military saddle, saddle cloth, bridle, bit and girth in bpy.
- Retexture to a period-plausible coat (bay or brown). The historian confirms what Revere rode (traditionally a mare lent by Deacon John Larkin).
- LODs: 30k / 12k / 4k / impostor. 2K body atlas, 1K mane and tail cards.
- CC BY needs credit and a note of changes (CREDITS row in section 12).

**Fallbacks:** if #1's clips are thin, use #2's mesh with #1's clips (only if the skeletons map), or rig #3 with Rigify's quadruped meta-rig and hand-key the four gait cycles, about 3-4 extra tasks. #4 serves as the gameplay placeholder until A10 lands. In the engine, gaits blend by speed (walk, trot, canter, gallop), the FP camera bob is tuned per gait, and the rider's hips follow the saddle bone.

## 5. Environment

**Season check first:** 18-19 April 1775 is early spring in Middlesex County, so most trees should be bare or budding, grass just greening, and fields plowed or fallow. The historian confirms this in the battle and maps docs. It changes the art: trees need visible branch structure, not just leaf canopies.

### 5.1 Materials (all CC0)

Licenses verified 2026-12-03: Poly Haven "Our assets are all licensed as CC0" (<https://polyhaven.com/license>); ambientCG "All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License" and "You can include the raw files in your project, for example a video game" (<https://docs.ambientcg.com/license/>). IDs are from each site's API listing. Final picks happen in A11 after visual review.

| Surface | Poly Haven (`polyhaven.com/a/<id>`) | ambientCG (`ambientcg.com/view?id=<id>`) | Notes |
|---|---|---|---|
| Brick (Georgian houses, Old North Church) | `red_brick`, `red_brick_03`, `brick_wall_001`, `church_bricks_02`, `random_bricks_thick`, `castle_brick_02_red` | `Bricks094` | Need Flemish bond and lime mortar (historian); if no scan matches, generate the bond pattern in a script and borrow the brick surface detail |
| Clapboard | `brown_planks_07`, `distressed_painted_planks`, `dark_planks` (overlapping) | `WoodSiding001`-`009` | Painted (red, ochre, white) or unpainted weathered; tint in shader |
| Wood shingles (roofs, some walls) | none (Poly Haven roofing has slate and clay only) | `WoodSiding010`-`013` (shingle siding) | Or bake our own shingle trim from `rough_wood` with a geometry-nodes script |
| Slate (gentry roofs) | `roof_slates_02`, `roof_slates_03` | | Boston only |
| Rough timber, doors, floors | `rough_wood`, `rough_pine_door`, `raw_plank_wall`, `raw_wooden_floor_01`, `old_wood_floor`, `beam_wall_01` | | |
| Fieldstone walls | `rock_wall_04`, `rock_wall_06`, `broken_wall`, `medieval_wall_02` | `Rock030` | Walls are geometry: a script stacks decimated rock meshes along a spline, with the texture for distant LODs |
| Cobbles (Boston streets) | `medieval_blocks_05`, `mixed_rock_tiles` | | Historian: which Boston streets were paved |
| Dirt road with ruts | `dirt_aerial_02`, `dry_mud_field_001`, `red_dirt_mud_01`, `brown_mud_02`, `brown_mud_03` | | Avoid `aerial_mud_1` (tire tracks) |
| Meadow / pasture | `grass_ground`, `grass_path_2`, `grass_path_3`, `forrest_ground_01` | `Foliage001`, `Foliage006` (grass atlases) | Splat layers, plus GPU grass |
| Forest floor (early spring) | `forest_leaves_02`, `forest_leaves_04`, `forest_floor`, `dirt_floor` | `LeafSet030` (dry leaves) | Last autumn's leaf litter fits April |
| Plowed field | `dry_mud_field_001`, `brown_mud_dry` | | |
| River and shore (Charles, Concord) | `brown_mud_rocks_01`, `river_small_rocks`, `forrest_sand_01` | | Water itself is an engine shader |
| Boulders, ledge | `mossy_rock`, `lichen_rock`, `rock_3` | | |
| Bark | `tree_bark_03`, `bark_willow_02` | | |

### 5.2 Skies and HDRIs

Use Poly Haven **"Pure Sky"** variants (sky only, no ground). The regular HDRIs show South African or European landscapes on the horizon, which would break the setting; our terrain supplies the horizon. Each sky gets an analytic sun or moon directional light matched to the HDRI. Section 8 maps skies to scenes.

| Mood | Pure Sky IDs |
|---|---|
| Night, moon | `kloppenheim_02_puresky` (clear, stars, moon), `qwantani_moonrise_puresky`, `qwantani_moon_noon_puresky`, `kloppenheim_07_puresky` (overcast night) |
| Blue hour / dawn | `qwantani_dawn_puresky`, `qwantani_sunrise_puresky`, `citrus_orchard_puresky` |
| Misty / overcast morning | `kloppenheim_01_puresky`, `kloofendal_misty_morning_puresky`, `kloofendal_overcast_puresky` |
| Day, partly cloudy | `kloofendal_38d_partly_cloudy_puresky`, `kloofendal_48d_partly_cloudy_puresky`, `qwantani_mid_morning_puresky`, `farm_field_puresky` |
| Afternoon / dusk | `qwantani_afternoon_puresky`, `qwantani_late_afternoon_puresky`, `qwantani_dusk_1_puresky` |

Runtime: 2K equirect, or a 1K PMREM on Low, stored as KTX2 (UASTC HDR is not covered by gltf-transform; ship RGBM/RGBE-encoded or half-float `.ktx2` only after the engine lead confirms decoder support, otherwise a pre-filtered `.hdr` at 1K, about 3 MB).

### 5.3 Vegetation (CC0 / MIT) and impostors

Species for 1775 Middlesex County (historian to confirm): American elm (town greens), white and red oak, sugar and red maple, white pine, paper and grey birch, apple orchards, hedgerow shrubs (sumac, alder, viburnum), cattail and reed at river edges.

| Source | License | What it gives | Fit |
|---|---|---|---|
| Poly Haven models: `fir_tree_01`, `pine_tree_01`, `pine_sapling_small`, `fir_sapling`, `dead_tree_trunk`, `dead_tree_trunk_02`, `dry_branches_medium_01`, `nettle_plant`, `dandelion_01`, `moss_01`, `fern_02`, `grass_medium_01` | CC0 | Photoscanned, very heavy (pine 17.4M polys, fir 7.9M, grass clump 1.6M) | Use as impostor and bake sources, plus logs and debris. Never ship raw |
| ambientCG `LeafSet*` atlases (`LeafSet027` maple, `LeafSet019` needles, `LeafSet022`-`024` green, `LeafSet030` dry), `Foliage001`/`006` grass | CC0 | Cut-out leaf and grass cards | Leaf cards for our generated trees |
| Blender **Sapling Tree Gen** (bundled extension) | Code GPL; generated meshes are our content | Procedural branch skeletons, bare or leafed, by species parameters | **Primary tree generator** (bare spring branches) |
| **EZ-Tree** (`dgreenheck/ez-tree`) | MIT (GitHub API); bundled texture provenance unverified, so use our own CC0 textures | Procedural three.js trees, GLB export | Second generator, quick variants |

Plan: about 4 species × 3 variants × 2 states (bare/budding now; leafed for later missions), generated offline. LOD0 is about 8-15k tris with branch geometry; LOD1 is about 3k with branch cards; beyond ~80 m an **octahedral impostor** (2K atlas, 8×8 views, albedo + normal + depth) baked headless by `52_impostor_bake.py`, rendered with Cycles on CPU (always works headless). EEVEE headless needs a GPU context; try it, but don't depend on it. Grass is the engine's GPU-instanced TSL blades, colored from the splat map, with ambientCG grass cards for clumps. Shrubs are card clusters.

### 5.4 Buildings via scripted bpy

`50_building_gen.py` reads a building spec JSON and assembles modular pieces. Archetypes:
- **Georgian** (Boston, gentry): brick, 5-bay symmetry, gable or hipped roof, end chimneys, 12-over-12 sash, pedimented door, belt course.
- **Saltbox / Cape** (Lexington, Concord, Charlestown): clapboard, central chimney, long rear roof slope, small-pane sash, plank door.
- **Meetinghouse** (Lexington green).
- **Tavern** (Buckman Tavern).
- **Barns and outbuildings.**

Landmarks get hand-tuned specs from historian measurements:
- **Old North Church** (Christ Church, 1723). The 1775 steeple was later blown down (1804) and replaced, so today's steeple is not the 1775 one; the historian provides period drawings.
- **North Bridge.** The present bridge is a 20th-century replica; build the 1775 bridge from period sources.
- Docks, Charlestown waterfront, HMS *Somerset* (with the naval research).

Technique:
- Trim-sheet UVs (one shared 2K trim per style: window frames, cornices, door surrounds, corner boards) plus 2 tiling materials per building, merged into one mesh per LOD, so a building costs 2-3 draw calls.
- LOD0 about 5-15k tris; LOD1 at 40%; LOD2 a box with baked facade (about 300 tris); beyond 400 m it joins a merged district impostor.
- Interiors only where a mission enters them, as a separate interior pack.
- Stone walls (`53_stonewall_gen.py`) stack decimated rock instances along terrain splines, then bake to a strip mesh for LOD1+. Split-rail and post-and-rail fences are spline-driven too.

### 5.5 Props

| Source | License | Fit for grounded naturalism |
|---|---|---|
| **Poly Haven** props and furniture: `wooden_barrels_01`, `wooden_bucket_01/02`, `wooden_crate_02`, `wooden_lantern_01` (candle lantern), `wooden_bowl_01/02`, `wooden_spoon`, `carved_wooden_plate`, `ceramic_pot`, `brass_pot_01/02`, `brass_pan_01`, `wooden_axe`/`_02`/`_03`, `rusted_spade_01`, `wine_bottles_01`, `painted_wooden_chair_01/02`, `wooden_stool_01/02`, `painted_wooden_bench`, `WoodenTable_01`, `round_wooden_table_01`, `painted_wooden_cabinet`, `cannon_01` | CC0 | **Fits** (photoscanned PBR). Historian checks each (`cannon_01` carriage type, `spinning_wheel_01` is tagged Victorian, `Lantern_01` is a later hurricane lantern). Decimate and LOD |
| CC0 museum scans on Sketchfab (for example WirtualneMuzeaMalopolski bronze cannon barrel, candlesticks) | CC0 | Fits after heavy decimation; check the period |
| Sketchfab CC-BY | CC BY 4.0 | Case by case; each needs a CREDITS row |
| **Quaternius**, **Kenney** | CC0 | **Does not fit**: stylized low-poly. Greybox placeholders only, never shipped |
| Our own bpy scripts | ours | Period-specific items: muskets (Brown Bess, fowlers), cartridge boxes, carts, rowboat, hay ricks, lantern signal, broadsides |

## 6. Compression and budgets

### 6.1 Toolchain status (checked 2026-12-03)

- `gltf-transform` 4.5.1 is installed and has `meshopt`, `simplify`, `resize`, `etc1s`, `uastc`, `optimize` and `validate`.
- KTX-Software **4.4.2** is installed (user, 2026-12-02) at `C:/Program Files/KTX-Software/bin/ktx.exe`; the pipeline calls it by that path. It is a build tool, not shipped (Apache-2.0 for most components). WebP is only the pipeline's fallback when ktx is missing: it saves download size but not VRAM.

### 6.2 Per texture type

| Texture | Codec | Settings | Why |
|---|---|---|---|
| Normal maps (all) | UASTC | `--level 2 --rdo --rdo-lambda 2 --zstd 18` | ETC1S wrecks normals |
| Hero skin, face, hands base color | UASTC | `--level 2 --rdo --rdo-lambda 1 --zstd 18` | Faces show ETC1S blocking |
| ORM (occlusion/roughness/metal) | ETC1S (ADR 0007 default) | `--quality 224 --compression 2` | Watch for crosstalk between packed channels. If roughness bands show, use UASTC `--level 1 --rdo --rdo-lambda 4 --zstd 18` for that asset and note it in the budget report |
| Environment, prop, NPC and crowd base color | ETC1S | `--quality 192 --compression 2` | About 4-6× smaller than UASTC+zstd; fine at distance |
| Leaf/grass alpha cards | ETC1S | `--quality 224` | Alpha edges need the extra quality |
| UI, LUTs | none (PNG/WebP outside glTF) | | Not GPU-sampled in 3D |

### 6.3 Resize tiers per preset

| Preset | Default max | Hero face/hands | Terrain detail |
|---|---|---|---|
| Low | 512 | 1K | 512 |
| Medium | 1K | 1K | 1K |
| High | 2K | 2K | 2K |
| Ultra | 2K | 2K | 2K + detail normal |

The shared skin detail normal and mask (ART-05b) apply to every preset, at the 512 / 1k / 2k / 2k tiers for Low / Medium / High / Ultra: 99 / 274 / 324 / 324 KB download in total, once for the whole cast.

**Format (accepted, ADR 0006 ruling 9):** each asset is a meshopt **`.glb` that references external `.ktx2` textures** in tier folders `tex/512/`, `tex/1k/`, `tex/2k/` (no 4K, ADR 0007). The loader rewrites texture URLs with `LoadingManager.setURLModifier`, so geometry is stored once and the tiers cost only texture bytes.

### 6.4 Recipe (`70_optimize.mjs`, gltf-transform 4.5 CLI equivalent)

```
gltf-transform weld        in.glb  s1.glb
gltf-transform resample    s1.glb  s2.glb                      # animated assets
gltf-transform prune       s2.glb  s3.glb
gltf-transform uastc       s3.glb  s4.glb --slots "{normalTexture,occlusionTexture,metallicRoughnessTexture}" --level 2 --rdo --rdo-lambda 2 --zstd 18 --resize 2048
gltf-transform etc1s       s4.glb  s5.glb --slots "{baseColorTexture,emissiveTexture}" --quality 192 --compression 2 --resize 2048
gltf-transform meshopt     s5.glb  out_t2k.glb --level high    # EXT_meshopt_compression + quantize
gltf-transform validate    out_t2k.glb
```

- **Per-tier variant:** change `--resize`, and for hero materials swap base color to UASTC by `--pattern`.
- **LODs:**
  - Props and buildings: `gltf-transform simplify --ratio 0.5 / 0.25 / 0.1 --error 0.001 --lock-border true`.
  - Characters: MPFB proxies plus Blender decimate, which keeps UVs and weights better than a blind simplify on skinned meshes.
  - Trees: generator LODs plus impostors.
- The real script uses the gltf-transform Node SDK so it can read `budgets.json` and fail on: triangles per LOD, texture count and size, bones, morph count, materials.
- three.js decoders: `MeshoptDecoder` (MIT) and `KTX2Loader` with the Basis transcoder (Apache-2.0) ship in the bundle. The architect adds them to CREDITS Libraries.

### 6.5 Size targets

Budgets from ADR 0007 and ADR 0010. The per-pack numbers are **ceilings**; the campaign totals bind, so plan to the averages (location set 7 / 20 MB, mission 2 / 5 MB). Low uses the 512 tier and High the 2K tier. Medium (1K) sits in between and gets no separate cap. Ultra reuses the 2K files (plus terrain detail normals), so it adds almost nothing.

| Pack | Contents | Low | High |
|---|---|---|---|
| **common** | Player and NPC bodies, outfits, FP arms, musket and other weapons, horse, shared materials, trim sheets, skies | **≤ 30 MB** | **≤ 80 MB** |
| **location set** (about 10, each shared by 2-3 missions) | Terrain, buildings, vegetation, props and materials for one place (for example Boston, or the Lexington-Concord road) | **≤ 10 MB** | **≤ 30 MB** |
| **mission-unique** | Assets only one mission uses (a landmark interior, a unique NPC, a set piece) | **≤ 5 MB** | **≤ 15 MB** |

| Total | Target |
|---|---|
| **First interactive load** (BRIEF §6) | **< 25 MB** including code, wasm, fonts and audio. Art share about 14 MB or less: title scene at the 512 tier first, upgraded in the background. The engine lead owns the split |
| **Campaign storage** | **≤ 600 MB** across all tiers (static deploy for Low, Blob for High tiers) |
| **One full playthrough download** | **≤ 150 MB** on Low, **≤ 400 MB** on High (each pack is downloaded once, then cached) |

- `80_pack.mjs` writes a size report per pack and per tier and **exits non-zero when any budget above is exceeded**, including the running campaign total. The QA gate checks totals at the end of each act.
- Planning averages that fit the totals (ADR 0010): common 30 / 80 MB, location set 7 / 20 MB, mission-unique 2 / 5 MB (Low / High). Texture sharing (trim sheets, tiling materials in `common`) is what makes that possible.
- Measured so far: hero body + 32 face morphs = 1.65 / 2.75 / 6.81 MB at the 512 / 1K / 2K tiers (ART-03).
- No single file over 25 MiB (keeps packs streamable and far under GitHub's 50 MiB warning).

## 7. Hosting

Decided: **Vercel only** (ADR 0007), laid out in ADR 0010; limits and the user's deploy steps are in `docs/DEPLOY.md` (checked 2026-12-03).

- **Low packs and the app** ship as static files from the Vercel deploy (content-hashed `/packs/<packId>/<hash>/...`, immutable cache headers in `vercel.json`). They draw on the 100 GB monthly Fast Data Transfer and stay in git (about 250 MB at the ceilings, no file over 50 MiB, no Git LFS).
- **High texture tiers** go to Vercel Blob (1 GB stored, 10 GB transfer, 2,000 advanced operations a month). Blob is the tighter limit, so the pack loader (E-13) treats it as optional and falls back to the static Low tier on any failure.
- Over any Hobby limit, Vercel pauses (static) or locks (Blob) for up to 30 days and never bills. The fix for any overrun is cutting or compressing content.
- The service worker stores packs on first use (`arc-sw-packs-v1`, ADR 0010 §5), so played missions work offline.

## 8. Look: grounded naturalism targets

**Reference board** (look only, no assets used): *John Adams* (HBO, 2008), *Turn: Washington's Spies* (2014-17), *Barry Lyndon* (1975) for candlelit interiors, *The Last of the Mohicans* (1992) for forests and haze, *Assassin's Creed III* (2012) for game-scale colonial towns.

### 8.1 Global targets

- **Tone mapping:** `THREE.AgXToneMapping` on both renderers.
- **Exposure:** set per scene, in stops, from a scene-referred base; the auto-exposure range is clamped to ±1.5 EV so night stays dark.
- **Color grade:** one gentle 3D LUT (32³) per mood, built by a script from parameters, never hand-painted:
  - greens desaturated 10-15% and nudged toward olive;
  - highlights slightly warm, shadows neutral to cool;
  - a slight lift in the blacks (no crushed shadows);
  - overall saturation about 0.92.
  - Wool reds stay rich but never neon. Redcoat madder red sits around sRGB (150, 30, 35) in albedo; the historian confirms dye colors.
- **PBR sanity:** albedo between sRGB 30 and 240, roughness never below 0.25 except wet surfaces, metal, glass and eyes. `70_optimize.mjs` flags violations.
- **Atmosphere:**
  - Height fog plus aerial perspective (distance desaturation toward the sky color) on every preset.
  - Volumetric fog and god rays on High and Ultra only.
  - Ground mist in low fields at dawn.
  - Musket smoke as lit soft particles that linger (engine).
- **Lights:** one sun or moon directional plus HDRI IBL. Warm practical lights (candles and lanterns 1800-2200 K, hearths 1900 K) against cool ambient: the classic period-drama contrast.

### 8.2 Per scene

| Scene | Time | Sky / light | Exposure | Grade and fog |
|---|---|---|---|---|
| **Midnight Ride**: Boston, Charles crossing, ride to Lexington | ~22:00-01:00, 18-19 Apr 1775 | `kloppenheim_02_puresky` (clear, stars, moon), rotated so the moon matches the historian's azimuth and phase. Revere's own account mentions the moon rising. Moonlight about 4100 K, low intensity | +2.0 to +2.5 EV vs. day | Cool, desaturated (sat ~0.75); lantern and window pools warm; light river mist; the two lanterns in the steeple read clearly from Charlestown |
| **Lexington Green, dawn** | ~04:30-05:30, 19 Apr | Blue hour `qwantani_dawn_puresky`, warming to `qwantani_sunrise_puresky`; alternate `kloppenheim_01_puresky` if the historian's weather is grey | +1.0 to +1.5 EV | Low sun, long shadows, ground mist, cool-to-warm split; musket smoke backlit |
| **Concord, North Bridge** | ~09:00-10:00 | `qwantani_mid_morning_puresky` or `kloofendal_38d_partly_cloudy_puresky` | 0 EV | Neutral, crisp, light haze over the river |
| **Retreat to Boston** | afternoon | `kloofendal_48d_partly_cloudy_puresky`, then `qwantani_late_afternoon_puresky` | 0 to +0.5 EV | Dust from roads, heavier smoke, warmer late light |
| **Title screen** | dawn | same as Lexington dawn | | Slow camera move through mist and smoke (BRIEF §5d) |

## 9. Pipeline scripts plan

All under `assets-src/pipelines/` (tracked). Raw inputs in `assets-src/raw/` and work files in `assets-src/work/` (both gitignored). Outputs go to `assets-src/out/` and then, via the pack step, to `public/packs/` (slice) or a deploy folder for the external host.

### 9.1 Headless invocation

```powershell
& "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -noaudio `
  --python-exit-code 1 --python assets-src/pipelines/10_build_character.py -- --spec assets-src/pipelines/specs/characters/hero_m.json
```

- `--factory-startup` gives clean prefs on every run. MPFB still loads from the extensions folder and the scripts enable it with `addon_enable("bl_ext.blender_org.mpfb")`, as the probe confirmed.
- `--python-exit-code 1` makes Python errors fail the run.
- Script arguments come after `--`.
- Node steps run with `node assets-src/pipelines/70_optimize.mjs --asset hero_m`.
- `run.mjs` orchestrates the steps in order.

### 9.2 Idempotency via `assets-src/.pipeline-state.json`

Shared helpers are `common/state.py` and `common/state.mjs`. A step's key is `step:asset:variant`. Each entry records:
- `inputsHash`: sha256 of the input files, the spec JSON, the script file and its parameters;
- the outputs with their sha256;
- `status` (`running`, `done` or `failed`), timestamps, and the tool versions (Blender, MPFB, gltf-transform, ktx).

A step **skips** when `inputsHash` matches and every output exists with the recorded hash. It marks `running` before work and `done` after an atomic write (temp file plus rename), so an interrupted run re-does only the unfinished key. `run.mjs --from <step>` and `--force <key>` handle reruns.

```json
{ "version": 1, "steps": { "10_build_character:hero_m:base": {
  "status": "done", "inputsHash": "sha256:…", "tools": { "blender": "5.3.0", "mpfb": "2.0.18" },
  "outputs": { "assets-src/work/characters/hero_m.blend": "sha256:…" },
  "startedAt": "2026-12-04T10:00:00Z", "finishedAt": "2026-12-04T10:03:12Z" } } }
```

### 9.3 Scripts

| Script | Runs in | Inputs | Outputs |
|---|---|---|---|
| `common/state.py`, `common/state.mjs`, `common/bpy_utils.py` | both | n/a | Shared state, hashing, logging, render helpers |
| `00_fetch_sources.mjs` | Node | `specs/sources.json` (URL, sha256, license, author, credit line) | `assets-src/raw/<source>/...` (sha-checked); `assets-src/credits-pending.json`. Never fetches Mixamo |
| `01_mpfb_install_packs.py` | Blender | MPFB pack zips in `raw/mpfb/` | Packs installed; asset counts recorded in state |
| `10_build_character.py` | Blender | `specs/characters/<id>.json` (macros, targets, skin, eyes, brows, lashes, hair, rig `mixamo_unity`, LOD proxies) | `work/characters/<id>.blend` |
| `11_face_shapes.py` | Blender | character `.blend`, `specs/face/whitelist.json`, fallback recipes | Viseme and ARKit keys, pruned, interpolated to brows/lashes, head split; contact-sheet PNG |
| `20_garment_build.py` | Blender | `specs/garments/<id>.json` (pattern pieces, seams, fabric) | Draped garment + `.mhclo` in the MPFB user library; pattern-UV mesh; baked normal |
| `21_fit_outfit.py` | Blender | character + `specs/outfits/<id>.json` (garments, material variant table) | Fitted outfit, delete-groups, weights; penetration test report |
| `30_retarget_anim.py` | Blender | Clip FBX/GLB in `raw/anims/<source>/`, `specs/bonemaps/<source>.json`, `specs/clips.json` | Baked actions on our rig (`work/anims/<clip>.blend`); foot-slide report |
| `31_fp_arms.py` | Blender | character + outfit + FP clip `.blend` | FP arms mesh and clips |
| `40_horse_prep.py` | Blender | Horse source in `raw/horse/`, `specs/horse.json` | Cleaned rig, period tack, retexture, LODs |
| `50_building_gen.py`, `53_stonewall_gen.py`, `54_fence_gen.py` | Blender | `specs/buildings/*.json`, spline exports | Building, wall and fence meshes with LODs and trim UVs |
| `51_vegetation_gen.py`, `52_impostor_bake.py` | Blender | `specs/vegetation/*.json` | Tree LODs + octahedral impostor atlases (Cycles CPU) |
| `55_materials.py` | Blender/Node | Raw Poly Haven/ambientCG maps | Channel-packed ORM, tier-resized PNGs |
| `60_export_gltf.py` | Blender | Any `.blend` from steps 10-55 | `out/<asset>/<asset>.glb` (Blender glTF exporter: skins, morphs, NLA clips as animations, `mixamorig:` prefix stripped) |
| `70_optimize.mjs` | Node (gltf-transform SDK) | `out/<asset>/*.glb`, `specs/budgets.json` | `.gltf` + `.bin` + tiered `.ktx2`; validation and budget report (fails over budget) |
| `80_pack.mjs` | Node | `specs/packs/<mission>.json` | Content-hashed pack folders + `manifest.json` (sizes per tier) |
| `90_preview_render.py` | Blender | Any `.blend`/`.glb` | Turntable and front/side/back PNGs for review and reports |
| `run.mjs` | Node | `--steps`, `--asset`, `--from`, `--force` | Orchestration and a summary table |

Every step logs to `assets-src/logs/<step>-<asset>.log` and is safe to re-run.

## 10. Phase 3 art build order

Each task is 30-45 minutes, ends testable, and gets screenshots in the report. "Approval" means Lead Architect, and the user where the brief requires it.

| ID | Task | Depends on | Done when (test) |
|---|---|---|---|
| **A1** | Toolchain and sources: `common/state.*`, `run.mjs`, `specs/sources.json`, `00_fetch_sources.mjs`, `01_mpfb_install_packs.py`. Fetch MPFB system assets, skins01/02, eyebrows01, eyelashes01, visemes02, faceunits01 (~300 MB). Install KTX-Software 4.4.2 | **Approval** for the ~300 MB download and the KTX-Software install | Probe lists >0 skins, eyes, brows and proxies; `FaceService.is_faceunits01_installed()` is True; `ktx --version` works; a second `run.mjs` run reports all steps skipped |
| **A2** | Hero base body: `10_build_character.py` + `60_export_gltf.py` + `70_optimize.mjs` v1. Male hero, about 30, `mixamo_unity` rig, skin, eyes, brows, lashes, LODs from proxies | A1 | `gltf-transform validate` clean; budget report within the hero tier; turntable PNGs; loads in three.js (engine debug viewer or a gltf viewer) |
| **A3** | Face shapes: `11_face_shapes.py`: visemes02 + ARKit whitelist, head split, morph-name contract (`docs/research/art-pipeline.md` §1.4) shared with the engine/UI owners | A2 | glb has the 15 visemes and blink, brow and emotion morphs; 15-frame viseme contact sheet looks right; morph count ≤ 35 |
| **A4** | Animation pipeline: `30_retarget_anim.py` with the Quaternius UAL bone map; idle, walk, jog, run, crouch idle, crouch walk, turn | A2 (user downloads UAL Standard; CC0) | Clips play on the hero glb; foot-slide report under 2 cm; Mixamo bone map stubbed for when the user's downloads arrive |
| **A5** | Garment pipeline v1: `20_garment_build.py` + `21_fit_outfit.py` with shirt, breeches, stockings, waistcoat; MHCLO export; refit to a second body | A2, **R-08 uniforms doc** (at least the civilian/militia part) | Front/side/back renders; refit to a heavier body passes the penetration test in 6 poses |
| **A6** | **Militia** and **civilian (male)** outfits: frock coat and short jacket patterns, round hat and cocked hat, shoes, neckcloth, powder horn, shot pouch | A5 | Two complete outfits on the hero; checked line by line against `uniforms-and-clothing.md`; screenshots |
| **A7** | **Regular** (British 1775) outfit: regimental coat with facing, lace and button material variants from a data table; gaiters, crossbelts, cartridge box, bayonet scabbard, cocked hat or cap | A6, R-08 regiments list | Outfit renders in at least 2 regiment variants; data table drives the facing colors; uniforms-doc check passes |
| **A8** | **Female civilian** variant: female hero body plus shift/stays silhouette, petticoat, short gown or English gown, apron, cap, neck handkerchief | A5, R-08 | Female hero renders; refit test passes; male/female pick has art for the civilian and generic roles |
| **A9** | First-person arms: `31_fp_arms.py` + hand-keyed musket drill (prime, load, ram, present, fire, bayonet thrust) and rein hold; hit/death clips (Q or M) | A3, A4, A6 | FP arms glb with clips; FP-camera framing screenshots; cuffs match the active outfit |
| **A10** | Horse: download and vet Henry S "Horse", list its 28 clips, `40_horse_prep.py` (rename bones, remove the western saddle, period tack, retexture, LODs) | A1 | Walk, trot, canter and gallop play; budget met; screenshots; CREDITS row text ready. If vetting fails, switch to the fallback in §4 and re-plan |
| **A11** | Environment kit v1: `55_materials.py` (about 12 CC0 materials, tiered KTX2), `50_building_gen.py` (saltbox, Georgian, meetinghouse), `53_stonewall_gen.py`, `54_fence_gen.py` | A1, historian building notes | Kit glbs within budgets; a Blender layout render of a Lexington green block |
| **A12** | Landmarks, vegetation, sky and packs: Old North Church and North Bridge (historian specs), early-spring trees via Sapling + impostors (`51`/`52`), grass cards, sky selection and 4 mood LUTs, then `80_pack.mjs` for both slice missions | A11, historian landmark specs | Pack size report: each mission's pack at or under the targets in §6.5 per tier; in-engine screenshots at dawn, night and morning on Low and High |

Follow-on (Phase 3b or 4): crowd LODs and impostors for formations, more NPC identities (GNM targets), coat-skirt spring bones, interiors, rowboat and HMS *Somerset*, more props.

## 11. Top 5 risks

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| 1 | **Hosting limits:** Blob's 10 GB monthly transfer is the tightest Vercel limit; going over locks Blob for 30 days | High-tier textures stop loading | Only High tiers on Blob; the loader falls back to static Low tiers; budgets per ADR 0010; service-worker caching. Overruns are fixed by cutting content (§7) |
| 2 | **Humans look "MakeHuman-generic"** (plastic skin, flat hair) and miss the realism bar | Fails the BRIEF §0 quality bar | Enhanced skin shader plus detail normal and SSS tint, varied skins, period hair as cards with TAA, hats and caps that frame faces, AgX plus grade and lighting. Screenshot review against the reference board at every task. GNM identity targets in Phase 4 for named figures |
| 3 | **Clothing pipeline complexity**: cloth-sim fitting, coat skirts clipping while riding or crouching, refit failures across body shapes | Delays A5-A8; visible clipping | MHCLO delete-groups hide the body under clothes; automated penetration tests in 6 poses (including riding); start with simple garments; coat skirts weighted to blend hips and thighs, with spring bones later; stiff garments draped once, not simulated at runtime |
| 4 | **Animation gaps and terms**: no musket drill, riding or mount clips in free libraries; Mixamo needs manual downloads and its official FAQ could not be fetched | Missing core verbs; licensing doubt | All FP and drill clips hand-keyed (FP needs arms only); riding as a seated pose plus procedural bob from the horse gait; Quaternius CC0 covers generic motion with no strings; someone confirms the Mixamo FAQ in a browser before the slice ships; raw files never leave `assets-src/raw/` |
| 5 | **Horse**: only one realistic, rigged CC-BY candidate, with unlisted clips and an anachronistic saddle | Riding, a headline feature of the Midnight Ride, looks wrong or slips | Vet early (A10 can run right after A1); period tack modeled in-house; fallbacks are the MAXDESIGN mesh plus clips, or the victorberdugo1 mesh plus Rigify plus hand-keyed gaits; Quaternius CC0 horse as the placeholder so engine work isn't blocked |

Also watch: performance on the Intel iGPU (character and vegetation counts on Low; budgets in §1.6 and §6.5 are the guard rails).

## 12. CREDITS rows to add (once assets are used)

Add a row only when an asset actually ships. Format matches `CREDITS.md` (`| Asset | Author | License | Source | Used in |`). Mission names are placeholders until assembly.

| Asset | Author | License | Source | Used in |
|---|---|---|---|---|
| MakeHuman base mesh, targets, skins, eyes, eyebrows, eyelashes, teeth, proxies (system assets, skins01/02, eyebrows01, eyelashes01) | MakeHuman Community (eyebrows/eyelashes by Mindfront) | CC0 1.0 | http://static.makehumancommunity.org/assets/assetpacks.html | All human characters |
| Visemes 02 and Faceunits 01 shape-key packs | Mika Suominen, MakeHuman Community | CC0 1.0 | http://static.makehumancommunity.org/assets/assetpacks.html | Character faces (silent speech) |
| Horse (modified: retextured, saddle and tack replaced, LODs added) | Henry S (henry_7) | CC BY 4.0 | https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9 | Horses (The Midnight Ride, Lexington & Concord) |
| `<id>` texture/HDRI/model (one row per shipped asset) | Poly Haven (per-asset author) | CC0 1.0 | https://polyhaven.com/a/<id> | Environments |
| `<id>` material/atlas (one row per shipped asset) | ambientCG | CC0 1.0 | https://ambientcg.com/view?id=<id> | Environments, vegetation |
| Universal Animation Library 1 / 2 (retargeted clips) | Quaternius | CC0 1.0 | https://quaternius.com/packs/universalanimationlibrary.html | Character animation |
| Character animations (retargeted, embedded) | Adobe Mixamo | Mixamo terms (royalty-free in games; raw files not redistributed) | https://www.mixamo.com | Character animation |
| GNM Head (only if used) | Google | Apache-2.0 (include license text) | https://github.com/google/GNM | Named-character face shapes |
| Cocked/tricorne hat (only if reused) | LadyLionStudios | CC BY 4.0 | https://sketchfab.com/3d-models/5775a03ef4354643a3cbc5145c286ff9 | Hats |

For the architect's **Libraries** table, once shipped: `MeshoptDecoder` (meshoptimizer, MIT), `KTX2Loader` + Basis Universal transcoder (Apache-2.0), and TalkingHead (MIT) if its lip-sync code is adapted. Build tools that never ship (Blender, MPFB code, gltf-transform, KTX-Software) can go in an optional "Tools (not shipped)" table.

## Sources checked

All on 2026-12-03 unless marked.

**Local checks**
- MPFB 2.0.18 install: `blender_manifest.toml`, `data/rigs/standard/*.json`, `services/faceservice.py`, `ui/operations/faceops/*`, `ui/operations/exportops/properties/*`.
- Headless probes: operator list, asset counts, base mesh counts.
- `gltf-transform` 4.5.1 help output; `ktx`/`toktx` absent from PATH.

**MakeHuman / MPFB**
- License page: http://static.makehumancommunity.org/about/license.html
- Asset pack index: http://static.makehumancommunity.org/assets/assetpacks.html
- Pack pages: `makehuman_system_assets.html`, `visemes02.html`, `faceunits01.html` (same site)
- MPFB docs: https://static.makehumancommunity.org/mpfb/docs/rigging_posing/mixamo.html and https://static.makehumancommunity.org/mpfb/docs/lipsync/index.html

**GNM Head**
- https://github.com/google/GNM (README, `gnm/shape/README.md`, GitHub API license `Apache-2.0`)
- https://huggingface.co/google/gnm-v3

**Mixamo**
- Official FAQ, **not readable (HTTP 403)**: https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html
- Community mirror: https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400

**Animation sources**
- Quaternius: https://quaternius.com/packs/universalanimationlibrary.html and https://quaternius.com/packs/universalanimationlibrary2.html
- CMU mocap FAQ, **not readable (TLS error)**: http://mocap.cs.cmu.edu/faqs.php

**Asset sites**
- Poly Haven: https://polyhaven.com/license; API listings at https://api.polyhaven.com/assets (HDRIs, textures and models by category)
- ambientCG: https://docs.ambientcg.com/license/; API at https://ambientcg.com/api/v2/full_json
- Sketchfab: API search and model records at https://api.sketchfab.com/v3/ (horses, hats, 18th-century clothing)
- Poly Pizza: https://poly.pizza/search/horse and https://poly.pizza/m/qvTrSG9pZF

**Code repositories** (GitHub API)
- `met4citizen/TalkingHead` (MIT), `dgreenheck/ez-tree` (MIT), `zeux/meshoptimizer` (MIT)
- `KhronosGroup/KTX-Software` (v4.4.2 release)

**Hosting**
- Vercel Blob pricing (`last_updated` 2026-09-23): https://vercel.com/docs/vercel-blob/usage-and-pricing
- Vercel Hobby plan (2026-11-12): https://vercel.com/docs/plans/hobby
- Vercel limits (2026-09-16): https://vercel.com/docs/limits

