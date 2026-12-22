---
name: rtm-business-flow
description: >-
  Duplicated TaskSelf Business Flow & FSD stage. Transforms 01-discovery-log.md into docs/workflows/<slug>/02-spec.md (BF-*, FR-*, BR-*, AC-* + Mermaid flows) and notifies TaskSelf via Local HTTP callback upon completion.
---

# TaskSelf Workflow Stage 2: Business Flow & FSD (`/rtm-business-flow`)

## Procedure
1. Read `docs/workflows/$RTM_SLUG/01-discovery-log.md` and validate consistency against active `D-*` decisions.
2. Grill remaining business flow edge cases, failure/retry/rollback paths, and acceptance criteria with recommended answers.
3. Write `docs/workflows/$RTM_SLUG/02-spec.md` with indexed tables for `BF-*`, `FR-*`, `BR-*`, `AC-*` and Mermaid diagrams (`flowchart TD` / `sequenceDiagram`).
4. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/02-spec.md"]}'
   fi
   ```
