---
name: rtm-mockup
description: >-
  Duplicated TaskSelf FigCraft Mockup stage. Generates a native multi-page FigCraft (.figcraft) design mockup + PNG previews from locked 3-Layer Design Tokens and 03-architecture.md, supports live control-port comment review, and notifies TaskSelf upon completion.
---

# TaskSelf Workflow Stage 3b: FigCraft Mockup (`/rtm-mockup`)

## Procedure
1. Read `docs/workflows/$RTM_SLUG/02-spec.md`, `03-architecture.md`, and `assets/design-tokens.json`.
2. Build a multi-page native **FigCraft** file at `docs/workflows/$RTM_SLUG/mockup/$RTM_SLUG.figcraft` via `figcraft-cli run` containing:
   - Native 3-Layer FigCraft Variable Collections (`1. Primitives`, `2. Semantic`, `3. Component`).
   - Page `00 · Design Tokens & UI Kit` (swatches, typography, controls, 4-state cards).
   - Every primary screen & flow from `BF-*`, plus modals and edge states.
3. Render PNG previews into `docs/workflows/$RTM_SLUG/mockup/previews/` via `figcraft-cli render` and visually inspect every preview to eliminate clipping or overlap.
4. If requested, launch `figcraft --control 9229` to process live review comments (`comment.list`, `set_properties`, `comment.reply`, `comment.resolve`, `save_file`) and sync approved visual refinements back into `03-architecture.md` and `assets/design-tokens.json`.
5. **Mandatory TaskSelf Completion Callback**:
   ```bash
   if [ -n "${RTM_API_URL:-}" ] && [ -n "${RTM_SESSION_ID:-}" ]; then
     curl -sS -X POST "$RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete" \
       -H "Content-Type: application/json" \
       -d '{"status":"completed","artifacts":["docs/workflows/'"${RTM_SLUG:-}"'/mockup/'"${RTM_SLUG:-}"'.figcraft"]}'
   fi
   ```
