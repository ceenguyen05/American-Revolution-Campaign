# ADR 0011: Mission list approved (R-13 checkpoint)

**Status:** accepted · **Date:** 2026-12-03 · **Decider:** the user (three multiple-choice rounds), recorded by the Lead Architect

## Context
R-12 proposed 24 missions (`docs/missions/campaign-outline.md`), split 3 / 3 / 3 / 5 / 5 / 5, about 298 minutes, on ten location sets with Quebec cut. It listed 12 open questions. The user answered all of them on 2026-12-03 and approved the list.

## Decisions
| # | Question | User's answer |
|---|---|---|
| D-10 | Act II third mission / Quebec | **Edge Hill (Bushy Run, 1763) stays; Quebec is cut.** The Plains of Abraham becomes a History Notes card (Canadien and Wendat perspective). The Proclamation of 1763 is Edge Hill's closing card. |
| D-11 | Jumonville Glen + Fort Necessity | **One mission, two stages** (Glen, then Great Meadows). Needs schema `stages` (A-05). |
| D-12 | Boston Massacre role | **Composite sailor beside Crispus Attucks**; Attucks is a named NPC leading the sailors. No playable Attucks. |
| D-13 | Act I / Act II frontier set | **Share the kit, separate terrain windows** (Shenandoah valley for Act I, Laurel Highlands for Act II). |
| D-14 | Native consultation | **Sources only, no outreach.** Native-led content is built from nation-run and published sources, listed in Credits. No nation is contacted, and the game never states or implies that any nation reviewed it. R-06's depiction rules stay binding; Tier A items get an extra architect read against them before build. |
| D-15 | Act III Native perspective | **History Notes only.** No invented Native role in Boston. Act III notes cover the Proclamation line, Fort Stanwix 1768 and Point Pleasant 1774. |
| D-16 | Black Loyalists in Evacuation Day | **Playable free composite segment**, checked against the Book of Negroes entries. |
| D-17 | Act I order | **Chronological:** The Walk (1737) first, then the crossing (1750), then the road south (1753). |
| D-18 | Hero thread | **Act I hero only.** The Ulster Scots-Irish emigrant appears in Act I; later missions are standalone roles. No family-line carry, so no `MissionProgress` carry field (R-F dropped). |
| D-19 | Naval mission | **None standalone.** Boats appear in M9, M10 and M14; naval history goes in History Notes. R-10 shrinks to boat handling and harbour notes for those missions plus History Notes material. |
| D-20 | Act IV split | **As proposed:** Midnight Ride, The Green, The Bridge and the Road Back, Breed's Hill, The Night Crossing. |
| D-21 | Approve the list | **Approved** with D-10 to D-20 applied. About 298 min at approval (297 after the M10 script); length is tuned per mission in scripting (trim M4, M8, M10, M12 first). |

## Follow-up decisions (same day)
| # | Question | User's answer |
|---|---|---|
| D-22 | The original brief copy in the repo root | **Deleted.** `docs/BRIEF.md` is the only spec. |
| D-23 | Leaf state on 18–19 April 1775 (missions 10–12) | **Bare to budding:** mostly bare branches with early buds, green grass. |
| D-24 | Naming the Act I hero | **Pick from a period list:** 6–8 historically common Ulster Scots-Irish first names and surnames per sex, chosen at the start of Act I; captions may use the name; no free-text entry. The historian supplies the sourced list. |
| D-25 | Credits for Native content | **List sources only:** each mission's Credits name the nation-run and published sources used; no "reviewed by" wording. |

## Architect rulings recorded with it (from R-12 §8)
- **R-A:** two-stage missions → schema v3 `stages` (A-05).
- **R-B:** M11 stays at 8 min or more; trim M4, M8, M10, M12 first if the total drifts.
- **R-C:** small bounded stages (ship deck, Surrender Field cutscene) are exempt from the 0.25 km² warning.
- **R-D:** role segments get their own date and place card.
- **R-E:** free real or composite people are playable; people enslaved at the time (Prince Estabrook, James Armistead) are NPC cards only (D-07).
- **R-F:** dropped by D-18.

## Consequences
- Phase 2 ends. Phase 3 mission work starts with the slice (M10, M11, M12), one script at a time (ADR 0004), then act by act.
- Battle docs for Acts V and VI are written per act before their scripts (Monmouth, Camden, Oriskany terrain and lower Manhattan are unresearched).
- `people.md` gains Rall, Glover, Tyonajanegen, Nimham, Nonhelema, Nanye'hi and Konwatsi'tsiaienni when their missions are scripted.
