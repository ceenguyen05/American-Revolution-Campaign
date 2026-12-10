# ADR 0025: All workers on Sonnet 5.5, Opus 5.5 retired

- Status: accepted (user decision D-56)
- Date: 2026-12-08
- Supersedes: the model split in ADR 0009 and BRIEF §1 item 9 (2 Opus 5.5 + 2 Sonnet 5.5)

## Context
Workers ran as 2 Opus 5.5 (`gameplay-engine-lead`, `art-director`) and 2 Sonnet 5.5 (`historian-mission-designer`, `level-ui-qa-engineer`), all at `high` effort. The user no longer wants Opus 5.5 used for workers.

## Decision
- **Opus 5.5 is retired for workers.** All four workers run on **Sonnet 5.5** (`claude-sonnet-5-5`) at **`high`** effort, set in the `model:` and `effort:` frontmatter of each file in `.claude/agents/`.
- **The cap stays at 4 workers running at once.** Any mix of the four roles is allowed (for example two historians), as long as no more than 4 run and two workers never own the same file.
- Every spawn uses the agent file's model; the Lead Architect also passes `model: "sonnet"` on spawns as a belt-and-braces check.
- **Timing:** the Opus task running when this was decided (E-12b) finishes; every later task is a new spawn on Sonnet 5.5. A follow-up that continues an Opus task by SendMessage is allowed only to finish that same task.

## Consequences
- Engine and art tasks (renderer, physics, Blender pipelines) are now on Sonnet. Tasks for those roles get sized smaller (one system or one pipeline step at a time) and the architect review stays strict, so a missed edge case is caught at the gate.
- Lower usage per task, so usage limits are hit less often.
- Files updated: `.claude/agents/art-director.md`, `.claude/agents/gameplay-engine-lead.md`, `AGENTS.md`, `docs/BRIEF.md` §1 and §3c, ADR 0009 status line, `docs/TASKS.md` (D-56), `docs/STATUS.md`, `docs/HANDOFF.md`.
