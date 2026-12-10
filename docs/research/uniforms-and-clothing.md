# Uniforms and clothing (c. 1754 to 1783, deepest for April 1775)

> **Status:** FIRST COMPLETE PASS. All sections filled, including Act I c. 1750 (D-06), Act III role-segment variants (D-08), the build list and museum references. Tags: V (opened source), S (standard knowledge), G (inference or general knowledge); "search only" marks claims I could not open. Gaps are listed at the end. Journal: `docs/workers/historian-mission-designer-B.md`.
> **Last updated:** 2026-12-09 (R-23: section 3.7 Royal Artillery, 5th Foot and Marines; R-25: section 3.7 D, the 5th and the Marines at Breed's Hill, and the RMG coat is a general officer's)
> **Scope:** what the people of the campaign wore, written so an artist can model from it. Priority order: (1) Massachusetts militia, minute men and male civilians in 1775; (2) British regulars at Lexington and Concord, regiment by regiment; (3) women in 1770s New England; (4) later outfits (Continental Army, hunting shirts, German auxiliaries, French 1780 to 1781, Loyalist provincials, sailors, Native allies); (5) Act I c. 1750 emigrants, Act II, and Act III role-segment variants. It ends with a per-outfit build list (ART-05, ART-07, ART-08), a myths list and museum references.

## Summary

- **Militia and minute men wore no uniform.** On 19 April 1775 they wore their own wool and linen: a loose knee-length shirt, a wool waistcoat, a frock coat or jacket (blue, grey, brown or "cloth colour"), leather or wool breeches, grey or blue knit stockings, buckled or laced shoes, and a felt hat, often uncocked. Gear was a musket, a leather cartridge box, a powder horn, a wooden bottle and sometimes a knapsack and blanket; no haversack and no tin canteen [1][5][9][10][14].
- **British regulars wore a madder (brick) red coat made to the 1768 Warrant, with regimental facings, button numbers and striped lace.** The flank companies sent to Concord went "without knapsacks," with one day's provisions in haversacks, and 36 rounds each [15][16][3].
- **A correction to my own earlier docs.** The facings list copied from Coburn into `lexington-concord.md` and `people.md` is wrong for most regiments. The 1768 table gives 4th blue, 5th green, 10th yellow, 18th blue, 23rd blue, 38th yellow, 43rd white, 47th white, 52nd buff, and the 59th red (the table entry is garbled) [17]. Use this doc's table, not Coburn's list.
- **Women in 1770s New England:** shift, stays (with gowns), two petticoats, an open-front gown with robings and stomacher or a bedgown, a check or white linen apron, a handkerchief, a lappet cap, and a red wool cloak. Current Minute Man guidance and the 1975 NPS pamphlet disagree on short gowns and mobcaps; this doc follows the more recent sources and flags the conflict [1][4][25].
- **Later outfits are kept short:** Continental Army (mixed in 1775 to 1776; blue coats by regional facing only from October 1779), hunting shirts (1775 to 1776, linen, fringed, cape), German auxiliaries (blue, white or green coats), French 1780 to 1781 (white, wool), Loyalist provincials (green, then red), sailors, and Native allies (trade-cloth base kit with nation-specific overlays that still need tribal sources) [26][27][28][33].
- **R-23 (2026-12-09), Royal Artillery, 5th and Marines:** build the gunner as a dark blue coat with scarlet collar, cuffs, short lapels and lining, yellow worsted lace and brass buttons, white waistcoat and breeches, black spatterdashes; the 5th facing is "gosling green", a pale yellowish green; the Marines wear white facings; the caveats and conflicts are in section 3.7. **R-25 (2026-12-09):** the 5th (whole battalion) and the Marines (1st Battalion) were both at Breed's Hill (3.7 D), and the RMG "pattern 1782" coat with blue facings is a Major General's, so it does not contradict white for the men (3.7 C).
- **ADR 0007 reuse plan.** Five base meshes cover the slice and most of the outline: a frock-coat man (recolored), a regimental coat with facing, lace and button masks (plus light-company and grenadier variants), an open gown with a bedgown variant, a hunting shirt, and a trade-cloth Native kit. The per-outfit build list in section 9 gives layers, materials, colors and props; sections 6 and 8 add the Act I (D-06) and Act III role-segment (D-08) variants.
- **Act I, c. 1750 (D-06):** one set of base garments with Ulster Scots-Irish, German redemptioner, convict, landing and frontier variants. No opened source describes Ulster or Palatine dress, so those markers are inference; convicts had no issued uniform in my sources and wore their own varied clothes [38][39][43].
- **Act III segments (D-08):** a free Black Bostonian petitioner and a spinning-bee participant are textures, face variants and one prop each on the man and woman meshes. A lead decision is needed on D-07 for the petitioner (section 8.1) [45][46].
- **Hex values are my approximations** from color names in the sources, not measured samples. Every garment row carries a V, S or G confidence tag.

## How to use this doc

**Confidence tags.** **V**: a source I opened states it (reference number in brackets). **S**: standard knowledge I am confident of but did not find in an opened source; re-check before art is final. **G**: general knowledge or inference, unchecked. "Search only" means I saw it in a search result and did not open it.

**Source quality.** The strongest sources are the Minute Man NHP pages and articles (NPS), the 1975 NPS pamphlet *Clothing for Ladies and Gentlemen of Higher and Lower Standing* (it quotes Concord and Lexington inventories and Boston runaway advertisements), the Royal Clothing Warrant text, and the Windsor Lace Book samples. The living-history standards (Minute Man, Fort Ticonderoga, Fort Frederick) are reenactor documents, not museum catalogues; I use them for what they state about documented garments and flag them as such. Museum object pages (Colonial Williamsburg, MoAR, Smithsonian, V&A, PMA) mostly refused my fetch tool and are "search only."

**Reading the tables.** Each garment row gives: garment, materials, colors, construction notes that affect the mesh (fit, hang, layers), hardware, variation by class and region, and confidence. "Mesh" notes say where cloth fits close (cut-away coat fronts, breeches legs, gaiters, stays) and where it hangs loose (shirt body and sleeves, great coat, women's skirts).

**Palette (my approximations; sRGB hex, mid-tone, before wear).** Named colors are in the sources; the hex values are artist's guides only.

| Name | Hex | Used for |
|---|---|---|
| madder red (brick red) | #9E3B2F | enlisted British coat [2][3] |
| mock scarlet | #B3382C | sergeants' coat [2] |
| scarlet | #C8302A | officers' coat; women's cloaks (scarlet) [2][4] |
| royal blue | #2B4A8B | royal-regiment facings; Continental coats (1779) [26][27] |
| indigo, light to dark | #6F86AA to #2E3F66 | homespun wool and linen; "blue coat" [1] |
| facing yellow | #D8B23C | 10th, 38th Foot [17] |
| facing green (gosling green) | #A3A862 | 5th Foot; "Goslin geen" in the 1768 table, a pale yellowish green, so much lighter and yellower than the earlier #5E7F3C (hex is my guide, the shade is documented by name only; section 3.7) [17] |
| artillery blue | #26407A | Royal Artillery coat: "dark blue" and dark "British Royal" blue (hex is my guide; section 3.7) [2][48][49] |
| buff | #D9C08F | 52nd facings; buff leather belting [17][2] |
| facing white | #EDE9DD | 43rd, 47th Foot facings; waistcoats [17][2] |
| black | #1E1C1A | hats, gaiters, light-infantry slings [2][21] |
| natural linen | #CBBFA3 | tow and unbleached shirts, shifts, haversacks [1][2] |
| bleached linen | #E9E5D6 | best shirts, caps, aprons, handkerchiefs [1][4] |
| blue and white check | #3D5A8C on #E9E5D6 | aprons, work shirts [1][4][21] |
| grey wool | #8B8A84 | stockings, coats, great coats [1] |
| brown homespun | #6B5239 | coats, breeches [1] |
| "cloth colour" (drab) | #8A7B62 | coats, breeches in inventories and ads [1] |
| leaf brown | #7A6A4A | hunting shirts, "a dry or fading leaf" [26] |

**Wear.** Colors fade and darken: apply a faded and patched version to the working-class and militia palette and keep British coats cleaner at the start of the day, torn and soiled by the afternoon (Coburn describes the men as wading knee-deep to shore) [16][1].

## Myths to avoid

| Myth | What the sources show | Tag |
|---|---|---|
| Everyone wore a tricorn. | Hats were cocked "on three sides" by 1775 among many civilians but were not called "tri-corne" until after the Revolution; farmers often wore hats uncocked; Boston prints show the lower class in uncocked wide-brimmed hats; knit caps were also worn [1][14]. | V |
| Minute men wore uniforms. | They wore their own clothes; some affluent companies had uniforms before the war and some companies used cockades of different colors for rank [14][5]. | V |
| Massachusetts militia wore hunting shirts on 19 April. | Hunting shirts belong to frontier riflemen who reached Cambridge in summer 1775 and to Washington's order of 24 July 1776 [14]. | V |
| Continental soldiers wore blue from 1775. | Early regiments wore mixed clothing, and blue became official on 2 October 1779 [26]. | V |
| All redcoats looked alike. | Privates wore madder red, sergeants mock scarlet, officers scarlet; facings, lace, buttons and caps differed by regiment and company [2][17][20]. | V |
| Facings: the Swett and Coburn list. | It disagrees with the 1768 table for the 4th, 5th, 10th, 43rd, 52nd and 59th (section 3) [16][17]. | V |
| British flank companies carried knapsacks at Concord. | Mackenzie: "without knapsacks," one day's provisions in haversacks [15]. | V |
| Militia carried tin canteens and haversacks. | The evidence points to wooden bottles and no haversacks [9][10]. | V |
| Everyone wore a powdered wig. | By 1770 most men, including Adams and Hancock, wore their own unpowdered hair; few Concord and Lexington inventories list wigs by 1775 [1]. | V |
| Hoop skirts and mobcaps for every woman. | Hoops were for upper-class impressions; the lappet cap is the most common cap for middling and working women in current guidance (the 1975 pamphlet says mobcap) [25][4][1]. | V |
| Printed calico for everyone. | Printed cotton was costly in New England and the Minute Man standards ask for documented prints [1][4]. | V |
| The Tea Party "Mohawk" costume was Native dress. | It was a disguise by Boston colonists; do not give Native characters a role in it [RR 23]. | V |
| Plains headdresses and "generic Indian" fringe. | Plains headdresses are unacceptable in 1750s Native impressions; build nation-specific kits [32][33]. | V |
| Hessians were all one army. | German states differed: five contingents in blue, Anhalt-Zerbst in white, Hesse-Cassel jagers in green [26]. | V |

## 1. Massachusetts militia and minute men, April 1775

**Principle.** There is no militia uniform. The park's standards cover "middling and lower sorts" who dominated the events at Concord, Lincoln and Lexington, and say clothing should use "the materials, style, fit, and construction appropriate for 1775 New England" [5]. Minute men trained more and were often better equipped (some towns bought them cartridge pouches and bayonets) but dressed the same way [12]. So one male-civilian base outfit serves militia, minute men and bystanders; the gear layer is what marks a militiaman.

### 1.1 Garments

| Garment | Materials | Colors | Construction and mesh notes | Hardware | Variation | Conf. |
|---|---|---|---|---|---|---|
| **Shirt** | Linen (white, tow, natural, checked), also wool and cotton in inventories | White or natural linen; blue-and-white check; "tow" (coarse natural) for work | Very loose body and sleeves, underarm gussets, shoulder seams fall below the shoulder, knee length, narrow buttoned cuffs, slit of about 9 inches at the neck; the shirt is the underwear; "best shirt" has a neck ruffle sewn to the shirt, not the stock [1] | Thread or linen buttons; sleeve buttons (cuff links) | Checked shirts are typical of working men in literary descriptions; a "check'd woolen shirt" appears in a 1774 runaway ad; no colored shirts under waistcoat and coat on gentlemen [1] | V [1][2] |
| **Waistcoat** ("weskit," "jacoat," "jackcoat") | Wool; "under wescoat"; some with sleeves; leather or velvet in a few inventories | White, blue, grey, black, "cloth colour" | Hip-length for young men, longer for older men; worn over shirt and under coat; all buttons fastened; sleeved waistcoats worn as an outer layer by laborers [1] | Pewter or horn buttons | Older men kept the longer pattern; the 1775 Concord and Lexington inventories list "jacoat" instead of "weskit" [1] | V [1] |
| **Coat** | Wool broadcloth or coarse wool; frock coat (collar, all buttons fastened) or workman's jacket | Blue, grey, brown, black, "cloth colour"; brown cloth coat; blue "great coats" | Frock coat cut loosely, skirts to about mid-thigh, collar worn up or down, small or no cuffs by 1775, braid trim where the cuff had been; cut-away court coats are for gentlemen only; coats were "made to be worn and patched again and again" [1] | Pewter buttons (ad); horn, brass | Farmer: homespun or purchased cloth; artisan: add leather apron; coats mended, "old" noted in ads [1] | V [1] |
| **Great coat** | Wool | Blue and grey "by far" most popular | Full length, overcape of two or three layers that folds down as a collar or buttons up over the face; military-style button cuffs on some; "one or two great coats are listed in almost every inventory" [1] | Buttons on cape and cuffs | Winter only; poorer men layered all the clothes they owned [1] | V [1] |
| **Breeches** | Wool, leather (deerskin, "leather breeches" in several inventories), linen, cotton | Blue, black, grey, white linen, buff leather, "cloth colour" | Full seat, tight legs below the knee, flap front, knee bands that button or buckle, laced back; no belt; stockings roll over the knee band; field work in loose "trowsers" or "tongs" (drawstring, front and back alike) [1] | Buttons, buckles or ties at the knee | Trousers only for field work and sailors; wool smallclothes are now required by the Minute Man standards [6]; wool was the working man's cloth [13] | V [1][6] |
| **Stockings** | Knitted wool, also cotton or silk (dress) | Grey and blue yarn for everyday; white and black silk for dress; "red stockings seem to have been rare" [6] | Pulled over the knee band; extra garters of leather or woven tape; inventories list seven to nine pairs | Garters | A gentleman's clocked stockings are decoration; no bright colors outside dandies [1][6] | V [1][6] |
| **Shoes** | Black leather, no left or right (straights), square or pointed toe; "single sole" for the poor | Black | Buckled or tied; farmers and tradesmen at work threaded laces through the tops; worn out at the heels in ads [1] | Pewter and brass buckles (lower and middle classes); "pinchbeck" and "silver plate" appear in ads [1] | Boots and "leggins" appear in inventories; moccasins are not a militia item (G) | V [1] |
| **Hat** | Felt (wool) or beaver; knit caps; woolen caps | Black most common; also white, green, buff and orange recorded; knit caps in various colors | Wide brim; cocked on three sides by 1775 for many civilians, uncocked for farmers, one or two sides pinned in places; "Monmouth" style knit caps common; silver lace on a ranking man's hat (ad) [1][14] | Cockade or ribbon where ranked; some companies used cockades of different colors to show rank [14] | Old felt hats in the ads; hat shape varies with class and age | V [1][14] |
| **Neckwear** | Linen, cotton or silk stock; neckerchief | White or black stock; check or colored neckerchief for work | A small pleated stock fastened behind; older men kept the long cravat; leather stocks are military [1] | Buckle, buttons or laces | Clergy wear white or black bands (section 2) [1] | V [1] |
| **Hair** | Natural hair queued or loose; wigs for older or richer men | Natural | By 1770 most men wore their own unpowdered hair; the Acton minute company is noted for "flouring" their hair for the march [1][12] | Ribbon or cord for the queue | Wigs rare in Concord and Lexington inventories by 1775 [1] | V [1][12] |

### 1.2 Gear (the militia layer)

| Item | What the sources say | Materials and colors | Mesh and carry | Conf. |
|---|---|---|---|---|
| **Musket or fowler** | Required "as according to law": a firelock, 20 bullets, a pound of powder, twelve flints and a cutting sword; bayonets later required for at least half of each company [12] | Wood, iron, brass; no sling color documented | Held or slung; militia pieces varied (G); for scale the British Brown Bess is 64 inches long and weighs 12 pounds, per NPS [3] (R-09: other sources give 62.5 in and about 10.5 lb for the Long Land, 58.5 in for the Short Land; use 10.5 to 12 lb depending on source) | V [12][3] |
| **Bayonet** | Some towns bought bayonets for minute companies; some men had none [12] | Iron blade, leather scabbard (G) | On a waist belt (G) | V [12]; belt G |
| **Cartridge box** | A leather bag with a wooden block drilled to hold prepared paper cartridges (NPS Militia page, per a search summary); towns bought cartouch boxes; the January 1775 Braintree requirement named a "cartouch box" (search only) [12] | Dark leather, wooden block | Worn on a shoulder strap or waist belt; the NPS standards note a box drilled for 36 or 29 rounds for British regulars, not militia [2] | V (search summary) |
| **Powder horn** | "Carried extra gunpowder for the flintlock muskets"; usually undecorated cow horn, though some were carved (ships, deer, a boat); Willard Buttrick's horn has his name on the wooden stopper, a paper label dated 15 September 1774, and an orange ribbon tied at each end; he carried it at the North Bridge [11] | Cow horn, wooden plug and stopper, ribbon or cord | Slung from the opposite shoulder from the cartridge box (G) | V [11] |
| **Shot bag** | Not documented in the sources I opened | Leather or linen (G) | Slung or on the belt (G) | G |
| **Knapsack** | Required by town and provincial orders from late 1774 and by the 1776 law; "a bag worn on the back and secured by two shoulder straps"; the park's standards require a linen knapsack in the "David Uhl style" for 2022; not certain that every man had one [7][5] | Linen (standards); homespun (G) | Two shoulder straps; held a blanket or shirts | V [7] |
| **Blanket** | Rarely in militia laws before 1775; Concord, Lexington and other towns supplied blankets to poorer men; Springfield records "a large homespun blanket"; hundreds lost at Bunker Hill; made a legal requirement in 1776 [8] | Wool, homespun; color undocumented in my sources | Rolled or carried in the knapsack (carriage method not documented in [8]) | V [8] |
| **Canteen** | Wooden bottle "made with one hoop" per legislature orders of 1758 to 1759; no loss claims for tin canteens after Lexington, Concord or Bunker Hill; the 1776 law asks for "a canteen or wooden bottle sufficient to hold one quart" [10][7] | Wood (staved), hoop | Hung on a cord or strap (not documented) | V [10] |
| **Haversack** | None in probate inventories 1761 to 1783, advertisements, supply lists or loss claims; the conclusion rests on absence of evidence [9] | n/a | Not carried | V [9] |
| **Hatchet** | A "period appropriate, though less common, sidearm for militia" [6] | Iron, wood | On a belt | V [6] |

### 1.3 Documented outfits (use as models)

| Source | Outfit |
|---|---|
| Runaway ad, William Hayward, baker, Marlboro, April 1775 (Boston Gazette, 9 May 1774): 33 years old, five feet five | "an old Felt Hat, an old cloth coloured Coat and Waistcoat, check'd woolen Shirt, a pair of new cloth colour'd Breeches, a Pair of old pale blue Stockings, and a Pair of single Sole Shoes" [1] |
| Runaway ad, Ebenezer Blancher, servant (Boston Gazette, 26 February 1770) | "frock and trowsers, over a dark homespun jacket and breeches" [1] |
| Runaway ad, Goree, enslaved boy about 16, Milton, 30 May 1774 | "a brown Cloth Coat, dark velvet Waistcoat, white shirt, white linen Breeches, grey yarn stockings, a pair of Shoes tore at the Heels, with Pinchbeck Buckles, an old felt Hat" [1] |
| Runaway ad, Cato, enslaved man, Winchendon, 10 October 1774 | "a Cloth Coat, with Pewter Buttons, old Leather Breeches, a Tow Shirt, old Shoes with Silver plate Buckles, wore a Cap"; also a calico banyan, linen shirt, check linen trousers and a felt hat with silver lace [1] |
| Inventory, Samuel Jones, yeoman, Concord, 1755 | beaver hat; blue coat; white and blue "jacoats"; three pairs leather breeches; cotton breeches; "Great Coat"; "Bearkin Coat"; wool, cotton, linen and "Holland" shirts; seven pairs of stockings [1] |
| Inventory, Job Brooks, yeoman, Concord, 1794 | blue coat, "jackcoat" and britches; two grey coats; deerskin britches; beaver hat; boots; nine pairs of stockings; woolen caps; eleven shirts [1] |

**Standards cross-check (reenactor document, adult men [36]).** Coats in drab, brown, green, red, blue, grey or black, knee length (jackets hip length); breeches snug with a baggy seat and a knee band; stockings above the knee in white, natural, blue, brown, grey, black or mixed (never red, yellow or green); black leather shoes with buckles (lower-sort shoes one tie hole per latchet); a soft New England cartridge pouch in black or buff leather with a 17 to 19 round block; a small shot pouch with a block; a plain powder horn on a narrow strap; a wooden cheesebox or staved canteen; blankets in off-white, red, blue or drab. Hunting, rifle and frontier shirts and smocks are excluded for 1775 except for farmers at work [36].

**Mesh and animation notes.** The cloth is wool and linen with visible mends; keep seams and hems unfinished where the NPS pamphlet says museum garments have unfinished hems and pieced fabric [1]. Gentlemen's posture (rounded shoulders, stomach out) is the opposite of modern military posture, which looks wrong in these clothes [1]. Layers from the skin out: shirt, waistcoat, coat, with breeches, stockings and shoes below, then hat, then the gear layer (cartridge box, horn, bottle, knapsack, blanket): six garment layers and up to five gear items.

**Variation.** Class: artisans add a one-piece leather bib apron to mid-calf (craftsman's symbol, in prints) [1]. Age: older men longer waistcoats and sometimes a wig. Region: farmers in western Massachusetts homespun more of their cloth; Boston market people wore second-hand clothes ten or twenty years out of date [1]. Season: April is cold; wool, great coats and layering [1][6].

**Black militiamen.** About 20 Black men, free and enslaved, answered the alarm (NPS) [12]. They dressed as other militia; the documented examples are runaway notices written by enslavers, which list coats, shirts and buckles (Goree and Cato above) and should be used only for garments, not for character [1].

## 2. Male civilians, 1770s

Shared base: the section 1 shirt, waistcoat, breeches, stockings and shoes, with these changes.

| Type | Distinctive items | Materials and colors | Notes | Conf. |
|---|---|---|---|---|
| **Farmer** | Frock (smock) or frock coat; trousers for fieldwork; uncocked wide hat | Homespun wool and linen; indigo blues, browns, grey; checked shirt | A loose farmer's frock worn untucked appears in Massachusetts runaway ads even though inventories rarely list it; John Adams wrote "A frock and trowsers, spade and hoe, will do for my remaining days" [1] | V [1] |
| **Artisan** | Leather bib apron to mid-calf; shirt sleeves rolled; woolen cap or uncocked hat | Leather, linen, wool | Blacksmiths, coopers and cordwainers are shown in aprons "almost as a symbol of craftsmanship" [1] | V [1] |
| **Sailor and dockhand** | Short jacket, check or white shirt, trousers (long or "petticoat" trousers), tarred round hat or knit cap, neckerchief | Wool, linen or old sailcloth, canvas, blue or striped | See Copley's *Watson and the Shark* (MFA) for a range of seamen's clothing [1]; trousers were "popular with sailors and laborers" [14]; tarred hat and slop details are search only [37] | V [1][14]; others search only |
| **Merchant and gentleman** | Wig or queue; silk or fine wool coat cut away at the front; matched coat, waistcoat and breeches; silver buckles; cane; gloves | Silk, velvet, imported cotton, fine broadcloth; colors by taste | Hancock, Adams and other liberals wore their own unpowdered hair; the banyan (loose gown) and turban replaced the wig at home in summer [1] | V [1] |
| **Clergy** | Black academic gown, white or black bands on a stock | Black wool, white linen | Church of England: black Geneva gown with white surplice and black stole [1] | V [1] |
| **Enslaved and servants** | Same garments in coarser or second-hand cloth; tow shirts, old coats; sometimes cast-offs of an owner | Tow, coarse wool, leather | Documented only through runaway ads and inventories; do not infer character from them [1] | V [1] |
| **Boston crowd (1765 to 1774)** | Uncocked wide-brimmed hats, jackets, aprons, check shirts, sailors' jackets and trousers | As above | Hutchinson appeared in court in a torn shirt after the 1765 mob (a record of the mob's violence, not a costume) [14] | V [1][14] |

**Seasonal and mission notes.** For the slice, April at dawn is cold: add the great coat to Lexington and Concord men who own one, and mittens and woolen caps (inventories list "mitts," "mittons," woolen caps and "leggins") [1]. For the Tea Party and the Massacre, winter layers: poorer men wore all the clothing they owned (runaway ads) [1].

## 3. British regulars, April 1775

**Who was on the road.** Smith's detachment was the grenadier and light companies of about ten regiments plus Marines; Percy's relief brigade was the 4th, 47th, 23rd and the 1st Marine Battalion in battalion-company dress, with two guns (see `lexington-concord.md`, Forces) [15][LC 1]. So two looks matter: flank-company dress (Concord and the first half of the retreat) and battalion-company dress (Percy's men, from about 14:30).

### 3.1 The 1768 Royal Warrant cut (what the coat looks like)

| Element | What the Warrant and the NPS pages state | Colors and materials | Mesh notes | Conf. |
|---|---|---|---|---|
| **Coat body** | Heavy, tightly woven wool broadcloth, lined with a lighter wool ("bay"), over forty buttons; made to "hold a cut edge," well fitted, "not baggy or tight" [3][2] | Madder red for enlisted ("brick red"); mock scarlet for sergeants; scarlet for officers [2][3] | Knee-length skirts in the parade coat; fitted waist; the cloth keeps a crisp edge. A fatigue coat was an old coat cut down to a short unlaced jacket (Fort Ticonderoga, 1774) [21] | V [2][3][21] |
| **Lapels, collar, cuffs** | "Lappelled to the waist" in the regiment's facing color; lapels three inches wide, no wider at the top than the bottom; small round cuff, no slits, that can be unbuttoned and let down [18][19] | Facing color per regiment (table below) | Lapels run from collar to waist; they may show as a facing-color stripe down the front when worn buttoned back | V [18][19] |
| **Pockets** | Cross pockets with the flaps sewn down [18][19] | Red, with lace loops | Pocket flaps are horizontal on battalion coats; Burgoyne's army in 1777 moved them to vertical on cut-down coats to look like light infantry (a later modification) [22] | V [18][22] |
| **Lace** | Worsted lace on a white ground with colored stripes, half an inch wide, no border; four loops on each sleeve, four on the pockets, two on each side of the rear slit; sergeants' buttonholes are white braid [18][19] | Stripe colors per regiment (table below) | Loops are small horizontal bars ending at the buttons; the back slit carries two loops each side | V [18][19][20] |
| **Buttons** | White buttons bearing the regiment's number [18][3] | White metal (pewter or tin) | Number is stamped on the face; officers' buttons gilt or silver at the colonel's choice [19] | V [18][19] |
| **Lining** | White bay or serge in Fort Ticonderoga's 1774 guidance; the Warrant's table also sets a lining color per regiment, which I did not obtain [21] | White (assumed); regimental per the table | Visible at the turned-back skirts; recommended default is the facing color or white until the table is checked | V [21]; lining table G |
| **Closure** | Hooks and eyes on the regimental coat (Royal Americans return, 1762) [31] | Iron | Coats worn buttoned or open per orders; not documented for 19 April | V [31] |
| **Waistcoat** | Well-fitted wool, hip-length skirts, covering the breeches buttons; white, buff or red by company; light infantry red, square-cut, no skirts; welted pockets [2][21] | White or buff; red for light infantry | Sleeveless; shows between the coat's cut-back fronts | V [2][21] |
| **Breeches** | Wool, white or buff per regiment, closing below the knee with buckle or button; linen summer breeches are a "necessary" [2][21] | White (default); buff plausible for buff-faced regiments (G) | Close fit; knee bands buckled or buttoned | V [2][21] |
| **Hat** | Black wool cocked hat, round-blocked, brim about 4.5 inches, bound in 1.25-inch white tape for privates, black cockade, white worsted loop and button; sergeants' hats have silver lace; officers' gold or silver [2][18][21] | Black, white binding | Cocked high at the sides; a hair cockade | V [2][21] |
| **Stock** | Leather in the NPS description ("a reminder to look forward always"); black velvet or horsehair per Fort Ticonderoga [3][21] | Black | A band at the throat; keeps the head up | V [3][21] |
| **Gaiters** | "Half gaiters" of coarse linen painted black, fastened with black bone buttons, snug, just below the calf, pointed at the back, tongue covering the shoe buckle (Minute Man standards, Fort Ticonderoga); the NPS soldier page describes long linen gaiters buttoned up to the thighs, and a note on 1770s practice is unresolved [2][21][3] | Black painted linen | Half gaiters for the parade look; tall gaiters for marching are described by NPS but discouraged by the standards | V [2][21]; conflict flagged |
| **Shoes** | Low black leather shoes with brass buckles (or ties) [3][21] | Black leather, brass buckles | Buckles covered by the gaiter tongue | V [3][21] |
| **Hair** | Natural, long or queued; "battalion troops wear it clubbed, flank companies plaited and tucked" [2] | Natural | Clubbed hair hangs as a short queue tied back; the plait tucks under the cap | V [2] |
| **Belts** | White, buff or black leather per company and waistcoat color; shoulder-belts 2.75 inches wide, waist belts 2 inches [2][19] | White buff or black | Bayonet in a waist belt on the left hip; cartridge pouch on the right hip (a 36- or 29-hole pouch on a shoulder strap) [3][2] | V [2][3][19] |

### 3.2 Regiment by regiment (facing, lace, button, April role)

Facing colors are from the 1768 table reproduced by Curtis [17]; lace stripes are from the Windsor Lace Book samples as relayed by Najecki [20]; badges and drum devices from the Warrant text [18]. The Warrant fixes the facings "December 19, 1768" and Curtis says they were in force in 1775 [17]. The Windsor lace samples are described as narrow or wide, with no measurements; weave and facing color are not given on that page [20]. A second source, a painting guide seen only in search results, agrees on the 4th, 5th, 10th, 38th, 43rd, 47th and 52nd and gives nothing on the 59th [search only].

| Regiment | Facing (1768 table) | Lace stripes (Windsor Lace Book) | Badge and device | Waistcoat, breeches (default) | Present on 19 April 1775 | Coburn list says | Conf. |
|---|---|---|---|---|---|---|---|
| **4th (King's Own)** | Blue (royal regiment) | One wide blue stripe, centered | King's cypher in the Garter; lion of England [18] | White | Grenadiers and light with Smith; battalion companies with Percy [LC 1] | white (wrong) | V [17][20] |
| **5th** | Green, "Goslin geen" (gosling green, a pale yellowish green; section 3.7) | Narrow red stripes on both edges (the 1768 table: white lace "with two red stripes") | St. George and the dragon [18] | White waistcoat, breeches and coat lining (1768 table) | Grenadiers and light with Smith; ABT names Lt. Jesse Adair at Lexington as of the 5th (unit unconfirmed) [LC 9]. **Breed's Hill, 17 June: present as a whole battalion** (grenadier, light and battalion companies; section 3.7 D) | blue (wrong) | V [17][20]; the name is V, the exact shade is not documented |
| **10th** | Yellow | Narrow blue stripe on the outer edge | Not listed in my Warrant text | White | Smith's own regiment: grenadiers and light, Parsons, Pole, De Berniere, Lister [LC 8] | green (wrong) | V [17][20] |
| **18th (Royal Irish)** | Blue (royal) | Narrow blue stripe on the inner edge | Harp on blue with crown [18] | White | An odd grenadier company only (three companies in Boston, in the Incorporated Corps) [15] | not listed | V [17][20] |
| **23rd (Royal Welch Fusiliers)** | Blue (royal) | Narrow yellow stripe near the inner edge, a wider blue stripe, then a red stripe | Prince of Wales feathers, "Ich dien" [18]; fusilier cap | White | Grenadier (29) and light (35) companies with Smith; battalion companies (218) with Percy [15] | blue (agrees) | V [17][20] |
| **38th** | Yellow | Narrow red stripes on both edges, narrow yellow stripe centered | Not listed | White | Grenadier (47 names) and light (43 names) companies [23] | yellow (agrees) | V [17][20][23] |
| **43rd** | White | Red stripe near the outer edge, black stripe near the inner edge | Not listed | White | Grenadiers and light; Capt. Laurie at the North Bridge [LC 3] | light buff (wrong) | V [17][20] |
| **47th** | White | Narrow black stripes on both edges, narrow red stripe centered | Not listed | White | Light company with Smith; battalion with Percy [LC 1] | not listed | V [17][20] |
| **52nd** | Buff | Orange stripe near the inner edge, red V-worm on the outer edge | Not listed | Buff waistcoat and breeches plausible (G) | Companies present (3 killed, 2 wounded, 1 missing in the return) [15] | white (wrong) | V [17][20]; waistcoat G |
| **59th** | Red (Curtis table; the entry is garbled) | Red stripe outside center, yellow stripe inside center | Not listed | White | Grenadiers and light [15] | crimson, "Pompadours" | V [17][20]; facing uncertain |
| **Marines** | White (Coburn; Stadden via a Wikipedia summary: red coats with white facings from 1755 to 1802; not in the Curtis table, since the Marines were an Admiralty corps) | Not settled (section 3.7) | Not listed | White small clothes (a hobby source, not the Warrant) | Flank companies under Pitcairn; 1st Battalion with Percy [LC 1]. **Breed's Hill: the 1st Battalion, under Pitcairn, in the final assault** (section 3.7 D) | white | V for the facing colour [16][50]; lace G |

**Correction note.** The Swett and Coburn list copied into `lexington-concord.md` and `people.md` ("4th white, 5th blue, 10th green, 43rd light buff, 52nd white, 59th crimson") conflicts with the 1768 table for the 4th, 5th, 10th, 43rd and 52nd and is uncertain for the 59th [16][17]. Use the table above. I have not edited those two docs (outside this task's file list); the lead should authorize a one-line correction.

### 3.3 Company types

| Company | Coat | Waistcoat | Headwear | Hair | Belts and slings | Pouch and arms | Conf. |
|---|---|---|---|---|---|---|---|
| **Battalion (Percy's men)** | Full-length laced regimental coat, cross pockets | White (or buff), skirted | Cocked hat, white tape, black cockade | Clubbed | White or buff belts | 36- or 29-hole pouch; long land pattern musket and bayonet [2] | V [2][18] |
| **Grenadier** | Same coat plus red cloth "wings" on the shoulders, six loops of lace on each wing and a border at the bottom [18] | White or buff | Black bearskin cap, 12 inches high not counting the fur, King's crest in silver-plated metal on a black ground ("Nec aspera terrent"), a grenade with the regiment's number at the back [18]; NPS: "foot-tall bearskin" [3] | Plaited and tucked [2] | White or buff; fusils for sergeants and flank officers [2][19] | Pouch; musket and bayonet; officers carry a fusil and wear an epaulette on each shoulder [19] | V [18][3][19] |
| **Light infantry** | Short coat, cut down from the battalion coat; regimental documentation governs [2] | Red, square-cut, no skirts, welted pockets, laced or unlaced [2][21] | Short leather cap resembling a jockey cap (NPS); leather or stout wool cap or "cap-hat" by regiment [3][2]; one Marine example has a cloth body with white lace and a plate [24] | Plaited and tucked [2] | Black slings [2] | 18-round Government Set box on the right shoulder and 9-round at the waist, bullet bag and powder horn on a black sling, a camp axe in a sheath (Fort Ticonderoga 1774); long or short land musket [21] | V [3][2][21][24] |
| **Fusilier (23rd)** | Battalion coat | White | Black bearskin fusilier cap, made like the grenadier's but lower and without the grenade [18] | Clubbed | White | As battalion | V [18] |
| **Marines (flank)** | Red coat, white facings [16][50] | White [51] | Grenadier cap built on a tin front plate with bearskin sewn round it, linen lining, cords; light cap of cloth with white lace and a plate [24] | n/a | n/a | n/a | V [24] for caps |

### 3.4 Officers, sergeants, drummers

| Rank | Dress | Conf. |
|---|---|---|
| **Officers** | Scarlet coat; gold or silver embroidered or laced buttonholes at the colonel's choice; hats laced gold or silver; battalion officers a single epaulette on the right shoulder (grenadier officers one on each); gorget (King's arms and regiment number, gilt or silver to match the buttons); crimson silk sash and crimson sword-knot with gold stripes; swords with hilts matching the button metal; shoulder-belts white or buff; "usually only a sword," servants carrying camp gear [19][3] | V [19][3] |
| **Sergeants** | "Mock scarlet" coat; buttonholes of white braid; silver-laced hat; battalion sergeants carry halberds and no pouch, grenadier sergeants fusils and pouches [2][19] | V [2][19] |
| **Corporals** | A silk epaulette on the right shoulder; no sword [19] | V [19] |
| **Drummers and fifers** | Reversed colors: royal regiments (4th, 18th, 23rd) wear red coats faced and lapelled blue with royal lace; red-faced regiments wear white coats faced red; all others wear a coat in the facing color faced and lapelled red; black bearskin caps with the King's crest on the front; wooden drums with the front painted in the facing color with the King's cypher, crown and regiment number; a short scimitar-bladed sword [18][19] | V [18][19] |

### 3.5 What was actually worn and carried on 18 to 19 April

- **No knapsacks.** Orders on the evening of 18 April: the grenadier and light companies were to be on the beach near the Magazine Guard at 10 o'clock "with one day's provisions in their Havresacks, and without knapsacks" (Mackenzie's diary, read directly) [15].
- **36 rounds each**, issued on the Cambridge shore with a day's rations; Percy later writes of "only our 36 rounds" [16].
- **Wet from the start.** The boats could not reach dry land; the troops waded "knee deep" and stood in a "dirty road" while rations and ammunition were issued (Coburn quoting an officer) [16]. Shoes, gaiters and breeches should be wet to the knee in the pre-dawn scenes.
- **Haversack** of plain osnaburg linen closing with two or three pewter or brass buttons and a government broad arrow on the lower corner, worn on the left hip above the belting; **canteen** crescent or kidney-shaped, tinned iron, on a thin hemp cord (Minute Man and Fort Ticonderoga standards, reenactor documents) [2][21].
- **Weights.** The Brown Bess is 64 inches long and weighs 12 pounds; the bayonet is 17 inches [3]. R-09 correction: the Long Land is 62.5 in and about 10.5 lb, the Short Land 58.5 in (`weapons-and-tactics.md` §1); use 10.5 to 12 lb depending on source.
- **Which coat?** Fort Ticonderoga says soldiers kept the previous year's coat for fatigue and altered it into a short unlaced jacket [21]. Which coat the Boston flank companies wore on 18 April is not documented in my sources (G); the parade coat is the safe visual default for recognizability.
- **Fatigue and exhaustion.** Lister had eaten nothing since the previous day and fainted repeatedly; the flank companies were "so fatigued with flanking they were scarce able to act" (De Berniere); coats torn, caps lost, cartridge boxes empty by the afternoon (see `lexington-concord.md`) [LC 4][LC 7].

### 3.6 Mesh and reuse notes (ART-07)

1. **One regimental coat mesh** with four recolor masks: body (madder red, mock scarlet, scarlet), facing (collar, cuffs, lapels, turn-backs), lace (a set of stripe colors per regiment from the table), and a button decal for the regiment number. Eleven looks (ten regiments plus Marines) need only mask values and the 10 or so numeral decals.
2. **Three headgear swaps**: cocked hat (battalion), leather light cap, bearskin grenadier cap; the fusilier cap is the grenadier cap with the front plate and no grenade. Add grenadier wings as a separate piece.
3. **Light-company variant**: short-skirt coat, red square-cut waistcoat, black slings, horn and bullet bag.
4. **Waistcoat and breeches** default white; a buff swap for the 52nd.
5. **Layers**: shirt, waistcoat, coat, breeches, stockings, gaiters, shoes; stock; hat; belting (two crossing items on the torso); haversack, canteen, pouch. Seven garment layers plus four carried items.
6. **Posture and hang**: coat fitted and crisp (does not billow); shirt invisible except at the neck and wrists; the gaiter hides the shoe buckle.
7. **Officer, sergeant and drummer** are small add-ons: sash and gorget (officers), shoulder knot (corporals), reversed coat and cap (drummers).

### 3.7 Royal Artillery, 5th Foot and Marines: colours and caveats (R-23, 2026-12-09)

Written for the art-director after ART-07 guessed the gunner outfit (`british-gunner`, coat `#2E3F66`, white waistcoat, flagged G). "Duncan" is Francis Duncan, *History of the Royal Regiment of Artillery*, vol. 1 (1872, compiled from the regiment's records), read in full text on Project Gutenberg [48]. "Curtis" is the americanrevolution.org chapter [17].

**A. Royal Artillery coat for 1775.** The Royal Artillery was a Board of Ordnance corps, so the 1768 infantry Warrant and its facings table do not cover it, and I found no royal warrant for its 1775 dress. The answer rests on a regimental history, a handbook chapter, a note that cites two uniform books, and a US Park Service standard. They agree on the main colours and split on lace and lapel length.

| Item | Build as | Basis | Conf. |
|---|---|---|---|
| Coat body | Dark blue wool; mid-tone `#26407A`. The earlier `#2E3F66` is an indigo that runs too dark and grey | Duncan: "plain-blue coats" for gunners and matrosses. Curtis: "a blue coat". NPS Minute Man standard: dark "British Royal" blue for artillery coats. Strachan via Rees: "dark blue coat" [48][17][2][49] | V (blue); hex G |
| Collar | Scarlet | Strachan via Rees: "scarlet collar, cuffs and lapels". Katcher via Rees: "blue faced with red" [49] | V (two secondary) |
| Cuffs | Scarlet. A slashed sleeve with five buttons if the mesh allows it; a plain scarlet cuff is the safe default | Duncan, for the dress of 1741 to 1757: "scarlet cuffs, and slashed sleeves with five buttons". He does not say it held in 1775 [48][49] | V colour; shape G |
| Lapels | Scarlet and short ("half-lappels", to about mid-chest), not full lapels to the waist as on the line infantry | Duncan (1741 to 1757): "scarlet half-lappels". **Sources differ:** Strachan via Rees says "lapels" with no "half". No source says the half-lapel changed by 1775 [48][49] | V scarlet; length G for 1775 |
| Lining and turn-backs | Scarlet | Duncan: coat "lined with scarlet" (officers). Strachan via Rees: "linings were red". The infantry's white lining does not apply [48][49] | V |
| Waistcoat | **White** | Duncan: "In 1768 white waistcoats, instead of scarlet, and white breeches were adopted both for officers and men". Curtis: "white waistcoat, white breeches". **Sources differ on the older waistcoat:** Duncan's 1741 to 1757 passage has blue ones. For 1775 they agree on white [48][17] | V (two sources agree) |
| Breeches | **White** | Duncan and Curtis as above. Blue breeches belong to the 1740s [48][17] | V |
| Stockings and gaiters | Black spatterdashes (long gaiters). Duncan has black ones from 1748 and white ones only for grand occasions; Curtis: "black spatterdashes". White stockings under them (G) | [48][17] | V |
| Lace on the men's coat | **Yellow worsted** lace or looping on the button-holes, collar and cuffs, no gold, for gunners and matrosses; gold for sergeants. **Sources differ for corporals and bombardiers:** Duncan (1750) gives yellow worsted looping with gold and worsted shoulder-knots, while Strachan via Rees (1768, a corporal) gives gold lace edging the collar, cuffs and lapels. Katcher via Rees gives "plain yellow lace" for the arm, which fits the privates | [48][49] | V privates; NCO detail disputed |
| Buttons | Plain brass or yellow metal, no regimental number | Duncan: "yellow buttons" (officers). Rees: "plain brass" [48][49] | V |
| Hat | Black cocked hat, black cockade. **Sources differ on the binding:** yellow (Katcher and Strachan via Rees) or a narrow gold lace (Duncan, 1741 to 1757). Safer default: yellow worsted tape | [48][49] | V; binding disputed |
| Hair | Powdered; men's hair plaited and turned up behind with a black ribbon (Duncan, 1770) | [48] | V |
| Belts and arms | Not given. Carbines and bayonets for gunners and matrosses from 1748 (Duncan). White belting (G) | [48] | V arms; belts G |
| Officer and NCO extras | Officers: epaulettes replaced laced shoulder-knots in 1770 and swords replaced fusils. Sergeants: broad gold lace on lapels, cuffs and pockets, and on the hat (Duncan, dated 1741 to 1757, so check before using in 1775) | [48] | V for 1770; the rest early |

**Cautions.** (1) Duncan says that from 1765 the Board of Ordnance left the men's clothing to the battalion colonels, some of whom went "so far even as to alter the colour as well as the shape" of articles, so a regulation colour is not proof of one look in the field [48]. (2) A hobby page citing a Marrion card says officers on campaign in America wore unlaced blue coats and the men linen trousers; it gives no date or source for 1775, so keep breeches and spatterdashes for the slice and treat trousers as a later option [52]. (3) The Royal Irish Artillery of the 1790s and the Royal Artillery of 1799 turn up in the same sources and are not 1775 evidence [48]. (4) I found no dated 1775 return, painting or surviving coat for a Boston gunner, and the National Army Museum and Royal Artillery Museum were not reached. That check stays open.

**B. 5th Foot facing.** The 1768 table (Curtis) gives, for the 5th: facing "Green", distinction "Goslin geen" (gosling green), silver hat lace for officers, white waistcoats, breeches and coat lining, and lace "White, with two red stripes" [17]. That settles the name, lining, waistcoat and breeches, and it removes the reason to guess a deep green. **Shade caveats.** (1) No source I opened gives a swatch. Gosling green is a pale, yellowish green, not the deeper green of a modern plate; the Royal Northumberland Fusiliers' later facings carry the same name (Wikiwand summary, search only). (2) A hobby forum (search only) reports olive or drab green after Hamilton Smith's plates and another post a pale yellow; both are weak and later than 1775. (3) A search summary of a Miscellany Book transcription gave "blue with a plain button-hole" for the 5th. That conflicts with the table and is not used. (4) Period dyes faded and ran, so one name covers a range from yellowish to grey-green. **Recommendation:** facing `#A3A862`, with a worn or sun-faded look toward `#B4B67A`, and never darker than `#8E9650`. Collar, cuffs and lapels take the facing; turn-backs and lining are white. At Lexington and Concord the 5th's flank companies marched with Smith and its battalion companies were not in Percy's brigade [LC 1]. For Breed's Hill the 5th was present as a battalion; see D below (R-25).

**C. Marines facing.** Documented: red coats with white facings from the permanent corps of 1755 until 1802, when the facings became royal blue and the corps took the "Royal Marines" title (Stadden, 1997, as cited by a Wikipedia summary; a rootsweb history gives the 1802 order, and the two pages date it 8 May and 29 April) [50]. Coburn's 1912 list, copied from the Swett papers, also says white [16]. A living-history page, citing a National Army Museum portrait of Lt. George Belson (c. 1780), says "The facings of the coat were white along with the soldiers small clothes" [51]. **Caveats.** (1) The Marines were an Admiralty corps, so the 1768 table has no Marines row and the evidence is secondary. (2) **A source conflicts:** the Royal Museums Greenwich coat catalogued "pattern 1782" (UNI0015) has blue wool lapels and cuffs, which does not fit white facings before 1802. The date may be loose, the coat may be a later or unusual pattern, or the change date may be wrong. I did not resolve it, and white stays the 1775 default because three sources agree and the RMG page gives no basis for its date [50][53]. **R-25 partial resolution (2026-12-09):** the RMG record calls UNI0015 "Royal Marine's dress coat of a Major General, belonging to Arthur Tooker Collins (1718-1793)", and the companion coats UNI0014 and UNI0016 and the 1786 portrait record (canvas inscribed 1784) are also Collins's [53][54]. So the blue lapels and cuffs are on a **general officer's** coat, not on a battalion officer's or a private's. The catalogue says nothing about regimental facings, so it neither confirms nor refutes white for the men. A general officer's dress may have followed a different pattern from the corps; that reading is mine, no source I opened states it, and the date of the corps' change to blue stays unchecked. This lowers the conflict from "contradicts" to "does not apply to the rank and file as far as the record shows". Build the 1775 Marines white; do not use the Collins coat for the men. (3) Lace is unsettled. Mollo is said not to mention coat lace, and some artists draw white looped lace (a hobby blog, search only), so build the Marines coat with no stripe set and add white loops only as a variant [51]. (4) Hat: laced black cocked hat with two white tassels for battalion men, and the grenadier and light caps in section 3.3 [51][24]. (5) The shade is plain white, like the 43rd and 47th; a very slightly warmer white than the shirt keeps the lapels from reading as bleached linen. (6) Waistcoat and breeches white [51].

**D. Were the 5th and the Marines at Breed's Hill? (R-25, 2026-12-09).** Yes, both, in the attack on the redoubt and breastwork on 17 June 1775. The detail and the conflicts between sources are in `battles/breeds-hill.md` ("British units on 17 June: the 5th Foot and the Marines"). For art:
- **5th Foot.** The whole battalion crossed in the first lift. Gage's order of battle has "the Fifth, Thirty-Eighth, Forty-Third, and Fifty-Second battalions" with ten grenadier and ten light companies, and the grenadiers to attack in front "supported by the Fifth and Fifty-Second Battalions" (Gage to Dartmouth, 25 June 1775) [55]. Its grenadier company (Capt. Harris, with Lt. Lord Rawdon) is named in Harris's own letter; the regiment's history has it "ascending the hill on the side next Charlestown" and lists 22 men killed and eight officers wounded [56][57]. Use the green facing on the grenadier, light and battalion companies alike; the flank companies take the caps and short coats of 3.3. The line "The Fifth has behaved the best, and suffered the most" is attributed to Burgoyne by the regimental history; I did not find it in Burgoyne's letter as Drake prints it, so it is reported only (P) [56][57].
- **Marines.** Gage lists "the First battalion of Marines" among the reinforcements; its adjutant, Lt. John Waller, wrote on 21 June that it landed near the redoubt, formed line with the 43rd and 47th and mounted the parapet [55][58]. Show them as battalion men in the line-infantry cut, white facings and white smallclothes, with the section C caveats. Their flank companies are a separate matter (3.3). Major Pitcairn's coat: Marines, white facings.
- **Third-assault dress.** Packs off and some coats shed (NPS lesson, `battles/breeds-hill.md`); no source gives the 5th's or the Marines' own dress that day.
- **Optional mixed facing mask for the third assault (G):** 43rd white, 47th white, 52nd buff, 38th yellow, 5th green, Marines white, as in the table above. No source I opened gives per-regiment head counts, so any split is a design choice.

**Mask additions.** `RA`: body `#26407A`; collar, cuffs, half-lapels, turn-backs and lining scarlet `#C8302A`; lace and buttons yellow `#D8B23C`; waistcoat and breeches `#EDE9DD`; spatterdashes `#1E1C1A`; hat black with yellow tape. `5th`: facing `#A3A862`, lining and smallclothes white, lace white with two red stripes. `Marines`: facing `#EDE9DD`, no stripe set.

## 4. Women in 1770s New England

**Sources and their conflicts.** Three opened sources: the 1975 NPS pamphlet [1] (written for bicentennial costuming, quoting Concord inventories and Boston ads; some of its patterns are dated), the Minute Man NHP's current standards for girls (which are the only women's page of that set I could open; it covers ages 10 months to 12 years and notes working and lower-sort variants) [4], and a 2017 reenactor guide to women's clothing for the Boston Massacre event by Hallie Larkin and Stephanie Smith, which cites New England inventories, newspaper advertisements, Paul Sandby prints and MFA and Colonial Williamsburg objects [25]. They disagree on three points:

| Point | 1975 pamphlet [1] | Minute Man standards [4] | Larkin and Smith [25] | This doc |
|---|---|---|---|---|
| Short gown or jacket | A jacket bodice, laced in front, is basic farm wear | "Short gowns, jackets, caracos (rarely seen in New England)" to be avoided | "Few jackets depicted"; avoid unless documented; bedgown less often in New England ads than full gowns | Base the outfit on the open-front gown; offer a bedgown variant; omit the short jacket (V) |
| Cap | Mobcap "most common for working women" | Lappet cap "most common"; round-eared and dormeuse also | Lappet caps worn by young and old | Lappet cap (V [4][25]); mention mobcap as an older record |
| Stays | Not mentioned | Optional for girls; leather stays for lower sort only | "Stays are necessary when wearing a gown"; jumps acceptable under a bedgown only | Stays under gowns; jumps under bedgowns (V [25]) |

### 4.1 The outfit, layer by layer

| Garment | Materials | Colors | Construction and mesh notes | Hardware | Variation | Conf. |
|---|---|---|---|---|---|---|
| **Shift** | Linen (fine white "Holland" for middling and upper; coarse osnaburg, tow, unbleached for working women), wool flannel for warmth | White or natural | Sleeves reach just past the elbow with narrow banded cuffs, a low wide neckline, fuller than mid-1770s styles; shoulder seams off the shoulder, no pattern; ends near the knee | Sleeve buttons or tape ties | A flannel or light wool shift for winter ("two woollen shifts" in a 1780 inventory) [1][25][4] | V [1][25][4] |
| **Stays** | Linen, wool or leather exterior over boning; "a pair of bodies" in inventories | Dark green, blue, white, tan, brown shades; leather for lower sort | Fully boned, hand-stitched, back and front lacing for working women; create the conical torso and flat front; a 1760s example is MFA Boston 44.347 | Lacing, boning | Faux cross-lacing on the front in the 1760s; working women show their stays when at laundry [25][4] | V [25][4] |
| **Petticoats** | Wool (calimanco, shalloon, baize, serge, flannel), quilted wool or worsted, linen | Striped or solid; blue, brown, natural, white; black calimanco, green, red baize | Two recommended (under and top); pleated to a waistband or tape, not a drawstring; 100 to 120 inches wide; hem at shoe top or mid-ankle for work; quilted petticoats in simple diamonds shape the hips; skirts pulled up and pinned at the back for work | Tape ties | Quilted petticoats worn by all classes; silk taffeta and glazed worsted only for middling and upper [25] | V [25][4] |
| **Open-front gown ("en fourreau")** | Plain, striped or printed linen; wool, linsey-woolsey, camblet, stuff, "tabby," calimanco | Linen in brown, blue, white, natural; striped linens on natural or white grounds | The dominant 1760s to 1770s style for working through upper classes; robings down the front, stomacher or stays showing, large pleats from the back flaring into the skirt, sleeves just below the elbow with small cuffs; fastened at center front over the stomacher; no bumroll | Pins | Fabric quality is what changes between classes, not the cut [25] | V [25] |
| **Bedgown (wrapper)** | Striped linsey-woolsey most often in ads, then plain linen; blue and brown solids | Stripes; blue; brown | Loose, thigh or knee length, skirts cut in one with the body, tied closed at the waist by the apron; a handkerchief fills the neckline; turned-up cuffs may contrast | Apron strings | "A garment of the lower classes"; a later "short gown" evolves from it [25] | V [25] |
| **Apron** | Linen (white, natural, checked), sometimes wool or linsey-woolsey | White, natural, blue-and-white check ("blue on a mostly white ground, not balanced gingham") | Rectangle gathered to a narrow waistband; half or bibbed (bib pinned with brass or bent pins); mid-calf for work; apron strings run outside the gown bodice and tie in front | Brass or bent pins | Checked aprons for work, white for dress; leather bib aprons are men's [4][25][1] | V [4][25][1] |
| **Handkerchief (kerchief)** | White linen or cotton; checked, printed, wool or silk for work and warmth | White most common; colored or patterned for lower sorts | Folded diagonally into a triangle; large and crossed over the front for working women; drapes over the shoulders to cover the throat and sits high at the neck; pinned | Pins | Another is often tied over the head in place of a cap (the milkmaid print) [25][4] | V [4][25] |
| **Cap** | Fine white linen or cotton; silk gauze or lace for upper classes (the NPS standard names silk organza as a modern reproduction fabric); linen for lower sorts | White, ribbon trim in silk (even the poorest wear some ribbon) | Lappet cap most common; round-eared and dormeuse also; worn small and set back so hair shows in front; hair worn close to the head or a soft pouf over the forehead | Silk ribbon | Silk gauze or lace for upper classes; no colored caps [4][25] | V [4][25] |
| **Hat** | Straw or chip, silk-covered | Natural straw | Low crown, flat brim, up to 14 inches across, tilted forward or turned up at the back; ribbon bows, no flowers or feathers; worn over a cap | Silk ribbons under the brim | Low "skimmer" over a cap for town women [4][25][1] | V [4][25] |
| **Bonnet and hood** | Black silk satin, taffeta, sarsnet; wool durant or stuff for cold; velvet hoods | Mostly black; some white, green, crimson, blue; red wool hoods with red cloaks | Short high brim, rounded crown; hoods attached to cloaks or separate; riding hoods in inventories | Ribbon ties | Camblet hoods for lower sorts, velvet for middling and upper [4][25] | V [4][25] |
| **Cloak** | Wool broadcloth, unlined body | Red or scarlet "most popular"; also blue, grey, brown, drab, purple, black, occasionally green | Mid-calf (long) or wrist-length (short); fan-pleated hood at the back; tapes or ribbon at the neck; edges bound or trimmed in silk, red plush or gimp | Wool tape or silk ribbon | "Scarlet cloaks" read as country middle-lower class in Boston: Anna Green Winslow feared hers would mark her as a market woman or a "country pumpkin" [1][4][25] | V [1][4][25] |
| **Mitts** | Wool, linen, leather (lambskin) | Black, white, purple lambskin; natural or white linen | Fingerless, elbow-length or forearm, half thumb; worsted mitts advertised but no examples survive | n/a | Outdoor wear [4][25] | V [4][25] |
| **Stockings** | Wool, linen or cotton, hand-knit or flat-frame, back seam | White, cream, natural, blue, grey, black, brown, mixed; no red, yellow or green | Over the knee; garters tied or buckled | Garters | Silk for upper classes [4][25] | V [4][25] |
| **Shoes** | Black or red leather, or sturdy black wool | Black, red | Buckled, or lower-sort styles with a single tie each side; barefoot in house and yard on farms | Buckles | Heels low [4][1] | V [4][1] |
| **Pockets** | Linen, tied at the waist under the gown, reached through slits | Natural | Not visible in most prints; seller's pocket shown on top for street vendors; a pincushion and scissors may hang at the waist | Tape | The "Recruiting Sergeant" (1769) farmer's wife shows both [25] | V [25][4] |

### 4.2 Class and place

- **Working woman (farm and town).** Shift, stays or jumps, two petticoats (one quilted), bedgown or plain open gown in brown, blue or striped linen, check apron, a large white handkerchief, linen lappet cap or head kerchief, low straw hat, red or grey wool cloak. Petticoat at shoe top; skirts pinned up for work; barefoot at home [25][1][4].
- **Middling woman.** Same layers in better cloth (worsted, calimanco, printed linen with caution), white apron, silk ribbon on the cap, black silk bonnet, red or blue broadcloth cloak with silk trim [25][4].
- **Town woman of means.** Fancier gown over several petticoats, a hoop only for upper class, a fine lawn cap, a bonnet or a straw hat over the cap, pelisse or capuchin; colors blue, grey, scarlet or green in silk or wool [1][25].
- **Girls.** Back-fastening gowns with bib aprons are the child's version (not the woman's) [4][25].
- **Enslaved and servant women.** Only documented here through ads: Jane Kirk, an English servant, wore "a red stuff gown, loose gown over it, a striped woolinsey petticoat, and a yellow quilt petticoat" (Boston Gazette, 1 January 1770; the pamphlet's own text says she ran away in December 1770, so the date is uncertain) [1]. Do not infer character from such records.

### 4.3 Mesh and reuse notes (ART-08)

1. **Base: shift, stays, quilted petticoat, outer petticoat, open gown, apron, handkerchief, cap** (eight visible or implied layers). Variant A swaps the gown for a bedgown without stays; variant B adds a hat or hood and cloak.
2. **Recolor set for one mesh:** gown in blue, brown or striped; petticoat striped or solid; apron blue check or white; cloak red (default), grey or blue.
3. **Silhouette:** conical stays torso, bell of skirts 100 to 120 inches at the hem, hem at ankle, skirts pinned up for work (a second pose), sleeves to just below the elbow.
4. **Hands and hair:** mitts for outdoor work; hair under a cap with a little showing in front.
5. **Season:** April and Boston winters add the cloak, a woolen handkerchief, a flannel underpetticoat and a quilted waistcoat under the stays (waistcoat practice is not well documented) [25].

## 5. Later outfits (short)

### 5.1 Continental Army

| Period | Garments | Colors and materials | Mesh and reuse | Conf. |
|---|---|---|---|---|
| **1775 to mid-1776** | Mixed civilian clothing, captured or imported coats; New England regiments adopt hunting shirts by mid-1776 | Early regiments wore "mixed clothing including captured British coats and European-made coats"; Col. Webb's regiment used captured scarlet coats; the Fourth New York received white coats faced red; some New York and Pennsylvania units wore locally dyed blue, green or brown coats [26][14]. A claim that Congress adopted brown in 1775 is search only | Reuse the militia base outfit; add a cartridge box and a cockade | V [26][14] |
| **Hunting shirt (1775 to 1777)** | Loose linen overshirt to the knee, belted, with a fringed cape and fringed edges | Linen dyed "a dry or fading leaf" (Silas Deane); Washington asked Congress for at least 10,000; his order of 24 July 1776 calls it cheap and convenient: "No dress can be cheaper, nor more convenient" [26][14]. Described as a farmer's smock altered with a fringed cape [27]. Colonial Williamsburg says only four survive (search only) | One base mesh; recolor leaf brown, natural or white | V [26][14][27] |
| **1779 regulations** | Wool regimental coat, linen or wool smallclothes (linen in spring, wool in fall), black felt cocked hat bound with wool tape, light infantry and dragoons in felt or black leather caps | Blue became the official coat color on 2 October 1779. Facings by region: New England white; New York and New Jersey buff; Pennsylvania, Delaware, Maryland and Virginia red; the Carolinas and Georgia blue; artillery blue faced scarlet; light dragoons blue faced white; infantry buttons white metal, artillery yellow; musicians in reversed colors [26][27] | Reuse the regimental coat mask system from section 3 with a different cut (shorter skirts, no lace) | V [26][27] |
| **1782** | Blue coats with red facings for all but generals and staff | | Single facing color | V [27] |
| **Summer dress** | Linen overalls (trousers) in place of wool; the French wore wool and suffered in the heat | | Overalls variant | V [29][27] |

**Conflict.** Encyclopedia.com puts Virginia with the red-faced group and says the 1779 rules gave Virginia infantry blue coats faced red; the Army Heritage summary says "blue for the South." Check Virginia and the Carolinas against a museum catalogue before art is final [26][27].

### 5.2 German auxiliaries

| Unit | Dress | Notes | Conf. |
|---|---|---|---|
| **Five of the six contingents (Hesse-Cassel, Hesse-Hanau, Brunswick, Ansbach-Bayreuth, Waldeck)** | Blue coats in the Prussian style | About 30,000 German troops, about a quarter of the British army; first landed on Staten Island in August 1776 [26][28] | V [26][28] |
| **Anhalt-Zerbst** | White coats in the Austrian style | | V [26] |
| **Hesse-Cassel jagers** | Grass-green coats faced crimson | | V [26] |
| **Grenadiers** | Tall miter caps; ABT says "tall gold miter caps," a MoAR page copies a 1770s brass front plate; the Rall, Knyphausen and Lossberg regiments at Trenton were known to the Americans for brass caps (search only) [28] | Facings by regiment not obtained | V [28]; brass search only |

**Reference.** Friedrich von Germann, a captain in a Hesse-Hanau regiment, painted watercolors of British regiments in Burgoyne's army in 1777 that show the cut-down coats, caps and trousers [22].

### 5.3 French, 1780 to 1781

| Item | What the sources say | Conf. |
|---|---|---|
| **General look** | "White was associated with France" [26]; "elegantly decorated uniforms" that impressed colonists; most of Rochambeau's men wore wool and suffered in the summer heat; a man often hauled 60 pounds or more for up to eight hours a day [29] | V [26][29] |
| **Units at Yorktown** | Bourbonnois, Royal Deux-Ponts, Soissonois, Saintonge, d'Agenois, Gatinois (as spelled by NPS), Lauzun's Legion (cavalry), Touraine, engineers, artillery [30] | V [30] |
| **Facings** | Soissonnais white with red facings (search only); Royal Deux-Ponts likely blue (inference from German-regiment practice, search only); Bourbonnais black is unconfirmed; the 1779 ordinance governs dress [search only] | G |
| **Reference** | Jean Baptiste Antoine de Verger's illustrations of French soldiers, 1781 to 1784, Anne S. K. Brown Military Collection, Brown University [29] | V [29] |

### 5.4 Loyalist provincials

| Item | What the sources say | Conf. |
|---|---|---|
| **Coat color** | Green coats early in the war, red after 1778; the Queen's Rangers and the British Legion kept green [26] | V [26] |
| **Particular units** | Butler's Rangers in green with red facings; Jessup's King's Loyal Americans and Peters' Queen's Loyal Rangers received red uniforms from a common supplier (search only) | Search only |
| **Civilian Loyalists** | Dress as other civilians of their class | G |
| **Reuse** | The section 3 regimental coat with a green or red body mask and new facings | |

### 5.5 Sailors

| Item | Detail | Conf. |
|---|---|---|
| **Seaman (British or American merchant)** | A checked or white shirt, short jacket (often blue), waistcoat, trousers or slops, neckerchief, tarred round hat or knit cap, shoes or bare feet; ready-made slops bought from the ship's purser; the Marine Society issued a jacket, waistcoat and breeches, a felt hat, two worsted caps, stockings, three shirts and buckled shoes (search only) | Search only [37] |
| **Materials** | Linen and hemp sailcloth; "old, worn sailcloth was used for sailors' clothing" [13]; trousers common among sailors and laborers [14] | V [13][14] |
| **Reference** | Copley's *Watson and the Shark* (MFA) shows a range of seamen's clothing [1] | V [1] |
| **Naval officers** | Not researched | Gap |

### 5.6 Native allies and nations (respectful, nation-specific)

**Rules for the artists.** Name the nation and build from that nation's sources. Do not use Plains headdresses or generic "Indian" fringe; the Fort Frederick standards list Plains headdresses as unacceptable for 1750s impressions [32]. Eighteenth-century images often focus on warrior dress and many are not eyewitness, so features such as headdresses are exaggerated [33]. The Tea Party "Mohawk" disguise is not Native dress and not a Native role [RR 23].

| Nation | What the opened sources say | What is search only | Conf. |
|---|---|---|---|
| **Haudenosaunee (Hodinohsó:ni)** | Since the 17th-century trade, woven cloth replaced leather and glass beads and silver replaced quillwork; clothing followed trading partners' trends; basic male elements shirt, breechcloth, leggings, armbands and leg garters; in the late 1700s English linen shirts, silver ornaments, cloth leggings and a blanket robe were popular (Brant); French and British diplomats gave leaders "fancy coat and three-corner hat" as marks of respect, to the speaker and spouse [33] | Women's wrap skirts trimmed with ribbon and silver ring brooches, matchcoat trimmed with ribbon, red wool leggings; a Mohawk watercolor showing silver brooches and silk ribbon appliqué [search only] | V [33] |
| **Lenape (Delaware)** | Men: breechclouts and moccasins, with leggings and a robe in cold weather; women: knee- or calf-length wrap-around skirts, winter fur robes or turkey-feather mantles; ornaments of bone, shell and wampum [34] | Silk ribbonwork on leggings and breechcloths used in trade in the 1700s; silver comb (Delaware Tribe PDFs, not opened) | V [34] |
| **Cherokee** | None opened | A woman's skirt of English stroud with silk ribbon stripes and a leather belt; smoked brain-tanned deerskin moccasins with wool-lined cuffs and white glass beads; the matchcoat (a stroud rectangle) worn by both sexes; men's breechcloth of wool with ribbon and trade silver (a blog and a Kentucky museum handout) | Search only |
| **Shawnee** | None opened | Few museum artifacts attributed to them; silver armbands and nose jewels; a woman wearing five hundred silver brooches (a blog, weak) | Search only |
| **Odawa, Wyandot, Mingo, Mohican, Mi'kmaq, Oneida women** | None opened | | Gap |

**General trade-cloth base kit (living-history standards for 1756 to 1759, flagged as a reenactor document):** white linen or cotton shirts (check or blue linen acceptable), a matchcoat of dark blue, red or black stroud or duffel 54 to 72 inches long and 54 to 60 inches wide with edges bound in yellow, gold, red, green or blue silk ribbon; breechclouts of undecorated stroud; wool broadcloth leggings secured with strips of wool or Native garters; pucker-toe or vamp-toe moccasins; scalp locks, feathered roaches, trade-silver kerchiefs, short-brim round or cocked hats; silver ornaments. The standard calls these "a general set of rules" that "may vary based on tribal impression" [32]. Build one base kit and add nation-specific overlays from tribal sources before any mission uses a Native character.

## 6. Act I, c. 1750: Ulster Scots-Irish emigrants, German redemptioners, convicts (D-06)

**Route and look.** The Act I protagonist is an Ulster Scots-Irish emigrant (ADR 0008, D-06): the crossing, then Philadelphia, then the Great Wagon Road to the Pennsylvania frontier. German redemptioners and transported convicts are named NPCs on the ship and the wharf. Build one set of base garments and make every group a variant of it.

### 6.1 What the opened sources give, and where they stop

| Evidence | Source | Use |
|---|---|---|
| Summer dress near Philadelphia in 1725: "nothing but a Shirt & Linnen Drawers & Trowsers which are breeches & Stockings all in one made of Linnen"; a wool hat cost 7 shillings, men's shoes 7s, women's shoes 5s 6d, a pair of men's stocking yarn 4s; the writer (an Irish Quaker) tells relatives to clothe themselves well in woollen and linen, shoes, stockings and hats before they come [40] | Robert Parke's letter (V) | The coarse, practical summer kit and the cost of clothes; Parke is a Dublin Quaker, not an Ulster Presbyterian |
| What Pennsylvanians wore c. 1750 to 1754: "the English fashion"; women in jackets and skirts cut in one piece that part in front, petticoats, white aprons, silver buckles, white embroidered hoods; men in fine English cloth and fine shirts, wigs, large beaver hats; in summer thin linen or dimity coats, wide linen trousers, hair cropped, a white linen cap under the hat, half-boots; shoes cost 2 to 3 florins, domestic linen 40 kreuzers to a florin against 15 to 18 in Germany [39] | Gottlieb Mittelberger (V) | What the emigrants see on the wharf: the settled and prosperous dress they will be measured against; he describes the well-off |
| Conditions at sea in 1750: "the lice abound so frightfully" that they can be scraped off the body; at the end of a term a servant is "entitled to a new suit of clothes at parting," with a horse or cow if stipulated [39] | Mittelberger (V) | Shipboard wear and freedom dues |
| Convict servants: more than 90 percent of about 50,000 convicts sent 1718 to 1775 were sold in the Chesapeake; runaway ads often note that a man "took extra clothes" [42] | Morgan (V, excerpt only) | There is no issued convict uniform in my sources |
| Convict ads describe clothing "in great detail," with "more expensive fabrics" and more variety than for enslaved people, because some convicts brought clothes or bought new ones; changing clothes "was paramount to the runaway process" [43] | Carlyle House newsletter (V) | Convicts arrive in their own, varied, often worn clothes |
| Runaway convicts in iron collars: ads mention "neck rings, iron collars" for habitual runaways; a 25 September 1766 Maryland ad describes two convicts who "had Iron Collars on" [44] | NPS Hampton (V) | Collars only for runaways, not for every convict |
| Hunting shirts: first written use in the 1759 Augusta County inventory of John Smith, a soldier under Capt. William Preston; they grew from a smock tradition among English, German and Scots-Irish farmers and wagoners; split front, cape, fringe; developed in the Virginia backcountry and spread east later [41] | Hurst thesis, William and Mary 2013 (V) | Late-1750s frontier option only |
| "Split-front rifleman shirts were not yet in vogue" for 1753 to 1760; shirts are pullover, mostly natural linen, large checks acceptable; coats full-length wool or linen "just above knee"; hats plain black or brown low-crowned felt with a 4 to 5 inch brim, tight-weave straw, linen or wool workmen's caps, wool tuques; watch coats; women in working-class gowns, jackets and short gowns, plain linen caps, unlined red, blue or black cloaks [38] | NPS Fort Necessity guidelines (V) | The c. 1750 civilian base; conflicts with Hurst on the hunting shirt (see below) |

**Not found.** No opened source describes Ulster-specific dress, Palatine or Rhineland dress, or shipboard clothing and bedding. The Ulster and German variants below are inference (G) built on the evidence above, and are marked so. Open the Ulster American Folk Park, National Museums NI and Landis Valley collections before art is final.

**Conflict.** Hurst's thesis says hunting shirts begin in the 1750s along the Great Wagon Road; the Fort Necessity guideline says split-front rifleman shirts were not yet in vogue in 1753 to 1760. Both can be true if the garment was regional and rare before 1759. Use a smock or pullover shirt for c. 1750 and keep the hunting shirt as an optional frontier variant for the end of Act I [41][38].

### 6.2 Base garments (Act I)

| Garment | Materials | Colors | Construction and mesh notes | Conf. |
|---|---|---|---|---|
| **Shirt or smock** | Linen (tow, natural, checked); pullover; a loose knee-length frock on farmers and wagoners | Natural, white, blue-and-white check | As the section 1 shirt; smock cut untucked, almost knee length; shoulder seams off the shoulder; patched at elbows and cuffs | V [38][41][1] |
| **Waistcoat (sleeved)** | Wool or linen, plain working style | Drab, grey, brown, blue | Hip length; sleeves visible when no coat | V [38] |
| **Short or frock coat** | Wool or linen; coats stop just above the knee | Drab, brown, grey, blue | Fitted at the shoulder, loose below; worn, mended, often second-hand | V [38][1] |
| **Breeches or "trowsers"** | Wool, linen, leather; linen trousers with stockings in one piece in summer | Natural linen, brown, grey, buff leather | Knee-band breeches; summer trousers loose to the ankle | V [40][38] |
| **Stockings, shoes** | Knit wool yarn; leather shoes, single-soled when poor, tied or buckled | Grey, blue; black shoes | Hardest-worn items; holes darned; many go barefoot at work (women on farms) | V [40][1]; barefoot G |
| **Hat or cap** | Low-crowned felt; knit tuque or Monmouth-style cap; linen workman's cap | Black or brown felt; natural knit | Linen cap worn under the hat (Mittelberger) | V [38][39] |
| **Greatcoat, watch coat, blanket** | Wool | Blue and grey greatcoats most popular (Massachusetts inventories); watch coat in Fort Necessity guidance | Shipboard and winter layer; the blanket is the bed | V [1][38] |
| **Woman's shift, petticoats, bedgown or short gown, apron, handkerchief, linen cap, cloak** | As section 4 | Striped petticoats; check apron; red, blue or black cloak | Two petticoats at mid-calf, shift sleeves to just below the elbow, plain linen cap; Fort Necessity accepts jackets and short gowns for the 1750s although the 1775 Minute Man standards discourage them for New England | V [38][4][25] |

### 6.3 Variants

| Variant | Dress | Props | Conf. |
|---|---|---|---|
| **Ulster Scots-Irish man (protagonist option)** | Base set in tow or natural linen and drab, brown or grey wool, mended; one good coat or waistcoat kept for church and landing; felt hat. Presbyterian sobriety, no ornament. Many were young single men who borrowed their fare (about 90 shillings) [CL] | A bundle or small chest, a blanket, tools; a Bible; no musket until the frontier | G (Ulster markers); V for the base [38][CL] |
| **Ulster Scots-Irish woman (protagonist option)** | Base woman's set: linen shift, quilted or striped petticoats, bedgown or short gown, check apron, handkerchief, plain linen cap, red or grey cloak; shoes carried to save them | Spinning tools, a bundle, a child's cap | G; V for the base [38][25] |
| **German redemptioner man** | Base set with continental markers: short jacket or sleeved waistcoat, wide breeches, flat or round hat or knit cap, knit stockings. At the dock he is held aboard until bought; terms run up to the age of 21 for orphans, and he leaves service "entitled to a new suit of clothes" [39] | Chest, a hymnal or Bible, trade tools | G (markers); V for dues [39] |
| **German redemptioner woman** | Base woman's set with a laced bodice, kerchief and apron over a plain skirt, linen cap | A bundle, a child | G |
| **Convict man or woman** | Own clothes in varied, often worn fabrics; town-trade wear (coat, waistcoat, breeches; gown, petticoat, apron) rather than farm homespun; no issued uniform in my sources; iron collar only on a runaway [43][42][44] | Shackles shown only if the scene says so | V [43][44]; look G |
| **Landing in Philadelphia** | The same clothes, filthy from the voyage; Philadelphians wear "the English fashion," wigs, beaver hats, silver buckles, so arrivals look poor beside them (the contrast is my inference) [39] | Wharf crowd in prosperous dress | V [39]; contrast G |
| **Great Wagon Road and frontier** | Sleeved waistcoat and short coat or watch coat, linen smock, leather or linen breeches, wool leggings with a side seam from the mid-1750s (G for 1750), felt hat, shoes (moccasins disputed in the standards [38][32]); optional hunting shirt after 1759 [41] | Musket or fowler, powder horn, blanket, axe, flour sack | V [38][41]; leggings and moccasins disputed |

### 6.4 Wear and mesh notes

1. **Shipboard.** After weeks below deck: stained linen, creased wool, matted hair under caps, bare feet; the lice account says clothes and bodies were infested [39]. Use one dirty-and-mended texture variant of each base garment.
2. **Layers.** Skin out: shirt or shift, waistcoat or stays, coat or bedgown, outer layer (greatcoat, cloak), hat; four to five layers plus a bundle.
3. **Freedom dues.** The new suit at the end of service is a clean variant of the base outfit (a good moment for a reveal).
4. **Reuse.** The man is the section 1 civilian mesh in tow-linen and drab textures; the woman is the section 4 mesh without the fine gown. No new mesh is needed apart from the knee-length smock and an optional hunting-shirt overlay (section 5.1).

## 7. Act II clothing (brief)

| Group | Dress | Source and confidence |
|---|---|---|
| **Virginia Regiment (1754 to 1758)** | The color scheme is known but not the cut (a collector's article, search only); Washington's 1772 portrait shows the blue coat with red facings of the Virginia Regiment; by 1758 the old uniforms were worn out and the men wore Indian-style clothing (search only) | V [26] for the portrait; others search only |
| **Provincial rangers (1756 to 1759)** | Green, blue or brown wool coats in military or hunting styles, knit Scotch bonnets or round hats, white or checked linen shirts, wool Indian leggings secured with wool strips; no regular army coats or hunting shirts per the standard | V [32] (reenactor standard) |
| **Royal Americans (60th)** | A reconstructed coat in madder red broadcloth with royal blue bay lining and blue facings; a 1762 return lists coat with hooks and eyes, waistcoat, breeches, stockings and garters, shoes with buckles, and a "Hat with cockade, button, loop, & Hair string"; Bouquet noted worn-out coats; no regimental lace (search only) | V [31] |
| **Highland regiments (42nd, 77th, 78th)** | Kilt and plaid; sergeants' accounts mention plaids at Louisbourg; the 42nd's facings changed from buff to blue when it became royal in 1759 (search only); bonnet and regimental coat not documented on the NPS page | V [35]; others search only |
| **French marines and Canadien militia** | Troupes de la marine with medium-blue cuffs, waistcoats and turnbacks per a hobby painting guide (search only); the coat color is unconfirmed (my recollection is grey-white, G); French-style blue linen shirts for Canadien and Native impressions [32] | Search only; V [32] for shirts |
| **Native warriors, 1756 to 1759** | See section 5.6; white linen shirts, stroud matchcoat, breechclout, wool leggings, moccasins [32] | V [32] |

The 1768 Warrant postdates Act II; British regular dress for 1754 to 1763 has not been researched here (gap).

## 8. Act III role-segment variants (D-08)

ADR 0008 (D-08) adds short playable segments inside the Boston missions. Each costs one outfit and one face variant from the shared kit, so both are variants of existing base garments (sections 1, 2 and 4), not new sets. Event context is in `road-to-revolution.md` and `people.md`.

### 8.1 Free Black Bostonian petitioner, c. 1773 to 1774

**What the record says.** The freedom-petition campaign was led by "a group of Black men in Boston": a petition signed "Felix" on 6 January 1773, a circular letter to representatives and towns in April 1773, drafts in summer 1774, and a signed petition on 6 January 1777 (Lancaster Hill, Peter Bestes, Brister Slenser, Prince Hall and others) [45]. The source I opened does not say which signers were enslaved and which free. A search summary describes Bestes as an enslaved Boston resident at the time of the 1773 letter [search only].
**Flag for the lead (D-07).** Because ADR 0008 bars an enslaved playable role, the segment must put the player in a free Black Bostonian's place: a free laborer, sailor or craftsman who carries or prints the petition or stands with the petitioners. A free role with no named signer is a composite. A search summary says Prince Hall was freed in 1770 (search only); confirm before naming him.
**What the record shows about clothing.** No source I opened describes a free Black Bostonian's dress. The nearest evidence is the same Boston runaway ads as in section 1, which describe garments of enslaved people: "a brown Cloth Coat, dark velvet Waistcoat, white shirt, white linen Breeches, grey yarn stockings," shoes with pinchbeck buckles and "an old felt Hat" (Goree, 1774) and "a Cloth Coat, with Pewter Buttons, old Leather Breeches, a Tow Shirt, old Shoes with Silver plate Buckles" (Cato, 1774) [1]. Use these only as evidence for the types of garment, not for character, and never for a playable enslaved role.

| Variant | Base | Garments and colors | Props | Conf. |
|---|---|---|---|---|
| **Petitioner, delivering the petition** (best clothes) | Section 1 civilian man | Clean white linen shirt, plain neckcloth, dark wool coat and waistcoat (blue, brown or black), breeches, grey or blue yarn stockings, black buckled shoes, felt hat held in hand; hair natural, no wig | A folded paper or broadside | V for garment types [1]; arrangement G |
| **Laborer or dockhand** | Section 1 artisan | Check or tow shirt, short wool jacket or sleeved waistcoat, breeches or trousers, knit or felt cap, leather apron if a craft | Tool, rope, barrel | V [1][14] |
| **Sailor** | Section 2 sailor | Short jacket, check shirt, trousers, tarred hat or knit cap | Sea bag | V [1][14]; details search only [37] |
| **Domestic worker (male or female)** | Section 1 civilian man or section 4 woman | Better clean linen, a livery coat only if the record for a named household says so | Tray or basket | G |

**Face and posture.** Use a distinct face variant; give the figure the same posture and wear as the other working men of the set. No portrait of any named petitioner is in my sources. The 1773 frontispiece of Phillis Wheatley's *Poems* exists (Library of Congress item 2002712199, not opened); the art director should open it before any Wheatley appearance.

### 8.2 Woman boycotter and spinning-bee participant, c. 1768 to 1770

**What the record says.** Women formed the Daughters of Liberty in 1766; spinning gatherings are reported from December 1767 (one woman did her housework, rode two miles with her own wheel and spun from nine in the morning); women wore simple homespun gowns without British ribbons or laces, and a December 1769 Virginia report praised homespun as "public virtue and private economy" [46]. The NPS pamphlet adds that by 1770 ladies in many New England towns pledged homespun, that "the spinning wheel became a symbol of patriotism" and that spinning contests were held on town greens [1]. Search summaries place a Boston gathering of 45 to 50 women at a minister's house in May 1770 and a Lexington day of spinning in 1769 with 45 women (search only; the numbers and the minister's name need checking) [47].

| Variant | Base | Garments and colors | Props | Conf. |
|---|---|---|---|---|
| **Spinner (working or middling)** | Section 4 woman, 1760s styles: the open-front gown or the bedgown | Linen shift with sleeves to below the elbow; stays under a gown (jumps under a bedgown); two petticoats, one quilted or striped wool; a plain gown in brown, blue or white linen, or a striped linsey bedgown; check or white linen apron; large white handkerchief; lappet cap with a small ribbon; sleeves pushed up for work | Spinning wheel (flax or wool), flax or wool in a basket, a reel | V for the base [25][4]; wheel G |
| **Organizer (middling)** | Section 4 middling woman | The same layers in better cloth but visibly homespun (no imported ribbon or lace), white apron, silk-free cap trim, red or blue cloak for the street | A pledge paper, a ledger | V [46][25]; trim G |
| **Boycotter in the street** | Section 4 woman | As above with a cloak or hood for cold; a basket with homespun cloth rather than imported goods | Basket, cloth | G |

**Mesh note.** The skirts are the same bell; the visible difference is the lack of trim. The spinning wheel is a prop (the only new asset).

### 8.3 Reuse summary

Both segments reuse the section 1 man and section 4 woman meshes with new textures and face variants, and add one prop each: a petition or broadside, and a spinning wheel with a basket.

## 9. Per-outfit build list for the art pipeline

"Base" is the mesh family in section 9.2. Colors are the palette names in "How to use this doc." Props are separate attachable items.

### 9.1 Outfits

| Outfit | Base | Layers (skin out) | Materials | Colors | Props | Conf. |
|---|---|---|---|---|---|---|
| **Militia or minute man** | M1 civilian man | Shirt, waistcoat, frock coat or jacket, breeches, stockings, shoes, hat; gear layer | Linen, wool, felt, leather | Indigo blue, grey, brown, cloth colour; natural and check linen; black hat | Musket, cartridge box, powder horn, wooden bottle, knapsack, blanket, optional hatchet | V [1][5][9][10][11] |
| **Male civilian: farmer** | M1 | Shirt or frock, waistcoat, coat, breeches or trowsers, stockings, shoes, uncocked hat | As above, homespun | Brown, grey, blue | Hoe, bundle | V [1] |
| **Artisan or crowd member** | M1 | As farmer plus leather bib apron; short jacket | Leather, wool, linen | Brown, natural, check | Tools | V [1] |
| **Sailor** | M1 | Check shirt, short jacket, trousers, neckerchief, tarred or knit hat | Wool, linen, canvas | Blue, check, black | Sea bag | V [1][14]; details search only |
| **Gentleman or merchant** | M1 (fine textures) | Shirt, waistcoat, matched coat and breeches, wig or queue, silver buckles | Silk, fine wool, linen | Colors by taste | Cane, gloves | V [1] |
| **British regular, battalion** | M2 regimental coat | Shirt, waistcoat, coat, breeches, stockings, half gaiters, shoes, stock, cocked hat, belting; haversack, canteen, pouch | Madder wool broadcloth, bay lining, worsted lace, linen gaiters, leather | Body madder red; waistcoat and breeches white; facing and lace by regiment (9.3); white buttons | Musket, bayonet, pouch | V [2][3][18][20] |
| **British grenadier** | M2 plus wings | Battalion layers plus red shoulder wings with six loops | Same; bearskin cap 12 inches high | Black cap; wings red with white lace | Fusils for sergeants and flank officers | V [18][19] |
| **British light infantry** | M2 short coat | Short coat, red square-cut waistcoat, breeches, gaiters, shoes, leather or cloth cap, black slings | As battalion; leather cap | Red waistcoat; black slings | Horn, bullet bag, hatchet in sheath | V [3][2][21] |
| **Marines** | M2 | As battalion; flank caps as for light and grenadier | As battalion | Red coat, white facings [16][50] | As battalion | V caps [24]; V facing colour; lace G |
| **British officer, sergeant, drummer** | M2 plus add-ons | Scarlet or mock scarlet coat; gorget and sash; epaulettes; reversed drummer coat | Fine wool, gold or silver lace | Scarlet; mock scarlet; facing-colored coat for drummers | Sword, espontoon or halberd, drum | V [18][19] |
| **Female civilian, working** | M3 woman | Shift, stays, two petticoats, open gown or bedgown, apron, handkerchief, cap, cloak, stockings, shoes | Linen, wool, linsey-woolsey | Brown, blue, striped; check apron; red cloak | Basket, pocket, pincushion | V [25][4][1] |
| **Female civilian, middling or town** | M3 | As working plus better cloth, bonnet or hat, quilted petticoat | Worsted, silk trim, linen | Blue, scarlet, black bonnet | Fan (town only) | V [25][1] |
| **Act I Ulster Scots-Irish man or woman** | M1 or M3 | Base kit in tow linen and drab, patched | Linen, wool | Natural, drab, grey | Bundle, blanket, chest | V base [38]; look G |
| **German redemptioner** | M1 or M3 variant | Base with continental markers | Linen, wool | Natural, blue, brown | Chest | G markers |
| **Convict** | M1 or M3 | Own varied clothes, worn | Wool, linen | Varied | Irons only for a runaway | V [43][44] |
| **Frontier settler (c. 1750 to 1759)** | M1 plus M4 | Sleeved waistcoat, smock or hunting shirt, breeches, leggings, hat | Linen, wool, leather | Natural, leaf brown, grey | Rifle or fowler, horn, axe | V [41][38] |
| **Free Black Bostonian petitioner** | M1 | Best-clothes or laborer variant (section 8.1) | Wool, linen, leather | Dark blue, brown, black; white linen | Petition, broadside | V types [1]; look G |
| **Spinning-bee participant** | M3 | Section 8.2 | Linen, wool | Brown, blue, striped; no trim | Spinning wheel | V [25][46] |
| **Continental, 1775 to 1778** | M1 plus M4 | Civilian layers; hunting shirt; later regimental coat | Linen, wool | Leaf brown, blue, brown | Cartridge box, musket | V [26][14][27] |
| **Continental, 1779 on** | M2 (cut variant) | Blue wool coat, facings by region, smallclothes (linen or wool), black felt cocked hat | Wool, linen, felt | Blue; white, buff, red or blue facings | Musket, cartridge box, knapsack | V [26][27] |
| **German auxiliary** | M2 variant | Prussian-style coat; miter cap for grenadiers; jager green | Wool | Blue, white (Anhalt-Zerbst), grass green with crimson (jagers) | Musket | V [26][28] |
| **French, 1780 to 1781** | M2 variant | White wool coat with regimental facings | Wool | White; facings unconfirmed | Musket | V partial [26][29] |
| **Loyalist provincial** | M2 variant | Green coat (early), red (after 1778) | Wool | Green, red | Musket | V [26] |
| **Native ally or warrior (per nation)** | M5 trade-cloth kit | Shirt, breechcloth, leggings, matchcoat, moccasins; nation overlay | Linen, stroud, silk ribbon, silver | Blue, red, black stroud; white shirt | Per nation | V base [32][33][34]; overlays need sources |

### 9.2 Base mesh families (ADR 0007 reuse)

| ID | Mesh | Variants it covers | Recolor or mask inputs |
|---|---|---|---|
| **M1** | Man in shirt, waistcoat, frock coat, breeches, stockings | Militia, farmer, artisan, sailor, merchant, convict, emigrant, free Black petitioner, early Continental | Coat, waistcoat and breeches colors; wear and patches; hat swap |
| **M2** | Regimental coat with lapels, cuffs and turn-backs | British battalion, grenadier (wings), light (short skirts), Marines, officers, drummers (reversed), Continental 1779, German, French, Loyalist | Body, facing, lace stripe set, button decal; cap swap |
| **M3** | Woman in shift, stays, petticoats, open gown or bedgown, apron | Working, middling, spinner, organizer, emigrant, German, convict | Gown, petticoat, apron, cloak colors; cap, hat |
| **M4** | Knee-length smock with optional cape and fringe | Farmer's frock, frontier smock, hunting shirt | Natural, leaf brown, white; fringe on or off |
| **M5** | Native trade-cloth kit | Per-nation overlays | Matchcoat, ribbon, silver, leggings |

Face variants (D-08) are separate from garments; each role segment swaps a face and an outfit, nothing else.

### 9.3 British facing masks (from section 3.2)

| Facing | Regiments | Lace stripe set |
|---|---|---|
| Blue | 4th, 18th, 23rd | 4th wide blue center; 18th narrow blue inner; 23rd yellow, wide blue, red |
| Green (gosling green, pale yellowish) | 5th | Narrow red stripes on both edges |
| Yellow | 10th, 38th | 10th narrow blue outer; 38th red edges, yellow center |
| White | 43rd, 47th | 43rd red outer, black inner; 47th black edges, red center |
| Buff | 52nd | Orange inner, red V-worm outer |
| Red | 59th (uncertain) | Red outside center, yellow inside center |
| White | Marines | Not settled (section 3.7) |

## 10. Museum and extant-garment references

Status: **opened** means I read the page or file; **via [n]** means a source I opened cites it; **search only** means a search result named it and my fetch tool was refused (HTTP 403 or empty page). The art director should open each record and check dates and accession numbers before using it.

| Collection | Item | What it is good for | Status |
|---|---|---|---|
| Royal Collection Trust | RCIN 1085813, ffoulkes album: "Facings and lacings of the marching regiments of foot of the British Army, 1768" | The lace and facing patterns of all 70 regiments | Search only (403) [17][20] |
| Royal Library, Windsor Castle | The Lace Book, c. 1768 | Lace stripe samples | Opened via a transcription [20] |
| Colonial Williamsburg | Hunting shirts: the foundation reports only four survive; "new hunting shirts" article; man's coat and breeches 1770 to 1785 (object 108613); suit 1765 to 1780 (object 111820); great coat (object 9811); coats (objects 79410, 1706, 112626); waistcoat (object 66670); waistcoat Acc. 1971-1566 | Men's civilian coats, waistcoats, breeches, great coats; women's waistcoat | Search only (403); waistcoat 1971-1566 via [25] |
| Museum of Fine Arts, Boston | Stays 44.347 (1760s); quilted petticoat 59.454; silk hood 99.664.19; Copley, *Paul Revere* (1768) and *Watson and the Shark*; textile room for printed cotton | Women's undergarments and outerwear; men's dress and sailors | Via [25][1][MR 34]; records not opened |
| Museum of the American Revolution | "A Redcoat's Uniform" (officer's coat c. 1768); Jacob Latch's coat; linen hunting shirt c. 1780 to 1790; Hessian cap replica and plate | Officer's coat; Continental coat; later hunting shirt | Search only (403) |
| Smithsonian NMAH | Washington's uniform; Gansevoort regimental coat; reproduction Continental coat | Continental dress | Search only |
| Fort Ticonderoga | Cyrus Baldwin's coat (Boston Corps of Cadets, 1775); 1774 and 1777 British regular guidelines and von Germann watercolors | Cadet-company coat; British regular clothing | Guidelines opened [21][22]; coat search only |
| Philadelphia Museum of Art | Man's suit c. 1775 to 1785 (American, worn by George Mickle Fox), objects 45317, 138333, 139070 | Men's suits | Search only |
| Victoria and Albert Museum | Suit, English 1775 to 1785 (O13942) | Comparison for cut | Search only |
| Los Angeles County Museum of Art | Suit 1770 to 1790 (object 137361) | Comparison | Search only |
| Metropolitan Museum of Art | A military coat (object 155774) | Military coat comparison | Search only |
| Concord Museum; Lexington Historical Society; Minute Man NHP collections | Willard Buttrick's powder horn (donated 2018); Zachariah Tarbell's horn at Salem Maritime NHS | Militia equipment | Buttrick and Tarbell horns opened [11]; others not opened |
| Anne S. K. Brown Military Collection, Brown University | Verger's drawings of French soldiers, 1781 to 1784 | French uniforms | Via [29] |
| Ulster American Folk Park; National Museums NI; Landis Valley Village and Farm Museum | Emigrant and Palatine dress | Act I markers | Not opened (gap) |
| National Museum of the American Indian; Museum of the Cherokee People; Delaware Tribe and Haudenosaunee centers | Native clothing by nation | Overlays | Not opened (gap); a Hodinohsó:ni curriculum and the Delaware Tribe page were opened [33][34] |
| Prints | Paul Sandby and the "London Cries" series, 1750 to 1770; Amos Doolittle's Lexington and Concord plates; *The Recruiting Sergeant* (1769) | Working women's wear (via [25]); the Green and bridge | Via [25]; Doolittle via [LC 35] |

**Books cited by opened sources, not read:** Sharon Burnston's work on 18th-century clothing (credited by the Minute Man standards, search only); Linda Baumgarten, "Clothes for the People: Slave Clothing in Early Virginia" and Hew Strachan, *British Military Uniforms 1768 to 1796* (named by [43] and by a search result); Norah Waugh, *The Cut of Men's Clothes* and *The Cut of Women's Clothes* (named in the NPS pamphlet) [1].

## Uncertain / disputed

1. **Facings and linings.** The 1768 table (Curtis) is the source for facings; the 59th's entry is garbled; the 5th's facing is "Goslin geen" with no swatch (section 3.7), the Marines' facing is white from secondary sources and their lace is unsettled; the table's lining column is white for the 4th, 5th, 23rd, 38th and 43rd (R-23). A search summary of a Miscellany Book transcription gives the 5th "blue with a plain button-hole," which conflicts with the Lace Book's striped lace [17][20].
2. **Lace.** Windsor Lace Book samples came through a repro maker's transcription: stripe colors and positions only, no widths, weave or facing [20].
3. **What the flank companies wore.** Which coat (parade or cut-down), half or long gaiters, and the exact cap per regiment on 18 to 19 April are not documented in my sources; only "without knapsacks," haversacks and 36 rounds are [15][16][21].
4. **Militia gear.** Cartridge boxes, shot bags and blanket carriage are thin; the absence of haversacks and tin canteens rests on missing evidence. The current standards (adult men) specify a soft New England pouch with a 17 to 19 round block, a shot pouch with a block and an empty horn, and blankets in off-white, red, blue or drab; they are reenactor documents [36][9][10].
5. **Women.** Short gown versus open gown and mobcap versus lappet cap: the 1975 pamphlet, the current Minute Man standards, the Fort Necessity guidelines (which accept short gowns for the 1750s) and the 2017 guide disagree [1][4][25][38].
6. **Hunting shirt.** Hurst (first record 1759, backcountry) against Fort Necessity ("not yet in vogue" 1753 to 1760); Silas Deane's "dry or fading leaf" color and the four survivors are reported by secondary sources [41][38][26].
7. **Act I.** No opened source on Ulster, Palatine or shipboard dress; convict irons are documented for runaways (a 1766 ad), not for every convict; Parke is an Irish Quaker of 1725, Mittelberger a German of 1750 to 1754 [39][40][44].
8. **Act III segments.** No opened source on free Black Bostonians' dress; the petition signers' status is not given by [45]; the Prince Hall emancipation and the 1770 spinning bee at a minister's house are search only. The D-07 flag in section 8.1 needs a lead decision.
9. **Later outfits.** Virginia and Carolina facings conflict between [26] and [27]; the "brown coats in 1775" claim is search only; French facings, Loyalist units, Hessian brass caps, naval dress and Native overlays by nation are thin or search only [26][30][37].
10. **Hex values and palette.** Mine, from color names; not measured.
11. **Museum records.** Most object pages refused my fetch tool (section 10).

## Gaps and next steps

- **Open and check before final art:** the National Army Museum, Royal Artillery Museum and Royal Collection records for a 1770s Royal Artillery coat and the Marines' 1775 lace; the Royal Collection ffoulkes album and the Warrant's lining table; museum records for the Concord, Lexington and Colonial Williamsburg garments; Ulster American Folk Park, National Museums NI and Landis Valley for Act I; Wheatley's frontispiece; the Minute Man women's and men's standards (the men's page is opened here; the women's page was not available).
- **Not researched:** British regulars 1754 to 1763; naval officers; 1779 to 1783 Continental detail beyond coat and facing color; Native clothing for the Shawnee, Cherokee, Odawa, Wyandot, Mingo, Mohican, Mi'kmaq and Oneida women (tribal sources first).
- **Corrections owed to earlier docs (lead to authorize):** `lexington-concord.md` Forces and Uncertain list and `people.md` appearance notes carry the Coburn facings list that section 3.2 supersedes.
- **ADR 0007 and D-06, D-08 plan:** five base meshes (M1 to M5) plus face variants cover the whole list; props and textures are the extra cost.

## Sources

"Read" means I read the text; "fetched" means my fetch tool returned a summary; "search only" means a search result named it.

1. NPS Minute Man NHP, *Clothing for Ladies and Gentlemen of Higher and Lower Standing* (Marjorie Hicks, 1976): https://www.npshistory.com/publications/mima/clothing.pdf. Read.
2. NPS MIMA, British Regular Army impressions: https://www.nps.gov/mima/getinvolved/supportyourpark/authenticity-standards-for-british-regular-army-impressions.htm. Fetched.
3. NPS MIMA, "The British Soldier of 1775" (Roger Fuller, 2021): https://www.nps.gov/mima/learn/historyculture/the-british-soldier-of-1775.htm. Fetched.
4. NPS MIMA, standards for girls: https://www.nps.gov/mima/getinvolved/supportyourpark/minute-man-living-history-authenticity-standards-for-girls.htm. Fetched.
5. NPS MIMA, Living History Authenticity Standards (overview): https://www.nps.gov/mima/getinvolved/supportyourpark/minute-man-living-history-authenticity-standards.htm. Fetched.
6. NPS MIMA, Living History Standards FAQ: https://home.nps.gov/mima/getinvolved/supportyourpark/living-history-standards-faq.htm. Fetched.
7. NPS, knapsacks and blankets in 1775 (2023): https://www.nps.gov/articles/000/documentation-for-knapsacks-and-blankets-in-use-by-the-massachusetts-militia-in-1775.htm. Fetched.
8. NPS, Alexander Cain, blankets (2023): https://www.nps.gov/articles/000/-in-the-late-action-many-of-the-soldiers-lost-their-blankets-the-use-of-blankets-by-massachusetts-forces-in-the-spring-of-1775.htm. Fetched.
9. NPS, Cain, haversacks (2022): https://www.nps.gov/articles/000/-bread-and-provisions-on-a-march-why-massachusetts-militia-companies-did-not-carry-haversacks-on-the-eve-of-the-american-revolution.htm. Fetched.
10. Cain, "A Wooden Bottle Made With One Hoop" (2019): https://historicalnerdery01.blogspot.com/2019/02/a-wooden-bottle-made-with-one-hoop-why.html. Fetched.
11. NPS, Willard Buttrick powder horn: https://www.nps.gov/articles/000/willard-buttrick-powder-horn.htm; Tarbell horn: https://www.nps.gov/articles/000/powder-horn.htm. Fetched.
12. NPS MIMA, "The Militia and Minute Men of 1775": https://www.nps.gov/mima/learn/historyculture/the-militia-and-minute-men-of-1775.htm. Fetched.
13. NPS, Henry Cooke on wool, cotton, canvas and linen: https://www.nps.gov/articles/000/notes-on-wool-cotton-canvas-and-linen-by-henry-cooke.htm. Fetched.
14. Boston Tea Party Ships & Museum, "Uniforms of the American Revolution": https://www.bostonteapartyship.com/uniforms-of-the-american-revolution. Fetched.
15. Mackenzie, *A British Fusilier in Revolutionary Boston* (`lexington-concord.md` source 1). Read.
16. Coburn, *The Battle of April 19, 1775* (1912): https://archive.org/download/battleofapril00cobu/battleofapril00cobu.pdf. Read.
17. Curtis chapter and 1768 facings table, americanrevolution.org: https://americanrevolution.org/britisharmy1.html. Fetched.
18. Royal Clothing Warrant, 1768: https://fifedrum.org/crfd/1768.htm. Fetched.
19. Colours and Clothing Warrant, 1768: https://www.redsandrevs.co.uk/clothing-warrant-1768. Fetched.
20. Najecki, Windsor Lace Book transcription: https://www.najecki.com/repro/LaceBook/LaceBook.html. Fetched.
21. Fort Ticonderoga, 1774 British regular guidelines: https://www.fortticonderoga.org/wp-content/uploads/2023/11/1774-British-Regular-Guidelines-V-1.pdf. Read.
22. Fort Ticonderoga, British regulars 1777: https://www.fortticonderoga.org/wp-content/uploads/2023/06/British-Regulars.pdf. Read.
23. Hagist, flank companies of the 38th: https://redcoat76.blogspot.com/2009/12/flank-companies-38th-regiment-19-april.html. Fetched.
24. "British Marine Caps c. 1775," *My Brave Fusiliers!* (2024): https://bravefusiliers.blogspot.com/2024/12/british-marine-caps-c-1775.html. Fetched.
25. Larkin and Smith, Boston Massacre women's clothing guidelines (2017): https://cdn.shopify.com/s/files/1/0232/1497/files/Women_s_Guidelines_Boston_Massacre_for_web.pdf. Read.
26. Encyclopedia.com, "Uniforms of the Revolution" (Selesky): https://encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/uniforms-revolution. Fetched.
27. Army Heritage Center, "For Independence's Sake": https://armyheritage.org/?p=9931. Fetched.
28. ABT, "Hessians Auxiliaries": https://www.battlefields.org/learn/articles/hessians-auxiliaries. Fetched.
29. NPS WARO, "The Allied Armies": https://www.nps.gov/waro/learn/historyculture/the-allied-armies.htm. Fetched.
30. NPS Yorktown, French units: https://www.nps.gov/york/learn/historyculture/french-units-at-yorktown.htm. Fetched.
31. Heinz History Center, "Clothing the Royal Americans, Part Two" (2016): https://www.heinzhistorycenter.org/blog/fort-pitt-museum-clothing-the-royal-americans-part-two/. Fetched.
32. Fort Frederick SP, French and Indian War standards: https://dnr.maryland.gov/publiclands/Documents/FFSP_Authenticity-Standards-French-IndianWars.pdf. Read.
33. Deyohahá:ge, Hodinohsó:ni Art Lesson 11 "Clothing Styles": https://snpolytechnic.com/sites/default/files/docs/resource/11_haudenosaunee_arts_-_clothing.pdf. Read.
34. Delaware Tribe, "Lenape Clothing": https://delawaretribe.org/cultural-education/culture-and-language/lenape-clothing-3/. Fetched.
35. NPS Fort Stanwix, Highland regiments: https://home.nps.gov/articles/000/scottish-highland-regiments-in-the-mohawk-valley-1758-1760.htm. Fetched.
36. NPS MIMA, standards for adult men: https://www.nps.gov/mima/getinvolved/supportyourpark/minute-man-living-history-authenticity-standards-for-adult-men.htm. Fetched.
37. Search results on sailors' dress (Royal Museums Greenwich, Townsend's, USS Constitution Museum): search only.
38. NPS Fort Necessity, Living History Guidelines (2018, updated 2020): https://www.nps.gov/fone/getinvolved/living-history-guidelines.htm. Fetched.
39. Mittelberger, *Journey to Pennsylvania* (1898 translation): https://archive.org/stream/gottliebmittelbe00gott/gottliebmittelbe00gott_djvu.txt. Read.
40. Robert Parke to Mary Valentine, October 1725, National Humanities Center: https://nationalhumanitiescenter.org/pds/becomingamer/growth/text4/irishpennsylvania.pdf. Read.
41. Neal Hurst, "kind of armour, being peculiar to America": the American hunting shirt (thesis, William and Mary, 2013): https://nhsar.org/wp-content/uploads/2025/08/kind_of_armour_being_peculiar_to_Americ.pdf. Read in part.
42. Kenneth Morgan, "Convict Runaways in Maryland, 1745 to 1775," *Journal of American Studies* 23:2 (1989): https://www.cambridge.org/core/journals/journal-of-american-studies/article/convict-runaways-in-maryland-17451775/3E7B82EE3C01F71B274DD9E3CE21B5A4. Excerpt only.
43. Carlyle House, *Docent Dispatch*, October 2002: https://www.novaparks.com/sites/default/files/pdf/October%202002.pdf. Read.
44. NPS Hampton, "Indentured Freedom Seekers": https://www.nps.gov/hamp/learn/historyculture/indentured-freedom-seekers.htm. Fetched.
45. Grant Stanton, freedom-petition transcripts, *EAS Miscellany* (2024): https://web.sas.upenn.edu/earlyamericanstudies/2024/05/23/language-of-liberty. Fetched.
46. ABT, "The Daughters of Liberty" (Kate Egner, 2023): https://www.battlefields.org/learn/articles/daughters-liberty. Fetched.
47. Search results on 1769 to 1770 spinning bees and Black Boston occupations: search only.

48. Duncan, *History of the Royal Regiment of Artillery*, vol. 1 (1872): https://www.gutenberg.org/cache/epub/52258/pg52258.txt . Downloaded and searched (chapter XII on the 1741 to 1757 dress, the 1750 looping, the 1768 white waistcoats and breeches, the 1770 epaulettes, the 1765 colonels' discretion). A Victorian compilation from regimental records.
49. Rees, "The Great Neglect in Provideing Cloathing", note 30, citing Strachan, *British Military Uniforms 1768-96* (1975) pp. 275 and 282 and Katcher, *Encyclopedia of British, Provincial, and German Army Units 1775-1783* (1973) p. 24: https://revwar75.com/library/rees/neglect2.htm . Fetched; the two books were not read.
50. Wikipedia, "Uniforms of the Royal Marines" (cites Stadden, 1997, pp. 25 to 39; a lead only): https://en.wikipedia.org/wiki/Uniforms_of_the_Royal_Marines ; rootsweb, "Royal Marines": https://freepages.rootsweb.com/~ausnavy/history/Royal_Marines.htm . Fetched or search only.
51. His Majesty's Marines (British Marines) living-history group, "Uniform": http://britishmarines.blogspot.com/p/uniform.html . Fetched; a hobby source.
52. "Uniforms of the American Revolution, Officer, Royal Artillery, 1777" (a hobby page citing R. J. Marrion, Victoria Gallery cards, 1992): http://srcalifornia.com/uniforms/v1.htm . Fetched.
53. Royal Museums Greenwich, Royal Marines dress coat, pattern 1782 (UNI0015): https://www.rmg.co.uk/collections/objects/rmgc-object-71229 . Fetched (R-25: the record's owner is a Major General).
54. Royal Museums Greenwich, portrait of Major-General Arthur Tooker Collins of the Marines (record dated 1786, canvas inscribed 1784), which says UNI0014 and UNI0015 are dress coats and one is highly likely the coat shown, and that three coats of the 1782 pattern owned by Collins are in the collection: https://www.rmg.co.uk/collections/objects/rmgc-object-1150304 . Fetched. It does not describe facings.
55. American Battlefield Trust primary source, Gage to Lord Dartmouth, Boston, 25 June 1775, "Bunker Hill: 'To Acquaint Your Lordship of an Action on the 17th'": https://www.battlefields.org/learn/primary-sources/bunker-hill-acquaint-your-lordship-action-17th . Fetched; read through the tool's summary, short phrases only.
56. Richard Cannon (Adjutant-General's Office), *Historical Record of the Fifth Regiment of Foot, or Northumberland Fusiliers* (1838): https://gutenberg.org/cache/epub/55437/pg55437-images.html . Fetched; a regimental history compiled from the regiment's records.
57. Samuel Adams Drake, *Bunker Hill: The Story Told in Letters from the Battle Field by British Officers Engaged* (1875), which reprints Capt. Harris of the 5th, the 52nd's records, Clarke's narrative and casualty list: https://archive.org/stream/bunkerhillstoryt00drak/bunkerhillstoryt00drak_djvu.txt . Fetched.
58. American Battlefield Trust primary source, Lt. John Waller, 1st Battalion of Marines, 21 June 1775, "Bunker Hill: 'Very Fatal to the 1st Battalion of Marines'": https://www.battlefields.org/learn/primary-sources/bunker-hill-very-fatal-1st-battalion-marines . Fetched; read through the tool's summary.

Local docs: `[CL]` `colonial-life.md`; `[LC n]` `lexington-concord.md`; `[MR n]` `midnight-ride.md`; `[RR n]` `road-to-revolution.md`. Wikipedia surfaced leads only; the one exception is source 50, used for the Marines facing dates and flagged as a lead. Sun, moon and other computed figures are not used here.
