# Gun drill spec (simple, for Engine and Art)

Written 2026-12-11 (MD-25) at the user's request: a simple visible gun drill. Short on purpose. Where a number is mine and not a source's it is marked **(est.)**. Nothing here is built; no code was edited.

## 1. Sources used (published, opened)

- **NPS, Fort Vancouver, *18th Century Swivel Gun Manual* (2016)** (https://www.npshistory.com/publications/battlefield/hwp/18th-century-swivel-gun-manual-2016.pdf). Read in full. It says the British drill needs a crew of 15 or 16 to serve a field piece; the only known American drill is William Stevens's *A System of Discipline of the Artillery of the United States* (1797), by a veteran of the Revolution who served at Yorktown; the NPS's "modified Stevens drill" cuts the field crew from 16 to 6, and the manual adapts it to a **three-man crew**: #1 commander (tiller, linstock and slow match), #2 vent (quills, vent pick, thumbstall, loose cartridge), #3 muzzle (cartridge pouch, sponge and rammer, worm). Its command order is the one in section 3. It also says the German drills of the period did not sponge between rounds, and that there was no formal drill for the swivel gun, which two or three men could serve.
- **NPS Stones River, *18th Century Artillery Manual* (2009)**: the equipment list (sponge-rammer, worm, sponge bucket, tube pouch, thumbstall, priming wire, linstock). Only the search summary was read; the PDF would not extract here.
- **Period guidance quoted by americanrevolution.org** (via `docs/research/weapons-and-tactics.md` section 3.3, source [31]): "two gunners and six soldiers to each piece, and four officers of artillery"; 2 to 3 aimed rounds a minute with ball, up to 4 with canister "at the risk of not sponging the barrel".
- **Not read:** Muller, Smith or Lochee. The step timings below are therefore **(est.)**, fitted to the sourced 2 to 3 rounds a minute.

## 2. Where guns appear in the data and layouts

Coordinates are map metres from the crop centre (+x east, -z north).

| Mission | Piece, side, year | Where (marker, group, layout) | Visible crew now | Notes for the drill |
|---|---|---|---|---|
| **M4** Great Meadows | A swivel gun in Fort Necessity, Virginia Regiment, 1754 | Prop `gun` at (-4, -4.5) in `great-meadows-m4.ts` (Meadows crop); sound `snd-swivel-gun` at zone `z-fort` (data line ~1457) | none | Swivel: no formal drill, 2 or 3 men. Use the three-man crew but a shorter round. Fires only at the parley and a few times in the rain. |
| **M5** Flying Column | A field gun halted in the road, Braddock's column, 1755 | Prop `gun` at (124, -6) in `monongahela-m5.ts` | none | Static; the sources say there was no room to use the guns on the road. No drill needed. |
| **M12** Bridge and Road | Two 6-pdrs of Percy's brigade, British, 1775 | Group `g-percy-guns` ("Two six-pounder crews", 6 shown) at (320, 40) on stage `st-meriam`; cutscene `c-percy`; cue `snd-guns-percy` | 6 as a group | British drill, full crew 15 to 16. Show 3 per gun. Cutscene and Percy's brigade beat, not interactive. |
| **M14** Night Crossing | An abandoned gun, barrel off its carriage, 1776 | Marker `m-gun-mud` (420, 20); landmark `ny_gun_dismounted` | none | Never fires. Skip. |
| **M15** Crossing the Ice | Knox's guns, Continental, 1776 | Stage 1 (`set-07-delaware-m2`): stuck gun at marker `m-gun` (-170, 90) and two more at (-214, 56) and (-214, 66); group `g-gunners` (6) at (-172, 88). Stage 2 (Trenton, `set-07-delaware-m1`): American batteries at `m-knox-guns` (-15, -290) and `m-ham-guns` (70, -300), props at (-88, -302), (-17, -292) and (68, -302); group `g-us-guns` (12) at (-15, -290) | 6 and 12 as groups | The **Hessian guns**: two guns at `m-hess-guns` (-42, -170), props at (-48, -176) and (-36, -166), group `g-hess-gun-crew` (6). Use the German manner (no sponging, shorter round). |
| **M17** Bemis Heights | British guns on the field (two of ten shown); the Breymann redoubt's two 6-pdrs | `g-brit-guns` (6 gunners) at (30, 240); `g-bru-guns` (4 gunners) at (-60, -432); markers `m-brit-line` (-10, 240), `m-bru-sgt` (-62, -440) | 6 and 4 as groups | Breymann's were Brunswick troops; use the no-sponging round for them **(est.: the manual says only "German drills")**. |
| **M19** Monmouth | American six-pounders on Perrine's ridge, Continental, 1778 | Crew groups `g-crew1` (6 shown) at (-224, 15), `g-crew2` (6) at (-223, -45), `g-crew3` (4) at (-220, 75); zones `z-crew` (-226, 15) and `z-crew2` (-225, -45) (r 9); markers `m-crew`, `m-crew2`; sound `snd-cannon-duel`. **No gun is placed in `monmouth-m19.ts`**: the layout says the six-pounder kit is missing. | 4 to 6 per group | The player brings water to the crew; the drill is the main thing to see (sponge, load, fire). Highest value for this spec. |
| **M20** Camden | Singleton's battery, 2 guns, Continental, 1780 | Group `g-guns` (4 shown) at (-35, -10) | 4 as a group | Short beat; reuse the drill. |
| **M22** Cowpens | Tarleton's two light field pieces, British, 1781 | Group `g-bguns` (spawned at `tr`, with Tarleton); within 30 yd of Howard's line in the sources | group | The sources say the pieces came close to the line; keep to a single round or two, canister. |
| **M23** Redoubt 10 | The allied battery, field guns in embrasures | Run `ys_battery_parapet` (240, -40) to (244, -4) with `ys_fieldgun` props every 9 m (two embrasures a piece), in `yorktown-m23.ts` | none | Ambient only: a gun fires now and then on the allied line; no crew need be shown in detail. |
| **M24** Evacuation Day | The 13-gun salute (`snd-guns-thirteen`), a 6-pdr crew in the data (`g-gunners`, 4 at (-45, 240)) | Fort George area | 4 as a group | A salute, not a drill: blank rounds, no sponging shown. |

Guns with a crew and a real beat: **M19, M15 (Trenton), M17, M20, M12, M22, M4**. The rest are scenery.

## 3. The drill (modified Stevens, simplified to five stages)

The NPS command order for one round, from the manual: SEARCH THE PIECE (#2 picks the vent and calls "Clear", #3 worms the bore) - ADVANCE SPONGE - TEND VENT (#2's thumb on the vent) - SPONGE PIECE (one and a half to three full turns) - HANDLE CARTRIDGE - CHARGE PIECE - RAM DOWN CARTRIDGE - PRIME (#2 only) - TAKE AIM (#1) - MAKE READY - FIRE - then search, sponge again. For the game, group it into five stages. **Seconds are (est.)** and sum to about 25 s, inside the sourced 20 to 30 s a round (2 to 3 rounds a minute).

| # | Stage | Who does it (visible crew of 3) | Seconds (est.) | What the player sees |
|---|---|---|---|---|
| 1 | **Sponge** (search with the worm if fouled, then sponge, thumb on the vent) | #3 at the muzzle with the sponge-rammer; #2 thumb on the vent | 7 | A man turns a long staff in the muzzle; the crew stands clear of the muzzle |
| 2 | **Load and ram** (handle cartridge, charge, ram down) | #3 puts the cartridge in and rams twice | 7 | A paper cartridge goes in, the rammer pumps twice |
| 3 | **Prime and point** (pick the vent, prime, take aim, make ready) | #2 picks and primes; #1 on the tiller (the trail) swings and sights | 7 | The gun is swung on its trail; #1 lifts the linstock |
| 4 | **Fire** (stand clear, touch off, recoil) | #1 with the linstock from the rear and side | 1 | Flash and smoke at the vent and muzzle, the gun jumps back, ground thump |
| 5 | **Run up and check vent** (the carriage is hauled forward; vent checked "Clear") | #1 and #2 on the trail and spokes | 3 | The gun is run back to its mark |

Variants **(est.)**: canister round skips stage 1 (15 to 18 s, as in `weapons-and-tactics.md`); the German manner skips the sponge (about 17 s); a swivel gun runs stages 2 to 4 only with 2 men (about 12 s). A crew under fire drops to a quarter rate (`weapons-and-tactics.md`). Misfires, hang fires and the three-minute wait of the NPS manual are not shown.

## 4. Crew size and look

- **Keep to 3 or fewer visible men per gun**: #1 commander, #2 vent, #3 muzzle. The sources give 15 or 16 for the British drill and 6 for the modified drill; the extra men carry ammunition and are not shown (a group of 6 shown is two guns of 3, or one gun and its limber party).
- **Art needs:** a 6-pounder with a recoil-capable carriage (barrel, trail, two wheels as separate parts; the placeholder `gun` prop in `src/level/props.ts` is one rigid model, so it needs splitting), a sponge-rammer staff, a linstock, a cartridge, a priming horn or quill; poses or clips for: stand ready, sponge (turn), ram (two pumps), prime, aim (swing the trail), fire (step back and cover ears), run up. Uniforms by side: British, Continental and Brunswick gunners already exist as pools (`continental-artillery`, `redcoat-gunner`).

## 5. What the player sees and hears

- **Flash:** a short bright sprite at the vent and a bigger one at the muzzle for one frame to 2 frames.
- **Smoke:** existing `PuffKind` is only `'muzzle' | 'pan'` (`src/gameplay/weapons/smoke.ts`); the weapons doc asks for a larger cannon puff (radius about 3 m at 1 s) and a 6 to 8 m high bank. A new kind `'cannon'` is needed, or a scaled muzzle puff **(est.)**.
- **Recoil:** the gun rolls back about 0.6 to 1 m over 0.25 s **(est.)** and is run up in stage 5; a camera kick if the player is within 15 m; the `Ear ringing` rule (15 m, 1 to 2 s duck) already in the weapons doc applies.
- **Sound (existing cues in `src/audio/sounds.ts`):** `snd-swivel-gun` (M4); `snd-canister` (3.4 s, one gun then the sleet; for canister rounds); `snd-guns-percy` (6 s, two guns 2.4 s apart; for a pair at M12 and M17); `snd-cannon-duel` (12 s, nine reports; a bed for M19); `snd-guns-balcarres`; `snd-guns-thirteen`. **No cue fits a single round** (`snd-cannon-six` is 14 s with six reports). Add one `snd-gun-fire` (about 3 s) built from the `cannon()` helper in `sounds.ts`; and small foley for sponge and ram **(est., optional)**. Captions never describe the drill; the existing narrator beats stay as written.
- **No voice.** The commands are not spoken; the crew moves in time.

## 6. Minimum viable version for Low (preset budget estimates)

1. **One drilling gun at a time near the player**: the nearest crew within 40 m runs the full five-stage timeline; others within 80 m fire on a timer with audio, flash and smoke but with idle crews; beyond that, audio only. **(est.)**
2. **No new skinned animation if art is short:** drive the three men with the existing walk, idle and "work" poses and move the staff, rammer and linstock as props on a timeline; only the firing step and the recoil are authored. Pose-by-pose animation is a later pass.
3. **Smoke:** at most 2 cannon puffs live per gun; the Low preset already caps puffs; reuse `'muzzle'` scaled up by 2.5 if the new kind is late.
4. **Flash and recoil on the prop:** the gun prop is a group of barrel, carriage and wheels; moving the barrel and carriage together on a spring is enough for the first version.
5. **Sound:** `snd-gun-fire` plus the existing cues; no sponge or ram foley.
6. **Where to hook it:** a new NPC behaviour name (for example `gun-drill`) in `src/missions/registries.ts` and the engine's NPC system (Engine); mission data then only sets `setBehavior g-crew1 gun-drill` and a fire rate (Historian, small edit). The M19 crews and M15 Trenton batteries are the first to wire.
7. **Acceptance for the first pass:** at M19 the player sees a crew of 3 sponge, load, fire, run up, once every 22 to 28 s; flash, smoke bank, recoil and thump on each shot; Low stays at 30 fps with one crew drilling and two firing on a timer; no caption or objective changes.

## 7. Open points

- **Hessian and Brunswick no-sponge round** rests on the NPS manual's one line about German drills; mark as such in History Notes if shown.
- **M19 has no gun prop** in its layout; Art and Level must place the three six-pounders (the script's three guns) at the crew zones before the drill can be seen.
- Timings are **(est.)**. If a published manual (Muller 1768, Smith 1779, or Stevens 1797 itself) is read, replace stage seconds with its timings.
