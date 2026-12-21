# Project Tasks: `repo-task-manager` (`TaskSelf`)

- **Based On**: [02-spec.md](./02-spec.md), [03-architecture.md](./03-architecture.md)
- **Mockup Reference**: [repo-task-manager.figcraft](./mockup/repo-task-manager.figcraft) *(6 pages, 44 review comments resolved; PNG previews in `./mockup/previews/`)*

## Execution Checklist

> Keep each task atomic, single-layer where possible, and tied to Spec IDs (`FR-*`, `AC-*`, `BR-*`, `TS-*`).
> Follow `REACT_COMPONENT_SOP.md` and `TaskSelf` Warm Minimalist design rules on all frontend tasks.

### Wave 1 — Foundation, Tooling & Shared Contracts

- [ ] `T-01`: Scaffold Electron + `electron-vite` + React + TypeScript + Tailwind + Vitest + ESLint workspace (`layer: core`, `refs: FR-18, AC-18, BR-01, BR-15, BR-16, TS-01`)
  - **Files**: `package.json`, `electron.vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `eslint.config.mjs`, `vitest.config.ts`, `electron/main/index.ts`, `electron/preload/index.ts`, `src/main.tsx`, `src/App.tsx`
  - **Depends On**: `none`
  - **Details**: Configure Electron `BrowserWindow` with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and strict CSP (`default-src 'self'; connect-src 'self' http://127.0.0.1:*`). Set app name `TaskSelf` and `userData` folder `repo-task-manager`. Include scripts `dev`, `build`, `build:linux`, `test`, `lint`, `typecheck`.
  - **Verify**: `npm run typecheck && npm run lint && npm run build`

- [ ] `T-02`: Define shared domain types, error codes, and Zod validation schemas (`layer: core`, `refs: FR-06, FR-11, FR-14, AC-01, AC-07, AC-11, AC-14, BR-02, BR-07, TS-04, TS-05`)
  - **Files**: `shared/contracts/errors.ts`, `shared/contracts/repository.ts`, `shared/contracts/milestone.ts`, `shared/contracts/task.ts`, `shared/contracts/workflow.ts`, `shared/contracts/git.ts`, `shared/contracts/settings.ts`, `shared/contracts/events.ts`, `shared/contracts/index.ts`, `tests/unit/contracts.test.ts`
  - **Depends On**: `T-01`
  - **Details**: Define strict Zod schemas matching `03-architecture.md` §4.1–§4.2: `title` 1–200 chars (`BR-07`), task statuses (`todo | in_progress | done`), task types (`coding | non_coding`), 6 folder categories, milestone types (`workflow | quick`), typed API/IPC response wrappers (`{ data }` / `{ error: { code, message, details? } }`), and all domain error codes (`TS-11`).
  - **Verify**: `npx vitest run tests/unit/contracts.test.ts && npx tsc --noEmit`

### Wave 2 — Database Layer, 3-Layer Design Tokens & Duplicated Workflow Skills

- [ ] `T-03`: Implement SQLite WAL connection, 8-table NanoID migrations, and default seeds (`layer: be`, `refs: FR-06, FR-08, FR-17, AC-01, AC-02, AC-07, AC-08, AC-17, AC-18, BR-07, BR-10, BR-16, TS-02`)
  - **Files**: `electron/main/db/connection.ts`, `electron/main/db/migrations.ts`, `electron/main/db/seeds.ts`, `tests/integration/db.test.ts`
  - **Depends On**: `T-02`
  - **Details**: Open `better-sqlite3` at `path.join(app.getPath('userData'), 'data.db')` (injectable path for `:memory:` / temp tests) with `WAL`, `foreign_keys = ON`, `busy_timeout = 5000`. Create all 8 tables (`repositories`, `folder_mappings`, `milestones`, `tasks`, `repo_files_cache`, `workflow_stages`, `workflow_sessions`, `app_settings`) + unique/status indexes + `ON DELETE CASCADE`. Seed 8 duplicated `rtm-*` workflow stages and default `app_settings` (`cli_binary_path: '/home/jepoy/.local/bin/agy'`, `api_port: '43123'`).
  - **Verify**: `npx vitest run tests/integration/db.test.ts`

- [ ] `T-04`: Compile 3-layer Warm Minimalist Design Tokens & typography setup (`layer: fe`, `refs: FR-02, FR-13, AC-13, TS-09`)
  - **Files**: `assets/design-tokens.json`, `src/styles/tokens.css`, `src/styles/globals.css`, `tailwind.config.ts`
  - **Depends On**: `T-01`
  - **Details**: Generate `src/styles/tokens.css` from `assets/design-tokens.json` (`Primitive → Semantic → Component`) for Warm Minimalist Light-Only theme (`#FAF9F7`, `#F2F0EC`, `#FFFFFF`, `#E5E2DC`, Muted Teal `#0F766E`, active stage `#CCFBF1`, theme-matched light Terminal `#FAF9F7` / `#1C1917`, `#1C1917` Git Review borders). Bundle `@fontsource/plus-jakarta-sans` & `@fontsource/ibm-plex-mono`. Map semantic & component CSS vars into Tailwind utilities so zero raw hex/px appear in JSX/TSX.
  - **Verify**: `node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/`

- [ ] `T-05`: Author duplicated 8-stage workflow skill bundle (`skills/rtm-workflow/`) & installer (`layer: core`, `refs: FR-08, FR-10, AC-08, AC-10, BR-12, TS-07`)
  - **Files**: `skills/rtm-workflow/rtm-discover/SKILL.md`, `skills/rtm-workflow/rtm-business-flow/SKILL.md`, `skills/rtm-workflow/rtm-architect/SKILL.md`, `skills/rtm-workflow/rtm-mockup/SKILL.md`, `skills/rtm-workflow/rtm-project-task/SKILL.md`, `skills/rtm-workflow/rtm-build/SKILL.md`, `skills/rtm-workflow/rtm-verify/SKILL.md`, `skills/rtm-workflow/rtm-ship/SKILL.md`, `scripts/install-rtm-skills.sh`
  - **Depends On**: `T-01`
  - **Details**: Create self-contained duplicated workflow skills WITHOUT modifying `/home/jepoy/.gemini/config/plugins/wf-pipeline/` (`BR-12`). Include `$RTM_API_URL` / `$RTM_SESSION_ID` / `$RTM_SLUG` completion callback (`POST $RTM_API_URL/api/workflow-sessions/$RTM_SESSION_ID/complete`) in every stage, interactive Design Token System picker + reference examples + knob refinement in `rtm-architect`, and native FigCraft (`.figcraft`) mockup generation in `rtm-mockup`.
  - **Verify**: `bash -n scripts/install-rtm-skills.sh && ls skills/rtm-workflow/*/SKILL.md | wc -l`

### Wave 3 — Backend Domain Services, PTY Engine, Git Isolation & Local REST/IPC

- [ ] `T-06`: Implement Core Domain Services (`RepoService`, `MilestoneService`, `TaskService`, `WorkflowStageService`, `SettingsService`) (`layer: be`, `refs: FR-01, FR-04, FR-07, FR-08, FR-11, FR-12, FR-17, AC-01, AC-02, AC-03, AC-07, AC-08, AC-11, AC-13, AC-17, BR-02, BR-03, BR-07, BR-08, BR-09, BR-10, TS-02`)
  - **Files**: `electron/main/services/repo-service.ts`, `electron/main/services/milestone-service.ts`, `electron/main/services/task-service.ts`, `electron/main/services/workflow-stage-service.ts`, `electron/main/services/settings-service.ts`, `electron/main/utils/path-utils.ts`, `tests/integration/core-services.test.ts`
  - **Depends On**: `T-03`
  - **Details**: Enforce `BR-02` (unique existing directory `root_path`), `BR-03` (NO disk scan on Add Repository), `BR-07` (`1–200` char title, mandatory `milestone_id` with `"General"` auto-fallback, computed `Done / Total` & `Completed`), `BR-08` (strict `fs.existsSync` validation on Coding `target_path` relative or external absolute), `BR-09` (free 3-column status transitions), `BR-10` (Hard Delete SQLite cascade only, never touching disk), and NanoID generation on every insert.
  - **Verify**: `npx vitest run tests/integration/core-services.test.ts`

- [ ] `T-07`: Implement async read-only `ScannerService` (Lazy Auto-Scan, Category Auto-Detect & MD Checklist Parser) (`layer: be`, `refs: FR-03, FR-04, FR-05, FR-12, AC-03, AC-04, AC-05, AC-06, AC-12, BR-03, BR-04, BR-05, BR-06, BR-08, BR-11, BR-16, TS-03`)
  - **Files**: `electron/main/services/scanner-service.ts`, `electron/main/utils/markdown-checklist.ts`, `tests/unit/markdown-checklist.test.ts`, `tests/integration/scanner-service.test.ts`
  - **Depends On**: `T-06`
  - **Details**: Implement per-`repository_id` in-memory scan lock (`BR-11`), non-destructive `is_path_missing = 1` flag when `root_path` vanished, async `fs.promises` read-only walk (`depth <= 6`, `<= 5,000` files, skip ignore dirs `.git`/`node_modules`/`dist`/`build`/`target`/`.next`/`__pycache__`/`.venv`/`vendor`), 5 default category aliases (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`) + `Custom` preservation, `.md <= 1 MB` partial-skip parsing, auto-Milestone mapping (`docs/workflows/<slug>/...` → `<slug>`), SQLite-wins dedup upsert `(repository_id, source_file, normalized_title)`, `"Source removed"` flagging, and Coding `"Target path missing"` verification. Include benchmark test asserting `<= 2,000 ms` on synthetic repo.
  - **Verify**: `npx vitest run tests/unit/markdown-checklist.test.ts tests/integration/scanner-service.test.ts`

- [ ] `T-08`: Implement Embedded PTY Terminal `PtyService` with per-repo lock & `RTM_*` env injection (`layer: core`, `refs: FR-09, FR-10, AC-09, AC-10, BR-13, TS-06`)
  - **Files**: `electron/main/services/pty-service.ts`, `tests/unit/pty-service.test.ts`
  - **Depends On**: `T-06`, `T-07`
  - **Details**: Wrap `node-pty` behind an injectable factory for unit testing. Enforce max `1` active PTY per `repository_id` (`PTY_SESSION_ACTIVE`), check configured CLI binary executable (`CLI_BINARY_NOT_FOUND`), create `workflow_sessions` NanoID row, inject `RTM_API_URL`, `RTM_REPO_ID`, `RTM_MILESTONE_ID`, `RTM_SESSION_ID`, `RTM_SLUG`, stream output/resize/input, retain terminal state on non-zero exit (supporting Retry), and cleanly close PTY + run Lazy-Rescan on completion callback or manual `"Close & Rescan"`.
  - **Verify**: `npx vitest run tests/unit/pty-service.test.ts`

- [ ] `T-09`: Implement `GitService` (Multi-Root Diff Review, Most-Specific Matcher & Isolated Selective Commit) (`layer: be`, `refs: FR-15, FR-16, AC-15, AC-16, BR-09, BR-14, BR-15, TS-08`)
  - **Files**: `electron/main/services/git-service.ts`, `electron/main/utils/git-diff-matcher.ts`, `tests/unit/git-diff-matcher.test.ts`, `tests/integration/git-service.test.ts`
  - **Depends On**: `T-06`
  - **Details**: Use `child_process.execFile('/usr/bin/git', argv)` exclusively (zero shell interpolation). Discover Git root for `root_path` plus distinct Git roots for external Coding `target_path`s; return clean `isGitRepo: false` on non-Git dirs. Parse `git status --porcelain=v1 -z -uall`, `git diff`, and untracked file previews (`<= 512 KB`). Auto-match files via most-specific (exact/longest) `target_path`, populate `affectedTaskIndices` and `"Unassigned Changes"`. Implement isolated selective commit (`git add -N` + `git commit --only -m <msg> -- <files>`, rollback on error, unborn HEAD fallback via temp `GIT_INDEX_FILE`) verified by integration test proving unrelated pre-staged files are NOT committed.
  - **Verify**: `npx vitest run tests/unit/git-diff-matcher.test.ts tests/integration/git-service.test.ts`

- [ ] `T-10`: Implement Embedded `Hono` Local HTTP REST API (`127.0.0.1`), EventBus & Electron IPC Bridge (`layer: core`, `refs: FR-01, FR-10, FR-14, AC-01, AC-10, AC-14, BR-15, TS-04, TS-05, TS-11`)
  - **Files**: `electron/main/events/event-bus.ts`, `electron/main/utils/logger.ts`, `electron/main/api/server.ts`, `electron/main/api/routes/*.ts`, `electron/main/ipc/register-ipc.ts`, `electron/preload/index.ts`, `electron/main/index.ts`, `tests/integration/api-server.test.ts`
  - **Depends On**: `T-06`, `T-07`, `T-08`, `T-09`
  - **Details**: Bind `Hono` server strictly to `host: '127.0.0.1'` on configured `api_port` (default `43123`) with graceful `API_PORT_IN_USE` handling. Wire all REST endpoints from `03-architecture.md` §4.1 with Zod validation and unified `{ data }` / `{ error }` envelope. Broadcast `rtm:data-changed` and `rtm:workflow-completed` from EventBus through `webContents.send` to Renderer. Wire native `dialog.pickFolder` / `dialog.pickPath` and `pty.*` via `contextBridge`.
  - **Verify**: `npx vitest run tests/integration/api-server.test.ts`

### Wave 4 — Tier 1 & Tier 2 Reusable React Component Library (`REACT_COMPONENT_SOP.md`)

- [ ] `T-11`: Build Tier 1 UI Primitives (`src/components/ui/`) (`layer: fe`, `refs: FR-02, FR-11, FR-13, AC-11, AC-13, TS-09, TS-10`)
  - **Files**: `src/components/ui/Button.tsx`, `src/components/ui/Input.tsx`, `src/components/ui/Select.tsx`, `src/components/ui/Textarea.tsx`, `src/components/ui/Checkbox.tsx`, `src/components/ui/Card.tsx`, `src/components/ui/Modal.tsx`, `src/components/ui/Tabs.tsx`, `src/components/ui/ProgressBar.tsx`, `src/components/ui/Spinner.tsx`, `src/components/ui/index.ts`
  - **Depends On**: `T-04`
  - **Details**: Purely visual, stateless primitives using semantic/component CSS tokens only (zero hardcoded hex/px, zero API calls, `<= 250` lines each, union `variant`/`size` props, named exports + JSDoc `@example`, `Plus Jakarta Sans` UI default & `IBM Plex Mono` mono variant).
  - **Verify**: `node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/ && ! grep -rnE "axios\.|fetch\(|useMutation\(" src/components/ui/ && grep -L "@example" src/components/ui/*.tsx | grep -v index.ts | wc -l`

- [ ] `T-12`: Build Tier 2 Shared Composites (7 Core Archetypes) & headless hooks (`src/components/shared/`) (`layer: fe`, `refs: FR-01, FR-02, FR-11, FR-13, AC-02, AC-03, AC-11, AC-13, BR-10, TS-09, TS-10`)
  - **Files**: `src/components/shared/PageHeader.tsx`, `src/components/shared/AsyncStateBoundary.tsx`, `src/components/shared/DataTable.tsx`, `src/components/shared/SearchFilterBar.tsx`, `src/components/shared/FormField.tsx`, `src/components/shared/FormModal.tsx`, `src/components/shared/ConfirmDialog.tsx`, `src/components/shared/StatusBadge.tsx`, `src/components/shared/index.ts`, `src/hooks/useDebounce.ts`, `src/hooks/useDisclosure.ts`, `tests/unit/shared-components.test.tsx`
  - **Depends On**: `T-11`
  - **Details**: Implement all 7 archetypes with mandatory 4-state coverage (`loading`, `empty`, `error + onRetry`, `disabled/busy`), `>` breadcrumb rendering in `PageHeader`, minimalist plain-text mode in `StatusBadge` (no rounded pill boxes by default per FigCraft review), zero direct API calls, `<= 250` lines each, and JSDoc `@example`.
  - **Verify**: `npx vitest run tests/unit/shared-components.test.tsx && node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/ && ! grep -rnE "axios\.|fetch\(|useMutation\(" src/components/shared/`

### Wave 5 — Tier 3 Feature Modules & `TaskSelf` UI Screens

- [ ] `T-13`: Build `TaskSelf` App Shell, API/IPC Client, Live Sync Hook & Repositories Feature (`layer: fe`, `refs: FR-01, FR-02, FR-14, AC-01, AC-02, AC-03, AC-14, BR-03, BR-10, BR-11, TS-05, TS-10`)
  - **Files**: `src/lib/api-client.ts`, `src/lib/query-client.ts`, `src/hooks/useIpcSync.ts`, `src/features/repositories/hooks/useRepositories.ts`, `src/features/repositories/components/RepositorySidebar.tsx`, `src/features/repositories/components/AddRepositoryModal.tsx`, `src/features/repositories/components/EditRepoPathModal.tsx`, `src/features/repositories/components/MissingRepoBanner.tsx`, `src/App.tsx`
  - **Depends On**: `T-10`, `T-12`
  - **Details**: Match finalized FigCraft mockup: clean `TaskSelf` sidebar heading (no `RT` badge, no subtitle, no footer API box), `All Repositories`, repo list with plain red `missing path!` indicator, `+ Add Repository` via native folder picker (`window.rtm.dialog.pickFolder`), Hard Delete confirmation dialog, and outline-only `MissingRepoBanner` (red border, red title, black body, `Edit Path...`). Auto-invalidate TanStack Query on `window.rtm.events.onDataChanged`.
  - **Verify**: `npx tsc --noEmit && npm run lint`

- [ ] `T-14`: Build Repository Workspace Shell, Lazy Auto-Scan Trigger & Folder Explorer (`layer: fe`, `refs: FR-02, FR-03, FR-04, AC-04, AC-06, BR-04, BR-05, TS-10`)
  - **Files**: `src/pages/RepositoryWorkspacePage.tsx`, `src/features/explorer/hooks/useExplorer.ts`, `src/features/explorer/components/FolderExplorerView.tsx`, `src/features/explorer/components/FolderMappingModal.tsx`, `src/features/explorer/components/PartialSkipBanner.tsx`
  - **Depends On**: `T-13`
  - **Details**: Trigger Lazy Auto-Scan (`POST /api/repositories/:id/scan`) on repository selection (with manual `Refresh Scan` button and busy lock during scan). Render clean workspace header (no `Lazy-Scanned` pill), 3 tabs (`Milestones`, `All Tasks Board`, `Folder Explorer`), outline-only `PartialSkipBanner` (ochre border, black text), 5 default categories (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`) + `Custom` rail, `Configure Mappings` modal, and read-only file table with `"Link to Task"`.
  - **Verify**: `npx tsc --noEmit && npm run lint`

- [ ] `T-15`: Build Milestones Grid, Create Milestone Modal & Milestone Detail Shell (`layer: fe`, `refs: FR-07, FR-08, AC-07, AC-08, BR-07, TS-10`)
  - **Files**: `src/features/milestones/hooks/useMilestones.ts`, `src/features/milestones/components/MilestoneCard.tsx`, `src/features/milestones/components/MilestoneGrid.tsx`, `src/features/milestones/components/CreateMilestoneModal.tsx`, `src/pages/MilestoneDetailPage.tsx`
  - **Depends On**: `T-14`
  - **Details**: Match finalized FigCraft mockup: `MilestoneCard` renders plain black type (`Workflow` / `Quick/Fix`), plain colored status (`Active` / `Completed`), mono path, progress bar, and full `justify-between` footer with subtle top border. `CreateMilestoneModal` supports `Workflow` (editable kebab-case `slug`) vs `Quick/Fix`. `MilestoneDetailPage` renders `>` breadcrumb in `Plus Jakarta Sans`, `repo-task-manager Workflow`, plain black `8/12 Done` + accomplish progress bar directly beneath the title, and sub-tabs (`Board`, `Workflow Stages` [Workflow only], `Git Review`).
  - **Verify**: `npx tsc --noEmit && npm run lint`

- [ ] `T-16`: Build 3-Column Kanban Board, Minimalist `TaskCard`, `TaskFormModal` & All Repositories View (`layer: fe`, `refs: FR-02, FR-11, FR-12, FR-13, AC-11, AC-12, AC-13, BR-07, BR-08, BR-09, BR-10, BR-16, TS-10`)
  - **Files**: `src/features/board/hooks/useTasks.ts`, `src/features/board/components/TaskCard.tsx`, `src/features/board/components/KanbanColumn.tsx`, `src/features/board/components/KanbanBoard.tsx`, `src/features/board/components/TaskFormModal.tsx`, `src/pages/AllRepositoriesBoardPage.tsx`
  - **Depends On**: `T-15`
  - **Details**: 3 columns (`Todo`, `In Progress`, `Done`) with `@dnd-kit` drag-and-drop & optimistic SQLite updates (`< 100 ms`). `TaskCard` shows clean plain-text `T-XX  Priority : High/Med/Low` (no `Kode`/`Non-Kode`, no rounded pill clutter), mono path chip, and `"Target path missing"` / `"Source removed"` badges. `TaskFormModal` enforces strict Coding `target_path` validation with native Browse button (`window.rtm.dialog.pickPath`) and clean plain-text Milestone indicator. `AllRepositoriesBoardPage` reads SQLite directly without scanning disk and shows repo names cleanly.
  - **Verify**: `npx tsc --noEmit && npm run lint && node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/`

- [ ] `T-17`: Build Configurable `WorkflowStagesPanel` & Theme-Matched Light Embedded PTY Terminal (`layer: fe`, `refs: FR-08, FR-09, FR-10, AC-08, AC-09, AC-10, BR-12, BR-13, TS-06, TS-10`)
  - **Files**: `src/features/terminal/hooks/usePtySession.ts`, `src/features/terminal/components/EmbeddedTerminalPanel.tsx`, `src/features/milestones/components/WorkflowStagesPanel.tsx`
  - **Depends On**: `T-15`
  - **Details**: Render ordered stages from `workflow_stages` with plain stage numbers (`01`–`08`, keeping filled badge ONLY on the active stage), plain colored status text (`Artifact Found`, `Ready`, `Not Started`), deeper teal active row (`--workflow-stage-active-bg` `#CCFBF1` + `#0F766E` border), and soft-warning dialog when skipping an unfinished earlier stage. Lazy-load `@xterm/xterm` + `@xterm/addon-fit` inside a theme-matched light (`#FAF9F7` bg, `#1C1917` fg, light-mode ANSI teal/sage/ochre/crimson) framed terminal card with clean `cwd:` header (no `xterm.js + node-pty` or auto-close text clutter), `Retry` on non-zero exit, `"Close & Rescan"`, and automatic close + navigate back on `rtm:workflow-completed`.
  - **Verify**: `npx tsc --noEmit && npm run lint && node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/`

- [ ] `T-18`: Build MR-Style Git Diff Review & Isolated Selective Commit UI (`layer: fe`, `refs: FR-15, FR-16, AC-15, AC-16, BR-09, BR-14, BR-15, TS-08, TS-10`)
  - **Files**: `src/features/git-review/hooks/useGitReview.ts`, `src/features/git-review/components/UnifiedDiffViewer.tsx`, `src/features/git-review/components/GitDiffTaskGroup.tsx`, `src/features/git-review/components/GitCommitBar.tsx`, `src/features/git-review/components/GitReviewPanel.tsx`
  - **Depends On**: `T-15`
  - **Details**: Git root switcher (main repo + external Coding Git repos), clean non-Git empty state (`"Bukan Git repository — fitur Git Review tidak aktif"`, no `NOT_A_GIT_REPO` pill), MR-style cards with `#1C1917` borders (`--git-review-border`), plain-text `T-XX`, stats, and `"Unassigned Changes"` labels, Sage/Crimson unified diff hunks in `IBM Plex Mono`, per-task & per-file checkboxes, `"Commit Task T-XX Only"`, and sticky `GitCommitBar` with commit message validation, `"Isolated Commit · Unrelated pre-staged files untouched"` plain note, and default-unchecked `"Mark selected tasks as Done after commit"` checkbox.
  - **Verify**: `npx tsc --noEmit && npm run lint && node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/`

- [ ] `T-19`: Build Settings Page & Configurable Workflow Stages CRUD (`layer: fe`, `refs: FR-08, FR-17, AC-08, AC-17, BR-15, TS-10`)
  - **Files**: `src/features/settings/hooks/useSettings.ts`, `src/features/settings/components/WorkflowStagesEditor.tsx`, `src/pages/SettingsPage.tsx`
  - **Depends On**: `T-13`
  - **Details**: Clean `Settings` heading (no subtitle clutter), General card (`cli_binary_path` with executable check warning, `api_port` 1024–65535 validation), and `WorkflowStagesEditor` supporting add, edit, reorder (`PUT /api/workflow-stages/reorder`), delete, and toggle enabled with plain-text `ON`/`OFF` status (no rounded pill border/bg).
  - **Verify**: `npx tsc --noEmit && npm run lint && node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/`

### Wave 6 — Linux Packaging, Windows Porting Guide & End-to-End Verification Gate

- [ ] `T-20`: Configure Linux AppImage packaging (`electron-builder`) & author `docs/WINDOWS_PORTING_GUIDE.md` (`layer: core`, `refs: FR-18, AC-18, BR-15, BR-16, TS-12`)
  - **Files**: `electron-builder.yml`, `scripts/install-desktop-entry.sh`, `docs/WINDOWS_PORTING_GUIDE.md`
  - **Depends On**: `T-13`, `T-14`, `T-15`, `T-16`, `T-17`, `T-18`, `T-19`
  - **Details**: Configure `electron-builder.yml` for Linux `AppImage` bundling native modules (`better-sqlite3`, `node-pty`) and preserving persistent SQLite at `~/.config/repo-task-manager/data.db`. Author agent-executable `docs/WINDOWS_PORTING_GUIDE.md` covering exact file-by-file steps for Windows path normalization, `node-pty`/ConPTY, Windows CLI binary discovery (`.cmd`/`.exe`/`where`), `%APPDATA%\repo-task-manager\data.db`, and NSIS/portable packaging.
  - **Verify**: `npm run build && test -f docs/WINDOWS_PORTING_GUIDE.md && bash -n scripts/install-desktop-entry.sh`

- [ ] `T-21`: Execute full automated quality gates, SOP checks & traceability verification (`layer: core`, `refs: FR-01, FR-02, FR-03, FR-04, FR-05, FR-06, FR-07, FR-08, FR-09, FR-10, FR-11, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17, FR-18, AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-12, AC-13, AC-14, AC-15, AC-16, AC-17, AC-18, BR-15, BR-16, TS-11`)
  - **Files**: `tests/integration/e2e-milestone-flow.test.ts`
  - **Depends On**: `T-20`
  - **Details**: Write an end-to-end integration test exercising the complete Milestone lifecycle (Add Repo → Lazy-Scan `.md` → Create Coding Task → PTY Workflow Completion Callback + Auto-Rescan → MR Git Diff Match → Isolated Selective Commit → `Done` status update) and verify ALL 4 `REACT_COMPONENT_SOP.md` gates (`validate-tokens.cjs`, zero API calls in `ui/` & `shared/`, `<= 250` lines & `@example` coverage, `npm run lint && npx tsc --noEmit`) plus full `vitest run` and `npm run build`.
  - **Verify**: `npm run test && npm run lint && npx tsc --noEmit && node /home/jepoy/.gemini/config/plugins/ui-ux-pro-max/.claude/skills/design-system/scripts/validate-tokens.cjs --dir src/ && ! grep -rnE "axios\.|fetch\(|useMutation\(" src/components/ui/ src/components/shared/ && npm run build`

---

## Parallelization Groups

- **Wave 1 (Foundation & Contracts)**: `T-01` → `T-02`
- **Wave 2 (DB, Tokens & Duplicated Skills — parallel)**: `T-03`, `T-04`, `T-05`
- **Wave 3 (Backend Services, PTY, Git & Local API/IPC)**: `T-06` → parallel (`T-07`, `T-09`) → `T-08` → `T-10`
- **Wave 4 (Tier 1 & Tier 2 Reusable UI — parallel with Wave 3)**: `T-11` → `T-12`
- **Wave 5 (Tier 3 `TaskSelf` Features)**: `T-13` → `T-14` → `T-15` → parallel (`T-16`, `T-17`, `T-18`, `T-19`)
- **Wave 6 (Packaging, Windows Porting Guide & Verification Gate)**: `T-20` → `T-21`
