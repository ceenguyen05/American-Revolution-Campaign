# ADR 0020: NPC core schema additions

Status: accepted, 2026-12-04 (architect rulings after E-11a; amended after E-11b the same day; decision 10 added with E-18).

## Context
E-11a built NPC core v0 in `src/gameplay/npc/**`: behaviours from `BEHAVIORS_V1`, perception (vision cone, light, stance, hearing, line of sight), a detection meter, a challenge beat, zone facts and checkpoints, in the lazy `mission-npc` chunk. It needed a few additive schema changes and raised two questions about how spotting reaches mission data.

## Decision
1. **Condition `{ kind: 'spotted'; by?: string }`** is accepted. `by` is an actor or group id; omitted means any NPC. The runtime records `facts.spotted` only while someone is spotting, so older snapshots still compare equal.
2. **`MissionEvent { type: 'spotted'; by; on }`** is accepted. The NPC link sends it when a meter reaches 1.
3. **`ActorDef.npc?` and `GroupDef.npc?` of type `NpcTuningDef`** (sight, fovDeg, pace, pause, lantern; `NpcPace` / `NPC_PACES`) are accepted, with validator checks. Defaults come from `npc-tuning.ts`.
4. **A spot does not count a detection by itself.** Mission data counts one with `addDetection` in the trigger that reacts to the spot, as M10 already does for its challenges. The grade stays fully data-driven and nothing is counted twice.
5. **Zone facts** (`enterZone`/`exitZone` for the player, actors and groups) come from the NPC link for missions that load it. Missions without actors or groups get no zone facts from NPCs.
6. **E-11b combat fields on `NpcTuningDef`** are accepted, with validator checks: `troop` (`'regular' | 'continental' | 'militia' | 'rifle' | 'unarmed'`, `NPC_TROOPS`; the default comes from side and kit, and setting a class on an unarmed actor arms him), `fireAt` (5 to 300 m, the range at which a unit opens fire) and `breakAt` (0.05 to 1, the share of losses at which the group breaks).
7. **NPCs fire live only at mission alertness 3 or from a sprung ambush.** Below 3 a volley order is a salute fired high with no balls, and an advance at alertness 2 holds its fire. Alertness is set in mission data, so when a fight turns live stays a data decision.
8. **Kills and losses.** A kill in play reaches the runtime as `actorDied` or `memberDied`, so `countsAsLoss` adds to `losses`; every strength change goes as `groupStrength` for `groupDefeated`. Scripted casualties send no `died` event, so nothing is counted twice. Essential actors are only ever wounded. No kill counter or kill stat exists.
9. **Native groups are nobody's target without a camp.** Until E-18 mission data could not say which side a Native group fights on. Decision 10 adds that field; a Native actor, group or role that leaves it out still behaves as before.
10. **`camp?: NativeCamp` on Native actors, groups and roles (E-18).** `NativeCamp` is `'crown' | 'against-crown' | 'neutral'` (`NATIVE_CAMPS`).
    - The engine has two camps: the Crown (`british`, `loyalist`, `hessian`) and those fighting it (`patriot`, `french`, `spanish`). `crown` fights beside the Crown. `against-crown` fights the Crown, beside the French or the Americans or on its own account. `neutral` stands apart and is nobody's target.
    - Examples. M16 Oriskany: the Oneida `against-crown`, the Seneca and Mohawk `crown`, and the Oneida scout segment's role `against-crown`. Act II: the Half King's band (M4) `crown`; the nations with the French at the Monongahela (M5) and at Edge Hill (M6) `against-crown`.
    - A camp, not a side value, because Edge Hill (1763) has Native nations fighting the British with no European ally: no value of `Side` names that honestly. The field reuses the two camps the NPC code already has.
    - In the engine a camp becomes a fighting side (`fightingSide`: `crown` to `british`, `against-crown` to `patriot`, `neutral` to `neutral`). Only friend and foe use it: who fires at whom, who charges whom, who challenges the player. The data's `side` still sets the placeholder colour, the troop class (a Native group defaults to `militia`) and whose officer's fall shakes whom.
    - The role's camp counts for the player, at mission start and at every role switch, and the player's fighting side is saved with the NPCs.
    - Validator: `camp` must be a known value and only goes with `side: 'native'` (error). A Native actor or group with a fighting behaviour (`line-hold`, `line-advance`, `skirmish`, `volley-by-subdivision`, `charge-bayonet`, `open-order-advance`, `ambush-from-cover`), first or by `setBehavior`, and no camp is a warning.

### Amendment (2026-12-08, after E-08b): pairs in mission data

11. **Pairs are data.** A mission action `pair` takes `kind` (`assist` or `carry`) and the actors in the pair: for `assist`, the wounded actor and the helper (an actor id or `'player'`); for `carry`, the body actor and two bearers (actor ids or `'player'`). An action `unpair` ends it. The validator checks the ids exist and the kind matches the count. While a pair includes the player, the player's speed is capped by the pair (E-08b `speedLimit`).
12. **The S-20 auto-rule stays as a fallback.** A wounded actor told `follow:player` with no explicit `pair` becomes an assisted walk on the player's right (E-08b's reading of S-20 is confirmed). An explicit `pair` wins.
13. **A stopped pair holds an idle.** Until art ships pair idles, the pair settles to the first frame of its loop with the procedural grip, not a frozen mid-stride.
14. **Field names (as built in E-08c).** `{ do: 'pair', kind, actor, with }`: `actor` is the wounded man (`assist`) or the body (`carry`); `with` lists the helper (`assist`, one entry) or the bearers in the order shoulders, then feet (`carry`, two entries). `{ do: 'unpair', actor }` ends the pair that any named member (or `'player'`) is in. The player leads when in the pair; otherwise the helper or the man at the shoulders leads. A new pair that names a member ends that member's older pair. Pairs are saved (`NpcSave.pairs`); older checkpoints restore with none.
15. **M12's wounded regular keeps the S-20 auto-rule.** E-08c switched only the Davis carry (`tr-davis`, player at the shoulders, `acton-1` at the feet). The `n-wounded` "carry" option stays an assisted walk under the S-20 rule; it needs no bearers and stands aside while the player is carrying Davis. No historian call needed.

### Amendment (2026-12-08, after E-21a and E-21b): surrender, hold fire, hidden actors, rings, mounts

16. **Surrender (E-21a).** The `surrender` behaviour puts the arms down: the man is not a target, does not fire, leaves the unit's strength (so a group of surrendered men counts as defeated for `groupDefeated`), and shows hands up. `surrender:<marker or zone>` walks to the place first. Any other order takes up arms again. State is saved exactly.
17. **Hold fire is per id (E-21b).** `NpcCombat` keeps a set of held actor and member ids (`isHeld`). A held man is skipped by volleys and at-will fire, his piece is lowered in the present stance, and salutes are blocked too. He still marches, charges and uses the butt. The check is a set-size read before any lookup, so an empty set costs nothing in the hot path. Saved in `NpcSave.holdFire`; older saves restore with none.
18. **Hidden actors have no agent (E-21b).** An actor with `initial: false` is not built: no body, target, zone fact or sound until `spawnActor`. `despawnActor` removes the agent (not a casualty, not a loss). `NpcSave.spawnedActors` holds the set.
19. **Ring and mounted groups.** `ring` is a formation with slots computed from the live count (`ringSlot`, `ringRadius`), heading outward; a ring re-forms around the centroid on a `line` or `present` order. A `mount` group is flagged `mounted` on every agent and spreads files and anchors 2x. Combat is unchanged (troop class decides), so dragoons fight as `regular` or `militia` men with horse spacing until a cavalry combat task exists.
20. **Part-of-group orders.** A member selector (`g#n`, `g#a-b`) in `setBehavior` stores a per-member override keyed `g#i`; a whole-group order clears the overrides. Agents with an override leave the unit's tactics and follow their own mode, so a half-group can march off while the rest holds.

## Consequences
- MD-SLICE-10d moves M10's four street challenge triggers from zone contact to `{ kind: 'spotted', by: 'g-patrol-1' | 'g-patrol-2' }`, so a player can visit the friend at Old North and pass a patrol unseen. The same task separates the `sergeant` actor from `g-patrol-1`, which share a spawn and loop.
- E-11b built every `BEHAVIORS_V1` behaviour (decisions 6 to 9); E-11c adds pools, crowds and update-rate tiers in the sense and zone loops.
- Act II and M16 can place Native groups that fight (decision 10). No current mission has a Native group, so M10 to M12 need no change.
- `CaptionLine.to` (ADR 0023 decision 2) landed in the same task: an actor id or `'player'`, checked by the validator; a line whose speaker is its listener is a warning.
- ADR 0003 (mission schema) is extended, not replaced.
- E-08c added `pair` and `unpair` (decisions 11 to 14) and switched M12's Davis carry (`tr-davis`, ended by `o-davis` `onComplete`) to an explicit `carry` pair. Bearers can still be ordered to present and fire; no mission does this yet, so the combat-side skip waits for E-21. Art pair idles and NPC rigs binding a `PairController` to data pairs come with ART-06 and E-11c.
