# Art needs for missions M1 to M24

Written 2026-12-11 (historian, task MD-08) from a diff of every character id, outfit id, item, mount, pack and layout kit id used by the M1 to M24 mission data against what exists: the built `public/packs/common` pools and outfits, `assets-src/pipelines/specs` (pools, outfits, packs.json, fp arms), `STAND_IN_POOLS` in `src/gameplay/npc/looks.ts` (the file the task named, `player-look.ts`, holds `SEX_OUTFIT_VARIANTS`, which is also read), and every layout in `src/level/layouts`. The art worker owns the build; this list is the demand side. Priority: **P0** the vertical slice (M10 to M12), **P1** Act I (M1 to M3), then P2 and later by mission order.

## Rules that bind every item (ADR 0021, 0022; `native-nations.md` 2.1 to 2.5)

- Native figures wear the plain trade-cloth kit only (`native-nations.md` 2.2, NPS Fort Necessity guidelines): linen shirt, wool breechclout, leggings, garters, moccasins, matchcoat or blanket. No feather war bonnet, no regalia, no paint pattern, no stripes under the eyes, no paint as a villain marker, no scalping prop, no wampum belt worn, no beadwork or quillwork pattern library, no sacred object. A nation id never means a nation face: the heads vary person to person.
- The Tea Party disguise (`tea-party-man`, `tea-party-disguise`) is a colonists' costume: cloak or blanket, hat, soot and red ochre on the face. **Nothing in it is a Native garment or ornament.**
- No source dresses a named man in M4, M5 or M6; every Native and provincial build is provisional and plain.
- Every item below that is missing renders today as a placeholder (or, for the three stand-ins, as a nearby pool).

## 1. Built and complete (nothing to do)

All other character, outfit and pool ids used by M1 to M24 are built, including the M1 and M2 pools added this week (`lenape-man`, `lenape-woman`, `lenape-plain`, `lenape-plain-f`, `ulster-emigrant`, `ulster-emigrant-f`) and `haudenosaunee-trade-cloth` (M3, M16). Every sound id used by any mission has a recipe in `src/audio/sounds.ts` (125 ids checked). Every layout's kit ids (landmarks, trees, wall and fence pieces) exist in a built pack; every mission terrain has a layout. Mounts `horse-bay`, `horse-saddle` and `horse-officer` and the three boat profiles exist.

## 2. Missing characters (no pool, no stand-in)

| Id | Missions | Priority | One-line period description |
|---|---|---|---|
| `virginia-provincial` (also the outfit) | M4, M5 | P2 (M4) | A private of the Virginia Regiment, 1754 to 1755. No source gives the cut (`uniforms-and-clothing.md` 3: blue coat with red facings is from a 1772 portrait; by 1758 the men wore worn-out and Indian-style clothing): plain wool coat, waistcoat, breeches, round or cocked hat, shirt, knapsack; no facings invented. Male. M4 also needs it for Washington, the sergeant and the wounded man |
| `french-marine` | M4, M5 | P2 | A soldier of the troupes de la marine (Jumonville's and Villiers's men; Beaujeu's detachment). Hobby guides give medium-blue cuffs, waistcoat and turnbacks; the coat colour is unconfirmed (grey-white, G): do not state a colour as fact in the credits. Canvas gaiters, cartridge box |
| `canadian-militia` | M4, M5 | P2 | A Canadien militiaman in a capot, a cap or hat and a sash, French-style linen shirt, no uniform. The Mackinac and NPS pages say Native men wore blanket capots and Canadiens copied them; keep it plain |
| `trade-cloth-man` | M4, M5, M6 | P2 | The generic Native man of the plain trade-cloth kit above: Silverheels (M4), the Half King's fighters, the men with Villiers and the French (M4, M5) and the fighters at Edge Hill (M6). Several heads and builds, never one look. It must **not** reuse `seneca-man` or `oneida-man` (those are the Half King and Monacatoocha), and no group is tied to a nation |
| `highland-soldier` | M6 | P2 | A soldier of Bouquet's column: the 42nd (Royal Highland) in kilt, plaid and bonnet (Parkman's "kilts and plaids", secondary; `uniforms-and-clothing.md` says the bonnet and coat are not documented), and the line coat of the 60th and 77th as a second look. Used for the ring, the wounded and the sally |
| `tea-party-man` (and outfit `tea-party-disguise`) | M9 | P2 | A Boston tradesman, 16 December 1773: cloak or blanket over working clothes, plain hat, soot and red ochre on the face. Never a Native garment (see rules) |

## 3. Missing player outfits (a role wears them; no outfit, no pool)

| Id | Missions | Priority | One-line period description |
|---|---|---|---|
| `civilian-surtout` | M10 | **P0** | Revere's own dress on the ride: a dark surtout (overcoat) over a waistcoat, breeches and stockings, round hat. Plain; no uniform. fp arms spec `civilian-surtout` already exists |
| `militia-minuteman` | M11, M12, M13 | **P0** | Massachusetts militia, 1775: homespun frock coat (brown, grey or blue, no or small cuffs), waistcoat, shirt, breeches, round hat; no facings or buttons detail. fp arms variant `militia-minuteman` exists; the outfit and pool do not |
| `virginia-provincial` | M4, M5 | P2 | As in section 2 (player wears it) |
| `packhorse-driver` | M6 | P2 | A civilian driver, 1763: linen shirt, wool waistcoat or short coat, breeches, stockings, broad hat; **unarmed**, nothing military |
| `civilian-gown` | M8 | P2 | A middling Boston woman's gown, 1770: jacket and petticoat, apron, cap; no stays on show (M8's bee) |
| `tea-party-disguise` | M9 | P2 | See section 2 |
| `militia-farmer` | M16 | P2 | A Tryon County militiaman of 1777, a German-speaking farmer in plain wool coat, shirt, breeches and a round hat; no uniform |
| `militia-summer` | M20 | P2 | A Carolina or Virginia militiaman in the heat of August 1780: shirt or linen hunting shirt over breeches, hat; no heavy coat |
| `civilian-boatman` | M24 | P3 | A Black Loyalist boatman of the North River, 1783: plain jacket, shirt, breeches, knit or broad cap (G; no source gives the dress) |

## 4. Stand-ins that read wrongly (a built pool is used in place of the id)

| Id | Stand-in | Missions | Priority | Problem and one-line need |
|---|---|---|---|---|
| `civilian-boy` | `civilian-farmer` | M2, M3, M7, M8, M9, M10, M24 | **P0** (M10), P1 (M2, M3) | A boy rendered as an adult farmer, in the slice and in Act I. Need a child pool (age about 8 to 12, plain shirt and breeches) |
| `naval-watch` | `redcoat-line-infantry` | M10 | **P0** | A watchman of HMS Somerset's watch is a sailor, not a redcoat: need a sailor-jacket or sea-service look (use `sailor` if no new pool) |
| `british-highlander` | `redcoat-line-infantry` | M22 | P3 | A Highlander of the 71st at Cowpens: Highland dress, plaid and bonnet; the same pool as `highland-soldier` can serve |

## 5. First-person arms

`armsForOutfit` gives any outfit not in `FP_ARMS_OUTFITS` the farmer's linen sleeves. That is right for the civilian roles. It is wrong for the Native roles (`lenape-plain` M1, `lenape-plain-f` M1, `haudenosaunee-trade-cloth` and `-f` M16): their arms should be bare forearms or plain linen shirt sleeves in the role's own skin, not a colonial farmer's cut. Priority P1 for M1 (only visible if a held item shows the arms; M1 is unarmed). The same applies to `virginia-provincial` (P2), which wants the plain coat sleeve.

## 6. Packs and layouts

- `set-01-atlantic` and `set-02-philadelphia` (M2) are in `packs.json` but not built under `public/packs`. The M2 layouts exist and use code-built props (`hull`, `timber`, `bunk`, `pump`, `quay`, `plank`) and no kit ids, so M2 needs no kit asset, but the pack ids must resolve in the loader or be dropped from the mission's `map.pack`. P1.
- No layout kit id is missing from any built pack; every mission terrain has a layout.
- Code-built props (`flour`, `litter`, `packhorse`, `tent`, `wagon`, `chests`, `effigy`, `wheel`, `fire`, `log`) are placeholders by design (`PropKind`); a real model is optional and low priority, except the **packhorse** (M6) and the **wagon** (M3), which carry the mission.

## 7. Items

Used by data and not in the engine's `FIREARMS` table: `trade-gun` (M4, M5, M6, M16: Native fighters and the Oneida scout fire it; the Lead decides whether it needs its own tuning and an fp gun glb, since the Oneida role is playable in M16), and the non-firearm kit `bayonet`, `cartridge-box`, `powder-horn`, `camp-axe`, `hand-lantern`, `horse-pistol`, `six-pounder`, `grasshopper-3pdr`, `dipper`, `water-bucket` and the regimental muskets `brunswick-musket`, `hessian-musket`, `charleville-musket`. These are items for the engine and art owners to confirm; the mission data treats them as flavour except `trade-gun` and `long-rifle`.

## 8. Audio rules check (`src/audio/sounds.ts`)

`snd-groan` (M20) and `snd-wounded-calls` (M16) were read against `native-nations.md` 2.3. Both are generic human voices, far and brief, with no words, no whoop, no war cry, no growl and no drum, and neither is attached to a Native actor or group (M16 plays `snd-wounded-calls` once, not positional, in the ambush trigger, as the far calls of the wounded of both sides). **No change needed.** The only drum and pipes recipes are the British, French and Highland ones; there is no whoop, war-cry, flute or Native music recipe in the file, and none may be added.
