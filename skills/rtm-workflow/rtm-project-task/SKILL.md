---
name: rtm-project-task
description: >-
  Duplicated TaskSelf Project Task Breakdown stage. Decomposes 02-spec.md, 03-architecture.md, and FigCraft mockup into atomic wave tasks in docs/workflows/<slug>/04-tasks.md with 100% FR/AC traceability and triggers TaskSelf completion callback.
---

# TaskSelf Workflow Stage 4: Project Tasks (`/rtm-project-task`)

## Procedure
1. Load `02-spec.md`, `03-architecture.md`, and `mockup/` artifacts under `docs/workflows/$RTM_SLUG/`.
2. Break work into atomic, single-responsibility checklist tasks `- [ ] \`T-XX\`: ...` grouped into Parallelization Waves, with explicit `layer`, `refs` (`FR-*`, `AC-*`, `BR-*`, `TS-*`), target files, dependencies, and micro-verify commands.
3. Save `docs/workflows/$RTM_SLUG/04-tasks.md` and confirm zero unmapped `FR-*` or `AC-*` items.
4. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/04-tasks.md"]}'
   fi
   ```
