---
name: rtm-ship
description: >-
  Duplicated TaskSelf Ship stage. Performs final code review, updates docs/changelog, writes docs/workflows/<slug>/06-ship-summary.md, and triggers TaskSelf completion callback.
---

# TaskSelf Workflow Stage 7: Ship (`/rtm-ship`)

## Procedure
1. Confirm `docs/workflows/$RTM_SLUG/05-verify-report.md` passes all gates.
2. Run final code review across changed files, update README/CHANGELOG/porting docs as needed.
3. Write `docs/workflows/$RTM_SLUG/06-ship-summary.md` with release checklist and PR/commit summary.
4. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/06-ship-summary.md"]}'
   fi
   ```
