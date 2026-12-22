---
name: rtm-build
description: >-
  Duplicated TaskSelf Build stage. Implements tasks from 04-tasks.md wave by wave with TDD, updates completed tasks in TaskSelf SQLite via Local REST API when work is finished with zero revisions, and triggers TaskSelf completion callback.
---

# TaskSelf Workflow Stage 5: Build (`/rtm-build`)

## Procedure
1. Read `docs/workflows/$RTM_SLUG/03-architecture.md` and `04-tasks.md`.
2. Query current tasks and validated `target_path`s from TaskSelf Local API when `$RTM_API_URL` is available:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_MILESTONE_ID:-}" ]; then
     curl -sS "$RTM_API_URL/api/tasks?milestone_id=$RTM_MILESTONE_ID"
   fi
   ```
3. Implement wave by wave using TDD (tests first, run micro-verify per task).
4. Only when a task is completely finished with no pending revisions, update its status in TaskSelf SQLite:
   ```bash
   if [ -n "${RTM_API_URL:-}" ]; then
     curl -sS -X PATCH "$RTM_API_URL/api/tasks/<task_id>" \
       -H "Content-Type: application/json" \
       -d '{"status":"done"}'
   fi
   ```
5. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/04-tasks.md"]}'
   fi
   ```
