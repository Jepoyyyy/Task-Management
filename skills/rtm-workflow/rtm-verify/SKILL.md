---
name: rtm-verify
description: >-
  Duplicated TaskSelf Verification stage. Executes full test, lint, typecheck, token linter, and AC-* verification gates, writes docs/workflows/<slug>/05-verify-report.md, and triggers TaskSelf completion callback.
---

# TaskSelf Workflow Stage 6: Verify (`/rtm-verify`)

## Procedure
1. Run all verification commands documented in `docs/workflows/$RTM_SLUG/03-architecture.md` (unit/integration tests, lint, typecheck, design token linter, architecture boundary check, build).
2. Verify every `AC-*` in `docs/workflows/$RTM_SLUG/02-spec.md` against actual execution evidence.
3. Write `docs/workflows/$RTM_SLUG/05-verify-report.md` with exact command outputs and pass/fail matrix.
4. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/05-verify-report.md"]}'
   fi
   ```
