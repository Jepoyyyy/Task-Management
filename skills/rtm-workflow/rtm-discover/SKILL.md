---
name: rtm-discover
description: >-
  Duplicated TaskSelf Discovery workflow stage (without modifying wf-pipeline). Grills requirements across K-01..K-12 into docs/workflows/<slug>/01-discovery-log.md and notifies TaskSelf via Local HTTP callback upon completion.
---

# TaskSelf Workflow Stage 1: Discover (`/rtm-discover`)

> Duplicated workflow skill owned by **TaskSelf** (`skills/rtm-workflow/`). Original `wf-pipeline` plugin is never modified.

## Environment Context (Injected by TaskSelf PTY)
- `$RTM_API_URL`: Local TaskSelf REST API base URL (default `http://127.0.0.1:43123`)
- `$RTM_REPO_ID`: Active Repository NanoID
- `$RTM_MILESTONE_ID`: Active Milestone NanoID
- `$RTM_SESSION_ID`: Active PTY Workflow Session NanoID
- `$RTM_SLUG`: Milestone kebab-case slug

## Procedure
1. Target artifact: `docs/workflows/$RTM_SLUG/01-discovery-log.md` (create directory if needed).
2. Explore existing repo files/docs before asking questions; grill one forcing question per turn with a concrete recommended answer + rationale until all `K-01..K-12` dimensions are `RESOLVED` or user-confirmed `N/A`.
3. Record every locked answer as `D-XXX` with full Q&A transcript; enforce Consistency Guard on conflicts.
4. Present the Shared Understanding Summary for explicit confirmation, then set `**Status**: FINAL`.
5. **Mandatory TaskSelf Completion Callback**:
   Once finalized, call the TaskSelf Local API so the Embedded Terminal closes cleanly and triggers Lazy-Rescan:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/01-discovery-log.md"]}'
   fi
   ```
