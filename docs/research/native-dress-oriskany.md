# Native dress and kit at Oriskany: art spec for M16 (MD-16d)

> **Status:** written 2026-12-10 by the historian-mission-designer for the art director and the Lead Architect. It covers only the Native people who appear in M16 (`docs/missions/m16-oriskany.md`, `src/missions/data/m16-oriskany.ts`). It follows `native-nations.md` 2.1 to 2.3 and 2.6 (sources only, no outreach; no nation reviewed this; the game never says one did; ADR 0011, 0022).
> **How to read it.** **V** = a page or PDF I opened this session returned the fact (cited by page or section). **S** = a source says it, but for another place or decade. **G** = the game's own choice, not a historical claim. **Gap** = I looked and no source I could open settles it. A V row can still be thin: the dress sources are general, not by nation.
> **Short version.** The sources support one plain Haudenosaunee trade-cloth kit for the men (linen shirt, breechcloth, cloth leggings, moccasins, a blanket carried or worn). They do not dress the Oneida, Mohawk and Seneca apart, they say almost nothing about hair or head wear in 1777, and they say nothing about Oneida women's dress in 1777. The spec uses the plain kit, shows no hair or head treatment as a fact, and keeps every face distinct. Nothing here needs a staging change beyond the distances already in the data (section 7).

## 1. Who fought on which side at Oriskany, 6 August 1777

| Nation | Side | In M16 | Basis (page or section) |
| ------ | ---- | ------ | ----------------------- |
| **Oneida** | With the Tryon County militia | `g-oneida` (6 shown), `g-oneida-scouts` (4), `han-yerry`, `tyonajanegen`; the player in the two Oneida segments | NPS lesson, Reading 2: "Oneida scouts out front and to the sides ... detected no enemy"; Reading 3: Hon Yerry "fought alongside his wife for the Rebel militia". NPS "The Oneida Nation in the American Revolution": a party of Oneida "acting as scouts" fought; Han Yerry, his wife and son "distinguished themselves". Oneida Indian Nation, Hanyery page: the Oneidas fought "the British and Tory Indians to a standstill" with the militia. V |
| **Tuscarora** | The Americans' side as a nation (NPS lesson, Reading 1; Onondaga Nation chronology, 6 Aug 1777) | Not shown. No source opened places Tuscarora fighters at Oriskany | V for the nation's side, Gap for any person on the field |
| **Mohawk** | With the Crown (Sir John Johnson, Butler's Rangers and others commanded the force) | `g-mohawk-1`, `g-mohawk-2` (5 each) | NPS lesson, Reading 2: about 800 Native allies "mostly from the Mohawk and Seneca"; the rear guard that fled was "followed and attacked by Joseph Brant and other Mohawks"; "Brant's men engaged in hand-to-hand combat, using knives, hatchets, clubs, and spears". Oneida Indian Nation, Hanyery page: Brant "had about 50 or 60 Mohawks in this battle" (a 1778 account). V |
| **Seneca** | With the Crown | `g-seneca-1`, `g-seneca-2` (5 each); `old-smoke`, `cornplanter` | NPS lesson, Reading 2: "the Seneca Tories attacked"; Crown-side losses were "particularly the Senecas". NPS "Siege 1777: The British Allied Forces": Old Smoke and Cornplanter elected co-leaders of the Six Nations forces. Dictionary of Canadian Biography (Old Smoke): they "were all present". V for presence, Gap for where they stood |
| **Cayuga** | With the Crown, as a nation | **No Cayuga figure or group.** No source opened names a Cayuga person or group on the field | NPS lesson, Reading 1: the Mohawk, Onondaga, Cayuga and Seneca nations "chose to support Great Britain". Onondaga Nation chronology, 6 Aug 1777: "Mohawks, Onondagas, Cayugas, and Senecas fought on the British side." The nation is named in the History Notes limit and the closing line; the captions name only Mohawk and Seneca. V for the nation's side, Gap for the field |
| **Onondaga** | With the Crown, as a nation | Not shown, same reason as the Cayuga | Same two sources. V / Gap |

**Limits that bind the art.** The NPS lesson also says both sides "counted among their forces members of all six nations", and the Park Service says individuals within each nation took different sides. So a Seneca or Mohawk label on a figure is the game's placement of "mostly" those nations (G), and one Oneida figure beside a Mohawk one is not an error in the sources. Nobody on the map is shown as a Cayuga, Onondaga or Tuscarora.

## 2. What the sources document

| # | Fact for the art | Source and place | Tag |
| - | ---------------- | ---------------- | --- |
| 1 | "During the late 1700s, English linen shirts, silver ornaments, cloth leggings and a robe made from a blanket were very popular" among the Haudenosaunee; woven cloth replaced leather, glass beads and silver replaced quillwork | Six Nations Polytechnic, Deyohahá:ge Indigenous Knowledge Centre, "Hodinohsó:ni Art Lesson #11: Clothing Styles", pp. 2 and 3 (the page shows Brant's portrait) | V, general (the Haudenosaunee, not a nation or a battle) |
| 2 | Basic male elements: shirt, breechcloth, leggings, arm bands, leg garters. The breechcloth in the lesson is "decorated with ribbon work, bead work and silver brooches"; leggings were straight or close fitting, with the centre seam in front | Same lesson, pp. 7, 9 and 10 (a modern teaching text, undated for these items) | V, general; the seam position conflicts with row 8 |
| 3 | "18th century depictions often focus on warrior's dress ... many images were not from eye witness accounts, so features were exaggerated, like the headdress" | Same lesson, p. 3 | V |
| 4 | Mohawk Valley customers of the trader Jelles Fonda (account books 1758 to 1763 and 1768 to 1775; 106 customers, "the majority" Mohawk, with Onondaga, Oneida, Cayuga and Seneca too) bought "breech clouts, leggings, colored calico shirts and moccasins", items made for Iroquois consumers, and mostly raw cloth and blanketing to rework; they "remained resolutely disinterested" in shoes, thread stockings, gowns and breeches | Maeve E. Kane, "Shirts Powdered Red: Iroquois Women and the Politics of Consumer Civility, 1614-1860" (Cornell PhD, 2014), p. 175 | V, the best local evidence; a trader's ledgers show what was bought, not how it was worn. It conflicts with the Fort Ticonderoga standard (p. 3), which calls "cotton calico or plaid shirts" unacceptable for a 1756 impression; the spec uses white linen for most and calico for a minority |
| 5 | Early 1700s Mohawk buyers (Wendell ledger, 1694 to 1724) bought shirts often and preferred cloth yardage and blankets, "the continuance of traditional unshaped clothing like matchcoats, wrapped skirts and breechclouts" (Kane's inference) | Kane, p. 77 | S (earlier by two generations) |
| 6 | Albany and the Mohawk Valley traders made ready-to-wear stockings and strouds "to the specifications of Native consumers"; women's fingerweaving and beadwork decorated garters and bands | Kane, p. 98 | S |
| 7 | Late 1778: Peter the Oneida told the New York Commissioners "it will be extremely difficult for us to procure clothing", and that the other nations mocked the Oneida for it. Guy Johnson (1782) said blankets and leggings had become "absolutely necessary" | Kane, pp. 155 and 158 | V for 1778 and 1782. A caution: do not overdress the Oneida with silver and finery |
| 8 | NPS Fort Necessity guidelines (the 1750s Ohio country, a living-history rule set, not 1777): shirts "natural or dyed linen with or without ruffles; block prints and checks acceptable"; "Leather breechclouts are not acceptable"; leggings "wool or brain tanned leather with a side seam only"; headwear that is acceptable includes a modest feathered roach, a quilled headband, tricorn hats and headscarves; "Plains" imagery is unacceptable. Women: wool petticoats "dyed red or blue as most common", leggings, centre-seam moccasins, blankets "natural or dyed red, blue or black", and hair "tied or twisted to correct style of Nation" | nps.gov/fone/getinvolved/living-history-guidelines.htm, "Men's Clothing (Part I)", "Hair and Headwear (Men)", "Women's Clothing (Part II)", "Accessories and Hair (Women)" | S (another place and twenty years earlier; interpretive rules, not primary evidence) |
| 9 | Sir William Johnson's 1756 goods list: stroud cloth "for making breechcloths and matchcoats", men's ruffled shirts, wool gartering, laced beaver hats, green waistcoats; the same page quotes a 1756 captive's account of a painted man in a brown coat | Fort Ticonderoga, "British Native Allies" (PDF), pp. 1 and 2 | S (1756, Johnson's allies; the nation is mostly Mohawk but not stated) |
| 10 | Hanyery "stripped off his outer clothing to fight 'Indian style'" (the Oneida Indian Nation's own inference from his widow's report that he lost two blankets); he "had a sword hanging by his side, indicative of his rank as a captain or war leader"; he was "on horseback" in the newspaper report; his wife "on horseback, fought by his side, with pistols" | Oneida Indian Nation, "The Oriskany Battle of Oneida Hanyery and Mohawk Joseph Brant" (the Nation's own page) | V, with the Nation's inference marked as inference |
| 11 | Tyonajanegen "prepared two pistols", fought alongside her husband and reloaded his weapon; "had gained a reputation as an excellent rider". The page says nothing of her clothing | NPS, "Tyonajanegan or Two Kettles Together" | V for kit, Gap for dress |
| 12 | The only 1776 portrait of a Mohawk man I found, Karonghyontye (David Hill), painted in London for Guy Johnson, shows "a black and red feathered headdress" on "his shaven head", ears "split and bound with silver wire", and a quill-wrapped pipe. The story says West seems more interested in the objects than the likeness | National Gallery of Art, "Bringing Mohawk Chief Karonghyontye out of Benjamin West's Shadow" (read through Google Arts & Culture; the NGA site itself returned 403), section "An unequal alliance" | V that the portrait shows it. **Not** evidence of what a fighter wore at Oriskany: one sitter, one diplomatic setting, and row 3 warns about exactly this |
| 13 | The NPS Oneida article's photograph shows "an Oneida living historian in traditional clothing": a red cape, a yellow-striped vest, "feathers adorning his head" and leather leggings | NPS, "The Oneida Nation in the American Revolution", image alt text and caption (credit M. Hutchko) | V that the picture exists. A modern interpretation. **Do not copy it**: it carries no 1777 source and its feathers and leather leggings conflict with rows 3 and 8 |
| 14 | The weapons recorded: Seneca war chief Blacksnake, dictated years later: "We had tomahawks and a few guns"; the NPS lesson: "knives, hatchets, clubs, and spears"; Daniel Claus (1778) has Brant "making great slaughter chiefly with spears and lances" | NPS lesson, Reading 2; Oneida Indian Nation, Hanyery page | V; treat the lists as the sources' words, not an inventory |

## 3. The spec

### 3.1 One shared kit (all Native men in M16), V where marked

Name it for what the sources support: a **Haudenosaunee trade-cloth kit**, not a "Native" kit. The nation label (Oneida, Mohawk, Seneca) is the name on the figure, never a costume difference.

| Item | Spec for the art | Basis | Confidence |
| ---- | ---------------- | ----- | ---------- |
| Shirt | Long linen shirt, mostly white or undyed, some in a plain check or a printed calico (about 1 in 4). Full sleeves, open at the neck, hem to mid thigh. Sweat-darkened and dirty by the afternoon. No ruffle on the fighters | Rows 1, 4, 8 | V general; the mix of calico is from row 4, the checks from row 8 |
| Breechcloth | Plain dark stroud (blue, black or red) or undyed wool, ends over a belt. No ribbonwork, bead or silver brooch on the fighters | Rows 2, 8, 9 | V; the decoration in row 2 is left out on purpose (G: a fighter's plain working cloth) |
| Leggings | Wool broadcloth, dark blue, black or red, garter-tied below the knee, with a **side seam** (see conflict in row 2). A plain edge, no fringe, no beadwork. Mud-stained | Rows 1, 4, 8 | V general, S for the seam |
| Garters | Plain woven wool bands, one or two colours | Rows 6, 8, 9 | S |
| Moccasins | Soft leather, centre-seam or pucker-toe, worn and dark | Row 8; Fort Ticonderoga p. 2 | S |
| Blanket or matchcoat | A wool blanket (undyed, red, blue or black), **carried rolled across the body or lashed at the belt, not worn** in the August heat. A few figures wear one over a shoulder before the fight starts | Rows 1, 5, 10 (two blankets lost; he fought with his outer clothing off) | V general, G for "carried" |
| Silver | At most one plain silver arm band or brooch on about 1 in 4 figures. No gorget, no medal, no laced coat, no ear wire, no nose ornament | Row 1 for silver; rows 7 and 12 are the reasons for restraint | V general, G for the limit |
| Belt and pouches | A leather or wool belt; a leather shot pouch and a powder horn on a cord | Group loadout in the data; Fort Ticonderoga p. 2 | G |
| Colour | Muted from use. Reds and blues are cloth colours in the sources; no dayglow, no matching sets | Rows 8, 9 | S |

### 3.2 Oneida men with the militia (`g-oneida`, `g-oneida-scouts`, the Oneida segment player)

The shared kit, worn plainly. The Oneida were short of cloth by late 1778 (row 7); keep them plainer than the Mohawk, with less silver (none on the scouts). Same kit as the Crown-side men: friend and foe are told apart by the side markers and the name label, never by clothes.
- **Player in the Oneida segments.** First person: forearms in linen shirt sleeves with the cuffs turned back (the arms glb follows the outfit; `armsForOutfit`). The player can be a woman (`sex: 'choice'`), who wears the woman's cut in 3.4. No hand paint, no armband, no wampum.
- **Oriska** is a village "composed mostly of Oneida" (Oneida Nation of Wisconsin note) and Han Yerry had a frame house and barn (NPS); there is no village on the map (data, section 1.1).

### 3.3 Han Yerry (`han-yerry`)

The shared kit with these changes, all from row 10 or G where marked.
- **No coat or blanket on him** at the circle: "stripped off his outer clothing to fight", shirt only (V, the Nation's own inference).
- **A sword at his side** on a belt (V, "indicative of his rank as a captain"), a hatchet in the belt and the trade gun. The data has him on foot at the circle although the newspaper report has him on horseback; the History Notes limit now says so (section 5).
- **Right wrist wrapped** in a linen strip once wounded (G: the wound is documented, the dressing is not). Nothing graphic is shown.
- No rank coat, no hat with lace, no gorget (no source gives him any).

### 3.4 Tyonajanegen, the one woman (`tyonajanegen`), and the woman's cut for the player

**This is the thinnest row in the spec.** No source I opened describes the dress of Oneida women in 1777: the NPS page is silent (row 11), the Oneida Indian Nation page is silent, the Six Nations Polytechnic lesson has no 1770s women's dress (its women's section starts with "Once, all clothing was made from animal hides, fur robes or woven fibers" and shows an 1850s Seneca dress, p. 24). What can be said is general: Haudenosaunee women's dress followed the same trade cloth as the men's (row 1), Mohawk Valley buyers kept wrapped skirts and blankets (row 5), and the 1750s Ohio rule set has women in wool petticoats, leggings, moccasins and blankets (row 8).
- **Spec (G, provisional):** a long linen shirt or short gown, a plain wool wrapped skirt to mid calf in dark blue or red, wool leggings with garters, soft moccasins, hair as in section 4, no jewellery, a blanket rolled at the saddle or belt. No ribbon pattern, no brooch array, no overdress, no calico flowers: none is sourced for her place or year.
- **Kit (V):** two pistols and a gun (NPS "two pistols"; Oneida Indian Nation "a gun"), a powder horn. The accounts differ on whether she loaded his gun on foot or while he was on horseback; the data shows her on foot beside him.
- **Face.** A distinct, adult face (born about 1740 per the NPS page; she was in her thirties). No portrait of her exists in the sources I opened; the Troiani painting on the NPS page is a modern illustration, not evidence, and its likeness is not copied.
- **Player cut.** `haudenosaunee-trade-cloth-f` is the same kit with the wrapped skirt and the shirt as a short gown; the same restraint. It is visible only in shadows and reflections in first person.
- **No other woman or child is placed** in M16. Molly Brant is told by the narrator only.

### 3.5 Mohawk and Seneca fighters on the Crown side; Old Smoke and Cornplanter

- **The same shared kit.** No source dresses a Mohawk apart from a Seneca in 1777. Mohawk Valley buyers are the best-evidenced group (row 4); the Seneca figures are the Mohawk Valley kit and nothing more, and that is a limit, not a finding.
- **Weapons.** Trade gun and powder horn on every figure (the engine fires them). Add a hatchet and a knife in the belt, and on the Mohawk groups a short lance or spear on about one in five figures (rows 14 and the NPS lesson: Brant's men used "spears"). Blacksnake says "a few guns" (a Seneca recollection, years later), so a gun on every figure is the game's simplification, and the History Notes dress limit says so.
- **Old Smoke and Cornplanter.** The shared kit, no mark of rank, no coat, no medal (G: no source dresses either). No portrait of either from 1777 was opened, so no likeness is made and no age is given beyond "an experienced war captain" in the NPS page. Distinct faces from the pool. They stand in cover on the north rim, 45 m or more from the player's road.
- **Paint.** Sources document ochre, red most common and black next, for the 1750s Ohio country (NPS Fort Necessity), and vermilion and verdigris for a 1756 man (Fort Ticonderoga p. 2). Nothing describes the face or body of any person at Oriskany in 1777. The art leaves paint out. That is the game's choice and the History Notes say so: it is not a claim that no one at Oriskany wore any.

### 3.6 Cayuga and Onondaga

Not depicted. If a later change adds one, it is the same shared kit with a Cayuga name label and it needs a source that places a Cayuga person on the field; none of the sources opened does.

## 4. Hair and head

- **Sources.** Row 8 documents, for the 1750s Ohio country, scalp locks, feathered or deer-hair roaches, quilled headbands, headscarves and tricorns. Row 12 shows one Mohawk man in London with a feathered cap on a shaved head. Row 3 says feathered headdresses in 18th-century images are often exaggerated. No source I opened describes hair or head wear for an Oneida, Mohawk or Seneca at Oriskany in 1777: **Gap**.
- **Spec (G, the least-assertive default).** Bare heads, natural dark hair, worn tied at the nape or cut short, varied from figure to figure. About 1 in 4 wears a plain round or cocked hat or a plain cloth headscarf (documented as trade goods and as headwear: rows 8 and 9). **No roach, no scalp lock, no shaved head, no feather, no headband, no horsehair, no ear or nose ornament.** The same rule for the woman (hair tied back, plain).
- **Why not the documented 1750s roach.** It is another place and twenty years earlier, and one portrait or one rule set must not stand for a nation. A roach would also read, in a ravine ambush, as the stock figure the guidelines forbid.

## 5. What the art can and cannot honestly show

**Can show.** Plain working dress built from the trade-cloth items the sources name; two named Oneida people with the acts the sources record (a sword and a wrapped wrist, two pistols and a horse); men of three named nations in the same kit, labelled by nation; distinct faces; the militia and the Loyalists in their own dress beside them.

**Cannot show (no source), and why it is a limit and not a claim.** Which nation wore what; hair, head covering, paint, tattoos or ear and nose ornament in 1777; Oneida women's dress; any 1777 rank marker for Han Yerry, Old Smoke or Cornplanter; a likeness of any named person. Leaving these out is not a statement that people at Oriskany had none of them. It is the line between what the sources support and what the game would be inventing.

**Never.** War paint as a villain mark; a feathered headdress or a war bonnet; fringe-and-buckskin "generic Indian" costume; leather breechclouts (row 8); Plains imagery; modern regalia, ribbon shirts, gustowehs, beaded kilts or sashes (the lesson dates those to the Revolution contact with Highlanders but gives no 1777 evidence, and the sash and kilt pages are 19th century); a drum, whoop or Native music cue; scalping or any trophy prop; a gesture, walk or camera angle that makes a nation read as menacing or as scenery; a composite "Indian". Native figures are shown with the same restraint, the same morale and the same scripted losses as the militia (data, section 8.2).

## 6. Ids for art and data (replaces `native-man`, `native-woman`, `native-trade-cloth`)

The three generic ids in M16 are renamed so no id says "Native" for a nation. One body and one outfit under all of them; the face pools carry the variety, and a nation id never means a nation face (NN 2.6: a distinct face for every figure, never a template).

| New id | Replaces | Used by (data) | Build |
| ------ | -------- | -------------- | ----- |
| `oneida-man` | `native-man` | `g-oneida`, `g-oneida-scouts`, `han-yerry` | Shared kit (3.1), male pool heads |
| `oneida-woman` | `native-woman` | `tyonajanegen` | The woman's cut (3.4), female pool heads |
| `seneca-man` | `native-man` | `g-seneca-1`, `g-seneca-2`, `old-smoke`, `cornplanter` | Shared kit |
| `mohawk-man` | `native-man` | `g-mohawk-1`, `g-mohawk-2` | Shared kit; the short lance prop on about 1 in 5 |
| `haudenosaunee-trade-cloth` | `native-trade-cloth` | `seg-oneida-sweep`, `seg-oneida-word` (role outfit) | Shirt, breechcloth, leggings, moccasins, rolled blanket; first-person arms: linen sleeves |
| `haudenosaunee-trade-cloth-f` | none | the woman's cut for the same roles when the player chooses a woman | Needs a row in `SEX_OUTFIT_VARIANTS` (`src/gameplay/mission/player-look.ts`: `'haudenosaunee-trade-cloth': { female: 'haudenosaunee-trade-cloth-f' }`, an engine-owned file, not edited here) |

Until art builds the pools, `STAND_IN_POOLS` in `src/gameplay/npc/looks.ts` has no entry for any of these (the stand-in test asserts a missing Native pool returns null, on purpose, so a placeholder is never mistaken for a person). Do not map them to `militia-man` or `civilian-farmer`: a farmer's coat on an Oneida scout is the wrong look. Either build the six pools above, or, as a stopgap, ask the Lead to allow a stand-in that is the shared kit with plain heads.

## 7. Staging (no further change needed; reasons)

- **Crown-side figures** spawn in cover on the rims and behind the column, about 35 to 50 m from the player's road; Old Smoke and Cornplanter about 50 m. At that distance the shared kit and the name label are enough, and no close shot of a Crown-side Native face is scripted (`c-end` looks at the hill from 14 m up and about 100 m off). `ambush-from-cover` can close the distance in play, so the kit must also hold up at 10 m, which is why it is plain rather than detailed.
- **At the circle** the Oneida are within a few metres of the player. The plain kit is the best-supported item in this spec for them; the thin items (hair, women's dress) are left plain, not decorated.
- **If the art director cannot build a plain, respectful pool in time**, the fallback is not a grey capsule and not a stand-in farmer: cut the Crown-side groups to a smoke-and-muzzle-flash presence (sound and flashes from the rims, no bodies in the view range beyond 40 m), keep the four named Oneida people and the Oneida group, and tell it in the narrator lines that already exist. The data does not make that cut now.
- **No Native person speaks**, so no close-up lip-sync is needed for any of these figures.

## 8. Gaps this spec cannot close (for the History Notes and a later pass)

- Dress by nation (Oneida, Mohawk, Seneca, Cayuga) in 1777.
- Hair, head wear, paint, ear and nose ornament at Oriskany.
- Oneida women's dress in 1777; any child's.
- Whether the Oneida were plainer or finer than the Mohawk that summer (row 7 is 1778).
- A primary-source description by a witness of the Native fighters at Oriskany (a militia, Loyalist or Crown officer's letter). I did not find one I could open; the Draper manuscripts and period letters in the New York State Library are the places to look.
- The seam position of leggings (row 2 versus row 8).
- Museum objects of known Mohawk Valley provenance for 1770s dress: none was opened. A museum collection check (for example the New York State Museum, Fenimore, the Mohawk Valley museums) is the next source to read; it is not an outreach to a nation.

## 9. Sources used, with where to look

1. National Park Service, Teaching with Historic Places, "The Battle of Oriskany: 'Blood Shed a Stream Running Down'", https://www.nps.gov/teachers/classrooms/upload/TwHP-Lessons_79oriskany.pdf, Readings 1 to 3. V.
2. Six Nations Polytechnic, Deyohahá:ge Indigenous Knowledge Centre, "Hodinohsó:ni Art Lesson #11: Clothing Styles" (Rick Hill and Roxanne Sky, 2012), https://snpolytechnic.com/sites/default/files/docs/resource/11_haudenosaunee_arts_-_clothing.pdf, pp. 2 to 4, 7 to 10, 24. V (a Haudenosaunee educational publication; general, not nation by nation).
3. Maeve E. Kane, "Shirts Powdered Red: Iroquois Women and the Politics of Consumer Civility, 1614-1860", PhD dissertation, Cornell University, 2014, https://ecommons.cornell.edu/server/api/core/bitstreams/a97a0b31-10a0-4ca0-b465-6148064c9874/content, pp. 77, 98, 155, 158, 175. V (a historian's study of trade records).
4. National Park Service, Fort Necessity, "Living History Guidelines", https://www.nps.gov/fone/getinvolved/living-history-guidelines.htm. S (1750s, Ohio country).
5. Fort Ticonderoga, "British Native Allies", https://fortticonderoga.org/wp-content/uploads/2019/06/British-Native-Allies.pdf, pp. 1 and 2. S (1756).
6. Oneida Indian Nation, "The Oriskany Battle of Oneida Hanyery and Mohawk Joseph Brant", https://www.oneidaindiannation.org/the-oriskany-battle-of-oneida-hanyery-and-mohawk-joseph-brant (the Nation's own page). V.
7. National Park Service, "Tyonajanegan or Two Kettles Together", https://www.nps.gov/people/tyonajanegan-or-two-kettles-together.htm; "Tewahangarahken (Han Yerry Doxtader)", https://www.nps.gov/people/tewahangarahken-han-yerry-doxtader.htm; "The Oneida Nation in the American Revolution", https://www.nps.gov/articles/the-oneida-nation-in-the-american-revolution.htm. V.
8. Onondaga Nation, "A Chronology of Major Events Affecting the Onondagas Before and After the American Revolution, 1763 to 1832" (the Nation's own page), https://www.onondaganation.org/history/2012/a-chronology-of-major-events-affecting-the-onondagas-before-and-after-the-american-revolution-1763-1832/, entry for 6 August 1777. V.
9. National Park Service, "Siege 1777: The British Allied Forces", https://www.nps.gov/fost/blogs/siege-1777-the-british-allied-forces.htm; Dictionary of Canadian Biography, "Kaieñˀkwaahtoñ (Sayenqueraghta) (Old Smoke)", https://www.biographi.ca/en/bio/kaienkwaahton_4E.html. V.
10. National Gallery of Art, "Bringing Mohawk Chief Karonghyontye out of Benjamin West's Shadow", https://www.nga.gov/stories/articles/art-close-bringing-mohawk-chief-karonghyontye-out-benjamin-wests-shadow (the NGA site refused the request; text read through https://artsandculture.google.com/story/NwUh1_HZ5oJOQw). V for what the portrait shows.
11. Not opened or not used for dress: Wikipedia (no use); NMAI and museum catalogues of 1770s Mohawk Valley objects (not opened); the Oneida Nation of Wisconsin note (no dress).

No nation reviewed or approved this spec, and nothing in the game says or implies that one did.
