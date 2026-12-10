# Naval war notes (reduced, D-19)

> **Task:** R-10, historian B. **Status:** first complete pass, 2026-12-03.
> **Scope (ADR 0011 D-19):** there is no naval mission. This doc serves the boat sections of M9 (Griffin's Wharf, 16 Dec 1773), M10 (Revere's crossing, 18 Apr 1775) and M14 (the East River, 29 to 30 Aug 1776), the ship set dressing in them, and History Notes material. E-14 (boat on a spline, ADR 0012 S-3) reads the Game numbers table.
> **Tags:** V = a source I opened and read; S = search result only; CALC = my own calculation; EST = estimate; G = design guess.

## Summary

- **Scope.** Boat and harbor notes for M9, M10 and M14, the ships that appear as set dressing, and five History Notes cards. No naval mission (D-19).
- **E-14 numbers.** Section 1 has the Game numbers table with a source or method on every row. No opened source gives a rowing speed, so the pace values are estimates, with a recommended game pace of the real pace times 1.4.
- **M10.** The water gap is 450 to 550 m; the route passes the Somerset at 122 m; a steady pace (audible about 70 m) passes unheard and a hard pace (about 150 m) is heard. Revere's own "young flood" and the moon values are in Sections 1 and 2. The Somerset had 68 guns, not 64.
- **M14.** The night was 9 to 11 hours of ferrying, with a northeast gale, rain and adverse tide from about 9 p.m., calm from 11, and fog only in the last hours (Johnston 1878). No British warship was in the East River. The river at the Fulton ferry was about 0.8 km wide in 1776, so a corridor of about 700 to 800 m crosses the real width and fits a strip-shaped ferry crop (R-24; ADR 0019).
- **M9.** Low water was at 7:23 p.m. with ships resting on the bottom in about two feet of water; the moon was a thin crescent setting about 8 p.m. The outline's "caught by the Navy boat" fail does not fit and needs another wording.
- **History Notes.** Cards N1 to N5: the Royal Navy, the Continental Navy, privateers, the French fleet at the Capes, and the boatmen.
- **Method.** 28 sources, 24 opened and read, the rest search-only and marked. The moon and sun rows are my own calculation, checked against the earlier independent run.

## 1. Game numbers (for E-14)

**Read this first.** No opened source gives a measured rowing speed for these boats. The pace numbers are estimates built from a stated method, so each row says how it was made. Where a number is a design choice I mark it G. Times are local mean time (LMT, sun time), which is what clocks in these towns followed.

**Method for the pace rows (EST).** A light boat of 4.5 to 6 m has a displacement-hull speed ceiling of about 5 knots (2.6 m/s) from the usual formula 1.34 x the square root of waterline length in feet, for a 14 to 15 ft waterline (S, formula from search results; CALC). Two rowers cannot hold that. I take about 55 percent of it as a steady pace, 80 percent as a hard pace that lasts about a minute, and about 27 percent as a slow, quiet, short-stroke pace. For a loaded troop boat (30 or more men, "three inches" of freeboard [1]) I use about 65 percent of those light-boat speeds.

| # | Quantity | Slow | Steady | Hard | Notes and source |
|---|---|---|---|---|---|
| 1 | **M10 real pace** (Revere's boat, 2 rowers and 1 passenger) | 0.7 m/s (1.4 kn) | 1.4 m/s (2.7 kn) | 2.1 m/s (4.1 kn), about 60 s, then falls to steady | EST by the method above. Hard cannot be held for the whole 520 m |
| 2 | **M10 game pace (recommended)** = real x 1.4 | 1.0 m/s | 2.0 m/s | 3.0 m/s | G. Real crossing of 520 m: slow 12 min, steady 6 min, hard 4 min. Game crossing: slow 8.7 min, steady 4.3 min, hard 2.9 min, which fits the script's 3 to 4 minutes. The architect owns this call |
| 3 | **M14 real pace** (loaded flat-boat or whale-boat, 6 to 8 oars) | 0.5 m/s | 0.9 m/s | 1.4 m/s | EST. About 0.8 km (790 m, Johnston's bridge arithmetic) at steady is about 15 min each way (CALC); the rowed track of 0.8 to 1.0 km is 15 to 19 min. Tallmadge's "full a mile wide" [6] is a late memoir estimate |
| 4 | **M14 game pace (recommended)** = real x 1.4, corridor 700 m (ADR 0019 keeps the 700 m corridor; the script's measured track is 693 m) | 0.7 m/s | 1.3 m/s | 2.0 m/s | G. The corridor is the real width of about 0.8 km less the shore stages. At 693 m it takes slow 16.5 min, steady 8 min 53 s, hard 5.8 min; at 800 m, steady 10.3 min. The mission targets 12 to 14 minutes (ADR 0019): one full crossing at steady plus two short loads, 14 min 24 s on a first play at steady pace only and about 11 min 51 s with hard bursts (`docs/missions/m14-night-crossing.md` section 2). The 600 m corridor (steady 7.7 min) stays only as the cut plan if the strip will not fit the crop (Section 3) |
| 5 | Acceleration | 0 to steady in about 4 s | | | G. Stopping from steady to drift about 3 s |
| 6 | Hard pace endurance | | | 60 s, then a 20 s recovery at steady | EST (two rowers at 80 percent effort); G for the exact timer |
| 7 | **Lateral offset** | up to 20 m either side of the spline | | | Fixed by ADR 0012 S-3. The M10 script's boat corridor is about 40 m wide, so the two agree |
| 8 | **Hold-low** (key held) | drift 0.3 m/s, oars shipped | | | G. Sight radius x 0.5, audible radius 10 m (row 11). Cannot be read by data, so E-14 owns the cutter's patrol (ADR 0012 S-44) |
| 9 | Boat crew (player boat) | M10: 2 rowers and Revere; M14: 6 to 8 rowers with 25 to 30 passengers | | | M10: Revere says "two friends" (MR [1]). M14: no source gives crew or capacity (G). For scale, 1905 Navy boats had 5 (whaler), 6 (gig), 8 to 14 (cutter) oarsmen [28] (V, late period, comparison only) |
| 10 | Boat length (art) | M10: 4.5 to 6 m skiff or small whale-boat; M14: 7 to 9 m | | | EST. 1905 whalers were 24 to 27 ft (7.3 to 8.2 m) [28]. The M10 length is G; Revere names no boat type |

**Sound over water at night.** Method (CALC): detection radius r = 10^((L - 30) / 20) metres, with L the source level at 1 m in dB (EST) and 30 dB a quiet still night over water (EST). This is spherical spreading, 6 dB lost per doubling of distance, which follows from the inverse square law [26] (V). A temperature inversion over cold water bends sound back down and lets voices carry far on calm nights, such as a voice heard across a lake before dawn [25] (V); I have kept the radii conservative and not added a bonus for that. Rain adds noise: during the rain of 9 to 11 p.m. on 29 Aug multiply every radius by 0.3 (EST). Source levels are typical acoustics values from memory, not an opened table (EST).

| # | Sound | Source level at 1 m (EST) | Audible radius | Notes |
|---|---|---|---|---|
| 11 | Hold-low, oars shipped, drifting | 50 dB | 10 m | G |
| 12 | Slow pace, short feathered stroke | 59 dB | 30 m | CALC |
| 13 | Steady pace | 67 dB | 70 m | CALC |
| 14 | Hard pace (rowlock clunk and splash) | 74 dB | 150 m | CALC. M10: the route passes 122 m from the Somerset, so hard is heard, steady is not |
| 15 | Normal speech on the boat | 62 dB | 40 m | CALC |
| 16 | Whisper | 36 dB | 2 m, use 5 m | CALC; floor for gameplay |
| 17 | A shouted hail ("Boat ahoy!") | 84 dB | 500 m | CALC. Covers the whole M10 gap and the M14 corridor |
| 18 | Speed of sound | M10 (about 8 C, EST): 336 m/s; M14 (about 18 C, EST): 342 m/s; M9 (below freezing, "bitterly cold", S): 330 m/s | | Standard formula 331.3 + 0.606 x temperature in C (CALC). A hail at 500 m arrives 1.5 s late |

**Sight.**

| # | Quantity | Value | Basis |
|---|---|---|---|
| 19 | M10 small boat seen from the ship, clear night, low moon | 150 m, halved in the ship's shadow or with hold-low | G, from moon altitude 0 to 10 degrees (row 24) |
| 20 | M14 boat seen under rain and cloud (9 to 11 p.m.) | 40 m | G |
| 21 | M14 boat seen in the last-hours fog | 5 m ("six yards") | Tallmadge [6] (V) |
| 22 | Lantern cone (the Somerset's watch boat) | 30 m | M10 script (G) |

**Sun, moon, tide, current by mission (CALC unless marked).**

| # | Mission and clock | Sun | Moon | Tide and current |
|---|---|---|---|---|
| 23 | **M9**, 16 Dec 1773, boarding 18:10 to 21:00 | Sunset 16:30, dark | 14 percent crescent, 17 degrees up at 18:00, SW, sets about 20:00 | Low water 19:23, ships aground in about 2 ft of water, perigean spring tide [18] (V). No current needed |
| 24 | **M10**, 18 Apr 1775, crossing about 22:15 to 22:45 | Sunset 18:45, civil dark by 20:00 | 88 percent lit, rises about 22:00 at azimuth 115 degrees, 10 degrees up at 23:00 | Young flood [4] (V); mean range 2.89 m [11] (V); current 0.2 to 0.5 m/s (G) |
| 25 | **M14**, 29 to 30 Aug 1776, 20:00 to 07:00 | Sunset 18:40, first light about 05:00, sunrise 05:30 | 99 percent lit, rises about 19:20, 27 degrees up at 22:00; unseen in rain until about 23:00 | Against the boats from about 21:00 (adverse tide and northeast wind) [1]; wind calm after 23:00 and light south-west breeze; current 0.5 to 1.0 m/s (EST), spring tide; fog only in the last hours |
| 26 | Weather by clock, M14 | 20:00 to 21:00 dark and wet; 21:00 to 23:00 northeast gale and pouring rain; 23:00 to about 04:30 calm, smooth water; about 04:30 to 07:00 dense fog | | [1][6] (V) |

**Sources of the moon and sun rows:** my own run of a low-precision lunar and solar position routine (Schlyter's method), validated against the earlier independent run for 18 April 1775 (it gives moonrise 22:00 and 88 percent where MR Weather has 21:52 to 21:56 and 87.7 percent). Accuracy is within a few minutes for rise and set and a few percent for phase; times are LMT for 42.36 N, 71.06 W (Boston) and 40.70 N, 74.00 W (Brooklyn ferry).

## 2. M10: the Charles, 18 April 1775

Tags: V = opened and read; S = search result only. Numbers in brackets are in Section 8; MR = `docs/research/battles/midnight-ride.md`, MG = `maps-and-geography.md`.

- **Revere's own words.** Bell quotes Revere's 1798 letter: "two friends rode me across the Charles River, a little to the eastward where the Somerset man-of-war lay. It was then young flood, the ship was winding, and the moon was rising." [4] (V, secondary quoting the letter; the letter itself is MR [1]). "Winding" means the ship was swinging round her anchor to the turning tide. A moored ship rides head to the current, so on a young flood her bow comes round toward the harbor (CALC from basic seamanship; no source states her heading).
- **The boat and rowers.** Revere says "two friends." The Paul Revere House names Joshua Bentley (boat builder) and Thomas Richardson (shipwright) (MR [6]); Bell notes the second name is shaky (MR Uncertain 4). No source I opened gives a boat size, type or oar count. The M10 script's "about 4.5 m, two pairs of oars" is a design guess (G). A boat for a river crossing built by a boat builder was most likely a light skiff or small whaleboat of 4.5 to 6 m (EST).
- **No muffled oars.** The petticoat story is folklore (MR Uncertain 5). The NPS Saratoga page makes a "muffled oars" claim for the East River in 1776 [7] and names no primary source. Treat both as unverified.
- **The ferry.** A ferry ran between the North End and Charlestown, run by Enoch Hopkins (d. 1778) [5] (V). The Somerset stopped the usual ferry from crossing that night [4] (V). Harvard owned the ferry privilege and rented it out [9] (V). A 1722 map puts the landing at the end of Prince Street, and four ferry boats were in use by 1781 (S, search results for the Harvard course site).
- **Where the ship lay.** Graves "caused the channel of the [Charles] river to be sounded", found "room enough for a large ship to swing at low water", and "ordered Captain [Edward] Le Cras to place the Somerset exactly in the Ferry way between the two towns." He put her "where the Lively and Canceaux formerly lay" [3] (V, Bell quoting Graves's reports of 31 March and 11 April 1775). On the M1 crop she sits at about (400, 730), the route waypoint is (520, 750) and the landing is near (280, 930) (M10 script, MG 3.1).
- **Distance.** From the script's own coordinates the boat launch (640, 560) to the landing (280, 930) is 516 m straight (CALC) and 525 m by the waypoint. The route passes 122 m from the ship's anchorage point (CALC). MG gives church to Charlestown shore as about 0.7 km. The 1786 Charles River Bridge on the old ferry line was about 1,503 ft (458 m) long (S). Use 450 to 550 m for the real width of the gap.
- **Tide.** Revere says young flood. Fischer, quoted on a Harvard course page, adds that the rising tide helped Revere and hindered the British boats moving downstream [10] (V, secondary). Boston's mean tidal range is 2.893 m (MHW 2.996 m, MLW 0.103 m, 1983 to 2001 epoch) [11] (V). Over a five-minute crossing the water level barely changes; only the current matters, and I found no source for the Charles' current at the ferry (G: 0.2 to 0.5 m/s, an EST for design only).
- **Light.** Sunset about 18:45 local mean time; moonrise about 22:00 at azimuth 115 degrees, 88 percent lit; altitude 0 degrees at 22:00, 10 degrees at 23:00, 18 degrees at midnight (CALC; matches the independent run in MR Weather). Olson and Doescher's argument that moon glitter helped the rowers is a reconstruction (MR [22]).
- **The ship's watch.** 20:00 to midnight was the "first watch" [12] (V). At anchor an "anchor watch" of experienced seamen kept the deck [13] (V). The ship's boats were out that night ferrying Smith's column ("like most of the other Royal Navy ships around Boston that day, supplied boats and crews") [4] (V), so the script's watch boat is a design choice (G). The "Boat ahoy" exchange with a reply that tells the officer of the deck whether an officer is aboard is documented only for the US Navy's later practice (S). I found no Royal Navy source for 1775 wording, so the script's captions are readable period English, not attested words.

**For E-14.** Pace values and noise radii are in Section 1. On this map the steady pace passes 122 m from the ship with an audible radius of about 70 m, so it passes unheard; the hard pace (150 m radius) is heard at the waypoint. That matches the script's N1 outcome (a hard pull draws one hail). The real boat would take about six minutes at steady pace; the script targets 3 to 4 minutes of play, so Section 1 recommends a game pace 1.4 times the real one.

## 3. M14: the East River, 29 to 30 August 1776

Johnston [1] is the main source: a published 1878 study that reprints letters and diary entries from the night. I read his pages 217 to 224 as OCR text, so exact words below are his unless marked.

- **Orders.** On the forenoon of 29 Aug Mifflin wrote to Heath at King's Bridge to send "every flat bottomed boat and other craft ... down to New York as soon as possible", "manned by some of Colonel Hutchinson's men." Washington sent a verbal order to Assistant Quartermaster Hugh Hughes "to impress every kind of water craft from Hell Gate on the Sound to Spuyten Duyvil Creek that could be kept afloat and that had either sails or oars, and have them all in the east harbor of the City by dark" [1] (V). In 1784 Washington wrote of a verbal order of "the 27th"; Johnston places it on the 29th; the dates conflict [1] (V).
- **Cover story.** The general order of 29 Aug said troops from New Jersey were coming to relieve others, and told regiments to parade "at 7 o'clock" and wait for orders [1] (V). Many men thought only a few regiments were going back [1] (V).
- **Embarkation.** From the ferry (the later Fulton Ferry) with McDougall in charge. "Between seven and eight o'clock the boats were manned by Glover's and Hutchinson's men" [1] (V). Encyclopedia.com gives 8 p.m. as the start [2] (V). Tallmadge: "by 10 o'clock" his regiment embarked [6] (V).
- **Weather.** "About nine o'clock the adverse wind and tide and pouring rain began to make the navigation of the river difficult. A north-easter sprang up, and Glover's men could do nothing with the sloops and sail-boats." At eleven "the north-east wind died away, and soon after a gentle breeze set in from the south-west", and the passage became "direct, easy, and expeditious", the water "as smooth as glass" [1] (V; the inner quotes are period phrases Johnston does not attribute on that page). NPS says the men worked against "the ebb tide and a strong north east wind" early in the night [7] (V).
- **Boats.** "Row-boats, flat-boats, whale-boats, pettiaugers, sloops, and sail-boats, some of which were loaded to within three inches of the water" [1] (V). No source I opened gives a boat count, a per-boat capacity or an oar count. A Hughes memorial says he worked twenty-two hours gathering them [1] (V).
- **River width.** About 0.8 km at the Fulton ferry in 1776. Johnston (1878) notes that the builders of the Brooklyn Bridge set the New York pier 800 feet and the Brooklyn pier 200 feet or more out from the 1776 high-water line, "narrowing the stream at that point to a strait of but sixteen hundred feet"; 1,600 + 800 + 200 feet is 2,600 feet, about 790 m (CALC, a floor because of "or more") [1] (V). Smyth, a British traveller of the occupation quoted by Johnston, calls the river "only something more than half a mile wide" [1] (V). Tallmadge's "full a mile wide, with a rapid current" [6] is a memoir written decades later and is the outlier. The boats set downstream, so the rowed track ran 0.8 to 1.0 km (G). R-24 (`battles/brooklyn-ferry.md`, Terrain) works this out.
- **The covering force.** About 2 a.m. Scammell mistook his orders and started Mifflin's covering force for the ferry; Washington stopped it and the regiments went back [1] (V). The force held the lines until after sunrise with fires lit, and the men heard "the sound of pickaxe and shovel at the British works", not more than musket shot away [1] (V).
- **Fog.** Johnston is emphatic: the fog did not rise until shortly before dawn of the 30th, about six hours after the retreat began, and more than half the army was already over. Tallmadge: "so very dense was the atmosphere that I could scarcely discern a man at six yards' distance" [1][6] (V). So the outline's "under fog" is true of the last hours only. The first hours were dark, rainy and windy, then calm.
- **Finish.** "Before seven o'clock the entire force had crossed to New York", Washington among the last. A British patrol under Captain Montresor found the retreat early but pursuit was late; "one boat with four stragglers was taken" [1] (V). Encyclopedia.com says three men who stayed to plunder were lost and five heavy guns could not be moved through the mud [2] (V).
- **Numbers.** NPS says 9,000 men; Encyclopedia.com "almost 10,000" [7][2] (V). Use 9,000 to 10,000.
- **Moon (CALC).** The moon was 99 percent lit and rose about 19:20 local mean time (a full moon), 27 degrees up at 22:00 and 40 degrees at midnight. No source I opened mentions the moon that night, and rain until about 11 p.m. would have hidden it. Do not claim it was visible; the lighting team can show a bright overcast glow before 11 and a clearing sky after (G).
- **Spring tide (EST).** A full moon within a day means a spring tide, with stronger currents than average. Johnston's "adverse tide" fits. No source I opened gives the hour of the turn; Encyclopedia.com says only that the tide "reversed to flow south" [2].
- **Current.** Search results quote an older survey's East River average of about 2 knots at strength and nearly 5 knots in constricted reaches (S, not opened). For the lower river at the ferry use 0.5 to 1.0 m/s (EST).

**The British ships (set dressing).** Johnston, quoting Col. Reed's letter, says the fleet at the Narrows was trying every day to get up to town "with the wind ahead", and quoting Howe, the Roebuck was "the only ship that could fetch high enough to the northward" to exchange shot with Red Hook [1] (V). Washington's own stated fear (letter of 6 Sep) was that the ships of war would "cut off the communication between the City and Island" [1] (V). HistoryNet adds that the northeast wind kept Howe's large ships out of the river and that his boats "were nowhere to be seen" [8] (V). So **no British warship was in the East River that night.** Show at most a few distant riding lights toward the Narrows, about 10 km away (EST; outside the crop).

**Compression note for E-14 and the level team.** The real night was 9 to 11 hours of ferrying. A crossing of about 0.8 km at a loaded boat's real steady pace of about 0.9 m/s is about 15 minutes each way (CALC). The mission is 12 to 14 minutes (ADR 0019), so it plays one full crossing of about 700 m at the game pace (about 9 minutes) and two short ferry-side loads, with cards for the return pulls and for the hours between (the M14 sheet in `campaign-outline.md` sets this out). The ferry crop is 0.6 km2, so it is shaped as a strip about 1.0 km by 0.6 km rather than a square. If the level builder cannot hold that strip, the corridor falls back to about 600 m (7.7 minutes at the game pace) and the real width goes on the stage card. Sanity check: 9,000 men in 30-man boats is 300 loads; with a round trip of 40 to 60 minutes, 20 to 30 boats working 10 hours would do it (CALC; no source gives a boat count, so the number of boats is a free design choice).

## 4. M9: Griffin's Wharf, 16 December 1773

There is no player boat in M9, so E-14 needs only the sound numbers from Section 1. The facts below set the scene and correct one outline detail.

- **Times.** The crowd left Old South at about 6:00 p.m.; boarding began about 6:10 and took "three hours", to about 9:00; about 150 men in three groups boarded three ships; 342 chests were destroyed; the boarders met "no resistance from the ships' crews" [17] (V). ABT says "approximately 150 men" and a crowd of "nearly 5,000" at Old South [21] (V).
- **Tide.** Low water was at 7:23 p.m. Harrington reports that Olson and Doescher calculated the tides for the evening, a perigean spring tide with a range above 14 feet over four days from 13 December; at least two ships tied to the wharf rested on the bottom in about two feet of water; men waded in cold water and mud; tea piled against the hulls and had to be shovelled down [18] (V, secondary to a published calculation). This is a strong, specific detail for M9: the ships are aground, so only the wharf side of each hull is workable and the tea piles up at the waterline.
- **Moon and light (CALC).** Sunset about 16:30 local mean time, so full dark by boarding. The moon was a 14 percent crescent, 3 to 4 days after new moon, 17 degrees up in the south-west at 18:00 and set about 20:00. The new moon was about 13 December, which fits Harrington's perigean spring tide.
- **Quiet.** George Hewes recalled "the stillest night ensued that Boston had enjoyed for many months" [17] (V). Cold: one search result calls it a "bitterly cold" night (S). No opened source gives the sky or the wind.
- **Warships.** Admiral Montagu "came ashore to watch" and traded taunts with the marchers; he later said he did not act "for fear of injuring innocents" [19] (V, secondary). Lt. Col. Leslie's 64th Regiment was on Castle William, and he wrote "I had the regiment ready to take their Arms, had they been called upon" [20] (V). A search result says HMS Active and Kingfisher were sent to guard the passages out of the harbor (S, New England Historical Society); I could not open a primary or ABT source for that, so show them, if at all, as distant lights and name no captain.
- **Outline correction (G).** The M9 fail "caught by the Navy boat" needs care. With the ships aground in two feet of water at low tide, a Navy boat could reach the wharf only from the shore side or the open harbor side of the grounded ships, and no opened source reports one. Recommend the fail be "a loyal customs man or a town watch raises the alarm" or keep the boat but make it a harbor-side patrol that cannot close until the tide returns (after about 9:30 p.m., EST, from a 7:23 low and a roughly 6-hour tide).
- **The ships.** The Dartmouth, Eleanor and Beaver [21] (V). No plans of the Dartmouth survive; her size is inferred from the tonnage in shipping papers [27] (V). A search result cites 182 tons, 80 ft on deck and 23 ft 6 in beam from a naval architect's reconstruction (S); use as a rough size, not a measurement. The Eleanor was ship-rigged; the Beaver and Dartmouth were whalers (S).
- **Gaspee.** The 1772 burning (Narragansett Bay, 9 to 10 June) is a caption only; see `road-to-revolution.md` (event 8, Gaspee).

## 5. Warships as set dressing

### 5.1 HMS Somerset (M10, M13 backdrop)

| Item | Value | Basis |
|---|---|---|
| Rate and type | Third rate, two-decker ship of the line | Plan record: "70-gun Second Rate, two-decker" design later used for seven Third Rates [14] (V) |
| Guns | 70 in the design, "later reduced to 68" [14] (V). Admiral Graves's count of 68 guns in January 1775 [3][4] (V, Bell). Use **68** | The earlier 64 in MR is not supported by anything I opened and should be dropped |
| Gun layout (70-gun design) | 26 x 32-pounder (lower deck), 28 x 18-pounder (upper deck), 12 + 4 x 9-pounder (quarterdeck and forecastle) | [15] (V, Wikipedia infobox citing Lavery; not checked against Lavery). Which two guns were gone by 1775 is unknown |
| Length and beam | 160 ft (48.8 m) on the gundeck, beam 45 ft (13.7 m), 1,436 tons burthen | [15] (V, same caution) |
| Built | Chatham, launched 18 July 1748 (so about 26 years old in 1775) | [15]. Bell writes "thirty years old" from a reenactors' site [3]; the dates disagree |
| Condition | Leaky: "two Hand Pumps were continually at Work"; sheathing stripped and the seams re-caulked in April 1775 | Graves, via Bell [3] (V) |
| Complement | About 400 to 520 (EST; search results say "roughly 400" and one low-quality mirror says 520; no muster opened). Do not print a number | EST |
| Captain | Edward Le Cras, as named in Graves's report quoted by Bell [3] (V, secondary). MR Uncertain 14 called this unverified; the name is now supported by Graves's words as Bell quotes them, but keep it off screen | [3] |
| Station on 18 April | "Exactly in the Ferry way", where the Lively (20 guns) and Canceaux (8) had lain; the Navy had kept one or two warships at the mouth of the Charles since the Powder Alarm of September 1774 | [3] (V) |
| Role | Her boats and crew ferried Smith's column; she stopped the regular ferry; her guns never fired on 18 or 19 April; Marines were landed at Charlestown on 19 April to cover the retreat | [4] (V) |
| Later | Flagship of Graves in 1775; fired ineffectively at Breed's Hill in June 1775 [16] (V); wrecked off Cape Cod 2 Nov 1778; 21 crew died; 18 guns salvaged for Castle Island under Revere [16] (V) | [16] |

**What a watch on deck could see and hear (EST unless marked).**

| Question | Answer | Basis |
|---|---|---|
| Who was on deck | An anchor watch of experienced seamen, plus sentries; the "first watch" ran 20:00 to midnight | [12][13] (V). Numbers on deck: no source, so use 4 to 6 visible figures (G) |
| Lights | Riding lamps stay lit at anchor | tpub glossary (S) |
| Sight at night | Moon low in the south-east at 0 to 10 degrees; a small boat is a dark shape against moon glitter within about 150 m, harder in the ship's own shadow | EST from the moon values; Olson and Doescher's glitter idea is MR [22] (S) |
| Hearing | A hard oar stroke is audible at about 150 m; steady about 70 m; slow about 30 m (Section 1, CALC) | Section 1 |
| The hail | A shouted "Boat ahoy" carries 500 m and more over still water | Section 1, CALC |

Art note: the ship rides at a slow yaw (a degree or two) on her cable, as MR already says. At low water she swings; Graves chose the spot for that reason [3].

### 5.2 M14, East River, 29 to 30 August 1776

No British warship was in the East River that night (Section 3). The ships that matter are American: the impressed sloops, pettiaugers (two-masted shallow boats), flat-boats and whale-boats [1] (V), manned by Glover's Marblehead men and Hutchinson's Salem men. Sloops and sail-boats were useless in the northeaster until 11 p.m. [1]. A single sloop is documented by name, the Middlesex, Captain Stephen Hogeboom, stopped on her way to Claverack and put to carrying troops [1] (V). The British fleet lay at the Narrows, beyond the crop.

### 5.3 M9, Griffin's Wharf

Three merchant ships aground at the wharf (Section 4). British ships: none shown in any opened source for the wharf itself. If the art team wants a harbor, show distant riding lights only.

## 6. History Notes material

Plain American English, written to the card size (about 100 words each). Sources are in Section 8 by number. "Status" says what to check before shipping.

**Card N1. The Royal Navy at the start (M10 or M13 epilogue).** In 1775 the Royal Navy was the largest and best-equipped fleet in the world, about 250 vessels at the start of the war, and the number roughly doubled by 1783 [24]. Its fleet lay off New York in August 1776, and Washington feared its ships would cut his army on Long Island off from the city [1]. Boston shows what that meant at close range. HMS Somerset, a 68-gun ship of the line, lay in the ferry way between Boston and Charlestown on the night of 18 April 1775 and stopped the regular ferry. Her guns never fired that night, and Revere's boat slipped past her. She was wrecked on Cape Cod on 2 November 1778. *Status:* the 68-gun figure and the fleet size are from sources noted in Section 5 and [24]; the Somerset's later fate is NPS [16].

**Card N2. The Continental Navy (M14 or M20 epilogue).** Congress voted to fit out armed ships on 13 October 1775. About sixty vessels served over the whole war, and the fleet peaked at thirty-one in 1777 [24]. It could not fight the Royal Navy in open battle. It raided supply ships and commerce, and John Paul Jones carried the war to the British Isles. On Lake Champlain, Benedict Arnold's small fleet lost most of its boats at Valcour Island on 11 October 1776 but delayed a British advance until 1777 (`timeline.md`, which lists its source). After the war the ships were sold; the permanent U.S. Navy dates from 1794 [24]. *Status:* Valcour and Bonhomme Richard facts are from `timeline.md`; I did not reopen their sources.

**Card N3. Privateers (M9 epilogue or M14).** Congress leaned on privateers, privately owned armed ships with a government license, because the Continental Navy was so small. About 1,700 letters of marque were issued, nearly 800 vessels sailed as privateers, and they took or destroyed about 600 British ships [23]. They ranged from the 8-ton Defense of Falmouth to the 600-ton, 26-gun Caesar of Boston, with crews from a few men in a whaleboat to more than 200 [23]. Captures are counted differently by different historians, and some sources give much higher totals, so treat the numbers as estimates. *Status:* [23] is the NPS article; a figure of nearly 3,000 British vessels taken is a search result only.

**Card N4. The French fleet at the Capes (M23 intro card).** On 5 September 1781 a British fleet of 19 ships of the line under Admiral Graves met a French fleet under Admiral de Grasse off the Virginia Capes. They fought from about 4:15 p.m. until sunset. The British lost 90 killed and 246 wounded; the French had 209 casualties [22]. No ship was sunk outright, but the French held the mouth of Chesapeake Bay. Graves sailed to New York, and Cornwallis at Yorktown could not be relieved or reach the sea. He surrendered on 19 October [22]. Historian Randolph G. Adams wrote, "Few naval battles have decided more." *Status:* NPS counts 28 French ships of the line (36 with de Barras's squadron); many references say 24. Say "more than twenty" on the card.

**Card N5. Boatmen (M14 epilogue).** The retreat across the East River on 29 and 30 August 1776 depended on boatmen. Men from Glover's Marblehead regiment and Hutchinson's Salem men rowed and sailed the boats, and about 9,000 soldiers crossed with their guns and stores [1][7]. On Christmas night, Glover's men ferried about 2,400 soldiers across the Delaware [7]. Both crossings are remembered for the fog or the ice, but the work was done by fishermen and sailors with oars. *Status:* the claim that the oars were muffled is a modern one with no source named [7]; leave it out. The fog came only in the last hours [1].

## 7. Uncertain, corrections and gaps

**Corrections owed to other docs (not edited; the lead decides).**

1. **Somerset guns.** `midnight-ride.md` and the M10 script say 64 (MR Uncertain 14, script line on the 64-gun rating). The sources I opened say 68: the RMG plan record ("70 guns, later reduced to 68") and Graves's January 1775 count as quoted by Bell. Keep numbers off screen as the script already says, but update the notes to 68.
2. **Captain.** The name Edward Le Cras is supported by Graves's report as Bell quotes it. MR called it unverified.
3. **M14 "under fog".** The outline premise (`campaign-outline.md` M14) and the MG ferry-crop note say the retreat was "in fog". Johnston shows the fog came only just before dawn after more than half the army had crossed. The first hours were rain and a northeast gale until about 11 p.m., then calm. A "noise in the fog" node (the outline's node 2) is true only of the last stage; the earlier problem was wind, rain and tide.
4. **M14 river width.** About 0.8 km (Johnston's bridge arithmetic, Smyth's "more than half a mile"), not the 1.2 to 1.6 km of Tallmadge's late "full a mile wide". The ferry crop is 0.6 km2 and can hold the real width as a 700 m corridor inside a strip (ADR 0019; the M14 script crosses 693 m). See the compression note in Section 3.
5. **M9 fail.** "Caught by the Navy boat" conflicts with ships aground in two feet of water at low tide (Section 4); recommend another fail wording.
6. **Muffled oars.** Do not write it into M14 captions. The NPS Saratoga page says "oars muffled" and no primary source is named. The same applies to M10 (folklore).

**Uncertain (open questions).**

1. No opened source gives a rowing speed. All pace values are EST. If the architect wants better, the Mystic Seaport whaleboat studies (Ansel, *The Whaleboat*) or Royal Navy boat drill books may give pulling speeds; I could not open them.
2. Source levels for speech, shouting and oars are typical acoustics values from memory, not an opened table. The radii (rows 11 to 17) follow from them by the stated formula.
3. The Charles' current at the ferry and the East River's current at the ferry have no opened source. NOAA current predictions for the Brooklyn Bridge station would give modern values; I could not read the table.
4. The hour of the tide turn on 29 Aug 1776 and on 18 Apr 1775 has no opened source (only "adverse" and "young flood").
5. The crossing width at the Boston ferry has no opened source; 450 to 550 m comes from the M10 map coordinates and a search-result bridge length.
6. Hughes's boat orders: Johnston gives the 29th (forenoon); Washington's 1784 recollection names the 27th; both are in [1].
7. Boat counts and crew sizes for the 29 to 30 Aug crossing: none. Glover's regiment strength is not given in what I opened.
8. Complement of the Somerset: not opened. The earliest muster books or Lavery would settle it.
9. The Somerset's age: launched 1748 (about 26) against Bell's "thirty".
10. HMS Active and Kingfisher as guard ships on 16 Dec 1773: search result only; I did not open a source that states positions. Montagu's presence on shore is from a secondary article.
11. NPS counts 28 French ships of the line at the Capes (36 with Barras); many references say 24 (de Grasse) and 32 after Barras. I did not resolve it; the card says "more than twenty".
12. Valcour Island and Bonhomme Richard: the card material cites `timeline.md`; I did not open the sources it lists.
13. Wording of a Royal Navy night hail in 1775: not found. Captions stay plain.

**Gaps.** Lavery (*The Ship of the Line*) and Winfield (*British Warships in the Age of Sail*) for the Somerset's size and complement; Heath's *Memoirs* and Hughes's memorial text for the boats; Founders Online pages for Washington's 31 Aug letter (the fetch returned no text); the Olson and Doescher papers for the 1773 and 1775 tides (read only through Harrington and Bell); the Royal Museums Greenwich pages for Somerset's own record; the Naval Documents of the American Revolution volumes; Boston Tea Party eyewitness texts (Hewes, Wyeth, read only through NPS and Harrington).

## 8. Sources

V = opened and read this session; S = search result only (not opened). Wikipedia is used only as a pointer to Lavery and is not cited for any claim without a second source. MR = `docs/research/battles/midnight-ride.md`, MG = `docs/research/maps-and-geography.md`.

1. V. Henry P. Johnston, *The Campaign of 1776 around New York and Brooklyn* (Long Island Historical Society, 1878), chapter "The Retreat to New York", pp. 217 to 224 and notes; OCR text read from https://archive.org/details/campaignof1776ar00john (download of the `_djvu.txt`). Source of the boat orders, the 9 p.m. northeaster, the 11 p.m. change, boat types, the fog timing, Tallmadge's fog quote, the pick-and-shovel detail, Montresor's patrol and the Hughes letters.
2. V. Encyclopedia.com, "Long Island, New York, Evacuation of": https://encyclopedia.com/history/encyclopedias-almanacs-transcripts-and-maps/long-island-new-york-evacuation (8 p.m. start, almost 10,000 men, three stragglers lost, tide reversed).
3. V. J. L. Bell, Boston 1775, "The Somerset Repaired for 'Considerable Service'", https://boston1775.blogspot.com/2010/04/somerset-repaired-for-considerable.html (quotes Graves's reports of 31 March and 11 April 1775; 68 cannon; Le Cras; the ferry way). Secondary blog by a specialist.
4. V. J. L. Bell, "The Somerset in the Battle of Lexington and Concord", https://boston1775.blogspot.com/2010/04/somerset-in-battle-of-lexington-and.html (Revere's 1798 sentence; 68 guns by a January count; boats and crews for Smith's column; Graves's claims about the Somerset).
5. V. J. L. Bell, "Go down to the ferry ways so as to see Charls", https://boston1775.blogspot.com/2023/02/go-down-to-ferry-ways-so-as-to-see.html (Enoch Hopkins, the North End to Charlestown ferry).
6. V. American Battlefield Trust, "The Fog Saved a Part of Our Army from Being Captured" (Benjamin Tallmadge, *Memoir*, 1858): https://www.battlefields.org/learn/primary-sources/1776-fog-saved-part-our-army-being-captured ("full a mile wide, with a rapid current"; fog at dawn; "by 10 o'clock").
7. V. National Park Service, Saratoga, "A Hero of 1776" (Glover): https://www.nps.gov/sapa/planyourvisit/overlooked-hero_a-hero-of-1776.htm (9,000 men; ebb tide and northeast wind; "oars muffled", no source named; about 2,400 men at Trenton).
8. V. HistoryNet, "Fight Another Day: The Battle of Brooklyn": https://www.historynet.com/fight-another-day-battle-of-brooklyn.htm (8 p.m. start; wind abated about 11 p.m.; Howe's ships kept out; boats "nowhere to be seen").
9. V. Harvard course site "Changing Course", ferry page: https://legacy-sites.tlt.harvard.edu/~hsb41/Changing_Course/ferry.html (Harvard leased the ferry privilege).
10. V. Same site, tides page: https://legacy-sites.tlt.harvard.edu/~hsb41/Changing_Course/tides.html (rising tide on 18 April 1775 after Fischer).
11. V. NOAA CO-OPS datums, Boston 8443970: https://tidesandcurrents.noaa.gov/benchmarks/8443970.html (MHW 2.996 m, MLW 0.103 m, epoch 1983 to 2001; mean range derived).
12. V. Royal Museums Greenwich, "What are watches on board ship?": https://www.rmg.co.uk/stories/maritime-history/what-are-watches-on-board-ship (first watch 20:00 to midnight; the page does not say it describes the 18th century, but the watch times are the long-standing ones).
13. V. The 1805 Club, *Readers' Dictionary of Sailing Ship Terminology*, "anchor-watch": https://www.1805club.org/resources/1805_www4/books/Dictionary/14-15/
14. V. Royal Museums Greenwich plan record for the 1745 70-gun design (Somerset, Grafton and others): https://rmg.co.uk/collections/objects/rmgc-object-81186 ("70 guns, later reduced to 68").
15. V (secondary). "HMS Somerset (1748)", infobox: https://en.wikipedia.org/wiki/HMS_Somerset_(1748), citing Lavery, *The Ship of the Line*, vol. 1 (Conway, 1983), p. 173, which I did not open (dimensions and gun layout).
16. V. National Park Service, Longfellow House, "Fragment of HMS Somerset": https://www.nps.gov/long/blogs/fragment-of-hms-somerset.htm (wreck 2 Nov 1778; 21 dead; 18 guns salvaged for Castle Island under Revere; Breed's Hill bombardment).
17. V. National Park Service, "Boston Tea Party in Real Time": https://home.nps.gov/articles/000/boston-tea-party-in-real-time.htm (times, 342 chests, "stillest night").
18. V. Hugh T. Harrington, "Tides and Tonnage: A Different Take on the Boston Tea Party", *Journal of the American Revolution*, 9 March 2015: https://allthingsliberty.com/2015/03/tides-and-tonnage-a-different-take-on-the-boston-tea-party/ (low tide 7:23 p.m.; ships on the bottom in about two feet; the Olson and Doescher calculation).
19. V. New England Historical Society, tag page on John Montagu: https://newenglandhistoricalsociety.com/tag/john-montagu/ (Montagu watched from shore; "for fear of injuring innocents").
20. V. Journal of the American Revolution, "Destroyd Tea": https://allthingsliberty.com/2013/12/destroyd-tea/ (Leslie at Castle William, 17 December letter).
21. V. American Battlefield Trust, "Boston a Teapot Tonight!": https://www.battlefields.org/learn/articles/boston-teapot-tonight (about 150 men, about 5,000 at Old South, the three ships).
22. V. National Park Service, Yorktown, "Battle of the Capes": https://home.nps.gov/york/learn/historyculture/battle-of-the-capes.htm (19 British ships of the line; French 28 plus 8; casualties; Randolph G. Adams quote; 10 September, 19 October).
23. V. National Park Service, "Privateers in the American Revolution": https://home.nps.gov/articles/privateers-in-the-american-revolution.htm (about 1,700 letters of marque; nearly 800 vessels; about 600 British ships; Defense and Caesar).
24. V. American Battlefield Trust, "The Continental Navy": https://www.battlefields.org/learn/continental-navy (13 October 1775; about 60 vessels, 31 in 1777; Royal Navy about 250 vessels doubling; Naval Act of 1794).
25. V. HyperPhysics (Georgia State University), "Refraction of Sound": https://hyperphysics.gsu.edu/hbase/Sound/refrac.html (temperature inversion over a cool lake carries a voice).
26. V. HyperPhysics, "Decibels": https://hyperphysics.gsu.edu/hbase/Sound/db.html (inverse square law for level at distance; the page does not give speech levels).
27. V. Boston Tea Party Ships and Museum, Dartmouth page: https://www.bostonteapartyship.com/dartmouth ("No plans or drawings of the Dartmouth exist").
28. V. Cdr Alastair Wilson, "British warships' boats in 1905", Kipling Society: https://www.kiplingsociety.co.uk/readers-guide/rg_navyboats.htm (crew sizes and lengths of 1905 boats, comparison only).

**Search-result only (not opened).** Hull-speed formula (Wikipedia "Hull speed" and Omni Calculator summaries); Britannica "Refraction" (temperature inversion, stronger over water; the page returned 403); the Charles River Bridge of 1786 at about 1,503 ft (Wikipedia "Charlestown Bridge" and SAH Archipedia summaries); the Harvard ferry-landing note (end of Prince Street, 1722 map; four boats by 1781); HMS Active and Kingfisher as guard ships (New England Historical Society summary); the Dartmouth at 182 tons, 80 ft on deck (Boston Tea Party Ships and Museum summary); the East River current figures (older NOAA survey, cruising guides); the US Navy boat-hail table (navy training manual summary); tpub naval glossary on riding lamps; "bitterly cold" for 16 December 1773; Lloyd's figure of nearly 3,000 British vessels captured (Encyclopedia.com summary).

**Failed opens.** Founders Online page 03-06-02-0144 (Washington to Hancock, 31 Aug 1776) returned no text; American Revolution Museum "Silent Retreat", USNI Naval History article and the National Archives (UK) Tea Party sources returned 403; Project Gutenberg was down for maintenance (I used the archive.org copy of Johnston instead); the NOAA Coast Pilot chapter I fetched covered the Hudson, not the East River.
