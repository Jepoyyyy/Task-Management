---
name: rtm-architect
description: >-
  Duplicated TaskSelf Architect & TSD stage. Proposes architecture approaches, runs interactive Design Token System selection with reference examples and knob refinement for UI projects, produces docs/workflows/<slug>/03-architecture.md + assets/design-tokens.json, and triggers TaskSelf completion callback.
---

# TaskSelf Workflow Stage 3: Architect & TSD (`/rtm-architect`)

## Procedure
1. Load `docs/workflows/$RTM_SLUG/01-discovery-log.md` and `02-spec.md`.
2. Present 2–3 architectural options with clear trade-offs and a YAGNI recommendation; wait for approval.
3. **Mandatory Interactive Design Token Workflow (for UI projects)**:
   - Present 3–4 distinct base **Design Token System** choices with concrete real-world references (e.g., Linear/Raycast Dark, GitHub/VS Code Neutral, Notion/Attio Warm Minimalist, Catppuccin Terminal) showing example palette hexes, typography pairing, and density.
   - After the user picks a base system, interactively refine specific knobs: Primary Accent, Theme Mode (Light/Dark), Embedded/Surface accents, Density & Border Radius, and Font Pairing.
   - Persist the locked 3-Layer Design Token Architecture (`Primitive -> Semantic -> Component`) in `assets/design-tokens.json` and document it in `03-architecture.md`.
4. Write `docs/workflows/$RTM_SLUG/03-architecture.md` with indexed `TS-*` items, system Mermaid diagram, DB schema, API/IPC contracts, security/error matrix, NFRs, and verification commands.
5. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/03-architecture.md","assets/design-tokens.json"]}'
   fi
   ```
