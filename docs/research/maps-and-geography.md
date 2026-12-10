# Maps and geography: location sets, period maps, elevation data

Status: first complete pass (R-11, historian-mission-designer-B), 2026-12-03. Scope follows ADR 0007 and ADR 0008: about 24 missions (3 / 3 / 3 / 5 / 5 / 5 by act), 8 to 15 minutes each, maps of 0.5 to 1 km2, about 10 shared location sets.

## Summary

- **What this is.** The candidate location sets for the level team and R-12: real places, year, terrain, landmarks, a 0.5 to 1 km2 crop for each, free map and elevation sources with licence status, and vegetation cover by season.
- **Count.** 13 candidates in the table (Section 1). Section 8 folds them into 10 sets plus one optional (Quebec) that is the first to cut.
- **Slice crops trimmed.** The slice battle docs propose 1.4 to 2.0 km2 maps. Section 3 gives crops of 0.77 to 0.96 km2 with coordinates: Boston and Charlestown (0.96), Lexington Green (0.91), North Bridge (0.80), Meriam's Corner (0.77), plus a small Capture Site strip.
- **Biggest finding for the slice.** The NPS North Bridge landscape inventory and Malcolm's 1985 land-use report (both read in full) give a 1775 field, wall, orchard and woodlot pattern that is much more open than today. Do not take tree cover from modern lidar surface models.
- **Act I and Act II.** The Act I backcountry and the Act II western Pennsylvania frontier can share one art kit. Sharing terrain too is possible only if the Act I mission moves to the Laurel Highlands near Gist's 1753 settlement (Section 4.4). That is an R-13 decision, set out with the cost of each option.
- **Where the modern landscape is gone.** Boston and Charlestown (landfill), the Monongahela field (Braddock, Pennsylvania), lower Manhattan, the Philadelphia waterfront, and Anse-au-Foulon at Quebec. These need reconstruction from period maps, not from the DEM.
- **Honesty.** Many map pages refused my fetch tool (Library of Congress 403, Leventhal certificate error, hmdb 403). Those sources are marked S (search result only). Coordinates not taken from an NPS or museum page are tagged G and need a GIS check.

## How to read this doc

- **Source tags.** `[n]` points to the numbered list at the end. **O** = I opened and read the page or file. **S** = known only from a search-result summary; open it before you rely on it. **G** = my inference or general knowledge, not from an opened source. A tag on a line applies to the whole line.
- **Areas.** I computed crop areas from the stated latitude and longitude edges (1 deg latitude = 111.2 km; longitude scaled by cos of latitude). A crop is "axis-aligned" unless I say "rotated". The engine can rotate a crop, so a long, thin site fits a smaller area in a rotated box.
- **Coordinates.** Decimal degrees, WGS84. Coordinates from NPS or museum pages are marked; the rest are rounded and good to about 100 m at best (G). Use them to place the DEM window, then adjust against the period map.
- **Scope.** ADR 0007: map core 0.5 to 1 km2 (the validator warns outside 0.25 to 1.5 km2), about 10 shared location sets, location-set pack budget 10 MB Low and 30 MB High. ADR 0008: missions split 3 / 3 / 3 / 5 / 5 / 5. This doc does not choose missions; "could reuse" lines list possibilities from the research docs.
- **Dates.** New Style, as in `timeline.md`.
- **Related docs.** `battles/midnight-ride.md`, `battles/lexington-concord.md`, `french-and-indian-war.md`, `colonial-life.md`, `timeline.md`, `road-to-revolution.md`, `native-nations.md`.

## 1. Candidate location sets (table)

Rows are ordered by first use in the campaign. "Crops" are the 0.5 to 1 km2 windows I propose; details for the slice sets are in Section 3 and for the rest in Sections 4 to 6. "Change" is how far the modern ground departs from the period ground (Low, Medium, High) and why.

| ID | Set and year | Real place(s) | Acts and missions that could reuse it | Terrain | Proposed crops (km2) | Change |
|---|---|---|---|---|---|---|
| **S1** | **Atlantic crossing and Delaware approach**, c. 1750 | A merchant ship at sea; the Delaware Bay and River approach (Cape Henlopen to New Castle to Philadelphia) | Act I crossing (M2). The ship deck kit may also serve the boat sections of M9, M10 and M14 if the art team chooses | None (sea, deck, hold) | Ship interior and deck; one distant-shore vignette | n/a |
| **S2** | **Philadelphia waterfront and Market Street**, 1750 to 1778 | Delaware wharves, Dock Creek, High (Market) Street, Christ Church area | Act I (wharf, contract sale, Printer's Boy); Act V (British occupation 1777 to 1778) if a Philadelphia mission is chosen | Flat river terrace, sandy bluff cut back, creek mouth | Waterfront 0.7 | High: river filled outward, I-95, Dock Creek covered |
| **S3** | **Pennsylvania and Virginia backcountry (Great Wagon Road)**, 1737 to 1753 | Lancaster, Cumberland Valley fords, Shenandoah Valley (Winchester, Opequon); for 1737 the Lehigh and Delaware forest | Act I frontier mission (The Road South); the Walk, 1737 as a forest-trail variant | Ridge-and-valley farmland, fords, oak-hickory forest | Ford, camp and claim 0.8 | Low in rural reaches, Medium near towns |
| **S4** | **Western Pennsylvania frontier**, 1753 to 1763 | Great Meadows and Fort Necessity; Jumonville Glen; the Monongahela field at Braddock; Bushy Run | Act II (Great Meadows, Monongahela, Bushy Run); Act I merge option; Act V frontier reuse | Laurel Highlands: meadow, wet bottoms, sandstone ravine, high forest | Great Meadows 0.6; Jumonville Glen 0.4; Monongahela 0.8; Bushy Run 0.9 | Low at the two NPS units and Bushy Run; **High at the Monongahela field** (town and industry) |
| **S5** | **St. Lawrence and Quebec**, 1759 and 1775 | Anse-au-Foulon cove and cliff, Plains of Abraham, the walled city | Act II (Plains of Abraham); Act IV (Quebec 1775, a different crop) | River cliff over a cove, plateau fields, walled town | Cliff and cove 0.5; Plains 0.9 | High at the cove (port, rail, roads) |
| **S6** | **Boston and Charlestown**, 1765 to 1776 | North End, Copp's Hill, Charlestown waterfront and Neck, King Street, Dock Square, Griffin's Wharf, Breed's Hill | Act III (Stamp Act, Massacre, Tea Party, role segments); Act IV (Midnight Ride Map 1, Bunker Hill, Dorchester Heights, evacuation) | Hilly peninsula, tidal flats, wharves, town streets | North End and Charlestown 0.96; King Street 0.8; Tea Party wharf 0.5; Breed's Hill 1.0 | **High**: landfill, Charlestown rebuilt, hills graded |
| **S7** | **Lexington-Concord road**, 19 Apr 1775 | Lexington Green; North Bridge and Concord; Meriam's Corner to Fiske Hill (Battle Road); Menotomy (Arlington) | Act IV (the slice and the redcoat retreat) | Rolling glacial upland, stone-walled pasture, river meadow, woodlots | Green 0.91; North Bridge 0.80; Meriam's Corner 0.77; Bloody Angle 1.0 (optional); Menotomy 1.0 (optional) | Low in the NPS units, Medium at Lexington, High at Menotomy |
| **S8** | **New York: Brooklyn and Manhattan**, Aug to Sep 1776, Nov 1783 | Battle Pass (Prospect Park), Gowanus Road and the Old Stone House, Brooklyn Heights ferry; lower Manhattan (Kip's Bay, the Common) | Act IV (Long Island and the night retreat, Nathan Hale, Declaration reading); Act VI epilogue (Evacuation Day) | Wooded ridge (Heights of Guan), tidal marsh, creek, ferry landings | Battle Pass 0.9; Gowanus marsh and stone house 0.8; ferry landing 0.6, shaped as a strip about 1.0 by 0.6 km [43] | **High**: dense city, Gowanus Canal, filled shoreline |
| **S9** | **Delaware Valley winter**: Trenton, Princeton, Valley Forge, 1776 to 1778 | Trenton's King and Queen Streets and Assunpink Creek; McConkey's Ferry; Princeton Battlefield; Valley Forge encampment | Act V (Trenton, Princeton, Valley Forge, and by kit reuse Brandywine or Germantown) | Rolling Piedmont farmland, creek crossings, woodlots, river bank | Trenton 0.7; Princeton 0.8; Valley Forge 0.9 | Low at the two battlefield parks and Valley Forge, High at Trenton's streets |
| **S10** | **Saratoga**, 19 Sep and 7 Oct 1777 | Freeman's Farm, Barber Wheatfield, Bemis Heights and the Neilson farm, Breymann's Redoubt | Act V (two or three missions: Freeman's Farm, Bemis Heights, optional Brunswick view) | Bluffs, ravines, rolling farm fields, river flats | Freeman's Farm 0.8; Bemis Heights 0.9 | Low (largely preserved park) |
| **S11** | **Carolina Piedmont**, 1780 to 1781 | Cowpens; Guilford Courthouse; Kings Mountain; Camden (not researched) | Act VI (Cowpens, Guilford, Kings Mountain, Camden by kit reuse) | Open pine-oak woodland, low swells, one rocky ridge | Cowpens 0.9; Guilford 0.8; Kings Mountain 0.6 | Low at the three NPS parks |
| **S12** | **Yorktown**, Sep to Oct 1781 | Redoubts 9 and 10, the siege lines, the village on the York River bluff, Surrender Field and the Moore House | Act VI (trenches and bombardment, the redoubts, the surrender; Capes by sea kit) | Tidewater bluff, flat tobacco and pine ground, ravines | Redoubts 0.8; village and waterfront 0.6; Surrender Field 0.5 | Medium (NPS earthworks kept, shoreline moved) |
| **S13** | **Pennsylvania forest kit (shared)** | Not a place: forest, river, ford, log cabin, split-rail fence, stockade | S3, S4, S9 and Act V frontier missions | n/a | n/a | n/a |

Alternates not in the table (no research here beyond the pointers): Fort Ticonderoga and Lake Champlain for Act IV (Ticonderoga, Valcour Island), Louisbourg's Kennington Cove (Act II alternate, a Parks Canada site), Hudson Highlands (West Point, Stony Point, Tarrytown), Monmouth, Brandywine, Savannah. Brandywine, Germantown and Paoli reuse the S9 Piedmont kit; Stony Point and the André capture reuse a Hudson-valley variant of S10's river-bluff kit; Great Bridge and Moores Creek reuse the S11 pine-woodland kit with a swamp variant (all G).

## 2. Free map and elevation sources, licence status and workflow

This is not legal advice. The game is free and has no ads, so "non-commercial" licences are less of a problem than "share-alike" ones, but a share-alike licence on an image used as a texture could pull the shipped asset into the same licence. Safer rule: use scans only as **tracing and reference**, trace shorelines and roads as your own vector lines, and ship no scan or crop of a scan (G). Every borrowed image or dataset that does ship goes in `CREDITS.md`.

### 2.1 Period map holders

| Holder | What is useful here | Rights, as far as I could confirm | Notes |
|---|---|---|---|
| **Library of Congress, Geography and Map Division** | Page's plan of Boston and environs (1775), "Plan of Boston & vicinity", Fry-Jefferson (1755 state), Evans 1755, Faden's Delaware and Hudson maps, Bauman's Yorktown plan, the De Berniere "Roxbury to Concord" sketch | One LOC collection page says the digitized Geography and Map collections are free to use and reuse unless an item shows a Rights Advisory; the credit line is "Library of Congress, Geography and Map Division" [10] S. Older LOC wording says maps are pre-1922 or US-government work and places the burden on the user [10] S | Item pages and loc.gov rights pages returned HTTP 403 to my fetch tool, so every loc.gov link here is S. Check the rights line on each item page. LOC offers TIFF and JPEG2000 downloads on item pages (not confirmed by me) |
| **Leventhal Map and Education Center (Boston Public Library) and Digital Commonwealth** | "A Plan of the British lines on Boston Neck in August 1775", Plan of Boston and vicinity, Boston Neck plans, Boston shoreline overlays, the Terrains of Independence exhibit | Most objects have TIFF and JPEG download on the record page; most are marked public domain or "no known copyright"; **partner-institution maps are not downloadable**; credit asked as "Leventhal Map & Education Center at the Boston Public Library" plus the named partner [11] S. One BPL chart record (an 1863 Coast Survey chart) is marked CC BY-NC-SA [36] S, so rights vary item by item | The Leventhal site gave a certificate error to my fetch tool, so nothing from leventhalmap.org was opened. Record pages on collections.leventhalmap.org are the place to check the rights field |
| **David Rumsey Map Collection (Stanford)** | Many 18th-century general maps (Evans, Fry-Jefferson editions, Faden) with good georeferencing in Rumsey's own viewer | Images are offered under **CC BY-NC-SA 3.0** with a credit line "David Rumsey Map Collection, David Rumsey Map Center, Stanford Libraries"; the site defines commercial use narrowly as selling reproductions; some items carry other terms [12] S | The share-alike term is the one to watch. Use Rumsey images as tracing reference only. The georeferenced overlays are the quickest way to check a shoreline |
| **Royal Collection Trust, military maps** | Orme's "Plan of the Field of Battle" (Monongahela, 9 Jul 1755), Delaware River and Fort Mifflin plans | The page I opened states **no reuse terms** and links a copyright page [30] O. Treat as not free to ship | The plans are "closely based on" British Library King's MS 212 [30] O. Check whether the British Library offers the manuscript as public domain before using either |
| **William L. Clements Library (University of Michigan)** | J. De Costa, "Plan of the Town and Harbour of Boston" (29 Jul 1775), the first recorded British map showing Lexington and Concord; Gage Papers | Not confirmed [16] S | In the "Bloody Work" online exhibit |
| **NYPL Digital Collections, Newberry, Historical Society of Pennsylvania, Library Company** | Ratzer's plan of New York (1766 to 1767, NYPL), Scull and Heap's Philadelphia map and East Prospect | Not confirmed for any item [27] S | Ratzer and the Scull and Heap items are named from my general knowledge and the LOC and HSP records in a search; open and check the rights field |
| **NPS (Minute Man, Valley Forge, Saratoga, Fort Necessity, others) and NPS Data Store / NPGallery** | Cultural Landscapes Inventories, historic grounds reports, GIS boundary and road layers, park maps | US government work, generally public domain; some NPGallery items carry a credit or hold third-party material, so check each [1][2] | The two best documents for this task are the North Bridge inventory [1] O and Malcolm's historic grounds report [2] O |
| **NOAA Office of Coast Survey and NCEI** | Boston Harbor charts of 1869 and 1878, smooth sheets, historical charts for shoreline work | US government, public domain [36] S | My search did not find 1840s and 1850s T-sheets for Boston. Ask NOAA's historical map and chart collection directly (gap) |
| **Library of Virginia / NCpedia** | Fry-Jefferson map as an easy download | NCpedia labels its copy public domain, sourced from LOC [26] S | Drawn 1751, first published 1753, this edition 1755 [26] S |

### 2.2 Modern elevation and reference data

| Data | Coverage | Licence | Download notes |
|---|---|---|---|
| **USGS 3DEP** (1 m DEM, seamless 1 m "S1M", 1/3 arc-second DEM, lidar point clouds) | National; 1 m only where lidar of quality level 2 or better exists | All 3DEP products are free with no use restrictions [9] S | Use The National Map downloader or the Lidar Explorer; the 1 m collection began in 2015 with limited coverage [9] S. 1/3 arc-second (about 10 m) is the fallback everywhere and is too coarse for a 1 km crop |
| **MassGIS lidar (Massachusetts)** | Statewide; the 2013 to 2021 data is a 0.5 m DEM mosaic in JPEG 2000 tiles; the older legacy DEM is 1 m and marked superseded; eastern Massachusetts re-flown to 2021 [8] S | Public Massachusetts data (no licence page opened) | Pick tiles in MassMapper and add the "2021 USGS Lidar: Central Eastern Massachusetts" item to the cart [8] S. JPEG 2000 needs GDAL's JP2 driver (G). Covers Boston, Charlestown, Lexington, Concord and Menotomy |
| **PASDA, Pennsylvania** | QL2 lidar for most counties (North Central 2019, Western 2019 to 2020, others); raw LAS plus some DEMs; older PAMAP lidar (2006 to 2008) in southern counties [24] S | Free public access; the federal QL2 projects are 3DEP products [24] S | Coverage for Fayette and Westmoreland counties (Great Meadows, Bushy Run) and for Chester and Montgomery counties (Valley Forge) was not confirmed. Check the Pennsylvania lidar map at the elevation working group |
| **NYC topobathymetric lidar 2017** | New York City including nearshore water; 1 ft DEM, hydro-flattened; some interpolated ground under dense vegetation [23] S | NOAA and NYC open data | Bulk files on the NOAA coastal lidar bucket and NYS GIS; the full set is about 180 GB, so request only the Brooklyn tiles [23] S. The interpolation under trees matters for Prospect Park |
| **NRCan HRDEM (Canada)** | Lidar-derived 1 m DEM for much of southern Canada including Quebec City [25] S | Open Government of Canada licence is the usual term; **not confirmed here** [25] S | Quebec is outside 3DEP, so the Plains crop needs this extra pipeline step |
| **State lidar for NJ, VA, NY, NC, SC** | Not researched. All are expected to appear in 3DEP (G) | n/a | Gap: confirm 1 m DEM availability for Trenton, Princeton, Saratoga, Yorktown, Cowpens, Guilford, Kings Mountain. New York State GIS lists its DEMs on gis.ny.gov [23] S |
| **OpenStreetMap** | Modern roads, paths, buildings, water | ODbL. A game that only shows data is a Produced Work and can carry any licence; **attribution is required**, share-alike applies if you recreate substantial parts of the data [13] S | Use for modern reference only, as ADR 0007 and the task say. Do not extract OSM roads as the 1775 road net |

### 2.3 How to rebuild 18th-century ground from modern data

1. **Bare earth first.** 3DEP and MassGIS DEMs are bare-earth, so modern trees and buildings are already removed. Do not use a surface model (DSM) or canopy height for tree placement. Plant from period land use (Section 7).
2. **Strip made ground.** Lidar still shows railroad cuts, highway embankments, quarry holes, graded lots and building terraces. Mark those zones from a modern aerial and sculpt them flat or back to the natural slope (G).
3. **Fix the shoreline.** For Boston, Charlestown, lower Manhattan, Philadelphia and Quebec, trace the period shoreline from a georeferenced period map and the filled-land overlays, then lower the DEM inside the traced water to the water level and ramp the banks. The usual Boston references are National Geographic's landfill map (1630 shoreline in dark green, fill to 1995 in light green), the Leventhal "Where the Water Was" overlay (original land, fill before 1880, fill 1880 to 2008), and the Boston Metropolitan Planning Organization 1630 shoreline layer in Digital Commonwealth [17] S. NPS Boston NHP notes that its 1630 shoreline exists as one hand-drawn copy on a modern map, so it is a reconstruction, not a survey [17] S.
4. **Georeference the period map.** Use four or more fixed points that still exist (church sites, hills, a surviving house) and a second-order polynomial, not a rubber-sheet fit, then check the road net against the lidar drainage (streams show clearly in a bare-earth DEM) (G).
5. **Heights.** Where a hill has been graded, trust the period description over the DEM. Examples: Beacon Hill was cut down and the Mill Pond filled about 1807 to 1828 [17] S; Breed's Hill is 62 ft, Bunker Hill 110 ft and Morton's Hill 35 ft according to NPS, which says Breed's Hill remains about that height today [6] S.
6. **Water level.** The Charles River was a tidal estuary in 1775 (the dam came later, G). Use the period high-tide line for wharves and the Neck.

### 2.4 Where the modern landscape has changed most

| Place | What changed | Reconstruct from |
|---|---|---|
| Boston: North End, Mill Pond, Back Bay, the Neck, Griffin's Wharf | The 1630 peninsula is now about double its area through landfill; Back Bay (the tidal flats on the north side of the Neck) was filled to the 1880s; Mill Pond filled about 1807 to 1828; Fort Hill was cut down and the Tea Party wharf is under land and a hotel site, with disputed siting [17][18] S | Page 1775 map [41], Leventhal Neck plans [11], filled-land overlays [17] |
| Charlestown | The whole town burned on 17 Jun 1775; the Neck is under Sullivan Square and the highways; the Navy Yard now holds the waterfront (G) | Page 1775 map [41], NPS Boston NHP pages [6] |
| Philadelphia | Landfill pushed the river about 500 ft out in places; Dock Creek was covered in the 1790s to 1820; I-95 and Penn's Landing sit on the old river edge [28] S | Scull and Heap 1752 map and 1754 East Prospect [27] |
| New York | Lower Manhattan shoreline extended by fill (G); the Gowanus Creek is now a canal (G) | Ratzer plan 1766 to 1767 (S, unopened), NYC lidar [23] |
| Monongahela field, Braddock, Pennsylvania | Town and industry (G); the NPS and ABT pages I saw discuss the battle, not the site's survival | Orme's plan [30], Mackellar's manuscript (unopened) |
| Anse-au-Foulon, Quebec | Port, rail and road works at the cove (G) | Period views and plans (not opened) |
| Concord, Lexington, Lincoln | Mostly stable land form; the big change is **forest regrowth**, not grading (the NPS landscape inventory notes fields and wet meadows reverting to forest) [1] O | Hales 1830 maps and Malcolm's land-use maps [2] O |

### 2.5 Access notes (what the fetch tool could and could not do)

- Opened and read in full by converting the PDF to text: the NPS North Bridge Cultural Landscapes Inventory [1] and Malcolm's Scene of the Battle, 1775 [2].
- Opened as summaries: NPS Elm Brook Hill [3], Concord's North Bridge [4], the reconstructed Fort Necessity [7], the Royal Collection Trust plan page [30].
- Blocked, errored or unreadable: loc.gov item and rights pages (403), leventhalmap.org (certificate error), hmdb.org (403), NHL nomination PDFs that are scanned images (Lexington Green; the text could not be read), the NPS foundation document PDF for Fort Necessity (binary). All claims drawn from those are S.

## 3. Slice sets: the Midnight Ride corridor, Lexington Green, North Bridge and the Battle Road

### 3.0 Why the slice maps must be trimmed, and the crops in one table

ADR 0007 sets a core map of 0.5 to 1 km2 (warning band 0.25 to 1.5 km2). The slice battle docs propose larger areas: `midnight-ride.md` Map 1 (lat 42.3625 to 42.3765, lon -71.0650 to -71.0490) is **2.05 km2** by my arithmetic; its Map 2 is called 1.5 km2 but the stated latitude and longitude box is only **0.47 km2** (the rest was "a strip west", unmeasured); `lexington-concord.md` G2 proposes 1.4 to 1.6 km2 for Maps A, B and C. All are over the core band. The crops below keep each place's story and move or fold what falls outside.

| Slice map | Source doc | Proposed crop (lat, lon edges) | Size | Area | Notes |
|---|---|---|---|---|---|
| **M1 Boston North End and Charlestown** (Midnight Ride) | midnight-ride Map 1 (2.05 km2) | 42.3630 to 42.3735 N, -71.0630 to -71.0530 W | 0.82 km by 1.17 km | **0.96 km2** | About a third water. The Neck and the "tree" move to the road vignette R1 (3.2) |
| **M2 Lexington Green** (Midnight Ride arrival and Lexington dawn) | midnight-ride Map 2 and lexington-concord Map A | 42.4455 to 42.4535 N, -71.2380 to -71.2255 W | 1.03 km by 0.89 km | **0.91 km2** | One crop serves two missions (3.3). Capture Site is a separate strip |
| **M2b Capture Site strip** | midnight-ride Map 2 | 42.4470 to 42.4510 N, -71.2830 to -71.2760 W | 0.58 km by 0.45 km | 0.26 km2 | Below the 0.5 km2 core but inside the 0.25 to 1.5 warning band. Set piece, not a map |
| **M3 North Bridge** (Acton militiaman) | lexington-concord Map B (1.6 km2) | 42.4659 to 42.4731 N, -71.3581 to -71.3459 W | 1.00 km by 0.80 km | **0.80 km2** | NPS unit is 114 acres (0.46 km2), so the crop is the unit plus a margin [1] |
| **M4 Meriam's Corner** (militia or flanker) | lexington-concord Map C (1.4 km2) | 42.4560 to 42.4630 N, -71.3290 to -71.3170 W | 0.99 km by 0.78 km | **0.77 km2** | Brooks Hill is folded from about 1.6 km to about 200 m east of the Corner (flag in History Notes) |

All four crops lie within about 25 km of each other, so one MassGIS lidar request set serves the slice [8] S. The five crops add up to about 3.7 km2 of terrain.

### 3.1 M1: Boston North End and Charlestown (the water gap)

**Real places and 1775 status** (positions from `midnight-ride.md` and rounded; **G** until checked in GIS):

| Place | Approx. position | In the crop? | 1775 note |
|---|---|---|---|
| Paul Revere House, North Square | 42.3637 N, -71.0536 W | Yes (south edge) | Survives; built c. 1680 [37] |
| Christ Church (Old North), Salem Street | 42.3663 N, -71.0544 W | Yes | Signal tower; 1740 spire gone, present steeple a 1955 replica [37] |
| Copp's Hill burying ground | 42.3677 N, -71.0558 W | Yes | Survives; eyeline across the river [37] |
| Water gap and the ferry way (HMS *Somerset* anchored here) | between lat 42.367 and 42.371 | Yes | Church to Charlestown shore about 0.7 km [37] |
| Charlestown waterfront and City Square (Larkin's house area) | about 42.3724 N, -71.0622 W | Yes (north-west corner) | Town burned 17 Jun 1775; the house site is approximate [37] |
| Charlestown Common and Neck, Mark's gibbet, the officers' tree | Neck about 42.384 N, -71.077 W | **No** (about 1.6 km from City Square) | Moved to road vignette R1 |

**Rotated option.** The line from Revere House to City Square runs about 36 degrees west of north and is about 1.2 km long. A rotated rectangle 1.5 km long by 0.6 km wide (0.9 km2) along that axis would give both shores more margin than the axis-aligned box and put Larkin's house in the middle rather than at a corner. Use it if the engine's terrain tiles allow rotation (G).

**What the level team gets from a DEM.** North End and Charlestown are almost entirely built up or filled. The lidar gives Copp's Hill, the Charlestown hill slopes and the Breed's Hill ridge, but the waterline is wrong (filled), the Charlestown streets cut into the slopes, and the North End's waterfront is a block or more out from the 1775 shore. Build the shoreline from the Page 1775 plan [41] and the Leventhal Neck plans [11], and draw the wharf finger lines from the Page plan. Mill Pond lay on the west side of the North End and was filled from about 1807 [17] S, so a 1775 view south-west from Copp's Hill shows water, not the modern blocks. The Charlestown peninsula heights are Bunker Hill 110 ft, Breed's Hill 62 ft, Morton's Hill 35 ft [6] S; none is visible on the north-east edge of M1 except as Charlestown's rising ground.

**Fallbacks.** If the shoreline work is too heavy for the slice, treat the water as a flat plane between two painted shore strips and keep only the three real anchors (church, Copp's Hill, a Charlestown landing) on the DEM (G).

### 3.2 The compressed road (Charlestown to Lexington)

The real ride is 12 to 13 miles (`midnight-ride.md`). Do not terrain-model it. Three vignette crops of about 0.1 km2 each, joined by a spline road:

| Stop | What it needs | Reconstruction note |
|---|---|---|
| **R1 Charlestown Neck and the tree** (the patrol, the escape up the Mystic road) | A narrow causeway with tidal marsh on both sides, a lone tree, the gibbet as a quiet named marker or only a spoken reference (see `midnight-ride.md` on Mark) | The Neck is under Sullivan Square and the highways; use the Page 1775 plan and the Leventhal Neck plans [11][41]. Marsh both sides is from `midnight-ride.md` (Neck "soft mud on both sides at low water") |
| **R2 Medford** (Isaac Hall House, High Street, the Mystic bridge) | One farmhouse yard, the bridge, a few lamps | The Hall house survives at 43 High St [37]; the Mystic River marsh reads clearly in lidar |
| **R3 Menotomy** (Black Horse Tavern, Cooper Tavern) | A strung-out road with a tavern and farmhouses | Menotomy is suburban Arlington today; build from Malcolm-style land use for the Arlington area, which Malcolm does not cover (his report covers the park districts only) [2] |

### 3.3 M2: Lexington Green (two missions on one crop)

**Real places.** Lexington Battle Green is a triangular common bounded by Massachusetts Avenue, Bedford Street and Harrington Road [38] S. The town bought about 1.75 acres for a common and militia training field, then about an acre more eleven years later (NHL nomination as reported by a search summary [38] S; other pages say "two acres", so use about 2 to 3 acres). Waymarking and TopoZone place the Green at about **42.4495 N, -71.2310 W** [39] S. The Buckman Tavern stands across Bedford Street from the Green, about 0.04 miles away [38] S; the alarm belfry stood on the south side of the Green [38] S. Positions of the 1775 meetinghouse, the Harrington house, the Hancock-Clarke House (about 0.4 km north-east, G) and the Munroe Tavern (about 0.8 km east, G) are not confirmed; lay them out from Doolittle's Plate IV, "A View of the South Part of Lexington" (see `midnight-ride.md`), and a Lexington Historical Society survey.

**Why this crop.** It reaches the Hancock-Clarke House and the Old Burying Ground for the midnight-ride arrival and keeps the Green and the Bay Road east of it for the dawn fight. Munroe Tavern and the long road east fall just outside; show them as a distant roofline or leave them for the Act IV "Percy's halt" version, which reuses the same crop with the road flipped (`lexington-concord.md` G2).

**Crop box.** 42.4455 to 42.4535 N, -71.2380 to -71.2255 W gives 0.91 km2 and sets the Green (42.4495 N, -71.2310 W) about 575 m from the west edge and 445 m from the south edge. Revere and the regulars both arrive from the east on the road from Menotomy and Cambridge; the west road leads on toward Concord (Revere's capture, the regulars' march out and back). Slide the box 150 m east if the level team wants Munroe Tavern in view (G).

**Land use.** Malcolm's Lexington district notes show houselots of improved land (field, mowing, orchard) near the road, woodland along the back lots and swamp or upland strips between; the Fiske and Whittemore lots on the Lexington side have walled and rail-fenced fields [2] O. Doolittle's plates show post-and-rail fences [2] O. Details are in Section 7.

**Modern change.** Massachusetts Avenue and Bedford Street are modern widths; the Green has monuments (1799 monument to the dead, the 1900 Kitson Minute Man, G); shade trees and modern buildings are everywhere. Drop all of those from the 1775 view.

**M2b Capture Site strip.** The NPS Revere Capture Site monument is at about 42.4490 N, -71.2798 W on the Bay Road, about 4.2 km west of the Green [37]. A 0.58 km by 0.45 km strip with a stone-walled pasture, the wood and the road gives the capture; fold the 4.2 km into a short road and tag it "compressed travel". The Bay Road here is near Hanscom Field and Route 2A traffic, which is a large modern change at the road edge, but the fields behind it are the park's and are low-change [2].

### 3.4 M3: North Bridge and the Concord ridge

**Facts from the NPS Cultural Landscapes Inventory (opened) [1].** The North Bridge Unit is **114.01 acres** in Concord, 18 miles north-west of Boston. By 1775 all of it was settled and cleared for agriculture, with **seven houselots**: five on the ridge west of the river (the Flint and Brown houses, built about 1635; Major John Buttrick's, about 1710 to 1717; Ephraim Buttrick's in the old Heald house; Willard Buttrick's, about 1771 to 1775) and two on level ground east of the river (Rev. William Emerson's house, today's Old Manse, about 1769 to 1770, and Elisha Jones's). Defining features were stone walls, fences, farm lanes and the Groton Road, which crossed the river on the bridge. A typical houselot held a small field, wet meadow, orchard and garden divided by stone walls and fences. By 1700 Concord had cleared 30 percent of its forest [1] O.

**The bridge and causeway.** The 1775 bridge was a plain wooden structure with loose planks, replaced in 1770. West of it, a causeway about 600 ft long and 40 ft wide, built 1750 to 1753 of sandy clay with a crowned bed and a low broad wall of very large stones on its north side (with a single handrail added in 1770), ran through a swamp to the foot of the ridge [1] O. The Groton Road forked beyond the causeway: the east branch ran north-east up the hill toward Buttrick land, the west branch ran along the river to the Bateman lot [1] O. The NPS FAQ summary says the modern bridge is a reconstruction and the Minute Man statue stands on the west bank and the 1836 obelisk on the east [4] O.

**Where the companies stood.** The inventory's detailed history puts the British guard companies on the causeway, on the Buttrick houselots and in Captain David Brown's cow pasture on the high ground, "known today as the Muster Field" [1] O. Its overview, and Coburn in `lexington-concord.md`, put the militia on the hill west of the bridge. These two statements about the same hill disagree; see Uncertain. The militia first formed on Punkatasset Hill, which the inventory says lies outside the unit (distance not given) [1] O.

**Crop.** 42.4659 to 42.4731 N, -71.3581 to -71.3459 W (1.00 by 0.80 km, 0.80 km2; ADR 0012 S-30). With the bridge at about 42.4690 N, -71.3506 W (a reference-site listing, so G), the box puts the bridge about 0.39 km from the east edge and leaves 0.6 km west for the ridge, the causeway and the Muster Field. The village (Wright Tavern, courthouse, jail yard, Liberty Pole) is about 1.2 km south and Barrett's farm about 3 km north-west [37]; both stay outside as smoke and distant figures, as in `lexington-concord.md` G2. If the Concord search (the British side) becomes its own mission, give it its own 0.6 to 0.8 km2 village crop.

**Terrain.** The two river-edge features are the **wet meadows** (Concord's name Musketequid means "grass-ground river" and the inventory describes extensive wet meadows on both banks) and the **ridge** on the west bank that carried the houselots [1] O. The hill about 40 feet above the river and a quarter mile west is Coburn's figure, from his citation of an 1886 USGS map (`lexington-concord.md` [3]); read the actual relief from the lidar.

**Modern change.** The bridge was removed in 1793 and the Groton Road across it discontinued; a bridge was rebuilt in 1874 and again in 1956; a double row of about 200 trees was planted in 1838 (the allée); the Buttrick mansion's designed grounds, a tennis court, monuments and walls of the 19th and 20th centuries are all in the unit; a few fields and wet meadows have gone to forest [1] O. Remove the allée, the monuments and the reforested edges for 1775.

### 3.5 M4: Meriam's Corner and the Battle Road

**Anchors.** Meriam's Corner is at **42.459480 N, -71.324192 W** (NPS, via a search result [5] S), where Lexington Road meets Old Bedford Road at the Elm Brook bridge in Concord. NPS places Brooks Hill about a mile east of it, and Elm Brook Hill and the Bloody Angle beyond the Lincoln Bridge over Tanner Brook [3] O. Hartwell Tavern is in Lincoln along the same road; one reference-site listing (not cited, since it is a general encyclopedia) gives about 42.4538 N, -71.2932 W (G, verify against NPS GIS). The Battle Road Trail inside the park is about five miles (one NPS page gives 5.5) from Meriam's Corner to Fiske Hill [40] S.

**Crop.** 42.4560 to 42.4630 N, -71.3290 to -71.3170 W (0.99 by 0.78 km, 0.77 km2) holds Meriam's Corner, the Elm Brook bridge, the Meriam houses and barns, the flank-guard slope and about 0.6 km of road east, with Brooks Hill folded in from about 1.6 km to about 200 m east of the Corner, which leaves about 390 m of road past the hill for the retreat (ADR 0012 S-31). Say so in the History Notes.

**Bloody Angle crop (Act IV optional).** The best cover-versus-column terrain on the road is the S-curve below Elm Brook Hill. A crop of about 1.0 by 0.8 km centred on it uses Malcolm's description: the road crossed Tanner Brook at the Lincoln Bridge, climbed into wooded upland and ran through a deep **road cut** (dug shortly before the fight, so the road lay lower than the banks and the British were below their attackers); to the east of the first turn a stone wall and an **orchard**, then pasture and a **woodlot** just south of the second turn; to the west a meadow rising to **wood pasture** (large shade trees, crossed by stone walls); the "Great Pasture" west of the road was many small pasture and meadow parcels with scrubby trees and a few small orchards, with little cover except walls and the odd tree [2][3] O. Barker's phrase: "an amazing strong one, full of hills, woods, stone walls etc." (quoted by NPS) [3] O. I did not find coordinates for the Bloody Angle; take them from the NPS park GIS or the Battle Road Trail map (gap).

**Menotomy (Act IV optional).** About 1.0 by 0.8 km along the road from the Foot of the Rocks to Cooper Tavern (`lexington-concord.md` G2), with Spy Pond to the south and rocks and hills south of the road. Menotomy is dense suburb today, so rebuild from period descriptions; the Jason Russell House survives (`lexington-concord.md` [23]).

### 3.6 Slice summary for the level team

- **Data.** One MassGIS lidar download set (0.5 m DEM) for four windows; the eastern windows (M1, M2) need the heaviest cleanup (landfill, roads), the western windows (M3, M4) the least (park land).
- **Art kit shared by M2 to M4.** Stone walls (low, broad, field stone), post-and-rail fences, farmhouses and barns, a tavern, orchards (budding in April, G), wet meadow, woodlot, a dirt road with a cut. This is the "Lexington-Concord road" set of ADR 0007: one kit, three or four crops.
- **Season and light.** 18 and 19 April 1775: heavy rain on the 18th and soft, muddy ground afterward (per an AccuWeather piece summarised in a search; weak) and a mild afternoon [31] S. Leaf state is not documented; the user decided bare to budding with green grass (ADR 0011 D-23).
- **Flags for History Notes.** Compressed Bay Road (M2b), folded Brooks Hill (M4), the Neck and tree moved to a vignette (M1), Menotomy and Medford reduced to vignettes.

## 4. Act I sets: Philadelphia, the Great Wagon Road and the backcountry

Act I (c. 1750) follows an Ulster Scots-Irish emigrant (ADR 0008 D-06): the crossing, the Philadelphia wharf and the road to the backcountry, with German redemptioners and convicts as NPCs. `colonial-life.md` Section 9 proposes three sets for Act I: S1 crossing and Philadelphia waterfront, S2 Pennsylvania backcountry, S3 Louisbourg coast. The Lenape Walk (1737, kept playable by D-07) also needs a forest-and-trail window.

### 4.1 S1: Atlantic crossing and the Delaware approach

- **What it is.** A ship (deck, hold, a berth for sale on the wharf side), sea and sky, and one distant-shore vignette for the Delaware approach: Cape Henlopen, the bay, Reedy Island, New Castle and the river reach to Philadelphia (G, general knowledge of the route; I found no source that describes 18th-century pilotage [27] S).
- **Maps for the vignette.** The Library of Congress holds Faden's "The course of Delaware River from Philadelphia to Chester" (1777) and a 1776 Joshua Fisher chart of Delaware Bay and River, and a 1776 Faden chart of the bay and river "to aid ships in navigating to Philadelphia" with a list of pilots [S, search results; loc.gov refused my fetch] [27]. Use them for shoreline shape only.
- **No DEM.** Sea and deck need none; the shore vignette is a low sandy or marshy skyline (G).
- **Design note.** The ship is the first thing the player sees, so the ship kit is shared with the boat sections of M9, M10 and M14 only if the art team chooses to model them from one hull set (there is no standalone naval mission, ADR 0011 D-19). The geography doc has nothing to add on ship plans; see `art-pipeline.md`.

### 4.2 S2: Philadelphia waterfront and Market Street, 1750

**Real places.** The Delaware wharves; the Market (High) Street wharf and the market sheds on the street; Dock Creek, whose mouth formed a natural harbor and whose swampy upper course was called "The Swamp" [28] S; Christ Church; the Quaker meeting houses; counting houses and warehouses along Front and Water Streets. The city was the largest in North America by 1765 (about 23,000 people per the Encyclopedia of Greater Philadelphia, cited in `colonial-life.md`) [37].

**Terrain.** The early riverfront was a sandy beach below a sandy bluff up to 30 ft high; the bluff was cut down and the low ground filled to extend lots out between wharves, so by the 18th century the waterfront had advanced into the river [28] S. Dock Creek was covered in the 1790s (NPS) or by 1820 (another source) [28] S. Franklin's 1748 "Report on the Swamp" and 1763 "Report on the Dock" in Founders Online describe the creek and its nuisance (not opened; both found in a search) [28] S.

**Proposed crop.** About 1.0 km north-south by 0.7 km east-west, **0.7 km2**, centred near 39.950 N, -75.143 W (G; check against the Scull and Heap map), running from about Race Street in the north to about Spruce Street in the south (about five blocks, 600 m, G) and from Fourth Street to 300 m out into the river. It holds the Market Street wharf, Dock Creek's mouth, Front and Water Streets and a ship at the wharf.

**Maps.** Scull and Heap's *A Map of Philadelphia and Parts Adjacent* (1752, with a perspective view of the State House; LOC record) and *An East Prospect of the City of Philadelphia* (engraved in London in 1754; Historical Society of Pennsylvania holds a four-plate 1754 print and a 1756 lithograph) [27] S. George Heap died in 1752 and Nicholas Scull finished the view [27] S. I could not confirm a Scull map dated 1762 (one reference says Scull died in 1761), so do not cite a 1762 map until checked [27] S. The East Prospect is the best single reference for ship and wharf appearance.

**Modern change.** Landfill put the river up to about 500 ft farther out at some sites, and Interstate 95 and the Penn's Landing promenades cover the old edge, leaving no trace of the colonial port [28] S. Build the wharf from the East Prospect; use the DEM only for the bluff line and the creek valley, and expect the creek valley to be a buried sewer.

**Reuse.** The same crop serves the Act I wharf and contract-sale mission, the Printer's Boy shop mission (Market Street shops), and, with British troops added, a possible 1777 occupation scene in Act V. Philadelphia was also Act III's site of the First Continental Congress (Carpenters' Hall) but no mission is proposed there.

### 4.3 S3: The backcountry and the Great Wagon Road

**The road.** From Philadelphia to Lancaster (1729), then south for more than 400 miles through the Shenandoah Valley into the Carolina backcountry, following older Native paths (the Great Minquas Trail in Pennsylvania and the Great Warriors' Path in Virginia); towns stood about a day apart: Lancaster, York (1741), Hagerstown, Winchester (chartered 1752) [37]. In 1753 Bishop Spangenberg's party of 15 Moravians took a month over 520 miles to Wachovia and arrived in November [37]. Jost Hite's Virginia grant (140,000 acres) and Benjamin Borden's (100,000 acres) required recruiting settlers [37]. The Hook 2 setting is a Shenandoah-side ford, a camp, a town store and a claim, about 0.8 km2 [37].

**Where a crop would sit.** The Hook 2 sequence (ford, camp, store, claim) fits the **Cumberland Valley of Pennsylvania** (Conodoguinet and Yellow Breeches fords, Carlisle and Shippensburg, G) or the **Virginia Shenandoah** around Winchester and the Opequon (G). Both are limestone valley farmland between ridge lines. A composite crop of 0.8 km2 is normal: a creek ford, a flat camp meadow, a crossroads store, a cabin and corn patch, a wooded ridge behind.

**Elevation.** 3DEP 1 m DEM where lidar exists; Pennsylvania QL2 projects cover many counties but Cumberland County coverage was not checked [24] S. The Virginia lidar program and 3DEP coverage were not checked (gap).

**Maps.** The Fry-Jefferson map of Virginia (drawn 1751, first published 1753, 1755 edition at LOC) shows the Great Wagon Road, public domain per NCpedia [26] S; Lewis Evans, *A General Map of the Middle British Colonies* (1755; LOC copy; rights line not confirmed) [26] S. Both are small-scale road maps, not terrain sources.

**The 1737 Walk.** The Lenape mission needs a forest trail, a river bank and a Lenape town edge in the Delaware valley (Bucks County to the Lehigh, `native-nations.md` and `colonial-life.md` Hook 3). The sources I read give no place-level terrain for the walk's route beyond the general forest [37]. Use the S13 forest kit plus a small river window from the Pennsylvania lidar (gap: the PHMC page on the Walking Purchase is not in my sources).

### 4.4 The open R-13 question: can the Act I backcountry set merge with an Act II set?

**Short answer: yes at the kit level, and at the terrain level only if the Act I mission moves west.**

| Option | What is shared | History check | Cost to build | Risk |
|---|---|---|---|---|
| **A. Merge terrain and kit (Laurel Highlands)** | One DEM window family near Great Meadows (Fayette County). The Act I claim sits in a hollow near the Great Meadows crop; the same forest, ford and meadow serve Act II | In 1753 Christopher Gist took up about 2,500 acres at the foot of Laurel Hill and settled about eleven families for the Ohio Company (the Pennsylvania marker places it between the Monongahela and the Youghiogheny near Uniontown; the link to Mount Braddock is disputed) [29] S. Few other settlers were west of Laurel Hill before 1754 (G). Whether Ulster Scots-Irish families were among Gist's settlers is **not documented** in what I found | Lowest: one terrain download, one kit | An Ulster Scots-Irish family on the Great Wagon Road would more plausibly stop in the Cumberland or Shenandoah valleys; a claim in the Laurel Highlands needs a flagged composite (an Ohio Company settler family) and a History Note |
| **B. Share the kit, separate terrain windows (recommended)** | Cabin, split-rail fence, ford, corn patch, forest trees, stockade parts, wagon and team, tavern or store. Two terrain windows: a valley window (S3) and the Laurel Highlands windows (S4) | Matches the documented road (Cumberland and Shenandoah valleys) and still ties to Act II by theme (settlers pushing west; Gist's settlement as a closing caption) | Low: the terrain window is small; the kit is the large cost and it is shared | The valley window is one more heightmap and one more small texture set; ADR 0007's "frontier forts" set stays one set because the kit is one |
| **C. Merge into Great Meadows itself** | The Act I claim is built on the Great Meadows crop as a pre-war farm clearing | Washington's camp and the fort came in 1754; the meadow is a "logical place" for a clearing but there is no record of a farm there [7] O | Zero extra terrain | Looks like a stretch; the 1754 landscape is reconstructed for the fort, so the "farm" version needs a second art pass |

**Recommendation.** B, with A as an acceptable upgrade if R-13 wants the Act I and Act II protagonists to live on the same ground. Under B the pack budget (location set ≤ 10 MB Low, 30 MB High, ADR 0007) is met by sharing one kit pack and adding a roughly 3 to 5 MB valley terrain tile (G; sizes depend on the engine's terrain format).

## 5. Act II sets: western Pennsylvania, the St. Lawrence and the lakes

`french-and-indian-war.md` ranks four Act II missions (Great Meadows 1754 including the Jumonville Glen; the Monongahela 1755; the Plains of Abraham 1759; Bushy Run 1763) on two sets (A western Pennsylvania frontier, C St. Lawrence) and lists alternates on set B (northern lake forts) [37]. ADR 0008 gives Act II three missions, so the final slate may use only A, or A plus C.

### 5.1 S4: Western Pennsylvania frontier (set A)

| Crop | Real place | Area | What the sources say | Data and maps |
|---|---|---|---|---|
| **Great Meadows** (Fort Necessity, 3 to 4 Jul 1754) | Fort Necessity National Battlefield, main unit, Fayette County | 0.6 km2 | Open wet meadow bounded by thick forest of very large trees; a small stockade and a long low wall; Washington had no time to clear the trees back [37]. NPS: the surrounding battlefield is restored to its 1754 look as closely as possible, the 1950s excavations showed the reconstructed fort sits on the original ground, the earthworks are "low grassy mounds", and a paved trail runs about 300 yards from the visitor center [7] O | DEM: 3DEP or Pennsylvania QL2 lidar for Fayette County, coverage not confirmed [24] S. NPS park is about 900 acres in three units [7] S |
| **Jumonville Glen** (28 May 1754) | Jumonville Glen unit, about 7 to 8 miles north-west of the main unit (sources give 7, 7.5 and 8 miles) [7] S | 0.4 km2 | A wooded ravine below high ground, thick with trees and boulders, with sandstone ledges, dawn after a stormy night [7][37] S. A short loop trail of roughly half a mile runs through it [7] S | Same DEM family. No unit acreage found. The 7 to 8 mile separation means the glen and the meadow are two crops, as `french-and-indian-war.md` already treats them |
| **Monongahela** (9 Jul 1755) | The field at Braddock, Allegheny County, about eight miles from Fort Duquesne at the Forks | 0.8 km2 | A narrow cut road through dense forest; the 1755 plan shows river-terrace bluffs; Native and French fighters fired from behind trees and rocks in **two deep ravines** (NPS handbook and a search summary) [37][30] S. The Orme plan gives Frazier's House to Fort Duquesne as 7 computed miles [30] O | **Do not build from the DEM**: the field is now the town of Braddock and an industrial river bank (G; I did not find a source that describes the survival of the ground). Build the ravines and road from Orme's and Mackellar's plans and the Great Meadows forest kit. Rights on both plans are unclear [30] O |
| **Bushy Run** (5 to 6 Aug 1763) | Bushy Run Battlefield, a Pennsylvania Historical and Museum Commission site, Westmoreland County | 0.9 km2 | Acreage varies by source (213, 218, 230 and 250+ acres); open spaces and wooded trails; the Edge Hill "flour bag fort" site has a monument; much of the field became farmland in the late 18th and 19th centuries [34] S | PA lidar for Westmoreland County, coverage not confirmed [24] S |

**Common Act II kit.** Forest (oak, chestnut, hickory; G), ravine, stream, meadow, log stockade, forest road, ford, hill clearing. The kit also serves Act I option A and Act V frontier missions (`french-and-indian-war.md`) [37].

**Braddock Road trace.** The historic trace crosses the Fort Necessity park through forests, meadows and streams and parallels US Route 40 for about a mile; most of the trace is private land [7] S. The Braddock Grave unit is about 1 to 1.5 miles west of the main unit [7] S. It is the easiest real-world model for the cut road at the Monongahela.

**Gist's settlement and Dunbar's camp.** Gist's plantation (the 1753 settlement) was the Virginians' base in 1754 and the French burned its storehouse and house after Fort Necessity [29] S. Dunbar's slower baggage column lay nearly 60 miles behind Braddock's column [37]. Neither is a crop proposal; both are caption and map-marker material.

### 5.2 S5: St. Lawrence and Quebec (set C, optional)

- **Real places.** Anse-au-Foulon (a cove about 3 km upstream of Cap Diamant, at the foot of a cliff about 53 m high leading to the plateau), the Plains of Abraham (now the Battlefields Park), and the walled city for 1775 [S, Canadian Encyclopedia in a search summary]. The Battlefields Park is run by the National Battlefields Commission [S].
- **Proposed crops.** Cliff and cove 0.5 km2 (the stealth climb); the plateau 0.9 km2 (the line). The 1775 assault on the Lower Town (Dec 1775) would need a third crop in the old city, a different terrain, so reuse is partial (G).
- **Data.** Outside 3DEP; NRCan's HRDEM 1 m covers Quebec City (licence terms to confirm) [25] S. This is one extra data pipeline for one mission, which is a reason to treat S5 as the first set to cut.
- **Modern change.** The cove is now port, rail and road works (G). Rebuild the cove, the cliff path and the plateau edge from period plans and views (Richard Short's and Hervey Smith's views and the Jefferys and Faden plans are the standard references, G; none opened).
- **Status.** Cut (ADR 0011 D-10): the Plains of Abraham is an Act II History Notes card, not a mission, and this crop is not built.

### 5.3 Alternates

- **Northern lakes forts (set B in `french-and-indian-war.md`):** Fort William Henry (Lake George), Carillon, Niagara, Oswego. One lakeshore-fort kit would serve all; I did not research the sites' terrain or data. Fort Ticonderoga and Lake Champlain in Act IV could reuse the same kit (G).
- **Kennington Cove, Louisbourg:** a rocky cove under the Fortress of Louisbourg (Parks Canada). Not researched; treat as part of a Canadian pipeline with S5 (gap).

## 6. Acts III to VI sets

Shorter treatment than Sections 3 to 5: each set gets its places, crops, data and modern changes. Coordinates are not given unless I have a source; the level team should place windows from the NPS or museum GIS where one exists.

### 6.1 S6: Boston and Charlestown (Acts III and IV)

The Boston set serves the most missions of any set (Act III's Stamp Act, Massacre and Tea Party with ADR 0008 D-08 role segments; Act IV's Midnight Ride, Bunker Hill, Dorchester Heights and the evacuation). One building kit (Georgian brick and wood houses, wharves, ships), four crops:

| Crop | Places | Area | Notes |
|---|---|---|---|
| **S6a North End and Charlestown** | See Section 3.1 | 0.96 km2 | Slice map M1 |
| **S6b King Street and Dock Square** | Town House (Old State House, 1713), the Massacre site, Faneuil Hall (1742), Dock Square, the Liberty Tree site (Hanover Square, cut down in 1775), the head of Long Wharf | about 0.8 km2 (G; 1.0 km by 0.8 km) | Surviving buildings give strong anchors (G). King Street ran down to Long Wharf, which stretched far out into the harbor (G; the Leventhal and Page plans show it). The Massacre and the stamp-distributor mission (Andrew Oliver) can share this crop |
| **S6c Griffin's Wharf (Tea Party)** | The wharf, the ships *Dartmouth*, *Eleanor* and *Beaver*, Fort Hill and the town behind | 0.5 km2 | The exact wharf site is disputed: one account places it under the western part of the 510 Atlantic Avenue hotel footprint; another says the museum marker is about 500 ft east of it; a third guesses the foot of Pearl Street (then Hutchinson Street) [18] S. The area was a mud flat reclaimed when Fort Hill was cut down [18] S. Treat the exact wharf position as G and flag it in the History Notes |
| **S6d Breed's Hill and the Charlestown peninsula** | Redoubt on Breed's Hill (62 ft), Bunker Hill (110 ft), Morton's Hill (35 ft), the Neck, Moulton's Point landing | 1.0 km2 | Heights from NPS [6] S. NPS says Breed's Hill remains about that height, which conflicts with the idea of 19th-century grading; I did not resolve it. The Neck is under modern roads and rail. Use the Page 1775 plan [41] |

Dorchester Heights and the Roxbury lines (Act IV) are not researched here (gap); the Neck plans in Leventhal's holdings cover the Boston Neck fortifications [11] S. The 1775 Neck, with its gate and guardhouse, matters for the Dawes side of the Midnight Ride (`midnight-ride.md`).

**Data.** MassGIS 0.5 m DEM [8] S; period shoreline from Section 2.3.

### 6.2 S8: New York (Brooklyn and Manhattan)

- **Battle Pass crop (0.9 km2).** The pass was also called Flatbush Pass, Valley Grove or the Porte, in what is now Prospect Park, and ran through the Heights of Guan along the Native trail Mechawanienck that preceded Kings Highway; Sullivan's men held it on 27 Aug 1776 until the British flanked it through a pass farther east [33] S. The park is Olmsted and Vaux's design of the 1860s (G) but keeps the ridge form, and the Long Meadow is the open ground the retreating Americans crossed [33] S.
- **Gowanus crop (0.8 km2).** The Old Stone House (Vechte-Cortelyou House, built 1699 on the Gowanus Road, in Washington Park; the original location is disputed because a dig found nothing and one account puts it on an island in the creek) and the Red Lion Inn at the junction of three country roads [33] S. The retreat crossed Gowanus Creek and its marsh to reach Brooklyn Heights [33] S. The creek is now the Gowanus Canal (G).
- **Ferry landing crop (0.6 km2, shaped as a strip).** The Brooklyn Heights landing and the 29 to 30 Aug night retreat (M14); needs the water, the boats and Fulton Ferry. R-24 measured the river at the Fulton ferry in 1776 at about 0.8 km: Johnston (1878) works from the Brooklyn Bridge piers, which stand 800 ft and 200 ft out from the 1776 shores of a 1,600 ft strait, to about 790 m, and Smyth, a British traveller of the occupation, has "something more than half a mile" [43]. Tallmadge's "full a mile" is a memoir written decades later and is not used. The crop is therefore a strip about 1.0 km west to east by 0.6 km north to south (0.6 km2, set by area only): a 700 m corridor (800 m at most) with about 150 m of shore at each end, which is the real width less the shore stages (ADR 0019, ADR 0012 S-60). **No crop coordinates exist yet for the 700 m corridor strip inside the S8 ferry crop; the M14 data task assigns them (and the terrain crop id), not the script (ADR 0019, M14 script rulings).** If the level builder cannot hold the strip inside 0.6 km2, the fallback is a 600 m corridor, with the stage card and the History Note giving the real width. The Brooklyn end holds the documented landing (Ferry Road, the stone ferry-house site, the Corporation House, the Rapalje house and the market, from the 1977 Landmarks Preservation Commission report); the Manhattan landing and the stairs are reconstructions, and the Ratzer plan and the 1774 Peck Slip plan are still unopened (gap) [43].
- **Manhattan.** Lower Manhattan, Kip's Bay and the Common are for Act IV's Declaration reading, Hale and the later evacuation; the shoreline is mostly fill and the best reference is Ratzer's plan (1766 to 1767) and Montresor (both unopened) (gap).
- **Data.** NYC 2017 topobathymetric lidar, 1 ft, hydro-flattened, with interpolated ground under dense vegetation; request Brooklyn tiles from the NOAA coastal lidar bucket [23] S. The interpolation means Prospect Park's tree-covered slopes are less reliable than the streets (G).
- **Brooklyn Public Library's Revolutionary War map** (a PDF of the 250th anniversary) lists battle sites by neighborhood [33] S. It is the quickest modern index.

### 6.3 S9: Delaware Valley winter (Trenton, Princeton, Valley Forge)

Three winter sites with one Piedmont snow-and-fence kit.

- **Trenton (26 Dec 1776).** King and Queen Streets, the Assunpink Creek crossing, the Hessian barracks and the approach roads; McConkey's Ferry (Washington Crossing Historic Park in Pennsylvania, Washington Crossing State Park in New Jersey) for the crossing. I found no place-level terrain source for either bank (gap). Trenton's streets are modern city, so build from period plans and the creek and bluff in the lidar (G).
- **Princeton (3 Jan 1777).** Princeton Battlefield State Park: the Clarke House (1772, still standing; Mercer died there), the Mercer Oak (fell in March 2000; a replacement grown from its acorn stands beside the stump), Maxwell's Field where Washington charged, and Mercer Road (1807) which bisects the park. A restoration is removing invasive growth near Maxwell's Field to recover the 1777 view [35] S. One search summary gave the park as 681 acres, which looks wrong for the battlefield unit; I did not use it (see Uncertain).
- **Valley Forge (19 Dec 1777 to 19 Jun 1778).** The NPS landscape page says a soldier arriving in December 1777 saw an open, rolling landscape divided into many small crop fields and pastures by fences and hedgerows, with woodlands and charcoal hearths on the mountains [19] S. The encampment turned it into "wooden cities" by brigade [19] S. Hut counts differ by source (more than 800 in a National Register text; more than 1,500 by NPS; about 2,000 by a preservation page) [19] S. Duportail's 1778 "Brouillion et plan du camp de Vallee Forge" is described by NPS as the most accurate map of the encampment; Muhlenberg's and Weedon's brigades' huts lay along the Outer Line [19] S. The Inner and Outer Lines are inside today's park [19] S. NPS says the present landscape keeps its landform, topography, views and aspect but shows neither the wartime devastation nor the earlier industrial village [19] S. Proposed crop 0.9 km2 on the Outer Line with a brigade hut street, a redoubt and a farm field (G).
- **Reuse.** Brandywine, Germantown and Paoli use the same fences, farmhouses and woodlots in autumn colors (G).
- **Data.** PASDA for Valley Forge (Montgomery and Chester counties, coverage to confirm), NJ lidar for Trenton and Princeton (not checked).

### 6.4 S10: Saratoga

- **Places.** Freeman's Farm (the former farm of John Freeman, a Loyalist who left; a 1926 map labels it 179.95 acres) and the Barber Wheatfield (NPS ran a 2019 to 2021 archaeology project there with drone and geophysical surveys), and the Neilson farm, Bemis Heights, Balcarres Redoubt and Breymann's Redoubt [32] S.
- **Terrain.** The NPS handbook describes sharply rising bluffs, deep ravines and rolling hills; at the Barber Farm the British front was mostly open but the flanks rested in woods, and American riflemen fired from the woods west of the farm [32] S.
- **Crops.** Freeman's Farm and Barber Wheatfield 0.8 km2; Bemis Heights and Neilson farm 0.9 km2. The surrender at Schuylerville (17 Oct) is outside the battlefield unit and would be a separate small crop if a mission uses it (not researched).
- **Change.** Low: it is one of the best-preserved battlefields (NPS cultural landscapes inventory completed in 2011, not opened) [32] S.
- **Data.** New York State's DEM and lidar through gis.ny.gov (not checked for this county) [23] S.

### 6.5 S11: Carolina Piedmont

- **Cowpens (17 Jan 1781).** The park has over 800 acres of mixed forest and grassland; the 1781 ground was slightly rolling with hillocks and low places that could hide mounted men, and a forest floor cleared of undergrowth by cattle; the name "cow pens" comes from a frontier pasturing ground on the road to a ford of the Broad River; Tarleton saw park-like terrain suited to his dragoons [20] S. NPS keeps the core battlefield open, lets much land revert to forest, and uses fire to clear the floor [20] S. The Green River Road (Mills Gap Road) segment is 1.6 miles long [20] S. Crop 0.9 km2.
- **Guilford Courthouse (15 Mar 1781).** Rolling ground with scattered patches of dense woods and clear fields; Greene's three lines, the third behind a clearing on higher ground; NPS removed much of the later designed landscape to restore the 1781 look; the tour road follows the Salisbury Road (now New Garden Road) [21] S. Crop 0.8 km2.
- **Kings Mountain (7 Oct 1780).** A ridge. NPS's forest page says the 1780 vegetation still reflected earlier land management and shows an open forest area on the battlefield; the snippet cut off before saying which practice, so I did not confirm burning [21] S. Crop 0.6 km2 on the ridge.
- **Camden and the Charleston siege** are not researched (gap): Camden is open pine land (G), Charleston is a lowcountry city and needs a city crop.
- **Data.** SC and NC lidar via 3DEP (not checked). Pine-oak open woodland with grass floor is the main art note.

### 6.6 S12: Yorktown

- **Redoubts 9 and 10 (14 Oct 1781).** Two detached earthworks about 400 yards ahead of the British inner line that blocked the Allied second siege line. Redoubt 10 stood nearest the York River (square, smaller); Redoubt 9 was about 300 yards south-west (a pentagon, 103 yards in perimeter). The Americans took Redoubt 10 in about ten minutes and the French took Redoubt 9 in about thirty; a Grand American Battery was then built between them [22] S. A 1.0 by 0.7 km crop fits both with the ground between (0.7 km2, G).
- **Village and waterfront crop (0.6 km2).** The village on the bluff above the river, the British inner line and the harbor with sunk ships (G; not researched beyond NPS pages named in a search). **Surrender Field and the Moore House** (0.5 km2) for the surrender and negotiations; not researched for terrain.
- **Maps.** Bauman's plan of the investment of York and Gloucester (1782) and French plans are the standard references (G; loc.gov unopened). NPS's Colonial National Historical Park handbook pages on the siege exist (hh14b5 and hh14b6) and surfaced in a search [22] S.
- **Change.** Medium: NPS has kept and restored earthworks; the shoreline has moved and modern roads cross the siege lines (G).
- **Data.** Virginia lidar via 3DEP (not checked).

### 6.7 What is not covered

Louisbourg, Lake Champlain, Hudson Highlands, Monmouth, Savannah, Charleston, Camden, Dorchester Heights and Brandywine are not researched here (gaps). If R-12 picks any of them as a fresh mission, it adds a set unless it reuses a kit as noted in Section 1.

## 7. Vegetation and land-use cover by set and season

### 7.1 General rules for the art team

1. **18th-century New England and Mid-Atlantic farm country was more open than today.** The NPS North Bridge inventory records that all of the unit was cleared for agriculture by 1775, that Concord had cleared 30 percent of its forest by 1700, and that fields and wet meadows have reverted to forest since [1] O. Malcolm used John G. Hales's 1830 maps for land use and reasons that "the area that was woodland in 1830 was woodland in 1775" [2] O. So: take **woodland from 1830 maps, open land from the absence of woodland**, and never from modern canopy.
2. **Walls and fences.** Along the Battle Road: stone walls bordering the road and parcels, a stone wall down the middle of a rangeway, and post-and-rail fences like those in Doolittle's prints [2] O. Colonial fences and walls mostly kept livestock **out** of fields; cattle, sheep and pigs roamed the undivided commons (forest and pine plains) [1] O. A low, broad wall of very large stones lined the North Bridge causeway [1] O.
3. **Houselot pattern.** A typical lot was a house, barn and outbuildings, cowyard, kitchen garden, often an orchard, plus tillage, pasture, meadow and woods; houselots were six to eight acres in the 17th century, with meadow lots of two to four acres and upland field and forest lots up to ten acres [1] O. Orchards sat near the house and cider mills were common [2] O.
4. **Wet meadows** supplied winter hay; they sat along rivers and brooks and were commonly held in the early period [1] O.
5. **Leaf state in April 1775 is not documented.** I found no diary entry on buds or blossom for 18 to 19 April. A Blue Hill Observatory piece reads Doolittle's Concord print (cumulus clouds, leafed trees) as a sign of a mild spring, but that is an inference from an engraving, not a record [31] S. Recommendation: put the Midnight Ride and Lexington dawn in **bare-to-budding** woods with pale green grass starting (G, ordinary for eastern Massachusetts in mid-April) and keep the Doolittle-based "fully leafed" reading as a Settings option or a History Notes remark.

### 7.2 Cover by set

Seasons are the dates of the missions in the research docs. "G" marks art-direction inference where no source describes cover.

| Set | Date and season | Open land | Woods | Water and wet ground | Fences, walls, structures | Source |
|---|---|---|---|---|---|---|
| **S1 ship and Delaware** | Autumn arrivals typical (G) | n/a | n/a | Open sea, a low marshy or sandy shore on the Delaware (G) | Deck, hold, rigging | G |
| **S2 Philadelphia** | c. 1750, season set by mission | Streets, market sheds, wharves | A few street trees, none dominant (G) | Sandy river edge, Dock Creek marsh | Brick and frame buildings, wharf timbers, market stalls | [27][28] S |
| **S3 backcountry valley** | Spring to autumn 1753 (Wachovia party arrived in Nov) | Corn among stumps, a kitchen garden, pasture, hay meadow | Oak-hickory woods behind the clearing (G) | Ford, creek | Round-log cabins, split-rail fences, Conestoga wagon | [37] for the farm routine; G for species |
| **S4 Great Meadows** | 3 to 4 Jul 1754, summer, heavy rain | Open wet meadow | Thick forest of very large trees at the edge | Standing water in trenches, a stream | Small stockade, low long wall | [37][7] |
| **S4 Jumonville Glen** | Dawn 28 May 1754, spring after a stormy night | Little | Wooded ravine with boulders | Wet ground after rain | Sandstone ledges | [37][7] S |
| **S4 Monongahela** | 9 Jul 1755, midsummer | A cut road a few men wide (width not found) | Dense forest on both sides, two deep ravines | The river and terrace bluffs behind | None | [37][30] |
| **S4 Bushy Run** | 5 to 6 Aug 1763, late summer | A hilltop clearing, later farmland | Wooded ridges | Springs and small streams (G) | Wagon road, a flour-bag redoubt | [34] S |
| **S5 Quebec** | 13 Sep 1759, early autumn | Plateau fields and farms | Woods along the cliff edge (G) | The river and the cove below the 53 m cliff | A guard post and path at the top | [S] Canadian Encyclopedia |
| **S6 Boston, North End** | 18 Apr 1775, night | Common and wharf-side yards | A few gardens and orchards on Copp's Hill (G) | Tidal river; moonlit water (`midnight-ride.md`) | Georgian brick and wood houses, wharves, ships | [37] |
| **S6 King Street** | 5 Mar 1770, snow and cold (`road-to-revolution.md`) | Cobbled street | None | None | Brick Town House, shops, a snow-packed street | [37] |
| **S6 Tea Party wharf** | 16 Dec 1773, cold night | Wharf deck | None | Harbor at the wharf; mud flats nearby | Ship rigging, tea chests | [18] S for the site |
| **S6 Breed's Hill** | 17 Jun 1775, summer, hot | Fields of grass and hay (ABT and others describe long grass; not opened, G), rail fences | A few trees; Charlestown burns | Marsh at Charlestown Neck | Rail fences, the hastily built redoubt | [6] S, G |
| **S7 Lexington Green** | 19 Apr 1775, dawn | Open common, pasture, meadow | Woodland along back lots and the south | Swamp strips between lots | Walls and rail fences, a tavern, meetinghouse | [2] O |
| **S7 North Bridge** | 19 Apr 1775, mid-morning | Tillage, wet meadow, enclosed calf pasture, orchards behind houselots | Mostly cleared; scattered woods on edges (G) | The Concord River and a four-acre swamp under the causeway | Stone walls, farm lanes, the 600 ft causeway with a stone wall, a planked bridge | [1] O |
| **S7 Meriam's Corner and Bloody Angle** | 19 Apr 1775, noon to 2 p.m. | Pasture, meadow, tillage; the Great Pasture of small parcels with scrubby trees | A woodlot south of the second turn; wood pasture with large shade trees to the west; woods on the east of the road | Elm Brook, Tanner Brook | Stone walls, a small orchard at the S-curve, a road cut, the Meriam houses and barns | [2][3] O |
| **S7 Menotomy** | 19 Apr 1775, 4 to 6 p.m. | A strung-out village with fields behind | Hills and rocks south of the road | Spy Pond | Taverns, houses, farm walls | `lexington-concord.md` [37]; G for cover |
| **S8 Brooklyn** | 27 to 30 Aug 1776, late summer; on the night of 29 to 30 Aug rain and a northeast gale until about 23:00, calm after, fog only before dawn [43] | Open meadow (Long Meadow), farm fields on the Gowanus Road | Wooded ridge of the Heights of Guan | Gowanus Creek and its marsh | Stone house, inn, farm lanes | [33] S |
| **S9 Trenton** | 26 Dec 1776, snow and sleet | Snow-covered streets, fields | Bare trees | Icy Delaware, Assunpink Creek | Stone and frame buildings | [37]; G for snow |
| **S9 Princeton** | 3 Jan 1777, frost | Maxwell's Field, open farmland | Orchard and woods near the Clarke House (G) | Stony Brook (G) | The Clarke House (1772), fences, an oak | [35] S |
| **S9 Valley Forge** | 19 Dec 1777 to 19 Jun 1778, winter to early summer | Small crop fields and pastures divided by fences and hedgerows | Woodland and charcoal hearths on the hills; woods cut for huts and fuel | Schuylkill and Valley Creek (G) | Log huts by brigade, fences, hedgerows, redoubts | [19] S |
| **S10 Saratoga** | 19 Sep and 7 Oct 1777, autumn | Open fields (Barber Wheatfield, Freeman's Farm) | Woods on the flanks and west of the Barber farm | River flats; ravines | Farm fences and log buildings (G) | [32] S |
| **S11 Cowpens** | 17 Jan 1781, winter dawn | Grass floor | Open, park-like woodland with undergrowth cleared by cattle | Low places and small streams | Green River Road, a few log buildings (G) | [20] S |
| **S11 Guilford** | 15 Mar 1781, late winter | Clear fields (plowed or grass, G) | Scattered patches of dense woods | Streams (G) | The Salisbury Road, a clearing for the third line | [21] S |
| **S11 Kings Mountain** | 7 Oct 1780, autumn | Little | Open forest on a ridge | Springs (G) | None | [21] S |
| **S12 Yorktown** | Sep to Oct 1781, autumn | Tobacco fields and fallow, siege works of raw earth | Pine and oak patches (G) | York River, ravines | Earth redoubts, gabions, tents, the Moore House | [22] S; G for cover |

### 7.3 Season handling

- **Winter sets** (S9, S11 Cowpens, S6 King Street, Tea Party): one snow-and-frost material set on the shared kit.
- **Leaf-on summer sets** (S4, S6 Breed's Hill, S8): full canopy and tall grass.
- **Autumn sets** (S5, S9 Brandywine reuse, S10, S11 Kings Mountain, S12): one color-shift material set (G).
- **Spring sets** (S7, S6 Midnight Ride): bare to budding trees with green grass (user decision, ADR 0011 D-23), wet ground, mud on dirt roads (inferred from the rain on the 18th) [31] S.
- Recoloring one tree set across three seasons is cheaper than three tree sets; use texture-array variants (ADR 0007's atlas guidance).

## 8. Recommended merges and crops for R-12

### 8.1 From 13 candidates to 10 sets (plus one optional)

ADR 0007 lists ten shared sets: Boston, the Lexington-Concord road, New York, Philadelphia, Valley Forge, Saratoga, the Carolinas, Yorktown, the frontier forts and the Atlantic crossing. My candidates map onto them with three adjustments.

| # | Set | Built from | Crops (km2) | Acts it can serve | Pipeline cost | Notes |
|---|---|---|---|---|---|---|
| 1 | **Atlantic crossing and Delaware approach** | S1 | Ship; one shore vignette | I | None (no DEM) | Cheapest set |
| 2 | **Philadelphia** | S2 | Waterfront 0.7 | I, V (occupation, optional) | High (reconstruct waterfront) | One wharf crop serves the contract sale and the Printer's Boy |
| 3 | **Frontier (Laurel Highlands plus valley window)** | S3, S4, S13 | Valley window 0.8; Great Meadows 0.6; Jumonville 0.4; Monongahela 0.8; Bushy Run 0.9 | I, II, V | Medium (Monongahela is a rebuild) | **Merges Act I backcountry with Act II set A at the kit level.** Terrain merge only under option A in 4.4 |
| 4 | **Boston and Charlestown** | S6 | North End 0.96; King Street 0.8; Tea Party 0.5; Breed's Hill 1.0 | III, IV | High (landfill) | Largest reuse (up to six missions); keep Griffin's Wharf small |
| 5 | **Lexington-Concord road** | S7 | Green 0.91; North Bridge 0.80; Meriam's Corner 0.77; optional Bloody Angle 1.0, Menotomy 1.0 | IV | Low | The slice. One kit, four to five crops |
| 6 | **New York** | S8 | Battle Pass 0.9; Gowanus 0.8; ferry 0.6 (a strip about 1.0 by 0.6 km for the M14 corridor of about 700 m; 600 m fallback) | IV, V, VI epilogue | High (city, Gowanus) | Dense city; build from the park ridge and marsh |
| 7 | **Delaware Valley winter** (Trenton, Princeton, Valley Forge) | S9 | Trenton 0.7; Princeton 0.8; Valley Forge 0.9 | V | Low to medium | **Merge recommended**: three winter sites on one kit; ADR 0007 names only "Valley Forge" |
| 8 | **Saratoga** | S10 | Freeman's Farm 0.8; Bemis Heights 0.9 | V | Low | Well preserved; river-bluff kit reusable for Hudson Highlands |
| 9 | **Carolinas** | S11 | Cowpens 0.9; Guilford 0.8; Kings Mountain 0.6 | VI | Low | One pine-oak kit; Camden and Charleston are gaps |
| 10 | **Yorktown** | S12 | Redoubts 0.8; village 0.6; Surrender Field 0.5 | VI | Medium | NPS earthworks still exist |
| (11) | **St. Lawrence and Quebec** (optional) | S5 | Cliff 0.5; Plains 0.9 | II, IV | **High**: Canada data, no US pipeline reuse, 1775 needs a different crop | Not in ADR 0007's list; cut first. Replace with a Western Pennsylvania Act II mission |

The three adjustments to the ADR's list: (a) Quebec is not among its ten and is optional; (b) Trenton and Princeton fold into the Valley Forge set; (c) the Act I backcountry folds into the frontier set at the kit level.

### 8.2 Recommended crops for the slice (the build order)

1. **M3 North Bridge** (0.80 km2) and **M4 Meriam's Corner** (0.77 km2): lowest change, best sources (NPS inventory and Malcolm's report), start here.
2. **M2 Lexington Green** (0.91 km2) with the M2b strip.
3. **M1 North End and Charlestown** (0.96 km2) last: it needs the shoreline reconstruction and the most hand work; road vignettes R1 to R3 can be built as flat stage sets.

The Midnight Ride mission then uses M1, R1 to R3, and M2 plus M2b (three sets of terrain plus three stage sets). The Lexington and Concord pair uses M2 and M3; M4 is the optional third. Total terrain data for the slice is about 3.7 km2.

### 8.3 Decisions for the Lead Architect or the user (not mine)

1. **Act I and Act II terrain merge.** Option A, B or C in Section 4.4. I recommend B (shared kit, separate small terrain windows); A is the upgrade if the protagonists should share ground.
2. **Keep Quebec or cut it.** If R-12 chooses a fourth Act II mission on the Pennsylvania frontier, Quebec disappears from the set list and the Plains of Abraham becomes a History Notes card; Act IV's 1775 Quebec assault would then need its own old-city set or be cut.
3. **Boston crop count.** Four crops is the maximum; if budget presses, drop S6c (Tea Party wharf) by setting the Tea Party on a corner of S6b's wharf (G), which gives up site accuracy.
4. **Trenton and Princeton in the Valley Forge set.** Confirms ADR 0007's count at ten.
5. **Rotated crop for M1.** Needs an engine answer on rotating terrain windows.
6. **Share-alike map licences.** Decide whether the project accepts CC BY-NC-SA material (Rumsey, some Leventhal items) as tracing reference only (my recommendation) or avoids it entirely.

### 8.4 Pack-budget sketch (G, for discussion)

ADR 0007 allows a location set 10 MB on Low and 30 MB on High. At 0.8 km2 with a 2 m heightmap grid (about 400 by 400 samples) a terrain tile is tiny; textures, trees and the building kit dominate. The set with the heaviest kit (Boston) will be the budget risk; the sets with no buildings (the Carolinas, Saratoga) have room for more crops. Sets with several crops (Lexington-Concord, Boston, frontier) should share one kit pack and ship each crop as only a heightmap, a splat map and a prop list. I have not measured any size; the level and art leads own the numbers.

## Uncertain / disputed

1. **Who stood on the Muster Field at the North Bridge.** The NPS inventory's overview says the minutemen and militia gathered on the hilltop west of the bridge "today known as the Muster Field"; its detailed history says one British guard company stood in Capt. David Brown's cow pasture on the high ground "known today as the Muster Field", and that the militia first formed on Punkatasset Hill (outside the unit) [1] O. Coburn (in `lexington-concord.md`) puts the militia on a hill about a quarter mile west. Settle the positions on the NPS GIS before blocking out M3.
2. **Area of the slice maps in the battle docs.** My arithmetic gives 2.05 km2 for midnight-ride Map 1 and 0.47 km2 (not 1.5) for the stated box of Map 2. Either the area figure or the box in `midnight-ride.md` is off; the crops in Section 3 do not depend on it.
3. **Rounded coordinates.** Revere House, Old North, Copp's Hill, City Square, the Neck and the Philadelphia centre are my rounded estimates (G); the Meriam's Corner position is NPS's (via a search result); Lexington Green comes from a hiking site and a topo site [39]; the North Bridge and Hartwell Tavern positions come from a general reference site and are G.
4. **Boston landfill extent.** A blog cited in a search says the original 487-acre peninsula is now surrounded by about 500 acres of fill. I did not use the "doubled" figure as fact and the NPS says its own 1630 shoreline is a single hand-drawn copy on a modern map [17] S.
5. **Breed's Hill height today.** NPS gives 62 ft and says the hill remains that height; other accounts say Breed's Hill was graded. I did not resolve this [6] S.
6. **Griffin's Wharf position.** Three different placements (under the hotel; 500 ft west of the marker; the foot of Pearl Street) [18] S.
7. **Lexington Green size.** 1.75 acres plus about an acre eleven years later (NHL nomination as summarised), or "two acres" elsewhere [38] S.
8. **Distances along the Battle Road.** Trail length 5 or 5.5 miles; Brooks Hill "about a mile" from Meriam's Corner (NPS) while the Bloody Angle marker is listed at about 0.8 miles from Meriam's Corner and Hartwell Tavern in one summary [3][40] S. Coburn's 60-foot Brooks Hill rise and the North Bridge hill's 40 feet are single-source and unverified against lidar.
9. **Fort Necessity unit distances.** Jumonville Glen 7, 7.5 or 8 miles from the main unit; Braddock Grave 1 or 1.5 miles west [7] S.
10. **Bushy Run acreage.** 213, 218, 230 or 250+ acres [34] S. Princeton Battlefield: one summary said 681 acres, which I did not use [35] S.
11. **Scull's map.** A 1762 Scull map could not be confirmed and one source says Scull died in 1761 [27] S.
12. **Gist's settlement.** Eleven families at the foot of Laurel Hill (a 1950s history), a marker that places it between the Monongahela and Youghiogheny near Uniontown, and a disputed link to the Mount Braddock name [29] S. Whether any settler was Ulster Scots-Irish is undocumented.
13. **Valley Forge hut counts.** More than 800, more than 1,500, or about 2,000 [19] S.
14. **Dock Creek covering.** 1790s (NPS) or by 1820 [28] S.
15. **Fry-Jefferson date.** Drawn 1751, first published 1753, 1755 edition (LOC) [26] S.
16. **Leaf state, 18 to 19 April 1775.** Undocumented; the Doolittle-based reading is an inference [31] S.
17. **Monongahela field survival.** I assumed heavy modern change (G). I found no source that says how much ground is intact.
18. **Rights.** LOC says its map collections are free to use unless an advisory says otherwise but older pages place the burden on the user [10] S; Rumsey's "commercial" is defined narrowly and its images are CC BY-NC-SA [12] S; Leventhal partner-institution maps are not downloadable [11] S; the Royal Collection Trust page states no terms [30] O. Nothing here is legal advice.
19. **Wolfe's cliff.** The 53 m height and 3 km distance come from one encyclopedia summary [S].

## Gaps

- Not opened: every loc.gov item page (HTTP 403), every leventhalmap.org page (certificate error), hmdb.org (403), the Lexington Green NHL nomination (scanned image), the NPS Fort Necessity foundation document (binary), Mackellar's manuscript, Ratzer's plan, Bauman's plan, the Welikia data, the British Library King's MS 212.
- Not checked: 3DEP 1 m coverage for Fayette, Westmoreland, Cumberland, Montgomery and Chester counties (PA), Mercer County (NJ), Saratoga County (NY), York County (VA), Cherokee County (SC), Guilford County (NC); the licence of NRCan HRDEM for Quebec; MassMapper download steps and file sizes.
- Not researched: Louisbourg and Kennington Cove, Lake Champlain and Ticonderoga, Hudson Highlands, Dorchester Heights, Camden, Charleston, Savannah, Monmouth, Brandywine, the Walking Purchase route, Menotomy land use (outside Malcolm's park districts), Hancock-Clarke, Munroe and Harrington house positions, Bloody Angle coordinates.
- Not measured: pack sizes, terrain-grid resolution, tree counts. The level and art leads own those.
- Needs a specialist or a survey: reading Hales's 1830 maps for Lexington and Concord land use; the NPS Battle Road Cultural Landscape Report (Volume 1) was found but not opened [42].
- 1840s and 1850s NOAA T-sheets for Boston (my search found charts and smooth sheets but not the T-sheets) [36] S.

## Sources

Status tags: **O** opened and read (HTML page or PDF converted to text); **S** known only from a search-result summary, not opened; none of these is Wikipedia.

1. **O** NPS, *Cultural Landscapes Inventory: North Bridge, Minute Man National Historical Park* (2025 edition; 114.01 acres; history by Smith 2004 cited inside). https://npshistory.com/publications/mima/cli-north-bridge-2025.pdf
2. **O** Joyce Lee Malcolm, *The Scene of the Battle, 1775: Historic Grounds Report, Minute Man National Historical Park*, NPS North Atlantic Regional Office, Cultural Resources Management Study 15 (1985). https://www.npshistory.com/publications/mima/scene_of_the_battle_1775.pdf
3. **O** NPS, "Elm Brook Hill" (Bloody Angle). https://www.nps.gov/mima/learn/historyculture/elm-brook-hill.htm
4. **O** NPS, "Concord's North Bridge." https://www.nps.gov/places/concord-s-north-bridge.htm
5. **S** NPS, "Meriam's Corner" (coordinates 42.459480, -71.324192). https://www.nps.gov/mima/learn/historyculture/meriam-s-corner.htm
6. **S** NPS, "Breed's v. Bunker Hill" (62 ft, 110 ft, 35 ft). https://www.nps.gov/articles/000/breeds-v-bunker-hill.htm
7. **O/S** NPS, Fort Necessity: "The Reconstructed Fort Necessity" **O** https://www.nps.gov/places/the-reconstructed-fort-necessity.htm ; Jumonville Glen and unit distances **S** https://www.nps.gov/fone/learn/historyculture/jumonville-glen.htm and https://www.nps.gov/places/jumonville-glen.htm ; Braddock Road pathway brochure **S** https://home.nps.gov/fone/planyourvisit/upload/FONE-Braddock-Pathway-2.pdf
8. **S** MassGIS, "Lidar Terrain Data" and "Lidar DEM and Shaded Relief." https://www.mass.gov/info-details/massgis-data-lidar-terrain-data ; https://www.mass.gov/info-details/massgis-data-lidar-dem-and-shaded-relief
9. **S** USGS, 3D Elevation Program, "About 3DEP products and services" and 1 m DEM catalog entry. https://www.usgs.gov/3d-elevation-program/about-3dep-products-services ; https://catalog.data.gov/dataset/1-meter-digital-elevation-models-dems-usgs-national-map-3dep-downloadable-data-collection
10. **S** Library of Congress, Geography and Map Division rights statements. https://www.loc.gov/collections/civil-war-maps/about-this-collection/rights-and-access/ (a sample collection page) ; https://www.loc.gov/item/90680842/
11. **S** Leventhal Map and Education Center, "Collections: permissions." https://leventhalmap.org/collections/permissions ; plan of the British lines on Boston Neck https://collections.leventhalmap.org/search/commonwealth:z603vj40c
12. **S** David Rumsey Map Collection, Stanford Libraries. https://purl.stanford.edu/xh235dd9059 ; https://www.davidrumsey.com/about
13. **S** OpenStreetMap Foundation, Licence and Legal FAQ and attribution guidance. https://osmfoundation.org/wiki/Licence_and_Legal_FAQ ; https://www.openstreetmap.org/copyright/attribution-guide/
14. **S** Library of Congress Maps blog, "British Spy Map of Lexington and Concord: A Detective Story" (De Berniere, "Roxbury to Concord. Roads & distances, &c."). https://blogs.loc.gov/maps/2016/04/british-spy-map-of-lexington-and-concord-a-detective-story/ ; https://www.loc.gov/item/gm71005470
15. **S** NPS, "Directing Tories in Their Road: Ensign De Berniere's Missions to Worcester and Concord." https://www.nps.gov/articles/000/directing-tories-in-their-road-ensign-deberniere-s-missions-to-worcester-and-concord.htm
16. **S** William L. Clements Library, "Bloody Work" exhibit, Lexington and Concord (De Costa plan, 1775). https://clements.umich.edu/exhibit/bloody-work/lexington-and-concord
17. **S** Boston shoreline: Leventhal, "Where the Water Was" https://www.leventhalmap.org/articles/where-the-water-was/ ; National Geographic, Boston landfill maps https://www.nationalgeographic.com/news/2017/06/Boston-landfill-maps-history/ ; NPS Boston NHP, "1630 Shoreline" abstract https://www.nps.gov/boha/learn/management/research-abstracts-kuttner.htm ; Massachusetts Historical Commission, "Mill Pond" https://www.sec.state.ma.us/mhc/mhcarchexhibitsonline/millpond.htm
18. **S** J. L. Bell, "Looking for the Tea Party Location Today," Boston 1775 blog (a historian's blog, not a primary source). https://boston1775.blogspot.com/2018/12/looking-for-tea-party-location-today.html ; Massachusetts Commonwealth Museum, Boston Tea Party exhibit https://www.sec.state.ma.us/divisions/commonwealth-museum/exhibits/online/the_boston_tea_party/the_boston_tea_party_8.htm
19. **S** NPS Valley Forge: "Cultural Landscapes" https://www.nps.gov/vafo/learn/historyculture/cultural_landscapes.htm ; "Making Way: Archeology at Muhlenberg's and Weedon's Brigades" https://www.nps.gov/articles/000/making-way-archeology-muhlenbergs-weedons-brigades.htm ; National Register nomination https://npgallery.nps.gov/NRHP/GetAsset/NHLS/66000657_text
20. **S** NPS Cowpens: "Battlefield Restoration" https://www.nps.gov/cowp/parkmgmt/battlefield-restoration.htm ; "The Green River Road" https://home.nps.gov/cowp/learn/historyculture/the-green-river-road.htm ; Loop Road audio tour https://home.nps.gov/articles/000/loop-road-audio-tour.htm
21. **S** NPS: Guilford Courthouse National Military Park https://www.nps.gov/articles/000/guilford-courthouse-national-military-park-550002.htm ; Kings Mountain, "The Forest" https://www.nps.gov/kimo/learn/nature/the-forest.htm
22. **S** American Battlefield Trust, "Fix Bayonets: The Revolution's Climactic Assault at Yorktown." https://www.battlefields.org/learn/articles/fix-bayonets-revolutions-climactic-assault-yorktown ; NPS Colonial NHP handbook pages https://www.nps.gov/parkhistory/online_books/hh/14/hh14b5.htm and https://www.nps.gov/parkhistory/online_books/hh/14/hh14b6.htm
23. **S** NYC topobathymetric lidar 2017: NOAA InPort https://www.fisheries.noaa.gov/inport/item/64732 ; NYC Open Data / data.gov https://catalog.data.gov/dataset/topobathymetric-lidar-data-2017 ; NYS GIS https://gis.ny.gov/nys-dem
24. **S** Pennsylvania Elevation Working Group, lidar summary and map https://srbc.gov/pennsylvania-elevation-working-group ; PASDA https://www.pasda.psu.edu/
25. **S** Natural Resources Canada, HRDEM (CanElevation series). https://open.canada.ca/data/en/dataset/957782bf-847c-4644-a757-e383c0057995 ; https://opentopography.org/node/3589
26. **S** Library of Virginia, Fry-Jefferson map https://www.lva.virginia.gov/exhibits/fry-jefferson/fry-jeffersonMap.asp ; NCpedia https://www.ncpedia.org/media/map/fry-jefferson-map ; LOC https://www.loc.gov/item/74693089/
27. **S** Scull and Heap: LOC https://www.loc.gov/item/2004672470/ ; Historical Society of Pennsylvania, East Prospect https://digitallibrary.hsp.org/Detail/objects/11892 ; Delaware River maps at LOC https://www.loc.gov/item/73694804 and https://www.loc.gov/item/75696335
28. **S** NPS Independence NHP, "Dock Creek." https://www.nps.gov/inde/dock-creek.htm ; Franklin, "Report on the Swamp" (24 Feb 1748), Founders Online https://founders.archives.gov/documents/Franklin/01-03-02-0113 ; "Report on the Dock" (9 Feb 1763) https://founders.archives.gov/documents/Franklin/01-10-02-0106
29. **S** Gist's settlement: Pennsylvania Historical Marker (ExplorePAHistory) https://explorepahistory.com/hmarker.php?markerId=1-A-92 ; Founders Online, Washington Papers note https://founders.archives.gov/documents/Washington/01-02-02-0005-0029-0009 ; NPS, "Christopher Gist" https://www.nps.gov/people/christopher-gist.htm
30. **O** Royal Collection Trust, military maps, "Monongahela River 1755: A Plan of the Field of Battle" (Jefferys and Orme; no reuse terms stated). https://militarymaps.rct.uk/the-seven-years-war-1756-63/monongahela-river-1755-a-plan-of-the-field-of-battle
31. **S** Blue Hill Meteorological Observatory, "The Weather on April 19, 1775" https://bluehill.org/the-weather-on-april-19-1775-the-battle-of-lexington-and-concord/ ; AccuWeather summary https://accuweather.com/en/weather-news/how-the-weather-helped-to-win-an-early-revolutionary-war-battle-on-april-19/723026 (weak source)
32. **S** NPS Saratoga National Historical Park: virtual tour stop 6 https://www.nps.gov/sara/learn/photosmultimedia/virtual-tour-stop-6.htm ; "The Archaeology of the Barber Wheatfield" https://www.nps.gov/articles/000/the-archaeology-of-the-barber-wheatfield.htm ; NPS handbook https://www.nps.gov/parkhistory/online_books/hh/4/hh4k.htm
33. **S** Brooklyn Public Library, Revolutionary War map (PDF) https://static.bklynlibrary.org/prod/public/inline-documents/BklynLibrary_Brooklyns%20Revolutionary%20War%20Past%20Map.pdf ; NYPL blog, "The Battle for Brooklyn, 1776" https://live-legacy-admin.nypl.org/blog/2009/05/22/battle-brooklyn-1776 ; Historical Marker Database entries for Battle Pass (not fetched) https://www.hmdb.org/m.asp?m=13214
34. **S** Pennsylvania Historical and Museum Commission, Bushy Run Battlefield. https://www.pa.gov/en/agencies/phmc/historic-sites-and-museums/military-history-trail/bushy-run.html
35. **S** New Jersey DEP, Princeton Battlefield State Park https://www.nj.gov/dep/parksandforests/parks/princetonbattlefieldstatepark.html ; American Battlefield Trust, "Princeton Battlefield" https://www.battlefields.org/visit/battlefields/princeton-battlefield
36. **S** Boston Public Library, Mapping Boston, and NOAA charts: https://www.digitalcommonwealth.org/search/commonwealth:x633fb29b ; https://data.ngdc.noaa.gov/platforms/ocean/nos/coast/H10001-H12000/H11737/DR/H11737.pdf
37. **O** Repository research docs: `docs/research/battles/midnight-ride.md`, `battles/lexington-concord.md`, `french-and-indian-war.md`, `colonial-life.md`, `timeline.md`, `road-to-revolution.md`, `native-nations.md`; `docs/decisions/0007-vercel-budget-and-condensed-scope.md`, `0008-campaign-shape-decisions.md`. Their own source numbers are in those docs.
38. **S** Lexington Battle Green: NHL nomination (scanned; unreadable to my tool) https://npgallery.nps.gov/NRHP/GetAsset/NHLS/66000767_text ; American Battlefield Trust, "Buckman Tavern" https://battlefields.org/learn/articles/buckman-tavern
39. **S** Coordinates for the Green: TopoZone https://www.topozone.com/massachusetts/middlesex-ma/park/lexington-green/ ; Waymarking https://www.waymarking.com/waymarks/WME820_Battle_of_Lexington_and_Concord_Lexington_Battle_Green_Lexington_MA (hobby sites, used for position only)
40. **S** NPS, "The Battle Road Trail." https://www.nps.gov/mima/planyourvisit/the-battle-road-trail.htm ; Hartwell Tavern https://www.nps.gov/places/hartwell-tavern-1733.htm
41. **S** Library of Congress: Page, *Boston, its environs and harbour, with the rebels works raised against that town in 1775*, https://www.loc.gov/item/gm71000623/ ; *Plan of Boston & vicinity*, https://www.loc.gov/item/gm71002186 (loc.gov pages unopened).
42. **S** NPS, Minute Man NHP, Cultural Landscape Report for the Battle Road Unit, Vol. 1 (Dietrich-Smith, NPS Olmsted Center). https://www.nps.gov/parkhistory/online_books/mima/clr.pdf (found, not opened)
43. **S** R-24 ferry research: `docs/research/battles/brooklyn-ferry.md` (width, weather phases, landing features), citing Henry P. Johnston, *The Campaign of 1776 around New York and Brooklyn* (Long Island Historical Society, 1878), https://archive.org/details/campaignof1776ar00john (the bridge-pier arithmetic and Smyth's "something more than half a mile"); NYC Landmarks Preservation Commission, *Fulton Ferry Historic District Designation Report* (1977), https://s-media.nyc.gov/agencies/lpc/lp/0956.pdf
