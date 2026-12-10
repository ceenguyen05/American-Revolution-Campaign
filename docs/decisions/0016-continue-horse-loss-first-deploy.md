# ADR 0016: Continue from a checkpoint, horses can be shot, first deploy is the finished slice

Status: accepted, 2026-12-03 (user decisions D-32, D-33, D-34, asked during Phase 3).

## Context
UI-03 (saves) is next on the UI track, E-10 (horse v1) is running, and NPC combat (E-11) follows. Three open questions were the user's to decide:
- what Continue does after a mission is left partway;
- whether the player's horse can be killed;
- when the first Vercel deploy happens.

## Decision
1. **D-32, Continue resumes at the last checkpoint.**
   - If the player quits partway through a mission, the save keeps the mission id, the last checkpoint reached and the choices made so far.
   - Continue on the title screen resumes there.
   - A finished mission clears the in-progress record, and Continue then opens the last unlocked mission.
   - Restart Mission in the pause menu still starts from the beginning.
2. **D-33, the player's horse can be shot down.**
   - Musket fire can bring the horse down. The player is thrown and carries on on foot.
   - It counts as a loss in grading (the `losses` stat, alongside falls).
   - The death is shown briefly, with no lingering animation. Blood follows the Blood & Gore toggle.
   - This is engine work after E-10: E-10b, with hit zones on the horse, once NPC fire exists (E-11).
3. **D-34, the first deploy is the finished slice.**
   - There is no early preview deploy.
   - The first COMMIT POINT with DEPLOY steps comes after Q-SLICE passes, as BRIEF §7 already says.

## Consequences
- The UI-03 row gains the in-progress record. `SaveStore` holds `{ missionId, checkpointId, choices }` beside the progress records.
- New E-10b row (horse hit and loss), after E-11.
- The BRIEF Violence and Save rows and the Continue button text are revised in place.
