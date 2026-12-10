# Weapons and tactics (c. 1737 to 1783, deepest for 1775 to 1781)

> **Status:** COMPLETE (R-09 first pass; sections tagged V, S, G, CALC; misfire and artillery data are the weakest) · **Last updated:** 2026-12-03 (historian instance B) · **Scope:** firearms by side and period with game-ready numbers, the loading drill as reload states, edged weapons and artillery, tactics as NPC behaviour notes, smoke and sound and sight, and a game-numbers table for the engine lead. Tags: **V** opened and read (page, PDF or scan text), **S** search summary only (check before quoting), **G** general knowledge or my estimate, **CALC** my own arithmetic from sourced numbers, **MT** modern test or measurement, **PC** period claim, **RE** reenactor or replica report. Bracket numbers point to the Sources list at the end. `[LC]`, `[MR]`, `[UC]`, `[NN]`, `[FI]` mean `lexington-concord.md`, `midnight-ride.md`, `uniforms-and-clothing.md`, `native-nations.md` and `french-and-indian-war.md`.

## Summary

- **What this is.** Firearms, drill, edged weapons, artillery, tactics as behaviour notes, smoke and sound, a 42-row game-numbers table (section 6) and a weapon-by-mission map (section 7). It is a working reference for the engine lead (weapons, ballistics, AI), the art director (what the kit looks like and how it moves) and the mission designers.
- **Strongest sources.** The Krenn, Kalaus and Hall report on test-firing genuine arms (325 shots, no human error) [1]; the 1764 Manual Exercise and Steuben's *Regulations* read from library scans [2][3]; the NPS reproduction-flintlock manual (misfire causes and procedure, rifle loading) [5]; ABT and NPS battle pages for Cowpens, Kings Mountain, Camden, Trenton, Yorktown, Oriskany and the weather [18][20][21][22][25][26][27]. Weakest: misfire rates, artillery rates and crews, and everything about fowlers, trade guns and the Jäger and Ferguson rifles.
- **Five findings that change the engine's picture.** (1) The 320 m/s figure in ADR 0005 traces to an uncited line in Hughes's *Firepower*; measured muzzle velocities were 392 to 543 m/s and about 285 m/s at 100 m [1]. 320 is fine as an average, not as a muzzle value. (2) Smoothbore muskets were inaccurate even on a fixed frame: six of ten long guns hit a man-sized target "solely by random variation" at 100 m [1]; the period trials used a target 30 m wide, so their percentages (60, 40, 25, 20 percent at 75, 150, 225, 300 m) describe hitting a line, not a man. (3) The only misfire test figure I found (about 1 in 6.5 in the British 1834 trials) is secondary and 19th century [40], and is higher than ADR 0005's 5 percent. (4) A rifleman is a one-shot weapon at the start of a fight: about a minute to reload [20]. (5) The Yorktown assault on Redoubt 10 was carried out with unloaded muskets [25]: a mission rule, not just a caption.
- **Reload states.** The 15-motion drill is in 2.1, with a stage table of seconds in 2.2 (real 15 s, game 12 s), a militia horn variant in 2.3, rifle steps in 2.4 and a failure table in 2.5.
- **Tactics.** Eleven behaviour sketches (4.1 to 4.11) for the registry names in ADR 0005 s11, plus four proposed names: `volley-by-subdivision`, `charge-bayonet`, `open-order-advance`, `ambush-from-cover`.
- **Gaps that matter for building.** No artillery manual was read; no flintlock misfire test from the period; Native-nation weapons, dress and tactics need nation-run sources; Monmouth, Camden and Bushy Run have no battle docs yet.

## How to use this doc

- **Tags.** **V** a page, PDF or scan I opened returned the fact. **S** a search summary only: check before quoting. **G** general knowledge or my estimate. **CALC** my arithmetic from sourced numbers. **MT** modern test of genuine arms. **PC** a period writer's claim. **RE** a reenactor or replica shooter.
- **Brackets.** `[n]` points to the Sources list at the end. `[LC]` is `battles/lexington-concord.md`, `[MR]` `battles/midnight-ride.md`, `[UC]` `uniforms-and-clothing.md` (with the section number), `[NN]` `native-nations.md`, `[FI]` `french-and-indian-war.md`.
- **Units.** Sources use inches and yards; section 6 gives metres because the engine does (1 unit = 1 m). 1 yd = 0.914 m.
- **Quotes.** Quotation marks mean words from a page or scan I opened or that a search summary printed; search-only quotes are tagged S. Nothing is quoted from a source I did not see.
- **Hit tables** in 1.3 and section 6 come from a single-sigma Gaussian model I fitted to the sourced trials (script kept in my scratch folder, not shipped). It is a CALC, not a source.
- **Scope.** The slice (Midnight Ride, Lexington and Concord) is the deepest; Acts V and VI battles are sketches from battle pages and need their own research docs (see Gaps).
- **No Wikipedia is cited.** A few forum or encyclopedia pages appear only as S-tagged context.

## Myths to avoid

- **"Redcoats marched in a red wall and everyone died in volleys."** Volleys at 80 to 100 yd killed few men; the trials show most balls miss a single man at that range [1][20]. The decisive moment was usually the bayonet or the break of nerve, not casualties.
- **"The rifle replaced the musket."** It did not. The musket was faster, took a bayonet and was used in massed fire; the rifle was slow (about a minute) and could not take a bayonet [7][9][20]. Riflemen were useful as skirmishers and sharpshooters and dangerous to officers.
- **"Soldiers aimed."** Many did not aim at a particular man [15]. The drill and Steuben tell the soldier to level his piece "at a proper height" and "take sight at some object" [3], which tells us it needed teaching.
- **"Muskets always went off."** They did not. Misfire, flash in the pan and hangfire are normal, and rain could put a whole line out of action [5][26].
- **"Fire when you see the whites of their eyes."** A legend; no distance is in the ABT page [24].
- **"Militia always ran."** At Cowpens they fired two volleys and withdrew in order [18][19]; on 19 April they fought for 16 miles [LC]. At Camden the Virginia militia ran at the bayonet [21]. Both are true; the training and the leader differ.
- **"Native fighters were a mob."** At the Monongahela the plan was a French and Native one with the Native fighters in position and holding fire until a signal [29]; at Oriskany Native fighters withdrew for reasons of losses and the sound of the fort's guns [27]. Make them decisions.
- **"The bayonet was the usual cause of death."** No count exists for this war; the best summary I found says contact was less common in open fields than in night attacks and works (S, blog). Do not give the bayonet a high kill share.
- **"Stand in the smoke and keep firing."** Men could not see; the ABT page ties Germantown's friendly fire to fog and smoke [26].

## 1. Firearms

This section gives the numbers and says where each came from. Numbers from one modern test of genuine arms [1] are labelled MT. Numbers from period writers are PC. Numbers from a replica shooter or reenactor are RE. Everything the sources do not give is tagged G.

### 1.1 The weapons, side by side

Lengths, weights and ranges disagree between sources, so ranges are shown instead of one value. Conflicts are listed in "Uncertain".

| Weapon | Who and when | Bore, ball and charge | Length, barrel, weight | Bayonet | Ranges in yards (period claims) | Rate (trained) | Tags |
|---|---|---|---|---|---|---|---|
| **Brown Bess, Long Land pattern** | British regiments and provincials in the French and Indian War; still common in 1775 (militia, Loyalist and provincial units carried old Bess muskets [9][12]) | Bore .75 in, ball .69 in [8]. Ball about 1 oz (RE, one source says 476 grains, a reader corrects to 437.5 grains per ounce [10]); a .69 in lead sphere computes to about 31.9 g or 492 grains (CALC, density 11.34 g/cm3). Charge: about 100 grains (RE [10]), 150 to 165 grains (search summaries); the Graz tests found the best charge was about one third of ball weight, so about 10.5 g or 160 grains for this ball (MT [1]) | Overall 62.5 in, barrel 46 in (barrel S), about 10.5 lb [8]. NPS gives 64 in and 12 lb in one place [UC 3] and 58 in and 12 lb in another [7] | 17 in socket bayonet [8] | "Accurate" 100, "effective" 200 [8]; 50 to 100 [6]; accurate 80 to 90, maximum about 300 [7] | 3 to 4 a minute, one every 15 to 20 s [9]; 2 to 3 [6][15] | V [6][7][8][9][10]; charge S |
| **Brown Bess, Short Land pattern ("second model")** | The main British infantry musket in 1775 [9]; Long Land replaced from the 1768 warrant on (G for the transition) | Same bore and ball as the Long Land [8] | 58.5 in overall, barrel 42 in (barrel S), about 10.5 lb [8] | 17 in [8] (the glossary gives 17 in for the Long Land and no separate figure; G for the Short Land) | Same as above | Same | V [8]; barrel S |
| **French Charleville, models 1763 and 1766 (1777 later)** | French army; imported for the Continental Army from 1777 and the main American musket afterwards [8][9]; French troops at Yorktown carried it (G for the exact model) | Bore .69 in, ball .66 in [8]. Charge not found; by the one-third rule it would be about 9 g or 140 grains (CALC, G) | 60 in, about 10 lb [8]; barrel about 45 in (S) | 15 in [8] | Accurate 100, effective 200 [8] | Same drill, so same rate (G) | V [8]; barrel S |
| **Colonial militia musket and "bastard musket"** | Massachusetts law in 1775: "a well fixt Firelock Musket, of Musket (69 to 75 caliber) or Bastard Musket (50 to 60 caliber) Bore," barrel at least about 3.5 ft, 20 bullets, a pound of powder, 12 flints, a cutting sword; bayonets later for at least half of each company [12] | As stated by law [12] | Barrel 3.5 ft minimum [12]; weights not found (G: 8 to 11 lb) | Often none; some towns bought them for minute companies [12] | 50 to 100 for aimed fire (G, same as above) | 1 to 2 a minute for a mixed, lightly drilled company (G) | V [12]; rest G |
| **Fowler (light fowling piece)** | Hunting guns carried by many farmers on 19 April and later; some locally made [9] | Usually a smaller bore than a military musket, driven with a lighter charge (G) | Long barrel (often 3.5 to 4.5 ft, G), light, 6 to 8 lb (G) | Normally none (G) | Short: good for birds, poor for volleys. Use 40 to 70 (G) | Similar to a musket, slightly faster because of the lighter charge (G) | Existence V [9][13]; specs G |
| **Pennsylvania or "Kentucky" long rifle** | Frontier hunters and rifle companies: Morgan's corps (500 riflemen at Freeman's Farm, 19 Sep 1777 [23]), the overmountain men at Kings Mountain [20], the skirmish line at Cowpens [18][19] | Common balls .40 to .48 in, range of calibers .30 to .50 [8]. Loaded from a horn with a greased linen or leather patch [5][7] | 54 to 70 in, 7 to 10 lb [8]; 7 to 8 lb [7] | None; "would not fit" [7][9] | "Accurate" 200, "effective" 400 [8]; 200 [8 narrative]; accurate about 250 [9]; effective up to 300 [7] | About one minute to load, aim and fire [20]; a minute or two [9] | V [7][8][9][20] |
| **Jäger (German short rifle)** | Hessian Jäger companies with the British from 1776; the NRA page names the Brunswick Jaeger carried by the Hesse Freicorps [30] (other German states' Jäger are S) | Bore about .60 to .70 in, usually patched (S); the museum page says "large caliber" and "longer loading time for its patched ball" [30] | Barrel about 28 in, overall about 38 in, about 8 lb (S) | Hanger or short sword; the rifle itself took no bayonet in most patterns (G) | Treated as a rifle: "very accurate at longer ranges" [30] | Like the long rifle: 40 to 60 s (G) | Page V [30]; specs S |
| **Ferguson breechloader** | About one company (Maj. Patrick Ferguson, 1776 to 1777); von Donop saw "the English Jaeger Corps" with it in June 1777 [34]; Ferguson was a Loyalist commander at Kings Mountain [20] | Breech-loading rifle with a screw plug (G) | Not found | Could take a bayonet (G) | Not found | A "much higher" rate than a muzzle-loader; I found no number (Gap) | Existence V [9][34]; rest G |
| **Pistol (horse and pocket)** | Cavalry, officers, sailors; not an infantry weapon [5] | Not found (G: .50 to .65 in) | Barrel 8 to 12 in (G) | None | "No one fired a pistol at a target more than a few feet away with any serious hope of hitting it" (NPS) [5]. Test pistols from a fixed rest at 30 m hit a man-sized target 85 and 99 percent of the time (MT [1]), so the human, not the pistol, is the limit | One shot, then a long reload (30 to 45 s, G) | V [5][1] |
| **Carbine** | Dragoons, dismounted [5] | Shorter, lighter musket bore (G) | 36 to 42 in barrel (G) | Often a bayonet lug, sometimes a folding bayonet (G) | "Not much better" than the pistol [5]; use up to 50 (G) | As a musket (G) | V [5]; specs G |
| **Trade gun and fusil (Native and Canadian use)** | Used by Native nations and by French and British allies as the gun they chose or were given; carried with the same range of kit as anyone else (see `native-nations.md` for dress and the depiction rules) | Not found in the sources I opened | Not found | Not normally | Treat as a light musket at 40 to 80 (G) | As a musket (G) | Gap [NN] |

**Why the numbers are a range.** The Bess pattern changed in barrel length and weight across the 1722 to 1768 Long Land, the 1740s to 1790s Short Land and the later India pattern, and reproduction makers and museums measure differently [8]. Use the ABT glossary figures as the central set [8] and treat the NPS figures as the heavy end.

### 1.2 Muzzle velocity, drag and drop

The engine uses about 320 m/s [ADR 0005 s6]. That number appears in the literature but its origin is thin. What the sources give:

| Source | Value | Label |
|---|---|---|
| Hughes, *Firepower* (1974), quoted by Krenn, Kalaus and Hall | 320 m/s for an 18th-century French fusil; Hughes gives no source for it | PC, secondary, uncited [1] |
| Robins, *New Principles of Gunnery* (1742), via Krenn et al. | Average 509 m/s at 7.6 m from the muzzle for muskets; charge "about half the ball's weight in powder" | PC, an experiment with a ballistic pendulum [1] |
| Hutton at Woolwich (1783 to 1791), via Krenn et al. | 406 to 504 m/s depending on shot weight and charge | PC [1] |
| Graz Provincial Armoury tests (1988 to 1989): 13 genuine guns, 325 shots, weighed modern black powder, electric ignition, tracked electronically | Muzzle velocity averaged 454 m/s; ten of 13 were between 400 and 500; the converted flintlock muskets gave 451, 467 and 494 m/s with ball weights of 27 to 34 g and charges of 10.7 to 11.6 g (about one third of ball weight). Velocity at 100 m was 281 to 291 m/s | MT [1] |
| Harrington, replica Brown Bess with about 100 grains | About 1,000 ft/s (305 m/s), rising with charge and with fouling | RE [10] |

**Drag.** The Graz spheres lost about 2.5 m/s for every metre in the first 24 m, about three times the rate of a modern bullet [1]. A shot that leaves at about 460 m/s is down to about 285 m/s by 100 m (MT, flintlock muskets [1]).

**Conclusion for the engine.** A game value of 320 m/s is within the sourced range if it is read as an average speed over the first 100 m (the Graz muskets, 460 m/s at the muzzle and 285 at 100 m, average about 370 m/s over that stretch; CALC), so it is slightly slow but not wrong. A 100 m shot then takes about 0.3 s (CALC from the same data: 0.27 s). The visible effect for the player should come from fast drop and flinch, not from slow flight. If the lead wants a drag model, use a muzzle speed of 400 m/s and decay to 285 m/s at 100 m (MT-based).

**Drop (no sights, 1,000 ft/s, RE [10]).** 1 in at 25 yd, just over 4 in at 50 yd, about 10 in at 75 yd, just over 18 in at 100 yd, about 30 in at 125 yd [10]. A quarter inch of sight error is over 9 in at 50 yd [10]. This is the main reason soldiers were told to aim low at long range (see 4.3).

**Maximum range (MT).** The Graz tests computed a theoretical maximum at 60 degrees of elevation: about 800 to 1,300 m for the smoothbore muskets [1]. At that range a ball is a falling stone, not a threat. The period "musket shot" figures are 300 yd (Lochee, 1783), 240 yd as the ordinary range (Simes, 1776), a smallest range of 160 to 200 yd (Clairac, 1773), and point-blank 300 yd but still able to wound to 360 yd (George Smith, 1779) [11]. Col. George Hanger wrote in 1808 that a common musket aimed at a man at 150 yd would rarely wound him and that firing at 200 yd was hopeless (PC, quoted in a reader comment [11]).

**Lethality with range (MT).** At 9 m a 31 g musket ball left a wound cavity of 530 cm3 in a soap block, and a 27 g ball left 369 cm3; the 27 g ball left only 155 cm3 at 100 m, a fall of about 58 percent [1]. For damage scaling this gives a multiplier of about 1.0 at 10 m and about 0.42 at 100 m (CALC, 155 / 369). A ball at 285 m/s and 31 g still carries about 1,260 J at 100 m (CALC), well above what kills a person, so do not make 100 m shots harmless. The Graz flintlock muskets drove balls 84 to 103 mm into spruce at 100 m [1].

### 1.3 Accuracy: what the trials show

| Trial | Target and conditions | Result | Label |
|---|---|---|---|
| Graz, 1988 to 1989 [1] | Man-sized paper target 167 x 30 cm at 100 m (30 m for pistols), guns bolted to a frame and sighted, so no human error; about 18 shots per gun | Only one musket (a rifled flintlock) did significantly better than chance; the scatter area of four of 13 guns was larger than the target, and six of the ten long guns hit "solely by random variation." Pistols at 30 m hit 85 and 99 percent with small scatter areas (871 and 423 cm2) | MT |
| Thierbach's summary of Prussian, Bavarian and French trials [1] | One target 30 m long and 2.13 m high (100 by 7 ft), 60 shots | 36 hits at 75 m (60 percent), 24 at 150 m (40), 15 at 225 m (25), 12 at 300 m (20) | PC, secondary. The article says 1866 in the text and 1886 in the note; Graz suggests the numbers are optimistic [1] |
| Scharnhorst's Prussian trial, 1810 (ten infantrymen, eight musket types, several thousand balls, target 6 ft by 100 ft, ranges every 100 paces of 0.75 m) | Column target | 138 of 200 hit at 100 paces (about 69 percent at 75 m) and 95 of 200 at 200 paces (about 47 percent at 150 m) for the tested muskets; British and Swedish muskets scored more hits at 200 paces than at 100 in the same trials | PC, search-only for the numbers [39] |
| Hughes, *Firepower*, via a reader comment | Linear target | 60 to 70 percent at 100 yd and 16 to 20 percent at 300 yd | PC, secondary, search-only [11] |
| A table that circulates online | An 1811 London test | 53, 30 and 23 percent at 100, 200 and 300 yd | I could not trace it to a primary source; do not use |

**What this means.**

1. Muskets were inaccurate even under perfect conditions. The smoothbore sphere spins unpredictably and the Magnus effect pulls it off line [1]. That is why the doctrine is volley fire at a line, not aimed shots at a man.
2. The period target trials used a wide target. A hit on a 30 m wide target means "a hit on some man in a solid line," not a hit on one man. This is why single-man hit odds in section 6 are much lower than the percentages above.
3. From Thierbach's four data points, the vertical error comes out as a roughly constant angle of about 14 to 17 milliradians (CALC; 1.3 m at 75 m, 2.0 m at 150 m, 3.3 m at 225 m, 4.2 m at 300 m). That angle is mostly range misjudgment and drop, not the gun. It is the natural parameter for a spread cone.
4. Soldiers often did not aim at a particular man [15], so the Steuben order that men "level their pieces at a proper height" and "always take sight at some object" [3] is evidence of a training effort, not of normal practice.

### 1.4 Misfires, flints and fouling

**What causes a misfire (V, NPS manual [5]).** Fouling that blocks the vent; excess oil in the breech; a flint the wrong size or set badly in the cock, so the pan does not close tightly or the flint does not strike the steel well; and a charge not seated at the vent. Two kinds are named: **failure to spark** and **flash in the pan** (the priming burns but the main charge does not go off). The glossary also names a **hangfire**, an apparent misfire that goes off after a pause [5]. The drill after a misfire: hold the aim and count to ten, half-cock, check priming and flint (pick the touch-hole), reprime and try again without reloading. After three failures the weapon is unloaded another way [5]. **Never ram again after fire has entered the bore** [5].

**Flints.** A flint wore out after "perhaps 10 to 25 shots or more" in one Revolution-era page I found, and "50 or 60" in another; soldiers carried spares but changing one took about a minute (S, both search summaries). The Massachusetts law required 12 flints per man [12]. Scarcity was real: in 1775 Washington's army reported no flints and only two tons of lead (S).

**Misfire rates (the weakest data in this doc).**

| Figure | Where it comes from | Label |
|---|---|---|
| About 1 misfire in 6.5 flintlock shots (about 15 percent), against 1 in 165 for percussion | British trials of 1834 (Woolwich), repeated on forums and secondary pages; I did not open the original report [40] | S, 19th century, same lock type |
| 10 to 15 percent dry, 50 percent or more in rain or high humidity | A popular history page with no source [S] | S, unsourced |
| 20 to 40 percent | A Brown Bess reference page with no source [S] | S, unsourced |
| 2, 5 and 8 percent dry, three times that in rain | ADR 0005 s11 difficulty values | Engine, tunable |
| "Commanders ideally fought on clear days to avoid misfires" | ABT, no number [26] | V |

No source I opened gives a measured Revolution-era rate. The honest range is **3 to 15 percent in dry weather for a clean, well-flinted gun, and several times that when it is wet** (G, centered on the 1834 figure). The ADR 0005 values sit at the low end. See section 6 for a recommendation that also lets regulars and militia differ.

**Fouling.** Black powder leaves a hard residue; after repeated shots the ball sticks going down the barrel, and the NPS manual treats fouling and a blocked vent as a leading cause of misfires and as a safety risk [5]. A ball smaller than the bore (the Bess ball is .69 in in a .75 in bore, the Charleville .66 in in .69 in [8]) leaves windage so a fouled barrel can still be loaded quickly; search results say this was the reason (S). The cost is accuracy.

### 1.5 Bayonet fitting

- A socket bayonet 17 in long for the Long Land pattern and 15 in for the Charleville [8]; about 16 in in the ABT video [9].
- The 1764 drill: **Fix Bayonets** is 3 motions, **Charge Bayonets** is 2 motions, **Unfix** is 3 motions [2][4]. Steuben's text has the same charge in two motions, with the front rank holding pieces level and the rear rank higher so the muzzles clear the heads of the front rank [3].
- A fixed bayonet is not a barrier to loading in the drill but the NPS demonstration rules ban loading with it fixed for safety [13]; the period practice was to fix bayonets before a charge and to carry them fixed in a close action (G).
- Rifles take no bayonet [7][9]; riflemen were vulnerable to a bayonet charge and the Americans tactic was to fire and then fall back behind regulars (ABT [9]).
- Some Loyalist militia at Kings Mountain used "whittled-down butcher knives jabbed into the ends of their musket barrels" because they had no bayonets (NPS lesson [20]); Massachusetts militia in 1775 often had none either [12].

### 1.6 Armament by side and period (for the art and mission leads)

| Side and moment | Main long arm | Notes |
|---|---|---|
| Lenape, 1737 (The Walk) | Not applicable as a game weapon; trade guns existed in the region (G) | The mission is about a walk, not a fight; see `native-nations.md` s2.7 |
| Virginia Regiment, 1754 to 1755 | Bess-pattern muskets issued from British stores (G) | No source opened for the regiment's issue; Gap |
| British regulars, 1754 to 1763 | Long Land pattern [8] | |
| Massachusetts militia and minute men, April 1775 | Whatever the man owned: military muskets, bastard muskets, fowlers [12] | Cartridge box with a block drilled for 17 to 19 rounds [UC 1.2] |
| British regulars, April 1775 | Short Land (second model) and some Long Land [9] | 36 rounds a man issued, no knapsacks [UC 3.5] |
| Continentals, 1775 to 1776 | Mixed: old Bess, fowlers, rifles from Pennsylvania and Maryland (rifle companies, 1775) | See 1.1 |
| Continentals, 1778 on | Charleville 1763 or 1766 from French imports, plus captured Bess [8][9] | The drill is Steuben's [3] |
| Hessian and Brunswick line, 1776 to 1777 | Prussian-pattern muskets (G); Jäger companies carried rifles [30] | |
| British and Loyalist, 1780 to 1781 | Short Land (Bess); Loyalist militia often without bayonets [20] | |
| French at Yorktown, 1781 | Charleville [8] | |
| Native nations, 1750 to 1783 | Nation and period specific; do not default to one kit | `native-nations.md` and the gaps above |

## 2. Loading drill as reload states

### 2.1 The regular's drill, 1764 (British) and 1779 (Continental)

The British Army used the Manual Exercise "as ordered by His Majesty in the year 1764" throughout the war, and the Continental Army used it until Steuben's *Regulations* replaced it in 1779 [2][4][3]. I read the Philadelphia 1776 printing of the 1764 text and the 1786 printing of Steuben's Part I (OCR of the library scans) [2][3]. Where they differ is noted below. The NPS demonstration manual used for modern reproduction firing is built on Steuben's text with safety changes [5], and the NPS Saratoga page describes the 1764 drill as a "full 35 count drill" [43].

**Prime and load (15 motions) [2][3][4].**

| # | Motion | What the soldier does (period text, paraphrased) | Source |
|---|---|---|---|
| 1 | Recover | Spring the firelock up, across the breast, hand above the lock; the piece is at half cock | [2][3] |
| 2 | (priming position) | Bring the piece down to the priming position | [2] |
| 3 | Open pan | Throw up the steel (frizzen) with the right thumb | [2][5] |
| 4 | **Handle cartridge** | "Bring your right hand short round to your pouch, flapping it hard, seize the cartridge," bring it to the mouth, "bite the top off down to the powder," cover it at once with the thumb, hand low by the chin | [3] |
| 5 | **Prime** | Shake powder into the pan, cover the cartridge again, three last fingers behind the hammer | [3] |
| 6 | **Shut pan** (two motions in the 1779 text) | Shut the pan briskly, holding the cartridge fast; turn the piece round to the loading position, muzzle at chin height | [3] |
| 7 | **Cast about** | Turn the piece so the butt is on the ground by the left foot | [2][4][5] |
| 8, 9 | **Charge with cartridge** | Put the cartridge into the muzzle and shake the powder in; the paper goes in after it (NPS) | [3][5] |
| 10, 11 | **Draw rammer** | Draw the rammer half out, seize it back-handed, draw it out, turn it, enter it in the muzzle | [3] |
| 12 | **Ram down cartridge** | Ram the cartridge "well down the barrel," draw the rammer, turn it, start it back into the pipes | [3] |
| 13 | **Return rammer** | Thrust it home, bring the piece up to the shoulder | [3] |
| 14, 15 | **Shoulder** | Left hand to the butt, right hand to the side | [3] |

The text says the motions from "handle cartridge" to "shut pan" are done "as quick as possible," then a small pause to cast about all together, then the loading and shouldering "as quick as possible," and that this should not be tried until the man is competent in the normal time [3][4]. In the 1764 drill men counted "one, two" between motions [4]. There is no separate step for fixing a flint, cleaning the vent or fitting a new flint: those are field repairs, not drill.

**Firing positions.**

| | 1764 (British) [4] | 1779 (Steuben) [3] |
|---|---|---|
| Ranks | Three. The front rank kneels on the right knee; the centre and rear ranks step two feet right, or a full pace for the rear rank, so each man fires through the interval of the man in front | Two ranks. The front rank stands; the rear rank steps about six inches to the right to cover the interval of the front rank |
| Commands | Make ready (cock) / Present (aim) / Fire; after the shot the man brings the piece to the priming position and half-cocks it, then loads | Make ready / Take aim / Fire; "level their pieces at a proper height" and "always take sight at some object" |
| Volley control | Firing by sub-divisions or grand divisions, each section starting when the previous one makes ready or fires, "until the Battalion has fired two rounds"; the first part of the drum's General signals "all firings to cease" | Firing by battalion, by divisions and platoons (platoons fire in sequence from the right of each wing: first and fifth, second and sixth and so on); "Firing advancing" (halt, fire by divisions, resume) and "Firing retreating" (about face, fire, "march as long as possible" first) |
| Odd detail | Grenadiers fire the 9th and 10th sub-divisions [4] | The officer often commands "As you were" to teach the soldier not to fire until the word is given [3] |

Steuben's book also gives the **ordinary step** as two feet and about 75 a minute, and the **quick step** as two feet and about 120 a minute [3] (so about 0.76 m/s and 1.2 m/s; CALC). Crossing 100 yd at quick step takes about 75 s (CALC). The bayonet charge is "March! March!" at the quick step, then "Charge bayonet!", after which the line "quicken their step; the drums beat the long roll; and the officers and men must take care to dress to the centre, and not crowd or open their files" [3]. That is a fast walk and a close order, not a sprint.

### 2.2 How long each stage takes

No source I opened times the individual motions. The totals are sourced; the split is my reconstruction from the motion counts (G) so that it adds up to the sourced total.

**Sourced totals.** A trained soldier: 3 to 4 shots a minute, one every 15 to 20 s (ABT [9]); 2 to 3 a minute (NPS Brown Bess page [6], americanrevolution.org [15]); a "clever marksman" five a minute [15]; "at least four times a minute" for a well-drilled company loading and firing in unison, and some units better (Colonial Williamsburg, search summary [42]). A reenactor manual says loose-dropping the ball without ramming can reach five a minute, and warns it is unsafe with live loads (search summary, RE [36]). Rifle: "about one minute to load, aim and fire" (NPS Kings Mountain [20]); "a minute or two" (ABT [9]).

| State | Real, trained (s) | Game base (s) at x0.8 | Animation cue | Can go wrong |
|---|---|---|---|---|
| **R0 Ready** | | | Piece at the shoulder or at the priming position after firing | |
| **R1 Half-cock and open pan** | 1.3 | 1.0 | Thumb on the cock, then the frizzen thrown forward | Flint worn: next spark weak (see 2.4) |
| **R2 Handle cartridge** | 1.8 | 1.4 | Hand to the box, flap, bite the paper, thumb over the powder | Dropped cartridge (cold, wet, tired hands); torn open the wrong way, powder lost |
| **R3 Prime** | 1.2 | 1.0 | Powder into the pan, thumb on the cartridge | Spilled priming; too much priming blows back into the face |
| **R4 Shut pan** | 0.7 | 0.6 | Frizzen closed | Pan not closed tight: priming spilled or damp |
| **R5 Cast about** | 0.9 | 0.7 | Piece turned, butt to the ground | Muzzle dipped too far: ball rolls out |
| **R6 Charge** | 1.8 | 1.4 | Powder into the muzzle, then the paper | **Double charge** if the last shot was a misfire not noticed; powder missed the muzzle |
| **R7 Draw rammer** | 1.1 | 0.9 | Rammer drawn, turned, entered | Rammer dropped or stuck in the pipes (fouled) |
| **R8 Ram** | 2.4 | 1.9 | Ball and paper rammed home, rammer drawn back | Fouling: ball sticks high (add 1 to 3 s after about 10 shots); rammer snapped; ball not seated (never fire this way: bulged barrel [5]) |
| **R9 Return rammer** | 1.1 | 0.9 | Rammer thrust home, piece up | Rammer left in the barrel (fires it as a missile; G) |
| **R10 Make ready** | 1.2 | 0.9 | Piece to the shoulder, cock to full | |
| **R11 Aim and fire** | 1.5 (player-controlled) | 1.3 | Butt to the shoulder, front sight on the target, trigger | Failure to spark; flash in the pan; hangfire (a pause before the shot) |
| **Total** | **15.0** | **12.0** | | |

The game base of 12 s keeps the drill recognisable but meets the BRIEF's "faster reloads." ADR 0005 s11 scales it by 0.85, 1.0 and 1.2 for the three difficulty levels, which would give 10.2, 12.0 and 14.4 s. Keep the real column for NPC regulars so the volley rhythm looks right.

**Why these gaps.** The 15 motions of the drill are the same for everyone, so the real column is fixed by the drill and by the sourced totals. The longest stages are ramming and handling the cartridge because they are the ones that change with fatigue, fouling and weather (G).

### 2.3 Militia and minute men

Massachusetts militia trained six days a year; minute men trained two days a week [12]. Their guns were a mixture (1.1), and the sources I opened do not say they all drilled to the 1764 manual (G; the Continental Army used it from 1775 to 1778, S). Practical differences for the reload state machine:

- Many men loaded from a **powder horn and shot pouch**, not a cartridge: the law required "20 bullets suited to his gun, one pound of powder and 12 flints" [12]. Others carried a cartridge box with a block drilled for rounds; the current Minute Man standards give a 17 to 19 round block for the soft New England pouch [UC 1.2]. A horn load adds steps (measure the charge in the horn's spout, drop in the ball, wad with paper or tow, ram) and takes longer (G: 20 to 25 s).
- They fired when ready and from cover, not by command, so the unit rate is a stream of single shots, not a volley.
- Misfire and double-charge risk is higher because the man tends his own flint and vent and has little drill (G).
- Ammunition ran out in the 19 April running fight; De Berniere, Mackenzie and others describe both sides low by afternoon [LC; 14]. In game terms a militia NPC has a finite count of about 20 rounds [12] and a regular about 36 on 19 April [UC 3.5], and the British carried about 60 on a campaign [15].

### 2.4 Rifle loading and why it was slow

Sources: NPS reproduction-firing manual [5], NPS lesson [7], NPS Kings Mountain lesson [20], ABT [9], NRA museum page [30].

1. **Charge from the horn.** Powder is measured into the muzzle from a powder horn charger. The NPS manual recommends loading first and priming afterwards, and notes the small priming horn [5].
2. **Patched ball.** A linen or leather patch (greased with tallow in the period; S) is wrapped around a ball that is a close fit in the grooves, and the ball and patch together are started into the muzzle with a short starter [5][7]. The patch is what lets the rifling grip the ball [7].
3. **Ram.** The ball must be driven the length of a long barrel past the grooves and seated on the powder. Fouling makes each shot harder to ram than the one before [5][1].
4. **Settle the powder.** NPS has the shooter lift the rifle and slap the forestock to settle the charge, then lower it to loading height [5].
5. **Prime** from the small horn, shut the pan, cock and shoot [5].

Why it takes about a minute: no pre-made cartridge (the horn load needs measuring), the tight patched ball (an effort to start and ram), the long barrel, and the need to be precise to keep the accuracy that justifies the rifle [20][9][30]. Reconstructed steps in seconds (G, to total about 52 s, within the sourced 60 s): lower and half-cock 2, charge from horn 4, patch and ball to the muzzle 4, start ball 6, draw rammer 3, ram and seat 18, return rammer 3, settle powder 1, prime 5, shut, cock, shoulder 6. Game base: 30 to 35 s so a rifleman is clearly slower than a musket but a mission about riflemen (Bemis Heights, Kings Mountain) is not a reload simulator. A rifleman who has loaded before the fight starts is effectively a one-shot weapon at the opening, which is exactly what the Cowpens skirmish line and Kings Mountain men were (see 4.7 and 4.8).

### 2.5 What can go wrong, and what weather does

| Event | Cause | Chance (G unless sourced) | Effect |
|---|---|---|---|
| **Failure to spark** | Worn or loose flint; wet or oiled steel [5] | Part of the misfire rate in section 6 | Click, no flash. Hold the aim, count ten, half-cock, check [5] |
| **Flash in the pan** | Blocked vent (fouling); charge not at the vent; damp powder [5] | Part of the misfire rate | Pan burns, no shot. Clear the vent, reprime, do not re-ram [5] |
| **Hangfire** | Slow ignition [5] | 1 percent of shots (G) | The shot comes after a delay; shooter lowers the piece too soon and the ball goes into the ground |
| **Double charge** | A misfire not noticed, then a second load rammed on top (never re-ram after fire has entered the bore [5]) | Rare for drilled regulars, 1 percent for scared or tired men (G) | Heavy recoil; a burst barrel is possible (bulged or burst barrels come from an unseated ball [5]) |
| **Dropped cartridge** | Cold or wet hands, fatigue | 1 to 3 percent a load, 5 percent after a forced march or in the cold (G) | Reach into the box again, add 1.5 s |
| **Ball rolls out** | Muzzle held down after the charge | Low (G) | Reload the ball |
| **Rammer problem** | Fouling, haste, broken rammer | 1 percent after 10 shots (G) | Stuck ball: lose 5 to 10 s or the weapon |
| **Flint wears out** | Use [5] | Every 10 to 60 shots (S, two page claims); change takes about a minute (S) | Misfire rate climbs until the flint is changed |
| **Rain** | Open pan, damp powder; cartridges in the box get damp [26] | See section 6: the misfire rate rises sharply | A drenched column cannot fight; in a downpour both sides may stop. At Oriskany a violent thunderstorm halted the fighting for a time [27] |
| **Cold** | Numb fingers | Reload times +20 percent (G) | Valley Forge and Trenton are cold missions; the ABT page says Trenton was fought in sleet [22][26] |
| **Wind** | Blows priming out of the open pan | Minor (G) | Priming spilled in R3 |
| **Heat** | Monmouth, 28 June 1778. Temperature: about 96 F in ABT's "In the Heat of the Moment" and the Continental Line; "near 100 degrees" in the ABT weather article [26]; "exceeded 100" (HistoryNet); "well into the 90s" (Warfare History Network); none cites an instrument. Deaths: the ABT weather article [26] says "more men died from heat exhaustion than enemy musket balls or cannon shots", with no figure and no source named. ABT's Monmouth article, giving Clinton's report, counts 65 British killed and 59 dead "with fatigue", which is fewer heat deaths than battle deaths, and no opened page counts American heat deaths. Say "men on both sides collapsed"; do not say most died of heat (`battles/monmouth.md`, Casualties) | Stamina drain, not misfire | Slower reload, more drops |
| **Smoke and noise** | See section 5 | | Men rush, fumble, flinch (S) |

**What soldiers did about rain.** Keep the cartridge box shut and the cartridges under the coat; cover the lock; fix the bayonet and rely on the steel. The historical mission nodes in `french-and-indian-war.md` already include "keep your cartridges dry under your coat" as the good choice at Great Meadows [FI]; this fits the sources. Whether men tied a cloth or hat over the lock is a common reenactor claim I could not source (G).

## 3. Edged and other weapons, and artillery

### 3.1 Bayonet, club and close fighting

- **Drill.** Fix Bayonets (3 motions), Charge Bayonets (2), and the exercise "Charge and Volley": the front rank charges, then the battalion halts and fires [2][4]. Steuben's version: march at the quick step, charge bayonet, quicken the step, keep the files closed, then slow step and halt [3].
- **Doctrine.** "Many European-trained officers relied more on the bayonet than the bullet." Burgoyne urged his men to use it: "the onset of Bayonets in the hands of the Valiant is irresistible" (PC, quoted by americanrevolution.org [15]). The Hessian colonel Rall boasted before Trenton that his men would meet the attack with the bayonet [22].
- **What happened.** The effect of a charge was mostly on morale, and the drilled side usually held. At Camden the Virginia militia "immediately turned and ran" when the British "presented bayonets," while the Maryland and Delaware Continentals stood [21]. At Kings Mountain Ferguson's provincials and best-trained militia drove the mountain men back down the slope with several bayonet charges, but the charges only pushed the riflemen aside to fire again from other cover [20]. At Cowpens, Howard's Continentals fired at 30 yd (Howard) or 10 to 15 yd (Anderson) and then charged with the bayonet, and "they never recovered" [19][18]. At Yorktown Hamilton's men took Redoubt 10 at night with bayonets fixed and muskets unloaded, cutting through the abatis with axes [25].
- **Contact was less common than the legend** in the open field; much of the bayonet fighting happened at night and in assaults on works (search summary of a military-history blog [S]). In game: most charges end in a morale break, not a melee. Where melee happens (redoubts, buildings, the ravine at Oriskany [27]), make it short and ugly.
- **Reach and moves (G).** A 58 to 62 in musket with a 15 to 17 in bayonet gives about 2 m of reach. Moves: thrust, parry-and-thrust, butt stroke. NPS notes the musket was also "used as a club" when out of ammunition or time [7].
- **Rifles.** They take no bayonet; at close range a rifleman falls back or clubs [7][9].

### 3.2 Swords, hangers, spontoons, halberds, axes

| Weapon | Who carried it (opened sources) | Notes |
|---|---|---|
| **Officers' sword** | All British officers by the 1768 Royal Warrant; hilts gilt or silver to match the buttons; grenadier, light and fusilier officers carried both sword and bayonet [17] | The 1786 order sets a straight cutting-and-thrusting sword 32 in long, but that is after the war [17] |
| **Espontoon (spontoon)** | British battalion officers (colonel, lieutenant colonel, major on foot) by the 1768 Warrant [17] | In America battalion officers gave them up by 1776 for a fusil, bayonet and sword; Burgoyne in 1777 limited the fusil to "very extraordinary cases of immediate personal defence"; abolished 1786 [17]. A spontoon was a spear-headed pole, about the officer's height (G); it was a rallying and aligning staff more than a fighting weapon |
| **Fusil** | Officers of grenadiers, then light infantry and fusilier companies, and sergeants of grenadier and light companies, instead of halberds (S) [44] | Clinton criticised officers armed with fusils: the officer's job was to command, not to add to the fire (S) [44] |
| **Halberd** | Sergeants of battalion companies until 1792; in America British sergeants largely put them aside (S) [44] | Used to dress the ranks and to push the men's muskets level in a volley (G) |
| **Militia sword** | Massachusetts law required "a cutting sword" [12] | Rarely seen in the Lexington and Concord accounts I read (G) |
| **Cavalry sabre** | "Cavalry used pistols and curved sabers for slashing" (ABT) [9] | Tarleton's dragoons and Washington's horse at Cowpens [18][19] |
| **Axe, hatchet, tomahawk** | A work tool carried by many people on the frontier, colonists and Native people alike; used at close range in the Oriskany ravine, "many small fights... small groups firing at each other or fighting hand-to-hand" [27] | At Oriskany men fought in pairs so the reloading man was covered (one source says one fired while the other loaded, another says the partner held his shot until attacked; the pairing is S, not NPS) [S] |

**Respect and accuracy rules for close weapons.** No Native character gets a "tomahawk throw" ability or a scalp animation. A hatchet is a tool in many hands and a weapon for anyone in a close fight. Scalp bounties, taking of scalps and the killing of prisoners by any party belong in History Notes only (see `native-nations.md` rules 6, 7 and 9, and the Mi'kmaq scalp-bounty note) [NN].

### 3.3 Artillery present in the missions

The sources I opened for artillery are weaker than those for muskets: the best figures are from the American Revolution Institute's overview [31], a secondary defence-news piece [35], the NPS Yorktown page [32], a short Revolutionary War Journal explainer [33] and a museum slide set [34]. No drill manual (Muller, Smith, Lochee) was read. Treat these as ranges.

| Piece | Crew (opened) | Rate | Ranges (yards) | Where in the draft missions |
|---|---|---|---|---|
| **3-pdr "galloper"** and **4-pdr** | Fewer than a 6-pdr; "gallopers were horse-drawn but their crews marched on foot" [31]; 4 to 5 men (G) | 2 to 3 rounds a minute (G, scaled from the 6-pdr) | Round shot about 1,000 (G); canister 200 to 250 (G) | Cowpens: Tarleton's two light field pieces, which came within 30 yd of Howard's line [19]; Oriskany: none |
| **6-pdr field gun** (the common British and American field piece) | "Two gunners and six soldiers to each piece, and four officers of artillery" (period guidance quoted by americanrevolution.org [31]); about 10 men [35]; 14 or 15 for a full crew in drill (S) | 2 to 3 aimed rounds a minute with ball; up to 4, faster with canister but "at the risk of not sponging the barrel" [31][35][S] | Iron gun round shot about 1,500, bronze about 1,200; best elevation about 4 degrees [31]; point-blank about 660 and about 3,260 at maximum elevation [34]; NPS "maximum 2,000, effective 1,000" for cannon in general [32] | Percy's two guns at Lexington, 19 April 1775 [14]; Bunker Hill; Trenton (the American column crossed with 18 cannons [22]); Bemis Heights (22 cannons in the American works [23]); Monmouth |
| **Canister and case (field)** | | | "A lethal range of two or three hundred yards" [31]; "a volley from infantry with a two to three hundred yard range" [33] | Used at close range from the guns above; at Yorktown and Trenton small shot was used against troops in the open or in works [35] |
| **Grape** | | | Longer than canister; grape and case together "a killing field of up to 600 yards" [31][33] | |
| **Howitzers** (5.5 in, 8 in) | Fired shells with timed fuses at a higher angle [31][35] | | Effective about 750, maximum about 1,300 [32]; the 8 in howitzer 750 effective and 1,300 maximum in the slide set [34] | Yorktown (two 8 in howitzers in the American battery [25]) |
| **Mortars** | Coehorn (4.4 in bore) moved by two or three men [31]; larger mortars have a fixed 45 degree elevation [31][34] | | Effective about 750, maximum about 1,400 [32]; Coehorn about 800, Royal about 1,000 [31] | Yorktown: six mortars in the American battery [25] |
| **Siege guns** (18-, 24-pdr) | A larger crew and heavy carriages [34] | A 24-pdr about 90 to 100 rounds a day in summer, 60 to 75 in winter [31] | Point-blank about 2,000, maximum about 4,900 [34]; the Yorktown barrage began on 9 October and ran nearly non-stop for about a week [25] | Yorktown: 3 x 24-pdr and 3 x 18-pdr in the American battery [25] |

**What an NPC gun crew does (behaviour notes, G).** The loop is sponge the bore (a smouldering residue can ignite the next charge), load the cartridge, ram, prime the vent, lay the gun, stand clear, fire, run the gun back up from its recoil. Reconstruction: sponge and load 8 s, ram 3 s, prime and lay 6 s, fire, run up 5 s, so about 22 to 28 s a round with ball (2 to 2.7 rounds a minute, in the sourced range) and about 15 to 18 s with canister if the sponging is skipped. A crew under counter-battery or musket fire takes cover and drops to a quarter rate. Solid shot was an anti-material weapon first, and an anti-personnel weapon when fired flat so the ball bounced into a line [31][33]. Ricochet is why a gun fires at a line at 400 to 600 yd.

**Artillery in the Monongahela column.** Braddock's guns were brought forward but "there was no space to effectively use them" on the narrow road (search summary, secondary [S]); this is a game point, not a number.

## 4. Tactics as NPC behaviour notes

Each subsection gives what the sources say, then behaviour notes an AI designer can use: formation, spacing, the range at which fire opened, when the bayonet came out, and how the unit retreated. Behaviour names in code font are the engine registry v1 names from ADR 0005 s11 (`line-hold`, `line-advance`, `column-march`, `retreat`, `skirmish`, `flee`, `panic`, `guard`, `follow`, `scripted`). Names marked "(proposed)" are suggestions for the engine lead, not engine decisions. Numbers tagged G are mine.

### 4.0 What the sources give about ranges and rhythm

| Moment | Distance at which fire was opened or held | Source |
|---|---|---|
| General line fighting | Lines closed to "about 80 or 100 yards" and then loaded, aimed and fired; after two, three or four volleys the bayonet decided it | NPS Kings Mountain lesson [20] |
| Musket "shot" in field-fortification writers | 160 to 360 yd, ordinary range 240 yd | Clairac, Lochee, Smith, Simes via Barbieri [11] |
| Cowpens, militia skirmishers | Fired at British at 50 yd (NPS); or came within 80 yd (Brandon); skirmishers 60 to 80 yd forward of the line | [18][19] |
| Cowpens, Continentals | British within about 30 yd (Howard) or 10 to 15 yd (Anderson), then a volley and a bayonet charge | [19] |
| Bunker Hill | "Hold fire until you see the whites of their eyes" is a legend; no distance in the page | [24] |
| Lexington Green | Pitcairn ordered his men "on no account to fire"; the regulars then fired "a scattered fire" against orders | [LC; Pitcairn] |
| Yorktown, redoubts | Muskets unloaded, so no fire at all until inside | [25] |

**Rhythm of a fight.** Walk up to about 80 to 100 yd (about 60 to 75 s at quick step, CALC), halt, fire by sub-division or platoon at about 15 s per round, 2 to 4 volleys, then the bayonet or the break. Smoke grows with every volley (section 5).

### 4.1 British battalion and company line, 1764 drill (French and Indian War to 1778)

**What the sources give.** A line infantry regiment was one battalion of ten companies, eight battalion companies, a grenadier company and a light infantry company, average strength about 477 [15]; the flank companies (grenadier and light) stood on the wings and were often grouped into special battalions [15]. The 1764 review order draws a regiment up in three ranks, ranks "at six paces or twelve feet" apart for review, "the files at four inches distance," one pace between companies, officers four paces in front, sergeants four paces behind, drummers divided on the wings, grenadiers ten paces to the right [2]. Firing was by sub-divisions (companies) and grand divisions (pairs of companies), each starting when the one before had made ready or fired, so the line fires in rolling waves [2][4]. The drum's "General" ends firing [2][4]. Burgoyne and many European-trained officers preferred the bayonet to the ball [15].

**Behaviour notes.**

1. `line-hold`: two or three ranks, shoulder to shoulder (about 0.6 m a man in file, G; 1764 text says four inches between files [2]), front rank kneeling in the 1764 drill [4]. The line **does not take cover** and does not run from fire. File-closers and sergeants behind step into gaps left by casualties (G).
2. Fire by **rolling sub-division** (proposed `volley-by-subdivision`): with a stagger so the line is never silent. Interval between sub-divisions about 1 to 2 s (G) and a full round about 15 to 20 s [9].
3. On the order to advance, `line-advance` at quick step (about 1.2 m/s, CALC from Steuben's 120 a minute [3]); halt to fire at about 80 to 100 yd [20]; fix bayonets before the final advance [2][4].
4. After 2 to 4 volleys, if the enemy shows wavering or is militia, `charge-bayonet` (proposed): march at quick step then charge bayonets, drums beat the long roll, close files [3]. If the enemy does not break, halt and fire again.
5. **Retreat** is a stand-and-fire sequence, not a rout: face about, fire by division, march "as long as possible" [3]. Steuben's "firing retreating" is the Continental form; the British used the same logic (G).

**Street firing (S).** An older encyclopedia says street-firing was practised two ways: the platoon that has fired splits to the flanks and goes to the rear to reload, or turns about and marches to the rear [45][46]. The 1764 text I read does not have it. Use it only for a column in a lane or street (Trenton, Boston), not for line battle.

### 4.2 British light infantry, 1774 to 1775 (open order in America)

**What the sources give.** Howe's 1774 camp at Salisbury trained selected light companies in two ranks, with files at "close" (elbow to elbow), "order" (two feet), "open order" (four feet) or "extended order," moving at slow march, quick time or run, in "an endless series of skirmishes," for "woody and intricate districts"; firing followed the 1764 platoon rules; each man was issued 90 blank "squibs" and 20 ball cartridges to correct an earlier lack of firing practice (the manual is National Army Museum MS 6807/1571/6, transcribed by a blogger, so V only at one remove [16]). The 1774 summer camp ran from about 6 August to 22 September in one account (S).

On the Battle Road the column moved by Bland's principles: an **advance guard** to search "every place where any number of men can lie concealed," **flankers** (sergeant-led parties) along both sides checking hedges, ditches and copses, a **rear guard** (a captain and 50 men) to collect stragglers; flankers were "more numerous and further from the main body" on the return and sometimes seized one hill, then another [14]. By the afternoon the light companies were too tired to act; ammunition began to run out near Lexington; "the column began to run rather than retreat in order," and officers stepped to the front and used their bayonets to stop the men [14]. The rear guard formed a line on high ground to cover the withdrawal, then retired company by company; "marksmen were sent forward to fire at militia who exposed themselves" [14]. Percy's brigade (about 1,000 and two guns) dispersed the militia for a time, after about half an hour the flank companies were moved to the head of the column and a fresh regiment took the rear [14].

**Behaviour notes.**

1. `column-march` with three roles: **van** (2 to 6 men, 100 to 150 m ahead, G), **flankers** (parties of 6 to 10 under a sergeant, 50 to 150 m out on each side, G, visiting walls and orchards on the way), **rear guard** (about 50 men).
2. On a **shot from cover**, the nearest flank party returns fire and the column halts only if shot from the front; marksmen move to a firing point to hit exposed militia [14].
3. **Open-order advance** (proposed `open-order-advance`): four-foot files in two ranks, men loading on the run and firing at will in short bursts; used to clear a hill or orchard, then re-form.
4. **Fatigue ladder** (G, fitted to [14] and [LC]): hour 0 to 4 crisp; hour 4 to 7 flank parties shrink and fire is more ragged; after Lexington (about 14:30) ammunition is low and the unit moves at a shuffle; at Percy's guns the column rests. Cartridge boxes are empty on the retreat from Lexington to Cambridge (see [LC] and [UC 3.5]).
5. **Retreat** (`retreat`): rear guard forms a line on a rise, fires, then each company in turn falls back through the gap, with officers forcing men back into ranks (the NPS says officers stepped to the front with bayonets to stop the run [14]).

### 4.3 Militia and minute men, and the 19 April running fight

**What the sources give.** At Lexington about 70 to 77 militia were on the Green and were fired upon [LC]. At Concord the militia advanced in **column of two** down to the North Bridge, Buttrick ordered fire after the British volley [LC]. On the road back they fired "from concealment behind stone walls, hedges, houses and woods" and "tried to work around the flanks, moving into cover on either side and close in front"; Barker wrote they were "so concealed there was hardly any seeing them"; at Menotomy they fired from roadside houses and walls [14]. Elm Brook (Meriam's Corner) funnelled the column over a small bridge; at Bloody Angle the Woburn companies caught the column "between two fires"; Parker's company ambushed from a ridge near the Lincoln line [LC]. Companies arrived piecemeal from dozens of towns and ammunition ran low later in the day [LC][14].

**Behaviour notes.**

1. `skirmish` (militia, minute men): each man or small group picks cover (wall, tree, house) within 60 to 100 yd of the column's route (G), fires at will at a visible target at 40 to 90 yd, reloads **behind** the cover, then moves forward along the route to the next wall before the column passes. This is a leap-frog (G) and it is the main reason the running fight lasted 16 miles.
2. **Company cohesion varies.** Minute companies (more drilled [12]) keep a loose group and obey a captain's "move to the next stone wall"; ordinary militia act as individuals who arrive and leave (G).
3. **Ranges.** Opening fire at 40 to 80 yd from cover is reasonable (G, fitted to the accounts that say the British could not see them). Accuracy is as in section 1, but fire from a rest on a wall is better (see "rest" modifier in section 6).
4. **Withdraw** when flank parties come up the slope or when the rest of the company has gone (G); do not stand against a bayonet charge. Leave the ground, re-form on the next hill, and come again.
5. **Formal moment: the bridge.** Use `line-advance` in column of two, then deploy into a line in the road for the volley, to the "White Cockade" [LC]. That is the one place the militia look like a drilled unit.
6. **Ammunition.** About 20 rounds a man by law [12]; fewer at the end of the day (see 2.3).

### 4.4 Woodland fighting in the French and Indian War: the Monongahela

**What the sources give.** Braddock's "flying column" of about 1,400 marched ahead of the rest, crossed the river without effort at secrecy, with a hand-picked advance party under Lt. Col. Thomas Gage [28]. Beaujeu's force of about 900 (the ABT figure; one source counts 108 French marine troops, 146 Canadian militia and 637 Native fighters, mostly Odawa, Ojibwe and Potawatomi, S) was a planned attack, not an accident: Beaujeu used scouts for the British position, divided his men into three parallel columns and attacked the front with his Canadians while Native fighters spread out in the woods to the right and left and **held their fire until he engaged** (Preston, citing a newly found French account [29]). Beaujeu was killed early; the Canadians were confused; Native fighters took cover in the woods on both sides of the road and "the British column broke" [28]. The retreating vanguard "collided with the second half of their column" that was still advancing [28]. The British "tried to fight in European-style lines in the woods, while the enemy used trees and rocks for cover" [28]. The guns were brought forward but had no space to act (S). Fighting lasted several hours; 976 of 1,469 who crossed were killed, wounded or missing; the army "dissolved into panic-stricken individuals within four hours" [29]. Braddock's refusal to adapt is the standard reading (S, reviews of Preston), and Washington and the Virginians took cover and fought from trees (G; see `french-and-indian-war.md` s4 [FI]).

**Behaviour notes.**

1. **British regulars** (`line-hold`, but confined to the road): they form a firing line facing the nearest sound of fire, bunch toward the front as the van falls back, and the formation **crowds** into a block that cannot manoeuvre. Fire is volleys at a target they cannot see, which the player feels as wasted smoke (see 5).
2. **Provincials and scouts** (`skirmish`): the Virginia companies take trees and return aimed fire; the player role in `a2-monongahela` (Virginia provincial in the advance party) is here, and the choice nodes in [FI] (form line on the road, take cover and fire from the flank, or retreat) match what the sources describe [28].
3. **French and Canadian line** (`line-advance` along the road) advances and takes cover when fired upon.
4. **Native fighters** are a force with their own leaders and decisions, not a swarm. They hold fire until the signal [29], then fire from cover on both flanks. Do not give them a single battle cry or animation set; spelling and nation come from `native-nations.md` and the Odawa, Ojibwe and Potawatomi sheets there. Give each Native NPC group a leader and a named nation, and make their withdrawal a decision (loss and objective), not cowardice or a script (compare Oriskany below).
5. **Casualties by rank**: British officers fell in large numbers (G; check [FI]); an NPC regiment that loses its officers drops to `panic` quickly.

### 4.5 Bushy Run and Oriskany: ambush in broken country

**Bushy Run (1763).** The best source I have is `french-and-indian-war.md` s8 (secondary, search results): Bouquet's column of about 400 to 500 regulars and rangers is attacked on 5 Aug, builds a perimeter from flour bags, then on 6 Aug pulls back two lines to draw the warriors forward while a hidden third line or a circling force hits them [FI s8]. The sources disagree on whether a line or a circling force did the work [FI]. Weak sourcing: check with the battlefield site before building [FI].

**Oriskany (6 Aug 1777).** NPS: about 800 militia in column (advance guard, three regiments, wagons, rear guard) entered a deep ravine about six miles from Fort Schuyler; Sir John Johnson's force of about 700 (about 100 of the King's Royal Regiment, about 100 Indian Department Rangers, about 500 Native fighters, mostly Mohawk and Seneca) was to hold the east end while Native fighters and Rangers circled both sides and Joseph Brant's Mohawk force struck the rear [27]. **Impatient Native fighters attacked early**, overran the advance guard, were thrown back from the main body with heavy losses; the third regiment panicked; the militia scattered into the woods and the fight "broke into many small fights" [27]. A **violent thunderstorm halted the fighting**; Herkimer gathered the men into a tight defensive circle [27]. The Native fighters withdrew, "likely because they heard the fort's signal guns" and because losses were mounting [27]. A small party of **Oneida** from Oriska had joined the militia [27]. Militia losses might have been 500 of 800; Native about 60; Loyalist "a handful" [27]. Pairing (one fires, one loads) and the 45-minute circles are in popular sources only (S).

**Behaviour notes.**

1. `scripted` ambush trigger: the militia column halts at the stream (men drink); the ambush opens when a Native group fires early (a decision of those fighters, not the plan) [27].
2. After the opening, break into 6 to 10 small groups per side (proposed `ambush-from-cover`), fighting at 15 to 40 m in broken ground, many in hand-to-hand [27]. Use the **storm pause**: the ravine goes quiet, rain turns the misfire rate up (section 6), and the militia re-form in a circle.
3. **Disengagement** (Native allies of both sides) is triggered by objective and loss: the sound of signal guns, rising losses, nightfall [27]. The Oneida are on the American side; Mohawk and Seneca fighters on the British side; show the split without caricature (`native-nations.md` s1 Haudenosaunee and rule 3).
4. No scalping, no torture scenes, no bounty business as gameplay: History Notes only [NN].

### 4.6 Bunker Hill: the set-piece assault on a fortified position

**Bunker Hill (17 Jun 1775).** The ABT page: Howe's troops climbed Breed's Hill "in perfect battle formation"; the Americans held fire on the legendary order; three assaults, two repulsed by volleys; the Americans ran out of powder and shot before the third succeeded; hand-to-hand fighting in the redoubt; split-rail fence guarded the left flank on the Mystic River; about 2,200 Americans against 3,000 British, with British losses about 1,054 (226 killed, 828 wounded, with the ABT page inconsistent in its own totals) [24].

**Behaviour notes.**

1. Defenders (`line-hold` behind works): hold fire until the enemy is inside a trigger distance, then fire a volley by company (G: about 40 to 60 yd, between the legend and the Cowpens distances), then fire at will. Count rounds: **powder runs out** at about 15 to 20 rounds a man (G fitted to the 20-round militia law [12]).
2. Attackers (`line-advance` by wings): fixed or unfixed bayonets, packs left behind (G), halted by fire twice, then a third attack with the bayonet when the defenders' fire has dried up [24].

### 4.7 Continental drill after Steuben (Valley Forge to Monmouth)

**What the sources give.** Steuben's *Regulations* (the 1786 printing of the 1779 text, which I read) set two ranks, ordinary step 75 a minute and quick step 120 [3]; firing by battalion, division and platoon in sequence; "firing advancing" and "firing retreating" [3]; bayonet charge at the quick step in good order [3]; the officer who teaches a recruit "will take care that he is accustomed always to take sight at some object" [3]. He formed a **model company of 100 men** at Valley Forge who in turn trained other companies, with a progressive course from the single soldier up to the regiment (search summary of NPS Valley Forge pages [S]). At Monmouth (28 Jun 1778) a hot and humid day, Lee's advance fell back, Washington rallied the army, Greene and Stirling held the wings with artillery, and Cornwallis's attack on Greene was repulsed; the Continentals "had trained at Valley Forge over the winter" [47].

**Behaviour notes.** The Continental `line-hold` is the same as the British (two ranks, platoon fire) but with two differences: (1) **they stand to a bayonet charge** (the 1778 and later units at Monmouth; the Maryland and Delaware line at Camden) where early militia run [47][21]; (2) they fire **by platoon in sequence** and keep the rate at about 15 to 17 s a round. Steuben-trained units stay in `line-hold` to a lower morale threshold than militia (see section 6 morale table). Early Continentals in 1775 to 1776 (Bunker Hill, Brooklyn, Trenton) are a looser mixture; treat them as militia-quality until 1778.

### 4.8 Morgan at Cowpens (17 Jan 1781)

**What the sources give.** NPS: three lines about 150 yd apart: sharpshooters behind trees at the front who fired at the dragoons and especially officers and withdrew to the militia; the militia under Pickens who were to fire two volleys and then fall back to the Continentals; the Continentals under Howard about 150 yd behind the militia; Washington's cavalry held back to hit the dragoons chasing the militia. The Broad River was six miles behind, so retreat across it was not an option [18]. Tarleton attacked head on with infantry, artillery in the centre and 50 dragoons on each flank, advancing at a trot "with drums, fifes and shouts"; the 71st Highlanders were held in reserve [18]. Howard's right flank faced slightly right, the order was misunderstood as a retreat, other companies began to follow, Howard pointed out the unbroken ranks, Morgan ordered the units to face about and fire in unison; the British "had broken ranks" sensing victory, heavy fire and a bayonet charge broke them; the re-formed militia and cavalry produced a double envelopment [18]. The **Journal of the American Revolution** reading by Runyan and Harris argues the sources do not clearly support three lines: skirmishers about 60 to 70 men at 60 to 80 yd forward who fired once and fell back (Brandon); militia, 500 to 1,000, mostly on the flanks about 150 yd forward, ordered to fire by thirds, many of whom "fought from behind trees"; Morgan's retire "in good order about 50 paces" (Morgan) or 100 yd (Howard); Howard calls the retreat "accidental" and fortunate; Howard's men gave "an unexpected and deadly fire" at about 30 yd; Morgan himself credited "a fortunate volley" [19].

**Behaviour notes (build the traditional plan, flag the debate in the History Note).**

1. **Skirmish line** (60 to 70 riflemen, `skirmish`, one shot each): fire at officers and dragoons at 60 to 80 yd, fall back through the militia [18][19]. Riflemen cannot reload in time: this is a one-shot job (section 2.4).
2. **Militia** (`line-hold`, then `retreat`): fire two volleys at 50 to 80 yd [18][19], then break off in an organised withdrawal about 100 yd to the Continentals; some break and run (G). The British dragoons chase.
3. **Cavalry**: counter-charge on the pursuing dragoons [18].
4. **Continentals** (`line-hold`): hold until the British are at 30 yd, fire a volley, then `charge-bayonet` [19].
5. **The misheard order** (a scripted beat): a flank company faces right, others follow it back; the player (as a militiaman in the mission outline) can see Morgan ride up and order "face about" [18].
6. **British**: advance at a trot with drums and fifes, lose cohesion as they chase, then fall into a double envelopment. This is a morale cascade (G), not a script.

### 4.9 The Southern war: Camden and Kings Mountain

**Camden (16 Aug 1780).** The Virginia militia on the left "immediately turned and ran" when the British "presented bayonets," and their flight spread to the North Carolina militia in the centre; the Maryland and Delaware Continentals on the right held under de Kalb until they were nearly surrounded [21]. The page does not say whether the militia fired first [21]. Behaviour: militia `line-hold` with a **bayonet-charge morale test** at about 30 to 50 m: if the militia are untried and the enemy line comes on with fixed bayonets and drums, they flee at once. Continentals hold.

**Kings Mountain (7 Oct 1780).** The ridge is about 600 yd long, the crest 60 to 120 yd wide with few trees (the NPS lesson [20] says yards; the NPS 1955 handbook and older brochures say feet; a terrain-model check puts the flat plateau at about 40 to 100 m and the bare crest line at about 20 to 40 m, so use those in the engine: see `battles/kings-mountain.md`, "For the engine" and disputed row 14), while the steep slopes have large trees and boulders that gave cover; the Patriots were mostly frontier militia with long rifles (about a minute to load), and the Loyalists (about 800 militia and 100 provincials, after 200 foragers were away) had trained in linear tactics and bayonets, some with whittled butcher knives on their muskets; no artillery and no cavalry were present [20]. The Patriots "went in resolved to die," surrounded the ridge and hit it from all sides "to reduce the ground held by the Tories"; the Loyalists fired downhill, "somewhat inaccurate"; Ferguson defended with bayonet charges down the slope by the provincials and best militia; "the battle lasted one hour and five minutes" [20]. Ferguson prepared no breastworks [20].

**Behaviour notes.** Attackers: `skirmish` uphill, tree to tree, from all sides, firing from cover at the crest line; when a bayonet charge comes down, fall back, reload and return (the charge takes out whoever is caught, and the other sides then fire into the charging party). Defenders: `line-hold` on the crest, volleys downhill (aim high: reduce accuracy; G), with a **counter-charge** (`charge-bayonet`, proposed) by the provincials and best militia down the slope, then retreat up; in 65 minutes the ground shrinks. The two sides are both American (Patriot and Loyalist militia, plus provincials); do not caricature either [20].

### 4.10 Siege works and the assault on the redoubts (Yorktown, Sep to Oct 1781)

**What the sources give.** Allied troops arrived on 28 Sep and began digging parallel trenches with French engineers' help; by 9 Oct the lines were within musket range and the French and Americans opened a barrage that continued almost non-stop for about a week; the second parallel was dug 400 yd closer on 11 and 12 Oct; Redoubts 9 and 10 blocked the second parallel and had to be taken by force on the moonless night of 14 Oct, after heavy artillery fire and a diversion at 6:30 pm; troops went in with bayonets fixed and muskets unloaded, Hamilton's about 400 light infantry at Redoubt 10, with Laurens's party cutting off the rear; they cut through the abatis with axes, a sentry fired, and they went over the parapet in close fighting; the French took Redoubt 9 "after a fierce firefight"; the American assault lost 34 men [25]. The American battery had 14 guns (three 24-pdrs, three 18-pdrs, two 8 in howitzers, six mortars); 244 British pieces were surrendered [25][32].

**Behaviour notes.** Siege fatigue parties dig by night under covering fire: `scripted` crews with spades and the engineers' marker line; a British sentry challenges and fires; defenders in the redoubts `guard` and wake on the first shot. Assault: **silent approach with unloaded muskets** (the player is not allowed to fire until inside, a rule that the mission can enforce through the reload state machine: weapons start empty), a pause at the abatis (an axe action), a short, brutal action over the parapet. After the redoubt falls, the British guns reply for the rest of the night.

### 4.11 Hessians and the Trenton street fight

ABT: Rall ignored von Donop's order to fortify Trenton; the Hessians were exhausted by weeks of harassment; the American attack came in two columns (Greene from the north, Sullivan from the west to cut off retreat) through sleet after a night crossing; the running fight "through Trenton" was "decidedly one-sided"; Rall boasted of meeting the attack with the bayonet; about 800 of about 1,500 were taken [22]. Behaviour: Hessian regiments `line-advance` into the street to form up, are hit by the American columns and guns and cannot form a stable line, and `retreat` to surrender; their commander tries a bayonet counter-attack and is shot (G beyond [22]). Wet weather (sleet) raises the misfire rate for both sides (section 6).

## 5. Smoke, sound and sight

This section is thin on measured data. The sources agree on what smoke did (it hid the field) and give almost no figures, so the numbers below are design values (G) built on the sourced facts. They are tuned so that a small fight stays readable on the Low preset and a volley battle becomes blind and loud.

### 5.1 What the sources say

- **Smoke covered the field.** ABT: muskets and cannon "produced a large amount of white smoke that would engulf the entire battlefield," which is why clear weather and daylight mattered [26]. At **Germantown** (4 Oct 1777) smoke combined with fog made friend and foe hard to tell apart, Americans fired on Americans and the attack stalled [26]. North Carolina's education pages say that after several volleys smoke begins to obscure the view, and that it irritated the eyes and made breathing hard (search summaries [41]).
- **What the smoke is.** The condensed smoke of black powder is mostly potassium salts, and more than half the powder's mass ends up as solid, not gas: one older study reports 55.9 percent solid products (search summaries [S]). So a 160-grain charge (10.4 g) leaves about 6 g of solid smoke (CALC), and a 400-man battalion volley puts about 2.3 kg of solid into the air in a few seconds (CALC), before the cannon.
- **Weather and visibility.** Brooklyn, 29 to 30 Aug 1776: by phase, a northeast gale and rain until about 23:00, calm after, and fog only from about 04:30, which "lifted within minutes after the last boats left" [26]; fog and smoke together at Germantown [26].
- **Noise.** Speed of sound about 330 m/s at 20 C [1]. NPS requires hearing protection for demonstrators [5]. Men were "deafened" and rushed their loading in the confusion (a commercial blog, unsourced [S]); treat this as plausible, not cited.
- **Distance heard.** The Brandywine cannonade of 11 Sep 1777 was heard in Philadelphia about 25 miles away; Elbridge Gerry wrote "A Cannonade, which We distinctly heard at this place" (Pennsylvania marker and Gerry letter, via search summaries [38]). At Bunker Hill, John Quincy Adams later recalled hearing the cannon and seeing Charlestown burn from Braintree (an editorial note on the Founders Online page of Abigail Adams's letter of 18 June 1775, search summary only [37]). No source opened gives a distance for musketry.
- **Pan flash.** A flash in the pan is a visible burst at the lock with no shot; the NPS procedure is to hold the aim and count to ten, because a hangfire may still go off [5].

### 5.2 VFX and audio values (G)

| Effect | Value | Why |
|---|---|---|
| **Per-shot muzzle puff** | Starts at the muzzle, radius about 1.5 m at 1 s, about 3 m at 4 s, white to grey, lifetime 20 to 40 s in a 1 to 2 m/s wind, 60 to 90 s in still, damp air | Tuned to the sourced fact that smoke persists and accumulates [26][41] |
| **Pan flash** | A 0.3 m bright puff at the lock at the instant of the pan going off; 0.05 to 0.1 s before the main shot | Real ignition order; the pause is the hangfire cue [5] |
| **Smoke bank** | Each volley adds density to a volume in front of the line, drifting with the wind; after 3 volleys from a 200-man line, visibility along the line drops to 30 to 50 m and stays low about 20 to 40 s; after a battalion volley battle, the bank is 3 to 6 m high | Gives the Germantown and Monongahela feel (shots at unseen targets) [26][28] |
| **Visibility curve** (clear day) | 0 to 1 volley: 500 m+; after 2: 150 m; after 4: 60 m; after 6 or more: 30 m, recovering to 150 m after 40 s without fire | G, simple and tunable |
| **Wind** | Blows smoke across the field. A line firing **into the wind** is blinded by its own smoke; one firing **with** the wind sees clear | G; matches the reason the sources give for choosing clear days [26] |
| **Rain** | Rain beats down smoke, shortens its life to 10 to 15 s, and darkens the scene; it also raises the misfire rate (section 6) | G fitted to [26] |
| **Fog** | A pre-dawn or dawn fog (the last stage of the Brooklyn crossing, Lexington dawn) holds smoke in a layer and masks distance [26] | |
| **Night flash** | Muzzle flash lights faces and smoke within 20 m; at Redoubt 10 (moonless) there is none, because the muskets are unloaded [25] | |
| **Cannon** | Larger, darker puff (radius 3 m at 1 s), a 6 to 8 m high bank, a flash at the muzzle and a ground-shaking thump | |
| **Speed of sound** | 343 m/s: a shot at 343 m is heard 1 s after the flash and puff | Physics (the Graz article uses 330 m/s [1]) |
| **Supersonic crack** | A musket ball leaves at over 400 m/s and slows about 2.5 m/s each metre early on [1], so it falls below 330 m/s after about 50 m (CALC): shots from under about 50 m give a crack before the report; beyond that, a whiz | Gives `projectile.nearMiss` its sound (ADR 0005 s6) |
| **Audibility** | Musket volley: about 4 km on a calm day (G, no source); cannon: 20 km or more (heard in Philadelphia at about 25 miles [38]). Heard as a rumble, not as shots, beyond 2 km | Used for ambient battle sound in Valley Forge and Boston missions |
| **Ear ringing** | Within 15 m of a cannon firing or in a close volley battle, duck high frequencies for 1 to 2 s and tint the mix | G, short and mild so it is not a fatigue effect |
| **Drum signals** | In a smoke bank, orders by voice are lost; drums carry. The "General" ends all firing [2][4] | A hook for `line-hold` to stop fire on a drum, not a voice |

### 5.3 Grading and mission hooks

- **Fire discipline.** The drill tells men to stand fast and not fire until the word; the 1779 officer repeats "As you were" to teach it [3]. Mission graders can reward holding fire until the signal (Lexington Green, North Bridge, Cowpens) and penalise firing at unseen targets in smoke for no gain (G).
- **Friendly fire.** The Germantown example is a legitimate fail or grade condition in a fog-and-smoke mission (Bemis Heights) [26].
- **Smoke as cover.** A player can use a smoke bank as cover when the wind is right (a stealth-ish approach at Kings Mountain or Redoubt approaches without fire) (G).

## 6. Game numbers (for the engine lead)

All distances here are in **metres** (1 yd = 0.914 m). "Sourced range" is what the opened sources give; "Recommended" is my suggestion for `src/gameplay/` data, ready to tune. Nothing here changes ADR 0005 or ADR 0002; where I differ from ADR 0005 s11 I say so. Tags as in the header.

### 6.1 Master table

| # | Parameter | Recommended (Standard) | Sourced range | Basis and tag |
|---|---|---|---|---|
| **Reload** | | | | |
| 1 | Player musket, full reload | **12.0 s** (Story 10.2, Veteran 14.4 via ADR x0.85 / x1.2) | 15 to 20 s a shot for trained men [9]; about 12 s at the quick end (5 a minute for a "clever marksman" [15]) | Real 15.0 s scaled x0.8 for game pace; step split in 2.2 (G) |
| 2 | NPC British regular, volley cycle | 15 s | 15 to 20 s [9]; 2 to 3 a minute [6][15] | Drill rate; use for the rolling-volley stagger |
| 3 | NPC Continental after Steuben | 16 s | Same drill [3] | G |
| 4 | NPC militia or minute man | 20 s; 25 s if loading from a horn | 1 to 2 a minute (G) | G, 2.3 |
| 5 | Player rifle | **32 s** | About 60 s [20]; 60 to 120 s [9] | Game-paced, about x0.5; steps in 2.4 (G) |
| 6 | NPC rifleman | 45 s | 60 s [20] | G |
| 7 | Pistol or carbine | Pistol 25 s, carbine 15 s | Not found | G |
| 8 | Fix or unfix bayonet; charge bayonets | 2.5 s; 1.5 s | 3 motions, 2 motions [2][4] | G (seconds) |
| 9 | 6-pdr crew, ball / canister | 25 s / 17 s | 2 to 3, up to 4 a minute [31][35] | 3.3 (G) |
| 10 | 3-pdr crew; howitzer; mortar | 20 s / 14 s canister; 40 s; 60 s | Not found | G |
| **Misfire (per shot)** | | | | |
| 11 | Dry, trained regular, clean piece | **5 percent** (Story 2, Veteran 8, matching ADR 0005 s11) | About 15 percent in the 1834 British trials (S, secondary [40]); 10 to 15 percent in an unsourced page [S]; 20 to 40 in another unsourced page [S] | The only test figure is 19th century. I recommend keeping ADR's 5 percent as the Standard for drilled soldiers because the 1834 sample included worn flints and hard use (G) |
| 12 | Dry, militia | 8 percent | Same | G, 1.5x: less drill, own flints |
| 13 | Dry, rifle | 5 percent | Same | G |
| 14 | Pistol | 8 percent | Same | G |
| 15 | Fouling | +1 percent per shot after the tenth without cleaning, cap +8; a 4 s "pick the vent" action resets it | NPS names fouling and a blocked vent as a primary cause [5] | G |
| 16 | Flint wear | After 30 shots, +10 percent until the flint is changed (a 20 s action) | 10 to 25 shots (S), 50 to 60 shots (S); a change takes about a minute in the field (S) | G; a picked figure inside a wide range |
| 17 | Weather multipliers | Light rain x2; heavy rain x3 (ADR 0005 s11); sleet or snow x2.5; fog or heavy dew x1.5; wind x1.2; cap total at 50 percent | "Even a mild rain could dampen the priming" (S); ABT says wet powder made weapons "unusable" [26]; Oriskany rain paused the fight [27] | G, aligned with the ADR x3 |
| 18 | Covered lock (player action) | Halves the weather multiplier | A reenactor practice (G) | G |
| 19 | Misfire types | 55 percent flash in the pan, 35 percent failure to spark, 10 percent hangfire | NPS names flash in the pan and failure to spark; hangfire is in the glossary [5] | G split |
| 20 | Soaked cartridges | River or sea crossing deeper than the box: all cartridges in the box are duds until replaced | Lexington: men waded knee-deep and drew ammunition after [UC 3.5] | G |
| **Accuracy and hits** | | | | |
| 21 | Muzzle speed and drag | 400 m/s, falling to 285 m/s at 100 m (2.5 m/s lost per metre over the first 24 m, then slower); time of flight about 0.27 s at 100 m. If a constant speed is simpler, 320 m/s as in ADR 0005 is acceptable | 392 to 543 m/s measured at the muzzle [1]; 320 uncited [1]; 305 for a replica with a light charge [10] | MT [1]; the drop from this flight time is about 0.36 m at 100 m (CALC), near Harrington's 18 in (0.46 m) [10] |
| 22 | Aim cone, 1 sigma, isotropic | **Trained NPC smoothbore 8 mrad; NPC militia 12 mrad; NPC rifleman 3 mrad; player aimed standing 6 mrad (Veteran x1.3, Story x0.6, per ADR AI accuracy x0.6 / 1.0 / 1.3)**; braced or kneeling x0.75; resting on a wall or rail x0.6; moving x2; firing in a smoke bank x1.5 | Historical model fitted to [1] and Thierbach's trials: vertical error about 14 to 17 mrad on a wide target | CALC from Thierbach 60/40/25/20 percent [1]; G for the split and the militia and rifle values |
| 23 | Single-man hit chance, 8 mrad (trained NPC), 0.5 m wide by 1.7 m tall | 15 m 96; 25 m 79; 50 m 45; 75 m 27; 100 m 17; 150 m 9; 200 m 5 percent | Graz rested smoothbores: about half of shots on a 30 cm wide strip at 100 m; field values lower [1] | CALC |
| 24 | Single-man hit chance, 12 mrad (militia) | 15 m 84; 25 m 59; 50 m 27; 75 m 14; 100 m 9; 150 m 4 percent | Same | CALC |
| 25 | Single-man hit chance, 6 mrad (player, Standard) | 25 m 90; 50 m 59; 75 m 40; 100 m 27; 150 m 14 percent | | CALC |
| 26 | Single-man hit chance, 3 mrad (rifle) | 50 m 90; 75 m 73; 100 m 59; 150 m 40; 200 m 27 percent | Rifle "accurate" to 200 yd, effective 400 [8]; accurate 250 [9] | CALC; G for the sigma |
| 27 | Volley fraction on a solid line, per ball (for off-screen battles) | Trained: 50 m 87; 75 m 69; 100 m 55; 150 m 39; 200 m 30 percent. Militia: 71; 52; 41; 28; 21 percent | 60, 40, 25, 20 percent at 75, 150, 225, 300 m [1]; about 69 and 47 percent at 75 and 150 m (Scharnhorst, S [39]) | CALC fitted to both |
| 28 | Hit to casualty | **25 percent of NPC hits are fatal; 75 percent wound or incapacitate** | Battle Road: 73 killed of 273 (27 percent) [LC]; Bunker Hill: 226 killed of 1,054 (21 percent) [24] | CALC; two data points |
| 29 | Damage multiplier by range | 1.0 up to 10 m; 0.86 at 25; 0.68 at 50; 0.53 at 75; 0.42 at 100; 0.26 at 150; 0.16 at 200 | Wound cavity fell 58 percent from 9 m to 100 m [1] | CALC, exponential fit (extended past 100 m by G) |
| **Range and AI** | | | | |
| 30 | AI opens fire: line | **75 m** | 80 to 100 yd (73 to 91 m) [20]; 50 to 100 yd [6] | Sourced |
| 31 | AI opens fire: militia or minute man from cover | 55 m | 40 to 80 yd (G); Cowpens militia 50 yd (46 m) [18] | G |
| 32 | AI opens fire: riflemen | 120 m | Rifle accurate 200 yd (183 m) [8] | G; at Cowpens skirmishers fired at 60 to 80 yd (55 to 73 m) [19] |
| 33 | AI never fires beyond | Musket 180 m (200 yd); rifle 300 m; pistol 15 m | "Hopeless" at 200 yd (Hanger) [11]; musket shot 240 to 300 yd in the field-fortification books [11] | G |
| 34 | Continental or militia reserve fire | Hold until 28 to 45 m for a "deadly volley" | Howard 30 yd (27 m), Anderson 10 to 15 yd [19] | Sourced |
| 35 | Cannon: ball / canister / grape | Ball 300 to 900 m; canister 60 to 200 m; grape 150 to 450 m; howitzer shell to 1,200 m; mortar to 1,000 m | Iron 6-pdr about 1,500 yd, bronze about 1,200 yd [31]; canister "two or three hundred yards" [31][33]; grape and case kill zone up to 600 yd [31][33]; howitzer effective 750 yd; mortar 1,400 max [32] | Recommended ranges are the sourced values trimmed to what the player can see and hear |
| **Movement and melee** | | | | |
| 36 | March, quick step, charge | Slow step 0.76 m/s; quick step 1.2 m/s; charge up to 1.8 m/s in the last 20 m | Steuben: ordinary step 75 a minute, quick step 120, two feet each [3] | CALC from Steuben; charge speed G |
| 37 | Bayonet reach and moves | 2 m reach; thrust 0.8 s, recovery 1.2 s; butt stroke as an alternate | Musket 58 to 62 in plus 15 to 17 in bayonet [8][7] | G |
| 38 | Untried militia vs a bayonet charge | Break at 30 to 50 m if the charge is closed up and drums are beating | Camden militia "immediately turned and ran" [21] | G fitted to [21] |
| 39 | Morale break | Regulars and Steuben-drilled Continentals at 35 to 40 percent unit losses; militia at 15 to 25 percent; officer loss adds 10 points | British lost about 35 percent at Bunker Hill and attacked a third time [24] | CALC from [24]; others G |
| **Ammunition** | | | | |
| 40 | Rounds carried | British on 19 April 36; campaign 60; Continental 40; militia 20 (box block 17 to 19) | 36 issued on 19 April [UC 3.5]; about 60 on campaign [15]; 20 by law [12]; 17 to 19 block [UC 1.2]; Continental 40 (S, encyclopedia) | |
| **Smoke and sound** | | | | |
| 41 | Visibility and bank | See 5.2 | ABT [26]; no numbers | G |
| 42 | Speed of sound; audibility | 343 m/s; musket 4 km, cannon 20 km | 330 m/s [1]; Brandywine about 25 miles [38] | Physics; S |

### 6.2 Notes for the engine lead

1. **Reload scaling.** If the player's reload is 12 s and a mission wants fast play, shorten the **Make ready** and **Aim** states first, never the pour and ram states: those are what make the drill recognisable.
2. **Hit chance is not damage.** A hit is a hit; fatality uses row 28; row 29 scales damage by range. A ball that reaches 150 m is still dangerous at 26 percent of its close-range damage.
3. **ADR 0005 s11 values.** The dry misfire (2, 5 and 8 percent) and rain x3 stay; I add the multiplier table in row 17 and the militia 1.5x in row 12. Reload x0.85 / 1.0 / 1.2 stays.
4. **AI hit rolls.** Use the cone sigma in row 22 and roll an actual ball, not a hit chance, so a missed volley still kills the man behind the target (a real feature of a line, and what the period trials measured [1]).
5. **Test.** A unit test can check that the trained-NPC cone in row 22 produces within 3 points of the table in row 23 on 10,000 simulated shots; the same for rows 24 to 26.
6. **Debug panel.** Expose the smoke bank density and the visibility value, the misfire multiplier and its components, and the flint-wear counter.

## 7. Where each weapon and tactic appears in the draft mission list

The mission list is a draft (R-13 is still open), so this table keys on the draft mission ids in `campaign-outline.md` and only says what weapons and tactics each one needs. If R-13 swaps a mission, move its row with it.

| Draft mission | Player weapon and reload state | What the engine must do | NPC behaviours to use | Hazards and misfire setting | Doc section |
|---|---|---|---|---|---|
| `a1-the-walk` (Lenape, 1737) | None. No weapons gameplay | Nothing; no fight | None | None | 1.6; `native-nations.md` s2.7 |
| `a1-below-deck`, `a1-road-south` | None, or a hunting gun on the road for a short beat (G) | Optional single-shot fowler | `idle`, `crowd` | Damp on the ship (cartridges in wet hold) | 1.1 |
| `a2-great-meadows` | Virginia Regiment musket (Bess pattern); cartridges kept under the coat | Wet-weather misfire (x3 or x2.5 rain); a **covered lock** action; held-fire order at the Glen | `guard`, `line-hold` (French at the Glen), `skirmish` (Half King's scouts) | Heavy rain at the Meadows; flints and powder as a resource | 2.5, 4.4, 6 (rows 17, 18) |
| `a2-monongahela` | Provincial's musket, tree cover | Smoke bank that hides the enemy (5.2); unseen-target fire; the narrow road | British `line-hold` crowded; provincials and Native fighters `skirmish` (named nations); French `line-advance` | Dry, hot July day (G); no rain misfire | 4.4, 5 |
| `a2-edge-hill` (Bushy Run) | Packhorse driver; picks up a musket in the fight | Two-day structure; thirst; the feigned retreat | `line-hold`, `retreat`, `ambush-from-cover` | Heat; no rain | 4.5 |
| `a3-*` (Boston) | A hand weapon at most; no firearms play. King Street volley is witnessed, not fired | One volley as a scripted beat (the soldiers' platoon); rain not relevant | `line-hold` (the guard at King Street), `crowd`, `panic` | None | 4.1 (volley rhythm only) |
| `a4-midnight-ride` | No musket; a pistol on Revere's saddle (G), unused | Alarm guns and gunshots at a distance only (hearing range, 5.2) | `ride`, `stop-travellers` | None | 5.2 |
| `a4-lexington-green` | Militia musket (the player may drop it; Parker orders the militia to disperse [LC]) | The "do not fire" order; the first shot is unattributed; a scattered fire, then volleys; **smoke at dawn** | British `line-hold` and `line-advance` in open order; militia `skirmish` (flee) | Dry dawn; the key fact is who fires first | 4.1, 4.2, 5 |
| `a4-north-bridge` | Acton minute man: musket and cartridge box (17 to 19 rounds); then a private of the 23rd (segment) | Column of two, volley at the bridge; leap-frog skirmish on the road; fatigue ladder for the British segment | Militia `line-advance` then `skirmish`; British `column-march` with van, flankers, rear guard, then `retreat` | Dry; ammunition drops with the afternoon | 2.3, 4.2, 4.3 |
| `a4-breeds-hill` | Militia musket with a count of rounds | **Powder runs out**; three assaults; hold-fire trigger distance | Defenders `line-hold` behind works; British `line-advance` by wings; naval and Charlestown fire as background | Dry, clear, warm and humid afternoon, about 80 F with a southwest wind (Ludlum via the Blue Hill Observatory; "the hottest day" is a later tradition), so no heat mechanic and no misfire change; ammunition is the limit; the Americans had "very few Bayonets" (Prescott), so the player's musket has none | 4.6, 6 (rows 30, 40) |
| `a4-night-crossing` | Boatman: no weapon, or a pistol | Sound carries over water (audibility 5.2); fog only in the last phase | `crowd`, `scripted` | By phase (Johnston 1878): rain and a northeast gale from about 21:00 to 23:00, calm and clear after, fog only from about 04:30, after more than half the army had crossed; no heard British works at the ferry (they were about 2 km off) | 5.1 |
| `a5-trenton` | Continental musket in sleet; Hessian musket in the segment | **Wet powder and cold**: x2.5 misfire, +20 percent reload; bayonet use is plausible | Americans `line-advance` in two columns; Hessians `line-advance` into the street, then `retreat` (or counter-bayonet) | Sleet; cartridge boxes wet after a river crossing | 4.11, 2.5 |
| `a5-oriskany` | Militia musket; reload under attack, buddy pairing | Ambush trigger; scatter into small fights; **storm pause**; a circle on the high ground | `ambush-from-cover`, `skirmish`, Oneida scout (own nation); withdrawal as a decision | Thunderstorm mid-fight; x3 for the rain period | 4.5, 2.5 |
| `a5-bemis-heights` | **Rifle** (about 32 s reload in the game); shoot officers at range | One careful shot at the start, slow follow-ups, no bayonet, **fouling** (rifle fouled-free in damp is an optional objective); a Brunswick segment with a musket | British `line-advance` in columns on the road; Americans `skirmish` and `line-hold` | Damp October day; fog and smoke (friendly fire at Germantown is the model) | 1.1, 2.4, 5.1 |
| `a5-valley-forge` | Drill ground. **Teach the reload state machine here** (full 15 motions, slowed) | A drill minigame: command, hold, volley by platoon; the model company of 100 (S) | `line-hold` in two ranks, platoon fire, quick step 120 a minute, charge bayonet | Winter cold only | 2.1, 4.7 |
| `a5-monmouth` | Water carrier at the guns; optional musket pick-up | **Heat** drain; a gun crew loop (sponge, load, ram, fire) | Gun crews, `line-hold` with Steuben-drilled Continentals standing to the British charge, artillery covering both flanks | About 96 F (ABT, Continental Line; others say near or over 100, see 2.5 Heat); stamina, not misfire | 3.3, 4.7 |
| `a6-camden` | Virginia militiaman or Maryland Continental | **Bayonet-charge morale test**: militia break at 30 to 50 m; Continentals hold; the pass condition is to rally, not to win | British `line-advance` with bayonets and drums; militia `flee` | Dawn, dust and smoke (the ABT page gives no weather; G) | 4.9, 6 (row 38) |
| `a6-kings-mountain` | Overmountain long rifle (or a Loyalist musket in the choice) | Rifle loop, uphill tree-to-tree, bayonet charge from above and the fall-back reaction; fire downhill is inaccurate | Patriots `skirmish` from all sides; Loyalists `line-hold` and `charge-bayonet` | Rain on the night approach (the army rode all night in the rain [20]), dry by the fight (G) | 4.9 |
| `a6-cowpens` | Militia musket: **two volleys at 50 yd, then withdraw** | Hold fire until the order; Pickens's line; the misheard order beat | Skirmishers, militia, Continentals, cavalry (the plan in 4.8, with the debate flagged) | Cold January dawn | 4.8, 6 (rows 30, 34) |
| `a6-redoubts` | **Unloaded musket, bayonet fixed**; cannot load or fire until inside (a rule for the mission) | Silent approach, abatis cutting, one challenge shot, close fight over the parapet | `scripted` fatigue and siege crews; `guard` in the redoubt; French and American `line-advance` | Moonless night (no muzzle flash by the player's side) | 4.10 |
| `a6-evacuation` | A musket carried, not fired; salutes | A formal salute of guns (the British ships leave) | `column-march` in a parade | None | 3.3 |

## Uncertain / disputed

1. **Bess dimensions.** Overall length 62.5 in (ABT glossary), 64 in (NPS Minute Man page, [UC 3]) and 58 in (NPS lesson [7]); weight 10.5 lb versus 12 lb; barrel 42 or 46 in (S). I used the glossary as central.
2. **Ball and charge.** A .69 in ball computes to about 492 grains; a source calls it 476 grains and a comment corrects the ounce to 437.5 grains. Charge: 100 to 165 grains in the search summaries; the Graz tests used about one third of ball weight (about 160 grains for this ball).
3. **Charleville powder charge and barrel** not found. Model 1763 vs 1766 weight differences are S.
4. **Fowler specs** are G throughout; no opened source gives them.
5. **Misfire rate.** No Revolution-era measurement; the 1834 trials are secondary; the unsourced pages disagree (10 to 15 vs 20 to 40 percent dry). My range of 3 to 15 percent dry is a judgement.
6. **Flint life.** 10 to 25 shots (one page) vs 50 to 60 (another), both S.
7. **Thierbach's date.** The text says 1866 and the note says 1886 [1]; target description also differs by source (a 30 m wide 7 ft tall target in Thierbach, a 6 ft by 100 ft target in Scharnhorst).
8. **Scharnhorst's figures** are from search summaries of a book I did not open (138 of 200 at 100 paces, 95 of 200 at 200 paces) [39].
9. **1811 London test** (53, 30, 23 percent) circulates online; I could not trace a primary source and did not use it.
10. **Rate of fire.** 3 to 4 a minute (ABT) vs 2 to 3 (NPS Brown Bess, americanrevolution.org) vs "at least four" for a drilled company (CW, S) vs Washington reportedly wanting 15 rounds in 3.75 minutes (a reader comment, S).
11. **Cowpens plan.** NPS gives three lines at about 150 yd intervals; the JAR reading questions three lines and gives skirmishers 60 to 80 yd forward, militia on the flanks, and a retire of 50 paces (Morgan) or 100 yd (Howard). I build the traditional plan and flag it.
12. **Oriskany details.** Pairing and 45-minute circles are in popular sources only; NPS says Herkimer gathered the men into a defensive circle during the storm.
13. **Monongahela numbers.** ABT says 2,100 British engaged against 900; Preston's Q&A says 976 of 1,469 crossed became casualties; the ABT page's own totals are inconsistent.
14. **Bunker Hill casualties.** The ABT page gives 226 killed and 828 wounded in one place and 282 dead and about 800 wounded in another.
15. **Artillery crews.** Two gunners and six soldiers (period guidance via americanrevolution.org), about ten (TWZ), 14 or 15 for a full 6-pdr crew (S); rates 2 to 4 a minute.
16. **Street firing** is described only in an old encyclopedia; the 1764 text I read has no such drill.
17. **Hit-to-fatality 25 percent** uses two data points (Battle Road and Bunker Hill) that count different things.
18. **Hesse-Hanau and Ansbach Jäger** units in America: not confirmed in an opened source; the museum page says Brunswick Jaeger, with the Hesse Freicorps (S).
19. **Whether Virginia Regiment men in 1754 carried Bess muskets** from British stores: no source opened.

## Corrections to earlier docs

These are for the Lead Architect to authorize; I edited no other file.
1. **ADR 0005 s6 (musket speed).** "About 320 m/s" comes from an uncited line in Hughes's *Firepower*; measured muzzle speeds for genuine flintlock muskets were 451 to 494 m/s with about 285 m/s at 100 m [1]. Keep 320 as an average or switch to 400 falling to 285. The 0.3 s flight time at 100 m is right either way (0.27 s).
2. **ADR 0005 s11 (misfire).** 2 / 5 / 8 percent dry is at or below the only test figure (about 15 percent, 1834, secondary [40]). Defensible as game values; the historical record is weather and flint dependent. See section 6 rows 11 to 20.
3. **ADR 0005 s6 (hit zones)** says an NPC "within 60 m carries sensor colliders." With the hit tables in section 6, most NPC volley shots at over 60 m will miss any single body anyway; the rays still need to reach the target group.
4. **`uniforms-and-clothing.md` s3.5** gives the Brown Bess as 64 in and 12 lb, bayonet 17 in, sourced to the NPS Minute Man page. The ABT glossary gives 62.5 in overall and about 10.5 lb for the Long Land and 58.5 in for the Short Land; the NPS lesson gives 58 in and 12 lb. Add "10.5 to 12 lb depending on source" to avoid a precise claim.
5. **`campaign-outline.md` M22 (Cowpens)** says "fire two volleys ... hold fire until fifty yards." That matches NPS [18]; the JAR reading [19] says the skirmishers fired once and many militia fought from trees. A History Note should say the sources differ.
6. **`campaign-outline.md` M17 (Bemis Heights, rifleman)**: the mission needs the 32 s rifle reload (section 6) or the player will feel punished; the outline's optional "rifle fouled-free in the damp" fits 1.4.
7. **`campaign-outline.md` M23 (Redoubt 10)**: the "unloaded-bayonet order" is sourced [25] and should be a hard rule (the weapon starts empty and cannot load until inside).
8. **`french-and-indian-war.md` s8** says the sources describe the Bushy Run feigned retreat differently; I could not add a better source. The ABT Bushy Run page returned 404 from my fetch tool; this stays a check item.
9. **Registry names.** Four behaviours are proposed in section 4 that are not in ADR 0005 s11: `volley-by-subdivision`, `charge-bayonet`, `open-order-advance`, `ambush-from-cover`.

## Gaps and next steps

1. **Artillery.** No drill manual read (Muller, Smith, Lochee, Simes); crews, rates and canister ranges are secondary. Next: Muller's *Treatise of Artillery* (Wellcome Collection scan), Knox papers, Yorktown NPS pages.
2. **Misfire evidence.** The Woolwich 1834 report itself; Hutton's 1783 to 1791 experiments (Baker, *Journal of the Arms and Armour Society*, 1985); any Board of Ordnance arms-inspection returns.
3. **Fowler, trade gun, Charleville charge.** Museum catalogue pages (Smithsonian and Colonial Williamsburg object pages returned 403 from my fetch tool).
4. **Native weapons and tactics.** Nation-run sources and the Part 4 sources-only plan in `native-nations.md` before any Native NPC set is built.
5. **Steuben text.** I read only the 1786 printing of Part I and not the 1779 original; the NPS manual cites it. The pace, firing and charge text matched in the NPS manual.
6. **The 1764 manual's platoon exercise** (the actual platoon-fire rhythm) is only partly in the text I read (it says "go through the Manual and Platoon Exercises"). A full platoon exercise needs Bland, Cuthbertson or the Hessian regulations.
7. **Smoke and sound.** No measured visibility or persistence; no audibility figure for musketry. A reenactor or NPS ranger interview would settle it.
8. **Battle docs.** No battle research docs exist yet for Bunker Hill, Trenton, Oriskany, Bemis Heights, Monmouth, Camden, Kings Mountain, Cowpens and Yorktown; section 4 uses the pages listed in the Sources and should be re-checked when those docs are written.
9. **Bayonet fighting data** for this war is a gap; the one source on melee frequency is a blog.
10. **Fouling and rate over a long fight.** No test; my "after ten shots" is G.
11. **A test I could not run.** I did not test the hit model in code beyond the scratchpad calculation; the engine lead should unit-test it (section 6.2 note 5).

## Sources

"V" means I opened the page, PDF or scan text and read it; "fetched" means the fetch tool returned a summary of the page; "S" means a search result named it and I did not open it. Archive.org text was read from OCR. Internal docs are cited by tag in the header.

1. Peter Krenn, Paul Kalaus and Bert Hall, "Material Culture and Military History: Test-Firing Early Modern Small Arms," *Material Culture Review* 42 (Fall 1995), 101 to 109: https://journals.lib.unb.ca/index.php/MCR/article/download/17669/18944 . V (PDF, text extracted).
2. *The Manual Exercise, as ordered by His Majesty in the year 1764, together with plans and explanations of the method generally practised at reviews and field days* (Philadelphia: Humphreys, Bell and Aitken, 1776), NLM copy: https://archive.org/details/2167044R.nlm.nih.gov . V (OCR text).
3. Baron von Steuben, *Regulations for the Order and Discipline of the Troops of the United States, Part I* (1786 printing, NLM copy): https://archive.org/details/2575060R.nlm.nih.gov . V (OCR text; the 1779 first printing was not opened).
4. American Battlefield Trust, "The Manual Exercise, as Ordered by His Majesty in 1764": https://battlefields.org/learn/primary-sources/manual-exercise-ordered-his-majesty-1764 . Fetched (summary of the full text; checked against [2]).
5. National Park Service, *Manual of Instruction for the Safe Use of Reproduction Flintlock Rifles and Muskets in Interpretive Demonstrations* (2008): https://web.archive.org/web/2009/http://www.nps.gov/stri/upload/18thCMusketManual2008-02-22.pdf . V (PDF, text extracted).
6. NPS, "Soldiers stare down the barrel of the Brown Bess": https://www.nps.gov/articles/brown-bess.htm . Fetched.
7. NPS, lesson plan "The Musket and Rifle": https://www.nps.gov/teachers/classrooms/the-musket-and-rifle.htm . Fetched.
8. American Battlefield Trust, "A Glossary of Small Arms Across Three Wars": https://battlefields.org/learn/articles/glossary-small-arms-across-three-wars . Fetched.
9. American Battlefield Trust, "Small Arms of the Revolution" (video page): https://www.battlefields.org/learn/videos/small-arms-weapons-revolutionary-war . Fetched.
10. Hugh T. Harrington, "The Inaccuracy of Muskets," *Journal of the American Revolution*, 15 July 2013: https://allthingsliberty.com/2013/07/the-inaccuracy-of-muskets/ . Fetched (a replica shooter; comments included).
11. Michael Barbieri, "How Far Is Musket Shot? Farther Than You Think," *Journal of the American Revolution*, 26 Aug 2013: https://allthingsliberty.com/2013/08/how-far-is-musket-shot-farther-than-you-think/ . Fetched (Lochee, Smith, Clairac and Simes quoted by the author; Hughes, Hanger and others only in comments).
12. NPS Minute Man NHP, "The Militia and Minute Men of 1775": https://www.nps.gov/mima/learn/historyculture/the-militia-and-minute-men-of-1775.htm . Fetched.
13. NPS Minute Man NHP, "Historic Weapons Requirements": https://www.nps.gov/mima/getinvolved/supportyourpark/historic-weapons-requirements.htm . Fetched.
14. Jim Hollister (NPS), "The Embattled British Column": https://www.nps.gov/articles/000/the-embattled-british-column-survival-against-the-odds-on-the-battle-road.htm . Fetched.
15. American Revolution Institute, "The British Army at the Start of the Revolution" (americanrevolution.org): https://americanrevolution.org/britisharmy1.html . Fetched.
16. "Old Nick" (Mark Nichipor), "William Howe's Light Infantry Discipline" (blog, with citations to National Army Museum MS 6807/1571/6 and others), 13 Sep 2025: https://bravefusiliers.blogspot.com/2025/09/william-howes-light-infantry-discipline.html . Fetched (a blog; primary citations not verified by me).
17. 62nd Regiment reenactors, "British Infantry Officer Weaponry, 1768 to 1786" (cites the 1768 Royal Warrant, Gage 22 Aug 1775, Burgoyne 20 Jun 1777): https://62ndregiment.org/officer_arms.htm . Fetched.
18. NPS, "Battle of Cowpens": https://www.nps.gov/articles/000/battle-of-cowpens.htm . Fetched.
19. Conner Runyan and C. Leon Harris, "Morgan's Victory at the Cowpens: Brilliant Tactics or Fortunate Volley?" *Journal of the American Revolution*, 16 Jan 2025: https://allthingsliberty.com/2025/01/morgans-victory-at-the-cowpens-brilliant-tactics-or-fortunate-volley/ . Fetched.
20. NPS, lesson reading "Tactics in the Battle of Kings Mountain": https://www.nps.gov/common/uploads/teachers/lessonplans/Reading%20-%20Tactices%20in%20the%20Battle%20of%20Kings%20Mountain.pdf . V (PDF, text extracted).
21. American Battlefield Trust, "Camden": https://www.battlefields.org/learn/revolutionary-war/battles/camden . Fetched.
22. American Battlefield Trust, "Trenton": https://www.battlefields.org/learn/revolutionary-war/battles/trenton . Fetched.
23. American Battlefield Trust, "Saratoga": https://www.battlefields.org/learn/revolutionary-war/battles/saratoga . Fetched.
24. American Battlefield Trust, "Bunker Hill": https://www.battlefields.org/learn/revolutionary-war/battles/bunker-hill . Fetched.
25. American Battlefield Trust, "Yorktown": https://www.battlefields.org/learn/revolutionary-war/battles/yorktown . Fetched.
26. American Battlefield Trust, "The Effects of Weather on 18th Century Warfare" (6 Oct 2021): https://www.battlefields.org/learn/articles/effects-weather-18th-century-warfare . Fetched.
27. NPS Fort Stanwix, "The Battle at Oriska": https://www.nps.gov/articles/000/the-battle-at-oriska.htm . Fetched.
28. American Battlefield Trust, "Monongahela": https://www.battlefields.org/learn/french-indian-war/battles/monongahela . Fetched.
29. Oxford University Press blog, Q&A with David L. Preston on *Braddock's Defeat*: https://blog.oup.com/?p=100376 . Fetched.
30. NRA National Firearms Museum, "German/English Flintlock Jaeger Rifle": https://nramuseum.org/guns/the-galleries/road-to-american-liberty-1700-to-1780/case-6-the-french-and-indian-war/germanenglish-flintlock-jaeger-rifle.aspx . Fetched.
31. Edward St. Germain, "Artillery" (americanrevolution.org, American Revolution Institute): https://americanrevolution.org/?p=2245 . Fetched.
32. NPS Colonial NHP, "Revolutionary War Artillery": https://www.nps.gov/york/learn/historyculture/revolutionary-war-artillery.htm . Fetched.
33. Revolutionary War Journal, "Cannon Projectiles of the American Revolution": https://revolutionarywarjournal.com/cannon-projectiles/ . Fetched.
34. Andrew Outten, "Artillery in the American Revolution" (American Revolution Institute master teachers slide set, 2024; quotes Col. von Donop, 11 June 1777): https://www.americanrevolutioninstitute.org/wp-content/uploads/2024/07/Artillery-in-the-American-Revolution-Master-Teachers-2024.pdf . V (PDF, text extracted).
35. The War Zone (TWZ), "Get to Know the Brutal Artillery of the Revolutionary War": https://www.twz.com/28836/get-to-know-the-brutal-artillery-of-the-revolutionary-war . Fetched (secondary; its own sources include Wikipedia, so use only for crew and rate context).
36. Royal Welch Fusiliers (Revolutionary War) reenactment manual on rapid loading: https://rwfia.org/wp/wp-content/uploads/2024/03/Manual-at-Arms4.pdf . S (reenactor source; the search summary said loose-dropping the ball can reach five a minute and is unsafe with live loads).
37. Founders Online, Abigail Adams to John Adams, 18 June 1775 (editorial note quoting John Quincy Adams): https://founders.archives.gov/documents/Adams/04-01-02-0150 . S.
38. Explore PA History marker and HistoryNet on the Brandywine cannonade heard in Philadelphia (Elbridge Gerry letter quoted): https://explorepahistory.com/hmarker.php?markerId=1-A-CE and https://historynet.com/battle-of-brandywine/ . S.
39. Scharnhorst's 1810 Prussian musket trials, as reported in The Tactical Notebook, "The Accuracy of Prussian Muskets": https://tacticalnotebook.substack.com/p/the-accuracy-of-prussian-muskets . S (paywalled; figures from search summaries of this and German and Italian pages).
40. The 1834 British flintlock and percussion trials at Woolwich, via forum and secondary pages (for example https://civilwartalk.com/threads/misfire-rate.222197/ ). S. The original report was not found.
41. NCpedia, "Smoke obscures the battlefield": https://ncpedia.org/node/17025 . S (the page returned 403).
42. Colonial Williamsburg, musket range and tactics pages (for example https://colonialwilliamsburg.org/learn/living-history/musket-range-celebrated-5th-anniversary/ ). S.
43. NPS Saratoga, "The British Soldier in 1774": https://www.nps.gov/sama/learn/historyculture/britishsoldier.htm . Fetched.
44. David A. Norris, "Halberds and Spontoons," *Warfare History Network*: https://warfarehistorynetwork.com/article/halberds-and-spontoons/ . S.
45. Encyclopaedia Britannica 1911 article text mirror describing street-firing: https://jimclifford.ca/britannica-articles-1/a/EB.5/149981189/755.html . S.
46. Same mirror, second article: https://jimclifford.ca/britannica-articles-3/a/EB.9/191320561/383.html . S.
47. American Battlefield Trust, "Monmouth": https://www.battlefields.org/learn/revolutionary-war/battles/monmouth . Fetched.
