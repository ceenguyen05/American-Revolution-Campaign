# ADR 0004: Research sequencing

**Date:** 2026-12-02 · **Status:** accepted (architect decision)

## Context
§4 lists 11 research docs plus one `battles/<event>.md` per key battle (around 40). Writing every battle doc before the mission-list checkpoint would delay the vertical slice by days, and many details only matter when that act is built.

## Decision
1. **Before the mission-list checkpoint:** all the cross-cutting docs (timeline, colonial life, French & Indian War, road to revolution, native nations, people, uniforms, weapons and tactics, naval war, maps and geography) plus the two vertical-slice battle docs (`midnight-ride.md`, `lexington-concord.md`). Cross-cutting docs cover the whole campaign but go deepest on the slice period (April 1775).
2. **`people.md` and `uniforms-and-clothing.md`** start with the slice figures and units and grow per act.
3. **The rest of the battle docs** are written at the start of each act's production, before that act's missions are scripted. The historian still checks every proposed mission against the timeline and primary sources when drafting the outline.
4. Two historian instances may run at once (Sonnet cap = 2). Each owns different files and journals to its own `docs/workers/historian-mission-designer-<A|B>.md`.

## Consequences
The mission list can be approved within Phase 2 without blocking on 40 battle docs. The risk is that a later battle doc corrects an outline detail. That's acceptable, since the outline is a proposal and missions are data.
