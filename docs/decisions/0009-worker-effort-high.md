# ADR 0009: Worker effort level `high`

- Status: accepted (user decision D-09); the model split is superseded by ADR 0025 (all workers Sonnet 5.5), the `high` effort still applies
- Date: 2026-12-02

## Context
The BRIEF set the worker cap at 2 Opus 5.5 + 2 Sonnet 5.5 subagents, all at `xhigh` effort. The user wants the same roster at a lower effort level.

## Decision
- The roster and the cap are unchanged: at most 2 Opus 5.5 (`gameplay-engine-lead`, `art-director`) and 2 Sonnet 5.5 (`historian-mission-designer`, `level-ui-qa-engineer`) workers at once.
- Every worker runs at **`high`** effort instead of `xhigh`. This is set in the `effort:` frontmatter of each file in `.claude/agents/`.
- **Timing:** the four tasks running when this was decided (E-03, ART-02, R-06, R-08) finish at `xhigh`. Every task after them is dispatched as a new spawn, which picks up `high`.

## Consequences
- Lower usage per task, so usage limits are hit less often.
- Reasoning is somewhat less deep. The Lead Architect's review step stays the same and catches gaps; a task that needs more depth gets split smaller rather than run at `xhigh`.
- Files updated: `.claude/agents/*.md`, `AGENTS.md`, `docs/BRIEF.md` §2 and §3, `docs/TASKS.md` (D-09), `docs/STATUS.md`, `docs/HANDOFF.md`.
