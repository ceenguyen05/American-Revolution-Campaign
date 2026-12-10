# ADR 0014: Mission select layout and slice unlocks (user decisions D-28, D-29)

Date: 2026-12-03. Status: accepted (user answered by multiple choice).

## Context
BRIEF §5d describes the mission select as "an illustrated period map or timeline grouped by Act", and §9 lists the mission-select map under Polish. BRIEF §2 says finishing mission N unlocks N+1. The vertical slice builds only Act IV's opening missions (M10 The Midnight Ride, M11 Lexington, M12 Bridge and Road), so strict unlocking from mission 1 would leave the slice unreachable. UI-02a (title screen and mission select) is next, so both needed an answer.

## Decisions
- **D-28 Mission select: timeline now, map later.** UI-02a builds a timeline grouped by Act. Each row shows title, date, place, role, lock state, best grade, outcomes discovered and Play or Replay. The illustrated period map comes in the Polish phase and reads the same data, so it replaces only the view.
- **D-29 Slice unlocks: slice open, the rest "In production".** In the slice build the first slice mission (M10) is unlocked from the start, and the slice missions unlock each other in order (finishing M10 unlocks M11, M11 unlocks M12). The other 21 missions are listed in their Acts but greyed out as "In production" and cannot be started. Once Acts I to III exist, the normal rule (finishing N unlocks N+1, from mission 1) applies with no UI change: the "In production" state comes from whether mission data exists, not from a hard-coded list.

## Consequences
- UI-02a: timeline view over a pure mission-select model (act, order, data present, unlocked, best grade, outcomes discovered) with unit tests; the unlock rule lives in that model.
- UI-03 (saves) stores unlocks and grades; until then the model reads an in-memory progress object.
- BRIEF LOCKED DECISIONS gains Mission select and Slice unlocks rows; §5d's mission select line names the timeline.
