# 0027: M24 script rulings

Date: 2026-12-08. Status: accepted (Lead Architect). Source: `docs/missions/m24-evacuation-day.md` section 16.4.

## Rulings

- **Q1 to Q10:** accept each recommendation as written. The mission ends on the land card, so the last words are the nations' own. The Treaty line stays "No Native nation signed it" with the Park Service quotation (ADR 0022). Nothing is trimmed until a playtest runs over; the order in 12.1 applies then. The player has no rounds. The N1 `crowd` and `kin` options are timers (45 s and 50 s) that fail the mission. `witness` sits at N3 and `o-vouch` is an optional objective. The segment date is "late November 1783". The boatman is a composite.
- **Q11:** accept the Delaware Nation at Moraviantown naming source (its own site). "Ontario" is a geographic gloss and is checked again at data lock.
- **Q12:** revise the Oneida Nation of Wisconsin timeline row in CREDITS to "26 transactions, 1795 to 1846, and the 1985 decision". Drop "which the Nation calls illegal".
- **Q13:** the Tier A checklist (9.1) was read against ADR 0022 and passes: no Native person speaks or appears, no self-name is printed, no line says what Native men did at a battle, and no line claims a nation reviewed anything.

## CREDITS work, owed to the data task (MD-24b)

- Three new rows: Delaware Nation at Moraviantown home page, Haudenosaunee Confederacy home page, Oneida Nation of Wisconsin home page (or widen the timeline row).
- Four widenings to M24: Delaware Nation (Oklahoma), Delaware Tribe About Us, NPS Six Nations, Oneida Indian Nation.
- Update the Native row count in `tests/unit/ui-front.test.ts` (now 87) when rows are added.

## Engine items

Timers paused during a choice, five `showCard` plus cutscene pairs in a row, and a Low live-NPC check. Nice-to-haves: a `present-arms` stance, actors hidden until a trigger, moving NPC boats, actor speakers inside a cutscene. Art must open the Ratzer plan before positions are final.
