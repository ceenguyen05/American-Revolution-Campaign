# ADR 0023: Caption-timed silent speech (E-09)

Status: accepted, 2026-12-04 (architect rulings after E-09).

## Context
The BRIEF rules out voice acting: characters speak through captions plus lip and face animation. E-09 built that system in a lazy `speech` chunk (`src/gameplay/speech/`). It reads the caption UI's own snapshot, so faces share the captions' pause, speed, skips and stacking.

## Decision
1. **Faces are driven by existing caption data.** The caption line's fields map to the face:
   - `speaker` (an actor id) picks the face.
   - `tone` picks the expression, from the morph contract's preset at 65 %.
   - `delivery` (whisper, shout) sets the mouth size.
   - Visemes come from English spelling rules and are deterministic.
   - Every morph name comes from `morph-contract.json`. A morph missing from the contract switches that shape off.
2. **`CaptionLine.to?: string` is accepted** as an optional, additive field: the listener's actor id, or `'player'`.
   - Without it, the listener is the last other speaker from the previous 10 s.
   - The schema change and its validator check are done with E-18 (same schema file).
3. **Range and cost rules.**
   - Faces animate only within 8 m on Low (12 m on Medium, 16 m on High).
   - A face must also be on screen and on a LOD that has morph meshes.
   - The first-person head never animates.
   - Speech adds no draw calls. It costs about 50 µs per live face.
4. **Gaze limits.** The eyes turn up to 30° left or right, 20° up and 25° down. Targets more than 70° off-axis are ignored. Blinks come every 2.2 to 5.5 s.
5. **Group ids are not speakers.** Resolving a group to its nearest member is deferred until a mission needs it.

## Consequences
- NPC faces animate only once NPC views use hero characters and call `speechFor(engine)?.bind(actorId, ch)` (E-11c, ART-06). E-11 placeholder bodies have no face rig.
- Historians may set `to` on caption lines once E-18 lands. No current slice line needs it.
