# Worker journals

Each subagent appends to `docs/workers/<worker-name>.md` when it starts a task, at milestones, and when it finishes:

```
## <ISO date time> – <task ID> – started|progress|done
- what / files / result / next
```
